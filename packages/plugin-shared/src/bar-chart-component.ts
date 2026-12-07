/**
 * `shared/bar_chart@1` (decision 0032 §7): a bar chart as a component call. Its picture is the data chart's
 * (decision 0031), drawn from the call's rows; the axis is the card's frame, planned from the lesson's values and
 * widened only for a value the lesson sets.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { DATA_CHART_LIMITS, dataChartStats, formatDataChartNumber, type DataChartAxis, type DataChartContent } from "./data-chart.js";
import { planBarAxis } from "./data-chart-builder.js";
import { SHOW_TABLE_PARAMETER, formatTableNumber, settleTableRoom, tableDerived, tableHeading } from "./component-table.js";
import { settleControlUnit } from "./component-steps.js";

export const BAR_CHART_COMPONENT_ID = "shared/bar_chart";
export const BAR_CHART_COMPONENT_FEATURE = "plugin:shared/bar-chart@1";
/** The shared plugin version that introduced the bar chart component. */
export const BAR_CHART_COMPONENT_PLUGIN_VERSION = "0.3.0";

const ROW_FIELDS: readonly ComponentParameter[] = [
  { name: "label", meaning: "the category's name, written under its bar", type: "text", required: true, allowed: { max_length: DATA_CHART_LIMITS.label }, access: "hidden" },
  { name: "value", meaning: "the bar's value", type: "number", required: true, allowed: { min: -DATA_CHART_LIMITS.magnitude, max: DATA_CHART_LIMITS.magnitude }, access: "adjustable" },
];

const SIGNATURE: readonly ComponentParameter[] = [
  {
    name: "rows", meaning: "the categories in order, each with its name and value", type: "rows", required: true,
    default: [{ name: "r1", label: "A", value: 3 }, { name: "r2", label: "B", value: 5 }, { name: "r3", label: "C", value: 2 }],
    allowed: { min_rows: 1, max_rows: DATA_CHART_LIMITS.categories }, access: "hidden", rows: { fields: ROW_FIELDS },
  },
  { name: "value_label", meaning: "what the values count or measure", type: "text", required: true, default: "Count", allowed: { max_length: 64 }, access: "hidden" },
  { name: "title", meaning: "the chart's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
  { name: "category_label", meaning: "what the categories are", type: "text", required: false, allowed: { max_length: 64 }, access: "hidden" },
  { name: "unit", meaning: "the values' unit", type: "text", required: false, allowed: { max_length: 24 }, access: "hidden" },
  { name: "shown", meaning: "how many bars are drawn, the first ones in order; all when left out", type: "integer", required: false, allowed: { min: 0, max: DATA_CHART_LIMITS.categories }, access: "adjustable" },
  { name: "show_values", meaning: "the number above each bar", type: "boolean", required: false, default: false, access: "adjustable" },
  { name: "show_mean", meaning: "a line at the mean of the bars drawn", type: "boolean", required: false, default: false, access: "adjustable" },
  { name: "show_median", meaning: "a line at the median of the bars drawn", type: "boolean", required: false, default: false, access: "adjustable" },
  // Decision 0034 §2: added in shared 0.4.0, so a lesson that writes or sets it needs that version.
  { ...SHOW_TABLE_PARAMETER, since: "0.4.0" },
];

type Row = { name: string; label: string; value: number };
const rowsOf = (args: JsonObject): Row[] => (Array.isArray(args.rows) ? args.rows : []) as Row[];
const axisOf = (frame: JsonObject): DataChartAxis => frame.axis as DataChartAxis;

function settleAxis(args: JsonObject, previous: JsonObject | undefined): { frame: JsonObject; records: SettleRecord[] } {
  const values = rowsOf(args).map((row) => row.value);
  if (!previous) return { frame: { axis: planBarAxis(Math.min(...values), Math.max(...values)) }, records: [] };
  const axis = axisOf(previous);
  if (values.every((value) => value >= axis.min - 1e-9 && value <= axis.max + 1e-9)) return { frame: previous, records: [] };
  const widened = planBarAxis(Math.min(axis.min, ...values), Math.max(axis.max, ...values));
  return {
    frame: { ...previous, axis: widened },
    records: [{ field: "axis", from: { ...axis }, to: { ...widened }, reason: "a value the lesson set lies beyond the axis" }],
  };
}

/** A value control's own step on this axis: ones while it counts in whole steps, a fifth of a step below that. */
const baseStep = (axis: DataChartAxis) => axis.step >= 1 ? 1 : axis.step / 5;
/** The value controls' start and step before a lesson's set. */
const wasOf = (previous: JsonObject | undefined) => previous
  ? { origin: axisOf(previous).min, step: typeof previous.unit === "number" ? previous.unit : baseStep(axisOf(previous)) } : undefined;

/**
 * The axis, the value controls' step when the lesson's values need a finer one (`unit`, review of #160: every lesson
 * value is on its control's step), and the table's room once the lesson has shown the table (decision 0034 §2).
 */
function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const axis = settleAxis(args, previous);
  const planned = axisOf(axis.frame);
  const unit = settleControlUnit(axis.frame, previous, rowsOf(lesson ?? args).map((row) => row.value), planned.min, baseStep(planned), wasOf(previous));
  const room = settleTableRoom(unit.frame, previous, lesson);
  return { frame: room.frame, records: [...axis.records, ...unit.records, ...room.records] };
}

function limits(args: JsonObject, frame: JsonObject, address: ParameterAddress) {
  if (address.row) {
    const axis = axisOf(frame);
    // Ones while the axis counts in whole steps, finer on an axis counted in fractions of one; finer still where the
    // lesson's values need it (the frame's unit).
    return { type: "number" as const, min: axis.min, max: axis.max, step: typeof frame.unit === "number" ? frame.unit : baseStep(axis) };
  }
  if (address.parameter.name === "shown") return { type: "integer" as const, min: 0, max: rowsOf(args).length };
  if (address.parameter.type === "boolean") return { type: "boolean" as const };
  return undefined;
}

function derive(args: JsonObject, frame: JsonObject): JsonObject {
  const rows = rowsOf(args);
  const chart: DataChartContent = {
    ...(args.title !== undefined ? { title: args.title } : {}),
    chart: "bar",
    categories: rows.map((row) => ({ as: row.name, label: row.label, value: row.value })),
    ...(args.value_label !== undefined ? { value_label: args.value_label } : {}),
    ...(args.category_label !== undefined ? { category_label: args.category_label } : {}),
    ...(args.unit !== undefined ? { unit: args.unit } : {}),
    axis: { ...axisOf(frame) },
    ...(args.show_values === true ? { show_values: true } : {}),
    ...(args.show_mean === true ? { show_mean: true } : {}),
    ...(args.show_median === true ? { show_median: true } : {}),
    ...(args.shown !== undefined ? { shown: args.shown } : {}),
  };
  // The mean and the median are of the bars drawn (0031 rule 1); when some are not drawn yet, the view says of how
  // many ("mean of 3 shown"), in the lesson's language (owner 2026-12-06).
  const shown = args.shown === undefined ? rows.length : Number(args.shown);
  const statistics = args.show_mean === true || args.show_median === true;
  return {
    chart, ...(statistics && shown > 0 && shown < rows.length ? { statistics_of: shown } : {}),
    // The table (decision 0034 §2): the bars' names and values; bars not drawn yet are blank rows.
    ...tableDerived(args, frame, { kind: "rows", count: rows.length }, () => ({
      kind: "rows", headings: [tableHeading(args.category_label), tableHeading(args.value_label, args.unit)],
      rows: rows.map((row, index): [string, string] => (index < shown ? [row.label, formatTableNumber(row.value)] : ["", ""])),
    })),
  };
}

/**
 * The mean and the median of the bars drawn, as the chart prints them (the plan's `formatDataChartNumber`), with how
 * many are drawn; and of every bar when some are not drawn yet, for a section that draws the rest.
 */
function facts(args: JsonObject): ComponentFact[] {
  const values = rowsOf(args).map((row) => row.value);
  const drawn = args.shown === undefined ? values.length : Math.max(0, Math.min(values.length, Number(args.shown)));
  const fact = (name: string, value: number | undefined, meaning: string, none: string): ComponentFact =>
    value === undefined ? { name, value: null, text: "", meaning: none } : { name, value, text: formatDataChartNumber(value), meaning };
  const shownStats = dataChartStats(values.slice(0, drawn));
  const list: ComponentFact[] = [
    { name: "drawn", value: drawn, text: String(drawn), meaning: `how many bars are drawn, the first ones in order, of ${values.length}` },
    fact("mean", shownStats?.mean, `the mean of the ${drawn} bars drawn, as the chart computes it and writes it when show_mean is on`, "no mean: no bar is drawn"),
    fact("median", shownStats?.median, `the median of the ${drawn} bars drawn, as the chart computes it and writes it when show_median is on`, "no median: no bar is drawn"),
  ];
  if (drawn < values.length) {
    const all = dataChartStats(values)!;
    list.push(
      fact("mean_all", all.mean, `the mean of all ${values.length} bars, as the chart computes it and writes it once every bar is drawn and show_mean is on`, ""),
      fact("median_all", all.median, `the median of all ${values.length} bars, as the chart computes it and writes it once every bar is drawn and show_median is on`, ""),
    );
  }
  return list;
}

export const BAR_CHART_COMPONENT: ComponentDefinition = {
  id: BAR_CHART_COMPONENT_ID,
  major: 1,
  feature: BAR_CHART_COMPONENT_FEATURE,
  plugin: { id: "shared", version: BAR_CHART_COMPONENT_PLUGIN_VERSION },
  meaning: "a bar chart: one bar per category; bars can be drawn one by one and the mean and median shown",
  signature: SIGNATURE,
  labels: { shown: "画出的条数", show_values: "显示数值", show_mean: "平均数", show_median: "中位数", show_table: "显示表格", rows: "每根条的数" },
  valid(args) {
    const count = rowsOf(args).length;
    if (args.shown !== undefined && Number(args.shown) > count) return { reason: `shown is at most the number of rows (${count})` };
    return true;
  },
  settle,
  unset: (args, address) => address.parameter.name === "shown" ? rowsOf(args).length : undefined,
  limits,
  derive,
  facts,
};
