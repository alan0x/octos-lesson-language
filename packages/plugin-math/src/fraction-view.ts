/**
 * Parts of wholes (decision 0037) as SVG, from a component card's derived picture and its plan. The original parts'
 * lines are bold and a recut's thin, so the area shaded reads the same before and after. The strips and the hundred
 * grid are drawn by `fraction-strips-view.ts` and `hundred-grid-view.ts` (decision 0049).
 */
import { element, round, textAt } from "./counters-svg.js";
import type { FractionPartsPicture } from "./fraction-parts-component.js";
import { fractionPartsTerms, onCircle, type FractionPartsPlan } from "./fraction-plan.js";
import { drawTerms } from "./fraction-terms-view.js";
import { fitText } from "./tape-plan.js";

/** The fraction components' own words, as source texts the runtime localizes. */
export const FRACTION_WORDS = {
  fractionParts: "分数",
  fractionStrips: "分数条",
  hundredGrid: "百格图",
} as const;

function line(parent: Element, from: { x: number; y: number }, to: { x: number; y: number }, className: string): void {
  parent.append(element("line", { x1: from.x, y1: from.y, x2: to.x, y2: to.y }, className));
}

// --- Parts of wholes ---

function wedgePath(cx: number, cy: number, r: number, from: number, to: number): string {
  const a = onCircle(cx, cy, r, from), b = onCircle(cx, cy, r, to);
  if (to - from >= 360 - 1e-9) return `M${round(cx - r)} ${round(cy)}A${r} ${r} 0 1 1 ${round(cx + r)} ${round(cy)}A${r} ${r} 0 1 1 ${round(cx - r)} ${round(cy)}Z`;
  return `M${round(cx)} ${round(cy)}L${round(a.x)} ${round(a.y)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${round(b.x)} ${round(b.y)}Z`;
}

export function drawFractionParts(svg: SVGSVGElement, picture: FractionPartsPicture, plan: FractionPartsPlan): void {
  if (plan.caption && picture.whole_name) {
    const fit = fitText(picture.whole_name, plan.caption.width, 20);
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
