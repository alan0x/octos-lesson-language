/**
 * Fraction strips as a teaching instrument (decision 0049): strips of one whole, each in its own colour, which its
 * fraction and its place in the comparison share. A strip is cut into more or fewer parts beside its name, a part is
 * tapped to shade up to it, and the strips are pushed together to compare where their shaded parts end.
 */
import { element, textAt, words, type CountersViewContext, type Text } from "./counters-svg.js";
import { stripCutAllowed, stripPartPlace, type FractionStripsPicture } from "./fraction-strips-component.js";
import { fractionLineSize, planFractionStrips, stripsComparisonStrips, stripsComparisonTerms, stripTerms, type FractionStripsPlan } from "./fraction-plan.js";
import { drawTerms } from "./fraction-terms-view.js";
import { button, raisedColours } from "./instrument-view.js";
import { fitText } from "./tape-plan.js";

/** The strips' own words, as source texts the runtime localizes. */
export const FRACTION_STRIPS_WORDS = {
  parts: "{n} 份",
  more: "第 {n} 条多分一份",
  fewer: "第 {n} 条少分一份",
  together: "贴在一起比",
  apart: "分开看",
  equal: "一样长",
} as const;

const TONES = ["teal", "gold", "blue", "plum"] as const;

interface StripsState {
  picture: FractionStripsPicture;
  strips: Array<{ group: SVGGElement; parts: SVGGElement; cuts: SVGGElement; side: SVGGElement }>;
  ends: SVGGElement;
  verdict: SVGGElement;
  align: SVGGElement;
  /** The comparison as last written, so only a change of it is marked. */
  compared: string;
  raised: (name: string) => string;
}
const states = new WeakMap<SVGSVGElement, StripsState>();

/** A strip's parts at their places. A part kept slides to its new width; one more comes in from the end, one fewer goes out there. */
function paintParts(state: StripsState, index: number, plan: FractionStripsPlan, live: boolean, moving: boolean): void {
  const { parts: layer, cuts } = state.strips[index]!, strip = state.picture.strips[index]!, drawn = plan.strips[index]!;
  const kept = [...layer.children].filter((child) => !child.classList.contains("strip-leaving")) as SVGRectElement[];
  const end = drawn.box.x + drawn.box.width;
  const place = (part: SVGRectElement, x: number, width: number) => { part.setAttribute("x", String(x + 1)); part.setAttribute("width", String(Math.max(0, width - 2))); };
  drawn.parts.forEach((box, at) => {
    let part = kept[at];
    if (!part) {
      part = element("rect", { y: box.y + 3, height: box.height - 6, rx: 5 });
      layer.append(part);
      if (moving) { place(part, end - 2, 2); part.getBoundingClientRect(); }
    }
    place(part, box.x, box.width);
    const shaded = at < strip.numerator;
    part.setAttribute("class", `fraction-part${shaded ? " fraction-shaded" : ""}`);
    part.style.fill = shaded ? state.raised(TONES[index % TONES.length]!) : "";
    if (live) part.dataset.ollTap = `part:${stripPartPlace(index, at)}`;
    else delete part.dataset.ollTap;
  });
  for (const part of kept.slice(drawn.parts.length)) {
    if (!moving) { part.remove(); continue; }
    part.setAttribute("class", "fraction-part strip-leaving");
    part.style.fill = "";
    delete part.dataset.ollTap;
    place(part, end - 2, 2);
    setTimeout(() => part.remove(), 260);
  }
  cuts.replaceChildren(...drawn.cuts.map(([from, to]) => element("line", { x1: from.x, y1: from.y + 4, x2: to.x, y2: to.y - 4 }, "fraction-cut")));
}

function paint(svg: SVGSVGElement, state: StripsState, plan: FractionStripsPlan, context: CountersViewContext, moving: boolean): void {
  const { picture } = state, works = context.tappable === true && picture.reveal;
  svg.classList.toggle("strips-aligned", picture.aligned === true);
  const terms = picture.strips.map((_, index) => stripTerms(picture, index));
  const size = Math.min(...terms.map((each, index) => fractionLineSize(each, plan.strips[index]!.fraction.width, plan.fractionSize)));
  picture.strips.forEach((strip, index) => {
    const drawn = plan.strips[index]!, { group, side } = state.strips[index]!;
    group.style.transform = `translate(0px, ${picture.aligned ? drawn.shift : 0}px)`;
    paintParts(state, index, plan, works && context.live === true, moving);
    // The fraction is written anew; the buttons beside it stay the same elements.
    side.querySelectorAll(":scope > .fraction-line, :scope > .strip-count").forEach((each) => each.remove());
    drawTerms(side, terms[index]!, drawn.fraction, { align: "start", size, tones: terms[index]!.map(() => index) });
    if (!works) { side.querySelectorAll(":scope > [data-button]").forEach((each) => each.remove()); return; }
    const count = textAt(side, drawn.count.x, drawn.count.y, 17, `strip-count tone-${index}`);
    words(context, count, (text) => {
      count.textContent = text(FRACTION_STRIPS_WORDS.parts, { n: strip.denominator });
      // "12 parts" is longer than 12 份: smaller, to stand clear of the buttons beside it.
      count.setAttribute("font-size", (count.textContent ?? "").length > 5 ? "14" : "17");
    });
    for (const [key, by, icon] of [["fewer", -1, "fewer"], ["more", 1, "add"]] as const) {
      button(side, key, drawn[key], {
        tap: `${key}:${index}`, icon, look: "quiet", tone: index, enabled: stripCutAllowed(picture, index, strip.denominator + by),
        name: (text: Text) => text(FRACTION_STRIPS_WORDS[key], { n: index + 1 }),
      }, context);
    }
  });
  // Where the shaded parts end, down through every strip: equal fractions end on one line.
  state.ends.replaceChildren();
  if (picture.aligned && picture.reveal) for (const x of plan.ends.x) state.ends.append(element("line", { x1: x, y1: plan.ends.top, x2: x, y2: plan.ends.bottom }, "strip-end"));
  const compared = JSON.stringify(stripsComparisonTerms(picture).filter((term) => typeof term === "string")) + JSON.stringify(picture.order.map(({ strip }) => strip));
  const equal = picture.reveal && picture.order.every((each, place) => !place || each.equal);
  state.verdict.replaceChildren();
  state.verdict.setAttribute("class", `strip-verdict${equal ? " strip-equal" : ""}${moving && compared !== state.compared ? " strip-turned" : ""}`);
  state.compared = compared;
  const comparison = stripsComparisonTerms(picture), tones = stripsComparisonStrips(picture);
  const line = drawTerms(state.verdict, comparison, plan.text, { size: fractionLineSize(comparison, 420, 33), tones });
  if (equal) {
    const said = textAt(state.verdict, 0, plan.text.y + plan.text.height / 2, 20, "strip-equal-words", "start");
    said.setAttribute("x", "34");
    words(context, said, (text) => { said.textContent = text(FRACTION_STRIPS_WORDS.equal); });
    state.verdict.prepend(element("rect", { x: 14, y: plan.text.y + plan.text.height / 2 - 19, width: 104, height: 38, rx: 19 }, "strip-equal-mark"));
  }
  state.verdict.append(line);
  state.align.style.display = works ? "" : "none";
  if (works) {
    const word = (text: Text) => text(picture.aligned ? FRACTION_STRIPS_WORDS.apart : FRACTION_STRIPS_WORDS.together);
    button(state.align, "align", plan.align, { tap: "align:0", icon: picture.aligned ? "apart" : "together", say: word, name: word, enabled: true, look: "main" }, context);
  }
}

export function drawFractionStrips(svg: SVGSVGElement, picture: FractionStripsPicture, plan: FractionStripsPlan, context: CountersViewContext): void {
  const raised = raisedColours(svg, TONES, plan.strips[0]!.box.height);
  const strips = picture.strips.map((strip, index) => {
    const drawn = plan.strips[index]!, group = element("g", { "data-strip": index }, `fraction-strip tone-${index}`);
    const { box } = drawn, side = element("g", {}, "strip-side"), parts = element("g", {}, "strip-parts"), cuts = element("g", {}, "strip-cuts");
    if (strip.label) {
      const fit = fitText(strip.label, plan.labels.room, plan.labels.size), middle = drawn.count.x;
      fit.lines.forEach((line, at) => { textAt(group, middle, drawn.name + (at - (fit.lines.length - 1) / 2) * fit.size * 1.1, fit.size, "strip-name").textContent = line; });
    }
    group.append(element("rect", { x: box.x - 2, y: box.y, width: box.width + 4, height: box.height, rx: 9 }, "strip-whole"), parts, cuts, side);
    svg.append(group);
    return { group, parts, cuts, side };
  });
  const ends = element("g", {}, "strip-ends"), verdict = element("g", {}, "strip-verdict"), align = element("g", {}, "instrument-buttons");
  svg.append(ends, verdict, align);
  const state: StripsState = { picture, strips, ends, verdict, align, compared: "", raised };
  states.set(svg, state);
  paint(svg, state, plan, context, false);
}

export function updateFractionStrips(svg: SVGSVGElement, picture: FractionStripsPicture, context: CountersViewContext): boolean {
  const state = states.get(svg);
  const fixed = (each: FractionStripsPicture) => JSON.stringify(each.strips.map((strip) => strip.label ?? null));
  if (!state || fixed(state.picture) !== fixed(picture)) return false;
  state.picture = picture;
  paint(svg, state, planFractionStrips(picture), context, true);
  return true;
}
