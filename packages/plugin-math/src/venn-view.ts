/**
 * The venn card (decision 0043 §3) as SVG, drawn on a `counters` card from a component card's derived picture and
 * its plan. Loops: a universal rectangle, each set's loop (an empty overlap drawn as any other region), its label (?
 * while kept back), each item at its spot in its region or in its slot in the waiting row. Carroll: the same items in a
 * table's cells (in / not in each set). A region too crowded for its items (0043 §17.8 (a)) shows a chip with the count
 * of its items placed, and those items are written in a list under the picture after the region's words. The words are
 * source texts the runtime localizes; a set's or an item's label is the lesson's own text, drawn as written.
 */
import { element, textAt, words, type CountersViewContext, type Text } from "./counters-svg.js";
import type { VennPicture, VennShape } from "./venn-component.js";
import { vennTextWidth, type VennBox, type VennChip, type VennList, type VennPlan, type VennText } from "./venn-plan.js";

/** The card's own words, as source texts the runtime localizes. */
export const VENN_WORDS = {
  name: "韦恩图",
  /** The card's name for screen readers when drawn as a table. */
  carroll: "卡罗尔图",
  /** Carroll: the column or row of items not in a set. */
  not: "不是{label}",
  /** The waiting row's caption. */
  waiting: "还没放入",
  /** place: an asked item and its region (or ?). */
  answer: "{item}：{region}",
  in: "在{a}里",
  notIn: "不在{a}里",
  only: "只在{a}里",
  both: "在{a}和{b}里",
  onlyTwo: "只在{a}和{b}里",
  all: "在{a}、{b}和{c}里",
  none: "不在任何一组里",
  /** A crowded region's count chip: how many of its items are placed (one: its own words, for the English singular). */
  count: "{n} 个",
  countOne: "1 个",
  /** A crowded region's row of the list under the picture, before its items. */
  listed: "{region}：",
} as const;

/** A region in the board's words, from the sets' labels: "只在{a}里", "在{a}和{b}里", "不在任何一组里"; one set: in or not in it. */
export function vennRegionWords(text: Text, labels: readonly string[], code: number): string {
  const names = labels.filter((_label, k) => code & (1 << k));
  if (labels.length === 1) return text(names.length ? VENN_WORDS.in : VENN_WORDS.notIn, { a: labels[0]! });
  if (!names.length) return text(VENN_WORDS.none);
  if (names.length === labels.length) return names.length === 2 ? text(VENN_WORDS.both, { a: names[0]!, b: names[1]! }) : text(VENN_WORDS.all, { a: names[0]!, b: names[1]!, c: names[2]! });
  return names.length === 1 ? text(VENN_WORDS.only, { a: names[0]! }) : text(VENN_WORDS.onlyTwo, { a: names[0]!, b: names[1]! });
}

/** An asked item's line: its region, or ? while kept back. */
export function vennAnswerLine(text: Text, picture: VennPicture, index: number): string {
  const item = picture.items[index]!;
  const region = item.hidden ? "?" : vennRegionWords(text, picture.sets.map((set) => set.label), item.region);
  return text(VENN_WORDS.answer, { item: item.label, region });
}

/** The figure each catalogue shape is drawn as, in a unit box (the catalogue's properties are these figures'). */
const pentagon = Array.from({ length: 5 }, (_, k) => [0.5 + 0.5 * Math.cos(((-90 + 72 * k) * Math.PI) / 180), 0.55 + 0.5 * Math.sin(((-90 + 72 * k) * Math.PI) / 180)] as [number, number]);
const hexagon = Array.from({ length: 6 }, (_, k) => [0.5 + 0.5 * Math.cos((60 * k * Math.PI) / 180), 0.5 + 0.5 * Math.sin((60 * k * Math.PI) / 180)] as [number, number]);
export const VENN_SHAPE_POINTS: Readonly<Record<Exclude<VennShape, "circle">, ReadonlyArray<[number, number]>>> = {
  square: [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]],
  rectangle: [[0, 0.25], [1, 0.25], [1, 0.75], [0, 0.75]],
  rhombus: [[0.5, 0], [0.85, 0.5], [0.5, 1], [0.15, 0.5]],
  parallelogram: [[0.28, 0.25], [1, 0.25], [0.72, 0.75], [0, 0.75]],
  trapezoid: [[0.15, 0.2], [0.6, 0.2], [1, 0.8], [0, 0.8]],
  kite: [[0.5, 0], [0.8, 0.4], [0.5, 1], [0.2, 0.4]],
  equilateral: [[0.5, 0.07], [1, 0.93], [0, 0.93]],
  isosceles: [[0.5, 0], [0.8, 1], [0.2, 1]],
  right_triangle: [[0.2, 0.1], [0.2, 0.9], [0.8, 0.9]],
  scalene: [[0, 0.9], [1, 0.9], [0.2, 0.1]],
  pentagon,
  hexagon,
};

function drawShape(parent: Element, shape: VennShape, box: VennBox): void {
  if (shape === "circle") {
    parent.append(element("circle", { cx: box.x + box.width / 2, cy: box.y + box.height / 2, r: box.width / 2 }, "venn-shape"));
    return;
  }
  const points = VENN_SHAPE_POINTS[shape].map(([x, y]) => `${(box.x + x * box.width).toFixed(1)},${(box.y + y * box.height).toFixed(1)}`).join(" ");
  const polygon = element("polygon", { points }, "venn-shape");
  polygon.setAttribute("data-shape", shape);
  parent.append(polygon);
}

/** A text squeezed to its room when the words written are wider (never cut). */
function fitTo(node: SVGTextElement, written: string, size: number, width: number): void {
  // Near its room (the estimate is a little over the real width), the text is held to the estimate or the room.
  const estimate = vennTextWidth(written, size);
  if (estimate > 0.9 * width) {
    node.setAttribute("textLength", String(Math.round(Math.min(width, estimate))));
    node.setAttribute("lengthAdjust", "spacingAndGlyphs");
  } else {
    node.removeAttribute?.("textLength");
    node.removeAttribute?.("lengthAdjust");
  }
}

function writeText(parent: Element, place: VennText, className: string, written: string, anchor = "middle"): SVGTextElement {
  const node = textAt(parent, place.x, place.y, place.size, className, anchor);
  node.textContent = written;
  fitTo(node, written, place.size, place.width);
  return node;
}

/**
 * A crowded region (0043 §17.8 (a)): its chip with the count of its items placed, and its row of the list under the
 * picture, its words (the sets' labels, ? while kept back) then each item placed (a shape item with its figure);
 * nothing while none is placed. The room
 * is the plan's, kept for every item, so placing one never moves anything.
 */
function drawList(svg: SVGSVGElement, picture: VennPicture, list: VennList, context: CountersViewContext): void {
  const shown = list.entries.filter((entry) => picture.items[entry.item]!.placed);
  if (!shown.length) return;
  const group = element("g", { "data-region": list.region }, "venn-count");
  const chip = list.count;
  group.append(element("rect", { x: chip.x, y: chip.y, width: chip.width, height: chip.height, rx: chip.height / 2 }, "venn-count-chip"));
  const count = textAt(group, chip.x + chip.width / 2, chip.y + chip.height / 2, chip.size, "venn-count-text");
  words(context, count, (text) => {
    const written = shown.length === 1 ? text(VENN_WORDS.countOne) : text(VENN_WORDS.count, { n: shown.length });
    count.textContent = written;
    fitTo(count, written, chip.size, chip.width - 14);
  });
  svg.append(group);
  const row = element("g", { "data-region": list.region }, "venn-list");
  const heading = textAt(row, list.heading.x, list.heading.y, list.heading.size, "venn-list-heading", "start");
  words(context, heading, (text) => {
    const labels = picture.sets.map((set) => (set.hidden ? "?" : set.label));
    const written = text(VENN_WORDS.listed, { region: vennRegionWords(text, labels, list.region) });
    heading.textContent = written;
    fitTo(heading, written, list.heading.size, list.heading.width);
  });
  for (const entry of shown) {
    const item = picture.items[entry.item]!;
    if (item.shape && entry.icon) drawShape(row, item.shape, entry.icon);
    const node = textAt(row, entry.x, entry.y, entry.size, `venn-list-item${item.asked ? " venn-item-asked" : ""}`);
    node.setAttribute("data-item", String(entry.item));
    node.setAttribute("data-region", String(item.region));
    node.textContent = item.label;
    fitTo(node, item.label, entry.size, entry.width);
  }
  svg.append(row);
}

function drawItem(parent: Element, picture: VennPicture, index: number, chip: VennChip): void {
  const item = picture.items[index]!;
  const group = element("g", { "data-item": index, "data-region": item.placed ? item.region : "waiting" }, `venn-item ${item.placed ? "venn-item-placed" : "venn-item-waiting"}${item.asked ? " venn-item-asked" : ""}`);
  group.append(element("rect", { x: chip.x, y: chip.y, width: chip.width, height: chip.height, rx: chip.height / 2 }, "venn-chip"));
  let left = chip.x + 7;
  if (item.shape) {
    const icon = chip.height - 6;
    drawShape(group, item.shape, { x: left, y: chip.y + 3, width: icon, height: icon });
    left += icon + 4;
  }
  const room = chip.x + chip.width - 7 - left;
  // A crowded region's word item may be written on two lines; its label is the lesson's, split at a space.
  const lines = chip.lines ?? [item.label];
  lines.forEach((line, at) => {
    const y = chip.y + chip.height / 2 + (lines.length === 2 ? (at === 0 ? -0.62 : 0.62) * chip.size : 0);
    const label = textAt(group, left + room / 2, y, chip.size, "venn-item-text");
    label.textContent = line;
    fitTo(label, line, chip.size, room);
  });
  // An asked item kept back: a ? on its chip, its region the question.
  if (item.asked && item.hidden) {
    const r = Math.min(10, chip.height / 2);
    group.append(element("circle", { cx: chip.x + chip.width, cy: chip.y + 2, r }, "venn-ask"));
    textAt(group, chip.x + chip.width, chip.y + 2, r * 1.4, "venn-ask-mark").textContent = "?";
  }
  parent.append(group);
}

function drawLoops(svg: SVGSVGElement, picture: VennPicture, plan: VennPlan): void {
  const group = element("g", {}, "venn-loops");
  // Fills first, then every line over them, so each region reads clearly; an empty one is drawn as any other.
  for (const loop of plan.loops) group.append(element("circle", { cx: loop.cx, cy: loop.cy, r: loop.r }, `venn-loop-fill venn-set-${loop.set}`));
  for (const loop of plan.loops) {
    const line = element("circle", { cx: loop.cx, cy: loop.cy, r: loop.r }, `venn-loop venn-set-${loop.set}`);
    line.setAttribute("data-set", String(loop.set));
    group.append(line);
  }
  svg.append(group);
  picture.sets.forEach((set, k) => {
    const place = plan.setLabels[k];
    if (place) writeText(svg, place, `venn-set-label venn-set-${k}${set.hidden ? " venn-hidden" : ""}`, set.hidden ? "?" : set.label).setAttribute("data-set", String(k));
  });
}

function drawCarroll(svg: SVGSVGElement, picture: VennPicture, plan: VennPlan, context: CountersViewContext): void {
  const group = element("g", {}, "venn-table");
  for (const cell of plan.cells ?? []) {
    const rect = element("rect", { x: cell.box.x, y: cell.box.y, width: cell.box.width, height: cell.box.height }, `venn-cell${cell.empty ? " venn-cell-empty" : ""}`);
    rect.setAttribute("data-region", String(cell.region));
    group.append(rect);
  }
  svg.append(group);
  for (const head of plan.heads ?? []) {
    const set = picture.sets[head.set]!;
    const label = set.hidden ? "?" : set.label;
    const node = textAt(svg, head.text.x, head.text.y, head.text.size, `venn-head venn-set-${head.set}${set.hidden ? " venn-hidden" : ""}`);
    node.setAttribute("data-set", String(head.set));
    node.setAttribute("data-inside", String(head.inside));
    words(context, node, (text) => {
      const written = head.inside ? label : text(VENN_WORDS.not, { label });
      node.textContent = written;
      fitTo(node, written, head.text.size, head.box.width - 12);
    });
  }
}

export function drawVenn(svg: SVGSVGElement, picture: VennPicture, plan: VennPlan, context: CountersViewContext = {}): void {
  // Drawn as a table, the card is named a Carroll diagram (its words bound in place of the counters card's name).
  if (picture.view === "carroll") words(context, svg, (text) => svg.setAttribute("aria-label", text(VENN_WORDS.carroll)));
  svg.append(element("rect", { x: plan.universe.x, y: plan.universe.y, width: plan.universe.width, height: plan.universe.height }, picture.view === "carroll" ? "venn-table-frame" : "venn-universe"));
  if (picture.view === "carroll") drawCarroll(svg, picture, plan, context);
  else drawLoops(svg, picture, plan);
  // The waiting row: always drawn (the learner may take every item back), its caption above the chips.
  svg.append(element("rect", { x: plan.tray.x, y: plan.tray.y, width: plan.tray.width, height: plan.tray.height, rx: 8 }, "venn-tray"));
  const caption = textAt(svg, plan.caption.x, plan.caption.y, plan.caption.size, "venn-tray-caption", "start");
  words(context, caption, (text) => { caption.textContent = text(VENN_WORDS.waiting); });
  // An item placed in a crowded region is written in the list (and counted on its chip), not drawn as a chip.
  const crowded = new Set(plan.lists.map((list) => list.region));
  const items = element("g", {}, "venn-items");
  picture.items.forEach((item, index) => {
    if (item.placed && crowded.has(item.region)) return;
    drawItem(items, picture, index, item.placed ? plan.spots[index]! : plan.slots[index]!);
  });
  svg.append(items);
  for (const list of plan.lists) drawList(svg, picture, list, context);
  picture.answers.forEach((index, line) => {
    const place = plan.answers[line]!;
    const node = textAt(svg, place.x, place.y, place.size, "venn-answer");
    node.setAttribute("data-item", String(index));
    words(context, node, (text) => {
      const written = vennAnswerLine(text, picture, index);
      node.textContent = written;
      fitTo(node, written, place.size, place.width);
    });
  });
}
