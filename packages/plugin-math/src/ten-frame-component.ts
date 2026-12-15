/**
 * `math/ten_frame@1` (decision 0035 §1): one or two numbers up to 20 as counters in ten frames (or five frames), in two
 * colours, the last ones crossed out. Counters fill each frame's top row left to right, then its bottom row, frame
 * after frame; the second colour carries on where the first stops, so making ten shows by itself. The frames the
 * lesson's largest total needs are the card's frame (its room), kept while the learner changes the counts: a learner
 * total past that room draws more frames, smaller, in the same room. Taps on the picture change the same parameters
 * as the controls (§5).
 */
import type { ComponentAnswer, ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { COUNTERS_COMPONENTS_PLUGIN_VERSION, COUNTERS_LABEL_LENGTH, countText, settleBounds, settleDependent } from "./counters-common.js";

export const TEN_FRAME_COMPONENT_ID = "math/ten_frame";
export const TEN_FRAME_COMPONENT_FEATURE = "plugin:math/ten-frame@1";

/** Each colour's largest count, and the most that can be crossed out (both colours full). */
export const TEN_FRAME_LIMITS = Object.freeze({ count: 20, crossed: 40 });

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "first", meaning: "how many counters of the first colour, placed first", type: "integer", required: true, default: 7, allowed: { min: 0, max: TEN_FRAME_LIMITS.count }, access: "adjustable" },
  { name: "second", meaning: "how many counters of the second colour, placed after the first; 0 when there is one colour", type: "integer", required: false, default: 0, allowed: { min: 0, max: TEN_FRAME_LIMITS.count }, access: "adjustable" },
  { name: "crossed", meaning: "how many counters are crossed out (taken away): the last ones placed", type: "integer", required: false, default: 0, allowed: { min: 0, max: TEN_FRAME_LIMITS.crossed }, access: "adjustable" },
  { name: "frame_size", meaning: "ten frames (two rows of five) or five frames (one row of five)", type: "choice", required: false, default: "10", allowed: { choices: ["5", "10"] }, access: "hidden" },
  { name: "show_count", meaning: "the counts written under the frames: each colour, the total, and what is left", type: "boolean", required: false, default: false, access: "adjustable" },
  { name: "label", meaning: "what the counters stand for", type: "text", required: false, allowed: { max_length: COUNTERS_LABEL_LENGTH }, access: "hidden" },
];

const whole = (value: unknown, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
export const tenFrameSize = (args: JsonObject): 5 | 10 => (args.frame_size === "5" ? 5 : 10);
const firstOf = (args: JsonObject) => whole(args.first, 7);
const secondOf = (args: JsonObject) => whole(args.second, 0);
const totalOf = (args: JsonObject) => firstOf(args) + secondOf(args);
/** The counters crossed out as drawn: never more than there are. */
const crossedOf = (args: JsonObject) => Math.min(whole(args.crossed, 0), totalOf(args));

/** The frames a total needs: one at least; at most 4 ten frames or 8 five frames (40 counters). */
export function tenFramesFor(total: number, size: 5 | 10): number {
  return Math.max(1, Math.ceil(total / size));
}

const roomOf = (frame: JsonObject) => (typeof frame.frames === "number" ? frame.frames : 1);

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  // The lesson's counts only, never a learner's.
  const own = lesson ?? args;
  const size = tenFrameSize(own);
  const needed = tenFramesFor(totalOf(own), size);
  const before = previous ? roomOf(previous) : undefined;
  const frames = Math.max(before ?? 0, needed);
  const records: SettleRecord[] = [];
  if (before !== undefined && frames > before) records.push({ field: "frames", from: { frames: before }, to: { frames }, reason: "a count the lesson set needs more frames" });
  const written = whole(own.crossed, 0);
  const bounds: Record<string, { written: number; drawn: number }> = written > totalOf(own) ? { crossed: { written, drawn: totalOf(own) } } : {};
  const settled = settleBounds({ ...(previous ?? {}), frames }, previous, bounds, () => "more crossed out than there are counters: every counter is crossed out");
  return { frame: settled.frame, records: [...records, ...settled.records] };
}

function limits(args: JsonObject, _frame: JsonObject, address: ParameterAddress) {
  const name = address.parameter.name;
  if (name === "first" || name === "second") return { type: "integer" as const, min: 0, max: TEN_FRAME_LIMITS.count };
  // Up to the counters there are now.
  if (name === "crossed") return { type: "integer" as const, min: 0, max: totalOf(args) };
  if (name === "show_count") return { type: "boolean" as const };
  return undefined;
}

/** One cell of the frames, in filling order: its counter's colour (none: empty) and whether it is crossed out. */
export interface TenFrameCell { fill: "first" | "second" | null; crossed: boolean }

/** The picture (language-free): the frames drawn, each cell in filling order, and the counts the card writes. */
export interface TenFramePicture {
  picture: "ten_frame";
  frame_size: 5 | 10;
  /** Frames drawn: the room, or more when the learner's total needs them (drawn smaller in the same room). */
  frames: number;
  /** The frames the card's size holds (the lesson's largest total). */
  room: number;
  cells: TenFrameCell[];
  counts: { first: number; second: number; total: number; crossed: number; left: number };
  show_count: boolean;
  label?: string;
}

export function deriveTenFrame(args: JsonObject, frame: JsonObject): TenFramePicture {
  const size = tenFrameSize(args);
  const first = firstOf(args), second = secondOf(args), total = first + second, crossed = crossedOf(args);
  const room = roomOf(frame);
  const frames = Math.max(room, tenFramesFor(total, size));
  const cells = Array.from({ length: frames * size }, (_, index): TenFrameCell => ({
    fill: index < first ? "first" : index < total ? "second" : null,
    // The last counters placed are the ones crossed out.
    crossed: index < total && index >= total - crossed,
  }));
  return {
    picture: "ten_frame", frame_size: size, frames, room, cells,
    counts: { first, second, total, crossed, left: total - crossed },
    show_count: args.show_count === true,
    ...(typeof args.label === "string" ? { label: args.label } : {}),
  };
}

function facts(args: JsonObject): ComponentFact[] {
  const total = totalOf(args), left = total - crossedOf(args), toTen = (10 - (total % 10)) % 10;
  return [
    { name: "total", value: total, text: countText(total), meaning: "how many counters there are, both colours together" },
    { name: "left", value: left, text: countText(left), meaning: "how many counters are left when the crossed-out ones are taken away" },
    { name: "to_ten", value: toTen, text: countText(toTen), meaning: "how many more counters make the next ten (0 when the total is a whole number of tens)" },
  ];
}

/**
 * A tap changes the counts, not a place (§5): the counters always lie in filling order. An empty cell adds a counter
 * (to the first colour while there is no second, else to the second); a counter crosses out one more; a crossed-out
 * counter crosses out one fewer. A change past the controls' limits (a colour at 20) is left alone by the runtime.
 */
function tap(args: JsonObject, _frame: JsonObject, piece: { kind: string; place: number }) {
  const crossed = crossedOf(args);
  if (piece.kind === "empty") return secondOf(args) === 0 ? { path: "first", value: firstOf(args) + 1 } : { path: "second", value: secondOf(args) + 1 };
  if (piece.kind === "counter") return { path: "crossed", value: crossed + 1 };
  if (piece.kind === "crossed") return { path: "crossed", value: crossed - 1 };
  return undefined;
}

/**
 * The values the frame holds back for a learner to type (decision 0044): the counts it writes under the frames when
 * `show_count` is on. Each is a whole number, judged as any number is.
 */
const TEN_FRAME_ANSWERS = [
  { fact: "left", meaning: "how many counters are left when the crossed-out ones are taken away", label: "剩下几个", form: "number", hides: ["show_count"] },
  { fact: "to_ten", meaning: "how many more counters make the next ten; a whole number of tens (10, 20) has none to make", label: "再放几个凑满十", form: "number", hides: ["show_count"], nonzero: true },
  { fact: "total", meaning: "how many counters there are, both colours together", label: "一共几个", form: "number", hides: ["show_count"] },
] as const satisfies readonly ComponentAnswer[];

export const TEN_FRAME_COMPONENT: ComponentDefinition = {
  id: TEN_FRAME_COMPONENT_ID,
  major: 1,
  feature: TEN_FRAME_COMPONENT_FEATURE,
  plugin: { id: "math", version: COUNTERS_COMPONENTS_PLUGIN_VERSION },
  meaning: "counters in ten frames (or five frames) for one or two numbers up to 20 each, in two colours, the last ones crossed out",
  signature: SIGNATURE,
  labels: { first: "红", second: "蓝", crossed: "划掉", show_count: "写出个数" },
  answers: TEN_FRAME_ANSWERS,
  // Everything within the signature's allowed values is drawn (§1); more crossed out than there are counters is settled.
  valid: () => true,
  settle,
  // Lowering a count below what is crossed out crosses out every counter left, and no more: a counter added later is
  // never crossed out already (review of #164).
  dependents: (args, changed) => {
    const records: SettleRecord[] = [];
    const next = changed === "first" || changed === "second"
      ? settleDependent(args, records, "crossed", (value) => Math.min(value, totalOf(args)), "the counters were fewer than those crossed out: every one left is crossed out")
      : args;
    return { args: next, records };
  },
  limits,
  derive: (args, frame) => deriveTenFrame(args, frame) as unknown as JsonObject,
  facts,
  tap,
};
