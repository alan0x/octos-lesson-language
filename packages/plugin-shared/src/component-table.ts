/**
 * A data-chart component's table (decision 0034 §2): the chart's own rows, beside the chart or under it, changing
 * with it. Every chart of the family has `show_table`. The room for the table is kept in the card's frame from the
 * lesson's first `show_table` on (the frame is settled on the lesson's sets only, so replay and seeking give the same
 * card); a table the learner opens on a card whose lesson never showed one floats over the card instead.
 *
 * The table is language-free: its headings are the lesson's own words (null: the view's word), its numbers written
 * as the lesson gave them (`formatTableNumber`), never rounded.
 */
import type { ComponentParameter, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";

/** The parameter every chart of the family has; `since` on the bar chart, which had none before (shared 0.4.0). */
export const SHOW_TABLE_PARAMETER: ComponentParameter = {
  name: "show_table", meaning: "a table of the chart's values next to the chart", type: "boolean", required: false, default: false, access: "adjustable",
};

/** One row per category or point: its name and its value. Rows not drawn yet are blank. */
export interface ComponentRowsTable {
  kind: "rows";
  /** The names' heading and the values' heading; null where the lesson gives none (the view writes its word). */
  headings: [string | null, string | null];
  rows: Array<[string, string]>;
}

/** A dot plot's values as they were measured, in a fixed grid; values not drawn yet are blank (0034 §2, question 5 (a)). */
export interface ComponentGridTable {
  kind: "grid";
  heading: string | null;
  values: string[];
}

export type ComponentTable = ComponentRowsTable | ComponentGridTable;

/** The frame's table room: kept once the lesson has shown the table, never for the learner's own switch. */
export function settleTableRoom(frame: JsonObject, previous: JsonObject | undefined, lesson: JsonObject | undefined): { frame: JsonObject; records: SettleRecord[] } {
  const kept = previous?.table === true || frame.table === true;
  if (kept || lesson?.show_table !== true) return { frame: kept && frame.table !== true ? { ...frame, table: true } : frame, records: [] };
  return {
    frame: { ...frame, table: true },
    records: previous ? [{ field: "table", from: {}, to: { table: true }, reason: "the lesson shows the table: the card keeps room for it from now on" }] : [],
  };
}

/** A table's shape: what kind and how many rows or values. Fixed for a card (rows are never added or removed). */
export interface ComponentTableShape { kind: "rows" | "grid"; count: number }

/**
 * What a derived picture adds for the table: the room kept and the table's shape (`table_space`, from the frame), and
 * the table while it is shown (`table`).
 */
export function tableDerived(args: JsonObject, frame: JsonObject, shape: ComponentTableShape, table: () => ComponentTable): JsonObject {
  return {
    ...(frame.table === true ? { table_space: { ...shape } as unknown as JsonObject } : {}),
    ...(args.show_table === true ? { table: table() as unknown as JsonObject } : {}),
  };
}

/**
 * A row's number in a table as the lesson gave it (review of #160): never rounded (up to twelve significant digits,
 * never in exponent form), written the chart's way (a minus sign, not a hyphen). A chart's own marks keep its format.
 */
export function formatTableNumber(value: number): string {
  const written = (Object.is(value, -0) ? 0 : value).toLocaleString("en-US", { useGrouping: false, maximumSignificantDigits: 12 });
  return written.startsWith("-") ? `−${written.slice(1)}` : written;
}

/** A heading from the lesson's words: the label, with its unit in brackets when there is one. */
export function tableHeading(label: unknown, unit?: unknown): string | null {
  const text = typeof label === "string" && label.trim() ? label.trim() : "";
  const units = typeof unit === "string" && unit.trim() ? unit.trim() : "";
  if (!text) return null;
  return units ? `${text} (${units})` : text;
}
