import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from ..auth import auth_enabled, check_credentials
from ..db import AsyncSessionLocal
from ..models import Board, Card
from ..utils import card_to_dict
from ..ws_manager import manager

logger = logging.getLogger(__name__)
router = APIRouter()

KNOWN_COLUMNS = {"x", "y", "w", "h"}
RESERVED_KEYS = {"id", "type", "board_id"}


@router.websocket("/ws/boards/{board_id}")
async def board_ws(websocket: WebSocket, board_id: str):
    # Browsers can't set custom headers on a WebSocket handshake, but they do
    # forward cached HTTP Basic Auth credentials for same-origin requests
    # (including this one) once the user has authenticated on the page.
    if auth_enabled() and not check_credentials(websocket.headers.get("authorization")):
        await websocket.close(code=4401)
        return

    async with AsyncSessionLocal() as session:
        board = await session.get(Board, board_id)
    if not board:
        await websocket.close(code=4404)
        return

    await manager.connect(board_id, websocket)
    try:
        while True:
            msg = await websocket.receive_json()
            await _handle_message(board_id, msg, websocket)
    except WebSocketDisconnect:
        pass
    except Exception:
        logger.exception("WebSocket error on board %s", board_id)
    finally:
        manager.disconnect(board_id, websocket)


async def _handle_message(board_id: str, msg: dict, websocket: WebSocket):
    mtype = msg.get("type")
    try:
        if mtype == "card:add":
            await _handle_card_add(board_id, msg)
        elif mtype == "card:update":
            await _handle_card_update(board_id, msg)
        elif mtype == "card:delete":
            await _handle_card_delete(board_id, msg)
        elif mtype == "cursor":
            await manager.broadcast(board_id, msg, exclude=websocket)
    except Exception:
        logger.exception("Failed to handle ws message of type %r", mtype)


async def _handle_card_add(board_id: str, msg: dict):
    card = msg.get("card") or {}
    cid, ctype = card.get("id"), card.get("type")
    if not cid or not ctype:
        return
    data = {k: v for k, v in card.items() if k not in RESERVED_KEYS and k not in KNOWN_COLUMNS}
    async with AsyncSessionLocal() as session:
        row = Card(
            id=cid,
            board_id=board_id,
            type=ctype,
            x=card.get("x", 0),
            y=card.get("y", 0),
            w=card.get("w", 200),
            h=card.get("h", 150),
            data=data,
        )
        session.add(row)
        await session.commit()
        out = card_to_dict(row)
    await manager.broadcast(board_id, {"type": "card:add", "card": out, "clientId": msg.get("clientId")})


async def _handle_card_update(board_id: str, msg: dict):
    cid = msg.get("id")
    patch = msg.get("patch") or {}
    if not cid:
        return
    async with AsyncSessionLocal() as session:
        row = await session.get(Card, cid)
        if not row or row.board_id != board_id:
            return
        for k in KNOWN_COLUMNS:
            if k in patch:
                setattr(row, k, patch[k])
        data_patch = {k: v for k, v in patch.items() if k not in KNOWN_COLUMNS and k not in RESERVED_KEYS}
        if data_patch:
            row.data = {**(row.data or {}), **data_patch}
        await session.commit()
        out = card_to_dict(row)
    await manager.broadcast(board_id, {"type": "card:update", "card": out, "clientId": msg.get("clientId")})


async def _handle_card_delete(board_id: str, msg: dict):
    cid = msg.get("id")
    if not cid:
        return
    async with AsyncSessionLocal() as session:
        row = await session.get(Card, cid)
        if row and row.board_id == board_id:
            await session.delete(row)
            await session.commit()
    await manager.broadcast(board_id, {"type": "card:delete", "id": cid, "clientId": msg.get("clientId")})
