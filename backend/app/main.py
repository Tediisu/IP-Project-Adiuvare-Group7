import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.db import init_db
from app.routers import google_calendar, health, items, schedule_import, schedules, state


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="Scheduling Planner API", lifespan=lifespan)

ALLOWED_ORIGINS = [origin.strip() for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if origin.strip()]
UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


@app.middleware("http")
async def reject_cross_site_changes(request: Request, call_next):
    """Refuse changes sent by a browser from any page but the app's own (CSRF protection).

    Cookies alone aren't enough: SameSite counts every port of localhost as the same site, so another
    local app could otherwise send requests with the user's session. Browsers always send Origin on
    these requests; tools like curl don't, and can't carry a victim's cookies anyway.
    """
    origin = request.headers.get("origin")
    if request.method in UNSAFE_METHODS and origin is not None and origin not in ALLOWED_ORIGINS:
        return JSONResponse(status_code=403, content={"detail": "Request blocked: unexpected origin."})
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix="/api")
app.include_router(items.router, prefix="/api")
app.include_router(state.router, prefix="/api")
app.include_router(schedules.router, prefix="/api")
app.include_router(schedule_import.router, prefix="/api")
app.include_router(google_calendar.router, prefix="/api")
