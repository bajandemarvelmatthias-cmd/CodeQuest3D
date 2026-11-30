// Pure grid and collision code. No three.js, so node can test it.
export const CELL = 2; // meters per map cell. The only place the scale lives.
export const RADIUS = 0.35; // player half width in meters

// rows: strings of . ground, # blocked, ~ water, B bridge. Outside the map counts as blocked.
export function makeGrid(rows) {
  const h = rows.length;
  const w = rows[0].length;
  const solid = (cx, cy) => cx < 0 || cy < 0 || cx >= w || cy >= h || rows[cy][cx] === "#" || rows[cy][cx] === "~";
  return { w, h, rows, solid };
}

export const cellCenter = (c) => (c + 0.5) * CELL;

// boxes: [{x, z, hx, hz}] for npcs. Player is a square of half width r.
// shortcut: boxes only, upgrade if slopes are needed
export function collides(grid, x, z, boxes = [], r = RADIUS) {
  for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++)
    for (let cy = Math.floor((z - r) / CELL); cy <= Math.floor((z + r) / CELL); cy++)
      if (grid.solid(cx, cy)) return true;
  return boxes.some((b) => Math.abs(x - b.x) < b.hx + r && Math.abs(z - b.z) < b.hz + r);
}

// Moves one axis at a time so the player slides along walls.
// shortcut: no sweep, safe while one step stays under RADIUS (sprint 6.5 m/s, frame capped at 0.04 s)
export function move(grid, pos, dx, dz, boxes = []) {
  if (!collides(grid, pos.x + dx, pos.z, boxes)) pos.x += dx;
  if (!collides(grid, pos.x, pos.z + dz, boxes)) pos.z += dz;
}

// Where a building goes so its front face (+z side of the model, assumed) sits just inside the south edge of the door cell.
// box is the model's bounding box at scale 1. The building body then reaches north into the blocked cells.
export function frontPlacement(door, box, scale, inset = 0.3) {
  return { x: cellCenter(door.x), z: (door.y + 1) * CELL - inset - box.maxZ * scale };
}

// Hand placed village scenery: model name, cell, height in meters. Heights are set here because the pack's props
// come in tiny units, so each model is scaled to its height.
export const SCENERY = [
  { name: "Well", cx: 12, cy: 10, h: 1.6 },
  { name: "MarketStand_1", cx: 22, cy: 15, h: 2.2 },
  { name: "Bonfire", cx: 15, cy: 23, h: 0.5 },
  { name: "Cart", cx: 8, cy: 24, h: 1.3 },
  { name: "Bench_1", cx: 4, cy: 24, h: 0.7 },
];
// Lamp posts: cell plus an offset in meters from the cell center, so a post stands at the cell edge and leaves the path clear.
export const LAMPS = [
  { cx: 12, cy: 18, dx: -0.6, dz: 0 }, { cx: 14, cy: 18, dx: 0.6, dz: 0 }, // north end of the bridge
  { cx: 10, cy: 10, dx: 0, dz: -0.6 }, { cx: 15, cy: 22, dx: 0, dz: 0.6 }, // by the well and the bonfire
];
export const PROP_HEIGHT = { Barrel: 0.9, Crate: 0.8 };

// A barrel and a crate beside each door's front cell, on free ground, never on a door front or an npc cell.
// Returns [{ name, cx, cy, x, z }] with x and z in meters.
export function doorProps(grid, doors, npcs) {
  const taken = new Set([...doors.map((d) => `${d.x},${d.y + 1}`), ...npcs.map((n) => `${n.x},${n.y}`), ...SCENERY.map((s) => `${s.cx},${s.cy}`), ...LAMPS.map((l) => `${l.cx},${l.cy}`)]);
  const out = [];
  for (const d of doors)
    for (const [dx, name] of [[-1, "Barrel"], [1, "Crate"]]) {
      const cx = d.x + dx;
      const cy = d.y + 1;
      if (grid.solid(cx, cy) || taken.has(`${cx},${cy}`)) continue;
      taken.add(`${cx},${cy}`);
      out.push({ name, cx, cy, x: cellCenter(cx) - dx * 0.5, z: cellCenter(cy) - 0.5 }); // corner next to the door and the wall
    }
  return out;
}

// Where the player appears in the village: the cell House 1's door leads to. Faces south, away from the house.
export function villageSpawn(doors) {
  const to = doors.find((d) => d.map === 1).pages.find((p) => p.to)?.to;
  if (!to || to.map !== 2) throw new Error("House 1 has no door to the village");
  return { x: cellCenter(to.x), z: cellCenter(to.y), yaw: Math.PI };
}

// NPC id to character model and a tint. Six models for eleven npcs, so repeats get a different tint. Only the village ones show for now.
export const NPC_MODEL = {
  "2:19": ["Warrior", 0xffffff], "2:20": ["Wizard", 0xb8e0ff], "2:21": ["Ranger", 0xffffff], "2:22": ["Monk", 0xffe8b0],
  "3:6": ["Cleric", 0xffffff], "4:7": ["Wizard", 0xffffff], "6:5": ["Rogue", 0xffffff], "7:3": ["Warrior", 0xffc8a0], "5:7": ["Dragon", 0xffffff, 3.2, 1, true], // evil: Lord Glitch glows red and hovers
  "8:3": ["Cleric", 0xd8c8ff], "9:3": ["Rogue", 0xc8ffc8],
};

// Cells the dirt paths join: the bridge ends (south bank first) and the village square by the well.
export const PATH_HUBS = [[13, 18], [13, 21], [12, 11]];

// Trees stand on blocked cells only, so they never need collision and form the village edge.
// `skip(x, z)` lets the caller keep trees off the building models. Returns [{ name, x, z, yaw, scale }].
export const TREE_MODELS = ["nature/CommonTree_1", "nature/CommonTree_2", "nature/Pine_1"];
export function treeSpots(grid, skip = () => false, ground = () => 0) {
  const out = [];
  grid.rows.forEach((row, cy) =>
    [...row].forEach((c, cx) => {
      const h = (cx * 73 + cy * 151 + cx * cy * 7) % 100; // fixed pseudo random: same trees every run
      if (c !== "#" || h % 5 !== 0) return;
      const x = cellCenter(cx) + ((h % 7) - 3) * 0.2;
      const z = cellCenter(cy) + ((h % 11) - 5) * 0.15;
      if (skip(x, z)) return;
      out.push({ name: TREE_MODELS[h % TREE_MODELS.length], x, z, y: ground(x, z), yaw: h * 0.37, scale: 0.5 + (h % 5) * 0.05 });
    }),
  );
  return out;
}
