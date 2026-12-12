import assert from "node:assert/strict";
import { GameRuntime } from "../../sdk/runtime.js";
import { game } from "./index.js";

const rt = new GameRuntime(game, { seed: 1234 });
const alice = rt.addPlayer("Алиса");
const bob = rt.addPlayer("Боб");
const state = rt.getState();

assert.equal(state.phase, "choose-card", "two players start the game");
assert.equal(state.crystals.length, 4, "four crystals are placed on the board");
assert.equal(state.players[alice].hand.length, 3, "each player starts with three cards");
assert.ok(JSON.stringify(rt.snapshot().public).includes("🌊"), "TV scene renders terrain");
assert.ok(JSON.stringify(rt.snapshot().public).includes("💎"), "TV scene renders crystals");
assert.ok(JSON.stringify(rt.snapshot().public).includes("A"), "TV scene renders board coordinates");
assert.ok(JSON.stringify(rt.snapshot().players?.[alice]).includes("Разведка"), "phone shows private cards");
assert.ok(!JSON.stringify(rt.snapshot().public).includes("Разведка"), "TV does not reveal private cards");

const scoutIndex = state.players[alice].hand.indexOf("scout");
assert.notEqual(scoutIndex, -1, "starting hand contains scout card");
rt.dispatch({ playerId: bob, type: "play-card", payload: "0" });
assert.equal(state.activeIndex, 0, "out-of-turn action is ignored");
rt.dispatch({ playerId: alice, type: "play-card", payload: String(scoutIndex) });
assert.equal(state.phase, "choose-move", "playing a card opens destination selection");
rt.dispatch({ playerId: alice, type: "move", payload: "2,0" });
assert.deepEqual({ x: state.players[alice].x, y: state.players[alice].y }, { x: 0, y: 0 }, "invalid destination is rejected");
rt.dispatch({ playerId: alice, type: "move", payload: "1,0" });
assert.deepEqual({ x: state.players[alice].x, y: state.players[alice].y }, { x: 1, y: 0 }, "valid destination moves the piece");
assert.equal(state.players[alice].hand.length, 3, "played card is replaced from the deck");
assert.equal(state.activeIndex, 1, "turn passes to the next player");

state.players[bob].x = 1;
state.players[bob].y = 1;
const shadowIndex = state.players[bob].hand.indexOf("shadow");
assert.notEqual(shadowIndex, -1);
rt.dispatch({ playerId: bob, type: "play-card", payload: String(shadowIndex) });
rt.dispatch({ playerId: bob, type: "move", payload: "2,1" });
assert.equal(state.players[bob].score, 1, "landing on a crystal collects it");
assert.ok(!state.crystals.includes("2,1"), "collected crystal disappears from the shared board");

state.players[bob].score = 2;
state.crystals.push("2,2");
state.activeIndex = 1;
state.phase = "choose-card";
const nextShadowIndex = state.players[bob].hand.indexOf("shadow");
rt.dispatch({ playerId: bob, type: "play-card", payload: String(nextShadowIndex) });
rt.dispatch({ playerId: bob, type: "move", payload: "2,2" });
assert.equal(state.phase, "finished", "third crystal ends the game immediately");
assert.ok(JSON.stringify(rt.snapshot().public).includes("Корона найдена"), "TV announces the winner");
rt.removePlayer(bob);
assert.equal(state.phase, "finished", "a player leaving cannot reopen a finished game");
assert.ok(JSON.stringify(rt.snapshot().public).includes("Боб"), "final scoreboard retains the winner's name");

const roster = new GameRuntime(game, { seed: 7 });
const first = roster.addPlayer("Первый");
const second = roster.addPlayer("Второй");
const third = roster.addPlayer("Третий");
roster.removePlayer(second);
const fourth = roster.addPlayer("Четвёртый");
const positions = roster.getState().order.map((id) => `${roster.getState().players[id].x},${roster.getState().players[id].y}`);
assert.equal(new Set(positions).size, positions.length, "a new player gets an unoccupied spawn after a player leaves");
assert.ok(roster.getState().players[first] && roster.getState().players[third] && roster.getState().players[fourth]);

const blockedMove = new GameRuntime(game, { seed: 9 });
const blockedPlayer = blockedMove.addPlayer("Синий");
const nextPlayer = blockedMove.addPlayer("Красный");
const blockedState = blockedMove.getState();
const chargeIndex = blockedState.players[blockedPlayer].hand.indexOf("charge");
const handBefore = blockedState.players[blockedPlayer].hand.length;
blockedMove.dispatch({ playerId: blockedPlayer, type: "play-card", payload: String(chargeIndex) });
assert.equal(blockedState.activeIndex, 1, "a card with no legal move is discarded and the turn advances");
assert.equal(blockedState.players[blockedPlayer].hand.length, handBefore, "the unplayable card is replaced");
assert.equal(blockedState.order[blockedState.activeIndex], nextPlayer);

const lastRound = new GameRuntime(game, { seed: 10 });
const lastAlice = lastRound.addPlayer("Алиса");
const lastBob = lastRound.addPlayer("Боб");
const lastState = lastRound.getState();
lastState.round = 6;
lastState.activeIndex = 1;
lastState.players[lastBob].x = 4;
lastState.players[lastBob].y = 4;
const lastShadow = lastState.players[lastBob].hand.indexOf("shadow");
lastRound.dispatch({ playerId: lastBob, type: "play-card", payload: String(lastShadow) });
lastRound.dispatch({ playerId: lastBob, type: "move", payload: "3,3" });
assert.equal(lastState.phase, "finished", "the game ends after the sixth full round");
assert.ok(lastState.players[lastAlice]);

const afterLimit = new GameRuntime(game, { seed: 11 });
afterLimit.addPlayer("Один");
const leavingAtLimit = afterLimit.addPlayer("Два");
afterLimit.getState().round = 6;
afterLimit.getState().activeIndex = 1;
afterLimit.removePlayer(leavingAtLimit);
afterLimit.addPlayer("Три");
assert.equal(afterLimit.getState().phase, "finished", "joining after the last round cannot restart the game");

{
  const langRt = new GameRuntime(game, { seed: 12 });
  assert.equal(langRt.getState().language, "ru", "default language is ru");
  langRt.dispatch({ playerId: "host", type: "language", payload: "en" });
  assert.equal(langRt.getState().language, "en", "TV host can switch language in waiting phase");
  const p1 = langRt.addPlayer("Alice");
  const waitingSnap = langRt.snapshot();
  assert.equal((waitingSnap.players?.[p1] as { key?: string } | undefined)?.key, "language:en", "phone root carries language key");
  assert.ok(JSON.stringify(waitingSnap.public).includes("Crown Shards"), "TV renders English title");
  assert.ok(JSON.stringify(waitingSnap.players?.[p1]).includes("English"), "waiting phone renders language toggle");
  langRt.dispatch({ playerId: p1, type: "language", payload: "ru" });
  assert.equal(langRt.getState().language, "ru", "player can switch back to ru in waiting phase");
  langRt.dispatch({ playerId: p1, type: "language", payload: "en" });
  const p2 = langRt.addPlayer("Bob");
  const enSnap = langRt.snapshot();
  assert.equal((enSnap.players?.[p1] as { key?: string } | undefined)?.key, "language:en");
  assert.ok(JSON.stringify(enSnap.players?.[p1]).includes("Choose a card to play"), "active phone renders English prompt");
  assert.ok(JSON.stringify(enSnap.players?.[p2]).includes("Alice's turn"), "waiting phone renders English turn text");
}

console.log("crown-shards.smoke: OK");
