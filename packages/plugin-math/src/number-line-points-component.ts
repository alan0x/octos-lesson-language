/**
 * `math/number_line_points@1` (decision 0039 §6): two to eight numbers as points on one line. The model writes the
 * numbers, each on its unit, and what to show; the program works out the ticks, the order, the gaps between
 * neighbours, each number's distance from zero, and a magnified look between two ticks (`zoom`).
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import type { NumberLineJump, NumberLinePoint } from "./number-line.js";
import {
  NUMBER_LINE_COMPONENTS_PLUGIN_VERSION, NUMBER_LINE_LABEL_LENGTH, NUMBER_LINE_UNITS,
  absolute, add, addressText, cardValue, pointNameOf, readRowNumbers, compare, exact, exactOf, planLineFrame, settleLineFrame, sub, times, unitLimits, unitOf, unitProblem, valueOf, writeNumber,
  type Exact, type LineFrame, type Unit,
} from "./number-line-common.js";

export const NUMBER_LINE_POINTS_COMPONENT_ID = "math/number_line_points";
export const NUMBER_LINE_POINTS_COMPONENT_FEATURE = "plugin:math/number-line-points@1";
/** A value's largest size on this card. */
export const POINTS_MAGNITUDE = 10_000_000;

const SHOWS = ["none", "order", "gaps", "from_zero"] as const;

const SIGNATURE: readonly ComponentParameter[] = [
  {
    name: "values", meaning: "the numbers, two to eight, each a point on the line", type: "rows", required: true, allowed: { min_rows: 2, max_rows: 8 }, access: "hidden",
    rows: { fields: [
      { name: "value", meaning: "the number", type: "exact", required: true, allowed: { min: -POINTS_MAGNITUDE, max: POINTS_MAGNITUDE }, access: "adjustable" },
      { name: "unit", meaning: "the unit the number is written on: the program's, from the number as written (6/8 on eighths, 2.50 on hundredths)", type: "choice", required: false, default: "1", allowed: { choices: NUMBER_LINE_UNITS }, access: "hidden", program: true },
      { name: "label", meaning: "what the point stands for (Ana, impossible), written over it; the program writes the number, so a label that is only a number is not drawn", type: "text", required: false, allowed: { max_length: NUMBER_LINE_LABEL_LENGTH }, access: "hidden" },
    ] },
  },
  { name: "show", meaning: "what the program works out and draws: none, order (the numbers from least to greatest under the line), gaps (the difference between each two neighbours) or from_zero (each number's distance from 0); the lesson may switch it later (the points first, then their order or distances), and the learner cannot", type: "choice", required: false, default: "none", allowed: { choices: SHOWS }, access: "adjustable" },
  { name: "zoom", meaning: "a second line under the first: the stretch between two ticks around the first number, magnified into ten parts", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "mixed", meaning: "fractions past 1 written as mixed numbers (1 1/2), else as improper fractions (3/2)", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "reveal", meaning: "the order, gaps or distances written; off, they are ? (the points are still drawn)", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the line's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
];

type Row = { name: string; value?: unknown; unit?: unknown; label?: unknown };
const rowsOf = (args: JsonObject): Row[] => (Array.isArray(args.values) ? args.values : []) as Row[];
// A label that is only a number is not drawn (owner 2026-12-09, as fraction strips' amendment 1).
const labelOf = pointNameOf;

export interface LinePoint { value: Exact; unit: Unit; label?: string }
export const pointsOf = (args: JsonObject): LinePoint[] => rowsOf(args).map((row) => {
  const unit = unitOf(row.unit);
  const label = labelOf(row.label);
  return { value: exactOf(row.value, unit), unit, ...(label ? { label } : {}) };
});

const writeOf = (point: LinePoint, mixed: boolean) => writeNumber(point.value, point.unit, mixed);

/** The points from least to greatest (equal ones in the lesson's order), each marked equal to the one before. */
export function pointOrder(points: readonly LinePoint[]): Array<{ point: number; equal: boolean }> {
  const sorted = points.map((_, index) => index).sort((a, b) => compare(points[a]!.value, points[b]!.value) || a - b);
  return sorted.map((point, place) => ({ point, equal: place > 0 && compare(points[sorted[place - 1]!]!.value, points[point]!.value) === 0 }));
}

export function orderText(points: readonly LinePoint[], mixed: boolean): string {
  return pointOrder(points).map(({ point, equal }, place) => `${place ? (equal ? " = " : " < ") : ""}${writeOf(points[point]!, mixed)}`).join("");
}

/** The coarser grid the main line counts in when it is magnified (§6): ten units, or whole numbers for fractions. */
function coarseOf(unit: Unit): Exact {
  return unit.kind === "fraction" ? exact(1) : exact(10, unit.denominator);
}
const floorTo = (value: Exact, grid: Exact) => exact(Math.floor(valueOf(value) / valueOf(grid) + 1e-9) * grid.n, grid.d);

function planFor(points: readonly LinePoint[], args: JsonObject) {
  const fraction = points.some((point) => point.unit.kind === "fraction");
  return (values: readonly Exact[], from?: number, to?: number): LineFrame => planLineFrame(values, {
    fraction, mixed: args.mixed === true,
    ...(args.show === "from_zero" ? { from: Math.min(0, from ?? 0), to: Math.max(0, to ?? 0) } : { ...(from !== undefined ? { from } : {}), ...(to !== undefined ? { to } : {}) }),
  });
}

/**
 * The values the frame is planned from. With `zoom`, the first value's stretch on its coarser grid and the ten of them
 * around it, so the main line counts in that grid (0 to 1 by tenths for 0.37) and the first value lies inside one of
 * its stretches, which the second line magnifies; the other values as they are.
 */
function frameValues(points: readonly LinePoint[], args: JsonObject): Exact[] {
  // The distances from 0 start at 0, so 0 is on the line (a lesson may switch them on after the call).
  const values = [...points.map((point) => point.value), ...(args.show === "from_zero" ? [exact(0)] : [])];
  const first = points[0];
  if (args.zoom !== true || !first) return values;
  const grid = coarseOf(first.unit);
  const decade = times(grid, 10);
  const low = floorTo(first.value, decade);
  return [low, add(low, decade), floorTo(first.value, grid), ...values.slice(1)];
}

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const points = pointsOf(own);
  const { frame, changed } = settleLineFrame(frameValues(points, own), previous, planFor(points, own));
  if (!changed) return { frame: frame as unknown as JsonObject, records: [] };
  const reason = own.show === "from_zero" && previous && !onLine(previous, 0) ? "the distances from 0 need 0 on the line" : "a number the lesson set lies off the line";
  return { frame: frame as unknown as JsonObject, records: [{ field: "range", from: structuredClone(previous!), to: frame as unknown as JsonObject, reason }] };
}

const onLine = (frame: JsonObject, value: number) => { const range = (frame as unknown as LineFrame).range; return Boolean(range) && value >= range.min && value <= range.max; };

/** The learner's controls: each value and `reveal`. `show` is the lesson's alone (no control; the hundred grid's unit). */
function limits(args: JsonObject, frameJson: JsonObject, address: ParameterAddress) {
  const frame = frameJson as unknown as LineFrame;
  if (address.parameter.name === "reveal") return { type: "boolean" as const };
  if (address.row?.field.name === "value") {
    const row = rowsOf(args).find((candidate) => candidate.name === address.row!.name);
    return unitLimits(frame, unitOf(row?.unit));
  }
  return undefined;
}

function valid(args: JsonObject): true | { reason: string } {
  for (const [index, row] of rowsOf(args).entries()) {
    const problem = unitProblem(row.value, unitOf(row.unit), `number ${index + 1}`);
    if (problem) return { reason: problem };
  }
  const values = pointsOf(args).map((point) => valueOf(point.value));
  if (Math.max(...values) - Math.min(...values) > 1_000_000) return { reason: "the numbers are more than 1,000,000 apart: one line cannot hold them" };
  return true;
}

/** The magnified line (§6): the main line's stretch around the first value, in ten parts (a fraction's own parts). */
function magnifier(points: readonly LinePoint[], mixed: boolean): { row: JsonObject; from: number; to: number } | undefined {
  const first = points[0];
  if (!first) return undefined;
  const grid = coarseOf(first.unit);
  const from = floorTo(first.value, grid);
  const to = add(from, grid);
  const fraction = first.unit.kind === "fraction";
  const row: JsonObject = {
    range: { min: valueOf(from), max: valueOf(to) },
    ticks: { step: valueOf(grid), subdivisions: fraction ? first.unit.denominator : 10, labels: "all", format: fraction ? (mixed ? "mixed" : "fraction") : "decimal" },
    points: [{ as: "zoomed", value: cardValue(first.value), label: first.label ?? writeOf(first, mixed) }],
  };
  return { row, from: valueOf(from), to: valueOf(to) };
}

/**
 * The picture: a point for each number, the gaps or distances as jumps (`show`), the card's own drawing (`view`: the
 * room kept, the magnified line) and the order in its words row. With `reveal` off the order, gaps and distances are
 * "?"; the points are drawn.
 */
export function derivePoints(args: JsonObject, frameJson: JsonObject): JsonObject {
  const frame = frameJson as unknown as LineFrame;
  const points = pointsOf(args);
  const mixed = args.mixed === true;
  const reveal = args.reveal !== false;
  const show = (SHOWS as readonly string[]).includes(String(args.show)) ? String(args.show) : "none";
  const drawn: NumberLinePoint[] = points.map((point, index) => ({ as: `p${index + 1}`, value: cardValue(point.value), label: point.label ?? writeOf(point, mixed) }));
  const jumps: NumberLineJump[] = [];
  const order = pointOrder(points);
  if (show === "gaps") {
    order.forEach(({ point }, place) => {
      if (place === 0) return;
      const before = points[order[place - 1]!.point]!, here = points[point]!;
      const gap = sub(here.value, before.value);
      if (gap.n === 0) return;
      jumps.push({ as: `g${place}`, from: cardValue(before.value), by: cardValue(gap), label: reveal ? writeNumber(gap, here.unit.kind === "fraction" ? here.unit : before.unit, mixed) : "?" });
    });
  }
  if (show === "from_zero") {
    points.forEach((point, index) => {
      if (point.value.n === 0) return;
      jumps.push({ as: `z${index + 1}`, from: 0, by: cardValue(point.value), label: reveal ? writeNumber(absolute(point.value), point.unit, mixed) : "?" });
    });
  }
  const zoomed = args.zoom === true ? magnifier(points, mixed) : undefined;
  const line: JsonObject = {
    ...(typeof args.title === "string" ? { title: args.title } : {}),
    range: { ...frame.range }, ticks: { ...frame.ticks },
    points: drawn as unknown as JsonObject[],
    ...(jumps.length ? { jumps: jumps as unknown as JsonObject[] } : {}),
  };
  // Every point keeps a name row, and gaps or distances their lanes, whatever the values (§8); the magnified line is always there.
  const lanes = show === "from_zero" ? points.length : show === "gaps" ? 1 : 0;
  const view: JsonObject = {
    reserve: { ...(lanes ? { lanes } : {}), tick_rows: 2, name_rows: points.length },
    ...(zoomed ? { rows: [zoomed.row], magnify: { from: zoomed.from, to: zoomed.to } } : {}),
  };
  return { line, view, caption: show === "order" ? (reveal ? orderText(points, mixed) : "?") : "\u00a0" };
}

function facts(args: JsonObject): ComponentFact[] {
  const points = pointsOf(args);
  const mixed = args.mixed === true;
  const order = pointOrder(points);
  const least = points[order[0]!.point]!, greatest = points[order[order.length - 1]!.point]!;
  const gaps = order.slice(1).map(({ point }, place) => {
    const before = points[order[place]!.point]!, here = points[point]!;
    return `${writeOf(here, mixed)} − ${writeOf(before, mixed)} = ${writeNumber(sub(here.value, before.value), here.unit.kind === "fraction" ? here.unit : before.unit, mixed)}`;
  });
  const distances = points.map((point) => `|${writeOf(point, mixed)}| = ${writeNumber(absolute(point.value), point.unit, mixed)}`).join("; ");
  return [
    ...points.map((point, index): ComponentFact => ({ name: `value_${index + 1}`, value: valueOf(point.value), text: writeOf(point, mixed), meaning: `number ${index + 1}${point.label ? ` (${point.label})` : ""}` })),
    { name: "order", value: orderText(points, mixed), text: orderText(points, mixed), meaning: "the numbers from least to greatest, = where equal" },
    { name: "least", value: valueOf(least.value), text: writeOf(least, mixed), meaning: "the least number" },
    { name: "greatest", value: valueOf(greatest.value), text: writeOf(greatest, mixed), meaning: "the greatest number" },
    { name: "gaps", value: gaps.join("; "), text: gaps.join("; "), meaning: "the difference between each two neighbours, least to greatest" },
    { name: "from_zero", value: distances, text: distances, meaning: "each number's distance from 0 (its absolute value)" },
  ];
}

export const NUMBER_LINE_POINTS_COMPONENT: ComponentDefinition = {
  id: NUMBER_LINE_POINTS_COMPONENT_ID,
  major: 1,
  feature: NUMBER_LINE_POINTS_COMPONENT_FEATURE,
  plugin: { id: "math", version: NUMBER_LINE_COMPONENTS_PLUGIN_VERSION },
  meaning: "two to eight numbers as points on one line; the program works out the ticks, the order, the gaps and each distance from 0",
  signature: SIGNATURE,
  labels: { values: "这些数", "values.*": "第 {n} 个数", show: "显示什么", reveal: "写出答案" },
  valid,
  settle,
  limits,
  derive: derivePoints,
  // A label that is only a number names neither the point nor its control (owner 2026-12-09): Number {n}.
  labelHolds: (args, _frame, parameter, index) => parameter !== "values" || pointNameOf(rowsOf(args)[index]?.label) !== undefined,
  written: {
    read: (args, fail, at) => readRowNumbers(args, "values", "value", fail, at),
    text: addressText,
  },
  facts,
  // Points alone (`show` none) hold nothing back: `reveal` writes nothing there, and the learner may move them.
  withholds: (args) => (args.reveal === false && ["order", "gaps", "from_zero"].includes(String(args.show)) ? [] : undefined),
};
