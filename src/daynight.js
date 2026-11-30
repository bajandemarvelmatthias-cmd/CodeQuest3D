// Pure day and night clock. No three.js. One full cycle is 10 minutes: 5 of day, then 5 of night.
export const DAY_SECONDS = 300;
export const CYCLE = DAY_SECONDS * 2;
export const START = 60; // the game starts in the morning

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// rgb 0..1 palettes
const SKY = { night: [0.08, 0.04, 0.22], dusk: [1, 0.4, 0.62], day: [0.5, 0.86, 0.86], storm: [0.42, 0.34, 0.5] }; // absurdist: violet night, hot pink dusk, mint day

// Sun and moon sit opposite each other on a circle. sunY above 0 is day. Returns plain numbers.
// weather: { cloud, rain } both 0..1 (optional).
export function skyAt(seconds, weather = {}) {
  const a = (2 * Math.PI * (seconds % CYCLE)) / CYCLE;
  const sunDir = norm([Math.cos(a) * 0.9, Math.sin(a), 0.35]);
  const moonDir = sunDir.map((v) => -v);
  moonDir[2] = Math.abs(moonDir[2]);
  const sunY = sunDir[1];
  const day = smooth(-0.08, 0.3, sunY); // 0 night, 1 full day
  const dusk = clamp(1 - Math.abs(sunY) * 4) * (1 - clamp(weather.cloud ?? 0) * 0.6); // orange at the horizon
  const gray = clamp(Math.max(weather.cloud ?? 0, weather.rain ?? 0));
  let bg = mix(SKY.night, SKY.day, day);
  bg = mix(bg, SKY.dusk, dusk * 0.7);
  bg = mix(bg, mix(SKY.night, SKY.storm, day), gray * 0.75);
  const dim = 1 - gray * 0.45;
  return {
    sunDir,
    moonDir,
    isDay: sunY > 0,
    day,
    bg,
    sunColor: mix([1, 0.62, 0.35], [1, 0.95, 0.84], smooth(0, 0.5, sunY)),
    sunI: 1.5 * smooth(-0.02, 0.25, sunY) * dim,
    moonI: 0.45 * smooth(-0.02, 0.25, -sunY) * (1 - gray * 0.5),
    hemiI: lerp(0.28, 1.1, day) * dim,
    lampI: 1 - day, // lamps and fires get brighter as it gets dark
  };
}

function norm(v) {
  const l = Math.hypot(...v);
  return v.map((x) => x / l);
}

export function clockText(seconds) {
  // 0 s is 06:00 (sunrise), 300 s is 18:00 (sunset)
  const h = (6 + ((seconds % CYCLE) / CYCLE) * 24) % 24;
  return `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.floor((h % 1) * 60)).padStart(2, "0")}`;
}
