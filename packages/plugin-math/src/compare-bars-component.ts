/**
 * `math/compare_bars@1` (decision 0036 §2, design decision 2 (a)): two bars lined up at the left, the difference
 * between them marked. The model writes the question's facts and which set it gives (`given`): both amounts, and the
 * program works out the difference; or the first amount, the difference and whether the second is more or fewer, and
 * the program works out the second. The worked-out number is written "?" until `reveal`.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import {
  TAPE_COMPONENTS_PLUGIN_VERSION, TAPE_LABEL_LENGTH, TAPE_MAX, TAPE_UNIT_LENGTH, amountText, decimalsRefusal, finiteOr, hundredths, known,
  planTapeReach, settleTapeReach, tapeSlider, withUnit, worked, type TapeNumber, type TapeTerm,
  heldAmount,
} from "./tape-common.js";

export const COMPARE_BARS_COMPONENT_ID = "math/compare_bars";
export const COMPARE_BARS_COMPONENT_FEATURE = "plugin:math/compare-bars@1";

const amount = (name: string, meaning: string, extra: Partial<ComponentParameter> = {}): ComponentParameter => ({
  name, meaning, type: "number", required: false, allowed: { min: 0, max: TAPE_MAX }, access: "adjustable", ...extra,
});

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "given", meaning: "which facts the question gives: both amounts, or the first amount and the difference", type: "choice", required: true, default: "amounts", allowed: { choices: ["amounts", "difference"] }, access: "hidden" },
  amount("first", "the first amount, to two decimal places", { required: true, default: 12 }),
  amount("second", "the second amount, to two decimal places; the program works out the difference", { required_when: { parameter: "given", equals: "amounts" } }),
  amount("difference", "how much more or fewer the second amount is than the first, to two decimal places; the program works out the second", { required_when: { parameter: "given", equals: "difference" } }),
  { name: "direction", meaning: "whether the second amount is more or fewer than the first", type: "choice", required: false, allowed: { choices: ["more", "fewer"] }, access: "hidden", required_when: { parameter: "given", equals: "difference" } },
  { name: "reveal", meaning: "the worked-out number written, instead of ?", type: "boolean", required: false, default: false, access: "adjustable" },
  { name: "show_sentence", meaning: "the subtraction or addition and the comparison (12 > 7) written under the bars", type: "boolean", required: false, default: false, access: "adjustable" },
  { name: "first_label", meaning: "what the first bar stands for", type: "text", required: false, allowed: { max_length: TAPE_LABEL_LENGTH }, access: "hidden" },
  { name: "second_label", meaning: "what the second bar stands for", type: "text", required: false, allowed: { max_length: TAPE_LABEL_LENGTH }, access: "hidden" },
  { name: "unit", meaning: "the unit written after each amount (cm, kg)", type: "text", required: false, allowed: { max_length: TAPE_UNIT_LENGTH }, access: "hidden" },
];

/** The picture (language-free): the two amounts, the difference, and what is written under them. */
export interface CompareBarsPicture {
  picture: "compare_bars";
  given: "amounts" | "difference";
  first: TapeNumber;
  second: TapeNumber;
  difference: TapeNumber;
  /** The second amount against the first. */
  relation: "more" | "fewer" | "equal";
  /** The subtraction or addition (12 − 7 = 5). */
  equation: TapeTerm[];
  /** The comparison (12 > 7). */
  comparison: TapeTerm[];
  /** The amount the bars are drawn to scale against (the frame's, from the lesson's amounts). */
  span: number;
  reveal: boolean;
  show_sentence: boolean;
  first_label?: string;
  second_label?: string;
  unit?: string;
}

const givenOf = (args: JsonObject): "amounts" | "difference" => (args.given === "difference" ? "difference" : "amounts");
const directionOf = (args: JsonObject): "more" | "fewer" => (args.direction === "fewer" ? "fewer" : "more");

/** The program's numbers: the second and the difference, from the facts the call gives. Exact, in hundredths. */
export function compareBarsBody(args: JsonObject): Pick<CompareBarsPicture, "first" | "second" | "difference" | "relation" | "equation" | "comparison"> {
  const first = finiteOr(args.first, 0);
  if (givenOf(args) === "amounts") {
    const second = finiteOr(args.second, 0);
    const difference = Math.abs(hundredths(first) - hundredths(second)) / 100;
    const a = known(first), b = known(second), d = worked(difference);
    const relation = second > first ? "more" : second < first ? "fewer" : "equal";
    const equation: TapeTerm[] = relation === "more" ? [b, "−", a, "=", d] : [a, "−", b, "=", d];
    return { first: a, second: b, difference: d, relation, equation, comparison: [a, relation === "more" ? "<" : relation === "fewer" ? ">" : "=", b] };
  }
  const difference = finiteOr(args.difference, 0), direction = directionOf(args);
  // Never below 0: `valid` refuses fewer by more than the first, for a lesson and a learner alike.
  const second = Math.max(0, hundredths(first) + (direction === "more" ? 1 : -1) * hundredths(difference)) / 100;
  const a = known(first), d = known(difference), b = worked(second);
  const relation = difference === 0 ? "equal" : direction;
  return {
    first: a, second: b, difference: d, relation,
    equation: [a, direction === "more" ? "+" : "−", d, "=", b],
    comparison: [a, relation === "more" ? "<" : relation === "fewer" ? ">" : "=", b],
  };
}

/** The lesson's amounts as drawn: the first and the second (worked out when the difference is given). */
function drawnAmounts(args: JsonObject): number[] {
  const body = compareBarsBody(args);
  return [body.first.value ?? 0, body.second.value ?? 0];
}

/** The numbers the lesson writes (the reach is planned from them, never from a learner's). */
const lessonNumbers = (args: JsonObject): number[] => (givenOf(args) === "amounts"
  ? [finiteOr(args.first, 0), finiteOr(args.second, 0)] : [finiteOr(args.first, 0), finiteOr(args.difference, 0)]);

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const { reach, records } = settleTapeReach(planTapeReach(lessonNumbers(own)), previous);
  // The bars' scale: the lesson's longer bar; a lesson's set only lengthens it, so the bars never rescale under a slider.
  const span = Math.max(Number(previous?.span ?? 0) || 0, ...drawnAmounts(own));
  return { frame: { ...reach, span: span > 0 ? span : 1 }, records };
}

/**
 * The sliders (decision 0036 §6). Fewer by the difference, the second never goes below 0: the difference stops at the
 * first amount, and the first at the difference (the steps keep both on the frame's steps).
 */
function limits(args: JsonObject, frame: JsonObject, address: ParameterAddress) {
  const name = address.parameter.name;
  const fewer = givenOf(args) === "difference" && directionOf(args) === "fewer";
  const reach = tapeSlider(frame);
  if (name === "first") return fewer ? { ...reach, min: Math.min(reach.max, finiteOr(args.difference, 0)) } : reach;
  if (name === "second") return givenOf(args) === "amounts" ? reach : undefined;
  if (name === "difference") return givenOf(args) === "difference" ? (fewer ? { ...reach, max: Math.max(reach.min, Math.min(reach.max, finiteOr(args.first, 0))) } : reach) : undefined;
  if (name === "reveal" || name === "show_sentence") return { type: "boolean" as const };
  return undefined;
}

function valid(args: JsonObject): true | { reason: string } {
  const decimals = decimalsRefusal([["first", args.first], ["second", args.second], ["difference", args.difference]]);
  if (decimals) return decimals;
  if (givenOf(args) === "difference" && directionOf(args) === "fewer" && finiteOr(args.difference, 0) > finiteOr(args.first, 0)) {
    return { reason: "'fewer' by more than the first amount would make the second amount below 0" };
  }
  return true;
}

export function deriveCompareBars(written: JsonObject, frame: JsonObject = {}): CompareBarsPicture {
  // The amounts as the card holds them: an animation's value between steps is read at its step (`heldAmount`).
  const args: JsonObject = { ...written };
  for (const name of ["first", "second", "difference"]) if (name in args) args[name] = heldAmount(args[name], frame.step) as JsonObject[string];
  const text = (name: string) => (typeof args[name] === "string" ? { [name]: args[name] as string } : {});
  return {
    picture: "compare_bars", given: givenOf(args), ...compareBarsBody(args),
    span: Number(frame.span) > 0 ? Number(frame.span) : Math.max(1, ...drawnAmounts(args)),
    reveal: args.reveal === true, show_sentence: args.show_sentence === true,
    ...text("first_label"), ...text("second_label"), ...text("unit"),
  };
}

/** A term as the card writes it once revealed (12 cm, −, =). */
export function tapeTermText(term: TapeTerm, unit?: string): string {
  return typeof term === "string" ? term : term.value === null ? "" : withUnit(amountText(term.value), unit);
}
/** An equation or comparison as the card writes it once revealed (12 − 7 = 5). */
export const tapeTermsText = (terms: readonly TapeTerm[], unit?: string) => terms.map((term) => tapeTermText(term, unit)).join(" ");

function facts(args: JsonObject): ComponentFact[] {
  const picture = deriveCompareBars(args);
  const unit = picture.unit;
  const sentence = [picture.equation, picture.comparison].map((terms) => tapeTermsText(terms, unit)).join("; ");
  const workedOut: ComponentFact = picture.given === "amounts"
    ? { name: "difference", value: picture.difference.value, text: tapeTermText(picture.difference, unit), meaning: "how much more the larger amount is than the smaller" }
    : { name: "second", value: picture.second.value, text: tapeTermText(picture.second, unit), meaning: `the second amount: the first ${picture.relation === "fewer" ? "less" : "and"} the difference` };
  return [workedOut, { name: "sentence", value: sentence || null, text: sentence, meaning: "the subtraction or addition and the comparison, as the card writes them" }];
}

export const COMPARE_BARS_COMPONENT: ComponentDefinition = {
  id: COMPARE_BARS_COMPONENT_ID,
  major: 1,
  feature: COMPARE_BARS_COMPONENT_FEATURE,
  plugin: { id: "math", version: TAPE_COMPONENTS_PLUGIN_VERSION },
  meaning: "two bars lined up at the left with the difference between them marked; the number the question asks for worked out by the program",
  signature: SIGNATURE,
  labels: { first: "第一个数", second: "第二个数", difference: "相差", reveal: "写出答案", show_sentence: "写出算式" },
  valid,
  settle,
  limits,
  derive: (args, frame) => deriveCompareBars(args, frame) as unknown as JsonObject,
  facts,
};
