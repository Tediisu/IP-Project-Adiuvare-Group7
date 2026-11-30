import json
import os
import secrets
import time
import urllib.parse
import urllib.request
import urllib.error
from datetime import datetime

from fastapi import APIRouter, Cookie, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

from app import auth, turnstile
from app.db import connect


router = APIRouter(tags=["google"])

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "")
GOOGLE_CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET", "")
GOOGLE_REDIRECT_URI = os.getenv(
    "GOOGLE_REDIRECT_URI",
    "http://localhost:8000/api/auth/google/callback",
)
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")

# Sign-ins in progress are kept (hashed) in the oauth_states table rather than in memory, because on
# Vercel the start of a sign-in and Google's callback can reach different copies of the app.
STATE_COOKIE = "adiuvare_oauth_state"
STATE_MAX_AGE = 600
MAX_PENDING_LOGINS = 10_000


class CalendarEntry(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    date: str = Field(max_length=10)
    start: str = Field(max_length=5)
    end: str = Field(max_length=5)
    repeatWeekly: bool = False
    timeZone: str | None = Field(default=None, max_length=64, pattern=r"^[A-Za-z0-9_+\-/]+$")


class CalendarImport(BaseModel):
    entries: list[CalendarEntry] = Field(min_length=1, max_length=100)


def _open_json(request: urllib.request.Request) -> dict:
    """Google's JSON reply; any failure becomes a 502 that doesn't echo Google's error details."""
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            return json.loads(response.read().decode())
    except (urllib.error.URLError, TimeoutError, ValueError):
        raise HTTPException(status_code=502, detail="Could not reach Google. Please try again.")


def _post_form(url: str, data: dict[str, str]) -> dict:
    body = urllib.parse.urlencode(data).encode()
    request = urllib.request.Request(url, data=body, method="POST")
    request.add_header("Content-Type", "application/x-www-form-urlencoded")
    return _open_json(request)


def _get_json(url: str, access_token: str) -> dict:
    return _open_json(urllib.request.Request(url, headers={"Authorization": f"Bearer {access_token}"}))


def _configured() -> bool:
    if not GOOGLE_CLIENT_ID or not GOOGLE_CLIENT_SECRET:
        raise HTTPException(
            status_code=503,
            detail="Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.",
        )


def _refresh_access_token(session: dict) -> str:
    if session.get("access_token") and time.time() < session.get("expires_at", 0) - 30:
        return session["access_token"]

    refresh_token = session.get("refresh_token")
    if not refresh_token:
        raise HTTPException(status_code=401, detail="Google authentication has expired. Sign in again.")

    result = _post_form(
        "https://oauth2.googleapis.com/token",
        {
            "client_id": GOOGLE_CLIENT_ID,
            "client_secret": GOOGLE_CLIENT_SECRET,
            "refresh_token": refresh_token,
            "grant_type": "refresh_token",
        },
    )
    access_token = result.get("access_token")
    if not access_token:
        raise HTTPException(status_code=502, detail="Google could not refresh the session.")

    auth.update_access_token(session, access_token, time.time() + int(result.get("expires_in", 3600)))
    return access_token


class GuestStart(BaseModel):
    token: str | None = Field(default=None, max_length=2048)


@router.get("/auth/turnstile")
def turnstile_config():
    """The public site key for the Turnstile widget, or null when the check is turned off."""
    return {"site_key": turnstile.SITE_KEY if turnstile.enabled() else None}


@router.post("/auth/guest")
def start_guest(payload: GuestStart, request: Request, response: Response):
    """Start (or resume) a guest session, once Turnstile confirms a person is asking."""
    if not turnstile.verify(payload.token):
        raise HTTPException(status_code=403, detail="Verification failed. Please try again.")
    auth.start_guest(request, response)
    return {"guest": True}


@router.get("/auth/google/login")
def google_login(turnstile_token: str | None = Query(default=None, alias="turnstile", max_length=2048)):
    _configured()
    # The browser arrives here by navigating, so a failed check sends it back with a message rather
    # than showing a bare error page.
    if not turnstile.verify(turnstile_token):
        return RedirectResponse(f"{FRONTEND_URL}/?signin=verify-failed", status_code=302)
    now = time.time()
    state = secrets.token_urlsafe(32)
    with connect() as conn:
        # Forget sign-ins that were never finished, so repeated login requests can't fill the database.
        conn.execute("DELETE FROM oauth_states WHERE expires_at < ?", (now,))
        if conn.execute("SELECT COUNT(*) FROM oauth_states").fetchone()[0] >= MAX_PENDING_LOGINS:
            raise HTTPException(status_code=503, detail="Too many sign-ins in progress. Try again in a few minutes.")
        conn.execute("INSERT INTO oauth_states (id, expires_at) VALUES (?, ?)", (auth.hash_token(state), now + STATE_MAX_AGE))
    query = urllib.parse.urlencode(
        {
            "client_id": GOOGLE_CLIENT_ID,
            "redirect_uri": GOOGLE_REDIRECT_URI,
            "response_type": "code",
            "scope": "openid email profile https://www.googleapis.com/auth/calendar.events",
            "access_type": "offline",
            "prompt": "consent",
            "state": state,
        }
    )
    redirect = RedirectResponse(f"https://accounts.google.com/o/oauth2/v2/auth?{query}")
    # The same state also goes in a cookie, so the callback only completes in the browser that started
    # the sign-in. Otherwise an attacker could send someone a link that finishes the attacker's own
    # sign-in, quietly logging them in to the attacker's account (login CSRF).
    redirect.set_cookie(
        key=STATE_COOKIE,
        value=state,
        httponly=True,
        samesite="lax",
        max_age=STATE_MAX_AGE,
        secure=auth.COOKIE_SECURE,
    )
    return redirect


@router.get("/auth/google/callback")
def google_callback(code: str, state: str, request: Request):
    _configured()
    with connect() as conn:
        # Deleting while reading makes each state single-use, even if two copies of the app race.
        row = conn.execute(
            "DELETE FROM oauth_states WHERE id = ? RETURNING expires_at", (auth.hash_token(state),)
        ).fetchone()
    expires_at = row["expires_at"] if row else 0
    browser_state = request.cookies.get(STATE_COOKIE) or ""
    if expires_at < time.time() or not secrets.compare_digest(browser_state, state):
        raise HTTPException(status_code=400, detail="Invalid or expired Google sign-in. Please try again.")

    token_data = _post_form(
        "https://oauth2.googleapis.com/token",
        {
            "code": code,
            "client_id": GOOGLE_CLIENT_ID,
            "client_secret": GOOGLE_CLIENT_SECRET,
            "redirect_uri": GOOGLE_REDIRECT_URI,
            "grant_type": "authorization_code",
        },
    )
    access_token = token_data.get("access_token")
    if not access_token:
        raise HTTPException(status_code=502, detail="Google did not return an access token.")

    profile = _get_json("https://openidconnect.googleapis.com/v1/userinfo", access_token)
    # Google's stable account id; the same on every device, so saved data follows the user.
    user_id = profile.get("sub") or profile.get("email")
    if not user_id:
        raise HTTPException(status_code=502, detail="Google did not return an account id.")

    auth.upsert_user(
        user_id,
        name=profile.get("name") or profile.get("email") or "Google User",
        email=profile.get("email"),
    )
    # Guest data stays out of the account; it is dropped along with the guest cookie below.
    auth.discard_guest_data(request.cookies.get(auth.GUEST_COOKIE))
    session_token = auth.create_session(
        user_id,
        access_token=access_token,
        refresh_token=token_data.get("refresh_token"),
        expires_at=time.time() + int(token_data.get("expires_in", 3600)),
    )

    redirect = RedirectResponse(f"{FRONTEND_URL}/dashboard?google=connected", status_code=302)
    auth.set_session_cookie(redirect, session_token)
    redirect.delete_cookie(STATE_COOKIE)
    # A later guest in this browser gets a new id and an empty schedule.
    redirect.delete_cookie(auth.GUEST_COOKIE)
    return redirect


@router.get("/auth/google/status")
def google_status(adiuvare_session: str | None = Cookie(default=None)):
    session = auth.get_session(adiuvare_session)
    if not session:
        return {"authenticated": False}
    return {"authenticated": True, "name": session["name"], "email": session["email"]}


@router.post("/auth/google/logout")
def google_logout(response: Response, adiuvare_session: str | None = Cookie(default=None)):
    auth.delete_session(adiuvare_session)
    response.delete_cookie(auth.SESSION_COOKIE)
    # Start the next person on this browser as a brand-new guest, not as an earlier one.
    response.delete_cookie(auth.GUEST_COOKIE)
    return {"authenticated": False}


@router.post("/google-calendar/import")
def import_google_calendar(
    payload: CalendarImport,
    adiuvare_session: str | None = Cookie(default=None),
):
    session = auth.get_session(adiuvare_session)
    if not session:
        raise HTTPException(status_code=401, detail="Sign in with Google before importing.")

    access_token = _refresh_access_token(session)
    created: list[dict] = []

    for entry in payload.entries:
        try:
            datetime.strptime(entry.date, "%Y-%m-%d")
            datetime.strptime(entry.start, "%H:%M")
            datetime.strptime(entry.end, "%H:%M")
        except ValueError:
            raise HTTPException(status_code=400, detail="Dates must use YYYY-MM-DD and times must use HH:MM.")

        event: dict = {
            "summary": entry.title,
            "start": {
                "dateTime": f"{entry.date}T{entry.start}:00",
                **({"timeZone": entry.timeZone} if entry.timeZone else {}),
            },
            "end": {
                "dateTime": f"{entry.date}T{entry.end}:00",
                **({"timeZone": entry.timeZone} if entry.timeZone else {}),
            },
        }
        if entry.repeatWeekly:
            event["recurrence"] = ["RRULE:FREQ=WEEKLY"]

        body = json.dumps(event).encode()
        request = urllib.request.Request(
            "https://www.googleapis.com/calendar/v3/calendars/primary/events",
            data=body,
            method="POST",
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json",
            },
        )
        try:
            with urllib.request.urlopen(request, timeout=15) as response:
                created.append(json.loads(response.read().decode()))
        except urllib.error.HTTPError:
            # Google's error body can include account details, so it isn't passed back to the browser.
            raise HTTPException(status_code=502, detail=f"Google Calendar rejected the event \"{entry.title}\".")
        except (urllib.error.URLError, TimeoutError):
            raise HTTPException(status_code=502, detail="Could not reach Google Calendar. Please try again.")

    return {"created": len(created), "events": [event.get("htmlLink") for event in created]}
