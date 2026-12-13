/**
 * `math/venn@1` (decision 0043 §3). STUB v4: signature only (budget measurement).
 */
import type { ComponentDefinition, ComponentParameter } from "../../core/src/component-types.js";
import { PROBABILITY_SETS_PLUGIN_VERSION } from "./chance-component.js";

export const VENN_COMPONENT_ID = "math/venn";
export const VENN_COMPONENT_FEATURE = "plugin:math/venn@1";
const QUESTIONS = ["sort", "place", "rule"] as const;
export const VENN_RULES = Object.freeze(["stated", "factor_of", "multiple_of", "prime", "even", "odd", "square", "four_sides", "right_angle", "parallel_sides", "equal_sides", "symmetry", "regular"] as const);
export const VENN_SHAPES = Object.freeze(["square", "rectangle", "rhombus", "parallelogram", "trapezoid", "kite", "equilateral", "isosceles", "right_triangle", "scalene", "pentagon", "hexagon", "circle"] as const);
export const VENN_LIMITS = Object.freeze({ sets: 3, items: 20 });
const SIGNATURE: readonly ComponentParameter[] = [
  { name: "question", meaning: "what the question asks: sort (every item placed), place (the asked item's region) or rule (the sets' rules hidden: guess my rule)", type: "choice", required: true, allowed: { choices: QUESTIONS }, access: "hidden" },
  { name: "sets", meaning: "the sets, one row each (one to three)", type: "rows", required: true, allowed: { min_rows: 1, max_rows: VENN_LIMITS.sets }, access: "hidden",
    rows: { fields: [
      { name: "label", meaning: "the set's name as the question writes it", type: "text", required: true, allowed: { max_length: 40 }, access: "hidden" },
      { name: "rule", meaning: "what puts an item in it: stated (each item says), a rule on the items' numbers, or a shape property", type: "choice", required: true, allowed: { choices: VENN_RULES }, access: "hidden" },
      { name: "number", meaning: "factor_of, multiple_of: the number", type: "integer", required: false, allowed: { min: 1, max: 1000 }, access: "hidden" },
    ] } },
  { name: "items", meaning: "the items, one row each", type: "rows", required: true, allowed: { min_rows: 1, max_rows: VENN_LIMITS.items }, access: "hidden",
    rows: { fields: [
      { name: "label", meaning: "the item as the question writes it", type: "text", required: true, allowed: { max_length: 24 }, access: "hidden" },
      { name: "number", meaning: "a number item: the number", type: "integer", required: false, allowed: { min: -100000, max: 100000 }, access: "hidden" },
      { name: "shape", meaning: "a shape item: the shape", type: "choice", required: false, allowed: { choices: VENN_SHAPES }, access: "hidden" },
      { name: "in_first", meaning: "a stated first set holds it", type: "boolean", required: false, default: false, access: "hidden" },
      { name: "in_second", meaning: "a stated second set holds it", type: "boolean", required: false, default: false, access: "hidden" },
      { name: "in_third", meaning: "a stated third set holds it", type: "boolean", required: false, default: false, access: "hidden" },
      { name: "asked", meaning: "place: the item whose region is asked", type: "boolean", required: false, default: false, access: "hidden" },
    ] } },
  { name: "view", meaning: "loops, or carroll (two sets, a table)", type: "choice", required: false, default: "loops", allowed: { choices: ["loops", "carroll"] }, access: "hidden" },
  { name: "placed", meaning: "the learner's: how many items are placed so far", type: "integer", required: false, allowed: { min: 0, max: VENN_LIMITS.items }, access: "adjustable", program: true, model: "none" },
  { name: "labels", meaning: "the learner's: rule: the sets' rules shown", type: "boolean", required: false, default: false, access: "adjustable", program: true, model: "none" },
  { name: "reveal", meaning: "the answer written: each item's region, the asked item's region, or the rules", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the picture's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
];

/** The picture the card draws (decision 0043 §9): language-free; the view writes the words. STUB: filled on the build line. */
export interface VennPicture {
  picture: "venn";
  [key: string]: unknown;
}

export const VENN_COMPONENT: ComponentDefinition = {
  id: VENN_COMPONENT_ID, major: 1, feature: VENN_COMPONENT_FEATURE, plugin: { id: "math", version: PROBABILITY_SETS_PLUGIN_VERSION },
  meaning: "a Venn or Carroll diagram sorting items into one to three sets, overlapping or nested",
  signature: SIGNATURE, labels: { placed: "放入", labels: "标签", reveal: "写出答案" },
  valid: () => true, settle: () => ({ frame: {}, records: [] }), limits: () => undefined, derive: () => ({ picture: "venn" }), facts: () => [],
};
