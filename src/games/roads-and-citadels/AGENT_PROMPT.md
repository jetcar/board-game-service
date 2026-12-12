# Agent Prompt: Roads & Citadels (`roads-and-citadels`)

## Metadata
- **Game ID:** `roads-and-citadels`
- **Title:** `Дороги и города` / `Roads & Citadels`
- **Players:** `2–5`
- **Prompt Author / Model:** Antigravity (Gemini 4 Hydrogen)
- **Per-Agent Build Log:**
  - `Antigravity / Gemini 4 Hydrogen` — initial prompt specification

---

## Goal
Build a competitive tile-laying board game (roads, cities, monasteries, fields) with an optional **Princess & Dragon** expansion toggled in the lobby, in `src/games/roads-and-citadels/` following `docs/03-sdk-contract.md`.

## Game Rules
1. **Lobby:** Players toggle language (`ru` / `en`) and optionally enable the **Princess & Dragon** expansion (`expansion.ts`).
2. **Board:** Unbounded 2D grid starting from the center starting tile (`reviewed-tile-atlas.png`, `city-road-atlas-revised.png`). Tiles must match adjacent edges (`city`, `road`, `field`).
3. **Turn Flow:**
   - **Tile Placement:** Active player taps a legal cell on the `zoomView` interactive phone map, rotates (`rotate-left` / `rotate-right`), and confirms.
   - **Meeple Placement:** Player may place one of their 7 meeples on a road, city, monastery, or field segment of the just-placed tile (unless occupied by a connected feature).
   - **Expansion Mechanics (when enabled):** Magic portal, Princess (removes a knight), Fairy (bonus points & protection), and Dragon (moves 6 steps eating meeples).
   - **Scoring:** Completed roads, cities, and monasteries score immediately and return meeples; fields and incomplete features score at game end.

## TV vs Phone UI
- **TV (`public`):** Dynamically scaled tile grid with meeples, expansion markers (Dragon/Fairy), scoreboard, remaining tiles, and current tile preview.
- **Phone (`players[pid]`):** `zoomView` interactive map with green/amber placement hints, rotate buttons, feature/meeple claim preview, and expansion action buttons.

## Verification
- Write `src/games/roads-and-citadels/smoke.ts` and `src/games/roads-and-citadels/expansion.smoke.ts`.
- Run `npm run typecheck`, `npm run bundle-games`, `npx tsx src/games/roads-and-citadels/smoke.ts`, and `npx tsx src/games/roads-and-citadels/expansion.smoke.ts`.
