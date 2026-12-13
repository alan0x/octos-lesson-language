/**
 * Where the counters-and-groups pictures (decision 0035) put everything, in the picture's own units (one a pixel at
 * the card's natural size): pure, so the board sizes a card and the tests check a picture without a browser. A
 * card's size comes only from what the layout keeps (`places`, the ten frame's room), never from the counts the
 * learner moves: past what is kept, the picture is drawn smaller in the same room ("数多了图变小").
 */
import type { CompareBarsPicture } from "./compare-bars-component.js";
import type { EqualGroupsPicture } from "./equal-groups-component.js";
import type { PartWholePicture } from "./part-whole-component.js";
import type { RatioTablePicture } from "./ratio-table-component.js";
import type { SharePicture } from "./share-component.js";
import { planCompareBars, planPartWholeBar, planRatioLine, planRatioTable, planUnitBars, type TapePlan } from "./tape-plan.js";
import type { TenFramePicture } from "./ten-frame-component.js";
import type { UnitBarsPicture } from "./unit-bars-component.js";
import type { FractionPartsPicture } from "./fraction-parts-component.js";
import type { FractionStripsPicture } from "./fraction-strips-component.js";
import type { HundredGridPicture } from "./hundred-grid-component.js";
import { planFractionParts, planFractionStrips, planHundredGrid, type FractionPartsPlan, type FractionStripsPlan, type HundredGridPlan } from "./fraction-plan.js";
import type { ClockPicture } from "./clock-component.js";
import type { CoinsPicture } from "./coins-component.js";
import { planClock, planCoins, type ClockPlan, type CoinsPlan } from "./time-coins-plan.js";
import type { RulerPicture } from "./ruler-component.js";
import { planRuler, type RulerPlan } from "./ruler-plan.js";
import type { ProtractorPicture } from "./protractor-component.js";
import { planProtractor, type ProtractorPlan } from "./protractor-plan.js";
import type { ScalePicture } from "./scale-reading-component.js";
import { planScale, type ScalePlan } from "./scale-plan.js";
import type { AreaModelPicture } from "./area-model-component.js";
import { planAreaModel, type AreaModelPlan } from "./area-model-plan.js";
import type { AlgebraTilesPicture } from "./algebra-tiles-component.js";
import { planAlgebraTiles, type AlgebraTilesPlan } from "./algebra-tiles-plan.js";
import type { FractionProductPicture } from "./fraction-product-component.js";
import { planFractionProduct, type FractionProductPlan } from "./fraction-product-plan.js";
import type { BalancePicture } from "./balance-component.js";
import { planBalance, type BalancePlan } from "./balance-plan.js";
import type { ChancePicture } from "./chance-component.js";
import { planChance, type ChancePlan } from "./chance-plan.js";
import type { SampleSpacePicture } from "./sample-space-component.js";
import { planSampleSpace, type SampleSpacePlan } from "./sample-space-plan.js";
import type { VennPicture } from "./venn-component.js";
import { planVenn, type VennPlan } from "./venn-plan.js";
import type { TwoWayPicture } from "./two-way-component.js";
import { planTwoWay, type TwoWayPlan } from "./two-way-plan.js";

/**
 * The pictures drawn as `counters` cards: 0035's four, the tape pictures of decision 0036, the fraction pictures of 0037
 * the clock and the coins of 0040, and the protractor of 0041.
 */
export type CountersPicture = TenFramePicture | PartWholePicture | EqualGroupsPicture | SharePicture | CompareBarsPicture | UnitBarsPicture | RatioTablePicture
  | FractionPartsPicture | FractionStripsPicture | HundredGridPicture | ClockPicture | CoinsPicture
  // The measuring tools of decision 0041.
  | RulerPicture | ScalePicture | ProtractorPicture
  // Algebra and area (decision 0042).
  | AreaModelPicture | AlgebraTilesPicture
  | FractionProductPicture
  | BalancePicture
  // Probability and sets (decision 0043).
  | ChancePicture | SampleSpacePicture | VennPicture | TwoWayPicture;

/** The picture's width: every card of the four is as wide, whatever its counts. */
export const COUNTERS_WIDTH = 560;
/** A row of written words or numbers under the picture. */
export const COUNTERS_TEXT_ROW = 34;

export interface Circle { x: number; y: number; r: number }
export interface Box { x: number; y: number; width: number; height: number }

// --- Ten frame ---

/** A ten frame's cell at the card's natural size: large enough to tap on a touch screen or a television. */
export const TEN_FRAME_CELL = 48;
const FRAME_GAP = 24;

export interface TenFramePlan {
  picture: "ten_frame";
  width: number;
  height: number;
  /**
   * The box the frames are drawn in: the frames' room (the box the card keeps), or, when the learner's total needs more
   * frames than the room, the whole picture above the counts' row (kept whether or not the counts are written).
   */
  box: Box;
  frames: Box[];
  /** Every cell, in filling order (frame by frame, each frame's top row then its bottom row). */
  cells: Box[];
  /** The side of a cell as drawn (smaller than `TEN_FRAME_CELL` when the frames are more than the room). */
  cell: number;
  /** The written counts' row. */
  count: Box;
}

/** The frames in `columns` per row: their width and height at the natural cell. */
function framesGrid(frames: number, columns: number, frameWidth: number, frameHeight: number) {
  const rows = Math.ceil(frames / columns);
  return { width: columns * frameWidth + (columns - 1) * FRAME_GAP, height: rows * frameHeight + (rows - 1) * FRAME_GAP };
}

export function planTenFrame(picture: Pick<TenFramePicture, "frame_size" | "frames" | "room">): TenFramePlan {
  const rowsPerFrame = picture.frame_size === 10 ? 2 : 1;
  const frameWidth = 5 * TEN_FRAME_CELL, frameHeight = rowsPerFrame * TEN_FRAME_CELL;
  // The room: two frames a row, as many rows as the lesson's largest total needs; up to two frames never shrink. The
  // card's size is the room's and the counts' row under it, whatever is drawn.
  const roomFrames = Math.max(2, picture.room);
  const room = framesGrid(roomFrames, 2, frameWidth, frameHeight);
  const roomBox = { x: (COUNTERS_WIDTH - room.width) / 2, y: 8, width: room.width, height: room.height };
  const count = { x: 0, y: roomBox.y + roomBox.height + 10, width: COUNTERS_WIDTH, height: COUNTERS_TEXT_ROW };
  const height = count.y + count.height;
  // More frames than the room (the learner's total past the lesson's): drawn in the whole picture, edge to edge, above
  // the counts' row (kept whether or not the counts are written, so ticking `show_count` never moves the frames), so
  // their cells are as large as the card's own size allows. The lesson's frames are drawn in the room as before.
  const box = picture.frames <= roomFrames ? roomBox
    : { x: 8, y: 8, width: COUNTERS_WIDTH - 16, height: count.y - 10 - 8 };
  // The frames drawn: as many to a row as draws them largest in the box (two a row when that is as large).
  let best = { columns: 1, scale: 0 };
  for (let columns = 1; columns <= picture.frames; columns += 1) {
    const grid = framesGrid(picture.frames, columns, frameWidth, frameHeight);
    const scale = Math.min(1, box.width / grid.width, box.height / grid.height);
    if (scale > best.scale + 1e-9 || (Math.abs(scale - best.scale) <= 1e-9 && columns === 2)) best = { columns, scale };
  }
  const { columns, scale } = best;
  const grid = framesGrid(picture.frames, columns, frameWidth, frameHeight);
  const left = box.x + (box.width - grid.width * scale) / 2, top = box.y + (box.height - grid.height * scale) / 2;
  const frames: Box[] = [], cells: Box[] = [];
  for (let index = 0; index < picture.frames; index += 1) {
    const column = index % columns, row = Math.floor(index / columns);
    const frame = {
      x: left + column * (frameWidth + FRAME_GAP) * scale, y: top + row * (frameHeight + FRAME_GAP) * scale,
      width: frameWidth * scale, height: frameHeight * scale,
    };
    frames.push(frame);
    for (let cell = 0; cell < picture.frame_size; cell += 1) {
      cells.push({ x: frame.x + (cell % 5) * TEN_FRAME_CELL * scale, y: frame.y + Math.floor(cell / 5) * TEN_FRAME_CELL * scale, width: TEN_FRAME_CELL * scale, height: TEN_FRAME_CELL * scale });
    }
  }
  return { picture: "ten_frame", width: COUNTERS_WIDTH, height, box, frames, cells, cell: TEN_FRAME_CELL * scale, count };
}

// --- Part-whole ---

export interface PartWholePlan {
  picture: "part_whole";
  width: number;
  height: number;
  whole: Circle;
  parts: Circle[];
  /** The row that says the part is larger than the whole (kept whenever the whole and a part are given). */
  note?: Box;
  /** One row per related fact, kept whether or not they are shown. */
  facts: Box[];
}

const BOND_RADIUS = 46;

export function planPartWhole(picture: Pick<PartWholePicture, "given" | "parts">): PartWholePlan {
  const count = picture.parts.length;
  const whole = { x: COUNTERS_WIDTH / 2, y: 12 + BOND_RADIUS, r: BOND_RADIUS };
  const spread = count === 2 ? 130 : 170;
  const parts = picture.parts.map((_, index) => ({ x: COUNTERS_WIDTH / 2 + (index - (count - 1) / 2) * spread, y: whole.y + 150, r: BOND_RADIUS }));
  let y = whole.y + 150 + BOND_RADIUS + 14;
  const note = picture.given === "whole_and_part" ? { x: 0, y, width: COUNTERS_WIDTH, height: COUNTERS_TEXT_ROW } : undefined;
  if (note) y += note.height;
  const facts = Array.from({ length: count === 2 ? 4 : 1 }, (_, index) => ({ x: 0, y: y + index * 30, width: COUNTERS_WIDTH, height: 30 }));
  return { picture: "part_whole", width: COUNTERS_WIDTH, height: y + facts.length * 30 + 6, whole, parts, ...(note ? { note } : {}), facts };
}

// --- Counters in a ring ---

/** `count` counters in a grid as nearly square as it can be, inside a circle: their centres and radius. */
export function countersInCircle(circle: Circle, count: number): Circle[] {
  if (count <= 0) return [];
  const columns = Math.ceil(Math.sqrt(count)), rows = Math.ceil(count / columns);
  // The grid fits the circle's inscribed square, less a margin.
  const side = circle.r * Math.SQRT2 * 0.9;
  const step = side / Math.max(columns, rows);
  const r = Math.min(step * 0.42, circle.r * 0.42);
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    const inRow = row === rows - 1 ? count - row * columns : columns;
    const column = index - row * columns;
    return { x: circle.x + (column - (inRow - 1) / 2) * step, y: circle.y + (row - (rows - 1) / 2) * step, r };
  });
}

/** `count` counters in rows inside a box: as large as fit, at most `largest` across. */
export function countersInBox(box: Box, count: number, largest = 34): Circle[] {
  if (count <= 0) return [];
  let best = { columns: 1, step: 0 };
  for (let columns = 1; columns <= count; columns += 1) {
    const rows = Math.ceil(count / columns);
    const step = Math.min(largest, box.width / columns, box.height / rows);
    if (step > best.step) best = { columns, step };
  }
  const { columns, step } = best;
  const rows = Math.ceil(count / columns);
  const left = box.x + (box.width - columns * step) / 2, top = box.y + (box.height - rows * step) / 2;
  return Array.from({ length: count }, (_, index) => ({ x: left + (index % columns + 0.5) * step, y: top + (Math.floor(index / columns) + 0.5) * step, r: step * 0.42 }));
}

/**
 * `count` rings in rows inside a box, as large as fit (at most `largest` across), with room for a line under each;
 * `columnsExactly` to a row when given.
 */
export function ringsInBox(box: Box, count: number, under: number, largest = 150, columnsExactly?: number): Circle[] {
  if (count <= 0) return [];
  let best = { columns: 1, size: 0 };
  for (let columns = columnsExactly ?? 1; columns <= (columnsExactly ?? count); columns += 1) {
    const rows = Math.ceil(count / columns);
    const size = Math.min(largest, box.width / columns, box.height / rows - under);
    if (size > best.size) best = { columns, size };
  }
  const { columns, size } = best;
  const rows = Math.ceil(count / columns);
  const left = box.x + (box.width - columns * size) / 2, top = box.y + (box.height - rows * (size + under)) / 2;
  return Array.from({ length: count }, (_, index) => ({
    x: left + (index % columns + 0.5) * size, y: top + Math.floor(index / columns) * (size + under) + size / 2, r: size * 0.45,
  }));
}

// --- Equal groups ---

export interface EqualGroupsPlan {
  picture: "equal_groups";
  width: number;
  height: number;
  box: Box;
  /** Rings: each group's ring, at its place (the layout keeps every group's place). */
  rings: Circle[];
  /** Each group's counters, at the places of the groups drawn. */
  counters: Circle[][];
  /** Where each group's running total is written: under its ring, or at the end of its row. */
  totals: Array<{ x: number; y: number; size: number }>;
  /** The multiplication's row. */
  product: Box;
}

const GROUPS_BOX = { x: 8, y: 8, width: COUNTERS_WIDTH - 16, height: 300 };

export function planEqualGroups(picture: Pick<EqualGroupsPicture, "layout" | "groups" | "per" | "places">): EqualGroupsPlan {
  const box = { ...GROUPS_BOX };
  const product = { x: 0, y: box.y + box.height + 8, width: COUNTERS_WIDTH, height: COUNTERS_TEXT_ROW };
  const base = { picture: "equal_groups" as const, width: COUNTERS_WIDTH, height: product.y + product.height, box, product };
  // The layout keeps every group's place, so a group drawn never moves when the next appears.
  const places = Math.max(1, picture.places.groups, picture.groups), most = Math.max(1, picture.places.per, picture.per);
  if (picture.layout === "array") {
    // Rows of the array, with the running total at the end of each row.
    const step = Math.min(36, box.width / (most + 2.5), box.height / places);
    const left = box.x + (box.width - (most + 2.5) * step) / 2, top = box.y + (box.height - places * step) / 2;
    const counters = Array.from({ length: picture.groups }, (_, row) => Array.from({ length: picture.per }, (__, column) => ({
      x: left + (column + 0.5) * step, y: top + (row + 0.5) * step, r: step * 0.4,
    })));
    const totals = Array.from({ length: picture.groups }, (_, row) => ({ x: left + (most + 0.6) * step, y: top + (row + 0.5) * step, size: Math.min(20, step * 0.75) }));
    return { ...base, rings: [], counters, totals };
  }
  const under = 22;
  const rings = ringsInBox(box, places, under, 140);
  // The ring's counters as `most` in it would draw them: a ring's counters keep their size as more appear.
  const counters = rings.slice(0, picture.groups).map((ring) => countersInCircle(ring, most).slice(0, picture.per));
  const totals = rings.slice(0, picture.groups).map((ring) => ({ x: ring.x, y: ring.y + ring.r / 0.45 / 2 + under / 2 + 2, size: Math.min(18, Math.max(11, ring.r * 0.4)) }));
  return { ...base, rings: rings.slice(0, picture.groups), counters, totals };
}

// --- Sharing ---

export interface SharePlan {
  picture: "share";
  width: number;
  height: number;
  /** The pile of counters not dealt yet, above. */
  pile: Box;
  pileCounters: Circle[];
  /** Each group's ring and its counters. */
  rings: Circle[];
  counters: Circle[][];
  /** The left over, set apart on the right, with its word under it. */
  aside: Box;
  asideCounters: Circle[];
  asideLabel: { x: number; y: number };
  division: Box;
}

const SHARE_PILE = { x: 90, y: 8, width: COUNTERS_WIDTH - 180, height: 96 };
const SHARE_GROUPS = { x: 8, y: 116, width: COUNTERS_WIDTH - 16 - 112, height: 228 };
const SHARE_ASIDE = { x: COUNTERS_WIDTH - 8 - 100, y: 116, width: 100, height: 200 };

/** Rings for groups: up to 20 in a row; past 20 groups, several rows ("超过 20 组时排成几行"). */
export const SHARE_GROUPS_IN_A_ROW = 20;

export function planShare(picture: Pick<SharePicture, "total" | "groups" | "per" | "pile" | "in_groups" | "aside">): SharePlan {
  const pile = { ...SHARE_PILE }, aside = { ...SHARE_ASIDE };
  // The pile's counters keep the size the whole total would have there.
  const pileCounters = countersInBox(pile, Math.max(1, picture.total), 26).slice(0, picture.pile);
  // Up to 20 groups in one row; past 20, as few rows as hold them, the rings smaller.
  const rows = Math.max(1, Math.ceil(picture.groups / SHARE_GROUPS_IN_A_ROW));
  const rings = ringsInBox(SHARE_GROUPS, picture.groups, 0, 140, Math.ceil(picture.groups / rows));
  const counters = rings.map((ring, index) => countersInCircle(ring, Math.max(1, picture.per)).slice(0, picture.in_groups[index] ?? 0));
  // The left over is fewer than a group: room for a group's counters less one, at least one.
  const asideCounters = countersInBox(aside, Math.max(1, picture.per - 1, picture.aside), 26).slice(0, picture.aside);
  const division = { x: 0, y: SHARE_GROUPS.y + SHARE_GROUPS.height + 8, width: COUNTERS_WIDTH, height: COUNTERS_TEXT_ROW };
  return {
    picture: "share", width: COUNTERS_WIDTH, height: division.y + division.height, pile, pileCounters, rings, counters, aside, asideCounters,
    asideLabel: { x: aside.x + aside.width / 2, y: aside.y + aside.height + 18 }, division,
  };
}

export type CountersPlan = TenFramePlan | PartWholePlan | EqualGroupsPlan | SharePlan | TapePlan | FractionPartsPlan | FractionStripsPlan | HundredGridPlan | ClockPlan | CoinsPlan
  | RulerPlan | ScalePlan | ProtractorPlan | AreaModelPlan | AlgebraTilesPlan
  | FractionProductPlan
  | BalancePlan
  | ChancePlan | SampleSpacePlan | VennPlan | TwoWayPlan;

/** The plan of any of the pictures drawn as `counters` cards. */
export function planCounters(picture: CountersPicture): CountersPlan {
  switch (picture.picture) {
    case "ten_frame": return planTenFrame(picture);
    case "part_whole": return picture.layout === "bar" ? planPartWholeBar(picture) : planPartWhole(picture);
    case "equal_groups": return planEqualGroups(picture);
    case "share": return planShare(picture);
    case "compare_bars": return planCompareBars(picture);
    case "unit_bars": return planUnitBars(picture);
    case "ratio_table": return picture.layout === "double_number_line" ? planRatioLine(picture) : planRatioTable(picture);
    case "fraction_parts": return planFractionParts(picture);
    case "fraction_strips": return planFractionStrips(picture);
    case "hundred_grid": return planHundredGrid(picture);
    case "clock": return planClock(picture);
    case "coins": return planCoins(picture);
    case "ruler": return planRuler(picture);
    case "scale": return planScale(picture);
    case "protractor": return planProtractor(picture);
    case "area_model": return planAreaModel(picture);
    case "algebra_tiles": return planAlgebraTiles(picture);
    case "fraction_product": return planFractionProduct(picture);
    case "balance": return planBalance(picture);
    case "chance": return planChance(picture);
    case "sample_space": return planSampleSpace(picture);
    case "venn": return planVenn(picture);
    case "two_way": return planTwoWay(picture);
  }
}
