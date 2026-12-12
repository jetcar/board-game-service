# Board Game Service

Turn your **TV** into a shared game board and your **phones** (or any browser) into private controllers. No extra accounts required — players join with a room code and a unique name.

---

## Screenshots

### TV Screen (Shared Board)

![Midnight Express on TV](marketing/screenshots/train-en-tv.png)

![Mists of Citadel on TV](marketing/screenshots/mists-en-tv.png)

### Phone Screen (Private Controller)

<img src="marketing/screenshots/mists-en-phone.png" alt="Mists of Citadel on Phone" width="320" />

---

## What to Tell Your AI Agent

You don't need to memorize terminal commands. Open this repo with your AI coding agent and say:

- **Set up TV & install the app:**
  > *"Follow `docs/setup-tv-and-phone.md` with me step by step: help me enable Developer Mode on my TV and install the TV app."*
- **Install on Android phone too (optional — browsers work without installing):**
  > *"Install the Phone app on my Android phone following `docs/setup-tv-and-phone.md`."*
- **Add a brand-new game:**
  > *"Create a new game `<game-id>` called `<Title>` with rules: `<describe rules>`. Follow `docs/03-sdk-contract.md`, add a smoke test, and verify with `npm run typecheck` and `npm run smoke`."*
- **Recreate an existing game from scratch (or test another AI model on it):**
  > *"Build `<game-id>` from scratch using `src/games/<game-id>/AGENT_PROMPT.md`."*

---

## Included Games & Agent Prompts

Each game has its own `AGENT_PROMPT.md` so any AI agent/model can recreate it from scratch (and record which model/agent created or tested it):

| Game | Players | Agent Prompt |
|---|---|---|
| **Card Battle** (`card-battle`) | 2–8 | [`src/games/card-battle/AGENT_PROMPT.md`](src/games/card-battle/AGENT_PROMPT.md) |
| **Crown Shards** (`crown-shards`) | 2–4 | [`src/games/crown-shards/AGENT_PROMPT.md`](src/games/crown-shards/AGENT_PROMPT.md) |
| **Explain It!** (`explain-it`) | 4–12 | [`src/games/explain-it/AGENT_PROMPT.md`](src/games/explain-it/AGENT_PROMPT.md) |
| **Majority** (`majority`) | 3–8 | [`src/games/majority/AGENT_PROMPT.md`](src/games/majority/AGENT_PROMPT.md) |
| **Midnight Express** (`midnight-express`) | 1–4 | [`src/games/midnight-express/AGENT_PROMPT.md`](src/games/midnight-express/AGENT_PROMPT.md) |
| **Mists of Citadel** (`mists-of-citadel`) | 1–5 | [`src/games/mists-of-citadel/AGENT_PROMPT.md`](src/games/mists-of-citadel/AGENT_PROMPT.md) |
| **Roads & Citadels** (`roads-and-citadels`) | 2–5 | [`src/games/roads-and-citadels/AGENT_PROMPT.md`](src/games/roads-and-citadels/AGENT_PROMPT.md) |
| **Settlers Isle** (`settlers-isle`) | 3–4 | [`src/games/settlers-isle/AGENT_PROMPT.md`](src/games/settlers-isle/AGENT_PROMPT.md) |
| **Farmfront** (`farmfront`) | 3–4 | [`src/games/farmfront/AGENT_PROMPT.md`](src/games/farmfront/AGENT_PROMPT.md) |

---

## Guides & Docs

- **TV & Phone Setup (User + Agent):** [`docs/setup-tv-and-phone.md`](docs/setup-tv-and-phone.md)
- **Game SDK Contract:** [`docs/03-sdk-contract.md`](docs/03-sdk-contract.md)
- **Architecture & Distribution:** [`docs/02-architecture.md`](docs/02-architecture.md), [`docs/05-game-distribution.md`](docs/05-game-distribution.md)

---

## Community & Links

- **Twitter / X:** [https://x.com/sdgfasgfsa](https://x.com/sdgfasgfsa)
- **Reddit:** [https://www.reddit.com/r/PassiTable/](https://www.reddit.com/r/PassiTable/)
- **Facebook:** [https://www.facebook.com/photo/?fbid=122105055411573235](https://www.facebook.com/photo/?fbid=122105055411573235)
