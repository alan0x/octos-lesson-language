/**
 * `shared/dot_plot@1` (decision 0034 §1): a dot plot as a component call. Its picture is the data chart's dot plot
 * (`chart: "dot"`): one dot per value over a number line, equal values stacked. The ticks are not a parameter: the
 * body picks them from the values (`planDotAxis`), the data's own resolution, so different values never share a
 * column; a wide range (0 to 100 scores) gets small dots and thinned tick labels. The frame keeps the line and the
 * room for the lesson's tallest stack and both marks, so the card keeps its size while dots move or marks switch.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { DATA_CHART_LIMITS, dataChartStats, formatDataChartNumber, type DataChartAxis, type DataChartContent } from "./data-chart.js";
import { planDotAxis } from "./data-chart-builder.js";
import { SHOW_TABLE_PARAMETER, settleTableRoom, tableDerived, tableHeading } from "./component-table.js";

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
const shownOf = (args: JsonObject) => args.shown === undefined ? rowsOf(args).length : Math.max(0, Math.min(rowsOf(args).length, Number(args.shown)));
/** The smallest tick: where every value sits. */
const edgeOf = (axis: DataChartAxis) => axis.step / (axis.parts ?? 1);
const onGrid = (value: number, axis: DataChartAxis) => {
  const steps = (value - axis.min) / edgeOf(axis);
  return Math.abs(steps - Math.round(steps)) < 1e-6;
};

/** The line for these values, as the body picks it (at most `componentTicks` smallest ticks), with the lesson's label style. */
export function dotPlotAxis(values: readonly number[], low = Math.min(...values), high = Math.max(...values), labelStyle?: unknown): DataChartAxis {
  const axis = planDotAxis(values, low, high, DATA_CHART_LIMITS.componentTicks);
  return labelStyle === "fraction" || labelStyle === "decimal" ? { ...axis, label_style: labelStyle } : axis;
}

/** The tallest stack the values make: how many share the most common value. */
export function dotPlotTallestStack(values: readonly number[], axis: DataChartAxis): number {
  const counts = new Map<number, number>();
  for (const value of values) {
    const at = Math.round((value - axis.min) / edgeOf(axis));
    counts.set(at, (counts.get(at) ?? 0) + 1);
  }
  return Math.max(1, ...counts.values());
}

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  // The frame is the lesson's: its values only, never a learner's (a replay without the learner's moves is the same).
  const values = valuesOf(lesson ?? args);
  let frame: JsonObject, records: SettleRecord[] = [];
  if (!previous) {
    const axis = dotPlotAxis(values, undefined, undefined, (lesson ?? args).label_style);
    frame = { axis: axis as unknown as JsonObject, stack: dotPlotTallestStack(values, axis) };
  } else {
    let axis = axisOf(previous);
    if (!values.every((value) => value >= axis.min - 1e-9 && value <= axis.max + 1e-9 && onGrid(value, axis))) {
      // A lesson's value past the line or between its ticks: a line that holds the old one and the values, else
      // (more ticks than the line holds) one for the values alone. `valid` has checked that the values fit one.
      const from = axis;
      // The old line's ticks stay ticks (a learner's value kept on the card stays on one): its first two join the values.
      const style = (lesson ?? args).label_style;
      try { axis = dotPlotAxis([...values, axis.min, axis.min + edgeOf(axis)], Math.min(axis.min, ...values), Math.max(axis.max, ...values), style); }
      catch { axis = dotPlotAxis(values, undefined, undefined, style); }
      records.push({ field: "axis", from: { ...from }, to: { ...axis }, reason: "a value the lesson set lies beyond the line or between its ticks" });
    }
    const before = Number(previous.stack) || 1;
    const stack = Math.max(before, dotPlotTallestStack(values, axis));
    if (stack > before) records.push({ field: "stack", from: { stack: before }, to: { stack }, reason: "the lesson's values stack higher than the room kept" });
    frame = axis === axisOf(previous) && stack === before ? previous : { ...previous, axis: axis as unknown as JsonObject, stack };
  }
  const table = settleTableRoom(frame, previous, lesson);
  return { frame: table.frame, records: [...records, ...table.records] };
}

function limits(args: JsonObject, frame: JsonObject, address: ParameterAddress) {
  if (address.row) {
    const axis = axisOf(frame);
    return { type: "number" as const, min: axis.min, max: axis.max, step: edgeOf(axis) };
  }
  if (address.parameter.name === "shown") return { type: "integer" as const, min: 0, max: rowsOf(args).length };
  if (address.parameter.type === "boolean") return { type: "boolean" as const };
  return undefined;
}

const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));

/** A value as the table writes it: the line's own way (a mixed number on a line in fractions), never rounded. */
export function dotPlotValueText(value: number, axis: DataChartAxis): string {
  const parts = axis.parts ?? 1;
  const fractions = parts > 1 && (axis.label_style ?? "fraction") === "fraction";
  const sign = value < 0 ? "−" : "";
  if (!fractions) return `${sign}${String(Number(Math.abs(value).toPrecision(12)))}`;
  const total = Math.round(Math.abs(value) * parts);
  const whole = Math.floor(total / parts), rest = total % parts;
  if (!rest) return `${sign}${whole}`;
  const common = gcd(rest, parts);
  const fraction = `${rest / common}/${parts / common}`;
  return `${sign}${whole ? `${whole} ${fraction}` : fraction}`;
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
    room: { stack: Number(frame.stack) || 1 },
  };
  return {
    chart: chart as unknown as JsonObject,
    ...tableDerived(args, frame, { kind: "grid", count: rows.length }, () => ({
      kind: "grid", heading: tableHeading(args.value_label, args.unit),
      values: rows.map((row, index) => (index < shown ? dotPlotValueText(row.value, axis) : "")),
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
    fact("mean", shownStats?.mean, `the mean of the ${drawn} values drawn, as the chart writes it`, "no mean: no value is drawn"),
    fact("median", shownStats?.median, `the median of the ${drawn} values drawn, as the chart writes it`, "no median: no value is drawn"),
  ];
  if (drawn < values.length) {
    const all = dataChartStats(values)!;
    list.push(
      fact("mean_all", all.mean, `the mean of all ${values.length} values, which the chart writes once every value is drawn`, ""),
      fact("median_all", all.median, `the median of all ${values.length} values, which the chart writes once every value is drawn`, ""),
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
    try { dotPlotAxis(values); } catch (error) { return { reason: (error as Error).message }; }
    return true;
  },
  settle,
  unset: (args, address) => address.parameter.name === "shown" ? rowsOf(args).length : undefined,
  limits,
  derive,
  facts,
};
