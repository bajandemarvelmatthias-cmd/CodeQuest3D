import * as THREE from "three";
import { CELL } from "./grid.js";
import { WALL_H } from "./rooms.js";

// Hand built set dressing for the rooms: hearths, a forge, braziers, iron cages, a dais, bones. Props named "@Name" in ROOM_PROPS.
// Each builder gets (p, x, z, ctx): the prop, its position (x, z in meters, a north wall piece sits at the room's top edge), and ctx = { group, light, anims, put, wallZ }.
// light(color, intensity, range, x, y, z) adds a flickering point light, anims gets a function of time.
const lam = new Map();
const mat = (c) => lam.get(c) ?? (lam.set(c, new THREE.MeshLambertMaterial({ color: c })), lam.get(c));
const glow = new Map();
const hot = (c) => glow.get(c) ?? (glow.set(c, new THREE.MeshBasicMaterial({ color: c })), glow.get(c));
const box = (w, h, d, c, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c));
  m.position.set(x, y, z);
  return m;
};
const cyl = (r, h, c, x, y, z, seg = 8) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat(c));
  m.position.set(x, y, z);
  return m;
};

// Two cones, an orange one and a yellow core, that sway like a flame.
function flame(g, x, y, z, s, anims) {
  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.28 * s, 0.7 * s, 6), hot(0xff6a18));
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.15 * s, 0.45 * s, 6), hot(0xffd060));
  outer.position.set(x, y + 0.35 * s, z);
  core.position.set(x, y + 0.23 * s, z);
  g.add(outer, core);
  const ph = x * 3 + z;
  anims.push((t) => {
    outer.scale.y = 1 + 0.18 * Math.sin(t * 11 + ph);
    core.scale.y = 1 + 0.25 * Math.sin(t * 14 + ph);
    outer.rotation.y = t * 2;
  });
}

// A fireplace in the north wall, two cells wide: stone jambs, lintel, a chimney breast to the ceiling, a timber mantel and logs on fire.
// forge: darker stone, bigger fire and no candles on the mantel.
function hearth(forge) {
  return (p, x, z, { group, light, anims, put, wallZ }) => {
    const g = new THREE.Group();
    g.position.set(x, 0, wallZ);
    const st = forge ? 0x4d4844 : 0x7a736b;
    g.add(box(0.55, 2.0, 0.8, st, -1.45, 1.0, 0.4), box(0.55, 2.0, 0.8, st, 1.45, 1.0, 0.4));
    g.add(box(3.5, 0.45, 0.85, st, 0, 2.225, 0.42));
    g.add(box(2.8, WALL_H - 2.45, 0.6, st, 0, (2.45 + WALL_H) / 2, 0.3));
    g.add(box(2.4, 2.0, 0.12, 0x0d0b0a, 0, 1.0, 0.06));
    g.add(box(3.4, 0.1, 1.1, 0x3a3633, 0, 0.05, 0.55));
    g.add(box(3.9, 0.12, 1.0, 0x4a3020, 0, 2.51, 0.5)); // mantel
    const s = forge ? 1.8 : 1.4;
    for (const [lz, rz] of [[0.45, 0], [0.25, 0.25]]) {
      const log = cyl(0.1, 1.2, 0x3a2412, 0, 0.2, lz);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = rz;
      g.add(log);
    }
    if (forge) {
      const coals = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.05, 0.7), hot(0xff4410));
      coals.position.set(0, 0.13, 0.4);
      g.add(coals);
    }
    flame(g, 0, 0.15, 0.4, s, anims);
    if (forge) flame(g, 0.6, 0.15, 0.45, s * 0.7, anims);
    group.add(g);
    if (!forge) {
      put("props/Candle_1", x - 1.3, 2.57, wallZ + 0.5);
      put("props/Chalice", x + 1.3, 2.57, wallZ + 0.5);
    }
    light(forge ? 0xff6a20 : 0xff8a30, forge ? 34 : 26, 12, x, 0.9, wallZ + 0.8);
  };
}

// An iron bowl of coals on three legs.
function brazier(p, x, z, { group, light, anims }) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.2, 0.3, 10), mat(0x2b2b30));
  bowl.position.y = 0.95;
  g.add(bowl);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const leg = cyl(0.03, 0.95, 0x2b2b30, Math.cos(a) * 0.22, 0.47, Math.sin(a) * 0.22);
    leg.rotation.set(Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.15);
    g.add(leg);
  }
  const coals = new THREE.Mesh(new THREE.CircleGeometry(0.34, 10), hot(0xc03810));
  coals.rotation.x = -Math.PI / 2;
  coals.position.y = 1.1;
  g.add(coals);
  flame(g, 0, 1.1, 0, 1, anims);
  group.add(g);
  light(0xff8a30, 12, 9, x, 1.6, z);
}

// An iron cage on a span of cells: bars all round, three rails.
function bars(p, x, z) {
  const [w, d] = p.span ?? [1, 1];
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const W = w * CELL - 0.3;
  const D = d * CELL - 0.3;
  const post = (px, pz) => g.add(cyl(0.03, 2.7, 0x2b2b30, px, 1.35, pz, 6));
  for (let px = -W / 2; px <= W / 2 + 0.01; px += W / Math.round(W / 0.22)) { post(px, -D / 2); post(px, D / 2); }
  for (let pz = -D / 2; pz <= D / 2 + 0.01; pz += D / Math.round(D / 0.22)) { post(-W / 2, pz); post(W / 2, pz); }
  for (const y of [0.25, 1.4, 2.65]) {
    g.add(box(W, 0.06, 0.06, 0x2b2b30, 0, y, -D / 2), box(W, 0.06, 0.06, 0x2b2b30, 0, y, D / 2));
    g.add(box(0.06, 0.06, D, 0x2b2b30, -W / 2, y, 0), box(0.06, 0.06, D, 0x2b2b30, W / 2, y, 0));
  }
  return g;
}

// A low stone platform under the throne. Two steps, 7 cm each: low enough to walk across with no stair logic.
function dais(p, x, z) {
  const [w, d] = p.span ?? [1, 1];
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.add(box(w * CELL, 0.04, d * CELL, 0x2a2224, 0, 0.02, 0), box(w * CELL - 0.5, 0.07, d * CELL - 0.5, 0x3a3034, 0, 0.035, 0));
  return g;
}

// A skull and a few bones on the floor, laid out the same every run.
function bones(p, x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const k = (p.cx * 31 + p.cy * 17) % 7;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), mat(0xd8d0b8));
  skull.position.set(0.2 - k * 0.05, 0.1, 0.1);
  g.add(skull, box(0.1, 0.07, 0.09, 0xd8d0b8, 0.2 - k * 0.05, 0.05, 0.2));
  for (let i = 0; i < 4; i++) {
    const bone = cyl(0.025, 0.4 + (i % 2) * 0.15, 0xd8d0b8, -0.3 + i * 0.18, 0.03, -0.25 + ((i + k) % 3) * 0.2, 5);
    bone.rotation.set(Math.PI / 2, 0, ((i + k) * 1.3) % 3);
    g.add(bone);
  }
  return g;
}

export const SPECIAL = {
  "@Hearth": hearth(false),
  "@Forge": hearth(true),
  "@Brazier": brazier,
  "@Bars": (p, x, z, { group }) => group.add(bars(p, x, z)),
  "@Dais": (p, x, z, { group }) => group.add(dais(p, x, z)),
  "@Bones": (p, x, z, { group }) => group.add(bones(p, x, z)),
};
