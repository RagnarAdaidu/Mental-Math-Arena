from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker
from starlette.testclient import WebSocketDisconnect

from backend.infrastructure.models import GameChallenge, LivePlayerSession
from backend.main import app


def test_protected_route_rejects_anonymous_requests(client) -> None:
    response = client.get("/dashboard")
    assert response.status_code == 401
    assert response.json()["code"] == "UNAUTHORIZED"


def test_signup_normalizes_identity_and_sets_http_only_cookie(client) -> None:
    response = client.post(
        "/auth/signup",
        json={
            "username": "  NewPlayer  ",
            "email": "NEW@example.com",
            "password": "secret123",
        },
    )
    assert response.status_code == 201
    assert response.json()["username"] == "NewPlayer"
    assert response.json()["email"] == "new@example.com"
    assert "password" not in response.json()
    assert "password_hash" not in response.json()
    assert response.cookies.get("mindsprint_session")
    assert "httponly" in response.headers["set-cookie"].lower()


def test_signup_rejects_duplicate_email_and_username(client) -> None:
    first = {
        "username": "PlayerOne",
        "email": "player@example.com",
        "password": "secret123",
    }
    assert client.post("/auth/signup", json=first).status_code == 201
    duplicate_email = client.post(
        "/auth/signup", json={**first, "username": "PlayerTwo"}
    )
    assert duplicate_email.status_code == 409
    assert duplicate_email.json()["code"] == "DUPLICATE_EMAIL"
    duplicate_name = client.post(
        "/auth/signup",
        json={**first, "email": "other@example.com", "username": "playerone"},
    )
    assert duplicate_name.status_code == 409
    assert duplicate_name.json()["code"] == "DUPLICATE_USERNAME"


def test_login_logout_and_session_restoration(client) -> None:
    invalid = client.post(
        "/auth/login",
        json={"email": "test-player@example.com", "password": "wrongpass"},
    )
    assert invalid.status_code == 401
    created = client.post(
        "/auth/signup",
        json={
            "username": "LoginPlayer",
            "email": "test-player@example.com",
            "password": "test-password",
        },
    )
    assert created.status_code == 201
    client.post("/auth/logout")
    assert (
        client.post(
            "/auth/login",
            json={"email": "test-player@example.com", "password": "test-password"},
        ).status_code
        == 200
    )
    assert client.get("/auth/me").json()["email"] == "test-player@example.com"
    assert client.post("/auth/logout").status_code == 204
    assert client.get("/auth/me").status_code == 401


def test_game_submission_is_server_calculated_and_idempotent(
    authenticated_client,
) -> None:
    challenge = authenticated_client.post(
        "/games", json={"difficulty": "easy", "count": 25}
    ).json()
    assert len(challenge["numbers"]) == 25
    assert "ownerId" not in challenge
    answer = sum(challenge["numbers"])
    body = {"submittedAnswer": answer, "timeTaken": 20}
    headers = {"Idempotency-Key": "attempt-1"}
    result = authenticated_client.post(
        f"/games/{challenge['id']}/submissions", json=body, headers=headers
    )
    assert result.status_code == 200
    assert result.json()["correctAnswer"] == answer
    assert result.json()["accuracy"] == 100

    replay = authenticated_client.post(
        f"/games/{challenge['id']}/submissions", json=body, headers=headers
    )
    assert replay.status_code == 200
    assert replay.json() == result.json()
    conflict = authenticated_client.post(
        f"/games/{challenge['id']}/submissions",
        json=body,
        headers={"Idempotency-Key": "attempt-2"},
    )
    assert conflict.status_code == 409
    assert (
        authenticated_client.get("/me/game-history").json()["pagination"]["total"] == 1
    )


def test_failed_submission_commit_rolls_back_game_and_score(
    authenticated_client,
) -> None:
    challenge = authenticated_client.post(
        "/games", json={"difficulty": "easy", "count": 25}
    ).json()

    class FailedCommitSession(Session):
        def commit(self) -> None:
            raise RuntimeError("simulated commit failure")

    normal_factory = app.state.session_factory
    app.state.session_factory = sessionmaker(
        bind=app.state.engine,
        class_=FailedCommitSession,
        expire_on_commit=False,
    )
    try:
        with pytest.raises(RuntimeError, match="simulated commit failure"):
            authenticated_client.post(
                f"/games/{challenge['id']}/submissions",
                json={"submittedAnswer": sum(challenge["numbers"]), "timeTaken": 20},
            )
    finally:
        app.state.session_factory = normal_factory

    assert authenticated_client.get("/dashboard").json()["gamesPlayed"] == 0
    assert (
        authenticated_client.get("/me/game-history").json()["pagination"]["total"] == 0
    )
    retry = authenticated_client.post(
        f"/games/{challenge['id']}/submissions",
        json={"submittedAnswer": sum(challenge["numbers"]), "timeTaken": 20},
    )
    assert retry.status_code == 200


def test_challenge_expiry_ownership_and_client_numbers(authenticated_client) -> None:
    challenge = authenticated_client.post(
        "/games", json={"difficulty": "medium", "count": 25}
    ).json()
    challenge_id = challenge["id"]
    with TestClient(app) as other_client:
        other = other_client.post(
            "/auth/signup",
            json={
                "username": "OtherPlayer",
                "email": "other@example.com",
                "password": "secret123",
            },
        )
        assert other.status_code == 201
        assert other_client.get(f"/games/{challenge_id}").status_code == 404
        assert (
            other_client.post(
                f"/games/{challenge_id}/submissions",
                json={"submittedAnswer": 10, "timeTaken": 10},
            ).status_code
            == 404
        )

    with app.state.session_factory() as session:
        stored_challenge = session.get(GameChallenge, challenge_id)
        stored_challenge.expires_at = datetime.now(UTC) - timedelta(seconds=1)
        session.commit()
    expired = authenticated_client.post(
        f"/games/{challenge_id}/submissions",
        json={"submittedAnswer": 10, "timeTaken": 10},
    )
    assert expired.status_code == 410


def test_submission_rejects_client_supplied_numbers(authenticated_client) -> None:
    challenge = authenticated_client.post(
        "/games", json={"difficulty": "hard", "count": 25}
    ).json()
    response = authenticated_client.post(
        f"/games/{challenge['id']}/submissions",
        json={"submittedAnswer": 100, "timeTaken": 1, "numbers": [100]},
    )
    assert response.status_code == 400
    assert response.json()["code"] == "INVALID_REQUEST"


def test_public_user_hides_email_and_follow_preferences_persist(
    authenticated_client,
) -> None:
    target = authenticated_client.post(
        "/auth/signup",
        json={
            "username": "FollowTarget",
            "email": "target@example.com",
            "password": "test-password",
        },
    )
    target_id = target.json()["id"]
    authenticated_client.post("/auth/logout")
    authenticated_client.post(
        "/auth/login",
        json={"email": "test-player@example.com", "password": "test-password"},
    )
    public = authenticated_client.get(f"/users/{target_id}")
    assert public.status_code == 200
    assert "email" not in public.json()
    assert authenticated_client.put(f"/users/{target_id}/follow").status_code == 204
    assert authenticated_client.get("/me/following").json() == {
        "playerIds": [target_id]
    }
    assert authenticated_client.patch(
        "/me/preferences", json={"matchNotifications": False}
    ).json() == {"matchNotifications": False}
    assert authenticated_client.get("/me/preferences").json() == {
        "matchNotifications": False
    }


def test_leaderboard_and_live_snapshot_are_available(authenticated_client) -> None:
    board = authenticated_client.get("/leaderboard?period=global&limit=2")
    assert board.status_code == 200
    assert len(board.json()["entries"]) == 1
    current_user = authenticated_client.get("/auth/me").json()
    challenge = authenticated_client.post(
        "/games", json={"difficulty": "easy", "count": 25}
    )
    assert challenge.status_code == 201
    live = authenticated_client.get("/live/players")
    assert live.status_code == 200
    assert [player["id"] for player in live.json()["items"]] == [current_user["id"]]
    assert set(live.json()["items"][0]) == {
        "id",
        "username",
        "avatar",
        "currentScore",
        "difficulty",
        "completed",
        "total",
        "elapsed",
        "status",
        "accuracy",
    }


def test_live_player_discovery_prunes_expired_leases(authenticated_client) -> None:
    player_id = authenticated_client.get("/auth/me").json()["id"]
    authenticated_client.post("/games", json={"difficulty": "easy", "count": 25})
    with app.state.session_factory() as session:
        active = session.get(LivePlayerSession, player_id)
        active.expires_at = datetime.now(UTC) - timedelta(seconds=1)
        session.commit()

    response = authenticated_client.get("/live/players")
    assert response.status_code == 200
    assert response.json()["items"] == []
    with app.state.session_factory() as session:
        assert session.get(LivePlayerSession, player_id) is None


def test_websocket_requires_session_and_sends_snapshot(authenticated_client) -> None:
    player = authenticated_client.get("/auth/me").json()
    authenticated_client.post("/games", json={"difficulty": "medium", "count": 25})
    with authenticated_client.websocket_connect(
        f"/ws/live/players/{player['id']}"
    ) as websocket:
        event = websocket.receive_json()
        assert event["type"] == "snapshot"
        assert event["playerId"] == player["id"]
        assert event["sequence"] >= 1


def test_websocket_rejects_anonymous_connection(client) -> None:
    with (
        pytest.raises(WebSocketDisconnect),
        client.websocket_connect("/ws/live/players/u2"),
    ):
        pass


def test_websocket_receives_submission_events(authenticated_client) -> None:
    player = authenticated_client.get("/auth/me").json()
    challenge = authenticated_client.post(
        "/games", json={"difficulty": "easy", "count": 25}
    ).json()
    with authenticated_client.websocket_connect(
        f"/ws/live/players/{player['id']}"
    ) as websocket:
        assert websocket.receive_json()["type"] == "snapshot"
        authenticated_client.post(
            f"/games/{challenge['id']}/submissions",
            json={"submittedAnswer": sum(challenge["numbers"]), "timeTaken": 18},
            headers={"Idempotency-Key": "live-test"},
        )
        events = [websocket.receive_json() for _ in range(4)]
        assert [event["type"] for event in events] == [
            "progress",
            "score",
            "accuracy",
            "completed",
        ]
        assert [event["sequence"] for event in events] == sorted(
            event["sequence"] for event in events
        )


def test_openapi_exposes_contract_path_names_and_private_public_user_schema(
    client,
) -> None:
    spec = client.get("/openapi.json").json()
    assert "/users/{userId}/stats" in spec["paths"]
    assert "/games/{gameId}/submissions" in spec["paths"]
    assert "email" not in spec["components"]["schemas"]["PublicUser"]["properties"]
