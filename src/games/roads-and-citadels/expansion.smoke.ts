import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInThisContext } from "node:vm";
import type { SceneNode } from "../../sdk/types.js";
import { edgeAt, edgesMatch, TILE_EDGES, type Kind } from "./edges.js";
import { EXPANSION_TILES, EXPANSION_DECK } from "./expansion-tiles.js";

runInThisContext(readFileSync(resolve("android/app/src/main/assets/games/roads-and-citadels/bundle.js"), "utf8"));
const createRuntime = (globalThis as typeof globalThis & { __createRuntime: (seed: number) => any }).__createRuntime;
const directions: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
type Button = Extract<SceneNode, { kind: "button" }>;
type SymbolName = "volcano" | "dragon" | "princess" | "portal";
const expansion = EXPANSION_TILES as Partial<Record<Kind, { symbol: SymbolName; princessSegment?: number }>>;
const kinds = (symbol: SymbolName) => (Object.keys(expansion) as Kind[]).filter(k => expansion[k]?.symbol === symbol);
const count = (values: readonly Kind[], symbol: SymbolName) => values.filter(k => expansion[k]?.symbol === symbol).length;

function buttons(node: SceneNode | undefined, out: Button[] = []): Button[] {
  if (!node) return out;
  if (node.kind === "button") out.push(node);
  else if (node.kind === "zoom-view") buttons(node.child, out);
  else if ("children" in node) node.children?.forEach(child => buttons(child, out));
  return out;
}
function interactiveNodes(node: SceneNode | undefined, out: { action: string; payload?: unknown }[] = []): typeof out {
  if (!node) return out;
  if ((node.kind === "button" || node.kind === "stack" || node.kind === "image") && node.action && !("disabled" in node && node.disabled)) {
    out.push({ action: node.action, payload: node.payload });
  }
  if (node.kind === "zoom-view") interactiveNodes(node.child, out);
  else if ("children" in node) node.children?.forEach(child => interactiveNodes(child, out));
  return out;
}
function firstLegalRotation(s: any, x: number, y: number): number {
  for (let rot = 0; rot < 4; rot++) {
    if (directions.every(([dx, dy], side) => {
      const n = s.board[`${x + dx},${y + dy}`];
      return !n || edgesMatch(s.current, rot, n.kind, n.rot, side);
    })) return rot;
  }
  throw new Error(`No legal rotation at ${x},${y}`);
}
function actions(rt: any, player: string): Button[] {
  const scene = rt.snapshot().players?.[player];
  assert.ok(scene, `phone scene exists for ${player}`);
  return buttons(scene);
}
function action(rt: any, player: string, type: string): Button {
  if (type === "place") {
    const cell = interactiveNodes(rt.snapshot().players?.[player]).find(b => b.action === "select-cell");
    assert.ok(cell, `${player} receives enabled place/select-cell action in ${rt.getState().phase}`);
    const [cx, cy] = String(cell.payload).split(",").map(Number);
    return { kind: "button", label: "place", action: "place", payload: `${cx},${cy},${firstLegalRotation(rt.getState(), cx, cy)}` };
  }
  const button = actions(rt, player).find(b => b.action === type && !b.disabled);
  assert.ok(button, `${player} receives enabled ${type} action in ${rt.getState().phase}`);
  return button;
}
function send(rt: any, player: string, button: Button): void {
  rt.dispatch({ playerId: player, type: button.action, payload: button.payload });
}
function fresh(seed: number, enabled = true) {
  const rt = createRuntime(seed), a = rt.addPlayer("Аня"), b = rt.addPlayer("Борис");
  if (enabled) rt.dispatch({ playerId: a, type: "expansion", payload: true });
  rt.dispatch({ playerId: a, type: "start" });
  return { rt, a, b, s: rt.getState() };
}
function stateCopy(s: any): string { return JSON.stringify(s); }
function chooseKind(s: any, symbol: SymbolName): Kind {
  const kind = kinds(symbol)[0];
  assert.ok(kind, `${symbol} has a tile kind`);
  s.current = kind;
  return kind;
}
function placeSpecial(rt: any, player: string, symbol: SymbolName): { kind: Kind; key: string } {
  const s = rt.getState(), kind = chooseKind(s, symbol), placement = action(rt, player, "place");
  const [x, y] = String(placement.payload).split(",").map(Number);
  send(rt, player, placement);
  assert.equal(s.pending?.kind, kind, `${symbol} placement was accepted`);
  return { kind, key: `${x},${y}` };
}
function fixtureClaim(rt: any, player: string, kind: Kind, key: string): void {
  const s = rt.getState(), [x, y] = key.split(",").map(Number);
  s.board[key] = { kind, rot: 0, meeples: [] };
  s.pending = { x, y, kind, rot: 0 };
  s.phase = "claim";
  s.current = kind;
  s.turn = s.order.indexOf(player);
}
function assertOptionsMatchEdges(rt: any, player: string): void {
  const s = rt.getState();
  const scene = rt.snapshot().players?.[player];
  for (const b of interactiveNodes(scene).filter(b => b.action === "select-cell")) {
    const [x, y] = String(b.payload).split(",").map(Number);
    assert.ok(Number.isInteger(x) && Number.isInteger(y));
    assert.ok(!s.board[`${x},${y}`], "suggested tile is empty");
    let neighbors = 0;
    for (let side = 0; side < 4; side++) {
      const [dx, dy] = directions[side], neighbor = s.board[`${x + dx},${y + dy}`];
      if (neighbor) neighbors++;
    }
    assert.ok(neighbors, "suggested tile touches the board");
    const hasLegal = [0, 1, 2, 3].some(rotation => directions.every(([dx, dy], side) => {
      const neighbor = s.board[`${x + dx},${y + dy}`];
      return !neighbor || edgesMatch(s.current, rotation, neighbor.kind, neighbor.rot, side);
    }));
    assert.ok(hasLegal, `cell ${x},${y} has at least one legal rotation`);
  }
}

assert.equal(EXPANSION_DECK.length, 30, "expansion adds exactly 30 physical tiles");
assert.deepEqual(["volcano", "dragon", "princess", "portal"].map(s => count(EXPANSION_DECK, s as SymbolName)), [6, 12, 6, 6], "expansion has the approved physical tile proportions");
for (const kind of Object.keys(expansion) as Kind[]) {
  assert.equal(TILE_EDGES[kind].length, 4, `${kind} has four edges`);
  for (let rotation = 0; rotation < 4; rotation++) for (let side = 0; side < 4; side++)
    assert.equal(edgeAt(kind, rotation, side), TILE_EDGES[kind][(side - rotation + 4) % 4], `${kind} rotates consistently`);
}

{
  const rt = createRuntime(1), host = rt.addPlayer("Host"), guest = rt.addPlayer("Guest"), s = rt.getState();
  assert.equal(s.expansion, false, "the expansion starts disabled");
  assert.ok(actions(rt, host).some(b => b.action === "expansion"), "host can toggle the expansion in lobby");
  assert.ok(!actions(rt, guest).some(b => b.action === "expansion"), "guest cannot toggle the expansion");
  rt.dispatch({ playerId: guest, type: "expansion", payload: true });
  assert.equal(s.expansion, false, "guest toggle is rejected");
  for (const payload of ["true", 1, null, undefined, {}, []]) {
    rt.dispatch({ playerId: host, type: "expansion", payload });
    assert.equal(s.expansion, false, "non-boolean toggle is rejected");
  }
  const toggle = action(rt, host, "expansion");
  assert.equal(toggle.payload, "on", "Scene toggle uses a phone-safe string payload");
  send(rt, host, toggle);
  assert.equal(s.expansion, true, "host enables the expansion");
  assert.equal(action(rt, host, "expansion").payload, "off", "enabled Scene toggle offers to disable");
  rt.dispatch({ playerId: host, type: "start" });
  const before = stateCopy(s);
  rt.dispatch({ playerId: host, type: "expansion", payload: false });
  assert.equal(stateCopy(s), before, "the expansion is locked after start");
  assert.ok(!actions(rt, host).some(b => b.action === "expansion"), "toggle disappears after start");
  const all = [...s.deck, s.current, ...s.deferredDragons].filter(Boolean) as Kind[];
  assert.equal(all.length, 113, "enabled deck adds 30 tiles to the 83 base tiles");
  for (const [symbol, expected] of [["volcano", 6], ["dragon", 12], ["princess", 6], ["portal", 6]] as const)
    assert.equal(count(all, symbol), expected, `${symbol} deck count`);
  assert.equal(count([...s.deck, ...s.deferredDragons], "dragon"), 12, "all dragon tiles are still in the draw system");
  assert.notEqual(expansion[s.current as Kind]?.symbol, "dragon", "no dragon is drawn before a volcano");
}
{
  const { rt, a, s } = fresh(12);
  const dragon = kinds("dragon")[0], volcano = kinds("volcano")[0];
  s.current = "field";
  s.deck = [dragon, dragon, volcano, "field"];
  s.deferredDragons = [];
  s.phase = "claim";
  s.pending = { x: 7, y: 7, kind: "start", rot: 0 };
  send(rt, a, action(rt, a, "skip"));
  assert.equal(s.current, volcano, "draw skips dragon tiles until a volcano appears");
  assert.deepEqual(s.deferredDragons, [dragon, dragon], "only drawn dragon tiles are deferred");
  const active = s.order[s.turn % s.order.length];
  send(rt, active, action(rt, active, "place"));
  assert.equal(s.deferredDragons.length, 0, "the first volcano releases the deferred tiles");
  assert.equal(count(s.deck, "dragon"), 2, "released tiles return to the remaining deck");
}
{
  const { rt, a, s } = fresh(2, false);
  assert.equal(s.expansion, false);
  assert.equal(s.deferredDragons.length, 0);
  assert.equal(s.deck.length + Number(!!s.current), 83, "base deck size is unchanged");
  assert.ok(![...s.deck, s.current].some(k => k && expansion[k as Kind]?.symbol), "disabled game has no expansion tiles");
  assertOptionsMatchEdges(rt, a);
  const first = action(rt, a, "place");
  send(rt, a, first);
  assert.equal(s.phase, "claim", "base play proceeds directly to claim");
  assert.ok(!actions(rt, a).some(b => ["fairy", "portal", "portal-page", "princess-remove", "princess-keep", "dragon-move"].includes(b.action)), "base phone has no expansion actions");
}
{
  const { rt, a, b, s } = fresh(3);
  const { key } = placeSpecial(rt, a, "volcano");
  assert.equal(s.dragon, key, "volcano moves the dragon to the placed tile");
  assert.equal(s.deferredDragons.length, 0, "first volcano releases all deferred dragon tiles");
  assert.equal(count([...s.deck, s.current].filter(Boolean), "dragon"), 12, "released dragon tiles return to the draw pile");
  assert.equal(s.phase, "claim", "volcano reaches optional fairy step");
  assert.ok(!actions(rt, a).some(b => b.action === "claim" || b.action === "portal"), "no meeple can be placed on a volcano");
  const before = stateCopy(s);
  rt.dispatch({ playerId: b, type: "skip" });
  assert.equal(stateCopy(s), before, "inactive player cannot skip the volcano");
  rt.dispatch({ playerId: a, type: "claim", payload: "city:0" });
  assert.equal(stateCopy(s), before, "crafted claim cannot place a meeple on a volcano");
  send(rt, a, action(rt, a, "skip"));
}
{
  const { rt, a, b, s } = fresh(4);
  const princess = kinds("princess")[0];
  assert.ok(princess);
  fixtureClaim(rt, a, princess, "7,6");
  const segment = expansion[princess]?.princessSegment ?? 0;
  s.board["7,6"].meeples.push({ player: b, feature: "city", segment });
  s.fairy = { tile: "7,6", player: b, feature: "city", segment };
  s.phase = "princess";
  const remove = actions(rt, a).find(button => button.action === "princess-remove" && String(button.payload) === `7,6|${segment}|${b}`);
  assert.ok(remove, "princess offers a connected city meeple for removal");
  const before = stateCopy(s);
  rt.dispatch({ playerId: b, type: "princess-remove", payload: remove.payload });
  assert.equal(stateCopy(s), before, "opponent cannot choose princess target");
  rt.dispatch({ playerId: a, type: "princess-remove", payload: "7,6|99|p999" });
  assert.equal(stateCopy(s), before, "invalid princess target is rejected");
  send(rt, a, remove);
  assert.equal(s.board["7,6"].meeples.length, 0, "princess returns the selected meeple");
  assert.equal(s.fairy?.player, null, "fairy stays on her tile when princess returns the protected meeple");
  assert.equal(s.fairy?.tile, "7,6");
  assert.equal(s.turn, 1, "princess removal consumes the meeple choice and ends the turn");
  assert.ok(!actions(rt, a).some(button => button.action === "fairy"), "fairy cannot move after princess removal");
}
{
  const { rt, a, s } = fresh(5);
  const princess = kinds("princess")[0];
  fixtureClaim(rt, a, princess, "7,6");
  s.phase = "princess";
  send(rt, a, action(rt, a, "princess-keep"));
  assert.equal(s.phase, "claim", "keeping meeples proceeds to optional claim");
}
{
  const { rt, a, b, s } = fresh(17);
  const bf: Kind = "pdPrincessBF";
  fixtureClaim(rt, a, bf, "7,6");
  s.board["7,6"].meeples.push(
    { player: b, feature: "city", segment: 0 },
    { player: b, feature: "city", segment: 1 },
  );
  s.phase = "princess";
  const offered = actions(rt, a).filter(button => button.action === "princess-remove").map(button => String(button.payload));
  assert.ok(offered.includes(`7,6|0|${b}`), "BF princess can target her own city segment");
  assert.ok(!offered.includes(`7,6|1|${b}`), "BF princess cannot target its separate shielded city");
  const before = stateCopy(s);
  rt.dispatch({ playerId: a, type: "princess-remove", payload: `7,6|1|${b}` });
  assert.equal(stateCopy(s), before, "crafted removal from BF's other city is rejected");
  rt.dispatch({ playerId: a, type: "princess-remove", payload: `7,6|0|${b}` });
  assert.deepEqual(s.board["7,6"].meeples.map((m: any) => m.segment), [1], "only the princess city follower returns");
}
{
  const { rt, a, b, s } = fresh(6);
  const portal = kinds("portal")[0];
  fixtureClaim(rt, a, portal, "7,6");
  s.board["7,7"].meeples.push({ player: a, feature: "city", segment: 0 });
  const fairy = actions(rt, a).find(button => button.action === "fairy" && String(button.payload) === "7,7|city|0");
  assert.ok(fairy, "existing own meeple can receive the fairy instead of placing a meeple");
  const before = stateCopy(s);
  rt.dispatch({ playerId: b, type: "fairy", payload: fairy.payload });
  assert.equal(stateCopy(s), before, "opponent cannot move fairy");
  rt.dispatch({ playerId: a, type: "fairy", payload: "7,7|road|999" });
  assert.equal(stateCopy(s), before, "invalid fairy target is rejected");
  send(rt, a, fairy);
  assert.equal(s.fairy?.tile, "7,7");
  assert.equal(s.fairy?.player, a);
  assert.equal(s.turn, 1, "fairy movement consumes the claim choice");
}
{
  const { rt, a, b, s } = fresh(7);
  const portal = kinds("portal")[0];
  fixtureClaim(rt, a, portal, "7,6");
  s.board["6,7"] = { kind: "field", rot: 0, meeples: [] };
  for (let y = 4; y <= 6; y++) for (let x = 4; x <= 6; x++)
    s.board[`${x},${y}`] = { kind: x === 5 && y === 5 ? "abbeyPlain" : "field", rot: 0, meeples: [] };
  let remote: Button | undefined;
  for (let page = 0; page < 20 && !remote; page++) {
    s.portalPage = page;
    remote = actions(rt, a).find(button => button.action === "portal" && String(button.payload).startsWith("6,7|"));
  }
  assert.ok(remote, "portal lists an empty unfinished remote feature");
  for (let page = 0; page < 20; page++) {
    s.portalPage = page;
    assert.ok(!actions(rt, a).some(button => button.action === "portal" && button.payload === "5,5|abbey|0"), "completed abbey is not a portal destination");
  }
  const before = stateCopy(s);
  rt.dispatch({ playerId: b, type: "portal", payload: remote.payload });
  assert.equal(stateCopy(s), before, "opponent cannot use portal");
  rt.dispatch({ playerId: a, type: "portal", payload: "6,7|city|999" });
  assert.equal(stateCopy(s), before, "invalid remote feature is rejected");
  rt.dispatch({ playerId: a, type: "portal", payload: "5,5|abbey|0" });
  assert.equal(stateCopy(s), before, "crafted completed abbey portal target is rejected");
  s.dragon = "6,7";
  assert.ok(!actions(rt, a).some(button => button.action === "portal" && String(button.payload).startsWith("6,7|")), "dragon tile is excluded from portal choices");
  s.dragon = null;
  send(rt, a, remote);
  assert.equal(s.board["6,7"].meeples.length, 1, "portal places the meeple on the remote tile");
  assert.equal(s.board["6,7"].meeples[0].player, a);
}
{
  const { rt, a, b, s } = fresh(18);
  const portal = kinds("portal")[0], bo: Kind = "pdDragonBO";
  fixtureClaim(rt, a, portal, "7,6");
  s.board["6,7"] = { kind: bo, rot: 0, meeples: [{ player: b, feature: "city", segment: 0 }] };
  let monastery: Button | undefined;
  for (let page = 0; page < 20 && !monastery; page++) {
    s.portalPage = page;
    monastery = actions(rt, a).find(button => button.action === "portal" && button.payload === "6,7|abbey|0");
  }
  assert.ok(monastery, "portal offers BO's free monastery even while its city is occupied");
  assert.ok(!actions(rt, a).some(button => button.action === "portal" && button.payload === "6,7|city|0"), "portal does not offer BO's occupied city");
  for (let i = 0; i < 7; i++) s.board["7,7"].meeples.push({ player: a, feature: "field", segment: 0 });
  const before = stateCopy(s);
  rt.dispatch({ playerId: a, type: "portal", payload: monastery.payload });
  assert.equal(stateCopy(s), before, "portal rejects a player who has used all seven meeples");
  assert.ok(!actions(rt, a).some(button => button.action === "portal"), "full meeple supply hides portal claims");
  s.board["7,7"].meeples = s.board["7,7"].meeples.filter((m: any) => m.player !== a);
  send(rt, a, monastery);
  assert.deepEqual(s.board["6,7"].meeples.map((m: any) => [m.player, m.feature, m.segment]),
    [[b, "city", 0], [a, "abbey", 0]], "portal adds a monk on the same remote tile without removing its city knight");
}
{
  const { rt, a, b, s } = fresh(8);
  const dragon = kinds("dragon")[0];
  fixtureClaim(rt, a, dragon, "7,6");
  s.dragon = "7,7";
  s.board["7,6"].meeples.push({ player: b, feature: "field", segment: 0 });
  s.board["8,6"] = { kind: "field", rot: 0, meeples: [] };
  s.phase = "dragon";
  s.dragonRun = { visited: ["7,7"], remaining: 6, playerIndex: 0 };
  const move = actions(rt, a).find(button => button.action === "dragon-move" && button.payload === "7,6");
  assert.ok(move, "current dragon mover sees the adjacent occupied tile");
  const before = stateCopy(s);
  rt.dispatch({ playerId: b, type: "dragon-move", payload: "7,6" });
  assert.equal(stateCopy(s), before, "wrong player cannot move dragon");
  rt.dispatch({ playerId: a, type: "dragon-move", payload: "99,99" });
  assert.equal(stateCopy(s), before, "nonadjacent dragon move is rejected");
  send(rt, a, move);
  assert.equal(s.dragon, "7,6");
  assert.equal(s.board["7,6"].meeples.length, 0, "dragon eats every meeple on entering the tile");
  assert.ok(s.dragonRun?.visited.includes("7,6"), "dragon records visited tile");
  assert.equal(s.dragonRun?.remaining, 5);
  assert.equal(s.dragonRun?.playerIndex, 1, "next player controls the next dragon step");
  assert.ok(!actions(rt, b).some(button => button.action === "dragon-move" && button.payload === "7,7"), "dragon cannot revisit a tile");
  s.fairy = { tile: "6,6", player: null, feature: "field", segment: 0 };
  s.board["6,6"] = { kind: "field", rot: 0, meeples: [] };
  assert.ok(!actions(rt, b).some(button => button.action === "dragon-move" && button.payload === "6,6"), "fairy tile blocks the dragon even after her meeple returns");
}
{
  const { rt, a, s } = fresh(13);
  const dragon = kinds("dragon")[0];
  fixtureClaim(rt, a, dragon, "6,6");
  for (const key of ["8,7", "8,8", "7,8", "6,8", "6,7"])
    s.board[key] = { kind: key === "6,7" ? "cityFour" : "field", rot: 0, meeples: [] };
  s.board["6,7"].meeples.push({ player: a, feature: "city", segment: 0 });
  s.dragon = "7,7";
  s.phase = "dragon";
  s.dragonRun = { visited: ["7,7"], remaining: 6, playerIndex: 0 };
  for (const [index, destination] of ["8,7", "8,8", "7,8", "6,8", "6,7", "6,6"].entries()) {
    const mover = s.order[s.dragonRun.playerIndex];
    const choice = actions(rt, mover).find(button => button.action === "dragon-move" && button.payload === destination);
    assert.ok(choice, `dragon step ${index + 1} is a legal adjacent move`);
    send(rt, mover, choice);
    assert.equal(s.dragon, destination);
    if (index < 5) assert.equal(s.dragonRun?.remaining, 5 - index);
  }
  assert.equal(s.board["6,7"].meeples.length, 0, "dragon eats a follower on a completed city before turn scoring");
  assert.equal(s.scores[a], 0, "eaten follower gets no completed city score");
  assert.equal(s.dragonRun, null, "dragon run ends after exactly six moves");
  assert.equal(s.turn, 1, "sixth move completes the tile turn");
}
{
  const { rt, a, s } = fresh(14);
  const dragon = kinds("dragon")[0];
  fixtureClaim(rt, a, dragon, "7,6");
  s.dragon = "7,7";
  s.phase = "dragon";
  s.dragonRun = { visited: ["7,7"], remaining: 6, playerIndex: 0 };
  send(rt, a, action(rt, a, "dragon-move"));
  assert.equal(s.dragonRun, null, "dragon run ends at a dead end before six moves");
  assert.equal(s.turn, 1, "dead end completes the turn");
}

{
  const first = fresh(10), second = fresh(10);
  for (const { rt, a, s } of [first, second]) {
    s.board["7,7"].meeples.push({ player: a, feature: "city", segment: 0 });
    s.phase = "claim";
    s.pending = { x: 7, y: 7, kind: "start", rot: 0 };
    s.deck = [];
    if (rt === first.rt) s.fairy = { tile: "7,7", player: a, feature: "city", segment: 0 };
    send(rt, a, action(rt, a, "skip"));
    assert.equal(s.done, true);
  }
  assert.equal(first.s.scores[first.a] - second.s.scores[second.a], 3, "fairy grants three additional final scoring points to her meeple");
  assert.equal(first.s.fairy?.tile, "7,7", "fairy remains after the scored meeple returns");
  assert.equal(first.s.fairy?.player, null, "fairy detaches when the scored meeple returns");
}
{
  const { rt, a, b, s } = fresh(11);
  s.board["7,7"].meeples.push({ player: b, feature: "city", segment: 0 });
  s.fairy = { tile: "7,7", player: b, feature: "city", segment: 0 };
  s.phase = "claim";
  s.pending = { x: 7, y: 7, kind: "start", rot: 0 };
  const before = s.scores[b];
  send(rt, a, action(rt, a, "skip"));
  assert.equal(s.scores[b], before + 1, "fairy gives one point when her player's turn begins");
}
{
  const cityFairy = fresh(15), fieldFairy = fresh(15);
  for (const { rt, a, b, s } of [cityFairy, fieldFairy]) {
    s.board["9,9"] = { kind: "cityFour", rot: 0, meeples: [
      { player: a, feature: "city", segment: 0 },
      { player: b, feature: "city", segment: 0 },
      { player: b, feature: "city", segment: 0 },
      { player: a, feature: "field", segment: 0 },
    ] };
    s.fairy = { tile: "9,9", player: a, feature: rt === cityFairy.rt ? "city" : "field", segment: 0 };
    s.phase = "claim";
    s.pending = { x: 7, y: 7, kind: "start", rot: 0 };
    send(rt, a, action(rt, a, "skip"));
  }
  assert.equal(cityFairy.s.scores[cityFairy.a], 3, "fairy awards three points to the minority city follower");
  assert.equal(cityFairy.s.scores[cityFairy.b], 2, "majority city owner receives the ordinary completed score");
  assert.equal(fieldFairy.s.scores[fieldFairy.a], 0, "fairy on an unscored field does not award city points");
  assert.equal(cityFairy.s.fairy?.player, null, "fairy detaches when the city follower returns");
}
{
  const fairyFarm = fresh(16), plainFarm = fresh(16);
  for (const { rt, a, b, s } of [fairyFarm, plainFarm]) {
    s.board["9,9"] = { kind: "cityFour", rot: 0, meeples: [
      { player: a, feature: "field", segment: 0 },
      { player: b, feature: "field", segment: 0 },
      { player: b, feature: "field", segment: 0 },
    ] };
    s.fairy = rt === fairyFarm.rt ? { tile: "9,9", player: a, feature: "field", segment: 0 } : null;
    s.phase = "claim";
    s.pending = { x: 7, y: 7, kind: "start", rot: 0 };
    s.deck = [];
    send(rt, a, action(rt, a, "skip"));
    assert.equal(s.done, true);
  }
  assert.equal(fairyFarm.s.scores[fairyFarm.a] - plainFarm.s.scores[plainFarm.a], 3, "fairy awards three final points to a minority farmer");
}

{
  const rt = createRuntime(9001);
  const players = ["Красный", "Синий", "Зелёный", "Жёлтый"].map(name => rt.addPlayer(name));
  send(rt, players[0], action(rt, players[0], "expansion"));
  send(rt, players[0], action(rt, players[0], "start"));
  const seen = new Set<SymbolName>();
  for (let step = 0; step < 1200 && !rt.getState().done; step++) {
    const s = rt.getState();
    if (s.current && expansion[s.current as Kind]) seen.add(expansion[s.current as Kind]!.symbol);
    const active = s.phase === "dragon" ? s.order[s.dragonRun.playerIndex] : s.order[s.turn % s.order.length];
    const available = actions(rt, active);
    if (s.phase === "place") {
      assertOptionsMatchEdges(rt, active);
      const cell = interactiveNodes(rt.snapshot().players?.[active]).find(b => b.action === "select-cell");
      if (cell) {
        const [cx, cy] = String(cell.payload).split(",").map(Number);
        rt.dispatch({ playerId: active, type: "place", payload: `${cx},${cy},${firstLegalRotation(s, cx, cy)}` });
      }
      else send(rt, active, action(rt, active, "discard"));
    } else if (s.phase === "princess") {
      send(rt, active, available.find(button => button.action === "princess-remove") ?? action(rt, active, "princess-keep"));
    } else if (s.phase === "claim") {
      const choice = available.find(button => button.action === "portal")
        ?? available.find(button => button.action === "portal-page" && button.payload !== "close" && button.payload !== null)
        ?? available.find(button => button.action === "fairy")
        ?? available.find(button => button.action === "claim");
      send(rt, active, choice ?? action(rt, active, "skip"));
    } else if (s.phase === "dragon") {
      send(rt, active, action(rt, active, "dragon-move"));
    } else throw new Error(`unexpected phase ${s.phase}`);
  }
  const s = rt.getState();
  assert.equal(s.done, true, "seeded four-bot expansion game reaches final scoring within 1200 Scene actions");
  assert.deepEqual([...seen].sort(), ["dragon", "portal", "princess", "volcano"], "full game draws every expansion event");
  assert.ok(players.every(player => Number.isFinite(s.scores[player]) && s.scores[player] >= 0), "all bots have final scores");
  for (const player of players) assert.ok(rt.snapshot().players[player], "each bot sees final results");
}
console.log("roads-and-citadels expansion smoke: ok");
