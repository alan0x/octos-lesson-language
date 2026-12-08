// Counters and groups as components (decision 0035): each one's truth table (spec D2) over the design's rows ("Phase
// 2B-2 design: Counters and groups", D2 truth tables) and every row of §6: boundaries and learner-reachable
// combinations draw a real picture; the numbers written always equal the counters drawn; every adjustable parameter
// has a control; the card keeps its size under every learner value; values outside `allowed` are refused at the
// call; values inside are settled with a record, never refused; the facts read the lesson's values as the card writes them.
import test from "node:test";
import assert from "node:assert/strict";
import {
  adjustableAddresses, applyLearnerSet, callComponent, checkComponentArgs, componentCardFacts, learnerCanSet, parameterLimits, planLessonSet,
  type ComponentCardState, type ComponentDefinition, type JsonObject,
} from "../../core/src/index.js";
import {
  EQUAL_GROUPS_COMPONENT, PART_WHOLE_COMPONENT, SHARE_COMPONENT, TEN_FRAME_COMPONENT, countText, equationText, planCounters, planPartWholeFrame,
  shareDealing, shareSplit, type CountersPicture, type EqualGroupsPicture, type EqualGroupsPlan, type PartWholePicture, type SharePicture,
  type SharePlan, type TenFramePicture, type TenFramePlan,
} from "../src/index.js";

const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const call = (component: string, args: JsonObject) => callComponent({ component, args }, "content", failing);
const sizeOf = (card: ComponentCardState) => { const plan = planCounters(card.derived as unknown as CountersPicture); return `${plan.width}×${plan.height}`; };

/**
 * Every adjustable address of the card has a control now (or, for a parameter of the other `given` set, none);
 * each value the learner can reach (the ends of a control, both states of a switch) keeps the frame and the card's
 * size, and passes `check`.
 */
function learnerReach(definition: ComponentDefinition, card: ComponentCardState, check: (moved: ComponentCardState, at: string) => void, noControl: readonly string[] = []): number {
  let states = 0;
  const size = sizeOf(card);
  for (const address of adjustableAddresses(definition, card.args)) {
    const limits = parameterLimits(definition, card, address.path);
    if (noControl.includes(address.parameter.name)) { assert.equal(limits, undefined, `${address.path}: no control for the other set`); continue; }
    assert.ok(limits, `${address.path} has a control`);
    const values = limits!.type === "number" || limits!.type === "integer" ? [limits!.min, limits!.max] : limits!.type === "boolean" ? [true, false] : limits!.choices;
    for (const value of values) {
      const moved = applyLearnerSet(definition, card, address.path, value, failing);
      assert.deepEqual(moved.frame, card.frame, `${address.path} = ${String(value)}: the frame stays`);
      assert.equal(sizeOf(moved), size, `${address.path} = ${String(value)}: the card keeps its size`);
      check(moved, `${address.path} = ${String(value)}`);
      states += 1;
    }
  }
  return states;
}

// --- Ten frame ---

const tenFrame = (card: ComponentCardState) => card.derived as unknown as TenFramePicture;

/** The counts written are the counters drawn, cell by cell, in filling order. */
function checkTenFrame(picture: TenFramePicture, at: string): void {
  const { cells, counts } = picture;
  assert.equal(cells.filter((cell) => cell.fill === "first").length, counts.first, `${at}: first`);
  assert.equal(cells.filter((cell) => cell.fill === "second").length, counts.second, `${at}: second`);
  assert.equal(cells.filter((cell) => cell.fill).length, counts.total, `${at}: total`);
  assert.equal(cells.filter((cell) => cell.crossed).length, counts.crossed, `${at}: crossed`);
  assert.equal(counts.total - counts.crossed, counts.left, `${at}: left`);
  assert.ok(counts.crossed <= counts.total, `${at}: never more crossed out than there are`);
  // Filling order: first, then second, then empty; the crossed-out ones are the last placed.
  const order = cells.map((cell) => (cell.fill === "first" ? 0 : cell.fill === "second" ? 1 : 2));
  assert.deepEqual(order, [...order].sort((a, b) => a - b), `${at}: filled in order`);
  cells.forEach((cell, index) => { if (cell.crossed) assert.ok(index >= counts.total - counts.crossed && index < counts.total, `${at}: cell ${index} crossed`); });
  const plan = planCounters(picture) as TenFramePlan;
  assert.equal(plan.cells.length, cells.length, `${at}: a place for every cell`);
  assert.equal(picture.frames, Math.max(picture.room, Math.ceil(counts.total / picture.frame_size), 1), `${at}: the frames follow the total`);
  for (const cell of plan.cells) {
    assert.ok(cell.x >= plan.box.x - 1e-6 && cell.x + cell.width <= plan.box.x + plan.box.width + 1e-6, `${at}: inside the room`);
    assert.ok(cell.y >= plan.box.y - 1e-6 && cell.y + cell.height <= plan.box.y + plan.box.height + 1e-6, `${at}: inside the room`);
  }
}

test("ten frame: each count at 0, 5, 10, 11, 20, both at 20, five frames 0 to 20, crossed at 0, the total and over; every learner value", () => {
  let cases = 0, reached = 0;
  for (const frameSize of ["10", "5"]) {
    for (const first of [0, 1, 5, 9, 10, 11, 15, 20]) {
      for (const second of [undefined, 0, 1, 5, 10, 11, 20]) {
        const total = first + (second ?? 0);
        for (const crossed of [undefined, 0, 1, total, total + 1, 40].filter((value) => value === undefined || value <= 40)) {
          const args: JsonObject = { first, frame_size: frameSize, show_count: true, ...(second === undefined ? {} : { second }), ...(crossed === undefined ? {} : { crossed }) };
          const card = call("math/ten_frame@1", args);
          const picture = tenFrame(card);
          checkTenFrame(picture, JSON.stringify(args));
          assert.equal(picture.room, Math.max(1, Math.ceil(total / Number(frameSize))), "the room is the lesson's total's frames");
          // A lesson's crossed past the total is settled at the bound with a record; within it, nothing is recorded.
          if ((crossed ?? 0) > total) {
            assert.equal(picture.counts.crossed, total);
            assert.deepEqual(card.settled, [{ field: "bounds", from: {}, to: { crossed: { written: crossed, drawn: total } }, reason: "more crossed out than there are counters: every counter is crossed out" }]);
          } else assert.equal(card.settled, undefined);
          if (first % 5 === 0 && [undefined, 0, 10, 20].includes(second) && [undefined, total, 40].includes(crossed)) {
            reached += learnerReach(TEN_FRAME_COMPONENT, card, (moved, at) => checkTenFrame(tenFrame(moved), at));
          }
          cases += 1;
        }
      }
    }
  }
  assert.ok(cases > 500 && reached > 300, `${cases} cases, ${reached} learner states`);
});

test("ten frame: both counts at 20 fill four ten frames or eight five frames; frames follow the total", () => {
  assert.equal(tenFrame(call("math/ten_frame@1", { first: 20, second: 20 })).frames, 4);
  assert.equal(tenFrame(call("math/ten_frame@1", { first: 20, second: 20, frame_size: "5" })).frames, 8);
  assert.equal(tenFrame(call("math/ten_frame@1", { first: 0 })).frames, 1);
  assert.equal(tenFrame(call("math/ten_frame@1", { first: 10 })).frames, 1);
  assert.equal(tenFrame(call("math/ten_frame@1", { first: 11 })).frames, 2);
  // Making ten shows by itself: 8 and 5 fill the first frame with 8 of one colour and 2 of the other.
  const make = tenFrame(call("math/ten_frame@1", { first: 8, second: 5 }));
  assert.deepEqual(make.cells.slice(0, 10).map((cell) => cell.fill), [...Array(8).fill("first"), "second", "second"]);
});

test("ten frame: the learner past the lesson's room gets more frames drawn smaller in the same card; lowering a count below crossed settles crossed to it, recorded", () => {
  const card = call("math/ten_frame@1", { first: 7, crossed: 3 });
  const size = sizeOf(card);
  let moved = applyLearnerSet(TEN_FRAME_COMPONENT, card, "first", 20, failing);
  moved = applyLearnerSet(TEN_FRAME_COMPONENT, moved, "second", 20, failing);
  assert.equal(tenFrame(moved).frames, 4);
  assert.equal(sizeOf(moved), size, "the card keeps its size");
  const plan = planCounters(tenFrame(moved)) as TenFramePlan;
  // The worst case for a tap's target: 40 counters on the card of 7: the four frames in one row above the counts' row,
  // a cell 25.3 units, the same whether or not the counts are written (ticking the box never moves the frames).
  assert.equal(plan.frames.filter((frame) => frame.y === plan.frames[0]!.y).length, 4);
  assert.ok(Math.abs(plan.cell - 25.30) < 0.01, `cell ${plan.cell}`);
  const counted = planCounters(tenFrame(applyLearnerSet(TEN_FRAME_COMPONENT, moved, "show_count", true, failing))) as TenFramePlan;
  assert.deepEqual(counted.frames, plan.frames);
  assert.deepEqual(counted.cells, plan.cells);
  assert.equal(`${counted.width}×${counted.height}`, size);
  // The learner lowers the count below crossed: every counter is crossed out, and crossed itself is settled to the
  // total in the same change, recorded (review of #164); the frame stays.
  const lowered = applyLearnerSet(TEN_FRAME_COMPONENT, card, "first", 2, failing);
  checkTenFrame(tenFrame(lowered), "lowered");
  assert.deepEqual(tenFrame(lowered).counts, { first: 2, second: 0, total: 2, crossed: 2, left: 0 });
  assert.equal(lowered.args.crossed, 2);
  assert.deepEqual(lowered.settled, [{ field: "crossed", from: { crossed: 3 }, to: { crossed: 2 }, reason: "the counters were fewer than those crossed out: every one left is crossed out" }]);
  assert.deepEqual(lowered.frame, card.frame);
  // The crossed control reaches the counters there are now.
  assert.deepEqual(parameterLimits(TEN_FRAME_COMPONENT, lowered, "crossed"), { type: "integer", min: 0, max: 2 });
});

test("ten frame: past the room, the frames take the arrangement with the largest cell in the card's own size, never over the counts' row", () => {
  for (const frameSize of ["10", "5"]) {
    for (const lessonFirst of [0, 3, 7, 10, 15, 20]) {
      const card = call("math/ten_frame@1", { first: lessonFirst, frame_size: frameSize });
      const size = sizeOf(card);
      for (const showCount of [false, true]) {
        for (const total of [0, 5, 10, 11, 15, 20, 21, 25, 30, 31, 35, 40]) {
          let moved = applyLearnerSet(TEN_FRAME_COMPONENT, card, "show_count", showCount, failing);
          moved = applyLearnerSet(TEN_FRAME_COMPONENT, moved, "first", Math.min(20, total), failing);
          moved = applyLearnerSet(TEN_FRAME_COMPONENT, moved, "second", total - Math.min(20, total), failing);
          const at = `${frameSize}: lesson ${lessonFirst}, learner ${total}, counts ${showCount}`;
          const picture = tenFrame(moved);
          const plan = planCounters(picture) as TenFramePlan;
          assert.equal(sizeOf(moved), size, `${at}: the card keeps its size`);
          assert.ok(plan.box.x >= 0 && plan.box.x + plan.box.width <= plan.width && plan.box.y >= 0 && plan.box.y + plan.box.height <= plan.height, `${at}: inside the picture`);
          assert.ok(plan.box.y + plan.box.height <= plan.count.y, `${at}: above the counts' row`);
          const other = planCounters(tenFrame(applyLearnerSet(TEN_FRAME_COMPONENT, moved, "show_count", !showCount, failing))) as TenFramePlan;
          assert.deepEqual(other.cells, plan.cells, `${at}: the counts' switch never moves the frames`);
          for (const cell of plan.cells) assert.ok(cell.x >= plan.box.x - 1e-6 && cell.x + cell.width <= plan.box.x + plan.box.width + 1e-6 && cell.y >= plan.box.y - 1e-6 && cell.y + cell.height <= plan.box.y + plan.box.height + 1e-6, `${at}: in the box`);
          // The lesson's own frames are drawn as before: in the room, at most the natural cell.
          if (picture.frames <= Math.max(2, picture.room)) assert.ok(plan.box.width <= 504, `${at}: the room`);
          // The smallest cell anywhere: eight five frames above the counts' row on a card of two (19.2 units).
          assert.ok(plan.cell >= 19.2 - 1e-6, `${at}: cell ${plan.cell}`);
        }
      }
    }
  }
});

test("ten frame: a lesson's set widens the room (recorded), the record of a bound is made once, and a set back within it clears it", () => {
  const card = call("math/ten_frame@1", { first: 7 });
  const widened = planLessonSet(TEN_FRAME_COMPONENT, card, "second", 8, failing).card;
  assert.equal(widened.frame.frames, 2);
  assert.deepEqual(widened.settled, [{ field: "frames", from: { frames: 1 }, to: { frames: 2 }, reason: "a count the lesson set needs more frames" }]);
  const over = planLessonSet(TEN_FRAME_COMPONENT, widened, "crossed", 30, failing).card;
  assert.equal(over.settled!.length, 2);
  assert.deepEqual(over.settled![1], { field: "bounds", from: {}, to: { crossed: { written: 30, drawn: 15 } }, reason: "more crossed out than there are counters: every counter is crossed out" });
  // A later set that leaves the bound as it was records nothing again.
  const same = planLessonSet(TEN_FRAME_COMPONENT, over, "show_count", true, failing).card;
  assert.equal(same.settled!.length, 2);
  // A smaller total does not shrink the room.
  const back = planLessonSet(TEN_FRAME_COMPONENT, same, "second", 0, failing).card;
  assert.equal(back.frame.frames, 2);
  // Lowering the count below what is crossed out settles crossed itself to the total (review of #164): the bound is gone.
  assert.deepEqual(back.settled![2], { field: "crossed", from: { crossed: 30 }, to: { crossed: 7 }, reason: "the counters were fewer than those crossed out: every one left is crossed out" });
  assert.equal(back.args.crossed, 7);
  assert.equal(back.frame.bounds, undefined);
  const within = planLessonSet(TEN_FRAME_COMPONENT, back, "crossed", 2, failing).card;
  assert.equal(within.frame.bounds, undefined);
  assert.equal(within.settled!.length, 3);
});

test("ten frame: taps change the counts by the same entries and limits as the controls (§5)", () => {
  const tap = (card: ComponentCardState, kind: string) => TEN_FRAME_COMPONENT.tap!(card.args, card.frame, { kind, place: 0 });
  const card = call("math/ten_frame@1", { first: 7 });
  assert.deepEqual(tap(card, "empty"), { path: "first", value: 8 });
  assert.deepEqual(tap(card, "counter"), { path: "crossed", value: 1 });
  const two = call("math/ten_frame@1", { first: 7, second: 3, crossed: 2 });
  assert.deepEqual(tap(two, "empty"), { path: "second", value: 4 });
  assert.deepEqual(tap(two, "counter"), { path: "crossed", value: 3 });
  assert.deepEqual(tap(two, "crossed"), { path: "crossed", value: 1 });
  // At 20 the tap's change is past the control's limits, so the runtime leaves it alone.
  for (const [args, path] of [[{ first: 20 }, "first"], [{ first: 20, second: 20 }, "second"], [{ first: 20, frame_size: "5" }, "first"]] as const) {
    const full = call("math/ten_frame@1", args as unknown as JsonObject);
    const change = tap(full, "empty")!;
    assert.equal(change.path, path);
    assert.equal(learnerCanSet(TEN_FRAME_COMPONENT, full, change.path, change.value), false);
  }
  // Every counter crossed out: one more is past the limit; none crossed: one fewer is too.
  const all = call("math/ten_frame@1", { first: 3, crossed: 3 });
  assert.equal(learnerCanSet(TEN_FRAME_COMPONENT, all, "crossed", tap(all, "counter")!.value), false);
  assert.equal(learnerCanSet(TEN_FRAME_COMPONENT, card, "crossed", tap(card, "crossed")!.value), false);
  // A lowered count below crossed: a crossed-out counter's tap counts from what is drawn.
  const lowered = applyLearnerSet(TEN_FRAME_COMPONENT, call("math/ten_frame@1", { first: 9, crossed: 6 }), "first", 4, failing);
  assert.deepEqual(tap(lowered, "crossed"), { path: "crossed", value: 3 });
  assert.equal(tap(card, "other"), undefined);
});

test("ten frame: its facts are the total, what is left and what makes the next ten, from the lesson's values, as the card writes them", () => {
  const card = call("math/ten_frame@1", { first: 8, second: 5, crossed: 4 });
  assert.deepEqual(componentCardFacts(card).map(({ name, value, text }) => ({ name, value, text })), [
    { name: "total", value: 13, text: "13" }, { name: "left", value: 9, text: "9" }, { name: "to_ten", value: 7, text: "7" },
  ]);
  // Present with show_count off; the learner's values never change them.
  const moved = applyLearnerSet(TEN_FRAME_COMPONENT, card, "first", 1, failing);
  assert.deepEqual(componentCardFacts(moved), componentCardFacts(card));
  assert.equal(componentCardFacts(call("math/ten_frame@1", { first: 10 }))[2]!.value, 0);
  assert.equal(componentCardFacts(call("math/ten_frame@1", { first: 4, crossed: 9 }))[1]!.value, 0);
  // Each text is the card's own count text.
  const picture = tenFrame(card);
  assert.equal(componentCardFacts(card)[0]!.text, countText(picture.counts.total));
  assert.equal(componentCardFacts(card)[1]!.text, countText(picture.counts.left));
});

// --- Part-whole ---

const partWhole = (card: ComponentCardState) => card.derived as unknown as PartWholePicture;

/** The whole is always the parts' sum; a part larger than the whole is stated, never a negative. */
function checkPartWhole(picture: PartWholePicture, at: string): void {
  const values = picture.parts.map((part) => part.value);
  if (picture.too_big) {
    assert.equal(picture.parts[1]!.value, null, `${at}: no number in the missing slot`);
    assert.ok(picture.parts[0]!.value! > picture.whole.value!, `${at}: the part is larger`);
    assert.deepEqual(picture.equations, [], `${at}: no facts`);
  } else {
    assert.equal(values.reduce((sum, value) => sum! + value!, 0), picture.whole.value, `${at}: the whole is the sum`);
    assert.ok(values.every((value) => value! >= 0), `${at}: never a negative`);
    assert.equal(picture.equations.length, picture.parts.length === 2 ? 4 : 1, `${at}: four facts with two parts, one sum with three`);
    for (const equation of picture.equations) {
      const text = equationText(equation);
      const [left, right] = text.split(" = ");
      // eslint-disable-next-line no-new-func
      assert.equal(Function(`return ${left!.replace(/−/g, "-")}`)(), Number(right), `${at}: ${text}`);
    }
  }
  assert.equal(picture.parts.filter((part) => part.unknown).length + (picture.whole.unknown ? 1 : 0), 1, `${at}: one number to find`);
  const plan = planCounters(picture);
  assert.equal(plan.picture, "part_whole");
}

test("part-whole: two and three parts, zeros, 10,000 parts, whole and part equal, a part larger; reveal and facts; every learner value", () => {
  let reached = 0;
  const partSets = [[6, 4], [0, 0], [0, 7], [10000, 10000], [10000, 10000, 10000], [3, 4, 5], [0, 0, 0], [40, 7], [200, 50]];
  for (const parts of partSets) {
    for (const flags of [0, 1, 2, 3]) {
      const card = call("math/part_whole@1", { given: "parts", parts: parts.map((value) => ({ value })), reveal: Boolean(flags & 1), show_facts: Boolean(flags & 2) });
      const picture = partWhole(card);
      checkPartWhole(picture, `parts ${parts}`);
      assert.equal(picture.whole.unknown, true);
      reached += learnerReach(PART_WHOLE_COMPONENT, card, (moved, at) => checkPartWhole(partWhole(moved), at), ["whole", "part"]);
    }
  }
  for (const [whole, part] of [[10, 6], [10, 10], [0, 0], [10000, 1], [6, 10], [0, 10000]]) {
    for (const flags of [0, 1, 2, 3]) {
      const card = call("math/part_whole@1", { given: "whole_and_part", whole: whole!, part: part!, reveal: Boolean(flags & 1), show_facts: Boolean(flags & 2) });
      const picture = partWhole(card);
      checkPartWhole(picture, `whole ${whole} part ${part}`);
      // A part larger than the whole, set by the lesson: stated, never refused; the question's facts are as written.
      assert.equal(picture.too_big, part! > whole!);
      assert.equal(picture.whole.value, whole);
      assert.equal(picture.parts[0]!.value, part);
      reached += learnerReach(PART_WHOLE_COMPONENT, card, (moved, at) => checkPartWhole(partWhole(moved), at), ["parts"]);
    }
  }
  // Reached by the learner: the part above the whole.
  const card = call("math/part_whole@1", { given: "whole_and_part", whole: 10, part: 6 });
  const over = applyLearnerSet(PART_WHOLE_COMPONENT, card, "part", 20, failing);
  assert.equal(partWhole(over).too_big, true);
  assert.ok(reached > 200, `${reached} learner states`);
});

test("part-whole: the sliders reach twice the lesson's largest number, rounded, at least 10, in steps that hold every lesson number", () => {
  assert.deepEqual(planPartWholeFrame([40, 7]), { max: 80, step: 1 });
  assert.deepEqual(planPartWholeFrame([200, 50]), { max: 400, step: 10 });
  assert.deepEqual(planPartWholeFrame([6, 4]), { max: 20, step: 1 });
  assert.deepEqual(planPartWholeFrame([3, 1]), { max: 10, step: 1 });
  assert.deepEqual(planPartWholeFrame([0, 0]), { max: 10, step: 1 });
  // Never past the numbers' allowed maximum, 10,000 (review of #164): 7000 and 3000 reach 10,000, not 20,000; a lesson's
  // 10,000 is the end and on a step.
  assert.deepEqual(planPartWholeFrame([10000, 10000, 10000]), { max: 10000, step: 10000 });
  assert.deepEqual(planPartWholeFrame([10000, 3000, 7000]), { max: 10000, step: 1000 });
  assert.deepEqual(planPartWholeFrame([7000, 3000]), { max: 10000, step: 1000 });
  assert.deepEqual(planPartWholeFrame([5001, 4999]), { max: 10000, step: 1 });
  assert.deepEqual(planPartWholeFrame([4000, 1000]), { max: 8000, step: 1000 });
  assert.deepEqual(planPartWholeFrame([47, 40, 7]), { max: 100, step: 1 });
  assert.deepEqual(planPartWholeFrame([300, 600]), { max: 2000, step: 100 });
  // Every lesson number is on a step, so the learner can reach it again.
  const card = call("math/part_whole@1", { given: "parts", parts: [{ value: 200 }, { value: 50 }] });
  const limits = parameterLimits(PART_WHOLE_COMPONENT, card, "parts.r1.value");
  assert.deepEqual(limits, { type: "number", min: 0, max: 400, step: 10 });
  assert.ok(learnerCanSet(PART_WHOLE_COMPONENT, card, "parts.r2.value", 50));
  assert.equal(learnerCanSet(PART_WHOLE_COMPONENT, card, "parts.r2.value", 50.5), false, "a whole number stays whole");
  // A lesson's finer number makes the step finer and the reach wider, recorded; never coarser or narrower.
  const set = planLessonSet(PART_WHOLE_COMPONENT, card, "parts.r2.value", 1234, failing).card;
  assert.deepEqual(set.frame, { max: 3000, step: 1 });
  assert.deepEqual(set.settled, [{ field: "reach", from: { max: 400, step: 10 }, to: { max: 3000, step: 1 }, reason: "a number the lesson set lies past the sliders' reach or between their steps" }]);
  const back = planLessonSet(PART_WHOLE_COMPONENT, set, "parts.r2.value", 50, failing).card;
  assert.deepEqual(back.frame, { max: 3000, step: 1 });
});

test("part-whole: required_when — each given needs its own set; the other set's fields are refused, at the call and by a set", () => {
  const check = (args: JsonObject) => checkComponentArgs(PART_WHOLE_COMPONENT, args, "args", failing);
  assert.throws(() => check({ given: "parts" }), /'parts' is required when given is parts/);
  assert.throws(() => check({ given: "whole_and_part", whole: 10 }), /'part' is required when given is whole_and_part/);
  assert.throws(() => check({ given: "whole_and_part", part: 6 }), /'whole' is required when given is whole_and_part/);
  assert.throws(() => check({ given: "parts", parts: [{ value: 6 }, { value: 4 }], whole: 10 }), /'whole' is written only when given is whole_and_part/);
  assert.throws(() => check({ given: "whole_and_part", whole: 10, part: 6, parts: [{ value: 6 }, { value: 4 }] }), /'parts' is written only when given is parts/);
  assert.throws(() => check({ parts: [{ value: 6 }, { value: 4 }] }), /'given' is required/);
  assert.ok(check({ given: "parts", parts: [{ value: 6 }, { value: 4 }] }));
  assert.ok(check({ given: "whole_and_part", whole: 10, part: 6 }));
  const parts = call("math/part_whole@1", { given: "parts", parts: [{ value: 6 }, { value: 4 }] });
  assert.throws(() => planLessonSet(PART_WHOLE_COMPONENT, parts, "whole", 10, failing), /'whole' is written only when given is whole_and_part/);
  assert.equal(learnerCanSet(PART_WHOLE_COMPONENT, parts, "whole", 10), false);
  const given = call("math/part_whole@1", { given: "whole_and_part", whole: 10, part: 6 });
  assert.throws(() => planLessonSet(PART_WHOLE_COMPONENT, given, "parts.r1.value", 3, failing), /No row 'r1'|written only when given is parts/);
  assert.ok(planLessonSet(PART_WHOLE_COMPONENT, given, "part", 3, failing));
});

test("part-whole: its facts are the worked-out number and the related facts, from the lesson's values, with reveal off", () => {
  const parts = call("math/part_whole@1", { given: "parts", parts: [{ value: 6 }, { value: 4 }] });
  assert.deepEqual(componentCardFacts(parts).map(({ name, value, text }) => ({ name, value, text })), [
    { name: "whole", value: 10, text: "10" },
    { name: "facts", value: "6 + 4 = 10; 4 + 6 = 10; 10 − 6 = 4; 10 − 4 = 6", text: "6 + 4 = 10; 4 + 6 = 10; 10 − 6 = 4; 10 − 4 = 6" },
  ]);
  const given = call("math/part_whole@1", { given: "whole_and_part", whole: 47, part: 40 });
  assert.deepEqual(componentCardFacts(given)[0], { name: "missing_part", value: 7, text: "7", meaning: "the other part: the whole less the given part" });
  const three = call("math/part_whole@1", { given: "parts", parts: [{ value: 3 }, { value: 4 }, { value: 5 }] });
  assert.equal(componentCardFacts(three)[1]!.text, "3 + 4 + 5 = 12");
  const big = call("math/part_whole@1", { given: "whole_and_part", whole: 6, part: 10 });
  assert.deepEqual(componentCardFacts(big).map(({ value, text }) => [value, text]), [[null, ""], [null, ""]]);
  // The learner's values never change them.
  assert.deepEqual(componentCardFacts(applyLearnerSet(PART_WHOLE_COMPONENT, given, "part", 3, failing)), componentCardFacts(given));
});

// --- Equal groups ---

const groups = (card: ComponentCardState) => card.derived as unknown as EqualGroupsPicture;

function checkEqualGroups(picture: EqualGroupsPicture, args: { groups: number; size: number; shown: number; turned: boolean }, at: string): void {
  const plan = planCounters(picture) as EqualGroupsPlan;
  const drawn = plan.counters.reduce((sum, group) => sum + group.length, 0);
  assert.equal(drawn, picture.product.total, `${at}: the multiplication is the counters drawn`);
  assert.equal(picture.product.total, picture.groups * picture.per, `${at}: groups × per`);
  assert.equal(plan.counters.length, picture.groups, `${at}: every group drawn has its place`);
  assert.ok(plan.counters.every((group) => group.length === picture.per), `${at}: equal groups`);
  if (picture.layout === "rings") assert.equal(plan.rings.length, picture.groups);
  assert.deepEqual(picture.totals, Array.from({ length: picture.groups }, (_, index) => (index + 1) * picture.per), `${at}: running totals`);
  const shown = Math.min(args.shown, args.groups);
  // Never more groups drawn than exist; turned is the same counters.
  assert.equal(picture.product.total, shown * args.size, `${at}: turned or not, the counters of the groups shown`);
  assert.deepEqual([picture.groups, picture.per], args.turned ? [args.size, shown] : [shown, args.size], `${at}: turned swaps groups and size`);
  assert.equal(picture.zero, args.groups === 0 || args.size === 0, `${at}: the zero pictures write their count`);
  for (const group of plan.counters) for (const each of group) {
    assert.ok(each.x - each.r >= plan.box.x - 1e-6 && each.x + each.r <= plan.box.x + plan.box.width + 1e-6, `${at}: inside`);
    assert.ok(each.y - each.r >= plan.box.y - 1e-6 && each.y + each.r <= plan.box.y + plan.box.height + 1e-6, `${at}: inside`);
  }
}

test("equal groups: 0 × n, n × 0, 1 × n, 10 × 12; rings and array; turned; shown 0 to groups; every learner value", () => {
  let reached = 0;
  for (const [g, s] of [[0, 4], [4, 0], [0, 0], [1, 5], [5, 1], [3, 4], [10, 12], [7, 9]]) {
    for (const layout of ["rings", "array"]) {
      for (const turned of [false, true]) {
        for (const shown of [undefined, 0, 1, g, g! + 1, 10].filter((value) => value === undefined || value <= 10)) {
          const args: JsonObject = { groups: g!, size: s!, layout, turned, show_total: true, ...(shown === undefined ? {} : { shown }) };
          const card = call("math/equal_groups@1", args);
          checkEqualGroups(groups(card), { groups: g!, size: s!, shown: shown ?? g!, turned }, JSON.stringify(args));
          // A lesson's shown past the groups is settled with a record; within, none.
          if ((shown ?? 0) > g!) assert.deepEqual(card.settled, [{ field: "bounds", from: {}, to: { shown: { written: shown, drawn: g } }, reason: "more groups shown than there are: every group is drawn" }]);
          else assert.equal(card.settled, undefined);
          if (shown === undefined || shown === 1) {
            reached += learnerReach(EQUAL_GROUPS_COMPONENT, card, (moved, at) => {
              const a = moved.args;
              checkEqualGroups(groups(moved), { groups: Number(a.groups), size: Number(a.size), shown: a.shown === undefined ? Number(a.groups) : Number(a.shown), turned: a.turned === true }, at);
            });
          }
        }
      }
    }
  }
  assert.ok(reached > 300, `${reached} learner states`);
});

test("equal groups: shown from 0 to groups, then groups lowered below shown, draws only the groups there are", () => {
  let card = call("math/equal_groups@1", { groups: 5, size: 3, shown: 0, show_total: true });
  for (let shown = 0; shown <= 5; shown += 1) {
    card = applyLearnerSet(EQUAL_GROUPS_COMPONENT, card, "shown", shown, failing);
    assert.equal(groups(card).product.total, shown * 3);
  }
  const lowered = applyLearnerSet(EQUAL_GROUPS_COMPONENT, card, "groups", 2, failing);
  assert.deepEqual(groups(lowered).product, { groups: 2, per: 3, total: 6 });
  assert.equal(lowered.args.shown, 2, "shown settled to the groups there are");
  assert.deepEqual(lowered.settled, [{ field: "shown", from: { shown: 5 }, to: { shown: 2 }, reason: "fewer groups than were shown: every group is shown" }]);
  assert.deepEqual(parameterLimits(EQUAL_GROUPS_COMPONENT, lowered, "shown"), { type: "integer", min: 0, max: 2 });
  // Turned keeps the total: 3 groups of 4 and 4 groups of 3.
  const plain = groups(call("math/equal_groups@1", { groups: 3, size: 4 }));
  const turned = groups(call("math/equal_groups@1", { groups: 3, size: 4, turned: true }));
  assert.deepEqual([plain.product, turned.product], [{ groups: 3, per: 4, total: 12 }, { groups: 4, per: 3, total: 12 }]);
  // Turned while two of the three groups are drawn: the same 8 counters, as 4 groups of 2 (the drawn array turned).
  assert.deepEqual(groups(call("math/equal_groups@1", { groups: 3, size: 4, shown: 2, turned: true })).product, { groups: 4, per: 2, total: 8 });
});

test("equal groups: the card keeps its size and a group drawn keeps its place as the next appears", () => {
  const card = call("math/equal_groups@1", { groups: 4, size: 6, shown: 1 });
  const first = (planCounters(groups(card)) as EqualGroupsPlan).counters[0];
  const more = applyLearnerSet(EQUAL_GROUPS_COMPONENT, card, "shown", 4, failing);
  assert.deepEqual((planCounters(groups(more)) as EqualGroupsPlan).counters[0], first);
  assert.equal(sizeOf(more), sizeOf(card));
});

test("equal groups: its facts are the total and the groups drawn, from the lesson's values", () => {
  const card = call("math/equal_groups@1", { groups: 3, size: 4, shown: 2 });
  assert.deepEqual(componentCardFacts(card).map(({ name, value, text }) => ({ name, value, text })), [
    { name: "total", value: 12, text: "12" }, { name: "drawn_groups", value: 2, text: "2" },
  ]);
  assert.deepEqual(componentCardFacts(applyLearnerSet(EQUAL_GROUPS_COMPONENT, card, "size", 9, failing)), componentCardFacts(card));
  assert.equal(componentCardFacts(call("math/equal_groups@1", { groups: 3, size: 4, shown: 7 }))[1]!.value, 3);
});

// --- Sharing ---

const share = (card: ComponentCardState) => card.derived as unknown as SharePicture;

function checkShare(picture: SharePicture, at: string): void {
  assert.equal(picture.groups * picture.per + picture.left_over, picture.total, `${at}: groups × size + left over = total`);
  assert.ok(picture.left_over < (picture.by === "groups" ? Math.max(1, picture.groups) : picture.per) || picture.groups === 0 || picture.per === 0, `${at}: the left over is fewer than a group`);
  assert.equal(picture.in_groups.reduce((sum, count) => sum + count, 0) + picture.aside + picture.pile, picture.total, `${at}: every counter is somewhere`);
  assert.ok(picture.in_groups.every((count) => count <= picture.per), `${at}: no group past its size`);
  assert.ok(picture.aside <= picture.left_over, `${at}: the aside is the left over`);
  assert.ok(picture.marked <= picture.groups, `${at}: marked never exceeds the groups`);
  // Dealing order follows `by`: round robin (no group two ahead of another) or group after group.
  if (picture.by === "groups") assert.ok(Math.max(0, ...picture.in_groups) - Math.min(picture.per, ...picture.in_groups) <= 1, `${at}: dealt one to each in turn`);
  else picture.in_groups.forEach((count, index) => { if (index && count > 0) assert.equal(picture.in_groups[index - 1], picture.per, `${at}: group after group`); });
  const plan = planCounters(picture) as SharePlan;
  assert.equal(plan.pileCounters.length, picture.pile, `${at}: the pile drawn`);
  assert.equal(plan.asideCounters.length, picture.aside, `${at}: the aside drawn`);
  assert.deepEqual(plan.counters.map((group) => group.length), picture.in_groups, `${at}: each group drawn`);
  assert.equal(plan.rings.length, picture.groups, `${at}: a ring per group`);
  // Up to 20 groups in one row; past 20, several.
  const rows = new Set(plan.rings.map((ring) => Math.round(ring.y))).size;
  assert.equal(rows, picture.groups === 0 ? 0 : Math.ceil(picture.groups / 20), `${at}: rows of rings`);
  const { division } = picture;
  assert.equal(division.divisor * division.quotient + division.remainder, picture.total, `${at}: the division`);
  assert.equal(division.remainder, picture.left_over, `${at}: the remainder is the left over`);
}

test("sharing: total 0, total smaller than the count, exact and with a remainder, 144 in groups of 1; dealt and marked both ways; every learner value", () => {
  let reached = 0;
  for (const by of ["groups", "group_size"]) {
    for (const [total, count] of [[0, 3], [2, 3], [12, 3], [13, 4], [144, 1], [144, 12], [7, 12], [1, 1]]) {
      const groupsOf = shareSplit(total!, by as "groups", count!).groups;
      for (const dealt of [undefined, 0, 1, Math.floor(total! / 2), total!, total! + 5].filter((value) => value === undefined || value <= 144)) {
        for (const marked of [undefined, 0, 1, groupsOf, groupsOf + 1].filter((value) => value === undefined || value <= 144)) {
          const args: JsonObject = { total: total!, by, count: count!, reveal: true, ...(dealt === undefined ? {} : { dealt }), ...(marked === undefined ? {} : { marked }) };
          const card = call("math/share@1", args);
          checkShare(share(card), JSON.stringify(args));
          const records = (card.settled ?? []).map((record) => Object.keys(record.to)[0]);
          // Dealt a whole group at a time, `dealt` settles to whole groups (review of #164); one at a time, past the
          // total it is drawn as all (§6).
          const onGroups = dealt === undefined || by === "groups" ? dealt : Math.min(Math.floor(dealt / count!), groupsOf) * count!;
          if (dealt !== undefined) assert.equal(card.args.dealt, onGroups, JSON.stringify(args));
          assert.deepEqual(records, [...((by === "groups" ? (dealt ?? 0) > total! : onGroups !== dealt) ? ["dealt"] : []), ...((marked ?? 0) > groupsOf ? ["marked"] : [])], JSON.stringify(args));
          if (dealt === undefined && (marked === undefined || marked === 1)) {
            reached += learnerReach(SHARE_COMPONENT, card, (moved, at) => checkShare(share(moved), at));
          }
        }
      }
    }
  }
  assert.ok(reached > 150, `${reached} learner states`);
});

test("sharing: §6's rows — a total smaller than the groups or a group, more marked or dealt than there are — are settled, never refused", () => {
  assert.deepEqual([share(call("math/share@1", { total: 2, by: "groups", count: 3 }))].map(({ groups, per, left_over }) => ({ groups, per, left_over })), [{ groups: 3, per: 0, left_over: 2 }]);
  assert.deepEqual([share(call("math/share@1", { total: 2, by: "group_size", count: 3 }))].map(({ groups, per, left_over }) => ({ groups, per, left_over })), [{ groups: 0, per: 3, left_over: 2 }]);
  const marked = call("math/share@1", { total: 12, by: "groups", count: 3, marked: 5 });
  assert.equal(share(marked).marked, 3);
  assert.deepEqual(marked.settled, [{ field: "bounds", from: {}, to: { marked: { written: 5, drawn: 3 } }, reason: "more groups shaded than there are: every group is shaded" }]);
  const dealt = call("math/share@1", { total: 12, by: "groups", count: 3, dealt: 20 });
  assert.equal(share(dealt).dealt, 12);
  assert.deepEqual(dealt.settled, [{ field: "bounds", from: {}, to: { dealt: { written: 20, drawn: 12 } }, reason: "more dealt than the total: every counter is placed" }]);
  // Dealing one at a time and a group at a time.
  assert.deepEqual(shareDealing({ groups: 3, per: 4, left_over: 1 }, "groups", 7), { in_groups: [3, 2, 2], aside: 0 });
  assert.deepEqual(shareDealing({ groups: 3, per: 4, left_over: 1 }, "groups", 13), { in_groups: [4, 4, 4], aside: 1 });
  // A whole group at a time: once every whole group is made, what cannot make another is set apart.
  assert.deepEqual(shareDealing({ groups: 3, per: 4, left_over: 2 }, "group_size", 8), { in_groups: [4, 4, 0], aside: 0 });
  assert.deepEqual(shareDealing({ groups: 3, per: 4, left_over: 2 }, "group_size", 12), { in_groups: [4, 4, 4], aside: 2 });
  assert.deepEqual(shareDealing({ groups: 3, per: 4, left_over: 2 }, "group_size", 14), { in_groups: [4, 4, 4], aside: 2 });
  // The learner changes total or count after dealing: the dealt counters are redrawn truthfully, and a value past a
  // bound the change lowered is settled to it (review of #164).
  const card = call("math/share@1", { total: 13, by: "groups", count: 4, dealt: 10, marked: 4 });
  const expected: Record<string, string[]> = { "total 3": ["dealt"], "total 144": [], "count 1": ["marked"], "count 12": [] };
  for (const [path, value] of [["total", 3], ["total", 144], ["count", 1], ["count", 12]] as const) {
    const moved = applyLearnerSet(SHARE_COMPONENT, card, path, value, failing);
    checkShare(share(moved), `${path} ${value}`);
    assert.deepEqual((moved.settled ?? []).map((record) => record.field), expected[`${path} ${value}`], `${path} ${value}`);
  }
});

test("sharing: dealt a whole group at a time, dealt is on whole groups — the control steps by a group, a value between settles down, recorded", () => {
  // The D2 rows: 14 in groups of 4, dealt 5 is one group (never [4, 1, 0]); 9 is two; 12 every group, the 2 left over
  // set apart; 14 (all) the same picture as 12; one at a time is unchanged.
  const at = (dealt: number) => call("math/share@1", { total: 14, by: "group_size", count: 4, dealt });
  assert.deepEqual([5, 9, 12, 14].map((dealt) => [at(dealt).args.dealt, share(at(dealt)).in_groups, share(at(dealt)).aside, share(at(dealt)).pile]),
    [[4, [4, 0, 0], 0, 10], [8, [4, 4, 0], 0, 6], [12, [4, 4, 4], 2, 0], [12, [4, 4, 4], 2, 0]]);
  assert.deepEqual(at(5).settled, [{ field: "dealt", from: { dealt: 5 }, to: { dealt: 4 }, reason: "dealt a whole group at a time: settled to the whole groups below" }]);
  assert.equal(at(8).settled, undefined, "on a whole group: nothing settled");
  const unset = call("math/share@1", { total: 14, by: "group_size", count: 4 });
  assert.deepEqual([share(unset).in_groups, share(unset).aside, share(unset).pile], [[4, 4, 4], 2, 0]);
  assert.deepEqual(parameterLimits(SHARE_COMPONENT, unset, "dealt"), { type: "number", min: 0, max: 12, step: 4 });
  assert.deepEqual(parameterLimits(SHARE_COMPONENT, call("math/share@1", { total: 14, by: "groups", count: 4 }), "dealt"), { type: "integer", min: 0, max: 14 });
  assert.deepEqual(share(call("math/share@1", { total: 14, by: "groups", count: 4, dealt: 5 })).in_groups, [2, 1, 1, 1], "one at a time as before");
  // The learner's value between steps (a host sends one) settles down too; changing the group's size re-settles it.
  const learner = applyLearnerSet(SHARE_COMPONENT, at(8), "dealt", 6, failing);
  assert.equal(learner.args.dealt, 4);
  assert.deepEqual(learner.settled?.map((record) => record.field), ["dealt"]);
  const resized = applyLearnerSet(SHARE_COMPONENT, at(8), "count", 3, failing);
  assert.equal(resized.args.dealt, 6);
  // A lesson's set between steps settles the same way, recorded.
  const set = planLessonSet(SHARE_COMPONENT, at(8), "dealt", 11, failing).card;
  assert.deepEqual([set.args.dealt, set.lesson_args.dealt, set.settled?.at(-1)?.field], [8, 8, "dealt"]);
});

test("a value past a bound a change lowers is settled to it in the same change — by the learner, the lesson and a tap — and raising the bound does not restore it", () => {
  const cases: Array<[ComponentDefinition, JsonObject, string, number, string, number, number]> = [
    // component, call, bound, lowered to, dependent, settled to, raised back to
    [TEN_FRAME_COMPONENT, { first: 8, crossed: 5 }, "first", 3, "crossed", 3, 8],
    [EQUAL_GROUPS_COMPONENT, { groups: 5, size: 3, shown: 4 }, "groups", 2, "shown", 2, 5],
    [SHARE_COMPONENT, { total: 12, by: "groups", count: 3, dealt: 10 }, "total", 6, "dealt", 6, 12],
    [SHARE_COMPONENT, { total: 12, by: "group_size", count: 2, marked: 5 }, "total", 6, "marked", 3, 12],
  ];
  for (const [definition, args, bound, lowered, dependent, settled, raised] of cases) {
    const card = callComponent({ component: `${definition.id}@1`, args }, "content", failing);
    const at = `${definition.id} ${bound} ${lowered}`;
    // The learner.
    const learner = applyLearnerSet(definition, card, bound, lowered, failing);
    assert.equal(learner.args[dependent], settled, `${at}: learner`);
    assert.deepEqual(learner.settled?.at(-1), { field: dependent, from: { [dependent]: args[dependent]! }, to: { [dependent]: settled }, reason: learner.settled!.at(-1)!.reason }, `${at}: recorded`);
    assert.ok(learner.moved.includes(dependent), `${at}: the learner's`);
    const limits = parameterLimits(definition, learner, dependent) as { max: number };
    assert.ok((learner.args[dependent] as number) <= limits.max, `${at}: the control within its range`);
    assert.equal(applyLearnerSet(definition, learner, bound, raised, failing).args[dependent], settled, `${at}: raising the bound back keeps it`);
    // The lesson.
    const lesson = planLessonSet(definition, card, bound, lowered, failing).card;
    assert.equal(lesson.args[dependent], settled, `${at}: lesson`);
    assert.equal(lesson.lesson_args[dependent], settled, `${at}: the lesson's own value too`);
    assert.equal(lesson.settled?.at(-1)?.field, dependent, `${at}: recorded`);
    assert.equal(planLessonSet(definition, lesson, bound, raised, failing).card.args[dependent], settled, `${at}: the lesson raising it back keeps it`);
  }
  // A tap after the learner lowered the count: the next counter added is not crossed out already.
  const card = call("math/ten_frame@1", { first: 8, crossed: 5 });
  const lowered = applyLearnerSet(TEN_FRAME_COMPONENT, card, "first", 3, failing);
  const tap = TEN_FRAME_COMPONENT.tap!(lowered.args, lowered.frame, { kind: "empty", place: 3 })!;
  const tapped = applyLearnerSet(TEN_FRAME_COMPONENT, lowered, tap.path, tap.value, failing);
  assert.deepEqual(tenFrame(tapped).counts, { first: 4, second: 0, total: 4, crossed: 3, left: 1 });
  // A tap that lowers a count is not possible (a tap adds a counter or crosses one out); its change goes the same way.
});

test("sharing: its facts are the worked-out number, the left over and the shaded fraction, from the lesson's values", () => {
  const facts = (args: JsonObject) => componentCardFacts(call("math/share@1", args)).map(({ name, value, text }) => ({ name, value, text }));
  assert.deepEqual(facts({ total: 13, by: "groups", count: 4 }), [{ name: "per_group", value: 3, text: "3" }, { name: "left_over", value: 1, text: "1" }]);
  assert.deepEqual(facts({ total: 12, by: "group_size", count: 4, marked: 2 }), [
    { name: "groups", value: 3, text: "3" }, { name: "left_over", value: 0, text: "0" }, { name: "marked_fraction", value: "2/3", text: "2/3" },
  ]);
  assert.deepEqual(facts({ total: 2, by: "group_size", count: 3, marked: 1 })[2], { name: "marked_fraction", value: null, text: "" });
  // Present with reveal off and nothing dealt.
  assert.equal(facts({ total: 12, by: "groups", count: 3, dealt: 0 })[0]!.value, 4);
});

// --- Every component ---

const COMPONENTS = [TEN_FRAME_COMPONENT, PART_WHOLE_COMPONENT, EQUAL_GROUPS_COMPONENT, SHARE_COMPONENT];

test("values outside `allowed` are refused at the call, as every route B component's are (§6)", () => {
  const refused: Array<[string, JsonObject, RegExp]> = [
    ["math/ten_frame@1", { first: 25 }, /at most 20/], ["math/ten_frame@1", { first: -1 }, /at least 0/], ["math/ten_frame@1", { first: 3, crossed: 41 }, /at most 40/],
    ["math/ten_frame@1", { first: 2.5 }, /whole number/], ["math/ten_frame@1", { first: 3, frame_size: 10 as unknown as string }, /one of 5, 10/], ["math/ten_frame@1", {}, /'first' is required/],
    ["math/part_whole@1", { given: "parts", parts: [{ value: 6 }] }, /2 to 3 rows/], ["math/part_whole@1", { given: "parts", parts: [1, 2, 3, 4].map((value) => ({ value })) }, /2 to 3 rows/],
    ["math/part_whole@1", { given: "whole_and_part", whole: 10001, part: 1 }, /at most 10000/], ["math/part_whole@1", { given: "whole_and_part", whole: 10, part: -6 }, /at least 0/],
    ["math/equal_groups@1", { groups: 11, size: 2 }, /at most 10/], ["math/equal_groups@1", { groups: -1, size: 2 }, /at least 0/], ["math/equal_groups@1", { groups: 2, size: 13 }, /at most 12/],
    ["math/equal_groups@1", { groups: 2 }, /'size' is required/],
    ["math/share@1", { total: 200, by: "groups", count: 3 }, /at most 144/], ["math/share@1", { total: 12, by: "groups", count: 0 }, /at least 1/],
    ["math/share@1", { total: 12, count: 3 }, /'by' is required/], ["math/share@1", { total: 12, by: "groups", count: 3, marked: 145 }, /at most 144/],
  ];
  for (const [component, args, reason] of refused) assert.throws(() => call(component, args), reason, `${component} ${JSON.stringify(args)}`);
});

test("every adjustable parameter has words for its control, and the component's meaning and labels are its own", () => {
  for (const definition of COMPONENTS) {
    assert.equal(definition.plugin.version, "0.19.0");
    for (const parameter of definition.signature) {
      if (parameter.type !== "rows" && parameter.access === "adjustable") assert.ok(definition.labels?.[parameter.name], `${definition.id} ${parameter.name}`);
    }
    assert.equal(definition.valid({}), true, "everything within allowed is drawn");
  }
  // Only part_whole uses required_when (§2).
  assert.deepEqual(COMPONENTS.flatMap((definition) => definition.signature.filter((parameter) => parameter.required_when).map((parameter) => `${definition.id}.${parameter.name}`)),
    ["math/part_whole.parts", "math/part_whole.whole", "math/part_whole.part"]);
});
