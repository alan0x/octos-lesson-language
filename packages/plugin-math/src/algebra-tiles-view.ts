/**
 * The algebra tiles card (decision 0042 §5, §12, §13) as SVG, on a `counters` card from a component card's derived
 * picture and its plan: the step's name, the tray with the step's tiles (two expressions each under its caption), and
 * the line under it. The step names and "拿走" are source texts the runtime localizes; expressions are written the same
 * in every language.
 */
import { element, textAt, words, type CountersViewContext } from "./counters-svg.js";
import { tilesSentence, type AlgebraTilesPicture } from "./algebra-tiles-component.js";
import type { AlgebraTilesPlan } from "./algebra-tiles-plan.js";
import { drawGroups } from "./tiles-view.js";

/** The card's own words, as source texts the runtime localizes (the step names are `ALGEBRA_TILES_STEPS`). */
export const ALGEBRA_TILES_WORDS = {
  algebraTiles: "代数块",
  take: "拿走 {expression}",
} as const;

export function drawAlgebraTiles(svg: SVGSVGElement, picture: AlgebraTilesPicture, plan: AlgebraTilesPlan, context: CountersViewContext): void {
  const name = textAt(svg, plan.width / 2, plan.name.y + plan.name.height / 2, 16, "tiles-step");
  words(context, name, (text) => { name.textContent = `${picture.step + 1} / ${picture.last + 1}  ${text(picture.name)}`; });
  svg.append(element("rect", { x: plan.tray.x, y: plan.tray.y, width: plan.tray.width, height: plan.tray.height, rx: 10 }, "tiles-tray"));
  plan.zones.forEach((zone, index) => {
    if (index) svg.append(element("line", { x1: plan.tray.x + 8, y1: (zone.caption ?? { y: zone.at.y }).y - 5, x2: plan.tray.x + plan.tray.width - 8, y2: (zone.caption ?? { y: zone.at.y }).y - 5 }, "tiles-divider"));
    if (zone.caption) {
      const caption = textAt(svg, zone.caption.x, zone.caption.y + zone.caption.height / 2, 15, "tiles-caption", "start");
      const second = zone.role === "second";
      words(context, caption, (text) => {
        caption.textContent = second && picture.captions.take ? text(ALGEBRA_TILES_WORDS.take, { expression: picture.captions.second ?? "" }) : (second ? picture.captions.second : picture.captions.first) ?? "";
      });
    }
    drawGroups(svg, zone.groups, zone.at, context);
  });
  textAt(svg, plan.width / 2, plan.result.y + plan.result.height / 2, plan.resultFont, "tiles-result").textContent = tilesSentence(picture.result.lhs, picture.result.hidden ? "?" : picture.result.rhs);
}
