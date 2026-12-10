/**
 * `math/time_line@1` (decision 0040 §4): a time line from a start time to an end time. The model writes two of the
 * start, the end and the time taken, as the question writes them, and names the third as unknown; for the time taken
 * it says whether the end is the same day or the next. The program works out the third, the jumps (to the next hour,
 * then whole hours, then the minutes left), the line's time ticks and the sentence. Drawn on the number line card
 * (decision 0013) with the component's own time labels (§11 (a): a component field, never the line's content).
 *
 * A held time is minutes from 0:00 of the day the first written time falls on (§4): a next-day end is past 1,440, a
 * start worked out back into the day before is below 0. Labels write the clock time and mark the other day.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import type { NumberLineJump, NumberLinePoint } from "./number-line.js";
import { CLOCKS_COINS_PLUGIN_VERSION } from "./clock-component.js";
import { DAY_MINUTES, DURATION_HOW_TO, TIME_HOW_TO, dayOf, markTime, readDuration, readTime, unmarkTimes, writeDuration, writeTime } from "./time-common.js";

export const TIME_LINE_COMPONENT_ID = "math/time_line";
export const TIME_LINE_COMPONENT_FEATURE = "plugin:math/time-line@1";

const UNKNOWNS = ["end", "start", "duration"] as const;
type Unknown = typeof UNKNOWNS[number];
/** The most a time line covers (§8): one day. */
export const TIME_LINE_MAX_DURATION = DAY_MINUTES;

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "unknown", meaning: "what the question asks for: end (the start and the time taken are given), start (the end and the time taken are given) or duration (the start and the end are given: how long)", type: "choice", required: true, allowed: { choices: UNKNOWNS }, access: "hidden" },
  { name: "start", meaning: "the start time, as the question writes it (2:45, 2:45 pm, 14:45)", type: "exact", required: false, allowed: { min: -DAY_MINUTES, max: 2 * DAY_MINUTES }, access: "adjustable", required_when: { parameter: "unknown", in: ["end", "duration"] } },
  { name: "end", meaning: "the end time, as the question writes it", type: "exact", required: false, allowed: { min: -DAY_MINUTES, max: 2 * DAY_MINUTES }, access: "adjustable", required_when: { parameter: "unknown", in: ["start", "duration"] } },
  { name: "duration", meaning: "the time taken, as the question writes it (35 min, 1 h 45 min, 1小时45分)", type: "exact", required: false, allowed: { min: 0, max: TIME_LINE_MAX_DURATION }, access: "adjustable", required_when: { parameter: "unknown", in: ["end", "start"] } },
  { name: "end_day", meaning: "whether the end is on the same day as the start or the next day (11:30 pm to 1:15 am is next)", type: "choice", required: false, allowed: { choices: ["same", "next"] }, access: "hidden", required_when: { parameter: "unknown", equals: "duration" } },
  { name: "route", meaning: "next_hour jumps to the next whole hour first, then whole hours, then the minutes left; direct is one jump", type: "choice", required: false, default: "next_hour", allowed: { choices: ["next_hour", "direct"] }, access: "hidden" },
  { name: "span", meaning: "times draws the line around the times; day draws the whole day, with noon and midnight", type: "choice", required: false, default: "times", allowed: { choices: ["times", "day"] }, access: "hidden" },
  { name: "format", meaning: "12-hour or 24-hour time", type: "choice", required: false, default: "12", allowed: { choices: ["12", "24"] }, access: "hidden" },
  { name: "reveal", meaning: "the unknown written; off, it is ? (the jumps are still drawn)", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the line's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
  // The program's (§2, §8).
  { name: "periods", meaning: "the program's: whether a time was written with a.m. or p.m. (the labels then write them)", type: "boolean", required: false, default: false, access: "hidden", program: true },
  { name: "time_note", meaning: "the program's: what reading the times noted", type: "choice", required: false, default: "", allowed: { choices: ["", "period_unused", "end_after_start"] }, access: "hidden", program: true },
];

const unknownOf = (args: JsonObject): Unknown => ((UNKNOWNS as readonly string[]).includes(String(args.unknown)) ? args.unknown as Unknown : "end");
const formatOf = (args: JsonObject): "12" | "24" => (args.format === "24" ? "24" : "12");
const num = (value: unknown, fallback = 0) => (typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback);

/**
 * The times read from their text (§2, §4, §8). A next-day end (`end_day` next) is past 1,440. On the 12-hour clock with
 * no a.m. or p.m. written anywhere, an end before the start on the same day is the end's other reading, twelve hours
 * on (11:30 to 1:15 is 13:15), noted: a 12-hour time without a period names two moments, and the one after the start is
 * the end. Held numbers are left as they are.
 */
function read(args: JsonObject, fail: (path: string, message: string) => never, at: string): JsonObject {
  const out: JsonObject = { ...args };
  const times: Record<string, ReturnType<typeof readTime>> = {};
  for (const name of ["start", "end"] as const) {
    const value = args[name];
    if (typeof value !== "string") continue;
    const time = readTime(value);
    if (!time) fail(`${at}/${name}`, `'${name}' is "${value}": ${TIME_HOW_TO}`);
    times[name] = time;
    out[name] = time!.minutes;
    if (time!.period) out.periods = true;
    if (time!.note) out.time_note = time!.note;
  }
  if (typeof args.duration === "string") {
    const minutes = readDuration(args.duration);
    if (minutes === undefined) fail(`${at}/duration`, `'duration' is "${args.duration}": ${DURATION_HOW_TO}`);
    if (minutes! > TIME_LINE_MAX_DURATION) fail(`${at}/duration`, `'duration' is ${writeDuration(minutes!)}: a time line covers at most one day (24 h)`);
    out.duration = minutes!;
  }
  if (times.end && unknownOf(args) === "duration") {
    if (args.end_day === "next") out.end = num(out.end) + DAY_MINUTES;
    else if (formatOf(args) === "12" && !out.periods && typeof out.start === "number" && num(out.end) < num(out.start) && num(out.end) + 720 > num(out.start)) {
      out.end = num(out.end) + 720;
      out.time_note = "end_after_start";
    }
  }
  return out;
}

/** The three times worked out (§4): the unknown from the other two. A swapped pair keeps its negative time (§8). */
export function timeLineOf(args: JsonObject): { unknown: Unknown; start: number; end: number; duration: number } {
  const unknown = unknownOf(args);
  if (unknown === "end") { const start = num(args.start), duration = num(args.duration); return { unknown, start, end: start + duration, duration }; }
  if (unknown === "start") { const end = num(args.end), duration = num(args.duration); return { unknown, start: end - duration, end, duration }; }
  const start = num(args.start), end = num(args.end);
  return { unknown, start, end, duration: end - start };
}

/** The jumps (§4): next_hour is to the next whole hour, then the whole hours, then the minutes left; direct, one. */
export function timeJumps(start: number, end: number, route: string): Array<{ from: number; by: number }> {
  if (end === start) return [];
  if (route === "direct" || end < start) return [{ from: start, by: end - start }];
  const jumps: Array<{ from: number; by: number }> = [];
  let at = start;
  const nextHour = Math.ceil(at / 60) * 60;
  if (nextHour > at && nextHour < end) { jumps.push({ from: at, by: nextHour - at }); at = nextHour; }
  const hours = Math.floor((end - at) / 60) * 60;
  if (hours > 0 && at % 60 === 0) { jumps.push({ from: at, by: hours }); at += hours; }
  if (end > at) jumps.push({ from: at, by: end - at });
  return jumps;
}

const TICK_UNITS = [60, 30, 15, 10, 5, 1] as const;
/** The finest tick every time sits on, kept to at most 120 ticks on the line (§4: base 60, not 1, 2, 5 × 10ⁿ). */
function timeTicks(values: readonly number[], from: number, to: number): { step: number; subdivisions: number } {
  const span = to - from;
  const step = span <= 6 * 60 ? 60 : span <= 12 * 60 ? 120 : span <= 18 * 60 ? 180 : 360;
  const fits = (unit: number) => values.every((value) => ((value % unit) + unit) % unit === 0);
  let unit: number = TICK_UNITS.find(fits) ?? 1;
  while (span / unit > 120) unit = TICK_UNITS[TICK_UNITS.indexOf(unit as typeof TICK_UNITS[number]) - 1] ?? 60;
  if (unit > step) unit = step;
  return { step, subdivisions: Math.max(1, Math.round(step / unit)) };
}

interface TimeFrame { range: { min: number; max: number }; ticks: { step: number; subdivisions: number; labels: "all" } }

/** The line for these times (§6): a quarter of the span each side, at least 30 minutes, never past the days they are on. */
function planTimeFrame(values: readonly number[], span: "times" | "day", widen?: { min: number; max: number }): TimeFrame {
  const low = Math.min(...values), high = Math.max(...values);
  const dayFrom = Math.floor(low / DAY_MINUTES) * DAY_MINUTES;
  const dayTo = Math.max(dayFrom + DAY_MINUTES, Math.ceil(high / DAY_MINUTES) * DAY_MINUTES);
  let min: number, max: number;
  if (span === "day") { min = dayFrom; max = dayTo; } else {
    const room = Math.max(30, Math.round((high - low) / 4));
    min = Math.max(dayFrom, Math.floor((low - room) / 15) * 15);
    max = Math.min(dayTo, Math.ceil((high + room) / 15) * 15);
  }
  if (widen) { min = Math.min(min, widen.min); max = Math.max(max, widen.max); }
  const ticks = timeTicks(values, min, max);
  return { range: { min, max }, ticks: { ...ticks, labels: "all" } };
}

const lessonValues = (args: JsonObject): number[] => { const line = timeLineOf(args); return [line.start, line.end]; };
const spanOf = (args: JsonObject): "times" | "day" => (args.span === "day" ? "day" : "times");

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const values = lessonValues(own);
  const records: SettleRecord[] = [];
  const before = previous as unknown as (TimeFrame & { note?: string; swapped?: boolean }) | undefined;
  const line = timeLineOf(own);
  let frame: TimeFrame;
  if (!before) frame = planTimeFrame(values, spanOf(own));
  else if (values.every((value) => value >= before.range.min && value <= before.range.max)) frame = { range: before.range, ticks: before.ticks };
  else {
    frame = planTimeFrame(values, spanOf(own), before.range);
    records.push({ field: "range", from: structuredClone(before.range) as unknown as JsonObject, to: structuredClone(frame.range) as unknown as JsonObject, reason: "a time the lesson set lies off the line" });
  }
  const note = typeof own.time_note === "string" ? own.time_note : "";
  if (note && before?.note !== note) {
    records.push({ field: "time", from: { note: "" }, to: { note }, reason: note === "period_unused" ? "p.m. not used: the time is written on the 24-hour clock" : "no a.m. or p.m. written: the end is read as the time after the start" });
  }
  const swapped = line.duration < 0;
  if (swapped && before?.swapped !== true) {
    records.push({ field: "duration", from: { start: line.start, end: line.end }, to: { duration: line.duration }, reason: "the end is before the start on the same day: drawn as written, the time taken negative" });
  }
  return { frame: { ...frame, ...(note ? { note } : {}), ...(swapped ? { swapped: true } : {}) } as unknown as JsonObject, records };
}

/**
 * The learner's sliders (§7): inside the line, a minute at a time; the worked-out time stays on the line, and the time
 * taken is at least a minute (the end after the start), so there is always a jump to draw and the card keeps its size.
 */
function limits(args: JsonObject, frameJson: JsonObject, address: ParameterAddress) {
  const frame = frameJson as unknown as TimeFrame;
  const { min, max } = frame.range;
  const name = address.parameter.name;
  if (name === "reveal") return { type: "boolean" as const };
  const line = timeLineOf(args);
  const slider = (low: number, high: number) => (high >= low ? { type: "number" as const, min: low, max: high, step: 1 } : undefined);
  if (line.unknown === "end") {
    if (name === "start") return slider(min, max - line.duration);
    if (name === "duration") return slider(1, Math.min(TIME_LINE_MAX_DURATION, max - line.start));
  }
  if (line.unknown === "start") {
    if (name === "end") return slider(min + line.duration, max);
    if (name === "duration") return slider(1, Math.min(TIME_LINE_MAX_DURATION, line.end - min));
  }
  // The end after the start; a lesson that wrote them the other way round (§8) keeps the whole line to move on.
  if (line.unknown === "duration" && name === "start") return line.end > line.start ? slider(min, line.end - 1) : slider(min, max);
  if (line.unknown === "duration" && name === "end") return line.end > line.start ? slider(line.start + 1, max) : slider(min, max);
  return undefined;
}

/**
 * A held time as the card writes it: the clock time, and a day other than the written times' marked ({next_day},
 * {day_before}: the runtime's words). Held times count from 0:00 of that day (§4), so its day is 0.
 */
function timeText(minutes: number, args: JsonObject): string {
  const day = dayOf(minutes);
  const mark = day > 0 ? " {next_day}" : day < 0 ? " {day_before}" : "";
  return `${markTime(minutes, formatOf(args), args.periods === true)}${mark}`;
}

/** A point's name: the time alone (its day is the line's to show). */
const withoutDayMark = (text: string) => text.replace(/ \{(next_day|day_before)\}/gu, "");

/** The sentence (§9): 2:45 + 35 min = 3:20; 3:20 − 35 min = 2:45; 3:20 − 2:45 = 35 min. `hide` writes the unknown as ?. */
export function timeSentence(args: JsonObject, hide = false): string {
  const line = timeLineOf(args);
  const time = (value: number) => timeText(value, args);
  const unknown = (text: string, which: Unknown) => (hide && line.unknown === which ? "?" : text);
  if (line.unknown === "start") return `${time(line.end)} − ${writeDuration(line.duration)} = ${unknown(time(line.start), "start")}`;
  if (line.unknown === "duration") return `${time(line.end)} − ${time(line.start)} = ${unknown(writeDuration(line.duration), "duration")}`;
  return `${time(line.start)} + ${writeDuration(line.duration)} = ${unknown(time(line.end), "end")}`;
}

export function deriveTimeLine(args: JsonObject, frameJson: JsonObject): JsonObject {
  const frame = frameJson as unknown as TimeFrame;
  const line = timeLineOf(args);
  const reveal = args.reveal !== false;
  const jumps = timeJumps(line.start, line.end, String(args.route ?? "next_hour"));
  const hideDuration = !reveal && line.unknown === "duration";
  const numberJumps: NumberLineJump[] = jumps.map((jump, index) => ({
    as: `j${index + 1}`, from: jump.from, by: jump.by, label: hideDuration ? "?" : `${jump.by < 0 ? "" : "+"}${writeDuration(jump.by)}`,
  }));
  const hidden = !reveal && line.unknown !== "duration" ? [line.unknown === "end" ? line.end : line.start] : [];
  // The start and the end are marked; their times are the ticks' (a hidden one's tick reads ?). A time between two ticks
  // (8:05 on a whole day's quarter hours) is named by its point, ? while it is the hidden answer.
  const unit = frame.ticks.step / frame.ticks.subdivisions;
  const wide = frame.range.max - frame.range.min > 6 * 60;
  const named = (value: number, which: Unknown) => (((value % unit) + unit) % unit === 0 ? {} : { label: hidden.includes(value) && line.unknown === which ? "?" : withoutDayMark(timeText(value, args)) });
  const points: NumberLinePoint[] = [{ as: "start", value: line.start, ...named(line.start, "start") }, { as: "end", value: line.end, ...named(line.end, "end") }];
  return {
    line: {
      ...(typeof args.title === "string" ? { title: args.title } : {}),
      range: { ...frame.range }, ticks: { ...frame.ticks },
      points: points as unknown as JsonObject[], jumps: numberJumps as unknown as JsonObject[],
    },
    view: {
      // Room for every time the learner's sliders can make (§6): a line past six hours crowds its labels onto up to four
      // rows; a line whose ticks are coarser than a minute can name two times between them (the sliders move a minute at
      // a time). Read from the frame, which the learner never changes.
      reserve: { lanes: 1, tick_rows: wide ? 4 : 2, name_rows: unit > 1 ? 2 : 1 },
      time: { format: formatOf(args), periods: args.periods === true, first: 0, ...(spanOf(args) === "day" ? { day: true } : {}) },
      ...(hidden.length ? { hidden } : {}),
    },
    caption: timeSentence(args, !reveal),
  };
}

function facts(args: JsonObject): ComponentFact[] {
  const line = timeLineOf(args);
  const plain = (text: string) => unmarkTimes(text.replace(/ \{next_day\}/gu, " (next day)").replace(/ \{day_before\}/gu, " (the day before)"));
  const jumps = timeJumps(line.start, line.end, String(args.route ?? "next_hour"));
  const sentence = plain(timeSentence(args));
  return [
    { name: "start", value: line.start, text: plain(timeText(line.start, args)), meaning: "the start time" },
    { name: "end", value: line.end, text: plain(timeText(line.end, args)), meaning: "the end time" },
    { name: "duration", value: line.duration, text: writeDuration(line.duration), meaning: "the time taken from the start to the end" },
    ...jumps.map((jump, index): ComponentFact => ({ name: `landing_${index + 1}`, value: jump.from + jump.by, text: plain(timeText(jump.from + jump.by, args)), meaning: `where jump ${index + 1} (${writeDuration(jump.by)}) lands` })),
    { name: "sentence", value: sentence, text: sentence, meaning: "the times as an addition or subtraction" },
  ];
}

/** A slider's value (§13): a time as the card writes it, the other day marked; a time taken as 1 h 45 min. */
function valueText(args: JsonObject, _frame: JsonObject, address: ParameterAddress, value: unknown): string | undefined {
  const name = address.parameter.name;
  if (name === "duration") return writeDuration(num(value));
  if (name !== "start" && name !== "end") return undefined;
  return timeText(num(value), args);
}

export const TIME_LINE_COMPONENT: ComponentDefinition = {
  id: TIME_LINE_COMPONENT_ID,
  major: 1,
  feature: TIME_LINE_COMPONENT_FEATURE,
  plugin: { id: "math", version: CLOCKS_COINS_PLUGIN_VERSION },
  meaning: "a time line from a start time to an end time with jumps to the next hour and then the minutes; given two of the start, the end and the time taken, the program works out the third",
  signature: SIGNATURE,
  labels: { start: "开始", end: "结束", duration: "经过时间", reveal: "写出答案" },
  valid: () => true,
  settle,
  limits,
  derive: deriveTimeLine,
  written: {
    read,
    text: (args, path) => {
      if (path === "duration") return writeDuration(num(args.duration));
      if (path === "start" || path === "end") return writeTime(num(args[path]), formatOf(args), args.periods === true);
      return undefined;
    },
  },
  facts,
  valueText,
};
