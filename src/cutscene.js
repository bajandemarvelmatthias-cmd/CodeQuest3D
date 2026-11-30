// A letterboxed cutscene: black bars, a slow camera push on the canvas, captions one at a time, and a Skip button.
// DOM only. play() resolves when the lines are over or the player skips. Esc, Enter, Space or the button skip.
// shortcut: the push is a CSS zoom of the canvas, not a moving camera. Upgrade if a scene needs real camera paths.
const reduce = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const ZOOM = { intro: [1, 1.12], good: [1.12, 1], bad: [1, 1.18] };
const GUARD_MS = 800; // keys are ignored this long, so the key that closed the last dialogue cannot skip the scene
const FADE_MS = 600;
const holdMs = (text) => 1800 + 45 * text.length;

export function createCutscene({ root, caption, skipBtn, canvas, body = document.body }) {
  let active = false;
  const isActive = () => active;

  function play(look, lines) {
    if (active || !Array.isArray(lines) || !lines.length) return Promise.resolve();
    active = true;
    return new Promise((resolve) => {
      let done = false;
      let timer = 0;
      const t0 = performance.now();
      const wait = (ms) => new Promise((r) => (timer = setTimeout(r, ms)));
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        removeEventListener("keydown", onKey, true);
        skipBtn.onclick = null;
        root.hidden = true;
        root.classList.remove("on");
        caption.textContent = "";
        body.classList.remove("cinema");
        canvas.style.transition = "";
        canvas.style.transform = "";
        active = false;
        resolve();
      };
      // Capture phase and stopImmediatePropagation: no other key handler (interact, pause) sees keys during the scene.
      const onKey = (e) => {
        e.stopImmediatePropagation();
        e.preventDefault();
        if (!e.repeat && ["Escape", "Enter", "Space"].includes(e.code) && performance.now() - t0 > GUARD_MS) finish();
      };
      addEventListener("keydown", onKey, true);
      skipBtn.onclick = finish;
      body.classList.add("cinema");
      root.hidden = false;
      void root.offsetWidth; // start the bars from their closed position
      root.classList.add("on");
      skipBtn.focus?.({ preventScroll: true });
      if (!reduce()) {
        const total = lines.reduce((n, t) => n + holdMs(t) + FADE_MS * 2, 0);
        const [from, to] = ZOOM[look] ?? ZOOM.intro;
        canvas.style.transition = "none";
        canvas.style.transform = `scale(${from})`;
        void canvas.offsetWidth;
        canvas.style.transition = `transform ${total}ms linear`;
        canvas.style.transform = `scale(${to})`;
      }
      (async () => {
        for (const t of lines) {
          if (done) return;
          caption.textContent = t;
          caption.style.opacity = "1";
          await wait(holdMs(t));
          caption.style.opacity = "0";
          await wait(reduce() ? 0 : FADE_MS);
        }
        finish();
      })();
    });
  }

  return { play, isActive };
}
