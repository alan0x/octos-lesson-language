// Algebra tiles in the web runtime (decision 0042 §5): drawn as a `counters` card tagged "algebra tiles"; its size never
// follows the learner (Steps, Length of x and Show answer at every value); the Steps slider and the card write the step
// names in the board's language; the simplified expression shows as ? while kept back.
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAuthoringLesson, type AuthoringLesson } from "../../core/src/index.js";
import type { PlaybackCheckpoint } from "../../player-core/src/index.js";
import { tapeCardTag } from "../src/board-view.js";
import { componentControlModels, presentComponentNode, withTileStepWords } from "../src/component-cards.js";
import { measureSemanticNode } from "../src/layout.js";
import { BrowserLessonSession, type PlaybackStore } from "../src/runtime.js";
import type { StudentOperationLog } from "../src/student-operations.js";
import type { StudentTaskProgressLog } from "../src/student-tasks.js";
import { uiText } from "../src/ui-localization.js";
import { ALGEBRA_TILES_STEPS, ALGEBRA_TILES_WORDS, TILES_WORDS, renderCounters } from "../../plugin-math/src/index.js";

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
  lesson: { mode: "explain", language: "en-US", title: "Algebra", goals: ["Look"] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content, place: { relation: "new_region" } }] },
  ] }],
  close: { summary: "Done.", focus: ["card"] },
} as unknown as AuthoringLesson);
const played = (component: string, name: string, args: Record<string, unknown>) => {
  const session = new BrowserLessonSession(normalizeAuthoringLesson(lesson({ component, args }), { lessonId: name, boardId: "b", baseRevision: 0, regionIntent: "new_topic" }), new MemoryStore(), name, { reducedMotion: true });
  for (let index = 0; index < 50 && session.projection.status !== "completed"; index += 1) session.advance();
  return session;
};
const idOf = (session: BrowserLessonSession) => Object.keys(session.projection.board!.nodes).find((key) => session.projection.board!.nodes[key]!.kind === "component")!;
const presented = (session: BrowserLessonSession) => presentComponentNode(session.projection.board!.nodes[idOf(session)]!, { noSolution: "" });
const sizeOf = (session: BrowserLessonSession) => JSON.stringify(measureSemanticNode(presented(session)));

/** Just enough SVG DOM to draw a card and read back its words. */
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
/** The card drawn as the board draws it, its words in the locale: the aria-label and every text, in order. */
function wordsOf(session: BrowserLessonSession, locale: string): { label: string; texts: string[] } {
  const globals = globalThis as unknown as Record<string, unknown>;
  const saved = globals.document;
  globals.document = { createElementNS: (_ns: string, name: string) => new FakeNode(name) };
  try {
    const parent = new FakeNode("div");
    renderCounters(parent as unknown as HTMLElement, presented(session).content as Record<string, unknown>, { localize: (_element, apply) => apply((source, values) => uiText(locale, source, values)) });
    const svg = parent.children[0]!;
    return { label: svg.getAttribute("aria-label")!, texts: svg.all().filter((node) => node.tagName === "text").map((node) => node.textContent).filter(Boolean) };
  } finally { globals.document = saved; }
}
const CHINESE = /[一-鿿]/u;

/** Every visible control at every step of its slider: the card never changes size. */
function sweep(session: BrowserLessonSession, name: string): number {
  const id = idOf(session), size = sizeOf(session);
  let states = 0;
  for (const model of componentControlModels(session.projection.board).filter((each) => !each.hidden)) {
    if (model.type !== "boolean") assert.ok(model.max! > model.min!, `${name} ${model.path}: more than one value`);
    const values = model.type === "boolean" ? [false, true, false] : Array.from({ length: Math.round((model.max! - model.min!) / model.step!) + 1 }, (_, at) => Math.round((model.min! + at * model.step!) * 1e6) / 1e6);
    for (const value of values) {
      session.changeStudentParameter(id, model.path, value, "mouse");
      assert.equal(sizeOf(session), size, `${name} ${model.path} = ${String(value)}: the card keeps its size`);
      states += 1;
    }
  }
  return states;
}

const TILES = "math/algebra_tiles@1";
const CALLS: Record<string, Record<string, unknown>> = {
  collect: { question: "collect", first: [{ coefficient: 3, x: 1 }, { coefficient: 2 }, { coefficient: -1, x: 1 }, { coefficient: -5 }] },
  add: { question: "add", first: [{ coefficient: 1, x: 2 }, { coefficient: 2, x: 1, y: 1 }], second: [{ coefficient: -1, x: 2 }, { coefficient: 3, y: 2 }] },
  subtract: { question: "subtract", first: [{ coefficient: 3, x: 1 }, { coefficient: 2 }], second: [{ coefficient: 1, x: 1 }, { coefficient: -5 }], reveal: false },
  "no x": { question: "collect", first: [{ coefficient: 2, y: 1 }, { coefficient: -3 }] },
  piles: { question: "subtract", first: [{ coefficient: 20, x: 2 }, { coefficient: 13 }], second: [{ coefficient: -20, x: 2 }, { coefficient: 15 }] },
};

test("algebra tiles are a counters card tagged algebra tiles, and its size never follows the learner: every control at every value", () => {
  let states = 0;
  for (const [name, args] of Object.entries(CALLS)) {
    const session = played(TILES, name, args);
    assert.equal(presented(session).kind, "counters", name);
    assert.equal(tapeCardTag(presented(session).content), "algebra tiles", name);
    const paths = componentControlModels(session.projection.board).filter((each) => !each.hidden).map((model) => model.path);
    assert.deepEqual(paths, ["step", ...(name === "no x" ? [] : ["x"]), "reveal"], name);
    states += sweep(session, name);
  }
  assert.ok(states > 50, `${states} states`);
});

test("the Steps slider writes the step's name in the board's language; Length of x writes the length", () => {
  const session = played(TILES, "subtract", CALLS.subtract!);
  const models = componentControlModels(session.projection.board);
  const step = models.find((model) => model.path === "step")!, x = models.find((model) => model.path === "x")!;
  assert.equal(step.valueText, "去掉零对");
  assert.equal(x.valueText, "2.5");
  assert.equal(step.label && "source" in step.label ? step.label.source : undefined, "步骤");
  assert.equal(x.label && "source" in x.label ? x.label.source : undefined, "x 的长度");
  assert.equal(uiText("en-US", "步骤"), "Steps");
  assert.equal(uiText("en-US", "x 的长度"), "Length of x");
  const en = (source: string) => uiText("en-US", source), zh = (source: string) => uiText("zh-CN", source);
  assert.equal(withTileStepWords("先加零对", en), "Zero pairs added");
  assert.equal(withTileStepWords("先加零对", zh), "先加零对");
  assert.equal(withTileStepWords("2.5", en), "2.5", "anything else is left as it is");
  for (const name of Object.values(ALGEBRA_TILES_STEPS).flat()) assert.doesNotMatch(withTileStepWords(name, en), CHINESE, name);
  session.changeStudentParameter(idOf(session), "step", 1, "mouse");
  assert.equal(componentControlModels(session.projection.board).find((model) => model.path === "step")!.valueText, "先加零对");
});

test("the card's own words follow the board's language: the name, the step, the take-away caption and × n", () => {
  for (const [name, args] of Object.entries(CALLS)) {
    const session = played(TILES, name, args);
    const id = idOf(session);
    for (let step = 0; step <= 4; step += 1) {
      session.changeStudentParameter(id, "step", step, "mouse");
      const zh = wordsOf(session, "zh-CN"), en = wordsOf(session, "en-US");
      assert.equal(zh.label, "代数块", name);
      assert.equal(en.label, "Algebra tiles", name);
      for (const text of en.texts) assert.doesNotMatch(text, CHINESE, `${name} step ${step}: ${text}`);
      for (const text of [...zh.texts, ...en.texts]) assert.doesNotMatch(text, /[{}]/u, `${name} step ${step}: ${text}`);
    }
  }
  const session = played(TILES, "subtract", CALLS.subtract!);
  session.changeStudentParameter(idOf(session), "step", 2, "mouse");
  assert.ok(wordsOf(session, "zh-CN").texts.includes("3 / 5  拿走第二个式子"));
  assert.ok(wordsOf(session, "en-US").texts.includes("3 / 5  Second taken away"));
  assert.ok(wordsOf(session, "en-US").texts.includes("Take away x − 5"));
  const piles = played(TILES, "piles", CALLS.piles!);
  assert.ok(wordsOf(piles, "en-US").texts.includes("× 40"), "40x² at the last step, as one tile and × 40");
  piles.changeStudentParameter(idOf(piles), "step", 0, "mouse");
  assert.ok(wordsOf(piles, "en-US").texts.includes("× 20") && wordsOf(piles, "en-US").texts.includes("× 13"));
  for (const source of [...Object.values(ALGEBRA_TILES_WORDS), ...Object.values(TILES_WORDS)]) assert.doesNotMatch(uiText("en-US", source, { expression: "x", n: 2 }), CHINESE, source);
});

test("? while hidden: the simplified expression; Show answer brings it back", () => {
  const session = played(TILES, "subtract", CALLS.subtract!);
  assert.ok(wordsOf(session, "en-US").texts.includes("(3x + 2) − (x − 5) = ?"));
  session.changeStudentParameter(idOf(session), "reveal", true, "mouse");
  assert.ok(wordsOf(session, "en-US").texts.includes("(3x + 2) − (x − 5) = 2x + 7"));
});
