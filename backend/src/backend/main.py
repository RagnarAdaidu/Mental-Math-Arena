from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from typing import Any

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
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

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
from backend.infrastructure.database import SessionFactory, engine, get_session
from backend.infrastructure.models import (
    Follow,
    GameChallenge,
    GameHistory,
    LeaderboardSnapshot,
    LivePlayerSession,
    User,
    UserPreference,
    UserSession,
)
from backend.infrastructure.models import GameSubmission as GameSubmissionRecord


def api_error(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message})


def _public_user(user: User, include_email: bool = False) -> dict[str, Any]:
    public = {
        "id": user.id,
        "username": user.username,
        "avatar": user.avatar,
        "totalPoints": user.total_points,
        "gamesPlayed": user.games_played,
        "bestScore": user.best_score,
        "averageAccuracy": user.average_accuracy,
        "streak": user.streak,
    }
    if include_email:
        public["email"] = user.email
    return public


def _rank(session: Session, user_id: str) -> int:
    users = session.scalars(select(User)).all()
    users = sorted(
        users,
        key=lambda item: (
            -item.total_points,
            -item.average_accuracy,
            item.username.casefold(),
        ),
    )
    return next(
        (index for index, item in enumerate(users, start=1) if item.id == user_id),
        len(users) + 1,
    )


def _pagination(limit: int, offset: int, total: int) -> dict[str, int]:
    return {"limit": limit, "offset": offset, "total": total}


def _utc_iso(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return value.astimezone(UTC).isoformat()


def _history_entry(entry: GameHistory) -> dict[str, Any]:
    return {
        "id": entry.id,
        "date": _utc_iso(entry.played_at),
        "score": entry.score,
        "accuracy": entry.accuracy,
        "timeTaken": entry.time_taken,
        "difficulty": entry.difficulty,
        "correctAnswer": entry.correct_answer,
        "submittedAnswer": entry.submitted_answer,
    }


def _active_player(session: Session, user_id: str) -> dict[str, Any] | None:
    active = session.get(LivePlayerSession, user_id)
    if active is None:
        return None
    expires_at = active.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=UTC)
    if expires_at <= datetime.now(UTC):
        session.delete(active)
        return None
    return dict(active.payload)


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
    if app.state.engine is engine:
        app.state.engine.dispose()


app = FastAPI(
    title="MindSprint Mental Math Arena API", version="1.0.0", lifespan=lifespan
)
app.state.engine = engine
app.state.session_factory = SessionFactory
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


def require_user(request: Request, session: Session = Depends(get_session)) -> User:
    token = request.cookies.get(SESSION_COOKIE_NAME)
    stored_session = session.get(UserSession, token or "")
    if stored_session is None:
        raise api_error(401, "UNAUTHORIZED", "Authentication is required.")
    expires_at = stored_session.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=UTC)
    if expires_at <= datetime.now(UTC):
        session.delete(stored_session)
        session.commit()
        raise api_error(401, "UNAUTHORIZED", "Authentication is required.")
    user = session.get(User, stored_session.user_id)
    if user is None:
        raise api_error(401, "UNAUTHORIZED", "Authentication is required.")
    return user


def optional_user(
    request: Request, session: Session = Depends(get_session)
) -> User | None:
    token = request.cookies.get(SESSION_COOKIE_NAME)
    stored_session = session.get(UserSession, token or "")
    if stored_session is None:
        return None
    expires_at = stored_session.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=UTC)
    if expires_at <= datetime.now(UTC):
        session.delete(stored_session)
        session.commit()
        return None
    return session.get(User, stored_session.user_id)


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
def signup(
    body: SignupRequest,
    response: Response,
    session: Session = Depends(get_session),
) -> dict[str, Any]:
    username = body.username.strip()
    email = body.email.strip().lower()
    if len(username) < 2:
        raise api_error(
            400,
            "INVALID_REQUEST",
            "Username must contain at least two non-space characters.",
        )
    if session.scalar(select(User.id).where(User.email == email)):
        raise api_error(409, "DUPLICATE_EMAIL", "That email is already registered.")
    normalized_username = username.casefold()
    if session.scalar(
        select(User.id).where(User.username_normalized == normalized_username)
    ):
        raise api_error(409, "DUPLICATE_USERNAME", "That username is already taken.")
    user = User(
        username=username,
        username_normalized=normalized_username,
        email=email,
        password_hash=hash_password(body.password),
        avatar=username[:2].upper(),
        created_at=datetime.now(UTC),
    )
    session.add(user)
    session.flush()
    session.add(UserPreference(user_id=user.id, match_notifications=True))
    stored_session = UserSession(
        user_id=user.id,
        expires_at=datetime.now(UTC) + timedelta(seconds=SESSION_MAX_AGE_SECONDS),
    )
    session.add(stored_session)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        if session.scalar(select(User.id).where(User.email == email)):
            raise api_error(
                409, "DUPLICATE_EMAIL", "That email is already registered."
            ) from None
        raise api_error(
            409, "DUPLICATE_USERNAME", "That username is already taken."
        ) from None
    _set_session(response, stored_session.token)
    return _public_user(user, include_email=True)


@app.post("/auth/login", response_model=AuthenticatedUser)
def login(
    body: LoginRequest,
    response: Response,
    session: Session = Depends(get_session),
) -> dict[str, Any]:
    email = body.email.strip().lower()
    user = session.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(body.password, user.password_hash):
        raise api_error(401, "INVALID_CREDENTIALS", "Email or password is incorrect.")
    stored_session = UserSession(
        user_id=user.id,
        expires_at=datetime.now(UTC) + timedelta(seconds=SESSION_MAX_AGE_SECONDS),
    )
    session.add(stored_session)
    session.commit()
    _set_session(response, stored_session.token)
    return _public_user(user, include_email=True)


@app.post("/auth/logout", status_code=204)
def logout(
    response: Response,
    request: Request,
    user: User = Depends(require_user),
    session: Session = Depends(get_session),
) -> Response:
    token = request.cookies.get(SESSION_COOKIE_NAME, "")
    stored_session = session.get(UserSession, token)
    if stored_session is not None:
        session.delete(stored_session)
        session.commit()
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
def me(user: User = Depends(require_user)) -> dict[str, Any]:
    return _public_user(user, include_email=True)


@app.get("/dashboard")
def dashboard(
    session: Session = Depends(get_session), user: User = Depends(require_user)
) -> dict[str, Any]:
    history = session.scalars(
        select(GameHistory)
        .where(GameHistory.user_id == user.id)
        .order_by(GameHistory.played_at.desc())
        .limit(5)
    ).all()
    return {
        "rank": _rank(session, user.id),
        "gamesPlayed": user.games_played,
        "bestScore": user.best_score,
        "averageAccuracy": user.average_accuracy,
        "streak": user.streak,
        "recentActivity": [_history_entry(entry) for entry in history],
    }


@app.get("/users", response_model=UserListResponse)
def list_users(
    request: Request,
    session: Session = Depends(get_session),
    search: str = "",
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: dict = Depends(require_user),
) -> dict[str, Any]:
    users = session.scalars(select(User).order_by(User.username_normalized)).all()
    items = [
        _public_user(item)
        for item in users
        if search.casefold() in item.username.casefold()
    ]
    return {
        "items": items[offset : offset + limit],
        "pagination": _pagination(limit, offset, len(items)),
    }


@app.get("/users/{userId}", response_model=PublicUser)
def get_user(
    session: Session = Depends(get_session), user_id: str = Path(alias="userId")
) -> dict[str, Any]:
    user = session.get(User, user_id)
    if user is None:
        raise api_error(404, "NOT_FOUND", "Player was not found.")
    return _public_user(user)


@app.get("/users/{userId}/stats", response_model=PlayerProfile)
def get_user_stats(
    request: Request,
    session: Session = Depends(get_session),
    viewer: User = Depends(require_user),
    user_id: str = Path(alias="userId"),
) -> dict[str, Any]:
    user = session.get(User, user_id)
    if user is None:
        raise api_error(404, "NOT_FOUND", "Player was not found.")
    history = session.scalars(
        select(GameHistory)
        .where(GameHistory.user_id == user_id)
        .order_by(GameHistory.played_at.desc())
    ).all()
    is_following = (
        session.scalar(
            select(Follow.id).where(
                Follow.follower_id == viewer.id, Follow.followed_id == user_id
            )
        )
        is not None
    )
    return {
        "user": _public_user(user),
        "rank": _rank(session, user_id),
        "history": [_history_entry(entry) for entry in history],
        "isFollowing": is_following,
    }


@app.get("/leaderboard")
def leaderboard(
    request: Request,
    session: Session = Depends(get_session),
    period: str = Query(default="global", pattern="^(global|weekly|daily)$"),
    search: str = "",
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    user = optional_user(request, session)
    factor = {"global": 1, "weekly": 0.88, "daily": 0.72}[period]
    entries = [
        {
            "id": item.id,
            "username": item.username,
            "avatar": item.avatar,
            "totalPoints": round(item.total_points * factor),
            "gamesPlayed": item.games_played,
            "bestScore": item.best_score,
            "accuracy": item.average_accuracy,
        }
        for item in session.scalars(select(User)).all()
        if search.casefold() in item.username.casefold()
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
            if user and entry["id"] == user.id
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
    session: Session = Depends(get_session), user: User = Depends(require_user)
) -> dict[str, list[str]]:
    followed_ids = session.scalars(
        select(Follow.followed_id).where(Follow.follower_id == user.id)
    ).all()
    return {"playerIds": sorted(followed_ids)}


@app.put("/users/{userId}/follow", status_code=204)
def follow(
    session: Session = Depends(get_session),
    user: User = Depends(require_user),
    user_id: str = Path(alias="userId"),
) -> Response:
    if session.get(User, user_id) is None:
        raise api_error(404, "NOT_FOUND", "Player was not found.")
    if user_id == user.id:
        raise api_error(409, "SELF_FOLLOW", "You cannot follow yourself.")
    existing = session.scalar(
        select(Follow).where(
            Follow.follower_id == user.id, Follow.followed_id == user_id
        )
    )
    if existing is None:
        session.add(Follow(follower_id=user.id, followed_id=user_id))
        session.commit()
    return Response(status_code=204)


@app.delete("/users/{userId}/follow", status_code=204)
def unfollow(
    session: Session = Depends(get_session),
    user: User = Depends(require_user),
    user_id: str = Path(alias="userId"),
) -> Response:
    if session.get(User, user_id) is None:
        raise api_error(404, "NOT_FOUND", "Player was not found.")
    session.execute(
        delete(Follow).where(
            Follow.follower_id == user.id, Follow.followed_id == user_id
        )
    )
    session.commit()
    return Response(status_code=204)


@app.post("/games", status_code=201)
def start_game(
    body: StartGameRequest,
    session: Session = Depends(get_session),
    user: User = Depends(require_user),
) -> dict[str, Any]:
    started_at = datetime.now(UTC)
    numbers = generate_numbers(body.difficulty, body.count)
    challenge = GameChallenge(
        owner_id=user.id,
        difficulty=body.difficulty,
        count=body.count,
        numbers=numbers,
        started_at=started_at,
        expires_at=started_at + timedelta(seconds=90),
    )
    player = {
        "id": user.id,
        "username": user.username,
        "avatar": user.avatar,
        "currentScore": 0,
        "difficulty": body.difficulty,
        "completed": 0,
        "total": body.count,
        "elapsed": 0,
        "status": "Playing",
        "accuracy": 0,
    }
    active_session = session.get(LivePlayerSession, user.id)
    if active_session is None:
        active_session = LivePlayerSession(
            user_id=user.id,
            payload=player,
            updated_at=started_at,
            expires_at=started_at + timedelta(minutes=15),
        )
        session.add(active_session)
    else:
        active_session.payload = player
        active_session.updated_at = started_at
        active_session.expires_at = started_at + timedelta(minutes=15)
    session.add(challenge)
    session.commit()
    return {
        "id": challenge.id,
        "difficulty": challenge.difficulty,
        "count": challenge.count,
        "numbers": challenge.numbers,
        "startedAt": _utc_iso(challenge.started_at),
        "expiresAt": _utc_iso(challenge.expires_at),
    }


@app.get("/games/{gameId}")
def get_game(
    session: Session = Depends(get_session),
    user: User = Depends(require_user),
    game_id: str = Path(alias="gameId"),
) -> dict[str, Any]:
    challenge = session.get(GameChallenge, game_id)
    if challenge is None or challenge.owner_id != user.id:
        raise api_error(404, "NOT_FOUND", "Challenge was not found.")
    return {
        "id": challenge.id,
        "difficulty": challenge.difficulty,
        "count": challenge.count,
        "numbers": challenge.numbers,
        "startedAt": _utc_iso(challenge.started_at),
        "expiresAt": _utc_iso(challenge.expires_at),
    }


@app.post("/games/{gameId}/submissions")
async def submit_game(
    body: GameSubmission,
    request: Request,
    session: Session = Depends(get_session),
    game_id: str = Path(alias="gameId"),
    idempotency_key: str | None = Header(
        default=None, alias="Idempotency-Key", max_length=128
    ),
    user: User = Depends(require_user),
) -> dict[str, Any]:
    challenge = session.scalar(
        select(GameChallenge).where(GameChallenge.id == game_id).with_for_update()
    )
    if challenge is None or challenge.owner_id != user.id:
        raise api_error(404, "NOT_FOUND", "Challenge was not found.")
    locked_user = session.scalar(
        select(User).where(User.id == user.id).with_for_update()
    )
    if locked_user is None:
        raise api_error(401, "UNAUTHORIZED", "Authentication is required.")
    user = locked_user
    previous = session.scalar(
        select(GameSubmissionRecord).where(
            GameSubmissionRecord.challenge_id == challenge.id
        )
    )
    if previous is not None:
        if (
            previous.idempotency_key == idempotency_key
            and previous.submitted_answer == body.submittedAnswer
            and previous.time_taken == body.timeTaken
        ):
            return previous.result
        raise api_error(
            409, "ALREADY_SUBMITTED", "This challenge has already been submitted."
        )
    expires_at = challenge.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=UTC)
    now = datetime.now(UTC)
    if now > expires_at:
        raise api_error(410, "GAME_EXPIRED", "This challenge has expired.")

    correct_answer = sum(challenge.numbers)
    accuracy = accuracy_for(body.submittedAnswer, correct_answer)
    points = score_for(challenge.difficulty, accuracy, body.timeTaken, challenge.count)
    user.total_points += points
    user.games_played += 1
    user.best_score = max(user.best_score, points)
    user.average_accuracy = round(
        ((user.average_accuracy * (user.games_played - 1)) + accuracy)
        / user.games_played
    )
    user.streak = user.streak + 1 if accuracy == 100 else 0
    session.flush()
    result = {
        "submittedAnswer": body.submittedAnswer,
        "correctAnswer": correct_answer,
        "difference": abs(body.submittedAnswer - correct_answer),
        "timeTaken": body.timeTaken,
        "accuracy": accuracy,
        "pointsEarned": points,
        "rankAchieved": _rank(session, user.id),
    }
    challenge.submitted_at = now
    session.add(
        GameSubmissionRecord(
            challenge_id=challenge.id,
            user_id=user.id,
            idempotency_key=idempotency_key,
            submitted_answer=body.submittedAnswer,
            time_taken=body.timeTaken,
            result=result,
            created_at=now,
        )
    )
    session.add(
        GameHistory(
            user_id=user.id,
            challenge_id=challenge.id,
            score=points,
            accuracy=accuracy,
            time_taken=body.timeTaken,
            difficulty=challenge.difficulty,
            correct_answer=correct_answer,
            submitted_answer=body.submittedAnswer,
            played_at=now,
        )
    )
    session.add(
        LeaderboardSnapshot(
            user_id=user.id,
            total_points=user.total_points,
            games_played=user.games_played,
            accuracy=user.average_accuracy,
            captured_at=now,
        )
    )
    player = _active_player(session, user.id)
    if player:
        player.update(
            {
                "currentScore": points,
                "completed": challenge.count,
                "elapsed": body.timeTaken,
                "accuracy": accuracy,
                "status": "Completed",
            }
        )
        active_session = session.get(LivePlayerSession, user.id)
        active_session.payload = player
        active_session.updated_at = now
        active_session.expires_at = now + timedelta(minutes=15)
    session.commit()

    if player:
        connections: LiveConnections = request.app.state.live_connections
        for event_type in ("progress", "score", "accuracy", "completed"):
            await connections.publish(user.id, event_type, player.copy())
    return result


@app.get("/me/game-history")
def game_history(
    session: Session = Depends(get_session),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(require_user),
) -> dict[str, Any]:
    records = session.scalars(
        select(GameHistory)
        .where(GameHistory.user_id == user.id)
        .order_by(GameHistory.played_at.desc())
    ).all()
    items = [_history_entry(entry) for entry in records]
    return {
        "items": items[offset : offset + limit],
        "pagination": _pagination(limit, offset, len(items)),
    }


@app.get("/live/players")
def live_players(
    session: Session = Depends(get_session),
    following_only: bool = Query(default=False, alias="followingOnly"),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(require_user),
) -> dict[str, Any]:
    now = datetime.now(UTC)
    session.execute(
        delete(LivePlayerSession).where(LivePlayerSession.expires_at <= now)
    )
    session.commit()
    followed = set(
        session.scalars(
            select(Follow.followed_id).where(Follow.follower_id == user.id)
        ).all()
    )
    active_sessions = session.scalars(
        select(LivePlayerSession).where(LivePlayerSession.expires_at > now)
    ).all()
    items = [
        dict(active.payload)
        for active in active_sessions
        if not following_only or active.user_id in followed
    ]
    return {
        "items": items[offset : offset + limit],
        "pagination": _pagination(limit, offset, len(items)),
    }


@app.get("/live/players/{userId}")
def get_live_player(
    session: Session = Depends(get_session),
    user: User = Depends(require_user),
    user_id: str = Path(alias="userId"),
) -> dict[str, Any]:
    player = _active_player(session, user_id)
    if player is None:
        session.commit()
        raise api_error(404, "NOT_FOUND", "Player is not active.")
    return dict(player)


@app.websocket("/ws/live/players/{userId}")
async def live_player_stream(websocket: WebSocket, userId: str) -> None:
    user_id = userId
    token = websocket.cookies.get(SESSION_COOKIE_NAME, "")
    with websocket.app.state.session_factory() as session:
        stored_session = session.get(UserSession, token)
        if stored_session is None:
            await websocket.close(code=4401)
            return
        session_expires_at = stored_session.expires_at
        if session_expires_at.tzinfo is None:
            session_expires_at = session_expires_at.replace(tzinfo=UTC)
        if session_expires_at <= datetime.now(UTC):
            await websocket.close(code=4401)
            return
        if session.get(User, stored_session.user_id) is None:
            await websocket.close(code=4401)
            return
        player = _active_player(session, user_id)
        if player is None:
            session.commit()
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
    session: Session = Depends(get_session), user: User = Depends(require_user)
) -> dict[str, Any]:
    preferences = session.get(UserPreference, user.id)
    return {
        "matchNotifications": preferences.match_notifications if preferences else True
    }


@app.patch("/me/preferences")
def update_preferences(
    body: PreferencesUpdate,
    session: Session = Depends(get_session),
    user: User = Depends(require_user),
) -> dict[str, Any]:
    if body.matchNotifications is None:
        raise api_error(
            400, "INVALID_REQUEST", "At least one preference must be provided."
        )
    preferences = session.get(UserPreference, user.id)
    if preferences is None:
        preferences = UserPreference(user_id=user.id)
        session.add(preferences)
    preferences.match_notifications = body.matchNotifications
    session.commit()
    return {"matchNotifications": preferences.match_notifications}


def run() -> None:
    import uvicorn

    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000)
