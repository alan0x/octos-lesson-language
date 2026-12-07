/**
 * A data-chart component's table (decision 0034 §2, 修订 2): the chart's own rows, changing with it. Every chart of
 * the family has `show_table`. While it is on, whether the lesson or the learner switched it, the table is drawn inside
 * the bottom of the card, under the chart; the card is taller by the table and what is below it moves down. Switched
 * off, the table and its room go. Nothing else resizes the card for the table: its size is its shape's (how many rows
 * or values, fixed for a card), never what is written in it, so a drag or a slider never changes it.
 */
import type { ComponentParameter } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { nameWithUnit } from "./data-chart.js";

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

/** What a derived picture adds for the table: the table while it is shown (`table`), nothing while it is off. */
export function tableDerived(args: JsonObject, table: () => ComponentTable): JsonObject {
  return args.show_table === true ? { table: table() as unknown as JsonObject } : {};
}

/**
 * A row's number in a table as the lesson gave it (review of #160): never rounded (up to twelve significant digits,
 * never in exponent form), written the chart's way (a minus sign, not a hyphen). A chart's own marks keep its format.
 */
export function formatTableNumber(value: number): string {
  const written = (Object.is(value, -0) ? 0 : value).toLocaleString("en-US", { useGrouping: false, maximumSignificantDigits: 12 });
  return written.startsWith("-") ? `−${written.slice(1)}` : written;
}

/** A heading from the lesson's words: the label, with its unit in brackets when there is one and it is not the label again. */
export function tableHeading(label: unknown, unit?: unknown): string | null {
  const text = typeof label === "string" && label.trim() ? label.trim() : "";
  if (!text) return null;
  return nameWithUnit(text, typeof unit === "string" ? unit : "");
}
