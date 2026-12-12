# Agent Prompt: Mists of Citadel (`mists-of-citadel`)

## Metadata
- **Game ID:** `mists-of-citadel`
- **Title:** `Туманы цитадели` / `Mists of Citadel`
- **Players:** `1–5` (cooperative)
- **Prompt Author / Model:** Antigravity (Gemini 4 Hydrogen)
- **Per-Agent Build Log:**
  - `Antigravity / Gemini 4 Hydrogen` — initial prompt specification

---

## Goal
Build a cooperative tile-laying game (levels 1–6) where players work together to contain spreading mist and ghosts while scoring team points, in `src/games/mists-of-citadel/` following `docs/03-sdk-contract.md`.

## Game Rules
1. **Lobby:** Players choose difficulty level (`1–6`), deck size multiplier, and language (`ru` / `en`).
2. **Board:** Unbounded 2D grid (no fixed `19×19` boundary; supports negative coordinates) starting from a 2×2 center tile (`START_ORIGIN`).
3. **Turn Flow:**
   - **Place Tile (`place`):** Active player sees legal cells on a `zoomView` interactive phone map (green = valid at current rotation, amber = auto-rotates to a legal orientation), rotates left/right, previews placement, and proceeds to claim.
   - **Claim / Guards (`claim`):** Player may place a guard meeple on a road, castle, or mist/graveyard, or skip.
   - **Mist & Ghosts:** Unsealed mist banks spawn ghosts onto the board; sealing mist clears ghosts.
   - **Scoring / Win / Loss:** Team shares one score against the level target (e.g., `130`). Running out of ghosts in the supply (`> 18` ghosts on board) loses the game; reaching the target score wins.

## TV vs Phone UI
- **TV (`public`):** Dynamically scaled tile grid (`mists-tiles-atlas.png`), ghost counters, sealed markers, team score vs target, ghosts remaining in supply, deck count, and current tile preview.
- **Phone (`players[pid]`):** `zoomView` interactive board with tap-to-place (`select-cell`), graphical `rotate-left` / `rotate-right` buttons, guard placement preview, and `confirm-turn` / `reset-turn`.

## Verification
- Write `src/games/mists-of-citadel/smoke.ts` covering unbounded grid placement, ghost spawning & sealing, guard claiming, and a full playthrough to win.
- Run `npm run typecheck`, `npm run bundle-games`, and `npx tsx src/games/mists-of-citadel/smoke.ts`.
