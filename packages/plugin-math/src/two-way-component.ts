/**
 * `math/two_way@1` (decision 0043 §4). STUB v4: signature only (budget measurement).
 */
import type { ComponentDefinition, ComponentParameter } from "../../core/src/component-types.js";
import { PROBABILITY_SETS_PLUGIN_VERSION } from "./chance-component.js";

export const TWO_WAY_COMPONENT_ID = "math/two_way";
export const TWO_WAY_COMPONENT_FEATURE = "plugin:math/two-way@1";
const QUESTIONS = ["missing", "probability", "given"] as const;
const count = (name: string, meaning: string): ComponentParameter => ({ name, meaning, type: "integer", required: false, allowed: { min: 0, max: 100000 }, access: "hidden" });
const marks = (): ComponentParameter[] => [
  { name: "event", meaning: "probability, given: the event takes this category", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "given", meaning: "given: this category is the whole", type: "boolean", required: false, default: false, access: "hidden" },
];
const SIGNATURE: readonly ComponentParameter[] = [
  { name: "question", meaning: "what the question asks: missing (the counts not given), probability (the event's, of the whole table) or given (the event's, with the given row or column as the whole)", type: "choice", required: true, allowed: { choices: QUESTIONS }, access: "hidden" },
  { name: "rows", meaning: "the first variable's categories, one row each, with the counts the question gives", type: "rows", required: true, allowed: { min_rows: 2, max_rows: 3 }, access: "hidden",
    rows: { fields: [
      { name: "label", meaning: "the category", type: "text", required: true, allowed: { max_length: 24 }, access: "hidden" },
      count("first", "the count in the first column, when given"), count("second", "in the second column, when given"), count("third", "in the third column, when given"),
      count("total", "the row's total, when given"), ...marks(),
    ] } },
  { name: "columns", meaning: "the second variable's categories, one row each", type: "rows", required: true, allowed: { min_rows: 2, max_rows: 3 }, access: "hidden",
    rows: { fields: [
      { name: "label", meaning: "the category", type: "text", required: true, allowed: { max_length: 24 }, access: "hidden" },
      count("total", "the column's total, when given"), ...marks(),
    ] } },
  count("total", "the whole table's total, when given"),
  { name: "join", meaning: "probability: and (the marked row's and column's cell) or or (either)", type: "choice", required: false, default: "and", allowed: { choices: ["and", "or"] }, access: "hidden" },
  { name: "not", meaning: "the event is every count the marks do not take", type: "boolean", required: false, default: false, access: "hidden" },
  { name: "view", meaning: "table, or venn (two yes-or-no variables: two circles of counts)", type: "choice", required: false, default: "table", allowed: { choices: ["table", "venn"] }, access: "hidden" },
  { name: "whole", meaning: "the learner's: the table, or the given row or column, as the whole", type: "choice", required: false, default: "table", allowed: { choices: ["table", "given"] }, access: "adjustable", program: true, model: "none" },
  { name: "reveal", meaning: "the answer written; off, it is ?", type: "boolean", required: false, default: true, access: "adjustable" },
  { name: "title", meaning: "the picture's title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
];

/** The picture the card draws (decision 0043 §9): language-free; the view writes the words. STUB: filled on the build line. */
export interface TwoWayPicture {
  picture: "two_way";
  [key: string]: unknown;
}

export const TWO_WAY_COMPONENT: ComponentDefinition = {
  id: TWO_WAY_COMPONENT_ID, major: 1, feature: TWO_WAY_COMPONENT_FEATURE, plugin: { id: "math", version: PROBABILITY_SETS_PLUGIN_VERSION },
  meaning: "a two-way table of counts: missing counts filled in; the probability of a cell, a row or a column, and, or, not, or of one row or column as the whole",
  signature: SIGNATURE, labels: { whole: "整体", reveal: "写出答案" },
  valid: () => true, settle: () => ({ frame: {}, records: [] }), limits: () => undefined, derive: () => ({ picture: "two_way" }), facts: () => [],
};
