/**
 * Where the venn card (decision 0043 §3) puts everything, in the picture's own units: pure, so the board sizes a card
 * and the tests check a picture without a browser. The card's size and every place an item can be drawn come only
 * from what the lesson fixes: the view, the loops' layout, the sets' labels, the items (labels, shapes, regions) and
 * the question's asked items. The learner's `placed` and `labels` and the answer switch only choose which of an item's
 * two places (its spot in its region, its slot in the waiting row) is drawn and whether a label reads ?, so they never
 * reach this plan's sizes. Every text is planned at the readable size or larger (VENN_MIN_TEXT_SIZE, 14): a region whose
 * items do not fit at it shows a count instead, its items listed under the picture (0043 §17.8 (a)); a longer label is
 * squeezed, never drawn smaller.
 */
import type { VennLayout, VennPicture } from "./venn-component.js";

export const VENN_WIDTH = 560;
const MARGIN = 10;
const INNER = VENN_WIDTH - 2 * MARGIN;

export interface VennBox { x: number; y: number; width: number; height: number }
export interface VennLoop { set: number; cx: number; cy: number; r: number }
/** A text placed by its middle, at a size, squeezed to `width` when it is wider (`squeeze`). */
export interface VennText { x: number; y: number; size: number; width: number; squeeze: boolean }
/**
 * An item's chip: its box and its text's size (a shape item: the shape drawn at the chip's left). `lines`: a word item
 * written on two lines (split at a space) to fit a crowded region.
 */
export interface VennChip extends VennBox { size: number; squeeze: boolean; lines?: [string, string] }
/** A region whose items do not all fit at the readable size (0043 §17.8 (a)): a count in it, its items listed. */
export interface VennCrowded { region: number; items: number }
/**
 * A crowded region as drawn: its count chip in the region (room for all its items' count, and a word), and its row of
 * the list under the picture: the region's words on a line (`heading`, placed by its left end), then each item (by place
 * in the list) at its own place, room kept for all of them. Only the items placed are written, so the learner never
 * moves anything.
 */
export interface VennList { region: number; count: VennChip; heading: VennText; entries: VennEntry[] }
/** An item in the list: its text, and a shape item's figure at its left (`icon`). */
export type VennEntry = VennText & { item: number; icon?: VennBox };

export interface VennPlan {
  picture: "venn";
  width: number;
  height: number;
  /** The universal rectangle (loops) or the table's outline (carroll). */
  universe: VennBox;
  loops: VennLoop[];
  /** Each set's label, by set place. */
  setLabels: VennText[];
  /** Carroll: the table's cells by region code, its header cells (columns, then rows) and its lines. */
  cells?: Array<{ region: number; box: VennBox; empty: boolean }>;
  heads?: Array<{ set: number; inside: boolean; box: VennBox; text: VennText }>;
  /** Regions too crowded for their items at the readable size (loops only; a Carroll cell grows instead). */
  crowded: VennCrowded[];
  /** Each crowded region's count and list row, in region order; the list's box under the picture (none: no height). */
  lists: VennList[];
  list: VennBox;
  /**
   * Each item at its spot in its region (its region's size; an item of a crowded region: the region's count chip), and
   * in its slot in the waiting row (the normal size).
   */
  spots: VennChip[];
  slots: VennChip[];
  /** The waiting row (its caption above the chips): under the picture, or at its right (three loops, when it fits). */
  tray: VennBox;
  caption: VennText;
  /** place: one line per asked item, in order. */
  answers: VennText[];
}

// --- Text sizes ---

/**
 * A character's width as a share of the font size, for the card's semibold sans-serif: CJK full; wide letters (m, w,
 * M, W) about 0.95; narrow ones (i, l, I, punctuation) about 0.35; digits 0.6; other capitals 0.76, other small letters
 * 0.6. A little over the real widths, so a text estimated to fit does fit.
 */
function charShare(char: string): number {
  if (/[\u2e80-\u9fff\uff00-\uffef]/u.test(char)) return 1;
  if (/[mwMW@%]/u.test(char)) return 0.98;
  if (/[iljI.,:;'!|]/u.test(char)) return 0.36;
  if (/[ftr ()\-]/u.test(char)) return 0.44;
  if (/[0-9]/u.test(char)) return 0.62;
  if (/[A-Z]/u.test(char)) return 0.78;
  return 0.62;
}
export function vennTextWidth(text: string, size: number): number {
  let share = 0;
  for (const char of text) share += charShare(char);
  return share * size;
}

/** A text's size to fit `width`: `size`, smaller down to `min`, then squeezed (never cut, never below `min`). */
function fitText(text: string, width: number, size: number, min: number): { size: number; squeeze: boolean } {
  const natural = vennTextWidth(text, size);
  if (natural <= width) return { size, squeeze: false };
  const fitted = Math.floor(((size * width) / natural) * 10) / 10;
  return fitted >= min ? { size: fitted, squeeze: false } : { size: min, squeeze: true };
}

// --- Chips ---

export const VENN_TEXT_SIZE = 15;
/**
 * The smallest text the card writes (0043 §17.5, §17.8: the owner's 2026-12-13 choice (a)): the board draws a tall card
 * at about 340 / its height on a 1366-wide screen, so 14 units on a card about 370 high read at 12.8 px. A region whose
 * items do not fit at it is drawn as a count, its items listed under the picture.
 */
export const VENN_MIN_TEXT_SIZE = 14;
/** The sizes a region's chips are tried at, largest first, the same for every item of the region. */
const VENN_SIZES = [VENN_TEXT_SIZE, VENN_MIN_TEXT_SIZE];
const FLOOR = VENN_MIN_TEXT_SIZE;
/** A chip is at most this many times its text size wide (168 at 15): a long label is drawn smaller in a small region. */
const CHIP_SHARE = 11.2;
const PAD = 7;
const chipHeight = (size: number) => Math.round(size * 1.75);
const iconSize = (size: number) => chipHeight(size) - 6;

interface ChipShape { width: number; height: number; size: number; squeeze: boolean; lines?: [string, string] }

/** A label split at the space nearest its middle, or undefined when it has no space inside it. */
function splitLabel(label: string): [string, string] | undefined {
  const text = label.trim();
  let best = -1;
  for (let at = 1; at < text.length - 1; at += 1) if (text[at] === " " && (best < 0 || Math.abs(at - text.length / 2) < Math.abs(best - text.length / 2))) best = at;
  return best < 0 ? undefined : [text.slice(0, best).trim(), text.slice(best + 1).trim()];
}
const wrappable = (item: VennPicture["items"][number]) => splitLabel(item.label) !== undefined;

/**
 * An item's chip size at `size`: its label (and its shape at the left), at most CHIP_SHARE × size wide; `wrap`, a label
 * with a space written on two lines.
 */
function chipOf(item: VennPicture["items"][number], size: number, wrap = false): ChipShape {
  const icon = item.shape ? iconSize(size) + 4 : 0;
  const most = Math.round(CHIP_SHARE * size);
  const room = most - 2 * PAD - icon;
  const lines = wrap ? splitLabel(item.label) : undefined;
  if (lines) {
    const fitted = lines.map((line) => fitText(line, room, size, Math.min(FLOOR, size)));
    const text = { size: Math.min(fitted[0]!.size, fitted[1]!.size), squeeze: fitted.some((each) => each.squeeze) };
    const widest = Math.max(...lines.map((line) => vennTextWidth(line, text.size)));
    return { width: Math.min(most, Math.ceil(2 * PAD + icon + Math.min(room, widest))), height: Math.round(size * 2.9), ...text, lines };
  }
  const text = fitText(item.label, room, size, Math.min(FLOOR, size));
  const width = Math.min(most, Math.ceil(2 * PAD + icon + Math.min(room, vennTextWidth(item.label, text.size))));
  return { width, height: chipHeight(size), ...text };
}

// --- The loops' layouts (a 540-wide box, or `width` wide; y from the universe's top) ---

/**
 * A loop's label: above or below the loop, moved `dx` from its centre, or at a place `x`, `y` in the box (beside the
 * loop, clear of every line); at most `room` wide (so labels never meet).
 */
type LabelPlace = { at: "above" | "below"; dx: number; room: number } | { at: "at"; x: number; y: number; room: number };
/**
 * A layout: its box's height, and its width when narrower than the card (the waiting row may then stand at its right,
 * 0043 §17.5); the circles and their labels in the box.
 */
interface Geometry { height: number; width?: number; circles: Array<{ cx: number; cy: number; r: number }>; labels: LabelPlace[] }

const T3 = Math.sqrt(3);
const above = (dx: number, room: number): LabelPlace => ({ at: "above", dx, room });
const GEOMETRY: Record<VennLayout, Geometry> = {
  one: { height: 262, circles: [{ cx: 220, cy: 140, r: 108 }], labels: [above(0, 200)] },
  // The overlap 130 wide: a shape item's chip ("rectangle" with its figure) fits it at 15.
  two: { height: 296, circles: [{ cx: 210, cy: 158, r: 125 }, { cx: 330, cy: 158, r: 125 }], labels: [above(-55, 210), above(55, 210)] },
  two_nested: { height: 340, circles: [{ cx: 215, cy: 178, r: 150 }, { cx: 265, cy: 190, r: 85 }], labels: [above(0, 240), above(0, 150)] },
  // 380 wide and 355 high (0043 §17.5), the waiting row at its right: the centres a little nearer than the radius, so a
  // pair's own region holds three or four numbers at 15 (1 to 20 in even, multiples of 3 and of 5 all at 15); the lower
  // loop's label at its lower right, clear of its line.
  three: {
    height: 355, width: 380, circles: [{ cx: 138, cy: 145, r: 113 }, { cx: 242, cy: 145, r: 113 }, { cx: 190, cy: 145 + 52 * T3, r: 113 }],
    labels: [above(-50, 170), above(50, 170), { at: "at", x: 317, y: 341, room: 112 }],
  },
  three_pair: { height: 340, circles: [{ cx: 195, cy: 178, r: 150 }, { cx: 225, cy: 188, r: 75 }, { cx: 385, cy: 188, r: 125 }], labels: [above(-20, 220), above(0, 120), above(30, 190)] },
  // The big loop 380 across: 392 wide, the waiting row at the right when it fits (0043 §17.5).
  three_chain: { height: 418, width: 392, circles: [{ cx: 196, cy: 218, r: 190 }, { cx: 226, cy: 230, r: 135 }, { cx: 252, cy: 240, r: 82 }], labels: [above(0, 280), above(0, 200), above(0, 130)] },
  three_two_in_one: { height: 418, width: 392, circles: [{ cx: 196, cy: 218, r: 190 }, { cx: 136, cy: 236, r: 100 }, { cx: 256, cy: 236, r: 100 }], labels: [above(0, 280), above(-22, 110), above(22, 110)] },
  three_one_in_two: { height: 340, circles: [{ cx: 190, cy: 178, r: 150 }, { cx: 350, cy: 178, r: 150 }, { cx: 270, cy: 188, r: 60 }], labels: [above(-50, 210), above(50, 210), above(0, 110)] },
};
/** The layouts' circles and heights, for the tests. */
export const VENN_GEOMETRY: Readonly<Record<VennLayout, Geometry>> = GEOMETRY;

const LABEL_SIZE = 16;
const LABEL_ROW = 24;
const EDGE = 5;
const STEP = 4;

const overlaps = (a: VennBox, b: VennBox, gap: number) => a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;

/** The region code at a point, or −1 too near a loop's line or the rectangle's edge. */
function codeAt(loops: readonly VennLoop[], universe: VennBox, x: number, y: number, edge: number): number {
  if (x < universe.x + edge || x > universe.x + universe.width - edge || y < universe.y + edge || y > universe.y + universe.height - edge) return -1;
  let code = 0;
  for (const loop of loops) {
    const d = Math.hypot(x - loop.cx, y - loop.cy);
    if (Math.abs(d - loop.r) < edge) return -1;
    if (d < loop.r) code |= 1 << loop.set;
  }
  return code;
}
/** How far a point is from every loop's line and the rectangle's edges. */
function depthAt(loops: readonly VennLoop[], universe: VennBox, x: number, y: number): number {
  let depth = Math.min(x - universe.x, universe.x + universe.width - x, y - universe.y, universe.y + universe.height - y);
  for (const loop of loops) depth = Math.min(depth, Math.abs(Math.hypot(x - loop.cx, y - loop.cy) - loop.r));
  return depth;
}
/** Whether a box lies wholly in one region: points along its edges and through it all have the code. */
function boxIn(loops: readonly VennLoop[], universe: VennBox, box: VennBox, code: number, edge = EDGE - 1): boolean {
  const xs = [0, 0.25, 0.5, 0.75, 1].map((t) => box.x + t * box.width);
  const ys = [0, 0.5, 1].map((t) => box.y + t * box.height);
  for (const x of xs) for (const y of ys) if (codeAt(loops, universe, x, y, edge) !== code) return false;
  return true;
}

interface Candidate { x: number; y: number; depth: number }

/** A chip's box at a point. */
const boxAt = (point: { x: number; y: number }, chip: ChipShape): VennBox => ({ x: point.x - chip.width / 2, y: point.y - chip.height / 2, width: chip.width, height: chip.height });
const spotOf = (box: VennBox, chip: ChipShape): VennChip => ({ ...box, size: chip.size, squeeze: chip.squeeze, ...(chip.lines ? { lines: chip.lines } : {}) });

/**
 * A crowded region's count chip at `size`: room for the most items the region holds and a word after it, whichever
 * language the board writes ("20 items" is the longer of "20 items" and "20 个").
 */
function countChip(count: number, size: number): ChipShape {
  const text = Math.max(vennTextWidth(`${count} items`, size), vennTextWidth(`${count} 个`, size));
  return { width: Math.ceil(2 * PAD + text), height: chipHeight(size), size, squeeze: false };
}

/**
 * Every item's spot in its region (§3), region by region: the deepest free place first, the widest chips first (ties by
 * place in the list), all of a region's items at one size: 15, else 14 (VENN_MIN_TEXT_SIZE), a word item on two lines
 * when one line does not fit at a size. A region whose items do not fit at 14 is crowded (0043 §17.8 (a)): one chip in
 * it for its count, at its deepest free place (15, else 14), and each of its items' spot is that chip; the plan lists
 * them under the picture. No item is ever dropped, and every chip is in its own region.
 */
function packLoops(picture: VennPicture, loops: VennLoop[], universe: VennBox, obstacles: VennBox[]): { spots: VennChip[]; counts: Array<{ region: number; chip: VennChip }> } {
  const regions = new Map<number, Candidate[]>();
  for (let y = universe.y + STEP; y < universe.y + universe.height; y += STEP) {
    for (let x = universe.x + STEP; x < universe.x + universe.width; x += STEP) {
      const code = codeAt(loops, universe, x, y, EDGE);
      if (code < 0) continue;
      let list = regions.get(code);
      if (!list) { list = []; regions.set(code, list); }
      list.push({ x, y, depth: depthAt(loops, universe, x, y) });
    }
  }
  for (const list of regions.values()) list.sort((a, b) => b.depth - a.depth || a.y - b.y || a.x - b.x);
  const spots: VennChip[] = new Array(picture.items.length);
  const codes = [...new Set(picture.items.map((item) => item.region))].sort((a, b) => a - b);
  const members = (code: number) => picture.items.flatMap((item, index) => (item.region === code ? [index] : []));
  const widestFirst = (indices: number[], chips: Map<number, ChipShape>) => [...indices].sort((a, b) => chips.get(b)!.width - chips.get(a)!.width || a - b);
  const failing: number[] = [];
  // Regions never meet (each chip keeps off every loop's line), so a region that fits needs only the labels kept clear.
  for (const code of codes) {
    const indices = members(code);
    const deepest = regions.get(code) ?? [];
    // The deepest place first; else from the region's bottom, or its top, up or down row by row (a narrow curved
    // region holds more in rows than around its middle).
    const orders = [deepest, [...deepest].sort((a, b) => b.y - a.y || b.depth - a.depth || a.x - b.x), [...deepest].sort((a, b) => a.y - b.y || b.depth - a.depth || a.x - b.x)];
    let fitted = false;
    for (const size of VENN_SIZES) {
      for (const [wrap, list] of [false, true].flatMap((wrap) => orders.map((list) => [wrap, list] as const))) {
        if (wrap && !indices.some((index) => wrappable(picture.items[index]!))) continue;
        const chips = new Map(indices.map((index) => [index, chipOf(picture.items[index]!, size, wrap)]));
        const placed: VennBox[] = [...obstacles];
        const found = new Map<number, VennBox>();
        for (const index of widestFirst(indices, chips)) {
          const chip = chips.get(index)!;
          const point = list.find((each) => { const box = boxAt(each, chip); return !placed.some((other) => overlaps(box, other, 3)) && boxIn(loops, universe, box, code); });
          if (!point) break;
          const box = boxAt(point, chip);
          placed.push(box);
          found.set(index, box);
        }
        if (found.size === indices.length) {
          for (const [index, box] of found) spots[index] = spotOf(box, chips.get(index)!);
          fitted = true;
          break;
        }
      }
      if (fitted) break;
    }
    if (!fitted) failing.push(code);
  }
  // The crowded regions last: a count chip at the deepest free place (else the deepest place: a region always has one).
  const counts: Array<{ region: number; chip: VennChip }> = [];
  const placed: VennBox[] = [...obstacles, ...spots.filter(Boolean)];
  for (const code of failing) {
    const indices = members(code);
    const list = regions.get(code) ?? [];
    let chip: VennChip | undefined;
    for (const size of VENN_SIZES) {
      const shape = countChip(indices.length, size);
      const point = list.find((each) => { const box = boxAt(each, shape); return !placed.some((other) => overlaps(box, other, 3)) && boxIn(loops, universe, box, code); });
      if (point) { chip = spotOf(boxAt(point, shape), shape); break; }
    }
    if (!chip) {
      const shape = countChip(indices.length, FLOOR);
      chip = spotOf(boxAt(list[0] ?? { x: universe.x + universe.width / 2, y: universe.y + universe.height / 2 }, shape), shape);
    }
    placed.push(chip);
    counts.push({ region: code, chip });
    for (const index of indices) spots[index] = chip;
  }
  return { spots, counts };
}

/**
 * Chips in rows from the top left of `box`, in the order given, `gap` apart (rows `rowGap` apart); rows grow down. Returns
 * each chip's box and the height used.
 */
function flow(chips: ReadonlyArray<{ width: number; height: number }>, box: VennBox, gap = 6, rowGap = gap): { boxes: VennBox[]; height: number } {
  const boxes: VennBox[] = [];
  let x = box.x, y = box.y, row = 0;
  for (const chip of chips) {
    if (x > box.x && x + chip.width > box.x + box.width) { x = box.x; y += row + rowGap; row = 0; }
    boxes.push({ x, y, width: chip.width, height: chip.height });
    x += chip.width + gap;
    row = Math.max(row, chip.height);
  }
  return { boxes, height: chips.length ? y + row - box.y : 0 };
}

// --- The plan ---

const memo = new Map<string, VennPlan>();
/** What the plan reads: the lesson's values only (never placed, labels, reveal or hidden). */
const planKey = (picture: VennPicture) => JSON.stringify([
  picture.view, picture.layout, picture.roles, picture.question, picture.sets.map((set) => set.label), picture.inside,
  picture.items.map((item) => [item.label, item.shape ?? "", item.region]), picture.answers,
]);

export function planVenn(picture: VennPicture): VennPlan {
  const key = planKey(picture);
  const known = memo.get(key);
  if (known) return known;
  const plan = picture.view === "carroll" ? planCarroll(picture) : planLoops(picture);
  if (memo.size > 200) memo.clear();
  memo.set(key, plan);
  return plan;
}

const TOP = 8;

const SIDE_GAP = 10;

/**
 * The waiting row at the loops' right (0043 §17.5): when the layout's box is narrower than the card and every item's
 * slot fits a column beside it, as high as the box. Read from the items' labels only.
 */
function sideTray(picture: VennPicture, boxWidth: number, height: number): VennBox | undefined {
  const width = INNER - boxWidth - SIDE_GAP;
  if (width <= 0) return undefined;
  const chips = picture.items.map((item) => chipOf(item, VENN_TEXT_SIZE));
  if (chips.some((chip) => chip.width > width - 16)) return undefined;
  const used = CAPTION + 4 + flow(chips, { x: 0, y: 0, width: width - 16, height: 0 }).height + 8;
  return used <= height ? { x: MARGIN + boxWidth + SIDE_GAP, y: TOP, width, height } : undefined;
}

function planLoops(picture: VennPicture): VennPlan {
  const geometry = GEOMETRY[picture.layout] ?? GEOMETRY.one;
  const boxWidth = Math.min(INNER, geometry.width ?? INNER);
  // A narrower layout with the waiting row under it is drawn in the middle of the full-width rectangle.
  const side = boxWidth < INNER ? sideTray(picture, boxWidth, geometry.height) : undefined;
  const shift = side ? 0 : (INNER - boxWidth) / 2;
  const universe: VennBox = { x: MARGIN, y: TOP, width: side ? boxWidth : INNER, height: geometry.height };
  const loops: VennLoop[] = geometry.circles.map((circle, role) => ({ set: picture.roles[role] ?? role, cx: universe.x + shift + circle.cx, cy: universe.y + circle.cy, r: circle.r }));
  // Each label above (or below, or beside) its loop, as wide as its room allows, inside the rectangle.
  const setLabels: VennText[] = new Array(picture.sets.length);
  const obstacles: VennBox[] = [];
  loops.forEach((loop, role) => {
    const set = picture.sets[loop.set];
    if (!set) return;
    const place = geometry.labels[role] ?? above(0, 1.6 * loop.r);
    const y = place.at === "at" ? universe.y + place.y
      : place.at === "below" ? Math.min(universe.y + universe.height - LABEL_ROW / 2 - 2, loop.cy + loop.r + LABEL_ROW / 2 + 2) : loop.cy - loop.r - LABEL_ROW / 2 - 1;
    const room = Math.min(place.room, universe.width - 12);
    const fitted = fitText(set.label, room, LABEL_SIZE, FLOOR);
    const width = Math.min(room, vennTextWidth(set.label, fitted.size));
    const want = place.at === "at" ? universe.x + shift + place.x : loop.cx + place.dx;
    const x = Math.min(universe.x + universe.width - width / 2 - 6, Math.max(universe.x + width / 2 + 6, want));
    setLabels[loop.set] = { x, y, size: fitted.size, width, squeeze: fitted.squeeze };
    obstacles.push({ x: x - width / 2 - 2, y: y - LABEL_ROW / 2, width: width + 4, height: LABEL_ROW });
  });
  const { spots, counts } = packLoops(picture, loops, universe, obstacles);
  const crowded = counts.map(({ region }) => ({ region, items: picture.items.filter((item) => item.region === region).length }));
  const rest = afterBody(picture, universe.y + universe.height, counts, side);
  return { picture: "venn", width: VENN_WIDTH, universe, loops, setLabels, crowded, spots, ...rest };
}

const HEAD = 34;
const ROW_HEAD = 150;
const CELL_PAD = 8;
const CELL_MIN = 64;

function planCarroll(picture: VennPicture): VennPlan {
  const two = picture.sets.length >= 2;
  const size = VENN_TEXT_SIZE;
  const chips = picture.items.map((item) => chipOf(item, size));
  const left = MARGIN + (two ? ROW_HEAD : 0);
  const column = (VENN_WIDTH - MARGIN - left) / 2;
  // Columns: in the first set, not in it; rows (two sets): in the second, not in it.
  const columnOf = (code: number) => (code & 1 ? 0 : 1);
  const rowOf = (code: number) => (two && !(code & 2) ? 1 : 0);
  const rows = two ? 2 : 1;
  const inCell = (row: number, col: number) => picture.items.map((item, index) => ({ item, index })).filter(({ item }) => rowOf(item.region) === row && columnOf(item.region) === col);
  const heights: number[] = [];
  for (let row = 0; row < rows; row += 1) {
    let tallest = CELL_MIN;
    for (let col = 0; col < 2; col += 1) {
      const list = inCell(row, col);
      const used = flow(list.map(({ index }) => chips[index]!), { x: 0, y: 0, width: column - 2 * CELL_PAD, height: 0 }).height;
      tallest = Math.max(tallest, used + 2 * CELL_PAD);
    }
    heights.push(tallest);
  }
  const universe: VennBox = { x: MARGIN, y: TOP, width: INNER, height: HEAD + heights.reduce((sum, h) => sum + h, 0) };
  const cells: NonNullable<VennPlan["cells"]> = [];
  const spots: VennChip[] = new Array(picture.items.length);
  let y = universe.y + HEAD;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < 2; col += 1) {
      const code = (col === 0 ? 1 : 0) | (two && row === 0 ? 2 : 0);
      const box = { x: left + col * column, y, width: column, height: heights[row]! };
      const empty = picture.inside.some(([inner, outer]) => Boolean(code & (1 << inner)) && !(code & (1 << outer)));
      cells.push({ region: code, box, empty });
      const list = inCell(row, col);
      const placed = flow(list.map(({ index }) => chips[index]!), { x: box.x + CELL_PAD, y: box.y + CELL_PAD, width: column - 2 * CELL_PAD, height: 0 });
      list.forEach(({ index }, at) => { spots[index] = { ...placed.boxes[at]!, size: chips[index]!.size, squeeze: chips[index]!.squeeze }; });
    }
    y += heights[row]!;
  }
  const heads: NonNullable<VennPlan["heads"]> = [];
  const head = (set: number, inside: boolean, box: VennBox) => {
    const label = picture.sets[set]?.label ?? "";
    // "Not …" is written by the view; room for it is kept whatever the language (about 4 more characters).
    const room = box.width - 12;
    const fitted = fitText(inside ? label : `${label}    `, room, LABEL_SIZE, FLOOR);
    heads.push({ set, inside, box, text: { x: box.x + box.width / 2, y: box.y + box.height / 2, size: fitted.size, width: Math.min(room, vennTextWidth(inside ? label : `${label}    `, fitted.size)), squeeze: fitted.squeeze } });
  };
  head(0, true, { x: left, y: universe.y, width: column, height: HEAD });
  head(0, false, { x: left + column, y: universe.y, width: column, height: HEAD });
  if (two) {
    head(1, true, { x: MARGIN, y: universe.y + HEAD, width: ROW_HEAD, height: heights[0]! });
    head(1, false, { x: MARGIN, y: universe.y + HEAD + heights[0]!, width: ROW_HEAD, height: heights[1]! });
  }
  const setLabels = picture.sets.map((_set, k) => heads.find((each) => each.set === k && each.inside)!.text);
  const rest = afterBody(picture, universe.y + universe.height, []);
  return { picture: "venn", width: VENN_WIDTH, universe, loops: [], setLabels, cells, heads, crowded: [], spots, ...rest };
}

const CAPTION = 18;
const ANSWER_ROW = 24;
/** The list under the picture: a crowded region's words, then its items (one gap of a letter's width apart). */
const HEADING_SIZE = FLOOR;
const LIST_SIZE = VENN_TEXT_SIZE;
const LIST_ROW = 20;
const LIST_GAP = 14;
const LIST_ICON = 16;

/**
 * Under the body: the list of each crowded region's items (0043 §17.8 (a)), the waiting row (every item's slot, in
 * order; or at the loops' right, `side`) and place's answer lines, then the card's height. The list keeps room for every
 * item of each crowded region (the lesson's), whichever are placed; its words line is written in the board's language
 * and squeezed to the line when longer.
 */
function afterBody(picture: VennPicture, bottom: number, counts: ReadonlyArray<{ region: number; chip: VennChip }>, side?: VennBox): Pick<VennPlan, "height" | "lists" | "list" | "slots" | "tray" | "caption" | "answers"> {
  const left = MARGIN + 8, width = INNER - 16;
  let y = bottom + (counts.length ? 6 : 0);
  const listTop = y;
  const lists: VennList[] = counts.map(({ region, chip }) => {
    const heading: VennText = { x: left, y: y + LIST_ROW / 2, size: HEADING_SIZE, width, squeeze: false };
    y += LIST_ROW;
    // An entry's text at most as wide as in a chip (a longer label squeezed, as in its chip); a shape item's figure first.
    const most = Math.round(CHIP_SHARE * LIST_SIZE) - 2 * PAD;
    const members = picture.items.flatMap((item, index) => (item.region === region ? [index] : []));
    const icon = (index: number) => (picture.items[index]!.shape ? LIST_ICON + 4 : 0);
    const text = (index: number) => Math.min(most, vennTextWidth(picture.items[index]!.label, LIST_SIZE));
    const placed = flow(members.map((index) => ({ width: icon(index) + text(index), height: LIST_ROW })), { x: left, y, width, height: 0 }, LIST_GAP, 0);
    const entries = members.map((item, at): VennEntry => {
      const box = placed.boxes[at]!;
      const shift = icon(item);
      return {
        item, x: box.x + shift + text(item) / 2, y: box.y + LIST_ROW / 2, size: LIST_SIZE, width: text(item), squeeze: text(item) < vennTextWidth(picture.items[item]!.label, LIST_SIZE),
        ...(shift ? { icon: { x: box.x, y: box.y + (LIST_ROW - LIST_ICON) / 2, width: LIST_ICON, height: LIST_ICON } } : {}),
      };
    });
    y += placed.height + 4;
    return { region, count: chip, heading, entries };
  });
  const list: VennBox = { x: MARGIN, y: listTop, width: INNER, height: y - listTop };
  const chips = picture.items.map((item) => chipOf(item, VENN_TEXT_SIZE));
  const top = side ? side.y : y + 10;
  const tray: VennBox = side ?? { x: MARGIN, y: top, width: INNER, height: 0 };
  const inner: VennBox = { x: tray.x + 8, y: top + CAPTION + 4, width: tray.width - 16, height: 0 };
  const placed = flow(chips, inner);
  if (!side) tray.height = CAPTION + 4 + placed.height + 8;
  const slots = placed.boxes.map((box, index) => ({ ...box, size: chips[index]!.size, squeeze: chips[index]!.squeeze }));
  const caption: VennText = { x: tray.x + 8, y: top + CAPTION / 2 + 2, size: FLOOR, width: tray.width - 16, squeeze: false };
  // Under the waiting row (or the list, or the loops, when the row is at their right): place's answer lines.
  if (!side) y = tray.y + tray.height;
  if (picture.answers.length) y += 6;
  const answers: VennText[] = picture.answers.map(() => {
    const line = { x: VENN_WIDTH / 2, y: y + ANSWER_ROW / 2, size: 16, width: INNER, squeeze: false };
    y += ANSWER_ROW;
    return line;
  });
  return { height: y + (side ? 8 : 6 + (picture.answers.length ? 0 : 6)), lists, list, slots, tray, caption, answers };
}
