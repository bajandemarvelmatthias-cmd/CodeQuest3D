import test from "node:test";
import assert from "node:assert";
import { score, sw, vr } from "../src/state.js";
import { data, newGame, playQuizzes, playBoss } from "./helpers.js";

const maxQuizScore = data.quiz.reduce((n, q) => n + q.points, 0);
const bossScore = data.boss.spells.reduce((n, s) => n + s.points, 0);

test("headless run, every answer right: good ending, top score", () => {
  const g = newGame();
  playQuizzes(g, true);
  const last = playBoss(g, [true, true, true]);
  assert.equal(last.ending, "good");
  assert.equal(score(g.state), maxQuizScore + bossScore);
  assert.equal(vr(g.state, 2), 0);
});

test("headless run, every answer wrong: bad ending, no points, all misses counted", () => {
  const g = newGame();
  playQuizzes(g, false);
  const last = playBoss(g, [false, false, false]);
  assert.equal(last.ending, "bad");
  assert.ok(sw(g.state, 8) && !sw(g.state, 7));
  assert.equal(score(g.state), 0);
  assert.deepEqual([vr(g.state, 4), vr(g.state, 6), vr(g.state, 7)], [6, 6, 3]);
});
