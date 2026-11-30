const $ = (id) => document.getElementById(id);
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const GUARD_MS = 300; // choices ignore keys this long after they appear, so a spammed E cannot answer by accident
const DIGIT = /^(?:Digit|Numpad)([1-9])$/;
const ARROW = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

// DOM only. Everything goes in with textContent, never innerHTML.
// `tokens(text)` swaps \N[1] and \V[3]. `advanceKey()` is the interact key.
export function createUI({ tokens, advanceKey, onResume }) {
  const dlg = $("dialogue");
  const speaker = $("speaker");
  const textEl = $("text");
  const sr = $("sr");
  const choicesEl = $("choices");
  const nameForm = $("name-form");
  const hint = $("hint");
  let open = false;
  let typeMs = 25; // ms per character, main sets it from the settings
  let cur = null; // what the dialogue waits for: { kind: "say" | "choose" | "name", ... }

  const show = (on) => {
    open = on;
    dlg.hidden = !on;
  };

  // One text box. Resolves when the player has read it and moved on.
  function say(box, { code = false, tone = "" } = {}) {
    show(true);
    choicesEl.hidden = true;
    nameForm.hidden = true;
    hint.hidden = false;
    hint.textContent = `${advanceKey().replace(/^Key/, "")}, Enter or click to continue`;
    const full = tokens(box.lines.join(code ? "\n" : " ")).trimEnd();
    speaker.textContent = tokens(box.speaker);
    speaker.hidden = !box.speaker;
    textEl.className = [code && "code", tone].filter(Boolean).join(" ");
    textEl.textContent = "";
    sr.textContent = (box.speaker ? `${tokens(box.speaker)}: ` : "") + full; // whole text at once, the typed copy is aria-hidden
    return new Promise((resolve) => {
      const s = { kind: "say", resolve, timer: 0, i: 0 };
      const paint = () => { textEl.textContent = full.slice(0, s.i); };
      s.typing = () => s.i < full.length;
      s.finish = () => {
        clearInterval(s.timer);
        s.i = full.length;
        paint();
      };
      cur = s;
      if (reduceMotion()) s.finish();
      else
        s.timer = setInterval(() => {
          s.i++;
          paint();
          if (!s.typing()) clearInterval(s.timer);
        }, typeMs);
    });
  }

  // First press shows the whole text, second press moves on.
  function advance() {
    if (cur?.kind !== "say") return;
    if (cur.typing()) return cur.finish();
    const { resolve } = cur;
    cur = null;
    resolve();
  }

  // Resolves with the index picked. The last text box stays visible above the list.
  function choose(options) {
    show(true);
    hint.hidden = true;
    nameForm.hidden = true;
    choicesEl.replaceChildren();
    choicesEl.hidden = false;
    return new Promise((resolve) => {
      const t0 = performance.now();
      let sel = 0;
      const done = (i) => {
        if (performance.now() - t0 < GUARD_MS) return;
        cur = null;
        choicesEl.hidden = true;
        resolve(i);
      };
      const btns = options.map((o, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = `${i + 1}. ${tokens(o)}`;
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          done(i);
        });
        return b;
      });
      const mark = () => {
        btns.forEach((b, i) => b.classList.toggle("sel", i === sel));
        btns[sel].focus({ preventScroll: true });
      };
      cur = {
        kind: "choose",
        move: (d) => {
          sel = (sel + d + btns.length) % btns.length;
          mark();
        },
        pick: (i) => i < btns.length && done(i),
        confirm: () => done(sel),
      };
      choicesEl.append(...btns);
      mark();
    });
  }

  // Name box for the intro. Empty names are refused by `required` and by the check below.
  function askName() {
    show(true);
    hint.hidden = true;
    choicesEl.hidden = true;
    nameForm.hidden = false;
    const input = $("name-input");
    input.value = "";
    input.focus();
    return new Promise((resolve) => {
      cur = { kind: "name" };
      nameForm.onsubmit = (e) => {
        e.preventDefault();
        const n = input.value.trim().slice(0, 12);
        if (!n) return;
        nameForm.hidden = true;
        cur = null;
        resolve(n);
      };
    });
  }

  // Called by main for every keydown while `busy`.
  function key(e) {
    if (!cur || cur.kind === "name") return; // typing in the name box
    const k = e.code;
    if (cur.kind === "say") {
      if (k === advanceKey() || k === "Enter" || k === "Space") {
        e.preventDefault();
        if (!e.repeat) advance();
      }
      return;
    }
    const digit = DIGIT.exec(k);
    if (digit) cur.pick(+digit[1] - 1);
    else if (k in ARROW) cur.move(ARROW[k]);
    else if (k === advanceKey() || k === "Enter") !e.repeat && cur.confirm();
    else return;
    e.preventDefault();
  }

  function end() {
    if (cur?.timer) clearInterval(cur.timer);
    cur = null;
    choicesEl.hidden = true;
    nameForm.hidden = true;
    show(false);
  }

  dlg.addEventListener("click", advance);

  function hud(score, frags, objective) {
    $("score").textContent = `Score ${score}`;
    $("frags").textContent = `Fragments ${frags}/3`;
    $("objective").textContent = objective;
  }

  let noticeTimer = 0;
  function notice(msg) {
    $("notice").textContent = msg;
    $("notice").hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => ($("notice").hidden = true), 4000);
  }

  // Registration and login. accounts: from createAccounts. Resolves with the account id.
  function showAccount(accounts) {
    const scr = $("account");
    const form = $("account-form");
    let mode = accounts.any() ? "login" : "register";
    const paint = () => {
      const reg = mode === "register";
      $("acc-title").textContent = reg ? "Register" : "Log in";
      $("acc-go").textContent = reg ? "Register" : "Log in";
      $("acc-switch").textContent = reg ? "I already have an account" : "Create a new account";
      $("acc-again-row").hidden = !reg;
      $("acc-pass2").required = reg;
      $("acc-msg").textContent = "";
    };
    scr.hidden = false;
    paint();
    $("acc-user").value = accounts.any() ? accounts.displayName(accounts.last()) : "";
    $("acc-user").focus();
    $("acc-switch").onclick = () => {
      mode = mode === "register" ? "login" : "register";
      paint();
    };
    return new Promise((resolve) => {
      form.onsubmit = async (e) => {
        e.preventDefault();
        const r = mode === "register" ? await accounts.register($("acc-user").value, $("acc-pass").value, $("acc-pass2").value) : await accounts.login($("acc-user").value, $("acc-pass").value);
        if (!r.ok) {
          $("acc-msg").textContent = r.error;
          return;
        }
        $("acc-pass").value = $("acc-pass2").value = "";
        hideAll();
        scr.hidden = true;
        resolve(r.user);
      };
    });
  }

  // Eye buttons next to the password boxes show or hide what was typed.
  const eyes = [...document.querySelectorAll(".pw .eye")];
  const hideAll = () => eyes.forEach((b) => {
    b.previousElementSibling.type = "password";
    b.setAttribute("aria-pressed", "false");
    b.setAttribute("aria-label", "Show password");
  });
  eyes.forEach((b) => b.addEventListener("click", () => {
    const input = b.previousElementSibling;
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    b.setAttribute("aria-pressed", String(show));
    b.setAttribute("aria-label", show ? "Hide password" : "Show password");
    input.focus();
  }));

  function showTitle(canContinue) {
    $("title").hidden = false;
    $("continue").hidden = !canContinue;
    $("start").disabled = false;
    $("start").textContent = "Start";
    $("start").focus();
    return new Promise((resolve) => {
      const pick = (v) => {
        $("title").hidden = true;
        resolve(v);
      };
      $("start").onclick = () => pick("start");
      $("continue").onclick = () => pick("continue");
    });
  }

  // The end screen. Resolves with "again" (good ending only) or "title". The page reloads after that, so it never closes.
  function showEnding(good, finalScore) {
    document.exitPointerLock?.(); // the buttons need the mouse
    $("end-head").textContent = good ? "Codeterra is saved" : "Codeterra is corrupted";
    $("end-score").textContent = `Final score: ${finalScore}`;
    $("end-again").hidden = !good;
    $("ending").hidden = false;
    (good ? $("end-again") : $("end-title")).focus();
    return new Promise((resolve) => {
      $("end-again").onclick = () => resolve("again");
      $("end-title").onclick = () => resolve("title");
    });
  }

  function titleMessage(msg) {
    $("title").hidden = false;
    $("title-msg").textContent = msg;
  }

  const pauseEl = $("pause");
  function pause(on) {
    if (!$("ending").hidden || !$("cine").hidden) return; // the pointer lock ends with the ending screen, that is not a pause. Same for a cutscene (Esc skips it)
    if (pauseEl.hidden !== on) return;
    pauseEl.hidden = !on;
    if (on) $("resume").focus();
    else $("pause-msg").textContent = "";
  }
  $("resume").onclick = onResume;
  $("settings").onclick = () => {
    const panel = $("settings-panel");
    panel.hidden = !panel.hidden;
    $("settings").setAttribute("aria-expanded", String(!panel.hidden));
  };
  $("restart").onclick = () => location.reload(); // the autosave stays, Continue is still offered

  const setTextMs = (ms) => { typeMs = ms; };

  return { say, choose, askName, showEnding, showAccount, key, end, hud, notice, showTitle, titleMessage, pause, setTextMs, get busy() { return open; } };
}
