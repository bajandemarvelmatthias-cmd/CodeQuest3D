# CodeQuest 3D Plan

## Goal
Remake CodeQuest as a minimal first person 3D game that runs in the browser. Keep the story, quizzes, scoring, and audio.

## Decisions
| Topic | Choice |
|---|---|
| Platform | Web only |
| Dimension | 3D, first person |
| Art | Low poly world (free CC0 packs) plus 2D art for faces and NPC portraits |
| Scope | Minimal |
| Audience | Anyone with a browser. No accounts, no teacher export |
| Hosting | Static files (GitHub Pages or itch.io). No server |
| Boss fight | Quiz only. Each right answer lowers Boss HP, wrong answers count against you |
| Filipino NPC line | Kept as is |
| Interiors | One reusable room template for all eight |

## What We Have
- Engine: RPG Maker MZ. Language is JavaScript, not Java.
- Maps: 10. One village (30x30), eight interiors, one intro cutscene.
- Hero: one playable character.
- Loop: talk to NPCs, answer multiple choice code questions, fix bugs in snippets.
- Quiz NPCs (8): Guard Boole, Ferryman Iter, Farmer Var (village), Innkeeper Endless, Barkeep Logic, Smith Func, Elder Print, Merchant Data. Five of the eight interiors hold one each.
- Story NPCs: The Chief and Lord Glitch (boss, Chief's House 2F).
- Scoring: +10 per concept question, +15 per bug fix. Wrong answers are counted.
- Flags: 8 switches (Fragment 1, Fragment 2, Stage 1 to 3, Boss Open, Lord Glitch Defeated, Bad Ending) and 7 variables.
- NPC pages change with progress. Example: the guard blocks the bridge until a question is solved.
- Battle data exists (Goblin, Gnome, Crow, Treant) but no map has random encounters. Combat is not core.
- Audio: 49 BGM, 30 BGS, 28 ME, 346 SE, all `.ogg`.
- The zip has no `.md` files.

## Engine Pick (changed)
**Recommended: Three.js with plain JavaScript modules. No bundler.**

I first leaned Godot. Your answers (web only, fastest, minimal) flip it.

| Option | Web fit | Speed to build | Verdict |
|---|---|---|---|
| Three.js + JavaScript | Native. No export step. Small download | Fastest for a dialogue and quiz game | Pick |
| Godot 4 + GDScript | Works, but WebGL 2 only, large wasm, Safari issues | Fast, but extra export and testing | Backup |
| Unity | Heavy web builds, long build times | Slow | No |
| Unreal | No practical web path | Slowest | No |

Why Three.js:
- The game is mostly dialogue, choices, and a HUD. HTML and CSS build that fastest.
- First person controls are built in (`PointerLockControls`).
- JSON data loads natively. The original game is already JavaScript.
- Runs by opening a link. Easiest for any audience.
- One tool, one language, small files.

Tradeoffs:
- No visual editor. Levels are built in code or loaded from `.glb` files.
- Physics is minimal. We only need simple collision.
- Ogg support varies on Safari. Convert audio to `.mp3` or `.m4a` if needed.

**Research note:** Reddit pages did not load in my search tool. Sources were itch.io, Steam, Godot forum, and the official Godot docs. Common view there: Godot for small projects, Unity for heavy 3D, plain JS renderers beat both engines for web performance.

## Art
- World: low poly packs (Kenney, Quaternius). One pack per theme so styles match.
- Faces and portraits: reuse existing `img/faces` in the dialogue box.
- NPCs: low poly characters with a floating name tag.
- Skip custom modeling.

## Controls (customizable)
- Default: WASD move, mouse look, E interact, Esc menu.
- Settings: mouse sensitivity, invert Y, field of view, key rebinding, volume (BGM, SE), text speed.
- Settings saved in `localStorage`.
- Gamepad and touch later, not in v1.

## Minimal Scope
- **Village:** one 3D map with bridge, river, and building doors.
- **Room template:** one reusable interior. Each of the eight interiors swaps NPC, color, and props.
- **Boss room:** Chief's House 2F with Lord Glitch.
- **Intro:** short text cutscene.
- **HUD:** score and fragment count.
- **Endings:** good and bad.
- **Cut for v1:** shops and inventory, equipment, side menus, battle system, Effekseer effects, save slots (use one autosave).

## Port Map
| Part | Action |
|---|---|
| Audio | Reuse (convert if needed) |
| Story text and dialogue | Reuse |
| Questions and explanations | Extract to `quiz.json` |
| NPC page logic | Extract to `npcs.json` |
| Maps | Rebuild as 3D scenes |
| Switches and variables | `GameState` module |
| Message window, choices | HTML overlay |
| Menu, options | HTML overlay |
| Tilesets, 2D battle, effects, plugins | Drop |

## Core Pieces
- `GameState`: flags, score, wrong count, boss HP, autosave.
- `Dialogue`: text, speaker, face, choices.
- `Quiz`: ask, check, explain, add points.
- `NPC`: reads state to pick the right page.
- `Door`: loads a room and sets the spawn point.
- `Player`: first person movement and collision.
- `Hud`: score and fragments.
- `Audio`: BGM, BGS, ME, SE with volume.
- `Settings`: controls and options.

## Data Step
Script reads every `MapXXX.json` and outputs `quiz.json` and `npcs.json` with names, positions, page conditions, questions, answers, explanations, and points. You review before any build.

## Risks
- Free assets may clash in style. Lock one pack early.
- Hidden logic in event pages. The extractor must read conditions, not only text.
- First person plus dialogue needs pointer lock release when talking.
- Safari audio format.
- Mobile browsers. Desktop first.

## Open Questions
None. Ready for a phased plan when you want it.
