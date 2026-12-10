import assert from 'node:assert/strict';
import type { Ctx, PlayerInfo } from '../../sdk/types.js';
import { createBotMemory, stepBots } from './bots.js';
import { active, createState, onAction, onJoin, type State } from './rules.js';

function fixture(seed: number): Ctx<State> {
  const players: PlayerInfo[] = [0, 1, 2].map(i => ({ id: `b${i}`, name: `Бот ${i}`, connected: true }));
  const ctx: Ctx<State> = { state: createState(), players, playerIds: players.map(p => p.id), playerCount: 3,
    rng: () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; },
    setTimer: () => 0, clearTimer: () => {}, sendTo: () => {}, broadcast: () => {}, log: () => {} };
  for (const p of players) onJoin(ctx, p);
  return ctx;
}
for (const seed of [1, 7, 42, 123, 2026, 999]) {
  const ctx = fixture(seed), memory = createBotMemory();
  const lobby = JSON.stringify(ctx.state);
  stepBots(ctx, ctx.playerIds, memory);
  assert.equal(JSON.stringify(ctx.state), lobby, 'Bots must not start the lobby');
  onAction(ctx, { playerId: 'b0', type: 'start' });
  const human = active(ctx.state)!;
  const waiting = JSON.stringify(ctx.state);
  for (let i = 0; i < 10; i++) stepBots(ctx, ctx.playerIds.filter(id => id !== human), memory);
  assert.equal(JSON.stringify(ctx.state), waiting, 'A human setup decision must wait');
  let steps = 0;
  while (ctx.state.phase !== 'finished' && steps++ < 30000) {
    const before = JSON.stringify(ctx.state);
    stepBots(ctx, ctx.playerIds, memory);
    assert.notEqual(JSON.stringify(ctx.state), before, `Stuck seed ${seed}: ${ctx.state.phase} ${ctx.state.combat?.stage} ${JSON.stringify(ctx.state.ui)}`);
    for (const p of Object.values(ctx.state.players)) assert.ok(Object.values(p.resources).every(n => n >= 0));
  }
  assert.equal(ctx.state.phase, 'finished', `Seed ${seed} exceeded decision budget`);
  console.log(`Bots seed ${seed}: winner ${ctx.state.winner}, ${steps} decisions, ${ctx.state.turnNumber} turns`);
}
// The active bot must not cycle its combat menu while a human defender owes a response.
{
  const ctx = fixture(8), memory = createBotMemory();
  onAction(ctx, { playerId: 'b0', type: 'start' });
  while (ctx.state.phase === 'setup') stepBots(ctx, ctx.playerIds, memory);
  const s = ctx.state, bot = active(s)!, human = s.order.find(id => id !== bot)!;
  const region = s.regions.find(r => r.owner === human)!;
  for (const stage of ['before', 'damageD', 'retreatD', 'after'] as const) {
    s.players[bot].mutation = 'baseline';
    s.combat = { region: region.id, attacker: bot, defender: human, stage, damageA: 0, damageD: 1, healed: [], ready: [bot], rounds: 1, origins: {} };
    const before = JSON.stringify(s);
    for (let i = 0; i < 5; i++) stepBots(ctx, [bot], memory);
    assert.equal(JSON.stringify(s), before, `Must wait for human combat ${stage}`);
  }
  s.combat = null;
  for (const reaction of ['nuke', 'blackmail', 'insecure', 'retaliation'] as const) {
    s.nuke = reaction === 'nuke' ? { region: region.id, attacker: bot, defender: human, pocket: false, stage: 'defend', damage: 0 } : null;
    s.blackmail = reaction === 'blackmail' ? { pid: human, target: bot, left: 3 } : null;
    s.insecure = reaction === 'insecure' ? [human] : [];
    s.retaliation = reaction === 'retaliation' ? [{ pid: human, region: region.id, attacker: bot }] : [];
    const before = JSON.stringify(s);
    stepBots(ctx, [bot], memory);
    assert.equal(JSON.stringify(s), before, `Must wait for human ${reaction}`);
  }
}
console.log('Farms bots: autonomous games finish; lobby, human turns and mandatory reactions wait.');
