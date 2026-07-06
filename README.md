# Notepad Canvas

An infinite pan/zoom canvas notepad — text, sticky notes, freehand ink, images, link-preview cards, and interactive Mapbox route-planning maps, organized into boards. Originally designed as a single-file HTML/React prototype in Claude Design (see [`Digital notepad with canvas/`](Digital%20notepad%20with%20canvas/)); this repo is a real full-stack port of that design with a FastAPI + PostgreSQL backend and live multiplayer sync.

## Structure

- [`backend/`](backend/) — FastAPI + PostgreSQL. REST for boards/uploads/link-preview, WebSocket for live card sync. See [`backend/README.md`](backend/README.md).
- [`frontend/`](frontend/) — Vite + React port of the original prototype, talking to the backend instead of `localStorage`.
- [`Digital notepad with canvas/`](Digital%20notepad%20with%20canvas/) — the original design handoff (untouched), kept for reference.

## Running it

Terminal 1:

```bash
cd backend
.venv\Scripts\activate
uvicorn app.main:app --reload --port 8000
```

Terminal 2:

```bash
cd frontend
npm run dev
```

Then open http://localhost:5173.

## What's implemented vs. the original briefing

| Briefing requirement | Status |
|---|---|
| Auth | **Shared password only** — no per-user accounts, just one HTTP Basic Auth username/password gating the whole app (see [Deploying](#deploying-so-someone-else-can-open-a-url) below). Fine for "just my household," not real multi-user auth. |
| Database for boards/cards | Done — PostgreSQL, one row per board/card, card type-specific fields in a JSONB column. |
| Real-time sync | Done — WebSocket per board, broadcasts card add/update/delete to everyone viewing that board, plus live peer cursors. Last-write-wins (no CRDT); throttled during drag/resize so it doesn't flood the socket. |
| Real image hosting | Done — uploads go to the backend (`POST /api/uploads`), served from disk instead of base64 data URLs. |
| Server-side link previews | Done — `GET /api/link-preview` fetches the page server-side and parses OpenGraph tags, with SSRF guarding (rejects private/internal IPs, validates redirects). |
| Production Mapbox token | **Not done** — `frontend/.env` still has the same public demo token from the design handoff. Swap in your own domain-restricted token before relying on this. |

## Known simplifications

See [`backend/README.md`](backend/README.md#known-simplifications-call-these-out-before-real-production-use) for the full list (no migrations yet, local disk storage, single-process WebSocket rooms).

## Deploying so someone else can open a URL

In production the backend serves the built frontend itself — one service, one URL, no CORS to worry about. A shared username/password (HTTP Basic Auth, the browser's native login prompt) gates the whole thing, since there's no per-user login.

**1. One-time local setup** (only needed once — commit and push, then the host builds from your repo):

```bash
git config --global user.name "Your Name"     # if you haven't already
git config --global user.email "you@example.com"
git add -A && git commit -m "Deploy-ready"
```

Push this repo to GitHub (`gh repo create` or create one on github.com and `git remote add origin ... && git push -u origin main`).

**2. Deploy to [Railway](https://railway.app)** (recommended — one dashboard for the app + Postgres):

1. Create a Railway account, then **New Project → Deploy from GitHub repo**, pick this repo. Railway will detect the root `Dockerfile` and build it.
2. **New → Database → Add PostgreSQL** in the same project. Railway provisions it and exposes a `DATABASE_URL` reference.
3. On the app service, add these variables (Settings → Variables):
   - `DATABASE_URL` → reference the Postgres plugin's `DATABASE_URL` (Railway lets you pick this from a dropdown so it stays in sync)
   - `AUTH_USERNAME` → pick a username
   - `AUTH_PASSWORD` → pick a password (share both with your wife over a different channel than the URL itself, e.g. tell her in person or a separate text)
   - `CORS_ORIGINS` → your Railway-assigned domain, e.g. `https://notepad-canvas-production.up.railway.app` (harmless if left as-is; only matters if you ever split the frontend to its own host)
4. Under the service's build settings, set the Docker build arg `VITE_MAPBOX_TOKEN` to your own Mapbox token (see below) — without this the build falls back to the demo token baked into `frontend/.env`, which works but isn't scoped to you.
5. Deploy. Railway gives you a public HTTPS URL — that's what you send your wife over WhatsApp. Opening it prompts for the username/password once; the browser remembers it after that.

**Get your own Mapbox token** (free tier is generous for 2 people): sign up at [mapbox.com](https://www.mapbox.com), copy the default public token from your account page, and either set it as `VITE_MAPBOX_TOKEN` at build time (step 4 above) or update `frontend/.env` before deploying.

**Alternatives to Railway**: Render and Fly.io both work the same way (build the root `Dockerfile`, add a Postgres addon, set the same three env vars). Render's free web-service tier sleeps after inactivity (slow first load after idle) and its free Postgres expires after 30 days; Fly.io is more CLI-driven. Railway's Hobby plan (~$5/mo) is the least fiddly for an always-on 2-person app.
