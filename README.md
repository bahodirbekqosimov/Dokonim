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
To run two parts at the same time, give each its own database: `TEST_NAME=a .venv/bin/pytest tests/test_sync.py`
(names: `main`, `a`, `b`, `c`, `d`).

## Administrator commands

| Command | What it does |
|---|---|
| `python -m app.cli invite` | Create an invite code for a new shop |
| `python -m app.cli reset-pin PHONE` | Set a new PIN for someone who forgot it |
| `python -m app.cli admin LOGIN` | Create an administrator or change the password |
| `python -m app.cli schedule` | Wait and do the night work every night at 02:00 |
| `python -m app.cli shops` | List shops and their last backup |
| `python -m app.cli nightly` | Do the night work now: back up every shop |
| `python -m app.cli restore FILE` | Return one shop to a backup |

## Administrator page

The administrator gives invite codes, writes down subscription payments and resets the PIN of an
owner who forgot it (`/api/admin/...`). The administrator does not see customers or sales.
A shop without a paid-until date is free. After the paid period there are 5 extra days, then the
shop can only read its data. Nothing is deleted.

## Backups

Each shop has its own encrypted file in `BACKUP_DIR`, kept for 30 days. Set `BACKUP_COPY_DIR` to
another disk or server. Without `BACKUP_KEY` the files cannot be opened, so keep a copy of the key
in a safe place outside the server. A backup is also made before a restore and before a shop starts
over.

## Working without internet

1. The phone gives every record its own id and keeps it in a queue.
2. With internet it sends the queue to `POST /api/sync/push`, oldest first. Sending twice is safe.
3. Then it calls `GET /api/sync/pull` with the last `rev` and `key` to get changes of other phones.
4. If two people edited one record, the later edit wins. The older one is kept in
   `GET /api/sync/rejects`, so nothing is lost silently.

## Main rules

- Shop data is never deleted from the database. It is marked with `is_deleted` and `deleted_at`.
- Every request sees only the shop of the logged-in user.
- Secrets live only in `.env`, which is never committed.
- More rules: `docs/MOCKUP_RULES.md`. What is left to do: `docs/TODO.md`.
