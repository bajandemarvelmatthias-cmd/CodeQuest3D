// Ids from data/progress.json. Only the two the logic reads itself; everything else comes from data steps.
export const SCORE = 3;
export const BOSS_HP = 2;

export const newState = () => ({ name: "", switches: {}, vars: {}, self: {}, bossI: null });

export const sw = (s, id) => s.switches[id] === true;
export const vr = (s, id) => s.vars[id] ?? 0;
export const setSw = (s, id, on) => { s.switches[id] = on; };
export const setVar = (s, id, n) => { s.vars[id] = n; };
export const getSelf = (s, npc, ch) => s.self[`${npc}:${ch}`] === true;
export const setSelf = (s, npc, ch, on) => { s.self[`${npc}:${ch}`] = on; };
export const score = (s) => vr(s, SCORE);

// Switch ids from data/progress.json: Fragment 1, Fragment 2, Lord Glitch Defeated (the third fragment).
const FRAGMENT_SWITCHES = [4, 5, 7];
export const fragments = (s) => FRAGMENT_SWITCHES.filter((id) => sw(s, id)).length;

// One line for the HUD. Latest stage first. Stage 1 Open (2) is set by Elder Print's quiz, Stage 3 Open (6) after Fragment 2.
export function objective(s) {
  if (sw(s, 7) || sw(s, 8)) return "The quest is over.";
  if (sw(s, 6)) return "Face Lord Glitch in the Chief's House.";
  if (sw(s, 4)) return `Fix the bugs around the village. (${vr(s, 5)}/6)`;
  if (sw(s, 2)) return `Answer the villagers' questions. (${vr(s, 1)}/6)`;
  return "Talk to Elder Print, in the house next to yours.";
}
