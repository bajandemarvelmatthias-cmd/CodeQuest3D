// Admin edits to the quiz questions, the answers, and the explanation a wrong answer gets. Covers the 14 villager quizzes and the 3 boss spells.
// The JSON in data/ is never changed. Edits are kept in localStorage and laid over it at start, in place, so a running game picks them up too.
// shortcut: one set of edits for the whole browser (all accounts share it), and one explanation per question, not per wrong choice. Upgrade when edits must follow the admin to another machine.
const KEY = "codequest3d.quizedits";
const LIM = { q: 400, code: 400, opt: 80, explain: 200 };
const MAX_OPTIONS = 4; // the answer keys 1 to 4 and the choice list are built for four

export const spellId = (i) => `boss-spell-${i}`;

// A copy of what the files said, taken once before any edit. Reset and re-apply always start from it.
export const pristine = (data) => structuredClone({ quiz: data.quiz, spells: data.boss.spells });

const text = (box) => box.lines.join(" ").trim();

// What the editor shows for one quiz or spell. The last intro box is the code, the boxes before it are the question.
// The explanation is the last line of the wrong box, unless that line is just the answer (an edit with no explanation ends that way).
function fieldsOf(item, wrongKey) {
  const last = item.intro[item.intro.length - 1];
  const wrong = item[wrongKey][item[wrongKey].length - 1];
  return {
    q: item.intro.slice(0, -1).map(text).join("\n\n"),
    code: last.lines.join("\n"),
    options: [...item.options],
    answer: item.answer,
    explain: wrong.lines.length > 1 && wrong.lines[wrong.lines.length - 1] !== item.options[item.answer] ? wrong.lines[wrong.lines.length - 1] : "",
  };
}

// Everything the admin can pick, in order: quizzes, then spells. Works on the live data as well as on `pristine`.
export function listItems({ quiz, spells }) {
  return [
    ...quiz.map((q) => ({ id: q.id, label: `${q.npc} (${q.kind})`, ...fieldsOf(q, "wrong") })),
    ...spells.map((s, i) => ({ id: spellId(i), label: `Lord Glitch, spell ${i + 1}`, ...fieldsOf(s, "miss") })),
  ];
}

// Returns an error message, or "" when the edit is fine. This is the one gate, the store runs it on save and on load.
export function check(e) {
  if (!e || typeof e !== "object") return "That edit is not valid.";
  const { q, code, options, answer, explain } = e;
  if (typeof q !== "string" || typeof code !== "string" || typeof explain !== "string") return "That edit is not valid.";
  if (!q.trim()) return "The question cannot be empty.";
  if (q.length > LIM.q) return `The question is too long (${LIM.q} characters at most).`;
  if (!code.trim()) return "The code cannot be empty.";
  if (code.length > LIM.code) return `The code is too long (${LIM.code} characters at most).`;
  if (explain.length > LIM.explain) return `The explanation is too long (${LIM.explain} characters at most).`;
  if (!Array.isArray(options) || options.length < 2 || options.length > MAX_OPTIONS) return `Give 2 to ${MAX_OPTIONS} answers.`;
  for (const o of options) {
    if (typeof o !== "string" || !o.trim()) return "An answer cannot be empty.";
    if (o.length > LIM.opt) return `An answer is too long (${LIM.opt} characters at most).`;
  }
  if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) return "Pick which answer is correct.";
  return "";
}

// Copies only the known fields, trimmed. Null when the edit is not valid.
export function clean(e) {
  if (check(e)) return null;
  return { q: e.q.trim(), code: e.code.replace(/\s+$/, ""), options: e.options.map((o) => o.trim()), answer: e.answer, explain: e.explain.trim() };
}

// From the editor form: `raw` options may have blanks at the end (3 answers only), `correct` is the form row that was ticked.
// Returns { edit } or { error }.
export function fromForm({ q, code, options, correct, explain }) {
  const kept = [];
  let answer = -1;
  options.forEach((o, i) => {
    if (!o.trim()) return;
    if (i === correct) answer = kept.length;
    kept.push(o);
  });
  const edit = { q, code, options: kept, answer, explain };
  const error = check(edit);
  return error ? { error: error === "Pick which answer is correct." && correct >= 0 ? "The ticked answer is empty." : error } : { edit: clean(edit) };
}

// What the item looks like with edit `e` on top of the original `b`. The wrong box keeps its header lines, then gets the right answer and the explanation.
function build(b, e, wrongKey) {
  const t = b.intro[0]; // speaker and face of the first box, reused for every question box
  const last = b.intro[b.intro.length - 1];
  const intro = [
    ...e.q.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean).map((s) => ({ speaker: t.speaker, face: t.face, faceIndex: t.faceIndex, lines: [s] })),
    { ...last, lines: e.code.split("\n") },
  ];
  const boxes = b[wrongKey];
  const old = boxes[boxes.length - 1];
  const lines = [...old.lines.slice(0, Math.max(0, old.lines.length - 2)), e.options[e.answer], ...(e.explain ? [e.explain] : [])];
  return { intro, options: e.options, answer: e.answer, [wrongKey]: [...boxes.slice(0, -1), { ...old, lines }] };
}

// Puts the edits on the live quizzes and spells, in place (the game and the flow hold these same objects). No edit for an item means the original.
export function applyEdits(base, data, edits) {
  const put = (live, b, id, wrongKey) => {
    const e = edits[id];
    const fields = e ? build(b, e, wrongKey) : { intro: b.intro, options: b.options, answer: b.answer, [wrongKey]: b[wrongKey] };
    Object.assign(live, structuredClone(fields));
  };
  data.quiz.forEach((q, i) => put(q, base.quiz[i], q.id, "wrong"));
  data.boss.spells.forEach((s, i) => put(s, base.spells[i], spellId(i), "miss"));
}

// `can()` is the RBAC check, asked on every write. `store` is for tests.
export function createQuizStore({ store, can = () => false } = {}) {
  const disk = () => store ?? globalThis.localStorage;
  const denied = { ok: false, error: "Only admins can edit questions." };
  const read = () => {
    try {
      const raw = JSON.parse(disk().getItem(KEY));
      const out = {};
      if (raw && typeof raw === "object" && !Array.isArray(raw)) for (const id of Object.keys(raw)) { const e = clean(raw[id]); if (e) out[id] = e; }
      return out;
    } catch {
      return {};
    }
  };
  const write = (all) => {
    try {
      disk().setItem(KEY, JSON.stringify(all));
      return { ok: true };
    } catch {
      return { ok: false, error: "Could not save. Is storage disabled?" };
    }
  };
  return {
    load: read,
    save(id, edit) {
      if (!can()) return denied;
      const e = clean(edit);
      if (!e) return { ok: false, error: check(edit) };
      return write({ ...read(), [id]: e });
    },
    reset(id) {
      if (!can()) return denied;
      const all = read();
      delete all[id];
      return write(all);
    },
  };
}
