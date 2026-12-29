/**
 * Component cards in the web runtime (decision 0032): each is drawn as the card kind its picture is (a bar chart
 * as a data chart, a solution set as a number line), so zoom, emphasis, sizing and redrawing are that kind's; and
 * its learner controls are built from the signature's adjustable parameters and their current limits.
 */
import {
  COMPONENT_KIND, adjustableAddresses, componentDefinition, componentParameterValue,
  type ComponentCardState, type ComponentDefinition, type ParameterAddress, type SemanticBoardState,
} from "../../core/src/index.js";
import { lineEquation, lineExpression } from "../../plugin-shared/src/data-chart-plot.js";
import { studentInputMethod, type StudentInputMethod } from "./student-operations.js";
import { uiText } from "./ui-localization.js";
import { MEASURE_UNIT_SOURCES } from "../../plugin-math/src/measure-common.js";
import { SCALE_UNIT_WORDS } from "../../plugin-math/src/scale-view.js";
import type { ScaleUnit } from "../../plugin-math/src/scale-reading-component.js";
import { ALGEBRA_TILES_STEPS } from "../../plugin-math/src/algebra-tiles-component.js";

type BoardNode = SemanticBoardState["nodes"][string];

/** The words a drawing needs that are not the lesson's, in the board's language. */
export interface ComponentCardWords {
  /** An empty solution set. */
  noSolution: string;
  /** A scatter plot's line of best fit, in its legend (default: the source text, 「最佳拟合线」). */
  bestFit?: string;
  /** A scatter plot's line fitted by eye, in its legend (default 「目测拟合线」). */
  ownLine?: string;
  /** Why a scatter plot has no line of best fit: every point has the same x (default 「没有最佳拟合线：所有点的 x 都相同」). */
  noFitSameX?: string;
  /** Why a scatter plot has no line of best fit: fewer than two points (default 「没有最佳拟合线：少于两个点」). */
  noFitFewPoints?: string;
  /** A drawn line's legend row, its name and its equation in the language's own brackets (default 「{name}（{equation}）」). */
  lineLabel?: string;  /** The word before what is left in a number line's division (14 ÷ 3 = 4 余 2; default 「余」). */
  remainder?: string;
  /** A time line's marks for a time on the next day or the day before (decision 0040 §4; default 「（第二天）」「（前一天）」). */
  nextDay?: string;
  dayBefore?: string;
  /** A time line's names for its noon and midnight ticks (default 「中午」「午夜」). */
  noon?: string;
  midnight?: string;
  /** A time written with a.m. or p.m., its {time} the clock time (decision 0040 §12; default 「上午{time}」「下午{time}」). */
  am?: string;
  pm?: string;
  /**
   * 12:00 at noon and at midnight written with a.m. or p.m. (owner, 2026-12-10: never 下午12:00; default 「中午{time}」
   * 「午夜{time}」; English keeps 12:00 pm and 12:00 am).
   */
  noonTime?: string;
  midnightTime?: string;
  /**
   * 12:01 to 12:59 am (owner, 2026-12-11): 凌晨0:30, its {mm} the minutes (English 12:30 am). 12:01 to 12:59 pm is
   * written with `noonTime`: 中午12:30.
   */
  earlyTime?: string;
  /** A time line's time taken, its {h} and {m} the hours and minutes (default 「{h}小时{m}分钟」「{h}小时」「{m}分钟」). */
  hoursMinutes?: string;
  hours?: string;
  minutes?: string;
}

/** The source texts of a component plot's words; the runtime localizes them (`ui`). */
export const COMPONENT_PLOT_WORDS = {
  bestFit: "最佳拟合线",
  ownLine: "目测拟合线",
  noFitSameX: "没有最佳拟合线：所有点的 x 都相同",
  noFitFewPoints: "没有最佳拟合线：少于两个点",
  lineLabel: "{name}（{equation}）",
  remainder: "余",
  nextDay: "（第二天）",
  dayBefore: "（前一天）",
  noon: "中午",
  midnight: "午夜",
  am: "上午{time}",
  pm: "下午{time}",
  noonTime: "中午{time}",
  midnightTime: "午夜{time}",
  earlyTime: "凌晨0:{mm}",
  hoursMinutes: "{h}小时{m}分钟",
  hours: "{h}小时",
  minutes: "{m}分钟",
} as const;

/**
 * A time line's time taken (35 min, 1 h 45 min, 13 h, as the plugin writes it) in the board's words: 35分钟, 1小时45分钟
 * (the browser check, 2026-12-10: a Chinese lesson wrote "+45 min"). Only a time line's texts are passed here.
 */
export function withDurationWords(text: string, words: Pick<ComponentCardWords, "hoursMinutes" | "hours" | "minutes">): string {
  const say = (template: string | undefined, fallback: string, h: string, m: string) => (template ?? fallback).replace("{h}", h).replace("{m}", m);
  return text
    .replace(/(\d+) h (\d+) min\b/gu, (_all, h: string, m: string) => say(words.hoursMinutes, COMPONENT_PLOT_WORDS.hoursMinutes, h, m))
    .replace(/(\d+) h\b/gu, (_all, h: string) => say(words.hours, COMPONENT_PLOT_WORDS.hours, h, ""))
    .replace(/(\d+) min\b/gu, (_all, m: string) => say(words.minutes, COMPONENT_PLOT_WORDS.minutes, "", m));
}

/**
 * A measuring card's unit after a number (decision 0041 §12) in the board's words: a slider's 3 cm is 3厘米 in Chinese
 * (no space, as the scale's 250毫升), 3 cm in English. `word` writes a source text in the board's language.
 */
export function withUnitWords(text: string, word: (source: string) => string): string {
  return text.replace(/(\d) (fl oz|cm|mm|in|ml|L|cup|kg|g|lb|oz|N)$/u, (_all, digit: string, mark: string) => `${digit}${word("{n}{unit}").replace("{n}", "").replace("{unit}", word(MEASURE_UNIT_SOURCES[mark] ?? mark))}`);
}

/**
 * An algebra tiles step's name (decision 0042 §14: the Steps slider writes 散着, 同类放在一起 …) in the board's words; any
 * other value is left as it is. `word` writes a source text in the board's language.
 */
const TILE_STEP_SOURCES: ReadonlySet<string> = new Set(Object.values(ALGEBRA_TILES_STEPS).flat());
export function withTileStepWords(text: string, word: (source: string) => string): string {
  return TILE_STEP_SOURCES.has(text) ? word(text) : text;
}

/**
 * A measuring scale's value with its unit (decision 0041 §12, §13: 250 ml, 2 cups, −5 °C, as the plugin writes it) in the
 * board's words: 250毫升, 2杯, −5°C. `say` writes a source text with its values in the board's language.
 */
const SCALE_UNIT_TEXT = /^([−-]?\d+(?:\.\d+)?) (ml|L|cups?|fl oz|g|kg|lb|oz|°C|°F|N)$/u;
export function withScaleUnitWords(text: string, say: (source: string, values: Record<string, string | number>) => string): string {
  const match = SCALE_UNIT_TEXT.exec(text);
  if (!match) return text;
  const unit = (match[2]!.startsWith("cup") ? "cup" : match[2]) as ScaleUnit;
  return say(SCALE_UNIT_WORDS[unit], { n: match[1]!, cups: match[2]! });
}

/**
 * A clock's and a time line's marks (decision 0040 §4, §12) in the board's words: a time's `{am}` and `{pm}` (3:45 pm,
 * 下午3:45) and a time line's `{next_day}` and `{day_before}`.
 */
export function withTimeWords(text: string, words: Pick<ComponentCardWords, "nextDay" | "dayBefore" | "am" | "pm" | "noonTime" | "midnightTime" | "earlyTime">): string {
  return text
    .replace(/(\d{1,2}:\d{2}) \{(am|pm)\}/gu, (_match, time: string, period: string) => periodTemplate(time, period === "pm", words).replace("{time}", time).replace("{mm}", time.slice(-2)))
    .replace(/ ?\{next_day\}/gu, () => words.nextDay ?? COMPONENT_PLOT_WORDS.nextDay).replace(/ ?\{day_before\}/gu, () => words.dayBefore ?? COMPONENT_PLOT_WORDS.dayBefore);
}

/**
 * The template a 12-hour time with a.m. or p.m. is written in ({time} the clock time, {mm} its minutes): noon and
 * midnight (12:00) have their own; so has the hour after each, 12:01 to 12:59 (中午12:30, 凌晨0:30; owner, 2026-12-11).
 */
export function periodTemplate(time: string, pm: boolean, words: Pick<ComponentCardWords, "am" | "pm" | "noonTime" | "midnightTime" | "earlyTime">): string {
  if (time === "12:00") return pm ? words.noonTime ?? COMPONENT_PLOT_WORDS.noonTime : words.midnightTime ?? COMPONENT_PLOT_WORDS.midnightTime;
  if (time.startsWith("12:")) return pm ? words.noonTime ?? COMPONENT_PLOT_WORDS.noonTime : words.earlyTime ?? COMPONENT_PLOT_WORDS.earlyTime;
  return pm ? words.pm ?? COMPONENT_PLOT_WORDS.pm : words.am ?? COMPONENT_PLOT_WORDS.am;
}

/**
 * One line across a component's plot (Phase 2B-1): a place of its own in the legend and a style of its own, whether
 * or not it is drawn now, so a line that appears, goes or changes never moves the others or resizes the card.
 */
export interface ComponentPlotLine {
  /** The line's place, fixed by the component ("best-fit", "own-line"); also the curve's id while it is drawn. */
  id: string;
  /** Its colour and stroke (`plot-series-N`), fixed by the component, never by which lines are drawn. */
  series: number;
  /** Its name in the legend, in the board's language. */
  name: string;
  /** The line, y = slope * x + height, when it is drawn; `equation`, as the component writes it (else `lineEquation`). */
  line?: { slope: number; height: number; equation?: string };
  /** Why it is not drawn, in the board's language; none: its legend row is kept empty (the line is off). */
  missing?: string;
}

/** What a component plot draws besides its lines: its frame (axes that stay put while values change) and points. */
export interface ComponentPlotPicture {
  title?: string;
  axes: Record<string, unknown>;
  points: ReadonlyArray<Record<string, unknown>>;
}

/**
 * A component's plot as `plot` content: each line drawn as a curve with its own style (`plotSeries`), and one legend
 * row per line (`legend_rows`) whether it is drawn or not. The player reads both only on a component card's plot
 * (`node.component`); a lesson's plot card cannot write them.
 */
export function componentPlotContent(picture: ComponentPlotPicture, lines: readonly ComponentPlotLine[], words: ComponentCardWords = { noSolution: "" }): Record<string, unknown> {
  const drawn = lines.filter((each) => each.line);
  const template = words.lineLabel ?? COMPONENT_PLOT_WORDS.lineLabel;
  const label = (each: ComponentPlotLine) => template.replace("{name}", () => each.name).replace("{equation}", () => each.line!.equation ?? lineEquation(each.line!.slope, each.line!.height));
  return {
    ...(picture.title !== undefined ? { title: picture.title } : {}),
    axes: structuredClone(picture.axes),
    points: structuredClone(picture.points as Array<Record<string, unknown>>),
    curves: drawn.map((each) => ({ id: each.id, expression: lineExpression(each.line!.slope, each.line!.height), label: label(each), plotSeries: each.series })),
    legend_rows: lines.map((each) => ({ id: each.id, series: each.series, drawn: each.line !== undefined, text: each.line ? label(each) : each.missing ?? "" })),
  };
}

/** A scatter plot's line of best fit: the line, why there is none, or off. */
export type ScatterFit = { slope: number; height: number; equation?: string } | "few_points" | "same_x" | "off";

/**
 * A scatter plot's two lines in their fixed places and styles: the line of best fit first (series 0), the line fitted
 * by eye second (series 1), each named with the board's words. Either may be off; its row stays.
 */
export function scatterPlotLines(fit: ScatterFit, own: { slope: number; height: number; equation?: string } | "off", words: ComponentCardWords): ComponentPlotLine[] {
  const bestFit: ComponentPlotLine = { id: "best-fit", series: 0, name: words.bestFit ?? COMPONENT_PLOT_WORDS.bestFit };
  if (typeof fit === "object") bestFit.line = fit;
  else if (fit === "few_points") bestFit.missing = words.noFitFewPoints ?? COMPONENT_PLOT_WORDS.noFitFewPoints;
  else if (fit === "same_x") bestFit.missing = words.noFitSameX ?? COMPONENT_PLOT_WORDS.noFitSameX;
  const ownLine: ComponentPlotLine = { id: "own-line", series: 1, name: words.ownLine ?? COMPONENT_PLOT_WORDS.ownLine };
  if (own !== "off") ownLine.line = own;
  return [bestFit, ownLine];
}

/**
 * How one component's card is drawn: as an existing kind, from the card's derived picture. A presenter returns the
 * kind, its content and any drawing context the kind reads from the node (a bar chart's `statistics_of`).
 */
type ComponentPresenter = (card: ComponentCardState, words: ComponentCardWords) => { kind: string; content: unknown; extra?: Record<string, unknown> };

/** A number line family card: its line, its words row (always there, a no-break space when empty, so the card keeps one height) and its own drawing. */
function numberLineFamily(card: ComponentCardState, words: ComponentCardWords): ReturnType<ComponentPresenter> {
  let row = typeof card.derived.caption === "string" && card.derived.caption.trim() ? withTimeWords(card.derived.caption.replace("{remainder}", () => words.remainder ?? COMPONENT_PLOT_WORDS.remainder), words) : " ";
  const view = card.derived.view ? structuredClone(card.derived.view) as Record<string, unknown> : undefined;
  const line = structuredClone(card.derived.line as Record<string, unknown>);
  // A time line's ticks (decision 0040 §11 (a)): the day marks and the names of noon and midnight, in the board's words.
  if (view?.time && typeof view.time === "object") {
    view.time = { ...view.time as Record<string, unknown>, words: {
      next_day: words.nextDay ?? COMPONENT_PLOT_WORDS.nextDay, day_before: words.dayBefore ?? COMPONENT_PLOT_WORDS.dayBefore,
      noon: words.noon ?? COMPONENT_PLOT_WORDS.noon, midnight: words.midnight ?? COMPONENT_PLOT_WORDS.midnight,
      am: words.am ?? COMPONENT_PLOT_WORDS.am, pm: words.pm ?? COMPONENT_PLOT_WORDS.pm,
      noon_time: words.noonTime ?? COMPONENT_PLOT_WORDS.noonTime, midnight_time: words.midnightTime ?? COMPONENT_PLOT_WORDS.midnightTime,
      early_time: words.earlyTime ?? COMPONENT_PLOT_WORDS.earlyTime,
    } };
    // A time named by its point (between two ticks) in the board's words too.
    if (Array.isArray(line.points)) line.points = (line.points as Array<Record<string, unknown>>).map((point) => (typeof point.label === "string" ? { ...point, label: withTimeWords(point.label, words) } : point));
    // The time taken, on the jumps and in the sentence, in the board's words.
    if (Array.isArray(line.jumps)) line.jumps = (line.jumps as Array<Record<string, unknown>>).map((jump) => (typeof jump.label === "string" ? { ...jump, label: withDurationWords(jump.label, words) } : jump));
    row = withDurationWords(row, words);
  }
  return {
    kind: "number_line", content: { ...line, caption: row },
    extra: view ? { number_line_view: view } : {},
  };
}

/** Each component's presenter, by the call's reference. A component with none is drawn as the call itself. */
const PRESENTERS: Readonly<Record<string, ComponentPresenter>> = {
  "shared/bar_chart@1": (card) => ({
    kind: "data_chart", content: structuredClone(card.derived.chart),
    extra: typeof card.derived.statistics_of === "number" ? { statistics_of: card.derived.statistics_of } : {},
  }),
  // The data-chart family (decision 0034): drawn by the data chart.
  "shared/line_graph@1": (card) => ({ kind: "data_chart", content: structuredClone(card.derived.chart) }),
  "shared/picture_graph@1": (card) => ({ kind: "data_chart", content: structuredClone(card.derived.chart) }),
  "shared/dot_plot@1": (card) => ({ kind: "data_chart", content: structuredClone(card.derived.chart) }),
  // A scatter plot is drawn as a component's plot: its frame's axes, the points drawn, and its two lines in their places.
  "shared/scatter_plot@1": (card, words) => ({
    kind: "plot",
    content: componentPlotContent(card.derived.plot as unknown as ComponentPlotPicture, scatterPlotLines(card.derived.best_fit as unknown as ScatterFit, card.derived.own_line as unknown as { slope: number; height: number } | "off", words), words),
  }),
  // Counters and groups (decision 0035): drawn as `counters`, the picture's own kind, from the derived picture.
  "math/ten_frame@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  "math/part_whole@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  "math/equal_groups@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  "math/share@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  // Tape diagrams, bar models and ratio tables (decision 0036): drawn as `counters` too.
  "math/compare_bars@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  "math/unit_bars@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  "math/ratio_table@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  // Fraction models (decision 0037): drawn as `counters` too.
  "math/fraction_parts@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  "math/fraction_strips@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  "math/hundred_grid@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  // The words row is always there, empty but for a no-break space when the set is not empty, so the card keeps one height.
  "math/number_line_solution@1": (card, words) => ({
    kind: "number_line", content: { ...structuredClone(card.derived.line as Record<string, unknown>), caption: card.derived.empty ? words.noSolution : " " },
  }),  // The number line family (decision 0039 §13): drawn as number lines; what only a component's line draws (room kept,
  // "?" ticks, further lines) goes on the node, never into the content, so a lesson's own number line is unchanged.
  "math/number_line_steps@1": numberLineFamily,
  "math/number_line_skips@1": numberLineFamily,
  "math/number_line_points@1": numberLineFamily,
  "math/number_line_names@1": numberLineFamily,
  // Clocks, time lines and coins (decision 0040 §11): the clock and the coins as `counters` pictures; the time line as a
  // number line, its time labels on the node (a component field), never in the content.
  "math/clock@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  "math/coins@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  "math/time_line@1": numberLineFamily,
  // Measuring tools (decision 0041 §11): `counters` pictures.
  "math/ruler@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  // Measuring tools (decision 0041 §11): the scale as a `counters` picture.
  "math/scale_reading@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  // Measuring tools (decision 0041 §11): the protractor as a `counters` picture.
  "math/protractor@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  // Algebra and area (decision 0042 §12): the area model and algebra tiles as `counters` pictures.
  "math/area_model@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  "math/algebra_tiles@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  // Algebra and area (decision 0042 §12): the fraction product as a `counters` picture.
  "math/fraction_product@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  // Algebra and area (decision 0042 §12): the balance as a `counters` picture.
  "math/balance@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  // Probability and sets (decision 0043 §12): all four as `counters` pictures.
  "math/chance@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  "math/sample_space@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  "math/venn@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
  "math/two_way@1": (card) => ({ kind: "counters", content: structuredClone(card.derived) }),
};

/** A component card as the kind its picture is drawn as, or the node itself. */
export function presentComponentNode(node: BoardNode, words: ComponentCardWords): BoardNode {
  if (node.kind !== COMPONENT_KIND) return node;
  const card = node.content as unknown as ComponentCardState;
  const presenter = PRESENTERS[card.component];
  if (!presenter) return node;
  const derived = card.derived ?? {};
  const drawn = presenter({ ...card, derived }, words);
  return {
    ...node, kind: drawn.kind, content: drawn.content as BoardNode["content"], component: card.component, ...(drawn.extra ?? {}),
    // Every data-chart component's table while it is shown (decision 0034 §2, 修订 2): drawn under the chart.
    ...(derived.table ? { component_table: structuredClone(derived.table) } : {}),
  };
}

/** The board with every component card drawn as its picture's kind. */
export function presentComponentCards(board: SemanticBoardState, words: ComponentCardWords): SemanticBoardState {
  if (!Object.values(board.nodes).some((node) => node.kind === COMPONENT_KIND)) return board;
  return { ...board, nodes: Object.fromEntries(Object.entries(board.nodes).map(([id, node]) => [id, presentComponentNode(node, words)])) };
}

/**
 * A learner's words for a parameter's control: a source text the UI localizes (with values for its `{n}`), or the
 * lesson's own text (a row's label).
 */
export type ComponentControlLabel = { source: string; values?: Readonly<Record<string, string | number>> } | { text: string };

export interface ComponentControlModel {
  /** `<node id>|<path>`: one control per card and parameter, whatever else changes. */
  key: string;
  nodeId: string;
  /** `shown`, `rows.r2.value`. */
  path: string;
  component: string;
  type: "number" | "integer" | "boolean" | "choice";
  label: ComponentControlLabel;
  value: number | boolean | string;
  min?: number;
  max?: number;
  step?: number;
  choices?: readonly string[];
  /** Each option's words, a source text, where the component gives them (`<name>:<choice>` in its labels, decision 0043 §14). */
  choiceLabels?: Readonly<Record<string, string>>;
  /** Each option's words taken from the lesson (a bag colour's label), shown as written, never localized; ahead of `choiceLabels`. */
  choiceTexts?: Readonly<Record<string, string>>;
  /** Under the picture, or in the section the learner opens (a bar chart's row values; a control its component calls `secondary`, decision 0049). */
  section: "main" | "rows";
  /** The rows section's name, from the component's words (a bar chart's "Bar values"); on its row controls. */
  sectionLabel?: ComponentControlLabel;
  /** Locked while the lesson changes this card. */
  /** A held-back answer is open and this control's value would give it away (decision 0044): "?", no thumb. */
  masked?: true;
  disabled: boolean;
  /** No control now (a one-bound form's b): kept, so a host's controls keep their places. */
  hidden: boolean;
  /** The component's own writing of the value beside the slider (decision 0040 §13), a source text; else the number. */
  valueText?: string;
}

/** The bar chart's rows section name; each component names its own (`componentRowsSectionLabel`). */
export const COMPONENT_ROWS_SECTION_LABEL = "每根条的数";
/** A rows section's name when its component gives none. */
const ROWS_SECTION_FALLBACK = "每一行的数";
/** A row with no label of its own, when its component gives no words for it: its place. */
const ROW_FALLBACK = "第 {n} 个数";

/** The name of a component's rows section, as a source text the UI localizes. */
export function componentRowsSectionLabel(definition: ComponentDefinition, rowsParameter: string): ComponentControlLabel {
  return { source: definition.labels?.[rowsParameter] ?? ROWS_SECTION_FALLBACK };
}

/**
 * A parameter's words on this card: `<name>?<choice>=<value>` while the card's choice has that value (as set, else its
 * default), else `<name>` (owner, 2026-12-08: share's `count` reads Groups or Group size as `by` says).
 */
export function componentParameterLabel(definition: ComponentDefinition, args: Readonly<Record<string, unknown>>, name: string): string | undefined {
  const labels = definition.labels ?? {};
  for (const [key, words] of Object.entries(labels)) {
    const match = /^([^?]+)\?([^=]+)=(.+)$/u.exec(key);
    if (!match || match[1] !== name) continue;
    const value = args[match[2]!] ?? definition.signature.find((parameter) => parameter.name === match[2])?.default;
    if (String(value) === match[3]) return words;
  }
  return labels[name];
}

function labelOf(definition: ComponentDefinition, card: ComponentCardState, address: ParameterAddress): ComponentControlLabel {
  if (address.row) {
    const rows = card.args[address.parameter.name] as Array<Record<string, unknown>>;
    const index = rows.findIndex((candidate) => candidate.name === address.row!.name);
    const label = rows[index]?.label;
    // A label the lesson wrote about the row's value names it only while it still holds (decision 0039 §4).
    const holds = definition.labelHolds?.(card.args, card.frame, address.parameter.name, index) ?? true;
    const named = holds && typeof label === "string" && label.trim() ? label : undefined;
    // The component may pick words of its own for a row's control (`rowLabel`: a ratio table's column names its
    // quantity; a fraction strip's two sliders name their field, with the row's label in them, decision 0037 §9).
    const picked = definition.rowLabel?.(card.args, address.parameter.name, index, address.row.field.name);
    const words = picked ? definition.labels?.[picked.key] : undefined;
    if (picked && words) return { source: words, values: { ...(named ? { label: named } : {}), ...picked.values, n: index + 1 } };
    if (named) return { text: named };
    // A row with no label of its own (a dot plot's value) is named by its place, never by its id (r2).
    return { source: definition.labels?.[`${address.parameter.name}.*`] ?? ROW_FALLBACK, values: { n: index + 1 } };
  }
  return { source: componentParameterLabel(definition, card.args, address.parameter.name) ?? address.parameter.name };
}

export interface ComponentControlOptions {
  /** Whether the lesson is changing this card now: its controls are locked until it ends. */
  locked?(nodeId: string): boolean;
  /** The components calls are looked up in (default: the first-party list); tests pass their own. */
  components?: readonly ComponentDefinition[];
}

/** Every visible component card's controls, in board order and signature order. */
export function componentControlModels(board: SemanticBoardState | null, options: ComponentControlOptions = {}): ComponentControlModel[] {
  if (!board) return [];
  return Object.values(board.nodes).flatMap((node): ComponentControlModel[] => {
    if (node.kind !== COMPONENT_KIND || node.hidden) return [];
    const card = node.content as unknown as ComponentCardState;
    const definition = options.components ? componentDefinition(card.component, "component", undefined, options.components) : componentDefinition(card.component);
    const locked = options.locked?.(node.id) ?? false;
    const secondary = (path: string) => definition.secondary?.(card.args, path);
    return adjustableAddresses(definition, card.args).map((address): ComponentControlModel => {
      const limits = definition.limits(card.args, card.frame, address);
      // A number written as text (`exact`, decision 0039 §2) is held as a number: its control is a slider.
      const declared = (address.row?.field ?? address.parameter).type;
      const type = (declared === "exact" ? "number" : declared) as ComponentControlModel["type"];
      // As the card shows it: set, else its default, else the body's rule for an unset one (a chart's `shown`: all).
      const value = componentParameterValue(card, address.path, options.components);
      const fallback = type === "boolean" ? false : type === "choice" ? "" : 0;
      // The component's own writing of the value (decision 0040 §13: a clock's 3:45, ? for a hidden answer); "?" while a
      // held-back answer is open and this readout would give it away (decision 0044).
      // So does a prediction the lesson has not shown the answer to (decision 0049), while the player fixes the card.
      const masked = card.answering?.masks.includes(address.path) === true || card.answering?.masks.includes(address.parameter.name) === true
        || (locked && definition.withholds?.(card.lesson_args)?.includes(address.path) === true);
      const valueText = masked ? "?" : definition.valueText?.(card.args, card.frame, address, value ?? fallback);
      return {
        key: `${node.id}|${address.path}`, nodeId: node.id, path: address.path, component: card.component, type,
        label: labelOf(definition, card, address),
        value: (value ?? fallback) as number | boolean | string,
        ...(limits?.type === "number" ? { min: limits.min, max: limits.max, step: limits.step } : {}),
        ...(limits?.type === "integer" ? { min: limits.min, max: limits.max, step: 1 } : {}),
        ...(limits?.type === "choice" ? { choices: limits.choices, ...choiceLabelsOf(definition, address.parameter.name, limits.choices), ...(limits.texts ? { choiceTexts: { ...limits.texts } } : {}) } : {}),
        section: secondary(address.path) ?? (address.row !== undefined) ? "rows" : "main",
        ...(secondary(address.path) ? { sectionLabel: { source: definition.labels?.more ?? ROWS_SECTION_FALLBACK } }
          : address.row ? { sectionLabel: componentRowsSectionLabel(definition, address.parameter.name) } : {}),
        // A held-back answer is open (decision 0044): the card is fixed, every control greyed, never hidden.
        // A switch a later answer on the card holds off (待定 5) is greyed too, while the target before it is open.
        disabled: locked || limits?.disabled === true || card.answering !== undefined || card.holding?.includes(address.path) === true,
        // A masked slider shows no position either: its thumb would place the value (decision 0044).
        ...(masked ? { masked: true as const } : {}),
        hidden: limits === undefined,
        ...(valueText !== undefined ? { valueText } : {}),
      };
    });
  });
}

/** The words of a choice control's options the component gives (`<name>:<choice>`), if any. */
function choiceLabelsOf(definition: ComponentDefinition, name: string, choices: readonly string[]): { choiceLabels?: Readonly<Record<string, string>> } {
  const found = Object.fromEntries(choices.flatMap((choice) => {
    const words = definition.labels?.[`${name}:${choice}`];
    return words ? [[choice, words]] : [];
  }));
  return Object.keys(found).length ? { choiceLabels: found } : {};
}

/**
 * A component control's words in the host's language: every label, row name, switch, section title and the solution
 * forms' "or" that `ComponentControlsView` asks its `words` for, as OLL writes them (a component's controls are its
 * own fixed text, supplied by the component; owner, 2026-12-07). `{name}` and `{name|ordinal}` are filled from
 * `values` ("第 3 个数", "3rd value"). `locale` is the host's: `zh*` is Chinese, the source text; any other is
 * English. A host passes it as the view's `words`, reading its language at each call:
 * `new ComponentControlsView(element, onChange, (source, values) => componentControlWords(source, values, locale()))`.
 */
export function componentControlWords(source: string, values: Readonly<Record<string, string | number>> | undefined, locale: string): string {
  return uiText(locale, source, values);
}

/** What a screen reader hears about the open card task's target control (decision 0032 amendment 5). */
export const COMPONENT_TARGET_WORDS = "练习要改的这一项";
let markIds = 0;

export type ComponentParameterInputPhase = "start" | "update" | "commit";
export type ComponentParameterInputHandler = (
  nodeId: string, path: string, value: number | boolean | string,
  event: { phase: ComponentParameterInputPhase; input: StudentInputMethod },
) => void;

/** A solution form as the learner reads it: `a ≤ x < b`, `x < a or x > b`. */
export function formatSolutionForm(form: string, or: string): string {
  return form.split("|").map((part) => part.replace(/<=/g, "≤").replace(/>=/g, "≥").replace(/([<>≤≥])/g, " $1 ").replace(/\s+/g, " ").trim()).join(` ${or} `);
}

/**
 * The learner's controls of component cards, as DOM: one element per card and parameter, made once and changed in
 * place, so focus, a drag in progress and an open row section survive every change of the board.
 */
export class ComponentControlsView {
  private readonly cards = new Map<string, { group: HTMLElement; main: HTMLElement; rows: HTMLDetailsElement; rowList: HTMLElement }>();
  private readonly controls = new Map<string, { element: HTMLElement; input: HTMLInputElement | HTMLSelectElement; output?: HTMLOutputElement; model: ComponentControlModel }>();
  /** The open card task's target (`mark`), kept across renders. */
  private target: { nodeId: string; path: string } | undefined;
  /** The words a screen reader hears for the marked control: one hidden element, made when first needed. */
  private description: HTMLElement | undefined;

  constructor(
    private readonly container: HTMLElement,
    private readonly onChange: ComponentParameterInputHandler,
    /**
     * The learner's words in the board's language (`componentControlWords` at the host's locale); a row's label is
     * the lesson's and is shown as written. Default: the source text (Chinese), its `{n}` filled.
     */
    private readonly words: (source: string, values?: Record<string, string | number>) => string = (source, values) => componentControlWords(source, values, "zh-CN"),
  ) {}

  render(models: readonly ComponentControlModel[]): void {
    const keys = new Set(models.map((model) => model.key));
    for (const [key, control] of this.controls) if (!keys.has(key)) { control.element.remove(); this.controls.delete(key); }
    const nodes = new Set(models.map((model) => model.nodeId));
    for (const [nodeId, card] of this.cards) if (!nodes.has(nodeId)) { card.group.remove(); this.cards.delete(nodeId); }
    for (const model of models) {
      const card = this.card(model.nodeId);
      let control = this.controls.get(model.key);
      if (!control) {
        control = this.create(model);
        this.controls.set(model.key, control);
      }
      const parent = model.section === "rows" ? card.rowList : card.main;
      if (control.element.parentElement !== parent) parent.append(control.element);
      this.update(control, model);
    }
    for (const [nodeId, card] of this.cards) {
      const ofCard = models.filter((model) => model.nodeId === nodeId);
      // The words follow the board's language, which can change between renders; each component names its section.
      const summary = card.rows.firstElementChild as HTMLElement;
      const named = ofCard.find((model) => model.sectionLabel)?.sectionLabel;
      const sectionLabel = named ? this.labelWords(named) : "";
      if (summary.textContent !== sectionLabel) summary.textContent = sectionLabel;
      card.rows.hidden = !ofCard.some((model) => model.section === "rows");
      card.group.hidden = ofCard.every((model) => model.hidden);
    }
    this.container.hidden = models.every((model) => model.hidden);
    this.applyMark();
  }

  /**
   * Marks the control of the open card task's target (decision 0032 amendment 5; owner, 2026-12-08: a card task
   * carries no hints; the program shows which control the task changes): `{ nodeId, path }` while the task is open,
   * `undefined` when it closes. The view keeps it and applies it at every `render`, so a host may call it on every
   * render or once per opening. The mark is a ring just outside the row (an outline, no border, padding or margin), so
   * no control moves and it touches no word; the row list keeps 4px of room for it (a host that restyles the list keeps
   * that room); a closed section holding it is marked too. Screen readers hear
   * `COMPONENT_TARGET_WORDS` in the view's words. Returns the marked control's element, undefined when there is none.
   */
  mark(target: { nodeId: string; path: string } | undefined): HTMLElement | undefined {
    this.target = target ? { nodeId: target.nodeId, path: target.path } : undefined;
    return this.applyMark();
  }

  private applyMark(): HTMLElement | undefined {
    const key = this.target ? `${this.target.nodeId}|${this.target.path}` : undefined;
    let marked: HTMLElement | undefined;
    for (const [controlKey, control] of this.controls) {
      const on = controlKey === key;
      if (on) {
        marked = control.element;
        if (control.element.dataset.target !== "true") control.element.dataset.target = "true";
        const description = this.describe();
        if (control.input.getAttribute("aria-describedby") !== description.id) control.input.setAttribute("aria-describedby", description.id);
        if (description.parentElement !== control.element) control.element.append(description);
      } else if (control.element.dataset.target !== undefined) {
        delete control.element.dataset.target;
        control.input.removeAttribute("aria-describedby");
      }
    }
    if (!marked && this.description?.parentElement) this.description.remove();
    const section = key ? this.controls.get(key)?.model.section : undefined;
    for (const [nodeId, card] of this.cards) {
      // A target in the rows section marks the section too, so it is in sight while the learner has it closed.
      const on = section === "rows" && nodeId === this.target?.nodeId;
      if (on && card.rows.dataset.target !== "true") card.rows.dataset.target = "true";
      else if (!on && card.rows.dataset.target !== undefined) delete card.rows.dataset.target;
    }
    return marked;
  }

  private describe(): HTMLElement {
    if (!this.description) {
      this.description = document.createElement("span");
      this.description.id = `oll-component-target-${++markIds}`;
      // Hidden, so it takes no place in the row; aria-describedby still reads a hidden element's text.
      this.description.hidden = true;
    }
    const words = this.words(COMPONENT_TARGET_WORDS);
    if (this.description.textContent !== words) this.description.textContent = words;
    return this.description;
  }

  /**
   * Brings one parameter's control into sight (decision 0032 amendment 3: a practice target names a parameter, never
   * a control): opens the card's collapsible section when the control is in it, and returns the control's element so
   * the host can scroll to it. Undefined when the card has no such control now.
   */
  reveal(nodeId: string, path: string): HTMLElement | undefined {
    const control = this.controls.get(`${nodeId}|${path}`);
    if (!control) return undefined;
    const card = this.cards.get(nodeId);
    if (card && control.model.section === "rows" && !card.rows.open) card.rows.open = true;
    return control.element;
  }

  private card(nodeId: string) {
    let card = this.cards.get(nodeId);
    if (card) return card;
    const group = document.createElement("div");
    group.className = "oll-component-controls";
    group.dataset.node = nodeId;
    const main = document.createElement("div");
    main.className = "oll-component-controls-main";
    const rows = document.createElement("details");
    rows.className = "oll-component-controls-rows";
    const summary = document.createElement("summary");
    const rowList = document.createElement("div");
    rowList.className = "oll-component-controls-row-list";
    rows.append(summary, rowList);
    group.append(main, rows);
    this.container.append(group);
    card = { group, main, rows, rowList };
    this.cards.set(nodeId, card);
    return card;
  }

  private labelWords(label: ComponentControlLabel): string {
    return "text" in label ? label.text : this.words(label.source, label.values as Record<string, string | number> | undefined);
  }

  private labelText(model: ComponentControlModel): string {
    return this.labelWords(model.label);
  }

  private create(model: ComponentControlModel) {
    const element = document.createElement("label");
    element.className = "oll-component-control";
    element.dataset.key = model.key;
    element.dataset.type = model.type;
    const title = document.createElement("span");
    title.className = "oll-component-control-label";
    let input: HTMLInputElement | HTMLSelectElement;
    let output: HTMLOutputElement | undefined;
    let method: StudentInputMethod = "unknown";
    let active = false;
    const read = (): number | boolean | string => model.type === "boolean" ? (input as HTMLInputElement).checked
      : model.type === "choice" ? input.value : Number(input.value);
    const send = (phase: ComponentParameterInputPhase) => this.onChange(model.nodeId, model.path, read(), { phase, input: method });
    const start = (next: StudentInputMethod) => { if (active) return; active = true; method = next; send("start"); };
    const commit = () => { if (!active) return; send("commit"); active = false; method = "unknown"; };
    if (model.type === "choice") {
      input = document.createElement("select");
      input.addEventListener("change", () => { start("unknown"); commit(); });
    } else if (model.type === "boolean") {
      input = document.createElement("input");
      input.type = "checkbox";
      input.addEventListener("change", () => { start("unknown"); commit(); });
    } else {
      input = document.createElement("input");
      input.type = "range";
      output = document.createElement("output");
      input.addEventListener("pointerdown", (event) => start(studentInputMethod(event.pointerType)));
      input.addEventListener("keydown", (event) => { if (event.key.startsWith("Arrow") || ["Home", "End", "PageUp", "PageDown"].includes(event.key)) start("keyboard"); });
      input.addEventListener("input", () => { if (!active) start(method === "unknown" ? "keyboard" : method); send("update"); });
      for (const name of ["change", "pointerup", "pointercancel", "keyup", "blur"]) input.addEventListener(name, commit);
    }
    element.append(title, input, ...(output ? [output] : []));
    const control = { element, input, ...(output ? { output } : {}), model };
    return control;
  }

  private update(control: { element: HTMLElement; input: HTMLInputElement | HTMLSelectElement; output?: HTMLOutputElement; model: ComponentControlModel }, model: ComponentControlModel): void {
    control.model = model;
    const { element, input, output } = control;
    const label = this.labelText(model);
    (element.firstElementChild as HTMLElement).textContent = label;
    input.setAttribute("aria-label", label);
    element.hidden = model.hidden;
    input.disabled = model.disabled;
    element.classList.toggle("locked", model.disabled);
    if (input instanceof HTMLSelectElement) {
      const choices = model.choices ?? [];
      if ([...input.options].map((option) => option.value).join("|") !== choices.join("|")) {
        input.replaceChildren(...choices.map((choice) => {
          const option = document.createElement("option");
          option.value = choice;
          return option;
        }));
      }
      const or = this.words("或");
      for (const option of input.options) {
        // The lesson's own words for the option as written; else the component's, localized; else the value.
        const own = model.choiceTexts?.[option.value];
        const words = model.choiceLabels?.[option.value];
        const text = own !== undefined ? own : words ? this.words(words) : formatSolutionForm(option.value, or);
        if (option.textContent !== text) option.textContent = text;
      }
      input.value = String(model.value);
    } else if (input.type === "checkbox") {
      input.checked = model.value === true;
    } else {
      input.min = String(model.min ?? 0);
      input.max = String(model.max ?? 0);
      input.step = String(model.step ?? 1);
      // A masked slider (decision 0044) sits at its start with no thumb and reads "?": no position gives the value away.
      element.classList.toggle("masked", model.masked === true);
      if (model.masked) {
        input.value = input.min;
        input.setAttribute("aria-valuetext", "?");
      } else {
        if (input.getAttribute?.("aria-valuetext") != null) input.removeAttribute("aria-valuetext");
        // A value the learner is dragging is the input's own; set it only when it differs.
        if (Number(input.value) !== model.value) input.value = String(model.value);
      }
      // A component that writes its own value (decision 0040 §13) is shown so, its day marks in the host's words.
      const text = model.valueText !== undefined
        ? withTileStepWords(withUnitWords(withScaleUnitWords(withDurationWords(withTimeWords(model.valueText, { nextDay: this.words(COMPONENT_PLOT_WORDS.nextDay), dayBefore: this.words(COMPONENT_PLOT_WORDS.dayBefore), am: this.words(COMPONENT_PLOT_WORDS.am), pm: this.words(COMPONENT_PLOT_WORDS.pm), noonTime: this.words(COMPONENT_PLOT_WORDS.noonTime), midnightTime: this.words(COMPONENT_PLOT_WORDS.midnightTime), earlyTime: this.words(COMPONENT_PLOT_WORDS.earlyTime) }),
          { hoursMinutes: this.words(COMPONENT_PLOT_WORDS.hoursMinutes), hours: this.words(COMPONENT_PLOT_WORDS.hours), minutes: this.words(COMPONENT_PLOT_WORDS.minutes) }), (source, values) => this.words(source, values)), (source) => this.words(source)), (source) => this.words(source))
        : String(Number(Number(model.value).toPrecision(10)));
      if (output && output.textContent !== text) output.textContent = text;
    }
  }
}
