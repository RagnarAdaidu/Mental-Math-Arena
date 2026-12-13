from __future__ import annotations

from copy import deepcopy
from threading import RLock
from uuid import uuid4

from backend.core.security import hash_password

_DEMO_PASSWORD_HASH = hash_password("demo123")


class MockDatabase:
    """Process-local, resettable store used for development and tests."""

    def __init__(self) -> None:
        self.lock = RLock()
        self.reset()

    def reset(self) -> None:
        with self.lock:
            self.users: dict[str, dict] = {}
            self.sessions: dict[str, str] = {}
            self.challenges: dict[str, dict] = {}
            self.history: dict[str, list[dict]] = {}
            self.following: dict[str, set[str]] = {}
            self.preferences: dict[str, dict] = {}
            self.active_players: dict[str, dict] = {}
            self._seed()

    def _seed(self) -> None:
        seed = [
            ("demo", "NovaMind", "demo@mindsprint.com", 18420, 86, 982, 94, 12),
            ("u2", "CipherFox", "cipher@example.com", 17640, 79, 956, 92, 8),
            ("u3", "VectorVee", "vector@example.com", 16980, 72, 943, 91, 10),
            ("u4", "PrimePilot", "prime@example.com", 15820, 68, 928, 90, 6),
            ("u5", "SumSurfer", "sum@example.com", 14950, 65, 915, 89, 7),
        ]
        for user_id, username, email, points, games, best, accuracy, streak in seed:
            self.users[user_id] = {
                "id": user_id,
                "username": username,
                "email": email,
                "password_hash": _DEMO_PASSWORD_HASH,
                "avatar": username[:2].upper(),
                "totalPoints": points,
                "gamesPlayed": games,
                "bestScore": best,
                "averageAccuracy": accuracy,
                "streak": streak,
            }
            self.history[user_id] = []
            self.following[user_id] = set()
            self.preferences[user_id] = {"matchNotifications": True}
        for index, user_id in enumerate(("u2", "u3", "u4")):
            user = self.users[user_id]
            self.active_players[user_id] = {
                "id": user_id,
                "username": user["username"],
                "avatar": user["avatar"],
                "currentScore": 420 + index * 73,
                "difficulty": ("easy", "medium", "hard")[index],
                "completed": 18 + index * 6,
                "total": 65,
                "elapsed": 24 + index * 11,
                "status": "Playing",
                "accuracy": 82 + index,
            }

    @staticmethod
    def public_user(user: dict) -> dict:
        return {key: value for key, value in user.items() if key != "password_hash"}

    def add_user(self, username: str, email: str, password_hash: str) -> dict:
        user_id = str(uuid4())
        user = {
            "id": user_id,
            "username": username,
            "email": email,
            "password_hash": password_hash,
            "avatar": username[:2].upper(),
            "totalPoints": 0,
            "gamesPlayed": 0,
            "bestScore": 0,
            "averageAccuracy": 0,
            "streak": 0,
        }
        self.users[user_id] = user
        self.history[user_id] = []
        self.following[user_id] = set()
        self.preferences[user_id] = {"matchNotifications": True}
        return user

    def create_session(self, user_id: str) -> str:
        token = str(uuid4())
        self.sessions[token] = user_id
        return token

    def leaderboard(self) -> list[dict]:
        entries = [
            {
                "id": user["id"],
                "username": user["username"],
                "avatar": user["avatar"],
                "totalPoints": user["totalPoints"],
                "gamesPlayed": user["gamesPlayed"],
                "bestScore": user["bestScore"],
                "accuracy": user["averageAccuracy"],
            }
            for user in self.users.values()
        ]
        return sorted(
            entries,
            key=lambda item: (
                -item["totalPoints"],
                -item["accuracy"],
                item["username"].casefold(),
            ),
        )

    @staticmethod
    def clone(value: dict) -> dict:
        return deepcopy(value)


database = MockDatabase()
