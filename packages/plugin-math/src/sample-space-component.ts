/**
 * `math/sample_space@1` (decision 0043 §2). STUB v4: signature only (budget measurement).
 */
import type { ComponentDefinition, ComponentParameter } from "../../core/src/component-types.js";
import { EVENT_CONDITIONS, PROBABILITY_SETS_PLUGIN_VERSION } from "./chance-component.js";

export const SAMPLE_SPACE_COMPONENT_ID = "math/sample_space";
export const SAMPLE_SPACE_COMPONENT_FEATURE = "plugin:math/sample-space@1";
const QUESTIONS = ["count", "probability", "given"] as const;
export const SAMPLE_SPACE_LIMITS = Object.freeze({ outcomes: 12, count: 20 });
const stage = (name: string, meaning: string, required: boolean): ComponentParameter => ({
  name, meaning, type: "rows", required, allowed: { min_rows: 2, max_rows: SAMPLE_SPACE_LIMITS.outcomes }, access: "hidden",
  rows: { fields: [
    { name: "label", meaning: "the outcome as the question names it", type: "text", required: true, allowed: { max_length: 24 }, access: "hidden" },
    { name: "number", meaning: "its number, when it has one", type: "integer", required: false, allowed: { min: -1000, max: 1000 }, access: "hidden" },
    { name: "count", meaning: "how many of it (a bag's counters of this colour)", type: "integer", required: false, default: 1, allowed: { min: 1, max: SAMPLE_SPACE_LIMITS.count }, access: "hidden" },
    { name: "event", meaning: "the event takes it", type: "boolean", required: false, default: false, access: "hidden" },
    { name: "given", meaning: "given: the whole takes it", type: "boolean", required: false, default: false, access: "hidden" },
  ] },
});
const SIGNATURE: readonly ComponentParameter[] = [
  { name: "question", meaning: "what the question asks: count (how many outcomes), probability (the event's) or given (the event's, with the given outcomes as the whole)", type: "choice", required: true, allowed: { choices: QUESTIONS }, access: "hidden" },
  stage("first", "the first stage's outcomes, one row each (a coin, a die, a spinner, a bag or a list of choices)", true),
  stage("second", "the second stage's outcomes", true),
  stage("third", "a third stage's outcomes, when there is one", false),
  { name: "replace", meaning: "false: the stages are draws from one bag, not put back", type: "boolean", required: false, default: true, access: "hidden" },
  { name: "join", meaning: "how the stages' marked outcomes make the event: and (each marked stage's), or (any one)", type: "choice", required: false, default: "and", allowed: { choices: ["and", "or"] }, access: "hidden" },
  { name: "not", meaning: "the event is every outcome the marks do not make", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "combine", meaning: "the event by a number: none (the marks), or the first two stages' sum, product or difference", type: "choice", required: false, default: "none", allowed: { choices: ["none", "sum", "product", "difference"] }, access: "hidden" },
  { name: "condition", meaning: "with combine: the rule on that number", type: "choice", required: false, default: "equal", allowed: { choices: EVENT_CONDITIONS.filter((each) => each !== "marked") }, access: "hidden" },
  { name: "number", meaning: "the rule's number", type: "integer", required: false, allowed: { min: -1000, max: 1000 }, access: "hidden" },
  { name: "view", meaning: "grid (two stages) or tree", type: "choice", required: false, default: "grid", allowed: { choices: ["grid", "tree"] }, access: "hidden" },
  { name: "steps", meaning: "the learner's: how many outcomes are listed so far", type: "integer", required: false, allowed: { min: 0, max: 1728 }, access: "adjustable", program: true, model: "none" },
  { name: "whole", meaning: "the learner's: given: every outcome, or the given ones, as the whole", type: "choice", required: false, default: "all", allowed: { choices: ["all", "given"] }, access: "adjustable", program: true, model: "none" },
  { name: "reveal", meaning: "the answer written under the picture; off, it is ?", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the picture's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
];

/** The picture the card draws (decision 0043 §9): language-free; the view writes the words. STUB: filled on the build line. */
export interface SampleSpacePicture {
  picture: "sample_space";
  [key: string]: unknown;
}

export const SAMPLE_SPACE_COMPONENT: ComponentDefinition = {
  id: SAMPLE_SPACE_COMPONENT_ID, major: 1, feature: SAMPLE_SPACE_COMPONENT_FEATURE, plugin: { id: "math", version: PROBABILITY_SETS_PLUGIN_VERSION },
  meaning: "the outcomes of two or three stages as a grid or a tree: every outcome listed and counted, an event's outcomes marked, its probability, conditional",
  signature: SIGNATURE, labels: { steps: "步骤", whole: "整体", reveal: "写出答案" },
  valid: () => true, settle: () => ({ frame: {}, records: [] }), limits: () => undefined, derive: () => ({ picture: "sample_space" }), facts: () => [],
};
