/**
 * `math/area_model@1` (decision 0042 §3): a rectangle cut by the parts of two factors. The model writes the factors as
 * rows of terms (`{ coefficient, x, y }`, the coefficient a number as the question writes it) and says what the question
 * asks: `product` (two factors: the partial products and their total), `side` (an area and one side: the other side,
 * strip by strip, with any remainder) or `factor` (a sum: its common factor, or a trinomial's two factors). The program
 * works out every cell, the total, the quotient and the factors, exactly, and keeps the answers "?" while `reveal` is
 * off. The learner's Cells slider fills the cells one at a time; the Split slider moves the line between a two-part
 * factor's parts (7 = 5 + 2 → 4 + 3), and the product stays.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import {
  ZERO, allConstant, bracketed, collect, divideExpressions, divideNumbers, expressionText, factorSum, isConstant, isInteger, isZero, joinParts,
  multiply, numberText, placeValueSplit, productText, rational, rationalOfHeld, rnum, sameExpression, sumOf, sumText, termOf, termText,
  type Factored, type NumberStyle, type Part, type Term,
} from "./algebra-terms.js";
import { NUMBER_LINE_UNITS, readWrittenNumber, unitOf, writtenText } from "./number-line-common.js";
import { AREA_TILE_X, RECTANGLE_LEAST_UNIT, TILE_Y, rectangleUnit, tileKindOf, type TileKind } from "./tiles-plan.js";

export const AREA_MODEL_COMPONENT_ID = "math/area_model";
export const AREA_MODEL_COMPONENT_FEATURE = "plugin:math/area-model@1";
/** The math plugin version that introduces 0042's components (§17); the integrator raises the manifest to it. */
export const ALGEBRA_AREA_PLUGIN_VERSION = "0.25.0";
/** The math plugin version that adds a product's stated factors, `first_whole` and `second_whole` (decision 0045 §2). */
export const STATED_FACTOR_PLUGIN_VERSION = "0.27.0";

const QUESTIONS = ["product", "side", "factor"] as const;
type Question = typeof QUESTIONS[number];
/** How large a coefficient may be (§17 item): the same field carries 1,717 and 12,345, so the −20..20 of algebra tiles is not used here. */
export const AREA_COEFFICIENT_MAGNITUDE = 1_000_000;
/** The most rows a factor or an area is written in (§3), and the most parts drawn on a side (§3, §9: 4, so 16 cells). */
export const AREA_LIMITS = Object.freeze({ rows: 8, parts: 4 });
/** The tile rectangle's box (§3 `view: tiles`), shared with the plan so the component knows when its tiles are too small. */
export const AREA_TILES_BOX = Object.freeze({ width: 470, height: 300 });

const termFields = (meaning: string): readonly ComponentParameter[] => [
  { name: "coefficient", meaning, type: "exact", required: true, allowed: { min: -AREA_COEFFICIENT_MAGNITUDE, max: AREA_COEFFICIENT_MAGNITUDE }, access: "hidden" },
  { name: "unit", meaning: "the program's: the unit the coefficient is written on (2.65 on hundredths, 1 1/2 on halves)", type: "choice", required: false, default: "1", allowed: { choices: NUMBER_LINE_UNITS }, access: "hidden", program: true },
  { name: "x", meaning: "the power of x: 0 (none), 1 (x) or 2 (x²)", type: "integer", required: false, default: 0, allowed: { min: 0, max: 2, values: [0, 1, 2] }, access: "hidden" },
  { name: "y", meaning: "the power of y: 0 (none), 1 (y) or 2 (y²)", type: "integer", required: false, default: 0, allowed: { min: 0, max: 2, values: [0, 1, 2] }, access: "hidden" },
];
const COEFFICIENT = "the term's number as the question writes it (47, 2.65, 1 1/2, −3); 3x is coefficient 3 with x 1, and x is coefficient 1 with x 1";
const rowsParameter = (name: string, meaning: string, when: ComponentParameter["required_when"]): ComponentParameter => ({
  name, meaning, type: "rows", required: false, allowed: { min_rows: 1, max_rows: AREA_LIMITS.rows }, access: "hidden", required_when: when, rows: { fields: termFields(COEFFICIENT) },
});

// A product's factor as the question states it (decision 0045 §2, owner 2026-12-17: 36 × 25 drawn as 13 × 25 = 325 from
// the parts 9 and 4). Optional to OLL, so a lesson written before keeps playing; Coach asks the model for both.
/** A stated factor's most characters: a factor such as 12,345.67 or 2x² − 3xy + 1 fits (every text input has a length, owner 2026-12-11). */
export const STATED_FACTOR_LENGTH = 40;
const wholeParameter = (name: string, meaning: string): ComponentParameter => ({
  name, meaning, type: "text", required: false, allowed: { max_length: STATED_FACTOR_LENGTH }, access: "hidden", optional_when: { parameter: "question", in: ["product"] },
  since: STATED_FACTOR_PLUGIN_VERSION,
});

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "question", meaning: "what the question asks: product (two factors given: the partial products and the total), side (the area and one side given: the other side) or factor (a sum given: its factors)", type: "choice", required: true, allowed: { choices: QUESTIONS }, access: "hidden" },
  rowsParameter("first", "for product the first factor, drawn across the top (one column per part); for side the side that is given, drawn down the left (one row of the rectangle per part): one list row per part, in the question's order (47 as 40 and 7, or one list row 47 with split place_value; x + 2 as x and 2)", { parameter: "question", in: ["product", "side"] }),
  rowsParameter("second", "the second factor, drawn down the left (one row of the rectangle per part): one list row per part", { parameter: "question", equals: "product" }),
  wholeParameter("first_whole", "for product the first factor as the question writes it (36, 2.65, 1 1/2, x + 2); first is its parts, which add up to it"),
  wholeParameter("second_whole", "for product the second factor as the question writes it; second is its parts, which add up to it"),
  rowsParameter("area", "for side the area that is given (the other side is drawn across the top); for factor the sum to factorise, drawn with the first bracketed factor across the top and the rest down the left (a common factor alone: down the left); one list row per term, in the question's order (24 + 36; x² + 5x + 6)", { parameter: "question", in: ["side", "factor"] }),
  { name: "split", meaning: "given (each row is a part) or place_value (a factor written as one number is split by place value: 47 into 40 + 7, 2.65 into 2 + 0.6 + 0.05)", type: "choice", required: false, default: "given", allowed: { choices: ["given", "place_value"] }, access: "hidden" },
  { name: "view", meaning: "grid (each cell its partial product written in it) or tiles (the rectangle laid with tiles: unit squares for whole numbers to 12; algebra tiles, the x², x, y and unit tiles, for terms in x and y)", type: "choice", required: false, default: "grid", allowed: { choices: ["grid", "tiles"] }, access: "hidden" },
  // The program's (§3): the learner's Split and Cells sliders; before reveal, so the controls read Split, Cells, Show answer.
  { name: "first_split", meaning: "the program's: the first part of a first factor written as two whole numbers (7 = 5 + 2 → 4 + 3)", type: "integer", required: false, allowed: { min: 1, max: 2 * AREA_COEFFICIENT_MAGNITUDE }, access: "adjustable", program: true },
  { name: "cells", meaning: "the program's: how many cells have their partial product filled in, one at a time", type: "integer", required: false, allowed: { min: 0, max: AREA_LIMITS.parts * AREA_LIMITS.parts + 1 }, access: "adjustable", program: true },
  { name: "reveal", meaning: "the answers written: the cells and total (product), the other side (side) or the factors (factor); off, they are ?", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the picture's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
  // The program's (§2): a coefficient was written as a mixed number, so numbers past 1 are written mixed (1 1/2).
  { name: "mixed", meaning: "the program's: a number was written as a mixed number", type: "boolean", required: false, default: false, access: "hidden", program: true },
];

const questionOf = (args: JsonObject): Question => ((QUESTIONS as readonly string[]).includes(String(args.question)) ? args.question as Question : "product");
const rowsOf = (args: JsonObject, name: string): JsonObject[] => (Array.isArray(args[name]) ? args[name] as JsonObject[] : []);
const termsOf = (args: JsonObject, name: string): Term[] => rowsOf(args, name).map((row) => termOf(rationalOfHeld(row.coefficient, row.unit ?? "1"), whole(row.x), whole(row.y)));
const whole = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0);
const ROWS = ["first", "second", "area"] as const;
const WHOLES = ["first_whole", "second_whole"] as const;

/** How the lesson's numbers are written (§2): decimals when it wrote one (and no fraction), mixed when it wrote a mixed number. */
export function styleOf(args: JsonObject): NumberStyle {
  const stated = WHOLES.flatMap((name) => { const read = readWrittenTerms(args[name]); return "terms" in read ? read.units : []; });
  const kinds = [...ROWS.flatMap((name) => rowsOf(args, name).map((row) => unitOf(row.unit ?? "1").kind)), ...stated.map((unit) => unitOf(unit).kind)];
  return { decimal: kinds.includes("decimal") && !kinds.includes("fraction"), mixed: args.mixed === true };
}

// --- The model: parts, cells, totals ---

type Note = { flag: string; record: SettleRecord };
type TotalKind = "equals" | "remainder" | "no_factor" | "no_common" | "single" | "divide_zero";

/** Everything the card and its facts are drawn from, worked out once from the arguments. */
export interface AreaModel {
  question: Question;
  style: NumberStyle;
  /** Every term a number. */
  numbers: boolean;
  /** Along the top, and down the side. */
  columns: Part[];
  rows: Part[];
  /** Each cell's content, row by row. */
  cells: Term[][][];
  /** `side`: the remainder, drawn as a last column (one cell). */
  remainder?: Term[];
  /** One cell, the area as given: nothing to factor, or a side of 0. */
  unsplit: boolean;
  view: "grid" | "tiles";
  tiles?: "units" | "algebra";
  /** The first factor is two positive whole numbers: the Split slider moves the line between them (§3). */
  split?: { axis: "columns" | "rows"; total: number; first: number };
  total: { kind: TotalKind; lhs: string; rhs: string; remainder?: string };
  /** `product`: the product collected. */
  product?: Term[];
  /** `side`: the quotient and its strips; the divisor is 0. */
  quotient?: Term[];
  divideByZero?: boolean;
  factored?: Factored;
  notes: Note[];
}

const negativePart = (part: Part) => collect(part).every((term) => term.coefficient.n < 0n) && collect(part).length > 0;
/** A part's size for the drawing: its terms' sizes added, x as 2.5 and y as 1.75 (the tile lengths), never negative. */
export function partSize(part: Part): number {
  return part.reduce((total, term) => total + Math.abs(rnum(term.coefficient)) * AREA_TILE_X ** term.x * TILE_Y ** term.y, 0);
}
/** The two parts as one positive whole number each, when they are (the Split slider's condition, §3). */
function twoWhole(parts: readonly Part[]): [number, number] | undefined {
  if (parts.length !== 2) return undefined;
  const values = parts.map((part) => (part.length === 1 && isConstant(part[0]!) && isInteger(part[0]!.coefficient) && part[0]!.coefficient.n > 0n ? Number(part[0]!.coefficient.n) : undefined));
  return values[0] !== undefined && values[1] !== undefined ? [values[0], values[1]] : undefined;
}

function partsFor(name: string, terms: readonly Term[], placeValue: boolean, style: NumberStyle, notes: Note[]): Part[] {
  let parts: Part[] = terms.map((term) => [term]);
  if (placeValue) {
    if (terms.length === 1 && isConstant(terms[0]!)) parts = placeValueSplit(terms[0]!.coefficient).map((value) => [termOf(value)]);
    else notes.push({ flag: `place_${name}`, record: { field: "split", from: { split: "place_value" }, to: { split: "given" }, reason: `${name} ${terms.length > 1 ? `is written as ${terms.length} parts` : "has a letter"}: drawn as written, not split by place value` } });
  }
  const joined = joinParts(parts, AREA_LIMITS.parts);
  if (joined) {
    notes.push({ flag: `join_${name}`, record: { field: name, from: { parts: parts.length }, to: { parts: AREA_LIMITS.parts }, reason: `more than ${AREA_LIMITS.parts} parts on a side: the parts past the third are joined into the last (${sumText(joined, style)})` } });
    parts = joined;
  }
  return parts;
}

/**
 * A product's factor (decision 0045 §2): its parts as the lesson wrote them, or, when they do not add up to the factor
 * the question states (`first_whole`, `second_whole`), the stated factor itself, recorded: a number split by place
 * value, a sum term by term. So the card's product is always the stated product. A lesson without a stated factor (one
 * written before 0045) is drawn from its parts, as before.
 */
function factorOf(args: JsonObject, name: "first" | "second", placeValue: boolean, style: NumberStyle, notes: Note[]): { terms: Term[]; parts: Part[] } {
  const terms = termsOf(args, name);
  const read = readWrittenTerms(args[`${name}_whole`]);
  if (!("terms" in read) || sameExpression(terms, read.terms)) return { terms, parts: partsFor(name, terms, placeValue, style, notes) };
  const stated = read.terms;
  const number = stated.length === 1 && isConstant(stated[0]!);
  const partsText = sumText(terms.map((term) => [term]), style), statedText = expressionText(stated, style);
  notes.push({
    flag: `whole_${name}`,
    record: {
      field: name, from: { [name]: partsText }, to: { [name]: statedText },
      reason: `the parts ${partsText} make ${expressionText(collect(terms), style) || "0"}, not the factor the question states (${statedText}): drawn as ${statedText}${number ? ", split by place value" : ", term by term"}`,
    },
  });
  return { terms: stated, parts: partsFor(name, stated, number, style, notes) };
}

/**
 * A stated factor read from its text (decision 0045 §2): a number as a coefficient is written (36, 1,717, 2.65, 3/4,
 * 1 1/2, −3) or a sum of terms in x and y (x + 2, 2x − 3, x² + 5x + 6, xy), in one pair of brackets or none ((x + 2)). Undefined text: nothing stated. Anything
 * else is a problem, and the words say how to write it.
 */
export function readWrittenTerms(raw: unknown): { terms: Term[]; units: string[]; mixed: boolean } | { problem: string } | { none: true } {
  if (raw === undefined) return { none: true };
  const how = "is the factor as the question writes it: a number (36, 2.65, 1 1/2) or a sum of terms in x and y (x + 2, 2x − 3)";
  if (typeof raw !== "string" || raw.length > STATED_FACTOR_LENGTH) return { problem: how };
  let text = raw.replace(/[−–]/gu, "-").replace(/²/gu, "^2").replace(/（/gu, "(").replace(/）/gu, ")").replace(/\s+/gu, " ").trim();
  // A factor in brackets, as a product writes it ((x + 2)(x + 3)): one pair around the whole factor is read away.
  const bracketed = /^\((.*)\)$/u.exec(text);
  if (bracketed && !/[()]/u.test(bracketed[1]!)) text = bracketed[1]!.trim();
  // Cut before each + or - that follows a term (not the leading sign, not a sign after another sign).
  const pieces: string[] = [];
  let current = "";
  for (const char of text) {
    if ((char === "+" || char === "-") && /[0-9a-z)]\s*$/iu.test(current)) { pieces.push(current); current = ""; }
    current += char;
  }
  pieces.push(current);
  const terms: Term[] = [], units: string[] = [];
  let mixed = false;
  for (const piece of pieces) {
    const match = /^([+-]?)\s*([^xy]*?)\s*(x(?:\^2)?)?\s*(y(?:\^2)?)?$/u.exec(piece.trim());
    if (!match || (!match[2] && !match[3] && !match[4])) return { problem: how };
    const [, signText, numberText_, xText, yText] = match;
    let coefficient = rational(1), unit = "1";
    if (numberText_) {
      const grouped = GROUPED.exec(numberText_);
      const written = grouped ? `${grouped[1]}${grouped[2]!.replace(/,/gu, "")}${grouped[3] ?? ""}` : numberText_;
      const number = readWrittenNumber(written);
      if ("problem" in number) return { problem: how };
      const value = number as { value: { n: number; d: number }; unit: { text: string } };
      // A row's coefficient is at most AREA_COEFFICIENT_MAGNITUDE, so a stated term is too: past it a number is no
      // longer held exactly (9007199254740993 reads as …992).
      if (!(Math.abs(value.value.n / value.value.d) <= AREA_COEFFICIENT_MAGNITUDE)) return { problem: `${how}; each number at most ${AREA_COEFFICIENT_MAGNITUDE.toLocaleString("en-US")}` };
      coefficient = rationalOfHeld(value.value.n / value.value.d, value.unit.text);
      unit = value.unit.text;
      if (MIXED.test(written)) mixed = true;
    }
    terms.push(termOf(signText === "-" ? rational(-coefficient.n, coefficient.d) : coefficient, xText ? (xText.endsWith("2") ? 2 : 1) : 0, yText ? (yText.endsWith("2") ? 2 : 1) : 0));
    units.push(unit);
  }
  return { terms, units, mixed };
}

/**
 * A factor as the question wrote it, for the line under the rectangle: its terms in the question's order ((x − y²), not
 * (−y² + x)), unless like terms are to be collected (a factor written as parts 40 and 7 is 47).
 */
function asWritten(terms: readonly Term[]): Term[] {
  const keys = terms.map((term) => `${term.x},${term.y}`);
  return new Set(keys).size === keys.length ? terms.filter((term) => !isZero(term.coefficient)) : collect(terms);
}

const cellsOf = (columns: readonly Part[], rows: readonly Part[]): Term[][][] => rows.map((down) => columns.map((across) => multiply(across, down)));

/** The model at these arguments: the lesson's parts, with the learner's (or the lesson's) split applied. */
export function areaModelOf(args: JsonObject): AreaModel {
  const question = questionOf(args);
  const style = styleOf(args);
  const placeValue = args.split === "place_value";
  const notes: Note[] = [];
  let model: AreaModel;
  if (question === "product") {
    const { terms: first, parts: columns } = factorOf(args, "first", placeValue, style, notes);
    const { terms: second, parts: rows } = factorOf(args, "second", placeValue, style, notes);
    const product = multiply(first, second);
    model = {
      question, style, numbers: allConstant([...first, ...second]), columns, rows, cells: cellsOf(columns, rows), unsplit: false, view: "grid", product, notes,
      total: { kind: "equals", lhs: productText([asWritten(first), asWritten(second)], style), rhs: expressionText(product, style) },
    };
    // Split only for a first factor the lesson wrote as two positive whole parts (§3): never for parts made by place value.
    const two = first.length === 2 ? twoWhole(columns) : undefined;
    if (two) model.split = { axis: "columns", total: two[0] + two[1], first: two[0] };
  } else if (question === "side") {
    const side = termsOf(args, "first"), area = termsOf(args, "area");
    const rows = partsFor("first", side, placeValue, style, notes);
    const numbers = allConstant([...side, ...area]);
    const lhs = `${bracketed(numbers ? [termOf(sumOf(area))] : asWritten(area), style)} ÷ ${bracketed(numbers ? [termOf(sumOf(side))] : asWritten(side), style)}`;
    const base = { question, style, numbers, notes, view: "grid" as const };
    if (!collect(side).length) {
      notes.push({ flag: "zero_side", record: { field: "first", from: { side: 0 }, to: { cells: 1 }, reason: "the side is 0: an area cannot be divided by 0; the area is drawn as one cell" } });
      const areaText = expressionText(numbers ? [termOf(sumOf(area))] : collect(area), style);
      model = { ...base, columns: [[]], rows: [[termOf(ZERO)]], cells: [[numbers ? [termOf(sumOf(area))] : collect(area)]], unsplit: true, divideByZero: true, total: { kind: "divide_zero", lhs: areaText, rhs: "" } };
    } else {
      let columns: Part[], remainder: Term[] | undefined, quotient: Term[];
      if (numbers) {
        const result = divideNumbers(sumOf(area), sumOf(side));
        columns = result.strips.map((strip) => [termOf(strip)]);
        remainder = isZero(result.remainder) ? undefined : [termOf(result.remainder)];
        quotient = [termOf(result.quotient)];
      } else {
        const result = divideExpressions(area, side);
        columns = result.quotient.map((term) => [term]);
        remainder = result.remainder.length ? result.remainder : undefined;
        quotient = result.quotient;
      }
      const joined = joinParts(columns, AREA_LIMITS.parts);
      if (joined) {
        notes.push({ flag: "join_quotient", record: { field: "quotient", from: { parts: columns.length }, to: { parts: AREA_LIMITS.parts }, reason: `the quotient has more than ${AREA_LIMITS.parts} strips: the strips past the third are joined into the last (${sumText(joined, style)})` } });
        columns = joined;
      }
      const rhs = numbers ? numberText(quotient[0]!.coefficient, style) : expressionText(quotient, style);
      model = {
        ...base, columns, rows, cells: cellsOf(columns, rows), ...(remainder ? { remainder } : {}), unsplit: false, quotient,
        total: remainder ? { kind: "remainder", lhs, rhs, remainder: expressionText(remainder, style) } : { kind: "equals", lhs, rhs },
      };
    }
    const two = side.length === 2 ? twoWhole(rows) : undefined;
    if (two && !model.unsplit) model.split = { axis: "rows", total: two[0] + two[1], first: two[0] };
  } else {
    const area = termsOf(args, "area");
    if (placeValue) notes.push({ flag: "place_area", record: { field: "split", from: { split: "place_value" }, to: { split: "given" }, reason: "factor takes the sum's terms as written: nothing is split by place value" } });
    const numbers = allConstant(area);
    const written = area.filter((term) => !isZero(term.coefficient));
    const lhs = expressionText(written, style);
    const factored = factorSum(area);
    if (factored.kind === "factored") {
      let { columns, rows } = factored;
      const joined = joinParts(columns, AREA_LIMITS.parts);
      if (joined) {
        notes.push({ flag: "join_factor", record: { field: "area", from: { parts: columns.length }, to: { parts: AREA_LIMITS.parts }, reason: `a factor has more than ${AREA_LIMITS.parts} terms: the terms past the third are joined into the last (${sumText(joined, style)})` } });
        columns = joined;
      }
      rows = joinParts(rows, AREA_LIMITS.parts) ?? rows;
      model = { question, style, numbers, columns, rows, cells: cellsOf(columns, rows), unsplit: false, view: "grid", factored, notes, total: { kind: "equals", lhs, rhs: productText(factored.factors, style) } };
    } else {
      if (factored.kind === "single") notes.push({ flag: "single", record: { field: "area", from: { terms: written.length }, to: { cells: 1 }, reason: "one term or one number: there is nothing to factor; drawn as one cell" } });
      const kind: TotalKind = factored.kind === "single" ? "single" : numbers ? "no_common" : "no_factor";
      model = { question, style, numbers, columns: [[]], rows: [[]], cells: [[numbers ? written : collect(area)]], unsplit: true, view: "grid", factored, notes, total: { kind, lhs, rhs: "" } };
    }
  }
  if (args.view === "tiles") {
    const tiles = tilesFor(model);
    if (tiles) { model.view = "tiles"; model.tiles = tiles; }
    else notes.push({ flag: "tiles", record: { field: "view", from: { view: "tiles" }, to: { view: "grid" }, reason: "the parts are not whole numbers up to 12 or algebra tiles (x, y and whole numbers up to 12, a rectangle with tiles large enough to label): drawn as a grid" } });
  }
  return withSplit(model, args.first_split);
}

/** The letter a part's one term stands for along a side, when it is a tile's side: x, y or 1, with a whole coefficient to 12. */
function tileSide(part: Part): { letter: "x" | "y" | "1"; count: number; sign: 1 | -1 } | undefined {
  if (part.length !== 1) return undefined;
  const term = part[0]!;
  if (!isInteger(term.coefficient) || isZero(term.coefficient)) return undefined;
  const count = Math.abs(Number(term.coefficient.n));
  if (count > 12) return undefined;
  const letter = term.x === 1 && term.y === 0 ? "x" : term.x === 0 && term.y === 1 ? "y" : term.x === 0 && term.y === 0 ? "1" : undefined;
  return letter ? { letter, count, sign: term.coefficient.n < 0n ? -1 : 1 } : undefined;
}
const sideUnits = (side: { letter: "x" | "y" | "1"; count: number }) => side.count * (side.letter === "x" ? AREA_TILE_X : side.letter === "y" ? TILE_Y : 1);

/** Whether the tile view draws (§3, owner decision 7 (a)): unit squares, algebra tiles, or neither (the grid, recorded). */
function tilesFor(model: AreaModel): "units" | "algebra" | undefined {
  if (model.unsplit) return undefined;
  const sides = [...model.columns, ...model.rows].map(tileSide);
  if (sides.some((side) => !side)) return undefined;
  const across = model.columns.map((part) => sideUnits(tileSide(part)!)).reduce((a, b) => a + b, 0);
  const down = model.rows.map((part) => sideUnits(tileSide(part)!)).reduce((a, b) => a + b, 0);
  if (model.numbers) {
    // Two whole numbers to 12, every part positive: unit squares (the remainder a column one unit wide).
    const positive = sides.every((side) => side!.sign > 0);
    const remainderOk = !model.remainder || (model.remainder.length === 1 && isInteger(model.remainder[0]!.coefficient) && model.remainder[0]!.coefficient.n > 0n);
    return positive && remainderOk && across <= 12 && down <= 12 ? "units" : undefined;
  }
  if (model.remainder) return undefined;
  return rectangleUnit(across, down, AREA_TILES_BOX.width, AREA_TILES_BOX.height) >= RECTANGLE_LEAST_UNIT ? "algebra" : undefined;
}

/** The model with the Split slider's value: the first factor's two parts as `value` and the rest, the cells worked out again. */
function withSplit(model: AreaModel, value: unknown): AreaModel {
  if (!model.split || typeof value !== "number" || !Number.isFinite(value)) return model;
  const { total } = model.split;
  const first = Math.min(total - 1, Math.max(1, Math.round(value)));
  const parts: Part[] = [[termOf(first)], [termOf(total - first)]];
  const columns = model.split.axis === "columns" ? parts : model.columns;
  const rows = model.split.axis === "rows" ? parts : model.rows;
  return { ...model, columns, rows, cells: cellsOf(columns, rows), split: { ...model.split, first } };
}

const cellCount = (model: AreaModel) => (model.unsplit ? 1 : model.rows.length * model.columns.length + (model.remainder ? 1 : 0));

// --- Reading ---

const MIXED = /^\s*[+\-−–]?\s*\d+\s+\d+\s*[/／]\s*\d+\s*$/u;
/** A whole number written with thousands commas, as questions write them (1,717; 12,345): read without the commas. */
const GROUPED = /^\s*([+\-−–]?)\s*(\d{1,3}(?:,\d{3})+)(\.\d+)?\s*$/u;

/** Each row's coefficient read from its text (0039 §2's reader); a mixed number marks the card `mixed`. */
function read(args: JsonObject, fail: (path: string, message: string) => never, at: string): JsonObject {
  const out: JsonObject = { ...args };
  let mixed = false;
  for (const name of ROWS) {
    if (!Array.isArray(args[name])) continue;
    out[name] = (args[name] as JsonObject[]).map((row, index) => {
      const raw = row.coefficient;
      if (typeof raw !== "string") return row;
      const grouped = GROUPED.exec(raw);
      const text = grouped ? `${grouped[1]}${grouped[2]!.replace(/,/gu, "")}${grouped[3] ?? ""}` : raw;
      const number = readWrittenNumber(text);
      if ("problem" in number) fail(`${at}/${name}/${index}/coefficient`, `'coefficient' ${number.problem.replace("a number line cuts a whole into 1 to 24 parts", "a fraction's denominator is 1 to 24")}`);
      const value = number as { value: { n: number; d: number }; unit: { text: string } };
      if (MIXED.test(text)) mixed = true;
      return { ...row, coefficient: value.value.n / value.value.d, unit: value.unit.text };
    });
  }
  for (const name of WHOLES) {
    const stated = readWrittenTerms(args[name]);
    if ("problem" in stated) fail(`${at}/${name}`, `'${name}' ${stated.problem}`);
    if ("terms" in stated && stated.mixed) mixed = true;
  }
  if (mixed) out.mixed = true;
  return out;
}

/** A row's coefficient as text on its unit (what Coach tells later sections). */
function writtenAt(args: JsonObject, path: string): string | undefined {
  const [name, rowName, field] = path.split(".");
  if (!ROWS.includes(name as typeof ROWS[number]) || field !== "coefficient") return undefined;
  const row = rowsOf(args, name!).find((each) => each.name === rowName);
  return row ? writtenText(row.coefficient, unitOf(row.unit ?? "1"), args.mixed === true) : undefined;
}

// --- Settling the program's values ---

/**
 * The program's values kept in range (§8): a Split past the factor (or written where there is no two-part factor) and
 * more cells than the rectangle has are settled, recorded. Learner values are always within range already.
 */
function dependents(args: JsonObject, changed: string | undefined): { args: JsonObject; records: SettleRecord[] } {
  if (changed !== undefined && changed !== "first_split" && changed !== "cells") return { args, records: [] };
  const base = areaModelOf({ ...args, first_split: undefined } as JsonObject);
  const records: SettleRecord[] = [];
  let out = args;
  if (typeof args.cells === "number" && args.cells > cellCount(base)) {
    records.push({ field: "cells", from: { cells: args.cells }, to: { cells: cellCount(base) }, reason: `the rectangle has ${cellCount(base)} cells` });
    out = { ...out, cells: cellCount(base) };
  }
  if (typeof args.first_split === "number") {
    if (!base.split || base.split.total < 3) {
      records.push({ field: "first_split", from: { first_split: args.first_split }, to: {}, reason: "the first factor is not two whole numbers to split another way" });
      const { first_split: _gone, ...rest } = out;
      out = rest;
    } else {
      const to = Math.min(base.split.total - 1, Math.max(1, Math.round(args.first_split)));
      if (to !== args.first_split) {
        records.push({ field: "first_split", from: { first_split: args.first_split }, to: { first_split: to }, reason: `the first factor is ${base.split.total}: its first part is 1 to ${base.split.total - 1}` });
        out = { ...out, first_split: to };
      }
    }
  }
  return { args: out, records };
}

/**
 * The frame (§7): how many cells the rectangle has and the factor the Split slider splits, from the lesson's values
 * only (its parts are fixed once called). The records are §9's settlements, made once.
 */
function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const before = previous ?? {};
  const model = areaModelOf({ ...own, first_split: undefined } as JsonObject);
  const frame: JsonObject = {
    cells: cellCount(model), view: model.view,
    ...(model.split ? { split: { axis: model.split.axis, total: model.split.total, first: model.split.first } } : {}),
  };
  const records: SettleRecord[] = [];
  for (const note of model.notes) {
    frame[note.flag] = true;
    if (before[note.flag] !== true) records.push(note.record);
  }
  return { frame, records };
}

const splitOf = (frame: JsonObject) => (frame.split && typeof frame.split === "object" ? frame.split as { axis: string; total: number; first: number } : undefined);

function limits(_args: JsonObject, frame: JsonObject, address: ParameterAddress) {
  const name = address.parameter.name;
  if (name === "reveal") return { type: "boolean" as const };
  if (name === "cells") return { type: "integer" as const, min: 0, max: typeof frame.cells === "number" ? frame.cells : 1 };
  if (name === "first_split") {
    // Only for a first factor of two positive whole numbers (§3), and only with more than one way to split it.
    const split = splitOf(frame);
    return split && split.total >= 3 ? { type: "integer" as const, min: 1, max: split.total - 1 } : undefined;
  }
  return undefined;
}

// --- The picture ---

/** One part along a side as drawn: its text, its size, and for the tile view its unit squares or tiles. */
export interface AreaSide {
  text: string;
  size: number;
  negative: boolean;
  /** The part is the answer (side's quotient, factor's factors) and `reveal` is off: ? on the card. */
  hidden: boolean;
  /** Tile view: the side as so many lengths of x, y or 1. */
  tiles?: { letter: "x" | "y" | "1"; count: number; sign: 1 | -1 };
}
/** One cell: its partial product, whether it is filled yet (Cells) and whether it is kept back (?). */
export interface AreaCell {
  text: string;
  negative: boolean;
  hidden: boolean;
  filled: boolean;
  /** Tile view (algebra): the tile every piece of the cell is, and its sign. */
  tile?: { kind: TileKind; sign: 1 | -1 };
}

export interface AreaModelPicture {
  picture: "area_model";
  question: Question;
  view: "grid" | "tiles";
  tiles?: "units" | "algebra";
  columns: AreaSide[];
  rows: AreaSide[];
  cells: AreaCell[][];
  /** `side`: the remainder's column, one cell down the whole side, as wide as the remainder over the side. */
  remainder?: { cell: AreaCell; size: number; units?: number };
  unsplit: boolean;
  /**
   * The Split slider's factor: the text the widest part can have across the slider's whole range (its label or a cell
   * of it), so the plan keeps room for it in both parts and only the line between them moves.
   */
  split?: { axis: "columns" | "rows"; total: number; widest: string };
  /** The line under the rectangle: the total, quotient or factors (? while kept back), or why there are none. */
  total: { kind: TotalKind; lhs: string; rhs: string; remainder?: string; hidden: boolean };
  label?: string;
}

const cellText = (cell: Term[], style: NumberStyle) => expressionText(cell, style);

export function deriveAreaModel(args: JsonObject, frame: JsonObject): AreaModelPicture {
  const model = areaModelOf(args);
  const reveal = args.reveal !== false;
  const count = typeof frame.cells === "number" ? frame.cells : cellCount(model);
  const filledCount = typeof args.cells === "number" ? Math.max(0, Math.min(count, Math.round(args.cells))) : count;
  const { question, style } = model;
  // What is the answer, and so kept back while `reveal` is off (§17 item): product's cells; side's cells, quotient and
  // remainder; factor's factors (its cells are the sum as given).
  const cellsHidden = !reveal && question !== "factor";
  const columnsHidden = !reveal && (question === "side" || question === "factor") && !model.unsplit;
  const rowsHidden = !reveal && question === "factor" && !model.unsplit;
  const sideOf = (part: Part, hidden: boolean): AreaSide => {
    const tiles = model.view === "tiles" ? tileSide(part) : undefined;
    return { text: part.length ? expressionText(part, style) : "", size: partSize(part), negative: negativePart(part), hidden, ...(tiles ? { tiles } : {}) };
  };
  let at = 0;
  const cell = (content: Term[], across?: Part, down?: Part): AreaCell => {
    const index = at++;
    const tileKind = model.tiles === "algebra" && across && down ? tileOfProduct(across, down) : undefined;
    return { text: cellText(content, style), negative: negativePart(content), hidden: cellsHidden, filled: index < filledCount, ...(tileKind ? { tile: tileKind } : {}) };
  };
  const cells = model.cells.map((row, r) => row.map((content, c) => cell(content, model.columns[c], model.rows[r])));
  const all = filledCount >= count;
  const sideTotal = partSize(model.rows.flat());
  const remainder = model.remainder ? {
    cell: cell(model.remainder),
    size: model.numbers ? Math.abs(rnum(model.remainder[0]!.coefficient)) / Math.max(1e-9, sideTotal) : partSize(model.remainder) / Math.max(1e-9, sideTotal),
    ...(model.tiles === "units" ? { units: Number(model.remainder[0]!.coefficient.n) } : {}),
  } : undefined;
  if (remainder) remainder.cell.hidden = !reveal;
  return {
    picture: "area_model", question, view: model.view, ...(model.tiles ? { tiles: model.tiles } : {}),
    columns: model.columns.map((part) => sideOf(part, columnsHidden)),
    rows: model.rows.map((part) => sideOf(part, rowsHidden)),
    cells, ...(remainder ? { remainder } : {}), unsplit: model.unsplit,
    ...(model.split ? { split: { axis: model.split.axis, total: model.split.total, widest: widestSplitText(model) } } : {}),
    total: { ...model.total, hidden: !(reveal && all) },
    ...(typeof args.title === "string" ? { label: args.title } : {}),
  };
}

/** The tile every piece of a cell is (a length times a length: x², xy, y², x, y or 1) and its sign. */
function tileOfProduct(across: Part, down: Part): { kind: TileKind; sign: 1 | -1 } | undefined {
  const a = tileSide(across), b = tileSide(down);
  if (!a || !b) return undefined;
  const power = (letter: string, of: string) => (letter === of ? 1 : 0);
  const kind = tileKindOf(power(a.letter, "x") + power(b.letter, "x"), power(a.letter, "y") + power(b.letter, "y"));
  return kind ? { kind, sign: (a.sign * b.sign) as 1 | -1 } : undefined;
}

/** The widest text a split part can show across the slider's range: its label at total − 1, or a cell of it. */
function widestSplitText(model: AreaModel): string {
  if (!model.split) return "";
  const big = termOf(model.split.total - 1);
  const others = model.split.axis === "columns" ? model.rows : model.columns;
  const texts = [numberText(big.coefficient, model.style), ...others.map((part) => cellText(multiply([big], part), model.style))];
  return texts.reduce((widest, text) => (text.length > widest.length ? text : widest), "");
}

// --- Words for the line under the rectangle (one writer for the card and the facts) ---

/** The line's source texts, by kind (the runtime writes them in the board's language). */
export const AREA_TOTAL_SOURCES: Readonly<Record<TotalKind, string>> = {
  equals: "{lhs} = {rhs}",
  remainder: "{lhs} = {rhs} 余 {remainder}",
  no_factor: "{lhs}：在整数范围内不能分解",
  no_common: "{lhs}：没有大于 1 的公因数",
  single: "{lhs}：只有一项，不用分解",
  divide_zero: "{lhs} ÷ 0：不能除以 0",
};
/** The same lines in English, as the facts write them. */
const AREA_TOTAL_FACTS: Readonly<Record<TotalKind, string>> = {
  equals: "{lhs} = {rhs}",
  remainder: "{lhs} = {rhs} r {remainder}",
  no_factor: "{lhs}: does not factor over the integers",
  no_common: "{lhs}: no common factor greater than 1",
  single: "{lhs}: one term, nothing to factor",
  divide_zero: "{lhs} ÷ 0: cannot divide by 0",
};

/** The line's template and values: while kept back, `{lhs} = ?` (the question, its answer ?). */
export function areaTotalLine(total: AreaModelPicture["total"] | (AreaModel["total"] & { hidden?: boolean })): { source: string; kind: TotalKind; values: Record<string, string> } {
  if (total.hidden) {
    const lhs = total.kind === "divide_zero" ? `${total.lhs} ÷ 0` : total.lhs;
    return { source: AREA_TOTAL_SOURCES.equals, kind: "equals", values: { lhs, rhs: "?" } };
  }
  return { source: AREA_TOTAL_SOURCES[total.kind], kind: total.kind, values: { lhs: total.lhs, rhs: total.rhs, remainder: total.remainder ?? "" } };
}
const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/gu, (token, name: string) => values[name] ?? token);

// --- Facts ---

function facts(args: JsonObject): ComponentFact[] {
  const model = areaModelOf(args);
  const { style } = model;
  const line = areaTotalLine({ ...model.total, hidden: false });
  const sentence = fill(AREA_TOTAL_FACTS[line.kind], line.values);
  const value = (terms: readonly Term[]) => (model.numbers && terms.length <= 1 ? rnum(terms[0]?.coefficient ?? ZERO) : expressionText(terms, style));
  // Each cell as a part times a part: product's first factor across times its second down; side's side given times a strip.
  const partsText = model.cells.flatMap((row, r) => row.map((content, c) => {
    const across = bracketed(model.columns[c]!, style), down = bracketed(model.rows[r]!, style);
    return `${model.question === "side" ? `${down} × ${across}` : `${across} × ${down}`} = ${cellText(content, style)}`;
  })).join(", ");
  const cellsSum = sumText(model.cells.flat(), style);
  if (model.question === "product") {
    const product = model.product ?? [];
    const full = `${model.total.lhs} = ${cellsSum} = ${expressionText(product, style)}`;
    return [
      { name: "parts", value: partsText, text: partsText, meaning: "each cell's partial product: a part of the first factor times a part of the second" },
      { name: "total", value: value(product), text: expressionText(product, style), meaning: "the product: the partial products added, like terms collected" },
      { name: "sentence", value: full, text: full, meaning: "the product as the partial products added" },
    ];
  }
  if (model.question === "side") {
    if (model.divideByZero) {
      return [
        { name: "quotient", value: null, text: "", meaning: "there is none: the side is 0, and an area cannot be divided by 0" },
        { name: "sentence", value: sentence, text: sentence, meaning: "why there is no other side" },
      ];
    }
    const quotient = model.quotient ?? [];
    // Numbers: the strips added, then the quotient (100 + 30 + 2 = 132); an expression's strips are its quotient's terms.
    const strips = model.numbers && model.columns.length > 1 ? `${sumText(model.columns, style)} = ` : "";
    const full = model.total.kind === "remainder" ? `${model.total.lhs} = ${strips}${model.total.rhs} r ${model.total.remainder}` : `${model.total.lhs} = ${strips}${model.total.rhs}`;
    return [
      { name: "quotient", value: value(quotient), text: model.total.rhs, meaning: "the other side: the area divided by the side given" },
      { name: "remainder", value: model.remainder ? value(model.remainder) : 0, text: model.total.remainder ?? "0", meaning: "what is left of the area after the strips (drawn as a last column)" },
      ...(model.cells.length && model.columns.length ? [{ name: "parts", value: partsText, text: partsText, meaning: "each strip's area: the side given times a strip of the other side" } as ComponentFact] : []),
      { name: "sentence", value: full, text: full, meaning: "the division strip by strip" },
    ];
  }
  const factored = model.factored!;
  const factorsText = factored.kind === "factored" ? productText(factored.factors, style) : model.total.kind === "no_common" ? "no common factor greater than 1" : model.total.kind === "single" ? "one term: nothing to factor" : "does not factor over the integers";
  return [
    { name: "factors", value: factorsText, text: factorsText, meaning: factored.kind === "factored" ? "the sum as a product of its factors" : "why the sum is drawn as it is, in one cell" },
    { name: "gcf", value: model.numbers && isConstant(factored.gcf) ? rnum(factored.gcf.coefficient) : termText(factored.gcf, style), text: termText(factored.gcf, style), meaning: "the greatest common factor of the terms (1 when there is none)" },
    { name: "sentence", value: sentence, text: sentence, meaning: "the sum and its factors" },
  ];
}

/** Cells: "3 / 4" (filled of all); Split: "5 + 2" (§14). */
function valueText(args: JsonObject, frame: JsonObject, address: ParameterAddress, value: unknown): string | undefined {
  const name = address.parameter.name;
  if (name === "cells") return `${typeof value === "number" ? Math.round(value) : 0} / ${typeof frame.cells === "number" ? frame.cells : 0}`;
  if (name === "first_split") {
    const split = splitOf(frame);
    if (!split) return undefined;
    const first = typeof value === "number" ? Math.min(split.total - 1, Math.max(1, Math.round(value))) : split.first;
    const style = styleOf(args);
    return `${numberText(rational(first), style)} + ${numberText(rational(split.total - first), style)}`;
  }
  return undefined;
}

/** Cells unset: all of them; Split unset: the lesson's own split (§3). */
function unset(_args: JsonObject, address: ParameterAddress, frame: JsonObject): unknown {
  if (address.parameter.name === "cells") return typeof frame.cells === "number" ? frame.cells : undefined;
  if (address.parameter.name === "first_split") return splitOf(frame)?.first;
  return undefined;
}

export const AREA_MODEL_COMPONENT: ComponentDefinition = {
  id: AREA_MODEL_COMPONENT_ID,
  major: 1,
  feature: AREA_MODEL_COMPONENT_FEATURE,
  plugin: { id: "math", version: ALGEBRA_AREA_PLUGIN_VERSION },
  meaning: "a rectangle cut by the parts of two factors (numbers, or terms in x and y): the partial products and their total, a missing side found strip by strip with any remainder, or a sum factorised",
  signature: SIGNATURE,
  labels: { first_split: "拆分", cells: "填格子", reveal: "写出答案" },
  valid: () => true,
  dependents,
  settle,
  limits,
  unset,
  derive: (args, frame) => deriveAreaModel(args, frame) as unknown as JsonObject,
  written: { read, text: writtenAt },
  facts,
  valueText,
  // A quotient's strips and remainder are the answer, so how many cells there are ("0 / 2") is held back with them.
  withholds: (args) => (args.reveal === false ? (args.question === "side" ? ["cells"] : []) : undefined),
};

