import test from "node:test";
import assert from "node:assert";
import { score, fragments, objective, setSw, sw } from "../src/state.js";
import { createFlow } from "../src/flow.js";
import { data, newGame, playQuizzes, BOSS_NPC } from "./helpers.js";

// A fake UI that records every box and answers choices with `pick(options)`.
function fakeUI(pick) {
  const log = [];
  return {
    log,
    ended: 0,
    say: async (box, opts = {}) => void log.push({ box, ...opts }),
    choose: async (options) => pick(options),
    end() { this.ended++; },
    notice() {},
  };
}

function firstQuizNpc(g) {
  const n = data.npcs.find((n) => g.pick(n.id)?.quiz);
  return { id: n.id, q: data.quiz.find((q) => q.id === g.pick(n.id).quiz) };
}

test("talk: right answer shows the snippet as code, colours the result, adds points", async () => {
  const g = newGame();
  const { id, q } = firstQuizNpc(g);
  const ui = fakeUI(() => q.answer);
  await createFlow({ game: g, ui, data, onChange() {} }).talk(id);
  assert.equal(ui.log.filter((l) => l.code).length, 1);
  assert.equal(ui.log.find((l) => l.code).box, q.intro.at(-1));
  assert.equal(ui.log.filter((l) => l.tone === "right").length, q.right.length);
  assert.equal(score(g.state), q.points);
  assert.equal(ui.ended, 1);
});

test("talk: wrong answer shows the explanation and no points", async () => {
  const g = newGame();
  const { id, q } = firstQuizNpc(g);
  const ui = fakeUI(() => (q.answer + 1) % q.options.length);
  await createFlow({ game: g, ui, data, onChange() {} }).talk(id);
  assert.equal(ui.log.filter((l) => l.tone === "wrong").length, q.wrong.length);
  assert.equal(score(g.state), 0);
});

test("talk: a failure still closes the dialogue", async () => {
  const g = newGame();
  const { id } = firstQuizNpc(g);
  const ui = fakeUI(() => 99); // bad choice index makes game.answer throw
  await createFlow({ game: g, ui, data, onChange() {} }).talk(id);
  assert.equal(ui.ended, 1);
});

test("hud: fragments and objective follow the switches", () => {
  const g = newGame();
  assert.equal(fragments(g.state), 0);
  assert.match(objective(g.state), /Elder Print/);
  setSw(g.state, 2, true);
  assert.match(objective(g.state), /questions/);
  setSw(g.state, 4, true);
  setSw(g.state, 5, true);
  assert.equal(fragments(g.state), 2);
  setSw(g.state, 6, true);
  assert.match(objective(g.state), /Lord Glitch/);
  setSw(g.state, 7, true);
  assert.equal(fragments(g.state), 3);
  assert.match(objective(g.state), /over/);
});

// Boss fight through the flow. `picks` are the answers in order, the first one answers the Yes or Not yet prompt.
async function fight(picks, boot = (g) => playQuizzes(g, true)) {
  const g = newGame();
  boot(g);
  const ui = fakeUI(() => picks.shift());
  const fxLog = [];
  const ended = [];
  ui.showEnding = async (good, finalScore) => (ended.push({ good, finalScore }), "title");
  await createFlow({ game: g, ui, data, onChange() {}, fx: { play: async (n) => void fxLog.push(n) }, onEnd: (p) => ended.push(p) }).talk(BOSS_NPC);
  return { g, ui, fxLog, ended };
}

test("boss: Not yet starts nothing", async () => {
  const { g, ended } = await fight([1]);
  assert.equal(g.state.bossI, null);
  assert.equal(ended.length, 0);
});

test("boss: three right answers shake the screen and end well", async () => {
  const { g, fxLog, ended } = await fight([0, ...data.boss.spells.map((s) => s.answer)]);
  assert.equal(fxLog.filter((n) => n === "shake").length, 3);
  assert.ok(fxLog.includes("flash") && fxLog.includes("fadebgm"));
  assert.ok(sw(g.state, 7));
  assert.deepEqual(ended[0], { good: true, finalScore: score(g.state) });
  assert.equal(ended[1], "title"); // onEnd got the pick
});

test("boss: one wrong answer ends badly with a tint", async () => {
  const { fxLog, ended, g } = await fight([0, data.boss.spells[0].answer, (data.boss.spells[1].answer + 1) % 4, data.boss.spells[2].answer]);
  assert.ok(fxLog.includes("tint"));
  assert.ok(sw(g.state, 8));
  assert.equal(ended[0].good, false);
});
