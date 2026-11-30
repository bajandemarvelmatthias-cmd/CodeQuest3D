import { newState, sw, vr, setSw, setVar, getSelf, setSelf, SCORE, BOSS_HP } from "./state.js";

const CONDS = ["s1", "s2", "self"];

export function replaceTokens(text, state) {
  // shortcut: only \N[1] and \V[n] exist in the data, add codes when the data uses more
  return text.replace(/\\([NV])\[(\d+)\]/g, (_, c, n) => (c === "N" ? state.name : String(vr(state, +n))));
}

const texts = (boxes) => boxes.map((b) => ({ t: "text", ...b }));

const need = (map, key) => {
  if (!map.has(key)) throw new Error(`unknown id ${key}`);
  return map.get(key);
};

const checkIndex = (i, len) => {
  if (!Number.isInteger(i) || i < 0 || i >= len) throw new Error(`bad choice ${i}`);
};

// Pure game rules. No DOM, no three.js. Methods return "steps" (text, audio, fx, title) for the UI to play in order.
export function createGame(data, state = newState()) {
  const quizzes = new Map(data.quiz.map((q) => [q.id, q]));
  const npcs = new Map(data.npcs.map((n) => [n.id, n]));
  const checks = new Map(data.progress.checks.map((c) => [c.common, c]));
  const { boss } = data;
  const bossNpc = data.npcs.find((n) => n.pages.some((p) => p.boss)).id;

  // Applies state steps, returns the rest in their original order.
  function run(steps, npcId) {
    const out = [];
    for (const s of steps) {
      if (s.t === "switch") setSw(state, s.id, s.on);
      else if (s.t === "var") {
        if (s.op !== "add" && s.op !== "set") throw new Error(`unknown var op ${s.op}`);
        setVar(state, s.id, s.op === "add" ? vr(state, s.id) + s.n : s.n);
      } else if (s.t === "self") {
        if (!npcId) throw new Error("self switch step needs an npc");
        setSelf(state, npcId, s.ch, s.on);
      } else if (s.t === "common") out.push(...check(s.id));
      else out.push(s);
    }
    return out;
  }

  // shortcut: checks only support "variable >= n", add other tests when the data needs them
  function check(commonId) {
    const c = need(checks, commonId);
    if (sw(state, c.once) || vr(state, c.when.var) < c.when.gte) return [];
    return run(c.steps);
  }

  function matches(when, npcId) {
    for (const k in when) if (!CONDS.includes(k)) throw new Error(`unknown page condition ${k}`);
    return (
      (!when.s1 || sw(state, when.s1)) &&
      (!when.s2 || sw(state, when.s2)) &&
      (!when.self || getSelf(state, npcId, when.self))
    );
  }

  // Same as RPG Maker: the last page whose conditions match wins. Null means the npc says nothing.
  function pick(npcId) {
    const pages = need(npcs, npcId).pages;
    for (let i = pages.length - 1; i >= 0; i--) if (matches(pages[i].when, npcId)) return pages[i];
    return null;
  }

  // Same rule for doors: the last page whose conditions match wins. A page has `to` (go there) or `lines` (say it, stay).
  function pickDoor(door) {
    for (let i = door.pages.length - 1; i >= 0; i--) if (matches(door.pages[i].when, null)) return door.pages[i];
    return null;
  }

  // The `after` steps run for right and wrong answers, as in the original.
  function answer(quizId, choice, npcId) {
    const q = need(quizzes, quizId);
    checkIndex(choice, q.options.length);
    const right = choice === q.answer;
    if (right) setVar(state, SCORE, vr(state, SCORE) + q.points);
    else if (q.wrongVar) setVar(state, q.wrongVar, vr(state, q.wrongVar) + 1);
    return { right, steps: [...texts(right ? q.right : q.wrong), ...run(q.after, npcId)] };
  }

  function startBoss() {
    state.bossI = 0;
    setVar(state, BOSS_HP, boss.hp);
    setVar(state, boss.missVar, 0);
    return [{ t: "audio", kind: "bgm", name: boss.bgm }, ...texts(boss.intro)];
  }

  const spell = () => (state.bossI === null ? null : boss.spells[state.bossI]);

  // One try per spell. Good ending only if Boss HP reaches 0.
  function answerSpell(choice) {
    const sp = spell();
    if (!sp) throw new Error("boss fight not active");
    checkIndex(choice, sp.options.length);
    const right = choice === sp.answer;
    let steps;
    if (right) {
      setVar(state, SCORE, vr(state, SCORE) + sp.points);
      setVar(state, BOSS_HP, vr(state, BOSS_HP) - 1);
      steps = [...texts(sp.hit), ...sp.hitFx.map((name) => ({ t: "fx", name, args: [] }))];
    } else {
      setVar(state, boss.missVar, vr(state, boss.missVar) + 1);
      steps = texts(sp.miss);
    }
    state.bossI++;
    let ending = null;
    if (state.bossI === boss.spells.length) {
      state.bossI = null;
      ending = vr(state, BOSS_HP) === 0 ? "good" : "bad";
      steps.push(...run(ending === "good" ? boss.win : boss.lose, bossNpc));
    }
    return { right, ending, steps };
  }

  return { state, pick, pickDoor, answer, check, startBoss, spell, answerSpell };
}
