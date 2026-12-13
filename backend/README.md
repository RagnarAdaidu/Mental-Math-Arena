# MindSprint Backend

FastAPI development backend with a resettable in-memory mock database. State is process-local and is cleared when the server restarts; it is intended for local development and tests, not production persistence.

## Run

From this directory:

```bash
uv sync
uv run uvicorn backend.main:app --reload --port 8000
```

Interactive API documentation is available at `http://localhost:8000/docs`. The seeded demo account is `demo@mindsprint.com` with password `demo123`.

Set `MINDSPRINT_COOKIE_SECURE=1` when serving over HTTPS. Local HTTP development leaves the cookie's Secure flag disabled. Frontend origins can be configured with the comma-separated `MINDSPRINT_FRONTEND_ORIGINS` environment variable.

## Tests

```bash
uv run pytest
```

The REST API follows `../openapi.yaml`; passwords are Argon2-hashed, sessions use HTTP-only cookies, and game submissions are scored against server-owned challenge numbers.
