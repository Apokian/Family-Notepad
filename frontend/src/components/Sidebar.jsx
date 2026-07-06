export default function Sidebar({
  boards,
  activeBoardId,
  sidebarOpen,
  addingBoard,
  newBoardName,
  onSelectBoard,
  onRenameBoard,
  onDeleteBoard,
  onStartAddBoard,
  onNewBoardNameChange,
  onCommitAddBoard,
  onCancelAddBoard,
}) {
  return (
    <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
      <div className="sidebar-head">Notepad</div>
      {boards.map((b) => (
        <div
          key={b.id}
          className={`board-row ${b.id === activeBoardId ? 'active' : ''}`}
          onClick={() => onSelectBoard(b.id)}
        >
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
      ))}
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
