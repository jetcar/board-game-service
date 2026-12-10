# SPEC: catalog API

## Goal
Let TVs list and download shared game bundles and additional files. The central server
must not start a game runtime, create rooms, or expose gameplay sockets.

## Contract
- `GET /api/games` lists built-in and fully uploaded published games.
- Each file has a URL, byte length, SHA-256, and version query support.
- Unknown IDs/files return 404; mismatched requested version returns 409.
- Game files are served as bytes. Catalog metadata is JSON.

## Acceptance
- No `GameRuntime`, `WebSocketServer`, or room/action route in central host.
- Smoke flow verifies listing, SHA-256, file download and missing game behavior.
