import test from "node:test";
import assert from "node:assert";
import { replaceTokens } from "../src/game.js";
import { setSw, setSelf, vr, sw, score } from "../src/state.js";
import { data, newGame, playQuizzes, playBoss, BOSS_NPC } from "./helpers.js";

const GUARD = "2:19";
const CHIEF = "4:7";

test("tokens: player name and variable", () => {
  const g = newGame("Ada");
  g.state.vars[3] = 40;
  assert.equal(replaceTokens("Hi \\N[1], score \\V[3]!", g.state), "Hi Ada, score 40!");
});

test("page picker: last matching page wins, follows guard progress", () => {
  const g = newGame();
  assert.equal(g.pick(GUARD).trigger, "touch");
  setSw(g.state, 2, true);
  assert.equal(g.pick(GUARD).quiz, "guard-boole-concept");
  setSelf(g.state, GUARD, "A", true);
  assert.ok(g.pick(GUARD).lines);
  setSw(g.state, 3, true);
  assert.equal(g.pick(GUARD).quiz, "guard-boole-bug");
});

test("page picker: unknown npc and unknown condition throw", () => {
  const g = newGame();
  assert.throws(() => g.pick("nope"));
  const bad = { pages: [{ when: { var1: 3 } }] };
  data.npcs.push({ id: "x", ...bad });
  try {
    assert.throws(() => newGame().pick("x"));
  } finally {
    data.npcs.pop();
  }
});

test("quiz: right adds points, wrong counts, after steps run either way", () => {
  const g = newGame();
  const right = g.answer("guard-boole-concept", 2, GUARD);
  assert.ok(right.right);
  assert.equal(score(g.state), 10);
  assert.equal(vr(g.state, 1), 1);
  const wrong = g.answer("guard-boole-bug", 0, GUARD);
  assert.ok(!wrong.right);
  assert.equal(score(g.state), 10);
  assert.equal(vr(g.state, 6), 1);
  assert.ok(wrong.steps[0].t === "text");
});

test("quiz: bad choice throws, unscored quiz changes no counters", () => {
  const g = newGame();
  assert.throws(() => g.answer("guard-boole-concept", 9, GUARD));
  assert.throws(() => g.answer("guard-boole-concept", 1.5, GUARD));
  g.answer("innkeeper-endless-unscored", 0, "any");
  g.answer("innkeeper-endless-unscored", 1, "any");
  assert.equal(score(g.state), 0);
  assert.equal(vr(g.state, 4) + vr(g.state, 6), 0);
});

test("fragment 1 and 2 fire once, unlock stages, chief page changes", () => {
  const g = newGame();
  playQuizzes(g, true, (q) => q.kind !== "bug");
  assert.ok(sw(g.state, 4) && sw(g.state, 3) && !sw(g.state, 5));
  assert.deepEqual(g.check(1), []);
  playQuizzes(g, true);
  assert.ok(sw(g.state, 5) && sw(g.state, 6));
  assert.deepEqual(g.check(2), []);
  assert.ok(g.pick(CHIEF).lines[0].lines[0].includes("restored two fragments"));
});

test("boss: all 3 right is the good ending and wins the fight room", () => {
  const g = newGame();
  playQuizzes(g, true);
  assert.equal(g.pick(BOSS_NPC).boss, true);
  const last = playBoss(g, [true, true, true]);
  assert.equal(last.ending, "good");
  assert.ok(sw(g.state, 7) && !sw(g.state, 8));
  assert.equal(g.state.bossI, null);
  assert.deepEqual(g.pick(BOSS_NPC).lines, []); // self switch A is on, no second fight
});

test("boss: one miss is the bad ending", () => {
  const g = newGame();
  playQuizzes(g, true);
  const last = playBoss(g, [true, false, true]);
  assert.equal(last.ending, "bad");
  assert.ok(sw(g.state, 8) && !sw(g.state, 7));
  assert.equal(vr(g.state, 7), 1);
  assert.equal(last.steps.at(-1).t, "title");
});

test("boss: answer before start and bad choice throw", () => {
  const g = newGame();
  assert.throws(() => g.answerSpell(0));
  g.startBoss();
  assert.throws(() => g.answerSpell(-1));
});
