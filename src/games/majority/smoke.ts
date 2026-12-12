import assert from "node:assert/strict";
import { GameRuntime } from "../../sdk/runtime.js";
import { game } from "./index.js";

const rt = new GameRuntime(game, { seed: 42 });

const p1 = rt.addPlayer("Алиса");
const p2 = rt.addPlayer("Боб");
const p3 = rt.addPlayer("Вера");

let s = rt.getState();
assert.equal(s.round, 0, "starts on round 0");
assert.equal(s.phase, "voting", "starts in voting phase");

const snap = rt.snapshot();
assert.ok(snap.public, "public scene present");
assert.ok(snap.players?.[p1], "private scene for p1");
assert.ok(
  JSON.stringify(snap.public).includes(s.questions[0].prompt),
  "public scene shows the question",
);

// p1 → A, p2 → A, p3 → B. Majority is A.
rt.dispatch({ playerId: p1, type: "vote", payload: "A" });
rt.dispatch({ playerId: p2, type: "vote", payload: "A" });
rt.dispatch({ playerId: p3, type: "vote", payload: "B" });

s = rt.getState();
assert.equal(s.phase, "revealed", "phase becomes revealed once everyone voted");
assert.equal(s.majority, "A", "majority is A");
assert.equal(s.scores[p1], 1, "p1 (A) scores 1");
assert.equal(s.scores[p2], 1, "p2 (A) scores 1");
assert.equal(s.scores[p3], 0, "p3 (B) scores 0");

// Advance past the reveal timer → next round.
rt.tick(2500);
s = rt.getState();
assert.equal(s.round, 1, "round incremented");
assert.equal(s.phase, "voting", "phase returned to voting");

// Host can switch language to English and back to Russian.
rt.dispatch({ playerId: "host", type: "language", payload: "en" });
assert.equal(rt.getState().language, "en");
const enSnap = rt.snapshot();
assert.ok(JSON.stringify(enSnap.public).includes("Guess the Majority"), "public scene translated to English");
assert.ok(JSON.stringify(enSnap.public).includes("Tea or coffee?"), "questions translated to English");
assert.equal((enSnap.players?.[p1] as { key?: string } | undefined)?.key, "language:en", "player root key reflects language");
rt.dispatch({ playerId: p1, type: "language", payload: "ru" });
assert.equal(rt.getState().language, "ru");

console.log("majority.smoke: OK");
