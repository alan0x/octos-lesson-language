// The fraction product as a component (decision 0042 §4): its truth table (spec D2) over both questions, both views,
// mixed numbers, denominator 1, numerator 0 and every row of §9 that is this card's; each numerator slider swept over its
// range with the frame, the card's size and the facts unchanged; values past the squares settled with a record, never
// refused; wholes, denominators and parts outside their `values` refused by core; every fact's text the card's own.
import test from "node:test";
import assert from "node:assert/strict";
import {
  adjustableAddresses, applyLearnerSet, callComponent, componentCardFacts, parameterLimits, planLessonSet,
  type ComponentCardState, type JsonObject,
} from "../../core/src/index.js";
import {
  FRACTION_PRODUCT_COMPONENT, FRACTION_PRODUCT_PLUGIN_VERSION, FRACTION_PRODUCT_WORDS, planCounters, fractionProductTermsText, renderCounters,
  type CountersPicture, type FractionProductPicture, type FractionProductPlan,
} from "../src/index.js";
import { MATH_PLUGIN_MANIFEST } from "../src/manifest.js";

const ID = "math/fraction_product@1";
const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const call = (args: JsonObject) => callComponent({ component: ID, args }, "content", failing);
const pictureOf = (card: ComponentCardState) => card.derived as unknown as FractionProductPicture;
const planOf = (card: ComponentCardState) => planCounters(card.derived as unknown as CountersPicture) as FractionProductPlan;
const sizeOf = (card: ComponentCardState) => { const plan = planOf(card); return `${plan.width}×${plan.height}`; };
const factsOf = (card: ComponentCardState) => Object.fromEntries(componentCardFacts(card).map((fact) => [fact.name, fact]));
const reasons = (card: ComponentCardState) => (card.settled ?? []).map((record) => record.reason);
const fill = (source: string, values: Record<string, string | number> = {}) => source.replace(/\{(\w+)\}/g, (token, name: string) => (values[name] == null ? token : String(values[name])));
const product = (a: number, b: number, c: number, d: number, more: JsonObject = {}): JsonObject => ({ question: "product", first_numerator: a, first_denominator: b, second_numerator: c, second_denominator: d, ...more });
const share = (a: number, b: number, n: number, more: JsonObject = {}): JsonObject => ({ question: "share", first_numerator: a, first_denominator: b, parts: n, ...more });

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
  number(name: string): number { return Number(this.getAttribute(name)); }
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
/** The line under the picture as the card draws it (its group carries the text the facts write). */
function drawnLine(svg: FakeNode): string {
  const group = withClass(svg, "fraction-product-line")[0]!;
  const text = group.getAttribute("data-text")!;
  // The numbers and signs really drawn, read in order (stacked numerator then denominator): the text without spaces and slashes.
  const written = group.all().filter((node) => node.tagName === "text").map((node) => node.textContent).join("");
  assert.equal(written, text.replace(/[ /]/gu, ""), `the line draws every number and sign of ${text}`);
  return text;
}
const drawnWords = (svg: FakeNode) => withClass(svg, "fraction-product-words")[0]!.textContent;

/** Every box of the plan inside the card. */
function drawsInside(card: ComponentCardState, at: string): void {
  const plan = planOf(card);
  for (const box of [plan.body, ...plan.units, plan.top, plan.side, plan.line, plan.words]) {
    if (!box) continue;
    assert.ok(box.x >= -0.01 && box.y >= -0.01 && box.x + box.width <= plan.width + 0.01 && box.y + box.height <= plan.height + 0.01, `${at}: ${JSON.stringify(box)} inside ${plan.width}×${plan.height}`);
  }
}

/** Every adjustable address over its whole range: the frame, the card's size and the facts stay; no single-value slider. */
function sweep(card: ComponentCardState, at: string): number {
  let states = 0;
  const size = sizeOf(card), frame = JSON.stringify(card.frame), facts = JSON.stringify(componentCardFacts(card));
  for (const address of adjustableAddresses(FRACTION_PRODUCT_COMPONENT, card.args)) {
    const limits = parameterLimits(FRACTION_PRODUCT_COMPONENT, card, address.path);
    if (!limits) continue;
    const values = limits.type === "integer" ? Array.from({ length: limits.max - limits.min + 1 }, (_, index) => limits.min + index) : limits.type === "boolean" ? [true, false] : [];
    if (limits.type === "integer") assert.ok(limits.max > limits.min, `${at} ${address.path}: no slider with a single value`);
    for (const value of values) {
      const moved = applyLearnerSet(FRACTION_PRODUCT_COMPONENT, card, address.path, value, failing);
      assert.equal(JSON.stringify(moved.frame), frame, `${at} ${address.path} = ${String(value)}: the frame stays`);
      assert.equal(sizeOf(moved), size, `${at} ${address.path} = ${String(value)}: the card keeps its size`);
      assert.equal(JSON.stringify(componentCardFacts(moved)), facts, `${at} ${address.path} = ${String(value)}: the facts read the lesson's values`);
      const picture = pictureOf(moved);
      assert.ok(picture.shaded_columns <= picture.across * picture.columns && picture.shaded_rows <= picture.down * picture.rows, `${at} ${address.path} = ${String(value)}: never past the squares drawn`);
      drawsInside(moved, `${at} ${address.path} = ${String(value)}`);
      states += 1;
    }
  }
  return states;
}

test("the fraction product arrives in the manifest's version", () => {
  assert.equal(FRACTION_PRODUCT_PLUGIN_VERSION, "0.25.0");
  // Math 0.26.0 adds probability and sets (decision 0043), 0.27.0 area_model's stated factors (0045); the fraction product arrived in 0.25.0.
  assert.equal(MATH_PLUGIN_MANIFEST.version, "0.27.0");
  assert.equal(FRACTION_PRODUCT_COMPONENT.feature, "plugin:math/fraction-product@1");
});

test("2/3 × 3/4 = 6/12 = 1/2: one square cut into 3 columns and 4 rows; 2 columns and 3 rows shaded; the 6 overlap cells are the product", () => {
  const card = call(product(2, 3, 3, 4));
  const picture = pictureOf(card), plan = planOf(card);
  assert.deepEqual([picture.across, picture.down, picture.columns, picture.rows], [1, 1, 3, 4]);
  assert.deepEqual([picture.shaded_columns, picture.shaded_rows], [2, 3]);
  assert.equal(picture.cells.count, 6, "the overlap: 2 × 3 cells");
  const facts = factsOf(card);
  assert.equal(facts.product!.text, "6/12 = 1/2");
  assert.equal(facts.product!.value, 0.5);
  assert.equal(facts.cells!.value, 6);
  assert.equal(facts.sentence!.text, "2/3 × 3/4 = 6/12 = 1/2");
  const svg = drawn(card);
  assert.equal(drawnLine(svg), facts.sentence!.text, "the card writes the fact's sentence");
  assert.equal(drawnWords(svg), fill(FRACTION_PRODUCT_WORDS.cells, { count: facts.cells!.text, cell: "1/12" }));
  // The overlap drawn is 2 columns by 3 rows of cells; the cuts: 2 column cuts and 3 row cuts inside the square.
  const overlap = withClass(svg, "fraction-product-overlap")[0]!;
  assert.ok(Math.abs(overlap.number("width") - 2 * plan.column) < 0.02 && Math.abs(overlap.number("height") - 3 * plan.row) < 0.02);
  assert.equal(withClass(svg, "fraction-product-cut").length, 2 + 3);
  assert.equal(withClass(svg, "fraction-product-square").length, 1);
  assert.equal(withClass(svg, "fraction-product-first").length, 1);
  assert.equal(withClass(svg, "fraction-product-second").length, 1);
  assert.equal(card.settled, undefined, "nothing to settle");
  drawsInside(card, "2/3 × 3/4");
});

test("1 1/2 × 2 1/3 on 2 × 3 = 6 unit squares; the cuts run through all of them; 21 cells of 1/6", () => {
  const card = call(product(1, 2, 1, 3, { first_whole: 1, second_whole: 2 }));
  const picture = pictureOf(card), plan = planOf(card);
  assert.deepEqual([picture.across, picture.down], [2, 3]);
  assert.equal(plan.units.length, 6);
  assert.deepEqual([picture.shaded_columns, picture.shaded_rows], [3, 7]);
  const facts = factsOf(card);
  assert.equal(facts.sentence!.text, "1 1/2 × 2 1/3 = 3/2 × 7/3 = 21/6 = 3 1/2");
  assert.equal(facts.product!.text, "21/6 = 3 1/2");
  assert.equal(facts.cells!.text, "21");
  const svg = drawn(card);
  assert.equal(drawnLine(svg), facts.sentence!.text);
  // Column cuts: 4 columns across, the square edge between them bold: 2 thin; rows: 9 down, 2 square edges: 6 thin.
  assert.equal(withClass(svg, "fraction-product-cut").length, 2 + 6);
  assert.equal(withClass(svg, "fraction-product-square").length, 6);
  assert.equal(sweep(card, "mixed") > 0, true);
});

test("a denominator of 1 is a whole number, uncut that way: 3 × 2/5 = 6/5 on 3 squares", () => {
  const card = call(product(3, 1, 2, 5));
  const picture = pictureOf(card);
  assert.deepEqual([picture.across, picture.down, picture.columns, picture.rows], [3, 1, 1, 5]);
  assert.equal(factsOf(card).sentence!.text, "3 × 2/5 = 6/5");
  const svg = drawn(card);
  const cuts = withClass(svg, "fraction-product-cut");
  assert.ok(cuts.every((cut) => cut.number("y1") === cut.number("y2")), "no column cut: only the row cuts");
  assert.equal(cuts.length, 4);
  // Both whole numbers: 3 × 2 = 6, no fraction at all.
  assert.equal(factsOf(call(product(3, 1, 2, 1))).sentence!.text, "3 × 2 = 6");
  // The slider moves the whole number a square at a time: 0 to 3.
  assert.deepEqual(parameterLimits(FRACTION_PRODUCT_COMPONENT, card, "first_numerator"), { type: "integer", min: 0, max: 3 });
  assert.equal(FRACTION_PRODUCT_COMPONENT.valueText!(card.args, card.frame, { path: "first_numerator", parameter: FRACTION_PRODUCT_COMPONENT.signature.find((each) => each.name === "first_numerator")! }, 2), "2");
});

test("a numerator of 0: 0/3 × 3/4 = 0/12 = 0, nothing in the overlap", () => {
  const card = call(product(0, 3, 3, 4));
  assert.equal(pictureOf(card).cells.count, 0);
  assert.equal(factsOf(card).sentence!.text, "0/3 × 3/4 = 0/12 = 0");
  assert.equal(factsOf(card).product!.value, 0);
  const svg = drawn(card);
  assert.equal(withClass(svg, "fraction-product-overlap")[0]!.number("width"), 0);
  assert.deepEqual(parameterLimits(FRACTION_PRODUCT_COMPONENT, card, "first_numerator"), { type: "integer", min: 0, max: 3 }, "the learner can still shade");
});

test("§9: a numerator past its denominator draws another square, recorded; past 3 wholes it is drawn as 3, recorded, never refused", () => {
  const improper = call(product(5, 4, 2, 3));
  assert.equal(pictureOf(improper).across, 2);
  assert.equal(factsOf(improper).sentence!.text, "5/4 × 2/3 = 10/12 = 5/6", "the number as written");
  assert.ok(reasons(improper).some((reason) => /numerator is past the denominator: 5\/4 is drawn on 2 unit squares/.test(reason)), reasons(improper).join("; "));
  // 7/2 is 3 1/2: past 3 squares, drawn as 6/2 = 3.
  const far = call(product(7, 2, 1, 2));
  assert.equal(far.args.first_numerator, 6);
  assert.equal(pictureOf(far).across, 3);
  assert.deepEqual(far.settled!.find((record) => record.field === "first_numerator" && "first_numerator" in record.to)!.to, { first_numerator: 6 });
  assert.ok(reasons(far).some((reason) => /7\/2 is past 3 wholes/.test(reason)));
  // A whole number past 3 (d = 1) and a mixed number past 3, each way.
  assert.equal(call(product(7, 1, 1, 2)).args.first_numerator, 3);
  const mixed = call(product(1, 2, 5, 3, { second_whole: 2 }));
  assert.equal(mixed.args.second_numerator, 3);
  assert.equal(pictureOf(mixed).down, 3);
  assert.equal(factsOf(mixed).sentence!.text, "1/2 × 2 3/3 = 1/2 × 9/3 = 9/6 = 1 1/2", "drawn as 2 3/3, the most 3 squares hold");
  // Each draws inside and every slider stays on the squares.
  for (const card of [improper, far, mixed]) { drawsInside(card, JSON.stringify(card.args)); sweep(card, JSON.stringify(card.args)); }
});

test("§8: a numerator slider runs to the denominator × ⌈the lesson's number⌉ (past the whole part: to the squares drawn)", () => {
  for (const [whole, numerator, denominator] of [[0, 2, 3], [0, 5, 4], [0, 7, 3], [0, 12, 12], [0, 0, 5], [1, 1, 2], [2, 1, 3], [1, 3, 3]] as const) {
    const card = call(product(numerator, denominator, 1, 2, { first_whole: whole }));
    const number = whole + numerator / denominator;
    const squares = Math.max(1, Math.ceil(number));
    const limits = parameterLimits(FRACTION_PRODUCT_COMPONENT, card, "first_numerator");
    assert.deepEqual(limits, { type: "integer", min: 0, max: denominator * (squares - whole) }, `${whole} ${numerator}/${denominator}`);
    if (whole === 0) assert.equal((limits as { max: number }).max, denominator * squares, "with no whole part: the spec's denominator × ⌈number⌉");
  }
  // A whole number written as a whole part (2 0/3) fills its squares: no numerator slider (one value is no control).
  assert.equal(parameterLimits(FRACTION_PRODUCT_COMPONENT, call(product(0, 3, 1, 2, { first_whole: 2 })), "first_numerator"), undefined);
});

test("share: 1/3 ÷ 4 = 1/12 with one part marked; 2/3 ÷ 2 = 2/6 = 1/3 (any fraction, pending item 8)", () => {
  const unit = call(share(1, 3, 4));
  const picture = pictureOf(unit), plan = planOf(unit);
  assert.deepEqual([picture.across, picture.down, picture.columns, picture.rows, picture.shaded_columns, picture.shaded_rows], [1, 1, 3, 4, 1, 1]);
  const facts = factsOf(unit);
  assert.equal(facts.piece!.text, "1/12", "one part against the whole, not the shaded area");
  assert.equal(facts.sentence!.text, "1/3 ÷ 4 = 1/12");
  assert.equal(facts.product, undefined);
  const svg = drawn(unit);
  assert.equal(drawnLine(svg), facts.sentence!.text);
  assert.equal(drawnWords(svg), fill(FRACTION_PRODUCT_WORDS.piece, { piece: facts.piece!.text }));
  const piece = withClass(svg, "fraction-product-piece");
  assert.equal(piece.length, 1, "one part outlined");
  assert.ok(Math.abs(piece[0]!.number("width") - plan.column) < 0.02 && Math.abs(piece[0]!.number("height") - plan.row) < 0.02, "one cell: 1/12 of the square");
  assert.equal(withClass(svg, "fraction-product-second").length, 0, "no second number's rows on share");
  assert.equal(plan.side, undefined, "no second number at the left");
  assert.deepEqual(adjustableAddresses(FRACTION_PRODUCT_COMPONENT, unit.args).map((address) => address.path).filter((path) => parameterLimits(FRACTION_PRODUCT_COMPONENT, unit, path)), ["first_numerator", "reveal"]);

  const two = call(share(2, 3, 2));
  assert.equal(factsOf(two).piece!.text, "1/3");
  assert.equal(factsOf(two).sentence!.text, "2/3 ÷ 2 = 2/6 = 1/3");
  assert.equal(factsOf(two).cells!.text, "2");
  const twoSvg = drawn(two);
  assert.ok(Math.abs(withClass(twoSvg, "fraction-product-piece")[0]!.number("width") - 2 * planOf(two).column) < 0.02, "the part is the first row of both shaded columns");
  // A mixed number shared: 1 1/2 ÷ 3 = 3/2 ÷ 3 = 3/6 = 1/2, on 2 squares in a row.
  const mixed = call(share(1, 2, 3, { first_whole: 1 }));
  assert.deepEqual([pictureOf(mixed).across, pictureOf(mixed).down], [2, 1]);
  assert.equal(factsOf(mixed).sentence!.text, "1 1/2 ÷ 3 = 3/2 ÷ 3 = 3/6 = 1/2");
  // A second whole part written on share is not drawn, recorded.
  const extra = call(share(1, 3, 4, { second_whole: 1 }));
  assert.ok(reasons(extra).some((reason) => /share has no second number/.test(reason)));
  assert.equal(factsOf(extra).sentence!.text, "1/3 ÷ 4 = 1/12");
  for (const card of [unit, two, mixed]) sweep(card, JSON.stringify(card.args));
});

test("view: bar for product (a fraction of a fraction) and share; a second number past 1 is drawn on squares, recorded", () => {
  const bar = call(product(2, 3, 3, 4, { view: "bar" }));
  const picture = pictureOf(bar), plan = planOf(bar);
  assert.equal(picture.view, "bar");
  const svg = drawn(bar);
  const overlap = withClass(svg, "fraction-product-overlap")[0]!;
  assert.ok(Math.abs(overlap.number("width") / plan.body.width - 1 / 2) < 1e-3, "3/4 of the shaded 2/3 is 1/2 of the bar");
  assert.equal(withClass(svg, "fraction-product-group").length, 3, "the shaded part cut into 4");
  assert.equal(drawnLine(svg), "2/3 × 3/4 = 6/12 = 1/2");
  assert.equal(plan.side, undefined);
  sweep(bar, "bar");

  const shared = call(share(1, 3, 4, { view: "bar" }));
  const sharedSvg = drawn(shared);
  const piece = withClass(sharedSvg, "fraction-product-piece")[0]!;
  assert.ok(Math.abs(piece.number("width") / planOf(shared).body.width - 1 / 12) < 1e-3, "one part is 1/12 of the bar");
  assert.equal(drawnLine(sharedSvg), "1/3 ÷ 4 = 1/12");
  sweep(shared, "share bar");

  const past = call(product(1, 2, 1, 3, { view: "bar", second_whole: 1 }));
  assert.equal(past.args.view, "square");
  assert.equal(pictureOf(past).view, "square");
  assert.ok(reasons(past).some((reason) => /second number past 1 is drawn on unit squares/.test(reason)));
  // A second number of exactly 1 stays on the bar: the whole shaded part darkened.
  assert.equal(pictureOf(call(product(1, 2, 3, 3, { view: "bar" }))).view, "bar");
});

test("core refuses wholes, denominators and parts outside their values, another question's fields, and a numerator past 12", () => {
  const refused = (args: JsonObject, pattern: RegExp) => assert.throws(() => call(args), pattern, JSON.stringify(args));
  refused(product(1, 2, 1, 2, { first_whole: 3 }), /'first_whole' is at most 2/);
  refused(product(1, 2, 1, 2, { second_whole: -1 }), /'second_whole' is at least 0/);
  refused(product(1, 13, 1, 2), /'first_denominator' is at most 12/);
  refused(product(1, 0, 1, 2), /'first_denominator' is at least 1/);
  refused(product(1, 2, 1, 2.5), /'second_denominator' is a whole number/);
  refused(share(1, 3, 1), /'parts' is at least 2/);
  refused(share(1, 3, 13), /'parts' is at most 12/);
  refused(product(13, 4, 1, 2), /'first_numerator' is at most 12/);
  refused({ question: "share", first_numerator: 1, first_denominator: 3 }, /'parts' is required when question is share/);
  refused({ ...share(1, 3, 4), second_numerator: 1 }, /'second_numerator' is written only when question is product/);
  refused({ ...product(1, 2, 1, 2), parts: 3 }, /'parts' is written only when question is share/);
  refused({ question: "product", first_numerator: 1, first_denominator: 2 }, /'second_numerator' is required when question is product/);
  // The values are enums in the signature, so the schema never lets them be written.
  const signature = Object.fromEntries(FRACTION_PRODUCT_COMPONENT.signature.map((parameter) => [parameter.name, parameter]));
  assert.deepEqual(signature.first_whole!.allowed!.values, [0, 1, 2]);
  assert.deepEqual(signature.second_whole!.allowed!.values, [0, 1, 2]);
  assert.deepEqual(signature.first_denominator!.allowed!.values, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(signature.second_denominator!.allowed!.values, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(signature.parts!.allowed!.values, [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(signature.second_numerator!.required_when, { parameter: "question", equals: "product" });
  assert.deepEqual(signature.parts!.required_when, { parameter: "question", equals: "share" });
  assert.equal(signature.title!.allowed!.max_length, 120);
});

test("while hidden the answer is ? in the line and the words; a numerator slider writes its fraction, never ?", () => {
  const card = call(product(2, 3, 3, 4, { reveal: false }));
  const svg = drawn(card);
  assert.equal(drawnLine(svg), "2/3 × 3/4 = ?");
  assert.equal(drawnWords(svg), fill(FRACTION_PRODUCT_WORDS.cells, { count: "?", cell: "1/12" }));
  assert.equal(factsOf(card).sentence!.text, "2/3 × 3/4 = 6/12 = 1/2", "facts never read reveal");
  const hiddenShare = drawn(call(share(1, 3, 4, { reveal: false })));
  assert.equal(drawnLine(hiddenShare), "1/3 ÷ 4 = ?");
  assert.equal(drawnWords(hiddenShare), fill(FRACTION_PRODUCT_WORDS.piece, { piece: "?" }));
  const text = (path: string, value: number, args = card.args) => FRACTION_PRODUCT_COMPONENT.valueText!(args, card.frame, { path, parameter: FRACTION_PRODUCT_COMPONENT.signature.find((each) => each.name === path)! }, value);
  assert.equal(text("first_numerator", 2), "2/3");
  assert.equal(text("second_numerator", 1), "1/4");
  const mixed = call(product(1, 2, 1, 3, { first_whole: 1, second_whole: 2, reveal: false }));
  assert.equal(text("first_numerator", 1, mixed.args), "1 1/2");
  assert.equal(text("first_numerator", 0, mixed.args), "1");
  assert.equal(text("first_numerator", 2, mixed.args), "1 2/2");
});

test("a lesson set that passes the squares widens the frame once, with one record; later sets add none", () => {
  const card = call(product(2, 4, 1, 2));
  assert.equal(pictureOf(card).across, 1);
  const once = planLessonSet(FRACTION_PRODUCT_COMPONENT, card, "first_numerator", 6, failing).card;
  assert.equal(pictureOf(once).across, 2);
  const first = once.settled ?? [];
  assert.equal(first.filter((record) => record.field === "across").length, 1);
  assert.equal(first.filter((record) => /numerator is past the denominator/.test(record.reason)).length, 1);
  const again = planLessonSet(FRACTION_PRODUCT_COMPONENT, once, "first_numerator", 7, failing).card;
  assert.equal((again.settled ?? []).length, first.length, "no record repeats");
  // Lowered again, the frame keeps its two squares (a lesson set only widens it).
  const back = planLessonSet(FRACTION_PRODUCT_COMPONENT, again, "first_numerator", 1, failing).card;
  assert.equal(pictureOf(back).across, 2);
  assert.equal(sizeOf(back), sizeOf(again));
});

test("every input combination draws inside the card, every fact's text is what the card writes, and every slider keeps the size", () => {
  let cards = 0, states = 0;
  for (const question of ["product", "share"] as const) {
    for (const view of ["square", "bar"] as const) {
      for (const firstWhole of [0, 1, 2]) {
        for (const firstDenominator of [1, 2, 3, 5, 12]) {
          for (const firstNumerator of [0, 1, firstDenominator, Math.min(12, firstDenominator + 1), 12]) {
            const seconds = question === "share" ? [2, 4, 12].map((parts) => ({ parts }))
              : [[0, 1, 1], [0, 3, 4], [1, 1, 3], [0, 12, 12], [2, 5, 6], [0, 7, 2]].map(([whole, numerator, denominator]) => ({ second_whole: whole!, second_numerator: numerator!, second_denominator: denominator! }));
            for (const second of seconds) {
              const args: JsonObject = { question, first_whole: firstWhole, first_numerator: firstNumerator, first_denominator: firstDenominator, view, ...second };
              const at = JSON.stringify(args);
              const card = call(args);
              cards += 1;
              drawsInside(card, at);
              const picture = pictureOf(card);
              assert.ok(picture.across >= 1 && picture.across <= 3 && picture.down >= 1 && picture.down <= 3, at);
              const facts = factsOf(card);
              const svg = drawn(card);
              assert.equal(drawnLine(svg), facts.sentence!.text, `${at}: the line is the sentence`);
              assert.equal(fractionProductTermsText(picture.line), facts.sentence!.text, at);
              if (question === "product") {
                assert.ok(facts.sentence!.text.endsWith(` = ${facts.product!.text}`), `${at}: the product is the line's end`);
                const held = (name: string) => Number(card.args[name] ?? 0);
                const cells = held("first_denominator") * held("second_denominator");
                assert.equal(drawnWords(svg), fill(FRACTION_PRODUCT_WORDS.cells, { count: facts.cells!.text, cell: cells === 1 ? "1" : `1/${cells}` }), at);
                const value = (held("first_whole") + held("first_numerator") / held("first_denominator")) * (held("second_whole") + held("second_numerator") / held("second_denominator"));
                assert.ok(Math.abs((facts.product!.value as number) - value) < 1e-9, `${at}: the product's value`);
              } else {
                assert.equal(drawnWords(svg), fill(FRACTION_PRODUCT_WORDS.piece, { piece: facts.piece!.text }), at);
                assert.ok(facts.sentence!.text.endsWith(` = ${facts.piece!.text}`), at);
              }
              if (firstWhole === 0 && firstDenominator === 3 && cards % 3 === 0) states += sweep(card, at);
            }
          }
        }
      }
    }
  }
  assert.ok(cards > 1000 && states > 100, `${cards} cards, ${states} slider states`);
});
