/**
 * The ruler (decision 0041 §3, §11, §12) as SVG, drawn on a `counters` card from a component card's derived picture and
 * its plan. Words are source texts the runtime localizes (`localize`), so they follow the board's language: the unit's
 * name (厘米, cm), the answer's row (长度 7.5厘米, Length 7.5 cm).
 */
import { element, round, textAt, words, type CountersViewContext, type Text } from "./counters-svg.js";
import { measureNumber, type RulerPicture, type RulerUnit } from "./ruler-component.js";
import { RULER_TAIL, RULER_UNIT_AT, rulerMarks, rulerX, type RulerPlan } from "./ruler-plan.js";

/** The ruler's own words, as source texts the runtime localizes. */
export const RULER_WORDS = {
  ruler: "尺子",
  cm: "厘米",
  in: "英寸",
  length: "长度 {length}",
  difference: "长出 {difference}",
  joined: "合起来 {joined}",
  measure: "{n}{unit}",
} as const;

/** A length with its unit's name in the board's language: 7.5厘米, 2 3/8 in (Chinese writes no space, as the scale's 250毫升). */
export function rulerMeasure(text: Text, value: number, unit: RulerUnit): string {
  return text(RULER_WORDS.measure, { n: measureNumber(value, unit), unit: text(RULER_WORDS[unit]) });
}

/** One scale's marks along an edge of the body: `down` from the top edge, or up from the bottom edge. */
function drawScale(svg: SVGSVGElement, plan: RulerPlan, scale: { unit: RulerUnit; from: number; to: number; minor: number; labels: number }, edge: "top" | "bottom", context: CountersViewContext): void {
  const { body } = plan;
  const y0 = edge === "top" ? body.y : body.y + body.height;
  const sign = edge === "top" ? 1 : -1;
  const lengths = [24, 22, 16, 12, 8];
  const xOf = (mark: number) => plan.x0 + ((mark - scale.from) / Math.max(1e-9, scale.to - scale.from)) * (plan.x1 - plan.x0);
  for (const mark of rulerMarks(scale.from, scale.to, scale.minor, scale.labels)) {
    const x = xOf(mark.value);
    svg.append(element("line", { x1: x, y1: y0, x2: x, y2: y0 + sign * lengths[mark.level]! }, `ruler-mark ruler-mark-${mark.level}`));
    if (mark.numbered) textAt(svg, x, y0 + sign * 36, 14, "ruler-number").textContent = measureNumber(mark.value, scale.unit);
  }
  const name = textAt(svg, plan.x1 + RULER_UNIT_AT, y0 + sign * 36, 13, "ruler-unit", "start");
  words(context, name, (text) => { name.textContent = text(RULER_WORDS[scale.unit]); });
}

export function drawRuler(svg: SVGSVGElement, picture: RulerPicture, plan: RulerPlan, context: CountersViewContext): void {
  const { body } = plan;
  const left = picture.broken ? plan.x0 - 14 : plan.x0 - 10;
  const right = plan.x1 + RULER_TAIL;
  // The body; a broken ruler's left end is jagged (§3: broken off before the object, no 0 seen).
  if (picture.broken) {
    const teeth = 6, h = body.height / teeth;
    let d = `M${round(right)} ${round(body.y)}L${round(left)} ${round(body.y)}`;
    for (let t = 0; t < teeth; t += 1) d += `L${round(left + (t % 2 ? -6 : 6))} ${round(body.y + (t + 0.5) * h)}L${round(left)} ${round(body.y + (t + 1) * h)}`;
    d += `L${round(right)} ${round(body.y + body.height)}Z`;
    svg.append(element("path", { d }, "ruler-body ruler-broken"));
  } else {
    svg.append(element("rect", { x: left, y: body.y, width: right - left, height: body.height, rx: 4 }, "ruler-body"));
  }
  drawScale(svg, plan, { unit: picture.unit, from: picture.from, to: picture.to, minor: picture.minor, labels: picture.labels }, "top", context);
  if (picture.second) drawScale(svg, plan, picture.second, "bottom", context);
  // Each object: a band above the ruler, its ends dropped to the marks they lie on, its name on it or beside it.
  picture.objects.forEach((object, index) => {
    const lane = plan.lanes[index]!;
    const x1 = rulerX(plan, picture, object.from), x2 = rulerX(plan, picture, object.to);
    const y = lane.y + (lane.height - plan.bar) / 2;
    const width = Math.max(2, x2 - x1);
    svg.append(element("rect", { x: x1, y, width, height: plan.bar, rx: 5 }, `ruler-object ruler-object-${index + 1}`));
    for (const x of [x1, x2]) svg.append(element("line", { x1: x, y1: y + plan.bar, x2: x, y2: body.y }, "ruler-drop"));
    if (object.label) {
      const fits = object.label.length * 8 + 12 <= width;
      const room = plan.x1 + 30 - x2;
      const at = fits ? textAt(svg, (x1 + x2) / 2, y + plan.bar / 2, 13, "ruler-object-label")
        : room >= object.label.length * 8 + 8 ? textAt(svg, x2 + 6, y + plan.bar / 2, 13, "ruler-object-name", "start")
          : textAt(svg, x1 - 6, y + plan.bar / 2, 13, "ruler-object-name", "end");
      at.textContent = object.label;
    }
  });
  // Joined: the two lengths laid end to end from the ruler's first mark, in their colours, when revealed.
  if (picture.joined && plan.joined && picture.joined.shown) {
    const { first, second } = picture.joined;
    const y = plan.joined.y + (plan.joined.height - plan.bar) / 2;
    const a = rulerX(plan, picture, picture.from), b = rulerX(plan, picture, picture.from + first), c = rulerX(plan, picture, picture.from + first + second);
    svg.append(element("rect", { x: a, y, width: Math.max(2, b - a), height: plan.bar, rx: 5 }, "ruler-object ruler-object-1"));
    svg.append(element("rect", { x: b, y, width: Math.max(2, c - b), height: plan.bar, rx: 5 }, "ruler-object ruler-object-2"));
  }
  // The answer's row: the length asked for, ? while hidden.
  const line = textAt(svg, plan.width / 2, plan.answer.y + plan.answer.height / 2, 20, "ruler-answer");
  const source = picture.question === "difference" ? RULER_WORDS.difference : picture.question === "joined" ? RULER_WORDS.joined : RULER_WORDS.length;
  words(context, line, (text) => {
    const value = picture.answer.hidden ? "?" : rulerMeasure(text, picture.answer.value, picture.unit);
    line.textContent = text(source, { length: value, difference: value, joined: value });
  });
}
