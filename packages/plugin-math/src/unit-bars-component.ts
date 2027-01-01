/**
 * `math/unit_bars@1` (decision 0036 §3, design decision 3 (a)): one to three bars made of equal units, with one value
 * known. The model writes how many units each bar has, which value the question gives (`given`: the total, one bar,
 * the difference between the first two bars, or one unit) and that value; the program works out one unit, then every
 * bar and the total. The known value is never changed. Units shaded in the first bar show a fraction or percent of it.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { settleBounds, settleDependent } from "./counters-common.js";
import {
  TAPE_COMPONENTS_PLUGIN_VERSION, TAPE_LABEL_LENGTH, TAPE_MAX, TAPE_UNIT_LENGTH, amountText, decimalsRefusal, finiteOr, known,
  planTapeReach, settleTapeReach, tapeSlider, withUnit, worked, type TapeNumber,
  heldAmount,
} from "./tape-common.js";

export const UNIT_BARS_COMPONENT_ID = "math/unit_bars";
export const UNIT_BARS_COMPONENT_FEATURE = "plugin:math/unit-bars@1";

/** A bar's units (the owner's default, 2026-12-08). */
export const UNIT_BARS_MAX_UNITS = 20;

const GIVEN = ["total", "bar", "difference", "unit"] as const;
type Given = typeof GIVEN[number];

const SIGNATURE: readonly ComponentParameter[] = [
  {
    name: "bars", meaning: "the bars, one to three, top to bottom: how many equal units each has", type: "rows", required: true,
    default: [{ name: "r1", units: 5 }], allowed: { min_rows: 1, max_rows: 3 }, access: "hidden",
    rows: { fields: [
      { name: "units", meaning: "how many equal units the bar has", type: "integer", required: true, allowed: { min: 1, max: UNIT_BARS_MAX_UNITS }, access: "adjustable" },
      { name: "label", meaning: "what the bar stands for", type: "text", required: false, allowed: { max_length: TAPE_LABEL_LENGTH }, access: "hidden" },
    ] },
  },
  { name: "given", meaning: "which value the question gives: the total of all the bars, one bar, the difference between the first two bars, or one unit", type: "choice", required: true, default: "total", allowed: { choices: GIVEN }, access: "hidden" },
  { name: "known_bar", meaning: "which bar's value is given, counted from the top", type: "integer", required: false, allowed: { min: 1, max: 3 }, access: "hidden", required_when: { parameter: "given", equals: "bar" } },
  { name: "value", meaning: "the given value, to two decimal places; the program works out one unit and every bar", type: "number", required: true, default: 40, allowed: { min: 0, max: TAPE_MAX }, access: "adjustable" },
  { name: "shaded", meaning: "units shaded in the first bar, from the left: a fraction or percent of it", type: "integer", required: false, default: 0, allowed: { min: 0, max: UNIT_BARS_MAX_UNITS }, access: "adjustable" },
  { name: "reveal", meaning: "one unit's value and every bar's value written, instead of ?", type: "boolean", required: false, default: false, access: "adjustable" },
  { name: "unit_labels", meaning: "each unit labelled with its value, or as a percent of the first bar (the first bar is 100%)", type: "choice", required: false, default: "values", allowed: { choices: ["values", "percents"] }, access: "hidden" },
  { name: "unit", meaning: "the unit written after each value (cm, kg)", type: "text", required: false, allowed: { max_length: TAPE_UNIT_LENGTH }, access: "hidden" },
];

export interface UnitBar { units: number; label?: string; value: TapeNumber }

/** The picture (language-free). */
export interface UnitBarsPicture {
  picture: "unit_bars";
  given: Given;
  /** The known bar, counted from 1, when one bar is given. */
  known_bar?: number;
  bars: UnitBar[];
  unit_value: TapeNumber;
  total: TapeNumber;
  /** The difference between the first two bars, when it is the given value. */
  difference?: TapeNumber;
  shaded: number;
  /** The shaded units' value: shaded × one unit. */
  shaded_value: TapeNumber;
  unit_labels: "values" | "percents";
  /** One unit as a percent of the first bar. */
  unit_percent: number;
  /** The most units the card keeps room for (the lesson's longest bar); past it, the bars are drawn smaller. */
  room: number;
  reveal: boolean;
  unit?: string;
}

type Row = { name: string; units?: number; label?: string };
const rowsOf = (args: JsonObject): Row[] => (Array.isArray(args.bars) ? args.bars : []) as Row[];
const unitsOf = (args: JsonObject): number[] => rowsOf(args).map((row) => Math.max(1, Math.round(finiteOr(row.units, 1))));
const givenOf = (args: JsonObject): Given => (GIVEN as readonly string[]).includes(args.given as string) ? args.given as Given : "total";
const knownBarOf = (args: JsonObject, bars: number): number => Math.min(bars, Math.max(1, Math.round(finiteOr(args.known_bar, 1))));
const shadedOf = (args: JsonObject, first: number): number => Math.min(first, Math.max(0, Math.round(finiteOr(args.shaded, 0))));

/**
 * One unit, and the count of units the given value spans (none when it spans no unit: the difference given with the
 * first two bars as long, which `valid` refuses for a lesson and a learner alike). Every bar is then its units × one unit; the value spans `over` units exactly, so it is never changed.
 */
export function unitBarsUnit(units: readonly number[], given: Given, value: number, knownBar = 1): { unit: number | null; over: number } {
  const over = given === "total" ? units.reduce((sum, each) => sum + each, 0)
    : given === "bar" ? units[knownBar - 1] ?? 1
      : given === "difference" ? Math.abs((units[0] ?? 0) - (units[1] ?? 0))
        : 1;
  return { unit: over > 0 ? value / over : null, over };
}

export function deriveUnitBars(args: JsonObject, frame: JsonObject = {}): UnitBarsPicture {
  // The value as the card holds it: an animation's value between steps is read at its step (`heldAmount`).
  const units = unitsOf(args), given = givenOf(args), value = finiteOr(heldAmount(args.value, frame.step), 0);
  const knownBar = given === "bar" ? knownBarOf(args, units.length) : undefined;
  const { unit, over } = unitBarsUnit(units, given, value, knownBar);
  // Each bar is units × one unit, worked out from the value as units × value ÷ over, so a known bar is the value exactly.
  const barValue = (count: number): number | null => (unit === null ? null : (count * value) / over);
  const bars = rowsOf(args).map((row, index): UnitBar => {
    const count = units[index]!;
    const isKnown = given === "bar" && knownBar === index + 1;
    return { units: count, ...(typeof row.label === "string" ? { label: row.label } : {}), value: isKnown ? known(value) : worked(barValue(count)) };
  });
  const sum = units.reduce((total, each) => total + each, 0);
  const shaded = shadedOf(args, units[0] ?? 1);
  return {
    picture: "unit_bars", given, ...(knownBar ? { known_bar: knownBar } : {}), bars,
    unit_value: given === "unit" ? known(value) : worked(unit),
    total: given === "total" ? known(value) : worked(barValue(sum)),
    ...(given === "difference" ? { difference: known(value) } : {}),
    shaded, shaded_value: worked(barValue(shaded)),
    unit_labels: args.unit_labels === "percents" ? "percents" : "values",
    unit_percent: 100 / (units[0] ?? 1),
    room: Math.max(1, Number(frame.room) || 0, ...units),
    reveal: args.reveal === true,
    ...(typeof args.unit === "string" ? { unit: args.unit } : {}),
  };
}

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const { reach, records } = settleTapeReach(planTapeReach([finiteOr(own.value, 0)]), previous);
  // The room: the lesson's longest bar; a lesson's set only widens it, so the units never shrink under a slider.
  const room = Math.max(Number(previous?.room ?? 0) || 0, ...unitsOf(own));
  const bounds: Record<string, { written: number; drawn: number }> = {};
  const first = unitsOf(own)[0] ?? 1;
  if (typeof own.shaded === "number" && own.shaded > first) bounds.shaded = { written: own.shaded, drawn: first };
  const settled = settleBounds({ ...(previous ?? {}), ...reach, room }, previous, bounds, () => "more units shaded than the first bar has: every unit is shaded");
  return { frame: settled.frame, records: [...records, ...settled.records] };
}

/** Fewer units in the first bar than shaded: every unit is shaded (0035's `dependents`). */
function dependents(args: JsonObject, changed: string | undefined): { args: JsonObject; records: SettleRecord[] } {
  const records: SettleRecord[] = [];
  if (changed === undefined || !changed.startsWith("bars")) return { args, records };
  const first = unitsOf(args)[0] ?? 1;
  return { args: settleDependent(args, records, "shaded", (value) => Math.min(value, first), "fewer units in the first bar than were shaded: every unit is shaded"), records };
}

function limits(args: JsonObject, frame: JsonObject, address: ParameterAddress) {
  const name = address.parameter.name;
  if (address.row) return address.row.field.name === "units" ? { type: "integer" as const, min: 1, max: UNIT_BARS_MAX_UNITS } : undefined;
  if (name === "value") return tapeSlider(frame);
  if (name === "shaded") return { type: "integer" as const, min: 0, max: unitsOf(args)[0] ?? 1 };
  if (name === "reveal") return { type: "boolean" as const };
  return undefined;
}

function valid(args: JsonObject): true | { reason: string } {
  const decimals = decimalsRefusal([["value", args.value]]);
  if (decimals) return decimals;
  const units = unitsOf(args), given = givenOf(args);
  if (given === "difference") {
    if (units.length < 2) return { reason: "the difference given needs two bars: the difference is between the first two" };
    if (units[0] === units[1]) return { reason: "the first two bars have as many units: there is no difference to find one unit from" };
  }
  if (given === "bar" && finiteOr(args.known_bar, 1) > units.length) return { reason: `'known_bar' is ${String(args.known_bar)}, but there ${units.length === 1 ? "is 1 bar" : `are ${units.length} bars`}` };
  return true;
}

function facts(args: JsonObject): ComponentFact[] {
  const picture = deriveUnitBars(args);
  const text = (number: TapeNumber) => (number.value === null ? "" : withUnit(amountText(number.value), picture.unit));
  const fact = (name: string, number: TapeNumber, meaning: string): ComponentFact => ({ name, value: number.value, text: text(number), meaning });
  return [
    fact("unit_value", picture.unit_value, "one unit's value"),
    ...picture.bars.map((bar, index) => fact(`bar_${index + 1}`, bar.value, `bar ${index + 1}${bar.label ? ` (${bar.label})` : ""}: its ${bar.units} units`)),
    fact("total", picture.total, "all the bars together"),
    ...(picture.shaded > 0 ? [fact("shaded_value", picture.shaded_value, `the ${picture.shaded} shaded units of the first bar's ${picture.bars[0]?.units ?? 1}`)] : []),
  ];
}

export const UNIT_BARS_COMPONENT: ComponentDefinition = {
  id: UNIT_BARS_COMPONENT_ID,
  major: 1,
  feature: UNIT_BARS_COMPONENT_FEATURE,
  plugin: { id: "math", version: TAPE_COMPONENTS_PLUGIN_VERSION },
  meaning: "one to three bars made of equal units with one value known; the program works out one unit, every bar and the total",
  signature: SIGNATURE,
  labels: { bars: "每条的份数", "bars.*": "第 {n} 条", value: "已知的数", shaded: "涂色份数", reveal: "写出答案" },
  valid,
  settle,
  dependents,
  limits,
  derive: (args, frame) => deriveUnitBars(args, frame) as unknown as JsonObject,
  facts,
  // Only a `reveal` the lesson wrote: left out (its default is off), the card asks nothing and stays the learner's.
  withholds: (args) => (args.reveal === false ? [] : undefined),
};
