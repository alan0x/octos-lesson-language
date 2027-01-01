/**
 * `math/protractor@1` (decision 0041 §5): one angle and a protractor laid on its first arm. The model writes the angle
 * as the question writes it and says what the question asks: `measure` (the angle is drawn; reading the protractor is
 * the question) or `draw` (the angle is given; the learner turns the second arm to it from `arm`). The program places
 * both arms, works out which scale reads the angle (the one whose 0 lies on the first arm), names the angle's kind,
 * writes a reflex angle on a half protractor as 360° − x, and keeps the degrees as "?" while `reveal` is off.
 */
import type { ComponentDefinition, ComponentFact, ComponentParameter, ParameterAddress, SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";
import { MEASURE_PLUGIN_VERSION, readMeasure } from "./measure-common.js";

export const PROTRACTOR_COMPONENT_ID = "math/protractor";
export const PROTRACTOR_COMPONENT_FEATURE = "plugin:math/protractor@1";

const QUESTIONS = ["measure", "draw"] as const;
type Question = typeof QUESTIONS[number];
const SCALES = ["both", "one", "none"] as const;
type Scale = typeof SCALES[number];
/** An angle's kind (§9): its words are the view's (零角, 锐角 …; zero, acute …). */
export type AngleKind = "zero" | "acute" | "right" | "obtuse" | "straight" | "reflex" | "full";
/** Which ring of numbers reads the angle (§5): inner counts from 0 on the right, outer from 0 on the left. */
export type ProtractorRing = "inner" | "outer";

const DEGREES = { min: 0, max: 360 };
const HOW_TO = "write the angle in degrees as the question writes it, such as 35, 35° or 127.5";

const SIGNATURE: readonly ComponentParameter[] = [
  { name: "question", meaning: "what the question asks: measure (the angle is drawn; reading the protractor is the question) or draw (the angle is given; the learner turns the second arm to it)", type: "choice", required: true, allowed: { choices: QUESTIONS }, access: "hidden" },
  { name: "angle", meaning: "the angle in degrees, as the question writes it (35, 35°, 250)", type: "exact", required: true, allowed: DEGREES, access: "adjustable" },
  { name: "first_arm", meaning: "the arm the angle opens from: right (pointing right) or left (pointing left); the angle opens upward from it", type: "choice", required: false, default: "right", allowed: { choices: ["right", "left"] }, access: "hidden" },
  { name: "scale", meaning: "the protractor's numbers: both (inner and outer), one (only the one that reads the angle) or none (marks only)", type: "choice", required: false, default: "both", allowed: { choices: SCALES }, access: "hidden" },
  { name: "full_circle", meaning: "a full-circle protractor (an angle past 180° read directly) instead of a half one", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "arm", meaning: "for draw, where the second arm starts before the learner turns it, in degrees from the first arm (0: lying on it)", type: "exact", required: false, default: 0, allowed: DEGREES, access: "adjustable" },
  { name: "name", meaning: "the angle's name (∠ABC)", type: "text", required: false, allowed: { max_length: 24 }, access: "hidden" },
  { name: "reveal", meaning: "the answer shown: measure writes the degrees; draw adds the right arm as a dashed line. Off, the degrees are ? and draw shows only the learner's arm", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the protractor's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
  // The program's (§8): the degrees as written when reading them changed them (400 → 40, −30 → 30), and whether a unit
  // mark other than ° was written after a number.
  { name: "angle_written", meaning: "the program's: the angle as written, when reading it took away whole turns or a minus sign", type: "number", required: false, access: "hidden", program: true },
  { name: "arm_written", meaning: "the program's: the arm as written, when reading it took away whole turns or a minus sign", type: "number", required: false, access: "hidden", program: true },
  { name: "mark_note", meaning: "the program's: foreign when a unit mark other than ° was written after a number", type: "choice", required: false, default: "", allowed: { choices: ["", "foreign"] }, access: "hidden", program: true },
];

const questionOf = (args: JsonObject): Question => (args.question === "draw" ? "draw" : "measure");
const scaleOf = (args: JsonObject): Scale => ((SCALES as readonly string[]).includes(String(args.scale)) ? args.scale as Scale : "both");
const firstArmOf = (args: JsonObject): "right" | "left" => (args.first_arm === "left" ? "left" : "right");
const degreesOf = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(360, value)) : 0);

/**
 * Degrees as written into 0 to 360 (§8): a minus sign taken away, then whole turns (400 → 40, −30 → 30, 720 → 360);
 * 360 itself stays 360 (a full turn).
 */
export function inTurn(value: number): number {
  const positive = Math.abs(value);
  if (positive <= 360) return positive;
  const rest = positive % 360;
  return rest === 0 ? 360 : rest;
}

/** Degrees as the card and the facts write them: 35°, 37.5°, 12.25°. */
export const degreeText = (degrees: number): string => `${Number((Math.round(degrees * 1000) / 1000).toFixed(3))}°`;

/** An angle's kind (§9). */
export function angleKind(degrees: number): AngleKind {
  if (degrees === 0) return "zero";
  if (degrees < 90) return "acute";
  if (degrees === 90) return "right";
  if (degrees < 180) return "obtuse";
  if (degrees === 180) return "straight";
  if (degrees < 360) return "reflex";
  return "full";
}

/** The ring whose 0 lies on the first arm (§5): pointing right, the inner ring; pointing left, the outer. */
export const ringOf = (firstArm: "right" | "left"): ProtractorRing => (firstArm === "right" ? "inner" : "outer");

/** Angles and arms as text (§2), each read into 0 to 360 with a note when reading changed it. */
function read(args: JsonObject, fail: (path: string, message: string) => never, at: string): JsonObject {
  const out: JsonObject = { ...args };
  for (const name of ["angle", "arm"] as const) {
    const value = args[name];
    if (typeof value !== "string") continue;
    const measure = readMeasure(value, ["°"]);
    if ("problem" in measure) fail(`${at}/${name}`, `'${name}' is "${value}": ${HOW_TO}`);
    const written = (measure as { value: number }).value;
    const degrees = inTurn(written);
    out[name] = degrees;
    if (degrees !== written) out[`${name}_written`] = written;
    else delete out[`${name}_written`];
    if ((measure as { foreign?: boolean }).foreign) out.mark_note = "foreign";
  }
  return out;
}

/**
 * The arm of `draw` never starts at the answer (§8): written so at the call, it starts at 0 (or 90 when the angle is 0),
 * recorded. Only at the call: a lesson that later sets the arm to the angle is showing the answer.
 */
function dependents(args: JsonObject, changed: string | undefined): { args: JsonObject; records: SettleRecord[] } {
  // A note of how a value was written goes with that value: a later set to another number leaves it behind.
  if (changed === "angle" || changed === "arm") {
    const written = args[`${changed}_written`];
    if (typeof written === "number" && inTurn(written) !== args[changed]) {
      const { [`${changed}_written`]: _gone, ...rest } = args;
      return { args: rest, records: [] };
    }
    return { args, records: [] };
  }
  if (changed !== undefined || questionOf(args) !== "draw") return { args, records: [] };
  const angle = degreesOf(args.angle), arm = degreesOf(args.arm ?? 0);
  if (arm !== angle) return { args, records: [] };
  const start = angle === 0 ? 90 : 0;
  return { args: { ...args, arm: start }, records: [{ field: "arm", from: { arm }, to: { arm: start }, reason: "the arm started at the answer" }] };
}

/** How far the learner's slider turns (§5, §7): to 180 on a lesson within a half turn, to 360 past it or on a full circle. */
const spanFor = (own: JsonObject): 180 | 360 => (own.full_circle === true || degreesOf(own.angle) > 180 || degreesOf(own.arm ?? 0) > 180 ? 360 : 180);

function settle(args: JsonObject, previous: JsonObject | undefined, lesson?: JsonObject): { frame: JsonObject; records: SettleRecord[] } {
  const own = lesson ?? args;
  const before = previous ?? {};
  const records: SettleRecord[] = [];
  // The span only grows (§6): the lesson's own set can widen it, never a learner's value, never back.
  const span = Math.max(spanFor(own), typeof before.span === "number" ? before.span : 0) as 180 | 360;
  if (typeof before.span === "number" && span > before.span) {
    records.push({ field: "span", from: { span: before.span }, to: { span }, reason: "the lesson's angle is past a half turn: the slider turns to 360 and the lower half is kept" });
  }
  // Records belong to the lesson's own values, once: at the call, or when the lesson's set brings them about.
  const notes: JsonObject = {};
  for (const name of ["angle", "arm"] as const) {
    const written = own[`${name}_written`];
    if (typeof written !== "number") continue;
    notes[`${name}_written`] = written;
    if (before[`${name}_written`] !== written) {
      records.push({ field: name, from: { [name]: written }, to: { [name]: degreesOf(own[name]) }, reason: written < 0 ? "the minus sign and any whole turns were taken away: a protractor turns from 0 to 360" : "whole turns were taken away: a protractor turns from 0 to 360" });
    }
  }
  if (own.mark_note === "foreign") {
    notes.mark_note = "foreign";
    if (before.mark_note !== "foreign") records.push({ field: "angle", from: { mark: "foreign" }, to: { mark: "°" }, reason: "a unit mark other than ° was written: the number was read alone" });
  }
  return { frame: { span, ...notes }, records };
}

/** The learner's slider (§7): the angle of `measure`, the arm of `draw`, a degree at a time. */
function limits(args: JsonObject, frame: JsonObject, address: ParameterAddress) {
  const name = address.parameter.name;
  if (name === "reveal") return { type: "boolean" as const };
  const question = questionOf(args);
  if ((name === "angle" && question === "measure") || (name === "arm" && question === "draw")) {
    return { type: "number" as const, min: 0, max: frame.span === 360 ? 360 : 180, step: 1 };
  }
  return undefined;
}

/** The picture (language-free): the protractor, the arms, the angle's arc and the lines under it. */
export interface ProtractorPicture {
  picture: "protractor";
  question: Question;
  first_arm: "right" | "left";
  scale: Scale;
  full_circle: boolean;
  /** The ring that reads the angle (its 0 on the first arm). */
  ring: ProtractorRing;
  /** The slider's span, from the lesson: 360 keeps the lower half and the 360° − x line on a half protractor. */
  span: 180 | 360;
  /** The angle the second arm makes now, from the first arm (the learner's arm for `draw`). */
  degrees: number;
  /** A half protractor turned over to the lower side, reading the smaller angle (the angle now is past 180°). */
  flipped: boolean;
  /** `draw` with `reveal` on: the right arm, dashed. */
  answer?: number;
  /** The line under the protractor: the degrees and their kind (measure; ? while hidden) or the angle to draw. */
  readout: { degrees: number; kind: AngleKind; hidden: boolean };
  /** A reflex angle on a half protractor: 360° − the smaller angle; ? while hidden. Undefined when no such line is kept. */
  reflex?: { smaller: number; degrees: number; hidden: boolean; shown: boolean };
  name?: string;
  /** The card's heading (the board writes it above the picture, as a counters card's label). */
  label?: string;
}

export function deriveProtractor(args: JsonObject, frame: JsonObject): ProtractorPicture {
  const question = questionOf(args);
  const reveal = args.reveal !== false;
  const angle = degreesOf(args.angle);
  const degrees = question === "draw" ? degreesOf(args.arm ?? 0) : angle;
  const full = args.full_circle === true;
  const span = frame.span === 360 ? 360 : 180;
  // The line under the protractor writes the question's angle: the one measured (the learner's, as it turns) or the one to draw.
  const written = question === "draw" ? angle : degrees;
  const hidden = question === "measure" && !reveal;
  return {
    picture: "protractor",
    question,
    first_arm: firstArmOf(args),
    scale: scaleOf(args),
    full_circle: full,
    ring: ringOf(firstArmOf(args)),
    span,
    degrees,
    flipped: !full && degrees > 180,
    ...(question === "draw" && reveal ? { answer: angle } : {}),
    readout: { degrees: written, kind: angleKind(written), hidden },
    ...(!full && span === 360 ? { reflex: { smaller: 360 - written, degrees: written, hidden, shown: written > 180 } } : {}),
    ...(typeof args.name === "string" ? { name: args.name } : {}),
    ...(typeof args.title === "string" ? { label: args.title } : {}),
  };
}

const KIND_MEANING: Record<AngleKind, string> = {
  zero: "zero angle (零角)", acute: "acute (锐角)", right: "right angle (直角)", obtuse: "obtuse (钝角)",
  straight: "straight angle (平角)", reflex: "reflex (优角)", full: "full turn (周角)",
};

/** The reflex line as the card writes it: 360° − 110° = 250°. */
export const reflexSentence = (degrees: number): string => `360° − ${degreeText(360 - degrees)} = ${degreeText(degrees)}`;

function facts(args: JsonObject): ComponentFact[] {
  const angle = degreesOf(args.angle);
  const kind = angleKind(angle);
  const ring = ringOf(firstArmOf(args));
  const full = args.full_circle === true;
  return [
    { name: "angle", value: angle, text: degreeText(angle), meaning: "the angle between the arms" },
    { name: "kind", value: kind, text: KIND_MEANING[kind].split(" (")[0]!, meaning: `the angle's kind: ${KIND_MEANING[kind]}` },
    { name: "scale_read", value: ring, text: ring, meaning: `the ring of numbers that reads the angle: the ${ring} one, whose 0 lies on the first arm (pointing ${firstArmOf(args)})` },
    { name: "other", value: 360 - angle, text: degreeText(360 - angle), meaning: "the other angle round the vertex (360° take away the angle)" },
    ...(!full && angle > 180 ? [{ name: "reflex_sentence", value: angle, text: reflexSentence(angle), meaning: "on a half protractor, the smaller angle is measured and taken from 360°" } as ComponentFact] : []),
    ...(questionOf(args) === "draw" ? [{ name: "arm", value: degreesOf(args.arm ?? 0), text: degreeText(degreesOf(args.arm ?? 0)), meaning: "where the arm to turn points now, in degrees from the first arm" } as ComponentFact] : []),
  ];
}

/** The slider's value in degrees (§13), and ? while it is the hidden answer of a `measure`. */
function valueText(args: JsonObject, _frame: JsonObject, address: ParameterAddress, value: unknown): string | undefined {
  const name = address.parameter.name;
  if (name !== "angle" && name !== "arm") return undefined;
  if (name === "angle" && questionOf(args) === "measure" && args.reveal === false) return "?";
  return degreeText(degreesOf(value));
}

export const PROTRACTOR_COMPONENT: ComponentDefinition = {
  id: PROTRACTOR_COMPONENT_ID,
  major: 1,
  feature: PROTRACTOR_COMPONENT_FEATURE,
  plugin: { id: "math", version: MEASURE_PLUGIN_VERSION },
  meaning: "one angle with a protractor laid on its first arm, inner and outer scales; the question measures the angle or draws it, and a reflex angle is read as 360° take away the smaller one",
  signature: SIGNATURE,
  labels: { angle: "角度", arm: "画的角", reveal: "写出答案" },
  valid: () => true,
  dependents,
  settle,
  limits,
  derive: (args, frame) => deriveProtractor(args, frame) as unknown as JsonObject,
  written: {
    read,
    text: (args, path) => (path === "angle" || path === "arm" ? degreeText(degreesOf(args[path] ?? 0)) : undefined),
  },
  facts,
  valueText,
  // Reading the protractor is `measure`'s question, and the slider stands at the answer; turning the arm is `draw`'s.
  withholds: (args) => (args.reveal === false && questionOf(args) === "measure" ? ["angle"] : undefined),
};
