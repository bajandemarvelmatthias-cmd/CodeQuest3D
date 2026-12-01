import { getUser } from "./save.js";

// Lifetime counters for one account, kept apart from the game state so quests are unaffected. No three.js, no DOM.
// counts: cpSaves, cpLoads (checkpoints).
const FIELDS = ["cpSaves", "cpLoads"];
const base = "codequest3d.stats";

// `store` is for tests. Touching localStorage can throw, so it stays inside try.
export function createStats(store) {
  const disk = () => store ?? globalThis.localStorage;
  const key = () => (getUser() ? `${base}.${getUser()}` : base);
  const data = Object.fromEntries(FIELDS.map((f) => [f, 0]));
  try {
    const raw = JSON.parse(disk().getItem(key()));
    for (const f of FIELDS) if (raw && Number.isFinite(raw[f]) && raw[f] >= 0) data[f] = raw[f]; // only known numeric fields are trusted
  } catch {
    /* no stats yet or unreadable: start from zero */
  }
  let dirty = false;
  return {
    data,
    add(f, n = 1) {
      if (n > 0 && f in data) {
        data[f] += n;
        dirty = true;
      }
    },
    max(f, v) {
      if (v > data[f]) {
        data[f] = v;
        dirty = true;
      }
    },
    flush() {
      if (!dirty) return true;
      try {
        disk().setItem(key(), JSON.stringify(data));
        dirty = false;
        return true;
      } catch {
        return false;
      }
    },
  };
}
