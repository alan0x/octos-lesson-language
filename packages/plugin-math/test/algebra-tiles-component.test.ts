// Algebra tiles as a component (decision 0042 §5): its truth table (spec D2) over every question and the algebra-tile
// rows of §9. Each row checks the tiles of every step (as kind, sign, count and mark), the simplified expression and the
// facts; every card keeps its size under every step and every length of x, with every tile inside the tray; settled
// cases carry a record; only a term no tile is (x²y) and a coefficient past −20..20 are refused.
import test from "node:test";
import assert from "node:assert/strict";
import { applyLearnerSet, callComponent, componentCardFacts, learnerCanSet, parameterLimits, planLessonSet, type ComponentCardState, type JsonObject } from "../../core/src/index.js";
import {
  ALGEBRA_TILES_COMPONENT, ALGEBRA_TILES_STEPS, TILE_X_VALUES, TILES_DRAWN, flowTiles, planCounters, tileLabel,
  type AlgebraTilesPicture, type AlgebraTilesPlan, type CountersPicture, type TileZone,
} from "../src/index.js";

const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const call = (args: JsonObject) => callComponent({ component: "math/algebra_tiles@1", args }, "content", failing);
const pictureOf = (card: ComponentCardState) => card.derived as unknown as AlgebraTilesPicture;
const planOf = (card: ComponentCardState) => planCounters(card.derived as unknown as CountersPicture) as AlgebraTilesPlan;
const sizeOf = (card: ComponentCardState) => { const plan = planOf(card); return `${plan.width}×${plan.height}`; };
const factsOf = (card: ComponentCardState) => Object.fromEntries(componentCardFacts(card).map((fact) => [fact.name, fact]));
const reasons = (card: ComponentCardState) => (card.settled ?? []).map((record) => record.reason);
/** Terms as the model writes them: [coefficient, x, y]. */
const rows = (...terms: Array<[number, number?, number?]>) => terms.map(([coefficient, x, y]) => ({ coefficient, ...(x ? { x } : {}), ...(y ? { y } : {}) }));
/** A step's tiles: each zone's groups as "3x", "−5·1", "2x(removed)"; zones joined with " ‖ ". */
const stepText = (zones: readonly TileZone[]) => zones.map((zone) => zone.groups.map((group) => `${group.count}${tileLabel(group.kind, group.sign)}${group.mark ? `(${group.mark})` : ""}`).join(" ")).join(" ‖ ");

interface Row { args: JsonObject; steps: string[]; line: string; facts: Record<string, string> }

const TABLE: Record<string, Row> = {
  "collect 3x + 2 − x − 5": {
    args: { question: "collect", first: rows([3, 1], [2], [-1, 1], [-5]) },
    steps: ["3x 21 1−x 5−1", "3x 1−x 21 5−1", "1x(removed) 2x 1−x(removed) 21(removed) 2−1(removed) 3−1"],
    line: "3x + 2 − x − 5 = 2x − 3",
    facts: { simplified: "2x − 3", zero_pairs: "3", sentence: "3x + 2 − x − 5 = 2x − 3" },
  },
  "add (3x + 2) + (x − 5)": {
    args: { question: "add", first: rows([3, 1], [2]), second: rows([1, 1], [-5]) },
    steps: ["3x 21 ‖ 1x 5−1", "3x 21 1x 5−1", "4x 21 5−1", "4x 21(removed) 2−1(removed) 3−1"],
    line: "(3x + 2) + (x − 5) = 4x − 3",
    facts: { simplified: "4x − 3", zero_pairs: "2", sentence: "(3x + 2) + (x − 5) = 4x − 3" },
  },
  "subtract with zero pairs added first: (3x + 2) − (x − 5)": {
    args: { question: "subtract", first: rows([3, 1], [2]), second: rows([1, 1], [-5]) },
    steps: [
      "3x 21 ‖ 1x 5−1",
      "3x 21 5−1(added) 51(added) ‖ 1x 5−1",
      "1x(taken) 2x 21 5−1(taken) 51(added) ‖ 1x 5−1",
      "2x 71",
      "2x 71",
    ],
    line: "(3x + 2) − (x − 5) = 2x + 7",
    facts: { simplified: "2x + 7", zero_pairs: "0", added_pairs: "5", sentence: "(3x + 2) − (x − 5) = 2x + 7" },
  },
  "subtract a number from x: 2x − 3": {
    args: { question: "subtract", first: rows([2, 1]), second: rows([3]) },
    steps: ["2x ‖ 31", "2x 31(added) 3−1(added) ‖ 31", "2x 31(taken) 3−1(added) ‖ 31", "2x 3−1", "2x 3−1"],
    line: "2x − 3 = 2x − 3",
    facts: { simplified: "2x − 3", added_pairs: "3", zero_pairs: "0" },
  },
  "subtract with enough tiles: (5x + 4) − (2x + 1)": {
    args: { question: "subtract", first: rows([5, 1], [4]), second: rows([2, 1], [1]) },
    steps: ["5x 41 ‖ 2x 11", "5x 41 ‖ 2x 11", "2x(taken) 3x 11(taken) 31 ‖ 2x 11", "3x 31", "3x 31"],
    line: "(5x + 4) − (2x + 1) = 3x + 3",
    facts: { simplified: "3x + 3", added_pairs: "0" },
  },
  "result 0: collect x − x + 2 − 2": {
    args: { question: "collect", first: rows([1, 1], [-1, 1], [2], [-2]) },
    steps: ["1x 1−x 21 2−1", "1x 1−x 21 2−1", "1x(removed) 1−x(removed) 21(removed) 2−1(removed)"],
    line: "x − x + 2 − 2 = 0",
    facts: { simplified: "0", zero_pairs: "3" },
  },
  "result 0: (x² + 1) − (x² + 1)": {
    args: { question: "subtract", first: rows([1, 2], [1]), second: rows([1, 2], [1]) },
    steps: ["1x² 11 ‖ 1x² 11", "1x² 11 ‖ 1x² 11", "1x²(taken) 11(taken) ‖ 1x² 11", "", ""],
    line: "(x² + 1) − (x² + 1) = 0",
    facts: { simplified: "0", zero_pairs: "0", added_pairs: "0" },
  },
  "every tile: x², xy, y², x, y, 1 with negatives": {
    args: { question: "add", first: rows([1, 2], [2, 1, 1], [-1, 0, 2]), second: rows([-3, 1], [1, 0, 1], [4], [-1, 2]) },
    steps: ["1x² 2xy 1−y² ‖ 3−x 1y 41 1−x²", "1x² 2xy 1−y² 3−x 1y 41 1−x²", "1x² 1−x² 2xy 1−y² 3−x 1y 41", "1x²(removed) 1−x²(removed) 2xy 1−y² 3−x 1y 41"],
    line: "(x² + 2xy − y²) + (−3x + y + 4 − x²) = 2xy − y² − 3x + y + 4",
    facts: { simplified: "2xy − y² − 3x + y + 4", zero_pairs: "1" },
  },
  "a pile past twelve: 20x − 13": {
    args: { question: "collect", first: rows([20, 1], [-13]) },
    steps: ["20x 13−1", "20x 13−1", "20x 13−1"],
    line: "20x − 13 = 20x − 13",
    facts: { simplified: "20x − 13", zero_pairs: "0" },
  },
};

/** Every step and every length of x: the size never changes, and every tile and pile lies inside the tray. */
function sweep(card: ComponentCardState, at: string): number {
  const size = sizeOf(card), frame = JSON.stringify(card.frame);
  const last = pictureOf(card).last;
  assert.deepEqual(parameterLimits(ALGEBRA_TILES_COMPONENT, card, "step"), { type: "integer", min: 0, max: last }, at);
  const xs = parameterLimits(ALGEBRA_TILES_COMPONENT, card, "x");
  let states = 0;
  for (let step = 0; step <= last; step += 1) {
    assert.ok(learnerCanSet(ALGEBRA_TILES_COMPONENT, card, "step", step), `${at}: step ${step}`);
    const stepped = applyLearnerSet(ALGEBRA_TILES_COMPONENT, card, "step", step, failing);
    for (const x of xs ? TILE_X_VALUES : [2.5]) {
      const moved = xs ? applyLearnerSet(ALGEBRA_TILES_COMPONENT, stepped, "x", x, failing) : stepped;
      assert.equal(sizeOf(moved), size, `${at}: step ${step}, x ${x} keeps the size`);
      assert.equal(JSON.stringify(moved.frame), frame, `${at}: the frame stays`);
      const plan = planOf(moved);
      for (const zone of plan.zones) for (const group of zone.groups) {
        for (const tile of group.tiles) {
          const x0 = zone.at.x + tile.x, y0 = zone.at.y + tile.y;
          assert.ok(x0 >= plan.tray.x - 0.01 && y0 >= plan.tray.y - 0.01 && x0 + tile.width <= plan.tray.x + plan.tray.width + 0.01 && y0 + tile.height <= plan.tray.y + plan.tray.height + 0.01, `${at}: step ${step}, x ${x}: tile inside the tray`);
        }
        if (group.pile) assert.ok(zone.at.x + group.pile.x + 36 <= plan.tray.x + plan.tray.width + 0.01, `${at}: × n inside the tray`);
      }
      states += 1;
    }
  }
  return states;
}

test("truth table: collect, add and subtract, every step's tiles, the simplified expression and the facts", () => {
  let states = 0;
  for (const [at, row] of Object.entries(TABLE)) {
    const card = call(row.args);
    const picture = pictureOf(card);
    assert.deepEqual(picture.steps.map(stepText), row.steps, `${at}: steps`);
    assert.equal(picture.step, picture.last, `${at}: the lesson's default is the last step`);
    assert.equal(picture.last, ALGEBRA_TILES_STEPS[row.args.question as "collect"].length - 1, at);
    assert.equal(`${picture.result.lhs} = ${picture.result.rhs}`, row.line, `${at}: the line`);
    const facts = factsOf(card);
    for (const [name, text] of Object.entries(row.facts)) assert.equal(facts[name]?.text, text, `${at}: fact ${name}`);
    assert.equal(facts.simplified!.text, picture.result.rhs, `${at}: the fact and the line write the same expression`);
    assert.deepEqual(reasons(card), [], at);
    states += sweep(card, at);
  }
  assert.ok(states > 200, `${states} learner states`);
});

test("the steps' names (§14) and Length of x's value; the Steps slider defaults to the last step", () => {
  const card = call(TABLE["subtract with zero pairs added first: (3x + 2) − (x − 5)"]!.args);
  const address = (name: string) => ({ path: name, parameter: ALGEBRA_TILES_COMPONENT.signature.find((each) => each.name === name)! });
  assert.deepEqual([0, 1, 2, 3, 4].map((step) => ALGEBRA_TILES_COMPONENT.valueText!(card.args, card.frame, address("step"), step)), ["两个式子", "先加零对", "拿走第二个式子", "同类放在一起", "去掉零对"]);
  assert.equal(ALGEBRA_TILES_COMPONENT.valueText!(card.args, card.frame, address("x"), 2.5), "2.5");
  assert.equal(ALGEBRA_TILES_COMPONENT.unset!(card.args, address("step"), card.frame), 4);
  assert.deepEqual(parameterLimits(ALGEBRA_TILES_COMPONENT, card, "x"), { type: "number", min: 1.5, max: 5, step: 0.5 });
  // x and x² drawn at the length of x: at 2 an x tile is twice a unit tile's height, at 5 five times.
  for (const x of [2, 5]) {
    const plan = planOf(applyLearnerSet(ALGEBRA_TILES_COMPONENT, card, "x", x, failing));
    const tiles = plan.zones.flatMap((zone) => zone.groups.flatMap((group) => group.tiles));
    const unit = tiles.find((tile) => tile.kind === "1")!, xTile = tiles.find((tile) => tile.kind === "x")!;
    assert.ok(Math.abs(xTile.height / unit.height - x) < 1e-9 && Math.abs(xTile.width - unit.width) < 1e-9, `x = ${x}`);
  }
  // Expressions with no x: Length of x changes nothing, so it has no control.
  assert.equal(parameterLimits(ALGEBRA_TILES_COMPONENT, call({ question: "collect", first: rows([2, 0, 1], [3]) }), "x"), undefined);
});

test("a pile past twelve: one tile and × n; twelve still drawn one by one", () => {
  const card = call(TABLE["a pile past twelve: 20x − 13"]!.args);
  const plan = planOf(card);
  const groups = plan.zones.flatMap((zone) => zone.groups);
  assert.deepEqual(groups.map((group) => [group.tiles.length, Boolean(group.pile)]), [[1, true], [1, true]]);
  const twelve = flowTiles([{ kind: "1", sign: 1, count: TILES_DRAWN }, { kind: "x", sign: -1, count: TILES_DRAWN + 1 }], 520, 20, 2.5);
  assert.deepEqual(twelve.groups.map((group) => [group.tiles.length, Boolean(group.pile)]), [[12, false], [1, true]]);
});

test("§9: x²y and xy² are refused with words naming the six tiles; a coefficient past −20..20 by the allowed range", () => {
  for (const [x, y] of [[2, 1], [1, 2], [2, 2]]) {
    assert.throws(() => call({ question: "collect", first: [{ coefficient: 1, x, y }] }), /algebra tiles are only x², x, 1, y, y² and xy/u);
  }
  assert.throws(() => call({ question: "add", first: rows([1]), second: [{ coefficient: 2, x: 2, y: 1 }] }), /'second' has a term with x to the 2 and y to the 1/u);
  assert.throws(() => call({ question: "collect", first: rows([25, 1]) }), /'coefficient' is at most 20/u);
  assert.throws(() => call({ question: "collect", first: rows([-21]) }), /'coefficient' is at least -20/u);
  assert.throws(() => call({ question: "collect", first: [{ coefficient: 1.5 }] }), /'coefficient' is a whole number/u);
  assert.throws(() => call({ question: "add", first: rows([1]) }), /'second' is required when question is add or subtract/u);
  assert.ok(call({ question: "collect", first: [{ coefficient: 1, x: 1, y: 1 }] }));
  assert.throws(() => call({ question: "collect", first: rows(...Array.from({ length: 9 }, (): [number] => [1])) }), /'first' has 1 to 8 rows/u);
});

test("settled: a term of 0 draws nothing (a record); a lesson's step past the last and an x between steps are settled", () => {
  const zero = call({ question: "collect", first: rows([0, 1], [3]) });
  assert.deepEqual(reasons(zero), ["a term of 0 has no tiles: nothing is drawn for it"]);
  assert.deepEqual(pictureOf(zero).steps.map(stepText), ["31", "31", "31"]);
  const card = call(TABLE["collect 3x + 2 − x − 5"]!.args);
  const late = planLessonSet(ALGEBRA_TILES_COMPONENT, card, "step", 4, failing).card;
  assert.equal(late.args.step, 2);
  assert.deepEqual((late.settled ?? []).map((record) => record.reason), ["collect has steps 0 to 2"]);
  const between = planLessonSet(ALGEBRA_TILES_COMPONENT, card, "x", 2.3, failing).card;
  assert.equal(between.args.x, 2.5);
});

test("? while hidden; the facts read the lesson's values, never reveal or the learner's step", () => {
  const card = call({ ...TABLE["add (3x + 2) + (x − 5)"]!.args, reveal: false });
  assert.equal(pictureOf(card).result.hidden, true);
  const moved = applyLearnerSet(ALGEBRA_TILES_COMPONENT, applyLearnerSet(ALGEBRA_TILES_COMPONENT, card, "step", 0, failing), "x", 4, failing);
  assert.deepEqual(componentCardFacts(moved), componentCardFacts(call(TABLE["add (3x + 2) + (x − 5)"]!.args)));
});

test("card sizes over the table: the largest and smallest, and the smallest tile edge", () => {
  const cards = Object.values(TABLE).map((row) => call(row.args));
  const plans = cards.map((card) => planOf(card));
  for (const plan of plans) assert.equal(plan.width, 560);
  assert.ok(Math.min(...plans.map((plan) => plan.unit)) >= 20);
  // Twenty of one kind at the longest x (§ checks): every kind past twelve, as a pile.
  const most = call({ question: "subtract", first: rows([20, 2], [20, 1], [20], [20, 1, 1], [20, 0, 2], [20, 0, 1]), second: rows([-20, 2], [-20, 1], [-20], [-20, 1, 1], [-20, 0, 2], [-20, 0, 1]) });
  assert.ok(sweep(most, "every kind twenty") > 0);
  assert.ok(planOf(most).unit >= 20);
});

// Learn's browser check (2026-12-11): twelve of each kind, drawn one by one at x 5, made the unit 12 and the labels spilled
// out of the tiles. The unit is at least 20 and every tile's label fits on it (the view's least font, 9), at every step
// and length of x; a card that would not fit piles earlier than twelve.
test("every tile's label fits on its tile: twelve of each kind piles earlier at a legible unit", () => {
  const labelFits = (card: ComponentCardState, at: string) => {
    for (let step = 0; step <= pictureOf(card).last; step += 1) for (const x of TILE_X_VALUES) {
      const plan = planOf(applyLearnerSet(ALGEBRA_TILES_COMPONENT, applyLearnerSet(ALGEBRA_TILES_COMPONENT, card, "step", step, failing), "x", x, failing));
      assert.ok(plan.unit >= 20, `${at}: unit ${plan.unit}`);
      for (const zone of plan.zones) for (const group of zone.groups) for (const tile of group.tiles) {
        const label = tileLabel(tile.kind, tile.sign);
        assert.ok(9 * (label.length * 0.62 + 0.4) <= tile.width + 0.01, `${at}: step ${step}, x ${x}: ${label} fits a tile ${tile.width} wide`);
      }
    }
  };
  const twelve = call({ question: "add", first: rows([12, 2], [12, 1], [12]), second: rows([-12, 2], [-12, 1], [-12]) });
  labelFits(twelve, "twelve of each");
  assert.ok(sweep(twelve, "twelve of each") > 0);
  assert.ok(planOf(twelve).drawnMost < TILES_DRAWN, `piles earlier: ${planOf(twelve).drawnMost}`);
  for (const row of Object.values(TABLE)) labelFits(call(row.args), "table");
  // A small card keeps twelve drawn one by one.
  assert.equal(planOf(call({ question: "collect", first: rows([12], [-3, 1]) })).drawnMost, TILES_DRAWN);
});
