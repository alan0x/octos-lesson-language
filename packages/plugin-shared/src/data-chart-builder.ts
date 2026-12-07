/**
 * The data chart's builder (decision 0031): one input for the five chart types. A bar chart, a picture graph and a
 * dot plot are written as the `data_chart` kind; a scatter plot and a line graph as the `plot` kind, unchanged. The
 * caller gives the chart type and the data; the program chooses every scale and computes every number shown.
 */
import type { AuthoringAction, Placement } from "../../core/src/index.js";
import { DATA_CHART_ICON_VALUES, DATA_CHART_KIND, DATA_CHART_LIMITS, type DataChartAxis } from "./data-chart.js";
import { PLOT_CHART_IDS, PLOT_CHART_LIMITS, checkChartNumbers, plotChartContent, type ChartLessonNumber, type ChartValue, type PlotChartShow } from "./data-chart-plot.js";

export const DATA_CHART_TYPES = ["bar", "picture", "dot", "scatter", "line"] as const;
export type DataChartName = (typeof DATA_CHART_TYPES)[number];
export const DATA_CHART_SHOWS = ["values", "mean", "median", "best_fit", "tilt_line"] as const;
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
  tilt?: { slope: ChartValue; height: ChartValue };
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
  checkChartNumbers(input.lesson_numbers ?? []);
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

/**
 * A bar chart's value axis: from 0, counted in ones while the bars are short, else in a round step; one step of room
 * beyond the longest bar each way, so its number never meets the axis's edge (review of #147: a negative bar's number
 * on the lowest grid line was drawn over the category's name).
 */
export function planBarAxis(low: number, high: number): DataChartAxis {
  const top = Math.max(high, 1), bottom = Math.min(low, 0);
  const span = top - bottom;
  let step = span <= 12 && span >= 2 ? 1 : niceStep(span / 8);
  const room = (edge: number, value: number) => Math.abs(edge - value) < step * 0.25;
  const range = () => {
    let max = Math.ceil(top / step) * step, min = Math.floor(bottom / step) * step;
    if (room(max, top)) max += step;
    if (bottom < 0 && room(min, bottom)) min -= step;
    return { min, max };
  };
  while ((range().max - range().min) / step > DATA_CHART_LIMITS.steps) step = niceStep(step * 1.5);
  const { min, max } = range();
  return { min: tidy(min), max: tidy(max), step };
}

/**
 * A line graph's value axis (Phase 2B-1). A line need not start at 0, as a bar must: from 0 when the data sits near 0
 * (within its own spread), else round numbers around the data, with room for a point at each end (the scatter plot's
 * axis, `planChartAxis`), in at most 20 steps.
 */
export function planLineAxis(low: number, high: number): DataChartAxis {
  if (!(high > low)) { low -= 1; high += 1; }
  let step = niceStep((high - low) / 6);
  const range = () => {
    let min = Math.floor(low / step) * step, max = Math.ceil(high / step) * step;
    if (low - min < step * 0.1) min -= step;
    if (max - high < step * 0.1) max += step;
    if (low >= 0 && low <= high - low) min = 0;
    if (high <= 0 && -high <= high - low) max = 0;
    return { min, max };
  };
  while ((range().max - range().min) / step > DATA_CHART_LIMITS.steps) step = niceStep(step * 1.5);
  const { min, max } = range();
  return { min: tidy(min), max: tidy(max), step };
}

/**
 * A dot plot's line. Every value sits on one of its smallest ticks, so equal values stack in one column and different
 * values never share one (review of #147): the ticks are the data's own resolution, a whole step cut into the parts
 * it is measured in (quarters for 2 1/4), tenths to thousandths for decimals, or a round whole step that every value is
 * a multiple of. With room for a dot at each end. Data the line cannot hold on 100 ticks is refused, with the fact.
 */
export function planDotAxis(values: readonly number[], low: number, high: number, ticks: number = DATA_CHART_LIMITS.ticks): DataChartAxis {
  const whole = (value: number) => Math.abs(value - Math.round(value)) < 1e-9;
  const span = Math.max(high - low, 0);
  const fits = (edge: number) => span / edge + 2 <= ticks;
  let step: number | undefined, parts = 1, decimal = false;
  for (let candidate = 1; candidate <= DATA_CHART_LIMITS.parts && step === undefined; candidate += 1) {
    if (values.every((value) => whole(value * candidate))) { step = 1; parts = candidate; }
  }
  if (step === undefined) {
    for (const edge of [0.1, 0.01, 0.001]) if (step === undefined && values.every((value) => whole(value / edge))) { step = edge; decimal = true; }
  }
  if (step === undefined) throw new Error("a dot plot's values are whole numbers, fractions with a denominator up to 12, or decimals to thousandths");
  if (parts === 1 && step === 1) {
    // Whole numbers: the smallest round step that every value is a multiple of and that fits the line.
    const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
    step = steps.find((each) => values.every((value) => whole(value / each)) && fits(each)) ?? 1;
  }
  const edge = step / parts;
  if (!fits(edge)) throw new Error(`a dot plot shows its values on at most ${ticks} ticks: these values need ${Math.ceil(span / edge) + 1}`);
  // Room for the dot at each end: one of the smallest ticks, but never below 0 for data that is not negative.
  let min = Math.floor(low / edge + 1e-9) * edge, max = Math.ceil(high / edge - 1e-9) * edge;
  if (low - min < edge * 0.5 && (low < 0 || min - edge >= -1e-9)) min -= edge;
  if (max - high < edge * 0.5) max += edge;
  return { min: tidy(min), max: tidy(max), step, ...(parts > 1 ? { parts } : {}), ...(decimal ? { label_style: "decimal" as const } : {}) };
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
      show: [...show].filter((name): name is PlotChartShow => name === "values" || name === "best_fit" || name === "tilt_line"),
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
    // The smallest icon that keeps the tallest column to 10 icons, else to the 20 a column holds (review of Coach #242).
    if (low < 0) throw new Error("a picture graph's values are not negative");
    const columns = (value: number) => Math.ceil(high / value - 1e-9);
    iconValue = input.icon_value ?? DATA_CHART_ICON_VALUES.find((value) => columns(value) <= 10) ?? DATA_CHART_ICON_VALUES.find((value) => columns(value) <= DATA_CHART_LIMITS.icons) ?? 10;
    if (columns(iconValue) > DATA_CHART_LIMITS.icons) {
      throw new Error(`a picture graph's column holds at most ${DATA_CHART_LIMITS.icons} icons: ${high} needs ${columns(iconValue)} icons of ${iconValue}`);
    }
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
