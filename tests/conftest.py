import os

import pytest

from habitrack import create_app
from habitrack.db import get_db

# Tests empty this database, so it's never the one the app uses.
TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL", "postgresql://localhost/habitrack_test")


@pytest.fixture(scope="session")
def test_app():
    app = create_app({"TESTING": True, "SECRET_KEY": "test", "DATABASE_URL": TEST_DATABASE_URL})
    app.test_cli_runner().invoke(args=["init-db"], catch_exceptions=False)
    return app


@pytest.fixture
def app(test_app):
    with test_app.app_context():
        get_db().execute("TRUNCATE users CASCADE")
    return test_app


@pytest.fixture
def client(app):
    """A visitor who isn't logged in."""
    return app.test_client()


@pytest.fixture
def user(app):
    """A logged-in user."""
    client = app.test_client()
    client.post("/api/signup", json={"username": "tanishk", "password": "correct horse"})
    return client
