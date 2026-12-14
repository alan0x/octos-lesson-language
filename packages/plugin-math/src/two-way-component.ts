/**
 * `math/two_way@1` (decision 0043 §4): a two-way table of counts, two variables of 2 or 3 categories each. The model writes
 * the categories, the counts the question gives (cells, row totals, column totals, the table's total) and names the
 * question: `missing` (the counts not given), `probability` (the event's, of the whole table) or `given` (the event's,
 * with the given rows or columns as the whole). The program finishes the table from what is given (each row, column and
 * total that has one count left is worked out, until nothing changes), works out the event's cells from the per-row
 * marks, the whole, and the share in lowest terms (decimal, percent), and keeps the answer as "?" while `reveal` is off.
 * The learner's `whole` greys everything outside the given whole, and the share written follows it (unset: the question's
 * own whole; owner 2026-12-13); the facts state the question's answer. The card's size comes from the lesson's
 * categories and view only.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, ParameterLimits, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { PROBABILITY_SETS_PLUGIN_VERSION } from "./chance-component.js";
import type { EventWords } from "./event-words.js";

export const TWO_WAY_COMPONENT_ID = "math/two_way";
export const TWO_WAY_COMPONENT_FEATURE = "plugin:math/two-way@1";
const QUESTIONS = ["missing", "probability", "given"] as const;
export type TwoWayQuestion = typeof QUESTIONS[number];
const count = (name: string, meaning: string): ComponentParameter => ({ name, meaning, type: "integer", required: false, allowed: { min: 0, max: 100000 }, access: "hidden" });
const marks = (): ComponentParameter[] => [
  { name: "event", meaning: "probability, given: the event takes this category", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "given", meaning: "given: this category is the whole", type: "boolean", required: false, default: false, access: "hidden" },
];
const SIGNATURE: readonly ComponentParameter[] = [
  { name: "question", meaning: "what the question asks: missing (the counts not given), probability (the event's, of the whole table) or given (the event's, with the given row or column as the whole)", type: "choice", required: true, allowed: { choices: QUESTIONS }, access: "hidden" },
  { name: "rows", meaning: "the first variable's categories, one row each, with the counts the question gives", type: "rows", required: true, allowed: { min_rows: 2, max_rows: 3 }, access: "hidden",
    rows: { fields: [
      { name: "label", meaning: "the category", type: "text", required: true, allowed: { max_length: 24 }, access: "hidden" },
      count("first", "the count in the first column, when given"), count("second", "in the second column, when given"), count("third", "in the third column, when given"),
      count("total", "the row's total, when given"), ...marks(),
    ] } },
  { name: "columns", meaning: "the second variable's categories, one row each", type: "rows", required: true, allowed: { min_rows: 2, max_rows: 3 }, access: "hidden",
    rows: { fields: [
      { name: "label", meaning: "the category", type: "text", required: true, allowed: { max_length: 24 }, access: "hidden" },
      count("total", "the column's total, when given"), ...marks(),
    ] } },
  count("total", "the whole table's total, when given"),
  { name: "join", meaning: "probability: and (the marked row's and column's cell) or or (either)", type: "choice", required: false, allowed: { choices: ["and", "or"] }, access: "hidden" },
  { name: "not", meaning: "the event is every count the marks do not take", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "view", meaning: "table, or venn (two yes-or-no variables: two circles of counts)", type: "choice", required: false, default: "table", allowed: { choices: ["table", "venn"] }, access: "hidden" },
  { name: "whole", meaning: "the learner's: the table, or the given row or column, as the whole; unset, the question's own (given: the given row or column; else the table)", type: "choice", required: false, allowed: { choices: ["table", "given"] }, access: "adjustable", program: true, model: "none" },
  { name: "reveal", meaning: "the answer written; off, it is ?", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the picture's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
];

// --- Reading the arguments ---

const questionOf = (args: JsonObject): TwoWayQuestion => ((QUESTIONS as readonly string[]).includes(String(args.question)) ? args.question as TwoWayQuestion : "missing");
const listOf = (value: unknown): JsonObject[] => (Array.isArray(value) ? value.filter((row): row is JsonObject => typeof row === "object" && row !== null) : []);
/** The categories each way: the rows written, 2 to 3 (core refuses fewer than 2 and more than 3). */
const rowsOf = (args: JsonObject) => listOf(args.rows).slice(0, 3);
const columnsOf = (args: JsonObject) => listOf(args.columns).slice(0, 3);
const labelOf = (row: JsonObject) => (typeof row.label === "string" ? row.label.trim() : "");
/** A count as written: a whole number from 0; anything else is not given. */
const countOf = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value) : undefined);
const CELL_FIELDS = ["first", "second", "third"] as const;

// --- Writing numbers (one writer for the card and the facts) ---

/** A count as the card writes it: 1,234. */
export function twoWayCountText(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/gu, ",");
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
/** n/d as a decimal: exact to 3 places, else rounded (`exact` false). */
function decimalOf(n: number, d: number, places: number): { text: string; exact: boolean } {
  const scale = 10 ** places;
  const exact = (n * scale) % d === 0;
  const rounded = Math.round((n * scale) / d) / scale;
  return { text: String(Number(rounded.toFixed(places))), exact };
}

/**
 * A share as the card and the facts write it: the counts, then lowest terms when they differ, then the decimal and the
 * percent, each after = (exact) or ≈ (rounded): "12/30 = 2/5 = 0.4 = 40%", "1/3 ≈ 0.333 ≈ 33.3%", "0/12 = 0 = 0%".
 */
export function twoWayShareText(n: number, d: number): string {
  const divisor = gcd(n, d) || 1;
  const terms: Array<{ text: string; exact: boolean }> = [{ text: `${twoWayCountText(n)}/${twoWayCountText(d)}`, exact: true }];
  const lowest = d / divisor === 1 ? twoWayCountText(n / divisor) : `${twoWayCountText(n / divisor)}/${twoWayCountText(d / divisor)}`;
  if (lowest !== terms[0]!.text) terms.push({ text: lowest, exact: true });
  const decimal = decimalOf(n, d, 3);
  if (decimal.text !== terms.at(-1)!.text) terms.push(decimal);
  const percent = decimalOf(n * 100, d, 1);
  terms.push({ text: `${percent.text}%`, exact: percent.exact });
  return terms.map((term, index) => (index === 0 ? term.text : `${term.exact ? "=" : "≈"} ${term.text}`)).join(" ");
}

// --- The table: what is given, finished by the program (§4) ---

export type TwoWayState = "given" | "worked" | "unknown";
/** One count of the table: its value when known, how it is known, and the stated value when a stated total disagrees. */
export interface TwoWaySlot { value?: number; state: TwoWayState; stated?: number }

export interface TwoWayTable {
  rows: string[];
  columns: string[];
  cells: TwoWaySlot[][];
  rowTotals: TwoWaySlot[];
  columnTotals: TwoWaySlot[];
  total: TwoWaySlot;
  /** Stated totals that disagree with the counts: drawn as worked out (or ? when they cannot be), the stated value kept. */
  disagree: Array<{ name: string; stated: number; value?: number }>;
  /** Third counts written for rows when the table has two columns: not used. */
  thirdUnused: Array<{ row: string; value: number }>;
}

/**
 * The variables in one list: the cells by row, the row totals, the column totals, the table's total; and the sums
 * that hold between them (each row, each column, the row totals, the column totals, every cell).
 */
function layout(R: number, C: number) {
  const cell = (r: number, c: number) => r * C + c;
  const rowTotal = (r: number) => R * C + r;
  const columnTotal = (c: number) => R * C + R + c;
  const total = R * C + R + C;
  const range = (n: number) => Array.from({ length: n }, (_, index) => index);
  const sums: Array<{ parts: number[]; sum: number }> = [
    ...range(R).map((r) => ({ parts: range(C).map((c) => cell(r, c)), sum: rowTotal(r) })),
    ...range(C).map((c) => ({ parts: range(R).map((r) => cell(r, c)), sum: columnTotal(c) })),
    { parts: range(R).map(rowTotal), sum: total },
    { parts: range(C).map(columnTotal), sum: total },
    { parts: range(R * C), sum: total },
  ];
  return { cell, rowTotal, columnTotal, total, size: total + 1, sums };
}

/**
 * Every count the known ones fix, until nothing changes: a sum with one count left is that count; a sum whose rest is 0
 * makes every count left 0 (counts are never below 0). A sum that cannot hold (a count below 0, or a full sum that
 * does not add up) is a conflict.
 */
function propagate(known: ReadonlyArray<number | undefined>, sums: ReadonlyArray<{ parts: number[]; sum: number }>): { values: Array<number | undefined>; conflict: boolean } {
  const values = known.slice();
  let changed = true;
  while (changed) {
    changed = false;
    for (const { parts, sum } of sums) {
      let given = 0;
      const open: number[] = [];
      for (const part of parts) { const value = values[part]; if (value === undefined) open.push(part); else given += value; }
      const whole = values[sum];
      if (whole === undefined) {
        if (!open.length) { values[sum] = given; changed = true; }
        continue;
      }
      const rest = whole - given;
      if (rest < 0 || (!open.length && rest !== 0)) return { values, conflict: true };
      if (open.length === 1 || (open.length > 1 && rest === 0)) {
        for (const part of open) values[part] = open.length === 1 ? rest : 0;
        changed = true;
      }
    }
  }
  return { values, conflict: false };
}

/**
 * The table finished from what is given (§4): the given cells always as given; then each stated total in turn (the
 * rows', the columns', the table's), kept when it agrees with what is kept so far, else recorded as disagreeing and
 * worked out from the counts instead; then every count the kept ones fix. The rest stays unknown (?).
 */
export function solveTwoWay(args: JsonObject): TwoWayTable {
  const rowArgs = rowsOf(args), columnArgs = columnsOf(args);
  const R = rowArgs.length, C = columnArgs.length;
  const at = layout(R, C);
  const rows = rowArgs.map(labelOf), columns = columnArgs.map(labelOf);
  const accepted: Array<number | undefined> = Array.from({ length: at.size }, () => undefined);
  const thirdUnused: TwoWayTable["thirdUnused"] = [];
  rowArgs.forEach((row, r) => {
    CELL_FIELDS.forEach((field, c) => {
      const value = countOf(row[field]);
      if (value === undefined) return;
      if (c >= C) thirdUnused.push({ row: rows[r]!, value });
      else accepted[at.cell(r, c)] = value;
    });
  });
  const stated: Array<{ index: number; value: number; name: string }> = [];
  rowArgs.forEach((row, r) => { const value = countOf(row.total); if (value !== undefined) stated.push({ index: at.rowTotal(r), value, name: `the ${rows[r]} total` }); });
  columnArgs.forEach((column, c) => { const value = countOf(column.total); if (value !== undefined) stated.push({ index: at.columnTotal(c), value, name: `the ${columns[c]} total` }); });
  const grand = countOf(args.total);
  if (grand !== undefined) stated.push({ index: at.total, value: grand, name: "the table's total" });
  const rejected: typeof stated = [];
  for (const each of stated) {
    const trial = accepted.slice();
    trial[each.index] = each.value;
    if (propagate(trial, at.sums).conflict) rejected.push(each);
    else accepted[each.index] = each.value;
  }
  const { values } = propagate(accepted, at.sums);
  const slot = (index: number): TwoWaySlot => {
    const value = values[index];
    const state: TwoWayState = accepted[index] !== undefined ? "given" : value !== undefined ? "worked" : "unknown";
    const disagreeing = rejected.find((each) => each.index === index);
    return { ...(value !== undefined ? { value } : {}), state, ...(disagreeing ? { stated: disagreeing.value } : {}) };
  };
  return {
    rows, columns,
    cells: rows.map((_, r) => columns.map((__, c) => slot(at.cell(r, c)))),
    rowTotals: rows.map((_, r) => slot(at.rowTotal(r))),
    columnTotals: columns.map((_, c) => slot(at.columnTotal(c))),
    total: slot(at.total),
    disagree: rejected.map((each) => ({ name: each.name, stated: each.value, ...(values[each.index] !== undefined ? { value: values[each.index] } : {}) })),
    thirdUnused,
  };
}

/** Every count of the table not known: by name, for the facts. */
function unknownNames(table: TwoWayTable): string[] {
  const out: string[] = [];
  table.cells.forEach((line, r) => line.forEach((slot, c) => { if (slot.state === "unknown") out.push(`${table.rows[r]}, ${table.columns[c]}`); }));
  table.rowTotals.forEach((slot, r) => { if (slot.state === "unknown") out.push(`the ${table.rows[r]} total`); });
  table.columnTotals.forEach((slot, c) => { if (slot.state === "unknown") out.push(`the ${table.columns[c]} total`); });
  if (table.total.state === "unknown") out.push("the table's total");
  return out;
}

/**
 * How many counts a set of cells holds: their sum when every one is known; else, from the known totals (a row's,
 * a column's, the table's, each taken once, added or taken away) and the known cells, when they add up to exactly
 * these cells (a row's count from its total alone). Undefined when the counts do not fix it.
 */
export function twoWayCellsCount(table: TwoWayTable, set: readonly (readonly boolean[])[]): number | undefined {
  const R = table.rows.length, C = table.columns.length;
  const open: Array<[number, number]> = [];
  let sum = 0;
  for (let r = 0; r < R; r += 1) for (let c = 0; c < C; c += 1) {
    if (table.cells[r]![c]!.value === undefined) open.push([r, c]);
    else if (set[r]![c]) sum += table.cells[r]![c]!.value!;
  }
  if (!open.length) return sum;
  const totals = [...table.rowTotals, ...table.columnTotals, table.total];
  const choices = totals.map((slot) => (slot.value === undefined ? [0] : [0, 1, -1]));
  const k = new Array<number>(totals.length).fill(0);
  const weight = (r: number, c: number) => k[r]! + k[R + c]! + k[R + C]!;
  const search = (index: number): number | undefined => {
    if (index === totals.length) {
      if (!open.every(([r, c]) => weight(r, c) === (set[r]![c] ? 1 : 0))) return undefined;
      let value = totals.reduce((acc, slot, at) => acc + (k[at] ? k[at]! * slot.value! : 0), 0);
      for (let r = 0; r < R; r += 1) for (let c = 0; c < C; c += 1) {
        const cell = table.cells[r]![c]!.value;
        if (cell !== undefined) value += ((set[r]![c] ? 1 : 0) - weight(r, c)) * cell;
      }
      return value;
    }
    for (const choice of choices[index]!) {
      k[index] = choice;
      const found = search(index + 1);
      if (found !== undefined) return found;
    }
    k[index] = 0;
    return undefined;
  };
  return search(0);
}

// --- The event and the whole ---

const marked = (rows: JsonObject[], field: "event" | "given") => rows.map((row) => row[field] === true);
export const twoWayJoin = (args: JsonObject): "and" | "or" => (args.join === "or" ? "or" : "and");
const hasGiven = (args: JsonObject) => [...marked(rowsOf(args), "given"), ...marked(columnsOf(args), "given")].some(Boolean);
const hasEvent = (args: JsonObject) => [...marked(rowsOf(args), "event"), ...marked(columnsOf(args), "event")].some(Boolean);

/**
 * Whether `join` decides the event (decision 0043 §20, owner 2026-12-14): the question is probability or given and both a
 * row and a column carry event marks. Given marks never count (the given rows and columns are always together); missing
 * asks no event.
 */
export function twoWayJoinDecides(args: JsonObject): boolean {
  return questionOf(args) !== "missing" && marked(rowsOf(args), "event").some(Boolean) && marked(columnsOf(args), "event").some(Boolean);
}

/** `join` needed: where it decides the event, the call writes it (no default; §20). */
function required(args: JsonObject): Array<{ parameter: string; reason: string; recorded: string }> {
  return twoWayJoinDecides(args)
    ? [{ parameter: "join", recorded: "and", reason: "a row and a column both carry event marks, so the event is and (the cells in both) or or (the cells in either)" }]
    : [];
}

/**
 * A new card's event and counts (decision 0043 §20, owner 2026-12-14): a probability or given question marks its event's
 * row or column, and gives the counts that work out its answer, when the card is created (event marks and counts are
 * hidden: no later set can add them). A recorded call played back is never asked, and draws as before (the whole table;
 * the answer ?). A missing question is never asked: its counts are what the question leaves out.
 */
function validNew(args: JsonObject): true | { reason: string } {
  const question = questionOf(args);
  if (question === "missing") return true;
  if (!hasEvent(args)) return { reason: `question is ${question} and no row or column carries event: true: the event's row or column is marked event: true when the card is created, as a later set cannot mark it; reveal: false writes the answer as ? until a later section turns it on` };
  if (twoWayAnswer(args).kind !== "unknown") return true;
  return { reason: `question is ${question} and the counts given do not work out the answer (unknown: ${unknownNames(solveTwoWay(args)).join("; ")}): the counts are written in rows and columns when the table is created, as a later set cannot add them; reveal: false writes the answer as ? until a later section turns it on` };
}

/** The event as data (§20): the marked rows' and columns' labels, the connective (with both marked), not. */
export function twoWayEventWords(args: JsonObject): EventWords {
  const not = args.not === true;
  const groups = ([["rows", rowsOf(args)], ["columns", columnsOf(args)]] as const).flatMap(([axis, list]) => {
    const labels = list.filter((row) => row.event === true).map(labelOf);
    return labels.length ? [{ axis, labels }] : [];
  });
  if (!groups.length) return { kind: "none", not };
  return { kind: "marks", not, join: groups.length > 1 ? twoWayJoin(args) : null, groups };
}

/**
 * The event's cells (§4): `and`, the cells in the marked rows and the marked columns (a way with no marks takes every
 * category); `or`, the cells in a marked row or a marked column; nothing marked, the whole table; `not`, every other cell.
 */
export function twoWayEventCells(args: JsonObject): boolean[][] {
  const rows = marked(rowsOf(args), "event"), columns = marked(columnsOf(args), "event");
  const anyRow = rows.some(Boolean), anyColumn = columns.some(Boolean);
  const or = twoWayJoin(args) === "or";
  return rows.map((rowMark) => columns.map((columnMark) => {
    const inside = !anyRow && !anyColumn ? true : or ? rowMark || columnMark : (anyRow ? rowMark : true) && (anyColumn ? columnMark : true);
    return args.not === true ? !inside : inside;
  }));
}

/** The whole's cells: the given rows and columns, together (their union); none given, the whole table. */
export function twoWayWholeCells(args: JsonObject): boolean[][] {
  const rows = marked(rowsOf(args), "given"), columns = marked(columnsOf(args), "given");
  const any = rows.some(Boolean) || columns.some(Boolean);
  return rows.map((rowMark) => columns.map((columnMark) => !any || rowMark || columnMark));
}

/** The event in words, for the facts: "Boys and Cats", "not (Boys or Cats)", "the whole table". */
function eventText(args: JsonObject): string {
  const rows = rowsOf(args), columns = columnsOf(args);
  const named = (list: JsonObject[]) => list.filter((row) => row.event === true).map(labelOf).join(" or ");
  const rowPart = named(rows), columnPart = named(columns);
  const glue = twoWayJoin(args) === "or" ? " or " : " and ";
  const both = rowPart && columnPart ? (rowPart.includes(" or ") ? `(${rowPart})` : rowPart) + glue + (columnPart.includes(" or ") ? `(${columnPart})` : columnPart) : rowPart || columnPart;
  const base = both || "the whole table";
  return args.not === true ? `not (${base})` : base;
}
function wholeText(args: JsonObject): string {
  const given = [...rowsOf(args), ...columnsOf(args)].filter((row) => row.given === true).map(labelOf);
  return given.length ? given.join(" or ") : "the whole table";
}

// --- The answer ---

export type TwoWayAnswer =
  | { kind: "counts"; complete: boolean }
  | { kind: "share"; numerator: number; denominator: number; text: string }
  | { kind: "zero" }
  | { kind: "unknown" };

/** The question's answer from the lesson's values (§4): never the learner's `whole` or `reveal`. */
export function twoWayAnswer(args: JsonObject, table = solveTwoWay(args)): TwoWayAnswer {
  const question = questionOf(args);
  if (question === "missing") return { kind: "counts", complete: unknownNames(table).length === 0 };
  const event = twoWayEventCells(args);
  const whole = question === "given" ? twoWayWholeCells(args) : event.map((line) => line.map(() => true));
  const numerator = twoWayCellsCount(table, event.map((line, r) => line.map((inside, c) => inside && whole[r]![c]!)));
  const denominator = twoWayCellsCount(table, whole);
  if (denominator === 0) return { kind: "zero" };
  if (numerator === undefined || denominator === undefined) return { kind: "unknown" };
  return { kind: "share", numerator, denominator, text: twoWayShareText(numerator, denominator) };
}

/** The whole the learner has chosen (`whole`), or unset the question's own: given with a given mark, the given; else the table. */
export function twoWayWholeChoice(args: JsonObject): "table" | "given" {
  if (!hasGiven(args)) return "table";
  if (args.whole === "given" || args.whole === "table") return args.whole;
  return questionOf(args) === "given" ? "given" : "table";
}

/**
 * The share the card writes (owner 2026-12-13, 0043 §17.9: it follows the learner's whole): the event within the whole
 * the learner chose; with the question's own whole it is the question's answer (`twoWayAnswer`, which the facts state).
 */
export function twoWayShownAnswer(args: JsonObject, table = solveTwoWay(args)): TwoWayAnswer {
  const question = questionOf(args);
  if (question === "missing") return twoWayAnswer(args, table);
  const event = twoWayEventCells(args);
  const whole = twoWayWholeChoice(args) === "given" ? twoWayWholeCells(args) : event.map((line) => line.map(() => true));
  const numerator = twoWayCellsCount(table, event.map((line, r) => line.map((inside, c) => inside && whole[r]![c]!)));
  const denominator = twoWayCellsCount(table, whole);
  if (denominator === 0) return { kind: "zero" };
  if (numerator === undefined || denominator === undefined) return { kind: "unknown" };
  return { kind: "share", numerator, denominator, text: twoWayShareText(numerator, denominator) };
}

// --- Settling ---

/**
 * The frame (§7): the categories each way and the view drawn, from the lesson's values only (the learner's `whole`
 * and `reveal` never reach it). Each value the card cannot use as written is recorded once.
 */
function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const before = previous ?? {};
  const records: SettleRecord[] = [];
  const R = rowsOf(own).length, C = columnsOf(own).length;
  const venn = own.view === "venn" && R === 2 && C === 2;
  const frame: JsonObject = { rows: R, columns: C, view: venn ? "venn" : "table" };
  const note = (flag: string, record: SettleRecord) => { frame[flag] = true; if (before[flag] !== true) records.push(record); };
  if (own.view === "venn" && !venn) note("venn_table", { field: "view", from: { view: "venn", rows: R, columns: C }, to: { view: "table" }, reason: "two circles show two yes-or-no variables (2 × 2): the table is drawn" });
  const table = solveTwoWay(own);
  if (table.thirdUnused.length) note("third_unused", { field: "rows", from: { third: table.thirdUnused.map((each) => `${each.row}: ${each.value}`).join("; ") }, to: { third: null }, reason: "a third count with two columns: not used" });
  if (table.disagree.length) note("disagree", { field: "total", from: { stated: table.disagree.map((each) => `${each.name}: ${each.stated}`).join("; ") }, to: { written: table.disagree.map((each) => `${each.name}: ${each.value ?? "?"}`).join("; ") }, reason: "a stated total disagrees with the counts: the cells as given, the worked-out total written" });
  const unknown = unknownNames(table);
  if (unknown.length) note("not_enough", { field: "rows", from: { unknown: unknown.join("; ") }, to: { drawn: "?" }, reason: "not enough counts to work these out" });
  const question = questionOf(own);
  if (question === "missing" && (hasEvent(own) || hasGiven(own))) note("marks_unused", { field: "question", from: { question }, to: { marks: null }, reason: "missing asks for counts: the event and given marks are not used" });
  if (question !== "missing" && !hasEvent(own)) note("nothing_marked", { field: "rows", from: { event: null }, to: { event: "the whole table" }, reason: "no category is marked: the event is the whole table" });
  if (question === "given" && !hasGiven(own)) note("no_given", { field: "rows", from: { given: null }, to: { whole: "the whole table" }, reason: "given with no given mark: the whole is the table" });
  if (question === "probability" && hasGiven(own)) note("given_unused", { field: "question", from: { question }, to: { whole: "the whole table" }, reason: "probability is of the whole table: the given marks are outlined, not used in the answer" });
  const answer = twoWayAnswer(own, table);
  if (answer.kind === "zero") note("whole_zero", { field: "question", from: { question }, to: { share: null }, reason: question === "given" ? "the whole is 0: the share is not written" : "the table's total is 0: the probability is not written" });
  if (answer.kind === "unknown") note("share_unknown", { field: "question", from: { question }, to: { share: null }, reason: "not enough counts to work out the share" });
  return { frame, records };
}

/** The learner's controls (§8): `whole`, greyed when there is no given mark (never hidden); `reveal`. */
function limits(args: JsonObject, _frame: JsonObject, address: ParameterAddress): ParameterLimits | undefined {
  const name = address.parameter.name;
  if (name === "reveal") return { type: "boolean" };
  if (name === "whole") return { type: "choice", choices: ["table", "given"], ...(hasGiven(args) ? {} : { disabled: true }) };
  return undefined;
}

// --- The picture ---

/** One count as drawn: its text (? while unknown, or while hidden), how it is known, and whether the answer hides it. */
export interface TwoWayCount { text: string; state: TwoWayState; hidden: boolean }

/** The picture (language-free, decision 0043 §9): the counts, the event, the whole, the answer; the view writes the words. */
export interface TwoWayPicture {
  picture: "two_way";
  question: TwoWayQuestion;
  /** The frame's view: venn only for 2 × 2. */
  view: "table" | "venn";
  rows: string[];
  columns: string[];
  cells: TwoWayCount[][];
  row_totals: TwoWayCount[];
  column_totals: TwoWayCount[];
  total: TwoWayCount;
  /** probability and given: the event's cells, highlighted. */
  event?: boolean[][];
  /** The given rows and columns (outlined), when any is marked. */
  given_rows?: boolean[];
  given_columns?: boolean[];
  /** The whole is the given one (the learner's choice, or unset the question's): every count outside it greyed. */
  grey: boolean;
  answer: TwoWayAnswer & { hidden: boolean };
  reveal: boolean;
  /** The event in words (probability and given; §20): the card's event row writes it. */
  event_words?: EventWords;
  /** The card's heading (the board writes it above the picture). */
  label?: string;
}

export function deriveTwoWay(args: JsonObject, frame: JsonObject): TwoWayPicture {
  const question = questionOf(args);
  const table = solveTwoWay(args);
  const reveal = args.reveal !== false;
  const R = table.rows.length, C = table.columns.length;
  const view = frame.view === "venn" && R === 2 && C === 2 ? "venn" : "table";
  // missing: the worked-out counts are the answer, ? until reveal; a count the given ones cannot fix is ? always.
  const drawn = (slot: TwoWaySlot): TwoWayCount => {
    const hidden = question === "missing" && slot.state === "worked" && !reveal;
    return { text: slot.value === undefined || hidden ? "?" : twoWayCountText(slot.value), state: slot.state, hidden };
  };
  const given = hasGiven(args);
  const answer = twoWayShownAnswer(args, table);
  return {
    picture: "two_way", question, view,
    rows: table.rows, columns: table.columns,
    cells: table.cells.map((line) => line.map(drawn)),
    row_totals: table.rowTotals.map(drawn),
    column_totals: table.columnTotals.map(drawn),
    total: drawn(table.total),
    ...(question !== "missing" ? { event: twoWayEventCells(args) } : {}),
    ...(given ? { given_rows: marked(rowsOf(args), "given"), given_columns: marked(columnsOf(args), "given") } : {}),
    grey: given && twoWayWholeChoice(args) === "given",
    answer: { ...answer, hidden: !reveal },
    reveal,
    ...(question !== "missing" ? { event_words: twoWayEventWords(args) } : {}),
    ...(typeof args.title === "string" ? { label: args.title } : {}),
  };
}

// --- Facts (§10): the lesson's values, written by the card's own writer ---

const slotText = (slot: TwoWaySlot) => (slot.value === undefined ? "?" : twoWayCountText(slot.value));

/** The table as text: each row's counts and total, the columns' totals, the table's total; ? where not known. */
function tableText(table: TwoWayTable): string {
  const lines = table.rows.map((row, r) => `${row}: ${table.columns.map((column, c) => `${column} ${slotText(table.cells[r]![c]!)}`).join(", ")}, total ${slotText(table.rowTotals[r]!)}`);
  lines.push(`column totals: ${table.columns.map((column, c) => `${column} ${slotText(table.columnTotals[c]!)}`).join(", ")}`);
  lines.push(`table total ${slotText(table.total)}`);
  return lines.join("; ");
}

function facts(args: JsonObject): ComponentFact[] {
  const question = questionOf(args);
  const table = solveTwoWay(args);
  const out: ComponentFact[] = [
    { name: "table", value: tableText(table), text: tableText(table), meaning: "the table as the card draws it once finished: every count the given ones fix; ? where they do not" },
  ];
  const worked: string[] = [];
  table.cells.forEach((line, r) => line.forEach((slot, c) => { if (slot.state === "worked") worked.push(`${table.rows[r]}, ${table.columns[c]}: ${slotText(slot)}`); }));
  table.rowTotals.forEach((slot, r) => { if (slot.state === "worked") worked.push(`the ${table.rows[r]} total: ${slotText(slot)}`); });
  table.columnTotals.forEach((slot, c) => { if (slot.state === "worked") worked.push(`the ${table.columns[c]} total: ${slotText(slot)}`); });
  if (table.total.state === "worked") worked.push(`the table's total: ${slotText(table.total)}`);
  if (worked.length) out.push({ name: "worked", value: worked.join("; "), text: worked.join("; "), meaning: question === "missing" ? "the answer: the counts not given, worked out from the given ones" : "the counts not given, worked out from the given ones" });
  const unknown = unknownNames(table);
  if (unknown.length) out.push({ name: "not_enough", value: unknown.join("; "), text: unknown.join("; "), meaning: "not enough counts: these cannot be worked out from the counts given, and are drawn as ?" });
  if (table.disagree.length) {
    const text = table.disagree.map((each) => `${each.name} is stated as ${twoWayCountText(each.stated)}; the counts give ${each.value === undefined ? "no total (not enough counts)" : twoWayCountText(each.value)}`).join("; ");
    out.push({ name: "disagree", value: text, text, meaning: "a stated total that disagrees with the counts: the cells are drawn as given and the worked-out total is written" });
  }
  if (table.thirdUnused.length) {
    const text = table.thirdUnused.map((each) => `${each.row}: ${twoWayCountText(each.value)}`).join("; ");
    out.push({ name: "third_unused", value: text, text, meaning: "a third count written with two columns: not used" });
  }
  if (args.view === "venn" && !(table.rows.length === 2 && table.columns.length === 2)) {
    out.push({ name: "view", value: "table", text: "table", meaning: "two circles show two yes-or-no variables (2 × 2): this table is drawn as a table" });
  }
  if (question === "missing") return out;
  const event = twoWayEventCells(args);
  const eventCount = twoWayCellsCount(table, event);
  out.push({ name: "event", value: eventCount ?? null, text: eventCount === undefined ? "" : twoWayCountText(eventCount), meaning: `the event's count: ${eventText(args)}${hasEvent(args) ? "" : " (no category is marked: the event is the whole table)"}` });
  const named = eventText(args);
  out.push({ name: "event_in_words", value: named, text: named, meaning: "the event as the card names it in words" });
  if (question === "given") {
    const whole = twoWayWholeCells(args);
    const wholeCount = twoWayCellsCount(table, whole);
    out.push({ name: "whole_count", value: wholeCount ?? null, text: wholeCount === undefined ? "" : twoWayCountText(wholeCount), meaning: `the whole: ${wholeText(args)}${hasGiven(args) ? "" : " (no given mark: the whole is the table)"}` });
  }
  const answer = twoWayAnswer(args, table);
  const of = question === "given" ? `the event within the whole (${wholeText(args)})` : "the event, of the whole table";
  if (answer.kind === "share") out.push({ name: "probability", value: answer.numerator / answer.denominator, text: answer.text, meaning: `the probability of ${of}: its count over the whole's, in lowest terms, as a decimal and a percent` });
  else if (answer.kind === "zero") out.push({ name: "probability", value: null, text: "", meaning: question === "given" ? "the share is not written: the whole is 0" : "the probability is not written: the table's total is 0" });
  else out.push({ name: "probability", value: null, text: "", meaning: `the probability of ${of} is not written: not enough counts` });
  return out;
}

export const TWO_WAY_COMPONENT: ComponentDefinition = {
  id: TWO_WAY_COMPONENT_ID, major: 1, feature: TWO_WAY_COMPONENT_FEATURE, plugin: { id: "math", version: PROBABILITY_SETS_PLUGIN_VERSION },
  meaning: "a two-way table of counts: missing counts filled in; the probability of a cell, a row or a column, and, or, not, or of one row or column as the whole",
  signature: SIGNATURE, labels: { whole: "整体", "whole:table": "整个表", "whole:given": "已知的一行或一列", reveal: "写出答案" },
  valid: () => true,
  required,
  validNew,
  settle,
  limits,
  unset: (args, address) => (address.parameter.name === "whole" ? twoWayWholeChoice(args) : undefined),
  derive: (args, frame) => deriveTwoWay(args, frame) as unknown as JsonObject,
  facts,
};
