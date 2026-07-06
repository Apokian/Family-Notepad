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
| Auth | **Skipped for now**, by choice — single shared space, no login. Add before exposing this beyond your own machine. |
| Database for boards/cards | Done — PostgreSQL, one row per board/card, card type-specific fields in a JSONB column. |
| Real-time sync | Done — WebSocket per board, broadcasts card add/update/delete to everyone viewing that board, plus live peer cursors. Last-write-wins (no CRDT); throttled during drag/resize so it doesn't flood the socket. |
| Real image hosting | Done — uploads go to the backend (`POST /api/uploads`), served from disk instead of base64 data URLs. |
| Server-side link previews | Done — `GET /api/link-preview` fetches the page server-side and parses OpenGraph tags, with SSRF guarding (rejects private/internal IPs, validates redirects). |
| Production Mapbox token | **Not done** — `frontend/.env` still has the same public demo token from the design handoff. Swap in your own domain-restricted token before relying on this. |

## Known simplifications

See [`backend/README.md`](backend/README.md#known-simplifications-call-these-out-before-real-production-use) for the full list (no auth, no migrations yet, local disk storage, single-process WebSocket rooms).
