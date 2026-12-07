/**
 * A data-chart component's table in the web runtime (decision 0034 §2). Where it goes and how big it is are decided
 * here once, for the board's layout (the card's size) and for the view (where the table is drawn):
 * - with room kept (the lesson has shown the table: `table_space`), beside the chart in a column of its own, or under
 *   it when the board's size makes the chart larger that way; the board's size decides, never a learner's action;
 * - without (the learner opened it on a card whose lesson never did), floating over the card, which keeps its size.
 * The table's size follows from its shape (how many rows or values) and its place only, never from what is shown.
 */
import { bindUi, ui } from "./ui-localization.js";

/** The table's column beside the chart, and the gap between them (board units). */
export const TABLE_COLUMN_WIDTH = 200;
export const TABLE_GAP = 16;
const HEAD = 28;
const ROW = 24;
const PADDING = 8;
/** The camera's largest automatic zoom (camera.ts): a card it can frame at more than this is shown at this. */
const MAX_FIT_SCALE = 1.3;

export type TablePlacement = "beside" | "below";
export interface TableShape { kind: "rows" | "grid"; count: number }
interface Size { width: number; height: number }

/** A presented node's table shape: from the room its frame keeps, else from the table shown now. */
export function tableShapeOf(node: Record<string, any>): TableShape | undefined {
  const space = node.table_space;
  if (space && typeof space === "object" && (space.kind === "rows" || space.kind === "grid") && Number.isInteger(space.count)) return { kind: space.kind, count: space.count };
  const table = node.component_table;
  if (table?.kind === "rows" && Array.isArray(table.rows)) return { kind: "rows", count: table.rows.length };
  if (table?.kind === "grid" && Array.isArray(table.values)) return { kind: "grid", count: table.values.length };
  return undefined;
}

/** How many values a dot plot's grid puts on a line: four in the column beside the chart, ten under it. */
export function gridColumns(placement: TablePlacement | "float"): number {
  return placement === "below" ? 10 : 4;
}

/** The table's size at its place: rows from its shape, never from what is shown. */
export function componentTableSize(shape: TableShape, placement: TablePlacement | "float", cardWidth: number): Size {
  const lines = shape.kind === "rows" ? shape.count : Math.ceil(shape.count / gridColumns(placement));
  return { width: placement === "below" ? cardWidth : TABLE_COLUMN_WIDTH, height: HEAD + lines * ROW + PADDING };
}

/** A card's size with its table's room: wider by the column beside, or taller by the table under. */
export function cardSizeWithTable(card: Size, shape: TableShape, placement: TablePlacement): Size {
  const table = componentTableSize(shape, placement, card.width);
  return placement === "beside"
    ? { width: card.width + TABLE_COLUMN_WIDTH + TABLE_GAP, height: Math.max(card.height, table.height + 2 * 17 + 4) }
    : { width: card.width, height: card.height + table.height + 12 };
}

/**
 * Beside or under: whichever lets the camera show the chart larger in the room a card has on this screen (`fit`, the
 * board's viewport less its margins), as the camera fits a card (largest zoom 1.3). Beside when the screen is not
 * known, or when both are as large.
 */
export function componentTablePlacement(card: Size, shape: TableShape, fit?: Size): TablePlacement {
  if (!fit || !(fit.width > 0) || !(fit.height > 0)) return "beside";
  const scale = (size: Size) => Math.min(MAX_FIT_SCALE, fit.width / size.width, fit.height / size.height);
  const beside = scale(cardSizeWithTable(card, shape, "beside"));
  const below = scale(cardSizeWithTable(card, shape, "below"));
  return below > beside + 1e-6 ? "below" : "beside";
}

/** The card's size as the layout measures it: its own, or with its table's room at the place this screen gives it. */
export function measureWithTable(node: Record<string, any>, card: Size, fit?: Size): Size {
  const space = node.table_space ? tableShapeOf(node) : undefined;
  return space ? cardSizeWithTable(card, space, componentTablePlacement(card, space, fit)) : card;
}

/**
 * Draws the card's table, or removes it: beside or under the chart where the frame keeps room, else floating over the
 * card. `card` is the card's size without the table, `fit` the room a card has on this screen (as the layout had).
 */
export function syncComponentTable(element: HTMLElement, node: Record<string, any>, card: Size, fit?: Size): void {
  element.querySelector(":scope > .component-table")?.remove();
  // A data attribute, not a class: the board sets the card's classes afresh on every render.
  delete element.dataset.tablePlacement;
  const shape = tableShapeOf(node);
  if (!shape) return;
  const reserved = Boolean(node.table_space);
  const placement: TablePlacement | "float" = reserved ? componentTablePlacement(card, shape, fit) : "float";
  if (reserved) element.dataset.tablePlacement = placement;
  const table = node.component_table;
  if (!table) return;
  const box = document.createElement("div");
  box.className = `component-table component-table-${placement === "float" ? "float" : "kept"}`;
  box.dataset.ollBoardInput = "ignore";
  box.dataset.ollInkInput = "ignore";
  const size = componentTableSize(shape, placement, card.width);
  if (placement !== "float") box.style.minHeight = `${size.height}px`;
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
    const columns = gridColumns(placement);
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
  // Floating, it opens under the card's own buttons (a plot's Explore, Restore, Expand), never over them.
  if (placement === "float") {
    const toolbar = element.querySelector<HTMLElement>(".plot-toolbar");
    if (toolbar) {
      let top = toolbar.offsetHeight;
      for (let at: HTMLElement | null = toolbar; at && at !== element; at = at.offsetParent as HTMLElement | null) top += at.offsetTop;
      box.style.top = `${Math.round(top + 8)}px`;
    }
  }
}
