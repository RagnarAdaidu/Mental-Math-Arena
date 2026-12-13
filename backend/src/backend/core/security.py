from __future__ import annotations

import os

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

_password_hasher = PasswordHasher(time_cost=2, memory_cost=19_456, parallelism=1)


def hash_password(password: str) -> str:
    return _password_hasher.hash(password)


def verify_password(password: str, encoded: str) -> bool:
    try:
        return _password_hasher.verify(encoded, password)
    except (InvalidHashError, VerificationError, VerifyMismatchError, TypeError):
        return False


def secure_cookies() -> bool:
    return os.getenv("MINDSPRINT_COOKIE_SECURE", "0").lower() in {"1", "true", "yes"}
