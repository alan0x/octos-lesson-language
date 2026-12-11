/**
 * The area model (decision 0042 §3, §12, §13) as SVG, drawn on a `counters` card from a component card's derived picture
 * and its plan. Numbers and expressions are written as the picture gives them (the same writer as the facts); the
 * component's own words (余, 不能分解, the line under the rectangle) are source texts the runtime localizes. A negative
 * part and its cells are drawn in the second colour; a cell not yet filled (Cells) is left empty.
 */
import { element, textAt, words, type CountersViewContext } from "./counters-svg.js";
import { areaTotalLine, type AreaModelPicture } from "./area-model-component.js";
import type { AreaModelPlan } from "./area-model-plan.js";
import { drawTile } from "./tiles-view.js";
import { AREA_TILE_X, TILE_Y } from "./tiles-plan.js";

/** The area model's own words, as source texts the runtime localizes. */
export const AREA_MODEL_WORDS = {
  areaModel: "面积模型",
  remainder: "余",
} as const;

const letterLength = (letter: "x" | "y" | "1") => (letter === "x" ? AREA_TILE_X : letter === "y" ? TILE_Y : 1);

export function drawAreaModel(svg: SVGSVGElement, picture: AreaModelPicture, plan: AreaModelPlan, context: CountersViewContext): void {
  const { rect } = plan;
  // The cells: each filled one in its sign's colour with its partial product (? while kept back), or empty.
  picture.cells.forEach((row, r) => row.forEach((cell, c) => {
    const box = plan.cells[r]![c]!;
    const group = element("g", { "data-cell": `${r}:${c}` }, `area-cell${cell.filled ? " area-filled" : " area-empty"}${cell.negative ? " area-negative" : ""}`);
    group.append(element("rect", { x: box.x, y: box.y, width: box.width, height: box.height }, "area-cell-box"));
    svg.append(group);
    if (!cell.filled) return;
    if (picture.tiles === "units" && plan.unit) {
      // Unit squares (§3: the array's squares counted inside the split rectangle), the partial product in a badge.
      const unit = plan.unit;
      const across = Math.round(box.width / unit), down = Math.round(box.height / unit);
      for (let i = 1; i < across; i += 1) group.append(element("line", { x1: box.x + i * unit, y1: box.y, x2: box.x + i * unit, y2: box.y + box.height }, "area-unit"));
      for (let j = 1; j < down; j += 1) group.append(element("line", { x1: box.x, y1: box.y + j * unit, x2: box.x + box.width, y2: box.y + j * unit }, "area-unit"));
      badge(group, box, cell.hidden ? "?" : cell.text, plan.cellFont);
      return;
    }
    if (picture.tiles === "algebra" && plan.unit && cell.tile) {
      const across = picture.columns[c]!.tiles!, down = picture.rows[r]!.tiles!;
      const w = letterLength(across.letter) * plan.unit, h = letterLength(down.letter) * plan.unit;
      for (let j = 0; j < down.count; j += 1) for (let i = 0; i < across.count; i += 1) drawTile(group, { x: box.x + i * w, y: box.y + j * h, width: w, height: h }, cell.tile.kind, cell.tile.sign);
      return;
    }
    textAt(group, box.x + box.width / 2, box.y + box.height / 2, plan.cellFont, "area-cell-text").textContent = cell.hidden ? "?" : cell.text;
  }));
  // The remainder's column (side): its own colour, its value, 余 above it.
  if (picture.remainder && plan.remainder) {
    const box = plan.remainder, cell = picture.remainder.cell;
    const group = element("g", { "data-cell": "remainder" }, `area-cell area-remainder${cell.filled ? " area-filled" : " area-empty"}`);
    group.append(element("rect", { x: box.x, y: box.y, width: box.width, height: box.height }, "area-cell-box"));
    if (cell.filled && picture.tiles === "units" && plan.unit && picture.remainder.units) {
      for (let j = 0; j < picture.remainder.units; j += 1) group.append(element("rect", { x: box.x + 2, y: box.y + j * plan.unit + 2, width: plan.unit - 4, height: plan.unit - 4 }, "area-remainder-unit"));
    }
    if (cell.filled) {
      const text = cell.hidden ? "?" : cell.text;
      if (picture.tiles === "units") badge(group, box, text, plan.cellFont);
      else textAt(group, box.x + box.width / 2, box.y + box.height / 2, plan.cellFont, "area-cell-text").textContent = text;
    }
    svg.append(group);
    const head = textAt(svg, box.x + box.width / 2, plan.rect.y - plan.labelFont, plan.labelFont, "area-label area-remainder-label");
    words(context, head, (text) => { head.textContent = text(AREA_MODEL_WORDS.remainder); });
  }
  // The parts' lines over the cells, and the rectangle.
  for (const column of plan.columns.slice(1)) svg.append(element("line", { x1: column.x, y1: rect.y, x2: column.x, y2: rect.y + rect.height }, picture.split?.axis === "columns" ? "area-line area-split-line" : "area-line"));
  if (plan.remainder) svg.append(element("line", { x1: plan.remainder.x, y1: rect.y, x2: plan.remainder.x, y2: rect.y + rect.height }, "area-line"));
  for (const row of plan.rows.slice(1)) svg.append(element("line", { x1: rect.x, y1: row.y, x2: rect.x + rect.width, y2: row.y }, picture.split?.axis === "rows" ? "area-line area-split-line" : "area-line"));
  svg.append(element("rect", { x: rect.x, y: rect.y, width: rect.width, height: rect.height }, "area-rect"));
  // The parts' labels: above each column, left of each row; ? when the part is the answer kept back.
  picture.columns.forEach((side, c) => {
    if (!side.text) return;
    const box = plan.columns[c]!;
    textAt(svg, box.x + box.width / 2, plan.rect.y - plan.labelFont, plan.labelFont, `area-label${side.negative ? " area-label-negative" : ""}`).textContent = side.hidden ? "?" : side.text;
  });
  picture.rows.forEach((side, r) => {
    if (!side.text) return;
    const box = plan.rows[r]!;
    textAt(svg, rect.x - 8, box.y + box.height / 2, plan.labelFont, `area-label${side.negative ? " area-label-negative" : ""}`, "end").textContent = side.hidden ? "?" : side.text;
  });
  // The line under the rectangle (always kept): the total, quotient or factors, ? while kept back.
  const line = textAt(svg, plan.width / 2, plan.total.y + plan.total.height / 2, plan.totalFont, "area-total");
  const { source, values } = areaTotalLine(picture.total);
  words(context, line, (text) => { line.textContent = text(source, values); });
}

/** A partial product on unit squares: in a small box, so the squares' lines do not cross it. */
function badge(parent: Element, box: { x: number; y: number; width: number; height: number }, text: string, font: number): void {
  const size = Math.min(font, box.height * 0.6);
  const w = Math.min(box.width - 4, text.length * size * 0.62 + 10), h = Math.min(box.height - 4, size + 8);
  parent.append(element("rect", { x: box.x + (box.width - w) / 2, y: box.y + (box.height - h) / 2, width: Math.max(0, w), height: Math.max(0, h), rx: 4 }, "area-badge"));
  textAt(parent, box.x + box.width / 2, box.y + box.height / 2, size, "area-cell-text").textContent = text;
}
