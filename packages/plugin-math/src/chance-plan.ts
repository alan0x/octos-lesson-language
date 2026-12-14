/**
 * Where the chance card (decision 0043) puts everything, in the picture's own units: pure, so the board sizes a card and
 * the tests check a picture without a browser. The card's size, and every place in it, comes only from the picture's
 * `layout` (the frame's: the question, each device's kind, its rows and its counters, all fixed by the lesson), so no
 * learner control (`trials`, `take`, `reveal`) moves or resizes anything: the counters set aside, the 200 results and
 * the answer have their room from the start.
 */
import type { ChanceLayout, ChancePicture } from "./chance-component.js";
import { CHANCE_LIMITS } from "./chance-component.js";
import type { Box } from "./counters-plan.js";

export const CHANCE_WIDTH = 560;

/** A counter's place: its centre and radius. */
export interface ChanceSpot { x: number; y: number; r: number }

/** A device's places: its drawing, its legend (one row per outcome, a header and a footer), and on compare its own answer row. */
export interface ChanceDevicePlan {
  box: Box;
  /** compare: the device's heading (First, Second) above it. */
  heading?: Box;
  legend: { x: number; y: number; width: number; row: number; rows: number; columns: { mark: number; swatch: number; label: number; count: number; value: number; end: number } };
  /** A bag's counter places, one per counter, by outcome in row order (a counter taken out leaves its place). */
  counters: ChanceSpot[];
  /** draw: the tray the counters taken out are set aside in, one place per counter (each outcome's block in row order). */
  tray?: { box: Box; label: Box; spots: ChanceSpot[] };
  /** compare: the device's probability row. */
  answer?: Box;
}

export interface ChancePlan {
  picture: "chance";
  width: number;
  height: number;
  devices: ChanceDevicePlan[];
  /** trials: the label above the results, the 200 results' cells (four blocks of 10 across, 5 down, side by side), and the share bar. */
  results?: { label: Box; cells: Box[]; bar: Box };
  /** The answer's row. */
  answer: Box;
}

const PAD = 16;
const ANSWER = 40;
/**
 * The 200 results (decision 0043 §17.5 (a)): four blocks of 50 side by side, each 10 across and 5 down, filled block
 * by block and row by row, so a row of a block is ten and a block fifty: 40 across, 5 down, the card about 370 high.
 */
export const CHANCE_RESULTS = { across: 40, down: 5, block: 10, gap: 8 };
/** The smallest words the card writes, in picture units (§17.5: 12.8 px on screen at 1366 once the board scales it). */
export const CHANCE_TEXT = 14;

/**
 * A legend row's height: 24; 20 on the compact cards (compare's two legends, trials above its results); 18 for a long
 * list. Its words are 14 at every height.
 */
const rowHeight = (rows: number, compact = false) => (rows > 12 ? 18 : compact ? 20 : 24);
const legendHeight = (rows: number, compact = false) => (rows + 2) * rowHeight(rows, compact);

/** n counters in a grid that fills `box`: as round as the box allows, at most `largest` across. */
export function chanceGridSpots(box: Box, n: number, largest: number): ChanceSpot[] {
  if (n <= 0) return [];
  const columns = Math.max(1, Math.ceil(Math.sqrt((n * box.width) / box.height)));
  const rows = Math.ceil(n / columns);
  const cell = Math.min(box.width / columns, box.height / rows);
  const r = Math.min(largest, cell * 0.42);
  const left = box.x + (box.width - columns * cell) / 2 + cell / 2;
  const top = box.y + (box.height - rows * cell) / 2 + cell / 2;
  return Array.from({ length: n }, (_, k) => ({ x: left + (k % columns) * cell, y: top + Math.floor(k / columns) * cell, r }));
}

/** The inside of a bag drawn in `box`: below its neck, inset from its sides. */
export function chanceBagInside(box: Box): Box {
  const neck = box.height * 0.16;
  return { x: box.x + box.width * 0.1, y: box.y + neck + box.height * 0.08, width: box.width * 0.8, height: box.height - neck - box.height * 0.14 };
}

function legendOf(x: number, y: number, width: number, rows: number, compact = false): ChanceDevicePlan["legend"] {
  const mark = x, swatch = x + 18, label = x + 40;
  const end = x + width;
  const value = end - 64, count = value - 44;
  return { x, y, width, row: rowHeight(rows, compact), rows, columns: { mark, swatch, label, count, value, end } };
}

export function planChance(picture: Pick<ChancePicture, "layout">): ChancePlan {
  const layout: ChanceLayout = picture.layout;
  const devices: ChanceDevicePlan[] = [];
  let bottom: number;
  let results: ChancePlan["results"];
  if (layout.question === "compare") {
    // Two columns, each its heading, its device, its legend and its probability row. The device's box is 220 wide and
    // as tall as the room the legends leave under about 390 (110 to 180): a die's six faces with a coin's two sides get
    // 110 (two rows of three faces), two short lists the full 180, so a spinner's labels keep their size.
    const column = (CHANCE_WIDTH - 3 * PAD) / 2;
    const legendRows = Math.max(...layout.devices.map((device) => device.rows));
    const width = 220, height = Math.max(110, Math.min(180, 270 - legendHeight(legendRows, true)));
    const top = 12;
    const boxTop = top + 22 + 2;
    const legendTop = boxTop + height + 6;
    const answerTop = legendTop + legendHeight(legendRows, true) + 2;
    layout.devices.forEach((device, index) => {
      const x = PAD + index * (column + PAD);
      const box = { x: x + (column - width) / 2, y: boxTop, width, height };
      devices.push({
        box, heading: { x, y: top, width: column, height: 22 },
        legend: legendOf(x, legendTop, column, device.rows, true),
        counters: device.kind === "bag" ? chanceGridSpots(chanceBagInside(box), device.counters, 12) : [],
        answer: { x, y: answerTop, width: column, height: 26 },
      });
    });
    bottom = answerTop + 26 + 2;
  } else {
    const device = layout.devices[0]!;
    const trials = layout.question === "trials";
    const size = trials ? 160 : 220;
    const box = { x: PAD, y: PAD, width: size, height: size };
    const legendX = PAD + size + 18;
    const legend = legendOf(legendX, PAD, CHANCE_WIDTH - PAD - legendX, device.rows, trials);
    let top = PAD + size;
    let tray: ChanceDevicePlan["tray"];
    if (layout.question === "draw") {
      const label = { x: PAD, y: top + 8, width: size, height: 20 };
      const trayBox = { x: PAD, y: label.y + label.height, width: size, height: 96 };
      tray = { box: trayBox, label, spots: chanceGridSpots({ x: trayBox.x + 6, y: trayBox.y + 6, width: trayBox.width - 12, height: trayBox.height - 12 }, device.counters, 10) };
      top = trayBox.y + trayBox.height;
    }
    top = Math.max(top, legend.y + legendHeight(device.rows, trials));
    devices.push({ box, legend, counters: device.kind === "bag" ? chanceGridSpots(chanceBagInside(box), device.counters, 13) : [], ...(tray ? { tray } : {}) });
    if (trials) {
      const label = { x: PAD, y: top + 6, width: CHANCE_WIDTH - 2 * PAD, height: 22 };
      const { across, down, block, gap } = CHANCE_RESULTS;
      const blocks = across / block;
      const cell = (CHANCE_WIDTH - 2 * PAD - (blocks - 1) * gap) / across;
      const cells: Box[] = [];
      for (let k = 0; k < CHANCE_LIMITS.run; k += 1) {
        const which = Math.floor(k / (block * down)), within = k % (block * down);
        cells.push({ x: PAD + which * (block * cell + gap) + (within % block) * cell, y: label.y + label.height + Math.floor(within / block) * cell, width: cell, height: cell });
      }
      const gridBottom = label.y + label.height + down * cell;
      const bar = { x: PAD + 24, y: gridBottom + 12, width: CHANCE_WIDTH - 2 * PAD - 48, height: 16 };
      results = { label, cells, bar };
      top = bar.y + bar.height + 22;
    }
    bottom = top + (trials ? 4 : 8);
  }
  const answer = { x: 0, y: bottom, width: CHANCE_WIDTH, height: ANSWER };
  return { picture: "chance", width: CHANCE_WIDTH, height: answer.y + answer.height + 6, devices, ...(results ? { results } : {}), answer };
}

/** A text's width in characters, CJK counted wider (as the balance measures). */
export const chanceTextLength = (text: string) => [...text].reduce((sum, char) => sum + (/[⺀-￿]/u.test(char) ? 1.8 : 1), 0);
