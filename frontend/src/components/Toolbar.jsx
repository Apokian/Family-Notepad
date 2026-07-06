export default function Toolbar({ onAddText, onAddSticky, onAddLink, onAddImage, onAddMap, drawMode, onToggleDraw }) {
  return (
    <div className="toolbar">
      <button className="tool-btn" onClick={onAddText}>+ Text</button>
      <button className="tool-btn" onClick={onAddSticky}>+ Note</button>
      <button className="tool-btn" onClick={onAddLink}>+ Link</button>
      <button className="tool-btn" onClick={onAddImage}>+ Image</button>
      <button className="tool-btn" onClick={onAddMap}>+ Map</button>
      <button className={`tool-btn ${drawMode ? 'active' : ''}`} onClick={onToggleDraw}>✎ Draw</button>
    </div>
  )
}

export function ZoomPill({ scale, onZoomIn, onZoomOut, onReset }) {
  return (
    <div className="zoompill">
      <button className="zoom-btn" onClick={onZoomOut}>−</button>
      <span className="zoom-pct" onClick={onReset}>{Math.round(scale * 100)}%</span>
      <button className="zoom-btn" onClick={onZoomIn}>+</button>
    </div>
  )
}
