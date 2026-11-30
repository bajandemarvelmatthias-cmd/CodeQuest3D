import test from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { CELL, RADIUS, makeGrid, collides, move, villageSpawn, frontPlacement, doorProps, SCENERY, LAMPS, treeSpots } from "../src/grid.js";

const load = (f) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), "utf8"));
const village = makeGrid(load("village").rows);
const doors = load("doors");
const npcs = load("npcs");

test("wall stops the player and the player slides along it", () => {
  const g = makeGrid(["....", ".#..", "...."]);
  const p = { x: 1, z: 3 }; // cell (0,1), wall is cell (1,1) at x 2..4
  for (let i = 0; i < 100; i++) move(g, p, 0.1, 0);
  assert.ok(p.x <= CELL - RADIUS + 1e-9, `x ${p.x}`);
  for (let i = 0; i < 8; i++) move(g, p, 0.1, 0.1); // push into the wall and down, stopping before the wall's end (z 4.35)
  assert.ok(p.z > 3, "slid down along the wall");
  assert.ok(p.x <= CELL - RADIUS + 1e-9);
});

test("npc box blocks the player", () => {
  const g = makeGrid(["....", "...."]);
  const p = { x: 1, z: 1 };
  const boxes = [{ x: 3, z: 1, hx: 0.4, hz: 0.4 }];
  for (let i = 0; i < 100; i++) move(g, p, 0.1, 0, boxes);
  assert.ok(p.x < 3 - 0.4 - RADIUS + 1e-9);
});

test("cannot leave the map", () => {
  const p = { ...villageSpawn(doors) };
  for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    for (let i = 0; i < 2000; i++) move(village, p, dx * 0.1, dz * 0.1);
  }
  assert.ok(p.x > 0 && p.x < village.w * CELL && p.z > 0 && p.z < village.h * CELL);
});

test("water blocks, the bridge does not", () => {
  assert.ok(village.solid(12, 19));
  assert.ok(!village.solid(13, 19) && !village.solid(13, 20));
  assert.ok(!collides(village, 13 * CELL + 1, 19 * CELL + 1));
  assert.ok(collides(village, 12 * CELL + 1, 19 * CELL + 1));
});

test("spawn is free and every npc and door front can be reached from it", () => {
  const s = villageSpawn(doors);
  const start = [Math.floor(s.x / CELL), Math.floor(s.z / CELL)];
  assert.ok(!village.solid(...start));
  const seen = new Set([start.join()]);
  const queue = [start];
  while (queue.length) {
    const [x, y] = queue.pop();
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (village.solid(nx, ny) || seen.has([nx, ny].join())) continue;
      seen.add([nx, ny].join());
      queue.push([nx, ny]);
    }
  }
  for (const n of npcs.filter((n) => n.map === 2)) assert.ok(seen.has([n.x, n.y].join()), n.name);
  for (const d of doors.filter((d) => d.map === 2)) assert.ok(seen.has([d.x, d.y + 1].join()), `door ${d.x},${d.y}`);
});

test("building front face sits inside the south edge of the door cell", () => {
  const p = frontPlacement({ x: 5, y: 8 }, { maxZ: 1.5 }, 2);
  assert.equal(p.x, 5 * CELL + CELL / 2);
  assert.ok(Math.abs(p.z + 1.5 * 2 - (9 * CELL - 0.3)) < 1e-9);
});

test("scenery and door props stand on free cells and never block a door front or an npc", () => {
  const vNpcs = npcs.filter((n) => n.map === 2);
  const vDoors = doors.filter((d) => d.map === 2);
  const props = doorProps(village, vDoors, vNpcs);
  assert.ok(props.length > 0);
  const cells = [...SCENERY, ...props].map((p) => `${p.cx},${p.cy}`);
  assert.equal(new Set(cells).size, cells.length, "two props share a cell");
  for (const p of [...SCENERY, ...props]) assert.ok(!village.solid(p.cx, p.cy), `${p.name} on a blocked cell`);
  const taken = new Set([...vNpcs.map((n) => `${n.x},${n.y}`), ...vDoors.map((d) => `${d.x},${d.y + 1}`)]);
  for (const c of cells) assert.ok(!taken.has(c), `prop on ${c}`);
  const spawn = villageSpawn(doors);
  assert.ok(!cells.includes(`${Math.floor(spawn.x / CELL)},${Math.floor(spawn.z / CELL)}`), "prop on the spawn cell");
  // with every prop box in place, each door front and npc front is still standable
  const boxes = [...SCENERY.map((s) => ({ x: (s.cx + 0.5) * CELL, z: (s.cy + 0.5) * CELL, hx: 0.6, hz: 0.6 })), ...props.map((p) => ({ x: p.x, z: p.z, hx: 0.3, hz: 0.3 }))];
  for (const d of vDoors) assert.ok(!collides(village, (d.x + 0.5) * CELL, (d.y + 1.5) * CELL, boxes), `door ${d.x},${d.y} blocked`);
  for (const n of vNpcs) assert.ok(!collides(village, (n.x + 0.5) * CELL, (n.y + 1.5) * CELL, boxes) || village.solid(n.x, n.y + 1), `npc ${n.name} front blocked`);
});

test("lamp posts stand on free cells, off door fronts, npcs and scenery, and leave the doors reachable", () => {
  const vNpcs = npcs.filter((n) => n.map === 2);
  const vDoors = doors.filter((d) => d.map === 2);
  const taken = new Set([...vNpcs.map((n) => `${n.x},${n.y}`), ...vDoors.map((d) => `${d.x},${d.y + 1}`), ...SCENERY.map((s) => `${s.cx},${s.cy}`)]);
  for (const l of LAMPS) {
    assert.ok(!village.solid(l.cx, l.cy), `lamp ${l.cx},${l.cy} on a blocked cell`);
    assert.ok(!taken.has(`${l.cx},${l.cy}`), `lamp ${l.cx},${l.cy} on a taken cell`);
  }
  const props = doorProps(village, vDoors, vNpcs);
  for (const p of props) assert.ok(!LAMPS.some((l) => l.cx === p.cx && l.cy === p.cy), "door prop on a lamp");
  const boxes = LAMPS.map((l) => ({ x: (l.cx + 0.5) * CELL + l.dx, z: (l.cy + 0.5) * CELL + l.dz, hx: 0.12, hz: 0.12 }));
  for (const d of vDoors) assert.ok(!collides(village, (d.x + 0.5) * CELL, (d.y + 1.5) * CELL, boxes), `door ${d.x},${d.y} blocked by a lamp`);
  const spawn = villageSpawn(doors);
  assert.ok(!collides(village, spawn.x, spawn.z, boxes), "lamp on the spawn");
});

test("trees stand only on blocked cells, are repeatable and respect skip", () => {
  const all = treeSpots(village);
  assert.ok(all.length > 20 && all.length < 120, `${all.length} trees`);
  for (const t of all) assert.ok(village.solid(Math.floor(t.x / CELL), Math.floor(t.z / CELL)), "tree on walkable ground");
  assert.deepEqual(treeSpots(village), all);
  assert.equal(treeSpots(village, () => true).length, 0);
});
