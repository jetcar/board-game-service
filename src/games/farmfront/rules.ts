import type { Ctx, PlayerAction, PlayerInfo } from '../../sdk/types.js';
import { COSTS, MUTATIONS, RESOURCES, RESOURCE_LABELS, RESOURCE_LABELS_EN, SPECIES, SPIES, type Resource } from './cards.js';

export interface Herd { id: string; owner: string; hp: 1 | 2; acted: boolean; origin?: string }
export interface Region { id: string; q: number; r: number; resource: Resource; starting: boolean; owner: string | null; building: 'barn' | 'armory' | null; herds: Herd[]; humans: number; humanRevealed: boolean; turmoil: boolean }
export interface Spy { id: string; kind: string; bought: number }
export interface Player { id: string; name: string; species: string; color: string; resources: Record<Resource, number>; spies: Spy[]; mutation: string | null; mutationChoices: string[]; conquest: number; nukes: number; spentNukes: number; eliminated: boolean; connected: boolean }
export interface Combat { region: string; attacker: string; defender: string | null; stage: 'before' | 'damageA' | 'damageD' | 'retreatA' | 'retreatD' | 'after'; damageA: number; damageD: number; healed: string[]; ready: string[]; rounds: number; origins: Record<string, number> }
export interface Nuke { region: string; attacker: string; defender: string | null; pocket: boolean; stage: 'defend' | 'damage'; damage: number }
export interface UI { menu: string; selected: string[]; target?: string; card?: string; payment?: Partial<Record<Resource, number>>; purchase?: string; region?: string; tradeGive?: Resource; tradeWant?: Resource; tradeGiveCount?: number; tradeWantCount?: number }
export interface State {
  language: 'ru' | 'en';
  phase: 'lobby' | 'setup' | 'preparation' | 'actions' | 'resources' | 'discard' | 'finished';
  players: Record<string, Player>; order: string[]; turn: number; turnNumber: number; regions: Region[];
  combat: Combat | null; nuke: Nuke | null; retaliation: { pid: string; region: string; attacker: string }[];
  winner: string | null; log: string[]; dice: string[]; deck: string[]; discard: string[]; nukiest: string | null;
  ui: Record<string, UI>; serial: number; attacked: string[]; nuked: string[]; startOwners: Record<string, string | null>;
  setupBonus: number; production: (Resource | '?')[]; chosen: Resource[]; insecure: string[];
  offers: { id: string; from: string; to: string; give: Resource; want: Resource; giveCount: number; wantCount: number }[];
  blackmail: { pid: string; target: string; left: number } | null;
  spawn: string[];
  humanReserve: number[];
}
export interface ActionDescriptor { label: string; type: string; payload?: unknown; disabled?: boolean }
const emptyResources = (): Record<Resource, number> => ({ wood: 0, brick: 0, wheat: 0, plutonium: 0, weapons: 0 });
export function createState(): State { return { language: 'ru', phase: 'lobby', players: {}, order: [], turn: 0, turnNumber: 0, regions: [], combat: null, nuke: null, retaliation: [], winner: null, log: [], dice: [], deck: [], discard: [], nukiest: null, ui: {}, serial: 0, attacked: [], nuked: [], startOwners: {}, setupBonus: 0, production: [], chosen: [], insecure: [], offers: [], blackmail: null, spawn: [], humanReserve: [] }; }
export const tr = (s: Pick<State, 'language'>, ru: string, en: string): string => (s.language === 'en' ? en : ru);
const resLabel = (s: Pick<State, 'language'>, r: Resource): string => (s.language === 'en' ? RESOURCE_LABELS_EN[r] : RESOURCE_LABELS[r]);
const spyName = (s: Pick<State, 'language'>, kind: string): string => (s.language === 'en' ? SPIES[kind]?.enName ?? kind : SPIES[kind]?.name ?? kind);
const mutName = (s: Pick<State, 'language'>, m: string): string => (s.language === 'en' ? MUTATIONS[m]?.enName ?? m : MUTATIONS[m]?.name ?? m);
const mutText = (s: Pick<State, 'language'>, m: string): string => (s.language === 'en' ? MUTATIONS[m]?.enText ?? '' : MUTATIONS[m]?.text ?? '');
const specName = (s: Pick<State, 'language'>, id: string): string => { const sp = SPECIES.find(x => x.id === id); return sp ? (s.language === 'en' ? sp.en : sp.name) : id; };
export const active = (s: State): string | null => s.order[s.turn] ?? null;
export const totalResources = (p: Player): number => RESOURCES.reduce((n, r) => n + p.resources[r], 0);
export function adjacent(a: Region, b: Region): boolean { const q = a.q - b.q, r = a.r - b.r; return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) === 1; }
const region = (s: State, id: string): Region => s.regions.find(r => r.id === id)!;
const herds = (s: State, pid: string): Herd[] => s.regions.flatMap(r => r.herds.filter(h => h.owner === pid));
const owned = (s: State, pid: string): Region[] => s.regions.filter(r => r.owner === pid);
const mutation = (s: State, pid: string | null, m: string): boolean => !!pid && s.players[pid]?.mutation === m;
const armories = (s: State, pid: string | null): number => pid ? owned(s, pid).filter(r => r.building === 'armory').length : 0;
const note = (s: State, text: string): void => { s.log.push(text); if (s.log.length > 18) s.log.shift(); };
const resetUI = (s: State, pid: string): void => { s.ui[pid] = { menu: 'main', selected: [] }; };
const sync = (s: State): void => { for (const r of s.regions) if (!r.building && r.id !== s.combat?.region) r.owner = r.herds[0]?.owner ?? null; };
export function points(s: State, pid: string, includeHidden = false): number { const p = s.players[pid]; if (!p) return 0; return p.conquest + owned(s, pid).reduce((n, r) => n + (r.building === 'armory' ? 2 : r.building ? 1 : 0), 0) + Number(s.nukiest === pid) + (includeHidden ? p.spies.filter(c => SPIES[c.kind].vp).length : 0); }
function checkWinner(s: State): void {
  if (s.phase === 'lobby' || s.phase === 'setup') return;
  for (const pid of s.order) if (points(s, pid, true) >= 10) { s.winner = pid; s.phase = 'finished'; note(s, tr(s, `${s.players[pid].name} побеждает: ${points(s, pid, true)} очков!`, `${s.players[pid].name} wins with ${points(s, pid, true)} VP!`)); return; }
  if (s.combat || s.nuke || s.retaliation.length) return;
  for (const pid of s.order) s.players[pid].eliminated = !owned(s, pid).length;
  const remaining = s.order.filter(pid => !s.players[pid].eliminated);
  if (!remaining.length) { s.phase = 'finished'; note(s, tr(s, 'Все фракции уничтожены. Ничья.', 'All factions eliminated. Draw.')); }
  else if (remaining.length === 1) { s.winner = remaining[0]; s.phase = 'finished'; note(s, tr(s, 'На поле осталась одна фракция.', 'Only one faction remains on the board.')); }
  else if (remaining.length > 1 && s.players[active(s)!].eliminated) { do { s.turn = (s.turn + 1) % s.order.length; } while (s.players[active(s)!].eliminated); beginTurn(s); }
}
function shuffle<T>(items: T[], rng: () => number): T[] { const result = [...items]; for (let i = result.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [result[i], result[j]] = [result[j], result[i]]; } return result; }
function addHerd(s: State, pid: string, r: Region): void { if (herds(s, pid).length < 12) r.herds.push({ id: `h${++s.serial}`, owner: pid, hp: 2, acted: false }); }
export function onJoin(ctx: Ctx<State>, p: PlayerInfo): void {
  const s = ctx.state;
  if (Object.hasOwn(s.players, p.id)) {
    s.players[p.id].connected = true; s.players[p.id].name = p.name;
    if (s.phase === 'lobby' && !s.order.includes(p.id) && s.order.length < 4) {
      if (s.order.some(id => s.players[id].species === s.players[p.id].species)) {
        const sp = SPECIES.find(sp => !s.order.some(id => s.players[id].species === sp.id))!;
        s.players[p.id].species = sp.id; s.players[p.id].color = sp.color;
      }
      s.order.push(p.id);
    }
    return;
  }
  if (s.phase !== 'lobby' || s.order.length >= 4 || ['__proto__', 'constructor', 'prototype'].includes(p.id)) return;
  const species = SPECIES.find(sp => !s.order.some(id => s.players[id].species === sp.id))!;
  s.players[p.id] = { id: p.id, name: p.name, species: species.id, color: species.color, resources: emptyResources(), spies: [], mutation: null, mutationChoices: [], conquest: 0, nukes: 0, spentNukes: 0, eliminated: false, connected: true };
  s.order.push(p.id); resetUI(s, p.id);
}
export function onLeave(ctx: Ctx<State>, pid: string): void { const s = ctx.state; if (!Object.hasOwn(s.players, pid)) return; s.players[pid].connected = false; if (s.phase === 'lobby') { s.order = s.order.filter(id => id !== pid); } }
function start(ctx: Ctx<State>): void {
  const s = ctx.state; s.order = shuffle(s.order, ctx.rng); s.turn = 0;
  const mutations = shuffle(Object.keys(MUTATIONS), ctx.rng);
  s.deck = shuffle(Object.entries(SPIES).flatMap(([id, c]) => Array<string>(c.count).fill(id)), ctx.rng);
  const humanBag = shuffle([1, 1, 1, 1, ...Array<number>(16).fill(2), ...Array<number>(8).fill(3)], ctx.rng);
  // Fixed custom map: 25 hexes, exactly five of each resource (not an official printed map).
  for (let r = 0; r < 5; r++) for (let q = 0; q < 5; q++) {
    const starting = (q === 0 || q === 4) && (r === 0 || r === 4);
    s.regions.push({ id: String(s.regions.length + 1), q, r, resource: RESOURCES[(q + r * 2) % 5], starting, owner: null, building: null, herds: [], humans: starting ? 0 : humanBag.pop()!, humanRevealed: false, turmoil: false });
  }
  s.humanReserve = humanBag;
  for (const pid of s.order) { s.players[pid].mutationChoices = mutations.splice(0, 2); resetUI(s, pid); }
  s.phase = 'setup'; note(s, tr(s, 'Выберите мутацию и стартовый регион по порядку хода.', 'Choose a mutation and starting region in turn order.'));
}
function beginTurn(s: State): void {
  const pid = active(s)!; s.turnNumber++; s.phase = 'preparation'; s.attacked = []; s.nuked = []; s.production = []; s.chosen = []; s.offers = [];
  s.startOwners = Object.fromEntries(s.regions.map(r => [r.id, r.owner]));
  for (const r of s.regions) { if (!r.owner || r.owner === pid) r.turmoil = false; for (const h of r.herds) if (h.owner === pid) { h.acted = false; delete h.origin; } }
  s.spawn = owned(s, pid).filter(r => r.building).map(r => r.id);
  resetUI(s, pid); note(s, tr(s, `Ход ${s.turnNumber}: ${s.players[pid].name}.`, `Turn ${s.turnNumber}: ${s.players[pid].name}.`));
  if (12 - herds(s, pid).length >= s.spawn.length) { for (const id of s.spawn) addHerd(s, pid, region(s, id)); s.spawn = []; }
  if (!s.spawn.length && !mutation(s, pid, 'flying')) s.phase = 'actions';
}
function affordable(p: Player, cost: Partial<Record<Resource, number>>): boolean { return RESOURCES.every(r => p.resources[r] >= (cost[r] ?? 0)); }
function canBuy(s: State, pid: string, what: string): boolean {
  const p = s.players[pid], cost = COSTS[what];
  if (what === 'spy' && !s.deck.length) return false;
  if (what === 'barn' && owned(s, pid).filter(r => r.building === 'barn').length >= 3) return false;
  if (what === 'armory' && armories(s, pid) >= 2) return false;
  if (p.mutation === 'deranged') return totalResources(p) >= Object.values(cost).reduce((a, b) => a + b, 1);
  return affordable(p, cost) || (p.mutation === 'intelligent' && RESOURCES.some(r => p.resources[r] >= 4));
}
function buy(s: State, pid: string, what: string, rid?: string, payment?: Partial<Record<Resource, number>>): void {
  const p = s.players[pid]; for (const r of RESOURCES) p.resources[r] -= (payment ?? COSTS[what])[r] ?? 0;
  if (what === 'spy') p.spies.push({ id: `s${++s.serial}`, kind: s.deck.pop()!, bought: s.turnNumber });
  else if (what === 'nuke') { p.nukes++; if (!s.nukiest || p.nukes > s.players[s.nukiest].nukes) s.nukiest = pid; }
  else region(s, rid!).building = what as 'barn' | 'armory';
  note(s, tr(s, `${p.name}: ${what === 'spy' ? 'куплен шпион' : what === 'nuke' ? 'создана бомба' : what === 'barn' ? 'построен амбар' : 'построен арсенал'}.`, `${p.name}: ${what === 'spy' ? 'bought a spy' : what === 'nuke' ? 'built a nuke' : what === 'barn' ? 'built a barn' : 'built an armory'}.`)); resetUI(s, pid);
}
function conquer(s: State, pid: string, r: Region): void {
  const old = s.startOwners[r.id];
  if (r.building && r.owner !== pid) r.building = null;
  if (old && old !== pid) { if (!r.turmoil) { s.players[pid].conquest++; note(s, tr(s, `${s.players[pid].name}: захват региона ${r.id}, +1 очко.`, `${s.players[pid].name}: conquered region ${r.id}, +1 VP.`)); } r.turmoil = true; }
  r.owner = pid;
}
function retreatOptions(s: State, pid: string): Region[] {
  const c = s.combat!, r = region(s, c.region);
  if (pid === c.attacker) return Object.keys(c.origins).map(id => region(s, id)).filter(x => !x.owner || x.owner === pid);
  const near = s.regions.filter(x => adjacent(r, x)); const own = near.filter(x => x.owner === pid);
  return own.length ? own : near.filter(x => !x.owner && (!x.humans || mutation(s, pid, 'adorable')));
}
function finishCombat(s: State): void {
  const c = s.combat!, r = region(s, c.region), attackers = r.herds.filter(h => h.owner === c.attacker), defenders = r.herds.filter(h => h.owner !== c.attacker);
  if (attackers.length && !defenders.length && !r.humans) conquer(s, c.attacker, r);
  // Adorable herds coexist peacefully with surviving humans.
  else if (attackers.length && !defenders.length && mutation(s, c.attacker, 'adorable')) conquer(s, c.attacker, r);
  s.combat = null; sync(s); checkWinner(s);
}
function battleEnded(s: State): boolean {
  const c = s.combat!, r = region(s, c.region);
  return !r.herds.some(h => h.owner === c.attacker) || (!r.herds.some(h => h.owner === c.defender) && !r.humans);
}
function advanceDamage(s: State): void {
  const c = s.combat!, r = region(s, c.region);
  if (c.stage === 'damageA' && (c.damageA <= 0 || !r.herds.some(h => h.owner === c.attacker))) c.stage = 'damageD';
  if (c.stage === 'damageD' && (c.damageD <= 0 || (!r.herds.some(h => h.owner === c.defender) && !r.humans))) {
    if (battleEnded(s)) { c.stage = 'after'; c.ready = []; } else c.stage = 'retreatA';
  }
}
function rollCombat(ctx: Ctx<State>): void {
  const s = ctx.state, c = s.combat!, r = region(s, c.region);
  const attackCount = r.herds.filter(h => h.owner === c.attacker).length;
  const defenseCount = r.herds.filter(h => h.owner === c.defender).length + r.humans;
  const roll = (count: number) => Array.from({ length: count }, () => ['blank', 'farmer', 'gun'][Math.floor(ctx.rng() * 3)]);
  const a = roll(attackCount), d = roll(defenseCount);
  c.damageA = d.filter(x => x === 'gun').length + armories(s, c.defender);
  const farmers = a.filter(x => x === 'farmer').length;
  c.damageD = a.filter(x => x === 'gun').length + armories(s, c.attacker);
  r.humans = Math.max(0, r.humans - farmers);
  if (!c.defender) { r.humans = Math.max(0, r.humans - c.damageD); c.damageD = 0; }
  c.rounds++; c.stage = 'damageA'; s.dice = [`${tr(s, 'Атака', 'Attack')}: ${a.join(' · ')}`, `${tr(s, 'Защита', 'Defense')}: ${d.join(' · ')}`]; advanceDamage(s);
}
function removeHerd(r: Region, h: Herd): void { r.herds = r.herds.filter(x => x.id !== h.id); }
function damageHerd(r: Region, h: Herd): void { if (h.hp === 1) removeHerd(r, h); else h.hp = 1; }
function healAll(s: State, pid: string, hospital = false): void { for (const r of s.regions) if (!hospital || !s.nuked.includes(r.id)) for (const h of r.herds) if (h.owner === pid) h.hp = 2; }
function move(s: State, pid: string): void {
  const u = s.ui[pid], target = region(s, u.target!), origins: Record<string, number> = {};
  const opponent = target.owner && target.owner !== pid ? target.owner : null;
  const fighting = !!opponent || (target.humans > 0 && !mutation(s, pid, 'adorable'));
  const moving: Herd[] = [];
  for (const r of s.regions) { const chosen = r.herds.filter(h => u.selected.includes(h.id)); for (const h of chosen) { h.origin = r.id; h.acted = true; origins[r.id] = (origins[r.id] ?? 0) + 1; } r.herds = r.herds.filter(h => !u.selected.includes(h.id)); moving.push(...chosen); }
  target.herds.push(...moving);
  if (fighting && (target.humans || target.herds.some(h => h.owner === opponent))) { s.attacked.push(target.id); target.humanRevealed = true; s.combat = { region: target.id, attacker: pid, defender: opponent, stage: 'before', damageA: 0, damageD: 0, healed: [], ready: [], rounds: 0, origins }; }
  else { if (target.humans) target.humanRevealed = false; conquer(s, pid, target); }
  sync(s); resetUI(s, pid);
}
function nukeTargets(s: State, pid: string, extra?: string): Region[] { const sources = owned(s, pid); if (extra && !sources.some(r => r.id === extra)) sources.push(region(s, extra)); return s.regions.filter(r => sources.some(from => adjacent(from, r))); }
function launch(s: State, pid: string, target: string, pocket: boolean, free = false): void {
  const r = region(s, target); if (!pocket && !free) s.players[pid].spentNukes++;
  s.nuke = { attacker: pid, defender: r.owner, region: target, pocket, stage: 'defend', damage: pocket ? 2 : 0 };
  if (!s.nuked.includes(target)) s.nuked.push(target);
  note(s, tr(s, `${s.players[pid].name}: ${pocket ? 'карманная бомба' : 'ядерный удар'} по региону ${target}.`, `${s.players[pid].name}: ${pocket ? 'pocket nuke' : 'nuclear strike'} on region ${target}.`));
  resetUI(s, pid);
}
function finishNuke(s: State): void {
  const n = s.nuke!;
  if (n.defender && n.defender !== n.attacker) s.retaliation.push({ pid: n.defender, region: n.region, attacker: n.attacker });
  s.nuke = null; sync(s);
}
function applyNuke(s: State, blocked = false): void {
  const n = s.nuke!, r = region(s, n.region);
  if (blocked) { finishNuke(s); return; }
  if (n.pocket) {
    if (!n.defender) { r.humans = Math.max(0, r.humans - 2); r.humanRevealed = true; finishNuke(s); }
    else if (mutation(s, n.defender, 'radioactive')) finishNuke(s);
    else { n.stage = 'damage'; if (!r.herds.length && !r.humans) finishNuke(s); }
  } else {
    r.humans = 0; for (const h of [...r.herds]) if (!mutation(s, h.owner, 'radioactive')) damageHerd(r, h);
    finishNuke(s);
  }
}
function produce(ctx: Ctx<State>): void {
  const s = ctx.state, pid = active(s)!;
  for (const res of s.chosen) for (const player of s.order) {
    const own = owned(s, player);
    for (const r of s.regions) if (r.resource === res && (r.owner === player || (mutation(s, player, 'parasitic') && r.owner && r.owner !== player && own.some(x => adjacent(x, r))))) s.players[player].resources[res]++;
  }
  const wilds = s.production.filter(r => r === '?').length;
  if (wilds) for (const player of s.order) if (player !== pid && mutation(s, player, 'lucky')) s.players[player].resources[RESOURCES[Math.floor(ctx.rng() * 5)]] += wilds;
  const doubles = s.production.length === 2 ? s.production[0] === s.production[1] : s.chosen[0] === s.chosen[1];
  if (doubles) s.insecure = s.order.filter(player => mutation(s, player, 'insecure') && nukeTargets(s, player).length > 0);
  s.dice = s.chosen.map(r => resLabel(s, r)); s.phase = 'discard'; note(s, tr(s, `Производство: ${s.dice.join(' + ')}.`, `Production: ${s.dice.join(' + ')}.`));
}
function consumeSpy(s: State, pid: string, id: string): Spy { const p = s.players[pid], card = p.spies.find(c => c.id === id)!; p.spies = p.spies.filter(c => c.id !== id); s.discard.push(card.kind); note(s, `${p.name}: ${spyName(s, card.kind)}.`); return card; }
function stealRandom(ctx: Ctx<State>, from: string, to: string, count: number): void {
  for (let i = 0; i < count; i++) { const p = ctx.state.players[from]; const bag = RESOURCES.flatMap(r => Array<Resource>(p.resources[r]).fill(r)); if (!bag.length) return; const res = bag[Math.floor(ctx.rng() * bag.length)]; p.resources[res]--; ctx.state.players[to].resources[res]++; }
}
const readySpies = (s: State, pid: string, kind?: string): Spy[] => s.players[pid].spies.filter(c => c.bought < s.turnNumber && (!kind || c.kind === kind));
const nameR = (s: Pick<State, 'language'>, r: Region): string => `${tr(s, '№', '#')}${r.id} · ${resLabel(s, r.resource)}`;
const action = (label: string, type: string, payload?: unknown): ActionDescriptor => ({ label, type, ...(payload === undefined ? {} : { payload }) });

/** Every mutation is validated against these exact server-derived actions; clients cannot forge quantities or targets. */
export function possibleActions(s: State, pid: string): ActionDescriptor[] {
  if (!Object.hasOwn(s.players, pid) || !s.order.includes(pid) || s.phase === 'finished') return [];
  const p = s.players[pid], u = s.ui[pid], isActive = active(s) === pid, out: ActionDescriptor[] = [];
  const add = (label: string, type: string, payload?: unknown) => out.push(action(label, type, payload));
  const back = () => add(tr(s, '← Назад', '← Back'), 'menu', 'main');
  if (s.phase === 'lobby') {
    for (const sp of SPECIES) if (!s.order.some(id => id !== pid && s.players[id].species === sp.id)) add(`${sp.icon} ${specName(s, sp.id)}${p.species === sp.id ? ' ✓' : ''}`, 'species', sp.id);
    if (pid === s.order[0] && s.order.length >= 3) add(tr(s, 'Начать партию', 'Start game'), 'start'); return out;
  }
  if (s.phase === 'setup') {
    if (!isActive) return out;
    if (!p.mutation) { for (const m of p.mutationChoices) add(`${mutName(s, m)}: ${mutText(s, m)}`, 'mutation', m); }
    else if (!owned(s, pid).length) { for (const r of s.regions.filter(x => x.starting && !x.owner)) add(tr(s, `Начать в ${nameR(s, r)}`, `Start in ${nameR(s, r)}`), 'settle', r.id); }
    else if (s.setupBonus) { for (const r of RESOURCES) add(tr(s, `Стартовый ресурс: ${resLabel(s, r)}`, `Starting resource: ${resLabel(s, r)}`), 'bonus', r); }
    else add(tr(s, 'Передать выбор / начать игру', 'Next player / start game'), 'setupNext'); return out;
  }
  if (s.blackmail) {
    if (s.blackmail.pid === pid) { const target = s.players[s.blackmail.target]; for (const r of RESOURCES) if (target.resources[r]) add(tr(s, `Забрать ${resLabel(s, r)} (у соперника ${target.resources[r]})`, `Take ${resLabel(s, r)} (opponent has ${target.resources[r]})`), 'blackmailTake', r); add(tr(s, 'Закончить шантаж', 'End blackmail'), 'blackmailEnd'); } return out;
  }
  if (s.nuke) {
    const n = s.nuke, responder = n.defender ?? n.attacker;
    if (pid !== responder) return out;
    if (n.stage === 'defend') { for (const c of readySpies(s, pid, 'hacking')) add(tr(s, 'Взлом: отменить урон', 'Hacking: cancel damage'), 'blockNuke', c.id); add(mutation(s, pid, 'radioactive') ? tr(s, 'Принять удар: иммунитет', 'Accept strike: immune') : tr(s, 'Принять ядерный удар', 'Accept nuclear strike'), 'acceptNuke'); }
    else { const r = region(s, n.region); for (const h of r.herds) add(tr(s, `Урон стаду ${h.id} (${h.hp} HP)`, `Damage herd ${h.id} (${h.hp} HP)`), 'pocketDamage', h.id); if (r.humans) add(tr(s, 'Урон человеку', 'Damage human'), 'pocketDamage', 'human'); } return out;
  }
  if (s.combat) {
    const c = s.combat, r = region(s, c.region), participant = pid === c.attacker || pid === c.defender;
    if (!participant) return out;
    if (mutation(s, pid, 'regenerative') && !c.healed.includes(pid) && herds(s, pid).some(h => h.hp === 1) && !['damageA', 'damageD'].includes(c.stage)) add(tr(s, 'Регенерация: исцелить все стада', 'Regenerative: heal all herds'), 'regenerate');
    if (isActive && !['damageA', 'damageD'].includes(c.stage)) for (const card of readySpies(s, pid, 'hospital')) add(tr(s, 'Полевой госпиталь: исцелить стада', 'Field Hospital: heal herds'), 'hospital', card.id);
    if (isActive) {
      if (u.menu !== 'spies') add(tr(s, 'Шпионы в бою', 'Spies in combat'), 'menu', 'spies');
      else {
        for (const card of readySpies(s, pid)) {
          if (card.kind === 'doubleAgent') add(spyName(s, card.kind), 'doubleAgent', card.id);
          if (card.kind === 'thievery' || card.kind === 'propaganda') for (const res of RESOURCES) add(`${spyName(s, card.kind)}: ${resLabel(s, res)}`, 'resourceSpy', { card: card.id, resource: res });
          if (card.kind === 'blackmail') for (const other of s.order.filter(id => id !== pid && points(s, id) > points(s, pid))) add(`${tr(s, 'Шантаж', 'Blackmail')}: ${s.players[other].name}`, 'blackmail', { card: card.id, target: other });
          if (s.deck.length && ((card.kind === 'hacking' && p.mutation === 'radioactive') || (card.kind === 'hospital' && p.mutation === 'regenerative'))) add(`${tr(s, 'Заменить', 'Replace')}: ${spyName(s, card.kind)}`, 'replaceSpy', card.id);
        }
        back();
      }
    }
    if (c.stage === 'before' && !c.ready.includes(pid)) add(tr(s, 'Готов к броску боевых кубиков', 'Ready to roll combat dice'), 'combatRoll');
    const assigning = (c.stage === 'damageA' && pid === c.attacker) || (c.stage === 'damageD' && pid === c.defender);
    if (assigning) {
      for (const h of r.herds.filter(x => x.owner === pid)) {
        add(tr(s, `Урон стаду ${h.id} (${h.hp} HP)`, `Damage herd ${h.id} (${h.hp} HP)`), 'combatDamage', h.id);
        if (h.hp === 1 && mutation(s, pid, 'zombie')) for (const dest of retreatOptions(s, pid)) if (pid !== c.attacker || c.origins[dest.id] > 0) add(`${tr(s, 'Зомби', 'Zombie')}: ${h.id} → ${nameR(s, dest)}`, 'zombie', { herd: h.id, region: dest.id });
      }
      if (pid === c.defender && r.humans) add(tr(s, 'Урон человеку', 'Damage human'), 'combatDamage', 'human');
    }
    if (c.stage === 'after' && !c.ready.includes(pid)) add(tr(s, 'Завершить бой', 'End battle'), 'combatEnd');
    if ((c.stage === 'retreatA' && pid === c.attacker) || (c.stage === 'retreatD' && pid === c.defender)) {
      add(tr(s, 'Продолжить бой', 'Continue battle'), 'combatContinue');
      if (pid === c.attacker) add(tr(s, 'Отступить в исходные регионы', 'Retreat to origin regions'), 'retreat', 'origins');
      else for (const dest of retreatOptions(s, pid)) add(tr(s, `Отступить в ${nameR(s, dest)}`, `Retreat to ${nameR(s, dest)}`), 'retreat', dest.id);
    }
    return out;
  }
  const reaction = s.retaliation.at(-1);
  if (reaction && reaction.pid !== pid) return out;
  const forced = !reaction && s.insecure[0];
  if (forced) { if (forced === pid) for (const r of nukeTargets(s, pid)) add(tr(s, `Тревожные: бесплатный удар по ${nameR(s, r)}`, `Insecure: free nuke on ${nameR(s, r)}`), 'freeNuke', r.id); return out; }
  if (p.eliminated && !reaction) return out;
  if (reaction) {
    if (u.menu !== 'payment') {
      add(tr(s, 'Закончить ответные удары', 'End retaliation'), 'retaliationEnd');
      if (canBuy(s, pid, 'nuke')) add(tr(s, 'Создать ответную бомбу', 'Build retaliation nuke'), 'buy', { what: 'nuke' });
      if (p.nukes > p.spentNukes) for (const r of nukeTargets(s, pid, reaction.region)) add(`${tr(s, 'Ответный удар', 'Retaliate')}: ${nameR(s, r)}`, 'launch', r.id);
      for (const c of readySpies(s, pid, 'pocket')) for (const r of nukeTargets(s, pid, reaction.region).filter(r => r.owner === reaction.attacker)) add(`${tr(s, 'Карманная бомба', 'Pocket Nuke')}: ${nameR(s, r)}`, 'pocket', { card: c.id, region: r.id });
      return out;
    }
  }
  if (isActive && s.phase === 'preparation') {
    if (s.spawn.length && herds(s, pid).length < 12) { for (const id of s.spawn) add(tr(s, `Новое стадо в ${nameR(s, region(s, id))}`, `New herd in ${nameR(s, region(s, id))}`), 'spawn', id); return out; }
    if (mutation(s, pid, 'flying')) {
      if (u.menu === 'flyTarget') { for (const r of owned(s, pid)) if (!r.herds.some(h => h.id === u.selected[0])) add(tr(s, `Перелететь в ${nameR(s, r)}`, `Fly to ${nameR(s, r)}`), 'flyTo', r.id); back(); }
      else { for (const r of owned(s, pid)) for (const h of r.herds) add(tr(s, `Переместить ${h.id} из ${nameR(s, r)}`, `Move ${h.id} from ${nameR(s, r)}`), 'flySelect', h.id); add(tr(s, 'Завершить подготовку', 'Finish preparation'), 'prepared'); }
    } else add(tr(s, 'Завершить подготовку', 'Finish preparation'), 'prepared'); return out;
  }
  if (u.menu === 'payment' && (isActive || reaction)) {
    const selected = u.payment ?? {}, total = Object.values(selected).reduce((a, b) => a + b, 0), required = Object.values(COSTS[u.purchase!]).reduce((a, b) => a + b, 1);
    if (p.mutation === 'deranged') {
      if (total < required) for (const r of RESOURCES) if (p.resources[r] > (selected[r] ?? 0)) add(tr(s, `Оплатить: ${resLabel(s, r)} (${total}/${required})`, `Pay: ${resLabel(s, r)} (${total}/${required})`), 'paymentAdd', r);
      if (total === required) add(tr(s, 'Подтвердить покупку', 'Confirm purchase'), 'paymentCommit');
    } else { if (affordable(p, COSTS[u.purchase!])) add(tr(s, 'Оплатить обычную стоимость', 'Pay normal cost'), 'paymentCommit'); for (const r of RESOURCES) if (p.resources[r] >= 4) add(tr(s, `Оплатить четырьмя: ${resLabel(s, r)}`, `Pay four: ${resLabel(s, r)}`), 'paymentWild', r); }
    back(); return out;
  }
  if (!isActive) {
    // Only two players who are both off-turn may negotiate; offers revalidate both hands on acceptance.
    for (const offer of s.offers.filter(o => o.to === pid && o.from !== active(s))) if (s.players[offer.from].resources[offer.give] >= offer.giveCount && p.resources[offer.want] >= offer.wantCount) add(`${s.players[offer.from].name}: ${offer.giveCount} ${resLabel(s, offer.give)} ${tr(s, 'за', 'for')} ${offer.wantCount} ${resLabel(s, offer.want)}`, 'tradeAccept', offer.id);
    if (u.menu === 'tradeGive') { for (const r of RESOURCES) if (p.resources[r] > 0) add(tr(s, `Отдаю ${resLabel(s, r)}`, `Give ${resLabel(s, r)}`), 'tradeGive', r); back(); }
    else if (u.menu === 'tradeWant') { for (const r of RESOURCES) if (r !== u.tradeGive) add(tr(s, `Хочу ${resLabel(s, r)}`, `Want ${resLabel(s, r)}`), 'tradeWant', r); back(); }
    else if (u.menu === 'tradeCount') {
      const give = u.tradeGiveCount!, want = u.tradeWantCount!;
      if (give < p.resources[u.tradeGive!]) add(tr(s, `Отдаю ${give} → ${give + 1}`, `Give ${give} → ${give + 1}`), 'tradeGiveMore');
      if (give > 1) add(tr(s, `Отдаю ${give} → ${give - 1}`, `Give ${give} → ${give - 1}`), 'tradeGiveLess');
      // Bound the quantity by public hand sizes, never by hidden counts of the requested type.
      const maxWant = Math.max(0, ...s.order.filter(id => id !== pid && id !== active(s)).map(id => totalResources(s.players[id])));
      if (want < maxWant) add(tr(s, `Получаю ${want} → ${want + 1}`, `Receive ${want} → ${want + 1}`), 'tradeWantMore');
      if (want > 0) add(tr(s, `Получаю ${want} → ${want - 1} (0 — подарок)`, `Receive ${want} → ${want - 1} (0 — gift)`), 'tradeWantLess');
      add(tr(s, `${give} ${resLabel(s, u.tradeGive!)} за ${want} ${resLabel(s, u.tradeWant!)}: выбрать партнёра`, `${give} ${resLabel(s, u.tradeGive!)} for ${want} ${resLabel(s, u.tradeWant!)}: choose partner`), 'tradePartner'); back();
    }
    else if (u.menu === 'tradeWho') { for (const other of s.order) if (other !== pid && other !== active(s) && !s.players[other].eliminated) add(tr(s, `Предложить ${s.players[other].name}`, `Offer to ${s.players[other].name}`), 'tradeOffer', other); back(); }
    else if (totalResources(p)) add(tr(s, 'Предложить обмен / подарок', 'Offer trade / gift'), 'menu', 'tradeGive');
    return out;
  }
  if (s.phase === 'resources') {
    if (!s.production.length && !mutation(s, pid, 'lucky')) add(tr(s, 'Бросить ресурсные кубики', 'Roll resource dice'), 'resourceRoll');
    else if (mutation(s, pid, 'lucky') && s.chosen.length < 2) for (const r of RESOURCES) add(tr(s, `Производство ${s.chosen.length + 1}: ${resLabel(s, r)}`, `Production ${s.chosen.length + 1}: ${resLabel(s, r)}`), 'resourceChoice', r);
    else if (s.production.includes('?')) for (const r of RESOURCES) add(tr(s, `Заменить «?» на ${resLabel(s, r)}`, `Replace "?" with ${resLabel(s, r)}`), 'resourceChoice', r);
    return out;
  }
  if (u.menu === 'moveTarget') {
    for (const r of s.regions) if (!s.attacked.includes(r.id) && s.regions.some(from => adjacent(from, r) && from.herds.some(h => h.owner === pid && !h.acted))) add(tr(s, `Двигаться в ${nameR(s, r)}`, `Move to ${nameR(s, r)}`), 'moveTarget', r.id); back(); return out;
  }
  if (u.menu === 'moveHerds') {
    const target = region(s, u.target!);
    for (const from of s.regions.filter(r => adjacent(r, target))) for (const h of from.herds.filter(h => h.owner === pid && !h.acted)) add(`${u.selected.includes(h.id) ? '✓ ' : ''}${h.id} · ${h.hp} HP · ${tr(s, `из №${from.id}`, `from #${from.id}`)}`, 'selectHerd', h.id);
    if (u.selected.length) add(tr(s, `Переместить ${u.selected.length} стад в №${target.id}`, `Move ${u.selected.length} herd(s) to #${target.id}`), 'moveCommit'); back(); return out;
  }
  if (u.menu === 'build') {
    for (const r of owned(s, pid)) { if (!r.building && canBuy(s, pid, 'barn')) add(`${tr(s, 'Амбар', 'Barn')}: ${nameR(s, r)}`, 'buy', { what: 'barn', region: r.id }); if (r.building === 'barn' && canBuy(s, pid, 'armory')) add(`${tr(s, 'Арсенал', 'Armory')}: ${nameR(s, r)}`, 'buy', { what: 'armory', region: r.id }); }
    if (canBuy(s, pid, 'spy')) add(tr(s, 'Купить шпиона', 'Buy spy'), 'buy', { what: 'spy' }); if (canBuy(s, pid, 'nuke')) add(tr(s, 'Создать бомбу', 'Build nuke'), 'buy', { what: 'nuke' }); back(); return out;
  }
  if (u.menu === 'bank') { const rate = mutation(s, pid, 'intelligent') ? 2 : 3; for (const give of RESOURCES) if (p.resources[give] >= rate) for (const want of RESOURCES) if (give !== want) add(`${rate} ${resLabel(s, give)} → 1 ${resLabel(s, want)}`, 'bank', { give, want }); back(); return out; }
  if (u.menu === 'nuke') { if (p.nukes > p.spentNukes) for (const r of nukeTargets(s, pid)) add(tr(s, `Ядерный удар по ${nameR(s, r)}`, `Nuclear strike on ${nameR(s, r)}`), 'launch', r.id); back(); return out; }
  if (u.menu === 'spies') {
    for (const c of readySpies(s, pid)) {
      if (c.kind === 'hospital') add(spyName(s, c.kind), 'hospital', c.id);
      if (c.kind === 'doubleAgent') add(spyName(s, c.kind), 'doubleAgent', c.id);
      if (c.kind === 'thievery' || c.kind === 'propaganda') for (const r of RESOURCES) add(`${spyName(s, c.kind)}: ${resLabel(s, r)}`, 'resourceSpy', { card: c.id, resource: r });
      if (c.kind === 'blackmail') for (const other of s.order.filter(id => id !== pid && points(s, id) > points(s, pid))) add(`${tr(s, 'Шантаж', 'Blackmail')}: ${s.players[other].name}`, 'blackmail', { card: c.id, target: other });
      if (c.kind === 'pocket') for (const r of nukeTargets(s, pid)) add(`${tr(s, 'Карманная бомба', 'Pocket Nuke')}: ${nameR(s, r)}`, 'pocket', { card: c.id, region: r.id });
      if (s.deck.length && ((c.kind === 'hacking' && p.mutation === 'radioactive') || (c.kind === 'hospital' && p.mutation === 'regenerative'))) add(`${tr(s, 'Заменить', 'Replace')}: ${spyName(s, c.kind)}`, 'replaceSpy', c.id);
    }
    back(); return out;
  }
  if (s.phase === 'actions') { add(tr(s, 'Переместить / атаковать', 'Move / attack'), 'menu', 'moveTarget'); for (const r of owned(s, pid)) for (const h of r.herds.filter(h => h.hp === 1 && !h.acted)) add(tr(s, `Исцелить ${h.id} в №${r.id}`, `Heal ${h.id} in #${r.id}`), 'heal', h.id); }
  add(tr(s, 'Строить / купить карты', 'Build / buy cards'), 'menu', 'build'); add(tr(s, 'Обмен с запасом', 'Bank trade'), 'menu', 'bank'); add(tr(s, 'Карты шпионов', 'Spy cards'), 'menu', 'spies'); if (p.nukes > p.spentNukes) add(tr(s, 'Ядерный удар', 'Nuclear strike'), 'menu', 'nuke');
  if (s.phase === 'actions') add(tr(s, 'Завершить действия → ресурсы', 'End actions → resources'), 'resources');
  if (s.phase === 'discard') { for (const r of RESOURCES) if (p.resources[r]) add(tr(s, `Сбросить ${resLabel(s, r)}`, `Discard ${resLabel(s, r)}`), 'discard', r); if (totalResources(p) <= 7) add(tr(s, 'Закончить ход', 'End turn'), 'endTurn'); }
  return out;
}

function samePayload(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) || Array.isArray(b)) return false;
  const aa = a as Record<string, unknown>, bb = b as Record<string, unknown>, keys = Object.keys(aa);
  return keys.length === Object.keys(bb).length && keys.every(key => Object.hasOwn(bb, key) && aa[key] === bb[key]);
}
export function onAction(ctx: Ctx<State>, incoming: PlayerAction): void {
  const s = ctx.state, pid = incoming.playerId;
  if (!Object.hasOwn(s.players, pid)) return;
  const valid = possibleActions(s, pid).some(a => a.type === incoming.type && samePayload(a.payload, incoming.payload));
  if (!valid) return;
  const p = s.players[pid], u = s.ui[pid], value = incoming.payload as string;
  const data = incoming.payload as Record<string, string>;
  switch (incoming.type) {
    case 'species': { const sp = SPECIES.find(x => x.id === value)!; p.species = sp.id; p.color = sp.color; break; }
    case 'start': start(ctx); break;
    case 'menu': resetUI(s, pid); s.ui[pid].menu = value; break;
    case 'mutation': p.mutation = value; if (value === 'insecure') p.resources.plutonium++; break;
    case 'settle': { const r = region(s, value); r.owner = pid; r.building = p.mutation === 'blueBlooded' ? 'armory' : 'barn'; addHerd(s, pid, r); addHerd(s, pid, r); if (p.mutation === 'blueBlooded') addHerd(s, pid, r); if (p.mutation === 'adorable') r.humans = s.humanReserve.pop()!; s.setupBonus = Math.max(0, s.turn - 1); break; }
    case 'bonus': p.resources[value as Resource]++; s.setupBonus--; break;
    case 'setupNext': if (++s.turn >= s.order.length) { s.turn = 0; beginTurn(s); } break;
    case 'spawn': addHerd(s, pid, region(s, value)); s.spawn = s.spawn.filter(id => id !== value); break;
    case 'prepared': s.spawn = []; s.phase = 'actions'; resetUI(s, pid); break;
    case 'flySelect': u.menu = 'flyTarget'; u.selected = [value]; break;
    case 'flyTo': { const from = s.regions.find(r => r.herds.some(h => h.id === u.selected[0]))!, h = from.herds.find(h => h.id === u.selected[0])!; removeHerd(from, h); region(s, value).herds.push(h); sync(s); resetUI(s, pid); break; }
    case 'moveTarget': u.target = value; u.menu = 'moveHerds'; u.selected = []; break;
    case 'selectHerd': u.selected = u.selected.includes(value) ? u.selected.filter(id => id !== value) : [...u.selected, value]; break;
    case 'moveCommit': move(s, pid); break;
    case 'heal': { const h = herds(s, pid).find(h => h.id === value)!; h.hp = 2; h.acted = true; break; }
    case 'buy': if (p.mutation === 'deranged' || p.mutation === 'intelligent') { u.menu = 'payment'; u.purchase = data.what; u.region = data.region; u.payment = {}; } else buy(s, pid, data.what, data.region); break;
    case 'paymentAdd': u.payment![value as Resource] = (u.payment![value as Resource] ?? 0) + 1; break;
    case 'paymentCommit': buy(s, pid, u.purchase!, u.region, p.mutation === 'deranged' ? u.payment : undefined); break;
    case 'paymentWild': buy(s, pid, u.purchase!, u.region, { [value]: 4 }); break;
    case 'bank': p.resources[data.give as Resource] -= p.mutation === 'intelligent' ? 2 : 3; p.resources[data.want as Resource]++; break;
    case 'combatRoll': { const c = s.combat!; c.ready.push(pid); if ([c.attacker, c.defender].filter(Boolean).every(id => c.ready.includes(id!))) { c.ready = []; rollCombat(ctx); } break; }
    case 'combatDamage': { const c = s.combat!, r = region(s, c.region); if (value === 'human') r.humans--; else damageHerd(r, r.herds.find(h => h.id === value)!); if (c.stage === 'damageA') c.damageA--; else c.damageD--; advanceDamage(s); break; }
    case 'zombie': { const c = s.combat!, r = region(s, c.region), h = r.herds.find(h => h.id === data.herd)!; removeHerd(r, h); region(s, data.region).herds.push(h); if (pid === c.attacker) c.origins[data.region]--; if (c.stage === 'damageA') c.damageA--; else c.damageD--; sync(s); advanceDamage(s); break; }
    case 'regenerate': healAll(s, pid); s.combat!.healed.push(pid); break;
    case 'combatContinue': if (s.combat!.stage === 'retreatA' && s.combat!.defender && region(s, s.combat!.region).herds.some(h => h.owner === s.combat!.defender)) s.combat!.stage = 'retreatD'; else { s.combat!.stage = 'before'; s.combat!.ready = []; } break;
    case 'retreat': {
      const c = s.combat!, r = region(s, c.region), leaving = r.herds.filter(h => h.owner === pid);
      for (const h of leaving) { const destination = pid === c.attacker ? (c.origins[h.origin!] > 0 ? h.origin! : Object.keys(c.origins).find(id => c.origins[id] > 0)!) : value; const dest = region(s, destination); if (pid === c.attacker) c.origins[destination]--; removeHerd(r, h); dest.herds.push(h); }
      if (pid === c.defender && r.humans && r.herds.some(h => h.owner === c.attacker)) { c.defender = null; c.stage = 'retreatA'; } else { c.stage = 'after'; c.ready = []; }
      sync(s); break;
    }
    case 'combatEnd': { const c = s.combat!; c.ready.push(pid); if ([c.attacker, c.defender].filter(Boolean).every(id => c.ready.includes(id!))) finishCombat(s); break; }
    case 'launch': launch(s, pid, value, false); break;
    case 'freeNuke': s.insecure.shift(); launch(s, pid, value, false, true); break;
    case 'blockNuke': consumeSpy(s, pid, value); applyNuke(s, true); break;
    case 'acceptNuke': applyNuke(s); break;
    case 'pocketDamage': { const n = s.nuke!, r = region(s, n.region); if (value === 'human') r.humans--; else damageHerd(r, r.herds.find(h => h.id === value)!); n.damage--; if (n.damage <= 0 || (!r.herds.length && !r.humans)) finishNuke(s); break; }
    case 'retaliationEnd': s.retaliation.pop(); resetUI(s, pid); break;
    case 'resources': s.phase = 'resources'; s.production = []; s.chosen = []; resetUI(s, pid); break;
    case 'resourceRoll': { s.production = Array.from({ length: 2 }, () => [...RESOURCES, '?' as const][Math.floor(ctx.rng() * 6)]); s.dice = [...s.production]; if (!s.production.includes('?')) { s.chosen = s.production as Resource[]; produce(ctx); } break; }
    case 'resourceChoice': if (p.mutation === 'lucky') { s.chosen.push(value as Resource); if (s.chosen.length === 2) produce(ctx); } else { s.chosen = s.production.map(r => r === '?' ? value as Resource : r); produce(ctx); } break;
    case 'discard': p.resources[value as Resource]--; break;
    case 'endTurn': { for (let i = 0; i < s.order.length; i++) { s.turn = (s.turn + 1) % s.order.length; if (!s.players[active(s)!].eliminated) break; } beginTurn(s); break; }
    case 'hospital': consumeSpy(s, pid, value); healAll(s, pid, true); break;
    case 'doubleAgent': consumeSpy(s, pid, value); for (const other of s.order) if (points(s, other) > points(s, pid)) stealRandom(ctx, other, pid, 2); break;
    case 'resourceSpy': { const card = consumeSpy(s, pid, data.card), res = data.resource as Resource; if (card.kind === 'thievery') p.resources[res] += 3; else for (const other of s.order) if (other !== pid && s.players[other].resources[res]) { s.players[other].resources[res]--; p.resources[res]++; } break; }
    case 'blackmail': consumeSpy(s, pid, data.card); s.blackmail = { pid, target: data.target, left: 3 }; break;
    case 'blackmailTake': { const b = s.blackmail!; s.players[b.target].resources[value as Resource]--; p.resources[value as Resource]++; if (--b.left === 0 || !totalResources(s.players[b.target])) s.blackmail = null; break; }
    case 'blackmailEnd': s.blackmail = null; break;
    case 'pocket': consumeSpy(s, pid, data.card); launch(s, pid, data.region, true); break;
    case 'replaceSpy': consumeSpy(s, pid, value); p.spies.push({ id: `s${++s.serial}`, kind: s.deck.pop()!, bought: s.turnNumber }); break;
    case 'tradeGive': u.tradeGive = value as Resource; u.menu = 'tradeWant'; break;
    case 'tradeWant': u.tradeWant = value as Resource; u.tradeGiveCount = 1; u.tradeWantCount = 1; u.menu = 'tradeCount'; break;
    case 'tradeGiveMore': u.tradeGiveCount!++; break;
    case 'tradeGiveLess': u.tradeGiveCount!--; break;
    case 'tradeWantMore': u.tradeWantCount!++; break;
    case 'tradeWantLess': u.tradeWantCount!--; break;
    case 'tradePartner': u.menu = 'tradeWho'; break;
    case 'tradeOffer': s.offers = s.offers.filter(o => o.from !== pid); s.offers.push({ id: `t${++s.serial}`, from: pid, to: value, give: u.tradeGive!, want: u.tradeWant!, giveCount: u.tradeGiveCount!, wantCount: u.tradeWantCount! }); resetUI(s, pid); break;
    case 'tradeAccept': { const o = s.offers.find(o => o.id === value)!, other = s.players[o.from]; other.resources[o.give] -= o.giveCount; p.resources[o.give] += o.giveCount; p.resources[o.want] -= o.wantCount; other.resources[o.want] += o.wantCount; s.offers = s.offers.filter(x => x.id !== value); break; }
  }
  checkWinner(s);
}
