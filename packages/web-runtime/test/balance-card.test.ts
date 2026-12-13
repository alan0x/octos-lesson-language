// The balance in the web runtime (decision 0042 §6, §7, §12–§15): drawn as a `counters` card; its
// size never follows the learner (every value of every control as the runtime offers it, and every sequence of the
// buttons under the pans, through the session's taps); its controls are named by the letter, in two short rows; its
// own words follow the board's language.
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAuthoringLesson, type AuthoringLesson, type ComponentCardState } from "../../core/src/index.js";
import type { PlaybackCheckpoint } from "../../player-core/src/index.js";
import { componentControlModels, componentControlWords, presentComponentNode, withDurationWords, withScaleUnitWords, withTimeWords, withUnitWords } from "../src/component-cards.js";
import { measureSemanticNode } from "../src/layout.js";
import { BrowserLessonSession, type PlaybackStore } from "../src/runtime.js";
import type { StudentOperationLog } from "../src/student-operations.js";
import type { StudentTaskProgressLog } from "../src/student-tasks.js";
import { uiText } from "../src/ui-localization.js";
import { BALANCE_LETTERS, BALANCE_WORDS, balanceAnswer, type BalancePicture } from "../../plugin-math/src/index.js";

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
  lesson: { mode: "explain", language: "en-US", title: "Balance", goals: ["Solve"] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content, place: { relation: "new_region" } }] },
  ] }],
  close: { summary: "Done.", focus: ["card"] },
} as unknown as AuthoringLesson);
const played = (name: string, args: Record<string, unknown>) => {
  const session = new BrowserLessonSession(normalizeAuthoringLesson(lesson({ component: "math/balance@1", args: { ...{ left_boxes: 0, left_units: 0, left_groups: 1, right_boxes: 0, right_units: 0, right_groups: 1 }, ...args } }), { lessonId: name, boardId: "b", baseRevision: 0, regionIntent: "new_topic" }), new MemoryStore(), name, { reducedMotion: true });
  for (let index = 0; index < 50 && session.projection.status !== "completed"; index += 1) session.advance();
  return session;
};
const idOf = (session: BrowserLessonSession) => Object.keys(session.projection.board!.nodes).find((key) => session.projection.board!.nodes[key]!.kind === "component")!;
const cardOf = (session: BrowserLessonSession) => session.projection.board!.nodes[idOf(session)]!.content as unknown as ComponentCardState;
const pictureOf = (session: BrowserLessonSession) => cardOf(session).derived as unknown as BalancePicture;
const presented = (session: BrowserLessonSession) => presentComponentNode(session.projection.board!.nodes[idOf(session)]!, { noSolution: "" });
const sizeOf = (session: BrowserLessonSession) => JSON.stringify(measureSemanticNode(presented(session)));
/** The controls as the host lays them out: every one's path, kind, range, label and whether it is shown; not its value, whether it can be used now, or the session's node id. */
const controlsOf = (session: BrowserLessonSession) => JSON.stringify(componentControlModels(session.projection.board).map(({ key: _key, nodeId: _node, value: _value, valueText: _text, disabled: _disabled, ...shape }) => shape));

// As the model writes them.
const CALLS: Record<string, Record<string, unknown>> = {
  equal: { question: "compare", left_blocks: [{ value: "3" }, { value: "4" }], right_blocks: [{ value: "5" }, { value: "2" }] },
  heavier: { question: "compare", left_blocks: [{ label: "apple" }], right_blocks: [{ value: "50 g" }], unit: "g", heavier: "left", reveal: false },
  missing: { question: "missing", left_blocks: [{ value: "3" }, { value: "4" }], right_boxes: 1, right_units: 2 },
  steps: { question: "solve", left_boxes: 2, left_units: 3, right_units: 11 },
  groups: { question: "solve", left_groups: 3, left_boxes: 1, left_units: 2, right_units: 21, reveal: false },
  none: { question: "solve", left_boxes: 2, left_units: 3, right_boxes: 2, right_units: 5 },
  fraction: { question: "solve", left_boxes: 2, left_units: 3, right_units: 8, letter: "y", box_label: "a pineapple" },
  both: { question: "solve", left_boxes: 1, left_units: 7, right_boxes: 3, right_units: 1 },
  minus: { question: "solve", left_boxes: 2, left_units: 1, left_blocks: [{ value: "-1.5" }], right_units: 6 },
};

/** Every value of every visible control, as the runtime offers it: the card's size and the controls stay. */
function sweepControls(session: BrowserLessonSession, name: string, size: string, controls: string): void {
  const id = idOf(session);
  for (const model of componentControlModels(session.projection.board).filter((each) => !each.hidden)) {
    if (model.type !== "boolean") assert.ok(model.max! > model.min!, `${name} ${model.path}: more than one value`);
    const values = model.type === "boolean" ? [!model.value, model.value] : Array.from({ length: Math.round((model.max! - model.min!) / model.step!) + 1 }, (_, at) => model.min! + at * model.step!);
    const start = model.value;
    for (const value of values) {
      session.changeStudentParameter(id, model.path, value, "mouse");
      assert.equal(sizeOf(session), size, `${name} ${model.path} = ${String(value)}: the card keeps its size`);
      assert.equal(controlsOf(session), controls, `${name} ${model.path} = ${String(value)}: the same controls, the same ranges`);
    }
    session.changeStudentParameter(id, model.path, start, "mouse");
  }
}

const LEGAL = ["units", "boxes", "divide"] as const;
const legalKinds = (session: BrowserLessonSession) => {
  const taps = pictureOf(session).taps;
  return taps ? LEGAL.filter((kind) => (kind === "divide" ? taps.divide : taps[kind])) : [];
};

test("the balance is a counters card, and its size never follows the learner: every control, every sequence of buttons", () => {
  let sequences = 0;
  for (const [name, args] of Object.entries(CALLS)) {
    const first = played(name, args);
    assert.equal(presented(first).kind, "counters", name);
    const size = sizeOf(first), controls = controlsOf(first);
    sweepControls(first, name, size, controls);
    // Every sequence of the buttons, breadth first, each replayed on a fresh session through the session's taps; at
    // each state reached, every control's every value.
    const seen = new Set<string>([JSON.stringify(cardOf(first).args)]);
    const queue: string[][] = [[]];
    while (queue.length) {
      const sequence = queue.shift()!;
      const session = played(`${name} ${sequence.join(" ")}`, args);
      for (const kind of sequence) assert.ok("operation" in session.tapStudentCard(idOf(session), { kind, place: 0 }, "touch"), `${name}: ${sequence.join(", ")}`);
      assert.equal(sizeOf(session), size, `${name} after ${sequence.join(", ")}: the card keeps its size`);
      assert.equal(controlsOf(session), controls, `${name} after ${sequence.join(", ")}: the same controls, the same ranges`);
      const legal = legalKinds(session);
      for (const kind of LEGAL) if (!legal.includes(kind)) assert.ok(!("operation" in session.tapStudentCard(idOf(session), { kind, place: 0 })), `${name}: ${kind} is not legal after ${sequence.join(", ")}`);
      for (const kind of legal) {
        const next = played(`${name} probe`, args);
        for (const step of [...sequence, kind]) next.tapStudentCard(idOf(next), { kind: step, place: 0 });
        const key = JSON.stringify(cardOf(next).args);
        if (!seen.has(key)) { seen.add(key); queue.push([...sequence, kind]); }
      }
      if (sequence.length) sweepControls(session, `${name} after ${sequence.join(", ")}`, size, controls);
      sequences += 1;
    }
  }
  assert.ok(sequences >= 20, `${sequences} sequences`);
});

test("2x + 3 = 11 by the buttons: −1 three times, ÷2, x = 4; the controls are the same parameters, greyed until usable", () => {
  const session = played("steps", CALLS.steps!);
  const id = idOf(session);
  const visible = () => componentControlModels(session.projection.board).filter((each) => !each.hidden).map((each) => each.path);
  const greyed = () => componentControlModels(session.projection.board).filter((each) => each.disabled).map((each) => each.path);
  assert.deepEqual(visible(), ["value", "taken_units", "divided", "step", "reveal"]);
  assert.deepEqual(greyed(), ["divided"], "÷2 is there from the start, greyed until the 3 is taken off");
  for (let k = 0; k < 3; k += 1) session.tapStudentCard(id, { kind: "units", place: 0 });
  assert.equal(cardOf(session).args.taken_units, 3);
  assert.deepEqual(visible(), ["value", "taken_units", "divided", "step", "reveal"]);
  assert.deepEqual(greyed(), []);
  assert.equal(pictureOf(session).taps?.divide, 2);
  session.tapStudentCard(id, { kind: "divide", place: 0 });
  assert.equal(cardOf(session).args.divided, true);
  const say = (locale: string) => (source: string, values?: Record<string, string | number>) => uiText(locale, source, values);
  assert.equal(balanceAnswer(say("en-US"), pictureOf(session)), "x = 4");
  // The learner's slider back: the division no longer holds and is undone.
  session.changeStudentParameter(id, "taken_units", 1, "mouse");
  assert.equal(cardOf(session).args.divided, false);
  assert.deepEqual(greyed(), ["divided"]);
  const value = componentControlModels(session.projection.board).find((model) => model.path === "value")!;
  // Not weighed yet (decision 0042 §20): the readout is ?, the slider at 0; weighed, the weight, logged from no value.
  assert.equal(value.valueText, "x = ?");
  const weighed = session.changeStudentParameter(id, "value", 4, "mouse");
  assert.deepEqual([weighed?.before.value, weighed?.after.value], [null, 4]);
  assert.equal(componentControlModels(session.projection.board).find((model) => model.path === "value")!.valueText, "x = 4");
  assert.equal(pictureOf(session).tilt, 0, "the slider levels the balance at the answer");
  const units = componentControlModels(session.projection.board).find((model) => model.path === "taken_units")!;
  assert.equal(units.valueText, "−1");
});

test("the controls are named by the letter in both languages: short, no measure words, the value written as the letter's", () => {
  const sourceOf = (session: BrowserLessonSession, path: string) => {
    const label = componentControlModels(session.projection.board).find((model) => model.path === path)!.label;
    return label && "source" in label ? label.source : undefined;
  };
  // missing with no letter written: □.
  assert.equal(sourceOf(played("missing", CALLS.missing!), "value"), "□ 的值");
  assert.equal(sourceOf(played("steps", CALLS.steps!), "value"), "x 的值");
  for (const letter of BALANCE_LETTERS) {
    const session = played(`letter ${letter}`, { ...CALLS.steps!, letter });
    assert.equal(sourceOf(session, "value"), `${letter} 的值`, letter);
    assert.equal(sourceOf(session, "taken_boxes"), `两边减去 ${letter}`, letter);
    assert.equal(componentControlWords(`${letter} 的值`, undefined, "en-US"), `Value of ${letter}`);
    assert.equal(componentControlWords(`两边减去 ${letter}`, undefined, "en-US"), `${letter} off both pans`);
    // A letter is never read as a unit or a time by the controls' writers.
    for (const text of [`${letter} = 3`, `${letter} = 5/2`, `−2${letter}`, "−3"]) {
      for (const locale of ["zh-CN", "en-US"]) {
        const word = (source: string, values?: Record<string, string | number>) => uiText(locale, source, values);
        const shown = withUnitWords(withScaleUnitWords(withDurationWords(withTimeWords(text, { nextDay: "", dayBefore: "", am: "", pm: "", noonTime: "", midnightTime: "", earlyTime: "" }), { hoursMinutes: "", hours: "", minutes: "" }), word), word);
        assert.equal(shown, text, `${text} in ${locale}`);
      }
    }
  }
  const zh: Record<string, string> = { "x 的值": "Value of x", "两边减去": "Off both pans", "两边减去 x": "x off both pans", "两边同除": "Divide both", "写出答案": "Show answer" };
  for (const [source, english] of Object.entries(zh)) {
    assert.equal(componentControlWords(source, undefined, "en-US"), english);
    assert.ok([...source].length <= 7, `${source}: about six Chinese characters`);
    assert.ok(english.length <= 15, `${english}: about fourteen English characters`);
    assert.doesNotMatch(source, /[个枚张颗]/u, `${source}: no measure word`);
  }
});

test("the balance's own words in both languages", () => {
  const say = (locale: string) => (source: string, values?: Record<string, string | number>) => uiText(locale, source, values);
  assert.equal(uiText("en-US", BALANCE_WORDS.balance), "Balance");
  assert.equal(uiText("en-US", BALANCE_WORDS.level), "Level");
  assert.equal(uiText("en-US", BALANCE_WORDS.left), "Left is heavier");
  assert.equal(uiText("en-US", BALANCE_WORDS.right), "Right is heavier");
  assert.equal(uiText("en-US", BALANCE_WORDS.none), "No solution");
  assert.equal(uiText("en-US", BALANCE_WORDS.all), "Every value works");
  assert.equal(uiText("en-US", BALANCE_WORDS.below, { solution: "x = −4" }), "x = −4 (below 0: never level)");
  assert.equal(uiText("zh-CN", BALANCE_WORDS.below, { solution: "x = −4" }), "x = −4（小于 0，天平不会平）");
  assert.equal(uiText("en-US", BALANCE_WORDS.units), "−1 both");
  assert.equal(uiText("en-US", BALANCE_WORDS.boxes, { letter: "x" }), "−x both");
  assert.equal(uiText("en-US", BALANCE_WORDS.divide, { n: 3 }), "÷3 both");
  assert.equal(uiText("zh-CN", BALANCE_WORDS.divide, { n: 3 }), "两边÷3");
  assert.equal(uiText("en-US", BALANCE_WORDS.legend, { letter: "y", label: "a pineapple" }), "y: a pineapple");
  for (const source of Object.values(BALANCE_WORDS) as string[]) assert.doesNotMatch(uiText("en-US", source, { solution: "x = 1", letter: "x", label: "a", n: 2 }), /[一-鿿（）：]/u, source);
  // The answer's row in each language, "?" while hidden.
  const hidden = played("groups", CALLS.groups!);
  assert.equal(balanceAnswer(say("en-US"), pictureOf(hidden)), "x = ?");
  const none = played("none", CALLS.none!);
  assert.equal(balanceAnswer(say("en-US"), pictureOf(none)), "No solution");
  assert.equal(balanceAnswer(say("zh-CN"), pictureOf(none)), "没有解");
  const equal = played("equal", CALLS.equal!);
  assert.equal(balanceAnswer(say("zh-CN"), pictureOf(equal)), "一样重");
  assert.equal(balanceAnswer(say("en-US"), pictureOf(played("heavier", CALLS.heavier!))), "?");
});
