# Agent Prompt: Card Battle (`card-battle`)

## Metadata
- **Game ID:** `card-battle`
- **Title:** `Больше карта` (or localized)
- **Players:** `2–8`
- **Prompt Author / Model:** Antigravity (Gemini 4 Hydrogen)
- **Per-Agent Build Log:**
  - `Antigravity / Gemini 4 Hydrogen` — initial prompt specification

---

## Goal
Build a fast, hidden-card showdown game for 2–8 players from scratch in `src/games/card-battle/` using only the SDK contract in `docs/03-sdk-contract.md` (`src/sdk/types.ts`, `src/sdk/scene.ts`).

## Game Rules
1. **Setup & Dealing:** Each connected player is dealt one random card from a standard 52-card deck (ranks `2..14` displayed as `2..10, J, Q, K, A`, suits `♠ ♥ ♦ ♣`).
2. **Playing Phase:** Players see only their own card on their phone. On the TV, cards remain hidden until all active players press **Reveal** (`reveal`).
3. **Resolution (`revealed` phase):** Once everyone reveals, the TV shows every player's card, awards `+1` point to the highest rank (ties award no single winner or handle ties clearly), and offers a **Next Round** (`next`) button to deal fresh cards.
4. **Join / Leave:** Players joining mid-round get a fresh card; leaving removes them cleanly without crashing.

## TV vs Phone UI
- **TV (`public`):** Round number, player list with scores, and hidden/revealed cards. Never leak unrevealed cards into `public`.
- **Phone (`players[pid]`):** Player's private card, **Reveal** button during `playing`, round result + **Next Round** button during `revealed`.

## Verification
- Write `src/games/card-battle/smoke.ts` covering setup, privacy (unrevealed cards absent from `public` and other players' scenes), reveal flow, scoring, and next round.
- Run `npm run typecheck`, `npm run bundle-games`, and `npx tsx src/games/card-battle/smoke.ts`.
