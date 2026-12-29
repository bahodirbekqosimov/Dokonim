# Dokonim

Credit notebook and sales app for small shops. It works on a phone and on a computer, also without
internet. This repository has three parts:

- `backend/`: the server (Python, FastAPI, PostgreSQL, Redis).
- `frontend/`: the website (JavaScript, React, Vite). It can be installed on a phone like an app.
- `mobile/`: the Android app (JavaScript with Lynx, and a little Kotlin). It uses the rules and texts of the website.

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

### Website

You need Node.js 22 or newer. In `frontend/`: `npm install`, then `npm run dev`, and open
http://localhost:5173. Requests to `/api` go to the API on this computer.

- The page of the administrator is `/admin`. A customer's own page is `/q/CODE`.
- `npm run build` makes the files for a real website in `frontend/dist/`.
- `VITE_API_URL` is the address of the API if it is not on the same address as the website. The published
  website gets it from `buildCommand` in `frontend/vercel.json`, and the server must have the address of the
  website in `FRONTEND_ORIGINS`. Without that the browser does not let the website read the answers.

### Android app

You need Node.js 22, Java 21 and the Android SDK (platform 36). Write the place of the SDK into
`mobile/android/local.properties`: `sdk.dir=/home/you/Android/Sdk`.

1. In `mobile/`: `npm install`, then `npm run build`. It puts the pages into the Android project.
2. In `mobile/android/`: `./gradlew assembleDebug`. The app is `app/build/outputs/apk/debug/app-debug.apk`.
3. Start an emulator and run `adb install -r` with that file.

This version is called "Dökonim sinov" and talks to the API on your computer (`http://10.0.2.2:8000` is its address
inside the emulator). `./gradlew assembleRelease` makes the version for real phones: `app/build/outputs/apk/release/app-release.apk`.
It uses the real server. Both addresses are in `mobile/android/app/build.gradle.kts`.

To try the test version on a real phone, the phone and the computer must be in the same Wi-Fi. Give the address of the
computer there: `./gradlew assembleDebug -PtestHost=192.168.1.5`, and start the API with `--host 0.0.0.0`.

## Tests

Run `.venv/bin/pytest` in `backend/`. Tests use their own database and never touch your data.
To run two parts at the same time, give each its own database: `TEST_NAME=a .venv/bin/pytest tests/test_sync.py`
(names: `main`, `a`, `b`, `c`, `d`).

Run `npm test` in `frontend/`. The tests that compare the phone with a real server run only when the
API is started on this computer: `API_URL=http://127.0.0.1:8000 INVITE=code1 INVITE_2=code2 ADMIN_LOGIN=name ADMIN_PASSWORD=word npm test`.

`node scripts/texts.mjs` in `frontend/` shows which texts have no translation yet.

## Administrator commands

| Command | What it does |
|---|---|
| `python -m app.cli invite` | Create an invite code for a new shop |
| `python -m app.cli reset-pin PHONE` | Set a new PIN for someone who forgot it |
| `python -m app.cli admin LOGIN` | Create a main administrator, or give a new password when it is forgotten |
| `python -m app.cli schedule` | Wait and do the night work every night at 02:00 |
| `python -m app.cli shops` | List shops with their last backup and state |
| `python -m app.cli nightly` | Do the night work now: back up every shop |
| `python -m app.cli restore FILE` | Return one shop to a backup |

## Administrator's panel

The first administrator is made on the server with the command above, everything else is done in the
panel (`/api/admin/...`): opening a shop for an owner, invite codes, subscription payments, a new PIN for
an owner who forgot it, blocking a shop. A main administrator can add helpers and sees who did what.
Only a main administrator can delete a shop: everybody is logged out and the phone numbers become free, but
the records stay, so the shop can be brought back.
PINs and passwords are made by the program and shown once. A wrong payment is cancelled, then the end
of the subscription is counted again. Administrators do not see customers, debts or sums of sales.

A shop without a paid-until date is free. After the paid period there are 5 extra days, then the
shop can only read its data. Nothing is deleted.

## Backups

Each shop has its own encrypted file in `BACKUP_DIR`, kept for 30 days. Set `BACKUP_COPY_DIR` to
another disk or server. Without `BACKUP_KEY` the files cannot be opened, so keep a copy of the key
in a safe place outside the server. A backup is also made before a restore, before a shop starts over
and before a shop is deleted.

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
