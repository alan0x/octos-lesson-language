/**
 * `math/venn@1` (decision 0043 §3): a Venn diagram (one to three loops in a universal rectangle) or a Carroll diagram
 * (two sets: a 2 × 2 table) sorting up to 20 items. The model writes the sets (each a label and a rule), the items
 * (each a label, and its integer `number`, its catalogue `shape` or its stated sets) and names the question: `sort`
 * (every item placed), `place` (the asked items' regions) or `rule` (the sets' labels hidden: guess my rule).
 *
 * The program works out every item's region from the rules (never from which slots are filled, never by reading a
 * label), whether one set lies inside another for every number or every catalogue shape (never from the items given),
 * the regions drawn and their counts, and keeps the answer as "?" while `reveal` is off. The learner's `placed` slider
 * places the items one at a time (the rest wait in a row under the rectangle, or at its right); on `rule` the `labels`
 * switch shows the sets' labels. Every place an item can be drawn (its spot in its region, its slot in the waiting row,
 * its entry in the list under a crowded region's picture) comes from the lesson's values only, so no learner control
 * ever changes the card's size.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, ParameterLimits, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { PROBABILITY_SETS_PLUGIN_VERSION, SETTLED_ABOVE } from "./chance-component.js";
import { planVenn, VENN_MIN_TEXT_SIZE } from "./venn-plan.js";

export const VENN_COMPONENT_ID = "math/venn";
export const VENN_COMPONENT_FEATURE = "plugin:math/venn@1";
const QUESTIONS = ["sort", "place", "rule"] as const;
export type VennQuestion = typeof QUESTIONS[number];
export const VENN_RULES = Object.freeze(["stated", "factor_of", "multiple_of", "prime", "even", "odd", "square", "four_sides", "right_angle", "parallel_sides", "equal_sides", "symmetry", "regular"] as const);
export type VennRule = typeof VENN_RULES[number];
export const VENN_SHAPES = Object.freeze(["square", "rectangle", "rhombus", "parallelogram", "trapezoid", "kite", "equilateral", "isosceles", "right_triangle", "scalene", "pentagon", "hexagon", "circle"] as const);
export type VennShape = typeof VENN_SHAPES[number];
export const VENN_LIMITS = Object.freeze({ sets: 3, items: 20 });

/** The rules on an item's integer `number`. */
export const VENN_NUMBER_RULES = Object.freeze(["factor_of", "multiple_of", "prime", "even", "odd", "square"] as const);
/** The rules on an item's catalogue `shape`. */
export const VENN_SHAPE_RULES = Object.freeze(["four_sides", "right_angle", "parallel_sides", "equal_sides", "symmetry", "regular"] as const);
export type VennShapeRule = typeof VENN_SHAPE_RULES[number];
/** The rules that need the set's own `number` (n). */
const NEEDS_NUMBER: readonly VennRule[] = ["factor_of", "multiple_of"];

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "question", meaning: "what the question asks: sort (every item placed), place (the asked items' regions) or rule (the sets' labels hidden: guess my rule)", type: "choice", required: true, allowed: { choices: QUESTIONS }, access: "hidden" },
  { name: "sets", meaning: "the sets, one row each (one to three)", type: "rows", required: true, allowed: { min_rows: 1, max_rows: VENN_LIMITS.sets }, access: "hidden",
    rows: { fields: [
      { name: "label", meaning: "the set's name as the question writes it", type: "text", required: true, allowed: { max_length: 40 }, access: "hidden" },
      { name: "rule", meaning: "what puts an item in the set: stated (each item's in_first, in_second or in_third for this set's place); on the item's number: factor_of (a whole number from 1 that divides n exactly), multiple_of (n times a whole number, 0 and below 0 included), prime (a whole number above 1 whose only factors are 1 and itself), even, odd, square (a whole number times itself); on the item's shape: four_sides (exactly four sides), right_angle (at least one right angle), parallel_sides (at least one pair of parallel sides), equal_sides (all sides the same length), symmetry (at least one line of symmetry), regular (all sides and all angles equal)", type: "choice", required: true, allowed: { choices: VENN_RULES }, access: "hidden" },
      { name: "number", meaning: "factor_of and multiple_of: n", type: "integer", required: false, allowed: { min: 1, max: 1000 }, access: "hidden" },
    ] } },
  { name: "items", meaning: "the items, one row each", type: "rows", required: true, allowed: { min_rows: 1, max_rows: VENN_LIMITS.items }, access: "hidden",
    rows: { fields: [
      { name: "label", meaning: "the item as the question writes it", type: "text", required: true, allowed: { max_length: 24 }, access: "hidden" },
      { name: "number", meaning: "a number item: the number, which the number rules read", type: "integer", required: false, allowed: { min: -100000, max: 100000 }, access: "hidden" },
      { name: "shape", meaning: "a shape item: the shape, which the shape rules read", type: "choice", required: false, allowed: { choices: VENN_SHAPES }, access: "hidden" },
      { name: "in_first", meaning: "a stated first set holds it", type: "boolean", required: false, default: false, access: "hidden" },
      { name: "in_second", meaning: "a stated second set holds it", type: "boolean", required: false, default: false, access: "hidden" },
      { name: "in_third", meaning: "a stated third set holds it", type: "boolean", required: false, default: false, access: "hidden" },
      { name: "asked", meaning: "place: an item whose region is asked", type: "boolean", required: false, default: false, access: "hidden" },
    ] } },
  { name: "view", meaning: "loops, or carroll (two sets, a table)", type: "choice", required: false, default: "loops", allowed: { choices: ["loops", "carroll"] }, access: "hidden" },
  { name: "placed", meaning: "the program's: how many items are placed so far", type: "integer", required: false, allowed: { min: 0, max: SETTLED_ABOVE }, access: "adjustable", program: true, model: "sets" },
  { name: "labels", meaning: "the learner's: rule: the sets' labels shown", type: "boolean", required: false, default: false, access: "adjustable", program: true, model: "none" },
  { name: "reveal", meaning: "the answer written: each item's region, the asked items' regions, or the sets' labels", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the picture's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
];

// --- The shape catalogue ---

/** One catalogue shape's properties: the figure the card draws for it. */
export interface VennShapeEntry { sides: number; four_sides: boolean; right_angle: boolean; parallel_sides: boolean; equal_sides: boolean; symmetry: boolean; regular: boolean }

/**
 * The catalogue (§3): each shape is the figure the card draws for it, and its properties are that figure's.
 * - square; rectangle (longer than wide); rhombus (not a square); parallelogram (no right angle, two side lengths);
 * - trapezoid (exactly one pair of parallel sides, the other two unequal, no right angle);
 * - kite (two pairs of equal neighbouring sides, no right angle);
 * - equilateral triangle; isosceles triangle (two equal sides, no right angle); right triangle (3-4-5: no two sides
 *   equal); scalene triangle (no two sides equal, no right angle);
 * - regular pentagon; regular hexagon; circle (no sides).
 */
export const VENN_SHAPE_CATALOGUE: Readonly<Record<VennShape, VennShapeEntry>> = Object.freeze({
  square: { sides: 4, four_sides: true, right_angle: true, parallel_sides: true, equal_sides: true, symmetry: true, regular: true },
  rectangle: { sides: 4, four_sides: true, right_angle: true, parallel_sides: true, equal_sides: false, symmetry: true, regular: false },
  rhombus: { sides: 4, four_sides: true, right_angle: false, parallel_sides: true, equal_sides: true, symmetry: true, regular: false },
  parallelogram: { sides: 4, four_sides: true, right_angle: false, parallel_sides: true, equal_sides: false, symmetry: false, regular: false },
  trapezoid: { sides: 4, four_sides: true, right_angle: false, parallel_sides: true, equal_sides: false, symmetry: false, regular: false },
  kite: { sides: 4, four_sides: true, right_angle: false, parallel_sides: false, equal_sides: false, symmetry: true, regular: false },
  equilateral: { sides: 3, four_sides: false, right_angle: false, parallel_sides: false, equal_sides: true, symmetry: true, regular: true },
  isosceles: { sides: 3, four_sides: false, right_angle: false, parallel_sides: false, equal_sides: false, symmetry: true, regular: false },
  right_triangle: { sides: 3, four_sides: false, right_angle: true, parallel_sides: false, equal_sides: false, symmetry: false, regular: false },
  scalene: { sides: 3, four_sides: false, right_angle: false, parallel_sides: false, equal_sides: false, symmetry: false, regular: false },
  pentagon: { sides: 5, four_sides: false, right_angle: false, parallel_sides: false, equal_sides: true, symmetry: true, regular: true },
  hexagon: { sides: 6, four_sides: false, right_angle: false, parallel_sides: true, equal_sides: true, symmetry: true, regular: true },
  circle: { sides: 0, four_sides: false, right_angle: false, parallel_sides: false, equal_sides: false, symmetry: true, regular: false },
});

/** Each shape property as the facts write it. */
export const VENN_PROPERTY_TEXT: Readonly<Record<VennShapeRule, string>> = Object.freeze({
  four_sides: "exactly four sides",
  right_angle: "at least one right angle",
  parallel_sides: "at least one pair of parallel sides",
  equal_sides: "all sides the same length",
  symmetry: "at least one line of symmetry",
  regular: "all sides and all angles equal",
});

// --- Reading the arguments ---

export interface VennSet { label: string; rule: VennRule; number?: number }
export interface VennItem { label: string; number?: number; shape?: VennShape; marks: [boolean, boolean, boolean]; asked: boolean }

const int = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? Math.round(value) : undefined);
const rowsOf = (value: unknown): JsonObject[] => (Array.isArray(value) ? value.filter((row): row is JsonObject => typeof row === "object" && row !== null && !Array.isArray(row)) : []);
const textOf = (value: unknown, fallback: string) => (typeof value === "string" && value.trim() ? value.trim() : fallback);

const questionOf = (args: JsonObject): VennQuestion => ((QUESTIONS as readonly string[]).includes(String(args.question)) ? args.question as VennQuestion : "sort");

export function vennSets(args: JsonObject): VennSet[] {
  return rowsOf(args.sets).slice(0, VENN_LIMITS.sets).map((row, index) => {
    const rule = (VENN_RULES as readonly string[]).includes(String(row.rule)) ? row.rule as VennRule : "stated";
    const number = int(row.number);
    return { label: textOf(row.label, `${index + 1}`), rule, ...(number !== undefined ? { number } : {}) };
  });
}

export function vennItems(args: JsonObject): VennItem[] {
  return rowsOf(args.items).slice(0, VENN_LIMITS.items).map((row, index) => {
    const number = int(row.number);
    const shape = (VENN_SHAPES as readonly string[]).includes(String(row.shape)) ? row.shape as VennShape : undefined;
    return {
      label: textOf(row.label, `${index + 1}`), ...(number !== undefined ? { number } : {}), ...(shape ? { shape } : {}),
      marks: [row.in_first === true, row.in_second === true, row.in_third === true], asked: row.asked === true,
    };
  });
}

const isNumberRule = (rule: VennRule) => (VENN_NUMBER_RULES as readonly string[]).includes(rule);
const isShapeRule = (rule: VennRule): rule is VennShapeRule => (VENN_SHAPE_RULES as readonly string[]).includes(rule);
/** A factor_of or multiple_of with no n: the set holds no item (§3 free table). */
export const emptyRule = (set: VennSet) => NEEDS_NUMBER.includes(set.rule) && set.number === undefined;

// --- Membership ---

/** Primes up to the largest number an item can hold, by a sieve made once. */
const PRIME_LIMIT = 100000;
let sieve: Uint8Array | undefined;
function isPrime(k: number): boolean {
  if (k < 2) return false;
  if (k > PRIME_LIMIT) { for (let d = 2; d * d <= k; d += 1) if (k % d === 0) return false; return true; }
  if (!sieve) {
    sieve = new Uint8Array(PRIME_LIMIT + 1).fill(1);
    sieve[0] = 0; sieve[1] = 0;
    for (let p = 2; p * p <= PRIME_LIMIT; p += 1) if (sieve[p]) for (let q = p * p; q <= PRIME_LIMIT; q += p) sieve[q] = 0;
  }
  return sieve[k] === 1;
}
const isSquare = (k: number) => { if (k < 0) return false; const root = Math.round(Math.sqrt(k)); return root * root === k; };
/** k % n read as a remainder from 0 (JavaScript's % keeps the sign of k). */
const divides = (n: number, k: number) => n !== 0 && Math.abs(k % n) === 0;

/**
 * A number rule on an integer (the definitions the rule's meaning states):
 * factor_of n: k from 1 and k divides n; multiple_of n: n divides k (0 and below 0 included); prime: k above 1 whose only
 * factors are 1 and k; even: 2 divides k (0 and below 0 included); odd: not even; square: k = j × j for a whole number j
 * (0 included). A factor_of or multiple_of with no n holds nothing.
 */
export function numberHolds(rule: VennRule, n: number | undefined, k: number): boolean {
  switch (rule) {
    case "factor_of": return n !== undefined && k >= 1 && divides(k, n);
    case "multiple_of": return n !== undefined && divides(n, k);
    case "prime": return isPrime(k);
    case "even": return divides(2, k);
    case "odd": return !divides(2, k);
    case "square": return isSquare(k);
    default: return false;
  }
}

/** Whether the set at `place` holds the item: its stated mark, a number rule on its number, or a property of its shape. */
export function setHolds(set: VennSet, place: number, item: VennItem): boolean {
  if (set.rule === "stated") return item.marks[place] === true;
  if (isNumberRule(set.rule)) return item.number !== undefined && numberHolds(set.rule, set.number, item.number);
  if (isShapeRule(set.rule)) return item.shape !== undefined && VENN_SHAPE_CATALOGUE[item.shape][set.rule];
  return false;
}

/** An item's region: bit k set when set k holds it (0: in no set). */
export function itemRegion(sets: readonly VennSet[], item: VennItem): number {
  return sets.reduce((code, set, place) => (setHolds(set, place, item) ? code | (1 << place) : code), 0);
}

// --- One set inside another ---

/** The numbers an item can hold: every one is checked, so "inside" holds for every number a lesson can write. */
const NUMBER_RANGE = 100000;
const insideMemo = new Map<string, boolean>();

/**
 * Whether set `inner`'s rule lies inside `outer`'s for every number an item can hold (−100,000 to 100,000, every one
 * checked, nearest 0 first) or for every catalogue shape (§3): never for a stated set (that would be read from the items
 * given), a number rule against a shape rule (an item may have one and not the other), or a rule with no n (it holds
 * nothing).
 */
export function ruleInside(inner: VennSet, outer: VennSet): boolean {
  if (inner.rule === "stated" || outer.rule === "stated" || emptyRule(inner) || emptyRule(outer)) return false;
  if (isShapeRule(inner.rule) && isShapeRule(outer.rule)) {
    const a = inner.rule, b = outer.rule;
    return VENN_SHAPES.every((shape) => !VENN_SHAPE_CATALOGUE[shape][a] || VENN_SHAPE_CATALOGUE[shape][b]);
  }
  if (!isNumberRule(inner.rule) || !isNumberRule(outer.rule)) return false;
  const key = `${inner.rule}:${inner.number ?? ""}<${outer.rule}:${outer.number ?? ""}`;
  const known = insideMemo.get(key);
  if (known !== undefined) return known;
  let inside = !(numberHolds(inner.rule, inner.number, 0) && !numberHolds(outer.rule, outer.number, 0));
  for (let k = 1; inside && k <= NUMBER_RANGE; k += 1) {
    for (const each of [k, -k]) if (numberHolds(inner.rule, inner.number, each) && !numberHolds(outer.rule, outer.number, each)) inside = false;
  }
  insideMemo.set(key, inside);
  return inside;
}

/**
 * How the loops are drawn (§3): one loop; two overlapping or one inside the other; three overlapping, one pair nested
 * (the third free), a chain, two inside one, or one inside two. `roles` gives the set drawn in each role: two_nested
 * [outer, inner]; three_pair [outer, inner, free]; three_chain [outer, middle, inner]; three_two_in_one [outer, a, b];
 * three_one_in_two [a, b, inner]; otherwise the sets in order.
 */
export type VennLayout = "one" | "two" | "two_nested" | "three" | "three_pair" | "three_chain" | "three_two_in_one" | "three_one_in_two";

export interface VennStructure {
  layout: VennLayout;
  roles: number[];
  /** [inner, outer] for each set drawn inside another, transitively closed. */
  inside: Array<[number, number]>;
  /** Pairs whose rules hold the same items for every number or shape: the later drawn inside the earlier. */
  same: Array<[number, number]>;
}

export function vennStructure(sets: readonly VennSet[]): VennStructure {
  const n = sets.length;
  const raw = sets.map((a, i) => sets.map((b, j) => i !== j && ruleInside(a, b)));
  const same: Array<[number, number]> = [];
  const inside: Array<[number, number]> = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      if (!raw[i]![j]) continue;
      // The same set twice: the later is drawn inside the earlier (one drawing for a pair that holds the same items).
      if (raw[j]![i]) { if (i > j) { inside.push([i, j]); same.push([j, i]); } continue; }
      inside.push([i, j]);
    }
  }
  const has = (inner: number, outer: number) => inside.some(([a, b]) => a === inner && b === outer);
  if (n <= 1) return { layout: "one", roles: [0], inside, same };
  if (n === 2) return inside.length ? { layout: "two_nested", roles: [inside[0]![1], inside[0]![0]], inside, same } : { layout: "two", roles: [0, 1], inside, same };
  if (inside.length === 0) return { layout: "three", roles: [0, 1, 2], inside, same };
  if (inside.length === 1) {
    const [inner, outer] = inside[0]!;
    return { layout: "three_pair", roles: [outer, inner, 3 - inner - outer], inside, same };
  }
  if (inside.length === 2) {
    const [[a, o1], [b, o2]] = inside as [[number, number], [number, number]];
    if (o1 === o2) return { layout: "three_two_in_one", roles: [o1, Math.min(a, b), Math.max(a, b)], inside, same };
    // One inside two: the same inner set in both pairs.
    return { layout: "three_one_in_two", roles: [Math.min(o1, o2), Math.max(o1, o2), a], inside, same };
  }
  // A chain: the outer holds both others, the inner is inside both.
  const outer = [0, 1, 2].find((k) => has((k + 1) % 3, k) && has((k + 2) % 3, k))!;
  const inner = [0, 1, 2].find((k) => k !== outer && [0, 1, 2].every((other) => other === k || has(k, other)))!;
  return { layout: "three_chain", roles: [outer, 3 - outer - inner, inner], inside, same };
}

/** The regions a structure can hold: every code but those with an inner set and not its outer set. */
export function possibleRegions(count: number, inside: ReadonlyArray<[number, number]>): number[] {
  const out: number[] = [];
  for (let code = 0; code < 1 << count; code += 1) {
    if (inside.every(([inner, outer]) => !(code & (1 << inner)) || Boolean(code & (1 << outer)))) out.push(code);
  }
  return out;
}

// --- The view drawn ---

export type VennView = "loops" | "carroll";
/** The view drawn: carroll with one or two sets (one set: two columns); three sets are drawn as loops (§3 free table). */
export const drawnView = (args: JsonObject): VennView => (args.view === "carroll" && vennSets(args).length <= 2 ? "carroll" : "loops");

// --- The frame and its records ---

/** What a crowded region is and how it is drawn (the record's reason and the fact's meaning). */
const CROWDED_MEANING = `more items in a region than fit at the readable text size (${VENN_MIN_TEXT_SIZE}): the region shows a chip with the count of its items placed, and they are written in a list under the picture`;

/**
 * The frame (§7): the view drawn and the loops' layout, from the lesson's sets only. Everything the plan sizes the card
 * by (the sets, the items, their regions) is the lesson's hidden values, so the learner's `placed` and `labels` and the
 * answer switch never change it. Records belong to the lesson's values, once.
 */
function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const before = previous ?? {};
  const records: SettleRecord[] = [];
  const sets = vennSets(own), items = vennItems(own);
  const structure = vennStructure(sets);
  const frame: JsonObject = { view: drawnView(own), layout: structure.layout, roles: structure.roles };
  const note = (flag: string, record: SettleRecord) => { frame[flag] = true; if (before[flag] !== true) records.push(record); };
  const odd = oddInputs(own);
  if (odd.noNumber.length) note("no_number", { field: "items", from: { items: odd.noNumber.map((k) => items[k]!.label) }, to: { region: "outside the number sets" }, reason: "an item with no number is outside every set with a number rule" });
  if (odd.noShape.length) note("no_shape", { field: "items", from: { items: odd.noShape.map((k) => items[k]!.label) }, to: { region: "outside the shape sets" }, reason: "an item with no shape is outside every set with a shape rule" });
  if (odd.emptyRules.length) note("empty_rule", { field: "sets", from: { sets: odd.emptyRules.map((k) => sets[k]!.label) }, to: { items: 0 }, reason: "factor_of or multiple_of with no number: the set holds no item" });
  if (odd.unusedNumbers.length) note("unused_number", { field: "sets", from: { sets: odd.unusedNumbers.map((k) => sets[k]!.label) }, to: { number: null }, reason: "only factor_of and multiple_of read the set's number: not used" });
  if (odd.unusedMarks.length) note("unused_marks", { field: "items", from: { marks: odd.unusedMarks }, to: { marks: [] }, reason: "in_first, in_second or in_third on a set that is not stated: not used" });
  if (odd.noAsked) note("no_asked", { field: "items", from: { asked: 0 }, to: { placed: "every item" }, reason: "place with no item asked: every item is placed" });
  if (odd.askedUnused) note("asked_unused", { field: "items", from: { question: questionOf(own) }, to: { asked: null }, reason: "only place asks for an item's region: asked is not used" });
  if (own.view === "carroll" && sets.length === 1) note("carroll_one", { field: "view", from: { view: "carroll", sets: 1 }, to: { columns: 2 }, reason: "a Carroll diagram of one set: two columns, in it and not in it" });
  if (own.view === "carroll" && sets.length === 3) note("carroll_three", { field: "view", from: { view: "carroll", sets: 3 }, to: { view: "loops" }, reason: "a Carroll diagram is a table of two sets: three sets are drawn as loops" });
  // A region with more items than fit at the readable size (§17.8 (a), the owner 2026-12-13): a count in the region,
  // its items listed under the picture; never silently: the plan names it, from the lesson's values only, so it is the
  // frame's.
  const crowded = planVenn(deriveVenn(own, { view: frame.view })).crowded;
  if (crowded.length) {
    frame.crowded = crowded.map((each) => ({ region: each.region, items: each.items }));
    note("crowded_noted", { field: "items", from: { regions: crowded.map((each) => regionText(sets.map((set) => set.label), each.region)) }, to: { listed: crowded.reduce((sum, each) => sum + each.items, 0) }, reason: CROWDED_MEANING });
  }
  if (structure.same.length) note("same", { field: "sets", from: { same: structure.same.map(([a, b]) => `${sets[a]!.label} = ${sets[b]!.label}`) }, to: { nested: structure.same.map(([a, b]) => `${sets[b]!.label} inside ${sets[a]!.label}`) }, reason: "two rules hold the same items for every number or shape: the later set is drawn inside the earlier" });
  return { frame, records };
}

/** Everything odd about the lesson's values that the card draws anyway (§3 free table), by item and set place. */
function oddInputs(args: JsonObject): { noNumber: number[]; noShape: number[]; emptyRules: number[]; unusedNumbers: number[]; unusedMarks: string[]; noAsked: boolean; askedUnused: boolean } {
  const sets = vennSets(args), items = vennItems(args);
  const anyNumberRule = sets.some((set) => isNumberRule(set.rule));
  const anyShapeRule = sets.some((set) => isShapeRule(set.rule));
  const marks = ["in_first", "in_second", "in_third"];
  const unusedMarks: string[] = [];
  items.forEach((item) => item.marks.forEach((mark, place) => { if (mark && sets[place]?.rule !== "stated") unusedMarks.push(`${item.label}: ${marks[place]}`); }));
  const question = questionOf(args);
  return {
    noNumber: anyNumberRule ? items.flatMap((item, k) => (item.number === undefined ? [k] : [])) : [],
    noShape: anyShapeRule ? items.flatMap((item, k) => (item.shape === undefined ? [k] : [])) : [],
    emptyRules: sets.flatMap((set, k) => (emptyRule(set) ? [k] : [])),
    unusedNumbers: sets.flatMap((set, k) => (set.number !== undefined && !NEEDS_NUMBER.includes(set.rule) ? [k] : [])),
    unusedMarks,
    noAsked: question === "place" && !items.some((item) => item.asked),
    askedUnused: question !== "place" && items.some((item) => item.asked),
  };
}

// --- The learner's controls ---

const itemCount = (args: JsonObject) => vennItems(args).length;
/** The items placed: as the learner left it, else all (unset); never past the items. */
export const placedOf = (args: JsonObject): number => Math.min(itemCount(args), Math.max(0, int(args.placed) ?? itemCount(args)));
/** sort with the answer kept back: every item waits, so placing them would show the answer. */
const sortHidden = (args: JsonObject) => questionOf(args) === "sort" && args.reveal === false;

function limits(args: JsonObject, _frame: JsonObject, address: ParameterAddress): ParameterLimits | undefined {
  const name = address.parameter.name;
  if (name === "reveal") return { type: "boolean" };
  // Present on every question, never hidden (0042 §17.34): greyed when it would show nothing (sort, answer kept back).
  if (name === "placed") return { type: "integer", min: 0, max: itemCount(args), disabled: sortHidden(args) };
  // Greyed off rule, and on rule with the answer written (the labels are drawn already, so the switch would change nothing).
  if (name === "labels") return { type: "boolean", disabled: questionOf(args) !== "rule" || args.reveal !== false };
  return undefined;
}

/** A lesson's `placed` past the items is drawn as all of them, recorded. */
function dependents(args: JsonObject): { args: JsonObject; records: SettleRecord[] } {
  const placed = int(args.placed);
  const count = itemCount(args);
  if (placed === undefined || placed <= count) return { args, records: [] };
  return { args: { ...args, placed: count }, records: [{ field: "placed", from: { placed }, to: { placed: count }, reason: `the card has ${count} item${count === 1 ? "" : "s"}: all are placed` }] };
}

/** placed unset: every item. */
function unset(args: JsonObject, address: ParameterAddress): unknown {
  return address.parameter.name === "placed" ? itemCount(args) : undefined;
}

/** "3 / 12": the items placed of all. */
function valueText(args: JsonObject, _frame: JsonObject, address: ParameterAddress, value: unknown): string | undefined {
  if (address.parameter.name !== "placed") return undefined;
  return `${Math.max(0, int(value) ?? 0)} / ${itemCount(args)}`;
}

// --- The picture ---

export interface VennPictureSet {
  label: string;
  /** rule: the label kept back (drawn ?) until the learner's Labels switch or the answer. */
  hidden: boolean;
}
export interface VennPictureItem {
  label: string;
  shape?: VennShape;
  /** Its region (bit k: in set k). Always given, so its spot is the same whether or not it is shown. */
  region: number;
  /** Drawn at its spot in its region; otherwise in its slot in the waiting row. */
  placed: boolean;
  /** place: an asked item. */
  asked: boolean;
  /** Its region is the answer and kept back: drawn waiting, with ? when asked. */
  hidden: boolean;
}

/** The picture the card draws (§9): language-free; the view writes the words. */
export interface VennPicture {
  picture: "venn";
  question: VennQuestion;
  view: VennView;
  layout: VennLayout;
  roles: number[];
  sets: VennPictureSet[];
  items: VennPictureItem[];
  /** The regions drawn (loops) or the cells (carroll), by code; an empty one is drawn as any other. */
  regions: number[];
  /** [inner, outer] pairs drawn nested. */
  inside: Array<[number, number]>;
  /** place: the asked items, in order, each written with its region or ?. */
  answers: number[];
  placed: number;
  reveal: boolean;
  label?: string;
}

export function deriveVenn(args: JsonObject, frame: JsonObject): VennPicture {
  const question = questionOf(args);
  const sets = vennSets(args), items = vennItems(args);
  const structure = vennStructure(sets);
  const view: VennView = frame.view === "carroll" || frame.view === "loops" ? frame.view : drawnView(args);
  const reveal = args.reveal !== false;
  const placed = placedOf(args);
  const asking = question === "place" && items.some((item) => item.asked);
  // rule: the labels are the answer; the learner's switch shows them before it. Ignored on every other question.
  const labelsShown = question !== "rule" || reveal || args.labels === true;
  return {
    picture: "venn", question, view, layout: structure.layout, roles: structure.roles,
    sets: sets.map((set) => ({ label: set.label, hidden: !labelsShown })),
    items: items.map((item, index) => {
      const asked = asking && item.asked;
      const hidden = (asked && !reveal) || (question === "sort" && !reveal);
      return { label: item.label, ...(item.shape ? { shape: item.shape } : {}), region: itemRegion(sets, item), placed: !hidden && index < placed, asked, hidden };
    }),
    regions: view === "carroll" ? Array.from({ length: 1 << sets.length }, (_, code) => code) : possibleRegions(sets.length, structure.inside),
    inside: structure.inside,
    answers: asking ? items.flatMap((item, index) => (item.asked ? [index] : [])) : [],
    placed, reveal,
    ...(typeof args.title === "string" && args.title.trim() ? { label: args.title } : {}),
  };
}

// --- Words for regions (the facts' English; the view writes its own from the same codes) ---

const listText = (names: readonly string[]) => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** A region in words: "in Even and Multiples of 3", "in Even only", "in no set"; one set: "in A", "not in A". */
export function regionText(labels: readonly string[], code: number): string {
  const names = labels.filter((_label, k) => code & (1 << k));
  if (labels.length === 1) return names.length ? `in ${labels[0]}` : `not in ${labels[0]}`;
  if (!names.length) return "in no set";
  return names.length === labels.length ? `in ${listText(names)}` : `in ${listText(names)} only`;
}

/** A rule in words, for the facts. */
export function ruleText(set: VennSet): string {
  switch (set.rule) {
    case "stated": return "stated item by item";
    case "factor_of": return set.number === undefined ? "factors of a number not given: no item" : `factors of ${set.number} (whole numbers from 1 that divide ${set.number} exactly)`;
    case "multiple_of": return set.number === undefined ? "multiples of a number not given: no item" : `multiples of ${set.number} (${set.number} times a whole number, 0 and below 0 included)`;
    case "prime": return "prime numbers (above 1, with only 1 and itself as factors)";
    case "even": return "even numbers (2 divides them exactly, 0 included)";
    case "odd": return "odd numbers (2 does not divide them exactly)";
    case "square": return "square numbers (a whole number times itself, 0 included)";
    default: return `shapes with ${VENN_PROPERTY_TEXT[set.rule as VennShapeRule]}`;
  }
}

// --- Facts (§10): the lesson's values, never the learner's or reveal ---

function facts(args: JsonObject, frame: JsonObject): ComponentFact[] {
  const sets = vennSets(args), items = vennItems(args);
  const labels = sets.map((set) => set.label);
  const structure = vennStructure(sets);
  const question = questionOf(args);
  const regions = items.map((item) => itemRegion(sets, item));
  const view: VennView = frame.view === "carroll" || frame.view === "loops" ? frame.view : drawnView(args);
  const drawn = view === "carroll" ? Array.from({ length: 1 << sets.length }, (_, code) => code) : possibleRegions(sets.length, structure.inside);
  const regionsText = items.map((item, k) => `${item.label}: ${regionText(labels, regions[k]!)}`).join("; ");
  const countsText = drawn.map((code) => `${regionText(labels, code)}: ${regions.filter((region) => region === code).length}`).join("; ");
  const rulesText = sets.map((set) => `${set.label}: ${ruleText(set)}`).join("; ");
  const out: ComponentFact[] = [
    { name: "regions", value: regionsText, text: regionsText, meaning: "each item's region, worked out from the sets' rules" },
    { name: "counts", value: countsText, text: countsText, meaning: "how many items each region drawn holds (an empty region is drawn and holds 0)" },
    { name: "rules", value: rulesText, text: rulesText, meaning: question === "rule" ? "the answer: each set's rule (the labels are kept back until shown)" : "each set's rule" },
  ];
  const sizes = sets.map((_set, k) => regions.filter((region) => region & (1 << k)).length);
  const sizesText = sets.map((set, k) => `${set.label}: ${sizes[k]}`).join("; ");
  out.push({ name: "set_counts", value: sizesText, text: sizesText, meaning: "how many items each set holds" });
  if (question === "place") {
    const asked = items.flatMap((item, k) => (item.asked ? [`${item.label}: ${regionText(labels, regions[k]!)}`] : []));
    const text = asked.length ? asked.join("; ") : "no item is asked: every item is placed";
    out.push({ name: "asked", value: asked.length ? text : null, text: asked.length ? text : "", meaning: asked.length ? "the answer: each asked item's region" : text });
  }
  const nestedText = structure.inside.length ? structure.inside.map(([inner, outer]) => `${labels[inner]} inside ${labels[outer]}`).join("; ") : "";
  out.push({ name: "nested", value: nestedText || null, text: nestedText, meaning: nestedText ? "a set drawn inside another: its rule is inside the other's for every number or every catalogue shape" : "no set's rule is inside another's: the loops overlap, an empty overlap drawn empty" });
  if (structure.same.length) {
    const text = structure.same.map(([a, b]) => `${labels[a]} and ${labels[b]}`).join("; ");
    out.push({ name: "same", value: text, text, meaning: "two sets whose rules hold the same items for every number or shape: the later is drawn inside the earlier" });
  }
  const shapeItems = items.filter((item) => item.shape);
  if (shapeItems.length && sets.some((set) => isShapeRule(set.rule))) {
    const text = shapeItems.map((item) => {
      const entry = VENN_SHAPE_CATALOGUE[item.shape!];
      const has = VENN_SHAPE_RULES.filter((rule) => entry[rule]).map((rule) => VENN_PROPERTY_TEXT[rule]);
      return `${item.label}${item.label === item.shape ? "" : ` (${item.shape})`}: ${has.length ? has.join(", ") : "none of the properties"}`;
    }).join("; ");
    out.push({ name: "shapes", value: text, text, meaning: "each shape item's properties, from the catalogue's figure for it" });
  }
  const crowded = Array.isArray(frame.crowded) ? frame.crowded as Array<{ region: number; items: number }> : [];
  if (crowded.length) {
    const text = crowded.map((each) => `${regionText(labels, each.region)}: ${each.items} items, listed under the picture`).join("; ");
    out.push({ name: "crowded", value: text, text, meaning: CROWDED_MEANING });
  }
  const odd = oddInputs(args);
  const note = (name: string, list: string[], meaning: string) => { if (list.length) out.push({ name, value: list.join("; "), text: list.join("; "), meaning }); };
  note("no_number", odd.noNumber.map((k) => items[k]!.label), "items with no number: outside every set with a number rule");
  note("no_shape", odd.noShape.map((k) => items[k]!.label), "items with no shape: outside every set with a shape rule");
  note("empty_rules", odd.emptyRules.map((k) => sets[k]!.label), "sets whose rule needs a number and has none: they hold no item");
  note("unused_numbers", odd.unusedNumbers.map((k) => sets[k]!.label), "sets with a number their rule does not read: not used");
  note("unused_marks", odd.unusedMarks, "an item's in_first, in_second or in_third for a set that is not stated: not used");
  if (odd.askedUnused) out.push({ name: "unused_asked", value: "asked", text: "asked", meaning: "only place asks for an item's region: asked is not used" });
  if (args.view === "carroll" && sets.length !== 2) {
    const text = sets.length === 1 ? "two columns: in it and not in it" : "loops: a Carroll diagram is a table of two sets";
    out.push({ name: "view", value: view, text, meaning: "how a Carroll diagram of this many sets is drawn" });
  }
  return out;
}

export const VENN_COMPONENT: ComponentDefinition = {
  id: VENN_COMPONENT_ID, major: 1, feature: VENN_COMPONENT_FEATURE, plugin: { id: "math", version: PROBABILITY_SETS_PLUGIN_VERSION },
  meaning: "a Venn or Carroll diagram sorting items into one to three sets, overlapping or nested",
  signature: SIGNATURE, labels: { placed: "放入", labels: "标签", reveal: "写出答案" },
  valid: () => true,
  dependents,
  settle,
  limits,
  unset,
  derive: (args, frame) => deriveVenn(args, frame) as unknown as JsonObject,
  facts,
  valueText,
};
