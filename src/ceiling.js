import * as THREE from "three";
import { CELL } from "./grid.js";
import { WALL_H } from "./rooms.js";

// Ceilings for the rooms. plank: a planked ceiling under timber beams (a coffered grid of beams when style.coffer), vault: a stone barrel vault with
// ribs, gothic: a taller pointed vault in black stone. The arch spans the shorter way across the room, so the rise stays in proportion.
// Returns ceilY(x, z), the height of the ceiling at a point, for things that hang from it (chandelier chains, pillars).
// Canvas textures, so call it in the browser only.
const texCache = new Map();
function rng(seed) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
// A 256 px tile: planks (rows of boards with grain and seams) or stone (courses of blocks with mortar), in the shade of `hex`.
function texture(kind, hex) {
  const key = `${kind}${hex}`;
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  const r = rng(hex);
  const base = new THREE.Color(hex).multiplyScalar(1.5);
  const shade = (k) => `#${base.clone().multiplyScalar(k).getHexString()}`;
  g.fillStyle = shade(0.6);
  g.fillRect(0, 0, 256, 256);
  if (kind === "plank") {
    for (let row = 0; row < 4; row++) {
      const y = row * 64;
      g.fillStyle = shade(0.85 + r() * 0.3);
      g.fillRect(0, y + 1, 256, 62);
      for (let i = 0; i < 16; i++) { // grain
        g.strokeStyle = `rgba(0,0,0,${0.05 + r() * 0.07})`;
        g.beginPath();
        const gy = y + 4 + r() * 56;
        g.moveTo(0, gy);
        g.bezierCurveTo(80, gy + r() * 6 - 3, 170, gy + r() * 6 - 3, 256, gy);
        g.stroke();
      }
      const cut = r() * 200 + 20; // where a board ends in this row
      g.fillStyle = "rgba(0,0,0,0.5)";
      g.fillRect(cut, y, 2, 64);
    }
  } else {
    for (let row = 0; row < 4; row++) {
      let x = -r() * 60;
      const y = row * 64;
      while (x < 256) {
        const w = 70 + r() * 50;
        g.fillStyle = shade(0.8 + r() * 0.4);
        g.fillRect(x + 2, y + 2, w - 4, 60);
        x += w;
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

// Height of the arch above the springing line for t in [-1, 1] across the room, times rise. Round for a vault, pointed for gothic.
const profile = (kind, t) => (kind === "gothic" ? (1 - Math.abs(t)) ** 0.7 : Math.sqrt(Math.max(0, 1 - t * t)));

export function buildCeiling(group, style, b) {
  const x0 = b.x0 * CELL, x1 = (b.x1 + 1) * CELL, z0 = b.y0 * CELL, z1 = (b.y1 + 1) * CELL;
  const W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const kind = style.ceilKind ?? "plank";
  const rib = new THREE.MeshLambertMaterial({ color: style.beam });
  const bar = (w, h, d, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), rib);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    group.add(m);
    return m;
  };

  if (kind === "plank") {
    const map = texture("plank", style.ceil).clone();
    map.needsUpdate = true;
    map.repeat.set(W / 4, D / 4);
    const flat = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshLambertMaterial({ map }));
    flat.rotation.x = Math.PI / 2; // faces down
    flat.position.set(cx, WALL_H, cz);
    group.add(flat);
    // Main beams across, with a diamond corbel under each end. A coffered room gets a second set the other way, so the planks sit in recessed panels.
    for (let y = b.y0 + 1; y <= b.y1; y += 2) {
      const z = (y + 0.5) * CELL;
      bar(W, 0.3, 0.36, cx, WALL_H - 0.15, z);
      for (const x of [x0 + 0.3, x1 - 0.3]) bar(0.3, 0.3, 0.36, x, WALL_H - 0.5, z).rotation.z = Math.PI / 4;
    }
    if (style.coffer) for (let x = b.x0 + 1; x <= b.x1; x += 2) bar(0.3, 0.26, D, (x + 0.5) * CELL, WALL_H - 0.13, cz);
    return () => WALL_H;
  }

  const gothic = kind === "gothic";
  const acrossX = W <= D; // the arch spans x, the vault runs north to south
  const S = acrossX ? W : D, L = acrossX ? D : W, R = S / 2;
  const rise = gothic ? Math.min(2.4, Math.max(1.6, S * 0.15)) : Math.min(2, Math.max(1.2, S * 0.09));
  const lo = acrossX ? z0 : x0; // where the vault starts along its length
  const mid = acrossX ? cx : cz;
  const world = (t, along, h) => (acrossX ? new THREE.Vector3(mid + t * R, WALL_H + h, along) : new THREE.Vector3(along, WALL_H + h, mid + t * R));

  // The vault surface, a grid across the arch and along the room.
  const nu = 40, nl = Math.max(1, Math.round(L / CELL));
  const pos = [], uv = [], idx = [];
  let arc = 0, prev = null;
  for (let i = 0; i <= nu; i++) {
    const t = -1 + (2 * i) / nu;
    const p = world(t, lo, rise * profile(kind, t));
    arc += prev ? p.distanceTo(prev) : 0;
    prev = p;
    for (let j = 0; j <= nl; j++) {
      const q = world(t, lo + (L * j) / nl, rise * profile(kind, t));
      pos.push(q.x, q.y, q.z);
      uv.push(arc / 4, (L * j) / nl / 4);
    }
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nl; j++) {
    const a = i * (nl + 1) + j, c = (i + 1) * (nl + 1) + j;
    idx.push(a, c, a + 1, c, c + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const map = texture("stone", style.ceil);
  group.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide })));

  // Ribs: a tube along the arch at every second cell, and a ridge rib along the top of a pointed vault.
  const arch = [];
  for (let i = 0; i <= 24; i++) arch.push(-1 + (2 * i) / 24);
  for (let al = lo + CELL * 1.5; al < lo + L; al += CELL * 2) {
    const curve = new THREE.CatmullRomCurve3(arch.map((t) => world(t, al, rise * profile(kind, t) - 0.05)));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 32, gothic ? 0.2 : 0.17, 6), rib));
  }
  if (gothic) {
    const ridge = new THREE.CatmullRomCurve3([world(0, lo, rise - 0.05), world(0, lo + L, rise - 0.05)]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(ridge, 2, 0.16, 6), rib));
  }

  // The wall at each end of the vault is a half moon above the wall pieces: fill it with stone.
  const shape = new THREE.Shape();
  shape.moveTo(-R, 0);
  arch.forEach((t) => shape.lineTo(t * R, rise * profile(kind, t)));
  shape.lineTo(R, 0);
  const capMap = map.clone();
  capMap.needsUpdate = true;
  capMap.repeat.set(0.25, 0.25);
  const capMat = new THREE.MeshLambertMaterial({ map: capMap, color: style.wallTint ?? 0xffffff, side: THREE.DoubleSide });
  const ends = acrossX
    ? [[cx, z0 + 0.1, 0], [cx, z1 - 0.1, Math.PI]]
    : [[x0 + 0.1, cz, Math.PI / 2], [x1 - 0.1, cz, -Math.PI / 2]];
  for (const [x, z, ry] of ends) {
    const cap = new THREE.Mesh(new THREE.ShapeGeometry(shape), capMat);
    cap.position.set(x, WALL_H, z);
    cap.rotation.y = ry;
    group.add(cap);
  }

  return (x, z) => {
    const t = Math.max(-1, Math.min(1, ((acrossX ? x : z) - mid) / R));
    return WALL_H + rise * profile(kind, t);
  };
}
