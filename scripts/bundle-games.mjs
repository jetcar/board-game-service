import { build } from "esbuild";
import ts from "typescript";
import sharp from "sharp";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const gamesDir = join(root, "src", "games");
const outDir = join(root, "android", "app", "src", "main", "assets", "games");

mkdirSync(outDir, { recursive: true });

// The TS sources import "./scene.js" (Node/tsx convention); esbuild needs
// to map that back to "./scene.ts".
const jsToTsPlugin = {
  name: "js-to-ts",
  setup(b) {
    b.onResolve({ filter: /\.js$/ }, (args) => {
      if (args.kind !== "import-statement" && args.kind !== "require-call") return null;
      const ts = resolve(args.resolveDir, args.path.replace(/\.js$/, ".ts"));
      if (existsSync(ts)) return { path: ts };
      return null;
    });
  },
};

// Keep the reviewed originals intact. Only the bundled PNG data URLs are sized
// for the 44dp board cells / 120dp phone previews. This also keeps the expanded
// game within Android GameRepository's existing 10 MiB download limit.
const roadsAndCitadelsImages = {
  name: "roads-and-citadels-display-images",
  setup(b) {
    b.onLoad({ filter: /\.png$/ }, async (args) => {
      const normalized = args.path.replaceAll("\\", "/");
      if (!normalized.includes("/games/roads-and-citadels/assets/")) return null;
      const name = normalized.split("/").at(-1);
      const width = name === "expansion-marker-atlas.png" ? 768 : name.startsWith("expansion-atlas-") ? 512 : name.startsWith("expansion-") ? 256 : 1024;
      const bytes = await sharp(args.path).resize({ width, withoutEnlargement: true }).png({ compressionLevel: 9 }).toBuffer();
      return { contents: `export default ${JSON.stringify(`data:image/png;base64,${bytes.toString("base64")}`)};`, loader: "js" };
    });
  },
};

const gameIds = readdirSync(gamesDir).filter((entry) => statSync(join(gamesDir, entry)).isDirectory());

// Preserve full-resolution artwork on disk; ship compact textures to TVs/phones.
const mistsOfCitadelImages = {
  name: "mists-of-citadel-display-images",
  setup(b) {
    b.onLoad({ filter: /\.png$/ }, async (args) => {
      const normalized = args.path.replaceAll("\\", "/");
      if (!normalized.includes("/games/mists-of-citadel/assets/")) return null;
      const name = normalized.split("/").at(-1);
      if (name === "mists-tokens.png") {
        const bytes = await sharp(args.path).resize({ width: 512, withoutEnlargement: true }).png({ compressionLevel: 9 }).toBuffer();
        return { contents: `export default ${JSON.stringify(`data:image/png;base64,${bytes.toString("base64")}`)};`, loader: "js" };
      }
      const bytes = await sharp(args.path).resize({ width: 1568, withoutEnlargement: true }).webp({ quality: 86 }).toBuffer();
      return { contents: `export default ${JSON.stringify(`data:image/webp;base64,${bytes.toString("base64")}`)};`, loader: "js" };
    });
  },
};

// Preserve full-resolution artwork on disk; ship compact textures to TVs/phones.
const farmfrontImages = {
  name: "farmfront-display-images",
  setup(b) {
    b.onLoad({ filter: /\.png$/ }, async (args) => {
      if (!args.path.replaceAll("\\", "/").includes("/games/farmfront/assets/")) return null;
      const bytes = await sharp(args.path).resize({ width: 1280, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
      return { contents: `export default ${JSON.stringify(`data:image/webp;base64,${bytes.toString("base64")}`)};`, loader: "js" };
    });
  },
};

function readGameMetadata(id) {
  const file = join(gamesDir, id, "index.ts");
  const sourceText = readFileSync(file, "utf8");
  const source = ts.createSourceFile(file, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const declaration = source.statements
    .filter(ts.isVariableStatement)
    .flatMap((statement) => statement.declarationList.declarations)
    .find((item) => ts.isIdentifier(item.name) && item.name.text === "game" && item.initializer && ts.isObjectLiteralExpression(item.initializer));
  if (!declaration || !ts.isObjectLiteralExpression(declaration.initializer)) {
    throw new Error(`${file}: export const game must be an object literal so the catalog metadata can be embedded safely`);
  }
  const values = new Map();
  for (const property of declaration.initializer.properties) {
    if (!ts.isPropertyAssignment(property)) continue;
    const key = property.name && (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) ? property.name.text : "";
    const value = property.initializer;
    if (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value)) values.set(key, value.text);
    else if (ts.isNumericLiteral(value)) values.set(key, Number(value.text));
  }
  const metadata = {
    id: values.get("id"), title: values.get("title"), description: values.get("description") ?? "",
    icon: values.get("icon") ?? "🎲", minPlayers: values.get("minPlayers"), maxPlayers: values.get("maxPlayers"),
  };
  if (typeof metadata.id !== "string" || typeof metadata.title !== "string" ||
      typeof metadata.minPlayers !== "number" || typeof metadata.maxPlayers !== "number") {
    throw new Error(`${file}: id, title, minPlayers and maxPlayers must be literal values`);
  }
  return metadata;
}

for (const id of gameIds) {
  mkdirSync(join(outDir, id), { recursive: true });
  const metadata = readGameMetadata(id);
  if (metadata.id !== id) throw new Error(`${id}/index.ts: game.id (${metadata.id}) must match its folder (${id})`);
  const metadataMarker = Buffer.from(JSON.stringify(metadata), "utf8").toString("base64");
  const entry = `
globalThis.console = globalThis.console || { log: function () {}, error: function () {}, warn: function () {} };
import { game } from "./src/games/${id}/index.ts";
import { GameRuntime } from "./src/sdk/runtime.ts";
/*!__GAME_META__:${metadataMarker}__*/
globalThis.__gameMeta = ${JSON.stringify(metadata)};
globalThis.__gameAssets = game.assets || {};
globalThis.__createRuntime = function (seed) { return new GameRuntime(game, { seed: seed }); };
`;
  await build({
    stdin: { contents: entry, resolveDir: root, loader: "ts" },
    bundle: true,
    format: "iife",
    platform: "neutral",
    target: "es2020",
    plugins: [jsToTsPlugin, roadsAndCitadelsImages, mistsOfCitadelImages, farmfrontImages],
    loader: { ".png": "dataurl", ".webp": "dataurl" },
    outfile: join(outDir, id, "bundle.js"),
    write: true,
    logLevel: "info",
  });
  if (["roads-and-citadels", "mists-of-citadel", "farmfront"].includes(id) && statSync(join(outDir, id, "bundle.js")).size > 10 * 1024 * 1024) {
    throw new Error(`${id} bundle exceeds the Android catalog download limit (10 MiB)`);
  }
  writeFileSync(join(outDir, id, "meta.json"), JSON.stringify(metadata), "utf8");
  const iconSrc = join(gamesDir, id, "assets", "icon.png");
  if (existsSync(iconSrc)) {
    await sharp(iconSrc).resize(256, 256, { fit: "cover" }).png({ compressionLevel: 9 }).toFile(join(outDir, id, "icon.png"));
  }
  console.log(`bundled ${id}`);
}

const webOutDir = join(root, "android", "app", "src", "main", "assets", "web");
mkdirSync(webOutDir, { recursive: true });
copyFileSync(join(root, "src", "host", "static", "play.html"), join(webOutDir, "play.html"));
console.log(`done → ${outDir}`);
