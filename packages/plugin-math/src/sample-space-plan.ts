/**
 * Where the sample space card (decision 0043 §2) puts everything, in the picture's own units: pure, so the board sizes a
 * card and the tests check a picture without a browser. The card's size comes only from what the lesson fixes: the view
 * drawn, the stages' outcomes (the grid's columns and rows, the tree's leaves and depth, the first stage's branches past 36
 * leaves). What the learner changes (the outcomes listed, the whole, the answer shown) never reaches this plan, and the
 * answer's row is always kept.
 */
import type { Box } from "./counters-plan.js";
import type { SampleSpacePicture, SampleSpaceView } from "./sample-space-component.js";
import { EVENT_ROW } from "./event-words.js";

export const SAMPLE_SPACE_WIDTH = 560;
const PAD = 8;
/** The row of stage captions above the grid or the tree. */
const CAPTION = 24;
/** The grid's header row (the first stage's outcomes) and header column (the second's). */
const HEAD_H = 34;
const HEAD_W = 104;
/** A grid row's height: as tall as fits 360 for its rows, between these. */
const CELL_H = { least: 28, most: 54 } as const;
/** A tree leaf row: as tall as fits 432 for its leaves, between these. */
const LEAF_ROW = { least: 14, most: 30 } as const;
/** A first-stage branch's row in the tree past 36 leaves. */
const BRANCH_ROW = 36;
/** The node box's width and the leaf column (the outcome's text, then its probability, right-aligned at the edge). */
const NODE_W = 86;
const PROBABILITY_W = 78;
const ANSWER = 44;

export interface SampleSpacePlan {
  picture: "sample_space";
  width: number;
  height: number;
  view: SampleSpaceView;
  grid?: {
    /** The first stage's caption above the columns, the second's in the corner. */
    caption: Box;
    corner: Box;
    columns: Box[];
    rows: Box[];
    /** Each cell, column by column (the picture's cell order). */
    cells: Box[];
    body: Box;
  };
  tree?: {
    /** Each stage's caption, above its node column; the leaf column's. */
    captions: Box[];
    root: { x: number; y: number };
    /** Each node's box (the picture's node order). */
    nodes: Box[];
    /** Each outcome's text and probability, in listing order. */
    leaves: Array<{ text: Box; p: Box }>;
    row: number;
  };
  branches?: {
    caption: Box;
    root: { x: number; y: number };
    nodes: Box[];
    /** Where "× n each" is written beside each branch. */
    each: Box[];
    row: number;
  };
  /** The event in words (probability and given, a question the lesson fixes; §20): above the answer, always two lines' room. */
  event?: Box;
  /** The answer's row: always kept. */
  answer: Box;
}

type Shape = Pick<SampleSpacePicture, "view" | "stages" | "grid" | "tree" | "branches" | "total"> & Partial<Pick<SampleSpacePicture, "question">>;

const clamp = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value));

function planGrid(picture: Shape, top: number): { grid: NonNullable<SampleSpacePlan["grid"]>; bottom: number } {
  const columns = picture.grid?.columns.length ?? 2, rows = picture.grid?.rows.length ?? 2;
  const x0 = PAD + HEAD_W, y0 = top + CAPTION + HEAD_H;
  const cellW = (SAMPLE_SPACE_WIDTH - PAD - x0) / columns;
  const cellH = clamp(360 / rows, CELL_H.least, CELL_H.most);
  const cells: Box[] = [];
  for (let c = 0; c < columns; c += 1) for (let r = 0; r < rows; r += 1) cells.push({ x: x0 + c * cellW, y: y0 + r * cellH, width: cellW, height: cellH });
  const body = { x: x0, y: y0, width: columns * cellW, height: rows * cellH };
  return {
    grid: {
      caption: { x: x0, y: top, width: body.width, height: CAPTION },
      corner: { x: PAD, y: top + CAPTION, width: HEAD_W, height: HEAD_H },
      columns: Array.from({ length: columns }, (_, c) => ({ x: x0 + c * cellW, y: top + CAPTION, width: cellW, height: HEAD_H })),
      rows: Array.from({ length: rows }, (_, r) => ({ x: PAD, y: y0 + r * cellH, width: HEAD_W, height: cellH })),
      cells, body,
    },
    bottom: body.y + body.height,
  };
}

/** The x of each depth's node column (its box's right edge), from the root at the left to the leaf column. */
function columnsFor(depth: number): { root: number; rights: number[]; leaf: number } {
  const root = PAD + 6;
  const leaf = depth >= 3 ? 344 : 312;
  const step = (leaf - 18 - root) / depth;
  return { root, rights: Array.from({ length: depth }, (_, d) => root + (d + 1) * step), leaf };
}

function planTree(picture: Shape, top: number): { tree: NonNullable<SampleSpacePlan["tree"]>; bottom: number } {
  const nodes = picture.tree?.nodes ?? [];
  const leaves = Math.max(1, picture.total);
  const depth = Math.max(1, picture.stages);
  const row = clamp(432 / leaves, LEAF_ROW.least, LEAF_ROW.most);
  const y0 = top + CAPTION;
  const { root, rights, leaf } = columnsFor(depth);
  const width = Math.min(NODE_W, rights[0]! - root - 22);
  // A node as tall as the leaves under it allow, at most 24.
  const yOf = (first: number, last: number) => y0 + ((first + last + 1) / 2) * row;
  const boxes = nodes.map((node) => {
    const height = Math.min(24, (node.last - node.first + 1) * row - 2);
    return { x: rights[node.depth - 1]! - width, y: yOf(node.first, node.last) - height / 2, width, height };
  });
  const pX = SAMPLE_SPACE_WIDTH - PAD - PROBABILITY_W;
  return {
    tree: {
      captions: [...rights.map((right) => ({ x: right - width, y: top, width, height: CAPTION })), { x: leaf, y: top, width: pX - leaf, height: CAPTION }],
      root: { x: root, y: y0 + (leaves * row) / 2 },
      nodes: boxes,
      leaves: Array.from({ length: picture.total }, (_, k) => ({ text: { x: leaf, y: y0 + k * row, width: pX - leaf - 4, height: row }, p: { x: pX, y: y0 + k * row, width: PROBABILITY_W, height: row } })),
      row,
    },
    bottom: y0 + leaves * row,
  };
}

function planBranches(picture: Shape, top: number): { branches: NonNullable<SampleSpacePlan["branches"]>; bottom: number } {
  const count = Math.max(1, picture.branches?.length ?? 1);
  const y0 = top + CAPTION;
  const root = PAD + 6, right = 220;
  const height = Math.min(26, BRANCH_ROW - 6);
  const nodes = Array.from({ length: count }, (_, k) => ({ x: right - 120, y: y0 + k * BRANCH_ROW + (BRANCH_ROW - height) / 2, width: 120, height }));
  return {
    branches: {
      caption: { x: right - 120, y: top, width: 120, height: CAPTION },
      root: { x: root, y: y0 + (count * BRANCH_ROW) / 2 },
      nodes,
      each: nodes.map((node) => ({ x: right + 24, y: node.y, width: SAMPLE_SPACE_WIDTH - PAD - right - 24, height })),
      row: BRANCH_ROW,
    },
    bottom: y0 + count * BRANCH_ROW,
  };
}

export function planSampleSpace(picture: Shape): SampleSpacePlan {
  const top = PAD;
  let bottom: number;
  const plan: Partial<SampleSpacePlan> = {};
  if (picture.view === "grid") { const grid = planGrid(picture, top); plan.grid = grid.grid; bottom = grid.bottom; }
  else if (picture.view === "tree") { const tree = planTree(picture, top); plan.tree = tree.tree; bottom = tree.bottom; }
  else { const branches = planBranches(picture, top); plan.branches = branches.branches; bottom = branches.bottom; }
  const event = picture.question === "probability" || picture.question === "given" ? { x: 0, y: bottom + 10, width: SAMPLE_SPACE_WIDTH, height: EVENT_ROW.height } : undefined;
  const answer = { x: 0, y: (event ? event.y + event.height : bottom + 10), width: SAMPLE_SPACE_WIDTH, height: ANSWER };
  return { picture: "sample_space", width: SAMPLE_SPACE_WIDTH, height: answer.y + answer.height + PAD, view: picture.view, ...plan, ...(event ? { event } : {}), answer };
}

/** About how wide a text is at a size: a Chinese character a full em, anything else a little over half. */
export function sampleSpaceTextWidth(text: string, size: number): number {
  let width = 0;
  for (const char of text) width += /[⺀-鿿　-〿＀-￯]/u.test(char) ? 1 : 0.6;
  return width * size;
}
