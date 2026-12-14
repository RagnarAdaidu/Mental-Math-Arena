UV ?= uv
HOST ?= 127.0.0.1
PORT ?= 8000

.PHONY: install migrate run test lint format-check

install:
	$(UV) sync

migrate:
	$(UV) run alembic upgrade head

run:
	$(UV) run uvicorn backend.main:app --reload --host $(HOST) --port $(PORT)

test:
	$(UV) run pytest

lint:
	$(UV) run --with ruff ruff check src/backend

format-check:
	$(UV) run --with ruff ruff format --check src/backend