/**
 * `math/equal_groups@1` (decision 0035 §1): multiplication as equal groups of counters, in rings or as the rows of an
 * array. `shown` draws the first groups (skip counting); `show_total` writes the running total under each group drawn
 * and the multiplication of what is drawn. `turned` draws the same counters as `size` groups of the drawn groups'
 * count: the array turned a quarter turn, the rings regrouped; the total never changes. Zero groups, or zero in a
 * group, draw an empty picture with its count written (the pictures for × 0 and × 1).
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { COUNTERS_COMPONENTS_PLUGIN_VERSION, COUNTERS_LABEL_LENGTH, countText, settleBounds, settleDependent } from "./counters-common.js";

export const EQUAL_GROUPS_COMPONENT_ID = "math/equal_groups";
export const EQUAL_GROUPS_COMPONENT_FEATURE = "plugin:math/equal-groups@1";

/** The owner's default limits (decision 0035): 0 to 10 groups of 0 to 12. */
export const EQUAL_GROUPS_LIMITS = Object.freeze({ groups: 10, size: 12 });

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "groups", meaning: "how many groups", type: "integer", required: true, default: 3, allowed: { min: 0, max: EQUAL_GROUPS_LIMITS.groups }, access: "adjustable" },
  { name: "size", meaning: "how many counters in each group", type: "integer", required: true, default: 4, allowed: { min: 0, max: EQUAL_GROUPS_LIMITS.size }, access: "adjustable" },
  { name: "layout", meaning: "the groups in rings, or as the rows of an array", type: "choice", required: false, default: "rings", allowed: { choices: ["rings", "array"] }, access: "hidden" },
  { name: "turned", meaning: "the same counters as size groups of the groups' count: the array turned a quarter turn, or the rings regrouped", type: "boolean", required: false, default: false, access: "adjustable" },
  { name: "shown", meaning: "how many groups are drawn, the first ones, for skip counting; all when left out", type: "integer", required: false, allowed: { min: 0, max: EQUAL_GROUPS_LIMITS.groups }, access: "adjustable" },
  { name: "show_total", meaning: "a running total under each group drawn, and the multiplication", type: "boolean", required: false, default: false, access: "adjustable" },
  { name: "label", meaning: "what the counters stand for", type: "text", required: false, allowed: { max_length: COUNTERS_LABEL_LENGTH }, access: "hidden" },
];

const whole = (value: unknown, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
const groupsOf = (args: JsonObject) => whole(args.groups, 3);
const sizeOf = (args: JsonObject) => whole(args.size, 4);
/** The question's groups drawn: all when unset; never more than there are. */
const drawnOf = (args: JsonObject) => Math.min(whole(args.shown, groupsOf(args)), groupsOf(args));

/** The picture (language-free). */
export interface EqualGroupsPicture {
  picture: "equal_groups";
  layout: "rings" | "array";
  turned: boolean;
  /** Groups drawn (rings, or rows of the array): the question's groups drawn so far, or `size` when turned. */
  groups: number;
  /** Counters in each group drawn: `size`, or the question's groups drawn so far when turned. */
  per: number;
  /** The places the layout keeps: the most groups, and the most counters in one, this card can draw. */
  places: { groups: number; per: number };
  /** The running total under each group drawn (4, 8, 12). */
  totals: number[];
  /** The multiplication of what is drawn: groups × per = product. */
  product: { groups: number; per: number; total: number };
  show_total: boolean;
  /** Zero groups or zero in a group: the count is written though `show_total` is off (× 0 pictures). */
  zero: boolean;
  label?: string;
}

export function deriveEqualGroups(args: JsonObject): EqualGroupsPicture {
  const size = sizeOf(args), drawn = drawnOf(args), turned = args.turned === true;
  const groups = turned ? size : drawn, per = turned ? drawn : size;
  return {
    picture: "equal_groups",
    layout: args.layout === "array" ? "array" : "rings",
    turned, groups, per,
    places: turned ? { groups: size, per: groupsOf(args) } : { groups: groupsOf(args), per: size },
    totals: Array.from({ length: groups }, (_, index) => (index + 1) * per),
    product: { groups, per, total: groups * per },
    show_total: args.show_total === true,
    zero: groupsOf(args) === 0 || size === 0,
    ...(typeof args.label === "string" ? { label: args.label } : {}),
  };
}

function settle(_args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? _args;
  const written = typeof own.shown === "number" ? own.shown : undefined;
  const bounds: Record<string, { written: number; drawn: number }> = written !== undefined && written > groupsOf(own) ? { shown: { written, drawn: groupsOf(own) } } : {};
  return settleBounds({ ...(previous ?? {}) }, previous, bounds, () => "more groups shown than there are: every group is drawn");
}

function limits(args: JsonObject, _frame: JsonObject, address: ParameterAddress) {
  const name = address.parameter.name;
  if (name === "groups") return { type: "integer" as const, min: 0, max: EQUAL_GROUPS_LIMITS.groups };
  if (name === "size") return { type: "integer" as const, min: 0, max: EQUAL_GROUPS_LIMITS.size };
  if (name === "shown") return { type: "integer" as const, min: 0, max: groupsOf(args) };
  if (name === "turned" || name === "show_total") return { type: "boolean" as const };
  return undefined;
}

function facts(args: JsonObject): ComponentFact[] {
  const total = groupsOf(args) * sizeOf(args), drawn = drawnOf(args);
  return [
    { name: "total", value: total, text: countText(total), meaning: "how many counters in all: the groups times the counters in each" },
    { name: "drawn_groups", value: drawn, text: countText(drawn), meaning: `how many of the ${groupsOf(args)} groups are drawn, the first ones` },
  ];
}

export const EQUAL_GROUPS_COMPONENT: ComponentDefinition = {
  id: EQUAL_GROUPS_COMPONENT_ID,
  major: 1,
  feature: EQUAL_GROUPS_COMPONENT_FEATURE,
  plugin: { id: "math", version: COUNTERS_COMPONENTS_PLUGIN_VERSION },
  meaning: "equal groups of counters in rings or as an array: a number of groups of one size, drawn group by group, the array turnable",
  signature: SIGNATURE,
  labels: { groups: "组数", size: "每组几个", turned: "转过来", shown: "画出的组数", show_total: "写出总数" },
  // Everything within the signature's allowed values is drawn; more groups shown than there are is settled.
  valid: () => true,
  settle,
  // Fewer groups than those shown: every group is shown, and no more when groups are added again (review of #164).
  dependents: (args, changed) => {
    const records: SettleRecord[] = [];
    const next = changed === "groups"
      ? settleDependent(args, records, "shown", (value) => Math.min(value, groupsOf(args)), "fewer groups than were shown: every group is shown")
      : args;
    return { args: next, records };
  },
  unset: (args, address) => (address.parameter.name === "shown" ? groupsOf(args) : undefined),
  limits,
  derive: (args) => deriveEqualGroups(args) as unknown as JsonObject,
  facts,
};
