// Decision 0043 §8 and §17.2 (owner 2026-12-13): chance's trials, sample_space's steps and venn's placed are a lesson's
// sets only (`model: "sets"`). A lesson's set past what the card has is drawn as all, recorded, never refused (§6); a
// set on a question where the control is greyed is taken and changes nothing drawn; the learner's slider keeps the
// card's own range.
import test from "node:test";
import assert from "node:assert/strict";
import { applyLearnerSet, callComponent, parameterLimits, planLessonSet, type ComponentCardState, type JsonObject } from "../../core/src/index.js";
import { CHANCE_COMPONENT, SAMPLE_SPACE_COMPONENT, VENN_COMPONENT, SETTLED_ABOVE } from "../src/index.js";
import { stated } from "./chance-fixtures.js";

const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const coin = () => [{ label: "H", event: true }, { label: "T" }];
const die = () => [1, 2, 3, 4, 5, 6].map((number) => ({ label: String(number), number }));
const numbers = (n: number) => Array.from({ length: n }, (_u, i) => ({ label: String(i + 1), number: i + 1 }));
const call = (component: string, args: JsonObject) => callComponent({ component, args: stated(args) }) as ComponentCardState;
const reasons = (card: ComponentCardState) => (card.settled ?? []).map((record) => record.reason);

test("the three are a lesson's sets only, never the model's call or a practice target", () => {
  for (const [definition, name] of [[CHANCE_COMPONENT, "trials"], [SAMPLE_SPACE_COMPONENT, "steps"], [VENN_COMPONENT, "placed"]] as const) {
    const parameter = definition.signature.find((each) => each.name === name)!;
    assert.deepEqual([parameter.access, parameter.program, parameter.model, parameter.allowed?.max], ["adjustable", true, "sets", SETTLED_ABOVE], name);
  }
});

test("a lesson's set past the card's own count is drawn as all, recorded; the learner's slider keeps the card's range", () => {
  const trials = call("math/chance@1", { question: "trials", device: "coin", outcomes: coin() });
  const run = planLessonSet(CHANCE_COMPONENT, trials, "trials", 500, failing).card;
  assert.equal(run.args.trials, 200);
  assert.ok(reasons(run).includes("the fixed run has 200 results: all are shown"));
  assert.equal((run.derived as JsonObject & { trials: { n: number } }).trials.n, 200);
  assert.deepEqual(parameterLimits(CHANCE_COMPONENT, run, "trials"), { type: "integer", min: 0, max: 200 });
  assert.throws(() => applyLearnerSet(CHANCE_COMPONENT, trials, "trials", 201, failing));

  const grid = call("math/sample_space@1", { question: "count", first: coin(), second: die() });
  const listed = planLessonSet(SAMPLE_SPACE_COMPONENT, grid, "steps", 5000, failing).card;
  assert.equal(listed.args.steps, 12);
  assert.ok(reasons(listed).includes("the card has 12 outcomes: all are listed"));
  assert.equal(planLessonSet(SAMPLE_SPACE_COMPONENT, grid, "steps", 5, failing).card.args.steps, 5);

  const venn = call("math/venn@1", { question: "sort", sets: [{ label: "even", rule: "even" }], items: numbers(6) });
  const placed = planLessonSet(VENN_COMPONENT, venn, "placed", 50, failing).card;
  assert.equal(placed.args.placed, 6);
  assert.ok(reasons(placed).includes("the card has 6 items: all are placed"));
  // Below 0 is still refused, as for every count.
  assert.throws(() => planLessonSet(CHANCE_COMPONENT, trials, "trials", -1, failing));
});

test("a lesson's set where the control is greyed is taken and changes nothing drawn", () => {
  const die6 = call("math/chance@1", { question: "probability", device: "die", outcomes: die(), condition: "even" });
  const set = planLessonSet(CHANCE_COMPONENT, die6, "trials", 60, failing).card;
  assert.deepEqual(set.derived, { ...die6.derived });
  assert.equal(parameterLimits(CHANCE_COMPONENT, set, "trials")!.disabled, true);
  // sort with the answer kept back: placed is greyed (placing would show the answer); a lesson's set is taken and still places nothing.
  const hidden = call("math/venn@1", { question: "sort", reveal: false, sets: [{ label: "even", rule: "even" }], items: numbers(6) });
  const moved = planLessonSet(VENN_COMPONENT, hidden, "placed", 3, failing).card;
  assert.equal(moved.args.placed, 3);
  assert.equal(parameterLimits(VENN_COMPONENT, moved, "placed")!.disabled, true);
  // Nothing is placed while the answer is kept back: every item still waits.
  assert.deepEqual((moved.derived as JsonObject & { items: Array<{ placed: boolean }> }).items.map((item) => item.placed), [false, false, false, false, false, false]);
});
