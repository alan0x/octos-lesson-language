/**
 * `math/balance@1` (decision 0042 §6): a pan balance. The model writes what lies on each pan as the question gives it:
 * boxes (the unknown, each with the same letter), unit weights, numbered blocks or things, and equal groups (the boxes
 * and unit weights are those in each group: 3(x + 2) is 3 groups of one box and 2 unit weights). It names what the
 * question asks: `compare` (level or which pan is heavier), `missing` (one box's value: 3 + 4 = □ + 2) or `solve` (an
 * equation in one letter). The program works out every pan's weight, the relation, the solution (exact fractions,
 * never floating point) and the legal steps, and keeps the answer as "?" while `reveal` is off.
 *
 * The learner's "x 的值" slider sets the program's `value` (one box's weight); on `solve` three buttons under the pans
 * take one unit weight off both pans (`taken_units`), one box off both (`taken_boxes`) or divide both (`divided`), each
 * also a control of its own (§0.3). Whatever the parameters hold, the drawn balance is worked out in one canonical order
 * (`BALANCE_ORDER`), so replay, seeking and a task's start draw the same card.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, ParameterLimits, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { NUMBER_LINE_UNITS, exact, fractionText, onUnit, readWrittenNumber, unitOf, valueOf, writeNumber, type Exact } from "./number-line-common.js";

/** Decision 0042 §17: the balance arrives in math 0.25.0. */
export const BALANCE_PLUGIN_VERSION = "0.25.0";
export const BALANCE_COMPONENT_ID = "math/balance";
export const BALANCE_COMPONENT_FEATURE = "plugin:math/balance@1";

const QUESTIONS = ["compare", "compare_named", "missing", "solve"] as const;
/** The questions written with the pans' counts (every question but `compare_named`, decision 0042 §20). */
const PAN_QUESTIONS = ["compare", "missing", "solve"] as const;
const onPans = { parameter: "question", in: PAN_QUESTIONS } as const;
export type BalanceQuestion = "compare" | "missing" | "solve";
export const BALANCE_LETTERS = ["x", "y", "n", "a", "□", "?"] as const;
export type BalanceLetter = typeof BALANCE_LETTERS[number];
const SIDES = ["left", "right"] as const;
export type BalanceSide = typeof SIDES[number];
const HEAVIER = ["left", "right", "level"] as const;

/**
 * The writable limits (§0.1, §6): boxes 0 to 10 and groups 1 to 10 a pan (`values`, so the schema holds them); unit
 * weights −100 to 100 (a minus number is settled, §9); up to six numbered blocks a pan, each 0 to 100,000.
 */
export const BALANCE_LIMITS = Object.freeze({ boxes: 10, groups: 10, units: 100, blocks: 6, block: 100_000 });
/**
 * The most steps a solve has (§20): add to settle a minus, divide the groups or divide by the boxes, take boxes, take
 * weights. Never both divisions: the groups are divided only when the pans then differ by at most one box (groupsDivide).
 */
export const BALANCE_MAX_STEPS = 4;
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_unused, index) => from + index);
const BOX_VALUES = Object.freeze(range(0, BALANCE_LIMITS.boxes));
const GROUP_VALUES = Object.freeze(range(1, BALANCE_LIMITS.groups));

/**
 * The canonical order the drawn balance is worked out in, whatever order the learner pressed the buttons (decision 0042
 * §6; a §17 item): the lesson's pans, a minus number of unit weights settled by adding to both pans, then the groups'
 * division (when a pan holds equal groups that divide), then the boxes taken, then the unit weights taken, then the
 * division by the boxes' count (when no pan holds groups that divide).
 */
export const BALANCE_ORDER = ["add to settle a minus number", "divide the groups", "take boxes", "take weights", "divide by the boxes' count"] as const;

function panParameters(pan: BalanceSide): ComponentParameter[] {
  return [
    { name: `${pan}_boxes`, meaning: `how many boxes (the unknown, all the same weight) on the ${pan} pan, in each group; 0 when it holds none`, type: "integer", required: false, required_when: onPans, default: 0, allowed: { values: BOX_VALUES }, access: "hidden" },
    { name: `${pan}_units`, meaning: `how many unit weights (each weighs 1) on the ${pan} pan, in each group; a subtraction in the equation is a minus number (x − 3: −3); 0 when it holds none`, type: "integer", required: false, required_when: onPans, default: 0, allowed: { min: -BALANCE_LIMITS.units, max: BALANCE_LIMITS.units }, access: "hidden" },
    {
      name: `${pan}_blocks`, meaning: `weights or things on the ${pan} pan with their own number, outside the groups: each its number as the question writes it (50, 2.5, 1/2); each thing the question puts on this pan is one block with its name in label (a bag of rice), and its value only when the question gives its weight`, type: "rows", required: false, optional_when: onPans, allowed: { min_rows: 0, max_rows: BALANCE_LIMITS.blocks }, access: "hidden",
      rows: { fields: [
        { name: "value", meaning: "its weight, as the question writes it (50, 2.5, 1/2); a subtraction in the equation is a minus number (2x − 1.5: −1.5); left out when the question does not give it", type: "exact", required: false, allowed: { min: -BALANCE_LIMITS.block, max: BALANCE_LIMITS.block }, access: "hidden" },
        { name: "label", meaning: "what it is (apple, a bag of rice)", type: "text", required: false, allowed: { max_length: 24 }, access: "hidden" },
        // The program's (a §17 item, as the number line's points): the unit the number was written on, so 0.5 stays 0.5
        // and 1/2 stays 1/2 on the card.
        { name: "written_unit", meaning: "the program's: the unit the number is written on (1/2 on halves, 2.50 on hundredths)", type: "choice", required: false, default: "1", allowed: { choices: NUMBER_LINE_UNITS }, access: "hidden", program: true },
      ] },
    },
    { name: `${pan}_groups`, meaning: `how many equal groups the ${pan} pan holds (3 for 3(x + 2)); the boxes and unit weights are those in each group; 1 when it holds no equal groups`, type: "integer", required: false, required_when: onPans, default: 1, allowed: { values: GROUP_VALUES }, access: "hidden" },
  ];
}

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "question", meaning: "what the question asks: compare (whether the pans are level, or which is heavier: is the equation true), compare_named (two named things whose weights the question does not give, one on each pan, and which the question says is heavier; when a weight is given, compare), missing (one box on a pan, its value asked: 3 + 4 = □ + 2) or solve (an equation in one letter: its solution, by the same step on both pans)", type: "choice", required: true, allowed: { choices: QUESTIONS }, access: "hidden",
    // Owner 2026-12-12 (after the 2B-7a schema probe): missing and solve have a box on at least one pan. Coach writes it
    // as three schema branches that never overlap; core refuses a call that breaks it (never drawn as compare).
    at_least_one: { values: ["missing", "solve"], parameters: ["left_boxes", "right_boxes"] } },
  ...panParameters("left"),
  ...panParameters("right"),
  { name: "left_thing", meaning: "compare_named: the thing on the left pan, as the question names it (an apple)", type: "text", required: false, required_when: { parameter: "question", equals: "compare_named" }, allowed: { max_length: 24 }, access: "hidden" },
  { name: "right_thing", meaning: "compare_named: the thing on the right pan, as the question names it (a pear)", type: "text", required: false, required_when: { parameter: "question", equals: "compare_named" }, allowed: { max_length: 24 }, access: "hidden" },
  { name: "letter", meaning: "the letter written on every box: x, y, n, a, □ or ?; when left out, □ for missing and x otherwise", type: "choice", required: false, optional_when: onPans, allowed: { choices: BALANCE_LETTERS }, access: "hidden" },
  { name: "box_label", meaning: "what one box stands for, when the question names it (a pineapple)", type: "text", required: false, optional_when: onPans, allowed: { max_length: 24 }, access: "hidden" },
  { name: "unit", meaning: "the unit after every number (g, kg)", type: "text", required: false, optional_when: onPans, allowed: { max_length: 12 }, access: "hidden" },
  { name: "heavier", meaning: "which pan the question says is heavier (left, right or level), when things have no number; it states how the pans compare, and the things themselves are still written in each pan's blocks (compare_named: in left_thing and right_thing)", type: "choice", required: false, required_when: { parameter: "question", equals: "compare_named" }, optional_when: onPans, allowed: { choices: HEAVIER }, access: "hidden" },
  // The program's (§6, §0.3): the learner's controls and the buttons under the pans; never written by the model. Since
  // §20 (owner 2026-12-12) the teaching model sets only `step` and `reveal`: `value` is a practice target only, the takes
  // and the division are the learner's alone (`model`); a lesson's set of them still plays.
  { name: "value", meaning: "the program's: the weight the learner tries for one box, a guess at the unknown: every box on both pans weighs it and the beam tips or levels by the weights; it puts nothing on or off a pan and is not a step of the solution. Until it is set the box shows ? and the beam shows what holds for every weight", type: "number", required: false, allowed: { min: 0, max: 1_000_000 }, access: "adjustable", program: true, model: "target" },
  { name: "taken_boxes", meaning: "the program's: how many boxes are taken off both pans, the same number off each, counted from the start (solve only; when the program divides equal groups first, see divided, nothing is taken until divided is on)", type: "integer", required: false, default: 0, allowed: { min: 0, max: BALANCE_LIMITS.boxes * BALANCE_LIMITS.groups }, access: "adjustable", program: true, model: "none" },
  { name: "taken_units", meaning: "the program's: how many unit weights are taken off both pans, the same number off each, counted from the start (solve only; when the program divides equal groups first, see divided, nothing is taken until divided is on)", type: "integer", required: false, default: 0, allowed: { min: 0, max: 2 * BALANCE_LIMITS.units * BALANCE_LIMITS.groups }, access: "adjustable", program: true, model: "none" },
  { name: "divided", meaning: "the program's: when on, both pans are divided by the same number, which the program chooses. Equal groups are divided first, by their number, when the other pan's boxes divide by it, each pan's unit weights divide by it (a pan with a numbered weight always counts as dividing), and the pans then differ by at most one box (4(x + 1) = 12 becomes x + 1 = 3); nothing is taken before that. Otherwise the takes come first and the division last, by the number of boxes left alone on one pan (3(x + 2) = 20: 6 unit weights off each, then 3x = 14 becomes x = 14/3). A division that does not hold yet is not made", type: "boolean", required: false, default: false, access: "adjustable", program: true, model: "none" },
  { name: "step", meaning: "the program's: how many of the program's steps are drawn, 0 for the pans as written; each step is the same on both pans, and the card writes it", type: "integer", required: false, default: 0, allowed: { min: 0, max: BALANCE_MAX_STEPS }, access: "adjustable", program: true },
  { name: "reveal", meaning: "the answer written under the balance (which pan is heavier, or the box's value); off, it is ?", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the balance's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
];

// --- Exact numbers (integer numerator and denominator, lowest terms; never floating point in the math) ---

const mul = (a: Exact, b: Exact): Exact => exact(a.n * b.n, a.d * b.d);
const plus = (a: Exact, b: Exact): Exact => exact(a.n * b.d + b.n * a.d, a.d * b.d);
const minus = (a: Exact, b: Exact): Exact => exact(a.n * b.d - b.n * a.d, a.d * b.d);
const over = (a: Exact, k: number): Exact => exact(a.n, a.d * k);
const cmp = (a: Exact, b: Exact): number => Math.sign(a.n * b.d - b.n * a.d);
const ZERO = exact(0);
const whole = (k: number): Exact => exact(k);
const isZero = (a: Exact) => a.n === 0;
const ceilOf = (a: Exact) => Math.ceil(a.n / a.d - 1e-12);

/** A number held as a float back as the exact value it was written as: denominators up to 1000 (24ths, thousandths). */
export function recoverExact(value: number): Exact {
  for (let d = 1; d <= 1000; d += 1) {
    const k = Math.round(value * d);
    if (Math.abs(value * d - k) < 1e-6) return exact(k, d);
  }
  return exact(Math.round(value * 1000), 1000);
}

/** An exact number as the card and the facts write it (§2): 5, 5/2, −4. */
export const exactText = (value: Exact): string => fractionText(value);

// --- The lesson's pans ---

/** A numbered block or thing; `added` when it was put on to settle a minus block on the other pan (§9). */
export interface BalanceBlock { value?: Exact; text?: string; label?: string; added?: boolean }
export interface BalancePanArgs { boxes: number; units: number; groups: number; blocks: BalanceBlock[] }

const int = (value: unknown, fallback = 0) => (typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback);
/** The question as the card works it: `compare_named` is a compare of two named things, one a pan (§20). */
export const questionOf = (args: JsonObject): BalanceQuestion => (args.question === "compare_named" ? "compare" : (QUESTIONS as readonly string[]).includes(String(args.question)) ? args.question as BalanceQuestion : "compare");
const namedThing = (args: JsonObject, pan: BalanceSide): string | undefined => {
  const thing = args[`${pan}_thing`];
  return args.question === "compare_named" && typeof thing === "string" && thing.trim() ? thing.trim() : undefined;
};
export const letterOf = (args: JsonObject): BalanceLetter => ((BALANCE_LETTERS as readonly string[]).includes(String(args.letter)) ? args.letter as BalanceLetter : questionOf(args) === "missing" ? "□" : "x");
const unitTextOf = (args: JsonObject) => (typeof args.unit === "string" && args.unit.trim() ? args.unit.trim() : undefined);

function blockOf(row: JsonObject): BalanceBlock {
  const label = typeof row.label === "string" && row.label.trim() ? row.label.trim() : undefined;
  if (typeof row.value !== "number" || !Number.isFinite(row.value)) return label ? { label } : {};
  const unit = typeof row.written_unit === "string" && (NUMBER_LINE_UNITS as readonly string[]).includes(row.written_unit) ? unitOf(row.written_unit) : undefined;
  const value = (unit && onUnit(row.value, unit)) ?? recoverExact(row.value);
  // Written on its own unit (6/8 stays eighths; mixed past 1, as a weight is said: 1 1/2 kg).
  const text = writeNumber(value, unit ?? unitOf("0.001"), true);
  return { value, text, ...(label ? { label } : {}) };
}

export function panArgs(args: JsonObject, pan: BalanceSide): BalancePanArgs {
  // compare_named (§20): the pan holds its named thing, a block with no number.
  if (args.question === "compare_named") {
    const thing = namedThing(args, pan);
    return { boxes: 0, units: 0, groups: 1, blocks: thing ? [{ label: thing }] : [] };
  }
  const rows = Array.isArray(args[`${pan}_blocks`]) ? args[`${pan}_blocks`] as JsonObject[] : [];
  return {
    boxes: Math.max(0, Math.min(BALANCE_LIMITS.boxes, int(args[`${pan}_boxes`]))),
    units: int(args[`${pan}_units`]),
    groups: Math.max(1, Math.min(BALANCE_LIMITS.groups, int(args[`${pan}_groups`], 1))),
    blocks: rows.map(blockOf),
  };
}

/** A pan's boxes and its known weight in all (every group, every numbered block), as written (units may be minus). */
function totals(pan: BalancePanArgs): { a: number; c: Exact; unknown: boolean } {
  let c = whole(pan.groups * pan.units);
  let unknown = false;
  for (const block of pan.blocks) { if (block.value) c = plus(c, block.value); else unknown = true; }
  return { a: pan.groups * pan.boxes, c, unknown };
}

/** What the balance is solved for (§6): a value, none, every value, below 0, or not known (a block with no number). */
export type BalanceSolution = { kind: "value"; value: Exact } | { kind: "none" } | { kind: "all" } | { kind: "below"; value: Exact } | { kind: "unknown" };

export function balanceSolution(args: JsonObject): BalanceSolution {
  const left = totals(panArgs(args, "left")), right = totals(panArgs(args, "right"));
  if (left.unknown || right.unknown) return { kind: "unknown" };
  const a = left.a - right.a;
  const c = minus(right.c, left.c);
  if (a === 0) return isZero(c) ? { kind: "all" } : { kind: "none" };
  const value = over(c, a);
  return value.n < 0 ? { kind: "below", value } : { kind: "value", value };
}

const totalBoxes = (args: JsonObject) => panArgs(args, "left").groups * panArgs(args, "left").boxes + panArgs(args, "right").groups * panArgs(args, "right").boxes;
const anyUnknown = (args: JsonObject) => SIDES.some((pan) => panArgs(args, pan).blocks.some((block) => !block.value));

/**
 * The question as drawn (§9): the question as written. A `missing` or `solve` with no box on either pan never reaches
 * the card (core refuses it: the signature's `at_least_one`, owner 2026-12-12; it was drawn as `compare` before); a
 * `missing` with several boxes stays `missing`, its answer one box's value.
 */
export function drawnQuestion(args: JsonObject): BalanceQuestion {
  return questionOf(args);
}

// --- Writing a pan, an equation, a step ---

/** `k` boxes of the letter: x, 2x, −x (the coefficient 1 left out, §2). */
function boxTerm(k: number, letter: string): string {
  if (k === 1) return letter;
  if (k === -1) return `−${letter}`;
  return `${exactText(whole(k))}${letter}`;
}
/** Terms joined with + and −: [2x, 3] → 2x + 3; [x, −3] → x − 3; none → 0. */
function joinTerms(terms: Array<{ k: Exact; letter?: string }>): string {
  const out: string[] = [];
  for (const term of terms) {
    if (isZero(term.k)) continue;
    const negative = term.k.n < 0;
    const size = negative ? exact(-term.k.n, term.k.d) : term.k;
    const body = term.letter ? boxTerm(size.n === size.d ? 1 : size.n, term.letter) : exactText(size);
    out.push(out.length ? `${negative ? "−" : "+"} ${body}` : `${negative ? "−" : ""}${body}`);
  }
  return out.length ? out.join(" ") : "0";
}
/** a·x + c as the card writes it: 3x + 6, 2x, 5/2, 0. */
export function linearText(a: number, c: Exact, letter: string): string {
  return joinTerms([{ k: whole(a), letter }, { k: c }]);
}

/** A pan as the question writes it: 3(x + 2), 2x + 3, 3 + 4, x − 3 + 50 + apple; empty is 0. */
export function panText(pan: BalancePanArgs, letter: string, extra: readonly string[] = [], units = pan.units): string {
  const parts: string[] = [];
  const inner = joinTerms([{ k: whole(pan.boxes), letter }, { k: whole(units) }]);
  const terms = (pan.boxes ? 1 : 0) + (units ? 1 : 0);
  if (terms) parts.push(pan.groups >= 2 ? (terms > 1 ? `${pan.groups}(${inner})` : `${pan.groups} × ${inner}`) : inner);
  for (const block of pan.blocks) parts.push(block.text ?? block.label ?? "?");
  parts.push(...extra);
  return parts.length ? parts.join(" + ").replace(/\+ −/gu, "− ") : "0";
}

// --- The drawn balance: the lesson's places, and what is on them now ---

/** Each pan's places, from the lesson's hidden values only (they never change under the learner). */
export interface BalancePanPlaces {
  groups: number;
  /** Each box's group (0-based). */
  boxes: number[];
  /** Each unit weight's group, or −1 for one added to settle a minus number (§9). */
  cubes: number[];
  blocks: BalanceBlock[];
  /**
   * Lifting weights (§20, S-ii): a minus number drawn as written, a weight that lifts its pan. One per group for minus
   * unit weights (its group), one for each minus block (group −1). Each goes when the same weight is added to both pans.
   */
  lifts: BalanceLift[];
}
export interface BalanceLift { group: number; value: Exact; text: string; label?: string }

/** What is on the places now. */
export interface BalancePanNow {
  box: boolean[];
  cube: boolean[];
  block: boolean[];
  lift: boolean[];
  /** The pan's weights after a division that does not leave whole unit weights: one block with this number (§6). */
  result?: Exact;
}

/** A minus number of unit weights in each group, settled (§9, pending item 1 (a)): the weight added to the other pan. */
export function settledAdds(args: JsonObject): Record<BalanceSide, number> {
  const deficit = (pan: BalancePanArgs) => pan.groups * Math.max(0, -pan.units);
  const left = panArgs(args, "left"), right = panArgs(args, "right");
  // Each pan's minus units become 0 when the same weight is added to both pans: the other pan keeps it.
  return { left: deficit(right), right: deficit(left) };
}

const isMinus = (block: BalanceBlock) => block.value !== undefined && block.value.n < 0;
/**
 * A block with a minus number, settled as minus unit weights are (§9, pending item 1 (a) extended): its size is added
 * to both pans, so it leaves its own pan and a block of its size, drawn as added, goes on the other pan. Blocks lie
 * outside the groups, so a block counts once, whatever the groups.
 */
export function settledBlocks(args: JsonObject): Record<BalanceSide, BalanceBlock[]> {
  const moved = (pan: BalancePanArgs): BalanceBlock[] => pan.blocks.filter(isMinus).map((block) => ({
    value: exact(-block.value!.n, block.value!.d), text: block.text!.replace(/^−/u, ""), ...(block.label ? { label: block.label } : {}), added: true,
  }));
  return { left: moved(panArgs(args, "right")), right: moved(panArgs(args, "left")) };
}

/** Everything a minus number settles: the unit weights and blocks added to each pan, and the weight added to both. */
export function settlement(args: JsonObject): { units: Record<BalanceSide, number>; blocks: Record<BalanceSide, BalanceBlock[]>; total: Exact; any: boolean; text: string } {
  const units = settledAdds(args), blocks = settledBlocks(args);
  let total = whole(units.left + units.right);
  for (const block of [...blocks.left, ...blocks.right]) total = plus(total, block.value!);
  // Written as the minus blocks were: 1.5 when one was a decimal, else a whole number or a fraction (3/2).
  const decimal = [...blocks.left, ...blocks.right].some((block) => block.text?.includes("."));
  return { units, blocks, total, any: !isZero(total), text: decimal ? writeNumber(total, unitOf("0.001")) : exactText(total) };
}

export function balancePlaces(args: JsonObject): Record<BalanceSide, BalancePanPlaces> {
  const adds = settledAdds(args);
  const moved = settledBlocks(args);
  const places = (pan: BalanceSide): BalancePanPlaces => {
    const lesson = panArgs(args, pan);
    const units = Math.max(0, lesson.units);
    const boxes: number[] = [], cubes: number[] = [];
    for (let group = 0; group < lesson.groups; group += 1) {
      for (let k = 0; k < lesson.boxes; k += 1) boxes.push(group);
      for (let k = 0; k < units; k += 1) cubes.push(group);
    }
    for (let k = 0; k < adds[pan]; k += 1) cubes.push(-1);
    const lifts: BalanceLift[] = [];
    if (lesson.units < 0) for (let group = 0; group < lesson.groups; group += 1) lifts.push({ group, value: whole(-lesson.units), text: exactText(whole(-lesson.units)) });
    for (const block of lesson.blocks.filter(isMinus)) lifts.push({ group: -1, value: exact(-block.value!.n, block.value!.d), text: block.text!.replace(/^−/u, ""), ...(block.label ? { label: block.label } : {}) });
    return { groups: lesson.groups, boxes, cubes, blocks: [...lesson.blocks.filter((block) => !isMinus(block)), ...moved[pan]], lifts };
  };
  return { left: places("left"), right: places("right") };
}

const count = (flags: boolean[]) => flags.filter(Boolean).length;
const weightOf = (places: BalancePanPlaces, now: BalancePanNow): Exact => {
  let w = whole(count(now.cube));
  places.blocks.forEach((block, index) => { if (now.block[index] && block.value) w = plus(w, block.value); });
  places.lifts.forEach((lift, index) => { if (now.lift[index]) w = minus(w, lift.value); });
  return now.result ? plus(w, now.result) : w;
};
const loose = (places: BalancePanPlaces, now: BalancePanNow) => !isZero(weightOf(places, now)) || places.blocks.some((_block, index) => now.block[index]) || now.lift.some(Boolean);

/** Takes the last `k` present places off. */
function takeLast(flags: boolean[], k: number): boolean[] {
  const out = [...flags];
  for (let index = out.length - 1; index >= 0 && k > 0; index -= 1) if (out[index]) { out[index] = false; k -= 1; }
  return out;
}
/** Keeps the first `k` present places. */
function keepFirst(flags: boolean[], k: number): boolean[] {
  let kept = 0;
  return flags.map((present) => { if (!present) return false; kept += 1; return kept <= k; });
}

/**
 * A pan divided by `d` (§6, pending item 5 (a)): its boxes to a `d`th (the first kept, the rest leave empty places); its
 * weights to a `d`th, as whole unit weights when they are only unit weights that divide, else one block with the
 * number (5 ÷ 2 = 5/2), every weight's place left empty.
 */
function dividePan(places: BalancePanPlaces, now: BalancePanNow, d: number): BalancePanNow {
  const box = keepFirst(now.box, count(now.box) / d);
  const blocks = now.block.some(Boolean);
  const cubes = count(now.cube);
  if (!blocks && !now.result && cubes % d === 0) {
    // The groups' unit weights and those added to settle a minus number are kept apart when each divides, so a pan of
    // equal groups keeps its first group whole.
    const grouped = now.cube.map((present, index) => present && places.cubes[index]! >= 0);
    const added = now.cube.map((present, index) => present && places.cubes[index]! < 0);
    if (count(grouped) % d === 0 && count(added) % d === 0) {
      const a = keepFirst(grouped, count(grouped) / d), b = keepFirst(added, count(added) / d);
      return { box, cube: a.map((kept, index) => kept || b[index]!), block: now.block, lift: now.lift };
    }
    return { box, cube: keepFirst(now.cube, cubes / d), block: now.block, lift: now.lift };
  }
  const w = weightOf(places, now);
  return { box, cube: now.cube.map(() => false), block: now.block.map(() => false), lift: now.lift.map(() => false), ...(isZero(w) ? {} : { result: over(w, d) }) };
}

/**
 * The same weight `w` taken off a pan (§20, the take step): whole unit weights when the pan holds only those and enough
 * of them (the last ones go, their places drawn empty); otherwise the pan's weights become one block with what is left
 * (5 − 3/2 = 7/2), every weight's place drawn empty, as a division that does not leave whole unit weights is drawn.
 */
function takeWeight(places: BalancePanPlaces, now: BalancePanNow, w: Exact): BalancePanNow {
  const cubes = count(now.cube);
  if (!now.block.some(Boolean) && !now.result && !now.lift.some(Boolean) && w.d === 1 && cubes >= w.n) return { ...now, cube: takeLast(now.cube, w.n) };
  const left = minus(weightOf(places, now), w);
  return { box: now.box, cube: now.cube.map(() => false), block: now.block.map(() => false), lift: now.lift.map(() => false), ...(isZero(left) ? {} : { result: left }) };
}

/** The pan that holds equal groups (2 or more), and their number: the left's when both do. */
function groupedPan(places: Record<BalanceSide, BalancePanPlaces>): { pan: BalanceSide; p: number } | undefined {
  if (places.left.groups >= 2) return { pan: "left", p: places.left.groups };
  if (places.right.groups >= 2) return { pan: "right", p: places.right.groups };
  return undefined;
}

/** The pans as written (§20): the lifting weights on; the weights the settling adds not yet there. */
const fresh = (places: BalancePanPlaces): BalancePanNow => ({
  box: places.boxes.map(() => true), cube: places.cubes.map((group) => group >= 0), block: places.blocks.map((block) => !block.added), lift: places.lifts.map(() => true),
});

/**
 * Whether the groups are divided first (§6, pending item 5 (a); a §17 item): a pan holds p ≥ 2 equal groups, the other
 * pan's boxes divide by p, the boxes left after ÷p differ by at most one (so no second division is needed), and each
 * pan's unit weights divide by p (a pan with numbered blocks has its weights written as one block). Then `divided` is
 * the groups' division, first in the order. Otherwise the groups are taken from as one pan and `divided` is the
 * division by the boxes' count, last: one switch, one division, and the buttons still reach the solution
 * (3(2x + 1) = 21 by −1 three times and ÷6; 3(x + 2) = 20 by −1 six times and ÷3).
 */
export function groupsDivide(args: JsonObject): number | undefined {
  if (drawnQuestion(args) !== "solve" || anyUnknown(args)) return undefined;
  const places = balancePlaces(args);
  const grouped = groupedPan(places);
  if (!grouped) return undefined;
  const { p } = grouped;
  const own = places[grouped.pan], other = grouped.pan === "left" ? places.right : places.left;
  if (other.boxes.length % p !== 0 || Math.abs(own.boxes.length / p - other.boxes.length / p) > 1) return undefined;
  const divides = (pan: BalancePanPlaces) => pan.blocks.length > 0 || pan.cubes.length % p === 0;
  return divides(own) && divides(other) ? p : undefined;
}

/** The division by the boxes' count, if it holds now: one pan n ≥ 2 boxes alone, the other only weights. */
function boxDivision(places: Record<BalanceSide, BalancePanPlaces>, now: Record<BalanceSide, BalancePanNow>): number | undefined {
  for (const [pan, other] of [["left", "right"], ["right", "left"]] as const) {
    const n = count(now[pan].box);
    if (n >= 2 && !loose(places[pan], now[pan]) && count(now[other].box) === 0) return n;
  }
  return undefined;
}

/** The learner's three values as the balance applies them, and the balance they give. */
export interface BalanceState {
  places: Record<BalanceSide, BalancePanPlaces>;
  now: Record<BalanceSide, BalancePanNow>;
  taken_boxes: number;
  taken_units: number;
  divided: boolean;
  /** Whether boxes and unit weights can be taken now (only on solve; with equal groups that divide, after ÷p). */
  takes: boolean;
  /** The groups' division's p, when `divided` is the groups' division. */
  groups?: number;
  /** The program's step drawn (§20) and the steps there are (0 is the pans as written). */
  step: number;
  steps: BalanceStepEntry[];
  /** Whether the weights that settle a minus number are on (its step drawn). */
  added: boolean;
}

/** One of the program's steps (§20): the change, the same on both pans. */
export type BalanceStepOp =
  | { kind: "add"; amount: Exact; text: string }
  | { kind: "divide"; by: number; groups: boolean }
  | { kind: "take_boxes"; k: number }
  | { kind: "take_weight"; w: Exact };
/** A step and the pans after it, on their totals: boxes `a` and known weight `c` each. Entry 0 is the pans as written. */
export interface BalanceStepEntry { op?: BalanceStepOp; left: { a: number; c: Exact }; right: { a: number; c: Exact }; equation: string }

/**
 * The program's steps (§10, §20), worked on the pans' totals in `BALANCE_ORDER`: a minus number settled by adding to both
 * pans, the groups' division, the boxes taken, the weights taken (every weight, numbered blocks too), the division by
 * the boxes' count. One list: the facts write it and the card draws it. Only `solve` with every weight known has steps.
 */
export function balanceStepList(args: JsonObject): BalanceStepEntry[] {
  const letter = letterOf(args);
  const leftArgs = panArgs(args, "left"), rightArgs = panArgs(args, "right");
  const l = totals(leftArgs), r = totals(rightArgs);
  let L = { a: l.a, c: l.c }, R = { a: r.a, c: r.c };
  const entries: BalanceStepEntry[] = [{ left: { ...L }, right: { ...R }, equation: `${panText(leftArgs, letter)} = ${panText(rightArgs, letter)}` }];
  if (drawnQuestion(args) !== "solve" || anyUnknown(args)) return entries;
  const eq = () => `${linearText(L.a, L.c, letter)} = ${linearText(R.a, R.c, letter)}`;
  const push = (op: BalanceStepOp) => entries.push({ op, left: { ...L }, right: { ...R }, equation: eq() });
  const settled = settlement(args);
  if (settled.any) {
    L = { a: L.a, c: plus(L.c, settled.total) };
    R = { a: R.a, c: plus(R.c, settled.total) };
    push({ kind: "add", amount: settled.total, text: settled.text });
  }
  const groups = groupsDivide(args);
  if (groups) {
    L = { a: L.a / groups, c: over(L.c, groups) };
    R = { a: R.a / groups, c: over(R.c, groups) };
    push({ kind: "divide", by: groups, groups: true });
  }
  const boxes = Math.min(L.a, R.a);
  if (boxes > 0) {
    L = { ...L, a: L.a - boxes }; R = { ...R, a: R.a - boxes };
    push({ kind: "take_boxes", k: boxes });
  }
  const weights = cmp(L.c, R.c) <= 0 ? L.c : R.c;
  if (cmp(weights, ZERO) > 0) {
    L = { ...L, c: minus(L.c, weights) }; R = { ...R, c: minus(R.c, weights) };
    push({ kind: "take_weight", w: weights });
  }
  for (const side of ["left", "right"] as const) {
    const mine = side === "left" ? L : R, theirs = side === "left" ? R : L;
    if (mine.a >= 2 && isZero(mine.c) && theirs.a === 0) {
      const n = mine.a;
      if (side === "left") { L = { a: 1, c: L.c }; R = { a: R.a, c: over(R.c, n) }; } else { R = { a: 1, c: R.c }; L = { a: L.a, c: over(L.c, n) }; }
      push({ kind: "divide", by: n, groups: false });
      break;
    }
  }
  return entries;
}

/** A step's change in the facts' words: "divide both pans by 3". */
export function stepOpText(op: BalanceStepOp, letter: string): string {
  if (op.kind === "add") return `add ${op.text} to both pans`;
  if (op.kind === "divide") return `divide both pans by ${op.by}`;
  if (op.kind === "take_boxes") return `take ${boxTerm(op.k, letter)} off both pans`;
  return `take ${exactText(op.w)} off both pans`;
}

/** One step applied to both pans' places. */
function applyStep(places: Record<BalanceSide, BalancePanPlaces>, now: Record<BalanceSide, BalancePanNow>, op: BalanceStepOp): Record<BalanceSide, BalancePanNow> {
  const each = (f: (side: BalanceSide) => BalancePanNow) => ({ left: f("left"), right: f("right") });
  if (op.kind === "add") return each((side) => ({ ...now[side], cube: now[side].cube.map((on, index) => on || places[side].cubes[index]! < 0), block: now[side].block.map((on, index) => on || places[side].blocks[index]!.added === true), lift: now[side].lift.map(() => false) }));
  if (op.kind === "divide") return each((side) => dividePan(places[side], now[side], op.by));
  if (op.kind === "take_boxes") return each((side) => ({ ...now[side], box: takeLast(now[side].box, op.k) }));
  return each((side) => takeWeight(places[side], now[side], op.w));
}

/**
 * The balance drawn from the parameters (§6, §20): the program's steps up to `step`, then the learner's takes and
 * division counted from there, in `BALANCE_ORDER`. Any combination is drawn, a take past what can be taken is applied up
 * to it, and a division that does not hold is not applied. Only `solve` steps, takes or divides; nothing is taken while a
 * lifting weight is on (its step settles it first).
 */
export function balanceState(args: JsonObject): BalanceState {
  const places = balancePlaces(args);
  let now = { left: fresh(places.left), right: fresh(places.right) };
  const solving = drawnQuestion(args) === "solve" && !anyUnknown(args);
  const steps = balanceStepList(args);
  const step = solving ? Math.max(0, Math.min(steps.length - 1, int(args.step))) : 0;
  let added = !places.left.lifts.length && !places.right.lifts.length, groupsDone = false;
  for (const entry of steps.slice(1, step + 1)) {
    now = applyStep(places, now, entry.op!);
    if (entry.op!.kind === "add") added = true;
    if (entry.op!.kind === "divide" && entry.op!.groups) groupsDone = true;
  }
  const groups = groupsDivide(args);
  const wantDivided = solving && args.divided === true;
  let divided = false;
  // The groups' division first: until it is done nothing is taken from equal groups (§6: ÷p first).
  if (groups && wantDivided && added && !groupsDone) { now = { left: dividePan(places.left, now.left, groups), right: dividePan(places.right, now.right, groups) }; divided = true; groupsDone = true; }
  const takes = solving && added && (!groups || groupsDone);
  const boxes = takes ? Math.min(Math.max(0, int(args.taken_boxes)), count(now.left.box), count(now.right.box)) : 0;
  now = { left: { ...now.left, box: takeLast(now.left.box, boxes) }, right: { ...now.right, box: takeLast(now.right.box, boxes) } };
  const units = takes && !now.left.result && !now.right.result ? Math.min(Math.max(0, int(args.taken_units)), count(now.left.cube), count(now.right.cube)) : 0;
  now = { left: { ...now.left, cube: takeLast(now.left.cube, units) }, right: { ...now.right, cube: takeLast(now.right.cube, units) } };
  if (!groups && wantDivided && added) {
    const n = boxDivision(places, now);
    if (n) { now = { left: dividePan(places.left, now.left, n), right: dividePan(places.right, now.right, n) }; divided = true; }
  }
  return { places, now, taken_boxes: boxes, taken_units: units, divided, takes, ...(groups ? { groups } : {}), step, steps, added };
}

/** What can be pressed now (§6): each button only when it is legal on both pans, only on `solve`. */
export interface BalanceTaps { units: boolean; boxes: boolean; divide?: number }

/**
 * The most of a take the learner can reach from here: what is taken now and what both pans still hold. After the
 * division by the boxes' count one pan holds one box alone and the other none, so nothing more can be taken.
 */
function reach(args: JsonObject, name: "taken_boxes" | "taken_units"): number {
  const state = balanceState(args);
  if (!state.takes) return 0;
  const kind = name === "taken_boxes" ? "box" : "cube";
  return state[name] + Math.min(count(state.now.left[kind]), count(state.now.right[kind]));
}

export function balanceTaps(args: JsonObject): BalanceTaps | undefined {
  if (drawnQuestion(args) !== "solve") return undefined;
  const state = balanceState(args);
  const settledArgs = { ...args, taken_boxes: state.taken_boxes, taken_units: state.taken_units, divided: state.divided };
  const divide = state.divided ? undefined : divisor({ ...settledArgs, divided: true });
  return { units: reach(settledArgs, "taken_units") > state.taken_units, boxes: reach(settledArgs, "taken_boxes") > state.taken_boxes, ...(divide ? { divide } : {}) };
}
/** The number a division divides by, when it holds with these values. */
function divisor(args: JsonObject): number | undefined {
  const state = balanceState(args);
  if (!state.divided) return undefined;
  if (state.groups) return state.groups;
  // The count before the division: the boxes the pan held after the takes.
  const before = balanceState({ ...args, divided: false });
  return boxDivision(before.places, before.now);
}

// --- Weights and the tilt ---

/** A pan's weight now at a box's weight `x`. */
function massAt(state: BalanceState, pan: BalanceSide, x: Exact): Exact {
  return plus(mul(whole(count(state.now[pan].box)), x), weightOf(state.places[pan], state.now[pan]));
}

/** The learner's value as the exact number the slider stops on (its steps are 1/denominator of the solution). */
export function valueExact(args: JsonObject, frame: JsonObject): Exact {
  const value = typeof args.value === "number" && Number.isFinite(args.value) ? Math.max(0, args.value) : 0;
  const den = Math.max(1, int(frame.value_den, 1));
  return exact(Math.round(value * den), den);
}

export type BalanceRelation = "level" | "left" | "right" | "unknown";

/** Whether the learner (or a lesson) has given the box a weight (§20): until then the card is in its demonstration state. */
export const valueSet = (args: JsonObject) => typeof args.value === "number" && Number.isFinite(args.value);

/**
 * Which pan is heavier: the numbers when every block has one; else what the question says (`heavier`), else unknown.
 * Demonstration state (§20, option C): on missing and solve with a box on a pan and no weight given to it, the beam shows
 * what holds for every allowed weight: level when a weight of 0 or more levels the pans (every step keeps the solution),
 * else heavier on the side heavier at every weight from 0. A compare is drawn at the weight 0 as before.
 */
function relationOf(args: JsonObject, state: BalanceState, x: Exact | undefined): { relation: BalanceRelation; diff: number } {
  if (anyUnknown(args)) {
    const said = args.heavier;
    return said === "left" || said === "right" ? { relation: said, diff: said === "left" ? 1 : -1 } : { relation: said === "level" ? "level" : "unknown", diff: 0 };
  }
  const boxesOn = count(state.now.left.box) + count(state.now.right.box) > 0;
  if (x === undefined && boxesOn && drawnQuestion(args) !== "compare") {
    const solution = balanceSolution(args);
    if (solution.kind === "value" || solution.kind === "all") return { relation: "level", diff: 0 };
    x = ZERO;
  }
  x ??= ZERO;
  const left = massAt(state, "left", x), right = massAt(state, "right", x);
  const sign = cmp(left, right);
  return { relation: sign > 0 ? "left" : sign < 0 ? "right" : "level", diff: valueOf(minus(left, right)) / Math.max(1, (valueOf(left) + valueOf(right)) / 2) };
}

/** The beam's tilt as a share of its largest angle, + when the left pan is down: never 0 unless level, never past 1. */
function tiltOf(relation: BalanceRelation, diff: number, told: boolean): number {
  if (relation === "level" || relation === "unknown") return 0;
  const size = told ? 0.6 : Math.min(1, Math.max(0.2, Math.abs(diff)));
  return relation === "left" ? size : -size;
}

// --- The picture ---

export interface BalancePicture {
  picture: "balance";
  question: BalanceQuestion;
  letter: BalanceLetter;
  boxLabel?: string;
  unit?: string;
  pans: [BalancePanPicture, BalancePanPicture];
  /** −1 to 1: a share of the largest angle, + when the left pan is down. */
  tilt: number;
  /** The answer's row: which pan is heavier (`compare`), or the box's value; hidden while `reveal` is off. */
  answer: { relation?: BalanceRelation; solution?: BalanceSolutionText; hidden: boolean };
  /** `solve`: the buttons' row (always kept) and the buttons that are legal now. */
  taps?: BalanceTaps;
  /** `solve`: the step's row (always kept, §20). */
  step?: BalanceStepPicture;
  label?: string;
}
export interface BalanceStepPicture {
  index: number;
  count: number;
  equation: string;
  op?: { kind: "add" | "take"; text: string } | { kind: "divide"; n: number };
}
export interface BalancePanPicture {
  groups: number;
  boxes: Array<{ group: number; present: boolean }>;
  /** `pending`: added by the settling step, not drawn before it (its place kept). */
  cubes: Array<{ group: number; present: boolean; pending?: boolean }>;
  /** `added`: put on to settle a minus block on the other pan (drawn a shade darker, as added unit weights). */
  blocks: Array<{ text?: string; label?: string; added?: boolean; present: boolean; pending?: boolean }>;
  /** Lifting weights (§20): a minus number as written, each with its size; gone once its step adds the same to both pans. */
  lifts?: Array<{ group: number; text: string; label?: string; present: boolean }>;
  /** Room kept for the one block a division may leave (`solve`), and that block's number now. */
  room: boolean;
  result?: string;
}
/** The solution's row, language-free: `value` writes "x = 5/2"; the others are the view's words. */
export interface BalanceSolutionText { kind: BalanceSolution["kind"]; text?: string }

export function solutionTextOf(solution: BalanceSolution, letter: string, unit?: string): BalanceSolutionText {
  if (solution.kind === "value" || solution.kind === "below") return { kind: solution.kind, text: `${letter} = ${exactText(solution.value)}${unit ? ` ${unit}` : ""}` };
  return { kind: solution.kind };
}

export function deriveBalance(args: JsonObject, frame: JsonObject): BalancePicture {
  const question = drawnQuestion(args);
  const letter = letterOf(args);
  const unit = unitTextOf(args);
  const state = balanceState(args);
  const x = valueSet(args) ? valueExact(args, frame) : undefined;
  const { relation, diff } = relationOf(args, state, x);
  const reveal = args.reveal !== false;
  const pan = (name: BalanceSide): BalancePanPicture => {
    const places = state.places[name], now = state.now[name];
    return {
      groups: places.groups,
      boxes: places.boxes.map((group, index) => ({ group, present: now.box[index]! })),
      // A weight the settling adds is not drawn before its step (§20): its place is kept, so the card never moves.
      cubes: places.cubes.map((group, index) => ({ group, present: now.cube[index]!, ...(group < 0 && !state.added ? { pending: true } : {}) })),
      blocks: places.blocks.map((block, index) => ({ ...(block.text ? { text: block.text } : {}), ...(block.label ? { label: block.label } : {}), ...(block.added ? { added: true } : {}), present: now.block[index]!, ...(block.added && !state.added ? { pending: true } : {}) })),
      ...(places.lifts.length ? { lifts: places.lifts.map((lift, index) => ({ group: lift.group, text: lift.text, ...(lift.label ? { label: lift.label } : {}), present: now.lift[index]! })) } : {}),
      room: question === "solve",
      ...(now.result ? { result: exactText(now.result) } : {}),
    };
  };
  const taps = balanceTaps(args);
  return {
    picture: "balance", question, letter,
    ...(typeof args.box_label === "string" && args.box_label.trim() ? { boxLabel: args.box_label.trim() } : {}),
    ...(unit ? { unit } : {}),
    pans: [pan("left"), pan("right")],
    tilt: tiltOf(relation, diff, anyUnknown(args)),
    answer: question === "compare" ? { relation, hidden: !reveal } : { solution: solutionTextOf(balanceSolution(args), letter, unit), hidden: !reveal },
    ...(taps ? { taps } : {}),
    ...(question === "solve" ? { step: stepPicture(state, letter) } : {}),
    ...(typeof args.title === "string" ? { label: args.title } : {}),
  };
}

/** The step's row (§20): which step is drawn, its change in the card's words (the view localizes it), the pans after it. */
function stepPicture(state: BalanceState, letter: string): BalanceStepPicture {
  const entry = state.steps[state.step]!;
  const op = entry.op;
  return {
    index: state.step, count: state.steps.length - 1, equation: entry.equation,
    ...(op ? { op: op.kind === "add" ? { kind: "add", text: op.text } : op.kind === "divide" ? { kind: "divide", n: op.by } : op.kind === "take_boxes" ? { kind: "take", text: boxTerm(op.k, letter) } : { kind: "take", text: exactText(op.w) } } : {}),
  };
}

// --- Reading the numbers written as text ---

const HOW_TO = "write the number as the question writes it, such as 50, 2.5 or 1/2 (its unit goes in 'unit')";

/** A block's number as written (§2): a number as 0039 §2 reads it, a unit after it allowed (50 g, 2 kg, 50克). */
function readBlock(raw: string): { value: Exact; unit: string } | { problem: string } {
  let read = readWrittenNumber(raw);
  if ("problem" in read) {
    const bare = raw.trim().replace(/\s*[A-Za-z一-鿿]+\.?$/u, "");
    if (bare !== raw.trim() && bare) read = readWrittenNumber(bare);
  }
  if ("problem" in read) return { problem: `"${raw}" is not a number as written: ${HOW_TO}` };
  return { value: read.value, unit: read.unit.text };
}

/**
 * Whether a pan holds anything (owner 2026-12-12, 0042 §18): a box, a unit weight (a minus one too), or a block with its
 * number (0 too) or its name. Read after empty optional texts are left out, so `[]`, `[{}]` and a name of spaces hold
 * nothing.
 */
function panHolds(args: JsonObject, pan: string): boolean {
  if (Number(args[`${pan}_boxes`] ?? 0) >= 1 || Number(args[`${pan}_units`] ?? 0) !== 0) return true;
  const blocks = Array.isArray(args[`${pan}_blocks`]) ? args[`${pan}_blocks`] as JsonObject[] : [];
  return blocks.some((row) => (typeof row.value === "string" && row.value.trim() !== "") || typeof row.value === "number"
    || (typeof row.label === "string" && row.label.trim() !== ""));
}

function read(args: JsonObject, fail: (path: string, message: string) => never, at: string): JsonObject {
  // A comparison of two empty pans is no question (owner 2026-12-12, (a)): refused, never drawn as 0 = 0. An equation
  // that comes to 0 = 0 by its steps is not this: only the pans as written are read.
  if (args.question === "compare" && !SIDES.some((pan) => panHolds(args, pan))) {
    fail(at, "'question' is compare: the left or right pan holds a box, a unit weight, or a block with its number or name");
  }
  const out: JsonObject = { ...args };
  for (const pan of SIDES) {
    const key = `${pan}_blocks`;
    if (!Array.isArray(args[key])) continue;
    out[key] = (args[key] as JsonObject[]).map((row, index) => {
      if (typeof row.value !== "string") return row;
      const value = readBlock(row.value);
      if ("problem" in value) fail(`${at}/${key}/${index}/value`, `'value' is ${value.problem}`);
      const ok = value as { value: Exact; unit: string };
      return { ...row, value: valueOf(ok.value), written_unit: ok.unit };
    });
  }
  return out;
}

function writtenText(args: JsonObject, path: string): string | undefined {
  const [name, rowName, field] = path.split(".");
  if (field !== "value" || (name !== "left_blocks" && name !== "right_blocks")) return undefined;
  const row = (Array.isArray(args[name]) ? args[name] as JsonObject[] : []).find((each) => each.name === rowName);
  return row ? blockOf(row).text?.replace(/−/gu, "-") : undefined;
}

// --- The frame and its records ---

/**
 * The frame (§7): the value slider's top and step, from the lesson's values only (the solution and 10, the larger, and
 * 2 more; a step of 1/the solution's denominator). The pans' places are the lesson's hidden values, so nothing the
 * learner does changes the card's size. Records belong to the lesson's values, once.
 */
function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const before = previous ?? {};
  const records: SettleRecord[] = [];
  const solution = balanceSolution(own);
  const den = solution.kind === "value" ? solution.value.d : 1;
  const top = solution.kind === "value" ? ceilOf(solution.value) : 0;
  let max = Math.max(top, 10) + 2;
  if (typeof before.value_max === "number") max = Math.max(before.value_max, max);
  // A later lesson set only widens the slider: its steps stop on every solution the lesson has shown.
  const frame: JsonObject = { value_max: max, value_den: typeof before.value_den === "number" ? lcmOf(before.value_den, den) : den };
  const note = (flag: string, record: SettleRecord) => { frame[flag] = true; if (before[flag] !== true) records.push(record); };
  const question = questionOf(own);
  const left = panArgs(own, "left"), right = panArgs(own, "right");
  // A minus number is drawn as written (§20, a lifting weight) and settled by a step, so nothing is settled at draw.
  if (question === "missing" && totalBoxes(own) > 1) note("several", { field: "question", from: { boxes: totalBoxes(own) }, to: { boxes: totalBoxes(own) }, reason: "more than one box: the answer is one box's value" });
  const unknown = anyUnknown(own);
  const heavier = typeof own.heavier === "string" ? own.heavier : undefined;
  if (unknown) {
    if (heavier === undefined) note("unknown", { field: "heavier", from: { heavier: null }, to: { heavier: "level" }, reason: "a block has no number and the question does not say which pan is heavier: drawn level, written ?" });
    if (drawnQuestion(own) !== "compare") note("unknown_value", { field: "question", from: { question }, to: { solution: "unknown" }, reason: "a block has no number: the box's value cannot be worked out" });
  } else if (heavier !== undefined) {
    if (totalBoxes(own) > 0) note("heavier_unused", { field: "heavier", from: { heavier }, to: { heavier: null }, reason: "every weight has a number: the box's value decides which pan is heavier" });
    else {
      const sign = cmp(totals(left).c, totals(right).c);
      const numbers = sign > 0 ? "left" : sign < 0 ? "right" : "level";
      if (numbers !== heavier) note("heavier", { field: "heavier", from: { heavier }, to: { heavier: numbers }, reason: `the numbers say ${numbers === "level" ? "the pans are level" : `the ${numbers} pan is heavier`}: the numbers decide` });
    }
  }
  return { frame, records };
}
const gcdOf = (a: number, b: number): number => (b ? gcdOf(b, a % b) : Math.abs(a) || 1);
const lcmOf = (a: number, b: number) => (a / gcdOf(a, b)) * b;

// --- The learner's limits, taps and dependents ---

function limits(args: JsonObject, frame: JsonObject, address: ParameterAddress): ParameterLimits | undefined {
  const name = address.parameter.name;
  if (name === "reveal") return { type: "boolean" };
  if (name === "step") {
    // The program's steps of this solve (§20): 0 to the last; none, no control.
    const last = balanceStepList(args).length - 1;
    return drawnQuestion(args) === "solve" && last > 0 ? { type: "integer", min: 0, max: last } : undefined;
  }
  if (name === "value") {
    // Only with a box to weigh; up to the frame's top, in steps that stop exactly on the solution (§6, §8).
    if (totalBoxes(args) === 0) return undefined;
    const den = Math.max(1, int(frame.value_den, 1));
    const max = typeof frame.value_max === "number" ? frame.value_max : 12;
    return { type: "number", min: 0, max, step: 1 / den };
  }
  // The three solving controls are fixed for the lesson (§17 item 34): present and ranged from the written equation
  // alone, greyed (`disabled`) while they cannot be used now, never hidden, so the card keeps its size.
  const lesson = lessonReach(args);
  if (name === "taken_boxes" || name === "taken_units") {
    const most = name === "taken_boxes" ? lesson.boxes : lesson.units;
    return most > 0 ? { type: "integer", min: 0, max: most, disabled: !(reach(args, name) > 0) } : undefined;
  }
  if (name === "divided") {
    if (!lesson.divides) return undefined;
    const state = balanceState(args);
    const now = state.divided || divisor({ ...args, taken_boxes: state.taken_boxes, taken_units: state.taken_units, divided: true }) !== undefined;
    return { type: "boolean", disabled: !now };
  }
  return undefined;
}

/**
 * The most each solving control can ever reach in this equation's solve, from the written arguments alone (the
 * learner's three values cleared): the solve walked in `BALANCE_ORDER` with every take as large as it goes, which no
 * other order beats (each take is clamped by what both pans hold; a partial take only leaves more on the pans).
 */
function lessonReach(args: JsonObject): { boxes: number; units: number; divides: boolean } {
  if (drawnQuestion(args) !== "solve" || anyUnknown(args)) return { boxes: 0, units: 0, divides: false };
  // The most the learner reaches from any of the program's steps (§20: the Steps control draws each), so the controls'
  // ranges stay the same through the lesson whatever step is drawn.
  const out = { boxes: 0, units: 0, divides: false };
  const last = balanceStepList(args).length - 1;
  for (let step = 0; step <= last; step += 1) {
    let walk: JsonObject = { ...args, step, taken_boxes: 0, taken_units: 0, divided: false };
    const state = balanceState(walk);
    const groupsLeft = state.groups !== undefined && !state.steps.slice(1, step + 1).some((entry) => entry.op?.kind === "divide" && entry.op.groups);
    if (groupsLeft && state.added) walk = { ...walk, divided: true };
    const boxes = reach(walk, "taken_boxes");
    walk = { ...walk, taken_boxes: boxes };
    const units = reach(walk, "taken_units");
    walk = { ...walk, taken_units: units };
    out.boxes = Math.max(out.boxes, boxes);
    out.units = Math.max(out.units, units);
    out.divides ||= (groupsLeft && state.added) || divisor({ ...walk, divided: true }) !== undefined;
  }
  return out;
}

/** A button under the pans (§6, pending item 4): the same change its control makes, only when it is legal now. */
function tap(args: JsonObject, _frame: JsonObject, piece: { kind: string; place: number }) {
  const taps = balanceTaps(args);
  if (!taps) return undefined;
  const state = balanceState(args);
  if (piece.kind === "units" && taps.units) return { path: "taken_units", value: state.taken_units + 1 };
  if (piece.kind === "boxes" && taps.boxes) return { path: "taken_boxes", value: state.taken_boxes + 1 };
  if (piece.kind === "divide" && taps.divide) return { path: "divided", value: true };
  return undefined;
}

/**
 * The values that follow (§6): after any change, each of the learner's three values is brought to what the balance
 * applies (a take past what can be taken comes down; a division that no longer holds is undone), recorded.
 */
function dependents(args: JsonObject, changed: string | undefined): { args: JsonObject; records: SettleRecord[] } {
  const out: JsonObject = { ...args };
  const records: SettleRecord[] = [];
  // A step past this solve's last is drawn as the last (§20, as the number line's `shown`).
  const last = balanceStepList(args).length - 1;
  if (int(args.step) > last) {
    out.step = last;
    records.push({ field: "step", from: { step: int(args.step) }, to: { step: last }, reason: `this solve has ${last} step${last === 1 ? "" : "s"}: the last is drawn` });
  }
  // A change of step, by the lesson or the learner's Steps control, shows the program's demonstration (§20): the learner's
  // trial weight and takes, counted from the step drawn before, are cleared (one rule, so both behave alike).
  if (changed === "step") {
    if (valueSet(out)) { records.push({ field: "value", from: { value: out.value as number }, to: { value: null }, reason: "a step shows the demonstration: the box's trial weight is cleared" }); delete out.value; }
    for (const name of ["taken_boxes", "taken_units"] as const) if (int(out[name])) { records.push({ field: name, from: { [name]: int(out[name]) }, to: { [name]: 0 }, reason: "a step shows the demonstration: the learner's takes are cleared" }); out[name] = 0; }
    if (out.divided === true) { records.push({ field: "divided", from: { divided: true }, to: { divided: false }, reason: "a step shows the demonstration: the learner's division is cleared" }); out.divided = false; }
  }
  const state = balanceState(out);
  const held = { taken_boxes: int(out.taken_boxes), taken_units: int(out.taken_units), divided: out.divided === true };
  for (const name of ["taken_boxes", "taken_units"] as const) {
    if (held[name] === state[name]) continue;
    out[name] = state[name];
    records.push({ field: name, from: { [name]: held[name] }, to: { [name]: state[name] }, reason: `only ${state[name]} can be taken off both pans ${changed === undefined ? "here" : "now"}` });
  }
  if (held.divided && !state.divided) {
    out.divided = false;
    records.push({ field: "divided", from: { divided: true }, to: { divided: false }, reason: "the division no longer holds: undone" });
  }
  return { args: records.length ? out : args, records };
}

// --- Facts ---

/** How a relation reads in the facts (§10): the pans with =, < or >. */
const SIGNS: Record<"level" | "left" | "right", string> = { level: "=", left: ">", right: "<" };

/** compare with boxes: where the pans level and which is heavier on each side of it. */
function dependsText(args: JsonObject, letter: string): string {
  const solution = balanceSolution(args);
  const left = totals(panArgs(args, "left")), right = totals(panArgs(args, "right"));
  const a = left.a - right.a;
  const grows = a > 0 ? "left" : "right", shrinks = a > 0 ? "right" : "left";
  if (solution.kind === "all") return `level for every value of ${letter}`;
  if (solution.kind === "none") return `the ${cmp(left.c, right.c) > 0 ? "left" : "right"} pan is heavier for every value of ${letter}`;
  if (solution.kind === "below") return `the ${grows} pan is heavier for every value of ${letter} from 0 (they level only at ${letter} = ${exactText(solution.value)})`;
  if (solution.kind === "value") return `level when ${letter} = ${exactText(solution.value)}; the ${grows} pan is heavier above it and the ${shrinks} pan below it`;
  return "not known";
}

/** The solution in the facts (§10), from the same writer as the card's row. */
export function solutionFactText(solution: BalanceSolution, letter: string, unit?: string): string {
  const card = solutionTextOf(solution, letter, unit);
  if (solution.kind === "value") return card.text!;
  if (solution.kind === "below") return `no box weight levels the pans: ${card.text}`;
  if (solution.kind === "none") return `no solution: no value of ${letter} levels the pans`;
  if (solution.kind === "all") return `every value of ${letter} levels the pans`;
  return "not known: a block has no number";
}

/** The legal steps (§10) as the facts write them, from the program's one list (§20): the pans as written, then each step. */
export function balanceSteps(args: JsonObject): string[] {
  const letter = letterOf(args);
  return balanceStepList(args).map((entry) => (entry.op ? `${stepOpText(entry.op, letter)}: ${entry.equation}` : entry.equation));
}

function facts(args: JsonObject, _frame: JsonObject): ComponentFact[] {
  const letter = letterOf(args);
  const unit = unitTextOf(args);
  const question = drawnQuestion(args);
  const leftArgs = panArgs(args, "left"), rightArgs = panArgs(args, "right");
  const unitNote = unit ? ` (numbers in ${unit})` : "";
  const out: ComponentFact[] = [
    { name: "left", value: panText(leftArgs, letter), text: panText(leftArgs, letter), meaning: `what the left pan holds${unitNote}` },
    { name: "right", value: panText(rightArgs, letter), text: panText(rightArgs, letter), meaning: `what the right pan holds${unitNote}` },
  ];
  const expanded = [leftArgs, rightArgs].filter((pan) => pan.groups >= 2 && (pan.boxes || pan.units)).map((pan) => {
    const t = totals({ ...pan, blocks: pan.blocks.filter((block) => block.value) });
    return `${panText(pan, letter)} = ${linearText(t.a, t.c, letter)}`;
  });
  if (expanded.length) out.push({ name: "expanded", value: expanded.join("; "), text: expanded.join("; "), meaning: "a pan of equal groups written out: the boxes and unit weights are in each group" });
  if (question === "compare") {
    if (anyUnknown(args)) {
      const said = args.heavier;
      const text = said === "left" || said === "right" ? `the ${said} pan is heavier` : said === "level" ? "the pans are level" : "not known which pan is heavier";
      out.push({ name: "relation", value: said === "left" ? ">" : said === "right" ? "<" : said === "level" ? "=" : "unknown", text, meaning: "how the pans compare, as the question says (a thing has no number)" });
    } else if (totalBoxes(args) > 0) {
      const text = dependsText(args, letter);
      out.push({ name: "relation", value: "depends", text, meaning: `how the pans compare: it depends on the weight of ${letter}` });
      const solution = balanceSolution(args);
      out.push({ name: "solution", value: solution.kind === "value" || solution.kind === "below" ? exactText(solution.value) : solution.kind, text: solutionFactText(solution, letter, unit), meaning: `the value of ${letter} that levels the pans` });
    } else {
      const l = totals(leftArgs).c, r = totals(rightArgs).c;
      const sign = cmp(l, r);
      const relation = sign > 0 ? "left" : sign < 0 ? "right" : "level";
      const text = `${panText(leftArgs, letter)} ${SIGNS[relation]} ${panText(rightArgs, letter)}`;
      out.push({ name: "relation", value: SIGNS[relation], text, meaning: `how the pans compare (${exactText(l)} and ${exactText(r)}): = level, > the left pan heavier, < the right pan heavier` });
    }
    return out;
  }
  const solution = balanceSolution(args);
  out.push({ name: "solution", value: solution.kind === "value" || solution.kind === "below" ? exactText(solution.value) : solution.kind, text: solutionFactText(solution, letter, unit), meaning: question === "missing" ? `the value of one box (${letter}) that levels the pans` : `the solution: the value of ${letter} that levels the pans` });
  if (question === "solve" && solution.kind !== "unknown") {
    const state = balanceState(args);
    const text = balanceSteps(args).map((step, k) => `step ${k}: ${step}`).join("; ");
    out.push({ name: "steps", value: text, text, meaning: "the program's steps, each the same on both pans, from the equation as written: step draws the first ones (0: the pans as written), and the card writes the step it draws" });
    const now = `step ${state.step} of ${state.steps.length - 1}`;
    out.push({ name: "step", value: state.step, text: now, meaning: "the step the card draws now" });
  }
  return out;
}

// --- The controls' values ---

/** "x = 3", "−3", "−2x" (§14): the learner's value, never ?. */
function valueText(args: JsonObject, frame: JsonObject, address: ParameterAddress, value: unknown): string | undefined {
  const letter = letterOf(args);
  const name = address.parameter.name;
  // Not yet given a weight (§20): "x = ?" on missing and solve; a compare is drawn at 0 as before.
  // The control passes its slider's place (0) for a value not set: the card's own value decides (only the control reads this).
  if (name === "value") return !valueSet(args) && drawnQuestion(args) !== "compare" ? `${letter} = ?` : `${letter} = ${exactText(valueExact({ ...args, value: typeof value === "number" ? value : 0 }, frame))}`;
  if (name === "step") { const k = int(value); return `${k} / ${balanceStepList(args).length - 1}`; }
  if (name === "taken_units") { const k = int(value); return k ? `−${k}` : "0"; }
  if (name === "taken_boxes") { const k = int(value); return k ? `−${boxTerm(k, letter)}` : "0"; }
  return undefined;
}

/** The words of the controls (§15), by the letter: the source text the runtime localizes. */
const LETTER_LABELS: Record<string, string> = Object.fromEntries(BALANCE_LETTERS.flatMap((letter) => [
  [`value?letter=${letter}`, `${letter} 的值`],
]));
const LETTER_TAKE_LABELS: Record<string, string> = Object.fromEntries(BALANCE_LETTERS.map((letter) => [`taken_boxes?letter=${letter}`, `两边减去 ${letter}`]));

export const BALANCE_COMPONENT: ComponentDefinition = {
  id: BALANCE_COMPONENT_ID,
  major: 1,
  feature: BALANCE_COMPONENT_FEATURE,
  plugin: { id: "math", version: BALANCE_PLUGIN_VERSION },
  meaning: "a pan balance with unknown boxes, unit weights and numbered blocks on each pan: whether it is level or which pan is heavier, the box's value that levels it, and an equation solved by the same step on both pans",
  signature: SIGNATURE,
  // A letter's words first (componentParameterLabel takes the first that holds); with no letter written, missing's □.
  labels: {
    ...LETTER_LABELS, "value?question=missing": "□ 的值", value: "x 的值",
    ...LETTER_TAKE_LABELS, taken_boxes: "两边减去 x",
    taken_units: "两边减去", divided: "两边同除", step: "步骤", reveal: "写出答案",
  },
  valid: () => true,
  dependents,
  settle,
  limits,
  derive: (args, frame) => deriveBalance(args, frame) as unknown as JsonObject,
  written: { read, text: writtenText },
  facts,
  tap,
  valueText,
  // Only solve has steps that write the solution. The runtime keeps the previous step's lock during the animation.
  withholds(args) {
    if (args.reveal !== false || questionOf(args) !== "solve") return undefined;
    return int(args.step) < balanceStepList(args).length - 1 ? [] : undefined;
  },
};
