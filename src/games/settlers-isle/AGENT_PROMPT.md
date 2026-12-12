# Agent Prompt: Settlers Isle (`settlers-isle`)

## Metadata
- **Game ID:** `settlers-isle`
- **Title:** `Остров поселенцев` / `Settlers Isle`
- **Players:** `3–4`
- **Prompt Author / Model:** Antigravity (Gemini 4 Hydrogen)
- **Per-Agent Build Log:**
  - `Antigravity / Gemini 4 Hydrogen` — initial prompt specification

---

## Goal
Build a Catan-style hex-island resource & building game for 3–4 players in `src/games/settlers-isle/` following `docs/03-sdk-contract.md`.

## Game Rules
1. **Board:** 19 hexes arranged in 5 rows (`-2..2`) with 54 vertices and 72 edges (`rules.ts`). Terrains: `wood`, `brick`, `grain`, `wool`, `ore`, and `desert`.
2. **Setup (`startIsland`):** Requires 3–4 players; only the first player can start. Automatically places 2 starting settlements and 2 roads per player obeying the distance rule (no adjacent settlements).
3. **Turn Flow:**
   - **Roll (`roll`):** Active player rolls 2d6. Matching numbered hexes produce `1` resource per settlement and `2` per city for all owners. On a `7` (`harvest` phase), active player picks 1 free resource from the bank.
   - **Build & Trade (`build`):** Build `road` (wood+brick), `settlement` (wood+brick+grain+wool, connected to own road, obeying distance rule), or upgrade settlement to `city` (2 grain + 3 ore). Or trade `4:1` at the port.
   - **End Turn (`end`):** Advances to next connected player.
4. **Win Condition:** First player to reach `10` victory points (`1` per settlement, `2` per city) wins immediately.

## TV vs Phone UI
- **TV (`public`):** 19-hex island rendered from `terrain-atlas.png` with hex letters (`A..S`), production numbers (`6` and `8` highlighted), player buildings/roads, and victory point standings.
- **Phone (`players[pid]`):** Private resource counts, roll/harvest buttons, build menu with paginated legal vertex/edge targets, `4:1` port trade controls, and end-turn button.

## Verification
- Write `src/games/settlers-isle/smoke.ts` covering topology (19 hexes, 54 vertices, 72 edges), starting distance rule, dice production, legal/illegal builds, `4:1` trade, privacy, and 10-point victory.
- Run `npm run typecheck`, `npm run bundle-games`, and `npx tsx src/games/settlers-isle/smoke.ts`.
