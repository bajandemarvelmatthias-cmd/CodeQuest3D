import test from "node:test";
import assert from "node:assert";
import { save, load, clear } from "../src/save.js";
import { newState } from "../src/state.js";

const fakeStore = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), m };
};
const KEY = "codequest3d.save";

test("save and load round trip, clear removes it", () => {
  const s = fakeStore();
  const st = { ...newState(), name: "Ada", vars: { 3: 25 }, switches: { 4: true } };
  assert.equal(save(st, s), true);
  assert.deepEqual(load(s), st);
  clear(s);
  assert.equal(load(s), null);
});

test("empty, corrupt, wrong version or wrong shape loads as no save", () => {
  const s = fakeStore();
  assert.equal(load(s), null);
  for (const raw of [
    "{not json",
    "null",
    JSON.stringify({ version: 99, state: newState() }),
    JSON.stringify({ version: 1, state: { ...newState(), vars: { 3: "lots" } } }),
    JSON.stringify({ version: 1, state: { ...newState(), switches: [] } }),
    JSON.stringify({ version: 1, state: { ...newState(), bossI: -1 } }),
  ]) {
    s.setItem(KEY, raw);
    assert.equal(load(s), null, raw);
  }
});

test("storage that throws does not crash the game", () => {
  const broken = {
    getItem() { throw new Error("denied"); },
    setItem() { throw new Error("full"); },
    removeItem() { throw new Error("denied"); },
  };
  assert.equal(save(newState(), broken), false);
  assert.equal(load(broken), null);
  assert.doesNotThrow(() => clear(broken));
});
