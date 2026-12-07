/**
 * `shared/dot_plot@1` (decision 0034 §1, 修订 1): a dot plot as a component call. Its picture is the data chart's dot
 * plot (`chart: "dot"`): one dot per value at its exact place over a number line, equal values stacked. The ticks are
 * not a parameter: the body picks them from the values (`planDotAxis`, the data's own resolution); past
 * `componentTicks` they get coarser and their labels thin, never refused. Dots have a smallest size; neighbours closer
 * than it overlap a little and never stack into one column. The frame keeps the line, the values' own step (`unit`:
 * the learner moves by it) and the room for the lesson's tallest stack and both marks, so the card keeps its size.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { DATA_CHART_LIMITS, dataChartStats, formatDataChartNumber, type DataChartAxis, type DataChartContent } from "./data-chart.js";
import { planDotAxis } from "./data-chart-builder.js";
import { niceStep } from "./data-chart-plot.js";
import { controlStep } from "./component-steps.js";
import { SHOW_TABLE_PARAMETER, formatTableNumber, settleTableRoom, tableDerived, tableHeading } from "./component-table.js";

export const DOT_PLOT_COMPONENT_ID = "shared/dot_plot";
export const DOT_PLOT_COMPONENT_FEATURE = "plugin:shared/dot-plot@1";
export const DOT_PLOT_COMPONENT_PLUGIN_VERSION = "0.4.0";

const VALUE_FIELDS: readonly ComponentParameter[] = [
  { name: "value", meaning: "one measured value (2 1/4 is 2.25)", type: "number", required: true, allowed: { min: -DATA_CHART_LIMITS.magnitude, max: DATA_CHART_LIMITS.magnitude }, access: "adjustable" },
];

const SIGNATURE: readonly ComponentParameter[] = [
  {
    name: "values", meaning: "the values measured, one row each, in the order they are drawn", type: "rows", required: true,
    default: [{ name: "r1", value: 2 }, { name: "r2", value: 3 }, { name: "r3", value: 3 }],
    allowed: { min_rows: 1, max_rows: DATA_CHART_LIMITS.values }, access: "hidden", rows: { fields: VALUE_FIELDS },
  },
  { name: "value_label", meaning: "what the values measure, written under the line", type: "text", required: true, default: "Value", allowed: { max_length: 64 }, access: "hidden" },
  { name: "unit", meaning: "the values' unit", type: "text", required: false, allowed: { max_length: 24 }, access: "hidden" },
  { name: "title", meaning: "the chart's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
  { name: "label_style", meaning: "how the line's numbers are written: as fractions (2 1/4) or decimals (2.25); left out, by the values", type: "choice", required: false, allowed: { choices: ["fraction", "decimal"] }, access: "hidden" },
  { name: "shown", meaning: "how many values are drawn, the first ones in order; all when left out", type: "integer", required: false, allowed: { min: 0, max: DATA_CHART_LIMITS.values }, access: "adjustable" },
  { name: "show_mean", meaning: "a mark at the mean of the values drawn, with its value", type: "boolean", required: false, default: false, access: "adjustable" },
  { name: "show_median", meaning: "a mark at the median of the values drawn, with its value", type: "boolean", required: false, default: false, access: "adjustable" },
  SHOW_TABLE_PARAMETER,
];

type Row = { name: string; value: number };
const rowsOf = (args: JsonObject): Row[] => (Array.isArray(args.values) ? args.values : []) as Row[];
const valuesOf = (args: JsonObject) => rowsOf(args).map((row) => row.value);
const axisOf = (frame: JsonObject): DataChartAxis => frame.axis as DataChartAxis;
const unitOf = (frame: JsonObject) => Number(frame.unit) || edgeOf(axisOf(frame));
const shownOf = (args: JsonObject) => args.shown === undefined ? rowsOf(args).length : Math.max(0, Math.min(rowsOf(args).length, Number(args.shown)));
/** The smallest tick: where every value sits. */
const edgeOf = (axis: DataChartAxis) => axis.step / (axis.parts ?? 1);
const whole = (value: number) => Math.abs(value - Math.round(value)) < 1e-6;
const onGrid = (value: number, axis: DataChartAxis, unit: number) => whole((value - axis.min) / unit);
const tidy = (value: number) => Number(value.toPrecision(12));

/**
 * The values' own step: a fraction of a unit (up to twelfths), tenths to thousandths, else the finest nice step their
 * decimals need (3.14159: 0.00001), so every lesson value is on the learner's step (review of #160).
 */
function resolution(values: readonly number[]): number | undefined {
  for (let parts = 1; parts <= DATA_CHART_LIMITS.parts; parts += 1) if (values.every((value) => whole(value * parts))) return 1 / parts;
  return [0.1, 0.01, 0.001].find((edge) => values.every((value) => whole(value / edge))) ?? controlStep(values, 0, 0.001);
}

/**
 * The line for these values and the values' own step, as the body picks them, with the lesson's label style: the
 * data's own ticks (`planDotAxis`) up to `componentTicks`; past it, round ticks that are a multiple of the values' step
 * and as fine as the bound allows, the dots still at their exact values (修订 1). Never refused.
 */
export function dotPlotLine(values: readonly number[], low = Math.min(...values), high = Math.max(...values), labelStyle?: unknown): { axis: DataChartAxis; unit: number } {
  const style: Pick<DataChartAxis, "label_style"> = labelStyle === "fraction" || labelStyle === "decimal" ? { label_style: labelStyle } : {};
  try {
    const axis = planDotAxis(values, low, high, DATA_CHART_LIMITS.componentTicks);
    return { axis: { ...axis, ...style }, unit: edgeOf(axis) };
  } catch { /* coarser ticks below */ }
  const span = Math.max(high - low, 0);
  const own = resolution(values);
  // The smallest round step, a multiple of the values' own, that keeps the line to the bound.
  let step = niceStep(Math.max(span / (DATA_CHART_LIMITS.componentTicks - 2), own ?? 0));
  while (span / step + 2 > DATA_CHART_LIMITS.componentTicks + 1e-9 || (own !== undefined && !whole(step / own))) step = niceStep(step * 1.01);
  let min = Math.floor(low / step + 1e-9) * step, max = Math.ceil(high / step - 1e-9) * step;
  if (low - min < step * 0.5 && (low < 0 || min - step >= -1e-9)) min -= step;
  if (max - high < step * 0.5) max += step;
  const decimal = !Number.isInteger(step) ? { label_style: "decimal" as const } : {};
  return { axis: { min: tidy(min), max: tidy(max), step: tidy(step), ...decimal, ...style }, unit: own ?? tidy(step) };
}

/** The tallest stack the values make: how many share the most common value. */
export function dotPlotTallestStack(values: readonly number[]): number {
  // Only equal values stack (as the chart keys them): values between steps never count as one column.
  const counts = new Map<number, number>();
  for (const value of values) {
    const at = tidy(value);
    counts.set(at, (counts.get(at) ?? 0) + 1);
  }
  return Math.max(1, ...counts.values());
}

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  // The frame is the lesson's: its values only, never a learner's (a replay without the learner's moves is the same).
  const values = valuesOf(lesson ?? args);
  let frame: JsonObject, records: SettleRecord[] = [];
  const style = (lesson ?? args).label_style;
  if (!previous) {
    const { axis, unit } = dotPlotLine(values, undefined, undefined, style);
    frame = { axis: axis as unknown as JsonObject, unit, stack: dotPlotTallestStack(values) };
  } else {
    let axis = axisOf(previous), unit = unitOf(previous);
    // A value between the steps plans the line again only when a step can hold it: one finer than the finest step a
    // control holds (CONTROL_STEP_COUNT) stays between two, and the line stays.
    const finer = resolution([...values, axis.min, axis.min + unit]);
    const between = (value: number) => !onGrid(value, axis, unit) && finer !== undefined && onGrid(value, axis, finer);
    if (values.some((value) => value < axis.min - 1e-9 || value > axis.max + 1e-9 || between(value))) {
      // A lesson's value past the line or between the values' steps: a line that holds the old one and the values.
      // The old steps stay steps (a learner's value kept on the card stays on one): the old line's first two join them.
      const from = { axis: { ...axis }, unit };
      ({ axis, unit } = dotPlotLine([...values, axis.min, axis.min + unit], Math.min(axis.min, ...values), Math.max(axis.max, ...values), style));
      records.push({ field: "axis", from, to: { axis: { ...axis }, unit }, reason: "a value the lesson set lies beyond the line or between its steps" });
    }
    const before = Number(previous.stack) || 1;
    const stack = Math.max(before, dotPlotTallestStack(values));
    if (stack > before) records.push({ field: "stack", from: { stack: before }, to: { stack }, reason: "the lesson's values stack higher than the room kept" });
    frame = records.length === 0 ? previous : { ...previous, axis: axis as unknown as JsonObject, unit, stack };
  }
  const table = settleTableRoom(frame, previous, lesson);
  return { frame: table.frame, records: [...records, ...table.records] };
}

function limits(args: JsonObject, frame: JsonObject, address: ParameterAddress) {
  if (address.row) {
    const axis = axisOf(frame);
    return { type: "number" as const, min: axis.min, max: axis.max, step: unitOf(frame) };
  }
  if (address.parameter.name === "shown") return { type: "integer" as const, min: 0, max: rowsOf(args).length };
  if (address.parameter.type === "boolean") return { type: "boolean" as const };
  return undefined;
}

const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));

/** A value as the table writes it: the line's own way (a mixed number on a line in fractions), never rounded. */
export function dotPlotValueText(value: number, axis: DataChartAxis, unit = edgeOf(axis)): string {
  // In parts of a unit: the line's, or the values' own when the line's ticks are coarser.
  const parts = axis.parts ?? (unit < 1 && Math.abs(1 / unit - Math.round(1 / unit)) < 1e-6 && Math.round(1 / unit) <= DATA_CHART_LIMITS.parts ? Math.round(1 / unit) : 1);
  // A value between the parts (0.3333 on a line in fiftieths) is written as given: never rounded to a part.
  const fractions = parts > 1 && (axis.label_style ?? "fraction") === "fraction" && whole(Math.abs(value) * parts);
  const sign = value < 0 ? "−" : "";
  if (!fractions) return formatTableNumber(value);
  const total = Math.round(Math.abs(value) * parts);
  const units = Math.floor(total / parts), rest = total % parts;
  if (!rest) return `${sign}${units}`;
  const common = gcd(rest, parts);
  const fraction = `${rest / common}/${parts / common}`;
  return `${sign}${units ? `${units} ${fraction}` : fraction}`;
}

function derive(args: JsonObject, frame: JsonObject): JsonObject {
  const rows = rowsOf(args);
  const shown = shownOf(args);
  const axis = axisOf(frame);
  const chart: DataChartContent = {
    ...(args.title !== undefined ? { title: args.title as string } : {}),
    chart: "dot",
    values: rows.map((row) => ({ as: row.name, value: row.value })),
    ...(args.value_label !== undefined ? { value_label: args.value_label as string } : {}),
    ...(args.unit !== undefined ? { unit: args.unit as string } : {}),
    axis: { ...axis },
    ...(args.show_mean === true ? { show_mean: true } : {}),
    ...(args.show_median === true ? { show_median: true } : {}),
    ...(args.shown !== undefined ? { shown: Number(args.shown) } : {}),
    room: { stack: Number(frame.stack) || 1, unit: unitOf(frame) },
  };
  return {
    chart: chart as unknown as JsonObject,
    ...tableDerived(args, frame, { kind: "grid", count: rows.length }, () => ({
      kind: "grid", heading: tableHeading(args.value_label, args.unit),
      values: rows.map((row, index) => (index < shown ? dotPlotValueText(row.value, axis, unitOf(frame)) : "")),
    })),
  };
}

function facts(args: JsonObject): ComponentFact[] {
  const values = valuesOf(args);
  const drawn = shownOf(args);
  const fact = (name: string, value: number | undefined, meaning: string, none: string): ComponentFact =>
    value === undefined ? { name, value: null, text: "", meaning: none } : { name, value, text: formatDataChartNumber(value), meaning };
  const shownStats = dataChartStats(values.slice(0, drawn));
  const list: ComponentFact[] = [
    { name: "drawn", value: drawn, text: String(drawn), meaning: `how many values are drawn as dots, the first ones in order, of ${values.length}` },
    fact("mean", shownStats?.mean, `the mean of the ${drawn} values drawn, as the chart computes it and writes it when show_mean is on`, "no mean: no value is drawn"),
    fact("median", shownStats?.median, `the median of the ${drawn} values drawn, as the chart computes it and writes it when show_median is on`, "no median: no value is drawn"),
  ];
  if (drawn < values.length) {
    const all = dataChartStats(values)!;
    list.push(
      fact("mean_all", all.mean, `the mean of all ${values.length} values, as the chart computes it and writes it once every value is drawn and show_mean is on`, ""),
      fact("median_all", all.median, `the median of all ${values.length} values, as the chart computes it and writes it once every value is drawn and show_median is on`, ""),
    );
  }
  return list;
}

export const DOT_PLOT_COMPONENT: ComponentDefinition = {
  id: DOT_PLOT_COMPONENT_ID,
  major: 1,
  feature: DOT_PLOT_COMPONENT_FEATURE,
  plugin: { id: "shared", version: DOT_PLOT_COMPONENT_PLUGIN_VERSION },
  meaning: "a dot plot: one dot per measured value over a number line, equal values stacked; values can be drawn one by one and the mean and median shown",
  signature: SIGNATURE,
  labels: { shown: "画出的数", show_mean: "平均数", show_median: "中位数", show_table: "显示表格", values: "每个数" },
  valid(args) {
    const values = valuesOf(args);
    if (args.shown !== undefined && Number(args.shown) > values.length) return { reason: `shown is at most the number of values (${values.length})` };
    return true;
  },
  settle,
  unset: (args, address) => address.parameter.name === "shown" ? rowsOf(args).length : undefined,
  limits,
  derive,
  facts,
};
