import { useRef, useState } from 'react'

const DRAG_THRESHOLD = 6

export default function Sidebar({
  boards,
  activeBoardId,
  sidebarOpen,
  addingBoard,
  newBoardName,
  onSelectBoard,
  onRenameBoard,
  onDeleteBoard,
  onTogglePin,
  onReorderBoards,
  onStartAddBoard,
  onNewBoardNameChange,
  onCommitAddBoard,
  onCancelAddBoard,
}) {
  const [dragId, setDragId] = useState(null)
  const [liveOrder, setLiveOrder] = useState(null)
  const dragInfo = useRef(null)
  const suppressClick = useRef(false)

  const ordered = liveOrder ? liveOrder.map((id) => boards.find((b) => b.id === id)).filter(Boolean) : boards
  const pinned = ordered.filter((b) => b.pinned)
  const unpinned = ordered.filter((b) => !b.pinned)

  function startDrag(board, e) {
    if (e.target.closest && e.target.closest('.board-name, .board-del, .board-pin')) return
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch (err) {
      // pointer capture not supported / already released
    }
    dragInfo.current = { id: board.id, startX: e.clientX, startY: e.clientY, moved: false }
  }

  function onRowPointerMove(e) {
    const info = dragInfo.current
    if (!info) return
    if (!info.moved) {
      const dx = e.clientX - info.startX
      const dy = e.clientY - info.startY
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return
      info.moved = true
      setDragId(info.id)
      setLiveOrder(boards.map((b) => b.id))
    }

    const overEl = document.elementFromPoint(e.clientX, e.clientY)
    const overRow = overEl && overEl.closest ? overEl.closest('.board-row') : null
    const overId = overRow && overRow.dataset.boardId
    if (!overId || overId === info.id) return

    const draggedBoard = boards.find((b) => b.id === info.id)
    const overBoard = boards.find((b) => b.id === overId)
    if (!draggedBoard || !overBoard || draggedBoard.pinned !== overBoard.pinned) return

    setLiveOrder((prev) => {
      if (!prev) return prev
      const from = prev.indexOf(info.id)
      const to = prev.indexOf(overId)
      if (from === -1 || to === -1 || from === to) return prev
      const next = [...prev]
      next.splice(from, 1)
      next.splice(to, 0, info.id)
      return next
    })
  }

  function endDrag() {
    const info = dragInfo.current
    dragInfo.current = null
    if (info && info.moved) {
      suppressClick.current = true
      if (liveOrder) onReorderBoards(liveOrder)
    }
    setDragId(null)
    setLiveOrder(null)
  }

  function selectUnlessDragged(id) {
    if (suppressClick.current) {
      suppressClick.current = false
      return
    }
    onSelectBoard(id)
  }

  function renderRow(b) {
    return (
      <div
        key={b.id}
        data-board-id={b.id}
        className={`board-row ${b.id === activeBoardId ? 'active' : ''} ${dragId === b.id ? 'dragging' : ''}`}
        onClick={() => selectUnlessDragged(b.id)}
        onPointerDown={(e) => startDrag(b, e)}
        onPointerMove={onRowPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <button
          className={`board-pin ${b.pinned ? 'pinned' : ''}`}
          title={b.pinned ? 'Unpin board' : 'Pin board'}
          onClick={(e) => {
            e.stopPropagation()
            onTogglePin(b.id)
          }}
        >
          📌
        </button>
        <span
          className="board-name"
          contentEditable={b.id === activeBoardId}
          suppressContentEditableWarning
          ref={(el) => {
            if (el && el.textContent !== b.name) el.textContent = b.name
          }}
          onBlur={(e) => onRenameBoard(b.id, e.currentTarget.textContent)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              e.currentTarget.blur()
            }
          }}
        />
        <button
          className="board-del"
          onClick={(e) => {
            e.stopPropagation()
            onDeleteBoard(b.id)
          }}
        >
          ×
        </button>
      </div>
    )
  }

  return (
    <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
      <div className="sidebar-head">Notepad</div>
      {pinned.map(renderRow)}
      {pinned.length > 0 && unpinned.length > 0 && <div className="board-divider" />}
      {unpinned.map(renderRow)}
      {addingBoard ? (
        <input
          className="board-add-input"
          autoFocus
          value={newBoardName}
          onChange={(e) => onNewBoardNameChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onCommitAddBoard()
            if (e.key === 'Escape') onCancelAddBoard()
          }}
          onBlur={onCommitAddBoard}
          placeholder="Board name"
        />
      ) : (
        <div className="board-add" onClick={onStartAddBoard}>
          + New board
        </div>
      )}
      <div className="sidebar-footer">Synced live across devices</div>
    </aside>
  )
}
