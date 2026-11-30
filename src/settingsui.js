import { ACTIONS, RANGE, rebind, label } from "./settings.js";

const SLIDERS = [
  ["Mouse sensitivity", "sens", 0.0001, (v) => (v * 1000).toFixed(1)],
  ["Field of view", "fov", 1, (v) => `${v}°`],
  ["Music volume", "music", 0.05, (v) => `${Math.round(v * 100)}%`],
  ["Effects volume", "sfx", 0.05, (v) => `${Math.round(v * 100)}%`],
  ["Text speed", "textSpeed", 1, (v) => String(v)],
];

// Builds the settings form inside `root`. `settings` is changed in place.
// onChange(commit): called while a value moves (commit false) and when it is final (commit true).
// onHeroes(): opens the character menu.
// onReset(): puts the defaults back into `settings`. The reset button is a plain mouse button, so a bad key binding can never lock the player out.
export function createSettingsPanel(root, settings, onChange, onReset, onHeroes = () => {}) {
  let msg = "";
  let stopCapture = null;

  function render(focusAction) {
    stopCapture?.();
    root.replaceChildren();

    for (const [text, key, step, fmt] of SLIDERS) {
      const row = document.createElement("label");
      const out = document.createElement("output");
      const input = document.createElement("input");
      input.type = "range";
      [input.min, input.max] = RANGE[key];
      input.step = step;
      input.value = settings[key];
      out.textContent = fmt(settings[key]);
      input.addEventListener("input", () => {
        settings[key] = +input.value;
        out.textContent = fmt(settings[key]);
        onChange(false);
      });
      input.addEventListener("change", () => onChange(true));
      row.append(text, input, out);
      root.append(row);
    }

    const inv = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = settings.invertY;
    box.addEventListener("change", () => {
      settings.invertY = box.checked;
      onChange(true);
    });
    inv.append("Invert Y", box);
    root.append(inv);

    const shadow = document.createElement("label");
    const sbox = document.createElement("input");
    sbox.type = "checkbox";
    sbox.checked = settings.shadows;
    sbox.addEventListener("change", () => {
      settings.shadows = sbox.checked;
      onChange(true);
    });
    shadow.append("Shadows", sbox);
    root.append(shadow);

    const hr = document.createElement("div");
    hr.className = "keyrow";
    const hb = document.createElement("button");
    hb.type = "button";
    hb.textContent = settings.hero;
    hb.setAttribute("aria-haspopup", "dialog");
    hb.addEventListener("click", onHeroes);
    hr.append("Character", hb);
    root.append(hr);

    const vw = document.createElement("label");
    const vsel = document.createElement("select");
    for (const [v, t] of [["first", "First person"], ["third", "Third person"]]) vsel.append(new Option(t, v, false, settings.view === v));
    vsel.addEventListener("change", () => {
      settings.view = vsel.value;
      onChange(true);
    });
    vw.append("Camera (V)", vsel);
    root.append(vw);

    const sp = document.createElement("label");
    const sel = document.createElement("select");
    for (const [v, t] of [["hold", "Hold the key"], ["toggle", "Press to toggle"]]) sel.append(new Option(t, v, false, settings.sprintMode === v));
    sel.addEventListener("change", () => {
      settings.sprintMode = sel.value;
      onChange(true);
    });
    sp.append("Sprint", sel);
    root.append(sp);

    for (const action in ACTIONS) {
      const row = document.createElement("div");
      row.className = "keyrow";
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label(settings.keys[action]);
      b.dataset.action = action;
      b.setAttribute("aria-label", `${ACTIONS[action]}: ${label(settings.keys[action])}. Activate to change.`);
      b.addEventListener("click", () => capture(action, b));
      row.append(ACTIONS[action], b);
      root.append(row);
      if (action === focusAction) queueMicrotask(() => b.focus());
    }

    const note = document.createElement("p");
    note.setAttribute("role", "status");
    note.textContent = msg;
    const reset = document.createElement("button");
    reset.type = "button";
    reset.textContent = "Reset to defaults";
    reset.addEventListener("click", () => {
      onReset();
      msg = "Defaults restored.";
      render();
    });
    root.append(note, reset);
  }

  // The next key press becomes the binding. The capture listener runs first and stops the key, so the game never sees it.
  function capture(action, btn) {
    stopCapture?.();
    btn.textContent = "Press a key…";
    const onKey = (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      stopCapture();
      if (e.code === "Escape") msg = "";
      else {
        const r = rebind(settings.keys, action, e.code);
        if (r.error) msg = r.error;
        else {
          settings.keys = r.keys;
          msg = "";
          onChange(true);
        }
      }
      render(action);
    };
    stopCapture = () => {
      removeEventListener("keydown", onKey, true);
      stopCapture = null;
    };
    addEventListener("keydown", onKey, true);
  }

  render();
  return { render: () => render() };
}
