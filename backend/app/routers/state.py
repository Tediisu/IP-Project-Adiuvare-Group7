"""The user's saved app state (grid settings, schedule title, theme, ...), restored on any device they sign in from."""

import json
import time
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.auth import get_owners
from app.db import connect

router = APIRouter(prefix="/state", tags=["state"])

MAX_STATE_BYTES = 64 * 1024
# Saved for the whole account rather than per schedule, so switching schedules keeps them.
ACCOUNT_KEYS = {"theme"}


class AppState(BaseModel):
    data: dict[str, Any]
    updated_at: float | None = None


class AppStateUpdate(BaseModel):
    data: dict[str, Any]


def _load(conn, owner: str) -> AppState:
    row = conn.execute("SELECT data, updated_at FROM app_state WHERE owner = ?", (owner,)).fetchone()
    if row is None:
        return AppState(data={})
    return AppState(data=json.loads(row["data"]), updated_at=row["updated_at"])


def _merge(conn, owner: str, data: dict[str, Any], now: float) -> dict[str, Any]:
    """Shallow-merge `data` into the owner's saved state and return the result."""
    merged = {**_load(conn, owner).data, **data}
    raw = json.dumps(merged, separators=(",", ":"))
    if len(raw.encode()) > MAX_STATE_BYTES:
        raise HTTPException(status_code=413, detail="Saved state is too large.")
    conn.execute(
        """
        INSERT INTO app_state (owner, data, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(owner) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
        """,
        (owner, raw, now),
    )
    return merged


def _split(data: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    """(per-schedule keys, account-wide keys)."""
    schedule = {k: v for k, v in data.items() if k not in ACCOUNT_KEYS}
    account = {k: v for k, v in data.items() if k in ACCOUNT_KEYS}
    return schedule, account


@router.get("", response_model=AppState)
def get_state(owners: tuple[str, str] = Depends(get_owners)):
    schedule_owner, account_owner = owners
    with connect() as conn:
        state = _load(conn, schedule_owner)
        if account_owner != schedule_owner:
            # Account-wide keys come from the account; older data may still hold them per schedule.
            account = _split(_load(conn, account_owner).data)[1]
            state.data = {**state.data, **account}
    return state


@router.patch("", response_model=AppState)
def update_state(payload: AppStateUpdate, owners: tuple[str, str] = Depends(get_owners)):
    """Shallow-merge the given keys into the saved state; keys not sent are kept."""
    schedule_owner, account_owner = owners
    now = time.time()
    with connect() as conn:
        if account_owner == schedule_owner:
            merged = _merge(conn, schedule_owner, payload.data, now)
        else:
            schedule, account = _split(payload.data)
            merged = {**_merge(conn, schedule_owner, schedule, now), **_merge(conn, account_owner, account, now)}
    return AppState(data=merged, updated_at=now)
