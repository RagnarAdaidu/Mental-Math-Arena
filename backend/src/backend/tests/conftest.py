import pytest
from fastapi.testclient import TestClient

from backend.infrastructure.mock_database import database
from backend.main import app


@pytest.fixture(autouse=True)
def reset_database():
    database.reset()
    yield
    database.reset()


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def authenticated_client(client: TestClient) -> TestClient:
    response = client.post(
        "/auth/login", json={"email": "demo@mindsprint.com", "password": "demo123"}
    )
    assert response.status_code == 200
    return client
