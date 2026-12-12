import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInThisContext } from "node:vm";
import { buildDeck } from "./tiles.js";
import {
  START_ORIGIN,
  applyPlacement,
  createInitialState,
  finishClaimPhase,
  key,
  legalClaimsForDraft,
  legalOptions,
  resolveScoreChoice,
  totalGhostsOnBoard,
} from "./rules.js";

// 1. Deck counts: 50/60 for 1x, 120 for 2x, 180 for 3x
assert.equal(buildDeck(false, 1).length, 50, "Level 1 1x deck has 50 tiles");
assert.equal(buildDeck(true, 1).length, 60, "Level 2+ 1x deck has 60 tiles");
assert.equal(buildDeck(true, 2).length, 120, "Level 2+ 2x deck has 120 tiles");
assert.equal(buildDeck(true, 3).length, 180, "Level 2+ 3x deck has 180 tiles");

// 2. Starting tile & initial ghosts (3 ghosts on S3, 15 remaining in supply for default 2x 18-ghost pool)
const s0 = createInitialState();
const ox = START_ORIGIN, oy = START_ORIGIN;
assert.equal(Object.keys(s0.board).length, 4, "2x2 starting tile occupies 4 cells");
assert.equal(s0.board[key(ox, oy + 1)].ghosts, 3, "S3 starts with 3 ghosts");
assert.equal(s0.ghostSupply, s0.maxGhosts - 3, "3 ghosts placed on S3");

// 3. Mist expansion adds (ghosts - 1), and closing a mist bank returns ALL ghosts in that bank to supply!
s0.phase = "place";
s0.current = "T13";
assert.equal(applyPlacement(s0, ox - 1, oy + 1, 3), true, "T13 legally placed west of S3");
assert.equal(s0.board[key(ox - 1, oy + 1)].ghosts, 0, "expanding mist with 1-ghost tile spawns 0 ghosts");

s0.phase = "place";
s0.current = "T01";
assert.equal(applyPlacement(s0, ox, oy + 2, 0), true, "T01 placed south of S3 seals the mist bank");
assert.equal(totalGhostsOnBoard(s0), 0, "closing the mist bank clears all 3 ghosts back to supply!");
assert.equal(s0.ghostSupply, s0.maxGhosts, "all 3 ghosts returned to supply");

// 4. Cooperative score choice: completing a road while ghosts exist lets player choose points OR banish 3 ghosts
s0.board[key(ox, oy + 1)].ghosts = 4;
s0.ghostSupply = s0.maxGhosts - 4;
s0.order = ["p1", "p2"];
s0.names = { p1: "Алиса", p2: "Боб" };
s0.phase = "place";
s0.current = "T12";
assert.equal(applyPlacement(s0, ox + 2, oy, 1), true, "T12 closes S2's East road");
s0.board[key(ox + 2, oy)].meeples.push({ player: "p1", feature: "road", segment: 1 });
finishClaimPhase(s0, "p1");
assert.equal(s0.phase, "score-choice", "completing a feature while ghosts are on board prompts score-choice");
assert.equal(resolveScoreChoice(s0, "banish"), true, "banish choice resolves cleanly");
assert.equal(totalGhostsOnBoard(s0), 1, "banished 3 ghosts from the 4 on board");
assert.equal(s0.ghostSupply, s0.maxGhosts - 1, "3 banished ghosts returned to supply");

// 5. Verify bundled Android asset loads & passes full 4-player cooperative runtime simulation (Level 2)
const bundlePath = resolve("android/app/src/main/assets/games/mists-of-citadel/bundle.js");
const bundleCode = readFileSync(bundlePath, "utf8");
assert.ok(Buffer.byteLength(bundleCode, "utf8") <= 10 * 1024 * 1024, "bundle stays under 10 MiB");
const g = globalThis as any;
delete g.__gameMeta;
delete g.__gameAssets;
delete g.__createRuntime;
runInThisContext(bundleCode);
assert.equal(g.__gameMeta.id, "mists-of-citadel");
assert.equal(g.__gameMeta.minPlayers, 1);
assert.equal(g.__gameMeta.maxPlayers, 5);
assert.ok(g.__gameAssets.tiles.startsWith("data:image/"), "tiles atlas bundled");
assert.ok(g.__gameAssets.tokens.startsWith("data:image/png;base64,"), "tokens atlas bundled");

const rt = g.__createRuntime(42);
const ids = [rt.addPlayer("Бот-1"), rt.addPlayer("Бот-2"), rt.addPlayer("Бот-3"), rt.addPlayer("Бот-4")];
assert.equal(rt.snapshot().lobby, true, "starts in lobby");
rt.dispatch({ playerId: ids[0], type: "level", payload: "2" });
rt.dispatch({ playerId: ids[0], type: "start" });
assert.equal(rt.snapshot().lobby, false, "leaves lobby after start");

let steps = 0;
while (rt.getState().phase !== "finished" && steps < 900) {
  steps++;
  const st = rt.getState();
  const active = st.order[st.turn % st.order.length];
  if (st.phase === "place") {
    const opts = legalOptions(st);
    assert.ok(opts.length > 0, "active tile must have legal options");
    const best = opts[0];
    rt.dispatch({ playerId: active, type: "place", payload: `${best.x},${best.y},${best.rot}` });
  } else if (st.phase === "claim") {
    const view = rt.snapshot().players?.[active];
    const buttons: { action: string; payload?: unknown }[] = [];
    const walk = (n: any) => {
      if (!n || typeof n !== "object") return;
      if (n.kind === "button" && !n.disabled) buttons.push(n);
      if (Array.isArray(n.children)) for (const c of n.children) walk(c);
    };
    walk(view);
    const claimBtn = buttons.find((b) => b.action === "claim");
    const chosen = claimBtn ?? buttons.find((b) => b.action === "skip")!;
    rt.dispatch({ playerId: active, type: chosen.action, payload: chosen.payload });
  } else if (st.phase === "score-choice") {
    const lowGhosts = st.ghostSupply <= 7;
    rt.dispatch({ playerId: active, type: lowGhosts ? "banish-ghosts" : "score-points" });
  }
}
const finalState = rt.getState();
assert.equal(finalState.phase, "finished", "4-bot 120-tile game reaches finished state cleanly");
assert.ok(finalState.outcome === "win" || finalState.outcome === "loss", "game has valid win/loss outcome");
assert.ok(finalState.turnsPlayed >= 80, `expected long full-deck game, played ${finalState.turnsPlayed} turns`);

// Verify staged phone turn UX: zoom-view map, select-cell, rotate, to-claim, select-claim, reset-turn, confirm-turn
{
  const uxRt = g.__createRuntime(42);
  const u1 = uxRt.addPlayer("У1");
  uxRt.addPlayer("У2");
  uxRt.dispatch({ playerId: u1, type: "start" });
  const st0 = uxRt.getState();
  const activeId = st0.order[st0.turn % st0.order.length];
  const opts0 = legalOptions(st0);
  assert.ok(opts0.length > 0, "has legal options on turn 1");
  const scene0 = uxRt.snapshot().players?.[activeId];
  assert.ok(JSON.stringify(scene0).includes('"kind":"zoom-view"'), "active phone scene renders zoom-view map");

  const firstOpt = opts0[0];
  uxRt.dispatch({ playerId: activeId, type: "select-cell", payload: `${firstOpt.x},${firstOpt.y}` });
  assert.equal(uxRt.getState().draft?.x, firstOpt.x, "select-cell sets draft x");
  uxRt.dispatch({ playerId: activeId, type: "rotate" });
  uxRt.dispatch({ playerId: activeId, type: "to-claim" });
  assert.equal(uxRt.getState().draft?.step, "claim", "to-claim moves draft to claim step");
  uxRt.dispatch({ playerId: activeId, type: "reset-turn" });
  assert.equal(uxRt.getState().draft, null, "reset-turn returns to start of turn");

  uxRt.dispatch({ playerId: activeId, type: "select-cell", payload: `${firstOpt.x},${firstOpt.y}` });
  uxRt.dispatch({ playerId: activeId, type: "to-claim" });
  const claims = legalClaimsForDraft(uxRt.getState(), firstOpt.x, firstOpt.y, uxRt.getState().current!, uxRt.getState().draft!.rot);
  if (claims.length > 0) {
    uxRt.dispatch({ playerId: activeId, type: "select-claim", payload: `${claims[0].feature}:${claims[0].segment}` });
  } else {
    uxRt.dispatch({ playerId: activeId, type: "select-claim", payload: "skip" });
  }
  const turnsBefore = uxRt.getState().turnsPlayed;
  uxRt.dispatch({ playerId: activeId, type: "confirm-turn" });
  assert.equal(uxRt.getState().draft, null, "confirm-turn clears draft");
  assert.ok(uxRt.getState().turnsPlayed === turnsBefore + 1 || uxRt.getState().phase === "score-choice", "confirm-turn commits placement and advances turn or opens score-choice");
}

// 6. Verify board grows unboundedly past old 0..18 limits (negative and >=19 coordinates)
{
  const growRt = g.__createRuntime(7);
  const p1 = growRt.addPlayer("Игрок");
  growRt.dispatch({ playerId: p1, type: "start" });
  const gst = growRt.getState();
  // Extend westward with field-only tiles (T01) from (ox - 1, oy) down to x = -1
  for (let x = ox - 1; x >= -1; x--) {
    gst.board[key(x, oy)] = { kind: "T01", rot: 0, meeples: [], ghosts: 0 };
  }
  gst.phase = "place";
  gst.current = "T01";
  const opts = legalOptions(gst);
  assert.ok(opts.some((o) => o.x === -2 && o.y === oy), "legalOptions includes negative x = -2 beyond old 0..18 grid");

  growRt.dispatch({ playerId: p1, type: "select-cell", payload: `-2,${oy}` });
  assert.equal(growRt.getState().draft?.x, -2, "select-cell accepts negative coordinates");
  growRt.dispatch({ playerId: p1, type: "place", payload: `-2,${oy},0` });
  assert.ok(growRt.getState().board[key(-2, oy)], "place commits tile at negative x = -2");

  // Extend eastward past x = 18
  for (let x = ox + 2; x <= 19; x++) {
    growRt.getState().board[key(x, oy)] = { kind: "T01", rot: 0, meeples: [], ghosts: 0 };
  }
  growRt.getState().phase = "place";
  growRt.getState().current = "T01";
  const eastOpts = legalOptions(growRt.getState());
  assert.ok(eastOpts.some((o) => o.x === 20 && o.y === oy), "legalOptions includes x = 20 beyond old 0..18 grid");

  // Check TV scene renders expanded width (from -3 to 20 => 24 columns)
  const tvScene = growRt.snapshot().public;
  const firstRowCount = (function findBoardRows(n: any): number {
    if (!n || typeof n !== "object") return 0;
    if (n.kind === "column" && Array.isArray(n.children) && n.children.length >= 7 && n.children.every((c: any) => c.kind === "row" && c.children?.length >= 20)) {
      return n.children[0].children.length;
    }
    if (Array.isArray(n.children)) {
      for (const c of n.children) {
        const res = findBoardRows(c);
        if (res > 0) return res;
      }
    }
    return 0;
  })(tvScene);
  assert.equal(firstRowCount, 24, "TV board expands to 24 columns (-3..20 including 1-cell empty ring)");
}

// 7. Language switch in lobby (host and phone)
{
  const langRt = g.__createRuntime(11);
  const p1 = langRt.addPlayer("Alice");
  assert.equal(langRt.getState().language, "ru", "defaults to ru");
  langRt.dispatch({ playerId: "host", type: "language", payload: "en" });
  assert.equal(langRt.getState().language, "en", "host can switch language to en");
  const enSnap = langRt.snapshot();
  assert.equal(enSnap.players?.[p1]?.key, "language:en", "phone root node has language:en key");
  assert.ok(JSON.stringify(enSnap.public).includes("Mists of the Citadel"), "TV lobby translates to English");
  assert.ok(JSON.stringify(enSnap.players?.[p1]).includes("Start game"), "phone lobby translates to English");
  langRt.dispatch({ playerId: p1, type: "language", payload: "ru" });
  assert.equal(langRt.getState().language, "ru", "player can switch back to ru");
  assert.equal(langRt.snapshot().players?.[p1]?.key, "language:ru", "phone root node updates key to language:ru");
}

console.log(
  `mists-of-citadel.smoke: OK (${finalState.outcome}, score=${finalState.teamScore}/${finalState.targetScore}, turns=${finalState.turnsPlayed}, mistsClosed=${finalState.mistsClosed}, ghostsCleared=${finalState.ghostsCleared})`,
);
