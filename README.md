# MindSprint Mental Math Arena

## Deploy with Docker Compose

Copy `.env.example` to `.env`, set a non-empty `POSTGRES_PASSWORD` in `.env`, then start the stack from the repository root:

```bash
cp .env.example .env
docker compose up --build
```

Open `http://localhost:8080`. The frontend and FastAPI backend are built into and served from a single `app` container; Nginx serves the frontend and proxies API and WebSocket requests to FastAPI. The app waits for PostgreSQL, applies Alembic migrations at startup, and then starts both services under process supervision. PostgreSQL remains a separate service, and its data is stored in the `postgres_data` named volume.

Database credentials are read from `.env`, which is ignored by Git; no database password is committed. Choose a unique password before the first start. Changing `POSTGRES_PASSWORD` after PostgreSQL has initialized its persistent volume does not rotate the database role password. To stop the stack without deleting data, run `docker compose down`; `docker compose down -v` also deletes the PostgreSQL data volume, so only use `-v` when you intend to erase that data.

For production behind HTTPS, set `MINDSPRINT_COOKIE_SECURE=1` in `.env` and recreate the app container with `docker compose up -d app`. Set `APP_PORT` to change the host port.

## Deploy to Render

The root `render.yaml` configures a free Render web service and a free managed PostgreSQL database. To deploy:

1. Push this repository to GitHub.
2. In Render, choose **New → Blueprint**, connect the repository, and select the branch to deploy.
3. Confirm Render shows the free plans and no charges before applying the Blueprint.
4. When deployment finishes, open the web service's `onrender.com` URL.

Render builds the app from the root `Dockerfile`, provides the database connection, and supplies the web-service port. The app container applies database migrations when it starts. Keep the database private; the Blueprint does not expose a database port.

GitHub Actions runs the frontend and backend test suites for pushes and pull requests. To deploy only after both suites pass, create a deploy hook for the Render web service and add its URL as the `RENDER_DEPLOY_HOOK_URL` Actions secret in the GitHub repository (**Settings → Secrets and variables → Actions**). The Blueprint disables Render's automatic deploys; pushes to the repository's default branch deploy through the hook after tests pass. Pull requests run tests but do not deploy.

Free web services can go to sleep when idle and take time to wake up. Render's free PostgreSQL databases are temporary and expire after 30 days, so this setup is for demos and testing, not important or permanent data. Check Render's current plan details before creating the Blueprint; if a free plan is unavailable, do not apply a paid plan unless you want to pay.

## Run services locally

See [backend/README.md](backend/README.md) and [frontend/README.md](frontend/README.md) for running each service outside Docker.