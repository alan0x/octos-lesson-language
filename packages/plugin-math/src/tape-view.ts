/**
 * The tape pictures (decision 0036) as SVG: comparison bars, bars of equal units, and the ratio table (a table or a
 * double number line), from a component card's derived picture and its plan. Numbers are written as the facts write
 * them (`amountText`); a worked-out number is "?" until revealed. The component's own words come from `localize`,
 * so they follow the board's language; equations are numbers and signs only.
 */
import type { CompareBarsPicture } from "./compare-bars-component.js";
import { element, textAt, words, type CountersViewContext } from "./counters-svg.js";
import type { RatioTablePicture } from "./ratio-table-component.js";
import { amountText, withUnit, type TapeNumber, type TapeTerm } from "./tape-common.js";
import { ARC_RISE, ARC_TEXT, fitText, tapeTextWidth, type TapeLabels, type CompareBarsPlan, type RatioFactorArc, type RatioLinePlan, type RatioTablePlan, type UnitBarsPlan } from "./tape-plan.js";
import type { UnitBarsPicture } from "./unit-bars-component.js";

/** The tape components' own words, as source texts the runtime localizes. */
export const TAPE_WORDS = {
  total: "总数 {n}",
  oneUnit: "一份 {n}",
  compareBars: "比较线段图",
  unitBars: "等份线段图",
  ratioTable: "比例表",
  doubleNumberLine: "双数轴",
} as const;

/** A number as the card shows it now: "?" while it is worked out and not revealed; nothing when there is none. */
export function tapeShown(number: TapeNumber, reveal: boolean, unit?: string): string {
  if (number.value === null) return "";
  if (number.unknown && !reveal) return "?";
  return withUnit(amountText(number.value), unit);
}

const termsShown = (terms: readonly TapeTerm[], reveal: boolean, unit?: string) => terms.map((term) => (typeof term === "string" ? term : tapeShown(term, reveal, unit))).join(" ");

function rect(parent: Element, box: { x: number; y: number; width: number; height: number }, className: string, rx = 3): SVGRectElement {
  const node = element("rect", { x: box.x, y: box.y, width: Math.max(0, box.width), height: box.height, rx }, className);
  parent.append(node);
  return node;
}

/** A text fitted to its room (`fitText`): one line, or two around `y`. */
function written(svg: SVGSVGElement, x: number, y: number, fit: { size: number; lines: string[] }, className: string, anchor: "start" | "middle" | "end"): void {
  const height = fit.size * 1.15;
  fit.lines.forEach((line, index) => {
    textAt(svg, x, y + (index - (fit.lines.length - 1) / 2) * height, fit.size, className, anchor).textContent = line;
  });
}

/** A bar's or a quantity's name, ending at the column's right edge, at the column's size. */
function label(svg: SVGSVGElement, x: number, y: number, text: string | undefined, labels: TapeLabels): void {
  if (text) written(svg, x, y, fitText(text, labels.room, labels.size), "tape-label", "end");
}

/** A number written after a bar, within the picture (`fitText`). */
function after(svg: SVGSVGElement, width: number, x: number, y: number, text: string, size: number): void {
  written(svg, x, y, fitText(text, width - 8 - x, size), "tape-number", "start");
}

/** A factor arc's arrowhead: each stroke's length, and its angle from the curve. */
const ARC_HEAD = 8;
const ARC_HEAD_ANGLE = (28 * Math.PI) / 180;

/**
 * The arrowhead of a factor arc: two strokes back from its end along the curve's end tangent. The arc is a quadratic
 * curve whose control point is above its middle, so the tangent at its end runs from that point to the end.
 */
export function arcHeadPath(from: number, to: number, y: number): string {
  const dx = to - (from + to) / 2, dy = 2 * ARC_RISE;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length, uy = dy / length;
  const wing = (angle: number) => {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    // Back from the tip: the tangent turned by ±angle, reversed.
    return [-(ux * cos - uy * sin) * ARC_HEAD, -(ux * sin + uy * cos) * ARC_HEAD];
  };
  const [ax, ay] = wing(ARC_HEAD_ANGLE), [bx, by] = wing(-ARC_HEAD_ANGLE);
  const at = (value: number) => Math.round(value * 100) / 100;
  return `M${at(to + ax)} ${at(y + ay)}L${at(to)} ${at(y)}L${at(to + bx)} ${at(y + by)}`;
}

/** A curved arrow from one x to another, its top `ARC_RISE` above its line, with its text over it at the plan's place. */
function arc(svg: SVGSVGElement, at: RatioFactorArc, text: string): void {
  const { from, to, y } = at;
  const middle = (from + to) / 2;
  svg.append(element("path", { d: `M${from} ${y}Q${middle} ${y - 2 * ARC_RISE} ${to} ${y}` }, "tape-arc"));
  svg.append(element("path", { d: arcHeadPath(from, to, y) }, "tape-arc"));
  textAt(svg, at.textX, y - ARC_RISE - ARC_TEXT, 16, "tape-factor").textContent = text;
}

// --- Comparison bars ---

export function drawCompareBars(svg: SVGSVGElement, picture: CompareBarsPicture, plan: CompareBarsPlan): void {
  label(svg, plan.labelsRight, plan.first.y + plan.first.height / 2, picture.first_label, plan.labels);
  label(svg, plan.labelsRight, plan.second.y + plan.second.height / 2, picture.second_label, plan.labels);
  // A bar of 0 is a mark at the start, so the learner sees it is there and empty.
  for (const [box, number, role] of [[plan.first, picture.first, "first"], [plan.second, picture.second, "second"]] as const) {
    if (box.width > 0.5) rect(svg, box, `tape-bar tape-${role}${number.unknown ? " tape-unknown" : ""}`);
    else svg.append(element("line", { x1: box.x, y1: box.y, x2: box.x, y2: box.y + box.height }, "tape-zero"));
  }
  if (plan.gap) rect(svg, plan.gap, "tape-gap", 0);
  [picture.first, picture.second].forEach((number, index) => {
    const at = plan.numbers[index]!;
    const text = tapeShown(number, picture.reveal, picture.unit);
    if (at.anchor === "start") after(svg, plan.width, at.x, at.y, text, 20);
    else textAt(svg, at.x, at.y, 20, "tape-number", at.anchor).textContent = text;
  });
  textAt(svg, plan.differenceAt.x, plan.differenceAt.y, 18, "tape-difference").textContent = tapeShown(picture.difference, picture.reveal, picture.unit);
  if (picture.show_sentence) {
    [picture.equation, picture.comparison].forEach((terms, index) => {
      const row = plan.sentence[index]!;
      textAt(svg, plan.width / 2, row.y + row.height / 2, 20, "counters-fact").textContent = termsShown(terms, picture.reveal, picture.unit);
    });
  }
}

// --- Bars of equal units ---

/** One unit's label in its cell: its value or its percent of the first bar, when revealed and it fits. */
function unitText(picture: UnitBarsPicture): string {
  if (picture.unit_value.value === null) return "";
  return picture.unit_labels === "percents" ? `${amountText(picture.unit_percent)}%` : amountText(picture.unit_value.value);
}

export function drawUnitBars(svg: SVGSVGElement, picture: UnitBarsPicture, plan: UnitBarsPlan, context: CountersViewContext): void {
  const unitWritten = picture.reveal ? unitText(picture) : "";
  const size = Math.min(16, plan.cell * 0.42);
  const fits = (text: string) => text !== "" && tapeTextWidth(text, size) <= plan.cell - 4 && size >= 9;
  // Every bar's value at one size: the largest at which each fits after its bar.
  const valueSize = Math.min(...picture.bars.map((bar, index) =>
    fitText(tapeShown(bar.value, picture.reveal, picture.unit), plan.width - 8 - plan.bars[index]!.valueAt.x, 20).size));
  picture.bars.forEach((bar, index) => {
    const drawn = plan.bars[index]!;
    label(svg, plan.labelsRight, drawn.box.y + drawn.box.height / 2, bar.label, plan.labels);
    drawn.cells.forEach((cell, unit) => {
      rect(svg, cell, `tape-unit${index === 0 && unit < picture.shaded ? " tape-shaded" : ""}`, 0);
      // The known unit is written in the first bar's first unit; once revealed, every unit is.
      const written = unitWritten || (picture.given === "unit" && index === 0 && unit === 0 ? tapeShown(picture.unit_value, true) : "");
      if (fits(written)) textAt(svg, cell.x + cell.width / 2, cell.y + cell.height / 2, size, "tape-unit-text").textContent = written;
    });
    rect(svg, drawn.box, "tape-outline", 0);
    after(svg, plan.width, drawn.valueAt.x, drawn.valueAt.y, tapeShown(bar.value, picture.reveal, picture.unit), valueSize);
  });
  if (plan.difference && picture.difference) {
    const { from, to, y, textY } = plan.difference;
    svg.append(element("path", { d: `M${from} ${y}V${y - 8}H${to}V${y}` }, "tape-bracket"));
    textAt(svg, (from + to) / 2, textY, 18, "tape-difference").textContent = tapeShown(picture.difference, true, picture.unit);
  }
  // The total (several bars, or given) and one unit, written as known or "?" until revealed.
  const summary = textAt(svg, plan.width / 2, plan.summary.y + plan.summary.height / 2, 20, "counters-words");
  words(context, summary, (text) => {
    const pieces = [
      ...(picture.bars.length > 1 || picture.given === "total" ? [text(TAPE_WORDS.total, { n: tapeShown(picture.total, picture.reveal, picture.unit) })] : []),
      text(TAPE_WORDS.oneUnit, { n: tapeShown(picture.unit_value, picture.reveal, picture.unit) }),
    ];
    // Pieces apart by a dot: SVG text keeps no run of spaces.
    summary.textContent = pieces.join(" · ");
  });
  if (picture.shaded > 0) {
    const first = picture.bars[0]!;
    const part = picture.unit_labels === "percents" ? `${amountText(picture.shaded * picture.unit_percent)}%` : `${picture.shaded}/${first.units}`;
    textAt(svg, plan.width / 2, plan.shaded.y + plan.shaded.height / 2, 20, "counters-fact").textContent = `${part} × ${tapeShown(first.value, picture.reveal, picture.unit)} = ${tapeShown(picture.shaded_value, picture.reveal, picture.unit)}`;
  }
}

// --- Ratio table ---

export function drawRatioTable(svg: SVGSVGElement, picture: RatioTablePicture, plan: RatioTablePlan): void {
  picture.labels.forEach((text, quantity) => {
    const cell = plan.cells[0]![quantity]!;
    label(svg, plan.labelsRight, cell.y + cell.height / 2, text, plan.labels);
  });
  picture.columns.forEach((column, index) => {
    const drawn = index <= picture.shown;
    column.cells.forEach((cell, quantity) => {
      const box = plan.cells[index]![quantity]!;
      rect(svg, box, `tape-cell${index === 0 ? " tape-base" : ""}${drawn ? "" : " tape-cell-waiting"}`, 0);
      if (drawn) textAt(svg, box.x + box.width / 2, box.y + box.height / 2, plan.fontSize, index === 0 || !cell.unknown ? "tape-number" : "tape-worked").textContent = tapeShown(cell, picture.reveal);
    });
  });
  if (!picture.show_factors) return;
  plan.factors.forEach((at, index) => {
    const text = picture.factors[index];
    if (text && index + 1 <= picture.shown) arc(svg, at, text);
  });
}

export function drawRatioLine(svg: SVGSVGElement, picture: RatioTablePicture, plan: RatioLinePlan): void {
  plan.lines.forEach((line, quantity) => {
    label(svg, plan.labelsRight, line.y, picture.labels[quantity], plan.labels);
    svg.append(element("line", { x1: line.x1, y1: line.y, x2: line.x2, y2: line.y }, "tape-line"));
    svg.append(element("path", { d: `M${line.x2 + 10} ${line.y}l-12 -6v12z` }, "tape-arrow"));
  });
  const [top, bottom] = plan.lines;
  const half = plan.fontSize * 0.6;
  for (const tick of plan.ticks) {
    if (tick.column >= 0) svg.append(element("line", { x1: tick.x, y1: top.y + 8, x2: tick.x, y2: bottom.y - 8 }, "tape-link"));
    for (const line of plan.lines) svg.append(element("line", { x1: tick.x, y1: line.y - 8, x2: tick.x, y2: line.y + 8 }, "tape-tick"));
    if (tick.repeat) continue;
    // Numbers spread aside from a close tick are joined to it.
    if (Math.abs(tick.labelX - tick.x) > 0.5) {
      svg.append(element("path", { d: `M${tick.x} ${top.y - 9}L${tick.labelX} ${plan.top + half}M${tick.x} ${bottom.y + 9}L${tick.labelX} ${plan.bottom - half}` }, "tape-leader"));
    }
    const column = tick.column >= 0 ? picture.columns[tick.column]! : undefined;
    const upper = column ? tapeShown(column.cells[0]!, picture.reveal) : "0";
    const lower = column ? tapeShown(column.cells[1]!, picture.reveal) : "0";
    textAt(svg, tick.labelX, plan.top, plan.fontSize, column && column.cells[0]!.unknown ? "tape-worked" : "tape-number").textContent = upper;
    textAt(svg, tick.labelX, plan.bottom, plan.fontSize, column && column.cells[1]!.unknown ? "tape-worked" : "tape-number").textContent = lower;
  }
  if (!picture.show_factors) return;
  plan.factors.forEach((at, index) => {
    const text = picture.factors[index];
    if (text && Math.abs(at.to - at.from) >= 1) arc(svg, at, text);
  });
}
