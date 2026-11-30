import test from "node:test";
import assert from "node:assert";
import { defaults, clean, rebind, loadSettings, saveSettings, textMs, RANGE } from "../src/settings.js";

const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
};
const broken = { getItem() { throw new Error("off"); }, setItem() { throw new Error("off"); } };

test("clean clamps every value into range and drops junk", () => {
  const s = clean({ sens: 99, fov: -5, music: 7, sfx: "loud", textSpeed: 99.4, invertY: "yes", extra: 1 });
  assert.equal(s.sens, RANGE.sens[1]);
  assert.equal(s.fov, RANGE.fov[0]);
  assert.equal(s.music, 1);
  assert.equal(s.sfx, defaults().sfx);
  assert.equal(s.textSpeed, 10);
  assert.equal(s.invertY, false);
  assert.ok(!("extra" in s));
});

test("clean falls back to defaults for null, strings and arrays", () => {
  for (const bad of [null, undefined, "x", 5, []]) assert.deepEqual(clean(bad), defaults());
});

test("clean rejects reserved keys and duplicate keys", () => {
  assert.equal(clean({ keys: { forward: "Escape" } }).keys.forward, "KeyW");
  assert.deepEqual(clean({ keys: { forward: "KeyZ", back: "KeyZ" } }).keys, defaults().keys);
  assert.equal(clean({ keys: { forward: "ArrowUp" } }).keys.forward, "ArrowUp");
});

test("rebind accepts a free key, refuses a used or reserved one, never mutates", () => {
  const keys = defaults().keys;
  assert.equal(rebind(keys, "interact", "KeyF").keys.interact, "KeyF");
  assert.equal(keys.interact, "KeyE");
  assert.match(rebind(keys, "interact", "KeyW").error, /Move forward/);
  assert.ok(rebind(keys, "interact", "Escape").error);
  assert.ok(rebind(keys, "interact", "Digit1").error);
  assert.equal(rebind(keys, "forward", "KeyW").keys.forward, "KeyW"); // same key on the same action is fine
  assert.throws(() => rebind(keys, "fly", "KeyJ"));
});

test("settings survive a save and load", () => {
  const store = memory();
  const s = { ...defaults(), fov: 90, invertY: true, textSpeed: 8 };
  assert.ok(saveSettings(s, store));
  assert.deepEqual(loadSettings(store), s);
});

test("corrupt, old-version or unavailable storage gives defaults", () => {
  const store = memory();
  store.setItem("codequest3d.settings", "{not json");
  assert.deepEqual(loadSettings(store), defaults());
  store.setItem("codequest3d.settings", JSON.stringify({ version: 0, settings: { fov: 90 } }));
  assert.deepEqual(loadSettings(store), defaults());
  assert.deepEqual(loadSettings(broken), defaults());
  assert.equal(saveSettings(defaults(), broken), false);
});

test("sprint and jump have defaults, Space can be bound, sprint mode is checked", () => {
  const d = defaults();
  assert.equal(d.keys.jump, "Space");
  assert.equal(d.sprintMode, "hold");
  assert.equal(clean({ sprintMode: "toggle" }).sprintMode, "toggle");
  assert.equal(clean({ sprintMode: "banana" }).sprintMode, "hold");
  assert.equal(clean({ shadows: false }).shadows, false);
  assert.equal(clean({}).shadows, true);
});

test("default text speed matches the old constant", () => assert.equal(textMs(defaults()), 25));

test("view is first or third person, anything else is first", () => {
  assert.equal(clean({ view: "third" }).view, "third");
  for (const bad of ["x", 3, null, undefined]) assert.equal(clean({ view: bad }).view, "first");
});

test("hero is one of the listed characters, anything else is the Warrior", () => {
  assert.equal(clean({ hero: "Wizard" }).hero, "Wizard");
  for (const bad of ["Dragon", "", 3, null]) assert.equal(clean({ hero: bad }).hero, "Warrior");
});

test("every character has a line in the character menu", async () => {
  const { HERO_INFO } = await import("../src/heroui.js");
  const { HEROES } = await import("../src/settings.js");
  for (const h of HEROES) assert.ok(HERO_INFO[h], h);
});
