# Your own skins, emotes, pickaxes, gliders, animations, maps and loading screens

Everything in this folder belongs to you. Change a file here on GitHub, press the green button, and a minute or two later it is in the game for every player. You never have to touch the code.

| You want | Change this file | Put files here |
| --- | --- | --- |
| a skin | [`skins.json`](skins.json) | 3D models in [`skins/`](skins), or nothing: a skin can also be only text |
| an emote | [`emotes.json`](emotes.json) | animations in [`emotes/`](emotes), songs in [`sounds/`](sounds) |
| a pickaxe or a glider | nothing, if you upload `my-gear.dfgear` from the Maker. Otherwise [`gear.json`](gear.json) | the finished file or 3D models in [`gear/`](gear) |
| other movements: running, jumping, swinging ... | [`animations.json`](animations.json) | animations in [`animations/`](animations) |
| other trees, rocks, furniture, cars and so on | nothing, upload `my-assets.dfassets` from the Maker | the finished file in [`assets/`](assets) |
| a map | nothing, if you upload `my-map.dfmap` from the Maker. Otherwise [`maps.json`](maps.json) | the finished map or a ground in [`maps/`](maps), buildings in [`buildings/`](buildings) |
| game modes for everybody | nothing, if you upload `my-games.dfgames` from the game | the file in [`games/`](games) |
| a loading screen | [`loading-screens.json`](loading-screens.json) | pictures in [`images/`](images) |
| other backgrounds for the menu | [`backgrounds.json`](backgrounds.json) | pictures in [`images/`](images) |
| to choose what is in the shop, the battle pass or a cup, and for how much | [`shop.json`](shop.json) | nothing |
| to change how rare the DriftFall token and the other things in chests are | [`token.json`](token.json) | nothing |
| a wrap for the guns | [`wraps.json`](wraps.json) | a picture in `images` |
| a music track for the lobby | [`music.json`](music.json) | an `.mp3` in `sounds` |

## The easy way: the Maker

Open `maker.html` on your page: the address of the game with `maker.html` at the end. (Admins also find it in the **Locker** under **Make your own**.) You see your character live, choose everything with the mouse, and the page writes the text for you. Then:

1. Only for your own 3D models and animations: press **Save the small file**, then **Open custom/skins** (or custom/emotes) and drop that file there. Press **Commit changes**.
2. Press **Copy the text**, then **Open custom/skins.json**. GitHub opens with the file ready to change. You have to be logged in as the owner of the repository.
3. Click into the text, press **Ctrl + A**, then **Ctrl + V**.
4. Press the green button **Commit changes**.
5. Wait a minute or two and reload the game.

Your things are in the item shop by themselves, can be won in the cups, and some skins are in the battle pass. The tab **Shop** changes that. The first skin of your list belongs to everybody. **Your skins are the only skins of the game:** the AI players and the AI friends wear them too. Without any, everybody is the same plain figure. The tab **In the game now** in the Maker shows what the game reads from this folder, and says in plain words what is wrong if something is missing.

## The other way: change the files yourself

Every file has examples in it that are switched off. Open one, press the pencil, change `"on": false` to `"on": true`, change what you like, commit. To add another one, copy everything from `{` to `}`, put a comma between the two, and give it another `"id"`.

If you make a typing mistake nothing breaks: the game leaves that file out and tells you the line (in the Maker, and in the console of the browser).

### Skins: `skins.json`

There are two ways to make a skin: your own 3D model (`file`), or one built from parts.

**Your own 3D model**, the same way as an emote: put the file into `custom/skins` and write its name.

```json
{ "on": true, "id": "robo", "name": "Robo", "rarity": "epic", "file": "robo-skin.glb", "body": "m" }
```

| Field | What you can write |
| --- | --- |
| `file` | the model in `custom/skins`: `.glb`, `.vrm` or `.fbx` with one person in it who has bones. It does not matter which program it comes from or how big it is: the game puts it on its own skeleton, so it runs, shoots, glides and dances like every other skin |
| `body` | `m` (broad shoulders) or `f` (slim): which of the two skeletons fits better. The Maker finds out by itself |
| `bright` | `1` is normal, `1.5` brighter, `0.7` darker |

- **Use the small file from the Maker.** A character is often 20 MB or more, and GitHub's upload page only takes 25. The Maker turns it into less than 1 MB: at most 14,000 triangles and smaller pictures, so that it runs on a Chromebook.
- **A big file works too.** The game then only loads the part of it that it needs, makes it small while it loads, and keeps the small copy in the player's browser until the file changes. Only the first look at such a skin takes longer. The list may have up to 200 skins, and the locker only loads the ones that are on the screen.
- **No bones?** If it is a person who stands upright with the arms away from the body, the game makes simple bones from the shape. Better ones, with fingers: upload the model at [mixamo.com](https://www.mixamo.com) (Upload Character), it puts them in for free. Then download it as FBX, "With Skin". Mixamo also has ready characters.
- **Wrong colours?** Then the file came with the wrong pictures. The Maker shows a list where you can swap them.
- Every skin is as tall as the others and is hit in the same places, so no skin has an advantage.

**The fields for all skins and for skins from parts:**

| Field | What you can write |
| --- | --- |
| `id` | a short name without spaces, different for every skin. Keep it when you change the skin later, because it is what players have picked |
| `name`, `text` | what the locker shows |
| `rarity` | `common`, `uncommon`, `rare`, `epic`, `legendary` |
| `body` | `m` (broad) or `f` (slim) |
| `hair` | `short` `none` `spiky` `fade` `swept` `afro` `mohawk` `pony` `highpony` `bob` `long` `bun` `buns` `braids` |
| `hat` | `none` `cap` `capback` `beanie` `hood` `headband` `goggles` `visor` `phones` `helmet` `brim` `crown` `santa` `antlers` `mask` `horns` `halo` |
| `face` | `smile` `grin` `flat` `none` `mask` |
| `top` | `shirt` `hoodie` `jacket` `vest` `armor` `robe` |
| `pattern` | `plain` `stripes` `split` `sides` `check` `band` |
| `sleeves` | `long` `short` `none` |
| `pants` | `long` `baggy` `cargo` `shorts` `skirt` |
| `shoes` | `sneakers` `boots` `highboots` `chunky` |
| `logo` | `none` `star` `bolt` `heart` `skull` `diamond` `smile` `cross` `crown`, or a number with one or two digits such as `"7"` |
| `extras` | a list, such as `["cape", "chain"]`: `cape` `scarf` `belt` `pouches` `straps` `kneepads` `shoulderpads` `bracers` `collar` `chain` `backpack` `tail` `spikes` `glow` `beard` |

Colours: `skin` (`pale` `light` `tan` `brown` `dark` or a colour), `hairColor`, `hatColor`, `hatColor2`, `eyes`, `topColor`, `topColor2`, `sleeveColor`, `pantsColor`, `pantsColor2`, `shoesColor`, `soleColor`, `gloves`, `logoColor`, `extrasColor`, `extrasColor2`.
A colour is written like `"#ff8800"`. Put `metal:`, `glow:`, `glass:` or `leather:` in front to change the surface: `"glow:#38c6ff"`.

### Emotes: `emotes.json`

| Field | What you can write |
| --- | --- |
| `id`, `name`, `rarity` | as above |
| `icon` | one emoji for the emote wheel |
| `kind` | `dance` `funny` `celebrate` `victory` `idle` `social` |
| `file` | your animation in `custom/emotes`: `.fbx`, `.glb`, `.bvh` or a Unity `.anim` with one person in it. The game puts it on every skin by itself. The small file from the Maker is best: it only has the moves, not the whole character |
| `moves` | instead of a file: one to six emotes of the game in a row, such as `["Old School Twist", "Side Pump"]` |
| `from`, `to` | which part of the file, in seconds. `"to": 0` means to the end |
| `speed` | `1` is normal, `1.5` faster, `0.5` slower |
| `turn` | turns the dancer, in degrees. Try `180` if you see its back |
| `loop` | `true`: repeats until you move. `false`: once |
| `walk` | `true`: you can walk while doing it |
| `sound` | a song in `custom/sounds` such as `"my-song.mp3"`, or the name of an emote of the game, or `"none"` |
| `seconds` | how long it lasts. The Maker fills this in. Only needed for emotes that do not repeat |

Good places for free animations: [Mixamo](https://www.mixamo.com) (choose FBX, "Without Skin") and the [CMU motion capture database](http://mocap.cs.cmu.edu).

### Pickaxes and gliders: `my-gear.dfgear` or `gear.json`

#### The easy way: one finished file

1. Open the Maker, tab **Pickaxes & gliders**, and pick your 3D files: `.glb` or `.fbx`, as many as you like at once. The game finds out what is a pickaxe and what is a glider, makes them small enough for a Chromebook and puts them into the hands.
2. Click one to see it. Give it a name and a rarity. If it points the wrong way, press **Turn around** or one of the other buttons; **Size** and **Higher or lower** do the rest. A glider can be held at a bar across, at a stick pointing ahead (a broom) or at a pole hanging down (an umbrella). If the file has a movement in it, such as beating wings, the glider uses it: choose which one, or none.
3. Press **Save the file for GitHub**. You get `my-gear.dfgear` with all of them in it.
4. Upload it into the folder [`custom/gear`](gear), over the file with the same name, and press **Commit changes**. There is nothing to write into a list.

A minute or two later they are in the item shop and the cups, and the AI players use some of them. To change something, open the tab again: what is on your page is there already. Pick more files, change them, or take some out, then save and upload again.

**Only for yourself:** press **Use them in my game** instead. Then they are in the locker of your own browser and nowhere else. Nobody can download them, and other players see you with the pickaxe and glider the game starts with. That is the right place for models that are not yours to share.

#### The other way: single files and the list

Put a `.glb` or `.fbx` into [`custom/gear`](gear) and write it into [`gear.json`](gear.json):

```json
{ "on": true, "id": "garden-pick", "name": "Garden Pick", "kind": "pickaxe", "rarity": "rare", "file": "garden-pick.glb" }
```

| Field | What you can write |
| --- | --- |
| `id`, `name`, `rarity` | as above |
| `kind` | `pickaxe` or `glider` |
| `file` | the model in `custom/gear` |
| `turn` | turns it, in degrees: `180` if the front is behind. Three numbers, `[180, 15, 0]`, also tip it forward and sideways |
| `size`, `lift` | `1.5` is half as big again. `lift` moves it up or down in the hands, in metres |
| `hold` | for gliders: `bar`, `stick` or `pole`. Left out, the game decides |
| `clip` | for gliders with movements in the file: the name of the one to use, or `false` for none |
| `bright` | `1` is normal, `1.5` brighter, `0.7` darker |
| `by` | who made it, for the locker. Left out, it is read from the file |

The game takes at most 200 of them, simplifies each to 3,000 (pickaxe) or 7,000 triangles (glider), and only loads one when somebody has it in their hands. In a match the AI players use at most four different pickaxes and four gliders of yours, on the lowest graphics setting two.

### Animations: `animations.json`

With this you change how **everybody** moves: every player with every skin, and the bots. What you do not change stays as it is.

#### All of them in one file: `my-animations.dfmoves`

You do not have to write anything into a list for this.

1. Open the Maker (`maker.html`), **Animations**, and pick your `.dfmoves` file, your `.glb`, `.fbx`, `.bvh` and `.anim` files, or a whole Unity package (`.unitypackage`). The game looks at every movement: *yours* is used, *from yours* is made out of yours, *the game* stays as it was. Click one to see it.
2. Press **Save the file**. You get `my-animations.dfmoves`, with only the movements in it. If your file has skins in it as well, the Maker names them, and **Take the skins out** is ticked already. Without the tick you get the file for yourself, for the test page.
3. Put it into the folder [`animations/`](animations): **Add file**, **Upload files**, drop it, **Commit changes**. It takes the place of the empty one that is there. The name has to stay the same.

After a minute or two reload the game. To change it, upload a new one with the same name. To go back, delete the file, or write `{ "on": false, "file": "my-animations.dfmoves" }` into [`animations.json`](animations.json).

- **Not everything is in your file?** That is fine. For every movement that is missing, the game has its own.
- **Something is in the wrong place?** The game sees where the steps go and whether somebody stands, crouches or lies. Running to the left under the name `jog_e` is used for `jog_w`. What is broken is left out, the rest still works. The Maker tells you about all of it.
- Files for single movements (below) go before the one with everything.
- **What is on GitHub already** comes along when you add single files or a package, so the new file does not lose anything.
- **A Unity package** (`.unitypackage`) can hold hundreds of movements. The Maker unpacks it on your computer, nothing is sent anywhere, and takes the best one for everything you do not have yet: the normal one for a person, not the starts, stops, turns and variants for special weapons. For running, walking and crouching all directions come from the same set if there is one, so the body does not change its posture when you turn. You can pick several packages at once (running, swimming, skydiving, weapons): they are looked at together. Things the game has no movement of its own for get one too, if it is in there: reloading a pistol (`reload_pistol`), two pistols (`reload_dual`), a shotgun (`reload_shell`), a sniper rifle (`reload_sniper`) and a launcher (`reload_launcher`), taking out a gun (`equip` for rifles, `equip_pistol`, `equip_dual`, `equip_shotgun`, `equip_launcher`), opening a door (`door`), what the arms do while the hands are empty (`arms_jog`, `arms_walk`, `arms_crouch`), drinking (`drink`, `drink_big`), bandaging (`bandage`) and the med kit (`medkit`). Some things are not in such a package under their own name. Then the game takes what fits: searching for a chest, opening a door for a card, one pose to crouch in, which it lets breathe. Running ahead and to a side is made out of running ahead, with the hips turned, if only one of them is there. To use another one, click a movement in the list and choose it under *out of your package*. Do not upload the package itself, the game only needs the small file you save here. In Unity the movements have to be **Humanoid** and saved as text (*Edit, Project Settings, Editor, Asset Serialization: Force Text*), which is the normal setting.

#### One file for one movement: `animations.json`

1. Put your `.glb` into the folder [`animations/`](animations): **Add file**, **Upload files**, drop it, **Commit changes**. GitHub takes files up to 25 MB there.
2. Open [`animations.json`](animations.json), press the pencil and write the file into the list:

```json
{ "on": true, "file": "my-run.glb", "for": "jog_n" }
```

3. **Commit changes**, wait a minute or two, reload the game.

| Field | What you can write |
| --- | --- |
| `file` | your animation in `custom/animations`: `.glb`, `.fbx`, `.bvh` or a Unity `.anim` with one person in it. It does not matter whose skeleton it is: the game puts the moves on its own |
| `for` | which movement it is, a name from the table below. You can leave it out when the file is called like that: `jog_n.glb`, `sprint.glb`, `jump.glb`. `run.glb` and `walk.glb` are understood too |
| `clip` | only if there are several animations in the file: which one, as a number (`2` is the second) or its name. Without it the longest one is taken |

- **One file with everything in it** works too. If its animations are called like in the table, write only `{ "on": true, "file": "all-my-moves.glb" }`.
- **How big may it be?** A `.glb` can have a whole character in it: the game only loads the part with the moves. It is ready to use after the first visit.
- **Try it first** on `test.html` (the address of the game with `test.html` at the end): drop your files there, see every movement, play with them. *Give the movements to every player* on that page saves them as `my-animations.dfmoves` for this folder (movements that came out of a whole folder without file endings are not in it, those are only for yourself).
- **Left and right:** if there is only one side, such as `jog_e`, the game makes the other one out of it.
- Something is wrong? The Maker says it under **In the game now**.

| For | Movement | For | Movement |
| --- | --- | --- | --- |
| `stand` | Standing | `plan_confirm` | Edit done |
| `jog_n` | Jog N | `step` | Turning |
| `jog_nw` | Jog NW | `chop` | Pickaxe, first swing |
| `jog_w` | Jog W | `chop_2` | Pickaxe, second swing |
| `jog_sw` | Jog SW | `chop_crouch` | Crouched, first swing |
| `jog_s` | Jog S | `chop_crouch_2` | Crouched, second swing |
| `jog_se` | Jog SE | `chop_rest` | Pickaxe back to rest |
| `jog_e` | Jog E | `pick_equip` | Pickaxe out |
| `jog_ne` | Jog NE | `dive` | Skydiving |
| `sprint` | Sprint | `dive_down` | Diving down |
| `sprint_ar` | Sprint, rifle | `glide` | Gliding |
| `sprint_shotgun` | Sprint, shotgun | `downed` | Knocked |
| `sprint_pistol` | Sprint, pistol | `crawl_n` | Crawl N |
| `jump` | Jump and falling | `crawl_w` | Crawl W |
| `land` | Landing | `crawl_s` | Crawl S |
| `crouch` | Crouching | `crawl_e` | Crawl E |
| `crouch_n` | Crouch N | `mantle` | Climbing up |
| `crouch_nw` | Crouch NW | `swim` | Swimming |
| `crouch_w` | Crouch W | `swimidle` | Treading water |
| `crouch_sw` | Crouch SW | `throw` | Throwing |
| `crouch_s` | Crouch S | `pickup` | Picking up |
| `crouch_se` | Crouch SE | `chestopen` | Opening a chest |
| `crouch_e` | Crouch E | `cardpick` | Taking a card |
| `crouch_ne` | Crouch NE | `revive` | Helping a teammate up |
| `walk_n` | Walk N | `reboot` | At the reboot van |
| `walk_nw` | Walk NW | `hit` | Hit |
| `walk_w` | Walk W | `hithead` | Hit on the head |
| `walk_sw` | Walk SW | `knock` | Going down |
| `walk_s` | Walk S | `getup` | Getting up |
| `walk_se` | Walk SE | `death` | Out |
| `walk_e` | Walk E | `carry` | Carrying a teammate |
| `walk_ne` | Walk NE | `carry_up` | Lifting a teammate |
| `plan` | Blueprint in hand | `carry_down` | Putting a teammate down |
| `plan_equip` | Blueprint out | `carried` | Being carried |
| `plan_place` | Placing a piece | `carried_up` | Being lifted |
| `plan_edit` | Editing | `carried_down` | Being put down |

These are only there if you have a file for them, the game gets along without:

| For | Movement | For | Movement |
| --- | --- | --- | --- |
| `glide_left` | Gliding to the left | `drink_big` | Drinking a big bottle |
| `glide_right` | Gliding to the right | `bandage` | Putting on a bandage |
| `dive_left` | Skydiving to the left | `medkit` | Using a med kit |
| `dive_right` | Skydiving to the right | `equip` | Taking out a rifle |
| `fall_aim` | Falling while aiming | `equip_dual` | Taking out two pistols |
| `death_down` | Out after being knocked | `equip_pistol` | Taking out a pistol |
| `reload` | Reloading a rifle | `equip_shotgun` | Taking out a shotgun |
| `reload_dual` | Reloading two pistols | `equip_launcher` | Taking out a launcher |
| `reload_pistol` | Reloading a pistol | `sprint_plan` | Sprint, blueprint |
| `reload_shell` | One shell into a shotgun | `door` | Opening a door |
| `reload_sniper` | Reloading a sniper rifle | `arms_jog` | Running with empty hands: the arms |
| `reload_launcher` | Reloading a launcher | `arms_walk` | Walking with empty hands: the arms |
| `drink` | Drinking | `arms_crouch` | Crouching with empty hands: the arms |
| `stand_ar` | Standing with a rifle | `arms_pistol` | With a pistol: the arms |
| `stand_pick` | Standing with the pickaxe | `sprint_pick` | Sprint, pickaxe |

`n` is ahead, `s` back, `e` right, `w` left.

### Game modes: `my-games.dfgames`

1. Open the game, **Play** → the picture of the mode → **Make your own game**. Build it, choose the rules, press **Test the game**.
2. Under **My islands** press **Download for GitHub** (you see it when you are logged in as an admin). You get one file, `my-games.dfgames`, with all games of your list.
3. Upload it into [`custom/games`](games), over the file with the same name.

A minute or two later they are under **Ready games** for everybody. The file always holds all games of your list, so upload a new one after every change. No admin? **Share** → **Save as a file** saves one game. Rename it to `my-games.dfgames` and upload it, that works too.

### Trees and things: `my-assets.dfassets`

The trees, bushes, flowers, rocks, fences, street lamps, signs, cars, furniture, crates and decorations on every map can look like your own 3D models.

1. Open the Maker, tab **Trees & things**, and choose a **.zip**, a folder or single files: `.glb`, `.gltf`, `.fbx`, `.obj` (with its `.mtl` and pictures next to it) or raw model files without an ending.
2. The Maker looks at the names and the shapes and puts every model where it fits: `PineTree_02` becomes a pine, `Couch` a sofa. It turns and sizes them like the thing they replace and makes three light versions, so that an island full of them stays quick on a Chromebook.
3. Click a thing to choose another model for it, turn it, change its size, lift it, or paint its parts. Models without colours get the colours of the thing they replace.
4. **Use them in my game** keeps them in your own browser. **Save the file for GitHub** makes `my-assets.dfassets`: upload it into `custom/assets`, and everybody sees them.

- **Only the look changes.** Where things stand, what you bump into, how much they take and what they give stays the same for everybody, so players with and without your models can play together.
- **Raw model files out of another game stay in your browser.** They are not in the file for GitHub, and the game does not take them from the page.
- Up to 40 pictures are used. With more than 12 of them each one is a bit smaller.

### Maps: `my-map.dfmap` or `maps.json`

#### The easy way: one finished file

1. Open the Maker, tab **Map**. Choose a ground: a flat island, hills, or your own file.
   **You have a folder with your map?** Press **Choose a folder** (or drop it on the page). The Maker looks into every file, also into ones without an ending, and finds out by itself what is the ground, a building or a picture. **Put one of each on the map** sets all the buildings down at once. What cannot be used stands in a list with the reason.
2. Click a building, then click on the map where it goes. Drag a building to move it, **Q** and **E** turn it, **+** and **-** change its size, **Ctrl + D** copies it, **Delete** takes it away, **Ctrl + Z** takes the last step back. Drag the ground to move the view, turn it with the right mouse button, zoom with the wheel.
3. Press **Try it in the game**. Only you see the map there.
4. Press **Download for GitHub**. You get one file, `my-map.dfmap`, with everything in it: ground, buildings, places, picture. If it is bigger than the 25 MB that GitHub takes, its pictures are made smaller.
5. Upload it into the folder [`custom/maps`](maps), over the file with the same name, and press **Commit changes**. That is all, there is nothing to write into a list.

In a folder the ground is a text file with rows of heights, or a model whose name or folder says ground, terrain, landscape, island, map, world or level. All other models are buildings. Models have to be `.glb`, `.gltf`, `.fbx` or `.obj` inside, whatever the file is called; files out of other games are not taken.

**Ground squares, only for testing.** A landscape that was cut into square files without an ending can be tried out: choose all of them at once with **Choose files**, or the `.zip` they are in. The ones that fit together lie on the board right away, the others next to it. Click a square, then one of the places (4 x 4, or as many as the land needs, up to 12 x 12); click a square on the board and then another place to move it, or the same place again to take it away. A map is up to 800 metres wide, so a big land gets smaller. Under the board you can play on a part of it instead (6 x 6, 4 x 4 or 2 x 2 squares): choose how much, then click the place. **Try it in the game** plays the map in your browser. Such a map has no download for GitHub, and the game does not take one from `custom/maps`.

A minute or two later the map is on the page with the game modes, at the bottom. To change it, open the tab **Map** again: your map has a button there. For a second map choose **I have a map already and want one more** in the Maker, then it also gives you the text for `maps.json`.

#### The other way: single files and the list

Put a ground into [`custom/maps`](maps) and buildings into [`custom/buildings`](buildings), then say in `maps.json` what stands where. `Pine Cove` in that file is made this way, copy it to start with.

| Field | What you can write |
| --- | --- |
| `on`, `id`, `name`, `text` | as above. `text` is the line under the name |
| `file` | a whole map in one file: `.glb`, `.obj` or a `.dfmap` from the Maker |
| `ground` | `"flat"`, `"hills"`, or a file in `custom/maps`: `.glb`, `.obj` or `.txt` |
| `buildings` | a list like `{ "file": "house.glb", "at": [[20, -35, 90], [0, 10]] }`. A place is metres to the east, metres to the south, degrees it is turned. `"count": 5` lets the game find five more places. `"scale": 1.5` changes the size |
| `modes` | `"solo"`, `"duos"`, `"trios"`, `"squads"`, `"reload"`, `"1v1"`, `"red vs blue"`, `"creative"`. Left out, the game picks what fits the size |
| `size` | how many metres the map is wide, 40 to 800. Battle royale needs about 200 or more |
| `look` | `regular`, `winter`, `tropic`, `blossom`, `desert`, `haunted`, `neon`, `magma` or `cosmic` |
| `nature` | trees and bushes the game adds: 0 none, 1 normal, 2 a lot |
| `water` | at which height the sea is |
| `places`, `spawns`, `chests`, `pads`, `vans` | lists of spots, for example `"places": [["Harbour", 10, 56]]` and `"chests": [[20, 5]]`. Left out, the game finds good spots itself |
| `image` | a picture in `custom/images` for the menu |
| `everybody` (at the top of the file) | the `id` of a map on which every battle royale is played, instead of the big island |

**A ground as text** is a `.txt` file with rows of heights in metres. Every row needs the same amount of numbers, and everything below 0 is under the sea. A line `size 256` says how wide it is, lines with `#` are notes:

```
# my island
size 200
-3 -3 -3 -3 -3
-3  2  3  2 -3
-3  3 12  4 -3
-3  2  4  2 -3
-3 -3 -3 -3 -3
```

**A building as text** is an `.obj` file, every 3D program can write one. In a `.obj` the name of the material gives the colour (`Wood`, `Brick`, `RoofRed` ...), pictures only work in a `.glb`. The Maker also takes `.fbx`, and `.obj` together with its `.mtl` and pictures, and makes a `.glb` out of it.

**In Blender** you can mark things with an empty: name it `chest`, `chest gold`, `loot`, `ammo`, `spawn`, `spawn blue`, `spawn red`, `pad`, `van` or `place Harbour`, and it is there in the game.

Keep it light: up to 300 thousand triangles run well on a Chromebook, 900 thousand is the most. GitHub takes files up to 25 MB through the web page.

### Loading screens: `loading-screens.json`

| Field | What you can write |
| --- | --- |
| `id`, `name`, `rarity` | as above |
| `image` | the picture in `custom/images`: `.png`, `.jpg` or `.webp`, best 1920 x 1080 and under 1 MB |
| `everybody` (at the top of the file) | the `id` of the screen that everybody sees who has not picked another one. Empty: the first one that is on |

Players pick theirs in the locker under **Loading**. The game has no loading screens of its own: only the ones in this list are in it. If none is on, there is a plain evening sky.

### Backgrounds of the menu: `backgrounds.json`

Every page of the menu has a picture behind it. Put your own (`.png`, `.jpg` or `.webp`, best 1920 x 1080 and under 1 MB) into `custom/images` and write its name behind the page:

```json
"lobby": "my-background.png",
```

| Line | Where it is |
| --- | --- |
| `lobby` | the first page and the quests. The players stand in it: a picture with flat ground at the bottom and the horizon a little below the middle looks best |
| `locker`, `pass`, `shop`, `compete`, `career` | these pages |

Two pictures come with the game: `"meadow"` (the lobby) and `"blue"` (all the others). `"shop": "meadow"` puts the meadow behind the shop. An empty line keeps what is there by itself. While a season with its own decoration is on, the lobby shows that season, unless you write a picture there.

### The shop, the battle pass and the cups: `shop.json`

You do not have to write anything here. **Everything in this folder is sold by itself**, can be a prize in the cups (skins, pickaxes and gliders), and eight skins are in the battle pass. This file is for what you want to be different.

The easy way: open the Maker, tab **Shop**. Choose with the mouse, press **Copy the text**, then **Open custom/shop.json**, **Ctrl + A**, **Ctrl + V**, **Commit changes**.

By hand, copy one of the examples in `"items"`, write the `id` of your thing and change `"on": false` to `"on": true`:

```json
{ "on": true, "id": "robo", "shop": 1500, "always": true, "pass": 10, "cup": "solo" }
```

| Field | What you can write |
| --- | --- |
| `id` | the `id` or the name of a skin, emote, pickaxe, glider or loading screen of yours. The things of the game work as well |
| `shop` | the price in Drift Coins. `true`: the usual price. `false`: not sold |
| `always` | `true`: in the shop every night, not only when it has its turn |
| `pass` | the level of the battle pass that gives it, 1 to 100. The pass has 25 levels and gets longer if you write a higher one. `false`: not in the pass |
| `cup` | the cup that gives it to the winner: `solo` `blitz` `sniper` `shotgun` `gold` `nobuild` `duos` `trios` `squads` `reload`, or a list such as `["solo", "duos"]`. `true`: it can come up in any cup. `false`: in none. Several things for the same cup take turns, one a day |
| `free` | `true`: everybody has it |
| `kind` | `skin` `pickaxe` `glider` `back` `emote` `screen`. Only needed if two of your things have the same name |

What you leave out stays as usual. For the whole shop, at the top of the file:

| Field | What you can write |
| --- | --- |
| `night` | how many of each kind are in the shop every night, 0 to 12 |
| `rest` | what happens to everything without a line of its own: `shop` and `cup` are `true` or `false`, `pass` is how many skins go into the battle pass by themselves |

- The usual price depends on the `rarity`: common 200, uncommon 300, rare 500, epic 800, legendary 1,200. Loading screens cost 100 to 500.
- Coins are only earned by playing. There is no way to buy them, and nobody can get a thing by chance: the shop always says what it is and what it costs.
- Somebody has to be there from the start, so one skin is always free: the first one of `skins.json`, or those with `"free": true`. The same goes for the loading screen that everybody sees.
- Players keep what they have, also if you take it out of the shop or change its price. If you put something on a level of the pass that somebody has passed already, they get it too.
- Keep the `id` of a thing once people have bought it. With a new `id` it is a new thing.

### The DriftFall token and other things in chests: `token.json`

Now and then a chest has a DriftFall token in it. It makes the whole item shop free for the player who finds it and for the team. Other chests have something to wear in them, for free.

| Field | What you can write |
| --- | --- |
| `on` | `false`: there are no tokens |
| `oneIn` | one in so many chests has a token, 1 to 100,000,000. Usually `2000`. A bigger number makes it rarer, `1` puts one into every chest |
| `days` | for how many days the shop is free, 1 to 60. Usually 14 |
| `finds` | one in so many chests has a `back` bling, a `pickaxe`, a `music` track, a loading `screen` or a `wrap` in it. `0` = never. `glider`, `emote` and `skin` work too and are off. `"finds": false` = none at all |

A wrong number never breaks anything: the usual one takes its place.

## Good to know

- **Capital letters count.** `Dance.FBX` and `dance.fbx` are two different files.
- Your page is public. Only use models, maps, animations, songs and pictures that you made or are allowed to share. Files taken out of other games are not: they belong to the people who made that game, and they can have your page taken down.
- Friends can play on your map with you when they have the same version of the page. If you changed the map a moment ago, the game asks them to reload.
- Friends in an online match see your skins and emotes when they use the same page with the same version. If somebody still has the old version open, they see a normal skin until they reload.
- With your own server (`server/`), the folder is read when the server starts.

## Your own building pieces

3D files (`.glb`) can change how walls, floors, ramps, cones and all their edits look. The easy way is the Maker: open `maker.html#build`, pick your file, look at every piece, and press **Use in my game**.

**What the game does by itself.** It measures the tile size of the file, looks at the shape of every object and puts it on the building grid: turned, mirrored and scaled as it has to be. It does not matter in which size or direction the pieces were made, or whether an object has the name of another piece. Doors that are part of a wall become doors that open. If the file has only one hand of a ramp, the other one is made in a mirror.

**Wood, brick and metal.** They can all be in one file. You do not have to know the names of the pieces, only the material has to be clear:

- The word `wood`, `brick` (or `stone`) or `metal` is in the name of the object, or in the name of its material (its paint). Example: copy all your metal pieces in your 3D program and give the copies a material called `Wood`.
- Or use one file per material and say in the Maker, behind the name of the file, what it is for. The file can even be a copy of your metal file with other colours: the game sorts it by the shape of the pieces.

GitHub takes files of up to 25 MB in the browser. Three materials in one file can be bigger than that: **Save a smaller model file** in the Maker fixes it.

**In the Maker** (tab "Custom building") you see each piece on the grid, with red lines around what is solid. For each piece you can choose another object of the file, give it a file of its own, move, turn, scale and mirror it, and put it back. The page says which pieces are missing and which do not look like their solid shape. **Save a smaller model file** writes the same pieces without what the game never shows, often five times smaller. That matters, because every player has to load it.

**For everybody:** upload the `.glb` into this folder, then `pieces.json` from the button **Download pieces.json**.

```json
{
  "file": "my-pieces.glb",
  "brick": "my-bricks.glb",
  "metal": "my-metal.glb",
  "pieces": {
    "full_wood_wall": "my-wood-wall.glb",
    "ed_door_metal": { "from": "Cube 12", "turn": [0, 180, 0] },
    "ed_arch_metal": { "off": true }
  }
}
```

| Word | What it does |
|---|---|
| `file` | one file, every piece in it is used. Wood, brick and metal can all be in it, then you need no other line |
| `wood`, `brick`, `metal` | only if a material has a file of its own, left out or empty otherwise. One file per material, only the pieces of that material are used. If the names in it speak of one other material only, all of them are used |
| `grid` | only if the automatic measuring is wrong: width of a tile and height of a storey in the file, for example `[512, 384]` |
| `pieces` | changes to single pieces: `file` (a file of its own), `from` (name of the object in the file), `move` (metres), `turn` (degrees), `scale`, `mirror`, `off` (use the piece of the game) |

**Names.** You do not need them. If you want to be exact: `full_wood_wall`, `full_wood_floor`, `full_wood_ramp`, `full_wood_roof`, and `ed_..._wood` for the edits. The same with `stone` (brick) and `metal`. `skirt_...`, `leg_...` and `post_...` reach down to uneven ground, `ed_gate_tall_...` and `ed_gate_low_...` are the leaves of doors. All of them are in the starter files `wood-template.glb`, `brick-template.glb`, `metal-template.glb` and `pieces-template.glb` (everything). A piece is 4 m wide, a wall 3.2 m high.

You only need the pieces you want to change, the rest stay as they are. Each material of your file keeps its own picture (up to 8, shown at 1024 x 1024). **Only the look changes:** what you stand on and shoot through is the same for every player, so nobody gets an advantage. `node tests/pieces.test.mjs custom/my-metal.glb` checks a file against that. Use models you made yourself or are allowed to share.

## Paint Maker: materials, traps, jump pads and icons

Open `paint.html` (add it to the end of the game's address). Pick what to paint, draw it or load a picture of your own, and press **Use in my game** to try it (only in your browser; reload the game).

To give it to everybody: press **Download**, upload the PNG into this folder and write its name into `paint.json`, for example `"wood": "wood.png"`, or for an icon `"icons": { "weapon:ar": "icon-weapon-ar.png" }`. Only use art you made or are allowed to share.

## Wraps: `wraps.json`

A picture that is laid around every gun. Put it into `images`, 256 x 256 or 512 x 512 is best, and copy the line in [`wraps.json`](wraps.json).

| Field | What you can write |
| --- | --- |
| `id`, `name` | a short word without spaces, and the name players see |
| `image` | the file name in `images`: `.png`, `.jpg` or `.webp` |
| `rarity` | `common`, `uncommon`, `rare`, `epic` or `legendary` |
| `size` | `1` is normal, `2` makes the pattern twice as big, `0.5` half as big |

## Music tracks: `music.json`

A song for the lobby. Put the `.mp3` into `sounds` and copy the line in [`music.json`](music.json). The lobby stays quiet until a player has a track and chooses it in the locker. Only use songs that you are allowed to use, because everybody can hear and download them.

| Field | What you can write |
| --- | --- |
| `id`, `name`, `text` | a short word without spaces, the name, and a few words about it |
| `sound` | the file name in `sounds` |
| `image` | a square picture in `images` as the cover. Without one it gets a record |
| `rarity` | `common`, `uncommon`, `rare`, `epic` or `legendary` |

Wraps and tracks are in the item shop and in chests by themselves. In `shop.json` their kinds are called `wrap` and `music`, also under `night`.
