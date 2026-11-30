import test from "node:test";
import assert from "node:assert";
import { readFileSync, existsSync } from "node:fs";
import { roomBounds, roomGrid, roomProps, blockedCells, stairCells, ROOM_IDS, ROOM_STYLE, ROOM_PROPS } from "../src/rooms.js";
import { NPC_MODEL } from "../src/grid.js";

const load = (f) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), "utf8"));
const maps = load("maps");
const doors = load("doors");
const npcs = load("npcs");
const key = (x, y) => `${x},${y}`;
const room = (id) => {
  const map = maps.find((m) => m.id === id);
  const d = doors.filter((x) => x.map === id);
  const n = npcs.filter((x) => x.map === id);
  const b = roomBounds(map, d, n);
  return { map, d, n, b, grid: roomGrid(map, b), props: roomProps(id, b) };
};

test("the eight rooms are the eight interior maps", () => {
  const interior = maps.filter((m) => m.id !== 2 && m.id !== 10).map((m) => m.id);
  assert.deepEqual([...ROOM_IDS].sort((a, b) => a - b), interior.sort((a, b) => a - b));
  for (const id of ROOM_IDS) assert.ok(ROOM_STYLE[id], `style ${id}`);
});

test("a room holds all its doors and npcs, and has a wall row below the exit", () => {
  for (const id of ROOM_IDS) {
    const { map, d, n, b, grid } = room(id);
    for (const p of [...d, ...n]) assert.ok(!grid.solid(p.x, p.y), `room ${id}: ${p.x},${p.y} outside the floor`);
    assert.ok(b.y1 + 1 < map.height && b.x0 >= 1 && b.x1 <= map.width - 2, `room ${id} touches the map edge`);
    assert.ok(b.x1 - b.x0 + 1 >= 9 && b.y1 - b.y0 + 1 >= 7, `room ${id} is small`);
    assert.ok(d.some((x) => x.y === b.y1), `room ${id} has no exit on the last row`);
  }
});

test("props stay on the floor, never overlap, and leave doors and npcs alone", () => {
  for (const id of ROOM_IDS) {
    const { d, n, b, grid, props } = room(id);
    const used = new Map();
    for (const p of props) for (const [x, y] of p.cells) assert.ok(!grid.solid(x, y), `room ${id}: ${p.name} at ${x},${y} off the floor`);
    for (const [x, y] of blockedCells(props)) {
      assert.ok(!used.has(key(x, y)), `room ${id}: two props on ${x},${y}`);
      used.set(key(x, y), 1);
      assert.ok(![...d, ...n].some((q) => q.x === x && q.y === y), `room ${id}: prop on a door or npc at ${x},${y}`);
    }
    for (const p of props.filter((q) => q.on)) assert.ok(props.some((t) => /^(Table|Workbench)/.test(t.name) && t.cells.some(([x, y]) => x === p.cx && y === p.cy)), `room ${id}: ${p.name} floats`);
    for (const [x, y] of stairCells(b, d)) assert.ok(!used.has(key(x, y)), `room ${id}: prop on the stairs`);
  }
});

test("from every arrival cell the player can reach each door and stand next to each npc", () => {
  for (const id of ROOM_IDS) {
    const { d, n, b, grid, props } = room(id);
    const blocked = new Set([...blockedCells(props), ...stairCells(b, d), ...d.filter((x) => x.y !== b.y1).map((x) => [x.x, x.y]), ...n.map((x) => [x.x, x.y])].map(([x, y]) => key(x, y)));
    const arrivals = doors.flatMap((x) => x.pages.filter((p) => p.to?.map === id).map((p) => p.to));
    assert.ok(arrivals.length > 0, `room ${id} has no way in`);
    for (const a of arrivals) {
      assert.ok(!grid.solid(a.x, a.y) && !blocked.has(key(a.x, a.y)), `room ${id}: arrival ${a.x},${a.y} is blocked`);
      const seen = new Set([key(a.x, a.y)]);
      const todo = [[a.x, a.y]];
      while (todo.length) {
        const [x, y] = todo.pop();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const k = key(x + dx, y + dy);
          if (seen.has(k) || grid.solid(x + dx, y + dy) || blocked.has(k)) continue;
          seen.add(k);
          todo.push([x + dx, y + dy]);
        }
      }
      const near = (x, y) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => seen.has(key(x + dx, y + dy)));
      for (const x of d) assert.ok(near(x.x, x.y), `room ${id}: door ${x.x},${x.y} unreachable from ${a.x},${a.y}`);
      for (const x of n) assert.ok(near(x.x, x.y), `room ${id}: ${x.name} unreachable from ${a.x},${a.y}`);
    }
  }
});

test("every model a room asks for ships, and every npc in a room has a character", () => {
  const M = "assets/models/";
  const need = [
    ...Object.values(ROOM_STYLE).flatMap((s) => [`rooms/${s.floor}`, `rooms/${s.wall}`]),
    "rooms/Wall_Plaster_Door_Flat", "rooms/Wall_Plaster_Window_Wide_Flat", "rooms/Door_1_Flat", "rooms/Stair_Interior_Simple",
    ...Object.values(ROOM_PROPS).flat().filter((p) => !p.name.startsWith("@")).map((p) => `props/${p.name}`),
    "rooms/Wall_BottomCover",
  ];
  for (const f of need) assert.ok(existsSync(`${M}${f}.gltf`), f);
  for (const x of npcs) assert.ok(NPC_MODEL[x.id], `${x.name} has no model`);
});
