.PHONY: up down migrate backend frontend test test-backend test-frontend e2e lint

up:            ## Start Postgres
	docker compose up -d --wait

down:          ## Stop Postgres (your chats are kept)
	docker compose down

migrate:       ## Create or update the database tables
	cd backend && uv run alembic upgrade head

backend:       ## Run the API on http://localhost:8100
	cd backend && uv run uvicorn app.main:app --reload --port 8100

frontend:      ## Run the UI on http://localhost:3100
	cd frontend && pnpm dev

test: test-backend test-frontend

test-backend:  ## Backend tests, fails under 100% coverage
	cd backend && uv run pytest

test-frontend: ## Frontend unit tests, fails under 100% coverage
	cd frontend && pnpm test

e2e:           ## Browser tests (desktop + mobile + accessibility)
	cd frontend && pnpm e2e

lint:          ## Lint, format check and type check everything
	cd backend && uv run ruff check . && uv run ruff format --check . && uv run mypy app tests
	cd frontend && pnpm lint && pnpm typecheck && pnpm exec prettier --check .
