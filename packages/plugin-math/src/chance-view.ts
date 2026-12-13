/**
 * The chance card (decision 0043) as SVG, drawn on a `counters` card from a component card's derived picture and
 * its plan. The words are source texts the runtime localizes. STUB: filled on the build line.
 */
import type { CountersViewContext } from "./counters-svg.js";
import type { ChancePicture } from "./chance-component.js";
import type { ChancePlan } from "./chance-plan.js";

/** The card's own words, as source texts the runtime localizes. */
export const CHANCE_WORDS = {
  name: "机会",
} as const;

export function drawChance(svg: SVGSVGElement, picture: ChancePicture, plan: ChancePlan, context: CountersViewContext = {}): void {
  void svg; void picture; void plan; void context;
}
