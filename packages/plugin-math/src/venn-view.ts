/**
 * The venn card (decision 0043) as SVG, drawn on a `counters` card from a component card's derived picture and
 * its plan. The words are source texts the runtime localizes. STUB: filled on the build line.
 */
import type { CountersViewContext } from "./counters-svg.js";
import type { VennPicture } from "./venn-component.js";
import type { VennPlan } from "./venn-plan.js";

/** The card's own words, as source texts the runtime localizes. */
export const VENN_WORDS = {
  name: "韦恩图",
} as const;

export function drawVenn(svg: SVGSVGElement, picture: VennPicture, plan: VennPlan, context: CountersViewContext = {}): void {
  void svg; void picture; void plan; void context;
}
