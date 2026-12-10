/**
 * Times and durations as the question writes them (decision 0040 §2), shared by `math/clock@1` and `math/time_line@1`.
 * A card holds a time as minutes from 0:00 of its day, read from text such as "3:45", "3:45 pm", "15:45" or
 * "下午3:45"; a duration as minutes, from "35 min", "1 h 45 min" or "1小时45分". The writers here are the ones the card,
 * its controls and its facts all use, so what the lesson states and what the card shows never differ.
 */

/** Minutes in a day. */
export const DAY_MINUTES = 1440;

export type Period = "am" | "pm";

/** A time as read: minutes from 0:00 (0 to 1440), the period it was written with, and what the reading noted. */
export interface ReadTime {
  minutes: number;
  period?: Period;
  /** `period_unused`: an a.m. or p.m. on a 24-hour time (13:45 pm), read as the 24-hour time. */
  note?: "period_unused";
}

export const TIME_HOW_TO = "write the time as the question writes it, such as 3:45, 3:45 pm or 15:45";
export const DURATION_HOW_TO = "write the time taken as the question writes it, such as 35 min, 1 h 45 min or 1小时45分";

const PREFIXES: ReadonlyArray<[RegExp, Period]> = [[/^(上午|凌晨|早上)/u, "am"], [/^(下午|晚上|中午|傍晚)/u, "pm"]];
const SUFFIX = /\s*(a\.?\s?m\.?|p\.?\s?m\.?)$/iu;

/** A time written as text, read; undefined when it is not a time written as a question writes one. */
export function readTime(text: string): ReadTime | undefined {
  let rest = text.trim().replace(/：/gu, ":");
  let period: Period | undefined;
  for (const [pattern, which] of PREFIXES) {
    if (pattern.test(rest)) { period = which; rest = rest.replace(pattern, "").trim(); }
  }
  const suffix = SUFFIX.exec(rest);
  if (suffix) {
    if (period) return undefined;
    period = /^p/iu.test(suffix[1]!) ? "pm" : "am";
    rest = rest.slice(0, suffix.index).trim();
  }
  const match = /^(\d{1,2}):(\d{2})$/u.exec(rest);
  if (!match) return undefined;
  const hours = Number(match[1]), minutes = Number(match[2]);
  if (minutes > 59 || hours > 24 || (hours === 24 && minutes !== 0)) return undefined;
  if (!period) return { minutes: hours * 60 + minutes };
  // 13:45 pm: a 24-hour time with a period it does not need; read as the 24-hour time, noted (§8).
  if (hours === 0 || hours > 12) return { minutes: hours * 60 + minutes, period, note: "period_unused" };
  const hour = (hours % 12) + (period === "pm" ? 12 : 0);
  return { minutes: hour * 60 + minutes, period };
}

/** A duration written as text, in minutes; undefined when it is not one. */
export function readDuration(text: string): number | undefined {
  const rest = text.trim().replace(/\s+/gu, " ");
  const whole = /^(?:(\d+)\s*(?:h|hr|hrs|hour|hours|小时|个小时))?\s*(?:(\d+)\s*(?:m|min|mins|minute|minutes|分钟|分))?$/iu.exec(rest);
  if (!whole || (whole[1] === undefined && whole[2] === undefined)) return undefined;
  const hours = whole[1] === undefined ? 0 : Number(whole[1]);
  const minutes = whole[2] === undefined ? 0 : Number(whole[2]);
  if (whole[1] !== undefined && whole[2] !== undefined && minutes > 59) return undefined;
  return hours * 60 + minutes;
}

/** Minutes brought into one day (0 to 1439): 24:00 and every later day's time is that day's clock time. */
export const clockMinutes = (minutes: number): number => ((Math.round(minutes) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;

/** Which day a held time falls on, from the card's first day: −1 the day before, 0 the same day, 1 the next. */
export const dayOf = (minutes: number): number => (minutes === DAY_MINUTES ? 0 : Math.floor(minutes / DAY_MINUTES));

const two = (value: number) => String(value).padStart(2, "0");

/**
 * A time as digits: 24-hour (15:45, 00:00) or 12-hour (3:45, with " am"/" pm" only when `period` says to write one).
 * 24:00 writes 24:00 on a 24-hour line, where it is the end of the day.
 */
export function writeTime(minutes: number, format: "12" | "24", period: boolean): string {
  if (format === "24" && minutes === DAY_MINUTES) return "24:00";
  const clock = clockMinutes(minutes);
  const hours = Math.floor(clock / 60), mins = clock % 60;
  if (format === "24") return `${two(hours)}:${two(mins)}`;
  const hour = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour}:${two(mins)}${period ? (hours < 12 ? " am" : " pm") : ""}`;
}

/**
 * A time as a card writes it for the board (§12): as `writeTime`, but a.m. and p.m. as marks ({am}, {pm}) the runtime
 * writes in the board's words (3:45 pm; 下午3:45). Facts and the model's texts use `writeTime`.
 */
export function markTime(minutes: number, format: "12" | "24", period: boolean): string {
  const plain = writeTime(minutes, format, false);
  if (!period || format === "24") return plain;
  return `${plain} ${clockMinutes(minutes) < 720 ? "{am}" : "{pm}"}`;
}
/** A marked text with its a.m. and p.m. as plain English (the facts, the model's texts). */
export const unmarkTimes = (text: string) => text.replace(/ \{(am|pm)\}/gu, " $1");

/** A duration as the card writes it: 35 min, 2 h, 1 h 45 min, 0 min; negative with a minus (−35 min, §8). */
export function writeDuration(minutes: number): string {
  const sign = minutes < 0 ? "−" : "";
  const total = Math.abs(Math.round(minutes));
  const hours = Math.floor(total / 60), mins = total % 60;
  if (hours === 0) return `${sign}${mins} min`;
  return `${sign}${hours} h${mins ? ` ${mins} min` : ""}`;
}

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty"];
const englishNumber = (value: number): string => (value < 20 ? ONES[value]! : `${TENS[Math.floor(value / 10)]}${value % 10 ? `-${ONES[value % 10]}` : ""}`);

/**
 * The time in words (§12). English: three o'clock, half past three, quarter past three, quarter to four, ten past
 * three, twenty to four; a minute that is not a multiple of five says "minutes" (seven minutes past three). Chinese: the
 * school form 3时45分, 3时 on the hour. Hours are the 12-hour clock's; the period is written only when `period` says.
 */
export function timeWords(minutes: number, language: "en" | "zh", period: boolean): string {
  const clock = clockMinutes(minutes);
  const hours = Math.floor(clock / 60), mins = clock % 60;
  const twelve = (hour: number) => (hour % 12 === 0 ? 12 : hour % 12);
  if (language === "zh") {
    const prefix = period ? (hours < 12 ? "上午" : "下午") : "";
    return `${prefix}${twelve(hours)}时${mins ? `${mins}分` : ""}`;
  }
  const suffix = period ? (hours < 12 ? " am" : " pm") : "";
  const name = (hour: number) => englishNumber(twelve(hour));
  if (mins === 0) return `${name(hours)} o'clock${suffix}`;
  if (mins === 30) return `half past ${name(hours)}${suffix}`;
  if (mins === 15) return `quarter past ${name(hours)}${suffix}`;
  if (mins === 45) return `quarter to ${name(hours + 1)}${suffix}`;
  const unit = (count: number) => (count % 5 === 0 ? "" : count === 1 ? " minute" : " minutes");
  if (mins < 30) return `${englishNumber(mins)}${unit(mins)} past ${name(hours)}${suffix}`;
  return `${englishNumber(60 - mins)}${unit(60 - mins)} to ${name(hours + 1)}${suffix}`;
}
