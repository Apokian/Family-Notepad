import { useCallback, useEffect, useRef, useState } from 'react'
import { WS_URL, fetchBoard, updateBoardViewport } from './api'

function genClientId() {
  return Math.random().toString(36).slice(2, 10)
}

export function useBoardData(boardId) {
  const [cards, setCards] = useState([])
  const [viewport, setViewport] = useState({ x: 80, y: 60, scale: 1 })
  const [loading, setLoading] = useState(true)
  const [remoteCursors, setRemoteCursors] = useState({})

  const wsRef = useRef(null)
  const viewportRef = useRef(viewport)
  const clientIdRef = useRef(genClientId())

  useEffect(() => {
    viewportRef.current = viewport
  }, [viewport])

  // Load the board, then open a live WebSocket connection for card sync.
  useEffect(() => {
    let cancelled = false
    let ws = null
    let reconnectTimer = null
    let attempt = 0

    setLoading(true)
    fetchBoard(boardId).then((data) => {
      if (cancelled) return
      setCards(data.cards)
      setViewport(data.viewport)
      setLoading(false)
    })

    function connect() {
      ws = new WebSocket(`${WS_URL}/ws/boards/${boardId}`)
      wsRef.current = ws

      ws.onopen = () => {
        attempt = 0
      }

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data)
        // The server broadcasts to every connection in the room, including the
        // sender, so its own edits echo back. Applying that echo would overwrite
        // whatever the user has done locally since sending it (e.g. dragged
        // further while the round-trip was in flight) — a visible stutter tied
        // to network latency. Local optimistic state is already correct, so
        // self-originated messages are just acknowledgements: skip re-applying them.
        if (msg.clientId === clientIdRef.current) return
        if (msg.type === 'card:add' || msg.type === 'card:update') {
          setCards((prev) => {
            const idx = prev.findIndex((c) => c.id === msg.card.id)
            if (idx === -1) return [...prev, msg.card]
            const next = [...prev]
            next[idx] = msg.card
            return next
          })
        } else if (msg.type === 'card:delete') {
          setCards((prev) => prev.filter((c) => c.id !== msg.id))
        } else if (msg.type === 'cursor') {
          setRemoteCursors((prev) => ({ ...prev, [msg.clientId]: { x: msg.x, y: msg.y, ts: Date.now() } }))
        }
      }

      ws.onclose = () => {
        if (cancelled) return
        attempt += 1
        const delay = Math.min(1000 * 2 ** attempt, 10000)
        reconnectTimer = setTimeout(connect, delay)
      }
    }
    connect()

    return () => {
      cancelled = true
      clearTimeout(reconnectTimer)
      if (ws) ws.close()
      wsRef.current = null
    }
  }, [boardId])

  // Drop stale remote cursors (peer navigated away / connection died).
  useEffect(() => {
    const t = setInterval(() => {
      const cutoff = Date.now() - 8000
      setRemoteCursors((prev) => {
        const next = {}
        for (const [id, c] of Object.entries(prev)) {
          if (c.ts >= cutoff) next[id] = c
        }
        return next
      })
    }, 4000)
    return () => clearInterval(t)
  }, [])

  // Viewport is per-device, so it's persisted for "resume where I left off"
  // but never broadcast over the socket to other connected clients.
  useEffect(() => {
    if (loading) return
    const t = setTimeout(() => {
      updateBoardViewport(boardId, viewportRef.current).catch(() => {})
    }, 800)
    return () => clearTimeout(t)
  }, [viewport, boardId, loading])

  const send = useCallback((msg) => {
    const ws = wsRef.current
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg))
  }, [])

  const addCard = useCallback(
    (card) => {
      setCards((prev) => [...prev, card])
      send({ type: 'card:add', card, clientId: clientIdRef.current })
    },
    [send],
  )

  const updateCardLocal = useCallback((id, patch) => {
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  }, [])

  const sendCardUpdate = useCallback(
    (id, patch) => {
      send({ type: 'card:update', id, patch, clientId: clientIdRef.current })
    },
    [send],
  )

  const updateCard = useCallback(
    (id, patch) => {
      updateCardLocal(id, patch)
      sendCardUpdate(id, patch)
    },
    [updateCardLocal, sendCardUpdate],
  )

  const deleteCard = useCallback(
    (id) => {
      setCards((prev) => prev.filter((c) => c.id !== id))
      send({ type: 'card:delete', id, clientId: clientIdRef.current })
    },
    [send],
  )

  const sendCursor = useCallback(
    (x, y) => {
      send({ type: 'cursor', clientId: clientIdRef.current, x, y })
    },
    [send],
  )

  return {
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
  }
}
