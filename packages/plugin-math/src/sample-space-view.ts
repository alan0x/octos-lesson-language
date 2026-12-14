/**
 * The sample space card (decision 0043 §2) as SVG, drawn on a `counters` card from a component card's derived picture and
 * its plan. The grid: the first stage across, the second down, each cell an outcome (its labels, or its number when the
 * event is a sum, product or difference); a cell no draw can reach (not put back) crossed out. The tree: a branch per
 * outcome of each stage with its probability, each leaf its outcome and its probability multiplied along. The event's
 * outcomes are filled, the given ones outlined, the rest greyed while the whole is the given outcomes; an outcome not
 * listed yet is left empty. The words are source texts the runtime localizes.
 */
import { element, textAt, words, type CountersViewContext, type Text } from "./counters-svg.js";
import type { Box } from "./counters-plan.js";
import { sampleSpaceProbabilityText, type SampleSpaceFraction, type SampleSpaceOutcome, type SampleSpacePicture } from "./sample-space-component.js";
import { CARD_LINE_PITCH, cardFitSize } from "./card-text.js";
import { sampleSpaceTextWidth, type SampleSpacePlan } from "./sample-space-plan.js";
import { drawEventRow } from "./event-words.js";

/** The card's own words, as source texts the runtime localizes. */
export const SAMPLE_SPACE_WORDS = {
  name: "所有结果",
  /** A stage's caption, above its outcomes. */
  stage: "第{stage}次",
  /** Past 36 leaves: how many outcomes are under each first-stage branch, and how many of them are listed so far. */
  each: "各 × {n}",
  eachListed: "各 × {n}（已列出 {listed}）",
  /** The answer's row, by question. */
  count: "共 {count} 种结果",
  probability: "事件 {event} 种 / 共 {total} 种，P = {p}",
  given: "已知 {given} 种中，事件 {both} 种，P = {p}",
  /** Outcomes not equally likely (a bag without replacement, weighted rows): no "how many of how many", only P (0043 §17.6, owner 2026-12-13). */
  probabilityUnequal: "事件的概率 P = {p}",
  givenUnequal: "已知时事件的概率 P = {p}",
  givenNone: "已知的结果都不会发生",
} as const;

/** The answer's row as the board writes it: every number "?" while hidden. */
export function sampleSpaceAnswer(text: Text, picture: Pick<SampleSpacePicture, "answer">): string {
  const { answer } = picture;
  const show = (value: number) => (answer.hidden ? "?" : String(value));
  const p = answer.hidden ? "?" : answer.p ? sampleSpaceProbabilityText(answer.p) : "";
  if (answer.question === "count") return text(SAMPLE_SPACE_WORDS.count, { count: show(answer.total) });
  if (answer.question === "probability") return answer.uniform ? text(SAMPLE_SPACE_WORDS.probability, { event: show(answer.event), total: show(answer.total), p }) : text(SAMPLE_SPACE_WORDS.probabilityUnequal, { p });
  if (!answer.hidden && !answer.p) return text(SAMPLE_SPACE_WORDS.givenNone);
  return answer.uniform ? text(SAMPLE_SPACE_WORDS.given, { given: show(answer.given), both: show(answer.both), p }) : text(SAMPLE_SPACE_WORDS.givenUnequal, { p });
}

const fractionOf = (p: SampleSpaceFraction) => `${p[0]}/${p[1]}`;
/** An outcome's text in a cell or at a leaf: its labels, or (combine) its number, "–" when a row has none. */
export function sampleSpaceOutcomeText(picture: Pick<SampleSpacePicture, "combine">, outcome: SampleSpaceOutcome, leaf: boolean): string {
  if (picture.combine === "none") return outcome.labels.join(leaf ? ", " : ",");
  const value = outcome.value === null || outcome.value === undefined ? "–" : String(outcome.value);
  return leaf ? `${outcome.labels.join(", ")} → ${value}` : value;
}

function rect(parent: Element, box: Box, className: string, extra: Record<string, string | number> = {}): SVGRectElement {
  const node = element("rect", { x: box.x, y: box.y, width: Math.max(0, box.width), height: Math.max(0, box.height), ...extra }, className);
  parent.append(node);
  return node;
}
/** The smallest size a word is written at: a text that does not fit at it is shortened with "…", never left out. */
const LEAST = 7;
/** A number (an outcome's number, sum, product or difference, or a fraction): never shortened, since a cut number reads as another. */
const NUMBER = /^[−-]?\d[\d.,]*(\/\d[\d.,]*)?$/u;
/** The least size a number is written at, whole, when it does not fit at the least size for words. */
const LEAST_NUMBER = 5;
/**
 * Words fitted to a width: the size that keeps them inside, at most `size`; below 7, written at 7 and shortened with "…"
 * (the whole text kept in `data-text`). A number is written whole below 7, smaller, down to 5; only one too wide even
 * there (a long label of digits) is shortened.
 */
function fitted(parent: Element, x: number, y: number, size: number, width: number, value: string, className: string, anchor = "middle"): SVGTextElement {
  const room = Math.max(1, width - 4);
  // A number that fits at 5 is written whole; one that does not even there (a long label of digits) is shortened like words.
  const number = NUMBER.test(value) && sampleSpaceTextWidth(value, LEAST_NUMBER) <= room;
  let fits = cardFitSize(value, room, size, number ? LEAST_NUMBER : LEAST);
  let shown = value;
  if (!number && sampleSpaceTextWidth(value, fits) > room) {
    fits = LEAST;
    const chars = [...value];
    while (chars.length > 1 && sampleSpaceTextWidth(`${chars.join("")}…`, LEAST) > room) chars.pop();
    shown = `${chars.join("")}…`;
  }
  const text = textAt(parent, x, y, Math.round(fits * 10) / 10, className, anchor);
  text.textContent = shown;
  if (shown !== value) text.setAttribute("data-text", value);
  return text;
}
/**
 * A text in two parts: at the space nearest its middle, else at its middle; never inside a number (between its digits,
 * at its point or after its minus: a number read as two), which stays whole on one line.
 */
function halves(value: string): string[] {
  const chars = [...value];
  const middle = chars.length / 2;
  let at = -1;
  chars.forEach((char, index) => { if (/[\s,]/u.test(char) && (at < 0 || Math.abs(index - middle) < Math.abs(at - middle))) at = index; });
  if (at <= 0 || at >= chars.length - 1) at = Math.ceil(middle);
  if (/[\d.−-]/u.test(chars[at - 1] ?? "") && /[\d.]/u.test(chars[at] ?? "")) return [value];
  return [chars.slice(0, at).join("").trim().replace(/,$/u, ""), chars.slice(at).join("").trim().replace(/^,/u, "").trim()].filter(Boolean);
}
/**
 * Lines centred in a box: on one line when it is written at 10 or more (or the box has no room for more), else each part
 * on its own line (`lines`, or the text in two halves), each fitted; `extra` (a probability) under them while it can be
 * written whole at 7 or more, else left out (a grid decides for all its cells at once).
 */
/** The size a text is written at on one line in a width, at most `size`. */
const oneLine = (value: string, size: number, width: number) => cardFitSize(value, width - 4, size);
/** The lines a block writes its text on (before any probability under them). */
function stackedOf(box: Box, value: string, lines: string[] | undefined, size: number, stack: boolean): string[] {
  const parts = !stack && oneLine(value, size, box.width) >= 10 ? [value] : lines && lines.length > 1 ? lines : halves(value);
  return parts.length > 1 && box.height >= 2 * 10 ? parts : [value];
}
/** Whether a probability fits whole under `count` lines: room for its line at the least size, and its width there. */
function extraFits(box: Box, count: number, value: string): boolean {
  return (box.height - 4) / (count + 1) >= LEAST * CARD_LINE_PITCH && sampleSpaceTextWidth(value, LEAST) <= box.width - 4;
}
function block(parent: Element, box: Box, value: string, lines: string[] | undefined, size: number, className: string, extra?: { value: string; className: string }, stack = false): void {
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const stacked = stackedOf(box, value, lines, size, stack);
  // The probability only whole (a number is never cut with "…").
  const withExtra = extra && extraFits(box, stacked.length, extra.value);
  const count = stacked.length + (withExtra ? 1 : 0);
  const lineH = count > 1 ? Math.min(size * CARD_LINE_PITCH, (box.height - 4) / count) : box.height;
  const top = cy - (lineH * (count - 1)) / 2;
  stacked.forEach((part, k) => fitted(parent, cx, top + k * lineH, count > 1 ? Math.min(size, lineH / CARD_LINE_PITCH) : size, box.width, part, className));
  if (withExtra) fitted(parent, cx, top + stacked.length * lineH, Math.min(10, lineH / CARD_LINE_PITCH), box.width, extra.value, extra.className);
}
/** An outcome's classes: filled for the event, outlined for the given, greyed outside the whole, empty until listed. */
function outcomeClasses(base: string, outcome: SampleSpaceOutcome): string {
  if (!outcome.listed) return `${base} ${base}-pending`;
  return [base, outcome.event ? `${base}-event` : "", outcome.given ? `${base}-given` : "", outcome.muted ? `${base}-muted` : ""].filter(Boolean).join(" ");
}

function drawGrid(svg: SVGSVGElement, picture: SampleSpacePicture, plan: SampleSpacePlan, context: CountersViewContext): void {
  const grid = picture.grid!, at = plan.grid!;
  const group = element("g", {}, "sample-space-grid");
  const caption = (box: Box, stage: number) => {
    const node = textAt(group, box.x + box.width / 2, box.y + box.height / 2, 14, "sample-space-caption");
    words(context, node, (text) => { node.textContent = text(SAMPLE_SPACE_WORDS.stage, { stage }); });
  };
  caption(at.caption, 1);
  caption(at.corner, 2);
  const head = (box: Box, label: string, count: number) => {
    rect(group, box, "sample-space-head");
    block(group, box, count > 1 ? `${label} ×${count}` : label, undefined, 15, "sample-space-head-text");
  };
  grid.columns.forEach((each, c) => head(at.columns[c]!, each.label, each.count));
  grid.rows.forEach((each, r) => head(at.rows[r]!, each.label, each.count));
  // The cells write their labels alike: each stage's on its own line in every cell when any pair does not fit on one.
  const stack = picture.combine === "none" && grid.cells.some((index, k) => index !== null && oneLine(sampleSpaceOutcomeText(picture, picture.outcomes[index]!, false), 14, at.cells[k]!.width) < 10);
  // The probabilities in every cell or in none (decided once for every step): each written whole where all fit.
  const cellText = (index: number) => sampleSpaceOutcomeText(picture, picture.outcomes[index]!, false);
  const cellLines = (index: number) => picture.combine === "none" ? picture.outcomes[index]!.labels : undefined;
  const probabilities = !picture.uniform && grid.cells.every((index, k) => index === null
    || extraFits(at.cells[k]!, stackedOf(at.cells[k]!, cellText(index), cellLines(index), 14, stack).length, fractionOf(picture.outcomes[index]!.p)));
  grid.cells.forEach((index, k) => {
    const box = at.cells[k]!;
    if (index === null) {
      rect(group, box, "sample-space-cell sample-space-cell-impossible");
      group.append(element("line", { x1: box.x + 6, y1: box.y + 6, x2: box.x + box.width - 6, y2: box.y + box.height - 6 }, "sample-space-cross"));
      return;
    }
    const outcome = picture.outcomes[index]!;
    rect(group, box, outcomeClasses("sample-space-cell", outcome), { "data-outcome": index });
    if (!outcome.listed) return;
    // Each stage's label on its own line when the pair does not fit on one; the probability under them when the outcomes
    // are not equally likely and there is room.
    const muted = outcome.muted ? " sample-space-muted" : "";
    block(group, box, cellText(index), cellLines(index), 14, `sample-space-cell-text${muted}`,
      probabilities ? { value: fractionOf(outcome.p), className: `sample-space-cell-p${muted}` } : undefined, stack);
  });
  rect(group, at.body, "sample-space-frame");
  svg.append(group);
}

function drawTree(svg: SVGSVGElement, picture: SampleSpacePicture, plan: SampleSpacePlan, context: CountersViewContext): void {
  const nodes = picture.tree!.nodes, at = plan.tree!;
  const group = element("g", {}, "sample-space-tree");
  at.captions.slice(0, picture.stages).forEach((box, d) => {
    const node = textAt(group, box.x + box.width / 2, box.y + box.height / 2, 13, "sample-space-caption");
    words(context, node, (text) => { node.textContent = text(SAMPLE_SPACE_WORDS.stage, { stage: d + 1 }); });
  });
  group.append(element("circle", { cx: at.root.x, cy: at.root.y, r: 4 }, "sample-space-root"));
  const size = Math.min(12, at.row * 0.72);
  nodes.forEach((node, k) => {
    const box = at.nodes[k]!;
    const from = node.parent < 0 ? at.root : { x: at.nodes[node.parent]!.x + at.nodes[node.parent]!.width, y: at.nodes[node.parent]!.y + at.nodes[node.parent]!.height / 2 };
    const cy = box.y + box.height / 2;
    const state = !node.listed ? " sample-space-pending" : node.muted ? " sample-space-muted" : "";
    group.append(element("line", { x1: from.x, y1: from.y, x2: box.x, y2: cy }, `sample-space-branch${state}`));
    rect(group, box, `sample-space-node${state}`);
    if (!node.listed) return;
    block(group, box, node.label, undefined, Math.min(13, box.height * 0.75), "sample-space-node-text");
    fitted(group, box.x - 3, cy - Math.min(6, box.height / 2), size, 44, fractionOf(node.p), "sample-space-branch-p", "end");
  });
  // The leaf column: each outcome, its probability multiplied along.
  picture.outcomes.forEach((outcome, k) => {
    const leaf = at.leaves[k]!;
    const back = { x: leaf.text.x - 2, y: leaf.text.y + 1, width: leaf.p.x + leaf.p.width - leaf.text.x + 2, height: leaf.text.height - 2 };
    rect(group, back, outcomeClasses("sample-space-leaf", outcome), { "data-outcome": k });
    if (!outcome.listed) return;
    const cy = leaf.text.y + leaf.text.height / 2;
    fitted(group, leaf.text.x + 2, cy, Math.min(13, at.row * 0.75), leaf.text.width, sampleSpaceOutcomeText(picture, outcome, true), `sample-space-leaf-text${outcome.muted ? " sample-space-muted" : ""}`, "start");
    fitted(group, leaf.p.x + leaf.p.width - 2, cy, Math.min(12, at.row * 0.72), leaf.p.width, fractionOf(outcome.p), `sample-space-leaf-p${outcome.muted ? " sample-space-muted" : ""}`, "end");
  });
  svg.append(group);
}

function drawBranches(svg: SVGSVGElement, picture: SampleSpacePicture, plan: SampleSpacePlan, context: CountersViewContext): void {
  const branches = picture.branches!, at = plan.branches!;
  const group = element("g", {}, "sample-space-tree sample-space-branches");
  const caption = textAt(group, at.caption.x + at.caption.width / 2, at.caption.y + at.caption.height / 2, 13, "sample-space-caption");
  words(context, caption, (text) => { caption.textContent = text(SAMPLE_SPACE_WORDS.stage, { stage: 1 }); });
  group.append(element("circle", { cx: at.root.x, cy: at.root.y, r: 4 }, "sample-space-root"));
  branches.forEach((branch, k) => {
    const box = at.nodes[k]!, cy = box.y + box.height / 2;
    const state = branch.listed === 0 ? " sample-space-pending" : branch.muted ? " sample-space-muted" : "";
    group.append(element("line", { x1: at.root.x, y1: at.root.y, x2: box.x, y2: cy }, `sample-space-branch${state}`));
    rect(group, box, `sample-space-node${state}`);
    block(group, box, branch.label, undefined, 14, "sample-space-node-text");
    fitted(group, box.x - 3, cy - 7, 11, 44, fractionOf(branch.p), "sample-space-branch-p", "end");
    const each = at.each[k]!;
    group.append(element("line", { x1: box.x + box.width, y1: cy, x2: each.x - 4, y2: cy }, `sample-space-branch${state}`));
    const node = textAt(group, each.x, cy, 15, `sample-space-each${state}`, "start");
    words(context, node, (text) => {
      node.textContent = branch.listed < branch.each ? text(SAMPLE_SPACE_WORDS.eachListed, { n: branch.each, listed: branch.listed }) : text(SAMPLE_SPACE_WORDS.each, { n: branch.each });
    });
  });
  svg.append(group);
}

export function drawSampleSpace(svg: SVGSVGElement, picture: SampleSpacePicture, plan: SampleSpacePlan, context: CountersViewContext = {}): void {
  if (plan.grid && picture.grid) drawGrid(svg, picture, plan, context);
  else if (plan.tree && picture.tree) drawTree(svg, picture, plan, context);
  else if (plan.branches && picture.branches) drawBranches(svg, picture, plan, context);
  if (plan.event && picture.event_words) drawEventRow(svg, picture.event_words, plan.event, context, "sample-space-words");
  const box = plan.answer;
  const row = textAt(svg, box.x + box.width / 2, box.y + box.height / 2, 18, "sample-space-answer");
  words(context, row, (text) => {
    const value = sampleSpaceAnswer(text, picture);
    row.textContent = value;
    row.setAttribute("font-size", String(cardFitSize(value, box.width - 16, 18)));
  });
}
