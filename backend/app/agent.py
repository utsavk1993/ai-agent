"""The "agent". For now it only echoes the user's message back.

Every agent we build later (a real model in Phase 1, the agent loop in
Phase 2, LangGraph in Phase 5) will follow the same interface: take the
conversation so far, stream back the reply piece by piece.
"""

import asyncio
import re
from collections.abc import AsyncIterator, Sequence
from typing import Protocol

from fastapi import Request

from app.models import Message, Role


class Agent(Protocol):
    def stream(self, history: Sequence[Message]) -> AsyncIterator[str]:
        """Yield the reply in small pieces ("tokens"), in order."""
        ...


class EchoAgent:
    """Repeats the last user message, one word at a time, like a model streaming tokens."""

    def __init__(self, delay_seconds: float = 0.0) -> None:
        self.delay_seconds = delay_seconds

    async def stream(self, history: Sequence[Message]) -> AsyncIterator[str]:
        last_user = next((m.content for m in reversed(history) if m.role == Role.USER), "")
        reply = f"You said: {last_user}"
        # Split into words, keeping the whitespace after each one.
        for piece in re.findall(r"\S+\s*", reply):
            if self.delay_seconds:
                await asyncio.sleep(self.delay_seconds)
            yield piece


def get_agent(request: Request) -> Agent:
    """FastAPI dependency. Tests swap it out to use a different agent."""
    return EchoAgent(delay_seconds=request.app.state.settings.echo_delay_seconds)
