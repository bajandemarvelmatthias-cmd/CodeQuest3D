import test from "node:test";
import assert from "node:assert";
import { createFx } from "../src/fx.js";

const el = () => ({ style: {}, offsetWidth: 0 });

test("fx: tint, fadebgm and unknown names", async () => {
  const stops = [];
  const tintEl = el();
  const fx = createFx({ canvas: el(), fadeEl: el(), flashEl: el(), tintEl, audio: { stop: (k) => stops.push(k) } });
  await fx.play("tint", [[51, -102, -68, 204], 1]);
  assert.equal(tintEl.style.background, "rgb(255,153,187)");
  assert.equal(tintEl.style.opacity, "1");
  await fx.play("tint", [[0, 0, 0, 0], 1]);
  assert.equal(tintEl.style.opacity, "0");
  await fx.play("fadebgm", [2]);
  assert.deepEqual(stops, ["bgm"]);
  const warn = console.warn;
  console.warn = () => {};
  await fx.play("nope"); // must not throw
  console.warn = warn;
});
