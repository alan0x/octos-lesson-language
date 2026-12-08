/**
 * What the counters-and-groups components (decision 0035) share: the plugin version that introduced them, how the
 * card writes a number (one formatter for the picture and the facts), and the record of a lesson value past its bound.
 */
import type { SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";

/** The math plugin version that introduced the four components (decision 0035 §10; 0.18.0 is the Fourier drawing's). */
export const COUNTERS_COMPONENTS_PLUGIN_VERSION = "0.19.0";

/** The derived picture's kind: the web runtime draws every one of the four as a `counters` card. */
export const COUNTERS_PICTURE_KIND = "counters";

/** A whole number as the card writes it, and as its facts' `text` says it: plain digits (12, 10000). */
export function countText(value: number): string {
  return String(Math.round(value));
}

/** A label's room on the card: the lesson's short text, hidden from the learner's controls. */
export const COUNTERS_LABEL_LENGTH = 64;

/**
 * The lesson's values past a bound the body draws at (decision 0035 §6: more crossed out than there are counters,
 * more groups shown or marked than exist, more dealt than the total), kept in the frame as `bounds`: each parameter
 * with the value the lesson wrote and the value drawn. A record is made when a lesson value newly settles at a
 * bound, or settles at another; a later set that leaves it as it was records nothing again. A learner's values never
 * reach `settle`: the picture draws them at the bound with no record.
 */
export function settleBounds(frame: JsonObject, previous: JsonObject | undefined, bounds: Record<string, { written: number; drawn: number }>, reason: (name: string) => string): { frame: JsonObject; records: SettleRecord[] } {
  const before = (previous?.bounds ?? {}) as Record<string, { written: number; drawn: number }>;
  const records: SettleRecord[] = [];
  for (const [name, bound] of Object.entries(bounds)) {
    const old = before[name];
    if (old && old.written === bound.written && old.drawn === bound.drawn) continue;
    records.push({ field: "bounds", from: old ? { [name]: { ...old } } : {}, to: { [name]: { ...bound } }, reason: reason(name) });
  }
  const { bounds: _old, ...rest } = frame;
  return { frame: Object.keys(bounds).length ? { ...rest, bounds: structuredClone(bounds) as unknown as JsonObject } : rest, records };
}

/**
 * One value that depends on another, settled to a bound in the same change (review of #164): when it is written and
 * past `bound`, it becomes `bound` (or `settled`, when given), with a record of the parameter's own name. A value
 * already within its range, or left out, is kept as it is.
 */
export function settleDependent(args: JsonObject, records: SettleRecord[], name: string, settled: (value: number) => number, reason: string): JsonObject {
  const value = args[name];
  if (typeof value !== "number") return args;
  const to = settled(value);
  if (to === value) return args;
  records.push({ field: name, from: { [name]: value }, to: { [name]: to }, reason });
  return { ...args, [name]: to };
}
