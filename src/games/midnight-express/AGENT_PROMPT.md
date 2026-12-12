# Agent Prompt: Midnight Express (`midnight-express`)

## Metadata
- **Game ID:** `midnight-express`
- **Title:** `Midnight Express`
- **Players:** `1–4` (supports solo vs Bot)
- **Prompt Author / Model:** Antigravity (Gemini 4 Hydrogen)
- **Per-Agent Build Log:**
  - `Antigravity / Gemini 4 Hydrogen` — initial prompt specification

---

## Goal
Build a Wild-West train-heist programmed-action game for 1–4 players (with optional solo Bot) in `src/games/midnight-express/` following `docs/03-sdk-contract.md`.

## Game Rules
1. **Setup:** A train with `Locomotive` + `N` wagons (`Mail`, `Saloon`, `Compartment`, `Baggage`), each with interior (`floorLoot`) and `roofLoot` (`purse`, `jewel`, `strongbox` in Locomotive). A Marshal starts in the Locomotive.
2. **Positioning (`positioning`):** Players pick their starting wagon.
3. **Planning (`planning`):** Over 5 rounds, players secretly program 3 action cards per round (`move`, `climb`, `punch`, `shoot`, `marshal`, `loot`) with direction (`-1` / `+1`).
4. **Resolution (`resolving`):** Programmed cards resolve in order on the TV: moving between cars, climbing between floor/roof, punching bandits to drop loot, shooting to add hits (`+150` per hit), moving the Marshal (who forces bandits onto the roof), and grabbing loot.
5. **Bilingual:** Supports `en` / `ru` toggle.

## TV vs Phone UI
- **TV (`public`):** Illustrated train cars (`train-locomotive-approved.webp`, `train-wagon-approved.webp`), bandit tokens on floor/roof, Marshal position, loot icons (`loot-icons-approved.webp`), ammo & loot totals.
- **Phone (`players[pid]`):** Private hand of action cards (`action-atlas.png`), programmed queue slots, direction controls, and Ready button.

## Verification
- Write `src/games/midnight-express/smoke.ts` covering 5 rounds, privacy of planned cards, movement, combat, Marshal, scoring, and disconnects.
- Run `npm run typecheck`, `npm run bundle-games`, and `npx tsx src/games/midnight-express/smoke.ts`.
