/**
 * Where the fraction product (decision 0042 §4, §7) puts everything, in the picture's own units: pure, so the board sizes
 * a card and the tests check a picture without a browser. The card's size comes only from what the lesson fixes: the
 * view, the unit squares across and down (the frame's, from the lesson's numbers) and whether a second number is
 * written at the left (product). The numerators the learner moves never reach this plan.
 */
import type { FractionForm } from "./fraction-common.js";
import type { FractionProductPicture, FractionProductTerm } from "./fraction-product-component.js";
import { fractionTermWidth } from "./fraction-plan.js";

interface Box { x: number; y: number; width: number; height: number }

export const FRACTION_PRODUCT_WIDTH = 560;
/** The row above the picture the first number is written in, stacked. */
const TOP = { y: 6, height: 54 };
/** The column at the left the second number is written in (product), kept on both sides so the squares stay centred. */
export const FRACTION_PRODUCT_SIDE = 72;
/** The largest unit square, and the room the squares are drawn in. */
export const FRACTION_PRODUCT_SQUARE = 220;
const ROOM = { width: FRACTION_PRODUCT_WIDTH - 2 * FRACTION_PRODUCT_SIDE, height: 300 };
/** The bar: as wide as a fraction_parts bar, a little taller. */
const BAR = { x: 40, width: 480, height: 64 };
/** The line under the picture (written stacked) and the words' row under it: always kept. */
const LINE_ROW = 72;
const WORDS_ROW = 34;
export const FRACTION_PRODUCT_TEXT_SIZE = 22;

export interface FractionProductPlan {
  picture: "fraction_product";
  width: number;
  height: number;
  /** The rectangle of unit squares, or the bar. */
  body: Box;
  /** Each unit square (across, then down) or unit bar (left to right). */
  units: Box[];
  /** One column's width and one row's height (square); a bar's part and one small piece across (bar). */
  column: number;
  row: number;
  /** Where the first number is written (above), and the second (at the left, product's squares only). */
  top: Box;
  side?: Box;
  /** The line under the picture and the words' row. */
  line: Box;
  words: Box;
}

export function planFractionProduct(picture: Pick<FractionProductPicture, "question" | "view" | "across" | "down" | "columns" | "rows">): FractionProductPlan {
  const top = { x: 0, y: TOP.y, width: FRACTION_PRODUCT_WIDTH, height: TOP.height };
  const y0 = top.y + top.height;
  let body: Box, units: Box[], column: number, row: number, side: Box | undefined;
  if (picture.view === "bar") {
    const unit = BAR.width / picture.across;
    body = { x: BAR.x, y: y0, width: BAR.width, height: BAR.height };
    units = Array.from({ length: picture.across }, (_, at) => ({ x: BAR.x + at * unit, y: y0, width: unit, height: BAR.height }));
    column = unit / picture.columns;
    row = column / picture.rows;
  } else {
    const square = Math.min(FRACTION_PRODUCT_SQUARE, ROOM.width / picture.across, ROOM.height / picture.down);
    body = { x: (FRACTION_PRODUCT_WIDTH - picture.across * square) / 2, y: y0, width: picture.across * square, height: picture.down * square };
    units = [];
    for (let down = 0; down < picture.down; down += 1) {
      for (let across = 0; across < picture.across; across += 1) units.push({ x: body.x + across * square, y: y0 + down * square, width: square, height: square });
    }
    column = square / picture.columns;
    row = square / picture.rows;
    if (picture.question === "product") side = { x: body.x - FRACTION_PRODUCT_SIDE, y: y0, width: FRACTION_PRODUCT_SIDE - 6, height: body.height };
  }
  const line = { x: 0, y: body.y + body.height + 12, width: FRACTION_PRODUCT_WIDTH, height: LINE_ROW };
  const words = { x: 0, y: line.y + line.height, width: FRACTION_PRODUCT_WIDTH, height: WORDS_ROW };
  return {
    picture: "fraction_product", width: FRACTION_PRODUCT_WIDTH, height: words.y + words.height + 6,
    body, units, column, row, top, ...(side ? { side } : {}), line, words,
  };
}

// --- The line, written stacked ---

/** A term's width at `size`: a sign or ? with room either side; a number as the fraction cards write it. */
function termWidth(term: FractionProductTerm, size: number): number {
  if (typeof term === "string") return size * 1.6;
  return fractionTermWidth(term as FractionForm, size);
}

/** Each term's left edge from the line's start, and the line's width. */
export function fractionProductTermsLayout(terms: readonly FractionProductTerm[], size: number): { lefts: number[]; width: number } {
  const lefts: number[] = [];
  let x = 0;
  for (const term of terms) { lefts.push(x); x += termWidth(term, size); }
  return { lefts, width: x };
}

/** The size a line is written at: `size`, smaller until it fits `width` (never below 10). */
export function fractionProductLineSize(terms: readonly FractionProductTerm[], width: number, size = FRACTION_PRODUCT_TEXT_SIZE): number {
  const natural = fractionProductTermsLayout(terms, size).width;
  return natural <= width ? size : Math.max(10, Math.floor(((size * width) / natural) * 10) / 10);
}
