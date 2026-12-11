// The ruler as a component (decision 0041 §3): its truth table (spec D2) over every question × ruler × broken ×
// second_scale and every row of §8: each draws inside the card; the answer equals the lengths drawn; a slider moves an
// object without changing its length; the card keeps its size under every learner value; values inside are settled with
// a record, never refused; only unreadable or too-far numbers are refused, with words that say how to write them; the
// facts read the lesson's values as the card writes them.
import test from "node:test";
import assert from "node:assert/strict";
import { applyLearnerSet, callComponent, componentCardFacts, learnerCanSet, parameterLimits, planLessonSet, type ComponentCardState, type JsonObject } from "../../core/src/index.js";
import {
  RULER_COMPONENT, RULERS, RULER_MARKS, measureNumber, rulerMeasureText, otherUnit, planCounters, rulerMarks, rulerTicks, rulerX,
  type CountersPicture, type RulerPicture, type RulerPlan,
} from "../src/index.js";

const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const call = (args: JsonObject) => callComponent({ component: "math/ruler@1", args }, "content", failing);
const planOf = (card: ComponentCardState) => planCounters(card.derived as unknown as CountersPicture) as RulerPlan;
const pictureOf = (card: ComponentCardState) => card.derived as unknown as RulerPicture;
const sizeOf = (card: ComponentCardState) => { const plan = planOf(card); return `${plan.width}×${plan.height}`; };
const factsOf = (card: ComponentCardState) => Object.fromEntries(componentCardFacts(card).map((fact) => [fact.name, fact]));
const reasons = (card: ComponentCardState) => (card.settled ?? []).map((record) => record.reason);

/** A question's objects as the model writes them: one, or two for difference and joined, on marks the ruler has. */
function written(question: string, ruler: string): JsonObject {
  const unit = RULER_MARKS[ruler as keyof typeof RULER_MARKS].unit;
  const finest = RULER_MARKS[ruler as keyof typeof RULER_MARKS].finest;
  const at = (whole: number, parts: number) => measureNumber(whole + parts * finest, unit);
  const first = { start: at(3, 0), end: at(7, finest < 1 ? 1 : 0) };
  return question === "length" ? first : { ...first, second_start: at(1, 0), second_end: at(4, finest < 1 ? 2 : 0) };
}

/** Every box of the plan inside the card, and every object on the ruler. */
function drawsInside(card: ComponentCardState, at: string): void {
  const plan = planOf(card), picture = pictureOf(card);
  for (const box of [...plan.lanes, plan.body, plan.joined, plan.answer]) {
    if (!box) continue;
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= plan.width + 0.01 && box.y + box.height <= plan.height + 0.01, `${at}: ${JSON.stringify(box)}`);
  }
  for (const object of picture.objects) {
    assert.ok(object.from >= picture.from - 1e-9 && object.to <= picture.to + 1e-9, `${at}: object ${JSON.stringify(object)} on the ruler ${picture.from}–${picture.to}`);
    assert.ok(rulerX(plan, picture, object.from) >= plan.x0 - 0.01 && rulerX(plan, picture, object.to) <= plan.x1 + 0.01, `${at}: drawn on the ruler`);
  }
  if (picture.joined) assert.ok(picture.from + picture.joined.first + picture.joined.second <= picture.to + 1e-9, `${at}: the joined row fits`);
  assert.ok(rulerMarks(picture.from, picture.to, picture.minor, picture.labels).some((mark) => mark.numbered), `${at}: a numbered mark`);
}

/** Every value of every slider and switch: the size and the lengths never change; each slider has more than one value. */
function sweep(card: ComponentCardState, at: string): number {
  const size = sizeOf(card), answer = pictureOf(card).answer.value, frame = JSON.stringify(card.frame);
  let states = 0;
  const two = pictureOf(card).objects.length === 2;
  for (const path of ["shift", ...(two ? ["second_shift"] : []), "reveal"]) {
    const limits = parameterLimits(RULER_COMPONENT, card, path);
    assert.ok(limits, `${at}: ${path} has a control`);
    const values = limits!.type === "boolean" ? [false, true] : limits!.type === "number" ? Array.from({ length: Math.round((limits!.max - limits!.min) / limits!.step) + 1 }, (_unused, k) => Math.round((limits!.min + k * limits!.step) * 1e6) / 1e6) : [];
    if (limits!.type === "number") assert.ok(limits!.max > limits!.min, `${at}: ${path} has more than one value`);
    let moved = card;
    for (const value of values) {
      assert.ok(learnerCanSet(RULER_COMPONENT, moved, path, value), `${at}: ${path} = ${value}`);
      moved = applyLearnerSet(RULER_COMPONENT, moved, path, value, failing);
      assert.equal(sizeOf(moved), size, `${at}: ${path} = ${value} keeps the size`);
      assert.equal(JSON.stringify(moved.frame), frame, `${at}: the frame stays`);
      assert.equal(pictureOf(moved).answer.value, answer, `${at}: ${path} = ${value} keeps the answer`);
      drawsInside(moved, `${at} ${path}=${value}`);
      states += 1;
    }
  }
  assert.throws(() => parameterLimits(RULER_COMPONENT, card, "start"), /fixed once the component is called/u, `${at}: no control moves a given mark`);
  return states;
}

test("every question × ruler × broken × second_scale draws inside the card, with the answer the lengths give", () => {
  let cases = 0, states = 0;
  for (const question of ["length", "difference", "joined"]) for (const ruler of RULERS) for (const broken of [false, true]) for (const second_scale of [false, true]) {
    const at = `${question} ${ruler}${broken ? " broken" : ""}${second_scale ? " second" : ""}`;
    const card = call({ question, ruler, ...written(question, ruler), broken, second_scale, label: "pencil", ...(question === "length" ? {} : { second_label: "crayon" }) });
    drawsInside(card, at);
    const picture = pictureOf(card);
    const lengths = picture.objects.map((object) => object.to - object.from);
    const expected = question === "length" ? lengths[0]! : question === "difference" ? Math.abs(lengths[0]! - lengths[1]!) : lengths[0]! + lengths[1]!;
    assert.ok(Math.abs(picture.answer.value - expected) < 1e-9, `${at}: answer ${picture.answer.value} = ${expected}`);
    assert.equal(picture.objects.length, question === "length" ? 1 : 2, at);
    assert.equal(Boolean(picture.joined), question === "joined", at);
    assert.equal(Boolean(picture.second), second_scale, at);
    assert.equal(picture.second?.unit, second_scale ? (picture.unit === "cm" ? "in" : "cm") : undefined, at);
    // Broken from the start a whole unit before the object (3): the ruler starts at 2, so no 0 is seen. Two objects here
    // start at 1, within a unit of 0, so their ruler is whole (recorded).
    assert.equal(picture.broken, broken && question === "length", at);
    assert.equal(picture.from, broken ? (question === "length" ? 2 : 0) : 0, at);
    states += sweep(card, at);
    cases += 1;
  }
  assert.equal(cases, 3 * RULERS.length * 4);
  assert.ok(states > 500, `${states} learner states`);
});

test("the broken ruler: an object from 3 on a ruler broken at 2; whole when the object starts within a unit of 0", () => {
  const broken = call({ question: "length", ruler: "cm", start: "3", end: "10.5", broken: true });
  assert.deepEqual([pictureOf(broken).from, pictureOf(broken).broken, pictureOf(broken).to], [2, true, 15]);
  assert.equal(factsOf(broken).length!.text, "7.5 cm");
  assert.equal(factsOf(broken).sentence!.text, "10.5 − 3 = 7.5 cm");
  const whole = call({ question: "length", ruler: "cm", start: "0.5", end: "4", broken: true });
  assert.deepEqual([pictureOf(whole).from, pictureOf(whole).broken], [0, false]);
  assert.deepEqual(reasons(whole), ["the object starts within a unit of 0: the ruler is drawn whole, from 0"]);
  const unbroken = call({ question: "length", ruler: "cm", start: "3", end: "10.5" });
  assert.deepEqual([pictureOf(unbroken).from, pictureOf(unbroken).broken], [0, false]);
  assert.deepEqual(reasons(unbroken), []);
});

test("every row of §8 is settled with a record and drawn, never refused", () => {
  // The end before the start: drawn from 3 to 10, length 7; start and end stay as written.
  const swapped = call({ question: "length", ruler: "cm", start: "10", end: "3" });
  assert.deepEqual(pictureOf(swapped).objects, [{ from: 3, to: 10 }]);
  assert.equal(pictureOf(swapped).answer.value, 7);
  assert.deepEqual([swapped.args.start, swapped.args.end], [10, 3]);
  assert.deepEqual(reasons(swapped), ["the end was written before the start: drawn from 3 cm to 10 cm"]);
  // A start before 0: start and end kept, the object drawn from 0 by its shift.
  const before = call({ question: "length", ruler: "cm", start: "-2", end: "5" });
  assert.deepEqual([before.args.start, before.args.end, before.args.shift], [-2, 5, 2]);
  assert.deepEqual(pictureOf(before).objects, [{ from: 0, to: 7 }]);
  assert.equal(factsOf(before).length!.text, "7 cm");
  assert.deepEqual(reasons(before), ["the object started before 0: it is drawn from 0"]);
  // The second object too.
  const second = call({ question: "difference", ruler: "cm", start: "1", end: "4", second_start: "-1", second_end: "2" });
  assert.equal(second.args.second_shift, 1);
  assert.deepEqual(pictureOf(second).objects[1], { from: 0, to: 3 });
  // Start equal to end: a line, length 0.
  const point = call({ question: "length", ruler: "cm", start: "3", end: "3" });
  assert.equal(pictureOf(point).answer.value, 0);
  assert.deepEqual(reasons(point), ["the start and the end are the same mark: drawn as a line, length 0"]);
  // Longer than a standard ruler: lengthened to a numbered mark past it, with room for the slider; marks thinned.
  const long = call({ question: "length", ruler: "cm_mm", start: "0", end: "250" });
  assert.equal(pictureOf(long).to, 260);
  assert.ok(pictureOf(long).minor > 0.1);
  assert.deepEqual(reasons(long), ["longer than a standard ruler: the ruler is lengthened", "the finest marks would be closer than 3 px: fewer are drawn; the lengths are exact"]);
  assert.ok(parameterLimits(RULER_COMPONENT, long, "shift"));
  // An end between two marks: drawn where it is; the length to the nearest mark is a fact.
  const between = call({ question: "length", ruler: "cm", start: "2", end: "6.7" });
  assert.equal(pictureOf(between).objects[0]!.to, 6.7);
  assert.equal(factsOf(between).nearest!.text, "5 cm");
  assert.equal(factsOf(call({ question: "length", ruler: "cm", start: "2", end: "6" })).nearest, undefined);
  // Another unit's mark: read as the number, recorded; millimetres on a centimetre ruler are its own.
  const foreign = call({ question: "length", ruler: "cm", start: "3 in", end: "6" });
  assert.equal(foreign.args.start, 3);
  assert.deepEqual(reasons(foreign), ["a number was written with another unit's mark: read as cm"]);
  const mm = call({ question: "length", ruler: "cm_mm", start: "0", end: "35 mm" });
  assert.equal(mm.args.end, 3.5);
  assert.deepEqual(reasons(mm), []);
  // A joined pair longer than either: the ruler holds them end to end.
  const joined = call({ question: "joined", ruler: "cm", start: "1", end: "9", second_start: "0", second_end: "8" });
  assert.ok(pictureOf(joined).to >= 16);
});

test("only an unreadable number, one too far from 0, or a label too long is refused, and the words say how to write it", () => {
  for (const start of ["three", "a few", "1 m 20 cm", "3.1415"]) {
    assert.throws(() => call({ question: "length", ruler: "cm", start, end: "6" }), /write the number as the question writes it, such as 3, 10\.5 or 2 3\/8/u, start);
  }
  assert.throws(() => call({ question: "length", ruler: "cm", start: "0", end: "20000" }), /at most 10000/u);
  assert.throws(() => call({ question: "length", ruler: "cm", start: "0", end: "6", label: "x".repeat(25) }), /at most 24 characters/u);
  assert.throws(() => call({ question: "length", ruler: "cm", start: "0", end: "6", second_start: "1", second_end: "2" }), /written only when question is difference or joined/u);
  assert.throws(() => call({ question: "joined", ruler: "cm", start: "0", end: "6" }), /required when question is difference or joined/u);
  assert.throws(() => call({ question: "length", ruler: "cm_16", start: "0", end: "6" }), /'ruler' is one of/u);
});

test("the Position slider moves the object; the lesson's own set may lengthen the ruler, never shorten it", () => {
  const card = call({ question: "length", ruler: "cm", start: "3", end: "10.5", broken: true });
  assert.deepEqual(parameterLimits(RULER_COMPONENT, card, "shift"), { type: "number", min: -1, max: 4, step: 1 });
  const moved = applyLearnerSet(RULER_COMPONENT, card, "shift", 2, failing);
  assert.deepEqual(pictureOf(moved).objects, [{ from: 5, to: 12.5 }]);
  assert.equal(pictureOf(moved).answer.value, 7.5);
  // The facts are the lesson's: the learner's move is not a fact.
  assert.equal(factsOf(moved).start!.text, "3 cm");
  assert.equal(learnerCanSet(RULER_COMPONENT, card, "shift", 5), false, "past the ruler's end");
  // A lesson set past the ruler: lengthened, recorded; the shift's slider still passes through the lesson's place.
  const set = planLessonSet(RULER_COMPONENT, card, "shift", 8, failing).card;
  assert.equal(pictureOf(set).to, 20);
  assert.ok((set.settled ?? []).some((record) => record.reason === "the lesson moved an object past the ruler: the ruler is lengthened"));
  const limits = parameterLimits(RULER_COMPONENT, set, "shift")!;
  assert.ok(limits.type === "number" && limits.min <= 8 && 8 <= limits.max);
  const back = planLessonSet(RULER_COMPONENT, set, "shift", 0, failing).card;
  assert.equal(pictureOf(back).to, 20, "never shortened");
});

test("the slider writes the mark the object's left end lies on: decimals in cm, mixed numbers in inches, never ?", () => {
  const value = (card: ComponentCardState, path: string, v: number) => RULER_COMPONENT.valueText!(card.args, card.frame, { path, parameter: RULER_COMPONENT.signature.find((p) => p.name === path)! }, v);
  const cm = call({ question: "length", ruler: "cm_mm", start: "2.5", end: "6", reveal: false });
  assert.equal(value(cm, "shift", 0), "2.5 cm");
  assert.equal(value(cm, "shift", 1.2), "3.7 cm");
  const inches = call({ question: "difference", ruler: "in_8", start: "1", end: "3 3/8", second_start: "0", second_end: "1 1/2", reveal: false });
  assert.equal(value(inches, "shift", 0.375), "1 3/8 in");
  assert.equal(value(inches, "second_shift", 0.5), "1/2 in");
  assert.equal(value(inches, "reveal", 1), undefined);
});

test("the facts read the lesson's values, as the card writes them, with the other unit on a second scale", () => {
  const card = call({ question: "difference", ruler: "cm", start: "0", end: "9", second_start: "2", second_end: "6", label: "rope", second_scale: true });
  const facts = factsOf(card);
  assert.equal(facts.length!.text, "9 cm");
  assert.match(facts.length!.meaning, /rope/u);
  assert.match(facts.length!.meaning, /3\.54 in/u);
  assert.equal(facts.second_length!.text, "4 cm");
  assert.equal(facts.difference!.text, "5 cm");
  assert.equal(facts.difference!.text, rulerMeasureText(pictureOf(card).answer.value, "cm"));
  const joined = factsOf(call({ question: "joined", ruler: "in_4", start: "0", end: "4 1/4", second_start: "1", second_end: "3 1/2" }));
  assert.equal(joined.joined!.text, "6 3/4 in");
  assert.equal(otherUnit(3, "in"), "7.62 cm");
  // Facts never depend on reveal.
  assert.deepEqual(componentCardFacts(call({ question: "length", ruler: "cm", start: "3", end: "8", reveal: false })), componentCardFacts(call({ question: "length", ruler: "cm", start: "3", end: "8" })));
});

test("marks thin below 3 px; a ruler's numbers are written at a step they fit at", () => {
  assert.deepEqual(rulerTicks("cm_mm", 0, 10), { minor: 0.1, medium: 0.5, labels: 1, thinned: false });
  assert.deepEqual(rulerTicks("in_16", 0, 6), { minor: 1 / 16, medium: 0.5, labels: 1, thinned: false });
  assert.equal(rulerTicks("in_16", 0, 14).minor, 1 / 8);
  assert.equal(rulerTicks("cm_mm", 0, 30).minor, 0.5);
  assert.equal(rulerTicks("cm", 0, 260).labels, 20);
  assert.equal(measureNumber(2.375, "in"), "2 3/8");
  assert.equal(measureNumber(0.5, "in"), "1/2");
  assert.equal(measureNumber(7.5, "cm"), "7.5");
  assert.equal(measureNumber(-2, "cm"), "−2");
});
