# MindSprint Backend

FastAPI backend using SQLAlchemy 2 and Alembic. SQLite is the local-development and test default; production can use PostgreSQL by setting `DATABASE_URL`. Both use the same schema and migration history.

## Run

From this directory:

```bash
uv sync
uv run alembic upgrade head
uv run uvicorn backend.main:app --reload --port 8000
```

Interactive API documentation is available at `http://localhost:8000/docs`. Create an account through the frontend or `POST /auth/signup`.

SQLite stores data in `mindsprint.db` in this directory by default. To use PostgreSQL, configure the connection in the environment and run the same migration:

```bash
export DATABASE_URL='postgresql+psycopg://USER:PASSWORD@HOST:5432/DATABASE'
uv run alembic upgrade head
uv run uvicorn backend.main:app --reload --port 8000
```

Use a secret manager or environment configuration for production credentials; do not commit database URLs containing secrets. Create a new migration after model changes with `uv run alembic revision --autogenerate -m "describe change"`, review it, and apply it with `uv run alembic upgrade head`.

Set `MINDSPRINT_COOKIE_SECURE=1` when serving over HTTPS. Local HTTP development leaves the cookie's Secure flag disabled. Frontend origins can be configured with the comma-separated `MINDSPRINT_FRONTEND_ORIGINS` environment variable.

## Tests

```bash
uv run pytest
```

The REST API follows `../openapi.yaml`; passwords are Argon2-hashed, sessions use HTTP-only cookies, and game submissions are scored against server-owned challenge numbers inside database transactions.
