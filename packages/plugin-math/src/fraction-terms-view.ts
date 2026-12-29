/** Fractions written stacked (decision 0037), shared by the fraction pictures. */
import { element, textAt } from "./counters-svg.js";
import { fractionLineSize, layoutFractionTerms, type FractionTerm } from "./fraction-plan.js";

type Box = { x: number; y: number; width: number; height: number };

/** A line of terms centred in `box` (left-aligned from `box.x` with `align` start), fractions stacked; `tones` a colour per term. */
export function drawTerms(parent: Element, terms: readonly FractionTerm[], box: Box, options: { align?: "middle" | "start"; size?: number; tones?: ReadonlyArray<number | undefined> } = {}): SVGGElement {
  const size = options.size ?? fractionLineSize(terms, box.width);
  const { lefts, width } = layoutFractionTerms(terms, size);
  const start = options.align === "start" ? box.x : box.x + (box.width - width) / 2;
  const cy = box.y + box.height / 2;
  const line = element("g", {}, "fraction-line");
  terms.forEach((term, index) => {
    const x = start + lefts[index]!, tone = options.tones?.[index];
    let group: Element = line;
    if (tone !== undefined) { group = element("g", {}, `tone-${tone}`); line.append(group); }
    if (typeof term === "string") { textAt(group, x + size * 0.8, cy, term === "?" ? size * 1.1 : size, term === "?" ? "fraction-text" : "fraction-sign").textContent = term; return; }
    if ("text" in term) { textAt(group, x + 2, cy, size * 1.1, "fraction-text", "start").textContent = term.text; return; }
    let left = x;
    if (term.whole !== undefined) {
      textAt(group, left, cy, size * 1.3, "fraction-text", "start").textContent = String(term.whole);
      left += String(term.whole).length * size * 1.3 * 0.56 + (term.numerator !== undefined ? 4 : 0);
    }
    if (term.numerator !== undefined && term.denominator !== undefined) {
      const wide = Math.max(String(term.numerator).length, String(term.denominator).length) * size * 0.56 + 8, middle = left + wide / 2;
      textAt(group, middle, cy - size * 0.62, size, "fraction-text").textContent = String(term.numerator);
      group.append(element("line", { x1: left + 1, y1: cy, x2: left + wide - 1, y2: cy }, "fraction-bar"));
      textAt(group, middle, cy + size * 0.66, size, "fraction-text").textContent = String(term.denominator);
    }
  });
  parent.append(line);
  return line;
}
