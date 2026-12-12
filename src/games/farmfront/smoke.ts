import assert from 'node:assert/strict';
import type { Ctx, PlayerInfo } from '../../sdk/types.js';
import { RESOURCES, SPIES } from './cards.js';
import { active, adjacent, createState, onAction, onJoin, onLeave, points, possibleActions, totalResources, type State, type Region } from './rules.js';

function fixture(count = 3, initialSeed = 123): Ctx<State> {
  const players: PlayerInfo[] = Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `Игрок ${i}`, connected: true }));
  let seed = initialSeed;
  const ctx: Ctx<State> = { state: createState(), players, playerIds: players.map(p => p.id), playerCount: count, rng: () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, setTimer: () => 0, clearTimer: () => {}, sendTo: () => {}, broadcast: () => {}, log: () => {} };
  for (const player of players) onJoin(ctx, player);
  return ctx;
}
function doAction(ctx: Ctx<State>, pid: string, type: string, payload?: unknown): void {
  const match = possibleActions(ctx.state, pid).find(a => a.type === type && (payload === undefined || JSON.stringify(a.payload) === JSON.stringify(payload)));
  assert.ok(match, `Missing ${type} ${JSON.stringify(payload)} for ${pid} (${ctx.state.phase}, ${ctx.state.combat?.stage})`);
  onAction(ctx, { playerId: pid, type, payload: payload ?? match.payload });
}
function setup(count = 3): Ctx<State> {
  const ctx = fixture(count); doAction(ctx, 'p0', 'start');
  while (ctx.state.phase === 'setup') {
    const pid = active(ctx.state)!;
    // Use baseline mutation after the legitimate setup choice, keeping setup independent of asymmetric tests.
    doAction(ctx, pid, 'mutation'); ctx.state.players[pid].mutation = 'baseline'; for (const r of RESOURCES) ctx.state.players[pid].resources[r] = 0;
    doAction(ctx, pid, 'settle');
    while (ctx.state.setupBonus) doAction(ctx, pid, 'bonus', 'wood');
    doAction(ctx, pid, 'setupNext');
  }
  return ctx;
}
function emptyNear(s: State, pid: string): { from: Region; to: Region } {
  const from = s.regions.find(r => r.owner === pid)!;
  const to = s.regions.find(r => adjacent(from, r) && !r.owner)!;
  return { from, to };
}
function moveAll(ctx: Ctx<State>, pid: string, from: Region, to: Region): void {
  doAction(ctx, pid, 'menu', 'moveTarget'); doAction(ctx, pid, 'moveTarget', to.id);
  for (const h of [...from.herds]) doAction(ctx, pid, 'selectHerd', h.id);
  doAction(ctx, pid, 'moveCommit');
}
function finishBattle(ctx: Ctx<State>): void {
  let guard = 100;
  while (ctx.state.combat && guard-- > 0) {
    let handled = false;
    for (const pid of ctx.state.order) {
      const action = possibleActions(ctx.state, pid).find(a => ['combatRoll', 'combatDamage', 'combatContinue', 'combatEnd'].includes(a.type));
      if (action) { onAction(ctx, { playerId: pid, ...action }); handled = true; break; }
    }
    assert.ok(handled, `Combat stuck: ${ctx.state.combat?.stage}`);
  }
  assert.ok(guard > 0);
}

// Setup, real piece supply and deck conservation.
for (const count of [3, 4]) {
  const ctx = setup(count), s = ctx.state;
  assert.equal(s.regions.length, 25); assert.equal(s.deck.length, 24);
  for (const resource of RESOURCES) assert.equal(s.regions.filter(r => r.resource === resource).length, 5);
  assert.equal(s.regions.flatMap(r => r.herds).length, 2 * count + 1);
  assert.equal(s.order.reduce((n, id) => n + totalResources(s.players[id]), 0), count === 3 ? 1 : 3);
  assert.equal(points(s, active(s)!), 1);
}
assert.equal(Object.values(SPIES).reduce((n, c) => n + c.count, 0), 24);

// Unknown players, wrong turn, impossible amounts, forged menu/target, and duplicate move are inert.
{
  const ctx = setup(), s = ctx.state, pid = active(s)!, other = s.order.find(id => id !== pid)!;
  const before = JSON.stringify(s);
  onAction(ctx, { playerId: other, type: 'resources' });
  onAction(ctx, { playerId: '__proto__', type: 'start' });
  onAction(ctx, { playerId: pid, type: 'buy', payload: { what: 'armory', region: s.regions[0].id, cost: -10 } });
  onAction(ctx, { playerId: pid, type: 'menu', payload: 'payment' });
  onAction(ctx, { playerId: pid, type: 'moveTarget', payload: '999' });
  assert.equal(JSON.stringify(s), before);
  const { from, to } = emptyNear(s, pid); to.humans = 0; const ids = from.herds.map(h => h.id);
  moveAll(ctx, pid, from, to);
  assert.equal(to.herds.length, ids.length); assert.ok(to.herds.every(h => h.origin === from.id && h.acted));
  const moved = JSON.stringify(s); onAction(ctx, { playerId: pid, type: 'moveCommit' }); assert.equal(JSON.stringify(s), moved);
  doAction(ctx, pid, 'menu', 'moveTarget'); assert.equal(possibleActions(s, pid).filter(a => a.type === 'moveTarget').length, 0);
}

// Human combat damage remains simultaneous even when the last human dies in the roll.
{
  const ctx = setup(), s = ctx.state, pid = active(s)!, { from, to } = emptyNear(s, pid); to.humans = 1;
  ctx.rng = () => 0.99; moveAll(ctx, pid, from, to); assert.equal(to.humanRevealed, true); assert.equal(to.owner, null);
  finishBattle(ctx);
  assert.equal(to.humans, 0); assert.equal(to.owner, pid); assert.equal(to.herds.reduce((n, h) => n + h.hp, 0), 5);
  assert.equal(s.players[pid].conquest, 0);
}

// Production reaches all owners; doubles award twice; discard gates next turn.
{
  const ctx = setup(), s = ctx.state, pid = active(s)!, resource = s.regions.find(r => r.owner === pid)!.resource;
  ctx.rng = () => (RESOURCES.indexOf(resource) + 0.1) / 6;
  doAction(ctx, pid, 'resources'); doAction(ctx, pid, 'resourceRoll'); assert.equal(s.players[pid].resources[resource], 2);
  s.players[pid].resources.wood = 9;
  assert.ok(!possibleActions(s, pid).some(a => a.type === 'endTurn'));
  while (totalResources(s.players[pid]) > 7) doAction(ctx, pid, 'discard');
  doAction(ctx, pid, 'endTurn'); assert.notEqual(active(s), pid);
}

// Conquest destroys a building, awards permanent VP only outside turmoil, and respects simultaneous loss.
for (const turmoil of [false, true]) {
  const ctx = setup(), s = ctx.state, pid = active(s)!, defender = s.order.find(id => id !== pid)!, { from, to } = emptyNear(s, pid);
  to.humans = 0; to.owner = defender; to.building = 'barn'; to.turmoil = turmoil;
  to.herds = [{ id: 'defender', owner: defender, hp: 1, acted: false }]; s.startOwners[to.id] = defender;
  ctx.rng = () => 0.99; moveAll(ctx, pid, from, to); finishBattle(ctx);
  assert.equal(to.owner, pid); assert.equal(to.building, null); assert.equal(to.turmoil, true); assert.equal(s.players[pid].conquest, turmoil ? 0 : 1);
}
{
  const ctx = setup(), s = ctx.state, pid = active(s)!, defender = s.order.find(id => id !== pid)!, { from, to } = emptyNear(s, pid);
  from.herds = [from.herds[0]]; from.herds[0].hp = 1;
  to.humans = 0; to.owner = defender; to.building = 'barn'; to.herds = [{ id: 'defender', owner: defender, hp: 1, acted: false }]; s.startOwners[to.id] = defender;
  ctx.rng = () => 0.99; moveAll(ctx, pid, from, to); finishBattle(ctx);
  assert.equal(to.herds.length, 0); assert.equal(to.owner, defender); assert.equal(to.building, 'barn'); assert.equal(s.players[pid].conquest, 0);
}

// Adorable enters human regions peacefully and does not expose a hidden worker count publicly.
{
  const ctx = setup(), s = ctx.state, pid = active(s)!, { from, to } = emptyNear(s, pid); s.players[pid].mutation = 'adorable'; to.humans = 3;
  moveAll(ctx, pid, from, to); assert.equal(s.combat, null); assert.equal(to.humans, 3); assert.equal(to.owner, pid); assert.equal(to.humanRevealed, false);
}

// Lucky chooses resources; Parasitic receives adjacent opponents' production; Insecure forces a nuke.
{
  const ctx = setup(), s = ctx.state, pid = active(s)!, parasite = s.order.find(id => id !== pid)!, insecure = s.order.find(id => id !== pid && id !== parasite)!;
  s.players[pid].mutation = 'lucky'; s.players[parasite].mutation = 'parasitic'; s.players[insecure].mutation = 'insecure';
  const own = s.regions.find(r => r.owner === pid)!;
  const near = s.regions.find(r => adjacent(own, r) && !r.owner)!; near.owner = parasite; near.building = 'barn'; near.humans = 0;
  const before = s.players[parasite].resources[own.resource];
  doAction(ctx, pid, 'resources'); doAction(ctx, pid, 'resourceChoice', own.resource); doAction(ctx, pid, 'resourceChoice', own.resource);
  assert.ok(s.players[parasite].resources[own.resource] >= before + 2); assert.equal(s.insecure[0], insecure);
  assert.ok(possibleActions(s, insecure).some(a => a.type === 'freeNuke')); assert.equal(possibleActions(s, pid).length, 0);
  const tokens = s.players[insecure].nukes; doAction(ctx, insecure, 'freeNuke'); assert.equal(s.players[insecure].nukes, tokens);
}

// Zombie saves a lethally damaged attacker by retreating with one HP; no resurrection from nukes.
{
  const ctx = setup(), s = ctx.state, pid = active(s)!, { from, to } = emptyNear(s, pid);
  s.players[pid].mutation = 'zombie'; from.herds = [from.herds[0]]; from.herds[0].hp = 1; to.humans = 1;
  ctx.rng = () => 0.99; const id = from.herds[0].id; moveAll(ctx, pid, from, to); doAction(ctx, pid, 'combatRoll');
  doAction(ctx, pid, 'zombie', { herd: id, region: from.id }); doAction(ctx, pid, 'combatEnd');
  assert.equal(from.herds[0].hp, 1); assert.equal(to.herds.length, 0); assert.equal(to.owner, null);
}

// A defending zombie immediately owns its retreat region, including between damage choices.
{
  const ctx = setup(), s = ctx.state, pid = active(s)!, defender = s.order.find(id => id !== pid)!, { from, to } = emptyNear(s, pid);
  const escapes = s.regions.filter(r => adjacent(to, r) && !r.owner && r.id !== from.id);
  assert.ok(escapes.length >= 2);
  for (const r of escapes) r.humans = 0;
  s.players[defender].mutation = 'zombie'; to.owner = defender; to.humans = 0;
  to.herds = ['z1', 'z2'].map(id => ({ id, owner: defender, hp: 1 as const, acted: false }));
  ctx.rng = () => 0.99;
  moveAll(ctx, pid, from, to); doAction(ctx, pid, 'combatRoll'); doAction(ctx, defender, 'combatRoll');
  while (s.combat?.stage === 'damageA') doAction(ctx, pid, 'combatDamage');
  doAction(ctx, defender, 'zombie', { herd: 'z1', region: escapes[0].id });
  assert.equal(escapes[0].owner, defender);
  const retreats = possibleActions(s, defender).filter(a => a.type === 'zombie');
  assert.ok(retreats.length);
  assert.ok(retreats.every(a => (a.payload as { region: string }).region === escapes[0].id));
  doAction(ctx, defender, 'zombie', { herd: 'z2', region: escapes[0].id });
  finishBattle(ctx); assert.equal(escapes[0].herds.length, 2);
}

// Buildings pay costs once; armory upgrades free a barn; victory spies count privately.
{
  const ctx = setup(), s = ctx.state, pid = active(s)!, p = s.players[pid], r = s.regions.find(r => r.owner === pid)!;
  p.resources.weapons = 3; p.resources.plutonium = 2;
  doAction(ctx, pid, 'menu', 'build'); doAction(ctx, pid, 'buy', { what: 'armory', region: r.id });
  assert.equal(r.building, 'armory'); assert.equal(totalResources(p), 0); assert.equal(points(s, pid), 2);
  p.spies.push({ id: 'secret-vp', kind: 'capitalism', bought: s.turnNumber });
  assert.equal(points(s, pid), 2); assert.equal(points(s, pid, true), 3);
  p.conquest = 7; doAction(ctx, pid, 'menu', 'build'); assert.equal(s.winner, pid);
}

// Nuke defense window, immunity, retained buildings, spent-token scoring, and retaliation without trade.
{
  const ctx = setup(), s = ctx.state, pid = active(s)!, defender = s.order.find(id => id !== pid)!, { from, to } = emptyNear(s, pid);
  to.humans = 0; to.owner = defender; to.building = 'barn'; to.herds = [{ id: 'victim', owner: defender, hp: 2, acted: false }];
  s.players[pid].nukes = 1; s.nukiest = pid;
  doAction(ctx, pid, 'menu', 'nuke'); doAction(ctx, pid, 'launch', to.id);
  assert.equal(to.herds[0].hp, 2); assert.equal(possibleActions(s, pid).length, 0);
  doAction(ctx, defender, 'acceptNuke'); assert.equal(to.herds[0].hp, 1); assert.equal(to.building, 'barn'); assert.equal(s.players[pid].spentNukes, 1); assert.equal(s.nukiest, pid);
  assert.ok(!possibleActions(s, defender).some(a => a.type.includes('trade')));
  doAction(ctx, defender, 'retaliationEnd'); assert.equal(s.retaliation.length, 0); assert.equal(from.owner, pid);
  s.players[pid].nukes++; s.players[defender].mutation = 'radioactive';
  doAction(ctx, pid, 'menu', 'nuke'); doAction(ctx, pid, 'launch', to.id); doAction(ctx, defender, 'acceptNuke'); assert.equal(to.herds[0].hp, 1);
}

// Purchased spies cannot be used in their purchase turn; finite deck is not recycled.
{
  const ctx = setup(), s = ctx.state, pid = active(s)!, p = s.players[pid];
  s.deck = ['thievery']; p.resources.wood = 1; p.resources.wheat = 1;
  doAction(ctx, pid, 'menu', 'build'); doAction(ctx, pid, 'buy', { what: 'spy' });
  assert.equal(s.deck.length, 0); doAction(ctx, pid, 'menu', 'spies');
  assert.ok(!possibleActions(s, pid).some(a => a.type === 'resourceSpy'));
  s.turnNumber++; doAction(ctx, pid, 'resourceSpy', { card: p.spies[0].id, resource: 'weapons' });
  assert.equal(p.resources.weapons, 3); assert.equal(p.spies.length, 0); assert.deepEqual(s.discard, ['thievery']);
}

// Deranged payment is chosen resource by resource and charges the mandatory surcharge.
{
  const ctx = setup(), s = ctx.state, pid = active(s)!, p = s.players[pid]; p.mutation = 'deranged'; p.resources.brick = 3;
  doAction(ctx, pid, 'menu', 'build'); doAction(ctx, pid, 'buy', { what: 'spy' });
  for (let i = 0; i < 3; i++) doAction(ctx, pid, 'paymentAdd', 'brick'); doAction(ctx, pid, 'paymentCommit');
  assert.equal(p.resources.brick, 0); assert.equal(p.spies.length, 1);
}

// Leaving/rejoining never exposes a second player's identity or resets running state.
{
  const ctx = setup(), before = JSON.stringify(ctx.state.regions);
  onLeave(ctx, 'p0'); onJoin(ctx, ctx.players[0]); assert.equal(ctx.state.players.p0.connected, true); assert.equal(JSON.stringify(ctx.state.regions), before);
  onJoin(ctx, { id: 'late', name: 'Late', connected: true }); assert.ok(!ctx.state.players.late);
}
{
  const ctx = fixture(); onLeave(ctx, 'p0'); onJoin(ctx, { id: 'new', name: 'New', connected: true }); onJoin(ctx, ctx.players[0]);
  assert.equal(new Set(ctx.state.order.map(id => ctx.state.players[id].species)).size, 4);
}

// Off-turn negotiated quantities are atomic, finite, and cannot be replayed.
{
  const ctx = setup(), s = ctx.state, [giver, receiver] = s.order.filter(id => id !== active(s));
  s.players[giver].resources.wood = 5; s.players[receiver].resources.brick = 4;
  doAction(ctx, giver, 'menu', 'tradeGive'); doAction(ctx, giver, 'tradeGive', 'wood'); doAction(ctx, giver, 'tradeWant', 'brick');
  doAction(ctx, giver, 'tradeGiveMore'); doAction(ctx, giver, 'tradeGiveMore'); doAction(ctx, giver, 'tradeWantMore');
  doAction(ctx, giver, 'tradePartner'); doAction(ctx, giver, 'tradeOffer', receiver);
  const id = s.offers[0].id; doAction(ctx, receiver, 'tradeAccept', id);
  assert.equal(s.players[giver].resources.wood, 2); assert.equal(s.players[giver].resources.brick, 2); assert.equal(s.players[receiver].resources.brick, 2);
  const before = JSON.stringify(s); onAction(ctx, { playerId: receiver, type: 'tradeAccept', payload: id }); assert.equal(JSON.stringify(s), before);
}
// Trade controls must not act as an oracle for another player's hidden resource types.
{
  const ctx = setup(), s = ctx.state, [giver, receiver] = s.order.filter(id => id !== active(s));
  s.players[giver].resources.wood = 2; s.players[receiver].resources.brick = 4;
  doAction(ctx, giver, 'menu', 'tradeGive'); doAction(ctx, giver, 'tradeGive', 'wood'); doAction(ctx, giver, 'tradeWant', 'brick');
  const before = JSON.stringify(possibleActions(s, giver));
  s.players[receiver].resources.brick = 0; s.players[receiver].resources.weapons += 4;
  assert.equal(JSON.stringify(possibleActions(s, giver)), before);
  doAction(ctx, giver, 'tradePartner'); assert.ok(possibleActions(s, giver).some(a => a.type === 'tradeOffer' && a.payload === receiver));
}
console.log('Farmfront smoke OK: setup, moves, combat, production, buildings, spies, mutations, nukes, validation.');

// Explore legal action sequences across seeds without injecting resources or pieces.
// These runs check invariants and decision availability, not whether a random strategy wins.
{
  let decisions = 0;
  const mutations = new Set<string>(), commands = new Set<string>();
  for (let seed = 1; seed <= 24; seed++) {
    const ctx = fixture(seed % 2 ? 3 : 4, seed), s = ctx.state;
    let chooser = seed * 7919;
    const pick = (length: number): number => { chooser = (chooser * 1664525 + 1013904223) >>> 0; return Math.floor(chooser / 4294967296 * length); };
    doAction(ctx, 'p0', 'start');
    for (let step = 0; step < 1200 && s.phase !== 'finished'; step++) {
      const available = s.order.flatMap(pid => possibleActions(s, pid).filter(a => !a.disabled).map(a => ({ playerId: pid, ...a })));
      assert.ok(available.length, `No decisions: seed=${seed} step=${step} phase=${s.phase}`);
      // Reactions may belong to a defender. Prefer them to optional combat-card menus.
      const reactions = available.filter(a => /^(combat|retreat|zombie|acceptNuke|pocketDamage|retaliationEnd|freeNuke|blackmailTake|blackmailEnd)/.test(a.type));
      const current = available.filter(a => a.playerId === active(s));
      const candidates = reactions.length ? reactions : current.length ? current : available;
      const chosen = candidates[pick(candidates.length)];
      commands.add(chosen.type); onAction(ctx, chosen); decisions++;
      for (const p of Object.values(s.players)) {
        if (p.mutation) mutations.add(p.mutation);
        for (const amount of Object.values(p.resources)) assert.ok(Number.isSafeInteger(amount) && amount >= 0, `Invalid resources seed=${seed}`);
        assert.ok(p.nukes >= p.spentNukes && p.spentNukes >= 0);
        assert.ok(s.regions.flatMap(r => r.herds).filter(h => h.owner === p.id).length <= 12);
      }
      const herdIds = s.regions.flatMap(r => r.herds.map(h => h.id));
      assert.equal(new Set(herdIds).size, herdIds.length, `Duplicate herd seed=${seed}`);
      for (const r of s.regions) {
        assert.ok(Number.isSafeInteger(r.humans) && r.humans >= 0);
        for (const h of r.herds) assert.ok((h.hp === 1 || h.hp === 2) && s.players[h.owner]);
      }
      assert.equal(s.deck.length + s.discard.length + Object.values(s.players).reduce((n, p) => n + p.spies.length, 0), 24, `Spy conservation seed=${seed}`);
    }
  }
  assert.equal(mutations.size, 11, 'Seeded exploration must exercise every mutation');
  console.log(`Farmfront seeded invariants OK: ${decisions} decisions, 24 seeds, ${mutations.size} mutations, ${commands.size} command types.`);
}

// A complete seeded game uses only advertised legal commands, including gifts, purchases,
// combat and normal production. Other factions cooperate economically with the first player.
{
  const ctx = fixture(4), s = ctx.state; doAction(ctx, 'p0', 'start');
  const leader = s.order[0];
  while (s.phase === 'setup') {
    const pid = active(s)!;
    const ranking = ['blueBlooded', 'adorable', 'regenerative', 'intelligent', 'parasitic', 'lucky', 'zombie', 'flying', 'radioactive', 'insecure', 'deranged'];
    const choice = ranking.find(m => s.players[pid].mutationChoices.includes(m))!;
    doAction(ctx, pid, 'mutation', choice); doAction(ctx, pid, 'settle');
    while (s.setupBonus) doAction(ctx, pid, 'bonus', 'brick'); doAction(ctx, pid, 'setupNext');
  }
  let steps = 0, checked = new Set<string>(), lastPhase = '', lastTurn = -1;
  while (s.phase !== 'finished' && steps++ < 20000) {
    const pid = active(s)!;
    if (lastTurn !== s.turnNumber || lastPhase !== s.phase) { checked = new Set(); lastTurn = s.turnNumber; lastPhase = s.phase; }
    // Trade only in normal decision windows, never during a nuke or combat.
    if (pid !== leader && !s.combat && !s.nuke && !s.retaliation.length && !s.insecure.length && !s.blackmail && !['setup', 'preparation'].includes(s.phase)) {
      for (const donor of s.order.filter(id => id !== pid && id !== leader)) for (const res of RESOURCES) {
        if (!s.players[donor].resources[res]) continue;
        if (s.ui[donor].menu !== 'main') doAction(ctx, donor, 'menu', 'main');
        doAction(ctx, donor, 'menu', 'tradeGive'); doAction(ctx, donor, 'tradeGive', res);
        doAction(ctx, donor, 'tradeWant', RESOURCES.find(r => r !== res)!);
        while (possibleActions(s, donor).some(a => a.type === 'tradeGiveMore')) doAction(ctx, donor, 'tradeGiveMore');
        doAction(ctx, donor, 'tradeWantLess'); doAction(ctx, donor, 'tradePartner'); doAction(ctx, donor, 'tradeOffer', leader); doAction(ctx, leader, 'tradeAccept');
      }
    }
    let owner = pid, options = possibleActions(s, owner);
    // Reactions and defending-side combat prompts have priority.
    if (s.nuke) owner = s.nuke.defender ?? s.nuke.attacker;
    else if (s.retaliation.length && !s.combat) owner = s.retaliation.at(-1)!.pid;
    else if (s.insecure.length && !s.combat) owner = s.insecure[0];
    else if (s.blackmail) owner = s.blackmail.pid;
    else if (s.combat) {
      owner = s.order.find(id => possibleActions(s, id).some(a => ['combatRoll', 'combatDamage', 'combatContinue', 'combatEnd', 'zombie'].includes(a.type))) ?? pid;
    }
    options = possibleActions(s, owner);
    let chosen = options.find(a => a.type === 'regenerate');
    if (!chosen && s.combat) {
      chosen = options.find(a => a.type === 'zombie') ?? options.find(a => a.type === 'combatDamage' && s.regions.flatMap(r => r.herds).some(h => h.id === a.payload && h.hp === 2)) ?? options.find(a => ['combatDamage', 'combatRoll', 'combatContinue', 'combatEnd'].includes(a.type));
    }
    if (!chosen) chosen = options.find(a => ['acceptNuke', 'pocketDamage', 'retaliationEnd', 'freeNuke', 'blackmailEnd'].includes(a.type));
    if (!chosen && s.phase === 'preparation') chosen = options.find(a => ['spawn', 'prepared'].includes(a.type));
    if (!chosen && s.phase === 'resources') chosen = options.find(a => a.type === 'resourceRoll') ?? options.find(a => a.type === 'resourceChoice' && a.payload === s.regions.find(r => r.owner === leader)?.resource) ?? options.find(a => a.type === 'resourceChoice');
    if (!chosen && owner !== leader) chosen = options.find(a => a.type === 'resources' || a.type === 'endTurn') ?? options.find(a => a.type === 'discard');
    if (!chosen && owner === leader) {
      const menu = s.ui[leader].menu;
      if (menu === 'build') {
        chosen = options.find(a => a.type === 'buy' && ['barn', 'armory'].includes((a.payload as { what: string }).what))
          ?? options.find(a => a.type === 'buy' && (a.payload as { what: string }).what === 'nuke' && s.nukiest !== leader)
          ?? options.find(a => a.type === 'buy' && (a.payload as { what: string }).what === 'spy');
        if (chosen) checked.delete('build');
      } else if (menu === 'payment') chosen = options.find(a => a.type === 'paymentCommit') ?? options.find(a => a.type === 'paymentWild') ?? options.find(a => a.type === 'paymentAdd');
      else if (menu === 'bank') {
        const p = s.players[leader];
        const scarce = [...RESOURCES].sort((a, b) => p.resources[a] - p.resources[b])[0];
        chosen = options.find(a => a.type === 'bank' && (a.payload as { want: string }).want === scarce);
        if (chosen) { checked.delete('build'); checked.delete('bank'); }
      } else if (menu === 'moveTarget') {
        chosen = options.find(a => a.type === 'moveTarget' && (() => {
          const to = s.regions.find(r => r.id === a.payload)!;
          const ready = s.regions.filter(r => adjacent(r, to)).flatMap(r => r.herds.filter(h => h.owner === leader && !h.acted));
          return !to.owner && ready.length >= 3;
        })());
      } else if (menu === 'moveHerds') chosen = options.find(a => a.type === 'selectHerd' && !s.ui[leader].selected.includes(a.payload as string)) ?? options.find(a => a.type === 'moveCommit');
      else if (menu === 'main') {
        chosen = options.find(a => a.type === 'heal');
        for (const task of ['build', 'bank', 'moveTarget']) if (!chosen && !checked.has(task)) { const candidate = options.find(a => a.type === 'menu' && a.payload === task); if (candidate) { chosen = candidate; checked.add(task); } }
        if (!chosen) chosen = options.find(a => a.type === 'resources' || a.type === 'endTurn') ?? options.find(a => a.type === 'discard');
      }
      if (!chosen) chosen = options.find(a => a.type === 'menu' && a.payload === 'main');
    }
    assert.ok(chosen, `Bot stuck ${s.phase} ${s.ui[owner].menu} ${s.combat?.stage}`);
    onAction(ctx, { playerId: owner, ...chosen });
  }
  assert.equal(s.phase, 'finished', `Bot exceeded ${steps} steps at turn ${s.turnNumber}, VP ${points(s, leader, true)}`);
  assert.equal(s.winner, leader); assert.ok(points(s, leader, true) >= 10);
  console.log(`Farmfront full legal playthrough OK: ${steps} decisions, ${s.turnNumber} turns, ${points(s, leader, true)} VP.`);
}

// Language switch affects possibleActions labels while defaulting to ru.
{
  const ctx = fixture(3);
  assert.equal(ctx.state.language, 'ru');
  assert.ok(possibleActions(ctx.state, 'p0').some(a => a.label === 'Начать партию'));
  ctx.state.language = 'en';
  assert.ok(possibleActions(ctx.state, 'p0').some(a => a.label === 'Start game'));
}



