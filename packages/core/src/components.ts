/**
 * Component calls (decision 0032): the static list of first-party components, the checks of a call against its
 * signature, parameter addresses, and how a `set` changes a card (P7). The reducer and the web runtime both use
 * these, so a lesson's change and a learner's control go through one entry.
 */
import type { ComponentAnswer, ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, ParameterLimits, SettleRecord } from "./component-types.js";
import { checkNumericAnswer, parseNumericAnswer, type NumericAnswerCheck } from "./numeric-answer.js";
import { belongsToChoice, belongsToValues, requiredWhenText, requiredWhenValues } from "./component-types.js";
import type { JsonObject } from "./types.js";
import { BAR_CHART_COMPONENT } from "../../plugin-shared/src/bar-chart-component.js";
import { LINE_GRAPH_COMPONENT } from "../../plugin-shared/src/line-graph-component.js";
import { PICTURE_GRAPH_COMPONENT } from "../../plugin-shared/src/picture-graph-component.js";
import { DOT_PLOT_COMPONENT } from "../../plugin-shared/src/dot-plot-component.js";
import { SCATTER_PLOT_COMPONENT } from "../../plugin-shared/src/scatter-plot-component.js";
import { NUMBER_LINE_SOLUTION_COMPONENT } from "../../plugin-math/src/number-line-solution-component.js";
import { TEN_FRAME_COMPONENT } from "../../plugin-math/src/ten-frame-component.js";
import { PART_WHOLE_COMPONENT } from "../../plugin-math/src/part-whole-component.js";
import { COMPARE_BARS_COMPONENT } from "../../plugin-math/src/compare-bars-component.js";
import { UNIT_BARS_COMPONENT } from "../../plugin-math/src/unit-bars-component.js";
import { RATIO_TABLE_COMPONENT } from "../../plugin-math/src/ratio-table-component.js";
import { EQUAL_GROUPS_COMPONENT } from "../../plugin-math/src/equal-groups-component.js";
import { SHARE_COMPONENT } from "../../plugin-math/src/share-component.js";
import { FRACTION_PARTS_COMPONENT } from "../../plugin-math/src/fraction-parts-component.js";
import { FRACTION_STRIPS_COMPONENT } from "../../plugin-math/src/fraction-strips-component.js";
import { HUNDRED_GRID_COMPONENT } from "../../plugin-math/src/hundred-grid-component.js";
import { NUMBER_LINE_STEPS_COMPONENT } from "../../plugin-math/src/number-line-steps-component.js";
import { NUMBER_LINE_SKIPS_COMPONENT } from "../../plugin-math/src/number-line-skips-component.js";
import { NUMBER_LINE_POINTS_COMPONENT } from "../../plugin-math/src/number-line-points-component.js";
import { NUMBER_LINE_NAMES_COMPONENT } from "../../plugin-math/src/number-line-names-component.js";
import { CLOCK_COMPONENT } from "../../plugin-math/src/clock-component.js";
import { SCALE_READING_COMPONENT } from "../../plugin-math/src/scale-reading-component.js";
import { TIME_LINE_COMPONENT } from "../../plugin-math/src/time-line-component.js";
import { COINS_COMPONENT } from "../../plugin-math/src/coins-component.js";
import { RULER_COMPONENT } from "../../plugin-math/src/ruler-component.js";
import { PROTRACTOR_COMPONENT } from "../../plugin-math/src/protractor-component.js";
import { AREA_MODEL_COMPONENT } from "../../plugin-math/src/area-model-component.js";
import { ALGEBRA_TILES_COMPONENT } from "../../plugin-math/src/algebra-tiles-component.js";
import { FRACTION_PRODUCT_COMPONENT } from "../../plugin-math/src/fraction-product-component.js";
import { BALANCE_COMPONENT } from "../../plugin-math/src/balance-component.js";
import { CHANCE_COMPONENT } from "../../plugin-math/src/chance-component.js";
import { SAMPLE_SPACE_COMPONENT } from "../../plugin-math/src/sample-space-component.js";
import { VENN_COMPONENT } from "../../plugin-math/src/venn-component.js";
import { TWO_WAY_COMPONENT } from "../../plugin-math/src/two-way-component.js";

export type { ComponentAnswer, ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, ParameterLimits, SettleRecord } from "./component-types.js";
export { belongsToChoice, belongsToValues, requiredWhenText, requiredWhenValues } from "./component-types.js";

export const COMPONENT_KIND = "component";
export const SET_ACTION_OP = "lesson.parameter.set";

/** Every first-party component (decision 0032 §1; within 0013 §3: shipped with OLL, no dynamic registration). */
export const FIRST_PARTY_COMPONENTS: readonly ComponentDefinition[] = Object.freeze([
  BAR_CHART_COMPONENT, NUMBER_LINE_SOLUTION_COMPONENT,
  // The data-chart family (decision 0034).
  LINE_GRAPH_COMPONENT, PICTURE_GRAPH_COMPONENT, DOT_PLOT_COMPONENT, SCATTER_PLOT_COMPONENT,
  // Counters and groups (decision 0035).
  TEN_FRAME_COMPONENT, PART_WHOLE_COMPONENT, EQUAL_GROUPS_COMPONENT, SHARE_COMPONENT,
  // Tape diagrams, bar models and ratio tables (decision 0036): after every earlier component.
  COMPARE_BARS_COMPONENT, UNIT_BARS_COMPONENT, RATIO_TABLE_COMPONENT,
  // Fraction models (decision 0037): after every earlier component.
  FRACTION_PARTS_COMPONENT, FRACTION_STRIPS_COMPONENT, HUNDRED_GRID_COMPONENT,
  // The number line family (decision 0039): after every earlier component.
  NUMBER_LINE_STEPS_COMPONENT, NUMBER_LINE_SKIPS_COMPONENT, NUMBER_LINE_POINTS_COMPONENT, NUMBER_LINE_NAMES_COMPONENT,
  // Clocks, time lines and coins (decision 0040): after every earlier component.
  CLOCK_COMPONENT, TIME_LINE_COMPONENT, COINS_COMPONENT,
  // Measuring tools (decision 0041): after every earlier component.
  RULER_COMPONENT,
  SCALE_READING_COMPONENT,
  PROTRACTOR_COMPONENT,
  // Algebra and area (decision 0042): after every earlier component.
  AREA_MODEL_COMPONENT,
  ALGEBRA_TILES_COMPONENT,
  FRACTION_PRODUCT_COMPONENT,
  BALANCE_COMPONENT,
  CHANCE_COMPONENT,
  SAMPLE_SPACE_COMPONENT,
  VENN_COMPONENT,
  TWO_WAY_COMPONENT,
]);

const ROW_NAME = /^[a-z][a-z0-9_]{0,15}$/;
const COMPONENT_REFERENCE = /^([a-z][a-z0-9_]*\/[a-z][a-z0-9_]*)@([1-9][0-9]*)$/;

type Fail = (path: string, message: string) => never;

export class ComponentError extends Error {
  constructor(readonly path: string, message: string) { super(message); this.name = "ComponentError"; }
}
const throwing: Fail = (path, message) => { throw new ComponentError(path, message); };

/** `shared/bar_chart@1` to its definition. */
export function componentDefinition(reference: unknown, path = "component", fail: Fail = throwing, components: readonly ComponentDefinition[] = FIRST_PARTY_COMPONENTS): ComponentDefinition {
  const match = typeof reference === "string" ? COMPONENT_REFERENCE.exec(reference) : null;
  if (!match) fail(path, "A component is named as <plugin>/<name>@<major>, such as shared/bar_chart@1");
  const definition = components.find((candidate) => candidate.id === match[1] && candidate.major === Number(match[2]));
  if (!definition) fail(path, `Unknown component '${String(reference)}'; known: ${components.map((candidate) => `${candidate.id}@${candidate.major}`).join(", ")}`);
  return definition;
}

/** A component's signature as JSON, for Coach's request text and Studio (decision 0032 §1: the one source). */
export function componentSignature(definition: ComponentDefinition): JsonObject {
  return {
    component: `${definition.id}@${definition.major}`,
    meaning: definition.meaning,
    parameters: structuredClone(definition.signature) as unknown as JsonObject[],
  };
}

function checkValue(parameter: ComponentParameter, value: unknown, path: string, fail: Fail): void {
  const allowed = parameter.allowed ?? {};
  switch (parameter.type) {
    case "number":
    case "integer": {
      if (typeof value !== "number" || !Number.isFinite(value)) fail(path, `'${parameter.name}' is a finite number`);
      if (parameter.type === "integer" && !Number.isInteger(value)) fail(path, `'${parameter.name}' is a whole number`);
      if (allowed.min !== undefined && value < allowed.min) fail(path, `'${parameter.name}' is at least ${allowed.min}`);
      if (allowed.max !== undefined && value > allowed.max) fail(path, `'${parameter.name}' is at most ${allowed.max}`);
      if (allowed.values !== undefined && !allowed.values.includes(value as number)) fail(path, `'${parameter.name}' is one of ${allowed.values.join(", ")}`);
      return;
    }
    case "exact":
      // As the model writes it (text, read by the component), or as the card holds it once read (a number).
      if (typeof value === "string" ? !value.trim() || value.length > 32 : typeof value !== "number" || !Number.isFinite(value)) {
        fail(path, `'${parameter.name}' is a number written as text, as the question writes it (3, −2, 0.75, 3/4, 1 3/4)`);
      }
      // Its span is checked on the number it reads as (the arguments are checked again once read).
      if (typeof value === "number" && allowed.min !== undefined && value < allowed.min) fail(path, `'${parameter.name}' is at least ${allowed.min}`);
      if (typeof value === "number" && allowed.max !== undefined && value > allowed.max) fail(path, `'${parameter.name}' is at most ${allowed.max}`);
      return;
    case "boolean":
      if (typeof value !== "boolean") fail(path, `'${parameter.name}' is true or false`);
      return;
    case "choice":
      if (typeof value !== "string" || !(allowed.choices ?? []).includes(value)) fail(path, `'${parameter.name}' is one of ${(allowed.choices ?? []).join(", ")}`);
      return;
    case "text":
      if (typeof value !== "string") fail(path, `'${parameter.name}' is text`);
      // The length first: spaces past it are refused for their length, as letters are (owner 2026-12-12).
      if (allowed.max_length !== undefined && (value as string).length > allowed.max_length) fail(path, `'${parameter.name}' is at most ${allowed.max_length} characters`);
      if (!(value as string).trim()) fail(path, `'${parameter.name}' is text`);
      return;
    case "rows":
      fail(path, `'${parameter.name}' is a list of rows`);
  }
}

function checkRows(parameter: ComponentParameter, value: unknown, path: string, fail: Fail, omitted?: SettleRecord[]): JsonObject[] {
  const allowed = parameter.allowed ?? {};
  if (!Array.isArray(value)) fail(path, `'${parameter.name}' is a list of rows`);
  const min = allowed.min_rows ?? 1, max = allowed.max_rows ?? Infinity;
  if (value.length < min || value.length > max) fail(path, `'${parameter.name}' has ${min} to ${max} rows`);
  const fields = parameter.rows?.fields ?? [];
  // A row without a name is named by its place (r1, r2 …), unless that name is another row's own (owner 2026-12-06).
  const given = new Set<string>();
  value.forEach((row, index) => {
    if (row && typeof row === "object" && !Array.isArray(row) && row.name !== undefined) {
      if (typeof row.name !== "string" || !ROW_NAME.test(row.name)) fail(`${path}/${index}/name`, "A row's name is short lower-case ASCII, such as r1");
      if (given.has(row.name)) fail(`${path}/${index}/name`, `Row name '${row.name}' is used twice`);
      given.add(row.name);
    }
  });
  return value.map((written, index) => {
    const rowPath = `${path}/${index}`;
    let row = written;
    if (!row || typeof row !== "object" || Array.isArray(row)) fail(rowPath, "A row is an object");
    for (const key of Object.keys(row)) {
      if (key !== "name" && !fields.some((field) => field.name === key)) fail(`${rowPath}/${key}`, `A row of '${parameter.name}' has no '${key}'`);
    }
    for (const field of fields) {
      if (!field.required && isEmptyText(field, row[field.name])) {
        omitted?.push(omission(`${parameter.name}[${index}].${field.name}`, row[field.name] as string));
        row = withoutKey(row, field.name);
      }
      if (row[field.name] === undefined) {
        if (field.required) fail(`${rowPath}/${field.name}`, `Each row of '${parameter.name}' has '${field.name}'`);
        continue;
      }
      checkValue(field, row[field.name], `${rowPath}/${field.name}`, fail);
    }
    let name = row.name as string | undefined;
    if (name === undefined) {
      name = `r${index + 1}`;
      if (given.has(name)) fail(`${rowPath}/name`, `Row ${index + 1} has no name, and 'r${index + 1}' is another row's: name every row`);
    }
    const kept = row;
    return { name, ...Object.fromEntries(fields.filter((field) => kept[field.name] !== undefined).map((field) => [field.name, structuredClone(kept[field.name])])) };
  });
}

/**
 * An optional text written empty or as spaces only: read as left out (owner 2026-12-12, after the 2B-7a schema probe).
 * Spaces longer than the declared length are not: the length limit stays strict for every text (owner 2026-12-12).
 */
function isEmptyText(parameter: ComponentParameter, value: unknown): boolean {
  if (parameter.type !== "text" || typeof value !== "string" || value.trim()) return false;
  const limit = parameter.allowed?.max_length;
  return limit === undefined || value.length <= limit;
}

/** The record of an empty optional text read as left out: observability only; the card is the one without it. */
function omission(field: string, written: string): SettleRecord {
  return { field, from: { value: written }, to: {}, reason: "an empty optional text is read as left out" };
}

function withoutKey(row: JsonObject, key: string): JsonObject {
  const { [key]: _dropped, ...rest } = row;
  return rest;
}

/**
 * Whether a parameter applies to these arguments: always, unless it is required only when a choice has a value
 * (`required_when`, decision 0035 §2) and the choice (as written, else its default) has another.
 */
export function parameterApplies(definition: ComponentDefinition, args: JsonObject, parameter: ComponentParameter): boolean {
  const name = belongsToChoice(parameter);
  if (!name) return true;
  const choice = definition.signature.find((candidate) => candidate.name === name);
  return belongsToValues(parameter)!.includes(String(args[name] ?? choice?.default));
}

/** Whether a parameter must be written with these arguments: `required`, or `required_when` its choice has one of the values. */
function parameterRequiredNow(definition: ComponentDefinition, args: JsonObject, parameter: ComponentParameter): boolean {
  if (parameter.required) return true;
  const when = parameter.required_when;
  if (!when) return false;
  const choice = definition.signature.find((candidate) => candidate.name === when.parameter);
  return requiredWhenValues(when).includes(String(args[when.parameter] ?? choice?.default));
}

/** "'left_thing' is written only when question is compare_named". */
export function writtenOnlyWhenText(parameter: ComponentParameter): string {
  return `'${parameter.name}' is written only when ${belongsToChoice(parameter)} is ${belongsToValues(parameter)!.join(" or ")}`;
}

/**
 * A call's arguments checked against the signature (decision 0032 §2): every required parameter written, each of
 * its type and allowed values, no unknown one, and the component's own rule. A parameter required only when a choice
 * has a value (decision 0035 §2) is required then and refused otherwise: a call that writes the other set's fields is
 * refused, never quietly ignored. Returns the arguments with each row named; nothing else is filled in.
 */
export function checkComponentArgs(definition: ComponentDefinition, args: unknown, path: string, fail: Fail = throwing, omitted?: SettleRecord[], options: ComponentCallOptions = {}): JsonObject {
  if (!args || typeof args !== "object" || Array.isArray(args)) fail(path, "The arguments are an object");
  let record = args as JsonObject;
  // An optional text written empty is read as left out, with a record (owner 2026-12-12): before the `required_when`
  // checks, so an empty text of another set is not refused either. A required text (or one its set requires) stays strict.
  for (const parameter of definition.signature) {
    if (parameter.required || !isEmptyText(parameter, record[parameter.name])) continue;
    if (parameterRequiredNow(definition, record, parameter)) continue;
    omitted?.push(omission(parameter.name, record[parameter.name] as string));
    record = withoutKey(record, parameter.name);
  }
  for (const key of Object.keys(record)) {
    if (!definition.signature.some((parameter) => parameter.name === key)) {
      fail(`${path}/${key}`, `${definition.id}@${definition.major} has no parameter '${key}'; its parameters: ${definition.signature.map((parameter) => parameter.name).join(", ")}`);
    }
  }
  const checked: JsonObject = {};
  for (const parameter of definition.signature) {
    const value = record[parameter.name];
    const when = parameter.required_when;
    if (when || parameter.optional_when) {
      if (value === undefined && when && parameterRequiredNow(definition, record, parameter)) fail(`${path}/${parameter.name}`, `'${parameter.name}' is required when ${when.parameter} is ${requiredWhenText(when)}: ${parameter.meaning}`);
      if (value !== undefined && !parameterApplies(definition, record, parameter)) fail(`${path}/${parameter.name}`, writtenOnlyWhenText(parameter));
    }
    if (value === undefined) {
      if (parameter.required) fail(`${path}/${parameter.name}`, `'${parameter.name}' is required: ${parameter.meaning}`);
      continue;
    }
    if (parameter.type === "rows") checked[parameter.name] = checkRows(parameter, value, `${path}/${parameter.name}`, fail, omitted);
    else { checkValue(parameter, value, `${path}/${parameter.name}`, fail); checked[parameter.name] = structuredClone(value); }
  }
  for (const parameter of definition.signature) {
    const rule = parameter.at_least_one;
    if (!rule || !rule.values.includes(String(checked[parameter.name]))) continue;
    const counts = rule.parameters.map((name) => Number(checked[name] ?? definition.signature.find((each) => each.name === name)?.default ?? 0));
    if (counts.every((count) => !(count >= 1))) fail(path, `'${parameter.name}' is ${String(checked[parameter.name])}: ${rule.parameters.join(" or ")} is 1 or more`);
  }
  // An optional parameter these arguments need (decision 0043 §20): refused by its name, as a required one is. A recorded
  // call played back (written before it was required) reads it as the value it was drawn with, when the need names one.
  for (const need of definition.required?.(checked) ?? []) {
    if (checked[need.parameter] !== undefined) continue;
    if (options.recorded && need.recorded !== undefined) { checked[need.parameter] = structuredClone(need.recorded); continue; }
    const parameter = definition.signature.find((each) => each.name === need.parameter);
    fail(`${path}/${need.parameter}`, `'${need.parameter}' is required here: ${need.reason}${parameter ? `; ${parameter.meaning}` : ""}`);
  }
  const verdict = definition.valid(checked);
  if (verdict !== true) fail(path, verdict.reason);
  return checked;
}

/** The address `shown` or `rows.r2.value` in these arguments, if the parameter is adjustable (decision 0032 §3). */
export function parameterAddress(definition: ComponentParameter[] | readonly ComponentParameter[], args: JsonObject, path: string, at = "target", fail: Fail = throwing): ParameterAddress {
  const parts = path.split(".");
  const parameter = definition.find((candidate) => candidate.name === parts[0]);
  if (!parameter) fail(at, `No parameter '${parts[0]}'`);
  if (parameter.type === "rows") {
    if (parts.length !== 3) fail(at, `A row's field is addressed as ${parameter.name}.<row name>.<field>`);
    const [, name, fieldName] = parts as [string, string, string];
    if (!(args[parameter.name] as JsonObject[] | undefined)?.some((row) => row.name === name)) fail(at, `No row '${name}' in '${parameter.name}'`);
    const field = parameter.rows?.fields.find((candidate) => candidate.name === fieldName);
    if (!field) fail(at, `A row of '${parameter.name}' has no '${fieldName}'`);
    if (field.access !== "adjustable") fail(at, `A row's '${fieldName}' is fixed once the component is called`);
    return { path, parameter, row: { name, field } };
  }
  if (parts.length !== 1) fail(at, `'${parameter.name}' is addressed by its name alone`);
  if (parameter.access !== "adjustable") fail(at, `'${parameter.name}' is fixed once the component is called`);
  return { path, parameter };
}

/**
 * The feature of a parameter (or a row's field) added after its component (`since`), named after the component's
 * own: `plugin:shared/bar-chart@1` and `show_table` give `plugin:shared/bar-chart-show-table@1`. Undefined for a
 * parameter as old as its component.
 */
export function componentParameterFeature(definition: ComponentDefinition, parameter: ComponentParameter, field?: ComponentParameter): string | undefined {
  const since = field?.since ?? parameter.since;
  if (since === undefined) return undefined;
  const match = /^plugin:([a-z][a-z0-9-]*)\/([a-z0-9][a-z0-9-]*)@([1-9][0-9]*)$/.exec(definition.feature);
  if (!match) throw new ComponentError("feature", `A component's feature is plugin:<plugin>/<name>@<major>, not '${definition.feature}'`);
  const name = [parameter.name, ...(field?.since !== undefined ? [field.name] : [])].join("-").replace(/_/g, "-");
  return `plugin:${match[1]}/${match[2]}-${name}@${match[3]}`;
}

/** A component's features with the plugin version that introduced each: its own, and one per later parameter. */
export function componentFeatures(definition: ComponentDefinition): Record<string, string> {
  const features: Record<string, string> = { [definition.feature]: definition.plugin.version };
  for (const parameter of definition.signature) {
    const own = componentParameterFeature(definition, parameter);
    if (own) features[own] = parameter.since!;
    for (const field of parameter.rows?.fields ?? []) {
      const feature = field.since !== undefined ? componentParameterFeature(definition, parameter, field) : undefined;
      if (feature) features[feature] = field.since!;
    }
  }
  return features;
}

/**
 * The later parameters' features a lesson uses on one card: those its call writes (`args`), or the one a `set`
 * names (`path`, as `show_table` or `rows.r2.x`). Unknown names give none; the validator refuses them.
 */
export function componentParameterUses(definition: ComponentDefinition, use: { args?: unknown; path?: string }): string[] {
  const used = new Set<string>();
  const add = (parameter: ComponentParameter | undefined, field?: ComponentParameter) => {
    if (!parameter) return;
    const feature = componentParameterFeature(definition, parameter, field?.since !== undefined ? field : undefined);
    if (feature) used.add(feature);
  };
  const args = use.args && typeof use.args === "object" && !Array.isArray(use.args) ? use.args as JsonObject : undefined;
  for (const parameter of args ? definition.signature : []) {
    const value = args![parameter.name];
    if (value === undefined) continue;
    add(parameter);
    if (parameter.type === "rows" && Array.isArray(value)) {
      for (const field of parameter.rows?.fields ?? []) {
        if (value.some((row) => row && typeof row === "object" && (row as JsonObject)[field.name] !== undefined)) add(parameter, field);
      }
    }
  }
  if (use.path !== undefined) {
    const [name, , fieldName] = use.path.split(".");
    const parameter = definition.signature.find((candidate) => candidate.name === name);
    add(parameter, fieldName === undefined ? undefined : parameter?.rows?.fields.find((candidate) => candidate.name === fieldName));
  }
  return [...used];
}

/** The arguments with one parameter set. */
export function withParameter(args: JsonObject, address: ParameterAddress, value: unknown): JsonObject {
  const next = structuredClone(args);
  if (address.row) {
    const row = (next[address.parameter.name] as JsonObject[]).find((candidate) => candidate.name === address.row!.name)!;
    row[address.row.field.name] = structuredClone(value);
  } else next[address.parameter.name] = structuredClone(value);
  return next;
}

/** A parameter's current value. */
export function parameterValue(args: JsonObject, address: ParameterAddress): unknown {
  if (!address.row) return args[address.parameter.name];
  return (args[address.parameter.name] as JsonObject[]).find((row) => row.name === address.row!.name)?.[address.row.field.name];
}

/** Every adjustable address of these arguments, in signature order (the controls a card offers). */
export function adjustableAddresses(definition: ComponentDefinition, args: JsonObject): ParameterAddress[] {
  const addresses: ParameterAddress[] = [];
  for (const parameter of definition.signature) {
    if (parameter.type === "rows") {
      for (const row of (args[parameter.name] as JsonObject[] | undefined) ?? []) {
        for (const field of parameter.rows?.fields ?? []) {
          if (field.access === "adjustable") addresses.push({ path: `${parameter.name}.${row.name}.${field.name}`, parameter, row: { name: String(row.name), field } });
        }
      }
    } else if (parameter.access === "adjustable") addresses.push({ path: parameter.name, parameter });
  }
  return addresses;
}

/** The definition's dependent values settled after a change of `changed` (undefined at a call); as given when it has none. */
function dependentsOf(definition: ComponentDefinition, args: JsonObject, changed: string | undefined, previous?: JsonObject): { args: JsonObject; records: SettleRecord[] } {
  return definition.dependents?.(args, changed, previous) ?? { args, records: [] };
}

/** A component card as the board holds it: the call, its frame and picture, and what P7 needs. */
export interface ComponentCardState {
  /** `shared/bar_chart@1`. */
  component: string;
  /** The current arguments, the learner's values included. */
  args: JsonObject;
  frame: JsonObject;
  derived: JsonObject;
  /** The arguments as the lesson last set them. */
  lesson_args: JsonObject;
  /** Addresses the learner moved since the lesson last set them. */
  moved: string[];
  /** What settle changed, oldest first. */
  settled?: SettleRecord[];
  /**
   * A held-back answer is open on the card (decision 0044): the card is fixed (no control or tap changes it), the
   * switches in `hides` are off, and the controls in `masks` write "?" beside their slider. Gone once it is answered.
   */
  answering?: { fact: string; hides: string[]; masks: string[] };
  /**
   * A target on the card is open with a held-back answer after it on the same card (decision 0044 待定 5): the
   * switches that answer turns off are off already, and the learner cannot set them, so the picture never writes the
   * value on the way to the target (the ten frame's "Left 6" a tap before 5, the fraction card's 2/4 on the way to 4/8).
   */
  holding?: string[];
}

/**
 * How a call is checked. `recorded`: a call played back from a lesson's recorded events (decision 0043 §20), never a
 * new one: a parameter a component came to require later is read as the value the call was drawn with, and what only a
 * new card must have (`validNew`) is not asked.
 */
export interface ComponentCallOptions { recorded?: boolean }

/** A card for a call (decision 0032 §2): the arguments checked, the frame planned, the picture derived. */
export function callComponent(content: JsonObject, path = "content", fail: Fail = throwing, components?: readonly ComponentDefinition[], options: ComponentCallOptions = {}): ComponentCardState {
  const definition = componentDefinition(content.component, `${path}/component`, fail, components);
  const omitted: SettleRecord[] = [];
  const checked = checkComponentArgs(definition, content.args, `${path}/args`, fail, omitted, options);
  // Numbers written as text are read by the component (decision 0039 §2).
  const read = definition.written ? checkComponentArgs(definition, definition.written.read(checked, fail, `${path}/args`), `${path}/args`, fail, undefined, options) : checked;
  // A new card only (decision 0043 §20): a call played back from recorded events draws as it was drawn.
  if (!options.recorded) {
    const verdict = definition.validNew?.(read) ?? true;
    if (verdict !== true) fail(`${path}/args`, verdict.reason);
  }
  const followed = dependentsOf(definition, read, undefined);
  const args = followed.args;
  const settled = definition.settle(args, undefined, args);
  const frame = settled.frame, records = [...omitted, ...followed.records, ...settled.records];
  // A bound settled for a value the call writes (decision 0035 §6: more crossed out than there are counters) is
  // recorded as a set's is. The components of decisions 0032 and 0034 record nothing at a call: their cards are as before.
  return {
    component: `${definition.id}@${definition.major}`, args, frame, derived: definition.derive(args, frame), lesson_args: structuredClone(args), moved: [],
    ...(records.length ? { settled: records } : {}),
  };
}

/**
 * The values a card's body computes, for a later section's request (Phase 2B-1, owner decision 4): of the card as
 * the lesson left it (`lesson_args`, never a learner's values) in its own frame. Coach asks with the board as it
 * stands when a section begins, so the facts are that section's starting point; a `set` the section writes changes
 * them. Empty when the component computes nothing.
 */
export function componentCardFacts(card: ComponentCardState, components: readonly ComponentDefinition[] = FIRST_PARTY_COMPONENTS): ComponentFact[] {
  const definition = componentDefinition(card.component, "component", throwing, components);
  return definition.facts?.(card.lesson_args, card.frame) ?? [];
}

/**
 * The arguments with a value in place at an address: a number written as text (`exact`) read by its component, which
 * also sets the unit it was written on (decision 0039 §2); any other value as given.
 */
function withWritten(definition: ComponentDefinition, args: JsonObject, address: ParameterAddress, value: unknown, fail: Fail = throwing, at = "value"): JsonObject {
  const placed = withParameter(args, address, value);
  const exact = (address.row?.field ?? address.parameter).type === "exact";
  if (!exact || typeof value !== "string" || !definition.written) return placed;
  return checkComponentArgs(definition, definition.written.read(placed, fail, at), at, fail);
}

/** A written value as the card would hold it at this address (a text read to its number); undefined when unreadable. */
function heldValue(definition: ComponentDefinition, args: JsonObject, address: ParameterAddress, value: unknown): unknown {
  try { return parameterValue(withWritten(definition, args, address, value), address); } catch { return undefined; }
}

/** What a `set` does to a card (decision 0032 §4): where it starts, where it ends, and which learner values it resets. */
export interface ParameterChange {
  /** The arguments the change starts from: the current ones, or the lesson's last after a reset. */
  start: JsonObject;
  end: JsonObject;
  /** Learner-moved addresses returned to the lesson's last values first. */
  reset: string[];
  card: ComponentCardState;
}

/**
 * The lesson sets a parameter (P7, owner 2026-12-06). It starts from the current values, the learner's included,
 * when the result is valid; otherwise every parameter the learner moved on this card first returns to the lesson's
 * last value, and the change starts there. The lesson's own sequence is checked when it is written, so that result
 * is valid. A prediction (decision 0049) also starts from the lesson's own values: even a valid learner change
 * can give away the answer or change the question.
 */
export function planLessonSet(definition: ComponentDefinition, card: ComponentCardState, path: string, value: unknown, fail: Fail = throwing): ParameterChange {
  const address = parameterAddress(definition.signature, card.args, path, "target", fail);
  if (!parameterApplies(definition, card.args, address.parameter)) fail("target", writtenOnlyWhenText(address.parameter));
  checkValue(address.row?.field ?? address.parameter, value, "value", fail);
  const apply = (args: JsonObject) => dependentsOf(definition, withWritten(definition, args, address, value, fail), path, args);
  // The lesson's own values follow the same bound, so a later reset (P7) never brings back a value the set settled.
  const lessonArgs = apply(card.lesson_args).args;
  let start = card.args;
  let followed = apply(start);
  let reset: string[] = [];
  if (card.moved.length && (definition.withholds?.(lessonArgs) !== undefined || definition.valid(followed.args) !== true)) {
    reset = [...card.moved];
    start = card.lesson_args;
    followed = apply(start);
  }
  const end = followed.args;
  const verdict = definition.valid(end);
  if (verdict !== true) fail("value", verdict.reason);
  const settled = definition.settle(end, card.frame, lessonArgs);
  const frame = settled.frame, records = [...followed.records, ...settled.records];
  return {
    start, end, reset,
    card: {
      ...card, args: end, frame, derived: definition.derive(end, frame), lesson_args: lessonArgs,
      moved: reset.length ? [] : card.moved.filter((moved) => moved !== path),
      ...(records.length || card.settled ? { settled: [...(card.settled ?? []), ...records] } : {}),
    },
  };
}

/** What a control may set this address to now; undefined when the learner cannot change it now. */
export function parameterLimits(definition: ComponentDefinition, card: ComponentCardState, path: string): ParameterLimits | undefined {
  const address = parameterAddress(definition.signature, card.args, path);
  return definition.limits(card.args, card.frame, address);
}

function withinLimits(limits: ParameterLimits, value: unknown, parameter?: ComponentParameter): boolean {
  if (limits.type === "boolean") return typeof value === "boolean";
  if (limits.type === "choice") return typeof value === "string" && limits.choices.includes(value);
  if (typeof value !== "number" || !Number.isFinite(value) || value < limits.min - 1e-9 || value > limits.max + 1e-9) return false;
  // A whole-number parameter stays whole on a control that moves in steps of ten (decision 0035 §4).
  return (limits.type !== "integer" && parameter?.type !== "integer") || Number.isInteger(value);
}

/**
 * Whether the learner's control can set this value now: within its current limits, to a valid combination. A host
 * asks first, so a value its own control should not have sent is left alone rather than failing the lesson.
 */
export function learnerCanSet(definition: ComponentDefinition, card: ComponentCardState, path: string, value: unknown): boolean {
  // A held-back answer is open (decision 0044): nothing changes the picture under it.
  if (card.answering) return false;
  if (card.holding?.includes(path)) return false;
  let address: ParameterAddress;
  try { address = parameterAddress(definition.signature, card.args, path); } catch { return false; }
  if (!parameterApplies(definition, card.args, address.parameter)) return false;
  const limits = definition.limits(card.args, card.frame, address);
  if (!limits || !withinLimits(limits, value, address.row?.field ?? address.parameter)) return false;
  return definition.valid(withParameter(card.args, address, value)) === true;
}

/**
 * The learner sets a parameter by its control (decision 0032 §3): within the control's current limits, to a valid
 * combination. The frame stays as it is (the limits keep the value on it), so nothing rescales under a slider. The
 * lesson's last values stay as they were, for P7.
 */
export function applyLearnerSet(definition: ComponentDefinition, card: ComponentCardState, path: string, value: unknown, fail: Fail = throwing): ComponentCardState {
  const address = parameterAddress(definition.signature, card.args, path, "target", fail);
  if (card.answering) fail("target", `The card holds an answer back: '${path}' cannot change until it is answered`);
  if (card.holding?.includes(path)) fail("target", `A later answer on this card holds '${path}' off until it is answered`);
  const limits = parameterApplies(definition, card.args, address.parameter) ? definition.limits(card.args, card.frame, address) : undefined;
  if (!limits) fail("target", `The learner cannot change '${path}' now`);
  if (!withinLimits(limits, value, address.row?.field ?? address.parameter)) fail("value", `'${path}' cannot be set to ${JSON.stringify(value)} here`);
  // A value past a bound this change lowers is settled to it in the same change (review of #164), recorded as a set's
  // is; it counts as moved by the learner, so the lesson's next set treats it as theirs (P7).
  const { args: end, records } = dependentsOf(definition, withParameter(card.args, address, value), path, card.args);
  const verdict = definition.valid(end);
  if (verdict !== true) fail("value", verdict.reason);
  const moved = [...card.moved];
  for (const each of [path, ...records.map((record) => record.field)]) if (!moved.includes(each)) moved.push(each);
  return {
    ...card, args: end, derived: definition.derive(end, card.frame), moved,
    ...(records.length ? { settled: [...(card.settled ?? []), ...records] } : {}),
  };
}

/**
 * The card as drawn at these arguments, in its own frame: for a lesson's set as it plays, from where it starts to
 * where it ends. The board keeps the card where the set ends; this is only what is shown meanwhile.
 */
export function componentCardAt(card: ComponentCardState, args: JsonObject, components: readonly ComponentDefinition[] = FIRST_PARTY_COMPONENTS): ComponentCardState {
  const definition = componentDefinition(card.component, "component", throwing, components);
  return { ...card, args: structuredClone(args), derived: definition.derive(args, card.frame) };
}

/** Why a practice target cannot be a task (decision 0032 amendment 3): the one check the validator and Coach share. */
export type ComponentTargetRefusal = {
  /**
   * `parameter`: no such adjustable parameter on this card. `type`: the value is not of the parameter's type.
   * `range`: outside what the control can set now. `step`: a number between the control's steps. `invalid`: not a
   * combination the lesson itself could set. `already`: the card already shows it where the task opens.
   */
  code: "parameter" | "type" | "range" | "step" | "invalid" | "already";
  reason: string;
};

function onStep(limits: ParameterLimits, value: number): boolean {
  if (limits.type !== "number" || !(limits.step > 0)) return true;
  if (Math.abs(value - limits.min) < 1e-9 || Math.abs(value - limits.max) < 1e-9) return true;
  const steps = (value - limits.min) / limits.step;
  return Math.abs(steps - Math.round(steps)) < 1e-6;
}

/** A parameter's value as the card shows it: as set, else its default, else the body's rule for an unset one. */
function effectiveValue(definition: ComponentDefinition, args: JsonObject, address: ParameterAddress, frame: JsonObject): unknown {
  const value = parameterValue(args, address);
  if (value !== undefined) return value;
  const field = address.row?.field ?? address.parameter;
  return field.default !== undefined ? field.default : definition.unset?.(args, address, frame);
}

/**
 * A parameter's value as the card shows it (set, else its default, else the body's rule for an unset one), for
 * the learner's change of it to be logged from and to (review of #158: an unset parameter read as undefined).
 */
export function componentParameterValue(card: ComponentCardState, path: string, components: readonly ComponentDefinition[] = FIRST_PARTY_COMPONENTS): unknown {
  const definition = componentDefinition(card.component, "component", throwing, components);
  return effectiveValue(definition, card.args, parameterAddress(definition.signature, card.args, path), card.frame);
}

/**
 * Whether the card shows the target (decision 0032 amendment 3): a number less than half its control's step away,
 * anything else exactly. A lesson value halfway between two steps shows neither (review of #158). A hidden or absent
 * parameter never does.
 */
export function componentTargetMet(card: ComponentCardState, path: string, value: unknown, components: readonly ComponentDefinition[] = FIRST_PARTY_COMPONENTS): boolean {
  const definition = componentDefinition(card.component, "component", throwing, components);
  let address: ParameterAddress;
  try { address = parameterAddress(definition.signature, card.args, path); } catch { return false; }
  if (typeof value === "string" && (address.row?.field ?? address.parameter).type === "exact") value = heldValue(definition, card.args, address, value);
  const current = effectiveValue(definition, card.args, address, card.frame);
  if (typeof current === "number" && typeof value === "number") {
    const limits = definition.limits(card.args, card.frame, address);
    const half = limits?.type === "number" ? limits.step / 2 : 0;
    return Math.abs(current - value) < half - 1e-9 || current === value;
  }
  return current === value;
}

/**
 * Where a practice task on this card opens (decision 0032 amendment 3; owner 2026-12-06, decision 3 (a)): the
 * lesson's last values, with each earlier task's target on the same card applied in order. The frame stays.
 */
export function componentTaskStart(card: ComponentCardState, earlierTargets: ReadonlyArray<{ parameter: string; value: unknown }>, components: readonly ComponentDefinition[] = FIRST_PARTY_COMPONENTS): ComponentCardState {
  return componentPracticeStart(card, earlierTargets.map((target) => ({ target })), components);
}

/** A question number a practice task opens the card on (decision 0044): an address and its value, as a `set` writes them. */
export interface PracticeOpening { parameter: string; value: number | boolean | string }

/** What an earlier practice task on the same card leaves for the later ones (decision 0044): its opening, then its target. */
export interface PracticeStep {
  opens_with?: readonly PracticeOpening[];
  target?: { parameter: string; value: unknown };
}

/**
 * Where a practice task on this card opens (decision 0032 amendment 3; decision 0044): the lesson's last values, then
 * each earlier task's opening and target on the same card, in order. An opening may widen the frame, as the lesson's
 * own set of those numbers would; nothing else changes it. Never a held-back answer: that is the task's own.
 */
export function componentPracticeStart(card: ComponentCardState, steps: ReadonlyArray<PracticeStep>, components: readonly ComponentDefinition[] = FIRST_PARTY_COMPONENTS, fail: Fail = throwing): ComponentCardState {
  const definition = componentDefinition(card.component, "component", fail, components);
  const { answering: _answering, holding: _holding, ...rest } = card;
  void _answering; void _holding;
  let start: ComponentCardState = { ...rest, args: structuredClone(card.lesson_args), moved: [] };
  for (const step of steps) {
    if (step.opens_with?.length) start = withPracticeOpening(definition, start, step.opens_with, fail);
    if (step.target) {
      const args = withWritten(definition, start.args, parameterAddress(definition.signature, start.args, step.target.parameter), step.target.value);
      start = { ...start, args };
    }
  }
  return { ...start, derived: definition.derive(start.args, start.frame) };
}

/**
 * A practice task's opening (decision 0044 §2): every value written at once, as one state, then checked as the lesson's
 * own set would be (the parameter one a set may change, its type, a valid combination), and the frame widened where a
 * value leaves it. Refused when settling would change any value, stated or not: the card never opens on numbers the
 * model did not state, and a value the lesson left stays as it was.
 */
export function withPracticeOpening(definition: ComponentDefinition, card: ComponentCardState, opening: ReadonlyArray<PracticeOpening>, fail: Fail = throwing): ComponentCardState {
  let args = structuredClone(card.args);
  const seen = new Set<string>();
  for (const [index, each] of opening.entries()) {
    const at = `opens_with/${index}`;
    if (!each || typeof each !== "object" || typeof each.parameter !== "string") fail(at, "An opening names a parameter and its value");
    if (seen.has(each.parameter)) fail(`${at}/parameter`, `'${each.parameter}' is written twice`);
    seen.add(each.parameter);
    const address = parameterAddress(definition.signature, args, each.parameter, `${at}/parameter`, fail);
    const field = address.row?.field ?? address.parameter;
    if (field.access !== "adjustable" || field.program || field.model === "none" || field.model === "target") {
      fail(`${at}/parameter`, `'${each.parameter}' is not a number a lesson sets on this card`);
    }
    if (!parameterApplies(definition, args, address.parameter)) fail(`${at}/parameter`, writtenOnlyWhenText(address.parameter));
    checkValue(field, each.value, `${at}/value`, fail);
    args = withWritten(definition, args, address, each.value, fail, `${at}/value`);
  }
  const followed = dependentsOf(definition, args, undefined, card.args);
  if (followed.records.length) {
    fail("opens_with", `The opening would change ${followed.records.map((record) => `'${record.field}'`).join(", ")} (${followed.records[0]!.reason}): the card opens only on the numbers written`);
  }
  const verdict = definition.valid(args);
  if (verdict !== true) fail("opens_with", verdict.reason);
  const frame = definition.settle(args, card.frame, args).frame;
  // Every value the learner's controls show lies where they could show it: an opening never leaves a value the card
  // would draw as another (an earlier target's 4 crossed out, the opening's 3 counters).
  for (const address of adjustableAddresses(definition, args)) {
    if (!parameterApplies(definition, args, address.parameter)) continue;
    const limits = definition.limits(args, frame, address);
    const value = parameterValue(args, address);
    if (!limits || (limits.type !== "integer" && limits.type !== "number") || typeof value !== "number") continue;
    if (value < limits.min || value > limits.max) {
      fail("opens_with", `The opening leaves '${address.path}' at ${value}, which the card cannot show there (${limits.min} to ${limits.max}): write it in the opening too`);
    }
  }
  return { ...card, args, frame, derived: definition.derive(args, frame), moved: [] };
}

/** The value a held-back answer expects (decision 0044 §3): the fact, as the card writes it, where the task opens. */
export interface ComponentAnswerExpected { answer: string; form: ComponentAnswer["form"]; label: string }

/**
 * A held-back answer's card where its task opens, and what it expects (decision 0044): the practice start with the
 * task's own opening, its switches off, the card fixed. Refused when the component declares no such answer, when the
 * card would open on the lesson's own last values (the lesson worked those numbers), or when the card gives the fact
 * no value there.
 */
export function componentAnswerStart(card: ComponentCardState, steps: ReadonlyArray<PracticeStep>, opening: ReadonlyArray<PracticeOpening> | undefined, fact: string, components: readonly ComponentDefinition[] = FIRST_PARTY_COMPONENTS, fail: Fail = throwing): { card: ComponentCardState; expected: ComponentAnswerExpected } {
  const definition = componentDefinition(card.component, "component", fail, components);
  const answer = definition.answers?.find((candidate) => candidate.fact === fact);
  if (!answer) {
    const declared = (definition.answers ?? []).map((candidate) => candidate.fact);
    fail("fact", declared.length ? `'${fact}' is not an answer ${definition.id} holds back; it holds back ${declared.join(", ")}` : `${definition.id} holds no answer back`);
  }
  let start = componentPracticeStart(card, steps, components, fail);
  if (opening?.length) start = withPracticeOpening(definition, start, opening, fail);
  // The question is the lesson's own when every fact the card states reads as it did at the lesson's last values: a
  // default written out (second 0), a switch flipped (show_count) or a value the facts do not read changes nothing.
  const factsAt = (args: JsonObject, frame: JsonObject) => JSON.stringify((definition.facts?.(args, frame) ?? []).map((each) => [each.name, each.text ?? null]));
  if (factsAt(start.args, start.frame) === factsAt(card.lesson_args, card.frame)) {
    fail("opens_with", "The card would open on the lesson's own numbers (every fact it states reads as at the lesson's last values): the lesson worked those numbers");
  }
  const value = definition.facts?.(start.args, start.frame).find((candidate) => candidate.name === fact);
  if (!value || value.value === null || !value.text) fail("fact", `The card gives '${fact}' no value where the task opens`);
  if (!parseNumericAnswer(value.text)) fail("fact", `'${fact}' is written '${value.text}', which a learner cannot type as a number`);
  if (answer.nonzero && value.value === 0) fail("fact", `'${fact}' is 0 where the task opens, and the question has no answer there (${answer.meaning})`);
  let args = start.args;
  for (const name of answer.hides) args = { ...args, [name]: false };
  const masks = [...(answer.masks ?? [])];
  return {
    card: { ...start, args, derived: definition.derive(args, start.frame), moved: [], answering: { fact, hides: [...answer.hides], masks } },
    expected: { answer: value.text, form: answer.form, label: answer.label },
  };
}

/**
 * The switches the held-back answers named turn off (decision 0044 待定 5), off on a card whose target opens before
 * them, and held so: none the target itself moves (that target could not be met otherwise).
 */
export function componentHoldSwitches(card: ComponentCardState, facts: readonly string[], target: string | undefined, components: readonly ComponentDefinition[] = FIRST_PARTY_COMPONENTS, fail: Fail = throwing): ComponentCardState {
  const definition = componentDefinition(card.component, "component", fail, components);
  const holds = [...new Set(facts.flatMap((fact) => definition.answers?.find((answer) => answer.fact === fact)?.hides ?? []))].filter((name) => name !== target);
  if (!holds.length) return card;
  let args = card.args;
  for (const name of holds) args = { ...args, [name]: false };
  return { ...card, args, derived: definition.derive(args, card.frame), holding: holds };
}

/** A held-back answer answered (decision 0044): its switches on, so the card writes the value, and the card free again. */
export function revealComponentAnswer(card: ComponentCardState, components: readonly ComponentDefinition[] = FIRST_PARTY_COMPONENTS): ComponentCardState {
  if (!card.answering) return card;
  const definition = componentDefinition(card.component, "component", throwing, components);
  const { answering, ...rest } = card;
  let args = rest.args;
  for (const name of answering.hides) args = { ...args, [name]: true };
  return { ...rest, args, derived: definition.derive(args, rest.frame) };
}

/**
 * A typed answer to a held-back value (decision 0044 §4): read as any numeric answer is, then the value; `as_drawn`
 * also asks for the fraction exactly as the card draws it (12/3: not 4, 4/1 or 24/6), a mistake of form.
 */
export function checkComponentAnswer(expected: { answer: string; form: ComponentAnswer["form"] }, text: string): NumericAnswerCheck {
  const check = checkNumericAnswer({ kind: "numeric_answer", answer: expected.answer }, text);
  if (!check.readable || !check.succeeded || expected.form !== "as_drawn") return check;
  const want = parseNumericAnswer(expected.answer)!, typed = parseNumericAnswer(text)!;
  if (want.form !== "fraction") return check;
  const same = typed.form === "fraction" && typed.numerator === want.numerator && typed.denominator === want.denominator;
  return same ? check : { readable: true, value: check.value, succeeded: false, reason: "form" };
}


/**
 * A practice target checked on the card where its task opens (decision 0032 amendment 3): an adjustable parameter,
 * a value of its type within what the control can set now, on the control's steps, a valid combination, and not
 * already shown. The validator refuses a lesson with such a task; Coach leaves the task out with a record.
 */
export function checkComponentTarget(card: ComponentCardState, path: unknown, value: unknown, components: readonly ComponentDefinition[] = FIRST_PARTY_COMPONENTS): true | ComponentTargetRefusal {
  const definition = componentDefinition(card.component, "component", throwing, components);
  let address: ParameterAddress;
  try { address = parameterAddress(definition.signature, card.args, String(path)); }
  catch (error) { return { code: "parameter", reason: (error as Error).message }; }
  if (!parameterApplies(definition, card.args, address.parameter)) return { code: "parameter", reason: writtenOnlyWhenText(address.parameter) };
  try { checkValue(address.row?.field ?? address.parameter, value, "value", throwing); }
  catch (error) { return { code: "type", reason: (error as Error).message }; }
  // A number written as text is judged as the number it reads as (decision 0039 §2); the task keeps its text.
  const written = value;
  if (typeof value === "string" && (address.row?.field ?? address.parameter).type === "exact") {
    try { value = parameterValue(withWritten(definition, card.args, address, value, throwing), address); }
    catch (error) { return { code: "type", reason: (error as Error).message }; }
  }
  const limits = definition.limits(card.args, card.frame, address);
  if (!limits) return { code: "range", reason: `The learner cannot change '${address.path}' on this card` };
  if (!withinLimits(limits, value, address.row?.field ?? address.parameter)) {
    const span = limits.type === "number" || limits.type === "integer" ? `${limits.min} to ${limits.max}` : limits.type === "choice" ? limits.choices.join(", ") : "true or false";
    return { code: "range", reason: `'${address.path}' can be set to ${span} here, not ${JSON.stringify(value)}` };
  }
  if (!onStep(limits, value as number)) {
    return { code: "step", reason: `'${address.path}' moves in steps of ${(limits as { step: number }).step} from ${(limits as { min: number }).min}; ${String(value)} is between two` };
  }
  const verdict = definition.valid(withParameter(card.args, address, value));
  if (verdict !== true) return { code: "invalid", reason: verdict.reason };
  if (componentTargetMet(card, address.path, value, components)) return { code: "already", reason: `The card already shows ${JSON.stringify(written)} for '${address.path}' where the task opens` };
  return true;
}
