# Garden Defense — desktop integration

Garden Defense is a Phaser 4.2.1 tower-defense game built on the completed
deterministic ten-wave model. Three maps share fixed paths and eight build
sites. Rapid, splash and slow towers have two upgrade levels; the player can
pause while planning, switch explicit 1×/2× simulation speed, and must start
each wave.

Each window owns its Phaser renderer, audio context, pointer and focus
listeners, file subscription and disposal scope. The renderer is a view of the
model's health, currency, towers, enemies and projectiles.

## Try a guest game

Select a site and build a rapid tower. Upgrade it, start a wave and pause while enemies are still moving. Choose **Save to guest Files**. Reopen the saved game from the game window or double-click its `.game.json` file in Files. Play resumes only when you choose Resume. A guest save stays in this tab. Download a copy from Files before closing the tab.

## Desktop compatibility

In the December 15 WebOS preview, Chromium on Linux passed this guest workflow with both NVIDIA RTX PRO 6000 acceleration and SwiftShader software rendering. The checks covered half-width and maximized windows, the filename in the title bar and the restored game state. They required the matching WebOS and Desktop changes on the guest-gameplay review branch. Signed-in sync and physical phones still need a separate check for this revision.

For signed-in players, Save and Open use the desktop's My files. Checkpoints include the
map, wave queue, active enemies, projectile timers, coins, health, towers and
RNG state. Files are validated before replacing the live garden and restore
paused. Changed and conflicting files remain visible without replacing play.

## Current limitation

No authored `garden-advisor.riv` is supplied. The advisor uses text guidance, so the Rive acceptance gate remains open. Physical-phone
testing and a complete three-map, thirty-wave release playthrough remain open.

The isolated `tests/garden-defense-save-review.test.mjs` checks cancelled and
confirmed map changes and a save destination edited during a delayed write,
plus sync and reopen at desktop and emulated-phone sizes. Physical touch and
all ten waves on each map remain untested.

## Design requirements

The original [design brief, controls, save rules, artwork and acceptance plans](design/README.md) are retained as reference. They describe targets; the implementation and qualification status above takes precedence.
