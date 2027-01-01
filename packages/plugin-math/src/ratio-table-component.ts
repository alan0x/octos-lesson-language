/**
 * `math/ratio_table@1` (decision 0036 §4, design decision 4 (a)): equivalent ratios, as a table or a double number
 * line. The model writes the base ratio (`quantities`, two or three) and, for each column, one number and the quantity
 * it is in (`rows`: `value` and `of`, amendment 1 of 0036); the program works out every other cell, so each column is
 * the base times its factor. A double number line draws two
 * quantities only: a call with three is refused (the owner's note, 2026-12-08), and the learner changes neither the
 * layout nor the quantities.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { settleBounds } from "./counters-common.js";
import {
  TAPE_COMPONENTS_PLUGIN_VERSION, TAPE_LABEL_LENGTH, TAPE_MAX, amountText, decimalsRefusal, finiteOr, inHundredths, known,
  planTapeReach, settleTapeReach, tapeSlider, worked, type TapeNumber,
  heldAmount,
} from "./tape-common.js";
import { planRatioLineLabels } from "./tape-plan.js";

export const RATIO_TABLE_COMPONENT_ID = "math/ratio_table";
export const RATIO_TABLE_COMPONENT_FEATURE = "plugin:math/ratio-table@1";

export const RATIO_TABLE_MAX_ROWS = 8;

const SIGNATURE: readonly ComponentParameter[] = [
  {
    name: "quantities", meaning: "the base ratio, two or three quantities in order (3 : 5; 1 km : 1000 m)", type: "rows", required: true,
    default: [{ name: "r1", base: 3 }, { name: "r2", base: 5 }], allowed: { min_rows: 2, max_rows: 3 }, access: "hidden",
    rows: { fields: [
      { name: "base", meaning: "this quantity in the base ratio, above 0, to two decimal places", type: "number", required: true, allowed: { min: 0.01, max: TAPE_MAX }, access: "adjustable" },
      { name: "label", meaning: "what the quantity is (cups of flour, km)", type: "text", required: false, allowed: { max_length: TAPE_LABEL_LENGTH }, access: "hidden" },
    ] },
  },
  {
    name: "rows", meaning: "the columns after the base ratio, one to eight: each column's one given number and the quantity it is in; the program works out the others", type: "rows", required: true,
    default: [{ name: "r1", value: 6, of: 1 }, { name: "r2", value: 9, of: 1 }], allowed: { min_rows: 1, max_rows: RATIO_TABLE_MAX_ROWS }, access: "hidden",
    rows: { fields: [
      { name: "value", meaning: "the column's given number, in the quantity `of` names, to two decimal places", type: "number", required: true, allowed: { min: 0, max: TAPE_MAX }, access: "adjustable" },
      { name: "of", meaning: "which quantity `value` is in: 1 for the first of `quantities`, 2 for the second, 3 for the third", type: "integer", required: true, allowed: { min: 1, max: 3 }, access: "hidden" },
    ] },
  },
  { name: "layout", meaning: "how it is drawn: a table, or a double number line (two quantities only)", type: "choice", required: false, default: "table", allowed: { choices: ["table", "double_number_line"] }, access: "hidden" },
  { name: "shown", meaning: "columns written so far after the base ratio; all when left out", type: "integer", required: false, allowed: { min: 0, max: RATIO_TABLE_MAX_ROWS }, access: "adjustable" },
  { name: "reveal", meaning: "the worked-out cells written; off: ? until revealed", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "show_factors", meaning: "the factor from each column to the next written (×3, ÷2)", type: "boolean", required: false, default: false, access: "adjustable" },
];

/** A column: the number the lesson gives (in the base column, every quantity) known, and each other quantity worked out. */
export interface RatioColumn { cells: TapeNumber[] }

/** The picture (language-free). */
export interface RatioTablePicture {
  picture: "ratio_table";
  layout: "table" | "double_number_line";
  /** Each quantity's label. */
  labels: Array<string | undefined>;
  /** The base column first, then one per row of the lesson, in the lesson's order. */
  columns: RatioColumn[];
  /** Columns drawn after the base. */
  shown: number;
  /** The factor from each column to the next (`columns.length − 1` of them); none after a column of 0. */
  factors: Array<string | null>;
  /** The first quantity the double number line is drawn to scale against (the frame's, from the lesson's columns). */
  span: number;
  reveal: boolean;
  show_factors: boolean;
}

type QuantityRow = { name: string; base?: number; label?: string };
type ValueRow = { name: string; value?: number; of?: number };
const quantitiesOf = (args: JsonObject): QuantityRow[] => (Array.isArray(args.quantities) ? args.quantities : []) as QuantityRow[];
const rowsOf = (args: JsonObject): ValueRow[] => (Array.isArray(args.rows) ? args.rows : []) as ValueRow[];
const valuesOf = (args: JsonObject): number[] => rowsOf(args).map((row) => Math.max(0, finiteOr(row.value, 0)));
/** The place (from 0) of the quantity a row's value is in: `of` − 1; `valid` keeps it within the quantities. */
const placeOf = (row: ValueRow, count: number): number => Math.min(Math.max(0, count - 1), Math.max(0, Math.round(finiteOr(row.of, 1)) - 1));
/** Each column as its given number and that quantity's place. */
const givensOf = (args: JsonObject): Array<{ value: number; place: number }> => {
  const count = quantitiesOf(args).length;
  return rowsOf(args).map((row) => ({ value: Math.max(0, finiteOr(row.value, 0)), place: placeOf(row, count) }));
};
const basesOf = (args: JsonObject): number[] => quantitiesOf(args).map((row) => finiteOr(row.base, 1));
const layoutOf = (args: JsonObject): RatioTablePicture["layout"] => (args.layout === "double_number_line" ? "double_number_line" : "table");
const shownOf = (args: JsonObject): number => Math.min(valuesOf(args).length, Math.max(0, Math.round(finiteOr(args.shown, valuesOf(args).length))));

/**
 * The factor from one first quantity to the next, as the card writes it: ×3 or ×1.5 when it is at least 1; below 1,
 * ÷2 when the next is a whole part of it, ×0.45 when two decimal places write it, else as a division (≈ ÷571.43);
 * "≈" when two decimal places cannot write it exactly. ×0 to a column of 0; none from one (no factor makes 0 into
 * another number).
 */
export function ratioFactorText(from: number, to: number): string | null {
  if (!(from > 0)) return null;
  const factor = to / from;
  const written = (sign: string, value: number) => (inHundredths(value) ? `${sign}${amountText(value)}` : `≈ ${sign}${amountText(value).replace(/^≈ /u, "")}`);
  if (factor === 0) return "×0";
  if (factor >= 1) return written("×", factor);
  const inverse = 1 / factor;
  if (Math.abs(inverse - Math.round(inverse)) < 1e-9) return `÷${Math.round(inverse)}`;
  return inHundredths(factor) ? `×${amountText(factor)}` : written("÷", inverse);
}

/** A column's factor from the base column: its given number over its quantity's base. */
const multiplierOf = (bases: readonly number[], given: { value: number; place: number }): number => given.value / (bases[given.place]! > 0 ? bases[given.place]! : 1);

/**
 * Every column: the base column known; each lesson column's given number known in its quantity (`of`), and every other
 * quantity worked out from it: that quantity's base × the given number ÷ the given quantity's base.
 */
export function ratioColumns(bases: readonly number[], givens: ReadonlyArray<{ value: number; place: number }>): RatioColumn[] {
  return [
    { cells: bases.map(known) },
    ...givens.map((given) => {
      const factor = multiplierOf(bases, given);
      return { cells: bases.map((base, index) => (index === given.place ? known(given.value) : worked(base * factor))) };
    }),
  ];
}

/** Each column's first quantity, as the double number line places it: the base's, then each column's (given or worked). */
const firstsOf = (bases: readonly number[], givens: ReadonlyArray<{ value: number; place: number }>): number[] =>
  [bases[0] ?? 1, ...givens.map((given) => (given.place === 0 ? given.value : (bases[0] ?? 1) * multiplierOf(bases, given)))];

/** The reach of each quantity after the first, in the frame (`quantity_reach`), by its place from the second. */
const quantityReach = (frame: JsonObject, index: number): JsonObject | undefined => {
  const each = Array.isArray(frame.quantity_reach) ? frame.quantity_reach[index - 1] : undefined;
  return each && typeof each === "object" && !Array.isArray(each) ? each as JsonObject : undefined;
};

/** A quantity's step: the first's is the frame's own, each other's its `quantity_reach`. */
const stepOf = (frame: JsonObject, place: number): unknown => (place === 0 ? frame.step : quantityReach(frame, place)?.step);

/**
 * The amounts as the card holds them: an animation's value between steps is read at its step (`heldAmount`): each
 * base on its quantity's step, and each column's number on the step of the quantity it is in.
 */
function held(args: JsonObject, frame: JsonObject): JsonObject {
  const count = quantitiesOf(args).length;
  const quantities = quantitiesOf(args).map((row, index) => ({ ...row, base: heldAmount(row.base, stepOf(frame, index)) }));
  return { ...args, quantities, rows: rowsOf(args).map((row) => ({ ...row, value: heldAmount(row.value, stepOf(frame, placeOf(row, count))) })) } as JsonObject;
}

export function deriveRatioTable(written: JsonObject, frame: JsonObject = {}): RatioTablePicture {
  const args = held(written, frame);
  const bases = basesOf(args), givens = givensOf(args);
  const columns = ratioColumns(bases, givens);
  const firsts = firstsOf(bases, givens);
  // The factor between neighbouring columns: of their factors from the base column (1 for the base itself).
  const multipliers = [1, ...givens.map((given) => multiplierOf(bases, given))];
  return {
    picture: "ratio_table", layout: layoutOf(args), labels: quantitiesOf(args).map((row) => (typeof row.label === "string" ? row.label : undefined)),
    columns, shown: shownOf(args),
    factors: multipliers.slice(1).map((to, index) => ratioFactorText(multipliers[index]!, to)),
    span: Number(frame.span) > 0 ? Number(frame.span) : Math.max(1e-9, ...firsts),
    reveal: args.reveal !== false, show_factors: args.show_factors === true,
  };
}

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const bases = basesOf(own), givens = givensOf(own);
  // The sliders' reach, one per quantity: its base and every column's number written in it (`of`), so 1 km : 1000 m
  // keeps the km sliders on km and a column given in m on m (decision 0036 §6, amendment 1).
  const amountsIn = (place: number) => [bases[place] ?? 1, ...givens.filter((given) => given.place === place).map((given) => given.value)];
  const { reach, records } = settleTapeReach(planTapeReach(amountsIn(0)), previous);
  const others = bases.slice(1).map((_, index) => {
    const settled = settleTapeReach(planTapeReach(amountsIn(index + 1)), previous ? quantityReach(previous, index + 1) : undefined);
    return { reach: settled.reach, records: settled.records.map((record) => ({ ...record, field: `quantity_${index + 2}_reach` })) };
  });
  // The double number line's scale: the lesson's largest first quantity (given or worked); a lesson's set only lengthens it.
  const span = Math.max(Number(previous?.span ?? 0) || 0, ...firstsOf(bases, givens));
  const bounds: Record<string, { written: number; drawn: number }> = {};
  if (typeof own.shown === "number" && own.shown > valuesOf(own).length) bounds.shown = { written: own.shown, drawn: valuesOf(own).length };
  const settled = settleBounds({ ...(previous ?? {}), ...reach, quantity_reach: others.map((each) => each.reach), span: span > 0 ? span : 1 }, previous, bounds, () => "more columns shown than there are: every column is shown");
  const frame = settled.frame;
  const all = [...records, ...others.flatMap((each) => each.records), ...settled.records];
  // Ticks close together on the double number line: their numbers are spread apart, each joined to its tick; recorded once.
  if (layoutOf(own) === "double_number_line") {
    const spread = planRatioLineLabels(deriveRatioTable({ ...own, reveal: true, shown: valuesOf(own).length }, frame)).spread;
    if (spread && previous?.spread !== true) all.push({ field: "spread", from: { spread: false }, to: { spread: true }, reason: "ticks close together on the double number line: their numbers are spread apart, each joined to its tick" });
    if (spread) frame.spread = true;
  }
  return { frame, records: all };
}

function limits(args: JsonObject, frame: JsonObject, address: ParameterAddress) {
  const name = address.parameter.name;
  if (address.row) {
    if (address.row.field.name === "base") {
      const index = quantitiesOf(args).findIndex((row) => row.name === address.row!.name);
      return tapeSlider(index > 0 ? quantityReach(frame, index) ?? planTapeReach([basesOf(args)[index] ?? 1]) : frame, "step");
    }
    if (address.row.field.name === "value") {
      // A column's number moves on the reach of the quantity it is in.
      const row = rowsOf(args).find((each) => each.name === address.row!.name);
      const place = row ? placeOf(row, quantitiesOf(args).length) : 0;
      return tapeSlider(place > 0 ? quantityReach(frame, place) ?? planTapeReach([basesOf(args)[place] ?? 1]) : frame);
    }
    return undefined;
  }
  if (name === "shown") return { type: "integer" as const, min: 0, max: valuesOf(args).length };
  if (name === "reveal" || name === "show_factors") return { type: "boolean" as const };
  return undefined;
}

function valid(args: JsonObject): true | { reason: string } {
  const decimals = decimalsRefusal([
    ...quantitiesOf(args).map((row, index) => [`quantities ${index + 1} base`, row.base] as const),
    ...((Array.isArray(args.rows) ? args.rows : []) as ValueRow[]).map((row, index) => [`rows ${index + 1} value`, row.value] as const),
  ]);
  if (decimals) return decimals;
  const count = quantitiesOf(args).length;
  const outside = rowsOf(args).findIndex((row) => typeof row.of === "number" && row.of > count);
  if (outside >= 0) return { reason: `'rows ${outside + 1} of' is ${rowsOf(args)[outside]!.of}, but there ${count === 1 ? "is 1 quantity" : `are ${count} quantities`}` };
  if (layoutOf(args) === "double_number_line" && quantitiesOf(args).length > 2) {
    return { reason: "a double number line draws two quantities; three quantities are drawn as a table" };
  }
  return true;
}

/** A column as the card writes it once revealed (6 : 10). */
export const ratioColumnText = (column: RatioColumn) => column.cells.map((cell) => (cell.value === null ? "" : amountText(cell.value))).join(" : ");

function facts(args: JsonObject): ComponentFact[] {
  const picture = deriveRatioTable(args);
  const pairs = picture.columns.map(ratioColumnText).join(" = ");
  const bases = basesOf(args);
  const rate = (bases[1] ?? 0) / (bases[0] ?? 1);
  return [
    { name: "pairs", value: pairs, text: pairs, meaning: "the base ratio and every column, as the card writes them" },
    { name: "unit_rate", value: rate, text: amountText(rate), meaning: "the second quantity for one of the first" },
  ];
}

export const RATIO_TABLE_COMPONENT: ComponentDefinition = {
  id: RATIO_TABLE_COMPONENT_ID,
  major: 1,
  feature: RATIO_TABLE_COMPONENT_FEATURE,
  plugin: { id: "math", version: TAPE_COMPONENTS_PLUGIN_VERSION },
  meaning: "equivalent ratios as a table or a double number line: the base ratio, and each column's given number and the quantity it is in; the program works out the other cells",
  signature: SIGNATURE,
  // One rows section holds both lists (the controls view gives a card one), named by the first: the base ratio and the columns.
  labels: {
    quantities: "基本比和每一列", "quantities.*": "第 {n} 个量", rows: "每一列", "rows.*": "第 {n} 列",
    // A column's slider names the quantity its number is in, once any column is given in another than the first.
    "rows.*@quantity": "第 {n} 列（{quantity}）", "rows.*@place": "第 {n} 列（第 {q} 个量）",
    shown: "画出的列数", reveal: "写出答案", show_factors: "写出倍数",
  },
  rowLabel: (args, parameter, index): { key: string; values: Record<string, string | number> } | undefined => {
    if (parameter !== "rows") return undefined;
    const count = quantitiesOf(args).length;
    const places = rowsOf(args).map((row) => placeOf(row, count));
    if (places.every((place) => place === 0) || places[index] === undefined) return undefined;
    const label = quantitiesOf(args)[places[index]!]?.label;
    return typeof label === "string" && label.trim() ? { key: "rows.*@quantity", values: { quantity: label } } : { key: "rows.*@place", values: { q: places[index]! + 1 } };
  },
  valid,
  settle,
  unset: (args, address) => (address.parameter.name === "shown" ? valuesOf(args).length : undefined),
  limits,
  derive: (args, frame) => deriveRatioTable(args, frame) as unknown as JsonObject,
  facts,
  // The worked-out cells; the factors beside them give them away too, by a switch, which has no readout.
  withholds: (args) => (args.reveal === false ? [] : undefined),
};
