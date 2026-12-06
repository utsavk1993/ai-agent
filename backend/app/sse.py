"""Server-Sent Events: a simple text format for pushing a stream of events
over one HTTP response. Each event looks like:

    event: token
    data: {"delta": "Hello "}

followed by a blank line.
"""

from pydantic import BaseModel


def sse_event(event: str, data: BaseModel) -> str:
    return f"event: {event}\ndata: {data.model_dump_json()}\n\n"
