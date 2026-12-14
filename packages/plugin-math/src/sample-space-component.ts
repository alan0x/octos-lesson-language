/**
 * `math/sample_space@1` (decision 0043 §2): the outcomes of two or three stages, as a grid (two stages: the first across,
 * the second down) or a tree. The model writes each stage's outcomes as rows (a label, a number when the outcome has
 * one, how many of it when the stage is a bag), marks the event's outcomes (`event`) and the given ones (`given`), and
 * names the question: `count` (how many outcomes), `probability` (the event's) or `given` (the event's, with the given
 * outcomes as the whole). The program lists every outcome (one per label combination), multiplies each path's
 * probability along (count over total; without replacement, from the first stage's bag less what was drawn before),
 * works out the event (the marks joined by and/or, the complement, or a rule on the first two stages' sum, product or
 * difference), counts it, and keeps the answer as "?" while `reveal` is off.
 *
 * The learner's `steps` lists the outcomes one at a time (unset: all listed) and `whole` greys every outcome outside the
 * given ones (given only, with a given mark). Neither changes the card's size: the frame (the view drawn and the
 * outcomes' count) comes from the lesson's hidden values only.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, ParameterLimits, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { EVENT_CONDITIONS, PROBABILITY_SETS_PLUGIN_VERSION, SETTLED_ABOVE } from "./chance-component.js";
import type { EventWords } from "./event-words.js";

export const SAMPLE_SPACE_COMPONENT_ID = "math/sample_space";
export const SAMPLE_SPACE_COMPONENT_FEATURE = "plugin:math/sample-space@1";
const QUESTIONS = ["count", "probability", "given"] as const;
export type SampleSpaceQuestion = typeof QUESTIONS[number];
export const SAMPLE_SPACE_LIMITS = Object.freeze({ outcomes: 12, count: 20 });
/** A tree with more leaves than this draws the first stage only, each branch with "× n each" (decision 0043 §2). */
export const SAMPLE_SPACE_TREE_LEAVES = 36;
const stage = (name: string, meaning: string, required: boolean): ComponentParameter => ({
  name, meaning, type: "rows", required, allowed: { min_rows: 2, max_rows: SAMPLE_SPACE_LIMITS.outcomes }, access: "hidden",
  rows: { fields: [
    { name: "label", meaning: "the outcome as the question names it", type: "text", required: true, allowed: { max_length: 24 }, access: "hidden" },
    { name: "number", meaning: "its number, when it has one", type: "integer", required: false, allowed: { min: -1000, max: 1000 }, access: "hidden" },
    { name: "count", meaning: "how many of it (a bag's counters of this colour)", type: "integer", required: false, default: 1, allowed: { min: 1, max: SAMPLE_SPACE_LIMITS.count }, access: "hidden" },
    { name: "event", meaning: "the event takes it", type: "boolean", required: false, default: false, access: "hidden" },
    { name: "given", meaning: "given: the whole takes it", type: "boolean", required: false, default: false, access: "hidden" },
  ] },
});
const SIGNATURE: readonly ComponentParameter[] = [
  { name: "question", meaning: "what the question asks: count (how many outcomes), probability (the event's) or given (the event's, with the given outcomes as the whole); fixed when the card is created, so the one the problem finally asks", type: "choice", required: true, allowed: { choices: QUESTIONS }, access: "hidden" },
  stage("first", "the first stage's outcomes, one row each (a coin, a die, a spinner, a bag or a list of choices)", true),
  stage("second", "the second stage's outcomes", true),
  stage("third", "a third stage's outcomes, when there is one", false),
  { name: "replace", meaning: "false: the stages are draws from one bag, not put back", type: "boolean", required: false, default: true, access: "hidden" },
  { name: "join", meaning: "how the stages' marked outcomes make the event: and (each marked stage's), or (any one)", type: "choice", required: false, allowed: { choices: ["and", "or"] }, access: "hidden" },
  { name: "not", meaning: "the event is every outcome the marks (or the number rule) do not make", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "combine", meaning: "the event by a number: none (the marks), or the first two stages' sum, product or difference (the larger less the smaller)", type: "choice", required: false, default: "none", allowed: { choices: ["none", "sum", "product", "difference"] }, access: "hidden" },
  { name: "condition", meaning: "with combine: the rule on that number", type: "choice", required: false, default: "equal", allowed: { choices: EVENT_CONDITIONS.filter((each) => each !== "marked") }, access: "hidden" },
  { name: "number", meaning: "the rule's number", type: "integer", required: false, allowed: { min: -1000, max: 1000 }, access: "hidden" },
  { name: "view", meaning: "grid (two stages) or tree", type: "choice", required: false, default: "grid", allowed: { choices: ["grid", "tree"] }, access: "hidden" },
  { name: "steps", meaning: "the program's: how many outcomes are listed so far", type: "integer", required: false, allowed: { min: 0, max: SETTLED_ABOVE }, access: "adjustable", program: true, model: "sets" },
  { name: "whole", meaning: "the learner's: given: every outcome, or the given ones, as the whole", type: "choice", required: false, default: "all", allowed: { choices: ["all", "given"] }, access: "adjustable", program: true, model: "none" },
  { name: "reveal", meaning: "the answer written under the picture; off, it is ?", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the picture's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
];

// --- Reading the arguments ---

const STAGES = ["first", "second", "third"] as const;
type Combine = "none" | "sum" | "product" | "difference";
/** The conditions that take the rule's number. */
const NUMBER_CONDITIONS: readonly string[] = ["at_least", "at_most", "more_than", "less_than", "equal", "multiple_of"];

/** One outcome of a stage as the card uses it. */
export interface SampleSpaceRow { label: string; number?: number; count: number; event: boolean; given: boolean }

const int = (value: unknown, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback);
const questionOf = (args: JsonObject): SampleSpaceQuestion => ((QUESTIONS as readonly string[]).includes(String(args.question)) ? args.question as SampleSpaceQuestion : "count");
const combineOf = (args: JsonObject): Combine => (["sum", "product", "difference"].includes(String(args.combine)) ? args.combine as Combine : "none");
const conditionOf = (args: JsonObject): string => (typeof args.condition === "string" && args.condition !== "marked" && (EVENT_CONDITIONS as readonly string[]).includes(args.condition) ? args.condition : "equal");
const replaceOf = (args: JsonObject) => args.replace !== false;
const numberOf = (args: JsonObject): number | undefined => (typeof args.number === "number" && Number.isFinite(args.number) ? Math.round(args.number) : undefined);

function rowOf(row: JsonObject): SampleSpaceRow {
  const number = typeof row.number === "number" && Number.isFinite(row.number) ? Math.round(row.number) : undefined;
  return {
    label: typeof row.label === "string" ? row.label.trim() : "",
    ...(number !== undefined ? { number } : {}),
    count: Math.max(1, Math.min(SAMPLE_SPACE_LIMITS.count, int(row.count, 1))),
    event: row.event === true, given: row.given === true,
  };
}
/** Each stage's rows as written (two or three stages; a third with fewer than two rows is no stage). */
function writtenStages(args: JsonObject): SampleSpaceRow[][] {
  const out: SampleSpaceRow[][] = [];
  for (const name of STAGES) {
    const rows = Array.isArray(args[name]) ? (args[name] as JsonObject[]).map(rowOf) : [];
    if (name === "third" && rows.length < 2) break;
    out.push(rows);
  }
  return out;
}

/** Whether a later stage, written beside the bag, differs from it (labels, numbers or counts, row by row). */
const differsFromBag = (bag: SampleSpaceRow[], rows: SampleSpaceRow[]) =>
  rows.length !== bag.length || rows.some((row, index) => row.label !== bag[index]!.label || row.number !== bag[index]!.number || row.count !== bag[index]!.count);

/**
 * The rows each stage draws from. With replacement, its own. Without (`replace` false), every stage draws from the first
 * stage's bag: a later stage's labels, numbers and counts are not used, and its marks are read by row place (its row k
 * marks the bag's row k; never by label), so "first red, second blue" stays writable.
 */
function stagesOf(args: JsonObject): SampleSpaceRow[][] {
  const written = writtenStages(args);
  if (replaceOf(args)) return written;
  const bag = written[0]!;
  return written.map((rows, s) => (s === 0 ? bag : bag.map((row, index) => ({ ...row, event: rows[index]?.event === true, given: rows[index]?.given === true }))));
}

/** The stages (1, 2, 3) whose outcomes carry an event mark, as the card reads them (without replacement, by row place). */
export function sampleSpaceMarkedStages(args: JsonObject): number[] {
  return stagesOf(args).flatMap((rows, s) => (rows.some((row) => row.event) ? [s + 1] : []));
}

/**
 * Whether `join` decides the event (decision 0043 §20, owner 2026-12-14): the question is probability or given, the event
 * is the marks (combine none), and two or more stages carry event marks. Given marks never count (the given stages always
 * meet); count asks no event.
 */
export function sampleSpaceJoinDecides(args: JsonObject): boolean {
  return questionOf(args) !== "count" && combineOf(args) === "none" && sampleSpaceMarkedStages(args).length >= 2;
}

/** `join` needed: where it decides the event, the call writes it (no default; §20). */
function required(args: JsonObject): Array<{ parameter: string; reason: string; recorded: string }> {
  if (!sampleSpaceJoinDecides(args)) return [];
  const stages = sampleSpaceMarkedStages(args).map((stage) => STAGES[stage - 1]).join(", ");
  return [{ parameter: "join", recorded: "and", reason: `the ${stages} stages carry event marks, so the event is and (each of them marked) or or (any one of them marked)` }];
}

/**
 * A new card's event (decision 0043 §20, owner 2026-12-14): a probability or given question marks its event when the card
 * is created (event marks are hidden: no later set can add them), unless the event is a number rule (combine). Marks are
 * read as the card reads them (without replacement, by row place). A recorded call played back is never asked.
 */
function validNew(args: JsonObject): true | { reason: string } {
  const question = questionOf(args);
  if (question === "count" || combineOf(args) !== "none" || sampleSpaceMarkedStages(args).length > 0) return true;
  return { reason: `question is ${question} and no outcome carries event: true (combine is none): the event's outcomes are marked event: true when the card is created, as a later set cannot mark them; reveal: false writes the answer as ? until a later section turns it on` };
}

// --- Exact fractions (integers only) ---

const gcd = (a: number, b: number): number => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
/** A probability as numerator and denominator. */
export type SampleSpaceFraction = [number, number];
const lowest = ([n, d]: SampleSpaceFraction): SampleSpaceFraction => { const g = gcd(n, d); return [n / g, d / g]; };

/** A fraction as the card writes it in lowest terms: 0, 1, 1/4. */
export function sampleSpaceFractionText(fraction: SampleSpaceFraction): string {
  const [n, d] = lowest(fraction);
  return d === 1 ? String(n) : `${n}/${d}`;
}
/** Decimal places a decimal stops at, when it stops within 4; undefined when it repeats or runs longer. */
function places(fraction: SampleSpaceFraction): number | undefined {
  let [, d] = lowest(fraction);
  let twos = 0, fives = 0;
  while (d % 2 === 0) { d /= 2; twos += 1; }
  while (d % 5 === 0) { d /= 5; fives += 1; }
  const k = Math.max(twos, fives);
  return d === 1 && k <= 4 ? k : undefined;
}
const trim = (text: string) => (text.includes(".") ? text.replace(/0+$/u, "").replace(/\.$/u, "") : text);
/** The decimal: exact when it stops within 4 places (0.25), else to 3 places after "≈" (≈ 0.333). */
export function sampleSpaceDecimalText(fraction: SampleSpaceFraction): string {
  const value = fraction[0] / fraction[1];
  const k = places(fraction);
  return k !== undefined ? trim(value.toFixed(k)) : `≈ ${trim(value.toFixed(3))}`;
}
/** The percent: exact when it stops within 2 places (25%, 12.5%), else to 1 place after "≈" (≈ 33.3%). */
export function sampleSpacePercentText(fraction: SampleSpaceFraction): string {
  const value = (100 * fraction[0]) / fraction[1];
  const k = places(fraction);
  return k !== undefined ? `${trim(value.toFixed(Math.max(0, k - 2)))}%` : `≈ ${trim(value.toFixed(1))}%`;
}
/** "1/4 = 0.25 = 25%", "1/3 ≈ 0.333 ≈ 33.3%", "0", "1": the probability as the card writes it. */
export function sampleSpaceProbabilityText(fraction: SampleSpaceFraction): string {
  const text = sampleSpaceFractionText(fraction);
  if (lowest(fraction)[1] === 1) return text;
  const join = (part: string) => (part.startsWith("≈") ? ` ${part}` : ` = ${part}`);
  return `${text}${join(sampleSpaceDecimalText(fraction))}${join(sampleSpacePercentText(fraction))}`;
}

// --- The outcomes ---

/** One path: a row of each stage drawn (fewer when the bag ran out), and its probability's numerator over the common denominator. */
interface Path { rows: number[]; weights: Array<[number, number]>; numerator: number }

/**
 * Every path, first stage first (the listing order): with replacement each stage's rows, weighted count over the stage's
 * total; without, the bag's rows still in it, weighted what is left of it over what is left in all, ending when the bag is
 * empty. Every path has the same depth, so the denominator (the product of the totals along) is common to all.
 */
function pathsOf(stages: SampleSpaceRow[][], replace: boolean): { paths: Path[]; denominator: number; depth: number } {
  const paths: Path[] = [];
  const bagTotal = stages[0]!.reduce((sum, row) => sum + row.count, 0);
  const depth = replace ? stages.length : Math.min(stages.length, bagTotal);
  let denominator = 1;
  for (let s = 0; s < depth; s += 1) denominator *= replace ? stages[s]!.reduce((sum, row) => sum + row.count, 0) : bagTotal - s;
  const walk = (s: number, rows: number[], weights: Array<[number, number]>, numerator: number, left: number[]) => {
    if (s === depth) { paths.push({ rows, weights, numerator }); return; }
    const counts = replace ? stages[s]!.map((row) => row.count) : left;
    const total = counts.reduce((sum, count) => sum + count, 0);
    counts.forEach((count, index) => {
      if (count <= 0) return;
      const next = replace ? left : left.map((each, at) => (at === index ? each - 1 : each));
      walk(s + 1, [...rows, index], [...weights, [count, total]], numerator * count, next);
    });
  };
  walk(0, [], [], 1, stages[0]!.map((row) => row.count));
  return { paths, denominator, depth };
}

const combined = (combine: Combine, a: number, b: number) => (combine === "sum" ? a + b : combine === "product" ? a * b : Math.abs(a - b));
const isPrime = (n: number) => { if (n < 2) return false; for (let k = 2; k * k <= n; k += 1) if (n % k === 0) return false; return true; };
/** Whether a number meets the rule (the rule's number undefined: a rule that takes one is met by none). */
function meets(condition: string, value: number, number: number | undefined): boolean {
  if (condition === "even") return value % 2 === 0;
  if (condition === "odd") return Math.abs(value % 2) === 1;
  if (condition === "prime") return isPrime(value);
  if (number === undefined) return false;
  if (condition === "at_least") return value >= number;
  if (condition === "at_most") return value <= number;
  if (condition === "more_than") return value > number;
  if (condition === "less_than") return value < number;
  if (condition === "multiple_of") return number === 0 ? value === 0 : value % number === 0;
  return value === number;
}

/** The outcomes worked out once: the paths, each one's event and given, and the counts and probabilities. */
export interface SampleSpaceModel {
  question: SampleSpaceQuestion;
  stages: SampleSpaceRow[][];
  replace: boolean;
  combine: Combine;
  paths: Path[];
  depth: number;
  denominator: number;
  /** Each path's combined number (combine only; null when a row has no number). */
  values: Array<number | null>;
  event: boolean[];
  given: boolean[];
  /** Whether a given mark is used (question given, a stage with a given mark). */
  givenMarked: boolean;
  total: number;
  eventCount: number;
  givenCount: number;
  bothCount: number;
  /** Probabilities over the common denominator: the event's, the given whole's, both. */
  pEvent: SampleSpaceFraction;
  pGiven: SampleSpaceFraction;
  pBoth: SampleSpaceFraction;
  /** Every path equally likely. */
  uniform: boolean;
}

export function sampleSpaceModel(args: JsonObject): SampleSpaceModel {
  const question = questionOf(args);
  const replace = replaceOf(args);
  const stages = stagesOf(args);
  const combine = combineOf(args);
  const { paths, denominator, depth } = pathsOf(stages, replace);
  const condition = conditionOf(args), number = numberOf(args);
  const values = paths.map((path) => {
    if (combine === "none" || path.rows.length < 2) return null;
    const a = stages[0]![path.rows[0]!]!.number, b = stages[1]![path.rows[1]!]!.number;
    return a === undefined || b === undefined ? null : combined(combine, a, b);
  });
  const markedStages = stages.map((rows, s) => s).filter((s) => stages[s]!.some((row) => row.event));
  // Two or more marked stages: `join` decides, and core refuses a call without it (`sampleSpaceRequired`, §20). With one
  // marked stage, and and or take the same outcomes.
  const join = args.join === "or" ? "or" : "and";
  const not = args.not === true;
  const ruleWithoutNumber = NUMBER_CONDITIONS.includes(condition) && number === undefined;
  const event = paths.map((path, index) => {
    // The number rule: an outcome with no number, or a rule missing its number, is outside the event, with not as well
    // (not takes the outcomes whose number the rule does not take).
    if (combine !== "none") return values[index] !== null && !ruleWithoutNumber && meets(condition, values[index]!, number) !== not;
    let taken = false;
    if (markedStages.length) {
      const marked = (s: number) => s < path.rows.length && stages[s]![path.rows[s]!]!.event;
      taken = join === "or" ? markedStages.some(marked) : markedStages.every(marked);
    }
    return taken !== not;
  });
  const givenStages = question === "given" ? stages.map((rows, s) => s).filter((s) => stages[s]!.some((row) => row.given)) : [];
  const given = paths.map((path) => givenStages.every((s) => s < path.rows.length && stages[s]![path.rows[s]!]!.given));
  const sum = (flags: boolean[]) => paths.reduce((total, path, index) => total + (flags[index] ? path.numerator : 0), 0);
  const both = event.map((flag, index) => flag && given[index]!);
  return {
    question, stages, replace, combine, paths, depth, denominator, values, event, given, givenMarked: givenStages.length > 0,
    total: paths.length, eventCount: event.filter(Boolean).length, givenCount: given.filter(Boolean).length, bothCount: both.filter(Boolean).length,
    pEvent: [sum(event), denominator], pGiven: [sum(given), denominator], pBoth: [sum(both), denominator],
    uniform: paths.every((path) => path.numerator === paths[0]!.numerator),
  };
}

/** The answer's probability: the event's, or the event's within the given whole; null when the given whole cannot happen. */
export function sampleSpaceProbability(model: SampleSpaceModel): SampleSpaceFraction | null {
  if (model.question === "given") return model.pGiven[0] === 0 ? null : lowest([model.pBoth[0], model.pGiven[0]]);
  return lowest(model.pEvent);
}

/** An outcome as the card and the facts write it: its labels, joined. */
const outcomeText = (model: SampleSpaceModel, path: Path) => path.rows.map((row, s) => model.stages[s]![row]!.label).join(", ");

// --- What the card does with odd inputs (settle records, and the notes fact) ---

type Note = { flag: string; record: SettleRecord };

function notesOf(args: JsonObject, model: SampleSpaceModel = sampleSpaceModel(args)): Note[] {
  const out: Note[] = [];
  const note = (flag: string, field: string, from: JsonObject, to: JsonObject, reason: string) => out.push({ flag, record: { field, from, to, reason } });
  const question = model.question, combine = model.combine;
  const written = writtenStages(args);
  const anyEvent = model.stages.some((rows) => rows.some((row) => row.event));
  const anyGiven = written.some((rows) => rows.some((row) => row.given));
  const condition = conditionOf(args), number = numberOf(args);
  if (combine === "none" && !anyEvent && question !== "count") {
    note("empty_event", "event", { marked: 0 }, { event: args.not === true ? "every outcome" : "no outcome" },
      args.not === true ? "no outcome is marked event: the marks make no outcome, so not takes every outcome" : "no outcome is marked event: the event has no outcome (count 0, probability 0)");
  }
  if (question === "given" && !model.givenMarked) note("no_given", "given", { marked: 0 }, { whole: "every outcome" }, "no outcome is marked given: the whole is every outcome");
  if (question !== "given" && anyGiven) note("given_unused", "given", { question }, { given: null }, "the question is not given: the given marks are not used");
  if (combine !== "none") {
    if (anyEvent) note("marks_unused", "event", { combine }, { event: null }, `the event is the ${combine}'s rule: the event marks are not used`);
    // join with a number rule is read as nothing, with no note (owner 2026-12-14): Coach asks every create for it.
    const lacking = model.stages.slice(0, 2).flatMap((rows, s) => rows.filter((row) => row.number === undefined).map((row) => `${STAGES[s]}: ${row.label}`));
    if (lacking.length) note("no_number_rows", "number", { rows: lacking.join("; ") }, { outside: true }, `a row with no number is outside the event${args.not === true ? ", with not as well" : ""} (${lacking.join("; ")})`);
    if (NUMBER_CONDITIONS.includes(condition) && number === undefined) note("no_rule_number", "number", { condition }, { event: "no outcome" }, `${condition} needs the rule's number, and none is written: no outcome is in the event${args.not === true ? ", with not as well" : ""}`);
    if (!NUMBER_CONDITIONS.includes(condition) && number !== undefined) note("number_unused", "number", { number }, { number: null }, `${condition} takes no number: the number is not used`);
    if (condition === "multiple_of" && number === 0) note("multiple_of_zero", "number", { number: 0 }, { multiple_of: 0 }, "the only multiple of 0 is 0");
  } else {
    if (args.condition !== undefined) note("condition_unused", "condition", { condition: String(args.condition) }, { condition: null }, "combine is none: the event is the marks, and the condition is not used");
    if (number !== undefined) note("number_unused", "number", { number }, { number: null }, "combine is none: the event is the marks, and the number is not used");
  }
  if (!model.replace) {
    const bag = written[0]!;
    const differ = written.slice(1).map((rows, k) => (differsFromBag(bag, rows) ? STAGES[k + 1] : undefined)).filter(Boolean) as string[];
    if (differ.length) note("rows_unused", differ[0]!, { stages: differ.join(", ") }, { rows: "the first stage's bag" }, `not put back: every stage draws from the first stage's bag, so the ${differ.join(" and ")} stage's own rows are not used (their marks are read by row place)`);
    if (model.depth < written.length) note("bag_empty", "third", { stages: written.length }, { draws: model.depth }, `the bag holds ${model.depth} counters: every branch ends when the bag is empty, after ${model.depth} draws`);
  }
  if (written.length === 3 && args.view === "grid") note("tree_for_three", "view", { view: "grid" }, { view: "tree" }, "three stages are drawn as a tree");
  if (viewOf(args, model) === "collapsed") note("collapsed", "view", { leaves: model.total }, { view: "first stage, × n each" }, `${model.total} outcomes: the tree draws the first stage, each branch with how many outcomes are under it`);
  if (question === "given" && model.givenMarked && model.pGiven[0] === 0) note("given_zero", "given", { given: model.givenCount }, { probability: null }, "the given outcomes cannot happen: there is no probability within them");
  return out;
}

/** The view drawn: the grid (two stages, asked), the tree, or the tree's first stage with "× n each" past 36 leaves. */
export type SampleSpaceView = "grid" | "tree" | "collapsed";
function viewOf(args: JsonObject, model: SampleSpaceModel): SampleSpaceView {
  if (model.stages.length === 2 && args.view !== "tree") return "grid";
  return model.total > SAMPLE_SPACE_TREE_LEAVES ? "collapsed" : "tree";
}

// --- Settling ---

/**
 * The frame (§7): the view drawn and the outcomes' count, from the lesson's values only (every value that shapes the card
 * is hidden, fixed once called), so no learner control changes the card's size. Records belong to the lesson's values, once.
 */
function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const before = previous ?? {};
  const model = sampleSpaceModel(own);
  const frame: JsonObject = { view: viewOf(own, model), outcomes: model.total };
  const records: SettleRecord[] = [];
  for (const { flag, record } of notesOf(own, model)) {
    frame[flag] = true;
    if (before[flag] !== true) records.push(record);
  }
  return { frame, records };
}

const outcomesOf = (args: JsonObject, frame: JsonObject) => (typeof frame.outcomes === "number" ? frame.outcomes : sampleSpaceModel(args).total);
/** How many outcomes are listed: `steps`, unset all, at most every outcome. */
const listedOf = (args: JsonObject, total: number) => Math.max(0, Math.min(total, int(args.steps, total)));
/** Whether the whole can be the given outcomes: the question is given and a given mark is used. */
const wholeUsable = (model: SampleSpaceModel) => model.question === "given" && model.givenMarked;

function limits(args: JsonObject, frame: JsonObject, address: ParameterAddress): ParameterLimits | undefined {
  const name = address.parameter.name;
  if (name === "reveal") return { type: "boolean" };
  if (name === "steps") return { type: "integer", min: 0, max: outcomesOf(args, frame) };
  // Always offered, greyed while it cannot be used (0042 §17.34), so the controls never change during a lesson.
  if (name === "whole") return { type: "choice", choices: ["all", "given"], disabled: !wholeUsable(sampleSpaceModel(args)) };
  return undefined;
}

/** A lesson's `steps` past the outcomes lists every outcome, recorded (§6, `SETTLED_ABOVE`). */
function dependents(args: JsonObject): { args: JsonObject; records: SettleRecord[] } {
  const steps = typeof args.steps === "number" ? Math.round(args.steps) : undefined;
  if (steps === undefined) return { args, records: [] };
  const total = sampleSpaceModel(args).total;
  if (steps <= total) return { args, records: [] };
  return { args: { ...args, steps: total }, records: [{ field: "steps", from: { steps }, to: { steps: total }, reason: `the card has ${total} outcome${total === 1 ? "" : "s"}: all are listed` }] };
}

/** `steps` unset lists every outcome. */
function unset(args: JsonObject, address: ParameterAddress, frame: JsonObject): unknown {
  return address.parameter.name === "steps" ? outcomesOf(args, frame) : undefined;
}

/** The Steps slider writes "5 / 36"; ? while the answer is hidden. */
function valueText(args: JsonObject, frame: JsonObject, address: ParameterAddress, value: unknown): string | undefined {
  if (address.parameter.name !== "steps") return undefined;
  // The outcomes listed are counted toward the answer: ? while it is hidden.
  if (args.reveal === false) return "?";
  const total = outcomesOf(args, frame);
  return `${Math.max(0, Math.min(total, int(value, total)))} / ${total}`;
}

// --- The picture ---

/** One outcome as drawn: its labels, its number (combine), its probability (unreduced: the product along), and its marks. */
export interface SampleSpaceOutcome {
  labels: string[];
  value?: number | null;
  p: SampleSpaceFraction;
  event: boolean;
  given: boolean;
  listed: boolean;
  muted: boolean;
}
/** A stage's outcome as a grid's header or a tree's node writes it. */
export interface SampleSpaceHead { label: string; count: number }
export interface SampleSpaceNode {
  depth: number;
  /** The parent node's place, -1 for the root. */
  parent: number;
  label: string;
  /** The branch's probability as drawn: what is left of it over what is left in all. */
  p: SampleSpaceFraction;
  /** The leaves under it (first and last, in listing order); its outcome when it is a leaf. */
  first: number;
  last: number;
  leaf?: number;
  listed: boolean;
  muted: boolean;
}
/** A first-stage branch of the tree past 36 leaves: the outcomes under it and how many are listed. */
export interface SampleSpaceBranch { label: string; p: SampleSpaceFraction; each: number; listed: number; muted: boolean }

/** The picture (language-free): the outcomes, the grid or the tree, and the answer. */
export interface SampleSpacePicture {
  picture: "sample_space";
  question: SampleSpaceQuestion;
  view: SampleSpaceView;
  /** The stages drawn (the tree's depth). */
  stages: number;
  combine: Combine;
  /** Every outcome equally likely (else each grid cell writes its probability). */
  uniform: boolean;
  /** The given outcomes are outlined (given, with a given mark). */
  outlined: boolean;
  /** The whole is the given outcomes now: the rest are greyed. */
  greyed: boolean;
  /** Every outcome in listing order; empty past 36 leaves (the branches carry their counts). */
  outcomes: SampleSpaceOutcome[];
  grid?: { columns: SampleSpaceHead[]; rows: SampleSpaceHead[]; cells: Array<number | null> };
  tree?: { nodes: SampleSpaceNode[] };
  branches?: SampleSpaceBranch[];
  listed: number;
  total: number;
  answer: {
    question: SampleSpaceQuestion;
    /** Every outcome equally likely: the row then also counts the outcomes ("1 of 4"); else it writes only P. */
    uniform: boolean;
    total: number;
    event: number;
    given: number;
    both: number;
    /** In lowest terms; null when the given whole cannot happen. */
    p: SampleSpaceFraction | null;
    hidden: boolean;
  };
  reveal: boolean;
  /** The event in words (probability and given; §20): the card's event row writes it. */
  event_words?: EventWords;
  /** The card's heading (the board writes it above the picture). */
  label?: string;
}

/** The event as data (§20): the marked labels by stage (the bag's, without replacement), the connective, not; or the rule. */
export function sampleSpaceEventWords(args: JsonObject, model: SampleSpaceModel = sampleSpaceModel(args)): EventWords {
  const not = args.not === true;
  if (model.combine !== "none") {
    const number = numberOf(args);
    return { kind: "rule", not, combine: model.combine, condition: conditionOf(args), ...(number !== undefined && NUMBER_CONDITIONS.includes(conditionOf(args)) ? { number } : {}) };
  }
  const groups = model.stages.flatMap((rows, s) => {
    const labels = rows.filter((row) => row.event).map((row) => row.label);
    return labels.length ? [{ stage: s + 1, labels }] : [];
  });
  if (!groups.length) return { kind: "none", not };
  return { kind: "marks", not, join: groups.length > 1 ? (args.join === "or" ? "or" : "and") : null, groups };
}

const STAGE_WORDS = ["first", "second", "third"];
const CONDITION_WORDS: Record<string, string> = {
  equal: "is {n}", at_least: "is at least {n}", at_most: "is at most {n}", more_than: "is more than {n}", less_than: "is less than {n}",
  multiple_of: "is a multiple of {n}", even: "is even", odd: "is odd", prime: "is prime",
};
/** The event in words for the facts (English): "first: Red or second: Red", "not (the first two stages' sum is 7)". */
export function sampleSpaceEventText(words: EventWords): string {
  let body: string;
  if (words.kind === "none") body = "no outcome is marked";
  else if (words.kind === "rule") {
    const name = words.combine === "difference" ? "difference (the larger less the smaller)" : words.combine;
    body = `the first two stages' ${name} ${(CONDITION_WORDS[words.condition] ?? CONDITION_WORDS.equal!).replace("{n}", String(words.number ?? "?"))}`;
  } else {
    const parts = words.groups.map((group) => {
      const part = `${STAGE_WORDS[(group.stage ?? 1) - 1]}: ${group.labels.join(" or ")}`;
      return words.groups.length > 1 && group.labels.length > 1 ? `(${part})` : part;
    });
    body = parts.join(words.join === "or" ? " or " : " and ");
  }
  return words.not ? `not (${body})` : body;
}

export function deriveSampleSpace(args: JsonObject, frame: JsonObject): SampleSpacePicture {
  const model = sampleSpaceModel(args);
  const view: SampleSpaceView = frame.view === "grid" || frame.view === "tree" || frame.view === "collapsed" ? frame.view : viewOf(args, model);
  const total = model.total;
  const listed = listedOf(args, total);
  const outlined = wholeUsable(model);
  const greyed = outlined && args.whole === "given";
  const reveal = args.reveal !== false;
  const outcomes: SampleSpaceOutcome[] = model.paths.map((path, index) => ({
    labels: path.rows.map((row, s) => model.stages[s]![row]!.label),
    ...(model.combine !== "none" ? { value: model.values[index]! } : {}),
    p: [path.numerator, model.denominator],
    event: model.event[index]!, given: outlined && model.given[index]!,
    listed: index < listed, muted: greyed && !model.given[index]!,
  }));
  const picture: SampleSpacePicture = {
    picture: "sample_space", question: model.question, view, stages: model.depth, combine: model.combine, uniform: model.uniform,
    outlined, greyed, outcomes: view === "collapsed" ? [] : outcomes, listed, total,
    answer: { question: model.question, total, event: model.eventCount, given: model.givenCount, both: model.bothCount, p: sampleSpaceProbability(model), hidden: !reveal, uniform: model.uniform },
    reveal,
    ...(model.question !== "count" ? { event_words: sampleSpaceEventWords(args, model) } : {}),
    ...(typeof args.title === "string" && args.title.trim() ? { label: args.title } : {}),
  };
  const head = (row: SampleSpaceRow): SampleSpaceHead => ({ label: row.label, count: row.count });
  if (view === "grid") {
    const columns = model.stages[0]!, rows = model.stages[1]!;
    const at = new Map(model.paths.map((path, index) => [`${path.rows[0]}|${path.rows[1]}`, index]));
    const cells: Array<number | null> = [];
    // Column by column (the first stage across), as the outcomes are listed.
    for (let c = 0; c < columns.length; c += 1) for (let r = 0; r < rows.length; r += 1) cells.push(at.get(`${c}|${r}`) ?? null);
    picture.grid = { columns: columns.map(head), rows: rows.map(head), cells };
  } else if (view === "tree") {
    const nodes: SampleSpaceNode[] = [];
    const index = new Map<string, number>();
    model.paths.forEach((path, leafIndex) => {
      let parent = -1;
      path.rows.forEach((row, s) => {
        const key = path.rows.slice(0, s + 1).join("|");
        let at = index.get(key);
        if (at === undefined) {
          at = nodes.length;
          index.set(key, at);
          nodes.push({ depth: s + 1, parent, label: model.stages[s]![row]!.label, p: path.weights[s]!, first: leafIndex, last: leafIndex, listed: false, muted: true });
        }
        const node = nodes[at]!;
        node.last = leafIndex;
        node.listed ||= outcomes[leafIndex]!.listed;
        node.muted &&= outcomes[leafIndex]!.muted;
        if (s === path.rows.length - 1) node.leaf = leafIndex;
        parent = at;
      });
    });
    picture.tree = { nodes };
  } else {
    const firsts = model.stages[0]!;
    picture.branches = firsts.map((row, r) => {
      const under = model.paths.map((path, k) => ({ path, k })).filter(({ path }) => path.rows[0] === r);
      const bag = firsts.reduce((sum, each) => sum + each.count, 0);
      return {
        label: row.label, p: [row.count, bag] as SampleSpaceFraction, each: under.length,
        listed: under.filter(({ k }) => k < listed).length, muted: greyed && under.every(({ k }) => !model.given[k]),
      };
    });
  }
  return picture;
}

// --- Facts (the lesson's values, written by the card's own writer) ---

function facts(args: JsonObject, _frame: JsonObject): ComponentFact[] {
  const model = sampleSpaceModel(args);
  const view = viewOf(args, model);
  const out: ComponentFact[] = [];
  const sizes = model.replace ? model.stages.map((rows) => rows.length).join(" × ") : `${model.stages[0]!.length} kinds in one bag, ${model.depth} draws not put back`;
  out.push({ name: "outcomes", value: model.total, text: String(model.total), meaning: `how many outcomes (label combinations) the stages make: ${sizes}` });
  const p = sampleSpaceProbability(model);
  const pText = p ? sampleSpaceProbabilityText(p) : "";
  if (model.question === "count") {
    out.push({ name: "answer", value: model.total, text: String(model.total), meaning: "the answer: how many outcomes" });
  } else if (model.question === "probability") {
    out.push({ name: "answer", value: p ? p[0] / p[1] : null, text: p ? sampleSpaceFractionText(p) : "", meaning: "the answer: the event's probability, in lowest terms" });
  } else {
    out.push({ name: "answer", value: p ? p[0] / p[1] : null, text: p ? sampleSpaceFractionText(p) : "", meaning: p ? "the answer: the event's probability within the given outcomes, in lowest terms" : "none: the given outcomes cannot happen" });
  }
  if (model.question === "count") {
    // count asks how many outcomes: no event or probability is stated (marks, if any, are only drawn).
    out.push({ name: "view", value: view, text: view === "collapsed" ? "tree, first stage, × n each" : view, meaning: "how the outcomes are drawn" });
    const said = notesOf(args, model).map((each) => each.record.reason);
    if (said.length) out.push({ name: "notes", value: said.join("; "), text: said.join("; "), meaning: "what the card did with inputs it could not use as written" });
    return out;
  }
  out.push({ name: "event", value: model.eventCount, text: String(model.eventCount), meaning: "how many outcomes the event takes" });
  const named = sampleSpaceEventText(sampleSpaceEventWords(args, model));
  out.push({ name: "event_in_words", value: named, text: named, meaning: "the event as the card names it in words" });
  out.push({ name: "probability", value: model.pEvent[0] / model.pEvent[1], text: sampleSpaceProbabilityText(model.pEvent), meaning: model.uniform ? "the event's probability: its outcomes over every outcome (all equally likely)" : "the event's probability: each outcome's probability (multiplied along its path) added up" });
  if (model.question === "given") {
    out.push({ name: "given", value: model.givenCount, text: String(model.givenCount), meaning: model.givenMarked ? "how many outcomes the given whole takes" : "no given mark: the whole is every outcome" });
    out.push({ name: "event_and_given", value: model.bothCount, text: String(model.bothCount), meaning: "how many of the given outcomes the event takes" });
    out.push({ name: "conditional", value: p ? p[0] / p[1] : null, text: pText, meaning: p ? "the event's probability within the given outcomes: P(event and given) ÷ P(given)" : "none: the given outcomes cannot happen" });
  }
  if (p) out.push({ name: "decimal", value: p[0] / p[1], text: sampleSpaceDecimalText(p), meaning: "the answer's probability as a decimal" }, { name: "percent", value: (100 * p[0]) / p[1], text: sampleSpacePercentText(p), meaning: "the answer's probability as a percent" });
  const taken = model.paths.filter((_path, index) => model.event[index] && (model.question !== "given" || model.given[index]));
  if (taken.length && taken.length <= SAMPLE_SPACE_TREE_LEAVES) {
    const text = taken.map((path) => `(${outcomeText(model, path)})`).join(", ");
    out.push({ name: "event_outcomes", value: text, text, meaning: model.question === "given" ? "the event's outcomes within the given whole" : "the event's outcomes" });
  }
  out.push({ name: "view", value: view, text: view === "collapsed" ? "tree, first stage, × n each" : view, meaning: "how the outcomes are drawn" });
  const notes = notesOf(args, model).map((each) => each.record.reason);
  if (notes.length) out.push({ name: "notes", value: notes.join("; "), text: notes.join("; "), meaning: "what the card did with inputs it could not use as written" });
  return out;
}

export const SAMPLE_SPACE_COMPONENT: ComponentDefinition = {
  id: SAMPLE_SPACE_COMPONENT_ID, major: 1, feature: SAMPLE_SPACE_COMPONENT_FEATURE, plugin: { id: "math", version: PROBABILITY_SETS_PLUGIN_VERSION },
  meaning: "the outcomes of two or three stages as a grid or a tree: every outcome listed and counted, an event's outcomes marked, its probability, conditional",
  signature: SIGNATURE, labels: { steps: "步骤", whole: "整体", "whole:all": "全部结果", "whole:given": "已知的结果", reveal: "写出答案" },
  valid: () => true,
  required,
  validNew,
  settle,
  limits,
  unset,
  dependents,
  derive: (args, frame) => deriveSampleSpace(args, frame) as unknown as JsonObject,
  facts,
  valueText,
};
