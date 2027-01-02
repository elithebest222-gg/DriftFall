# DRIFTFALL

A third-person battle royale with building, in a painted cartoon look: rolling hills, trees with crowns like clouds, weathered wood and a big sky. It runs in the browser on Three.js and WebGL 2, with no build step. Play online with other people straight from GitHub Pages, run the match server in this repository for a stricter setup, or play offline against bots.

[![Watch the trailer](assets/ui/trailer.webp)](assets/trailer.mp4)

## Put it on GitHub Pages

1. In the repository open **Settings**, then **Pages**.
2. Under **Build and deployment** choose **Deploy from a branch**, then `main` and `/ (root)`, and press **Save**.
3. After a minute or two the game is at `https://<owner>.github.io/<repository>/`.

Nothing else is needed. The file `.nojekyll` tells Pages to serve everything as it is.

**Play with friends:** everybody opens the same page. One person presses **Party**, then **Create a party**, and reads out the code; the others press **Party** and type it in. The leader picks **any** mode and presses **Play**. A party has room for four. In 1v1, Box Fight and Red vs Blue the party drawer shows a Blue and a Red button for everybody: friends on different sides play against each other, friends on the same side play together, and bots fill the empty places. **Friends list:** log in, press **Party**, then the **Friends** tab. Type a player's account name and press **Add**; they press **Accept**. You then see who is online, and **Join** or **Invite** brings you into one party without a code. It needs the Firebase setup with the current rules: see [ACCOUNTS.md](ACCOUNTS.md#friends).

Without a party, people who press Play for the same mode at about the same time land in the same match, and bots take the empty places. Switch **Fill** off to play with your party and bots only.

## Make your own game modes

Play → the picture of the mode → **Made by players** (or Menu → **Make your own game**). There are three ways in:

- **Ready games**: Weapon Ladder, Hold the Tower, Last One Standing, Container Yard, Sniper Towers and Sky Race. Play them, or press **Copy and change** and make them yours.
- **Make your own game**: start on an empty deck, the big island, the small island or the farm land. Build walls, floors and ramps, and open the tools with the inventory key: devices (start pads for everybody or one side, zones, switches and gates, danger fields, portals, weapon stands and more), scenery objects, and **Rules of the game**.
- **Games by others**: what players have shared on this page.

The rules are chosen with the mouse: what wins (eliminations, last one standing, hold the zones, weapon ladder, a race, tokens, or nothing at all), everybody alone or Blue against Red, how many players, AI players and how good they are, points, time, weapons and their rarity, shield, building, and when you come back. **Test the game** starts it right away, and **Back to editing** in the pause menu brings you back. `.` places the last thing again, `,` takes away what is in front.

A party plays your game together. With two sides the leader picks **Play together** or **Against each other**. These games give no XP, coins or challenges, so nobody can build a machine that makes coins.

Share a game with **Share** → **Copy a link** (whoever opens it can play it at once) or **Save as a file**. Games you want everybody to find go into `custom/games`, see [custom/README.md](custom/README.md).

For the list **Games by others** you need an online account. **Share** → **Submit for everybody** sends a game to the admins; others see it only after an admin approved it, and every change needs a new approval.

For whoever runs the page: publish `firestore.rules` in the Firebase console, then make an admin by creating the document `admins/<account ID>` in Firestore (any field). The account ID is shown under Make your own game → My islands.

## Start it on your computer

You need [Node.js](https://nodejs.org) 20.6 or newer (developed and tested on 22). There is no `npm install`.

```bash
npm start
```

Open http://localhost:8080 in a desktop browser. It needs a keyboard and a mouse. The page finds the match server by itself, and friends in the same network open `http://<your computer's address>:8080`. The button at the bottom left of the menu shows the connection: **Online: server**, **Online: direct** (no server, players connect to each other) or **Offline**. The gear at the top right has **Go offline**.

## Controls

| Move | | Fight | |
|---|---|---|---|
| W A S D or arrow keys | Move | Left mouse | Shoot, place, swing |
| Mouse | Look | Right mouse | Aim |
| Space | Jump, climb, leave the bus, open the glider, or close it again to fall faster | R | Reload; hold it next to a knocked teammate to carry them, press it again to put them down |
| Shift | Sprint (you sprint by default; Settings can turn that off, then you hold this key) | E | Pick up, open or close a door; hold it to open a chest, revive, collect a card or use a van |
| Ctrl | Crouch | F | Pickaxe |
| = | Auto-run, on and off | 1-5 | Item slots |
| ` | Walk quietly | Mouse wheel | Next item |

| Build | | Menus and friends | |
|---|---|---|---|
| Q | Build mode on or off | Tab or I | Inventory |
| Z X C V | Wall, floor, ramp, roof | M | Map; a click on it sets a marker |
| T | Trap | Hold B | Emote wheel |
| Left mouse | Place | Left Alt or middle mouse | Marker for your team, twice quickly: danger |
| R | Rotate a piece | Enter | Chat with your party |
| Right mouse, or P | Next material | Y | Your microphone on or off |
| G | Edit a piece; right mouse resets the edit; G again finishes it | U | Drop item |
| H | Repair a damaged piece; upgrade a whole one | | |

All keys can be changed in **Settings, Keyboard**. Click a field, then press a key or a mouse button (also the two on the side and the wheel itself) or turn the scroll wheel: up and down are two different ones. A mouse button or a wheel direction with an action of its own no longer does what it usually does. **Reset an edited piece** is there for the scroll wheel: one step makes an edited piece whole again, in the edit or just looking at it. There are three layouts to start from: **Standard**, **Pickaxe on 1** (items on 2 to 6) and **Old School** (F1 to F5 are wall, floor, ramp, roof and trap, and F1 outside of build mode is the pickaxe; on a Chromebook hold the search key for F1 to F5). The arrow keys walk; the same page lets them look around instead.

**Trackpad:** a Chromebook asks once whether you play with a trackpad or a mouse. Any other laptop: Settings, Controls, Trackpad controls. With them the game is played like this:

| Trackpad or key | Action |
|---|---|
| Tap or click, or / | Shoot, place, swing |
| Tap with two fingers, or right Shift | Aim; the same again stops aiming |
| Swipe with two fingers | Next weapon or piece: one swipe, one step |
| J L O K | Look around without the trackpad |
| N | Turn around at once |
| Z X C V | Choose a piece; the same key again places it, holding it keeps building |
| Hold G | Move over the tiles and let go: the edit is done |

- **Trackpad speed** is how far the camera turns with your finger. A quick swipe turns further than a slow one.
- **Aim help** (on) slows the crosshair down beside an opponent and follows them a little, as games do for a gamepad. It never finds anybody by itself and never works through a wall.
- **Shoot by itself** (off) fires as soon as the crosshair is on an opponent the gun can reach.
- /, right Shift, J L O K and N work with a mouse as well. If you would rather look around with the arrow keys: Settings, Keyboard, Arrow keys. Aim help and shooting by itself do not.

**Climbing:** jump at something with an edge you can reach, up to about two metres, and hold forward: you pull yourself up. Low things are hopped over. A wall of full height stays out of reach.

**Landing:** next to your character stands what Space does right now: open the glider or go back to skydiving. On the corner map and the big map land nobody of your profile has been to is grey and its name is `???`; it gets its colours for good when you get there.

**Aiming** keeps the camera close over the shoulder. Sniper rifles have a scope. If you would rather look through the sight of a rifle: Settings, Controls, "Look through rifle sights".

**Loot** lies in a soft light in the colour of its rarity, and a card beside it says what it is, which ammo it needs and how many rounds are in it. Chests and ammo boxes: hold E to search. Searching, reloading and healing show a ring with the seconds that are left.

**Launch pads** stand all over both maps (the light blue dots on the map). Step on one, fly 19 metres up, and press Space on the way down for the parachute. **Shockwaves** are grenades that hurt nobody: everybody close by is thrown away, you too, and lands softly. One at your own feet is an escape.

**Building:** a deep blue blueprint with white chalk strokes shows where the piece goes, red means blocked. On it stands a small panel: its full strength, and below the keys for Edit, Build with the price, Material and Rotate. With the plans in hand you run a little slower, a bit under a second for each square, so that every piece is up before you reach it; and the building pieces at the bottom right come forward while the items step back. The crosshair decides: a wall goes to the side of your tile it points at, also in a corner, and one storey higher when you look over the top of it; floors, ramps and pyramids go to the tile it meets, at most one ahead, and to your own when a wall is in front of you. A wall followed by a ramp gives a ramp on your side of the wall, and you are lifted onto it. A spot that is taken shows no blueprint, and clicking on does not start a second wall behind it. Keep the button down and change the piece: the next one stands at once, so wall, floor and ramp of a turn follow within a few tenths of a second. A click that comes a moment too early is kept for a tenth of a second. **Building speed** (Settings, Controls, Building) is how fast pieces follow each other while you hold the button: Slow, Normal or Fast. A new click always builds at once, and Slow also leaves an edit open for half a second so that you can click its tiles one by one. A new or edited piece starts as pale blue as the blueprint and turns solid within a second; it stands at once as a frame of logs with milky, see-through boards in it; the real boards, blocks or panels go in one after the other while it gains strength; a hit flashes red. **Editing:** look at a piece you built and press G, or just near it: when the crosshair goes past everything, the closest piece of yours is taken, the one you built last first. So a pyramid can be edited right after it was placed, without looking down at it. A wall turns into clear blue tiles; floors, ramps and pyramids are edited on flat tiles at their foot, under the piece, and the shape you will get is seen through above them. A tile that is taken out turns grey in the same moment, and a crosshair beside the piece takes the tile next to it. The panel then shows Confirm and Reset. Drag over the tiles, they open at once, and let go; you see the new shape before it is finished. There are 15 wall shapes, 4 ramps, 5 floors and 5 pyramids, plus their turned and mirrored versions; tiles that make none of them stay selected and the piece does not change. Dragging over a whole ramp turns it in the direction of the stroke. **Auto Confirm Edits** (Settings, Controls, Building) is on at first: letting go finishes the edit. With it off, G confirms. The piece you look at shows its strength, the edit key and what H does. **The crosshair** shows what is in your hands: two arcs and a dot for the pickaxe and everything to eat or throw, an arrow for the plans, nine small tiles while editing, cut corners for shotguns, four lines for rifles, pistols and snipers, a broken ring for everything that sprays, and arcs with marks below for what flies in a curve. The ones of the guns open and close with the spread. They are drawn in `src/crosshair.js`. **Aiming** a rifle looks through its red dot sight. Settings has a switch for the sight and sliders for the camera distance and the field of view (80 degrees wide at first).

**Repair and upgrade:** look at a piece of your team and press H. A damaged one gets a quarter of its strength back for 3 of its material. A whole one becomes the next better material for 10 of it: wood to stone, stone to metal. While you hold H it only repairs.

**The light** changes while a battle royale goes on: day at the start, an orange evening, a blue night with lamps in the houses, and a bright morning for the last circle. Near the storm the sky turns violet. It is the same for everybody in a match, and the night is bright enough to see everybody. Blitz, and seasons that are dark anyway, keep their own light.

**When you win** a battle royale, a blue ribbon with a golden #1 comes up. For four and a half seconds you still walk, look around, shoot and open the emote wheel yourself (nobody dances for you), then the page with your rewards and the buttons opens. **When you are out**, you watch whoever did it over their shoulder, or a teammate who is still in. The camera looks where they look and never goes around them by itself. In the battle bus it is behind the bus from the first moment.

**Traps** lie in chests, mostly one at a time. T shows where one goes: a wall, a floor or a ceiling of your own team or of the island, without an opening. After a second it is ready. An opponent who comes close hears a click and has less than half a second to get away, then the spikes take 150. Five seconds later it is ready again. It goes when the piece breaks or somebody edits it. Your own team is safe.

**The map:** M opens it over the whole screen, with the tabs Map and Quests (Tab or a click changes between them). The wheel, or two fingers on a trackpad, zooms where the cross is, dragging moves the map, a click sets a marker, a right click removes it, R shows the whole island again. On the left: storm circle, time and damage, eliminations of your team, players left, coins. Land you have never been to is grey and its places are called ???; walk or glide into a place and it gets its colours and its name, for good, with your account. Quests lists the season's challenges, the daily ones and the milestones with how far you are.

**Markers:** Left Alt or the middle mouse button marks what you look at: a place, an item with its name, or an opponent. Pressed twice quickly it means danger. Your team sees it in the world, on the compass and on the map, with your name and the distance. The same key on your own marker takes it away. On the big map (M) a click sets one and a right click removes it.

**Chat and voice** are for the friends in your party and nobody else, in the menu and in a match. Enter opens the chat. Links, phone numbers and rude words are taken out. For the voice nothing has to be held: Y (or the big button in the Social panel) switches your microphone on, and it only sends while you speak. Press Y again to mute yourself. The browser asks for the microphone the first time, and it is off again on your next visit. The voice goes through the party leader's browser (or your server) to the others, and nothing is recorded. Whoever talks moves the mouth of their character and has a speaker sign beside their name.

The **emote wheel** opens with B, in the lobby and in a match: hold the key, point at an emote and let go, or press B once and click. It has eight fields, the mouse wheel turns to the pages with all your other emotes, and in the lobby the friends in your party see what you do. What is on the first page is chosen in the locker.

The **Social panel** (the two people at the top right, the **Party** button, or the pause menu in an online match) has everything for it: party chat or team chat, microphone, headphones (hear nobody), who is in the party and who is talking, mute and volume for every friend, the written chat, party codes, and the voice settings: open microphone or hold a key, how loud you have to speak, which microphone, and **Hear yourself** to test it.

**Inventory** (Tab): everything you carry in three rows, **Equipment**, **Ammo** and **Resources**, and on the left what the chosen thing can do. Drag something to another slot to change places, drag it out of the boxes to put it down. **X** puts down all of it, **Z** asks how many: that works for ammo, materials, traps and stacks, so you can share with your team. What you have put down stays there until you walk away from it. 999 of every ammo and material is the most you can carry (500 of each material in Arena). Auto-run goes on while the page is open.

The item bar shows all the rounds there are for a gun, in it and in your bag, with the sign of its ammo. The big number on the left is what is in the gun now, and after it what is left in the bag.

## Arena

The switch **Normal / Arena** stands under the mode in the menu and on the page Game Modes. It works for Solo, Duos, Trios and Squads, and all four count for the same points. There are three leagues with ten divisions. A click on your division shows all of them.

| Division | From | Bus fare |
|---|---|---|
| Open League I, II, III, IV | 0, 500, 1,000, 1,500 | none |
| Contender League I, II, III | 2,000, 3,000, 5,000 | 20, 30, 40 |
| Champion League I, II, III | 7,500, 10,000, 14,000 | 50, 60, 70 |

| Points | Solo | Duos | Trios | Squads |
|---|---|---|---|---|
| Each elimination | +20 | +10 | +7 | +5 |
| +60 for reaching the | top 25 | top 13 | top 8 | top 6 |
| +30 more for the | top 15 | top 8 | top 5 | top 4 |
| +30 more for the | top 5 | top 3 | top 2 | top 2 |
| +60 more for | the victory | the victory | the victory | the victory |

- An elimination gives back 50 health or shield, and 500 of each material is the most you can carry.
- The badge under the map shows your points and your division during the match, and next to it stands what gave or cost points: the bus fare when you leave the bus, eliminations, places.
- You can go down inside a league, but nobody falls out of a league once it is reached. Champion League III goes on without an end.
- Reaching a division for the first time pays coins, once.
- When you are out (or have won), the screen shows it before the results: the badge sits in a ring, the points count, and when the ring is full it cracks and the next division comes out. Losing points runs it down the same way. A click, Space, Enter or Escape skips it.
- AI players get better with your division instead of the setting under Game Modes. In a party the average of the points counts.
- Leaving early or closing the page counts as the place you had at that moment.
- Arena and normal players wait in different queues. In a party the leader chooses, and everybody sees it on the button.
- On a match server the points are kept there. Without one every browser keeps its own, like coins and XP, so it is as honest as the person at the keyboard.
- Points from the old ranks are still there and count as Arena points.

The numbers are in `src/ranks.js`, the badges are drawn in `src/badges.js`, the points during a match in `src/arenahud.js`.

## Tournaments

The tab **Compete** (the trophy) has ten cups that are open every day. Whoever is **#1 of the table at the end wins what is on the poster for free**: a skin, a pickaxe or a glider out of the folder `custom` (while there are fewer than twenty of those, also the good pickaxes, back blings and gliders of the item shop). Every cup gives away another one each day, all ten are different, and the day changes at 8 pm like the item shop. **Tomorrow** shows what comes next.

| Cup | Players | What is special | Placement |
|---|---|---|---|
| Solo | 100 | | top 50 +10, top 25 +15, top 10 +25 |
| Blitz | 20, one life | small map, fast storm, good loot on the floor | top 8 +20, top 4 +30 |
| Sniper | 100 | only sniper rifles, crossbows and revolvers | top 50 +10, top 25 +15, top 10 +25 |
| Shotgun | 100 | only shotguns | top 50 +10, top 25 +15, top 10 +25 |
| Gold | 100 | every weapon is legendary | top 50 +10, top 25 +15, top 10 +25 |
| No Build | 100 | nobody can build | top 50 +10, top 25 +15, top 10 +25 |
| Duos | 50 teams | | top 25 +10, top 12 +15, top 5 +25 |
| Trios | 33 teams | | top 16 +10, top 8 +15, top 4 +25 |
| Squads | 25 teams | | top 12 +10, top 6 +15, top 3 +25 |
| Reload | 6 squads | small map, respawns after 15 seconds | top 3 +30 |

The cups stand in a row of posters, in the colours of each cup, with the prize of the day on them. The arrows, the arrow keys or a click turn the row, **Tomorrow** shows what is on tomorrow's posters, and **Event details** (or a click on the poster in the middle) opens one cup: the prize, the rules, the points, the leaderboard, and the button Play.

In every cup an **elimination is worth 10 points** (for the whole team) and a **victory 100**. In the Sniper, Shotgun, Gold and No Build Cup everybody starts with 50 shield. A cup is **three matches with the same players and the same AI players**, and the points of all matches are added up.

- The badge with the pickaxes under the map counts the points during a match, says what they were for, and shows the place in the cup. It is there **only in tournaments**, not in Battle Royale or Reload; Arena has its own.
- After every match comes the table with all players of the lobby. Real people and AI players are marked. A click on a row shows matches, victories, averages, and how many points came from eliminations and from placement. The button **Last cup** on the page Compete opens the last one again.
- Playing alone, the cup waits for you: go back to the lobby and play match 2 later. With other people the next match starts after 25 seconds, or as soon as everybody has pressed Ready. If somebody leaves the cup, an AI player takes the place.
- Every cup goes through all the prizes in turn. `custom/shop.json` can tie a thing to one cup, or keep it out of the cups.
- Second and third place pay 100 coins, the best third 50. Winning the same cup again on the same day pays 150, and 500 if you already have the prize.
- Leaving a match or closing the page counts as the place you had at that moment. AI players are the same for everybody.

The rules are in `src/cups.js`, the cups themselves in `src/config.js` (the lines that start with `cup(`). A new line there is a new cup, with a poster, a queue and a leaderboard of its own.

### The leaderboard

Next to the posters is a list of the **real people** who play the cups today, with their names and points, best first. It is live: an elimination in somebody's match is on everybody's list a moment later, and a green dot marks who is playing right now. **All cups** adds up the best result in each cup. AI players are not on it. A new day starts an empty list.

How it works depends on where the game runs:

| | Who keeps the list | What that means |
|---|---|---|
| GitHub Pages | the browsers of the players, together | Everybody has a copy. Everybody who has the game open swaps news with the others. Results of somebody who was never online at the same time as anybody else cannot reach the others |
| GitHub Pages with [`login.json`](ACCOUNTS.md) | also Firebase, for players who are logged in | Their results are there for everybody, also when nobody else is online |
| Your own server | the server | It counts the points itself, so nobody can make them up |

- The name is the player's name in the game: Settings, Account. Whoever has not chosen one is called something like Drifter 4552. Rude names are replaced.
- **Settings, Account, Show me on the leaderboard** switches it off. Then no name and no points are sent, and only the player sees them. The number of players online still counts them, as a number without a name.
- Without a server nobody can check what another browser says. Impossible numbers are refused, but somebody who knows how can still cheat on the list. That is why prizes never depend on it: they go to the winner of the own three matches.
- The browsers are connected directly, like in a match, so they can see each other's internet address.

## Accounts

The lobby has a button **Save your progress**: a name and a password, and coins, level, items, Arena points, challenges and settings belong to that account. Of the settings, everything that is about the player comes along to every computer: keys, mouse and scroll binds, mouse speed, building, camera, sounds, voice and chat. What is about the computer stays on it: picture quality, resolution, full screen, trackpad or mouse, which microphone, and the connection. What a guest has reached so far goes into the first account they make. Logging out brings the guest back, and several people can use one computer.

- **Without any setup** accounts are kept in the browser they were made in. A save code (Account, **Save code**) carries the progress to another computer.
- **On every computer:** the page needs a free place to store them. [ACCOUNTS.md](ACCOUNTS.md) explains the setup in six steps; at the end you enter the values of your Firebase project in `login.json`. The ones in this repository belong to the page of this repository. Whoever copies the game replaces them with their own, or empties them.
- Creating accounts and logging in uses the official Firebase SDK in `vendor/firebase`. It is only loaded when somebody uses an account.

There is no e-mail address in an account, so a forgotten password cannot be reset.

Accounts of admins own everything and have powers against bots. [ACCOUNTS.md](ACCOUNTS.md#admins) explains what they can do and how to add one.

## Weapons

There are 31. Twenty-three come in every colour from grey to gold; eight exist only as legendary ones:

| Legendary weapon | What it does |
|---|---|
| Stormlance | Lightning that goes straight through walls and hurts everything on its way |
| Cinder Maw | A shotgun that sets people on fire for four seconds and eats wood; water puts the fire out |
| Glacier | A rifle that slows whoever it hits |
| Solaris | A rifle that gives 4 shield for every hit |
| Gale Cannon | Blows people away and does little damage; a shot at your own feet is a big jump. Needs no ammo |
| Undertow | Its shot opens a spot that pulls everybody near it together and hurts a little. Needs no ammo |
| Prism | The shot comes off walls and the ground up to three times and gets a quarter stronger each time |
| Firefly | Four small rockets that follow whoever is in front of you |

Some of the others work in their own way, too:

| Weapon | What is special |
|---|---|
| Twin Vipers | A pistol in each hand; they fire in turn |
| Cyclone | A minigun. It has to get going first; aiming keeps it turning |
| Hammerfall | A shotgun you charge: hold the button, let go when the bar says so |
| Skipper | Launches grenades that bounce, and go off at once when they touch somebody |
| Frontier | A lever rifle, loaded one by one, so you can shoot in between |
| Timberline, Echo | A hunting rifle without a scope, and a sniper rifle with five quick shots |

They are rare finds in chests and on the floor. The Practice Range has every weapon on a rack, and Tab in Practice and Creative opens a list with all of them. In 1v1, Box Fight and Red vs Blue everybody starts with the same set; in 1v1 and in the two halls of Red vs Blue ten spare weapons lie on the ground, and a taken one is back after two seconds. Damage, names and rarity are in `src/config.js`, how often each one turns up in `src/loot.js`.

## Seasons: switch them on and off

Everything is in the file `seasons.json`. Nothing about it can be changed in the game's menu.

1. Open [`seasons.json`](seasons.json) on GitHub and press the pencil (**Edit this file**).
2. Change `"on": true` of the running season to `"on": false`. For another season, change its `"on": false` to `"on": true`.
3. Press **Commit changes**. The site updates by itself after a minute or two; players see it after reloading the page.

**If every season is off, the regular island is used.** That is the setting for the time after Winterfest. If two are on, the first one counts. A typing mistake in the file never breaks the game: it uses the regular island and says so in the browser's console.

| Season | What it brings |
|---|---|
| `winterfest` | Snow, frozen lakes, gifts, snowmen, a giant tree |
| `blossom` | Spring: blossom trees, tulips, painted eggs |
| `heatwave` | High summer: beach things, ice cream carts, a huge sandcastle |
| `frightnights` | Autumn evening, pumpkins, ghosts, graves |
| `neonnights` | Night with neon signs, arcade machines, speakers |
| `magmarising` | Ash, glowing cracks, rivers of cooled lava |
| `starfall` | Meteors, star shards, alien plants, a saucer |
| `goldensands` | Desert, ruins, camels, a sphinx |
| `my-season` | The template for your own |

Every season has its own look, seven challenges and a reward road.

### Make your own season

Copy the block of `my-season`, paste it behind a comma, give it a new `id` and change what you like. Fields you leave out keep a sensible value.

| Field | Meaning |
|---|---|
| `on` | `true` or `false` |
| `id` | Short name without spaces. Progress is stored under it, so a new `id` starts from zero |
| `name`, `text` | Title and one line for the menu |
| `look` | What to start from: `regular`, `winterfest`, `blossom`, `heatwave`, `frightnights`, `neonnights`, `magmarising`, `starfall`, `goldensands` |
| `colors` | `#rrggbb` for `grass`, `grassLight`, `sand`, `dirt`, `rock`, `field`, `leaves`, `leavesLight`, `water`, `deepWater`, `sky`, `horizon`, `fog`, `sun`, `cover` (a layer on top of everything, like snow) |
| `night` | 0 is day, 1 is night with lit windows and lamps |
| `sunlight`, `haze` | Brightness of the sun (0.5 to 5), thickness of the haze (0.3 to 3) |
| `weather` | `snow`, `petals`, `sparkle`, `leaves`, `motes`, `embers`, `dust` or `none` |
| `props` | `landmark` (one, in the middle), `find` (players search for it), `big`, `stalls`, `small`, `posts`, `wild`, `eaves` (on the houses). The names are in `PROP_NAMES` and `EAVES` in `src/seasons.js` |
| `finds` | What the thing to find is called in the challenge |
| `xpBoost` | 1 to 2 |
| `rewards` | Up to eleven steps. A number is coins, a text is an item, for example `"pickaxe:neon"` |

## Your own skins, emotes and loading screens

The folder [`custom`](custom) is yours. What you put into it (skins, emotes, pickaxes, gliders, animations, maps, loading screens) is in the game, without touching the code.

The easy way is the **Maker**: add `maker.html` to the end of your page's address (admins also find it in the **Locker** under **Make your own**). It shows the character live, you choose everything with the mouse, and it writes the text for the file. Copy it, press **Open on GitHub**, paste, commit. A minute or two later it is in the game and in the item shop.

- **The skins in this folder are the only characters of the game.** You, your friends, the AI players and the dummies all wear them. Players **buy them in the item shop** with coins they earned by playing, or get them out of the battle pass and the cups; the first one of the list belongs to everybody. While there are none, everybody is the same plain figure (**Drifter**). In one match the AI players wear at most five different skins from 3D files, on the lowest graphics setting three, so that a Chromebook can hold them. A model without bones gets simple ones from its shape.
- **Skins** can be your own 3D model: a `.glb`, `.vrm` or `.fbx` with bones, from Blender, Mixamo, VRoid or any other program. The game puts it on its own skeleton, so it runs, shoots and dances like every other skin, and the Maker makes it small enough for a Chromebook. Or they are put together from parts (14 kinds of hair, 17 hats, tops, patterns, trousers, shoes, logos or a number, 15 extras) in your colours.
- **Emotes** use your own animation (`.fbx` from Mixamo, `.glb`, `.bvh` or a Unity `.anim`), which is fitted to every character by itself, or a mix of the emotes of the game, with your own song.
- **Pickaxes and gliders** are made in the Maker, under **Pickaxes & gliders**: pick your `.glb` or `.fbx` files, all at once. The game finds out which is which, makes them small, turns them the right way and puts them into the hands; a glider with a movement of its own beats its wings. **Save the file for GitHub** gives one file with all of them, `my-gear.dfgear`: upload it into `custom/gear`, that is all. **Use them in my game** keeps them in your own browser instead, where nobody else can see or download them. Who made a model is shown in the locker. The AI players use a few of them.
- **Animations** change how everybody moves, the bots too. All of them in one file: call it `my-animations.dfmoves` and put it into `custom/animations`, that is all (the Maker makes this file, under **Animations**, out of `.glb`, `.fbx`, `.bvh` and Unity `.anim` files or a whole `.unitypackage`). The game looks at every movement in it, uses what is there and fits, and keeps its own for the rest. Or one by one: put a `.glb` into the same folder and write its name into `custom/animations.json`, for example `{ "on": true, "file": "my-run.glb", "for": "jog_n" }`. The game only loads the part of the file with the moves in it, so a big file does not slow anybody down.
- **Trees and things**: in the Maker, under **Trees & things**, choose a .zip or a folder with 3D models (`.glb`, `.fbx`, `.obj` or raw model files). The Maker finds out by names and shapes what is a tree, a bush, a rock, a sofa or a car, turns and sizes each one like the thing it replaces, makes it light, and gives it colours if it has none. **Use them in my game** keeps them in your own browser, **Save the file for GitHub** gives `my-assets.dfassets` for `custom/assets`. Only the look changes: places, walls and loot stay the same for everybody. Raw files out of another game stay in your own browser.
- **Maps** are put together in the Maker, under **Map**: choose a ground, click buildings onto it, or choose a whole folder with your own files (they do not even need an ending, the Maker looks inside), try it, and press **Download for GitHub** for one finished file, `my-map.dfmap`. Upload it into `custom/maps` and it is a map of the game, with its own cards on the page with the modes, bots, loot, storm, bus and online play. Your own ground can be a `.glb`, `.obj`, `.fbx` or a text file with heights, your own buildings go into `custom/buildings`. **Pine Cove** is an example. Ground squares (a landscape cut into square files) work for testing: they go onto a board that grows with the land (up to 12 x 12, also straight out of a `.zip`) and are played in your own browser, all of it or a part, there is no download for them.
- **Loading screens** are pictures.
- **The shop** is yours too: `custom/shop.json`, or the tab **Shop** of the Maker, says what each thing costs, what is on sale every night, which level of the battle pass gives it, which cup gives it away and what everybody gets for free. [How it works](custom/README.md#the-shop-the-battle-pass-and-the-cups-shopjson)

A mistake never breaks the game: what cannot be used is left out, and the Maker says in plain words what is wrong. [custom/README.md](custom/README.md) explains every field.

## Movements, and your own ones

The game has 72 movements of its own in `src/moves.js`: standing, walking, running and sprinting in every direction, with and without a weapon, crouching, jumping, pulling yourself up, swimming, gliding, diving, throwing, picking up, opening chests, building and editing, taking out the pickaxe and swinging it from the right and from the left in turn, getting hit, knocked down, crawling in every direction, carried on the shoulders of a teammate, revived and back up. Everybody has them, the bots as well.

Add `test.html` to the end of your page's address to try other movements or characters, without changing the game for anybody else. It also takes a whole folder at once. Movements that came in that way stay with you: *Give the movements to every player* leaves them out, and a page never loads them from its `custom` folder.

1. Drop in your animation files (`.glb`, `.fbx`, `.bvh` or `.anim`), all at once, or a whole Unity package (`.unitypackage`), out of which the page takes the best movement for everything that is still missing. What each one is for is read from its name: `jog_ne`, `sprinting_shotgun`, `jump_to_fall`, `crouch_e`, `blueprint_place`, `diving`. One with another name gets a list to choose from. If a blueprint file holds another movement than its name says, it goes where that belongs and the page tells you.
2. Every movement without a file is the one of the game, in the same style. The left side is made from the right one if only one of them is there.
3. **Running ahead uses the sprint movement**. Untick it to jog instead. Aiming, crouching and running sideways are not touched by it.
4. If a file contains a character, you can play as it. You can put in several (up to 12), name them and choose one, on the page or with the button at the bottom of the lobby. If the file has only masks and no colours for some parts, you choose the colours of the top, sleeves, pants, leather, skin and shiny parts, or drop in the real pictures as well (their names usually end with `_D`). A character keeps the shoulders, arms, neck and hips of its file: the game's skeleton takes on its build, and small helpers between the bones keep elbows, wrists and knees from collapsing.
5. Press **Play the test version**, or add `?test` to the address of the game. **O** switches between the old and the new movements while you play.
6. Tick **Use my files in the normal game too** and the normal game shows them as well, online too. Only you see them: for everybody else you wear your normal skin. The bar at the bottom left of the lobby changes the character or leads back to the files.

Falling is the end of the jump: one knee stays up until the ground is there. Whoever does not aim moves exactly as in the movement: its arms carry what is in the hands, also while standing, crouching, jumping and running to a side. A long gun hangs low in front of the belly and points to the left and down, and comes up as soon as you aim; the pickaxe is carried across the body with its head up at the right (`stand_ar`, `stand_pick`, `arms_pistol` and `sprint_pick` are the files for it; without them the arms of running with a rifle and of the last swing are used), and the blueprint is held in front of the face, wherever you look. With a file for `sprint_plan` the arms swing while you run on with the blueprint without placing anything.

The pickaxe is always in both hands. Files for the swings (`pickaxe_swing`, `pickaxe_swing_2` for the way back, `pickaxe_swing_crouch`, `pickaxe_swing_idle` for the end, `pickaxe_equip`) lead the right hand, and the left one stays on the handle. The game moves the moment of the strike to where the hit counts.

To give your movements to **every** player, open *Give the movements to every player* on that page, or see [custom/README.md](custom/README.md).

Only the rotations of the bones are used, so no bone can stretch or bulge. The files stay in this browser and are never uploaded, and the test version itself is always offline. **Save as one small file** makes one file out of all of them for another computer.

## Item shop

Every night four skins, three pickaxes, three back blings, two gliders, four emotes, two wraps, a loading screen and a music track are on sale. The four big cards on the left are the **featured** skins, the small ones on the right the **daily** items, one of every kind first, and the rest is further down. **New!** is on everything that was not on sale for a week, and behind "Next at 8 pm" is what comes tomorrow. Everything in the folder `custom` is sold by itself: common 200 coins, uncommon 300, rare 500, epic 800, legendary 1,200, loading screens 100 to 500. Coins are only earned by playing. A new selection arrives **at 8 pm** on each player's own clock. The order is fixed, so everybody has the same shop, and everything has its turn before anything comes back. The numbers, the prices and what is there every night are in [`custom/shop.json`](custom/shop.json); a mistake there never breaks the game. `SHOP_HOUR` in `src/shop.js` changes the hour.

### The start island

A battle royale begins on the **start island**, a small island far out in the sea. Everybody runs around there for half a minute: pick up the guns on the ground, shoot, build, dance, find your friends. Nobody can get hurt, and nothing counts. The bus is parked in the middle. When it takes off, everybody is in it, with empty pockets. The small clock next to the map shows when that is. Blitz and the modes without a bus have no start island. `START` in `src/config.js` says how long it takes and how many players are there; on a game server it is `ISLE_SECONDS`, and `0` goes straight into the bus.

### The DriftFall token and other things in chests

Now and then a chest has more in it than loot. It glows in gold, a golden tile flies out of it and shows what it is. There is nothing to pick up, it is yours at once, and **the whole team gets something too**, also teammates who are out of the match already, and also when an AI teammate opens the chest.

- **The DriftFall token**, in 1 of 2,000 chests: **everything in the item shop is free for 14 days**, and what you take stays yours for good. Nobody can lose it again, and a token of another match makes the time longer.
- **Something to wear**, in about 1 of 33 chests, for free and for good: a **back bling**, a **pickaxe**, a **music track** or a **loading screen** (1 of 150 chests each) or a **wrap** for the guns (1 of 250). It is always something you do not have yet, so teammates can get different things of the same kind. Who has everything gets 200 coins.
- A team finds one thing in a match at most, in all battle royale modes. Ammo boxes and the chests of AI teams have none.
- The owner of the page changes all of it in [`custom/token.json`](custom/token.json): `"oneIn"` for the token, `"days"` for how long the shop is free, `"finds"` for everything else, and `"on": false` switches the token off. The shop always says what the chances are.
- Whoever runs the match decides at the moment the chest opens, so nobody can look it up before. With a game server the server also keeps the time and the things; without one every page books them itself, once for every match.
- Admins find **Find a DriftFall token** and **Find something in a chest** in the admin window of a match against bots, to see what it looks like.

### Wraps and music tracks

**Wraps** are patterns for all your guns, 13 so far. Choose one in the locker; everybody in the match sees it. **Music tracks** play in the lobby. There are 8, and the lobby stays quiet until you have one and choose it in the locker. Both come from chests and from the item shop, where there is a track and two wraps every night. Your own ones go into [`custom/wraps.json`](custom/wraps.json) and [`custom/music.json`](custom/music.json).

## Modes

| Mode | Players | Online |
|---|---|---|
| Solo | 100, everyone for themselves | yes |
| Duos | 50 teams of two | yes |
| Trios | 33 teams of three | yes |
| Squads | 25 teams of four | yes |
| Crosswater Solo, Duos, Trios, Squads | 100 players on the new island with four rivers, farms, a swamp and snowy mountains | yes |
| Homestead | 15 squads of four on an island of its own with farms and green hills | yes |
| Reload | 6 squads of four on a small map of its own, back after 15 seconds | yes |
| Blitz | 5 squads of four, one minute | yes |
| Solo Cup, Duos Cup, Reload Cup | tournaments over three matches, see above | yes |
| Red vs Blue | four against four between two bases over the sea, with halls, decks, covered ways along both sides, launch pads and wooden ledges. First side to 30 eliminations, everybody comes back after three seconds | yes |
| 1v1 | one against one, with a party of three or four two against two, first to five points. A steel deck over the sea with two white ramps that meet in the middle; a fence holds both sides until the round begins | yes |
| Box Fight | the same rules in a golden room full of wooden boxes. They are ordinary builds: everybody can edit and break them, and they are all back in the next round | yes |
| Practice Range, Creative | training and free building | with your party |

**A hundred players** are in every Battle Royale match on the big island: you, your friends, whoever joins, and AI players for the rest. So that it stays smooth on a small Chromebook, AI players far away take fewer and longer steps, bodies in the distance move less often and are drawn in one go, and there is a plan how many are left at which moment (about 80 a minute after landing, 60 a minute later, a dozen when the fourth circle closes): among themselves AI players fight softer or harder until it fits. That never touches people: against you nothing changes. The numbers are in `pace` and `nap` in `src/game.js`.

**AI players build** in every battle royale, each piece paid with materials they have knocked down themselves. Shot at, they put up a wall, often with a ramp behind it to shoot over the top. When somebody stands higher they build stairs up to them. To heal they close themselves in a box and leave it through a door they edit into the wall, and late in a match some sit in a small fort until the circle moves on. The difficulty decides how often and how fast they do it; they do not aim better because of it. The numbers are `wall`, `lag` and `rise` in `SKILL` (`src/ai.js`).

A party that is too big for one team is split up inside the same match: two friends in Solo play against each other, four friends in Duos make two teams.

In Duos, Trios and Squads a hit that would eliminate you knocks you down first. Teammates revive you by holding E, or carry your card to a reboot van. They can also lift you onto their shoulders by holding R and take you to safety: whoever carries walks slower and cannot shoot, build or sprint, and you go on losing health until somebody revives you. R or E puts you down again. Whoever is knocked, swims or is thrown into the air drops the one they carry. Bots come in Easy, Medium, Hard and Expert. They finish what they started, chop their way through a fence when the way around is long, and leave people alone who are out of reach. Only Expert is meant to hurt.

**Crosswater** is the new island, as wide as the big one. Three rivers run into a round lake in the middle and a fourth one leaves it to the south; nine road bridges cross them. Nineteen places: the beach town Shellsand Beach with its long pier, the gardens and the football field of Kickoff Green, the bright houses and the lighthouse on Gullcry Cliffs, the cooling towers of Kettle Works, Amber Acres with barns and pumpkins under golden trees, the containers and cranes of Anchor Yard, a watch post with a vault below on Burrow Hill, the shops of Market Mile, the brick town at Lantern Lake, Snowcap Station high up in the snow, Twinbell Village on both sides of the river mouth, the vats of Fizzy Fen in the swamp, the camp in Murmur Woods, the hedges of Hedgewick, Copper Corner, Heart Isle in the lake, and three places in the sea: the platform Rig Nine, the fort on Fang Rock and the yacht The Sea Duchess. Stairs lead out of the water onto the platform and the yacht. AI players leave the places in the sea to people.

**Homestead** is a second whole island, about half as wide as the big one: 60 players in squads, green rolling hills, red barns, ploughed fields and a river with bridges. Eleven places: Corkscrew Hill with a road that winds up to an old house, Rusty Rake Farm, the market town Cobble Cross, the grey houses of Fencerow, the Stonestep Terraces with stairs on all four sides, the works yard on Dusty Flats, the radio mast on Baldtop Lookout, Nettle Bay, Fernwood, Halfway Diner and Gullcliff Light. It has its own bus line and its own storm with six circles, and it always looks the same, whatever season is on.

**Reload** is the quick one. It has its own small map with nine places close together, always in the plain look, whatever season is on. The bus leaves after four seconds, the storm is over in less than five minutes, everybody starts with wood and there is better loot on the floor.

- Whoever is eliminated comes back after **15 seconds** on a parachute next to the squad, with a weapon, two small shields, 50 shield and wood. There is no knock, no card and no van.
- That works as long as **somebody of the squad is still standing**. When all four are down at the same time the squad is out.
- With the fourth storm circle the respawns end. From then on whoever is out stays out, and the last squad wins. The small heart next to the player count says On or Off.
- An elimination gives 50 health back, or shield when the health is full.

The numbers are in `src/config.js` (`reload`) and `src/storm.js`, the map is in `src/reload.js`.

**Blitz** is a whole match in one minute, on one place of the small map. Nobody looks for weapons and there is no bus: all squads come down on parachutes, each on its own side of the ring and every player with an own place to land, about 50 metres from the next squad, each player with a rifle or SMG, a shotgun, small shields, a shockwave, wood and 50 shield. The clock at the top counts down until the ring is closed. One life; an elimination gives 50 health back. It pays 40 % of the coins and XP of a long match. The Blitz Cup plays it alone, three times in a row.

## Slow computers and Chromebooks

The quality setting stands on **Auto**. On start the game looks at the processor, the memory and the graphics chip. Chromebooks and other small laptops (for example a Dell Chromebook or an Acer Chromebook Spin 511) begin with the light picture: fewer things to draw, no smoothing of edges, a compass and a map that are redrawn less often. After that the game keeps measuring: when the picture gets slow it lowers the resolution, and raises it again when there is room. **Low** under Settings forces the light picture on any computer. A quality that somebody has chosen before is kept, so a slow computer that stands on High should be set back to Auto.

## The menu

The tabs are at the top: Play, Battle pass, Reward road (only while a season is on), Quests, Compete, Locker, Item shop, Career. The three lines in the corner open the menu with Settings, Key bindings, Game modes, Profile and Account. Settings has six pages (Graphics, Controls, Keyboard, Audio, Network, Account); a yellow dot marks what you changed, the panel on the right explains the selected line, and **Share** turns all settings into a code for another computer. Coins are earned by playing. Nothing in the game costs real money.

The **lobby** is a blue room with a round stand for everybody in the party. On the left are your level, the next ten steps of the battle pass and three challenges, on the right the mode with **Change** and **Play**. The switch between Normal and Arena is on the page behind Change, next to Battle Royale. That page shows all modes as cards, and the one you point at as a large picture on top (`src/discover.js`); its tabs lead to the games made by players. In modes with teams the switch **Fill** decides who comes into yours: with **Don't fill** it is only your party. The other teams are filled either way.

At the bottom, right below the logos, stands **how many players are online**: the real people who have the game open at this moment, in the menu or in a match, without AI players. The browsers count it themselves: each one stays connected to one well-known meeting place, and the browser that keeps it counts the others. No names are sent for it. While the number is not known it says so, and with Go online switched off there is none.

The **Locker** shows your character in the middle and everything that is on as tiles on the left: skin, back bling, pickaxe and glider, the eight places of the emote wheel, the loading screen and the **banner**. A click on a tile opens the page where you choose: pick something, look at it on the character, and press **Save and exit**. An emote goes into the place you clicked, and if it was on the wheel already, the two trade places. Under **Presets** you can **Save** what you have on (up to twelve sets), **Load** it again later, or press **Shuffle** for a surprise out of your own things. The sets belong to your profile, so they come along with an account.

The **Battle pass** and the reward road of a season show the chosen reward on your character and all rewards in a row along the bottom. The arrows, the arrow keys or the mouse wheel move the row, **View reward** shows one thing alone, and the yellow button claims the next one. Emotes are shown as white figures in the pose of the emote everywhere.

A **banner** is a sign on a colour. There are 28 signs and 14 colours, all of them free and drawn by the game itself (`src/banners.js`). It stands next to your name in the lobby, in the party list, in the list of your squad and when somebody watches you. Other players see it too. The page **Career** shows your banner, level and season on the left and your wins, top places, eliminations and matches on the right, for all matches together or for Solo, Duo, Trio, Squad and LTM (everything that is not a normal battle royale). Matches from before version 4.70 are only in **All**, because they were not counted per mode.

When you are **out of a match**, the screen shows your place, what the match did for your challenges, and the coins and XP it brought. The match goes on behind it. The buttons on the right: Ready up (the next match), Report player, Spectate, Item shop & locker, and Return to lobby. Nobody reads reports: on your own device the reported name is replaced by “Player”, and in your party you do not hear them or read their chat.

Behind the lobby is a meadow with cliffs and a pink sky, behind the other pages a blue picture. The round bases of you and your friends stand in it, and the one under the mouse lights up. Both are PNG files, and every page can have your own instead: [custom/README.md](custom/README.md#backgrounds-of-the-menu-backgroundsjson).

The lobby has no music. The buttons have their own sounds instead: Play, tabs, cards, arrows, switches, putting something on, buying and closing (`ui_*` in `tools/build_sounds.py`). The picture behind the loading bar is a **loading screen**. The game brings none of its own: all of them come out of `custom/loading-screens.json`, and the locker has a page to choose one. **Trailer** at the bottom left plays the trailer of the game (`assets/trailer.mp4`).

## Two ways to play online

| | GitHub Pages or any static host | Your own server |
|---|---|---|
| Needs | nothing | a machine that runs Node or Docker |
| Who runs the match | the browser of one player | the server |
| People in a match | up to 12, bots fill the rest | up to 32 |
| If the host leaves | the match ends for everybody | nothing happens |
| Cheating | the hosting player could change their own copy of the game | clients cannot decide anything |
| Coins and levels | in the player's account, or in the browser without one | stored on the server |

What to know about the first way:

- The browsers find each other through [PeerJS](https://peerjs.com), a free public service this project does not control. After that they talk directly (WebRTC). If that service is down, the game says so and stays playable offline. To use your own broker, add `<meta name="driftfall-broker" content="wss://your.host/peerjs">` to `index.html`.
- As in a video call, the computers in a match can see each other's internet address.
- Some school, company and mobile networks block direct connections. Those players cannot join and see a message.
- The leaderboard of the tournaments and the number of players online use the same direct connections, see [above](#the-leaderboard). One browser keeps both for up to 50 others at a time; whoever comes on top of that looks in about once a minute and is counted as well.
- **AI players only fill up.** Play always looks for real people first. When somebody else has the game open the search takes about 20 seconds, so that more of them can come, and when nobody does, 6. The places that are left go to AI players. How good those are is the same for everybody and nothing to choose (`BOT_LEVEL` in `src/config.js`); in Arena they grow with the division.
- The hosting player should have a reasonably fast computer and keep the tab open and in front.

## Put the server on the internet

Any machine or service that runs Node or a Docker container and allows WebSockets will do. The server hands out the whole game, so its address is all your players need.

**With a hosting service that reads GitHub**, for example [Render](https://render.com/docs/web-services):

1. Create an account there, connect GitHub, and make a new **Web Service** from this repository.
2. Language **Node**, build command `echo ok` (there is nothing to install), start command `npm start`, health check path `/health`.
3. Add the variable `MAX_MATCHES` with the value `2` if the machine has 512 MB of memory. One match takes about 270 MB together with the server, two about 430 MB, three more than 512 MB.
4. To keep coins, levels and skins, add a disk, for example at `/var/data`, and the variable `DATA_DIR` with the value `/var/data`. Without one they are gone after every restart. Free plans usually have no disk and fall asleep when nobody plays.
5. Open the address you get. The button at the bottom left of the menu says **Online: server**.

**With Docker:**

```bash
docker build -t driftfall .
```

```bash
docker run -p 8080:8080 -v driftfall-data:/data driftfall
```

| Variable | Default | Meaning |
|---|---|---|
| `PORT`, `HOST` | `8080`, `0.0.0.0` | Where the server listens |
| `DATA_DIR` | `server/data` | Accounts, coins, progress and the leaderboard (`accounts.json`). Keep and back up this folder |
| `QUEUE_SECONDS` | `15` | How long matchmaking waits for more people |
| `ISLE_SECONDS` | `30` | How long everybody is on the start island before the bus takes off, `0` = not at all |
| `MAX_MATCHES` | `8` | Matches at the same time, one thread each |

- Use HTTPS in front of it (a reverse proxy or your host's own). The page then switches to `wss://` by itself. The proxy must pass WebSocket upgrades for `/ws`.
- Run one instance. Parties, queues and accounts live in that process and in `DATA_DIR`, not in a shared database.
- The server notices a change of `seasons.json` by itself; matches that start afterwards use it. In Docker, build the image again or mount the file: `-v ./seasons.json:/app/seasons.json`.
- `GET /health` answers with the number of players and matches.
- A page hosted somewhere else can join your server: enter its address in Settings, Network, Game server.

## How the matches work

The host (a server thread, or a worker in one player's browser) runs the same code either way. The server runs the same game code as the browser, 30 times a second, and is the only one that decides anything that matters. Browsers send key states and camera direction, never results. Damage, eliminations, building, edits, loot, revives, coins and XP come from the server; purchases and rewards are checked there and every coin movement is in the account's ledger once. Your own movement and building are predicted so they feel immediate and are corrected if the server disagrees. Shots are judged by what the shooter saw, up to 0.32 seconds back. After a lost connection the page reconnects into the same match for up to a minute.

Your own server keeps its own progress for each browser, separate from the accounts of the page. That is anonymous: the browser keeps a random token and the server stores only its hash. There is no password and no way to recover an account whose browser data was cleared.

## Code

| Path | Role |
|---|---|
| `src/main.js` | Boot, renderer, quality, frame loop, moving between menu and match |
| `src/daylight.js` | The light of a battle royale: day, evening, night and morning, and the violet sky at the storm |
| `src/game.js` | One match: actors, damage, rules, results. Runs as `local`, `server` or `client` |
| `src/player.js`, `animation.js`, `camera.js`, `control.js` | Movement, animation layers, camera, input |
| `src/weapons.js`, `inventory.js`, `loot.js`, `acts.js` | Guns, items, chests, checked player actions |
| `src/building.js`, `builder.js`, `traps.js` | Pieces, support, preview, editing; traps |
| `src/input.js`, `trackpad.js` | Keys, layouts, mouse and trackpad |
| `src/mapscreen.js`, `mapview.js`, `mapimage.js` | The big map with its two tabs; compass, small map and what is drawn on both; the picture of an island from above |
| `src/pings.js`, `comms.js` | Markers; chat and voice on the screen |
| `src/teamplay.js`, `storm.js`, `bus.js` | Knock, carry, revive, reboot; storm; bus |
| `src/ai.js`, `aibuild.js`, `nav.js` | Bots, what they build, and path finding |
| `src/progress.js`, `config.js` | XP, coins, quests, rewards; all numbers and content |
| `src/accounts.js`, `account.js`, `save.js` | Accounts and saving, the account window, what is kept in the browser |
| `src/admin.js` | Who is an admin, everything unlocked, powers against bots |
| `src/net/cloud.js`, `login.json`, `firestore.rules` | Online accounts: logging in and storing, which project, who may read what |
| `src/world.js`, `terrain.js`, `island.js`, `crosswater.js`, `homestead.js`, `reload.js`, `kit.js`, `props.js`, `batch.js` | The big island, Crosswater, Homestead, the small map of Reload, the building tools for all of them, and rendering |
| `seasons.json`, `src/seasons.js`, `decor.js` | Which season is on; looks, challenges and rewards; decorations and weather |
| `src/shop.js`, `stock.js`, `shopmaker.js` | The nightly item shop; what is sold, in the pass, in a cup or free (`custom/shop.json`); the tab of the Maker for it |
| `src/token.js`, `tokenshow.js` | The DriftFall token and the other things in chests: how rare they are (`custom/token.json`), and the animation when a chest has one |
| `src/startisle.js` | The start island: its ground, what stands on it, and where everybody begins |
| `src/wraps.js` | The patterns of the wraps, drawn by code, and how they lie on a gun |
| `src/songs.js` | The covers of the music tracks and which song belongs to them |
| `custom/`, `src/custom.js`, `retarget.js`, `skinfile.js`, `bones.js`, `files3d.js`, `models/made.js` | Skins, emotes, animations, maps and loading screens of whoever owns the page: the files, the reader, fitting a foreign animation or a whole foreign character to our skeleton, making bones for a model that has none, reading and writing 3D files, characters out of parts |
| `maker.html`, `src/maker.js`, `mapmaker.js`, `squares.js`, `mapwrite.js`, `keep.js` | The page that puts them together with the mouse |
| `src/ownmap.js`, `mapfile.js`, `ownview.js`, `trimesh.js` | Maps of whoever owns the page: reading `.glb`, `.obj` and text files, the plan and the finished `.dfmap` file, where loot, vans, bus and storm go, drawing it, and walking and shooting on any 3D model |
| `src/gear.js`, `gearfile.js`, `gearmaker.js` | Pickaxes and gliders of whoever owns the page: the finished `.dfgear` file and what the hands hold, reading any 3D file and finding out what it is and which way round, the tab of the Maker |
| `src/things.js`, `thingfile.js`, `thinglist.js`, `thingmaker.js` | Trees, rocks, furniture and everything else out of somebody's own 3D files: the finished `.dfassets` file and putting the models in the place of the game's own, reading, making light, turning, sizing and colouring them, the names they are known by, the tab of the Maker |
| `src/custompieces.js`, `piecefit.js`, `piecepack.js`, `piecemaker.js` | Own 3D building pieces: reading a file, putting every object onto the shapes of `shapes.js`, writing a small file, the tab of the Maker. `tests/pieces.test.mjs` compares what one sees with what is solid |
| `src/sift.js` | Looks at every movement of a `.dfmoves` file on its own: is it there, is it whole, is it what its name says |
| `test.html`, `src/test.js`, `testset.js`, `tracks.js`, `moves.js` | The movements of the game (`moves.js`), the page to try your own files instead of them, reading a whole folder of movement files (`tracks.js`), keeping them in the browser |
| `src/loading.js`, `pads.js` | Loading screens; launch pads |
| `src/ranks.js`, `badges.js`, `arenahud.js`, `rankshow.js` | Arena: leagues, divisions and points; their badges and the one for tournament points; the points during a match; the scene after it |
| `src/cups.js`, `cupview.js` | Tournaments: points, table, prizes; the page Compete, the table and the badge in a match |
| `src/models/` | The plain figure and the parts for skins, trees, props and the newer weapons, generated in code |
| `src/lobby.js`, `pages.js`, `stage.js`, `backdrop.js`, `settings.js` | Menu: actions, page layouts, the light and the rooms of the seasons, the pictures behind the pages (`assets/ui/back-*.png`, drawn by `tools/paint_backgrounds.cjs`, or your own from `custom/backgrounds.json`), settings |
| `src/ui.js`, `bag.js`, `sheets.js`, `mapview.js` | HUD, inventory, pause, map |
| `src/endscreen.js`, `winbanner.js`, `reported.js` | The screen after a match; the ribbon with the #1; names you reported |
| `src/net/client.js`, `link.js`, `wire.js` | Online client: prediction, smoothing, connection, message format |
| `src/net/hub.js`, `runner.js`, `thread.js` | Parties, matchmaking and matches, shared by the server and hosting browsers |
| `src/net/rooms.js`, `host.js`, `mesh.js` | Online play without a server |
| `src/net/voice.js`, `mic.js` | The microphone and the voices of friends |
| `src/net/scores.js`, `board.js` | The leaderboard of the tournaments: the list, and how browsers keep it together |
| `server/` | Web server, accounts, match threads |
| `tools/` | Blender and Python scripts that made the files in `assets/`. `synth.py`, `build_sounds.py` and `build_music.py` make every gun, building sound, dance loop and song, `build_pickaxe.py` the pickaxe, `build_anims.py` all movements (the recorded dances come in through `mocap.py`), `pictures.cjs` the cards of the modes, `trailer.cjs` the trailer. Neither reads the folder `custom/`, so no skin of yours is in them: `shots.cjs` says what happens in every shot, `film.js` is the camera inside the game, `cut.cjs` adds titles, music and sounds |

## Tests

```bash
npm test
```

| Part | What it does |
|---|---|
| `npm run test:physics` | Collisions, the season file, the shop, the ranks and the tournaments, in Node |
| `npm run test:play` | Plays the real game in headless Chromium: menu, movement, guns, legendary weapons, building and where pieces go, every edit shape, Arena matches, a whole cup and the rules of the others, Blitz, launch pads, shockwaves and climbing, the custom folder, who wears which skin, skins from 3D files of ten different programs, the test version with its movements, loot, team play, air, every season, bots |
| `npm run test:accounts` | Online accounts with two devices and two tabs: lost answers, no connection, new passwords, an unfinished setup. A small stand-in plays Firebase; the first lines of the file say how to use Google's own emulator instead |
| `npm run test:online` | Server and clients with simulated delay, the real server over sockets, two real browsers on the server, then two and three browsers without one, also the leaderboard when its keeper leaves (`tests/broker.mjs` stands in for the public service) |

The browser tests need Playwright with Chromium. `node tests/play.cjs guns build` or `node tests/online-rules.mjs team` runs single groups.

The game is made by VEXO and gn-math. Sources and licences are in `CREDITS.md`.
