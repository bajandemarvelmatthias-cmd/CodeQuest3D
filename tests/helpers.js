import { readFileSync } from "node:fs";
import { createGame } from "../src/game.js";

const load = (f) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), "utf8"));
export const data = { quiz: load("quiz"), npcs: load("npcs"), progress: load("progress"), boss: load("boss") };

export const newGame = (name = "Ada") => {
  const g = createGame(data);
  g.state.name = name;
  return g;
};

const wrongOf = (q) => (q.answer + 1) % q.options.length;

// Talk to every npc again and again until no new quiz shows up. `only` limits which quizzes are answered.
export function playQuizzes(g, right, only = () => true) {
  const done = new Set();
  for (let moved = true; moved; ) {
    moved = false;
    for (const n of data.npcs) {
      const page = g.pick(n.id);
      const q = page?.quiz && data.quiz.find((x) => x.id === page.quiz);
      if (!q || done.has(q.id) || !only(q)) continue;
      done.add(q.id);
      moved = true;
      g.answer(q.id, right ? q.answer : wrongOf(q), n.id);
    }
  }
  return done;
}

// `hits` is one boolean per spell. Returns the last result (the one with the ending).
export function playBoss(g, hits) {
  g.startBoss();
  let last;
  for (const hit of hits) {
    const sp = g.spell();
    last = g.answerSpell(hit ? sp.answer : (sp.answer + 1) % sp.options.length);
  }
  return last;
}

export const BOSS_NPC = data.npcs.find((n) => n.pages.some((p) => p.boss)).id;
