# Agent Prompt: Majority (`majority`)

## Metadata
- **Game ID:** `majority`
- **Title:** `Угадай большинство`
- **Players:** `3–8`
- **Prompt Author / Model:** Antigravity (Gemini 4 Hydrogen)
- **Per-Agent Build Log:**
  - `Antigravity / Gemini 4 Hydrogen` — initial prompt specification

---

## Goal
Build a 3-round social voting party game for 3–8 players in `src/games/majority/` following `docs/03-sdk-contract.md`.

## Game Rules
1. **Voting (`voting` phase):** Each round presents a two-choice dilemma (`A` vs `B`, e.g., Cats vs Dogs). Every connected player secretly votes for `A` or `B`.
2. **Reveal (`revealed` phase):** Once all players have voted, the TV reveals the vote counts and which option won the majority. Every player who voted with the majority earns `+1` point (ties award no majority or handle ties cleanly).
3. **Auto-Advance:** After a short reveal timer (`2500ms` via `ctx.timers`), advance to the next round. After `3` rounds, enter `finished` and announce the winner(s).

## TV vs Phone UI
- **TV (`public`):** Current round, dilemma prompt, vote progress (`X/Y voted` without revealing choices), then revealed counts and scoreboard.
- **Phone (`players[pid]`):** Buttons for option `A` and option `B` during `voting`, confirmation of own choice without leaking others' votes, and final standings in `finished`.

## Verification
- Write `src/games/majority/smoke.ts` covering secret voting, majority scoring, timer transition, and 3-round completion.
- Run `npm run typecheck`, `npm run bundle-games`, and `npx tsx src/games/majority/smoke.ts`.
