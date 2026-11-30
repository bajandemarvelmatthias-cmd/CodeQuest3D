const KEY = "codequest3d.save";
export const SLOTS = 3; // checkpoint slots per account
let user = ""; // set after login: every account gets its own autosave and checkpoints. Empty keeps the old single key.
export const getUser = () => user;
export const setUser = (name) => { user = String(name || "").toLowerCase(); };
const key = (extra = "") => (user ? `${KEY}.${user}` : KEY) + extra;
const VERSION = 1; // bump when the state shape changes; old saves are then ignored, not migrated

const isMap = (o, ok) => !!o && typeof o === "object" && !Array.isArray(o) && Object.values(o).every((v) => ok(v));

// Copies only known fields so a hand-edited save cannot add anything else. Null if the shape is wrong.
function clean(s) {
  if (!s || typeof s.name !== "string" || s.name.length > 32) return null;
  if (!isMap(s.switches, (v) => typeof v === "boolean")) return null;
  if (!isMap(s.self, (v) => typeof v === "boolean")) return null;
  if (!isMap(s.vars, (v) => Number.isFinite(v))) return null;
  if (!(s.bossI === null || (Number.isInteger(s.bossI) && s.bossI >= 0))) return null;
  return { name: s.name, switches: { ...s.switches }, vars: { ...s.vars }, self: { ...s.self }, bossI: s.bossI };
}

// `store` is for tests. Touching localStorage can throw (storage disabled), so it stays inside try.
// shortcut: one slot, upgrade when save slots are wanted
export function save(state, store) {
  try {
    (store ?? globalThis.localStorage).setItem(key(), JSON.stringify({ version: VERSION, state }));
    return true;
  } catch {
    return false; // UI should tell the player the game was not saved
  }
}

export function load(store) {
  try {
    const raw = (store ?? globalThis.localStorage).getItem(key());
    if (!raw) return null;
    const d = JSON.parse(raw);
    return d && d.version === VERSION ? clean(d.state) : null;
  } catch {
    return null;
  }
}

export function clear(store) {
  try {
    (store ?? globalThis.localStorage).removeItem(key());
  } catch {
    /* nothing saved, nothing to clear */
  }
}

// Checkpoints: a named copy of the progress plus where the player stood. at = { map, x, z, yaw } with x and z in meters.
const num = (v) => Number.isFinite(v);
function cleanCp(d) {
  const state = d && d.version === VERSION ? clean(d.state) : null;
  const a = d?.at;
  if (!state || !a || !Number.isInteger(a.map) || !num(a.x) || !num(a.z) || !num(a.yaw) || !num(d.time)) return null;
  return { state, at: { map: a.map, x: a.x, z: a.z, yaw: a.yaw }, time: d.time, label: String(d.label ?? "").slice(0, 80) };
}

export function saveCheckpoint(slot, state, at, label, store) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= SLOTS) return false;
  try {
    (store ?? globalThis.localStorage).setItem(key(`.cp${slot}`), JSON.stringify({ version: VERSION, state, at, label, time: Date.now() }));
    return true;
  } catch {
    return false;
  }
}

export function loadCheckpoint(slot, store) {
  try {
    const raw = (store ?? globalThis.localStorage).getItem(key(`.cp${slot}`));
    return raw ? cleanCp(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

// One entry per slot, null when empty.
export const listCheckpoints = (store) => Array.from({ length: SLOTS }, (_, i) => loadCheckpoint(i, store));

// Deletes everything the current account owns: autosave, checkpoints and stats. Call before setUser("").
// shortcut: the stats key is spelled out here to avoid a circular import with stats.js, keep the two in step.
export function wipeUser(store) {
  if (!user) return false;
  const disk = store ?? globalThis.localStorage;
  try {
    for (const k of [key(), ...Array.from({ length: SLOTS }, (_, i) => key(`.cp${i}`)), `codequest3d.stats.${user}`]) disk.removeItem(k);
    return true;
  } catch {
    return false;
  }
}
