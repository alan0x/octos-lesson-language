// The measuring scale in the web runtime (decision 0041 §4, §6, §12–§14): drawn as a `counters` card; its size never
// follows the learner (every slider at every step, reveal on and off); its controls are named in the board's language
// (之前 and 之后 on a change card) and their values carry the unit in the board's words; the corner tag is SCALE.
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAuthoringLesson, type AuthoringLesson } from "../../core/src/index.js";
import type { PlaybackCheckpoint } from "../../player-core/src/index.js";
import { componentControlModels, presentComponentNode, withScaleUnitWords } from "../src/component-cards.js";
import { measureSemanticNode } from "../src/layout.js";
import { BrowserLessonSession, type PlaybackStore } from "../src/runtime.js";
import type { StudentOperationLog } from "../src/student-operations.js";
import type { StudentTaskProgressLog } from "../src/student-tasks.js";
import { uiText } from "../src/ui-localization.js";
import { countersName } from "../../plugin-math/src/counters-view.js";
import type { ScalePicture } from "../../plugin-math/src/scale-reading-component.js";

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

const lesson = (args: Record<string, unknown>): AuthoringLesson => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "en-US", title: "Measuring", goals: ["Read"] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content: { component: "math/scale_reading@1", args }, place: { relation: "new_region" } }] },
  ] }],
  close: { summary: "Done.", focus: ["card"] },
} as unknown as AuthoringLesson);
const played = (name: string, args: Record<string, unknown>) => {
  const session = new BrowserLessonSession(normalizeAuthoringLesson(lesson(args), { lessonId: name, boardId: "b", baseRevision: 0, regionIntent: "new_topic" }), new MemoryStore(), name, { reducedMotion: true });
  for (let index = 0; index < 50 && session.projection.status !== "completed"; index += 1) session.advance();
  return session;
};
const idOf = (session: BrowserLessonSession) => Object.keys(session.projection.board!.nodes).find((key) => session.projection.board!.nodes[key]!.kind === "component")!;
const presented = (session: BrowserLessonSession) => presentComponentNode(session.projection.board!.nodes[idOf(session)]!, { noSolution: "" });
const sizeOf = (session: BrowserLessonSession) => JSON.stringify(measureSemanticNode(presented(session)));

const CALLS: Record<string, Record<string, unknown>> = {
  jug: { question: "reading", scale: "jug_ml", reading: "730 ml", second_scale: true },
  dial: { question: "reading", scale: "dial_kg", reading: "1.5", second_scale: true, reveal: false },
  thermometer: { question: "reading", scale: "thermometer_c", reading: "−5", second_scale: true },
  straight: { question: "reading", scale: "straight_n", reading: "3.5" },
  change: { question: "change", scale: "jug_ml", reading: "300", second: "100" },
};

test("each is drawn as a counters card, and its size never follows the learner: every slider at every step, reveal on and off", () => {
  for (const [name, args] of Object.entries(CALLS)) {
    const session = played(name, args);
    const id = idOf(session);
    const node = presented(session);
    assert.equal(node.kind, "counters", name);
    assert.equal((node.content as unknown as ScalePicture).picture, "scale", name);
    const size = sizeOf(session);
    const models = componentControlModels(session.projection.board).filter((each) => !each.hidden);
    assert.ok(models.length >= 2, name);
    for (const model of models) {
      const values = model.type === "boolean" ? [true, false, true] : Array.from({ length: Math.round((model.max! - model.min!) / model.step!) + 1 }, (_, at) => Number((model.min! + at * model.step!).toPrecision(12)));
      assert.ok(values.length > 1, `${name} ${model.path}: more than one value`);
      for (const value of values) {
        session.changeStudentParameter(id, model.path, value, "mouse");
        assert.equal(sizeOf(session), size, `${name} ${model.path} = ${String(value)}: the card keeps its size`);
      }
    }
  }
});

test("the controls are named in the board's language: 读数 / Reading; on a change card 之前 / Before and 之后 / After", () => {
  const name = (session: BrowserLessonSession, path: string) => {
    const label = componentControlModels(session.projection.board).find((model) => model.path === path)!.label as { source: string };
    return [uiText("zh-CN", label.source), uiText("en-US", label.source)];
  };
  const jug = played("names", CALLS.jug!);
  assert.deepEqual(name(jug, "reading"), ["读数", "Reading"]);
  assert.deepEqual(name(jug, "reveal"), ["写出答案", "Show answer"]);
  const change = played("change-names", CALLS.change!);
  assert.deepEqual(name(change, "reading"), ["之前", "Before"]);
  assert.deepEqual(name(change, "second"), ["之后", "After"]);
  // Two rows: a short name and the value on the first (about 6 Chinese, 14 English characters at most).
  for (const [zh, en] of [name(jug, "reading"), name(change, "reading"), name(change, "second")]) assert.ok(zh!.length <= 6 && en!.length <= 14);
});

test("the sliders' values carry the unit in the board's words; a hidden reading is ?", () => {
  const value = (session: BrowserLessonSession, path: string) => componentControlModels(session.projection.board).find((model) => model.path === path)!.valueText!;
  const zh = (source: string, values: Record<string, string | number>) => uiText("zh-CN", source, values);
  const en = (source: string, values: Record<string, string | number>) => uiText("en-US", source, values);
  const jug = value(played("jug-value", CALLS.jug!), "reading");
  assert.equal(jug, "730 ml");
  assert.deepEqual([withScaleUnitWords(jug, zh), withScaleUnitWords(jug, en)], ["730毫升", "730 ml"]);
  const cold = value(played("cold-value", CALLS.thermometer!), "reading");
  assert.deepEqual([withScaleUnitWords(cold, zh), withScaleUnitWords(cold, en)], ["−5°C", "−5 °C"]);
  assert.equal(value(played("dial-value", CALLS.dial!), "reading"), "?");
  assert.equal(withScaleUnitWords("?", zh), "?");
  assert.deepEqual([withScaleUnitWords("2 cups", zh), withScaleUnitWords("1 cup", en), withScaleUnitWords("3.5 N", zh), withScaleUnitWords("8 fl oz", zh)], ["2杯", "1 cup", "3.5牛", "8液量盎司"]);
  // Other components' values are left as they are.
  assert.equal(withScaleUnitWords("35 min", zh), "35 min");
  assert.equal(withScaleUnitWords("3:45", zh), "3:45");
});

test("the picture is named by its instrument, in both languages", () => {
  const names = Object.entries(CALLS).map(([name, args]) => countersName(presented(played(`name-${name}`, args)).content as unknown as ScalePicture));
  assert.deepEqual(names.map((source) => uiText("zh-CN", source)), ["量杯", "盘秤", "温度计", "直的刻度", "量杯"]);
  assert.deepEqual(names.map((source) => uiText("en-US", source)), ["Measuring jug", "Dial scale", "Thermometer", "Straight scale", "Measuring jug"]);
});
