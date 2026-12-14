// Test fixtures only (owner 2026-12-14, decision 0043 §19): every chance outcome row states `event`. Rows written
// before that rule leave it out where it is false (marked) or where the rule decides; `stated` writes it as the model
// now must: false when the event is marked and the row is not, else the rule's own answer for the row.
import type { JsonObject } from "../../core/src/types.js";
import { chanceInEvent, type ChanceRow } from "../src/index.js";

export function stated<T>(args: T): T {
  if (!args || typeof args !== "object" || Array.isArray(args)) return args;
  const object = args as unknown as JsonObject;
  if (!Array.isArray(object.outcomes)) return args;
  const marked = object.condition === undefined || object.condition === "marked";
  const outcomes = object.outcomes.map((row) => {
    if (!row || typeof row !== "object" || Array.isArray(row) || "event" in row) return row;
    const number = typeof (row as JsonObject).number === "number" ? (row as JsonObject).number as number : undefined;
    return { ...row, event: marked ? false : chanceInEvent(object, { number } as unknown as ChanceRow) };
  });
  return { ...object, outcomes } as unknown as T;
}
