import { useEffect, useRef, useState } from 'react'
import { useBoardData } from '../useBoardData.js'
import { uploadImage, fetchLinkPreview } from '../api.js'
import {
  DEFAULT_PALETTE,
  uid,
  pointFromEvent,
  pressureFromEvent,
  buildSegments,
  colorForClientId,
} from '../canvasMath.js'
import ErrorBoundary from '../ErrorBoundary.jsx'
import Toolbar, { ZoomPill } from './Toolbar.jsx'
import TextCard from './cards/TextCard.jsx'
import StickyCard from './cards/StickyCard.jsx'
import LinkCard, { LinkEditCard } from './cards/LinkCard.jsx'
import ImageCard from './cards/ImageCard.jsx'
import InkCard from './cards/InkCard.jsx'
import MapCard from './cards/MapCard.jsx'

const MIN_SCALE = 0.2
const MAX_SCALE = 3
const NETWORK_THROTTLE_MS = 50
const CURSOR_THROTTLE_MS = 80
// Panning is unbounded in world-space, but letting the CSS translate grow without
// limit risks compositor/precision glitches in some browsers under heavy scrolling.
const MAX_PAN = 1_000_000

function clampViewport(vp) {
  return {
    x: Math.max(-MAX_PAN, Math.min(MAX_PAN, vp.x)),
    y: Math.max(-MAX_PAN, Math.min(MAX_PAN, vp.y)),
    scale: Math.max(MIN_SCALE, Math.min(MAX_SCALE, vp.scale)),
  }
}

export default function BoardView({ boardId }) {
  const {
    cards,
    viewport,
    setViewport,
    loading,
    addCard,
    updateCard,
    updateCardLocal,
    sendCardUpdate,
    deleteCard,
    sendCursor,
    remoteCursors,
  } = useBoardData(boardId)

  const [selectedCardId, setSelectedCardId] = useState(null)
  const [isPanning, setIsPanning] = useState(false)
  const [isDraggingCard, setIsDraggingCard] = useState(false)
  const [isResizingCard, setIsResizingCard] = useState(false)
  const [isDragOver, setIsDragOver] = useState(false)
  const [drawMode, setDrawMode] = useState(false)
  const [isDrawing, setIsDrawing] = useState(false)
  const [livePoints, setLivePoints] = useState([])
  const [focusCardId, setFocusCardId] = useState(null)
  const [pendingLink, setPendingLink] = useState(null)

  const canvasRef = useRef(null)
  const fileInputRef = useRef(null)
  const panStart = useRef(null)
  const dragStart = useRef(null)
  const resizeStart = useRef(null)
  const lastPointerWorld = useRef({ x: 200, y: 150 })
  const pendingImagePos = useRef(null)
  const viewportRef = useRef(viewport)
  const lastNetworkSend = useRef(0)
  const lastCursorSend = useRef(0)
  const activePointers = useRef(new Map())
  const pinchState = useRef(null)

  useEffect(() => {
    viewportRef.current = viewport
  }, [viewport])

  function screenToWorld(sx, sy) {
    const rect = canvasRef.current.getBoundingClientRect()
    return { x: (sx - rect.left - viewport.x) / viewport.scale, y: (sy - rect.top - viewport.y) / viewport.scale }
  }

  function viewportCenterWorld() {
    const rect = canvasRef.current.getBoundingClientRect()
    return { x: (rect.width / 2 - viewport.x) / viewport.scale, y: (rect.height / 2 - viewport.y) / viewport.scale }
  }

  function createCard(fields) {
    const id = uid()
    addCard({ id, ...fields })
    setSelectedCardId(id)
    return id
  }

  function handleDeleteCard(id) {
    deleteCard(id)
    setSelectedCardId((cur) => (cur === id ? null : cur))
  }

  function selectCard(id, e) {
    if (e) e.stopPropagation()
    setSelectedCardId(id)
  }

  function startCardDrag(id, e) {
    if (e.target.closest && e.target.closest('.sticky-text, .text-content, .map-el, input, textarea, button, a')) return
    e.stopPropagation()
    selectCard(id, null)
    const pt = pointFromEvent(e)
    const card = cards.find((c) => c.id === id)
    if (!card) return
    dragStart.current = { sx: pt.x, sy: pt.y, cx: card.x, cy: card.y, id }
    setIsDraggingCard(true)
  }

  function startCardResize(id, e) {
    e.stopPropagation()
    selectCard(id, null)
    const pt = pointFromEvent(e)
    const card = cards.find((c) => c.id === id)
    if (!card) return
    resizeStart.current = { sx: pt.x, sy: pt.y, w: card.w, h: card.h, id }
    setIsResizingCard(true)
  }

  function throttledSendCardUpdate(id, patch) {
    const now = performance.now()
    if (now - lastNetworkSend.current > NETWORK_THROTTLE_MS) {
      lastNetworkSend.current = now
      sendCardUpdate(id, patch)
    }
  }

  function throttledSendCursor(x, y) {
    const now = performance.now()
    if (now - lastCursorSend.current > CURSOR_THROTTLE_MS) {
      lastCursorSend.current = now
      sendCursor(x, y)
    }
  }

  // --- Canvas-level pointer interaction (pan / drag / resize / draw) ---

  function pinchMetrics() {
    const pts = Array.from(activePointers.current.values())
    const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
    const midX = (pts[0].x + pts[1].x) / 2
    const midY = (pts[0].y + pts[1].y) / 2
    return { dist, midX, midY }
  }

  function startPinch() {
    const { dist, midX, midY } = pinchMetrics()
    const vp = viewportRef.current
    pinchState.current = {
      dist,
      scale: vp.scale,
      wx: (midX - vp.x) / vp.scale,
      wy: (midY - vp.y) / vp.scale,
    }
    // A pinch overrides whatever single-pointer gesture was already in flight.
    panStart.current = null
    dragStart.current = null
    resizeStart.current = null
    setIsPanning(false)
    setIsDraggingCard(false)
    setIsResizingCard(false)
    setIsDrawing(false)
    setLivePoints([])
  }

  function onCanvasDown(e) {
    if (e.target.closest && e.target.closest('.card')) return
    activePointers.current.set(e.pointerId, pointFromEvent(e))
    if (activePointers.current.size >= 2) {
      startPinch()
      return
    }
    if (drawMode) {
      const pt = pointFromEvent(e)
      const world = screenToWorld(pt.x, pt.y)
      world.p = pressureFromEvent(e)
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch (err) {
        // pointer capture not supported / already released
      }
      setIsDrawing(true)
      setLivePoints([world])
      setSelectedCardId(null)
      return
    }
    setSelectedCardId(null)
    const pt = pointFromEvent(e)
    panStart.current = { sx: pt.x, sy: pt.y, vx: viewport.x, vy: viewport.y }
    setIsPanning(true)
  }

  function onCanvasMove(e) {
    if (activePointers.current.has(e.pointerId)) {
      activePointers.current.set(e.pointerId, pointFromEvent(e))
    }
    if (pinchState.current && activePointers.current.size >= 2) {
      const { dist, midX, midY } = pinchMetrics()
      const { dist: startDist, scale: startScale, wx, wy } = pinchState.current
      const newScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, startScale * (dist / startDist)))
      setViewport(clampViewport({ scale: newScale, x: midX - wx * newScale, y: midY - wy * newScale }))
      return
    }
    const pt = pointFromEvent(e)
    if (canvasRef.current) lastPointerWorld.current = screenToWorld(pt.x, pt.y)
    throttledSendCursor(lastPointerWorld.current.x, lastPointerWorld.current.y)

    if (isDrawing) {
      const world = lastPointerWorld.current
      const pressure = pressureFromEvent(e)
      setLivePoints((pts) => {
        const last = pts[pts.length - 1]
        const dx = world.x - last.x
        const dy = world.y - last.y
        const minDist = 2 / viewport.scale
        if (dx * dx + dy * dy < minDist * minDist) return pts
        return [...pts, { x: world.x, y: world.y, p: pressure }]
      })
      return
    }
    if (isResizingCard && resizeStart.current) {
      const dx = (pt.x - resizeStart.current.sx) / viewport.scale
      const dy = (pt.y - resizeStart.current.sy) / viewport.scale
      const id = resizeStart.current.id
      const nw = Math.max(140, resizeStart.current.w + dx)
      const nh = Math.max(110, resizeStart.current.h + dy)
      updateCardLocal(id, { w: nw, h: nh })
      throttledSendCardUpdate(id, { w: nw, h: nh })
      return
    }
    if (isDraggingCard && dragStart.current) {
      const dx = (pt.x - dragStart.current.sx) / viewport.scale
      const dy = (pt.y - dragStart.current.sy) / viewport.scale
      const id = dragStart.current.id
      const nx = dragStart.current.cx + dx
      const ny = dragStart.current.cy + dy
      updateCardLocal(id, { x: nx, y: ny })
      throttledSendCardUpdate(id, { x: nx, y: ny })
      return
    }
    if (isPanning && panStart.current) {
      // Capture the ref's value now — the updater below may run after a fast
      // pointerup has already nulled panStart.current out from under it.
      const start = panStart.current
      const dx = pt.x - start.sx
      const dy = pt.y - start.sy
      setViewport((v) => clampViewport({ ...v, x: start.vx + dx, y: start.vy + dy }))
    }
  }

  function onCanvasUp(e) {
    if (e && activePointers.current.has(e.pointerId)) {
      activePointers.current.delete(e.pointerId)
    }
    if (activePointers.current.size < 2) {
      pinchState.current = null
    }
    if (isDrawing) {
      finishDrawing()
      return
    }
    if (isDraggingCard && dragStart.current) {
      const card = cards.find((c) => c.id === dragStart.current.id)
      if (card) sendCardUpdate(card.id, { x: card.x, y: card.y })
    }
    if (isResizingCard && resizeStart.current) {
      const card = cards.find((c) => c.id === resizeStart.current.id)
      if (card) sendCardUpdate(card.id, { w: card.w, h: card.h })
    }
    dragStart.current = null
    panStart.current = null
    resizeStart.current = null
    setIsPanning(false)
    setIsDraggingCard(false)
    setIsResizingCard(false)
  }

  function finishDrawing() {
    if (livePoints.length > 1) {
      const xs = livePoints.map((p) => p.x)
      const ys = livePoints.map((p) => p.y)
      const minX = Math.min(...xs)
      const maxX = Math.max(...xs)
      const minY = Math.min(...ys)
      const maxY = Math.max(...ys)
      const pad = 12
      const w = Math.max(24, maxX - minX + pad * 2)
      const h = Math.max(24, maxY - minY + pad * 2)
      const x = minX - pad
      const y = minY - pad
      const localPts = livePoints.map((p) => ({ x: p.x - x, y: p.y - y, p: p.p }))
      const segments = buildSegments(localPts)
      createCard({ type: 'ink', x, y, w, h, origW: w, origH: h, segments, color: '#3d3527' })
    }
    setIsDrawing(false)
    setLivePoints([])
  }

  function onCanvasDoubleClick(e) {
    if (e.target.closest && e.target.closest('.card')) return
    const pt = pointFromEvent(e)
    const world = screenToWorld(pt.x, pt.y)
    addTextAt(world.x - 8, world.y - 8)
  }

  // Manually attached (not JSX onWheel) with { passive:false } — some browsers
  // treat React's synthetic wheel listener as passive, which silently drops preventDefault().
  useEffect(() => {
    const el = canvasRef.current
    if (!el) return
    function handler(e) {
      if (e.target.closest && e.target.closest('.map-el')) return
      e.preventDefault()
      const vp = viewportRef.current
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect()
        const sx = e.clientX - rect.left
        const sy = e.clientY - rect.top
        const factor = Math.exp(-e.deltaY * 0.01)
        const newScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, vp.scale * factor))
        const wx = (sx - vp.x) / vp.scale
        const wy = (sy - vp.y) / vp.scale
        setViewport(clampViewport({ scale: newScale, x: sx - wx * newScale, y: sy - wy * newScale }))
      } else {
        setViewport(clampViewport({ x: vp.x - e.deltaX, y: vp.y - e.deltaY, scale: vp.scale }))
      }
    }
    el.addEventListener('wheel', handler, { passive: false })
    return () => el.removeEventListener('wheel', handler)
    // canvasRef.current is null while the board is loading (that branch's <main>
    // has no ref attached), so this must re-run once `loading` flips to false and
    // the ref actually populates — an empty dep array would bail out permanently.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading])

  function zoomBy(factor) {
    const rect = canvasRef.current.getBoundingClientRect()
    const sx = rect.width / 2
    const sy = rect.height / 2
    const newScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, viewport.scale * factor))
    const wx = (sx - viewport.x) / viewport.scale
    const wy = (sy - viewport.y) / viewport.scale
    setViewport(clampViewport({ x: sx - wx * newScale, y: sy - wy * newScale, scale: newScale }))
  }
  function resetView() {
    setViewport({ x: 80, y: 60, scale: 1 })
  }

  // --- Global keyboard / paste listeners ---

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setSelectedCardId(null)
        return
      }
      if (!selectedCardId) return
      const ae = document.activeElement
      const inField = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')
      if (inField) return
      if (e.key === 'Delete') {
        e.preventDefault()
        handleDeleteCard(selectedCardId)
        return
      }
      if (e.key === 'Backspace' && !(ae && ae.isContentEditable)) {
        e.preventDefault()
        handleDeleteCard(selectedCardId)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCardId])

  useEffect(() => {
    function handlePaste(e) {
      const ae = document.activeElement
      if (ae && (ae.isContentEditable || ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) return
      if (!canvasRef.current) return
      const rect = canvasRef.current.getBoundingClientRect()
      const vp = viewportRef.current
      const fallbackPos = { x: (rect.width / 2 - vp.x) / vp.scale, y: (rect.height / 2 - vp.y) / vp.scale }
      const pos = lastPointerWorld.current || fallbackPos
      const items = e.clipboardData && e.clipboardData.items
      if (items) {
        for (const item of items) {
          if (item.type && item.type.indexOf('image') === 0) {
            const file = item.getAsFile()
            if (file) {
              e.preventDefault()
              handleImageFile(file, pos)
              return
            }
          }
        }
      }
      const files = e.clipboardData && e.clipboardData.files
      if (files && files.length && files[0].type.indexOf('image') === 0) {
        e.preventDefault()
        handleImageFile(files[0], pos)
        return
      }
      const text = e.clipboardData ? e.clipboardData.getData('text') : ''
      if (!text) return
      const trimmed = text.trim()
      if (/^https?:\/\/\S+$/i.test(trimmed) || /^www\.\S+\.\S+$/i.test(trimmed)) {
        createLinkCard(pos.x - 110, pos.y - 75, trimmed)
      } else {
        addStickyAt(pos.x - 100, pos.y - 85, undefined, undefined, trimmed.replace(/</g, '&lt;'))
      }
    }
    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // --- Toolbar actions ---

  function addTextAt(x, y, w, h) {
    const id = createCard({ type: 'text', x, y, w: w || 240, h: h || 60, html: '' })
    setFocusCardId(id)
  }
  function addText() {
    const c = viewportCenterWorld()
    addTextAt(c.x - 120, c.y - 20)
  }

  function addStickyAt(x, y, w, h, html = '') {
    const id = createCard({
      type: 'sticky',
      x,
      y,
      w: w || 200,
      h: h || 150,
      rotate: Math.random() * 4 - 2,
      color: DEFAULT_PALETTE[Math.floor(Math.random() * DEFAULT_PALETTE.length)],
      html,
    })
    setFocusCardId(id)
  }
  function addSticky() {
    const c = viewportCenterWorld()
    const jitter = () => (Math.random() - 0.5) * 40
    addStickyAt(c.x - 100 + jitter(), c.y - 85 + jitter())
  }

  async function createLinkCard(x, y, rawUrl) {
    let url = (rawUrl || '').trim()
    if (!url) return
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url
    let domain = url
    try {
      domain = new URL(url).hostname.replace(/^www\./, '')
    } catch (e) {
      // not a fully-parseable URL — fall back to using it as-is
    }
    const id = createCard({ type: 'link', x, y, w: 220, h: 150, url, domain, title: domain })
    try {
      const preview = await fetchLinkPreview(url)
      updateCard(id, { url: preview.url, domain: preview.domain, title: preview.title, description: preview.description, image: preview.image })
    } catch (e) {
      // keep the domain-only fallback already applied
    }
  }
  function addLink() {
    const c = viewportCenterWorld()
    setPendingLink({ x: c.x - 110, y: c.y - 75, w: 220, h: 150 })
    setSelectedCardId(null)
  }
  function commitPendingLink(raw) {
    const pending = pendingLink
    setPendingLink(null)
    if (!pending) return
    createLinkCard(pending.x, pending.y, raw)
  }

  function addMap() {
    const c = viewportCenterWorld()
    createCard({ type: 'map', x: c.x - 240, y: c.y - 180, w: 480, h: 360, stops: [], routeDistance: null, routeDuration: null })
  }

  async function handleImageFile(file, pos) {
    try {
      const url = await uploadImage(file)
      createCard({ type: 'image', x: pos.x - 110, y: pos.y - 85, w: 220, h: 170, src: url })
    } catch (e) {
      console.error('Image upload failed', e)
    }
  }
  function addImage() {
    pendingImagePos.current = viewportCenterWorld()
    fileInputRef.current?.click()
  }
  function onFileChosen(e) {
    const file = e.target.files && e.target.files[0]
    if (!file) return
    handleImageFile(file, pendingImagePos.current || viewportCenterWorld())
    e.target.value = ''
  }
  function onDragOver(e) {
    e.preventDefault()
    setIsDragOver(true)
  }
  function onDrop(e) {
    e.preventDefault()
    setIsDragOver(false)
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]
    if (file && file.type.indexOf('image') === 0) {
      handleImageFile(file, screenToWorld(e.clientX, e.clientY))
    }
  }

  function formatSticky(e, cmd) {
    e.preventDefault()
    e.stopPropagation()
    document.execCommand(cmd, false, null)
  }

  // --- Map stop mutation handlers ---

  function addStopAtLngLat(cardId, lng, lat, name) {
    const card = cards.find((c) => c.id === cardId)
    if (!card) return
    const stops = [...(card.stops || []), { id: uid(), lng, lat, name: name || `Stop ${(card.stops || []).length + 1}` }]
    updateCard(cardId, { stops })
  }
  function removeStop(cardId, stopId) {
    const card = cards.find((c) => c.id === cardId)
    if (!card) return
    updateCard(cardId, { stops: (card.stops || []).filter((s) => s.id !== stopId) })
  }
  function reorderStops(cardId, fromIdx, toIdx) {
    const card = cards.find((c) => c.id === cardId)
    if (!card || !card.stops) return
    const stops = [...card.stops]
    const [moved] = stops.splice(fromIdx, 1)
    stops.splice(toIdx, 0, moved)
    updateCard(cardId, { stops })
  }
  function renameStop(cardId, stopId, name) {
    const card = cards.find((c) => c.id === cardId)
    if (!card) return
    updateCard(cardId, { stops: card.stops.map((s) => (s.id === stopId ? { ...s, name } : s)) })
  }
  function routeChanged(cardId, distance, duration) {
    updateCard(cardId, { routeDistance: distance, routeDuration: duration })
  }

  if (loading) {
    return (
      <main className="canvas-wrap">
        <div className="board-empty">Loading board…</div>
      </main>
    )
  }

  return (
    <main
      className={`canvas-wrap ${isPanning ? 'panning' : ''} ${drawMode ? 'drawing' : ''}`}
      ref={canvasRef}
      onPointerDown={onCanvasDown}
      onPointerMove={onCanvasMove}
      onPointerUp={onCanvasUp}
      onPointerLeave={onCanvasUp}
      onPointerCancel={onCanvasUp}
      onDoubleClick={onCanvasDoubleClick}
      onDrop={onDrop}
      onDragOver={onDragOver}
      onDragLeave={() => setIsDragOver(false)}
    >
      <input type="file" ref={fileInputRef} accept="image/*" style={{ display: 'none' }} onChange={onFileChosen} />
      <div
        className="grid-bg"
        style={{ backgroundSize: `${24 * viewport.scale}px ${24 * viewport.scale}px`, backgroundPosition: `${viewport.x}px ${viewport.y}px` }}
      />
      <div className="world" style={{ transform: `translate(${viewport.x}px,${viewport.y}px) scale(${viewport.scale})` }}>
        {cards.map((card) => {
          const common = {
            card,
            selected: selectedCardId === card.id,
            onDragStart: (e) => startCardDrag(card.id, e),
            onSelect: (e) => selectCard(card.id, e),
            onDelete: (e) => {
              e.stopPropagation()
              handleDeleteCard(card.id)
            },
            onResizeStart: (e) => startCardResize(card.id, e),
          }
          const focusProps = { focus: focusCardId === card.id, onFocusHandled: () => setFocusCardId(null) }

          let cardEl
          switch (card.type) {
            case 'text':
              cardEl = (
                <TextCard
                  {...common}
                  {...focusProps}
                  onTextBlur={(html) => updateCard(card.id, { html })}
                  onFormat={formatSticky}
                />
              )
              break
            case 'sticky':
              cardEl = (
                <StickyCard
                  {...common}
                  {...focusProps}
                  onTextBlur={(html) => updateCard(card.id, { html })}
                  onFormat={formatSticky}
                  onColor={(color) => updateCard(card.id, { color })}
                />
              )
              break
            case 'link':
              cardEl = <LinkCard {...common} />
              break
            case 'image':
              cardEl = <ImageCard {...common} />
              break
            case 'ink':
              cardEl = <InkCard {...common} />
              break
            case 'map':
              cardEl = (
                <MapCard
                  {...common}
                  onAddStop={(lng, lat, name) => addStopAtLngLat(card.id, lng, lat, name)}
                  onRemoveStop={(stopId) => removeStop(card.id, stopId)}
                  onReorderStops={(from, to) => reorderStops(card.id, from, to)}
                  onRenameStop={(stopId, name) => renameStop(card.id, stopId, name)}
                  onRouteChange={(d, t) => routeChanged(card.id, d, t)}
                />
              )
              break
            default:
              return null
          }

          // A single card (most likely the Mapbox/WebGL-backed map card under heavy
          // interaction) throwing shouldn't take down the whole board.
          return (
            <ErrorBoundary
              key={card.id}
              fallback={
                <div
                  className="card"
                  style={{
                    left: card.x,
                    top: card.y,
                    width: card.w,
                    height: card.h,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: '#fff',
                    color: '#a35c4f',
                    fontSize: 12,
                    textAlign: 'center',
                    padding: 8,
                    boxSizing: 'border-box',
                  }}
                >
                  Couldn't display this card
                  <button
                    className="card-del"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleDeleteCard(card.id)
                    }}
                  >
                    ×
                  </button>
                </div>
              }
            >
              {cardEl}
            </ErrorBoundary>
          )
        })}
        {isDrawing && livePoints.length > 1 && (
          <svg className="live-ink">
            {buildSegments(livePoints).map((seg, i) => (
              <line key={i} x1={seg.x1} y1={seg.y1} x2={seg.x2} y2={seg.y2} stroke="#3d3527" strokeWidth={seg.width} strokeLinecap="round" />
            ))}
          </svg>
        )}
        {pendingLink && (
          <LinkEditCard
            x={pendingLink.x}
            y={pendingLink.y}
            w={pendingLink.w}
            h={pendingLink.h}
            onCommit={commitPendingLink}
            onCancel={() => setPendingLink(null)}
          />
        )}
        {Object.entries(remoteCursors).map(([id, c]) => (
          <div key={id} className="remote-cursor" style={{ left: c.x, top: c.y, background: colorForClientId(id) }} />
        ))}
      </div>
      {isDragOver && <div className="dropghost">Drop image to add</div>}
      <Toolbar
        onAddText={addText}
        onAddSticky={addSticky}
        onAddLink={addLink}
        onAddImage={addImage}
        onAddMap={addMap}
        drawMode={drawMode}
        onToggleDraw={() => {
          setDrawMode((v) => !v)
          setSelectedCardId(null)
        }}
      />
      <ZoomPill scale={viewport.scale} onZoomIn={() => zoomBy(1.2)} onZoomOut={() => zoomBy(1 / 1.2)} onReset={resetView} />
    </main>
  )
}
