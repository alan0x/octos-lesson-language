/**
 * `math/share@1` (decision 0035 §1): division as sharing or as grouping. A total of counters, and either the number
 * of groups (`by: groups`: the program works out each group's size, dealing one counter to each group in turn) or the
 * size of a group (`by: group_size`: the program works out how many groups, taking a whole group at a time). Counters
 * not dealt yet wait in a pile above; counters that cannot fill a group sit apart, marked as left over. `marked`
 * shades the first groups (a fraction of a set). Nothing within the signature is refused: a total smaller than the
 * groups gives empty groups, a total smaller than a group no groups, every counter left over.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { COUNTERS_COMPONENTS_PLUGIN_VERSION, COUNTERS_LABEL_LENGTH, countText, settleBounds, settleDependent } from "./counters-common.js";

export const SHARE_COMPONENT_ID = "math/share";
export const SHARE_COMPONENT_FEATURE = "plugin:math/share@1";

/** The owner's default limits (decision 0035): totals to 144, a count of 1 to 12 (so up to 144 groups of 1). */
export const SHARE_LIMITS = Object.freeze({ total: 144, count: 12 });

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "total", meaning: "how many counters are shared", type: "integer", required: true, default: 12, allowed: { min: 0, max: SHARE_LIMITS.total }, access: "adjustable" },
  { name: "by", meaning: "which fact the question gives: the number of groups, or the size of a group", type: "choice", required: true, default: "groups", allowed: { choices: ["groups", "group_size"] }, access: "hidden" },
  { name: "count", meaning: "the number of groups, or the counters in a group, as by says", type: "integer", required: true, default: 3, allowed: { min: 1, max: SHARE_LIMITS.count }, access: "adjustable" },
  { name: "dealt", meaning: "how many counters are placed so far: one to each group in turn, or a whole group at a time; all when left out", type: "integer", required: false, allowed: { min: 0, max: SHARE_LIMITS.total }, access: "adjustable" },
  { name: "marked", meaning: "how many groups are shaded, the first ones: a fraction of the set", type: "integer", required: false, default: 0, allowed: { min: 0, max: SHARE_LIMITS.total }, access: "adjustable" },
  { name: "reveal", meaning: "the division written with its result (12 ÷ 3 = 4; 13 ÷ 4 = 3 remainder 1)", type: "boolean", required: false, default: false, access: "adjustable" },
  { name: "label", meaning: "what the counters stand for", type: "text", required: false, allowed: { max_length: COUNTERS_LABEL_LENGTH }, access: "hidden" },
];

const whole = (value: unknown, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
const totalOf = (args: JsonObject) => whole(args.total, 12);
const countOf = (args: JsonObject) => Math.max(1, whole(args.count, 3));
const byOf = (args: JsonObject): "groups" | "group_size" => (args.by === "group_size" ? "group_size" : "groups");

/** The groups, each group's size and what is left over, worked out by the program. */
export function shareSplit(total: number, by: "groups" | "group_size", count: number): { groups: number; per: number; left_over: number } {
  if (by === "groups") {
    const per = Math.floor(total / count);
    return { groups: count, per, left_over: total - count * per };
  }
  const groups = Math.floor(total / count);
  return { groups, per: count, left_over: total - groups * count };
}

const splitOf = (args: JsonObject) => shareSplit(totalOf(args), byOf(args), countOf(args));
/** The counters placed so far: all when unset; never more than the total. */
const dealtOf = (args: JsonObject) => Math.min(whole(args.dealt, totalOf(args)), totalOf(args));
/** The groups shaded: never more than there are. */
const markedOf = (args: JsonObject) => Math.min(whole(args.marked, 0), splitOf(args).groups);

/**
 * Where `dealt` counters are (§1): one to each group in turn (`groups`), past the groups' counters the rest set apart
 * as left over one at a time; or a whole group at a time (`group_size`, `dealt` on whole groups: the dependents settle
 * it), and once every whole group is made the counters that cannot make another are set apart, as they are when
 * every counter is dealt. In every case the groups, the left over and the pile add up to the total.
 */
export function shareDealing(split: { groups: number; per: number; left_over: number }, by: "groups" | "group_size", dealt: number): { in_groups: number[]; aside: number } {
  const inGroups = split.groups * split.per;
  const placed = Math.min(dealt, inGroups);
  const in_groups = Array.from({ length: split.groups }, (_, index) => by === "groups"
    ? Math.floor(placed / split.groups) + (index < placed % split.groups ? 1 : 0)
    : Math.max(0, Math.min(split.per, placed - index * split.per)));
  const aside = by === "groups" ? Math.max(0, dealt - inGroups) : dealt >= inGroups ? split.left_over : 0;
  return { in_groups, aside };
}

/** The picture (language-free). */
export interface SharePicture {
  picture: "share";
  by: "groups" | "group_size";
  total: number;
  count: number;
  groups: number;
  per: number;
  left_over: number;
  dealt: number;
  /** Counters not dealt yet, in the pile above. */
  pile: number;
  /** Counters in each group now. */
  in_groups: number[];
  /** Counters set apart as left over now. */
  aside: number;
  /** Groups shaded. */
  marked: number;
  /** The division: total ÷ count = quotient, with its remainder (the left over). */
  division: { total: number; divisor: number; quotient: number; remainder: number };
  reveal: boolean;
  label?: string;
}

export function deriveShare(args: JsonObject): SharePicture {
  const total = totalOf(args), by = byOf(args), count = countOf(args);
  const split = shareSplit(total, by, count);
  const dealt = dealtOf(args);
  const { in_groups, aside } = shareDealing(split, by, dealt);
  const placed = in_groups.reduce((sum, each) => sum + each, 0);
  return {
    picture: "share", by, total, count, ...split, dealt, pile: total - placed - aside, in_groups, aside, marked: markedOf(args),
    division: { total, divisor: count, quotient: by === "groups" ? split.per : split.groups, remainder: split.left_over },
    reveal: args.reveal === true,
    ...(typeof args.label === "string" ? { label: args.label } : {}),
  };
}

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const bounds: Record<string, { written: number; drawn: number }> = {};
  if (typeof own.dealt === "number" && own.dealt > totalOf(own)) bounds.dealt = { written: own.dealt, drawn: totalOf(own) };
  if (typeof own.marked === "number" && own.marked > splitOf(own).groups) bounds.marked = { written: own.marked, drawn: splitOf(own).groups };
  return settleBounds({ ...(previous ?? {}) }, previous, bounds, (name) => name === "dealt"
    ? "more dealt than the total: every counter is placed"
    : "more groups shaded than there are: every group is shaded");
}

/**
 * The values that follow another (review of #164): fewer counters than dealt, every counter is dealt; fewer groups
 * than shaded, every group is shaded. Dealt a whole group at a time (`group_size`), `dealt` is on whole groups, at
 * every call and change: a value between two settles down to the whole groups below it, and past every whole group
 * to them all.
 */
function dependents(args: JsonObject, changed: string | undefined): { args: JsonObject; records: SettleRecord[] } {
  const records: SettleRecord[] = [];
  let next = args;
  if (changed === "total") next = settleDependent(next, records, "dealt", (value) => Math.min(value, totalOf(next)), "fewer counters than were dealt: every counter is dealt");
  if (changed === "total" || changed === "count" || changed === "by") {
    next = settleDependent(next, records, "marked", (value) => Math.min(value, splitOf(next).groups), "fewer groups than were shaded: every group is shaded");
  }
  if (byOf(next) === "group_size") {
    const count = countOf(next), groups = splitOf(next).groups;
    next = settleDependent(next, records, "dealt", (value) => Math.min(Math.floor(value / count), groups) * count, "dealt a whole group at a time: settled to the whole groups below");
  }
  return { args: next, records };
}

function limits(args: JsonObject, _frame: JsonObject, address: ParameterAddress) {
  const name = address.parameter.name;
  if (name === "total") return { type: "integer" as const, min: 0, max: SHARE_LIMITS.total };
  if (name === "count") return { type: "integer" as const, min: 1, max: SHARE_LIMITS.count };
  // Dealt a whole group at a time, the control steps by a group, to every whole group made.
  if (name === "dealt") return byOf(args) === "group_size"
    ? { type: "number" as const, min: 0, max: splitOf(args).groups * countOf(args), step: countOf(args) }
    : { type: "integer" as const, min: 0, max: totalOf(args) };
  if (name === "marked") return { type: "integer" as const, min: 0, max: splitOf(args).groups };
  if (name === "reveal") return { type: "boolean" as const };
  return undefined;
}

function facts(args: JsonObject): ComponentFact[] {
  const split = splitOf(args), marked = markedOf(args);
  const worked: ComponentFact = byOf(args) === "groups"
    ? { name: "per_group", value: split.per, text: countText(split.per), meaning: "how many counters each group gets" }
    : { name: "groups", value: split.groups, text: countText(split.groups), meaning: "how many whole groups the counters make" };
  const fraction = split.groups > 0 ? `${countText(marked)}/${countText(split.groups)}` : null;
  return [
    worked,
    { name: "left_over", value: split.left_over, text: countText(split.left_over), meaning: "how many counters are left over, set apart" },
    ...(whole(args.marked, 0) > 0 ? [{
      name: "marked_fraction", value: fraction, text: fraction ?? "",
      meaning: fraction ? "the shaded groups of all the groups, as a fraction (not simplified)" : "none: there are no groups",
    }] : []),
  ];
}

export const SHARE_COMPONENT: ComponentDefinition = {
  id: SHARE_COMPONENT_ID,
  major: 1,
  feature: SHARE_COMPONENT_FEATURE,
  plugin: { id: "math", version: COUNTERS_COMPONENTS_PLUGIN_VERSION },
  meaning: "a total of counters shared equally into groups, dealt one at a time or a group at a time, any left over set apart; some groups shaded",
  signature: SIGNATURE,
  labels: { total: "总数", count: "组数", "count?by=group_size": "每组几个", dealt: "已分出", marked: "涂色组数", reveal: "写出答案" },
  // Everything within the signature's allowed values is drawn; more dealt or shaded than there is is settled.
  valid: () => true,
  settle,
  unset: (args, address) => (address.parameter.name === "dealt" ? totalOf(args) : undefined),
  dependents,
  limits,
  derive: (args) => deriveShare(args) as unknown as JsonObject,
  facts,
};
