# DRIFTFALL

A third-person battle royale with building. It runs in the browser on Three.js and WebGL 2, with no build step.

## Play

```bash
npm start
```

Then open http://localhost:8080 in a desktop browser. It needs a keyboard and mouse. Click **Play**; the mouse is captured during a match and Esc releases it.

| Key | Action | Key | Action |
|---|---|---|---|
| W A S D | Move | Z X C V | Wall, floor, ramp, roof |
| Mouse | Look | G | Change building material |
| Space | Jump, leave the Skyliner, open the glider | F | Edit a piece you built |
| Shift | Sprint | R | Reload; rotate a piece |
| Ctrl | Crouch; slide while sprinting | E | Open and pick up |
| Left / right mouse | Shoot or place / aim | Tab | Inventory |
| T, 1-5 | Pickaxe, item slots | Hold B | Emotes |
| M | Map | H | Drop item |
| Q | Build mode | Alt | Walk quietly |

All keys can be changed in Settings.

## Modes

Solo (30 players), Duos and Squads with AI teammates, 1v1 Arena, Box Fight, Practice Range and Creative. Every opponent and teammate is AI: there is no online multiplayer. Coins, cosmetics and quests are earned by playing and are stored in this browser only.

## Code

| File | Role |
|---|---|
| `src/main.js` | Boot, renderer, quality, frame loop |
| `src/game.js` | One match: actors, damage, rules, results |
| `src/player.js`, `animation.js`, `camera.js` | Movement, animation layers, camera |
| `src/weapons.js`, `inventory.js`, `loot.js` | Guns, items, chests |
| `src/building.js`, `builder.js` | Pieces, support, editing |
| `src/world.js`, `terrain.js`, `island.js`, `props.js`, `batch.js` | The island and its rendering |
| `src/ai.js`, `nav.js` | Bots and path finding |
| `src/storm.js`, `bus.js`, `effects.js`, `audio.js` | Storm, intro, particles, sound |
| `src/lobby.js`, `ui.js`, `thumbs.js`, `settings.js`, `save.js` | Menus, HUD, saved progress |
| `tools/` | Blender and Python scripts that made the files in `assets/` |

## Tests

```bash
npm test
```

Runs the physics tests, then plays the real game in headless Chromium (needs Playwright). `node tests/play.cjs guns build` runs only those groups; `ALL=1` lists every check.

Sources and licences are in `CREDITS.md`.
