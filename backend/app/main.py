import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func, select, text

from .auth import auth_enabled, check_credentials
from .config import settings
from .db import AsyncSessionLocal, Base, engine
from .models import Board, Card
from .routers import boards, link_preview, uploads, ws
from .utils import new_id

FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"

DEFAULT_PALETTE = [
    "oklch(0.9 0.05 85)",
    "oklch(0.9 0.05 150)",
    "oklch(0.9 0.05 320)",
    "oklch(0.9 0.05 230)",
]


async def _migrate_schema():
    # create_all() only creates missing tables, not missing columns on tables
    # that already exist in production - there's no Alembic here yet (see
    # TODO.md), so new columns need an explicit, idempotent ADD COLUMN step.
    async with engine.begin() as conn:
        await conn.execute(text("ALTER TABLE boards ADD COLUMN IF NOT EXISTS pinned BOOLEAN NOT NULL DEFAULT FALSE"))
        await conn.execute(text("ALTER TABLE boards ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0"))


async def _seed_if_empty():
    async with AsyncSessionLocal() as session:
        count = (await session.execute(select(func.count()).select_from(Board))).scalar()
        if count:
            return
        board = Board(id=new_id(), name="My Board")
        session.add(board)
        await session.flush()
        session.add_all(
            [
                Card(
                    id=new_id(), board_id=board.id, type="sticky", x=40, y=40, w=210, h=180,
                    data={
                        "rotate": -1.5,
                        "color": DEFAULT_PALETTE[0],
                        "html": "<b>Launch checklist</b><ul><li>Finalize pricing</li><li>Write landing copy</li></ul>",
                    },
                ),
                Card(
                    id=new_id(), board_id=board.id, type="link", x=300, y=60, w=220, h=150,
                    data={"url": "https://uxdesign.cc", "title": "uxdesign.cc", "domain": "uxdesign.cc"},
                ),
                Card(
                    id=new_id(), board_id=board.id, type="sticky", x=300, y=260, w=190, h=140,
                    data={"rotate": 2, "color": DEFAULT_PALETTE[2], "html": "Call Priya re: partnership — Thu 2pm"},
                ),
            ]
        )
        await session.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await _migrate_schema()
    await _seed_if_empty()
    yield


# StaticFiles validates that the directory exists at construction time (below,
# at import time), which is before the lifespan startup hook would otherwise run.
os.makedirs(settings.upload_dir, exist_ok=True)

app = FastAPI(title="Notepad Canvas API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def basic_auth_middleware(request: Request, call_next):
    # Health checks run unauthenticated so hosting platforms can probe the
    # service without knowing the shared credentials.
    if auth_enabled() and request.url.path != "/api/health":
        if not check_credentials(request.headers.get("authorization")):
            return Response(status_code=401, headers={"WWW-Authenticate": 'Basic realm="Notepad Canvas"'})
    return await call_next(request)


app.include_router(boards.router, prefix="/api")
app.include_router(uploads.router, prefix="/api")
app.include_router(link_preview.router, prefix="/api")
app.include_router(ws.router)

app.mount("/uploads", StaticFiles(directory=settings.upload_dir), name="uploads")


@app.get("/api/health")
async def health():
    return {"status": "ok"}


# Production serves the built frontend from the same origin as the API (see
# frontend/README or root README for the build step). Mounted last, and only
# when the build exists, so local dev (frontend served separately by Vite)
# is unaffected.
if FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")
