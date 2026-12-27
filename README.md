# Dokonim

Credit notebook and sales app for small shops. This repository has the backend (Python, FastAPI).
The frontend and the notification service will be added later.

## Run on your computer

You need Docker and Python 3.12 or newer.

1. Copy `.env.example` to `.env` and fill in the empty values.
2. Start PostgreSQL and Redis: `docker compose up -d --wait`
3. Go to `backend/` and install packages:
   `python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt`
4. Create the tables: `.venv/bin/alembic upgrade head`
5. Start the API: `.venv/bin/uvicorn app.main:app --reload`
6. Open http://127.0.0.1:8000/docs to try it.

A new shop needs an invite code: `.venv/bin/python -m app.cli invite --note "Shop name"`

## Tests

Run `.venv/bin/pytest` in `backend/`. Tests use their own database and never touch your data.

## Administrator commands

| Command | What it does |
|---|---|
| `python -m app.cli invite` | Create an invite code for a new shop |
| `python -m app.cli reset-pin PHONE` | Set a new PIN for someone who forgot it |

## Main rules

- Shop data is never deleted from the database. It is marked with `is_deleted` and `deleted_at`.
- Every request sees only the shop of the logged-in user.
- Secrets live only in `.env`, which is never committed.
- More rules: `docs/MOCKUP_RULES.md`.
