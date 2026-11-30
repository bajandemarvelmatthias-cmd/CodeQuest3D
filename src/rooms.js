// Pure room layout for the eight interiors. No three.js, so node can test it.
// The original maps only give a size, so each room is a floor rectangle around its doors and npcs, and every other cell is wall.
import { makeGrid } from "./grid.js";

export const ROOM_IDS = [1, 3, 4, 5, 6, 7, 8, 9];
export const PIECE_H = 3.12; // height of a wall piece model in meters
export const WALL_H = 4.2; // height of the room: the wall pieces are stretched up to it
const MIN_W = 9;
const MIN_D = 7;

// Floor rectangle { x0, x1, y0, y1 } in cells, inclusive. The exit door row is the last floor row (y1), the south wall sits below it.
export function roomBounds(map, doors, npcs) {
  const pts = [...doors, ...npcs];
  if (!pts.length) throw new Error(`room ${map.id} has no door`);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  let x0 = Math.min(...xs) - 3;
  let x1 = Math.max(...xs) + 3;
  for (let flip = 0; x1 - x0 + 1 < MIN_W; flip++) flip % 2 ? x1++ : x0--;
  const y1 = Math.min(Math.max(...ys), map.height - 2);
  let y0 = Math.min(Math.min(...ys) - 2, y1 - (MIN_D - 1));
  y0 = Math.max(y0, 1);
  x0 = Math.max(x0, 1);
  x1 = Math.min(x1, map.width - 2);
  return { x0, x1, y0, y1 };
}

// Collision grid in map cells: floor inside the bounds, wall everywhere else and on the partition cells.
export function roomGrid(map, bounds) {
  const rows = [];
  const part = new Set(roomWalls(map.id, bounds).map(([x, y]) => `${x},${y}`));
  for (let y = 0; y < map.height; y++) {
    let r = "";
    for (let x = 0; x < map.width; x++) r += x >= bounds.x0 && x <= bounds.x1 && y >= bounds.y0 && y <= bounds.y1 && !part.has(`${x},${y}`) ? "." : "#";
    rows.push(r);
  }
  return makeGrid(rows);
}

// Look of each room. floor and wall are model names under assets/models/rooms. env is the light and sky of the scene.
// wallTint and floorTint multiply the model colors, so the same plaster is cream in the cottage, lavender in the study and sage in the shop.
// ceil and beam are the ceiling and rib colors, ceilKind the shape: planks under beams for the homes (coffer: a grid of beams both ways), a stone vault for the halls and shops, a pointed black vault for the lair.
const WOOD = { ceil: 0x3b2a1c, beam: 0x2a1a0e, ceilKind: "plank" };
const STONE = { ceil: 0x2b2724, beam: 0x1c1917, ceilKind: "vault" };
const COZY = { bg: 0x1d1610, hemi: 1.3, sun: 0.3 };
const HALL = { bg: 0x14110f, hemi: 1.1, sun: 0.25 };
export const ROOM_STYLE = {
  1: { floor: "Floor_WoodDark", wall: "Wall_Plaster_Straight", env: COZY, wallTint: 0xd8c4a0, floorTint: 0xd0b898, ...WOOD }, // peasant cottage
  3: { floor: "Floor_WoodDark", wall: "Wall_Plaster_Straight", env: { ...COZY, hemi: 1.4 }, wallTint: 0xe6c898, coffer: true, ...WOOD }, // the inn, warm and busy
  4: { floor: "Floor_Brick", wall: "Wall_UnevenBrick_Straight", env: HALL, wallTint: 0xb4b0b8, ...STONE }, // the chief's stone hall
  5: { floor: "Floor_Brick", wall: "Wall_UnevenBrick_Straight", env: { bg: 0x120405, hemi: 0.45, sun: 0.1, tint: 0xc05848 }, ceil: 0x150a0a, beam: 0x0d0606, ceilKind: "gothic", wallTint: 0x8a6262, floorTint: 0x6e5252 }, // boss lair: dark and blood red
  6: { floor: "Floor_Brick", wall: "Wall_UnevenBrick_Straight", env: { ...HALL, hemi: 0.95 }, wallTint: 0xa08870, floorTint: 0x908070, ...STONE }, // cellar bar
  7: { floor: "Floor_Brick", wall: "Wall_UnevenBrick_Straight", env: { ...HALL, hemi: 1.0 }, wallTint: 0x8c8480, floorTint: 0x7a7470, ...STONE }, // forge
  8: { floor: "Floor_WoodDark", wall: "Wall_Plaster_Straight", env: COZY, wallTint: 0xc8c0da, coffer: true, ...WOOD }, // elder's study
  9: { floor: "Floor_WoodDark", wall: "Wall_Plaster_Straight", env: COZY, wallTint: 0xcad6b4, coffer: true, ...WOOD }, // merchant's shop
};

// Partition walls that break the floor into nooks. at: [dx, dy] cells from the north west floor corner, len: cells, dir: "x" runs east, "z" runs south.
// A cell of partition is solid in the grid. A length 1 partition is a stone pillar. Keep the way from the exit to the npc open.
export const ROOM_WALLS = {
  1: [{ at: [0, 2], len: 3, dir: "x" }], // sleeping nook
  3: [{ at: [0, 2], len: 3, dir: "x" }, { at: [5, 0], len: 2, dir: "z" }], // guest rooms behind the innkeeper
  4: [{ at: [0, 9], len: 6, dir: "x" }, { at: [10, 9], len: 2, dir: "x" }], // grand entrance gap into the antechamber
  5: [{ at: [6, 1], len: 1, dir: "x" }, { at: [6, 4], len: 1, dir: "x" }, { at: [11, 1], len: 1, dir: "x" }, { at: [11, 4], len: 1, dir: "x" }], // pillars around the throne
  6: [{ at: [7, 5], len: 3, dir: "z" }], // smugglers' booth
  7: [{ at: [7, 2], len: 2, dir: "x" }], // forge nook
  8: [{ at: [0, 2], len: 3, dir: "x" }], // bedchamber
  9: [{ at: [2, 4], len: 3, dir: "z" }], // stockroom
};

// Rugs on the floor, flat and walkable. at and span in cells like props, color the middle, edge the border.
export const ROOM_RUGS = {
  1: [{ at: [4, 1], span: [4, 3], color: 0x6b2b24, edge: 0x2e1410 }],
  3: [{ at: [5, 4], span: [4, 4], color: 0x7a2d2d, edge: 0x3a1414 }],
  4: [{ at: [8, 2], span: [2, 8], color: 0x5a1f2a, edge: 0xb08a3c }],
  5: [{ at: [3, 4], span: [3, 2], color: 0x3a0a0a, edge: 0x180404 }],
  6: [{ at: [1, 5], span: [3, 3], color: 0x3d2a1a, edge: 0x1c120a }],
  8: [{ at: [2, 3], span: [5, 3], color: 0x4b2f63, edge: 0xb08a3c }],
  9: [{ at: [3, 4], span: [3, 4], color: 0x2d4a2e, edge: 0x142214 }],
};

// Props per room. at: [dx, dy] cells from the north west floor corner, a negative number counts from the south or east edge (-1 is the last cell).
// span: cells the prop covers [along x, along z], default [1, 1]. yaw: 0 faces south (+z), PI/2 faces east, PI north, -PI/2 west.
// on: sits on a table top (top: its height, default 0.81) and blocks nothing. hang: blocks nothing, hangs from the ceiling or, with y, sits that high on the wall.
// flat: a small floor item that blocks nothing. scale: size multiplier. glow: a color that makes the prop a light (a forge, a hoard).
// A prop on the north row is pushed against the north wall.
const P = Math.PI;
export const ROOM_PROPS = {
  // 1: a poor cottage. Straw bed nook, one cooking pot, a single candle for light.
  1: [
    { name: "Bed_Twin1", at: [0, 0], span: [1, 2] }, { name: "Bed_Twin1", at: [2, 0], span: [1, 2] },
    { name: "Nightstand_Shelf", at: [1, 0] }, { name: "Cabinet", at: [-1, 0] }, { name: "Table_Large", at: [5, 2], span: [2, 1] },
    { name: "Chair_1", at: [5, 3], yaw: P }, { name: "Chair_1", at: [6, 3], yaw: P }, { name: "Mug", at: [5, 2], on: true }, { name: "Candle_1", at: [6, 2], on: true },
    { name: "Pot_1", at: [-1, 3] }, { name: "Bucket_Wooden_1", at: [0, -2] }, { name: "Barrel", at: [-1, 4] },
    { name: "@Hearth", at: [6, 0], span: [2, 1] }, { name: "Peg_Rack", at: [4, 0], hang: true, y: 1.7 }, { name: "Shelf_Simple", at: [5, 0], hang: true, y: 1.5 },
  ],
  // 3: the inn. A long counter, a stew pot on the boil, guest rooms behind the innkeeper and a banner for a sign.
  3: [
    { name: "Bed_Twin1", at: [0, 0], span: [1, 2] }, { name: "Bed_Twin1", at: [2, 0], span: [1, 2] }, { name: "Bed_Twin1", at: [4, 0], span: [1, 2] },
    { name: "Nightstand_Shelf", at: [1, 0] }, { name: "Nightstand_Shelf", at: [3, 0] }, { name: "Cabinet", at: [-1, 0] },
    { name: "Table_Large", at: [-3, 5], span: [2, 1] }, { name: "Stool", at: [-3, 4] }, { name: "Stool", at: [-2, 4] }, { name: "Stool", at: [-3, 6] }, { name: "Stool", at: [-2, 6] },
    { name: "Mug", at: [-3, 5], on: true }, { name: "Candle_1", at: [-2, 5], on: true },
    { name: "Barrel", at: [-1, -2] }, { name: "Barrel", at: [-1, -3] }, { name: "Chest_Wood", at: [0, -2], yaw: P / 2 },
    { name: "Chandelier", at: [4, 4], hang: true },
    { name: "Table_Large", at: [4, 3], span: [2, 1] }, { name: "Mug", at: [4, 3], on: true }, { name: "Chalice", at: [5, 3], on: true },
    { name: "Cauldron", at: [0, 4], glow: 0xff8a30 }, { name: "@Hearth", at: [6, 0], span: [2, 1] },
  ],
  // 4: the chief's hall. A sage's study: shelves of books, a war table, banners, candlesticks at the great entrance, a red carpet to the chief.
  4: [
    { name: "Bookcase_2", at: [0, 0] }, { name: "Bookcase_2", at: [1, 0] }, { name: "Bookcase_2", at: [-1, 0] }, { name: "Bookcase_2", at: [-2, 0] },
    { name: "Banner_1", at: [4, 0], hang: true }, { name: "Banner_1", at: [7, 0], hang: true },
    { name: "Table_Large", at: [6, 3], span: [2, 1] }, { name: "Chair_1", at: [6, 4], yaw: P }, { name: "Chair_1", at: [7, 4], yaw: P },
    { name: "Candle_1", at: [6, 3], on: true }, { name: "BookGroup_Medium_1", at: [7, 3], on: true },
    { name: "Chest_Wood", at: [-1, 3], yaw: -P / 2 }, { name: "Shield_Wooden", at: [0, 3], hang: true, y: 1.7 }, { name: "Cabinet", at: [-1, 6], yaw: -P / 2 },
    { name: "Barrel", at: [0, -2] }, { name: "Barrel", at: [-1, -2] },
    { name: "Chandelier", at: [6, 5], hang: true },
    { name: "Bookcase_2", at: [0, 7], yaw: P / 2 }, { name: "Bookcase_2", at: [0, 8], yaw: P / 2 },
    { name: "CandleStick_Stand", at: [6, 10] }, { name: "CandleStick_Stand", at: [9, 10] },
    { name: "Torch_Metal", at: [3, 0], hang: true, y: 1.8 }, { name: "Torch_Metal", at: [-4, 0], hang: true, y: 1.8 },
    { name: "@Hearth", at: [5, 0], span: [2, 1] },
  ],
  // 5: Lord Glitch's lair. Torches and cauldrons, a hoard of gold around the dragon, black pillars.
  5: [
    { name: "Banner_1", at: [2, 0], hang: true }, { name: "Banner_1", at: [-3, 0], hang: true },
    { name: "Torch_Metal", at: [0, 0], hang: true, y: 1.8 }, { name: "Torch_Metal", at: [-1, 0], hang: true, y: 1.8 }, { name: "Torch_Metal", at: [6, 0], hang: true, y: 1.8 },
    { name: "Cauldron", at: [0, 1], glow: 0xff4020 }, { name: "Cauldron", at: [-1, 1], glow: 0xff4020 },
    { name: "Chest_Wood", at: [0, -2], yaw: P / 2 }, { name: "@Brazier", at: [0, 3] }, { name: "@Brazier", at: [-1, 3] },
    { name: "Crate_Wooden", at: [-1, -2] },
    { name: "@Bars", at: [2, 1], span: [2, 2] }, { name: "@Dais", at: [8, 1], span: [3, 3], flat: true },
    { name: "@Bones", at: [4, 3], flat: true }, { name: "@Bones", at: [7, 5], flat: true }, { name: "@Bones", at: [1, 2], flat: true },
    { name: "Coin_Pile", at: [8, 3], flat: true, scale: 6 }, { name: "Coin_Pile", at: [10, 3], flat: true, scale: 7 }, { name: "Coin_Pile", at: [9, 4], flat: true, scale: 5 }, { name: "Coin_Pile", at: [10, 1], flat: true, scale: 5, glow: 0xffb030 },
    { name: "Dummy", at: [2, 1], flat: true }, // the prisoner in the cage
  ],
  // 6: the cellar bar. Barrels and bottles, a counter between Logic and the room, a hidden booth with a stash.
  6: [
    { name: "Shelf_Small_Bottles", at: [0, 0], hang: true, y: 1.3 }, { name: "Shelf_Small_Bottles", at: [1, 0], hang: true, y: 1.3 }, { name: "Shelf_Small_Bottles", at: [2, 0], hang: true, y: 1.3 },
    { name: "Barrel", at: [-1, 0] }, { name: "Barrel", at: [-2, 0] }, { name: "Barrel", at: [-3, 0] },
    { name: "Table_Large", at: [-4, 3], span: [2, 1] }, { name: "Stool", at: [-4, 2] }, { name: "Stool", at: [-3, 2] }, { name: "Stool", at: [-4, 4] }, { name: "Stool", at: [-3, 4] },
    { name: "Mug", at: [-4, 3], on: true }, { name: "Mug", at: [-3, 3], on: true },
    { name: "Table_Large", at: [-4, 6], span: [2, 1] }, { name: "Stool", at: [-4, 7] }, { name: "Stool", at: [-3, 7] },
    { name: "Mug", at: [-4, 6], on: true }, { name: "Barrel", at: [0, -2] }, { name: "Crate_Wooden", at: [-1, -2] },
    { name: "Chandelier", at: [3, 4], hang: true },
    { name: "Table_Large", at: [3, 3], span: [2, 1] }, { name: "Chalice", at: [3, 3], on: true }, { name: "Mug", at: [4, 3], on: true },
    { name: "Torch_Metal", at: [4, 0], hang: true, y: 1.8 }, { name: "Chest_Wood", at: [0, 3], yaw: P / 2 },
    { name: "@Brazier", at: [0, 5] }, { name: "@Brazier", at: [-1, 3] },
  ],
  // 7: the forge. Weapons on the walls, a glowing forge fire in its own nook, dummies for the test of steel.
  7: [
    { name: "WeaponStand", at: [0, 0] }, { name: "WeaponStand", at: [1, 0] }, { name: "Peg_Rack", at: [2, 0], hang: true, y: 1.7 },
    { name: "Shield_Wooden", at: [4, 0], hang: true, y: 1.7 }, { name: "Shield_Wooden", at: [-3, 0], hang: true, y: 1.7 },
    { name: "Anvil", at: [-1, 1] }, { name: "Whetstone", at: [-2, 1] }, { name: "Workbench", at: [-1, 3], yaw: -P / 2 },
    { name: "Dummy", at: [0, 3] }, { name: "Dummy", at: [0, 5] }, { name: "Sword_Bronze", at: [-1, 3], on: true, top: 0.89 },
    { name: "Crate_Wooden", at: [-1, -2] }, { name: "Barrel", at: [0, -2] },
    { name: "Chandelier", at: [4, 3], hang: true },
    { name: "@Forge", at: [7, 0], span: [2, 1] }, { name: "Torch_Metal", at: [3, 0], hang: true, y: 1.8 }, { name: "Torch_Metal", at: [5, 0], hang: true, y: 1.8 },
  ],
  // 8: the elder's study. A library, a scholar's table with books, a bed behind a wall.
  8: [
    { name: "Bed_Twin1", at: [0, 0], span: [1, 2] }, { name: "Nightstand_Shelf", at: [1, 0] },
    { name: "Bookcase_2", at: [-1, 0] }, { name: "Bookcase_2", at: [-2, 0] }, { name: "Table_Large", at: [3, 4], span: [2, 1] },
    { name: "Chair_1", at: [3, 5], yaw: P }, { name: "BookGroup_Medium_1", at: [4, 4], on: true }, { name: "Candle_1", at: [3, 4], on: true },
    { name: "Pot_1", at: [-1, 3] }, { name: "Bucket_Wooden_1", at: [0, -2] }, { name: "Barrel", at: [-1, -2] },
    { name: "Chandelier", at: [4, 3], hang: true },
    { name: "Bookcase_2", at: [-3, 0] }, { name: "Bookcase_2", at: [-4, 0] },
    { name: "@Hearth", at: [3, 0], span: [2, 1] },
  ],
  // 9: the item shop. Potions and bottles on every wall, a stockroom of crates, the merchant's takings in a chest.
  9: [
    { name: "Shelf_Small_Bottles", at: [0, 0], hang: true, y: 1.3 }, { name: "Shelf_Small_Bottles", at: [1, 0], hang: true, y: 1.3 }, { name: "Shelf_Simple", at: [2, 0], hang: true, y: 1.5 },
    { name: "Shelf_Simple", at: [-1, 0], hang: true, y: 1.5 }, { name: "Shelf_Small_Bottles", at: [-2, 0], hang: true, y: 1.3 }, { name: "Shelf_Small_Bottles", at: [-3, 0], hang: true, y: 1.3 },
    { name: "Table_Large", at: [3, 3], span: [2, 1] }, { name: "Potion_1", at: [3, 3], on: true }, { name: "Potion_1", at: [4, 3], on: true }, { name: "Bag", at: [4, 3], on: true },
    { name: "Crate_Wooden", at: [0, 4] }, { name: "Crate_Wooden", at: [0, 5] }, { name: "Barrel", at: [-1, 4] }, { name: "Chest_Wood", at: [-1, 6], yaw: -P / 2 },
    { name: "Chandelier", at: [4, 4], hang: true },
    { name: "Chest_Wood", at: [0, 8], yaw: P / 2 }, { name: "Coin_Pile", at: [-2, 6], flat: true, scale: 4 }, { name: "Barrel", at: [-2, 4] },
    { name: "Banner_1", at: [4, 0], hang: true },
  ],
};

// Partition cells of a room in the map, [[cx, cy], ...].
export function roomWalls(id, b) {
  return (ROOM_WALLS[id] ?? []).flatMap((w) => {
    const out = [];
    for (let i = 0; i < w.len; i++) out.push(w.dir === "x" ? [b.x0 + w.at[0] + i, b.y0 + w.at[1]] : [b.x0 + w.at[0], b.y0 + w.at[1] + i]);
    return out;
  });
}

// Rugs as cells in the map: [{ ...rug, cx, cy }].
export const roomRugs = (id, b) => (ROOM_RUGS[id] ?? []).map((r) => ({ ...r, cx: b.x0 + r.at[0], cy: b.y0 + r.at[1] }));

// Props as cells in the map. Returns [{ ...prop, cx, cy, cells: [[cx, cy], ...] }] with cx, cy the north west cell and cells every cell it covers.
export function roomProps(id, b) {
  const col = (d) => (d < 0 ? b.x1 + 1 + d : b.x0 + d);
  const row = (d) => (d < 0 ? b.y1 + 1 + d : b.y0 + d);
  return (ROOM_PROPS[id] ?? []).map((p) => {
    const cx = col(p.at[0]);
    const cy = row(p.at[1]);
    const [sx, sy] = p.span ?? [1, 1];
    const cells = [];
    for (let x = cx; x < cx + sx; x++) for (let y = cy; y < cy + sy; y++) cells.push([x, y]);
    return { ...p, cx, cy, cells };
  });
}

// Cells that block walking: every non hanging, non flat, non table-top prop cell.
export const blockedCells = (props) => props.filter((p) => !p.on && !p.hang && !p.flat).flatMap((p) => p.cells);

// The two cells a staircase body covers (Chief's House 1F), centered on the inner doors. Empty for rooms without stairs.
export function stairCells(b, doors) {
  const inner = doors.filter((d) => d.y !== b.y1);
  if (!inner.length) return [];
  const x = Math.round(inner.reduce((s, d) => s + d.x, 0) / inner.length);
  return [[x, inner[0].y], [x, inner[0].y - 1]];
}
