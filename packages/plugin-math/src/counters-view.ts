/**
 * The counters-and-groups pictures (decision 0035) as SVG, from a component card's derived picture and its plan.
 * Numbers are written as the picture gives them (the same formatter as the facts); the component's own words
 * (「总数」「剩下」「余下」「这一部分比整体大」, the remainder's 「余」) come from `localize`, the runtime's
 * translator, so they follow the board's language. A live ten frame marks each cell for a tap (`data-oll-tap`:
 * `empty`, `counter` or `crossed`, with the cell's place); the board sends it to the card's component.
 */
import { countText } from "./counters-common.js";
import {
  planCounters, type CountersPicture, type EqualGroupsPlan, type PartWholePlan, type SharePlan, type TenFramePlan,
} from "./counters-plan.js";
import type { EqualGroupsPicture } from "./equal-groups-component.js";
import type { PartWholePicture, PartWholeTerm } from "./part-whole-component.js";
import type { SharePicture } from "./share-component.js";
import type { TenFramePicture } from "./ten-frame-component.js";

/** The component's own words, as source texts the runtime localizes. */
export const COUNTERS_WORDS = {
  total: "总数 {n}",
  crossed: "划掉 {n}",
  left: "剩下 {n}",
  leftOver: "余下",
  tooBig: "这一部分比整体大",
  remainder: "{total} ÷ {divisor} = {quotient} 余 {remainder}",
  empty: "空格",
  counter: "圆片",
  crossedCounter: "划掉的圆片",
  tenFrame: "十格框",
  fiveFrame: "五格框",
  partWhole: "部分与整体",
  equalGroups: "相等的组",
  share: "平均分",
} as const;

type Text = (source: string, values?: Record<string, string | number>) => string;

export interface CountersViewContext {
  /** Writes an element's words now and again whenever the board's language changes. Default: the source text. */
  localize?(element: Element, apply: (text: Text) => void): void;
  /** The learner can tap the ten frame now (not while the lesson changes this card). */
  live?: boolean;
}

const SVG = "http://www.w3.org/2000/svg";
const round = (value: number) => Math.round(value * 100) / 100;

function element<K extends keyof SVGElementTagNameMap>(name: K, attributes: Record<string, string | number>, className?: string): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, typeof value === "number" ? String(round(value)) : value);
  if (className) node.setAttribute("class", className);
  return node;
}

function sourceText(source: string, values: Record<string, string | number> = {}): string {
  return source.replace(/\{(\w+)\}/g, (token, name: string) => (values[name] == null ? token : String(values[name])));
}

function words(context: CountersViewContext, target: Element, write: (text: Text) => void): void {
  if (context.localize) context.localize(target, write);
  else write(sourceText);
}

function textAt(parent: Element, x: number, y: number, size: number, className: string, anchor = "middle"): SVGTextElement {
  const text = element("text", { x, y, "font-size": size, "text-anchor": anchor, "dominant-baseline": "central" }, className);
  parent.append(text);
  return text;
}

function counter(parent: Element, x: number, y: number, r: number, className: string): SVGCircleElement {
  const circle = element("circle", { cx: x, cy: y, r }, `counters-counter ${className}`);
  parent.append(circle);
  return circle;
}

// --- Ten frame ---

function drawTenFrame(svg: SVGSVGElement, picture: TenFramePicture, plan: TenFramePlan, context: CountersViewContext): void {
  for (const frame of plan.frames) svg.append(element("rect", { x: frame.x, y: frame.y, width: frame.width, height: frame.height, rx: 4 }, "counters-frame"));
  picture.cells.forEach((cell, index) => {
    const box = plan.cells[index]!;
    const group = element("g", { "data-place": index }, "counters-cell");
    group.append(element("rect", { x: box.x, y: box.y, width: box.width, height: box.height }, "counters-cell-box"));
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2, r = box.width * 0.36;
    if (cell.fill) {
      counter(group, cx, cy, r, `counters-${cell.fill}${cell.crossed ? " counters-crossed" : ""}`);
      if (cell.crossed) {
        const d = r * 0.95;
        group.append(element("path", { d: `M${round(cx - d)} ${round(cy - d)}L${round(cx + d)} ${round(cy + d)}M${round(cx + d)} ${round(cy - d)}L${round(cx - d)} ${round(cy + d)}` }, "counters-cross"));
      }
    }
    if (context.live) {
      const kind = !cell.fill ? "empty" : cell.crossed ? "crossed" : "counter";
      group.dataset.ollTap = `${kind}:${index}`;
      group.setAttribute("tabindex", "0");
      group.setAttribute("role", "button");
      words(context, group, (text) => group.setAttribute("aria-label", text(kind === "empty" ? COUNTERS_WORDS.empty : kind === "crossed" ? COUNTERS_WORDS.crossedCounter : COUNTERS_WORDS.counter)));
    }
    svg.append(group);
  });
  // The written counts: each colour, the total, what is crossed out and what is left. The row is always kept.
  if (!picture.show_count) return;
  const { counts } = picture;
  const row = element("g", {}, "counters-count");
  const y = plan.count.y + plan.count.height / 2;
  const pieces: Array<{ chip?: string; write: (text: Text) => string }> = [
    { chip: "first", write: () => countText(counts.first) },
    ...(counts.second > 0 ? [{ chip: "second", write: () => countText(counts.second) }] : []),
    { write: (text: Text) => text(COUNTERS_WORDS.total, { n: countText(counts.total) }) },
    ...(counts.crossed > 0 ? [
      { write: (text: Text) => text(COUNTERS_WORDS.crossed, { n: countText(counts.crossed) }) },
      { write: (text: Text) => text(COUNTERS_WORDS.left, { n: countText(counts.left) }) },
    ] : []),
  ];
  const line = textAt(row, plan.width / 2, y, 20, "counters-words");
  words(context, line, (text) => {
    line.replaceChildren();
    pieces.forEach((piece, index) => {
      if (index) line.append(document.createTextNode("   "));
      if (piece.chip) {
        const chip = document.createElementNS(SVG, "tspan");
        chip.setAttribute("class", `counters-chip counters-chip-${piece.chip}`);
        chip.textContent = "● ";
        line.append(chip);
      }
      const span = document.createElementNS(SVG, "tspan");
      span.textContent = piece.write(text);
      line.append(span);
    });
  });
  svg.append(row);
}

// --- Part-whole ---

const termShown = (term: Exclude<PartWholeTerm, string>, reveal: boolean) => (term.value === null ? "" : term.unknown && !reveal ? "?" : countText(term.value));

function drawPartWhole(svg: SVGSVGElement, picture: PartWholePicture, plan: PartWholePlan, context: CountersViewContext): void {
  for (const part of plan.parts) {
    const dx = part.x - plan.whole.x, dy = part.y - plan.whole.y, length = Math.hypot(dx, dy);
    svg.append(element("line", {
      x1: plan.whole.x + dx / length * plan.whole.r, y1: plan.whole.y + dy / length * plan.whole.r,
      x2: part.x - dx / length * part.r, y2: part.y - dy / length * part.r,
    }, "counters-bond"));
  }
  const number = (circle: { x: number; y: number; r: number }, value: Exclude<PartWholeTerm, string>, role: string) => {
    svg.append(element("circle", { cx: circle.x, cy: circle.y, r: circle.r }, `counters-bond-circle counters-bond-${role}${value.unknown ? " counters-bond-unknown" : ""}`));
    const written = termShown(value, picture.reveal);
    const text = textAt(svg, circle.x, circle.y, written.length > 4 ? 20 : 26, "counters-number");
    text.textContent = written;
  };
  number(plan.whole, picture.whole, "whole");
  picture.parts.forEach((part, index) => number(plan.parts[index]!, part, "part"));
  if (plan.note && picture.too_big) {
    const note = textAt(svg, plan.width / 2, plan.note.y + plan.note.height / 2, 18, "counters-note");
    words(context, note, (text) => { note.textContent = text(COUNTERS_WORDS.tooBig); });
  }
  if (picture.show_facts) {
    picture.equations.forEach((terms, index) => {
      const row = plan.facts[index]!;
      const line = textAt(svg, plan.width / 2, row.y + row.height / 2, 20, "counters-fact");
      line.textContent = terms.map((term) => (typeof term === "string" ? term : termShown(term, picture.reveal))).join(" ");
    });
  }
}

// --- Equal groups ---

function drawEqualGroups(svg: SVGSVGElement, picture: EqualGroupsPicture, plan: EqualGroupsPlan): void {
  for (const ring of plan.rings) svg.append(element("circle", { cx: ring.x, cy: ring.y, r: ring.r }, "counters-ring"));
  plan.counters.forEach((group) => { for (const each of group) counter(svg, each.x, each.y, each.r, "counters-first"); });
  if (picture.show_total) {
    plan.totals.forEach((at, index) => { textAt(svg, at.x, at.y, at.size, "counters-total", picture.layout === "array" ? "start" : "middle").textContent = countText(picture.totals[index]!); });
  }
  // The multiplication of what is drawn; written for zero groups or zero in a group though the totals are off.
  if (picture.show_total || picture.zero) {
    const { product } = picture;
    textAt(svg, plan.width / 2, plan.product.y + plan.product.height / 2, 22, "counters-words").textContent = `${countText(product.groups)} × ${countText(product.per)} = ${countText(product.total)}`;
  }
}

// --- Sharing ---

function drawShare(svg: SVGSVGElement, picture: SharePicture, plan: SharePlan, context: CountersViewContext): void {
  svg.append(element("rect", { x: plan.pile.x, y: plan.pile.y, width: plan.pile.width, height: plan.pile.height, rx: 10 }, "counters-pile"));
  for (const each of plan.pileCounters) counter(svg, each.x, each.y, each.r, "counters-first");
  plan.rings.forEach((ring, index) => {
    svg.append(element("circle", { cx: ring.x, cy: ring.y, r: ring.r }, `counters-ring${index < picture.marked ? " counters-ring-marked" : ""}`));
    for (const each of plan.counters[index] ?? []) counter(svg, each.x, each.y, each.r, "counters-first");
  });
  // The left over, set apart: its place and word are kept whenever there could be one.
  if (picture.left_over > 0) {
    svg.append(element("rect", { x: plan.aside.x, y: plan.aside.y, width: plan.aside.width, height: plan.aside.height, rx: 10 }, "counters-aside"));
    for (const each of plan.asideCounters) counter(svg, each.x, each.y, each.r, "counters-first");
    const label = textAt(svg, plan.asideLabel.x, plan.asideLabel.y, 17, "counters-words");
    words(context, label, (text) => { label.textContent = text(COUNTERS_WORDS.leftOver); });
  }
  if (picture.reveal) {
    const { division } = picture;
    const line = textAt(svg, plan.width / 2, plan.division.y + plan.division.height / 2, 22, "counters-words");
    const values = { total: countText(division.total), divisor: countText(division.divisor), quotient: countText(division.quotient), remainder: countText(division.remainder) };
    words(context, line, (text) => {
      line.textContent = division.remainder > 0 ? text(COUNTERS_WORDS.remainder, values) : `${values.total} ÷ ${values.divisor} = ${values.quotient}`;
    });
  }
}

const NAMES: Record<CountersPicture["picture"], string> = {
  ten_frame: COUNTERS_WORDS.tenFrame, part_whole: COUNTERS_WORDS.partWhole, equal_groups: COUNTERS_WORDS.equalGroups, share: COUNTERS_WORDS.share,
};

/** The picture's name for screen readers, in the source language: a ten frame drawn as five frames is named so. */
export function countersName(picture: CountersPicture): string {
  return picture.picture === "ten_frame" && picture.frame_size === 5 ? COUNTERS_WORDS.fiveFrame : NAMES[picture.picture];
}

/** Draws one of the four pictures into the card. */
export function renderCounters(parent: HTMLElement, content: Record<string, unknown>, context: CountersViewContext = {}): void {
  const picture = content as unknown as CountersPicture;
  const plan = planCounters(picture);
  const svg = element("svg", { viewBox: `0 0 ${round(plan.width)} ${round(plan.height)}`, role: "group" }, `counters counters-${picture.picture}${context.live ? " counters-live" : ""}`);
  svg.dataset.picture = picture.picture;
  words(context, svg, (text) => svg.setAttribute("aria-label", text(countersName(picture))));
  if (picture.picture === "ten_frame") drawTenFrame(svg, picture, plan as TenFramePlan, context);
  else if (picture.picture === "part_whole") drawPartWhole(svg, picture, plan as PartWholePlan, context);
  else if (picture.picture === "equal_groups") drawEqualGroups(svg, picture, plan as EqualGroupsPlan);
  else drawShare(svg, picture, plan as SharePlan, context);
  parent.append(svg);
}
