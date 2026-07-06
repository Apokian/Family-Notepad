from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..db import get_session
from ..models import Board
from ..schemas import BoardCreate, BoardReorder, BoardUpdate
from ..utils import card_to_dict, new_id

router = APIRouter(tags=["boards"])


def _viewport(board: Board) -> dict:
    return {"x": board.viewport_x, "y": board.viewport_y, "scale": board.viewport_scale}


@router.get("/boards")
async def list_boards(session: AsyncSession = Depends(get_session)):
    result = await session.execute(
        select(Board).order_by(Board.pinned.desc(), Board.sort_order, Board.created_at)
    )
    return [{"id": b.id, "name": b.name, "pinned": b.pinned} for b in result.scalars().all()]


@router.post("/boards", status_code=201)
async def create_board(payload: BoardCreate, session: AsyncSession = Depends(get_session)):
    name = (payload.name or "").strip() or "Untitled board"
    board = Board(id=new_id(), name=name)
    session.add(board)
    await session.commit()
    return {"id": board.id, "name": board.name, "pinned": board.pinned, "viewport": _viewport(board), "cards": []}


# Registered before /boards/{board_id} - a dynamic path segment would otherwise
# swallow this route, matching board_id="reorder".
@router.patch("/boards/reorder", status_code=204)
async def reorder_boards(payload: BoardReorder, session: AsyncSession = Depends(get_session)):
    for index, board_id in enumerate(payload.order):
        board = await session.get(Board, board_id)
        if board:
            board.sort_order = index
    await session.commit()


@router.get("/boards/{board_id}")
async def get_board(board_id: str, session: AsyncSession = Depends(get_session)):
    board = await session.get(Board, board_id)
    if not board:
        raise HTTPException(status_code=404, detail="Board not found")
    return {
        "id": board.id,
        "name": board.name,
        "viewport": _viewport(board),
        "cards": [card_to_dict(c) for c in board.cards],
    }


@router.patch("/boards/{board_id}")
async def update_board(board_id: str, payload: BoardUpdate, session: AsyncSession = Depends(get_session)):
    board = await session.get(Board, board_id)
    if not board:
        raise HTTPException(status_code=404, detail="Board not found")
    if payload.name is not None:
        board.name = payload.name.strip() or "Untitled board"
    if payload.pinned is not None:
        board.pinned = payload.pinned
    if payload.viewport:
        vp = payload.viewport
        if "x" in vp:
            board.viewport_x = vp["x"]
        if "y" in vp:
            board.viewport_y = vp["y"]
        if "scale" in vp:
            board.viewport_scale = vp["scale"]
    await session.commit()
    return {"id": board.id, "name": board.name, "pinned": board.pinned, "viewport": _viewport(board)}


@router.delete("/boards/{board_id}", status_code=204)
async def delete_board(board_id: str, session: AsyncSession = Depends(get_session)):
    board = await session.get(Board, board_id)
    if not board:
        raise HTTPException(status_code=404, detail="Board not found")
    await session.delete(board)
    await session.commit()
