import pytest
from sqlalchemy import Engine, func, inspect, select
from sqlalchemy.orm import Session, sessionmaker
from starlette.testclient import TestClient

from backend.infrastructure.database import create_database_engine
from backend.infrastructure.models import (
    GameHistory,
    GameSubmission,
    LeaderboardSnapshot,
    User,
    UserPreference,
    UserSession,
)
from backend.main import app


def test_migration_creates_schema_and_session_survives_engine_restart(
    client: TestClient,
    migrated_database: tuple[str, Engine, sessionmaker[Session]],
) -> None:
    database_url, first_engine, _ = migrated_database
    table_names = set(inspect(first_engine).get_table_names())
    assert {"users", "user_sessions", "game_challenges"} <= table_names

    signup = client.post(
        "/auth/signup",
        json={
            "username": "IntegrationPlayer",
            "email": "integration@example.com",
            "password": "integration-password",
        },
    )
    assert signup.status_code == 201
    user_id = signup.json()["id"]

    with app.state.session_factory() as session:
        assert session.get(User, user_id) is not None
        assert session.get(UserPreference, user_id).match_notifications is True
        assert session.scalar(select(func.count(UserSession.token))) == 1

    first_engine.dispose()
    second_engine = create_database_engine(database_url)
    app.state.engine = second_engine
    app.state.session_factory = sessionmaker(bind=second_engine, expire_on_commit=False)

    restored = client.get("/auth/me")
    assert restored.status_code == 200
    assert restored.json()["id"] == user_id


def test_game_submission_persists_all_records_and_supports_retry(
    authenticated_client: TestClient,
    migrated_database: tuple[str, Engine, sessionmaker[Session]],
) -> None:
    _, _, session_factory = migrated_database
    challenge = authenticated_client.post(
        "/games", json={"difficulty": "medium", "count": 25}
    ).json()
    body = {"submittedAnswer": sum(challenge["numbers"]), "timeTaken": 31}
    headers = {"Idempotency-Key": "integration-run-1"}

    submitted = authenticated_client.post(
        f"/games/{challenge['id']}/submissions", json=body, headers=headers
    )
    assert submitted.status_code == 200
    assert submitted.json()["accuracy"] == 100

    replay = authenticated_client.post(
        f"/games/{challenge['id']}/submissions", json=body, headers=headers
    )
    assert replay.status_code == 200
    assert replay.json() == submitted.json()

    with session_factory() as session:
        user = session.scalar(
            select(User).where(User.email == "test-player@example.com")
        )
        assert user is not None
        assert user.games_played == 1
        assert session.scalar(select(func.count(GameSubmission.id))) == 1
        assert session.scalar(select(func.count(GameHistory.id))) == 1
        assert session.scalar(select(func.count(LeaderboardSnapshot.id))) == 1


@pytest.fixture
def authenticated_client(client: TestClient) -> TestClient:
    signup = client.post(
        "/auth/signup",
        json={
            "username": "TestPlayer",
            "email": "test-player@example.com",
            "password": "test-password",
        },
    )
    assert signup.status_code == 201
    return client
