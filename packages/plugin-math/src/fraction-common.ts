/**
 * What the fraction components (decision 0037) share: the plugin version that introduced them, their bounds, and how
 * a card writes a fraction (one formatter for the picture and the facts: 3/4, 1 3/4, 2).
 */
import type { JsonObject } from "../../core/src/types.js";

/** The math plugin version that introduced `fraction_parts`, `fraction_strips` and `hundred_grid`. */
export const FRACTION_COMPONENTS_PLUGIN_VERSION = "0.21.0";
/** The version that made the hundred grid and the strips teaching instruments: `area`, `reveal` and `aligned` (decision 0049). */
export const TEACHING_INSTRUMENTS_PLUGIN_VERSION = "0.28.0";
/** The largest denominator a lesson writes (decision 0037 §2, §3). */
export const FRACTION_MAX_DENOMINATOR = 12;
/** The most wholes `fraction_parts` draws (decision 0037 §2, design decision 4). */
export const FRACTION_MAX_WHOLES = 6;
/** The most pieces one whole is cut into, after a recut or a common unit (decision 0037 §2, §3). */
export const FRACTION_MAX_PIECES = 24;
/** A whole's or a strip's name. */
export const FRACTION_LABEL_LENGTH = 24;

export const gcd = (a: number, b: number): number => {
  let x = Math.abs(a), y = Math.abs(b);
  while (y) [x, y] = [y, x % y];
  return x;
};
export const lcm = (a: number, b: number): number => (a && b ? (a / gcd(a, b)) * b : 0);

/** A fraction as written: numerator and denominator, with a whole number in front for a mixed number. */
export interface FractionForm { whole?: number; numerator?: number; denominator?: number }

/** n/d as written plainly: 3/4, 7/4, 0/4. */
export const plainForm = (numerator: number, denominator: number): FractionForm => ({ numerator, denominator });

/** n/d as a mixed number: 1 3/4; a whole number (8/4: 2); a proper fraction as it is (3/4). */
export function mixedForm(numerator: number, denominator: number): FractionForm {
  if (numerator < denominator) return { numerator, denominator };
  const whole = Math.floor(numerator / denominator), rest = numerator % denominator;
  return rest ? { whole, numerator: rest, denominator } : { whole };
}

/** A form as text, as the facts write it: "3/4", "1 3/4", "2". */
export function formText(form: FractionForm): string {
  const fraction = form.numerator !== undefined && form.denominator !== undefined ? `${form.numerator}/${form.denominator}` : "";
  return [form.whole !== undefined ? String(form.whole) : "", fraction].filter(Boolean).join(" ");
}

export const plainFractionText = (numerator: number, denominator: number): string => formText(plainForm(numerator, denominator));

/** An integer argument, rounded and kept in [min, max]; the fallback when it is missing. */
export function integerOf(value: unknown, fallback: number, min: number, max: number): number {
  const number = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(max, Math.max(min, number));
}

/** A short text argument, when there is one. */
export const textOf = (value: unknown): string | undefined => (typeof value === "string" && value.trim() ? value : undefined);

/**
 * A fraction strip's name (decision 0037 amendment 1): its label, unless the label is only a fraction ("3/4", " 3 / 4 ",
 * "3／4"). The strip's fraction is written on its right by the program, and a learner's drag changes it while a label
 * stays fixed, so a name that is a fraction would repeat it or contradict it. A label with words ("Ana's ribbon",
 * "3/4 cup", "四分之三") or a decimal ("0.75") is kept. The picture, the facts and the controls all read this one name.
 */
const FRACTION_ONLY = /^\s*\d+\s*[/／⁄]\s*\d+\s*$/u;
export const stripNameOf = (value: unknown): string | undefined => {
  const text = textOf(value);
  return text && !FRACTION_ONLY.test(text) ? text : undefined;
};

/** The frame's count for the card's size (decision 0037 §5): what the lesson draws; a lesson's set only widens it. */
export function settleCount(name: string, needed: number, previous: JsonObject | undefined, reason: string) {
  const before = Number(previous?.[name]) || 0;
  const count = Math.max(before, needed);
  const records = before && count !== before ? [{ field: name, from: { [name]: before }, to: { [name]: count }, reason }] : [];
  return { frame: { ...(previous ?? {}), [name]: count } as JsonObject, records };
}
