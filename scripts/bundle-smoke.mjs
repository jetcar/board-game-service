import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = fileURLToPath(new URL("../", import.meta.url));
const gamesDir = join(root, "android", "app", "src", "main", "assets", "games");

function run(id, script) {
  const code = readFileSync(join(gamesDir, id, "bundle.js"), "utf8");
  const sandbox = { console: { log() {}, error() {}, warn() {} } };
  const context = vm.createContext(sandbox);
  vm.runInContext(code, context);
  return vm.runInContext(script, context);
}

// card-battle: two players reveal -> public scene shows "результат"
const cb = run(
  "card-battle",
  `
  const rt = __createRuntime(42);
  const a = rt.addPlayer("Алиса");
  const b = rt.addPlayer("Боб");
  rt.dispatch({ playerId: a, type: "reveal" });
  rt.dispatch({ playerId: b, type: "reveal" });
  JSON.stringify(rt.snapshot());
`,
);
assert.ok(cb.includes("Больше карта"), "card-battle title present");
assert.ok(cb.includes("результат"), "card-battle reached revealed phase");

// majority: three players vote A/A/B -> public scene shows "результат"
const mj = run(
  "majority",
  `
  const rt = __createRuntime(7);
  const a = rt.addPlayer("Алиса");
  const b = rt.addPlayer("Боб");
  const c = rt.addPlayer("Вера");
  rt.dispatch({ playerId: a, type: "vote", payload: "A" });
  rt.dispatch({ playerId: b, type: "vote", payload: "A" });
  rt.dispatch({ playerId: c, type: "vote", payload: "B" });
  JSON.stringify(rt.snapshot());
`,
);
assert.ok(mj.includes("Угадай большинство"), "majority title present");
assert.ok(mj.includes("результат"), "majority reached revealed phase");

// crown-shards: players see shared 5x5 field while cards stay on phone scenes
const cs = run(
  "crown-shards",
  `
  const rt = __createRuntime(11);
  const a = rt.addPlayer("Алиса");
  const b = rt.addPlayer("Боб");
  const state = rt.getState();
  const scout = state.players[a].hand.indexOf("scout");
  rt.dispatch({ playerId: a, type: "play-card", payload: String(scout) });
  rt.dispatch({ playerId: a, type: "move", payload: "1,0" });
  JSON.stringify(rt.snapshot());
`,
);
assert.ok(cs.includes("Осколки короны"), "crown-shards title present");
assert.ok(cs.includes("Разведка"), "phone scene exposes its own cards");
assert.ok(cs.includes("💎"), "shared scene shows crystal objectives");

// carcassonne: the phone adviser returns a legal suggestion and the TV scene uses atlas art.
const cc = run(
  "carcassonne",
  `
  const rt = __createRuntime(217);
  const a = rt.addPlayer("Аня");
  rt.addPlayer("Борис");
  rt.dispatch({ playerId: a, type: "start" });
  const before = rt.snapshot();
  const own = before.players[a];
  function find(node) {
    if (!node) return null;
    if (node.kind === "button" && node.action === "place") return node;
    for (const child of node.children || []) { const found = find(child); if (found) return found; }
    return null;
  }
  const choice = find(own);
  rt.dispatch({ playerId: a, type: "place", payload: choice.payload });
  JSON.stringify({ before, after: rt.snapshot(), choice, hasAtlas: __gameAssets.tiles.startsWith("data:image/png;base64,") });
`,
);
const carcassonne = JSON.parse(cc);
assert.ok(carcassonne.choice, "adviser exposes a placement");
assert.ok(carcassonne.after.public, "suggested move is accepted by the game");
assert.ok(carcassonne.hasAtlas, "generated card art is embedded in the bundle");
assert.ok(JSON.stringify(carcassonne.before.public).includes('"kind":"image"'), "TV board renders illustrated tiles");

const colt = run("colt-express", `
  const rt = __createRuntime(18); const a = rt.addPlayer("Аня"); const b = rt.addPlayer("Борис");
  rt.dispatch({ playerId: a, type: "start" });
  JSON.stringify({ public: rt.snapshot().public, private: rt.snapshot().players[a], hasAtlas: __gameAssets.actions.startsWith("data:image/png;base64,") });
`);
const express = JSON.parse(colt);
assert.ok(express.hasAtlas, "Colt Express action cards are embedded in its bundle");
assert.ok(JSON.stringify(express.public).includes("ПОЛУНОЧНЫЙ ЭКСПРЕСС"), "Colt Express TV scene starts");
assert.ok(JSON.stringify(express.private).includes("Ваш тайный план"), "Colt Express phone scene is private");

const catan = run("catan", `
  const rt = __createRuntime(32); const a = rt.addPlayer("Аня"); rt.addPlayer("Борис"); rt.addPlayer("Вера");
  rt.dispatch({ playerId: a, type: "start" });
  JSON.stringify({ public: rt.snapshot().public, private: rt.snapshot().players[a], hasAtlas: __gameAssets.atlas.startsWith("data:image/png;base64,") });
`);
const island = JSON.parse(catan);
assert.ok(island.hasAtlas, "Catan terrain atlas is embedded in its bundle");
assert.ok(JSON.stringify(island.public).includes("ОСТРОВ ПОСЕЛЕНЦЕВ"), "Catan TV scene starts");
assert.ok(JSON.stringify(island.public).includes('"kind":"image"'), "Catan board renders terrain art");

console.log("bundle-smoke: OK (6 games)");
