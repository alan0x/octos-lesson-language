/**
 * `math/ruler@1` (decision 0041 §3): a ruler with one or two objects laid along it. The model writes each object's start
 * and end as the question gives them (facts; never the length, which is the answer) and says what the question asks:
 * `length` (one object), `difference` (how much longer one is) or `joined` (the two laid end to end). The program works
 * out every length, the ruler's extent and marks, and keeps the answer as "?" while `reveal` is off. The learner's
 * Position slider moves an object along the ruler: it sets the program's `shift`, so one slider changes one parameter
 * and the length stays end − start (§0.3).
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { MEASURE_PLUGIN_VERSION, readMeasure } from "./measure-common.js";

export const RULER_COMPONENT_ID = "math/ruler";
export const RULER_COMPONENT_FEATURE = "plugin:math/ruler@1";

const QUESTIONS = ["length", "difference", "joined"] as const;
type Question = typeof QUESTIONS[number];
export const RULERS = ["cm", "cm_mm", "in", "in_2", "in_4", "in_8", "in_16"] as const;
export type RulerKind = typeof RULERS[number];
export type RulerUnit = "cm" | "in";
const TWO = ["difference", "joined"] as const;
/** How far a measure may be from 0 (§8: past it the question is no longer this instrument's). */
const FAR = 10_000;

/** Each ruler's unit and its finest mark (§0.5): one choice, so a centimetre ruler in sixteenths cannot be written. */
export const RULER_MARKS: Readonly<Record<RulerKind, { unit: RulerUnit; finest: number }>> = {
  cm: { unit: "cm", finest: 1 }, cm_mm: { unit: "cm", finest: 0.1 },
  in: { unit: "in", finest: 1 }, in_2: { unit: "in", finest: 1 / 2 }, in_4: { unit: "in", finest: 1 / 4 }, in_8: { unit: "in", finest: 1 / 8 }, in_16: { unit: "in", finest: 1 / 16 },
};
/** The marks a ruler of this unit reads after a number (§2): a centimetre ruler also reads mm as its own unit's tenth. */
const OWN_MARKS: Readonly<Record<RulerUnit, readonly string[]>> = { cm: ["cm"], in: ["in"] };
const CM_PER_INCH = 2.54;

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "question", meaning: "what the question asks: length (one object: how long it is), difference (two objects: how much longer one is) or joined (two objects: how long they are laid end to end)", type: "choice", required: true, allowed: { choices: QUESTIONS }, access: "hidden" },
  { name: "ruler", meaning: "the ruler: cm (centimetre marks), cm_mm (centimetres and millimetres), in (inch marks), in_2, in_4, in_8 or in_16 (inches in halves, quarters, eighths or sixteenths)", type: "choice", required: true, allowed: { choices: RULERS }, access: "hidden" },
  { name: "start", meaning: "the mark the object starts at, as the question writes it (3, 0, 2 1/4); a ruler need not be read from 0", type: "exact", required: true, allowed: { min: -FAR, max: FAR }, access: "hidden" },
  { name: "end", meaning: "the mark the object ends at, as the question writes it (10.5, 4 3/8)", type: "exact", required: true, allowed: { min: -FAR, max: FAR }, access: "hidden" },
  { name: "label", meaning: "the object's name (pencil, ribbon)", type: "text", required: false, allowed: { max_length: 24 }, access: "hidden" },
  { name: "second_start", meaning: "the mark the second object starts at", type: "exact", required: false, allowed: { min: -FAR, max: FAR }, access: "hidden", required_when: { parameter: "question", in: TWO } },
  { name: "second_end", meaning: "the mark the second object ends at", type: "exact", required: false, allowed: { min: -FAR, max: FAR }, access: "hidden", required_when: { parameter: "question", in: TWO } },
  { name: "second_label", meaning: "the second object's name", type: "text", required: false, allowed: { max_length: 24 }, access: "hidden" },
  // The program's (§0.3): how far each object is moved along the ruler, the learner's Position sliders; before reveal,
  // so the controls read Position, then Show answer.
  { name: "shift", meaning: "the program's: how far the object is moved along the ruler from where the question puts it", type: "number", required: false, default: 0, allowed: { min: -2 * FAR, max: 2 * FAR }, access: "adjustable", program: true },
  { name: "second_shift", meaning: "the program's: how far the second object is moved along the ruler", type: "number", required: false, default: 0, allowed: { min: -2 * FAR, max: 2 * FAR }, access: "adjustable", program: true },
  { name: "broken", meaning: "a broken ruler: its left end broken off a whole unit before the object, so no 0 is seen", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "second_scale", meaning: "the other unit's marks along the ruler's other edge (inches beside centimetres, centimetres beside inches)", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "reveal", meaning: "the answer written under the ruler (and, for joined, the two objects laid end to end); off, the answer is ?", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the ruler's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
  // The program's (§8): what reading the numbers noted.
  { name: "mark_note", meaning: "the program's: foreign when a number was written with another unit's mark", type: "choice", required: false, default: "", allowed: { choices: ["", "foreign"] }, access: "hidden", program: true },
];

const questionOf = (args: JsonObject): Question => (args.question === "difference" || args.question === "joined" ? args.question : "length");
const kindOf = (args: JsonObject): RulerKind => ((RULERS as readonly string[]).includes(String(args.ruler)) ? args.ruler as RulerKind : "cm");
export const unitOfRuler = (args: JsonObject): RulerUnit => RULER_MARKS[kindOf(args)].unit;
const num = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const twoObjects = (args: JsonObject) => questionOf(args) !== "length";

/** An object as the question puts it: its lower and higher mark (written either way round, §8), unmoved. */
export interface RulerSpan { lo: number; hi: number; length: number; swapped: boolean }
function spanOf(start: unknown, end: unknown): RulerSpan {
  const a = num(start), b = num(end);
  return { lo: Math.min(a, b), hi: Math.max(a, b), length: Math.abs(b - a), swapped: b < a };
}
/** Each object's span and its shift, first then second. */
export function rulerObjects(args: JsonObject): Array<RulerSpan & { shift: number; label?: string }> {
  const first = { ...spanOf(args.start, args.end), shift: num(args.shift), ...(typeof args.label === "string" ? { label: args.label } : {}) };
  if (!twoObjects(args)) return [first];
  return [first, { ...spanOf(args.second_start, args.second_end), shift: num(args.second_shift), ...(typeof args.second_label === "string" ? { label: args.second_label } : {}) }];
}

/** The answer the question asks for, from the lengths alone (never the shifts). */
export function rulerAnswer(args: JsonObject): number {
  const [first, second] = rulerObjects(args);
  const question = questionOf(args);
  if (question === "difference") return clean(Math.abs(first!.length - second!.length));
  if (question === "joined") return clean(first!.length + second!.length);
  return clean(first!.length);
}
/** Floating error trimmed: lengths are differences of measures read to at most three places or sixteenths. */
const clean = (value: number) => Math.round(value * 1e6) / 1e6;

// --- Writing a measure ---

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** A number as the card writes it (§12): centimetres as decimals (7.5), inches as mixed numbers to sixteenths (2 3/8). */
export function measureNumber(value: number, unit: RulerUnit): string {
  const v = clean(value);
  if (unit === "in") {
    const sixteenths = v * 16;
    if (Math.abs(sixteenths - Math.round(sixteenths)) < 1e-6) {
      const total = Math.round(sixteenths), sign = total < 0 ? "−" : "", abs = Math.abs(total);
      const whole = Math.floor(abs / 16), rest = abs % 16;
      if (!rest) return `${sign}${whole}`;
      const d = gcd(rest, 16);
      return `${sign}${whole ? `${whole} ` : ""}${rest / d}/${16 / d}`;
    }
  }
  const text = String(Math.round(v * 1000) / 1000);
  return text.startsWith("-") ? `−${text.slice(1)}` : text;
}
/** A measure with its mark, as the facts and the slider write it: 7.5 cm, 2 3/8 in. */
export const rulerMeasureText = (value: number, unit: RulerUnit) => `${measureNumber(value, unit)} ${unit}`;

// --- Reading ---

/** Each measure read from its text (§2): its number; a mark of the other unit is read as the number and noted (§8). */
function read(args: JsonObject, fail: (path: string, message: string) => never, at: string): JsonObject {
  const out: JsonObject = { ...args };
  const own = OWN_MARKS[unitOfRuler(args)];
  let foreign = false;
  for (const name of ["start", "end", "second_start", "second_end"] as const) {
    const value = args[name];
    if (typeof value !== "string") continue;
    const measure = readMeasure(value, unitOfRuler(args) === "cm" ? [...own, "mm"] : own);
    if ("problem" in measure) fail(`${at}/${name}`, `'${name}' is ${measure.problem}`);
    const read = measure as { value: number; mark?: string; foreign?: boolean };
    // Millimetres on a centimetre ruler are its own marks: 35 mm is 3.5 cm.
    out[name] = read.mark === "mm" && unitOfRuler(args) === "cm" ? clean(read.value / 10) : read.value;
    if (read.foreign) foreign = true;
  }
  if (foreign) out.mark_note = "foreign";
  return out;
}

/**
 * An object that starts before 0 (§8) is drawn from 0: at the call its shift becomes −(its lower mark), recorded. Its
 * start and end stay as written, so its length and the facts are the question's. Only at the call.
 */
function dependents(args: JsonObject, changed: string | undefined): { args: JsonObject; records: SettleRecord[] } {
  if (changed !== undefined) return { args, records: [] };
  const out: JsonObject = { ...args };
  const records: SettleRecord[] = [];
  rulerObjects(args).forEach((object, index) => {
    const name = index ? "second_shift" : "shift";
    if (object.lo + object.shift >= 0) return;
    const shift = clean(-object.lo);
    out[name] = shift;
    records.push({ field: name, from: { [name]: object.shift }, to: { [name]: shift }, reason: "the object started before 0: it is drawn from 0" });
  });
  return { args: out, records };
}

// --- The frame: the ruler's extent and marks ---

/** The standard rulers (§3): the shortest that holds every object and one unit more. */
const STANDARD: Readonly<Record<RulerUnit, readonly number[]>> = { cm: [10, 15, 20, 30], in: [6, 12] };
/** The ruler's drawn width at the card's natural size, and the closest two marks may be (§3: below 3 px they thin out). */
export const RULER_DRAWN = 462;
const MARK_GAP = 3;
const LABEL_GAP = 30;
const NICE = [1, 2, 5];

/** The finest mark the ruler draws, its middle mark (half a unit) and the step its numbers are written at. */
export function rulerTicks(kind: RulerKind, from: number, to: number): { minor: number; medium?: number; labels: number; thinned: boolean } {
  const { finest } = RULER_MARKS[kind];
  const per = RULER_DRAWN / Math.max(1e-9, to - from);
  const fine: number[] = [];
  if (finest < 1) for (let step = finest; step < 1 - 1e-9; step *= 2) fine.push(step);
  if (kind === "cm_mm") fine.splice(0, fine.length, 0.1, 0.5);
  let minor = 1;
  const candidates = [...fine, ...wholeSteps()];
  for (const step of candidates) { if (step * per >= MARK_GAP - 1e-9) { minor = step; break; } }
  let labels = 1;
  for (const step of wholeSteps()) { if (step * per >= LABEL_GAP - 1e-9 && step >= minor - 1e-9) { labels = step; break; } }
  const medium = minor < 0.5 - 1e-9 && 0.5 * per >= MARK_GAP ? 0.5 : undefined;
  return { minor, ...(medium ? { medium } : {}), labels, thinned: minor > finest + 1e-9 };
}
function wholeSteps(): number[] {
  const out: number[] = [];
  for (let power = 1; power <= 1e5; power *= 10) for (const n of NICE) out.push(n * power);
  return out;
}

/** A long ruler's last mark: the next numbered mark at or past `need`, moved on until it is a drawn mark past `need`. */
function longEnd(kind: RulerKind, from: number, need: number): number {
  let to = Math.ceil(need - 1e-9);
  for (let round = 0; round < 6; round += 1) {
    const ticks = rulerTicks(kind, from, to);
    const next = Math.ceil((need - 1e-9) / ticks.labels) * ticks.labels;
    const end = next - need < ticks.minor - 1e-9 ? next + ticks.labels : next;
    if (end === to) break;
    to = end;
  }
  return to;
}

/**
 * The frame (§3, §6): the ruler's first and last mark, planned from the lesson's values only (the objects as the lesson
 * places them, and room to lay two end to end), kept and only widened by a later lesson set, never by the learner.
 */
function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const before = previous ?? {};
  const records: SettleRecord[] = [];
  const unit = unitOfRuler(own);
  const objects = rulerObjects(own);
  const left = Math.min(...objects.map((object) => object.lo + object.shift));
  const right = Math.max(...objects.map((object) => object.hi + object.shift));
  // A broken ruler starts a whole unit before the object (no 0 seen); one that would start at 0 or before is whole.
  const breakAt = Math.floor(left - 1 + 1e-9);
  const brokenWanted = own.broken === true;
  let from = brokenWanted && breakAt >= 1 ? breakAt : 0;
  if (typeof before.from === "number") from = Math.min(before.from, from);
  const joined = questionOf(own) === "joined" ? objects.reduce((sum, object) => sum + object.length, 0) : 0;
  const need = Math.max(right + 1, from + joined);
  const standard = STANDARD[unit].find((length) => length >= need - 1e-9);
  // Longer than a standard ruler (§3): to a numbered mark past the object, at least one drawn mark beyond it, so the
  // Position slider always has somewhere to go.
  let to = standard ?? longEnd(kindOf(own), from, need);
  if (typeof before.to === "number") to = Math.max(before.to, to);
  const broken = brokenWanted && from >= 1;
  const ticks = rulerTicks(kindOf(own), from, to);
  const frame: JsonObject = { from, to, broken, minor: ticks.minor, labels: ticks.labels, ...(ticks.medium ? { medium: ticks.medium } : {}), anchors: objects.map((object) => object.shift) };
  // Records belong to the lesson's values, once: at the call, or when the lesson's set first brings each about.
  const note = (flag: string, record: SettleRecord) => { frame[flag] = true; if (before[flag] !== true) records.push(record); };
  objects.forEach((object, index) => {
    if (object.swapped) note(`swapped_${index}`, { field: index ? "second_end" : "end", from: { end: object.lo }, to: { end: object.hi }, reason: `the end was written before the start: drawn from ${rulerMeasureText(object.lo, unit)} to ${rulerMeasureText(object.hi, unit)}` });
    if (object.length === 0) note(`point_${index}`, { field: index ? "second_end" : "end", from: { length: 0 }, to: { length: 0 }, reason: "the start and the end are the same mark: drawn as a line, length 0" });
  });
  if (own.mark_note === "foreign") note("foreign", { field: "ruler", from: { ruler: kindOf(own) }, to: { ruler: kindOf(own) }, reason: `a number was written with another unit's mark: read as ${unit}` });
  if (brokenWanted && !broken) note("whole", { field: "broken", from: { broken: true }, to: { broken: false }, reason: "the object starts within a unit of 0: the ruler is drawn whole, from 0" });
  if (to > STANDARD[unit][STANDARD[unit].length - 1]!) note("long", { field: "to", from: { to: STANDARD[unit][STANDARD[unit].length - 1]! }, to: { to }, reason: "longer than a standard ruler: the ruler is lengthened" });
  if (ticks.thinned) note("thinned", { field: "minor", from: { minor: RULER_MARKS[kindOf(own)].finest }, to: { minor: ticks.minor }, reason: "the finest marks would be closer than 3 px: fewer are drawn; the lengths are exact" });
  if (typeof before.to === "number" && (before.to !== to || before.from !== from)) records.push({ field: "to", from: { from: before.from as number, to: before.to as number }, to: { from, to }, reason: "the lesson moved an object past the ruler: the ruler is lengthened" });
  return { frame, records };
}

/**
 * The learner's sliders (§7): each object's shift, in the ruler's finest drawn mark, from where its left end is on the
 * first mark to where its right end is on the last; the steps pass through where the lesson put it. The objects never
 * leave the ruler, so the card never changes.
 */
export function shiftLimits(args: JsonObject, frame: JsonObject, index: number): { min: number; max: number; step: number } | undefined {
  const objects = rulerObjects(args);
  const object = objects[index];
  if (!object) return undefined;
  const from = num(frame.from), to = num(frame.to), step = num(frame.minor) || RULER_MARKS[kindOf(args)].finest;
  const anchor = Array.isArray(frame.anchors) && typeof frame.anchors[index] === "number" ? frame.anchors[index] as number : 0;
  const below = Math.floor((anchor - (from - object.lo)) / step + 1e-9);
  const above = Math.floor(((to - object.hi) - anchor) / step + 1e-9);
  const min = clean(anchor - Math.max(0, below) * step), max = clean(anchor + Math.max(0, above) * step);
  return max > min ? { min, max, step } : undefined;
}

function limits(args: JsonObject, frame: JsonObject, address: ParameterAddress) {
  const name = address.parameter.name;
  if (name === "reveal") return { type: "boolean" as const };
  if (name === "shift") { const range = shiftLimits(args, frame, 0); return range ? { type: "number" as const, ...range } : undefined; }
  if (name === "second_shift" && twoObjects(args)) { const range = shiftLimits(args, frame, 1); return range ? { type: "number" as const, ...range } : undefined; }
  return undefined;
}

// --- The picture ---

/** The picture (language-free): the ruler, its marks, the objects where they lie now, the joined row and the answer. */
export interface RulerPicture {
  picture: "ruler";
  question: Question;
  unit: RulerUnit;
  /** The ruler's first and last mark, in its unit. */
  from: number;
  to: number;
  broken: boolean;
  /** The finest mark drawn, the half-unit mark when drawn, and the step the numbers are written at. */
  minor: number;
  medium?: number;
  labels: number;
  /** The other unit's marks along the bottom edge (`second_scale`). */
  second?: { unit: RulerUnit; from: number; to: number; minor: number; medium?: number; labels: number };
  /** Each object as it lies now (its shift applied), first then second. */
  objects: Array<{ from: number; to: number; label?: string }>;
  /** `joined`: the row under the ruler (always kept); the two lengths laid end to end from the first mark, when revealed. */
  joined?: { first: number; second: number; shown: boolean };
  /** The answer's row: the length asked for, ? while hidden. */
  answer: { value: number; hidden: boolean };
  label?: string;
}

/** The other unit's scale along the same ruler: the same marks' positions in that unit. */
function secondScale(unit: RulerUnit, from: number, to: number): NonNullable<RulerPicture["second"]> {
  const other: RulerUnit = unit === "cm" ? "in" : "cm";
  const factor = unit === "cm" ? 1 / CM_PER_INCH : CM_PER_INCH;
  const a = from * factor, b = to * factor;
  const ticks = rulerTicks(other === "in" ? "in_8" : "cm_mm", a, b);
  return { unit: other, from: a, to: b, minor: ticks.minor, ...(ticks.medium ? { medium: ticks.medium } : {}), labels: ticks.labels };
}

export function deriveRuler(args: JsonObject, frame: JsonObject): RulerPicture {
  const question = questionOf(args);
  const unit = unitOfRuler(args);
  const from = num(frame.from), to = num(frame.to) || 10;
  const objects = rulerObjects(args);
  const reveal = args.reveal !== false;
  return {
    picture: "ruler", question, unit, from, to, broken: frame.broken === true,
    minor: num(frame.minor) || 1, ...(typeof frame.medium === "number" ? { medium: frame.medium } : {}), labels: num(frame.labels) || 1,
    ...(args.second_scale === true ? { second: secondScale(unit, from, to) } : {}),
    objects: objects.map((object) => ({ from: clean(object.lo + object.shift), to: clean(object.hi + object.shift), ...(object.label ? { label: object.label } : {}) })),
    ...(question === "joined" ? { joined: { first: objects[0]!.length, second: objects[1]!.length, shown: reveal } } : {}),
    answer: { value: rulerAnswer(args), hidden: !reveal },
    ...(typeof args.title === "string" ? { label: args.title } : {}),
  };
}

// --- Facts ---

/** The other unit's writing of a length, for `second_scale` (cm to in to two places; in to cm to two places). */
export function otherUnit(value: number, unit: RulerUnit): string {
  const other: RulerUnit = unit === "cm" ? "in" : "cm";
  const converted = unit === "cm" ? value / CM_PER_INCH : value * CM_PER_INCH;
  return `${String(Math.round(converted * 100) / 100)} ${other}`;
}

function facts(args: JsonObject, frame: JsonObject): ComponentFact[] {
  const unit = unitOfRuler(args);
  const objects = rulerObjects(args);
  const second = args.second_scale === true;
  const out: ComponentFact[] = [];
  const minor = num(frame.minor) || RULER_MARKS[kindOf(args)].finest;
  objects.forEach((object, index) => {
    const prefix = index ? "second_" : "";
    const name = object.label ?? (index ? "the second object" : "the object");
    const start = clean(object.lo + object.shift), end = clean(object.hi + object.shift);
    out.push(
      { name: `${prefix}length`, value: clean(object.length), text: rulerMeasureText(object.length, unit), meaning: `how long ${name} is (end − start)${second ? `; in the other unit ${otherUnit(object.length, unit)}` : ""}` },
      { name: `${prefix}start`, value: start, text: rulerMeasureText(start, unit), meaning: `the mark ${name} starts at` },
      { name: `${prefix}end`, value: end, text: rulerMeasureText(end, unit), meaning: `the mark ${name} ends at` },
      { name: `${prefix}sentence`, value: `${measureNumber(end, unit)} − ${measureNumber(start, unit)} = ${rulerMeasureText(object.length, unit)}`, text: `${measureNumber(end, unit)} − ${measureNumber(start, unit)} = ${rulerMeasureText(object.length, unit)}`, meaning: `${name}'s length as end − start` },
    );
    const off = (mark: number) => Math.abs(mark / minor - Math.round(mark / minor)) > 1e-6;
    if (off(start) || off(end)) {
      const nearest = clean(Math.round(end / minor) * minor - Math.round(start / minor) * minor);
      out.push({ name: `${prefix}nearest`, value: nearest, text: rulerMeasureText(nearest, unit), meaning: `${name}'s length to the nearest mark (an end lies between two marks)` });
    }
  });
  const question = questionOf(args);
  if (question === "difference") out.push({ name: "difference", value: rulerAnswer(args), text: rulerMeasureText(rulerAnswer(args), unit), meaning: "how much longer the longer object is" });
  if (question === "joined") out.push({ name: "joined", value: rulerAnswer(args), text: rulerMeasureText(rulerAnswer(args), unit), meaning: "how long the two objects are laid end to end" });
  return out;
}

/** The Position slider's value (§13): the mark the object's left end lies on, never ?. */
function valueText(args: JsonObject, _frame: JsonObject, address: ParameterAddress, value: unknown): string | undefined {
  const name = address.parameter.name;
  if (name !== "shift" && name !== "second_shift") return undefined;
  const object = rulerObjects(args)[name === "shift" ? 0 : 1];
  if (!object) return undefined;
  return rulerMeasureText(clean(object.lo + num(value)), unitOfRuler(args));
}

export const RULER_COMPONENT: ComponentDefinition = {
  id: RULER_COMPONENT_ID,
  major: 1,
  feature: RULER_COMPONENT_FEATURE,
  plugin: { id: "math", version: MEASURE_PLUGIN_VERSION },
  meaning: "a ruler in centimetres or inches with one or two objects laid along it; the question asks an object's length (from any starting mark), how much longer one is, or the two laid end to end",
  signature: SIGNATURE,
  labels: { shift: "位置", second_shift: "位置 2", reveal: "写出答案" },
  valid: () => true,
  dependents,
  settle,
  limits,
  derive: (args, frame) => deriveRuler(args, frame) as unknown as JsonObject,
  written: {
    read,
    text: (args, path) => (["start", "end", "second_start", "second_end"].includes(path) && typeof args[path] === "number" ? rulerMeasureText(args[path] as number, unitOfRuler(args)) : undefined),
  },
  facts,
  valueText,
};
