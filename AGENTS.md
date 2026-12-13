# AGENTS.md — Agent Guidelines

This repository is **Passi Table**, a "TV as the board + phones as controllers" multiplayer game platform. Context and architectural decisions live in `docs/`.

## Writing a Game

- Quick start: `npm run new-game -- <id> <title>` (scaffolds from `templates/`).
- Each game lives in `src/games/<id>/`; entry point `index.ts`, smoke test `smoke.ts`, assets in `assets/`.
- Provide `description` / `descriptionEn`, `title` / `titleEn`, and `icon` — they appear in the catalog.
- Use only the contract from `src/sdk/types.ts` and `src/sdk/scene.ts` (see `docs/03-sdk-contract.md`).
- Private per-player data must go only in `render(ctx).players[pid]`, never in `public`.
- Support `ctx.locale` (`"en"` by default, `"ru"` when Russian system locale is active).
- Every game must have a smoke test in `src/games/<id>/smoke.ts`.

## Verification Before Finishing

- `npm run typecheck`
- `npm run smoke`
- `npx tsx src/games/<id>/smoke.ts`

## Conventions

- ESM; local TS imports must use `.js` extensions.
- Do not modify `src/sdk/` without updating `docs/03-sdk-contract.md` and adding an ADR.
- Games must not touch fs, network, or timers directly — only via `ctx`.
