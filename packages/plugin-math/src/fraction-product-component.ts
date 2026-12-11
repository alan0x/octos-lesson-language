/**
 * `math/fraction_product@1` (decision 0042 §4): a fraction times a fraction on unit squares cut both ways, or a fraction
 * shared into equal parts. The model writes each number as a whole part, a numerator and a denominator (as
 * `fraction_parts` writes a fraction) and says what the question asks: `product` (a/b × c/d) or `share` (a/b shared into
 * n equal parts). The program works out the squares, the cuts, the overlap, the product and its lowest terms, the size
 * of one part, and keeps the answer as "?" while `reveal` is off. The learner's two sliders change the numerators (the
 * columns shaded, the rows shaded); the squares and the cuts come from the lesson's denominators and numbers only, so
 * the card never changes size under a slider (§7).
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { formText, gcd, mixedForm, type FractionForm } from "./fraction-common.js";

export const FRACTION_PRODUCT_COMPONENT_ID = "math/fraction_product";
export const FRACTION_PRODUCT_COMPONENT_FEATURE = "plugin:math/fraction-product@1";
/** Decision 0042 §17: the area models, fraction products, algebra tiles and the balance arrive in math 0.25.0. */
export const FRACTION_PRODUCT_PLUGIN_VERSION = "0.25.0";

const QUESTIONS = ["product", "share"] as const;
export type FractionProductQuestion = typeof QUESTIONS[number];
const VIEWS = ["square", "bar"] as const;
export type FractionProductView = typeof VIEWS[number];

/** The whole parts a number may have (§0.5): 0 to 2, so at most 3 unit squares each way. */
export const FRACTION_PRODUCT_WHOLES: readonly number[] = Object.freeze([0, 1, 2]);
/** The denominators (§0.1): 1 (a whole number, uncut that way) to 12. */
export const FRACTION_PRODUCT_DENOMINATORS: readonly number[] = Object.freeze(Array.from({ length: 12 }, (_, index) => index + 1));
/** How many equal parts `share` cuts the fraction into: 2 to 12. */
export const FRACTION_PRODUCT_PARTS: readonly number[] = Object.freeze(Array.from({ length: 11 }, (_, index) => index + 2));
/** The most unit squares one way (§0.5: ⌈2 + 12/12⌉). */
export const FRACTION_PRODUCT_MAX_SQUARES = 3;
const MAX_NUMERATOR = 12;

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "question", meaning: "what the question asks: product (a fraction times a fraction: the product) or share (a fraction shared into equal parts: the size of one part)", type: "choice", required: true, allowed: { choices: QUESTIONS }, access: "hidden" },
  { name: "first_whole", meaning: "the first number's whole part (1 for 1 1/2; 0 when it is a fraction)", type: "integer", required: false, default: 0, allowed: { min: 0, max: 2, values: FRACTION_PRODUCT_WHOLES }, access: "hidden" },
  { name: "first_numerator", meaning: "the first fraction's numerator (2 for 2/3, 1 for 1 1/2; the whole number itself when the denominator is 1)", type: "integer", required: true, allowed: { min: 0, max: MAX_NUMERATOR }, access: "adjustable" },
  { name: "first_denominator", meaning: "the first fraction's denominator (3 for 2/3; 1 for a whole number)", type: "integer", required: true, allowed: { min: 1, max: 12, values: FRACTION_PRODUCT_DENOMINATORS }, access: "hidden" },
  { name: "second_whole", meaning: "for product, the second number's whole part (2 for 2 1/3; 0 when it is a fraction)", type: "integer", required: false, default: 0, allowed: { min: 0, max: 2, values: FRACTION_PRODUCT_WHOLES }, access: "hidden" },
  { name: "second_numerator", meaning: "the second fraction's numerator (3 for 3/4)", type: "integer", required: false, allowed: { min: 0, max: MAX_NUMERATOR }, access: "adjustable", required_when: { parameter: "question", equals: "product" } },
  { name: "second_denominator", meaning: "the second fraction's denominator (4 for 3/4; 1 for a whole number)", type: "integer", required: false, allowed: { min: 1, max: 12, values: FRACTION_PRODUCT_DENOMINATORS }, access: "hidden", required_when: { parameter: "question", equals: "product" } },
  { name: "parts", meaning: "for share, how many equal parts the fraction is shared into (4 for 1/3 ÷ 4)", type: "integer", required: false, allowed: { min: 2, max: 12, values: FRACTION_PRODUCT_PARTS }, access: "hidden", required_when: { parameter: "question", equals: "share" } },
  { name: "view", meaning: "square (unit squares cut both ways; the overlap is the product) or bar (a fraction of a fraction on a bar: the shaded part cut again)", type: "choice", required: false, default: "square", allowed: { choices: VIEWS }, access: "hidden" },
  { name: "reveal", meaning: "the answer written under the picture (the product, or the size of one part); off, it is ?", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the picture's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
];

// --- Reading the arguments ---

const questionOf = (args: JsonObject): FractionProductQuestion => (args.question === "share" ? "share" : "product");
const whole = (value: unknown, fallback: number, min: number, max: number) => {
  const number = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(max, Math.max(min, number));
};

/** One number as written: whole part, numerator, denominator. */
export interface WrittenNumber { whole: number; numerator: number; denominator: number }

/** The first number, as the arguments hold it. A learner's numerator may pass 12 (§8), never the squares drawn. */
export function firstNumber(args: JsonObject): WrittenNumber {
  return { whole: whole(args.first_whole, 0, 0, 2), numerator: whole(args.first_numerator, 0, 0, 36), denominator: whole(args.first_denominator, 1, 1, 12) };
}
/** The second number: product's second fraction, or share's parts as a whole number (÷ n). */
export function secondNumber(args: JsonObject): WrittenNumber {
  if (questionOf(args) === "share") return { whole: 0, numerator: whole(args.parts, 2, 2, 12), denominator: 1 };
  return { whole: whole(args.second_whole, 0, 0, 2), numerator: whole(args.second_numerator, 0, 0, 36), denominator: whole(args.second_denominator, 1, 1, 12) };
}

/** A number's parts of its denominator: 1 1/2 is 3 halves. */
export const improperOf = (number: WrittenNumber): number => number.whole * number.denominator + number.numerator;
/** The unit squares a number needs that way: ⌈the number⌉, at least 1, at most 3 (§0.5). */
export const squaresFor = (number: WrittenNumber): number =>
  Math.min(FRACTION_PRODUCT_MAX_SQUARES, Math.max(1, Math.ceil(improperOf(number) / number.denominator - 1e-9)));

// --- Writing (one writer for the card and the facts) ---

/** A number as the question writes it: 2/3, 1 1/2, a whole number when the denominator is 1 (3), 1 when 1 0/3. */
export function writtenForm(number: WrittenNumber): FractionForm {
  if (number.denominator === 1) return { whole: number.whole + number.numerator };
  if (number.whole > 0 && number.numerator === 0) return { whole: number.whole };
  return number.whole > 0 ? { whole: number.whole, numerator: number.numerator, denominator: number.denominator } : { numerator: number.numerator, denominator: number.denominator };
}
/** n/d as written plainly, a whole number when d is 1: 21/6, 6. */
export const plainOrWhole = (numerator: number, denominator: number): FractionForm =>
  (denominator === 1 ? { whole: numerator } : { numerator, denominator });
/** n/d in lowest terms; a whole number when it is one; a mixed number when `mixed` and it is past 1. */
export function lowestForm(numerator: number, denominator: number, mixed: boolean): FractionForm {
  const divisor = gcd(numerator, denominator) || 1;
  const n = numerator / divisor, d = denominator / divisor;
  if (d === 1) return { whole: n };
  return mixed && n > d ? mixedForm(n, d) : { numerator: n, denominator: d };
}

/** One term of the line under the picture: a number, a sign, or ? for the hidden answer. */
export type ProductTerm = FractionForm | "×" | "÷" | "=" | "?";

/** Terms as text, as the facts write them: "2/3 × 3/4 = 6/12 = 1/2". */
export const productTermsText = (terms: readonly ProductTerm[]): string =>
  terms.map((term) => (typeof term === "string" ? term : formText(term))).join(" ");

/** The answer's forms: the product (or one part) as cells counted, then in lowest terms when that differs. */
export function answerForms(args: JsonObject): FractionForm[] {
  const first = firstNumber(args), second = secondNumber(args);
  const numerator = improperOf(first) * improperOf(second);
  // share: one part of a/b cut into n is a/(b·n) of the whole; product: (a·c)/(b·d).
  const denominator = questionOf(args) === "share" ? first.denominator * second.numerator : first.denominator * second.denominator;
  const share = questionOf(args) === "share";
  const cells = share ? plainOrWhole(improperOf(first), denominator) : plainOrWhole(numerator, denominator);
  const mixed = first.whole > 0 || (!share && second.whole > 0);
  const lowest = share ? lowestForm(improperOf(first), denominator, mixed) : lowestForm(numerator, denominator, mixed);
  return formText(lowest) === formText(cells) ? [cells] : [cells, lowest];
}

/**
 * The line under the picture (§4): `a/b × c/d = ac/bd`, and the lowest terms when different; with a mixed number, the
 * numbers as written and then as improper fractions (1 1/2 × 2 1/3 = 3/2 × 7/3 = 21/6 = 3 1/2), the answer mixed. share:
 * `a/b ÷ n = a/bn` (1/3 ÷ 4 = 1/12). While hidden, everything after the numbers is ?.
 */
export function productTerms(args: JsonObject, reveal: boolean): ProductTerm[] {
  const first = firstNumber(args), second = secondNumber(args);
  const share = questionOf(args) === "share";
  const sign = share ? "÷" : "×";
  const terms: ProductTerm[] = [writtenForm(first), sign, writtenForm(second)];
  if (!reveal) return [...terms, "=", "?"];
  if (first.whole > 0 || second.whole > 0) {
    terms.push("=", plainOrWhole(improperOf(first), first.denominator), sign, plainOrWhole(improperOf(second), second.denominator));
  }
  for (const form of answerForms(args)) terms.push("=", form);
  return terms;
}

/** The answer in its last form (lowest terms, mixed when a whole was written): what one part is, for share. */
export const finalForm = (args: JsonObject): FractionForm => answerForms(args).at(-1)!;
/** One cell's size: 1/(b·d), or 1/(b·n) for share. */
export function cellForm(args: JsonObject): FractionForm {
  const first = firstNumber(args), second = secondNumber(args);
  return plainOrWhole(1, first.denominator * (questionOf(args) === "share" ? second.numerator : second.denominator));
}
/** The overlap: how many cells the product covers (share: the cells of one part). */
export function overlapCells(args: JsonObject): number {
  const first = firstNumber(args), second = secondNumber(args);
  return questionOf(args) === "share" ? improperOf(first) : improperOf(first) * improperOf(second);
}

// --- Settling (§9) ---

/**
 * A numerator that makes its number pass 3 wholes (§9: past what the squares can hold) is brought to the most they
 * hold, recorded; a bar with a second number past 1 is drawn on unit squares, recorded (a fraction of the shaded part
 * cannot be more than the shaded part on one bar). Any change: the learner's sliders never reach either (§8).
 */
function dependents(args: JsonObject): { args: JsonObject; records: SettleRecord[] } {
  let out = args;
  const records: SettleRecord[] = [];
  const sides: Array<["first" | "second", WrittenNumber]> = [["first", firstNumber(args)]];
  if (questionOf(args) === "product") sides.push(["second", secondNumber(args)]);
  for (const [side, number] of sides) {
    const most = (FRACTION_PRODUCT_MAX_SQUARES - number.whole) * number.denominator;
    if (number.numerator <= most) continue;
    const field = `${side}_numerator`;
    out = { ...out, [field]: most };
    records.push({ field, from: { [field]: number.numerator }, to: { [field]: most }, reason: `${formText(writtenForm(number))} is past ${FRACTION_PRODUCT_MAX_SQUARES} wholes: the card draws at most ${FRACTION_PRODUCT_MAX_SQUARES} unit squares that way, so the number is drawn as ${FRACTION_PRODUCT_MAX_SQUARES}` });
  }
  if (out.view === "bar" && questionOf(out) === "product") {
    const second = secondNumber(out);
    if (improperOf(second) > second.denominator) {
      out = { ...out, view: "square" };
      records.push({ field: "view", from: { view: "bar" }, to: { view: "square" }, reason: "on a bar the second number takes a part of the shaded part, at most all of it: a second number past 1 is drawn on unit squares" });
    }
  }
  return { args: out, records };
}

/**
 * The frame (§7): the unit squares across and down, from the lesson's numbers only (⌈the number⌉, at most 3); a later
 * lesson set only widens it. Records belong to the lesson's values, once.
 */
function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const before = previous ?? {};
  const records: SettleRecord[] = [];
  const first = firstNumber(own), second = secondNumber(own);
  const product = questionOf(own) === "product";
  const prior = (name: string) => (typeof before[name] === "number" ? before[name] as number : 0);
  const across = Math.max(prior("across"), squaresFor(first));
  const down = Math.max(prior("down"), product ? squaresFor(second) : 1);
  const frame: JsonObject = { across, down };
  for (const name of ["across", "down"] as const) {
    if (prior(name) && frame[name] !== prior(name)) records.push({ field: name, from: { [name]: prior(name) }, to: { [name]: frame[name] as number }, reason: `the lesson set a number past the unit squares drawn: the card draws ${frame[name]} ${name}` });
  }
  const note = (flag: string, record: SettleRecord) => { frame[flag] = true; if (before[flag] !== true) records.push(record); };
  // A numerator past its denominator (§9): the number has another whole, drawn as another unit square.
  const sides: Array<["first" | "second", WrittenNumber, number]> = [["first", first, across]];
  if (product) sides.push(["second", second, down]);
  for (const [side, number, squares] of sides) {
    if (number.denominator > 1 && number.numerator > number.denominator) {
      note(`improper_${side}`, { field: `${side}_numerator`, from: { [`${side}_numerator`]: number.numerator, [`${side}_denominator`]: number.denominator }, to: { squares }, reason: `the numerator is past the denominator: ${formText(writtenForm(number))} is drawn on ${squares} unit squares that way` });
    }
  }
  if (!product && typeof own.second_whole === "number" && own.second_whole !== 0) {
    note("second_whole_unused", { field: "second_whole", from: { second_whole: own.second_whole }, to: { second_whole: 0 }, reason: "share has no second number: second_whole is not drawn" });
  }
  return { frame, records };
}

/**
 * The learner's sliders (§8): a numerator from 0 to as many parts as the squares the lesson drew hold past the whole
 * part (with no whole part: denominator × ⌈the number⌉), so the learner never needs another square. A slider with one
 * value is no control.
 */
export function numeratorRange(args: JsonObject, frame: JsonObject, side: "first" | "second"): { min: number; max: number } | undefined {
  const number = side === "first" ? firstNumber(args) : secondNumber(args);
  const squares = Number(frame[side === "first" ? "across" : "down"]) || 1;
  const max = Math.max(0, squares - number.whole) * number.denominator;
  return max > 0 ? { min: 0, max } : undefined;
}

function limits(args: JsonObject, frame: JsonObject, address: ParameterAddress) {
  const name = address.parameter.name;
  if (name === "reveal") return { type: "boolean" as const };
  if (name === "first_numerator" || (name === "second_numerator" && questionOf(args) === "product")) {
    const range = numeratorRange(args, frame, name === "first_numerator" ? "first" : "second");
    return range ? { type: "integer" as const, ...range } : undefined;
  }
  return undefined;
}

// --- The picture ---

/** The picture (language-free): the unit squares or the bar, the cuts, what is shaded, and the lines under it. */
export interface FractionProductPicture {
  picture: "fraction_product";
  question: FractionProductQuestion;
  view: FractionProductView;
  /** Unit squares across and down (the frame's); a bar is `across` unit bars in a row, `down` 1. */
  across: number;
  down: number;
  /** Each square cut into this many columns (the first denominator) and rows (the second denominator, or share's parts). */
  columns: number;
  rows: number;
  /** Columns shaded, counted across the squares (the first number's parts). */
  shaded_columns: number;
  /** product: rows shaded, counted down the squares (the second number's parts); share: the one row marked. */
  shaded_rows: number;
  /** The numbers as written, for the edges: the first above, the second (product) at the left. */
  first: FractionForm;
  second?: FractionForm;
  /** The line under the picture, ? after "=" while hidden. */
  line: ProductTerm[];
  /** product: the overlap's cells and one cell's size; share: one part's size. Count and part are ? while hidden. */
  cells: { count: number; size: FractionForm; hidden: boolean };
  piece?: { size: FractionForm; hidden: boolean };
  reveal: boolean;
  /** The card's heading (the board writes it above the picture). */
  label?: string;
}

export function deriveFractionProduct(args: JsonObject, frame: JsonObject): FractionProductPicture {
  const question = questionOf(args);
  const first = firstNumber(args), second = secondNumber(args);
  const across = Number(frame.across) || squaresFor(first);
  const down = Number(frame.down) || (question === "product" ? squaresFor(second) : 1);
  const reveal = args.reveal !== false;
  const columns = first.denominator;
  const rows = question === "share" ? second.numerator : second.denominator;
  return {
    picture: "fraction_product", question, view: args.view === "bar" ? "bar" : "square", across, down, columns, rows,
    shaded_columns: Math.min(across * columns, improperOf(first)),
    shaded_rows: question === "share" ? 1 : Math.min(down * rows, improperOf(second)),
    first: writtenForm(first),
    ...(question === "product" ? { second: writtenForm(second) } : {}),
    line: productTerms(args, reveal),
    cells: { count: overlapCells(args), size: cellForm(args), hidden: !reveal },
    ...(question === "share" ? { piece: { size: finalForm(args), hidden: !reveal } } : {}),
    reveal,
    ...(typeof args.title === "string" ? { label: args.title } : {}),
  };
}

// --- Facts (§10): the lesson's values, written by the card's own writer ---

function facts(args: JsonObject): ComponentFact[] {
  const first = firstNumber(args), second = secondNumber(args);
  const share = questionOf(args) === "share";
  const denominator = share ? first.denominator * second.numerator : first.denominator * second.denominator;
  const value = share ? improperOf(first) / denominator : (improperOf(first) * improperOf(second)) / denominator;
  const answer = answerForms(args).map(formText).join(" = ");
  const sentence = productTermsText(productTerms(args, true));
  const cell = formText(cellForm(args));
  const count = overlapCells(args);
  const perWhole = denominator;
  if (share) {
    return [
      { name: "piece", value, text: formText(finalForm(args)), meaning: `the size of one part, against the whole: ${formText(writtenForm(first))} shared into ${second.numerator} equal parts` },
      { name: "cells", value: count, text: String(count), meaning: `the cells one part covers, each ${cell} of the whole (${perWhole} to a whole)` },
      { name: "sentence", value: sentence, text: sentence, meaning: "the division as the card writes it" },
    ];
  }
  return [
    { name: "product", value, text: answer, meaning: "the product as the overlap's cells over the cells in a whole, then in lowest terms when that differs" },
    { name: "cells", value: count, text: String(count), meaning: `the overlap: the cells both shaded, each ${cell} of a whole (${perWhole} to a whole)` },
    { name: "sentence", value: sentence, text: sentence, meaning: "the multiplication as the card writes it" },
  ];
}

/** A numerator slider writes its fraction (§14): 2/3, 1 1/2, 3; never ? (the numbers are the question's). */
function valueText(args: JsonObject, _frame: JsonObject, address: ParameterAddress, value: unknown): string | undefined {
  const name = address.parameter.name;
  if (name !== "first_numerator" && name !== "second_numerator") return undefined;
  const number = name === "first_numerator" ? firstNumber(args) : secondNumber(args);
  const numerator = typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.round(value)) : number.numerator;
  return formText(writtenForm({ ...number, numerator }));
}

export const FRACTION_PRODUCT_COMPONENT: ComponentDefinition = {
  id: FRACTION_PRODUCT_COMPONENT_ID,
  major: 1,
  feature: FRACTION_PRODUCT_COMPONENT_FEATURE,
  plugin: { id: "math", version: FRACTION_PRODUCT_PLUGIN_VERSION },
  meaning: "a fraction times a fraction (or mixed numbers) on unit squares cut both ways, the overlap the product, or a fraction of a fraction on a bar; or a fraction shared into equal parts, one part's size against the whole",
  signature: SIGNATURE,
  labels: { first_numerator: "涂色列数", second_numerator: "涂色行数", "second_numerator?view=bar": "加深份数", reveal: "写出答案" },
  valid: () => true,
  dependents: (args) => dependents(args),
  settle,
  limits,
  derive: (args, frame) => deriveFractionProduct(args, frame) as unknown as JsonObject,
  facts,
  valueText,
};
