import { readFile, writeFile, access, mkdir } from "node:fs/promises";
import { constants } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const [idRaw, ...titleParts] = process.argv.slice(2);
const id = (idRaw ?? "")
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9-]+/g, "-")
  .replace(/^-+|-+$/g, "");
const title = titleParts.join(" ").trim() || id || "Новая игра";

if (!id) {
  console.error("Usage: npm run new-game -- <id> <title>");
  process.exit(1);
}

async function exists(p: string): Promise<boolean> {
  try {
    await access(p, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

const gameDir = join(root, "src", "games", id);
const gamePath = join(gameDir, "index.ts");
const smokePath = join(gameDir, "smoke.ts");

if (await exists(gameDir)) {
  console.error(`Already exists: ${gameDir}`);
  process.exit(1);
}

const gameTpl = await readFile(join(root, "templates", "game.ts"), "utf8");
const smokeTpl = await readFile(join(root, "templates", "game.smoke.ts"), "utf8");

const gameOut = gameTpl.split("GAME_ID").join(id).split("GAME_TITLE").join(title);
const smokeOut = smokeTpl.split("GAME_ID").join(id).split("GAME_TITLE").join(title);

await writeFile(gamePath, gameOut, "utf8");
await writeFile(smokePath, smokeOut, "utf8");
await mkdir(join(gameDir, "assets"), { recursive: true });

console.log(`Created src/games/${id}/index.ts`);
console.log(`Created src/games/${id}/smoke.ts`);
console.log(`Проверь: npx tsx src/games/${id}/smoke.ts`);
