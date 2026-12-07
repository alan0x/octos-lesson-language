/**
 * `shared/picture_graph@1` (decision 0034 §1, 修订 1): a picture graph as a component call. Its picture is the data
 * chart's (`chart: "picture"`): a column of icons per category, a part of an icon for what is left. What one icon
 * stands for is the lesson's when it says so, any whole number from 1 to 100 as the question's key states it, else
 * the body's (1, 2, 5 or 10); either way it is the card's frame and never changes: a column past 20 icons gets smaller
 * icons instead, and a count past `componentIcons` icons fills its column to the top with the over-mark and its count
 * written. Nothing is refused for a count's size, at the call or by a set.
 * No numbers on the columns (0031: `show_values` is the bar chart's); they are read from the icons and the key.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { DATA_CHART_ICON_VALUES, DATA_CHART_LIMITS, formatDataChartNumber, type DataChartAxis, type DataChartContent } from "./data-chart.js";

/** What one icon may stand for when the lesson says so: any whole number from 1 to this. */
export const PICTURE_GRAPH_MAX_ICON_VALUE = 100;
import { SHOW_TABLE_PARAMETER, settleTableRoom, tableDerived, tableHeading } from "./component-table.js";

export const PICTURE_GRAPH_COMPONENT_ID = "shared/picture_graph";
export const PICTURE_GRAPH_COMPONENT_FEATURE = "plugin:shared/picture-graph@1";
export const PICTURE_GRAPH_COMPONENT_PLUGIN_VERSION = "0.4.0";

const ROW_FIELDS: readonly ComponentParameter[] = [
  { name: "label", meaning: "the category's name, written under its column", type: "text", required: true, allowed: { max_length: DATA_CHART_LIMITS.label }, access: "hidden" },
  { name: "value", meaning: "the category's count, a whole number", type: "integer", required: true, allowed: { min: 0, max: DATA_CHART_LIMITS.magnitude }, access: "adjustable" },
];

const SIGNATURE: readonly ComponentParameter[] = [
  {
    name: "rows", meaning: "the categories in order, each with its name and count", type: "rows", required: true,
    default: [{ name: "r1", label: "A", value: 4 }, { name: "r2", label: "B", value: 6 }, { name: "r3", label: "C", value: 2 }],
    allowed: { min_rows: 1, max_rows: DATA_CHART_LIMITS.categories }, access: "hidden", rows: { fields: ROW_FIELDS },
  },
  { name: "value_label", meaning: "what the counts count", type: "text", required: true, default: "Count", allowed: { max_length: 64 }, access: "hidden" },
  { name: "icon_value", meaning: "what one icon stands for, a whole number from 1 to 100, as the question's key states it (each icon stands for 4 books: 4); left out, the chart chooses 1, 2, 5 or 10", type: "integer", required: false, allowed: { min: 1, max: PICTURE_GRAPH_MAX_ICON_VALUE }, access: "hidden" },
  { name: "title", meaning: "the chart's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
  { name: "category_label", meaning: "what the categories are", type: "text", required: false, allowed: { max_length: 64 }, access: "hidden" },
  { name: "unit", meaning: "what is counted, written in the key (books)", type: "text", required: false, allowed: { max_length: 24 }, access: "hidden" },
  { name: "shown", meaning: "how many columns are drawn, the first ones in order; all when left out", type: "integer", required: false, allowed: { min: 0, max: DATA_CHART_LIMITS.categories }, access: "adjustable" },
  SHOW_TABLE_PARAMETER,
];

type Row = { name: string; label: string; value: number };
const rowsOf = (args: JsonObject): Row[] => (Array.isArray(args.rows) ? args.rows : []) as Row[];
const axisOf = (frame: JsonObject): DataChartAxis => frame.axis as DataChartAxis;
const shownOf = (args: JsonObject) => args.shown === undefined ? rowsOf(args).length : Math.max(0, Math.min(rowsOf(args).length, Number(args.shown)));

/** What one icon stands for when the lesson does not say: the smallest that keeps the tallest column to 10 icons, else to 20, else 10. */
export function pictureIconValue(high: number): number {
  const places = (value: number) => Math.ceil(high / value - 1e-9);
  return DATA_CHART_ICON_VALUES.find((value) => places(value) <= 10) ?? DATA_CHART_ICON_VALUES.find((value) => places(value) <= DATA_CHART_LIMITS.icons) ?? 10;
}

/** The room for counts up to `high` in icons of `iconValue`: whole icons, at least one. */
const room = (high: number, iconValue: number): DataChartAxis => ({ min: 0, max: Math.max(iconValue, Math.ceil(high / iconValue - 1e-9) * iconValue), step: iconValue });

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  // The lesson's counts only, never a learner's.
  const high = Math.max(0, ...rowsOf(lesson ?? args).map((row) => row.value));
  let frame: JsonObject, records: SettleRecord[] = [];
  // The room stops at the one bound: a count past it fills its column to the top, its count written over the mark.
  // `counts` keeps the largest such count the lesson gave (once needed): the room for the written count, and the reach
  // of the learner's control, so the lesson's own count is always one the learner can move from. The call is treated
  // as a set: nothing is refused.
  const bounded = (iconValue: number) => ({ axis: room(Math.min(high, DATA_CHART_LIMITS.componentIcons * iconValue), iconValue), counts: high > DATA_CHART_LIMITS.componentIcons * iconValue + 1e-9 ? high : undefined });
  if (!previous) {
    const { axis, counts } = bounded(typeof (lesson ?? args).icon_value === "number" ? Number((lesson ?? args).icon_value) : pictureIconValue(high));
    frame = { axis: axis as unknown as JsonObject, ...(counts !== undefined ? { counts } : {}) };
  } else {
    const axis = axisOf(previous), before = countsOf(previous);
    if (high <= Math.max(axis.max, before ?? 0) + 1e-9) frame = previous;
    else {
      // The key stays: more icons of the same value, smaller where the column is past 20.
      const widened = bounded(axis.step);
      frame = { ...previous, ...(widened.axis.max > axis.max ? { axis: widened.axis as unknown as JsonObject } : {}), ...(widened.counts !== undefined ? { counts: widened.counts } : {}) };
      if (widened.axis.max > axis.max) records.push({ field: "axis", from: { ...axis }, to: { ...widened.axis }, reason: "a count the lesson set needs more icons; what one icon stands for stays" });
      if (widened.counts !== undefined) records.push({ field: "counts", from: before === undefined ? {} : { counts: before }, to: { counts: widened.counts }, reason: "a count the lesson set is past the icons a column holds: its count is written over its column" });
    }
  }
  const table = settleTableRoom(frame, previous, lesson);
  return { frame: table.frame, records: [...records, ...table.records] };
}

/** The largest count past the icons a column holds that the lesson gave, if any. */
const countsOf = (frame: JsonObject): number | undefined => typeof frame.counts === "number" ? frame.counts : undefined;

function limits(args: JsonObject, frame: JsonObject, address: ParameterAddress) {
  // Up to the room's top, or to the lesson's largest count past it (a full column, its count written).
  if (address.row) return { type: "integer" as const, min: 0, max: Math.max(axisOf(frame).max, countsOf(frame) ?? 0) };
  if (address.parameter.name === "shown") return { type: "integer" as const, min: 0, max: rowsOf(args).length };
  if (address.parameter.type === "boolean") return { type: "boolean" as const };
  return undefined;
}

function derive(args: JsonObject, frame: JsonObject): JsonObject {
  const rows = rowsOf(args);
  const shown = shownOf(args);
  const axis = axisOf(frame);
  const chart: DataChartContent = {
    ...(args.title !== undefined ? { title: args.title as string } : {}),
    chart: "picture",
    categories: rows.map((row) => ({ as: row.name, label: row.label, value: row.value })),
    icon_value: axis.step,
    ...(args.value_label !== undefined ? { value_label: args.value_label as string } : {}),
    ...(args.category_label !== undefined ? { category_label: args.category_label as string } : {}),
    ...(args.unit !== undefined ? { unit: args.unit as string } : {}),
    axis: { ...axis },
    ...(args.shown !== undefined ? { shown: Number(args.shown) } : {}),
    ...(countsOf(frame) !== undefined ? { room: { counts: true } } : {}),
  };
  return {
    chart: chart as unknown as JsonObject,
    ...tableDerived(args, frame, { kind: "rows", count: rows.length }, () => ({
      kind: "rows", headings: [tableHeading(args.category_label), tableHeading(args.value_label, args.unit)],
      rows: rows.map((row, index): [string, string] => (index < shown ? [row.label, formatDataChartNumber(row.value)] : ["", ""])),
    })),
  };
}

function facts(args: JsonObject): ComponentFact[] {
  const count = rowsOf(args).length, drawn = shownOf(args);
  return [{ name: "drawn", value: drawn, text: String(drawn), meaning: `how many columns are drawn, the first ones in order, of ${count}` }];
}

export const PICTURE_GRAPH_COMPONENT: ComponentDefinition = {
  id: PICTURE_GRAPH_COMPONENT_ID,
  major: 1,
  feature: PICTURE_GRAPH_COMPONENT_FEATURE,
  plugin: { id: "shared", version: PICTURE_GRAPH_COMPONENT_PLUGIN_VERSION },
  meaning: "a picture graph: a column of icons per category, one icon standing for the key's number; columns can be drawn one by one",
  signature: SIGNATURE,
  labels: { shown: "画出的列数", show_table: "显示表格", rows: "每列的数" },
  valid(args) {
    const rows = rowsOf(args);
    if (args.shown !== undefined && Number(args.shown) > rows.length) return { reason: `shown is at most the number of rows (${rows.length})` };
    return true;
  },
  settle,
  unset: (args, address) => address.parameter.name === "shown" ? rowsOf(args).length : undefined,
  limits,
  derive,
  facts,
};
