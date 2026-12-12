import assert from "node:assert/strict";
import { GameRuntime } from "../../sdk/runtime.js";
import { game } from "./index.js";

{
  const langRt = new GameRuntime(game, { seed: 7 });
  const langIds = Array.from({ length: 4 }, (_, i) => langRt.addPlayer(`Player ${i}`));
  langRt.dispatch({ playerId: "host", type: "language", payload: "en" });
  assert.equal(langRt.getState().language, "en");
  const lobbyEnSnap = langRt.snapshot();
  assert.ok(JSON.stringify(lobbyEnSnap.public).includes("Explain It!"), "lobby public scene translated to English");
  assert.equal((lobbyEnSnap.players?.[langIds[0]] as { key?: string } | undefined)?.key, "language:en", "player root key reflects language");
  langRt.dispatch({ playerId: langIds[0], type: "language", payload: "ru" });
  assert.equal(langRt.getState().language, "ru");
  console.log("explain-it: language switching OK");
}

for (const count of [4, 5, 12]) {
  const rt = new GameRuntime(game, { seed: 42 });
  const ids = Array.from({ length: count }, (_, i) => rt.addPlayer(`Игрок ${i + 1}`));
  const s = rt.getState();
  rt.dispatch({ playerId: ids[1], type: "start" });
  assert.equal(s.phase, "lobby");
  rt.dispatch({ playerId: ids[0], type: "start" });
  for (let turn = 0; turn < 8; turn++) {
    const pid = s.order[s.presenterIndex];
    assert.equal(s.teams[pid], turn % 2, "teams alternate with odd player counts too");
    if ((s.phase as string) === "between") rt.dispatch({ playerId: pid, type: "next" });
    const word = s.wordDeck[s.wordIndex % s.wordDeck.length];
    const snap = rt.snapshot();
    assert.ok(JSON.stringify(snap.players![pid]).includes(`"text":"${word}"`));
    assert.ok(!JSON.stringify(snap.public).includes(`"text":"${word}"`));
    for (const other of ids.filter(id => id !== pid)) {
      assert.ok(!JSON.stringify(snap.players![other]).includes(`"text":"${word}"`));
    }
    const token = s.wordIndex;
    const score = s.scores[s.teams[pid]];
    const correct = () => ({ playerId: pid, type: s.openTurn ? "award" : "correct", payload: s.openTurn ? { word: s.wordIndex, team: s.teams[pid], phase: s.phase } : s.wordIndex });
    rt.dispatch({ playerId: ids.find(id => id !== pid)!, type: "correct", payload: token });
    assert.equal(s.scores[s.teams[pid]], score);
    const action = correct();
    rt.dispatch(action);
    rt.dispatch(action);
    assert.equal(s.scores[s.teams[pid]], score + 1, "duplicate taps cannot score twice");
    for (let i = 1; i < (turn % 2 ? 4 : 5); i++) {
      rt.dispatch(correct());
    }
    rt.tick(59_500);
    assert.equal(s.phase, "playing");
    assert.equal(s.remaining, 1);
    rt.tick(500);
    assert.equal(s.phase, "last-word");
    rt.dispatch({ playerId: pid, type: "unanswered", payload: s.wordIndex });
    assert.equal(s.phase, "review");
    rt.dispatch({ playerId: pid, type: "confirm-results", payload: s.wordIndex });
    assert.equal(s.phase, turn === 7 ? "finished" : "between");
  }
  assert.deepEqual(s.scores, [20, 16]);
  assert.deepEqual(s.teamTurns, [4, 4]);
  rt.dispatch({ playerId: ids[0], type: "restart" });
  assert.equal(s.phase, "playing");
  rt.removePlayer(ids[0]);
  assert.equal(s.phase, "lobby", "departure permits regrouping instead of a stuck turn");
}
console.log("explain-it: complete games with 4, 5 and 12 players, timing, privacy and duplicate actions OK");

const rt = new GameRuntime(game, { seed: 17 });
const ids = Array.from({ length: 4 }, (_, i) => rt.addPlayer(`Player ${i}`));
const s = rt.getState();
rt.dispatch({ playerId: ids[0], type: "start" });
const last = s.wordIndex;
rt.tick(60_000);
assert.equal(s.wordIndex, last, "timeout keeps the current word");
rt.tick(120_000);
assert.equal(s.phase, "last-word", "waits for the presenter to judge");
const award = { playerId: ids[0], type: "award", payload: { word: last, team: 1, phase: "last-word" } };
rt.dispatch({ ...award, playerId: ids[1] });
assert.deepEqual(s.scores, [0, 0]);
rt.dispatch(award);
rt.dispatch(award);
assert.deepEqual(s.scores, [0, 1], "opposing team scores the last word exactly once");
assert.equal(s.phase, "review");
rt.dispatch({ playerId: ids[0], type: "confirm-results", payload: s.wordIndex });
assert.equal(s.phase, "between");
s.scores[1] = 5;
rt.dispatch({ playerId: ids[1], type: "next" });
assert.equal(s.openTurn, true, "starting on a special cell opens the whole turn");
const token = s.wordIndex;
rt.dispatch({ playerId: ids[1], type: "award", payload: { word: token, team: 0, phase: "playing" } });
assert.deepEqual(s.scores, [1, 5]);
assert.equal(s.openTurn, true);
const current = s.wordDeck[s.wordIndex % s.wordDeck.length];
rt.tick(60_000);
const snap = rt.snapshot();
for (const scene of [snap.public, ...ids.filter(id => id !== ids[1]).map(id => snap.players![id])]) {
  assert.ok(!JSON.stringify(scene).includes(`"text":"${current}"`));
}
console.log("explain-it: last-word contest, opposing-team awards, special cells and hidden words OK");
