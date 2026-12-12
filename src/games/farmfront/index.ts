import type { Game, SceneNode } from '../../sdk/types.js';
import { button, cardDeck, column, image, row, spacer, stack, text } from '../../sdk/scene.js';
import { COSTS, MUTATIONS, RESOURCES, RESOURCE_LABELS, RESOURCE_LABELS_EN, SPECIES, SPIES, type Resource } from './cards.js';
import { active, createState, onAction, onJoin, onLeave, points, possibleActions, tr, type State, type Region } from './rules.js';
import { assets, INK, MUTED, PAPER, paperPanel, portraitArt, resourceArt, spyArt, surface, terrainArt, cardArt } from './art.js';
import { createBotMemory, stepBots } from './bots.js';

type View = { page: number; tab: 'game' | 'help' | 'cards' };
type DisplayState = State & { views: Record<string, View>; botIds: string[]; botElapsed: number; botMemory: ReturnType<typeof createBotMemory> };
const CLEAR = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==';
const PHASES_RU: Record<string, string> = { lobby: 'Сбор игроков', setup: 'Выбор мутации и региона', preparation: 'Подготовка', actions: 'Действия', resources: 'Производство', discard: 'Завершение хода', finished: 'Партия завершена' };
const PHASES_EN: Record<string, string> = { lobby: 'Gathering players', setup: 'Mutation & region setup', preparation: 'Preparation', actions: 'Actions', resources: 'Production', discard: 'End of turn', finished: 'Game over' };
const phaseLabel = (s: Pick<State, 'language'>, phase: string) => (s.language === 'en' ? PHASES_EN : PHASES_RU)[phase] ?? phase;
const resLabel = (s: Pick<State, 'language'>, r: Resource) => (s.language === 'en' ? RESOURCE_LABELS_EN[r] : RESOURCE_LABELS[r]);
const title = (value: string, size: 's' | 'm' | 'l' | 'xl' = 'm') => text(value, { color: INK, weight: 'bold', size });
const small = (value: string, color = MUTED) => text(value, { color, size: 's' });
const total = (resources: Record<Resource, number>) => RESOURCES.reduce((n, r) => n + resources[r], 0);
const blank = (width: number, height = 1) => image('blank', { width: Math.max(1, width), height });
const cost = (s: Pick<State, 'language'>, kind: string) => RESOURCES.filter(r => COSTS[kind][r]).map(r => `${COSTS[kind][r]} ${resLabel(s, r).toLowerCase()}`).join(' · ');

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
  if (!s.regions.length) return paperPanel(column([title(tr(s, 'ЗЕМЛИ ФЕРМ', 'FARMLANDS'), 'l'), small(tr(s, 'Карта появится после старта', 'Map appears after start'))], { align: 'center', gap: 8 }), 350, 240);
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
    row([portraitArt(p.species, 40), column([title(p.name.slice(0, 11), 's'), small(species ? tr(s, species.name, species.en) : p.species)], { gap: 2 })], { gap: 6 }),
    title(`${points(s, pid)} / 10 ${tr(s, 'ПО', 'VP')}${active(s) === pid ? ' ◀' : ''}`, 'm'),
    small(tr(s, `Ресурсы: ${total(p.resources)} · шпионы: ${p.spies.length}`, `Resources: ${total(p.resources)} · spies: ${p.spies.length}`)),
    small(tr(s, `☢ ${p.nukes} · захваты ${p.conquest}`, `☢ ${p.nukes} · conquests ${p.conquest}`)),
    small(p.mutation ? (tr(s, MUTATIONS[p.mutation]?.name ?? p.mutation, MUTATIONS[p.mutation]?.enName ?? p.mutation)) : tr(s, 'Мутация не выбрана', 'No mutation chosen')),
    small(p.eliminated ? tr(s, 'Выбыли', 'Eliminated') : p.connected ? tr(s, 'В игре', 'In game') : tr(s, 'Нет связи', 'Disconnected')),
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
    text('FARMFRONT', { size: 'xl', weight: 'bold', color: PAPER }),
    text(tr(s, `За столом: ${s.order.length} / 4 · ботов: ${s.botIds.length}`, `At table: ${s.order.length} / 4 · bots: ${s.botIds.length}`), { size: 'l', color: PAPER }),
    text(tr(s, 'Подключитесь телефоном, добавьте ботов и нажмите «Начать».', 'Join by phone, add bots and press Start.'), { color: PAPER }),
    row(s.order.map(pid => playerMat(s, pid)), { gap: 12, align: 'center' }),
    row([
      button(tr(s, '＋ Добавить бота', '＋ Add bot'), 'fr-add-bot', { disabled: s.order.length === 0 || s.order.length >= 4 }),
      button(tr(s, 'Начать партию', 'Start game'), 'start', { disabled: s.order.length < 3 }),
    ], { gap: 16, align: 'center' }),
    text(s.order.length === 0 ? tr(s, 'Сначала подключите хотя бы один телефон.', 'Connect at least one phone first.') : tr(s, 'Для партии нужны 3–4 участника: люди и боты.', '3–4 players needed: humans and bots.'), { size: 's', color: PAPER }),
  ], { gap: 20, align: 'center' });
  const current = active(s), leader = current ? s.players[current]?.name : '';
  const status = s.winner ? tr(s, `Победа: ${s.players[s.winner]?.name ?? s.winner}`, `Winner: ${s.players[s.winner]?.name ?? s.winner}`) : s.combat ? tr(s, `Бой за регион ${s.combat.region} · ${s.players[s.combat.attacker].name}`, `Battle for region ${s.combat.region} · ${s.players[s.combat.attacker].name}`) : s.nuke ? tr(s, `Ядерный удар · регион ${s.nuke.region}`, `Nuclear strike · region ${s.nuke.region}`) : `${phaseLabel(s, s.phase)}${leader ? ` · ${leader}` : ''}`;
  const left = s.order.filter((_, i) => i % 2 === 0), right = s.order.filter((_, i) => i % 2 === 1);
  const battle = s.combat ? s.regions.find(r => r.id === s.combat!.region) : undefined;
  const battleText = battle && s.combat ? `${s.players[s.combat.attacker].name}: ${battle.herds.filter(h => h.owner === s.combat!.attacker).length} ${tr(s, 'стад', 'herds')}\n${s.combat.defender ? s.players[s.combat.defender].name : tr(s, 'Люди', 'Humans')}: ${battle.herds.filter(h => h.owner !== s.combat!.attacker).length + battle.humans} ${tr(s, 'бойцов', 'fighters')}` : s.dice.filter(d => !d.includes(':')).map(d => (RESOURCE_LABELS_EN as Record<string, string>)[d] || (RESOURCE_LABELS as Record<string, string>)[d] ? resLabel(s, d as Resource) : d).join(' + ');
  const center = column([bank(s), board(s), ...(battleText ? [paperPanel(small(battleText, INK), 310, 42)] : [])], { gap: 8, align: 'center' });
  const deck = paperPanel(row([spyArt(36), column([title(tr(s, `Шпионы: ${s.deck.length}`, `Spies: ${s.deck.length}`), 's'), small(tr(s, `Сброс: ${s.discard.length}`, `Discard: ${s.discard.length}`))], { gap: 2 })], { gap: 6 }), 174, 54);
  const award = paperPanel(row([surface(2, 40, 40), column([title(tr(s, 'NUKIEST · 1 ПО', 'NUKIEST · 1 VP'), 's'), small(s.nukiest ? s.players[s.nukiest].name.slice(0, 14) : tr(s, 'Награда свободна', 'Unclaimed'))], { gap: 2 })], { gap: 4 }), 174, 54);
  const layout = row([column([...left.map(pid => playerMat(s, pid)), deck], { gap: 8 }), center, column([...right.map(pid => playerMat(s, pid)), award], { gap: 8 })], { gap: 12, align: 'center' });
  return column([
    stack([surface(3, 780, 50), title('FARMFRONT', 'xl')]),
    paperPanel(title(status, 'm'), 780, 34),
    stack([surface(0, 780, 430), layout]),
    paperPanel(column([
      small(tr(s, '⌂ Амбар · ▣ Арсенал · стада: здоровые/раненые · ♟? Люди · ! Беспорядки', '⌂ Barn · ▣ Armory · herds: healthy/wounded · ♟? Humans · ! Turmoil')),
      small((s.log.at(-1) ?? tr(s, 'Подключите 3–4 игроков. Управление — на телефонах.', 'Connect 3–4 players. Controls are on phones.')).slice(0, 106)),
    ], { gap: 2, align: 'center' }), 780, 48),
  ], { gap: 4, align: 'center' });
}

function detailedCard(s: Pick<State, 'language'>, kind: 'spy' | 'mutation', key: string, note = ''): SceneNode {
  const card = kind === 'spy' ? SPIES[key] : MUTATIONS[key];
  if (!card) return small(tr(s, 'Неизвестная карточка', 'Unknown card'));
  return paperPanel(column([
    title(tr(s, card.name, card.enName), 'm'),
    cardArt(kind, key, 100),
    small(tr(s, kind === 'spy' ? 'ШПИОН' : 'МУТАЦИЯ', kind === 'spy' ? 'SPY' : 'MUTATION')),
    ...(note ? [small(note)] : []),
    text(tr(s, card.text, card.enText), { color: INK, size: 'm' }),
  ], { gap: 8, align: 'center' }), 306, 240);
}

function help(s: Pick<State, 'language'>): SceneNode {
  // Plain flowing text: decorative paper edges must never hide the rules.
  const heading = (value: string) => text(value, { color: PAPER, weight: 'bold', size: 'm' });
  const body = (value: string) => text(value, { color: PAPER, size: 'm' });
  return column([
    heading(tr(s, 'ПАМЯТКА ФЕРМЕРА', 'FARMER’S GUIDE')),
    body(tr(s, 'Победа: первым набрать 10 ПО.', 'Victory: first to reach 10 VP.')),
    body(tr(s, 'Амбар: 1 ПО · арсенал: 2 ПО · Захват: 1 ПО · Nukiest: 1 ПО · Особые шпионы: тайные ПО', 'Barn: 1 VP · Armory: 2 VP · Conquest: 1 VP · Nukiest: 1 VP · Special spies: secret VP')),
    heading(tr(s, 'ХОД', 'TURN')),
    body(tr(s, '1. Подготовка: новые стада, снятие беспорядков.', '1. Preparation: spawn herds, clear turmoil.')),
    body(tr(s, '2. Действия: движение, лечение и сражения.', '2. Actions: move, heal, and battle.')),
    body(tr(s, '3. Ресурсы: два кубика, доход всех игроков.', '3. Resources: two dice, income for all players.')),
    body(tr(s, '4. Сброс: оставить не больше 7 ресурсов.', '4. Discard: keep at most 7 resources.')),
    ...(['barn', 'armory', 'spy', 'nuke'] as const).map((kind, i) => column([heading(tr(s, ['АМБАР', 'АРСЕНАЛ', 'ШПИОН', 'ЯДЕРНЫЙ ЗАРЯД'][i], ['BARN', 'ARMORY', 'SPY', 'NUCLEAR WARHEAD'][i])), body(cost(s, kind))], { gap: 6 })),
    heading(tr(s, 'ВАЖНО', 'IMPORTANT')),
    body(tr(s, 'Стадо: 2 здоровья. Действие — двигаться или лечиться. Один регион нельзя атаковать дважды за ход.', 'Herd: 2 HP. One action: move or heal. A region cannot be attacked twice in one turn.')),
    body(tr(s, 'Арсенал: +1 урон в каждом раунде. Ядерный удар: 1 урон каждому стаду. Защитник может ответить ядерным ударом.', 'Armory: +1 damage per round. Nuclear strike: 1 damage to each herd. Defender may retaliate with a nuke.')),
    body(tr(s, 'Обмен с банком: 3 одинаковых → 1. Обмен между игроками: вне своего хода. Шпионов нельзя передавать.', 'Bank trade: 3 matching → 1. Player trade: off-turn only. Spies cannot be traded.')),
    body(tr(s, 'Цифровая адаптация на 3–4 игроков. Фиксированная карта отличается от карт печатного издания. Иллюстрации созданы по согласованному дизайну.', 'Digital adaptation for 3–4 players. Fixed map differs from the printed edition. Illustrations follow the agreed design.')),
  ], { gap: 14 });
}

function gallery(s: Pick<State, 'language'>): SceneNode {
  const entries: { kind: 'spy' | 'mutation'; key: string }[] = [...Object.keys(SPIES).map(key => ({ kind: 'spy' as const, key })), ...Object.keys(MUTATIONS).map(key => ({ kind: 'mutation' as const, key }))];
  return column([
    text(tr(s, 'КАРТОЧКИ ИГРЫ', 'GAME CARDS'), { color: PAPER, weight: 'bold' }),
    cardDeck(entries.map(({ kind, key }) => detailedCard(s, kind, key, kind === 'spy' ? tr(s, `В колоде: ${SPIES[key].count}`, `In deck: ${SPIES[key].count}`) : tr(s, 'Постоянная способность', 'Passive ability'))), 'fr-gallery'),
  ], { gap: 6, align: 'center' });
}

function phone(s: DisplayState, pid: string): SceneNode {
  const p = s.players[pid]; if (!p) return text(tr(s, 'Места заняты. Дождитесь следующей партии.', 'Seats are full. Wait for the next game.'), { key: `language:${s.language}` });
  const view = s.views[pid] ?? { page: 0, tab: 'game' as const };
  const nav = row(([
    ['game', tr(s, 'Игра', 'Game')], ['cards', tr(s, 'Карты', 'Cards')], ['help', tr(s, 'Правила', 'Rules')],
  ] as const).map(([tab, label]) => button(label, 'fr-tab', {
    payload: tab, variant: view.tab === tab ? 'primary' : 'ghost',
  })), { gap: 5, align: 'center' });
  const heading = paperPanel(row([portraitArt(p.species, 50), column([title(p.name.slice(0, 20)), small(`${points(s, pid, true)} / 10 ${tr(s, 'ПО', 'VP')} · ${phaseLabel(s, s.phase)}`)], { gap: 4 })], { gap: 10 }), 306, 70);
  if (view.tab !== 'game') return column([nav, view.tab === 'help' ? help(s) : gallery(s)], { gap: 10, align: 'center', key: `language:${s.language}` });
  const resources = [RESOURCES.slice(0, 3), RESOURCES.slice(3)].map(rs => row(rs.map(r => paperPanel(column([resourceArt(r, 55), title(String(p.resources[r]), 'm'), small(resLabel(s, r))], { gap: 2, align: 'center' }), 94, 110)), { gap: 7, align: 'center' }));
  const controls = possibleActions(s, pid).map(a => button(a.label, a.type, { payload: a.payload, disabled: a.disabled, variant: /nuke|attack/.test(a.type) ? 'danger' : 'primary' }));
  const dice = s.dice.map(value => value.replaceAll('blank', '·').replaceAll('farmer', '♟').replaceAll('gun', '⚔').replace(/wood|brick|wheat|plutonium|weapons/g, key => resLabel(s, key as Resource)));
  const humanIntel = p.mutation === 'adorable' ? s.regions.filter(r => r.owner === pid && r.humans > 0).map(r => tr(s, `Регион ${r.id}: ${r.humans} чел.`, `Region ${r.id}: ${r.humans} humans`)) : [];
  const langToggle = row([
    button('Русский', 'language', { payload: 'ru', variant: s.language === 'ru' ? 'primary' : 'ghost' }),
    button('English', 'language', { payload: 'en', variant: s.language === 'en' ? 'primary' : 'ghost' }),
  ], { gap: 8, align: 'center' });
  return column([
    heading, nav,
    ...(s.winner ? [paperPanel(title(tr(s, `Победил: ${s.players[s.winner]?.name}`, `Winner: ${s.players[s.winner]?.name}`), 'l'), 306, 54)] : []),
    ...(s.phase === 'lobby' ? [paperPanel(column([title(tr(s, 'СОБЕРИТЕ 3–4 ИГРОКОВ', 'GATHER 3–4 PLAYERS')), small(tr(s, `${s.order.length} за столом. Начинает создатель.`, `${s.order.length} at table. Host starts.`))], { gap: 7, align: 'center' }), 306, 74), langToggle] : []),
    ...resources,
    ...(dice.length ? [paperPanel(column([title(tr(s, 'ПОСЛЕДНИЕ КУБИКИ', 'LAST DICE'), 's'), ...dice.map(value => small(value, INK))], { gap: 5, align: 'center' }), 306, 64)] : []),
    ...(humanIntel.length ? [paperPanel(column([title(tr(s, 'ВАШИ СОЮЗНИКИ', 'YOUR ALLIES'), 's'), ...humanIntel.map(value => small(value))], { gap: 4, align: 'center' }), 306, 64)] : []),
    ...(controls.length ? [text(tr(s, 'ВАШИ ДЕЙСТВИЯ', 'YOUR ACTIONS'), { weight: 'bold', color: PAPER }), ...controls] : [text(tr(s, 'Дождитесь действия другого игрока.', 'Wait for another player’s action.'), { color: PAPER })]),
    cardDeck([
      ...(p.mutation ? [detailedCard(s, 'mutation', p.mutation)] : []),
      ...(!p.mutation ? p.mutationChoices.map(key => detailedCard(s, 'mutation', key, tr(s, 'Выберите кнопкой выше', 'Choose with a button above'))) : []),
      ...p.spies.map(card => detailedCard(s, 'spy', card.kind, SPIES[card.kind]?.vp ? tr(s, 'Тайное победное очко', 'Secret victory point') : card.bought === s.turnNumber ? tr(s, 'Куплена в этот ход', 'Bought this turn') : tr(s, 'Готова к использованию', 'Ready to play'))),
    ], `fr-hand-${pid}-${p.mutation ?? 'choice'}-${p.spies.map(card => card.id).join('-')}`),
    paperPanel(small(tr(s, 'Карты ресурсов и шпионы видны только вам.', 'Resource and spy cards are visible only to you.')), 306, 40),
  ], { gap: 10, align: 'center', key: `language:${s.language}` });
}

export const game: Game<DisplayState> = {
  id: 'farmfront', title: 'Битва ферм',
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
    if (action.type === 'language' && ctx.state.phase === 'lobby' && (action.payload === 'ru' || action.payload === 'en')) {
      ctx.state.language = action.payload;
      return;
    }
    if (!ctx.playerIds.includes(action.playerId)) return;
    if (action.type === 'fr-add-bot') {
      const s = ctx.state;
      if (s.phase !== 'lobby' || s.order.length >= 4 || action.playerId !== s.order.find(id => !s.botIds.includes(id))) return;
      const id = `__fr_bot_${s.botIds.length + 1}`;
      onJoin(ctx, { id, name: `${tr(s, 'Бот', 'Bot')} ${s.botIds.length + 1}`, connected: true });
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
