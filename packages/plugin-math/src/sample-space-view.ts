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
import { sampleSpaceTextWidth, type SampleSpacePlan } from "./sample-space-plan.js";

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
  givenNone: "已知的结果都不会发生",
} as const;

/** The answer's row as the board writes it: every number "?" while hidden. */
export function sampleSpaceAnswer(text: Text, picture: Pick<SampleSpacePicture, "answer">): string {
  const { answer } = picture;
  const show = (value: number) => (answer.hidden ? "?" : String(value));
  const p = answer.hidden ? "?" : answer.p ? sampleSpaceProbabilityText(answer.p) : "";
  if (answer.question === "count") return text(SAMPLE_SPACE_WORDS.count, { count: show(answer.total) });
  if (answer.question === "probability") return text(SAMPLE_SPACE_WORDS.probability, { event: show(answer.event), total: show(answer.total), p });
  if (!answer.hidden && !answer.p) return text(SAMPLE_SPACE_WORDS.givenNone);
  return text(SAMPLE_SPACE_WORDS.given, { given: show(answer.given), both: show(answer.both), p });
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
/** Words fitted to a width: the size that keeps them inside, at most `size`; nothing written below 7. */
function fitted(parent: Element, x: number, y: number, size: number, width: number, value: string, className: string, anchor = "middle"): SVGTextElement | undefined {
  const fits = Math.min(size, size * (width - 4) / Math.max(1, sampleSpaceTextWidth(value, size)));
  if (fits < 7 || !value) return undefined;
  const text = textAt(parent, x, y, Math.round(fits * 10) / 10, className, anchor);
  text.textContent = value;
  return text;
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
    fitted(group, box.x + box.width / 2, box.y + box.height / 2, 15, box.width, count > 1 ? `${label} ×${count}` : label, "sample-space-head-text");
  };
  grid.columns.forEach((each, c) => head(at.columns[c]!, each.label, each.count));
  grid.rows.forEach((each, r) => head(at.rows[r]!, each.label, each.count));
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
    const two = !picture.uniform && box.height >= 34;
    fitted(group, box.x + box.width / 2, box.y + box.height / 2 - (two ? 7 : 0), 14, box.width, sampleSpaceOutcomeText(picture, outcome, false), `sample-space-cell-text${outcome.muted ? " sample-space-muted" : ""}`);
    if (two) fitted(group, box.x + box.width / 2, box.y + box.height / 2 + 9, 10, box.width, fractionOf(outcome.p), `sample-space-cell-p${outcome.muted ? " sample-space-muted" : ""}`);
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
    fitted(group, box.x + box.width / 2, cy, Math.min(13, box.height * 0.75), box.width, node.label, "sample-space-node-text");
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
    fitted(group, box.x + box.width / 2, cy, 14, box.width, branch.label, "sample-space-node-text");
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
  const box = plan.answer;
  const row = textAt(svg, box.x + box.width / 2, box.y + box.height / 2, 18, "sample-space-answer");
  words(context, row, (text) => {
    const value = sampleSpaceAnswer(text, picture);
    row.textContent = value;
    row.setAttribute("font-size", String(Math.round(Math.min(18, 18 * (box.width - 16) / Math.max(1, sampleSpaceTextWidth(value, 18))) * 10) / 10));
  });
}
