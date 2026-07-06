# Notepad Canvas — Backend

FastAPI + PostgreSQL backend for the Notepad Canvas app. No auth in this version — every client shares the same boards (see the project root README for why).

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

- **No auth.** Every board is visible/editable by anyone who can reach the API. Fine for local/personal use; add real auth before exposing this publicly.
- **No Alembic migrations.** Schema is created via `Base.metadata.create_all` on startup. Fine while the schema is still moving; add Alembic once it stabilizes.
- **Local disk image storage**, not S3/Cloud Storage — files live under `UPLOAD_DIR` and are served directly by FastAPI's `StaticFiles`.
- **In-memory WebSocket rooms** — works for one backend process. Would need a Redis (or similar) pub/sub layer to run more than one backend instance behind a load balancer.
- **Mapbox token stays client-side** (in the frontend), same as the original prototype — this is normal for Mapbox GL JS, just remember to scope it to your domain before shipping.
