// The venn card as a component (decision 0043 §3): every row of its free table (FREE-TABLE.md "## venn"), each question,
// the number rules at 0, 1 and below 0, nesting for every number or catalogue shape (never from the items), every
// three-set layout with exactly the regions its rules allow, the frame and the card's size unchanged under every learner
// control, the worst-case fits, the facts (never the learner's values), the limits (greyed, never hidden) and the answer
// kept back until reveal in the drawn SVG.
import test from "node:test";
import assert from "node:assert/strict";
import {
  adjustableAddresses, applyLearnerSet, callComponent, componentCardFacts, parameterLimits, planLessonSet,
  type ComponentCardState, type JsonObject,
} from "../../core/src/index.js";
import {
  VENN_COMPONENT, VENN_SHAPES, VENN_SHAPE_CATALOGUE, VENN_SHAPE_RULES, VENN_WORDS, planCounters, renderCounters,
  numberHolds, ruleInside, vennStructure, possibleRegions, regionText,
  type CountersPicture, type VennPicture, type VennPlan, type VennSet, type VennLayout, type VennBox,
} from "../src/index.js";
import { VENN_GEOMETRY } from "../src/venn-plan.js";
import { VENN_SHAPE_POINTS, vennAnswerLine, vennRegionWords } from "../src/venn-view.js";

const ID = "math/venn@1";
const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const call = (args: JsonObject) => callComponent({ component: ID, args }, "content", failing);
const pictureOf = (card: ComponentCardState) => card.derived as unknown as VennPicture;
const planOf = (card: ComponentCardState) => planCounters(card.derived as unknown as CountersPicture) as VennPlan;
const sizeOf = (card: ComponentCardState) => { const plan = planOf(card); return `${plan.width}×${plan.height}`; };
const factsOf = (card: ComponentCardState) => Object.fromEntries(componentCardFacts(card).map((fact) => [fact.name, fact]));
const reasons = (card: ComponentCardState) => (card.settled ?? []).map((record) => record.reason);
const fill = (source: string, values: Record<string, string | number> = {}) => source.replace(/\{(\w+)\}/g, (token, name: string) => (values[name] == null ? token : String(values[name])));
const numbers = (list: readonly number[], more: (n: number) => JsonObject = () => ({})) => list.map((n) => ({ label: String(n), number: n, ...more(n) }));
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, k) => from + k);
const set = (label: string, rule: string, number?: number): JsonObject => ({ label, rule, ...(number !== undefined ? { number } : {}) });
const EVEN = set("Even", "even"), THREE = set("Multiples of 3", "multiple_of", 3);
const regionOf = (card: ComponentCardState, label: string) => pictureOf(card).items.find((item) => item.label === label)!.region;

/** Just enough SVG DOM to draw a card and read back its elements, classes, attributes and words. */
class FakeNode {
  children: FakeNode[] = [];
  attributes = new Map<string, string>();
  dataset: Record<string, string> = {};
  textContent = "";
  constructor(readonly tagName: string) {}
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  removeAttribute(name: string): void { this.attributes.delete(name); }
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
const texts = (svg: FakeNode) => svg.all().filter((node) => node.tagName === "text").map((node) => node.textContent);
const say = (source: string, values?: Record<string, string | number>) => fill(source, values);

/** The region code at a point of a loops plan (−1 on a line), as the plan reads it. */
function codeAt(plan: VennPlan, x: number, y: number): number {
  let code = 0;
  for (const loop of plan.loops) {
    const d = Math.hypot(x - loop.cx, y - loop.cy);
    if (Math.abs(d - loop.r) < 0.5) return -1;
    if (d < loop.r) code |= 1 << loop.set;
  }
  return code;
}
const centre = (box: VennBox) => [box.x + box.width / 2, box.y + box.height / 2] as const;
const inside = (box: VennBox, outer: VennBox) => box.x >= outer.x - 0.01 && box.y >= outer.y - 0.01 && box.x + box.width <= outer.x + outer.width + 0.01 && box.y + box.height <= outer.y + outer.height + 0.01;
const meets = (a: VennBox, b: VennBox) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Every item's spot is in its own region (its centre always; `whole`: the chip wholly, no two chips meeting). */
function spotsInRegions(card: ComponentCardState, at: string, whole = true): void {
  const picture = pictureOf(card), plan = planOf(card);
  picture.items.forEach((item, index) => {
    const spot = plan.spots[index]!;
    assert.ok(inside(spot, plan.universe), `${at}: ${item.label} inside the rectangle`);
    if (picture.view === "carroll") {
      const cell = plan.cells!.find((each) => each.region === item.region)!;
      assert.ok(inside(spot, cell.box), `${at}: ${item.label} in its cell`);
      return;
    }
    const [x, y] = centre(spot);
    assert.equal(codeAt(plan, x, y), item.region, `${at}: ${item.label}'s spot is in its region`);
    if (!whole) return;
    for (const [px, py] of [[spot.x, spot.y], [spot.x + spot.width, spot.y], [spot.x, spot.y + spot.height], [spot.x + spot.width, spot.y + spot.height]] as const) {
      assert.equal(codeAt(plan, px, py), item.region, `${at}: ${item.label}'s chip wholly in its region`);
    }
    plan.spots.forEach((other, k) => { if (k !== index) assert.ok(!meets(spot, other), `${at}: ${item.label} and ${picture.items[k]!.label} apart`); });
  });
  plan.slots.forEach((slot, index) => assert.ok(inside(slot, plan.tray), `${at}: ${picture.items[index]!.label}'s slot in the waiting row`));
  assert.ok(inside(plan.tray, { x: 0, y: 0, width: plan.width, height: plan.height }), `${at}: the waiting row inside the card`);
  for (const line of plan.answers) assert.ok(line.y < plan.height, `${at}: an answer line inside the card`);
}

/**
 * Every learner control over its range, with the answer switch both ways: the frame, the card's size, every item's two
 * places and the facts stay; the controls are never hidden.
 */
function sweep(card: ComponentCardState, at: string): number {
  let states = 0;
  const size = sizeOf(card), frame = JSON.stringify(card.frame), facts = JSON.stringify(componentCardFacts(card));
  const places = JSON.stringify([planOf(card).spots, planOf(card).slots, planOf(card).lists, planOf(card).list, planOf(card).tray]);
  const visit = (moved: ComponentCardState, label: string) => {
    assert.equal(JSON.stringify(moved.frame), frame, `${label}: the frame stays`);
    assert.equal(sizeOf(moved), size, `${label}: the card keeps its size`);
    assert.equal(JSON.stringify([planOf(moved).spots, planOf(moved).slots, planOf(moved).lists, planOf(moved).list, planOf(moved).tray]), places, `${label}: every item keeps its two places, the list its room`);
    assert.equal(JSON.stringify(componentCardFacts(moved)), facts, `${label}: the facts read the lesson's values`);
    for (const address of adjustableAddresses(VENN_COMPONENT, moved.args)) assert.ok(parameterLimits(VENN_COMPONENT, moved, address.path), `${label}: ${address.path} is never hidden`);
    states += 1;
  };
  const count = pictureOf(card).items.length;
  for (const reveal of [true, false]) {
    for (const labels of [false, true]) {
      for (let placed = 0; placed <= count; placed += 1) {
        // Set directly on the arguments (a disabled control is still set by a replay): the drawing follows, the size does not.
        const moved = { ...card, args: { ...card.args, reveal, labels, placed }, derived: VENN_COMPONENT.derive({ ...card.args, reveal, labels, placed }, card.frame) };
        visit(moved, `${at} reveal ${reveal} labels ${labels} placed ${placed}`);
      }
    }
  }
  // And through the learner's own entry, within the limits.
  for (let placed = 0; placed <= count; placed += 1) visit(applyLearnerSet(VENN_COMPONENT, card, "placed", placed, failing), `${at} learner placed ${placed}`);
  return states;
}

test("the venn card arrives in math 0.26.0 and is drawn as a counters picture named Venn diagram", () => {
  assert.equal(VENN_COMPONENT.plugin.version, "0.26.0");
  assert.equal(VENN_COMPONENT.feature, "plugin:math/venn@1");
  const card = call({ question: "sort", sets: [EVEN], items: numbers([1, 2]) });
  assert.equal(pictureOf(card).picture, "venn");
  assert.equal(drawn(card).getAttribute("aria-label"), VENN_WORDS.name);
});

test("the number rules at 0, 1, below 0 and past n: factor_of from 1; multiple_of, even and odd below 0 too; square from 0; prime above 1", () => {
  const holds = (rule: string, k: number, n?: number) => numberHolds(rule as never, n, k);
  assert.deepEqual(range(-6, 13).filter((k) => holds("factor_of", k, 12)), [1, 2, 3, 4, 6, 12]);
  assert.deepEqual(range(-6, 13).filter((k) => holds("multiple_of", k, 3)), [-6, -3, 0, 3, 6, 9, 12]);
  assert.deepEqual(range(-4, 4).filter((k) => holds("even", k)), [-4, -2, 0, 2, 4]);
  assert.deepEqual(range(-4, 4).filter((k) => holds("odd", k)), [-3, -1, 1, 3], "−3 % 2 is −1 in JavaScript: still odd");
  assert.deepEqual(range(-4, 30).filter((k) => holds("prime", k)), [2, 3, 5, 7, 11, 13, 17, 19, 23, 29]);
  assert.deepEqual(range(-4, 26).filter((k) => holds("square", k)), [0, 1, 4, 9, 16, 25]);
  assert.equal(holds("prime", 99991), true, "a prime near the top of the range");
  assert.equal(holds("prime", 100000), false);
  assert.equal(holds("factor_of", 0, 12), false, "0 is no factor");
  assert.equal(holds("factor_of", 3), false, "factor_of with no n holds nothing");
  assert.equal(holds("multiple_of", 0), false, "multiple_of with no n holds nothing");
});

test("free table: a number rule and an item with no number: outside that set; the fact lists the items", () => {
  const card = call({ question: "sort", sets: [EVEN, set("Spotty", "stated")], items: [{ label: "4", number: 4 }, { label: "cat", in_second: true }, { label: "dog" }] });
  assert.equal(regionOf(card, "4"), 1);
  assert.equal(regionOf(card, "cat"), 2, "outside Even, in the stated set");
  assert.equal(regionOf(card, "dog"), 0);
  assert.equal(factsOf(card).no_number!.text, "cat; dog");
  assert.ok(reasons(card).includes("an item with no number is outside every set with a number rule"));
  spotsInRegions(card, "no number");
});

test("free table: a shape rule and an item with no shape: outside that set; the fact lists the items", () => {
  const card = call({ question: "sort", sets: [set("Four sides", "four_sides")], items: [{ label: "square", shape: "square" }, { label: "12", number: 12 }] });
  assert.equal(regionOf(card, "square"), 1);
  assert.equal(regionOf(card, "12"), 0);
  assert.equal(factsOf(card).no_shape!.text, "12");
  assert.ok(reasons(card).includes("an item with no shape is outside every set with a shape rule"));
});

test("free table: factor_of or multiple_of with no number: the set holds no item; the fact says so; nothing nests in it", () => {
  for (const rule of ["factor_of", "multiple_of"]) {
    const card = call({ question: "sort", sets: [set("Mystery", rule), EVEN], items: numbers([1, 2, 3, 4, 6, 12]) });
    assert.ok(pictureOf(card).items.every((item) => !(item.region & 1)), `${rule}: no item in it`);
    assert.equal(factsOf(card).empty_rules!.text, "Mystery");
    assert.equal(pictureOf(card).layout, "two", `${rule}: an empty rule is drawn overlapping, never nested`);
    assert.ok(reasons(card).includes("factor_of or multiple_of with no number: the set holds no item"));
  }
});

test("free table: an item in no set sits outside the loops, inside the rectangle", () => {
  const card = call({ question: "sort", sets: [EVEN, THREE], items: numbers([1, 5, 7]) });
  const plan = planOf(card);
  for (const index of [0, 1, 2]) {
    assert.equal(pictureOf(card).items[index]!.region, 0);
    assert.equal(codeAt(plan, ...centre(plan.spots[index]!)), 0);
  }
  spotsInRegions(card, "no set");
});

test("free table: an empty overlap is drawn and empty, never hidden (even and odd)", () => {
  const card = call({ question: "sort", sets: [EVEN, set("Odd", "odd")], items: numbers([1, 2, 3, 4]) });
  const picture = pictureOf(card);
  assert.equal(picture.layout, "two", "even and odd overlap: their overlap is drawn");
  assert.deepEqual(picture.regions, [0, 1, 2, 3]);
  assert.ok(!picture.items.some((item) => item.region === 3));
  assert.match(factsOf(card).counts!.text, /in Even and Odd: 0/u);
  const plan = planOf(card);
  // The lens is there: a point between the two centres is in both loops.
  assert.equal(codeAt(plan, (plan.loops[0]!.cx + plan.loops[1]!.cx) / 2, plan.loops[0]!.cy), 3);
});

test("free table: three sets with an empty region: all 8 regions drawn", () => {
  const card = call({ question: "sort", sets: [EVEN, THREE, set("Square", "square")], items: numbers([1, 2, 3, 4, 6]) });
  assert.equal(pictureOf(card).layout, "three");
  assert.deepEqual(pictureOf(card).regions, range(0, 7));
  assert.equal(factsOf(card).counts!.text.split("; ").length, 8);
  assert.match(factsOf(card).counts!.text, /in Even, Multiples of 3 and Square: 0/u);
  spotsInRegions(card, "three");
});

test("free table: place with no item asked: every item placed; the fact says no item is asked", () => {
  const card = call({ question: "place", sets: [EVEN], items: numbers([1, 2]), reveal: false });
  assert.ok(pictureOf(card).items.every((item) => item.placed && !item.hidden));
  assert.deepEqual(pictureOf(card).answers, []);
  assert.equal(factsOf(card).asked!.meaning, "no item is asked: every item is placed");
  assert.ok(reasons(card).includes("place with no item asked: every item is placed"));
});

test("free table: place with several asked: each asked item's region is ? until reveal", () => {
  const args = { question: "place", sets: [EVEN, THREE], items: numbers([1, 2, 3, 6, 9], (n) => ({ asked: n === 6 || n === 9 })), reveal: false };
  const hidden = call(args);
  const picture = pictureOf(hidden);
  assert.deepEqual(picture.answers, [3, 4]);
  assert.deepEqual(picture.items.map((item) => [item.placed, item.hidden]), [[true, false], [true, false], [true, false], [false, true], [false, true]]);
  assert.deepEqual(picture.answers.map((index) => vennAnswerLine(say, picture, index)), ["6：?", "9：?"]);
  const svg = drawn(hidden);
  assert.deepEqual(withClass(svg, "venn-answer").map((node) => node.textContent), ["6：?", "9：?"]);
  assert.equal(withClass(svg, "venn-ask-mark").length, 2, "each asked item waits with a ?");
  assert.deepEqual(withClass(svg, "venn-item-asked").map((node) => node.getAttribute("data-region")), ["waiting", "waiting"]);
  const shown = call({ ...args, reveal: true });
  assert.deepEqual(withClass(drawn(shown), "venn-answer").map((node) => node.textContent), ["6：在Even和Multiples of 3里", "9：只在Multiples of 3里"]);
  assert.equal(factsOf(shown).asked!.text, "6: in Even and Multiples of 3; 9: in Multiples of 3 only");
  assert.equal(factsOf(hidden).asked!.text, factsOf(shown).asked!.text, "facts never read reveal");
  assert.equal(sizeOf(hidden), sizeOf(shown));
});

test("free table: carroll with one set: two columns; with three sets: loops (VENN); both stated as a fact", () => {
  const one = call({ question: "sort", view: "carroll", sets: [EVEN], items: numbers([1, 2, 3]) });
  assert.equal(pictureOf(one).view, "carroll");
  assert.deepEqual(planOf(one).cells!.map((cell) => cell.region), [1, 0], "in it, not in it");
  assert.equal(factsOf(one).view!.text, "two columns: in it and not in it");
  spotsInRegions(one, "carroll one");
  const three = call({ question: "sort", view: "carroll", sets: [EVEN, THREE, set("Square", "square")], items: numbers([1, 2, 3]) });
  assert.equal(pictureOf(three).view, "loops", "the corner tag reads VENN");
  assert.equal(pictureOf(three).layout, "three");
  assert.equal(factsOf(three).view!.text, "loops: a Carroll diagram is a table of two sets");
  assert.ok(reasons(three).includes("a Carroll diagram is a table of two sets: three sets are drawn as loops"));
  const two = call({ question: "sort", view: "carroll", sets: [EVEN, THREE], items: numbers([1, 2, 3, 6]) });
  assert.equal(pictureOf(two).view, "carroll");
  assert.equal(factsOf(two).view, undefined);
  // A 2 × 2 table: in A / not A across, in B / not B down; 6 in both, 1 in neither.
  const cell = (label: string) => planOf(two).cells!.find((each) => inside(planOf(two).spots[pictureOf(two).items.findIndex((item) => item.label === label)]!, each.box))!.region;
  assert.deepEqual(["6", "2", "3", "1"].map(cell), [3, 1, 2, 0]);
  const svg = drawn(two);
  assert.deepEqual(withClass(svg, "venn-head").map((node) => node.textContent), ["Even", "不是Even", "Multiples of 3", "不是Multiples of 3"]);
});

test("free table: in_* on a set that is not stated (or not there) is not used; the fact says so", () => {
  const card = call({ question: "sort", sets: [EVEN, set("Red", "stated")], items: [{ label: "3", number: 3, in_first: true, in_second: true, in_third: true }] });
  assert.equal(regionOf(card, "3"), 2, "in_first is not read on Even; in_second is the stated set's");
  assert.equal(factsOf(card).unused_marks!.text, "3: in_first; 3: in_third");
  assert.ok(reasons(card).includes("in_first, in_second or in_third on a set that is not stated: not used"));
});

test("a set's number on a rule that does not read it, and asked off place: not used, stated", () => {
  const card = call({ question: "sort", sets: [set("Even", "even", 7)], items: numbers([2], () => ({ asked: true })) });
  assert.equal(factsOf(card).unused_numbers!.text, "Even");
  assert.equal(factsOf(card).unused_asked!.text, "asked");
  assert.equal(pictureOf(card).items[0]!.asked, false);
  assert.equal(pictureOf(card).items[0]!.placed, true);
});

test("sort: every item placed in its region, one at a time by placed; with the answer kept back, every item waits and placed is greyed", () => {
  const args = { question: "sort", sets: [EVEN, THREE], items: numbers(range(1, 12)) };
  const card = call(args);
  assert.deepEqual(pictureOf(card).items.map((item) => item.region), [0, 1, 2, 1, 0, 3, 0, 1, 2, 1, 0, 3]);
  assert.ok(pictureOf(card).items.every((item) => item.placed));
  assert.equal(VENN_COMPONENT.unset!(card.args, adjustableAddresses(VENN_COMPONENT, card.args).find((a) => a.path === "placed")!, card.frame), 12);
  const three = applyLearnerSet(VENN_COMPONENT, card, "placed", 3, failing);
  assert.deepEqual(pictureOf(three).items.map((item) => item.placed), range(1, 12).map((n) => n <= 3));
  assert.deepEqual(withClass(drawn(three), "venn-item-placed").map((node) => node.getAttribute("data-item")), ["0", "1", "2"]);
  assert.deepEqual(parameterLimits(VENN_COMPONENT, card, "placed"), { type: "integer", min: 0, max: 12, disabled: false });
  const hidden = call({ ...args, reveal: false });
  assert.ok(pictureOf(hidden).items.every((item) => !item.placed && item.hidden));
  assert.equal(withClass(drawn(hidden), "venn-item-placed").length, 0, "no region drawn while kept back");
  assert.deepEqual(parameterLimits(VENN_COMPONENT, hidden, "placed"), { type: "integer", min: 0, max: 12, disabled: true });
  assert.deepEqual(parameterLimits(VENN_COMPONENT, card, "labels"), { type: "boolean", disabled: true }, "labels is greyed off rule, never hidden");
  assert.equal(factsOf(card).regions!.text.split("; ")[5], "6: in Even and Multiples of 3");
  assert.equal(factsOf(card).counts!.text, "in no set: 4; in Even only: 4; in Multiples of 3 only: 2; in Even and Multiples of 3: 2");
  assert.equal(factsOf(card).set_counts!.text, "Even: 6; Multiples of 3: 4");
  const text = (value: number) => VENN_COMPONENT.valueText!(card.args, card.frame, adjustableAddresses(VENN_COMPONENT, card.args).find((a) => a.path === "placed")!, value);
  assert.equal(text(3), "3 / 12");
});

test("rule: the sets' labels are ? until the learner's labels switch or reveal; every item is placed; labels usable only on rule", () => {
  const args = { question: "rule", sets: [set("Four sides", "four_sides"), set("A right angle", "right_angle")], items: VENN_SHAPES.map((shape) => ({ label: shape, shape })), reveal: false };
  const hidden = call(args);
  assert.ok(pictureOf(hidden).sets.every((each) => each.hidden));
  assert.ok(pictureOf(hidden).items.every((item) => item.placed), "the sorting is seen");
  const svg = drawn(hidden);
  assert.deepEqual(withClass(svg, "venn-set-label").map((node) => node.textContent), ["?", "?"]);
  for (const label of ["Four sides", "A right angle"]) assert.ok(!texts(svg).some((each) => each.includes(label)), `${label} is not drawn while kept back`);
  assert.deepEqual(parameterLimits(VENN_COMPONENT, hidden, "labels"), { type: "boolean", disabled: false });
  const shown = applyLearnerSet(VENN_COMPONENT, hidden, "labels", true, failing);
  assert.deepEqual(withClass(drawn(shown), "venn-set-label").map((node) => node.textContent), ["Four sides", "A right angle"]);
  assert.deepEqual(withClass(drawn(call({ ...args, reveal: true })), "venn-set-label").map((node) => node.textContent), ["Four sides", "A right angle"]);
  assert.deepEqual(parameterLimits(VENN_COMPONENT, call({ ...args, reveal: true }), "labels"), { type: "boolean", disabled: true }, "labels greyed while the answer shows them");
  assert.equal(regionOf(hidden, "square"), 3);
  assert.equal(regionOf(hidden, "rectangle"), 3);
  assert.equal(regionOf(hidden, "kite"), 1);
  assert.equal(regionOf(hidden, "right_triangle"), 2);
  assert.equal(regionOf(hidden, "circle"), 0);
  assert.equal(factsOf(hidden).rules!.text, "Four sides: shapes with exactly four sides; A right angle: shapes with at least one right angle");
  assert.match(factsOf(hidden).rules!.meaning, /the answer/u);
  // The switch is ignored on every other question.
  const sorted = call({ question: "sort", sets: [EVEN], items: numbers([1]), labels: true, reveal: false });
  assert.ok(pictureOf(sorted).sets.every((each) => !each.hidden));
});

test("nesting is drawn when one rule is inside another for every number (multiple_of 4 inside even; factor_of 6 inside factor_of 12), never from the items", () => {
  const inside4 = call({ question: "sort", sets: [EVEN, set("Multiples of 4", "multiple_of", 4)], items: numbers([1, 2, 4]) });
  assert.equal(pictureOf(inside4).layout, "two_nested");
  assert.deepEqual(pictureOf(inside4).roles, [0, 1]);
  assert.deepEqual(pictureOf(inside4).regions, [0, 1, 3], "no region in Multiples of 4 and not in Even");
  assert.equal(factsOf(inside4).nested!.text, "Multiples of 4 inside Even");
  spotsInRegions(inside4, "nested");
  const factors = call({ question: "sort", sets: [set("Factors of 6", "factor_of", 6), set("Factors of 12", "factor_of", 12)], items: numbers([1, 2, 3, 4, 6, 12]) });
  assert.equal(pictureOf(factors).layout, "two_nested");
  assert.deepEqual(pictureOf(factors).roles, [1, 0], "the outer is the second set");
  // Items that happen to fit inside another set are not nested: 2 and 4 are both even, but the rules are not inside.
  const items = call({ question: "sort", sets: [set("Factors of 4", "factor_of", 4), EVEN], items: numbers([2, 4]) });
  assert.equal(pictureOf(items).layout, "two", "factor 1 of 4 is odd: not inside even, whatever the items");
  const stated = call({ question: "sort", sets: [set("A", "stated"), set("B", "stated")], items: [{ label: "x", in_first: true, in_second: true }] });
  assert.equal(pictureOf(stated).layout, "two", "stated sets never nest");
  const ask = (a: VennSet, b: VennSet) => ruleInside(a, b);
  const r = (rule: string, number?: number): VennSet => ({ label: rule, rule: rule as never, ...(number !== undefined ? { number } : {}) });
  assert.equal(ask(r("multiple_of", 999), r("odd")), false, "1998 is a multiple of 999 and even");
  assert.equal(ask(r("prime"), r("odd")), false, "2");
  assert.equal(ask(r("multiple_of", 6), r("multiple_of", 3)), true);
  assert.equal(ask(r("multiple_of", 3), r("multiple_of", 6)), false);
  assert.equal(ask(r("factor_of", 9), r("odd")), true);
  assert.equal(ask(r("factor_of", 1), r("square")), true);
  assert.equal(ask(r("square"), r("multiple_of", 1)), true);
  assert.equal(ask(r("even"), r("multiple_of", 2)), true);
  assert.equal(ask(r("factor_of", 12), r("factor_of", 8)), false);
  assert.equal(ask(r("multiple_of", 4), r("factor_of", 1000)), false, "0 is a multiple, never a factor");
  assert.equal(ask(r("prime"), r("four_sides")), false, "a number rule and a shape rule never nest");
  assert.equal(ask(r("regular"), r("equal_sides")), true);
  assert.equal(ask(r("factor_of"), r("even")), false, "a rule with no n never nests");
});

test("two rules holding the same items (even, multiple_of 2) are drawn nested, the later inside the earlier, stated", () => {
  const card = call({ question: "sort", sets: [EVEN, set("Multiples of 2", "multiple_of", 2)], items: numbers([1, 2]) });
  assert.equal(pictureOf(card).layout, "two_nested");
  assert.deepEqual(pictureOf(card).roles, [0, 1]);
  assert.equal(factsOf(card).same!.text, "Even and Multiples of 2");
  assert.ok(reasons(card).includes("two rules hold the same items for every number or shape: the later set is drawn inside the earlier"));
});

test("the shape catalogue: every property is the drawn figure's; the inclusions between properties are regular ⊂ equal sides ⊂ symmetry", () => {
  const holds: Array<string> = [];
  for (const a of VENN_SHAPE_RULES) for (const b of VENN_SHAPE_RULES) {
    if (a !== b && ruleInside({ label: a, rule: a }, { label: b, rule: b })) holds.push(`${a} ⊂ ${b}`);
  }
  assert.deepEqual(holds, ["equal_sides ⊂ symmetry", "regular ⊂ equal_sides", "regular ⊂ symmetry"]);
  assert.deepEqual(VENN_SHAPES.filter((shape) => VENN_SHAPE_CATALOGUE[shape].four_sides), ["square", "rectangle", "rhombus", "parallelogram", "trapezoid", "kite"]);
  assert.deepEqual(VENN_SHAPES.filter((shape) => VENN_SHAPE_CATALOGUE[shape].right_angle), ["square", "rectangle", "right_triangle"]);
  assert.deepEqual(VENN_SHAPES.filter((shape) => VENN_SHAPE_CATALOGUE[shape].regular), ["square", "equilateral", "pentagon", "hexagon"]);
  for (const shape of VENN_SHAPES) assert.equal(VENN_SHAPE_CATALOGUE[shape].four_sides, VENN_SHAPE_CATALOGUE[shape].sides === 4, shape);
  const card = call({ question: "sort", sets: [set("Symmetry", "symmetry"), set("Equal sides", "equal_sides"), set("Regular", "regular")], items: VENN_SHAPES.map((shape) => ({ label: shape, shape })) });
  assert.equal(pictureOf(card).layout, "three_chain");
  assert.deepEqual(pictureOf(card).roles, [0, 1, 2]);
  assert.match(factsOf(card).shapes!.text, /(^|; )kite: exactly four sides, at least one line of symmetry(;|$)/u);
  // Shape chips are wide: the rings that cannot hold theirs at 14 show a count, the items listed.
  assert.equal(clearOrCrowded(card, "shapes chain"), "crowded");
  assert.equal(withClass(drawn(card), "venn-shape").length, VENN_SHAPES.length, "each shape item drawn with its shape, a listed one too");
  const listed = planOf(card).lists.flatMap((list) => list.entries);
  assert.ok(listed.length > 0 && listed.every((entry) => entry.icon && entry.icon.x + entry.icon.width <= entry.x - entry.width / 2), "a listed shape item's figure at its left");
  const waiting = drawn({ ...card, derived: VENN_COMPONENT.derive({ ...card.args, placed: 0 }, card.frame) });
  assert.equal(withClass(waiting, "venn-shape").length, VENN_SHAPES.length, "each shape item drawn with its shape while it waits");
});

test("each catalogue figure as drawn has exactly its catalogue properties, with clear margins (no near-right angle, no near-equal sides)", () => {
  // The distinct side lengths each figure is drawn with (equal within 2 %, different by more than 10 %).
  const LENGTHS: Record<string, number> = { square: 1, rectangle: 2, rhombus: 1, parallelogram: 2, trapezoid: 4, kite: 2, equilateral: 1, isosceles: 2, right_triangle: 3, scalene: 3, pentagon: 1, hexagon: 1 };
  for (const [shape, points] of Object.entries(VENN_SHAPE_POINTS)) {
    const entry = VENN_SHAPE_CATALOGUE[shape as keyof typeof VENN_SHAPE_CATALOGUE];
    const k = points.length;
    const edges = points.map((p, i) => [points[(i + 1) % k]![0] - p[0], points[(i + 1) % k]![1] - p[1]] as const);
    const sides = edges.map(([x, y]) => Math.hypot(x, y));
    const angles = points.map((_p, i) => {
      const [ax, ay] = edges[(i + k - 1) % k]!, [bx, by] = edges[i]!;
      return (Math.acos((-ax * bx - ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by))) * 180) / Math.PI;
    });
    assert.equal(k, entry.sides, `${shape}: sides`);
    const right = angles.some((angle) => Math.abs(angle - 90) < 1);
    assert.equal(right, entry.right_angle, `${shape}: a right angle`);
    if (!right) assert.ok(angles.every((angle) => Math.abs(angle - 90) > 10), `${shape}: no angle near a right angle (${angles.map((a) => a.toFixed(1)).join(", ")})`);
    const parallel = edges.some(([ax, ay], i) => edges.some(([bx, by], j) => j > i && Math.abs(ax * by - ay * bx) < 1e-6 * Math.hypot(ax, ay) * Math.hypot(bx, by) + 1e-9));
    assert.equal(parallel, entry.parallel_sides, `${shape}: a pair of parallel sides`);
    const groups: number[] = [];
    for (const side of [...sides].sort((a, b) => a - b)) if (!groups.length || side > groups.at(-1)! * 1.02) groups.push(side);
    assert.equal(groups.length, LENGTHS[shape], `${shape}: distinct side lengths (${sides.map((s) => s.toFixed(3)).join(", ")})`);
    for (let g = 1; g < groups.length; g += 1) assert.ok(groups[g]! > groups[g - 1]! * 1.1, `${shape}: side lengths clearly different`);
    assert.equal(groups.length === 1, entry.equal_sides, `${shape}: all sides equal`);
    assert.equal(groups.length === 1 && angles.every((angle) => Math.abs(angle - angles[0]!) < 1), entry.regular, `${shape}: regular`);
    // A mirror line passes through the vertices' centre: through a vertex or an edge's middle.
    const cx = points.reduce((sum, p) => sum + p[0], 0) / k, cy = points.reduce((sum, p) => sum + p[1], 0) / k;
    const through = [...points, ...points.map((p, i) => [(p[0] + points[(i + 1) % k]![0]) / 2, (p[1] + points[(i + 1) % k]![1]) / 2] as const)];
    const mirror = through.some(([px, py]) => {
      const dx = px - cx, dy = py - cy, length = Math.hypot(dx, dy);
      if (length < 1e-9) return false;
      const ux = dx / length, uy = dy / length;
      return points.every(([x, y]) => {
        const t = (x - cx) * ux + (y - cy) * uy;
        const rx = 2 * (cx + t * ux) - x, ry = 2 * (cy + t * uy) - y;
        return points.some(([qx, qy]) => Math.hypot(qx - rx, qy - ry) < 0.01);
      });
    });
    assert.equal(mirror, entry.symmetry, `${shape}: a line of symmetry`);
  }
  assert.deepEqual(VENN_SHAPE_CATALOGUE.circle, { sides: 0, four_sides: false, right_angle: false, parallel_sides: false, equal_sides: false, symmetry: true, regular: false });
});

test("every three-set layout up to relabelling, and the two-set ones, draw exactly the regions their rules allow", () => {
  const r = (label: string, rule: string, number?: number): JsonObject => set(label, rule, number);
  const cases: Array<[VennLayout, JsonObject[], number[]]> = [
    ["one", [r("E", "even")], [0]],
    ["two", [r("E", "even"), r("T", "multiple_of", 3)], [0, 1]],
    ["two_nested", [r("F", "multiple_of", 4), r("E", "even")], [1, 0]],
    ["three", [r("E", "even"), r("T", "multiple_of", 3), r("P", "prime")], [0, 1, 2]],
    ["three_pair", [r("P", "prime"), r("F", "multiple_of", 4), r("E", "even")], [2, 1, 0]],
    ["three_chain", [r("F", "multiple_of", 4), r("E", "even"), r("G", "multiple_of", 8)], [1, 0, 2]],
    ["three_two_in_one", [r("F", "multiple_of", 4), r("S", "multiple_of", 6), r("E", "even")], [2, 0, 1]],
    ["three_one_in_two", [r("S", "multiple_of", 6), r("E", "even"), r("T", "multiple_of", 3)], [1, 2, 0]],
  ];
  for (const [layout, sets, roles] of cases) {
    const card = call({ question: "sort", sets, items: numbers(range(1, 12)) });
    const picture = pictureOf(card), plan = planOf(card);
    assert.equal(picture.layout, layout, layout);
    assert.deepEqual(picture.roles, roles, `${layout}: roles`);
    // The regions on the drawing: sample it finely; exactly the possible regions appear, each with room.
    const seen = new Map<number, number>();
    for (let y = plan.universe.y + 1; y < plan.universe.y + plan.universe.height; y += 2) {
      for (let x = plan.universe.x + 1; x < plan.universe.x + plan.universe.width; x += 2) {
        const code = codeAt(plan, x, y);
        if (code >= 0) seen.set(code, (seen.get(code) ?? 0) + 1);
      }
    }
    assert.deepEqual([...seen.keys()].sort((a, b) => a - b), picture.regions, `${layout}: the regions drawn are the possible ones`);
    for (const [code, count] of seen) assert.ok(count * 4 > 900, `${layout}: region ${code} has room (${count * 4} square units)`);
    // Each loop inside the rectangle, its label inside the rectangle too.
    for (const loop of plan.loops) assert.ok(loop.cx - loop.r >= plan.universe.x && loop.cx + loop.r <= plan.universe.x + plan.universe.width && loop.cy - loop.r >= plan.universe.y && loop.cy + loop.r <= plan.universe.y + plan.universe.height, `${layout}: loop inside`);
    for (const label of plan.setLabels) assert.ok(label.y - 12 >= plan.universe.y && label.y + 12 <= plan.universe.y + plan.universe.height && label.x - label.width / 2 >= plan.universe.x && label.x + label.width / 2 <= plan.universe.x + plan.universe.width, `${layout}: label inside`);
    for (let a = 0; a < plan.setLabels.length; a += 1) for (let b = a + 1; b < plan.setLabels.length; b += 1) {
      const box = (k: number) => ({ x: plan.setLabels[k]!.x - plan.setLabels[k]!.width / 2, y: plan.setLabels[k]!.y - 11, width: plan.setLabels[k]!.width, height: 22 });
      assert.ok(!meets(box(a), box(b)), `${layout}: labels ${a} and ${b} apart`);
    }
    // Each label clear of every loop's line (the lower loop's label of three beside it).
    for (const label of plan.setLabels) {
      for (const t of [0, 0.25, 0.5, 0.75, 1]) for (const dy of [-8, 0, 8]) {
        const x = label.x - label.width / 2 + t * label.width, y = label.y + dy;
        for (const loop of plan.loops) assert.ok(Math.abs(Math.hypot(x - loop.cx, y - loop.cy) - loop.r) > 2, `${layout}: label clear of a loop's line at ${x}, ${y}`);
      }
    }
    assert.deepEqual(possibleRegions(sets.length, vennStructure(sets.map((each) => ({ label: String(each.label), rule: each.rule as never, ...(each.number !== undefined ? { number: each.number as number } : {}) }))).inside), picture.regions);
    spotsInRegions(card, layout);
  }
  assert.equal(Object.keys(VENN_GEOMETRY).length, cases.length);
});

/**
 * A region's items fit at 14 or 15 (each chip wholly in its region, no two meeting, no fact) or the region is crowded
 * (0043 §17.8 (a)): one count chip wholly in it (every item's spot), its items in the list under the picture (an entry
 * each, inside the card, under the loops), named in the frame, a settle record and the `crowded` fact. Either way every
 * item of a region is drawn at one size, never below 14, and none is dropped.
 */
function clearOrCrowded(card: ComponentCardState, at: string): "clear" | "crowded" {
  const picture = pictureOf(card), plan = planOf(card);
  assert.equal(plan.spots.filter(Boolean).length, picture.items.length, `${at}: every item has a spot`);
  for (const code of new Set(picture.items.map((item) => item.region))) {
    const sizes = new Set(picture.items.flatMap((item, index) => (item.region === code ? [plan.spots[index]!.size] : [])));
    if (picture.view === "loops") assert.equal(sizes.size, 1, `${at}: region ${code} at one size`);
    for (const size of sizes) assert.ok(size >= 14, `${at}: never below 14`);
  }
  const facts = factsOf(card);
  if (!plan.crowded.length) {
    spotsInRegions(card, at);
    assert.equal(facts.crowded, undefined, `${at}: nothing crowded`);
    assert.equal(card.frame.crowded, undefined);
    assert.deepEqual([plan.lists, plan.list.height], [[], 0], `${at}: no list`);
    return "clear";
  }
  assert.deepEqual(card.frame.crowded, plan.crowded, `${at}: the frame names the crowded regions`);
  assert.deepEqual(plan.lists.map((list) => list.region), plan.crowded.map((each) => each.region));
  const labels = picture.sets.map((each) => each.label);
  for (const list of plan.lists) {
    const members = picture.items.flatMap((item, index) => (item.region === list.region ? [index] : []));
    assert.equal(plan.crowded.find((each) => each.region === list.region)!.items, members.length);
    assert.ok(members.length > 0);
    for (const index of members) assert.equal(plan.spots[index], list.count, `${at}: ${picture.items[index]!.label}'s spot is its region's count`);
    for (const [x, y] of [[list.count.x, list.count.y], [list.count.x + list.count.width, list.count.y + list.count.height], centre(list.count)] as const) assert.equal(codeAt(plan, x, y), list.region, `${at}: the count chip in its region`);
    assert.ok(list.count.size >= 14);
    assert.deepEqual(list.entries.map((entry) => entry.item), members, `${at}: every item of the region listed, in order`);
    for (const text of [list.heading, ...list.entries]) {
      assert.ok(text.size >= 14 && text.y > plan.universe.y + plan.universe.height && text.y < plan.height, `${at}: the list under the loops, inside the card`);
      assert.ok(inside({ x: text.x - (text === list.heading ? 0 : text.width / 2), y: text.y - 10, width: text.width, height: 20 }, plan.list), `${at}: in the list's room`);
    }
  }
  // The other regions' items fit as usual.
  const crowdedCodes = new Set(plan.crowded.map((each) => each.region));
  picture.items.forEach((item, index) => {
    if (crowdedCodes.has(item.region)) return;
    const spot = plan.spots[index]!;
    for (const [px, py] of [[spot.x, spot.y], [spot.x + spot.width, spot.y + spot.height]] as const) assert.equal(codeAt(plan, px, py), item.region, `${at}: ${item.label} wholly in its region`);
  });
  assert.equal(facts.crowded!.text, plan.crowded.map((each) => `${regionText(labels, each.region)}: ${each.items} items, listed under the picture`).join("; "));
  assert.ok(reasons(card).some((reason) => reason.startsWith("more items in a region than fit at the readable text size (14): the region shows a chip with the count of its items placed")), `${at}: recorded`);
  return "crowded";
}

test("a region whose items do not fit at 14 (15 first; a word on two lines when that fits) shows a count chip, its items listed under the picture; recorded and stated, never dropped", () => {
  // Two loops, their overlap: 24-character words (one space) and 2-digit numbers.
  const word = (k: number) => `${String(k).padStart(2, "0")}abcdefghij klmnopqrstu`.slice(0, 24);
  const lens = (count: number, label: (k: number) => string) => call({ question: "sort", sets: [EVEN, THREE], items: range(1, count).map((k) => ({ label: label(k), number: 6 * k })) });
  assert.equal(clearOrCrowded(lens(1, word), "1 word in the overlap"), "clear");
  assert.ok(planOf(lens(1, word)).spots.every((spot) => spot.size >= 14 && spot.lines), "one word: on two lines");
  assert.equal(clearOrCrowded(lens(5, word), "5 words in the overlap"), "crowded");
  assert.equal(clearOrCrowded(lens(10, (k) => String(10 + k)), "10 numbers in the overlap"), "clear");
  assert.equal(clearOrCrowded(lens(20, (k) => String(10 + k)), "20 numbers in the overlap"), "crowded");
  // Three loops, the centre: multiples of 30 are even, multiples of 3 and of 5.
  const centre = (count: number) => call({ question: "sort", sets: [EVEN, THREE, set("Multiples of 5", "multiple_of", 5)], items: numbers(range(1, count).map((k) => 30 * k)) });
  assert.ok(pictureOf(centre(20)).items.every((item) => item.region === 7));
  assert.equal(clearOrCrowded(centre(4), "4 numbers in the centre"), "clear");
  const crowded = centre(20);
  assert.equal(clearOrCrowded(crowded, "20 numbers in the centre"), "crowded");
  assert.equal(factsOf(crowded).crowded!.text, "in Even, Multiples of 3 and Multiples of 5: 20 items, listed under the picture");
  // The card's size never follows the learner, crowded or not; the record is written once.
  for (const card of [lens(20, word), crowded, lens(5, word)]) sweep(card, "crowded");
  const again = planLessonSet(VENN_COMPONENT, crowded, "reveal", false, failing).card;
  assert.equal((again.settled ?? []).length, (crowded.settled ?? []).length);
  // Nothing crowded in an ordinary lesson.
  assert.equal(factsOf(call({ question: "sort", sets: [EVEN, THREE], items: numbers(range(1, 12)) })).crowded, undefined);
  // A word on two lines is drawn so, split at the space.
  assert.deepEqual(withClass(drawn(lens(1, word)), "venn-item-text").map((node) => node.textContent).slice(0, 2), ["01abcdefghij", "klmnopqrstu"]);
});

/** A drawn crowded card's count chips and list rows, as written (source words, the default translator). */
function listDrawn(svg: FakeNode): { counts: string[]; headings: string[]; entries: string[]; chips: string[] } {
  return {
    counts: withClass(svg, "venn-count-text").map((node) => node.textContent),
    headings: withClass(svg, "venn-list-heading").map((node) => node.textContent),
    entries: withClass(svg, "venn-list-item").map((node) => node.textContent),
    chips: withClass(svg, "venn-item-placed").map((node) => node.all().filter((child) => child.tagName === "text").map((child) => child.textContent).join(" ")),
  };
}

test("VN-CROWDED: the centre's count chip and the list under the picture follow the items placed, one at a time; the answer and the labels kept back stay kept back", () => {
  const args = { question: "sort", sets: [set("even", "even"), set("multiple of 3", "multiple_of", 3), set("multiple of 5", "multiple_of", 5)], items: numbers(range(1, 20).map((k) => 30 * k)) };
  const card = call(args);
  const plan = planOf(card);
  assert.deepEqual(plan.crowded, [{ region: 7, items: 20 }]);
  const at = (more: JsonObject) => listDrawn(drawn({ ...card, derived: VENN_COMPONENT.derive({ ...card.args, ...more }, card.frame) }));
  const heading = "在even、multiple of 3和multiple of 5里：";
  assert.deepEqual(at({}), { counts: ["20 个"], headings: [heading], entries: range(1, 20).map((k) => String(30 * k)), chips: [] });
  assert.deepEqual(at({ placed: 0 }), { counts: [], headings: [], entries: [], chips: [] }, "none placed: nothing in the region or the list (the room kept)");
  assert.deepEqual(at({ placed: 1 }), { counts: ["1 个"], headings: [heading], entries: ["30"], chips: [] });
  assert.deepEqual(at({ placed: 3 }), { counts: ["3 个"], headings: [heading], entries: ["30", "60", "90"], chips: [] });
  // The items not placed wait in the row as chips.
  const svg = drawn({ ...card, derived: VENN_COMPONENT.derive({ ...card.args, placed: 3 }, card.frame) });
  assert.equal(withClass(svg, "venn-item-waiting").length, 17);
  for (const node of withClass(svg, "venn-list-item")) assert.equal(node.getAttribute("data-region"), "7");
  // sort with the answer kept back: every item waits, nothing counted or listed.
  assert.deepEqual(at({ reveal: false }), { counts: [], headings: [], entries: [], chips: [] });
  // rule with the labels kept back: the list's words keep them back too, until the Labels switch.
  const rule = call({ ...args, question: "rule", reveal: false });
  const ruled = (more: JsonObject) => listDrawn(drawn({ ...rule, derived: VENN_COMPONENT.derive({ ...rule.args, ...more }, rule.frame) }));
  assert.deepEqual(ruled({}).headings, ["在?、?和?里："]);
  assert.ok(!ruled({}).headings.join("").includes("even"));
  assert.deepEqual(ruled({ labels: true }).headings, [heading]);
  // The size and every place come from the lesson only.
  sweep(card, "VN-CROWDED");
  sweep(rule, "VN-CROWDED rule");
});

test("place in a crowded region: an asked item waits with ? until reveal, then is listed, marked as asked", () => {
  const card = call({ question: "place", sets: [EVEN, THREE, set("Multiples of 5", "multiple_of", 5)], items: numbers(range(1, 20).map((k) => 30 * k), (n) => ({ asked: n === 90 })), reveal: false });
  assert.equal(planOf(card).crowded.length, 1);
  let svg = drawn(card);
  assert.deepEqual(withClass(svg, "venn-item-asked").map((node) => [node.tagName, node.getAttribute("data-region")]), [["g", "waiting"]]);
  assert.ok(!listDrawn(svg).entries.includes("90"));
  assert.equal(listDrawn(svg).counts[0], "19 个");
  svg = drawn({ ...card, derived: VENN_COMPONENT.derive({ ...card.args, reveal: true }, card.frame) });
  assert.deepEqual(withClass(svg, "venn-item-asked").map((node) => [node.tagName, node.textContent, node.getAttribute("data-region")]), [["text", "90", "7"]]);
  assert.equal(listDrawn(svg).counts[0], "20 个");
});

/** The smallest font size a drawn card writes. */
const smallestText = (svg: FakeNode) => Math.min(...svg.all().filter((node) => node.tagName === "text").map((node) => Number(node.getAttribute("font-size"))));

test("the review lessons at 1366 (0043 §17.5): VN-THREE about 370 high with the waiting row at the right; none of the others taller; every text 14 or more, whatever the learner does", () => {
  const evenSet = set("even", "even"), three = set("multiple of 3", "multiple_of", 3), five = set("multiple of 5", "multiple_of", 5);
  const lessons: Record<string, JsonObject> = {
    "VN-THREE": { question: "sort", sets: [evenSet, three, five], items: numbers(range(1, 20)) },
    "VN-NUMBERS": { question: "sort", sets: [evenSet, three], items: numbers(range(1, 12)) },
    "VN-SHAPES": { question: "sort", sets: [set("four sides", "four_sides"), set("right angle", "right_angle")], items: ["square", "rectangle", "kite", "right_triangle", "pentagon", "rhombus"].map((shape) => ({ label: shape.replace("_", " "), shape })) },
    "VN-CARROLL": { question: "rule", view: "carroll", sets: [evenSet, set("prime", "prime")], items: numbers([2, 3, 4, 5, 8, 9, 11, 15]) },
    "VN-CROWDED": { question: "sort", sets: [evenSet, three, five], items: numbers(range(1, 20).map((k) => 30 * k)) },
  };
  const heights: Record<string, number> = {};
  for (const [name, args] of Object.entries(lessons)) {
    const card = call(args);
    const plan = planOf(card);
    heights[name] = plan.height;
    assert.equal(clearOrCrowded(card, name), name === "VN-CROWDED" ? "crowded" : "clear");
    // Never squeezed either: every text has its room at its size.
    const planned = [...plan.spots, ...plan.slots, ...plan.setLabels, ...(plan.heads ?? []).map((head) => head.text), ...plan.lists.flatMap((list) => [list.count, list.heading, ...list.entries]), plan.caption];
    assert.deepEqual(planned.filter((text) => text.squeeze).length, 0, `${name}: nothing squeezed`);
    const count = pictureOf(card).items.length;
    for (const reveal of [true, false]) for (const labels of [false, true]) for (let placed = 0; placed <= count; placed += 1) {
      const svg = drawn({ ...card, derived: VENN_COMPONENT.derive({ ...card.args, reveal, labels, placed }, card.frame) });
      assert.ok(smallestText(svg) >= 14, `${name} reveal ${reveal} labels ${labels} placed ${placed}: smallest text ${smallestText(svg)}`);
    }
  }
  // Before (2fc1c8d): 540, 382, 414, 248, 540.
  assert.deepEqual(heights, { "VN-THREE": 371, "VN-NUMBERS": 382, "VN-SHAPES": 414, "VN-CARROLL": 248, "VN-CROWDED": 441 });
  const side = planOf(call(lessons["VN-THREE"]!));
  assert.ok(side.tray.x > side.universe.x + side.universe.width && side.tray.y === side.universe.y, "the waiting row at the loops' right");
  assert.ok(inside(side.tray, { x: 0, y: 0, width: side.width, height: side.height }));
});

test("drawn as a table, the card is named a Carroll diagram", () => {
  assert.equal(drawn(call({ question: "sort", view: "carroll", sets: [EVEN, THREE], items: numbers([1]) })).getAttribute("aria-label"), VENN_WORDS.carroll);
  assert.equal(drawn(call({ question: "sort", view: "carroll", sets: [EVEN, THREE, set("Prime", "prime")], items: numbers([1]) })).getAttribute("aria-label"), VENN_WORDS.name);
});

test("the worst cases are drawn: 20 items with 24-character labels in one region (each centre in its region; a Carroll cell wholly), all 20 waiting, three 40-character set labels", () => {
  const long = (k: number) => `${String(k).padStart(2, "0")}wwwwwwwwwwwwwwwwwwwwwW`.slice(0, 24);
  const label40 = (letter: string) => letter.repeat(40);
  const multiples = range(1, 20).map((k) => ({ label: long(k), number: 60 * k }));
  const centre3 = call({ question: "sort", sets: [set(label40("A"), "even"), set(label40("B"), "multiple_of", 3), set(label40("C"), "multiple_of", 5)], items: multiples });
  assert.ok(pictureOf(centre3).items.every((item) => item.region === 7));
  clearOrCrowded(centre3, "20 in the centre");
  const inner = call({ question: "sort", sets: [EVEN, set("Multiples of 4", "multiple_of", 4)], items: multiples });
  clearOrCrowded(inner, "20 in the inner loop");
  const chain = call({ question: "sort", sets: [EVEN, set("Multiples of 4", "multiple_of", 4), set("Multiples of 12", "multiple_of", 12)], items: multiples });
  clearOrCrowded(chain, "20 in the innermost loop");
  const cell = call({ question: "sort", view: "carroll", sets: [set(label40("A"), "even"), set(label40("B"), "multiple_of", 3)], items: multiples });
  spotsInRegions(cell, "20 in one cell");
  const waiting = call({ question: "sort", sets: [set(label40("A"), "even")], items: multiples, reveal: false });
  spotsInRegions(waiting, "20 waiting", false);
  for (const card of [centre3, inner, chain, cell, waiting]) {
    const plan = planOf(card);
    assert.ok(plan.height < 1100, `a desktop card: ${plan.height}`);
    for (const label of plan.setLabels) assert.ok(label.width <= 530, "a label never wider than the rectangle");
    sweep(card, "worst case");
  }
  // Small regions with short labels fit wholly, apart.
  spotsInRegions(call({ question: "sort", sets: [EVEN, THREE, set("Square", "square")], items: numbers(range(1, 20)) }), "1 to 20 in three loops");
  spotsInRegions(call({ question: "sort", sets: [set("Factors of 12", "factor_of", 12), set("Factors of 18", "factor_of", 18), set("Factors of 6", "factor_of", 6)], items: numbers(range(1, 20)) }), "factors");
});

test("the frame and the card's size come from the lesson only: every learner control over its range, each question and view", () => {
  let states = 0;
  const calls: JsonObject[] = [
    { question: "sort", sets: [EVEN, THREE], items: numbers(range(1, 12)) },
    { question: "place", sets: [EVEN, THREE], items: numbers(range(1, 9), (n) => ({ asked: n % 4 === 0 })), reveal: false },
    { question: "rule", sets: [set("Four sides", "four_sides")], items: VENN_SHAPES.map((shape) => ({ label: shape, shape })), reveal: false },
    { question: "place", view: "carroll", sets: [EVEN, set("Prime", "prime")], items: numbers(range(1, 10), (n) => ({ asked: n === 7 })) },
    { question: "sort", view: "carroll", sets: [EVEN], items: numbers([1, 2]) },
    { question: "rule", sets: [EVEN, THREE, set("Prime", "prime")], items: numbers(range(1, 20)) },
    { question: "sort", sets: [set("A", "stated"), set("B", "stated"), set("C", "stated")], items: [{ label: "x", in_first: true }, { label: "y" }] },
  ];
  for (const args of calls) states += sweep(call(args), JSON.stringify(args).slice(0, 80));
  assert.ok(states > 150, `${states} states`);
});

test("the answer is kept back in the drawing until reveal: no question's drawing writes a hidden region or label, whatever placed and labels", () => {
  const cases: JsonObject[] = [
    { question: "sort", sets: [EVEN, THREE], items: numbers([1, 2, 3, 6]), reveal: false },
    { question: "place", sets: [EVEN, THREE], items: numbers([1, 2, 3, 6], (n) => ({ asked: n === 6 })), reveal: false },
    { question: "place", view: "carroll", sets: [EVEN, THREE], items: numbers([1, 2, 3, 6], (n) => ({ asked: n === 6 })), reveal: false },
  ];
  for (const args of cases) {
    const card = call(args);
    for (let placed = 0; placed <= 4; placed += 1) {
      for (const labels of [false, true]) {
        const moved = VENN_COMPONENT.derive({ ...card.args, placed, labels }, card.frame);
        const svg = drawn({ ...card, derived: moved });
        const picture = moved as unknown as VennPicture;
        for (const node of withClass(svg, "venn-item")) {
          const item = picture.items[Number(node.getAttribute("data-item"))]!;
          if (item.hidden) assert.equal(node.getAttribute("data-region"), "waiting", `${String(args.question)}: ${item.label} waits while kept back`);
        }
        for (const node of withClass(svg, "venn-answer")) assert.match(node.textContent, /：\?$/u);
      }
    }
  }
});

test("a lesson's placed past the items is drawn as all, recorded; records are written once", () => {
  const card = call({ question: "sort", sets: [EVEN], items: numbers([1, 2, 3]), placed: 9 });
  assert.equal(card.args.placed, 3);
  assert.ok(reasons(card).includes("the card has 3 items: all are placed"));
  const odd = call({ question: "place", sets: [EVEN], items: [{ label: "cat" }] });
  const before = (odd.settled ?? []).length;
  const after = planLessonSet(VENN_COMPONENT, odd, "reveal", false, failing).card;
  assert.equal((after.settled ?? []).length, before, "the lesson's set adds no record twice");
  assert.equal(sizeOf(after), sizeOf(odd));
});

test("an empty title is read as left out; a title is the card's heading", () => {
  const blank = call({ question: "sort", sets: [EVEN], items: numbers([1]), title: "  " });
  assert.equal(pictureOf(blank).label, undefined);
  assert.equal(pictureOf(call({ question: "sort", sets: [EVEN], items: numbers([1]), title: "Sort the numbers" })).label, "Sort the numbers");
});

test("region words: the facts' English and the card's source words from the same codes", () => {
  assert.equal(regionText(["A"], 1), "in A");
  assert.equal(regionText(["A"], 0), "not in A");
  assert.equal(regionText(["A", "B", "C"], 3), "in A and B only");
  assert.equal(regionText(["A", "B", "C"], 7), "in A, B and C");
  assert.equal(regionText(["A", "B"], 0), "in no set");
  assert.equal(vennRegionWords(say, ["A"], 0), "不在A里");
  assert.equal(vennRegionWords(say, ["A", "B"], 2), "只在B里");
  assert.equal(vennRegionWords(say, ["A", "B", "C"], 5), "只在A和C里");
  assert.equal(vennRegionWords(say, ["A", "B", "C"], 7), "在A、B和C里");
  assert.equal(vennRegionWords(say, ["A", "B", "C"], 0), VENN_WORDS.none);
});
