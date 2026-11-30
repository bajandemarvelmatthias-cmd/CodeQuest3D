const KEY = "codequest3d.settings";
const VERSION = 1; // bump when the shape changes; old settings are then ignored and defaults are used

export const ACTIONS = { forward: "Move forward", back: "Move back", left: "Move left", right: "Move right", interact: "Interact", sprint: "Sprint", jump: "Jump" };
// Characters the player can pick. All are NPC models, so they are already loaded.
export const HEROES = ["Warrior", "Wizard", "Ranger", "Monk", "Cleric", "Rogue"];
export const RANGE = { sens: [0.0005, 0.006], fov: [50, 110], music: [0, 1], sfx: [0, 1], textSpeed: [1, 10] };

export const defaults = () => ({
  sens: 0.0022,
  invertY: false,
  fov: 70,
  music: 0.7, // phase 6 reads these two
  sfx: 0.8,
  textSpeed: 4, // 1 slow to 10 fast
  sprintMode: "hold", // "hold" the key to run, or "toggle" it on and off
  shadows: true,
  view: "first", // "first" or "third" person, V switches in game
  hero: "Warrior", // the character seen in third person, one of HEROES
  keys: { forward: "KeyW", back: "KeyS", left: "KeyA", right: "KeyD", interact: "KeyE", sprint: "ShiftLeft", jump: "Space" },
});

export const label = (code) => code.replace(/^Key|^Digit/, "");
export const textMs = (s) => Math.round(100 / s.textSpeed); // ms per character, 4 gives 25

// Escape opens the menu, Enter advances dialogue, digits pick answers: none can be bound. Space is free (jump), a dialogue freezes the player so it cannot jump.
const RESERVED = /^(Escape|Enter|NumpadEnter|Tab|KeyT|KeyV|(Digit|Numpad)\d)$/; // T is the torch, V the camera
export const validKey = (c) => typeof c === "string" && /^[A-Za-z0-9]{1,16}$/.test(c) && !RESERVED.test(c);

const num = (v, [lo, hi], d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

// Clamps every value into its safe range. Anything unknown or invalid falls back to the default. Never throws.
export function clean(raw) {
  const d = defaults();
  if (!raw || typeof raw !== "object") return d;
  const keys = {};
  for (const a in ACTIONS) keys[a] = validKey(raw.keys?.[a]) ? raw.keys[a] : d.keys[a];
  // two actions on one key would lock the player out, so a bad set is replaced as a whole
  const ok = new Set(Object.values(keys)).size === Object.keys(keys).length;
  return {
    sens: num(raw.sens, RANGE.sens, d.sens),
    invertY: raw.invertY === true,
    fov: Math.round(num(raw.fov, RANGE.fov, d.fov)),
    music: num(raw.music, RANGE.music, d.music),
    sfx: num(raw.sfx, RANGE.sfx, d.sfx),
    textSpeed: Math.round(num(raw.textSpeed, RANGE.textSpeed, d.textSpeed)),
    sprintMode: raw.sprintMode === "toggle" ? "toggle" : "hold",
    shadows: raw.shadows !== false,
    view: raw.view === "third" ? "third" : "first",
    hero: HEROES.includes(raw.hero) ? raw.hero : "Warrior",
    keys: ok ? keys : d.keys,
  };
}

// Returns { keys } with the new binding, or { error } with a message for the player. Does not change `keys`.
export function rebind(keys, action, code) {
  if (!(action in ACTIONS)) throw new Error(`unknown action ${action}`);
  if (!validKey(code)) return { error: `${label(code)} cannot be used here.` };
  const other = Object.keys(keys).find((a) => a !== action && keys[a] === code);
  if (other) return { error: `${label(code)} is already used for "${ACTIONS[other]}".` };
  return { keys: { ...keys, [action]: code } };
}

// `store` is for tests. localStorage can throw when storage is disabled.
// shortcut: one profile, upgrade when per-player settings are wanted
export function saveSettings(s, store) {
  try {
    (store ?? globalThis.localStorage).setItem(KEY, JSON.stringify({ version: VERSION, settings: s }));
    return true;
  } catch {
    return false;
  }
}

export function loadSettings(store) {
  try {
    const raw = (store ?? globalThis.localStorage).getItem(KEY);
    const d = raw && JSON.parse(raw);
    return clean(d && d.version === VERSION ? d.settings : null);
  } catch {
    return defaults();
  }
}
