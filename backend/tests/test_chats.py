import uuid

from httpx import AsyncClient

from app.routes.chats import make_title


async def test_health(client: AsyncClient) -> None:
    response = await client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


async def test_create_chat_defaults_to_new_chat_title(client: AsyncClient) -> None:
    response = await client.post("/chats", json={})
    assert response.status_code == 201
    body = response.json()
    assert body["title"] == "New chat"
    uuid.UUID(body["id"])


async def test_create_chat_with_title_strips_whitespace(client: AsyncClient) -> None:
    response = await client.post("/chats", json={"title": "  Trip ideas  "})
    assert response.json()["title"] == "Trip ideas"


async def test_create_chat_rejects_overlong_title(client: AsyncClient) -> None:
    response = await client.post("/chats", json={"title": "x" * 201})
    assert response.status_code == 422


async def test_list_chats_newest_activity_first(client: AsyncClient) -> None:
    first = (await client.post("/chats", json={"title": "first"})).json()
    second = (await client.post("/chats", json={"title": "second"})).json()

    titles = [c["title"] for c in (await client.get("/chats")).json()]
    assert titles == ["second", "first"]

    # A message in the older chat moves it to the top.
    await client.post(f"/chats/{first['id']}/messages", json={"content": "hi"})
    ids = [c["id"] for c in (await client.get("/chats")).json()]
    assert ids == [first["id"], second["id"]]


async def test_list_chats_empty(client: AsyncClient) -> None:
    response = await client.get("/chats")
    assert response.status_code == 200
    assert response.json() == []


async def test_delete_chat_removes_it_and_its_messages(client: AsyncClient) -> None:
    chat = (await client.post("/chats", json={})).json()
    await client.post(f"/chats/{chat['id']}/messages", json={"content": "hello"})

    response = await client.delete(f"/chats/{chat['id']}")
    assert response.status_code == 204
    assert (await client.get("/chats")).json() == []
    assert (await client.get(f"/chats/{chat['id']}/messages")).status_code == 404


async def test_delete_missing_chat_is_404(client: AsyncClient) -> None:
    response = await client.delete(f"/chats/{uuid.uuid4()}")
    assert response.status_code == 404


async def test_invalid_chat_id_is_422(client: AsyncClient) -> None:
    response = await client.get("/chats/not-a-uuid/messages")
    assert response.status_code == 422


async def test_list_messages_of_missing_chat_is_404(client: AsyncClient) -> None:
    response = await client.get(f"/chats/{uuid.uuid4()}/messages")
    assert response.status_code == 404
    assert response.json() == {"detail": "Chat not found"}


def test_make_title_collapses_whitespace() -> None:
    assert make_title("  hello\n\n  world  ") == "hello world"


def test_make_title_truncates_long_text() -> None:
    title = make_title("word " * 30)
    assert len(title) <= 60
    assert title.endswith("…")
