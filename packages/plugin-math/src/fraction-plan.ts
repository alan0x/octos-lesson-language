/**
 * Where the fraction pictures (decision 0037) put everything, in the picture's own units: pure, so the board sizes a
 * card and the tests check a picture without a browser. Drawn as `counters` cards, as wide as 0035's. A card's size
 * comes from what the lesson fixes (the wholes or squares it draws, the shape, the strips and their names), never from
 * the values a learner moves (§5).
 */
import type { FractionForm } from "./fraction-common.js";
import type { FractionPartsPicture } from "./fraction-parts-component.js";
import { compareStrips, type FractionStripsPicture } from "./fraction-strips-component.js";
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
export type FractionTerm = FractionForm | { text: string } | "=" | "<" | ">" | "?";

const digitsWidth = (value: number, size: number) => tapeTextWidth(String(value), size);

/** A term's width at `size`: a stacked fraction as wide as its longer number, a whole number in front of it larger. */
export function fractionTermWidth(term: FractionTerm, size: number): number {
  // A sign, or ? between two strips until revealed, with room either side.
  if (term === "=" || term === "<" || term === ">" || term === "?") return size * 1.6;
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

/** A button on a card (decision 0049), in the picture's units. */
export interface PlanButton { x: number; y: number; width: number; height: number }

/** The teaching instruments' width (decision 0049): strips and squares large enough to work with on a desktop and a TV. */
export const INSTRUMENT_WIDTH = 760;

export interface FractionStripsPlan {
  picture: "fraction_strips";
  width: number;
  height: number;
  labels: TapeLabels;
  labelsRight: number;
  /**
   * Each strip's box, its parts, the common unit's cuts (when on), and where its fraction is written. `name` is its
   * label's middle; `fewer`, `count` and `more` its cutting; `shift` how far down it moves when the strips are aligned.
   */
  strips: Array<{ box: Box; parts: Box[]; cuts: Array<[Point, Point]>; fraction: Box; name: number; fewer: PlanButton; count: Point; more: PlanButton; shift: number }>;
  /** The size a strip's fraction is written at, at most. */
  fractionSize: number;
  /** Where the shaded parts end, one per length, from top to bottom of the strips drawn together. */
  ends: { x: number[]; top: number; bottom: number };
  text: Box;
  align: PlanButton;
}

/** Fewer strips are drawn taller: two fill the card a wall of four does not. */
const STRIP_ROWS: Readonly<Record<number, { height: number; gap: number; size: number }>> = {
  2: { height: 76, gap: 24, size: 30 }, 3: { height: 68, gap: 18, size: 27 }, 4: { height: 60, gap: 16, size: 24 },
};
const STRIP_NAME_COLUMN = 128;
const STEP_BUTTON = 32;
/** The fraction column at the right: room for "12/12 = 24/24" stacked. */
export const STRIP_FRACTION_COLUMN = 108;

export function planFractionStrips(picture: FractionStripsPicture): FractionStripsPlan {
  const row = STRIP_ROWS[Math.min(4, Math.max(2, picture.strips.length))]!;
  const named = labelColumn(picture.strips.map((strip) => strip.label), STRIP_NAME_COLUMN + 16);
  const labels = { ...named, room: named.column ? STRIP_NAME_COLUMN : 0 };
  const nameLeft = 14, top = 20, left = nameLeft + STRIP_NAME_COLUMN + 16, width = INSTRUMENT_WIDTH - 10 - STRIP_FRACTION_COLUMN - left;
  const count = picture.strips.length, slack = (count - 1) * row.gap;
  const strips = picture.strips.map((strip, index) => {
    const box = { x: left, y: top + index * (row.height + row.gap), width, height: row.height };
    const part = width / strip.denominator;
    const parts = Array.from({ length: strip.denominator }, (_, at) => ({ x: left + at * part, y: box.y, width: part, height: box.height }));
    const cuts: Array<[Point, Point]> = [];
    if (picture.common_unit) {
      const pieces = picture.common / strip.denominator;
      for (const each of parts) for (let piece = 1; piece < pieces; piece += 1) { const x = each.x + (piece * part) / pieces; cuts.push([{ x, y: box.y }, { x, y: box.y + box.height }]); }
    }
    // The name over the cutting; a strip with no name has the cutting at its middle.
    const steps = strip.label ? box.y + box.height - STEP_BUTTON : box.y + (box.height - STEP_BUTTON) / 2;
    return {
      box, parts, cuts, fraction: { x: left + width + 12, y: box.y, width: STRIP_FRACTION_COLUMN - 12, height: box.height },
      name: strip.label ? box.y + (box.height - STEP_BUTTON) / 2 - 1 : box.y + box.height / 2,
      fewer: { x: nameLeft, y: steps, width: STEP_BUTTON, height: STEP_BUTTON },
      count: { x: nameLeft + STRIP_NAME_COLUMN / 2, y: steps + STEP_BUTTON / 2 },
      more: { x: nameLeft + STRIP_NAME_COLUMN - STEP_BUTTON, y: steps, width: STEP_BUTTON, height: STEP_BUTTON },
      shift: slack / 2 - index * row.gap,
    };
  });
  const last = strips[count - 1]!.box, bottom = last.y + last.height;
  // One line per length: equal fractions end on the same one, compared as fractions, never as decimals.
  const lengths = picture.strips.filter((strip, index) => strip.numerator > 0 && picture.strips.findIndex((other) => compareStrips(other, strip) === 0) === index);
  const text = { x: 0, y: bottom + 16, width: INSTRUMENT_WIDTH, height: 84 };
  return {
    picture: "fraction_strips", width: INSTRUMENT_WIDTH, height: text.y + text.height + 4, labels, labelsRight: nameLeft + STRIP_NAME_COLUMN, strips, fractionSize: row.size,
    ends: { x: lengths.map((strip) => left + (width * strip.numerator) / strip.denominator), top: top + slack / 2 - 12, bottom: bottom - slack / 2 + 12 },
    text, align: { x: INSTRUMENT_WIDTH - 10 - 152, y: text.y + (text.height - 44) / 2, width: 152, height: 44 },
  };
}

// --- Hundred grid ---

export interface HundredGridPlan {
  picture: "hundred_grid";
  width: number;
  height: number;
  /** Each square, and its pieces in shading order: column by column, top to bottom. */
  grids: Array<{ box: Box; pieces: Box[] }>;
  /** The middle of the grip under the squares, moved across them. */
  grip: number;
  /** Where the written forms (or, on an area card, the count by columns) go. */
  text: Box;
  /** On an area card: what the squares are (one square's card only), and the relation once a whole is filled. */
  legend?: Box;
  relation?: Box;
  buttons: { clear: PlanButton; add: PlanButton; all: PlanButton };
}

// A square this large is easy to point at, and on a 960×540 page still clears the caption under the board.
const GRID = { one: 270, two: 230, gap: 40, beside: 44, side: 304 };
/** Room round the squares for their sides' lengths, on an area card. */
const GRID_SIDES = { left: 72, top: 48 };
const GRIP_ROOM = 48;

export function planHundredGrid(picture: HundredGridPicture): HundredGridPlan {
  const room = picture.area_room === true, one = picture.grids === 1, square = one ? GRID.one : GRID.two;
  const top = room ? GRID_SIDES.top : 20;
  const across = picture.grids * square + (picture.grids - 1) * GRID.gap;
  const left = room ? GRID_SIDES.left : one ? 28 : (INSTRUMENT_WIDTH - across) / 2;
  const grids = Array.from({ length: picture.grids }, (_, at) => {
    const box = { x: left + at * (square + GRID.gap), y: top, width: square, height: square };
    const pieces = picture.per_whole === 10
      ? Array.from({ length: 10 }, (_, column) => ({ x: box.x + (column * square) / 10, y: box.y, width: square / 10, height: square }))
      : Array.from({ length: 100 }, (_, cell) => ({ x: box.x + (Math.floor(cell / 10) * square) / 10, y: box.y + ((cell % 10) * square) / 10, width: square / 10, height: square / 10 }));
    return { box, pieces };
  });
  const bottom = top + square, grip = bottom + 24;
  const buttonsAt = (x: number, y: number) => ({ clear: { x, y, width: 46, height: 46 }, add: { x: x + 54, y, width: 132, height: 46 }, all: { x: x + 194, y, width: 110, height: 46 } });
  if (one) {
    // Beside the square: the written forms, the buttons at its foot; on an area card what it is, the count, the relation
    // and the buttons, from the card's top, so a caption over the card's foot covers none of them.
    const x = left + square + GRID.beside, width = x + GRID.side + 20;
    return {
      picture: "hundred_grid", width, height: bottom + GRIP_ROOM, grids, grip,
      ...(room ? { legend: { x, y: 20, width: GRID.side, height: 58 }, relation: { x, y: 178, width: GRID.side, height: 64 } } : {}),
      text: room ? { x, y: 84, width: GRID.side, height: 90 } : { x, y: top, width: GRID.side, height: square - 62 },
      buttons: buttonsAt(x, room ? 248 : bottom - 46),
    };
  }
  // Two squares: the count and the buttons under them.
  const y = bottom + GRIP_ROOM, x = room ? left : 28;
  return {
    picture: "hundred_grid", width: INSTRUMENT_WIDTH, height: y + (room ? 122 : 88), grids, grip,
    ...(room ? { relation: { x, y: y + 90, width: 340, height: 26 } } : {}),
    text: { x, y, width: 370, height: 84 },
    buttons: buttonsAt(INSTRUMENT_WIDTH - 20 - GRID.side, y + 20),
  };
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

/**
 * The strips' comparison. Two strips: in the lesson's order, as they stand one above the other, the sign turning between
 * them (1/2 > 1/4; decision 0049). More: least to greatest with < and =. Until revealed: the lesson's order, ? between.
 */
export function stripsComparisonTerms(picture: FractionStripsPicture): FractionTerm[] {
  const form = (index: number): FractionForm => ({ numerator: picture.strips[index]!.numerator, denominator: picture.strips[index]!.denominator });
  if (!picture.reveal) return picture.strips.flatMap((_, index): FractionTerm[] => (index ? ["?", form(index)] : [form(index)]));
  if (picture.strips.length === 2) {
    const sign = compareStrips(picture.strips[0]!, picture.strips[1]!);
    return [form(0), sign > 0 ? ">" : sign < 0 ? "<" : "=", form(1)];
  }
  return picture.order.flatMap(({ strip, equal }, place): FractionTerm[] => (place ? [equal ? "=" : "<", form(strip)] : [form(strip)]));
}

/** Which strip each term of the comparison is, for its colour; none for a sign. */
export function stripsComparisonStrips(picture: FractionStripsPicture): Array<number | undefined> {
  const strips = picture.reveal && picture.strips.length > 2 ? picture.order.map(({ strip }) => strip) : picture.strips.map((_, index) => index);
  return strips.flatMap((strip, place): Array<number | undefined> => (place ? [undefined, strip] : [strip]));
}

/** The hundred grid's written forms, each switched on: the fraction (and its lowest terms), the decimal, the percent. */
export function hundredGridForms(picture: HundredGridPicture): FractionTerm[][] {
  if (picture.area) return [];
  const forms: FractionTerm[][] = [];
  if (picture.show.fraction) {
    const { fraction, lowest } = picture;
    forms.push(lowest.denominator !== fraction.denominator ? [fraction, "=", lowest] : [fraction]);
  }
  if (picture.show.decimal) forms.push([{ text: picture.decimal }]);
  if (picture.show.percent) forms.push([{ text: picture.percent }]);
  return picture.hidden && forms.length ? [["?"]] : forms;
}

/** The hundred grid's line: each form switched on, joined by =: 35/100 = 7/20 = 0.35 = 35%. */
export const hundredGridTerms = (picture: HundredGridPicture): FractionTerm[] =>
  hundredGridForms(picture).flatMap((terms, at) => (at ? ["=" as const, ...terms] : terms));
