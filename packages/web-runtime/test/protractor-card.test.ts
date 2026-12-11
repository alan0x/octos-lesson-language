// The protractor in the web runtime (decision 0041 §11 to §14): drawn as a `counters` card whose size never follows the
// learner (every control at every step of its slider); its sliders write degrees and ? for a hidden answer; its words
// (the controls, the angle's kinds, the line under it) follow the board's language, and the English kinds are the facts'.
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAuthoringLesson, type AuthoringLesson, type ComponentCardState } from "../../core/src/index.js";
import { componentCardFacts } from "../../core/src/components.js";
import type { PlaybackCheckpoint } from "../../player-core/src/index.js";
import { componentControlModels, presentComponentNode } from "../src/component-cards.js";
import { measureSemanticNode } from "../src/layout.js";
import { BrowserLessonSession, type PlaybackStore } from "../src/runtime.js";
import type { StudentOperationLog } from "../src/student-operations.js";
import type { StudentTaskProgressLog } from "../src/student-tasks.js";
import { uiText } from "../src/ui-localization.js";
import { PROTRACTOR_WORDS, angleKind, kindWords, type AngleKind } from "../../plugin-math/src/index.js";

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
  lesson: { mode: "explain", language: "en-US", title: "Angles", goals: ["Measure"] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content, place: { relation: "new_region" } }] },
  ] }],
  close: { summary: "Done.", focus: ["card"] },
} as unknown as AuthoringLesson);
const played = (name: string, args: Record<string, unknown>) => {
  const session = new BrowserLessonSession(normalizeAuthoringLesson(lesson({ component: "math/protractor@1", args }), { lessonId: name, boardId: "b", baseRevision: 0, regionIntent: "new_topic" }), new MemoryStore(), name, { reducedMotion: true });
  for (let index = 0; index < 50 && session.projection.status !== "completed"; index += 1) session.advance();
  return session;
};
const idOf = (session: BrowserLessonSession) => Object.keys(session.projection.board!.nodes).find((key) => session.projection.board!.nodes[key]!.kind === "component")!;
const presented = (session: BrowserLessonSession) => presentComponentNode(session.projection.board!.nodes[idOf(session)]!, { noSolution: "" });
const sizeOf = (session: BrowserLessonSession) => JSON.stringify(measureSemanticNode(presented(session)));

// As the model writes them: degrees as the question writes them.
const CALLS: Record<string, Record<string, unknown>> = {
  inner: { question: "measure", angle: "35°" },
  outer: { question: "measure", angle: "35", first_arm: "left", reveal: false },
  reflex: { question: "measure", angle: "250" },
  full: { question: "measure", angle: "250", full_circle: true, first_arm: "left" },
  draw: { question: "draw", angle: "135", scale: "one" },
  drawReflex: { question: "draw", angle: "300", reveal: false, scale: "none" },
};

test("drawn as a counters card, and its size never follows the learner: every control at every step of its slider", () => {
  for (const [name, args] of Object.entries(CALLS)) {
    const session = played(name, args);
    const id = idOf(session);
    assert.equal(presented(session).kind, "counters", name);
    const size = sizeOf(session);
    const models = componentControlModels(session.projection.board).filter((each) => !each.hidden);
    assert.ok(models.some((model) => model.type === "number"), `${name}: a slider`);
    for (const model of models) {
      const values = model.type === "boolean" ? [true, false, true] : Array.from({ length: Math.floor((model.max! - model.min!) / model.step!) + 1 }, (_, at) => model.min! + at * model.step!);
      if (model.type !== "boolean") assert.ok(model.max! > model.min!, `${name} ${model.path}: no slider with a single value`);
      for (const value of values) {
        session.changeStudentParameter(id, model.path, value, "mouse");
        assert.equal(sizeOf(session), size, `${name} ${model.path} = ${String(value)}: the card keeps its size`);
      }
    }
  }
});

test("the sliders write degrees, a hidden measure's angle reads ?; the controls are Angle and Your angle (角度, 画的角)", () => {
  const measure = componentControlModels(played("m", CALLS.inner!).projection.board).find((model) => model.path === "angle")!;
  assert.equal(measure.valueText, "35°");
  assert.equal(measure.max, 180);
  const hidden = componentControlModels(played("h", CALLS.outer!).projection.board).find((model) => model.path === "angle")!;
  assert.equal(hidden.valueText, "?");
  assert.equal(componentControlModels(played("r", CALLS.reflex!).projection.board).find((model) => model.path === "angle")!.max, 360);
  const draw = componentControlModels(played("d", CALLS.drawReflex!).projection.board).filter((model) => !model.hidden);
  assert.equal(draw.find((model) => model.path === "arm")!.valueText, "0°", "the learner's own angle is never ?");
  assert.equal(draw.find((model) => model.path === "angle"), undefined, "draw's angle is the question's, not a control");
  for (const [source, english] of [["角度", "Angle"], ["画的角", "Your angle"], ["写出答案", "Show answer"], ["量角器", "Protractor"]]) {
    assert.equal(uiText("en-US", source!), english);
    assert.equal(uiText("zh-CN", source!), source);
  }
  // Concise two-row labels: about 6 Chinese and 14 English characters.
  for (const source of ["角度", "画的角"]) assert.ok(source.length <= 6 && uiText("en-US", source).length <= 14, source);
});

test("the card's words follow the board's language, and the English kinds are the facts' own", () => {
  const values = { degrees: "35°", kind: "acute", name: "∠ABC", smaller: "110°" };
  assert.equal(uiText("en-US", PROTRACTOR_WORDS.measured, values), "35° (acute)");
  assert.equal(uiText("zh-CN", PROTRACTOR_WORDS.measured, { ...values, kind: "锐角" }), "35°（锐角）");
  assert.equal(uiText("en-US", PROTRACTOR_WORDS.measuredNamed, values), "∠ABC = 35° (acute)");
  assert.equal(uiText("en-US", PROTRACTOR_WORDS.draw, values), "Draw an angle of 35°");
  assert.equal(uiText("zh-CN", PROTRACTOR_WORDS.draw, values), "画一个 35° 的角");
  assert.equal(uiText("en-US", PROTRACTOR_WORDS.drawNamed, values), "Draw ∠ABC = 35°");
  assert.equal(uiText("en-US", PROTRACTOR_WORDS.reflex, { smaller: "110°", degrees: "250°" }), "360° − 110° = 250°");
  const angles: Array<[number, AngleKind]> = [[0, "zero"], [35, "acute"], [90, "right"], [120, "obtuse"], [180, "straight"], [250, "reflex"], [360, "full"]];
  for (const [degrees, kind] of angles) {
    assert.equal(angleKind(degrees), kind);
    const session = played(`k${degrees}`, { question: "measure", angle: String(degrees) });
    const card = session.projection.board!.nodes[idOf(session)]!.content as unknown as ComponentCardState;
    const fact = componentCardFacts(card).find((each) => each.name === "kind")!;
    assert.equal(uiText("en-US", kindWords(kind)), fact.text, `${kind}: the card's English kind is the fact's`);
    assert.notEqual(uiText("zh-CN", kindWords(kind)), fact.text);
  }
});
