// The number line family as components (decision 0039): numbers on a stated unit (§2); each component's truth table
// over every unknown, with `reveal` on and off and on a unit with no short decimal (1/3); refusals at the call (§10);
// the card's size under every learner value (§8); the learner's ranges (§9); the facts as the card writes them (§11).
import test from "node:test";
import assert from "node:assert/strict";
import {
  adjustableAddresses, applyLearnerSet, callComponent, checkComponentArgs, checkComponentTarget, componentCardAt, componentCardFacts, componentTargetMet, componentTaskStart, deriveExecutionRequirements, learnerCanSet,
  assertAuthoringSchema, normalizeAuthoringLesson, parameterApplies, reduceCanonicalEvents, validateAuthoringLesson, parameterLimits, planLessonSet, type AuthoringLesson, type ComponentCardState, type ComponentDefinition, type JsonObject,
} from "../../core/src/index.js";
import {
  NUMBER_LINE_NAMES_COMPONENT, NUMBER_LINE_POINTS_COMPONENT, NUMBER_LINE_SKIPS_COMPONENT, NUMBER_LINE_STEPS_COMPONENT,
} from "../src/index.js";
import { decimalName, exact, lineUnitOf, onUnit, percentName, pointNameOf, readWrittenNumber, unitOf, writeNumber } from "../src/number-line-common.js";
import { jumpEnds, numberLineValue, type NumberLineContent } from "../src/number-line.js";
import { renderNumberLine, type NumberLineComponentView } from "../src/number-line-view.js";

const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const call = (component: string, args: JsonObject) => callComponent({ component, args }, "content", failing);
const facts = (card: ComponentCardState) => Object.fromEntries(componentCardFacts(card).map((fact) => [fact.name, fact.text]));
const lineOf = (card: ComponentCardState) => card.derived.line as unknown as NumberLineContent;
const viewOf = (card: ComponentCardState) => card.derived.view as unknown as NumberLineComponentView;
const labels = (card: ComponentCardState, part: "points" | "jumps") => ((lineOf(card)[part] ?? []) as Array<{ label?: string }>).map((each) => each.label ?? "");
const refused = (definition: ComponentDefinition, args: JsonObject, pattern: RegExp) =>
  assert.throws(() => checkComponentArgs(definition, args, "args", failing), pattern, JSON.stringify(args));

/** Just enough of a DOM to draw a card and read its drawing's height and texts. */
class FakeElement {
  readonly children: FakeElement[] = [];
  readonly attributes = new Map<string, string>();
  readonly dataset: Record<string, string> = {};
  readonly style: Record<string, string> = {};
  readonly classNames = new Set<string>();
  parent: FakeElement | undefined;
  textContent = "";
  title = "";
  type = "";
  disabled = false;
  constructor(readonly tagName: string) {}
  get className(): string { return [...this.classNames].join(" "); }
  set className(value: string) { this.classNames.clear(); for (const name of value.split(/\s+/u).filter(Boolean)) this.classNames.add(name); }
  readonly classList = {
    add: (...names: string[]) => { for (const name of names) this.classNames.add(name); },
    contains: (name: string) => this.classNames.has(name),
    toggle: (name: string, on?: boolean) => { if (on ?? !this.classNames.has(name)) this.classNames.add(name); else this.classNames.delete(name); },
  };
  get id(): string { return this.attributes.get("id") ?? ""; }
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  addEventListener(): void {}
  append(...nodes: FakeElement[]): void {
    for (const node of nodes) {
      if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1);
      node.parent = this; this.children.push(node);
    }
  }
  replaceWith(node: FakeElement): void { const siblings = this.parent!.children; siblings[siblings.indexOf(this)] = node; node.parent = this.parent; }
  contains(node: unknown): boolean { return node === this || this.children.some((child) => child.contains(node)); }
  focus(): void {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; }
  querySelectorAll(selector: string): FakeElement[] {
    const name = selector.replace(/^\./u, "");
    return this.children.flatMap((child) => [...(child.classNames.has(name) ? [child] : []), ...child.querySelectorAll(selector)]);
  }
  querySelector(selector: string): FakeElement | null { return this.querySelectorAll(selector)[0] ?? null; }
}

/** The card drawn as the presenter draws it: its line, its words row and its own drawing. */
function draw(card: ComponentCardState): FakeElement {
  const fakeDocument = { createElement: (tag: string) => new FakeElement(tag), createElementNS: (_ns: string, tag: string) => new FakeElement(tag), activeElement: null };
  Object.defineProperty(globalThis, "document", { configurable: true, value: fakeDocument });
  Object.defineProperty(globalThis, "HTMLButtonElement", { configurable: true, value: FakeElement });
  try {
    const element = new FakeElement("article");
    const content = { ...structuredClone(card.derived.line as JsonObject), caption: card.derived.caption };
    renderNumberLine(element as unknown as HTMLElement, content, { applyEmphasis() {}, component: viewOf(card) });
    return element;
  } finally {
    delete (globalThis as { document?: unknown }).document;
    delete (globalThis as { HTMLButtonElement?: unknown }).HTMLButtonElement;
  }
}
const heightOf = (card: ComponentCardState) => draw(card).querySelector(".number-line-preview")!.getAttribute("viewBox")!.split(" ")[3];
const tickTexts = (card: ComponentCardState) => draw(card).querySelectorAll(".number-line-tick-label").map((each) => each.textContent);

/**
 * Every adjustable address has a control; every value the learner can reach (each control's ends and middle, both
 * states of a switch, moved one after another) keeps the frame and the card's height (§8), keeps every landing and
 * point on the line, and passes `check`.
 */
function learnerReach(definition: ComponentDefinition, start: ComponentCardState, check: (moved: ComponentCardState, at: string) => void = () => {}): number {
  let states = 0;
  const height = heightOf(start);
  let card = start;
  for (let round = 0; round < 2; round += 1) {
    for (const address of adjustableAddresses(definition, card.args)) {
      const limits = parameterLimits(definition, card, address.path);
      // A parameter the call does not write (the unknown) has no control: the runtime hides it.
      if (!parameterApplies(definition, card.args, address.parameter) || (address.parameter.name === card.args.unknown)) { assert.equal(limits, undefined, `${address.path}: the unknown has no control`); continue; }
      // The points line's `show` is the lesson's alone (owner 2026-12-10, as the hundred grid's unit): no control.
      if (definition.id === "math/number_line_points" && address.path === "show") { assert.equal(limits, undefined, "show has no control"); continue; }
      assert.ok(limits, `${address.path} has a control`);
      const values = limits!.type === "integer" || limits!.type === "number" ? [limits!.max, limits!.min, Number(((limits!.min + limits!.max) / 2).toPrecision(12))] : limits!.type === "boolean" ? [false, true] : [];
      for (const raw of values) {
        const value: unknown = limits!.type === "number" ? Number((limits!.min + Math.round(((raw as number) - limits!.min) / limits!.step) * limits!.step).toPrecision(12)) : raw;
        if (!learnerCanSet(definition, card, address.path, value)) continue;
        const moved = applyLearnerSet(definition, card, address.path, value, failing);
        const at: string = `${definition.id} ${address.path} = ${String(value)}`;
        assert.deepEqual(moved.frame, start.frame, `${at}: the frame stays`);
        assert.equal(heightOf(moved), height, `${at}: the card keeps its height`);
        const line = lineOf(moved);
        for (const point of line.points ?? []) {
          const v = numberLineValue(point.value)!;
          assert.ok(v >= line.range.min - 1e-9 && v <= line.range.max + 1e-9, `${at}: point ${point.as} at ${v} is on the line ${line.range.min}..${line.range.max}`);
        }
        for (const jump of line.jumps ?? []) {
          const ends = jumpEnds(line, jump)!;
          assert.ok(ends, `${at}: jump ${jump.as} has ends`);
          for (const end of [ends.from, ends.to]) assert.ok(end >= line.range.min - 1e-9 && end <= line.range.max + 1e-9, `${at}: jump ${jump.as} lands on the line (${end})`);
        }
        check(moved, at);
        states += 1;
        if (value === values[values.length - 1] || raw === values[values.length - 1]) card = moved;
      }
    }
  }
  return states;
}

// --- §2: numbers on a unit ---

test("§2: a number is a whole number of its unit within 5%; fractions are written over the unit's parts, decimals exactly", () => {
  const third = unitOf("1/3");
  assert.deepEqual(onUnit(0.33, third), exact(1, 3));
  assert.deepEqual(onUnit(0.6667, third), exact(2, 3));
  assert.equal(onUnit(0.3, third), undefined, "0.3 is 10% from 1/3");
  assert.deepEqual(onUnit(0.75, unitOf("0.01")), exact(3, 4));
  assert.equal(onUnit(0.755, unitOf("0.01")), undefined);
  assert.equal(writeNumber(exact(3, 4), unitOf("1/8")), "6/8", "on eighths, as the line's ticks count them");
  assert.equal(writeNumber(exact(7, 3), unitOf("1/2")), "7/3", "not a whole number of halves: lowest terms");
  assert.equal(writeNumber(exact(7, 4), unitOf("1/4"), true), "1 3/4");
  assert.equal(writeNumber(exact(-5, 2), unitOf("1/2")), "−5/2");
  assert.equal(writeNumber(exact(12, 5), unitOf("1")), "2.4");
  assert.equal(writeNumber(exact(3, 4), unitOf("0.1")), "0.75", "a decimal with the places it needs");
  assert.equal(writeNumber(exact(7, 3), unitOf("1")), "7/3", "no short decimal: a fraction");
  assert.deepEqual(decimalName(exact(1, 3)), { card: "≈ 0.333", fact: "0.333…" });
  assert.deepEqual(percentName(exact(3, 4)), { card: "75%", fact: "75%" });
  assert.deepEqual(percentName(exact(1, 3)), { card: "≈ 33.3%", fact: "33.333…%" });
});

test("core §3: a parameter can belong to several values of a choice (required_when.in): required in each, refused in the others", () => {
  refused(NUMBER_LINE_STEPS_COMPONENT, { unknown: "end", moves: [{ by: 2 }] }, /'start' is required/);
  refused(NUMBER_LINE_STEPS_COMPONENT, { unknown: "move", start: 2 }, /'end' is required/);
  refused(NUMBER_LINE_STEPS_COMPONENT, { unknown: "move", start: 2, end: 5, moves: [{ by: 3 }] }, /moves.*end or start/);
  refused(NUMBER_LINE_STEPS_COMPONENT, { unknown: "end", start: 2, end: 5, moves: [{ by: 3 }] }, /end.*start or move/);
  refused(NUMBER_LINE_SKIPS_COMPONENT, { unknown: "size", end: 12 }, /'count' is required/);
  refused(NUMBER_LINE_SKIPS_COMPONENT, { unknown: "count", end: 12, size: 3, direction: "back" }, /direction.*end/);
  assert.ok(checkComponentArgs(NUMBER_LINE_STEPS_COMPONENT, { unknown: "start", end: 8, moves: [{ by: 3 }] }, "args", failing));
});

// --- §4: steps ---

test("steps: unknown end, start or move; via splits a move at the next ten or whole; the sum names each jump", () => {
  const sum = call("math/number_line_steps@1", { unknown: "end", start: 38, moves: [{ by: 5 }], via: "next_ten" });
  assert.deepEqual(labels(sum, "jumps"), ["+2", "+3"]);
  assert.equal(sum.derived.caption, "38 + 2 + 3 = 43");
  assert.equal(facts(sum).end, "43");
  assert.equal(facts(sum).landing_1, "40");
  assert.equal(facts(sum).landing_2, "43");
  const back = call("math/number_line_steps@1", { unknown: "end", start: 52, moves: [{ by: -7 }], via: "next_ten" });
  assert.equal(back.derived.caption, "52 − 2 − 5 = 45");
  const start = call("math/number_line_steps@1", { unknown: "start", end: 8, moves: [{ by: 3 }] });
  assert.equal(facts(start).start, "5");
  assert.equal(start.derived.caption, "5 + 3 = 8");
  const move = call("math/number_line_steps@1", { unknown: "move", start: 5, end: 12 });
  assert.equal(facts(move).move_1, "+7");
  assert.equal(move.derived.caption, "5 + 7 = 12");
  const whole = call("math/number_line_steps@1", { unknown: "end", start: 2.7, moves: [{ by: 0.75 }], via: "next_whole", unit: "0.01" });
  assert.equal(whole.derived.caption, "2.7 + 0.3 + 0.45 = 3.45");
  const path = call("math/number_line_steps@1", { unknown: "end", start: 20, moves: [{ by: 30, label: "tens" }, { by: 4 }, { by: -6 }] });
  assert.deepEqual(labels(path, "jumps"), ["tens", "+4", "−6"]);
  assert.equal(facts(path).end, "48");
});

test("steps with reveal off: the unknown is ? on its point, its tick and in the sum, and only the unknown", () => {
  const end = call("math/number_line_steps@1", { unknown: "end", start: 38, moves: [{ by: 5 }], reveal: false });
  assert.equal(end.derived.caption, "38 + 5 = ?");
  assert.deepEqual(labels(end, "points"), ["", "?"]);
  assert.deepEqual(viewOf(end).hidden, [43]);
  assert.ok(tickTexts(end).includes("?") && !tickTexts(end).includes("43"), "the end's tick reads ?");
  const start = call("math/number_line_steps@1", { unknown: "start", end: 8, moves: [{ by: 3 }], reveal: false });
  assert.equal(start.derived.caption, "? + 3 = 8");
  assert.deepEqual(labels(start, "points"), ["?", ""]);
  assert.deepEqual(viewOf(start).hidden, [5]);
  const move = call("math/number_line_steps@1", { unknown: "move", start: 5, end: 12, reveal: false, via: "next_ten" });
  assert.equal(move.derived.caption, "5 + ? = 12");
  assert.deepEqual(labels(move, "jumps"), ["?", "?"]);
  assert.deepEqual(labels(move, "points"), ["", ""]);
  assert.equal(viewOf(move).hidden, undefined, "the start and end are given: no tick is hidden");
  // The facts are the lesson's values whatever reveal says (§11).
  assert.equal(facts(end).end, "43");
  assert.equal(facts(move).move_1, "+7");
  // The card is as tall either way.
  assert.equal(heightOf(end), heightOf(call("math/number_line_steps@1", { unknown: "end", start: 38, moves: [{ by: 5 }] })));
});

test("steps on thirds: exact fractions as card values, jumps from a fraction, landings and the sum exact", () => {
  const card = call("math/number_line_steps@1", { unknown: "end", start: 0.3333, moves: [{ by: 0.6667 }, { by: 1.3333 }], unit: "1/3" });
  assert.equal(card.derived.caption, "1/3 + 2/3 + 4/3 = 7/3");
  assert.equal(facts(card).landing_1, "1");
  const line = lineOf(card);
  const ends = line.jumps!.map((jump) => jumpEnds(line, jump)!);
  for (const [index, [from, to]] of [[1 / 3, 1], [1, 7 / 3]].entries()) {
    assert.ok(Math.abs(ends[index]!.from - from!) < 1e-9 && Math.abs(ends[index]!.to - to!) < 1e-9, `jump ${index + 1}: ${JSON.stringify(ends[index])}`);
  }
  assert.equal(line.jumps![0]!.from, "1/3", "a start with no short decimal is an exact fraction string");
  assert.equal(line.ticks?.subdivisions, 3);
  const mixed = call("math/number_line_steps@1", { unknown: "end", start: 0.3333, moves: [{ by: 2 }], unit: "1/3", mixed: true });
  assert.equal(mixed.derived.caption, "1/3 + 2 = 2 1/3");
});

test("steps refusals (§10): a move of 0, a number off its unit, a start equal to the end", () => {
  refused(NUMBER_LINE_STEPS_COMPONENT, { unknown: "end", start: 3, moves: [{ by: 0 }] }, /move 1 is 0/);
  refused(NUMBER_LINE_STEPS_COMPONENT, { unknown: "end", start: 3.5, moves: [{ by: 1 }] }, /not a whole number of 1/);
  refused(NUMBER_LINE_STEPS_COMPONENT, { unknown: "end", start: 0.3, moves: [{ by: 1 }], unit: "1/3" }, /not a whole number of 1\/3/);
  refused(NUMBER_LINE_STEPS_COMPONENT, { unknown: "move", start: 4, end: 4 }, /same number/);
  refused(NUMBER_LINE_STEPS_COMPONENT, { unknown: "end", start: 1, moves: rows(5, () => ({ by: 1 })) }, /1 to 4 rows/);
});

test("steps under the learner (§8, §9): every landing stays on the line, a move keeps its sign and never stops at 0, the card keeps its height", () => {
  for (const args of [
    { unknown: "end", start: 38, moves: [{ by: 5 }, { by: -3 }], via: "next_ten" },
    { unknown: "start", end: 8, moves: [{ by: 3 }, { by: 2 }] },
    { unknown: "move", start: 5, end: 12 },
    { unknown: "end", start: 0.3333, moves: [{ by: 0.6667 }], unit: "1/3", reveal: false },
  ] as JsonObject[]) {
    const card = call("math/number_line_steps@1", args);
    const states = learnerReach(NUMBER_LINE_STEPS_COMPONENT, card, (moved, at) => {
      for (const [index, move] of ((moved.args.moves ?? []) as JsonObject[]).entries()) {
        const before = ((card.args.moves as JsonObject[])[index]!.by as number);
        assert.ok(Math.sign(move.by as number) === Math.sign(before) && move.by !== 0, `${at}: move ${index + 1} keeps its sign`);
      }
    });
    assert.ok(states > 0, JSON.stringify(args));
  }
});

// --- §5: skips ---

test("skips: unknown end, count or size; a remainder past the last whole jump; back jumps; a size worked out exactly", () => {
  const times = call("math/number_line_skips@1", { unknown: "end", size: 3, count: 4, direction: "forward" });
  assert.equal(times.derived.caption, "4 × 3 = 12");
  assert.equal(lineOf(times).jumps!.length, 4);
  assert.deepEqual(labels(times, "jumps"), ["+3", "+3", "+3", "+3"]);
  const back = call("math/number_line_skips@1", { unknown: "end", start: 20, size: 4, count: 3, direction: "back" });
  assert.equal(back.derived.caption, "20 − 3 × 4 = 8");
  assert.equal(facts(back).end, "8");
  const fits = call("math/number_line_skips@1", { unknown: "count", end: 12, size: 3 });
  assert.equal(fits.derived.caption, "12 ÷ 3 = 4");
  assert.equal(facts(fits).remainder, undefined);
  const left = call("math/number_line_skips@1", { unknown: "count", end: 14, size: 3 });
  assert.equal(left.derived.caption, "14 ÷ 3 = 4 {remainder} 2", "the runtime writes its own word for what is left");
  assert.equal(facts(left).sentence, "14 ÷ 3 = 4 r 2");
  assert.equal(facts(left).remainder, "2");
  assert.deepEqual(labels(left, "jumps").slice(-1), ["2"]);
  const down = call("math/number_line_skips@1", { unknown: "count", start: 12, end: 0, size: 4 });
  assert.equal(facts(down).count, "3", "the end on the other side: back jumps, counted the same");
  const share = call("math/number_line_skips@1", { unknown: "size", end: 12, count: 5 });
  assert.equal(facts(share).size, "2.4");
  const thirds = call("math/number_line_skips@1", { unknown: "size", end: 7, count: 3 });
  assert.equal(facts(thirds).size, "7/3");
  assert.equal(lineOf(thirds).ticks?.subdivisions, 3, "the ticks follow the size");
  const tenths = call("math/number_line_skips@1", { unknown: "end", size: 0.2, count: 6, direction: "forward", unit: "0.1" });
  assert.equal(tenths.derived.caption, "6 × 0.2 = 1.2");
  const quarters = call("math/number_line_skips@1", { unknown: "end", size: 0.75, count: 3, direction: "forward", unit: "1/4", mixed: true });
  assert.equal(quarters.derived.caption, "3 × 3/4 = 2 1/4");
});

test("skips with reveal off: the end on its point and tick, the count only in the sum (the hops are drawn to count), the size on every hop", () => {
  const end = call("math/number_line_skips@1", { unknown: "end", size: 3, count: 4, direction: "forward", reveal: false });
  assert.equal(end.derived.caption, "4 × 3 = ?");
  assert.deepEqual(labels(end, "points"), ["", "?"]);
  assert.deepEqual(viewOf(end).hidden, [12]);
  const count = call("math/number_line_skips@1", { unknown: "count", end: 14, size: 3, reveal: false });
  assert.equal(count.derived.caption, "14 ÷ 3 = ? {remainder} ?");
  assert.equal(lineOf(count).jumps!.length, 5, "four hops and the rest, still drawn");
  const size = call("math/number_line_skips@1", { unknown: "size", end: 12, count: 4, reveal: false });
  assert.equal(size.derived.caption, "12 ÷ 4 = ?");
  assert.deepEqual(labels(size, "jumps"), ["?", "?", "?", "?"]);
  assert.equal(heightOf(end), heightOf(call("math/number_line_skips@1", { unknown: "end", size: 3, count: 4, direction: "forward" })));
});

test("skips refusals (§10): more than 24 jumps, a size of 0, a jump longer than the way, start equal to end", () => {
  refused(NUMBER_LINE_SKIPS_COMPONENT, { unknown: "end", size: 1, count: 25, direction: "forward" }, /at most 24/);
  refused(NUMBER_LINE_SKIPS_COMPONENT, { unknown: "end", size: 0, count: 2, direction: "forward" }, /more than 0/);
  refused(NUMBER_LINE_SKIPS_COMPONENT, { unknown: "count", end: 2, size: 3 }, /longer than the way/);
  refused(NUMBER_LINE_SKIPS_COMPONENT, { unknown: "count", end: 100, size: 2 }, /more than 24 jumps/);
  refused(NUMBER_LINE_SKIPS_COMPONENT, { unknown: "size", start: 5, end: 5, count: 2 }, /same number/);
  refused(NUMBER_LINE_SKIPS_COMPONENT, { unknown: "end", size: 0.25, count: 2, direction: "forward" }, /not a whole number of 1/);
});

test("skips under the learner (§8, §9): every landing stays on the line, the count stops at what the line holds, the card keeps its height", () => {
  for (const args of [
    { unknown: "end", size: 3, count: 4, direction: "forward" },
    { unknown: "end", start: 20, size: 4, count: 3, direction: "back" },
    { unknown: "count", end: 14, size: 3 },
    { unknown: "size", start: 2, end: 14, count: 4 },
    { unknown: "end", size: 0.75, count: 3, direction: "forward", unit: "1/4", reveal: false },
  ] as JsonObject[]) {
    const card = call("math/number_line_skips@1", args);
    assert.ok(learnerReach(NUMBER_LINE_SKIPS_COMPONENT, card) > 0, JSON.stringify(args));
  }
});

// --- §6: points ---

test("points: order with = for equal numbers, gaps between neighbours, distances from 0, on mixed units", () => {
  const args = { values: [{ value: 2.5, unit: "0.1" }, { value: -3 }, { value: 0.5, unit: "1/2" }, { value: -3, label: "Ana" }] };
  const order = call("math/number_line_points@1", { ...args, show: "order" });
  assert.equal(order.derived.caption, "−3 = −3 < 1/2 < 2.5");
  assert.equal(facts(order).least, "−3");
  assert.equal(facts(order).greatest, "2.5");
  assert.deepEqual(labels(order, "points"), ["2.5", "−3", "1/2", "Ana"]);
  const gaps = call("math/number_line_points@1", { ...args, show: "gaps" });
  assert.deepEqual(labels(gaps, "jumps"), ["7/2", "2"], "−3 to 1/2, 1/2 to 2.5; no jump between the equal two");
  const zero = call("math/number_line_points@1", { ...args, show: "from_zero" });
  assert.deepEqual(labels(zero, "jumps"), ["2.5", "3", "1/2", "3"]);
  assert.equal(facts(zero).from_zero, "|2.5| = 2.5; |−3| = 3; |1/2| = 1/2; |−3| = 3");
  const hidden = call("math/number_line_points@1", { ...args, show: "gaps", reveal: false });
  assert.deepEqual(labels(hidden, "jumps"), ["?", "?"]);
  assert.equal(call("math/number_line_points@1", { ...args, show: "order", reveal: false }).derived.caption, "?");
});

test("points zoom: the main line counts in the coarser grid, the second line magnifies the first number's stretch into ten parts", () => {
  const card = call("math/number_line_points@1", { values: [{ value: 0.37, unit: "0.01" }, { value: 0.8, unit: "0.1" }], zoom: true });
  const line = lineOf(card);
  assert.deepEqual(line.range, { min: 0, max: 1 });
  const view = viewOf(card);
  assert.deepEqual(view.magnify, { from: 0.3, to: 0.4 });
  assert.equal((view.rows![0] as { ticks: { subdivisions: number } }).ticks.subdivisions, 10);
  const drawn = draw(card);
  assert.equal(drawn.querySelectorAll(".number-line-magnify-leader").length, 2);
  assert.equal(drawn.querySelectorAll(".number-line-row").length, 1);
  const thirds = call("math/number_line_points@1", { values: [{ value: 0.6667, unit: "1/3" }, { value: 2 }], zoom: true });
  assert.deepEqual(viewOf(thirds).magnify, { from: 0, to: 1 });
  // The learner drags the first number: the magnified stretch follows it, the card keeps its height.
  assert.ok(learnerReach(NUMBER_LINE_POINTS_COMPONENT, card) > 0);
});

test("points refusals and the learner: a number off its unit is refused; every point stays on the line; the card keeps its height", () => {
  refused(NUMBER_LINE_POINTS_COMPONENT, { values: [{ value: 0.3, unit: "1/4" }, { value: 1 }] }, /number 1 is 0.3/);
  refused(NUMBER_LINE_POINTS_COMPONENT, { values: [{ value: 1 }] }, /2 to 8 rows/);
  for (const show of ["none", "order", "gaps", "from_zero"]) {
    const card = call("math/number_line_points@1", { values: [{ value: -2 }, { value: 0.5, unit: "1/2" }, { value: 2.5, unit: "0.1" }], show });
    assert.ok(learnerReach(NUMBER_LINE_POINTS_COMPONENT, card) > 0, show);
  }
});

// --- §7: names ---

test("names: 1/2 on halves, quarters and eighths is 1/2, 2/4, 4/8; a number off a line's ticks has no fraction there; the dashed line runs through", () => {
  const card = call("math/number_line_names@1", { values: [{ value: 0.5, unit: "1/2" }], lines: [{ parts: 2 }, { parts: 4 }, { parts: 8 }] });
  const f = facts(card);
  assert.equal(f.value_1_line_1, "1/2");
  assert.equal(f.value_1_line_2, "2/4");
  assert.equal(f.value_1_line_3, "4/8");
  const view = viewOf(card);
  assert.equal(view.rows!.length, 2);
  assert.deepEqual(view.guides, [0.5]);
  assert.deepEqual((view.rows![1] as { points: Array<{ label?: string }> }).points.map((point) => point.label), ["4/8"]);
  assert.equal(draw(card).querySelectorAll(".number-line-guide").length, 1);
  const third = call("math/number_line_names@1", { values: [{ value: 0.3333, unit: "1/3" }], lines: [{ parts: 3 }, { parts: 8 }] });
  assert.equal(facts(third).value_1_line_2, "");
  assert.match(componentCardFacts(third).find((fact) => fact.name === "value_1_line_2")!.meaning, /not on a tick of line 2/);
  assert.deepEqual((viewOf(third).rows![0] as { points: Array<{ label?: string }> }).points.map((point) => point.label), [undefined]);
});

test("names: lowest terms, the decimal (≈ where it does not end), the percent and the mixed number, written as asked; ? but the written one with reveal off", () => {
  const card = call("math/number_line_names@1", { values: [{ value: 0.75, unit: "1/8" }], as_lowest: true, as_decimal: true, as_percent: true });
  assert.deepEqual(labels(card, "points"), ["6/8", "3/4", "0.75", "75%"]);
  const f = facts(card);
  assert.deepEqual([f.value_1, f.value_1_lowest, f.value_1_decimal, f.value_1_percent], ["6/8", "3/4", "0.75", "75%"]);
  const third = call("math/number_line_names@1", { values: [{ value: 0.3333, unit: "1/3" }], as_decimal: true, as_percent: true });
  assert.deepEqual(labels(third, "points"), ["1/3", "≈ 0.333", "≈ 33.3%"]);
  assert.equal(facts(third).value_1_decimal, "0.333…");
  const mixed = call("math/number_line_names@1", { values: [{ value: 1.75, unit: "1/4" }], mixed: true });
  assert.deepEqual(labels(mixed, "points"), ["7/4", "1 3/4"]);
  const hidden = call("math/number_line_names@1", { values: [{ value: 0.75, unit: "1/8" }], as_lowest: true, as_decimal: true, lines: [{ parts: 8 }, { parts: 4 }], reveal: false });
  assert.deepEqual(labels(hidden, "points"), ["6/8", "?", "?"]);
  assert.deepEqual((viewOf(hidden).rows![0] as { points: Array<{ label?: string }> }).points.map((point) => point.label), ["?"]);
  assert.deepEqual(viewOf(hidden).row_hidden, [0.75]);
});

test("names under the learner (§8, §9): numbers 0 to the line's end, parts 1 to 24; the card keeps its height", () => {
  for (const args of [
    { values: [{ value: 0.5, unit: "1/2" }], lines: [{ parts: 2 }, { parts: 4 }, { parts: 8 }] },
    { values: [{ value: 0.75, unit: "1/8" }, { value: 1.5, unit: "1/2", label: "b" }], as_lowest: true, as_decimal: true, as_percent: true, mixed: true },
    { values: [{ value: 0.3, unit: "0.1" }], as_percent: true, reveal: false },
  ] as JsonObject[]) {
    const card = call("math/number_line_names@1", args);
    assert.ok(learnerReach(NUMBER_LINE_NAMES_COMPONENT, card) > 0, JSON.stringify(args));
  }
  const card = call("math/number_line_names@1", { values: [{ value: 0.5, unit: "1/2" }], lines: [{ parts: 2 }, { parts: 4 }] });
  assert.deepEqual(parameterLimits(NUMBER_LINE_NAMES_COMPONENT, card, "lines.r2.parts"), { type: "integer", min: 1, max: 24 });
  assert.deepEqual(parameterLimits(NUMBER_LINE_NAMES_COMPONENT, card, "values.r1.value"), { type: "number", min: 0, max: 1, step: 0.5, written: { min: "0", max: "1", step: "1/2" } });
});

// --- A lesson's set widens the frame once (§8) ---

// §8 (amended 2026-12-09, a proposal for the owner): the steps and skips lines are planned with room around the lesson's
// values, so no control is a single value and the lesson's numbers can grow as well as shrink.
const ROOM_ROWS: Array<[ComponentDefinition, string, JsonObject]> = [
  [NUMBER_LINE_STEPS_COMPONENT, "make ten", { unknown: "end", start: 8, moves: [{ by: 2 }, { by: 3 }] }],
  [NUMBER_LINE_STEPS_COMPONENT, "next ten", { unknown: "end", start: 38, moves: [{ by: 5 }], via: "next_ten" }],
  [NUMBER_LINE_STEPS_COMPONENT, "three moves", { unknown: "end", start: 27, moves: [{ by: 10 }, { by: 10 }, { by: 5 }] }],
  [NUMBER_LINE_STEPS_COMPONENT, "take away", { unknown: "end", start: 13, moves: [{ by: -5 }], via: "next_ten" }],
  [NUMBER_LINE_STEPS_COMPONENT, "below zero", { unknown: "end", start: 3, moves: [{ by: -5 }] }],
  [NUMBER_LINE_STEPS_COMPONENT, "unknown start", { unknown: "start", end: 8, moves: [{ by: 3 }] }],
  [NUMBER_LINE_STEPS_COMPONENT, "unknown move", { unknown: "move", start: 5, end: 12 }],
  [NUMBER_LINE_STEPS_COMPONENT, "decimals", { unknown: "end", start: 0.8, moves: [{ by: 0.5 }], unit: "0.1", via: "next_whole" }],
  [NUMBER_LINE_STEPS_COMPONENT, "quarters", { unknown: "end", start: 0.75, moves: [{ by: 0.5 }], unit: "1/4" }],
  [NUMBER_LINE_STEPS_COMPONENT, "thirds", { unknown: "end", start: 0.3333, moves: [{ by: 0.6667 }], unit: "1/3" }],
  [NUMBER_LINE_SKIPS_COMPONENT, "four threes", { unknown: "end", size: 3, count: 4, direction: "forward" }],
  [NUMBER_LINE_SKIPS_COMPONENT, "back from 12", { unknown: "end", start: 12, size: 3, count: 4, direction: "back" }],
  [NUMBER_LINE_SKIPS_COMPONENT, "count of", { unknown: "count", start: 0, size: 3, end: 12 }],
  [NUMBER_LINE_SKIPS_COMPONENT, "remainder", { unknown: "count", start: 0, size: 3, end: 14 }],
  [NUMBER_LINE_SKIPS_COMPONENT, "size of", { unknown: "size", start: 0, count: 4, end: 12 }],
  [NUMBER_LINE_SKIPS_COMPONENT, "size not whole", { unknown: "size", start: 0, count: 3, end: 7 }],
  [NUMBER_LINE_SKIPS_COMPONENT, "quarters", { unknown: "end", size: 0.25, count: 6, unit: "1/4", direction: "forward" }],
  [NUMBER_LINE_SKIPS_COMPONENT, "twenty ones", { unknown: "end", size: 1, count: 20, direction: "forward" }],
  [NUMBER_LINE_POINTS_COMPONENT, "integers", { values: [{ value: -3 }, { value: 2 }, { value: 5 }], show: "order" }],
  [NUMBER_LINE_POINTS_COMPONENT, "far apart", { values: [{ value: 250 }, { value: 1750 }], show: "gaps" }],
  [NUMBER_LINE_POINTS_COMPONENT, "zoom", { values: [{ value: 0.37, unit: "0.01" }, { value: 0.4, unit: "0.1" }], zoom: true }],
  [NUMBER_LINE_NAMES_COMPONENT, "three quarters", { values: [{ value: 0.75, unit: "1/4" }], lines: [{ parts: 4 }, { parts: 8 }] }],
  [NUMBER_LINE_NAMES_COMPONENT, "mixed", { values: [{ value: 1.75, unit: "1/4" }], mixed: true }],
];
/** A number the lesson wrote at an address (a row's field by its place). */
const writtenAt = (card: ComponentCardState, path: string): number | undefined => {
  const [name, row, field] = path.split(".");
  const value = row ? ((card.args[name!] as JsonObject[])[Number(row.slice(1)) - 1] as JsonObject)[field!] : card.args[name!];
  return typeof value === "number" ? value : undefined;
};

/** How often each §8 exception was what let a control pass (recorded for the report). */
const EXCEPTIONS: Record<string, number> = { cap: 0, wholeWay: 0, floored: 0, backToZero: 0, pinned: 0 };
const excused = (name: string, holds: boolean) => { if (holds) EXCEPTIONS[name]! += 1; return holds; };

/** §8 room on one card: no control is a single value, and each number the lesson wrote can grow by a step. */
function roomOf(definition: ComponentDefinition, card: ComponentCardState, name: string): string[] {
  const ranges: string[] = [];
  // The count asked for, with one jump the whole way from the start to the end: no longer jump fits, and the start
  // cannot move without making the way shorter than the jump (the end still moves).
  const wholeWay = card.args.unknown === "count" && Math.abs(Math.abs((card.args.end as number) - ((card.args.start as number) ?? 0)) - (card.args.size as number)) < 1e-9;
  for (const address of adjustableAddresses(definition, card.args)) {
    const limits = parameterLimits(definition, card, address.path);
    if (!limits || (limits.type !== "number" && limits.type !== "integer")) continue;
    const at = `${definition.id} ${name} ${address.path}`;
    // A start held at 0 by the line's floor (the room never brings in negative numbers) and by its own end one unit
    // away (the size or the count asked for): it moves once the end does.
    const unitStep = limits.type === "number" ? limits.step : 1;
    const floored = address.path === "start" && limits.min === 0 && limits.max === 0 && (card.args.unknown === "size" || card.args.unknown === "count")
      && Math.abs((card.args.end as number) - 0) <= unitStep + 1e-9;
    assert.ok(limits.max > limits.min || excused("wholeWay", wholeWay && address.path === "start") || excused("floored", floored), `${at}: ${limits.min}..${limits.max} is a single value`);
    const value = writtenAt(card, address.path);
    const step = limits.type === "number" ? limits.step : 1;
    if (value !== undefined) {
      // A move grows away from 0 (a move back more negative), a size or a count up; a start, an end or a point either way.
      // Back jumps to 0 are the one exception: the line does not go below 0, so the size and the count grow once the
      // start moves up (checked below).
      const magnitude = address.path.startsWith("moves.") || address.path === "size" || address.path === "count";
      const backToZero = card.args.direction === "back" && (address.path === "size" || address.path === "count");
      const grows = !magnitude ? value + step <= limits.max + 1e-9 || value - step >= limits.min - 1e-9
        : value < 0 ? value - step >= limits.min - 1e-9 : value + step <= limits.max + 1e-9;
      // A points or names value at the line's end grows the other way (their lines have no room: §8).
      const pinned = definition === NUMBER_LINE_POINTS_COMPONENT || definition === NUMBER_LINE_NAMES_COMPONENT;
      // A number at its own cap (24 jumps) has nowhere to grow by design.
      const cap = (address.row ? address.row.field : address.parameter).allowed?.max;
      const atCap = typeof cap === "number" && Math.abs(value) >= cap - 1e-9;
      assert.ok(grows || excused("backToZero", backToZero) || excused("pinned", pinned) || excused("cap", atCap) || excused("floored", floored)
        || excused("wholeWay", wholeWay && (address.path === "size" || address.path === "start")), `${at}: ${value} in ${limits.min}..${limits.max} cannot grow`);
    }
    ranges.push(`${address.path} ${limits.min}..${limits.max}`);
  }
  return ranges;
}

test("§8 room: no control is a single value; each number the lesson wrote can grow by a step, after the lesson's own sets too", () => {
  const table: string[] = [];
  let sets = 0, widened = 0;
  for (const [definition, name, args] of ROOM_ROWS) {
    const card = callComponent({ component: `${definition.id}@${definition.major}`, args }, "content", failing);
    const ranges = roomOf(definition, card, name);
    const range = (card.frame as unknown as { range: { min: number; max: number } }).range;
    table.push(`${definition.id.split("/")[1]} ${name}: line ${range.min}..${range.max}; ${ranges.join(", ")}`);
    // The lesson sets each number to either end of the learner's range: the card it leaves still has room.
    for (const address of adjustableAddresses(definition, card.args)) {
      const limits = parameterLimits(definition, card, address.path);
      if (!limits || (limits.type !== "number" && limits.type !== "integer")) continue;
      for (const value of [limits.min, limits.max]) {
        const set = planLessonSet(definition, card, address.path, value, failing).card;
        sets += 1;
        if (JSON.stringify(set.frame) !== JSON.stringify(card.frame)) widened += 1;
        roomOf(definition, set, `${name} after ${address.path} = ${value}`);
      }
    }
  }
  if (process.env.ROOM_TABLE) console.log(`lesson sets ${sets}, widened ${widened}; exceptions ${JSON.stringify(EXCEPTIONS)}`);
  // The steps and skips lines' own rows: the start moves, and a move, a count and a size grow (recorded for the report).
  const line = (text: string) => table.find((row) => row.startsWith(text))!;
  assert.match(line("number_line_steps make ten"), /start \d+\.\.\d+/u);
  assert.match(line("number_line_skips four threes"), /count 1\.\.([5-9]|1\d|2[0-4])\b/u);
  // Back from 12 to 0: the start moves up as far as it goes, and then the count passes 4.
  const back = call("math/number_line_skips@1", { unknown: "end", start: 12, size: 3, count: 4, direction: "back" });
  const numberMax = (card: ComponentCardState, path: string) => (parameterLimits(NUMBER_LINE_SKIPS_COMPONENT, card, path) as { max: number }).max;
  const raised = applyLearnerSet(NUMBER_LINE_SKIPS_COMPONENT, back, "start", numberMax(back, "start"), failing);
  assert.ok(numberMax(raised, "count") > 4);
  // A lesson set that leaves room keeps the line, with no record; one that runs to its end widens it once, recorded.
  const card = call("math/number_line_steps@1", { unknown: "end", start: 8, moves: [{ by: 2 }, { by: 3 }] });
  const kept = planLessonSet(NUMBER_LINE_STEPS_COMPONENT, card, "moves.r2.by", 2, failing).card;
  assert.deepEqual(kept.frame, card.frame);
  assert.equal(kept.settled?.length ?? 0, 0);
  const skips = call("math/number_line_skips@1", { unknown: "end", size: 3, count: 4, direction: "forward" });
  const full = planLessonSet(NUMBER_LINE_SKIPS_COMPONENT, skips, "size", 4, failing).card;
  assert.notDeepEqual(full.frame, skips.frame);
  assert.deepEqual(full.settled?.map((record) => record.reason), ["a number the lesson set leaves the learner no room on the line"]);
  const start = parameterLimits(NUMBER_LINE_SKIPS_COMPONENT, full, "start") as { min: number; max: number };
  assert.ok(start.max > start.min, JSON.stringify(start));
  if (process.env.ROOM_TABLE) console.log(table.join("\n"));
});

test("a lesson's set past the line widens the frame once with a record and never narrows it", () => {
  const card = call("math/number_line_steps@1", { unknown: "end", start: 3, moves: [{ by: 4 }] });
  const wider = planLessonSet(NUMBER_LINE_STEPS_COMPONENT, card, "start", 60, failing).card;
  assert.ok((wider.frame as unknown as { range: { max: number } }).range.max >= 64);
  assert.equal(wider.settled?.length, 1);
  const back = planLessonSet(NUMBER_LINE_STEPS_COMPONENT, wider, "start", 3, failing).card;
  assert.deepEqual(back.frame, wider.frame, "never narrows");
  assert.equal(back.settled?.length, 1, "no new record");
});

// --- Versions ---

test("the number line family are features of math 0.22.0: a lesson that writes one requires it", () => {
  for (const [component, args, feature] of [
    ["math/number_line_steps@1", { unknown: "end", start: 3, moves: [{ by: 4 }] }, "plugin:math/number-line-steps@1"],
    ["math/number_line_skips@1", { unknown: "end", size: 3, count: 4, direction: "forward" }, "plugin:math/number-line-skips@1"],
    ["math/number_line_points@1", { values: [{ value: 1 }, { value: 2 }] }, "plugin:math/number-line-points@1"],
    ["math/number_line_names@1", { values: [{ value: 0.5, unit: "1/2" }] }, "plugin:math/number-line-names@1"],
  ] as const) {
    const requirements = deriveExecutionRequirements(normalizeAuthoringLesson({
      dsl: "octos.lesson", version: "0.1", profile: "authoring",
      lesson: { mode: "explain", language: "en-US", title: "Lines", goals: ["Look"] },
      steps: [{ key: "s", purpose: "Look", beats: [{ key: "b", say: "Here.", actions: [{ do: "write", as: "f", kind: "component", role: "main_visual", content: { component, args }, place: { relation: "new_region" } }] }] }],
      close: { summary: "Done.", focus: ["f"] },
    } as unknown as AuthoringLesson, { lessonId: "l", boardId: "b", baseRevision: 0, regionIntent: "new_topic" }));
    assert.ok(requirements.requiredCapabilities.includes(feature), component);
    assert.deepEqual(requirements.requiredPlugins, { math: "0.22.0" }, component);
  }
});

function rows(count: number, row: (index: number) => JsonObject): JsonObject[] { return Array.from({ length: count }, (_, index) => row(index)); }

test("a move's label shows only while the move is the value it was labelled with; then the jump writes its amount (owner 2026-12-09, decision 0039 §4)", () => {
  const labels = (card: ComponentCardState) => ((card.derived as { line: NumberLineContent }).line.jumps ?? []).map((jump) => jump.label);
  const card = call("math/number_line_steps@1", { unknown: "end", start: "38", moves: [{ by: "5" }, { by: "-3", label: "take 3" }] });
  assert.deepEqual(labels(card), ["+5", "take 3"]);
  const moved = applyLearnerSet(NUMBER_LINE_STEPS_COMPONENT, card, "moves.r2.by", -4, failing);
  assert.deepEqual(labels(moved), ["+5", "−4"]);
  // Back to the lesson's value: the label is back.
  assert.deepEqual(labels(applyLearnerSet(NUMBER_LINE_STEPS_COMPONENT, moved, "moves.r2.by", -3, failing)), ["+5", "take 3"]);
  // Another move's change leaves it.
  assert.deepEqual(labels(applyLearnerSet(NUMBER_LINE_STEPS_COMPONENT, card, "moves.r1.by", 4, failing)), ["+4", "take 3"]);
  // Exact, in the move's unit: a third.
  const thirds = call("math/number_line_steps@1", { unknown: "end", start: "0", moves: [{ by: "1/3", label: "a third" }] });
  assert.deepEqual(labels(thirds), ["a third"]);
  const two = applyLearnerSet(NUMBER_LINE_STEPS_COMPONENT, thirds, "moves.r1.by", 2 / 3, failing);
  assert.notDeepEqual(labels(two), ["a third"]);
  assert.deepEqual(labels(applyLearnerSet(NUMBER_LINE_STEPS_COMPONENT, two, "moves.r1.by", 1 / 3, failing)), ["a third"]);
  // A lesson's own set that changes the amount writes the amount too (owner 2026-12-09: "take 3" never sits over −4),
  // and the card keeps the labelled value through it: set back, the label is back.
  const set = planLessonSet(NUMBER_LINE_STEPS_COMPONENT, card, "moves.r2.by", "-4", failing).card;
  assert.deepEqual(labels(set), ["+5", "−4"]);
  assert.deepEqual(labels(planLessonSet(NUMBER_LINE_STEPS_COMPONENT, set, "moves.r2.by", "-3", failing).card), ["+5", "take 3"]);
  // A set that widens the line (§8) keeps it: the labelled value rides with the frame.
  const far = planLessonSet(NUMBER_LINE_STEPS_COMPONENT, card, "start", "380", failing).card;
  assert.notDeepEqual(far.frame.range, card.frame.range);
  assert.deepEqual(labels(far), ["+5", "take 3"]);
  // While a lesson's set of the move plays, the label goes once the amount drawn leaves its value (the card draws a
  // value between two on its unit at the nearer one).
  const playing = (by: number) => labels(componentCardAt(card, { ...card.args, moves: [{ name: "r1", by: 5 }, { name: "r2", by, label: "take 3" }] }));
  assert.deepEqual(playing(-3.2), ["+5", "take 3"]);
  assert.deepEqual(playing(-3.7), ["+5", "−4"]);
  // The task start (earlier targets) and the learner's moves leave it as the move says.
  assert.deepEqual(labels(componentTaskStart(card, [{ parameter: "moves.r2.by", value: "-4" }])), ["+5", "−4"]);
  assert.deepEqual(labels(componentTaskStart(card, [{ parameter: "moves.r1.by", value: "6" }])), ["+6", "take 3"]);
});

test("numbers are written as text, as the question writes them, and the card keeps the unit each was written on (owner 2026-12-09, decision 0039 §2)", () => {
  // Every form the reader takes, and what it reads: value and unit.
  const reads: Array<[string, string, string]> = [
    ["12", "12", "1"], ["-3", "-3", "1"], ["−3", "-3", "1"], ["–3", "-3", "1"], ["+5", "5", "1"], [" 7 ", "7", "1"],
    ["0.75", "3/4", "0.01"], [".5", "1/2", "0.1"], ["2.50", "5/2", "0.01"], ["-0.375", "-3/8", "0.001"],
    ["3/4", "3/4", "1/4"], ["6/8", "3/4", "1/8"], ["3 / 4", "3/4", "1/4"], ["3／4", "3/4", "1/4"], ["7/3", "7/3", "1/3"],
    ["-1/2", "-1/2", "1/2"], ["−1/2", "-1/2", "1/2"], ["1 3/4", "7/4", "1/4"], ["-1 3/4", "-7/4", "1/4"], ["4/1", "4", "1"], ["5/24", "5/24", "1/24"],
  ];
  for (const [text, value, unit] of reads) {
    const read = readWrittenNumber(text);
    assert.ok(!("problem" in read), `${text} reads`);
    const { value: got, unit: on } = read as { value: { n: number; d: number }; unit: { text: string } };
    assert.equal(got.d === 1 ? String(got.n) : `${got.n}/${got.d}`, value, text);
    assert.equal(on.text, unit, text);
  }
  // Forms not read, each with words that say how to write it.
  for (const text of ["", "one half", "50%", "½", "0.3333", "3/25", "1 5/4", "3/0", "1,000", "x", "1/2/3", "--3"]) {
    const read = readWrittenNumber(text);
    assert.ok("problem" in read && read.problem.length > 10, `${JSON.stringify(text)} is not read`);
  }
  // A line's unit holds every number: the finest decimal, the least common denominator, a decimal joining fractions.
  const unitFor = (...texts: string[]) => lineUnitOf(texts.map((text) => readWrittenNumber(text) as never))?.text;
  assert.equal(unitFor("38", "5"), "1");
  assert.equal(unitFor("2.5", "0.25"), "0.01");
  assert.equal(unitFor("1/2", "1/4"), "1/4");
  assert.equal(unitFor("1/2", "1/3"), "1/6");
  assert.equal(unitFor("0.5", "1/3"), "1/6");
  assert.equal(unitFor("6/8", "1"), "1/8");
  assert.equal(unitFor("1/5", "1/7"), undefined);

  // The four cards, from text: each number drawn and written as written (6/8 stays eighths).
  const steps = call("math/number_line_steps@1", { unknown: "end", start: "1/2", moves: [{ by: "3/4" }] });
  assert.equal(steps.args.unit, "1/4");
  assert.equal(steps.args.start, 0.5);
  assert.equal((steps.derived as { caption: string }).caption, "2/4 + 3/4 = 5/4");
  const mixed = call("math/number_line_steps@1", { unknown: "end", start: "1 3/4", moves: [{ by: "-1/2" }], mixed: true });
  assert.equal((mixed.derived as { caption: string }).caption, "1 3/4 − 2/4 = 1 1/4");
  const skips = call("math/number_line_skips@1", { unknown: "end", start: "0", size: "2/3", count: 4, direction: "forward" });
  assert.equal(skips.args.unit, "1/3");
  assert.equal(componentCardFacts(skips).find((fact) => fact.name === "end")?.text, "8/3");
  const points = call("math/number_line_points@1", { values: [{ value: "6/8" }, { value: "0.37" }, { value: "-3" }] });
  assert.deepEqual((points.args.values as JsonObject[]).map((row) => row.unit), ["1/8", "0.01", "1"]);
  assert.deepEqual(componentCardFacts(points).filter((fact) => fact.name.startsWith("value_")).map((fact) => fact.text), ["6/8", "0.37", "−3"]);
  const names = call("math/number_line_names@1", { values: [{ value: "6/8" }] });
  assert.equal((names.args.values as JsonObject[])[0]!.unit, "1/8");
  // A text the reader does not take, or numbers no line holds, are refused with the reader's words.
  assert.throws(() => call("math/number_line_steps@1", { unknown: "end", start: "one half", moves: [{ by: "1" }] }), /as the question writes it/);
  assert.throws(() => call("math/number_line_steps@1", { unknown: "end", start: "1/5", moves: [{ by: "1/7" }] }), /more than 24 parts/);
  // The span is checked on the number read.
  assert.throws(() => call("math/number_line_names@1", { values: [{ value: "-1/2" }] }), /at least 0/);

  // A lesson's set written as text: read on its own unit, the line's unit the one that holds them all.
  const halves = planLessonSet(NUMBER_LINE_STEPS_COMPONENT, steps, "moves.r1.by", "1/3", failing).card;
  assert.equal(halves.args.unit, "1/12");
  assert.equal((halves.derived as { caption: string }).caption, "6/12 + 4/12 = 10/12");
  const point = planLessonSet(NUMBER_LINE_POINTS_COMPONENT, points, "values.r2.value", "2/5", failing).card;
  assert.equal((point.args.values as JsonObject[])[1]!.unit, "1/5");
  assert.throws(() => planLessonSet(NUMBER_LINE_STEPS_COMPONENT, steps, "moves.r1.by", "a lot", failing), /as the question writes it/);

  // A practice target written as text: judged as the number it reads as, on the card where the task opens.
  const whole = call("math/number_line_steps@1", { unknown: "end", start: "38", moves: [{ by: "5" }] });
  assert.equal(checkComponentTarget(whole, "moves.r1.by", "6"), true);
  assert.equal(checkComponentTarget(steps, "moves.r1.by", "1/4"), true);
  assert.equal(checkComponentTarget(steps, "moves.r1.by", "2/8"), true);
  assert.equal((checkComponentTarget(steps, "moves.r1.by", "3/4") as { code: string }).code, "already");
  assert.equal((checkComponentTarget(steps, "moves.r1.by", "1/3") as { code: string }).code, "step");
  assert.equal((checkComponentTarget(steps, "moves.r1.by", "lots") as { code: string }).code, "type");
  const quarter = applyLearnerSet(NUMBER_LINE_STEPS_COMPONENT, steps, "moves.r1.by", 0.25, failing);
  assert.equal(componentTargetMet(quarter, "moves.r1.by", "1/4"), true);
  assert.equal(componentTargetMet(quarter, "moves.r1.by", "2/8"), true);
  assert.equal(componentTargetMet(quarter, "moves.r1.by", "3/4"), false);
  // What a later section is told: the card's numbers and the learner's range as text on the unit.
  assert.equal(NUMBER_LINE_STEPS_COMPONENT.written!.text(steps.args, "start"), "2/4");
  assert.equal(NUMBER_LINE_POINTS_COMPONENT.written!.text(points.args, "values.r2.value"), "0.37");
  assert.equal(NUMBER_LINE_SKIPS_COMPONENT.written!.text(skips.args, "size"), "2/3");
  const range = parameterLimits(NUMBER_LINE_SKIPS_COMPONENT, skips, "size") as { written: { step: string } };
  assert.equal(range.written.step, "1/3");
});

test("a point's label that is only a number is not drawn; words are kept (owner 2026-12-09, as fraction strips' amendment 1)", () => {
  for (const text of ["0.37", "1/2", " 3 / 4 ", "−3", "-3", "+5", "1 3/4", "12", "3/40", "0.3333", ".5"]) assert.equal(pointNameOf(text), undefined, text);
  for (const text of ["Ana", "Home", "3/4 cup", "−3 °C", "四分之三", "A"]) assert.equal(pointNameOf(text), text, text);
  const points = call("math/number_line_points@1", { values: [{ value: "0.37", label: "0.37" }, { value: "1/2", label: "Ana" }] });
  const drawn = (card: ComponentCardState) => ((card.derived as { line: NumberLineContent }).line.points ?? []).map((point) => point.label);
  assert.deepEqual(drawn(points), ["0.37", "Ana"]);
  // Dragged, the point writes its new number; the stale "0.37" never shows.
  assert.deepEqual(drawn(applyLearnerSet(NUMBER_LINE_POINTS_COMPONENT, points, "values.r1.value", 0.4, failing)), ["0.4", "Ana"]);
  const names = call("math/number_line_names@1", { values: [{ value: "3/4", label: "3/4" }, { value: "1/2", label: "Home" }] });
  assert.ok(!drawn(names).includes("3/4") || drawn(names).filter((label) => label === "3/4").length === 1);
  assert.ok(drawn(names).includes("Home"));
});

test("a lesson writes the numbers as text in its call, its sets and its practice targets; it validates and plays (owner 2026-12-09)", () => {
  const document = {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: {
      mode: "explain", language: "en-US", title: "Halves and quarters", goals: ["Add fractions on a line"],
      tasks: [{
        as: "t", prompt: "Make the move a quarter.", availability: { kind: "after_lesson" }, hints: ["Drag the move."],
        allowed_operations: [{ kind: "parameter_change", node: "line", parameter: "moves.r1.by" }],
        completion: { kind: "component_target", node: "line", parameter: "moves.r1.by", value: "2/8" },
      }],
    },
    steps: [{ key: "s", purpose: "Look", beats: [
      { key: "b", say: "Here.", actions: [{ do: "write", as: "line", kind: "component", role: "main_visual", content: { component: "math/number_line_steps@1", args: { unknown: "end", start: "1/2", moves: [{ by: "3/4", label: "three quarters" }] } }, place: { relation: "new_region" } }] },
      { key: "c", say: "Now a half.", actions: [{ do: "set", target: "line.moves.r1.by", value: "1/2" }] },
    ] }],
    close: { summary: "Done.", focus: ["line"] },
  } as unknown as AuthoringLesson;
  assertAuthoringSchema(document);
  validateAuthoringLesson(structuredClone(document));
  const host = { lessonId: "l", boardId: "b", baseRevision: 0, regionIntent: "new_topic" as const };
  const card = reduceCanonicalEvents(normalizeAuthoringLesson(document, host)).nodes["l:node:line"]!.content as unknown as ComponentCardState;
  assert.equal(card.args.unit, "1/4");
  assert.equal((card.derived as { caption: string }).caption, "2/4 + 2/4 = 1");
  // The lesson's set changed the labelled move: the jump writes its amount.
  assert.deepEqual(((card.derived as { line: NumberLineContent }).line.jumps ?? []).map((jump) => jump.label), ["+2/4"]);
  // A target the reader does not take, or one the card already shows, is refused when the lesson is checked.
  for (const [value, pattern] of [["a quarter", /as the question writes it/], ["4/8", /already shows/]] as const) {
    const bad = structuredClone(document) as unknown as { lesson: { tasks: Array<{ completion: { value: unknown } }> } };
    bad.lesson.tasks[0]!.completion.value = value;
    assert.throws(() => validateAuthoringLesson(bad as unknown as AuthoringLesson), pattern, value);
  }
});

// --- Staged pictures (owner 2026-12-10): the steps line's `shown`, the points line's `show` switched by the lesson -----
const ST_DEF = NUMBER_LINE_STEPS_COMPONENT, PT_DEF = NUMBER_LINE_POINTS_COMPONENT;
const lessonSet = (definition: ComponentDefinition, card: ComponentCardState, path: string, value: unknown) => planLessonSet(definition, card, path, value, failing);
const values = (card: ComponentCardState) => ((lineOf(card).points ?? []) as Array<{ value: number }>).map((point) => point.value);

test("steps shown: the moves drawn so far, never the end before the last; the line and the card keep their size", () => {
  const args = { unknown: "end", start: "2 3/4", moves: [{ by: "-1" }, { by: "-1/2" }] };
  const whole = call("math/number_line_steps@1", args);
  const at = (shown: number, extra: JsonObject = {}) => call("math/number_line_steps@1", { ...args, shown, ...extra });
  // Left out, and every move: as before.
  assert.deepEqual(at(2).derived, whole.derived);
  assert.equal(whole.derived.caption, "11/4 − 1 − 2/4 = 5/4");
  // One move: the start, the first jump and where it lands; the sum so far; the end (5/4) nowhere.
  const one = at(1);
  assert.equal(lineOf(one).jumps!.length, 1);
  assert.deepEqual(values(one), [11 / 4, 7 / 4]);
  assert.equal(one.derived.caption, "11/4 − 1 = 7/4");
  assert.doesNotMatch(String(one.derived.caption), /5\/4/u);
  // None: the start alone.
  const none = at(0);
  assert.equal((lineOf(none).jumps ?? []).length, 0);
  assert.deepEqual(values(none), [11 / 4]);
  assert.equal(none.derived.caption, "11/4");
  // The frame, the reserved lanes and the card's height are the whole path's at every count.
  for (const card of [none, one]) {
    assert.deepEqual(card.frame, whole.frame);
    assert.deepEqual(viewOf(card).reserve, viewOf(whole).reserve);
    assert.equal(heightOf(card), heightOf(whole));
  }
  // Facts are the whole path's (the program's work), whatever is drawn.
  assert.deepEqual(facts(one), facts(whole));
  // Reveal off: the end is "?" only once it is drawn; a landing from given numbers is written.
  assert.equal(at(1, { reveal: false }).derived.caption, "11/4 − 1 = 7/4");
  assert.equal(at(2, { reveal: false }).derived.caption, "11/4 − 1 − 2/4 = ?");
  // The start unknown: every landing is worked out from it, so each is "?" with reveal off.
  const fromEnd = call("math/number_line_steps@1", { unknown: "start", end: "5", moves: [{ by: "2" }, { by: "3" }], shown: 1, reveal: false });
  assert.equal(fromEnd.derived.caption, "? + 2 = ?");
  assert.deepEqual(labels(fromEnd, "points"), ["?", "?"]);
  // A move split at the next whole (`via`) is one move: shown 1 draws both its pieces.
  const split = call("math/number_line_steps@1", { unknown: "end", start: "1/2", moves: [{ by: "1" }, { by: "1/4" }], via: "next_whole", shown: 1 });
  assert.equal(lineOf(split).jumps!.length, 2);
  assert.equal(split.derived.caption, "2/4 + 2/4 + 2/4 = 6/4");
});

test("steps shown: a lesson reveals move by move; the learner's control runs 0 to the moves; more than there are draws all, recorded", () => {
  const card = call("math/number_line_steps@1", { unknown: "end", start: "8", moves: [{ by: "5" }, { by: "-2" }, { by: "4" }], shown: 1 });
  const two = lessonSet(ST_DEF, card, "shown", 2).card;
  assert.equal(lineOf(two).jumps!.length, 2);
  assert.equal(two.derived.caption, "8 + 5 − 2 = 11");
  assert.deepEqual(parameterLimits(ST_DEF, card, "shown"), { type: "integer", min: 0, max: 3 });
  // Left out, the control starts at every move.
  assert.equal(ST_DEF.unset?.(call("math/number_line_steps@1", { unknown: "end", start: "8", moves: [{ by: "5" }, { by: "-2" }] }).args, { path: "shown", parameter: ST_DEF.signature.find((p) => p.name === "shown")! }, {}), 2);
  const past = lessonSet(ST_DEF, card, "shown", 4);
  assert.equal(lineOf(past.card).jumps!.length, 3);
  assert.deepEqual((past.card.settled ?? []).map((record) => [record.field, record.reason]), [["shown", "more moves shown than there are: every move is drawn"]]);
});

test("points show: the lesson switches it after the call; the learner has no control; a target on it is refused", () => {
  const card = call("math/number_line_points@1", { values: [{ value: "37" }, { value: "42" }, { value: "45" }] });
  assert.equal(card.derived.caption, " ");
  // Order later: the sentence is drawn, the line unchanged.
  const ordered = lessonSet(PT_DEF, card, "show", "order").card;
  assert.equal(ordered.derived.caption, "37 < 42 < 45");
  assert.deepEqual(ordered.frame, card.frame);
  // Distances later: 0 comes onto the line, as on a card called with them.
  const distances = lessonSet(PT_DEF, card, "show", "from_zero").card;
  const calledWith = call("math/number_line_points@1", { values: [{ value: "37" }, { value: "42" }, { value: "45" }], show: "from_zero" });
  assert.deepEqual(lineOf(distances).range, lineOf(calledWith).range);
  assert.ok(lineOf(distances).range.min <= 0);
  assert.equal(lineOf(distances).jumps!.length, 3);
  // The learner: no control, no task.
  assert.equal(parameterLimits(PT_DEF, card, "show"), undefined);
  assert.notEqual(checkComponentTarget(card, "show", "order"), true);
});
