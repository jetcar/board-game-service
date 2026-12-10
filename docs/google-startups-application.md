# Google for Startups Cloud Program — Application & Pitch Pack

This pack contains ready-to-use English answers tailored for the **Google for Startups Cloud Program** (**Start Tier — $2,000** for bootstrapped/pre-funded builders, with a clear path to **Scale AI Track — up to $350,000** once backed by an accelerator or Pre-Seed/Seed investor).

---

## 1. Pre-Submission Checklist (Do Before Clicking Submit)

- [ ] **Custom domain & business email:** Register a domain (e.g., `tablecastai.com`) and create a matching email (`founder@tablecastai.com` via Google Workspace or custom MX). *Avoid applying with `@gmail.com`.*
- [ ] **Deploy the landing page:** Publish [`landing/index.html`](file:///e:/repo/board%20game%20service/landing/index.html) to that domain (e.g., Cloudflare Pages, Vercel, or Cloud Run) and replace `founder@yourdomain.com` with your real email.
- [ ] **Google Cloud Billing Account:** Create a Google Cloud Project + Billing Account under your domain email. Copy your **Billing Account ID** (`XXXXXX-XXXXXX-XXXXXX`).
- [ ] **Live Gemini API Key test:** Get a free key from `https://aistudio.google.com`, run:
  ```powershell
  $env:GEMINI_API_KEY="YOUR_KEY"
  $env:PUBLIC_SHOWCASE="1"
  npm start
  ```
  and verify `GET /api/ai/status` reports `"mode": "gemini"`.
- [ ] **Record a 90-second demo video** (Loom / YouTube unlisted) using the script in Section 4 below.

---

## 2. Ready-to-Paste Application Answers (English)

### One-Line Pitch (max 140 chars)
> AI-native living-room tabletop console: Smart TV + smartphone multiplayer where Google Gemini generates, verifies, and hosts new games.

### Company / Product Description (100–200 words)
> **TableCast AI** turns any Android TV and guests' smartphones into a zero-friction multiplayer tabletop console. The TV renders the shared game board at 1080p while players scan a QR code to hold private hands, secret roles, and turn controls on their own phones — with zero app install required for guests.
>
> At the core of our platform is a compact, declarative **Scene & State SDK** executed inside an embedded QuickJS runtime on Android TV. Because every game is a pure, sandboxed TypeScript bundle (<1 MB) with strict public/private view separation, **Google Gemini** can act as an end-to-end **AI Game Factory**: users describe a tabletop game idea in plain language, Gemini generates the game module against our SDK contract, our backend bundles and runs automated multi-bot sandbox smoke tests (feeding any compiler/runtime errors back to Gemini for self-repair), and the verified game publishes live to the TV catalog in seconds.
>
> In addition to AI game authoring, Gemini powers our live **AI Game Master**, generating custom themed party word decks, voting dilemmas, cooperative twist events, and real-time TV announcer commentary.

### How We Use Google Cloud & AI (Technical Architecture)
> - **Google Gemini API / Vertex AI (`gemini-2.5-flash` & `gemini-2.5-pro`):**
>   1. *AI Game Generator:* Grounded in our Scene SDK contract (`types.ts` + `scene.ts`), generating deterministic multiplayer game modules with automated self-repair on compilation or sandbox verification errors.
>   2. *AI Game Master:* Structured JSON generation for themed party decks, cooperative scenario events, and low-latency live TV match commentary.
> - **Google Cloud Run & Cloud Storage (planned production deployment):** Hosting the dynamic game catalog, bundle CDN, and WebSocket relay for remote phone-to-TV sessions.
> - **Android TV + Kotlin/Jetpack Compose + QuickJS:** Local low-latency game execution on the TV with QR-code phone pairing.

### Planned 12-Month Cloud & AI Credit Usage ($2,000 Start Tier)
> - **~55% ($1,100):** Gemini API / Vertex AI token usage for AI game generation, multi-attempt self-repair, automated bot playtesting, and live AI Game Master content/commentary.
> - **~25% ($500):** Cloud Run instances for the catalog API, AI Studio backend, and WebSocket relay server.
> - **~20% ($400):** Cloud Storage + CDN for distributing verified game bundles and generated tile/artwork atlases to Android TV devices.

---

## 3. Clean Public Showcase Mode (No Third-Party Trademarks)

When running live demos or recording screenshots/videos for Google, start the server with:

```powershell
$env:PUBLIC_SHOWCASE="1"
npm start
```

- `http://localhost:8080/landing` — Public startup landing page
- `http://localhost:8080/` — AI Game Studio + Trademark-clean TV Catalog
- `http://localhost:8080/api/games?showcase=public` — Trademark-clean JSON catalog (`Mists of the Citadel`, `Roads & Citadels`, `Settlers' Isle`, `Midnight Express`, `Farmfront`, `Crown Shards`, `Explain It!`, `Majority Rules`, `High Card`)

---

## 4. 90-Second Demo Video Script

1. **0:00–0:20 (The Problem & Vision):** Show the landing page (`/landing`) and briefly explain: living-room board games are fun, but setup is slow and digital party packs are static.
2. **0:20–0:50 (Live Gemini AI Game Studio):** Open `/` (`PUBLIC_SHOWCASE=1` + `GEMINI_API_KEY` set). Type a game idea into **AI-генератор игр**, click **Сгенерировать и опубликовать**, show Gemini generating the SDK bundle, passing the automated VM smoke test, and appearing instantly in the live TV catalog.
3. **0:50–1:15 (Live TV + 4-Player Gameplay):** Show the Android TV emulator running **Mists of the Citadel** (`1920×1080`) with QR lobby + sprawling 120-tile board + ghosts, sealed crypts, and colored guard meeples.
4. **1:15–1:30 (AI Game Master + Close):** Click **AI-ведущий** to generate live TV commentary / themed party pack with Gemini and close with your roadmap on Google Cloud & Vertex AI.
