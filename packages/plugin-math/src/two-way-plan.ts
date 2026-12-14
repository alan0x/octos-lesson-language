/**
 * Where the two-way table (decision 0043 §4) puts everything, in the picture's own units: pure, so the board sizes a card
 * and the tests check a picture without a browser. The card's size comes only from what the lesson fixes: the view and
 * the categories each way. The learner's `whole` and `reveal` never reach this plan.
 */
import { CARD_LINE_PITCH, cardFitSize, cardTextWidth } from "./card-text.js";
import type { TwoWayPicture } from "./two-way-component.js";
import { EVENT_ROW } from "./event-words.js";

interface Box { x: number; y: number; width: number; height: number }
interface Point { x: number; y: number }

export const TWO_WAY_WIDTH = 560;
const MARGIN = 16;
const TOP = 8;
/** The label column, the header row and a row of counts (the table view). */
export const TWO_WAY_LABEL_WIDTH = 150;
const HEAD = 40;
const ROW = 46;
/** The universal rectangle and the totals' line under it (the venn view). */
const VENN = { x: 40, width: 480, height: 230, radius: 88, apart: 112 };
const TOTALS_ROW = 30;
/** The answer's row and the legend's row: always kept. */
const GAP = 10;
const ANSWER_ROW = 44;
const LEGEND_ROW = 30;
const BOTTOM = 8;
export const TWO_WAY_TEXT_SIZE = 20;
export const TWO_WAY_LABEL_SIZE = 16;

export interface TwoWayVennPlan {
  box: Box;
  /** The circles: the first row category's (left) and the first column category's (right). */
  left: Point;
  right: Point;
  radius: number;
  /** Where the circles cross, top and bottom. */
  top: Point;
  bottom: Point;
  /** Where each region's count is written: both circles, the left only, the right only, outside both. */
  counts: { both: Point; left: Point; right: Point; outside: Point };
  /** Each circle's name, above it: the left one ends at `left`, the right one starts at `right`, each at most `width`. */
  names: { left: Point; right: Point; width: number };
  /** The table's total, in the rectangle's corner; the other two categories' totals, on the line under it. */
  total: Point;
  totals: Box;
}

export interface TwoWayPlan {
  picture: "two_way";
  width: number;
  height: number;
  /** The table view: the column edges (label column first, the counts, then the totals' column) and the row edges (header, rows, totals' row). */
  xs?: number[];
  ys?: number[];
  venn?: TwoWayVennPlan;
  /** The event in words (probability and given, a question the lesson fixes; §20): above the answer, two lines' room. */
  event?: Box;
  answer: Box;
  legend: Box;
}

export function planTwoWay(picture: Pick<TwoWayPicture, "view" | "rows" | "columns"> & Partial<Pick<TwoWayPicture, "question">>): TwoWayPlan {
  const R = picture.rows.length, C = picture.columns.length;
  let bodyBottom: number;
  let xs: number[] | undefined, ys: number[] | undefined, venn: TwoWayVennPlan | undefined;
  if (picture.view === "venn") {
    const box = { x: VENN.x, y: TOP, width: VENN.width, height: VENN.height };
    const cx = box.x + box.width / 2, cy = box.y + 40 + VENN.radius;
    const half = VENN.apart / 2;
    const rise = Math.sqrt(VENN.radius ** 2 - half ** 2);
    venn = {
      box, left: { x: cx - half, y: cy }, right: { x: cx + half, y: cy }, radius: VENN.radius,
      top: { x: cx, y: cy - rise }, bottom: { x: cx, y: cy + rise },
      counts: { both: { x: cx, y: cy }, left: { x: cx - half - 40, y: cy }, right: { x: cx + half + 40, y: cy }, outside: { x: box.x + box.width - 14, y: box.y + box.height - 18 } },
      names: { left: { x: cx - 10, y: box.y + 22 }, right: { x: cx + 10, y: box.y + 22 }, width: box.width / 2 - 24 },
      total: { x: box.x + 12, y: box.y + box.height - 18 },
      totals: { x: 0, y: box.y + box.height, width: TWO_WAY_WIDTH, height: TOTALS_ROW },
    };
    bodyBottom = venn.totals.y + venn.totals.height;
  } else {
    const column = (TWO_WAY_WIDTH - 2 * MARGIN - TWO_WAY_LABEL_WIDTH) / (C + 1);
    xs = [MARGIN, MARGIN + TWO_WAY_LABEL_WIDTH];
    for (let c = 0; c <= C; c += 1) xs.push(xs.at(-1)! + column);
    ys = [TOP, TOP + HEAD];
    for (let r = 0; r <= R; r += 1) ys.push(ys.at(-1)! + ROW);
    bodyBottom = ys.at(-1)!;
  }
  const event = picture.question === "probability" || picture.question === "given" ? { x: 0, y: bodyBottom + GAP, width: TWO_WAY_WIDTH, height: EVENT_ROW.height } : undefined;
  const answer = { x: 0, y: event ? event.y + event.height : bodyBottom + GAP, width: TWO_WAY_WIDTH, height: ANSWER_ROW };
  const legend = { x: 0, y: answer.y + answer.height, width: TWO_WAY_WIDTH, height: LEGEND_ROW };
  return {
    picture: "two_way", width: TWO_WAY_WIDTH, height: legend.y + legend.height + BOTTOM,
    ...(xs ? { xs } : {}), ...(ys ? { ys } : {}), ...(venn ? { venn } : {}), ...(event ? { event } : {}), answer, legend,
  };
}

/** A text's width at `size`, never below what the board font writes (`cardTextWidth`). */
export function twoWayTextWidth(text: string, size: number): number {
  return cardTextWidth(text, size);
}

/** The size a text is written at to fit `width`: `size`, smaller until it fits (never below 9). */
export function twoWayFitSize(text: string, width: number, size: number): number {
  return cardFitSize(text, width, size, 9);
}

/** The smallest size a name is written at: a line that does not fit at it is shortened with "…" (the whole name kept). */
const LEAST_NAME = 7;
/**
 * A name written in its box: on one line at `size` or a little smaller (down to `least`); else on two lines, split at the
 * space nearest the middle (or the middle character), both at the size the longer line fits and two lines fit `height`
 * at `CARD_LINE_PITCH`; below 7, at 7 with each line too long shortened with "…".
 */
export function twoWayFitLines(text: string, width: number, size: number, least = 12, height = Infinity): { lines: string[]; size: number } {
  const one = twoWayFitSize(text, width, size);
  if (one >= least || [...text].length < 2) return { lines: [text], size: one };
  const chars = [...text];
  const middle = chars.length / 2;
  let cut = Math.round(middle);
  const spaces = chars.map((char, index) => (char === " " ? index : -1)).filter((index) => index > 0);
  if (spaces.length) cut = spaces.reduce((best, index) => (Math.abs(index - middle) < Math.abs(best - middle) ? index : best));
  // Never inside a number (between its digits, at its point or after its minus): such a name stays whole on one line.
  const lines = /[\d.−-]/u.test(chars[cut - 1] ?? "") && /[\d.]/u.test(chars[cut] ?? "") ? [text] : [chars.slice(0, cut).join("").trim(), chars.slice(cut).join("").trim()].filter(Boolean);
  const fitted = Math.min(...lines.map((line) => cardFitSize(line, width, size, LEAST_NAME)), Math.floor((height / (lines.length * CARD_LINE_PITCH)) * 10) / 10);
  if (fitted >= LEAST_NAME && lines.every((line) => twoWayTextWidth(line, fitted) <= width)) return { lines, size: Math.min(size, fitted) };
  const shortened = lines.map((line) => {
    if (twoWayTextWidth(line, LEAST_NAME) <= width) return line;
    const kept = [...line];
    while (kept.length > 1 && twoWayTextWidth(`${kept.join("")}…`, LEAST_NAME) > width) kept.pop();
    return `${kept.join("")}…`;
  });
  return { lines: shortened, size: LEAST_NAME };
}

// --- The venn's regions and edges (pure, so the tests read them) ---

export type TwoWayRegion = "both" | "left" | "right" | "outside";
export type TwoWayEdge = "left_inner" | "left_outer" | "right_inner" | "right_outer" | "box";
/** The region each cell of a 2 × 2 table is drawn as: the first row and first column inside both circles. */
export const TWO_WAY_REGIONS: readonly (readonly TwoWayRegion[])[] = [["both", "left"], ["right", "outside"]];
/** Each region's edges: a circle's arc inside the other circle (inner) or outside it (outer), and the rectangle. */
export const TWO_WAY_REGION_EDGES: Readonly<Record<TwoWayRegion, readonly TwoWayEdge[]>> = {
  both: ["left_inner", "right_inner"],
  left: ["left_outer", "right_inner"],
  right: ["right_outer", "left_inner"],
  outside: ["box", "left_outer", "right_outer"],
};

/** The edges around regions taken together: each edge two of them share is inside, so only edges taken once remain. */
export function twoWayOutlineEdges<E extends string>(pieces: ReadonlyArray<readonly E[]>): E[] {
  const seen = new Map<E, number>();
  for (const edges of pieces) for (const edge of edges) seen.set(edge, (seen.get(edge) ?? 0) + 1);
  return [...seen].filter(([, times]) => times % 2 === 1).map(([edge]) => edge);
}

const pt = (point: Point) => `${Math.round(point.x * 100) / 100} ${Math.round(point.y * 100) / 100}`;

/** A region's area as an SVG path (the outside with the circles cut out). */
export function twoWayRegionPath(venn: TwoWayVennPlan, region: TwoWayRegion): string {
  const r = venn.radius, { top, bottom, box } = venn;
  const arc = (large: 0 | 1, sweep: 0 | 1, to: Point) => `A ${r} ${r} 0 ${large} ${sweep} ${pt(to)}`;
  if (region === "both") return `M ${pt(top)} ${arc(0, 1, bottom)} ${arc(0, 1, top)} Z`;
  if (region === "left") return `M ${pt(top)} ${arc(1, 0, bottom)} ${arc(0, 1, top)} Z`;
  if (region === "right") return `M ${pt(top)} ${arc(1, 1, bottom)} ${arc(0, 0, top)} Z`;
  return `M ${box.x} ${box.y} h ${box.width} v ${box.height} h ${-box.width} Z M ${pt(top)} ${arc(1, 0, bottom)} ${arc(1, 0, top)} Z`;
}

/** One edge as an SVG path. */
export function twoWayEdgePath(venn: TwoWayVennPlan, edge: TwoWayEdge): string {
  const r = venn.radius, { top, bottom, box } = venn;
  const arc = (large: 0 | 1, sweep: 0 | 1, to: Point) => `A ${r} ${r} 0 ${large} ${sweep} ${pt(to)}`;
  if (edge === "left_inner") return `M ${pt(top)} ${arc(0, 1, bottom)}`;
  if (edge === "left_outer") return `M ${pt(top)} ${arc(1, 0, bottom)}`;
  if (edge === "right_inner") return `M ${pt(bottom)} ${arc(0, 1, top)}`;
  if (edge === "right_outer") return `M ${pt(top)} ${arc(1, 1, bottom)}`;
  return `M ${box.x} ${box.y} h ${box.width} v ${box.height} h ${-box.width} Z`;
}
