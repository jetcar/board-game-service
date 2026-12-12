import assert from "node:assert/strict";
import { GameRuntime } from "../../sdk/runtime.js";
import { input } from "../../sdk/scene.js";
import { game } from "./index.js";

const rt = new GameRuntime(game, { seed: 42 });
assert.deepEqual(input("guess", { inputType: "number", placeholder: "Ответ" }), {
  kind: "input",
  action: "guess",
  inputType: "number",
  placeholder: "Ответ",
});

const a = rt.addPlayer("Алиса");
const b = rt.addPlayer("Боб");

let s = rt.getState();
assert.equal(Object.keys(s.players).length, 2, "two players in state");
assert.ok(s.players[a].card, "A dealt a card on join");
assert.ok(s.players[b].card, "B dealt a card on join");
assert.equal(s.phase, "playing");

const snap = rt.snapshot();
assert.ok(snap.public, "public scene present");
assert.ok(snap.players?.[a], "private scene for A");
assert.ok(snap.players?.[b], "private scene for B");

// A reveals first; round must stay open.
rt.dispatch({ playerId: a, type: "reveal" });
s = rt.getState();
assert.equal(s.players[a].revealed, true);
assert.equal(s.phase, "playing");

// B reveals; round resolves and someone scores.
rt.dispatch({ playerId: b, type: "reveal" });
s = rt.getState();
assert.equal(s.phase, "revealed");
assert.ok(s.roundWinner === a || s.roundWinner === b, "a winner is set");
const winner = s.roundWinner as string;
assert.equal(s.players[winner].score, 1, "winner score incremented");

// Advance the clock past the 3s next-round timer.
rt.tick(3000);
s = rt.getState();
assert.equal(s.phase, "playing");
assert.equal(s.round, 1);
assert.equal(s.players[a].revealed, false);
assert.ok(s.players[a].card, "new card dealt for next round");

// Host can switch language to English and back to Russian.
rt.dispatch({ playerId: "host", type: "language", payload: "en" });
assert.equal(rt.getState().language, "en");
const enSnap = rt.snapshot();
assert.ok(JSON.stringify(enSnap.public).includes("High Card"), "public scene translated to English");
assert.equal((enSnap.players?.[a] as { key?: string } | undefined)?.key, "language:en", "player root key reflects language");
rt.dispatch({ playerId: a, type: "language", payload: "ru" });
assert.equal(rt.getState().language, "ru");

console.log("smoke: OK");
