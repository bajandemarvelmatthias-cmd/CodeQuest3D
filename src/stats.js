import { getUser } from "./save.js";

// Lifetime counters for one account, kept apart from the game state so quests are unaffected. No three.js, no DOM.
// seconds: play, sprint, torch, night, rain, fog. meters: walked, ran, highest (the highest ground stood on). counts: jumps, talks, doors, loads, saves.
const FIELDS = ["play", "sprint", "torch", "night", "rain", "fog", "walked", "ran", "highest", "jumps", "talks", "doors", "cpSaves", "cpLoads", "sessions"];
const base = "codequest3d.stats";

export const fmtTime = (s) => {
  s = Math.floor(s);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h} h ${m} min` : m ? `${m} min ${s % 60} s` : `${s} s`;
};
export const fmtDist = (m) => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`);

// The counters of any account, for the admin to look at. Zeros when there are none.
export function readStats(id, store) {
  const data = Object.fromEntries(FIELDS.map((f) => [f, 0]));
  try {
    const raw = JSON.parse((store ?? globalThis.localStorage).getItem(`${base}.${String(id).toLowerCase()}`));
    for (const f of FIELDS) if (raw && Number.isFinite(raw[f]) && raw[f] >= 0) data[f] = raw[f];
  } catch {
    /* unreadable: show zeros */
  }
  return data;
}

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
  data.sessions++;
  let dirty = true;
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
