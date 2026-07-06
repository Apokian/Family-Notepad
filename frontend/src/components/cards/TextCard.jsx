import { memo } from 'react'
import { cardPropsEqual } from '../../canvasMath.js'

function TextCard({ card, selected, focus, onFocusHandled, onDragStart, onSelect, onDelete, onResizeStart, onTextBlur, onFormat }) {
  const style = { left: card.x, top: card.y, width: card.w, height: card.h }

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
    <div className={`card textcard ${selected ? 'selected' : ''}`} style={style} onPointerDown={onDragStart} onClick={onSelect}>
      <div className="text-bar" onMouseDown={(e) => e.stopPropagation()}>
        <button className="fmt-btn" onMouseDown={(e) => onFormat(e, 'bold')}>B</button>
        <button className="fmt-btn italic" onMouseDown={(e) => onFormat(e, 'italic')}>I</button>
        <button className="fmt-btn" onMouseDown={(e) => onFormat(e, 'insertUnorderedList')}>•</button>
      </div>
      <div
        className="text-content"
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

export default memo(TextCard, cardPropsEqual)
