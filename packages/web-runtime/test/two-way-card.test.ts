// The two-way table in the web runtime (decision 0043 §4, §12 to §15): drawn as a `counters` card tagged "two-way
// table" whose size never follows the learner (the whole choice and the answer switch at every value); `whole` greyed,
// never hidden, when no category is given; the answer ? while hidden; its words in Chinese and English.
import test from "node:test";
import assert from "node:assert/strict";
import { componentCardFacts, normalizeAuthoringLesson, type AuthoringLesson, type ComponentCardState } from "../../core/src/index.js";
import type { PlaybackCheckpoint } from "../../player-core/src/index.js";
import { tapeCardTag } from "../src/board-view.js";
import { componentControlModels, componentControlWords, presentComponentNode } from "../src/component-cards.js";
import { measureSemanticNode } from "../src/layout.js";
import { BrowserLessonSession, type PlaybackStore } from "../src/runtime.js";
import type { StudentOperationLog } from "../src/student-operations.js";
import type { StudentTaskProgressLog } from "../src/student-tasks.js";
import { uiText } from "../src/ui-localization.js";
import { TWO_WAY_COMPONENT, TWO_WAY_WORDS, countersName, renderCounters, type CountersPicture, type TwoWayPicture } from "../../plugin-math/src/index.js";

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
  lesson: { mode: "explain", language: "en-US", title: "Two-way tables", goals: ["Read"] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content, place: { relation: "new_region" } }] },
  ] }],
  close: { summary: "Done.", focus: ["card"] },
} as unknown as AuthoringLesson);
const played = (name: string, args: Record<string, unknown>) => {
  const session = new BrowserLessonSession(normalizeAuthoringLesson(lesson({ component: "math/two_way@1", args }), { lessonId: name, boardId: "b", baseRevision: 0, regionIntent: "new_topic" }), new MemoryStore(), name, { reducedMotion: true });
  for (let index = 0; index < 50 && session.projection.status !== "completed"; index += 1) session.advance();
  return session;
};
const idOf = (session: BrowserLessonSession) => Object.keys(session.projection.board!.nodes).find((key) => session.projection.board!.nodes[key]!.kind === "component")!;
const presented = (session: BrowserLessonSession) => presentComponentNode(session.projection.board!.nodes[idOf(session)]!, { noSolution: "" });
const sizeOf = (session: BrowserLessonSession) => JSON.stringify(measureSemanticNode(presented(session)));
const pictureOf = (session: BrowserLessonSession) => presented(session).content as unknown as TwoWayPicture;
const cardOf = (session: BrowserLessonSession) => session.projection.board!.nodes[idOf(session)]!.content as unknown as ComponentCardState;
/** The controls as the host lays them out: path, kind, choices, label and whether shown; not the value or whether usable now. */
const controlsOf = (session: BrowserLessonSession) => JSON.stringify(componentControlModels(session.projection.board).map(({ key: _key, nodeId: _node, value: _value, valueText: _text, disabled: _disabled, ...shape }) => shape));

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
function wordsOf(session: BrowserLessonSession, locale: string): { label: string; texts: string[]; answer: string } {
  const globals = globalThis as unknown as Record<string, unknown>;
  const saved = globals.document;
  globals.document = { createElementNS: (_ns: string, name: string) => new FakeNode(name) };
  try {
    const parent = new FakeNode("div");
    renderCounters(parent as unknown as HTMLElement, presented(session).content as Record<string, unknown>, { localize: (_element, apply) => apply((source, values) => uiText(locale, source, values)) });
    const svg = parent.children[0]!;
    const texts = svg.all().filter((node) => node.tagName === "text");
    return {
      label: svg.getAttribute("aria-label")!,
      texts: texts.map((node) => node.textContent).filter(Boolean),
      answer: texts.find((node) => (node.getAttribute("class") ?? "").includes("two-way-answer"))!.textContent,
    };
  } finally { globals.document = saved; }
}
const CHINESE = /[一-鿿]/u;

// As the model writes them.
const CALLS: Record<string, Record<string, unknown>> = {
  missing: { question: "missing", rows: [{ label: "Boys", first: 8, total: 15 }, { label: "Girls", second: 6 }], columns: [{ label: "Cats" }, { label: "Dogs" }], total: 30, reveal: false },
  short: { question: "missing", rows: [{ label: "Boys", first: 8, total: 15 }, { label: "Girls" }, { label: "Teachers", first: 2, second: 1, third: 0 }], columns: [{ label: "Cats" }, { label: "Dogs" }, { label: "Fish" }] },
  probability: { question: "probability", join: "and", rows: [{ label: "Boys", first: 8, second: 7, event: true }, { label: "Girls", first: 9, second: 6 }], columns: [{ label: "Cats", event: true }, { label: "Dogs" }] },
  given: { question: "given", rows: [{ label: "Boys", first: 8, second: 7, given: true }, { label: "Girls", first: 9, second: 6 }], columns: [{ label: "Cats", event: true }, { label: "Dogs" }], reveal: false },
  venn: { question: "given", rows: [{ label: "Plays football", first: 8, second: 7, given: true }, { label: "No football", first: 9, second: 6 }], columns: [{ label: "Plays tennis", event: true }, { label: "No tennis" }], view: "venn" },
  disagree: { question: "probability", rows: [{ label: "Boys", first: 3, second: 4, total: 8, event: true }, { label: "Girls", first: 9, second: 6 }], columns: [{ label: "Cats" }, { label: "Dogs" }], total: 31 },
};

test("a counters card tagged TWO-WAY TABLE, its size never following the learner: the whole choice and the answer switch at every value", () => {
  let states = 0;
  for (const [name, args] of Object.entries(CALLS)) {
    const session = played(name, args);
    const id = idOf(session);
    const node = presented(session);
    assert.equal(node.kind, "counters", name);
    assert.equal(tapeCardTag(node.content), "two-way table", name);
    assert.equal(tapeCardTag(node.content)!.toUpperCase(), "TWO-WAY TABLE");
    const size = sizeOf(session), controls = controlsOf(session);
    const models = componentControlModels(session.projection.board).filter((each) => !each.hidden);
    assert.deepEqual(models.map((model) => model.path), ["whole", "reveal"], name);
    for (const model of models) {
      const values: Array<string | boolean> = model.type === "choice" ? [...model.choices!, ...model.choices!] : [!model.value, model.value as boolean, !model.value];
      if (model.type === "choice") assert.deepEqual(model.choices, ["table", "given"], name);
      for (const value of values) {
        session.changeStudentParameter(id, model.path, value, "mouse");
        assert.equal(sizeOf(session), size, `${name} ${model.path} = ${String(value)}: the card keeps its size`);
        assert.equal(controlsOf(session), controls, `${name} ${model.path} = ${String(value)}: the same controls`);
        states += 1;
      }
    }
  }
  assert.ok(states >= 40, `${states} states`);
});

test("whole is greyed, never hidden, when no category is given; with a given row it greys the rest of the table", () => {
  const greyed = (session: BrowserLessonSession) => componentControlModels(session.projection.board).filter((each) => each.disabled).map((each) => each.path);
  const visible = (session: BrowserLessonSession) => componentControlModels(session.projection.board).filter((each) => !each.hidden).map((each) => each.path);
  const plain = played("p", CALLS.probability!);
  assert.deepEqual(visible(plain), ["whole", "reveal"]);
  assert.deepEqual(greyed(plain), ["whole"]);
  const given = played("g", CALLS.given!);
  assert.deepEqual(greyed(given), []);
  // Unset on given: the question's own whole (the given row), shown as the control's value.
  assert.equal(pictureOf(given).grey, true);
  assert.equal(componentControlModels(given.projection.board).find((model) => model.path === "whole")!.value, "given");
  given.changeStudentParameter(idOf(given), "whole", "table", "mouse");
  assert.equal(cardOf(given).args.whole, "table");
  assert.equal(pictureOf(given).grey, false);
  assert.equal(componentControlModels(given.projection.board).find((model) => model.path === "whole")!.value, "table");
});

test("the picture with the answer hidden and shown, in both languages; the facts are what the card writes", () => {
  const hidden = played("g", CALLS.given!);
  assert.equal(wordsOf(hidden, "en-US").answer, "P = ?");
  assert.equal(wordsOf(hidden, "zh-CN").answer, "P = ?");
  hidden.changeStudentParameter(idOf(hidden), "reveal", true, "mouse");
  assert.equal(wordsOf(hidden, "en-US").answer, "P = 8/15 ≈ 0.533 ≈ 53.3%");
  const facts = Object.fromEntries(componentCardFacts(cardOf(hidden)).map((fact) => [fact.name, fact]));
  assert.equal(`P = ${facts.probability!.text}`, wordsOf(hidden, "en-US").answer);
  // missing: the worked-out counts are ? until reveal, then written; the words follow the board's language.
  const missing = played("m", CALLS.missing!);
  const before = wordsOf(missing, "en-US");
  assert.equal(before.answer, "Missing counts: ?");
  assert.equal(wordsOf(missing, "zh-CN").answer, "没给的数：?");
  assert.ok(!before.texts.includes("7") && before.texts.includes("8") && before.texts.includes("6"), "the given counts written, the worked-out ones kept back");
  missing.changeStudentParameter(idOf(missing), "reveal", true, "mouse");
  const after = wordsOf(missing, "en-US");
  assert.equal(after.answer, "Missing counts worked out");
  for (const count of ["7", "9", "17", "13"]) assert.ok(after.texts.includes(count), count);
  assert.ok(after.texts.includes("Total") && after.texts.includes("Given") && after.texts.includes("Worked out"));
  assert.equal(wordsOf(played("s", CALLS.short!), "en-US").answer, "Not enough counts: some are ?");
  // The venn: circles named by the first categories with their totals; the table's total in the corner.
  const venn = wordsOf(played("v", CALLS.venn!), "en-US");
  assert.ok(venn.texts.includes("Plays football (15)") && venn.texts.includes("Plays tennis (17)") && venn.texts.includes("Total 30"), venn.texts.join(" | "));
  assert.equal(venn.answer, "P = 8/15 ≈ 0.533 ≈ 53.3%");
  // Disagreeing totals: the worked-out total written (7, 22), the stated (8, 31) only in the facts.
  const disagree = played("d", CALLS.disagree!);
  assert.ok(wordsOf(disagree, "en-US").texts.includes("22") && !wordsOf(disagree, "en-US").texts.includes("31"));
  assert.match(Object.fromEntries(componentCardFacts(cardOf(disagree)).map((fact) => [fact.name, fact])).disagree!.text, /stated as 31/);
  for (const [name, args] of Object.entries(CALLS)) {
    const english = wordsOf(played(name, args), "en-US");
    assert.equal(english.label, "Two-way table", name);
    for (const text of english.texts) assert.doesNotMatch(text, CHINESE, `${name}: ${text}`);
    assert.equal(wordsOf(played(name, args), "zh-CN").label, "双向表", name);
  }
});

test("its words in Chinese and English: the controls, the name and the card's own words", () => {
  const label = (session: BrowserLessonSession, path: string) => {
    const model = componentControlModels(session.projection.board).find((each) => each.path === path)!;
    return model.label && "source" in model.label ? model.label.source : undefined;
  };
  const session = played("g", CALLS.given!);
  assert.equal(label(session, "whole"), "整体");
  assert.equal(label(session, "reveal"), "写出答案");
  for (const [source, english] of [["整体", "Whole"], ["写出答案", "Show answer"]] as const) {
    assert.equal(componentControlWords(source, undefined, "en-US"), english);
    assert.equal(componentControlWords(source, undefined, "zh-CN"), source);
    assert.ok(source.length <= 6 && english.length <= 14, source);
    assert.doesNotMatch(source, /[个枚张颗]/u, source);
  }
  assert.equal(countersName(pictureOf(session) as unknown as CountersPicture), TWO_WAY_WORDS.name);
  const english: Record<string, string> = {
    name: "Two-way table", total: "Total", given: "Given", worked: "Worked out", countsHidden: "Missing counts: ?", countsDone: "Missing counts worked out",
    countsShort: "Not enough counts: some are ?", zero: "The whole is 0: no share", unknown: "Not enough counts for the probability",
  };
  for (const [key, text] of Object.entries(english)) assert.equal(uiText("en-US", TWO_WAY_WORDS[key as keyof typeof TWO_WAY_WORDS]), text, key);
  assert.equal(uiText("en-US", TWO_WAY_WORDS.totalOf, { n: "1,500" }), "Total 1,500");
  for (const source of Object.values(TWO_WAY_WORDS) as string[]) {
    assert.doesNotMatch(uiText("en-US", source, { n: 3 }), /[一-鿿（）：，]/u, source);
    assert.equal(uiText("zh-CN", source), source);
  }
  for (const source of Object.values(TWO_WAY_COMPONENT.labels!)) assert.doesNotMatch(uiText("en-US", source), CHINESE, source);
});
