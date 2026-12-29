/**
 * Component calls (decision 0032): the types a first-party component definition is written in. This file holds
 * types only, so a plugin can import it while the core imports the plugin's definition.
 */
import type { JsonObject, JsonValue } from "./types.js";

/**
 * `exact` (decision 0039 §2, owner 2026-12-09): a number the model writes as text, exactly as the question writes it
 * ("3", "−2", "0.75", "6/8", "1 3/4"). The component reads it (`written`); the card holds the number, and the unit it
 * was written on in a `program` field. No earlier component uses it.
 */
export type ComponentParameterType = "number" | "integer" | "exact" | "boolean" | "choice" | "text" | "rows";

export interface ComponentParameterAllowed {
  min?: number;
  max?: number;
  choices?: readonly string[];
  max_length?: number;
  min_rows?: number;
  max_rows?: number;
  /**
   * Type `integer`: the only values it takes (decision 0040 §17: a coin's value is one of the real coins' and notes'
   * values, owner 2026-12-10). No earlier component uses it, so their signatures and schemas are unchanged.
   */
  values?: readonly number[];
}

/** One parameter of a component's signature (decision 0032 §1). */
export interface ComponentParameter {
  /** Lower-case ASCII. */
  name: string;
  /** One line for the model: what the parameter is. */
  meaning: string;
  type: ComponentParameterType;
  /** The model must write it (spec P6); a default never stands in for a required parameter. */
  required: boolean;
  /** For Studio previews and a parameter the lesson never set. Undefined: the body's own rule (bar chart `shown`: all). */
  default?: unknown;
  allowed?: ComponentParameterAllowed;
  /** Adjustable: the lesson's `set` and the learner's control change it. Hidden: fixed once the component is called. */
  access: "adjustable" | "hidden";
  /** Type `rows`: each row's fields. A row also has `name`, a short ASCII id given by position when left out. */
  rows?: { fields: readonly ComponentParameter[] };
  /**
   * The plugin version that added this parameter, when later than the component's own (`plugin.version`). A lesson
   * that writes it or `set`s it needs that version: it is its own feature (`componentParameterFeature`).
   */
  since?: string;
  /**
   * Required only when the named choice parameter has this value (decision 0035 §2): the model must write it then,
   * and may not write it otherwise (a call that does is refused, as one that leaves it out is). `required` is false
   * on such a parameter. No component of decisions 0032 and 0034 uses it, so their signatures are unchanged.
   * `in` (decision 0039 §3) names several values instead of one; no earlier component uses it.
   */
  required_when?: { parameter: string; equals: string } | { parameter: string; in: readonly string[] };
  /**
   * Written by the program from what the model writes, never by the model (decision 0039 §2: the unit a number was
   * written on). Coach leaves it out of the request; a lesson cannot set it. No earlier component uses it. One may be
   * adjustable (decision 0041 §0.3: the ruler's `shift`, the learner's Position slider): core treats it as any other
   * adjustable parameter, and Coach still never writes it, offers it to a set or names it in a card's facts.
   */
  program?: boolean;
  /**
   * Type `choice`: when the choice has one of `values`, at least one of the named integer `parameters` is 1 or more
   * (decision 0042 §9: a balance's `missing` or `solve` has a box on at least one pan; owner 2026-12-12). Coach writes it
   * as schema branches that never overlap (the choice's other values; the first parameter 1 or more; the first 0 and the
   * second 1 or more; …), and core refuses a call that breaks it, never drawing it as another question. No other
   * component uses it, so their signatures and schemas are unchanged.
   */
  at_least_one?: { values: readonly string[]; parameters: readonly string[] };
  /**
   * May also be written, and is optional, when the named choice has one of these values (decision 0042 §20, owner
   * 2026-12-12: the balance's `compare_named` has its own fields and none of the pans'). With `required_when` as well, the
   * parameter belongs to both lists of values and is required only with the first. A call that writes it with any other
   * value is refused, as with `required_when`. No other component uses it, so their signatures and schemas are unchanged.
   */
  optional_when?: { parameter: string; in: readonly string[] };
  /**
   * What the teaching model may do with an adjustable parameter (decision 0042 §20, owner 2026-12-12): absent, set it in a
   * lesson and name it in a practice target; `target`, a practice target only; `sets`, a lesson's set only, never a
   * practice target (decision 0043 §8, owner 2026-12-13: a lesson moves chance's trials, sample_space's steps and venn's
   * placed to demonstrate); `none`, neither, the learner's alone. The card still plays a lesson's set of it, so a recorded
   * lesson plays as before; Coach offers it accordingly. No other component uses it.
   */
  model?: "target" | "sets" | "none";
}

/** The choice parameter a parameter's set of values names (`required_when` or `optional_when`), if any. */
export function belongsToChoice(parameter: ComponentParameter): string | undefined {
  return parameter.required_when?.parameter ?? parameter.optional_when?.parameter;
}
/** Every choice value a parameter may be written with: `required_when`'s and `optional_when`'s; undefined when it is not limited. */
export function belongsToValues(parameter: ComponentParameter): readonly string[] | undefined {
  if (!parameter.required_when && !parameter.optional_when) return undefined;
  return [...(parameter.required_when ? requiredWhenValues(parameter.required_when) : []), ...(parameter.optional_when?.in ?? [])];
}

/**
 * The choice values a `required_when` parameter belongs to: its one `equals`, or each of its `in` (decision 0039 §3:
 * a number line's size, count and end each belong to two of three `unknown` values).
 */
export function requiredWhenValues(when: NonNullable<ComponentParameter["required_when"]>): readonly string[] {
  return "in" in when ? when.in : [when.equals];
}

/** The values as a refusal names them: `end`, or `end or count`. */
export function requiredWhenText(when: NonNullable<ComponentParameter["required_when"]>): string {
  return requiredWhenValues(when).join(" or ");
}

/**
 * A parameter's address in a call: `shown`, or a row's field `rows.r2.value`. The lesson's `set` names it after
 * the card's alias (`chart.rows.r2.value`).
 */
export interface ParameterAddress {
  /** As written, without the card's alias. */
  path: string;
  parameter: ComponentParameter;
  /** A row's field: the row's name and the field. */
  row?: { name: string; field: ComponentParameter };
}

/**
 * What a control may set a parameter to now (decision 0032 §5), from the card's current arguments and frame.
 * `disabled`: the control is shown but cannot be used now (greyed, never hidden), so a card whose controls are fixed
 * for the lesson keeps its size; left out, the control is usable. A choice's `texts`: an option's words taken from the
 * lesson (a bag colour's label as written), shown as they are, never localized; an option with none is named by the
 * component's `<name>:<choice>` words, else its value (decision 0043 §17.4 (c)).
 */
export type ParameterLimits = (
  | { type: "number"; min: number; max: number; step: number; written?: { min: string; max: string; step: string } }
  | { type: "integer"; min: number; max: number }
  | { type: "boolean" }
  | { type: "choice"; choices: readonly string[]; texts?: Readonly<Record<string, string>> }
) & { disabled?: boolean };

/** A harmless change of bounds or layout `settle` made, recorded (spec D2): never a question fact. */
export interface SettleRecord {
  /** The frame field it changed (`axis`, `range`). */
  field: string;
  from: JsonObject;
  to: JsonObject;
  /** Why, in a few words. */
  reason: string;
}

/**
 * A value the component's body computes (a mean, a line of best fit), for the requests of a lesson's later sections
 * (Phase 2B-1, owner decision 4). `text` is the value exactly as the card prints it, made by the same formatter.
 */
export interface ComponentFact {
  /** `mean`, `median`, `drawn`, `mean_all`. */
  name: string;
  /** The value (a number, or text such as a line's equation); null when there is none (no bars drawn). */
  value: number | string | null;
  /** As the card prints it ("6.25", "−1.5"); empty when the value is null. */
  text: string;
  /** One line for the model: what the value is of, or why there is none. */
  meaning: string;
}

/**
 * A value of the card a learner may type while the card holds it back (decision 0044): one of the component's
 * `facts()`, by name. The program reads it from the card where the task opens; the model never writes it.
 */
export interface ComponentAnswer {
  /** The fact's name, as `facts()` gives it (`left`, `fraction`). */
  fact: string;
  /** One line for the model: what the learner types. */
  meaning: string;
  /**
   * The learner's words beside the answer box, in the runtime's source language (Chinese), localized as a control's
   * words are (`componentControlWords`): exactly what the card holds back.
   */
  label: string;
  /**
   * How a typed answer is judged: `number`, any writing of the same value; `as_drawn`, the fraction exactly as the
   * card draws it, its numerator and denominator (12/3, not 4 or 4/1).
   */
  form: "number" | "as_drawn";
  /** Switches that write the value on the card: off while the task is open, on once it is answered. */
  hides: readonly string[];
  /**
   * The question has no answer when the value is 0 (decision 0044, owner ruling on open item 3: `to_ten` on a whole
   * number of tens, where no counters make the next ten): an opening that leaves it 0 is refused.
   */
  nonzero?: true;
  /** Controls whose value beside the slider would give the answer away: "?" while the task is open. */
  masks?: readonly string[];
}

/**
 * A first-party component (decision 0032 §1). The frame is the card's own layout state (a bar chart's axis, a
 * solution line's range): planned when the component is called, widened only for a value the lesson sets, never
 * re-planned from a learner's values, so nothing rescales under a slider.
 */
export interface ComponentDefinition {
  /** `shared/bar_chart`. */
  id: string;
  major: number;
  /** `plugin:shared/bar-chart@1`. */
  feature: string;
  /** The plugin that ships it, and the plugin version that introduced it. */
  plugin: { id: string; version: string };
  /** One line for the model: what the component shows. */
  meaning: string;
  signature: readonly ComponentParameter[];
  /**
   * The learner's words for its controls, in the runtime's source language (Chinese), which the runtime localizes;
   * never shown to the model. By parameter name (`shown`); a rows parameter's name for the section its rows' values
   * sit in (`rows`); `<rows>.*` for a row with no label of its own, with `{n}` its place (`第 {n} 个数`). A row's
   * own label wins. A parameter with no words is named by its name. `<name>?<choice>=<value>` gives the words while the
   * card's `<choice>` (as set, else its default) has that value (share's `count?by=group_size`: 每组几个), ahead of
   * `<name>`, which every adjustable parameter still has. `<rows>.*@<variant>`: other words for a row with no label of
   * its own, which `rowLabel` picks per row. `<name>:<choice>`: the words of one option of a choice
   * control (decision 0043 §14: the Whole choice's options), in the host's language; an option with none is written as its
   * value.
   */
  labels?: Readonly<Record<string, string>>;
  /**
   * Which words a row with no label of its own is named by, when its place alone does not say enough: the key of a
   * `<rows>.*@<variant>` entry of `labels`, and its values (`{n}`, its place, is always given). Undefined: `<rows>.*`.
   * The ratio table names the quantity a column's number is in (decision 0036 amendment 1). `field` is the row's field
   * the control sets: a row with two adjustable fields names each (a fraction strip's numerator and denominator,
   * decision 0037 §9), and those words are asked for first, ahead of the row's own label, which they may write as
   * `{label}`.
   */
  rowLabel?(args: JsonObject, parameter: string, index: number, field?: string): { key: string; values?: Readonly<Record<string, string | number>> } | undefined;
  /** The component's only validity rule: a combination the lesson itself could set (owner 2026-12-06). */
  valid(args: JsonObject): true | { reason: string };
  /**
   * The optional parameters these arguments need written, each with why (decision 0043 §20, owner 2026-12-14: the sample
   * space's and the two-way table's `join`, only where it decides the event). A new call that leaves one out is refused
   * by that parameter's name, as a required one is, so the refusal names what to write. A recorded call played back
   * (`recorded`: written before the parameter was required) reads it as `recorded`, the value it was drawn with. Read on
   * the arguments as written: it reads only values fixed once the component is called, never a learner's. Undefined (every
   * other component): nothing more is required.
   */
  required?(args: JsonObject): ReadonlyArray<{ parameter: string; reason: string; recorded?: JsonValue }>;
  /**
   * What a new card must have that a recorded one played back may lack (decision 0043 §20, owner 2026-12-14: a sample
   * space's or a two-way table's probability or given question with no event marked). Checked at a new call only, never
   * on a call played back from a lesson's recorded events, which draws as it was drawn. Undefined (every other
   * component): a new call is checked as a recorded one is.
   */
  validNew?(args: JsonObject): true | { reason: string };
  /**
   * The frame for these arguments: `previous` kept, widened where a value leaves it. Never changes an argument
   * (spec D2), so it takes none back. `lesson` is the lesson's own arguments after its set (`args` may carry the
   * learner's values): what the frame keeps for the lesson's sake (a table's room, decision 0034 §2) is read from it,
   * so a learner's action never changes the frame and replay and seeking give the same card. At a call it is `args`.
   */
  settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] };
  /** What a control may set an adjustable parameter to now; undefined when the learner cannot change it now. */
  limits(args: JsonObject, frame: JsonObject, address: ParameterAddress): ParameterLimits | undefined;
  /**
   * What an unset parameter with no default stands for, by the body's own rule (bar chart `shown`: every row). A
   * practice target compares against it (decision 0032 amendment 3). Undefined: nothing.
   */
  unset?(args: JsonObject, address: ParameterAddress, frame: JsonObject): unknown;
  /** The picture's content, from the arguments and frame: pure, language-free (the view writes the words). */
  derive(args: JsonObject, frame: JsonObject): JsonObject;
  /**
   * Whether a row's own `label` still describes the row at these arguments and frame (owner 2026-12-09, decision 0039
   * §4: a move's label shows only while the move is the value it was labelled with). Undefined: always.
   */
  labelHolds?(args: JsonObject, frame: JsonObject, parameter: string, index: number): boolean;
  /**
   * Numbers written as text (`exact`, decision 0039 §2): `read` turns each text in the arguments into the number the card
   * holds and sets the `program` fields (the unit), leaving numbers already read as they are; a text it cannot read
   * fails at `at`. `text` writes a held number back as text on its unit, for what Coach tells later sections.
   */
  written?: {
    read(args: JsonObject, fail: (path: string, message: string) => never, at: string): JsonObject;
    text(args: JsonObject, path: string): string | undefined;
  };
  /**
   * The values the body computes from these arguments, whether or not the card shows them now (a mean with
   * `show_mean` off). Undefined: the component computes nothing a lesson would state.
   */
  facts?(args: JsonObject, frame: JsonObject): ComponentFact[];
  /**
   * A learner's tap on a piece of the picture as a change of one adjustable parameter (decision 0035 §5): the same
   * change a control makes, through the same entry, within the same limits. `kind` and `place` are the piece's, as the
   * view marks it. Undefined: the tap changes nothing. A component without it takes no taps.
   */
  tap?(args: JsonObject, frame: JsonObject, tap: { kind: string; place: number }): { path: string; value: number | boolean | string } | undefined;
  /**
   * Whether an adjustable parameter's control waits in the section the learner opens (decision 0049), named by the
   * component's `more` words, because the picture itself is worked with. Presentation only: the control, its limits and
   * its practice target are as they were. Undefined (every other component): a row's controls wait there, no other.
   */
  secondary?(args: JsonObject, path: string): boolean;
  /**
   * Whether these arguments hold the card's answer back for the learner to predict (decision 0049): the parameters whose
   * control would write the answer, perhaps none; undefined when nothing is held back. Until the lesson shows the answer
   * or ends, the player fixes the card: its controls are greyed, these read "?", and no learner's change is taken.
   */
  withholds?(args: JsonObject): readonly string[] | undefined;
  /**
   * The values that depend on another, settled into their range in the same change (review of #164): after `changed`
   * (a path) is set by the lesson, the learner or a tap, a value past a bound that change lowered is brought to the bound
   * (a ten frame's `crossed` to the total); at a call `changed` is undefined. Returns the arguments and a record per value
   * changed (the field is the parameter's name). Raising the bound again never restores the old value: it is gone.
   * Undefined: nothing depends on anything (every component of decisions 0032 and 0034). `previous` is the arguments
   * the change starts from (undefined at a call): a value re-expressed when another changes (a hundred grid's `shaded`
   * when the lesson switches its `unit`, decision 0037 amendment 1) is converted only when that value really changed,
   * so setting it to what it already is converts nothing. Components that do not read it are unchanged.
   */
  dependents?(args: JsonObject, changed: string | undefined, previous?: JsonObject): { args: JsonObject; records: SettleRecord[] };
  /**
   * What a control writes beside its slider for a value (decision 0040 §13): a clock's 3:45, and "?" while the value is
   * the hidden answer. A source text: `{next_day}` and `{day_before}` are the runtime's words. Undefined (or a component
   * without it): the number, as before.
   */
  valueText?(args: JsonObject, frame: JsonObject, address: ParameterAddress, value: unknown): string | undefined;
  /**
   * The values a learner may type while the card holds them back (decision 0044). Undefined (every component but those
   * a decision declares): the card takes no held-back answer, and nothing about it changes.
   */
  answers?: readonly ComponentAnswer[];
}
