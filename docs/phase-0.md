# Phase 0 notes: how a chat app works

No AI yet. These are the pieces every later phase sits on.

## 1. What happens when you press Enter

```
MessageInput ── onSend("hi") ──► ChatApp.send()
   1. Shows "hi" right away with a temporary id   (optimistic UI)
   2. No chat open yet? POST /chats first          (so empty chats never pile up)
   3. POST /chats/{id}/messages {"content": "hi"}
                                   │
FastAPI  send_message()            ▼
   4. Validate, save the user message, set the chat title
   5. Return a StreamingResponse that runs events():
        event: user_message        → UI swaps the temporary message for the saved one
        event: chat                → sidebar updates the title and moves the chat to the top
        event: token  (many)       → UI appends each piece to the reply as it arrives
        event: assistant_message   → reply saved; UI shows the final version
```

If anything fails before the server saved your message, the UI removes it and
puts your text back in the box, so nothing is lost.

## 2. Streaming with Server-Sent Events (SSE)

The reply is one long HTTP response that the server keeps writing to. Each
event is plain text ending with a blank line:

```
event: token
data: {"delta": "Hello "}

```

- **Why stream at all?** A model can take 10+ seconds to write a full answer.
  Streaming shows the first words in under a second. Users perceive this as
  much faster.
- **Why SSE and not WebSockets?** Chat is one-way during a reply (server to
  browser). SSE is plain HTTP, so it works with normal load balancers, auth and
  logging. WebSockets are two-way and need more infrastructure. Most LLM APIs,
  including OpenAI-style ones, stream with SSE too.
- **Why not the browser's `EventSource`?** It only supports GET. We need POST
  to send the message, so `src/lib/api.ts` reads the response stream with
  `fetch` and `src/lib/sse.ts` parses it.
- **The tricky part:** network chunks don't line up with events. One chunk can
  hold half an event, or three. The parser buffers text until it sees the
  blank line. `sse.test.ts` tests exactly that.

## 3. The agent interface

`backend/app/agent.py` defines what any agent must do:

```python
class Agent(Protocol):
    def stream(self, history: Sequence[Message]) -> AsyncIterator[str]: ...
```

Take the conversation, yield the reply piece by piece. `EchoAgent` fakes this
by yielding words. In Phase 1 a real model replaces it **without changing the
route or the UI**. That's the point of an interface. Tests also swap in a
`BrokenAgent` to check what happens when the agent fails.

## 4. Database and migrations

- Two tables: `chats` and `messages` (deleting a chat cascades to its messages).
- **Alembic migrations** (`backend/migrations/`) are versioned scripts that
  change the schema. In production you never edit tables by hand. You add a
  migration, and every environment runs the same steps.
- The reply is saved with a fresh database session, because the request's own
  session may already be closed while the response is still streaming.

## 5. Testing

- **Backend:** pytest against a real Postgres (`agent_test`), 100% coverage.
- **Frontend:** Vitest + Testing Library, with the API mocked, 100% coverage.
- **E2E:** Playwright drives a real browser against real servers, on desktop
  and mobile, with axe accessibility checks.

Later, when a real model is involved, unit tests keep mocking it (fast,
repeatable) and **evals** test the real model (Phase 4).

## Check yourself

1. Why does the UI show your message before the server confirms it, and what
   happens if the server rejects it?
2. What would break if the backend sent `data:` lines without the blank line
   after them?
3. In Phase 1, which files do you expect to change, and which should stay the
   same?
