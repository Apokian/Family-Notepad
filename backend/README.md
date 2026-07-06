# Notepad Canvas — Backend

FastAPI + PostgreSQL backend for the Notepad Canvas app. Every client shares the same boards — there's no per-user auth, only an optional shared username/password gate (see the project root README for why, and for deployment steps).

## Setup

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate       # Windows
pip install -r requirements.txt
copy .env.example .env       # then edit if your Postgres creds differ
```

Create the database (defaults assume a local Postgres with user/password `postgres`/`postgres`):

```bash
psql -U postgres -c "CREATE DATABASE notepad_canvas;"
```

Run it:

```bash
uvicorn app.main:app --reload --port 8000
```

Tables are created automatically on startup (no migrations yet — see below), and a default board is seeded the first time the database is empty.

## Optional password gate

Set `AUTH_USERNAME` and `AUTH_PASSWORD` (in `.env` or as host env vars) to require HTTP Basic Auth on every request — API, uploads, WebSocket, and the served frontend alike. Leave both unset (the local default) and the app stays fully open, which is what you want for local dev. The WebSocket handshake can't receive custom headers from browser JS, but browsers automatically forward cached Basic Auth credentials to same-origin WebSocket connections once the user has authenticated on the page, so no extra login step is needed there.

## API shape

- `GET /api/boards` — list boards (id, name)
- `POST /api/boards` — create a board
- `GET /api/boards/{id}` — board detail + its cards
- `PATCH /api/boards/{id}` — rename / update viewport
- `DELETE /api/boards/{id}`
- `POST /api/uploads` — multipart image upload, returns `{url}`
- `GET /api/link-preview?url=...` — server-side OpenGraph scrape (SSRF-guarded: rejects private/internal IPs, follows redirects manually)
- `WS /ws/boards/{board_id}` — live card sync. Message types in: `card:add` `{card}`, `card:update` `{id, patch}`, `card:delete` `{id}`, `cursor` `{clientId, x, y}` (relayed, not persisted). Same shapes broadcast back out, plus `card:add`/`card:update` echo the full canonical card.

## Known simplifications (call these out before real production use)

- **Shared password, not per-user auth.** Everyone who knows the one username/password can see and edit every board. Fine for a household; not a substitute for real accounts if that ever matters.
- **No Alembic migrations.** Schema is created via `Base.metadata.create_all` on startup. Fine while the schema is still moving; add Alembic once it stabilizes.
- **Local disk image storage**, not S3/Cloud Storage — files live under `UPLOAD_DIR` and are served directly by FastAPI's `StaticFiles`.
- **In-memory WebSocket rooms** — works for one backend process. Would need a Redis (or similar) pub/sub layer to run more than one backend instance behind a load balancer.
- **Mapbox token stays client-side** (in the frontend), same as the original prototype — this is normal for Mapbox GL JS, just remember to scope it to your domain before shipping.
