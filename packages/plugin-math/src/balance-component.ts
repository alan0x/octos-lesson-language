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

const QUESTIONS = ["compare", "missing", "solve"] as const;
export type BalanceQuestion = typeof QUESTIONS[number];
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
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_unused, index) => from + index);
const BOX_VALUES = Object.freeze(range(0, BALANCE_LIMITS.boxes));
const GROUP_VALUES = Object.freeze(range(1, BALANCE_LIMITS.groups));

/**
 * The canonical order the drawn balance is worked out in, whatever order the learner pressed the buttons (decision 0042
 * §6; a §17 item): the lesson's pans, a minus number of unit weights settled by adding to both pans, then the groups'
 * division (when a pan holds equal groups that divide), then the boxes taken, then the unit weights taken, then the
 * division by the boxes' count (when no pan holds groups that divide).
 */
export const BALANCE_ORDER = ["settle negative units", "divide the groups", "take boxes", "take unit weights", "divide by the boxes' count"] as const;

function panParameters(pan: BalanceSide): ComponentParameter[] {
  return [
    { name: `${pan}_boxes`, meaning: `how many boxes (the unknown, all the same weight) on the ${pan} pan, in each group; 0 when it holds none`, type: "integer", required: true, default: 0, allowed: { values: BOX_VALUES }, access: "hidden" },
    { name: `${pan}_units`, meaning: `how many unit weights (each weighs 1) on the ${pan} pan, in each group; a subtraction in the equation is a minus number (x − 3: −3); 0 when it holds none`, type: "integer", required: true, default: 0, allowed: { min: -BALANCE_LIMITS.units, max: BALANCE_LIMITS.units }, access: "hidden" },
    {
      name: `${pan}_blocks`, meaning: `weights or things on the ${pan} pan with their own number, outside the groups: each its number as the question writes it (50, 2.5, 1/2); each thing the question puts on this pan is one block with its name in label (a bag of rice), and its value only when the question gives its weight`, type: "rows", required: false, allowed: { min_rows: 0, max_rows: BALANCE_LIMITS.blocks }, access: "hidden",
      rows: { fields: [
        { name: "value", meaning: "its weight, as the question writes it (50, 2.5, 1/2, 1 3/4); a subtraction in the equation is a minus number (2x − 1.5: −1.5); left out when the question does not give it", type: "exact", required: false, allowed: { min: -BALANCE_LIMITS.block, max: BALANCE_LIMITS.block }, access: "hidden" },
        { name: "label", meaning: "what it is (apple, a bag of rice)", type: "text", required: false, allowed: { max_length: 24 }, access: "hidden" },
        // The program's (a §17 item, as the number line's points): the unit the number was written on, so 0.5 stays 0.5
        // and 1/2 stays 1/2 on the card.
        { name: "written_unit", meaning: "the program's: the unit the number is written on (1/2 on halves, 2.50 on hundredths)", type: "choice", required: false, default: "1", allowed: { choices: NUMBER_LINE_UNITS }, access: "hidden", program: true },
      ] },
    },
    { name: `${pan}_groups`, meaning: `how many equal groups the ${pan} pan holds (3 for 3(x + 2)); the boxes and unit weights are those in each group; 1 when it holds no equal groups`, type: "integer", required: true, default: 1, allowed: { values: GROUP_VALUES }, access: "hidden" },
  ];
}

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "question", meaning: "what the question asks: compare (whether the pans are level, or which is heavier: is the equation true), missing (one box on a pan, its value asked: 3 + 4 = □ + 2) or solve (an equation in one letter: its solution, by the same step on both pans)", type: "choice", required: true, allowed: { choices: QUESTIONS }, access: "hidden",
    // Owner 2026-12-12 (after the 2B-7a schema probe): missing and solve have a box on at least one pan. Coach writes it
    // as three schema branches that never overlap; core refuses a call that breaks it (never drawn as compare).
    at_least_one: { values: ["missing", "solve"], parameters: ["left_boxes", "right_boxes"] } },
  ...panParameters("left"),
  ...panParameters("right"),
  { name: "letter", meaning: "the letter written on every box: x, y, n, a, □ or ?; when left out, □ for missing and x otherwise", type: "choice", required: false, allowed: { choices: BALANCE_LETTERS }, access: "hidden" },
  { name: "box_label", meaning: "what one box stands for, when the question names it (a pineapple)", type: "text", required: false, allowed: { max_length: 24 }, access: "hidden" },
  { name: "unit", meaning: "the unit after every number (g, kg)", type: "text", required: false, allowed: { max_length: 12 }, access: "hidden" },
  { name: "heavier", meaning: "which pan the question says is heavier (left, right or level), when things have no number; it states how the pans compare, and the things themselves are still written in each pan's blocks", type: "choice", required: false, allowed: { choices: HEAVIER }, access: "hidden" },
  // The program's (§6, §0.3): the learner's controls and the buttons under the pans; never written by the model.
  { name: "value", meaning: "the program's: the weight the learner tries for one box, a guess at the unknown: every box on both pans weighs it and the beam tips or levels by the weights; it puts nothing on or off a pan and is not a step of the solution (a minus number is already settled by the program)", type: "number", required: false, default: 0, allowed: { min: 0, max: 1_000_000 }, access: "adjustable", program: true },
  { name: "taken_boxes", meaning: "the program's: how many boxes are taken off both pans, the same number off each, counted from the start (solve only; when the program divides equal groups first, see divided, nothing is taken until divided is on)", type: "integer", required: false, default: 0, allowed: { min: 0, max: BALANCE_LIMITS.boxes * BALANCE_LIMITS.groups }, access: "adjustable", program: true },
  { name: "taken_units", meaning: "the program's: how many unit weights are taken off both pans, the same number off each, counted from the start (solve only; when the program divides equal groups first, see divided, nothing is taken until divided is on)", type: "integer", required: false, default: 0, allowed: { min: 0, max: 2 * BALANCE_LIMITS.units * BALANCE_LIMITS.groups }, access: "adjustable", program: true },
  { name: "divided", meaning: "the program's: when on, both pans are divided by the same number, which the program chooses. Equal groups are divided first, by their number, when the other pan's boxes divide by it, each pan's unit weights divide by it (a pan with a numbered weight always counts as dividing), and the pans then differ by at most one box (4(x + 1) = 12 becomes x + 1 = 3); nothing is taken before that. Otherwise the takes come first and the division last, by the number of boxes left alone on one pan (3(x + 2) = 20: 6 unit weights off each, then 3x = 14 becomes x = 14/3). A division that does not hold yet is not made", type: "boolean", required: false, default: false, access: "adjustable", program: true },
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
export const questionOf = (args: JsonObject): BalanceQuestion => ((QUESTIONS as readonly string[]).includes(String(args.question)) ? args.question as BalanceQuestion : "compare");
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
}

/** What is on the places now. */
export interface BalancePanNow {
  box: boolean[];
  cube: boolean[];
  block: boolean[];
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
    return { groups: lesson.groups, boxes, cubes, blocks: [...lesson.blocks.filter((block) => !isMinus(block)), ...moved[pan]] };
  };
  return { left: places("left"), right: places("right") };
}

const count = (flags: boolean[]) => flags.filter(Boolean).length;
const weightOf = (places: BalancePanPlaces, now: BalancePanNow): Exact => {
  let w = whole(count(now.cube));
  places.blocks.forEach((block, index) => { if (now.block[index] && block.value) w = plus(w, block.value); });
  return now.result ? plus(w, now.result) : w;
};
const loose = (places: BalancePanPlaces, now: BalancePanNow) => !isZero(weightOf(places, now)) || places.blocks.some((_block, index) => now.block[index]);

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
      return { box, cube: a.map((kept, index) => kept || b[index]!), block: now.block };
    }
    return { box, cube: keepFirst(now.cube, cubes / d), block: now.block };
  }
  const w = weightOf(places, now);
  return { box, cube: now.cube.map(() => false), block: now.block.map(() => false), ...(isZero(w) ? {} : { result: over(w, d) }) };
}

/** The pan that holds equal groups (2 or more), and their number: the left's when both do. */
function groupedPan(places: Record<BalanceSide, BalancePanPlaces>): { pan: BalanceSide; p: number } | undefined {
  if (places.left.groups >= 2) return { pan: "left", p: places.left.groups };
  if (places.right.groups >= 2) return { pan: "right", p: places.right.groups };
  return undefined;
}

const fresh = (places: BalancePanPlaces): BalancePanNow => ({ box: places.boxes.map(() => true), cube: places.cubes.map(() => true), block: places.blocks.map(() => true) });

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
}

/**
 * The balance drawn from the parameters (§6), in `BALANCE_ORDER`: any combination is drawn, values past what can be
 * taken are applied up to it, and a division that does not hold is not applied. Only `solve` takes or divides.
 */
export function balanceState(args: JsonObject): BalanceState {
  const places = balancePlaces(args);
  let now = { left: fresh(places.left), right: fresh(places.right) };
  const solving = drawnQuestion(args) === "solve" && !anyUnknown(args);
  const groups = groupsDivide(args);
  const wantDivided = solving && args.divided === true;
  let divided = false;
  // The groups' division first: until it is done nothing is taken from equal groups (§6: ÷p first).
  if (groups && wantDivided) { now = { left: dividePan(places.left, now.left, groups), right: dividePan(places.right, now.right, groups) }; divided = true; }
  const takes = solving && (!groups || divided);
  const boxes = takes ? Math.min(Math.max(0, int(args.taken_boxes)), count(now.left.box), count(now.right.box)) : 0;
  now = { left: { ...now.left, box: takeLast(now.left.box, boxes) }, right: { ...now.right, box: takeLast(now.right.box, boxes) } };
  const units = takes ? Math.min(Math.max(0, int(args.taken_units)), count(now.left.cube), count(now.right.cube)) : 0;
  now = { left: { ...now.left, cube: takeLast(now.left.cube, units) }, right: { ...now.right, cube: takeLast(now.right.cube, units) } };
  if (!groups && wantDivided) {
    const n = boxDivision(places, now);
    if (n) { now = { left: dividePan(places.left, now.left, n), right: dividePan(places.right, now.right, n) }; divided = true; }
  }
  return { places, now, taken_boxes: boxes, taken_units: units, divided, takes, ...(groups ? { groups } : {}) };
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

/** Which pan is heavier: the numbers when every block has one; else what the question says (`heavier`), else unknown. */
function relationOf(args: JsonObject, state: BalanceState, x: Exact): { relation: BalanceRelation; diff: number } {
  if (anyUnknown(args)) {
    const said = args.heavier;
    return said === "left" || said === "right" ? { relation: said, diff: said === "left" ? 1 : -1 } : { relation: said === "level" ? "level" : "unknown", diff: 0 };
  }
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
  label?: string;
}
export interface BalancePanPicture {
  groups: number;
  boxes: Array<{ group: number; present: boolean }>;
  cubes: Array<{ group: number; present: boolean }>;
  /** `added`: put on to settle a minus block on the other pan (drawn a shade darker, as added unit weights). */
  blocks: Array<{ text?: string; label?: string; added?: boolean; present: boolean }>;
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
  const x = valueExact(args, frame);
  const { relation, diff } = relationOf(args, state, x);
  const reveal = args.reveal !== false;
  const pan = (name: BalanceSide): BalancePanPicture => {
    const places = state.places[name], now = state.now[name];
    return {
      groups: places.groups,
      boxes: places.boxes.map((group, index) => ({ group, present: now.box[index]! })),
      cubes: places.cubes.map((group, index) => ({ group, present: now.cube[index]! })),
      blocks: places.blocks.map((block, index) => ({ ...(block.text ? { text: block.text } : {}), ...(block.label ? { label: block.label } : {}), ...(block.added ? { added: true } : {}), present: now.block[index]! })),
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
    ...(typeof args.title === "string" ? { label: args.title } : {}),
  };
}

// --- Reading the numbers written as text ---

const HOW_TO = "write the number as the question writes it, such as 50, 2.5, 1/2 or 1 3/4 (its unit goes in 'unit')";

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
  const settled = settlement(own);
  if (settled.any) {
    const field = left.units < 0 ? "left_units" : right.units < 0 ? "right_units" : left.blocks.some(isMinus) ? "left_blocks" : "right_blocks";
    const added = (pan: BalanceSide) => valueOf(settled.blocks[pan].reduce((sum, block) => plus(sum, block.value!), whole(settled.units[pan])));
    note("negative", { field, from: { left_units: left.units, right_units: right.units, minus_blocks: [...left.blocks, ...right.blocks].filter(isMinus).length }, to: { left_added: added("left"), right_added: added("right") }, reason: `a pan holds no minus weight: ${settled.text} added to both pans (${settledText(own)})` });
  }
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

/** "x − 3 = 5 drawn as x = 5 + 3": the equation as written and as the pans hold it once a minus number is settled. */
function settledText(args: JsonObject): string {
  const letter = letterOf(args);
  const left = panArgs(args, "left"), right = panArgs(args, "right");
  const { units, blocks } = settlement(args);
  const written = `${panText(left, letter)} = ${panText(right, letter)}`;
  const drawnPan = (pan: BalancePanArgs, side: BalanceSide) => panText({ ...pan, blocks: pan.blocks.filter((block) => !isMinus(block)) }, letter,
    [...(units[side] ? [String(units[side])] : []), ...blocks[side].map((block) => block.text ?? "?")], Math.max(0, pan.units));
  const drawn = `${drawnPan(left, "left")} = ${drawnPan(right, "right")}`;
  return `${written} drawn as ${drawn}`;
}

// --- The learner's limits, taps and dependents ---

function limits(args: JsonObject, frame: JsonObject, address: ParameterAddress): ParameterLimits | undefined {
  const name = address.parameter.name;
  if (name === "reveal") return { type: "boolean" };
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
  let walk: JsonObject = { ...args, taken_boxes: 0, taken_units: 0, divided: false };
  const groups = groupsDivide(walk);
  if (groups) walk = { ...walk, divided: true };
  const boxes = reach(walk, "taken_boxes");
  walk = { ...walk, taken_boxes: boxes };
  const units = reach(walk, "taken_units");
  walk = { ...walk, taken_units: units };
  return { boxes, units, divides: groups !== undefined || divisor({ ...walk, divided: true }) !== undefined };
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
  const state = balanceState(args);
  const out: JsonObject = { ...args };
  const records: SettleRecord[] = [];
  const held = { taken_boxes: int(args.taken_boxes), taken_units: int(args.taken_units), divided: args.divided === true };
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

/**
 * The legal steps (§10), worked on the pans' totals in `BALANCE_ORDER`: the groups' division, the boxes taken, the
 * weights taken (every weight, numbered blocks too: a legal step on a balance), the division by the boxes' count.
 */
export function balanceSteps(args: JsonObject): string[] {
  const letter = letterOf(args);
  const leftArgs = panArgs(args, "left"), rightArgs = panArgs(args, "right");
  const settled = settlement(args);
  const steps = [`${panText(leftArgs, letter)} = ${panText(rightArgs, letter)}`];
  const l = totals(leftArgs), r = totals(rightArgs);
  let L = { a: l.a, c: l.c }, R = { a: r.a, c: r.c };
  const eq = () => `${linearText(L.a, L.c, letter)} = ${linearText(R.a, R.c, letter)}`;
  if (settled.any) {
    L = { a: L.a, c: plus(L.c, settled.total) };
    R = { a: R.a, c: plus(R.c, settled.total) };
    steps.push(`add ${settled.text} to both pans: ${eq()}`);
  }
  const groups = groupsDivide(args);
  if (groups) {
    L = { a: L.a / groups, c: over(L.c, groups) };
    R = { a: R.a / groups, c: over(R.c, groups) };
    steps.push(`divide both pans by ${groups}: ${eq()}`);
  }
  const boxes = Math.min(L.a, R.a);
  if (boxes > 0) {
    L = { ...L, a: L.a - boxes }; R = { ...R, a: R.a - boxes };
    steps.push(`take ${boxTerm(boxes, letter)} off both pans: ${eq()}`);
  }
  const weights = cmp(L.c, R.c) <= 0 ? L.c : R.c;
  if (cmp(weights, ZERO) > 0) {
    L = { ...L, c: minus(L.c, weights) }; R = { ...R, c: minus(R.c, weights) };
    steps.push(`take ${exactText(weights)} off both pans: ${eq()}`);
  }
  for (const [mine, theirs] of [[L, R], [R, L]] as const) {
    if (mine.a >= 2 && isZero(mine.c) && theirs.a === 0) {
      const n = mine.a;
      mine.a = 1; theirs.c = over(theirs.c, n);
      steps.push(`divide both pans by ${n}: ${eq()}`);
      break;
    }
  }
  return steps;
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
  if (settlement(args).any) {
    const text = `${settlement(args).text} added to both pans: ${settledText(args)}`;
    out.push({ name: "settled", value: text, text, meaning: "a pan holds no minus weight: the same weight was added to both pans, a legal step that keeps the equation's solution" });
  }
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
    const steps = balanceSteps(args);
    out.push({ name: "steps", value: steps.join("; "), text: steps.join("; "), meaning: "the legal steps, each the same on both pans, from the equation as written" });
  }
  return out;
}

// --- The controls' values ---

/** "x = 3", "−3", "−2x" (§14): the learner's value, never ?. */
function valueText(args: JsonObject, frame: JsonObject, address: ParameterAddress, value: unknown): string | undefined {
  const letter = letterOf(args);
  const name = address.parameter.name;
  if (name === "value") return `${letter} = ${exactText(valueExact({ ...args, value: typeof value === "number" ? value : 0 }, frame))}`;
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
    taken_units: "两边减去", divided: "两边同除", reveal: "写出答案",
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
};
