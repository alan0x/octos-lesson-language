/**
 * A data-chart component's control steps (review of #160): every value the lesson writes, and every value the body
 * gives by default, is exactly on its control's step, so the learner can always return to it and a practice target on
 * it is never refused as "between two steps". The step is the chart's own (a nice step for the axis), or the finest
 * nice step below it that the values need: the data's own resolution.
 */
import type { SettleRecord } from "../../core/src/component-types.js";
import type { JsonObject } from "../../core/src/types.js";

/** Whether `value` is a whole number of steps from `origin` (as the core counts a control's steps). */
export function onControlStep(value: number, origin: number, step: number): boolean {
  const count = (value - origin) / step;
  return Math.abs(count - Math.round(count)) < 1e-6;
}

/**
 * The largest step, `start` or a finer nice step (5, 2, 1 times a power of ten), that puts every value a whole number
 * of steps from `origin`. Every finite decimal of up to twelve significant digits has one.
 */
export function controlStep(values: readonly number[], origin: number, start: number): number {
  const finite = values.filter((value) => Number.isFinite(value));
  if (finite.every((value) => onControlStep(value, origin, start))) return start;
  const top = Math.floor(Math.log10(start) + 1e-9);
  for (let exponent = top; exponent >= top - 24; exponent -= 1) {
    for (const multiple of [5, 2, 1]) {
      const step = Number((multiple * 10 ** exponent).toPrecision(12));
      if (step >= start - start * 1e-12) continue;
      if (finite.every((value) => onControlStep(value, origin, step))) return step;
    }
  }
  return start;
}

/**
 * The values a control's new step must hold on a lesson's set, besides the lesson's: the old control's start and its
 * first step, so every value on the old steps (a learner's, kept on the card) stays on the new ones, and the step
 * never gets coarser when the axis widens.
 */
export const oldSteps = (origin: number, step: number): number[] => [origin, Number((origin + step).toPrecision(12))];

/**
 * The frame's `unit`, the step of a value control, kept only where the chart's own step (`base`) does not hold the
 * lesson's values (so a chart whose values are on its steps keeps its frame as before). On a lesson's set the old
 * steps stay steps (`was`: the old control's start and step): it only gets finer, recorded.
 */
export function settleControlUnit(frame: JsonObject, previous: JsonObject | undefined, values: readonly number[], origin: number, base: number, was?: { origin: number; step: number }): { frame: JsonObject; records: SettleRecord[] } {
  const before = previous && typeof previous.unit === "number" ? previous.unit : undefined;
  const unit = controlStep([...values, ...(was ? oldSteps(was.origin, was.step) : [])], origin, Math.min(base, was?.step ?? base));
  const { unit: _old, ...rest } = frame;
  if (unit === base && before === undefined) return { frame: rest, records: [] };
  return {
    frame: { ...rest, unit },
    records: was && unit !== was.step
      ? [{ field: "unit", from: { unit: was.step }, to: { unit }, reason: "a value the lesson set lies between the control's steps" }]
      : [],
  };
}
