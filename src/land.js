import * as THREE from "three";
import { CELL, cellCenter } from "./grid.js";
import { MARGIN, WATER_Y, BRIDGE_Y, noise } from "./terrain.js";
import { grainTexture } from "./grain.js";

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hash = (n) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
const GRASS = [new THREE.Color(0x4f7d3a), new THREE.Color(0x6a9a46), new THREE.Color(0x5a8a3c)];
const DIRT = new THREE.Color(0x8a6b45);
const SAND = new THREE.Color(0xb5a173);
const MUD = new THREE.Color(0x4d4636);
const ROCK = new THREE.Color(0x7d7a74);
const LILAC = new THREE.Color(0x8a62c8);
const TEAL = new THREE.Color(0x2fb3a8);
const tmp = new THREE.Color();

// Ground mesh with vertex colors (grass, dirt paths, sand on the banks, rock on the hill tops), water, bridge and grass tufts.
// terrain: from makeTerrain. paths: Set of "cx,cy" from pathCells. skip(x, z): true where grass must not grow (inside buildings).
// Returns { group, update(t, wind) }.
export function buildLand(grid, terrain, paths, skip = () => false) {
  const group = new THREE.Group();
  const SUB = 3; // vertices per cell side
  const cells = Math.max(grid.w, grid.h) + MARGIN * 2;
  const n = cells * SUB;
  const x0 = -MARGIN * CELL;
  const size = cells * CELL;

  const pathRects = [...paths].map((k) => {
    const [cx, cy] = k.split(",").map(Number);
    return [cx * CELL + 0.5, cy * CELL + 0.5, (cx + 1) * CELL - 0.5, (cy + 1) * CELL - 0.5];
  });
  const pathAmount = (x, z) => {
    let d = 9;
    for (const [ax, az, bx, bz] of pathRects) d = Math.min(d, Math.hypot(Math.max(ax - x, 0, x - bx), Math.max(az - z, 0, z - bz)));
    return 1 - smooth(0, 0.8, d + noise(x * 3, z * 3) * 0.25);
  };
  const kindAt = (x, z) => {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(z / CELL);
    return cx < 0 || cy < 0 || cx >= grid.w || cy >= grid.h ? "o" : grid.rows[cy][cx];
  };

  const ground = grainTexture(size / 1.5); // fine grain on the whole ground, one tile every 1.5 m
  const geo = new THREE.PlaneGeometry(size, size, n, n);
  geo.rotateX(-Math.PI / 2);
  geo.translate(x0 + size / 2, 0, x0 + size / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const dirtAt = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = terrain.height(x, z);
    pos.setY(i, y);
    const k = kindAt(x, z);
    tmp.copy(GRASS[Math.floor(((noise(x * 0.8, z * 0.8) + 1) / 2) * 2.99) % 3]);
    if (y < WATER_Y + 0.5) tmp.lerp(y < WATER_Y ? MUD : SAND, y < WATER_Y ? smooth(WATER_Y + 0.4, WATER_Y - 0.4, y) : smooth(WATER_Y + 0.5, WATER_Y + 0.1, y)); // wet bank, then river bed
    const patch = noise(x * 0.12 + 5, z * 0.12 - 3); // absurd meadows: lilac and teal patches
    if (patch > 0.4) tmp.lerp(LILAC, smooth(0.4, 0.8, patch) * 0.55);
    else if (patch < -0.45) tmp.lerp(TEAL, smooth(-0.45, -0.8, patch) * 0.55);
    if (y > 2.3) tmp.lerp(ROCK, smooth(2.3, 3.2, y) * 0.7); // bare hill tops
    const p = k === "." ? pathAmount(x, z) : 0;
    if (p > 0) tmp.lerp(DIRT, p * 0.95);
    dirtAt[i] = p;
    colors.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const land = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, map: ground, bumpMap: ground, bumpScale: 1.2 }));
  land.receiveShadow = true;
  land.userData.noShadow = true; // no shadows on the ground and grass at all
  group.add(land);

  const water = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), new THREE.MeshLambertMaterial({ color: 0x3a7ab0, transparent: true, opacity: 0.82 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set((grid.w * CELL) / 2, WATER_Y, (grid.h * CELL) / 2);
  water.userData.noShadow = true;
  group.add(water);

  group.add(buildBridge(grid));

  // Grass: one instanced mesh of tufts. Each tuft is a fan of tapered, curved blades (a wide root narrowing to a point), swaying in a vertex shader patch.
  const blade = new THREE.BufferGeometry();
  const v = [];
  const c = [];
  const SEGS = 3;
  const BLADES = 7;
  for (let b = 0; b < BLADES; b++) {
    const a = hash(b * 17 + 1) * Math.PI * 2; // direction the blade leans
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const px = -dz; // blade width runs across its lean
    const pz = dx;
    const hgt = 0.28 + hash(b * 29 + 3) * 0.3;
    const bend = 0.06 + hash(b * 41 + 7) * 0.14; // how far the tip curls over
    const ox = (hash(b * 53 + 11) - 0.5) * 0.22; // root spread inside the tuft
    const oz = (hash(b * 61 + 13) - 0.5) * 0.22;
    const ring = (i) => {
      const t = i / SEGS;
      const w = 0.032 * (1 - t * t); // tapers to a point
      const cx = ox + dx * bend * t * t;
      const cz = oz + dz * bend * t * t;
      return [cx - px * w, hgt * t - (i === 0 ? 0.06 : 0), cz - pz * w, cx + px * w, hgt * t - (i === 0 ? 0.06 : 0), cz + pz * w, t]; // the root dips below the ground so it never floats
    };
    const shade = (t) => c.push(0.28 + 0.5 * t, 0.42 + 0.5 * t, 0.2 + 0.3 * t);
    for (let i = 0; i < SEGS; i++) {
      const p = ring(i);
      const q = ring(i + 1);
      const last = i === SEGS - 1;
      if (last) {
        v.push(p[0], p[1], p[2], p[3], p[4], p[5], q[0], q[1], q[2]);
        shade(p[6]);
        shade(p[6]);
        shade(q[6]);
      } else {
        v.push(p[0], p[1], p[2], p[3], p[4], p[5], q[0], q[1], q[2], p[3], p[4], p[5], q[3], q[4], q[5], q[0], q[1], q[2]);
        shade(p[6]);
        shade(p[6]);
        shade(q[6]);
        shade(p[6]);
        shade(q[6]);
        shade(q[6]);
      }
    }
  }
  blade.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  blade.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
  blade.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(v.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); // normals straight up: soft, even lighting like real turf
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const shader = { uTime: { value: 0 }, uWind: { value: 0.3 } };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shader);
    s.vertexShader = s.vertexShader
      .replace("void main() {", "uniform float uTime;\nuniform float uWind;\nvoid main() {")
      .replace(
        "#include <begin_vertex>",
        `vec3 transformed = vec3(position);
        float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.9;
        float sway = (0.05 + uWind * 0.14) * position.y;
        transformed.x += sin(uTime * (1.4 + uWind * 2.0) + ph) * sway;
        transformed.z += cos(uTime * 1.1 + ph * 1.3) * sway * 0.7;`,
      );
  };
  const step = size / n;
  const vy = (col, row) => pos.getY(Math.min(n, Math.max(0, row)) * (n + 1) + Math.min(n, Math.max(0, col)));
  function meshY(x, z) {
    const fx = (x - x0) / step;
    const fz = (z - x0) / step;
    const col = Math.floor(fx);
    const row = Math.floor(fz);
    const u = fx - col;
    const t = fz - row;
    return vy(col, row) * (1 - u) * (1 - t) + vy(col + 1, row) * u * (1 - t) + vy(col, row + 1) * (1 - u) * t + vy(col + 1, row + 1) * u * t;
  }
  const spots = [];
  grid.rows.forEach((row, cy) =>
    [...row].forEach((ch, cx) => {
      if (ch === "~" || ch === "B") return;
      const count = ch === "#" ? 12 : 22;
      for (let i = 0; i < count; i++) {
        const seed = cx * 311 + cy * 977 + i * 31;
        const x = (cx + hash(seed)) * CELL;
        const z = (cy + hash(seed + 5)) * CELL;
        if (skip(x, z) || (ch === "." && dirtAt[nearestVertex(x, z)] > 0.25)) continue;
        const y = meshY(x, z); // the height of the drawn ground, not the terrain function, so tufts sit on the surface
        if (y < WATER_Y + 0.35 || y > 2.6) continue;
        spots.push([x, y, z, hash(seed + 9) * 6.28, 0.7 + hash(seed + 13) * 0.8]);
      }
    }),
  );
  function nearestVertex(x, z) {
    const col = Math.round((x - x0) / (size / n));
    const row = Math.round((z - x0) / (size / n));
    return row * (n + 1) + col;
  }
  const grass = new THREE.InstancedMesh(blade, mat, spots.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  spots.forEach(([x, y, z, yaw, s], i) => {
    m4.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, yaw), new THREE.Vector3(s, s, s));
    grass.setMatrixAt(i, m4);
    const odd = hash(i * 13); // some tufts are pink or blue
    if (odd > 0.94) tmp.setRGB(1.9, 0.5, 1.4);
    else if (odd > 0.88) tmp.setRGB(0.5, 1.1, 2);
    else tmp.setScalar(0.85 + hash(i * 7) * 0.3);
    grass.setColorAt(i, tmp);
  });
  grass.userData.noShadow = true; // shortcut: grass neither casts nor receives shadows, thousands of tufts would cost fps
  grass.frustumCulled = false; // the instances span the whole map
  group.add(grass);

  return { group, update: (t, wind) => { shader.uTime.value = t; shader.uWind.value = wind; } };
}

// The bridge over the B cells: planks, two rails, posts. shortcut: one bridge in a straight line, north to south or east to west.
function buildBridge(grid) {
  const g = new THREE.Group();
  const cells = [];
  grid.rows.forEach((row, cy) => [...row].forEach((ch, cx) => ch === "B" && cells.push([cx, cy])));
  if (!cells.length) return g;
  const xs = cells.map((c) => c[0]);
  const ys = cells.map((c) => c[1]);
  const alongZ = Math.max(...ys) - Math.min(...ys) >= Math.max(...xs) - Math.min(...xs);
  const len = alongZ ? (Math.max(...ys) - Math.min(...ys) + 1) * CELL + 0.8 : (Math.max(...xs) - Math.min(...xs) + 1) * CELL + 0.8;
  const cx = ((Math.min(...xs) + Math.max(...xs) + 1) / 2) * CELL;
  const cz = ((Math.min(...ys) + Math.max(...ys) + 1) / 2) * CELL;
  const wood = (hex) => new THREE.MeshLambertMaterial({ color: hex });
  const box = (w, h, d, x, y, z, hex) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood(hex));
    m.position.set(x, y, z);
    g.add(m);
  };
  const across = CELL * 0.9;
  const planks = Math.round(len / 0.36);
  for (let i = 0; i < planks; i++) {
    const t = -len / 2 + (i + 0.5) * (len / planks);
    const col = [0x8b5e34, 0x7d5430, 0x96683a][i % 3];
    alongZ ? box(across, 0.1, len / planks - 0.04, cx, BRIDGE_Y - 0.05, cz + t, col) : box(len / planks - 0.04, 0.1, across, cx + t, BRIDGE_Y - 0.05, cz, col);
  }
  for (const side of [-1, 1]) {
    const o = side * (across / 2 - 0.05);
    alongZ ? box(0.08, 0.08, len, cx + o, BRIDGE_Y + 0.95, cz, 0x5e3f22) : box(len, 0.08, 0.08, cx, BRIDGE_Y + 0.95, cz + o, 0x5e3f22);
    for (let i = 0; i <= 4; i++) {
      const t = -len / 2 + 0.1 + (i / 4) * (len - 0.2);
      alongZ ? box(0.12, 1.0, 0.12, cx + o, BRIDGE_Y + 0.45, cz + t, 0x4a3019) : box(0.12, 1.0, 0.12, cx + t, BRIDGE_Y + 0.45, cz + o, 0x4a3019);
    }
    for (const e of [-1, 1]) {
      const t = e * (len / 2 - 0.4);
      alongZ ? box(0.2, 1.4, 0.2, cx + o, BRIDGE_Y - 0.65, cz + t, 0x3e2815) : box(0.2, 1.4, 0.2, cx + t, BRIDGE_Y - 0.65, cz + o, 0x3e2815); // legs down to the river bed
    }
  }
  return g;
}
