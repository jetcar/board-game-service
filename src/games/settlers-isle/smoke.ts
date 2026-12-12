import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInThisContext } from "node:vm";
import { resolve } from "node:path";
import type { GameRuntime } from "../../sdk/runtime.js";
import type { SceneNode } from "../../sdk/types.js";
import { RESOURCES, discardOverSeven, emptyStock, legalTargets, longestRoad, moveRobber, points, produce } from "./rules.js";
import type { State } from "./rules.js";

runInThisContext(readFileSync(resolve("android/app/src/main/assets/games/settlers-isle/bundle.js"), "utf8"));
const globals = globalThis as typeof globalThis & { __createRuntime: (seed: number) => GameRuntime<State>; __gameAssets: Record<string, string> };
const make = (count = 3, seed = 1) => {
  const runtime = globals.__createRuntime(seed), ids = Array.from({ length: count }, (_, i) => runtime.addPlayer(`Игрок ${i + 1}`));
  runtime.dispatch({ playerId: ids[0], type: "start" });
  return { runtime, ids, s: runtime.getState() };
};
const dispatch = (runtime: GameRuntime<State>, pid: string, type: string, payload?: unknown) => runtime.dispatch({ playerId: pid, type, payload });
const wealthy = (s: State, pid: string) => { for (const r of RESOURCES) s.stock[pid][r] = 100; };
function descendants(node: SceneNode): SceneNode[] {
  const kids = "children" in node ? node.children ?? [] : "child" in node ? [node.child] : [];
  return [node, ...kids.flatMap(descendants)];
}

for (const count of [3, 4]) {
  const { s, ids } = make(count);
  assert.equal(s.board.hexes.length, 19);
  assert.equal(Object.keys(s.board.vertices).length, 54);
  assert.equal(Object.keys(s.board.edges).length, 72);
  assert.equal(s.phase, "roll");
  assert.equal(Object.keys(s.buildings).length, count * 2);
  assert.equal(Object.keys(s.roads).length, count * 2);
  for (const id of ids) assert.equal(points(s, id), 2);
  for (const v of Object.keys(s.buildings)) assert.ok(s.board.vertices[v].neighbors.every(n => !s.buildings[n]), "starting settlements obey distance rule");
}

const lobby = make(2);
assert.equal(lobby.s.phase, "lobby", "cannot start with two players");
const third = lobby.runtime.addPlayer("Третий");
dispatch(lobby.runtime, third, "start");
assert.equal(lobby.s.phase, "lobby", "only first player starts");

// The deterministic first two dice with seed 1 are 1 and 1.
const production = make();
const producer = production.s.board.hexes.find(h => h.number === 2)!;
assert.notEqual(producer.terrain, "desert");
production.s.buildings = {
  [producer.vertices[0]]: { owner: production.ids[0], level: 1 },
  [producer.vertices[2]]: { owner: production.ids[1], level: 2 },
};
for (const pid of production.ids) production.s.stock[pid] = emptyStock();
dispatch(production.runtime, production.ids[0], "roll");
assert.deepEqual(production.s.dice, [1, 1]);
const resource = producer.terrain as typeof RESOURCES[number];
assert.equal(production.s.stock[production.ids[0]][resource], 1, "settlement produces one resource");
assert.equal(production.s.stock[production.ids[1]][resource], 2, "city produces two resources even off turn");
assert.equal(Object.values(production.s.stock[production.ids[2]]).reduce((a, b) => a + b, 0), 0, "no building means no production");
const prodSnap = production.runtime.snapshot();
assert.ok(JSON.stringify(prodSnap.players?.[production.ids[0]]).includes("Добыча за бросок: +"), "active phone shows gained resources");
assert.ok(JSON.stringify(prodSnap.players?.[production.ids[1]]).includes("Добыча за бросок: +"), "other phone shows its gained resources");
assert.ok(JSON.stringify(prodSnap.players?.[production.ids[2]]).includes("Добыча за бросок: нет"), "player with no gain sees none");
assert.ok(JSON.stringify(prodSnap.public).includes("Добыча: +"), "TV shows roll gains for players");
assert.ok(JSON.stringify(prodSnap.public).includes("Макс. дорога:"), "TV shows max continuous road length");
assert.ok(!JSON.stringify(prodSnap.public).includes("Дороги:"), "TV does not list raw road coordinates");
assert.equal(longestRoad(production.s, production.ids[0]), 1, "starting separated roads have max length 1");
const afterRoll = JSON.stringify(production.s.stock);
dispatch(production.runtime, production.ids[0], "roll");
assert.equal(JSON.stringify(production.s.stock), afterRoll, "cannot roll twice in a turn");

const { runtime, s, ids } = make(), [one, two] = ids;
const before = JSON.stringify(s);
dispatch(runtime, two, "roll");
dispatch(runtime, one, "end");
assert.equal(JSON.stringify(s), before, "out-of-turn roll and ending before roll are rejected");
dispatch(runtime, one, "roll");
const road = legalTargets(s, one, "road")[0];
assert.ok(road);
s.stock[one] = emptyStock();
dispatch(runtime, one, "build", { kind: "road", id: road });
assert.ok(!s.roads[road], "unaffordable road rejected");
wealthy(s, one);
const disconnected = Object.values(s.board.edges).find(e => !s.roads[e.id] && e.ends.every(v => !s.buildings[v] && s.board.vertices[v].edges.every(id => s.roads[id] !== one)))!;
const resourcesBeforeInvalid = JSON.stringify(s.stock[one]);
dispatch(runtime, one, "build", { kind: "road", id: disconnected.id });
dispatch(runtime, one, "build", { kind: "road", id: "E99999" });
dispatch(runtime, one, "build", { kind: "road", id: "__proto__" });
dispatch(runtime, one, "build", { kind: "road", id: "constructor" });
assert.ok(!s.roads[disconnected.id], "disconnected road rejected");
assert.equal(JSON.stringify(s.stock[one]), resourcesBeforeInvalid, "invalid builds do not charge resources");
const roadCount = Object.keys(s.roads).length;
dispatch(runtime, one, "build", { kind: "road", id: road });
assert.equal(s.roads[road], one);
assert.equal(Object.keys(s.roads).length, roadCount + 1);
assert.equal(s.stock[one].wood, 99);
assert.equal(s.stock[one].brick, 99);
assert.equal(points(s, one), 2, "road grants no victory point");

const own = Object.keys(s.buildings).find(v => s.buildings[v].owner === one)!;
const adjacent = s.board.vertices[own].neighbors.find(v => !s.buildings[v])!;
dispatch(runtime, one, "build", { kind: "settlement", id: adjacent });
assert.ok(!s.buildings[adjacent], "settlement adjacent to any settlement is rejected");
const enemy = Object.keys(s.buildings).find(v => s.buildings[v].owner === two)!;
dispatch(runtime, one, "build", { kind: "city", id: enemy });
assert.equal(s.buildings[enemy].level, 1, "cannot upgrade another player's settlement");
const ore = s.stock[one].ore, grain = s.stock[one].grain;
dispatch(runtime, one, "build", { kind: "city", id: own });
assert.equal(s.buildings[own].level, 2);
assert.equal(points(s, one), 3);
assert.equal(s.stock[one].ore, ore - 3);
assert.equal(s.stock[one].grain, grain - 2);
const cityStock = JSON.stringify(s.stock[one]);
dispatch(runtime, one, "build", { kind: "city", id: own });
assert.equal(JSON.stringify(s.stock[one]), cityStock, "city cannot be upgraded again");

let settlement: string | undefined;
for (let attempt = 0; attempt < 72; attempt++) {
  settlement = legalTargets(s, one, "settlement")[0];
  if (settlement) break;
  const nextRoad = legalTargets(s, one, "road")[0];
  assert.ok(nextRoad, "starting network can expand to another settlement");
  dispatch(runtime, one, "build", { kind: "road", id: nextRoad });
}
assert.ok(settlement);
const pointsBefore = points(s, one);
dispatch(runtime, one, "build", { kind: "settlement", id: settlement });
assert.equal(s.buildings[settlement].owner, one);
assert.equal(points(s, one), pointsBefore + 1);

s.stock[one].wood = 4;
const oreBeforeTrade = s.stock[one].ore;
dispatch(runtime, one, "trade-from", "wood");
dispatch(runtime, one, "trade", "ore");
assert.equal(s.stock[one].wood, 0);
assert.equal(s.stock[one].ore, oreBeforeTrade + 1);

// Resource values must only appear in their owner's private scene.
s.stock[one].ore = 84721;
const snapshot = runtime.snapshot();
assert.ok(JSON.stringify(snapshot.players?.[one]).includes("84721"));
assert.ok(!JSON.stringify(snapshot.public).includes("84721"));
assert.ok(!JSON.stringify(snapshot.players?.[two]).includes("84721"));
const boards = descendants(snapshot.public).filter((n): n is Extract<SceneNode, { kind: "settlers-board" }> => n.kind === "settlers-board");
assert.equal(boards.length, 1);
assert.equal(boards[0].hexes.length, 19);
assert.equal(boards[0].ports?.length, 9);
assert.equal(boards[0].buildings.length, Object.keys(s.buildings).length);
assert.equal(boards[0].roads.length, Object.keys(s.roads).length);
assert.equal(boards[0].asset, "atlas");

const port2 = s.board.ports.find(p => p.rate === 2 && p.resource)!;
const portRes = port2.resource!;
const portOwner = two;
s.buildings[port2.vertices[0]] = { owner: portOwner, level: 1 };
s.stock[one].wood = 0;
dispatch(runtime, one, "end");
dispatch(runtime, portOwner, "roll");
if (s.phase === "robber") dispatch(runtime, portOwner, "robber", s.board.hexes.find(h => h.id !== s.robber)!.id);
s.stock[portOwner][portRes] = 2;
const beforePortTrade = s.stock[portOwner].ore;
dispatch(runtime, portOwner, "trade-from", portRes);
dispatch(runtime, portOwner, "trade", "ore");
assert.equal(s.stock[portOwner][portRes], 0, "2:1 port trades 2 matching resources");
assert.equal(s.stock[portOwner].ore, beforePortTrade + 1);
dispatch(runtime, portOwner, "end");
dispatch(runtime, ids[2], "roll");
if (s.phase === "robber") dispatch(runtime, ids[2], "robber", s.board.hexes.find(h => h.id !== s.robber)!.id);
dispatch(runtime, ids[2], "end");
dispatch(runtime, one, "roll");
if (s.phase === "robber") dispatch(runtime, one, "robber", s.board.hexes.find(h => h.id !== s.robber)!.id);
dispatch(runtime, one, "menu", "road");
assert.equal(s.menu, "road");
const phoneBoards = descendants(runtime.snapshot().players![one]!).filter((n): n is Extract<SceneNode, { kind: "settlers-board" }> => n.kind === "settlers-board");
assert.equal(phoneBoards.length, 1, "phone renders the island board when picking a road spot");
assert.deepEqual(phoneBoards[0].targets?.map(t => t.id), legalTargets(s, one, "road"), "phone board highlights exact legal road targets");
dispatch(runtime, one, "menu-close");
assert.equal(s.menu, null);
assert.ok(globals.__gameAssets.atlas.startsWith("data:image/png;base64,"));
assert.ok(globals.__gameAssets.seaFrame.startsWith("data:image/png;base64,"));
dispatch(runtime, one, "end");
assert.equal(s.order[s.turn % s.order.length], two);
assert.equal(s.phase, "roll");

// Build an entire legal path to ten points through the public action handler.
const victory = make();
const winner = victory.ids[0];
dispatch(victory.runtime, winner, "roll");
wealthy(victory.s, winner);
for (let step = 0; step < 100 && !victory.s.winner; step++) {
  const kind = (["city", "settlement", "road"] as const).find(k => legalTargets(victory.s, winner, k).length > 0);
  assert.ok(kind, "ten points remain reachable from the initial position");
  dispatch(victory.runtime, winner, "build", { kind, id: legalTargets(victory.s, winner, kind)[0] });
}
assert.equal(victory.s.winner, winner);
assert.equal(points(victory.s, winner), 10);
assert.equal(victory.s.phase, "finished");
const final = JSON.stringify(victory.s);
dispatch(victory.runtime, winner, "end");
assert.equal(JSON.stringify(victory.s), final, "winner freezes the completed game");

const departure = make(4);
departure.runtime.removePlayer(departure.ids[0]);
assert.equal(departure.s.order[departure.s.turn % departure.s.order.length], departure.ids[1], "departed active player cannot stall three remaining participants");
const replacement = departure.runtime.addPlayer("Новый участник");
assert.equal(points(departure.s, replacement), 2, "replacement inherits the departed seat");
assert.ok(!Object.values(departure.s.buildings).some(b => b.owner === departure.ids[0]));

// Surprise cards: deck size, purchase cost, privacy, and all 4 effects.
const dev = make();
assert.equal(dev.s.devDeck.length, 14);
dispatch(dev.runtime, dev.ids[0], "roll");
if (dev.s.phase === "robber") dispatch(dev.runtime, dev.ids[0], "robber", dev.s.board.hexes.find(h => h.id !== dev.s.robber)!.id);
dev.s.stock[dev.ids[0]] = emptyStock();
dispatch(dev.runtime, dev.ids[0], "buy-dev");
assert.equal(dev.s.devDeck.length, 14, "cannot buy surprise card without grain+wool+ore");

dev.s.devDeck = ["vp", "roads", "plenty", "monopoly"];
wealthy(dev.s, dev.ids[0]);
// 1. Monopoly
dispatch(dev.runtime, dev.ids[0], "buy-dev");
assert.equal(dev.s.devCards[dev.ids[0]].length, 1);
assert.ok(!JSON.stringify(dev.runtime.snapshot().public).includes("Монополия"));
assert.ok(!JSON.stringify(dev.runtime.snapshot().players?.[dev.ids[1]]).includes("Монополия"));
dev.s.stock[dev.ids[1]].wood = 3;
dev.s.stock[dev.ids[2]].wood = 2;
const beforeMono = dev.s.stock[dev.ids[0]].wood;
dispatch(dev.runtime, dev.ids[0], "play-dev", 0);
dispatch(dev.runtime, dev.ids[0], "dev-pick", "wood");
assert.equal(dev.s.stock[dev.ids[0]].wood, beforeMono + 5);
assert.equal(dev.s.stock[dev.ids[1]].wood, 0);
assert.equal(dev.s.stock[dev.ids[2]].wood, 0);

// 2. Plenty (+2 resources)
dispatch(dev.runtime, dev.ids[0], "buy-dev");
const beforePlenty = dev.s.stock[dev.ids[0]].ore;
dispatch(dev.runtime, dev.ids[0], "play-dev", 0);
dispatch(dev.runtime, dev.ids[0], "dev-pick", "ore");
dispatch(dev.runtime, dev.ids[0], "dev-pick", "ore");
assert.equal(dev.s.stock[dev.ids[0]].ore, beforePlenty + 2);

// 3. Free roads (2 roads without spending resources)
dispatch(dev.runtime, dev.ids[0], "buy-dev");
dev.s.stock[dev.ids[0]] = emptyStock();
dispatch(dev.runtime, dev.ids[0], "play-dev", 0);
assert.equal(dev.s.freeRoads, 2);
const r1 = legalTargets(dev.s, dev.ids[0], "road")[0];
dispatch(dev.runtime, dev.ids[0], "build", { kind: "road", id: r1 });
const r2 = legalTargets(dev.s, dev.ids[0], "road")[0];
dispatch(dev.runtime, dev.ids[0], "build", { kind: "road", id: r2 });
assert.equal(dev.s.freeRoads, 0);
assert.equal(dev.s.roads[r1], dev.ids[0]);
assert.equal(dev.s.roads[r2], dev.ids[0]);

// 4. Victory point card
dev.s.stock[dev.ids[0]] = { wood: 0, brick: 0, grain: 1, wool: 1, ore: 1 };
dispatch(dev.runtime, dev.ids[0], "buy-dev");
assert.equal(points(dev.s, dev.ids[0]), 3, "vp surprise card immediately grants +1 point");

// Robber: >7 discard, moving robber, stealing, and blocking production.
const rob = make();
assert.equal(rob.s.robber, "0,0", "robber starts in desert");
rob.s.stock[rob.ids[0]] = { wood: 4, brick: 3, grain: 2, wool: 1, ore: 0 }; // 10 cards -> drop 5
rob.s.stock[rob.ids[1]] = { wood: 3, brick: 2, grain: 2, wool: 0, ore: 0 }; // 7 cards -> keep all
const dropped = discardOverSeven(rob.s, () => 0.25);
assert.equal(dropped[rob.ids[0]], 5);
assert.equal(RESOURCES.reduce((n, r) => n + rob.s.stock[rob.ids[0]][r], 0), 5);
assert.equal(dropped[rob.ids[1]], undefined);
assert.equal(RESOURCES.reduce((n, r) => n + rob.s.stock[rob.ids[1]][r], 0), 7);

const blockedHex = rob.s.board.hexes.find(h => h.number === 6)!;
rob.s.buildings = { [blockedHex.vertices[0]]: { owner: rob.ids[1], level: 1 } };
rob.s.stock[rob.ids[1]] = { wood: 0, brick: 0, grain: 0, wool: 0, ore: 2 };
rob.s.stock[rob.ids[0]] = emptyStock();
const stolen = moveRobber(rob.s, rob.ids[0], blockedHex.id, () => 0.5);
assert.equal(rob.s.robber, blockedHex.id);
assert.deepEqual(stolen, { stolenFrom: rob.ids[1], resource: "ore" });
assert.equal(rob.s.stock[rob.ids[0]].ore, 1);
assert.equal(rob.s.stock[rob.ids[1]].ore, 1);
const blockedGain = produce(rob.s, 6);
assert.equal(blockedGain[rob.ids[1]], undefined, "robber blocks production on its hex");

// Language toggle (RU -> EN)
const enRuntime = globals.__createRuntime(1);
const enIds = [enRuntime.addPlayer("Alice"), enRuntime.addPlayer("Bob"), enRuntime.addPlayer("Cara")];
dispatch(enRuntime, enIds[0], "language", "en");
assert.equal(enRuntime.getState().language, "en");
dispatch(enRuntime, enIds[0], "start");
const enSnap = enRuntime.snapshot();
assert.ok(JSON.stringify(enSnap.public).includes("SETTLERS ISLE"));
assert.ok(JSON.stringify(enSnap.players?.[enIds[0]]).includes("Roll two dice"));
assert.equal((enSnap.players?.[enIds[0]] as { key?: string }).key, "language:en");

console.log("settlers-isle smoke: topology, setup, production, legality, costs, privacy, trade, turns and 10-point victory: ok");
