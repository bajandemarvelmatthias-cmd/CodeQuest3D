import * as THREE from "three";
import { CELL, cellCenter, frontPlacement, doorProps, SCENERY, PROP_HEIGHT, NPC_MODEL, LAMPS, TREE_MODELS, treeSpots, PATH_HUBS } from "./grid.js";
import { makeTerrain, pathCells, doorRects } from "./terrain.js";
import { buildLand } from "./land.js";
import { buildAbsurd } from "./absurd.js";
import { glowTexture } from "./sky.js";

const BUILDING_SCALE = 2.0; // models are about 2 m wide, cells are 2 m. Tune by eye.
// Door target map id to building model. Mill, Stable and House_4 are unused for now.
export const BUILDING = { 1: "House_1", 3: "Inn", 4: "Bell_Tower", 6: "House_3", 7: "Blacksmith", 8: "House_2", 9: "Sawmill" };
export const NPC_HEIGHT = 1.75;

// What each npc is doing while the player is away. The models are single meshes with no skeleton, so every motion is the whole body
// pivoting on its feet: breathing, a weight shift now and then, and a trade gesture (hammering, wiping the bar, scanning the horizon).
const NPC_MOTION = { "2:19": "guard", "2:20": "wizard", "2:21": "ranger", "2:22": "monk", "3:6": "innkeeper", "4:7": "wizard", "6:5": "barkeep", "7:3": "smith", "8:3": "elder", "9:3": "merchant" };
// Gold halo for a quest that is waiting: npcs and village doors glow while their quest is pending. One shared texture, made on first use.
let goldTex;
const goldHalo = (size) => {
  goldTex ??= glowTexture("rgba(255,200,70,0.95)", "rgba(255,160,20,0)");
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: goldTex, fog: false, depthWrite: false, blending: THREE.AdditiveBlending, transparent: true, opacity: 0 }));
  s.scale.setScalar(size);
  s.visible = false;
  return s;
};
// Eases `v` toward 1 or 0 and returns the new value. k is how fast.
const ease = (v, on, dt, k = 3) => v + ((on ? 1 : 0) - v) * (1 - Math.exp(-dt * k));
const LOOK_R = 7; // meters: inside this an npc notices the player, turns to face them and stops what they were doing
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// Gesture per kind at time t: { rx: lean forward, rz: lean sideways, ry: turn, dy: lift in meters }. a is the attention (0 busy, 1 watching the player).
const GESTURE = {
  guard: () => ({}),
  wizard: (t, p) => ({ ry: 0.18 * Math.sin(t * 0.3 + p), rz: 0.012 * Math.sin(t * 0.7 + p) }), // strokes the beard, surveys the room
  ranger: (t, p) => ({ ry: 0.55 * Math.sin(t * 0.4 + p) * Math.sin(t * 0.13 + p), rx: 0.01 }), // scans the horizon
  monk: (t, p) => ({ rx: 0.02 * Math.sin(t * 0.9 + p), dy: 0.012 * Math.sin(t * 0.9 + p) }), // slow deep breaths
  innkeeper: (t, p) => ({ rx: 0.04 * Math.max(0, Math.sin(t * 0.8 + p)), ry: 0.1 * Math.sin(t * 0.35 + p) }), // a welcoming nod to the room
  barkeep: (t, p) => ({ rz: 0.05 * Math.sin(t * 2.2 + p), ry: 0.07 * Math.sin(t * 1.1 + p), rx: 0.04 }), // wipes the counter
  smith: (t) => { const u = (t % 1.3) / 1.3; const s = Math.max(0, Math.sin(u * Math.PI * 2)); return { rx: 0.06 + 0.12 * s * s, rz: 0.015 * Math.sin(u * Math.PI * 2) }; }, // hammer strokes
  elder: (t, p) => ({ rx: 0.06, ry: 0.08 * Math.sin(t * 0.25 + p), rz: 0.01 * Math.sin(t * 0.5 + p) }), // stoops, leans on the cane
  merchant: (t, p) => ({ rx: 0.03 * Math.sin(t * 3 + p), dy: 0.008 * Math.abs(Math.sin(t * 3 + p)) }), // rubs his hands
};

// Returns an update (t, at) that animates model c, whose home yaw is `home`, standing at (x, z) at scale s. at is the player ({ x, z }) or undefined.
// Breathing is a scale change, so the feet stay put.
function animateNpc(c, home, x, z, kind, phase, s) {
  c.rotation.order = "YXZ"; // yaw first, then lean in the model's own frame
  const base = c.position.y;
  const gesture = GESTURE[kind] ?? (() => ({}));
  let yaw = home;
  let attn = 0;
  let last = 0;
  return (t, at) => {
    const dt = Math.min(0.1, Math.max(0, t - last));
    last = t;
    let want = home;
    let near = 0;
    if (at) {
      const dx = at.x - x, dz = at.z - z;
      if (dx * dx + dz * dz < LOOK_R * LOOK_R) {
        near = 1;
        want = home + Math.max(-1.8, Math.min(1.8, wrap(Math.atan2(dx, dz) - home))); // never quite turns his back on the room
      }
    }
    attn += (near - attn) * (1 - Math.exp(-dt * 2.5)); // takes a moment to notice, a moment to go back to work
    yaw += wrap(want - yaw) * (1 - Math.exp(-dt * 4));
    const g = gesture(t, phase);
    const busy = 1 - 0.75 * attn;
    const breath = Math.sin(t * 1.6 + phase);
    const shift = Math.sin(t * 0.37 + phase) * Math.sin(t * 0.23 + phase * 2); // weight moves from one foot to the other
    c.rotation.y = yaw + (g.ry ?? 0) * busy;
    c.rotation.x = (g.rx ?? 0) * busy;
    c.rotation.z = (g.rz ?? 0) * busy + shift * 0.022;
    c.position.y = base + (g.dy ?? 0) * busy;
    c.scale.set(s * (1 - 0.004 * breath), s * (1 + 0.012 * breath), s * (1 - 0.004 * breath)); // chest rises and falls
  };
}
const YAW = { 2: 0, 4: -Math.PI / 2, 6: Math.PI / 2, 8: Math.PI }; // RPG Maker dir to yaw. Models face +z (south) by default, a guess until seen.
export const MODEL_NAMES = [...new Set([...Object.values(BUILDING), ...SCENERY.map((s) => s.name), "Barrel", "Crate", ...Object.values(NPC_MODEL).map((v) => v[0]), "Dragon", ...TREE_MODELS, "props/Torch_Metal"])];

// Floating name above a door or an npc. shortcut: one canvas texture per label, fine for about 20 labels.
function label(text, w = 3, h = 0.56, color = "#e8d5a3") {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 96;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(26,18,8,0.9)";
  g.fillRect(0, 0, 512, 96);
  g.fillStyle = color;
  g.font = "bold 44px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 256, 50, 490);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
  s.scale.set(w, h, 1);
  return s;
}

// A character model on each npc cell, tinted, facing its RPG Maker direction, with an invisible cylinder as the interact target
// (a visible one when the model is missing). Adds to `group`, `boxes` and, through `add`, the interactables.
// Returns idle bob functions to call with seconds. Shared by the village and the rooms.
export function placeNpcs(list, models, group, add, boxes, ground = () => 0) {
  const bobbers = [];
  bobbers.parts = new Map(); // npc id to { mesh, model, box }, so the village can move the bridge guard aside
  for (const n of list) {
    const [model, tint, height = NPC_HEIGHT, boost = 1, evil = false] = NPC_MODEL[n.id] || [];
    const built = model && models.has(model);
    const x = cellCenter(n.x);
    const z = cellCenter(n.y);
    const r = Math.max(0.4, height / 4); // a dragon is wider than a villager
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, height), new THREE.MeshLambertMaterial({ color: 0xe0a030 }));
    const gy = ground(x, z);
    m.position.set(x, gy + height / 2, z);
    m.visible = !built;
    add(m, { kind: "npc", id: n.id, label: `Talk to ${n.name}` });
    const box = { x, z, hx: r, hz: r, id: n.id };
    boxes.push(box);
    const tag = label(n.name, 1.8, 0.34, evil ? "#ff5a48" : undefined);
    tag.position.set(x, gy + height + 0.35, z);
    group.add(tag);
    bobbers.parts.set(n.id, { mesh: m, model: null, box, tag });
    if (!built) continue;
    const c = models.make(model);
    const b = models.box(model);
    const s = height / (b.maxY - b.minY);
    c.scale.setScalar(s);
    c.position.set(x, gy - b.minY * s, z);
    bobbers.parts.get(n.id).model = c;
    c.rotation.y = YAW[n.sprite?.dir] ?? 0;
    const mats = []; // this npc's own materials, lit gold while a quest is pending
    c.traverse((o) => {
      if (!o.isMesh) return;
      // clone so npcs sharing a model keep their own tint. A character with a weapon has an array of materials.
      // Textured materials take the tint as a multiplier. Plain colored ones (the dragon) are brightened instead, the pack's colors are very dark.
      const tinted = (m) => {
        const c2 = m.clone();
        if (m.map) c2.color = new THREE.Color(tint);
        else c2.color.multiplyScalar(boost);
        if (evil) {
          c2.color.multiply(new THREE.Color(1.8, 0.45, 0.45)); // blood red
          c2.emissive.setHex(0x6a0a08); // glows in the dark
        } else mats.push(c2);
        return c2;
      };
      o.material = Array.isArray(o.material) ? o.material.map(tinted) : tinted(o.material);
    });
    group.add(c);
    const base = c.position.y;
    const phase = n.x * 1.7 + n.y;
    if (!evil) {
      const anim = animateNpc(c, c.rotation.y, x, z, NPC_MOTION[n.id], phase, s);
      const aura = goldHalo(height * 1.7);
      aura.position.set(x, gy + height * 0.55, z);
      group.add(aura);
      let pend = 0;
      let last = 0;
      bobbers.push((t, at, pending) => {
        anim(t, at);
        pend = ease(pend, pending?.npcs?.has(n.id), Math.min(0.1, Math.max(0, t - last)));
        last = t;
        const pulse = 0.65 + 0.35 * Math.sin(t * 2.4 + phase);
        aura.visible = pend > 0.01;
        aura.material.opacity = pend * (0.4 + 0.4 * pulse);
        for (const m of mats) m.emissive.setRGB(0.4 * pend * pulse, 0.28 * pend * pulse, 0.03 * pend * pulse);
      });
      continue;
    }
    // Evil: hovers, sways, a red aura and a flickering red light. The tag floats higher with him.
    const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture("rgba(255,50,30,0.85)", "rgba(255,0,0,0)"), depthWrite: false, blending: THREE.AdditiveBlending, transparent: true }));
    aura.scale.setScalar(height * 1.7);
    aura.position.set(x, gy + height * 0.55, z);
    const glow = new THREE.PointLight(0xff2a18, 8, 12, 1.5);
    glow.position.set(x, gy + height * 0.6, z + 0.5);
    group.add(aura, glow);
    const tagY = tag.position.y;
    const turn = animateNpc(c, c.rotation.y, x, z, "guard", phase, s); // watches the player, breathes slowly
    bobbers.push((t, at) => {
      turn(t, at);
      const hover = 0.3 + Math.sin(t * 1.4 + phase) * 0.12;
      c.position.y = base + hover;
      c.rotation.z += Math.sin(t * 0.9 + phase) * 0.05;
      aura.position.y = gy + height * 0.55 + hover;
      tag.position.y = tagY + hover;
      const flick = 0.75 + 0.25 * Math.sin(t * 9) * Math.sin(t * 4.3);
      glow.intensity = 8 * flick;
      aura.material.opacity = 0.55 + 0.35 * flick;
    });
  }
  return bobbers;
}

// Village: rolling terrain with grass, paths and a bridge, models for buildings and props, real lights on lamps and the bonfire.
// `models` comes from loadModels. A missing model leaves the gray box, so the game still plays.
// Returns what the player and the interact ray need: group, interactables, boxes, ground(x, z), update(t, { lampI, wind }), setGuardOpen(open).
export function buildVillage(grid, doors, npcs, mapName, models) {
  const group = new THREE.Group();
  const interactables = [];
  const boxes = [];
  const add = (mesh, userData) => {
    mesh.userData = userData;
    group.add(mesh);
    interactables.push(mesh);
  };

  const villageDoors = doors.filter((d) => d.map === 2);
  const doorGlows = []; // { key: "cx,cy", halo, pend } for the doors whose building has a pending quest
  // Buildings go first: they stand on flat ground at y = 0 and their footprints tell the terrain where to stay flat.
  for (const d of villageDoors) {
    const to = d.pages.find((p) => p.to)?.to;
    if (!to) continue;
    const name = BUILDING[to.map];
    const built = name && models.has(name);
    // The marker is what the interact ray hits. It is only visible when there is no building model.
    const m = new THREE.Mesh(new THREE.BoxGeometry(CELL * 0.7, 2.2, CELL + 0.1), new THREE.MeshLambertMaterial({ color: 0x5a3b1f }));
    m.position.set(cellCenter(d.x), 1.1, cellCenter(d.y) + 0.05);
    m.visible = !built;
    add(m, { kind: "door", door: d, to, label: `Enter ${mapName(to.map)}` });
    if (built) {
      const b = models.make(name);
      const p = frontPlacement(d, models.box(name), BUILDING_SCALE);
      b.scale.setScalar(BUILDING_SCALE);
      b.position.set(p.x, 0, p.z); // shortcut: assumes the model's front faces south (+z). If a door faces the wrong way, set a yaw per building here.
      b.rotation.z = (((d.x * 7 + d.y) % 5) - 2) * 0.02; // houses lean a little
      b.userData.building = true;
      group.add(b);
    }
    const sign = label(mapName(to.map));
    sign.position.set(cellCenter(d.x), 3.4, (d.y + 1) * CELL + 0.2);
    group.add(sign);
    if (to.map !== 2) {
      const halo = goldHalo(5);
      halo.position.set(cellCenter(d.x), 1.5, (d.y + 1) * CELL + 0.4);
      group.add(halo);
      doorGlows.push({ key: `${d.x},${d.y}`, halo, pend: 0 });
    }
  }
  const spans = [];
  group.children.forEach((o) => o.userData.building && spans.push(new THREE.Box3().setFromObject(o).expandByScalar(0.8)));
  // Hills are walkable, so a building needs its own collider: its footprint, no longer the blocked cells under it.
  group.children.forEach((o) => {
    if (!o.userData.building) return;
    const f = new THREE.Box3().setFromObject(o);
    boxes.push({ x: (f.min.x + f.max.x) / 2, z: (f.min.z + f.max.z) / 2, hx: (f.max.x - f.min.x) / 2, hz: (f.max.z - f.min.z) / 2 });
  });
  const inBuilding = (x, z) => spans.some((b) => x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z);

  const zones = [...doorRects(villageDoors), ...spans.map((b) => ({ x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z }))];
  const terrain = makeTerrain(grid, zones);
  const land = buildLand(grid, terrain, pathCells(grid, villageDoors, PATH_HUBS), inBuilding);
  group.add(land.group);
  const { ground } = terrain;

  // Puts a model on the ground scaled to a height in meters, with a collision box of half width `half`.
  function prop(name, x, z, height, half, yaw = 0) {
    const m = models.make(name);
    const b = models.box(name);
    const s = height / (b.maxY - b.minY);
    m.scale.setScalar(s);
    m.position.set(x, ground(x, z) - b.minY * s, z);
    m.rotation.y = yaw;
    group.add(m);
    boxes.push({ x, z, hx: half, hz: half });
  }
  for (const s of SCENERY) if (models.has(s.name)) prop(s.name, cellCenter(s.cx), cellCenter(s.cy), s.h, s.name === "Well" ? 0.6 : 0.4, (s.cx * 5 + s.cy * 3) % 6);
  for (const p of doorProps(grid, villageDoors, npcs.filter((n) => n.map === 2))) if (models.has(p.name)) prop(p.name, p.x, p.z, PROP_HEIGHT[p.name], 0.3);

  // Trees on blocked cells, never inside a building, standing on the hills.
  for (const t of treeSpots(grid, inBuilding, ground))
    if (models.has(t.name)) {
      const m = models.make(t.name);
      const tall = Math.floor(t.yaw * 10) % 4 === 0; // every fourth tree is absurdly tall and thin
      m.scale.set(tall ? t.scale * 0.6 : t.scale, tall ? t.scale * 2.4 : t.scale, tall ? t.scale * 0.6 : t.scale);
      m.position.set(t.x, t.y - 0.05, t.z);
      m.rotation.y = t.yaw;
      group.add(m);
      boxes.push({ x: t.x, z: t.z, hx: 0.22, hz: 0.22 }); // hills can be climbed now, so trunks need a collider
    }

  // Lamp posts: a pole, a torch model, a glowing flame and a real point light that comes on as the day fades. The bonfire gets one too.
  const flame = new THREE.MeshBasicMaterial({ color: 0xffb040 });
  const pole = new THREE.MeshLambertMaterial({ color: 0x3a2c20 });
  const glows = []; // { light, fire, base } for update
  const haloTex = glowTexture("rgba(255,190,90,0.95)", "rgba(255,150,40,0)");
  const halo = (x, y, z, size) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, fog: false, depthWrite: false, blending: THREE.AdditiveBlending, transparent: true }));
    s.scale.setScalar(size);
    s.position.set(x, y, z);
    group.add(s);
    return s;
  };
  const lamp = (x, y, z, dist) => {
    const light = new THREE.PointLight(0xffa850, 0, dist, 2);
    light.position.set(x, y, z);
    group.add(light);
    return light;
  };
  for (const l of LAMPS) {
    const x = cellCenter(l.cx) + l.dx;
    const z = cellCenter(l.cy) + l.dz;
    const gy = ground(x, z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.2), pole);
    post.position.set(x, gy + 1.1, z);
    const fire = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), flame);
    fire.position.set(x, gy + 2.35, z);
    group.add(post, fire);
    if (models.has("props/Torch_Metal")) {
      const t = models.make("props/Torch_Metal");
      t.scale.setScalar(0.8);
      t.position.set(x, gy + 2.0, z);
      group.add(t);
    }
    boxes.push({ x, z, hx: 0.12, hz: 0.12 });
    glows.push({ light: lamp(x, gy + 2.5, z, 30), fire, halo: halo(x, gy + 2.35, z, 6), base: 40 });
  }
  const pit = SCENERY.find((s) => s.name === "Bonfire");
  if (pit) {
    const x = cellCenter(pit.cx);
    const z = cellCenter(pit.cy);
    const y = ground(x, z) + 0.8;
    glows.push({ light: lamp(x, y, z, 36), fire: null, halo: halo(x, y, z, 12), base: 60, always: 6 });
  }

  const bobbers = placeNpcs(npcs.filter((n) => n.map === 2), models, group, add, boxes, ground);

  // The bridge guard stands in the way until he lets the player pass. Then his collider goes and he steps aside.
  let guard = bobbers.parts.get("2:19");
  const home = guard && { x: guard.box.x, mx: guard.mesh.position.x, cx: guard.model?.position.x, tx: guard.tag.position.x };
  // `at` is the player ({ x, z }). The guard does not step back into the path while the player stands where he would.
  function setGuardOpen(open, at) {
    if (!guard) return;
    if (!open && at && Math.abs(at.x - home.x) < guard.box.hx + 0.6 && Math.abs(at.z - guard.box.z) < guard.box.hz + 0.6) return;
    const dx = open ? 1.2 : 0;
    guard.box.x = home.x + dx;
    guard.mesh.position.x = home.mx + dx;
    if (guard.model) guard.model.position.x = home.cx + dx;
    guard.tag.position.x = home.tx + dx;
    const i = boxes.indexOf(guard.box);
    if (open && i >= 0) boxes.splice(i, 1); // no collider: nothing stops the player at the bridge
    else if (!open && i < 0) boxes.push(guard.box);
  }

  // Shadows: everything casts and receives, except the ground (receives only), the grass and the water.
  group.traverse((o) => {
    if (!o.isMesh || o.userData.noShadow) return;
    o.castShadow = !o.userData.noCast;
    o.receiveShadow = true;
  });

  const odd = buildAbsurd(models, ground, { x: (grid.w * CELL) / 2, z: (grid.h * CELL) / 2 });
  group.add(odd.group); // added after the shadow pass: the strange things cast no shadows

  // Called every frame. t: seconds. lampI: 0 by day, 1 at night. wind: 0..1.
  let lastT = 0;
  const update = (t, { lampI = 0, wind = 0.3, player, pending } = {}) => {
    const dt = Math.min(0.1, Math.max(0, t - lastT));
    lastT = t;
    bobbers.forEach((f) => f(t, player, pending));
    for (const g of doorGlows) {
      g.pend = ease(g.pend, pending?.doors?.has(g.key), dt);
      g.halo.visible = g.pend > 0.01;
      g.halo.material.opacity = g.pend * (0.35 + 0.3 * (0.5 + 0.5 * Math.sin(t * 2.4 + g.halo.position.x)));
    }
    land.update(t, wind);
    odd.update(t);
    glows.forEach((g, i) => {
      const flick = 0.85 + 0.15 * Math.sin(t * 9 + i * 2.1) * Math.sin(t * 5.3 + i);
      g.light.intensity = (Math.max(lampI, g.always ? 0.25 : 0) * g.base + (g.always ?? 0)) * flick;
      if (g.fire) g.fire.scale.setScalar(0.8 + 0.4 * lampI);
      g.halo.material.opacity = Math.max(lampI, g.always ? 0.45 : 0.12) * flick; // glows are always faintly there, strong at night
    });
  };

  // Walking grid: hills (#) can be climbed, water and the map edge cannot. `grid` stays the map for the radar.
  const walk = { ...grid, solid: (cx, cy) => cx < 0 || cy < 0 || cx >= grid.w || cy >= grid.h || grid.rows[cy][cx] === "~" };
  return { group, interactables, boxes, update, ground, setGuardOpen, walk };
}
