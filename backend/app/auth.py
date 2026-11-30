"""Server-side sessions and the per-request data owner."""

import hashlib
import os
import re
import secrets
import time

from fastapi import HTTPException, Request, Response, status

from app.db import connect

SESSION_COOKIE = "adiuvare_session"
GUEST_COOKIE = "adiuvare_guest"
SESSION_MAX_AGE = 60 * 60 * 24 * 30  # 30 days
GUEST_MAX_AGE = 60 * 60 * 24 * 365
COOKIE_SECURE = os.getenv("FRONTEND_URL", "http://localhost:5173").startswith("https://")

_GUEST_ID = re.compile(r"^[A-Za-z0-9_-]{32,64}$")


def hash_token(token: str) -> str:
    # Only the hash is stored, so a leaked database does not hand out live session cookies.
    return hashlib.sha256(token.encode()).hexdigest()


_hash = hash_token


def upsert_user(user_id: str, name: str, email: str | None) -> None:
    with connect() as conn:
        conn.execute(
            """
            INSERT INTO users (id, email, name, created_at) VALUES (?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET email = excluded.email, name = excluded.name
            """,
            (user_id, email, name, time.time()),
        )


def create_session(user_id: str, access_token: str, refresh_token: str | None, expires_at: float) -> str:
    token = secrets.token_urlsafe(32)
    with connect() as conn:
        conn.execute(
            """
            INSERT INTO sessions (id, user_id, access_token, refresh_token, expires_at, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (_hash(token), user_id, access_token, refresh_token, expires_at, time.time()),
        )
    return token


def get_session(token: str | None) -> dict | None:
    """The session and its user's profile, or None when the cookie is missing, unknown or expired."""
    if not token:
        return None
    with connect() as conn:
        row = conn.execute(
            """
            SELECT s.id, s.user_id, s.access_token, s.refresh_token, s.expires_at, s.created_at,
                   u.name, u.email
            FROM sessions s JOIN users u ON u.id = s.user_id
            WHERE s.id = ?
            """,
            (_hash(token),),
        ).fetchone()
        if row is None:
            return None
        if row["created_at"] + SESSION_MAX_AGE < time.time():
            conn.execute("DELETE FROM sessions WHERE id = ?", (row["id"],))
            return None
    return dict(row)


def update_access_token(session: dict, access_token: str, expires_at: float) -> None:
    with connect() as conn:
        conn.execute(
            "UPDATE sessions SET access_token = ?, expires_at = ? WHERE id = ?",
            (access_token, expires_at, session["id"]),
        )


def delete_session(token: str | None) -> None:
    if not token:
        return
    with connect() as conn:
        conn.execute("DELETE FROM sessions WHERE id = ?", (_hash(token),))


def discard_guest_data(guest_id: str | None) -> None:
    """Delete a guest's schedule and settings when that browser signs in to an account.

    Guest data is never carried into the account, so the account only ever shows what was saved
    to it. The caller also clears the guest cookie, which makes this data unreachable, so it is
    deleted rather than left behind; this browser's next guest starts fresh.
    """
    if not guest_id or not _GUEST_ID.match(guest_id):
        return
    guest = f"guest:{guest_id}"
    with connect() as conn:
        conn.execute("DELETE FROM items WHERE owner = ?", (guest,))
        conn.execute("DELETE FROM app_state WHERE owner = ?", (guest,))
        conn.execute("DELETE FROM guests WHERE id = ?", (_hash(guest_id),))


def set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=SESSION_COOKIE,
        value=token,
        httponly=True,
        samesite="lax",
        max_age=SESSION_MAX_AGE,
        secure=COOKIE_SECURE,
    )


MAX_SCHEDULES = 10


def schedule_owner(schedule_id: int) -> str:
    return f"schedule:{schedule_id}"


def active_schedule_id(user_id: str) -> int:
    """The schedule this user has open, creating their first one if they have none yet.

    A user from before multiple schedules existed has their classes and settings under
    "user:<id>"; those become their first schedule, so nothing they saved is lost.
    """
    with connect() as conn:
        row = conn.execute(
            """
            SELECT s.id FROM users u JOIN schedules s ON s.id = u.active_schedule_id AND s.user_id = u.id
            WHERE u.id = ?
            """,
            (user_id,),
        ).fetchone()
        if row:
            return row["id"]

        first = conn.execute(
            "SELECT id FROM schedules WHERE user_id = ? ORDER BY id LIMIT 1", (user_id,)
        ).fetchone()
        if first:
            schedule_id = first["id"]
        else:
            schedule_id = conn.execute(
                "INSERT INTO schedules (user_id, created_at) VALUES (?, ?) RETURNING id", (user_id, time.time())
            ).fetchone()["id"]
            legacy, owner = f"user:{user_id}", schedule_owner(schedule_id)
            conn.execute("UPDATE items SET owner = ? WHERE owner = ?", (owner, legacy))
            conn.execute("UPDATE app_state SET owner = ? WHERE owner = ?", (owner, legacy))
        conn.execute("UPDATE users SET active_schedule_id = ? WHERE id = ?", (schedule_id, user_id))
    return schedule_id


def get_owners(request: Request, response: Response) -> tuple[str, str]:
    """(schedule owner, account owner) for this request.

    The schedule owner holds the open schedule's classes and settings; the account owner holds
    settings that apply to every schedule, like the theme. They are the same for guests, who
    have a single schedule.
    """
    session = get_session(request.cookies.get(SESSION_COOKIE))
    if session:
        user_id = session["user_id"]
        return schedule_owner(active_schedule_id(user_id)), f"user:{user_id}"
    guest = _guest_owner(request, response)
    return guest, guest


def get_owner(request: Request, response: Response) -> str:
    """Whose schedule this request reads and writes.

    Signed-in users' schedules belong to their Google account, so they follow them to any device.
    Guests get a random id cookie, so their data stays private to this browser.
    """
    return get_owners(request, response)[0]


def _guest_owner(request: Request, response: Response) -> str:
    """The guest's owner id, when their cookie holds an id the server issued; 401 otherwise.

    Guest ids are only issued by start_guest (after a Turnstile check), so a request with no cookie or
    a made-up one is turned away instead of quietly getting a new guest, which would let a script fill
    the database by never sending cookies.
    """
    guest_id = request.cookies.get(GUEST_COOKIE)
    if not guest_id or not _GUEST_ID.match(guest_id) or not _is_registered_guest(guest_id):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=GUEST_REQUIRED)
    return f"guest:{guest_id}"


# The frontend checks for this message to send a guest back to verify again.
GUEST_REQUIRED = "Sign in or continue as a guest to use Adiuvare."


def _is_registered_guest(guest_id: str) -> bool:
    with connect() as conn:
        return conn.execute("SELECT 1 FROM guests WHERE id = ?", (_hash(guest_id),)).fetchone() is not None


def start_guest(request: Request, response: Response) -> None:
    """Issue (or keep) this browser's guest id. Call only after a Turnstile check has passed.

    A browser that already has a well-formed guest cookie keeps it, so someone who was a guest before
    guest ids had to be issued keeps the schedule saved under it.
    """
    guest_id = request.cookies.get(GUEST_COOKIE)
    if not guest_id or not _GUEST_ID.match(guest_id):
        guest_id = secrets.token_urlsafe(32)
    with connect() as conn:
        conn.execute(
            "INSERT INTO guests (id, created_at) VALUES (?, ?) ON CONFLICT (id) DO NOTHING", (_hash(guest_id), time.time())
        )
    response.set_cookie(
        key=GUEST_COOKIE,
        value=guest_id,
        httponly=True,
        samesite="lax",
        max_age=GUEST_MAX_AGE,
        secure=COOKIE_SECURE,
    )
