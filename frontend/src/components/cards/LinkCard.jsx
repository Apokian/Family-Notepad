import { memo } from 'react'
import { cardPropsEqual } from '../../canvasMath.js'

function LinkCard({ card, selected, onDragStart, onSelect, onDelete, onResizeStart }) {
  const style = { left: card.x, top: card.y, width: card.w, height: card.h }
  return (
    <div className={`card linkcard ${selected ? 'selected' : ''}`} style={style} onPointerDown={onDragStart} onClick={onSelect}>
      <div
        className="thumb"
        style={card.image ? { backgroundImage: `url(${card.image})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
      >
        {!card.image && 'link preview'}
      </div>
      <a className="meta" href={card.url || '#'} target="_blank" rel="noopener noreferrer" onPointerDown={(e) => e.stopPropagation()}>
        <div className="title">{card.title || card.domain}</div>
        <div className="url">{card.domain}</div>
      </a>
      <button className="card-del" onClick={onDelete}>×</button>
      <div className="resize-handle" onPointerDown={onResizeStart} />
    </div>
  )
}

export default memo(LinkCard, cardPropsEqual)

export function LinkEditCard({ x, y, w, h, onCommit, onCancel }) {
  const style = { left: x, top: y, width: w, height: h }
  return (
    <div className="card linkcard selected" style={style}>
      <div className="link-edit">
        <input
          autoFocus
          placeholder="Paste a link and press Enter"
          onKeyDown={(e) => {
            if (e.key === 'Enter') onCommit(e.currentTarget.value)
            if (e.key === 'Escape') onCancel()
          }}
          onBlur={(e) => onCommit(e.currentTarget.value)}
        />
        <div className="link-edit-hint">Enter to save</div>
      </div>
    </div>
  )
}
