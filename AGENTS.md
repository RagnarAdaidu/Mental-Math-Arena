# Repository Agent Instructions

## Project Layout

- `frontend/`: React, TypeScript, Vite, Tailwind CSS client.
- `backend/`: Python backend scaffold managed with `uv`.
- `openapi.yaml`: authoritative REST API contract for the frontend and backend.
- `AGENTS.md`: repository-wide implementation instructions.

## Backend Technology

Use the following stack unless the user explicitly requests a change:

- Python 3.12+
- FastAPI
- Pydantic 2
- SQLAlchemy or SQLModel
- PostgreSQL in production
- Alembic for migrations
- `uv` for dependency and virtual-environment management
- pytest, pytest-asyncio, and HTTPX for tests
- Uvicorn for local execution

## Dependency and Git Commands

For backend work, use `uv` for dependency management:

- `uv sync`
- `uv add <PACKAGE-NAME>`
- `uv run python <PYTHON-FILE>`

Regularly commit completed code to git. Keep commits focused and do not commit secrets or generated environment files.

## API Conventions

- Treat `openapi.yaml` as the source of truth for REST endpoints and response shapes.
- Do not expose passwords in any public or authenticated response.
- Password values are write-only inputs for signup and login.
- Authentication uses an HTTP-only, secure, SameSite cookie session unless the contract is deliberately changed.
- Return stable, machine-readable JSON errors using `code`, `message`, and optional `fields`.
- Use `400` for invalid input, `401` for missing/invalid authentication, `403` for forbidden operations, `404` for unknown resources, `409` for duplicate/conflicting operations, `422` for semantic validation, `410` for expired games, and `429` for rate limits.
- Never accept the client's number list during game submission. Create and store server-owned challenge numbers and calculate correctness server-side.
- Use an idempotency key for game submission so rapid or repeated submissions cannot award duplicate points.
- Keep ranking, accuracy, score, and streak calculations deterministic and unit-testable.
- Protect every authenticated route at the backend; frontend route protection is not authorization.
- Validate route identifiers and ownership of game histories and challenges.
- Use explicit database transactions for submissions and leaderboard/stat updates.

## Frontend Integration

- Preserve the existing feature-based frontend structure.
- Replace the mock API implementation only through an adapter that keeps UI-facing operations stable.
- Components and hooks must not access browser storage for backend state.
- Do not add localStorage session persistence when the backend uses HTTP-only cookies.
- Use `credentials: include` for browser API calls.
- Match frontend response fields to the OpenAPI components without leaking backend-only fields.
- Preserve loading, validation, empty, error, success, and unauthorized states.

## Python Structure

Prefer a feature-oriented package layout:

```text
backend/
  src/backend/
    main.py
    api/
      routes/
      dependencies.py
      error_handlers.py
    core/
      config.py
      security.py
    domain/
      models/
      schemas/
      services/
    infrastructure/
      database.py
      migrations/
    tests/
  pyproject.toml
  .python-version
```

Use clear module boundaries:

- `api`: FastAPI routers and transport models.
- `core`: configuration and security.
- `domain`: Pydantic schemas, entities, pure rules, and services.
- `infrastructure`: database setup and persistence implementations.
- `tests`: API, service, database, WebSocket, and integration tests.

## Data and Persistence

- Do not store plaintext passwords. Hash passwords with Argon2 or bcrypt.
- Create explicit models for users, game challenges, game submissions, game history, leaderboard snapshots, following relationships, preferences, and live player sessions.
- Add database uniqueness constraints for normalized email and username.
- Normalize emails to lowercase and trim usernames and email values.
- Generate UUID or ULID identifiers; do not expose sequential database IDs in public URLs unless explicitly required.
- Add indexes for leaderboard points, game history dates, active users, and following relationships.
- Use UTC for every timestamp and serialize as ISO 8601 date-time values.

## Game Rules

Keep arithmetic and scoring logic in pure Python functions under the domain layer.

Difficulty ranges:

- Easy: smaller numbers and fewer negative values.
- Medium: moderate numbers and mixed positive/negative values.
- Hard: larger numbers and complex combinations.

Supported challenge counts: `25`, `65`, and `100`.

Submission rules:

- Rejected for unknown or expired challenges.
- Rejected after the challenge is already submitted.
- Time taken must be a non-negative integer.
- Difference is absolute value of submitted minus correct answer.
- Accuracy must be bounded from `0` to `100`.
- Score and rank updates occur transactionally.

## Live Spectator API

- REST endpoints provide active-player discovery and snapshots.
- WebSocket endpoint: `/ws/live/players/{userId}`.
- Authenticate WebSocket connections using the same session mechanism.
- Broadcast a versioned event envelope containing `type`, `playerId`, `sequence`, `timestamp`, and `payload`.
- Supported event types:
  - `snapshot`
  - `progress`
  - `score`
  - `accuracy`
  - `elapsed`
  - `completed`
  - `disconnected`
- Implement reconnect and sequence handling; do not rely on browser timers for authoritative state.
- Maintain timer cleanup, disconnect cleanup, and subscriber cleanup on server shutdown or client disconnect.

## Testing

Implement meaningful tests before optional visual refinements.

Required backend coverage:

- Signup duplicate email and username.
- Login success, invalid credentials, logout, and session restoration.
- Protected route authorization.
- Password hashing and verification.
- Dashboard data and recent-history ordering.
- Challenge generation for all difficulties and counts.
- Correct, incorrect, positive, negative, and mixed arithmetic calculations.
- Submission, difference, accuracy, score, rank, and duplicate submission behavior.
- Expired challenge rejection.
- Deterministic leaderboard sorting and tied-score ordering.
- Search and period filtering.
- Follow/unfollow idempotency and self-follow rejection.
- Profile and game-history responses.
- Preference persistence.
- Active-player snapshots and WebSocket completion events.
- Timer cleanup and connection cleanup.

Use `TestClient` or AsyncClient for HTTP tests. Use FastAPI WebSocket test support for live streams.

## Quality Gates

Before considering backend work complete:

1. `uv run pytest` passes.
2. API responses match `openapi.yaml`.
3. `uv run uvicorn backend.main:app --reload` starts locally.
4. OpenAPI is generated and available from FastAPI.
5. Frontend tests and build remain passing.
6. No TODO comments or placeholder endpoints remain.
7. Secrets and credentials are environment-configured, never committed.

## Commands

Run from `backend/`:

```bash
uv sync
uv run uvicorn backend.main:app --reload --port 8000
uv run pytest
uv run ruff check .
uv run ruff format --check .
```

Run the frontend from `frontend/`:

```bash
npm install
npm run dev
npm test
npm run build
```
