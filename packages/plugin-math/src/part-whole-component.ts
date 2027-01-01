/**
 * `math/part_whole@1` (decision 0035 §1, design decision 1 (b1)): a part-whole diagram (number bond). The model writes
 * the question's facts and which set it gives (`given`): the parts, and the program adds up the whole; or the whole and
 * one part, and the program works out the other part. The worked-out number is written "?" until `reveal`. Each set's
 * fields are required by `required_when` (§2): the call writes exactly that set.
 *
 * One function (b1; the provider check passed, 2026-12-08), with one body per set behind the `given` dispatch.
 *
 * `layout` (decision 0036 §1, added in math 0.20.0): the same numbers drawn as a bar cut into parts, the whole's bar
 * above. A lesson that leaves it out draws, settles and requires exactly what it did before.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { COUNTERS_COMPONENTS_PLUGIN_VERSION, COUNTERS_LABEL_LENGTH, countText } from "./counters-common.js";
import { TAPE_COMPONENTS_PLUGIN_VERSION } from "./tape-common.js";
import { planPartWholeBar } from "./tape-plan.js";

export const PART_WHOLE_COMPONENT_ID = "math/part_whole";
export const PART_WHOLE_COMPONENT_FEATURE = "plugin:math/part-whole@1";

/** The largest number a part or a whole may be (decision 0035, the owner's default). */
export const PART_WHOLE_MAX = 10_000;

const VALUE_FIELD: ComponentParameter = { name: "value", meaning: "the part, a whole number", type: "integer", required: true, allowed: { min: 0, max: PART_WHOLE_MAX }, access: "adjustable" };

/** The parts set's parameter and the whole-and-part set's two, each required only with its `given`. */
export const PART_WHOLE_PARTS_PARAMETER: ComponentParameter = {
  name: "parts", meaning: "the parts, two or three, in order; the program adds up the whole", type: "rows", required: false,
  default: [{ name: "r1", value: 6 }, { name: "r2", value: 4 }],
  allowed: { min_rows: 2, max_rows: 3 }, access: "hidden", rows: { fields: [VALUE_FIELD] },
  required_when: { parameter: "given", equals: "parts" },
};
export const PART_WHOLE_WHOLE_PARAMETER: ComponentParameter = {
  name: "whole", meaning: "the whole, a whole number", type: "integer", required: false,
  allowed: { min: 0, max: PART_WHOLE_MAX }, access: "adjustable", required_when: { parameter: "given", equals: "whole_and_part" },
};
export const PART_WHOLE_PART_PARAMETER: ComponentParameter = {
  name: "part", meaning: "the part the question gives; the program works out the other part", type: "integer", required: false,
  allowed: { min: 0, max: PART_WHOLE_MAX }, access: "adjustable", required_when: { parameter: "given", equals: "whole_and_part" },
};
const SHARED: readonly ComponentParameter[] = [
  { name: "reveal", meaning: "the worked-out number written, instead of ?", type: "boolean", required: false, default: false, access: "adjustable" },
  { name: "show_facts", meaning: "the related addition and subtraction facts written under the diagram", type: "boolean", required: false, default: false, access: "adjustable" },
  { name: "label", meaning: "what the numbers count", type: "text", required: false, allowed: { max_length: COUNTERS_LABEL_LENGTH }, access: "hidden" },
];

/** Drawn as a number bond or as a bar (decision 0036 §1): last, so every earlier parameter keeps its place. */
export const PART_WHOLE_LAYOUT_PARAMETER: ComponentParameter = {
  name: "layout", meaning: "how it is drawn: a number bond, or a bar cut into the parts under the whole's bar", type: "choice", required: false,
  default: "bond", allowed: { choices: ["bond", "bar"] }, access: "hidden", since: TAPE_COMPONENTS_PLUGIN_VERSION,
};

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "given", meaning: "which facts the question gives: the parts, or the whole and one part", type: "choice", required: true, default: "parts", allowed: { choices: ["parts", "whole_and_part"] }, access: "hidden" },
  PART_WHOLE_PARTS_PARAMETER,
  PART_WHOLE_WHOLE_PARAMETER,
  PART_WHOLE_PART_PARAMETER,
  ...SHARED,
  PART_WHOLE_LAYOUT_PARAMETER,
];

/** A number on the diagram: its value (none: not written, a part larger than the whole) and whether the program worked it out. */
export interface PartWholeNumber { value: number | null; unknown: boolean }
/** An equation of the facts: numbers and the signs between them (+, −, =). */
export type PartWholeTerm = PartWholeNumber | "+" | "−" | "=";

/** The picture (language-free): the whole, the parts, the facts, and whether the given part is larger than the whole. */
export interface PartWholePicture {
  picture: "part_whole";
  given: "parts" | "whole_and_part";
  whole: PartWholeNumber;
  parts: PartWholeNumber[];
  /** The given part is larger than the whole: the card says so, and the missing part is not written. */
  too_big: boolean;
  /** The related facts: four with two parts, one sum with three; none when the part is larger than the whole. */
  equations: PartWholeTerm[][];
  reveal: boolean;
  show_facts: boolean;
  label?: string;
  /** Drawn as a bar (decision 0036 §1); left out for a number bond, so a bond's picture is as before. */
  layout?: "bar";
}

// --- The two bodies ---

type Rows = Array<{ name: string; value: number }>;
const rowsOf = (args: JsonObject): Rows => (Array.isArray(args.parts) ? args.parts : []) as Rows;
const known = (value: number): PartWholeNumber => ({ value, unknown: false });

/** Two parts: a + b = w, b + a = w, w − a = b, w − b = a. Three: one sum. */
function relatedFacts(parts: PartWholeNumber[], whole: PartWholeNumber): PartWholeTerm[][] {
  if (parts.length === 2) {
    const [a, b] = parts as [PartWholeNumber, PartWholeNumber];
    return [[a, "+", b, "=", whole], [b, "+", a, "=", whole], [whole, "−", a, "=", b], [whole, "−", b, "=", a]];
  }
  return [[...parts.flatMap((part, index): PartWholeTerm[] => (index ? ["+", part] : [part])), "=", whole]];
}

/** The parts given: the program adds up the whole. */
export function partsBody(parts: readonly number[]): Pick<PartWholePicture, "whole" | "parts" | "too_big" | "equations"> {
  const shown = parts.map(known);
  const whole = { value: parts.reduce((sum, part) => sum + part, 0), unknown: true };
  return { whole, parts: shown, too_big: false, equations: relatedFacts(shown, whole) };
}

/** The whole and one part given: the program works out the other; a part larger than the whole leaves it unwritten. */
export function missingPartBody(whole: number, part: number): Pick<PartWholePicture, "whole" | "parts" | "too_big" | "equations"> {
  const tooBig = part > whole;
  const shown = [known(part), { value: tooBig ? null : whole - part, unknown: true }];
  return { whole: known(whole), parts: shown, too_big: tooBig, equations: tooBig ? [] : relatedFacts(shown, known(whole)) };
}

const givenOf = (args: JsonObject): "parts" | "whole_and_part" => (args.given === "whole_and_part" ? "whole_and_part" : "parts");
const numberOf = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);

function body(args: JsonObject) {
  return givenOf(args) === "parts" ? partsBody(rowsOf(args).map((row) => numberOf(row.value))) : missingPartBody(numberOf(args.whole), numberOf(args.part));
}

/** The numbers the lesson writes (the frame is planned from them, never from a learner's). */
const lessonNumbers = (args: JsonObject): number[] => (givenOf(args) === "parts" ? rowsOf(args).map((row) => numberOf(row.value)) : [numberOf(args.whole), numberOf(args.part)]);

// --- The frame: every slider's reach and step (§4) ---

/**
 * The sliders' frame (§4): from 0 to twice the lesson's largest number, rounded up to a round number (its leading
 * digit's place), at least 10 and at most 10,000 (the numbers' allowed maximum); in steps of the largest power of ten that divides every number of the lesson (at
 * least 1: 40 and 7 move by 1, 200 and 50 by 10). Every lesson number is on a step, so every one can be reached.
 */
export function planPartWholeFrame(numbers: readonly number[]): { max: number; step: number } {
  const largest = Math.max(0, ...numbers);
  const twice = 2 * largest;
  const place = twice > 0 ? 10 ** Math.floor(Math.log10(twice) + 1e-9) : 1;
  // Never past the numbers' own allowed maximum (10,000, the owner's): a lesson number of 10,000 is still the end.
  const max = Math.max(10, Math.min(PART_WHOLE_MAX, Math.ceil(twice / place - 1e-9) * place));
  let step = 1;
  const nonzero = numbers.filter((value) => value !== 0);
  while (nonzero.length && nonzero.every((value) => value % (step * 10) === 0)) step *= 10;
  return { max, step };
}

/**
 * A bar's segments too narrow for their numbers are widened (decision 0036 §1), recorded once: the first time the
 * lesson's numbers need it. The frame keeps `widened` from then on; a number bond's frame never has it.
 */
function settleWidened(result: { frame: JsonObject; records: SettleRecord[] }, previous: JsonObject | undefined, lesson: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  // Recorded once per card: a frame that has recorded it keeps the mark, whatever a later set's reach or parts.
  const already = previous?.widened === true;
  const kept = already ? { frame: { ...result.frame, widened: true }, records: result.records } : result;
  if (lesson.layout !== "bar") return kept;
  const picture = derivePartWhole(lesson);
  const widened = planPartWholeBar(picture).widened;
  if (!widened.length) return kept;
  const frame = { ...result.frame, widened: true };
  if (already) return { frame, records: result.records };
  return {
    frame,
    records: [...result.records, { field: "widened", from: { widened: false }, to: { widened: true, parts: widened.map((index) => index + 1) }, reason: "a part too narrow for its number on the bar: drawn wide enough to write it" }],
  };
}

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  return settleWidened(settleReach(args, previous, lesson), previous, lesson ?? args);
}

function settleReach(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const planned = planPartWholeFrame(lessonNumbers(lesson ?? args));
  if (!previous) return { frame: planned as unknown as JsonObject, records: [] };
  // A lesson's set only widens the reach and makes the step finer: a learner value on the old steps stays on a step.
  const before = { max: Number(previous.max), step: Number(previous.step) };
  const frame = { max: Math.max(before.max, planned.max), step: Math.min(before.step, planned.step) };
  if (frame.max === before.max && frame.step === before.step) return { frame: previous, records: [] };
  return { frame: frame as unknown as JsonObject, records: [{ field: "reach", from: { ...before }, to: { ...frame }, reason: "a number the lesson set lies past the sliders' reach or between their steps" }] };
}

function limits(args: JsonObject, frame: JsonObject, address: ParameterAddress) {
  const name = address.parameter.name;
  const reach = { type: "number" as const, min: 0, max: Number(frame.max), step: Number(frame.step) };
  // Only the set `given` names has controls (a whole-number parameter on a number control: §4's step of 10 or 100).
  if (address.row) return givenOf(args) === "parts" ? reach : undefined;
  if (name === "whole" || name === "part") return givenOf(args) === "whole_and_part" ? reach : undefined;
  if (name === "reveal" || name === "show_facts") return { type: "boolean" as const };
  return undefined;
}

export function derivePartWhole(args: JsonObject): PartWholePicture {
  return {
    picture: "part_whole", given: givenOf(args), ...body(args),
    reveal: args.reveal === true, show_facts: args.show_facts === true,
    ...(typeof args.label === "string" ? { label: args.label } : {}),
    ...(args.layout === "bar" ? { layout: "bar" as const } : {}),
  };
}

/** A number as the card writes it once revealed. */
const termText = (term: PartWholeTerm) => (typeof term === "string" ? term : term.value === null ? "" : countText(term.value));
/** An equation as the card writes it once revealed (6 + 4 = 10). */
export const equationText = (terms: readonly PartWholeTerm[]) => terms.map(termText).join(" ");

function facts(args: JsonObject): ComponentFact[] {
  const picture = derivePartWhole(args);
  const worked = picture.given === "parts"
    ? { name: "whole", value: picture.whole.value, text: countText(picture.whole.value!), meaning: "the whole: the parts added together" }
    : picture.too_big
      ? { name: "missing_part", value: null, text: "", meaning: "none: the given part is larger than the whole, and the card says so" }
      : { name: "missing_part", value: picture.parts[1]!.value, text: countText(picture.parts[1]!.value!), meaning: "the other part: the whole less the given part" };
  const written = picture.equations.map(equationText).join("; ");
  return [
    worked,
    {
      name: "facts", value: written || null, text: written,
      meaning: picture.too_big ? "none: the given part is larger than the whole" : picture.parts.length === 2 ? "the four related addition and subtraction facts, as the card writes them" : "the sum of the three parts, as the card writes it",
    },
  ];
}

export const PART_WHOLE_COMPONENT: ComponentDefinition = {
  id: PART_WHOLE_COMPONENT_ID,
  major: 1,
  feature: PART_WHOLE_COMPONENT_FEATURE,
  plugin: { id: "math", version: COUNTERS_COMPONENTS_PLUGIN_VERSION },
  meaning: "a part-whole diagram (number bond): a whole joined to two or three parts, the number the question asks for worked out by the program",
  signature: SIGNATURE,
  labels: { parts: "每个部分", "parts.*": "第 {n} 部分", whole: "整体", part: "部分", reveal: "写出答案", show_facts: "写出算式" },
  // Everything within the signature's allowed values is drawn; a part larger than the whole is stated, never refused.
  valid: () => true,
  settle,
  limits,
  derive: (args) => derivePartWhole(args) as unknown as JsonObject,
  facts,
  // Only a `reveal` the lesson wrote: left out (its default is off), the card asks nothing and stays the learner's.
  withholds: (args) => (args.reveal === false ? [] : undefined),
};
