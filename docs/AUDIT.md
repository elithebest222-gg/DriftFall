# DriftFall visual upgrade: audit and plan (Milestone 0)

Based on version 4.26.1, the README, the source, `assets/trailer.mp4` (the same file that was sent with the brief), the three reference pictures and new screenshots of the running game.

## 1. Repository audit
- **Working:** battle royale with bots and online rooms, building and editing, 31 weapons, 24 named places, seasons, lobby and shop, accounts and friends, Island Studio, custom skins and emotes. It is plain JavaScript modules with Three.js r186 (copied into `vendor/`) and no build step.
- **Already there from the brief:** LOW/MEDIUM/HIGH/EPIC presets chosen from the graphics chip, automatic resolution scaling, batched and instanced drawing, the offline match running in a Web Worker on a host.
- **Rendering:** `WebGLRenderer`, neutral tone mapping, one shadow-casting sun, sky light, fog, a light bloom on HIGH and EPIC.
- **Load in the test views (HIGH):** about 20 draw calls and 0.35 to 1.0 million triangles. Draw calls are not the problem.
- **Not measured yet:** frame rate on real hardware. The test machine draws in software, so its timings say nothing about a Chromebook.

## 2. Trailer audit
The trailer is older than the game. It shows the plain hooded figure with a black face, not the current skins, so it should be re-recorded later.

| Seen | Why it looks basic |
|---|---|
| Solid one-colour characters, blank faces | No face, hair or clothing detail |
| Box buildings with flat roofs | Same window grid repeated, few silhouettes |
| Large empty grey pavement | No props, markings or planting |
| Clouds as grey-white lumps | Read as rocks in the sky |
| Round one-shape trees | Little variety in height or colour |
| Flat bright grass | Few patches, flowers or bushes |

## 3. Biggest differences from the references
1. **Air and light.** A lavender haze washed out the island from above. *Fixed in this milestone.*
2. **Vegetation.** The references have dense, rounded, clustered forests. DriftFall's trees are small and spread thin.
3. **Terrain shape.** The references have cliffs, coves, ponds and winding rivers. DriftFall is mostly gentle, with a smooth oval coast.
4. **Places.** The reference harbour has a skyline, docks, lights and clutter. Many DriftFall places read as boxes on grey pads.
5. **Style match.** The new skins are detailed, the world around them is very low-poly.

## 4. What to improve or replace
| System | Now | Target | Action | Frame cost |
|---|---|---|---|---|
| Sky, fog, water, grass colour | Hazy lavender | Clear blue, turquoise shallows | Done | none expected |
| Trees and bushes | Sparse, one shape | 3 to 4 shapes in clusters | Improve models and placement | medium, needs LOD |
| Coast and cliffs | Smooth | Coves, rock faces | Improve terrain shaping | low. Changes where people can walk |
| Buildings | Box shells | Pitched roofs, trim, balconies, signs | Improve the building kit | medium |
| Pavement pads | Bare | Lines, benches, planters | Add props | low to medium |
| Characters | Custom skins are good; fallback figure is plain | Better fallback, smoother blending | Improve | low |
| Build pieces | Wood, brick, metal patterns | Thicker frames, clearer damage | Improve | low |
| HUD and menus | Recently reworked | Consistent icons and spacing | Small passes | none |

## 5. WebGPU, WASM and Workers
- **WebGPU is the largest risk in the brief.** `vendor/` holds no WebGPU build of Three.js, and eight files use hand-written GLSL (grass, terrain, water, sky, storm, effects, build pieces, menu stage). `WebGPURenderer` does not run those, not even in its WebGL2 fallback: each needs rewriting in TSL. Proposal: first try one scene behind a `?gpu` switch, compare frame times on a real Chromebook and a desktop, and only then decide. The current renderer stays the default until then.
- **Decision for building (4.45.0):** the renderer stays WebGL 2. Building is drawn with one multi-draw call for all pieces, which WebGL offers on Chromebooks and which the WebGPU renderer of Three.js replaces by one call per piece, so a switch would cost the shaders above and make building slower, not faster. What did cost time was measured and fixed instead:
  - own pieces: 217 pieces of `custom/s.glb` around the player on *low* added 550,000 triangles, now 250,000 (the lighter versions keep the outline and start closer). The built-in pieces add 26,000.
  - the first piece and every edit had shaders prepared in the middle of the match. Tiles are now made once, plan and pencil are prepared while the match loads: no new shader when an edit opens.
  - placing a piece takes 0.03 to 0.06 ms, an edit 0.03 ms, a ray through the world 3 µs, on the test machine. Five matches in a row leave no memory behind.
- **WASM:** nothing has been shown to be slow enough to need it. Candidates to time first: island generation, bot navigation, collisions. Keep it only if it wins clearly.
- **Workers:** the next candidate is island generation during loading.

## 6. Chromebooks
Keep WebGL2 as the base. Every new feature needs a LOW version or is switched off on LOW. New foliage must be instanced with distance limits. No build step, no requirement for WebGPU or threads.

## 7. Roadmap
1. Light, sky, colour, water (**done**)
2. Trees, bushes, flowers and forest clusters
3. Art direction sheet, then buildings and pavement detail
4. Coast, cliffs and ponds
5. Build pieces, items and effects
6. Characters and animation blending
7. Diagnostics screen with real values
8. WebGPU trial, then timing-driven WASM and Workers

## 8. Risks
- Terrain changes can trap players or bots and break building placement. Online, everyone must be on the same version.
- Heavier models can push weak machines below a playable frame rate.
- A renderer swap could break every custom effect at once.
- The brief asks for original assets. Some added skins and emotes appear to be Fortnite's or commercial songs, which could get the game taken down.
