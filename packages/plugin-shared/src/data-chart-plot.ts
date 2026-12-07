/**
 * The data chart's scatter plot and line graph (decision 0031): both are written as the existing `plot` kind, with
 * one optional curve field added to it (`legend: false`, so a line graph's pieces list no formula). The program computes
 * everything the picture shows: the axis ranges, the line of best fit (which follows a y value on a slider, because
 * least squares is plain arithmetic in that value) and the straight pieces of a line graph (one function in pieces, as
 * the function plot's piecewise curves). No slope triangle (review of #147: the plot kind's secant marks read as data
 * points and its hint names sliders a chart may not have); the line's equation is in the legend instead.
 */

/** A number, or the name of a lesson number (n1) that the value follows. */
export type ChartValue = number | string;
export interface ChartLessonNumber { name: string; initial: number; min: number; max: number }
export interface ChartPair { x: ChartValue; y: ChartValue; label?: string }
export type PlotChartShow = "values" | "best_fit" | "tilt_line";

export interface PlotChartInput {
  chart: "scatter" | "line";
  title?: string;
  pairs: ChartPair[];
  x_label?: string;
  y_label?: string;
  show?: readonly PlotChartShow[];
  /** How many pairs are drawn, the first ones in order (a chart built up step by step). Default: all. */
  shown?: number;
  lesson_numbers?: readonly ChartLessonNumber[];
  /** A line across the scatter plot, y = slope * x + height: each a number, or a lesson number the learner moves. */
  tilt?: { slope: ChartValue; height: ChartValue };
  /** The line's name in the legend, in the lesson's language; its equation follows it. */
  line_label?: string;
}

export const PLOT_CHART_LIMITS = { pairs: 16 } as const;
export const PLOT_CHART_IDS = {
  point: (index: number) => `p${index + 1}`,
  piece: (index: number) => `piece-${index + 1}`,
  series: "data",
  bestFit: "best-fit",
  tiltLine: "tilt-line",
} as const;

const tidy = (value: number) => Number(value.toPrecision(12));
/** A number as expression text: no exponent form, which the expression language does not read. */
const text = (value: number) => {
  const plain = String(tidy(value));
  return /e/iu.test(plain) ? tidy(value).toFixed(15).replace(/\.?0+$/u, "") : plain;
};
/** A value inside an expression: a negative number in brackets, so "x--2" is never written. */
const inside = (value: string) => value.startsWith("-") ? `(${value})` : value;

/** The smallest of 1, 2 or 5 times a power of ten that is at least `raw`. */
export function niceStep(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(raw));
  const normalized = raw / power;
  return tidy((normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10) * power);
}

/**
 * An axis that holds every value the chart can take, ending on round numbers with room at both ends. It starts at
 * 0 when the data sits near 0 (within its own spread), so a quantity that can be 0 shows its 0.
 */
export function planChartAxis(low: number, high: number): { min: number; max: number } {
  if (!(high > low)) { low -= 1; high += 1; }
  const step = niceStep((high - low) / 6);
  // A value on the frame's edge would be cut in half: it gets one more step of room.
  let min = Math.floor(low / step) * step;
  let max = Math.ceil(high / step) * step;
  if (low - min < step * 0.1) min -= step;
  if (max - high < step * 0.1) max += step;
  if (low >= 0 && low <= high - low) min = 0;
  if (high <= 0 && -high <= high - low) max = 0;
  return { min: tidy(min), max: tidy(max) };
}

interface Resolved { text: string; initial: number; min: number; max: number; bound: boolean }

/**
 * A lesson number's name as an expression reads it. `x` and `y` are refused: in a plot's formula `x` is the plot's own
 * variable (review of #147: a value on a number named x drew a wrong line).
 */
const NUMBER_NAME = /^[a-z][a-z0-9_]{0,63}$/u;
export function checkChartNumbers(numbers: readonly ChartLessonNumber[]): void {
  for (const number of numbers) {
    if (!NUMBER_NAME.test(number.name) || number.name === "x" || number.name === "y") throw new Error(`a lesson number is named '${number.name}': a name is lowercase letters, digits and _, and not x or y`);
    if (![number.initial, number.min, number.max].every(Number.isFinite) || number.min > number.max) throw new Error(`lesson number '${number.name}' has no range from min to max`);
  }
}

function resolver(numbers: readonly ChartLessonNumber[]) {
  checkChartNumbers(numbers);
  const byName = new Map(numbers.map((number) => [number.name, number]));
  return (value: ChartValue, where: string): Resolved => {
    if (typeof value === "number") {
      if (!Number.isFinite(value)) throw new Error(`${where} is not a number`);
      return { text: text(value), initial: value, min: value, max: value, bound: false };
    }
    const number = byName.get(value);
    if (!number) throw new Error(`${where} names '${value}', which is not one of the chart's lesson numbers`);
    return { text: number.name, initial: number.initial, min: number.min, max: number.max, bound: true };
  };
}

/** A sum of terms as an expression, with the plain numbers added up. */
function sum(terms: Array<number | string>): string {
  const constant = terms.reduce<number>((total, term) => typeof term === "number" ? total + term : total, 0);
  const names = terms.filter((term): term is string => typeof term === "string");
  if (!names.length) return text(constant);
  return `(${[...(constant !== 0 ? [text(constant)] : []), ...names].join("+")})`;
}
const product = (a: Resolved, b: Resolved): number | string =>
  !a.bound && !b.bound ? a.initial * b.initial : `${inside(a.text)}*${inside(b.text)}`;
const term = (value: Resolved): number | string => value.bound ? value.text : value.initial;

/**
 * The least-squares line through the pairs as `slope` and `height` expressions (y = slope * x + height). With every
 * value a plain number they are numbers; a value on a lesson number stays in them by name, so the line follows it.
 * Undefined when the x values do not differ.
 */
export function bestFitLine(pairs: ReadonlyArray<{ x: Resolved; y: Resolved }>): { slope: string; height: string } | undefined {
  const n = pairs.length;
  if (n < 2) return undefined;
  const xs = pairs.map((pair) => pair.x.initial);
  if (Math.max(...xs) - Math.min(...xs) < 1e-12) return undefined;
  if (pairs.every((pair) => !pair.x.bound && !pair.y.bound)) {
    const mx = xs.reduce((a, b) => a + b, 0) / n, my = pairs.reduce((a, pair) => a + pair.y.initial, 0) / n;
    const sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
    const slope = pairs.reduce((a, pair) => a + (pair.x.initial - mx) * (pair.y.initial - my), 0) / sxx;
    return { slope: text(slope), height: text(my - slope * mx) };
  }
  const sx = sum(pairs.map((pair) => term(pair.x))), sy = sum(pairs.map((pair) => term(pair.y)));
  const sxy = sum(pairs.map((pair) => product(pair.x, pair.y))), sxx = sum(pairs.map((pair) => product(pair.x, pair.x)));
  const slope = `((${n}*${sxy}-${sx}*${sy})/(${n}*${sxx}-${sx}*${sx}))`;
  return { slope, height: `((${sy}-${slope}*${sx})/${n})` };
}

const lineAt = (line: { slope: string; height: string }, x: number | "x") => `${inside(line.slope)}*${x === "x" ? "x" : inside(text(x))}+${inside(line.height)}`;

/** The content of the `plot` card that draws a scatter plot or a line graph. */
export function plotChartContent(input: PlotChartInput): Record<string, unknown> {
  if (input.pairs.length < 1 || input.pairs.length > PLOT_CHART_LIMITS.pairs) throw new Error(`A scatter plot or line graph has 1 to ${PLOT_CHART_LIMITS.pairs} pairs`);
  const resolve = resolver(input.lesson_numbers ?? []);
  const show = new Set(input.show ?? []);
  const all = input.pairs.map((pair, index) => ({ x: resolve(pair.x, `pair ${index + 1} x`), y: resolve(pair.y, `pair ${index + 1} y`), label: pair.label }));
  const count = Math.max(0, Math.min(all.length, Math.floor(input.shown ?? all.length)));
  // A line graph joins neighbours left to right: its x values are fixed numbers, in increasing order.
  if (input.chart === "line") {
    all.forEach((pair, index) => {
      if (pair.x.bound) throw new Error(`pair ${index + 1} x: a line graph's x values are plain numbers`);
      if (index > 0 && !(pair.x.initial > all[index - 1]!.x.initial)) throw new Error(`pair ${index + 1} x: a line graph's x values increase`);
    });
  }
  // The line of best fit divides by the spread of the x values: with an x on a slider that spread can reach 0 and the
  // line could not be drawn (review of #147), so with it every x is a plain number; a y may follow a lesson number.
  if (input.chart === "scatter" && show.has("best_fit") && !(show.has("tilt_line") && input.tilt)) {
    all.forEach((pair, index) => { if (pair.x.bound) throw new Error(`pair ${index + 1} x: with the line of best fit a scatter plot's x values are plain numbers`); });
  }
  // The axes hold every pair at every value its lesson number can take, whatever is shown yet, so they never change
  // as the chart is built up or a slider moves.
  const xAxis = planChartAxis(Math.min(...all.map((pair) => pair.x.min)), Math.max(...all.map((pair) => pair.x.max)));
  const yAxis = planChartAxis(Math.min(...all.map((pair) => pair.y.min)), Math.max(...all.map((pair) => pair.y.max)));
  const drawn = all.slice(0, count);

  const points: Array<Record<string, unknown>> = [];
  const bindings: Array<Record<string, unknown>> = [];
  const curves: Array<Record<string, unknown>> = [];

  // The line across a scatter plot: the learner's own (two sliders) or the line of best fit. One line at a time.
  let line: { slope: string; height: string; id: string; label?: string } | undefined;
  if (input.chart === "scatter") {
    if (show.has("tilt_line") && input.tilt) {
      const slope = resolve(input.tilt.slope, "tilt.slope"), height = resolve(input.tilt.height, "tilt.height");
      line = { slope: slope.text, height: height.text, id: PLOT_CHART_IDS.tiltLine, label: input.line_label ?? "line" };
    } else if (show.has("best_fit")) {
      const fit = bestFitLine(drawn);
      if (fit) line = { ...fit, id: PLOT_CHART_IDS.bestFit, label: input.line_label ?? "line of best fit" };
    }
  }
  // A line on a lesson number shows its equation at the current values (the player adds it to the legend); a still line
  // shows the equation the program computed.
  const lineBound = line !== undefined && /[a-z]/iu.test(`${line.slope}${line.height}`);
  drawn.forEach((pair, index) => {
    const id = PLOT_CHART_IDS.point(index);
    points.push({ as: id, x: tidy(pair.x.initial), y: tidy(pair.y.initial), label: pair.label ?? (show.has("values") ? (input.chart === "line" ? "{y}" : "{coords}") : "") });
    if (pair.x.bound) bindings.push({ target: `${id}.x`, expression: pair.x.text });
    if (pair.y.bound) bindings.push({ target: `${id}.y`, expression: pair.y.text });
  });
  if (line) {
    const label = lineBound ? line.label : `${line.label ? `${line.label}（` : ""}${lineEquation(evaluateLine(line, 1, []) - evaluateLine(line, 0, []), evaluateLine(line, 0, []))}${line.label ? "）" : ""}`;
    curves.push({ as: line.id, expression: lineAt(line, "x"), ...(label ? { label } : {}) });
  }
  if (input.chart === "line") {
    for (let index = 0; index + 1 < drawn.length; index += 1) {
      const from = drawn[index]!, to = drawn[index + 1]!;
      const run = text(to.x.initial - from.x.initial);
      const rise = !from.y.bound && !to.y.bound ? inside(text(to.y.initial - from.y.initial)) : `(${to.y.text}-${inside(from.y.text)})`;
      curves.push({
        as: PLOT_CHART_IDS.piece(index), series: PLOT_CHART_IDS.series, from: tidy(from.x.initial), to: tidy(to.x.initial), to_closed: index + 2 === drawn.length,
        // The pieces are the data's own line, not a formula: no legend item (review of #147).
        legend: false,
        expression: `${from.y.text}+${rise}*(x-${inside(from.x.text)})/${run}`,
      });
    }
  }
  return {
    ...(input.title !== undefined ? { title: input.title } : {}),
    axes: { x: { ...xAxis, label: input.x_label ?? "" }, y: { ...yAxis, label: input.y_label ?? "" } },
    curves,
    points,
    ...(bindings.length ? { bindings } : {}),
  };
}

/**
 * The least-squares line through points with plain numbers (a component's picture, Phase 2B-1), or why there is none:
 * fewer than two points, or every point at the same x.
 */
export function fitLine(points: ReadonlyArray<{ x: number; y: number }>): { slope: number; height: number } | "few_points" | "same_x" {
  if (points.length < 2) return "few_points";
  const n = points.length;
  const mx = points.reduce((total, point) => total + point.x, 0) / n, my = points.reduce((total, point) => total + point.y, 0) / n;
  const sxx = points.reduce((total, point) => total + (point.x - mx) ** 2, 0);
  if (!(sxx > 1e-12 * Math.max(1, mx * mx))) return "same_x";
  const slope = points.reduce((total, point) => total + (point.x - mx) * (point.y - my), 0) / sxx;
  return { slope: tidy(slope), height: tidy(my - slope * mx) };
}

/** y = slope * x + height as a plot curve's expression. */
export function lineExpression(slope: number, height: number): string {
  return lineAt({ slope: text(slope), height: text(height) }, "x");
}

/** y = a x + b as the legend writes it, each number to two decimals at most (also a line's computed fact). */
export function lineEquation(slope: number, height: number): string {
  const round = (value: number) => { const rounded = Math.round(Number(`${Number(value.toPrecision(12))}e2`)) / 100; return Object.is(rounded, -0) ? 0 : rounded; };
  const a = round(slope), b = round(height);
  const slopeText = a === 0 ? "" : a === 1 ? "x" : a === -1 ? "−x" : `${String(a).replace("-", "−")}x`;
  const heightText = b === 0 ? (slopeText ? "" : "0") : slopeText ? (b < 0 ? ` − ${String(-b)}` : ` + ${String(b)}`) : String(b).replace("-", "−");
  return `y = ${slopeText}${heightText}`;
}

/** y = a x + b as a component's legend writes it, its numbers as given (already rounded by the body): never re-rounded. */
export function writtenEquation(slope: number, height: number): string {
  const write = (value: number) => String(Number(value.toPrecision(12))).replace("-", "−");
  const a = Number(slope.toPrecision(12)), b = Number(height.toPrecision(12));
  const slopeText = a === 0 ? "" : a === 1 ? "x" : a === -1 ? "−x" : `${write(a)}x`;
  const heightText = b === 0 ? (slopeText ? "" : "0") : slopeText ? (b < 0 ? ` − ${write(-b)}` : ` + ${write(b)}`) : write(b);
  return `y = ${slopeText}${heightText}`;
}

/**
 * The y axis's label step on a plot card at rest, as the card's own ticks (`planAxisTicks`): a 404 × 235 surface leaves
 * 201 units of height, labels at least 34 apart, so five intervals. A web runtime test pins this to the card's ticks.
 */
export const PLOT_LABEL_INTERVALS = 5;
export function plotLabelStep(y: { min: number; max: number }): number {
  return niceStep((y.max - y.min) / PLOT_LABEL_INTERVALS);
}

/**
 * A component's line of best fit as it is written (decision 0034 修订 1, the owner's rule): the slope rounded to
 * enough digits that its rounding error times the frame's largest x reach stays under half the y axis's finest label
 * step (half of that, for the intercept's share), then the intercept through the mean point with the rounded slope,
 * rounded to the y precision that keeps its own error under a quarter of the label step. Evaluated at any x on the
 * frame, the written line is within half a label step of the exact fit. Neither is ever written with fewer than two
 * decimals (trailing zeros trimmed): rounding to the labels made −1.8x + 1.8 read −1.8x + 2, coarser than a person's
 * own fit (review after #160). The legend, the line drawn and the computed fact all use it.
 */
export const WRITTEN_FIT_DECIMALS = 2;
export function writtenFitLine(points: ReadonlyArray<{ x: number; y: number }>, axes: { x: { min: number; max: number }; y: { min: number; max: number } }): { slope: number; height: number; equation: string } | "few_points" | "same_x" {
  const fit = fitLine(points);
  if (typeof fit !== "object") return fit;
  const n = points.length;
  const mx = points.reduce((total, point) => total + point.x, 0) / n, my = points.reduce((total, point) => total + point.y, 0) / n;
  const tolerance = plotLabelStep(axes.y) / 2;
  const reach = Math.max(Math.abs(axes.x.min), Math.abs(axes.x.max), axes.x.max - axes.x.min, 1e-12);
  // Never coarser than two decimals (the numbers a person computes, and the old legend's); finer where the rule needs it.
  const slopeDigits = Math.min(12, Math.max(WRITTEN_FIT_DECIMALS, Math.ceil(Math.log10(reach / tolerance) - 1e-9)));
  const heightDigits = Math.min(12, Math.max(WRITTEN_FIT_DECIMALS, Math.ceil(-Math.log10(tolerance / 2) - 1e-9)));
  const round = (value: number, digits: number) => { const rounded = Number(value.toFixed(digits)); return Object.is(rounded, -0) ? 0 : rounded; };
  const slope = round(fit.slope, slopeDigits);
  const height = round(my - slope * mx, heightDigits);
  return { slope, height, equation: writtenEquation(slope, height) };
}

/** The line's value at x with every lesson number at its starting value (the card's static baseline). */
function evaluateLine(line: { slope: string; height: string }, x: number, numbers: readonly ChartLessonNumber[]): number {
  const scope = Object.fromEntries(numbers.map((number) => [number.name, number.initial]));
  const value = (expression: string) => evaluateArithmetic(expression, scope);
  return value(line.slope) * x + value(line.height);
}

/** Evaluates the builder's own expressions: numbers, names, + - * / and brackets. */
function evaluateArithmetic(expression: string, scope: Record<string, number>): number {
  let at = 0;
  const peek = () => expression[at];
  const skip = () => { while (peek() === " ") at += 1; };
  const atom = (): number => {
    skip();
    if (peek() === "(") { at += 1; const inner = add(); skip(); at += 1; return inner; }
    if (peek() === "-") { at += 1; return -atom(); }
    const match = /^(?:\d+(?:\.\d+)?(?:e[-+]?\d+)?|[a-z][a-z0-9_]*)/iu.exec(expression.slice(at));
    if (!match) throw new Error(`Cannot read '${expression.slice(at, at + 12)}'`);
    at += match[0].length;
    if (/^[a-z]/iu.test(match[0])) {
      if (!(match[0] in scope)) throw new Error(`'${match[0]}' is not one of the chart's lesson numbers`);
      return scope[match[0]]!;
    }
    return Number(match[0]);
  };
  const multiply = (): number => {
    let value = atom();
    for (skip(); peek() === "*" || peek() === "/"; skip()) { const op = peek(); at += 1; const next = atom(); value = op === "*" ? value * next : value / next; }
    return value;
  };
  const add = (): number => {
    let value = multiply();
    for (skip(); peek() === "+" || peek() === "-"; skip()) { const op = peek(); at += 1; const next = multiply(); value = op === "+" ? value + next : value - next; }
    return value;
  };
  return add();
}
