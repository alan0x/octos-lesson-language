// The balance as a component (decision 0042 §6): its truth table (spec D2) over every question and every row of §9 that
// concerns the balance: each draws inside the card; the solution is exact (whole, fraction, none, every value, below 0);
// the buttons appear only when legal and only on solve, and every sequence of them (and every slider value) keeps the
// card's size and frame; values inside are settled with a record, never refused; only unreadable or out-of-range
// numbers are refused, with words that say how to write them; the facts read the lesson's values as the card writes them.
import test from "node:test";
import assert from "node:assert/strict";
import {
  adjustableAddresses, applyLearnerSet, callComponent, componentCardFacts, learnerCanSet, parameterLimits,
  type ComponentCardState, type JsonObject,
} from "../../core/src/index.js";
import {
  BALANCE_COMPONENT, BALANCE_ORDER, BALANCE_PILE, BALANCE_WORDS, balanceAnswer, balanceSolution, planCounters, recoverExact, renderCounters,
  type BalancePicture, type BalancePlan, type CountersPicture,
} from "../src/index.js";

const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
/** The learner's Steps control (§20) moved to step k. */
const stepTo = (card: ComponentCardState, k: number) => applyLearnerSet(BALANCE_COMPONENT, card, "step", k, failing);
// The six counts are required (owner 2026-12-12); a test that leaves one out means the old default (0, or 1 group).
const COUNTS: JsonObject = { left_boxes: 0, left_units: 0, left_groups: 1, right_boxes: 0, right_units: 0, right_groups: 1 };
const withCounts = (args: JsonObject): JsonObject => ({ ...COUNTS, ...args });
const call = (args: JsonObject) => callComponent({ component: "math/balance@1", args: withCounts(args) }, "content", failing);
const pictureOf = (card: ComponentCardState) => card.derived as unknown as BalancePicture;
const planOf = (card: ComponentCardState) => planCounters(card.derived as unknown as CountersPicture) as BalancePlan;
const sizeOf = (card: ComponentCardState) => { const plan = planOf(card); return `${plan.width}×${plan.height}`; };
const factsOf = (card: ComponentCardState) => Object.fromEntries(componentCardFacts(card).map((fact) => [fact.name, fact]));
const reasons = (card: ComponentCardState) => (card.settled ?? []).map((record) => record.reason);
const fill = (source: string, values: Record<string, string | number> = {}) => source.replace(/\{(\w+)\}/g, (token, name: string) => (values[name] == null ? token : String(values[name])));
const answerOf = (card: ComponentCardState) => balanceAnswer(fill, pictureOf(card));
const present = (card: ComponentCardState) => pictureOf(card).pans.map((pan) => [pan.boxes.filter((each) => each.present).length, pan.cubes.filter((each) => each.present).length]);
const tapOn = (card: ComponentCardState, kind: string) => {
  const change = BALANCE_COMPONENT.tap!(card.args, card.frame, { kind, place: 0 });
  if (!change) return undefined;
  assert.ok(learnerCanSet(BALANCE_COMPONENT, card, change.path, change.value), `${kind}: the tap is a change the control may make`);
  return applyLearnerSet(BALANCE_COMPONENT, card, change.path, change.value, failing);
};

/** Every box of the plan inside the card, at the card's size. */
function drawsInside(card: ComponentCardState, at: string): void {
  const plan = planOf(card);
  const inside = (box: { x: number; y: number; width: number; height: number } | undefined, what: string) => {
    if (!box) return;
    assert.ok(box.x >= -0.01 && box.y >= -0.01 && box.x + box.width <= plan.width + 0.01 && box.y + box.height <= plan.height + 0.01, `${at}: ${what} ${JSON.stringify(box)} inside ${plan.width}×${plan.height}`);
  };
  plan.pans.forEach((pan, index) => {
    for (const [name, boxes] of [["box", pan.boxes], ["cube", pan.cubes], ["block", pan.blocks], ["lift", pan.lifts], ["frame", pan.frames]] as const) boxes.forEach((box) => inside(box, `${index} ${name}`));
    // A lifting weight in a group stays inside its frame (§20).
    pan.lifts.forEach((box) => { if (box && pan.frames.length) assert.ok(pan.frames.some((frame) => box.x >= frame.x - 0.01 && box.x + box.width <= frame.x + frame.width + 0.01 && box.y >= frame.y - 0.01 && box.y + box.height <= frame.y + frame.height + 0.01) || box.y + box.height <= Math.min(...pan.frames.map((frame) => frame.y)) + 0.01, `${at}: a lifting weight inside its frame or above the frames`); });
    for (const pile of pan.piles) inside(pile.box, `${index} pile`);
    inside(pan.result, `${index} result`);
    inside(pan.tray, `${index} tray`);
    // The things never reach below the tray or into the buttons' and answer's rows.
    for (const box of [...pan.boxes, ...pan.cubes, ...pan.blocks, ...pan.lifts]) if (box) assert.ok(box.y + box.height <= pan.tray.y + 0.01, `${at}: on the tray`);
  });
  for (const end of plan.ends) assert.ok(end.y < plan.stand.foot.y, `${at}: the beam above the foot`);
  if (plan.taps) for (const box of Object.values(plan.taps)) { inside(box, "tap"); assert.ok(box.y >= plan.stand.foot.y + plan.stand.foot.height, `${at}: the buttons under the balance`); }
  inside(plan.answer, "answer");
}

/**
 * Every value of every control, and every sequence of the buttons (breadth first): the card's size and frame never
 * change, the facts stay the lesson's, and the drawing stays inside. Returns the states reached and the answers seen.
 */
function sweep(card: ComponentCardState, at: string): { states: number; ends: ComponentCardState[] } {
  const size = sizeOf(card), frame = JSON.stringify(card.frame), facts = JSON.stringify(componentCardFacts(card));
  const controls = controlsOf(card);
  const reached: Record<string, number | boolean> = {};
  const check = (moved: ComponentCardState, what: string) => {
    assert.equal(sizeOf(moved), size, `${at} ${what}: the card keeps its size`);
    assert.equal(JSON.stringify(moved.frame), frame, `${at} ${what}: the frame stays`);
    assert.equal(JSON.stringify(componentCardFacts(moved)), facts, `${at} ${what}: the facts read the lesson's values`);
    // The controls are fixed for the lesson (§17 item 34): the same paths and ranges in every state; only whether one
    // can be used now (and its value) changes.
    assert.equal(controlsOf(moved), controls, `${at} ${what}: the controls and their ranges stay`);
    for (const path of ["taken_boxes", "taken_units"]) reached[path] = Math.max(Number(reached[path] ?? 0), Number(moved.args[path] ?? 0));
    if (moved.args.divided === true) reached.divided = true;
    drawsInside(moved, `${at} ${what}`);
  };
  let states = 0;
  for (const address of adjustableAddresses(BALANCE_COMPONENT, card.args)) {
    const limits = parameterLimits(BALANCE_COMPONENT, card, address.path);
    if (!limits) continue;
    const values = limits.type === "number" ? Array.from({ length: Math.round((limits.max - limits.min) / limits.step) + 1 }, (_, k) => limits.min + k * limits.step)
      : limits.type === "integer" ? Array.from({ length: limits.max - limits.min + 1 }, (_, k) => limits.min + k) : limits.type === "boolean" ? [true, false] : [];
    if (limits.type === "number" || limits.type === "integer") assert.ok(limits.max > limits.min, `${at} ${address.path}: no slider with a single value`);
    for (const value of values) { check(applyLearnerSet(BALANCE_COMPONENT, card, address.path, value, failing), `${address.path} = ${value}`); states += 1; }
  }
  // Every sequence of the buttons from every step the learner's Steps control draws (§20), then every slider back down
  // from where it ends.
  const starts = [card];
  const stepLimits = parameterLimits(BALANCE_COMPONENT, card, "step");
  if (stepLimits?.type === "integer") for (let k = stepLimits.min + 1; k <= stepLimits.max; k += 1) starts.push(applyLearnerSet(BALANCE_COMPONENT, card, "step", k, failing));
  const seen = new Map<string, ComponentCardState>(starts.map((start) => [JSON.stringify(start.args), start]));
  const queue = [...starts];
  const ends: ComponentCardState[] = [];
  while (queue.length) {
    const here = queue.shift()!;
    let any = false;
    for (const kind of ["units", "boxes", "divide"]) {
      const next = tapOn(here, kind);
      const taps = pictureOf(here).taps;
      assert.equal(Boolean(next), Boolean(taps && (kind === "divide" ? taps.divide : taps[kind as "units" | "boxes"])), `${at}: the ${kind} button is drawn exactly when it changes something`);
      if (!next) continue;
      any = true;
      check(next, `tap ${kind}`);
      states += 1;
      const key = JSON.stringify(next.args);
      if (!seen.has(key)) { seen.set(key, next); queue.push(next); }
    }
    if (!any) ends.push(here);
    for (const path of ["taken_units", "taken_boxes", "divided"]) {
      const limits = parameterLimits(BALANCE_COMPONENT, here, path);
      if (limits?.type === "boolean") for (const value of [true, false]) { check(applyLearnerSet(BALANCE_COMPONENT, here, path, value, failing), `${path} = ${value}`); states += 1; }
      if (limits?.type !== "integer") continue;
      for (let value = limits.min; value <= limits.max; value += 1) { check(applyLearnerSet(BALANCE_COMPONENT, here, path, value, failing), `${path} back to ${value}`); states += 1; }
    }
  }
  // A control is there only if it is used at some point of the solve, and its range is exactly as far as it goes.
  for (const path of ["taken_boxes", "taken_units"]) {
    const limits = parameterLimits(BALANCE_COMPONENT, card, path);
    assert.equal(limits?.type === "integer" ? limits.max : 0, reached[path] ?? 0, `${at} ${path}: the range is the most the solve reaches`);
  }
  assert.equal(parameterLimits(BALANCE_COMPONENT, card, "divided") !== undefined, reached.divided === true, `${at}: the division's switch only when the solve divides`);
  return { states, ends };
}

/** Each control's path and range, without whether it can be used now. */
function controlsOf(card: ComponentCardState): string {
  return JSON.stringify(adjustableAddresses(BALANCE_COMPONENT, card.args).map((address) => {
    const limits = parameterLimits(BALANCE_COMPONENT, card, address.path);
    if (!limits) return [address.path, null];
    const { disabled: _disabled, ...range } = limits;
    return [address.path, range];
  }));
}

/** The paths of the controls greyed now. */
const disabledOf = (card: ComponentCardState) => adjustableAddresses(BALANCE_COMPONENT, card.args).filter((address) => parameterLimits(BALANCE_COMPONENT, card, address.path)?.disabled === true).map((address) => address.path);

/** The lessons the truth table runs: every question, and the balance rows of §9. */
const CASES: Record<string, JsonObject> = {
  "compare 3 + 4 = 5 + 2": { question: "compare", left_blocks: [{ value: "3" }, { value: "4" }], right_blocks: [{ value: "5" }, { value: "2" }] },
  "compare 7 > 5": { question: "compare", left_units: 7, right_units: 5, reveal: false },
  "compare boxes": { question: "compare", left_boxes: 2, left_units: 1, right_units: 7 },
  "compare things, heavier": { question: "compare", left_blocks: [{ label: "apple" }], right_blocks: [{ label: "pear" }], heavier: "right" },
  "compare things, no heavier": { question: "compare", left_blocks: [{ label: "apple" }], right_blocks: [{ value: "50 g", label: "weight" }], unit: "g" },
  "missing 3 + 4 = □ + 2": { question: "missing", left_blocks: [{ value: "3" }, { value: "4" }], right_boxes: 1, right_units: 2 },
  "missing, two boxes": { question: "missing", left_units: 10, right_boxes: 2 },
  "solve same": { question: "solve", left_boxes: 2, left_units: 3, right_boxes: 2, right_units: 3 },
  "solve none": { question: "solve", left_boxes: 2, left_units: 3, right_boxes: 2, right_units: 5 },
  "solve below 0": { question: "solve", left_boxes: 1, left_units: 7, right_units: 3 },
  "solve 2x + 3 = 8": { question: "solve", left_boxes: 2, left_units: 3, right_units: 8 },
  "solve 2x + 3 = 11": { question: "solve", left_boxes: 2, left_units: 3, right_units: 11, reveal: false },
  "solve 3(x + 2) = 21": { question: "solve", left_groups: 3, left_boxes: 1, left_units: 2, right_units: 21 },
  "solve x + 7 = 3x + 1": { question: "solve", left_boxes: 1, left_units: 7, right_boxes: 3, right_units: 1, letter: "n" },
  "solve x − 3 = 5": { question: "solve", left_boxes: 1, left_units: -3, right_units: 5 },
  // The unknown on the right pan only, and a solution of 0 (owner 2026-12-12: every legal equation stays drawable).
  "solve 11 = 2x + 3": { question: "solve", left_units: 11, right_boxes: 2, right_units: 3 },
  "solve x + 3 = 3": { question: "solve", left_boxes: 1, left_units: 3, right_units: 3 },
  "solve 2(y − 1) = y + 4": { question: "solve", left_groups: 2, left_boxes: 1, left_units: -1, right_boxes: 1, right_units: 4, letter: "y" },
  "solve 3y = 20": { question: "solve", left_boxes: 3, right_units: 20, letter: "y", box_label: "一个菠萝" },
  "solve blocks": { question: "solve", left_boxes: 2, left_blocks: [{ value: "1 1/2", label: "bag" }], right_units: 5, unit: "kg" },
  // Equal groups (pending item 5): ÷p when it leaves one box to find; else taken from as one pan, then ÷ the boxes.
  "solve 3(2x + 1) = 21": { question: "solve", left_groups: 3, left_boxes: 2, left_units: 1, right_units: 21 },
  "solve 3(x + 2) = 20": { question: "solve", left_groups: 3, left_boxes: 1, left_units: 2, right_units: 20 },
  "solve 2(x + 3) = 4x + 2": { question: "solve", left_groups: 2, left_boxes: 1, left_units: 3, right_boxes: 4, right_units: 2 },
  "solve 2(x + 1) = 2(x + 3)": { question: "solve", left_groups: 2, left_boxes: 1, left_units: 1, right_groups: 2, right_boxes: 1, right_units: 3 },
  "solve 2(x + 1) = 2x − 2": { question: "solve", left_groups: 2, left_boxes: 1, left_units: 1, right_boxes: 2, right_units: -2 },
  "solve x + 9 = 2(x + 1)": { question: "solve", left_boxes: 1, left_units: 9, right_groups: 2, right_boxes: 1, right_units: 1 },
  "solve 2(x + 1) = [5]": { question: "solve", left_groups: 2, left_boxes: 1, left_units: 1, right_blocks: [{ value: "5" }] },
  // A numbered block with a minus number (settled as minus unit weights are): decimal, whole, on either pan, beside groups.
  "solve 2x − 1.5 = 5": { question: "solve", left_boxes: 2, left_blocks: [{ value: "-1.5" }], right_units: 5 },
  "solve x = 3 − 2": { question: "solve", left_boxes: 1, right_units: 3, right_blocks: [{ value: "−2" }] },
  "solve 2(x − 1) − 2 = 10": { question: "solve", left_groups: 2, left_boxes: 1, left_units: -1, left_blocks: [{ value: "-2" }], right_units: 10 },
  "compare 5 − 2 = 3": { question: "compare", left_units: 5, left_blocks: [{ value: "-2", label: "balloon" }], right_units: 3 },
  // Lifting weights in narrow frames (§20): nine groups, five frames a row.
  "solve 9(x − 2) = 2x + 10": { question: "solve", left_groups: 9, left_boxes: 1, left_units: -2, right_boxes: 2, right_units: 10 },
};

/** The balance as drawn now, written as an equation: 2x + 3 = 8, x = 5/2 (a division's block), 0 = 2. */
function drawnForm(card: ComponentCardState): string {
  const side = (pan: BalancePicture["pans"][number]) => {
    const boxes = pan.boxes.filter((each) => each.present).length, cubes = pan.cubes.filter((each) => each.present).length;
    const terms = [boxes ? (boxes === 1 ? pictureOf(card).letter : `${boxes}${pictureOf(card).letter}`) : "", cubes ? String(cubes) : "", ...pan.blocks.filter((each) => each.present).map((each) => each.text ?? "?"), pan.result ?? ""].filter(Boolean);
    // A lifting weight (§20) is a minus number as written.
    const lifts = (pan.lifts ?? []).filter((each) => each.present).map((each) => ` − ${each.text}`).join("");
    return (terms.length ? terms.join(" + ") : lifts ? "" : "0") + (terms.length ? lifts : lifts.replace(/^ − /u, "−"));
  };
  return `${side(pictureOf(card).pans[0])} = ${side(pictureOf(card).pans[1])}`;
}

/**
 * Where the buttons stop (every sequence ends here): with only unit weights, at the solution (one box alone against the
 * weights), at 0 = 0, at 0 = c, or at a box and weights against nothing (below 0). Numbered blocks are never taken
 * (pending item 6 (a)): those cases stop where written in DEAD_ENDS (needs the owner).
 */
const DEAD_ENDS: Record<string, string> = {
  "solve blocks": "2x + 1 1/2 = 5",
  "solve 2(x + 1) = [5]": "x + 1 = 5/2",
  "solve x = 3 − 2": "x + 2 = 3",
};
function solvedEnd(card: ComponentCardState, at: string): void {
  const solution = balanceSolution(card.args);
  const [left, right] = pictureOf(card).pans.map((pan) => ({
    boxes: pan.boxes.filter((each) => each.present).length,
    weights: pan.cubes.some((each) => each.present) || pan.blocks.some((each) => each.present) || pan.result !== undefined,
  })) as [{ boxes: number; weights: boolean }, { boxes: number; weights: boolean }];
  const form = `${at}: ends at ${drawnForm(card)}`;
  const alone = (a: typeof left, b: typeof left) => a.boxes === 1 && !a.weights && b.boxes === 0;
  if (solution.kind === "value") assert.ok(alone(left, right) || alone(right, left), form);
  if (solution.kind === "all") assert.ok(!left.boxes && !right.boxes && !left.weights && !right.weights, form);
  if (solution.kind === "none") assert.ok(!left.boxes && !right.boxes && left.weights !== right.weights, form);
  if (solution.kind === "below") assert.ok((left.boxes > 0 && left.weights && !right.boxes && !right.weights) || (right.boxes > 0 && right.weights && !left.boxes && !left.weights), form);
}

test("every case of the truth table draws inside the card and keeps its size under every slider value and every sequence of buttons", () => {
  let states = 0;
  const sizes: number[] = [];
  for (const [name, args] of Object.entries(CASES)) {
    const card = call(args);
    drawsInside(card, name);
    const result = sweep(card, name);
    states += result.states;
    const plan = planOf(card);
    sizes.push(plan.width * plan.height);
    // Only solve has buttons, and its row is always kept.
    assert.equal(Boolean(pictureOf(card).taps), pictureOf(card).question === "solve", `${name}: buttons only on solve`);
    assert.equal(Boolean(plan.taps), pictureOf(card).question === "solve", `${name}: the buttons' row`);
    if (pictureOf(card).question === "solve" && balanceSolution(card.args).kind !== "unknown") {
      assert.ok(result.ends.length >= 1, name);
      for (const end of result.ends) {
        // The pans as written with a lifting weight on (§20): nothing can be pressed until step 1 settles it.
        if (pictureOf(end).pans.some((pan) => (pan.lifts ?? []).some((lift) => lift.present))) { assert.equal(Number(end.args.step ?? 0), 0, `${name}: only step 0 has a lifting weight`); continue; }
        // A dead end of the buttons (blocks are never tapped off), unless a later step already took the block.
        if (DEAD_ENDS[name] && drawnForm(end) === DEAD_ENDS[name]) continue;
        solvedEnd(end, name);
      }
    }
  }
  assert.ok(states > 300, `${states} learner states`);
});

test("the solution: every value, none, below 0, a fraction via ÷2, groups via ÷3 then −1 twice", () => {
  // Both pans the same: every value, and every x levels it.
  const same = call(CASES["solve same"]!);
  assert.equal(factsOf(same).solution!.text, "every value of x levels the pans");
  assert.equal(answerOf(same), BALANCE_WORDS.all);
  for (const value of [0, 3, 12]) assert.equal(pictureOf(applyLearnerSet(BALANCE_COMPONENT, same, "value", value, failing)).tilt, 0);
  // 2x + 3 and 2x + 5: no solution; the slider never levels it.
  const none = call(CASES["solve none"]!);
  assert.equal(factsOf(none).solution!.text, "no solution: no value of x levels the pans");
  assert.equal(factsOf(none).steps!.text, "step 0: 2x + 3 = 2x + 5; step 1: take 2x off both pans: 3 = 5; step 2: take 3 off both pans: 0 = 2");
  for (let value = 0; value <= 12; value += 1) assert.ok(pictureOf(applyLearnerSet(BALANCE_COMPONENT, none, "value", value, failing)).tilt < 0, `x = ${value}: the right pan stays down`);
  // x + 7 and 3: below 0 at −4; the slider starts at 0, so it never levels; the buttons stop after taking 3.
  let below = call(CASES["solve below 0"]!);
  assert.equal(factsOf(below).solution!.text, "no box weight levels the pans: x = −4");
  assert.equal(answerOf(below), "x = −4（小于 0，天平不会平）");
  assert.equal(parameterLimits(BALANCE_COMPONENT, below, "value")!.type === "number" && (parameterLimits(BALANCE_COMPONENT, below, "value") as { min: number }).min, 0);
  for (let k = 0; k < 3; k += 1) below = tapOn(below, "units")!;
  assert.deepEqual(present(below), [[1, 4], [0, 0]]);
  assert.deepEqual(pictureOf(below).taps, { units: false, boxes: false });
  for (let value = 0; value <= 12; value += 1) assert.ok(pictureOf(applyLearnerSet(BALANCE_COMPONENT, below, "value", value, failing)).tilt > 0);
  // 2x + 3 and 8: three −1, then ÷2 splits the 5 unit weights: one block of 5/2; x = 5/2, the slider stops level at 2.5.
  let fraction = call(CASES["solve 2x + 3 = 8"]!);
  assert.deepEqual(parameterLimits(BALANCE_COMPONENT, fraction, "value"), { type: "number", min: 0, max: 12, step: 0.5 });
  assert.equal(pictureOf(fraction).taps!.divide, undefined, "÷2 only once one pan is two boxes alone");
  for (let k = 0; k < 3; k += 1) fraction = tapOn(fraction, "units")!;
  assert.equal(pictureOf(fraction).taps!.divide, 2);
  fraction = tapOn(fraction, "divide")!;
  assert.equal(pictureOf(fraction).pans[1].result, "5/2");
  assert.deepEqual(present(fraction), [[1, 0], [0, 0]]);
  assert.equal(answerOf(fraction), "x = 5/2");
  assert.equal(pictureOf(applyLearnerSet(BALANCE_COMPONENT, fraction, "value", 2.5, failing)).tilt, 0);
  assert.notEqual(pictureOf(applyLearnerSet(BALANCE_COMPONENT, fraction, "value", 2, failing)).tilt, 0);
  assert.equal(factsOf(fraction).steps!.text, "step 0: 2x + 3 = 8; step 1: take 3 off both pans: 2x = 5; step 2: divide both pans by 2: x = 5/2");
  // 3(x + 2) and 21: ÷3 first (nothing is taken from equal groups before it), then −1 twice: x = 5.
  let groups = call(CASES["solve 3(x + 2) = 21"]!);
  assert.deepEqual(pictureOf(groups).taps, { units: false, boxes: false, divide: 3 });
  assert.equal(factsOf(groups).expanded!.text, "3(x + 2) = 3x + 6");
  groups = tapOn(groups, "divide")!;
  assert.deepEqual(present(groups), [[1, 2], [0, 7]]);
  groups = tapOn(tapOn(groups, "units")!, "units")!;
  assert.deepEqual(present(groups), [[1, 0], [0, 5]]);
  assert.deepEqual(pictureOf(groups).taps, { units: false, boxes: false });
  assert.equal(factsOf(groups).steps!.text, "step 0: 3(x + 2) = 21; step 1: divide both pans by 3: x + 2 = 7; step 2: take 2 off both pans: x = 5");
  assert.equal(answerOf(groups), "x = 5");
  // 3(2x + 1) = 21: ÷3 would leave 2x = 6, a second division one switch cannot make: taken from as one pan, then ÷6.
  let twice = call(CASES["solve 3(2x + 1) = 21"]!);
  assert.deepEqual(pictureOf(twice).taps, { units: true, boxes: false });
  for (let k = 0; k < 3; k += 1) twice = tapOn(twice, "units")!;
  assert.equal(pictureOf(twice).taps!.divide, 6);
  twice = tapOn(twice, "divide")!;
  assert.equal(drawnForm(twice), "x = 3");
  assert.equal(factsOf(twice).steps!.text, "step 0: 3(2x + 1) = 21; step 1: take 3 off both pans: 6x = 18; step 2: divide both pans by 6: x = 3");
  // 3(x + 2) = 20: ÷3 would leave 20/3, which −1 cannot take from: −1 six times, then ÷3: x = 14/3.
  const twenty = call(CASES["solve 3(x + 2) = 20"]!);
  assert.equal(pictureOf(twenty).taps!.divide, undefined);
  assert.equal(factsOf(twenty).steps!.text, "step 0: 3(x + 2) = 20; step 1: take 6 off both pans: 3x = 14; step 2: divide both pans by 3: x = 14/3");
  // 2(x + 3) = 4x + 2: the other pan's boxes divide too: ÷2 keeps 2x + 1 there; then −x, −1: x = 2.
  let both = tapOn(call(CASES["solve 2(x + 3) = 4x + 2"]!), "divide")!;
  assert.equal(drawnForm(both), "x + 3 = 2x + 1");
  both = tapOn(tapOn(both, "boxes")!, "units")!;
  assert.equal(drawnForm(both), "2 = x");
  // Groups on both pans: each keeps its first group.
  const pair = tapOn(call(CASES["solve 2(x + 1) = 2(x + 3)"]!), "divide")!;
  assert.equal(drawnForm(pair), "x + 1 = x + 3");
  assert.deepEqual(pictureOf(pair).pans[1].boxes.map((each) => each.present), [true, false]);
  // 2(x + 1) = 2x − 2: step 1 adds 2 to both pans; ÷2 keeps the first group whole and one of the two added weights.
  const added = tapOn(stepTo(call(CASES["solve 2(x + 1) = 2x − 2"]!), 1), "divide")!;
  assert.deepEqual(pictureOf(added).pans[0].cubes, [{ group: 0, present: true }, { group: 1, present: false }, { group: -1, present: true }, { group: -1, present: false }]);
  assert.equal(drawnForm(added), "x + 2 = x");
  assert.equal(factsOf(added).solution!.text, "no solution: no value of x levels the pans");
  // A pan of groups whose other pan's boxes do not divide: −x takes the last group's box.
  const nine = tapOn(call(CASES["solve x + 9 = 2(x + 1)"]!), "boxes")!;
  assert.deepEqual(pictureOf(nine).pans[1].boxes.map((each) => each.present), [true, false]);
});

test("S-ii: a minus block is drawn as written, a lifting weight, until step 1 adds its size to both pans (decision 0042 §20)", () => {
  // 2x − 1.5 = 5: step 0 draws −1.5 lifting the left pan; the 1.5 for the right pan is not there yet (its place kept).
  const decimal = call(CASES["solve 2x − 1.5 = 5"]!);
  assert.equal((decimal.args.left_blocks as JsonObject[])[0]!.value, -1.5, "the lesson's value is kept");
  assert.deepEqual(pictureOf(decimal).pans[0].blocks, []);
  assert.deepEqual(pictureOf(decimal).pans[0].lifts, [{ group: -1, text: "1.5", present: true }]);
  assert.deepEqual(pictureOf(decimal).pans[1].blocks, [{ text: "1.5", added: true, present: false, pending: true }]);
  assert.equal(drawnForm(decimal), "2x − 1.5 = 5");
  assert.equal(pictureOf(decimal).tilt, 0, "not yet given a weight: level, as x = 13/4 levels it");
  assert.ok(pictureOf(lessonSet(decimal, "value", 0)).tilt < 0, "x = 0: 2·0 − 1.5 against 5, the right pan down");
  assert.equal(factsOf(decimal).left!.text, "2x − 1.5");
  assert.equal(factsOf(decimal).settled, undefined, "nothing settled at draw");
  assert.deepEqual(reasons(decimal), []);
  assert.equal(factsOf(decimal).steps!.text, "step 0: 2x − 1.5 = 5; step 1: add 1.5 to both pans: 2x = 13/2; step 2: divide both pans by 2: x = 13/4");
  const one = lessonSet(decimal, "step", 1);
  assert.deepEqual(pictureOf(one).pans[0].lifts, [{ group: -1, text: "1.5", present: false }]);
  assert.equal(drawnForm(one), "2x = 5 + 1.5");
  assert.ok(drawn(one, false).all().some((node) => node.classes().includes("balance-weight-added")), "drawn a shade darker");
  assert.ok(drawn(decimal, false).all().some((node) => node.classes().includes("balance-weight-lift")), "the lifting weight is drawn");
  assert.ok(!drawn(decimal, false).all().some((node) => node.classes().includes("balance-weight-added")), "the pending weight is not drawn");
  assert.equal(drawnForm(tapOn(one, "divide")!), "x = 13/4");
  assert.equal(drawnForm(lessonSet(decimal, "step", 2)), "x = 13/4");
  // On the right pan, whole: x = 3 − 2; step 1 draws x + 2 = 3 (the buttons never take a block, pending item 6 (a)).
  const whole = call(CASES["solve x = 3 − 2"]!);
  assert.equal(drawnForm(whole), "x = 3 − 2");
  assert.equal(drawnForm(stepTo(whole, 1)), "x + 2 = 3");
  assert.equal(factsOf(whole).solution!.text, "x = 1");
  assert.equal(drawnForm(stepTo(whole, 2)), "x = 1", "the program's take step takes the block's 2 too");
  // Beside equal groups: a lifting weight in each group (its −1) and one for the block outside them.
  const grouped = call(CASES["solve 2(x − 1) − 2 = 10"]!);
  assert.deepEqual(pictureOf(grouped).pans[0].lifts!.map((lift) => [lift.group, lift.text]), [[0, "1"], [1, "1"], [-1, "2"]]);
  const last = balanceLast(grouped);
  assert.equal(drawnForm(stepTo(grouped, last)), "x = 7");
  // Compare: 5 − 2 and 3, the balloon lifting the left pan: level as drawn; no step adds anything.
  const level = call(CASES["compare 5 − 2 = 3"]!);
  assert.equal(pictureOf(level).tilt, 0);
  assert.equal(factsOf(level).relation!.text, "5 − 2 = 3");
  assert.deepEqual(pictureOf(level).pans[0].lifts, [{ group: -1, text: "2", label: "balloon", present: true }]);
  assert.equal(pictureOf(level).pans[1].blocks[0]!.pending, true);
  // The card is the same size at every step and under every learner value.
  const sizes = new Set(Array.from({ length: balanceLast(decimal) + 1 }, (_, k) => sizeOf(stepTo(decimal, k))));
  assert.equal(sizes.size, 1);
});

/** The last step of a solve: the Steps control's top. */
function balanceLast(card: ComponentCardState): number {
  const limits = parameterLimits(BALANCE_COMPONENT, card, "step");
  return limits?.type === "integer" ? limits.max : 0;
}

test("S-ii: minus unit weights are drawn as written, lifting their pan, and step 1 adds the same to both pans", () => {
  const card = call(CASES["solve x − 3 = 5"]!);
  assert.equal(card.args.left_units, -3, "the lesson's value is kept");
  assert.deepEqual(present(card), [[1, 0], [0, 5]], "x − 3 = 5 as written");
  assert.equal(drawnForm(card), "x − 3 = 5");
  assert.equal(pictureOf(card).pans[1].cubes.filter((each) => each.pending).length, 3, "the three to add are not there yet");
  assert.equal(factsOf(card).settled, undefined);
  assert.equal(factsOf(card).solution!.text, "x = 8");
  assert.equal(factsOf(card).steps!.text, "step 0: x − 3 = 5; step 1: add 3 to both pans: x = 8");
  assert.deepEqual(reasons(card), []);
  assert.deepEqual(disabledOf(card), ["taken_boxes", "taken_units"].filter((path) => parameterLimits(BALANCE_COMPONENT, card, path)), "nothing is taken while the lifting weight is on");
  const one = stepTo(card, 1);
  assert.deepEqual(present(one), [[1, 0], [0, 8]], "x = 5 + 3");
  assert.equal(pictureOf(one).pans[1].cubes.filter((each) => each.group < 0 && each.present).length, 3, "the three added are drawn as added");
  // Inside groups and on both pans: 2(y − 1) = y + 4: a lifting weight in each group; step 1 adds 2 to both.
  const grouped = call(CASES["solve 2(y − 1) = y + 4"]!);
  assert.equal(factsOf(grouped).steps!.text, "step 0: 2(y − 1) = y + 4; step 1: add 2 to both pans: 2y = y + 6; step 2: take y off both pans: y = 6");
  assert.equal(factsOf(grouped).solution!.text, "y = 6");
  const both = call({ question: "solve", left_boxes: 1, left_units: -3, right_boxes: 2, right_units: -5 });
  assert.equal(drawnForm(both), "x − 3 = 2x − 5");
  assert.match(factsOf(both).steps!.text, /^step 0: x − 3 = 2x − 5; step 1: add 8 to both pans: x \+ 5 = 2x \+ 3;/u);
  assert.equal(factsOf(both).solution!.text, "x = 2");
});

test("numbered blocks with no number follow heavier; heavier against the numbers: the numbers win, recorded", () => {
  const told = call(CASES["compare things, heavier"]!);
  assert.ok(pictureOf(told).tilt < 0);
  assert.equal(answerOf(told), BALANCE_WORDS.right);
  assert.equal(factsOf(told).relation!.text, "the right pan is heavier");
  assert.deepEqual(reasons(told), []);
  const untold = call(CASES["compare things, no heavier"]!);
  assert.equal(pictureOf(untold).tilt, 0);
  assert.equal(answerOf(untold), "?");
  assert.equal(factsOf(untold).relation!.text, "not known which pan is heavier");
  assert.deepEqual(reasons(untold), ["a block has no number and the question does not say which pan is heavier: drawn level, written ?"]);
  // Heavier says left; 7 and 5 + 2 are level: the numbers decide.
  const against = call({ question: "compare", left_units: 7, right_blocks: [{ value: "5" }, { value: "2" }], heavier: "left" });
  assert.equal(pictureOf(against).tilt, 0);
  assert.equal(factsOf(against).relation!.text, "7 = 5 + 2");
  assert.deepEqual(reasons(against), ["the numbers say the pans are level: the numbers decide"]);
  const agrees = call({ question: "compare", left_units: 7, right_units: 5, heavier: "left" });
  assert.deepEqual(reasons(agrees), []);
  assert.equal(factsOf(agrees).relation!.text, "7 > 5");
  // A thing with no number on a solve: the value cannot be worked out; drawn by heavier, no buttons.
  const unknown = call({ question: "solve", left_boxes: 1, right_blocks: [{ label: "melon" }], heavier: "right" });
  assert.deepEqual(pictureOf(unknown).taps, { units: false, boxes: false });
  assert.equal(factsOf(unknown).solution!.text, "not known: a block has no number");
  assert.ok(reasons(unknown).includes("a block has no number: the box's value cannot be worked out"));
});

test("missing: the □ slider levels at the answer; no box is refused, never drawn as compare; several boxes answer one box's value", () => {
  const card = call(CASES["missing 3 + 4 = □ + 2"]!);
  assert.equal(pictureOf(card).letter, "□");
  assert.equal(factsOf(card).solution!.text, "□ = 5");
  assert.equal(pictureOf(card).taps, undefined);
  assert.equal(parameterLimits(BALANCE_COMPONENT, card, "taken_units"), undefined);
  for (let value = 0; value <= 12; value += 1) {
    const tilt = pictureOf(applyLearnerSet(BALANCE_COMPONENT, card, "value", value, failing)).tilt;
    assert.equal(tilt === 0, value === 5, `□ = ${value}`);
  }
  // Owner 2026-12-12: missing and solve have a box on a pan (the signature's at_least_one); with none the unknown is not
  // written, so the call is refused, never drawn as compare. Compare with no box draws as before.
  for (const question of ["missing", "solve"]) {
    assert.throws(() => call({ question, left_units: 3, right_units: 4 }), /'question' is (missing|solve): left_boxes or right_boxes is 1 or more/u, question);
    assert.throws(() => call({ question, left_groups: 3, right_units: 21 }), /left_boxes or right_boxes is 1 or more/u, `${question}, groups only (the 2B-7a S10 reply)`);
  }
  assert.equal(pictureOf(call({ question: "compare", left_units: 3, right_units: 4 })).question, "compare");
  const two = call(CASES["missing, two boxes"]!);
  assert.equal(factsOf(two).solution!.text, "□ = 5");
  assert.deepEqual(reasons(two), ["more than one box: the answer is one box's value"]);
  const compare = call(CASES["compare boxes"]!);
  assert.equal(factsOf(compare).relation!.text, "level when x = 3; the left pan is heavier above it and the right pan below it");
  assert.equal(answerOf(applyLearnerSet(BALANCE_COMPONENT, compare, "value", 3, failing)), BALANCE_WORDS.level);
  assert.equal(answerOf(applyLearnerSet(BALANCE_COMPONENT, compare, "value", 4, failing)), BALANCE_WORDS.left);
});

test("compare with two empty pans is refused (owner 2026-12-12, (a)); every comparison that holds something draws", () => {
  const EMPTY = /'question' is compare: the left or right pan holds a box, a unit weight, or a block with its number or name/u;
  // Nothing on either pan, as the counts write it and as blocks with nothing in them (empty texts left out first).
  for (const [name, blocks] of [["no blocks", undefined], ["[]", []], ["[{}]", [{}]], ['label ""', [{ label: "" }]], ["label of spaces", [{ label: "   " }]]] as const) {
    const args = { question: "compare", ...(blocks ? { left_blocks: blocks, right_blocks: blocks } : {}) };
    assert.throws(() => call(args as JsonObject), EMPTY, name);
    assert.throws(() => call({ ...args, heavier: "left" } as JsonObject), EMPTY, `${name}, heavier written`);
    assert.throws(() => call({ ...args, left_groups: 3, right_groups: 2 } as JsonObject), EMPTY, `${name}, groups only`);
  }
  // Each of these holds something and draws: named things with no numbers, a block of 0, one pan only, a minus weight.
  const DRAWS: Record<string, JsonObject> = {
    "things, no numbers": { question: "compare", left_blocks: [{ label: "apple" }], right_blocks: [{ label: "pear" }], heavier: "left" },
    "one thing, other pan empty": { question: "compare", left_blocks: [{ label: "apple" }] },
    "a block of 0": { question: "compare", left_blocks: [{ value: "0" }] },
    "a block of 0 and an empty one": { question: "compare", left_blocks: [{}], right_blocks: [{ value: "0" }] },
    "one pan of units": { question: "compare", left_units: 5 },
    "minus units": { question: "compare", right_units: -2 },
    "a box": { question: "compare", right_boxes: 1 },
  };
  for (const [name, args] of Object.entries(DRAWS)) assert.equal(pictureOf(call(args)).question, "compare", name);
  // An equation that comes to 0 = 0 by its steps, and one whose solution is 0, are not this.
  assert.match(factsOf(call({ question: "solve", left_boxes: 2, left_units: 3, right_boxes: 2, right_units: 3 })).solution!.text, /every/u);
  assert.equal(factsOf(call({ question: "solve", left_boxes: 1, left_units: 3, right_units: 3 })).solution!.text, "x = 0");
  // A set never empties the pans: only reveal is the lesson's to change, and the learner's moves are on value and takes.
});

test("exact arithmetic: thirds level exactly; blocks as written; the slider's top and step from the lesson", () => {
  const thirds = call(CASES["solve 3y = 20"]!);
  const limits = parameterLimits(BALANCE_COMPONENT, thirds, "value") as { min: number; max: number; step: number };
  assert.equal(limits.max, 12);
  assert.equal(Math.round(1 / limits.step), 3);
  // The slider sends 6.666…: it stops exactly level at 20/3, as the control sends it.
  const level = applyLearnerSet(BALANCE_COMPONENT, thirds, "value", 20 * limits.step, failing);
  assert.equal(pictureOf(level).tilt, 0);
  assert.equal(BALANCE_COMPONENT.valueText!(level.args, level.frame, { path: "value", parameter: BALANCE_COMPONENT.signature.find((p) => p.name === "value")! }, 20 * limits.step), "y = 20/3");
  assert.notEqual(pictureOf(applyLearnerSet(BALANCE_COMPONENT, thirds, "value", 19 * limits.step, failing)).tilt, 0);
  // Blocks written as fractions, decimals and mixed numbers: 1/3 + 1/6 + 0.5 = 1 on the other pan.
  const blocks = call({ question: "compare", left_blocks: [{ value: "1/3" }, { value: "1/6" }, { value: "0.5" }], right_units: 1 });
  assert.equal(pictureOf(blocks).tilt, 0);
  assert.deepEqual(pictureOf(blocks).pans[0].blocks.map((block) => block.text), ["1/3", "1/6", "0.5"]);
  assert.equal(factsOf(blocks).relation!.text, "1/3 + 1/6 + 0.5 = 1");
  const big = call({ question: "solve", left_boxes: 1, left_units: 0, right_units: 40 });
  assert.equal((parameterLimits(BALANCE_COMPONENT, big, "value") as { max: number }).max, 42);
  const mixed = call(CASES["solve blocks"]!);
  assert.equal(pictureOf(mixed).pans[0].blocks[0]!.text, "1 1/2");
  assert.equal(factsOf(mixed).solution!.text, "x = 7/4 kg");
  assert.equal(factsOf(mixed).steps!.text, "step 0: 2x + 1 1/2 = 5; step 1: take 3/2 off both pans: 2x = 7/2; step 2: divide both pans by 2: x = 7/4");
  assert.deepEqual(recoverExact(2 / 3), { n: 2, d: 3 });
  assert.deepEqual(recoverExact(0.125), { n: 1, d: 8 });
  assert.deepEqual(balanceSolution({ question: "solve", left_boxes: 7, right_units: 100 }), { kind: "value", value: { n: 100, d: 7 } });
});

test("the controls are fixed for the lesson: present when the solve uses them, greyed while they cannot be used yet", () => {
  // The written equations that start with a greyed control; every other row of the truth table starts with all usable.
  const GREYED: Record<string, string[]> = {
    "solve 2x + 3 = 8": ["divided"],
    "solve 2x + 3 = 11": ["divided"],
    "solve 11 = 2x + 3": ["divided"],
    "solve 3(x + 2) = 21": ["taken_units"],
    "solve x + 7 = 3x + 1": ["divided"],
    "solve 3(2x + 1) = 21": ["divided"],
    "solve 3(x + 2) = 20": ["divided"],
    "solve 2(x + 3) = 4x + 2": ["taken_boxes", "taken_units"],
    "solve 2(x + 1) = 2(x + 3)": ["taken_boxes", "taken_units"],
    // A lifting weight on (§20): nothing is taken or divided before step 1 settles it.
    "solve 2(x + 1) = 2x − 2": ["taken_boxes", "divided"],
    "solve 2(y − 1) = y + 4": ["taken_boxes"],
    "solve 2x − 1.5 = 5": ["divided"],
    "solve 2(x − 1) − 2 = 10": ["divided"],
    "solve 9(x − 2) = 2x + 10": ["taken_boxes", "divided"],
    // The block is taken by the program's step 1 only; the division's switch is there for after it.
    "solve blocks": ["divided"],
  };
  for (const [name, args] of Object.entries(CASES)) assert.deepEqual(disabledOf(call(args)), GREYED[name] ?? [], name);
  // 3(x + 2) = 21: the take is there from the start (0 to 2), usable once ÷3 is done, greyed again when undone.
  let card = call(CASES["solve 3(x + 2) = 21"]!);
  assert.deepEqual(parameterLimits(BALANCE_COMPONENT, card, "taken_units"), { type: "integer", min: 0, max: 2, disabled: true });
  card = tapOn(card, "divide")!;
  assert.deepEqual(parameterLimits(BALANCE_COMPONENT, card, "taken_units"), { type: "integer", min: 0, max: 2, disabled: false });
  card = applyLearnerSet(BALANCE_COMPONENT, card, "taken_units", 2, failing);
  assert.deepEqual(disabledOf(card), []);
  card = applyLearnerSet(BALANCE_COMPONENT, card, "divided", false, failing);
  assert.equal(card.args.taken_units, 0, "undoing ÷3 brings the take back");
  assert.deepEqual(disabledOf(card), ["taken_units"]);
  // 2x + 3 = 11: the division's switch greyed until the 3 is taken off both pans.
  card = call(CASES["solve 2x + 3 = 11"]!);
  card = applyLearnerSet(BALANCE_COMPONENT, card, "taken_units", 2, failing);
  assert.deepEqual(disabledOf(card), ["divided"]);
  card = applyLearnerSet(BALANCE_COMPONENT, card, "taken_units", 3, failing);
  assert.deepEqual(disabledOf(card), []);
});

test("the buttons: only when legal, in the canonical order, the same picture whatever order they are pressed in", () => {
  assert.deepEqual([...BALANCE_ORDER], ["add to settle a minus number", "divide the groups", "take boxes", "take weights", "divide by the boxes' count"]);
  // x + 7 = 3x + 1: −x then −1 ×1, or −1 then −x: both reach 6 = 2x; then ÷2.
  const start = call(CASES["solve x + 7 = 3x + 1"]!);
  assert.deepEqual(pictureOf(start).taps, { units: true, boxes: true });
  const a = tapOn(tapOn(start, "boxes")!, "units")!;
  const b = tapOn(tapOn(start, "units")!, "boxes")!;
  assert.deepEqual(a.derived, b.derived);
  assert.deepEqual(present(a), [[0, 6], [2, 0]]);
  const done = tapOn(a, "divide")!;
  assert.deepEqual(present(done), [[0, 3], [1, 0]]);
  assert.equal(factsOf(done).solution!.text, "n = 3");
  // A slider moved back undoes a division that no longer holds, recorded; a take past what can be taken comes down.
  const back = applyLearnerSet(BALANCE_COMPONENT, done, "taken_boxes", 0, failing);
  assert.equal(back.args.divided, false);
  assert.ok(reasons(back).includes("the division no longer holds: undone"));
  // Undoing the groups' division takes back what was taken after it.
  let groups = tapOn(tapOn(call(CASES["solve 3(x + 2) = 21"]!), "divide")!, "units")!;
  groups = applyLearnerSet(BALANCE_COMPONENT, groups, "divided", false, failing);
  assert.equal(groups.args.taken_units, 0);
  assert.ok(reasons(groups).includes("only 0 can be taken off both pans now"));
  // Whatever the parameters hold (a task's start sets them without the dependents), the card draws.
  const odd = call({ ...CASES["solve 2x + 3 = 8"]!, taken_units: 9, taken_boxes: 4, divided: true } as JsonObject);
  assert.deepEqual(present(odd), [[1, 0], [0, 0]]);
  assert.deepEqual([odd.args.taken_boxes, odd.args.taken_units, odd.args.divided], [0, 3, true]);
  assert.deepEqual(reasons(odd), ["only 0 can be taken off both pans here", "only 3 can be taken off both pans here"]);
  const stale = applyLearnerSet(BALANCE_COMPONENT, call(CASES["solve 2x + 3 = 8"]!), "reveal", false, failing);
  assert.deepEqual(present({ ...stale, derived: BALANCE_COMPONENT.derive({ ...stale.args, divided: true }, stale.frame) }), [[2, 3], [0, 8]], "a division that does not hold is not drawn");
  // Numbered blocks are never taken by −1 (pending item 6 (a)).
  const blocks = call({ question: "solve", left_boxes: 1, left_blocks: [{ value: "3" }], right_blocks: [{ value: "8" }] });
  assert.deepEqual(pictureOf(blocks).taps, { units: false, boxes: false });
  assert.equal(factsOf(blocks).solution!.text, "x = 5");
});

test("a full pan: piles of unit weights past twelve are drawn as one and × n, things drawn smaller, never below half size", () => {
  const dense = call({ question: "solve", left_groups: 10, left_boxes: 10, left_units: 100, right_units: 100, right_blocks: [{ value: "1/3", label: "a bag of rice and beans" }] });
  const plan = planOf(dense);
  assert.equal(plan.scale, 0.5);
  assert.equal(plan.pans[0].piles.length, 10);
  assert.equal(plan.pans[0].frames.length, 10);
  assert.equal(plan.pans[0].boxes.filter(Boolean).length, 100);
  assert.ok(plan.pans[1].piles[0]!.cubes.length > BALANCE_PILE);
  drawsInside(dense, "dense");
  // Everything the schema lets a pan hold, on both pans: still drawn inside, at half size, the card 560 × 557 (the step's row, §20).
  const full = call({
    question: "solve", left_groups: 10, left_boxes: 10, left_units: 100, right_groups: 10, right_boxes: 10, right_units: 100, box_label: "pineapple",
    left_blocks: Array.from({ length: 6 }, () => ({ value: "100000", label: "x".repeat(24) })), right_blocks: Array.from({ length: 6 }, () => ({ value: "1 1/2", label: "a bag" })),
  });
  drawsInside(full, "full");
  assert.deepEqual([planOf(full).scale, sizeOf(full)], [0.5, "560×557"]);
  for (const kind of ["divide", "boxes", "units"]) { const next = tapOn(full, kind); if (next) { assert.equal(sizeOf(next), sizeOf(full)); drawsInside(next, `full ${kind}`); } }
  // The same pans full of minus numbers (§20): a lifting weight in each of ten groups and six minus blocks, every step drawn
  // inside at one size.
  const minus = call({
    question: "solve", left_groups: 10, left_boxes: 10, left_units: -100, right_groups: 10, right_boxes: 9, right_units: 100,
    left_blocks: Array.from({ length: 6 }, () => ({ value: "-100000", label: "x".repeat(24) })), right_blocks: Array.from({ length: 6 }, () => ({ value: "-1 1/2", label: "a bag" })),
  });
  const last = (parameterLimits(BALANCE_COMPONENT, minus, "step") as { max: number }).max;
  for (let k = 0; k <= last; k += 1) { const at = stepTo(minus, k); drawsInside(at, `minus step ${k}`); assert.equal(sizeOf(at), sizeOf(minus)); }
  console.log(JSON.stringify({ full: sizeOf(full), full_minus: sizeOf(minus), minus_scale: planOf(minus).scale, minus_steps: last }));
  const small = call({ question: "compare", left_units: 1, right_units: 2 });
  assert.equal(planOf(small).scale, 1);
});

test("the model-facing words: no mixed-number example to copy, and compare_named is for things whose weights are not given (decision 0042 §20, after the paid check)", () => {
  const words = JSON.stringify(BALANCE_COMPONENT.signature);
  assert.doesNotMatch(words, /1 3\/4/u, "the paid check's N1 card copied the example 1 3/4 for 1½");
  const question = BALANCE_COMPONENT.signature.find((each) => each.name === "question")!;
  assert.match(question.meaning, /compare_named \(two named things whose weights the question does not give, one on each pan, and which the question says is heavier; when a weight is given, compare\)/u);
  // A mixed number is still read as written.
  assert.ok(factsOf(call({ question: "solve", left_boxes: 2, left_blocks: [{ value: "1 1/2" }], right_units: 5 })).steps!.text.endsWith("x = 7/4"));
});

test("only an unreadable number, one out of range, or text too long is refused, and the words say how to write it", () => {
  for (const value of ["three", "a few", "1.2345"]) {
    assert.throws(() => call({ question: "compare", left_blocks: [{ value }], right_units: 1 }), /write the number as the question writes it, such as 50, 2\.5 or 1\/2 \(its unit/u, value);
  }
  assert.equal(call({ question: "compare", left_blocks: [{ value: "50 g" }, { value: "2kg" }, { value: "50克" }], right_units: 1 }).args.left_blocks instanceof Array, true);
  assert.throws(() => call({ question: "solve", left_units: 500, right_units: 1 }), /at most 100/u);
  assert.throws(() => call({ question: "solve", left_boxes: 11, right_units: 1 }), /'left_boxes' is one of/u);
  assert.throws(() => call({ question: "solve", left_groups: 0, right_units: 1 }), /'left_groups' is one of/u);
  // Nothing below 0 is refused: a minus block is settled, as minus unit weights are; only its size is bounded.
  for (const value of ["-2", "−1.5", "-1/2", "-1 1/2", "-3 kg", "-100000"]) assert.ok(call({ question: "compare", left_blocks: [{ value }], right_units: 1 }), value);
  assert.ok(call({ question: "solve", left_boxes: 1, left_units: -100, right_units: 1 }));
  assert.throws(() => call({ question: "compare", left_blocks: [{ value: "-100001" }], right_units: 1 }), /at least -100000/u);
  assert.throws(() => call({ question: "compare", left_units: 1, box_label: "x".repeat(25) }), /at most 24 characters/u);
  assert.throws(() => call({ question: "compare", left_units: 1, unit: "x".repeat(13) }), /at most 12 characters/u);
  assert.throws(() => call({ question: "compare", left_blocks: [{ value: "1", label: "x".repeat(25) }] }), /at most 24 characters/u);
  assert.throws(() => call({ question: "compare", left_blocks: [{}, {}, {}, {}, {}, {}, {}] }), /0 to 6 rows/u);
  assert.throws(() => call({ question: "solve", letter: "z", left_boxes: 1 }), /'letter' is one of/u);
  // Empty block lists are written as the model may write them: beside something on a pan they draw; two empty pans are
  // refused for being empty (owner 2026-12-12, (a)), never for the lists.
  assert.ok(call({ question: "compare", left_units: 1, left_blocks: [], right_blocks: [] }));
  assert.throws(() => call({ question: "compare", left_blocks: [], right_blocks: [] }), /'question' is compare: the left or right pan holds/u);
});

test("the facts read the lesson's values, never reveal or the learner's, as the card writes them", () => {
  const card = call(CASES["solve 2x + 3 = 11"]!);
  assert.deepEqual(componentCardFacts(card), componentCardFacts(call({ ...CASES["solve 2x + 3 = 11"]!, reveal: true } as JsonObject)));
  const facts = factsOf(card);
  assert.equal(facts.left!.text, "2x + 3");
  assert.equal(facts.right!.text, "11");
  assert.equal(facts.solution!.text, "x = 4");
  assert.equal(answerOf(card), "x = ?");
  assert.equal(answerOf(applyLearnerSet(BALANCE_COMPONENT, card, "reveal", true, failing)), facts.solution!.text, "the card's row is the fact's text");
  const valueText = (path: string, value: number) => BALANCE_COMPONENT.valueText!(card.args, card.frame, { path, parameter: BALANCE_COMPONENT.signature.find((p) => p.name === path)! }, value);
  // The box not weighed yet reads ? (§20); weighed, its weight.
  assert.equal(valueText("value", 0), "x = ?");
  const weighed = applyLearnerSet(BALANCE_COMPONENT, card, "value", 3, failing);
  assert.equal(BALANCE_COMPONENT.valueText!(weighed.args, weighed.frame, { path: "value", parameter: BALANCE_COMPONENT.signature.find((p) => p.name === "value")! }, 3), "x = 3");
  assert.equal(valueText("taken_units", 3), "−3");
  assert.equal(valueText("taken_boxes", 2), "−2x");
  assert.equal(valueText("taken_boxes", 1), "−x");
  assert.equal(valueText("reveal", 1), undefined);
  // Facts never name the program's values.
  for (const fact of componentCardFacts(card)) assert.doesNotMatch(fact.meaning, /taken_|divided/u);
  assert.equal(BALANCE_COMPONENT.written!.text(call({ question: "compare", left_blocks: [{ value: "1 1/2" }] }).args, "left_blocks.r1.value"), "1 1/2");
});

/** Just enough SVG DOM to draw a card and read back its elements, classes and words. */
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
  classes(): string[] { return (this.getAttribute("class") ?? "").split(" ").filter(Boolean); }
}
function drawn(card: ComponentCardState, live: boolean): FakeNode {
  const globals = globalThis as unknown as Record<string, unknown>;
  const saved = globals.document;
  globals.document = { createElementNS: (_ns: string, name: string) => new FakeNode(name) };
  try {
    const parent = new FakeNode("div");
    renderCounters(parent as unknown as HTMLElement, card.derived as unknown as Record<string, unknown>, { live });
    return parent.children[0]!;
  } finally { globals.document = saved; }
}

test("the drawing: boxes with the letter, empty places where things were taken, buttons only when legal and only live", () => {
  let card = call(CASES["solve 2x + 3 = 8"]!);
  let svg = drawn(card, true);
  const taps = () => svg.all().filter((node) => node.dataset.ollTap).map((node) => node.dataset.ollTap);
  assert.deepEqual(taps(), ["units:0"]);
  assert.equal(svg.all().filter((node) => node.classes().includes("balance-box")).length, 2);
  assert.ok(svg.all().some((node) => node.classes().includes("balance-box-letter") && node.textContent === "x"));
  for (let k = 0; k < 3; k += 1) card = tapOn(card, "units")!;
  svg = drawn(card, true);
  assert.deepEqual(taps(), ["divide:0"]);
  assert.equal(svg.all().filter((node) => node.classes().includes("balance-empty")).length, 6, "three places on each pan left empty");
  assert.ok(svg.all().some((node) => node.classes().includes("balance-tap-label") && node.textContent === "两边÷2"));
  card = tapOn(card, "divide")!;
  svg = drawn(card, true);
  assert.deepEqual(taps(), []);
  assert.ok(svg.all().some((node) => node.classes().includes("balance-weight-number") && node.textContent === "5/2"));
  assert.ok(svg.all().some((node) => node.classes().includes("balance-answer") && node.textContent === "x = 5/2"));
  // Not live: the buttons drawn faded, no tap marks; compare and missing: no buttons at all.
  assert.deepEqual(drawn(call(CASES["solve 2x + 3 = 8"]!), false).all().filter((node) => node.dataset.ollTap).length, 0);
  assert.equal(drawn(call(CASES["missing 3 + 4 = □ + 2"]!), true).all().filter((node) => node.classes().includes("balance-tap")).length, 0);
  const legend = drawn(call(CASES["solve 3y = 20"]!), true).all().find((node) => node.classes().includes("balance-legend"));
  assert.equal(legend?.textContent, "y：一个菠萝");
  assert.equal(drawn(card, false).getAttribute("aria-label"), "天平");
});

// Owner 2026-12-12 (the step-1 probe's K2 and B8): a lesson's set is checked by what it does to the card, not only by
// whether it is accepted. The cards are the ones the model wrote.
import { planLessonSet } from "../../core/src/index.js";
import { groupsDivide } from "../src/balance-component.js";
const lessonSet = (card: ComponentCardState, path: string, value: unknown) => planLessonSet(BALANCE_COMPONENT, card, path, value, failing).card;
const K2: JsonObject = { question: "solve", left_boxes: 1, left_units: 2, left_groups: 3, right_boxes: 0, right_units: 21, right_groups: 1, letter: "x", reveal: true };

test("K2: divided on 3(x + 2) = 21 leaves x + 2 = 7 on the pans; then two unit weights off each leave x = 5", () => {
  const start = call(K2);
  assert.deepEqual(present(start), [[3, 6], [0, 21]]);
  const divided = lessonSet(start, "divided", true);
  assert.deepEqual(present(divided), [[1, 2], [0, 7]], "x + 2 = 7");
  const taken = lessonSet(divided, "taken_units", 2);
  assert.deepEqual(present(taken), [[1, 0], [0, 5]], "x = 5");
});

test("a take before the groups' division changes nothing on the pans: detected by the card, not by the set being accepted", () => {
  const start = call(K2);
  const early = lessonSet(start, "taken_units", 2);
  assert.deepEqual(present(early), present(start), "nothing is taken from equal groups before divided");
  // Accepted, with no refusal: the value is bounded to what can be taken now (0), so only the card shows nothing happened.
  assert.equal(early.args.taken_units, 0);
});

test("B8: value is the box's trial weight; it changes no pan's contents (a minus number is settled only by its step)", () => {
  const start = call({ question: "solve", left_boxes: 1, left_units: -3, left_groups: 1, right_boxes: 0, right_units: 5, right_groups: 1, letter: "x", reveal: true });
  // x − 3 = 5 is drawn as written (§20): the lifting weight on the left; the 3 come with step 1.
  assert.deepEqual(present(start), [[1, 0], [0, 5]]);
  const tried = lessonSet(start, "value", 8);
  assert.deepEqual(present(tried), present(start), "value puts nothing on or off a pan");
  assert.equal(pictureOf(tried).tilt, 0, "x = 8: 8 − 3 = 5, level");
  const meaning = (name: string) => BALANCE_COMPONENT.signature.find((parameter) => parameter.name === name)!.meaning;
  assert.match(meaning("value"), /not a step of the solution/u);
  assert.match(meaning("divided"), /the other pan's boxes divide by it, each pan's unit weights divide by it/u);
  assert.match(meaning("taken_units"), /nothing is taken until divided is on/u);
});

// Groups that do not divide evenly (groupsDivide): the takes come first and the division last, as the meanings say.
test("3(x + 2) = 20 (units do not divide) and 3(2x + 1) = 21 (two boxes a group): take first, then divide by the boxes left; divided before the takes changes nothing", () => {
  const twenty = call({ question: "solve", left_boxes: 1, left_units: 2, left_groups: 3, right_boxes: 0, right_units: 20, right_groups: 1, letter: "x" });
  const early = lessonSet(twenty, "divided", true);
  assert.deepEqual(present(early), present(twenty), "no division holds before the takes");
  assert.equal(early.args.divided, false);
  const taken = lessonSet(twenty, "taken_units", 6);
  assert.deepEqual(present(taken), [[3, 0], [0, 14]], "3x = 14");
  const divided = lessonSet(taken, "divided", true);
  assert.deepEqual(present(divided).map(([boxes]) => boxes), [1, 0]);
  assert.equal(pictureOf(divided).pans[1]!.result, "14/3", "x = 14/3");
  const sixBoxes = call({ question: "solve", left_boxes: 2, left_units: 1, left_groups: 3, right_boxes: 0, right_units: 21, right_groups: 1, letter: "x" });
  const sixEarly = lessonSet(sixBoxes, "divided", true);
  assert.deepEqual(present(sixEarly), present(sixBoxes), "two boxes a group: the groups are not divided first, though 21 and 3 divide by 3");
  assert.equal(sixEarly.args.divided, false);
  const ones = lessonSet(sixBoxes, "taken_units", 3);
  assert.deepEqual(present(ones), [[6, 0], [0, 18]]);
  assert.deepEqual(present(lessonSet(ones, "divided", true)), [[1, 0], [0, 3]], "x = 3");
  const four = call({ question: "solve", left_boxes: 1, left_units: 1, left_groups: 4, right_boxes: 0, right_units: 12, right_groups: 1, letter: "x" });
  assert.deepEqual(present(lessonSet(four, "divided", true)), [[1, 1], [0, 3]], "4(x + 1) = 12 becomes x + 1 = 3, the meaning's example");
});

// divided's meaning, as a predicate, against groupsDivide over 2–4 groups, 0–3 boxes and 0–3 units a group, 0–6 boxes
// and a few unit counts opposite, with and without a numbered weight: the meaning says what the program does.
test("divided's condition for dividing the groups first is groupsDivide's, over an enumeration", () => {
  let checked = 0;
  for (const g of [2, 3, 4]) for (const b of [0, 1, 2, 3]) for (const u of [0, 1, 2, 3]) for (const ob of [0, 1, 2, 3, 4, 6]) for (const ou of [0, 5, 6, 12, 13]) for (const block of [false, true]) {
    const args: JsonObject = { question: "solve", letter: "x", left_groups: g, left_boxes: b, left_units: u, right_groups: 1, right_boxes: ob, right_units: ou, ...(block ? { right_blocks: [{ value: "4" }] } : {}) };
    let card: ComponentCardState;
    try { card = call(args); } catch { continue; }
    const meaningSays = ob % g === 0 && (u * g) % g === 0 && (block || ou % g === 0) && Math.abs(b - ob / g) <= 1;
    assert.equal(groupsDivide(card.args) !== undefined, meaningSays, JSON.stringify(args));
    checked += 1;
  }
  assert.ok(checked > 2000, `${checked} cards`);
});
