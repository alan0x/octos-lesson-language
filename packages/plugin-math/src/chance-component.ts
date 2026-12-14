/**
 * `math/chance@1` (decision 0043 §1): a spinner, a bag of counters, a die or a coin. The model writes the device's
 * outcomes as the question gives them (a label, a colour, a number, how many) and names what the question asks:
 * `probability` (an event's probability), `compare` (two devices, one event), `draw` (counters taken out of a bag and
 * not put back) or `trials` (the device used many times). The event is the outcomes marked (`event`) or a rule on the
 * outcomes' numbers (`condition` with `number`). The program works out every probability (a fraction in lowest terms,
 * a decimal, a percent and a likelihood word), which device gives the event more often, the bag after the draws and a
 * fixed run of 200 results; the answer is "?" while `reveal` is off.
 *
 * The learner's controls (program's, `model: "none"`): `trials`, how many results of the fixed run are shown (the run is
 * a pure function of the device's rows, so moving it never changes a result), and `take` on `draw`: one more counter
 * out of the bag, of the colour the learner chooses (a tap on one of its counters in the bag, or its menu), or none.
 * Both are main controls, always there, greyed when the question has no use for them (decision 0043 §17.4 (c)).
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, ParameterLimits, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";

export const CHANCE_COMPONENT_ID = "math/chance";
export const CHANCE_COMPONENT_FEATURE = "plugin:math/chance@1";
/** Decision 0043: probability and sets arrive in math 0.26.0. */
export const PROBABILITY_SETS_PLUGIN_VERSION = "0.26.0";
export const EVENT_CONDITIONS = Object.freeze(["marked", "even", "odd", "prime", "at_least", "at_most", "more_than", "less_than", "equal", "multiple_of"] as const);
const QUESTIONS = ["probability", "compare", "draw", "trials"] as const;
/**
 * A lesson's set of a count past what the card has (trials past the 200 results, steps past the outcomes, placed past
 * the items) is drawn as all, recorded, never refused (§6; owner 2026-12-13 made these three a lesson's sets): the
 * signature takes any whole number up to this, and the learner's slider stays on the card's own range.
 */
export const SETTLED_ABOVE = 1_000_000;
const DEVICES = ["spinner", "bag", "die", "coin"] as const;
export const OUTCOME_COLOURS = Object.freeze(["red", "blue", "green", "yellow", "orange", "purple", "pink", "brown", "black", "white", "grey"] as const);
export const CHANCE_LIMITS = Object.freeze({ outcomes: 12, count: 40, run: 200 });
const OUTCOME_FIELDS: ComponentParameter[] = [
  { name: "label", meaning: "the outcome as the question names it", type: "text", required: true, allowed: { max_length: 24 }, access: "hidden" },
  { name: "colour", meaning: "a counter's or section's colour, when the question gives one", type: "choice", required: false, allowed: { choices: OUTCOME_COLOURS }, access: "hidden" },
  { name: "number", meaning: "the outcome's number, when it has one (a die's face, a numbered section)", type: "integer", required: false, allowed: { min: -1000, max: 1000 }, access: "hidden" },
  { name: "count", meaning: "how many of it: a bag's counters of this colour, a spinner's equal sections", type: "integer", required: false, default: 1, allowed: { min: 1, max: CHANCE_LIMITS.count }, access: "hidden" },
  { name: "event", meaning: "whether the event takes this outcome, stated for every outcome (all false: an impossible event)", type: "boolean", required: true, access: "hidden" },
  { name: "device", meaning: "compare: 2 for the second device's outcomes", type: "integer", required: false, default: 1, allowed: { min: 1, max: 2, values: [1, 2] }, access: "hidden" },
  { name: "drawn", meaning: "draw: how many of it the question takes out", type: "integer", required: false, default: 0, allowed: { min: 0, max: CHANCE_LIMITS.count }, access: "hidden" },
];
/** `take`'s value when no counter is taken. */
export const CHANCE_TAKE_NONE = "none";
/**
 * Every value `take` may hold as written: none, or the name core gives a row by its place (r1 … r24). A row that names
 * itself (`name`) is offered by its name on the learner's control (its limits); only a lesson's written `take` is
 * checked against this list.
 */
const TAKE_CHOICES = Object.freeze([CHANCE_TAKE_NONE, ...Array.from({ length: 2 * CHANCE_LIMITS.outcomes }, (_, k) => `r${k + 1}`)]);
const SIGNATURE: readonly ComponentParameter[] = [
  { name: "question", meaning: "what the question asks: probability, compare (two devices, one event), draw (counters taken out and not put back) or trials (the device used many times)", type: "choice", required: true, allowed: { choices: QUESTIONS }, access: "hidden" },
  { name: "device", meaning: "spinner, bag (of counters), die or coin", type: "choice", required: true, allowed: { choices: DEVICES }, access: "hidden" },
  { name: "outcomes", meaning: "every outcome of the device, one row each: a die's faces, a coin's two sides, each colour in the bag, each label on the spinner; compare: the second device's too", type: "rows", required: true, allowed: { min_rows: 2, max_rows: 2 * CHANCE_LIMITS.outcomes }, access: "hidden", rows: { fields: OUTCOME_FIELDS } },
  { name: "second_device", meaning: "compare: the second device, when it is another kind", type: "choice", required: false, allowed: { choices: DEVICES }, access: "hidden" },
  { name: "condition", meaning: "the event: marked (the outcomes whose event is true), or a rule on the outcomes' numbers", type: "choice", required: false, default: "marked", allowed: { choices: EVENT_CONDITIONS }, access: "hidden" },
  { name: "number", meaning: "the rule's number (at least 5: 5)", type: "integer", required: false, allowed: { min: -1000, max: 1000 }, access: "hidden" },
  { name: "take", meaning: "the learner's: on a draw, the colour (a row's name) of one more counter taken out of the bag, or none", type: "choice", required: false, default: CHANCE_TAKE_NONE, allowed: { choices: TAKE_CHOICES }, access: "adjustable", program: true, model: "none" },
  { name: "trials", meaning: `the program's: how many results of the fixed run are shown; the run has ${CHANCE_LIMITS.run} results`, type: "integer", required: false, default: 0, allowed: { min: 0, max: SETTLED_ABOVE }, access: "adjustable", program: true, model: "sets" },
  { name: "reveal", meaning: "the answer written under the picture; off, it is ?", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the picture's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
];

export type ChanceQuestion = typeof QUESTIONS[number];
export type ChanceDeviceKind = typeof DEVICES[number];
export type ChanceCondition = typeof EVENT_CONDITIONS[number];
export type ChanceColour = typeof OUTCOME_COLOURS[number];
export type ChanceLikelihood = "impossible" | "unlikely" | "even" | "likely" | "certain";

/** The colours given to rows with none, by row place (the colours other rows state are skipped). */
export const CHANCE_PALETTE: readonly ChanceColour[] = Object.freeze(["red", "blue", "green", "yellow", "purple", "orange", "pink", "brown", "grey", "black", "white"]);

// --- Reading the rows ---

/** One outcome row as the card reads it. */
export interface ChanceRow {
  /** The row's name (r1 …) and place in `outcomes` (0-based). */
  name: string;
  place: number;
  label: string;
  colour: ChanceColour;
  number?: number;
  count: number;
  event: boolean;
  device: 1 | 2;
  drawn: number;
  /** The learner's: 1 when `take` names this row, else 0. */
  taken: number;
}

const int = (value: unknown, fallback = 0) => (typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback);
const questionOf = (args: JsonObject): ChanceQuestion => ((QUESTIONS as readonly string[]).includes(String(args.question)) ? args.question as ChanceQuestion : "probability");
const kindOf = (value: unknown, fallback: ChanceDeviceKind = "spinner"): ChanceDeviceKind => ((DEVICES as readonly string[]).includes(String(value)) ? value as ChanceDeviceKind : fallback);
export const chanceConditionOf = (args: JsonObject): ChanceCondition => ((EVENT_CONDITIONS as readonly string[]).includes(String(args.condition)) ? args.condition as ChanceCondition : "marked");
const ruleNumber = (args: JsonObject): number | undefined => (typeof args.number === "number" && Number.isFinite(args.number) ? Math.round(args.number) : undefined);
/** The rules that compare with the rule's number. */
const NUMBER_RULES: readonly ChanceCondition[] = ["at_least", "at_most", "more_than", "less_than", "equal", "multiple_of"];

/** The row `take` names, or none (any value other than a row's name). */
export const chanceTakeOf = (args: JsonObject): string => (typeof args.take === "string" ? args.take : CHANCE_TAKE_NONE);

export function chanceRows(args: JsonObject): ChanceRow[] {
  const take = chanceTakeOf(args);
  const written = Array.isArray(args.outcomes) ? args.outcomes as JsonObject[] : [];
  const stated = new Set(written.map((row) => row.colour).filter((colour): colour is string => typeof colour === "string"));
  const free = CHANCE_PALETTE.filter((colour) => !stated.has(colour));
  const palette = free.length ? free : CHANCE_PALETTE;
  let unnamed = 0;
  return written.map((row, place) => {
    const given = (OUTCOME_COLOURS as readonly string[]).includes(String(row.colour)) ? row.colour as ChanceColour : undefined;
    const colour = given ?? palette[unnamed++ % palette.length]!;
    const count = Math.max(1, Math.min(CHANCE_LIMITS.count, int(row.count, 1)));
    const name = typeof row.name === "string" ? row.name : `r${place + 1}`;
    return {
      name, place,
      label: typeof row.label === "string" ? row.label.trim() : "", colour,
      ...(typeof row.number === "number" && Number.isFinite(row.number) ? { number: Math.round(row.number) } : {}),
      count, event: row.event === true, device: int(row.device, 1) === 2 ? 2 : 1,
      drawn: Math.max(0, int(row.drawn)), taken: take !== CHANCE_TAKE_NONE && take === name ? 1 : 0,
    };
  });
}

const isPrime = (n: number) => {
  if (n < 2) return false;
  for (let k = 2; k * k <= n; k += 1) if (n % k === 0) return false;
  return true;
};

/** Whether a row is in the event: its mark (`marked`), or the rule on its number (a row with no number is outside). */
export function chanceInEvent(args: JsonObject, row: ChanceRow): boolean {
  const condition = chanceConditionOf(args);
  if (condition === "marked") return row.event;
  const n = row.number;
  if (n === undefined) return false;
  if (condition === "even") return n % 2 === 0;
  if (condition === "odd") return Math.abs(n % 2) === 1;
  if (condition === "prime") return isPrime(n);
  const k = ruleNumber(args);
  if (k === undefined) return false;
  switch (condition) {
    case "at_least": return n >= k;
    case "at_most": return n <= k;
    case "more_than": return n > k;
    case "less_than": return n < k;
    case "equal": return n === k;
    case "multiple_of": return k === 0 ? n === 0 : n % k === 0;
  }
  return false;
}

// --- The devices ---

/** A device as drawn: its kind, the rows drawn on it and those that are not (a coin's rows past two). */
export interface ChanceDevice {
  kind: ChanceDeviceKind;
  rows: ChanceRow[];
  /** A coin's rows past its two sides: not drawn. */
  notDrawn: ChanceRow[];
}

/** Each outcome's weight: a coin's side is one side; a die's face, a spinner's section, a bag's counter, by `count`. */
const weightOf = (kind: ChanceDeviceKind, row: ChanceRow) => (kind === "coin" ? 1 : row.count);

/**
 * The devices (§1): compare draws two, the first device's rows (device 1) and the second's (device 2), the second of
 * `second_device`'s kind, else the first's; every other question one device with every row. A coin draws its first
 * two rows as its sides.
 */
export function chanceDevices(args: JsonObject): ChanceDevice[] {
  const rows = chanceRows(args);
  const first = kindOf(args.device);
  const make = (kind: ChanceDeviceKind, own: ChanceRow[]): ChanceDevice => (kind === "coin" ? { kind, rows: own.slice(0, 2), notDrawn: own.slice(2) } : { kind, rows: own, notDrawn: [] });
  if (questionOf(args) === "compare") {
    return [make(first, rows.filter((row) => row.device !== 2)), make(kindOf(args.second_device, first), rows.filter((row) => row.device === 2))];
  }
  return [make(first, rows)];
}

/** The question as drawn: a draw is a draw only from a bag; on a spinner, die or coin it is drawn as probability. */
export function chanceQuestion(args: JsonObject): ChanceQuestion {
  const question = questionOf(args);
  if (question === "draw" && kindOf(args.device) !== "bag") return "probability";
  return question;
}
const isDraw = (args: JsonObject) => chanceQuestion(args) === "draw";

/** A row's counters out on a draw: the question's (`drawn`, at most the count) and the learner's (`take`'s one, if any is left). */
export function chanceOut(row: ChanceRow): { drawn: number; taken: number; left: number } {
  const drawn = Math.min(row.drawn, row.count);
  const taken = Math.min(row.taken, row.count - drawn);
  return { drawn, taken, left: row.count - drawn - taken };
}

// --- Exact probabilities and how they are written ---

/** A probability as a fraction in lowest terms; undefined when there is nothing to choose from (an empty bag). */
export interface ChanceFraction { n: number; d: number }
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a) || 1);
export function chanceFractionOf(n: number, d: number): ChanceFraction | undefined {
  if (d <= 0) return undefined;
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}
export const chanceFractionText = (p: ChanceFraction) => (p.n === 0 ? "0" : p.d === 1 ? String(p.n) : `${p.n}/${p.d}`);

/** n/d at `places` decimal places: exact when it ends there (no ≈), else rounded half up. Integer arithmetic only. */
function decimalOf(n: number, d: number, places: number): { text: string; exact: boolean } {
  const scale = 10 ** places;
  const exact = (n * scale) % d === 0;
  const scaled = exact ? (n * scale) / d : Math.floor((2 * n * scale + d) / (2 * d));
  const whole = Math.floor(scaled / scale);
  const fraction = String(scaled % scale).padStart(places, "0").replace(/0+$/u, "");
  return { text: fraction ? `${whole}.${fraction}` : String(whole), exact };
}

/**
 * The probability as the card and the facts write it (§1): the decimal exact when it ends within 3 places, else rounded
 * to 2 with ≈ (1/3 ≈ 0.33); the percent exact when it ends within 1 place, else rounded to a whole percent (≈ 33%).
 */
export interface ChanceProbability {
  n: number;
  d: number;
  fraction: string;
  decimal: string;
  percent: string;
  /** Whether the decimal and the percent are exact (= rather than ≈). */
  decimal_exact: boolean;
  percent_exact: boolean;
  word: ChanceLikelihood;
  /** The whole line: 3/8 = 0.375 = 37.5%, 1/3 ≈ 0.33 ≈ 33%. */
  line: string;
}

export function chanceLikelihoodOf(p: ChanceFraction): ChanceLikelihood {
  if (p.n === 0) return "impossible";
  if (p.n === p.d) return "certain";
  if (2 * p.n === p.d) return "even";
  return 2 * p.n < p.d ? "unlikely" : "likely";
}

export function chanceProbabilityOf(n: number, d: number): ChanceProbability | undefined {
  const p = chanceFractionOf(n, d);
  if (!p) return undefined;
  const three = decimalOf(p.n, p.d, 3);
  const decimal = three.exact ? three : decimalOf(p.n, p.d, 2);
  const tenth = decimalOf(p.n * 100, p.d, 1);
  const percent = tenth.exact ? tenth : decimalOf(p.n * 100, p.d, 0);
  const fraction = chanceFractionText(p);
  const sign = (exact: boolean) => (exact ? "=" : "≈");
  const line = p.d === 1 ? `${fraction} = ${percent.text}%` : `${fraction} ${sign(decimal.exact)} ${decimal.text} ${sign(percent.exact)} ${percent.text}%`;
  return { n: p.n, d: p.d, fraction, decimal: decimal.text, percent: `${percent.text}%`, decimal_exact: decimal.exact, percent_exact: percent.exact, word: chanceLikelihoodOf(p), line };
}

/**
 * An observed share (trials) as the card writes it: the count over the results, not reduced, so it reads against the
 * tally (25/50 = 0.5 = 50%); undefined with no results.
 */
export function chanceShareLine(events: number, n: number): string | undefined {
  const p = chanceProbabilityOf(events, n);
  if (!p) return undefined;
  const sign = (exact: boolean) => (exact ? "=" : "≈");
  return `${events}/${n} ${sign(p.decimal_exact)} ${p.decimal} ${sign(p.percent_exact)} ${p.percent}`;
}

/** The likelihood words as the facts write them (the card writes the localized words). */
export const CHANCE_LIKELIHOOD_TEXT: Record<ChanceLikelihood, string> = { impossible: "impossible", unlikely: "unlikely", even: "even chance", likely: "likely", certain: "certain" };

/** A device's outcomes now: the weight of each (on a draw, the counters left) and the event's. */
export function chanceDeviceCounts(args: JsonObject, device: ChanceDevice): { weights: number[]; total: number; event: number } {
  const draw = isDraw(args);
  const weights = device.rows.map((row) => (draw ? chanceOut(row).left : weightOf(device.kind, row)));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const event = device.rows.reduce((sum, row, index) => sum + (chanceInEvent(args, row) ? weights[index]! : 0), 0);
  return { weights, total, event };
}

export function chanceDeviceProbability(args: JsonObject, device: ChanceDevice): ChanceProbability | undefined {
  const counts = chanceDeviceCounts(args, device);
  return chanceProbabilityOf(counts.event, counts.total);
}

/** Which device gives the event more often (compare): by the exact fractions. */
export function chanceMoreOften(args: JsonObject): "first" | "second" | "equal" | undefined {
  const [a, b] = chanceDevices(args).map((device) => chanceDeviceProbability(args, device));
  if (!a || !b) return undefined;
  const sign = Math.sign(a.n * b.d - b.n * a.d);
  return sign > 0 ? "first" : sign < 0 ? "second" : "equal";
}

// --- The fixed run of trials ---

/** FNV-1a, 32 bits: the seed from the device's facts. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    h ^= text.charCodeAt(index);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
/** Mulberry32: a small seeded generator, integers only. */
function generator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
}

/** The facts of a device the run is a function of: its kind and each drawn row's label, number, count and colour. */
export function chanceRunSeed(device: ChanceDevice): number {
  return hash([device.kind, ...device.rows.map((row) => [row.label, row.number ?? "", weightOf(device.kind, row), row.colour].join("|"))].join(";"));
}

/**
 * The fixed run (decision 0043 §5 (a)): 200 results of the first device, each the place of an outcome among its drawn
 * rows, chosen with the outcomes' weights. A pure function of the device's rows: the same rows, the same run.
 */
export function chanceRun(args: JsonObject): number[] {
  const device = chanceDevices(args)[0]!;
  const weights = device.rows.map((row) => weightOf(device.kind, row));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (!total) return [];
  const next = generator(chanceRunSeed(device));
  const out: number[] = [];
  for (let k = 0; k < CHANCE_LIMITS.run; k += 1) {
    let pick = next() % total;
    let index = 0;
    while (pick >= weights[index]!) { pick -= weights[index]!; index += 1; }
    out.push(index);
  }
  return out;
}

// --- What the card notes about the lesson's values ---

interface ChanceNote { flag: string; record: SettleRecord; fact?: ComponentFact }

const rowNames = (rows: readonly ChanceRow[]) => rows.map((row) => row.label || row.name).join(", ");
const KIND_TEXT: Record<ChanceDeviceKind, string> = { spinner: "spinner", bag: "bag", die: "die", coin: "coin" };

/** Every value the card cannot use as written, settled and recorded (§1, the free table); a fact when the learner should see it. */
function notesOf(args: JsonObject): ChanceNote[] {
  const notes: ChanceNote[] = [];
  const question = questionOf(args);
  const condition = chanceConditionOf(args);
  const rows = chanceRows(args);
  const devices = chanceDevices(args);
  const note = (flag: string, field: string, from: JsonObject, to: JsonObject, reason: string, fact?: Omit<ComponentFact, "meaning"> & { meaning?: string }) => {
    notes.push({ flag, record: { field, from, to, reason }, ...(fact ? { fact: { meaning: reason, ...fact } as ComponentFact } : {}) });
  };
  if (condition === "marked") {
    const drawn = devices.flatMap((device) => device.rows);
    if (!drawn.some((row) => row.event)) note("unmarked", "outcomes", { event: false }, { probability: 0 }, "the event takes no outcome: probability 0", { name: "unmarked", value: "the event takes no outcome", text: "the event takes no outcome" });
    if (ruleNumber(args) !== undefined) note("number_unused", "number", { number: ruleNumber(args)! }, { number: null }, "the event is the marked outcomes: number is not used");
  } else {
    const missing = rows.filter((row) => row.number === undefined);
    if (missing.length) note("no_number", "outcomes", { number: null }, { event: false }, `the rule is on the outcomes' numbers: ${rowNames(missing)} ${missing.length === 1 ? "has" : "have"} no number and ${missing.length === 1 ? "is" : "are"} outside the event`, { name: "no_number", value: rowNames(missing), text: rowNames(missing) });
    if (NUMBER_RULES.includes(condition) && ruleNumber(args) === undefined) note("rule_without_number", "number", { condition }, { probability: 0 }, `the rule ${condition.replace("_", " ")} has no number: no outcome meets it, probability 0`, { name: "rule_without_number", value: condition, text: `${condition.replace("_", " ")} with no number` });
    if (!NUMBER_RULES.includes(condition) && ruleNumber(args) !== undefined) note("number_unused", "number", { number: ruleNumber(args)! }, { number: null }, `the rule ${condition} takes no number: number is not used`);
    // Every outcome states event (owner 2026-12-14, 0043 §19): the rule decides; a mark that differs from it is recorded.
    const differ = rows.filter((row) => row.event !== chanceInEvent(args, row));
    if (differ.length) note("marks_unused", "outcomes", { event: differ.map((row) => `${row.label || row.name} ${row.event}`).join(", ") }, { condition }, `the rule ${condition.replace("_", " ")} decides the event: the marks of ${rowNames(differ)} differ and are not used`, { name: "marks_unused", value: rowNames(differ), text: "the rule decides the event" });
  }
  if (question !== "compare") {
    const second = rows.filter((row) => row.device === 2);
    if (second.length) note("one_device", "outcomes", { device: 2 }, { device: 1 }, "only compare has a second device: every row is drawn on the one device", { name: "one_device", value: rowNames(second), text: "only compare has a second device" });
    if (typeof args.second_device === "string") note("second_device_unused", "second_device", { second_device: args.second_device }, { second_device: null }, "only compare has a second device: second_device is not used");
  }
  if (question === "draw" && kindOf(args.device) !== "bag") {
    note("draw_not_bag", "question", { question: "draw", device: kindOf(args.device) }, { question: "probability" }, `only a bag's counters are taken out: the ${KIND_TEXT[kindOf(args.device)]} is drawn as probability`, { name: "draw_not_bag", value: kindOf(args.device), text: "only a bag's counters are taken out" });
  }
  if (isDraw(args)) {
    const over = rows.filter((row) => row.drawn > row.count);
    if (over.length) note("drawn_capped", "outcomes", { drawn: over.map((row) => row.drawn).join(", ") }, { drawn: over.map((row) => row.count).join(", ") }, `more taken out than the bag holds of ${rowNames(over)}: taken down to the count`, { name: "drawn_capped", value: rowNames(over), text: over.map((row) => `${row.label}: ${row.count}`).join(", ") });
  } else if (rows.some((row) => row.drawn > 0)) {
    note("drawn_unused", "outcomes", { drawn: rows.filter((row) => row.drawn > 0).map((row) => row.drawn).join(", ") }, { drawn: 0 }, "only a draw from a bag takes counters out: drawn is not used");
  }
  devices.forEach((device, index) => {
    const which = devices.length > 1 ? (index ? "the second device: " : "the first device: ") : "";
    if (device.kind === "die") {
      const faces = device.rows.reduce((sum, row) => sum + row.count, 0);
      if (faces !== 6) note(`die_faces_${index + 1}`, "outcomes", { faces: 6 }, { faces }, `${which}a die with ${faces} faces`, { name: devices.length > 1 ? `die_faces_${index + 1}` : "die_faces", value: faces, text: `a die with ${faces} faces` });
    }
    if (device.kind === "coin") {
      if (device.notDrawn.length) note(`coin_rows_${index + 1}`, "outcomes", { sides: device.rows.length + device.notDrawn.length }, { sides: device.rows.length }, `${which}a coin has two sides: ${rowNames(device.notDrawn)} not drawn`, { name: devices.length > 1 ? `coin_rows_${index + 1}` : "coin_rows", value: rowNames(device.notDrawn), text: `${rowNames(device.notDrawn)} not drawn` });
      else if (device.rows.length < 2) note(`coin_one_side_${index + 1}`, "outcomes", { sides: device.rows.length }, { sides: device.rows.length }, `${which}a coin with one side given: the probability counts the side given`, { name: devices.length > 1 ? `coin_one_side_${index + 1}` : "coin_one_side", value: device.rows.length, text: "one side given" });
      const counted = device.rows.filter((row) => row.count !== 1);
      if (counted.length) note(`coin_count_${index + 1}`, "outcomes", { count: counted.map((row) => row.count).join(", ") }, { count: 1 }, `${which}a coin's side is one side: count is not used`);
    }
  });
  return notes;
}

// --- The frame: the card's layout, from the lesson's values only ---

/** What the card's size is planned from: fixed by the lesson's hidden values, never by a learner's control. */
export interface ChanceLayout {
  question: ChanceQuestion;
  devices: Array<{ kind: ChanceDeviceKind; rows: number; counters: number }>;
}

function layoutOf(args: JsonObject): ChanceLayout {
  return {
    question: chanceQuestion(args),
    devices: chanceDevices(args).map((device) => ({ kind: device.kind, rows: device.rows.length, counters: device.rows.reduce((sum, row) => sum + weightOf(device.kind, row), 0) })),
  };
}

/**
 * The frame (§7): the layout, from the lesson's values only (`trials`, `take` and `reveal` never reach it: every
 * value it reads is hidden, fixed once the card is called). Records belong to the lesson's values, once.
 */
function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const before = previous ?? {};
  const records: SettleRecord[] = [];
  const frame: JsonObject = { layout: layoutOf(own) as unknown as JsonObject };
  for (const each of notesOf(own)) {
    frame[each.flag] = true;
    if (before[each.flag] !== true) records.push(each.record);
  }
  return { frame, records };
}

/** compare needs both devices' outcomes: an empty device is empty required content (the BA05 class), refused. */
function valid(args: JsonObject): true | { reason: string } {
  if (args.question !== "compare") return true;
  const rows = Array.isArray(args.outcomes) ? args.outcomes as JsonObject[] : [];
  if (!rows.some((row) => row.device === 2)) return { reason: "'question' is compare: the second device's outcomes are rows with device 2" };
  if (!rows.some((row) => row.device !== 2)) return { reason: "'question' is compare: the first device's outcomes are rows with device 1" };
  return true;
}

// --- The learner's limits, taps and dependents ---

/**
 * The colours `take` offers on a draw from a bag: each with a counter left after the question's `drawn` (the lesson's
 * values only, never `take` itself, so the list never changes under the learner). A row named `none` is never offered:
 * that value puts the counter back.
 */
function takeRows(args: JsonObject): ChanceRow[] {
  if (!isDraw(args)) return [];
  return chanceRows(args).filter((row) => row.name !== CHANCE_TAKE_NONE && row.count - Math.min(row.drawn, row.count) > 0);
}

function limits(args: JsonObject, _frame: JsonObject, address: ParameterAddress): ParameterLimits | undefined {
  const name = address.row?.field.name ?? address.parameter.name;
  if (name === "reveal") return { type: "boolean" };
  // The run's slider: always there, greyed unless the question is trials (§8).
  if (name === "trials") return { type: "integer", min: 0, max: CHANCE_LIMITS.run, ...(chanceQuestion(args) === "trials" ? {} : { disabled: true }) };
  // Draw (§17.4 (c)): one menu, always there: none, or a colour with a counter left, each named by its label as the lesson
  // wrote it. Greyed (none only) unless the question is a draw from a bag.
  if (name === "take") {
    const rows = takeRows(args);
    return {
      type: "choice", choices: [CHANCE_TAKE_NONE, ...rows.map((row) => row.name)],
      ...(rows.length ? { texts: Object.fromEntries(rows.map((row) => [row.name, row.label || row.name])) } : {}),
      ...(isDraw(args) ? {} : { disabled: true }),
    };
  }
  return undefined;
}

/** A tap on a counter in the bag (draw): `take` names its colour, unless it already does or none of it is left. */
function tap(args: JsonObject, _frame: JsonObject, piece: { kind: string; place: number }) {
  if (piece.kind !== "take") return undefined;
  const row = chanceRows(args)[piece.place];
  if (!row || !takeRows(args).some((each) => each.name === row.name) || chanceTakeOf(args) === row.name) return undefined;
  return { path: "take", value: row.name };
}

/**
 * The values that follow (§8): a `take` the control does not offer (a colour with none left after the question's
 * draws, a name that is no row, or any colour when the question is not a draw from a bag) becomes none, recorded.
 */
function dependents(args: JsonObject): { args: JsonObject; records: SettleRecord[] } {
  const trials = typeof args.trials === "number" ? Math.round(args.trials) : undefined;
  if (trials !== undefined && trials > CHANCE_LIMITS.run) {
    const settled = takeDependents({ ...args, trials: CHANCE_LIMITS.run });
    return { args: settled.args, records: [{ field: "trials", from: { trials }, to: { trials: CHANCE_LIMITS.run }, reason: `the fixed run has ${CHANCE_LIMITS.run} results: all are shown` }, ...settled.records] };
  }
  return takeDependents(args);
}

function takeDependents(args: JsonObject): { args: JsonObject; records: SettleRecord[] } {
  const take = chanceTakeOf(args);
  if (take === CHANCE_TAKE_NONE) return { args, records: [] };
  const row = chanceRows(args).find((each) => each.name === take);
  if (row && takeRows(args).some((each) => each.name === row.name)) return { args, records: [] };
  const reason = !isDraw(args) ? "only a draw from a bag takes a counter out"
    : !row || row.name === CHANCE_TAKE_NONE ? `no outcome is named ${take}`
    : `no ${row.label || row.name} is left in the bag to take`;
  return { args: { ...args, take: CHANCE_TAKE_NONE }, records: [{ field: "take", from: { take }, to: { take: CHANCE_TAKE_NONE }, reason }] };
}

// --- The picture ---

export interface ChanceOutcomePicture {
  /** The row's name and place in `outcomes` (a tap names the place). */
  name: string;
  place: number;
  label: string;
  colour: ChanceColour;
  number?: number;
  /** As written: a bag's counters, a spinner's sections, a die's faces with this label (a coin's side: 1). */
  count: number;
  event: boolean;
  /** draw: out by the question, out by the learner (`take`: 0 or 1), left in the bag. Otherwise 0, 0, count. */
  drawn: number;
  taken: number;
  left: number;
  /** This outcome's probability now (its weight over the device's), unless hidden or the bag is empty. */
  probability?: string;
  /** trials: how often it came up in the results shown. */
  tally?: number;
  /** draw, live: a tap on one of its counters makes `take` this colour (not while it already is, or none is left). */
  tap?: boolean;
}

export interface ChanceDevicePicture {
  kind: ChanceDeviceKind;
  outcomes: ChanceOutcomePicture[];
  /** Outcomes to choose from now (on a draw, the counters left). */
  total: number;
  /** A die's faces with pips: every face's number is 1 to 6. */
  pips: boolean;
  /** The event's probability, unless hidden; `empty` when nothing is left to choose from. */
  probability?: ChanceProbability;
  empty: boolean;
}

/** The picture the card draws (decision 0043 §9): language-free; the view writes the words. */
export interface ChancePicture {
  picture: "chance";
  question: ChanceQuestion;
  layout: ChanceLayout;
  devices: ChanceDevicePicture[];
  reveal: boolean;
  /** compare: which device gives the event more often, unless hidden. */
  more?: "first" | "second" | "equal";
  /** draw: the counters out (the question's and the learner's), and those left. */
  draw?: { out: number; left: number };
  /** trials: the results shown (each the place of an outcome on the device) and the event's share among them, unless hidden. */
  trials?: { n: number; run: number[]; events?: number; share?: string; share_value?: number; probability_value?: number };
  /** The card's heading (the board writes it above the picture). */
  label?: string;
}

export function deriveChance(args: JsonObject, frame: JsonObject): ChancePicture {
  const question = chanceQuestion(args);
  const reveal = args.reveal !== false;
  const draw = question === "draw";
  const layout = (frame.layout as unknown as ChanceLayout | undefined) ?? layoutOf(args);
  const devices = chanceDevices(args);
  const n = question === "trials" ? Math.max(0, Math.min(CHANCE_LIMITS.run, int(args.trials))) : 0;
  const run = question === "trials" ? chanceRun(args).slice(0, n) : [];
  const pictures = devices.map((device, which): ChanceDevicePicture => {
    const counts = chanceDeviceCounts(args, device);
    const probability = chanceProbabilityOf(counts.event, counts.total);
    const outcomes = device.rows.map((row, index): ChanceOutcomePicture => {
      const out = draw ? chanceOut(row) : { drawn: 0, taken: 0, left: row.count };
      const own = reveal ? chanceProbabilityOf(counts.weights[index]!, counts.total) : undefined;
      return {
        name: row.name, place: row.place, label: row.label, colour: row.colour, ...(row.number !== undefined ? { number: row.number } : {}),
        count: weightOf(device.kind, row), event: chanceInEvent(args, row), ...out,
        ...(own ? { probability: own.fraction } : {}),
        ...(question === "trials" && which === 0 ? { tally: run.filter((result) => result === index).length } : {}),
        ...(draw ? { tap: out.left > 0 && out.taken === 0 } : {}),
      };
    });
    return {
      kind: device.kind, outcomes, total: counts.total,
      pips: device.kind === "die" && device.rows.every((row) => row.number !== undefined && row.number >= 1 && row.number <= 6),
      ...(reveal && probability ? { probability } : {}), empty: !probability,
    };
  });
  const picture: ChancePicture = { picture: "chance", question, layout, devices: pictures, reveal };
  if (question === "compare" && reveal) { const more = chanceMoreOften(args); if (more) picture.more = more; }
  if (draw) {
    const outs = devices[0]!.rows.map(chanceOut);
    picture.draw = { out: outs.reduce((sum, out) => sum + out.drawn + out.taken, 0), left: outs.reduce((sum, out) => sum + out.left, 0) };
  }
  if (question === "trials") {
    const device = devices[0]!;
    const events = run.filter((index) => chanceInEvent(args, device.rows[index]!)).length;
    const probability = chanceDeviceProbability(args, device);
    const share = chanceShareLine(events, n);
    picture.trials = {
      n, run,
      ...(reveal ? { events, ...(share ? { share, share_value: events / n } : {}), ...(probability ? { probability_value: probability.n / probability.d } : {}) } : {}),
    };
  }
  if (typeof args.title === "string" && args.title.trim()) picture.label = args.title.trim();
  return picture;
}

// --- Facts (§10): the lesson's values, written by the card's own writer ---

function deviceText(args: JsonObject, device: ChanceDevice): string {
  const counts = chanceDeviceCounts(args, device);
  const unit = device.kind === "spinner" ? "sections" : device.kind === "bag" ? "counters" : device.kind === "die" ? "faces" : "sides";
  const parts = device.rows.map((row, index) => `${row.label}${row.number !== undefined && String(row.number) !== row.label ? ` (${row.number})` : ""}: ${counts.weights[index]}`);
  return `a ${KIND_TEXT[device.kind]} of ${counts.total} ${unit}; ${parts.join(", ")}`;
}
const eventText = (args: JsonObject, device: ChanceDevice) => {
  const rows = device.rows.filter((row) => chanceInEvent(args, row));
  return rows.length ? rowNames(rows) : "none";
};

function probabilityFacts(prefix: string, p: ChanceProbability | undefined, of: string): ComponentFact[] {
  if (!p) return [{ name: `${prefix}probability`, value: null, text: "", meaning: `${of}: nothing is left to choose from, so no probability is written` }];
  return [
    { name: `${prefix}probability`, value: p.fraction, text: p.fraction, meaning: `${of}, as a fraction in lowest terms` },
    { name: `${prefix}decimal`, value: p.n / p.d, text: p.decimal_exact ? p.decimal : `≈ ${p.decimal}`, meaning: `${of} as a decimal${p.decimal_exact ? "" : ", rounded to 2 places"}` },
    { name: `${prefix}percent`, value: (100 * p.n) / p.d, text: p.percent_exact ? p.percent : `≈ ${p.percent}`, meaning: `${of} as a percent${p.percent_exact ? "" : ", rounded to a whole percent"}` },
    { name: `${prefix}likelihood`, value: CHANCE_LIKELIHOOD_TEXT[p.word], text: CHANCE_LIKELIHOOD_TEXT[p.word], meaning: `how likely the event is: impossible (0), unlikely (below 1/2), even chance (1/2), likely (above 1/2) or certain (1)` },
  ];
}

function facts(args: JsonObject, _frame: JsonObject): ComponentFact[] {
  const question = chanceQuestion(args);
  const devices = chanceDevices(args);
  const out: ComponentFact[] = [];
  if (question === "compare") {
    devices.forEach((device, index) => {
      const which = index ? "second" : "first";
      out.push({ name: `device_${which}`, value: deviceText(args, device), text: deviceText(args, device), meaning: `the ${which} device and its outcomes, each with how many` });
      out.push({ name: `event_${which}`, value: eventText(args, device), text: eventText(args, device), meaning: `the outcomes of the ${which} device in the event` });
      out.push(...probabilityFacts(`${which}_`, chanceDeviceProbability(args, device), `the event's probability on the ${which} device`));
    });
    const more = chanceMoreOften(args);
    const text = more === "equal" ? "both give the event equally often" : more ? `the ${more} device gives the event more often` : "not known";
    out.push({ name: "more_often", value: more ?? null, text, meaning: "which device gives the event more often, by the exact probabilities" });
  } else {
    const device = devices[0]!;
    if (question === "draw") {
      const before = { ...args, question: "probability" };
      out.push({ name: "device", value: deviceText(before, device), text: deviceText(before, device), meaning: "the bag before any counter is taken out: each colour and its counters" });
      const outText = (pick: (out: ReturnType<typeof chanceOut>) => number) => device.rows.filter((row) => pick(chanceOut(row)) > 0).map((row) => `${row.label}: ${pick(chanceOut(row))}`).join(", ") || "none";
      const drawnText = outText((each) => each.drawn);
      out.push({ name: "drawn", value: drawnText, text: drawnText, meaning: "the counters the question takes out and does not put back" });
      out.push({ name: "bag_after", value: deviceText(args, device), text: deviceText(args, device), meaning: "the bag after the counters are taken out" });
      out.push({ name: "event", value: eventText(args, device), text: eventText(args, device), meaning: "the outcomes in the event" });
      out.push(...probabilityFacts("", chanceDeviceProbability(args, device), "the event's probability after the counters are taken out"));
      const counts = chanceDeviceCounts(args, device);
      const each = counts.total ? device.rows.map((row, index) => `${row.label}: ${chanceFractionText(chanceFractionOf(counts.weights[index]!, counts.total)!)}`).join(", ") : "";
      out.push({ name: "probabilities_after", value: each || null, text: each, meaning: counts.total ? "each colour's probability after the counters are taken out" : "the bag is empty: no probability is written" });
      // The learner's counter, when a lesson's recorded `take` plays (facts read the lesson's values: usually none).
      const takenText = outText((each) => each.taken);
      if (takenText !== "none") out.push({ name: "taken", value: takenText, text: takenText, meaning: "the counter the learner takes out of the bag, not put back" });
    } else {
      out.push({ name: "device", value: deviceText(args, device), text: deviceText(args, device), meaning: "the device and its outcomes, each with how many" });
      out.push({ name: "event", value: eventText(args, device), text: eventText(args, device), meaning: "the outcomes in the event" });
      out.push(...probabilityFacts("", chanceDeviceProbability(args, device), "the event's probability"));
    }
    if (question === "trials") {
      const run = chanceRun(args);
      const tally = device.rows.map((row, index) => `${row.label}: ${run.filter((result) => result === index).length}`).join(", ");
      const events = run.filter((index) => chanceInEvent(args, device.rows[index]!)).length;
      out.push({ name: "run_tally", value: tally, text: tally, meaning: `how often each outcome comes up in the card's fixed run of ${CHANCE_LIMITS.run} results (the Trials slider shows the first ones)` });
      const share = chanceShareLine(events, run.length);
      out.push({ name: "run_share", value: share ?? null, text: share ?? "", meaning: `the event's share of the ${CHANCE_LIMITS.run} results, as the count over the results (not reduced), against its probability` });
    }
  }
  for (const each of notesOf(args)) if (each.fact) out.push(each.fact);
  return out;
}

/** "{n} / 200" beside the Trials slider. */
function valueText(_args: JsonObject, _frame: JsonObject, address: ParameterAddress, value: unknown): string | undefined {
  if (address.parameter.name === "trials") return `${Math.max(0, int(value))} / ${CHANCE_LIMITS.run}`;
  return undefined;
}

export const CHANCE_COMPONENT: ComponentDefinition = {
  id: CHANCE_COMPONENT_ID, major: 1, feature: CHANCE_COMPONENT_FEATURE, plugin: { id: "math", version: PROBABILITY_SETS_PLUGIN_VERSION },
  meaning: "a spinner, bag of counters, die or coin: an event's probability, two devices compared, a draw without replacement, or repeated trials",
  signature: SIGNATURE,
  // Draw's options: none (不摸 / None); each colour by its label as the lesson wrote it (the limits' texts).
  labels: { take: "摸出", "take:none": "不摸", trials: "次数", reveal: "写出答案" },
  valid,
  dependents: (args) => dependents(args),
  settle,
  limits,
  derive: (args, frame) => deriveChance(args, frame) as unknown as JsonObject,
  facts,
  tap,
  valueText,
};
