# SPEC: SDK delivery

## Goal
Make the contract and starter files discoverable from the catalog website and API.

## Contract
- `/api/sdk` returns stable download links.
- `/downloads/sdk-contract`, `/downloads/game-authoring`, and `/downloads/game-template`
  serve the repository's source documents.
- No client-side code generation or execution is performed by the catalog server.

## Acceptance
- Each link downloads the corresponding current source file.
