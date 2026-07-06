# Handoff: Notepad Canvas (infinite-canvas notepad app)

## Overview
An infinite pan/zoom canvas notepad. Users drop plain text, colored sticky notes, freehand ink strokes, images, web-link preview cards, and real interactive maps (Mapbox, with route planning) anywhere on a canvas. Content is organized into multiple boards (switchable via a sidebar). Currently a client-only prototype persisting to browser localStorage.

## About the Design Files
The bundled file (`Notepad Canvas.dc.html`) is a **working HTML/React prototype**, not production code to copy verbatim — though the interaction logic (drag math, pan/zoom transforms, drawing capture) is functionally complete and can largely be ported as-is. The task is to **recreate this in your target codebase's stack** (React web app, React Native, native mobile, etc.), replacing the prototype's localStorage persistence with a real backend, using your app's existing component/design patterns where they exist.

## Fidelity
**High-fidelity, functional prototype.** All interactions described below are implemented and working in the HTML file, not just visual mockups — treat the HTML/JS as the source of truth for exact behavior, and the values below as the source of truth for colors/spacing/typography.

## Core Concept: Infinite Canvas
- A `.world` div is panned/zoomed via `transform: translate(vx,vy) scale(s)`, `transform-origin: 0 0`.
- Coordinate conversion: `screen = viewport + world * scale` ⇔ `world = (screen - viewport) / scale`.
- Pan: click-drag empty canvas (or two-finger trackpad scroll) translates the viewport.
- Zoom: Ctrl/Cmd + scroll, or trackpad pinch, zooms centered on the cursor (see `onWheel` in the JS for the exact center-preserving math).
- A dot-grid background (`radial-gradient`, 24px spacing) scrolls/scales with the viewport for a "paper" feel.
- Double-click on empty canvas creates a plain text element at that point, focused for immediate typing.

## Card Types (all draggable + resizable via a bottom-right grip)
1. **Text** — borderless, plain rich text (bold/italic/bullet list), no background. This is the primary "type anywhere" element.
2. **Sticky note** — colored card (4-color pastel palette swappable per note), same rich text controls.
3. **Ink** — freehand drawing. Captured via Pointer Events for unified mouse/touch/pen support, with **pressure-sensitive stroke width** (pen input). Stored as a list of line segments (`{x1,y1,x2,y2,width}`) inside an SVG scaled via `viewBox` + `preserveAspectRatio="none"` so resizing the bounding box stretches the drawing.
4. **Link** — paste/type a URL; auto-generates a title + domain (via the `URL` API — no real og:image scraping is done, that would need a backend proxy for real screenshot/metadata fetching).
5. **Image** — drag-and-drop a file, or paste an image (e.g. a screenshot) directly onto the canvas. Stored as base64 data URLs in the prototype (should become real uploaded assets in production).
6. **Map** — embedded Mapbox GL map. Click the map or search a place to drop numbered stop pins; drag stops to reorder in a floating list; a driving route + distance/time (converted to miles / hours+minutes client-side) is fetched from the Mapbox Directions API and redrawn whenever stops change.

## Global Interactions
- **Paste anywhere** (not just onto a specific card): image on clipboard → new image card; URL-like text → new link card; plain text → new sticky note. This is a global `paste` listener that ignores paste events while an input/contentEditable is focused (so normal text pasting inside notes still works).
- **Delete key** always deletes the selected card, even mid-edit. **Backspace** only deletes the card when the card is selected but not actively being typed into (otherwise it edits text normally).
- **Escape** deselects.
- Multiple **boards**: sidebar list, rename (double-click name), delete (hover to reveal ×), each board has its own independent card set + viewport (pan/zoom) position.

## Interaction/State to Reimplement
- Card model: `{ id, type, x, y, w, h, ...type-specific fields }`, stored per-board.
- Viewport model: `{ x, y, scale }` per board.
- Drag: mousedown/pointerdown on a card records the start pointer + card position; pointermove converts screen delta to world delta (`/scale`) and updates position; text/inputs/buttons inside a card are excluded from starting a drag (checked via `closest()`).
- Resize: same pattern, dragging a corner handle, with sane per-type minimum sizes.
- All card interaction handlers use **Pointer Events** (`pointerdown/pointermove/pointerup/pointercancel`), not separate mouse/touch handlers — this is what unifies mouse, touch, and pen and exposes `event.pressure` for the ink tool.

## Visual Design Tokens
- **Fonts**: Inter (UI text), Fraunces (serif, used only for the sidebar board-name heading) — both via Google Fonts.
- **Background**: `#faf8f4` (warm paper white).
- **Sidebar**: `#fbfaf7` background, `#ece6d9` border, active board row `#efe8d8`.
- **Ink/primary text color**: `#3d3527` (also used as default ink stroke color, toolbar text, map pins/route line).
- **Sticky palette** (4 pastel swatches, OKLCH, all same lightness/chroma, varied hue): `oklch(0.9 0.05 85)` (yellow), `oklch(0.9 0.05 150)` (green), `oklch(0.9 0.05 320)` (pink), `oklch(0.9 0.05 230)` (blue).
- **Card shadow**: `0 6px 18px rgba(60,50,20,.1)`.
- **Corner radius**: 10px on cards, 8–13px on toolbar/sidebar chrome.
- **Toolbar**: floating pill, bottom-center, white bg, `#ece6d9` border.
- Mobile (`max-width: 760px`): sidebar becomes a slide-over drawer with a hamburger toggle + scrim.

## Data / Backend Requirements for a Real Product
The prototype has **no backend** — everything lives in one browser's `localStorage`. To ship this as a real multi-device product you need:
1. **Auth** (even a simple magic-link/email login) so boards belong to a user.
2. **A database** for boards + cards (a JSON blob per card is fine to start; consider a proper schema if you need search/filtering later).
3. **Real-time sync** (optional but expected for a "canvas" tool) if multiple devices/users may edit concurrently — e.g. CRDT (Yjs/Automerge) or simple last-write-wins with periodic autosave, depending on whether multiplayer matters.
4. **Image storage** — replace base64 data URLs with actual uploaded files (S3/Cloud Storage) + served URLs.
5. **Link previews** — replace the client-side domain-only guess with a backend endpoint that fetches and parses OpenGraph metadata (title/image) server-side (fetching arbitrary URLs from the browser hits CORS).
6. **Mapbox** — the prototype uses a public Mapbox token client-side (this is normal/expected for Mapbox GL JS + Directions/Geocoding APIs), but you should put it behind your own domain-restricted token in production, and consider proxying Directions/Geocoding calls server-side if you want to hide usage/rate-limit per user.

## Assets
No external image assets — all "photo" placeholders are Mapbox map tiles or user-provided content (paste/drag). Fonts are loaded from Google Fonts CDN. Mapbox GL JS/CSS loaded from Mapbox's CDN (`api.mapbox.com`).

## Files
- `Notepad Canvas.dc.html` — the full working prototype (single file, view directly in a browser). Search for the `class Component extends DCLogic` block for all interaction logic; the markup above it is the template.
- `BRIEFING.md` — a short plain-language summary of this handoff; start there.
- `screenshots/` — reference captures of the sidebar/toolbar and a few card types in place.
