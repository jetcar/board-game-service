// Trademark-clean public showcase metadata for external demos, landing pages,
// and startup program applications (keeps internal game IDs and smoke tests intact).

export interface ShowcaseOverride {
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
}

export const PUBLIC_SHOWCASE_OVERRIDES: Record<string, ShowcaseOverride> = {
  "roads-and-citadels": {
    title: "Дороги и цитадели",
    titleEn: "Roads & Citadels",
    description: "Классическая тактика выкладывания тайлов: стройте дороги, крепости и монастыри на общем экране ТВ.",
    descriptionEn: "Tactical tile-laying kingdom builder: craft roads, walled citadels, and monasteries on the shared TV board.",
  },
  "mists-of-citadel": {
    title: "Туманы цитадели",
    titleEn: "Mists of the Citadel",
    description: "Кооперативная стратегия на 1–5 игроков: сдерживайте туман и духов, запечатывайте склепы и побеждайте вместе.",
    descriptionEn: "Cooperative tile-laying survival for 1–5 players: seal mist banks, banish spirits, and win as a team.",
  },
  "settlers-isle": {
    title: "Остров поселенцев",
    titleEn: "Settlers' Isle",
    description: "Строительство дорог, поселений и городов на гексагональном острове, сбор ресурсов и торговля до 10 очков.",
    descriptionEn: "Hex-island resource strategy: build roads, settlements, and cities, trade resources, and race to 10 VP.",
  },
  "midnight-express": {
    title: "Полуночный экспресс",
    titleEn: "Midnight Express",
    description: "Программирование ходов на движущемся поезде: 1–4 игрока или соло против AI-бота.",
    descriptionEn: "Programmed-action train heist for 1–4 players or solo vs AI bot.",
  },
  "farmfront": {
    title: "Битва ферм",
    titleEn: "Farmfront",
    description: "Асимметричная тактика захвата земель с картами шпионов, мутациями и ботами.",
    descriptionEn: "Asymmetric hex-territory tactics with spy cards, mutations, and AI bots.",
  },
  "crown-shards": {
    title: "Осколки короны",
    titleEn: "Crown Shards",
    description: "Тактика на поле 5×5: разыгрывайте тайные карты перемещения с телефонов и собирайте кристаллы.",
    descriptionEn: "5×5 tactical arena: play secret movement cards from phones to capture crown shards.",
  },
  "explain-it": {
    title: "Объясни!",
    titleEn: "Explain It!",
    description: "Командная игра в слова с таймером на ТВ и тематическими паками от Gemini AI.",
    descriptionEn: "Team word-explaining party game with TV timer and live Gemini AI themed word packs.",
  },
  majority: {
    title: "Угадай большинство",
    titleEn: "Majority Rules",
    description: "Вечериночное голосование с телефонов с динамическими дилеммами от Gemini AI.",
    descriptionEn: "Party voting game on phones with dynamic dilemmas powered by Gemini AI.",
  },
  "card-battle": {
    title: "Старшая карта",
    titleEn: "High Card",
    description: "Быстрая карточная дуэль с тайными руками на телефонах для 2–8 игроков.",
    descriptionEn: "Fast hidden-hand card showdown for 2–8 players on TV and phones.",
  },
};

export function applyPublicShowcase<T extends { id: string; title: string; description: string }>(item: T): T {
  const override = PUBLIC_SHOWCASE_OVERRIDES[item.id];
  if (!override) return item;
  return { ...item, title: override.title, description: override.description };
}
