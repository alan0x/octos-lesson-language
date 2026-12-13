/**
 * The sample space card (decision 0043) as SVG, drawn on a `counters` card from a component card's derived picture and
 * its plan. The words are source texts the runtime localizes. STUB: filled on the build line.
 */
import type { CountersViewContext } from "./counters-svg.js";
import type { SampleSpacePicture } from "./sample-space-component.js";
import type { SampleSpacePlan } from "./sample-space-plan.js";

/** The card's own words, as source texts the runtime localizes. */
export const SAMPLE_SPACE_WORDS = {
  name: "所有结果",
} as const;

export function drawSampleSpace(svg: SVGSVGElement, picture: SampleSpacePicture, plan: SampleSpacePlan, context: CountersViewContext = {}): void {
  void svg; void picture; void plan; void context;
}
