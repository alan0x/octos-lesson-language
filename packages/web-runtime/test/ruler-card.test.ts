// The ruler in the web runtime (decision 0041): drawn as a `counters` card; its size never follows the learner (every
// value of every control, as the runtime offers them); its Position slider writes the mark in the board's language
// (3 厘米, 3 cm); its own words follow the board's language.
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAuthoringLesson, type AuthoringLesson } from "../../core/src/index.js";
import type { PlaybackCheckpoint } from "../../player-core/src/index.js";
import { componentControlModels, presentComponentNode, withUnitWords } from "../src/component-cards.js";
import { measureSemanticNode } from "../src/layout.js";
import { BrowserLessonSession, type PlaybackStore } from "../src/runtime.js";
import type { StudentOperationLog } from "../src/student-operations.js";
import type { StudentTaskProgressLog } from "../src/student-tasks.js";
import { uiText } from "../src/ui-localization.js";
import { MEASURE_UNIT_SOURCES, RULER_WORDS, rulerMeasure } from "../../plugin-math/src/index.js";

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
  lesson: { mode: "explain", language: "en-US", title: "Measuring", goals: ["Measure"] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content, place: { relation: "new_region" } }] },
  ] }],
  close: { summary: "Done.", focus: ["card"] },
} as unknown as AuthoringLesson);
const played = (name: string, args: Record<string, unknown>) => {
  const session = new BrowserLessonSession(normalizeAuthoringLesson(lesson({ component: "math/ruler@1", args }), { lessonId: name, boardId: "b", baseRevision: 0, regionIntent: "new_topic" }), new MemoryStore(), name, { reducedMotion: true });
  for (let index = 0; index < 50 && session.projection.status !== "completed"; index += 1) session.advance();
  return session;
};
const idOf = (session: BrowserLessonSession) => Object.keys(session.projection.board!.nodes).find((key) => session.projection.board!.nodes[key]!.kind === "component")!;
const presented = (session: BrowserLessonSession) => presentComponentNode(session.projection.board!.nodes[idOf(session)]!, { noSolution: "" });
const sizeOf = (session: BrowserLessonSession) => JSON.stringify(measureSemanticNode(presented(session)));

// As the model writes them: measures as the question writes them.
const CALLS: Record<string, Record<string, unknown>> = {
  broken: { question: "length", ruler: "cm", start: "3", end: "10.5 cm", broken: true, label: "pencil" },
  millimetres: { question: "length", ruler: "cm_mm", start: "0", end: "7.4" },
  sixteenths: { question: "length", ruler: "in_16", start: "1", end: "4 3/16", second_scale: true },
  difference: { question: "difference", ruler: "cm", start: "0", end: "9", second_start: "2", second_end: "6", label: "rope", second_label: "string" },
  joined: { question: "joined", ruler: "in_4", start: "0", end: "4 1/4", second_start: "1", second_end: "3 1/2", reveal: false },
  long: { question: "length", ruler: "cm", start: "0", end: "250" },
};

test("the ruler is a counters card, and its size never follows the learner: every control at every step of its slider", () => {
  for (const [name, args] of Object.entries(CALLS)) {
    const session = played(name, args);
    const id = idOf(session);
    assert.equal(presented(session).kind, "counters", name);
    const size = sizeOf(session);
    const models = componentControlModels(session.projection.board).filter((each) => !each.hidden);
    assert.deepEqual(models.map((model) => model.path), [...(args.question === "length" ? ["shift"] : ["shift", "second_shift"]), "reveal"], name);
    for (const model of models) {
      if (model.type !== "boolean") assert.ok(model.max! > model.min!, `${name} ${model.path}: more than one value`);
      const values = model.type === "boolean" ? [true, false, true] : Array.from({ length: Math.round((model.max! - model.min!) / model.step!) + 1 }, (_, at) => Math.round((model.min! + at * model.step!) * 1e6) / 1e6);
      for (const value of values) {
        session.changeStudentParameter(id, model.path, value, "mouse");
        assert.equal(sizeOf(session), size, `${name} ${model.path} = ${String(value)}: the card keeps its size`);
      }
    }
  }
});

test("the Position slider writes the mark the object's left end lies on, its unit in the board's language", () => {
  const session = played("broken", CALLS.broken!);
  const shift = componentControlModels(session.projection.board).find((model) => model.path === "shift")!;
  assert.equal(shift.valueText, "3 cm");
  assert.equal(shift.label && "source" in shift.label ? shift.label.source : undefined, "位置");
  const zh = (source: string) => uiText("zh-CN", source), en = (source: string) => uiText("en-US", source);
  assert.equal(withUnitWords("3 cm", zh), "3厘米");
  assert.equal(withUnitWords("3 cm", en), "3 cm");
  assert.equal(withUnitWords("2 3/8 in", zh), "2 3/8英寸");
  assert.equal(withUnitWords("3:45", zh), "3:45", "a time is left as it is");
  assert.equal(withUnitWords("12", zh), "12");
  // Every unit a measuring card writes has its English back as the mark itself.
  for (const [mark, source] of Object.entries(MEASURE_UNIT_SOURCES)) assert.equal(uiText("en-US", source), mark, mark);
  assert.equal(uiText("en-US", "位置"), "Position");
  assert.equal(uiText("en-US", "位置 2"), "Position 2");
});

test("the ruler's own words in both languages", () => {
  const say = (locale: string) => (source: string, values?: Record<string, string | number>) => uiText(locale, source, values);
  assert.equal(rulerMeasure(say("zh-CN"), 7.5, "cm"), "7.5厘米");
  assert.equal(rulerMeasure(say("en-US"), 2.375, "in"), "2 3/8 in");
  assert.equal(uiText("en-US", RULER_WORDS.length, { length: "7.5 cm" }), "Length 7.5 cm");
  assert.equal(uiText("zh-CN", RULER_WORDS.length, { length: "7.5厘米" }), "长度 7.5厘米");
  assert.equal(uiText("en-US", RULER_WORDS.difference, { difference: "5 cm" }), "Longer by 5 cm");
  assert.equal(uiText("en-US", RULER_WORDS.joined, { joined: "?" }), "Together ?");
  for (const source of Object.values(RULER_WORDS) as string[]) assert.doesNotMatch(uiText("en-US", source, { length: "1", difference: "1", joined: "1", n: "1", unit: "cm" }), /[一-鿿]/u, source);
});

test("a control's model is unchanged by limits' `disabled` (decision 0042): the ruler, which never returns it, byte for byte", () => {
  // Written before `disabled` joined ParameterLimits (only the balance returns it): every other card's controls stay.
  const session = played("difference", CALLS.difference!);
  const expected = '[{"key":"difference:node:card|shift","nodeId":"difference:node:card","path":"shift","component":"math/ruler@1","type":"number","label":{"source":"位置"},"value":0,"min":0,"max":1,"step":1,"section":"main","disabled":false,"hidden":false,"valueText":"0 cm"},{"key":"difference:node:card|second_shift","nodeId":"difference:node:card","path":"second_shift","component":"math/ruler@1","type":"number","label":{"source":"位置 2"},"value":0,"min":-2,"max":4,"step":1,"section":"main","disabled":false,"hidden":false,"valueText":"2 cm"},{"key":"difference:node:card|reveal","nodeId":"difference:node:card","path":"reveal","component":"math/ruler@1","type":"boolean","label":{"source":"写出答案"},"value":true,"section":"main","disabled":false,"hidden":false}]';
  assert.equal(JSON.stringify(componentControlModels(session.projection.board)), expected);
  // A locked card still greys every control, and nothing else changes.
  const locked = componentControlModels(session.projection.board, { locked: () => true });
  assert.equal(JSON.stringify(locked.map((model) => ({ ...model, disabled: false }))), expected);
  assert.ok(locked.every((model) => model.disabled));
});
