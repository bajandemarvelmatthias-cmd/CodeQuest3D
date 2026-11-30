import test from "node:test";
import assert from "node:assert";
import { toRadar, pendingIds, radarItems } from "../src/minimap.js";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);

test("radar: straight ahead is up, to the right is right, whatever the heading", () => {
  for (const yaw of [0, 1, Math.PI, -2.3]) {
    const f = [-Math.sin(yaw) * 10, -Math.cos(yaw) * 10]; // 10 m ahead
    const [fx, fy] = toRadar(...f, yaw);
    near(fx, 0);
    near(fy, -10);
    const r = [Math.cos(yaw) * 10, -Math.sin(yaw) * 10]; // 10 m to the right
    const [rx, ry] = toRadar(...r, yaw);
    near(rx, 10);
    near(ry, 0);
  }
});

test("pending quests are the npcs whose page is a quiz or the boss", () => {
  const pages = { a: { quiz: "q" }, b: { lines: [] }, c: { boss: true }, d: null };
  const game = { pick: (id) => pages[id], pickDoor: (d) => d.pages[0] };
  const npcs = ["a", "b", "c", "d"].map((id) => ({ id, map: id === "c" ? 5 : 3, x: 1, y: 1, name: id }));
  assert.deepEqual([...pendingIds(game, npcs)].sort(), ["a", "c"]);
});

test("village doors light up for a building with a pending quest, sealed doors are left out", () => {
  const game = { pick: (id) => (id === "n" ? { quiz: "q" } : null), pickDoor: (d) => d.pages[0] };
  const npcs = [{ id: "n", map: 3, x: 1, y: 1, name: "N" }];
  const doors = [
    { map: 2, x: 5, y: 5, pages: [{ to: { map: 3 } }] },
    { map: 2, x: 6, y: 5, pages: [{ to: { map: 4 } }] },
    { map: 2, x: 7, y: 5, pages: [{ lines: [] }] },
  ];
  const items = radarItems(game, 2, npcs, doors, (id) => `map${id}`).filter((i) => i.kind === "door");
  assert.deepEqual(items.map((i) => i.pending), [true, false]);
});
