// The fraction product in the web runtime (decision 0042 §4, §12 to §15): drawn as a `counters` card tagged
// "fraction × fraction" whose size never follows the learner (each numerator slider through its whole range, and the
// answer switch); the sliders write their fraction, the answer reads ? while hidden; its words in Chinese and English.
import test from "node:test";
import assert from "node:assert/strict";
import { componentCardFacts, normalizeAuthoringLesson, type AuthoringLesson, type ComponentCardState } from "../../core/src/index.js";
import type { PlaybackCheckpoint } from "../../player-core/src/index.js";
import { tapeCardTag } from "../src/board-view.js";
import { componentControlModels, presentComponentNode } from "../src/component-cards.js";
import { measureSemanticNode } from "../src/layout.js";
import { BrowserLessonSession, type PlaybackStore } from "../src/runtime.js";
import type { StudentOperationLog } from "../src/student-operations.js";
import type { StudentTaskProgressLog } from "../src/student-tasks.js";
import { uiText } from "../src/ui-localization.js";
import { FRACTION_PRODUCT_COMPONENT, FRACTION_PRODUCT_WORDS, countersName, fractionProductTermsText, type CountersPicture, type FractionProductPicture } from "../../plugin-math/src/index.js";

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
  lesson: { mode: "explain", language: "en-US", title: "Fractions", goals: ["Multiply"] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content, place: { relation: "new_region" } }] },
  ] }],
  close: { summary: "Done.", focus: ["card"] },
} as unknown as AuthoringLesson);
const played = (name: string, args: Record<string, unknown>) => {
  const session = new BrowserLessonSession(normalizeAuthoringLesson(lesson({ component: "math/fraction_product@1", args }), { lessonId: name, boardId: "b", baseRevision: 0, regionIntent: "new_topic" }), new MemoryStore(), name, { reducedMotion: true });
  for (let index = 0; index < 50 && session.projection.status !== "completed"; index += 1) session.advance();
  return session;
};
const idOf = (session: BrowserLessonSession) => Object.keys(session.projection.board!.nodes).find((key) => session.projection.board!.nodes[key]!.kind === "component")!;
const presented = (session: BrowserLessonSession) => presentComponentNode(session.projection.board!.nodes[idOf(session)]!, { noSolution: "" });
const sizeOf = (session: BrowserLessonSession) => JSON.stringify(measureSemanticNode(presented(session)));
const pictureOf = (session: BrowserLessonSession) => presented(session).content as unknown as FractionProductPicture;
const cardOf = (session: BrowserLessonSession) => session.projection.board!.nodes[idOf(session)]!.content as unknown as ComponentCardState;

const CALLS: Record<string, Record<string, unknown>> = {
  product: { question: "product", first_numerator: 2, first_denominator: 3, second_numerator: 3, second_denominator: 4 },
  mixed: { question: "product", first_whole: 1, first_numerator: 1, first_denominator: 2, second_whole: 2, second_numerator: 1, second_denominator: 3 },
  whole: { question: "product", first_numerator: 3, first_denominator: 1, second_numerator: 2, second_denominator: 5, reveal: false },
  improper: { question: "product", first_numerator: 7, first_denominator: 3, second_numerator: 5, second_denominator: 12 },
  bar: { question: "product", first_numerator: 2, first_denominator: 3, second_numerator: 3, second_denominator: 4, view: "bar" },
  share: { question: "share", first_numerator: 1, first_denominator: 3, parts: 4 },
  shareBar: { question: "share", first_numerator: 2, first_denominator: 3, parts: 2, view: "bar", reveal: false },
};

test("a counters card tagged FRACTION × FRACTION, its size never following the learner: each slider through its whole range", () => {
  for (const [name, args] of Object.entries(CALLS)) {
    const session = played(name, args);
    const id = idOf(session);
    const node = presented(session);
    assert.equal(node.kind, "counters", name);
    assert.equal(tapeCardTag(node.content), "fraction × fraction", name);
    assert.equal(tapeCardTag(node.content)!.toUpperCase(), "FRACTION × FRACTION", `${name}: the × survives the corner tag's capitals`);
    const size = sizeOf(session);
    const models = componentControlModels(session.projection.board).filter((each) => !each.hidden);
    assert.deepEqual(models.map((model) => model.path), args.question === "share" ? ["first_numerator", "reveal"] : ["first_numerator", "second_numerator", "reveal"], name);
    for (const model of models) {
      const values = model.type === "boolean" ? [true, false, true] : Array.from({ length: Math.round((model.max! - model.min!) / (model.step ?? 1)) + 1 }, (_, at) => model.min! + at * (model.step ?? 1));
      if (model.type !== "boolean") assert.ok(model.max! > model.min!, `${name} ${model.path}: no slider with a single value`);
      for (const value of values) {
        session.changeStudentParameter(id, model.path, value, "mouse");
        assert.equal(sizeOf(session), size, `${name} ${model.path} = ${String(value)}: the card keeps its size`);
      }
    }
  }
});

test("the sliders write their fraction (never ?); the answer is ? while hidden; the facts are what the card writes", () => {
  const hidden = played("w", CALLS.whole!);
  const models = componentControlModels(hidden.projection.board);
  assert.equal(models.find((model) => model.path === "first_numerator")!.valueText, "3");
  assert.equal(models.find((model) => model.path === "second_numerator")!.valueText, "2/5");
  assert.equal(fractionProductTermsText(pictureOf(hidden).line), "3 × 2/5 = ?");
  assert.equal(pictureOf(hidden).cells.hidden, true);
  const shown = played("p", CALLS.product!);
  const first = componentControlModels(shown.projection.board).find((model) => model.path === "first_numerator")!;
  assert.equal(first.valueText, "2/3");
  assert.equal(first.max, 3);
  const facts = Object.fromEntries(componentCardFacts(cardOf(shown)).map((fact) => [fact.name, fact]));
  assert.equal(fractionProductTermsText(pictureOf(shown).line), facts.sentence!.text);
  assert.equal(facts.sentence!.text, "2/3 × 3/4 = 6/12 = 1/2");
  const mixed = componentControlModels(played("m", CALLS.mixed!).projection.board).find((model) => model.path === "second_numerator")!;
  assert.equal(mixed.valueText, "2 1/3");
  assert.equal(mixed.max, 3, "2 1/3 on 3 squares: the rows past the whole part run to 3 thirds");
  const shareBar = played("sb", CALLS.shareBar!);
  assert.equal(fractionProductTermsText(pictureOf(shareBar).line), "2/3 ÷ 2 = ?");
  assert.equal(pictureOf(shareBar).piece!.hidden, true);
});

test("its words in Chinese and English: the controls, the name and the words under the line", () => {
  const label = (session: BrowserLessonSession, path: string) => {
    const model = componentControlModels(session.projection.board).find((each) => each.path === path)!;
    return model.label && "source" in model.label ? model.label.source : undefined;
  };
  const squares = played("p", CALLS.product!), bar = played("b", CALLS.bar!);
  assert.equal(label(squares, "first_numerator"), "涂色列数");
  assert.equal(label(squares, "second_numerator"), "涂色行数");
  assert.equal(label(bar, "first_numerator"), "涂色列数");
  assert.equal(label(bar, "second_numerator"), "加深份数", "a bar has no rows: the darkened parts");
  assert.equal(label(squares, "reveal"), "写出答案");
  const pairs: Array<[string, string]> = [["涂色列数", "Columns shaded"], ["涂色行数", "Rows shaded"], ["加深份数", "Parts darkened"], ["写出答案", "Show answer"], ["分数乘分数", "Fraction × fraction"]];
  for (const [source, english] of pairs) {
    assert.equal(uiText("en-US", source), english);
    assert.equal(uiText("zh-CN", source), source);
  }
  // Concise two-row labels: about 6 Chinese and 14 English characters, no measure words.
  for (const source of ["涂色列数", "涂色行数", "加深份数"]) {
    assert.ok(source.length <= 6 && uiText("en-US", source).length <= 14, source);
    assert.doesNotMatch(source, /[个枚张颗]/u, source);
  }
  assert.equal(countersName(pictureOf(squares) as unknown as CountersPicture), FRACTION_PRODUCT_WORDS.name);
  assert.equal(uiText("en-US", FRACTION_PRODUCT_WORDS.cells, { count: 6, cell: "1/12" }), "Overlap: 6 cells of 1/12");
  assert.equal(uiText("zh-CN", FRACTION_PRODUCT_WORDS.cells, { count: 6, cell: "1/12" }), "重叠 6 格，每格 1/12");
  assert.equal(uiText("en-US", FRACTION_PRODUCT_WORDS.piece, { piece: "1/12" }), "One part is 1/12 of the whole");
  assert.equal(uiText("zh-CN", FRACTION_PRODUCT_WORDS.piece, { piece: "?" }), "一份是整体的 ?");
  for (const source of Object.values(FRACTION_PRODUCT_WORDS) as string[]) assert.doesNotMatch(uiText("en-US", source, { count: 1, cell: "1/2", piece: "1/2" }), /[一-鿿]/u, source);
  for (const source of Object.values(FRACTION_PRODUCT_COMPONENT.labels!)) assert.doesNotMatch(uiText("en-US", source), /[一-鿿]/u, source);
});
