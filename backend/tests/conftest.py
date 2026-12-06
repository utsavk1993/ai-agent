import json
import os
from collections.abc import AsyncIterator

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.config import Settings
from app.main import create_app
from app.models import Base

# Tests use their own database (created by docker/init-db.sql), never your chats.
TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+asyncpg://agent:agent@localhost:5440/agent_test"
)


@pytest.fixture(scope="session")
async def app() -> AsyncIterator[FastAPI]:
    app = create_app(Settings(database_url=TEST_DATABASE_URL, echo_delay_seconds=0))
    async with app.state.engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield app
    await app.state.engine.dispose()


@pytest.fixture(autouse=True)
async def clean_db(app: FastAPI) -> AsyncIterator[None]:
    yield
    async with app.state.engine.begin() as conn:
        await conn.execute(text("TRUNCATE chats, messages CASCADE"))
    app.dependency_overrides.clear()


@pytest.fixture
async def client(app: FastAPI) -> AsyncIterator[AsyncClient]:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c


def parse_sse(body: str) -> list[tuple[str, dict[str, object]]]:
    """Turn a Server-Sent Events body into [(event, data), ...]."""
    events = []
    for block in body.strip().split("\n\n"):
        lines = dict(line.split(": ", 1) for line in block.split("\n"))
        events.append((lines["event"], json.loads(lines["data"])))
    return events
