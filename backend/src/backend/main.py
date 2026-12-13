from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

from fastapi import (
    Depends,
    FastAPI,
    Header,
    HTTPException,
    Path,
    Query,
    Request,
    Response,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.api.schemas import (
    AuthenticatedUser,
    GameSubmission,
    LoginRequest,
    PlayerProfile,
    PreferencesUpdate,
    PublicUser,
    SignupRequest,
    StartGameRequest,
    UserListResponse,
)
from backend.core.config import (
    FRONTEND_ORIGINS,
    SESSION_COOKIE_NAME,
    SESSION_MAX_AGE_SECONDS,
)
from backend.core.security import hash_password, secure_cookies, verify_password
from backend.domain.game_rules import accuracy_for, generate_numbers, score_for
from backend.infrastructure.mock_database import MockDatabase, database


def api_error(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message})


def _public_user(user: dict[str, Any]) -> dict[str, Any]:
    return {
        key: value
        for key, value in user.items()
        if key not in {"email", "password_hash"}
    }


def _rank(db: MockDatabase, user_id: str) -> int:
    return next(
        (
            index
            for index, entry in enumerate(db.leaderboard(), start=1)
            if entry["id"] == user_id
        ),
        len(db.users) + 1,
    )


def _pagination(limit: int, offset: int, total: int) -> dict[str, int]:
    return {"limit": limit, "offset": offset, "total": total}


class LiveConnections:
    def __init__(self) -> None:
        self.connections: dict[str, set[WebSocket]] = {}
        self.sequences: dict[str, int] = {}
        self.lock = asyncio.Lock()

    async def connect(self, player_id: str, websocket: WebSocket) -> int:
        async with self.lock:
            self.connections.setdefault(player_id, set()).add(websocket)
            sequence = self.sequences.get(player_id, 0) + 1
            self.sequences[player_id] = sequence
            return sequence

    async def disconnect(self, player_id: str, websocket: WebSocket) -> None:
        async with self.lock:
            sockets = self.connections.get(player_id)
            if sockets:
                sockets.discard(websocket)
                if not sockets:
                    self.connections.pop(player_id, None)

    async def publish(
        self, player_id: str, event_type: str, payload: dict[str, Any]
    ) -> None:
        async with self.lock:
            sockets = tuple(self.connections.get(player_id, ()))
            if not sockets:
                return
            sequence = self.sequences.get(player_id, 0) + 1
            self.sequences[player_id] = sequence
        event = {
            "type": event_type,
            "playerId": player_id,
            "sequence": sequence,
            "timestamp": datetime.now(UTC).isoformat(),
            "payload": payload,
        }
        stale = []
        for websocket in sockets:
            try:
                await websocket.send_json(event)
            except (RuntimeError, WebSocketDisconnect):
                stale.append(websocket)
        for websocket in stale:
            await self.disconnect(player_id, websocket)

    async def clear(self) -> None:
        async with self.lock:
            self.connections.clear()


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    await app.state.live_connections.clear()


app = FastAPI(
    title="MindSprint Mental Math Arena API", version="1.0.0", lifespan=lifespan
)
app.state.database = database
app.state.live_connections = LiveConnections()
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(FRONTEND_ORIGINS),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "Idempotency-Key"],
)


@app.exception_handler(HTTPException)
async def http_error_handler(request: Request, exc: HTTPException) -> JSONResponse:
    detail = exc.detail
    if isinstance(detail, dict) and "code" in detail and "message" in detail:
        payload = detail
    else:
        codes = {
            400: "INVALID_REQUEST",
            401: "UNAUTHORIZED",
            403: "FORBIDDEN",
            404: "NOT_FOUND",
            409: "CONFLICT",
            410: "GAME_EXPIRED",
            429: "RATE_LIMITED",
        }
        payload = {
            "code": codes.get(exc.status_code, "REQUEST_FAILED"),
            "message": str(detail),
        }
    return JSONResponse(
        status_code=exc.status_code, content=payload, headers=exc.headers
    )


@app.exception_handler(RequestValidationError)
async def validation_error_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    fields = [
        {
            "field": ".".join(str(part) for part in error["loc"] if part != "body"),
            "message": error["msg"],
        }
        for error in exc.errors()
    ]
    return JSONResponse(
        status_code=400,
        content={
            "code": "INVALID_REQUEST",
            "message": "Request validation failed.",
            "fields": fields,
        },
    )


def require_user(request: Request) -> dict[str, Any]:
    db: MockDatabase = request.app.state.database
    token = request.cookies.get(SESSION_COOKIE_NAME)
    with db.lock:
        user_id = db.sessions.get(token or "")
        user = db.users.get(user_id or "")
        if user is None:
            raise api_error(401, "UNAUTHORIZED", "Authentication is required.")
        return user


def optional_user(request: Request) -> dict[str, Any] | None:
    db: MockDatabase = request.app.state.database
    token = request.cookies.get(SESSION_COOKIE_NAME)
    with db.lock:
        user_id = db.sessions.get(token or "")
        return db.users.get(user_id or "")


def _set_session(response: Response, token: str) -> None:
    response.set_cookie(
        SESSION_COOKIE_NAME,
        token,
        max_age=SESSION_MAX_AGE_SECONDS,
        httponly=True,
        secure=secure_cookies(),
        samesite="lax",
        path="/",
    )


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/auth/signup", status_code=201, response_model=AuthenticatedUser)
def signup(body: SignupRequest, response: Response, request: Request) -> dict[str, Any]:
    db: MockDatabase = request.app.state.database
    username = body.username.strip()
    email = body.email.strip().lower()
    if len(username) < 2:
        raise api_error(
            400,
            "INVALID_REQUEST",
            "Username must contain at least two non-space characters.",
        )
    with db.lock:
        if any(
            user["email"].casefold() == email.casefold() for user in db.users.values()
        ):
            raise api_error(409, "DUPLICATE_EMAIL", "That email is already registered.")
        if any(
            user["username"].casefold() == username.casefold()
            for user in db.users.values()
        ):
            raise api_error(
                409, "DUPLICATE_USERNAME", "That username is already taken."
            )
        user = db.add_user(username, email, hash_password(body.password))
        token = db.create_session(user["id"])
    _set_session(response, token)
    return db.public_user(user)


@app.post("/auth/login", response_model=AuthenticatedUser)
def login(body: LoginRequest, response: Response, request: Request) -> dict[str, Any]:
    db: MockDatabase = request.app.state.database
    email = body.email.strip().lower()
    with db.lock:
        user = next(
            (
                item
                for item in db.users.values()
                if item["email"].casefold() == email.casefold()
            ),
            None,
        )
        if user is None or not verify_password(body.password, user["password_hash"]):
            raise api_error(
                401, "INVALID_CREDENTIALS", "Email or password is incorrect."
            )
        token = db.create_session(user["id"])
    _set_session(response, token)
    return db.public_user(user)


@app.post("/auth/logout", status_code=204)
def logout(
    response: Response, request: Request, user: dict = Depends(require_user)
) -> Response:
    db: MockDatabase = request.app.state.database
    token = request.cookies.get(SESSION_COOKIE_NAME, "")
    with db.lock:
        db.sessions.pop(token, None)
    response.delete_cookie(
        SESSION_COOKIE_NAME,
        path="/",
        httponly=True,
        secure=secure_cookies(),
        samesite="lax",
    )
    response.status_code = 204
    return response


@app.get("/auth/me", response_model=AuthenticatedUser)
def me(request: Request, user: dict = Depends(require_user)) -> dict[str, Any]:
    db: MockDatabase = request.app.state.database
    return db.public_user(user)


@app.get("/dashboard")
def dashboard(request: Request, user: dict = Depends(require_user)) -> dict[str, Any]:
    db: MockDatabase = request.app.state.database
    with db.lock:
        return {
            "rank": _rank(db, user["id"]),
            "gamesPlayed": user["gamesPlayed"],
            "bestScore": user["bestScore"],
            "averageAccuracy": user["averageAccuracy"],
            "streak": user["streak"],
            "recentActivity": list(db.history.get(user["id"], []))[:5],
        }


@app.get("/users", response_model=UserListResponse)
def list_users(
    request: Request,
    search: str = "",
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: dict = Depends(require_user),
) -> dict[str, Any]:
    db: MockDatabase = request.app.state.database
    with db.lock:
        items = [
            _public_user(item)
            for item in db.users.values()
            if search.casefold() in item["username"].casefold()
        ]
    return {
        "items": items[offset : offset + limit],
        "pagination": _pagination(limit, offset, len(items)),
    }


@app.get("/users/{userId}", response_model=PublicUser)
def get_user(request: Request, user_id: str = Path(alias="userId")) -> dict[str, Any]:
    db: MockDatabase = request.app.state.database
    user = db.users.get(user_id)
    if user is None:
        raise api_error(404, "NOT_FOUND", "Player was not found.")
    return _public_user(user)


@app.get("/users/{userId}/stats", response_model=PlayerProfile)
def get_user_stats(
    request: Request,
    viewer: dict = Depends(require_user),
    user_id: str = Path(alias="userId"),
) -> dict[str, Any]:
    db: MockDatabase = request.app.state.database
    with db.lock:
        user = db.users.get(user_id)
        if user is None:
            raise api_error(404, "NOT_FOUND", "Player was not found.")
        return {
            "user": _public_user(user),
            "rank": _rank(db, user_id),
            "history": list(db.history.get(user_id, [])),
            "isFollowing": user_id in db.following.get(viewer["id"], set()),
        }


@app.get("/leaderboard")
def leaderboard(
    request: Request,
    period: str = Query(default="global", pattern="^(global|weekly|daily)$"),
    search: str = "",
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    db: MockDatabase = request.app.state.database
    user = optional_user(request)
    factor = {"global": 1, "weekly": 0.88, "daily": 0.72}[period]
    entries = [
        {**entry, "totalPoints": round(entry["totalPoints"] * factor)}
        for entry in db.leaderboard()
        if search.casefold() in entry["username"].casefold()
    ]
    entries.sort(
        key=lambda item: (
            -item["totalPoints"],
            -item["accuracy"],
            item["username"].casefold(),
        )
    )
    position = next(
        (
            index
            for index, entry in enumerate(entries, start=1)
            if user and entry["id"] == user["id"]
        ),
        None,
    )
    return {
        "period": period,
        "entries": entries[offset : offset + limit],
        "pagination": _pagination(limit, offset, len(entries)),
        "currentUserPosition": position,
    }


@app.get("/me/following")
def get_following(
    request: Request, user: dict = Depends(require_user)
) -> dict[str, list[str]]:
    db: MockDatabase = request.app.state.database
    return {"playerIds": sorted(db.following.get(user["id"], set()))}


@app.put("/users/{userId}/follow", status_code=204)
def follow(
    request: Request,
    user: dict = Depends(require_user),
    user_id: str = Path(alias="userId"),
) -> Response:
    db: MockDatabase = request.app.state.database
    with db.lock:
        if user_id not in db.users:
            raise api_error(404, "NOT_FOUND", "Player was not found.")
        if user_id == user["id"]:
            raise api_error(409, "SELF_FOLLOW", "You cannot follow yourself.")
        db.following.setdefault(user["id"], set()).add(user_id)
    return Response(status_code=204)


@app.delete("/users/{userId}/follow", status_code=204)
def unfollow(
    request: Request,
    user: dict = Depends(require_user),
    user_id: str = Path(alias="userId"),
) -> Response:
    db: MockDatabase = request.app.state.database
    with db.lock:
        if user_id not in db.users:
            raise api_error(404, "NOT_FOUND", "Player was not found.")
        db.following.setdefault(user["id"], set()).discard(user_id)
    return Response(status_code=204)


@app.post("/games", status_code=201)
def start_game(
    body: StartGameRequest, request: Request, user: dict = Depends(require_user)
) -> dict[str, Any]:
    db: MockDatabase = request.app.state.database
    started_at = datetime.now(UTC)
    challenge_id = uuid4().hex
    numbers = generate_numbers(body.difficulty, body.count)
    challenge = {
        "id": challenge_id,
        "ownerId": user["id"],
        "difficulty": body.difficulty,
        "count": body.count,
        "numbers": numbers,
        "startedAt": started_at.isoformat(),
        "expiresAt": (started_at + timedelta(seconds=90)).isoformat(),
        "submitted": False,
    }
    with db.lock:
        db.challenges[challenge_id] = challenge
        db.active_players[user["id"]] = {
            "id": user["id"],
            "username": user["username"],
            "avatar": user["avatar"],
            "currentScore": 0,
            "difficulty": body.difficulty,
            "completed": 0,
            "total": body.count,
            "elapsed": 0,
            "status": "Playing",
            "accuracy": 0,
        }
    return {
        key: value
        for key, value in challenge.items()
        if key not in {"ownerId", "submitted"}
    }


@app.get("/games/{gameId}")
def get_game(
    request: Request,
    user: dict = Depends(require_user),
    game_id: str = Path(alias="gameId"),
) -> dict[str, Any]:
    db: MockDatabase = request.app.state.database
    challenge = db.challenges.get(game_id)
    if challenge is None or challenge["ownerId"] != user["id"]:
        raise api_error(404, "NOT_FOUND", "Challenge was not found.")
    return {
        key: value
        for key, value in challenge.items()
        if key not in {"ownerId", "submitted", "submission", "result", "idempotencyKey"}
    }


@app.post("/games/{gameId}/submissions")
async def submit_game(
    body: GameSubmission,
    request: Request,
    game_id: str = Path(alias="gameId"),
    idempotency_key: str | None = Header(
        default=None, alias="Idempotency-Key", max_length=128
    ),
    user: dict = Depends(require_user),
) -> dict[str, Any]:
    db: MockDatabase = request.app.state.database
    with db.lock:
        challenge = db.challenges.get(game_id)
        if challenge is None or challenge["ownerId"] != user["id"]:
            raise api_error(404, "NOT_FOUND", "Challenge was not found.")
        if challenge["submitted"]:
            if (
                challenge.get("idempotencyKey") == idempotency_key
                and challenge.get("submission") == body.model_dump()
            ):
                return challenge["result"]
            raise api_error(
                409, "ALREADY_SUBMITTED", "This challenge has already been submitted."
            )
        if datetime.now(UTC) > datetime.fromisoformat(challenge["expiresAt"]):
            raise api_error(410, "GAME_EXPIRED", "This challenge has expired.")

        correct_answer = sum(challenge["numbers"])
        accuracy = accuracy_for(body.submittedAnswer, correct_answer)
        points = score_for(
            challenge["difficulty"], accuracy, body.timeTaken, challenge["count"]
        )
        user["totalPoints"] += points
        user["gamesPlayed"] += 1
        user["bestScore"] = max(user["bestScore"], points)
        user["averageAccuracy"] = round(
            ((user["averageAccuracy"] * (user["gamesPlayed"] - 1)) + accuracy)
            / user["gamesPlayed"]
        )
        user["streak"] = user["streak"] + 1 if accuracy == 100 else 0
        result = {
            "submittedAnswer": body.submittedAnswer,
            "correctAnswer": correct_answer,
            "difference": abs(body.submittedAnswer - correct_answer),
            "timeTaken": body.timeTaken,
            "accuracy": accuracy,
            "pointsEarned": points,
            "rankAchieved": _rank(db, user["id"]),
        }
        history_entry = {
            "id": uuid4().hex,
            "date": datetime.now(UTC).isoformat(),
            "score": points,
            "accuracy": accuracy,
            "timeTaken": body.timeTaken,
            "difficulty": challenge["difficulty"],
            "correctAnswer": correct_answer,
            "submittedAnswer": body.submittedAnswer,
        }
        db.history.setdefault(user["id"], []).insert(0, history_entry)
        challenge.update(
            {
                "submitted": True,
                "submission": body.model_dump(),
                "idempotencyKey": idempotency_key,
                "result": result,
            }
        )
        player = db.active_players.get(user["id"])
        if player:
            player.update(
                {
                    "currentScore": points,
                    "completed": challenge["count"],
                    "elapsed": body.timeTaken,
                    "accuracy": accuracy,
                    "status": "Completed",
                }
            )

    if player:
        connections: LiveConnections = request.app.state.live_connections
        for event_type in ("progress", "score", "accuracy", "completed"):
            await connections.publish(user["id"], event_type, player.copy())
    return result


@app.get("/me/game-history")
def game_history(
    request: Request,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: dict = Depends(require_user),
) -> dict[str, Any]:
    db: MockDatabase = request.app.state.database
    items = list(db.history.get(user["id"], []))
    return {
        "items": items[offset : offset + limit],
        "pagination": _pagination(limit, offset, len(items)),
    }


@app.get("/live/players")
def live_players(
    request: Request,
    following_only: bool = Query(default=False, alias="followingOnly"),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: dict = Depends(require_user),
) -> dict[str, Any]:
    db: MockDatabase = request.app.state.database
    with db.lock:
        followed = db.following.get(user["id"], set())
        items = [
            dict(player)
            for player_id, player in db.active_players.items()
            if not following_only or player_id in followed
        ]
    return {
        "items": items[offset : offset + limit],
        "pagination": _pagination(limit, offset, len(items)),
    }


@app.get("/live/players/{userId}")
def get_live_player(
    request: Request,
    user: dict = Depends(require_user),
    user_id: str = Path(alias="userId"),
) -> dict[str, Any]:
    db: MockDatabase = request.app.state.database
    player = db.active_players.get(user_id)
    if player is None:
        raise api_error(404, "NOT_FOUND", "Player is not active.")
    return dict(player)


@app.websocket("/ws/live/players/{userId}")
async def live_player_stream(websocket: WebSocket, userId: str) -> None:
    user_id = userId
    db: MockDatabase = websocket.app.state.database
    token = websocket.cookies.get(SESSION_COOKIE_NAME, "")
    with db.lock:
        viewer_id = db.sessions.get(token)
        player = db.active_players.get(user_id)
    if viewer_id not in db.users:
        await websocket.close(code=4401)
        return
    if player is None:
        await websocket.close(code=4404)
        return
    await websocket.accept()
    manager: LiveConnections = websocket.app.state.live_connections
    sequence = await manager.connect(user_id, websocket)
    await websocket.send_json(
        {
            "type": "snapshot",
            "playerId": user_id,
            "sequence": sequence,
            "timestamp": datetime.now(UTC).isoformat(),
            "payload": dict(player),
        }
    )
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        await manager.disconnect(user_id, websocket)


@app.get("/me/preferences")
def get_preferences(
    request: Request, user: dict = Depends(require_user)
) -> dict[str, Any]:
    db: MockDatabase = request.app.state.database
    return dict(db.preferences.get(user["id"], {"matchNotifications": True}))


@app.patch("/me/preferences")
def update_preferences(
    body: PreferencesUpdate, request: Request, user: dict = Depends(require_user)
) -> dict[str, Any]:
    if body.matchNotifications is None:
        raise api_error(
            400, "INVALID_REQUEST", "At least one preference must be provided."
        )
    db: MockDatabase = request.app.state.database
    with db.lock:
        preferences = db.preferences.setdefault(
            user["id"], {"matchNotifications": True}
        )
        preferences["matchNotifications"] = body.matchNotifications
        return dict(preferences)


def run() -> None:
    import uvicorn

    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000)
