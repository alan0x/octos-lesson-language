// The sample space in the web runtime (decision 0043 §2, §8, §12–§15): drawn as a `counters` card with the OUTCOMES corner
// tag; its controls (Steps, Whole, Show answer) always shown, Whole greyed unless the question is given with a given mark;
// its size never follows the learner (every value of every control as the runtime offers it); the answer's row ? until
// reveal; its own words follow the board's language.
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAuthoringLesson, type AuthoringLesson, type ComponentCardState } from "../../core/src/index.js";
import type { PlaybackCheckpoint } from "../../player-core/src/index.js";
import { tapeCardTag } from "../src/board-view.js";
import { componentControlModels, componentControlWords, presentComponentNode } from "../src/component-cards.js";
import { measureSemanticNode } from "../src/layout.js";
import { BrowserLessonSession, type PlaybackStore } from "../src/runtime.js";
import type { StudentOperationLog } from "../src/student-operations.js";
import type { StudentTaskProgressLog } from "../src/student-tasks.js";
import { uiText } from "../src/ui-localization.js";
import { SAMPLE_SPACE_WORDS, countersName, renderCounters, type CountersPicture, type SampleSpacePicture } from "../../plugin-math/src/index.js";
import { sampleSpaceAnswer } from "../../plugin-math/src/sample-space-view.js";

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
  lesson: { mode: "explain", language: "en-US", title: "Outcomes", goals: ["Count"] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content, place: { relation: "new_region" } }] },
  ] }],
  close: { summary: "Done.", focus: ["card"] },
} as unknown as AuthoringLesson);
const played = (name: string, args: Record<string, unknown>) => {
  const session = new BrowserLessonSession(normalizeAuthoringLesson(lesson({ component: "math/sample_space@1", args }), { lessonId: name, boardId: "b", baseRevision: 0, regionIntent: "new_topic" }), new MemoryStore(), name, { reducedMotion: true });
  for (let index = 0; index < 50 && session.projection.status !== "completed"; index += 1) session.advance();
  return session;
};
const idOf = (session: BrowserLessonSession) => Object.keys(session.projection.board!.nodes).find((key) => session.projection.board!.nodes[key]!.kind === "component")!;
const presented = (session: BrowserLessonSession) => presentComponentNode(session.projection.board!.nodes[idOf(session)]!, { noSolution: "" });
const sizeOf = (session: BrowserLessonSession) => JSON.stringify(measureSemanticNode(presented(session)));
const pictureOf = (session: BrowserLessonSession) => presented(session).content as unknown as SampleSpacePicture;
const cardOf = (session: BrowserLessonSession) => session.projection.board!.nodes[idOf(session)]!.content as unknown as ComponentCardState;
/** The controls as the host lays them out: path, kind, range, label and whether shown; not the value or whether usable now. */
const controlsOf = (session: BrowserLessonSession) => JSON.stringify(componentControlModels(session.projection.board).map(({ key: _key, nodeId: _node, value: _value, valueText: _text, disabled: _disabled, ...shape }) => shape));

const die = (marks: Record<number, Record<string, unknown>> = {}) => [1, 2, 3, 4, 5, 6].map((n) => ({ label: String(n), number: n, ...(marks[n] ?? {}) }));
const coin = () => [{ label: "H" }, { label: "T" }];
const CALLS: Record<string, Record<string, unknown>> = {
  count: { question: "count", first: coin(), second: die() },
  sum: { question: "probability", first: die(), second: die(), combine: "sum", condition: "equal", number: 7 },
  given: { question: "given", first: die({ 6: { given: true } }), second: die(), combine: "sum", condition: "at_least", number: 10, reveal: false },
  bag: { question: "probability", join: "and", first: [{ label: "red", count: 3, event: true }, { label: "blue", count: 2 }], second: [{ label: "red", count: 3, event: true }, { label: "blue", count: 2 }], replace: false, view: "tree", title: "Two counters, not put back" },
  coins: { question: "probability", first: [{ label: "H", event: true }, { label: "T" }], second: [{ label: "H", event: true }, { label: "T" }], third: [{ label: "H", event: true }, { label: "T" }], join: "or" },
  dice: { question: "count", first: die(), second: die(), third: die(), view: "grid", reveal: false },
};

/** Just enough SVG DOM to draw a card and read back its classes and words. */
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
  classes(): string[] { return (this.getAttribute("class") ?? "").split(" ").filter(Boolean); }
}
function drawn(session: BrowserLessonSession, locale = "en-US"): FakeNode {
  const globals = globalThis as unknown as Record<string, unknown>;
  const saved = globals.document;
  globals.document = { createElementNS: (_ns: string, name: string) => new FakeNode(name) };
  try {
    const parent = new FakeNode("div");
    renderCounters(parent as unknown as HTMLElement, presented(session).content as Record<string, unknown>, { localize: (_element, apply) => apply((source, values) => uiText(locale, source, values)) });
    return parent.children[0]!;
  } finally { globals.document = saved; }
}
const answerRow = (svg: FakeNode) => svg.all().find((node) => node.classes().includes("sample-space-answer"))!.textContent;

test("the sample space is a counters card tagged OUTCOMES, its three controls always shown, and its size never follows the learner", () => {
  for (const [name, args] of Object.entries(CALLS)) {
    const session = played(name, args);
    const id = idOf(session);
    const node = presented(session);
    assert.equal(node.kind, "counters", name);
    assert.equal(tapeCardTag(node.content), "outcomes", name);
    assert.equal(tapeCardTag(node.content)!.toUpperCase(), "OUTCOMES", name);
    assert.equal(countersName(node.content as unknown as CountersPicture), SAMPLE_SPACE_WORDS.name);
    const size = sizeOf(session), controls = controlsOf(session);
    const models = componentControlModels(session.projection.board);
    assert.deepEqual(models.filter((model) => !model.hidden).map((model) => model.path), ["steps", "whole", "reveal"], `${name}: never hidden`);
    assert.deepEqual(models.filter((model) => model.disabled).map((model) => model.path), name === "given" ? [] : ["whole"], `${name}: whole greyed unless given with a given mark`);
    let states = 0;
    for (const model of models.filter((each) => !each.disabled)) {
      const values = model.type === "boolean" ? [!model.value, model.value] : model.type === "choice" ? [...model.choices!, model.value] : Array.from({ length: Math.round((model.max! - model.min!) / model.step!) + 1 }, (_, at) => model.min! + at * model.step!);
      if (model.type === "integer") assert.ok(model.max! > model.min!, `${name} ${model.path}: more than one value`);
      for (const value of values) {
        session.changeStudentParameter(id, model.path, value, "mouse");
        assert.equal(sizeOf(session), size, `${name} ${model.path} = ${String(value)}: the card keeps its size`);
        assert.equal(controlsOf(session), controls, `${name} ${model.path} = ${String(value)}: the same controls, the same ranges`);
        states += 1;
      }
    }
    assert.ok(states >= 4, `${name}: ${states} states`);
  }
});

test("the answer's row is ? until reveal, then the count and the probability, in the board's language", () => {
  const hidden = played("given", CALLS.given!);
  assert.equal(pictureOf(hidden).answer.hidden, true);
  assert.equal(answerRow(drawn(hidden)), "Given: ? of ? outcomes in the event, P = ?");
  assert.equal(answerRow(drawn(hidden, "zh-CN")), "已知 ? 种中，事件 ? 种，P = ?");
  hidden.changeStudentParameter(idOf(hidden), "reveal", true, "mouse");
  assert.equal(answerRow(drawn(hidden)), "Given: 3 of 6 outcomes in the event, P = 1/2 = 0.5 = 50%");
  assert.equal(answerRow(drawn(hidden, "zh-CN")), "已知 6 种中，事件 3 种，P = 1/2 = 0.5 = 50%");
  // The whole: the rest greyed, the answer unchanged.
  hidden.changeStudentParameter(idOf(hidden), "whole", "given", "mouse");
  assert.equal(pictureOf(hidden).greyed, true);
  assert.equal(answerRow(drawn(hidden)), "Given: 3 of 6 outcomes in the event, P = 1/2 = 0.5 = 50%");
  assert.equal(drawn(hidden).all().filter((node) => node.classes().includes("sample-space-cell-muted")).length, 30);
  const dice = played("dice", CALLS.dice!);
  assert.equal(answerRow(drawn(dice)), "? outcomes");
  assert.equal(componentControlModels(dice.projection.board).find((model) => model.path === "steps")!.valueText, "?", "the Steps readout counts toward the hidden answer");
  dice.changeStudentParameter(idOf(dice), "reveal", true, "mouse");
  assert.equal(answerRow(drawn(dice)), "216 outcomes");
  assert.equal(componentControlModels(dice.projection.board).find((model) => model.path === "steps")!.valueText, "216 / 216");
  assert.equal(pictureOf(dice).view, "collapsed", "three dice: the tree's first stage, × 36 each");
  assert.deepEqual(drawn(dice).all().filter((node) => node.classes().includes("sample-space-each")).map((node) => node.textContent), Array(6).fill("× 36 each"));
  assert.equal(answerRow(drawn(played("sum", CALLS.sum!))), "Event: 6 of 36 outcomes, P = 1/6 ≈ 0.167 ≈ 16.7%");
});

test("the Steps slider lists the outcomes one at a time and writes k / n; the picture fills in place", () => {
  const session = played("bag", CALLS.bag!);
  const steps = () => componentControlModels(session.projection.board).find((model) => model.path === "steps")!;
  assert.deepEqual([steps().min, steps().max, steps().value, steps().valueText], [0, 4, 4, "4 / 4"], "unset: every outcome listed");
  const operation = session.changeStudentParameter(idOf(session), "steps", 1, "mouse");
  assert.deepEqual([operation?.before.value, operation?.after.value], [4, 1], "logged from the count, not from no value");
  assert.equal(steps().valueText, "1 / 4");
  assert.deepEqual(pictureOf(session).outcomes.map((outcome) => outcome.listed), [true, false, false, false]);
  const svg = drawn(session);
  assert.equal(svg.all().filter((node) => node.classes().includes("sample-space-leaf-text")).length, 1);
  assert.deepEqual(svg.all().filter((node) => node.classes().includes("sample-space-caption")).map((node) => node.textContent), ["Stage 1", "Stage 2"]);
  assert.equal(cardOf(session).lesson_args.steps, undefined, "the lesson's values stay");
});

test("the card's words in both languages: short control words, no Chinese left in English", () => {
  for (const [source, english] of Object.entries({ "步骤": "Steps", "整体": "Whole", "写出答案": "Show answer" })) {
    assert.equal(componentControlWords(source, undefined, "en-US"), english);
    assert.ok([...source].length <= 7 && english.length <= 15, source);
    assert.doesNotMatch(source, /[个枚张颗]/u, `${source}: no measure word`);
  }
  const values = { stage: 2, n: 36, listed: 4, count: 12, event: 6, total: 36, p: "1/6", given: 6, both: 3 };
  for (const source of Object.values(SAMPLE_SPACE_WORDS) as string[]) {
    const english = uiText("en-US", source, values);
    assert.doesNotMatch(english, /[⺀-鿿　-〿＀-￯]/u, `${source}: ${english}`);
    assert.doesNotMatch(english, /\{\w+\}/u, `${source}: every placeholder filled`);
  }
  assert.equal(uiText("en-US", SAMPLE_SPACE_WORDS.name), "Outcomes");
  assert.equal(uiText("en-US", SAMPLE_SPACE_WORDS.eachListed, values), "× 36 each (4 listed)");
  const say = (locale: string) => (source: string, more?: Record<string, string | number>) => uiText(locale, source, more);
  assert.equal(sampleSpaceAnswer(say("en-US"), pictureOf(played("count", CALLS.count!))), "12 outcomes");
  assert.equal(sampleSpaceAnswer(say("zh-CN"), pictureOf(played("count", CALLS.count!))), "共 12 种结果");
});
