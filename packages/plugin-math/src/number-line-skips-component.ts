/**
 * `math/number_line_skips@1` (decision 0039 §5): equal jumps from a start on a number line. The model writes two of
 * the jump size, the jump count and the end, and names the third as unknown; the program works it out (3 × 4 = 12,
 * 12 ÷ 3 = 4 jumps, 12 in 4 jumps is 3 each), every hop and landing, and what is left when the end is not a whole
 * number of jumps away.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import type { NumberLineContent, NumberLineJump, NumberLinePoint } from "./number-line.js";
import {
  NUMBER_LINE_COMPONENTS_PLUGIN_VERSION, NUMBER_LINE_MAGNITUDE, NUMBER_LINE_UNITS,
  absolute, add, addressText, cardValue, readLineNumbers, compare, exact, exactOf, exactPlaces, over, lineRoom, planRoomyFrame, settleLineFrame, SETTLE_REASONS, sub, times, unitLimits, unitOf, unitProblem, valueOf, writeNumber,
  type Exact, type LineFrame, type Unit,
} from "./number-line-common.js";

export const NUMBER_LINE_SKIPS_COMPONENT_ID = "math/number_line_skips";
export const NUMBER_LINE_SKIPS_COMPONENT_FEATURE = "plugin:math/number-line-skips@1";
/** The most jumps a card draws (the number line's hops). */
export const SKIPS_MAX_COUNT = 24;

const SKIP_UNKNOWNS = ["end", "count", "size"] as const;
type SkipUnknown = typeof SKIP_UNKNOWNS[number];

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "unknown", meaning: "the number the question asks for: end (the jump size and count are given), count (the start, end and jump size are given: how many jumps) or size (the start, end and count are given: how big each jump is)", type: "choice", required: true, allowed: { choices: SKIP_UNKNOWNS }, access: "hidden" },
  { name: "start", meaning: "where the jumps start", type: "exact", required: false, default: 0, allowed: { min: -NUMBER_LINE_MAGNITUDE, max: NUMBER_LINE_MAGNITUDE }, access: "adjustable" },
  { name: "size", meaning: "how big each jump is, more than 0", type: "exact", required: false, allowed: { min: 0, max: NUMBER_LINE_MAGNITUDE }, access: "adjustable", required_when: { parameter: "unknown", in: ["end", "count"] } },
  { name: "count", meaning: `how many jumps, 1 to ${SKIPS_MAX_COUNT}`, type: "integer", required: false, allowed: { min: 1, max: SKIPS_MAX_COUNT }, access: "adjustable", required_when: { parameter: "unknown", in: ["end", "size"] } },
  { name: "end", meaning: "where the jumps end", type: "exact", required: false, allowed: { min: -NUMBER_LINE_MAGNITUDE, max: NUMBER_LINE_MAGNITUDE }, access: "adjustable", required_when: { parameter: "unknown", in: ["count", "size"] } },
  { name: "direction", meaning: "which way the jumps go: forward (adding) or back (subtracting)", type: "choice", required: false, allowed: { choices: ["forward", "back"] }, access: "hidden", required_when: { parameter: "unknown", equals: "end" } },
  { name: "unit", meaning: "the unit the line is cut in: the program's, from the numbers as written (6/8 on eighths, 2.50 on hundredths)", type: "choice", required: false, default: "1", allowed: { choices: NUMBER_LINE_UNITS }, access: "hidden", program: true },
  { name: "mixed", meaning: "fractions past 1 written as mixed numbers (1 1/2), else as improper fractions (3/2)", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "reveal", meaning: "the unknown written; off, it is ? (the jumps are still drawn)", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the line's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
];

const unknownOf = (args: JsonObject): SkipUnknown => (SKIP_UNKNOWNS as readonly string[]).includes(String(args.unknown)) ? args.unknown as SkipUnknown : "end";

/** The jumps worked out (§5). */
export interface Skips {
  unit: Unit;
  unknown: SkipUnknown;
  start: Exact;
  /** A jump's size, always positive; `step` carries the direction. */
  size: Exact;
  step: Exact;
  count: number;
  /** Where the whole jumps end. */
  reached: Exact;
  /** What is left past the last whole jump, toward the end (count unknown only); zero otherwise. */
  remainder: Exact;
  /** The end: the last whole jump's landing plus the rest. */
  end: Exact;
}

export function skipsOf(args: JsonObject): Skips {
  const unit = unitOf(args.unit);
  const unknown = unknownOf(args);
  const start = exactOf(args.start ?? 0, unit);
  if (unknown === "end") {
    const size = absolute(exactOf(args.size, unit));
    const count = Math.max(1, Math.min(SKIPS_MAX_COUNT, Math.round(Number(args.count) || 1)));
    const step = args.direction === "back" ? { n: -size.n, d: size.d } : size;
    const end = add(start, times(step, count));
    return { unit, unknown, start, size, step, count, reached: end, remainder: exact(0), end };
  }
  const end = exactOf(args.end, unit);
  const distance = sub(end, start);
  const sign = distance.n < 0 ? -1 : 1;
  if (unknown === "count") {
    const size = absolute(exactOf(args.size, unit));
    const step = sign < 0 ? { n: -size.n, d: size.d } : size;
    const whole = size.n === 0 ? 0 : Math.floor(valueOf(absolute(distance)) / valueOf(size) + 1e-9);
    const count = Math.min(SKIPS_MAX_COUNT, whole);
    const reached = add(start, times(step, count));
    return { unit, unknown, start, size, step, count, reached, remainder: absolute(sub(end, reached)), end };
  }
  const count = Math.max(1, Math.min(SKIPS_MAX_COUNT, Math.round(Number(args.count) || 1)));
  const step = over(distance, count);
  return { unit, unknown, start, size: absolute(step), step, count, reached: end, remainder: exact(0), end };
}

/**
 * The sentence the facts and the card write: 4 × 3 = 12; 12 ÷ 3 = 4; 14 ÷ 3 = 4 r 2; 12 ÷ 4 = 3. `remainder` is the
 * word before what is left: "r" in the facts, the card's own word (余, r) through the runtime. `hide` writes the
 * unknown as "?" (`reveal` off).
 */
export function skipSentence(skips: Skips, mixed: boolean, remainder = "r", hide = false): string {
  const write = (value: Exact) => writeNumber(value, skips.unit, mixed);
  const distance = absolute(sub(skips.end, skips.start));
  if (skips.unknown === "end") {
    const from = skips.start.n === 0 ? "" : `${write(skips.start)} ${skips.step.n < 0 ? "−" : "+"} `;
    const result = skips.start.n === 0 ? write(absolute(skips.end)) : write(skips.end);
    return `${from}${skips.count} × ${write(skips.size)} = ${hide ? "?" : result}`;
  }
  if (skips.unknown === "count") {
    const rest = skips.remainder.n === 0 ? "" : ` ${remainder} ${hide ? "?" : write(skips.remainder)}`;
    return `${write(distance)} ÷ ${write(skips.size)} = ${hide ? "?" : skips.count}${rest}`;
  }
  return `${write(distance)} ÷ ${skips.count} = ${hide ? "?" : write(skips.size)}`;
}

// With room for the learner's sliders (§8): the start moves, and a jump grows as well as shrinks.
// Room for one more jump and for one more unit on every jump, too, so the count and the size can grow (§8).
const leastRoom = (skips: Skips): number => Math.max(skips.count / skips.unit.denominator, valueOf(skips.size));
const planFor = (fraction: boolean, mixed: boolean, unit: Unit, least: number) => (values: readonly Exact[], from?: number, to?: number): LineFrame =>
  planRoomyFrame(values, 1 / unit.denominator, { fraction, mixed, ...(from !== undefined ? { from } : {}), ...(to !== undefined ? { to } : {}) }, least);
const landings = (skips: Skips): Exact[] => Array.from({ length: skips.count + 1 }, (_, index) => add(skips.start, times(skips.step, index)));

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const skips = skipsOf(own);
  const values = [...landings(skips), skips.end];
  // A jump worked out with no short decimal (7 in 3 jumps: 7/3) is drawn on fraction ticks.
  const fraction = skips.unit.kind === "fraction" || exactPlaces(skips.step) === undefined;
  const { frame, changed, why } = settleLineFrame(values, previous, planFor(fraction, own.mixed === true, skips.unit, leastRoom(skips)), { room: (each) => lineRoom(each, 1 / skips.unit.denominator, leastRoom(skips), 0) });
  if (!changed) return { frame: frame as unknown as JsonObject, records: [] };
  return { frame: frame as unknown as JsonObject, records: [{ field: "range", from: structuredClone(previous!), to: frame as unknown as JsonObject, reason: SETTLE_REASONS[why ?? "off"] }] };
}

/** The learner's sliders keep every landing on the line (§8, §9); the count stops at what the line holds. */
function limits(args: JsonObject, frameJson: JsonObject, address: ParameterAddress) {
  const frame = frameJson as unknown as LineFrame;
  const skips = skipsOf(args);
  const { min, max } = frame.range;
  const name = address.parameter.name;
  const step = 1 / skips.unit.denominator;
  if (name === "reveal") return { type: "boolean" as const };
  const start = valueOf(skips.start);
  const forward = skips.step.n >= 0;
  const room = forward ? max - start : start - min;
  if (skips.unknown === "end") {
    const size = valueOf(skips.size);
    if (name === "start") {
      const span = size * skips.count;
      return forward ? unitLimits(frame, skips.unit, min, max - span) : unitLimits(frame, skips.unit, min + span, max);
    }
    if (name === "size") return unitLimits(frame, skips.unit, step, room / skips.count);
    if (name === "count") return { type: "integer" as const, min: 1, max: Math.max(1, Math.min(SKIPS_MAX_COUNT, Math.floor(room / size + 1e-9))) };
    return undefined;
  }
  const end = valueOf(skips.end);
  const distance = Math.abs(end - start);
  if (skips.unknown === "count") {
    const size = valueOf(skips.size);
    // At least one jump fits, and at most 24.
    if (name === "size") return unitLimits(frame, skips.unit, Math.max(step, distance / SKIPS_MAX_COUNT), Math.max(step, distance));
    if (name === "start") return end > start ? unitLimits(frame, skips.unit, Math.max(min, end - size * SKIPS_MAX_COUNT), end - size) : unitLimits(frame, skips.unit, end + size, Math.min(max, end + size * SKIPS_MAX_COUNT));
    if (name === "end") return end > start ? unitLimits(frame, skips.unit, start + size, Math.min(max, start + size * SKIPS_MAX_COUNT)) : unitLimits(frame, skips.unit, Math.max(min, start - size * SKIPS_MAX_COUNT), start - size);
    return undefined;
  }
  // The size unknown: the start and end stay apart, on their side; the count is any number of jumps.
  if (name === "count") return { type: "integer" as const, min: 1, max: SKIPS_MAX_COUNT };
  if (name === "start") return end > start ? unitLimits(frame, skips.unit, min, end - step) : unitLimits(frame, skips.unit, end + step, max);
  if (name === "end") return end > start ? unitLimits(frame, skips.unit, start + step, max) : unitLimits(frame, skips.unit, min, start - step);
  return undefined;
}

function valid(args: JsonObject): true | { reason: string } {
  const unit = unitOf(args.unit);
  const unknown = unknownOf(args);
  for (const name of ["start", "size", "end"] as const) {
    const problem = unitProblem(args[name], unit, `'${name}'`);
    if (problem) return { reason: problem };
  }
  if (typeof args.size === "number" && exactOf(args.size, unit).n <= 0) return { reason: "'size' is more than 0: a jump moves" };
  if (unknown !== "end" && typeof args.end === "number" && compare(exactOf(args.end, unit), exactOf(args.start ?? 0, unit)) === 0) {
    return { reason: "the start and the end are the same number: there are no jumps between them" };
  }
  if (unknown === "count" && typeof args.size === "number" && typeof args.end === "number") {
    const distance = Math.abs(valueOf(exactOf(args.end, unit)) - valueOf(exactOf(args.start ?? 0, unit)));
    const size = valueOf(exactOf(args.size, unit));
    if (size > distance + 1e-9) return { reason: `a jump of ${args.size} is longer than the way from the start to the end: no whole jump fits` };
    if (distance / size > SKIPS_MAX_COUNT + 1e-9) return { reason: `that is more than ${SKIPS_MAX_COUNT} jumps: a card draws at most ${SKIPS_MAX_COUNT}` };
  }
  const skips = skipsOf(args);
  if ([skips.start, skips.end].some((value) => Math.abs(valueOf(value)) > NUMBER_LINE_MAGNITUDE)) return { reason: `the end is past ±${NUMBER_LINE_MAGNITUDE}` };
  return true;
}

/**
 * The picture: the hops as jumps, the start and end marked, the card's own drawing (`view`) and its words row. With
 * `reveal` off the unknown is "?": the end (its point and tick), the count (the hops are still drawn, to count), or
 * the size (on every hop).
 */
export function deriveSkips(args: JsonObject, frameJson: JsonObject): JsonObject {
  const frame = frameJson as unknown as LineFrame;
  const skips = skipsOf(args);
  const mixed = args.mixed === true;
  const reveal = args.reveal !== false;
  const write = (value: Exact) => writeNumber(value, skips.unit, mixed);
  const stops = landings(skips);
  // A hop's label: its size, "?" while it is the unknown; past 12 hops only the first is labelled.
  const hopText = !reveal && skips.unknown === "size" ? "?" : `${skips.step.n < 0 ? "−" : "+"}${write(skips.size)}`;
  const jumps: NumberLineJump[] = stops.slice(0, -1).map((from, index) => ({
    as: `h${index + 1}`, from: cardValue(from), by: cardValue(skips.step), ...(index === 0 || skips.count <= 12 ? { label: hopText } : {}),
  }));
  if (skips.remainder.n !== 0) {
    jumps.push({ as: "rest", from: cardValue(skips.reached), by: cardValue(sub(skips.end, skips.reached)), label: !reveal ? "?" : write(skips.remainder) });
  }
  const hideEnd = !reveal && skips.unknown === "end";
  // The tick under each end writes its number; the end is named only while it is the unknown ("?"). Its row is kept.
  const points: NumberLinePoint[] = [
    { as: "start", value: cardValue(skips.start) },
    { as: "end", value: cardValue(skips.end), ...(hideEnd ? { label: "?" } : {}) },
  ];
  const line: JsonObject = {
    ...(typeof args.title === "string" ? { title: args.title } : {}),
    range: { ...frame.range }, ticks: { ...frame.ticks },
    points: points as unknown as JsonObject[], jumps: jumps as unknown as JsonObject[],
  };
  // One lane: equal jumps one way never overlap; two tick rows and a name row whatever the count (§8).
  const view: JsonObject = { reserve: { lanes: 1, tick_rows: 2, name_rows: 1 }, ...(hideEnd ? { hidden: [valueOf(skips.end)] } : {}) };
  return { line, view, caption: skipSentence(skips, mixed, "{remainder}", !reveal) };
}

function facts(args: JsonObject): ComponentFact[] {
  const skips = skipsOf(args);
  const mixed = args.mixed === true;
  const write = (value: Exact) => writeNumber(value, skips.unit, mixed);
  const sentence = skipSentence(skips, mixed);
  return [
    { name: "start", value: valueOf(skips.start), text: write(skips.start), meaning: "where the jumps start" },
    { name: "size", value: valueOf(skips.size), text: write(skips.size), meaning: "how big each jump is" },
    { name: "count", value: skips.count, text: String(skips.count), meaning: "how many whole jumps" },
    { name: "end", value: valueOf(skips.end), text: write(skips.end), meaning: "where the jumps end" },
    ...(skips.remainder.n !== 0 ? [{ name: "remainder", value: valueOf(skips.remainder), text: write(skips.remainder), meaning: "what is left past the last whole jump, short of the end" } as ComponentFact] : []),
    { name: "sentence", value: sentence, text: sentence, meaning: "the jumps as a multiplication or division (r: what is left)" },
  ];
}

export const NUMBER_LINE_SKIPS_COMPONENT: ComponentDefinition = {
  id: NUMBER_LINE_SKIPS_COMPONENT_ID,
  major: 1,
  feature: NUMBER_LINE_SKIPS_COMPONENT_FEATURE,
  plugin: { id: "math", version: NUMBER_LINE_COMPONENTS_PLUGIN_VERSION },
  meaning: "equal jumps from a start on a number line; given two of the jump size, the count and the end, the program works out the third and every landing",
  signature: SIGNATURE,
  labels: { start: "起点", size: "每次跳多少", count: "跳几次", end: "终点", reveal: "写出答案" },
  valid,
  settle,
  limits,
  derive: deriveSkips,
  written: {
    read: (args, fail, at) => readLineNumbers(args, ["start", "size", "end"], fail, at),
    text: addressText,
  },
  facts,
  // The unknown has no slider; the jumps stay drawn, to count.
  withholds: (args) => (args.reveal === false ? [] : undefined),
};
