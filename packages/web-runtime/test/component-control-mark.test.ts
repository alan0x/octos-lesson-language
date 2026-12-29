/**
 * The open card task's target, marked on its control (decision 0032 amendment 5; owner, 2026-12-08: a card task
 * carries no hints; the program shows which control the task changes). The mark persists across renders, clears,
 * reaches a control in the rows section, and changes no box. And every parameter a card task can target, on every
 * first-party component, has a control `reveal` and `mark` find: a learner with no hint always has the mark.
 */
import test from "node:test";
import { stated } from "../../plugin-math/test/chance-fixtures.js";
import assert from "node:assert/strict";
import {
  FIRST_PARTY_COMPONENTS, adjustableAddresses, callComponent, checkComponentTarget, componentDefinition, componentTaskStart,
  type ComponentCardState, type ComponentDefinition, type JsonObject, type ParameterAddress, type SemanticBoardState,
} from "../../core/src/index.js";
import { ComponentControlsView, componentControlModels, componentControlWords, type ComponentControlModel } from "../src/index.js";

/** Just enough DOM for `ComponentControlsView`, with the attributes, ids and parents the mark uses. */
class FakeElement {
  children: FakeElement[] = [];
  parent: FakeElement | null = null;
  attributes = new Map<string, string>();
  dataset: Record<string, string> = {};
  hidden = false;
  open = false;
  disabled = false;
  checked = false;
  value = "";
  type = "";
  id = "";
  min = ""; max = ""; step = "";
  className = "";
  private text = "";
  classList = { toggle: () => undefined };
  constructor(readonly tagName: string) {}
  get textContent(): string { return this.children.length ? this.children.map((child) => child.textContent).join("") : this.text; }
  set textContent(value: string) { this.children = []; this.text = value; }
  get firstElementChild(): FakeElement | null { return this.children[0] ?? null; }
  get parentElement(): FakeElement | null { return this.parent; }
  get options(): FakeElement[] { return this.children; }
  append(...nodes: FakeElement[]): void { for (const node of nodes) { node.remove(); node.parent = this; this.children.push(node); } }
  replaceChildren(...nodes: FakeElement[]): void { for (const child of this.children) child.parent = null; this.children = []; this.append(...nodes); }
  remove(): void { if (this.parent) this.parent.children = this.parent.children.filter((child) => child !== this); this.parent = null; }
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  removeAttribute(name: string): void { this.attributes.delete(name); }
  addEventListener(): void {}
  all(): FakeElement[] { return this.children.flatMap((child) => [child, ...child.all()]); }
  /** Everything a box's size could follow: the tree's shape, classes and attributes, without the mark's own. */
  shape(): unknown {
    const attributes = [...this.attributes].filter(([name]) => name !== "aria-describedby");
    const data = Object.entries(this.dataset).filter(([name]) => name !== "target");
    return [this.tagName, this.className, this.hidden, this.open, attributes, data,
      this.children.filter((child) => !(child.tagName === "span" && child.id.startsWith("oll-component-target-"))).map((child) => child.shape())];
  }
}
class FakeSelect extends FakeElement {}

function withDom<T>(run: () => T): T {
  const globals = globalThis as unknown as Record<string, unknown>;
  const saved = { document: globals.document, HTMLSelectElement: globals.HTMLSelectElement };
  globals.document = { createElement: (tag: string) => (tag === "select" ? new FakeSelect(tag) : new FakeElement(tag)) };
  globals.HTMLSelectElement = FakeSelect;
  try { return run(); } finally { globals.document = saved.document; globals.HTMLSelectElement = saved.HTMLSelectElement; }
}

function boardOf(card: ComponentCardState, nodeId = "c"): SemanticBoardState {
  return { nodes: { [nodeId]: { id: nodeId, kind: "component", content: card } } } as unknown as SemanticBoardState;
}
const chartCall = { component: "shared/bar_chart@1", args: { value_label: "Votes", rows: [{ label: "apples", value: 7 }, { label: "bananas", value: 9 }, { label: "pears", value: 4 }], shown: 2 } };

function view(language = "zh-CN") {
  const container = new FakeElement("div");
  const controls = new ComponentControlsView(container as unknown as HTMLElement, () => undefined, (source, values) => componentControlWords(source, values, language));
  const row = (key: string) => container.all().find((element) => element.className === "oll-component-control" && element.dataset.key === key)!;
  const marked = () => container.all().filter((element) => element.dataset.target === "true" && element.className === "oll-component-control").map((element) => element.dataset.key);
  return { container, controls, row, marked };
}

test("the mark stays on its control across renders, follows the language, and clears", () => {
  withDom(() => {
    let language = "zh-CN";
    const container = new FakeElement("div");
    const controls = new ComponentControlsView(container as unknown as HTMLElement, () => undefined, (source, values) => componentControlWords(source, values, language));
    const models = componentControlModels(boardOf(callComponent(chartCall)));
    controls.render(models);
    const row = (key: string) => container.all().find((element) => element.className === "oll-component-control" && element.dataset.key === key)!;
    const unmarked = container.shape();
    const element = controls.mark({ nodeId: "c", path: "shown" });
    assert.equal(element, row("c|shown") as unknown as HTMLElement);
    assert.equal(row("c|shown").dataset.target, "true");
    // Screen readers: the input is described by a hidden element in the view's words.
    const input = row("c|shown").children[1]!;
    const describedBy = input.getAttribute("aria-describedby")!;
    const description = container.all().find((candidate) => candidate.id === describedBy)!;
    assert.equal(description.hidden, true);
    assert.equal(description.textContent, "练习要改的这一项");
    assert.equal(row("c|shown").children.at(-1), description, "after the label, the slider and its output");
    // The rows, their classes and attributes are what they were: the mark is a data attribute the CSS draws outside.
    assert.deepEqual(container.shape(), unmarked);
    // Every render keeps it (Learn renders on every React render; it reveals once per opening).
    for (let index = 0; index < 3; index += 1) controls.render(componentControlModels(boardOf(callComponent(chartCall))));
    assert.equal(row("c|shown").dataset.target, "true");
    assert.equal(container.all().filter((candidate) => candidate.dataset.target === "true" && candidate.className === "oll-component-control").length, 1);
    // The language switch shows at the next render, as the controls' own words do.
    language = "en-US";
    controls.render(models);
    assert.equal(description.textContent, "The practice task changes this");
    // Another target moves the mark; undefined clears it, and a render after that does not bring it back.
    controls.mark({ nodeId: "c", path: "show_mean" });
    assert.equal(row("c|shown").dataset.target, undefined);
    assert.equal(row("c|shown").children[1]!.getAttribute("aria-describedby"), null);
    assert.equal(row("c|show_mean").dataset.target, "true");
    assert.equal(controls.mark(undefined), undefined);
    language = "zh-CN";
    controls.render(models);
    assert.equal(container.all().some((candidate) => candidate.dataset.target !== undefined), false);
    assert.equal(container.all().some((candidate) => candidate.id === describedBy), false, "the description goes with the mark");
    assert.deepEqual(container.shape(), unmarked);
  });
});

test("a mark set before its control exists is applied when the control is made; one whose card goes is dropped from sight", () => {
  withDom(() => {
    const { controls, row, marked, container } = view();
    assert.equal(controls.mark({ nodeId: "c", path: "rows.r2.value" }), undefined);
    controls.render(componentControlModels(boardOf(callComponent(chartCall))));
    assert.deepEqual(marked(), ["c|rows.r2.value"]);
    assert.ok(row("c|rows.r2.value"));
    // The card leaves the board: no control, no mark, no description left behind.
    controls.render([]);
    assert.deepEqual(marked(), []);
    assert.equal(container.all().length, 0);
    // It comes back: the view still holds the target, so the new control is marked.
    controls.render(componentControlModels(boardOf(callComponent(chartCall))));
    assert.deepEqual(marked(), ["c|rows.r2.value"]);
  });
});

test("a target in the rows section: marked inside it once reveal opens it, and the closed section is marked too", () => {
  withDom(() => {
    const { controls, row, container } = view();
    const models = componentControlModels(boardOf(callComponent(chartCall)));
    controls.render(models);
    const section = container.all().find((element) => element.tagName === "details")!;
    assert.equal(section.open, false);
    controls.mark({ nodeId: "c", path: "rows.r3.value" });
    // Closed: the section carries the mark (the CSS rings its title while it is closed).
    assert.equal(section.dataset.target, "true");
    assert.equal(row("c|rows.r3.value").dataset.target, "true");
    const revealed = controls.reveal("c", "rows.r3.value");
    assert.equal(section.open, true);
    assert.equal(revealed, row("c|rows.r3.value") as unknown as HTMLElement);
    controls.render(models);
    assert.equal(row("c|rows.r3.value").dataset.target, "true");
    assert.equal(row("c|rows.r3.value").parentElement!.className, "oll-component-controls-row-list");
    // A target in the main controls leaves the section unmarked.
    controls.mark({ nodeId: "c", path: "shown" });
    assert.equal(section.dataset.target, undefined);
    controls.mark(undefined);
    assert.equal(section.dataset.target, undefined);
  });
});

test("shaded follows an area change out of the closed section and back, keeping its practice mark", () => {
  withDom(() => {
    const { controls, row, container } = view();
    const draw = (area: string) => controls.render(componentControlModels(boardOf(callComponent({ component: "math/hundred_grid@1", args: { shaded: 30, area } }))));
    draw("square_meter");
    const section = container.all().find((element) => element.tagName === "details")!;
    const shaded = row("c|shaded");
    controls.mark({ nodeId: "c", path: "shaded" });
    assert.equal(section.dataset.target, "true");
    draw("none");
    assert.equal(controls.reveal("c", "shaded"), shaded as unknown as HTMLElement);
    assert.equal(shaded.parentElement!.className, "oll-component-controls-main");
    assert.deepEqual([section.open, section.dataset.target, shaded.dataset.target], [false, undefined, "true"]);
    draw("square_meter");
    controls.reveal("c", "shaded");
    assert.equal(shaded.parentElement!.className, "oll-component-controls-row-list");
    assert.equal(section.open, true);
  });
});

test("two cards: only the target card's control is marked", () => {
  withDom(() => {
    const { controls, marked } = view();
    const board = { nodes: { a: { id: "a", kind: "component", content: callComponent(chartCall) }, b: { id: "b", kind: "component", content: callComponent(chartCall) } } } as unknown as SemanticBoardState;
    controls.render(componentControlModels(board));
    controls.mark({ nodeId: "b", path: "rows.r1.value" });
    assert.deepEqual(marked(), ["b|rows.r1.value"]);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Coverage: every parameter address a card task can target, on every first-party component, in every state where
// OLL's check admits it, has a visible control that `reveal` and `mark` find.

const rows = (count: number, row: (index: number) => JsonObject) => Array.from({ length: count }, (_, index) => row(index));
const choices = (id: string, name: string) => FIRST_PARTY_COMPONENTS.find((definition) => definition.id === id)!.signature.find((parameter) => parameter.name === name)!.allowed!.choices!;

/** The calls a lesson can leave a card in, one per value of every choice that changes which parameters apply. */
/** The balance's six counts, required (owner 2026-12-12): a call that writes one keeps its own. */
const BALANCE_COUNTS = { left_boxes: 0, left_units: 0, left_groups: 1, right_boxes: 0, right_units: 0, right_groups: 1 };

const STATES: Record<string, Array<{ condition: string; args: JsonObject }>> = {
  "shared/bar_chart": [
    { condition: "some bars shown", args: { value_label: "Votes", rows: rows(3, (index) => ({ label: `b${index}`, value: 2 + index })), shown: 2 } },
    { condition: "every bar shown", args: { value_label: "Votes", rows: rows(3, (index) => ({ label: `b${index}`, value: 2 + index })) } },
  ],
  "math/number_line_solution": choices("math/number_line_solution", "relation").map((relation) => ({
    condition: `relation ${relation}`, args: { relation, a: 1, ...(relation.includes("b") ? { b: 5 } : {}) },
  })),
  "shared/line_graph": [{ condition: "some points shown", args: { value_label: "Height", points: rows(3, (index) => ({ label: `w${index}`, value: 3 + index })), shown: 2 } }],
  "shared/picture_graph": [{ condition: "some columns shown", args: { value_label: "Books", rows: rows(3, (index) => ({ label: `k${index}`, value: 2 + index })), shown: 2 } }],
  "shared/dot_plot": [{ condition: "some values shown", args: { value_label: "Score", values: rows(4, (index) => ({ value: index + 1 })), shown: 2 } }],
  "shared/scatter_plot": [
    { condition: "own line off", args: { x_label: "Hours", y_label: "Score", pairs: rows(4, (index) => ({ x: index, y: 2 * index + 1 })), shown: 3 } },
    { condition: "own line on", args: { x_label: "Hours", y_label: "Score", pairs: rows(4, (index) => ({ x: index, y: 2 * index + 1 })), show_own_line: true } },
  ],
  "math/ten_frame": choices("math/ten_frame", "frame_size").map((frame_size) => ({ condition: `frame_size ${frame_size}`, args: { first: 4, second: 2, crossed: 1, frame_size } })),
  "math/part_whole": [
    { condition: "given parts (2)", args: { given: "parts", parts: rows(2, (index) => ({ value: index + 3 })) } },
    { condition: "given parts (3)", args: { given: "parts", parts: rows(3, (index) => ({ value: index + 2 })) } },
    { condition: "given whole_and_part", args: { given: "whole_and_part", whole: 10, part: 6 } },
  ],
  "math/equal_groups": choices("math/equal_groups", "layout").map((layout) => ({ condition: `layout ${layout}`, args: { groups: 3, size: 4, layout, shown: 2 } })),
  "math/share": choices("math/share", "by").map((by) => ({ condition: `by ${by}`, args: { total: 12, by, count: 3, dealt: 3, marked: 1 } })),
  // Tape diagrams, bar models and ratio tables (decision 0036): once per `given`, and both ratio layouts.
  "math/compare_bars": [
    { condition: "given amounts", args: { given: "amounts", first: 12, second: 7 } },
    { condition: "given difference", args: { given: "difference", first: 12, difference: 5, direction: "fewer" } },
  ],
  "math/unit_bars": choices("math/unit_bars", "given").map((given) => ({
    condition: `given ${given}`, args: { bars: [{ units: 3 }, { units: 5 }], given, value: 24, shaded: 1, ...(given === "bar" ? { known_bar: 2 } : {}) },
  })),
  "math/ratio_table": choices("math/ratio_table", "layout").map((layout) => ({
    condition: `layout ${layout}`, args: { quantities: [{ base: 3 }, { base: 5 }], rows: rows(3, (index) => ({ value: 6 + 3 * index, of: index === 1 ? 2 : 1 })), layout, shown: 2 },
  })),  // Fraction models (decision 0037).
  "math/fraction_parts": choices("math/fraction_parts", "shape").map((shape) => ({ condition: `shape ${shape}`, args: { numerator: 7, denominator: 4, shape, split: 2 } })),
  "math/fraction_strips": [
    { condition: "strips by place", args: { strips: rows(3, (index) => ({ numerator: 1, denominator: index + 2 })), common_unit: true } },
    { condition: "strips by name", args: { strips: rows(2, (index) => ({ numerator: index + 1, denominator: 4, label: `s${index}` })) } },
  ],
  "math/hundred_grid": choices("math/hundred_grid", "unit").map((unit) => ({ condition: `unit ${unit}`, args: { shaded: unit === "tenths" ? 13 : 135, unit } }))
    .concat([{ condition: "an area card", args: { shaded: 30, area: "square_decimeter" } as never }]),
  // The number line family (decision 0039): once per unknown, `show` and with or without lines.
  "math/number_line_steps": [
    { condition: "unknown end", args: { unknown: "end", start: 38, moves: [{ by: 5 }, { by: -3 }], via: "next_ten" } },
    { condition: "unknown start", args: { unknown: "start", end: 8, moves: [{ by: 3 }, { by: 2 }] } },
    { condition: "unknown move", args: { unknown: "move", start: 5, end: 12, reveal: false } },
  ],
  "math/number_line_skips": [
    { condition: "unknown end", args: { unknown: "end", size: 3, count: 4, direction: "back", start: 20 } },
    { condition: "unknown count", args: { unknown: "count", end: 14, size: 3 } },
    { condition: "unknown size", args: { unknown: "size", end: 12, count: 4 } },
  ],
  "math/number_line_points": choices("math/number_line_points", "show").map((show) => ({
    condition: `show ${show}`, args: { values: [{ value: -2 }, { value: 0.5, unit: "1/2" }, { value: 2.5, unit: "0.1" }], show },
  })),
  "math/number_line_names": [
    { condition: "one line", args: { values: [{ value: 0.75, unit: "1/4" }] } },
    { condition: "three lines", args: { values: [{ value: 0.5, unit: "1/2" }], lines: [{ parts: 2 }, { parts: 4 }, { parts: 8 }] } },
  ],
  "math/clock": [
    { condition: "read", args: { question: "read", time: 225 } },
    { condition: "set, answer kept back", args: { question: "set", time: 225, hands: 0, reveal: false } },
    { condition: "angle", args: { question: "angle", time: 195 } },
    { condition: "turn, answer kept back", args: { question: "turn", time: 0, duration: 20, hand: "minute", reveal: false } },
  ],
  "math/time_line": [
    { condition: "end asked", args: { unknown: "end", start: 165, duration: 35 } },
    { condition: "start asked", args: { unknown: "start", end: 200, duration: 95 } },
    { condition: "duration across midnight", args: { unknown: "duration", start: 1410, end: 1515, end_day: "next" } },
  ],
  "math/coins": [
    { condition: "total", args: { question: "total", currency: "USD", coins: [{ value: 25, count: 3 }, { value: 10, count: 12 }] } },
    { condition: "make", args: { question: "make", currency: "GBP", amount: 65, coins: [{ value: 50, count: 0 }, { value: 10, count: 1 }, { value: 5, count: 0 }] } },
    { condition: "exchange", args: { question: "exchange", currency: "CNY", coin: 100, into: 10, reveal: false } },
  ],
  "math/ruler": [
    { condition: "length, broken", args: { question: "length", ruler: "cm", start: 3, end: 10.5, broken: true } },
    { condition: "joined, answer kept back", args: { question: "joined", ruler: "in_4", start: 0, end: 4.25, second_start: 1, second_end: 3.5, reveal: false } },
  ],
  "math/scale_reading": [
    { condition: "reading, answer kept back", args: { question: "reading", scale: "jug_ml", reading: 730, reveal: false } },
    { condition: "change with a second unit", args: { question: "change", scale: "thermometer_c", reading: -5, second: 12, second_scale: true } },
    { condition: "newtons", args: { question: "reading", scale: "straight_n", reading: 3.5 } },
  ],
  // Measuring tools (decision 0041): held values, as a call's degrees are once read.
  "math/protractor": [
    { condition: "measure, answer kept back", args: { question: "measure", angle: 35, reveal: false } },
    { condition: "measure past a half turn", args: { question: "measure", angle: 250, first_arm: "left" } },
    { condition: "draw", args: { question: "draw", angle: 120, arm: 0 } },
  ],
  // Algebra and area (decision 0042): held values, as a call's coefficients are once read; a two-part first factor has Split.
  "math/area_model": [
    { condition: "product split in two, answer kept back", args: { question: "product", first: [{ coefficient: 5 }, { coefficient: 2 }], second: [{ coefficient: 3 }], reveal: false } },
    { condition: "side with a remainder", args: { question: "side", first: [{ coefficient: 13 }], area: [{ coefficient: 1717 }] } },
    { condition: "factor", args: { question: "factor", area: [{ coefficient: 1, x: 2 }, { coefficient: 5, x: 1 }, { coefficient: 6 }] } },
  ],
  "math/algebra_tiles": [
    { condition: "collect, answer kept back", args: { question: "collect", first: [{ coefficient: 3, x: 1 }, { coefficient: 2 }, { coefficient: -1, x: 1 }, { coefficient: -5 }], reveal: false } },
    { condition: "subtract", args: { question: "subtract", first: [{ coefficient: 2, x: 1 }], second: [{ coefficient: 3 }] } },
  ],
  // Algebra and area (decision 0042).
  "math/fraction_product": [
    { condition: "product, answer kept back", args: { question: "product", first_numerator: 2, first_denominator: 3, second_numerator: 3, second_denominator: 4, reveal: false } },
    { condition: "mixed numbers", args: { question: "product", first_whole: 1, first_numerator: 1, first_denominator: 2, second_whole: 2, second_numerator: 1, second_denominator: 3 } },
    { condition: "share on a bar", args: { question: "share", first_numerator: 2, first_denominator: 3, parts: 2, view: "bar" } },
  ],
  // The balance (decision 0042 §6): boxes on both pans, a division legal at the call (by the boxes' count and by groups).
  "math/balance": [
    { condition: "solve with boxes on both pans", args: { ...BALANCE_COUNTS, question: "solve", left_boxes: 1, left_units: 7, right_boxes: 3, right_units: 1 } },
    { condition: "solve, divide by the boxes", args: { ...BALANCE_COUNTS, question: "solve", left_boxes: 3, right_units: 20, reveal: false } },
    { condition: "solve, divide the groups", args: { ...BALANCE_COUNTS, question: "solve", left_groups: 3, left_boxes: 1, left_units: 2, right_units: 21 } },
    { condition: "missing", args: { ...BALANCE_COUNTS, question: "missing", left_units: 7, right_boxes: 1, right_units: 2 } },
  ],
  // Probability and sets (decision 0043): each card's states in its block.
  // chance start
  "math/chance": [
    { condition: "a die, even", args: stated({ question: "probability", device: "die", outcomes: [1, 2, 3, 4, 5, 6].map((n) => ({ label: String(n), number: n })), condition: "even" }) },
    { condition: "a draw from a bag, one red out", args: stated({ question: "draw", device: "bag", outcomes: [{ label: "red", colour: "red", count: 3, event: true, drawn: 1 }, { label: "blue", colour: "blue", count: 5 }] }) },
    { condition: "trials of a spinner, answer kept back", args: stated({ question: "trials", device: "spinner", outcomes: [{ label: "A", count: 1, event: true }, { label: "B", count: 3 }], reveal: false }) },
    { condition: "two spinners compared", args: stated({ question: "compare", device: "spinner", outcomes: [{ label: "A", count: 3, event: true }, { label: "B", count: 5 }, { label: "A", count: 1, event: true, device: 2 }, { label: "B", count: 1, device: 2 }] }) },
  ],
  // chance end
  // sample_space start
  "math/sample_space": [
    { condition: "a coin and a die", args: { question: "count", first: [{ label: "H" }, { label: "T" }], second: [1, 2, 3, 4, 5, 6].map((n) => ({ label: String(n), number: n })) } },
    { condition: "given the first die is 6, answer kept back", args: { question: "given", first: [1, 2, 3, 4, 5, 6].map((n) => ({ label: String(n), number: n, given: n === 6 })), second: [1, 2, 3, 4, 5, 6].map((n) => ({ label: String(n), number: n })), combine: "sum", condition: "at_least", number: 10, reveal: false } },
    { condition: "a bag not put back, as a tree", args: { question: "probability", join: "and", first: [{ label: "red", count: 3, event: true }, { label: "blue", count: 2 }], second: [{ label: "red", count: 3, event: true }, { label: "blue", count: 2 }], replace: false, view: "tree" } },
  ],
  // sample_space end
  // venn start
  "math/venn": [
    { condition: "even and multiples of 3", args: { question: "sort", sets: [{ label: "Even", rule: "even" }, { label: "Multiples of 3", rule: "multiple_of", number: 3 }], items: [1, 2, 3, 4, 5, 6].map((n) => ({ label: String(n), number: n })) } },
    { condition: "guess my rule, labels kept back", args: { question: "rule", sets: [{ label: "Four sides", rule: "four_sides" }], items: [{ label: "square", shape: "square" }, { label: "circle", shape: "circle" }], reveal: false } },
    { condition: "place on a Carroll table", args: { question: "place", view: "carroll", sets: [{ label: "Odd", rule: "odd" }, { label: "Prime", rule: "prime" }], items: [2, 7, 9].map((n) => ({ label: String(n), number: n, asked: n === 9 })), reveal: false } },
  ],
  // venn end
  // two_way start
  "math/two_way": [
    { condition: "missing counts", args: { question: "missing", rows: [{ label: "Boys", first: 8, total: 15 }, { label: "Girls", second: 6 }], columns: [{ label: "Cats" }, { label: "Dogs" }], total: 30 } },
    { condition: "given, a given row", args: { question: "given", rows: [{ label: "Boys", first: 8, second: 7, given: true }, { label: "Girls", first: 9, second: 6 }], columns: [{ label: "Cats", event: true }, { label: "Dogs" }] } },
  ],
  // two_way end
};

/** Values to try for a target: the control's own ends, steps near them and its middle, or the type's values. */
function candidates(definition: ComponentDefinition, card: ComponentCardState, address: ParameterAddress): unknown[] {
  const limits = definition.limits(card.args, card.frame, address);
  const type = (address.row?.field ?? address.parameter).type;
  if (limits?.type === "number" || limits?.type === "integer") {
    const step = limits.type === "integer" ? 1 : limits.step;
    const count = Math.round((limits.max - limits.min) / step);
    return [...new Set([0, 1, 2, Math.floor(count / 2), count - 1, count].filter((index) => index >= 0 && index <= count).map((index) => Number((limits.min + index * step).toPrecision(12))))];
  }
  if (limits?.type === "choice") return [...limits.choices];
  if (type === "boolean") return [true, false];
  if (type === "choice") return [...((address.row?.field ?? address.parameter).allowed?.choices ?? [])];
  return [0, 1, 2, 3, 5, 8];
}

/** The address as the table writes it: a row's field by its parameter and field, any row. */
const pattern = (address: ParameterAddress) => (address.row ? `${address.parameter.name}.<row>.${address.row.field.name}` : address.path);

interface Cell {
  component: string;
  address: string;
  /** The lesson states where a first task may target it, and where it may not (no control in sight is then fine). */
  first: Set<string>;
  notFirst: Set<string>;
  /** Task openings after an earlier target where it may be targeted. */
  later: number;
  checked: number;
  found: boolean;
  misses: string[];
}

function coverage(): Cell[] {
  const cells = new Map<string, Cell>();
  const cell = (component: string, address: string) => {
    const key = `${component} ${address}`;
    let entry = cells.get(key);
    if (!entry) { entry = { component, address, first: new Set(), notFirst: new Set(), later: 0, checked: 0, found: true, misses: [] }; cells.set(key, entry); }
    return entry;
  };
  return withDom(() => {
    for (const definition of FIRST_PARTY_COMPONENTS) {
      for (const parameter of definition.signature) {
        if (parameter.type === "rows") for (const field of parameter.rows?.fields ?? []) { if (field.access === "adjustable") cell(definition.id, `${parameter.name}.<row>.${field.name}`); }
        else if (parameter.access === "adjustable") cell(definition.id, parameter.name);
      }
      for (const state of STATES[definition.id]!) {
        const lessonCard = callComponent({ component: `${definition.id}@${definition.major}`, args: state.args });
        // The first task opens on the lesson's values; a second opens after each target the first could have.
        const opens: Array<{ condition: string; later: boolean; card: ComponentCardState }> = [{ condition: state.condition, later: false, card: componentTaskStart(lessonCard, []) }];
        for (const address of adjustableAddresses(definition, lessonCard.args)) {
          for (const value of candidates(definition, lessonCard, address)) {
            if (checkComponentTarget(lessonCard, address.path, value) !== true) continue;
            opens.push({ condition: `${state.condition}, after a task set ${address.path} to ${JSON.stringify(value)}`, later: true, card: componentTaskStart(lessonCard, [{ parameter: address.path, value }]) });
          }
        }
        for (const open of opens) {
          const container = new FakeElement("div");
          const controls = new ComponentControlsView(container as unknown as HTMLElement, () => undefined);
          const models: ComponentControlModel[] = componentControlModels(boardOf(open.card));
          controls.render(models);
          const own = componentDefinition(open.card.component);
          for (const address of adjustableAddresses(own, open.card.args)) {
            const admitted = candidates(own, open.card, address).some((value) => checkComponentTarget(open.card, address.path, value) === true);
            const entry = cell(definition.id, pattern(address));
            if (!admitted) { if (!open.later) entry.notFirst.add(open.condition); continue; }
            if (open.later) entry.later += 1; else entry.first.add(open.condition);
            entry.checked += 1;
            // As a host does when the task opens: reveal, then mark; the control and everything around it in sight.
            const revealed = controls.reveal("c", address.path) as unknown as FakeElement | undefined;
            const markedElement = controls.mark({ nodeId: "c", path: address.path }) as unknown as FakeElement | undefined;
            let ok = Boolean(revealed) && revealed === markedElement && revealed!.dataset.target === "true" && !revealed!.hidden && !container.hidden;
            for (let parent = revealed?.parent; ok && parent && parent !== container; parent = parent.parent) {
              if (parent.hidden || (parent.tagName === "details" && !parent.open)) ok = false;
            }
            if (!ok) { entry.found = false; entry.misses.push(`${open.condition}: ${address.path}`); }
            controls.mark(undefined);
          }
        }
      }
    }
    return [...cells.values()];
  });
}

test("coverage: every address a card task can target has a control in sight that reveal and mark find", () => {
  const table = coverage();
  if (process.env.OLL_PRINT_COVERAGE) {
    const notFirst = (cell: Cell) => [...cell.notFirst].filter((condition) => !cell.first.has(condition));
    const conditions = (cell: Cell) => {
      const states = STATES[cell.component]!.length;
      const first = cell.first.size === states ? "every state" : [...cell.first].join("; ");
      const not = notFirst(cell);
      return `${first || "no lesson state"}${not.length ? ` (not: ${not.join("; ")})` : ""}; after an earlier target: ${cell.later}`;
    };
    const sorted = [...table].sort((a, b) => Number(a.found) - Number(b.found));
    console.log(["| Component | Address | Admitted when (lesson states; second-task openings) | Openings checked | Control found |", "| --- | --- | --- | --- | --- |",
      ...sorted.map((cell) => `| ${cell.component} | \`${cell.address}\` | ${conditions(cell)} | ${cell.checked} | ${cell.checked === 0 ? "n/a" : cell.found ? "yes" : `NO: ${cell.misses.slice(0, 3).join("; ")}`} |`)].join("\n"));
  }
  assert.equal(new Set(table.map((cell) => cell.component)).size, 34);
  assert.deepEqual(table.filter((cell) => !cell.found).map((cell) => `${cell.component} ${cell.address}: ${cell.misses.slice(0, 3).join("; ")}`), []);
  // Every adjustable parameter is a target somewhere: the sweep reaches them all. A hundred grid's `unit` is the lesson's
  // to switch and has no control (decision 0037 amendment 1), so no card task can target it; so is the points line's
  // `show` (owner 2026-12-10, decision 0039 §6), and a hundred grid's `reveal`, which only the lesson turns (decision 0049).
  assert.deepEqual(table.filter((cell) => cell.checked === 0).map((cell) => `${cell.component} ${cell.address}`), ["math/hundred_grid unit", "math/hundred_grid reveal", "math/number_line_points show"]);
});
