import assert from "node:assert/strict";
import { GameRuntime } from "../../sdk/runtime.js";
import { game } from "./index.js";

const rt = new GameRuntime(game, { seed: 42 });

const p1 = rt.addPlayer("Алиса");
const p2 = rt.addPlayer("Борис");
const p3 = rt.addPlayer("Вика");

// 1. Lobby + RU/EN language switching
let snap = rt.snapshot();
assert.equal(snap.lobby, true, "starts in lobby");
assert.ok(JSON.stringify(snap.public).includes("ПЕРЕВОРОТ"), "Russian title in lobby");

rt.dispatch({ playerId: "host", type: "language", payload: "en" });
assert.equal(rt.getState().language, "en");
snap = rt.snapshot();
assert.ok(JSON.stringify(snap.public).includes("COUP: COURT INTRIGUE"), "English title in lobby");
assert.ok(JSON.stringify(snap.players?.[p1]).includes("language:en"), "language key updated");

rt.dispatch({ playerId: p1, type: "language", payload: "ru" });
assert.equal(rt.getState().language, "ru");

// 2. Start match
rt.dispatch({ playerId: p1, type: "start" });
let s = rt.getState();
assert.equal(s.phase, "turn");
assert.equal(s.treasury, 44);
assert.equal(s.deck.length, 9);
assert.equal(s.players[p1].hand.length, 2);
assert.equal(s.players[p1].coins, 2);

// 3. p1 takes Income (+1)
rt.dispatch({ playerId: p1, type: "act", payload: "income" });
s = rt.getState();
assert.equal(s.players[p1].coins, 3);
assert.equal(s.order[s.turnIndex], p2);

// 4. p2 declares Tax (+3 as Duke), p1 and p3 pass
rt.dispatch({ playerId: p2, type: "act", payload: "tax" });
assert.equal(rt.getState().phase, "reaction");
rt.dispatch({ playerId: p1, type: "pass" });
rt.dispatch({ playerId: p3, type: "pass" });
s = rt.getState();
assert.equal(s.players[p2].coins, 5);
assert.equal(s.order[s.turnIndex], p3);

// 5. p3 declares Foreign Aid (+2), p1 blocks with Duke, p2 and p3 pass
rt.dispatch({ playerId: p3, type: "act", payload: "aid" });
rt.dispatch({ playerId: p1, type: "block", payload: "duke" });
assert.equal(rt.getState().phase, "blockReaction");
rt.dispatch({ playerId: p2, type: "pass" });
rt.dispatch({ playerId: p3, type: "pass" });
s = rt.getState();
assert.equal(s.players[p3].coins, 2, "Foreign Aid was blocked");
assert.equal(s.order[s.turnIndex], p1);

// 6. p1 assassinates p2 (3 coins), p2 & p3 pass, p2 loses 1 card
rt.dispatch({ playerId: p1, type: "act", payload: "assassinate" });
assert.equal(rt.getState().phase, "chooseTarget");
rt.dispatch({ playerId: p1, type: "target", payload: p2 });
assert.equal(rt.getState().phase, "reaction");
rt.dispatch({ playerId: p2, type: "pass" });
rt.dispatch({ playerId: p3, type: "pass" });
assert.equal(rt.getState().phase, "loseInfluence");
rt.dispatch({ playerId: p2, type: "lose_card", payload: 0 });
s = rt.getState();
assert.equal(s.players[p1].coins, 0);
assert.equal(s.players[p2].hand.length, 1);
assert.equal(s.players[p2].lost.length, 1);
assert.equal(s.order[s.turnIndex], p2);

// 7. p2 exchanges cards with Ambassador
rt.dispatch({ playerId: p2, type: "act", payload: "exchange" });
rt.dispatch({ playerId: p1, type: "pass" });
rt.dispatch({ playerId: p3, type: "pass" });
s = rt.getState();
assert.equal(s.phase, "exchange");
assert.equal(s.exchangePool.length, 3);
assert.equal(s.exchangeKeepCount, 1);
rt.dispatch({ playerId: p2, type: "exchange_pick", payload: 1 });
rt.dispatch({ playerId: p2, type: "exchange_confirm" });
s = rt.getState();
assert.equal(s.players[p2].hand.length, 1);
assert.equal(s.phase, "turn");

// 8. Check privacy + elimination to finish
snap = rt.snapshot();
assert.ok(!JSON.stringify(snap.public).includes("Тайные карты"), "public TV never renders secret hand section");

// Give p1 enough coins to Coup p2 and eliminate p2
rt.getState().players[p1].coins = 10;
rt.getState().turnIndex = 0;
rt.dispatch({ playerId: p1, type: "act", payload: "coup" });
rt.dispatch({ playerId: p1, type: "target", payload: p2 });
rt.dispatch({ playerId: p2, type: "lose_card", payload: 0 });
assert.equal(rt.getState().players[p2].hand.length, 0, "p2 eliminated");

// Eliminate p3 via two Coups
rt.getState().players[p1].coins = 14;
rt.getState().turnIndex = 0;
rt.dispatch({ playerId: p1, type: "act", payload: "coup" });
rt.dispatch({ playerId: p3, type: "lose_card", payload: 0 });
rt.getState().turnIndex = 0;
rt.dispatch({ playerId: p1, type: "act", payload: "coup" });
rt.dispatch({ playerId: p3, type: "lose_card", payload: 0 });

s = rt.getState();
assert.equal(s.phase, "finished");
assert.equal(s.winnerId, p1);

// Verify EN rendering in finished state too
rt.dispatch({ playerId: "host", type: "language", payload: "en" });
const finSnap = rt.snapshot();
assert.ok(JSON.stringify(finSnap.public).includes("Winner: Алиса!"), "English winner banner");
assert.ok(JSON.stringify(finSnap.players?.[p1]).includes("You won!"), "English winner prompt on phone");

console.log("coup smoke test passed!");
