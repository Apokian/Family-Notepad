import { memo } from 'react'
import { cardPropsEqual } from '../../canvasMath.js'

function ImageCard({ card, selected, onDragStart, onSelect, onDelete, onResizeStart }) {
  const style = { left: card.x, top: card.y, width: card.w, height: card.h }
  return (
    <div className={`card imgcard ${selected ? 'selected' : ''}`} style={style} onPointerDown={onDragStart} onClick={onSelect}>
      <div className="imgcard-fill" style={{ backgroundImage: `url(${card.src})` }} />
      <button className="card-del" onClick={onDelete}>×</button>
      <div className="resize-handle" onPointerDown={onResizeStart} />
    </div>
  )
}

export default memo(ImageCard, cardPropsEqual)
