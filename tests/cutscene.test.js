import test from "node:test";
import assert from "node:assert";
import { createCutscene } from "../src/cutscene.js";

const el = () => ({ style: {}, hidden: true, offsetWidth: 0, textContent: "", classList: { add() {}, remove() {} }, focus() {} });

function setup() {
  const keys = [];
  globalThis.addEventListener = (t, f) => keys.push(f);
  globalThis.removeEventListener = (t, f) => keys.splice(keys.indexOf(f), 1);
  const skipBtn = el();
  const root = el();
  const c = createCutscene({ root, caption: el(), skipBtn, canvas: el(), body: { classList: { add() {}, remove() {} } } });
  return { c, skipBtn, root, keys };
}

test("cutscene: the Skip button ends it at once and closes the bars", async () => {
  const { c, skipBtn, root, keys } = setup();
  const p = c.play("intro", ["a long line that would take seconds"]);
  assert.ok(c.isActive() && !root.hidden);
  skipBtn.onclick();
  await p;
  assert.ok(!c.isActive() && root.hidden);
  assert.equal(keys.length, 0); // the key listener is gone
});

test("cutscene: keys are swallowed, and ignored in the first moments", async () => {
  const { c, keys, skipBtn } = setup();
  const p = c.play("good", ["line"]);
  let stopped = 0;
  keys[0]({ code: "Escape", repeat: false, stopImmediatePropagation: () => stopped++, preventDefault() {} });
  assert.equal(stopped, 1);
  assert.ok(c.isActive()); // too early to skip
  assert.ok(c.isActive());
  skipBtn.onclick(); // the button has no guard
  await p;
});

test("cutscene: no lines means no scene", async () => {
  const { c } = setup();
  await c.play("bad", []);
  assert.ok(!c.isActive());
});
