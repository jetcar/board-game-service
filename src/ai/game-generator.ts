import { build } from "esbuild";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createContext, runInContext } from "node:vm";
import { generateWithGemini, getGeminiModel, isGeminiConfigured } from "./gemini.js";

const rootDir = fileURLToPath(new URL("../../", import.meta.url));
const ID_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;

export interface GenerateGameInput {
  prompt: string;
  id?: string;
  title?: string;
  icon?: string;
  minPlayers?: number;
  maxPlayers?: number;
  language?: "ru" | "en";
}

export interface GeneratedGameMetadata {
  id: string;
  title: string;
  description: string;
  icon: string;
  minPlayers: number;
  maxPlayers: number;
}

export interface SmokeReport {
  playersSimulated: number;
  actionsDispatched: number;
  reachedLobby: boolean;
  renderedPublic: boolean;
  renderedPrivate: boolean;
  bundleBytes: number;
}

export interface GenerateGameResult {
  mode: "gemini" | "demo";
  model: string;
  attempts: number;
  metadata: GeneratedGameMetadata;
  sourceCode: string;
  bundleBuffer: Buffer;
  smokeReport: SmokeReport;
}

const CYR_MAP: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y",
  к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f",
  х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
};

export function slugifyId(raw: string): string {
  const translit = raw
    .toLowerCase()
    .split("")
    .map((ch) => CYR_MAP[ch] ?? ch)
    .join("");
  const slug = translit
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);
  const candidate = slug ? `ai-${slug}` : `ai-game-${Date.now().toString(36).slice(-5)}`;
  return ID_RE.test(candidate) ? candidate : `ai-game-${Date.now().toString(36).slice(-5)}`;
}

function stripCodeFences(raw: string): string {
  const match = raw.match(/```(?:ts|typescript|js)?\s*\n([\s\S]*?)```/i);
  return (match ? match[1] : raw).trim();
}

function buildDemoGameSource(meta: GeneratedGameMetadata, prompt: string, language: "ru" | "en"): string {
  const isEn = language === "en";
  const themeWords = prompt
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .slice(0, 6);
  const cards = isEn
    ? [
        { name: `${themeWords[0] ?? "Solar"} Strike`, power: 5, bonus: "+2 vs Defense" },
        { name: `${themeWords[1] ?? "Shadow"} Shield`, power: 3, bonus: "Blocks Ambush" },
        { name: `${themeWords[2] ?? "Quantum"} Gambit`, power: 7, bonus: "High risk" },
        { name: `${themeWords[3] ?? "Aegis"} Relay`, power: 4, bonus: "+1 Team Charge" },
        { name: `${themeWords[4] ?? "Nova"} Pulse`, power: 6, bonus: "Pierces Shield" },
      ]
    : [
        { name: `Импульс · ${themeWords[0] ?? "Искра"}`, power: 5, bonus: "+2 в атаке" },
        { name: `Щит · ${themeWords[1] ?? "Бастион"}`, power: 3, bonus: "Отражает удар" },
        { name: `Гамбит · ${themeWords[2] ?? "Тень"}`, power: 7, bonus: "Высокий риск" },
        { name: `Реле · ${themeWords[3] ?? "Эфир"}`, power: 4, bonus: "+1 заряд" },
        { name: `Вспышка · ${themeWords[4] ?? "Звезда"}`, power: 6, bonus: "Пробивает щит" },
      ];

  return `import type { Ctx, Game, PlayerAction, PlayerInfo, RenderResult, SceneNode } from "../../sdk/types.js";
import { button, column, row, text } from "../../sdk/scene.js";

interface Card { name: string; power: number; bonus: string }
interface State {
  phase: "lobby" | "choose" | "reveal" | "finished";
  round: number;
  maxRounds: number;
  order: string[];
  names: Record<string, string>;
  scores: Record<string, number>;
  hands: Record<string, Card[]>;
  picks: Record<string, Card>;
  roundWinner: string;
}

const DECK: Card[] = ${JSON.stringify(cards)};
const COLORS = ["#EF4444", "#3B82F6", "#FACC15", "#22C55E", "#C084FC", "#38BDF8"];

function dealHand(rng: () => number): Card[] {
  const pool = [...DECK];
  const hand: Card[] = [];
  for (let i = 0; i < 3 && pool.length > 0; i++) {
    const idx = Math.floor(rng() * pool.length);
    hand.push(pool.splice(idx, 1)[0]);
  }
  return hand;
}

export const game: Game<State> = {
  id: ${JSON.stringify(meta.id)},
  title: ${JSON.stringify(meta.title)},
  description: ${JSON.stringify(meta.description)},
  icon: ${JSON.stringify(meta.icon)},
  minPlayers: ${meta.minPlayers},
  maxPlayers: ${meta.maxPlayers},

  setup(): State {
    return { phase: "lobby", round: 1, maxRounds: 3, order: [], names: {}, scores: {}, hands: {}, picks: {}, roundWinner: "" };
  },

  onJoin(ctx: Ctx<State>, p: PlayerInfo): void {
    const s = ctx.state;
    if (s.phase !== "lobby" || s.order.length >= ${meta.maxPlayers} || s.order.includes(p.id)) return;
    s.order.push(p.id);
    s.names[p.id] = p.name;
    s.scores[p.id] = 0;
  },

  onLeave(ctx: Ctx<State>, pid: string): void {
    const s = ctx.state;
    s.order = s.order.filter((id) => id !== pid);
  },

  onAction(ctx: Ctx<State>, a: PlayerAction): void {
    const s = ctx.state;
    if (s.phase === "lobby" && a.type === "start" && a.playerId === s.order[0] && s.order.length >= ${meta.minPlayers}) {
      s.phase = "choose";
      s.round = 1;
      s.picks = {};
      for (const id of s.order) s.hands[id] = dealHand(ctx.rng);
      return;
    }
    if (s.phase === "choose" && a.type === "play") {
      if (s.picks[a.playerId]) return;
      const idx = Number(a.payload);
      const hand = s.hands[a.playerId] ?? [];
      if (!Number.isInteger(idx) || idx < 0 || idx >= hand.length) return;
      s.picks[a.playerId] = hand[idx];
      if (s.order.every((id) => Boolean(s.picks[id]))) {
        let bestId = s.order[0];
        let bestPower = -1;
        for (const id of s.order) {
          const pwr = s.picks[id]?.power ?? 0;
          if (pwr > bestPower) { bestPower = pwr; bestId = id; }
        }
        s.scores[bestId] = (s.scores[bestId] ?? 0) + 1;
        s.roundWinner = s.names[bestId] ?? bestId;
        s.phase = s.round >= s.maxRounds ? "finished" : "reveal";
      }
      return;
    }
    if (s.phase === "reveal" && a.type === "next" && a.playerId === s.order[0]) {
      s.round++;
      s.picks = {};
      s.roundWinner = "";
      s.phase = "choose";
      for (const id of s.order) s.hands[id] = dealHand(ctx.rng);
    }
  },

  render(ctx: Ctx<State>): RenderResult {
    const s = ctx.state;
    const players: Record<string, SceneNode> = {};
    if (s.phase === "lobby") {
      const roster = s.order.map((id, i) => text(\`\${i + 1}. \${s.names[id] ?? id}\`, { size: "l", color: COLORS[i % COLORS.length] }));
      const pub = column([
        text(${JSON.stringify(`${meta.icon} ${meta.title}`)}, { size: "xl", weight: "bold" }),
        text(${JSON.stringify(meta.description)}, { size: "m", color: "#94A3B8" }),
        ...roster,
      ], { gap: 12, align: "center" });
      for (const p of ctx.players) {
        const isHost = p.id === s.order[0];
        players[p.id] = column([
          text(${JSON.stringify(meta.title)}, { size: "xl", weight: "bold" }),
          ...roster,
          isHost
            ? button(${JSON.stringify(isEn ? "Start Game" : "Начать игру")}, "start", { disabled: s.order.length < ${meta.minPlayers} })
            : text(${JSON.stringify(isEn ? "Waiting for host…" : "Ожидайте старта от ведущего…")}, { size: "m", color: "#94A3B8" }),
        ], { gap: 12, align: "center" });
      }
      return { lobby: true, public: pub, players };
    }

    const scoreboard = row(
      s.order.map((id, i) => text(\`\${s.names[id] ?? id}: \${s.scores[id] ?? 0}\`, { size: "l", weight: "bold", color: COLORS[i % COLORS.length] })),
      { gap: 18, align: "center" },
    );

    const tvBody: SceneNode[] = [
      text(\`${meta.icon} ${meta.title} · ${isEn ? "Round" : "Раунд"} \${s.round}/\${s.maxRounds}\`, { size: "xl", weight: "bold" }),
      scoreboard,
    ];
    if (s.phase === "choose") {
      const picked = Object.keys(s.picks).length;
      tvBody.push(text(\`${isEn ? "Secret cards chosen" : "Выбрали карту"}: \${picked}/\${s.order.length}\`, { size: "l", color: "#7DD3FC" }));
    } else {
      for (const id of s.order) {
        const card = s.picks[id];
        if (card) tvBody.push(text(\`\${s.names[id] ?? id}: \${card.name} (\${card.power})\`, { size: "m" }));
      }
      tvBody.push(text(\`${isEn ? "Round winner" : "Победитель раунда"}: \${s.roundWinner}\`, { size: "l", weight: "bold", color: "#4ADE80" }));
      if (s.phase === "finished") {
        tvBody.push(text(${JSON.stringify(isEn ? "Game over" : "Игра завершена")}, { size: "xl", weight: "bold", color: "#FDE047" }));
      }
    }

    for (const p of ctx.players) {
      if (s.phase === "choose") {
        const hand = s.hands[p.id] ?? [];
        const picked = s.picks[p.id];
        players[p.id] = column([
          text(\`${isEn ? "Round" : "Раунд"} \${s.round}/\${s.maxRounds}\`, { size: "l", weight: "bold" }),
          ...(picked
            ? [text(\`${isEn ? "Locked in" : "Выбрано"}: \${picked.name}\`, { size: "m", color: "#4ADE80" })]
            : hand.map((card, idx) => button(\`\${card.name} (\${card.power}) · \${card.bonus}\`, "play", { payload: idx }))),
        ], { gap: 10, align: "center" });
      } else if (s.phase === "reveal") {
        players[p.id] = column([
          text(\`${isEn ? "Round winner" : "Победитель"}: \${s.roundWinner}\`, { size: "l", weight: "bold", color: "#4ADE80" }),
          ...(p.id === s.order[0] ? [button(${JSON.stringify(isEn ? "Next round" : "Следующий раунд")}, "next")] : []),
        ], { gap: 12, align: "center" });
      } else {
        players[p.id] = column([
          text(${JSON.stringify(isEn ? "Game over!" : "Игра завершена!")}, { size: "xl", weight: "bold", color: "#FDE047" }),
          scoreboard,
        ], { gap: 12, align: "center" });
      }
    }
    return { lobby: false, public: column(tvBody, { gap: 14, align: "center" }), players };
  },
};
`;
}

function collectButtons(node: unknown, out: { action: string; payload?: unknown; disabled?: boolean }[] = []): typeof out {
  if (!node || typeof node !== "object") return out;
  const item = node as Record<string, unknown>;
  if (item.kind === "button" && !item.disabled && typeof item.action === "string") {
    out.push({ action: item.action, payload: item.payload });
  }
  if (Array.isArray(item.children)) {
    for (const child of item.children) collectButtons(child, out);
  }
  return out;
}

export async function bundleAndVerifyGame(
  sourceCode: string,
  metadata: GeneratedGameMetadata,
): Promise<{ bundleBuffer: Buffer; smokeReport: SmokeReport }> {
  const jsToTsPlugin = {
    name: "js-to-ts",
    setup(b: import("esbuild").PluginBuild) {
      b.onResolve({ filter: /\.js$/ }, (args) => {
        if (args.kind !== "import-statement" && args.kind !== "require-call") return null;
        const tsPath = resolve(args.resolveDir, args.path.replace(/\.js$/, ".ts"));
        if (existsSync(tsPath)) return { path: tsPath };
        return null;
      });
      b.onResolve({ filter: /^\.\/generated-game$/ }, () => ({ path: "generated-game.ts", namespace: "ai-gen" }));
      b.onLoad({ filter: /.*/, namespace: "ai-gen" }, () => ({
        contents: sourceCode,
        resolveDir: join(rootDir, "src", "games", "ai-generated"),
        loader: "ts",
      }));
    },
  };

  const metadataMarker = Buffer.from(JSON.stringify(metadata), "utf8").toString("base64");
  const entry = `
globalThis.console = globalThis.console || { log: function () {}, error: function () {}, warn: function () {} };
import { game } from "./generated-game";
import { GameRuntime } from "./src/sdk/runtime.ts";
/*!__GAME_META__:${metadataMarker}__*/
globalThis.__gameMeta = ${JSON.stringify(metadata)};
globalThis.__gameAssets = game.assets || {};
globalThis.__createRuntime = function (seed) { return new GameRuntime(game, { seed: seed }); };
`;

  const result = await build({
    stdin: { contents: entry, resolveDir: rootDir, loader: "ts" },
    bundle: true,
    write: false,
    format: "iife",
    platform: "neutral",
    target: "es2020",
    plugins: [jsToTsPlugin],
    logLevel: "silent",
  });

  const bundleText = result.outputFiles[0]?.text;
  if (!bundleText) throw new Error("esbuild produced empty output");
  const bundleBuffer = Buffer.from(bundleText, "utf8");

  // Sandboxed VM smoke verification (simulates TV + phone players & dispatches legal actions)
  const sandbox: Record<string, unknown> = { console: { log() {}, warn() {}, error() {} } };
  const ctx = createContext(sandbox);
  runInContext(bundleText, ctx, { timeout: 2000 });

  const createRuntime = sandbox.__createRuntime as ((seed: number) => any) | undefined;
  if (typeof createRuntime !== "function") {
    throw new Error("Compiled bundle did not expose __createRuntime");
  }
  const rt = createRuntime(101);
  const playerIds: string[] = [];
  for (let i = 0; i < metadata.minPlayers; i++) {
    playerIds.push(rt.addPlayer(`Bot-${i + 1}`));
  }
  const initialSnap = rt.snapshot();
  if (!initialSnap?.public || !initialSnap?.players) {
    throw new Error("Initial snapshot missing public or private player scenes");
  }
  const reachedLobby = Boolean(initialSnap.lobby);

  let actionsDispatched = 0;
  for (let step = 0; step < 30; step++) {
    const snap = rt.snapshot();
    let acted = false;
    for (const pid of playerIds) {
      const btns = collectButtons(snap.players?.[pid]);
      if (btns.length > 0) {
        rt.dispatch({ playerId: pid, type: btns[0].action, payload: btns[0].payload });
        actionsDispatched++;
        acted = true;
        break;
      }
    }
    if (!acted) break;
  }

  return {
    bundleBuffer,
    smokeReport: {
      playersSimulated: playerIds.length,
      actionsDispatched,
      reachedLobby,
      renderedPublic: Boolean(initialSnap.public),
      renderedPrivate: playerIds.every((pid) => Boolean(initialSnap.players?.[pid])),
      bundleBytes: bundleBuffer.byteLength,
    },
  };
}

export async function generateGame(input: GenerateGameInput): Promise<GenerateGameResult> {
  const prompt = (input.prompt ?? "").trim();
  if (prompt.length < 5) {
    throw Object.assign(new Error("Опишите идею игры подробнее (минимум 5 символов)"), { status: 400 });
  }
  const language: "ru" | "en" = input.language === "en" ? "en" : "ru";
  const minPlayers = Math.max(1, Math.min(8, Math.floor(input.minPlayers ?? 2)));
  const maxPlayers = Math.max(minPlayers, Math.min(12, Math.floor(input.maxPlayers ?? 4)));
  const title = (input.title?.trim() || prompt.slice(0, 48).replace(/[.!?,;:]+$/, "")).trim();
  const id = input.id && ID_RE.test(input.id) ? input.id : slugifyId(title);
  const icon = (input.icon?.trim() || "✨").slice(0, 8);
  const description = prompt.slice(0, 220);

  const metadata: GeneratedGameMetadata = { id, title, description, icon, minPlayers, maxPlayers };

  if (!isGeminiConfigured()) {
    const sourceCode = buildDemoGameSource(metadata, prompt, language);
    const { bundleBuffer, smokeReport } = await bundleAndVerifyGame(sourceCode, metadata);
    return {
      mode: "demo",
      model: `${getGeminiModel()} (demo fallback)`,
      attempts: 1,
      metadata,
      sourceCode,
      bundleBuffer,
      smokeReport,
    };
  }

  // Live Gemini API generation with automatic self-repair loop (up to 2 attempts)
  const [sdkTypes, sdkScene] = await Promise.all([
    readFile(join(rootDir, "src/sdk/types.ts"), "utf8"),
    readFile(join(rootDir, "src/sdk/scene.ts"), "utf8"),
  ]);

  const systemInstruction = `You are an expert TypeScript board game engineer for a "TV + Phones" multiplayer platform.
Generate ONE complete, self-contained TypeScript module exporting \`export const game: Game<State> = { ... }\`.

STRICT RULES:
1. Import ONLY from "../../sdk/types.js" and "../../sdk/scene.js". No fs, network, or timers. Use ctx.rng() for randomness.
2. Keep private info strictly in render(ctx).players[pid], never in render(ctx).public.
3. Input is buttons only (no text input).
4. Set metadata EXACTLY to:
   id: ${JSON.stringify(metadata.id)}, title: ${JSON.stringify(metadata.title)}, description: ${JSON.stringify(metadata.description)}, icon: ${JSON.stringify(metadata.icon)}, minPlayers: ${metadata.minPlayers}, maxPlayers: ${metadata.maxPlayers}
5. Start in lobby (render returns { lobby: true, ... }) with a "start" button for host (order[0]); transition to playable rounds and a finished screen.
6. UI language: ${language === "en" ? "English" : "Russian"}.
7. Output ONLY valid TypeScript code (no prose outside code fence).

--- src/sdk/types.ts ---
${sdkTypes}
--- src/sdk/scene.ts ---
${sdkScene}`;

  let lastError = "";
  let lastCode = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const userPrompt =
      attempt === 1
        ? `Design and implement a fun, polished multiplayer TV+Phone board/card game based on this concept:\n\n${prompt}`
        : `Your previous TypeScript game failed compilation or sandbox smoke verification with this error:\n${lastError}\n\nFix the code and return the complete corrected TypeScript module.\n\nPrevious code:\n${lastCode}`;

    const resp = await generateWithGemini({
      systemInstruction,
      prompt: userPrompt,
      temperature: attempt === 1 ? 0.6 : 0.25,
      maxOutputTokens: 8192,
    });
    lastCode = stripCodeFences(resp.text);
    try {
      const { bundleBuffer, smokeReport } = await bundleAndVerifyGame(lastCode, metadata);
      return {
        mode: "gemini",
        model: resp.model,
        attempts: attempt,
        metadata,
        sourceCode: lastCode,
        bundleBuffer,
        smokeReport,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }
  throw Object.assign(new Error(`Gemini generation failed verification after 2 attempts: ${lastError}`), { status: 502 });
}
