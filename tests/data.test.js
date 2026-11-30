import test from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";

const load = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"));
const quiz = load("quiz.json");
const npcs = load("npcs.json");
const doors = load("doors.json");
const maps = load("maps.json");
const boss = load("boss.json");

test("quiz counts: 6 concept, 6 bug, 2 unscored", () => {
  const n = (k) => quiz.filter((q) => q.kind === k).length;
  assert.deepEqual([n("concept"), n("bug"), n("unscored")], [6, 6, 2]);
});

test("every answer is a valid option and scored quizzes have points", () => {
  for (const q of quiz) {
    assert.ok(Number.isInteger(q.answer) && q.answer < q.options.length, q.id);
    if (q.kind !== "unscored") assert.ok(q.points > 0, q.id);
  }
});

test("every quiz is used by an npc page", () => {
  const used = new Set(npcs.flatMap((n) => n.pages.map((p) => p.quiz)));
  for (const q of quiz) assert.ok(used.has(q.id), q.id);
});

test("boss has 3 spells, HP 3, valid answers", () => {
  assert.equal(boss.spells.length, 3);
  assert.equal(boss.hp, 3);
  for (const s of boss.spells) assert.ok(s.answer >= 0 && s.answer < s.options.length);
});

test("every door leads to a real map", () => {
  const ids = new Set(maps.map((m) => m.id));
  for (const d of doors) for (const p of d.pages) if (p.to) assert.ok(ids.has(p.to.map), `${d.map}:${d.x},${d.y}`);
});

test("cutscenes: intro, good and bad each have lines", () => {
  const c = load("cutscenes.json");
  for (const k of ["intro", "good", "bad"]) assert.ok(Array.isArray(c[k]) && c[k].length && c[k].every((t) => typeof t === "string" && t));
});
