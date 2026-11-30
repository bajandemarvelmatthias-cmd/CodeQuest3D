// The character menu: one card per character with its face, a short line about them, Choose and Back.
// DOM only. Arrow keys move, Enter chooses, Esc goes back. open(current) resolves with the picked name, or null on Back.
export const HERO_INFO = {
  Warrior: "Steady and strong. Never backs down from a bug.",
  Wizard: "Reads the oldest spells and the strangest stack traces.",
  Ranger: "Tracks a bug across the whole village.",
  Monk: "Calm. Debugs by staring until the code confesses.",
  Cleric: "Heals broken builds with patience and prayer.",
  Rogue: "Slips past the guards and finds the edge cases.",
};

export function createHeroMenu({ root, heroes, portraits }) {
  const grid = root.querySelector("#hero-grid");
  const info = root.querySelector("#hero-info");
  const ok = root.querySelector("#hero-ok");
  const cancel = root.querySelector("#hero-cancel");
  let sel = "";
  let finish = null;

  const cards = heroes.map((name) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "hero-card";
    b.setAttribute("role", "radio");
    b.dataset.hero = name;
    const face = document.createElement(portraits.has(name) ? "img" : "span");
    face.className = "hero-face";
    if (portraits.has(name)) {
      face.src = portraits.get(name);
      face.alt = `${name}'s face`;
    } else face.textContent = name[0]; // no portrait: a letter keeps the card usable
    const label = document.createElement("span");
    label.textContent = name;
    b.append(face, label);
    b.addEventListener("click", () => pick(name));
    b.addEventListener("dblclick", () => end(name));
    return b;
  });
  grid.append(...cards);

  function pick(name, focus = true) {
    sel = name;
    cards.forEach((c) => {
      const on = c.dataset.hero === name;
      c.classList.toggle("picked", on);
      c.setAttribute("aria-checked", String(on));
      c.tabIndex = on ? 0 : -1;
      if (on && focus) c.focus({ preventScroll: true });
    });
    info.textContent = `${name}: ${HERO_INFO[name] ?? ""}`;
  }

  function end(value) {
    if (!finish) return;
    const done = finish;
    finish = null;
    root.hidden = true;
    done(value);
  }

  ok.onclick = () => end(sel);
  cancel.onclick = () => end(null);
  root.addEventListener("keydown", (e) => {
    if (!finish) return;
    const i = heroes.indexOf(sel);
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.code];
    if (step) pick(heroes[(i + step + heroes.length) % heroes.length]);
    else if (e.code === "Escape") end(null);
    else if (e.code === "Enter" && e.target.closest("#hero-grid")) end(sel);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });

  function open(current) {
    if (finish) return Promise.resolve(null);
    root.hidden = false;
    pick(heroes.includes(current) ? current : heroes[0]);
    return new Promise((resolve) => (finish = resolve));
  }

  return { open, get isOpen() { return !!finish; } };
}
