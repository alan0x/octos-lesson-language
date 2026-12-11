/**
 * The fraction product (decision 0042 §4, §12) as SVG, drawn on a `counters` card from a component card's derived picture
 * and its plan. Unit squares: the first number's columns shaded one way, the second's rows the other, the overlap a
 * third look (share: one part marked and outlined). A bar: the first number shaded, the shaded part cut again and part
 * of it darkened (share: one part marked). Numbers are written stacked, as the fraction cards write them; the words
 * under the line are source texts the runtime localizes.
 */
import { element, textAt, words, type CountersViewContext } from "./counters-svg.js";
import { formText } from "./fraction-common.js";
import { fractionProductTermsText, type FractionProductPicture, type FractionProductTerm } from "./fraction-product-component.js";
import { fractionProductTermsLayout, fractionProductLineSize, type FractionProductPlan } from "./fraction-product-plan.js";

/** The fraction product's own words, as source texts the runtime localizes. */
export const FRACTION_PRODUCT_WORDS = {
  name: "分数乘分数",
  cells: "重叠 {count} 格，每格 {cell}",
  piece: "一份是整体的 {piece}",
} as const;

type Box = { x: number; y: number; width: number; height: number };

function line(parent: Element, x1: number, y1: number, x2: number, y2: number, className: string): void {
  parent.append(element("line", { x1, y1, x2, y2 }, className));
}
function rect(parent: Element, box: Box, className: string): void {
  parent.append(element("rect", { x: box.x, y: box.y, width: Math.max(0, box.width), height: Math.max(0, box.height) }, className));
}

/** A line of terms centred in `box`, numbers stacked; the group carries the line as the facts write it (`data-text`). */
function drawTerms(parent: Element, terms: readonly FractionProductTerm[], box: Box, size = fractionProductLineSize(terms, box.width), className = "fraction-product-line"): SVGGElement {
  const { lefts, width } = fractionProductTermsLayout(terms, size);
  const start = box.x + (box.width - width) / 2;
  const cy = box.y + box.height / 2;
  const group = element("g", { "data-text": fractionProductTermsText(terms) }, className);
  terms.forEach((term, index) => {
    const x = start + lefts[index]!;
    if (typeof term === "string") {
      textAt(group, x + size * 0.8, cy, term === "?" ? size * 1.1 : size, term === "?" ? "fraction-text" : "fraction-sign").textContent = term;
      return;
    }
    let left = x;
    if (term.whole !== undefined) {
      textAt(group, left, cy, size * 1.3, "fraction-text", "start").textContent = String(term.whole);
      left += String(term.whole).length * size * 1.3 * 0.56 + (term.numerator !== undefined ? 4 : 0);
    }
    if (term.numerator !== undefined && term.denominator !== undefined) {
      const span = Math.max(String(term.numerator).length, String(term.denominator).length) * size * 0.56 + 8;
      const middle = left + span / 2;
      textAt(group, middle, cy - size * 0.62, size, "fraction-text").textContent = String(term.numerator);
      line(group, left + 1, cy, left + span - 1, cy, "fraction-bar");
      textAt(group, middle, cy + size * 0.66, size, "fraction-text").textContent = String(term.denominator);
    }
  });
  parent.append(group);
  return group;
}

/** The smallest piece a bar draws its cuts at: closer than this, only the parts and the shaded part's cuts are drawn. */
export const FRACTION_PRODUCT_BAR_CUT_MIN = 3;

function drawSquares(svg: SVGSVGElement, picture: FractionProductPicture, plan: FractionProductPlan): void {
  const { body, column, row } = plan;
  const group = element("g", {}, "fraction-product-squares");
  for (const unit of plan.units) rect(group, unit, "fraction-product-unit");
  const width = picture.shaded_columns * column, height = picture.shaded_rows * row;
  // The first number's columns, down through every square; the second's rows, across every square (product).
  rect(group, { x: body.x, y: body.y, width, height: body.height }, "fraction-product-first");
  if (picture.question === "product") rect(group, { x: body.x, y: body.y, width: body.width, height }, "fraction-product-second");
  rect(group, { x: body.x, y: body.y, width, height }, "fraction-product-overlap");
  // The cuts run through every square: b columns and d (or n) rows to a square.
  for (let k = 1; k < picture.across * picture.columns; k += 1) if (k % picture.columns) line(group, body.x + k * column, body.y, body.x + k * column, body.y + body.height, "fraction-product-cut");
  for (let k = 1; k < picture.down * picture.rows; k += 1) if (k % picture.rows) line(group, body.x, body.y + k * row, body.x + body.width, body.y + k * row, "fraction-product-cut");
  for (const unit of plan.units) rect(group, unit, "fraction-product-square");
  // share: the one part, outlined.
  if (picture.question === "share" && width > 0) rect(group, { x: body.x, y: body.y, width, height: row }, "fraction-product-piece");
  svg.append(group);
}

function drawBar(svg: SVGSVGElement, picture: FractionProductPicture, plan: FractionProductPlan): void {
  const { body, column, row } = plan;
  const group = element("g", {}, "fraction-product-bar");
  for (const unit of plan.units) rect(group, unit, "fraction-product-unit");
  const shaded = picture.shaded_columns * column;
  const part = shaded / picture.rows;
  rect(group, { x: body.x, y: body.y, width: shaded, height: body.height }, "fraction-product-first");
  rect(group, { x: body.x, y: body.y, width: part * picture.shaded_rows, height: body.height }, "fraction-product-overlap");
  // Every part cut into d (or n) small pieces, when they are wide enough to see; the shaded part cut into d (or n).
  if (row >= FRACTION_PRODUCT_BAR_CUT_MIN) for (let k = 1; k < picture.across * picture.columns * picture.rows; k += 1) if (k % picture.rows) line(group, body.x + k * row, body.y, body.x + k * row, body.y + body.height, "fraction-product-cut");
  if (shaded > 0) for (let k = 1; k < picture.rows; k += 1) line(group, body.x + k * part, body.y - 6, body.x + k * part, body.y + body.height + 6, "fraction-product-group");
  for (let k = 1; k < picture.across * picture.columns; k += 1) if (k % picture.columns) line(group, body.x + k * column, body.y, body.x + k * column, body.y + body.height, "fraction-product-part");
  for (const unit of plan.units) rect(group, unit, "fraction-product-square");
  if (picture.question === "share" && shaded > 0) rect(group, { x: body.x, y: body.y, width: part, height: body.height }, "fraction-product-piece");
  svg.append(group);
}

export function drawFractionProduct(svg: SVGSVGElement, picture: FractionProductPicture, plan: FractionProductPlan, context: CountersViewContext): void {
  if (picture.view === "bar") drawBar(svg, picture, plan);
  else drawSquares(svg, picture, plan);
  // The numbers on the edges: the first above, the second at the left (product's squares).
  drawTerms(svg, [picture.first], { x: plan.body.x, y: plan.top.y, width: plan.body.width, height: plan.top.height }, 18, "fraction-product-edge");
  if (plan.side && picture.second) drawTerms(svg, [picture.second], plan.side, 18, "fraction-product-edge");
  drawTerms(svg, picture.line, plan.line);
  // The words' row: the overlap's cells and a cell's size (product), or one part's size against the whole (share).
  const row = textAt(svg, plan.width / 2, plan.words.y + plan.words.height / 2, 18, "fraction-product-words");
  words(context, row, (text) => {
    row.textContent = picture.piece
      ? text(FRACTION_PRODUCT_WORDS.piece, { piece: picture.piece.hidden ? "?" : formText(picture.piece.size) })
      : text(FRACTION_PRODUCT_WORDS.cells, { count: picture.cells.hidden ? "?" : String(picture.cells.count), cell: formText(picture.cells.size) });
  });
}
