/**
 * What the number line components share (decision 0039): numbers written on a stated unit (§2), exact fractions,
 * the way a card writes a number, and the line's frame. Imports nothing at run time but the number line's program.
 */
import type { JsonObject } from "../../core/src/types.js";
import { NUMBER_LINE_LIMITS, type NumberLineContent } from "./number-line.js";

/** The math plugin version that introduced the number line components. */
export const NUMBER_LINE_COMPONENTS_PLUGIN_VERSION = "0.22.0";

/** The units a number is written on (§2): whole numbers, decimals to three places, or fractions with this denominator. */
export const NUMBER_LINE_UNITS: readonly string[] = Object.freeze([
  "1", "0.1", "0.01", "0.001",
  ...Array.from({ length: 23 }, (_, index) => `1/${index + 2}`),
]);

/** A value's largest size: a line's span stays within the number line's 1,000,000. */
export const NUMBER_LINE_MAGNITUDE = 100_000;
/** How far from a multiple of its unit a written value may be, as a share of the unit (§2: 0.33 for 1/3). */
export const UNIT_TOLERANCE = 0.05;
/** Labels the lesson writes: at most this many characters. */
export const NUMBER_LINE_LABEL_LENGTH = 24;

/** An exact rational n/d, d > 0, in lowest terms, the sign on n. */
export interface Exact { n: number; d: number }

const gcd = (a: number, b: number): number => { let x = Math.abs(a), y = Math.abs(b); while (y) [x, y] = [y, x % y]; return x || 1; };
export const lcm = (a: number, b: number): number => Math.abs(a / gcd(a, b) * b);

export function exact(n: number, d = 1): Exact {
  if (d < 0) { n = -n; d = -d; }
  const common = gcd(n, d);
  return { n: n / common, d: d / common };
}
export const add = (a: Exact, b: Exact): Exact => exact(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Exact, b: Exact): Exact => exact(a.n * b.d - b.n * a.d, a.d * b.d);
export const times = (a: Exact, k: number): Exact => exact(a.n * k, a.d);
export const over = (a: Exact, k: number): Exact => exact(a.n, a.d * k);
export const divide = (a: Exact, b: Exact): Exact => exact(a.n * b.d, a.d * b.n);
export const compare = (a: Exact, b: Exact): number => a.n * b.d - b.n * a.d;
export const valueOf = (a: Exact): number => a.n / a.d;
export const absolute = (a: Exact): Exact => ({ n: Math.abs(a.n), d: a.d });
export const isWhole = (a: Exact): boolean => a.d === 1;

/** How a unit writes its numbers. */
export type UnitKind = "whole" | "decimal" | "fraction";
export interface Unit { text: string; kind: UnitKind; denominator: number; places: number }

/** The unit as written ("1", "0.01", "1/4"); a value not in the list reads as "1". */
export function unitOf(raw: unknown): Unit {
  const text = typeof raw === "string" && NUMBER_LINE_UNITS.includes(raw) ? raw : "1";
  if (text === "1") return { text, kind: "whole", denominator: 1, places: 0 };
  if (text.startsWith("0.")) { const places = text.length - 2; return { text, kind: "decimal", denominator: 10 ** places, places }; }
  return { text, kind: "fraction", denominator: Number(text.slice(2)), places: 0 };
}

/** The multiple of the unit a written value stands for, if it is close enough to one (§2). */
export function onUnit(value: unknown, unit: Unit): Exact | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  const scaled = value * unit.denominator;
  const k = Math.round(scaled);
  return Math.abs(scaled - k) <= UNIT_TOLERANCE + 1e-9 ? exact(k, unit.denominator) : undefined;
}

/** The value as an exact number, falling back to the nearest multiple (a call is checked by `valid` first). */
export const exactOf = (value: unknown, unit: Unit): Exact => onUnit(value, unit) ?? exact(Math.round((Number(value) || 0) * unit.denominator), unit.denominator);

/**
 * A number written as text, exactly as the question writes it (owner 2026-12-09, decision 0039 §2 amended): a whole
 * number ("12", "−3", "+5"), a decimal to three places ("0.75", ".5", "2.50"), a fraction with a denominator 2 to 24
 * ("3/4", "6/8", "7/3", "−1/2") or a mixed number ("1 3/4"). Its unit is the one it is written on: 6/8 stays eighths,
 * 2.50 hundredths. A minus may be "-", "−" or "–"; spaces around "/" and a full-width "／" are read. Anything else
 * (words, "50%", "½", four decimal places, a twenty-fifth) is not read, and the words say how to write it.
 */
export function readWrittenNumber(raw: unknown): { value: Exact; unit: Unit } | { problem: string } {
  const how = "write the number as the question writes it, such as 3, −2, 0.75, 3/4 or 1 3/4";
  if (typeof raw !== "string") return { problem: how };
  const text = raw.trim().replace(/[−–]/gu, "-").replace(/／/gu, "/").replace(/\s*\/\s*/gu, "/").replace(/\s+/gu, " ");
  const sign = (mark: string | undefined) => (mark === "-" ? -1 : 1);
  let match = /^([+-])?(\d+)$/u.exec(text);
  if (match) return { value: exact(sign(match[1]) * Number(match[2])), unit: unitOf("1") };
  match = /^([+-])?(\d*)\.(\d+)$/u.exec(text);
  if (match) {
    const places = match[3]!.length;
    if (places > 3) return { problem: `"${raw}" has more than three decimal places: ${how} (a third is 1/3)` };
    return { value: exact(sign(match[1]) * Number(`${match[2] || "0"}${match[3]}`), 10 ** places), unit: unitOf(`0.${"0".repeat(places - 1)}1`) };
  }
  match = /^([+-])?(?:(\d+) )?(\d+)\/(\d+)$/u.exec(text);
  if (match) {
    const whole = match[2] === undefined ? 0 : Number(match[2]), numerator = Number(match[3]), denominator = Number(match[4]);
    if (denominator < 1 || denominator > 24) return { problem: `"${raw}" has a denominator of ${denominator}: a number line cuts a whole into 1 to 24 parts` };
    if (match[2] !== undefined && numerator >= denominator) return { problem: `"${raw}" is not a mixed number (its fraction is not less than 1): ${how}` };
    const value = exact(sign(match[1]) * (whole * denominator + numerator), denominator);
    return { value, unit: unitOf(denominator === 1 ? "1" : `1/${denominator}`) };
  }
  return { problem: `"${raw}" is not a number as written: ${how}` };
}

/**
 * The one unit a line cuts so every number lies on a tick (decision 0039 §2 amended): the finest of the units written,
 * when they are alike (wholes and decimals: the most places; fractions: the least common denominator, at most 24); a
 * decimal beside a fraction joins the fractions by its value (0.5 beside 1/3 is sixths). Undefined when no unit of the
 * line holds them all.
 */
export function lineUnitOf(numbers: ReadonlyArray<{ value: Exact; unit: Unit }>): Unit | undefined {
  if (!numbers.length) return unitOf("1");
  if (numbers.every((each) => each.unit.kind !== "fraction")) return unitOf(numbers.reduce((best, each) => (each.unit.places > best.places ? each.unit : best), unitOf("1")).text);
  const denominator = numbers.reduce((common, each) => lcm(common, each.unit.kind === "fraction" ? each.unit.denominator : each.value.d), 1);
  return denominator <= 24 ? unitOf(denominator === 1 ? "1" : `1/${denominator}`) : undefined;
}

/**
 * A point's name (owner 2026-12-09, as fraction strips' amendment 1): its label, unless the label is only a number
 * ("0.37", "1/2", "−3", "1 3/4"). The card writes the number itself, and a learner's drag changes it while a label
 * stays fixed, so a name that is a number would repeat it or go stale. A label with words ("Ana", "Home") is kept.
 */
const NUMBER_ONLY = /^\s*[+\-−–]?\s*(\d+(\.\d+)?|\.\d+|(\d+\s+)?\d+\s*[/／⁄]\s*\d+)\s*$/u;
export function pointNameOf(raw: unknown): string | undefined {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  return NUMBER_ONLY.test(raw) ? undefined : raw.trim().slice(0, NUMBER_LINE_LABEL_LENGTH);
}

type Fail = (path: string, message: string) => never;
type Read = { value: Exact; unit: Unit; held?: boolean };
/**
 * A number field as written (text, read) or as held (a number on `unit`, left as it is: `valid` judges whether it is on
 * its unit); undefined when absent.
 */
function readField(raw: unknown, unit: Unit, fail: Fail, at: string): Read | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw === "number") return { value: exactOf(raw, unit), unit, held: true };
  const read = readWrittenNumber(raw);
  if ("problem" in read) fail(at, read.problem);
  return read as Read;
}

/**
 * One line's numbers read (steps, skips: decision 0039 §2 amended): every field written as text is read, those held as
 * numbers stay on the line's unit, and the line's `unit` becomes the one that holds them all (`lineUnitOf`). Fields are
 * names (`start`) or a rows field (`moves.by`).
 */
export function readLineNumbers(args: JsonObject, fields: readonly string[], fail: Fail, at: string): JsonObject {
  const unit = unitOf(args.unit);
  const out: JsonObject = { ...args };
  const places: Array<{ set: (value: number) => void; read: Read }> = [];
  for (const field of fields) {
    const [name, inner] = field.split(".");
    if (inner) {
      const rows = Array.isArray(args[name!]) ? (args[name!] as JsonObject[]).map((row) => ({ ...row })) : undefined;
      if (!rows) continue;
      out[name!] = rows;
      rows.forEach((row, index) => {
        const read = readField(row[inner], unit, fail, `${at}/${name}/${index}/${inner}`);
        if (read) places.push({ set: (value) => { row[inner] = value; }, read });
      });
    } else {
      const read = readField(args[name!], unit, fail, `${at}/${name}`);
      if (read) places.push({ set: (value) => { out[name!] = value; }, read });
    }
  }
  const line = lineUnitOf(places.map((place) => place.read));
  if (!line) fail(at, `the numbers ${places.map((place) => writeNumber(place.read.value, place.read.unit)).join(", ")} need a line cut into more than 24 parts: one number line cannot show them all on its ticks`);
  for (const place of places) if (!place.read.held) place.set(valueOf(place.read.value));
  if (places.some((place) => !place.read.held)) out.unit = line!.text;
  return out;
}

/** Each row's number read (points, names: decision 0039 §2 amended): a row's `unit` is the one its number is written on. */
export function readRowNumbers(args: JsonObject, rowsName: string, field: string, fail: Fail, at: string): JsonObject {
  if (!Array.isArray(args[rowsName])) return args;
  return {
    ...args,
    [rowsName]: (args[rowsName] as JsonObject[]).map((row, index) => {
      const read = readField(row[field], unitOf(row.unit), fail, `${at}/${rowsName}/${index}/${field}`);
      return read && !read.held ? { ...row, [field]: valueOf(read.value), unit: read.unit.text } : row;
    }),
  };
}

/** A held number as text on its unit (what Coach tells a later section); undefined when the address holds none. */
export function writtenText(raw: unknown, unit: Unit, mixed = false): string | undefined {
  return typeof raw === "number" && Number.isFinite(raw) ? writeNumber(exactOf(raw, unit), unit, mixed).replace(/−/gu, "-") : undefined;
}

/** The text of the number an address holds (`start`, `moves.r1.by`), on the line's unit or its row's (`values.r1.value`). */
export function addressText(args: JsonObject, path: string): string | undefined {
  const [name, rowName, field, ...rest] = path.split(".");
  const mixed = args.mixed === true;
  if (rowName === undefined) return writtenText(args[name!], unitOf(args.unit), mixed);
  if (!field || rest.length || !Array.isArray(args[name!])) return undefined;
  const row = (args[name!] as JsonObject[]).find((each) => each.name === rowName);
  if (!row) return undefined;
  return writtenText(row[field], unitOf(row.unit ?? args.unit), mixed);
}

/** Whether a value written on this unit is close enough to a multiple of it; the refusal's words when not. */
export function unitProblem(value: unknown, unit: Unit, what: string): string | undefined {
  if (typeof value !== "number") return undefined;
  if (onUnit(value, unit)) return undefined;
  return `${what} is ${value}, which is not a whole number of ${unit.text} (the unit written): write it on its unit, such as ${unit.kind === "fraction" ? `${(2 / unit.denominator).toFixed(4)} for 2/${unit.denominator}` : unit.text}`;
}

/** Decimal places that write a value exactly, when it has a short decimal (at most 6); undefined otherwise. */
export function exactPlaces(value: Exact): number | undefined {
  let rest = value.d;
  let twos = 0, fives = 0;
  while (rest % 2 === 0) { rest /= 2; twos += 1; }
  while (rest % 5 === 0) { rest /= 5; fives += 1; }
  if (rest !== 1) return undefined;
  const places = Math.max(twos, fives);
  return places <= 6 ? places : undefined;
}

const minus = (text: string) => text.replace("-", "−");

/** A decimal with exactly the places needed (never more than `most`), a minus sign, no trailing zeros. */
function decimalText(value: Exact, most = 6): string {
  const places = Math.min(exactPlaces(value) ?? most, most);
  const text = valueOf(value).toFixed(places).replace(/(\.\d*?)0+$/u, "$1").replace(/\.$/u, "");
  return text === "-0" ? "0" : minus(text);
}

/**
 * A fraction as text: "3/4", "−5/2", or mixed "1 1/2"; a whole number as itself. Over `denominator` when given and
 * the value is a whole number of its parts (6/8 stays 6/8 on eighths, as the line's ticks count them); else in
 * lowest terms.
 */
export function fractionText(value: Exact, mixed = false, denominator?: number): string {
  if (value.d === 1) return minus(String(value.n));
  const d = denominator !== undefined && denominator % value.d === 0 ? denominator : value.d;
  const sign = value.n < 0 ? "−" : "";
  const size = Math.abs(value.n) * (d / value.d);
  if (mixed && size > d) {
    const whole = Math.floor(size / d), rest = size % d;
    return `${sign}${whole} ${rest}/${d}`;
  }
  return `${sign}${size}/${d}`;
}

/**
 * A number as the card writes it on a unit (§2): a whole number plainly; on a decimal unit with the places it needs;
 * on a fraction unit as a fraction over the unit's denominator when it is a whole number of those parts (6/8), else
 * in lowest terms (a jump of 7/3 worked out on halves), mixed when asked. A value with no short decimal on a decimal unit is written as a fraction.
 */
export function writeNumber(value: Exact, unit: Unit, mixed = false): string {
  if (unit.kind === "fraction") return fractionText(value, mixed, unit.denominator);
  if (value.d === 1) return minus(String(value.n));
  if (exactPlaces(value) !== undefined) return decimalText(value);
  return fractionText(value, mixed);
}

/** A decimal that may not end (1/3): "≈ 0.333" on the card, exact "0.333…" in the facts. */
export function decimalName(value: Exact): { card: string; fact: string } {
  const places = exactPlaces(value);
  if (places !== undefined) { const text = decimalText(value); return { card: text, fact: text }; }
  const text = minus(valueOf(value).toFixed(3));
  return { card: `≈ ${text}`, fact: `${text}…` };
}

/** A percent of a value, exact when it has a short decimal (75%), else rounded with ≈ on the card. */
export function percentName(value: Exact): { card: string; fact: string } {
  const hundredfold = times(value, 100);
  const places = exactPlaces(hundredfold);
  if (places !== undefined) { const text = `${decimalText(hundredfold)}%`; return { card: text, fact: text }; }
  const text = minus(valueOf(hundredfold).toFixed(1));
  return { card: `≈ ${text}%`, fact: `${valueOf(hundredfold).toFixed(3).replace("-", "−")}…%` };
}

/** The ticks the frame names: its range, and the number line's tick fields. */
export interface LineFrame { range: { min: number; max: number }; ticks: NonNullable<NumberLineContent["ticks"]> }

const NICE = [1, 2, 5];
/** The smallest 1, 2 or 5 × 10ⁿ at least `raw`. */
function niceAtLeast(raw: number): number {
  const power = 10 ** Math.floor(Math.log10(raw));
  for (const factor of [...NICE, 10]) {
    const candidate = Number((factor * power).toPrecision(12));
    if (candidate >= raw * (1 - 1e-9)) return candidate;
  }
  return Number((10 * power).toPrecision(12));
}
const multipleOf = (value: number, step: number) => Math.abs(value / step - Math.round(value / step)) <= 1e-9 * Math.max(1, Math.abs(value / step));

/**
 * A line for these values (§4–§7): fractions count each whole in the parts every fraction needs (at most 24); whole
 * numbers and decimals count in 1, 2 or 5 × 10ⁿ, about ten steps, cut into the parts the values need. Zero is shown
 * when it is near; the ends land on steps. `fraction` says the card writes fractions; `mixed`, mixed numbers.
 */
export function planLineFrame(values: readonly Exact[], options: { fraction: boolean; mixed?: boolean; from?: number; to?: number }): LineFrame {
  const numbers = values.map(valueOf);
  let lo = Math.min(...numbers, options.from ?? Infinity), hi = Math.max(...numbers, options.to ?? -Infinity);
  if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
  if (options.fraction) {
    const parts = values.reduce((common, value) => lcm(common, value.d), 1);
    let min = Math.floor(lo + 1e-9), max = Math.ceil(hi - 1e-9);
    if (max <= min) max = min + 1;
    if (min > 0 && min <= 2) min = 0;
    if (max < 0 && max >= -2) max = 0;
    const span = max - min;
    const subdivisions = parts <= NUMBER_LINE_LIMITS.subdivisions && span * parts <= NUMBER_LINE_LIMITS.ticks ? parts
      : [24, 12, 10, 8, 6, 5, 4, 3, 2].find((count) => parts % count === 0 && span * count <= NUMBER_LINE_LIMITS.ticks) ?? 1;
    if (span <= 60) {
      return { range: { min, max }, ticks: { step: 1, subdivisions, labels: "all", format: options.mixed ? "mixed" : "fraction" } };
    }
  }
  const finest = values.reduce((most, value) => Math.max(most, value.d), 1);
  const grid = 1 / finest;
  const span = hi - lo;
  const step = niceAtLeast(Math.max(span / 10, grid, 1e-6));
  let min = Math.floor(lo / step + 1e-9) * step, max = Math.ceil(hi / step - 1e-9) * step;
  if (max <= min) max = min + step;
  if (min > 0 && min <= 2 * step) min = 0;
  if (max < 0 && max >= -2 * step) max = 0;
  min = Number(min.toPrecision(12)); max = Number(max.toPrecision(12));
  const subdivisions = [1, 2, 4, 5, 10].find((count) => numbers.every((value) => multipleOf(value, step / count))
    && (max - min) / (step / count) <= NUMBER_LINE_LIMITS.ticks) ?? ((max - min) / (step / 10) <= NUMBER_LINE_LIMITS.ticks && step / 10 >= grid * (1 - 1e-9) ? 10 : 1);
  const unit = step / subdivisions;
  const format = options.fraction ? (options.mixed ? "mixed" : "fraction") : Number.isInteger(unit) ? "integer" : "decimal";
  if (options.fraction && !Number.isInteger(unit)) {
    // A long line of fractions counts in whole steps and draws the fractions between them.
    return { range: { min, max }, ticks: { step, subdivisions: 1, labels: "all", format: "integer" } };
  }
  return { range: { min, max }, ticks: { step, subdivisions, labels: "all", format } };
}

/**
 * Room around a line's values for the learner's sliders (decision 0039 §8, amended): a quarter of the values' span on each side,
 * at least two steps of the unit (or `least`, as a skips line asks: one more jump, and one more unit on every jump), so a start can move and
 * a jump, a count or a size can grow as well as shrink. A line
 * whose values are all at or above 0 stays there (and all at or below 0 likewise): the room never brings in negative
 * numbers a lesson did not draw. The room depends on the lesson's values only, never on a learner's.
 */
export function lineRoom(values: readonly Exact[], unitStep: number, least = 2 * unitStep, share = 1 / 4): { from: number; to: number } {
  const numbers = values.map(valueOf);
  const lo = Math.min(...numbers), hi = Math.max(...numbers);
  const pad = Math.max((hi - lo) * share, 2 * unitStep, least);
  return { from: lo >= 0 ? Math.max(0, lo - pad) : lo - pad, to: hi <= 0 ? Math.min(0, hi + pad) : hi + pad };
}

/**
 * A frame with room (lineRoom) when it still puts every value on a tick; else the frame fitted to the values, as
 * planLineFrame plans it. Ends a lesson's frame already has (`from`, `to`, when a lesson set widens it) are kept.
 */
export function planRoomyFrame(values: readonly Exact[], unitStep: number, options: { fraction: boolean; mixed?: boolean; from?: number; to?: number }, least?: number): LineFrame {
  const room = lineRoom(values, unitStep, least);
  const roomy = planLineFrame(values, { ...options, from: Math.min(room.from, options.from ?? Infinity), to: Math.max(room.to, options.to ?? -Infinity) });
  return frameHolds(roomy, values) ? roomy : planLineFrame(values, options);
}

/** The line's smallest tick, in value units. */
export const frameUnit = (frame: LineFrame): number => (frame.ticks.step ?? 1) / (frame.ticks.subdivisions ?? 1);

/** Whether every value is on the line and on a tick the frame draws. */
export function frameHolds(frame: LineFrame, values: readonly Exact[]): boolean {
  const unit = frameUnit(frame);
  return values.every((value) => {
    const number = valueOf(value);
    return number >= frame.range.min - 1e-9 && number <= frame.range.max + 1e-9 && multipleOf(number, unit);
  });
}

/** Whether every value is on the line (between its ends). */
export const frameReaches = (frame: LineFrame, values: readonly Exact[]): boolean =>
  values.every((value) => valueOf(value) >= frame.range.min - 1e-9 && valueOf(value) <= frame.range.max + 1e-9);

/** A value as the number line card takes it: a number when it has a short decimal, else an exact fraction string. */
export function cardValue(value: Exact): number | string {
  if (value.d === 1) return value.n;
  if (exactPlaces(value) !== undefined) return Number(valueOf(value).toPrecision(12));
  return `${value.n}/${value.d}`;
}

/**
 * The frame for the lesson's values: `previous` kept while it reaches them, else planned again around them and the
 * old ends (0016's rule: only wider), recorded once. A learner's values never re-plan it (decision 0032 §1).
 */
export function settleLineFrame(values: readonly Exact[], previous: JsonFrame | undefined, plan: (values: readonly Exact[], from?: number, to?: number) => LineFrame, options: { room?: (values: readonly Exact[]) => { from: number; to: number } } = {}): { frame: LineFrame; changed: boolean; why?: "off" | "room" } {
  const planned = plan(values);
  if (!previous) return { frame: planned, changed: false };
  const frame = previous as unknown as LineFrame;
  // A frame that reaches the values is kept as it is, ticks and all: a value between two ticks is named by its point.
  // With room (steps, skips: §8), it must also hold the least room the values need (`room`: two units each side, a skips
  // line one more unit on every jump), so a lesson's set never leaves the learner a control of one value; when it does
  // not, the line is planned again with its full room.
  const reaches = frameReaches(frame, values);
  const least = options.room?.(values);
  const roomy = !least || (frame.range.min <= least.from + 1e-9 && frame.range.max >= least.to - 1e-9);
  if (reaches && roomy) return { frame, changed: false };
  const widened = plan(values, frame.range.min, frame.range.max);
  if (JSON.stringify(widened) === JSON.stringify(frame)) return { frame, changed: false };
  return { frame: widened, changed: true, why: reaches ? "room" : "off" };
}
/** The record's reason when a lesson's set widens a line (§8). */
export const SETTLE_REASONS = {
  off: "a number the lesson set lies off the line or between its ticks",
  room: "a number the lesson set leaves the learner no room on the line",
} as const;
type JsonFrame = Record<string, unknown>;

/** A learner's slider for a value on a unit, inside the frame: number limits stepping in the unit. */
export function unitLimits(frame: LineFrame, unit: Unit, low = frame.range.min, high = frame.range.max): { type: "number"; min: number; max: number; step: number; written: { min: string; max: string; step: string } } | undefined {
  const step = 1 / unit.denominator;
  const min = Math.ceil(low / step - 1e-9) * step, max = Math.floor(high / step + 1e-9) * step;
  if (!(max >= min)) return undefined;
  const text = (k: number) => writeNumber(exact(k, unit.denominator), unit).replace(/−/gu, "-");
  return {
    type: "number", min: Number(min.toPrecision(12)), max: Number(max.toPrecision(12)), step: Number(step.toPrecision(12)),
    // As text on the unit, for what Coach tells a later section (0.333… is 1/3).
    written: { min: text(Math.round(min / step)), max: text(Math.round(max / step)), step: text(1) },
  };
}
