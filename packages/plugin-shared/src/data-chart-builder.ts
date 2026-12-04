/**
 * The data chart's builder (decision 0031): one input for the five chart types. A bar chart, a picture graph and a
 * dot plot are written as the `data_chart` kind; a scatter plot and a line graph as the `plot` kind, unchanged. The
 * caller gives the chart type and the data; the program chooses every scale and computes every number shown.
 */
import type { AuthoringAction, Placement } from "../../core/src/index.js";
import { DATA_CHART_ICON_VALUES, DATA_CHART_KIND, DATA_CHART_LIMITS, type DataChartAxis } from "./data-chart.js";
import { PLOT_CHART_IDS, PLOT_CHART_LIMITS, plotChartContent, type ChartLessonNumber, type ChartValue, type PlotChartShow } from "./data-chart-plot.js";

export const DATA_CHART_TYPES = ["bar", "picture", "dot", "scatter", "line"] as const;
export type DataChartName = (typeof DATA_CHART_TYPES)[number];
export const DATA_CHART_SHOWS = ["values", "mean", "median", "best_fit", "tilt_line", "slope"] as const;
export type DataChartShow = (typeof DATA_CHART_SHOWS)[number];

/** One row of data: a bar or a column of icons has `label` and `value`; a dot has `value`; a point has `x` and `y`. */
export interface DataChartRow { label?: string; value?: ChartValue; x?: ChartValue; y?: ChartValue }

export interface DataChartInput {
  as: string;
  role: string;
  place: Placement | Record<string, unknown>;
  title?: string;
  /** The chart type, stated by the caller; never inferred from the rows. */
  chart: DataChartName;
  rows: DataChartRow[];
  /** Bar chart and picture graph: what the categories are. Dot plot: what the values measure. Scatter and line: the x axis. */
  x_label?: string;
  /** Bar chart and picture graph: what the values count. Scatter and line: the y axis. */
  y_label?: string;
  unit?: string;
  /** Picture graph: what one icon stands for. Default: the smallest of 1, 2, 5 and 10 that keeps a column to ten icons. */
  icon_value?: 1 | 2 | 5 | 10;
  show?: readonly DataChartShow[];
  /** How many rows are drawn, the first ones in order (a chart built up step by step). Default: all. */
  shown?: number;
  /** The lesson numbers a value may follow, by name. */
  lesson_numbers?: readonly ChartLessonNumber[];
  /** Scatter plot: the two lesson numbers of a line the learner tilts and lifts. */
  tilt?: { slope: string; height: string };
  /** Scatter plot: the line's name in the legend, in the lesson's language. */
  line_label?: string;
}

export interface BuiltDataChart {
  actions: AuthoringAction[];
  whole: string;
  parts: Record<string, string>;
}

const tidy = (value: number) => Number(value.toPrecision(12));
function niceStep(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(raw));
  const normalized = raw / power;
  return tidy((normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10) * power);
}

interface Item { id: string; label?: string; initial: number; min: number; max: number; number?: string }

function items(input: Pick<DataChartInput, "rows" | "lesson_numbers">, prefix: "c" | "v"): Item[] {
  const numbers = new Map((input.lesson_numbers ?? []).map((number) => [number.name, number]));
  return input.rows.map((row, index) => {
    const value = row.value ?? row.y ?? row.x;
    const id = `${prefix}${index + 1}`;
    if (typeof value === "number" && Number.isFinite(value)) return { id, label: row.label, initial: value, min: value, max: value };
    const number = typeof value === "string" ? numbers.get(value) : undefined;
    if (!number) throw new Error(`row ${index + 1}: its value is a number or the name of one of the chart's lesson numbers`);
    return { id, label: row.label, initial: number.initial, min: number.min, max: number.max, number: number.name };
  });
}

/** A bar chart's value axis: from 0, counted in ones while the bars are short, else in a round step; one step of room on top. */
export function planBarAxis(low: number, high: number): DataChartAxis {
  const top = Math.max(high, 1), bottom = Math.min(low, 0);
  let step = top - bottom <= 12 ? 1 : niceStep((top - bottom) / 8);
  while ((Math.ceil(top / step) + 1 - Math.floor(bottom / step)) > DATA_CHART_LIMITS.steps) step = niceStep(step * 1.5);
  const max = Math.ceil(top / step) * step;
  return { min: tidy(Math.floor(bottom / step) * step), max: tidy(max - top < step * 0.25 ? max + step : max), step };
}

/**
 * A dot plot's line: whole steps, each cut into the parts the data is measured in (quarters for 2 1/4), with room
 * for a dot at each end. Data too spread out to count in ones is counted in a round step, with no parts.
 */
export function planDotAxis(values: readonly number[], low: number, high: number): DataChartAxis {
  const whole = (value: number) => Math.abs(value - Math.round(value)) < 1e-9;
  let parts = 1;
  for (let candidate = 1; candidate <= DATA_CHART_LIMITS.parts; candidate += 1) {
    if (values.every((value) => whole(value * candidate))) { parts = candidate; break; }
    if (candidate === DATA_CHART_LIMITS.parts) parts = 1;
  }
  const span = Math.max(1, high - low);
  let step = span <= 30 ? 1 : niceStep(span / 20);
  if (step > 1) parts = 1;
  // Room for the dot at each end: one of the smallest ticks, but never below 0 for data that is not negative.
  const edge = step / parts;
  let min = Math.floor(low / edge + 1e-9) * edge, max = Math.ceil(high / edge - 1e-9) * edge;
  if (low - min < edge * 0.5 && (low < 0 || min - edge >= 0)) min -= edge;
  if (max - high < edge * 0.5) max += edge;
  while ((max - min) / step * parts > DATA_CHART_LIMITS.ticks && parts > 1) parts = 1;
  while ((max - min) / step > DATA_CHART_LIMITS.ticks) step = niceStep(step * 1.5);
  return { min: tidy(min), max: tidy(max), step, ...(parts > 1 ? { parts } : {}) };
}

/** The card that draws the chart: its kind and its content. A later step rewrites the card with a larger `shown`. */
export function dataChartCard(input: Omit<DataChartInput, "as" | "role" | "place">): { kind: "plot" | typeof DATA_CHART_KIND; content: Record<string, unknown> } {
  const show = new Set(input.show ?? []);
  if (input.chart === "scatter" || input.chart === "line") {
    if (input.rows.length > PLOT_CHART_LIMITS.pairs) throw new Error(`A scatter plot or line graph has at most ${PLOT_CHART_LIMITS.pairs} rows`);
    const pairs = input.rows.map((row, index) => {
      if (row.x === undefined || (row.y ?? row.value) === undefined) throw new Error(`row ${index + 1}: a point has x and y`);
      return { x: row.x, y: (row.y ?? row.value)!, ...(row.label !== undefined ? { label: row.label } : {}) };
    });
    return { kind: "plot", content: plotChartContent({
      chart: input.chart, pairs, ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.x_label !== undefined ? { x_label: input.x_label } : {}), ...(input.y_label !== undefined ? { y_label: input.y_label } : {}),
      show: [...show].filter((name): name is PlotChartShow => name === "values" || name === "best_fit" || name === "tilt_line" || name === "slope"),
      ...(input.shown !== undefined ? { shown: input.shown } : {}), ...(input.lesson_numbers ? { lesson_numbers: input.lesson_numbers } : {}), ...(input.tilt ? { tilt: input.tilt } : {}), ...(input.line_label !== undefined ? { line_label: input.line_label } : {}),
    }) };
  }
  const dot = input.chart === "dot";
  const list = items(input, dot ? "v" : "c");
  const limit = dot ? DATA_CHART_LIMITS.values : DATA_CHART_LIMITS.categories;
  if (list.length < 1 || list.length > limit) throw new Error(`A ${dot ? "dot plot" : "bar chart or picture graph"} has 1 to ${limit} rows`);
  const low = Math.min(...list.map((item) => item.min)), high = Math.max(...list.map((item) => item.max));
  let axis: DataChartAxis;
  let iconValue: number | undefined;
  if (dot) axis = planDotAxis(list.map((item) => item.initial), low, high);
  else if (input.chart === "bar") axis = planBarAxis(low, high);
  else {
    iconValue = input.icon_value ?? DATA_CHART_ICON_VALUES.find((value) => high / value <= 10) ?? 10;
    axis = { min: 0, max: Math.max(iconValue, Math.ceil(high / iconValue) * iconValue), step: iconValue };
  }
  const bindings = list.filter((item) => item.number).map((item) => ({ target: `${item.id}.value`, expression: item.number }));
  const shown = input.shown === undefined ? undefined : Math.max(0, Math.min(list.length, Math.floor(input.shown)));
  return { kind: DATA_CHART_KIND, content: {
    ...(input.title !== undefined ? { title: input.title } : {}),
    chart: input.chart,
    ...(dot
      ? { values: list.map((item) => ({ as: item.id, value: tidy(item.initial) })) }
      : { categories: list.map((item, index) => ({ as: item.id, label: item.label ?? String(index + 1), value: tidy(item.initial) })) }),
    ...(iconValue !== undefined ? { icon_value: iconValue } : {}),
    ...(dot
      ? (input.x_label ?? input.y_label) !== undefined ? { value_label: input.x_label ?? input.y_label } : {}
      : { ...(input.y_label !== undefined ? { value_label: input.y_label } : {}), ...(input.x_label !== undefined ? { category_label: input.x_label } : {}) }),
    ...(input.unit !== undefined ? { unit: input.unit } : {}),
    axis,
    ...(input.chart === "bar" && show.has("values") ? { show_values: true } : {}),
    ...(input.chart !== "picture" && show.has("mean") ? { show_mean: true } : {}),
    ...(input.chart !== "picture" && show.has("median") ? { show_median: true } : {}),
    ...(shown !== undefined ? { shown } : {}),
    ...(bindings.length ? { bindings } : {}),
  } };
}

export function buildDataChart(input: DataChartInput): BuiltDataChart {
  const { as, role, place, ...rest } = input;
  const card = dataChartCard(rest);
  const plot = card.kind === "plot";
  const item = (index: number) => `${as}#${plot ? PLOT_CHART_IDS.point(index) : `${input.chart === "dot" ? "v" : "c"}${index + 1}`}`;
  const curves = plot ? (card.content.curves as Array<{ as: string }>) : [];
  const line = curves.find((curve) => curve.as === PLOT_CHART_IDS.bestFit || curve.as === PLOT_CHART_IDS.tiltLine);
  return {
    actions: [{ do: "write", as, kind: card.kind, role, content: card.content, place } as AuthoringAction],
    whole: as,
    parts: {
      whole: as,
      ...Object.fromEntries(input.rows.map((_, index) => [`row_${index + 1}`, item(index)])),
      ...(line ? { line: `${as}#${line.as}` } : {}),
    },
  };
}
