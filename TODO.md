# TODO

Near-term tasks for Notepad Canvas.

- [ ] Get a personal Mapbox token and swap it into `frontend/.env` (local) and the Railway `VITE_MAPBOX_TOKEN` variable — currently running on the shared demo token from the original design handoff
- [ ] Push this repo to GitHub if you want it backed up remotely (currently only committed locally, deployed straight from this machine via the Railway CLI)
- [ ] Delete the old project copy at `Downloads\New folder` once you're working from `Projects\notepad-canvas` full-time — a file lock (likely this session itself, possibly OneDrive) blocked a clean move, so it was copied instead and the original is still sitting there
- [ ] Cosmetic: delete the leftover test image on the Railway uploads volume — `railway volume files delete --volume app-volume /76437439dc3f4770a8deceb0eef0ddae.png`
- [ ] Add Alembic migrations before making schema changes that matter (tables are currently created via `create_all` on startup)
