"""Cloudflare Turnstile: checks that a sign-in or a new guest session comes from a person, not a script.

The browser shows Cloudflare's widget, which hands it a one-time token; the backend sends that token to
Cloudflare with the secret key and only proceeds if Cloudflare confirms it. Tokens work once and expire
after a few minutes, so a script can't reuse one to create many guests.

Leaving both keys unset turns the check off, so the app still runs for anyone who hasn't set them up.
"""

import json
import logging
import os
import urllib.error
import urllib.parse
import urllib.request

logger = logging.getLogger("uvicorn.error")

SITE_KEY = os.getenv("TURNSTILE_SITE_KEY", "")
SECRET_KEY = os.getenv("TURNSTILE_SECRET_KEY", "")
VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"


def enabled() -> bool:
    return bool(SITE_KEY and SECRET_KEY)


def verify(token: str | None, remote_ip: str | None = None) -> bool:
    """Whether Cloudflare confirms this token; always True when Turnstile is turned off."""
    if not enabled():
        return True
    # Real tokens are a few hundred characters; anything outside that isn't worth asking about.
    if not token or len(token) > 2048:
        return False
    data = {"secret": SECRET_KEY, "response": token}
    if remote_ip:
        data["remoteip"] = remote_ip
    request = urllib.request.Request(
        VERIFY_URL,
        data=urllib.parse.urlencode(data).encode(),
        method="POST",
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            result = json.loads(response.read().decode())
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        # Fail closed: if Cloudflare can't be asked, the request isn't let through unchecked.
        logger.warning("Turnstile verification could not reach Cloudflare: %r", exc)
        return False
    if not result.get("success"):
        logger.info("Turnstile rejected a token: %s", result.get("error-codes"))
        return False
    return True
