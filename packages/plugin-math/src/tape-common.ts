/**
 * What the tape components (decision 0036) share: the plugin version that introduced them, how a card writes an
 * amount (one formatter for the picture and the facts, decision 0036 §5), the two-decimal rule, and the sliders' reach
 * (§6). `part_whole` keeps 0035's whole numbers; its bar layout uses only the bar geometry (`tape-plan.ts`).
 */
import type { SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";

/** The math plugin version that introduced `compare_bars`, `unit_bars`, `ratio_table` and `part_whole`'s `layout`. */
export const TAPE_COMPONENTS_PLUGIN_VERSION = "0.20.0";

/** The largest amount a lesson writes (the owner's default, 2026-12-08). */
export const TAPE_MAX = 10_000;

/** A bar's or a quantity's name, and a unit: short text, hidden from the learner's controls. */
export const TAPE_LABEL_LENGTH = 32;
export const TAPE_UNIT_LENGTH = 12;

/** A number on a tape picture: its value (none: it cannot be found) and whether the program worked it out. */
export interface TapeNumber { value: number | null; unknown: boolean }
/** An equation or comparison as written: numbers and the signs between them. */
export type TapeTerm = TapeNumber | "+" | "−" | "=" | ">" | "<";

export const known = (value: number): TapeNumber => ({ value, unknown: false });
export const worked = (value: number | null): TapeNumber => ({ value, unknown: true });

/** Whether a value is written exactly with at most two decimal places. */
export function inHundredths(value: number): boolean {
  return Math.abs(value * 100 - Math.round(value * 100)) < 1e-6 * Math.max(1, Math.abs(value));
}

/** `value` in hundredths, exactly (the lesson's amounts have at most two decimal places). */
export const hundredths = (value: number): number => Math.round(value * 100);

/**
 * An amount as the card writes it, and as its facts' `text` says it (decision 0036 §5): at most two decimal places,
 * no trailing zeros (4.5, 12, 0.25); a worked-out value that two decimal places cannot write exactly is written
 * "≈ 3.33", never quietly rounded.
 */
export function amountText(value: number): string {
  const exact = inHundredths(value);
  let text = (Math.round(value * 100) / 100).toFixed(2);
  if (text.endsWith("00")) text = text.slice(0, -3);
  else if (text.endsWith("0")) text = text.slice(0, -1);
  if (text === "-0") text = "0";
  return exact ? text : `≈ ${text}`;
}

/** An amount with its unit after it (12 cm), as the card writes it. */
export const withUnit = (text: string, unit: string | undefined): string => (unit && text ? `${text} ${unit}` : text);

/**
 * The refusal of a call whose amounts have more than two decimal places (decision 0036 §5): the names and values to
 * check, in the order the call writes them.
 */
export function decimalsRefusal(entries: ReadonlyArray<readonly [string, unknown]>): { reason: string } | undefined {
  for (const [name, value] of entries) {
    if (typeof value === "number" && Number.isFinite(value) && !inHundredths(value)) {
      return { reason: `'${name}' is ${value}: amounts have at most two decimal places` };
    }
  }
  return undefined;
}

/**
 * The sliders' reach (decision 0036 §6, 0035's `part_whole` rule with hundredths): from 0 to twice the lesson's largest
 * number, rounded up to a round number (its leading digit's place), at least 10 and at most 10,000; in steps of the
 * largest power of ten, from 0.01, that divides every number of the lesson (4.5 and 12 move by 0.1, 40 and 70 by 10).
 * Every lesson number is on a step, so every one can be reached. A lesson of zeros only moves by 1.
 */
export function planTapeReach(numbers: readonly number[]): { max: number; step: number } {
  const largest = Math.max(0, ...numbers);
  const twice = 2 * largest;
  const place = twice > 0 ? 10 ** Math.floor(Math.log10(twice) + 1e-9) : 1;
  const max = Math.max(10, Math.min(TAPE_MAX, Math.ceil(twice / place - 1e-9) * place));
  const nonzero = numbers.filter((value) => value !== 0).map(hundredths);
  if (!nonzero.length) return { max, step: 1 };
  let step = 1;
  while (step < 1_000_000 && nonzero.every((value) => value % (step * 10) === 0)) step *= 10;
  return { max, step: step / 100 };
}

/**
 * The frame's reach for a lesson's numbers, and the record when a lesson's set widens it (0035's `part_whole`
 * settle): a set only widens the reach and makes the step finer, so a learner value on the old steps stays on a step.
 */
export function settleTapeReach(planned: { max: number; step: number }, previous: JsonObject | undefined): { reach: { max: number; step: number }; records: SettleRecord[] } {
  if (!previous || typeof previous.max !== "number" || typeof previous.step !== "number") return { reach: planned, records: [] };
  const before = { max: previous.max, step: previous.step };
  const reach = { max: Math.max(before.max, planned.max), step: Math.min(before.step, planned.step) };
  if (reach.max === before.max && reach.step === before.step) return { reach: before, records: [] };
  return { reach, records: [{ field: "reach", from: { ...before }, to: { ...reach }, reason: "a number the lesson set lies past the sliders' reach or between their steps" }] };
}

/** A slider on an amount, from `min` (0, or one step for a ratio's base) to the frame's reach. */
export function tapeSlider(frame: JsonObject, min: "zero" | "step" = "zero") {
  const step = Number(frame.step) > 0 ? Number(frame.step) : 1;
  return { type: "number" as const, min: min === "zero" ? 0 : step, max: Number(frame.max), step };
}

export const finiteOr = (value: unknown, fallback: number): number => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
