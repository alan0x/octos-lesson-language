/**
 * `math/scale_reading@1` (decision 0041 §4): a measuring jug, a dial scale, a thermometer or a straight scale, read at
 * one level or two. The model writes the readings as the question writes them and names the instrument with its unit
 * (`scale`, one choice: a jug in °C cannot be written) and what the question asks: `reading` (one level; reading it is
 * the question) or `change` (two levels; the change between them is the question). The program works out the range,
 * the marks, the marks a reading falls between, the change and a second unit; the answer is "?" while `reveal` is off.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { MEASURE_PLUGIN_VERSION, readMeasure } from "./measure-common.js";
import { numberWidth, STRAIGHT_LENGTH } from "./scale-plan.js";

export const SCALE_READING_COMPONENT_ID = "math/scale_reading";
export const SCALE_READING_COMPONENT_FEATURE = "plugin:math/scale-reading@1";

export type ScaleInstrument = "jug" | "dial" | "thermometer" | "straight";
export type ScaleUnit = "ml" | "L" | "cup" | "fl oz" | "g" | "kg" | "lb" | "oz" | "°C" | "°F" | "N";

/** Table 4.1: each value of `scale` is one real instrument with its unit. */
export const SCALES: Readonly<Record<string, { instrument: ScaleInstrument; unit: ScaleUnit }>> = {
  jug_ml: { instrument: "jug", unit: "ml" }, jug_l: { instrument: "jug", unit: "L" }, jug_cup: { instrument: "jug", unit: "cup" }, jug_fl_oz: { instrument: "jug", unit: "fl oz" },
  dial_g: { instrument: "dial", unit: "g" }, dial_kg: { instrument: "dial", unit: "kg" }, dial_lb: { instrument: "dial", unit: "lb" }, dial_oz: { instrument: "dial", unit: "oz" },
  thermometer_c: { instrument: "thermometer", unit: "°C" }, thermometer_f: { instrument: "thermometer", unit: "°F" },
  straight_g: { instrument: "straight", unit: "g" }, straight_kg: { instrument: "straight", unit: "kg" }, straight_lb: { instrument: "straight", unit: "lb" }, straight_oz: { instrument: "straight", unit: "oz" },
  straight_n: { instrument: "straight", unit: "N" },
};
export const SCALE_CHOICES = Object.keys(SCALES);

/** Table 4.1's second unit (`second_scale`): ml ↔ fl oz, L ↔ cup, g ↔ oz, kg ↔ lb, °C ↔ °F; newtons have none. */
export const SECOND_UNIT: Readonly<Record<ScaleUnit, ScaleUnit | undefined>> = {
  ml: "fl oz", "fl oz": "ml", L: "cup", cup: "L", g: "oz", oz: "g", kg: "lb", lb: "kg", "°C": "°F", "°F": "°C", N: undefined,
};

/** Each unit in millilitres or grams (US customary cup and fluid ounce; avoirdupois pound and ounce). */
const BASE: Readonly<Partial<Record<ScaleUnit, number>>> = {
  ml: 1, L: 1000, cup: 236.5882365, "fl oz": 29.5735295625, g: 1, kg: 1000, lb: 453.59237, oz: 28.349523125,
};

/** A value in one unit as another of the same kind. */
export function convertMeasure(value: number, from: ScaleUnit, to: ScaleUnit): number {
  if (from === to) return value;
  if (from === "°C" && to === "°F") return value * 9 / 5 + 32;
  if (from === "°F" && to === "°C") return (value - 32) * 5 / 9;
  return value * BASE[from]! / BASE[to]!;
}

const QUESTIONS = ["reading", "change"] as const;
type Question = typeof QUESTIONS[number];
const LIMIT = { min: -1000, max: 100000 };

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "question", meaning: "what the question asks: reading (one level or pointer; reading it is the question) or change (two readings, before and after; the change between them is the question)", type: "choice", required: true, allowed: { choices: QUESTIONS }, access: "hidden" },
  { name: "scale", meaning: "the instrument and its unit, as the question has them: a measuring jug (jug_ml, jug_l, jug_cup, jug_fl_oz), a dial scale (dial_g, dial_kg, dial_lb, dial_oz), a thermometer (thermometer_c, thermometer_f) or a straight scale such as a spring balance or forcemeter (straight_g, straight_kg, straight_lb, straight_oz, straight_n)", type: "choice", required: true, allowed: { choices: SCALE_CHOICES }, access: "hidden" },
  { name: "reading", meaning: "the reading, as the question writes it (250, 1.5, −5); for change, the first (before) reading", type: "exact", required: true, allowed: LIMIT, access: "adjustable" },
  { name: "second", meaning: "for change, the second (after) reading, as the question writes it", type: "exact", required: false, allowed: LIMIT, access: "adjustable", required_when: { parameter: "question", equals: "change" } },
  { name: "from", meaning: "where the scale starts, only when the question says so", type: "exact", required: false, allowed: LIMIT, access: "hidden" },
  { name: "to", meaning: "where the scale ends, only when the question says so", type: "exact", required: false, allowed: LIMIT, access: "hidden" },
  { name: "interval", meaning: "how much one mark is, only when the question says so (each mark is 20 ml)", type: "exact", required: false, allowed: { min: -LIMIT.max, max: LIMIT.max }, access: "hidden" },
  { name: "second_scale", meaning: "a second unit beside the first (ml beside fl oz, kg beside lb, °C beside °F)", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "reveal", meaning: "the answer shown: reading writes the reading; change writes how much it went up or down. Off, it is ?", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the instrument's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
  // The program's (§2, §8): whether a reading was written with a unit mark the card does not write.
  { name: "mark_note", meaning: "the program's: foreign_mark when a number was written with a unit mark the card does not write", type: "choice", required: false, default: "", allowed: { choices: ["", "foreign_mark"] }, access: "hidden", program: true },
];

const NUMBERS = ["reading", "second", "from", "to", "interval"] as const;

export const scaleOf = (args: JsonObject): { instrument: ScaleInstrument; unit: ScaleUnit } => SCALES[String(args.scale)] ?? SCALES.jug_ml!;
const questionOf = (args: JsonObject): Question => (args.question === "change" ? "change" : "reading");
const numberOf = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);
/** The marks a number may be written with on this card (a thermometer also takes a bare degree sign). */
const marksOf = (args: JsonObject): string[] => {
  const { instrument, unit } = scaleOf(args);
  return instrument === "thermometer" ? [unit, "°"] : [unit];
};

/** A number as the card writes it: up to three places, a true minus sign (−5, 1.25, 0.5). */
export function measureText(value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  const text = String(Object.is(rounded, -0) ? 0 : rounded);
  return text.startsWith("-") ? `−${text.slice(1)}` : text;
}
/** A number with its unit as the card and the facts write them in English (250 ml, 2 cups, −5 °C). */
export function scaleAmountText(value: number, unit: ScaleUnit): string {
  const unitText = unit === "cup" ? (Math.abs(value) === 1 ? "cup" : "cups") : unit;
  return `${measureText(value)} ${unitText}`;
}

function read(args: JsonObject, fail: (path: string, message: string) => never, at: string): JsonObject {
  const out: JsonObject = { ...args };
  const marks = marksOf(args);
  let foreign = false;
  for (const name of NUMBERS) {
    const value = args[name];
    if (typeof value !== "string") continue;
    const measure = readMeasure(value, marks);
    if ("problem" in measure) fail(`${at}/${name}`, `'${name}' is ${measure.problem}`);
    out[name] = (measure as { value: number }).value;
    if ((measure as { foreign?: boolean }).foreign) foreign = true;
  }
  if (foreign) out.mark_note = "foreign_mark";
  return out;
}

// --- The range and the marks (§4): the program's, never the model's ---

const tidy = (value: number) => Number(value.toPrecision(12));
/** The smallest 1, 2 or 5 × 10ⁿ at least `value`. */
export function niceAtLeast(value: number): number {
  if (!(value > 0)) return 1;
  const power = Math.floor(Math.log10(value));
  for (const exponent of [power - 1, power, power + 1]) {
    for (const leading of [1, 2, 5]) {
      const nice = tidy(leading * 10 ** exponent);
      if (nice >= value - 1e-12) return nice;
    }
  }
  return tidy(10 ** (power + 2));
}
const isNice = (value: number) => {
  const power = Math.floor(Math.log10(value) + 1e-9);
  return [1, 2, 5].includes(tidy(value / 10 ** power));
};
const MULTIPLES = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000];
/** The smallest multiple k·step (k 1, 2, 5, 10 …) that cuts `span` into at most `count` parts. */
const coarser = (step: number, span: number, count: number) => tidy(step * (MULTIPLES.find((k) => span / (step * k) <= count + 1e-9) ?? MULTIPLES[MULTIPLES.length - 1]!));

/** The finest round part of a label step (a tenth, fifth, half or the whole) that cuts `span` into at most 20 marks. */
const finestMark = (label: number, span: number) => [label / 10, label / 5, label / 2, label].map(tidy)
  .filter((each) => each > 0 && isNice(each)).find((each) => span / each <= PROGRAM_MARKS + 1e-9) ?? label;

/** The finest mark the program draws: a measure is written to three decimal places (§2). */
const FINEST = 0.001;

/** At most this many marks drawn; a given interval making more is drawn by its multiples (§8). */
export const SCALE_MOST_MARKS = 50;
/** The program's own marks on a second scale: at most this many. */
const PROGRAM_MARKS = 20;
/** About this many labelled marks. */
const LABELS = 10;

export type ScaleNote = "from_after_to" | "range_extended" | "interval_unused" | "interval_thinned" | "below_zero" | "no_second_scale" | "foreign_mark" | "lesson_extended";
const NOTE_RECORDS: Readonly<Record<ScaleNote, { field: string; reason: string }>> = {
  from_after_to: { field: "range", reason: "the scale's start was after its end: the two are swapped" },
  range_extended: { field: "range", reason: "a reading is past the range the question gives: the scale is longer" },
  interval_unused: { field: "interval", reason: "the interval does not fit the scale: the program's marks are drawn" },
  interval_thinned: { field: "interval", reason: `the interval makes more than ${SCALE_MOST_MARKS} marks: only its multiples are drawn` },
  below_zero: { field: "range", reason: "a reading below 0: the scale runs below 0, the reading as written" },
  no_second_scale: { field: "second_scale", reason: "newtons have no second unit: none is drawn" },
  foreign_mark: { field: "reading", reason: "a unit mark the card does not write: the number is read alone" },
  lesson_extended: { field: "range", reason: "the lesson set a reading past the scale: the scale is longer" },
};

export interface ScaleRange {
  from: number;
  to: number;
  /** How much one drawn mark is. */
  mark: number;
  /** How far apart the numbered marks are (a multiple of `mark`). */
  label: number;
  /** The interval the question gave, when the marks drawn are its multiples (§8). */
  given?: number;
  notes: ScaleNote[];
}

export interface ScaleRangeInput { readings: number[]; from?: number; to?: number; interval?: number; thermometer: boolean }

/**
 * The scale's range and marks (§4): from `from` and `to` when the question gives them, else from 0 (lower for a reading
 * below 0) to the next round number past every reading; marks 1, 2 or 5 × 10ⁿ unless the question gives `interval`.
 * Each change the program makes to what the question gave is a note, recorded once (§8).
 */
export function planScaleRange(input: ScaleRangeInput): ScaleRange {
  const notes: ScaleNote[] = [];
  const readings = input.readings.length ? input.readings : [0];
  let from = input.from, to = input.to;
  if (from !== undefined && to !== undefined && from > to) { [from, to] = [to, from]; notes.push("from_after_to"); }
  const low = Math.min(...readings), high = Math.max(...readings);
  if (!input.thermometer && low < 0) notes.push("below_zero");
  const extendLow = from !== undefined && low < from, extendHigh = to !== undefined && high > to;
  if (extendLow || extendHigh) notes.push("range_extended");
  // Not given: from 0, lower for a reading below it; up to 0 at least. A thermometer below 0 runs as far above 0.
  let lo = Math.min(from ?? Math.min(0, low), low);
  let hi = Math.max(to ?? Math.max(high, 0, input.thermometer && low < 0 ? -low : 0), high);
  if (hi - lo <= 1e-12) hi = lo + (input.interval && input.interval > 0 ? input.interval : niceAtLeast(Math.max(Math.abs(lo), 1)));
  let interval = input.interval;
  if (interval !== undefined && (!(interval > 0) || interval > hi - lo + 1e-9)) { interval = undefined; notes.push("interval_unused"); }
  // The ends the question did not give (and an end a reading pushed past) go out to a numbered mark, one step past a
  // reading that would sit on the very end.
  const ends = (step: number) => {
    let a = lo, b = hi;
    if (from === undefined || extendLow) {
      const rounded = tidy(Math.floor(lo / step + 1e-9) * step);
      a = rounded === tidy(lo) && from === undefined && Math.abs(lo - low) < 1e-9 && low < 0 ? tidy(rounded - step) : rounded;
    }
    if (to === undefined || extendHigh) {
      const rounded = tidy(Math.ceil(hi / step - 1e-9) * step);
      b = rounded === tidy(hi) && to === undefined && Math.abs(hi - high) < 1e-9 && high > 0 ? tidy(rounded + step) : rounded;
    }
    return { a, b };
  };
  // Every numbered step that gives four to eleven numbers, each with the marks it can be cut into (at most 26); the
  // finest marks win, then the shortest range: a jug to 750 ml is numbered every 100 and marked every 50.
  const span0 = hi - lo;
  type Choice = { label: number; mark: number; a: number; b: number };
  const choices: Choice[] = [];
  const steps = interval !== undefined
    ? MULTIPLES.map((k) => tidy(interval! * k))
    : (() => { const out: number[] = []; for (let step = Math.max(FINEST, niceAtLeast(span0 / 12)); step <= niceAtLeast(span0 / 2.5) + 1e-12; step = niceAtLeast(step * 1.01)) out.push(step); return out; })();
  for (const step of steps) {
    const { a, b } = ends(step);
    const numbers = (b - a) / step + 1;
    if (numbers < 4 - 1e-9 || numbers > 11 + 1e-9) continue;
    const marks = interval !== undefined ? [interval] : [step / 10, step / 5, step / 2, step].map(tidy).filter((each) => each >= FINEST - 1e-12 && isNice(each));
    const mark = marks.find((each) => (b - a) / each <= 25 + 1e-9 || interval !== undefined);
    if (mark !== undefined) choices.push({ label: step, mark, a, b });
  }
  const best = choices.reduce<Choice | undefined>((kept, each) => (!kept || each.mark < kept.mark - 1e-12 || (Math.abs(each.mark - kept.mark) < 1e-12 && each.b - each.a < kept.b - kept.a - 1e-12) ? each : kept), undefined)
    ?? (() => { const step = interval !== undefined ? coarser(interval, span0, LABELS) : Math.max(FINEST, niceAtLeast(span0 / 8)); const { a, b } = ends(step); return { label: step, mark: interval ?? step, a, b }; })();
  let label = best.label, mark = best.mark;
  lo = best.a; hi = best.b;
  const span = hi - lo;
  let given: number | undefined;
  if (interval !== undefined && span / mark > SCALE_MOST_MARKS + 1e-9) {
    mark = coarser(interval, span, SCALE_MOST_MARKS);
    label = coarser(mark, span, LABELS);
    notes.push("interval_thinned");
    given = interval;
  }
  return { from: tidy(lo), to: tidy(hi), mark: tidy(mark), label: tidy(label), ...(given !== undefined ? { given } : {}), notes };
}

/** The values the marks stand at, from the start of the range in steps of a mark; the end of the range always. */
export function scaleMarks(range: Pick<ScaleRange, "from" | "to" | "mark">): number[] {
  const marks: number[] = [];
  const count = Math.floor((range.to - range.from) / range.mark + 1e-9);
  for (let at = 0; at <= count; at += 1) marks.push(tidy(range.from + at * range.mark));
  if (Math.abs(marks[marks.length - 1]! - range.to) > 1e-9) marks.push(range.to);
  return marks;
}

/** The numbered marks: every label step from the start of the range, and its end when no numbered mark crowds it. */
export function scaleLabels(range: Pick<ScaleRange, "from" | "to" | "mark" | "label">): number[] {
  const labels = scaleMarks(range).filter((value) => {
    const steps = (value - range.from) / range.label;
    return Math.abs(steps - Math.round(steps)) < 1e-6;
  });
  if (!labels.some((value) => Math.abs(value - range.to) < range.label / 2 - 1e-9)) labels.push(range.to);
  return labels;
}

/** The marks either side of a reading between two marks; undefined when it is on a mark. */
export function marksAround(range: Pick<ScaleRange, "from" | "to" | "mark">, value: number): { below: number; above: number } | undefined {
  const steps = (value - range.from) / range.mark;
  if (Math.abs(steps - Math.round(steps)) < 1e-6) return undefined;
  const below = tidy(range.from + Math.floor(steps) * range.mark);
  return { below, above: tidy(Math.min(range.to, below + range.mark)) };
}

const readingsOf = (args: JsonObject): number[] => [numberOf(args.reading), questionOf(args) === "change" ? numberOf(args.second) : undefined].filter((each): each is number => each !== undefined);
const rangeInputOf = (args: JsonObject): ScaleRangeInput => ({
  readings: readingsOf(args), from: numberOf(args.from), to: numberOf(args.to), interval: numberOf(args.interval), thermometer: scaleOf(args).instrument === "thermometer",
});
const rangeOf = (frame: JsonObject): ScaleRange | undefined => (typeof frame.from === "number" && typeof frame.to === "number" && typeof frame.mark === "number"
  ? { from: frame.from, to: frame.to, mark: frame.mark, label: typeof frame.label === "number" ? frame.label : frame.mark, ...(typeof frame.given === "number" ? { given: frame.given } : {}), notes: (Array.isArray(frame.notes) ? frame.notes : []) as ScaleNote[] }
  : undefined);
/** Whether the second unit is drawn: asked for, and the unit has one (newtons have none). */
const drawsSecond = (args: JsonObject) => args.second_scale === true && SECOND_UNIT[scaleOf(args).unit] !== undefined;

/**
 * The frame (§6): the range and marks from the lesson's own values, never the learner's. A later lesson value past the
 * range lengthens it (only lengthens); each note is recorded once, when it first comes about.
 */
function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const input = rangeInputOf(own);
  const kept = previous ? rangeOf(previous) : undefined;
  let range = planScaleRange(input);
  const notes = new Set<ScaleNote>(range.notes);
  if (kept) {
    const readings = input.readings;
    if (readings.every((value) => value >= kept.from - 1e-9 && value <= kept.to + 1e-9)) range = { ...kept, notes: [] };
    else {
      range = planScaleRange({ ...input, from: kept.from, to: kept.to, interval: input.interval });
      notes.delete("range_extended");
      notes.add("lesson_extended");
    }
  }
  if (own.mark_note === "foreign_mark") notes.add("foreign_mark");
  if (own.second_scale === true && SECOND_UNIT[scaleOf(own).unit] === undefined) notes.add("no_second_scale");
  const before = new Set<ScaleNote>(kept?.notes ?? []);
  const records: SettleRecord[] = [];
  for (const note of notes) {
    if (before.has(note) || note === "range_extended" && before.has("lesson_extended")) continue;
    records.push({ field: NOTE_RECORDS[note].field, from: {}, to: { note }, reason: NOTE_RECORDS[note].reason });
  }
  const all = [...new Set<ScaleNote>([...before, ...notes])];
  return {
    frame: { from: range.from, to: range.to, mark: range.mark, label: range.label, ...(range.given !== undefined ? { given: range.given } : {}), notes: all },
    records,
  };
}

/** The learner's sliders (§7): within the range, half a mark at a time, so a reading between two marks can be set. */
function limits(args: JsonObject, frame: JsonObject, address: ParameterAddress) {
  const name = address.parameter.name;
  if (name === "reveal") return { type: "boolean" as const };
  if (name !== "reading" && !(name === "second" && questionOf(args) === "change")) return undefined;
  const range = rangeOf(frame) ?? planScaleRange(rangeInputOf(args));
  return { type: "number" as const, min: range.from, max: range.to, step: tidy(range.mark / 2) };
}

/** One unit's marks on the second scale: each at its place in the card's unit (`at`), with its value, numbered or not. */
export interface SecondScaleMark { at: number; value: number; numbered: boolean }

/** The second unit's marks over the card's range (table 4.1), its own round numbers. */
export function secondScaleMarks(range: Pick<ScaleRange, "from" | "to">, unit: ScaleUnit, other: ScaleUnit): SecondScaleMark[] {
  const lo = convertMeasure(range.from, unit, other), hi = convertMeasure(range.to, unit, other);
  const span = hi - lo;
  const label = niceAtLeast(span / 8);
  const mark = finestMark(label, span);
  const marks: SecondScaleMark[] = [];
  for (let value = tidy(Math.ceil(lo / mark - 1e-9) * mark); value <= hi + 1e-9; value = tidy(value + mark)) {
    marks.push({ at: convertMeasure(value, other, unit), value, numbered: Math.abs(value / label - Math.round(value / label)) < 1e-6 });
  }
  return marks;
}

/** The picture (language-free): the instrument, its scale, the levels, and the line under it. */
export interface ScalePicture {
  picture: "scale";
  instrument: ScaleInstrument;
  question: Question;
  unit: ScaleUnit;
  from: number;
  to: number;
  /** Every mark's value, and the numbered ones. */
  marks: number[];
  labels: number[];
  /** The level or pointer drawn solid: the reading, or for change the second (after) reading. */
  level: number;
  /** `change`: the first (before) reading, drawn dashed. */
  before?: number;
  /** `second_scale` with a unit that has one: its marks, on the other side. */
  second?: { unit: ScaleUnit; marks: SecondScaleMark[] };
  /** The line under the instrument: the reading, or the change; ? while it is the hidden answer. */
  readout: { hidden: boolean; reading?: number; change?: { before: number; after: number; difference: number } };
  /** The card's heading (the board writes it above the picture, as a counters card's label). */
  label?: string;
}

/**
 * A straight scale's numbers written side by side along its bar: when long numbers would touch (80000 every 10000),
 * only every second, fifth … numbered mark from the start keeps its number, and the end keeps its own if it has room.
 */
function roomyLabels(values: readonly number[], range: Pick<ScaleRange, "from" | "to">, size: number): Set<number> {
  const kept = new Set<number>();
  if (values.length < 2) { values.forEach((value) => kept.add(value)); return kept; }
  const scale = STRAIGHT_LENGTH / (range.to - range.from);
  const width = Math.max(...values.map((value) => numberWidth(measureText(value), size))) + 10;
  const spacing = Math.min(...values.slice(1).map((value, at) => (value - values[at]!) * scale));
  const every = [1, 2, 5, 10, 20, 50].find((k) => spacing * k >= width) ?? 100;
  let last = -Infinity;
  values.forEach((value, at) => {
    if (at % every === 0) { kept.add(value); last = value; }
  });
  const end = values[values.length - 1]!;
  if (!kept.has(end) && (end - last) * scale >= width) kept.add(end);
  return kept;
}

export function deriveScale(args: JsonObject, frame: JsonObject): ScalePicture {
  const { instrument, unit } = scaleOf(args);
  const question = questionOf(args);
  const range = rangeOf(frame) ?? planScaleRange(rangeInputOf(args));
  const reading = numberOf(args.reading) ?? 0;
  const second = numberOf(args.second) ?? reading;
  const other = SECOND_UNIT[unit];
  const hidden = args.reveal === false;
  let labels = scaleLabels(range);
  let secondMarks = drawsSecond(args) && other ? secondScaleMarks(range, unit, other) : undefined;
  if (instrument === "straight") {
    const kept = roomyLabels(labels, range, 15);
    labels = labels.filter((value) => kept.has(value));
    if (secondMarks) {
      const keptSecond = roomyLabels(secondMarks.filter((mark) => mark.numbered).map((mark) => mark.value), { from: convertMeasure(range.from, unit, other!), to: convertMeasure(range.to, unit, other!) }, 12);
      secondMarks = secondMarks.map((mark) => ({ ...mark, numbered: mark.numbered && keptSecond.has(mark.value) }));
    }
  }
  return {
    picture: "scale", instrument, question, unit, from: range.from, to: range.to,
    marks: scaleMarks(range), labels,
    level: question === "change" ? second : reading,
    ...(question === "change" ? { before: reading } : {}),
    ...(secondMarks && other ? { second: { unit: other, marks: secondMarks } } : {}),
    readout: question === "change"
      ? { hidden, change: { before: reading, after: second, difference: tidy(second - reading) } }
      : { hidden, reading },
    ...(typeof args.title === "string" ? { label: args.title } : {}),
  };
}

/** A change as the card and the facts write it in English: up 200 ml, down 200 ml, no change. */
export function changeText(difference: number, unit: ScaleUnit): string {
  // Two readings the same: the change is written 0 (§8).
  if (Math.abs(difference) < 1e-9) return scaleAmountText(0, unit);
  return `${difference > 0 ? "up" : "down"} ${scaleAmountText(Math.abs(difference), unit)}`;
}
/** A value in the second unit, rounded for the facts: ≈ 8.5 fl oz. */
export function otherUnitText(value: number, unit: ScaleUnit, other: ScaleUnit): string {
  const converted = convertMeasure(value, unit, other);
  const places = Math.abs(converted) >= 100 ? 0 : Math.abs(converted) >= 10 ? 1 : 2;
  return `≈ ${scaleAmountText(Number(converted.toFixed(places)), other)}`;
}

function facts(args: JsonObject, frame: JsonObject): ComponentFact[] {
  const { unit } = scaleOf(args);
  const range = rangeOf(frame) ?? planScaleRange(rangeInputOf(args));
  const question = questionOf(args);
  const reading = numberOf(args.reading) ?? 0;
  const second = numberOf(args.second);
  const other = drawsSecond(args) ? SECOND_UNIT[unit] : undefined;
  const between = (name: string, value: number, what: string): ComponentFact[] => {
    const around = marksAround(range, value);
    return around ? [{ name, value: `${around.below}–${around.above}`, text: `${scaleAmountText(around.below, unit)} and ${scaleAmountText(around.above, unit)}`, meaning: `the two marks ${what} lies between` }] : [];
  };
  const out: ComponentFact[] = [
    { name: "reading", value: reading, text: scaleAmountText(reading, unit), meaning: question === "change" ? "the first (before) reading" : "the reading" },
  ];
  if (question === "change" && second !== undefined) out.push({ name: "second", value: second, text: scaleAmountText(second, unit), meaning: "the second (after) reading" });
  const interval = range.given ?? range.mark;
  out.push({ name: "interval", value: interval, text: scaleAmountText(interval, unit), meaning: range.given !== undefined ? `how much one mark is, as the question gives it (the card draws every ${scaleAmountText(range.mark, unit)})` : "how much one mark is" });
  out.push(...between("between", reading, question === "change" ? "the first reading" : "the reading"));
  if (question === "change" && second !== undefined) out.push(...between("between_second", second, "the second reading"));
  out.push({ name: "range", value: `${range.from}–${range.to}`, text: `${scaleAmountText(range.from, unit)} to ${scaleAmountText(range.to, unit)}`, meaning: "where the scale starts and ends" });
  if (question === "change" && second !== undefined) {
    const difference = tidy(second - reading);
    out.push({ name: "change", value: difference, text: changeText(difference, unit), meaning: "the second reading take away the first: how much it went up or down" });
  }
  if (other) {
    out.push({ name: "other_unit", value: tidy(convertMeasure(reading, unit, other)), text: otherUnitText(reading, unit, other), meaning: `the ${question === "change" ? "first " : ""}reading in ${other}` });
    if (question === "change" && second !== undefined) out.push({ name: "other_unit_second", value: tidy(convertMeasure(second, unit, other)), text: otherUnitText(second, unit, other), meaning: `the second reading in ${other}` });
  }
  return out;
}

/** The slider's value with its unit (§13): 250 ml, −5 °C; ? while it is the hidden reading of a `reading` question. */
function valueText(args: JsonObject, _frame: JsonObject, address: ParameterAddress, value: unknown): string | undefined {
  const name = address.parameter.name;
  if (name !== "reading" && name !== "second") return undefined;
  if (name === "reading" && questionOf(args) === "reading" && args.reveal === false) return "?";
  return scaleAmountText(numberOf(value) ?? 0, scaleOf(args).unit);
}

export const SCALE_READING_COMPONENT: ComponentDefinition = {
  id: SCALE_READING_COMPONENT_ID,
  major: 1,
  feature: SCALE_READING_COMPONENT_FEATURE,
  plugin: { id: "math", version: MEASURE_PLUGIN_VERSION },
  meaning: "a measuring jug, dial scale, thermometer or straight scale with marked intervals, at one reading or two; the question reads it or finds the change between two readings",
  signature: SIGNATURE,
  labels: { reading: "读数", "reading?question=change": "之前", second: "之后", reveal: "写出答案" },
  valid: () => true,
  settle,
  limits,
  derive: (args, frame) => deriveScale(args, frame) as unknown as JsonObject,
  written: {
    read,
    text: (args, path) => ((NUMBERS as readonly string[]).includes(path) && numberOf(args[path]) !== undefined ? scaleAmountText(numberOf(args[path])!, scaleOf(args).unit) : undefined),
  },
  facts,
  valueText,
};
