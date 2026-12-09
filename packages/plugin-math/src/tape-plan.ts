/**
 * Where the tape pictures (decision 0036) put everything, in the picture's own units (one a pixel at the card's
 * natural size): pure, so the board sizes a card and the tests check a picture without a browser. Drawn as `counters`
 * cards, as wide as 0035's. A card's size comes from what the lesson fixes (its bars, quantities and columns), never
 * from the amounts the learner moves: past the scale the lesson keeps, the bars are drawn shorter in the same room.
 */
import type { CompareBarsPicture } from "./compare-bars-component.js";
import { countText } from "./counters-common.js";
import type { PartWholePicture } from "./part-whole-component.js";
import type { RatioTablePicture } from "./ratio-table-component.js";
import { amountText, withUnit } from "./tape-common.js";
import type { UnitBarsPicture } from "./unit-bars-component.js";

/** As wide as the counters cards (`COUNTERS_WIDTH`), with the same row for written words. */
export const TAPE_WIDTH = 560;
export const TAPE_TEXT_ROW = 34;

interface Box { x: number; y: number; width: number; height: number }

/** A text's width at a font size, estimated: digits and Latin letters about half the size, CJK characters the size. */
export function tapeTextWidth(text: string, size: number): number {
  let width = 0;
  for (const character of text) {
    width += /[⺀-鿿豈-﫿＀-￯]/u.test(character) ? size : character === " " ? size * 0.3 : /[0-9.]/u.test(character) ? size * 0.56 : size * 0.62;
  }
  return width;
}

/** The smallest size a tape picture writes a name or a number at. */
export const TAPE_MIN_FONT = 10;

/** A text in two lines: at the space nearest its middle, else at its middle. */
function inTwo(text: string): string[] {
  const characters = [...text];
  const middle = characters.length / 2;
  let at = -1;
  characters.forEach((character, index) => { if (character === " " && (at < 0 || Math.abs(index - middle) < Math.abs(at - middle))) at = index; });
  if (at > 0) return [characters.slice(0, at).join(""), characters.slice(at + 1).join("")];
  const cut = Math.ceil(middle);
  return [characters.slice(0, cut).join(""), characters.slice(cut).join("")];
}

/**
 * A text fitted to `width` (decision 0036: every word inside the picture): at `size`, smaller down to `TAPE_MIN_FONT`,
 * and past that on two lines, at the largest size both fit (a name, or a number and its unit: "≈ 266.67" over "cm").
 */
export function fitText(text: string, width: number, size: number): { size: number; lines: string[] } {
  const fits = (lines: readonly string[]) => Math.floor(Math.min(size, ...lines.map((line) => (size * width) / Math.max(1e-9, tapeTextWidth(line, size)))) * 10) / 10;
  const one = fits([text]);
  if (one >= TAPE_MIN_FONT || [...text].length < 2) return { size: Math.max(TAPE_MIN_FONT, one), lines: [text] };
  const two = inTwo(text);
  return { size: Math.max(TAPE_MIN_FONT, fits(two)), lines: two };
}

/** The names' column at the left: as wide as the longest name at 18 (at most `most`), none without names. */
export interface TapeLabels {
  /** The column's width, its room for text (its width less 16) and the one size every name is written at. */
  column: number;
  room: number;
  size: number;
}
export function labelColumn(labels: ReadonlyArray<string | undefined>, most: number): TapeLabels {
  const named = labels.filter((label): label is string => !!label);
  if (!named.length) return { column: 0, room: 0, size: 18 };
  const column = Math.min(most, Math.max(...named.map((label) => tapeTextWidth(label, 18))) + 16);
  const room = column - 16;
  return { column, room, size: Math.min(...named.map((label) => fitText(label, room, 18).size)) };
}

// --- Segments of one bar ---

/** A segment's smallest width: its number written inside it, with room either side. */
export const segmentFloor = (text: string, size = 22) => Math.max(28, tapeTextWidth(text, size) + 14);

/**
 * A bar of `track` cut into segments in proportion to `values`, each at least as wide as its text (decision 0036 §1):
 * a segment narrower than its number is widened to it, and the others give way in proportion. `widened` lists the
 * segments drawn wider than their share. A bar of zeros is cut equally.
 */
export function barSegments(values: readonly number[], texts: readonly string[], track: number): { widths: number[]; widened: number[] } {
  const count = values.length;
  const total = values.reduce((sum, value) => sum + Math.max(0, value), 0);
  const natural = values.map((value) => (total > 0 ? (Math.max(0, value) / total) * track : track / count));
  const floors = texts.map((text) => segmentFloor(text));
  const fixed = new Set<number>();
  let widths = natural.slice();
  for (;;) {
    const free = values.map((_, index) => index).filter((index) => !fixed.has(index));
    if (!free.length) {
      const sum = floors.reduce((all, floor) => all + floor, 0);
      widths = floors.map((floor) => (floor / sum) * track);
      break;
    }
    const room = track - [...fixed].reduce((sum, index) => sum + floors[index]!, 0);
    const freeTotal = free.reduce((sum, index) => sum + Math.max(0, values[index]!), 0);
    widths = values.map((value, index) => (fixed.has(index) ? floors[index]! : freeTotal > 0 ? (Math.max(0, value) / freeTotal) * room : room / free.length));
    const narrow = free.filter((index) => widths[index]! < floors[index]! - 1e-9);
    if (!narrow.length) break;
    for (const index of narrow) fixed.add(index);
  }
  return { widths, widened: widths.map((width, index) => (width > natural[index]! + 0.5 ? index : -1)).filter((index) => index >= 0) };
}

// --- Part-whole as a bar ---

export interface PartWholeBarPlan {
  picture: "part_whole";
  layout: "bar";
  width: number;
  height: number;
  /** The whole's bar, on top. */
  whole: Box;
  /** Each part's segment of the bar beneath, in order; none for a missing part when the given part is larger. */
  parts: Array<Box | null>;
  /** The segments drawn wider than their share, to write their numbers. */
  widened: number[];
  note?: Box;
  facts: Box[];
}

const PART_TRACK = { x: 40, width: TAPE_WIDTH - 80 };
const PART_BAR = 52;

/** A part-whole number's text for its segment's width: its value, or "?" when it is not written. */
const partText = (value: number | null) => (value === null ? "?" : countText(value));

export function planPartWholeBar(picture: Pick<PartWholePicture, "given" | "whole" | "parts" | "too_big">): PartWholeBarPlan {
  const wholeY = 14, partsY = wholeY + PART_BAR + 18;
  let whole: Box, parts: Array<Box | null>, widened: number[] = [];
  if (picture.too_big) {
    // The given part is longer than the whole: both to one scale, the part the whole track; the missing part not drawn.
    const part = picture.parts[0]!.value ?? 0, wholeValue = picture.whole.value ?? 0;
    const wholeWidth = Math.min(PART_TRACK.width, Math.max(segmentFloor(partText(wholeValue)), part > 0 ? (wholeValue / part) * PART_TRACK.width : PART_TRACK.width));
    whole = { x: PART_TRACK.x, y: wholeY, width: wholeWidth, height: PART_BAR };
    parts = [{ x: PART_TRACK.x, y: partsY, width: PART_TRACK.width, height: PART_BAR }, null];
  } else {
    const values = picture.parts.map((part) => part.value ?? 0);
    const cut = barSegments(values, picture.parts.map((part) => partText(part.value)), PART_TRACK.width);
    widened = cut.widened;
    whole = { x: PART_TRACK.x, y: wholeY, width: PART_TRACK.width, height: PART_BAR };
    let x = PART_TRACK.x;
    parts = cut.widths.map((width) => {
      const box = { x, y: partsY, width, height: PART_BAR };
      x += width;
      return box;
    });
  }
  let y = partsY + PART_BAR + 14;
  const note = picture.given === "whole_and_part" ? { x: 0, y, width: TAPE_WIDTH, height: TAPE_TEXT_ROW } : undefined;
  if (note) y += note.height;
  const facts = Array.from({ length: picture.parts.length === 2 ? 4 : 1 }, (_, index) => ({ x: 0, y: y + index * 30, width: TAPE_WIDTH, height: 30 }));
  return { picture: "part_whole", layout: "bar", width: TAPE_WIDTH, height: y + facts.length * 30 + 6, whole, parts, widened, ...(note ? { note } : {}), facts };
}

// --- Comparison bars ---

export interface CompareBarsPlan {
  picture: "compare_bars";
  width: number;
  height: number;
  /** The labels' right edge (labels end there), when there are labels. */
  labelsRight: number;
  labels: TapeLabels;
  first: Box;
  second: Box;
  /** The dashed part of the shorter bar, up to the longer's end; none when they are as long. */
  gap?: Box;
  /** Where the difference is written: in the space between the two bars, over the dashed part. */
  differenceAt: { x: number; y: number };
  /** Where each bar's number is written, and its anchor (inside a bar long enough, after it otherwise). */
  numbers: Array<{ x: number; y: number; anchor: "middle" | "start" }>;
  sentence: Box[];
}

export const COMPARE_BAR = 46;
const COMPARE_GAP = 36;

export function planCompareBars(picture: CompareBarsPicture): CompareBarsPlan {
  const labels = labelColumn([picture.first_label, picture.second_label], 150);
  const left = 16 + labels.column, track = TAPE_WIDTH - 16 - 80 - left;
  const first = picture.first.value ?? 0, second = picture.second.value ?? 0;
  // The lesson's longer bar at 80% of the track; a learner's longer one is drawn to fit.
  const span = Math.max(picture.span / 0.8, first, second, 1e-9);
  const length = (value: number) => (Math.max(0, value) / span) * track;
  const firstBox = { x: left, y: 24, width: length(first), height: COMPARE_BAR };
  const secondBox = { x: left, y: 24 + COMPARE_BAR + COMPARE_GAP, width: length(second), height: COMPARE_BAR };
  const shorter = firstBox.width < secondBox.width ? firstBox : secondBox, longer = shorter === firstBox ? secondBox : firstBox;
  const differs = Math.abs(firstBox.width - secondBox.width) > 0.01;
  const gap = differs ? { x: shorter.x + shorter.width, y: shorter.y, width: longer.width - shorter.width, height: COMPARE_BAR } : undefined;
  const between = firstBox.y + COMPARE_BAR + COMPARE_GAP / 2;
  const differenceAt = gap ? { x: gap.x + gap.width / 2, y: between } : { x: left + longer.width + 30, y: between };
  const numberAt = (box: Box, value: number | null) => {
    const text = withUnit(value === null ? "?" : amountText(value), picture.unit);
    return box.width >= tapeTextWidth(text, 20) + 14
      ? { x: box.x + box.width / 2, y: box.y + box.height / 2, anchor: "middle" as const }
      : { x: box.x + Math.max(box.width, longer === box ? box.width : longer.width) + 8, y: box.y + box.height / 2, anchor: "start" as const };
  };
  const y = secondBox.y + COMPARE_BAR + 14;
  const sentence = [0, 1].map((index) => ({ x: 0, y: y + index * 30, width: TAPE_WIDTH, height: 30 }));
  return {
    picture: "compare_bars", width: TAPE_WIDTH, height: y + 2 * 30 + 6, labelsRight: left - 10, labels,
    first: firstBox, second: secondBox, ...(gap ? { gap } : {}), differenceAt,
    numbers: [numberAt(firstBox, picture.first.value), numberAt(secondBox, picture.second.value)], sentence,
  };
}

// --- Bars of equal units ---

export interface UnitBarsPlan {
  picture: "unit_bars";
  width: number;
  height: number;
  labelsRight: number;
  labels: TapeLabels;
  /** Each bar's outline and its units' cells. */
  bars: Array<{ box: Box; cells: Box[]; valueAt: { x: number; y: number } }>;
  /** The width of a unit as drawn. */
  cell: number;
  /** The difference marked over the longer of the first two bars' extra units, when it is the given value. */
  difference?: { from: number; to: number; y: number; textY: number };
  /** The written total and one unit's row; the shaded units' row. */
  summary: Box;
  shaded: Box;
}

export const UNIT_BAR = 44;
const UNIT_GAP = 40;

export function planUnitBars(picture: UnitBarsPicture): UnitBarsPlan {
  const labels = labelColumn(picture.bars.map((bar) => bar.label), 150);
  const left = 16 + labels.column, track = TAPE_WIDTH - 16 - 96 - left;
  const room = Math.max(picture.room, ...picture.bars.map((bar) => bar.units));
  const cell = track / room;
  const top = picture.given === "difference" ? 44 : 16;
  const bars = picture.bars.map((bar, index) => {
    const y = top + index * (UNIT_BAR + UNIT_GAP);
    const box = { x: left, y, width: bar.units * cell, height: UNIT_BAR };
    const cells = Array.from({ length: bar.units }, (_, unit) => ({ x: left + unit * cell, y, width: cell, height: UNIT_BAR }));
    return { box, cells, valueAt: { x: left + bar.units * cell + 8, y: y + UNIT_BAR / 2 } };
  });
  let difference: UnitBarsPlan["difference"];
  if (picture.given === "difference" && bars.length >= 2) {
    const [a, b] = picture.bars as [UnitBarsPicture["bars"][number], UnitBarsPicture["bars"][number]];
    const longer = a.units >= b.units ? bars[0]! : bars[1]!;
    const shorterUnits = Math.min(a.units, b.units), longerUnits = Math.max(a.units, b.units);
    difference = { from: left + shorterUnits * cell, to: left + longerUnits * cell, y: longer.box.y - 6, textY: longer.box.y - 27 };
  }
  const last = bars[bars.length - 1]!.box;
  let y = last.y + UNIT_BAR + 14;
  const summary = { x: 0, y, width: TAPE_WIDTH, height: TAPE_TEXT_ROW };
  y += TAPE_TEXT_ROW;
  const shaded = { x: 0, y, width: TAPE_WIDTH, height: TAPE_TEXT_ROW };
  y += TAPE_TEXT_ROW;
  return { picture: "unit_bars", width: TAPE_WIDTH, height: y + 6, labelsRight: left - 10, labels, bars, cell, ...(difference ? { difference } : {}), summary, shaded };
}

// --- Ratio table ---

/** A cell's text once revealed, which sizes the table (so revealing never changes the layout). */
const cellText = (value: number | null) => (value === null ? "?" : amountText(value));

/** A factor's arc between two columns or ticks: its ends, the line it stands on, and where its text is written. */
export interface RatioFactorArc { from: number; to: number; y: number; textX: number }

export interface RatioTablePlan {
  picture: "ratio_table";
  layout: "table";
  width: number;
  height: number;
  labelsRight: number;
  labels: TapeLabels;
  /** `cells[column][quantity]`, the base column first. */
  cells: Box[][];
  fontSize: number;
  /** Each factor's arc, from one column's middle to the next, above the table. */
  factors: RatioFactorArc[];
}

const RATIO_ROW = 44;
/** An arc's rise above its line, and its text's middle above the arc's top. */
export const ARC_RISE = 14;
export const ARC_TEXT = 11;
const FACTOR_FONT = 16;

export function planRatioTable(picture: RatioTablePicture): RatioTablePlan {
  const labels = labelColumn(picture.labels, 160);
  const left = 16 + labels.column, columns = picture.columns.length;
  const columnWidth = (TAPE_WIDTH - 16 - left) / columns;
  const top = 50;
  const cells = picture.columns.map((column, index) => column.cells.map((_, quantity) => ({ x: left + index * columnWidth, y: top + quantity * RATIO_ROW, width: columnWidth, height: RATIO_ROW })));
  const texts = picture.columns.flatMap((column) => column.cells.map((cell) => cellText(cell.value)));
  const fontSize = Math.max(11, Math.min(22, ...texts.map((text) => (columnWidth - 10) / Math.max(1e-9, tapeTextWidth(text, 1)))));
  const arcs = picture.columns.slice(1).map((_, index) => ({ from: left + (index + 0.5) * columnWidth, to: left + (index + 1.5) * columnWidth }));
  const placed = spreadLabels(arcs.map((arc, index) => ({ x: (arc.from + arc.to) / 2, width: tapeTextWidth(picture.factors[index] ?? "", FACTOR_FONT) })), left, TAPE_WIDTH - 8, FACTOR_FONT);
  const factors = arcs.map((arc, index) => ({ ...arc, y: top - 4, textX: placed.at[index]! }));
  return { picture: "ratio_table", layout: "table", width: TAPE_WIDTH, height: top + picture.labels.length * RATIO_ROW + 12, labelsRight: left - 10, labels, cells, fontSize, factors };
}

/**
 * Labels on one row, each wanted at its own x: placed there when there is room, else spread apart just enough, in
 * order, within `[low, high]`; when the row cannot hold them all at `font`, the font is made smaller (at least 10).
 * Returns each label's middle and the font.
 */
export function spreadLabels(labels: ReadonlyArray<{ x: number; width: number }>, low: number, high: number, font: number, gap = 8): { at: number[]; font: number } {
  const needed = labels.reduce((sum, label) => sum + label.width + gap, 0);
  const scale = needed > high - low ? Math.max(10 / font, (high - low) / needed) : 1;
  const widths = labels.map((label) => label.width * scale);
  const order = labels.map((_, index) => index).sort((a, b) => labels[a]!.x - labels[b]!.x || a - b);
  const at = labels.map((label) => label.x);
  let previous: number | undefined;
  for (const index of order) {
    at[index] = Math.max(at[index]!, low + widths[index]! / 2);
    if (previous !== undefined) at[index] = Math.max(at[index]!, at[previous]! + (widths[previous]! + widths[index]!) / 2 + gap * scale);
    previous = index;
  }
  let next: number | undefined;
  for (const index of [...order].reverse()) {
    at[index] = Math.min(at[index]!, high - widths[index]! / 2);
    if (next !== undefined) at[index] = Math.min(at[index]!, at[next]! - (widths[next]! + widths[index]!) / 2 - gap * scale);
    next = index;
  }
  return { at, font: font * scale };
}

// --- Double number line ---

export interface RatioLineTick {
  /** The column it marks (−1: the 0 at the start). */
  column: number;
  x: number;
  /** Where its numbers are written: at the tick, or spread aside and joined to it when the ticks are close. */
  labelX: number;
  /** Another tick at the same place with the same numbers has them written already. */
  repeat: boolean;
  /**
   * Each line's number given by the lesson (drawn as known), not worked out: given if any column at this place with
   * these numbers gives it, since a repeat's numbers are written once (0036 amendment 1: columns given on either line).
   */
  known: [boolean, boolean];
}

export interface RatioLinePlan {
  picture: "ratio_table";
  layout: "double_number_line";
  width: number;
  height: number;
  labelsRight: number;
  labels: TapeLabels;
  /** The two lines: from their 0 to their arrow. */
  lines: [{ x1: number; x2: number; y: number }, { x1: number; x2: number; y: number }];
  ticks: RatioLineTick[];
  /** Where the numbers are written, above the first line and below the second. */
  top: number;
  bottom: number;
  fontSize: number;
  factors: RatioFactorArc[];
  /** Some numbers are written aside from their ticks (a settle record when the lesson's numbers need it). */
  spread: boolean;
}

const LINE_FONT = 17;

export function planRatioLine(picture: RatioTablePicture): RatioLinePlan {
  const labels = labelColumn(picture.labels, 150);
  const left = 16 + labels.column + 10, right = TAPE_WIDTH - 30, track = right - left - 12;
  const drawn = picture.columns.slice(0, picture.shown + 1);
  const firsts = drawn.map((column) => column.cells[0]!.value ?? 0);
  // The lesson's largest first quantity at 90% of the line; a learner's larger one is drawn to fit.
  const span = Math.max(picture.span / 0.9, ...firsts, 1e-9);
  const y1 = 96, y2 = 160;
  const marks = [
    { column: -1, x: left, texts: ["0", "0"], known: [true, true] },
    ...drawn.map((column, index) => ({ column: index, x: left + ((column.cells[0]!.value ?? 0) / span) * track, texts: column.cells.map((cell) => cellText(cell.value)), known: column.cells.map((cell) => !cell.unknown) })),
  ];
  const same = (a: (typeof marks)[number], b: (typeof marks)[number]) => Math.abs(a.x - b.x) < 0.5 && a.texts.join("|") === b.texts.join("|");
  // A tick at another's place with the same numbers is not written twice.
  const repeat = marks.map((mark, index) => marks.slice(0, index).some((other) => same(other, mark)));
  const written = marks.map((_, index) => index).filter((index) => !repeat[index]);
  const placed = spreadLabels(written.map((index) => ({ x: marks[index]!.x, width: Math.max(...marks[index]!.texts.map((text) => tapeTextWidth(text, LINE_FONT))) })), left - 12, right + 8, LINE_FONT);
  const labelX = marks.map((mark) => mark.x);
  written.forEach((index, place) => { labelX[index] = placed.at[place]!; });
  // A repeat's numbers are its first's.
  marks.forEach((mark, index) => { if (repeat[index]) labelX[index] = labelX[marks.findIndex((other) => same(other, mark))]!; });
  const knownAt = (mark: (typeof marks)[number]): [boolean, boolean] => {
    const all = marks.filter((other) => same(other, mark));
    return [all.some((other) => other.known[0] === true), all.some((other) => other.known[1] === true)];
  };
  const ticks: RatioLineTick[] = marks.map((mark, index) => ({ column: mark.column, x: mark.x, labelX: labelX[index]!, repeat: repeat[index]!, known: knownAt(mark) }));
  const arcs = drawn.slice(1).map((_, index) => ({ from: ticks[index + 1]!.x, to: ticks[index + 2]!.x }));
  const factorPlaces = spreadLabels(arcs.map((arc, index) => ({ x: (arc.from + arc.to) / 2, width: tapeTextWidth(picture.factors[index] ?? "", FACTOR_FONT) })), left - 12, right + 8, FACTOR_FONT);
  return {
    picture: "ratio_table", layout: "double_number_line", width: TAPE_WIDTH, height: y2 + 46, labelsRight: left - 14, labels,
    lines: [{ x1: left, x2: right, y: y1 }, { x1: left, x2: right, y: y2 }], ticks,
    top: y1 - 30, bottom: y2 + 30, fontSize: placed.font,
    factors: arcs.map((arc, index) => ({ ...arc, y: y1 - 48, textX: factorPlaces.at[index]! })),
    spread: ticks.some((tick) => !tick.repeat && Math.abs(tick.labelX - tick.x) > 0.5),
  };
}

/** The double number line's numbers, as the plan writes them: whether any are spread aside (a settle record). */
export function planRatioLineLabels(picture: RatioTablePicture): { spread: boolean } {
  return { spread: planRatioLine(picture).spread };
}

export type TapePlan = PartWholeBarPlan | CompareBarsPlan | UnitBarsPlan | RatioTablePlan | RatioLinePlan;
