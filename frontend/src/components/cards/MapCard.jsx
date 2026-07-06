import { memo, useEffect, useRef } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { cardPropsEqual } from '../../canvasMath.js'

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN

function formatRouteSummary(meters, seconds) {
  const miles = meters / 1609.34
  const distText = (miles < 10 ? miles.toFixed(1) : Math.round(miles)) + ' mi'
  const totalMin = Math.round(seconds / 60)
  const days = Math.floor(totalMin / 1440)
  const hours = Math.floor((totalMin % 1440) / 60)
  const mins = totalMin % 60
  const parts = []
  if (days) parts.push(days + (days === 1 ? ' day' : ' days'))
  if (hours) parts.push(hours + ' hr')
  if (mins && !days) parts.push(mins + ' min')
  const durText = parts.length ? parts.join(' ') : '0 min'
  return `${distText} · ${durText}`
}

function MapCard({
  card,
  selected,
  onDragStart,
  onSelect,
  onDelete,
  onResizeStart,
  onAddStop,
  onRemoveStop,
  onReorderStops,
  onRenameStop,
  onRouteChange,
}) {
  const style = { left: card.x, top: card.y, width: card.w, height: card.h }
  const mapElRef = useRef(null)
  const mapRef = useRef(null)
  const stopsElRef = useRef(null)
  const markersRef = useRef([])
  const routeReqId = useRef(0)
  const dragStopIndex = useRef(null)
  const cardRef = useRef(card)
  const onAddStopRef = useRef(onAddStop)
  const onRouteChangeRef = useRef(onRouteChange)
  cardRef.current = card
  onAddStopRef.current = onAddStop
  onRouteChangeRef.current = onRouteChange

  function syncMap() {
    const map = mapRef.current
    if (!map || !map.isStyleLoaded()) return
    const stops = cardRef.current.stops || []

    markersRef.current.forEach((m) => m.remove())
    markersRef.current = stops.map((stop, i) => {
      const el = document.createElement('div')
      el.className = 'map-pin'
      el.textContent = String(i + 1)
      return new mapboxgl.Marker({ element: el }).setLngLat([stop.lng, stop.lat]).addTo(map)
    })

    if (stops.length >= 2) {
      fetchRoute(stops)
    } else {
      const src = map.getSource('route')
      if (src) src.setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: [] } })
      onRouteChangeRef.current(null, null)
    }
    if (stops.length) {
      const bounds = new mapboxgl.LngLatBounds()
      stops.forEach((s) => bounds.extend([s.lng, s.lat]))
      // The stops/route-summary panel is an overlay on top of the map, not a
      // layout sibling — pad the fit so pins and the route line land above it.
      // +40 covers the route-summary line, which lands async after this fires
      // (fetchRoute hasn't resolved yet) and would otherwise grow the panel
      // slightly past this measurement.
      const stopsHeight = stopsElRef.current ? stopsElRef.current.offsetHeight : 0
      map.fitBounds(bounds, {
        padding: { top: 60, bottom: stopsHeight + 40, left: 60, right: 60 },
        maxZoom: 14,
        duration: 400,
      })
    }
  }

  function fetchRoute(stops) {
    const coords = stops.map((s) => `${s.lng},${s.lat}`).join(';')
    const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${coords}?geometries=geojson&overview=full&access_token=${MAPBOX_TOKEN}`
    const reqId = ++routeReqId.current
    fetch(url)
      .then((r) => r.json())
      .then((data) => {
        const route = data.routes && data.routes[0]
        const map = mapRef.current
        if (!route || !map || routeReqId.current !== reqId) return
        const applyRoute = () => {
          const src = map.getSource('route')
          if (!src) {
            map.once('idle', applyRoute)
            return
          }
          src.setData({ type: 'Feature', geometry: route.geometry })
        }
        applyRoute()
        onRouteChangeRef.current(route.distance, route.duration)
      })
      .catch(() => {})
  }

  function searchAndAddStop(query) {
    if (!query || !query.trim()) return
    const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?limit=1&access_token=${MAPBOX_TOKEN}`
    fetch(url)
      .then((r) => r.json())
      .then((data) => {
        const feat = data.features && data.features[0]
        if (!feat) return
        onAddStopRef.current(feat.center[0], feat.center[1], feat.text || feat.place_name)
      })
      .catch(() => {})
  }

  useEffect(() => {
    if (!mapboxgl.accessToken) mapboxgl.accessToken = MAPBOX_TOKEN
    const stops = cardRef.current.stops || []
    const first = stops[0]
    const center = first ? [first.lng, first.lat] : [-122.4194, 37.7749]
    const map = new mapboxgl.Map({
      container: mapElRef.current,
      style: 'mapbox://styles/mapbox/light-v11',
      center,
      zoom: 11,
      attributionControl: false,
    })
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right')
    mapRef.current = map

    // Without preventDefault() here, a lost WebGL context (GPU pressure from heavy
    // pan/zoom is a common trigger) is permanent instead of recoverable.
    const canvas = map.getCanvas()
    const handleContextLost = (e) => {
      e.preventDefault()
      console.warn('Mapbox WebGL context lost — attempting recovery')
    }
    const handleContextRestored = () => {
      syncMap()
    }
    canvas.addEventListener('webglcontextlost', handleContextLost, false)
    canvas.addEventListener('webglcontextrestored', handleContextRestored, false)

    const ensureRouteLayer = () => {
      if (!map.getSource('route')) {
        map.addSource('route', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'LineString', coordinates: [] } } })
      }
      if (!map.getLayer('route')) {
        map.addLayer({
          id: 'route',
          type: 'line',
          source: 'route',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: { 'line-color': '#3d3527', 'line-width': 3, 'line-opacity': 0.85 },
        })
      }
    }
    map.on('load', () => {
      ensureRouteLayer()
      syncMap()
    })
    map.on('style.load', () => {
      ensureRouteLayer()
      syncMap()
    })
    map.on('click', (e) => onAddStopRef.current(e.lngLat.lng, e.lngLat.lat))

    return () => {
      canvas.removeEventListener('webglcontextlost', handleContextLost)
      canvas.removeEventListener('webglcontextrestored', handleContextRestored)
      try {
        map.remove()
      } catch (e) {
        // already torn down
      }
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Re-sync markers/route whenever stops change, whether from this client or a remote peer.
  useEffect(() => {
    syncMap()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.stops])

  useEffect(() => {
    if (mapRef.current) {
      try {
        mapRef.current.resize()
      } catch (e) {
        // not mounted yet
      }
    }
  }, [card.w, card.h])

  const stops = card.stops || []
  const hasRoute = card.routeDistance != null

  return (
    <div className={`card mapcard ${selected ? 'selected' : ''}`} style={style} onPointerDown={onDragStart} onClick={onSelect}>
      <div className="map-topbar">
        <div className="map-drag-handle" title="Drag to move">⠿</div>
        <div className="map-search" onPointerDown={(e) => e.stopPropagation()}>
          <input
            placeholder="Search a place, press Enter"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                searchAndAddStop(e.target.value)
                e.target.value = ''
              }
            }}
          />
        </div>
      </div>
      <div className="map-el" ref={mapElRef} onPointerDown={(e) => e.stopPropagation()} />
      {stops.length > 0 && (
        <div className="map-stops" ref={stopsElRef} onPointerDown={(e) => e.stopPropagation()}>
          {stops.map((st, idx) => (
            <div
              key={st.id}
              className="stop-row"
              draggable
              onDragStart={() => {
                dragStopIndex.current = idx
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                const from = dragStopIndex.current
                if (from == null || from === idx) return
                onReorderStops(from, idx)
                dragStopIndex.current = null
              }}
            >
              <span className="stop-num">{idx + 1}</span>
              <span
                className="stop-name"
                contentEditable
                suppressContentEditableWarning
                ref={(el) => {
                  if (el && el.textContent !== st.name) el.textContent = st.name
                }}
                onBlur={(e) => onRenameStop(st.id, e.currentTarget.textContent)}
              />
              <button
                className="stop-del"
                onClick={(e) => {
                  e.stopPropagation()
                  onRemoveStop(st.id)
                }}
              >
                ×
              </button>
            </div>
          ))}
          {hasRoute && <div className="map-route-summary">{formatRouteSummary(card.routeDistance, card.routeDuration)}</div>}
        </div>
      )}
      <button className="card-del" onClick={onDelete}>×</button>
      <div className="resize-handle" onPointerDown={onResizeStart} />
    </div>
  )
}

export default memo(MapCard, cardPropsEqual)
