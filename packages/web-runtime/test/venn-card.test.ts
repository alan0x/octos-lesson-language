// The venn card in the web runtime (decision 0043 §3, §12 to §15): drawn as a `counters` card tagged VENN, or CARROLL
// when drawn as a table; its size never follows the learner (every value of every control as the runtime offers it);
// its controls are Items, Labels and Show answer, never hidden (Labels greyed off rule); the picture keeps the answer
// back until reveal; its words in Chinese and English.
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
import { VENN_COMPONENT, VENN_WORDS, countersName, renderCounters, type CountersPicture, type VennPicture } from "../../plugin-math/src/index.js";
import { vennAnswerLine, vennRegionWords } from "../../plugin-math/src/venn-view.js";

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
  lesson: { mode: "explain", language: "en-US", title: "Sorting", goals: ["Sort"] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content, place: { relation: "new_region" } }] },
  ] }],
  close: { summary: "Done.", focus: ["card"] },
} as unknown as AuthoringLesson);
const played = (name: string, args: Record<string, unknown>) => {
  const session = new BrowserLessonSession(normalizeAuthoringLesson(lesson({ component: "math/venn@1", args }), { lessonId: name, boardId: "b", baseRevision: 0, regionIntent: "new_topic" }), new MemoryStore(), name, { reducedMotion: true });
  for (let index = 0; index < 50 && session.projection.status !== "completed"; index += 1) session.advance();
  return session;
};
const idOf = (session: BrowserLessonSession) => Object.keys(session.projection.board!.nodes).find((key) => session.projection.board!.nodes[key]!.kind === "component")!;
const presented = (session: BrowserLessonSession) => presentComponentNode(session.projection.board!.nodes[idOf(session)]!, { noSolution: "" });
const sizeOf = (session: BrowserLessonSession) => JSON.stringify(measureSemanticNode(presented(session)));
const pictureOf = (session: BrowserLessonSession) => presented(session).content as unknown as VennPicture;
const cardOf = (session: BrowserLessonSession) => session.projection.board!.nodes[idOf(session)]!.content as unknown as ComponentCardState;
const controlsOf = (session: BrowserLessonSession) => JSON.stringify(componentControlModels(session.projection.board).map(({ key: _key, nodeId: _node, value: _value, valueText: _text, disabled: _disabled, ...shape }) => shape));

const numbers = (list: readonly number[], more: (n: number) => Record<string, unknown> = () => ({})) => list.map((n) => ({ label: String(n), number: n, ...more(n) }));
const CALLS: Record<string, Record<string, unknown>> = {
  sort: { question: "sort", sets: [{ label: "Even", rule: "even" }, { label: "Multiples of 3", rule: "multiple_of", number: 3 }], items: numbers([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) },
  sortHidden: { question: "sort", sets: [{ label: "Even", rule: "even" }], items: numbers([1, 2, 3]), reveal: false },
  place: { question: "place", sets: [{ label: "Even", rule: "even" }, { label: "Multiples of 4", rule: "multiple_of", number: 4 }], items: numbers([2, 4, 7, 12], (n) => ({ asked: n === 12 })), reveal: false },
  rule: { question: "rule", sets: [{ label: "Four sides", rule: "four_sides" }, { label: "Line of symmetry", rule: "symmetry" }, { label: "A right angle", rule: "right_angle" }], items: [{ label: "square", shape: "square" }, { label: "kite", shape: "kite" }, { label: "scalene", shape: "scalene" }, { label: "circle", shape: "circle" }], reveal: false },
  carroll: { question: "place", view: "carroll", sets: [{ label: "Odd", rule: "odd" }, { label: "Prime", rule: "prime" }], items: numbers([1, 2, 3, 4, 7, 9], (n) => ({ asked: n === 9 })), reveal: false },
  carrollThree: { question: "sort", view: "carroll", sets: [{ label: "A", rule: "stated" }, { label: "B", rule: "stated" }, { label: "C", rule: "stated" }], items: [{ label: "x", in_first: true, in_third: true }, { label: "y" }] },
  // VN-CROWDED (0043 §17.8): all 20 in the centre, a count chip there and the items listed under the picture.
  crowded: { question: "sort", sets: [{ label: "even", rule: "even" }, { label: "multiple of 3", rule: "multiple_of", number: 3 }, { label: "multiple of 5", rule: "multiple_of", number: 5 }], items: numbers(Array.from({ length: 20 }, (_, k) => 30 * (k + 1))) },
};

/** Just enough SVG DOM to draw the card and read back its words. */
class FakeNode {
  children: FakeNode[] = [];
  attributes = new Map<string, string>();
  dataset: Record<string, string> = {};
  textContent = "";
  constructor(readonly tagName: string) {}
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  removeAttribute(name: string): void { this.attributes.delete(name); }
  append(...nodes: FakeNode[]): void { this.children.push(...nodes); }
  all(): FakeNode[] { return this.children.flatMap((child) => [child, ...child.all()]); }
  classes(): string[] { return (this.getAttribute("class") ?? "").split(" ").filter(Boolean); }
}
/** The card drawn as the board draws it, its words in the board's language. */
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
const withClass = (svg: FakeNode, name: string) => svg.all().filter((node) => node.classes().includes(name));

test("a counters card tagged VENN, or CARROLL when drawn as a table; three sets on carroll are loops, tagged VENN", () => {
  const tags = Object.fromEntries(Object.entries(CALLS).map(([name, args]) => {
    const node = presented(played(name, args));
    assert.equal(node.kind, "counters", name);
    return [name, tapeCardTag(node.content)!.toUpperCase()];
  }));
  assert.deepEqual(tags, { sort: "VENN", sortHidden: "VENN", place: "VENN", rule: "VENN", carroll: "CARROLL", carrollThree: "VENN", crowded: "VENN" });
});

test("its size never follows the learner: every value of every control as the runtime offers it, each question", () => {
  let states = 0;
  for (const [name, args] of Object.entries(CALLS)) {
    const session = played(name, args);
    const id = idOf(session);
    const size = sizeOf(session), controls = controlsOf(session);
    const models = componentControlModels(session.projection.board);
    assert.deepEqual(models.map((model) => [model.path, model.hidden]), [["placed", false], ["labels", false], ["reveal", false]], `${name}: every control shown`);
    for (const model of models) {
      const values = model.type === "boolean" ? [!model.value, model.value] : Array.from({ length: model.max! - model.min! + 1 }, (_, at) => model.min! + at);
      if (model.type !== "boolean") assert.ok(model.max! > model.min!, `${name} ${model.path}: more than one value`);
      for (const value of values) {
        // A greyed control is still set by a replay: the size stays whatever it is set to.
        session.changeStudentParameter(id, model.path, value, "mouse");
        assert.equal(sizeOf(session), size, `${name} ${model.path} = ${String(value)}: the card keeps its size`);
        assert.equal(controlsOf(session), controls, `${name} ${model.path} = ${String(value)}: the same controls, the same ranges`);
        states += 1;
      }
    }
  }
  assert.ok(states > 40, `${states} states`);
});

test("the controls: Items writes how many are placed; Labels is greyed off rule; Items is greyed on sort while the answer is kept back", () => {
  const greyed = (session: BrowserLessonSession) => componentControlModels(session.projection.board).filter((each) => each.disabled).map((each) => each.path);
  const sort = played("sort", CALLS.sort!);
  assert.deepEqual(greyed(sort), ["labels"]);
  const placed = componentControlModels(sort.projection.board).find((model) => model.path === "placed")!;
  assert.deepEqual([placed.value, placed.min, placed.max, placed.valueText], [12, 0, 12, "12 / 12"]);
  sort.changeStudentParameter(idOf(sort), "placed", 5, "mouse");
  assert.equal(componentControlModels(sort.projection.board).find((model) => model.path === "placed")!.valueText, "5 / 12");
  assert.deepEqual(pictureOf(sort).items.map((item) => item.placed), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => n <= 5));
  assert.deepEqual(greyed(played("sortHidden", CALLS.sortHidden!)), ["placed", "labels"]);
  assert.deepEqual(greyed(played("rule", CALLS.rule!)), []);
  const label = (path: string) => {
    const model = componentControlModels(sort.projection.board).find((each) => each.path === path)!;
    return model.label && "source" in model.label ? model.label.source : undefined;
  };
  assert.deepEqual(["placed", "labels", "reveal"].map(label), ["放入", "标签", "写出答案"]);
  for (const [source, english] of [["放入", "Items"], ["标签", "Labels"], ["写出答案", "Show answer"]] as const) {
    assert.equal(uiText("en-US", source), english);
    assert.ok(source.length <= 6 && english.length <= 14, source);
    assert.doesNotMatch(source, /[个枚张颗]/u, source);
  }
});

test("the picture keeps the answer back until reveal: place's asked item waits with ?, rule's labels read ? until Labels", () => {
  const place = played("place", CALLS.place!);
  let svg = drawn(place);
  assert.deepEqual(withClass(svg, "venn-answer").map((node) => node.textContent), ["12: ?"]);
  assert.deepEqual(withClass(svg, "venn-item-asked").map((node) => node.getAttribute("data-region")), ["waiting"]);
  place.changeStudentParameter(idOf(place), "reveal", true, "mouse");
  svg = drawn(place);
  assert.deepEqual(withClass(svg, "venn-answer").map((node) => node.textContent), ["12: In Even and Multiples of 4"]);
  assert.deepEqual(withClass(svg, "venn-item-asked").map((node) => node.getAttribute("data-region")), ["3"]);
  assert.equal(withClass(drawn(place, "zh-CN"), "venn-answer")[0]!.textContent, "12：在Even和Multiples of 4里");
  const facts = Object.fromEntries(componentCardFacts(cardOf(place)).map((fact) => [fact.name, fact]));
  assert.equal(facts.asked!.text, "12: in Even and Multiples of 4");
  assert.equal(facts.nested!.text, "Multiples of 4 inside Even");

  const rule = played("rule", CALLS.rule!);
  assert.deepEqual(withClass(drawn(rule), "venn-set-label").map((node) => node.textContent), ["?", "?", "?"]);
  rule.changeStudentParameter(idOf(rule), "labels", true, "mouse");
  assert.deepEqual(withClass(drawn(rule), "venn-set-label").map((node) => node.textContent), ["Four sides", "Line of symmetry", "A right angle"]);

  const carroll = played("carroll", CALLS.carroll!);
  svg = drawn(carroll);
  assert.deepEqual(withClass(svg, "venn-head").map((node) => node.textContent), ["Odd", "Not Odd", "Prime", "Not Prime"]);
  assert.deepEqual(withClass(svg, "venn-answer").map((node) => node.textContent), ["9: ?"]);
  carroll.changeStudentParameter(idOf(carroll), "reveal", true, "mouse");
  assert.deepEqual(withClass(drawn(carroll), "venn-answer").map((node) => node.textContent), ["9: Only in Odd"]);
});

test("its words in Chinese and English: the name, the waiting row, the regions, Not", () => {
  const say = (locale: string) => (source: string, values?: Record<string, string | number>) => uiText(locale, source, values);
  assert.equal(countersName(pictureOf(played("sort", CALLS.sort!)) as unknown as CountersPicture), VENN_WORDS.name);
  assert.equal(uiText("en-US", VENN_WORDS.name), "Venn diagram");
  assert.equal(uiText("en-US", VENN_WORDS.carroll), "Carroll diagram");
  assert.equal(drawn(played("carroll", CALLS.carroll!)).getAttribute("aria-label"), "Carroll diagram");
  assert.equal(uiText("en-US", VENN_WORDS.waiting), "Not placed yet");
  assert.equal(uiText("en-US", VENN_WORDS.not, { label: "Even" }), "Not Even");
  assert.equal(vennRegionWords(say("en-US"), ["A", "B", "C"], 3), "Only in A and B");
  assert.equal(vennRegionWords(say("en-US"), ["A", "B", "C"], 7), "In A, B and C");
  assert.equal(vennRegionWords(say("en-US"), ["A", "B"], 0), "In no set");
  assert.equal(vennRegionWords(say("en-US"), ["A"], 0), "Not in A");
  assert.equal(vennRegionWords(say("zh-CN"), ["A"], 1), "在A里");
  const picture = pictureOf(played("place", CALLS.place!));
  assert.equal(vennAnswerLine(say("en-US"), picture, 3), "12: ?");
  assert.equal(withClass(drawn(played("sort", CALLS.sort!)), "venn-tray-caption")[0]!.textContent, "Not placed yet");
  for (const source of Object.values(VENN_WORDS) as string[]) assert.doesNotMatch(uiText("en-US", source, { label: "x", item: "1", region: "y", a: "a", b: "b", c: "c", n: 20 }), /[一-鿿（）：、]/u, source);
  assert.deepEqual([uiText("en-US", VENN_WORDS.count, { n: 20 }), uiText("en-US", VENN_WORDS.countOne), uiText("en-US", VENN_WORDS.listed, { region: "In A" })], ["20 items", "1 item", "In A:"]);
  for (const source of Object.values(VENN_COMPONENT.labels!)) assert.doesNotMatch(uiText("en-US", source), /[一-鿿]/u, source);
});

test("a crowded region in English: its count chip (singular for one) and its row of the list under the picture, following Items; the card keeps its size", () => {
  const session = played("crowded", CALLS.crowded!);
  const id = idOf(session), size = sizeOf(session);
  const read = (locale = "en-US") => {
    const svg = drawn(session, locale);
    return [withClass(svg, "venn-count-text").map((node) => node.textContent), withClass(svg, "venn-list-heading").map((node) => node.textContent), withClass(svg, "venn-list-item").map((node) => node.textContent).join(" ")];
  };
  const all = Array.from({ length: 20 }, (_, k) => String(30 * (k + 1)));
  assert.deepEqual(read(), [["20 items"], ["In even, multiple of 3 and multiple of 5:"], all.join(" ")]);
  assert.deepEqual(read("zh-CN"), [["20 个"], ["在even、multiple of 3和multiple of 5里："], all.join(" ")]);
  session.changeStudentParameter(id, "placed", 1, "mouse");
  assert.deepEqual(read(), [["1 item"], ["In even, multiple of 3 and multiple of 5:"], "30"]);
  assert.equal(sizeOf(session), size);
  session.changeStudentParameter(id, "placed", 0, "mouse");
  assert.deepEqual(read(), [[], [], ""]);
  assert.equal(sizeOf(session), size);
  const facts = Object.fromEntries(componentCardFacts(cardOf(session)).map((fact) => [fact.name, fact]));
  assert.equal(facts.crowded!.text, "in even, multiple of 3 and multiple of 5: 20 items, listed under the picture");
});
