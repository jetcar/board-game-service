---
name: create-game
description: >-
  Step-by-step workflow for designing, implementing, and verifying a new multiplayer
  TV + phone board game in this repository. Use whenever creating a new game under
  src/games/ or redesigning a game's UX, rules, and smoke tests.
---

# Creating a New Game (TV + Phones)

Follow this order strictly. **Design the screens and phone controls before writing rules or game code.**

## 1. Screen & UX Design First (Before Writing Code)

Before touching TypeScript, define and agree on:

1. **TV Screen (`render(ctx).public`)**:
   - The TV uses `FittedScene` (scales the whole scene into 16:9 with **no scrolling**).
   - Keep the layout compact. For tile/grid games, show only the placed area + a 1-cell frontier (min `7×7`) and scale `cellSize` down as the board grows—never hardcode a huge fixed grid or clip off-screen.
   - Show shared state clearly: scores, active player indicator, turn/round/deck counter, and a concise live event line.
2. **Active Player Phone (`render(ctx).players[activeId]`)**:
   - Design the exact controls the player taps on a small phone screen:
     - Large/growing boards → `zoomView` with tappable cells (`stack` / `image` with `action` + `payload`).
     - Card hands/decks → `card-deck` or compact action buttons.
     - Prefer buttons over text `input` unless the game truly needs text/number entry.
   - **Staged turn UX (`draft`)**: avoid committing irreversible moves on a single accidental tap on a small cell. Use `select-*` → preview/adjust (e.g. `rotate`) → `confirm-turn` / `reset-turn`.
3. **Waiting Players' Phones (`render(ctx).players[otherId]`)**:
   - Never leave inactive players with an empty screen or active controls for another player's turn.
   - Show who is currently acting, the player's own score/private hand/resources, and the latest event.
4. **Public vs. Private Split (Anti-Spoiler)**:
   - Explicitly list what stays private in `render(ctx).players[pid]` (hand cards, secret roles, hidden objectives) and **never** put private data in `public`.
5. **Lobby & Final Screens**:
   - Lobby: title, player list, language selector (`ru`/`en`), game options (difficulty, expansions, bot slots if applicable), and `start` button (host-only or clearly gated).
   - Final screen: winner/team outcome, final standings, and key stats on both TV and phones.

## 2. Rules & State Architecture

1. **Separate pure rules from rendering**:
   - Put state types, deck/setup helpers, move legality, scoring, and turn resolution into `src/games/<id>/rules.ts` (and `tiles.ts` / `cards.ts` if needed).
   - Keep `src/games/<id>/index.ts` focused on `Game<State>` wiring (`setup`, `onJoin`, `onLeave`, `onAction`, `render`).
2. **Bilingual support (`tr`)**:
   - Include `language: "ru" | "en"` in `State` and a `tr(s, ru, en)` helper from day one.
3. **Edge cases to handle upfront**:
   - **`onLeave`**: if the active player disconnects mid-game, safely advance/reassign the turn so the game never soft-locks.
   - **No legal moves / empty deck**: always provide a safe fallback (discard/skip/end-game trigger) when a player has zero legal moves or the deck runs out.
   - **Lobby join/start**: enforce `minPlayers`..`maxPlayers` and guard `onAction` against out-of-phase or wrong-player actions.

## 3. Platform & SDK Constraints

- **SDK contract**: use only `src/sdk/types.ts` and `src/sdk/scene.ts` (see `docs/03-sdk-contract.md`). Do not modify `src/sdk/` without updating `docs/03-sdk-contract.md` and adding an ADR.
- **Determinism & sandboxing**:
  - Use `ctx.rng()` for all randomness and `ctx.setTimer()` / `ctx.clearTimer()` for timers.
  - **Never** use `Math.random()`, `fs`, network calls, or Node `setTimeout`/`setInterval` inside game code.
- **Imports**: ESM with `.js` extensions for local TypeScript imports (e.g. `import { ... } from "./rules.js";`).
- **Catalog metadata & bundle size**:
  - Set `title`, `description`, `icon`, `minPlayers`, `maxPlayers`.
  - Add `src/games/<id>/assets/icon.png` for the TV catalog.
  - Keep the compiled `android/app/src/main/assets/games/<id>/bundle.js` under **10 MiB** (compress/atlas large PNGs).

## 4. Scaffold & Implement

1. Scaffold the directory from template:
   ```bash
   npm run new-game -- <id> "<Title>"
   ```
2. Implement `rules.ts`, `index.ts`, and assets in `src/games/<id>/`.

## 5. Verification Checklist (Required Before Finishing)

1. Write a thorough `src/games/<id>/smoke.ts` that tests:
   - Rule invariants (setup, legal/illegal moves, scoring, privacy split between `public` and `players[pid]`).
   - Compiled bundle execution (`android/app/src/main/assets/games/<id>/bundle.js` via `runInThisContext`, size `<= 10 MiB`, metadata & assets present).
   - **Full simulated playthrough** from lobby to `finished` / `done` state using legal moves/buttons.
   - Staged phone UX actions (`select-*`, `reset-*`, `confirm-*`).
2. Run all checks:
   ```bash
   npm run typecheck
   npm run bundle-games
   npx tsx src/games/<id>/smoke.ts
   npm run smoke
   ```
