// One-off. Reads the RPG Maker data and writes clean JSON into data/.
// Usage: node tools/extract.mjs [path to original data folder]   (default: legacy/data)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const IN = process.argv[2] ?? "legacy/data";
const OUT = "data";
mkdirSync(OUT, { recursive: true });
const read = (f) => JSON.parse(readFileSync(`${IN}/${f}`, "utf8"));
const write = (f, v) => writeFileSync(`${OUT}/${f}`, JSON.stringify(v, null, 2) + "\n");

const FX = { 221: "fadeout", 222: "fadein", 223: "tint", 224: "flash", 225: "shake", 230: "wait", 242: "fadebgm" };
const AUDIO = { 241: "bgm", 245: "bgs", 249: "me", 250: "se" };
const TRIGGER = ["action", "touch", "eventTouch", "auto", "parallel"];

// Flat command list to steps. Choice and if bodies nest by indent.
function parse(list, start = 0, indent = 0) {
  const steps = [];
  let i = start;
  for (; i < list.length && list[i].indent >= indent; i++) {
    const c = list[i];
    const p = c.parameters;
    if (c.code === 101) {
      const lines = [];
      while (list[i + 1]?.code === 401) lines.push(list[++i].parameters[0]);
      steps.push({ t: "text", speaker: p[4], face: p[0], faceIndex: p[1], lines });
    } else if (c.code === 102) {
      const step = { t: "choice", options: p[0], branches: [] };
      for (i++; !(list[i].code === 404 && list[i].indent === c.indent); ) {
        const r = parse(list, i + 1, c.indent + 1);
        step.branches.push(r.steps);
        i = r.end;
      }
      steps.push(step);
    } else if (c.code === 111) {
      const step = { t: "if", cond: p, then: [], else: [] };
      let r = parse(list, i + 1, c.indent + 1);
      step.then = r.steps;
      i = r.end;
      if (list[i].code === 411) {
        r = parse(list, i + 1, c.indent + 1);
        step.else = r.steps;
        i = r.end;
      }
      steps.push(step); // list[i] is the end marker, the loop skips it
    } else if (c.code === 121) steps.push({ t: "switch", id: p[0], on: p[2] === 0 });
    else if (c.code === 122) {
      if (p[3] !== 0) throw new Error("variable operand is not a constant");
      steps.push({ t: "var", id: p[0], op: ["set", "add", "sub"][p[2]], n: p[4] });
    } else if (c.code === 123) steps.push({ t: "self", ch: p[0], on: p[1] === 0 });
    else if (c.code === 117) steps.push({ t: "common", id: p[0] });
    else if (c.code === 201) steps.push({ t: "transfer", map: p[1], x: p[2], y: p[3], dir: p[4] });
    else if (AUDIO[c.code]) steps.push({ t: "audio", kind: AUDIO[c.code], name: p[0].name });
    else if (FX[c.code]) steps.push({ t: "fx", name: FX[c.code], args: p });
    else if (c.code === 303) steps.push({ t: "nameInput" });
    else if (c.code === 205 && p[0] === -1) steps.push({ t: "pushBack" });
    else if (c.code === 354) steps.push({ t: "title" });
  }
  return { steps, end: i };
}

function when(c) {
  const w = {};
  if (c.switch1Valid) w.s1 = c.switch1Id;
  if (c.switch2Valid) w.s2 = c.switch2Id;
  if (c.variableValid) w.var = { id: c.variableId, gte: c.variableValue };
  if (c.selfSwitchValid) w.self = c.selfSwitchCh;
  return w;
}

const boxes = (steps) => steps.filter((s) => s.t === "text").map(({ t, ...b }) => b);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const box = (...lines) => ({ speaker: "", face: "", faceIndex: 0, lines });

// The right answer is the branch that adds points (an add bigger than 1).
function buildQuiz(npc, map, steps) {
  const at = steps.findIndex((s) => s.t === "choice");
  const ch = steps[at];
  const pointsOf = (br) => br.find((s) => s.t === "var" && s.op === "add" && s.n > 1);
  const answer = ch.branches.findIndex(pointsOf);
  const wrongBr = ch.branches.filter((_, i) => i !== answer);
  const after = steps.slice(at + 1);
  const afterVars = after.filter((s) => s.t === "var").map((s) => s.id);
  const kind = afterVars.includes(1) ? "concept" : afterVars.includes(5) ? "bug" : "unscored";
  const pts = answer < 0 ? null : pointsOf(ch.branches[answer]);
  const q = {
    id: `${slug(npc)}-${kind}`,
    npc,
    map,
    kind,
    intro: boxes(steps.slice(0, at)),
    options: ch.options,
    answer: answer < 0 ? null : answer,
    points: pts ? pts.n : 0,
    wrongVar: wrongBr.flat().find((s) => s.t === "var")?.id ?? null,
    right: answer < 0 ? [] : boxes(ch.branches[answer]),
    wrong: boxes(wrongBr.find((br) => boxes(br).length) ?? []),
    after,
  };
  if (pts && pts.id !== 3) q.fixed = `original added the points to variable ${pts.id}, now they go to Score (3)`;
  return q;
}

function buildBoss(steps) {
  const ready = steps.find((s) => s.t === "choice");
  const body = ready.branches[0];
  const boss = {
    prompt: boxes(steps.slice(0, steps.indexOf(ready))),
    yes: ready.options[0],
    no: ready.options[1],
    hp: 0,
    missVar: 7,
    bgm: null,
    intro: [],
    spells: [],
    win: [],
    lose: [],
  };
  let buf = [];
  for (const s of body) {
    if (s.t === "audio" && s.kind === "bgm") boss.bgm = s.name;
    else if (s.t === "var" && s.id === 2 && s.op === "set") boss.hp = s.n;
    else if (s.t === "text") {
      if (s.lines[0].includes("casts a buggy spell")) {
        if (!boss.spells.length) boss.intro = boxes(buf);
        buf = [];
      }
      buf.push(s);
    } else if (s.t === "choice") {
      const hit = s.branches.findIndex((br) => br.some((x) => x.t === "var" && x.id === 2));
      boss.spells.push({
        intro: boxes(buf),
        options: s.options,
        answer: hit,
        points: s.branches[hit].find((x) => x.t === "var" && x.id === 3).n,
        hit: boxes(s.branches[hit]),
        hitFx: s.branches[hit].filter((x) => x.t === "fx").map((x) => x.name),
        miss: boxes(s.branches.find((br, i) => i !== hit && boxes(br).length)),
      });
      buf = [];
    } else if (s.t === "if") {
      if (s.cond.join() !== "1,2,0,0,0") throw new Error("boss end check changed");
      boss.win = s.then;
      boss.lose = s.else;
    }
  }
  return boss;
}

const mapInfos = read("MapInfos.json").filter(Boolean);
const maps = [], npcs = [], doors = [], quizzes = [];
let boss, story;
const audio = { bgm: {}, bgs: {}, me: {}, se: {} };
const seeAudio = (list) => {
  for (const c of list) if (AUDIO[c.code]) audio[AUDIO[c.code]][c.parameters[0].name] = "";
};

for (const info of mapInfos) {
  const m = read(`Map${String(info.id).padStart(3, "0")}.json`);
  maps.push({
    id: info.id,
    name: info.name,
    width: m.width,
    height: m.height,
    bgm: m.autoplayBgm ? m.bgm.name : null,
    bgs: m.autoplayBgs ? m.bgs.name : null,
  });
  if (m.autoplayBgm) audio.bgm[m.bgm.name] = "";
  if (m.autoplayBgs) audio.bgs[m.bgs.name] = "";

  for (const e of m.events.filter(Boolean)) {
    for (const pg of e.pages) seeAudio(pg.list);
    const pages = e.pages.map((pg) => ({ w: when(pg.conditions), trigger: TRIGGER[pg.trigger], steps: parse(pg.list).steps }));
    const all = pages.flatMap((p) => p.steps);

    if (info.name === "Cutscene") {
      const steps = [];
      for (const s of pages[0].steps) {
        if (s.t === "choice") steps.at(-1).lines.pop(); // drop "Who are you?", the Boy or Girl choice is cut
        else if (s.t === "transfer") story = { start: { map: s.map, x: s.x, y: s.y, dir: s.dir } };
        else steps.push(s);
      }
      story.steps = steps;
    } else if (all.some((s) => s.t === "transfer")) {
      doors.push({
        map: info.id,
        x: e.x,
        y: e.y,
        pages: pages.map((p) => {
          const to = p.steps.find((s) => s.t === "transfer");
          if (to) {
            const se = p.steps.find((s) => s.t === "audio" && s.kind === "se")?.name;
            return { when: p.w, to: { map: to.map, x: to.x, y: to.y, dir: to.dir }, se };
          }
          return { when: p.w, lines: boxes(p.steps), pushBack: p.steps.some((s) => s.t === "pushBack") || undefined };
        }),
      });
    } else if (all.some((s) => s.t === "text" || s.t === "choice")) {
      const sprite = e.pages.map((pg) => pg.image).find((im) => im.characterName);
      const first = all.find((s) => s.t === "text" && s.speaker)?.speaker;
      const name = /^EV\d+$/.test(e.name) ? first ?? e.name : e.name;
      npcs.push({
        id: `${info.id}:${e.id}`,
        map: info.id,
        name,
        x: e.x,
        y: e.y,
        sprite: sprite && { name: sprite.characterName, index: sprite.characterIndex, dir: sprite.direction },
        pages: pages.map((p) => {
          const pg = { when: p.w, trigger: p.trigger };
          if (p.steps.some((s) => s.t === "choice")) {
            if (name === "Lord Glitch") {
              boss = buildBoss(p.steps);
              pg.boss = true;
            } else {
              const q = buildQuiz(name, info.id, p.steps);
              quizzes.push(q);
              pg.quiz = q.id;
            }
          } else {
            pg.lines = boxes(p.steps);
            if (p.steps.some((s) => s.t === "pushBack")) pg.pushBack = true;
          }
          return pg;
        }),
      });
    }
  }
}

// Fixes found while reading the original data.
const STUBS = {
  // The original has the question but empty answer branches. Answer and feedback below are inferred, please review.
  "innkeeper-endless-unscored": {
    answer: 3,
    right: [box("Correct!", "rooms++ makes the loop end after 5 rounds.")],
    wrong: [box("Incorrect! The correct answer is:", "Add rooms++; inside the loop", "rooms never grows, so the loop never ends.")],
  },
  "barkeep-logic-unscored": {
    answer: 1,
    right: [box("Correct!", ">= also counts exactly 3 drinks.")],
    wrong: [box("Incorrect! The correct answer is:", "Change > to >=", "3 or more drinks needs >=, so exactly 3 counts.")],
  },
};
for (const q of quizzes) if (STUBS[q.id]) Object.assign(q, STUBS[q.id], { inferred: true });
// Typo in the Ferryman snippet: colon instead of semicolon.
const quizOut = JSON.parse(JSON.stringify(quizzes).replaceAll("crossRiver(): }", "crossRiver(); }"));

// Progress rules live in common events: when a counter reaches N, restore a fragment.
const sys = read("System.json");
const names = (a) => Object.fromEntries(a.map((n, i) => [i, n]).filter(([i, n]) => i && n));
const clean = (steps) => steps.filter((s) => !(s.t === "if" && !s.then.length && !s.else.length));
const checks = read("CommonEvents.json")
  .filter((c) => c && c.list.length > 1)
  .map((c) => {
    seeAudio(c.list);
    const top = parse(c.list).steps[0];
    const [type, id, , n, op] = top.cond;
    if (type !== 1 || op !== 1) throw new Error(`common event ${c.id} is not "variable >= N"`);
    const steps = clean(top.then);
    // The original guard was empty, so the first switch it turns on becomes the "only once" guard.
    return { common: c.id, name: c.name, when: { var: id, gte: n }, once: steps.find((s) => s.t === "switch" && s.on)?.id, steps };
  });

const sorted = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, ""]));
write("maps.json", maps);
write("quiz.json", quizOut);
write("npcs.json", npcs);
write("doors.json", doors);
write("progress.json", { switches: names(sys.switches), variables: names(sys.variables), checks });
write("boss.json", boss);
write("story.json", story);
write("audio.json", { _note: "Fill each key with a file path. Stock RPG Maker audio is not reusable.", bgm: sorted(audio.bgm), bgs: sorted(audio.bgs), me: sorted(audio.me), se: sorted(audio.se) });
console.log(`maps ${maps.length}, npcs ${npcs.length}, doors ${doors.length}, quizzes ${quizzes.length}, spells ${boss.spells.length}`);
