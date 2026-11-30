import test from "node:test";
import assert from "node:assert";
import { readFileSync, existsSync } from "node:fs";
import { NPC_MODEL } from "../src/grid.js";

const npcs = JSON.parse(readFileSync("data/npcs.json", "utf8"));
const M = "assets/models/";

test("every NPC model entry is a real npc", () => {
  const ids = new Set(npcs.map((n) => n.id));
  for (const id of Object.keys(NPC_MODEL)) assert.ok(ids.has(id), id);
});

test("village npcs all have a character model", () => {
  for (const n of npcs.filter((n) => n.map === 2)) assert.ok(NPC_MODEL[n.id], n.name);
});

test("character and boss models ship with their mtl and textures", () => {
  const names = [...new Set([...Object.values(NPC_MODEL).map((v) => v[0]), "Dragon"])];
  for (const n of names) {
    assert.ok(existsSync(`${M}${n}.obj`), `${n}.obj`);
    const mtl = readFileSync(`${M}${n}.mtl`, "utf8");
    for (const [, tex] of mtl.matchAll(/map_Kd (\S+)/g)) assert.ok(existsSync(M + tex), tex);
  }
  if (!readFileSync(`${M}Wizard.mtl`, "utf8").includes("map_Kd")) assert.fail("Wizard has no texture");
});

test("every shipped glTF points at files that exist and no leftover normal or ORM textures", async () => {
  const { readdirSync } = await import("node:fs");
  const { TREE_MODELS } = await import("../src/grid.js");
  for (const dir of ["nature", "props"]) {
    const files = readdirSync(M + dir).filter((f) => f.endsWith(".gltf"));
    assert.ok(files.length > 0, dir);
    for (const f of files) {
      const g = JSON.parse(readFileSync(`${M}${dir}/${f}`, "utf8"));
      for (const b of g.buffers) assert.ok(existsSync(`${M}${dir}/${b.uri}`), `${f} ${b.uri}`);
      for (const i of g.images ?? []) assert.ok(existsSync(`${M}${dir}/${i.uri}`), `${f} ${i.uri}`);
      for (const m of g.materials) assert.ok(!m.normalTexture && !m.pbrMetallicRoughness?.metallicRoughnessTexture, `${f} keeps a heavy texture`);
    }
  }
  for (const t of TREE_MODELS) assert.ok(existsSync(`${M}${t}.gltf`), t);
  assert.ok(existsSync(`${M}props/Torch_Metal.gltf`));
});

test("assets stay under the 15 MB budget", async () => {
  const { readdirSync, statSync } = await import("node:fs");
  const size = (d) => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(`${d}/${e.name}`) : statSync(`${d}/${e.name}`).size), 0);
  assert.ok(size("assets") < 15 * 1024 * 1024, `${(size("assets") / 1048576).toFixed(1)} MB`);
});
