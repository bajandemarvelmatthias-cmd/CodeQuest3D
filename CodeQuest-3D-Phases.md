# CodeQuest 3D Phases

Builds on `CodeQuest-3D-Plan.md`. Order matters: data first, logic second, visuals third.

**Status:** Phases 0 to 6 are written and unit-tested. Phase 7 is mostly built: village (buildings, props, trees, lamps, NPC models), eight interiors, stairs, boss room, sky and light per map. Phase 8 is written: fades, screen effects, boss fight, both endings. 69 tests pass. The game has never been run in a browser, so nothing visual is confirmed. See "What Is Left" below.

Legend: `[x]` done, `[ ]` not done, `[-]` skipped on purpose.

## What Is Left
_Assets (all CC0, licence files in `assets/models/`): Quaternius Medieval Village Pack (village buildings, props), RPG Characters (NPCs), Animated Monsters (Dragon for Lord Glitch), Stylized Nature MegaKit (trees), Fantasy Props MegaKit (room props), Medieval Village MegaKit (room walls, floors, stairs). Size 12.8 of 15 MiB, enforced by `tests/models.test.js`. `tools/shrink_gltf.py` shrinks a pack's glTF (base color only, smaller textures). `?map=3` in the address opens a room straight away (ids 1, 3 to 9)._

**Needs you**
- Run the game once in a browser (`python -m http.server` inside the folder, open `http://localhost:8000`). Nothing has been seen on screen yet. Check: title screen, walk the village, buildings face south, scale, Esc during a dialogue, settings rebinding. (0 gate, 3.9, 4 gate, 5 gate)
- Review `quiz.json`, mainly the two inferred quizzes. (1.11)
- Send `legacy/` if you want it kept. (0.2)
- Audio: CC0 files into `assets/audio/` and paths into `data/audio.json`, with licence files. Convert for Safari if needed. (6.2, 6.3)
- Faces: CC0 or your own portraits, the RPG Characters pack has none. (7.12) No more models are needed.
- When you run it, check by eye: building scale and facing, tree and lamp spots, NPC height and facing, room prop spots, wall and stairs direction, the dragon, fps in the biggest room (Chief's House 1F). Tell me what looks wrong.
- Run `/ponytail-review` after phases 2 and 5 (gates still open).

**Needs me (next)**
- Phase 7 rest: bridge, paths, NPC name tags, bridge guard collider, shadows only if 60 fps, faces (needs you).
- Phase 8 gate: play both endings in a browser, then `/ponytail-review`.
- Phase 9: edge cases (spam E, resize, tab switch, storage off), mobile notice, accessibility pass, `/ponytail-review` on the whole repo, `/ponytail-debt`.
- Phase 10: vendor `three` into `lib/` (0.5), cache busting, size check, README with credits, release.

**Known placeholders in the code**
- Door, boss music and victory sounds use synthesized placeholders (or silence) until real files are in `data/audio.json`. Rooms keep the village music (`bgm` is null in `maps.json`; a room with a `bgm` would switch).
- Building scale (`BUILDING_SCALE`) and facing are guesses.

## Working Rules (Ponytail)
Applied to every phase. Source: `AGENTS.md` and `skills/ponytail/SKILL.md` from the ponytail repo. Level: full.

- Smallest complete change. Ask first: does it need to exist, is it already here, does the browser or stdlib do it.
- No dependency for a few lines. Only `three` is allowed. No bundler, no state library, no physics library.
- Plain JavaScript modules. No TypeScript, no Vite. Upgrade trigger: assets or code grow past what plain modules handle.
- One small test for any logic with a branch, loop, parser, or scoring. Use `node --test`, zero dependencies.
- Every known shortcut gets a comment: `shortcut: <limit>, <when to upgrade>`.
- Never cut: input validation, save error handling, accessibility, anything you asked for.
- End each phase with a two line note: what was skipped, and the main risk.
- Gates: run `/ponytail-review` after phases 2, 5, 8, and 9. Run `/ponytail-debt` in phase 9.

## Facts the Phases Rely On
- 8 quiz NPCs: Guard Boole, Ferryman Iter, Farmer Var (village), Innkeeper Endless, Barkeep Logic, Smith Func, Elder Print, Merchant Data.
- Eight interiors: House 1, Inn, Chief's House 1F and 2F, Bar, Weapon & Armor Shop, House 2, Item Shop. Five have a quiz NPC.
- Village NPCs ask a concept question first, then a bug question after Fragment 1.
- Two progress checks (common events 1 and 2) restore Fragment 1 and 2.
- Boss: 3 buggy spells, one try each. Right answer: Boss HP down 1, +20 points. Win only if all 3 are right. Otherwise bad ending.
- Text tokens: `\N[1]` is the player name, `\V[3]` is the score.
- Found in phase 1: Ferryman snippet typo (fixed), Merchant bug question sent its points to the wrong counter (fixed), Innkeeper and Barkeep have no answer branches in the original (answers inferred, need your review), and the Fragment checks had an empty guard (an only once switch was added).

## Phase 0: Setup
Goal: empty project that serves a page and runs tests.

- [-] 0.1 Create the repo and `.gitignore`. Skipped, no git.
- [-] 0.2 Copy the original game into `legacy/`. Never edit it. Left to you, move your original folder in.
- [x] 0.3 Add `AGENTS.md` from ponytail to the repo root.
- [x] 0.4 Folder layout: `index.html`, `src/`, `data/`, `assets/audio`, `assets/models`, `assets/faces`, `tools/`, `tests/`.
- [ ] 0.5 Vendor one exact `three` version into `lib/`. Pick one at least two weeks old. No CDN at runtime. Not done, `index.html` uses the pinned CDN `three@0.170.0` for now. Vendor in phase 10.
- [x] 0.6 Use `import` with an import map in `index.html`. No build step.
- [x] 0.7 Local server for development (ES modules need http, not `file://`). Use `python -m http.server`, no file needed.
- [x] 0.8 Confirm `node --test` runs one empty test. Done, all tests pass.
- [x] 0.9 License check. RPG Maker's support page says stock materials are licensed only for RPG Maker engines. Treat all stock audio and faces as not reusable. Phase 6 and 7.12 use CC0 or your own files.

Gate: `[ ]` page loads a blank canvas (needs your browser). One test passes: done.
Note: skipped bundler and types. Risk: license of reused audio.

## Phase 1: Data Extraction
Goal: all game content as clean JSON. No 3D yet.

- [x] 1.1 List every event command code used across all 10 maps. Decide which ones to support.
- [x] 1.2 Write `tools/extract.mjs`. Reads `Map001` to `Map010`, `MapInfos`, `CommonEvents`, `System`.
- [x] 1.3 Output `quiz.json`: id, npc, kind (concept or bug), snippet, choices, answer index, explanation, points, wrong counter.
- [x] 1.4 Output `npcs.json`: map, name, grid position, pages with conditions (switch, variable, self switch), page lines.
- [x] 1.5 Output `doors.json`: map, grid position, target map, target position.
- [x] 1.6 Output `progress.json`: switch and variable names, rules from common events 1 and 2, stage unlock rules.
- [x] 1.7 Output `boss.json`: 3 spells, HP 3, points, win and lose lines, ending text.
- [x] 1.8 Output `story.json`: intro text, name prompt. Drop the Boy or Girl choice (no avatar visible in first person).
- [x] 1.9 Output `audio.json`: key to file map for every BGM, BGS, ME, SE the game plays.
- [x] 1.10 Test: counts match (14 quizzes, boss with 3 spells), every answer index is valid, every door has a target. Done in `tests/data.test.js`, passes.
- [ ] 1.11 Human review: you read `quiz.json`. Check the two inferred quizzes (`inferred: true`), the fixed one (`fixed`), wrong answers, and unclear wording. The colon typo is already fixed.

Gate: `[ ]` you approve `quiz.json`. Extractor is run once and not needed again.
Note: skipped a generic event interpreter. Risk: a page condition read wrong.

## Phase 2: Game Logic (no visuals)
Goal: the whole game playable as pure functions.

- [x] 2.1 `GameState`: switches, variables, score, wrong count, boss HP. Plain object plus getters.
- [x] 2.2 Page picker: last page whose conditions match wins, same as RPG Maker. Test.
- [x] 2.3 Quiz check: right or wrong, points, wrong counter, explanation text. Test.
- [x] 2.4 Progress rules: Fragment 1, Fragment 2, Stage 3 unlock, Boss unlock. Test.
- [x] 2.5 Boss logic: 3 spells, one try each, win only at HP 0, bad ending otherwise. Test.
- [x] 2.6 Token replace: `\N[1]` and `\V[3]`. Test.
- [x] 2.7 Autosave: `localStorage`, one slot, version key, try and catch, handle empty or corrupt data. Test.
- [x] 2.8 Headless run: a test script answers every question right (good ending) and wrong (bad ending).

Gate: both endings reached in tests. Run `/ponytail-review`.
Note: skipped event bus. Risk: save format changes later break old saves.

## Phase 3: First Person Skeleton
Goal: walk around a gray box village.

- [x] 3.1 Canvas, render loop, resize, pixel ratio cap at 2.
- [x] 3.2 Player: pointer lock, WASD move, mouse look, eye height, walk speed.
- [x] 3.3 Collision: boxes only (AABB). Comment: `shortcut: boxes only, upgrade if slopes are needed`.
- [x] 3.4 Gray box village from Map002: ground, river, bridge, buildings. Grid cell to meters by one constant.
- [x] 3.5 Door markers and NPC markers placed from `doors.json` and `npcs.json`.
- [x] 3.6 Light: one hemisphere light, one directional light, fog. No shadows yet.
- [x] 3.7 Interact: center screen raycast, range limit, "Press E" prompt.
- [x] 3.8 Pointer lock handling: Esc releases, click resumes, tab blur pauses.
- [ ] 3.9 Performance check on a mid laptop. Target 60 fps.

Gate: walk the whole village. Cannot leave the map or pass through walls. Written, not run. Collision tests are in `tests/grid.test.js`.
Note: skipped physics and shadows. Interact ray ignores walls. Risk: collision gaps at corners, and `three` loads from the CDN until phase 10.

## Phase 4: UI Overlay
Goal: dialogue and quiz fully usable. HTML and CSS on top of the canvas.

- [x] 4.1 Dialogue box: speaker name (face image skipped until 7.12), text, advance with E or click.
- [x] 4.2 Typewriter text. Speed comes from settings later, constant for now.
- [x] 4.3 Choice list: keys 1 to 4, arrows, Enter. Mouse click works when unlocked. Pointer lock stays on during dialogue.
- [x] 4.4 Code snippet block: monospace, keeps line breaks, readable size.
- [x] 4.5 Quiz result: right or wrong, short explanation, points shown.
- [x] 4.6 HUD: score, fragments 0 to 3, one line objective.
- [x] 4.7 Title screen: Start, Continue (only if a save exists).
- [x] 4.8 Intro cutscene text and name input.
- [x] 4.9 Pause menu: Resume, Settings (stub), Restart.
- [x] 4.10 Accessibility: focus order, `aria-live` on dialogue, contrast, respect reduced motion.
- [x] 4.11 Wire tokens `\N[1]` and `\V[3]`.

Gate: talk to one NPC and finish one quiz with keyboard only. Written, not run in a browser. Tests: `tests/flow.test.js`.
Note: skipped touch input and face portraits (no reusable faces until 7.12). Boss talk shows a placeholder until phase 8. Settings is a stub. Risk: pointer lock and focus conflict with the overlay, and Esc during a dialogue.

## Phase 5: Settings
Goal: customizable controls as requested.

- [x] 5.1 Settings panel in the pause menu.
- [x] 5.2 Mouse sensitivity, invert Y, field of view.
- [x] 5.3 Volume sliders for music and effects. Text speed.
- [x] 5.4 Key rebinding with conflict check and reset to default.
- [x] 5.5 Save to `localStorage`. Clamp every value to a safe range. Try and catch.
- [x] 5.6 Apply changes live, no reload.

Gate: change each setting, reload, values stay. Written, not run in a browser. Tests: `tests/settings.test.js`. Run `/ponytail-review`.
Note: skipped gamepad and per-profile saves. Volumes are stored but silent until phase 6. Esc, Enter, Space, Tab and digits cannot be bound. Risk: a bad key binding locks the player out. Reset button must always work.

## Phase 6: Audio
Goal: sound that matches the original.

- [x] 6.1 Use `audio.json` as the list of keys to fill. Do not copy the stock files.
- [ ] 6.2 (needs you) Fill each key with CC0 audio (Kenney, OpenGameArt) or your own. Save each license file.
- [ ] 6.3 Format check for Safari. Convert to `.mp3` or `.m4a` if needed.
- [x] 6.4 Start audio on first click (autoplay rule).
- [x] 6.5 Music loop with a short fade. Ambient layer. Jingle lowers music.
- [x] 6.6 Effects one shot. Volume from settings.
- [x] 6.7 Mute when the tab is hidden.
- [ ] 6.8 Hook points: door, right, wrong, boss music, victory. Right, wrong and intro sounds done. Door, boss music and victory wait for phase 8.

Gate: every hook plays once, no overlap bugs, no sound before first click. Engine and tests done (`src/audio.js`, `tests/audio.test.js`), not run in a browser. Hooks wired: intro music and effects, right, wrong, Town3 on Continue. Door, boss music and victory wait for phase 8.
6.2 open: no CC0 files yet (the workspace cannot download). Put files in `assets/audio/`, set the paths in `data/audio.json`, keep each license file. Empty keys play a synthesized placeholder for effects and jingles, music stays silent.
Note: skipped 3D positional audio. Risk: large audio size on slow networks, and music stays silent until you add files.

## Phase 7: World and Assets
Goal: replace gray boxes with the low poly look.

- [x] 7.1 Pick CC0 packs (Quaternius, six packs). Each license file is saved in `assets/models/`.
- [x] 7.2 (OBJ kept, no conversion) Convert to `.glb`. Compress textures. Size budget: models and textures under 15 MB.
- [x] 7.3 Village: houses, bridge, river, trees, paths, lamps. Now with rolling terrain, hills instead of gray wall boxes, grass, dirt paths, a plank bridge and sloped river banks (`src/terrain.js`, `src/land.js`). Unseen. Houses and props done. Trees done (3 Stylized Nature models on blocked cells, about 60, never inside a building) and 4 lamp posts (pole, Torch_Metal, glowing flame, no real light). River is a flat plane. Bridge and paths open. Trees and lamps unseen.
- [x] 7.4 Door models with name signs: Inn, Bar, Weapon & Armor Shop, Item Shop, Chief's House, House 1, House 2.
- [x] 7.5 NPC models with floating name tags (tags added). Simple idle bob. Done: the four village NPCs use Quaternius RPG Characters (Warrior, Wizard, Ranger, Monk, tinted, scaled to 1.75 m, idle bob in code, facing from their RPG Maker direction). The cylinder stays as an invisible hit target. The interior NPCs and Lord Glitch use the same table (`NPC_MODEL` in `src/grid.js`). Left: floating name tags. Facing and scale are guesses until seen.
- [x] 7.6 One interior builder (`src/rooms.js` pure layout, `src/room.js` three.js). Props and colors change per room (tables `ROOM_STYLE`, `ROOM_PROPS`).
- [x] 7.7 Eight interiors from the builder. NPCs placed from `npcs.json`. The original maps only give a size, so each room is a floor rectangle around its doors and npcs (at least 9 by 7 cells). Walls, floor and a ceiling from the MegaKit, props from the Fantasy Props kit. Unseen: prop spots and facing are guesses.
- [x] 7.8 Chief's House stairs. A staircase at the three door cells and a pulsing purple glitch wall while the stairs door still says "blocked" (`setSealed`). E on the stairs shows the blocked message, then travels once switch 6 is on.
- [x] 7.9 Boss room: darker purple light and sky, brick walls, Lord Glitch as the Dragon (3.2 m, brightened because the pack colors are very dark).
- [x] 7.10 Bridge guard collider removed and the guard steps aside once he lets the player pass (`setGuardOpen`).
- [x] 7.11 Sky and fog per scene (`applyEnv` in `src/main.js`): village keeps sky and fog, rooms have a dark sky, no fog and warm light, boss room is dark purple.
- [ ] 7.12 Faces: stock faces are not reusable. Use CC0 or your own portraits, convert to `.webp`.
- [x] 7.13 Shadows on (soft, follow the player, settings toggle). Extra, asked for: day and night (5 min each), dynamic weather, sun and moon, lamp lights, sprint and jump (`src/daynight.js`, `weather.js`, `sky.js`). fps unchecked.

Phase 7 so far: village, interiors and boss room are built from six CC0 packs and tested (layout, reachability, files, size) but never seen. Still open: bridge, paths, name tags, bridge guard collider, shadows, faces. Building facing and scale are guesses, check by eye (`BUILDING_SCALE` in `src/world.js`).

Gate: village and all rooms look finished. Load size under budget.
Note: skipped custom models and animation. Risk: pack styles clash. Lock one pack per theme.

## Phase 8: Game Flow
Goal: full playthrough works end to end.

- [x] 8.1 Intro, then name, then spawn at House 1 door in the village.
- [x] 8.2 NPC talk, page pick, quiz, state update, progress check.
- [x] 8.3 Village quizzes gate the bridge.
- [x] 8.4 Fragment 1 and Fragment 2 scenes: flash, sound, text.
- [x] 8.5 Door travel: fade, load room, spawn point, music change (`enter` in `src/main.js`, `src/fx.js`).
- [x] 8.6 Stairs sealed message until Stage 3 (door pages via `game.pickDoor`, glitch wall shown while sealed).
- [x] 8.7 Boss start prompt: Yes or Not yet.
- [x] 8.8 Boss spells in order, camera shake on hit, feedback on miss.
- [x] 8.9 Good ending: final score, restart.
- [x] 8.10 Bad ending: tint, final score, back to title.
- [x] 8.11 New game clears the save. Continue loads it.

Gate: play both endings. Run `/ponytail-review`.
Character menu with faces (`src/heroui.js`, faces drawn from the models by `src/portrait.js`, opened from the title screen and the settings panel; check the face framing by eye, `HEAD` in `portrait.js`). Guard Boole blocks the bridge again after Fragment 1 until his bug quiz (`setGuardOpen` in `main.js`). Lord Glitch is evil: red glow, aura, light, hover (`evil` flag in `NPC_MODEL`). Torch hand (first person) and third person camera (V, setting `view`, Warrior model in `main.js`, camera collision in `player.js`): unseen, check hand pose, hero facing and torch spot by eye. Cutscenes (`src/cutscene.js`, `data/cutscenes.json`): intro, good and bad ending, letterbox, slow push, captions, Skip button or Esc. Not seen in a browser yet: cutscenes, fades, flash, tint, shake (`src/fx.js`), the end screen (`#ending`), the Start confirm.
Note: skipped cutscene camera work, tint only darkens and greys, shake ignores speed, no fx for reduced motion (flash and shake are skipped on purpose). Risk: a bad ending keeps the boss fightable on Continue, so the score can be farmed. A fix is a Phase 9 edge case.

## Phase 9: Test and Fix
Goal: stable and reviewed.

- [ ] 9.1 All unit tests pass.
- [ ] 9.2 Full playthrough: good ending, bad ending, Not yet path, reload mid game.
- [ ] 9.3 Edge cases: spam E, rapid answers, resize during dialogue, tab switch, lost pointer lock, storage disabled.
- [ ] 9.4 Browsers: Chrome, Firefox, Safari, Edge.
- [ ] 9.5 Mobile shows a desktop only notice.
- [ ] 9.6 Performance: fps, load time on slow 4G, memory after a long session.
- [ ] 9.7 Accessibility pass: keyboard only, screen reader on dialogue, contrast.
- [ ] 9.8 Run `/ponytail-review` on the whole repo. Fix findings.
- [ ] 9.9 Run `/ponytail-debt`. Each `shortcut:` needs a trigger. Fix any with none.

Gate: no open high risk findings. Debt ledger has no `no-trigger` rows.
Note: skipped automated browser tests. Risk: Safari only tested by hand.

## Phase 10: Ship
Goal: playable link.

- [ ] 10.1 Final size check. Host must serve gzip.
- [ ] 10.2 Cache bust: version in file names or query.
- [ ] 10.3 Host on GitHub Pages or itch.io.
- [ ] 10.4 README: play link, controls, credits, asset licenses.
- [ ] 10.5 Confirm credits for every pack and audio source.
- [ ] 10.6 Tag release `v1.0`.

Gate: a fresh browser opens the link and finishes the game.
Note: skipped analytics and accounts. Risk: license claims on reused assets.

## Cut List for v1
Gamepad, touch, save slots, minimap, inventory, shops, battle system, effects, post processing, localization, physics library, bundler, TypeScript.

## Order Summary
0 Setup, 1 Data, 2 Logic, 3 Walk, 4 UI, 5 Settings, 6 Audio, 7 World, 8 Flow, 9 Test, 10 Ship.
