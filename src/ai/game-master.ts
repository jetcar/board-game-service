import { generateWithGemini, getGeminiModel, isGeminiConfigured } from "./gemini.js";

export type ContentPackKind = "explain-words" | "majority-dilemmas" | "mists-events";

export interface ContentPackInput {
  topic: string;
  kind: ContentPackKind;
  count?: number;
  language?: "ru" | "en";
}

export interface ContentPackResult {
  mode: "gemini" | "demo";
  model: string;
  kind: ContentPackKind;
  topic: string;
  items: unknown[];
}

export interface CommentaryInput {
  gameTitle: string;
  event: string;
  scoreboard?: string;
  language?: "ru" | "en";
}

export interface CommentaryResult {
  mode: "gemini" | "demo";
  model: string;
  commentary: string;
}

function demoContentPack(topic: string, kind: ContentPackKind, count: number, language: "ru" | "en"): unknown[] {
  const isEn = language === "en";
  if (kind === "explain-words") {
    const base = isEn
      ? [`${topic} Portal`, `${topic} Boss`, `Secret ${topic}`, `${topic} Strategy`, `Turbo ${topic}`, `${topic} Champion`, `${topic} Artifact`, `${topic} Quest`, `Hidden ${topic}`, `${topic} Alliance`]
      : [`Портал: ${topic}`, `Босс: ${topic}`, `Секрет: ${topic}`, `Тактика: ${topic}`, `Артефакт: ${topic}`, `Чемпион: ${topic}`, `Квест: ${topic}`, `Союз: ${topic}`, `Загадка: ${topic}`, `Легенда: ${topic}`];
    return base.slice(0, count);
  }
  if (kind === "majority-dilemmas") {
    const base = isEn
      ? [
          { prompt: `In ${topic}, what matters more?`, a: "Bold risk", b: "Safe plan" },
          { prompt: `Best role in ${topic}?`, a: "Leader", b: "Wildcard" },
          { prompt: `How to win in ${topic}?`, a: "Speed", b: "Diplomacy" },
          { prompt: `Dream upgrade for ${topic}?`, a: "More power", b: "Secret info" },
        ]
      : [
          { prompt: `В теме «${topic}» что важнее?`, a: "Смелый риск", b: "Надёжный план" },
          { prompt: `Лучшая роль в «${topic}»?`, a: "Капитан", b: "Тайный агент" },
          { prompt: `Как победить в «${topic}»?`, a: "Скорость", b: "Дипломатия" },
          { prompt: `Главный козырь в «${topic}»?`, a: "Сила", b: "Скрытая информация" },
        ];
    return base.slice(0, count);
  }
  const events = isEn
    ? [
        { title: `Fog of ${topic}`, effect: "All mist banks shimmer: next closed mist gives +2 bonus points." },
        { title: `Bell of ${topic}`, effect: "Cemeteries resonate: sealing a cemetery this round banishes 1 extra ghost." },
        { title: `Lantern of ${topic}`, effect: "Watch-hounds gain +1 range until the next turn." },
      ]
    : [
        { title: `Туман «${topic}»`, effect: "Туман сгущается: следующее закрытие полосы тумана принесёт +2 бонусных очка." },
        { title: `Колокол «${topic}»`, effect: "Запечатывание кладбища в этот раунд дополнительно изгоняет 1 призрака." },
        { title: `Фонарь «${topic}»`, effect: "Сторожевые гончие усиливаются: +1 изгнанный призрак при подсчёте." },
      ];
  return events.slice(0, count);
}

export async function generateContentPack(input: ContentPackInput): Promise<ContentPackResult> {
  const topic = (input.topic ?? "").trim();
  if (topic.length < 2) {
    throw Object.assign(new Error("Укажите тему (минимум 2 символа)"), { status: 400 });
  }
  const kind: ContentPackKind =
    input.kind === "majority-dilemmas" || input.kind === "mists-events" ? input.kind : "explain-words";
  const count = Math.max(3, Math.min(12, Math.floor(input.count ?? 6)));
  const language: "ru" | "en" = input.language === "en" ? "en" : "ru";

  if (!isGeminiConfigured()) {
    return {
      mode: "demo",
      model: `${getGeminiModel()} (demo fallback)`,
      kind,
      topic,
      items: demoContentPack(topic, kind, count, language),
    };
  }

  const schemaHint =
    kind === "explain-words"
      ? `Return JSON: { "items": ["word1", "word2", ...] } with exactly ${count} fun, vivid words/phrases to explain in a party game.`
      : kind === "majority-dilemmas"
        ? `Return JSON: { "items": [{ "prompt": "...", "a": "...", "b": "..." }] } with exactly ${count} funny either/or dilemmas.`
        : `Return JSON: { "items": [{ "title": "...", "effect": "..." }] } with exactly ${count} atmospheric cooperative board-game twist events.`;

  const resp = await generateWithGemini({
    systemInstruction: `You are the AI Game Master for a living-room Smart TV board game platform. Respond strictly in valid JSON in ${language === "en" ? "English" : "Russian"}.`,
    prompt: `Topic: "${topic}".\n${schemaHint}`,
    responseMimeType: "application/json",
    temperature: 0.85,
    maxOutputTokens: 2048,
  });

  const parsed = JSON.parse(resp.text) as { items?: unknown[] };
  if (!Array.isArray(parsed.items)) {
    throw new Error("Gemini returned JSON without an items array");
  }
  return {
    mode: "gemini",
    model: resp.model,
    kind,
    topic,
    items: parsed.items.slice(0, count),
  };
}

export async function generateTvCommentary(input: CommentaryInput): Promise<CommentaryResult> {
  const gameTitle = (input.gameTitle ?? "Board Game").trim();
  const event = (input.event ?? "").trim();
  if (!event) {
    throw Object.assign(new Error("Укажите игровое событие для комментария"), { status: 400 });
  }
  const language: "ru" | "en" = input.language === "en" ? "en" : "ru";

  if (!isGeminiConfigured()) {
    const commentary =
      language === "en"
        ? `🎙️ [${gameTitle}] What a turn! ${event}${input.scoreboard ? ` — Standings: ${input.scoreboard}.` : ""} The living room tension is rising!`
        : `🎙️ [${gameTitle}] Вот это ход! ${event}${input.scoreboard ? ` — Счёт: ${input.scoreboard}.` : ""} Напряжение за столом растёт!`;
    return {
      mode: "demo",
      model: `${getGeminiModel()} (demo fallback)`,
      commentary,
    };
  }

  const resp = await generateWithGemini({
    systemInstruction: `You are a witty, energetic living-room TV board-game announcer. Reply with ONE punchy commentary line (max 2 sentences) in ${language === "en" ? "English" : "Russian"}.`,
    prompt: `Game: ${gameTitle}\nEvent: ${event}${input.scoreboard ? `\nScoreboard: ${input.scoreboard}` : ""}`,
    temperature: 0.9,
    maxOutputTokens: 256,
  });

  return {
    mode: "gemini",
    model: resp.model,
    commentary: resp.text.trim(),
  };
}
