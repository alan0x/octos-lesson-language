/**
 * `math/fraction_parts@1` (decision 0037 §2): one fraction drawn as equal parts of one to six wholes, a bar, a circle
 * or a rectangle, with some parts shaded. The model writes the fraction and the shape; the program works out how many
 * wholes, which parts are shaded, the recut (each part cut into `split`, the area shaded unchanged) and the mixed
 * number. The card draws the wholes the lesson draws, never more or fewer under a learner's drag (§5).
 */
import type { ComponentAnswer, ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import {
  FRACTION_COMPONENTS_PLUGIN_VERSION, FRACTION_LABEL_LENGTH, FRACTION_MAX_DENOMINATOR, FRACTION_MAX_PIECES, FRACTION_MAX_WHOLES,
  formText, integerOf, mixedForm, plainForm, settleCount, textOf, type FractionForm,
} from "./fraction-common.js";

export const FRACTION_PARTS_COMPONENT_ID = "math/fraction_parts";
export const FRACTION_PARTS_COMPONENT_FEATURE = "plugin:math/fraction-parts@1";

export const FRACTION_MAX_SPLIT = 4;
const SHAPES = ["bar", "circle", "rectangle"] as const;
export type FractionShape = typeof SHAPES[number];

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "numerator", meaning: "the fraction's numerator: how many parts are shaded, across the wholes (7 of quarters is 7/4, two wholes)", type: "integer", required: true, default: 3, allowed: { min: 0, max: FRACTION_MAX_WHOLES * FRACTION_MAX_DENOMINATOR }, access: "adjustable" },
  { name: "denominator", meaning: "the fraction's denominator: how many equal parts each whole is cut into", type: "integer", required: true, default: 4, allowed: { min: 1, max: FRACTION_MAX_DENOMINATOR }, access: "adjustable" },
  { name: "shape", meaning: "each whole drawn as a bar, a circle or a rectangle", type: "choice", required: false, default: "bar", allowed: { choices: SHAPES }, access: "hidden" },
  { name: "split", meaning: "each part cut again into this many equal pieces, the area shaded unchanged (3/4 cut into 2 shows 6/8)", type: "integer", required: false, default: 1, allowed: { min: 1, max: FRACTION_MAX_SPLIT }, access: "adjustable" },
  { name: "as_mixed", meaning: "the fraction written as a mixed number (7/4 as 1 3/4)", type: "boolean", required: false, default: false, access: "adjustable" },
  { name: "reveal", meaning: "the fraction written under the picture, instead of ?", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "label", meaning: "what one whole is (pizza, ribbon)", type: "text", required: false, allowed: { max_length: FRACTION_LABEL_LENGTH }, access: "hidden" },
];

/** The picture (language-free). */
export interface FractionPartsPicture {
  picture: "fraction_parts";
  numerator: number;
  denominator: number;
  shape: FractionShape;
  split: number;
  /** The wholes drawn: the frame's, so a learner's drag never changes it. */
  wholes: number;
  /** Shaded parts (of `denominator`) in each whole, first to last. */
  shaded: number[];
  /** The rectangle's parts in rows and columns (rows ≤ columns). */
  grid: { rows: number; columns: number };
  /** As written under the picture: the fraction, and its recut when `split` is above 1. */
  written: FractionForm[];
  reveal: boolean;
  /** What one whole is, written above the picture (not `label`, which the board would write again as the card's heading). */
  whole_name?: string;
}

const numeratorOf = (args: JsonObject) => integerOf(args.numerator, 3, 0, FRACTION_MAX_WHOLES * FRACTION_MAX_DENOMINATOR);
const denominatorOf = (args: JsonObject) => integerOf(args.denominator, 4, 1, FRACTION_MAX_DENOMINATOR);
const splitOf = (args: JsonObject) => integerOf(args.split, 1, 1, FRACTION_MAX_SPLIT);

/** The wholes a fraction needs: n ÷ d rounded up, at least 1. */
export const wholesFor = (numerator: number, denominator: number): number => Math.max(1, Math.ceil(numerator / denominator));

/** A rectangle's parts as rows by columns: the pair nearest a square, columns the larger (12: 3 × 4; 7: 1 × 7). */
export function rectangleGrid(parts: number): { rows: number; columns: number } {
  let rows = 1;
  for (let candidate = 1; candidate * candidate <= parts; candidate += 1) if (parts % candidate === 0) rows = candidate;
  return { rows, columns: parts / rows };
}

/** The fraction as written: plain or mixed, and its recut (each part cut into `split`) after "=". */
export function fractionPartsWritten(numerator: number, denominator: number, split: number, asMixed: boolean): FractionForm[] {
  const form = asMixed ? mixedForm : plainForm;
  return split > 1 ? [form(numerator, denominator), form(numerator * split, denominator * split)] : [form(numerator, denominator)];
}

export function deriveFractionParts(args: JsonObject, frame: JsonObject = {}): FractionPartsPicture {
  const numerator = numeratorOf(args), denominator = denominatorOf(args), split = splitOf(args);
  const wholes = Math.max(Number(frame.wholes) || 0, wholesFor(numerator, denominator));
  const shape = (SHAPES as readonly string[]).includes(args.shape as string) ? args.shape as FractionShape : "bar";
  const label = textOf(args.label);
  return {
    picture: "fraction_parts", numerator, denominator, shape, split, wholes,
    shaded: Array.from({ length: wholes }, (_, whole) => Math.min(denominator, Math.max(0, numerator - whole * denominator))),
    grid: rectangleGrid(denominator),
    written: fractionPartsWritten(numerator, denominator, split, args.as_mixed === true),
    reveal: args.reveal !== false,
    ...(label ? { whole_name: label } : {}),
  };
}

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  return settleCount("wholes", wholesFor(numeratorOf(own), denominatorOf(own)), previous, "the lesson set a fraction past the wholes drawn: the card draws more wholes");
}

/**
 * The sliders bound each other and never change each other (decision 0037 §6): the numerator fills at most the wholes
 * drawn; the denominator is never so small that the numerator needs more wholes, nor so large that a whole has more
 * than 24 pieces; the recut keeps a whole to 24 pieces.
 */
function limits(args: JsonObject, frame: JsonObject, address: ParameterAddress) {
  const numerator = numeratorOf(args), denominator = denominatorOf(args), split = splitOf(args);
  const wholes = Math.max(Number(frame.wholes) || 0, wholesFor(numerator, denominator));
  switch (address.parameter.name) {
    case "numerator": return { type: "integer" as const, min: 0, max: wholes * denominator };
    case "denominator": return { type: "integer" as const, min: Math.max(1, Math.ceil(numerator / wholes)), max: Math.min(FRACTION_MAX_DENOMINATOR, Math.floor(FRACTION_MAX_PIECES / split)) };
    case "split": return { type: "integer" as const, min: 1, max: Math.min(FRACTION_MAX_SPLIT, Math.floor(FRACTION_MAX_PIECES / denominator)) };
    case "as_mixed": case "reveal": return { type: "boolean" as const };
    default: return undefined;
  }
}

function valid(args: JsonObject): true | { reason: string } {
  const numerator = numeratorOf(args), denominator = denominatorOf(args), split = splitOf(args);
  if (numerator > FRACTION_MAX_WHOLES * denominator) return { reason: `${numerator}/${denominator} needs ${wholesFor(numerator, denominator)} wholes: the card draws at most ${FRACTION_MAX_WHOLES}` };
  if (denominator * split > FRACTION_MAX_PIECES) return { reason: `'split' ${split} cuts each whole into ${denominator * split} pieces: at most ${FRACTION_MAX_PIECES}` };
  return true;
}

function facts(args: JsonObject): ComponentFact[] {
  const numerator = numeratorOf(args), denominator = denominatorOf(args), split = splitOf(args);
  const value = numerator / denominator;
  return [
    { name: "fraction", value, text: formText(plainForm(numerator, denominator)), meaning: `the fraction shaded: ${numerator} parts of wholes cut into ${denominator}` },
    ...(numerator >= denominator && denominator > 1 ? [{ name: "mixed", value, text: formText(mixedForm(numerator, denominator)), meaning: "the fraction as a mixed or whole number" }] : []),
    ...(split > 1 ? [{ name: "recut", value, text: formText(plainForm(numerator * split, denominator * split)), meaning: `the same amount with each part cut into ${split}: an equal fraction` }] : []),
  ];
}

/**
 * The values the card holds back for a learner to type (decision 0044): the fraction it writes when `reveal` is on, as
 * drawn (12/3 is not 4: the parts are the idea), and the recut. For the fraction, the numerator's control writes the
 * shaded count, the answer's own numerator; for the recut, the cut's control writes how many pieces each part becomes,
 * the recut's numerator when one part is shaded (1/2 cut into 4: 4/8). Each writes "?" while its answer is open; the
 * fraction the recut starts from is the question's own, so it stays written (owner's approved table, FR-06).
 */
const FRACTION_PARTS_ANSWERS = [
  { fact: "fraction", meaning: "the fraction shaded, written as the card draws it: shaded parts over the parts in one whole", label: "涂色部分是几分之几", form: "as_drawn", hides: ["reveal"], masks: ["numerator"] },
  { fact: "recut", meaning: "the same amount once each part is cut into split pieces, written as the card draws it", label: "每份再切开后是几分之几", form: "as_drawn", hides: ["reveal"], masks: ["split"] },
] as const satisfies readonly ComponentAnswer[];

export const FRACTION_PARTS_COMPONENT: ComponentDefinition = {
  id: FRACTION_PARTS_COMPONENT_ID,
  major: 1,
  feature: FRACTION_PARTS_COMPONENT_FEATURE,
  plugin: { id: "math", version: FRACTION_COMPONENTS_PLUGIN_VERSION },
  meaning: "one fraction as equal parts of one to six wholes (bar, circle or rectangle) with some shaded; the program works out the wholes, the recut and the mixed number",
  signature: SIGNATURE,
  labels: { numerator: "分子", denominator: "分母", split: "每份再分", as_mixed: "写成带分数", reveal: "写出答案" },
  answers: FRACTION_PARTS_ANSWERS,
  valid,
  settle,
  limits,
  derive: (args, frame) => deriveFractionParts(args, frame) as unknown as JsonObject,
  facts,
};
