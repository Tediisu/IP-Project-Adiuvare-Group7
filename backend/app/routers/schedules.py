"""A signed-in user's saved schedules: list them, start a new one, and switch which one is open."""

import json
import time

from fastapi import APIRouter, Cookie, HTTPException, status
from pydantic import BaseModel, Field

from app import auth
from app.db import connect

router = APIRouter(prefix="/schedules", tags=["schedules"])

DEFAULT_TITLE = "My Schedule"


class ScheduleSummary(BaseModel):
    id: int
    title: str
    item_count: int


class ScheduleList(BaseModel):
    active_id: int
    max: int
    schedules: list[ScheduleSummary]


def _user_id(session_token: str | None) -> str:
    session = auth.get_session(session_token)
    if not session:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in to save more than one schedule.")
    return session["user_id"]


def _list(user_id: str) -> ScheduleList:
    active_id = auth.active_schedule_id(user_id)
    summaries = []
    with connect() as conn:
        rows = conn.execute("SELECT id FROM schedules WHERE user_id = ? ORDER BY id", (user_id,)).fetchall()
        for row in rows:
            owner = auth.schedule_owner(row["id"])
            state = conn.execute("SELECT data FROM app_state WHERE owner = ?", (owner,)).fetchone()
            title = json.loads(state["data"]).get("scheduleTitle") if state else None
            count = conn.execute("SELECT COUNT(*) FROM items WHERE owner = ?", (owner,)).fetchone()[0]
            summaries.append(
                ScheduleSummary(id=row["id"], title=title if isinstance(title, str) and title else DEFAULT_TITLE, item_count=count)
            )
    return ScheduleList(active_id=active_id, max=auth.MAX_SCHEDULES, schedules=summaries)


@router.get("", response_model=ScheduleList)
def list_schedules(adiuvare_session: str | None = Cookie(default=None)):
    return _list(_user_id(adiuvare_session))


@router.post("", response_model=ScheduleList, status_code=status.HTTP_201_CREATED)
def create_schedule(adiuvare_session: str | None = Cookie(default=None)):
    """Start an empty schedule and open it."""
    user_id = _user_id(adiuvare_session)
    auth.active_schedule_id(user_id)  # make sure a user's existing schedule is counted first
    with connect() as conn:
        count = conn.execute("SELECT COUNT(*) FROM schedules WHERE user_id = ?", (user_id,)).fetchone()[0]
        if count >= auth.MAX_SCHEDULES:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"You can save up to {auth.MAX_SCHEDULES} schedules.",
            )
        schedule_id = conn.execute(
            "INSERT INTO schedules (user_id, created_at) VALUES (?, ?) RETURNING id", (user_id, time.time())
        ).fetchone()["id"]
        conn.execute(
            "INSERT INTO app_state (owner, data, updated_at) VALUES (?, ?, ?)",
            (auth.schedule_owner(schedule_id), json.dumps({"scheduleTitle": f"Schedule {count + 1}"}), time.time()),
        )
        conn.execute("UPDATE users SET active_schedule_id = ? WHERE id = ?", (schedule_id, user_id))
    return _list(user_id)


class ScheduleDelete(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=auth.MAX_SCHEDULES)


@router.post("/delete", response_model=ScheduleList)
def delete_schedules(payload: ScheduleDelete, adiuvare_session: str | None = Cookie(default=None)):
    """Delete these schedules and everything in them.

    If the open schedule is among them, the user's earliest remaining schedule opens instead, or a
    new empty one when none remain, so the user always has a schedule to show.
    """
    user_id = _user_id(adiuvare_session)
    with connect() as conn:
        for schedule_id in set(payload.ids):
            cursor = conn.execute("DELETE FROM schedules WHERE id = ? AND user_id = ?", (schedule_id, user_id))
            if cursor.rowcount:
                owner = auth.schedule_owner(schedule_id)
                conn.execute("DELETE FROM items WHERE owner = ?", (owner,))
                conn.execute("DELETE FROM app_state WHERE owner = ?", (owner,))
        if conn.execute("SELECT 1 FROM schedules WHERE user_id = ?", (user_id,)).fetchone() is None:
            # Start the replacement here: a user with no schedules at all is treated as one from
            # before schedules existed, whose account-wide settings would be moved into it.
            schedule_id = conn.execute(
                "INSERT INTO schedules (user_id, created_at) VALUES (?, ?) RETURNING id", (user_id, time.time())
            ).fetchone()["id"]
            conn.execute("UPDATE users SET active_schedule_id = ? WHERE id = ?", (schedule_id, user_id))
    return _list(user_id)


@router.post("/{schedule_id}/open", response_model=ScheduleList)
def open_schedule(schedule_id: int, adiuvare_session: str | None = Cookie(default=None)):
    """Make this schedule the one the dashboard shows, on every device."""
    user_id = _user_id(adiuvare_session)
    with connect() as conn:
        cursor = conn.execute(
            """
            UPDATE users SET active_schedule_id = ?
            WHERE id = ? AND EXISTS (SELECT 1 FROM schedules WHERE id = ? AND user_id = ?)
            """,
            (schedule_id, user_id, schedule_id, user_id),
        )
    if cursor.rowcount == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Schedule not found")
    return _list(user_id)
