// Screen effects named in the game data: flash, tint, shake, fades, waits. DOM only, no three.js.
// Every method returns a promise that resolves when the effect is over. Frames are RPG Maker frames (1/60 s).
// shortcut: tint only darkens (negative channels) and greys, shake ignores its speed argument. Upgrade if the data needs more.
const FRAME = 1000 / 60;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const reduce = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function createFx({ canvas, fadeEl, flashEl, tintEl, audio }) {
  // Black overlay: used by door travel and the intro. Reduced motion makes it instant.
  async function fade(toBlack, ms = 350) {
    const t = reduce() ? 0 : ms;
    fadeEl.style.transitionDuration = `${t}ms`;
    fadeEl.style.opacity = toBlack ? "1" : "0";
    await sleep(t);
  }

  // A flash is skipped with reduced motion: flashing can trigger seizures.
  async function flash([[r = 255, g = 255, b = 255, a = 255] = [], frames = 30] = []) {
    if (reduce()) return;
    flashEl.style.transition = "none";
    flashEl.style.background = `rgb(${r},${g},${b})`;
    flashEl.style.opacity = String(a / 255);
    void flashEl.offsetWidth; // apply the start state before the fade begins
    flashEl.style.transition = `opacity ${frames * FRAME}ms linear`;
    flashEl.style.opacity = "0";
    await sleep(frames * FRAME);
  }

  // args: [[r, g, b, gray], frames]. Each -255..255 for the colour and 0..255 for gray. All zero clears it.
  async function tint([[r = 0, g = 0, b = 0, gray = 0] = [], frames = 30] = []) {
    const ms = reduce() ? 0 : frames * FRAME;
    tintEl.style.transitionDuration = `${ms}ms`;
    tintEl.style.background = `rgb(${255 + Math.min(r, 0)},${255 + Math.min(g, 0)},${255 + Math.min(b, 0)})`;
    tintEl.style.backdropFilter = `grayscale(${Math.min(Math.max(gray, 0), 255) / 255})`;
    tintEl.style.opacity = r || g || b || gray ? "1" : "0";
    await sleep(ms);
  }

  // Moves the canvas by a random amount that dies out over the duration.
  async function shake([power = 5, , frames = 30] = []) {
    if (reduce()) return;
    const total = frames * FRAME;
    const amp = power * 1.5;
    const end = performance.now() + total;
    await new Promise((done) => {
      const step = () => {
        const left = end - performance.now();
        if (left <= 0) {
          canvas.style.transform = "";
          return done();
        }
        const k = (left / total) * amp;
        canvas.style.transform = `translate(${(Math.random() * 2 - 1) * k}px, ${(Math.random() * 2 - 1) * k}px) scale(1.03)`; // scale hides the edges
        requestAnimationFrame(step);
      };
      step();
    });
  }

  const table = {
    fadeout: () => fade(true),
    fadein: () => fade(false),
    wait: ([f = 30] = []) => sleep(f * FRAME),
    flash,
    tint,
    shake,
    fadebgm: () => audio.stop("bgm"),
  };

  async function play(name, args = []) {
    const f = table[name];
    if (!f) return void console.warn(`unknown fx ${name}`);
    await f(args);
  }

  return { play, fade };
}
