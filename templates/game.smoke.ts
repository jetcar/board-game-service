import assert from "node:assert/strict";
import { GameRuntime } from "../../sdk/runtime.js";
import { game } from "./index.js";

const rt = new GameRuntime(game, { seed: 42 });
const p1 = rt.addPlayer("Алиса");

let s = rt.getState();
assert.equal(s.clicks[p1], 0, "starts at 0 clicks");

rt.dispatch({ playerId: p1, type: "click" });
s = rt.getState();
assert.equal(s.clicks[p1], 1, "click increments counter");

console.log("GAME_ID.smoke: OK");
