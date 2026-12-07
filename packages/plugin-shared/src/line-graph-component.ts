/**
 * `shared/line_graph@1` (decision 0034 §1): a line graph as a component call. Its picture is the data chart's line
 * (`chart: "line"`): named points along the bottom, in order, joined; spaced evenly, or by `x` when every point has
 * one. The value axis is the card's frame, planned around the lesson's values without forcing 0 (`planLineAxis`) and
 * widened only for a value the lesson sets.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { DATA_CHART_LIMITS, type DataChartAxis, type DataChartContent } from "./data-chart.js";
import { planLineAxis } from "./data-chart-builder.js";
import { SHOW_TABLE_PARAMETER, formatTableNumber, settleTableRoom, tableDerived, tableHeading } from "./component-table.js";
import { settleControlUnit } from "./component-steps.js";

export const LINE_GRAPH_COMPONENT_ID = "shared/line_graph";
export const LINE_GRAPH_COMPONENT_FEATURE = "plugin:shared/line-graph@1";
export const LINE_GRAPH_COMPONENT_PLUGIN_VERSION = "0.4.0";

const POINT_FIELDS: readonly ComponentParameter[] = [
  { name: "label", meaning: "the point's name, written under it (a day, a year)", type: "text", required: true, allowed: { max_length: DATA_CHART_LIMITS.label }, access: "hidden" },
  { name: "value", meaning: "the point's value", type: "number", required: true, allowed: { min: -DATA_CHART_LIMITS.magnitude, max: DATA_CHART_LIMITS.magnitude }, access: "adjustable" },
  { name: "x", meaning: "where the point lies along the bottom when the points are not evenly apart (the year 1990); every point has one or none does, increasing", type: "number", required: false, allowed: { min: -DATA_CHART_LIMITS.magnitude, max: DATA_CHART_LIMITS.magnitude }, access: "hidden" },
];

const SIGNATURE: readonly ComponentParameter[] = [
  {
    name: "points", meaning: "the points in order along the bottom, each with its name and value", type: "rows", required: true,
    default: [{ name: "r1", label: "Mon", value: 14 }, { name: "r2", label: "Tue", value: 17 }, { name: "r3", label: "Wed", value: 16 }],
    allowed: { min_rows: 2, max_rows: DATA_CHART_LIMITS.points }, access: "hidden", rows: { fields: POINT_FIELDS },
  },
  { name: "value_label", meaning: "what the values measure", type: "text", required: true, default: "Value", allowed: { max_length: 64 }, access: "hidden" },
  { name: "title", meaning: "the chart's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
  { name: "category_label", meaning: "what the points along the bottom are (Day, Year)", type: "text", required: false, allowed: { max_length: 64 }, access: "hidden" },
  { name: "unit", meaning: "the values' unit", type: "text", required: false, allowed: { max_length: 24 }, access: "hidden" },
  { name: "shown", meaning: "how many points are drawn and joined, the first ones in order; all when left out", type: "integer", required: false, allowed: { min: 0, max: DATA_CHART_LIMITS.points }, access: "adjustable" },
  { name: "show_values", meaning: "the number at each point", type: "boolean", required: false, default: false, access: "adjustable" },
  SHOW_TABLE_PARAMETER,
];

type Point = { name: string; label: string; value: number; x?: number };
const pointsOf = (args: JsonObject): Point[] => (Array.isArray(args.points) ? args.points : []) as Point[];
const axisOf = (frame: JsonObject): DataChartAxis => frame.axis as DataChartAxis;
const shownOf = (args: JsonObject) => args.shown === undefined ? pointsOf(args).length : Math.max(0, Math.min(pointsOf(args).length, Number(args.shown)));

/** A value control's own step on this axis: ones while it counts in whole steps, a fifth of a step below that. */
const baseStep = (axis: DataChartAxis) => axis.step >= 1 ? 1 : axis.step / 5;
/** The value controls' start and step before a lesson's set. */
const wasOf = (previous: JsonObject | undefined) => previous
  ? { origin: axisOf(previous).min, step: typeof previous.unit === "number" ? previous.unit : baseStep(axisOf(previous)) } : undefined;

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  // The lesson's values only, never a learner's.
  const values = pointsOf(lesson ?? args).map((point) => point.value);
  let frame: JsonObject, records: SettleRecord[] = [];
  if (!previous) frame = { axis: planLineAxis(Math.min(...values), Math.max(...values)) as unknown as JsonObject };
  else {
    const axis = axisOf(previous);
    if (values.every((value) => value >= axis.min - 1e-9 && value <= axis.max + 1e-9)) frame = previous;
    else {
      const widened = planLineAxis(Math.min(axis.min, ...values), Math.max(axis.max, ...values));
      frame = { ...previous, axis: widened as unknown as JsonObject };
      records = [{ field: "axis", from: { ...axis }, to: { ...widened }, reason: "a value the lesson set lies beyond the axis" }];
    }
  }
  // The value controls' step when the lesson's values need a finer one than the axis's (review of #160).
  const unit = settleControlUnit(frame, previous, values, axisOf(frame).min, baseStep(axisOf(frame)), wasOf(previous));
  const room = settleTableRoom(unit.frame, previous, lesson);
  return { frame: room.frame, records: [...records, ...unit.records, ...room.records] };
}

function limits(args: JsonObject, frame: JsonObject, address: ParameterAddress) {
  if (address.row) {
    const axis = axisOf(frame);
    return { type: "number" as const, min: axis.min, max: axis.max, step: typeof frame.unit === "number" ? frame.unit : baseStep(axis) };
  }
  if (address.parameter.name === "shown") return { type: "integer" as const, min: 0, max: pointsOf(args).length };
  if (address.parameter.type === "boolean") return { type: "boolean" as const };
  return undefined;
}

function derive(args: JsonObject, frame: JsonObject): JsonObject {
  const points = pointsOf(args);
  const shown = shownOf(args);
  const chart: DataChartContent = {
    ...(args.title !== undefined ? { title: args.title as string } : {}),
    chart: "line",
    points: points.map((point) => ({ as: point.name, label: point.label, value: point.value, ...(point.x !== undefined ? { x: point.x } : {}) })),
    ...(args.value_label !== undefined ? { value_label: args.value_label as string } : {}),
    ...(args.category_label !== undefined ? { category_label: args.category_label as string } : {}),
    ...(args.unit !== undefined ? { unit: args.unit as string } : {}),
    axis: { ...axisOf(frame) },
    ...(args.show_values === true ? { show_values: true } : {}),
    ...(args.shown !== undefined ? { shown: Number(args.shown) } : {}),
  };
  return {
    chart: chart as unknown as JsonObject,
    ...tableDerived(args, frame, { kind: "rows", count: points.length }, () => ({
      kind: "rows", headings: [tableHeading(args.category_label), tableHeading(args.value_label, args.unit)],
      rows: points.map((point, index): [string, string] => (index < shown ? [point.label, formatTableNumber(point.value)] : ["", ""])),
    })),
  };
}

function facts(args: JsonObject): ComponentFact[] {
  const count = pointsOf(args).length, drawn = shownOf(args);
  return [{ name: "drawn", value: drawn, text: String(drawn), meaning: `how many points are drawn and joined, the first ones in order, of ${count}` }];
}

export const LINE_GRAPH_COMPONENT: ComponentDefinition = {
  id: LINE_GRAPH_COMPONENT_ID,
  major: 1,
  feature: LINE_GRAPH_COMPONENT_FEATURE,
  plugin: { id: "shared", version: LINE_GRAPH_COMPONENT_PLUGIN_VERSION },
  meaning: "a line graph: values at named points in order (days, years), joined by straight lines; points can be drawn one by one",
  signature: SIGNATURE,
  labels: { shown: "画出的点数", show_values: "显示数值", show_table: "显示表格", points: "每个点的数" },
  valid(args) {
    const points = pointsOf(args);
    if (args.shown !== undefined && Number(args.shown) > points.length) return { reason: `shown is at most the number of points (${points.length})` };
    const numbered = points.filter((point) => point.x !== undefined).length;
    if (numbered && numbered < points.length) return { reason: "every point has an x, or none does" };
    for (let index = 1; numbered && index < points.length; index += 1) {
      if (!(points[index]!.x! > points[index - 1]!.x!)) return { reason: `the points' x values increase left to right: point ${index + 1}'s is not more than point ${index}'s` };
    }
    return true;
  },
  settle,
  unset: (args, address) => address.parameter.name === "shown" ? pointsOf(args).length : undefined,
  limits,
  derive,
  facts,
};
