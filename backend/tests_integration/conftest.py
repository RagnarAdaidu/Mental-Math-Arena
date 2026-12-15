from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlalchemy.orm import Session, sessionmaker

from backend.infrastructure.database import create_database_engine
from backend.main import app

BACKEND_ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture
def migrated_database(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> Iterator[tuple[str, Engine, sessionmaker[Session]]]:
    database_url = f"sqlite:///{tmp_path / 'integration.sqlite3'}"
    monkeypatch.setenv("DATABASE_URL", database_url)

    alembic_config = Config(str(BACKEND_ROOT / "alembic.ini"))
    alembic_config.set_main_option(
        "script_location",
        str(BACKEND_ROOT / "src/backend/infrastructure/migrations"),
    )
    command.upgrade(alembic_config, "head")

    original_engine = app.state.engine
    original_factory = app.state.session_factory
    test_engine = create_database_engine(database_url)
    test_factory = sessionmaker(bind=test_engine, expire_on_commit=False)
    app.state.engine = test_engine
    app.state.session_factory = test_factory
    try:
        yield database_url, test_engine, test_factory
    finally:
        active_engine = app.state.engine
        app.state.engine = original_engine
        app.state.session_factory = original_factory
        active_engine.dispose()
        if active_engine is not test_engine:
            test_engine.dispose()


@pytest.fixture
def client(
    migrated_database: tuple[str, Engine, sessionmaker[Session]],
) -> Iterator[TestClient]:
    with TestClient(app) as test_client:
        yield test_client
