/**
 * Where the fraction pictures (decision 0037) put everything, in the picture's own units: pure, so the board sizes a
 * card and the tests check a picture without a browser. Drawn as `counters` cards, as wide as 0035's. A card's size
 * comes from what the lesson fixes (the wholes or squares it draws, the shape, the strips and their names), never from
 * the values a learner moves (§5).
 */
import type { FractionForm } from "./fraction-common.js";
import type { FractionPartsPicture } from "./fraction-parts-component.js";
import type { FractionStripsPicture } from "./fraction-strips-component.js";
import type { HundredGridPicture } from "./hundred-grid-component.js";
import { labelColumn, tapeTextWidth, type TapeLabels } from "./tape-plan.js";

export const FRACTION_WIDTH = 560;
/** The row a fraction is written in, stacked: always kept, so writing or hiding it never moves the card. */
export const FRACTION_TEXT_ROW = 72;
export const FRACTION_TEXT_SIZE = 22;

interface Box { x: number; y: number; width: number; height: number }
type Point = { x: number; y: number };

// --- Fractions written stacked ---

/** One term of a written line: a fraction (or mixed or whole number), a sign, "?", or plain text (0.35, 35%). */
export type FractionTerm = FractionForm | { text: string } | "=" | "<" | "?";

const digitsWidth = (value: number, size: number) => tapeTextWidth(String(value), size);

/** A term's width at `size`: a stacked fraction as wide as its longer number, a whole number in front of it larger. */
export function fractionTermWidth(term: FractionTerm, size: number): number {
  // A sign, or ? between two strips until revealed, with room either side.
  if (term === "=" || term === "<" || term === "?") return size * 1.6;
  if ("text" in term) return tapeTextWidth(term.text, size * 1.1) + 4;
  const whole = term.whole !== undefined ? digitsWidth(term.whole, size * 1.3) + (term.numerator !== undefined ? 4 : 0) : 0;
  const fraction = term.numerator !== undefined && term.denominator !== undefined ? Math.max(digitsWidth(term.numerator, size), digitsWidth(term.denominator, size)) + 8 : 0;
  return whole + fraction;
}

/** Each term's left edge from the line's start, and the line's width. */
export function layoutFractionTerms(terms: readonly FractionTerm[], size: number): { lefts: number[]; width: number } {
  const lefts: number[] = [];
  let x = 0;
  for (const term of terms) { lefts.push(x); x += fractionTermWidth(term, size); }
  return { lefts, width: x };
}

/** The size a line of terms is written at: `size`, smaller until it fits `width`. */
export const fractionLineSize = (terms: readonly FractionTerm[], width: number, size = FRACTION_TEXT_SIZE): number => {
  const natural = layoutFractionTerms(terms, size).width;
  return natural <= width ? size : Math.max(10, Math.floor(((size * width) / natural) * 10) / 10);
};

// --- Parts of wholes ---

/** A whole: its outline box; its parts (boxes, or a circle's wedges as angles, degrees clockwise from 12 o'clock); its recut lines. */
export interface FractionWholePlan {
  box: Box;
  parts: Box[];
  wedges: Array<{ from: number; to: number }>;
  cuts: Array<[Point, Point]>;
}

export interface FractionPartsPlan {
  picture: "fraction_parts";
  width: number;
  height: number;
  caption?: Box;
  wholes: FractionWholePlan[];
  text: Box;
}

const BAR = { width: 480, height: 52, gap: 14 };
const CIRCLE = 132;
const RECTANGLE = { width: 156, height: 104 };
const SHAPE_GAP = 24;

/** Wholes in rows of at most three: 4 as 2 + 2, 5 as 3 + 2, 6 as 3 + 3. */
export const wholeColumns = (wholes: number): number => (wholes <= 3 ? wholes : Math.ceil(wholes / 2));

/** A point on a circle at `angle` degrees clockwise from 12 o'clock. */
export const onCircle = (cx: number, cy: number, r: number, angle: number): Point => ({ x: cx + r * Math.sin((angle * Math.PI) / 180), y: cy - r * Math.cos((angle * Math.PI) / 180) });

function wholeParts(picture: FractionPartsPicture, box: Box): FractionWholePlan {
  const { denominator, split, shape } = picture;
  const cuts: Array<[Point, Point]> = [];
  if (shape === "circle") {
    const step = 360 / denominator, cx = box.x + box.width / 2, cy = box.y + box.height / 2, r = box.width / 2;
    const wedges = Array.from({ length: denominator }, (_, part) => ({ from: part * step, to: (part + 1) * step }));
    for (const wedge of wedges) for (let piece = 1; piece < split; piece += 1) cuts.push([{ x: cx, y: cy }, onCircle(cx, cy, r, wedge.from + (piece * step) / split)]);
    return { box, parts: [], wedges, cuts };
  }
  const { rows, columns } = shape === "rectangle" ? picture.grid : { rows: 1, columns: denominator };
  const width = box.width / columns, height = box.height / rows;
  const parts = Array.from({ length: denominator }, (_, part) => ({ x: box.x + (part % columns) * width, y: box.y + Math.floor(part / columns) * height, width, height }));
  // Each part cut along its longer side, so the pieces stay as square as they can (a bar's parts: across).
  for (const part of parts) {
    for (let piece = 1; piece < split; piece += 1) {
      if (part.width >= part.height) { const x = part.x + (piece * part.width) / split; cuts.push([{ x, y: part.y }, { x, y: part.y + part.height }]); }
      else { const y = part.y + (piece * part.height) / split; cuts.push([{ x: part.x, y }, { x: part.x + part.width, y }]); }
    }
  }
  return { box, parts, wedges: [], cuts };
}

export function planFractionParts(picture: FractionPartsPicture): FractionPartsPlan {
  let y = 14;
  const caption = picture.whole_name ? { x: 16, y: 4, width: FRACTION_WIDTH - 32, height: 32 } : undefined;
  if (caption) y = caption.y + caption.height + 6;
  const boxes: Box[] = [];
  if (picture.shape === "bar") {
    for (let whole = 0; whole < picture.wholes; whole += 1) boxes.push({ x: (FRACTION_WIDTH - BAR.width) / 2, y: y + whole * (BAR.height + BAR.gap), width: BAR.width, height: BAR.height });
    y += picture.wholes * BAR.height + (picture.wholes - 1) * BAR.gap;
  } else {
    const size = picture.shape === "circle" ? { width: CIRCLE, height: CIRCLE } : RECTANGLE;
    const columns = wholeColumns(picture.wholes), rows = Math.ceil(picture.wholes / columns);
    for (let whole = 0; whole < picture.wholes; whole += 1) {
      const row = Math.floor(whole / columns), inRow = Math.min(columns, picture.wholes - row * columns);
      const left = (FRACTION_WIDTH - (inRow * size.width + (inRow - 1) * SHAPE_GAP)) / 2;
      boxes.push({ x: left + (whole % columns) * (size.width + SHAPE_GAP), y: y + row * (size.height + SHAPE_GAP), ...size });
    }
    y += rows * size.height + (rows - 1) * SHAPE_GAP;
  }
  const text = { x: 0, y: y + 8, width: FRACTION_WIDTH, height: FRACTION_TEXT_ROW };
  return {
    picture: "fraction_parts", width: FRACTION_WIDTH, height: text.y + text.height + 4, ...(caption ? { caption } : {}),
    wholes: boxes.map((box) => wholeParts(picture, box)), text,
  };
}

// --- Strips ---

export interface FractionStripsPlan {
  picture: "fraction_strips";
  width: number;
  height: number;
  labels: TapeLabels;
  labelsRight: number;
  /** Each strip's box, its parts, the common unit's cuts (when on), and where its fraction is written. */
  strips: Array<{ box: Box; parts: Box[]; cuts: Array<[Point, Point]>; fraction: Box }>;
  text: Box;
}

const STRIP = { height: 44, gap: 18 };
/** The fraction column at the right: room for "12/12 = 24/24" stacked. */
export const STRIP_FRACTION_COLUMN = 124;

export function planFractionStrips(picture: FractionStripsPicture): FractionStripsPlan {
  const labels = labelColumn(picture.strips.map((strip) => strip.label), 100);
  const left = 16 + labels.column, width = FRACTION_WIDTH - 16 - STRIP_FRACTION_COLUMN - left;
  const strips = picture.strips.map((strip, index) => {
    const box = { x: left, y: 16 + index * (STRIP.height + STRIP.gap), width, height: STRIP.height };
    const part = width / strip.denominator;
    const parts = Array.from({ length: strip.denominator }, (_, at) => ({ x: left + at * part, y: box.y, width: part, height: box.height }));
    const cuts: Array<[Point, Point]> = [];
    if (picture.common_unit) {
      const pieces = picture.common / strip.denominator;
      for (const each of parts) for (let piece = 1; piece < pieces; piece += 1) { const x = each.x + (piece * part) / pieces; cuts.push([{ x, y: box.y }, { x, y: box.y + box.height }]); }
    }
    return { box, parts, cuts, fraction: { x: left + width + 8, y: box.y - 6, width: STRIP_FRACTION_COLUMN - 8, height: box.height + 12 } };
  });
  const last = strips[strips.length - 1]!.box;
  const text = { x: 0, y: last.y + last.height + 12, width: FRACTION_WIDTH, height: FRACTION_TEXT_ROW };
  return { picture: "fraction_strips", width: FRACTION_WIDTH, height: text.y + text.height + 4, labels, labelsRight: left - 10, strips, text };
}

// --- Hundred grid ---

export interface HundredGridPlan {
  picture: "hundred_grid";
  width: number;
  height: number;
  /** Each square, and its pieces in shading order: column by column, top to bottom. */
  grids: Array<{ box: Box; pieces: Box[] }>;
  text: Box;
}

const SQUARE = 220;
const SQUARE_GAP = 36;

export function planHundredGrid(picture: HundredGridPicture): HundredGridPlan {
  const left = (FRACTION_WIDTH - (picture.grids * SQUARE + (picture.grids - 1) * SQUARE_GAP)) / 2;
  const grids = Array.from({ length: picture.grids }, (_, at) => {
    const box = { x: left + at * (SQUARE + SQUARE_GAP), y: 16, width: SQUARE, height: SQUARE };
    const pieces = picture.per_whole === 10
      ? Array.from({ length: 10 }, (_, column) => ({ x: box.x + (column * SQUARE) / 10, y: box.y, width: SQUARE / 10, height: SQUARE }))
      : Array.from({ length: 100 }, (_, cell) => ({ x: box.x + (Math.floor(cell / 10) * SQUARE) / 10, y: box.y + ((cell % 10) * SQUARE) / 10, width: SQUARE / 10, height: SQUARE / 10 }));
    return { box, pieces };
  });
  const text = { x: 0, y: 16 + SQUARE + 12, width: FRACTION_WIDTH, height: FRACTION_TEXT_ROW };
  return { picture: "hundred_grid", width: FRACTION_WIDTH, height: text.y + text.height + 4, grids, text };
}

// --- What each card writes ---

/** fraction_parts' line: the fraction (and its recut after =), or "?" until revealed. */
export const fractionPartsTerms = (picture: FractionPartsPicture): FractionTerm[] =>
  (picture.reveal ? picture.written.flatMap((form, at): FractionTerm[] => (at ? ["=", form] : [form])) : ["?"]);

/** A strip's own fraction, and with the common unit on, its recut: 2/3 = 4/6. */
export function stripTerms(picture: FractionStripsPicture, index: number): FractionTerm[] {
  const strip = picture.strips[index]!;
  const own: FractionForm = { numerator: strip.numerator, denominator: strip.denominator };
  if (!picture.common_unit || picture.common === strip.denominator) return [own];
  const times = picture.common / strip.denominator;
  return [own, "=", { numerator: strip.numerator * times, denominator: picture.common }];
}

/** The strips' comparison: least to greatest with < and =, or in the lesson's order with ? between until revealed. */
export function stripsComparisonTerms(picture: FractionStripsPicture): FractionTerm[] {
  const form = (index: number): FractionForm => ({ numerator: picture.strips[index]!.numerator, denominator: picture.strips[index]!.denominator });
  if (!picture.reveal) return picture.strips.flatMap((_, index): FractionTerm[] => (index ? ["?", form(index)] : [form(index)]));
  return picture.order.flatMap(({ strip, equal }, place): FractionTerm[] => (place ? [equal ? "=" : "<", form(strip)] : [form(strip)]));
}

/** The hundred grid's line: each form switched on, joined by =: 35/100 = 7/20 = 0.35 = 35%. */
export function hundredGridTerms(picture: HundredGridPicture): FractionTerm[] {
  const forms: FractionTerm[][] = [];
  if (picture.show.fraction) {
    const { fraction, lowest } = picture;
    forms.push(lowest.denominator !== fraction.denominator ? [fraction, "=", lowest] : [fraction]);
  }
  if (picture.show.decimal) forms.push([{ text: picture.decimal }]);
  if (picture.show.percent) forms.push([{ text: picture.percent }]);
  return forms.flatMap((terms, at) => (at ? ["=" as const, ...terms] : terms));
}
