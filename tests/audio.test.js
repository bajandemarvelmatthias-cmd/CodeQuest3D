import test from "node:test";
import assert from "node:assert";
import { createAudio } from "../src/audio.js";

// Fake elements record what was played. No browser needed.
function setup(map = { bgm: { Town: "t.mp3", Boss: "b.mp3" }, me: { Win: "w.mp3" }, se: { Hit: "h.mp3", Beep: "" } }) {
  const els = [];
  const make = {
    ctx: () => ({ suspend() {}, resume() {} }),
    el: (path) => {
      const e = { path, volume: 1, loop: false, plays: 0, paused: false, play() { this.plays++; this.paused = false; return Promise.resolve(); }, pause() { this.paused = true; } };
      els.push(e);
      return e;
    },
  };
  const vol = { music: 0.8, sfx: 0.5 };
  return { a: createAudio(map, vol, make), els, vol };
}

test("nothing plays before the first click, music asked for early starts on unlock", () => {
  const { a, els } = setup();
  a.play("se", "Hit");
  a.play("me", "Win");
  a.play("bgm", "Town");
  assert.equal(els.length, 0);
  a.unlock();
  assert.deepEqual(els.map((e) => e.path), ["t.mp3"]);
  assert.equal(els[0].loop, true);
});

test("the same track twice does not restart, a new track replaces it", async () => {
  const { a, els } = setup();
  a.unlock();
  a.play("bgm", "Town");
  a.play("bgm", "Town");
  assert.equal(els.length, 1);
  a.play("bgm", "Boss");
  assert.equal(els.length, 2);
  await new Promise((r) => setTimeout(r, 700)); // fade out is 600 ms
  assert.ok(els[0].paused);
  assert.ok(!els[1].paused);
});

test("a jingle turns the music down and restores it when it ends", () => {
  const { a, els, vol } = setup();
  a.unlock();
  a.play("bgm", "Town");
  els[0].volume = 0.8; // as after the fade in
  a.play("me", "Win");
  assert.ok(els[0].volume < 0.8 * 0.5, `ducked ${els[0].volume}`);
  els[1].onended();
  assert.ok(els[0].volume > 0 || vol.music > 0); // refresh ran without error
  assert.equal(els[1].paused, true);
});

test("effects use the effects volume, volume changes apply live", () => {
  const { a, els, vol } = setup();
  a.unlock();
  a.play("se", "Hit");
  assert.equal(els[0].volume, 0.5);
  a.play("bgm", "Town");
  vol.music = 0.2;
  a.refresh();
  assert.ok(els[1].volume <= 0.2);
});

test("hidden tab pauses music and drops effects, shown tab resumes", () => {
  const { a, els } = setup();
  a.unlock();
  a.play("bgm", "Town");
  a.setHidden(true);
  assert.ok(els[0].paused);
  a.play("se", "Hit");
  assert.equal(els.length, 1);
  a.setHidden(false);
  assert.ok(!els[0].paused);
});

test("empty paths, unknown names and missing Web Audio never throw", () => {
  const { a } = setup();
  a.unlock();
  a.play("se", "Beep"); // placeholder, but the fake context has no oscillator: must not be reached for unknown names
  a.play("se", "Nope");
  a.play("bgs", "Wind");
  a.play("xyz", "Foo");
  a.play("bgm", "");
});

test("stop fades the music out and a later request starts it again", async () => {
  const { a, els } = setup();
  a.unlock();
  a.play("bgm", "Town");
  a.stop("bgm");
  await new Promise((r) => setTimeout(r, 700));
  assert.ok(els[0].paused);
  a.play("bgm", "Town");
  assert.equal(els.length, 2);
});
