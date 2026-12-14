// The chance card in the web runtime (decision 0043 §1, §8, §12–§15): drawn as a `counters` card tagged CHANCE; its
// size and its controls never follow the learner (every value of every control as the runtime offers it, greyed ones
// too, and a draw tapped through the session); Draw is one main control (decision 0043 §17.4 (c)), offered only on a
// draw from a bag, its options the lesson's words; the picture in English and Chinese with the answer hidden and shown,
// no word under 14 units in either.
import test from "node:test";
import { stated } from "../../plugin-math/test/chance-fixtures.js";
import assert from "node:assert/strict";
import { normalizeAuthoringLesson, type AuthoringLesson, type ComponentCardState } from "../../core/src/index.js";
import type { PlaybackCheckpoint } from "../../player-core/src/index.js";
import { tapeCardTag } from "../src/board-view.js";
import { ComponentControlsView, componentControlModels, componentControlWords, presentComponentNode } from "../src/component-cards.js";
import { measureSemanticNode } from "../src/layout.js";
import { BrowserLessonSession, type PlaybackStore } from "../src/runtime.js";
import type { StudentOperationLog } from "../src/student-operations.js";
import type { StudentTaskProgressLog } from "../src/student-tasks.js";
import { uiText } from "../src/ui-localization.js";
import { CHANCE_COMPONENT, countersName, renderCounters, type ChancePicture, type CountersPicture } from "../../plugin-math/src/index.js";
import { CHANCE_WORDS, chanceAnswer } from "../../plugin-math/src/chance-view.js";

class MemoryStore implements PlaybackStore {
  values = new Map<string, PlaybackCheckpoint>();
  load(key: string): PlaybackCheckpoint | undefined { return structuredClone(this.values.get(key)); }
  save(key: string, checkpoint: PlaybackCheckpoint): void { this.values.set(key, structuredClone(checkpoint)); }
  remove(key: string): void { this.values.delete(key); }
  loadStudentOperations(): unknown { return undefined; }
  saveStudentOperations(_key: string, _log: StudentOperationLog): void { /* kept in the session */ }
  removeStudentOperations(): void { /* nothing kept */ }
  loadStudentTaskProgress(): unknown { return undefined; }
  saveStudentTaskProgress(_key: string, _log: StudentTaskProgressLog): void { /* kept in the session */ }
  removeStudentTaskProgress(): void { /* nothing kept */ }
}

const lesson = (content: Record<string, unknown>): AuthoringLesson => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "en-US", title: "Chance", goals: ["Probability"] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content, place: { relation: "new_region" } }] },
  ] }],
  close: { summary: "Done.", focus: ["card"] },
} as unknown as AuthoringLesson);
const played = (name: string, args: Record<string, unknown>) => {
  const session = new BrowserLessonSession(normalizeAuthoringLesson(lesson({ component: "math/chance@1", args: stated(args) }), { lessonId: name, boardId: "b", baseRevision: 0, regionIntent: "new_topic" }), new MemoryStore(), name, { reducedMotion: true });
  for (let index = 0; index < 50 && session.projection.status !== "completed"; index += 1) session.advance();
  return session;
};
const idOf = (session: BrowserLessonSession) => Object.keys(session.projection.board!.nodes).find((key) => session.projection.board!.nodes[key]!.kind === "component")!;
const cardOf = (session: BrowserLessonSession) => session.projection.board!.nodes[idOf(session)]!.content as unknown as ComponentCardState;
const pictureOf = (session: BrowserLessonSession) => cardOf(session).derived as unknown as ChancePicture;
const presented = (session: BrowserLessonSession) => presentComponentNode(session.projection.board!.nodes[idOf(session)]!, { noSolution: "" });
const sizeOf = (session: BrowserLessonSession) => JSON.stringify(measureSemanticNode(presented(session)));
/** The controls as the host lays them out: path, kind, range, label and whether shown; not the value or whether usable now. */
const controlsOf = (session: BrowserLessonSession) => JSON.stringify(componentControlModels(session.projection.board).map(({ key: _key, nodeId: _node, value: _value, valueText: _text, disabled: _disabled, ...shape }) => shape));
const say = (locale: string) => (source: string, values?: Record<string, string | number>) => uiText(locale, source, values);

const DIE = [1, 2, 3, 4, 5, 6].map((n) => ({ label: String(n), number: n }));
const CALLS: Record<string, Record<string, unknown>> = {
  die: { question: "probability", device: "die", outcomes: DIE, condition: "even", title: "Rolling a die" },
  spinner: { question: "probability", device: "spinner", outcomes: [{ label: "red", colour: "red", count: 3, event: true }, { label: "blue", colour: "blue", count: 4 }], reveal: false },
  draw: { question: "draw", device: "bag", outcomes: [{ label: "red", colour: "red", count: 2, event: true, drawn: 1 }, { label: "blue", colour: "blue", count: 3 }] },
  compare: { question: "compare", device: "spinner", second_device: "bag", outcomes: [{ label: "A", count: 3, event: true }, { label: "B", count: 5 }, { label: "A", event: true, device: 2 }, { label: "B", device: 2 }] },
  trials: { question: "trials", device: "coin", outcomes: [{ label: "heads", event: true }, { label: "tails" }] },
  drawSpinner: { question: "draw", device: "spinner", outcomes: [{ label: "A", event: true, drawn: 1 }, { label: "B" }] },
};

/** Every value of every control, greyed ones too, as the runtime offers it: the card's size and the controls stay. */
function sweepControls(session: BrowserLessonSession, name: string, size: string, controls: string): void {
  const id = idOf(session);
  for (const model of componentControlModels(session.projection.board)) {
    assert.equal(model.hidden, false, `${name} ${model.path}: never hidden`);
    const values = model.type === "boolean" ? [!model.value, model.value] : model.type === "choice" ? [...model.choices!, model.value] : Array.from({ length: Math.round((model.max! - model.min!) / model.step!) + 1 }, (_, at) => model.min! + at * model.step!);
    const start = model.value;
    for (const value of values) {
      session.changeStudentParameter(id, model.path, value, "mouse");
      assert.equal(sizeOf(session), size, `${name} ${model.path} = ${String(value)}: the card keeps its size`);
      assert.equal(controlsOf(session), controls, `${name} ${model.path} = ${String(value)}: the same controls, the same ranges`);
    }
    session.changeStudentParameter(id, model.path, start, "mouse");
  }
}

test("the chance card is a counters card tagged CHANCE, and its size never follows the learner: every control", () => {
  for (const [name, args] of Object.entries(CALLS)) {
    const session = played(name, args);
    const node = presented(session);
    assert.equal(node.kind, "counters", name);
    assert.equal(tapeCardTag(node.content)!.toUpperCase(), "CHANCE", name);
    assert.equal(countersName(node.content as unknown as CountersPicture), CHANCE_WORDS.name);
    sweepControls(session, name, sizeOf(session), controlsOf(session));
  }
});

test("Draw is one main control: none or a colour, one counter out by the menu or a tap; never in a rows section, the size kept", () => {
  const session = played("draw", CALLS.draw!);
  const id = idOf(session);
  const size = sizeOf(session), controls = controlsOf(session);
  const models = () => componentControlModels(session.projection.board);
  const greyed = () => models().filter((model) => model.disabled).map((model) => model.path);
  assert.deepEqual(models().map((model) => model.path), ["take", "trials", "reveal"]);
  assert.deepEqual(greyed(), ["trials"], "Draw is usable on a draw from a bag; Trials greyed");
  const draw = models()[0]!;
  assert.deepEqual([draw.type, draw.section, draw.sectionLabel, draw.value, draw.choices], ["choice", "main", undefined, "none", ["none", "r1", "r2"]]);
  assert.deepEqual(draw.choiceLabels, { none: "不摸" });
  assert.deepEqual(draw.choiceTexts, { r1: "red", r2: "blue" }, "each colour by its label as the lesson wrote it");
  // A tap on a red counter: Draw is red; again: nothing; on a blue one: Draw is blue, the red back in the bag.
  assert.ok("operation" in session.tapStudentCard(id, { kind: "take", place: 0 }, "touch"));
  assert.equal(cardOf(session).args.take, "r1");
  assert.equal(models()[0]!.value, "r1");
  assert.ok(!("operation" in session.tapStudentCard(id, { kind: "take", place: 0 }, "touch")), "red is out already: no tap");
  assert.equal(chanceAnswer(say("en-US"), pictureOf(session)), "After the draws: 0 = 0%, impossible");
  assert.ok("operation" in session.tapStudentCard(id, { kind: "take", place: 1 }, "touch"));
  assert.equal(cardOf(session).args.take, "r2");
  assert.equal(chanceAnswer(say("en-US"), pictureOf(session)), "After the draws: 1/3 ≈ 0.33 ≈ 33%, unlikely");
  // The menu puts it back.
  session.changeStudentParameter(id, "take", "none", "mouse");
  assert.equal(chanceAnswer(say("en-US"), pictureOf(session)), "After the draws: 1/4 = 0.25 = 25%, unlikely");
  assert.equal(sizeOf(session), size);
  assert.equal(controlsOf(session), controls);
  // Draw on a spinner is drawn as probability: Draw greyed (none only), no tap.
  const spinner = played("drawSpinner", CALLS.drawSpinner!);
  assert.deepEqual(componentControlModels(spinner.projection.board).filter((model) => model.disabled).map((model) => model.path), ["take", "trials"]);
  assert.deepEqual(componentControlModels(spinner.projection.board)[0]!.choices, ["none"]);
  assert.ok(!("operation" in spinner.tapStudentCard(idOf(spinner), { kind: "take", place: 0 }, "touch")));
  // No chance control is in a rows section, on any question.
  for (const [name, args] of Object.entries(CALLS)) {
    for (const model of componentControlModels(played(name, args).projection.board)) assert.equal(model.section, "main", `${name} ${model.path}`);
  }
});

test("a draw down to the last counter: Draw takes it and the bag is empty", () => {
  const session = played("last", { question: "draw", device: "bag", outcomes: [{ label: "red", count: 2, event: true, drawn: 2 }, { label: "blue", count: 1 }] });
  assert.deepEqual(componentControlModels(session.projection.board)[0]!.choices, ["none", "r2"], "red has none left: not offered");
  assert.ok("operation" in session.tapStudentCard(idOf(session), { kind: "take", place: 1 }, "touch"));
  assert.equal(chanceAnswer(say("en-US"), pictureOf(session)), "The bag is empty");
});

test("the controls' words: Draw (None or a colour as the lesson names it), Trials, Show answer; short, no measure words, English with no Chinese", () => {
  const session = played("draw", CALLS.draw!);
  const labels = componentControlModels(session.projection.board).map((model) => model.label && "source" in model.label ? componentControlWords(model.label.source, model.label.values, "en-US") : undefined);
  assert.deepEqual(labels, ["Draw", "Trials", "Show answer"]);
  assert.equal(uiText("en-US", "不摸"), "None");
  const trials = componentControlModels(played("trials", CALLS.trials!).projection.board).find((model) => model.path === "trials")!;
  assert.equal(trials.valueText, "0 / 200");
  for (const source of ["次数", "摸出", "不摸", "写出答案"]) {
    assert.ok([...source].length <= 6 && uiText("en-US", source).length <= 14, source);
    assert.doesNotMatch(source, /[个枚张颗]/u, source);
  }
  for (const source of Object.values(CHANCE_COMPONENT.labels!)) assert.doesNotMatch(uiText("en-US", source, { label: "red" }), /[一-鿿]/u, source);
  for (const source of Object.values(CHANCE_WORDS) as string[]) {
    const english = uiText("en-US", source, { n: 3, kind: "spinner", line: "1/2 = 0.5 = 50%", word: "even chance", share: "2/5 = 0.4 = 40%" });
    assert.doesNotMatch(english, /[一-鿿（）：，]/u, source);
    assert.doesNotMatch(english, /[{}]/u, source);
  }
});

/** Just enough SVG DOM to draw a card and read back its words, localized through the board's translator. */
class FakeNode {
  children: FakeNode[] = [];
  attributes = new Map<string, string>();
  dataset: Record<string, string> = {};
  textContent = "";
  constructor(readonly tagName: string) {}
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  append(...nodes: FakeNode[]): void { this.children.push(...nodes); }
  all(): FakeNode[] { return this.children.flatMap((child) => [child, ...child.all()]); }
}
function textsOf(session: BrowserLessonSession, locale: string): string[] {
  const globals = globalThis as unknown as Record<string, unknown>;
  const saved = globals.document;
  globals.document = { createElementNS: (_ns: string, name: string) => new FakeNode(name) };
  try {
    const parent = new FakeNode("div");
    renderCounters(parent as unknown as HTMLElement, presented(session).content as Record<string, unknown>, { localize: (_element, apply) => apply(say(locale)) });
    const svg = parent.children[0]!;
    return [svg.getAttribute("aria-label") ?? "", ...svg.all().map((node) => node.textContent).filter(Boolean)];
  } finally { globals.document = saved; }
}

test("the picture in both languages: the answer ? while hidden, written when shown", () => {
  const shown = textsOf(played("die", CALLS.die!), "en-US");
  assert.ok(shown.includes("Probability 1/2 = 0.5 = 50%: even chance"), shown.join(" | "));
  assert.ok(shown.includes("✓ Event") && shown.includes("Outcome") && shown.includes("Chance"));
  assert.equal(shown[0], "Chance", "the card's name");
  const zh = textsOf(played("die", CALLS.die!), "zh-CN");
  assert.ok(zh.includes("概率 1/2 = 0.5 = 50%，可能性一半"), zh.join(" | "));
  const hidden = textsOf(played("spinner", CALLS.spinner!), "en-US");
  assert.ok(hidden.includes("Probability ?"), hidden.join(" | "));
  assert.ok(!hidden.some((text) => /3\/7|%|≈/u.test(text)), "nothing of the answer is drawn");
  // compare: each device's heading and probability, and which gives the event more often.
  const compare = textsOf(played("compare", CALLS.compare!), "en-US");
  for (const text of ["First: spinner", "Second: bag", "Probability 3/8 = 0.375 = 37.5%", "Probability 1/2 = 0.5 = 50%", "The second gives it more often"]) assert.ok(compare.includes(text), `${text} in ${compare.join(" | ")}`);
  // trials: the results' label and the share, as the slider moves.
  const trials = played("trials", CALLS.trials!);
  trials.changeStudentParameter(idOf(trials), "trials", 50, "mouse");
  const texts = textsOf(trials, "en-US");
  assert.ok(texts.includes("First 50 results"), texts.join(" | "));
  assert.ok(texts.some((text) => /^Event share \d+\/\d+ .*; probability 1\/2 = 0\.5 = 50%$/u.test(text) || /^Event share \d+ = .*; probability/u.test(text)), texts.join(" | "));
  // A draw: the tray and the bag after.
  const draw = textsOf(played("draw", CALLS.draw!), "en-US");
  for (const text of ["Taken out: 1", "4 left in the bag", "After the draws: 1/4 = 0.25 = 25%, unlikely"]) assert.ok(draw.includes(text), `${text} in ${draw.join(" | ")}`);
});

/** Just enough DOM for `ComponentControlsView`: elements, children, options. */
class FakeElement {
  children: FakeElement[] = [];
  parent: FakeElement | null = null;
  attributes = new Map<string, string>();
  dataset: Record<string, string> = {};
  hidden = false; open = false; disabled = false; checked = false;
  value = ""; type = ""; min = ""; max = ""; step = ""; className = "";
  private text = "";
  classList = { toggle: () => undefined };
  constructor(readonly tagName: string) {}
  get textContent(): string { return this.children.length ? this.children.map((child) => child.textContent).join("") : this.text; }
  set textContent(value: string) { this.children = []; this.text = value; }
  get firstElementChild(): FakeElement | null { return this.children[0] ?? null; }
  get options(): FakeElement[] { return this.children; }
  append(...nodes: FakeElement[]): void { for (const node of nodes) { node.remove(); node.parent = this; this.children.push(node); } }
  replaceChildren(...nodes: FakeElement[]): void { for (const child of this.children) child.parent = null; this.children = []; this.append(...nodes); }
  remove(): void { if (this.parent) this.parent.children = this.parent.children.filter((child) => child !== this); this.parent = null; }
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  removeAttribute(name: string): void { this.attributes.delete(name); }
  addEventListener(): void {}
  all(): FakeElement[] { return this.children.flatMap((child) => [child, ...child.all()]); }
}
class FakeSelect extends FakeElement {}

test("the Draw menu as the host shows it: under the picture with the other controls, None in the host's words, each colour as the lesson wrote it", () => {
  const globals = globalThis as unknown as Record<string, unknown>;
  const saved = { document: globals.document, HTMLSelectElement: globals.HTMLSelectElement };
  globals.document = { createElement: (tag: string) => (tag === "select" ? new FakeSelect(tag) : new FakeElement(tag)) };
  globals.HTMLSelectElement = FakeSelect;
  try {
    const session = played("draw", { question: "draw", device: "bag", outcomes: [{ label: "红", colour: "red", count: 2, event: true, drawn: 1 }, { label: "blue", colour: "blue", count: 3 }] });
    for (const [locale, words] of [["en-US", ["None", "红", "blue"]], ["zh-CN", ["不摸", "红", "blue"]]] as const) {
      const container = new FakeElement("div");
      new ComponentControlsView(container as unknown as HTMLElement, () => undefined, (source, values) => componentControlWords(source, values, locale)).render(componentControlModels(session.projection.board));
      const select = container.all().find((element) => element.tagName === "select")!;
      assert.deepEqual(select.options.map((option) => option.textContent), words, locale);
      assert.deepEqual(select.options.map((option) => option.value), ["none", "r1", "r2"]);
      assert.equal(select.parent!.parent!.className, "oll-component-controls-main", `${locale}: a main control`);
      const rows = container.all().find((element) => element.tagName === "details")!;
      assert.equal(rows.hidden, true, `${locale}: no rows section`);
      assert.equal(rows.all().filter((element) => element.className === "oll-component-control").length, 0);
    }
  } finally {
    globals.document = saved.document;
    globals.HTMLSelectElement = saved.HTMLSelectElement;
  }
});

/** The font sizes of every word the picture draws, in a language. */
function fontsOf(session: BrowserLessonSession, locale: string): number[] {
  const globals = globalThis as unknown as Record<string, unknown>;
  const saved = globals.document;
  globals.document = { createElementNS: (_ns: string, name: string) => new FakeNode(name) };
  try {
    const parent = new FakeNode("div");
    renderCounters(parent as unknown as HTMLElement, presented(session).content as Record<string, unknown>, { live: true, localize: (_element, apply) => apply(say(locale)) });
    return parent.children[0]!.all().filter((node) => node.tagName === "text" && node.textContent).map((node) => Number(node.getAttribute("font-size")));
  } finally { globals.document = saved; }
}

test("no word under 14 units in either language on the four review lessons, at every state of their controls (decision 0043 §17.5)", () => {
  const FACES = DIE.map((face) => ({ ...face }));
  const lessons: Record<string, Record<string, unknown>> = {
    "CH-DIE": { question: "probability", device: "die", outcomes: FACES, condition: "even" },
    "CH-DRAW": { question: "draw", device: "bag", outcomes: [{ label: "red", colour: "red", count: 3, drawn: 1 }, { label: "blue", colour: "blue", count: 2, event: true }, { label: "green", colour: "green", count: 1 }] },
    "CH-TRIALS": { question: "trials", device: "coin", outcomes: [{ label: "H", event: true }, { label: "T" }] },
    "CH-COMPARE": { question: "compare", device: "die", second_device: "coin", outcomes: [...FACES, { label: "H", device: 2, event: true }, { label: "T", device: 2 }] },
  };
  for (const [name, args] of Object.entries(lessons)) {
    const session = played(name, args);
    const id = idOf(session);
    const check = (state: string) => { for (const locale of ["en-US", "zh-CN"]) assert.ok(Math.min(...fontsOf(session, locale)) >= 14, `${name} ${state} ${locale}: ${Math.min(...fontsOf(session, locale))}`); };
    check("as the lesson leaves it");
    for (const model of componentControlModels(session.projection.board).filter((each) => !each.disabled)) {
      const values = model.type === "boolean" ? [!model.value, model.value] : model.type === "choice" ? [...model.choices!, model.value] : [model.max!, 37, model.value];
      for (const value of values) { session.changeStudentParameter(id, model.path, value, "mouse"); check(`${model.path} = ${String(value)}`); }
    }
  }
});
