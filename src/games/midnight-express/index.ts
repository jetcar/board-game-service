import type { Ctx, Game, SceneNode } from "../../sdk/types.js";
import { button, column, divider, image, row, text } from "../../sdk/scene.js";
import atlas from "./assets/action-atlas.png";
import locomotive from "./assets/train-locomotive-approved.webp";
import openWagon from "./assets/train-wagon-approved.webp";
import lootIcons from "./assets/loot-icons-approved.webp";

type Card = "move" | "climb" | "punch" | "shoot" | "marshal" | "loot";
type Direction = -1 | 1;
type LootKind = "purse" | "jewel" | "strongbox";
interface Loot { kind: LootKind; value: number }
interface Order { card: number; direction: Direction }
interface Bandit {
  id: string; name: string; color: string; token: string; car: number; roof: boolean;
  loot: Loot[]; hits: number; ammo: number; hand: Card[]; plan: Order[]; ready: boolean; connected: boolean; placed: boolean; isBot?: boolean;
}
export interface State {
  language: "en" | "ru";
  phase: "lobby" | "positioning" | "planning" | "resolving" | "finished";
  round: number; bandits: Bandit[]; marshal: number; marshalDirection: Direction;
  floorLoot: Loot[][]; roofLoot: Loot[][]; queue: { id: string; order: Order }[];
  resolved: number; event: string; history: string[]; winners: string[]; timer: number | null;
}
const tr = (s: State, ru: string, en: string) => s.language === "en" ? en : ru;
const WAGON_NAMES_EN = ["Mail", "Saloon", "Compartment", "Baggage"];
const WAGON_NAMES = ["Почта", "Салон", "Купе", "Багаж"];
const CARDS: Card[] = ["move", "climb", "punch", "shoot", "marshal", "loot"];
const LABELS: Record<Card, string> = {
  move: "Переход", climb: "Лестница", punch: "Удар и кража", shoot: "Выстрел", marshal: "Маршал", loot: "Добыча",
};
const EN_LABELS: Record<Card, string> = { move: "Move", climb: "Climb", punch: "Punch and steal", shoot: "Shoot", marshal: "Marshal", loot: "Loot" };
const labels = (s: State) => s.language === "en" ? EN_LABELS : LABELS;
const ART: Record<Card, number> = { move: 1, climb: 1, punch: 2, shoot: 3, marshal: 4, loot: 5 };
const COLORS = ["#EF3932", "#168DE0", "#78C52B", "#B638D4"];
const TOKENS = ["◆", "●", "▲", "■"];
const clamp = (s: State, car: number) => Math.max(0, Math.min(s.bandits.length, car));
const carName = (s: State, car: number) => car === 0 ? tr(s, "Локомотив", "Locomotive") : (s.language === "en" ? WAGON_NAMES_EN : WAGON_NAMES)[(car - 1) % WAGON_NAMES.length];
const total = (items: Loot[]) => items.reduce((sum, item) => sum + item.value, 0);
const score = (p: Bandit) => total(p.loot) + p.hits * 150;
const countLoot = (items: Loot[], kind: LootKind) => items.filter(item => item.kind === kind).length;
const startLoot = (ctx: Ctx<State>, wagonCount: number): Loot[][] => {
  const purseValues = [250, 300, 350, 400, 450, 500];
  const jewelValues = [500, 750, 1000];
  return Array.from({ length: wagonCount + 1 }, (_, car) => {
    if (car === 0) return [{ kind: "strongbox", value: 1000 }];
    const mix: LootKind[][] = [["purse", "purse"], ["jewel", "purse"], ["purse", "jewel"], ["purse", "purse"]];
    return mix[(car - 1) % mix.length].map(kind => ({
      kind,
      value: kind === "purse" ? purseValues[Math.floor(ctx.rng() * purseValues.length)] :
        kind === "jewel" ? jewelValues[Math.floor(ctx.rng() * jewelValues.length)] : 1000,
    }));
  });
};
const portrait = (tile: number, size = 52): SceneNode => image("actions", {
  width: size, height: size, crop: { x: (tile % 2) / 2, y: Math.floor(tile / 2) / 3, width: .5, height: 1 / 3 },
});
function note(s: State, message: string) {
  s.event = message;
  s.history = [message, ...s.history].slice(0, 3);
}
function deal(ctx: Ctx<State>, p: Bandit) {
  p.hand = [...CARDS, CARDS[Math.floor(ctx.rng() * CARDS.length)]];
  for (let i = p.hand.length - 1; i > 0; i--) {
    const j = Math.floor(ctx.rng() * (i + 1));
    [p.hand[i], p.hand[j]] = [p.hand[j], p.hand[i]];
  }
  p.plan = []; p.ready = false;
  if (!p.connected) {
    p.plan = [0, 1, 2].map(card => ({ card, direction: -1 }));
    p.ready = true;
  }
}
function planBot(ctx: Ctx<State>, p: Bandit) {
  const s = ctx.state;
  p.plan = [];
  let car = p.car;
  let roof = p.roof;
  while (p.plan.length < 3) {
    let choice: Order | undefined;
    let best = -Infinity;
    for (let card = 0; card < p.hand.length; card++) {
      if (p.plan.some(order => order.card === card)) continue;
      const kind = p.hand[card];
      for (const direction of (kind === "move" || kind === "shoot" || kind === "punch" || kind === "marshal" ? [-1, 1] as const : [1] as const)) {
        let value = -10;
        if (kind === "loot") value = Math.max(0, ...((roof ? s.roofLoot : s.floorLoot)[car].map(item => item.value))) * 0.2;
        else if (kind === "climb") value = Math.max(0, ...(roof ? s.floorLoot : s.roofLoot)[car].map(item => item.value)) * 0.16 + (roof ? -1 : 0);
        else if (kind === "move") {
          const destination = clamp(s, car + direction * (roof ? 2 : 1));
          const pile = roof ? s.roofLoot : s.floorLoot;
          value = Math.max(0, ...pile[destination].map(item => item.value)) * 0.08 + (destination === car ? -2 : 0);
          if (destination === s.marshal && !roof) value -= 15;
        } else if (kind === "punch") {
          const target = s.bandits.find(other => other.id !== p.id && other.car === car && other.roof === roof);
          value = target ? 30 + Math.max(0, ...target.loot.map(item => item.value)) * 0.12 : -8;
        } else if (kind === "shoot") {
          const target = s.bandits.filter(other => other.id !== p.id && other.roof === roof &&
            (other.car - car) * direction > 0 && (roof || Math.abs(other.car - car) === 1))
            .sort((a, b) => Math.abs(a.car - car) - Math.abs(b.car - car))[0];
          value = p.ammo > 0 && target ? 26 : -7;
        } else if (kind === "marshal") value = !roof && s.marshal + direction === car ? -4 : -9;
        value += ctx.rng() * 0.01;
        if (value > best) { best = value; choice = { card, direction }; }
      }
    }
    if (!choice) break;
    p.plan.push(choice);
    const kind = p.hand[choice.card];
    if (kind === "move") car = clamp(s, car + choice.direction * (roof ? 2 : 1));
    if (kind === "climb") roof = !roof;
  }
  p.ready = true;
}
function drop(s: State, p: Bandit) {
  if (!p.loot.length) return;
  const index = p.loot.reduce((best, item, i) => item.value < p.loot[best].value ? i : best, 0);
  const [value] = p.loot.splice(index, 1);
  (p.roof ? s.roofLoot : s.floorLoot)[p.car].push(value);
}
function marshalEncounter(s: State) {
  for (const p of s.bandits) {
    if (!p.roof && p.car === s.marshal) {
      drop(s, p); p.roof = true;
      note(s, tr(s, `${p.name} встречает маршала: теряет мешок и бежит на крышу.`, `${p.name} meets the marshal: drops loot and flees to the roof.`));
    }
  }
}
function nextRound(ctx: Ctx<State>) {
  const s = ctx.state;
  if (s.round === 5) {
    s.phase = "finished";
    const best = Math.max(...s.bandits.map(score));
    s.winners = s.bandits.filter(p => score(p) === best).map(p => p.id);
    note(s, tr(s, `Ограбление завершено! Лучший результат: $${best}.`, `The robbery is over! Best score: $${best}.`));
    return;
  }
  s.round++; s.phase = "planning"; s.queue = []; s.resolved = 0;
  for (const p of s.bandits) {
    deal(ctx, p);
    if (p.isBot) planBot(ctx, p);
  }
  note(s, tr(s, `Раунд ${s.round}: тайно выберите 3 карты и подтвердите план.`, `Round ${s.round}: secretly choose 3 cards and confirm your plan.`));
  beginResolution(ctx);
}
function execute(s: State, p: Bandit, order: Order) {
  const card = p.hand[order.card];
  const dir = order.direction;
  note(s, `${p.name}: ${labels(s)[card]}.`);
  if (card === "move") {
    p.car = clamp(s, p.car + dir * (p.roof ? 2 : 1));
    note(s, `${p.name} → ${carName(s, p.car)}, ${p.roof ? tr(s, "крыша", "roof") : tr(s, "внутри", "inside")}.`);
    marshalEncounter(s);
  } else if (card === "climb") {
    p.roof = !p.roof;
    note(s, `${p.name}: ${p.roof ? tr(s, "поднялся на крышу", "climbed onto the roof") : tr(s, "спустился в вагон", "climbed into the car")}.`);
    marshalEncounter(s);
  } else if (card === "loot") {
    if (!p.roof && p.car === s.marshal) {
      note(s, tr(s, `${p.name}: маршал охраняет добычу.`, `${p.name}: the marshal is guarding the loot.`));
      return;
    }
    const pile = (p.roof ? s.roofLoot : s.floorLoot)[p.car];
    if (pile.length) {
      const value = pile.reduce((best, item) => item.value > best.value ? item : best);
      p.loot.push(...pile.splice(pile.indexOf(value), 1)); note(s, tr(s, `${p.name} забирает добычу.`, `${p.name} takes the loot.`));
    } else note(s, tr(s, `${p.name}: здесь нет добычи.`, `${p.name}: there is no loot here.`));
  } else if (card === "marshal") {
    s.marshal = clamp(s, s.marshal + dir);
    note(s, tr(s, `${p.name} направляет маршала: ${carName(s, s.marshal)}.`, `${p.name} moves the marshal to ${carName(s, s.marshal)}.`));
    marshalEncounter(s);
  } else if (card === "punch") {
    const target = s.bandits.find(other => other.id !== p.id && other.car === p.car && other.roof === p.roof);
    if (!target) { note(s, tr(s, `${p.name}: удар в пустоту.`, `${p.name}: the punch misses.`)); return; }
    const value = target.loot.length ? target.loot.reduce((best, item) => item.value > best.value ? item : best) : undefined;
    if (value) p.loot.push(...target.loot.splice(target.loot.indexOf(value), 1));
    target.car = clamp(s, target.car + dir);
    note(s, tr(s, `${p.name} бьёт ${target.name}${value ? " и крадёт добычу" : ""}; отталкивает к ${carName(s, target.car)}.`, `${p.name} punches ${target.name}${value ? " and steals loot" : ""}; pushes them toward ${carName(s, target.car)}.`));
    marshalEncounter(s);
  } else if (card === "shoot") {
    if (!p.ammo) { note(s, tr(s, `${p.name}: патроны кончились.`, `${p.name}: out of ammo.`)); return; }
    p.ammo--;
    const target = s.bandits.filter(other => other.id !== p.id && other.roof === p.roof &&
      (other.car - p.car) * dir > 0 && (p.roof || Math.abs(other.car - p.car) === 1))
      .sort((a, b) => Math.abs(a.car - p.car) - Math.abs(b.car - p.car))[0];
    if (target) {
      p.hits++; drop(s, target);
      note(s, tr(s, `${p.name} попадает в ${target.name}: +$150, цель роняет мешок.`, `${p.name} hits ${target.name}: +$150, the target drops loot.`));
    } else note(s, tr(s, `${p.name}: промах — цели по линии огня нет.`, `${p.name}: missed — no target in the line of fire.`));
  }
}
function scheduleStep(ctx: Ctx<State>) {
  const s = ctx.state;
  s.timer = ctx.setTimer(() => {
    s.timer = null;
    if (s.phase !== "resolving") return;
    const entry = s.queue[s.resolved++];
    if (entry) {
      const p = s.bandits.find(b => b.id === entry.id);
      if (p) execute(s, p, entry.order);
      scheduleStep(ctx);
    } else {
      if (s.marshal === s.bandits.length) s.marshalDirection = -1;
      if (s.marshal === 0) s.marshalDirection = 1;
      s.marshal += s.marshalDirection;
      marshalEncounter(s);
      nextRound(ctx);
    }
  }, 1600);
}
function beginResolution(ctx: Ctx<State>) {
  const s = ctx.state;
  if (s.phase !== "planning" || !s.bandits.every(p => p.ready)) return;
  s.phase = "resolving"; s.queue = []; s.resolved = 0;
  const first = (s.round - 1) % s.bandits.length;
  for (let step = 0; step < 3; step++) {
    for (let offset = 0; offset < s.bandits.length; offset++) {
      const p = s.bandits[(first + offset) % s.bandits.length];
      s.queue.push({ id: p.id, order: p.plan[step] });
    }
  }
  note(s, tr(s, "Планы закрыты. Карты раскрываются по одной!", "Plans locked. Cards are revealed one at a time!"));
  scheduleStep(ctx);
}
function orderLabel(s: State, p: Bandit, o: Order) {
  const card = p.hand[o.card];
  return labels(s)[card] + (["move", "punch", "shoot", "marshal"].includes(card) ?
    (o.direction === -1 ? tr(s, " ← локомотив", " ← locomotive") : tr(s, " → хвост", " → rear")) : "");
}
function ranking(s: State): SceneNode[] {
  const players = s.phase === "finished" ? [...s.bandits].sort((a, b) => score(b) - score(a)) : s.bandits;
  return players.map(p => column([status(p), ...(s.phase === "finished" ? [text(`${s.winners.includes(p.id) ? "🏆 " : ""}$${score(p)}`, { color: p.color })] : [])], { gap: 4 }));
}
function status(p: Bandit): SceneNode {
  return { kind: "bandit-status", name: p.name, color: p.color, ammo: p.ammo,
    purses: countLoot(p.loot, "purse"), jewels: countLoot(p.loot, "jewel"), strongboxes: countLoot(p.loot, "strongbox") };
}
function phone(ctx: Ctx<State>, id: string): SceneNode {
  const s = ctx.state;
  const host = ctx.playerIds[0] === id;
  if (s.phase === "lobby") return column([
    portrait(0, 88), text(tr(s, "Полуночный экспресс", "Midnight Express"), { size: "xl", weight: "bold" }),
    text(tr(s, `Игроков: ${ctx.playerCount}/4`, `Players: ${ctx.playerCount}/4`)),
    ...(host ? [text(tr(s, "Язык игры", "Game language")), row([
      button("English", "language", { payload: { language: "en" }, disabled: s.language === "en" }),
      button("Русский", "language", { payload: { language: "ru" }, disabled: s.language === "ru" }),
    ], { gap: 8 }), button(tr(s, "Начать с игроками", "Start with players"), "start", { disabled: ctx.playerCount < 2 || ctx.playerCount > 4 }),
      button(tr(s, "Играть с ботом", "Play with a bot"), "start-bot", { disabled: ctx.playerCount < 1 || ctx.playerCount > 3 })] : [text(tr(s, "Ждём запуска от первого игрока.", "Waiting for the host to start."))]),
  ], { gap: 10 });
  const p = s.bandits.find(b => b.id === id);
  if (!p) return column([text(tr(s, "Вы зритель. Присоединитесь к следующей партии.", "You are spectating. Join the next game."))]);
  const header: SceneNode[] = [
    status(p),
    text(s.round ? tr(s, `Раунд ${s.round}/5`, `Round ${s.round}/5`) : tr(s, "Старт", "Start"), { size: "s" }),
  ];
  if (s.phase === "positioning") {
    if (p.placed) return column([...header, text(tr(s, `${carName(s, p.car)} выбрано · ждём остальных`, `${carName(s, p.car)} selected · waiting for others`), { weight: "bold" })], { gap: 8 });
    const caboose = s.bandits.length;
    const choices = [caboose, caboose - 1].map(car => button(
      tr(s, `🚃 ${carName(s, car)}\n${s.floorLoot[car].length} добычи`, `🚃 ${carName(s, car)}\n${s.floorLoot[car].length} loot items`),
      "place", { payload: { car }, disabled: p.placed },
    ));
    return column([...header, text(tr(s, "Старт: хвостовой вагон или соседний", "Start in the rear car or the car beside it"), { weight: "bold" }),
      row(choices, { gap: 8 })], { gap: 9 });
  }
  if (s.phase === "finished") return column([...header, text(s.winners.includes(id) ? tr(s, "🏆 Победа!", "🏆 You win!") : tr(s, "Партия завершена", "Game over"), { size: "xl" }),
    ...ranking(s), ...(host ? [button(tr(s, "Новая партия с игроками", "New game with players"), "start", { disabled: ctx.playerCount < 2 || ctx.playerCount > 4 }),
      button(tr(s, "Новая партия с ботом", "New game with a bot"), "start-bot", { disabled: ctx.playerCount < 1 || ctx.playerCount > 3 })] : [])], { gap: 10 });
  const slots = row([0, 1, 2].map(index => {
    const order = p.plan[index];
    return order
      ? column([portrait(ART[p.hand[order.card]], 40), text(`${index + 1} ${orderLabel(s, p, order).replace(labels(s)[p.hand[order.card]], "") || "✓"}`, { size: "s" })], { gap: 2, align: "center" })
      : column([portrait(0, 40), text(`${index + 1} ·`, { size: "s", color: "#A9B7C8" })], { gap: 2, align: "center" });
  }), { gap: 8 });
  header.push(text(s.phase === "resolving" ? tr(s, `Вскрытие · ${Math.min(s.resolved, s.queue.length)}/${s.queue.length}`, `Reveal · ${Math.min(s.resolved, s.queue.length)}/${s.queue.length}`) : tr(s, `План · 3 действия · ${p.plan.length}/3`, `Plan · 3 actions · ${p.plan.length}/3`), { weight: "bold" }), slots,
    text(tr(s, "← к локомотиву · хвост →", "← locomotive · rear →"), { size: "s", color: "#A9B7C8" }));
  if (s.phase === "resolving" || p.ready) return column([...header,
    text(s.phase === "resolving" ? tr(s, "Смотрите на общий экран.", "Watch the shared screen.") : tr(s, "План сохранён. Ждём игроков.", "Plan saved. Waiting for players."))], { gap: 8 });
  const cards: SceneNode[] = [];
  for (let index = 0; index < p.hand.length; index++) {
    const card = p.hand[index];
    const chosen = p.plan.some(o => o.card === index);
    const directed = ["move", "punch", "shoot", "marshal"].includes(card);
    cards.push(column([
      row([portrait(ART[card], 40), text(`${labels(s)[card]}${chosen ? " ✓" : ""}`, { size: "s", weight: "bold" })], { gap: 5, align: "center" }),
      row((directed ? [-1, 1] : [1]).map(direction => button(directed ? (direction === -1 ? "←" : "→") : "＋", "program", {
        payload: { round: s.round, card: index, direction }, disabled: chosen || p.plan.length === 3 || (card === "shoot" && p.ammo === 0),
      })), { gap: 5 }),
    ], { gap: 3 }));
  }
  const cardRows: SceneNode[] = [];
  for (let i = 0; i < cards.length; i += 2) cardRows.push(row(cards.slice(i, i + 2), { gap: 10, align: "center" }));
  return column([...header, row([button(tr(s, "Отменить", "Undo"), "undo", { payload: { round: s.round }, disabled: !p.plan.length, variant: "ghost" }),
    button(tr(s, "Готово", "Ready"), "confirm", { payload: { round: s.round }, disabled: p.plan.length !== 3 })], { gap: 8 }),
    ...cardRows], { gap: 8 });
}
function shared(ctx: Ctx<State>): SceneNode {
  const s = ctx.state;
  if (s.phase === "lobby") return column([
    row([portrait(0, 88), column([text(tr(s, "ПОЛУНОЧНЫЙ ЭКСПРЕСС", "MIDNIGHT EXPRESS"), { size: "xl", weight: "bold" }),
      text(tr(s, "5 раундов · 3 действия за раунд", "5 rounds · 3 actions per round"), { size: "l" })])], { gap: 16 }),
    text(tr(s, `Игроки: ${ctx.players.map(p => p.name).join(" · ") || "сканируйте QR"}`, `Players: ${ctx.players.map(p => p.name).join(" · ") || "scan the QR code"}`), { size: "l" }),
    text(tr(s, "Подключите телефоны и начинайте ограбление.", "Connect your phones and start the robbery.")),
  ], { gap: 12 });
  const first = s.bandits[(Math.max(0, s.round - 1)) % s.bandits.length];
  const train: SceneNode = { kind: "train", cars: s.floorLoot.map((floor, car) => ({
    kind: car === 0 ? "locomotive" : "wagon",
    label: carName(s, car),
    marshal: car === s.marshal,
    bandits: s.bandits.filter(p => p.placed && p.car === car).map(p => ({ color: p.color, level: p.roof ? "roof" : "inside" })),
    loot: (["purse", "jewel", "strongbox"] as const).flatMap(kind => [
      { kind, level: "inside" as const, count: floor.filter(item => item.kind === kind).length },
      { kind, level: "roof" as const, count: s.roofLoot[car].filter(item => item.kind === kind).length },
    ].filter(item => item.count > 0)),
  })) };
  const phaseLabel = s.phase === "positioning" ? tr(s, `РАССТАНОВКА · ${s.bandits.filter(p => p.placed).length}/${s.bandits.length} выбрали вагон`, `SETUP · ${s.bandits.filter(p => p.placed).length}/${s.bandits.length} chose a car`) :
    s.phase === "planning" ? tr(s, `ПЛАНИРОВАНИЕ · 3 действия · первым ${first.name}`, `PLANNING · 3 actions · ${first.name} goes first`) :
    s.phase === "resolving" ? tr(s, `ВСКРЫТИЕ · ${Math.min(s.resolved, s.queue.length)}/${s.queue.length}`, `REVEAL · ${Math.min(s.resolved, s.queue.length)}/${s.queue.length}`) : tr(s, "🏆 ФИНАЛ", "🏆 FINAL");
  return column([
    row([portrait(s.phase === "planning" ? 0 : 3, 56), column([
      text(tr(s, `ПОЛУНОЧНЫЙ ЭКСПРЕСС · ${s.round}/5`, `MIDNIGHT EXPRESS · ${s.round}/5`), { size: "xl", weight: "bold" }),
      text(phaseLabel, { size: "l", color: "#E8A747" }),
    ])], { gap: 14 }),
    train, divider(),
    ...(s.phase === "planning" ? [text(s.bandits.map(p => `${p.token} ${p.name}: ${p.ready ? "✓" : `${p.plan.length}/3`}`).join("   •   "))] : []),
    row(ranking(s), { gap: 12 }),
    ...(s.phase === "resolving" ? [divider(), text(s.event, { size: "l", color: "#F5D9A6" })] : []),
    ...(s.phase === "finished" ? [text(tr(s, `Победитель${s.winners.length > 1 ? "и" : ""}: ${s.bandits.filter(p => s.winners.includes(p.id)).map(p => p.name).join(", ")}`, `Winner${s.winners.length > 1 ? "s" : ""}: ${s.bandits.filter(p => s.winners.includes(p.id)).map(p => p.name).join(", ")}`), { size: "xl", weight: "bold" })] : []),
  ], { gap: 14 });
}

export const game: Game<State> = {
  id: "midnight-express",
  title: "Midnight Express",
  description: "Полуночный экспресс: ограбление поезда на 2–4 бандитов или одному игроку против бота.",
  icon: "🚂",
  assets: { actions: atlas, trainLocomotive: locomotive, trainWagonOpen: openWagon, lootIcons },
  minPlayers: 1,
  maxPlayers: 4,
  setup: () => ({ language: "ru", phase: "lobby", round: 0, bandits: [], marshal: 0, marshalDirection: 1,
    floorLoot: [], roofLoot: [], queue: [], resolved: 0, event: "Соберите бандитов.", history: [], winners: [], timer: null }),
  onAction(ctx, action) {
    const s = ctx.state;
    if (!ctx.playerIds.includes(action.playerId)) return;
    if (action.type === "language") {
      if (s.phase !== "lobby" || ctx.playerIds[0] !== action.playerId) return;
      const payload = action.payload;
      if (!payload || typeof payload !== "object" || !("language" in payload) ||
          (payload.language !== "en" && payload.language !== "ru")) return;
      s.language = payload.language;
      s.event = tr(s, "Соберите бандитов.", "Gather your bandits.");
      return;
    }
    if ((s.phase === "lobby" || s.phase === "finished") && (action.type === "start" || action.type === "start-bot")) {
      const withBot = action.type === "start-bot";
      if (ctx.playerIds[0] !== action.playerId || ctx.playerCount < (withBot ? 1 : 2) || ctx.playerCount > (withBot ? 3 : 4)) return;
      if (s.timer !== null) ctx.clearTimer(s.timer);
      Object.assign(s, game.setup(), { language: s.language });
      s.bandits = ctx.players.map((info, i) => ({ id: info.id, name: info.name, color: COLORS[i], token: TOKENS[i],
        car: 0, roof: false, loot: [{ kind: "purse", value: 250 }], hits: 0, ammo: 6, hand: [], plan: [], ready: false, connected: true, placed: false }));
      if (withBot) s.bandits.push({ id: "__colt_bot__", name: tr(s, "Бот", "Bot"), color: COLORS[s.bandits.length], token: TOKENS[s.bandits.length],
        car: 0, roof: false, loot: [{ kind: "purse", value: 250 }], hits: 0, ammo: 6, hand: [], plan: [], ready: false, connected: false, placed: true, isBot: true });
      s.floorLoot = startLoot(ctx, s.bandits.length);
      s.roofLoot = Array.from({ length: s.bandits.length + 1 }, () => []);
      const bot = s.bandits.find(b => b.isBot);
      if (bot) { bot.car = s.bandits.length; bot.placed = true; }
      s.phase = "positioning";
      note(s, tr(s, "Выберите вагон для старта.", "Choose your starting car."));
      return;
    }
    const p = s.bandits.find(b => b.id === action.playerId);
    if (s.phase === "positioning" && p && !p.placed && action.type === "place") {
      const payload = action.payload;
      if (!payload || typeof payload !== "object" || !("car" in payload) || typeof payload.car !== "number" ||
          !Number.isInteger(payload.car) || payload.car < s.bandits.length - 1 || payload.car > s.bandits.length) return;
      p.car = payload.car; p.roof = false; p.placed = true;
      note(s, tr(s, `${p.name} выбрал вагон ${carName(s, p.car)}.`, `${p.name} chose ${carName(s, p.car)}.`));
      if (s.bandits.every(b => b.placed)) nextRound(ctx);
      return;
    }
    if (s.phase !== "planning" || !p || p.ready) return;
    const payload = action.payload;
    if (!payload || typeof payload !== "object" || !("round" in payload) || payload.round !== s.round) return;
    if (action.type === "undo") { p.plan.pop(); return; }
    if (action.type === "confirm") {
      if (p.plan.length !== 3) return;
      p.ready = true; beginResolution(ctx); return;
    }
    if (action.type !== "program" || p.plan.length >= 3 || !("card" in payload) || !("direction" in payload)) return;
    const { card, direction } = payload;
    if (typeof card !== "number" || !Number.isInteger(card) || card < 0 || card >= p.hand.length ||
        (direction !== -1 && direction !== 1) || p.plan.some(o => o.card === card)) return;
    p.plan.push({ card, direction });
  },
  onLeave(ctx, id) {
    const p = ctx.state.bandits.find(b => b.id === id);
    if (!p) return;
    p.connected = false;
    if (ctx.state.phase === "positioning" && !p.placed) {
      p.car = ctx.state.bandits.length;
      p.placed = true;
      if (ctx.state.bandits.every(b => b.placed)) nextRound(ctx);
    }
    if (ctx.state.phase === "planning") {
      for (let card = 0; p.plan.length < 3 && card < p.hand.length; card++) {
        if (!p.plan.some(o => o.card === card)) p.plan.push({ card, direction: -1 });
      }
      p.ready = true; beginResolution(ctx);
    }
  },
  render(ctx) {
    return { lobby: ctx.state.phase === 'lobby', public: shared(ctx), players: Object.fromEntries(ctx.playerIds.map(id => [id, { ...phone(ctx, id), key: `language:${ctx.state.language}` }])) };
  },
};
