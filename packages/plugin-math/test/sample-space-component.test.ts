// The sample space as a component (decision 0043 §2): every row of its free table (FREE-TABLE.md "## sample_space"), each
// question, the grid and the tree, a bag without replacement, the tree past 36 leaves; every learner control swept over its
// range with the frame, the card's size and the facts unchanged; whole greyed (never hidden) unless the question is given
// with a given mark; the answer ? until reveal; every fact's text the card's own.
import test from "node:test";
import assert from "node:assert/strict";
import {
  adjustableAddresses, applyLearnerSet, callComponent, componentCardFacts, componentParameterValue, parameterLimits,
  type ComponentCardState, type JsonObject,
} from "../../core/src/index.js";
import {
  SAMPLE_SPACE_COMPONENT, SAMPLE_SPACE_WORDS, planCounters, renderCounters,
  sampleSpaceDecimalText, sampleSpacePercentText, sampleSpaceProbabilityText,
  type CountersPicture, type SampleSpacePicture, type SampleSpacePlan,
} from "../src/index.js";
import { sampleSpaceAnswer } from "../src/sample-space-view.js";

const ID = "math/sample_space@1";
const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const call = (args: JsonObject) => callComponent({ component: ID, args }, "content", failing);
// A call played back from recorded events (§20): a card a new call may no longer write (no event marked) still draws.
const recorded = (args: JsonObject) => callComponent({ component: ID, args }, "content", failing, undefined, { recorded: true });
const pictureOf = (card: ComponentCardState) => card.derived as unknown as SampleSpacePicture;
const planOf = (card: ComponentCardState) => planCounters(card.derived as unknown as CountersPicture) as SampleSpacePlan;
const sizeOf = (card: ComponentCardState) => { const plan = planOf(card); return `${plan.width}×${plan.height}`; };
const factsOf = (card: ComponentCardState) => Object.fromEntries(componentCardFacts(card).map((fact) => [fact.name, fact]));
const reasons = (card: ComponentCardState) => (card.settled ?? []).map((record) => record.reason);
const fill = (source: string, values: Record<string, string | number> = {}) => source.replace(/\{(\w+)\}/g, (token, name: string) => (values[name] == null ? token : String(values[name])));
const answerOf = (card: ComponentCardState) => sampleSpaceAnswer(fill, pictureOf(card));

const die = (marks: Record<number, JsonObject> = {}) => Array.from({ length: 6 }, (_, index) => ({ label: String(index + 1), number: index + 1, ...(marks[index + 1] ?? {}) }));
const coin = (marks: { H?: JsonObject; T?: JsonObject } = {}) => [{ label: "H", ...(marks.H ?? {}) }, { label: "T", ...(marks.T ?? {}) }];
const bag = (red: number, blue: number, marks: { red?: JsonObject; blue?: JsonObject } = {}) => [{ label: "red", count: red, ...(marks.red ?? {}) }, { label: "blue", count: blue, ...(marks.blue ?? {}) }];

/** Just enough SVG DOM to draw a card and read back its elements, classes, attributes and words. */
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
function drawn(card: ComponentCardState): FakeNode {
  const globals = globalThis as unknown as Record<string, unknown>;
  const saved = globals.document;
  globals.document = { createElementNS: (_ns: string, name: string) => new FakeNode(name) };
  try {
    const parent = new FakeNode("div");
    renderCounters(parent as unknown as HTMLElement, card.derived as unknown as Record<string, unknown>);
    return parent.children[0]!;
  } finally { globals.document = saved; }
}
const withClass = (svg: FakeNode, name: string) => svg.all().filter((node) => node.classes().includes(name));
const drawnAnswer = (svg: FakeNode) => withClass(svg, "sample-space-answer")[0]!.textContent;

/** Every box of the plan inside the card. */
function drawsInside(card: ComponentCardState, at: string): void {
  const plan = planOf(card);
  const boxes = [plan.answer, ...(plan.grid ? [plan.grid.caption, plan.grid.corner, plan.grid.body, ...plan.grid.columns, ...plan.grid.rows, ...plan.grid.cells] : []),
    ...(plan.tree ? [...plan.tree.nodes, ...plan.tree.captions, ...plan.tree.leaves.flatMap((leaf) => [leaf.text, leaf.p])] : []),
    ...(plan.branches ? [plan.branches.caption, ...plan.branches.nodes, ...plan.branches.each] : [])];
  for (const box of boxes) assert.ok(box.x >= -0.01 && box.y >= -0.01 && box.x + box.width <= plan.width + 0.01 && box.y + box.height <= plan.height + 0.01, `${at}: ${JSON.stringify(box)} inside ${plan.width}×${plan.height}`);
}

/** Every learner control over its whole range: the frame, the card's size and the facts stay; no single-value slider. */
function sweep(card: ComponentCardState, at: string): number {
  let states = 0;
  const size = sizeOf(card), frame = JSON.stringify(card.frame), facts = JSON.stringify(componentCardFacts(card));
  for (const address of adjustableAddresses(SAMPLE_SPACE_COMPONENT, card.args)) {
    const limits = parameterLimits(SAMPLE_SPACE_COMPONENT, card, address.path);
    assert.ok(limits, `${at} ${address.path}: every control is offered (greyed when not usable), never hidden`);
    const values = limits.type === "integer" ? Array.from({ length: limits.max - limits.min + 1 }, (_, index) => limits.min + index)
      : limits.type === "boolean" ? [true, false] : limits.type === "choice" ? [...limits.choices] : [];
    if (limits.type === "integer") assert.ok(limits.max > limits.min, `${at} ${address.path}: no slider with a single value`);
    for (const value of values) {
      // A greyed control is not the learner's; its value is still swept as a lesson's set would be (it plays).
      const moved: ComponentCardState = limits.disabled ? { ...card, args: { ...card.args, [address.path]: value }, derived: SAMPLE_SPACE_COMPONENT.derive({ ...card.args, [address.path]: value }, card.frame) } : applyLearnerSet(SAMPLE_SPACE_COMPONENT, card, address.path, value, failing);
      assert.equal(JSON.stringify(moved.frame), frame, `${at} ${address.path} = ${String(value)}: the frame stays`);
      assert.equal(sizeOf(moved), size, `${at} ${address.path} = ${String(value)}: the card keeps its size`);
      assert.equal(JSON.stringify(componentCardFacts(moved)), facts, `${at} ${address.path} = ${String(value)}: the facts read the lesson's values`);
      states += 1;
    }
  }
  return states;
}

test("count: a coin and a die make 12 outcomes, every one listed in the grid (the coin across, the die down); the answer is the count", () => {
  const card = call({ question: "count", first: coin(), second: die() });
  const picture = pictureOf(card);
  assert.equal(picture.view, "grid");
  assert.equal(picture.total, 12);
  assert.deepEqual(picture.grid!.columns.map((each) => each.label), ["H", "T"]);
  assert.deepEqual(picture.grid!.rows.map((each) => each.label), ["1", "2", "3", "4", "5", "6"]);
  assert.equal(picture.grid!.cells.length, 12);
  // Column by column: H with 1 to 6, then T.
  assert.deepEqual(picture.outcomes.slice(0, 7).map((each) => each.labels.join("")), ["H1", "H2", "H3", "H4", "H5", "H6", "T1"]);
  assert.ok(picture.outcomes.every((each) => each.listed), "steps unset: every outcome listed");
  const facts = factsOf(card);
  assert.equal(facts.answer!.value, 12);
  assert.equal(facts.outcomes!.text, "12");
  assert.equal(answerOf(card), fill(SAMPLE_SPACE_WORDS.count, { count: 12 }));
  const svg = drawn(card);
  assert.equal(drawnAnswer(svg), answerOf(card));
  assert.equal(withClass(svg, "sample-space-cell").length, 12);
  assert.equal(card.settled, undefined, "nothing to settle");
  drawsInside(card, "coin and die");
});

test("probability with combine sum: two dice, a sum of 7 is 6 of 36 outcomes, 1/6; the cells write the sums", () => {
  const card = call({ question: "probability", first: die(), second: die(), combine: "sum", condition: "equal", number: 7 });
  const picture = pictureOf(card), facts = factsOf(card);
  assert.equal(picture.answer.event, 6);
  assert.deepEqual(picture.answer.p, [1, 6]);
  assert.equal(facts.answer!.text, "1/6");
  assert.equal(facts.probability!.text, "1/6 ≈ 0.167 ≈ 16.7%");
  assert.equal(facts.event_outcomes!.text, "(1, 6), (2, 5), (3, 4), (4, 3), (5, 2), (6, 1)");
  const svg = drawn(card);
  const texts = withClass(svg, "sample-space-cell-text").map((node) => node.textContent);
  assert.equal(texts.length, 36);
  assert.equal(texts.filter((text) => text === "7").length, 6, "the grid is the sum table");
  assert.equal(withClass(svg, "sample-space-cell-event").length, 6);
  assert.equal(drawnAnswer(svg), fill(SAMPLE_SPACE_WORDS.probability, { event: 6, total: 36, p: "1/6 ≈ 0.167 ≈ 16.7%" }));
});

test("difference is the larger less the smaller; product; even, odd, prime and multiple_of (0: only 0)", () => {
  const count = (args: JsonObject) => pictureOf(call({ question: "probability", first: die(), second: die(), ...args })).answer.event;
  assert.equal(count({ combine: "difference", condition: "equal", number: 1 }), 10, "|a − b| = 1: 10 outcomes, both orders");
  assert.equal(count({ combine: "difference", condition: "equal", number: 0 }), 6);
  assert.equal(count({ combine: "product", condition: "at_least", number: 30 }), 3, "5×6, 6×5, 6×6");
  assert.equal(count({ combine: "sum", condition: "even" }), 18);
  assert.equal(count({ combine: "sum", condition: "odd" }), 18);
  assert.equal(count({ combine: "sum", condition: "prime" }), 15, "2, 3, 5, 7, 11: 1 + 2 + 4 + 6 + 2");
  assert.equal(count({ combine: "sum", condition: "multiple_of", number: 4 }), 9, "4, 8, 12: 3 + 5 + 1");
  assert.equal(count({ combine: "sum", condition: "more_than", number: 10 }), 3);
  assert.equal(count({ combine: "sum", condition: "less_than", number: 4 }), 3);
  assert.equal(count({ combine: "sum", condition: "at_most", number: 3 }), 3);
  const zero = call({ question: "probability", first: [{ label: "0", number: 0 }, { label: "1", number: 1 }], second: [{ label: "0", number: 0 }, { label: "2", number: 2 }], combine: "product", condition: "multiple_of", number: 0 });
  assert.equal(pictureOf(zero).answer.event, 3, "products 0, 0, 0, 2: three are 0");
  assert.ok(reasons(zero).some((reason) => /only multiple of 0 is 0/u.test(reason)));
});

test("free table: probability or given with nothing marked and combine none: the event is empty, count 0, probability 0; fact", () => {
  // A new call marks its event (§20, owner 2026-12-14): refused by name, with reveal for holding the answer back; a number
  // rule (combine) is its event, and count asks none.
  for (const question of ["probability", "given"]) {
    assert.throws(() => call({ question, first: coin(), second: coin() }), /content\/args: question is \w+ and no outcome carries event: true \(combine is none\): .*marked event: true when the card is created.*reveal: false/);
    assert.throws(() => call({ question, first: coin(), second: coin(), not: true }), /no outcome carries event: true/);
    call({ question, first: die(), second: die(), combine: "sum", condition: "equal", number: 7 });
  }
  // Without replacement the marks are read by row place: a mark past the bag's rows marks nothing.
  assert.throws(() => call({ question: "probability", first: [{ label: "A" }, { label: "B" }], second: [{ label: "A" }, { label: "B" }, { label: "C", event: true }], replace: false }), /no outcome carries event: true/);
  // A card recorded before (played back) draws as it was drawn.
  for (const question of ["probability", "given"]) {
    const card = recorded({ question, first: coin(), second: coin() });
    const picture = pictureOf(card), facts = factsOf(card);
    assert.equal(picture.answer.event, 0, question);
    assert.deepEqual(picture.answer.p, [0, 1], question);
    assert.equal(facts.answer!.text, "0", question);
    assert.ok(reasons(card).some((reason) => /no outcome is marked event/u.test(reason)), question);
    assert.match(String(facts.notes!.text), /the event has no outcome/u, question);
  }
  // Not of nothing marked: every outcome, said so.
  const all = recorded({ question: "probability", first: coin(), second: coin(), not: true });
  assert.deepEqual(pictureOf(all).answer.p, [1, 1]);
  assert.ok(reasons(all).some((reason) => /not takes every outcome/u.test(reason)));
  // count asks no event: nothing to say.
  assert.equal(call({ question: "count", first: coin(), second: coin() }).settled, undefined);
});

test("free table: given with no given mark: the whole is every outcome; fact", () => {
  const card = call({ question: "given", first: coin({ H: { event: true } }), second: coin() });
  const picture = pictureOf(card), facts = factsOf(card);
  assert.equal(picture.answer.given, 4);
  assert.deepEqual(picture.answer.p, [1, 2]);
  assert.equal(picture.outlined, false, "nothing outlined: no given mark");
  assert.ok(reasons(card).some((reason) => /the whole is every outcome/u.test(reason)));
  assert.match(String(facts.given!.meaning), /no given mark/u);
});

test("free table: a stage with no marks under and takes any outcome; or takes any marked stage's", () => {
  const and = call({ question: "probability", first: coin({ H: { event: true } }), second: die() });
  assert.equal(pictureOf(and).answer.event, 6, "H with any face");
  assert.deepEqual(pictureOf(and).answer.p, [1, 2]);
  const both = call({ question: "probability", join: "and", first: coin({ H: { event: true } }), second: die({ 6: { event: true } }) });
  assert.equal(pictureOf(both).answer.event, 1, "H and 6");
  const or = call({ question: "probability", first: coin({ H: { event: true } }), second: die({ 6: { event: true } }), join: "or" });
  assert.equal(pictureOf(or).answer.event, 7, "H, or 6: 6 + 1");
  assert.deepEqual(pictureOf(or).answer.p, [7, 12]);
  // Three coins, at least one head: or over the three stages; its complement by not is all tails.
  const three = { question: "probability", first: coin({ H: { event: true } }), second: coin({ H: { event: true } }), third: coin({ H: { event: true } }), join: "or" };
  assert.deepEqual(pictureOf(call(three)).answer.p, [7, 8]);
  assert.deepEqual(pictureOf(call({ ...three, not: true })).answer.p, [1, 8]);
});

test("free table: combine decides by the number rule; marks are not used (fact); a row with no number is outside (fact)", () => {
  const card = call({ question: "probability", first: [{ label: "1", number: 1, event: true }, { label: "2", number: 2 }, { label: "joker" }], second: die(), combine: "sum", condition: "at_least", number: 7, join: "or" });
  const picture = pictureOf(card);
  // 1 + 6; 2 + 5, 2 + 6; the joker has no number: outside.
  assert.equal(picture.answer.event, 3);
  const said = reasons(card);
  assert.ok(said.some((reason) => /event marks are not used/u.test(reason)), "marks not used");
  // join with a number rule is read as nothing, with no note (owner 2026-12-14: Coach asks every create for join).
  assert.ok(!said.some((reason) => /join/u.test(reason)), "no note on join");
  assert.doesNotMatch(String(factsOf(card).notes!.text), /join/u);
  assert.ok(said.some((reason) => /a row with no number is outside the event \(first: joker\)/u.test(reason)));
  assert.match(String(factsOf(card).notes!.text), /joker/u);
  const svg = drawn(card);
  assert.ok(withClass(svg, "sample-space-cell-text").some((node) => node.textContent === "–"), "a cell with no number writes –");
});

test("free table: combine with no number for a rule that takes one: no outcome meets it (fact); even takes none", () => {
  const card = call({ question: "probability", first: die(), second: die(), combine: "sum", condition: "at_least" });
  assert.equal(pictureOf(card).answer.event, 0);
  assert.ok(reasons(card).some((reason) => /needs the rule.s number, and none is written: no outcome is in the event/u.test(reason)));
  // The default condition is equal, which takes a number too.
  assert.equal(pictureOf(call({ question: "probability", first: die(), second: die(), combine: "sum" })).answer.event, 0);
  const even = call({ question: "probability", first: die(), second: die(), combine: "sum", condition: "even", number: 5 });
  assert.equal(pictureOf(even).answer.event, 18);
  assert.ok(reasons(even).some((reason) => /even takes no number/u.test(reason)));
  const unused = call({ question: "probability", first: coin({ H: { event: true } }), second: coin(), condition: "even", number: 3 });
  assert.ok(reasons(unused).some((reason) => /condition is not used/u.test(reason)));
  assert.ok(reasons(unused).some((reason) => /number is not used/u.test(reason)));
});

test("free table: replace false: every stage draws from the first stage's bag less what was drawn; 3 red 2 blue, both red is 3/5 × 2/4 = 3/10", () => {
  const card = call({ question: "probability", join: "and", first: bag(3, 2, { red: { event: true } }), second: bag(3, 2, { red: { event: true } }), replace: false, view: "tree" });
  const picture = pictureOf(card), facts = factsOf(card);
  assert.equal(picture.total, 4, "red red, red blue, blue red, blue blue");
  assert.deepEqual(picture.answer.p, [3, 10]);
  assert.equal(picture.uniform, false);
  assert.equal(facts.probability!.text, "3/10 = 0.3 = 30%");
  assert.match(String(facts.probability!.meaning), /multiplied along/u);
  // Not equally likely (owner 2026-12-13, 0043 §17.6): the row writes only P, never "1 of 4 outcomes".
  assert.equal(drawnAnswer(drawn(card)), fill(SAMPLE_SPACE_WORDS.probabilityUnequal, { p: "3/10 = 0.3 = 30%" }));
  assert.doesNotMatch(drawnAnswer(drawn(card)), /4/u);
  const givenUnequal = call({ question: "given", first: bag(3, 2, { red: { given: true } }), second: bag(3, 2, { red: { event: true } }), replace: false, view: "tree" });
  assert.match(drawnAnswer(drawn(givenUnequal)), /^已知时事件的概率 P = /u);
  // The branches as drawn: 3/5 then 2/4 (unreduced: what is left over what is left in all).
  const nodes = picture.tree!.nodes;
  assert.deepEqual(nodes.filter((node) => node.depth === 1).map((node) => node.p), [[3, 5], [2, 5]]);
  assert.deepEqual(nodes.filter((node) => node.depth === 2 && node.parent === 0).map((node) => node.p), [[2, 4], [2, 4]]);
  assert.deepEqual(nodes.filter((node) => node.depth === 2 && node.parent === 3).map((node) => node.p), [[3, 4], [1, 4]]);
  assert.deepEqual(picture.outcomes.map((each) => each.p), [[6, 20], [6, 20], [6, 20], [2, 20]]);
  assert.equal(card.settled, undefined, "the second stage repeats the bag: nothing to say");
  // Later stages' own rows are not used, said when they differ; their marks are read by row place.
  const differ = call({ question: "probability", first: bag(3, 2), second: [{ label: "green", count: 7 }, { label: "blue", count: 2, event: true }], replace: false });
  assert.equal(pictureOf(differ).total, 4);
  assert.deepEqual(pictureOf(differ).grid!.rows.map((row) => row.label), ["red", "blue"], "the bag's rows, not the second stage's");
  assert.deepEqual(pictureOf(differ).answer.p, [2, 5], "second blue: 3/5 × 2/4 + 2/5 × 1/4");
  assert.ok(reasons(differ).some((reason) => /second stage's own rows are not used/u.test(reason)));
});

test("replace false with one of each: choosing 2 of 4 makes 12 outcomes; the grid crosses out the cells no draw reaches", () => {
  const people = ["Ann", "Ben", "Cy", "Di"].map((label) => ({ label }));
  const card = call({ question: "count", first: people, second: people, replace: false });
  const picture = pictureOf(card);
  assert.equal(picture.total, 12);
  assert.equal(picture.grid!.cells.filter((cell) => cell === null).length, 4, "the diagonal");
  assert.ok(picture.uniform);
  const svg = drawn(card);
  assert.equal(withClass(svg, "sample-space-cell-impossible").length, 4);
  assert.equal(withClass(svg, "sample-space-cross").length, 4);
});

test("free table: replace false with more stages than counters: every branch ends when the bag is empty (fact)", () => {
  const card = call({ question: "count", first: [{ label: "A" }, { label: "B" }], second: [{ label: "A" }, { label: "B" }], third: [{ label: "A" }, { label: "B" }], replace: false });
  const picture = pictureOf(card);
  assert.equal(picture.view, "tree");
  assert.equal(picture.stages, 2, "two draws empty the bag");
  assert.equal(picture.total, 2);
  assert.deepEqual(picture.outcomes.map((each) => each.labels), [["A", "B"], ["B", "A"]]);
  assert.ok(reasons(card).some((reason) => /every branch ends when the bag is empty, after 2 draws/u.test(reason)));
  // A bag of 1 and 2 drawn three times: red, blue, blue only through blue first or second.
  const three = call({ question: "count", first: bag(1, 2), second: bag(1, 2), third: bag(1, 2), replace: false });
  assert.deepEqual(pictureOf(three).outcomes.map((each) => each.labels.join(" ")), ["red blue blue", "blue red blue", "blue blue red"]);
  assert.deepEqual(pictureOf(three).outcomes.map((each) => each.p), [[2, 6], [2, 6], [2, 6]]);
});

test("free table: three stages with view grid: the tree (fact); two stages with view tree: the tree", () => {
  const card = call({ question: "count", first: coin(), second: coin(), third: coin(), view: "grid" });
  assert.equal(pictureOf(card).view, "tree");
  assert.equal(pictureOf(card).total, 8);
  assert.ok(reasons(card).some((reason) => /three stages are drawn as a tree/u.test(reason)));
  assert.equal(call({ question: "count", first: coin(), second: coin(), third: coin() }).settled, undefined, "no grid asked: nothing to say");
  const tree = call({ question: "count", first: coin(), second: die(), view: "tree" });
  assert.equal(pictureOf(tree).view, "tree");
  assert.equal(pictureOf(tree).tree!.nodes.length, 2 + 12);
  const svg = drawn(tree);
  assert.equal(withClass(svg, "sample-space-leaf-text").length, 12);
  assert.equal(withClass(svg, "sample-space-branch").length, 14);
  assert.deepEqual(withClass(svg, "sample-space-leaf-p").map((node) => node.textContent).slice(0, 2), ["1/12", "1/12"]);
  drawsInside(tree, "coin and die tree");
});

test("free table: over 36 leaves the tree draws the first stage with × n each: three dice (216), and a 12 × 12 tree (144)", () => {
  const dice = call({ question: "probability", join: "and", first: die({ 6: { event: true } }), second: die({ 6: { event: true } }), third: die({ 6: { event: true } }) });
  const picture = pictureOf(dice);
  assert.equal(picture.view, "collapsed");
  assert.equal(picture.total, 216);
  assert.deepEqual(picture.branches!.map((branch) => branch.each), [36, 36, 36, 36, 36, 36]);
  assert.deepEqual(picture.answer.p, [1, 216]);
  assert.ok(reasons(dice).some((reason) => /216 outcomes: the tree draws the first stage/u.test(reason)));
  assert.equal(factsOf(dice).view!.text, "tree, first stage, × n each");
  const svg = drawn(dice);
  assert.deepEqual(withClass(svg, "sample-space-each").map((node) => node.textContent), Array(6).fill(fill(SAMPLE_SPACE_WORDS.each, { n: 36 })));
  drawsInside(dice, "three dice");
  const twelve = Array.from({ length: 12 }, (_, index) => ({ label: `s${index + 1}`, number: index + 1 }));
  const wide = call({ question: "count", first: twelve, second: twelve, view: "tree" });
  assert.equal(pictureOf(wide).view, "collapsed");
  assert.deepEqual(pictureOf(wide).branches!.map((branch) => branch.each), Array(12).fill(12));
  drawsInside(wide, "12 × 12 tree");
  // Exactly 36 leaves is still a full tree.
  assert.equal(pictureOf(call({ question: "count", first: die(), second: die(), view: "tree" })).view, "tree");
  // Without replacement the branches may hold different numbers.
  const uneven = call({ question: "count", first: bag(1, 3).concat([{ label: "green", count: 4 }, { label: "white", count: 1 }]), second: bag(1, 3), third: bag(1, 3), replace: false });
  const each = pictureOf(uneven).branches!.map((branch) => branch.each);
  assert.equal(each.reduce((sum, n) => sum + n, 0), pictureOf(uneven).total);
  assert.notEqual(new Set(each).size, 1, `${each.join(", ")}: per branch`);
});

test("given: the event within the given outcomes; outlined; the whole control greys the rest without changing the answer", () => {
  // Two dice, given the first is 6: a sum of at least 10 is 3 of 6.
  const args = { question: "given", first: die({ 6: { given: true } }), second: die(), combine: "sum", condition: "at_least", number: 10 };
  const card = call(args);
  const picture = pictureOf(card), facts = factsOf(card);
  assert.equal(picture.answer.given, 6);
  assert.equal(picture.answer.both, 3);
  assert.deepEqual(picture.answer.p, [1, 2]);
  assert.equal(facts.conditional!.text, "1/2 = 0.5 = 50%");
  assert.equal(facts.answer!.text, "1/2");
  assert.equal(facts.event!.value, 6, "the event alone: sums 10, 11, 12");
  assert.equal(picture.outlined, true);
  assert.equal(picture.outcomes.filter((each) => each.given).length, 6);
  assert.equal(picture.greyed, false, "whole: all by default");
  assert.equal(answerOf(card), fill(SAMPLE_SPACE_WORDS.given, { given: 6, both: 3, p: "1/2 = 0.5 = 50%" }));
  const limits = parameterLimits(SAMPLE_SPACE_COMPONENT, card, "whole")!;
  assert.deepEqual(limits, { type: "choice", choices: ["all", "given"], disabled: false });
  const whole = applyLearnerSet(SAMPLE_SPACE_COMPONENT, card, "whole", "given", failing);
  assert.equal(pictureOf(whole).greyed, true);
  assert.equal(pictureOf(whole).outcomes.filter((each) => each.muted).length, 30);
  assert.equal(answerOf(whole), answerOf(card), "the answer is the same: only the drawing greys");
  assert.equal(withClass(drawn(whole), "sample-space-cell-muted").length, 30);
  assert.equal(withClass(drawn(whole), "sample-space-cell-given").length, 6);
  // Given marks across stages join with and: first 6 and second 6.
  const both = call({ question: "given", first: die({ 6: { given: true, event: true } }), second: die({ 6: { given: true } }) });
  assert.equal(pictureOf(both).answer.given, 1);
  assert.deepEqual(pictureOf(both).answer.p, [1, 1]);
});

test("given whose given outcomes cannot happen (not put back): no probability, fact; whole stays usable", () => {
  const card = call({ question: "given", first: [{ label: "red", given: true, event: true }, { label: "blue" }], second: [{ label: "red", given: true }, { label: "blue" }], replace: false });
  const picture = pictureOf(card);
  assert.equal(picture.answer.p, null);
  assert.equal(picture.answer.given, 0);
  assert.ok(reasons(card).some((reason) => /the given outcomes cannot happen/u.test(reason)));
  assert.equal(factsOf(card).answer!.value, null);
  assert.equal(answerOf(card), fill(SAMPLE_SPACE_WORDS.givenNone));
});

test("whole is greyed (never hidden) unless the question is given with a given mark; a stored given draws as all", () => {
  const cases: Array<[string, JsonObject]> = [
    ["count", { question: "count", first: coin({ H: { given: true } }), second: coin() }],
    ["probability", { question: "probability", first: coin({ H: { event: true, given: true } }), second: coin() }],
    ["given with no given mark", { question: "given", first: coin({ H: { event: true } }), second: coin() }],
  ];
  for (const [name, args] of cases) {
    const card = call(args);
    assert.deepEqual(parameterLimits(SAMPLE_SPACE_COMPONENT, card, "whole"), { type: "choice", choices: ["all", "given"], disabled: true }, name);
    const stored = SAMPLE_SPACE_COMPONENT.derive({ ...card.args, whole: "given" }, card.frame) as unknown as SampleSpacePicture;
    assert.equal(stored.greyed, false, `${name}: drawn as all`);
    assert.ok(stored.outcomes.every((each) => !each.muted), name);
  }
  // A given mark on another question is said not used.
  assert.ok(reasons(call(cases[1]![1])).some((reason) => /given marks are not used/u.test(reason)));
});

test("steps: unset lists every outcome (the control reads the count); 0 to the count, one at a time in the listing order", () => {
  const card = call({ question: "probability", first: coin({ H: { event: true } }), second: die(), view: "tree" });
  assert.equal(componentParameterValue(card, "steps"), 12, "unset: all listed");
  assert.deepEqual(parameterLimits(SAMPLE_SPACE_COMPONENT, card, "steps"), { type: "integer", min: 0, max: 12 });
  const address = adjustableAddresses(SAMPLE_SPACE_COMPONENT, card.args).find((each) => each.path === "steps")!;
  assert.equal(SAMPLE_SPACE_COMPONENT.valueText!(card.args, card.frame, address, 5), "5 / 12");
  const five = applyLearnerSet(SAMPLE_SPACE_COMPONENT, card, "steps", 5, failing);
  const picture = pictureOf(five);
  assert.deepEqual(picture.outcomes.map((each) => each.listed), [...Array(5).fill(true), ...Array(7).fill(false)]);
  assert.equal(picture.listed, 5);
  const svg = drawn(five);
  assert.equal(withClass(svg, "sample-space-leaf-text").length, 5, "only the listed leaves are written");
  assert.equal(withClass(svg, "sample-space-leaf-pending").length, 7);
  assert.equal(withClass(svg, "sample-space-node").filter((node) => node.classes().includes("sample-space-pending")).length, 8, "H's 6, T and T's six faces: not reached yet");
  assert.equal(answerOf(five), answerOf(card), "the answer is the whole's, whatever is listed");
  const none = applyLearnerSet(SAMPLE_SPACE_COMPONENT, card, "steps", 0, failing);
  assert.equal(withClass(drawn(none), "sample-space-leaf-text").length, 0);
  // The grid fills column by column; past 36 leaves each branch counts what is listed under it.
  const grid = applyLearnerSet(SAMPLE_SPACE_COMPONENT, call({ question: "count", first: coin(), second: die() }), "steps", 7, failing);
  assert.equal(withClass(drawn(grid), "sample-space-cell-text").length, 7);
  const dice = applyLearnerSet(SAMPLE_SPACE_COMPONENT, call({ question: "count", first: die(), second: die(), third: die() }), "steps", 40, failing);
  assert.deepEqual(pictureOf(dice).branches!.map((branch) => branch.listed), [36, 4, 0, 0, 0, 0]);
  assert.equal(withClass(drawn(dice), "sample-space-each")[1]!.textContent, fill(SAMPLE_SPACE_WORDS.eachListed, { n: 36, listed: 4 }));
});

test("the answer is ? until reveal: every number of the row", () => {
  for (const [question, more] of [["count", {}], ["probability", { combine: "sum", condition: "equal", number: 7 }], ["given", { first: die({ 1: { given: true } }), combine: "sum", condition: "equal", number: 7 }]] as const) {
    const card = call({ question, first: die(), second: die(), ...more, reveal: false });
    const picture = pictureOf(card);
    assert.equal(picture.answer.hidden, true, question);
    const svg = drawn(card);
    assert.doesNotMatch(drawnAnswer(svg), /\d/u, `${question}: ${drawnAnswer(svg)}`);
    assert.match(drawnAnswer(svg), /\?/u, question);
    const shown = applyLearnerSet(SAMPLE_SPACE_COMPONENT, card, "reveal", true, failing);
    assert.match(drawnAnswer(drawn(shown)), /\d/u, question);
    // The facts are the lesson's answer whether shown or not.
    assert.deepEqual(componentCardFacts(card), componentCardFacts(shown), question);
  }
});

test("the probability as written: lowest terms, a decimal and a percent, exact when they stop, ≈ when they do not", () => {
  assert.equal(sampleSpaceProbabilityText([9, 36]), "1/4 = 0.25 = 25%");
  assert.equal(sampleSpaceProbabilityText([1, 3]), "1/3 ≈ 0.333 ≈ 33.3%");
  assert.equal(sampleSpaceProbabilityText([1, 8]), "1/8 = 0.125 = 12.5%");
  assert.equal(sampleSpaceProbabilityText([0, 36]), "0");
  assert.equal(sampleSpaceProbabilityText([36, 36]), "1");
  assert.equal(sampleSpaceDecimalText([1, 16]), "0.0625");
  assert.equal(sampleSpacePercentText([1, 16]), "6.25%");
  assert.equal(sampleSpaceDecimalText([1, 6]), "≈ 0.167");
  assert.equal(sampleSpacePercentText([2, 3]), "≈ 66.7%");
});

test("the card's size never follows the learner: steps, whole and reveal over their ranges, on every view, 216 and 144 leaves included", () => {
  const twelve = Array.from({ length: 12 }, (_, index) => ({ label: `s${index + 1}`, number: index + 1, ...(index === 0 ? { given: true } : {}) }));
  const cases: Array<[string, JsonObject]> = [
    ["coin and die grid", { question: "count", first: coin(), second: die() }],
    ["two dice sum, given", { question: "given", first: die({ 6: { given: true } }), second: die(), combine: "sum", condition: "at_least", number: 10, reveal: false }],
    ["bag tree", { question: "probability", first: bag(3, 2, { red: { event: true } }), second: bag(3, 2), replace: false, view: "tree" }],
    ["three coins", { question: "probability", first: coin({ H: { event: true } }), second: coin(), third: coin({ T: { given: true } }) }],
    ["three dice", { question: "given", first: die({ 1: { given: true } }), second: die(), third: die({ 6: { event: true } }) }],
    ["12 × 12 tree", { question: "given", first: twelve, second: twelve.map((row, index) => (index === 11 ? { ...row, event: true } : row)), view: "tree" }],
    ["12 × 12 grid", { question: "given", first: twelve, second: twelve, combine: "sum", condition: "prime" }],
    ["bag empties", { question: "count", first: [{ label: "A" }, { label: "B" }], second: [{ label: "A" }, { label: "B" }], third: [{ label: "A" }, { label: "B" }], replace: false }],
  ];
  let states = 0;
  for (const [name, args] of cases) {
    const card = call(args);
    drawsInside(card, name);
    states += sweep(card, name);
    // And with the controls moved first, the sweep again.
    const moved = applyLearnerSet(SAMPLE_SPACE_COMPONENT, card, "steps", 1, failing);
    assert.equal(sizeOf(moved), sizeOf(card), name);
    states += sweep(moved, `${name} after steps 1`);
  }
  assert.ok(states > 1000, `${states} states`);
});

test("the facts are the card's own writing, and the frame holds only lesson values", () => {
  const card = call({ question: "probability", join: "and", first: coin({ H: { event: true } }), second: coin({ H: { event: true } }) });
  const facts = factsOf(card);
  assert.deepEqual(Object.keys(facts), ["outcomes", "answer", "event", "event_in_words", "probability", "decimal", "percent", "event_outcomes", "view"]);
  assert.equal(facts.event_in_words!.text, "first: H and second: H");
  assert.equal(facts.answer!.text, "1/4");
  assert.equal(facts.answer!.value, 0.25);
  assert.equal(facts.decimal!.text, "0.25");
  assert.equal(facts.percent!.text, "25%");
  assert.equal(facts.event_outcomes!.text, "(H, H)");
  assert.equal(drawnAnswer(drawn(card)), fill(SAMPLE_SPACE_WORDS.probability, { event: 1, total: 4, p: facts.probability!.text }));
  assert.deepEqual(card.frame, { view: "grid", outcomes: 4 });
  // Every learner value missing from the signature's schema side: the controls are the program's.
  // steps a lesson's set may move (owner 2026-12-13, 0043 §8: a demonstration), never a practice target; whole the learner's alone.
  for (const [name, model] of [["steps", "sets"], ["whole", "none"]] as const) {
    const parameter = SAMPLE_SPACE_COMPONENT.signature.find((each) => each.name === name)!;
    assert.equal(parameter.program, true, name);
    assert.equal(parameter.model, model, name);
  }
});

test("only empty required content is refused: fewer than two rows in a stage", () => {
  assert.throws(() => call({ question: "count", first: [{ label: "H" }], second: coin() }), /2 to 12 rows/u);
  assert.throws(() => call({ question: "count", first: coin() }), /'second' is required/u);
  // An empty title is read as left out.
  const card = call({ question: "count", first: coin(), second: coin(), title: "  " });
  assert.equal(pictureOf(card).label, undefined);
});

test("not with combine takes the outcomes whose number the rule does not take; a row or rule with no number stays outside", () => {
  const not7 = call({ question: "probability", first: die(), second: die(), combine: "sum", condition: "equal", number: 7, not: true });
  assert.equal(pictureOf(not7).answer.event, 30);
  assert.deepEqual(pictureOf(not7).answer.p, [5, 6]);
  const joker = call({ question: "probability", first: [{ label: "1", number: 1 }, { label: "joker" }], second: die(), combine: "sum", condition: "equal", number: 7, not: true });
  assert.equal(pictureOf(joker).answer.event, 5, "1 with every face but 6; the joker's six outcomes outside");
  assert.ok(reasons(joker).some((reason) => /outside the event, with not as well \(first: joker\)/u.test(reason)));
  const none = call({ question: "probability", first: die(), second: die(), combine: "sum", condition: "at_least", not: true });
  assert.equal(pictureOf(none).answer.event, 0);
  assert.ok(reasons(none).some((reason) => /no outcome is in the event, with not as well/u.test(reason)));
});

test("count states no event or probability: the facts are the count, the view and what the card did", () => {
  assert.deepEqual(Object.keys(factsOf(call({ question: "count", first: coin({ H: { event: true } }), second: die() }))), ["outcomes", "answer", "view"]);
  assert.deepEqual(Object.keys(factsOf(call({ question: "count", first: die(), second: die(), third: die() }))), ["outcomes", "answer", "view", "notes"]);
});

test("the Steps readout is ? while the answer is hidden", () => {
  for (const question of ["count", "probability", "given"]) {
    const card = call({ question, first: coin({ H: { event: true, given: true } }), second: die(), reveal: false });
    const address = adjustableAddresses(SAMPLE_SPACE_COMPONENT, card.args).find((each) => each.path === "steps")!;
    assert.equal(SAMPLE_SPACE_COMPONENT.valueText!(card.args, card.frame, address, 12), "?", question);
    const shown = applyLearnerSet(SAMPLE_SPACE_COMPONENT, card, "reveal", true, failing);
    assert.equal(SAMPLE_SPACE_COMPONENT.valueText!(shown.args, shown.frame, address, 12), "12 / 12", question);
  }
});

test("long labels are never left out: 24 letters or 24 Chinese characters on a 12-column grid, a three-stage tree and past 36 leaves", () => {
  const latin = (k: number) => `${String.fromCharCode(65 + k)}${"abcdefghijklmnopqrstuvwxyz".slice(0, 23)}`;
  const chinese = (k: number) => `${"甲乙丙丁戊己庚辛壬癸子丑"[k]}${"番茄汤配烤鸡肉三明治和新鲜的水果沙拉一份".slice(0, 23)}`;
  for (const [name, label] of [["latin", latin], ["chinese", chinese]] as const) {
    const rows = (count: number) => Array.from({ length: count }, (_, k) => ({ label: label(k) }));
    const cases: Array<[string, JsonObject, number]> = [
      ["12-column grid", { question: "count", first: rows(12), second: rows(3) }, 12 + 3 + 36],
      ["4-column grid", { question: "count", first: rows(4), second: rows(4) }, 4 + 4 + 16],
      ["three-stage tree", { question: "count", first: rows(2), second: rows(3), third: rows(3) }, 2 + 6 + 18 + 18],
      ["past 36 leaves", { question: "count", first: rows(12), second: rows(12), third: rows(2) }, 12 + 12],
    ];
    for (const [at, args, least] of cases) {
      const card = call(args);
      const svg = drawn(card);
      const texts = svg.all().filter((node) => node.tagName === "text" && ["sample-space-head-text", "sample-space-cell-text", "sample-space-node-text", "sample-space-leaf-text", "sample-space-each"].some((name) => node.classes().includes(name)));
      assert.ok(texts.length >= least, `${name} ${at}: ${texts.length} texts, at least ${least}`);
      for (const text of texts) {
        assert.ok(text.textContent.replace(/…/u, "").length >= 1, `${name} ${at}: a text is written`);
        assert.ok(Number(text.getAttribute("font-size")) >= 7, `${name} ${at}: ${text.textContent} at ${text.getAttribute("font-size")}`);
      }
      // A cell's or a header's whole text is kept when it is shortened.
      for (const text of texts.filter((node) => node.textContent.endsWith("…"))) assert.ok(text.getAttribute("data-text"), `${name} ${at}: the whole text kept`);
      drawsInside(card, `${name} ${at}`);
    }
  }
});
