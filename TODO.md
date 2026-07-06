# TODO

Near-term tasks for Notepad Canvas.

- [ ] **Rotate the Mapbox token** — GitHub's push protection flagged it as a *secret*-scoped token (not the ordinary public pattern) when this repo was pushed on 2026-07-06, and it's already baked into the live Railway production build. Get a personal token from mapbox.com, revoke/rotate the old one, and swap the new one into `frontend/.env` (local) and the Railway `VITE_MAPBOX_TOKEN` variable
- [x] ~~Push this repo to GitHub~~ — done 2026-07-06: https://github.com/Apokian/Family-Notepad (private). Local history had to be rewritten first to scrub the Mapbox token out of `Digital notepad with canvas/design_handoff_notepad_canvas/Notepad Canvas.dc.html` (GitHub's push protection blocked the raw push) — the file now has a `pk.REDACTED_ROTATE_THIS_TOKEN_ON_MAPBOX` placeholder there instead
- [ ] Delete the old project copy at `Downloads\New folder` once you're working from `Projects\notepad-canvas` full-time — a file lock (likely this session itself, possibly OneDrive) blocked a clean move, so it was copied instead and the original is still sitting there
- [ ] Cosmetic: delete the leftover test image on the Railway uploads volume — `railway volume files delete --volume app-volume /76437439dc3f4770a8deceb0eef0ddae.png`
- [ ] Add Alembic migrations before making schema changes that matter (tables are currently created via `create_all` on startup)
