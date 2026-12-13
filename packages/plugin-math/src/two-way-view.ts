/**
 * The two way card (decision 0043) as SVG, drawn on a `counters` card from a component card's derived picture and
 * its plan. The words are source texts the runtime localizes. STUB: filled on the build line.
 */
import type { CountersViewContext } from "./counters-svg.js";
import type { TwoWayPicture } from "./two-way-component.js";
import type { TwoWayPlan } from "./two-way-plan.js";

/** The card's own words, as source texts the runtime localizes. */
export const TWO_WAY_WORDS = {
  name: "双向表",
} as const;

export function drawTwoWay(svg: SVGSVGElement, picture: TwoWayPicture, plan: TwoWayPlan, context: CountersViewContext = {}): void {
  void svg; void picture; void plan; void context;
}
