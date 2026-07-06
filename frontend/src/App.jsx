import { useCallback, useEffect, useState } from 'react'
import Sidebar from './components/Sidebar.jsx'
import BoardView from './components/BoardView.jsx'
import {
  createBoard,
  deleteBoard as deleteBoardApi,
  fetchBoards,
  renameBoard,
  reorderBoards,
  setBoardPinned,
} from './api.js'

export default function App() {
  const [boards, setBoards] = useState([])
  const [activeBoardId, setActiveBoardId] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [addingBoard, setAddingBoard] = useState(false)
  const [newBoardName, setNewBoardName] = useState('')

  useEffect(() => {
    fetchBoards().then((list) => {
      setBoards(list)
      if (list.length) setActiveBoardId(list[0].id)
    })
  }, [])

  const selectBoard = useCallback((id) => {
    setActiveBoardId(id)
    setSidebarOpen(false)
  }, [])

  const startAddBoard = () => {
    setAddingBoard(true)
    setNewBoardName('')
  }
  const cancelAddBoard = () => {
    setAddingBoard(false)
    setNewBoardName('')
  }
  const commitAddBoard = async () => {
    if (!addingBoard) return
    setAddingBoard(false)
    const name = newBoardName.trim() || 'Untitled board'
    const board = await createBoard(name)
    setBoards((prev) => [...prev, { id: board.id, name: board.name, pinned: false }])
    setActiveBoardId(board.id)
  }

  const handleRenameBoard = async (id, name) => {
    const clean = (name || '').trim() || 'Untitled board'
    setBoards((prev) => prev.map((b) => (b.id === id ? { ...b, name: clean } : b)))
    await renameBoard(id, clean).catch(() => {})
  }

  const handleDeleteBoard = async (id) => {
    const remaining = boards.filter((b) => b.id !== id)
    setBoards(remaining)
    if (activeBoardId === id) setActiveBoardId(remaining.length ? remaining[0].id : null)
    await deleteBoardApi(id).catch(() => {})
  }

  const handleTogglePin = async (id) => {
    const target = boards.find((b) => b.id === id)
    if (!target) return
    const nextPinned = !target.pinned
    setBoards((prev) => {
      const next = prev.map((b) => (b.id === id ? { ...b, pinned: nextPinned } : b))
      return [...next.filter((b) => b.pinned), ...next.filter((b) => !b.pinned)]
    })
    await setBoardPinned(id, nextPinned).catch(() => {})
  }

  const handleReorderBoards = async (orderedIds) => {
    setBoards((prev) => {
      const byId = new Map(prev.map((b) => [b.id, b]))
      return orderedIds.map((id) => byId.get(id)).filter(Boolean)
    })
    await reorderBoards(orderedIds).catch(() => {})
  }

  return (
    <div className="app">
      <button className="hamburger" onClick={() => setSidebarOpen((v) => !v)}>☰</button>
      <div className={`sidebar-scrim ${sidebarOpen ? 'show' : ''}`} onClick={() => setSidebarOpen(false)} />
      <Sidebar
        boards={boards}
        activeBoardId={activeBoardId}
        sidebarOpen={sidebarOpen}
        addingBoard={addingBoard}
        newBoardName={newBoardName}
        onSelectBoard={selectBoard}
        onRenameBoard={handleRenameBoard}
        onDeleteBoard={handleDeleteBoard}
        onTogglePin={handleTogglePin}
        onReorderBoards={handleReorderBoards}
        onStartAddBoard={startAddBoard}
        onNewBoardNameChange={setNewBoardName}
        onCommitAddBoard={commitAddBoard}
        onCancelAddBoard={cancelAddBoard}
      />
      {activeBoardId ? (
        <BoardView key={activeBoardId} boardId={activeBoardId} />
      ) : (
        <main className="canvas-wrap">
          <div className="board-empty">No boards yet — create one from the sidebar.</div>
        </main>
      )}
    </div>
  )
}
