/**
 * `math/hundred_grid@1` (decision 0037 §4): hundredths (or tenths) shaded on a square, column by column, with a second
 * square past one whole. The model writes how many are shaded; the program works out the fraction in lowest terms, the
 * decimal and the percent. The card draws the squares the lesson draws, never more or fewer under a learner's drag (§5).
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { FRACTION_COMPONENTS_PLUGIN_VERSION, plainFractionText, gcd, integerOf, settleCount } from "./fraction-common.js";

export const HUNDRED_GRID_COMPONENT_ID = "math/hundred_grid";
export const HUNDRED_GRID_COMPONENT_FEATURE = "plugin:math/hundred-grid@1";

/** The most a lesson shades: two wholes. */
export const HUNDRED_GRID_MAX_WHOLES = 2;
const UNITS = ["hundredths", "tenths"] as const;
type Unit = typeof UNITS[number];

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "shaded", meaning: "how many are shaded: hundredths (0 to 200; past 100 on a second square), or tenths when 'unit' is tenths (0 to 20)", type: "integer", required: true, default: 35, allowed: { min: 0, max: 100 * HUNDRED_GRID_MAX_WHOLES }, access: "adjustable" },
  { name: "unit", meaning: "each square cut into 100 small squares (hundredths) or into 10 columns (tenths)", type: "choice", required: false, default: "hundredths", allowed: { choices: UNITS }, access: "hidden" },
  { name: "show_fraction", meaning: "the fraction written under the squares, in lowest terms too (35/100 = 7/20)", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "show_decimal", meaning: "the decimal written under the squares (0.35)", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "show_percent", meaning: "the percent written under the squares (35%)", type: "boolean", required: false, default: false, access: "adjustable" },
];

/** The picture (language-free). */
export interface HundredGridPicture {
  picture: "hundred_grid";
  unit: Unit;
  /** Pieces in one whole: 100 or 10. */
  per_whole: number;
  shaded: number;
  /** The squares drawn: the frame's, so a learner's drag never changes it. */
  grids: number;
  fraction: { numerator: number; denominator: number };
  lowest: { numerator: number; denominator: number };
  decimal: string;
  percent: string;
  show: { fraction: boolean; decimal: boolean; percent: boolean };
}

const unitOf = (args: JsonObject): Unit => (args.unit === "tenths" ? "tenths" : "hundredths");
const perWhole = (unit: Unit) => (unit === "tenths" ? 10 : 100);
const shadedOf = (args: JsonObject) => integerOf(args.shaded, 35, 0, 100 * HUNDRED_GRID_MAX_WHOLES);
export const gridsFor = (shaded: number, per: number): number => Math.max(1, Math.ceil(shaded / per));

/** n / per as a decimal, exactly (per is 10 or 100): 0.35, 1.2, 0, 2. */
export function decimalText(shaded: number, per: number): string {
  const places = per === 10 ? 1 : 2;
  return (shaded / per).toFixed(places).replace(/\.?0+$/u, "") || "0";
}

/** n / per as a percent: 35%, 120%, 7.5% never arises (tenths are whole tens). */
export const percentText = (shaded: number, per: number): string => `${(shaded * 100) / per}%`;

export function deriveHundredGrid(args: JsonObject, frame: JsonObject = {}): HundredGridPicture {
  const unit = unitOf(args), per = perWhole(unit), shaded = shadedOf(args);
  const divisor = gcd(shaded, per) || per;
  return {
    picture: "hundred_grid", unit, per_whole: per, shaded,
    grids: Math.max(Number(frame.grids) || 0, gridsFor(shaded, per)),
    fraction: { numerator: shaded, denominator: per },
    lowest: { numerator: shaded / divisor, denominator: per / divisor },
    decimal: decimalText(shaded, per), percent: percentText(shaded, per),
    show: { fraction: args.show_fraction !== false, decimal: args.show_decimal !== false, percent: args.show_percent === true },
  };
}

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  return settleCount("grids", gridsFor(shadedOf(own), perWhole(unitOf(own))), previous, "the lesson shaded past the squares drawn: the card draws a second square");
}

function limits(args: JsonObject, frame: JsonObject, address: ParameterAddress) {
  const per = perWhole(unitOf(args));
  const grids = Math.max(Number(frame.grids) || 0, gridsFor(shadedOf(args), per));
  if (address.parameter.name === "shaded") return { type: "integer" as const, min: 0, max: grids * per };
  return ["show_fraction", "show_decimal", "show_percent"].includes(address.parameter.name) ? { type: "boolean" as const } : undefined;
}

function valid(args: JsonObject): true | { reason: string } {
  const unit = unitOf(args), shaded = shadedOf(args);
  if (unit === "tenths" && shaded > 10 * HUNDRED_GRID_MAX_WHOLES) return { reason: `'shaded' is ${shaded} tenths: at most ${10 * HUNDRED_GRID_MAX_WHOLES} (two wholes)` };
  return true;
}

function facts(args: JsonObject): ComponentFact[] {
  const picture = deriveHundredGrid(args);
  const value = picture.shaded / picture.per_whole;
  return [
    { name: "fraction", value, text: plainFractionText(picture.fraction.numerator, picture.fraction.denominator), meaning: `the ${picture.unit} shaded, as a fraction of one whole` },
    { name: "lowest_terms", value, text: plainFractionText(picture.lowest.numerator, picture.lowest.denominator), meaning: "the same fraction in lowest terms" },
    { name: "decimal", value, text: picture.decimal, meaning: "the same amount as a decimal" },
    { name: "percent", value: value * 100, text: picture.percent, meaning: "the same amount as a percent of one whole" },
  ];
}

export const HUNDRED_GRID_COMPONENT: ComponentDefinition = {
  id: HUNDRED_GRID_COMPONENT_ID,
  major: 1,
  feature: HUNDRED_GRID_COMPONENT_FEATURE,
  plugin: { id: "math", version: FRACTION_COMPONENTS_PLUGIN_VERSION },
  meaning: "hundredths or tenths shaded on a square, column by column, a second square past one whole; the program works out the fraction, decimal and percent",
  signature: SIGNATURE,
  labels: { shaded: "涂色格数", "shaded?unit=tenths": "涂色列数", show_fraction: "写出分数", show_decimal: "写出小数", show_percent: "写出百分数" },
  valid,
  settle,
  limits,
  derive: (args, frame) => deriveHundredGrid(args, frame) as unknown as JsonObject,
  facts,
};
