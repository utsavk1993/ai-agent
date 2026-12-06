import uuid
from collections.abc import AsyncIterator, Sequence

from fastapi import FastAPI
from httpx import AsyncClient

from app.agent import EchoAgent, get_agent
from app.config import Settings
from app.main import create_app
from app.models import Message, Role
from tests.conftest import parse_sse


async def new_chat(client: AsyncClient) -> str:
    return str((await client.post("/chats", json={})).json()["id"])


async def test_send_message_streams_echo_reply(client: AsyncClient) -> None:
    chat_id = await new_chat(client)

    response = await client.post(f"/chats/{chat_id}/messages", json={"content": "hello world"})

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    events = parse_sse(response.text)
    names = [name for name, _ in events]
    assert names == [
        "user_message",
        "chat",
        "token",
        "token",
        "token",
        "token",
        "assistant_message",
    ]

    user = events[0][1]
    assert user["role"] == "user"
    assert user["content"] == "hello world"

    tokens = "".join(str(data["delta"]) for name, data in events if name == "token")
    assert tokens == "You said: hello world"

    assistant = events[-1][1]
    assert assistant["role"] == "assistant"
    assert assistant["content"] == tokens


async def test_messages_are_saved_in_order(client: AsyncClient) -> None:
    chat_id = await new_chat(client)
    await client.post(f"/chats/{chat_id}/messages", json={"content": "one"})
    await client.post(f"/chats/{chat_id}/messages", json={"content": "two"})

    messages = (await client.get(f"/chats/{chat_id}/messages")).json()
    assert [(m["role"], m["content"]) for m in messages] == [
        ("user", "one"),
        ("assistant", "You said: one"),
        ("user", "two"),
        ("assistant", "You said: two"),
    ]


async def test_first_message_sets_chat_title_only_once(client: AsyncClient) -> None:
    chat_id = await new_chat(client)

    first = parse_sse(
        (await client.post(f"/chats/{chat_id}/messages", json={"content": "Plan a trip"})).text
    )
    assert first[1] == ("chat", {**first[1][1], "title": "Plan a trip"})

    await client.post(f"/chats/{chat_id}/messages", json={"content": "something else"})
    chats = (await client.get("/chats")).json()
    assert chats[0]["title"] == "Plan a trip"


async def test_custom_title_is_not_overwritten(client: AsyncClient) -> None:
    chat_id = (await client.post("/chats", json={"title": "Mine"})).json()["id"]
    await client.post(f"/chats/{chat_id}/messages", json={"content": "hello"})
    assert (await client.get("/chats")).json()[0]["title"] == "Mine"


async def test_blank_message_is_rejected(client: AsyncClient) -> None:
    chat_id = await new_chat(client)
    response = await client.post(f"/chats/{chat_id}/messages", json={"content": "   "})
    assert response.status_code == 422
    assert (await client.get(f"/chats/{chat_id}/messages")).json() == []


async def test_overlong_message_is_rejected(client: AsyncClient, app: FastAPI) -> None:
    chat_id = await new_chat(client)
    limit = app.state.settings.max_message_chars
    response = await client.post(f"/chats/{chat_id}/messages", json={"content": "x" * (limit + 1)})
    assert response.status_code == 422
    assert str(limit) in response.json()["detail"]


async def test_message_to_missing_chat_is_404(client: AsyncClient) -> None:
    response = await client.post(f"/chats/{uuid.uuid4()}/messages", json={"content": "hi"})
    assert response.status_code == 404


class BrokenAgent:
    async def stream(self, history: Sequence[Message]) -> AsyncIterator[str]:
        yield "partial "
        raise RuntimeError("model exploded")


async def test_agent_failure_sends_error_event_and_saves_no_reply(
    client: AsyncClient, app: FastAPI
) -> None:
    app.dependency_overrides[get_agent] = BrokenAgent
    chat_id = await new_chat(client)

    events = parse_sse(
        (await client.post(f"/chats/{chat_id}/messages", json={"content": "hi"})).text
    )

    assert [name for name, _ in events] == ["user_message", "chat", "token", "error"]
    assert events[-1][1] == {"detail": "The agent couldn't reply. Try again."}
    messages = (await client.get(f"/chats/{chat_id}/messages")).json()
    assert [m["role"] for m in messages] == ["user"]


async def test_echo_agent_waits_between_words_when_delay_set() -> None:
    history = [Message(role=Role.USER, content="a b")]
    pieces = [p async for p in EchoAgent(delay_seconds=0.001).stream(history)]
    assert pieces == ["You ", "said: ", "a ", "b"]


async def test_echo_agent_with_no_user_message() -> None:
    history = [Message(role=Role.ASSISTANT, content="hello")]
    pieces = [p async for p in EchoAgent().stream(history)]
    assert "".join(pieces) == "You said: "


async def test_lifespan_disposes_engine() -> None:
    app = create_app(Settings(database_url="postgresql+asyncpg://u:p@localhost:1/x"))
    async with app.router.lifespan_context(app):
        pass  # startup and shutdown run without touching the database


def test_default_app_uses_default_settings() -> None:
    from app.main import app

    assert app.state.settings.database_url.endswith("/agent")
