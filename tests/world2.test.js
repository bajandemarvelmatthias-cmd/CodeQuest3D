import test from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { makeGrid, CELL, PATH_HUBS } from "../src/grid.js";
import { makeTerrain, pathCells, doorRects, WATER_Y, BRIDGE_Y } from "../src/terrain.js";
import { skyAt, clockText, CYCLE, DAY_SECONDS } from "../src/daynight.js";
import { createWeather, STATES } from "../src/weather.js";

const village = JSON.parse(readFileSync(new URL("../data/village.json", import.meta.url)));
const doors = JSON.parse(readFileSync(new URL("../data/doors.json", import.meta.url))).filter((d) => d.map === 2);
const grid = makeGrid(village.rows);

test("terrain: blocked cells are visible mounds, land is near flat, the bridge deck is fixed", () => {
  const t = makeTerrain(grid, doorRects(doors));
  grid.rows.forEach((row, cy) =>
    [...row].forEach((c, cx) => {
      if (c !== "#") return;
      const near = doors.some((d) => Math.abs(d.x - cx) <= 3 && Math.abs(d.y - cy) <= 3);
      if (!near) assert.ok(t.height((cx + 0.5) * CELL, (cy + 0.5) * CELL) > 0.4, `cell ${cx},${cy} is too low to see`);
    }),
  );
  assert.ok(Math.abs(t.ground(2 * CELL + 1, 22 * CELL + 1)) < 0.3);
  assert.equal(t.ground(13 * CELL + 1, 19 * CELL + 1), BRIDGE_Y);
  assert.ok(t.height(2, 2) !== undefined && t.ground(0.5, 18 * CELL + 1) >= WATER_Y);
});

test("paths join every door to the bridge and only use free cells", () => {
  const p = pathCells(grid, doors, PATH_HUBS);
  for (const d of doors) assert.ok(p.has(`${d.x},${d.y + 1}`), `door ${d.x},${d.y}`);
  for (const k of p) assert.ok(!grid.solid(...k.split(",").map(Number)));
});

test("day lasts 5 minutes, night 5 minutes, sun and moon are opposite", () => {
  assert.ok(skyAt(DAY_SECONDS / 2).isDay);
  assert.ok(!skyAt(DAY_SECONDS * 1.5).isDay);
  assert.equal(skyAt(CYCLE + 10).isDay, skyAt(10).isDay);
  const s = skyAt(100);
  assert.ok(s.sunI > s.moonI);
  assert.ok(skyAt(450).moonI > skyAt(450).sunI);
  assert.ok(skyAt(150, { cloud: 1, rain: 1 }).sunI < skyAt(150).sunI);
  assert.equal(clockText(0), "06:00");
  assert.equal(clockText(DAY_SECONDS), "18:00");
});

test("weather changes state, glides, and stays in range", () => {
  let n = 0;
  const rng = () => ((n = (n * 9301 + 49297) % 233280) / 233280) || 0.3;
  const w = createWeather(rng);
  const seen = new Set();
  let last = w.get().rain;
  for (let i = 0; i < 6000; i++) {
    const s = w.update(0.5);
    seen.add(s.name);
    assert.ok(s.rain >= 0 && s.rain <= 1 && s.cloud >= 0 && s.cloud <= 1);
    assert.ok(Math.abs(s.rain - last) < 0.1, "rain jumped");
    last = s.rain;
  }
  assert.ok(seen.size >= 3);
  for (const k of seen) assert.ok(k in STATES);
});
