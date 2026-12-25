# DRIFTFALL

A low-poly, third-person battle royale with building. It runs in the browser on Three.js and WebGL 2, with no build step and nothing to install besides Node. People play together online through the match server in this repository; the same game also plays offline against bots.

## Start

You need [Node.js](https://nodejs.org) 20.6 or newer (developed and tested on 22). There is no `npm install`.

```bash
npm start
```

Open http://localhost:8080 in a desktop browser. It needs a keyboard and a mouse. The page connects to the server by itself; the menu shows **Online** above the Play button.

**Play with friends in the same network:** they open `http://<your computer's address>:8080`. One person clicks **Create a party** and reads out the code, the others enter it under **Friend's code**. The leader presses Play. People who queue for the same mode within 15 seconds land in the same match, and bots take the empty places.

**Offline:** click **Go offline**, or open the page from any static web server (`python3 -m http.server 8080`). Everything except playing with other people works.

## Controls

| Key | Action | Key | Action |
|---|---|---|---|
| W A S D | Move | Z X C V | Wall, floor, ramp, roof |
| Mouse | Look | Q | Build mode on or off |
| Left / right mouse | Shoot or place / aim | F | Edit a piece; again to confirm |
| Space | Jump, leave the bus, open or cut the parachute | R | Reload; rotate a piece; right mouse resets an edit |
| Shift | Sprint | G | Change building material |
| Ctrl | Crouch; slide while sprinting | E (hold) | Open, revive, collect a card, use a van |
| T, 1-5 | Pickaxe, item slots | E | Pick up |
| Hold B | Emote wheel | Tab / M | Inventory / map |
| Alt | Walk quietly | H | Drop item |

All keys can be changed in Settings.

## Modes

| Mode | Players | Online |
|---|---|---|
| Solo | 30, everyone for themselves | yes |
| Duos | 15 teams of two | yes |
| Trios | 10 teams of three | yes |
| Squads | 8 teams of four | yes |
| 1v1 Arena, Box Fight | you against one bot | no |
| Practice Range, Creative | training and free building | no |

In team modes a hit that would eliminate you knocks you down first. Teammates revive you by holding E, or carry your card to a reboot van. Bots come in Easy, Medium, Hard and Expert.

## Put the server on the internet

Any machine or service that runs Node or a Docker container and allows WebSockets will do. Static hosts such as GitHub Pages can show the page but cannot run matches.

```bash
docker build -t driftfall .
```

```bash
docker run -p 8080:8080 -v driftfall-data:/data driftfall
```

| Variable | Default | Meaning |
|---|---|---|
| `PORT`, `HOST` | `8080`, `0.0.0.0` | Where the server listens |
| `DATA_DIR` | `server/data` | Accounts, coins and progress (`accounts.json`). Keep and back up this folder |
| `QUEUE_SECONDS` | `15` | How long matchmaking waits for more people |
| `MAX_MATCHES` | `8` | Matches at the same time, one thread each |
| `WINTER` | `auto` | Winterfest: `auto` (1 December to 15 January), `on` or `off` |

- Use HTTPS in front of it (a reverse proxy or your host's own). The page then switches to `wss://` by itself. The proxy must pass WebSocket upgrades for `/ws`.
- Run one instance. Parties, queues and accounts live in that process and in `DATA_DIR`, not in a shared database.
- `GET /health` answers with the number of players and matches.
- A page hosted somewhere else can join your server: enter its address in Settings, under Game server.

## How online play works

The server runs the same game code as the browser, 30 times a second, and is the only one that decides anything that matters. Browsers send key states and camera direction, never results. Damage, eliminations, building, edits, loot, revives, coins and XP come from the server; purchases and rewards are checked there and every coin movement is in the account's ledger once. Your own movement and building are predicted so they feel immediate and are corrected if the server disagrees. Shots are judged by what the shooter saw, up to 0.32 seconds back. After a lost connection the page reconnects into the same match for up to a minute.

Accounts are anonymous: the browser keeps a random token and the server stores only its hash. There is no password and no way to recover an account whose browser data was cleared.

## Code

| Path | Role |
|---|---|
| `src/main.js` | Boot, renderer, quality, frame loop, moving between menu and match |
| `src/game.js` | One match: actors, damage, rules, results. Runs as `local`, `server` or `client` |
| `src/player.js`, `animation.js`, `camera.js`, `control.js` | Movement, animation layers, camera, input |
| `src/weapons.js`, `inventory.js`, `loot.js`, `acts.js` | Guns, items, chests, checked player actions |
| `src/building.js`, `builder.js` | Pieces, support, preview, editing |
| `src/teamplay.js`, `storm.js`, `bus.js` | Knock, revive, reboot; storm; bus |
| `src/ai.js`, `nav.js` | Bots and path finding |
| `src/progress.js`, `config.js` | Accounts, XP, coins, quests, rewards; all numbers and content |
| `src/world.js`, `terrain.js`, `island.js`, `winter.js`, `props.js`, `batch.js` | The island, Winterfest and rendering |
| `src/models/` | Low-poly characters, trees and props, generated in code |
| `src/lobby.js`, `ui.js`, `sheets.js`, `mapview.js`, `settings.js` | Menu, HUD, results, map, settings |
| `src/net/` | Online client: connection, prediction, smoothing, message format |
| `server/` | Web server, accounts, parties, matchmaking, match threads |
| `tools/` | Blender and Python scripts that made the files in `assets/` |

## Tests

```bash
npm test
```

| Part | What it does |
|---|---|
| `npm run test:physics` | Collision tests in Node |
| `npm run test:play` | Plays the real game in headless Chromium: menu, movement, guns, building, loot, team play, air, Winterfest, bots |
| `npm run test:online` | Server and clients with simulated delay, the real server over sockets, then two real browsers in one match |

The browser tests need Playwright with Chromium. `node tests/play.cjs guns build` or `node tests/online-rules.mjs team` runs single groups.

Sources and licences are in `CREDITS.md`.
