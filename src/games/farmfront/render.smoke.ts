import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import type { GameRuntime } from '../../sdk/runtime.js';
import type { SceneNode } from '../../sdk/types.js';
import type { State } from './rules.js';
import { MUTATIONS, SPIES } from './cards.js';

const bundle = readFileSync('android/app/src/main/assets/games/farmfront/bundle.js', 'utf8');
assert.ok(Buffer.byteLength(bundle) < 10 * 1024 * 1024, 'download fits the Android catalog limit');
const sandbox = vm.createContext({ console });
vm.runInContext(bundle, sandbox);
const runtime = vm.runInContext('__createRuntime(741)', sandbox) as GameRuntime<State>;
const assets = vm.runInContext('__gameAssets', sandbox) as Record<string, string>;
const metadata = vm.runInContext('__gameMeta', sandbox) as { id: string; minPlayers: number; maxPlayers: number };
assert.equal(metadata.id, 'farmfront'); assert.equal(metadata.minPlayers, 3); assert.equal(metadata.maxPlayers, 4);
const ids = ['Аня', 'Борис', 'Вера', 'Глеб'].map(name => runtime.addPlayer(name));
const walk = (node: SceneNode): SceneNode[] => [node, ...('children' in node ? (node.children ?? []).flatMap(walk) : [])];
const textOf = (node: SceneNode) => walk(node).filter(n => n.kind === 'text' || n.kind === 'button').map(n => n.kind === 'text' ? n.text : n.kind === 'button' ? n.label : '').join('\n');
for (let i = 0; i < 40; i++) {
  const snapshot = runtime.snapshot();
  let acted = false;
  for (const pid of ids) {
    const a = walk(snapshot.players![pid]!).find(n => n.kind === 'button' && ['start', 'mutation', 'settle', 'bonus', 'setupNext', 'prepared'].includes(n.action) && !n.disabled);
    if (a?.kind === 'button') { runtime.dispatch({ playerId: pid, type: a.action, payload: a.payload }); acted = true; break; }
  }
  if (!acted) break;
}
const s = runtime.getState();
assert.equal(s.phase, 'actions', 'four players can complete setup via rendered controls');
assert.equal(s.regions.length, 25);
const initial = runtime.snapshot();
for (const scene of [initial.public, ...Object.values(initial.players!)]) {
  for (const node of walk(scene!)) if (node.kind === 'image') {
    assert.ok(assets[node.asset]?.startsWith('data:image/'), `missing bundled image ${node.asset}`);
    assert.ok(node.width > 0 && node.height > 0);
    if (node.crop) { assert.ok(node.crop.x >= 0 && node.crop.y >= 0); assert.ok(node.crop.x + node.crop.width <= 1 && node.crop.y + node.crop.height <= 1); }
    if (node.asset === 'surfaces') assert.equal(node.fit, 'fill', 'paper and table fill explicit bounds');
  }
}
const pid = s.order[0], other = s.order[1];
s.players[pid].spies.push({ id: 'private-test-card', kind: 'blackmail', bought: -1 });
let snapshot = runtime.snapshot();
assert.ok(textOf(snapshot.players![pid]!).includes('Шантаж'), 'owner sees card');
assert.ok(!textOf(snapshot.public).includes('Шантаж'), 'public does not see hidden card');
assert.ok(!textOf(snapshot.players![other]!).includes('Шантаж'), 'other player does not see card');
const neutral = s.regions.find(r => !r.owner && r.humans)!;
const publicBefore = JSON.stringify(snapshot.public);
neutral.humans = neutral.humans === 1 ? 3 : 1;
assert.equal(JSON.stringify(runtime.snapshot().public), publicBefore, 'hidden human count cannot be inferred from public scene');
const own = s.regions.find(r => r.owner === pid)!;
s.players[pid].mutation = 'adorable'; own.humans = 2; own.humanRevealed = false;
snapshot = runtime.snapshot();
assert.ok(textOf(snapshot.players![pid]!).includes(`Регион ${own.id}: 2 чел.`), 'Adorable can inspect own hidden allies');
assert.ok(!textOf(snapshot.players![other]!).includes(`Регион ${own.id}: 2 чел.`));
s.dice = ['Атака: gun · farmer', 'Защита: blank'];
assert.ok(textOf(runtime.snapshot().players![pid]!).includes('Атака: ⚔ · ♟'), 'combat results visible');
const before = JSON.stringify(s);
runtime.dispatch({ playerId: 'intruder', type: 'buy', payload: { what: 'nuke' } });
assert.equal(JSON.stringify(s), before);
runtime.dispatch({ playerId: pid, type: 'fr-tab', payload: 'cards' });
assert.ok(textOf(runtime.snapshot().players![pid]!).includes('КАРТОЧКИ ИГРЫ'));
assert.ok(!textOf(runtime.snapshot().players![other]!).includes('КАРТОЧКИ ИГРЫ'), 'private navigation independent');
const galleryTexts: string[] = [];
let illustratedCards = 0;
{
  const scene = runtime.snapshot().players![pid]!;
  const decks = walk(scene).filter(n => n.kind === 'card-deck');
  assert.equal(decks.length, 1, 'gallery uses one compact swipe deck');
  assert.equal(decks[0].children?.length, 22, 'all cards available without server pagination');
  galleryTexts.push(textOf(scene));
  for (const node of walk(scene)) {
    if (node.kind === 'text') assert.ok(!node.text.includes('\n'), 'phone card prose uses natural wrapping');
    if (node.kind === 'row') assert.ok(!walk(node).some(child => child.kind === 'image' && child.asset === 'cards'), 'illustrated cards do not squeeze copy beside a portrait');
    if (node.kind === 'column' && node.children?.[1]?.kind === 'image' && node.children[1].asset === 'cards') {
      illustratedCards++;
      assert.equal(node.children[1].width, 100, 'compact portrait leaves room for text');
      assert.equal(node.children[0].kind, 'text', 'heading visible at the top of overlapping cards');
      assert.ok(node.children.some(child => child.kind === 'text' && child.size === 'm' && [...Object.values(SPIES), ...Object.values(MUTATIONS)].some(card => card.text === child.text)), 'complete card description remains naturally wrapping body text');
    }
  }
}
assert.equal(illustratedCards, Object.keys(SPIES).length + Object.keys(MUTATIONS).length);
for (const card of [...Object.values(SPIES), ...Object.values(MUTATIONS)]) {
  assert.ok(galleryTexts.some(value => value.includes(card.name) && value.includes(card.text)), `full card preserved: ${card.name}`);
}
runtime.dispatch({ playerId: pid, type: 'fr-tab', payload: 'help' });
for (const node of walk(runtime.snapshot().players![pid]!)) {
  if (node.kind === 'text') assert.ok(!node.text.includes('\n'), 'phone help wraps to available width');
  assert.notEqual(node.kind, 'stack', 'rules flow without fixed decorative panels');
}
console.log('farmfront bundle/render smoke: metadata, assets, setup controls, privacy, dice, stacked cards and natural text wrapping passed');

// TV lobby controls add legal seats without creating fake phone connections.
{
  const r = vm.runInContext('__createRuntime(913)', sandbox) as GameRuntime<State & { botIds: string[] }>;
  const owner = r.addPlayer('Человек');
  assert.ok(walk(r.snapshot().public).some(n => n.kind === 'button' && n.action === 'fr-add-bot' && !n.disabled));
  assert.ok(!walk(r.snapshot().players![owner]!).some(n => n.kind === 'button' && n.action === 'fr-add-bot'), 'bot control lives on TV');
  r.dispatch({ playerId: 'intruder', type: 'fr-add-bot' });
  assert.equal(r.getState().botIds.length, 0);
  r.dispatch({ playerId: owner, type: 'fr-add-bot' });
  r.dispatch({ playerId: owner, type: 'fr-add-bot' });
  r.tick(5000);
  assert.equal(r.snapshot().lobby, true, 'bots never start the game automatically');
  assert.equal(r.getState().order.length, 3);
  assert.equal(Object.keys(r.snapshot().players!).length, 1, 'no bot private hand sent as a phone scene');
  r.dispatch({ playerId: owner, type: 'fr-add-bot' });
  r.dispatch({ playerId: owner, type: 'fr-add-bot' });
  assert.equal(r.getState().order.length, 4, 'room capacity respected');
  r.dispatch({ playerId: owner, type: 'start' });
  assert.equal(r.snapshot().lobby, false);
  const count = r.getState().order.length;
  r.dispatch({ playerId: owner, type: 'fr-add-bot' });
  assert.equal(r.getState().order.length, count, 'cannot add a bot after start');
  console.log('Farmfront TV bot controls: ownership, capacity, manual start and private scenes OK');
}

// Language switch in lobby (host and phone)
{
  const lr = vm.runInContext('__createRuntime(914)', sandbox) as GameRuntime<State>;
  const owner = lr.addPlayer('Alice');
  assert.equal(lr.getState().language, 'ru');
  assert.equal((lr.snapshot().players![owner] as { key?: string }).key, 'language:ru');
  lr.dispatch({ playerId: 'host', type: 'language', payload: 'en' });
  assert.equal(lr.getState().language, 'en');
  const snap = lr.snapshot();
  assert.equal((snap.players![owner] as { key?: string }).key, 'language:en');
  assert.ok(textOf(snap.public).includes('Start game'));
  assert.ok(textOf(snap.players![owner]!).includes('GATHER 3–4 PLAYERS'));
  lr.dispatch({ playerId: owner, type: 'language', payload: 'ru' });
  assert.equal(lr.getState().language, 'ru');
  assert.equal((lr.snapshot().players![owner] as { key?: string }).key, 'language:ru');
}

