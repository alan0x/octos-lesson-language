/**
 * `math/clock@1` (decision 0040 §3): one time on an analogue clock face. The model writes the time as the question
 * writes it and says what the question asks: `read` (the face shows the time; reading it is the question) or `set`
 * (the time is given in digits or words; the learner turns the hands to it from `hands`) or `angle` (the angle between
 * the hands at the time; owner, 2026-12-11) or `turn` (how far a hand turns in a time taken; owner, 2026-12-11). The
 * program places both hands (the hour hand between the numerals as the
 * minutes go), writes the time as digits or words, draws and measures the angle between the hands, and keeps the
 * answer as "?" while `reveal` is off.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { DAY_MINUTES, DURATION_HOW_TO, TIME_HOW_TO, clockMinutes, markTime, readDuration, readTime, timeWords, writeDuration, writeTime, type Period } from "./time-common.js";

export const CLOCK_COMPONENT_ID = "math/clock";
export const CLOCK_COMPONENT_FEATURE = "plugin:math/clock@1";
/** The math plugin version that introduced the clocks-and-coins components (decision 0040 §16). */
export const CLOCKS_COINS_PLUGIN_VERSION = "0.23.0";

const QUESTIONS = ["read", "set", "angle", "turn"] as const;
type Question = typeof QUESTIONS[number];
const DISPLAYS = ["none", "digital", "words"] as const;
type Display = typeof DISPLAYS[number];

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "question", meaning: "what the question asks: read (the face shows the time; reading it is the question), set (the time is given; the hands are turned to it), angle (the time is given; the angle between the hands is the question) or turn (how far a hand turns from the time in the time taken is the question)", type: "choice", required: true, allowed: { choices: QUESTIONS }, access: "hidden" },
  { name: "time", meaning: "the time, as the question writes it (3:45, 3:45 pm, 15:45); for turn, the time the turn starts from", type: "exact", required: true, allowed: { min: 0, max: DAY_MINUTES - 1 }, access: "adjustable" },
  { name: "hands", meaning: "where the hands start before the learner turns them to the time, as a time (12:00)", type: "exact", required: false, allowed: { min: 0, max: DAY_MINUTES - 1 }, access: "adjustable", required_when: { parameter: "question", equals: "set" } },
  { name: "duration", meaning: "for turn, the time taken, as the question writes it (20 min, 2 h, 15分钟); from 12 to 3 on the minute hand is 15 min", type: "exact", required: false, allowed: { min: 0, max: DAY_MINUTES }, access: "adjustable", required_when: { parameter: "question", equals: "turn" } },
  { name: "hand", meaning: "for turn, the hand whose turn the question asks about: minute or hour", type: "choice", required: false, allowed: { choices: ["minute", "hour"] }, access: "hidden", required_when: { parameter: "question", equals: "turn" } },
  { name: "format", meaning: "12-hour or 24-hour time", type: "choice", required: false, default: "12", allowed: { choices: ["12", "24"] }, access: "hidden" },
  { name: "numerals", meaning: "the numbers on the face: arabic (1 to 12) or roman (I to XII)", type: "choice", required: false, default: "arabic", allowed: { choices: ["arabic", "roman"] }, access: "hidden" },
  { name: "marks", meaning: "five_minutes writes 5, 10 … 55 around the face; none writes no minute numbers", type: "choice", required: false, default: "none", allowed: { choices: ["none", "five_minutes"] }, access: "hidden" },
  { name: "halves", meaning: "the right half marked past and the left half to", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "display", meaning: "the time written under the face: digital (3:45), words (quarter to four) or none", type: "choice", required: false, default: "digital", allowed: { choices: DISPLAYS }, access: "hidden" },
  { name: "reveal", meaning: "the answer shown: read writes the time; set adds the right hands as dashed lines; angle writes the angle's degrees; turn writes the degrees turned. Off, the time read is ?, set shows only the learner's hands, and the angle or the turn is drawn with its degrees ?", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the clock's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
  // The program's (§2, §8): whether the time was written with a.m. or p.m., and what reading it noted.
  { name: "period", meaning: "the program's: am or pm when the time was written with one", type: "choice", required: false, default: "", allowed: { choices: ["", "am", "pm"] }, access: "hidden", program: true },
  { name: "time_note", meaning: "the program's: period_unused when an a.m. or p.m. was written on a 24-hour time", type: "choice", required: false, default: "", allowed: { choices: ["", "period_unused"] }, access: "hidden", program: true },
];

const questionOf = (args: JsonObject): Question => (args.question === "set" || args.question === "angle" || args.question === "turn" ? args.question : "read");
const durationOf = (args: JsonObject): number => (typeof args.duration === "number" && Number.isFinite(args.duration) ? Math.max(0, Math.min(DAY_MINUTES, Math.round(args.duration))) : 0);
const handOf = (args: JsonObject): "minute" | "hour" => (args.hand === "hour" ? "hour" : "minute");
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
  // A turn's time taken (owner, 2026-12-11): as a time line's, at most a day.
  if (typeof args.duration === "string") {
    const minutes = readDuration(args.duration);
    if (minutes === undefined) fail(`${at}/duration`, `'duration' is "${args.duration}": ${DURATION_HOW_TO}`);
    if (minutes! > DAY_MINUTES) fail(`${at}/duration`, `'duration' is ${writeDuration(minutes!)}: a turn is at most one day (24 h)`);
    out.duration = minutes!;
  }
  return out;
}

/** What the card shows where: the face's time (the hands for `set`, the end of the turn for `turn`) and the time itself. */
export function clockState(args: JsonObject): { question: Question; time: number; face: number } {
  const question = questionOf(args);
  const time = minutesOf(args.time);
  return { question, time, face: question === "set" ? minutesOf(args.hands) : question === "turn" ? clockMinutes(time + durationOf(args)) : time };
}

/**
 * How far a hand turns in a time taken (owner, 2026-12-11): the minute hand 6° a minute, the hour hand half a degree;
 * `from` is where the hand starts (degrees from 12), turning clockwise.
 */
export function handTurn(time: number, minutes: number, hand: "minute" | "hour"): { from: number; degrees: number } {
  const start = handAngles(time);
  return hand === "hour" ? { from: start.hour, degrees: minutes / 2 } : { from: start.minute, degrees: minutes * 6 };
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
  // Half a degree a minute and six degrees a minute: exact, so the angle between them is exact in halves of a degree.
  return { hour: (clock % 720) / 2, minute: (clock % 60) * 6 };
}

/**
 * The angle between the hands at a time (owner, 2026-12-11): the smaller of the two, 0 to 180 degrees, in halves of a
 * degree (the hour hand turns half a degree a minute, the minute hand six); `from` is the hand the arc starts at,
 * turning clockwise to the other. At 180 the arc turns clockwise from the hour hand.
 */
export function handsAngle(minutes: number): { degrees: number; larger: number; from: number; to: number } {
  const hands = handAngles(minutes);
  const clockwise = (((hands.minute - hands.hour) % 360) + 360) % 360;
  if (clockwise <= 180) return { degrees: clockwise, larger: 360 - clockwise, from: hands.hour, to: hands.minute };
  return { degrees: 360 - clockwise, larger: clockwise, from: hands.minute, to: hands.hour };
}

/** Degrees as the card and the facts write them: 90°, 7.5°. */
export const degreesText = (degrees: number) => `${Math.round(degrees * 2) / 2}°`;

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

/** The learner's slider: a minute at a time over the day (§7); the hands of `set`, the time of `read` and `angle`. */
function limits(args: JsonObject, _frame: JsonObject, address: ParameterAddress) {
  const name = address.parameter.name;
  if (name === "reveal") return { type: "boolean" as const };
  const question = questionOf(args);
  if (name === "duration" && question === "turn") return { type: "number" as const, min: 0, max: DAY_MINUTES, step: 1 };
  if ((name === "time" && question !== "set") || (name === "hands" && question === "set")) {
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
  readout: { kind: Display; minutes: number; format: "12" | "24"; period: boolean; hidden: boolean; duration?: number };
  /** `angle`: the arc between the hands (clockwise from `from` to `to`, degrees from 12) and its degrees, ? while hidden. */
  angle?: { from: number; to: number; degrees: number; hidden: boolean };
  /** `turn`: the hand that turns, where it starts, the degrees it turns (clockwise; past 360 it goes round), ? while hidden. */
  turn?: { hand: "minute" | "hour"; from: number; degrees: number; hidden: boolean };
  /** The card's heading (the board writes it above the picture, as a counters card's label). */
  label?: string;
}

const pick = ({ from, to, degrees }: { from: number; to: number; degrees: number }) => ({ from, to, degrees });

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
    // A turn's line writes the time taken (20 min), not a time.
    readout: { kind, minutes: state.time, format: formatOf(args), period: writesPeriod(args), hidden: state.question === "read" && !reveal, ...(state.question === "turn" ? { duration: durationOf(args) } : {}) },
    ...(state.question === "angle" ? { angle: { ...pick(handsAngle(state.time)), hidden: !reveal } } : {}),
    ...(state.question === "turn" ? { turn: { hand: handOf(args), ...handTurn(state.time, durationOf(args), handOf(args)), hidden: !reveal } } : {}),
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
    ...(state.question === "angle" ? angleFacts(state.time) : []),
    ...(state.question === "turn" ? turnFacts(state.time, durationOf(args), handOf(args)) : []),
  ];
}

/** `angle`'s facts: the angle between the hands (and the larger one), and where each hand points. */
function angleFacts(time: number): ComponentFact[] {
  const angle = handsAngle(time), hands = handAngles(time);
  return [
    { name: "angle", value: angle.degrees, text: degreesText(angle.degrees), meaning: `the angle between the hands, the smaller one (the larger is ${degreesText(angle.larger)})` },
    { name: "hour_hand", value: hands.hour, text: degreesText(hands.hour), meaning: "where the hour hand points, in degrees clockwise from 12 (it turns 30° an hour, half a degree a minute)" },
    { name: "minute_hand", value: hands.minute, text: degreesText(hands.minute), meaning: "where the minute hand points, in degrees clockwise from 12 (it turns 6° a minute)" },
  ];
}

/** `turn`'s facts: the degrees the hand asked about turns, both hands' turns, the time taken and where it ends. */
function turnFacts(time: number, minutes: number, hand: "minute" | "hour"): ComponentFact[] {
  const turned = handTurn(time, minutes, hand);
  const full = Math.floor(turned.degrees / 360);
  return [
    { name: "turn", value: turned.degrees, text: degreesText(turned.degrees), meaning: `how far the ${hand} hand turns in ${writeDuration(minutes)}${full ? ` (${full} full turn${full > 1 ? "s" : ""} and ${degreesText(turned.degrees - full * 360)})` : ""}` },
    { name: "minute_turn", value: minutes * 6, text: degreesText(minutes * 6), meaning: "how far the minute hand turns (6° a minute, 360° an hour)" },
    { name: "hour_turn", value: minutes / 2, text: degreesText(minutes / 2), meaning: "how far the hour hand turns (half a degree a minute, 30° an hour)" },
    { name: "duration", value: minutes, text: writeDuration(minutes), meaning: "the time taken" },
    { name: "end", value: clockMinutes(time + minutes), text: writeTime(clockMinutes(time + minutes), "12", false), meaning: "where the hands are at the end" },
  ];
}

/** The slider's value as a time (§13): h:mm, and ? while it is the hidden answer of a `read`. */
function valueText(args: JsonObject, _frame: JsonObject, address: ParameterAddress, value: unknown): string | undefined {
  const name = address.parameter.name;
  if (name === "duration") return writeDuration(durationOf({ duration: value as number }));
  if (name !== "time" && name !== "hands") return undefined;
  if (name === "time" && questionOf(args) === "read" && args.reveal === false) return "?";
  return markTime(minutesOf(value), formatOf(args), name === "time" && writesPeriod(args));
}

export const CLOCK_COMPONENT: ComponentDefinition = {
  id: CLOCK_COMPONENT_ID,
  major: 1,
  feature: CLOCK_COMPONENT_FEATURE,
  plugin: { id: "math", version: CLOCKS_COINS_PLUGIN_VERSION },
  meaning: "one time on an analogue clock face with hour and minute hands, the time written as digits or words; the question reads the face, sets the hands, finds the angle between the hands, or how far a hand turns",
  signature: SIGNATURE,
  labels: { time: "时间", hands: "指针", duration: "经过时间", reveal: "写出答案" },
  valid: () => true,
  dependents,
  settle,
  limits,
  derive: (args, frame) => deriveClock(args, frame) as unknown as JsonObject,
  written: {
    read,
    text: (args, path) => (path === "time" || path === "hands" ? writeTime(minutesOf(args[path]), formatOf(args), path === "time" && writesPeriod(args)) : path === "duration" ? writeDuration(durationOf(args)) : undefined),
  },
  facts,
  valueText,
};
