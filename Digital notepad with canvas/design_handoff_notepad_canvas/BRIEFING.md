# Briefing Note — Notepad Canvas

## What this is
An infinite-canvas notepad web app: an open pan/zoom board where you can type text anywhere, drop colored sticky notes, draw freehand (with pressure sensitivity for pen/stylus input), paste images or screenshots, paste web links (auto-generates a title/domain card), and drop in a real interactive map with click-to-add stops, drag-to-reorder waypoints, and live driving-route distance/time. Multiple boards are supported via a sidebar. See `screenshots/` for a look at the sidebar, toolbar, and card types in action.

## Current state
A fully working, single-file HTML/React prototype. Everything (boards, cards, positions) is saved to the browser's `localStorage` — so it persists on reload in the same browser, but isn't backed by a server and doesn't sync across devices.

## What's genuinely done and reusable
- All interaction math (infinite pan/zoom, drag, resize, pressure-sensitive ink) is implemented and tested — not a visual mockup.
- Full card type set: text, sticky note, ink drawing, link preview, image, and Mapbox map with route planning.
- Global convenience behaviors: paste-anywhere (auto-detects image vs. URL vs. plain text), double-click-to-add-text, keyboard delete.

## What's still needed for a real product
- A backend: auth, a database for boards/cards, and (if multiplayer matters) real-time sync.
- Real image hosting instead of base64 data URLs.
- Server-side link-preview fetching (today it's just the domain name, client-side, since browsers can't fetch arbitrary pages cross-origin).
- A production Mapbox token scoped to your domain.

Full technical detail, design tokens, and exact interaction specs are in `README.md`.
