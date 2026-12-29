/**
 * The counters-and-groups pictures (decision 0035) as SVG, from a component card's derived picture and its plan.
 * Numbers are written as the picture gives them (the same formatter as the facts); the component's own words
 * (「总数」「剩下」「余下」「这一部分比整体大」, the remainder's 「余」) come from `localize`, the runtime's
 * translator, so they follow the board's language. A live ten frame marks each cell for a tap (`data-oll-tap`:
 * `empty`, `counter` or `crossed`, with the cell's place); the board sends it to the card's component. The tape
 * pictures (decision 0036) are drawn by `tape-view.ts`; the part-whole bar here, beside the bond.
 */
import { countText } from "./counters-common.js";
import { element, round, SVG, textAt, words, type CountersViewContext, type Text } from "./counters-svg.js";
import {
  planCounters, type CountersPicture, type EqualGroupsPlan, type PartWholePlan, type SharePlan, type TenFramePlan,
} from "./counters-plan.js";
import type { CompareBarsPlan, PartWholeBarPlan, RatioLinePlan, RatioTablePlan, UnitBarsPlan } from "./tape-plan.js";
import { drawCompareBars, drawRatioLine, drawRatioTable, drawUnitBars, TAPE_WORDS } from "./tape-view.js";
import type { FractionPartsPlan, FractionStripsPlan, HundredGridPlan } from "./fraction-plan.js";
import { drawFractionParts, FRACTION_WORDS } from "./fraction-view.js";
import { drawFractionStrips, updateFractionStrips } from "./fraction-strips-view.js";
import { drawHundredGrid, hundredGridDrag, hundredGridKey, updateHundredGrid } from "./hundred-grid-view.js";
import type { ClockPlan, CoinsPlan } from "./time-coins-plan.js";
import { drawClock, drawCoins, TIME_COINS_WORDS } from "./time-coins-view.js";
import { drawRuler, RULER_WORDS } from "./ruler-view.js";
import type { RulerPlan } from "./ruler-plan.js";
import type { ProtractorPlan } from "./protractor-plan.js";
import { drawProtractor, PROTRACTOR_WORDS } from "./protractor-view.js";
import type { ScalePlan } from "./scale-plan.js";
import { drawScale, SCALE_WORDS } from "./scale-view.js";
import type { AreaModelPlan } from "./area-model-plan.js";
import { drawAreaModel, AREA_MODEL_WORDS } from "./area-model-view.js";
import type { AlgebraTilesPlan } from "./algebra-tiles-plan.js";
import { drawAlgebraTiles, ALGEBRA_TILES_WORDS } from "./algebra-tiles-view.js";
import type { FractionProductPlan } from "./fraction-product-plan.js";
import { drawFractionProduct, FRACTION_PRODUCT_WORDS } from "./fraction-product-view.js";
import type { BalancePlan } from "./balance-plan.js";
import { drawBalance, BALANCE_WORDS } from "./balance-view.js";
import type { ChancePlan } from "./chance-plan.js";
import { drawChance, CHANCE_WORDS } from "./chance-view.js";
import type { SampleSpacePlan } from "./sample-space-plan.js";
import { drawSampleSpace, SAMPLE_SPACE_WORDS } from "./sample-space-view.js";
import type { VennPlan } from "./venn-plan.js";
import { drawVenn, VENN_WORDS } from "./venn-view.js";
import type { TwoWayPlan } from "./two-way-plan.js";
import { drawTwoWay, TWO_WAY_WORDS } from "./two-way-view.js";

export type { CountersViewContext } from "./counters-svg.js";
export { TAPE_WORDS } from "./tape-view.js";
export { FRACTION_WORDS } from "./fraction-view.js";
export { TIME_COINS_WORDS } from "./time-coins-view.js";
export { SCALE_WORDS, SCALE_UNIT_WORDS } from "./scale-view.js";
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

/** The part-whole numbers as a bar (decision 0036 §1): the whole's bar above, the parts' segments under it. */
function drawPartWholeBar(svg: SVGSVGElement, picture: PartWholePicture, plan: PartWholeBarPlan, context: CountersViewContext): void {
  const bar = (box: { x: number; y: number; width: number; height: number }, value: Exclude<PartWholeTerm, string>, role: string) => {
    svg.append(element("rect", { x: box.x, y: box.y, width: Math.max(0, box.width), height: box.height }, `tape-bar tape-${role}${value.unknown ? " tape-unknown" : ""}`));
    const written = termShown(value, picture.reveal);
    textAt(svg, box.x + box.width / 2, box.y + box.height / 2, written.length > 4 ? 18 : 22, "counters-number").textContent = written;
  };
  bar(plan.whole, picture.whole, "whole");
  picture.parts.forEach((part, index) => {
    const box = plan.parts[index];
    if (box) bar(box, part, "part");
  });
  if (plan.note && picture.too_big) {
    const note = textAt(svg, plan.width / 2, plan.note.y + plan.note.height / 2, 18, "counters-note");
    words(context, note, (text) => { note.textContent = text(COUNTERS_WORDS.tooBig); });
  }
  if (picture.show_facts) {
    picture.equations.forEach((terms, index) => {
      const row = plan.facts[index]!;
      textAt(svg, plan.width / 2, row.y + row.height / 2, 20, "counters-fact").textContent = terms.map((term) => (typeof term === "string" ? term : termShown(term, picture.reveal))).join(" ");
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
  compare_bars: TAPE_WORDS.compareBars, unit_bars: TAPE_WORDS.unitBars, ratio_table: TAPE_WORDS.ratioTable,
  fraction_parts: FRACTION_WORDS.fractionParts, fraction_strips: FRACTION_WORDS.fractionStrips, hundred_grid: FRACTION_WORDS.hundredGrid,
  clock: TIME_COINS_WORDS.clock, coins: TIME_COINS_WORDS.coins,
  ruler: RULER_WORDS.ruler,
  scale: SCALE_WORDS.jug,
  protractor: PROTRACTOR_WORDS.protractor,
  area_model: AREA_MODEL_WORDS.areaModel,
  algebra_tiles: ALGEBRA_TILES_WORDS.algebraTiles,
  fraction_product: FRACTION_PRODUCT_WORDS.name,
  balance: BALANCE_WORDS.balance,
  chance: CHANCE_WORDS.name,
  sample_space: SAMPLE_SPACE_WORDS.name,
  venn: VENN_WORDS.name,
  two_way: TWO_WAY_WORDS.name,
};

/**
 * The picture's name for screen readers, in the source language: a ten frame drawn as five frames is named so, and a
 * ratio table drawn as a double number line.
 */
export function countersName(picture: CountersPicture): string {
  if (picture.picture === "ten_frame" && picture.frame_size === 5) return COUNTERS_WORDS.fiveFrame;
  if (picture.picture === "ratio_table" && picture.layout === "double_number_line") return TAPE_WORDS.doubleNumberLine;
  // A scale is named by its instrument (decision 0041 §4).
  if (picture.picture === "scale") return SCALE_WORDS[picture.instrument];
  return NAMES[picture.picture];
}

/** Draws one of the pictures drawn as `counters` cards into the card. */
export function renderCounters(parent: HTMLElement, content: Record<string, unknown>, context: CountersViewContext = {}): void {
  const picture = content as unknown as CountersPicture;
  const plan = planCounters(picture);
  const svg = element("svg", { viewBox: `0 0 ${round(plan.width)} ${round(plan.height)}`, role: "group" }, `counters counters-${picture.picture}${context.live ? " counters-live" : ""}`);
  svg.dataset.picture = picture.picture;
  words(context, svg, (text) => svg.setAttribute("aria-label", text(countersName(picture))));
  if (picture.picture === "ten_frame") drawTenFrame(svg, picture, plan as TenFramePlan, context);
  else if (picture.picture === "part_whole" && picture.layout === "bar") drawPartWholeBar(svg, picture, plan as PartWholeBarPlan, context);
  else if (picture.picture === "part_whole") drawPartWhole(svg, picture, plan as PartWholePlan, context);
  else if (picture.picture === "equal_groups") drawEqualGroups(svg, picture, plan as EqualGroupsPlan);
  else if (picture.picture === "share") drawShare(svg, picture, plan as SharePlan, context);
  else if (picture.picture === "compare_bars") drawCompareBars(svg, picture, plan as CompareBarsPlan);
  else if (picture.picture === "unit_bars") drawUnitBars(svg, picture, plan as UnitBarsPlan, context);
  else if (picture.picture === "fraction_parts") drawFractionParts(svg, picture, plan as FractionPartsPlan);
  else if (picture.picture === "fraction_strips") drawFractionStrips(svg, picture, plan as FractionStripsPlan, context);
  else if (picture.picture === "hundred_grid") drawHundredGrid(svg, picture, plan as HundredGridPlan, context);
  else if (picture.picture === "clock") drawClock(svg, picture, plan as ClockPlan, context);
  else if (picture.picture === "coins") drawCoins(svg, picture, plan as CoinsPlan, context);
  else if (picture.picture === "ruler") drawRuler(svg, picture, plan as RulerPlan, context);
  else if (picture.picture === "scale") drawScale(svg, picture, plan as ScalePlan, context);
  else if (picture.picture === "protractor") drawProtractor(svg, picture, plan as ProtractorPlan, context);
  else if (picture.picture === "area_model") drawAreaModel(svg, picture, plan as AreaModelPlan, context);
  else if (picture.picture === "algebra_tiles") drawAlgebraTiles(svg, picture, plan as AlgebraTilesPlan, context);
  else if (picture.picture === "fraction_product") drawFractionProduct(svg, picture, plan as FractionProductPlan, context);
  else if (picture.picture === "balance") drawBalance(svg, picture, plan as BalancePlan, context);
  else if (picture.picture === "chance") drawChance(svg, picture, plan as ChancePlan, context);
  else if (picture.picture === "sample_space") drawSampleSpace(svg, picture, plan as SampleSpacePlan, context);
  else if (picture.picture === "venn") drawVenn(svg, picture, plan as VennPlan, context);
  else if (picture.picture === "two_way") drawTwoWay(svg, picture, plan as TwoWayPlan, context);
  else if (picture.layout === "double_number_line") drawRatioLine(svg, picture, plan as RatioLinePlan);
  else drawRatioTable(svg, picture, plan as RatioTablePlan);
  parent.append(svg);
}

/**
 * Brings a card's picture to its new values in place, so its pieces move and its buttons keep the focus (decision
 * 0049: the hundred grid and the fraction strips). False when it has to be drawn anew, as every other picture is.
 */
export function updateCounters(parent: Element, content: Record<string, unknown>, context: CountersViewContext = {}): boolean {
  const picture = content as unknown as CountersPicture;
  const svg = parent.querySelector<SVGSVGElement>("svg.counters");
  if (!svg || svg.dataset.picture !== picture.picture) return false;
  const updated = picture.picture === "hundred_grid" ? updateHundredGrid(svg, picture, context)
    : picture.picture === "fraction_strips" ? updateFractionStrips(svg, picture, context) : false;
  if (updated) svg.classList.toggle("counters-live", context.live === true);
  return updated;
}

/**
 * A drag on a picture's `data-oll-drag` part, from where it was pressed: each place of the pointer as the tap that
 * brings the card there. Undefined when that part takes no drag now.
 */
export function countersDrag(target: Element, clientX: number): ((clientX: number) => { kind: string; place: number }) | undefined {
  const part = target.closest<SVGElement>("[data-oll-drag]"), svg = target.closest<SVGSVGElement>("svg.counters");
  return part && svg ? hundredGridDrag(svg, part.dataset.ollDrag === "grip" ? "grip" : "columns", clientX) : undefined;
}

/** A key on a picture's grip, as the tap it stands for; undefined for any other key or place. */
export function countersKey(target: Element, key: string): { kind: string; place: number } | undefined {
  const svg = target.closest('[data-oll-drag="grip"]')?.closest<SVGSVGElement>("svg.counters");
  return svg ? hundredGridKey(svg, key) : undefined;
}
