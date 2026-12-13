/**
 * The balance (decision 0042 §6, §12, §13) as SVG, drawn on a `counters` card from a component card's derived picture
 * and its plan. Words are source texts the runtime localizes, so they follow the board's language: the answer's row
 * (一样重, Level; x = 5/2 is written alike in both), the buttons (两边减1, −1 both). A live `solve` card marks each legal
 * button for a tap (`data-oll-tap`: `units:0`, `boxes:0`, `divide:0`); the board sends it to the card's component. A
 * place a box or weight was taken from stays, drawn empty, so nothing moves but the beam.
 */
import { element, round, textAt, words, type CountersViewContext, type Text } from "./counters-svg.js";
import type { BalancePicture } from "./balance-component.js";
import { textLength, type BalancePlan } from "./balance-plan.js";
import type { Box } from "./counters-plan.js";

/** The balance's own words, as source texts the runtime localizes. */
export const BALANCE_WORDS = {
  balance: "天平",
  level: "一样重",
  left: "左边重",
  right: "右边重",
  none: "没有解",
  all: "任何数都对",
  below: "{solution}（小于 0，天平不会平）",
  legend: "{letter}：{label}",
  units: "两边减1",
  boxes: "两边减{letter}",
  divide: "两边÷{n}",
  // The step's row (§20): which of the program's steps is drawn, its change and the pans after it.
  stepStart: "步骤 0/{count}：{equation}",
  stepAdd: "步骤 {index}/{count}：两边加 {text}，{equation}",
  stepTake: "步骤 {index}/{count}：两边减去 {text}，{equation}",
  stepDivide: "步骤 {index}/{count}：两边÷{n}，{equation}",
} as const;

/** The step's row as the board writes it (§20); only the equation when the solve has no step. */
export function balanceStepText(text: Text, step: NonNullable<BalancePicture["step"]>): string {
  const values = { index: step.index, count: step.count, equation: step.equation };
  const op = step.op;
  if (!op) return step.count ? text(BALANCE_WORDS.stepStart, values) : step.equation;
  if (op.kind === "divide") return text(BALANCE_WORDS.stepDivide, { ...values, n: op.n });
  return text(op.kind === "add" ? BALANCE_WORDS.stepAdd : BALANCE_WORDS.stepTake, { ...values, text: op.text });
}

/** The answer's row as the board writes it (§6, §13): "?" while hidden. */
export function balanceAnswer(text: Text, picture: Pick<BalancePicture, "answer" | "letter">): string {
  const { answer } = picture;
  if (answer.relation !== undefined) {
    if (answer.hidden || answer.relation === "unknown") return "?";
    return text(BALANCE_WORDS[answer.relation]);
  }
  const solution = answer.solution!;
  if (answer.hidden || solution.kind === "unknown") return `${picture.letter} = ?`;
  if (solution.kind === "value") return solution.text!;
  if (solution.kind === "below") return text(BALANCE_WORDS.below, { solution: solution.text! });
  return text(BALANCE_WORDS[solution.kind]);
}

/** Words fitted to a width: the font size that keeps them inside. */
function fitted(parent: Element, x: number, y: number, size: number, width: number, value: string, className: string): SVGTextElement {
  const fits = Math.min(size, (width - 6) / Math.max(1, textLength(value) * 0.62));
  const text = textAt(parent, x, y, round(Math.max(7, fits)), className);
  text.textContent = value;
  return text;
}

/**
 * A weight: a trapezoid with a handle, its number (and unit) and its name. A lifting weight (§20, a minus number) is drawn
 * upside down, wide at the top, with an arrow up from its handle at the bottom: it pulls its pan up.
 */
function weight(parent: Element, at: Box, lines: string[], className: string, scale: number, lifting = false): void {
  const inset = Math.min(8 * scale, at.width / 6);
  const top = at.y + 6 * scale;
  const bottom = at.y + at.height;
  // The lifting weight's arrow takes the top 6 (as a weight's handle does), so both stay inside the place.
  const d = lifting
    ? `M${round(at.x)} ${round(top)}L${round(at.x + at.width)} ${round(top)}L${round(at.x + at.width - inset)} ${round(bottom)}L${round(at.x + inset)} ${round(bottom)}Z`
    : `M${round(at.x + inset)} ${round(top)}L${round(at.x + at.width - inset)} ${round(top)}L${round(at.x + at.width)} ${round(bottom)}L${round(at.x)} ${round(bottom)}Z`;
  const group = element("g", {}, className);
  if (lifting) {
    const mid = at.x + at.width / 2;
    group.append(element("path", { d: `M${round(mid)} ${round(top)}L${round(mid)} ${round(at.y + 0.5)}m${round(-3.5 * scale)} ${round(3.5 * scale)}l${round(3.5 * scale)} ${round(-3.5 * scale)}l${round(3.5 * scale)} ${round(3.5 * scale)}` }, "balance-lift-arrow"));
  } else group.append(element("path", { d: `M${round(at.x + at.width / 2 - 6 * scale)} ${round(top)}a${round(6 * scale)} ${round(5 * scale)} 0 0 1 ${round(12 * scale)} 0` }, "balance-handle"));
  group.append(element("path", { d }, "balance-weight-body"));
  const middle = top + (bottom - top) / 2;
  if (lines.length === 2) {
    fitted(group, at.x + at.width / 2, middle - 7 * scale, 10.5 * scale, at.width, lines[0]!, "balance-weight-label");
    fitted(group, at.x + at.width / 2, middle + 7 * scale, 12.5 * scale, at.width, lines[1]!, "balance-weight-number");
  } else fitted(group, at.x + at.width / 2, middle, 13 * scale, at.width, lines[0]!, "balance-weight-number");
  parent.append(group);
}

/** A button under the pans (§6): drawn only while legal; live, it takes a tap. */
function button(svg: SVGSVGElement, at: Box, tap: string, source: string, values: Record<string, string | number>, context: CountersViewContext): void {
  const group = element("g", {}, `balance-tap${context.live ? "" : " balance-tap-off"}`);
  group.append(element("rect", { x: at.x, y: at.y, width: at.width, height: at.height, rx: 9 }, "balance-tap-body"));
  const label = textAt(group, at.x + at.width / 2, at.y + at.height / 2, 17, "balance-tap-label");
  words(context, label, (text) => { label.textContent = text(source, values); });
  if (context.live) {
    group.dataset.ollTap = tap;
    group.setAttribute("tabindex", "0");
    group.setAttribute("role", "button");
    words(context, group, (text) => group.setAttribute("aria-label", text(source, values)));
  }
  svg.append(group);
}

export function drawBalance(svg: SVGSVGElement, picture: BalancePicture, plan: BalancePlan, context: CountersViewContext): void {
  const { pivot, stand } = plan;
  // The stand and the beam on it, tilted by the difference (capped).
  svg.append(element("path", { d: `M${round(pivot.x)} ${round(pivot.y)}L${round(pivot.x - 26)} ${round(stand.foot.y)}L${round(pivot.x + 26)} ${round(stand.foot.y)}Z` }, "balance-stand"));
  svg.append(element("rect", { x: stand.foot.x, y: stand.foot.y, width: stand.foot.width, height: stand.foot.height, rx: 4 }, "balance-stand"));
  svg.append(element("line", { x1: plan.ends[0].x, y1: plan.ends[0].y, x2: plan.ends[1].x, y2: plan.ends[1].y }, "balance-beam"));
  svg.append(element("circle", { cx: pivot.x, cy: pivot.y, r: 6 }, "balance-pivot"));
  const scale = plan.scale;
  const unit = picture.unit ? ` ${picture.unit}` : "";
  picture.pans.forEach((pan, index) => {
    const place = plan.pans[index]!;
    const group = element("g", {}, `balance-pan balance-pan-${index ? "right" : "left"}`);
    group.append(element("line", { x1: place.post.x, y1: place.post.y1, x2: place.post.x, y2: place.post.y2 }, "balance-post"));
    group.append(element("rect", { x: place.tray.x, y: place.tray.y, width: place.tray.width, height: place.tray.height, rx: 3 }, "balance-tray"));
    // Each group's frame; dashed once every thing in it is taken off or divided away.
    place.frames.forEach((frame, at) => {
      const own = [...pan.boxes.filter((each) => each.group === at), ...pan.cubes.filter((each) => each.group === at), ...(pan.lifts ?? []).filter((each) => each.group === at)];
      const gone = own.length > 0 && own.every((each) => !each.present);
      group.append(element("rect", { x: frame.x, y: frame.y, width: frame.width, height: frame.height, rx: 6 }, gone ? "balance-frame balance-frame-gone" : "balance-frame"));
    });
    pan.boxes.forEach((each, at) => {
      const box = place.boxes[at];
      if (!box) return;
      group.append(element("rect", { x: box.x, y: box.y, width: box.width, height: box.height, rx: 3 }, each.present ? "balance-box" : "balance-empty"));
      if (each.present) textAt(group, box.x + box.width / 2, box.y + box.height / 2, round(18 * scale), "balance-box-letter").textContent = picture.letter;
    });
    pan.cubes.forEach((each, at) => {
      const cube = place.cubes[at];
      // A weight the settling adds is not there before its step (§20): its place is kept, nothing drawn.
      if (!cube || each.pending) return;
      group.append(element("rect", { x: cube.x, y: cube.y, width: cube.width, height: cube.height, rx: 2 }, each.present ? `balance-cube${each.group < 0 ? " balance-cube-added" : ""}` : "balance-empty"));
    });
    for (const pile of place.piles) {
      if (pile.cubes.every((at) => pan.cubes[at]?.pending)) continue;
      const present = pile.cubes.filter((at) => pan.cubes[at]?.present).length;
      const added = pile.cubes.some((at) => (pan.cubes[at]?.group ?? 0) < 0);
      group.append(element("rect", { x: pile.box.x, y: pile.box.y, width: pile.box.width, height: pile.box.height, rx: 2 }, present ? `balance-cube${added ? " balance-cube-added" : ""}` : "balance-empty"));
      textAt(group, pile.text.x, pile.text.y, round(14 * scale), "balance-pile", "start").textContent = `× ${present}`;
    }
    pan.blocks.forEach((block, at) => {
      const box = place.blocks[at];
      if (!box || block.pending) return;
      const number = block.text ? `${block.text}${unit}` : "?";
      weight(group, box, block.label ? [block.label, number] : [number], `balance-weight${block.added ? " balance-weight-added" : ""}${block.present ? "" : " balance-weight-gone"}`, scale);
    });
    (pan.lifts ?? []).forEach((lift, at) => {
      const box = place.lifts[at];
      if (!box) return;
      const number = `−${lift.text}${unit}`;
      weight(group, box, lift.label ? [lift.label, number] : [number], `balance-weight balance-weight-lift${lift.present ? "" : " balance-weight-gone"}`, scale, true);
    });
    if (place.result && pan.result) weight(group, place.result, [`${pan.result}${unit}`], "balance-weight balance-weight-result", scale);
    svg.append(group);
  });
  if (plan.legend && picture.boxLabel) {
    const legend = textAt(svg, plan.width / 2, plan.legend.y + plan.legend.height / 2, 15, "balance-legend");
    words(context, legend, (text) => { legend.textContent = text(BALANCE_WORDS.legend, { letter: picture.letter, label: picture.boxLabel! }); });
  }
  if (plan.step && picture.step) {
    const step = picture.step;
    const row = element("text", { x: round(plan.width / 2), y: round(plan.step.y + plan.step.height / 2) }, "balance-step");
    row.setAttribute("text-anchor", "middle");
    row.setAttribute("dominant-baseline", "middle");
    svg.append(row);
    words(context, row, (text) => {
      const value = balanceStepText(text, step);
      row.textContent = value;
      row.setAttribute("font-size", String(round(Math.min(17, (plan.width - 16) / Math.max(1, textLength(value) * 0.58)))));
    });
  }
  if (plan.taps && picture.taps) {
    if (picture.taps.units) button(svg, plan.taps.units, "units:0", BALANCE_WORDS.units, {}, context);
    if (picture.taps.boxes) button(svg, plan.taps.boxes, "boxes:0", BALANCE_WORDS.boxes, { letter: picture.letter }, context);
    if (picture.taps.divide) button(svg, plan.taps.divide, "divide:0", BALANCE_WORDS.divide, { n: picture.taps.divide }, context);
  }
  const line = textAt(svg, plan.width / 2, plan.answer.y + plan.answer.height / 2, 21, "balance-answer");
  words(context, line, (text) => { line.textContent = balanceAnswer(text, picture); });
}
