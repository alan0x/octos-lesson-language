/**
 * The fraction pictures (decision 0037) as SVG: parts of wholes, strips of one whole, and the hundred grid, from a
 * component card's derived picture and its plan. Fractions are written stacked; the original parts' lines are bold and
 * a recut's or a common unit's lines thin, so the area shaded reads the same before and after.
 */
import { element, round, textAt, type CountersViewContext } from "./counters-svg.js";
import type { FractionPartsPicture } from "./fraction-parts-component.js";
import type { FractionStripsPicture } from "./fraction-strips-component.js";
import type { HundredGridPicture } from "./hundred-grid-component.js";
import {
  fractionLineSize, fractionPartsTerms, hundredGridTerms, layoutFractionTerms, onCircle, stripsComparisonTerms, stripTerms,
  type FractionPartsPlan, type FractionStripsPlan, type FractionTerm, type HundredGridPlan,
} from "./fraction-plan.js";
import { fitText } from "./tape-plan.js";
import { label } from "./tape-view.js";

/** The fraction components' own words, as source texts the runtime localizes. */
export const FRACTION_WORDS = {
  fractionParts: "分数",
  fractionStrips: "分数条",
  hundredGrid: "百格图",
} as const;

type Box = { x: number; y: number; width: number; height: number };

function line(parent: Element, from: { x: number; y: number }, to: { x: number; y: number }, className: string): void {
  parent.append(element("line", { x1: from.x, y1: from.y, x2: to.x, y2: to.y }, className));
}

/** A line of terms centred in `box` (left-aligned from `box.x` with `align` start), fractions stacked. */
function drawTerms(svg: SVGSVGElement, terms: readonly FractionTerm[], box: Box, align: "middle" | "start" = "middle", size = fractionLineSize(terms, box.width)): void {
  const { lefts, width } = layoutFractionTerms(terms, size);
  const start = align === "middle" ? box.x + (box.width - width) / 2 : box.x;
  const cy = box.y + box.height / 2;
  const group = element("g", {}, "fraction-line");
  terms.forEach((term, index) => {
    const x = start + lefts[index]!;
    if (term === "=" || term === "<") { textAt(group, x + size * 0.8, cy, size, "fraction-sign").textContent = term; return; }
    if (term === "?") { textAt(group, x + 2, cy, size * 1.2, "fraction-text", "start").textContent = "?"; return; }
    if ("text" in term) { textAt(group, x + 2, cy, size * 1.1, "fraction-text", "start").textContent = term.text; return; }
    let left = x;
    if (term.whole !== undefined) {
      const whole = textAt(group, left, cy, size * 1.3, "fraction-text", "start");
      whole.textContent = String(term.whole);
      left += String(term.whole).length * size * 1.3 * 0.56 + (term.numerator !== undefined ? 4 : 0);
    }
    if (term.numerator !== undefined && term.denominator !== undefined) {
      const width = Math.max(String(term.numerator).length, String(term.denominator).length) * size * 0.56 + 8;
      const middle = left + width / 2;
      textAt(group, middle, cy - size * 0.62, size, "fraction-text").textContent = String(term.numerator);
      line(group, { x: left + 1, y: cy }, { x: left + width - 1, y: cy }, "fraction-bar");
      textAt(group, middle, cy + size * 0.66, size, "fraction-text").textContent = String(term.denominator);
    }
  });
  svg.append(group);
}

// --- Parts of wholes ---

function wedgePath(cx: number, cy: number, r: number, from: number, to: number): string {
  const a = onCircle(cx, cy, r, from), b = onCircle(cx, cy, r, to);
  if (to - from >= 360 - 1e-9) return `M${round(cx - r)} ${round(cy)}A${r} ${r} 0 1 1 ${round(cx + r)} ${round(cy)}A${r} ${r} 0 1 1 ${round(cx - r)} ${round(cy)}Z`;
  return `M${round(cx)} ${round(cy)}L${round(a.x)} ${round(a.y)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${round(b.x)} ${round(b.y)}Z`;
}

export function drawFractionParts(svg: SVGSVGElement, picture: FractionPartsPicture, plan: FractionPartsPlan): void {
  if (plan.caption && picture.label) {
    const fit = fitText(picture.label, plan.caption.width, 20);
    const caption = textAt(svg, plan.width / 2, plan.caption.y + plan.caption.height / 2, fit.size, "fraction-caption");
    caption.textContent = fit.lines.join(" ");
  }
  plan.wholes.forEach((whole, at) => {
    const shaded = picture.shaded[at] ?? 0;
    const group = element("g", { "data-whole": at }, "fraction-whole");
    if (whole.wedges.length) {
      const cx = whole.box.x + whole.box.width / 2, cy = whole.box.y + whole.box.height / 2, r = whole.box.width / 2;
      whole.wedges.forEach((wedge, part) => group.append(element("path", { d: wedgePath(cx, cy, r, wedge.from, wedge.to) }, `fraction-part${part < shaded ? " fraction-shaded" : ""}`)));
      whole.cuts.forEach(([from, to]) => line(group, from, to, "fraction-cut"));
      group.append(element("circle", { cx, cy, r }, "fraction-outline"));
    } else {
      whole.parts.forEach((part, index) => group.append(element("rect", { x: part.x, y: part.y, width: part.width, height: part.height }, `fraction-part${index < shaded ? " fraction-shaded" : ""}`)));
      whole.cuts.forEach(([from, to]) => line(group, from, to, "fraction-cut"));
      group.append(element("rect", { x: whole.box.x, y: whole.box.y, width: whole.box.width, height: whole.box.height }, "fraction-outline"));
    }
    svg.append(group);
  });
  drawTerms(svg, fractionPartsTerms(picture), plan.text);
}

// --- Strips ---

export function drawFractionStrips(svg: SVGSVGElement, picture: FractionStripsPicture, plan: FractionStripsPlan): void {
  // Every strip's fraction at one size: the largest at which each fits its column.
  const termsOf = picture.strips.map((_, index) => stripTerms(picture, index));
  const size = Math.min(...termsOf.map((terms, index) => fractionLineSize(terms, plan.strips[index]!.fraction.width, 18)));
  picture.strips.forEach((strip, index) => {
    const drawn = plan.strips[index]!;
    label(svg, plan.labelsRight, drawn.box.y + drawn.box.height / 2, strip.label, plan.labels);
    const group = element("g", { "data-strip": index }, "fraction-strip");
    drawn.parts.forEach((part, at) => group.append(element("rect", { x: part.x, y: part.y, width: part.width, height: part.height }, `fraction-part${at < strip.numerator ? " fraction-shaded" : ""}`)));
    drawn.cuts.forEach(([from, to]) => line(group, from, to, "fraction-cut"));
    group.append(element("rect", { x: drawn.box.x, y: drawn.box.y, width: drawn.box.width, height: drawn.box.height }, "fraction-outline"));
    svg.append(group);
    drawTerms(svg, termsOf[index]!, drawn.fraction, "start", size);
  });
  drawTerms(svg, stripsComparisonTerms(picture), plan.text);
}

// --- Hundred grid ---

export function drawHundredGrid(svg: SVGSVGElement, picture: HundredGridPicture, plan: HundredGridPlan): void {
  plan.grids.forEach((grid, at) => {
    const shaded = Math.min(picture.per_whole, Math.max(0, picture.shaded - at * picture.per_whole));
    const group = element("g", { "data-grid": at }, "fraction-grid");
    grid.pieces.forEach((piece, index) => group.append(element("rect", { x: piece.x, y: piece.y, width: piece.width, height: piece.height }, `fraction-cell${index < shaded ? " fraction-shaded" : ""}`)));
    // The tenths' lines bold over the hundredths: a column is a tenth.
    for (let column = 1; column < 10; column += 1) {
      const x = grid.box.x + (column * grid.box.width) / 10;
      line(group, { x, y: grid.box.y }, { x, y: grid.box.y + grid.box.height }, "fraction-tenth");
    }
    group.append(element("rect", { x: grid.box.x, y: grid.box.y, width: grid.box.width, height: grid.box.height }, "fraction-outline"));
    svg.append(group);
  });
  drawTerms(svg, hundredGridTerms(picture), plan.text);
}

export type { CountersViewContext };
