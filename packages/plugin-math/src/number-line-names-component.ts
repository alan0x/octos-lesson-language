/**
 * `math/number_line_names@1` (decision 0039 §7): one to three numbers, each a point with several names. The model
 * writes each number on its unit and which names to show; the program draws lines cut into the parts the lesson
 * names, one under another, the point on each, and works out every name: the fraction on each line (1/2 is 4/8 on
 * eighths), lowest terms, the decimal, the percent and the mixed number.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import type { NumberLinePoint } from "./number-line.js";
import {
  NUMBER_LINE_COMPONENTS_PLUGIN_VERSION, NUMBER_LINE_LABEL_LENGTH, NUMBER_LINE_UNITS,
  addressText, cardValue, decimalName, pointNameOf, readRowNumbers, exactOf, fractionText, percentName, unitLimits, unitOf, unitProblem, valueOf, writeNumber,
  type Exact, type LineFrame, type Unit,
} from "./number-line-common.js";

export const NUMBER_LINE_NAMES_COMPONENT_ID = "math/number_line_names";
export const NUMBER_LINE_NAMES_COMPONENT_FEATURE = "plugin:math/number-line-names@1";
/** The largest number a card names: lines from 0 to at most 5. */
export const NAMES_MAX_VALUE = 5;
const MAX_PARTS = 24;

const SIGNATURE: readonly ComponentParameter[] = [
  {
    name: "values", meaning: "the numbers, one to three, each a point named several ways", type: "rows", required: true, allowed: { min_rows: 1, max_rows: 3 }, access: "hidden",
    rows: { fields: [
      { name: "value", meaning: `the number, 0 to ${NAMES_MAX_VALUE}`, type: "exact", required: true, allowed: { min: 0, max: NAMES_MAX_VALUE }, access: "adjustable" },
      { name: "unit", meaning: "the unit the number is written on: the program's, from the number as written (6/8 on eighths, 0.75 on hundredths)", type: "choice", required: false, default: "1", allowed: { choices: NUMBER_LINE_UNITS }, access: "hidden", program: true },
      { name: "label", meaning: "what the point stands for, written over it; the program writes the number's names, so a label that is only a number is not drawn", type: "text", required: false, allowed: { max_length: NUMBER_LINE_LABEL_LENGTH }, access: "hidden" },
    ] },
  },
  {
    name: "lines", meaning: "lines drawn one under another, the same length, each whole cut into its parts (halves, quarters, eighths); none: one line in the first number's unit", type: "rows", required: false, allowed: { min_rows: 1, max_rows: 3 }, access: "hidden",
    rows: { fields: [
      { name: "parts", meaning: `how many parts each whole is cut into on this line, 1 to ${MAX_PARTS}`, type: "integer", required: true, allowed: { min: 1, max: MAX_PARTS }, access: "adjustable" },
    ] },
  },
  { name: "as_lowest", meaning: "the fraction in lowest terms written too (6/8 = 3/4)", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "as_decimal", meaning: "the decimal written too (0.75; one that does not end as ≈ 0.333)", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "as_percent", meaning: "the percent written too (75%)", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "mixed", meaning: "a fraction past 1 written as a mixed number too (7/4 = 1 3/4)", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "reveal", meaning: "every name written; off, each name but the one the lesson wrote is ? (the points are still drawn)", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the line's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
];

type ValueRow = { name: string; value?: unknown; unit?: unknown; label?: unknown };
type LineRow = { name: string; parts?: unknown };
const valueRows = (args: JsonObject): ValueRow[] => (Array.isArray(args.values) ? args.values : []) as ValueRow[];
const lineRows = (args: JsonObject): LineRow[] => (Array.isArray(args.lines) ? args.lines : []) as LineRow[];
// A label that is only a number is not drawn (owner 2026-12-09, as fraction strips' amendment 1).
const labelOf = pointNameOf;
const partsOf = (row: LineRow) => Math.max(1, Math.min(MAX_PARTS, Math.round(Number(row.parts) || 1)));

interface NamedValue { value: Exact; unit: Unit; label?: string }
const valuesOf = (args: JsonObject): NamedValue[] => valueRows(args).map((row) => {
  const unit = unitOf(row.unit);
  const label = labelOf(row.label);
  return { value: exactOf(row.value, unit), unit, ...(label ? { label } : {}) };
});

/** The number as the lesson wrote it: on its unit (6/8 on eighths, 0.75 on hundredths). */
const written = (each: NamedValue) => writeNumber(each.value, each.unit, false);

/** The value's fraction on a line cut into `parts`, when it is a whole number of them (1/2 on eighths: 4/8). */
export function onLine(value: Exact, parts: number): string | undefined {
  if (parts % value.d !== 0) return undefined;
  return fractionText(value, false, parts);
}

/** Every name a value has, the written one first (§7): each a card text and a facts text. */
export function namesOf(each: NamedValue, args: JsonObject): Array<{ name: string; card: string; fact: string }> {
  const names = [{ name: "written", card: written(each), fact: written(each) }];
  const add = (name: string, card: string, fact = card) => { if (!names.some((other) => other.card === card)) names.push({ name, card, fact }); };
  if (args.as_lowest === true) add("lowest", fractionText(each.value));
  if (args.as_decimal === true) { const decimal = decimalName(each.value); add("decimal", decimal.card, decimal.fact); }
  if (args.as_percent === true) { const percent = percentName(each.value); add("percent", percent.card, percent.fact); }
  if (args.mixed === true && each.value.d > 1 && Math.abs(each.value.n) > each.value.d) add("mixed", fractionText(each.value, true, each.unit.kind === "fraction" ? each.unit.denominator : undefined));
  return names;
}

/** How many names a value can have with these switches: the rows its names keep (§8). */
const nameCount = (args: JsonObject) => 1 + ["as_lowest", "as_decimal", "as_percent", "mixed"].filter((name) => args[name] === true).length;

/** The line's frame: 0 to the whole number past the greatest value (at least 1), ticks in the first value's unit. */
function planNamesFrame(values: readonly NamedValue[], atLeast = 1): LineFrame {
  const max = Math.max(atLeast, 1, ...values.map((each) => Math.ceil(valueOf(each.value) - 1e-9)));
  const unit = values[0]?.unit ?? unitOf("1");
  if (unit.kind === "fraction") return { range: { min: 0, max }, ticks: { step: 1, subdivisions: unit.denominator, labels: "all", format: "fraction" } };
  if (unit.kind === "decimal" && unit.places === 1) return { range: { min: 0, max }, ticks: { step: 1, subdivisions: 10, labels: "all", format: "decimal" } };
  if (unit.kind === "decimal") return { range: { min: 0, max }, ticks: max * 100 <= 240 ? { step: 0.1, subdivisions: 10, labels: "all", format: "decimal" } : { step: 1, subdivisions: 10, labels: "all", format: "decimal" } };
  return { range: { min: 0, max }, ticks: { step: 1, subdivisions: 1, labels: "all", format: "integer" } };
}

/** The frame: kept while it reaches every value the lesson set, else widened to the next whole number, recorded once. */
function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const values = valuesOf(lesson ?? args);
  const planned = planNamesFrame(values);
  if (!previous) return { frame: planned as unknown as JsonObject, records: [] };
  const frame = previous as unknown as LineFrame;
  if (values.every((each) => valueOf(each.value) <= frame.range.max + 1e-9)) return { frame: previous, records: [] };
  const widened = planNamesFrame(values, frame.range.max);
  return { frame: widened as unknown as JsonObject, records: [{ field: "range", from: structuredClone(previous), to: widened as unknown as JsonObject, reason: "a number the lesson set lies past the line's end" }] };
}

function limits(args: JsonObject, frameJson: JsonObject, address: ParameterAddress) {
  const frame = frameJson as unknown as LineFrame;
  if (address.parameter.name === "reveal") return { type: "boolean" as const };
  if (address.row?.field.name === "value") {
    const row = valueRows(args).find((candidate) => candidate.name === address.row!.name);
    return unitLimits(frame, unitOf(row?.unit), 0, frame.range.max);
  }
  if (address.row?.field.name === "parts") return { type: "integer" as const, min: 1, max: MAX_PARTS };
  return undefined;
}

function valid(args: JsonObject): true | { reason: string } {
  for (const [index, row] of valueRows(args).entries()) {
    const problem = unitProblem(row.value, unitOf(row.unit), `number ${index + 1}`);
    if (problem) return { reason: problem };
  }
  return true;
}

/** A line cut into `parts` over the frame's range, its points named by their fraction on it ("?" with `reveal` off). */
function partsLine(frame: LineFrame, parts: number, values: readonly NamedValue[], reveal: boolean): JsonObject {
  return {
    range: { ...frame.range },
    ticks: { step: 1, subdivisions: parts, labels: "all", format: parts === 1 ? "integer" : "fraction" },
    points: values.map((each, index) => {
      const name = onLine(each.value, parts);
      return { as: `v${index + 1}`, value: cardValue(each.value), ...(name ? { label: reveal ? name : "?" } : {}) } as JsonObject;
    }),
  };
}

/**
 * The picture: the first line with each point's names stacked over it, the other lines under it (`view.rows`, the
 * same window), a dashed line through each number across them, and the room kept (§8). With `reveal` off every name
 * but the written one is "?", and so is the tick under each number on the other lines.
 */
export function deriveNames(args: JsonObject, frameJson: JsonObject): JsonObject {
  const own = frameJson as unknown as LineFrame;
  const values = valuesOf(args);
  const reveal = args.reveal !== false;
  const lines = lineRows(args).map(partsOf);
  // With lines, the first is the main line, cut into its parts; without, the line counts in the first number's unit.
  const frame: LineFrame = lines.length ? { range: own.range, ticks: { step: 1, subdivisions: lines[0]!, labels: "all", format: lines[0] === 1 ? "integer" : "fraction" } } : own;
  const points: NumberLinePoint[] = values.flatMap((each, index) => {
    const names = namesOf(each, args).map((name, place) => (place === 0 || reveal ? name.card : "?"));
    const first = lines.length ? onLine(each.value, lines[0]!) : undefined;
    // On a line cut into parts, the written name is the line's fraction when that differs (0.75 on quarters: 3/4).
    const shown = first && first !== names[0] && !names.includes(first) ? [...names, reveal ? first : "?"] : names;
    const label = each.label ? [each.label] : [];
    return [...label, ...shown].map((text, place): NumberLinePoint => ({ as: place === 0 ? `v${index + 1}` : `v${index + 1}_${place}`, value: cardValue(each.value), label: text }));
  });
  const line: JsonObject = {
    ...(typeof args.title === "string" ? { title: args.title } : {}),
    range: { ...frame.range }, ticks: { ...frame.ticks },
    points: points as unknown as JsonObject[],
  };
  const perValue = nameCount(args) + (lines.length ? 1 : 0) + (values.some((each) => each.label) ? 1 : 0);
  const rows = lines.slice(1).map((parts) => partsLine(own, parts, values, reveal));
  const view: JsonObject = {
    // A line's parts move under the learner: two tick rows as tall as fractions, whatever the parts (§8).
    reserve: { tick_rows: 2, name_rows: perValue * values.length, ...(lines.length ? { fraction_rows: true } : {}) },
    // Whether a line can zoom follows its parts, which the learner changes: a card with lines never zooms (§8).
    ...(lines.length ? { no_zoom: true } : {}),
    ...(rows.length ? {
      rows, rows_follow: true, guides: values.map((each) => valueOf(each.value)),
      row_reserve: { tick_rows: 2, name_rows: values.length, fraction_rows: true },
      ...(!reveal ? { row_hidden: values.map((each) => valueOf(each.value)) } : {}),
    } : {}),
  };
  return { line, view, caption: "\u00a0" };
}

function facts(args: JsonObject): ComponentFact[] {
  const values = valuesOf(args);
  const lines = lineRows(args).map(partsOf);
  return values.flatMap((each, index): ComponentFact[] => {
    const n = index + 1;
    const lowest = fractionText(each.value);
    const decimal = decimalName(each.value).fact;
    const percent = percentName(each.value).fact;
    return [
      { name: `value_${n}`, value: valueOf(each.value), text: written(each), meaning: `number ${n}${each.label ? ` (${each.label})` : ""} as the lesson wrote it` },
      ...lines.map((parts, line): ComponentFact => {
        const name = onLine(each.value, parts);
        return { name: `value_${n}_line_${line + 1}`, value: name ?? null, text: name ?? "", meaning: name ? `number ${n} on line ${line + 1}, each whole cut into ${parts}` : `number ${n} is not on a tick of line ${line + 1} (each whole cut into ${parts}): it lies between two` };
      }),
      { name: `value_${n}_lowest`, value: lowest, text: lowest, meaning: `number ${n} as a fraction in lowest terms` },
      { name: `value_${n}_decimal`, value: decimal, text: decimal, meaning: `number ${n} as a decimal (… where it does not end)` },
      { name: `value_${n}_percent`, value: percent, text: percent, meaning: `number ${n} as a percent` },
      ...(each.value.d > 1 && Math.abs(each.value.n) > each.value.d ? [{ name: `value_${n}_mixed`, value: fractionText(each.value, true, each.unit.kind === "fraction" ? each.unit.denominator : undefined), text: fractionText(each.value, true, each.unit.kind === "fraction" ? each.unit.denominator : undefined), meaning: `number ${n} as a mixed number` } as ComponentFact] : []),
    ];
  });
}

export const NUMBER_LINE_NAMES_COMPONENT: ComponentDefinition = {
  id: NUMBER_LINE_NAMES_COMPONENT_ID,
  major: 1,
  feature: NUMBER_LINE_NAMES_COMPONENT_FEATURE,
  plugin: { id: "math", version: NUMBER_LINE_COMPONENTS_PLUGIN_VERSION },
  meaning: "one to three numbers, each a point named several ways on lines cut into different parts; the program works out each fraction, lowest terms, the decimal and the percent",
  signature: SIGNATURE,
  labels: { values: "这些数", "values.*": "第 {n} 个数", lines: "这几条线", "lines.*": "第 {n} 条线：分几份", reveal: "写出答案" },
  valid,
  settle,
  limits,
  derive: deriveNames,
  // A label that is only a number names neither the point nor its control (owner 2026-12-09): Number {n}.
  labelHolds: (args, _frame, parameter, index) => parameter !== "values" || pointNameOf(valueRows(args)[index]?.label) !== undefined,
  written: {
    read: (args, fail, at) => readRowNumbers(args, "values", "value", fail, at),
    text: addressText,
  },
  facts,
};

