/**
 * Draws a `data_chart` card (decision 0031; a line graph, Phase 2B-1) as SVG from its plan (data-chart.ts). Values come from the
 * content as the board state holds it, with bindings already applied; a changed value redraws the card,
 * and the plan keeps its geometry, so only the bar, icon or dot that changed moves.
 *
 * Every category and every value is a group marked with its `data-id`, so the board marks it like any
 * other card's part. The mean, the median and a picture graph's key are the card's own words, written in
 * the board's language.
 */
import {
  DATA_CHART_STATISTICS_OF_WORDS, planDataChart, type BarChartPlan, type DotPlotPlan, type LineGraphPlan, type PictureGraphPlan, type PlannedCategoryLabel, type PlannedOverflow, type PlannedStat,
  type PlannedText,
} from "./data-chart.js";
import { tickLabel } from "../../plugin-math/src/number-line-view.js";

const SVG_NS = "http://www.w3.org/2000/svg";

export interface DataChartViewContext {
  /** Applies the latest emphasis of a part (`data-id`) to its element. */
  applyEmphasis(element: Element, id: string): void;
  /**
   * Sets the card's own words in the board's language: `apply` is called with a function from the Chinese
   * source text to the text to show, now and again when the language changes.
   */
  localize?(element: Element, apply: (text: (source: string) => string) => void): void;
  /** A bar chart component's statistics are of this many bars, fewer than it has (decision 0032). */
  statisticsOf?: number;
}

type Localize = NonNullable<DataChartViewContext["localize"]>;

function element<K extends keyof SVGElementTagNameMap>(name: K, attributes: Record<string, string | number>, ...classes: string[]): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(typeof value === "number" ? round(value) : value));
  const names = classes.flatMap((each) => each.split(/\s+/u)).filter(Boolean);
  if (names.length) node.classList.add(...names);
  return node;
}

const round = (value: number) => Math.round(value * 100) / 100;

function words(parent: Element, value: string, x: number, y: number, className: string, anchor = "middle"): SVGTextElement {
  const node = element("text", { x, y, "text-anchor": anchor }, className);
  node.textContent = value;
  parent.append(node);
  return node;
}

function title(svg: Element, planned: PlannedText | undefined, anchor: string): void {
  if (planned) words(svg, planned.text, planned.x, planned.y, "data-chart-axis-title", anchor);
}

/** A category's name: one `tspan` per line, each centred under its bar or column. */
function categoryLabel(group: Element, label: PlannedCategoryLabel): void {
  const node = element("text", { x: label.x, y: label.y, "text-anchor": "middle", "font-size": label.fontSize }, "data-chart-category-label");
  label.lines.forEach((line, index) => {
    const span = element("tspan", { x: label.x, y: label.y + index * label.lineHeight });
    span.textContent = line;
    node.append(span);
  });
  group.append(node);
}

/** The small arrow that says a value goes on past the end of the axis. */
function overflowMark(group: Element, overflow: PlannedOverflow | undefined, along: "vertical" | "horizontal"): void {
  if (!overflow) return;
  const { x, y, side } = overflow;
  const d = along === "vertical"
    ? (side === "above" ? `M${round(x)},${round(y)} l5,7 h-10 Z` : `M${round(x)},${round(y)} l5,-7 h-10 Z`)
    : (side === "above" ? `M${round(x)},${round(y)} l-7,-5 v10 Z` : `M${round(x)},${round(y)} l7,-5 v10 Z`);
  const mark = element("path", { d }, "data-chart-overflow");
  mark.dataset.side = side;
  group.append(mark);
}

const STAT_WORDS = { mean: "平均数 {value}", median: "中位数 {value}" } as const;

/** The mean's or the median's group, with its words in the board's language. */
function statGroup(stat: PlannedStat, anchor: string, localize: Localize): SVGGElement {
  const group = element("g", {}, `data-chart-${stat.kind}`, "data-chart-stat");
  group.dataset.value = String(Number(stat.value.toFixed(6)));
  const label = element("text", { x: stat.label.x, y: stat.label.y, "text-anchor": anchor }, "data-chart-stat-label");
  localize(label, (text) => { label.textContent = text(STAT_WORDS[stat.kind]).replace("{value}", stat.text); });
  group.append(label);
  if (stat.of) {
    const of = stat.of;
    const note = element("text", { x: of.x, y: of.y, "text-anchor": anchor }, "data-chart-stat-of");
    localize(note, (text) => { note.textContent = text(DATA_CHART_STATISTICS_OF_WORDS.source).replace("{count}", String(of.count)); });
    group.append(note);
  }
  return group;
}

function drawBarChart(svg: SVGSVGElement, plan: BarChartPlan, context: DataChartViewContext, localize: Localize): void {
  const { x0, x1, top, bottom } = plan.plot;
  for (const tick of plan.ticks) {
    svg.append(element("line", { x1: x0, x2: x1, y1: tick.y, y2: tick.y }, "data-chart-grid"));
    if (tick.label !== undefined) words(svg, tick.label, x0 - 6, tick.y + 4, "data-chart-tick-label", "end");
  }
  svg.append(element("line", { x1: x0, x2: x0, y1: top, y2: bottom }, "data-chart-axis"));
  for (const bar of plan.bars) {
    const group = element("g", {}, "data-chart-bar");
    group.dataset.id = bar.id;
    if (Number.isFinite(bar.value)) group.dataset.value = String(bar.value);
    if (bar.rect) group.append(element("rect", bar.rect, "data-chart-bar-rect"));
    overflowMark(group, bar.overflow, "vertical");
    if (bar.valueText) {
      const value = words(group, bar.valueText.text, bar.valueText.x, bar.valueText.y, "data-chart-value");
      value.setAttribute("font-size", String(round(bar.valueText.fontSize)));
    }
    categoryLabel(group, bar.label);
    context.applyEmphasis(group, bar.id);
    svg.append(group);
  }
  // The baseline over the bars' feet, so every bar stands on one line.
  svg.append(element("line", { x1: x0, x2: x1, y1: plan.baselineY, y2: plan.baselineY }, "data-chart-axis"));
  for (const stat of [plan.median, plan.mean]) {
    if (!stat) continue;
    const group = statGroup(stat, "start", localize);
    group.prepend(element("line", { x1: x0, x2: x1 + 2, y1: stat.at, y2: stat.at }, "data-chart-stat-line"));
    svg.append(group);
  }
  title(svg, plan.valueTitle, "start");
  title(svg, plan.categoryTitle, "middle");
}

function drawPictureGraph(svg: SVGSVGElement, plan: PictureGraphPlan, context: DataChartViewContext, localize: Localize): void {
  const { x0, x1, bottom } = plan.plot;
  const defs = element("defs", {});
  const unique = Math.random().toString(36).slice(2, 9);
  let parts = 0;
  for (const column of plan.columns) {
    const group = element("g", {}, "data-chart-column");
    group.dataset.id = column.id;
    if (Number.isFinite(column.value)) group.dataset.value = String(column.value);
    for (const icon of column.icons) {
      const circle = element("circle", { cx: icon.cx, cy: icon.cy, r: icon.r }, "data-chart-icon");
      if (icon.part < 1) {
        // Part of an icon: the same circle, cut off after that share of its width (half a circle for a half).
        const clip = element("clipPath", { id: `data-chart-part-${unique}-${parts += 1}` });
        clip.append(element("rect", { x: icon.cx - icon.r - 1, y: icon.cy - icon.r - 1, width: 1 + 2 * icon.r * icon.part, height: 2 * icon.r + 2 }));
        defs.append(clip);
        circle.setAttribute("clip-path", `url(#${clip.id})`);
        circle.classList.add("data-chart-icon-part");
        circle.dataset.part = String(icon.part);
      }
      group.append(circle);
    }
    overflowMark(group, column.overflow, "vertical");
    if (column.count) words(group, column.count.text, column.count.x, column.count.y, "data-chart-value", "middle");
    categoryLabel(group, column.label);
    context.applyEmphasis(group, column.id);
    svg.append(group);
  }
  if (parts) svg.prepend(defs);
  svg.append(element("line", { x1: x0, x2: x1, y1: bottom, y2: bottom }, "data-chart-axis"));
  title(svg, plan.valueTitle, "start");
  title(svg, plan.categoryTitle, "middle");
  // The key: what one icon stands for, with the icon itself in the sentence.
  const key = element("text", { x: plan.key.x, y: plan.key.y, "text-anchor": "middle" }, "data-chart-key");
  const amount = `${plan.key.iconValue}${plan.key.unit ? ` ${plan.key.unit}` : ""}`;
  localize(key, (text) => {
    const [before = "", after = ""] = text("每个 {icon} 代表 {count}").replace("{count}", amount).split("{icon}");
    const icon = element("tspan", {}, "data-chart-key-icon");
    icon.textContent = "●";
    key.replaceChildren(before, icon, after);
  });
  svg.append(key);
}

function drawDotPlot(svg: SVGSVGElement, plan: DotPlotPlan, context: DataChartViewContext, localize: Localize): void {
  const { x0, x1, y } = plan.line;
  svg.append(element("line", { x1: x0 - 14, x2: x1 + 14, y1: y, y2: y }, "data-chart-axis"));
  for (const tick of plan.ticks) {
    const reach = tick.major ? 7 : 4;
    svg.append(element("line", { x1: tick.x, x2: tick.x, y1: y - reach, y2: y + reach }, tick.major ? "data-chart-tick" : "data-chart-tick data-chart-tick-minor"));
  }
  // The number line's own labels, stacked fractions included.
  const labels = element("g", {}, "data-chart-tick-labels");
  for (const label of plan.labels) tickLabel(labels, label.label, label.x, label.y);
  svg.append(labels);
  if (plan.median) {
    const group = statGroup(plan.median, "middle", localize);
    group.prepend(element("line", { x1: plan.median.at, x2: plan.median.at, y1: y, y2: plan.top - 1 }, "data-chart-stat-line"));
    svg.append(group);
  }
  for (const dot of plan.dots) {
    const group = element("g", {}, "data-chart-dot");
    group.dataset.id = dot.id;
    group.dataset.value = String(dot.value);
    group.dataset.level = String(dot.level);
    group.append(element("circle", { cx: dot.cx, cy: dot.cy, r: dot.r }, "data-chart-dot-mark"));
    overflowMark(group, dot.overflow, "horizontal");
    context.applyEmphasis(group, dot.id);
    svg.append(group);
  }
  if (plan.mean) {
    // The mean is where the line would balance: a triangle under it.
    const group = statGroup(plan.mean, "middle", localize);
    const at = round(plan.mean.at);
    group.prepend(element("path", { d: `M${at},${round(y + 2)} l6,10 h-12 Z` }, "data-chart-stat-mark"));
    svg.append(group);
  }
  title(svg, plan.valueTitle, "middle");
}

/**
 * A line graph (Phase 2B-1): the value axis and its grid as a bar chart's, every point's name and a small mark along
 * the bottom, and the points drawn joined by straight pieces. Each point is a group marked with its `data-id`.
 */
function drawLineGraph(svg: SVGSVGElement, plan: LineGraphPlan, context: DataChartViewContext): void {
  const { x0, x1, top, bottom } = plan.plot;
  for (const tick of plan.ticks) {
    svg.append(element("line", { x1: x0, x2: x1, y1: tick.y, y2: tick.y }, "data-chart-grid"));
    if (tick.label !== undefined) words(svg, tick.label, x0 - 6, tick.y + 4, "data-chart-tick-label", "end");
  }
  svg.append(element("line", { x1: x0, x2: x0, y1: top, y2: bottom }, "data-chart-axis"));
  svg.append(element("line", { x1: x0, x2: x1, y1: bottom, y2: bottom }, "data-chart-axis"));
  for (const mark of plan.marks) svg.append(element("line", { x1: mark.x, x2: mark.x, y1: bottom, y2: bottom + 5 }, "data-chart-tick"));
  const names = element("g", {}, "data-chart-line-labels");
  for (const name of plan.labels) {
    if (!name.shown) continue;
    const group = element("g", {}, "data-chart-line-label");
    group.dataset.id = name.id;
    categoryLabel(group, name.label);
    names.append(group);
  }
  svg.append(names);
  if (plan.segments.length) {
    // A new piece starts where the line is broken (a point with no number).
    const d = plan.segments.map((segment, index) => {
      const before = plan.segments[index - 1];
      const joined = before !== undefined && before.x2 === segment.x1 && before.y2 === segment.y1;
      return `${joined ? "" : `M${round(segment.x1)},${round(segment.y1)} `}L${round(segment.x2)},${round(segment.y2)}`;
    }).join(" ");
    svg.append(element("path", { d }, "data-chart-line-path"));
  }
  for (const point of plan.points) {
    const group = element("g", {}, "data-chart-point");
    group.dataset.id = point.id;
    group.dataset.value = String(point.value);
    group.append(element("circle", { cx: point.cx, cy: point.cy, r: 5 }, "data-chart-point-mark"));
    overflowMark(group, point.overflow, "vertical");
    if (point.valueText) {
      const value = words(group, point.valueText.text, point.valueText.x, point.valueText.y, "data-chart-value");
      value.setAttribute("font-size", String(round(point.valueText.fontSize)));
    }
    context.applyEmphasis(group, point.id);
    svg.append(group);
  }
  title(svg, plan.valueTitle, "start");
  title(svg, plan.categoryTitle, "middle");
}

/** The SVG for a data chart, with its categories and values marked for emphasis. */
export function renderDataChart(parent: HTMLElement, raw: Record<string, unknown>, context: DataChartViewContext): void {
  const plan = planDataChart(raw, context.statisticsOf === undefined ? {} : { statisticsOf: context.statisticsOf });
  const localize: Localize = context.localize ?? ((_element, apply) => apply((source) => source));
  const svg = element("svg", { viewBox: `0 0 ${plan.width} ${round(plan.height)}`, role: "img" }, "data-chart-preview", `data-chart-${plan.chart}`);
  if (plan.chart === "bar") drawBarChart(svg, plan, context, localize);
  else if (plan.chart === "picture") drawPictureGraph(svg, plan, context, localize);
  else if (plan.chart === "line") drawLineGraph(svg, plan, context);
  else drawDotPlot(svg, plan, context, localize);
  parent.append(svg);
}
