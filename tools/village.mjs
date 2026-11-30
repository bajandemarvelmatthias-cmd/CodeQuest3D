// One-off. Turns Map002 into a character grid for the 3D village: . ground, # blocked, ~ water, B bridge.
// Usage: node tools/village.mjs [path to original data folder]   (default: legacy/data)
import { readFileSync, writeFileSync } from "node:fs";

const IN = process.argv[2] ?? "legacy/data";
const read = (f) => JSON.parse(readFileSync(`${IN}/${f}`, "utf8"));
const map = read("Map002.json");
const flags = read("Tilesets.json")[map.tilesetId].flags;
const { width: W, height: H, data } = map;
const tile = (x, y, z) => data[(z * H + y) * W + x];
const isWater = (t) => t >= 2048 && t < 2816; // A1 tiles

// Same test RPG Maker uses: top layer first, "star" tiles are skipped, the first tile that decides wins.
function blocked(x, y) {
  for (const z of [3, 2, 1, 0]) {
    const f = flags[tile(x, y, z)];
    if (f & 0x10) continue;
    return (f & 0xf) === 0xf;
  }
  return true;
}

const rows = [];
for (let y = 0; y < H; y++) {
  let r = "";
  for (let x = 0; x < W; x++) {
    const b = blocked(x, y);
    r += isWater(tile(x, y, 0)) ? (b ? "~" : "B") : b ? "#" : ".";
  }
  rows.push(r);
}
writeFileSync("data/village.json", JSON.stringify({ width: W, height: H, rows }, null, 1) + "\n");
console.log(rows.join("\n"));
