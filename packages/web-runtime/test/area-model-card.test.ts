// The area model in the web runtime (decision 0042 §3): drawn as a `counters` card tagged "area model"; its size never
// follows the learner (Split, Cells and Show answer at every value); its words (Split, Cells, 余, the line under the
// rectangle) follow the board's language; what is kept back shows as ?.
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
import { AREA_MODEL_WORDS, AREA_TOTAL_SOURCES, renderCounters } from "../../plugin-math/src/index.js";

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

const AREA = "math/area_model@1";
// As the model writes them: coefficients as the question writes them.
const CALLS: Record<string, Record<string, unknown>> = {
  split: { question: "product", first: [{ coefficient: "5" }, { coefficient: "2" }], second: [{ coefficient: "3" }] },
  "place value": { question: "product", first: [{ coefficient: "47" }], second: [{ coefficient: "23" }], split: "place_value", title: "47 × 23" },
  decimal: { question: "product", first: [{ coefficient: "2.65" }], second: [{ coefficient: "4" }], split: "place_value" },
  binomials: { question: "product", first: [{ coefficient: "2", x: 1 }, { coefficient: "−1" }], second: [{ coefficient: "1", x: 1 }, { coefficient: "4" }] },
  remainder: { question: "side", first: [{ coefficient: "10" }, { coefficient: "3" }], area: [{ coefficient: "1,717" }] },
  "side by place value": { question: "side", first: [{ coefficient: "13" }], area: [{ coefficient: "1717" }], split: "place_value", reveal: false },
  factor: { question: "factor", area: [{ coefficient: "2", x: 2 }, { coefficient: "10", x: 1 }, { coefficient: "12" }] },
  "does not factor": { question: "factor", area: [{ coefficient: "1", x: 2 }, { coefficient: "1", x: 1 }, { coefficient: "1" }] },
  tiles: { question: "product", first: [{ coefficient: "1", x: 1 }, { coefficient: "2" }], second: [{ coefficient: "1", x: 1 }, { coefficient: "3" }], view: "tiles" },
  units: { question: "side", first: [{ coefficient: "3" }], area: [{ coefficient: "14" }], view: "tiles" },
  "side 0": { question: "side", first: [{ coefficient: "0" }], area: [{ coefficient: "12" }] },
};

test("the area model is a counters card tagged area model, and its size never follows the learner: every control at every value", () => {
  let states = 0;
  for (const [name, args] of Object.entries(CALLS)) {
    const session = played(AREA, name, args);
    assert.equal(presented(session).kind, "counters", name);
    assert.equal(tapeCardTag(presented(session).content), "area model", name);
    const paths = componentControlModels(session.projection.board).filter((each) => !each.hidden).map((model) => model.path);
    // Split wherever the first factor is drawn as two positive whole parts, as written or by place value (47 is 40 + 7).
    assert.deepEqual(paths, [...(["split", "place value", "remainder", "side by place value"].includes(name) ? ["first_split"] : []), "cells", "reveal"], name);
    states += sweep(session, name);
  }
  assert.ok(states > 60, `${states} states`);
});

test("Split and Cells write their values; the controls' words in both languages", () => {
  const session = played(AREA, "split", CALLS.split!);
  const models = componentControlModels(session.projection.board);
  const split = models.find((model) => model.path === "first_split")!, cells = models.find((model) => model.path === "cells")!;
  assert.equal(split.valueText, "5 + 2");
  assert.equal(cells.valueText, "2 / 2");
  assert.equal(split.label && "source" in split.label ? split.label.source : undefined, "拆分");
  assert.equal(cells.label && "source" in cells.label ? cells.label.source : undefined, "填格子");
  assert.equal(uiText("en-US", "拆分"), "Split");
  assert.equal(uiText("en-US", "填格子"), "Cells");
  session.changeStudentParameter(idOf(session), "first_split", 3, "mouse");
  assert.equal(componentControlModels(session.projection.board).find((model) => model.path === "first_split")!.valueText, "3 + 4");
});

test("the card's own words follow the board's language: the name, 余 and the line under the rectangle", () => {
  for (const [name, args] of Object.entries(CALLS)) {
    const session = played(AREA, name, args);
    const zh = wordsOf(session, "zh-CN"), en = wordsOf(session, "en-US");
    assert.equal(zh.label, "面积模型", name);
    assert.equal(en.label, "Area model", name);
    for (const text of en.texts) assert.doesNotMatch(text, CHINESE, `${name}: ${text}`);
    for (const text of [...zh.texts, ...en.texts]) assert.doesNotMatch(text, /[{}]/u, `${name}: ${text}`);
  }
  const remainder = played(AREA, "remainder", CALLS.remainder!);
  assert.ok(wordsOf(remainder, "zh-CN").texts.includes("余"));
  assert.ok(wordsOf(remainder, "en-US").texts.includes("r"));
  assert.ok(wordsOf(remainder, "zh-CN").texts.includes("1,717 ÷ 13 = 132 余 1"));
  assert.ok(wordsOf(remainder, "en-US").texts.includes("1,717 ÷ 13 = 132 r 1"));
  assert.ok(wordsOf(played(AREA, "does not factor", CALLS["does not factor"]!), "en-US").texts.some((text) => /^x² \+ x \+ 1: /u.test(text)));
  assert.ok(wordsOf(played(AREA, "side 0", CALLS["side 0"]!), "en-US").texts.some((text) => /^12 ÷ 0: /u.test(text)));
  for (const source of [...Object.values(AREA_TOTAL_SOURCES), ...Object.values(AREA_MODEL_WORDS)]) {
    assert.doesNotMatch(uiText("en-US", source, { lhs: "a", rhs: "b", remainder: "1" }), CHINESE, source);
  }
});

test("? while hidden: the cells and the total of a product; Show answer brings them back", () => {
  const session = played(AREA, "place value", { ...CALLS["place value"]!, reveal: false });
  const hidden = wordsOf(session, "en-US").texts;
  assert.equal(hidden.filter((text) => text === "?").length, 4, "four cells kept back");
  assert.ok(hidden.includes("47 × 23 = ?"));
  assert.ok(hidden.includes("40") && hidden.includes("20"), "the factors' parts are given");
  session.changeStudentParameter(idOf(session), "reveal", true, "mouse");
  const shown = wordsOf(session, "en-US").texts;
  assert.ok(!shown.includes("?") && shown.includes("800") && shown.includes("47 × 23 = 1,081"));
  // A side card's strips and remainder are kept back too.
  const side = wordsOf(played(AREA, "side by place value", CALLS["side by place value"]!), "en-US").texts;
  assert.ok(side.includes("1,717 ÷ 13 = ?") && side.filter((text) => text === "?").length >= 3 + 6 + 1);
});
