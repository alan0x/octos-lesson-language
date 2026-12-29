/**
 * `math/fraction_strips@1` (decision 0037 §3): two to four fractions, each on a strip of the same whole, one above
 * another. The model writes the fractions; the program works out their order (cross-multiplied, never by decimals),
 * which are equal, and the common unit: every strip recut to the least common denominator, at most 24.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { settleDependent } from "./counters-common.js";
import {
  FRACTION_COMPONENTS_PLUGIN_VERSION, TEACHING_INSTRUMENTS_PLUGIN_VERSION, FRACTION_LABEL_LENGTH, FRACTION_MAX_DENOMINATOR, FRACTION_MAX_PIECES, plainFractionText, integerOf, lcm, stripNameOf,
} from "./fraction-common.js";

export const FRACTION_STRIPS_COMPONENT_ID = "math/fraction_strips";
export const FRACTION_STRIPS_COMPONENT_FEATURE = "plugin:math/fraction-strips@1";

const SIGNATURE: readonly ComponentParameter[] = [
  {
    name: "strips", meaning: "the fractions, two to four, each on a strip of the same whole, top to bottom", type: "rows", required: true,
    default: [{ name: "r1", numerator: 1, denominator: 2 }, { name: "r2", numerator: 1, denominator: 3 }], allowed: { min_rows: 2, max_rows: 4 }, access: "hidden",
    rows: { fields: [
      { name: "numerator", meaning: "the strip's numerator: parts shaded, at most its denominator (one whole)", type: "integer", required: true, allowed: { min: 0, max: FRACTION_MAX_DENOMINATOR }, access: "adjustable" },
      { name: "denominator", meaning: "the strip's denominator: equal parts it is cut into", type: "integer", required: true, allowed: { min: 1, max: FRACTION_MAX_DENOMINATOR }, access: "adjustable" },
      { name: "label", meaning: "what the strip stands for (Ana's ribbon), written on its left; the program writes the strip's fraction beside it, so a label that is only a fraction is not drawn", type: "text", required: false, allowed: { max_length: FRACTION_LABEL_LENGTH }, access: "hidden" },
    ] },
  },
  { name: "common_unit", meaning: "every strip recut to the least common denominator (at most 24), written beside it (2/3 = 4/6)", type: "boolean", required: false, default: false, access: "adjustable" },
  { name: "reveal", meaning: "the fractions written in order under the strips (1/5 < 1/3 < 1/2), instead of ? between them", type: "boolean", required: false, default: true, access: "adjustable" },
  {
    name: "aligned", meaning: "the strips pushed together, a dashed line where each shaded part ends (once 'reveal' is true), to compare the lengths directly",
    type: "boolean", required: false, default: false, access: "adjustable", since: TEACHING_INSTRUMENTS_PLUGIN_VERSION, model: "sets",
  },
];

export interface FractionStrip { numerator: number; denominator: number; label?: string }

/** The picture (language-free). */
export interface FractionStripsPicture {
  picture: "fraction_strips";
  strips: FractionStrip[];
  /** The least common denominator of every strip. */
  common: number;
  common_unit: boolean;
  /** Strip indexes from least to greatest, and whether each is equal to the one before it. */
  order: Array<{ strip: number; equal: boolean }>;
  reveal: boolean;
  /** The strips pushed together (decision 0049). Absent while they are apart. */
  aligned?: true;
}

type Row = { name: string; numerator?: unknown; denominator?: unknown; label?: unknown };
const rowsOf = (args: JsonObject): Row[] => (Array.isArray(args.strips) ? args.strips : []) as Row[];
const stripsOf = (args: JsonObject): FractionStrip[] => rowsOf(args).map((row) => {
  const denominator = integerOf(row.denominator, 1, 1, FRACTION_MAX_DENOMINATOR);
  const label = stripNameOf(row.label);
  return { numerator: integerOf(row.numerator, 0, 0, FRACTION_MAX_DENOMINATOR), denominator, ...(label ? { label } : {}) };
});

/** a/b against c/d by cross-multiplying: negative, zero or positive. */
export const compareStrips = (a: FractionStrip, b: FractionStrip): number => a.numerator * b.denominator - b.numerator * a.denominator;

/** The strips from least to greatest (equal ones in the lesson's order), each marked equal to the one before. */
export function fractionOrder(strips: readonly FractionStrip[]): Array<{ strip: number; equal: boolean }> {
  const sorted = strips.map((_, index) => index).sort((a, b) => compareStrips(strips[a]!, strips[b]!) || a - b);
  return sorted.map((strip, place) => ({ strip, equal: place > 0 && compareStrips(strips[sorted[place - 1]!]!, strips[strip]!) === 0 }));
}

/** The order as the facts write it: "1/5 < 1/3 < 1/2", "2/3 = 4/6". */
export function fractionOrderText(strips: readonly FractionStrip[]): string {
  return fractionOrder(strips).map(({ strip, equal }, place) => `${place ? (equal ? " = " : " < ") : ""}${plainFractionText(strips[strip]!.numerator, strips[strip]!.denominator)}`).join("");
}

export const commonDenominator = (strips: readonly FractionStrip[]): number => strips.reduce((common, strip) => lcm(common, strip.denominator), 1);

export function deriveFractionStrips(args: JsonObject): FractionStripsPicture {
  const strips = stripsOf(args);
  return {
    picture: "fraction_strips", strips, common: commonDenominator(strips), common_unit: args.common_unit === true,
    order: fractionOrder(strips), reveal: args.reveal !== false, ...(args.aligned === true ? { aligned: true as const } : {}),
  };
}

/** A cut must keep every shaded part and, with the common unit on, fit in at most 24 pieces. */
export function stripCutAllowed(picture: Pick<FractionStripsPicture, "strips" | "common_unit">, index: number, denominator: number): boolean {
  const strip = picture.strips[index];
  if (!strip || denominator < 1 || denominator < strip.numerator || denominator > FRACTION_MAX_DENOMINATOR) return false;
  return !picture.common_unit || commonDenominator(picture.strips.map((strip, at) => (at === index ? { ...strip, denominator } : strip))) <= FRACTION_MAX_PIECES;
}

/** A part's place in a tap: its strip and its place on the strip, in one whole number. */
export const stripPartPlace = (strip: number, part: number): number => strip * 100 + part;

/**
 * The learner's hand on the picture (decision 0049), each the change its control would make: `more` and `fewer` cut a
 * strip into one part more or fewer; a `part` shades the strip up to it, and the last shaded part is taken back;
 * `align` pushes the strips together or apart. Nothing while the comparison is held back.
 */
function tap(args: JsonObject, _frame: JsonObject, piece: { kind: string; place: number }): { path: string; value: number | boolean } | undefined {
  const picture = deriveFractionStrips(args);
  if (!picture.reveal) return undefined;
  if (piece.kind === "align") return { path: "aligned", value: !picture.aligned };
  const index = piece.kind === "part" ? Math.floor(piece.place / 100) : piece.place;
  const strip = picture.strips[index], name = rowsOf(args)[index]?.name;
  if (!strip || !name) return undefined;
  if (piece.kind === "part") {
    const part = piece.place % 100;
    if (part >= strip.denominator) return undefined;
    return { path: `strips.${name}.numerator`, value: part + 1 === strip.numerator ? part : part + 1 };
  }
  if (piece.kind !== "more" && piece.kind !== "fewer") return undefined;
  const denominator = strip.denominator + (piece.kind === "more" ? 1 : -1);
  return stripCutAllowed(picture, index, denominator) ? { path: `strips.${name}.denominator`, value: denominator } : undefined;
}

/** The strips are what the lesson writes: nothing for the frame to keep. */
function settle(_args: JsonObject, previous: JsonObject | undefined): { frame: JsonObject; records: SettleRecord[] } {
  return { frame: previous ?? {}, records: [] };
}

/** A strip's denominator lowered below its numerator: every part is shaded (0035's `dependents`). */
function dependents(args: JsonObject, changed: string | undefined): { args: JsonObject; records: SettleRecord[] } {
  const records: SettleRecord[] = [];
  const match = changed === undefined ? null : /^strips\.([a-z0-9_]+)\.denominator$/u.exec(changed);
  if (!match) return { args, records };
  const rows = rowsOf(args);
  const index = rows.findIndex((row) => row.name === match[1]);
  const row = rows[index];
  if (!row || typeof row.numerator !== "number") return { args, records };
  const denominator = integerOf(row.denominator, 1, 1, FRACTION_MAX_DENOMINATOR);
  const settled = settleDependent(row as unknown as JsonObject, records, "numerator", (value) => Math.min(value, denominator), "a strip cut into fewer parts than were shaded: every part is shaded");
  if (settled === (row as unknown as JsonObject)) return { args, records };
  for (const record of records) record.field = `strips.${row.name}.numerator`;
  return { args: { ...args, strips: rows.map((each, at) => (at === index ? settled : each)) as unknown as JsonObject[] }, records };
}

function limits(args: JsonObject, _frame: JsonObject, address: ParameterAddress) {
  if (address.row) {
    const row = rowsOf(args).find((candidate) => candidate.name === address.row!.name);
    if (address.row.field.name === "numerator") return { type: "integer" as const, min: 0, max: integerOf(row?.denominator, 1, 1, FRACTION_MAX_DENOMINATOR) };
    if (address.row.field.name === "denominator") return { type: "integer" as const, min: 1, max: FRACTION_MAX_DENOMINATOR };
    return undefined;
  }
  return ["common_unit", "reveal", "aligned"].includes(address.parameter.name) ? { type: "boolean" as const } : undefined;
}

function valid(args: JsonObject): true | { reason: string } {
  const strips = stripsOf(args);
  for (const [index, strip] of strips.entries()) {
    if (strip.numerator > strip.denominator) return { reason: `strip ${index + 1} is ${strip.numerator}/${strip.denominator}: each strip is one whole, so its numerator is at most its denominator` };
  }
  const common = commonDenominator(strips);
  if (args.common_unit === true && common > FRACTION_MAX_PIECES) return { reason: `the common denominator is ${common}: 'common_unit' recuts a strip into at most ${FRACTION_MAX_PIECES} parts` };
  return true;
}

function facts(args: JsonObject): ComponentFact[] {
  const strips = stripsOf(args), common = commonDenominator(strips);
  return [
    ...strips.map((strip, index): ComponentFact => ({ name: `strip_${index + 1}`, value: strip.numerator / strip.denominator, text: plainFractionText(strip.numerator, strip.denominator), meaning: `strip ${index + 1}${strip.label ? ` (${strip.label})` : ""}` })),
    { name: "order", value: fractionOrderText(strips), text: fractionOrderText(strips), meaning: "the fractions from least to greatest, = where equal" },
    { name: "common_denominator", value: common, text: String(common), meaning: "the least common denominator of the strips" },
    {
      name: "common_forms", value: null, meaning: "each fraction with the common denominator",
      text: strips.map((strip) => `${plainFractionText(strip.numerator, strip.denominator)} = ${plainFractionText(strip.numerator * (common / strip.denominator), common)}`).join(", "),
    },
  ];
}

export const FRACTION_STRIPS_COMPONENT: ComponentDefinition = {
  id: FRACTION_STRIPS_COMPONENT_ID,
  major: 1,
  feature: FRACTION_STRIPS_COMPONENT_FEATURE,
  plugin: { id: "math", version: FRACTION_COMPONENTS_PLUGIN_VERSION },
  meaning: "two to four fractions on strips of the same whole; the program works out their order, which are equal, and the common unit",
  signature: SIGNATURE,
  labels: {
    strips: "分数条",
    "strips.*@numerator": "第 {n} 条的分子", "strips.*@denominator": "第 {n} 条的分母",
    "strips.*@numerator_named": "{label}：分子", "strips.*@denominator_named": "{label}：分母",
    common_unit: "通分", reveal: "写出答案", aligned: "贴在一起比", more: "更多调整",
  },
  // Two adjustable fields in a row (decision 0037 §9): each control names its field, and the row's name when it has one.
  rowLabel: (args, parameter, index, field) => {
    if (parameter !== "strips" || (field !== "numerator" && field !== "denominator")) return undefined;
    const label = stripNameOf(rowsOf(args)[index]?.label);
    return label ? { key: `strips.*@${field}_named`, values: { label } } : { key: `strips.*@${field}` };
  },
  valid,
  settle,
  dependents,
  limits,
  derive: (args) => deriveFractionStrips(args) as unknown as JsonObject,
  facts,
  tap,
  // The strips are worked with on the picture; the sliders and switches wait in the section the learner opens.
  secondary: () => true,
  // The fractions are the question, written on the card; only their order is held back.
  withholds: (args) => (args.reveal === false ? [] : undefined),
};
