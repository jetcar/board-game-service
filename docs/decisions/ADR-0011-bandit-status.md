# ADR-0011: Player ammunition and loot panel

Status: accepted, 2026-11-30.

Midnight Express needs matching visual player status on the shared TV and private phone. Text with emoji does not provide six stable ammunition slots or consistent loot symbols.

Add the data-only `bandit-status` scene node with `name`, `color`, `ammo`, `purses`, `jewels`, and `strongboxes`. Android draws a colored hatless figure, six cartridge slots, and three loot counts. The game supplies authoritative counts. The node exposes neither hidden money values nor private cards. Existing nodes and game logic are unchanged.
