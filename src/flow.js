import { score, fragments, objective, sw } from "./state.js";

export const hudLine = (state) => ({ score: score(state), fragments: fragments(state), objective: objective(state) });

// Plays game data through the UI. Rules stay in game.js. `ui` needs say, choose, askName, end, showEnding.
// `onChange` runs after the state changed (HUD and autosave). `fx` plays screen effects, `cutscene.play(name, lines)` the cinematic scenes (lines are data.cutscenes). `onEnd(pick)` runs after the ending screen.
export function createFlow({ game, ui, data, onChange, audio = { play() {} }, fx = { play: async () => {} }, cutscene = { play: async () => {} }, onEnd = () => {} }) {
  const quizzes = new Map(data.quiz.map((q) => [q.id, q]));

  // The data's "title" step is handled by the ending screen, so it is not played here.
  async function playSteps(steps, toneCount = 0, tone = "") {
    let shown = 0;
    for (const s of steps) {
      if (s.t === "text") await ui.say(s, shown++ < toneCount ? { tone } : {});
      else if (s.t === "audio") audio.play(s.kind, s.name);
      else if (s.t === "fx") await fx.play(s.name, s.args);
    }
  }

  // The last intro box is always the code snippet. The first boxes of the result get a right or wrong colour.
  async function quiz(q, npcId) {
    const last = q.intro.length - 1;
    for (let i = 0; i <= last; i++) await ui.say(q.intro[i], { code: i === last });
    const choice = await ui.choose(q.options);
    const { right, steps } = game.answer(q.id, choice, npcId);
    onChange();
    audio.play("se", right ? "Right" : "Wrong");
    await playSteps(steps, (right ? q.right : q.wrong).length, right ? "right" : "wrong");
  }

  // Prompt, then the three spells in order. One try each, the game rules decide the ending.
  async function boss() {
    const b = data.boss;
    for (const box of b.prompt) await ui.say(box);
    if ((await ui.choose([b.yes, b.no])) !== 0) return; // "Not yet": nothing started, nothing changed
    await playSteps(game.startBoss());
    onChange();
    while (game.spell()) {
      const sp = game.spell();
      const last = sp.intro.length - 1;
      for (let i = 0; i <= last; i++) await ui.say(sp.intro[i], { code: i === last });
      const r = game.answerSpell(await ui.choose(sp.options));
      onChange();
      audio.play("se", r.right ? "Right" : "Wrong");
      await playSteps(r.steps, (r.right ? sp.hit : sp.miss).length, r.right ? "right" : "wrong");
      if (r.ending) {
        ui.end();
        await cutscene.play(r.ending, data.cutscenes?.[r.ending]);
        onEnd(await ui.showEnding(r.ending === "good", score(game.state)));
      }
    }
  }

  async function talk(npcId) {
    try {
      const page = game.pick(npcId);
      if (!page) return;
      if (page.quiz) {
        const q = quizzes.get(page.quiz);
        if (!q) throw new Error(`unknown quiz ${page.quiz}`);
        await quiz(q, npcId);
      } else if (page.boss) {
        await boss();
      } else for (const box of page.lines) await ui.say(box);
    } catch (e) {
      console.error(e);
      ui.notice?.("Something went wrong in that conversation.");
    } finally {
      ui.end();
      onChange();
    }
  }

  // Intro text and the name box.
  async function intro() {
    await cutscene.play("intro", data.cutscenes?.intro);
    for (const s of data.story.steps) {
      if (s.t === "text") await ui.say(s);
      else if (s.t === "audio") audio.play(s.kind, s.name);
      else if (s.t === "fx") await fx.play(s.name, s.args);
      else if (s.t === "nameInput") game.state.name = await ui.askName();
    }
    ui.end();
    onChange();
  }

  // Text from a door page, for example the sealed stairs.
  async function message(boxes) {
    try {
      for (const box of boxes) await ui.say(box);
    } finally {
      ui.end();
      onChange();
    }
  }

  return { talk, intro, message };
}
