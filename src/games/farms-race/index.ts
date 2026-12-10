import type { Game, SceneNode } from '../../sdk/types.js';
import { button, cardDeck, column, image, row, spacer, stack, text } from '../../sdk/scene.js';
import { COSTS, MUTATIONS, RESOURCES, RESOURCE_LABELS, SPECIES, SPIES, type Resource } from './cards.js';
import { active, createState, onAction, onJoin, onLeave, points, possibleActions, type State, type Region } from './rules.js';
import { assets, INK, MUTED, PAPER, paperPanel, portraitArt, resourceArt, spyArt, surface, terrainArt, cardArt } from './art.js';
import { createBotMemory, stepBots } from './bots.js';

type View = { page: number; tab: 'game' | 'help' | 'cards' };
type DisplayState = State & { views: Record<string, View>; botIds: string[]; botElapsed: number; botMemory: ReturnType<typeof createBotMemory> };
const CLEAR = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==';
const PHASES: Record<string, string> = { lobby: 'Сбор игроков', setup: 'Выбор мутации и региона', preparation: 'Подготовка', actions: 'Действия', resources: 'Производство', discard: 'Завершение хода', finished: 'Партия завершена' };
const title = (value: string, size: 's' | 'm' | 'l' | 'xl' = 'm') => text(value, { color: INK, weight: 'bold', size });
const small = (value: string, color = MUTED) => text(value, { color, size: 's' });
const total = (resources: Record<Resource, number>) => RESOURCES.reduce((n, r) => n + resources[r], 0);
const blank = (width: number, height = 1) => image('blank', { width: Math.max(1, width), height });
const cost = (kind: string) => RESOURCES.filter(r => COSTS[kind][r]).map(r => `${COSTS[kind][r]} ${RESOURCE_LABELS[r].toLowerCase()}`).join(' · ');

function regionTile(s: State, region: Region): SceneNode {
  const owner = region.owner ? s.players[region.owner] : null;
  const healthy = region.herds.filter(h => h.hp === 2).length;
  const wounded = region.herds.filter(h => h.hp === 1).length;
  const population = region.humans > 0 ? (region.humanRevealed ? `♟${region.humans}` : '♟?') : '';
  const building = region.building === 'armory' ? '▣' : region.building === 'barn' ? '⌂' : '';
  const units = [building, region.herds.length ? `${healthy}/${wounded}` : '', population, region.turmoil ? '!' : ''].filter(Boolean).join(' ');
  return stack([
    terrainArt(region.resource, 48, owner?.color ?? (region.starting ? '#c99845' : '#584128')),
    column([
      paperPanel(title(region.id, 's'), 20, 17),
      spacer(10),
      paperPanel(small(units || '—', INK), 44, 17),
    ], { align: 'center', gap: 0 }),
  ]);
}

function board(s: State): SceneNode {
  if (!s.regions.length) return paperPanel(column([title('ЗЕМЛИ ФЕРМ', 'l'), small('Карта появится после старта')], { align: 'center', gap: 8 }), 350, 240);
  // Axial hex coordinates retain their adjacency; empty slots preserve alignment.
  const xs = s.regions.map(r => r.q + r.r / 2), minX = Math.min(...xs), maxX = Math.max(...xs);
  const ys = [...new Set(s.regions.map(r => r.r))].sort((a, b) => a - b);
  const rows = ys.map(y => {
    const regions = s.regions.filter(r => r.r === y).sort((a, b) => a.q - b.q);
    const nodes: SceneNode[] = []; let cursor = minX;
    for (const region of regions) {
      const x = region.q + region.r / 2;
      if (x > cursor) nodes.push(blank((x - cursor) * 50));
      nodes.push(regionTile(s, region), blank(2)); cursor = x + 1;
    }
    if (cursor < maxX + 1) nodes.push(blank((maxX + 1 - cursor) * 50));
    return row(nodes, { gap: 0 });
  });
  return column(rows, { gap: 2, align: 'center' });
}

function playerMat(s: State, pid: string): SceneNode {
  const p = s.players[pid], species = SPECIES.find(x => x.id === p.species);
  return paperPanel(column([
    row([portraitArt(p.species, 40), column([title(p.name.slice(0, 11), 's'), small(species?.name ?? p.species)], { gap: 2 })], { gap: 6 }),
    title(`${points(s, pid)} / 10 ПО${active(s) === pid ? ' ◀' : ''}`, 'm'),
    small(`Ресурсы: ${total(p.resources)} · шпионы: ${p.spies.length}`),
    small(`☢ ${p.nukes} · захваты ${p.conquest}`),
    small(p.mutation ? MUTATIONS[p.mutation]?.name ?? p.mutation : 'Мутация не выбрана'),
    small(p.eliminated ? 'Выбыли' : p.connected ? 'В игре' : 'Нет связи'),
  ], { gap: 4, align: 'center' }), 174, 166);
}

function bank(s: State): SceneNode {
  return row(RESOURCES.map(r => column([
    resourceArt(r, 42),
    small(String(Math.max(0, 20 - s.order.reduce((n, pid) => n + s.players[pid].resources[r], 0))), PAPER),
  ], { gap: 1, align: 'center' })), { gap: 10, align: 'center' });
}

function publicScene(s: DisplayState): SceneNode {
  if (s.phase === 'lobby') return column([
    text('FARMS RACE', { size: 'xl', weight: 'bold', color: PAPER }),
    text(`За столом: ${s.order.length} / 4 · ботов: ${s.botIds.length}`, { size: 'l', color: PAPER }),
    text('Подключитесь телефоном, добавьте ботов и нажмите «Начать».', { color: PAPER }),
    row(s.order.map(pid => playerMat(s, pid)), { gap: 12, align: 'center' }),
    row([
      button('＋ Добавить бота', 'fr-add-bot', { disabled: s.order.length === 0 || s.order.length >= 4 }),
      button('Начать партию', 'start', { disabled: s.order.length < 3 }),
    ], { gap: 16, align: 'center' }),
    text(s.order.length === 0 ? 'Сначала подключите хотя бы один телефон.' : 'Для партии нужны 3–4 участника: люди и боты.', { size: 's', color: PAPER }),
  ], { gap: 20, align: 'center' });
  const current = active(s), leader = current ? s.players[current]?.name : '';
  const status = s.winner ? `Победа: ${s.players[s.winner]?.name ?? s.winner}` : s.combat ? `Бой за регион ${s.combat.region} · ${s.players[s.combat.attacker].name}` : s.nuke ? `Ядерный удар · регион ${s.nuke.region}` : `${PHASES[s.phase]}${leader ? ` · ${leader}` : ''}`;
  const left = s.order.filter((_, i) => i % 2 === 0), right = s.order.filter((_, i) => i % 2 === 1);
  const battle = s.combat ? s.regions.find(r => r.id === s.combat!.region) : undefined;
  const battleText = battle && s.combat ? `${s.players[s.combat.attacker].name}: ${battle.herds.filter(h => h.owner === s.combat!.attacker).length} стад\n${s.combat.defender ? s.players[s.combat.defender].name : 'Люди'}: ${battle.herds.filter(h => h.owner !== s.combat!.attacker).length + battle.humans} бойцов` : s.dice.filter(d => !d.includes(':')).map(d => RESOURCE_LABELS[d as Resource] ?? d).join(' + ');
  const center = column([bank(s), board(s), ...(battleText ? [paperPanel(small(battleText, INK), 310, 42)] : [])], { gap: 8, align: 'center' });
  const deck = paperPanel(row([spyArt(36), column([title(`Шпионы: ${s.deck.length}`, 's'), small(`Сброс: ${s.discard.length}`)], { gap: 2 })], { gap: 6 }), 174, 54);
  const award = paperPanel(row([surface(2, 40, 40), column([title('NUKIEST · 1 ПО', 's'), small(s.nukiest ? s.players[s.nukiest].name.slice(0, 14) : 'Награда свободна')], { gap: 2 })], { gap: 4 }), 174, 54);
  const layout = row([column([...left.map(pid => playerMat(s, pid)), deck], { gap: 8 }), center, column([...right.map(pid => playerMat(s, pid)), award], { gap: 8 })], { gap: 12, align: 'center' });
  return column([
    stack([surface(3, 780, 50), title('FARMS RACE', 'xl')]),
    paperPanel(title(status, 'm'), 780, 34),
    stack([surface(0, 780, 430), layout]),
    paperPanel(column([
      small('⌂ Амбар · ▣ Арсенал · стада: здоровые/раненые · ♟? Люди · ! Беспорядки'),
      small((s.log.at(-1) ?? 'Подключите 3–4 игроков. Управление — на телефонах.').slice(0, 106)),
    ], { gap: 2, align: 'center' }), 780, 48),
  ], { gap: 4, align: 'center' });
}

function detailedCard(kind: 'spy' | 'mutation', key: string, note = ''): SceneNode {
  const card = kind === 'spy' ? SPIES[key] : MUTATIONS[key];
  if (!card) return small('Неизвестная карточка');
  return paperPanel(column([
    title(card.name, 'm'),
    cardArt(kind, key, 100),
    small(kind === 'spy' ? 'ШПИОН' : 'МУТАЦИЯ'),
    ...(note ? [small(note)] : []),
    text(card.text, { color: INK, size: 'm' }),
  ], { gap: 8, align: 'center' }), 306, 240);
}

function help(): SceneNode {
  // Plain flowing text: decorative paper edges must never hide the rules.
  const heading = (value: string) => text(value, { color: PAPER, weight: 'bold', size: 'm' });
  const body = (value: string) => text(value, { color: PAPER, size: 'm' });
  return column([
    heading('ПАМЯТКА ФЕРМЕРА'),
    body('Победа: первым набрать 10 ПО.'),
    body('Амбар: 1 ПО · арсенал: 2 ПО · Захват: 1 ПО · Nukiest: 1 ПО · Особые шпионы: тайные ПО'),
    heading('ХОД'),
    body('1. Подготовка: новые стада, снятие беспорядков.'),
    body('2. Действия: движение, лечение и сражения.'),
    body('3. Ресурсы: два кубика, доход всех игроков.'),
    body('4. Сброс: оставить не больше 7 ресурсов.'),
    ...(['barn', 'armory', 'spy', 'nuke'] as const).map((kind, i) => column([heading(['АМБАР', 'АРСЕНАЛ', 'ШПИОН', 'ЯДЕРНЫЙ ЗАРЯД'][i]), body(cost(kind))], { gap: 6 })),
    heading('ВАЖНО'),
    body('Стадо: 2 здоровья. Действие — двигаться или лечиться. Один регион нельзя атаковать дважды за ход.'),
    body('Арсенал: +1 урон в каждом раунде. Ядерный удар: 1 урон каждому стаду. Защитник может ответить ядерным ударом.'),
    body('Обмен с банком: 3 одинаковых → 1. Обмен между игроками: вне своего хода. Шпионов нельзя передавать.'),
    body('Цифровая адаптация на 3–4 игроков. Фиксированная карта отличается от карт печатного издания. Иллюстрации созданы по согласованному дизайну.'),
  ], { gap: 14 });
}

function gallery(): SceneNode {
  const entries: { kind: 'spy' | 'mutation'; key: string }[] = [...Object.keys(SPIES).map(key => ({ kind: 'spy' as const, key })), ...Object.keys(MUTATIONS).map(key => ({ kind: 'mutation' as const, key }))];
  return column([
    text('КАРТОЧКИ ИГРЫ', { color: PAPER, weight: 'bold' }),
    cardDeck(entries.map(({ kind, key }) => detailedCard(kind, key, kind === 'spy' ? `В колоде: ${SPIES[key].count}` : 'Постоянная способность')), 'fr-gallery'),
  ], { gap: 6, align: 'center' });
}

function phone(s: DisplayState, pid: string): SceneNode {
  const p = s.players[pid]; if (!p) return text('Места заняты. Дождитесь следующей партии.');
  const view = s.views[pid] ?? { page: 0, tab: 'game' as const };
  const nav = row(([
    ['game', 'Игра'], ['cards', 'Карты'], ['help', 'Правила'],
  ] as const).map(([tab, label]) => button(label, 'fr-tab', {
    payload: tab, variant: view.tab === tab ? 'primary' : 'ghost',
  })), { gap: 5, align: 'center' });
  const heading = paperPanel(row([portraitArt(p.species, 50), column([title(p.name.slice(0, 20)), small(`${points(s, pid, true)} / 10 ПО · ${PHASES[s.phase]}`)], { gap: 4 })], { gap: 10 }), 306, 70);
  if (view.tab !== 'game') return column([nav, view.tab === 'help' ? help() : gallery()], { gap: 10, align: 'center' });
  const resources = [RESOURCES.slice(0, 3), RESOURCES.slice(3)].map(rs => row(rs.map(r => paperPanel(column([resourceArt(r, 55), title(String(p.resources[r]), 'm'), small(RESOURCE_LABELS[r])], { gap: 2, align: 'center' }), 94, 110)), { gap: 7, align: 'center' }));
  const controls = possibleActions(s, pid).map(a => button(a.label, a.type, { payload: a.payload, disabled: a.disabled, variant: /nuke|attack/.test(a.type) ? 'danger' : 'primary' }));
  const dice = s.dice.map(value => value.replaceAll('blank', '·').replaceAll('farmer', '♟').replaceAll('gun', '⚔').replace(/wood|brick|wheat|plutonium|weapons/g, key => RESOURCE_LABELS[key as Resource]));
  const humanIntel = p.mutation === 'adorable' ? s.regions.filter(r => r.owner === pid && r.humans > 0).map(r => `Регион ${r.id}: ${r.humans} чел.`) : [];
  return column([
    heading, nav,
    ...(s.winner ? [paperPanel(title(`Победил: ${s.players[s.winner]?.name}`, 'l'), 306, 54)] : []),
    ...(s.phase === 'lobby' ? [paperPanel(column([title('СОБЕРИТЕ 3–4 ИГРОКОВ'), small(`${s.order.length} за столом. Начинает создатель.`)], { gap: 7, align: 'center' }), 306, 74)] : []),
    ...resources,
    ...(dice.length ? [paperPanel(column([title('ПОСЛЕДНИЕ КУБИКИ', 's'), ...dice.map(value => small(value, INK))], { gap: 5, align: 'center' }), 306, 64)] : []),
    ...(humanIntel.length ? [paperPanel(column([title('ВАШИ СОЮЗНИКИ', 's'), ...humanIntel.map(value => small(value))], { gap: 4, align: 'center' }), 306, 64)] : []),
    ...(controls.length ? [text('ВАШИ ДЕЙСТВИЯ', { weight: 'bold', color: PAPER }), ...controls] : [text('Дождитесь действия другого игрока.', { color: PAPER })]),
    cardDeck([
      ...(p.mutation ? [detailedCard('mutation', p.mutation)] : []),
      ...(!p.mutation ? p.mutationChoices.map(key => detailedCard('mutation', key, 'Выберите кнопкой выше')) : []),
      ...p.spies.map(card => detailedCard('spy', card.kind, SPIES[card.kind]?.vp ? 'Тайное победное очко' : card.bought === s.turnNumber ? 'Куплена в этот ход' : 'Готова к использованию')),
    ], `fr-hand-${pid}-${p.mutation ?? 'choice'}-${p.spies.map(card => card.id).join('-')}`),
    paperPanel(small('Карты ресурсов и шпионы видны только вам.'), 306, 40),
  ], { gap: 10, align: 'center' });
}

export const game: Game<DisplayState> = {
  id: 'farms-race', title: 'Farms Race — война ферм',
  description: 'Мутировавшие фермы: захватывайте земли, стройте арсеналы, разыгрывайте шпионов и запускайте ядерные заряды. До 10 очков. Можно одному с ботами.',
  icon: '☢️', minPlayers: 3, maxPlayers: 4,
  assets: { ...assets, blank: CLEAR },
  setup: () => ({ ...createState(), views: {}, botIds: [], botElapsed: 0, botMemory: createBotMemory() }),
  onJoin(ctx, player) {
    onJoin(ctx, player);
    if (ctx.state.phase === 'lobby') ctx.state.order.sort((a, b) => Number(ctx.state.botIds.includes(a)) - Number(ctx.state.botIds.includes(b)));
  },
  onLeave,
  onAction(ctx, action) {
    if (!ctx.playerIds.includes(action.playerId)) return;
    if (action.type === 'fr-add-bot') {
      const s = ctx.state;
      if (s.phase !== 'lobby' || s.order.length >= 4 || action.playerId !== s.order.find(id => !s.botIds.includes(id))) return;
      const id = `__fr_bot_${s.botIds.length + 1}`;
      onJoin(ctx, { id, name: `Бот ${s.botIds.length + 1}`, connected: true });
      if (s.order.includes(id)) s.botIds.push(id);
      return;
    }
    if (action.type === 'fr-tab' && ['game', 'help', 'cards'].includes(String(action.payload))) {
      ctx.state.views[action.playerId] = { tab: action.payload as View['tab'], page: 0 }; return;
    }
    if (action.type === 'fr-page' && Number.isInteger(action.payload) && Number(action.payload) >= 0 && Number(action.payload) < 8) {
      ctx.state.views[action.playerId] = { tab: 'cards', page: Number(action.payload) }; return;
    }
    onAction(ctx, action);
  },
  tick(ctx, dtMs) {
    if (ctx.state.phase === 'lobby' || ctx.state.phase === 'finished') return;
    ctx.state.botElapsed += dtMs;
    if (ctx.state.botElapsed < 800) return;
    ctx.state.botElapsed = 0;
    stepBots(ctx, ctx.state.botIds, ctx.state.botMemory);
  },
  render(ctx) {
    return { lobby: ctx.state.phase === 'lobby', public: publicScene(ctx.state), players: Object.fromEntries(ctx.players.map(p => [p.id, phone(ctx.state, p.id)])) };
  },
};
