/**
 * `math/algebra_tiles@1` (decision 0042 §5): one or two expressions as algebra tiles. The model writes each expression
 * as rows of terms (`{ coefficient, x, y }`, whole coefficients −20 to 20) and says what the question asks: `collect`
 * (like terms collected), `add` or `subtract` (two expressions). The program lays out the tiles of every step (loose,
 * like tiles together, zero pairs removed; for subtract, zero pairs added first and the second taken away) and works
 * out the simplified expression, which stays "?" while `reveal` is off. The learner's Steps slider walks the steps; the
 * Length of x slider draws x and x² longer or shorter (1.5 to 5), so x is never read as so many units.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { bracketed, collect, expressionText, negate, rational, termOf, type Term } from "./algebra-terms.js";
import { ALGEBRA_AREA_PLUGIN_VERSION } from "./area-model-component.js";
import { TILE_KINDS, TILE_POWERS, TILE_X, tileKindOf, type TileGroup, type TileKind, type TileZone } from "./tiles-plan.js";

export const ALGEBRA_TILES_COMPONENT_ID = "math/algebra_tiles";
export const ALGEBRA_TILES_COMPONENT_FEATURE = "plugin:math/algebra-tiles@1";

const QUESTIONS = ["collect", "add", "subtract"] as const;
type Question = typeof QUESTIONS[number];
/** A coefficient's range (§0.6, owner decision 6: −20 to 20), the most rows an expression has (§5). */
export const ALGEBRA_TILES_LIMITS = Object.freeze({ coefficient: 20, rows: 8 });

/** Each question's steps, by name (§5, §14): source texts the runtime localizes (the Steps slider writes them). */
export const ALGEBRA_TILES_STEPS: Readonly<Record<Question, readonly string[]>> = {
  collect: ["散着", "同类放在一起", "去掉零对"],
  add: ["两个式子", "放在一起", "同类放在一起", "去掉零对"],
  subtract: ["两个式子", "先加零对", "拿走第二个式子", "同类放在一起", "去掉零对"],
};

const termFields: readonly ComponentParameter[] = [
  { name: "coefficient", meaning: "the term's whole number, −20 to 20 (3x is coefficient 3 with x 1; −x is coefficient −1 with x 1; 5 is coefficient 5)", type: "integer", required: true, allowed: { min: -ALGEBRA_TILES_LIMITS.coefficient, max: ALGEBRA_TILES_LIMITS.coefficient }, access: "hidden" },
  { name: "x", meaning: "the power of x: 0 (none), 1 (x) or 2 (x²)", type: "integer", required: false, default: 0, allowed: { min: 0, max: 2, values: [0, 1, 2] }, access: "hidden" },
  { name: "y", meaning: "the power of y: 0 (none), 1 (y) or 2 (y²); the tiles are x², x, 1, y, y² and xy", type: "integer", required: false, default: 0, allowed: { min: 0, max: 2, values: [0, 1, 2] }, access: "hidden" },
];

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "question", meaning: "what the question asks: collect (one expression: like terms collected), add or subtract (the second expression added to or taken from the first)", type: "choice", required: true, allowed: { choices: QUESTIONS }, access: "hidden" },
  { name: "first", meaning: "the (first) expression, one row per term in the question's order (3x + 2 − x − 5 as 3x, 2, −x, −5)", type: "rows", required: true, allowed: { min_rows: 1, max_rows: ALGEBRA_TILES_LIMITS.rows }, access: "hidden", rows: { fields: termFields } },
  { name: "second", meaning: "the second expression, one row per term", type: "rows", required: false, allowed: { min_rows: 1, max_rows: ALGEBRA_TILES_LIMITS.rows }, access: "hidden", required_when: { parameter: "question", in: ["add", "subtract"] }, rows: { fields: termFields } },
  // The program's (§5): the learner's Steps and Length of x sliders; before reveal, so the controls read Steps, Length of x, Show answer.
  { name: "step", meaning: "the program's: the step shown, from the tiles as written to the zero pairs removed", type: "integer", required: false, allowed: { min: 0, max: 4 }, access: "adjustable", program: true },
  { name: "x", meaning: "the program's: how long x is drawn, in units (a unit tile is 1)", type: "number", required: false, default: TILE_X.default, allowed: { min: TILE_X.min, max: TILE_X.max }, access: "adjustable", program: true },
  { name: "reveal", meaning: "the simplified expression written under the tiles; off, it is ?", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the picture's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
];

const questionOf = (args: JsonObject): Question => ((QUESTIONS as readonly string[]).includes(String(args.question)) ? args.question as Question : "collect");
const whole = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? Math.round(value) : 0);
const termsOf = (args: JsonObject, name: string): Term[] => (Array.isArray(args[name]) ? args[name] as JsonObject[] : [])
  .map((row) => termOf(rational(whole(row.coefficient)), Math.max(0, whole(row.x)), Math.max(0, whole(row.y))));
export const lastStep = (question: Question) => ALGEBRA_TILES_STEPS[question].length - 1;

// --- The steps ---

const kindOf = (term: Term): TileKind => tileKindOf(term.x, term.y) ?? "1";
const signOf = (n: bigint): 1 | -1 => (n < 0n ? -1 : 1);
/** The tiles of an expression as written: one group per term, in order. */
const groupsOf = (terms: readonly Term[]): TileGroup[] => terms.filter((term) => term.coefficient.n !== 0n).map((term) => ({ kind: kindOf(term), sign: signOf(term.coefficient.n), count: Math.abs(Number(term.coefficient.n)) }));
/** How many tiles of each kind and sign. */
function tally(groups: readonly TileGroup[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const group of groups) out.set(`${group.kind}${group.sign}`, (out.get(`${group.kind}${group.sign}`) ?? 0) + group.count);
  return out;
}
/** Like tiles together: each kind in order, its positive tiles then its negative ones. */
function together(groups: readonly TileGroup[]): TileGroup[] {
  const counts = tally(groups);
  return TILE_KINDS.flatMap((kind) => ([1, -1] as const).map((sign) => ({ kind, sign, count: counts.get(`${kind}${sign}`) ?? 0 }))).filter((group) => group.count > 0);
}
/** Zero pairs removed: in each kind, as many positive and negative tiles as pair up are taken out (drawn as outlines). */
function removed(groups: readonly TileGroup[]): { groups: TileGroup[]; pairs: number } {
  const counts = tally(groups);
  let pairs = 0;
  const out: TileGroup[] = [];
  for (const kind of TILE_KINDS) {
    const plus = counts.get(`${kind}1`) ?? 0, minus = counts.get(`${kind}-1`) ?? 0, paired = Math.min(plus, minus);
    pairs += paired;
    for (const [sign, count] of [[1, plus], [-1, minus]] as const) {
      if (paired) out.push({ kind, sign, count: paired, mark: "removed" });
      if (count - paired) out.push({ kind, sign, count: count - paired });
    }
  }
  return { groups: out.filter((group) => group.count > 0), pairs };
}

/** Everything the card and its facts are drawn from. */
export interface TilesModel {
  question: Question;
  first: Term[];
  second: Term[];
  /** Each step's zones (§5). */
  steps: TileZone[][];
  result: Term[];
  zeroPairs: number;
  addedPairs: number;
  /** The question as written: 3x + 2 − x − 5; (3x + 2) + (x − 5); (3x + 2) − (x − 5). */
  lhs: string;
}

export function tilesModelOf(args: JsonObject): TilesModel {
  const question = questionOf(args);
  const first = termsOf(args, "first"), second = question === "collect" ? [] : termsOf(args, "second");
  const a = groupsOf(first), b = groupsOf(second);
  const zone = (role: TileZone["role"], groups: TileGroup[]): TileZone => ({ role, groups });
  if (question === "collect") {
    const last = removed(together(a));
    return { question, first, second, steps: [[zone("all", a)], [zone("all", together(a))], [zone("all", last.groups)]], result: collect(first), zeroPairs: last.pairs, addedPairs: 0, lhs: expressionText(first) };
  }
  if (question === "add") {
    const both = [...a, ...b];
    const last = removed(together(both));
    return {
      question, first, second, steps: [[zone("first", a), zone("second", b)], [zone("all", both)], [zone("all", together(both))], [zone("all", last.groups)]],
      result: collect([...first, ...second]), zeroPairs: last.pairs, addedPairs: 0, lhs: `${bracketed(first)} + ${bracketed(second)}`,
    };
  }
  // Subtract (§5, §9): for each kind the first has too few of, zero pairs are put in first (drawn); then the second's
  // tiles are taken from the first (outlines); then like tiles together; then the zero pairs left removed.
  const have = tally(a), take = tally(b);
  const added: TileGroup[] = [];
  let addedPairs = 0;
  for (const kind of TILE_KINDS) for (const sign of [1, -1] as const) {
    const need = Math.max(0, (take.get(`${kind}${sign}`) ?? 0) - (have.get(`${kind}${sign}`) ?? 0));
    if (!need) continue;
    addedPairs += need;
    added.push({ kind, sign, count: need, mark: "added" }, { kind, sign: (-sign) as 1 | -1, count: need, mark: "added" });
  }
  const withPairs = [...a, ...added];
  // The take-away: each of the second's tiles marked on the first's, the first's own tiles before the added ones.
  const left = new Map(take);
  const taken: TileGroup[] = [];
  for (const group of withPairs) {
    const key = `${group.kind}${group.sign}`;
    const off = Math.min(group.count, left.get(key) ?? 0);
    left.set(key, (left.get(key) ?? 0) - off);
    if (off) taken.push({ ...group, count: off, mark: "taken" });
    if (group.count - off) taken.push({ ...group, count: group.count - off });
  }
  const remaining = taken.filter((group) => group.mark !== "taken").map(({ mark: _mark, ...group }) => group);
  const last = removed(together(remaining));
  return {
    question, first, second,
    steps: [[zone("first", a), zone("second", b)], [zone("first", withPairs), zone("second", b)], [zone("first", taken), zone("second", b)], [zone("all", together(remaining))], [zone("all", last.groups)]],
    result: collect([...first, ...negate(second)]), zeroPairs: last.pairs, addedPairs, lhs: `${bracketed(first)} − ${bracketed(second)}`,
  };
}

/** Whether any step has a tile with x in it (x², xy, x): only then does the Length of x slider change anything. */
const hasX = (model: TilesModel) => model.steps.some((zones) => zones.some((zone) => zone.groups.some((group) => TILE_POWERS[group.kind].x > 0)));

// --- Checking and settling ---

/** §9's one refusal of algebra tiles: a term no tile is (x²y, xy², x²y²). */
function valid(args: JsonObject): true | { reason: string } {
  for (const name of ["first", "second"] as const) {
    const bad = termsOf(args, name).find((term) => !tileKindOf(term.x, term.y));
    if (bad) return { reason: `'${name}' has a term with x to the ${bad.x} and y to the ${bad.y}: algebra tiles are only x², x, 1, y, y² and xy, so write the expression with those terms (the area model takes any term)` };
  }
  return true;
}

/** The step and the length of x kept in range (§8): a lesson's step past the last, or an x between the slider's steps, settled. */
function dependents(args: JsonObject, changed: string | undefined): { args: JsonObject; records: SettleRecord[] } {
  const records: SettleRecord[] = [];
  let out = args;
  const last = lastStep(questionOf(args));
  if ((changed === undefined || changed === "step") && typeof args.step === "number" && args.step > last) {
    records.push({ field: "step", from: { step: args.step }, to: { step: last }, reason: `${questionOf(args)} has steps 0 to ${last}` });
    out = { ...out, step: last };
  }
  if ((changed === undefined || changed === "x") && typeof args.x === "number") {
    const to = Math.min(TILE_X.max, Math.max(TILE_X.min, Math.round(args.x / TILE_X.step) * TILE_X.step));
    if (to !== args.x) { records.push({ field: "x", from: { x: args.x }, to: { x: to }, reason: "the length of x goes 1.5 to 5 in steps of 0.5" }); out = { ...out, x: to }; }
  }
  return { args: out, records };
}

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const before = previous ?? {};
  const model = tilesModelOf(own);
  const frame: JsonObject = { last: lastStep(model.question), x: hasX(model) };
  const records: SettleRecord[] = [];
  const zero = [...model.first, ...model.second].some((term) => term.coefficient.n === 0n);
  if (zero) {
    frame.zero = true;
    if (before.zero !== true) records.push({ field: "first", from: { coefficient: 0 }, to: { tiles: 0 }, reason: "a term of 0 has no tiles: nothing is drawn for it" });
  }
  return { frame, records };
}

function limits(_args: JsonObject, frame: JsonObject, address: ParameterAddress) {
  const name = address.parameter.name;
  if (name === "reveal") return { type: "boolean" as const };
  if (name === "step") return { type: "integer" as const, min: 0, max: typeof frame.last === "number" ? frame.last : 2 };
  if (name === "x") return frame.x === false ? undefined : { type: "number" as const, min: TILE_X.min, max: TILE_X.max, step: TILE_X.step };
  return undefined;
}

// --- The picture ---

export interface AlgebraTilesPicture {
  picture: "algebra_tiles";
  question: Question;
  /** The step drawn and the last; every step's zones (the plan sizes the tray from all of them, §7). */
  step: number;
  last: number;
  steps: TileZone[][];
  /** The step's name, a source text. */
  name: string;
  /** The length of x drawn. */
  x: number;
  /** The two expressions' captions over their zones; `take` when the second is the one taken away. */
  captions: { first?: string; second?: string; take?: boolean };
  /** The line under the tray: the question and its simplified expression (? while kept back). */
  result: { lhs: string; rhs: string; hidden: boolean };
  label?: string;
}

export function deriveAlgebraTiles(args: JsonObject, frame: JsonObject): AlgebraTilesPicture {
  const model = tilesModelOf(args);
  const last = typeof frame.last === "number" ? frame.last : lastStep(model.question);
  const step = typeof args.step === "number" ? Math.max(0, Math.min(last, Math.round(args.step))) : last;
  const x = typeof args.x === "number" ? Math.max(TILE_X.min, Math.min(TILE_X.max, args.x)) : TILE_X.default;
  return {
    picture: "algebra_tiles", question: model.question, step, last, steps: model.steps, name: ALGEBRA_TILES_STEPS[model.question][step]!, x,
    captions: model.question === "collect" ? {} : { first: expressionText(model.first), second: expressionText(model.second), ...(model.question === "subtract" ? { take: true } : {}) },
    result: { lhs: model.lhs, rhs: expressionText(model.result), hidden: args.reveal === false },
    ...(typeof args.title === "string" ? { label: args.title } : {}),
  };
}

// --- Facts ---

/** The line under the tray, as the card and the facts write it: 3x + 2 − x − 5 = 2x − 3. */
export const tilesSentence = (lhs: string, rhs: string) => `${lhs} = ${rhs}`;

function facts(args: JsonObject): ComponentFact[] {
  const model = tilesModelOf(args);
  const simplified = expressionText(model.result);
  const sentence = tilesSentence(model.lhs, simplified);
  return [
    { name: "simplified", value: simplified, text: simplified, meaning: "the expression simplified: like tiles together, zero pairs removed" },
    { name: "zero_pairs", value: model.zeroPairs, text: String(model.zeroPairs), meaning: "how many zero pairs (a positive and a negative tile of a kind) are removed" },
    ...(model.question === "subtract" ? [{ name: "added_pairs", value: model.addedPairs, text: String(model.addedPairs), meaning: "how many zero pairs are put in first, so the second expression's tiles can be taken away" } as ComponentFact] : []),
    { name: "sentence", value: sentence, text: sentence, meaning: model.question === "collect" ? "the expression and its simplified form" : `the two expressions ${model.question === "add" ? "added" : "subtracted"} and the result` },
  ];
}

/** Steps: the step's name (§14); Length of x: 2.5. */
function valueText(args: JsonObject, _frame: JsonObject, address: ParameterAddress, value: unknown): string | undefined {
  const name = address.parameter.name;
  if (name === "step") {
    const steps = ALGEBRA_TILES_STEPS[questionOf(args)];
    return steps[Math.max(0, Math.min(steps.length - 1, typeof value === "number" ? Math.round(value) : steps.length - 1))];
  }
  if (name === "x") return String(typeof value === "number" ? value : TILE_X.default);
  return undefined;
}

export const ALGEBRA_TILES_COMPONENT: ComponentDefinition = {
  id: ALGEBRA_TILES_COMPONENT_ID,
  major: 1,
  feature: ALGEBRA_TILES_COMPONENT_FEATURE,
  plugin: { id: "math", version: ALGEBRA_AREA_PLUGIN_VERSION },
  meaning: "algebra tiles for one or two expressions (x², x and unit tiles, and y, y² and xy; negatives in a second colour): like tiles collected and zero pairs removed, or two expressions added or subtracted",
  signature: SIGNATURE,
  labels: { step: "步骤", x: "x 的长度", reveal: "写出答案" },
  valid,
  dependents,
  settle,
  limits,
  unset: (args, address) => (address.parameter.name === "step" ? lastStep(questionOf(args)) : undefined),
  derive: (args, frame) => deriveAlgebraTiles(args, frame) as unknown as JsonObject,
  facts,
  valueText,
};
