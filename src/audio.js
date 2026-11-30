// Sound for the game. Keys come from data/audio.json: a key with a file path plays that file (use .mp3 or .m4a, Safari has no .ogg
// guarantee). A key with an empty path plays a short synthesized placeholder if one exists below, otherwise it is silent.
// shortcut: placeholders only for effects and jingles, no synthesized music. Replace with CC0 files in audio.json (phase 6.2).
const SYNTH = {
  Chime1: { type: "sine", notes: [[880, 0, 0.25], [1320, 0.12, 0.35]] },
  Item: { type: "triangle", notes: [[523, 0, 0.15], [659, 0.12, 0.15], [784, 0.24, 0.15], [1047, 0.36, 0.4]] },
  Victory3: { type: "square", gain: 0.3, notes: [[523, 0, 0.15], [523, 0.15, 0.15], [523, 0.3, 0.15], [659, 0.45, 0.2], [784, 0.65, 0.2], [1047, 0.85, 0.5]] },
  Right: { type: "sine", notes: [[660, 0, 0.12], [880, 0.1, 0.25]] },
  Wrong: { type: "sawtooth", gain: 0.25, notes: [[220, 0, 0.2], [165, 0.18, 0.35]] },
  Door1: { type: "square", gain: 0.2, notes: [[300, 0, 0.08], [200, 0.08, 0.1]] },
  Open1: { type: "square", gain: 0.2, notes: [[300, 0, 0.08], [200, 0.08, 0.1]] },
  Move1: { type: "square", gain: 0.2, notes: [[300, 0, 0.08], [200, 0.08, 0.1]] },
  Explosion4: { noise: 0.5 },
  Collapse4: { noise: 1 },
};

const FADE_MS = 600;
const DUCK = 0.25; // music level while a jingle plays
const AMBIENT = 0.6; // ambient layer sits under the music
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// `vol` is read on every change, so pass the live settings object ({ music, sfx }).
// `make` is for tests: { ctx(), el(path) }.
export function createAudio(map, vol, make = { ctx: () => new AudioContext(), el: (p) => new Audio(p) }) {
  let ctx = null;
  let unlocked = false;
  let hidden = false;
  let duck = 1;
  let jingle = null;
  const want = {}; // kind -> name the game asked for, kept so a request before the first click starts on unlock
  const loops = {}; // kind -> { el, f } while a file plays

  const path = (kind, name) => map?.[kind]?.[name] || "";

  const applyVol = (l) => { l.el.volume = clamp01(vol.music * (l.kind === "bgs" ? AMBIENT : 1) * duck * l.f); };
  const refresh = () => Object.values(loops).forEach(applyVol);

  function fade(l, to, done) {
    clearInterval(l.timer);
    const from = l.f;
    const t0 = performance.now();
    l.timer = setInterval(() => {
      const p = Math.min(1, (performance.now() - t0) / FADE_MS);
      l.f = from + (to - from) * p;
      applyVol(l); // also for a track that already left `loops` and is fading out
      if (p === 1) {
        clearInterval(l.timer);
        done?.();
      }
    }, 30);
  }

  function startLoop(kind) {
    const p = path(kind, want[kind]);
    if (!p) return;
    const el = make.el(p);
    el.loop = true;
    const l = { el, kind, f: 0 };
    loops[kind] = l;
    applyVol(l);
    if (!hidden) el.play().catch(() => {}); // a blocked or missing file must not break the game
    fade(l, 1);
  }

  function loop(kind, name) {
    if (want[kind] === name) return; // same track again: keep it playing
    want[kind] = name;
    const old = loops[kind];
    delete loops[kind];
    if (old) fade(old, 0, () => old.el.pause());
    if (unlocked && name) startLoop(kind);
  }

  // Returns the length in seconds, 0 when nothing was played.
  function synth(name, level) {
    const s = SYNTH[name];
    if (!s || !ctx) return 0;
    const now = ctx.currentTime;
    if (s.noise) {
      const n = Math.floor(ctx.sampleRate * s.noise);
      const buf = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
      const src = ctx.createBufferSource();
      const g = ctx.createGain();
      src.buffer = buf;
      g.gain.value = 0.5 * level;
      src.connect(g).connect(ctx.destination);
      src.start();
      return s.noise;
    }
    let len = 0;
    for (const [f, t0, d] of s.notes) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = s.type;
      osc.frequency.value = f;
      g.gain.setValueAtTime((s.gain ?? 0.5) * level, now + t0);
      g.gain.exponentialRampToValueAtTime(0.001, now + t0 + d);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + t0);
      osc.stop(now + t0 + d + 0.02);
      len = Math.max(len, t0 + d);
    }
    return len;
  }

  function endJingle() {
    if (!jingle) return;
    clearTimeout(jingle.timer);
    jingle.el?.pause();
    jingle = null;
    duck = 1;
    refresh();
  }

  // One jingle at a time. Music is turned down while it plays.
  function playJingle(name) {
    endJingle();
    const p = path("me", name);
    const j = { timer: 0, el: null };
    let secs = 0;
    if (p) {
      j.el = make.el(p);
      j.el.volume = clamp01(vol.music);
      j.el.onended = endJingle;
      j.el.play().catch(endJingle);
    } else secs = synth(name, vol.music);
    if (!p && !secs) return;
    if (!p) j.timer = setTimeout(endJingle, secs * 1000 + 200);
    jingle = j;
    duck = DUCK;
    refresh();
  }

  function playSe(name) {
    const p = path("se", name);
    if (!p) return void synth(name, vol.sfx);
    const el = make.el(p);
    el.volume = clamp01(vol.sfx);
    el.play().catch(() => {});
  }

  // Nothing makes sound before this. Browsers only allow audio after a click or key press.
  function unlock() {
    if (unlocked) return;
    unlocked = true;
    try {
      ctx = make.ctx();
    } catch {
      ctx = null; // no Web Audio: files still play, placeholders stay silent
    }
    for (const kind of ["bgm", "bgs"]) if (want[kind]) startLoop(kind);
  }

  // Tab hidden: everything pauses. Tab shown: the music continues.
  function setHidden(h) {
    hidden = h;
    if (h) {
      endJingle();
      ctx?.suspend?.();
      for (const k in loops) loops[k].el.pause();
    } else {
      ctx?.resume?.();
      for (const k in loops) loops[k].el.play().catch(() => {});
    }
  }
  globalThis.document?.addEventListener("visibilitychange", () => setHidden(document.hidden));

  function play(kind, name) {
    if (!name) return;
    if (kind === "bgm" || kind === "bgs") loop(kind, name);
    else if (!unlocked || hidden) return; // effects and jingles before the first click or in a hidden tab are dropped
    else if (kind === "me") playJingle(name);
    else if (kind === "se") playSe(name);
  }

  // Fades a loop out and keeps it off until the game asks for a track again.
  const stop = (kind) => loop(kind, "");

  return { play, unlock, refresh, setHidden, stop };
}
