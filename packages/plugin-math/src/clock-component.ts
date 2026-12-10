/**
 * `math/clock@1` (decision 0040 §3): one time on an analogue clock face. The model writes the time as the question
 * writes it and says what the question asks: `read` (the face shows the time; reading it is the question) or `set`
 * (the time is given in digits or words; the learner turns the hands to it from `hands`). The program places both
 * hands (the hour hand between the numerals as the minutes go), writes the time as digits or words, and keeps the
 * answer as "?" while `reveal` is off.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { DAY_MINUTES, TIME_HOW_TO, clockMinutes, markTime, readTime, timeWords, writeTime, type Period } from "./time-common.js";

export const CLOCK_COMPONENT_ID = "math/clock";
export const CLOCK_COMPONENT_FEATURE = "plugin:math/clock@1";
/** The math plugin version that introduced the clocks-and-coins components (decision 0040 §16). */
export const CLOCKS_COINS_PLUGIN_VERSION = "0.23.0";

const QUESTIONS = ["read", "set"] as const;
type Question = typeof QUESTIONS[number];
const DISPLAYS = ["none", "digital", "words"] as const;
type Display = typeof DISPLAYS[number];

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "question", meaning: "what the question asks: read (the face shows the time; reading it is the question) or set (the time is given; the hands are turned to it)", type: "choice", required: true, allowed: { choices: QUESTIONS }, access: "hidden" },
  { name: "time", meaning: "the time, as the question writes it (3:45, 3:45 pm, 15:45)", type: "exact", required: true, allowed: { min: 0, max: DAY_MINUTES - 1 }, access: "adjustable" },
  { name: "hands", meaning: "where the hands start before the learner turns them to the time, as a time (12:00)", type: "exact", required: false, allowed: { min: 0, max: DAY_MINUTES - 1 }, access: "adjustable", required_when: { parameter: "question", equals: "set" } },
  { name: "format", meaning: "12-hour or 24-hour time", type: "choice", required: false, default: "12", allowed: { choices: ["12", "24"] }, access: "hidden" },
  { name: "numerals", meaning: "the numbers on the face: arabic (1 to 12) or roman (I to XII)", type: "choice", required: false, default: "arabic", allowed: { choices: ["arabic", "roman"] }, access: "hidden" },
  { name: "marks", meaning: "five_minutes writes 5, 10 … 55 around the face; none writes no minute numbers", type: "choice", required: false, default: "none", allowed: { choices: ["none", "five_minutes"] }, access: "hidden" },
  { name: "halves", meaning: "the right half marked past and the left half to", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "display", meaning: "the time written under the face: digital (3:45), words (quarter to four) or none", type: "choice", required: false, default: "digital", allowed: { choices: DISPLAYS }, access: "hidden" },
  { name: "reveal", meaning: "the answer shown: read writes the time; set adds the right hands as dashed lines. Off, the time read is ? and set shows only the learner's hands", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the clock's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
  // The program's (§2, §8): whether the time was written with a.m. or p.m., and what reading it noted.
  { name: "period", meaning: "the program's: am or pm when the time was written with one", type: "choice", required: false, default: "", allowed: { choices: ["", "am", "pm"] }, access: "hidden", program: true },
  { name: "time_note", meaning: "the program's: period_unused when an a.m. or p.m. was written on a 24-hour time", type: "choice", required: false, default: "", allowed: { choices: ["", "period_unused"] }, access: "hidden", program: true },
];

const questionOf = (args: JsonObject): Question => (args.question === "set" ? "set" : "read");
const displayOf = (args: JsonObject): Display => ((DISPLAYS as readonly string[]).includes(String(args.display)) ? args.display as Display : "digital");
const formatOf = (args: JsonObject): "12" | "24" => (args.format === "24" ? "24" : "12");
const minutesOf = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? clockMinutes(value) : 0);
/** Whether the 12-hour readout writes am or pm: only when the time was written with one (§3). */
const writesPeriod = (args: JsonObject) => formatOf(args) === "12" && (args.period === "am" || args.period === "pm");

/** A time read from its text (§2): minutes on the clock; 24:00 is midnight, 0:00. */
function read(args: JsonObject, fail: (path: string, message: string) => never, at: string): JsonObject {
  const out: JsonObject = { ...args };
  for (const name of ["time", "hands"] as const) {
    const value = args[name];
    if (typeof value !== "string") continue;
    const time = readTime(value);
    if (!time) fail(`${at}/${name}`, `'${name}' is "${value}": ${TIME_HOW_TO}`);
    out[name] = clockMinutes(time!.minutes);
    if (name === "time") {
      out.period = time!.period ?? "";
      out.time_note = time!.note ?? "";
    }
  }
  return out;
}

/** What the card shows where: the face's time (the time for `read`, the hands for `set`) and the time itself. */
export function clockState(args: JsonObject): { question: Question; time: number; face: number } {
  const question = questionOf(args);
  const time = minutesOf(args.time);
  return { question, time, face: question === "read" ? time : minutesOf(args.hands) };
}

/**
 * The hands of `set` never start at the answer (§3, §8): written so at the call, they start at 12:00 (or 6:00 when the
 * time is 12:00), recorded. Only at the call: a lesson that later sets the hands to the time is showing the answer,
 * and a learner who turns them there has answered.
 */
function dependents(args: JsonObject, changed: string | undefined): { args: JsonObject; records: SettleRecord[] } {
  if (changed !== undefined || questionOf(args) !== "set" || typeof args.hands !== "number" || typeof args.time !== "number") return { args, records: [] };
  const time = minutesOf(args.time), hands = minutesOf(args.hands);
  if (hands % 720 !== time % 720) return { args, records: [] };
  const start = time % 720 === 0 ? 360 : 0;
  return { args: { ...args, hands: start }, records: [{ field: "hands", from: { hands }, to: { hands: start }, reason: "the hands started at the answer" }] };
}

/** Where a hand points, in degrees clockwise from 12: the hour hand moves on with the minutes (§3). */
export function handAngles(minutes: number): { hour: number; minute: number } {
  const clock = clockMinutes(minutes);
  return { hour: ((clock % 720) / 720) * 360, minute: ((clock % 60) / 60) * 360 };
}

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const records: SettleRecord[] = [];
  // Records belong to the lesson's own values, once: at the call, or when the lesson's set brings them about.
  const state = clockState(own);
  const before = previous ?? {};
  if (own.time_note === "period_unused" && before.period_unused !== true) {
    records.push({ field: "time", from: { time: minutesOf(own.time) }, to: { time: minutesOf(own.time) }, reason: "p.m. not used: the time is written on the 24-hour clock" });
  }
  // A set with nothing written under the face would show the given time nowhere: it is written as digits (§3).
  const shown: Display = state.question === "set" && displayOf(own) === "none" ? "digital" : displayOf(own);
  if (shown !== displayOf(own) && before.display !== shown) {
    records.push({ field: "display", from: { display: "none" }, to: { display: shown }, reason: "a set question writes the given time: as digits" });
  }
  return { frame: { display: shown, ...(own.time_note === "period_unused" ? { period_unused: true } : {}) }, records };
}

/** The learner's slider: a minute at a time over the day (§7); the hands of `set`, the time of `read`. */
function limits(args: JsonObject, _frame: JsonObject, address: ParameterAddress) {
  const name = address.parameter.name;
  if (name === "reveal") return { type: "boolean" as const };
  const question = questionOf(args);
  if ((name === "time" && question === "read") || (name === "hands" && question === "set")) {
    return { type: "number" as const, min: 0, max: DAY_MINUTES - 1, step: 1 };
  }
  return undefined;
}

/** The picture (language-free): the face, both hands, the right hands of a revealed `set`, and the readout. */
export interface ClockPicture {
  picture: "clock";
  question: Question;
  numerals: "arabic" | "roman";
  five_minutes: boolean;
  halves: boolean;
  /** The time the face shows, in minutes: its hands. */
  face: number;
  hands: { hour: number; minute: number };
  /** `set` with `reveal` on: the right hands, dashed. */
  answer?: { hour: number; minute: number };
  /** The line under the face: what it writes (`?` while it is the hidden answer), in the frame's room. */
  readout: { kind: Display; minutes: number; format: "12" | "24"; period: boolean; hidden: boolean };
  /** The card's heading (the board writes it above the picture, as a counters card's label). */
  label?: string;
}

export function deriveClock(args: JsonObject, frame: JsonObject): ClockPicture {
  const state = clockState(args);
  const reveal = args.reveal !== false;
  const kind = (DISPLAYS as readonly string[]).includes(String(frame.display)) ? frame.display as Display : displayOf(args);
  return {
    picture: "clock",
    question: state.question,
    numerals: args.numerals === "roman" ? "roman" : "arabic",
    five_minutes: args.marks === "five_minutes",
    halves: args.halves === true,
    face: state.face,
    hands: handAngles(state.face),
    ...(state.question === "set" && reveal ? { answer: handAngles(state.time) } : {}),
    readout: { kind, minutes: state.time, format: formatOf(args), period: writesPeriod(args), hidden: state.question === "read" && !reveal },
    ...(typeof args.title === "string" ? { label: args.title } : {}),
  };
}

function facts(args: JsonObject): ComponentFact[] {
  const state = clockState(args);
  const period = args.period === "am" || args.period === "pm" ? args.period as Period : undefined;
  const twelve = writeTime(state.time, "12", period !== undefined);
  const twentyFour = writeTime(state.time, "24", false);
  return [
    { name: "time", value: state.time, text: formatOf(args) === "24" ? twentyFour : twelve, meaning: `the time, as the card writes it (12-hour ${twelve}; 24-hour ${twentyFour})` },
    { name: "words", value: timeWords(state.time, "en", period !== undefined), text: timeWords(state.time, "en", period !== undefined), meaning: `the time in words (Chinese: ${timeWords(state.time, "zh", period !== undefined)})` },
    { name: "period", value: period ?? null, text: period ?? "", meaning: "a.m. or p.m. as the time was written; none when it was written without one" },
    ...(state.question === "set" ? [{ name: "hands", value: state.face, text: writeTime(state.face, "12", false), meaning: "where the hands point now" } as ComponentFact] : []),
  ];
}

/** The slider's value as a time (§13): h:mm, and ? while it is the hidden answer of a `read`. */
function valueText(args: JsonObject, _frame: JsonObject, address: ParameterAddress, value: unknown): string | undefined {
  const name = address.parameter.name;
  if (name !== "time" && name !== "hands") return undefined;
  if (name === "time" && questionOf(args) === "read" && args.reveal === false) return "?";
  return markTime(minutesOf(value), formatOf(args), name === "time" && writesPeriod(args));
}

export const CLOCK_COMPONENT: ComponentDefinition = {
  id: CLOCK_COMPONENT_ID,
  major: 1,
  feature: CLOCK_COMPONENT_FEATURE,
  plugin: { id: "math", version: CLOCKS_COINS_PLUGIN_VERSION },
  meaning: "one time on an analogue clock face with hour and minute hands, the time written as digits or words; the question reads the face or sets the hands",
  signature: SIGNATURE,
  labels: { time: "时间", hands: "指针", reveal: "写出答案" },
  valid: () => true,
  dependents,
  settle,
  limits,
  derive: (args, frame) => deriveClock(args, frame) as unknown as JsonObject,
  written: {
    read,
    text: (args, path) => (path === "time" || path === "hands" ? writeTime(minutesOf(args[path]), formatOf(args), path === "time" && writesPeriod(args)) : undefined),
  },
  facts,
  valueText,
};
