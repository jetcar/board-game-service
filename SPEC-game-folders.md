# SPEC: per-game folders

Each game lives at `src/games/<id>/` with `index.ts`, `smoke.ts`, and optional `assets/`.
Bundled Android files live at `android/app/src/main/assets/games/<id>/bundle.js`.
The bundle builder discovers directories and embeds a static catalog metadata marker.
The catalog server imports only each folder's `index.ts`.

Acceptance: every existing and new game has one folder; scaffolding and smoke/build scripts
use that structure; Android still loads and plays every bundled game.
