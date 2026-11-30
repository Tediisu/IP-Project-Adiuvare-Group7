"""The site's public addresses, worked out once for the whole backend.

Locally they default to the Docker setup (frontend on localhost:5173, backend on localhost:8000).
On Vercel they default to the project's own address, which Vercel provides in its system environment
variables, so a deployment works without copying the address into several settings by hand. Any of
them can still be set explicitly (FRONTEND_URL, GOOGLE_REDIRECT_URI, CORS_ORIGINS), e.g. for a custom
domain.
"""

import os


def _https(host: str | None) -> str | None:
    return f"https://{host.strip().rstrip('/')}" if host and host.strip() else None


def _clean(url: str) -> str:
    # Browsers send origins without a trailing slash, so "https://x.app/" must match "https://x.app".
    return url.strip().rstrip("/")


# The project's main address on Vercel (e.g. "my-app.vercel.app"), its address for this one deployment,
# and its branch address. All unset outside Vercel.
VERCEL_PRODUCTION_URL = _https(os.getenv("VERCEL_PROJECT_PRODUCTION_URL"))
_VERCEL_EXTRA_URLS = [url for url in (_https(os.getenv("VERCEL_URL")), _https(os.getenv("VERCEL_BRANCH_URL"))) if url]

# Where the site is opened; Google sign-in sends people back here.
FRONTEND_URL = _clean(os.getenv("FRONTEND_URL") or VERCEL_PRODUCTION_URL or "http://localhost:5173")

# Must match an "Authorized redirect URI" on the Google OAuth client exactly.
GOOGLE_REDIRECT_URI = _clean(
    os.getenv("GOOGLE_REDIRECT_URI")
    or (f"{VERCEL_PRODUCTION_URL}/api/auth/google/callback" if VERCEL_PRODUCTION_URL else "")
    or "http://localhost:8000/api/auth/google/callback"
)

# Pages allowed to make changes through the API (see main.reject_cross_site_changes): the configured
# ones plus, on Vercel, the project's own addresses.
ALLOWED_ORIGINS = list(
    dict.fromkeys(
        [_clean(o) for o in (os.getenv("CORS_ORIGINS") or "http://localhost:5173").split(",") if o.strip()]
        + [FRONTEND_URL]
        + ([VERCEL_PRODUCTION_URL] if VERCEL_PRODUCTION_URL else [])
        + _VERCEL_EXTRA_URLS
    )
)

# Cookies are marked Secure (HTTPS only) whenever the site itself is served over HTTPS.
COOKIE_SECURE = FRONTEND_URL.startswith("https://")
