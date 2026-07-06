export const DEFAULT_PALETTE = [
  'oklch(0.9 0.05 85)',
  'oklch(0.9 0.05 150)',
  'oklch(0.9 0.05 320)',
  'oklch(0.9 0.05 230)',
]

export function uid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID().replace(/-/g, '')
  }
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
}

export function pointFromEvent(e) {
  return { x: e.clientX, y: e.clientY }
}

export function pressureFromEvent(e) {
  const p = e.pressure
  return p && p > 0 ? p : 0.5
}

export function mapPressureToWidth(p) {
  return 1.5 + p * 5
}

export function buildSegments(pts) {
  const segs = []
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    segs.push({
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      width: mapPressureToWidth(((a.p || 0.5) + (b.p || 0.5)) / 2),
    })
  }
  return segs
}

// BoardView recreates onDragStart/onSelect/etc. as fresh closures every render,
// so a plain React.memo would never skip a re-render (props always "differ").
// Those closures are stable in behavior even when their reference isn't, so it's
// safe to compare only the props that actually affect what a card renders.
export function cardPropsEqual(prev, next) {
  return prev.card === next.card && prev.selected === next.selected && prev.focus === next.focus
}

export function colorForClientId(id) {
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0
  const hue = Math.abs(hash) % 360
  return `hsl(${hue}, 70%, 50%)`
}
