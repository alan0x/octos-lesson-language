/**
 * The two-way table (decision 0043 §4) as SVG, drawn on a `counters` card from a component card's derived picture and
 * its plan. The table view: the categories' names, the counts, the rows' and columns' totals and the table's total; the
 * venn view (2 × 2): two circles in a rectangle, the four cells as the four regions. Given counts are written plainly,
 * worked-out ones in their own style, and ? where a count is not known or the answer is kept back. The event's cells are
 * highlighted, the given whole outlined, and with the learner's whole on the given one, everything outside it greyed.
 * The words are source texts the runtime localizes.
 */
import { CARD_LINE_PITCH } from "./card-text.js";
import { element, textAt, words, type CountersViewContext } from "./counters-svg.js";
import type { TwoWayCount, TwoWayPicture } from "./two-way-component.js";
import { drawEventRow } from "./event-words.js";
import {
  TWO_WAY_LABEL_SIZE, TWO_WAY_REGIONS, TWO_WAY_REGION_EDGES, TWO_WAY_TEXT_SIZE, twoWayEdgePath, twoWayOutlineEdges, twoWayRegionPath, twoWayFitLines, twoWayFitSize,
  type TwoWayPlan, type TwoWayRegion, type TwoWayVennPlan,
} from "./two-way-plan.js";

/** The card's own words, as source texts the runtime localizes. */
export const TWO_WAY_WORDS = {
  name: "双向表",
  total: "总数",
  totalOf: "总数 {n}",
  given: "题目给的",
  worked: "算出的",
  countsHidden: "没给的数：?",
  countsDone: "没给的数都已算出",
  countsShort: "数不够：有的数算不出",
  zero: "整体是 0，不写比例",
  unknown: "数不够，算不出概率",
} as const;

type Box = { x: number; y: number; width: number; height: number };

function rect(parent: Element, box: Box, className: string): SVGRectElement {
  const node = element("rect", { x: box.x, y: box.y, width: Math.max(0, box.width), height: Math.max(0, box.height) }, className);
  parent.append(node);
  return node;
}

/** A category's name in its box, on one line or two (`twoWayFitLines`): a text element a line; the group carries the whole name. */
function name(parent: Element, text: string, x: number, y: number, width: number, className: string, anchor: string, height = Infinity): SVGGElement {
  const group = element("g", { "data-text": text }, "two-way-name-group");
  const fit = twoWayFitLines(text, width, TWO_WAY_LABEL_SIZE, 12, height);
  fit.lines.forEach((line, index) => {
    const node = textAt(group, x, y + (index - (fit.lines.length - 1) / 2) * fit.size * CARD_LINE_PITCH, fit.size, className, anchor);
    node.textContent = line;
  });
  parent.append(group);
  return group;
}

/** A count's text class: given plainly, worked out in its own style, hidden as the answer's ?, unknown as a grey ?. */
export function twoWayCountClass(count: TwoWayCount): string {
  if (count.hidden) return "two-way-hidden";
  return count.state === "given" ? "two-way-given" : count.state === "worked" ? "two-way-worked" : "two-way-unknown";
}

function writeCount(parent: Element, x: number, y: number, width: number, count: TwoWayCount, out: boolean, anchor = "middle"): void {
  const size = twoWayFitSize(count.text, width, TWO_WAY_TEXT_SIZE);
  const text = textAt(parent, x, y, size, `two-way-count ${twoWayCountClass(count)}${out ? " two-way-out" : ""}`, anchor);
  text.textContent = count.text;
  text.setAttribute("data-state", count.hidden ? "hidden" : count.state);
}

/** Whether a place of the table (row R is the totals' row, column C the totals' column) is in the given whole. */
function inWhole(picture: TwoWayPicture, r: number, c: number): boolean {
  if (!picture.given_rows || !picture.given_columns) return true;
  return (r < picture.rows.length && picture.given_rows[r] === true) || (c < picture.columns.length && picture.given_columns[c] === true);
}

function drawTable(svg: SVGSVGElement, picture: TwoWayPicture, plan: TwoWayPlan, context: CountersViewContext): void {
  const xs = plan.xs!, ys = plan.ys!;
  const R = picture.rows.length, C = picture.columns.length;
  const group = element("g", {}, "two-way-table");
  const box = (r: number, c: number): Box => ({ x: xs[1 + c]!, y: ys[1 + r]!, width: xs[2 + c]! - xs[1 + c]!, height: ys[2 + r]! - ys[1 + r]! });
  // The header: each column's name, then Total; each row's name down the left, then Total.
  const head = (c: number, text: string, className: string) => {
    const width = xs[2 + c]! - xs[1 + c]! - 8;
    return name(group, text, xs[1 + c]! + (xs[2 + c]! - xs[1 + c]!) / 2, (ys[0]! + ys[1]!) / 2, width, className, "middle", ys[1]! - ys[0]! - 2);
  };
  const side = (r: number, text: string, className: string) => {
    const width = xs[1]! - xs[0]! - 12;
    return name(group, text, xs[0]! + 6, (ys[1 + r]! + ys[2 + r]!) / 2, width, className, "start", ys[2 + r]! - ys[1 + r]! - 2);
  };
  picture.columns.forEach((column, c) => head(c, column, "two-way-head"));
  picture.rows.forEach((row, r) => side(r, row, "two-way-label"));
  // The totals' column and row, named in the board's language.
  const totalHead = textAt(group, xs[1 + C]! + (xs[2 + C]! - xs[1 + C]!) / 2, (ys[0]! + ys[1]!) / 2, TWO_WAY_LABEL_SIZE, "two-way-head two-way-head-total");
  const totalSide = textAt(group, xs[0]! + 6, (ys[1 + R]! + ys[2 + R]!) / 2, TWO_WAY_LABEL_SIZE, "two-way-label two-way-head-total", "start");
  for (const node of [totalHead, totalSide]) words(context, node, (text) => { node.textContent = text(TWO_WAY_WORDS.total); });
  svg.append(group);
  // The places: the counts, the rows' totals, the columns' totals, the table's total.
  for (let r = 0; r <= R; r += 1) {
    for (let c = 0; c <= C; c += 1) {
      const out = picture.grey && !inWhole(picture, r, c);
      const cell = r < R && c < C;
      const at = box(r, c);
      const node = rect(group, at, `${cell ? "two-way-cell" : "two-way-total-cell"}${cell && picture.event?.[r]?.[c] ? " two-way-event" : ""}${out ? " two-way-out" : ""}`);
      node.setAttribute("data-place", `${r}:${c}`);
      const count = cell ? picture.cells[r]![c]! : r < R ? picture.row_totals[r]! : c < C ? picture.column_totals[c]! : picture.total;
      writeCount(group, at.x + at.width / 2, at.y + at.height / 2, at.width - 8, count, out);
    }
  }
  // The given whole outlined: the edges of its places that no other place of it shares.
  if (picture.given_rows && picture.given_columns) {
    const pieces: string[][] = [];
    for (let r = 0; r <= R; r += 1) for (let c = 0; c <= C; c += 1) {
      if (inWhole(picture, r, c)) pieces.push([`h ${r} ${c}`, `h ${r + 1} ${c}`, `v ${r} ${c}`, `v ${r} ${c + 1}`]);
    }
    const d = twoWayOutlineEdges(pieces).map((edge) => {
      const [kind, a, b] = edge.split(" ");
      const r = Number(a), c = Number(b);
      return kind === "h" ? `M ${xs[1 + c]} ${ys[1 + r]} H ${xs[2 + c]}` : `M ${xs[1 + c]} ${ys[1 + r]} V ${ys[2 + r]}`;
    }).join(" ");
    group.append(element("path", { d }, "two-way-whole"));
  }
}

function drawVenn(svg: SVGSVGElement, picture: TwoWayPicture, venn: TwoWayVennPlan, context: CountersViewContext): void {
  const group = element("g", {}, "two-way-venn");
  const regionOf = (r: number, c: number) => TWO_WAY_REGIONS[r]![c]!;
  const wholeRegions: TwoWayRegion[] = [];
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < 2; c += 1) {
      const region = regionOf(r, c);
      const out = picture.grey && !inWhole(picture, r, c);
      if (picture.given_rows && inWhole(picture, r, c)) wholeRegions.push(region);
      const path = element("path", { d: twoWayRegionPath(venn, region), "fill-rule": "evenodd" }, `two-way-region${picture.event?.[r]?.[c] ? " two-way-event" : ""}${out ? " two-way-out" : ""}`);
      path.setAttribute("data-region", region);
      group.append(path);
    }
  }
  group.append(element("circle", { cx: venn.left.x, cy: venn.left.y, r: venn.radius }, "two-way-circle"));
  group.append(element("circle", { cx: venn.right.x, cy: venn.right.y, r: venn.radius }, "two-way-circle"));
  rect(group, venn.box, "two-way-box");
  if (wholeRegions.length) group.append(element("path", { d: twoWayOutlineEdges(wholeRegions.map((region) => TWO_WAY_REGION_EDGES[region])).map((edge) => twoWayEdgePath(venn, edge)).join(" ") }, "two-way-whole"));
  // Each region's count.
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < 2; c += 1) {
      const region = regionOf(r, c);
      const at = venn.counts[region];
      const out = picture.grey && !inWhole(picture, r, c);
      writeCount(group, at.x, at.y, region === "both" ? 52 : 80, picture.cells[r]![c]!, out, region === "outside" ? "end" : "middle");
    }
  }
  // The circles' names with their totals; the table's total in the corner; the other two categories' totals under it.
  const named = (text: string, x: number, anchor: string) => name(group, text, x, venn.names.left.y, venn.names.width, "two-way-name", anchor);
  named(`${picture.rows[0]} (${picture.row_totals[0]!.text})`, venn.names.left.x, "end");
  named(`${picture.columns[0]} (${picture.column_totals[0]!.text})`, venn.names.right.x, "start");
  const total = textAt(group, venn.total.x, venn.total.y, TWO_WAY_LABEL_SIZE, `two-way-name ${twoWayCountClass(picture.total)}`, "start");
  words(context, total, (text) => { total.textContent = text(TWO_WAY_WORDS.totalOf, { n: picture.total.text }); });
  const rest = `${picture.rows[1]} (${picture.row_totals[1]!.text}) · ${picture.columns[1]} (${picture.column_totals[1]!.text})`;
  const line = textAt(group, venn.totals.x + venn.totals.width / 2, venn.totals.y + venn.totals.height / 2, twoWayFitSize(rest, venn.totals.width - 40, TWO_WAY_LABEL_SIZE), "two-way-name");
  line.textContent = rest;
  svg.append(group);
}

/** The answer's row as written: P = the share, ? while hidden; or the missing counts' words. */
export function twoWayAnswerText(picture: TwoWayPicture, text: (source: string, values?: Record<string, string | number>) => string): string {
  const answer = picture.answer;
  if (answer.kind === "counts") return answer.hidden ? text(TWO_WAY_WORDS.countsHidden) : text(answer.complete ? TWO_WAY_WORDS.countsDone : TWO_WAY_WORDS.countsShort);
  if (answer.hidden) return "P = ?";
  if (answer.kind === "share") return `P = ${answer.text}`;
  return text(answer.kind === "zero" ? TWO_WAY_WORDS.zero : TWO_WAY_WORDS.unknown);
}

export function drawTwoWay(svg: SVGSVGElement, picture: TwoWayPicture, plan: TwoWayPlan, context: CountersViewContext = {}): void {
  if (picture.view === "venn" && plan.venn) drawVenn(svg, picture, plan.venn, context);
  else drawTable(svg, picture, plan, context);
  if (plan.event && picture.event_words) drawEventRow(svg, picture.event_words, plan.event, context, "two-way-words", true);
  const answer = textAt(svg, plan.width / 2, plan.answer.y + plan.answer.height / 2, TWO_WAY_TEXT_SIZE, "two-way-answer");
  words(context, answer, (text) => {
    const written = twoWayAnswerText(picture, text);
    answer.textContent = written;
    answer.setAttribute("font-size", String(twoWayFitSize(written, plan.width - 32, TWO_WAY_TEXT_SIZE)));
  });
  // The legend: how a given count and a worked-out one are written.
  const legend = element("g", {}, "two-way-legend");
  const y = plan.legend.y + plan.legend.height / 2;
  const sample = (x: number, className: string) => { const node = textAt(legend, x, y, 16, `two-way-count ${className}`); node.textContent = "8"; };
  const said = (x: number, source: string) => { const node = textAt(legend, x, y, 14, "two-way-legend-text", "start"); words(context, node, (text) => { node.textContent = text(source); }); };
  sample(plan.width / 2 - 150, "two-way-given");
  said(plan.width / 2 - 138, TWO_WAY_WORDS.given);
  sample(plan.width / 2 + 30, "two-way-worked");
  said(plan.width / 2 + 42, TWO_WAY_WORDS.worked);
  svg.append(legend);
}
