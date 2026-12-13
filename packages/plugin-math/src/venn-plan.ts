/**
 * Where the venn card (decision 0043 §3) puts everything, in the picture's own units: pure, so the board sizes a card
 * and the tests check a picture without a browser. The card's size and every place an item can be drawn come only
 * from what the lesson fixes: the view, the loops' layout, the sets' labels, the items (labels, shapes, regions) and
 * the question's asked items. The learner's `placed` and `labels` and the answer switch only choose which of an item's
 * two places (its spot in its region, its slot in the waiting row) is drawn and whether a label reads ?, so they never
 * reach this plan's sizes.
 */
import type { VennLayout, VennPicture } from "./venn-component.js";

export const VENN_WIDTH = 560;
const MARGIN = 10;
const INNER = VENN_WIDTH - 2 * MARGIN;

export interface VennBox { x: number; y: number; width: number; height: number }
export interface VennLoop { set: number; cx: number; cy: number; r: number }
/** A text placed by its middle, at a size, squeezed to `width` when it is wider (`squeeze`). */
export interface VennText { x: number; y: number; size: number; width: number; squeeze: boolean }
/** An item's chip: its box and its text's size (a shape item: the shape drawn at the chip's left). */
export interface VennChip extends VennBox { size: number; squeeze: boolean }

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
  /** Each item at its spot in its region, and in its slot in the waiting row (same size). */
  spots: VennChip[];
  slots: VennChip[];
  /** The waiting row (its caption above the chips). */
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

/** A text's size to fit `width`: `size`, smaller down to `min`, then squeezed (never cut). */
function fitText(text: string, width: number, size: number, min: number): { size: number; squeeze: boolean } {
  const natural = vennTextWidth(text, size);
  if (natural <= width) return { size, squeeze: false };
  const fitted = Math.floor(((size * width) / natural) * 10) / 10;
  return fitted >= min ? { size: fitted, squeeze: false } : { size: min, squeeze: true };
}

// --- Chips ---

export const VENN_TEXT_SIZE = 15;
/** The sizes the loops' chips are tried at, largest first. */
const VENN_SIZES = [VENN_TEXT_SIZE, 13, 11, 10];
/** A chip is at most this many times its text size wide (168 at 15): a long label is drawn smaller in a small region. */
const CHIP_SHARE = 11.2;
const PAD = 7;
const chipHeight = (size: number) => Math.round(size * 1.75);
const iconSize = (size: number) => chipHeight(size) - 6;

/** An item's chip size at `size`: its label (and its shape at the left), at most CHIP_SHARE × size wide. */
function chipOf(item: VennPicture["items"][number], size: number): { width: number; height: number; size: number; squeeze: boolean } {
  const height = chipHeight(size);
  const icon = item.shape ? iconSize(size) + 4 : 0;
  const most = Math.round(CHIP_SHARE * size);
  const room = most - 2 * PAD - icon;
  const text = fitText(item.label, room, size, Math.min(10, size));
  const width = Math.min(most, Math.ceil(2 * PAD + icon + Math.min(room, vennTextWidth(item.label, text.size))));
  return { width, height, ...text };
}

// --- The loops' layouts (a 540-wide box; y from the universe's top) ---

/** A loop's label: above or below the loop, moved `dx` from its centre, at most `room` wide (so labels never meet). */
interface LabelPlace { at: "above" | "below"; dx: number; room: number }
interface Geometry { height: number; circles: Array<{ cx: number; cy: number; r: number }>; labels: LabelPlace[] }

const T3 = Math.sqrt(3);
const above = (dx: number, room: number): LabelPlace => ({ at: "above", dx, room });
const GEOMETRY: Record<VennLayout, Geometry> = {
  one: { height: 262, circles: [{ cx: 220, cy: 140, r: 108 }], labels: [above(0, 200)] },
  two: { height: 296, circles: [{ cx: 200, cy: 158, r: 125 }, { cx: 340, cy: 158, r: 125 }], labels: [above(-45, 210), above(45, 210)] },
  two_nested: { height: 340, circles: [{ cx: 215, cy: 178, r: 150 }, { cx: 265, cy: 190, r: 85 }], labels: [above(0, 240), above(0, 150)] },
  three: {
    height: 422, circles: [{ cx: 202, cy: 150, r: 120 }, { cx: 338, cy: 150, r: 120 }, { cx: 270, cy: 150 + (136 * T3) / 2, r: 120 }],
    labels: [above(-50, 200), above(50, 200), { at: "below", dx: 0, room: 220 }],
  },
  three_pair: { height: 340, circles: [{ cx: 195, cy: 178, r: 150 }, { cx: 225, cy: 188, r: 75 }, { cx: 385, cy: 188, r: 125 }], labels: [above(-20, 220), above(0, 120), above(30, 190)] },
  three_chain: { height: 418, circles: [{ cx: 250, cy: 218, r: 190 }, { cx: 280, cy: 230, r: 135 }, { cx: 306, cy: 240, r: 82 }], labels: [above(0, 280), above(0, 200), above(0, 130)] },
  three_two_in_one: { height: 418, circles: [{ cx: 270, cy: 218, r: 190 }, { cx: 210, cy: 236, r: 100 }, { cx: 330, cy: 236, r: 100 }], labels: [above(0, 280), above(-22, 110), above(22, 110)] },
  three_one_in_two: { height: 340, circles: [{ cx: 190, cy: 178, r: 150 }, { cx: 350, cy: 178, r: 150 }, { cx: 270, cy: 188, r: 60 }], labels: [above(-50, 210), above(50, 210), above(0, 110)] },
};
/** The layouts' circles and heights, for the tests. */
export const VENN_GEOMETRY: Readonly<Record<VennLayout, Geometry>> = GEOMETRY;

const LABEL_SIZE = 16;
const LABEL_ROW = 24;
const EDGE = 5;
const STEP = 4;

interface Placed { box: VennBox }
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
function boxIn(loops: readonly VennLoop[], universe: VennBox, box: VennBox, code: number): boolean {
  const xs = [0, 0.25, 0.5, 0.75, 1].map((t) => box.x + t * box.width);
  const ys = [0, 0.5, 1].map((t) => box.y + t * box.height);
  for (const x of xs) for (const y of ys) if (codeAt(loops, universe, x, y, EDGE - 1) !== code) return false;
  return true;
}

interface Candidate { x: number; y: number; depth: number }

/**
 * Every item's spot in its region: the deepest free place first, the widest chips first (ties by place in the list).
 * Tried at 15, 13, 11 and 10; at 10 an item that still has no free place goes where it overlaps least, so every item is
 * always drawn in its own region.
 */
function packLoops(picture: VennPicture, loops: VennLoop[], universe: VennBox, obstacles: VennBox[]): { spots: VennChip[]; size: number } {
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
  const order = picture.items.map((_item, index) => index);
  let last: { spots: VennChip[]; size: number } | undefined;
  for (const size of VENN_SIZES) {
    const chips = picture.items.map((item) => chipOf(item, size));
    const sorted = [...order].sort((a, b) => chips[b]!.width - chips[a]!.width || a - b);
    const placed: Placed[] = obstacles.map((box) => ({ box }));
    const spots: VennChip[] = new Array(picture.items.length);
    let fits = true;
    for (const index of sorted) {
      const chip = chips[index]!;
      const code = picture.items[index]!.region;
      const list = regions.get(code) ?? [];
      let spot: VennBox | undefined;
      for (const point of list) {
        const box = { x: point.x - chip.width / 2, y: point.y - chip.height / 2, width: chip.width, height: chip.height };
        if (placed.some((other) => overlaps(box, other.box, 3))) continue;
        if (!boxIn(loops, universe, box, code)) continue;
        spot = box;
        break;
      }
      if (!spot) {
        fits = false;
        // The least overlap with what is placed, centred in the region (or the rectangle, for a region with no room).
        let best: { box: VennBox; cost: number } | undefined;
        for (const point of list.length ? list : [{ x: universe.x + universe.width / 2, y: universe.y + universe.height / 2, depth: 0 }]) {
          const box = { x: point.x - chip.width / 2, y: point.y - chip.height / 2, width: chip.width, height: chip.height };
          const cost = placed.reduce((sum, other) => sum + overlapArea(box, other.box), 0) - point.depth;
          if (!best || cost < best.cost) best = { box, cost };
        }
        spot = best!.box;
      }
      placed.push({ box: spot });
      spots[index] = { ...spot, size: chip.size, squeeze: chip.squeeze };
    }
    last = { spots, size };
    if (fits) return last;
  }
  return last!;
}
const overlapArea = (a: VennBox, b: VennBox) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

/** Chips in rows from the top left of `box`, in the order given; rows grow down. Returns each chip's box and the height used. */
function flow(chips: ReadonlyArray<{ width: number; height: number }>, box: VennBox, gap = 6): { boxes: VennBox[]; height: number } {
  const boxes: VennBox[] = [];
  let x = box.x, y = box.y, row = 0;
  for (const chip of chips) {
    if (x > box.x && x + chip.width > box.x + box.width) { x = box.x; y += row + gap; row = 0; }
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

function planLoops(picture: VennPicture): VennPlan {
  const geometry = GEOMETRY[picture.layout] ?? GEOMETRY.one;
  const universe: VennBox = { x: MARGIN, y: TOP, width: INNER, height: geometry.height };
  const loops: VennLoop[] = geometry.circles.map((circle, role) => ({ set: picture.roles[role] ?? role, cx: universe.x + circle.cx, cy: universe.y + circle.cy, r: circle.r }));
  // Each label above (or below) its loop, as wide as the loop's chord there allows, inside the rectangle.
  const setLabels: VennText[] = new Array(picture.sets.length);
  const obstacles: VennBox[] = [];
  loops.forEach((loop, role) => {
    const set = picture.sets[loop.set];
    if (!set) return;
    const place = geometry.labels[role] ?? above(0, 1.6 * loop.r);
    const y = place.at === "below" ? Math.min(universe.y + universe.height - LABEL_ROW / 2 - 2, loop.cy + loop.r + LABEL_ROW / 2 + 2) : loop.cy - loop.r - LABEL_ROW / 2 - 1;
    const room = Math.min(place.room, INNER - 12);
    const fitted = fitText(set.label, room, LABEL_SIZE, 11);
    const width = Math.min(room, vennTextWidth(set.label, fitted.size));
    const x = Math.min(universe.x + universe.width - width / 2 - 6, Math.max(universe.x + width / 2 + 6, loop.cx + place.dx));
    setLabels[loop.set] = { x, y, size: fitted.size, width, squeeze: fitted.squeeze };
    obstacles.push({ x: x - width / 2 - 2, y: y - LABEL_ROW / 2, width: width + 4, height: LABEL_ROW });
  });
  const { spots, size } = packLoops(picture, loops, universe, obstacles);
  const rest = afterBody(picture, universe.y + universe.height, size);
  return { picture: "venn", width: VENN_WIDTH, universe, loops, setLabels, spots, ...rest };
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
    const fitted = fitText(inside ? label : `${label}    `, room, LABEL_SIZE, 11);
    heads.push({ set, inside, box, text: { x: box.x + box.width / 2, y: box.y + box.height / 2, size: fitted.size, width: Math.min(room, vennTextWidth(inside ? label : `${label}    `, fitted.size)), squeeze: fitted.squeeze } });
  };
  head(0, true, { x: left, y: universe.y, width: column, height: HEAD });
  head(0, false, { x: left + column, y: universe.y, width: column, height: HEAD });
  if (two) {
    head(1, true, { x: MARGIN, y: universe.y + HEAD, width: ROW_HEAD, height: heights[0]! });
    head(1, false, { x: MARGIN, y: universe.y + HEAD + heights[0]!, width: ROW_HEAD, height: heights[1]! });
  }
  const setLabels = picture.sets.map((_set, k) => heads.find((each) => each.set === k && each.inside)!.text);
  const rest = afterBody(picture, universe.y + universe.height, size);
  return { picture: "venn", width: VENN_WIDTH, universe, loops: [], setLabels, cells, heads, spots, ...rest };
}

const CAPTION = 18;
const ANSWER_ROW = 24;

/** The waiting row under the body (every item's slot, in order) and place's answer lines, then the card's height. */
function afterBody(picture: VennPicture, bottom: number, size: number): Pick<VennPlan, "height" | "slots" | "tray" | "caption" | "answers"> {
  const chips = picture.items.map((item) => chipOf(item, size));
  const top = bottom + 10;
  const inner: VennBox = { x: MARGIN + 8, y: top + CAPTION + 4, width: INNER - 16, height: 0 };
  const placed = flow(chips, inner);
  const tray: VennBox = { x: MARGIN, y: top, width: INNER, height: CAPTION + 4 + placed.height + 8 };
  const slots = placed.boxes.map((box, index) => ({ ...box, size: chips[index]!.size, squeeze: chips[index]!.squeeze }));
  const caption: VennText = { x: MARGIN + 8, y: top + CAPTION / 2 + 2, size: 12, width: INNER - 16, squeeze: false };
  let y = tray.y + tray.height + 6;
  const answers: VennText[] = picture.answers.map(() => {
    const line = { x: VENN_WIDTH / 2, y: y + ANSWER_ROW / 2, size: 16, width: INNER, squeeze: false };
    y += ANSWER_ROW;
    return line;
  });
  return { height: y + 6, slots, tray, caption, answers };
}
