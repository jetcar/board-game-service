# Capability map: TV + phone board games

| Capability | Owns | Build order |
|---|---|---:|
| Per-game folders | `src/games/<id>/index.ts`, `assets/`, `smoke.ts`; APK `games/<id>/bundle.js` | 1 |
| Scene images | SDK image node, embedded game assets, TV and phone rendering | 2 |
| Tile game rules | Board, rotated tile edges, legal placement and scoring | 3 |
| Placement advisor | Candidate cells, rotations, score estimates and paging on phone | 4 |
| Midnight Express | Train cars, action programming, bandit movement and loot scoring | Independent |
| Settlers' Isle | Hex board, resource production, building costs and victory points | Independent |
| Catalog publishing | Bundle/file storage, listing and TV download | 5 |
| Emulator verification | TV downloads and runs the new game; phone can advise and act | 6 |

The central Node server remains a game catalog only. Multiplayer and game state remain on
the TV. Each game uses original assets and its own folder.
