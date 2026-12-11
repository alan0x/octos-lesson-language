/**
 * Where the area model (decision 0042 §3, §7) puts everything, in the picture's own units: pure, so the board sizes a
 * card and the tests check a picture without a browser. The card's size comes only from the lesson's parts: the
 * rectangle's height from the two factors' sizes (and its rows), never from the Cells or Split sliders or `reveal`.
 * Moving Split moves only the line between the two parts of the first factor; each part keeps room for the widest text
 * it can show over the slider's whole range, so 40 and 7 are never drawn 40:7 with the 7 too narrow to write.
 */
import { AREA_TILE_X, TILE_Y, rectangleUnit } from "./tiles-plan.js";
import type { AreaModelPicture, AreaSide } from "./area-model-component.js";
import { AREA_TILES_BOX } from "./area-model-component.js";
import type { Box } from "./counters-plan.js";

const WIDTH = 560;
const PAD = 10;
const TOP = 6;
/** The column labels' row above the rectangle, and the line under it. */
const LABEL_ROW = 30;
const TOTAL_ROW = 40;
/** The row labels' column at least, and at most. */
const LEFT_LEAST = WIDTH - 2 * PAD - AREA_TILES_BOX.width;
const LEFT_MOST = 170;
const LABEL_FONT = 16;
const CELL_FONTS = [16, 14, 12];
const ROW_LEAST = 38;
const HEIGHT_MOST = 300;
const HEIGHT_LEAST = 80;
const CELL_ROOM = 14;

export interface AreaModelPlan {
  picture: "area_model";
  width: number;
  height: number;
  /** The rectangle. */
  rect: Box;
  /** Each column's and row's band across the rectangle. */
  columns: Box[];
  rows: Box[];
  /** `side`'s remainder column. */
  remainder?: Box;
  cells: Box[][];
  labelFont: number;
  cellFont: number;
  /** The line under the rectangle and its font (planned from its longest form, so `reveal` never changes it). */
  total: Box;
  totalFont: number;
  /** The tile views: the pixels a unit is. */
  unit?: number;
}

/** About how wide a text is at a font size (no browser): CJK a full em, digits and letters a little over half. */
export function textWidth(text: string, size: number): number {
  let em = 0;
  for (const char of text) {
    if (/[⺀-鿿＀-￯]/u.test(char)) em += 1;
    else if (/[²³⁴]/u.test(char)) em += 0.38;
    else if (/[ ,.]/u.test(char)) em += 0.3;
    else if (/[()]/u.test(char)) em += 0.36;
    else if (/[×÷−+=]/u.test(char)) em += 0.62;
    else em += 0.58;
  }
  return em * size;
}

/**
 * `total` shared out in proportion to `sizes`, each at least its `least` (water filling): a part too small for its text
 * gets its text's room, the rest share what is left. When even the least is too much, each gets its share of it.
 */
export function shareOut(total: number, sizes: readonly number[], least: readonly number[]): number[] {
  const n = sizes.length;
  if (!n) return [];
  const sumLeast = least.reduce((a, b) => a + b, 0);
  if (sumLeast >= total) return least.map((each) => (sumLeast > 0 ? each * total / sumLeast : total / n));
  const fixed = new Array<boolean>(n).fill(false);
  let out = new Array<number>(n).fill(0);
  for (let round = 0; round <= n; round += 1) {
    const left = total - least.reduce((sum, each, at) => sum + (fixed[at] ? each : 0), 0);
    const free = sizes.map((size, at) => (fixed[at] ? 0 : Math.max(0, size)));
    const sumFree = free.reduce((a, b) => a + b, 0);
    const freeCount = fixed.filter((each) => !each).length;
    out = sizes.map((_size, at) => (fixed[at] ? least[at]! : sumFree > 0 ? left * free[at]! / sumFree : left / freeCount));
    const under = out.map((width, at) => !fixed[at] && width < least[at]! - 1e-9);
    if (!under.some(Boolean)) break;
    under.forEach((each, at) => { if (each) fixed[at] = true; });
  }
  return out;
}

const tileLength = (side: AreaSide) => (side.tiles ? side.tiles.count * (side.tiles.letter === "x" ? AREA_TILE_X : side.tiles.letter === "y" ? TILE_Y : 1) : 0);

export function planAreaModel(picture: Pick<AreaModelPicture, "view" | "tiles" | "columns" | "rows" | "cells" | "remainder" | "split" | "total" | "unsplit">): AreaModelPlan {
  const rowTexts = picture.rows.map((row) => row.text);
  const left = picture.view === "tiles" ? LEFT_LEAST : Math.min(LEFT_MOST, Math.max(LEFT_LEAST, ...rowTexts.map((text) => textWidth(text, LABEL_FONT) + 18)));
  const x0 = PAD + left, y0 = TOP + LABEL_ROW;
  const width = WIDTH - PAD - x0;
  let columnWidths: number[], rowHeights: number[], remainderWidth = 0, unit: number | undefined, cellFont = CELL_FONTS[0]!;
  if (picture.view === "tiles" && picture.tiles) {
    // Tiles: every length to scale (a unit square, or x and y as their tile lengths), the unit as large as fits.
    const across = picture.columns.map((side) => tileLength(side));
    const down = picture.rows.map((side) => tileLength(side));
    const extra = picture.remainder ? 1 : 0;
    unit = rectangleUnit(across.reduce((a, b) => a + b, 0) + extra, down.reduce((a, b) => a + b, 0), AREA_TILES_BOX.width, AREA_TILES_BOX.height);
    columnWidths = across.map((each) => each * unit!);
    rowHeights = down.map((each) => each * unit!);
    remainderWidth = extra * unit;
  } else {
    // The grid: columns by their parts' sizes, each at least as wide as its widest text; a split factor's two parts each
    // keep room for the widest text either can show over the slider's range.
    const remainder = picture.remainder;
    const sizes = [...picture.columns.map((side) => side.size), ...(remainder ? [remainder.size] : [])];
    const leastAt = (font: number) => [
      ...picture.columns.map((side, c) => {
        const texts = [side.text, ...picture.cells.map((row) => row[c]?.text ?? "")];
        // A split factor's parts (or, split down the side, every column's cells) keep room for the widest text over the range.
        if (picture.split) texts.push(picture.split.widest);
        return Math.max(...texts.map((text) => textWidth(text, font))) + CELL_ROOM;
      }),
      ...(remainder ? [Math.max(textWidth("余 ", LABEL_FONT), textWidth(remainder.cell.text, font)) + CELL_ROOM] : []),
    ];
    let least = leastAt(cellFont);
    for (const font of CELL_FONTS) { cellFont = font; least = leastAt(font); if (least.reduce((a, b) => a + b, 0) <= width) break; }
    const widths = shareOut(width, sizes.every((size) => size <= 0) ? sizes.map(() => 1) : sizes, least);
    columnWidths = widths.slice(0, picture.columns.length);
    remainderWidth = remainder ? widths[widths.length - 1]! : 0;
    // The height: the factors' sizes in proportion (47 × 23 is about twice as wide as tall), within its least and most.
    const across = sizes.reduce((a, b) => a + b, 0), down = picture.rows.reduce((sum, side) => sum + side.size, 0);
    const natural = across > 0 && down > 0 ? width * down / across : HEIGHT_LEAST;
    const height = picture.unsplit ? 120 : Math.min(Math.max(HEIGHT_MOST, picture.rows.length * ROW_LEAST), Math.max(HEIGHT_LEAST, picture.rows.length * ROW_LEAST, natural));
    rowHeights = shareOut(height, picture.rows.map((side) => (down > 0 ? side.size : 1)), picture.rows.map(() => ROW_LEAST));
  }
  const rectWidth = columnWidths.reduce((a, b) => a + b, 0) + remainderWidth;
  const rectHeight = rowHeights.reduce((a, b) => a + b, 0);
  const rect = { x: x0, y: y0, width: rectWidth, height: rectHeight };
  const columns: Box[] = [];
  let x = x0;
  for (const each of columnWidths) { columns.push({ x, y: y0, width: each, height: rectHeight }); x += each; }
  const remainder = picture.remainder ? { x, y: y0, width: remainderWidth, height: rectHeight } : undefined;
  const rows: Box[] = [];
  let y = y0;
  for (const each of rowHeights) { rows.push({ x: x0, y, width: rectWidth, height: each }); y += each; }
  const cells = rows.map((row) => columns.map((column) => ({ x: column.x, y: row.y, width: column.width, height: row.height })));
  const total = { x: 0, y: y0 + rectHeight + 12, width: WIDTH, height: TOTAL_ROW };
  // The line's font from its longest form (the answer written), so hiding or filling it never changes it.
  const line = `${picture.total.lhs} = ${picture.total.rhs}${picture.total.remainder ? ` 余 ${picture.total.remainder}` : ""}${picture.total.kind === "no_factor" ? "：在整数范围内不能分解" : picture.total.kind === "divide_zero" ? " ÷ 0：不能除以 0" : picture.total.kind === "no_common" ? "：没有大于 1 的公因数" : picture.total.kind === "single" ? "：只有一项，不用分解" : ""}`;
  const totalFont = Math.max(12, Math.min(20, 20 * (WIDTH - 2 * PAD) / Math.max(1, textWidth(line, 20))));
  return {
    picture: "area_model", width: WIDTH, height: total.y + total.height + 4, rect, columns, rows, ...(remainder ? { remainder } : {}), cells,
    labelFont: LABEL_FONT, cellFont, total, totalFont, ...(unit !== undefined ? { unit } : {}),
  };
}
