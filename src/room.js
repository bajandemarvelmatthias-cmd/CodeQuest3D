import * as THREE from "three";
import { CELL, cellCenter } from "./grid.js";
import { placeNpcs } from "./world.js";
import { SPECIAL } from "./roomdeco.js";
import { buildCeiling } from "./ceiling.js";
import { ROOM_STYLE, ROOM_PROPS, roomProps, roomWalls, roomRugs, blockedCells, WALL_H, PIECE_H } from "./rooms.js";

const STAIRS = "rooms/Stair_Interior_Simple";
// Light a prop gives: [color, intensity, range, height above the prop's origin]. At most eight lights a room, the first props in the list win.
const LIGHT = {
  Chandelier: [0xffc880, 22, 11, -0.6],
  Torch_Metal: [0xff9040, 9, 8, 0.3],
  CandleStick_Stand: [0xffb060, 5, 6, 1.1],
};
const WALL_NAMES = ["Wall_Plaster_Door_Flat", "Wall_Plaster_Window_Wide_Flat", "Door_1_Flat", "Wall_BottomCover"];

// Every model the rooms may ask for, for loadModels. Bare names under rooms/ are the MegaKit pieces, props/ is the Fantasy Props kit.
export const ROOM_MODEL_NAMES = [
  ...new Set([
    ...Object.values(ROOM_STYLE).flatMap((s) => [s.floor, s.wall]),
    ...WALL_NAMES,
    "Stair_Interior_Simple",
  ].map((n) => `rooms/${n}`)),
  ...new Set(Object.values(ROOM_PROPS).flat().filter((p) => !p.name.startsWith("@")).map((p) => `props/${p.name}`)),
];

// Builds one interior from its floor bounds. Same return shape as buildVillage, plus `env` (light and sky) and `setSealed`.
// A model that fails to load is skipped: the room is still walkable, the walls then come from the cell grid only.
// shortcut: one clone per floor cell and wall piece (about 250 draw calls for the biggest room), merge or instance if 60 fps drops.
export function buildRoom(id, bounds, doors, npcs, models, mapName) {
  const style = ROOM_STYLE[id];
  const group = new THREE.Group();
  const interactables = [];
  const boxes = [];
  const lights = [];
  const anims = [];
  const light = (color, intensity, range, x, y, z) => {
    if (lights.length >= 8) return;
    const l = new THREE.PointLight(color, intensity, range, 2);
    l.position.set(x, y, z);
    l.userData.base = intensity;
    group.add(l);
    lights.push(l);
  };
  // Multiplies a model's colors by a tint, so the same plaster or brick reads cozy in one room and sooty in another. One clone per material and tint.
  const tinted = new Map();
  const tint = (obj, hex) => {
    if (hex == null) return;
    const one = (m) => {
      const k = `${m.uuid}${hex}`;
      if (!tinted.has(k)) tinted.set(k, Object.assign(m.clone(), { color: m.color.clone().multiply(new THREE.Color(hex)) }));
      return tinted.get(k);
    };
    obj.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material); });
  };
  const b = bounds;
  const add = (mesh, userData) => {
    mesh.userData = userData;
    group.add(mesh);
    interactables.push(mesh);
  };
  const put = (name, x, y, z, yaw = 0) => {
    if (!models.has(name)) return null;
    const m = models.make(name);
    m.position.set(x, y, z);
    m.rotation.y = yaw;
    group.add(m);
    return m;
  };

  const exits = doors.filter((d) => d.y === b.y1);
  const exitXs = new Set(exits.map((d) => d.x));
  for (let x = b.x0; x <= b.x1; x++) for (let y = b.y0; y <= b.y1; y++) { const f = put(`rooms/${style.floor}`, cellCenter(x), 0, cellCenter(y)); if (f) tint(f, style.floorTint); }

  // Walls. The pieces face +z, so a yaw turns the face into the room. The north piece is plain, the others turn to look inward.
  const wall = `rooms/${style.wall}`;
  const piece = (x, z, yaw, name = wall) => {
    const m = put(name, x, 0, z, yaw);
    m?.scale.set(1, WALL_H / PIECE_H, 1);
    if (m) tint(m, style.wallTint);
    const skirt = put("rooms/Wall_BottomCover", x, 0.12, z, yaw); // timber or stone skirting along the foot of the wall
    if (skirt) tint(skirt, style.wallTint);
    return m;
  };
  for (let x = b.x0; x <= b.x1; x++) {
    const win = style.wall === "Wall_Plaster_Straight" && (x - b.x0) % 3 === 1;
    piece(cellCenter(x), b.y0 * CELL, 0, win ? "rooms/Wall_Plaster_Window_Wide_Flat" : wall);
    if (exitXs.has(x)) {
      const g = new THREE.Group();
      if (models.has("rooms/Wall_Plaster_Door_Flat")) g.add(models.make("rooms/Wall_Plaster_Door_Flat"));
      if (models.has("rooms/Door_1_Flat")) {
        const leaf = models.make("rooms/Door_1_Flat");
        leaf.position.x = -0.51; // the leaf's hinge is at its edge, center it in the frame
        g.add(leaf);
      }
      tint(g, style.wallTint);
      g.scale.y = WALL_H / PIECE_H;
      g.position.set(cellCenter(x), 0, (b.y1 + 1) * CELL);
      g.rotation.y = Math.PI;
      group.add(g);
    } else piece(cellCenter(x), (b.y1 + 1) * CELL, Math.PI);
  }
  for (let y = b.y0; y <= b.y1; y++) {
    piece(b.x0 * CELL, cellCenter(y), Math.PI / 2);
    piece((b.x1 + 1) * CELL, cellCenter(y), -Math.PI / 2);
  }

  // Corner posts and a wall plate under the ceiling: timber framing in the homes, stone ribs in the halls.
  const wx0 = b.x0 * CELL, wx1 = (b.x1 + 1) * CELL, wz0 = b.y0 * CELL, wz1 = (b.y1 + 1) * CELL;
  const trim = new THREE.MeshLambertMaterial({ color: style.beam });
  const bar = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), trim); m.position.set(x, y, z); group.add(m); };
  for (const [x, z] of [[wx0 + 0.17, wz0 + 0.17], [wx1 - 0.17, wz0 + 0.17], [wx0 + 0.17, wz1 - 0.17], [wx1 - 0.17, wz1 - 0.17]]) bar(0.34, WALL_H, 0.34, x, WALL_H / 2, z);
  bar(wx1 - wx0, 0.24, 0.2, (wx0 + wx1) / 2, WALL_H - 0.12, wz0 + 0.19);
  bar(wx1 - wx0, 0.24, 0.2, (wx0 + wx1) / 2, WALL_H - 0.12, wz1 - 0.19);
  bar(0.2, 0.24, wz1 - wz0, wx0 + 0.19, WALL_H - 0.12, (wz0 + wz1) / 2);
  bar(0.2, 0.24, wz1 - wz0, wx1 - 0.19, WALL_H - 0.12, (wz0 + wz1) / 2);

  // The ceiling: planks under beams, or a stone vault with ribs. ceilY(x, z) is its height, for the chains and columns that reach it.
  const ceilY = buildCeiling(group, style, b);

  // Rugs: a border and a middle, flat on the floor.
  for (const r of roomRugs(id, b)) {
    const [w, d] = r.span;
    for (const [inset, color, y] of [[0, r.edge, 0.03], [0.18, r.color, 0.035]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w * CELL - inset * 2, d * CELL - inset * 2), new THREE.MeshLambertMaterial({ color }));
      m.rotation.x = -Math.PI / 2;
      m.position.set((r.cx + w / 2) * CELL, y, (r.cy + d / 2) * CELL);
      group.add(m);
    }
  }

  // Partition walls: two pieces back to back on each solid cell, a pillar (all four faces) when a partition is one cell long.
  const parts = roomWalls(id, b);
  const pillar = parts.length && parts.every((c, i) => parts.every((o, j) => i === j || Math.abs(o[0] - c[0]) + Math.abs(o[1] - c[1]) > 1));
  for (const [cx, cy] of parts) {
    const alongX = parts.some(([x, y]) => y === cy && Math.abs(x - cx) === 1) || !parts.some(([x, y]) => x === cx && Math.abs(y - cy) === 1);
    const yaws = pillar ? [0, Math.PI, Math.PI / 2, -Math.PI / 2] : alongX ? [0, Math.PI] : [Math.PI / 2, -Math.PI / 2];
    for (const yaw of yaws) piece(cellCenter(cx), cellCenter(cy), yaw);
    if (pillar) { // a stone base and capital so it reads as a column
      bar(0.95, 0.35, 0.95, cellCenter(cx), 0.175, cellCenter(cy));
      const top = ceilY(cellCenter(cx), cellCenter(cy));
      bar(0.6, top - WALL_H + 0.3, 0.6, cellCenter(cx), WALL_H - 0.3 + (top - WALL_H + 0.3) / 2, cellCenter(cy)); // the shaft runs up into the vault
      bar(0.95, 0.3, 0.95, cellCenter(cx), top - 0.15, cellCenter(cy));
    }
  }

  // Props. Hanging ones use their own y when given, otherwise they hang from the ceiling. A hanging prop with a y and a prop that faces a wall
  // on the edge of the room is pushed flat against that wall. "@Name" props are hand built in roomdeco.js.
  const ctx = { group, light, anims, put, wallZ: b.y0 * CELL };
  for (const p of roomProps(id, b)) {
    const [sx, sy] = p.span ?? [1, 1];
    const x = (p.cx + sx / 2) * CELL;
    const zc = (p.cy + sy / 2) * CELL;
    if (p.name.startsWith("@")) { SPECIAL[p.name]?.(p, x, zc, ctx); continue; }
    const name = `props/${p.name}`;
    if (!models.has(name)) continue;
    const box = models.box(name);
    const sc = p.scale ?? 1;
    const north = p.cy === b.y0;
    let yaw = p.yaw ?? 0;
    if (p.hang && p.y !== undefined && !north) yaw = p.cx === b.x0 ? Math.PI / 2 : p.cx + sx - 1 === b.x1 ? -Math.PI / 2 : yaw;
    let px = x;
    let z = zc;
    if (!p.on) {
      if (north && !yaw) z = b.y0 * CELL + 0.1 - box.minZ * sc; // back of the model against the north wall
      else if (p.cx === b.x0 && yaw === Math.PI / 2) px = b.x0 * CELL + 0.1 - box.minZ * sc;
      else if (p.cx + sx - 1 === b.x1 && yaw === -Math.PI / 2) px = (b.x1 + 1) * CELL - 0.1 + box.minZ * sc;
      else if (p.cy + sy - 1 === b.y1 && Math.abs(yaw) === Math.PI) z = (b.y1 + 1) * CELL - 0.1 + box.minZ * sc;
    }
    let y = -box.minY * sc;
    if (p.on) y += p.top ?? 0.81; // table top
    if (p.hang) y = p.y ?? WALL_H - box.maxY;
    put(name, px, y, z, yaw)?.scale.setScalar(sc);
    if (p.name === "Chandelier" && ceilY(px, z) > WALL_H + 0.05) { // under a vault the chandelier needs a longer chain
      const len = ceilY(px, z) - WALL_H;
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 5), new THREE.MeshLambertMaterial({ color: 0x2b2b30 }));
      chain.position.set(px, WALL_H + len / 2, z);
      group.add(chain);
    }
    const lit = p.glow ? [p.glow, 14, 8, 0.9] : LIGHT[p.name];
    if (lit) light(lit[0], lit[1], lit[2], px, y + lit[3], z + (p.name === "Torch_Metal" ? 0.45 : 0));
  }
  for (const [cx, cy] of blockedCells(roomProps(id, b))) boxes.push({ x: cellCenter(cx), z: cellCenter(cy), hx: CELL / 2 - 0.15, hz: CELL / 2 - 0.15 });

  // Doors: an invisible marker for the interact ray, like the village.
  for (const d of doors) {
    const to = d.pages.find((p) => p.to)?.to;
    const m = new THREE.Mesh(new THREE.BoxGeometry(CELL * 0.9, 2.2, CELL), new THREE.MeshBasicMaterial());
    m.visible = false;
    m.position.set(cellCenter(d.x), 1.1, cellCenter(d.y));
    add(m, { kind: "door", door: d, to, label: d.y === b.y1 ? `Go to ${mapName(to.map)}` : "Stairs" });
  }

  // Chief's House 1F: stairs at the three door cells, sealed by a glitch wall until the village is fixed.
  const inner = doors.filter((d) => d.y !== b.y1);
  const seal = new THREE.Group();
  if (inner.length) {
    const x = cellCenter(Math.round(inner.reduce((s, d) => s + d.x, 0) / inner.length));
    const base = (inner[0].y + 1) * CELL;
    put(STAIRS, x, 0, base);
    boxes.push({ x, z: base - 2.3, hx: 0.9, hz: 2.3 }); // the staircase body
    const glitch = new THREE.MeshBasicMaterial({ color: 0xb060ff, transparent: true, opacity: 0.5 });
    for (const d of inner) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(CELL * 0.95, 2.6, 0.3), glitch);
      w.position.set(cellCenter(d.x), 1.3, cellCenter(d.y) + 0.6);
      seal.add(w);
      boxes.push({ x: cellCenter(d.x), z: cellCenter(d.y) + 0.6, hx: CELL / 2, hz: 0.2 }); // never walk through, the door is used with E
    }
    group.add(seal);
  }

  const bobbers = placeNpcs(npcs, models, group, add, boxes);
  const update = (t, { player, pending } = {}) => {
    bobbers.forEach((f) => f(t, player, pending));
    anims.forEach((f) => f(t));
    lights.forEach((l, i) => (l.intensity = l.userData.base * (0.92 + 0.08 * Math.sin(t * 9 + i * 2.3) + 0.04 * Math.sin(t * 23 + i)))); // candle flicker
    seal.children.forEach((w, i) => (w.material.opacity = 0.35 + 0.15 * Math.sin(t * 3 + i)));
  };
  const setSealed = (on) => { seal.visible = on; };

  return { group, interactables, boxes, update, setSealed, env: style.env };
}
