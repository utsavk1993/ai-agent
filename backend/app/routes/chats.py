"""Chat and message endpoints."""

import logging
import re
import uuid
from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent import Agent, get_agent
from app.db import get_session
from app.models import DEFAULT_CHAT_TITLE, Chat, Message, Role, utcnow
from app.schemas import (
    ChatCreate,
    ChatOut,
    ErrorDetail,
    MessageCreate,
    MessageOut,
    TokenDelta,
)
from app.sse import sse_event

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/chats", tags=["chats"])

Session = Annotated[AsyncSession, Depends(get_session)]

TITLE_MAX_CHARS = 60


def make_title(text: str) -> str:
    """Use the start of the first message as the chat title."""
    title = re.sub(r"\s+", " ", text).strip()
    if len(title) > TITLE_MAX_CHARS:
        title = title[: TITLE_MAX_CHARS - 1].rstrip() + "…"
    return title


async def get_chat_or_404(session: AsyncSession, chat_id: uuid.UUID) -> Chat:
    chat = await session.get(Chat, chat_id)
    if chat is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Chat not found")
    return chat


@router.get("", response_model=list[ChatOut])
async def list_chats(session: Session) -> list[Chat]:
    result = await session.scalars(select(Chat).order_by(Chat.updated_at.desc()))
    return list(result.all())


@router.post("", response_model=ChatOut, status_code=status.HTTP_201_CREATED)
async def create_chat(body: ChatCreate, session: Session) -> Chat:
    chat = Chat(title=body.title or DEFAULT_CHAT_TITLE)
    session.add(chat)
    await session.commit()
    return chat


@router.delete("/{chat_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_chat(chat_id: uuid.UUID, session: Session) -> None:
    result = await session.execute(delete(Chat).where(Chat.id == chat_id))
    await session.commit()
    if result.rowcount == 0:  # type: ignore[attr-defined]
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Chat not found")


@router.get("/{chat_id}/messages", response_model=list[MessageOut])
async def list_messages(chat_id: uuid.UUID, session: Session) -> list[Message]:
    await get_chat_or_404(session, chat_id)
    result = await session.scalars(
        select(Message).where(Message.chat_id == chat_id).order_by(Message.created_at)
    )
    return list(result.all())


@router.post(
    "/{chat_id}/messages",
    response_class=StreamingResponse,
    responses={200: {"content": {"text/event-stream": {}}}},
)
async def send_message(
    chat_id: uuid.UUID,
    body: MessageCreate,
    request: Request,
    session: Session,
    agent: Annotated[Agent, Depends(get_agent)],
) -> StreamingResponse:
    """Save the user's message, then stream the agent's reply as Server-Sent Events.

    Events, in order:
    - `user_message`: the saved user message
    - `chat`: the chat (its title may have just been set)
    - `token`: one piece of the reply (many of these)
    - `assistant_message`: the saved, complete reply (last event)
    - `error`: sent instead of `assistant_message` if something failed
    """
    max_chars = request.app.state.settings.max_message_chars
    if len(body.content) > max_chars:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"Message is longer than {max_chars} characters",
        )

    chat = await get_chat_or_404(session, chat_id)
    user_message = Message(chat_id=chat.id, role=Role.USER, content=body.content)
    session.add(user_message)
    if chat.title == DEFAULT_CHAT_TITLE:
        chat.title = make_title(body.content)
    chat.updated_at = utcnow()
    await session.commit()

    history = list(
        (
            await session.scalars(
                select(Message).where(Message.chat_id == chat_id).order_by(Message.created_at)
            )
        ).all()
    )
    user_out = MessageOut.model_validate(user_message)
    chat_out = ChatOut.model_validate(chat)
    sessionmaker = request.app.state.sessionmaker

    async def events() -> AsyncIterator[str]:
        yield sse_event("user_message", user_out)
        yield sse_event("chat", chat_out)
        try:
            parts: list[str] = []
            async for delta in agent.stream(history):
                parts.append(delta)
                yield sse_event("token", TokenDelta(delta=delta))

            # The request's own session may already be closed by now, so
            # saving the reply uses a fresh one.
            async with sessionmaker() as stream_session:
                reply = Message(chat_id=chat_id, role=Role.ASSISTANT, content="".join(parts))
                stream_session.add(reply)
                await stream_session.execute(
                    update(Chat).where(Chat.id == chat_id).values(updated_at=utcnow())
                )
                await stream_session.commit()
            yield sse_event("assistant_message", MessageOut.model_validate(reply))
        except Exception:
            logger.exception("Agent reply failed for chat %s", chat_id)
            yield sse_event("error", ErrorDetail(detail="The agent couldn't reply. Try again."))

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
