# AI Agent

A chat agent built from scratch, one small step at a time, as a hands-on way to
learn how production AI agents work: tool calling, the agent loop, tracing,
evals, memory, RAG, guardrails and deployment. The full roadmap is in
[plan.md](plan.md).

**Status:** active learning project. **Phase 0 is done:** the chat app works
end to end, but the "agent" only echoes your message back. Phase 1 connects a
real model.

Built with [Claude Code](https://claude.com/claude-code) as a tutor.

## Run it

You need Docker, [uv](https://docs.astral.sh/uv/) and pnpm.

```bash
make up          # start Postgres (port 5440)
make migrate     # create the tables
make backend     # API on http://localhost:8100  (API docs at /docs)
make frontend    # UI on http://localhost:3100   (in a second terminal)
```

First time only: `cd frontend && pnpm install` (uv installs the backend
packages by itself).

## Test it

```bash
make test        # backend + frontend unit tests, both fail under 100% coverage
make e2e         # Playwright: desktop + mobile + axe accessibility checks
make lint        # ruff, mypy, eslint, tsc, prettier
```

Tests never touch your chats: backend tests use the `agent_test` database and
E2E tests use `agent_e2e`, with their own servers on ports 8101 and 3101.

## Layout

```
backend/            FastAPI + SQLAlchemy (async) + Alembic
  app/agent.py      The "agent". Only echoes for now; every phase builds on this interface
  app/routes/       HTTP endpoints, including the streaming one
  migrations/       Database schema changes
  tests/
frontend/           Next.js + React + Tailwind
  src/components/   ChatApp (state), Sidebar, ChatWindow, MessageInput, MessageBubble
  src/lib/          API client and the Server-Sent Events parser
  e2e/              Playwright tests
docs/               Lesson notes
docker-compose.yml  Postgres with pgvector
```

## API

| Method | Path | What it does |
|---|---|---|
| GET | `/chats` | List chats, most recently active first |
| POST | `/chats` | Create a chat |
| DELETE | `/chats/{id}` | Delete a chat and its messages |
| GET | `/chats/{id}/messages` | List a chat's messages, oldest first |
| POST | `/chats/{id}/messages` | Send a message. The reply streams back as Server-Sent Events |

## License

[MIT](LICENSE)
