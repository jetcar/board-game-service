# Passi Table

Living-room multiplayer party games where **your TV is the shared board** and **everyone's phone is a private controller** (no app install required on phones — they join in the browser via QR code).

## Quick Start (Android TV)

1. **Download the TV APK** (`passi-table-tv.apk`) from the [GitHub Releases](https://github.com/jetcar/board-game-service/releases/latest) page.
   - **Sideload via Downloader app (easiest on Android TV / Google TV):**
     1. Install **Downloader** by AFTVnews from the Google Play Store on your TV.
     2. Allow **Downloader** to install unknown apps when prompted in TV Settings.
     3. Open **Downloader** and enter the direct `passi-table-tv.apk` release URL from [Releases](https://github.com/jetcar/board-game-service/releases/latest), then install.
   - **Or via ADB:** `adb install -r passi-table-tv.apk`
2. Open **Passi Table** on your TV and pick a game.
3. Scan the QR code with any phone camera to join right in the browser (or install `passi-table-phone.apk` for native QR scanning).

## No TV? Play on a Laptop / Any Smart TV Browser

You don't need an Android TV to try Passi Table:

```bash
npm install
npm start
```

1. Open `http://localhost:8080/tv` in a browser on your laptop (or connect your laptop to any Samsung / LG / Apple TV via HDMI or AirPlay/cast).
2. Pick a game — the browser board shows a **4-letter room code** and a **phone join URL** using your laptop's LAN IP.
3. Open that URL on phones on the same Wi-Fi network (or open `http://<laptop-ip>:8080/play` and enter the room code).

## Building from Source (Contributors)

### Catalog & Relay Server

```bash
npm install
npm start
```

The catalog opens at `http://localhost:8080` (TV API: `/api/games`, browser board: `/tv`, phone web client: `/play`, WebSocket relay: `/relay`). The admin token is printed to stdout on startup, or set `ADMIN_TOKEN`. Published games are stored in `game-catalog-data/` or `GAME_CATALOG_DIR`.

### Android APKs (Gradle)

```bash
npm run bundle-games
cd android
./gradlew assembleTvDebug assemblePhoneDebug
```

Generated APKs:
- TV: `android/app/build/outputs/apk/tv/debug/app-tv-debug.apk`
- Phone: `android/app/build/outputs/apk/phone/debug/app-phone-debug.apk`

## Creating & Publishing a Game

Games use the contract in [`docs/03-sdk-contract.md`](docs/03-sdk-contract.md). Scaffold a game with `npm run new-game -- <id> <title>`, bundle it with `npm run bundle-games`, and publish `bundle.js` through the catalog UI or API.

## Verification

```bash
npm run typecheck
npm run smoke
npm run bundle-smoke
npm run catalog-smoke
```

GitHub Actions runs `typecheck`, `smoke`, and `catalog-smoke` on relevant PRs/pushes, and `.github/workflows/release.yml` builds `passi-table-tv.apk` and `passi-table-phone.apk` on `v*` tags or manual dispatch.

More details on the API, publishing, and Android downloads: [`docs/05-game-distribution.md`](docs/05-game-distribution.md).
