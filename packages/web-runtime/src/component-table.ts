/**
 * A data-chart component's table in the web runtime (decision 0034 §2, 修订 2). One path, whoever switched it on (the
 * lesson or the learner): while the table is shown it is drawn inside the bottom of the card, under the chart at the
 * card's width, and the card is that much taller, so the board moves what is below it down; nothing covers the chart's
 * dots, ticks or buttons. Switched off, the card is its own size again. The table's size follows from its shape (how
 * many rows or values, fixed for a card) only, never from what is written in it: a drag or a slider never resizes the
 * card. The layout (the card's size) and the view (where the table is drawn) both take it from here.
 */
import { bindUi, ui } from "./ui-localization.js";

/** The gap between the chart and the table under it (board units). */
export const TABLE_GAP = 12;
const HEAD = 28;
const ROW = 24;
const PADDING = 8;
/** How many values a dot plot's grid puts on a line. */
export const GRID_COLUMNS = 10;

export interface TableShape { kind: "rows" | "grid"; count: number }
interface Size { width: number; height: number }

/** A presented node's table shape while its table is shown; none while it is off. */
export function tableShapeOf(node: Record<string, any>): TableShape | undefined {
  const table = node.component_table;
  if (table?.kind === "rows" && Array.isArray(table.rows)) return { kind: "rows", count: table.rows.length };
  if (table?.kind === "grid" && Array.isArray(table.values)) return { kind: "grid", count: table.values.length };
  return undefined;
}

/** The table's size under the chart: the card's width, and a line per row (a grid: per ten values), never what is shown. */
export function componentTableSize(shape: TableShape, cardWidth: number): Size {
  const lines = shape.kind === "rows" ? shape.count : Math.ceil(shape.count / GRID_COLUMNS);
  return { width: cardWidth, height: HEAD + lines * ROW + PADDING };
}

/** A card's size with its table under the chart: taller by the table and the gap above it. */
export function cardSizeWithTable(card: Size, shape: TableShape): Size {
  return { width: card.width, height: card.height + componentTableSize(shape, card.width).height + TABLE_GAP };
}

/** The card's size as the layout measures it: its own, or with its table under the chart while the table is shown. */
export function measureWithTable(node: Record<string, any>, card: Size): Size {
  const shape = tableShapeOf(node);
  return shape ? cardSizeWithTable(card, shape) : card;
}

/**
 * Draws the card's table under its chart while it is shown, or removes it. `card` is the card's width without the
 * table, as the layout measured it.
 */
export function syncComponentTable(element: HTMLElement, node: Record<string, any>, card: Pick<Size, "width">): void {
  element.querySelector(":scope > .component-table")?.remove();
  const shape = tableShapeOf(node);
  const table = node.component_table;
  if (!shape || !table) return;
  const box = document.createElement("div");
  box.className = "component-table";
  box.dataset.ollBoardInput = "ignore";
  box.dataset.ollInkInput = "ignore";
  box.style.minHeight = `${componentTableSize(shape, card.width).height}px`;
  const grid = document.createElement("table");
  const head = document.createElement("thead"), body = document.createElement("tbody");
  const cell = (row: HTMLElement, tag: "th" | "td", text: string, className = "") => {
    const each = document.createElement(tag);
    if (className) each.className = className;
    each.textContent = text;
    row.append(each);
    return each;
  };
  const heading = (row: HTMLElement, text: string | null, fallback: string, className = "", span = 1) => {
    const each = cell(row, "th", text ?? "", className);
    if (span > 1) each.colSpan = span;
    if (text === null) bindUi(element, each, `table-heading-${fallback}`, () => { each.textContent = ui(element, fallback); });
  };
  const top = document.createElement("tr");
  if (table.kind === "grid") {
    const columns = GRID_COLUMNS;
    heading(top, table.heading ?? null, "数值", "", columns);
    const values: string[] = Array.isArray(table.values) ? table.values : [];
    for (let start = 0; start < values.length; start += columns) {
      const row = document.createElement("tr");
      for (let index = start; index < start + columns; index += 1) cell(row, "td", values[index] ?? "", "component-table-number");
      body.append(row);
    }
    grid.classList.add("component-table-grid");
  } else {
    const [names, values] = Array.isArray(table.headings) ? table.headings : [null, null];
    heading(top, names ?? null, "名称");
    heading(top, values ?? null, "数值", "component-table-number");
    for (const [name, value] of (Array.isArray(table.rows) ? table.rows : []) as Array<[string, string]>) {
      const row = document.createElement("tr");
      cell(row, "td", name);
      cell(row, "td", value, "component-table-number");
      body.append(row);
    }
  }
  head.append(top);
  grid.append(head, body);
  box.append(grid);
  element.append(box);
}
