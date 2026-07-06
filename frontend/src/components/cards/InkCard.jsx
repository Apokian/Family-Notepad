import { memo } from 'react'
import { cardPropsEqual } from '../../canvasMath.js'

function InkCard({ card, selected, onDragStart, onSelect, onDelete, onResizeStart }) {
  const style = { left: card.x, top: card.y, width: card.w, height: card.h }
  const viewBox = `0 0 ${card.origW || card.w} ${card.origH || card.h}`
  return (
    <div className={`card inkcard ${selected ? 'selected' : ''}`} style={style} onPointerDown={onDragStart} onClick={onSelect}>
      <svg className="ink-svg" viewBox={viewBox} preserveAspectRatio="none">
        {(card.segments || []).map((seg, i) => (
          <line
            key={i}
            x1={seg.x1}
            y1={seg.y1}
            x2={seg.x2}
            y2={seg.y2}
            stroke={card.color || '#3d3527'}
            strokeWidth={seg.width}
            strokeLinecap="round"
          />
        ))}
      </svg>
      <button className="card-del" onClick={onDelete}>×</button>
      <div className="resize-handle" onPointerDown={onResizeStart} />
    </div>
  )
}

export default memo(InkCard, cardPropsEqual)
