# Agent Prompt: Crown Shards (`crown-shards`)

## Metadata
- **Game ID:** `crown-shards`
- **Title:** `Осколки короны`
- **Players:** `2–4`
- **Prompt Author / Model:** Antigravity (Gemini 4 Hydrogen)
- **Per-Agent Build Log:**
  - `Antigravity / Gemini 4 Hydrogen` — initial prompt specification

---

## Goal
Build a tactical 5×5 grid crystal-collection card game for 2–4 players from scratch in `src/games/crown-shards/` following `docs/03-sdk-contract.md`.

## Game Rules
1. **Board:** A 5×5 grid with terrain types (`plain`, `forest`, `mountain`, `water`, `ruins`), 4 crystal locations (`2,1`, `0,3`, `4,3`, `2,4`), and 4 corner-ish spawn points. `water` and `mountain` (or occupied cells) block movement.
2. **Cards & Hand:** Each player has a 9-card deck containing 3 copies each of:
   - `scout` (1 step orthogonal)
   - `charge` (2 steps orthogonal)
   - `shadow` (1 step orthogonal or diagonal)
   Players draw a hand of cards and cycle through deck/discard.
3. **Turn Flow:** Active player selects a card (`choose-card`), then picks a legal destination cell (`choose-move`). Landing on a crystal collects it (`+1` score).
4. **Win Condition:** First player to `3` crystals wins, or highest score after `6` rounds.

## TV vs Phone UI
- **TV (`public`):** 5×5 terrain board with player tokens and crystal markers, round counter, active player indicator, and scoreboard.
- **Phone (`players[pid]`):** Private hand of movement cards during `choose-card`, legal target cell buttons during `choose-move`, and waiting status off-turn.

## Verification
- Write `src/games/crown-shards/smoke.ts` testing legal/illegal moves, crystal collection, deck cycling, privacy, and victory.
- Run `npm run typecheck`, `npm run bundle-games`, and `npx tsx src/games/crown-shards/smoke.ts`.
