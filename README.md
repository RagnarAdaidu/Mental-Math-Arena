# MindSprint Mental Math Arena

## Run with Docker Compose

Copy `.env.example` to `.env`, set a non-empty `POSTGRES_PASSWORD` in `.env`, then start the stack from the repository root:

```bash
cp .env.example .env
docker compose up --build
```

Open `http://localhost:8080`. Nginx serves the frontend and proxies API and WebSocket requests. The backend waits for PostgreSQL, applies Alembic migrations at startup, and then starts FastAPI. PostgreSQL data is stored in the `postgres_data` named volume.

Database credentials are read from `.env`, which is ignored by Git; no database password is committed. Choose a unique password before the first start. Changing `POSTGRES_PASSWORD` after PostgreSQL has initialized its persistent volume does not rotate the database role password. To stop the stack without deleting data, run `docker compose down`; `docker compose down -v` also deletes the PostgreSQL data volume, so only use `-v` when you intend to erase that data.

## Run services locally

See [backend/README.md](backend/README.md) and [frontend/README.md](frontend/README.md) for running each service outside Docker.