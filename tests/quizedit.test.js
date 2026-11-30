import test from "node:test";
import assert from "node:assert";
import { data } from "./helpers.js";
import { createGame } from "../src/game.js";
import { pristine, applyEdits, listItems, check, fromForm, createQuizStore, spellId } from "../src/quizedit.js";

const fakeStore = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
};
const fresh = () => {
  const live = structuredClone({ quiz: data.quiz, boss: data.boss });
  return { live, base: pristine(live), view: () => ({ quiz: live.quiz, spells: live.boss.spells }) };
};
const edit = { q: "Which keyword is the other branch?", code: "if (a) { x(); }\n__ { y(); }", options: ["elif", "else", "when"], answer: 1, explain: "else is the other branch." };

test("the editor lists 14 quizzes and 3 spells, and an unedited item round trips", () => {
  const { view } = fresh();
  const items = listItems(view());
  assert.equal(items.length, 17);
  assert.equal(items[0].answer, 2);
  assert.equal(items[0].explain, "(else runs when the if condition is false.)");
});

test("an edit changes the question, the answer and the wrong box, and the game uses it", () => {
  const { live, base, view } = fresh();
  applyEdits(base, live, { "guard-boole-concept": edit });
  const q = live.quiz[0];
  assert.deepEqual(q.options, edit.options);
  assert.equal(q.intro.at(-1).lines.join("\n"), edit.code);
  assert.deepEqual(q.wrong[0].lines, ["Incorrect! The correct answer is:", "else", "else is the other branch."]);
  const item = listItems(view())[0];
  assert.deepEqual([item.answer, item.explain], [1, "else is the other branch."]);
  const g = createGame({ ...live, npcs: data.npcs, progress: data.progress });
  assert.equal(g.answer("guard-boole-concept", 1, "guard-boole").right, true); // the new right answer
  assert.equal(g.answer("guard-boole-concept", 2, "guard-boole").right, false); // the old one
});

test("no explanation leaves the wrong box with just the answer, and the editor reads it back as empty", () => {
  const { live, base, view } = fresh();
  applyEdits(base, live, { [spellId(0)]: { ...edit, explain: "" } });
  assert.deepEqual(live.boss.spells[0].miss[0].lines, ["Wrong! Glitch laughs!", "The bug was:", "else"]);
  assert.equal(listItems(view())[14].explain, "");
});

test("removing an edit puts the original back", () => {
  const { live, base } = fresh();
  applyEdits(base, live, { "guard-boole-concept": edit });
  applyEdits(base, live, {});
  assert.deepEqual(live.quiz, data.quiz);
});

test("check and fromForm refuse bad edits and drop blank trailing answers", () => {
  for (const bad of [null, { ...edit, q: " " }, { ...edit, code: "" }, { ...edit, options: ["only"] }, { ...edit, options: ["a", " "] }, { ...edit, answer: 5 }, { ...edit, explain: "x".repeat(201) }]) assert.notEqual(check(bad), "");
  assert.equal(check(edit), "");
  const ok = fromForm({ ...edit, options: ["a", "b", "", ""], correct: 1 });
  assert.deepEqual([ok.edit.options, ok.edit.answer], [["a", "b"], 1]);
  assert.ok(fromForm({ ...edit, options: ["a", "b", "", ""], correct: 2 }).error); // ticked a blank answer
});

test("the store saves for admins only and ignores junk on load", () => {
  const s = fakeStore();
  const denied = createQuizStore({ store: s, can: () => false });
  assert.equal(denied.save("guard-boole-concept", edit).ok, false);
  assert.deepEqual(denied.load(), {});
  const admin = createQuizStore({ store: s, can: () => true });
  assert.equal(admin.save("guard-boole-concept", edit).ok, true);
  assert.equal(admin.save("guard-boole-bug", { ...edit, options: ["x"] }).ok, false);
  assert.equal(denied.reset("guard-boole-concept").ok, false);
  assert.deepEqual(Object.keys(admin.load()), ["guard-boole-concept"]);
  s.setItem("codequest3d.quizedits", JSON.stringify({ a: { q: 1 }, b: edit, c: "x" }));
  assert.deepEqual(Object.keys(admin.load()), ["b"]);
  s.setItem("codequest3d.quizedits", "{broken");
  assert.deepEqual(admin.load(), {});
  assert.equal(admin.reset("b").ok, true);
});
