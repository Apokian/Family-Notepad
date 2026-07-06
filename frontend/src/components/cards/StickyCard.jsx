import { memo } from 'react'
import { DEFAULT_PALETTE, cardPropsEqual } from '../../canvasMath.js'

function StickyCard({ card, selected, focus, onFocusHandled, onDragStart, onSelect, onDelete, onResizeStart, onTextBlur, onFormat, onColor }) {
  const style = {
    left: card.x,
    top: card.y,
    width: card.w,
    height: card.h,
    background: card.color,
    transform: `rotate(${card.rotate || 0}deg)`,
  }

  const textRef = (el) => {
    if (!el) return
    if (el.dataset.hydratedHtml !== (card.html || '')) {
      el.innerHTML = card.html || ''
      el.dataset.hydratedHtml = card.html || ''
    }
    if (focus) {
      el.focus()
      onFocusHandled()
    }
  }

  return (
    <div className={`card sticky ${selected ? 'selected' : ''}`} style={style} onPointerDown={onDragStart} onClick={onSelect}>
      <div className="sticky-bar">
        {DEFAULT_PALETTE.map((color) => (
          <button
            key={color}
            className="swatch"
            style={{ background: color }}
            onClick={(e) => {
              e.stopPropagation()
              onColor(color)
            }}
          />
        ))}
        <span style={{ flex: 1 }} />
        <button className="fmt-btn" onMouseDown={(e) => onFormat(e, 'bold')}>B</button>
        <button className="fmt-btn italic" onMouseDown={(e) => onFormat(e, 'italic')}>I</button>
        <button className="fmt-btn" onMouseDown={(e) => onFormat(e, 'insertUnorderedList')}>•</button>
      </div>
      <div
        className="sticky-text"
        contentEditable
        suppressContentEditableWarning
        ref={textRef}
        onBlur={(e) => onTextBlur(e.currentTarget.innerHTML)}
        onPointerDown={(e) => e.stopPropagation()}
      />
      <button className="card-del" onClick={onDelete}>×</button>
      <div className="resize-handle" onPointerDown={onResizeStart} />
    </div>
  )
}

export default memo(StickyCard, cardPropsEqual)
