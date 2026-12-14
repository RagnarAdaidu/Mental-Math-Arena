import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from backend.infrastructure.database import (
    SessionFactory,
    create_database_engine,
    engine,
)
from backend.infrastructure.models import Base
from backend.main import app


@pytest.fixture(autouse=True)
def reset_database():
    test_engine = create_database_engine("sqlite://")
    Base.metadata.create_all(test_engine)
    app.state.engine = test_engine
    app.state.session_factory = sessionmaker(bind=test_engine, expire_on_commit=False)
    yield
    Base.metadata.drop_all(test_engine)
    test_engine.dispose()
    app.state.engine = engine
    app.state.session_factory = SessionFactory


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def authenticated_client(client: TestClient) -> TestClient:
    response = client.post(
        "/auth/signup",
        json={
            "username": "TestPlayer",
            "email": "test-player@example.com",
            "password": "test-password",
        },
    )
    assert response.status_code == 201
    return client
