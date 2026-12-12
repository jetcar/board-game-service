# Agent Prompt: Farmfront (`farmfront`)

## Metadata
- **Game ID:** `farmfront`
- **Title:** `Битва ферм` / `Farmfront`
- **Players:** `3–4` (supports solo/partial rooms with AI Bots)
- **Prompt Author / Model:** Antigravity (Gemini 4 Hydrogen)
- **Per-Agent Build Log:**
  - `Antigravity / Gemini 4 Hydrogen` — initial prompt specification

---

## Goal
Build an asymmetric hex-map strategy game with mutated farm factions, buildings, spies, and nuclear strikes for 3–4 players (with optional AI bots) in `src/games/farmfront/` following `docs/03-sdk-contract.md` and `docs/farmfront-rules.md`.

## Game Rules
1. **Lobby & Bots:** 3–4 seats; players can add AI bots (`bots.ts`) to fill empty seats and start with 1+ human players.
2. **Setup (`setup`):** Players pick a faction/mutation (`MUTATIONS`, `SPECIES`) and a starting region on the axial hex map.
3. **Phases:** `preparation` → `actions` (move herds, attack neighbors, construct `barn` / `armory`, play `SPIES` cards, launch nuclear charges) → `resources` (harvest region resources) → `discard` → next turn.
4. **Private Information:** Each player's spy hand and unrevealed region human counts (`humans`) are strictly private.
5. **Win Condition:** First player to reach `10` victory points wins.

## TV vs Phone UI
- **TV (`public`):** Illustrated axial hex map (`art.ts`), player mats with VP, resources, and mutations, phase banner, and event log.
- **Phone (`players[pid]`):** Tabbed controller (`game`, `help`, `cards` with `cardDeck`), private spy cards, legal action buttons, and bot controls in lobby.

## Verification
- Write `src/games/farmfront/smoke.ts`, `src/games/farmfront/render.smoke.ts`, and `src/games/farmfront/bots.smoke.ts`.
- Run `npm run typecheck` and `npm run farmfront-smoke`.
