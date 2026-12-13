// The balance's program steps (decision 0042 §20, owner 2026-12-12) over a grid of 6,864 solve cards: 1–3 groups,
// 0–3 boxes and −3, 0, 2, 5 unit weights a group on the left; 0–2 boxes and 0, 4, 7, 12 unit weights on the right;
// with no block, or one numbered block (1/2, 1 1/2, 2.5, 50, −1.5, −3) on either pan. Every step is compared with the
// drawn pans in exact numbers, from the one step list the facts write: no text is read back.
import test from "node:test";
import assert from "node:assert/strict";
import { callComponent, planLessonSet, type ComponentCardState, type JsonObject } from "../../core/src/index.js";
import { BALANCE_COMPONENT, balanceSolution, balanceState, balanceStepList, planCounters, type BalancePicture, type BalancePlan, type CountersPicture } from "../src/index.js";
import type { Exact } from "../src/number-line-common.js";

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a) || 1);
const norm = (n: number, d: number): Exact => { const g = gcd(n, d) * (d < 0 ? -1 : 1); return { n: n / g, d: d / g }; };
const add = (a: Exact, b: Exact) => norm(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a: Exact, b: Exact) => add(a, { n: -b.n, d: b.d });
const mul = (a: Exact, k: number) => norm(a.n * k, a.d);
const same = (a: Exact, b: Exact) => a.n * b.d === b.n * a.d;
const ZERO = { n: 0, d: 1 };

/** The drawn pans of a card, from its state: boxes on each and the known weight (cubes, blocks, a result, lifts off). */
function drawnPans(args: JsonObject): Array<{ a: number; c: Exact }> {
  const state = balanceState(args);
  return (["left", "right"] as const).map((side) => {
    const places = state.places[side], now = state.now[side];
    let c: Exact = ZERO;
    now.cube.forEach((on) => { if (on) c = add(c, { n: 1, d: 1 }); });
    places.blocks.forEach((block, index) => { if (now.block[index] && block.value) c = add(c, block.value); });
    places.lifts.forEach((lift, index) => { if (now.lift[index]) c = sub(c, lift.value); });
    if (now.result) c = add(c, now.result);
    return { a: now.box.filter(Boolean).length, c };
  });
}

const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const lessonSet = (card: ComponentCardState, path: string, value: unknown) => planLessonSet(BALANCE_COMPONENT, card, path, value, failing).card;
const planOf = (card: ComponentCardState) => planCounters(card.derived as unknown as CountersPicture) as BalancePlan;
const pictureOf = (card: ComponentCardState) => card.derived as unknown as BalancePicture;

function* grid(): Generator<{ name: string; args: JsonObject }> {
  const BLOCKS = [undefined, "1/2", "1 1/2", "2.5", "50", "-1.5", "-3"];
  for (const g of [1, 2, 3]) for (const lb of [0, 1, 2, 3]) for (const lu of [-3, 0, 2, 5]) for (const rb of [0, 1, 2]) for (const ru of [0, 4, 7, 12]) for (const blk of BLOCKS) for (const where of ["left", "right"]) {
    if (blk === undefined && where === "right") continue;
    const args = { question: "solve", letter: "x", left_groups: g, left_boxes: lb, left_units: lu, right_groups: 1, right_boxes: rb, right_units: ru, ...(blk ? { [`${where}_blocks`]: [{ value: blk }] } : {}) };
    yield { name: `${g}(${lb}x ${lu}) ${where === "left" && blk ? `[${blk}] ` : ""}= ${rb}x ${ru}${where === "right" && blk ? ` [${blk}]` : ""}`, args };
  }
}

test("every step of 6,864 solve cards is drawn: the pans equal the step, the card keeps its size, the solution never changes", () => {
  let cards = 0, steps = 0, tapped = 0, levelChecked = 0;
  const byCount = new Map<number, number>();
  for (const { name, args } of grid()) {
    let card: ComponentCardState;
    try { card = callComponent({ component: "math/balance@1", args }, "content", failing); } catch { continue; }
    cards += 1;
    const list = balanceStepList(card.args);
    byCount.set(list.length - 1, (byCount.get(list.length - 1) ?? 0) + 1);
    const solution = balanceSolution(card.args);
    const plan0 = planOf(card);
    const keeps = (pans: Array<{ a: number; c: Exact }>, at: string) => {
      if (solution.kind !== "value") return;
      const x = solution.value!;
      const [l, r] = pans as [{ a: number; c: Exact }, { a: number; c: Exact }];
      assert.ok(same(add(mul(x, l.a), l.c), add(mul(x, r.a), r.c)), `${name} ${at}: the pans keep x = ${x.n}/${x.d}`);
    };
    list.forEach((entry, k) => {
      const here = k === 0 ? card : lessonSet(card, "step", k);
      steps += 1;
      // The drawn pans equal the step's, and the picture says which step is drawn.
      const pans = drawnPans(here.args);
      for (const [index, side] of (["left", "right"] as const).entries()) {
        assert.equal(pans[index]!.a, entry[side].a, `${name} step ${k}: ${side} boxes`);
        assert.ok(same(pans[index]!.c, entry[side].c), `${name} step ${k}: ${side} weight ${pans[index]!.c.n}/${pans[index]!.c.d}, the step ${entry[side].c.n}/${entry[side].c.d}`);
      }
      assert.equal(pictureOf(here).step?.index, k, `${name}: the step's row`);
      assert.equal(pictureOf(here).step?.equation, entry.equation);
      // The card never changes size or scale.
      const plan = planOf(here);
      assert.deepEqual([plan.width, plan.height, plan.scale], [plan0.width, plan0.height, plan0.scale], `${name} step ${k}: the card keeps its size`);
      keeps(pans, `step ${k}`);
      // Weighed at the solution, the beam is level at every step.
      if (solution.kind === "value" && solution.value!.n >= 0) {
        const weighed = lessonSet(here, "value", solution.value!.n / solution.value!.d);
        assert.equal(pictureOf(weighed).tilt, 0, `${name} step ${k}: level at the solution`);
        levelChecked += 1;
      }
      // Up to two of the learner's buttons from this step: the solution is kept and the card keeps its size.
      const frontier = [here];
      for (let depth = 0; depth < 2; depth += 1) {
        for (const from of frontier.splice(0)) for (const kind of ["units", "boxes", "divide"]) {
          const change = BALANCE_COMPONENT.tap!(from.args, from.frame, { kind, place: 0 });
          if (!change) continue;
          const next = planLessonSet(BALANCE_COMPONENT, from, change.path, change.value, failing).card;
          tapped += 1;
          assert.deepEqual(balanceSolution(next.args), solution, `${name} step ${k} ${kind}: the solution`);
          keeps(drawnPans(next.args), `step ${k} then ${kind}`);
          const moved = planOf(next);
          assert.deepEqual([moved.width, moved.height], [plan0.width, plan0.height], `${name} step ${k} ${kind}: the size`);
          frontier.push(next);
        }
      }
    });
  }
  console.log(JSON.stringify({ cards, steps, tapped, levelChecked, cards_by_step_count: Object.fromEntries([...byCount].sort((a, b) => a[0] - b[0])) }));
  assert.equal(cards, 6864);
});

test("step: −1 and 1.5 are refused; past the last it is drawn as the last, recorded; any step change clears the learner's values", () => {
  const card = callComponent({ component: "math/balance@1", args: { question: "solve", left_groups: 1, left_boxes: 1, left_units: -3, right_groups: 1, right_boxes: 0, right_units: 5 } }, "content", failing);
  assert.throws(() => lessonSet(card, "step", -1), /at least 0/u);
  assert.throws(() => lessonSet(card, "step", 1.5), /whole number|integer/u);
  const past = lessonSet(card, "step", 4);
  assert.equal(past.args.step, 1);
  assert.deepEqual(past.settled?.map((record) => record.field), ["step"]);
  // The learner weighs the box at step 0, then the lesson moves to step 1: the trial weight is cleared.
  const tried = planLessonSet(BALANCE_COMPONENT, card, "value", 6, failing).card;
  const moved = lessonSet(tried, "step", 1);
  assert.equal(moved.args.value, undefined);
  assert.ok(moved.settled?.some((record) => record.field === "value"));
  // The readout: "x = ?" until the box is weighed (the control passes its slider's place, 0), then the weight.
  const address = { path: "value", parameter: BALANCE_COMPONENT.signature.find((parameter) => parameter.name === "value")! };
  assert.equal(BALANCE_COMPONENT.valueText!(card.args, card.frame, address, 0), "x = ?");
  assert.equal(BALANCE_COMPONENT.valueText!(tried.args, tried.frame, address, 6), "x = 6");
  const zero = planLessonSet(BALANCE_COMPONENT, card, "value", 0, failing).card;
  assert.equal(BALANCE_COMPONENT.valueText!(zero.args, zero.frame, address, 0), "x = 0");
});

test("compare_named: two named things, one a pan, drawn as the question says; its own fields only (decision 0042 §20)", () => {
  const named = callComponent({ component: "math/balance@1", args: { question: "compare_named", left_thing: "an apple", right_thing: "a pear", heavier: "right" } }, "content", failing);
  const picture = pictureOf(named);
  assert.equal(picture.question, "compare");
  assert.deepEqual(picture.pans.map((pan) => pan.blocks.map((block) => block.label)), [["an apple"], ["a pear"]]);
  assert.ok(picture.tilt < 0, "the right pan down");
  assert.equal(picture.taps, undefined);
  assert.equal(picture.step, undefined);
  // The six counts and the pans' other fields belong to the other questions: refused here, as another set's fields are.
  assert.throws(() => callComponent({ component: "math/balance@1", args: { question: "compare_named", left_thing: "a", right_thing: "b", heavier: "left", left_boxes: 0 } }, "content", failing), /'left_boxes' is written only when question is compare or missing or solve/u);
  assert.throws(() => callComponent({ component: "math/balance@1", args: { question: "compare_named", left_thing: "a", right_thing: "b", heavier: "left", unit: "g" } }, "content", failing), /'unit' is written only when/u);
  // Its own fields are required with it, and refused with any other question.
  for (const missing of ["left_thing", "right_thing", "heavier"]) {
    const args: JsonObject = { question: "compare_named", left_thing: "a", right_thing: "b", heavier: "left" };
    delete args[missing];
    assert.throws(() => callComponent({ component: "math/balance@1", args }, "content", failing), new RegExp(`'${missing}' is required when question is compare_named`, "u"), missing);
  }
  assert.throws(() => callComponent({ component: "math/balance@1", args: { question: "compare_named", left_thing: "   ", right_thing: "b", heavier: "left" } }, "content", failing), /left_thing/u, "a thing written as spaces is refused");
  assert.throws(() => callComponent({ component: "math/balance@1", args: { question: "compare", left_boxes: 0, left_units: 1, left_groups: 1, right_boxes: 0, right_units: 2, right_groups: 1, left_thing: "a" } }, "content", failing), /'left_thing' is written only when question is compare_named/u);
  // The old route stays: things written as each pan's blocks with no number, and heavier.
  const old = callComponent({ component: "math/balance@1", args: { question: "compare", left_boxes: 0, left_units: 0, left_groups: 1, right_boxes: 0, right_units: 0, right_groups: 1, left_blocks: [{ label: "an apple" }], right_blocks: [{ label: "a pear" }], heavier: "right" } }, "content", failing);
  assert.deepEqual(pictureOf(old).pans, picture.pans);
  assert.equal(pictureOf(old).tilt, picture.tilt);
});

test("the model's parameters: value a practice target only; the takes and the division the learner's alone (decision 0042 §20)", () => {
  const model = Object.fromEntries(BALANCE_COMPONENT.signature.filter((parameter) => parameter.access === "adjustable").map((parameter) => [parameter.name, parameter.model ?? "set"]));
  assert.deepEqual(model, { value: "target", taken_boxes: "none", taken_units: "none", divided: "none", step: "set", reveal: "set" });
  // A recorded lesson's set of a take still plays.
  const card = callComponent({ component: "math/balance@1", args: { question: "solve", left_groups: 1, left_boxes: 2, left_units: 3, right_groups: 1, right_boxes: 0, right_units: 11 } }, "content", failing);
  assert.equal(lessonSet(card, "taken_units", 3).args.taken_units, 3);
});
