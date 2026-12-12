# Board Game Service

A **TV + Phones** multiplayer board game platform. The TV runs the game locally, renders the shared board on the big screen, and connects players' phones over Wi-Fi (or an optional WebSocket relay) so each player sees their own private hand and controls.

---

## Screenshots

### TV Screen (Shared Board)

![Midnight Express on TV](marketing/screenshots/train-en-tv.png)

![Mists of Citadel on TV](marketing/screenshots/mists-en-tv.png)

### Phone Screen (Private Controller)

<img src="marketing/screenshots/mists-en-phone.png" alt="Mists of Citadel on Phone" width="320" />

---

## How It Works

1. **TV Host (`android/`, `tv` flavor)** — Runs each game inside an embedded QuickJS engine, displays the shared `public` scene scaled to the TV, and starts:
   - a WebSocket game server on port `8081`
   - a built-in web controller HTTP server on port `8082`
2. **Phone Controllers** — Players join a room by entering the room code and a unique player name using either:
   - any mobile or desktop browser (`http://<TV_IP>:8082` or `/play` via the catalog server), or
   - the Android Phone app (`android/`, `phone` flavor)
3. **Catalog & Relay Server (`src/host/server.ts`)** — A lightweight Node.js server (default port `8080`) that hosts the game catalog (`/`), serves game bundles (`/api/games`), provides an AI Game Studio (`src/ai/`), and acts as a message-only WebSocket relay (`/relay`). The central server never executes game logic itself.
4. **Declarative Game SDK (`src/sdk/`)** — Games are pure TypeScript modules exporting `setup`, `onJoin`, `onLeave`, `onAction`, and `render(ctx)` returning `{ lobby, public, players }`. Private player state goes strictly into `players[playerId]`.

---

## Getting Started

### 1. Run the Catalog & Relay Server

```bash
npm install
npm start
```

For development with auto-reload:

```bash
npm run dev
```

- Catalog UI: `http://localhost:8080`
- Games API: `http://localhost:8080/api/games`
- Web phone controller: `http://localhost:8080/play`
- Admin token: printed to the server console on startup (set `ADMIN_TOKEN` to use a fixed token).
- Published games are stored in `game-catalog-data/` (override with `GAME_CATALOG_DIR`).

### 2. Build the Android Apps

From the `android/` directory:

```bash
# TV host APK
./gradlew assembleTvDebug

# Phone client APK
./gradlew assemblePhoneDebug
```

### 3. Test from a PC Browser Against a Running TV

Start a game on the TV, then open 2–4 browser tabs on your PC pointing to:

```text
http://<TV_IP>:8082/?room=<ROOM_CODE>&host=<TV_IP>:8081
```

Enter a unique name in each tab to join as separate players.

### 4. Run Checks

```bash
npm run typecheck
npm run smoke
npm run catalog-smoke
```

Android unit tests (from `android/`):

```bash
./gradlew testTvDebugUnitTest testPhoneDebugUnitTest
```

---

## Adding a New Game

1. **Scaffold from the template:**

   ```bash
   npm run new-game -- my-game "My Game Title"
   ```

   This creates `src/games/my-game/` with `index.ts`, `smoke.ts`, and `assets/`.

2. **Implement the game** following [`docs/03-sdk-contract.md`](docs/03-sdk-contract.md):
   - Use only the SDK primitives in `src/sdk/types.ts` and `src/sdk/scene.ts`.
   - Set `description` and `icon` so the game appears properly in the catalog.
   - Keep private player data strictly inside `render(ctx).players[pid]`, never in `public`.
   - Do not access filesystem, network, or timers directly — use `ctx`.
   - Use local `.js` extensions for relative TypeScript imports (ESM).

3. **Write and run a smoke test** in `src/games/my-game/smoke.ts`:

   ```bash
   npm run bundle-games
   npm run typecheck
   npx tsx src/games/my-game/smoke.ts
   ```

4. **Publish to the catalog:** Open `http://localhost:8080`, enter the admin token, and upload the built `bundle.js` (plus any extra assets). See [`docs/05-game-distribution.md`](docs/05-game-distribution.md) for API details.

---

## Documentation

- [`docs/01-vision.md`](docs/01-vision.md) — Product vision and scope
- [`docs/02-architecture.md`](docs/02-architecture.md) — Roles, networking, and rendering
- [`docs/03-sdk-contract.md`](docs/03-sdk-contract.md) — Game SDK contract
- [`docs/04-roadmap.md`](docs/04-roadmap.md) — Roadmap
- [`docs/05-game-distribution.md`](docs/05-game-distribution.md) — Catalog API and distribution

---

## Community & Links

- **Twitter / X:** [https://x.com/your-handle](https://x.com/your-handle) *(replace with your profile URL)*
- **Reddit:** [https://www.reddit.com/r/your-community](https://www.reddit.com/r/your-community) *(replace with your subreddit URL)*
- **Facebook:** [https://www.facebook.com/your-page](https://www.facebook.com/your-page) *(replace with your page URL)*
