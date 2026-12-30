# Garden Defense

Pip has six gardens to save. Pick a stump, build an Acorn Sling and start the first wave. A perfect garden earns three stars. The campaign has three difficulties, ten waves per garden, two boss waves and an endless challenge after victory.

- Use **1–8** or the arrow keys to pick a stump. **A, C, F, T** buy a Sling, Mortar, Frostbell or Coil. You can also drag a tower onto the board.
- Use **U** for upgrades and **I** for the final specialty. Switch target priorities or sell a tower for half its cost. **Ctrl+Z** undoes a planning move.
- **Space** starts, pauses or resumes a wave. **X** changes speed. **Esc** opens the game menu.
- Collect leaves with **G** or tap them. Cast Rain with **R** or Sun with **S** when the meter fills. Choose a gift after waves three and seven.
- Read Pip’s field guide for the six pests, armor, tower specializations and star requirements. Settings include separate effects and music levels, mute, reduced motion and high contrast.

## Saves

Quick resume stores the garden and a pre-wave retry point for this workspace. Guests keep these in the current tab. Signed-in players keep browser-local progress. Named checkpoints in **Game files** use the WebOS guest or account file store and remain separate from quick resume. Download guest checkpoints from Files before closing the tab.

Files open paused, including mid-wave checkpoints. The validator accepts the original three-map rules-1 files and the extended rules-2 format. Changed, removed or conflicting files require an explicit new destination or a fresh open. The app checks the owner, version and selected digest before applying a file.

## Development

Use Node 24, then run each command from this directory.

```sh
npm ci
npm run typecheck
npm test
npm run build
```

The production output in `dist/` contains `index.mjs`, `index.css` and relative assets. The entry exports synchronous `mount(host)` with an idempotent disposer. A fixed-step simulation drives native Canvas rendering and Web Audio. Run `node build.mjs --demo` and serve `dist/` over HTTP for a local smoke test without the desktop file provider.

The tests include campaign runs, exact mid-wave restoration, old checkpoints, targeting, geometry and simulated guest and account file operations. The [illustration and sound credits](ASSETS.md) include the production prompts. The [original design notes](design/README.md) remain for reference.
