# Agent Prompt: Explain It! (`explain-it`)

## Metadata
- **Game ID:** `explain-it`
- **Title:** `Объясни! / Explain It!`
- **Players:** `4–12`
- **Prompt Author / Model:** Antigravity (Gemini 4 Hydrogen)
- **Per-Agent Build Log:**
  - `Antigravity / Gemini 4 Hydrogen` — initial prompt specification

---

## Goal
Build a two-team party word-guessing game (Alias-style) for 4–12 players in `src/games/explain-it/` following `docs/03-sdk-contract.md`, supporting both Russian (`words.ts`) and English (`words-en.ts`) word decks.

## Game Rules
1. **Lobby:** Players join and can switch between **Blue** and **Orange** teams and toggle language (`ru` / `en`). Minimum 4 players (both teams represented) to start.
2. **Turn (`playing` — 60s timer via `ctx.timers`):** One presenter explains words to their team without saying the word or its root.
   - Every 5th space on the 0–60 track (`5, 10, ..., 55`) is an **Open Turn** where *everyone* can guess.
   - When the timer hits `0`, the turn enters `last-word` (everyone may guess the final word).
3. **Review Phase (`review`):** After the turn, the presenter/players can fix any mis-tapped word results (`correct-result`) before confirming the score.
4. **Win Condition:** First team to reach `60` points wins.

## TV vs Phone UI
- **TV (`public`):** 0–60 score track, team scores, current presenter, countdown timer, and open-turn indicator. Never show the secret word on the TV.
- **Phone (`players[pid]`):** Presenter sees the secret word + **Correct (+1)** / **Skip** buttons (and **Review** controls after timer). Other players see who is presenting and whether it's an open turn.

## Verification
- Write `src/games/explain-it/smoke.ts` covering team assignment, timer countdown, word privacy, review edits, and 60-point win.
- Run `npm run typecheck`, `npm run bundle-games`, and `npx tsx src/games/explain-it/smoke.ts`.
