/**
 * `math/number_line_steps@1` (decision 0039 §4): a start and one to four moves, each its own amount, on a number
 * line. The model writes the question's numbers and names the unknown (the end, the start or the one move); the
 * program works out every landing, the unknown and the sum, and splits a move at the next ten or whole when `via`
 * asks (38 + 5 drawn as +2, +3).
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import type { NumberLineContent, NumberLineJump, NumberLinePoint } from "./number-line.js";
import {
  NUMBER_LINE_COMPONENTS_PLUGIN_VERSION, NUMBER_LINE_LABEL_LENGTH, NUMBER_LINE_MAGNITUDE, NUMBER_LINE_UNITS,
  add, addressText, cardValue, compare, exact, exactOf, lineRoom, readLineNumbers, planRoomyFrame, settleLineFrame, SETTLE_REASONS, sub, unitLimits, unitOf, unitProblem, valueOf, writeNumber,
  type Exact, type LineFrame, type Unit,
} from "./number-line-common.js";

export const NUMBER_LINE_STEPS_COMPONENT_ID = "math/number_line_steps";
export const NUMBER_LINE_STEPS_COMPONENT_FEATURE = "plugin:math/number-line-steps@1";

const STEP_UNKNOWNS = ["end", "start", "move"] as const;
type StepUnknown = typeof STEP_UNKNOWNS[number];
const VIAS = ["direct", "next_ten", "next_whole"] as const;

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "unknown", meaning: "the number the question asks for: end (the start and moves are given), start (the end and moves are given) or move (the start and end are given; the program works out the one move)", type: "choice", required: true, allowed: { choices: STEP_UNKNOWNS }, access: "hidden" },
  { name: "start", meaning: "where the path starts", type: "exact", required: false, allowed: { min: -NUMBER_LINE_MAGNITUDE, max: NUMBER_LINE_MAGNITUDE }, access: "adjustable", required_when: { parameter: "unknown", in: ["end", "move"] } },
  { name: "end", meaning: "where the path ends", type: "exact", required: false, allowed: { min: -NUMBER_LINE_MAGNITUDE, max: NUMBER_LINE_MAGNITUDE }, access: "adjustable", required_when: { parameter: "unknown", in: ["start", "move"] } },
  {
    name: "moves", meaning: "the moves in order, one to four, each its own amount: + adds, - subtracts", type: "rows", required: false, allowed: { min_rows: 1, max_rows: 4 }, access: "hidden",
    required_when: { parameter: "unknown", in: ["end", "start"] },
    rows: { fields: [
      { name: "by", meaning: "the move: a positive amount adds, a negative one subtracts; never 0", type: "exact", required: true, allowed: { min: -NUMBER_LINE_MAGNITUDE, max: NUMBER_LINE_MAGNITUDE }, access: "adjustable" },
      { name: "label", meaning: "a word for the move written over its jump (\"tens\"); the program writes its amount when there is none", type: "text", required: false, allowed: { max_length: NUMBER_LINE_LABEL_LENGTH }, access: "hidden" },
    ] },
  },
  { name: "via", meaning: "how a move is drawn: direct (one jump), next_ten (a move past a ten is drawn as two jumps, to that ten and the rest) or next_whole (the same at a whole number)", type: "choice", required: false, default: "direct", allowed: { choices: VIAS }, access: "hidden" },
  { name: "unit", meaning: "the unit the line is cut in: the program's, from the numbers as written (6/8 on eighths, 2.50 on hundredths)", type: "choice", required: false, default: "1", allowed: { choices: NUMBER_LINE_UNITS }, access: "hidden", program: true },
  { name: "mixed", meaning: "fractions past 1 written as mixed numbers (1 1/2), else as improper fractions (3/2)", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "shown", meaning: "how many moves are drawn, the first ones in order, so a lesson can draw the path one move at a time; all when left out. The line is planned for every move, so it keeps its size", type: "integer", required: false, allowed: { min: 0, max: 4 }, access: "adjustable" },
  { name: "reveal", meaning: "the unknown written; off, it is ? (the path is still drawn)", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the line's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
];

type Row = { name: string; by?: unknown; label?: unknown };
const rowsOf = (args: JsonObject): Row[] => (Array.isArray(args.moves) ? args.moves : []) as Row[];
const unknownOf = (args: JsonObject): StepUnknown => (STEP_UNKNOWNS as readonly string[]).includes(String(args.unknown)) ? args.unknown as StepUnknown : "end";
/** How many moves are drawn (`shown`): all when left out, never more than there are (owner 2026-12-10). */
export const shownOf = (args: JsonObject, moves: number): number => Math.min(moves, Math.max(0, Math.round(typeof args.shown === "number" && Number.isFinite(args.shown) ? args.shown : moves)));
const labelOf = (raw: unknown): string | undefined => (typeof raw === "string" && raw.trim() ? raw.trim().slice(0, NUMBER_LINE_LABEL_LENGTH) : undefined);
/**
 * A move's label shows only while the move is the value it was labelled with (owner 2026-12-09, decision 0039 §4:
 * "take 3" is false over −4), whoever changed it, the learner or a lesson's set; once changed, the jump writes its
 * amount and the control its place. The value is the one written with the label at the call, kept in the frame
 * (`labelled`: a label is fixed once the component is called, so no set writes a new one). Compared exactly.
 */
function moveLabelHolds(args: JsonObject, frame: JsonObject, index: number): boolean {
  const own = rowsOf(args)[index];
  const labelled = (frame.labelled as Record<string, [number, number]> | undefined)?.[String(own?.name)];
  if (!own || !labelled) return false;
  return compare(exactOf(own.by, stepPath(args).unit), exact(labelled[0], labelled[1])) === 0;
}

/** The value each labelled move was written with (`moveLabelHolds`), by row name: set at the call, then carried. */
function labelledOf(args: JsonObject, previous: JsonObject | undefined): JsonObject | undefined {
  if (previous) return previous.labelled as JsonObject | undefined;
  const unit = unitOf(args.unit);
  const entries = rowsOf(args).filter((row) => labelOf(row.label)).map((row) => { const by = exactOf(row.by, unit); return [String(row.name), [by.n, by.d]]; });
  return entries.length ? Object.fromEntries(entries) : undefined;
}

/** One jump drawn: from, by, which move it belongs to, and whether it is the first piece of a split move. */
export interface StepJump { from: Exact; by: Exact; move: number; piece: number }

/** The path worked out (§4). */
export interface StepPath {
  unit: Unit;
  unknown: StepUnknown;
  start: Exact;
  end: Exact;
  /** Each move's amount, the unknown one worked out. */
  moves: Exact[];
  /** Each jump drawn: a split move is two. */
  jumps: StepJump[];
  /** Every landing, in order, the end last. */
  landings: Exact[];
}

/** The boundary a move from `from` by `by` passes first, when it passes one strictly (`via`), else undefined. */
function boundary(from: Exact, by: Exact, size: number): Exact | undefined {
  const target = add(from, by);
  const forward = by.n > 0;
  const f = valueOf(from) / size;
  const next = forward ? Math.floor(f + 1e-9) + 1 : Math.ceil(f - 1e-9) - 1;
  const mark = exact(next * size);
  return forward ? (compare(mark, target) < 0 ? mark : undefined) : (compare(mark, target) > 0 ? mark : undefined);
}

export function stepPath(args: JsonObject): StepPath {
  const unit = unitOf(args.unit);
  const unknown = unknownOf(args);
  let start: Exact, end: Exact, moves: Exact[];
  if (unknown === "move") {
    start = exactOf(args.start, unit);
    end = exactOf(args.end, unit);
    moves = [sub(end, start)];
  } else {
    moves = rowsOf(args).map((row) => exactOf(row.by, unit));
    const total = moves.reduce(add, exact(0));
    if (unknown === "end") { start = exactOf(args.start, unit); end = add(start, total); }
    else { end = exactOf(args.end, unit); start = sub(end, total); }
  }
  const via = String(args.via ?? "direct");
  const size = via === "next_ten" ? 10 : via === "next_whole" ? 1 : 0;
  const jumps: StepJump[] = [];
  const landings: Exact[] = [];
  let at = start;
  moves.forEach((by, move) => {
    const mark = size && by.n !== 0 ? boundary(at, by, size) : undefined;
    if (mark) {
      const first = sub(mark, at);
      jumps.push({ from: at, by: first, move, piece: 0 });
      landings.push(mark);
      jumps.push({ from: mark, by: sub(by, first), move, piece: 1 });
    } else {
      jumps.push({ from: at, by, move, piece: 0 });
    }
    at = add(at, by);
    landings.push(at);
  });
  return { unit, unknown, start, end, moves, jumps, landings };
}

const signed = (value: Exact, unit: Unit, mixed: boolean) => (value.n < 0 ? writeNumber(value, unit, mixed) : `+${writeNumber(value, unit, mixed)}`);

/**
 * The path's sum as the facts and the card write it: "38 + 5 = 43", split moves as their pieces "38 + 2 + 3 = 43".
 * `hide` writes the unknown as "?" (`reveal` off): the start, the end, or the one move (as one term, split or not).
 */
export function stepSentence(path: StepPath, mixed: boolean, hide?: StepUnknown): string {
  const write = (value: Exact) => writeNumber(value, path.unit, mixed);
  const term = (by: Exact) => (by.n < 0 ? ` − ${write({ n: -by.n, d: by.d })}` : ` + ${write(by)}`);
  const parts = hide === "move" ? [path.moves[0]!.n < 0 ? " − ?" : " + ?"] : path.jumps.map((jump) => term(jump.by));
  return `${hide === "start" ? "?" : write(path.start)}${parts.join("")} = ${hide === "end" ? "?" : write(path.end)}`;
}

function frameValues(path: StepPath): Exact[] {
  return [path.start, ...path.landings];
}
// With room for the learner's sliders (§8): the start moves, and a jump grows as well as shrinks.
const planFor = (fraction: boolean, mixed: boolean, unit: Unit) => (values: readonly Exact[], from?: number, to?: number): LineFrame =>
  planRoomyFrame(values, 1 / unit.denominator, { fraction, mixed, ...(from !== undefined ? { from } : {}), ...(to !== undefined ? { to } : {}) });

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const path = stepPath(own);
  const plan = planFor(path.unit.kind === "fraction", own.mixed === true, path.unit);
  // The labelled values ride with the frame, apart from the line's own range and ticks.
  const labelled = labelledOf(own, previous);
  const { labelled: _carried, ...line } = previous ?? {};
  const { frame, changed, why } = settleLineFrame(frameValues(path), previous ? line : undefined, plan, { room: (values) => lineRoom(values, 1 / path.unit.denominator, undefined, 0) });
  const kept = { ...(frame as unknown as JsonObject), ...(labelled ? { labelled } : {}) };
  // More moves shown than there are: every move is drawn, recorded (the ratio table's precedent).
  const records: SettleRecord[] = typeof own.shown === "number" && own.shown > path.moves.length
    ? [{ field: "shown", from: { shown: own.shown }, to: { shown: path.moves.length }, reason: "more moves shown than there are: every move is drawn" }] : [];
  if (!changed) return { frame: kept, records };
  return { frame: kept, records: [{ field: "range", from: structuredClone(line), to: frame as unknown as JsonObject, reason: SETTLE_REASONS[why ?? "off"] }, ...records] };
}

/**
 * A learner's slider keeps every landing on the line (§8, §9): the start or end moves the whole path; a move moves the
 * landings after it, keeps its sign and never stops at 0.
 */
function limits(args: JsonObject, frameJson: JsonObject, address: ParameterAddress) {
  const frame = frameJson as unknown as LineFrame;
  const path = stepPath(args);
  const { min, max } = frame.range;
  const values = frameValues(path).map(valueOf);
  const name = address.row ? address.row.field.name : address.parameter.name;
  if (name === "reveal") return { type: "boolean" as const };
  if (name === "shown") return { type: "integer" as const, min: 0, max: path.moves.length };
  // The unknown is worked out, never set.
  if (name === path.unknown) return undefined;
  if (name === "start" || name === "end") {
    // The whole path shifts with it (the start when the end is unknown, the end when the start is).
    if (path.unknown === "move") {
      // Start and end are each their own point; they stay apart and on the line.
      const other = valueOf(name === "start" ? path.end : path.start);
      const limitsAll = unitLimits(frame, path.unit, min, max);
      if (!limitsAll) return undefined;
      const step = limitsAll.step;
      const forward = name === "start" ? other > valueOf(path.start) : valueOf(path.end) > other;
      return name === "start"
        ? (forward ? unitLimits(frame, path.unit, min, other - step) : unitLimits(frame, path.unit, other + step, max))
        : (forward ? unitLimits(frame, path.unit, other + step, max) : unitLimits(frame, path.unit, min, other - step));
    }
    const anchor = valueOf(name === "start" ? path.start : path.end);
    const low = min - (Math.min(...values) - anchor), high = max - (Math.max(...values) - anchor);
    return unitLimits(frame, path.unit, low, high);
  }
  if (name === "by" && address.row) {
    const index = rowsOf(args).findIndex((row) => row.name === address.row!.name);
    if (index < 0) return undefined;
    const by = valueOf(path.moves[index]!);
    const before = landingIndexBefore(path, index);
    // The end unknown: the landings from this move on shift by the change. The start unknown: the start and the
    // landings before this move shift the other way.
    const later = path.unknown === "end";
    const shifted = (later ? path.landings.slice(before) : [path.start, ...path.landings.slice(0, before)]).map(valueOf);
    const deltaLow = later ? Math.max(...shifted.map((value) => min - value)) : Math.max(...shifted.map((value) => value - max));
    const deltaHigh = later ? Math.min(...shifted.map((value) => max - value)) : Math.min(...shifted.map((value) => value - min));
    const step = 1 / path.unit.denominator;
    // A move keeps its sign and never stops at 0.
    const low = by > 0 ? Math.max(step, by + deltaLow) : by + deltaLow;
    const high = by > 0 ? by + deltaHigh : Math.min(-step, by + deltaHigh);
    return unitLimits(frame, path.unit, low, high);
  }
  return undefined;
}

/** How many landings come before move `index`'s first (a split move lands twice). */
function landingIndexBefore(path: StepPath, index: number): number {
  return path.jumps.filter((jump) => jump.move < index).length;
}

function valid(args: JsonObject): true | { reason: string } {
  const unit = unitOf(args.unit);
  const unknown = unknownOf(args);
  for (const name of ["start", "end"] as const) {
    const problem = unitProblem(args[name], unit, `'${name}'`);
    if (problem) return { reason: problem };
  }
  for (const [index, row] of rowsOf(args).entries()) {
    const problem = unitProblem(row.by, unit, `move ${index + 1}`);
    if (problem) return { reason: problem };
    if (typeof row.by === "number" && exactOf(row.by, unit).n === 0) return { reason: `move ${index + 1} is 0: every move adds or subtracts an amount` };
  }
  if (unknown === "move" && typeof args.start === "number" && typeof args.end === "number" && compare(exactOf(args.start, unit), exactOf(args.end, unit)) === 0) {
    return { reason: "the start and the end are the same number: there is no move to find" };
  }
  const path = stepPath(args);
  if ([path.start, ...path.landings].some((value) => Math.abs(valueOf(value)) > NUMBER_LINE_MAGNITUDE)) return { reason: `a landing is past ±${NUMBER_LINE_MAGNITUDE}` };
  return true;
}

/**
 * The picture: a number line card's content, the card's own drawing (`view`: room kept, the "?" tick) and its words
 * row. With `reveal` off the unknown is "?" on its point, its tick or its jump, and in the sum; the path is drawn.
 */
export function deriveSteps(args: JsonObject, frameJson: JsonObject): JsonObject {
  const frame = frameJson as unknown as LineFrame;
  const path = stepPath(args);
  const mixed = args.mixed === true;
  const reveal = args.reveal !== false;
  const hide = reveal ? undefined : path.unknown;
  // The moves drawn so far (`shown`): the path up to the last one's landing; the end only once every move is drawn.
  const shown = shownOf(args, path.moves.length);
  const whole = shown === path.moves.length;
  const drawnJumps = path.jumps.filter((jump) => jump.move < shown);
  const reached = drawnJumps.length ? add(drawnJumps.at(-1)!.from, drawnJumps.at(-1)!.by) : path.start;
  // The tick under each end writes its number; a point is named only while it is the unknown ("?"). Its row is kept.
  const points: NumberLinePoint[] = [
    { as: "start", value: cardValue(path.start), ...(hide === "start" ? { label: "?" } : {}) },
    ...(whole ? [{ as: "end", value: cardValue(path.end), ...(hide === "end" ? { label: "?" } : {}) }]
      : drawnJumps.length ? [{ as: "reached", value: cardValue(reached), ...(hide === "start" ? { label: "?" } : {}) }] : []),
  ];
  const rows = rowsOf(args);
  const jumps: NumberLineJump[] = drawnJumps.map((jump, index) => {
    const own = moveLabelHolds(args, frameJson, jump.move) ? labelOf(rows[jump.move]?.label) : undefined;
    const split = path.jumps.some((other) => other !== jump && other.move === jump.move);
    const text = hide === "move" ? "?" : own && !split ? own : signed(jump.by, path.unit, mixed);
    return { as: `j${index + 1}`, from: cardValue(jump.from), by: cardValue(jump.by), label: text };
  });
  // Lanes: a path one way never overlaps itself; one that turns may need a lane per jump, and a move split by `via`
  // is two (§8). A slider keeps every move's sign, so the count never changes.
  const turns = path.moves.some((move) => move.n > 0) && path.moves.some((move) => move.n < 0);
  const most = path.moves.length * (String(args.via ?? "direct") === "direct" ? 1 : 2);
  const hidden = hide === "start" ? [valueOf(path.start)] : hide === "end" ? [valueOf(path.end)] : [];
  const line: JsonObject = {
    ...(typeof args.title === "string" ? { title: args.title } : {}),
    range: { ...frame.range }, ticks: { ...frame.ticks },
    points: points as unknown as JsonObject[], jumps: jumps as unknown as JsonObject[],
  };
  const view: JsonObject = { reserve: { lanes: turns ? most : 1, tick_rows: 2, name_rows: 1 }, ...(hidden.length ? { hidden } : {}) };
  return { line, view, caption: whole ? stepSentence(path, mixed, hide) : partialSentence(path, shown, mixed, hide) };
}

/**
 * The sum of the moves drawn so far (`shown` below every move): "2 3/4 − 1 = 1 3/4", up to the landing reached, never
 * the end. With `reveal` off, a number worked out from the unknown is "?" (the start, and so every landing, when the
 * start is unknown); no move is drawn yet: the start alone.
 */
export function partialSentence(path: StepPath, shown: number, mixed: boolean, hide?: StepUnknown): string {
  const write = (value: Exact) => writeNumber(value, path.unit, mixed);
  const jumps = path.jumps.filter((jump) => jump.move < shown);
  const start = hide === "start" ? "?" : write(path.start);
  if (!jumps.length) return start;
  const term = (by: Exact) => (by.n < 0 ? ` − ${write({ n: -by.n, d: by.d })}` : ` + ${write(by)}`);
  const reached = add(jumps.at(-1)!.from, jumps.at(-1)!.by);
  return `${start}${jumps.map((jump) => term(jump.by)).join("")} = ${hide === "start" ? "?" : write(reached)}`;
}

function facts(args: JsonObject): ComponentFact[] {
  const path = stepPath(args);
  const mixed = args.mixed === true;
  const write = (value: Exact) => writeNumber(value, path.unit, mixed);
  const sentence = stepSentence(path, mixed);
  return [
    { name: "start", value: valueOf(path.start), text: write(path.start), meaning: "where the path starts" },
    { name: "end", value: valueOf(path.end), text: write(path.end), meaning: "where the path ends" },
    ...path.moves.map((move, index): ComponentFact => ({ name: `move_${index + 1}`, value: valueOf(move), text: signed(move, path.unit, mixed), meaning: `move ${index + 1}` })),
    ...path.landings.map((landing, index): ComponentFact => ({ name: `landing_${index + 1}`, value: valueOf(landing), text: write(landing), meaning: `where jump ${index + 1} lands` })),
    { name: "sentence", value: sentence, text: sentence, meaning: "the path as a sum, each jump drawn as its own term" },
  ];
}

export const NUMBER_LINE_STEPS_COMPONENT: ComponentDefinition = {
  id: NUMBER_LINE_STEPS_COMPONENT_ID,
  major: 1,
  feature: NUMBER_LINE_STEPS_COMPONENT_FEATURE,
  plugin: { id: "math", version: NUMBER_LINE_COMPONENTS_PLUGIN_VERSION },
  meaning: "a path of one to four jumps on a number line, each its own amount; the program works out the landings, the unknown and the sum",
  signature: SIGNATURE,
  labels: { start: "起点", end: "终点", moves: "每一步", "moves.*": "第 {n} 步", shown: "画出的步数", reveal: "写出答案" },
  valid,
  settle,
  limits,
  derive: deriveSteps,
  labelHolds: (args, frame, parameter, index) => parameter !== "moves" || moveLabelHolds(args, frame, index),
  // `shown` left out is every move: the control and a lesson's reveal start from there (the ratio table's precedent).
  unset: (args, address) => (address.parameter.name === "shown" ? stepPath(args).moves.length : undefined),
  written: {
    read: (args, fail, at) => readLineNumbers(args, ["start", "end", "moves.by"], fail, at),
    text: addressText,
  },
  facts,
  // The unknown has no slider; `shown` would write the sum up to each landing.
  withholds: (args) => (args.reveal === false ? [] : undefined),
};
