import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import type { GameRuntime } from "../../sdk/runtime.js";
import type { SceneNode } from "../../sdk/types.js";
import type { State } from "./index.js";

const bundle = readFileSync(resolve("android/app/src/main/assets/games/midnight-express/bundle.js"), "utf8");
const sandbox = { console } as { console: typeof console; __createRuntime: (seed: number) => GameRuntime<State>; __gameAssets: Record<string, string> };
runInNewContext(bundle, sandbox);
function create(count = 2) {
  const runtime = sandbox.__createRuntime(217);
  const ids = Array.from({ length: count }, (_, i) => runtime.addPlayer(`Бандит ${i + 1}`));
  runtime.dispatch({ playerId: ids[0], type: "start" });
  if (runtime.getState().phase === "positioning") {
    const caboose = runtime.getState().bandits.length;
    ids.forEach((id, i) => runtime.dispatch({ playerId: id, type: "place", payload: { car: caboose - i % 2 } }));
  }
  return { runtime, ids, state: runtime.getState() };
}
function buttons(node: SceneNode): Extract<SceneNode, { kind: "button" }>[] {
  return node.kind === "button" ? [node] : "children" in node ? (node.children ?? []).flatMap(buttons) : [];
}
function trains(node: SceneNode): Extract<SceneNode, { kind: "train" }>[] {
  return node.kind === "train" ? [node] : "children" in node ? (node.children ?? []).flatMap(trains) : [];
}
function statuses(node: SceneNode): Extract<SceneNode, { kind: "bandit-status" }>[] {
  return node.kind === "bandit-status" ? [node] : "children" in node ? (node.children ?? []).flatMap(statuses) : [];
}
function plan(runtime: GameRuntime<State>, id: string, cards: [string, number][]) {
  const state = runtime.getState();
  const p = state.bandits.find(b => b.id === id)!;
  for (const [name, direction] of cards) {
    const card = p.hand.findIndex((value, index) => value === name && !p.plan.some(o => o.card === index));
    assert.ok(card >= 0, `hand has ${name}`);
    runtime.dispatch({ playerId: id, type: "program", payload: { round: state.round, card, direction } });
  }
  runtime.dispatch({ playerId: id, type: "confirm", payload: { round: state.round } });
}
function finishRound(runtime: GameRuntime<State>) {
  for (let i = 0; i < 14 && runtime.getState().phase === "resolving"; i++) runtime.tick(1600);
  assert.notEqual(runtime.getState().phase, "resolving", "round resolves within 12 actions plus transition");
}

assert.ok(sandbox.__gameAssets.actions.startsWith("data:image/png;base64,"), "original art embedded");
assert.ok(sandbox.__gameAssets.trainLocomotive.startsWith("data:image/webp;base64,"), "TV locomotive illustration embedded");
assert.ok(sandbox.__gameAssets.trainWagonOpen.startsWith("data:image/webp;base64,"), "open-sided TV wagon illustration embedded");
assert.ok(sandbox.__gameAssets.lootIcons.startsWith("data:image/webp;base64,"), "loot and ammunition artwork embedded");
{
  const { runtime, ids, state } = create();
  assert.equal(state.phase, "planning");
  const sharedBefore = JSON.stringify(runtime.snapshot().public);
  assert.equal(buttons(runtime.snapshot().public).length, 0, "TV never sends card controls");
  assert.ok(sharedBefore.includes('"kind":"train"'), "TV draws a side-view train");
  assert.ok(sharedBefore.includes('"kind":"strongbox"'), "the marshal protects the locomotive strongbox");
  const train = trains(runtime.snapshot().public)[0];
  assert.equal(train.cars.length, 3, "train has one car per bandit plus locomotive");
  assert.equal(train.cars[0].marshal, true);
  assert.ok(train.cars[0].loot.some(token => token.kind === "strongbox" && token.count === 1));
  assert.equal(train.cars[1].bandits.length + train.cars[2].bandits.length, 2);
  assert.equal(sharedBefore.includes('"value":'), false, "public board hides loot values");
  for (const token of state.floorLoot.flat()) {
    if (token.kind === "purse") assert.ok(token.value >= 250 && token.value <= 500);
    if (token.kind === "jewel") assert.ok(token.value >= 500 && token.value <= 1000);
    if (token.kind === "strongbox") assert.equal(token.value, 1000);
  }
  const own = runtime.snapshot().players![ids[0]]!;
  assert.equal(buttons(own).filter(b => b.action === "program").length >= 7, true);
  assert.equal(JSON.stringify(own).includes("План · 3 действия"), true);
  assert.equal(statuses(own)[0].ammo, 6, "phone shows ammo count");
  assert.equal(statuses(own)[0].purses, 1, "phone shows starting bag count");
  assert.equal(statuses(runtime.snapshot().public).length, 2, "TV shows each player's inventory");
  assert.equal(JSON.stringify(own).includes("Как ограбить экспресс"), false, "long rules stay off the action screen");
  assert.equal(sharedBefore.includes("План · 3 действия"), false);
  const otherBefore = JSON.stringify(runtime.snapshot().players![ids[1]]);
  const first = buttons(own).find(b => b.action === "program")!;
  runtime.dispatch({ playerId: ids[0], type: first.action, payload: first.payload });
  assert.equal(state.bandits[0].plan.length, 1);
  assert.equal(JSON.stringify(runtime.snapshot().players![ids[1]]), otherBefore, "opponent cannot see another plan");
  runtime.dispatch({ playerId: ids[0], type: first.action, payload: first.payload });
  assert.equal(state.bandits[0].plan.length, 1, "same hand card cannot be programmed twice");
  runtime.dispatch({ playerId: ids[0], type: "confirm", payload: { round: 1 } });
  assert.equal(state.bandits[0].ready, false, "incomplete plans cannot be confirmed");
  runtime.dispatch({ playerId: ids[0], type: "program", payload: { round: 1, card: 99, direction: 1 } });
  runtime.dispatch({ playerId: "intruder", type: "program", payload: { round: 1, card: 2, direction: 1 } });
  assert.equal(state.bandits[0].plan.length, 1, "malformed and unauthenticated actions ignored");
  runtime.dispatch({ playerId: ids[0], type: "undo", payload: { round: 1 } });
  assert.equal(state.bandits[0].plan.length, 0);
  plan(runtime, ids[0], [["loot", 1], ["move", -1], ["climb", 1]]);
  assert.equal(state.phase, "planning", "everyone programs simultaneously before reveal");
  plan(runtime, ids[1], [["loot", 1], ["move", -1], ["climb", 1]]);
  assert.equal(state.phase, "resolving");
  assert.equal(state.bandits[0].car, 2, "orders stay pending until reveal");
  runtime.tick(1600);
  assert.equal(state.bandits[0].loot.length, 2, "first loot card collects one token");
  const inventory = statuses(runtime.snapshot().public)[0];
  assert.equal(inventory.purses + inventory.jewels + inventory.strongboxes, 2, "TV inventory updates after collection");
  assert.match(state.event, /забирает/);
  finishRound(runtime);
  assert.equal(state.round, 2);
  assert.equal(state.bandits[0].car, 1);
  assert.equal(state.bandits[0].roof, true);
  assert.equal(state.marshal, 1, "marshal patrols between rounds");
  assert.equal(state.bandits[0].plan.length, 0);
  runtime.dispatch({ playerId: ids[0], type: first.action, payload: first.payload });
  assert.equal(state.bandits[0].plan.length, 0, "stale round payload ignored");
  for (let round = 2; round <= 5; round++) {
    for (const id of ids) plan(runtime, id, [["loot", 1], ["move", -1], ["climb", 1]]);
    finishRound(runtime);
  }
  assert.equal(state.phase, "finished");
  assert.equal(state.round, 5);
  assert.ok(state.winners.length > 0);
  const scores = state.bandits.map(p => p.loot.reduce((a, b) => a + b.value, 0) + p.hits * 150);
  assert.ok(state.winners.every(id => scores[ids.indexOf(id)] === Math.max(...scores)));
  assert.match(JSON.stringify(runtime.snapshot().public), /Победител/);
  runtime.dispatch({ playerId: ids[1], type: "start" });
  assert.equal(state.phase, "finished", "only host restarts");
  runtime.dispatch({ playerId: ids[0], type: "start" });
  assert.equal(state.phase, "positioning");
  runtime.dispatch({ playerId: ids[0], type: "place", payload: { car: 2 } });
  runtime.dispatch({ playerId: ids[1], type: "place", payload: { car: 1 } });
  assert.equal(state.round, 1);
  assert.equal(state.phase, "planning");
}
{
  const { runtime, ids, state } = create();
  state.bandits[1].car = 2;
  state.bandits[1].loot = [{ kind: "purse", value: 200 }, { kind: "jewel", value: 500 }];
  plan(runtime, ids[0], [["punch", -1], ["shoot", -1], ["move", -1]]);
  plan(runtime, ids[1], [["loot", 1], ["climb", 1], ["move", -1]]);
  runtime.tick(1600);
  assert.equal(state.bandits[0].loot.some(item => item.value === 500), true, "punch steals the best loot");
  assert.equal(state.bandits[1].car, 1, "punch pushes target");
  runtime.tick(1600); runtime.tick(1600);
  assert.equal(state.bandits[0].hits, 1, "adjacent target hit inside train");
  assert.equal(state.bandits[0].ammo, 5);
  assert.equal(state.floorLoot[1].some(item => item.value === 200), true, "shot drops target's cheapest loot");
}
{
  const { runtime, ids, state } = create();
  state.bandits[0].car = 2; state.bandits[1].car = 1;
  state.bandits[0].roof = true; state.bandits[1].roof = true;
  plan(runtime, ids[0], [["shoot", -1], ["move", -1], ["climb", 1]]);
  plan(runtime, ids[1], [["loot", 1], ["climb", 1], ["marshal", 1]]);
  runtime.tick(1600);
  assert.equal(state.bandits[0].hits, 1, "roof line of sight reaches distant wagon");
  runtime.tick(1600); runtime.tick(1600);
  assert.equal(state.bandits[0].car, 0, "roof movement advances up to two cars");
}
{
  const { runtime, ids, state } = create();
  state.bandits[0].car = 2; state.bandits[0].roof = true; state.bandits[1].car = 1;
  plan(runtime, ids[0], [["shoot", -1], ["marshal", 1], ["loot", 1]]);
  plan(runtime, ids[1], [["loot", 1], ["move", 1], ["climb", 1]]);
  runtime.tick(1600);
  assert.equal(state.bandits[0].hits, 0, "walls block long range shots inside");
  runtime.tick(1600); runtime.tick(1600);
  assert.equal(state.marshal, 1);
  assert.equal(state.bandits[1].roof, true, "marshal ejects occupants to roof");
  assert.equal(state.floorLoot[1].some(item => item.kind === "purse"), true, "marshal drops cheapest carried bag inside");
}
{
  const { runtime, ids, state } = create(4);
  assert.equal(trains(runtime.snapshot().public)[0].cars.length, 5, "four bandits get four wagons plus locomotive");
  for (const id of ids.slice(0, 3)) plan(runtime, id, [["loot", 1], ["climb", 1], ["move", -1]]);
  runtime.removePlayer(ids[3]);
  assert.equal(state.phase, "resolving", "disconnect cannot hold planning hostage");
  assert.equal(state.queue.length, 12, "three cards per player in four-player game");
  finishRound(runtime);
  assert.equal(state.bandits[3].ready, true, "disconnected player gets automatic plans");
  const spectator = runtime.addPlayer("Зритель");
  assert.equal(buttons(runtime.snapshot().players![spectator]!).length, 0, "midgame join is spectator");
  for (const id of ids.slice(0, 3)) runtime.removePlayer(id);
  for (let i = 0; i < 60 && runtime.getState().phase !== "finished"; i++) runtime.tick(1600);
  assert.equal(state.phase, "finished", "fully disconnected game still completes");
}
{
  const { state } = create(1);
  assert.equal(state.phase, "lobby", "cannot start alone");
}
{
  const { runtime, ids, state } = create(1);
  runtime.dispatch({ playerId: ids[0], type: "start-bot" });
  assert.equal(state.phase, "positioning", "game opens with a placement step");
  assert.equal(state.bandits[0].placed, false);
  assert.equal(state.bandits[1].placed, true, "bot takes a starting car automatically");
  runtime.dispatch({ playerId: ids[0], type: "place", payload: { car: 1 } });
  assert.equal(state.phase, "planning", "one player can start a bot game");
  assert.equal(state.bandits.length, 2);
  assert.equal(state.bandits[0].car, 1, "player starts in the selected tail car");
  const bot = state.bandits.find(player => player.isBot)!;
  assert.equal(bot.ready, true, "bot plans automatically each round");
  assert.equal(bot.plan.length, 3);
  plan(runtime, ids[0], [["loot", 1], ["move", -1], ["climb", 1]]);
  assert.equal(state.phase, "resolving", "bot and human plans resolve together");
  finishRound(runtime);
  assert.equal(state.round, 2);
  assert.equal(bot.plan.length, 3, "bot receives a new plan next round");
  assert.equal(bot.ready, true);
}
{
  const runtime = sandbox.__createRuntime(991);
  const ids = [runtime.addPlayer("Игрок 1"), runtime.addPlayer("Игрок 2")];
  runtime.dispatch({ playerId: ids[0], type: "start" });
  const state = runtime.getState();
  assert.equal(state.phase, "positioning");
  const positionChoices = buttons(runtime.snapshot().players![ids[0]]!).filter(b => b.action === "place");
  assert.deepEqual(Array.from(positionChoices, b => (b.payload as { car: number }).car), [2, 1]);
  runtime.dispatch({ playerId: ids[0], type: "place", payload: { car: 2 } });
  assert.equal(state.phase, "positioning", "round waits for every starting position");
  runtime.dispatch({ playerId: ids[1], type: "place", payload: { car: 99 } });
  assert.equal(state.phase, "positioning", "invalid starting positions are ignored");
  runtime.dispatch({ playerId: ids[1], type: "place", payload: { car: 0 } });
  assert.equal(state.phase, "positioning", "the locomotive is not a legal starting space");
  runtime.dispatch({ playerId: ids[1], type: "place", payload: { car: 1 } });
  assert.equal(state.phase, "planning");
  assert.equal(state.bandits[0].car, 2);
  assert.equal(state.bandits[1].car, 1);
}
{
  const runtime = sandbox.__createRuntime(1002);
  assert.equal(runtime.getState().language, "ru");
  runtime.dispatch({ playerId: "host", type: "language", payload: "en" });
  assert.equal(runtime.getState().language, "en", "TV host can set initial language in lobby");
  const p1 = runtime.addPlayer("Alice");
  const p2 = runtime.addPlayer("Bob");
  const lobbySnap = runtime.snapshot();
  assert.equal((lobbySnap.players?.[p1] as { key?: string } | undefined)?.key, "language:en", "phone root carries language key");
  assert.ok(JSON.stringify(lobbySnap.public).includes("MIDNIGHT EXPRESS"), "TV renders English lobby title");
  assert.ok(JSON.stringify(lobbySnap.players?.[p1]).includes("Start with players"), "host phone renders English lobby");
  runtime.dispatch({ playerId: p1, type: "language", payload: "ru" });
  assert.equal(runtime.getState().language, "ru", "host player can switch back to ru in lobby");
  runtime.dispatch({ playerId: p1, type: "language", payload: "en" });
  assert.equal(runtime.getState().language, "en");
  runtime.dispatch({ playerId: p1, type: "start" });
  assert.ok(JSON.stringify(runtime.snapshot().players?.[p2]).includes("Start in the rear car"), "positioning phone renders English");
}
console.log("midnight-express smoke: ok (5 rounds, privacy, movement, combat, marshal, scoring, disconnects)");
