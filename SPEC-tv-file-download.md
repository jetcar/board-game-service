# SPEC: TV file download

## Goal
Keep the TV as the only multiplayer host while making server-published games available
to its local catalog.

## Contract
- TV consumes `GET /api/games` and downloads bundle and listed file URLs.
- Every downloaded file is checked against its declared size and SHA-256 before storage.
- Existing built-in and cached games remain usable when the server is unavailable.
- Party creation and phone communication continue through the TV's local `TvServer`.

## Acceptance
- Server entries are compatible with the current TV bundle downloader.
- Additional files have integrity metadata and stable version-specific local storage.
