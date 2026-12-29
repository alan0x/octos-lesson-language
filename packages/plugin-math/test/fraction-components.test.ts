// Fraction models as components (decision 0037): each one's truth table (spec D2) over every drawing of §2 to §4 and
// every row of §7; the card's size under every learner value (§5, the owner's rule of 2026-12-09: a drag never changes
// the wholes or squares drawn); refusals at the call, at a lesson's set and for the learner; the facts as the card
// writes them, from the lesson's values.
import test from "node:test";
import assert from "node:assert/strict";
import {
  adjustableAddresses, applyLearnerSet, callComponent, checkComponentTarget, componentCardFacts, deriveExecutionRequirements, learnerCanSet, normalizeAuthoringLesson,
  parameterLimits, planLessonSet, type AuthoringLesson, type ComponentCardState, type ComponentDefinition, type JsonObject,
} from "../../core/src/index.js";
import {
  FRACTION_PARTS_COMPONENT, FRACTION_STRIPS_COMPONENT, HUNDRED_GRID_COMPONENT, FRACTION_WIDTH, INSTRUMENT_WIDTH, compareStrips, decimalText, fractionOrderText,
  fractionPartsTerms, fractionTermWidth, hundredGridTerms, layoutFractionTerms, mixedForm, formText, planCounters, rectangleGrid, stripTerms,
  stripsComparisonTerms, stripNameOf, wholeColumns, type CountersPicture, type FractionPartsPicture, type FractionPartsPlan, type FractionStripsPicture,
  type FractionStripsPlan, type FractionTerm, type HundredGridPicture, type HundredGridPlan,
} from "../src/index.js";

const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const call = (component: string, args: JsonObject) => callComponent({ component, args }, "content", failing);
const planOf = (card: ComponentCardState) => planCounters(card.derived as unknown as CountersPicture);
const sizeOf = (card: ComponentCardState) => { const plan = planOf(card); return `${plan.width}×${plan.height}`; };
const near = (actual: number, expected: number, at: string, tolerance = 1e-6) => assert.ok(Math.abs(actual - expected) <= tolerance, `${at}: ${actual} ≠ ${expected}`);

type Box = { x: number; y: number; width: number; height: number };
function inside(plan: { width: number; height: number }, boxes: ReadonlyArray<Box | undefined>, at: string): void {
  for (const box of boxes) {
    if (!box) continue;
    assert.ok(box.x >= -0.01 && box.y >= -0.01 && box.x + box.width <= plan.width + 0.01 && box.y + box.height <= plan.height + 0.01, `${at}: ${JSON.stringify(box)} inside ${plan.width}×${plan.height}`);
  }
}
/** A written line fits its row at the size the view writes it (never below 10). */
function fits(terms: readonly FractionTerm[], width: number, at: string): void {
  const natural = layoutFractionTerms(terms, 22).width;
  assert.ok(natural <= width || (22 * width) / natural >= 10, `${at}: ${natural} in ${width}`);
}

/**
 * Every adjustable address has a control; every value the learner can reach (each control's ends and middle, both
 * states of a switch, moved one after another) keeps the frame and the card's size (§5), and passes `check`.
 */
function learnerReach(definition: ComponentDefinition, start: ComponentCardState, check: (moved: ComponentCardState, at: string) => void): number {
  let states = 0;
  const size = sizeOf(start);
  let card = start;
  for (let round = 0; round < 2; round += 1) {
    for (const address of adjustableAddresses(definition, card.args)) {
      const limits = parameterLimits(definition, card, address.path);
      // A hundred grid's `unit` is the lesson's to switch, never the learner's (amendment 1): it has no control.
      // So are `reveal`, and `area` on a card that is no area card (decision 0049).
      if (definition === HUNDRED_GRID_COMPONENT && ["unit", "reveal", "area"].includes(address.path)) { assert.equal(limits, undefined, `${address.path} has no control`); continue; }
      assert.ok(limits, `${address.path} has a control`);
      const values = limits!.type === "integer" ? [limits!.max, limits!.min, Math.round((limits!.min + limits!.max) / 2)] : limits!.type === "boolean" ? [true, false] : [];
      for (const value of values) {
        if (!learnerCanSet(definition, card, address.path, value)) continue;
        const moved = applyLearnerSet(definition, card, address.path, value, failing);
        assert.deepEqual(moved.frame, start.frame, `${address.path} = ${String(value)}: the frame stays`);
        assert.equal(sizeOf(moved), size, `${address.path} = ${String(value)}: the card keeps its size`);
        check(moved, `${address.path} = ${String(value)}`);
        states += 1;
        // Keep the middle value and move on, so later controls are tried from a moved card.
        if (value === values[values.length - 1]) card = moved;
      }
    }
  }
  return states;
}

// --- The shared rules ---

test("fractions are written as the facts write them: 3/4, 1 3/4, 2; a whole number in front is wider, a stacked fraction as wide as its longer number", () => {
  assert.deepEqual([[3, 4], [7, 4], [8, 4], [0, 4], [12, 12], [25, 12]].map(([n, d]) => formText(mixedForm(n!, d!))), ["3/4", "1 3/4", "2", "0/4", "1", "2 1/12"]);
  assert.ok(fractionTermWidth({ numerator: 12, denominator: 5 }, 22) > fractionTermWidth({ numerator: 3, denominator: 5 }, 22));
  assert.ok(fractionTermWidth({ whole: 1, numerator: 3, denominator: 4 }, 22) > fractionTermWidth({ numerator: 3, denominator: 4 }, 22));
  assert.deepEqual([[35, 100], [0, 100], [100, 100], [135, 100], [200, 100], [3, 10], [20, 10], [5, 100]].map(([n, per]) => decimalText(n!, per!)), ["0.35", "0", "1", "1.35", "2", "0.3", "2", "0.05"]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(wholeColumns), [1, 2, 3, 2, 3, 3]);
  assert.deepEqual([12, 6, 7, 1, 8, 9, 24].map((parts) => rectangleGrid(parts)), [
    { rows: 3, columns: 4 }, { rows: 2, columns: 3 }, { rows: 1, columns: 7 }, { rows: 1, columns: 1 }, { rows: 2, columns: 4 }, { rows: 3, columns: 3 }, { rows: 4, columns: 6 },
  ]);
});

// --- fraction_parts ---

const parts = (card: ComponentCardState) => card.derived as unknown as FractionPartsPicture;

/** The area shaded is numerator ÷ denominator wholes, before and after a recut; every piece and line is inside the card. */
function checkParts(card: ComponentCardState, at: string): void {
  const picture = parts(card), plan = planOf(card) as FractionPartsPlan;
  assert.equal(plan.wholes.length, picture.wholes, `${at}: the wholes drawn`);
  assert.equal(picture.shaded.reduce((sum, each) => sum + each, 0), picture.numerator, `${at}: shaded parts`);
  // Whole by whole: every whole before a part-shaded one is full, every one after it empty.
  const firstShort = picture.shaded.findIndex((each) => each < picture.denominator);
  if (firstShort >= 0) assert.ok(picture.shaded.slice(firstShort + 1).every((each) => each === 0), `${at}: shaded whole by whole`);
  for (const whole of plan.wholes) {
    const count = whole.wedges.length || whole.parts.length;
    assert.equal(count, picture.denominator, `${at}: parts per whole`);
    assert.equal(whole.cuts.length, picture.denominator * (picture.split - 1), `${at}: recut lines`);
    inside(plan, [whole.box, ...whole.parts], at);
    for (const [from, to] of whole.cuts) inside(plan, [{ x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), width: Math.abs(to.x - from.x), height: Math.abs(to.y - from.y) }], `${at}: cut`);
    if (whole.parts.length) near(whole.parts.reduce((sum, part) => sum + part.width * part.height, 0), whole.box.width * whole.box.height, `${at}: parts tile the whole`, 0.05);
    if (whole.wedges.length) near(whole.wedges.reduce((sum, wedge) => sum + wedge.to - wedge.from, 0), 360, `${at}: wedges make a turn`);
  }
  inside(plan, [plan.caption, plan.text], at);
  fits(fractionPartsTerms(picture), plan.text.width, at);
  assert.ok(picture.denominator * picture.split <= 24, `${at}: at most 24 pieces`);
}

test("fraction_parts: every shape, 1 to 6 wholes, denominators 1 to 12, every recut up to 24 pieces; the area shaded never changes with the recut", () => {
  let cards = 0;
  for (const shape of ["bar", "circle", "rectangle"]) {
    for (const [numerator, denominator] of [[0, 4], [1, 1], [3, 4], [4, 4], [7, 4], [8, 4], [11, 12], [25, 12], [72, 12], [36, 6], [13, 5]] as const) {
      for (const split of [1, 2, 3, 4]) {
        if (denominator * split > 24) continue;
        const card = call("math/fraction_parts@1", { numerator, denominator, shape, split });
        checkParts(card, `${shape} ${numerator}/${denominator} split ${split}`);
        // The area shaded, in pieces: numerator × split of denominator × split, the same fraction.
        const picture = parts(card);
        near((picture.numerator * split) / (picture.denominator * split), numerator / denominator, "recut keeps the area");
        cards += 1;
      }
    }
  }
  // 6 wholes at the 24-piece limit in every shape (the owner's check, 2026-12-09).
  for (const shape of ["bar", "circle", "rectangle"]) for (const [denominator, split] of [[12, 2], [8, 3], [6, 4]] as const) {
    const card = call("math/fraction_parts@1", { numerator: 6 * denominator - 1, denominator, shape, split });
    assert.equal(parts(card).wholes, 6);
    checkParts(card, `${shape} six wholes of ${denominator} × ${split}`);
  }
  assert.ok(cards > 90, `${cards} cards`);
});

test("fraction_parts writes the fraction, its recut after =, the mixed number when asked; ? until revealed", () => {
  const written = (args: JsonObject) => JSON.stringify(fractionPartsTerms(parts(call("math/fraction_parts@1", args))));
  assert.equal(written({ numerator: 3, denominator: 4 }), JSON.stringify([{ numerator: 3, denominator: 4 }]));
  assert.equal(written({ numerator: 3, denominator: 4, split: 2 }), JSON.stringify([{ numerator: 3, denominator: 4 }, "=", { numerator: 6, denominator: 8 }]));
  assert.equal(written({ numerator: 7, denominator: 4, as_mixed: true }), JSON.stringify([{ whole: 1, numerator: 3, denominator: 4 }]));
  assert.equal(written({ numerator: 7, denominator: 4, as_mixed: true, split: 2 }), JSON.stringify([{ whole: 1, numerator: 3, denominator: 4 }, "=", { whole: 1, numerator: 6, denominator: 8 }]));
  assert.equal(written({ numerator: 8, denominator: 4, as_mixed: true }), JSON.stringify([{ whole: 2 }]));
  assert.equal(written({ numerator: 3, denominator: 4, as_mixed: true }), JSON.stringify([{ numerator: 3, denominator: 4 }]));
  assert.equal(written({ numerator: 3, denominator: 4, reveal: false }), JSON.stringify(["?"]));
});

test("fraction_parts: the card's size never changes under the learner (§5): the wholes drawn are the lesson's, the sliders bound each other", () => {
  for (const shape of ["bar", "circle", "rectangle"]) {
    for (const args of [{ numerator: 3, denominator: 4 }, { numerator: 7, denominator: 4, split: 2 }, { numerator: 23, denominator: 4, label: "pizza" }, { numerator: 0, denominator: 12 }]) {
      const card = call("math/fraction_parts@1", { ...args, shape });
      const wholes = parts(card).wholes;
      const states = learnerReach(FRACTION_PARTS_COMPONENT, card, (moved, at) => {
        assert.equal(parts(moved).wholes, wholes, `${shape} ${at}: the wholes drawn`);
        checkParts(moved, `${shape} ${at}`);
      });
      assert.ok(states >= 8, `${states} states`);
    }
  }
  // 3/4 in one whole: the numerator stops at 4, the denominator at 3 (3/2 would need two wholes).
  const card = call("math/fraction_parts@1", { numerator: 3, denominator: 4 });
  assert.deepEqual(parameterLimits(FRACTION_PARTS_COMPONENT, card, "numerator"), { type: "integer", min: 0, max: 4 });
  assert.deepEqual(parameterLimits(FRACTION_PARTS_COMPONENT, card, "denominator"), { type: "integer", min: 3, max: 12 });
  assert.equal(learnerCanSet(FRACTION_PARTS_COMPONENT, card, "numerator", 5), false);
  assert.equal(learnerCanSet(FRACTION_PARTS_COMPONENT, card, "denominator", 2), false);
  // A recut keeps a whole to 24 pieces: split 2 stops the denominator at 12; denominator 12 stops the split at 2.
  const fine = call("math/fraction_parts@1", { numerator: 5, denominator: 12, split: 2 });
  assert.deepEqual(parameterLimits(FRACTION_PARTS_COMPONENT, fine, "split"), { type: "integer", min: 1, max: 2 });
  const halves = call("math/fraction_parts@1", { numerator: 1, denominator: 2, split: 4 });
  assert.deepEqual(parameterLimits(FRACTION_PARTS_COMPONENT, halves, "denominator"), { type: "integer", min: 1, max: 6 });
  // 7/4 drawn on two wholes: the learner's 1/4 still draws two, the second empty.
  const two = call("math/fraction_parts@1", { numerator: 7, denominator: 4 });
  const one = applyLearnerSet(FRACTION_PARTS_COMPONENT, two, "numerator", 1, failing);
  assert.deepEqual(parts(one).shaded, [1, 0]);
  assert.equal(sizeOf(one), sizeOf(two));
});

test("fraction_parts: §7 — a lesson's set past the wholes drawn widens the frame once, with a record, and never narrows it", () => {
  const card = call("math/fraction_parts@1", { numerator: 3, denominator: 4 });
  assert.equal(card.frame.wholes, 1);
  const wider = planLessonSet(FRACTION_PARTS_COMPONENT, card, "numerator", 9, failing).card;
  assert.equal(wider.frame.wholes, 3);
  assert.deepEqual(wider.settled?.map((record) => [record.field, record.from, record.to]), [["wholes", { wholes: 1 }, { wholes: 3 }]]);
  const back = planLessonSet(FRACTION_PARTS_COMPONENT, wider, "numerator", 2, failing).card;
  assert.equal(back.frame.wholes, 3, "a set only widens");
  assert.equal(back.settled?.length, 1, "no new record");
  assert.deepEqual(parts(back).shaded, [2, 0, 0]);
});

test("fraction_parts: more than 6 wholes and more than 24 pieces are refused at the call and at a lesson's set", () => {
  assert.throws(() => call("math/fraction_parts@1", { numerator: 25, denominator: 4 }), /25\/4 needs 7 wholes: the card draws at most 6/);
  assert.throws(() => call("math/fraction_parts@1", { numerator: 1, denominator: 7, split: 4 }), /cuts each whole into 28 pieces: at most 24/);
  const card = call("math/fraction_parts@1", { numerator: 3, denominator: 4, split: 3 });
  assert.throws(() => planLessonSet(FRACTION_PARTS_COMPONENT, card, "numerator", 30, failing), /30\/4 needs 8 wholes/);
  assert.throws(() => planLessonSet(FRACTION_PARTS_COMPONENT, card, "denominator", 12, failing), /into 36 pieces: at most 24/);
  assert.doesNotThrow(() => planLessonSet(FRACTION_PARTS_COMPONENT, card, "denominator", 8, failing));
  assert.doesNotThrow(() => call("math/fraction_parts@1", { numerator: 72, denominator: 12 }));
});

test("fraction_parts: the facts are the fraction, its mixed number and its recut, from the lesson's values whatever reveal says", () => {
  const facts = (args: JsonObject) => componentCardFacts(call("math/fraction_parts@1", args)).map((fact) => [fact.name, fact.text, fact.value]);
  assert.deepEqual(facts({ numerator: 3, denominator: 4 }), [["fraction", "3/4", 0.75]]);
  assert.deepEqual(facts({ numerator: 7, denominator: 4, split: 2, reveal: false }), [["fraction", "7/4", 1.75], ["mixed", "1 3/4", 1.75], ["recut", "14/8", 1.75]]);
  assert.deepEqual(facts({ numerator: 8, denominator: 4 }), [["fraction", "8/4", 2], ["mixed", "2", 2]]);
  assert.deepEqual(facts({ numerator: 3, denominator: 1 }), [["fraction", "3/1", 3]]);
  // A learner's drag never changes the facts: they read the lesson's values.
  const card = call("math/fraction_parts@1", { numerator: 3, denominator: 4 });
  const moved = applyLearnerSet(FRACTION_PARTS_COMPONENT, card, "numerator", 1, failing);
  assert.deepEqual(componentCardFacts(moved).map((fact) => fact.text), ["3/4"]);
});

// --- fraction_strips ---

const strips = (card: ComponentCardState) => card.derived as unknown as FractionStripsPicture;
const stripArgs = (fractions: ReadonlyArray<readonly [number, number]>, more: JsonObject = {}): JsonObject => ({
  strips: fractions.map(([numerator, denominator], index) => ({ name: `r${index + 1}`, numerator, denominator })), ...more,
});

function checkStrips(card: ComponentCardState, at: string): void {
  const picture = strips(card), plan = planOf(card) as FractionStripsPlan;
  // Every strip the same whole: as long as the others.
  assert.ok(plan.strips.every((strip) => Math.abs(strip.box.width - plan.strips[0]!.box.width) < 1e-9), `${at}: one whole each`);
  picture.strips.forEach((strip, index) => {
    const drawn = plan.strips[index]!;
    assert.equal(drawn.parts.length, strip.denominator, at);
    near(drawn.parts.reduce((sum, part) => sum + part.width, 0), drawn.box.width, `${at}: parts tile the strip`);
    const pieces = picture.common_unit ? picture.common / strip.denominator : 1;
    assert.equal(drawn.cuts.length, strip.denominator * (pieces - 1), `${at}: common unit cuts`);
    inside(plan, [drawn.box, drawn.fraction], at);
    const terms = stripTerms(picture, index);
    assert.ok(layoutFractionTerms(terms, 18).width <= drawn.fraction.width + 0.01, `${at}: strip ${index + 1}'s fraction fits its column`);
  });
  // The order is cross-multiplied: each fraction no greater than the next, = exactly where equal.
  picture.order.forEach(({ strip, equal }, place) => {
    if (!place) return;
    const before = picture.strips[picture.order[place - 1]!.strip]!, now = picture.strips[strip]!;
    assert.ok(compareStrips(before, now) <= 0, at);
    assert.equal(equal, compareStrips(before, now) === 0, at);
  });
  inside(plan, [plan.text], at);
  fits(stripsComparisonTerms(picture), plan.text.width, at);
}

test("fraction_strips: 2 to 4 strips, denominators 1 to 12, 0 and whole strips, equal and unequal; the common unit cuts each strip to the least common denominator", () => {
  const cases: Array<ReadonlyArray<readonly [number, number]>> = [
    [[1, 2], [1, 3]], [[2, 3], [4, 6]], [[1, 5], [1, 3], [1, 2]], [[0, 4], [4, 4]], [[1, 1], [12, 12]], [[3, 4], [5, 6], [7, 8], [11, 12]],
    [[1, 2], [2, 4], [3, 6], [6, 12]], [[5, 12], [1, 3]], [[1, 7], [1, 3]],
  ];
  for (const fractions of cases) for (const common_unit of [false, true]) for (const reveal of [true, false]) {
    const args = stripArgs(fractions, { common_unit, reveal });
    if (common_unit && strips(call("math/fraction_strips@1", stripArgs(fractions))).common > 24) continue;
    checkStrips(call("math/fraction_strips@1", args), `${JSON.stringify(fractions)} common ${common_unit} reveal ${reveal}`);
  }
  assert.equal(fractionOrderText([{ numerator: 1, denominator: 2 }, { numerator: 1, denominator: 5 }, { numerator: 1, denominator: 3 }]), "1/5 < 1/3 < 1/2");
  assert.equal(fractionOrderText([{ numerator: 2, denominator: 3 }, { numerator: 4, denominator: 6 }]), "2/3 = 4/6");
  assert.equal(fractionOrderText([{ numerator: 3, denominator: 6 }, { numerator: 1, denominator: 3 }, { numerator: 1, denominator: 2 }]), "1/3 < 3/6 = 1/2");
  // Until revealed, the lesson's order with ? between.
  assert.equal(JSON.stringify(stripsComparisonTerms(strips(call("math/fraction_strips@1", stripArgs([[2, 3], [3, 4]], { reveal: false }))))),
    JSON.stringify([{ numerator: 2, denominator: 3 }, "?", { numerator: 3, denominator: 4 }]));
  // A strip whose denominator is the common one writes no recut beside it.
  const picture = strips(call("math/fraction_strips@1", stripArgs([[1, 2], [5, 6]], { common_unit: true })));
  assert.equal(JSON.stringify(stripTerms(picture, 0)), JSON.stringify([{ numerator: 1, denominator: 2 }, "=", { numerator: 3, denominator: 6 }]));
  assert.equal(JSON.stringify(stripTerms(picture, 1)), JSON.stringify([{ numerator: 5, denominator: 6 }]));
});

test("fraction_strips: names fitted in their column; the card's size never changes under the learner; a lowered denominator shades the whole strip", () => {
  for (const named of [false, true]) {
    const args = stripArgs([[1, 2], [2, 3], [3, 4]], { common_unit: false });
    if (named) (args.strips as JsonObject[]).forEach((row, index) => { row.label = ["小明的彩带", "the longest ribbon names", "C"][index]!; });
    const card = call("math/fraction_strips@1", args);
    const states = learnerReach(FRACTION_STRIPS_COMPONENT, card, (moved, at) => checkStrips(moved, at));
    assert.ok(states >= 10, `${states} states`);
  }
  const card = call("math/fraction_strips@1", stripArgs([[3, 4], [1, 2]]));
  const lowered = applyLearnerSet(FRACTION_STRIPS_COMPONENT, card, "strips.r1.denominator", 2, failing);
  assert.deepEqual((lowered.args.strips as JsonObject[])[0], { name: "r1", numerator: 2, denominator: 2 });
  assert.deepEqual(parameterLimits(FRACTION_STRIPS_COMPONENT, card, "strips.r1.numerator"), { type: "integer", min: 0, max: 4 });
});

test("fraction_strips: a strip past one whole, and a common unit past 24, are refused at the call, at a lesson's set and for the learner", () => {
  assert.throws(() => call("math/fraction_strips@1", stripArgs([[5, 4], [1, 2]])), /strip 1 is 5\/4: each strip is one whole/);
  assert.throws(() => call("math/fraction_strips@1", stripArgs([[1, 5], [1, 7]], { common_unit: true })), /the common denominator is 35/);
  assert.doesNotThrow(() => call("math/fraction_strips@1", stripArgs([[1, 5], [1, 7]])));
  const card = call("math/fraction_strips@1", stripArgs([[1, 4], [1, 3]], { common_unit: true }));
  assert.throws(() => planLessonSet(FRACTION_STRIPS_COMPONENT, card, "strips.r2.denominator", 7, failing), /the common denominator is 28/);
  assert.doesNotThrow(() => planLessonSet(FRACTION_STRIPS_COMPONENT, card, "strips.r2.denominator", 6, failing));
  const three = call("math/fraction_strips@1", stripArgs([[1, 2], [1, 3], [1, 4]], { common_unit: true }));
  assert.equal(learnerCanSet(FRACTION_STRIPS_COMPONENT, three, "strips.r3.denominator", 5), false, "LCD 30");
  assert.equal(learnerCanSet(FRACTION_STRIPS_COMPONENT, three, "strips.r3.denominator", 8), true, "LCD 24");
  const off = call("math/fraction_strips@1", stripArgs([[1, 5], [1, 7]]));
  assert.equal(learnerCanSet(FRACTION_STRIPS_COMPONENT, off, "common_unit", true), false);
});

test("fraction_strips: the facts are each strip, the order, the common denominator and the common forms, whatever the switches say", () => {
  const facts = componentCardFacts(call("math/fraction_strips@1", stripArgs([[2, 3], [1, 2]], { reveal: false })));
  assert.deepEqual(facts.map((fact) => [fact.name, fact.text]), [
    ["strip_1", "2/3"], ["strip_2", "1/2"], ["order", "1/2 < 2/3"], ["common_denominator", "6"], ["common_forms", "2/3 = 4/6, 1/2 = 3/6"],
  ]);
});

// --- hundred_grid ---

const grid = (card: ComponentCardState) => card.derived as unknown as HundredGridPicture;

function checkGrid(card: ComponentCardState, at: string): void {
  const picture = grid(card), plan = planOf(card) as HundredGridPlan;
  assert.equal(plan.grids.length, picture.grids, at);
  for (const square of plan.grids) {
    assert.equal(square.pieces.length, picture.per_whole, at);
    near(square.pieces.reduce((sum, piece) => sum + piece.width * piece.height, 0), square.box.width * square.box.height, `${at}: pieces tile the square`, 0.01);
    inside(plan, [square.box, ...square.pieces], at);
    // Column by column: piece i is in column floor(i / 10) (hundredths) or column i (tenths), top to bottom.
    square.pieces.forEach((piece, index) => {
      const column = picture.per_whole === 100 ? Math.floor(index / 10) : index;
      near(piece.x, square.box.x + (column * square.box.width) / 10, `${at}: piece ${index} column`);
      if (picture.per_whole === 100) near(piece.y, square.box.y + ((index % 10) * square.box.height) / 10, `${at}: piece ${index} row`);
    });
  }
  inside(plan, [plan.text], at);
  fits(hundredGridTerms(picture), plan.text.width, at);
  // The forms agree: lowest terms, the decimal and the percent are all shaded ÷ per whole.
  const value = picture.shaded / picture.per_whole;
  near(picture.lowest.numerator / picture.lowest.denominator, value, at);
  near(Number(picture.decimal), value, at);
  near(Number(picture.percent.replace("%", "")), value * 100, at);
}

test("hundred_grid: hundredths 0 to 200 and tenths 0 to 20, a second square past one whole; the fraction, lowest terms, decimal and percent agree", () => {
  for (const shaded of [0, 1, 5, 10, 35, 50, 99, 100, 101, 135, 200]) checkGrid(call("math/hundred_grid@1", { shaded, show_percent: true }), `hundredths ${shaded}`);
  for (const shaded of [0, 1, 3, 10, 13, 20]) checkGrid(call("math/hundred_grid@1", { shaded, unit: "tenths", show_percent: true }), `tenths ${shaded}`);
  assert.equal(grid(call("math/hundred_grid@1", { shaded: 100 })).grids, 1);
  assert.equal(grid(call("math/hundred_grid@1", { shaded: 101 })).grids, 2);
  const line = (args: JsonObject) => JSON.stringify(hundredGridTerms(grid(call("math/hundred_grid@1", args))));
  assert.equal(line({ shaded: 35, show_percent: true }), JSON.stringify([{ numerator: 35, denominator: 100 }, "=", { numerator: 7, denominator: 20 }, "=", { text: "0.35" }, "=", { text: "35%" }]));
  assert.equal(line({ shaded: 7 }), JSON.stringify([{ numerator: 7, denominator: 100 }, "=", { text: "0.07" }]));
  assert.equal(line({ shaded: 3, unit: "tenths", show_decimal: false }), JSON.stringify([{ numerator: 3, denominator: 10 }]));
  assert.equal(line({ shaded: 35, show_fraction: false, show_decimal: false }), "[]");
});

test("hundred_grid: the card's size never changes under the learner (§5): the slider stops at the squares the lesson draws", () => {
  for (const args of [{ shaded: 35 }, { shaded: 135 }, { shaded: 0 }, { shaded: 7, unit: "tenths" }, { shaded: 13, unit: "tenths" }]) {
    const card = call("math/hundred_grid@1", args);
    const grids = grid(card).grids;
    const states = learnerReach(HUNDRED_GRID_COMPONENT, card, (moved, at) => { assert.equal(grid(moved).grids, grids, at); checkGrid(moved, at); });
    assert.ok(states >= 6, `${states} states`);
  }
  assert.deepEqual(parameterLimits(HUNDRED_GRID_COMPONENT, call("math/hundred_grid@1", { shaded: 35 }), "shaded"), { type: "integer", min: 0, max: 100 });
  assert.deepEqual(parameterLimits(HUNDRED_GRID_COMPONENT, call("math/hundred_grid@1", { shaded: 135 }), "shaded"), { type: "integer", min: 0, max: 200 });
  assert.deepEqual(parameterLimits(HUNDRED_GRID_COMPONENT, call("math/hundred_grid@1", { shaded: 3, unit: "tenths" }), "shaded"), { type: "integer", min: 0, max: 10 });
  // A lesson's set past one whole widens the frame once, with a record; back under, the second square stays.
  const card = call("math/hundred_grid@1", { shaded: 35 });
  const wider = planLessonSet(HUNDRED_GRID_COMPONENT, card, "shaded", 120, failing).card;
  assert.equal(wider.frame.grids, 2);
  assert.deepEqual(wider.settled?.map((record) => record.field), ["grids"]);
  const back = planLessonSet(HUNDRED_GRID_COMPONENT, wider, "shaded", 40, failing).card;
  assert.equal(grid(back).grids, 2);
  assert.equal(back.settled?.length, 1);
});

test("hundred_grid: more than 20 tenths is refused; the facts are every form, whatever the switches say", () => {
  assert.throws(() => call("math/hundred_grid@1", { shaded: 21, unit: "tenths" }), /'shaded' is 21 tenths: at most 20/);
  assert.throws(() => call("math/hundred_grid@1", { shaded: 201 }), /at most 200/);
  const facts = componentCardFacts(call("math/hundred_grid@1", { shaded: 35, show_fraction: false, show_decimal: false }));
  assert.deepEqual(facts.map((fact) => [fact.name, fact.text, fact.value]), [["fraction", "35/100", 0.35], ["lowest_terms", "7/20", 0.35], ["decimal", "0.35", 0.35], ["percent", "35%", 35]]);
  assert.deepEqual(componentCardFacts(call("math/hundred_grid@1", { shaded: 3, unit: "tenths" })).map((fact) => fact.text), ["3/10", "3/10", "0.3", "30%"]);
});

// --- Amendment 1 (owner 2026-12-08): the lesson switches a hundred grid's unit; a strip's name that is only a fraction ---

const gridCard = (args: JsonObject) => call("math/hundred_grid@1", args);
const lessonSet = (card: ComponentCardState, path: string, value: unknown) => planLessonSet(HUNDRED_GRID_COMPONENT, card, path, value, failing).card;

test("hundred_grid amendment 1: a lesson's unit switch converts shaded once, only when the unit changes; the frame and the card's size stay", () => {
  // The input table: [start, set unit, shaded after, record?, grids]. Same unit, other unit; whole tenths or not; one or two squares.
  const rows: Array<[JsonObject, string, number | RegExp, boolean, number]> = [
    [{ shaded: 6, unit: "tenths" }, "hundredths", 60, true, 1],
    [{ shaded: 13, unit: "tenths" }, "hundredths", 130, true, 2],
    [{ shaded: 0, unit: "tenths" }, "hundredths", 0, true, 1],
    [{ shaded: 20, unit: "tenths" }, "hundredths", 200, true, 2],
    [{ shaded: 60 }, "tenths", 6, true, 1],
    [{ shaded: 130 }, "tenths", 13, true, 2],
    [{ shaded: 100 }, "tenths", 10, true, 1],
    [{ shaded: 35 }, "tenths", /'shaded' is 3\.5 tenths: the squares shade whole columns only/, false, 1],
    [{ shaded: 135 }, "tenths", /'shaded' is 13\.5 tenths/, false, 2],
    [{ shaded: 6, unit: "tenths" }, "tenths", 6, false, 1],
    [{ shaded: 60 }, "hundredths", 60, false, 1],
    [{ shaded: 35, unit: "hundredths" }, "hundredths", 35, false, 1],
  ];
  for (const [args, unit, expected, recorded, grids] of rows) {
    const card = gridCard(args), at = `${JSON.stringify(args)} → ${unit}`;
    if (expected instanceof RegExp) { assert.throws(() => lessonSet(card, "unit", unit), expected, at); continue; }
    const after = lessonSet(card, "unit", unit);
    assert.equal(after.args.shaded, expected, at);
    assert.equal(after.lesson_args.shaded, expected, `${at}: the lesson's own values follow`);
    assert.equal(grid(after).unit, unit, at);
    assert.equal(grid(after).grids, grids, at);
    assert.deepEqual(after.frame, card.frame, `${at}: the frame stays`);
    assert.equal(sizeOf(after), sizeOf(card), `${at}: the card keeps its size (§5)`);
    assert.equal(grid(after).shaded / grid(after).per_whole, grid(card).shaded / grid(card).per_whole, `${at}: the same amount`);
    assert.deepEqual(after.settled?.map((record) => [record.field, record.from, record.to]) ?? [], recorded
      ? [["shaded", { shaded: args.shaded, unit: grid(card).unit }, { shaded: expected, unit }]] : [], at);
    checkGrid(after, at);
  }
});

test("hundred_grid amendment 1: a shaded set in the same moment after the switch is in the new unit, never converted again; written order is applied as written", () => {
  // FM-07's moment: unit hundredths, then shaded 60 (already in hundredths).
  const fm07 = lessonSet(lessonSet(gridCard({ shaded: 6, unit: "tenths" }), "unit", "hundredths"), "shaded", 60);
  assert.deepEqual([fm07.args.unit, fm07.args.shaded, grid(fm07).grids], ["hundredths", 60, 1]);
  assert.deepEqual(componentCardFacts(fm07).map((fact) => fact.text), ["60/100", "3/5", "0.6", "60%"]);
  // A shaded set written before the switch is in the old unit: OLL applies the lesson's actions in the order written.
  const before = lessonSet(lessonSet(gridCard({ shaded: 6, unit: "tenths" }), "shaded", 3), "unit", "hundredths");
  assert.equal(before.args.shaded, 30);
  // A shaded set before the switch that the old unit refuses (60 tenths) is refused at the set.
  assert.throws(() => lessonSet(gridCard({ shaded: 6, unit: "tenths" }), "shaded", 60), /'shaded' is 60 tenths: at most 20/);
  // The same moment in a whole lesson compiles.
  const write = { do: "write", as: "g", kind: "component", role: "main_visual", content: { component: "math/hundred_grid@1", args: { shaded: 6, unit: "tenths" } }, place: { relation: "new_region" } };
  const lesson = (sets: Array<[string, unknown]>) => normalizeAuthoringLesson({
    dsl: "octos.lesson", version: "0.1", profile: "authoring", lesson: { mode: "explain", language: "zh-CN", title: "百格图", goals: ["看"] },
    steps: [{ key: "s", purpose: "看", beats: [{ key: "b", say: "看。", actions: [write] }, { key: "c", say: "换成百分之一。", actions: sets.map(([target, value]) => ({ do: "set", target: `g.${target}`, value })) }] }],
    close: { summary: "好。", focus: ["g"] },
  } as unknown as AuthoringLesson, { lessonId: "l", boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
  assert.doesNotThrow(() => lesson([["unit", "hundredths"], ["shaded", 60]]));
  assert.doesNotThrow(() => lesson([["unit", "hundredths"]]));
  assert.throws(() => lesson([["shaded", 60], ["unit", "hundredths"]]), /60 tenths: at most 20/);
});

test("hundred_grid amendment 1: the learner cannot switch the unit, no card task targets it, and a learner's moved value converts with the lesson's switch", () => {
  const card = gridCard({ shaded: 6, unit: "tenths" });
  assert.equal(parameterLimits(HUNDRED_GRID_COMPONENT, card, "unit"), undefined);
  assert.equal(learnerCanSet(HUNDRED_GRID_COMPONENT, card, "unit", "hundredths"), false);
  assert.throws(() => applyLearnerSet(HUNDRED_GRID_COMPONENT, card, "unit", "hundredths", failing), /The learner cannot change 'unit' now/);
  assert.deepEqual(checkComponentTarget(card, "unit", "hundredths"), { code: "range", reason: "The learner cannot change 'unit' on this card" });
  // The learner moved shaded to 8 tenths; the lesson switches to hundredths: their value converts (80), the lesson's own (6) too (60).
  const moved = applyLearnerSet(HUNDRED_GRID_COMPONENT, card, "shaded", 8, failing);
  const switched = lessonSet(moved, "unit", "hundredths");
  assert.deepEqual([switched.args.shaded, switched.lesson_args.shaded], [80, 60]);
  assert.deepEqual(parameterLimits(HUNDRED_GRID_COMPONENT, switched, "shaded"), { type: "integer", min: 0, max: 100 });
  // The learner moved shaded to 35 hundredths; the lesson switches to tenths: 3.5 columns is no value, so the learner's
  // moves are reset to the lesson's own (core's rule for a lesson set the moved card refuses) and 60 becomes 6, reported.
  const dragged = applyLearnerSet(HUNDRED_GRID_COMPONENT, gridCard({ shaded: 60 }), "shaded", 35, failing);
  const toTenths = planLessonSet(HUNDRED_GRID_COMPONENT, dragged, "unit", "tenths", failing);
  assert.deepEqual([toTenths.card.args.shaded, toTenths.card.lesson_args.shaded, toTenths.reset, toTenths.card.moved], [6, 6, ["shaded"], []]);
  // Moved to a whole number of tenths (40), the learner's value converts with the switch and stays theirs.
  const whole = planLessonSet(HUNDRED_GRID_COMPONENT, applyLearnerSet(HUNDRED_GRID_COMPONENT, gridCard({ shaded: 60 }), "shaded", 40, failing), "unit", "tenths", failing);
  assert.deepEqual([whole.card.args.shaded, whole.card.lesson_args.shaded, whole.reset], [4, 6, []]);
});

test("fraction_strips amendment 1: a label that is only a fraction is no name: not drawn, not in the facts, not in the controls", () => {
  for (const text of ["3/4", " 3 / 4 ", "3／4", "12⁄5", "10/12"]) assert.equal(stripNameOf(text), undefined, text);
  for (const text of ["Ana's ribbon", "3/4 cup", "四分之三", "0.75", "Strip 3/4 of a cake", "1/2 + 1/4"]) assert.equal(stripNameOf(text), text, text);
  assert.equal(stripNameOf("  "), undefined);
  const card = call("math/fraction_strips@1", { strips: [{ numerator: 3, denominator: 4, label: "3/4" }, { numerator: 5, denominator: 6, label: "Ana's ribbon" }, { numerator: 2, denominator: 4, label: "1/2" }] });
  assert.deepEqual(strips(card).strips.map((strip) => strip.label), [undefined, "Ana's ribbon", undefined]);
  assert.deepEqual(componentCardFacts(card).filter((fact) => fact.name.startsWith("strip_")).map((fact) => fact.meaning), ["strip 1", "strip 2 (Ana's ribbon)", "strip 3"]);
  assert.deepEqual([0, 1, 2].map((index) => FRACTION_STRIPS_COMPONENT.rowLabel!(card.args, "strips", index, "numerator")?.key), ["strips.*@numerator", "strips.*@numerator_named", "strips.*@numerator"]);
  // After a learner's drag the strip stays unnamed: the name never comes back as a stale fraction.
  const moved = applyLearnerSet(FRACTION_STRIPS_COMPONENT, card, "strips.r1.numerator", 2, failing);
  assert.equal(strips(moved).strips[0]!.label, undefined);
  assert.equal(FRACTION_STRIPS_COMPONENT.rowLabel!(moved.args, "strips", 0, "denominator")?.key, "strips.*@denominator");
  // The lesson's arguments keep what the model wrote; only the name drawn changes.
  assert.equal((card.args.strips as JsonObject[])[0]!.label, "3/4");
});

// --- Versions ---

test("the fraction models are features of math 0.21.0: a lesson that writes one requires it", () => {
  for (const [component, args, feature] of [
    ["math/fraction_parts@1", { numerator: 3, denominator: 4 }, "plugin:math/fraction-parts@1"],
    ["math/fraction_strips@1", stripArgs([[1, 2], [1, 3]]), "plugin:math/fraction-strips@1"],
    ["math/hundred_grid@1", { shaded: 35 }, "plugin:math/hundred-grid@1"],
  ] as const) {
    const requirements = deriveExecutionRequirements(normalizeAuthoringLesson({
      dsl: "octos.lesson", version: "0.1", profile: "authoring",
      lesson: { mode: "explain", language: "en-US", title: "Fractions", goals: ["Look"] },
      steps: [{ key: "s", purpose: "Look", beats: [{ key: "b", say: "Here.", actions: [{ do: "write", as: "f", kind: "component", role: "main_visual", content: { component, args }, place: { relation: "new_region" } }] }] }],
      close: { summary: "Done.", focus: ["f"] },
    } as unknown as AuthoringLesson, { lessonId: "l", boardId: "b", baseRevision: 0, regionIntent: "new_topic" }));
    assert.ok(requirements.requiredCapabilities.includes(feature), component);
    assert.deepEqual(requirements.requiredPlugins, { math: "0.21.0" }, component);
  }
});

test("fraction_parts is as wide as the counters cards; the strips and the hundred grid as the teaching instruments they are (decision 0049)", () => {
  assert.equal(planOf(call("math/fraction_parts@1", { numerator: 3, denominator: 4 })).width, FRACTION_WIDTH);
  for (const card of [call("math/fraction_strips@1", stripArgs([[1, 2], [1, 3]])), call("math/hundred_grid@1", { shaded: 135 }), call("math/hundred_grid@1", { shaded: 135, area: "square_decimeter" })]) {
    assert.equal(planOf(card).width, INSTRUMENT_WIDTH);
  }
  // One square is a narrower card, never a wider one.
  for (const args of [{ shaded: 35 }, { shaded: 0, area: "square_decimeter" }]) assert.ok(planOf(call("math/hundred_grid@1", args)).width < INSTRUMENT_WIDTH);
});
