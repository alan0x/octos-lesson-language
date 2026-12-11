/**
 * The protractor (decision 0041 §11, §12) as SVG, drawn on a `counters` card from a component card's derived picture
 * and its plan. Words are source texts the runtime localizes (`localize`), so they follow the board's language: the
 * angle's kind (锐角, acute), the line under the protractor and the 360° − x line.
 */
import { element, round, textAt, words, type CountersViewContext, type Text } from "./counters-svg.js";
import { degreeText, type AngleKind, type ProtractorPicture, type ProtractorRing } from "./protractor-component.js";
import { armDirection, onProtractor, ringDirection, type ProtractorPlan } from "./protractor-plan.js";

/** The protractor's own words, as source texts the runtime localizes. */
export const PROTRACTOR_WORDS = {
  protractor: "量角器",
  measured: "{degrees}（{kind}）",
  measuredNamed: "{name} = {degrees}（{kind}）",
  namedHidden: "{name} = ?",
  draw: "画一个 {degrees} 的角",
  drawNamed: "画 {name} = {degrees}",
  reflex: "360° − {smaller} = {degrees}",
  zero: "零角",
  acute: "锐角",
  right: "直角",
  obtuse: "钝角",
  straight: "平角",
  reflexKind: "优角",
  full: "周角",
} as const;

const KIND_WORDS: Record<AngleKind, string> = {
  zero: PROTRACTOR_WORDS.zero, acute: PROTRACTOR_WORDS.acute, right: PROTRACTOR_WORDS.right, obtuse: PROTRACTOR_WORDS.obtuse,
  straight: PROTRACTOR_WORDS.straight, reflex: PROTRACTOR_WORDS.reflexKind, full: PROTRACTOR_WORDS.full,
};
/** An angle's kind as a source text (§9). */
export const kindWords = (kind: AngleKind): string => KIND_WORDS[kind];

/** The line under the protractor as a source text and its values (the degrees ? while they are the hidden answer). */
export function protractorReadout(picture: Pick<ProtractorPicture, "question" | "readout" | "name">): { source: string; values: Record<string, string | number>; kind?: AngleKind } {
  const { readout, name } = picture;
  const degrees = degreeText(readout.degrees);
  if (picture.question === "draw") return name ? { source: PROTRACTOR_WORDS.drawNamed, values: { name, degrees } } : { source: PROTRACTOR_WORDS.draw, values: { degrees } };
  if (readout.hidden) return name ? { source: PROTRACTOR_WORDS.namedHidden, values: { name } } : { source: "?", values: {} };
  return { source: name ? PROTRACTOR_WORDS.measuredNamed : PROTRACTOR_WORDS.measured, values: { degrees, ...(name ? { name } : {}) }, kind: readout.kind };
}

const at = (point: { x: number; y: number }) => `${round(point.x)} ${round(point.y)}`;

/** An arc at `radius` from one direction to another, turning counter-clockwise (`ccw`) or clockwise, as a wedge or a line. */
function arcPath(plan: ProtractorPlan, radius: number, from: number, sweep: number, ccw: boolean, wedge: boolean): string {
  const { center } = plan;
  if (sweep >= 360) {
    const top = onProtractor(plan, 90, radius), bottom = onProtractor(plan, 270, radius);
    return `M${at(top)}A${radius} ${radius} 0 1 0 ${at(bottom)}A${radius} ${radius} 0 1 0 ${at(top)}Z`;
  }
  const start = onProtractor(plan, from, radius), end = onProtractor(plan, from + (ccw ? sweep : -sweep), radius);
  // In SVG's y-down space, counter-clockwise on the page is sweep-flag 0.
  const arc = `A${radius} ${radius} 0 ${sweep > 180 ? 1 : 0} ${ccw ? 0 : 1} ${at(end)}`;
  return wedge ? `M${round(center.x)} ${round(center.y)}L${at(start)}${arc}Z` : `M${at(start)}${arc}`;
}

function arm(svg: SVGSVGElement, plan: ProtractorPlan, direction: number, className: string): void {
  const tip = onProtractor(plan, direction, plan.arm);
  svg.append(element("line", { x1: plan.center.x, y1: plan.center.y, x2: tip.x, y2: tip.y }, className));
}

/** One ring's numbers, every 10°: the ring that reads the angle stands out. */
function ringNumbers(svg: SVGSVGElement, plan: ProtractorPlan, picture: ProtractorPicture, ring: ProtractorRing): void {
  const distance = ring === "outer" ? plan.radius - 30 : plan.radius - 56;
  const last = picture.full_circle ? 350 : 180;
  for (let value = 0; value <= last; value += 10) {
    // A number on the base line (0, 180) sits a little inside the body, as on a printed protractor, clear of the arms.
    const direction = ringDirection(ring, value, picture.flipped);
    const onBase = Math.abs(Math.sin((direction * Math.PI) / 180)) < 1e-9;
    const inward = picture.flipped ? -1 : 1;
    const nudged = onBase ? direction + (Math.cos((direction * Math.PI) / 180) > 0 ? 5 : -5) * inward : direction;
    const point = onProtractor(plan, nudged, distance);
    textAt(svg, point.x, point.y, ring === "outer" ? 14 : 13, `protractor-number protractor-number-${ring}${ring === picture.ring ? " protractor-number-read" : ""}`).textContent = String(value);
  }
}

export function drawProtractor(svg: SVGSVGElement, picture: ProtractorPicture, plan: ProtractorPlan, context: CountersViewContext): void {
  const { center, radius } = plan;
  // The protractor: a full ring, or a half on the upper side (the lower, turned over, for an angle past 180°).
  if (picture.full_circle) svg.append(element("circle", { cx: center.x, cy: center.y, r: radius }, "protractor-body"));
  else {
    const left = { x: center.x - radius, y: center.y }, right = { x: center.x + radius, y: center.y };
    svg.append(element("path", { d: `M${at(left)}A${radius} ${radius} 0 0 ${picture.flipped ? 0 : 1} ${at(right)}Z` }, "protractor-body"));
  }
  // A degree mark at every degree, longer every 5 and 10.
  const marks = picture.full_circle ? 360 : 181;
  for (let value = 0; value < marks; value += 1) {
    const direction = picture.flipped ? -value : value;
    const length = value % 10 === 0 ? 18 : value % 5 === 0 ? 12 : 6;
    const outer = onProtractor(plan, direction, radius - 1), inner = onProtractor(plan, direction, radius - length);
    svg.append(element("line", { x1: inner.x, y1: inner.y, x2: outer.x, y2: outer.y }, value % 10 === 0 ? "protractor-mark protractor-mark-ten" : "protractor-mark"));
  }
  if (picture.scale === "both") { ringNumbers(svg, plan, picture, "outer"); ringNumbers(svg, plan, picture, "inner"); }
  else if (picture.scale === "one") ringNumbers(svg, plan, picture, picture.ring);
  // The angle: a shaded wedge from the first arm to the second, opening upward (counter-clockwise from the right).
  const first = armDirection(picture.first_arm, 0);
  const ccw = picture.first_arm === "right";
  if (picture.degrees > 0) svg.append(element("path", { d: arcPath(plan, plan.arc, first, picture.degrees, ccw, true) }, "protractor-angle"));
  // Past 180° on a half protractor: the smaller angle it measures, the other way round, as a line.
  if (picture.flipped && picture.degrees < 360) svg.append(element("path", { d: arcPath(plan, plan.arc + 16, first, 360 - picture.degrees, !ccw, false) }, "protractor-smaller"));
  // The right arm of a revealed draw, dashed, under the learner's.
  if (picture.answer !== undefined) arm(svg, plan, armDirection(picture.first_arm, picture.answer), "protractor-arm protractor-answer");
  arm(svg, plan, first, "protractor-arm protractor-arm-first");
  arm(svg, plan, armDirection(picture.first_arm, picture.degrees), "protractor-arm protractor-arm-second");
  svg.append(element("circle", { cx: center.x, cy: center.y, r: 5 }, "protractor-vertex"));
  // The line under the protractor.
  const line = textAt(svg, plan.width / 2, plan.readout.y + plan.readout.height / 2, 24, "protractor-readout");
  const readout = protractorReadout(picture);
  words(context, line, (text: Text) => {
    line.textContent = text(readout.source, readout.kind ? { ...readout.values, kind: text(kindWords(readout.kind)) } : readout.values);
  });
  // A reflex angle on a half protractor: 360° − the smaller angle, in the line kept for it.
  const { reflex } = picture;
  if (reflex && plan.reflex && reflex.shown) {
    const sum = textAt(svg, plan.width / 2, plan.reflex.y + plan.reflex.height / 2, 22, "protractor-reflex");
    words(context, sum, (text: Text) => {
      sum.textContent = text(PROTRACTOR_WORDS.reflex, reflex.hidden ? { smaller: "?", degrees: "?" } : { smaller: degreeText(reflex.smaller), degrees: degreeText(reflex.degrees) });
    });
  }
}
