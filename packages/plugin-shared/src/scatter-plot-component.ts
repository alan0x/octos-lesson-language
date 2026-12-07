/**
 * `shared/scatter_plot@1` (decision 0034 §1): a scatter plot as a component call, drawn as a plot card (the
 * existing drawing, as a component's plot: two lines in fixed places). Its frame keeps the axes, planned around the
 * lesson's pairs and widened only for a value the lesson sets, and the point the learner's own line turns about: the
 * middle of the data's x values, at the call, never moved after. The line of best fit is the body's (least squares
 * over the pairs drawn), never the model's; the learner's own line is a slope and its height at that middle.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { DATA_CHART_LIMITS } from "./data-chart.js";
import { PLOT_CHART_IDS, PLOT_CHART_LIMITS, niceStep, planChartAxis, writtenEquation, writtenFitLine } from "./data-chart-plot.js";
import { SHOW_TABLE_PARAMETER, formatTableNumber, settleTableRoom, tableDerived, tableHeading } from "./component-table.js";
import { controlStep, oldSteps } from "./component-steps.js";

export const SCATTER_PLOT_COMPONENT_ID = "shared/scatter_plot";
export const SCATTER_PLOT_COMPONENT_FEATURE = "plugin:shared/scatter-plot@1";
export const SCATTER_PLOT_COMPONENT_PLUGIN_VERSION = "0.4.0";

const M = DATA_CHART_LIMITS.magnitude;

const PAIR_FIELDS: readonly ComponentParameter[] = [
  { name: "x", meaning: "the point's x value", type: "number", required: true, allowed: { min: -M, max: M }, access: "hidden" },
  { name: "y", meaning: "the point's y value", type: "number", required: true, allowed: { min: -M, max: M }, access: "adjustable" },
  { name: "label", meaning: "the point's name, written beside it", type: "text", required: false, allowed: { max_length: DATA_CHART_LIMITS.label }, access: "hidden" },
];

const SIGNATURE: readonly ComponentParameter[] = [
  {
    name: "pairs", meaning: "the points, each an x and a y, in the order they are drawn", type: "rows", required: true,
    default: [{ name: "r1", x: 1, y: 2 }, { name: "r2", x: 2, y: 3 }, { name: "r3", x: 3, y: 5 }],
    allowed: { min_rows: 2, max_rows: PLOT_CHART_LIMITS.pairs }, access: "hidden", rows: { fields: PAIR_FIELDS },
  },
  { name: "x_label", meaning: "what x measures", type: "text", required: true, default: "x", allowed: { max_length: 64 }, access: "hidden" },
  { name: "y_label", meaning: "what y measures", type: "text", required: true, default: "y", allowed: { max_length: 64 }, access: "hidden" },
  { name: "title", meaning: "the chart's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
  { name: "shown", meaning: "how many points are drawn, the first ones in order; all when left out", type: "integer", required: false, allowed: { min: 0, max: PLOT_CHART_LIMITS.pairs }, access: "adjustable" },
  { name: "show_best_fit", meaning: "the line of best fit through the points drawn, with its equation", type: "boolean", required: false, default: false, access: "adjustable" },
  { name: "show_own_line", meaning: "a line fitted by eye, set by its slope and height, with its equation", type: "boolean", required: false, default: false, access: "adjustable" },
  SHOW_TABLE_PARAMETER,
  { name: "own_slope", meaning: "the slope of the line fitted by eye", type: "number", required: false, default: 0, allowed: { min: -M, max: M }, access: "adjustable" },
  { name: "own_height", meaning: "the height of the line fitted by eye at the middle of the data's x values; left out, the middle of the chart", type: "number", required: false, allowed: { min: -M, max: M }, access: "adjustable" },
];

type Pair = { name: string; x: number; y: number; label?: string };
type Range = { min: number; max: number };
interface Frame { x: Range; y: Range; pivot: number; slope: number; step: number; slope_step: number }

const tidy = (value: number) => Number(value.toPrecision(12));
const pairsOf = (args: JsonObject): Pair[] => (Array.isArray(args.pairs) ? args.pairs : []) as Pair[];
const frameOf = (frame: JsonObject) => frame as unknown as Frame;
const shownOf = (args: JsonObject) => args.shown === undefined ? pairsOf(args).length : Math.max(0, Math.min(pairsOf(args).length, Number(args.shown)));
/** The line's default height: the middle of the y axis, on the height control's step (review of #160). */
const middleHeight = (frame: Frame) => tidy(frame.y.min + Math.round((frame.y.max - frame.y.min) / 2 / frame.step) * frame.step);
const heightOf = (args: JsonObject, frame: Frame) => typeof args.own_height === "number" ? args.own_height : middleHeight(frame);
/** The slope control's step: a fiftieth of its reach, or finer where the lesson's slope needs it. */
const slopeStepOf = (frame: Frame) => typeof frame.slope_step === "number" ? frame.slope_step : tidy(frame.slope / 50);

/** The learner's steps: a hundredth of the y axis, rounded; the slope's range: steep enough to pass corner to corner. */
function steps(x: Range, y: Range): { slope: number; step: number } {
  return { slope: niceStep((2 * (y.max - y.min)) / (x.max - x.min)), step: niceStep((y.max - y.min) / 100) };
}

/**
 * The controls' steps on this frame (review of #160): the y values' and the height's, the planned step or the finest
 * nice step below it that puts each lesson value on it (the data's own resolution); the slope's, a fiftieth of its
 * reach or finer, so 0 and the lesson's slope are on it.
 */
function controlSteps(frame: Omit<Frame, "step" | "slope_step">, ys: readonly number[], slope: number | undefined, start: { step: number; slope_step: number }, old?: Frame) {
  // On a lesson's set the old steps stay steps (a learner's value kept on the card stays on one): never coarser.
  return {
    step: controlStep([...ys, ...(old ? oldSteps(old.y.min, old.step) : [])], frame.y.min, old ? Math.min(start.step, old.step) : start.step),
    slope_step: controlStep([0, ...(slope === undefined ? [] : [slope]), ...(old ? oldSteps(-old.slope, slopeStepOf(old)) : [])], -frame.slope, old ? Math.min(start.slope_step, slopeStepOf(old)) : start.slope_step),
  };
}

/** The values the frame holds: every pair, and the line's height and slope when the lesson gives them. */
function needs(args: JsonObject) {
  const pairs = pairsOf(args);
  return {
    xs: pairs.map((pair) => pair.x),
    ys: [...pairs.map((pair) => pair.y), ...(typeof args.own_height === "number" ? [args.own_height] : [])],
    slope: typeof args.own_slope === "number" ? Math.abs(args.own_slope) : 0,
    ownSlope: typeof args.own_slope === "number" ? args.own_slope : undefined,
  };
}

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  // The lesson's values only, never a learner's.
  const { xs, ys, slope, ownSlope } = needs(lesson ?? args);
  let frame: Frame;
  const records: SettleRecord[] = [];
  if (!previous) {
    const x = planChartAxis(Math.min(...xs), Math.max(...xs)), y = planChartAxis(Math.min(...ys), Math.max(...ys));
    const planned = steps(x, y);
    const reach = Math.max(planned.slope, slope > planned.slope ? niceStep(slope) : 0);
    const base = { x, y, pivot: tidy((Math.min(...xs) + Math.max(...xs)) / 2), slope: reach };
    frame = { ...base, ...controlSteps(base, ys, ownSlope, { step: planned.step, slope_step: tidy(reach / 50) }) };
  } else {
    const old = frameOf(previous);
    frame = { ...old };
    const widen = (range: Range, values: number[]) => values.every((value) => value >= range.min - 1e-9 && value <= range.max + 1e-9)
      ? range : planChartAxis(Math.min(range.min, ...values), Math.max(range.max, ...values));
    const x = widen(old.x, xs), y = widen(old.y, ys);
    if (x !== old.x || y !== old.y) {
      // The point the line turns about stays where the call put it.
      // The steps never get coarser (below): a learner's value on the old ones stays on a step.
      frame = { ...frame, x, y, slope: Math.max(old.slope, steps(x, y).slope) };
      records.push({ field: "axes", from: { x: { ...old.x }, y: { ...old.y } }, to: { x: { ...x }, y: { ...y } }, reason: "a value the lesson set lies beyond the axes" });
    }
    if (slope > frame.slope + 1e-9) {
      frame = { ...frame, slope: niceStep(slope) };
      records.push({ field: "slope", from: { slope: old.slope }, to: { slope: frame.slope }, reason: "the slope the lesson set is steeper than the control reaches" });
    }
    // The controls' steps hold every lesson value and the old steps: finer where a set needs it, recorded.
    const steeper = frame.slope !== old.slope;
    const stepped = { ...frame, ...controlSteps(frame, ys, ownSlope, { step: frame.step, slope_step: steeper ? tidy(frame.slope / 50) : slopeStepOf(old) }, old) };
    if (stepped.step !== old.step) records.push({ field: "step", from: { step: old.step }, to: { step: stepped.step }, reason: "a value the lesson set lies between the control's steps" });
    if (stepped.slope_step !== slopeStepOf(old)) records.push({ field: "slope_step", from: { slope_step: slopeStepOf(old) }, to: { slope_step: stepped.slope_step }, reason: "the slope the lesson set lies between the control's steps" });
    frame = records.length === 0 ? old : stepped;
  }
  const table = settleTableRoom(frame as unknown as JsonObject, previous, lesson);
  return { frame: table.frame, records: [...records, ...table.records] };
}

function limits(args: JsonObject, raw: JsonObject, address: ParameterAddress) {
  const frame = frameOf(raw);
  if (address.row) return { type: "number" as const, min: frame.y.min, max: frame.y.max, step: frame.step };
  switch (address.parameter.name) {
    case "shown": return { type: "integer" as const, min: 0, max: pairsOf(args).length };
    case "own_slope": return { type: "number" as const, min: -frame.slope, max: frame.slope, step: slopeStepOf(frame) };
    case "own_height": return { type: "number" as const, min: frame.y.min, max: frame.y.max, step: frame.step };
    default: return address.parameter.type === "boolean" ? { type: "boolean" as const } : undefined;
  }
}

/** The learner's own line as y = slope x + height (its height at x = 0), from its slope and its height at the pivot. */
export function scatterOwnLine(args: JsonObject, raw: JsonObject): { slope: number; height: number; equation: string } {
  const frame = frameOf(raw);
  const slope = typeof args.own_slope === "number" ? args.own_slope : 0;
  // The learner's own numbers, on the controls' steps: written exactly.
  const height = tidy(heightOf(args, frame) - slope * frame.pivot);
  return { slope, height, equation: writtenEquation(slope, height) };
}

/** The line of best fit through the pairs drawn as the legend writes it and draws it (the owner's rule), or why none. */
export function scatterBestFit(args: JsonObject, raw: JsonObject) {
  const frame = frameOf(raw);
  return writtenFitLine(pairsOf(args).slice(0, shownOf(args)), { x: frame.x, y: frame.y });
}

function derive(args: JsonObject, raw: JsonObject): JsonObject {
  const frame = frameOf(raw);
  const pairs = pairsOf(args);
  const shown = shownOf(args);
  const drawn = pairs.slice(0, shown);
  const plot = {
    ...(args.title !== undefined ? { title: args.title as string } : {}),
    axes: { x: { ...frame.x, label: String(args.x_label ?? "") }, y: { ...frame.y, label: String(args.y_label ?? "") } },
    points: drawn.map((pair, index) => ({ as: PLOT_CHART_IDS.point(index), x: pair.x, y: pair.y, label: pair.label ?? "" })),
  };
  return {
    plot: plot as unknown as JsonObject,
    best_fit: (args.show_best_fit === true ? scatterBestFit(args, raw) : "off") as unknown as JsonObject,
    own_line: (args.show_own_line === true ? scatterOwnLine(args, raw) : "off") as unknown as JsonObject,
    ...tableDerived(args, raw, { kind: "rows", count: pairs.length }, () => ({
      kind: "rows", headings: [tableHeading(args.x_label), tableHeading(args.y_label)],
      rows: pairs.map((pair, index): [string, string] => (index < shown ? [formatTableNumber(pair.x), formatTableNumber(pair.y)] : ["", ""])),
    })),
  };
}

function facts(args: JsonObject, frame: JsonObject): ComponentFact[] {
  const pairs = pairsOf(args), drawn = shownOf(args);
  const fit = scatterBestFit(args, frame);
  return [
    { name: "drawn", value: drawn, text: String(drawn), meaning: `how many points are drawn, the first ones in order, of ${pairs.length}` },
    typeof fit === "object"
      ? { name: "best_fit", value: fit.equation, text: fit.equation, meaning: `the line of best fit through the ${drawn} points drawn, as its legend writes it when show_best_fit is on` }
      : { name: "best_fit", value: null, text: "", meaning: fit === "few_points" ? "no line of best fit: fewer than two points are drawn" : "no line of best fit: every point drawn has the same x" },
  ];
}

export const SCATTER_PLOT_COMPONENT: ComponentDefinition = {
  id: SCATTER_PLOT_COMPONENT_ID,
  major: 1,
  feature: SCATTER_PLOT_COMPONENT_FEATURE,
  plugin: { id: "shared", version: SCATTER_PLOT_COMPONENT_PLUGIN_VERSION },
  meaning: "a scatter plot: points at x–y pairs; points can be drawn one by one, with the line of best fit and a line fitted by eye",
  signature: SIGNATURE,
  labels: { shown: "画出的点数", show_best_fit: "显示最佳拟合线", show_own_line: "显示目测拟合线", show_table: "显示表格", own_slope: "斜率", own_height: "中间的高度", pairs: "每个点的 y" },
  valid(args) {
    const pairs = pairsOf(args);
    if (args.shown !== undefined && Number(args.shown) > pairs.length) return { reason: `shown is at most the number of pairs (${pairs.length})` };
    return true;
  },
  settle,
  unset: (args, address, frame) => address.parameter.name === "shown" ? pairsOf(args).length
    : address.parameter.name === "own_height" ? middleHeight(frameOf(frame)) : undefined,
  limits,
  derive,
  facts,
};
