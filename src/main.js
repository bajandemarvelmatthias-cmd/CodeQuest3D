import * as THREE from "three";
import { makeGrid, villageSpawn, cellCenter, CELL } from "./grid.js";
import { roomBounds, roomGrid } from "./rooms.js";
import { buildRoom, ROOM_MODEL_NAMES } from "./room.js";
import { createPlayer, config } from "./player.js";
import { buildVillage, MODEL_NAMES } from "./world.js";
import { loadModels } from "./models.js";
import { createGame, replaceTokens } from "./game.js";
import { createFlow, hudLine } from "./flow.js";
import { createUI } from "./ui.js";
import { save, load, clear, setUser, wipeUser, saveCheckpoint, loadCheckpoint, listCheckpoints } from "./save.js";
import { createAccounts } from "./accounts.js";
import { createQuizStore, pristine, applyEdits } from "./quizedit.js";
import { createAdminPanel } from "./adminui.js";
import { createStats, fmtTime, fmtDist } from "./stats.js";
import { createStatsPanel } from "./statsui.js";
import { createCheckpointPanel } from "./checkpointui.js";
import { defaults, loadSettings, saveSettings, textMs, HEROES } from "./settings.js";
import { createSettingsPanel } from "./settingsui.js";
import { createAudio } from "./audio.js";
import { createFx } from "./fx.js";
import { makePortraits } from "./portrait.js";
import { createHeroMenu } from "./heroui.js";
import { createCutscene } from "./cutscene.js";
import { getSelf, sw, vr, score, fragments, objective } from "./state.js";
import { skyAt, clockText, START } from "./daynight.js";
import { createWeather } from "./weather.js";
import { createSky } from "./sky.js";
import { createFog } from "./fog.js";
import { createTorch, TORCH_KEY } from "./torch.js";
import { grainDataUrl } from "./grain.js";
import { createRig } from "./gait.js";
import { createMinimap, radarItems, pendingIds } from "./minimap.js";

const VIEW_KEY = "KeyV"; // first and third person, like the torch key T it is not rebindable
const NEAR = 2.5; // meters: a door or villager this close shows its prompt, no need to aim
const canvas = document.getElementById("game");
const prompt = document.getElementById("prompt");

const loadJson = async (f) => {
  const r = await fetch(`data/${f}.json`);
  if (!r.ok) throw new Error(`${f}.json: ${r.status}`);
  return r.json();
};

async function start() {
  const names = ["village", "doors", "npcs", "maps", "quiz", "progress", "boss", "story", "audio", "cutscenes"];
  const [village, doors, npcs, maps, quiz, progress, boss, story, audioMap, cutscenes] = await Promise.all(names.map(loadJson));
  const data = { npcs, quiz, progress, boss, story, cutscenes };
  const base = pristine(data); // the quizzes as the files have them, before any admin edit
  const grid = makeGrid(village.rows);
  document.getElementById("grain").style.backgroundImage = `url(${grainDataUrl()})`; // film grain over the picture

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; // soft edges
  const scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight(0xffffff, 0x556b45, 1.1);
  // One directional light: the sun by day, the moon by night. Its shadow box follows the player.
  const sun = new THREE.DirectionalLight(0xfff2d6, 1.4);
  const SHADOW_R = 32;
  Object.assign(sun.shadow.camera, { left: -SHADOW_R, right: SHADOW_R, top: SHADOW_R, bottom: -SHADOW_R, near: 1, far: 220 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(hemi, sun, sun.target);
  const VILLAGE_ENV = { bg: 0x9ec9e8, fog: [25, 70], hemi: 1.1, sun: 1.4 };
  // Sky, fog and light per map. Rooms have no sun to speak of and no fog.
  function applyEnv(env) {
    scene.background = new THREE.Color(env.bg);
    scene.fog = env.fog ? new THREE.Fog(env.bg, ...env.fog) : null;
    hemi.intensity = env.hemi;
    hemi.color.setHex(env.tint ?? 0xffffff);
    hemi.groundColor.setHex(env.fog ? 0x556b45 : 0x4a3626);
    sun.intensity = env.sun;
  }

  const camera = new THREE.PerspectiveCamera(config.fov, 1, 0.1, 300); // far beyond the sun disc at 160 m
  scene.add(camera); // the torch hangs off the camera
  const skyFx = createSky(scene, camera);
  const fogFx = createFog(grid.w * CELL, grid.h * CELL);
  scene.add(fogFx.group);
  const weather = createWeather();
  let gameTime = START; // seconds into the 10 minute day and night cycle
  const mapName = (id) => maps.find((m) => m.id === id).name;
  const models = await loadModels([...MODEL_NAMES, ...ROOM_MODEL_NAMES]);
  const torch = createTorch(camera, models);

  // The hero for third person: the chosen character's model (settings.hero), or a plain pillar if the model is missing.
  // Faces +z like the other characters (a guess until seen). The torch moves onto it in third person.
  const avatar = new THREE.Group();
  const body = new THREE.Group();
  avatar.add(body);
  avatar.visible = false;
  let heroName = "";
  let rig = null; // moves the hero's legs and arms, see gait.js
  function setHero(name) {
    heroName = name;
    body.clear();
    rig = null;
    if (models.has(name)) {
      const c = models.make(name);
      const b = models.box(name);
      const s = 1.75 / (b.maxY - b.minY);
      c.scale.setScalar(s);
      c.position.y = -b.minY * s;
      c.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      rig = createRig(c, b);
      body.add(c);
    } else {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.75), new THREE.MeshLambertMaterial({ color: 0x4a78c8 }));
      pillar.position.y = 0.875;
      body.add(pillar);
    }
  }
  scene.add(avatar);
  let wasThird = false;
  let face = 0; // the way the hero faces, follows the walking direction
  const mo = { lean: 0, roll: 0, stretch: 0, prevSp: 0, air: 0 }; // eased body motion of the hero: forward lean, banking, jump stretch
  body.rotation.order = "YXZ";

  // One world per map, built the first time the player goes there. `?map=3` in the address opens a room straight away (for looking at it).
  const worlds = new Map();
  function worldOf(id) {
    if (!worlds.has(id)) {
      let w;
      if (id === 2) w = { ...buildVillage(grid, doors, npcs, mapName, models), grid, env: VILLAGE_ENV };
      else {
        const map = maps.find((x) => x.id === id);
        const bounds = roomBounds(map, doors.filter((d) => d.map === id), npcs.filter((n) => n.map === id));
        const g = roomGrid(map, bounds);
        w = { ...buildRoom(id, bounds, doors.filter((d) => d.map === id), npcs.filter((n) => n.map === id), models, mapName), grid: g };
      }
      worlds.set(id, w);
    }
    return worlds.get(id);
  }
  let world = worldOf(2);
  const urlMap = Number(new URLSearchParams(location.search).get("map"));
  const startAt = urlMap && urlMap !== 2 && maps.some((x) => x.id === urlMap) ? urlMap : 2;
  const player = createPlayer(camera, canvas, world.walk ?? grid, world.boxes, villageSpawn(doors), world.ground);
  let inVillage = true;
  let mapId = 2; // the map the player is in
  const radar = createMinimap(document.getElementById("radar"), document.getElementById("radar-cap"));
  // Moves the player to a map cell. Arriving in the village faces south (the houses are behind), arriving in a room faces north.
  // `at` ({ x, z, yaw } in meters) puts the player exactly there, a checkpoint does that.
  function enter(id, x, y, at) {
    scene.remove(world.group);
    world = worldOf(id);
    scene.add(world.group);
    inVillage = id === 2;
    mapId = id;
    const bgm = maps.find((x) => x.id === id).bgm;
    if (bgm) audio.play("bgm", bgm); // null keeps the current music, as in RPG Maker
    skyFx.show(inVillage);
    fogFx.show(inVillage);
    applyEnv(world.env);
    player.setWorld(world.walk ?? world.grid, world.boxes, at ?? { x: cellCenter(x), z: cellCenter(y), yaw: id === 2 ? Math.PI : 0 }, world.ground);
    refreshSeal();
  }
  // The glitch wall in the Chief's House shows while the stairs door would still say "blocked".
  function refreshSeal() {
    const stairs = doors.find((d) => d.map === 4 && d.pages.some((p) => p.to?.map === 5));
    worlds.get(4)?.setSealed(!(stairs && game.pickDoor(stairs)?.to));
    // The guard lets the player pass after his concept quiz, but blocks the bridge again once Fragment 1 is back (Stage 2) until his bug quiz is solved.
    worlds.get(2)?.setGuardOpen(getSelf(game.state, "2:19", "B") || (getSelf(game.state, "2:19", "A") && !sw(game.state, 3)), player.pos());
  }
  applyEnv(VILLAGE_ENV);
  scene.add(world.group);

  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = config.fov;
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize);
  resize();

  let game = createGame(data); // replaced when the player picks Continue
  let flow;
  let playing = false; // false on the title screen and during the intro
  let aimed = null;
  const ui = createUI({
    tokens: (t) => replaceTokens(t, game.state),
    advanceKey: () => config.keys.interact,
    onResume: () => player.lock(),
  });

  // Settings apply live: the values go straight into the player config, the camera and the UI.
  const settings = loadSettings();
  const audio = createAudio(audioMap, settings); // reads settings.music and settings.sfx live
  for (const ev of ["pointerdown", "keydown"]) addEventListener(ev, audio.unlock, { capture: true }); // first click or key allows sound
  // Character menu with faces drawn from the models. Opened from the title screen and from the settings panel.
  const portraits = makePortraits(models, HEROES);
  const heroMenu = createHeroMenu({ root: document.getElementById("hero-menu"), heroes: HEROES, portraits });
  const heroBtn = document.getElementById("hero-btn");
  async function pickHero() {
    const name = await heroMenu.open(settings.hero);
    if (!name || name === settings.hero) return;
    settings.hero = name;
    apply();
    if (!saveSettings(settings)) ui.notice("Could not save settings.");
    panel.render();
  }
  heroBtn.onclick = pickHero;
  function apply() {
    if (settings.hero !== heroName) setHero(settings.hero);
    heroBtn.replaceChildren();
    if (portraits.has(settings.hero)) {
      const img = new Image();
      img.src = portraits.get(settings.hero);
      img.alt = "";
      heroBtn.append(img);
    }
    heroBtn.append(`Character: ${settings.hero}`);
    audio.refresh();
    Object.assign(config, { sens: settings.sens, invertY: settings.invertY, fov: settings.fov, sprintMode: settings.sprintMode, view: settings.view, keys: { ...settings.keys } });
    ui.setTextMs(textMs(settings));
    resize();
  }
  const panel = createSettingsPanel(
    document.getElementById("settings-panel"),
    settings,
    (commit) => {
      apply();
      if (commit && !saveSettings(settings)) ui.notice("Could not save settings.");
    },
    () => {
      Object.assign(settings, defaults());
      apply();
      saveSettings(settings);
    },
    () => pickHero(),
  );
  apply();
  const fx = createFx({ canvas, fadeEl: document.getElementById("fade"), flashEl: document.getElementById("flash"), tintEl: document.getElementById("tint"), audio });
  const cutscene = createCutscene({ root: document.getElementById("cine"), caption: document.getElementById("cine-text"), skipBtn: document.getElementById("cine-skip"), canvas });
  let leaving = false; // set when the ending screen sends the page away, so the autosave cannot undo a cleared save
  const makeFlow = () => createFlow({ game, ui, data, onChange, audio, fx, cutscene, onEnd: (pick) => {
    leaving = true;
    if (pick === "again") clear(); // a new game starts from nothing, "title" keeps the save
    location.reload();
  } });

  // Esc and tab blur release the pointer lock. Show the pause menu then, unless a dialogue is open.
  let stats = null; // created after login, every account has its own
  const syncPause = () => {
    if (!playing) return;
    const lost = !player.locked();
    if (lost) stats?.flush();
    ui.pause(lost && !ui.busy);
    if (lost) prompt.hidden = true;
  };
  document.addEventListener("pointerlockchange", syncPause);
  addEventListener("blur", syncPause);
  canvas.addEventListener("click", () => playing && !player.locked() && player.lock());

  const markerAt = new THREE.Vector3();
  // The nearest door or villager within NEAR meters (sideways distance) is the target.
  // shortcut: walls do not block it, fine while markers sit on building faces, add a wall check if rooms nest
  function look() {
    aimed = null;
    if (!playing || !player.locked() || ui.busy) {
      prompt.hidden = true;
      return;
    }
    const p = player.pos();
    let best = NEAR;
    for (const m of world.interactables) {
      const d = Math.hypot(m.getWorldPosition(markerAt).x - p.x, markerAt.z - p.z);
      if (d < best) {
        best = d;
        aimed = m.userData;
      }
    }
    prompt.hidden = !aimed;
    if (aimed) {
      prompt.textContent = `[${config.keys.interact.replace("Key", "")}] ${aimed.label}`;
    }
  }

  async function interact(t) {
    player.freeze(true);
    prompt.hidden = true;
    try {
      if (t.kind === "door") {
        const page = t.door ? game.pickDoor(t.door) : { to: t.to };
        if (page?.to) {
          audio.play("se", page.se);
          stats?.add("doors");
          await fx.fade(true);
          try {
            enter(page.to.map, page.to.x, page.to.y);
          } finally {
            await fx.fade(false); // never leave the screen black
          }
        } else if (page?.lines) await flow.message(page.lines);
      } else {
        stats?.add("talks");
        applyEdits(base, data, quizStore.load()); // the admin may have saved new questions since this tab started
        await flow.talk(t.id);
      }
      refreshSeal();
    } finally {
      player.freeze(false);
      syncPause();
    }
  }

  function toggleView() {
    settings.view = settings.view === "third" ? "first" : "third";
    apply();
    if (!saveSettings(settings)) ui.notice("Could not save settings.");
  }

  // One keydown listener decides who gets the key, so the E that closes a dialogue cannot also start the next one.
  addEventListener("keydown", (e) => {
    if (ui.busy) return ui.key(e);
    if (playing && player.locked() && !e.repeat && e.code === VIEW_KEY) toggleView();
    if (playing && player.locked() && !e.repeat && e.code === config.keys.interact && aimed) interact(aimed);
  });

  const onChange = () => {
    const h = hudLine(game.state);
    ui.hud(h.score, h.fragments, h.objective);
    if (!leaving && game.state.name && !save(game.state)) ui.notice("Could not save your progress.");
  };

  // Village light, sky color, fog and weather for this frame. Rooms keep their fixed look from applyEnv.
  const NIGHT_HEMI = new THREE.Color(0x8090c0);
  const sunColor = new THREE.Color();
  const lightAt = new THREE.Vector3();
  const envLine = document.getElementById("envline");
  let envText = "";
  const now = { rain: 0, day: 1, fog: 0 }; // read by the stats
  function climate(dt) {
    const wx = weather.update(dt);
    const sk = skyAt(gameTime, wx);
    now.rain = wx.rain;
    now.day = sk.day;
    const flash = skyFx.update(dt, sk.sunDir, sk.moonDir, wx, sk.day);
    scene.background.setRGB(...sk.bg).lerp(sunColor.setScalar(1), flash * 0.35);
    if (scene.fog) {
      scene.fog.color.copy(scene.background);
      const patch = (now.fog = fogFx.update(dt, player.pos(), world.ground, scene.background, sk.day)); // 0..1 inside a fog bank
      scene.fog.near = (25 - wx.rain * 17) * (1 - patch * 0.85);
      scene.fog.far = (70 - wx.rain * 40) * (1 - patch * 0.7);
    }
    hemi.intensity = sk.hemiI + flash * 1.2;
    hemi.color.setHex(0xffffff).lerp(NIGHT_HEMI, 1 - sk.day);
    const bySun = sk.sunI >= sk.moonI;
    const dir = bySun ? sk.sunDir : sk.moonDir;
    sun.intensity = Math.max(sk.sunI, sk.moonI);
    sun.color.setRGB(...sk.sunColor).lerp(sunColor.setHex(0x9db4ff), bySun ? 0 : 1);
    // Shadow box follows the player, snapped to shadow texels so the shadows do not shimmer.
    const p = player.pos();
    lightAt.set(p.x, 0, p.z);
    const right = new THREE.Vector3(0, 1, 0).cross(new THREE.Vector3(...dir)).normalize();
    const upL = new THREE.Vector3(...dir).cross(right);
    const texel = (SHADOW_R * 2) / 2048;
    lightAt.addScaledVector(right, Math.round(lightAt.dot(right) / texel) * texel - lightAt.dot(right));
    lightAt.addScaledVector(upL, Math.round(lightAt.dot(upL) / texel) * texel - lightAt.dot(upL));
    sun.target.position.copy(lightAt);
    sun.position.copy(lightAt).addScaledVector(new THREE.Vector3(...dir), 90);
    const text = `${clockText(gameTime)} ${sk.isDay ? "Day" : "Night"} · ${wx.name} · [${TORCH_KEY.replace("Key", "")}] torch`;
    if (text !== envText && envLine) envLine.textContent = envText = text;
    return { lampI: sk.lampI, wind: 0.25 + wx.rain * 0.5 };
  }

  const clock = new THREE.Clock();
  let statsTick = 0;
  let jumpBase = 0; // jumps from earlier sessions, the player counts this session's
  renderer.setAnimationLoop(() => {
    const dt = clock.getDelta();
    if (playing && player.locked()) gameTime += dt; // the clock stops while paused
    const kick = player.update(dt);
    if (stats && playing && player.locked()) {
      const sp = player.speed();
      const running = sp > config.speed + 0.5;
      stats.add("play", dt);
      if (sp > 0.2) stats.add(running ? "ran" : "walked", sp * dt);
      if (running) stats.add("sprint", dt);
      if (torch.isHeld()) stats.add("torch", dt);
      if (inVillage) {
        if (now.day < 0.3) stats.add("night", dt);
        if (now.rain > 0.3) stats.add("rain", dt);
        if (now.fog > 0.3) stats.add("fog", dt);
        stats.max("highest", player.height());
      }
      stats.data.jumps = Math.max(stats.data.jumps, jumpBase + player.jumps());
      if ((statsTick += dt) > 5) {
        statsTick = 0;
        stats.flush();
      }
    }
    const third = config.view === "third";
    if (third !== wasThird) {
      wasThird = third;
      avatar.visible = third;
      torch.attach(third ? avatar : null);
    }
    if (third) {
      const p = player.pos();
      const v = player.vel();
      const sp = Math.hypot(v.x, v.z);
      if (sp > 0.3) face = Math.atan2(v.x, v.z);
      const d = Math.atan2(Math.sin(face - avatar.rotation.y), Math.cos(face - avatar.rotation.y));
      const turn = d * Math.min(1, dt * 10); // radians turned this frame
      avatar.rotation.y += turn;
      avatar.position.set(p.x, player.height(), p.z);
      body.visible = player.camDist() > 0.9; // the camera is inside the head when a wall pushes it this close
      // Realistic gait. The model has no skeleton, so the whole body moves with the player's own step phase: the body rises
      // mid-stride and drops as a foot lands, sways over the planted foot, twists the shoulders against the hips, leans into
      // speed and acceleration, banks into turns, stretches on a jump and squashes on landing, and breathes when standing.
      const g = player.gait();
      const e = (a, b, r) => a + (b - a) * Math.min(1, dt * r);
      const accel = dt > 0 ? (sp - mo.prevSp) / dt : 0;
      mo.prevSp = sp;
      const speedK = Math.min(1, sp / config.sprint);
      const leanTo = g.air ? (g.vy > 0 ? 0.04 : -0.03) + speedK * 0.1 : speedK * (0.05 + g.run * 0.2) + Math.max(-0.08, Math.min(0.1, accel * 0.006));
      mo.lean = e(mo.lean, leanTo, 9);
      const turnRate = dt > 0 ? turn / dt : 0; // rad/s, positive turns left
      mo.roll = e(mo.roll, Math.max(-0.14, Math.min(0.14, turnRate * 0.04)) * Math.min(1, sp / config.speed), 8);
      mo.stretch = e(mo.stretch, g.air ? Math.max(-0.05, Math.min(0.05, g.vy * 0.008)) : 0, 12);
      const step = Math.sin(g.phase); // -1 to 1, one full cycle is two steps
      const idle = 1 - Math.min(1, g.bob * 2);
      const breathe = Math.sin(clock.elapsedTime * 1.7) * 0.006 * idle;
      body.position.y = Math.abs(step) * (0.035 + g.run * 0.04) * g.bob - g.dip * 0.6;
      body.position.x = Math.cos(g.phase) * 0.025 * g.bob; // weight shifts over the planted foot
      body.rotation.x = mo.lean + Math.sin(g.phase * 2) * 0.015 * g.bob; // forward lean plus a small pitch each step
      body.rotation.z = step * (0.035 + g.run * 0.02) * g.bob + mo.roll; // roll over each step, and into a turn
      body.rotation.y = step * (0.05 + g.run * 0.05) * g.bob; // shoulders twist against the hips
      body.scale.set(1 - mo.stretch * 0.5, 1 + mo.stretch + breathe - g.dip * 0.25, 1 - mo.stretch * 0.5);
      // Limbs. The legs pass under the body when it is highest (cos), the arms swing against the legs on their own side, the forearms bend more
      // the faster it goes, the foot that swings forward lifts. In the air the legs split and the arms rise, standing still the arms hang and breathe.
      mo.air = e(mo.air, g.air ? 1 : 0, 12);
      const A = (0.2 + 0.65 * speedK) * g.bob; // stride angle, rad
      const cs = Math.cos(g.phase);
      const idleArm = Math.sin(clock.elapsedTime * 1.7) * 0.03 * idle;
      const air = mo.air;
      const mix = (a, b) => a + (b - a) * air;
      rig?.pose({
        legL: mix(cs * A, 0.7), legR: mix(-cs * A, -0.35),
        armL: mix(-cs * A * 0.8 + idleArm, 0.9), armR: mix(cs * A * 0.8 - idleArm, 0.9),
        bendL: mix(0.12 * g.bob + g.run * 0.9 + Math.max(0, -cs) * 0.45 * g.bob, 0.5), bendR: mix(0.12 * g.bob + g.run * 0.9 + Math.max(0, cs) * 0.45 * g.bob, 0.5),
        liftL: mix(Math.max(0, -Math.sin(g.phase)) * (0.012 + 0.03 * speedK) * g.bob, 0.03), liftR: mix(Math.max(0, Math.sin(g.phase)) * (0.012 + 0.03 * speedK) * g.bob, 0.01),
      });
    }
    const fov = config.fov + kick * 6; // a little wider while sprinting
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    sun.castShadow = settings.shadows && inVillage;
    const fx = inVillage ? climate(dt) : {};
    torch.update(clock.elapsedTime, dt, Math.min(1, player.speed() / config.speed));
    // Quests waiting for the player: their npcs and village doors glow. The radar shows the same items.
    const items = radarItems(game, mapId, npcs, doors, mapName);
    const pending = { npcs: pendingIds(game, npcs), doors: new Set(items.filter((i) => i.kind === "door" && i.pending).map((i) => `${Math.floor(i.x / CELL)},${Math.floor(i.z / CELL)}`)) };
    world.update(clock.elapsedTime, { ...fx, player: player.pos(), pending }); // the player position lets npcs turn to look at them
    look();
    if (playing)
      radar.draw({ grid: world.grid, items, px: player.pos().x, pz: player.pos().z, yaw: camera.rotation.y, radius: inVillage ? 28 : 14, t: clock.elapsedTime });
    renderer.render(scene, camera);
  });

  // Checkpoints in the pause menu: three slots per account, each keeps the progress and where the player stood.
  function loadCp(slot) {
    const cp = loadCheckpoint(slot);
    if (!cp || !maps.some((x) => x.id === cp.at.map)) return false;
    game = createGame(data, cp.state);
    flow = makeFlow();
    enter(cp.at.map, 0, 0, cp.at);
    onChange();
    player.lock(); // the Load click is the gesture the browser wants
    return true;
  }
  const cpPanel = createCheckpointPanel(document.getElementById("cp-panel"), {
    list: () => listCheckpoints(),
    onSave: (slot) => {
      const h = hudLine(game.state);
      const p = player.pos();
      const ok = saveCheckpoint(slot, game.state, { map: mapId, x: p.x, z: p.z, yaw: camera.rotation.y }, `${mapName(mapId)}, score ${h.score}, fragments ${h.fragments}/3`);
      if (ok) stats?.add("cpSaves");
      return ok;
    },
    onLoad: (slot) => {
      const ok = loadCp(slot);
      if (ok) stats?.add("cpLoads");
      return ok;
    },
  });
  document.getElementById("checkpoints").onclick = () => {
    const panel = document.getElementById("cp-panel");
    panel.hidden = !panel.hidden;
    document.getElementById("checkpoints").setAttribute("aria-expanded", String(!panel.hidden));
    if (!panel.hidden) cpPanel.render();
  };

  // Register or log in, then every save below belongs to that account.
  const accounts = createAccounts();
  const user = accounts.current() ?? (await ui.showAccount(accounts));
  setUser(user);
  // Admin edits to the questions go over the quiz data in place, so the game and the flow see them too.
  const quizStore = createQuizStore({ can: () => accounts.can(user, "quiz.edit") });
  applyEdits(base, data, quizStore.load());
  if (accounts.role(user) === "admin") {
    // The admin does not play. Login lands on the dashboard, which is only the admin panel.
    document.getElementById("title").hidden = true;
    createAdminPanel(document.getElementById("admin-panel"), {
      accounts,
      user,
      current: () => ({ quiz: data.quiz, spells: data.boss.spells }),
      quizStore,
      onSaved: () => applyEdits(base, data, quizStore.load()),
    }).render();
    document.getElementById("dashboard").hidden = false;
    document.getElementById("admin-out").onclick = () => {
      accounts.logout();
      location.reload();
    };
    return;
  }
  stats = createStats();
  jumpBase = stats.data.jumps;
  addEventListener("beforeunload", () => stats?.flush());
  const pct = (a, b) => (a + b ? `${Math.round((a / (a + b)) * 100)}%` : "none yet");
  const statsPanel = createStatsPanel(document.getElementById("stats-panel"), () => {
    const st = game.state;
    const d = stats.data;
    const solved = vr(st, 1);
    const wrong = vr(st, 4);
    const boss = sw(st, 7) ? "Lord Glitch defeated" : sw(st, 8) ? "Lord Glitch won" : sw(st, 6) ? "Ready to fight" : "Not yet reached";
    const slots = listCheckpoints().filter(Boolean).length;
    return [
      { head: "Quest" },
      ["Objective", objective(st)],
      ["Score", String(score(st))],
      ["Source fragments", `${fragments(st)} of 3`],
      ["Questions solved", String(solved)],
      ["Wrong answers", String(wrong)],
      ["Quiz accuracy", pct(solved, wrong)],
      ["Bugs fixed", String(vr(st, 5))],
      ["Wrong bug fixes", String(vr(st, 6))],
      ["Bug accuracy", pct(vr(st, 5), vr(st, 6))],
      ["Lord Glitch", boss],
      ["Boss spells missed", String(vr(st, 7))],
      { head: "Journey" },
      ["Distance walked", fmtDist(d.walked)],
      ["Distance run", fmtDist(d.ran)],
      ["Total distance", fmtDist(d.walked + d.ran)],
      ["Highest point climbed", `${d.highest.toFixed(1)} m`],
      ["Jumps", String(d.jumps)],
      ["Villagers talked to", String(d.talks)],
      ["Doors entered", String(d.doors)],
      { head: "Time" },
      ["Time played", fmtTime(d.play)],
      ["Time sprinting", fmtTime(d.sprint)],
      ["Torch lit", fmtTime(d.torch)],
      ["After dark", fmtTime(d.night)],
      ["Out in the rain", fmtTime(d.rain)],
      ["Lost in the fog", fmtTime(d.fog)],
      ["Sessions", String(d.sessions)],
      { head: "Account" },
      ["Player", accounts.displayName(user)],
      ["Character", settings.hero],
      ["Checkpoints saved", String(d.cpSaves)],
      ["Checkpoints loaded", String(d.cpLoads)],
      ["Slots in use", `${slots} of 3`],
    ];
  });
  document.getElementById("stats").onclick = () => {
    const panel = document.getElementById("stats-panel");
    panel.hidden = !panel.hidden;
    document.getElementById("stats").setAttribute("aria-expanded", String(!panel.hidden));
    if (!panel.hidden) statsPanel.render();
  };
  document.getElementById("who").textContent = `Playing as ${accounts.displayName(user)}`;
  document.getElementById("logout").hidden = false;
  document.getElementById("logout").onclick = () => {
    accounts.logout();
    location.reload();
  };
  // Delete account: the player types the account name before the button works.
  const delPanel = document.getElementById("delete-panel");
  const delInput = document.getElementById("del-input");
  const delGo = document.getElementById("del-go");
  document.getElementById("del-name").textContent = accounts.displayName(user);
  const delReset = () => {
    delInput.value = "";
    delGo.disabled = true;
    document.getElementById("del-msg").textContent = "";
  };
  document.getElementById("delete-account").onclick = () => {
    delPanel.hidden = !delPanel.hidden;
    document.getElementById("delete-account").setAttribute("aria-expanded", String(!delPanel.hidden));
    delReset();
    if (!delPanel.hidden) delInput.focus();
  };
  document.getElementById("del-cancel").onclick = () => {
    delPanel.hidden = true;
    document.getElementById("delete-account").setAttribute("aria-expanded", "false");
    delReset();
  };
  delInput.oninput = () => { delGo.disabled = delInput.value.trim() !== accounts.displayName(user); };
  delPanel.onsubmit = (e) => {
    e.preventDefault();
    if (delInput.value.trim() !== accounts.displayName(user)) return; // the disabled button can be bypassed with Enter
    stats = null; // no more stats writes for a deleted account
    if (!wipeUser() || !accounts.remove(user)) {
      document.getElementById("del-msg").textContent = "Could not delete the account. Is storage disabled?";
      return;
    }
    setUser("");
    location.reload(); // back to the register screen
  };

  const saved = load();
  let pick;
  // Start erases the save, so ask first and show the title again on No.
  do pick = await ui.showTitle(!!saved);
  while (pick === "start" && saved && !confirm("Start a new game? Your saved progress will be erased."));
  if (pick === "continue" && saved) {
    game = createGame(data, saved);
    flow = makeFlow();
    audio.play("bgm", "Town3"); // the village starts here; rooms keep it, the boss fight swaps it
  } else {
    clear();
    game = createGame(data);
    flow = makeFlow();
    onChange();
    await flow.intro(); // the intro data starts Town3 itself
  }
  onChange();
  if (startAt !== 2) {
    const d = doors.find((x) => x.map === startAt && x.y === Math.max(...doors.filter((y) => y.map === startAt).map((y) => y.y)));
    enter(startAt, d.x, d.y - 1); // the exit door's front cell
  }
  refreshSeal();
  playing = true;
  document.getElementById("radar-box").hidden = false;
  syncPause(); // shows the menu: the first click on Resume locks the pointer
}

start().catch((e) => {
  console.error(e);
  const msg = `Could not start: ${e.message}. Serve the folder over http, not file://.`;
  document.getElementById("title").hidden = false;
  document.getElementById("title-msg").textContent = msg;
});
