import { listItems, fromForm } from "./quizedit.js";
import { createStatsPanel } from "./statsui.js";

const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k === "ariaLabel" ? n.setAttribute("aria-label", v) : (n[k] = v);
  n.append(...kids);
  return n;
};

// The admin panel in the pause menu. DOM only, textContent only.
// accounts, user: who is logged in. Every action asks `accounts.can` again, so hiding a tab is never the only guard.
// current(): { quiz, spells } of the live data. quizStore: from createQuizStore. onSaved(): re-applies the edits to the game.
export function createAdminPanel(root, { accounts, user, current, quizStore, onSaved, progress }) {
  const unread = () => accounts.notices(user).filter((n) => !n.read).length;
  let tab = unread() ? "players" : "quiz"; // new registrations come first
  let viewing = ""; // id of the player whose progress is open
  let sel = 0; // index in listItems
  let msg = { text: "", err: false };
  const say = (text, err = false) => { msg = { text, err }; };

  function quizTab() {
    const items = listItems(current());
    sel = Math.min(sel, items.length - 1);
    const it = items[sel];
    const list = el("div", { className: "ad-list" });
    items.forEach((x, i) => {
      const b = el("button", { type: "button", textContent: x.label });
      b.setAttribute("aria-pressed", String(i === sel));
      if (i === sel) b.classList.add("sel");
      b.onclick = () => { sel = i; say(""); render(); };
      list.append(b);
    });

    const q = el("textarea", { rows: 3, value: it.q, maxLength: 400 });
    const code = el("textarea", { rows: 3, value: it.code, maxLength: 400, className: "code", spellcheck: false });
    const group = el("fieldset", {}, el("legend", { textContent: "Answers (tick the correct one)" }));
    const ticks = [];
    const opts = [];
    for (let i = 0; i < 4; i++) {
      const tick = el("input", { type: "radio", name: "ad-correct", checked: i === it.answer, ariaLabel: `Answer ${i + 1} is correct` });
      const o = el("input", { type: "text", value: it.options[i] ?? "", maxLength: 80, ariaLabel: `Answer ${i + 1}`, placeholder: i < 2 ? "" : "(optional)" });
      ticks.push(tick);
      opts.push(o);
      group.append(el("div", { className: "ad-opt" }, tick, o));
    }
    const explain = el("textarea", { rows: 2, value: it.explain, maxLength: 200 });

    const save = el("button", { type: "button", textContent: "Save" });
    save.onclick = () => {
      const r = fromForm({ q: q.value, code: code.value, options: opts.map((o) => o.value), correct: ticks.findIndex((t) => t.checked), explain: explain.value });
      if (r.error) say(r.error, true);
      else {
        const w = quizStore.save(it.id, r.edit);
        if (w.ok) { onSaved(); say("Saved. The villagers use it from now on."); } else say(w.error, true);
      }
      render();
    };
    const reset = el("button", { type: "button", textContent: "Restore original" });
    reset.onclick = () => {
      const w = quizStore.reset(it.id);
      if (w.ok) { onSaved(); say("Original restored."); } else say(w.error, true);
      render();
    };
    return [
      el("div", { className: "ad-quiz" }, list, el("div", { className: "ad-form" },
        el("h3", { textContent: it.label }),
        el("label", {}, "What the villager says (a blank line starts a new text box)", q),
        el("label", {}, "Code shown to the player", code),
        group,
        el("label", {}, "Explanation shown when the player answers wrong", explain),
        el("div", { className: "ad-row" }, save, reset),
      )),
    ];
  }

  function playersTab() {
    const news = accounts.notices(user).filter((n) => !n.read);
    const out = [];
    if (news.length) {
      const seen = el("button", { type: "button", textContent: "Mark all as read" });
      seen.onclick = () => { accounts.markRead(user); render(); };
      out.push(el("fieldset", {}, el("legend", { textContent: `New registrations (${news.length})` }),
        ...news.map((n) => el("p", { textContent: `${n.name} registered on ${new Date(n.at).toLocaleString()}.` })), seen));
    }
    const rows = accounts.list(user);
    if (!rows.length) out.push(el("p", { textContent: "No players have registered yet." }));
    for (const r of rows) {
      const b = el("button", { type: "button", textContent: r.active ? "Deactivate" : "Activate" });
      b.onclick = () => {
        const w = accounts.setActive(user, r.id, !r.active);
        say(w.ok ? `${r.name} is now ${r.active ? "deactivated" : "active"}.` : w.error, !w.ok);
        render();
      };
      const v = el("button", { type: "button", textContent: viewing === r.id ? "Hide progress" : "View progress" });
      v.setAttribute("aria-expanded", String(viewing === r.id));
      v.onclick = () => { viewing = viewing === r.id ? "" : r.id; say(""); render(); };
      out.push(el("div", { className: "ad-row" }, el("span", { className: "ad-name", textContent: `${r.name} (${r.active ? "active" : "deactivated"})` }), v, b));
      if (viewing === r.id) {
        const box = el("div", { className: "ad-prog" });
        const rowsOf = progress(r.id);
        if (rowsOf) createStatsPanel(box, () => rowsOf).render();
        else box.append(el("p", { textContent: `${r.name} has not saved any progress yet.` }));
        out.push(box);
      }
    }
    return out;
  }

  function passwordTab() {
    const field = (label, auto) => el("label", {}, label, el("input", { type: "password", autocomplete: auto, maxLength: 64 }));
    const [cur, next, again] = [field("Current password", "current-password"), field("New password (8 or more characters)", "new-password"), field("Repeat new password", "new-password")];
    const inputs = [cur, next, again].map((l) => l.querySelector("input"));
    const go = el("button", { type: "button", textContent: "Change password" });
    go.onclick = async () => {
      const r = await accounts.changePassword(user, ...inputs.map((i) => i.value));
      say(r.ok ? "Password changed." : r.error, !r.ok);
      render();
    };
    return [
      cur, next, again, go,
    ];
  }

  function render() {
    root.replaceChildren();
    if (!accounts.can(user, "quiz.edit") || !accounts.can(user, "players.manage")) return root.append(el("p", { textContent: "Only the admin can open this." }));
    const tabs = el("div", { className: "ad-tabs" });
    for (const [id, label] of [["quiz", "Questions"], ["players", unread() ? `Players (${unread()} new)` : "Players"], ["password", "Password"]]) {
      const b = el("button", { type: "button", textContent: label });
      b.setAttribute("aria-pressed", String(tab === id));
      if (id === "players") playersBtn = b;
      if (tab === id) b.classList.add("sel");
      b.onclick = () => { tab = id; say(""); render(); };
      tabs.append(b);
    }
    const warn = accounts.usingDefault(user) ? [el("p", { className: "err", textContent: "This account still uses the default password. Change it in the Password tab." })] : [];
    const p = el("p", { className: msg.err ? "err" : "", textContent: msg.text });
    p.setAttribute("role", "status");
    root.append(tabs, el("div", { className: "ad-main" }, ...warn, ...(tab === "quiz" ? quizTab() : tab === "players" ? playersTab() : passwordTab()), p));
  }

  // A player registered in another tab of this browser: update the badge, and the list unless the admin is editing a question.
  let playersBtn;
  addEventListener("storage", () => {
    if (tab !== "quiz") return render();
    if (playersBtn) playersBtn.textContent = unread() ? `Players (${unread()} new)` : "Players";
  });

  return { render };
}
