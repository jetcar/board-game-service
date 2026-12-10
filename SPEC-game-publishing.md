# SPEC: game publishing

## Goal
Register games and upload a bundle plus optional files through the web UI or HTTP API.

## Contract
- `POST /api/admin/games` registers metadata using a bearer admin key.
- `PUT /api/admin/games/:id/files/:filename` uploads one raw file at a time.
- `bundle.js` is required before the listing becomes public; retries may resume missing
  files using the same game ID and filename.
- `bundle.js` must include static metadata emitted by the project bundler, and its game ID
  must match the registered ID. Reject mismatches before saving the public bundle.
- Metadata and files persist in `GAME_CATALOG_DIR` or `game-catalog-data/`.
- Validate IDs and names, prevent built-in ID collisions, cap file sizes and hash bytes.

## Acceptance
- UI registers and uploads several files.
- Unauthorized writes fail; invalid paths and oversize requests are rejected.
- A complete game appears in the public API and survives server restart.
