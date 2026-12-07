/**
 * The data chart (decision 0031): a `data_chart` card of the shared plugin. A list of numbers drawn as a
 * shape you can read: a bar chart, a picture graph, a dot plot (line plot) or a line graph (Phase 2B-1).
 *
 * This module is the card's program: its content rules and where everything is drawn (the scale, the bars,
 * the icons, the stacks, the mean and the median). It draws nothing itself and needs no browser. At run
 * time it imports only the number line's tick planning (which imports nothing), so the core validator and
 * the web runtime can both load it.
 *
 * The axis is given in the content and never rescales: a value that leaves it (a lesson number moved it) is
 * drawn at the edge with a marker. The mean and the median are never in the content: they are computed
 * here from the values as they stand.
 */
import { planNumberLineTicks, planTickLabels, tickLabelWidth, type PlannedTick, type TickLabel } from "../../plugin-math/src/number-line.js";

export const DATA_CHART_KIND = "data_chart";
export const DATA_CHART_FEATURE = "plugin:shared/data-chart@1";
/** The shared plugin version that introduced the data chart. */
export const DATA_CHART_PLUGIN_VERSION = "0.2.0";
/** A line graph (`chart: "line"`), Phase 2B-1: an older plugin's data chart refuses it. */
export const DATA_CHART_LINE_FEATURE = "plugin:shared/data-chart-line@1";
export const DATA_CHART_LINE_PLUGIN_VERSION = "0.4.0";

/** Numeric fields of a data chart that lesson variables may drive: a category's, a value's or a point's `value`, nothing else. */
export const DATA_CHART_BINDINGS = {
  categories: ["value"],
  values: ["value"],
  points: ["value"],
} as const;

/** Content fields whose items are addressable parts (`chart#c1`). */
export const DATA_CHART_PART_FIELDS = ["categories", "values", "points"] as const;

/** What one icon of a picture graph may stand for. */
export const DATA_CHART_ICON_VALUES = [1, 2, 5, 10] as const;

export const DATA_CHART_LIMITS = {
  categories: 12,
  values: 30,
  /** A line graph's points. */
  points: 16,
  /** Equal parts of one unit on a dot plot's line. */
  parts: 12,
  /** Tick steps on a bar chart's value axis. */
  steps: 20,
  /** Smallest ticks on a dot plot's line. */
  ticks: 100,
  /**
   * Smallest ticks on the dot plot component's line (decision 0034 §1: the body picks the ticks; 0 to 100 scores need
   * 102): at most as many as the line holds dots of the smallest size (3 units across 452), so dots of different
   * values never share a column. Past it (修订 1) the component's ticks get coarser and their labels thin; the dots
   * stay at their exact values. The one place this bound is set.
   */
  componentTicks: 150,
  /** The dot plot component's smallest dot (修订 1): neighbours closer than this overlap a little, never stack. */
  componentDot: 6,
  /** Icon places in one column of a picture graph a lesson writes (axis.max ÷ icon_value). */
  icons: 20,
  /**
   * Icons in one column of the picture graph component (decision 0034 §1, 修订 1: the owner, 2026-12-07): past 20
   * they get smaller and the column may wrap within its slot (`pictureColumns`); a count needing more than 200 fills the
   * column to the top, with the over-mark and its count written. Never refused. The one place this bound is set.
   */
  componentIcons: 200,
  /** Characters in a category's name. */
  label: 40,
  /** The largest size of a value or an axis end. */
  magnitude: 1e6,
} as const;

export type DataChartType = "bar" | "picture" | "dot" | "line";

export interface DataChartCategory {
  as: string;
  /** The category's name, written under its bar or column. */
  label: string;
  value: number;
}

export interface DataChartValue {
  as: string;
  value: number;
}

/** A line graph's point: its name along the bottom, its value, and where it lies along the bottom when spaced by number. */
export interface DataChartPoint {
  as: string;
  label: string;
  value: number;
  /** Every point has one, or none does: then the points are spaced by it, else evenly. Increasing. */
  x?: number;
}

export interface DataChartAxis {
  min: number;
  max: number;
  /** The tick step: a bar chart's grid lines, a dot plot's whole steps. A picture graph draws no ticks. */
  step: number;
  /** Dot plot: how many equal parts each unit is cut into (4 = quarters). Needs a whole-number step. */
  parts?: number;
  /** Dot plot: how the ticks are named. Default: fractions when the units are cut into parts. */
  label_style?: "fraction" | "decimal";
}

export interface DataChartContent {
  title?: string;
  chart: DataChartType;
  /** Bar chart and picture graph: 1 to 12 categories. */
  categories?: DataChartCategory[];
  /** Picture graph: what one icon stands for (default 1): 1, 2, 5 or 10 in a lesson's chart, any whole number on the component's. */
  icon_value?: number;
  /** Dot plot: 1 to 30 values. */
  values?: DataChartValue[];
  /** Line graph: 1 to 16 points, in order along the bottom, joined. */
  points?: DataChartPoint[];
  /** The name of what the values count or measure. */
  value_label?: string;
  /** Bar chart, picture graph and line graph: the name of what the categories (points) are. */
  category_label?: string;
  /** The values' unit ("mm"), written with the value's name and in a picture graph's key. */
  unit?: string;
  /** The value axis, the number line, or (picture graph) the room: given, never rescaled. */
  axis: DataChartAxis;
  /** Bar chart and line graph: the number above each bar or point. */
  show_values?: boolean;
  /** Bar chart and dot plot: a mark at the mean of the values drawn, with its value. */
  show_mean?: boolean;
  /** Bar chart and dot plot: a mark at the median of the values drawn, with its value. */
  show_median?: boolean;
  /** How many data items are drawn: the first N categories or values, in order. Default: all. */
  shown?: number;
  /** Lesson numbers driving a `value` (`{ target: "c2.value", expression: "n1" }`). */
  bindings?: unknown[];
  /**
   * Dot plot drawn for the dot plot component only (decision 0034 §1; a lesson's content cannot write it): the room
   * its frame keeps, the tallest stack and both marks' lanes, whatever is drawn or shown now, so the card keeps its
   * size while the learner moves dots or switches the marks. A stack taller than the room is pressed together.
   */
  room?: {
    /** Dot plot: the tallest stack the room keeps. */
    stack?: number;
    /** Dot plot: the values' own step (the line's ticks may be coarser): dots stack by it and are sized by it. */
    unit?: number;
    /** Picture graph: room above the columns for the count of a column past its icons. */
    counts?: boolean;
  };
}

type Fail = (path: string, message: string) => never;

function record(value: unknown, path: string, fail: Fail): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(path, "Expected an object");
  return value as Record<string, unknown>;
}

function only(value: Record<string, unknown>, allowed: readonly string[], path: string, fail: Fail): void {
  for (const key of Object.keys(value)) if (!allowed.includes(key)) fail(`${path}/${key}`, `Unknown data chart field '${key}'`);
}

function text(raw: unknown, path: string, fail: Fail, max: number): void {
  if (raw !== undefined && (typeof raw !== "string" || raw.length > max)) fail(path, `Expected text of at most ${max} characters`);
}

function flag(raw: unknown, path: string, fail: Fail): void {
  if (raw !== undefined && typeof raw !== "boolean") fail(path, "Expected true or false");
}

function finite(raw: unknown, path: string, fail: Fail): number {
  if (typeof raw !== "number" || !Number.isFinite(raw) || Math.abs(raw) > DATA_CHART_LIMITS.magnitude) {
    fail(path, `Expected a number between −${DATA_CHART_LIMITS.magnitude.toLocaleString("en-US")} and ${DATA_CHART_LIMITS.magnitude.toLocaleString("en-US")}`);
  }
  return raw as number;
}

const near = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
const whole = (value: number) => near(value, Math.round(value));

const CHART_NAMES: Readonly<Record<DataChartType, string>> = { bar: "bar chart", picture: "picture graph", dot: "dot plot", line: "line graph" };

/** The fields each chart draws; any other field is refused, so nothing is written that does nothing. */
const CHART_FIELDS: Readonly<Record<DataChartType, readonly string[]>> = {
  bar: ["categories", "category_label", "show_values", "show_mean", "show_median"],
  picture: ["categories", "category_label", "icon_value"],
  dot: ["values", "show_mean", "show_median"],
  line: ["points", "category_label", "show_values"],
};
const COMMON_FIELDS = ["title", "chart", "value_label", "unit", "axis", "shown", "bindings"] as const;

/** The ids (canonical) or aliases (authoring) of the items a binding drives. */
function boundItems(content: { bindings?: unknown }): Set<string> {
  const bound = new Set<string>();
  for (const binding of Array.isArray(content.bindings) ? content.bindings : []) {
    const target = (binding as { target?: unknown } | null)?.target;
    if (typeof target === "string" && target.endsWith(".value")) bound.add(target.slice(0, -".value".length));
  }
  return bound;
}

/**
 * Checks a data chart's content (decision 0031). `fail` throws the caller's error with a JSON path.
 * Aliases, binding targets and variables are checked by the core validator; this checks what only the
 * chart knows. A written value lies on the axis; a value a lesson number drives is not checked against
 * the axis, because the player draws it at the edge when it leaves.
 */
export function validateDataChartContent(raw: unknown, path: string, fail: Fail): void {
  const content = record(raw, path, fail);
  if (content.chart !== "bar" && content.chart !== "picture" && content.chart !== "dot" && content.chart !== "line") fail(`${path}/chart`, "The chart is bar, picture, dot or line");
  const chart = content.chart as DataChartType;
  const name = CHART_NAMES[chart];
  const every = Object.values(CHART_FIELDS).flat();
  for (const key of Object.keys(content)) {
    if (COMMON_FIELDS.includes(key as never) || CHART_FIELDS[chart].includes(key)) continue;
    if (every.includes(key)) fail(`${path}/${key}`, `A ${name} has no '${key}'`);
    fail(`${path}/${key}`, `Unknown data chart field '${key}'`);
  }
  text(content.title, `${path}/title`, fail, 120);
  text(content.value_label, `${path}/value_label`, fail, 64);
  text(content.category_label, `${path}/category_label`, fail, 64);
  text(content.unit, `${path}/unit`, fail, 24);
  flag(content.show_values, `${path}/show_values`, fail);
  flag(content.show_mean, `${path}/show_mean`, fail);
  flag(content.show_median, `${path}/show_median`, fail);

  const axisPath = `${path}/axis`;
  const axis = record(content.axis, axisPath, fail);
  only(axis, chart === "dot" ? ["min", "max", "step", "parts", "label_style"] : ["min", "max", "step"], axisPath, fail);
  const min = finite(axis.min, `${axisPath}/min`, fail);
  const max = finite(axis.max, `${axisPath}/max`, fail);
  if (!(min < max)) fail(axisPath, "The axis needs min < max");
  const step = finite(axis.step, `${axisPath}/step`, fail);
  if (!(step > 0)) fail(`${axisPath}/step`, "The tick step is a positive number");
  const steps = (max - min) / step;
  let iconValue = 1;
  if ((chart === "bar" || chart === "line") && steps > DATA_CHART_LIMITS.steps + 1e-9) {
    fail(`${axisPath}/step`, `The axis holds more than ${DATA_CHART_LIMITS.steps} steps; use a larger step`);
  }
  if (chart === "picture") {
    if (min !== 0) fail(`${axisPath}/min`, "A picture graph counts its icons from 0");
    if (content.icon_value !== undefined && !DATA_CHART_ICON_VALUES.includes(content.icon_value as never)) {
      fail(`${path}/icon_value`, `One icon stands for ${DATA_CHART_ICON_VALUES.slice(0, -1).join(", ")} or ${DATA_CHART_ICON_VALUES.at(-1)}`);
    }
    iconValue = (content.icon_value ?? 1) as number;
    if (max / iconValue > DATA_CHART_LIMITS.icons + 1e-9) {
      fail(`${axisPath}/max`, `A column holds at most ${DATA_CHART_LIMITS.icons} icons; let one icon stand for more, or lower the axis max`);
    }
  }
  if (chart === "dot") {
    const parts = axis.parts ?? 1;
    if (!Number.isInteger(parts) || (parts as number) < 1 || (parts as number) > DATA_CHART_LIMITS.parts) {
      fail(`${axisPath}/parts`, `Parts are a whole number from 1 to ${DATA_CHART_LIMITS.parts}`);
    }
    if ((parts as number) > 1 && !Number.isInteger(step)) fail(`${axisPath}/parts`, "Units cut into parts need a whole-number step");
    if (axis.label_style !== undefined && axis.label_style !== "fraction" && axis.label_style !== "decimal") {
      fail(`${axisPath}/label_style`, "The label style is fraction or decimal");
    }
    if (axis.label_style === "fraction" && !Number.isInteger(step)) fail(`${axisPath}/label_style`, "Fraction labels need a whole-number step");
    const ticks = (parts as number) > 1 ? (max - min) * (parts as number) : steps;
    if (ticks > DATA_CHART_LIMITS.ticks + 1e-9) {
      fail(axisPath, `The line holds more than ${DATA_CHART_LIMITS.ticks} of the smallest ticks; use a larger step or fewer parts`);
    }
  }

  const field = chart === "dot" ? "values" : chart === "line" ? "points" : "categories";
  const limit = DATA_CHART_LIMITS[field];
  const itemsPath = `${path}/${field}`;
  const list = content[field];
  if (!Array.isArray(list) || list.length < 1 || list.length > limit) fail(itemsPath, `A ${name} has 1 to ${limit} ${field}`);
  const bound = boundItems(content);
  const items = (list as unknown[]).map((item, index) => record(item, `${itemsPath}/${index}`, fail));
  for (const [index, item] of items.entries()) {
    const itemPath = `${itemsPath}/${index}`;
    only(item, chart === "dot" ? ["as", "value"] : chart === "line" ? ["as", "label", "value", "x"] : ["as", "label", "value"], itemPath, fail);
    if (typeof item.as !== "string" || !item.as) fail(`${itemPath}/as`, "Each item has a name (as), so the lesson can point at it");
    if (chart !== "dot" && (typeof item.label !== "string" || !item.label.trim() || item.label.length > DATA_CHART_LIMITS.label)) {
      fail(`${itemPath}/label`, `A ${chart === "line" ? "point" : "category"}'s name is text of 1 to ${DATA_CHART_LIMITS.label} characters`);
    }
    if (item.x !== undefined) finite(item.x, `${itemPath}/x`, fail);
    const value = finite(item.value, `${itemPath}/value`, fail);
    if (bound.has(item.as as string)) continue;
    if (value < min - 1e-9 || value > max + 1e-9) fail(`${itemPath}/value`, `A written value lies on the axis (${min} to ${max})`);
  }
  // A line graph's points are spaced by their numbers only when every point has one, increasing left to right: no
  // number can be invented for a point without one, and no point re-ordered (the first `shown` are drawn).
  if (chart === "line") {
    const numbered = items.filter((item) => item.x !== undefined).length;
    if (numbered && numbered < items.length) {
      fail(`${itemsPath}/${items.findIndex((item) => item.x === undefined)}/x`, "Every point has an x, or none does");
    }
    for (let index = 1; numbered && index < items.length; index += 1) {
      if (!((items[index]!.x as number) > (items[index - 1]!.x as number))) {
        fail(`${itemsPath}/${index}/x`, `The points' x values increase left to right: point ${index + 1}'s is not more than point ${index}'s`);
      }
    }
  }
  if (content.shown !== undefined && (!Number.isInteger(content.shown) || (content.shown as number) < 0 || (content.shown as number) > items.length)) {
    fail(`${path}/shown`, `shown is a whole number from 0 to ${items.length}, the number of ${field}`);
  }
  if (content.bindings !== undefined) {
    if (!Array.isArray(content.bindings)) fail(`${path}/bindings`, "Expected an array");
    for (const [index, binding] of content.bindings.entries()) {
      // A binding that writes a label would overwrite a category's name.
      only(record(binding, `${path}/bindings/${index}`, fail), ["target", "expression"], `${path}/bindings/${index}`, fail);
    }
  }
}

/** A number as the chart prints it: at most two decimals, no trailing zeros, a true minus sign. */
export function formatDataChartNumber(value: number): string {
  // Rounded half up on the number as written (2.675 is 2.68), not on its binary value (review of #147).
  const rounded = Math.round(Number(`${Number(value.toPrecision(12))}e2`)) / 100;
  const printed = String(Object.is(rounded, -0) ? 0 : rounded);
  return printed.startsWith("-") ? `−${printed.slice(1)}` : printed;
}

/** The mean and the median of the values, or undefined when there are none. */
export function dataChartStats(values: readonly number[]): { mean: number; median: number } | undefined {
  const finiteValues = values.filter((value) => Number.isFinite(value));
  if (!finiteValues.length) return undefined;
  const sorted = [...finiteValues].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return {
    mean: finiteValues.reduce((sum, value) => sum + value, 0) / finiteValues.length,
    median: sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2,
  };
}

/** The whole icons and the part of one more (0 when none) that draw `value` when one icon stands for `iconValue`. */
export function pictureIcons(value: number, iconValue: number): { whole: number; part: number } {
  const units = Math.max(0, value) / iconValue;
  const wholeIcons = Math.floor(units + 1e-9);
  const part = units - wholeIcons;
  return { whole: wholeIcons, part: part < 1e-9 ? 0 : Number(part.toPrecision(12)) };
}

/**
 * The level of each dot, in order: the lowest one where it touches no dot placed before it. Equal values
 * (the same x) so stack in a column; a value sliding along the line climbs over the stacks it passes.
 */
export function stackDots(xs: readonly number[], diameter: number): number[] {
  const placed: Array<{ x: number; level: number }> = [];
  return xs.map((x) => {
    const taken = new Set(placed.filter((other) => Math.abs(other.x - x) < diameter - 0.5).map((other) => other.level));
    let level = 0;
    while (taken.has(level)) level += 1;
    placed.push({ x, level });
    return level;
  });
}

/** About how wide text is drawn at `fontSize` (bold sans-serif; a CJK character is about one em). */
export function dataChartTextWidth(value: string, fontSize: number): number {
  let ems = 0;
  for (const char of value) {
    ems += char.codePointAt(0)! >= 0x2e80 ? 1.05 : /[il.,:;'|!\s]/u.test(char) ? 0.32 : /[A-Z0-9mw]/u.test(char) ? 0.66 : 0.57;
  }
  return ems * fontSize;
}

export interface CategoryLabelFit {
  fontSize: number;
  lineHeight: number;
  /** The most lines any label takes. */
  rows: number;
  /** Each label's lines, in order. */
  lines: string[][];
}

const LABEL_SIZES = [13, 12, 11, 10, 9] as const;
const LABEL_ROWS = 3;

/** A label's words; a CJK character is a word of its own that joins the one before without a space. */
function labelWords(label: string): Array<{ text: string; joined: boolean }> {
  const words: Array<{ text: string; joined: boolean }> = [];
  for (const word of label.trim().split(/\s+/u)) {
    let run = "";
    let first = true;
    const push = (piece: string) => { if (piece) { words.push({ text: piece, joined: !first }); first = false; } };
    for (const char of word) {
      if (char.codePointAt(0)! >= 0x2e80) { push(run); run = ""; push(char); } else run += char;
    }
    push(run);
  }
  return words;
}

/** Lines of whole words no wider than `width`, or undefined when a word alone is wider. */
function wrapWords(label: string, width: number, fontSize: number): string[] | undefined {
  const lines: string[] = [];
  let line = "";
  for (const word of labelWords(label)) {
    if (dataChartTextWidth(word.text, fontSize) > width) return undefined;
    const joined = line ? `${line}${word.joined ? "" : " "}${word.text}` : word.text;
    if (!line || dataChartTextWidth(joined, fontSize) <= width) line = joined;
    else { lines.push(line); line = word.text; }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Lines of whole words where they fit; a word wider than `width` on its own is cut where the width runs
 * out. At most `rows` lines: what is left over ends in "…".
 */
function wrapCutting(label: string, width: number, fontSize: number, rows: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of labelWords(label)) {
    const joined = line ? `${line}${word.joined ? "" : " "}${word.text}` : word.text;
    if (dataChartTextWidth(joined, fontSize) <= width) { line = joined; continue; }
    if (line) lines.push(line);
    line = "";
    for (const char of word.text) {
      if (line && dataChartTextWidth(line + char, fontSize) > width) { lines.push(line); line = ""; }
      line += char;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= rows) return lines;
  let last = lines[rows - 1]!;
  while (last.length > 1 && dataChartTextWidth(`${last}…`, fontSize) > width) last = last.slice(0, -1);
  return [...lines.slice(0, rows - 1), `${last}…`];
}

/**
 * Category names under their bars, none wider than `width`: at the largest size at which every name fits
 * in up to three lines of whole words. When none does, at the smallest size and up to `slack` wider (the
 * rest of the slot), cutting only a word that is still too wide.
 */
export function fitCategoryLabels(labels: readonly string[], width: number, slack = 0): CategoryLabelFit {
  for (const fontSize of LABEL_SIZES) {
    const lines = labels.map((label) => wrapWords(label, width, fontSize));
    if (lines.every((each) => each !== undefined && each.length <= LABEL_ROWS)) {
      return { fontSize, lineHeight: fontSize + 3, rows: Math.max(1, ...lines.map((each) => each!.length)), lines: lines as string[][] };
    }
  }
  const fontSize = LABEL_SIZES.at(-1)!;
  const lines = labels.map((label) => wrapCutting(label, width + slack, fontSize, LABEL_ROWS));
  return { fontSize, lineHeight: fontSize + 3, rows: Math.max(1, ...lines.map((each) => each.length)), lines };
}

/** The view box's width, in board units, of every data chart. */
export const DATA_CHART_VIEW_WIDTH = 520;

export interface PlannedText { text: string; x: number; y: number }

/** A category's name under its bar or column: its lines, the middle of each, and the first line's baseline. */
export interface PlannedCategoryLabel { lines: string[]; x: number; y: number; fontSize: number; lineHeight: number }

/**
 * Where a value past an end of the axis is marked: the tip of a small arrow pointing off the axis (up or
 * down on a bar chart and a picture graph; right for "above" and left for "below" on a dot plot).
 */
export interface PlannedOverflow { side: "above" | "below"; x: number; y: number }

export interface PlannedStat {
  kind: "mean" | "median";
  /** The value itself, never clamped. */
  value: number;
  /** The value as printed (at most two decimals). */
  text: string;
  /** Where its mark is drawn along the value axis (x on a dot plot, y on a bar chart), kept on the axis. */
  at: number;
  /** Where its words are written (their middle on a dot plot; their start on a bar chart). */
  label: { x: number; y: number };
  /**
   * A bar chart component with some bars not drawn yet (decision 0032): of how many bars the value is, written as a
   * second line on the outer side of the words ("of 3 shown"), so the two statistics' words never meet.
   */
  of?: { count: number; x: number; y: number };
}

/** How a chart is drawn beyond its content: a bar chart component's statistics of the first bars (decision 0032). */
export interface DataChartPlanOptions {
  /** The mean and the median are of this many bars, fewer than the chart has: the words say so. */
  statisticsOf?: number;
}

/** The words for "of N shown", in both languages, as the view writes them; the plan keeps room for the longer. */
export const DATA_CHART_STATISTICS_OF_WORDS = { source: "前 {count} 根", en: "of {count} shown" } as const;

export interface PlannedBar {
  id: string;
  value: number;
  /** The bar; none when the value is not a number. */
  rect?: { x: number; y: number; width: number; height: number };
  overflow?: PlannedOverflow;
  /** The number above the bar (`show_values`). */
  valueText?: PlannedText & { fontSize: number };
  label: PlannedCategoryLabel;
}

export interface PlannedIcon { cx: number; cy: number; r: number; /** 1 for a whole icon, less for the part drawn. */ part: number }

export interface PlannedColumn {
  id: string;
  value: number;
  icons: PlannedIcon[];
  overflow?: PlannedOverflow;
  /** The count of a column past its icons, over its mark (the picture graph component). */
  count?: PlannedText;
  label: PlannedCategoryLabel;
}

export interface PlannedDot { id: string; value: number; cx: number; cy: number; r: number; level: number; overflow?: PlannedOverflow }

interface PlanBase {
  width: number;
  height: number;
  /** The value's name with its unit, when either is written. */
  valueTitle?: PlannedText;
  categoryTitle?: PlannedText;
  /** How many items are drawn (`shown`). */
  shown: number;
}

export interface BarChartPlan extends PlanBase {
  chart: "bar";
  plot: { x0: number; x1: number; top: number; bottom: number };
  /** Where bars start: 0, or the end of the axis nearest to it. */
  baselineY: number;
  /** One grid line per tick step; `label` on those whose number is written. */
  ticks: Array<{ value: number; y: number; label?: string }>;
  bars: PlannedBar[];
  mean?: PlannedStat;
  median?: PlannedStat;
}

export interface PictureGraphPlan extends PlanBase {
  chart: "picture";
  plot: { x0: number; x1: number; top: number; bottom: number };
  iconValue: number;
  /** Icon places in each column (axis.max ÷ icon_value). */
  places: number;
  columns: PlannedColumn[];
  /** The key ("each ● stands for 5"): its middle and baseline; the view writes it in the board's language. */
  key: { x: number; y: number; iconValue: number; unit?: string };
}

export interface DotPlotPlan extends PlanBase {
  chart: "dot";
  line: { x0: number; x1: number; y: number };
  ticks: Array<{ value: number; x: number; major: boolean }>;
  /** The tick labels drawn (thinned so none overlap), each at its tick's x, its top at `y`. */
  labels: Array<{ value: number; x: number; y: number; label: TickLabel }>;
  /** The dots' diameter: the same for every state the chart's lesson numbers can reach. */
  diameter: number;
  dots: PlannedDot[];
  mean?: PlannedStat;
  median?: PlannedStat;
  /** The top of the room kept for stacks. */
  top: number;
}

/** A line graph's point: where it is drawn, and its number above it (`show_values`). */
export interface PlannedLinePoint { id: string; value: number; cx: number; cy: number; overflow?: PlannedOverflow; valueText?: PlannedText & { fontSize: number } }

export interface LineGraphPlan extends PlanBase {
  chart: "line";
  plot: { x0: number; x1: number; top: number; bottom: number };
  /** One grid line per tick step; `label` on those whose number is written. */
  ticks: Array<{ value: number; y: number; label?: string }>;
  /** Spaced by the points' own numbers (`x`), or evenly. */
  spacing: "even" | "by_x";
  /** Where every point lies along the bottom, drawn or not: a small tick on the bottom line. */
  marks: Array<{ id: string; x: number }>;
  /** The points drawn (the first `shown`), in order. */
  points: PlannedLinePoint[];
  /** The straight pieces joining the points drawn, in order. */
  segments: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  /** Every point's name, drawn or not; a name that would meet one kept before it is left out (`shown: false`). */
  labels: Array<{ id: string; shown: boolean; label: PlannedCategoryLabel }>;
}

export type DataChartPlan = BarChartPlan | PictureGraphPlan | DotPlotPlan | LineGraphPlan;

type Item = { id: string; label: string; value: number; bound: boolean; x?: number };

function chartItems(content: DataChartContent): Item[] {
  const bound = boundItems(content);
  const raw = (content.chart === "dot" ? content.values : content.chart === "line" ? content.points : content.categories) ?? [];
  return (raw as unknown as Array<Record<string, unknown>>).map((item) => {
    const id = String(item.id ?? item.as ?? "");
    return {
      id, label: typeof item.label === "string" ? item.label : "",
      value: typeof item.value === "number" ? item.value : Number.NaN,
      bound: bound.has(id) || (typeof item.as === "string" && bound.has(item.as)),
      ...(typeof item.x === "number" && Number.isFinite(item.x) ? { x: item.x } : {}),
    };
  });
}

function shownCount(content: DataChartContent, count: number): number {
  const shown = content.shown;
  return typeof shown === "number" && Number.isFinite(shown) ? Math.min(count, Math.max(0, Math.floor(shown))) : count;
}

/**
 * A value's name with its unit in brackets ("Length (in)"); the name alone when the two say the same thing ("Pencils"
 * and "pencils": the same words, trimmed, ignoring case), so it never reads "Pencils (pencils)" (owner, 2026-12-07).
 */
export function nameWithUnit(name: string, unit: string): string {
  const said = name.trim(), units = unit.trim();
  if (!said || !units || said.toLowerCase() === units.toLowerCase()) return said;
  return `${said} (${units})`;
}

const valueTitleText = (content: DataChartContent) => {
  const name = content.value_label?.trim() ?? "", unit = content.unit?.trim() ?? "";
  return name ? nameWithUnit(name, unit) : unit ? `(${unit})` : "";
};

const PLOT_HEIGHT = 220;
const SIDE = 12;
/** The size the mean's and the median's words are written at. */
const STAT_FONT = 11;

/** The category names' fit and the rows below the plot they need: the same whatever is shown. */
function categoryZone(items: readonly Item[], slot: number) {
  const fit = fitCategoryLabels(items.map((item) => item.label), slot - 6, 4);
  return { fit, height: 8 + fit.rows * fit.lineHeight + 4 };
}

function categoryLabel(fit: CategoryLabelFit, index: number, x: number, plotBottom: number): PlannedCategoryLabel {
  return { lines: fit.lines[index] ?? [], x, y: plotBottom + 8 + fit.fontSize, fontSize: fit.fontSize, lineHeight: fit.lineHeight };
}

function planBarChart(content: DataChartContent, options: DataChartPlanOptions = {}): BarChartPlan {
  const { min, max, step } = content.axis;
  const items = chartItems(content);
  const shown = shownCount(content, items.length);
  const stats = content.show_mean || content.show_median;
  const planned = planNumberLineTicks({ range: { min, max }, ticks: { step } });
  const labelWidth = Math.max(8, ...planned.map((tick) => tick.label ? tickLabelWidth(tick.label) : 0));
  const title = valueTitleText(content);
  const x0 = SIDE + labelWidth + 8;
  // Room on the right for the words "Mean 6.25" and "Median 6.25", kept whenever either is asked for: as wide
  // as the longest number the axis can name, so it does not change as a slider moves.
  const longest = `${min < 0 ? "−" : ""}${"8".repeat(String(Math.trunc(Math.max(Math.abs(min), Math.abs(max)))).length)}.88`;
  // A component's chart keeps room for "of 12 shown" too, whatever is shown now, so the plot never narrows as bars appear.
  const most = String(DATA_CHART_LIMITS.categories);
  const ofRoom = options.statisticsOf === undefined ? 0 : Math.max(
    dataChartTextWidth(DATA_CHART_STATISTICS_OF_WORDS.en.replace("{count}", most), STAT_FONT),
    dataChartTextWidth(DATA_CHART_STATISTICS_OF_WORDS.source.replace("{count}", most), STAT_FONT));
  const statRoom = 6 + Math.ceil(Math.max(dataChartTextWidth(`Median ${longest}`, STAT_FONT), dataChartTextWidth(`中位数 ${longest}`, STAT_FONT), ofRoom));
  const x1 = DATA_CHART_VIEW_WIDTH - SIDE - (stats ? statRoom : 0);
  const top = 4 + (title ? 20 : 0) + 24;
  const bottom = top + PLOT_HEIGHT;
  const y = (value: number) => bottom - (Math.min(max, Math.max(min, value)) - min) / (max - min) * PLOT_HEIGHT;
  const spacing = PLOT_HEIGHT * step / (max - min);
  const stride = [1, 2, 5, 10, 20].find((each) => each * spacing >= 14) ?? 20;
  const ticks = planned.map((tick) => ({
    value: tick.value, y: y(tick.value),
    ...(tick.label?.kind === "text" && Math.round(tick.value / step) % stride === 0 ? { label: tick.label.text } : {}),
  }));
  const slot = (x1 - x0) / Math.max(1, items.length);
  const barWidth = Math.min(56, slot * 0.64);
  const zone = categoryZone(items, slot);
  const baseline = min > 0 ? min : max < 0 ? max : 0;
  const baselineY = y(baseline);
  // One size for every number above a bar, small enough that the widest one stays over its own bar.
  const widest = Math.max(1, ...items.map((item) => Number.isFinite(item.value) ? dataChartTextWidth(formatDataChartNumber(item.value), 12) : 0));
  const valueFont = Math.max(8, Math.min(12, 12 * (slot - 2) / widest));
  const bars = items.slice(0, shown).map((item, index): PlannedBar => {
    const x = x0 + slot * (index + 0.5);
    const label = categoryLabel(zone.fit, index, x, bottom);
    if (!Number.isFinite(item.value)) return { id: item.id, value: item.value, label };
    const at = y(item.value);
    const side = item.value > max + 1e-9 ? "above" : item.value < min - 1e-9 ? "below" : undefined;
    const up = item.value >= baseline;
    const overflow: PlannedOverflow | undefined = side ? { side, x, y: side === "above" ? top - 10 : bottom - 2 } : undefined;
    const valueText = content.show_values ? {
      text: formatDataChartNumber(item.value), x, fontSize: valueFont,
      // Above the bar's end (below it for a bar that hangs under the baseline), clear of an overflow mark.
      y: up ? (side === "above" ? top - 13 : at - 5) : (side === "below" ? bottom - 13 : at + valueFont + 2),
    } : undefined;
    return {
      id: item.id, value: item.value,
      rect: { x: x - barWidth / 2, y: Math.min(at, baselineY), width: barWidth, height: Math.abs(at - baselineY) },
      ...(overflow ? { overflow } : {}), ...(valueText ? { valueText } : {}), label,
    };
  });
  const computed = dataChartStats(items.slice(0, shown).map((item) => item.value));
  const stat = (kind: "mean" | "median", higher: boolean): PlannedStat => {
    const value = computed![kind];
    const at = y(value);
    // The higher of the two has its words above its line, the other below, so they never share a place.
    const label = { x: x1 + 6, y: higher ? at - 4 : at + 12 };
    const count = options.statisticsOf;
    const of = count !== undefined && count > 0 && count < items.length
      ? { count, x: label.x, y: higher ? label.y - 13 : label.y + 13 } : undefined;
    return { kind, value, text: formatDataChartNumber(value), at, label, ...(of ? { of } : {}) };
  };
  const meanHigher = !computed || computed.mean >= computed.median;
  const height = bottom + zone.height + (content.category_label ? 22 : 0) + 4;
  return {
    chart: "bar", width: DATA_CHART_VIEW_WIDTH, height, shown,
    plot: { x0, x1, top, bottom }, baselineY, ticks, bars,
    ...(title ? { valueTitle: { text: title, x: SIDE, y: 4 + 13 } } : {}),
    ...(content.category_label ? { categoryTitle: { text: content.category_label, x: (x0 + x1) / 2, y: bottom + zone.height + 14 } } : {}),
    ...(computed && content.show_mean ? { mean: stat("mean", meanHigher || !content.show_median) } : {}),
    ...(computed && content.show_median ? { median: stat("median", !meanHigher || !content.show_mean) } : {}),
  };
}

/**
 * How a picture graph's column holds its icon places in a slot `slot` wide: up to 20 places, one column of icons as
 * large as the room allows (at most 30 apart); past 20 (the picture graph component, decision 0034 §1) the icons get
 * smaller, and the column wraps into narrow columns side by side within its slot, filled a row at a time from the
 * bottom, wherever that keeps the icons larger. The key never changes. The one rule for the plan and the tests.
 */
export function pictureColumns(places: number, slot: number): { columns: number; rows: number; pitch: number } {
  const single = Math.min(30, PLOT_HEIGHT / places, slot - 4);
  let best = { columns: 1, rows: places, pitch: single };
  if (places <= DATA_CHART_LIMITS.icons) return best;
  for (let columns = 2; columns <= places; columns += 1) {
    const rows = Math.ceil(places / columns);
    const pitch = Math.min(30, PLOT_HEIGHT / rows, (slot - 4) / columns);
    if (pitch > best.pitch + 1e-9) best = { columns, rows, pitch };
    if ((slot - 4) / columns < best.pitch) break;
  }
  return best;
}

function planPictureGraph(content: DataChartContent): PictureGraphPlan {
  // Never more places than a column can hold: a count past them waits at the top with a mark.
  const max = Math.min(content.axis.max, DATA_CHART_LIMITS.componentIcons * (content.icon_value ?? 1));
  const iconValue = content.icon_value ?? 1;
  const items = chartItems(content);
  const shown = shownCount(content, items.length);
  const title = content.value_label?.trim() ?? "";
  const x0 = SIDE + 4, x1 = DATA_CHART_VIEW_WIDTH - SIDE - 4;
  const places = Math.max(1, Math.ceil(max / iconValue - 1e-9));
  const slot = (x1 - x0) / Math.max(1, items.length);
  const { columns: across, rows, pitch } = pictureColumns(places, slot);
  const top = 4 + (title ? 20 : 0) + 16 + (content.room?.counts ? 18 : 0);
  const bottom = top + Math.max(52, rows * pitch);
  // Small icons keep a little space between them; the 20-or-fewer sizes are as before.
  const r = pitch >= 4 ? Math.max(2, pitch / 2 - (pitch > 12 ? 1.5 : 0.75)) : pitch * 0.38;
  const zone = categoryZone(items, slot);
  const columns = items.slice(0, shown).map((item, index): PlannedColumn => {
    const x = x0 + slot * (index + 0.5);
    const label = categoryLabel(zone.fit, index, x, bottom);
    if (!Number.isFinite(item.value)) return { id: item.id, value: item.value, icons: [], label };
    const side = item.value > max + 1e-9 ? "above" : item.value < -1e-9 ? "below" : undefined;
    const drawn = pictureIcons(Math.min(max, item.value), iconValue);
    const icons: PlannedIcon[] = [];
    for (let place = 0; place < drawn.whole + (drawn.part ? 1 : 0); place += 1) {
      const row = Math.floor(place / across), along = place % across;
      icons.push({ cx: x + (along - (across - 1) / 2) * pitch, cy: bottom - 3 - pitch * (row + 0.5), r, part: place < drawn.whole ? 1 : drawn.part });
    }
    const filled = Math.ceil(icons.length / across);
    const overflow: PlannedOverflow | undefined = side
      ? { side, x, y: side === "above" ? bottom - 3 - pitch * filled - 9 : bottom - 2 } : undefined;
    // The component's column past its icons (修订 1) writes its count over the mark.
    const count = overflow && side === "above" && content.room?.counts ? { text: formatDataChartNumber(item.value), x, y: overflow.y - 4 } : undefined;
    return { id: item.id, value: item.value, icons, ...(overflow ? { overflow } : {}), ...(count ? { count } : {}), label };
  });
  const titleRow = content.category_label ? 22 : 0;
  const keyY = bottom + zone.height + titleRow + 16;
  return {
    chart: "picture", width: DATA_CHART_VIEW_WIDTH, height: keyY + 10, shown,
    plot: { x0, x1, top, bottom }, iconValue, places, columns,
    // The key writes the unit only when one icon stands for more than one ("Each ● stands for 2 books"): for one it
    // reads "Each ● stands for 1", never "1 books" (the lesson's unit is a plural word, never inflected; owner, 2026-12-07).
    key: { x: (x0 + x1) / 2, y: keyY, iconValue, ...(content.unit?.trim() && iconValue !== 1 ? { unit: content.unit.trim() } : {}) },
    ...(title ? { valueTitle: { text: title, x: SIDE, y: 4 + 13 } } : {}),
    ...(content.category_label ? { categoryTitle: { text: content.category_label, x: (x0 + x1) / 2, y: bottom + zone.height + 14 } } : {}),
  };
}

const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));

/**
 * A data value's name is written in lowest terms (2 1/2, not the number line's 2 2/4, which keeps the
 * parts countable): the planner's label, reduced.
 */
function reduced(label: TickLabel): TickLabel {
  if (label.kind !== "fraction") return label;
  const common = gcd(label.numerator, label.denominator);
  return common > 1 ? { ...label, numerator: label.numerator / common, denominator: label.denominator / common } : label;
}

/** The number line under a dot plot: every tick, with the labels the content asks for (the number line's planner). */
export function planDotPlotTicks(axis: DataChartAxis): PlannedTick[] {
  const parts = axis.parts ?? 1;
  const cut = parts > 1 && Number.isInteger(axis.step);
  const style = axis.label_style ?? (cut ? "fraction" : "decimal");
  const format = style === "fraction" && Number.isInteger(axis.step) ? "mixed" : Number.isInteger(axis.step) && !cut ? "integer" : "decimal";
  return planNumberLineTicks({
    range: { min: axis.min, max: axis.max },
    ticks: { step: axis.step, subdivisions: cut ? parts * axis.step : 1, labels: "all", format },
  }).map((tick) => (tick.label ? { ...tick, label: reduced(tick.label) } : tick));
}

const DOT_SIDE = 34;
const DOT_SIZE = 18;
const STACK_ROOM = { min: 54, max: 162 } as const;

function planDotPlot(content: DataChartContent): DotPlotPlan {
  const { min, max, step } = content.axis;
  const parts = content.axis.parts ?? 1;
  const items = chartItems(content);
  const shown = shownCount(content, items.length);
  const x0 = DOT_SIDE, x1 = DATA_CHART_VIEW_WIDTH - DOT_SIDE;
  const x = (value: number) => x0 + (Math.min(max, Math.max(min, value)) - min) / (max - min) * (x1 - x0);
  const planned = planDotPlotTicks(content.axis);
  const smallest = parts > 1 && Number.isInteger(step) ? 1 / parts : step;
  const tickSpacing = (x1 - x0) * smallest / (max - min);
  // A dot is no wider than the smallest tick, so the stacks of neighbouring ticks never touch.
  const natural = Math.max(3, Math.min(DOT_SIZE, tickSpacing));
  // The tallest stack any state can have: the written values' tallest, plus every value a lesson number
  // moves (each can land on it). It depends on no current bound value and not on `shown`, so the dots
  // keep one size while a slider moves and while the chart is built up.
  const still = items.filter((item) => !item.bound && Number.isFinite(item.value));
  const moving = items.filter((item) => item.bound).length;
  // The component's frame says the room (`room`): its lesson's tallest stack and both marks, never the current dots.
  // Its dots are sized by the values' own step, never under the smallest size, and stack by equal value (修订 1).
  const kept = content.room?.stack !== undefined ? { stack: content.room.stack, unit: content.room.unit ?? smallest } : undefined;
  const dotSize = kept ? Math.min(DOT_SIZE, Math.max(DATA_CHART_LIMITS.componentDot, (x1 - x0) * kept.unit / (max - min))) : natural;
  const capacity = kept ? Math.max(1, Math.floor(kept.stack))
    : Math.max(1, Math.max(0, ...stackDots(still.map((item) => x(item.value)), natural).map((level) => level + 1)) + moving);
  const room = Math.min(STACK_ROOM.max, Math.max(STACK_ROOM.min, capacity * dotSize));
  const diameter = kept ? Math.max(DATA_CHART_LIMITS.componentDot, Math.min(dotSize, room / capacity)) : Math.min(natural, room / capacity);
  const medianLane = content.show_median || kept !== undefined, meanRow = content.show_mean || kept !== undefined;
  const top = 8 + (medianLane ? 18 : 0);
  const lineY = top + room + 8;
  const drawn = items.slice(0, shown).filter((item) => Number.isFinite(item.value));
  const xs = drawn.map((item) => x(item.value));
  // The component's dots stack by equal value only: neighbours may overlap a little, never share a column.
  // Equal is equal as written (to 12 digits): values between the ticks (0.3333 and 0.3334) never stack as one.
  const keys = kept ? drawn.map((item) => Number(item.value.toPrecision(12))) : [];
  const levels = kept ? keys.map((key, index) => keys.slice(0, index).filter((other) => other === key).length) : stackDots(xs, diameter);
  const together = (index: number, other: number) => kept ? keys[index] === keys[other] : Math.abs(xs[other]! - xs[index]!) < diameter - 0.5;
  // A stack taller than the room (a learner's, on the component) is pressed together: every dot still shows.
  const pitches = xs.map((_, index) => {
    const height = 1 + Math.max(...xs.map((__, other) => (together(index, other) ? levels[other]! : 0)));
    return height > 1 && (height - 1) * diameter > room + 2 - diameter ? (room + 2 - diameter) / (height - 1) : diameter;
  });
  const dots = drawn.map((item, index): PlannedDot => {
    const cx = xs[index]!;
    // A state the reserve did not foresee still stays inside the card.
    const cy = Math.max(top + diameter / 2, lineY - 6 - diameter / 2 - levels[index]! * pitches[index]!);
    const side = item.value > max + 1e-9 ? "above" : item.value < min - 1e-9 ? "below" : undefined;
    const overflow: PlannedOverflow | undefined = side ? { side, x: side === "above" ? cx + diameter / 2 + 9 : cx - diameter / 2 - 9, y: cy } : undefined;
    return { id: item.id, value: item.value, cx, cy, r: Math.max(1.5, diameter / 2 - (diameter > 8 ? 1 : 0.5)), level: levels[index]!, ...(overflow ? { overflow } : {}) };
  });
  const meanLane = meanRow ? 12 : 0;
  const labelled = planned.filter((tick) => tick.label);
  const labelPlan = planTickLabels(labelled.map((tick) => ({ x: x(tick.value), width: tickLabelWidth(tick.label!), major: tick.major, value: tick.value })), step, []);
  const labelY = lineY + 10 + meanLane;
  const labels = [...labelPlan.shown].sort((a, b) => a - b).map((index) => ({ value: labelled[index]!.value, x: x(labelled[index]!.value), y: labelY, label: labelled[index]!.label! }));
  const rowHeight = labels.some((each) => each.label.kind === "fraction") ? 32 : 18;
  let below = labelY + rowHeight + 2;
  const computed = dataChartStats(drawn.map((item) => item.value));
  const wordsX = (at: number) => Math.min(x1 - 24, Math.max(x0 + 24, at));
  const mean: PlannedStat | undefined = computed && content.show_mean
    ? { kind: "mean", value: computed.mean, text: formatDataChartNumber(computed.mean), at: x(computed.mean), label: { x: wordsX(x(computed.mean)), y: below + 12 } } : undefined;
  if (meanRow) below += 18;
  const median: PlannedStat | undefined = computed && content.show_median
    ? { kind: "median", value: computed.median, text: formatDataChartNumber(computed.median), at: x(computed.median), label: { x: wordsX(x(computed.median)), y: top - 5 } } : undefined;
  const title = valueTitleText(content);
  const valueTitle = title ? { text: title, x: (x0 + x1) / 2, y: below + 14 } : undefined;
  if (title) below += 20;
  return {
    chart: "dot", width: DATA_CHART_VIEW_WIDTH, height: below + 6, shown, top,
    line: { x0, x1, y: lineY },
    ticks: planned.map((tick) => ({ value: tick.value, x: x(tick.value), major: tick.major })),
    labels, diameter, dots,
    ...(mean ? { mean } : {}), ...(median ? { median } : {}), ...(valueTitle ? { valueTitle } : {}),
  };
}

/**
 * Which names along the bottom are written: the first and the last, then each other in order where it meets none
 * written before it (points spaced by their numbers can lie close together). Each name is `widths[i]` wide, its
 * middle at `xs[i]`.
 */
export function thinLineLabels(xs: readonly number[], widths: readonly number[], gap = 4): boolean[] {
  const shown = xs.map(() => false);
  const kept: Array<{ left: number; right: number }> = [];
  const order = xs.length > 1 ? [0, xs.length - 1, ...xs.map((_, index) => index).slice(1, -1)] : xs.map((_, index) => index);
  for (const index of order) {
    const left = xs[index]! - widths[index]! / 2, right = xs[index]! + widths[index]! / 2;
    if (kept.some((other) => left < other.right + gap && right > other.left - gap)) continue;
    kept.push({ left, right });
    shown[index] = true;
  }
  return shown;
}

function planLineGraph(content: DataChartContent): LineGraphPlan {
  const { min, max, step } = content.axis;
  const items = chartItems(content);
  const shown = shownCount(content, items.length);
  const planned = planNumberLineTicks({ range: { min, max }, ticks: { step } });
  const labelWidth = Math.max(8, ...planned.map((tick) => tick.label ? tickLabelWidth(tick.label) : 0));
  const title = valueTitleText(content);
  const x0 = SIDE + labelWidth + 8, x1 = DATA_CHART_VIEW_WIDTH - SIDE;
  const top = 4 + (title ? 20 : 0) + 24;
  const bottom = top + PLOT_HEIGHT;
  const y = (value: number) => bottom - (Math.min(max, Math.max(min, value)) - min) / (max - min) * PLOT_HEIGHT;
  const spacing = PLOT_HEIGHT * step / (max - min);
  const stride = [1, 2, 5, 10, 20].find((each) => each * spacing >= 14) ?? 20;
  const ticks = planned.map((tick) => ({
    value: tick.value, y: y(tick.value),
    ...(tick.label?.kind === "text" && Math.round(tick.value / step) % stride === 0 ? { label: tick.label.text } : {}),
  }));
  // Evenly, a slot per point with the point in its middle, as a bar chart's; by number, the first and the last point
  // where they would be evenly and the others in proportion, so points whose numbers are evenly spaced sit exactly
  // where they would without numbers.
  const slot = (x1 - x0) / Math.max(1, items.length);
  const byX = items.length > 0 && items.every((item) => item.x !== undefined);
  const first = items[0]?.x ?? 0, last = items.at(-1)?.x ?? 0;
  const at = (index: number) => !byX || items.length < 2 || !(last > first)
    ? x0 + slot * (index + 0.5)
    : x0 + slot / 2 + (items[index]!.x! - first) / (last - first) * (x1 - x0 - slot);
  const xs = items.map((_, index) => at(index));
  const zone = categoryZone(items, slot);
  const widths = zone.fit.lines.map((lines) => Math.max(0, ...lines.map((line) => dataChartTextWidth(line, zone.fit.fontSize))));
  const written = byX ? thinLineLabels(xs, widths) : items.map(() => true);
  const widest = Math.max(1, ...items.map((item) => Number.isFinite(item.value) ? dataChartTextWidth(formatDataChartNumber(item.value), 12) : 0));
  const valueFont = Math.max(8, Math.min(12, 12 * (slot - 2) / widest));
  const points = items.slice(0, shown).flatMap((item, index): PlannedLinePoint[] => {
    if (!Number.isFinite(item.value)) return [];
    const cx = xs[index]!, cy = y(item.value);
    const side = item.value > max + 1e-9 ? "above" : item.value < min - 1e-9 ? "below" : undefined;
    const overflow: PlannedOverflow | undefined = side ? { side, x: cx, y: side === "above" ? top - 10 : bottom - 2 } : undefined;
    // The number away from the lines that meet the point: under a point lower than every neighbour (a valley), else
    // above; above too where there is no room under it. Its place depends on the values, never on `shown`.
    const neighbours = [items[index - 1], items[index + 1]].filter((other) => other && Number.isFinite(other.value)) as Item[];
    const valley = neighbours.length > 0 && neighbours.every((other) => other.value > item.value) && cy + 17 <= bottom - 2;
    const valueText = content.show_values ? {
      text: formatDataChartNumber(item.value), x: cx, fontSize: valueFont, y: side === "above" ? top - 13 : valley ? cy + 17 : cy - 8,
    } : undefined;
    return [{ id: item.id, value: item.value, cx, cy, ...(overflow ? { overflow } : {}), ...(valueText ? { valueText } : {}) }];
  });
  // Neighbours are joined; a point with no number (a lesson number left undefined) breaks the line there, never bridged.
  const indexOf = new Map(items.map((item, index) => [item.id, index]));
  const segments = points.slice(1).flatMap((point, index) => indexOf.get(point.id)! - indexOf.get(points[index]!.id)! === 1
    ? [{ x1: points[index]!.cx, y1: points[index]!.cy, x2: point.cx, y2: point.cy }] : []);
  const height = bottom + zone.height + (content.category_label ? 22 : 0) + 4;
  return {
    chart: "line", width: DATA_CHART_VIEW_WIDTH, height, shown,
    plot: { x0, x1, top, bottom }, ticks, spacing: byX ? "by_x" : "even",
    marks: items.map((item, index) => ({ id: item.id, x: xs[index]! })),
    points, segments,
    labels: items.map((item, index) => ({ id: item.id, shown: written[index]!, label: categoryLabel(zone.fit, index, xs[index]!, bottom) })),
    ...(title ? { valueTitle: { text: title, x: SIDE, y: 4 + 13 } } : {}),
    ...(content.category_label ? { categoryTitle: { text: content.category_label, x: (x0 + x1) / 2, y: bottom + zone.height + 14 } } : {}),
  };
}

/**
 * Where a data chart draws everything, from its content as the board holds it (bindings applied). The
 * card's size, its axis, its slots and the dots' size depend only on what is written, never on `shown` or
 * on a bound value, so the chart keeps one geometry while it is built up and while a slider moves.
 */
export function planDataChart(raw: Record<string, unknown>, options: DataChartPlanOptions = {}): DataChartPlan {
  const content = raw as unknown as DataChartContent;
  if (content.chart === "dot") return planDotPlot(content);
  if (content.chart === "picture") return planPictureGraph(content);
  if (content.chart === "line") return planLineGraph(content);
  return planBarChart(content, options);
}
