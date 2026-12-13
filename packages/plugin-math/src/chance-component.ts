/**
 * `math/chance@1` (decision 0043 §1). STUB v4: signature only (budget measurement).
 */
import type { ComponentDefinition, ComponentParameter } from "../../core/src/component-types.js";

export const CHANCE_COMPONENT_ID = "math/chance";
export const CHANCE_COMPONENT_FEATURE = "plugin:math/chance@1";
/** Decision 0043: probability and sets arrive in math 0.26.0. */
export const PROBABILITY_SETS_PLUGIN_VERSION = "0.26.0";
export const EVENT_CONDITIONS = Object.freeze(["marked", "even", "odd", "prime", "at_least", "at_most", "more_than", "less_than", "equal", "multiple_of"] as const);
const QUESTIONS = ["probability", "compare", "draw", "trials"] as const;
const DEVICES = ["spinner", "bag", "die", "coin"] as const;
export const OUTCOME_COLOURS = Object.freeze(["red", "blue", "green", "yellow", "orange", "purple", "pink", "brown", "black", "white", "grey"] as const);
export const CHANCE_LIMITS = Object.freeze({ outcomes: 12, count: 40, run: 200 });
const OUTCOME_FIELDS: ComponentParameter[] = [
  { name: "label", meaning: "the outcome as the question names it", type: "text", required: true, allowed: { max_length: 24 }, access: "hidden" },
  { name: "colour", meaning: "a counter's or section's colour, when the question gives one", type: "choice", required: false, allowed: { choices: OUTCOME_COLOURS }, access: "hidden" },
  { name: "number", meaning: "the outcome's number, when it has one (a die's face, a numbered section)", type: "integer", required: false, allowed: { min: -1000, max: 1000 }, access: "hidden" },
  { name: "count", meaning: "how many of it: a bag's counters of this colour, a spinner's equal sections", type: "integer", required: false, default: 1, allowed: { min: 1, max: CHANCE_LIMITS.count }, access: "hidden" },
  { name: "event", meaning: "the event takes this outcome", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "device", meaning: "compare: 2 for the second device's outcomes", type: "integer", required: false, default: 1, allowed: { min: 1, max: 2, values: [1, 2] }, access: "hidden" },
  { name: "drawn", meaning: "draw: how many of it the question takes out", type: "integer", required: false, default: 0, allowed: { min: 0, max: CHANCE_LIMITS.count }, access: "hidden" },
  { name: "taken", meaning: "the learner's: how many of it are drawn out by tapping", type: "integer", required: false, default: 0, allowed: { min: 0, max: CHANCE_LIMITS.count }, access: "adjustable", program: true, model: "none" },
];
const SIGNATURE: readonly ComponentParameter[] = [
  { name: "question", meaning: "what the question asks: probability, compare (two devices, one event), draw (counters taken out and not put back) or trials (the device used many times)", type: "choice", required: true, allowed: { choices: QUESTIONS }, access: "hidden" },
  { name: "device", meaning: "spinner, bag (of counters), die or coin", type: "choice", required: true, allowed: { choices: DEVICES }, access: "hidden" },
  { name: "outcomes", meaning: "every outcome of the device, one row each: a die's faces, a coin's two sides, each colour in the bag, each label on the spinner; compare: the second device's too", type: "rows", required: true, allowed: { min_rows: 2, max_rows: 2 * CHANCE_LIMITS.outcomes }, access: "hidden", rows: { fields: OUTCOME_FIELDS } },
  { name: "second_device", meaning: "compare: the second device, when it is another kind", type: "choice", required: false, allowed: { choices: DEVICES }, access: "hidden" },
  { name: "condition", meaning: "the event: marked (the outcomes with event), or a rule on the outcomes' numbers", type: "choice", required: false, default: "marked", allowed: { choices: EVENT_CONDITIONS }, access: "hidden" },
  { name: "number", meaning: "the rule's number (at least 5: 5)", type: "integer", required: false, allowed: { min: -1000, max: 1000 }, access: "hidden" },
  { name: "trials", meaning: "the learner's: how many results of the fixed run are shown", type: "integer", required: false, default: 0, allowed: { min: 0, max: CHANCE_LIMITS.run }, access: "adjustable", program: true, model: "none" },
  { name: "reveal", meaning: "the answer written under the picture; off, it is ?", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the picture's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
];

/** The picture the card draws (decision 0043 §9): language-free; the view writes the words. STUB: filled on the build line. */
export interface ChancePicture {
  picture: "chance";
  [key: string]: unknown;
}

export const CHANCE_COMPONENT: ComponentDefinition = {
  id: CHANCE_COMPONENT_ID, major: 1, feature: CHANCE_COMPONENT_FEATURE, plugin: { id: "math", version: PROBABILITY_SETS_PLUGIN_VERSION },
  meaning: "a spinner, bag of counters, die or coin: an event's probability, two devices compared, a draw without replacement, or repeated trials",
  signature: SIGNATURE, labels: { trials: "次数", taken: "摸出", reveal: "写出答案" },
  valid: () => true, settle: () => ({ frame: {}, records: [] }), limits: () => undefined, derive: () => ({ picture: "chance" }), facts: () => [],
};
