# Security

This document describes how Adiuvare protects its users and their data, the security fixes that
have been made, and what still needs attention before the app is deployed publicly.

No system can be guaranteed to be impossible to break into. This is a record of the common attacks
the app was reviewed against and how each one is handled.

## Already protected

| Attack | How it's handled |
|---|---|
| **SQL injection** | Every database query uses parameters (`?` placeholders), so input is always treated as data and can never change the query. A title such as `x'); DROP TABLE items; --` is simply saved as text. |
| **Cross-site scripting (XSS)** | React escapes all text it displays, and the frontend never inserts raw HTML (`dangerouslySetInnerHTML`, `innerHTML` or `eval` are not used). |
| **Accessing someone else's data** | Every read, edit and delete is limited to the requester's own data: a signed-in user's schedules, or the guest's own browser data. Asking for another user's item or schedule returns "not found". |
| **Stolen session cookies** | Cookies are `HttpOnly` (scripts on the page can't read them), `SameSite=Lax` (not sent with requests from other websites), and `Secure` when the app runs on HTTPS. |
| **Leaked database** | Only a SHA-256 hash of each session cookie is stored, so a copy of the database doesn't contain working sessions. |
| **Leaked secrets** | `.env` (Google client secret) and `backend/data/` (the database) are gitignored and never committed. |

## Fixes made

| Problem | Fix | Tested result |
|---|---|---|
| **Login CSRF:** an attacker could send someone a link that finishes the attacker's own Google sign-in, quietly logging them in to the attacker's account | The sign-in "state" is also stored in a short-lived cookie, and the callback only completes in the browser that started the sign-in | Completing a sign-in from a different browser is rejected (400) |
| **Memory exhaustion:** calling the login URL over and over could fill the server's memory with unfinished sign-ins | Unfinished sign-ins expire after 10 minutes and are cleared; at most 10,000 can be pending at once | 20,000 expired entries were cleared on the next login |
| **CSRF on changes:** another site on `localhost` (cookies treat every port as the same site) could create, edit or delete data as the logged-in user | The backend refuses any change (`POST`, `PUT`, `PATCH`, `DELETE`) a browser sends from a page other than the app's own | Requests from other origins are blocked (403); the app itself and tools like curl still work |
| **No size limits:** unlimited text, items and imports could be used to fill the database | Instructor and location are limited to 200 characters, days and types can't repeat, a schedule holds up to 200 items, and a Google Calendar import holds up to 100 entries | Each limit is enforced (422 or 409) |
| **Leaky error messages:** Google's raw error replies, which can include account details, were passed back to the browser | Errors now show a short message without Google's reply | — |
| **Guest data leaking into accounts:** a guest's schedule was copied into the Google account they signed in to | Guest data is no longer moved into the account; it is deleted when the guest signs in | Guest items and settings are removed; the account's own data is untouched |
| **Bots creating guests and sign-ins:** the server quietly made a new guest for any request without a cookie, so a script could create unlimited guests and fill the database | **Cloudflare Turnstile** checks that a person is starting a guest session or signing in with Google. Guest ids are only issued after the check passes and are stored (hashed) on the server; requests with a missing or made-up guest id are refused | Without a token, or with one Cloudflare rejects: refused (403), and Google sign-in is sent back with a message. Made-up guest ids: refused (401). Tested against Cloudflare's own test keys |

These fixes were tested with automated requests against a throwaway database. The frontend's
dependencies were checked with `npm audit` (0 known vulnerabilities).

## Configuration that affects security

The backend only accepts changes from the addresses listed in `CORS_ORIGINS` in
`docker-compose.yml` (by default `http://localhost:5173`). If you open the app from another
address, such as `http://127.0.0.1:5173` or your computer's network IP from a phone, add it to
the list, separated by commas, or saving will fail:

```yaml
- CORS_ORIGINS=http://localhost:5173,http://192.168.1.10:5173
```

## Before deploying publicly

The current setup is meant for local development. Before putting the app on the internet:

- **Use production servers.** The app runs on development servers (`uvicorn --reload` and the Vite
  dev server) that listen on every network interface. Build the frontend (`npm run build`) and serve
  it with a production web server, and run the backend without `--reload`.
- **Use HTTPS.** Set `FRONTEND_URL` to an `https://` address so cookies are marked `Secure`.
- **Add security headers**, such as `Content-Security-Policy`, `X-Content-Type-Options` and
  `Strict-Transport-Security`, in the web server or as backend middleware.
- **Set the Turnstile keys.** Without `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` the bot check is
  off, and anyone can create guest sessions with a script.
- **Add rate limiting.** Turnstile stops scripts from starting sessions, but someone with a valid
  session can still send many requests.
- **Protect stored Google tokens.** Google access and refresh tokens are stored unencrypted in the
  database. Keep the database file private, or encrypt the tokens.
- **Hide the API docs.** FastAPI's interactive docs are available at `/docs`; disable them in
  production with `FastAPI(docs_url=None, redoc_url=None)`.
- **Check backend dependencies** with `pip-audit`, and pin versions in `requirements.txt`.

## Reporting a problem

If you find a security issue, tell the project team privately rather than opening a public issue.
