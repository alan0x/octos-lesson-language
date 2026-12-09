// Tape diagrams, bar models and ratio tables as components (decision 0036): each one's truth table (spec D2) over the
// design's rows ("Phase 2B-3 design: Tape diagrams, bar models and ratio tables", D2 truth tables) and every row of
// §7: boundaries and learner-reachable combinations draw a real picture inside the card; the numbers written always
// equal what is drawn; every adjustable parameter has a control; the card keeps its size under every learner value;
// refused combinations are refused at the call, at a lesson's set and for the learner; values inside are settled with
// a record, never refused; the facts read the lesson's values as the card writes them.
import test from "node:test";
import assert from "node:assert/strict";
import {
  adjustableAddresses, applyLearnerSet, callComponent, componentCardFacts, deriveExecutionRequirements, learnerCanSet, normalizeAuthoringLesson,
  parameterLimits, planLessonSet, type AuthoringLesson, type ComponentCardState, type ComponentDefinition, type JsonObject,
} from "../../core/src/index.js";
import {
  COMPARE_BARS_COMPONENT, PART_WHOLE_COMPONENT, RATIO_TABLE_COMPONENT, UNIT_BARS_COMPONENT, amountText, barSegments, planCounters, planTapeReach,
  fitText, heldAmount, ratioFactorText, segmentFloor, spreadLabels, tapeShown, tapeTextWidth, tapeTermsText, TAPE_MIN_FONT,
  type CompareBarsPicture, type CompareBarsPlan, type CountersPicture, type PartWholeBarPlan, type PartWholePicture, type RatioLinePlan,
  type RatioTablePicture, type RatioTablePlan, type UnitBarsPicture, type UnitBarsPlan,
} from "../src/index.js";

const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const call = (component: string, args: JsonObject) => callComponent({ component, args }, "content", failing);
const planOf = (card: ComponentCardState) => planCounters(card.derived as unknown as CountersPicture);
const sizeOf = (card: ComponentCardState) => { const plan = planOf(card); return `${plan.width}×${plan.height}`; };
const near = (actual: number, expected: number, at: string, tolerance = 1e-6) => assert.ok(Math.abs(actual - expected) <= tolerance, `${at}: ${actual} ≠ ${expected}`);

type Box = { x: number; y: number; width: number; height: number };
/** Every box of the plan lies inside the card. */
function inside(plan: { width: number; height: number }, boxes: ReadonlyArray<Box | null | undefined>, at: string): void {
  for (const box of boxes) {
    if (!box) continue;
    assert.ok(box.x >= -0.01 && box.y >= -0.01 && box.x + box.width <= plan.width + 0.01 && box.y + box.height <= plan.height + 0.01, `${at}: ${JSON.stringify(box)} inside ${plan.width}×${plan.height}`);
  }
}

/**
 * Every adjustable address of the card has a control now (or, for the other `given` set, none); each value the
 * learner can reach (a control's ends and a few steps between, both states of a switch) keeps the frame and the card's
 * size, and passes `check`. Returns how many states it checked.
 */
function learnerReach(definition: ComponentDefinition, card: ComponentCardState, check: (moved: ComponentCardState, at: string) => void, noControl: readonly string[] = []): number {
  let states = 0;
  const size = sizeOf(card);
  for (const address of adjustableAddresses(definition, card.args)) {
    const limits = parameterLimits(definition, card, address.path);
    if (noControl.includes(address.parameter.name)) { assert.equal(limits, undefined, `${address.path}: no control for the other set`); continue; }
    assert.ok(limits, `${address.path} has a control`);
    const values = limits!.type === "number"
      ? [limits!.min, limits!.min + limits!.step, Number(((limits!.min + limits!.max) / 2 - (((limits!.min + limits!.max) / 2 - limits!.min) % limits!.step)).toPrecision(12)), limits!.max]
      : limits!.type === "integer" ? [limits!.min, limits!.max] : limits!.type === "boolean" ? [true, false] : limits!.choices;
    for (const value of values) {
      if (!learnerCanSet(definition, card, address.path, value)) continue;
      const moved = applyLearnerSet(definition, card, address.path, value, failing);
      assert.deepEqual(moved.frame, card.frame, `${address.path} = ${String(value)}: the frame stays`);
      assert.equal(sizeOf(moved), size, `${address.path} = ${String(value)}: the card keeps its size`);
      check(moved, `${address.path} = ${String(value)}`);
      states += 1;
    }
  }
  return states;
}

// --- The shared rules ---

test("amounts are written to at most two decimal places, a worked-out one that two cannot write exactly with ≈ (decision 0036 §5)", () => {
  // Float noise (0.1 + 0.2, 1e-9) is no decimal place; 0.001 is one two places cannot write.
  assert.deepEqual([12, 4.5, 0.25, 10_000, 0, 0.1 + 0.2, 10 / 3, 2 / 3, 1e-9, 0.001].map(amountText), ["12", "4.5", "0.25", "10000", "0", "0.3", "≈ 3.33", "≈ 0.67", "0", "≈ 0"]);
  // The reach: twice the largest, rounded; steps of the largest power of ten from 0.01 that divides every number.
  assert.deepEqual(planTapeReach([12, 7]), { max: 30, step: 1 });
  assert.deepEqual(planTapeReach([4.5, 12]), { max: 30, step: 0.1 });
  assert.deepEqual(planTapeReach([2.25]), { max: 10, step: 0.01 });
  assert.deepEqual(planTapeReach([40, 70]), { max: 200, step: 10 });
  assert.deepEqual(planTapeReach([0]), { max: 10, step: 1 });
  // At least ten steps: a number alone that a large power of ten divides moves by a tenth of the reach or less.
  assert.deepEqual(planTapeReach([10_000]), { max: 10_000, step: 1000 });
  assert.deepEqual(planTapeReach([1000]), { max: 2000, step: 100 });
  assert.deepEqual(planTapeReach([5]), { max: 10, step: 1 });
  // An animation passing between steps is read at the nearest step (the lesson's and the learner's values are on it).
  assert.equal(heldAmount(13.4712, 1), 13);
  assert.equal(heldAmount(13.4712, 0.1), 13.5);
  assert.equal(heldAmount(13.4712, undefined), 13.47);
  assert.equal(heldAmount("12", 1), "12");
  // More than two decimal places is refused at the call, by every tape component.
  assert.throws(() => call("math/compare_bars@1", { given: "amounts", first: 3.333, second: 2 }), /'first' is 3.333: amounts have at most two decimal places/);
  assert.throws(() => call("math/unit_bars@1", { bars: [{ units: 3 }], given: "total", value: 1.005 }), /at most two decimal places/);
  assert.throws(() => call("math/ratio_table@1", { quantities: [{ base: 1.5 }, { base: 2 }], rows: [{ value: 0.125, of: 1 }] }), /'rows 1 value' is 0.125/);
});

// --- Part-whole as a bar ---

const partWhole = (card: ComponentCardState) => card.derived as unknown as PartWholePicture;

test("part_whole as a bar: every 2B-2 row draws the same numbers as the bond, each segment wide enough to read and the bar as long as the whole", () => {
  const rows: JsonObject[] = [
    { given: "parts", parts: [{ value: 6 }, { value: 4 }], show_facts: true },
    { given: "parts", parts: [{ value: 300 }, { value: 40 }, { value: 7 }], show_facts: true, reveal: true },
    { given: "whole_and_part", whole: 47, part: 40, show_facts: true, reveal: true },
    { given: "whole_and_part", whole: 6, part: 10, show_facts: true },
    { given: "parts", parts: [{ value: 0 }, { value: 7 }] },
    { given: "parts", parts: [{ value: 9990 }, { value: 10 }] },
    { given: "parts", parts: [{ value: 0 }, { value: 0 }] },
    { given: "whole_and_part", whole: 0, part: 0 },
    { given: "whole_and_part", whole: 10_000, part: 1 },
  ];
  for (const args of rows) {
    const bond = call("math/part_whole@1", args), bar = call("math/part_whole@1", { ...args, layout: "bar" });
    const at = JSON.stringify(args);
    // The same numbers, facts and equations; the picture differs only by its layout.
    const { layout, ...numbers } = partWhole(bar);
    assert.equal(layout, "bar", at);
    assert.deepEqual(numbers, partWhole(bond), at);
    assert.deepEqual(componentCardFacts(bar), componentCardFacts(bond), at);
    const plan = planOf(bar) as PartWholeBarPlan;
    assert.equal(plan.layout, "bar", at);
    inside(plan, [plan.whole, ...plan.parts, plan.note, ...plan.facts], at);
    const picture = partWhole(bar);
    if (picture.too_big) {
      // Both to one scale: the given part is longer than the whole; the missing part is not drawn.
      assert.equal(plan.parts[1], null, at);
      assert.ok(plan.parts[0]!.width > plan.whole.width, at);
      continue;
    }
    // The parts fill the whole's bar, each at least as wide as its number.
    near(plan.parts.reduce((sum, box) => sum + box!.width, 0), plan.whole.width, at);
    picture.parts.forEach((part, index) => assert.ok(plan.parts[index]!.width >= segmentFloor(part.value === null ? "?" : String(part.value)) - 1e-6, `${at}: part ${index + 1} readable`));
    // In proportion, unless widened: a segment not widened is its share of what the others leave.
    const widened = new Set(plan.widened);
    const free = picture.parts.map((_, index) => index).filter((index) => !widened.has(index));
    const freeTotal = free.reduce((sum, index) => sum + (picture.parts[index]!.value ?? 0), 0);
    if (freeTotal > 0 && widened.size) {
      const room = plan.whole.width - [...widened].reduce((sum, index) => sum + plan.parts[index]!.width, 0);
      for (const index of free) near(plan.parts[index]!.width, ((picture.parts[index]!.value ?? 0) / freeTotal) * room, `${at}: part ${index + 1} in proportion`);
    }
  }
  // The bar's segments: 9,990 and 10 widens the 10; 6 and 4 widens nothing; a bar of zeros is cut equally.
  assert.deepEqual(barSegments([9990, 10], ["9990", "10"], 480).widened, [1]);
  assert.deepEqual(barSegments([6, 4], ["6", "4"], 480).widened, []);
  assert.deepEqual(barSegments([0, 0], ["0", "0"], 480).widths, [240, 240]);
});

test("part_whole: a bar segment widened for the lesson's numbers is recorded once; a bond and a lesson without layout settle and draw as before", () => {
  const wide = call("math/part_whole@1", { given: "parts", parts: [{ value: 9990 }, { value: 10 }], layout: "bar" });
  assert.deepEqual(wide.settled, [{ field: "widened", from: { widened: false }, to: { widened: true, parts: [2] }, reason: "a part too narrow for its number on the bar: drawn wide enough to write it" }]);
  assert.equal(wide.frame.widened, true);
  // A later set that still needs it records nothing again, nor one after a set that needs no widening.
  const again = planLessonSet(PART_WHOLE_COMPONENT, wide, "parts.r1.value", 9980, failing).card;
  assert.equal(again.settled!.length, 1);
  const even = planLessonSet(PART_WHOLE_COMPONENT, wide, "parts.r1.value", 10, failing).card;
  assert.equal(even.frame.widened, true);
  const back = planLessonSet(PART_WHOLE_COMPONENT, even, "parts.r1.value", 9990, failing).card;
  assert.equal(back.settled!.filter((record) => record.field === "widened").length, 1);
  // The bond: no widening, no layout in its picture or frame, as 0035 drew it.
  const bond = call("math/part_whole@1", { given: "parts", parts: [{ value: 9990 }, { value: 10 }] });
  assert.equal(bond.settled, undefined);
  assert.deepEqual(Object.keys(bond.frame).sort(), ["max", "step"]);
  assert.equal("layout" in bond.derived, false);
  assert.equal(partWhole(call("math/part_whole@1", { given: "parts", parts: [{ value: 6 }, { value: 4 }], layout: "bond" })).layout, undefined);
  // The learner's values never record; every control keeps the bar inside the card.
  const card = call("math/part_whole@1", { given: "whole_and_part", whole: 47, part: 40, layout: "bar", show_facts: true });
  const states = learnerReach(PART_WHOLE_COMPONENT, card, (moved, at) => {
    const plan = planOf(moved) as PartWholeBarPlan;
    inside(plan, [plan.whole, ...plan.parts, plan.note, ...plan.facts], at);
    assert.equal(moved.settled, undefined, at);
  }, ["parts"]);
  assert.ok(states >= 8);
});

test("part_whole's layout is a feature of math 0.20.0: a lesson that writes it requires it; one without it still requires math 0.19.0", () => {
  const requirements = (args: JsonObject) => deriveExecutionRequirements(normalizeAuthoringLesson({
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Bars", goals: ["Look"] },
    steps: [{ key: "s", purpose: "Look", beats: [{ key: "b", say: "Here.", actions: [{ do: "write", as: "bar", kind: "component", role: "main_visual", content: { component: "math/part_whole@1", args }, place: { relation: "new_region" } }] }] }],
    close: { summary: "Done.", focus: ["bar"] },
  } as unknown as AuthoringLesson, { lessonId: "l", boardId: "b", baseRevision: 0, regionIntent: "new_topic" }));
  const withBar = requirements({ given: "parts", parts: [{ value: 6 }, { value: 4 }], layout: "bar" });
  assert.ok(withBar.requiredCapabilities.includes("plugin:math/part-whole-layout@1"));
  assert.deepEqual(withBar.requiredPlugins, { math: "0.20.0" });
  const without = requirements({ given: "parts", parts: [{ value: 6 }, { value: 4 }] });
  assert.equal(without.requiredCapabilities.includes("plugin:math/part-whole-layout@1"), false);
  assert.deepEqual(without.requiredPlugins, { math: "0.19.0" });
  assert.equal(without.minimumPlayerVersion, withBar.minimumPlayerVersion);
});

// --- Comparison bars ---

const compare = (card: ComponentCardState) => card.derived as unknown as CompareBarsPicture;

/** The difference written is the two amounts' difference, and the dashed part drawn is the bars' difference in length. */
function checkCompare(card: ComponentCardState, at: string): void {
  const picture = compare(card), plan = planOf(card) as CompareBarsPlan;
  const first = picture.first.value!, second = picture.second.value!;
  assert.ok(second >= 0, `${at}: never below 0`);
  near(picture.difference.value!, Math.abs(first - second), at);
  assert.equal(picture.relation, second > first ? "more" : second < first ? "fewer" : "equal", at);
  // The bars to one scale: lengths in the amounts' ratio; the dashed part is the gap between their ends.
  if (first > 0 && second > 0) near(plan.first.width / plan.second.width, first / second, `${at}: to scale`, 1e-6);
  near(plan.gap?.width ?? 0, Math.abs(plan.first.width - plan.second.width), `${at}: the gap drawn`, 0.02);
  inside(plan, [plan.first, plan.second, plan.gap, ...plan.sentence], at);
  assert.ok(plan.numbers.every((number) => number.x <= plan.width && number.x >= 0), at);
}

test("compare_bars: equal amounts, 0, each given and direction; the difference is always the gap drawn", () => {
  const rows: Array<[JsonObject, { second: number; difference: number; relation: string; equation: string; comparison: string }]> = [
    [{ given: "amounts", first: 12, second: 7 }, { second: 7, difference: 5, relation: "fewer", equation: "12 − 7 = 5", comparison: "12 > 7" }],
    [{ given: "amounts", first: 7, second: 12 }, { second: 12, difference: 5, relation: "more", equation: "12 − 7 = 5", comparison: "7 < 12" }],
    [{ given: "amounts", first: 9, second: 9 }, { second: 9, difference: 0, relation: "equal", equation: "9 − 9 = 0", comparison: "9 = 9" }],
    [{ given: "amounts", first: 0, second: 5 }, { second: 5, difference: 5, relation: "more", equation: "5 − 0 = 5", comparison: "0 < 5" }],
    [{ given: "amounts", first: 4.5, second: 2.25 }, { second: 2.25, difference: 2.25, relation: "fewer", equation: "4.5 − 2.25 = 2.25", comparison: "4.5 > 2.25" }],
    [{ given: "difference", first: 12, difference: 5, direction: "more" }, { second: 17, difference: 5, relation: "more", equation: "12 + 5 = 17", comparison: "12 < 17" }],
    [{ given: "difference", first: 12, difference: 5, direction: "fewer" }, { second: 7, difference: 5, relation: "fewer", equation: "12 − 5 = 7", comparison: "12 > 7" }],
    [{ given: "difference", first: 12, difference: 12, direction: "fewer" }, { second: 0, difference: 12, relation: "fewer", equation: "12 − 12 = 0", comparison: "12 > 0" }],
    [{ given: "difference", first: 0.1, difference: 0.2, direction: "more" }, { second: 0.3, difference: 0.2, relation: "more", equation: "0.1 + 0.2 = 0.3", comparison: "0.1 < 0.3" }],
    [{ given: "difference", first: 10_000, difference: 10_000, direction: "more" }, { second: 20_000, difference: 10_000, relation: "more", equation: "10000 + 10000 = 20000", comparison: "10000 < 20000" }],
  ];
  for (const [args, expected] of rows) {
    const card = call("math/compare_bars@1", { ...args, show_sentence: true });
    const picture = compare(card), at = JSON.stringify(args);
    assert.equal(picture.second.value, expected.second, at);
    assert.equal(picture.difference.value, expected.difference, at);
    assert.equal(picture.relation, expected.relation, at);
    assert.equal(tapeTermsText(picture.equation), expected.equation, at);
    assert.equal(tapeTermsText(picture.comparison), expected.comparison, at);
    // The worked-out number is ? until revealed; the given ones are always written.
    const unknown = args.given === "amounts" ? picture.difference : picture.second;
    assert.equal(tapeShown(unknown, false), "?", at);
    assert.equal(tapeShown(picture.first, false), amountText(args.first as number), at);
    checkCompare(card, at);
    assert.ok(learnerReach(COMPARE_BARS_COMPONENT, card, (moved, where) => checkCompare(moved, `${at} ${where}`), args.given === "amounts" ? ["difference"] : ["second"]) >= 6, at);
  }
});

test("compare_bars: fewer by more than the first is refused at the call and at a lesson's set, and the learner's sliders stop at 0", () => {
  assert.throws(() => call("math/compare_bars@1", { given: "difference", first: 5, difference: 8, direction: "fewer" }), /'fewer' by more than the first amount/);
  const card = call("math/compare_bars@1", { given: "difference", first: 12, difference: 5, direction: "fewer" });
  assert.throws(() => planLessonSet(COMPARE_BARS_COMPONENT, card, "difference", 13, failing), /'fewer' by more than the first amount/);
  assert.throws(() => planLessonSet(COMPARE_BARS_COMPONENT, card, "first", 4, failing), /'fewer' by more than the first amount/);
  // The learner's difference stops at the first amount, and the first at the difference.
  assert.deepEqual(parameterLimits(COMPARE_BARS_COMPONENT, card, "difference"), { type: "number", min: 0, max: 12, step: 1 });
  assert.deepEqual(parameterLimits(COMPARE_BARS_COMPONENT, card, "first"), { type: "number", min: 5, max: 30, step: 1 });
  assert.equal(learnerCanSet(COMPARE_BARS_COMPONENT, card, "difference", 13), false);
  const zero = applyLearnerSet(COMPARE_BARS_COMPONENT, card, "difference", 12, failing);
  assert.equal(compare(zero).second.value, 0);
  checkCompare(zero, "second at 0");
  // More, the second may pass 10,000 (worked out); the bars are drawn shorter in the same card.
  const more = call("math/compare_bars@1", { given: "difference", first: 10_000, difference: 10_000, direction: "more" });
  assert.equal(parameterLimits(COMPARE_BARS_COMPONENT, more, "difference")!.type, "number");
  // The sets: each given writes its own fields only.
  assert.throws(() => call("math/compare_bars@1", { given: "difference", first: 5, difference: 2 }), /'direction' is required when given is difference/);
  assert.throws(() => call("math/compare_bars@1", { given: "amounts", first: 5, second: 2, difference: 3 }), /'difference' is written only when given is difference/);
});

test("compare_bars: the facts are the worked-out number and the sentence, as the card writes them, from the lesson's values", () => {
  const card = call("math/compare_bars@1", { given: "amounts", first: 45, second: 32, unit: "cm" });
  assert.deepEqual(componentCardFacts(card).map(({ name, value, text }) => ({ name, value, text })), [
    { name: "difference", value: 13, text: "13 cm" },
    { name: "sentence", value: "45 cm − 32 cm = 13 cm; 45 cm > 32 cm", text: "45 cm − 32 cm = 13 cm; 45 cm > 32 cm" },
  ]);
  const moved = applyLearnerSet(COMPARE_BARS_COMPONENT, card, "second", 40, failing);
  assert.deepEqual(componentCardFacts(moved), componentCardFacts(card));
  const fewer = call("math/compare_bars@1", { given: "difference", first: 12, difference: 5, direction: "fewer" });
  assert.deepEqual(componentCardFacts(fewer)[0], { name: "second", value: 7, text: "7", meaning: "the second amount: the first less the difference" });
});

// --- Bars of equal units ---

const unitBars = (card: ComponentCardState) => card.derived as unknown as UnitBarsPicture;

/** Every bar is its units × one unit; the total is their sum; the known value is the call's own; everything is drawn inside. */
function checkUnitBars(card: ComponentCardState, at: string): void {
  const picture = unitBars(card), plan = planOf(card) as UnitBarsPlan;
  const unit = picture.unit_value.value!;
  const value = card.args.value as number;
  picture.bars.forEach((bar, index) => {
    near(bar.value.value!, bar.units * unit, `${at}: bar ${index + 1}`, 1e-6);
    assert.equal(plan.bars[index]!.cells.length, bar.units, `${at}: bar ${index + 1}'s units drawn`);
    near(plan.bars[index]!.box.width, bar.units * plan.cell, `${at}: bar ${index + 1} as long as its units`);
  });
  near(picture.total.value!, picture.bars.reduce((sum, bar) => sum + bar.value.value!, 0), `${at}: total`, 1e-6);
  // The known value is never changed.
  const knownValue = picture.given === "total" ? picture.total : picture.given === "bar" ? picture.bars[picture.known_bar! - 1]!.value
    : picture.given === "unit" ? picture.unit_value : picture.difference!;
  assert.equal(knownValue.value, value, `${at}: the known value`);
  assert.equal(knownValue.unknown, false, at);
  if (picture.given === "difference") near(Math.abs(picture.bars[0]!.value.value! - picture.bars[1]!.value.value!), value, `${at}: the difference`, 1e-6);
  assert.ok(picture.shaded <= picture.bars[0]!.units, at);
  near(picture.shaded_value.value!, picture.shaded * unit, `${at}: shaded`, 1e-6);
  inside(plan, [...plan.bars.flatMap((bar) => [bar.box, ...bar.cells]), plan.summary, plan.shaded], at);
  for (const bar of plan.bars) assert.ok(bar.valueAt.x <= plan.width - 60, `${at}: room for the bar's value`);
}

test("unit_bars: 1 to 3 bars of 1 and 20 units, each given; every bar is its units × one unit and the known value is never changed", () => {
  const shapes = [[1], [20], [3, 5], [20, 1], [2, 3, 4], [20, 20, 1]];
  let checked = 0;
  for (const units of shapes) {
    for (const given of ["total", "bar", "difference", "unit"] as const) {
      if (given === "difference" && (units.length < 2 || units[0] === units[1])) continue;
      for (const value of [0, 24, 10, 9999.99]) {
        const args: JsonObject = { bars: units.map((count) => ({ units: count })), given, value, shaded: 1, reveal: true, ...(given === "bar" ? { known_bar: units.length } : {}) };
        const card = call("math/unit_bars@1", args);
        const at = JSON.stringify(args);
        checkUnitBars(card, at);
        checked += learnerReach(UNIT_BARS_COMPONENT, card, (moved, where) => checkUnitBars(moved, `${at} ${where}`));
      }
    }
  }
  assert.ok(checked > 400, String(checked));
});

test("unit_bars: a unit that is not a whole number is written to two decimals with ≈; percents make the first bar 100%; shaded from 0 to all", () => {
  const thirds = call("math/unit_bars@1", { bars: [{ units: 3 }], given: "total", value: 10, reveal: true });
  assert.equal(tapeShown(unitBars(thirds).unit_value, true), "≈ 3.33");
  assert.equal(unitBars(thirds).bars[0]!.value.value, 10);
  const facts = componentCardFacts(thirds).map(({ name, value, text }) => ({ name, value, text }));
  assert.deepEqual(facts[0], { name: "unit_value", value: 10 / 3, text: "≈ 3.33" });
  assert.deepEqual(facts[1], { name: "bar_1", value: 10, text: "10" });
  // Percents: 3 of 5 units shaded is 60%; the shaded units of a bar of 40 are 24.
  const percents = call("math/unit_bars@1", { bars: [{ units: 5 }], given: "bar", known_bar: 1, value: 40, shaded: 3, unit_labels: "percents", unit: "kg" });
  assert.equal(unitBars(percents).unit_percent, 20);
  assert.deepEqual(componentCardFacts(percents).find((fact) => fact.name === "shaded_value")?.text, "24 kg");
  for (let shaded = 0; shaded <= 5; shaded += 1) {
    const card = applyLearnerSet(UNIT_BARS_COMPONENT, percents, "shaded", shaded, failing);
    assert.equal(unitBars(card).shaded, shaded);
    checkUnitBars(card, `shaded ${shaded}`);
  }
  assert.equal(learnerCanSet(UNIT_BARS_COMPONENT, percents, "shaded", 6), false);
});

test("unit_bars: §7 — shaded past the first bar is settled with a record; refused combinations are refused for the lesson and the learner alike", () => {
  const over = call("math/unit_bars@1", { bars: [{ units: 4 }], given: "total", value: 20, shaded: 9 });
  assert.equal(unitBars(over).shaded, 4);
  assert.deepEqual(over.settled, [{ field: "bounds", from: {}, to: { shaded: { written: 9, drawn: 4 } }, reason: "more units shaded than the first bar has: every unit is shaded" }]);
  // The learner shortens the first bar below the shaded units: shaded follows, with a record.
  const card = call("math/unit_bars@1", { bars: [{ units: 6 }, { units: 2 }], given: "total", value: 40, shaded: 5 });
  const shorter = applyLearnerSet(UNIT_BARS_COMPONENT, card, "bars.r1.units", 3, failing);
  assert.equal(shorter.args.shaded, 3);
  assert.deepEqual(shorter.settled, [{ field: "shaded", from: { shaded: 5 }, to: { shaded: 3 }, reason: "fewer units in the first bar than were shaded: every unit is shaded" }]);
  // Refused: the difference with one bar or with the first two as long; a known bar that is not there.
  assert.throws(() => call("math/unit_bars@1", { bars: [{ units: 3 }], given: "difference", value: 6 }), /needs two bars/);
  assert.throws(() => call("math/unit_bars@1", { bars: [{ units: 3 }, { units: 3 }], given: "difference", value: 6 }), /as many units/);
  assert.throws(() => call("math/unit_bars@1", { bars: [{ units: 3 }, { units: 2 }], given: "bar", known_bar: 3, value: 6 }), /'known_bar' is 3, but there are 2 bars/);
  assert.throws(() => call("math/unit_bars@1", { bars: [{ units: 3 }], given: "bar", known_bar: 2, value: 6 }), /'known_bar' is 2, but there is 1 bar/);
  const difference = call("math/unit_bars@1", { bars: [{ units: 5 }, { units: 3 }], given: "difference", value: 6 });
  assert.equal(unitBars(difference).unit_value.value, 3);
  assert.throws(() => planLessonSet(UNIT_BARS_COMPONENT, difference, "bars.r2.units", 5, failing), /as many units/);
  // The learner passing through equal bars: that one value is left alone; the next is taken.
  assert.equal(learnerCanSet(UNIT_BARS_COMPONENT, difference, "bars.r2.units", 5), false);
  assert.equal(unitBars(applyLearnerSet(UNIT_BARS_COMPONENT, difference, "bars.r2.units", 6, failing)).unit_value.value, 6);
  // The room: the lesson's longest bar; a learner's longer bar draws the units smaller in the same card.
  const longer = applyLearnerSet(UNIT_BARS_COMPONENT, difference, "bars.r1.units", 20, failing);
  assert.equal(sizeOf(longer), sizeOf(difference));
  assert.ok((planOf(longer) as UnitBarsPlan).cell < (planOf(difference) as UnitBarsPlan).cell);
});

// --- Ratio table ---

const ratio = (card: ComponentCardState) => card.derived as unknown as RatioTablePicture;

/** Every column is the base times its factor; the table and the double number line show the same pairs. */
function checkRatio(card: ComponentCardState, at: string): void {
  const picture = ratio(card);
  const bases = picture.columns[0]!.cells.map((cell) => cell.value!);
  picture.columns.forEach((column, index) => {
    const factor = column.cells[0]!.value! / bases[0]!;
    column.cells.forEach((cell, quantity) => near(cell.value!, bases[quantity]! * factor, `${at}: column ${index} quantity ${quantity + 1}`, 1e-6));
    if (index > 0) assert.equal(column.cells[0]!.value, (card.args.rows as JsonObject[])[index - 1]!.value, `${at}: the lesson's first quantity kept`);
  });
  const plan = planOf(card);
  if (picture.layout === "double_number_line") {
    const line = plan as RatioLinePlan;
    // Each column drawn sits at its value on both lines; ticks in value order are in x order.
    const drawn = line.ticks.filter((tick) => tick.column >= 0);
    assert.equal(drawn.length, picture.shown + 1, at);
    for (const a of drawn) for (const b of drawn) {
      const va = picture.columns[a.column]!.cells[0]!.value!, vb = picture.columns[b.column]!.cells[0]!.value!;
      if (va < vb) assert.ok(a.x < b.x, `${at}: ${va} left of ${vb}`);
    }
    assert.ok(drawn.every((tick) => tick.x >= line.lines[0].x1 - 0.01 && tick.x <= line.lines[0].x2 + 0.01), `${at}: on the line`);
    assert.ok(line.top > 8 && line.bottom < line.height - 8, at);
    // The numbers written aside never overlap: in x order, each apart from the last.
    const placed = line.ticks.filter((tick) => !tick.repeat).sort((a, b) => a.labelX - b.labelX);
    for (let index = 1; index < placed.length; index += 1) assert.ok(placed[index]!.labelX > placed[index - 1]!.labelX, `${at}: numbers apart`);
  } else {
    const table = plan as RatioTablePlan;
    assert.equal(table.cells.length, picture.columns.length, at);
    inside(table, table.cells.flat(), at);
    assert.ok(table.fontSize >= 11, at);
  }
}

test("ratio_table: 2 and 3 quantities, 1 and 8 rows, a row of 0, rows out of order, decimals, both layouts, shown 0 to all", () => {
  const shapes: JsonObject[] = [
    { quantities: [{ base: 3 }, { base: 5 }], rows: [{ value: 6, of: 1 }] },
    { quantities: [{ base: 3, label: "Flour" }, { base: 5, label: "Sugar" }], rows: [{ value: 6, of: 1 }, { value: 9, of: 1 }, { value: 12, of: 1 }, { value: 15, of: 1 }, { value: 18, of: 1 }, { value: 21, of: 1 }, { value: 24, of: 1 }, { value: 27, of: 1 }] },
    { quantities: [{ base: 1 }, { base: 2 }, { base: 3 }], rows: [{ value: 4, of: 1 }, { value: 2, of: 1 }, { value: 0, of: 1 }] },
    { quantities: [{ base: 1, label: "km" }, { base: 1000, label: "m" }], rows: [{ value: 0.5, of: 1 }, { value: 2.25, of: 1 }, { value: 10, of: 1 }] },
    { quantities: [{ base: 4 }, { base: 3.5 }], rows: [{ value: 1, of: 1 }, { value: 8, of: 1 }, { value: 2, of: 1 }] },
    { quantities: [{ base: 10_000 }, { base: 0.01 }], rows: [{ value: 10_000, of: 1 }, { value: 0, of: 1 }] },
  ];
  let checked = 0;
  for (const shape of shapes) {
    for (const layout of ["table", "double_number_line"] as const) {
      if (layout === "double_number_line" && (shape.quantities as unknown[]).length > 2) continue;
      const card = call("math/ratio_table@1", { ...shape, layout, show_factors: true });
      const at = `${layout} ${JSON.stringify(shape)}`;
      checkRatio(card, at);
      // Both layouts show the same pairs.
      assert.deepEqual(ratio(card).columns, ratio(call("math/ratio_table@1", { ...shape })).columns, at);
      for (let shown = 0; shown <= (shape.rows as unknown[]).length; shown += 1) checkRatio(applyLearnerSet(RATIO_TABLE_COMPONENT, card, "shown", shown, failing), `${at} shown ${shown}`);
      checked += learnerReach(RATIO_TABLE_COMPONENT, card, (moved, where) => checkRatio(moved, `${at} ${where}`));
    }
  }
  assert.ok(checked > 100, String(checked));
});

test("ratio_table: a double number line has two quantities — three are refused at the call and at a lesson's set; the learner changes neither", () => {
  assert.throws(() => call("math/ratio_table@1", { quantities: [{ base: 1 }, { base: 2 }, { base: 3 }], rows: [{ value: 2, of: 1 }], layout: "double_number_line" }), /a double number line draws two quantities/);
  const table = call("math/ratio_table@1", { quantities: [{ base: 1 }, { base: 2 }, { base: 3 }], rows: [{ value: 2, of: 1 }] });
  assert.equal(ratio(table).layout, "table");
  assert.throws(() => planLessonSet(RATIO_TABLE_COMPONENT, table, "layout", "double_number_line", failing), /fixed once the component is called/);
  const line = call("math/ratio_table@1", { quantities: [{ base: 1 }, { base: 2 }], rows: [{ value: 2, of: 1 }], layout: "double_number_line" });
  assert.throws(() => parameterLimits(RATIO_TABLE_COMPONENT, line, "layout"), /'layout' is fixed once the component is called/);
  assert.throws(() => planLessonSet(RATIO_TABLE_COMPONENT, line, "quantities", [{ base: 1 }, { base: 2 }, { base: 3 }], failing));
  // A base of 0 gives no ratio: below the allowed values, refused.
  assert.throws(() => call("math/ratio_table@1", { quantities: [{ base: 0 }, { base: 2 }], rows: [{ value: 2, of: 1 }] }), /at least 0.01/);
  assert.deepEqual(parameterLimits(RATIO_TABLE_COMPONENT, line, "quantities.r1.base"), { type: "number", min: 1, max: 10, step: 1 });
});

test("ratio_table: §7 — shown past the rows and crowded ticks are settled with a record; factors are written ×n, ÷n or to two decimals", () => {
  const over = call("math/ratio_table@1", { quantities: [{ base: 3 }, { base: 5 }], rows: [{ value: 6, of: 1 }, { value: 9, of: 1 }], shown: 5 });
  assert.equal(ratio(over).shown, 2);
  assert.deepEqual(over.settled, [{ field: "bounds", from: {}, to: { shown: { written: 5, drawn: 2 } }, reason: "more columns shown than there are: every column is shown" }]);
  const crowded = call("math/ratio_table@1", { quantities: [{ base: 1 }, { base: 1000 }], rows: [{ value: 1.25, of: 1 }, { value: 1.5, of: 1 }, { value: 100, of: 1 }], layout: "double_number_line" });
  assert.deepEqual(crowded.settled, [{ field: "spread", from: { spread: false }, to: { spread: true }, reason: "ticks close together on the double number line: their numbers are spread apart, each joined to its tick" }]);
  assert.ok((planOf(crowded) as RatioLinePlan).ticks.some((tick) => Math.abs(tick.labelX - tick.x) > 0.5));
  const spaced = call("math/ratio_table@1", { quantities: [{ base: 1 }, { base: 2 }], rows: [{ value: 4, of: 1 }, { value: 8, of: 1 }], layout: "double_number_line" });
  assert.equal(spaced.settled, undefined);
  // A row equal to another (or to 0) is written once.
  const repeat = planOf(call("math/ratio_table@1", { quantities: [{ base: 2 }, { base: 3 }], rows: [{ value: 0, of: 1 }, { value: 4, of: 1 }, { value: 4, of: 1 }], layout: "double_number_line" })) as RatioLinePlan;
  assert.equal(repeat.ticks.filter((tick) => tick.repeat).length, 2);
  assert.equal(repeat.spread, false);
  assert.deepEqual([[3, 6], [6, 3], [2, 3], [3, 4], [4, 1], [0, 5], [5, 0], [6, 6], [20, 9], [2000, 3.5], [4, 3]].map(([from, to]) => ratioFactorText(from!, to!)),
    ["×2", "÷2", "×1.5", "≈ ×1.33", "÷4", null, "×0", "×1", "×0.45", "≈ ÷571.43", "×0.75"]);
  // Spread labels keep their order, never overlap, and stay in the row; a row too full for them makes them smaller.
  const spread = spreadLabels([{ x: 100, width: 30 }, { x: 101, width: 30 }, { x: 102, width: 30 }, { x: 400, width: 30 }], 0, 500, 17);
  assert.deepEqual(spread.at.map(Math.round), [100, 138, 176, 400]);
  const full = spreadLabels(Array.from({ length: 12 }, (_, index) => ({ x: 250 + index, width: 60 })), 0, 500, 17);
  assert.ok(full.font < 17 && full.font >= 10);
  for (let index = 1; index < 12; index += 1) assert.ok(full.at[index]! > full.at[index - 1]!);
});

test("ratio_table: the facts are the pairs and the unit rate, as the card writes them, from the lesson's values; reveal defaults on", () => {
  const card = call("math/ratio_table@1", { quantities: [{ base: 3 }, { base: 5 }], rows: [{ value: 6, of: 1 }, { value: 4.5, of: 1 }] });
  assert.equal(ratio(card).reveal, true);
  assert.deepEqual(componentCardFacts(card).map(({ name, value, text }) => ({ name, value, text })), [
    { name: "pairs", value: "3 : 5 = 6 : 10 = 4.5 : 7.5", text: "3 : 5 = 6 : 10 = 4.5 : 7.5" },
    { name: "unit_rate", value: 5 / 3, text: "≈ 1.67" },
  ]);
  const moved = applyLearnerSet(RATIO_TABLE_COMPONENT, card, "rows.r1.value", 9, failing);
  assert.deepEqual(componentCardFacts(moved), componentCardFacts(card));
  const hidden = call("math/ratio_table@1", { quantities: [{ base: 3 }, { base: 5 }], rows: [{ value: 6, of: 1 }], reveal: false });
  assert.equal(tapeShown(ratio(hidden).columns[1]!.cells[1]!, false), "?");
  assert.equal(tapeShown(ratio(hidden).columns[1]!.cells[0]!, false), "6");
  assert.equal(componentCardFacts(hidden)[0]!.text, "3 : 5 = 6 : 10");
});

test("review of the 2B-3 build: animations read at their step, each quantity its own reach, names and numbers fitted inside the card", () => {
  // compare_bars 12 → 20 animated: the card counts, it never writes "≈" for an amount the lesson gives.
  const compare = call("math/compare_bars@1", { given: "amounts", first: 12, second: 7, unit: "cm", show_sentence: true });
  const passing = COMPARE_BARS_COMPONENT.derive({ ...compare.args, first: 13.4712 }, compare.frame) as unknown as CompareBarsPicture;
  assert.equal(passing.first.value, 13);
  assert.equal(tapeTermsText(passing.equation, "cm"), "13 cm − 7 cm = 6 cm");
  const units = call("math/unit_bars@1", { bars: [{ units: 4 }], given: "total", value: 40 });
  assert.equal((UNIT_BARS_COMPONENT.derive({ ...units.args, value: 47.31 }, units.frame) as unknown as UnitBarsPicture).total.value, 47);
  // ratio_table 1 km : 1000 m: the km sliders on km (0 to 10 by 0.1), the metres' base on its own reach.
  const km = call("math/ratio_table@1", { quantities: [{ base: 1, label: "km" }, { base: 1000, label: "m" }], rows: [{ value: 2, of: 1 }, { value: 3.5, of: 1 }, { value: 5, of: 1 }], layout: "double_number_line" });
  assert.deepEqual(parameterLimits(RATIO_TABLE_COMPONENT, km, "rows.r1.value"), { type: "number", min: 0, max: 10, step: 0.1 });
  assert.deepEqual(parameterLimits(RATIO_TABLE_COMPONENT, km, "quantities.r1.base"), { type: "number", min: 0.1, max: 10, step: 0.1 });
  assert.deepEqual(parameterLimits(RATIO_TABLE_COMPONENT, km, "quantities.r2.base"), { type: "number", min: 100, max: 2000, step: 100 });
  const animated = RATIO_TABLE_COMPONENT.derive({ ...km.args, rows: [{ name: "r1", value: 2.4371, of: 1 }, { name: "r2", value: 3.5, of: 1 }, { name: "r3", value: 5, of: 1 }] }, km.frame) as unknown as RatioTablePicture;
  assert.equal(animated.columns[1]!.cells[0]!.value, 2.4);
  // A set past a quantity's reach records it under that quantity.
  const wider = planLessonSet(RATIO_TABLE_COMPONENT, km, "quantities.r2.base", 5000, failing).card;
  assert.deepEqual(wider.settled!.filter((record) => record.field !== "spread").map((record) => record.field), ["quantity_2_reach"]);
  assert.deepEqual(parameterLimits(RATIO_TABLE_COMPONENT, wider, "rows.r1.value"), { type: "number", min: 0, max: 10, step: 0.1 });
  // A name too long for its column is written smaller, then on two lines, never past the card's left edge.
  const long = fitText("Length of the red ribbon", 134, 18);
  assert.equal(long.lines.length, 2);
  assert.ok(long.size >= TAPE_MIN_FONT && long.lines.every((line) => tapeTextWidth(line, long.size) <= 134 + 0.01));
  const cjk = fitText("一".repeat(24), 134, 18);
  assert.ok(cjk.size >= TAPE_MIN_FONT && cjk.lines.every((line) => tapeTextWidth(line, cjk.size) <= 134 + 0.01));
  assert.deepEqual(fitText("Tom", 134, 18), { size: 18, lines: ["Tom"] });
  const named = call("math/compare_bars@1", { given: "amounts", first: 12, second: 7, first_label: "Length of the red ribbon", second_label: "Blue" });
  const plan = planOf(named) as CompareBarsPlan;
  assert.ok(plan.labelsRight - plan.labels.room >= 0, "the names' column starts inside the card");
  // A value after the longest bar fits its room: "≈ 266.67 cm" on bars of 1 and 2 units with a total of 400.
  const after = call("math/unit_bars@1", { bars: [{ units: 1 }, { units: 2 }], given: "total", value: 400, unit: "cm", reveal: true });
  const bars = planOf(after) as UnitBarsPlan;
  const room = bars.width - 8 - bars.bars[1]!.valueAt.x;
  const fitted = fitText(tapeShown((after.derived as unknown as UnitBarsPicture).bars[1]!.value, true, "cm"), room, 20);
  assert.ok(fitted.lines.every((line) => tapeTextWidth(line, fitted.size) <= room + 0.01), JSON.stringify(fitted));
});

// --- Amendment 1 of 0036: each column's number names its quantity (`of`, required) ---

test("ratio_table: a column's number is in the quantity `of` names; the program works out every other quantity from it", () => {
  // TB-05 of the confirming run: 6 L for every 100 km, the columns given in km (the second quantity).
  const fuel = call("math/ratio_table@1", { quantities: [{ base: 6, label: "Fuel (L)" }, { base: 100, label: "Distance (km)" }], rows: [{ value: 250, of: 2 }, { value: 400, of: 2 }], show_factors: true });
  const picture = fuel.derived as unknown as RatioTablePicture;
  assert.deepEqual(picture.columns.map((column) => column.cells.map((cell) => [cell.value, cell.unknown])), [
    [[6, false], [100, false]], [[15, true], [250, false]], [[24, true], [400, false]],
  ]);
  assert.deepEqual(picture.factors, ["×2.5", "×1.6"]);
  assert.deepEqual(componentCardFacts(fuel).map((fact) => fact.text), ["6 : 100 = 15 : 250 = 24 : 400", "≈ 16.67"]);
  // Mixed: one column given in km, one in m; each slider on the reach of the quantity its number is in.
  const km = call("math/ratio_table@1", { quantities: [{ base: 1, label: "km" }, { base: 1000, label: "m" }], rows: [{ value: 2, of: 1 }, { value: 3500, of: 2 }], layout: "double_number_line", show_factors: true });
  const line = km.derived as unknown as RatioTablePicture;
  assert.deepEqual(line.columns.map((column) => column.cells.map((cell) => [cell.value, cell.unknown])), [
    [[1, false], [1000, false]], [[2, false], [2000, true]], [[3.5, true], [3500, false]],
  ]);
  assert.deepEqual(line.factors, ["×2", "×1.75"]);
  assert.equal(line.span, 3.5);
  assert.deepEqual(parameterLimits(RATIO_TABLE_COMPONENT, km, "rows.r1.value"), { type: "number", min: 0, max: 10, step: 1 });
  assert.deepEqual(parameterLimits(RATIO_TABLE_COMPONENT, km, "rows.r2.value"), { type: "number", min: 0, max: 7000, step: 100 });
  assert.deepEqual(parameterLimits(RATIO_TABLE_COMPONENT, km, "quantities.r2.base"), { type: "number", min: 100, max: 7000, step: 100 });
  // The learner moves a column given in m: it stays in m, and the km cell is worked out.
  const moved = applyLearnerSet(RATIO_TABLE_COMPONENT, km, "rows.r2.value", 5000, failing);
  assert.deepEqual((moved.derived as unknown as RatioTablePicture).columns[2]!.cells.map((cell) => cell.value), [5, 5000]);
  // A three-quantity table with a column given in the third.
  const three = call("math/ratio_table@1", { quantities: [{ base: 1 }, { base: 2 }, { base: 4 }], rows: [{ value: 12, of: 3 }] });
  assert.deepEqual((three.derived as unknown as RatioTablePicture).columns[1]!.cells.map((cell) => [cell.value, cell.unknown]), [[3, true], [6, true], [12, false]]);
});

test("ratio_table: `of` is required, and names one of the quantities", () => {
  assert.throws(() => call("math/ratio_table@1", { quantities: [{ base: 3 }, { base: 5 }], rows: [{ value: 6 }] }), /'of'/);
  assert.throws(() => call("math/ratio_table@1", { quantities: [{ base: 3 }, { base: 5 }], rows: [{ value: 6, of: 1 }, { value: 10, of: 3 }] }), /'rows 2 of' is 3, but there are 2 quantities/);
  assert.throws(() => call("math/ratio_table@1", { quantities: [{ base: 3 }, { base: 5 }], rows: [{ value: 6, of: 0 }] }), /of/);
  // The learner never changes which quantity a column's number is in.
  const card = call("math/ratio_table@1", { quantities: [{ base: 3 }, { base: 5 }], rows: [{ value: 6, of: 1 }] });
  assert.equal(learnerCanSet(RATIO_TABLE_COMPONENT, card, "rows.r1.of", 2), false);
  assert.equal(learnerCanSet(RATIO_TABLE_COMPONENT, card, "rows.r1.value", 9), true);
});

test("a factor arc's arrowhead lies along the curve's end tangent, for narrow, wide and leftward arcs", async () => {
  const { arcHeadPath } = await import("../src/tape-view.js");
  const { ARC_RISE } = await import("../src/tape-plan.js");
  for (const [from, to] of [[100, 130], [100, 400], [400, 100], [50, 52]] as const) {
    const y = 60;
    const numbers = arcHeadPath(from, to, y).match(/-?\d+(?:\.\d+)?/gu)!.map(Number);
    const [ax, ay, tipX, tipY, bx, by] = numbers as [number, number, number, number, number, number];
    assert.deepEqual([tipX, tipY], [to, y]);
    // The curve arrives along (to − middle, 2·ARC_RISE): each stroke goes back from the tip at 28° either side of it.
    const tangent = Math.atan2(2 * ARC_RISE, to - (from + to) / 2);
    const back = (x: number, yy: number) => Math.atan2(tipY - yy, tipX - x);
    const turn = (angle: number) => Math.atan2(Math.sin(angle - tangent), Math.cos(angle - tangent)) * (180 / Math.PI);
    const turns = [turn(back(ax, ay)), turn(back(bx, by))].sort((p, q) => p - q);
    assert.ok(Math.abs(turns[0]! + 28) < 0.5 && Math.abs(turns[1]! - 28) < 0.5, `${from}→${to}: ${turns}`);
  }
});

test("a double number line's repeated tick writes its numbers once, known where any column there gives them (0036 amendment 1)", () => {
  // 2 km given, then 2000 m given: one place, the same numbers; both are the lesson's.
  const card = call("math/ratio_table@1", { quantities: [{ base: 1, label: "km" }, { base: 1000, label: "m" }], rows: [{ value: 2, of: 1 }, { value: 2000, of: 2 }, { value: 3, of: 1 }], layout: "double_number_line" });
  const plan = planOf(card) as RatioLinePlan;
  const at2 = plan.ticks.filter((tick) => tick.column === 1 || tick.column === 2);
  assert.deepEqual(at2.map((tick) => [tick.repeat, tick.known]), [[false, [true, true]], [true, [true, true]]]);
  // Alone, a column's worked-out number is drawn as worked.
  assert.deepEqual(plan.ticks.find((tick) => tick.column === 3)!.known, [true, false]);
  assert.deepEqual(plan.ticks.find((tick) => tick.column === -1)!.known, [true, true]);
});
