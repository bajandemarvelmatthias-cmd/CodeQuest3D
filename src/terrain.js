// Pure terrain code. No three.js, so node can test it.
// Land is gently rolling, water cells sink into a river bed, blocked cells rise into hills (the old gray wall boxes).
// Hills fade out near building doors, so the houses always stand on flat ground at y = 0.
import { CELL } from "./grid.js";

export const MARGIN = 8; // cells of hills around the map, so the edge shows a horizon instead of a void
export const WATER_Y = -0.35;
export const BRIDGE_Y = 0.05;
const HILL = 3; // meters of hill height at most
const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Cheap smooth noise from sines. Same terrain every run.
export const noise = (x, z) => (Math.sin(x * 0.31 + Math.sin(z * 0.17) * 2) + Math.sin(z * 0.27 - x * 0.11 + 1.3) + Math.sin((x + z) * 0.53) * 0.5) / 2.5;

// Cell kind with the margin: outside the map copies the nearest edge cell, but land turns into hills so the player is fenced in.
function kindAt(grid, cx, cy) {
  const x = Math.min(grid.w - 1, Math.max(0, cx));
  const y = Math.min(grid.h - 1, Math.max(0, cy));
  const c = grid.rows[y][x];
  const out = x !== cx || y !== cy;
  if (c === "~" || (c === "B" && out)) return "~";
  if (c === "#" || out) return "#";
  return c === "B" ? "B" : ".";
}

// Flat zones: rectangles [{ x0, x1, z0, z1 }] in meters where buildings stand. The caller passes the real building footprints
// plus doorRects, the ground in front of and just behind each door.
export const doorRects = (doors) => doors.map((d) => ({ x0: (d.x - 1) * CELL, x1: (d.x + 2) * CELL, z0: (d.y - 1) * CELL, z1: (d.y + 2) * CELL }));
const zoneDist = (zs, x, z) => zs.reduce((m, r) => Math.min(m, Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1))), 99);

// Distance in meters from a point to the nearest cell of the wanted kind(s), searched up to `max` cells away.
function nearest(grid, x, z, kinds, max) {
  const cx = Math.floor(x / CELL);
  const cy = Math.floor(z / CELL);
  let best = 99;
  for (let i = cx - max; i <= cx + max; i++)
    for (let j = cy - max; j <= cy + max; j++) {
      if (!kinds.includes(kindAt(grid, i, j))) continue;
      const d = Math.hypot(Math.max(i * CELL - x, 0, x - (i + 1) * CELL), Math.max(j * CELL - z, 0, z - (j + 1) * CELL));
      if (d < best) best = d;
    }
  return best;
}

// Returns { height(x, z), ground(x, z) }. height is the surface, ground is where the player stands (the bridge deck over the river).
export function makeTerrain(grid, zones) {
  const w = grid.w * CELL;
  const h = grid.h * CELL;
  function height(x, z) {
    const kind = kindAt(grid, Math.floor(x / CELL), Math.floor(z / CELL));
    const calm = smooth(0, 5, zoneDist(zones, x, z)); // 0 at a building, 1 away from buildings
    let y = noise(x, z) * 0.22 * calm;
    if (kind === "~" || kind === "B") y -= 0.9 * smooth(0, 2.5, nearest(grid, x, z, ["."], 4)); // banks slope into the river
    else if (kind === "#") {
      // Every blocked cell is a visible mound at least 1 m high, so nothing is an invisible wall. Bigger blocks grow into hills.
      const d = nearest(grid, x, z, ["."], 6);
      y += calm * Math.max(HILL * smooth(0.5, 6, d), 1.5 * smooth(0, 1.2, d)) * (0.85 + 0.15 * noise(x * 1.7, z * 1.3));
    }
    const out = Math.hypot(Math.max(-x, 0, x - w), Math.max(-z, 0, z - h));
    return y - 4 * smooth(8, 16, out); // the margin sinks into the sea at its edge
  }
  const ground = (x, z) => (kindAt(grid, Math.floor(x / CELL), Math.floor(z / CELL)) === "B" ? BRIDGE_Y : Math.max(height(x, z), WATER_Y + 0.05));
  return { height, ground };
}

// Dirt paths: shortest walks over land cells from each door front to the hub cells. Returns a Set of "cx,cy".
// shortcut: breadth first search per door, fine for a 30 by 30 map and 7 doors.
export function pathCells(grid, doors, hubs) {
  const out = new Set();
  const free = (x, y) => !grid.solid(x, y);
  for (const start of [...doors.map((d) => [d.x, d.y + 1]), ...hubs.slice(1)])
    for (const goal of hubs) {
      const prev = new Map([[`${start}`, null]]);
      const q = [start];
      for (let i = 0; i < q.length && !prev.has(`${goal}`); i++)
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const n = [q[i][0] + dx, q[i][1] + dy];
          if (!free(...n) || prev.has(`${n}`)) continue;
          prev.set(`${n}`, q[i]);
          q.push(n);
        }
      for (let c = prev.has(`${goal}`) ? goal : null; c; c = prev.get(`${c}`)) out.add(`${c[0]},${c[1]}`);
    }
  return out;
}
