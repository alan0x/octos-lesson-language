/**
 * `math/number_line_solution@1` (decision 0032 §7): an inequality's solution set on a number line, as a component
 * call. The relation names the form; a and b are its bounds. Its picture is a number line (decision 0013); the
 * line's range and ticks are the card's frame, planned from the lesson's bounds and widened only for a bound the
 * lesson sets.
 */
import type { ComponentDefinition, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { NUMBER_LINE_LIMITS, type NumberLineContent, type NumberLineInterval } from "./number-line.js";

export const NUMBER_LINE_SOLUTION_COMPONENT_ID = "math/number_line_solution";
export const NUMBER_LINE_SOLUTION_COMPONENT_FEATURE = "plugin:math/number-line-solution@1";
/** The math plugin version that introduced the solution component. */
export const NUMBER_LINE_SOLUTION_COMPONENT_PLUGIN_VERSION = "0.17.0";

type End = "a" | "b" | null;
interface Piece { from: End; to: End; fromClosed?: boolean; toClosed?: boolean }
interface Form { bounds: 1 | 2; union?: true; pieces: readonly Piece[] }

/** The twelve forms (decision 0016): one bound or two, an interval or the union of two rays. */
export const SOLUTION_FORMS: Readonly<Record<string, Form>> = Object.freeze({
  "x>a": { bounds: 1, pieces: [{ from: "a", to: null, fromClosed: false }] },
  "x>=a": { bounds: 1, pieces: [{ from: "a", to: null, fromClosed: true }] },
  "x<a": { bounds: 1, pieces: [{ from: null, to: "a", toClosed: false }] },
  "x<=a": { bounds: 1, pieces: [{ from: null, to: "a", toClosed: true }] },
  "a<x<b": { bounds: 2, pieces: [{ from: "a", to: "b", fromClosed: false, toClosed: false }] },
  "a<=x<=b": { bounds: 2, pieces: [{ from: "a", to: "b", fromClosed: true, toClosed: true }] },
  "a<x<=b": { bounds: 2, pieces: [{ from: "a", to: "b", fromClosed: false, toClosed: true }] },
  "a<=x<b": { bounds: 2, pieces: [{ from: "a", to: "b", fromClosed: true, toClosed: false }] },
  "x<a|x>b": { bounds: 2, union: true, pieces: [{ from: null, to: "a", toClosed: false }, { from: "b", to: null, fromClosed: false }] },
  "x<=a|x>=b": { bounds: 2, union: true, pieces: [{ from: null, to: "a", toClosed: true }, { from: "b", to: null, fromClosed: true }] },
  "x<a|x>=b": { bounds: 2, union: true, pieces: [{ from: null, to: "a", toClosed: false }, { from: "b", to: null, fromClosed: true }] },
  "x<=a|x>b": { bounds: 2, union: true, pieces: [{ from: null, to: "a", toClosed: true }, { from: "b", to: null, fromClosed: false }] },
});
export const SOLUTION_FORM_NAMES = Object.keys(SOLUTION_FORMS);

/** The largest size of a bound: the line's span stays within the number line's limit. */
const MAGNITUDE = 100_000;

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "relation", meaning: "the solution set's form, with a and b its bounds", type: "choice", required: true, default: "a<x<b", allowed: { choices: SOLUTION_FORM_NAMES }, access: "adjustable" },
  { name: "a", meaning: "the first bound", type: "number", required: true, default: 2, allowed: { min: -MAGNITUDE, max: MAGNITUDE }, access: "adjustable" },
  { name: "b", meaning: "the second bound; needed by the forms with two bounds", type: "number", required: false, default: 6, allowed: { min: -MAGNITUDE, max: MAGNITUDE }, access: "adjustable" },
  { name: "title", meaning: "the line's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
  { name: "label_style", meaning: "how ticks between whole numbers are named", type: "choice", required: false, default: "decimal", allowed: { choices: ["decimal", "fraction"] }, access: "hidden" },
];

const formOf = (args: JsonObject): Form => SOLUTION_FORMS[String(args.relation)]!;
const bounds = (args: JsonObject): number[] => (formOf(args).bounds === 2 ? [args.a, args.b] : [args.a]).map(Number);
const onGrid = (value: number, parts: number) => Math.abs(value * parts - Math.round(value * parts)) <= 1e-9 * Math.max(1, Math.abs(value * parts));
/** A unit cut into this many parts is written exactly in decimals (halves, quarters, fifths, tenths …). */
const exactDecimal = (parts: number) => { let rest = parts; for (const prime of [2, 5]) while (rest % prime === 0) rest /= prime; return rest === 1; };

interface Frame { range: { min: number; max: number }; ticks: NonNullable<NumberLineContent["ticks"]> }

/** A line from two units below the smallest value to two above (a ray visibly runs on), on ticks that hold them. */
function planFrame(values: readonly number[], labelStyle: string): Frame {
  let min = Math.floor(Math.min(...values) - 2 + 1e-9);
  let max = Math.ceil(Math.max(...values) + 2 - 1e-9);
  // Zero is shown when it is near.
  if (min > 0 && min <= 2) min = 0;
  if (max < 0 && max >= -2) max = 0;
  const span = max - min;
  if (span <= 60) {
    const parts = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24].find((count) => count <= NUMBER_LINE_LIMITS.subdivisions
      && span * count <= NUMBER_LINE_LIMITS.ticks && values.every((value) => onGrid(value, count))) ?? 1;
    if (parts === 1) return { range: { min, max }, ticks: { step: 1, subdivisions: 1, labels: "major" } };
    const format = labelStyle === "fraction" || !exactDecimal(parts) ? "fraction" : "decimal";
    return { range: { min, max }, ticks: { step: 1, subdivisions: parts, labels: "all", format } };
  }
  // A long line counts in 1, 2 or 5 × 10ⁿ, about ten steps; its ends land on steps.
  const raw = span / 10;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = Number(([1, 2, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= raw * (1 - 1e-9)) ?? 10 * power).toPrecision(12));
  return { range: { min: Math.floor(min / step) * step, max: Math.ceil(max / step) * step }, ticks: { step, subdivisions: 1, labels: "major" } };
}

function settle(args: JsonObject, previous: JsonObject | undefined): { frame: JsonObject; records: SettleRecord[] } {
  const values = bounds(args);
  const style = String(args.label_style ?? "decimal");
  if (!previous) return { frame: planFrame(values, style) as unknown as JsonObject, records: [] };
  const frame = previous as unknown as Frame;
  const unit = (frame.ticks.step ?? 1) / (frame.ticks.subdivisions ?? 1);
  const fits = values.every((value) => value >= frame.range.min && value <= frame.range.max
    && Math.abs(value / unit - Math.round(value / unit)) <= 1e-9 * Math.max(1, Math.abs(value / unit)));
  if (fits) return { frame: previous, records: [] };
  // A bound the lesson sets off the line, or between its ticks: the line is planned again around it and the old ends.
  const widened = planFrame([...values, frame.range.min + 2, frame.range.max - 2], style);
  // A bound no tick can hold (a third, on decimal ticks) is planned the same again: nothing changed, nothing recorded.
  if (JSON.stringify(widened) === JSON.stringify(frame)) return { frame: previous, records: [] };
  return {
    frame: widened as unknown as JsonObject,
    records: [{ field: "range", from: structuredClone(previous), to: widened as unknown as JsonObject, reason: "a bound the lesson set lies off the line or between its ticks" }],
  };
}

function limits(args: JsonObject, frame: JsonObject, address: ParameterAddress) {
  const name = address.parameter.name;
  // The learner changes the form only to one with as many bounds (owner 2026-12-06).
  if (name === "relation") return { type: "choice" as const, choices: SOLUTION_FORM_NAMES.filter((form) => SOLUTION_FORMS[form]!.bounds === formOf(args).bounds) };
  if (name === "b" && formOf(args).bounds === 1) return undefined;
  if (name === "a" || name === "b") {
    const { range, ticks } = frame as unknown as Frame;
    // The smallest tick on a short line; a tenth of a step on a long one, so a lesson's 15 on a line counted in tens
    // is reached again.
    const subdivisions = ticks.subdivisions ?? 1;
    const step = (ticks.step ?? 1) / (subdivisions > 1 ? subdivisions : (ticks.step ?? 1) > 1 ? 10 : 1);
    return { type: "number" as const, min: range.min, max: range.max, step };
  }
  return undefined;
}

/**
 * The set as drawn (decision 0032 §7): an interval with a > b, or a = b and an open end, is empty ("no solution",
 * no bar); a ≤ x ≤ b with a = b is one filled point; a union with a ≥ b is the whole line, but for x<a|x>b with a = b,
 * which leaves an open gap at a.
 */
function derive(args: JsonObject, frame: JsonObject): JsonObject {
  const form = formOf(args);
  const { range, ticks } = frame as unknown as Frame;
  const a = Number(args.a), b = Number(args.b);
  const line: NumberLineContent = {
    ...(args.title !== undefined ? { title: String(args.title) } : {}),
    range: { ...range },
    ticks: { ...ticks },
  };
  const at = (end: End) => (end === "a" ? a : end === "b" ? b : null);
  const drawn = (piece: Piece, as: string): NumberLineInterval => ({
    as, from: at(piece.from), to: at(piece.to),
    ...(piece.from !== null ? { from_closed: Boolean(piece.fromClosed) } : {}),
    ...(piece.to !== null ? { to_closed: Boolean(piece.toClosed) } : {}),
  });
  if (form.bounds === 1) return { line: { ...line, intervals: [drawn(form.pieces[0]!, "set")] }, empty: false };
  if (!form.union) {
    const piece = form.pieces[0]!;
    if (a < b) return { line: { ...line, intervals: [drawn(piece, "set")] }, empty: false };
    if (a === b && piece.fromClosed && piece.toClosed) return { line: { ...line, points: [{ as: "set", value: a, style: "closed" }] }, empty: false };
    return { line, empty: true };
  }
  if (a < b) return { line: { ...line, intervals: form.pieces.map((piece, index) => drawn(piece, index === 0 ? "set" : "set2")) }, empty: false };
  const [left, right] = form.pieces as [Piece, Piece];
  if (a === b && !left.toClosed && !right.fromClosed) {
    return { line: { ...line, intervals: [drawn(left, "set"), drawn(right, "set2")] }, empty: false };
  }
  return { line: { ...line, intervals: [{ as: "set", from: null, to: null }] }, empty: false };
}

export const NUMBER_LINE_SOLUTION_COMPONENT: ComponentDefinition = {
  id: NUMBER_LINE_SOLUTION_COMPONENT_ID,
  major: 1,
  feature: NUMBER_LINE_SOLUTION_COMPONENT_FEATURE,
  plugin: { id: "math", version: NUMBER_LINE_SOLUTION_COMPONENT_PLUGIN_VERSION },
  meaning: "an inequality's solution set on a number line: open or filled ends, rays or an interval, drawn from the form and its bounds",
  signature: SIGNATURE,
  // The learner's words for its controls (the runtime localizes them); no content or version change.
  labels: { relation: "解集形式", a: "边界 a", b: "边界 b" },
  valid(args) {
    if (formOf(args).bounds === 2 && args.b === undefined) return { reason: `the form ${String(args.relation)} has two bounds: give b` };
    return true;
  },
  settle,
  limits,
  derive,
};
