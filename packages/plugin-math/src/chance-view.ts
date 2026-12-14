/**
 * The chance card (decision 0043) as SVG, drawn on a `counters` card from a component card's derived picture and its
 * plan: a spinner (sections sized by their counts, angles exact), a bag of counters, a die's faces (pips when every
 * face is 1 to 6) or a coin; the event's outcomes marked (a heavy outline, ✓ in the legend). draw sets the counters
 * taken out aside in a tray (the question's plain, the learner's one ringed), each leaving its place in the bag empty; a
 * live draw card marks for a tap each counter left of a colour Draw does not name (`data-oll-tap`: `take:<row place>`).
 * trials draws the 200 results' cells in four blocks of 50, the first n filled, and the event's share against its
 * probability. Every word is at least 14 units (`CHANCE_TEXT`) unless a long label must shrink to fit. Words are source
 * texts the runtime localizes; the answer is ? while hidden.
 */
import { element, round, textAt, words, type CountersViewContext, type Text } from "./counters-svg.js";
import type { ChanceDeviceKind, ChanceDevicePicture, ChanceLikelihood, ChanceOutcomePicture, ChancePicture } from "./chance-component.js";
import { CHANCE_TEXT, chanceTextLength, type ChanceDevicePlan, type ChancePlan } from "./chance-plan.js";
import type { Box } from "./counters-plan.js";

/** The card's own words, as source texts the runtime localizes. */
export const CHANCE_WORDS = {
  name: "机会",
  // The legend's header and footer.
  outcome: "结果",
  count: "数量",
  chance: "概率",
  tally: "记录",
  event: "✓ 事件",
  left: "袋里还剩 {n}",
  // compare: each device's heading.
  first: "第一个：{kind}",
  second: "第二个：{kind}",
  spinner: "转盘",
  bag: "袋子",
  die: "骰子",
  coin: "硬币",
  // The answer.
  answer: "概率 {line}，{word}",
  answerHidden: "概率 ?",
  deviceAnswer: "概率 {line}",
  impossible: "不可能",
  unlikely: "不太可能",
  even: "可能性一半",
  likely: "很可能",
  certain: "一定",
  moreFirst: "第一个更容易",
  moreSecond: "第二个更容易",
  moreEqual: "一样容易",
  drawAnswer: "摸出后概率 {line}，{word}",
  drawHidden: "摸出后概率 ?",
  empty: "袋子空了",
  tray: "摸出的：{n}",
  results: "前 {n} 次",
  trialsAnswer: "事件占 {share}，概率 {line}",
  trialsNone: "还没有结果，概率 {line}",
  trialsHidden: "事件占 ?，概率 ?",
} as const;

const LIKELIHOOD: Record<ChanceLikelihood, string> = { impossible: CHANCE_WORDS.impossible, unlikely: CHANCE_WORDS.unlikely, even: CHANCE_WORDS.even, likely: CHANCE_WORDS.likely, certain: CHANCE_WORDS.certain };
const KIND: Record<ChanceDeviceKind, string> = { spinner: CHANCE_WORDS.spinner, bag: CHANCE_WORDS.bag, die: CHANCE_WORDS.die, coin: CHANCE_WORDS.coin };

/** The answer's row as the board writes it: ? while hidden. */
export function chanceAnswer(text: Text, picture: ChancePicture): string {
  const device = picture.devices[0]!;
  if (picture.question === "compare") {
    if (!picture.more) return "?";
    return text(picture.more === "first" ? CHANCE_WORDS.moreFirst : picture.more === "second" ? CHANCE_WORDS.moreSecond : CHANCE_WORDS.moreEqual);
  }
  if (picture.question === "draw") {
    if (device.empty) return text(CHANCE_WORDS.empty);
    if (!device.probability) return text(CHANCE_WORDS.drawHidden);
    return text(CHANCE_WORDS.drawAnswer, { line: device.probability.line, word: text(LIKELIHOOD[device.probability.word]) });
  }
  if (picture.question === "trials") {
    const trials = picture.trials!;
    if (!device.probability) return text(CHANCE_WORDS.trialsHidden);
    if (!trials.share) return text(CHANCE_WORDS.trialsNone, { line: device.probability.line });
    return text(CHANCE_WORDS.trialsAnswer, { share: trials.share, line: device.probability.line });
  }
  if (!device.probability) return text(CHANCE_WORDS.answerHidden);
  return text(CHANCE_WORDS.answer, { line: device.probability.line, word: text(LIKELIHOOD[device.probability.word]) });
}

/** A compare device's own row: its probability, or ? while hidden. */
export function chanceDeviceAnswer(text: Text, device: ChanceDevicePicture): string {
  return device.probability ? text(CHANCE_WORDS.deviceAnswer, { line: device.probability.line }) : text(CHANCE_WORDS.answerHidden);
}

/** Text fitted to a width: the font size that keeps it inside (never below 7). */
function fitted(parent: Element, x: number, y: number, size: number, width: number, value: string, className: string, anchor = "middle"): SVGTextElement {
  const fits = Math.min(size, (width - 2) / Math.max(1, chanceTextLength(value) * 0.6));
  const text = textAt(parent, x, y, round(Math.max(7, fits)), className, anchor);
  text.textContent = value;
  return text;
}
/** Localized words fitted to a width, refitted whenever the language changes. */
function fittedWords(parent: Element, x: number, y: number, size: number, width: number, className: string, context: CountersViewContext, write: (text: Text) => string, anchor = "middle"): void {
  const node = textAt(parent, x, y, size, className, anchor);
  words(context, node, (text) => {
    const value = write(text);
    node.textContent = value;
    node.setAttribute("font-size", String(round(Math.max(7, Math.min(size, (width - 2) / Math.max(1, chanceTextLength(value) * 0.6))))));
  });
}

const colourClass = (outcome: ChanceOutcomePicture) => `chance-colour-${outcome.colour}`;
const point = (cx: number, cy: number, r: number, turn: number) => ({ x: cx + r * Math.sin(turn * 2 * Math.PI), y: cy - r * Math.cos(turn * 2 * Math.PI) });

/** A wedge from turn `a` to turn `b` (0 at the top, clockwise); a whole turn is a circle. */
function wedge(parent: Element, cx: number, cy: number, r: number, a: number, b: number, className: string): void {
  if (b - a >= 1 - 1e-9) { parent.append(element("circle", { cx, cy, r }, className)); return; }
  const p = point(cx, cy, r, a), q = point(cx, cy, r, b);
  const large = b - a > 0.5 ? 1 : 0;
  parent.append(element("path", { d: `M${round(cx)} ${round(cy)}L${round(p.x)} ${round(p.y)}A${round(r)} ${round(r)} 0 ${large} 1 ${round(q.x)} ${round(q.y)}Z` }, className));
}

/** The most sections a spinner draws each of; past it only the outcomes' boundaries. */
export const CHANCE_SECTION_LINES = 60;

function drawSpinner(parent: Element, device: ChanceDevicePicture, box: Box): void {
  const group = element("g", {}, "chance-spinner");
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2, r = Math.min(box.width, box.height) / 2 - 6;
  const total = device.outcomes.reduce((sum, outcome) => sum + outcome.count, 0);
  let at = 0;
  const spans: Array<{ a: number; b: number; outcome: ChanceOutcomePicture }> = [];
  for (const outcome of device.outcomes) {
    const a = at / total, b = (at + outcome.count) / total;
    spans.push({ a, b, outcome });
    // Each equal section of it, so the sections can be counted; one wedge when there are too many to see.
    if (total <= CHANCE_SECTION_LINES) for (let k = 0; k < outcome.count; k += 1) wedge(group, cx, cy, r, (at + k) / total, (at + k + 1) / total, `chance-section ${colourClass(outcome)}`);
    else wedge(group, cx, cy, r, a, b, `chance-section ${colourClass(outcome)}`);
    at += outcome.count;
  }
  group.append(element("circle", { cx, cy, r }, "chance-spinner-rim"));
  for (const span of spans) if (span.outcome.event) wedge(group, cx, cy, r - 2, span.a, span.b, "chance-event-outline");
  for (const span of spans) {
    const turn = span.b - span.a;
    if (turn < 0.06) continue;
    const mid = point(cx, cy, r * (turn >= 0.999 ? 0 : 0.62), (span.a + span.b) / 2);
    const room = Math.min(r * 0.9, turn >= 0.5 ? r : r * 0.62 * turn * 2 * Math.PI);
    const label = span.outcome.label;
    if (room / Math.max(1, chanceTextLength(label) * 0.6) < 7) continue;
    fitted(group, mid.x, mid.y, 15, room, label, "chance-section-label");
  }
  // The pointer, fixed, and its hub.
  const tip = point(cx, cy, r * 0.72, 1 / 12);
  group.append(element("line", { x1: cx, y1: cy, x2: tip.x, y2: tip.y }, "chance-pointer"));
  group.append(element("circle", { cx: tip.x, cy: tip.y, r: 4.5 }, "chance-pointer-tip"));
  group.append(element("circle", { cx, cy, r: 7 }, "chance-hub"));
  parent.append(group);
}

function drawBag(parent: Element, device: ChanceDevicePicture, place: ChanceDevicePlan, live: boolean): void {
  const { box } = place;
  const group = element("g", {}, "chance-bag");
  const neck = box.height * 0.16;
  const left = box.x + box.width * 0.04, right = box.x + box.width * 0.96, top = box.y + neck, bottom = box.y + box.height - 2;
  const neckLeft = box.x + box.width * 0.36, neckRight = box.x + box.width * 0.64;
  group.append(element("path", { d: `M${round(neckLeft)} ${round(box.y + 4)}L${round(neckRight)} ${round(box.y + 4)}L${round(neckRight)} ${round(top)}C${round(right)} ${round(top)} ${round(right)} ${round(top + 10)} ${round(right)} ${round(top + 40)}L${round(right)} ${round(bottom - 24)}Q${round(right)} ${round(bottom)} ${round(right - 24)} ${round(bottom)}L${round(left + 24)} ${round(bottom)}Q${round(left)} ${round(bottom)} ${round(left)} ${round(bottom - 24)}L${round(left)} ${round(top + 40)}C${round(left)} ${round(top + 10)} ${round(left)} ${round(top)} ${round(neckLeft)} ${round(top)}Z` }, "chance-bag-body"));
  group.append(element("line", { x1: neckLeft - 6, y1: top - 4, x2: neckRight + 6, y2: top - 4 }, "chance-bag-tie"));
  let start = 0;
  for (const outcome of device.outcomes) {
    for (let k = 0; k < outcome.count; k += 1) {
      const spot = place.counters[start + k];
      if (!spot) continue;
      // The first `left` of a colour are in the bag; the places of those taken out stay, drawn empty.
      if (k >= outcome.left) { group.append(element("circle", { cx: spot.x, cy: spot.y, r: spot.r }, "chance-counter-empty")); continue; }
      const counter = element("circle", { cx: spot.x, cy: spot.y, r: spot.r }, `chance-counter ${colourClass(outcome)}${outcome.event ? " chance-event" : ""}${live && outcome.tap ? " chance-tap" : ""}`);
      if (live && outcome.tap) {
        counter.dataset.ollTap = `take:${outcome.place}`;
        counter.setAttribute("role", "button");
        counter.setAttribute("tabindex", "0");
        counter.setAttribute("aria-label", outcome.label);
      }
      group.append(counter);
    }
    start += outcome.count;
  }
  parent.append(group);
}

/** Pips on a face, by its number (1 to 6), in a square of side `s` at (x, y). */
const PIPS: Record<number, Array<[number, number]>> = {
  1: [[0.5, 0.5]], 2: [[0.25, 0.25], [0.75, 0.75]], 3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
  4: [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]], 5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
  6: [[0.25, 0.22], [0.75, 0.22], [0.25, 0.5], [0.75, 0.5], [0.25, 0.78], [0.75, 0.78]],
};

function drawDie(parent: Element, device: ChanceDevicePicture, box: Box): void {
  const group = element("g", {}, "chance-die");
  const k = Math.max(1, device.outcomes.length);
  const columns = Math.ceil(Math.sqrt(k)), rows = Math.ceil(k / columns);
  const cell = Math.min(box.width / columns, box.height / rows);
  const side = Math.min(76, cell * 0.84);
  const x0 = box.x + (box.width - columns * cell) / 2, y0 = box.y + (box.height - rows * cell) / 2;
  device.outcomes.forEach((outcome, index) => {
    const x = x0 + (index % columns) * cell + (cell - side) / 2, y = y0 + Math.floor(index / columns) * cell + (cell - side) / 2;
    group.append(element("rect", { x, y, width: side, height: side, rx: side * 0.16 }, `chance-face${outcome.event ? " chance-event" : ""}`));
    group.append(element("rect", { x: x + side * 0.16, y: y + 2, width: side * 0.68, height: Math.max(3, side * 0.08) }, `chance-face-band ${colourClass(outcome)}`));
    if (device.pips && outcome.number !== undefined) {
      for (const [px, py] of PIPS[outcome.number] ?? []) group.append(element("circle", { cx: x + px * side, cy: y + py * side, r: side * 0.085 }, "chance-pip"));
    } else fitted(group, x + side / 2, y + side / 2, Math.min(20, side * 0.46), side - 6, outcome.label, "chance-face-label");
    if (outcome.count > 1) fitted(group, x + side - 3, y + side - side * 0.13, Math.min(CHANCE_TEXT, side * 0.32), side * 0.5, `×${outcome.count}`, "chance-face-count", "end");
  });
  parent.append(group);
}

function drawCoin(parent: Element, device: ChanceDevicePicture, box: Box): void {
  const group = element("g", {}, "chance-coin");
  const n = device.outcomes.length;
  const r = Math.min(box.width / (n > 1 ? 4.6 : 2.4), box.height / 2.4);
  const cy = box.y + box.height / 2;
  device.outcomes.forEach((outcome, index) => {
    const cx = n > 1 ? box.x + box.width / 2 + (index ? 1 : -1) * r * 1.15 : box.x + box.width / 2;
    group.append(element("circle", { cx, cy, r }, `chance-coin-face ${colourClass(outcome)}`));
    group.append(element("circle", { cx, cy, r: r * 0.84 }, `chance-coin-rim${outcome.event ? " chance-event" : ""}`));
    fitted(group, cx, cy, Math.min(20, r * 0.5), r * 1.5, outcome.label, "chance-coin-label");
  });
  parent.append(group);
}

/** The legend: a row per outcome (✓ for the event, its colour, label, how many, and its probability or tally). */
function drawLegend(parent: Element, picture: ChancePicture, device: ChanceDevicePicture, place: ChanceDevicePlan, context: CountersViewContext): void {
  const { legend } = place;
  const { columns, row } = legend;
  const group = element("g", {}, "chance-legend");
  const size = CHANCE_TEXT;
  const trials = picture.question === "trials";
  const header = legend.y + row / 2;
  fittedWords(group, columns.label, header, size, columns.count - columns.label, "chance-legend-head", context, (text) => text(CHANCE_WORDS.outcome), "start");
  fittedWords(group, columns.count + 22, header, size, 44, "chance-legend-head", context, (text) => text(CHANCE_WORDS.count));
  fittedWords(group, columns.value + 32, header, size, 64, "chance-legend-head", context, (text) => text(trials ? CHANCE_WORDS.tally : CHANCE_WORDS.chance));
  group.append(element("line", { x1: legend.x, y1: legend.y + row, x2: columns.end, y2: legend.y + row }, "chance-legend-rule"));
  device.outcomes.forEach((outcome, index) => {
    const y = legend.y + (index + 1.5) * row;
    if (outcome.event) textAt(group, columns.mark + 7, y, size, "chance-legend-mark").textContent = "✓";
    group.append(element("rect", { x: columns.swatch, y: y - row * 0.3, width: row * 0.6, height: row * 0.6, rx: 3 }, `chance-swatch ${colourClass(outcome)}`));
    fitted(group, columns.label, y, size, columns.count - columns.label - 4, outcome.number !== undefined && String(outcome.number) !== outcome.label ? `${outcome.label} (${outcome.number})` : outcome.label, "chance-legend-label", "start");
    fitted(group, columns.count + 22, y, size, 44, String(picture.question === "draw" ? outcome.left : outcome.count), "chance-legend-number");
    const value = trials ? (outcome.tally !== undefined ? String(outcome.tally) : "") : outcome.probability ?? (device.empty ? "–" : "?");
    if (value) fitted(group, columns.value + 32, y, size, 64, value, "chance-legend-number");
  });
  const footer = legend.y + (device.outcomes.length + 1.5) * row;
  // ✓ Event, short, on the left; on a draw the counters left on the right, given the larger share of the row.
  const room = columns.end - columns.mark;
  const draw = picture.question === "draw" && picture.draw;
  fittedWords(group, columns.mark, footer, size, draw ? room * 0.38 : room, "chance-legend-foot", context, (text) => text(CHANCE_WORDS.event), "start");
  if (draw) {
    const left = picture.draw!.left;
    fittedWords(group, columns.end, footer, size, room * 0.62, "chance-legend-foot", context, (text) => text(CHANCE_WORDS.left, { n: left }), "end");
  }
  parent.append(group);
}

/** draw: the counters taken out, each in its colour's block of the tray: the question's plain, the learner's ringed. */
function drawTray(parent: Element, picture: ChancePicture, device: ChanceDevicePicture, place: ChanceDevicePlan, context: CountersViewContext): void {
  const tray = place.tray!;
  const group = element("g", {}, "chance-tray");
  const out = picture.draw?.out ?? 0;
  fittedWords(group, tray.label.x, tray.label.y + tray.label.height / 2, 14, tray.label.width, "chance-tray-label", context, (text) => text(CHANCE_WORDS.tray, { n: out }), "start");
  group.append(element("rect", { x: tray.box.x, y: tray.box.y, width: tray.box.width, height: tray.box.height, rx: 8 }, "chance-tray-body"));
  let start = 0;
  for (const outcome of device.outcomes) {
    for (let k = 0; k < outcome.drawn + outcome.taken; k += 1) {
      const spot = tray.spots[start + k];
      if (!spot) continue;
      group.append(element("circle", { cx: spot.x, cy: spot.y, r: spot.r }, `chance-counter ${colourClass(outcome)} ${k < outcome.drawn ? "chance-out-drawn" : "chance-out-taken"}`));
    }
    start += outcome.count;
  }
  parent.append(group);
}

function drawDevice(svg: SVGSVGElement, picture: ChancePicture, device: ChanceDevicePicture, place: ChanceDevicePlan, context: CountersViewContext): void {
  if (device.kind === "spinner") drawSpinner(svg, device, place.box);
  else if (device.kind === "bag") drawBag(svg, device, place, Boolean(context.live) && picture.question === "draw");
  else if (device.kind === "die") drawDie(svg, device, place.box);
  else drawCoin(svg, device, place.box);
  drawLegend(svg, picture, device, place, context);
  if (place.tray) drawTray(svg, picture, device, place, context);
}

function drawResults(svg: SVGSVGElement, picture: ChancePicture, plan: ChancePlan, context: CountersViewContext): void {
  const results = plan.results!;
  const trials = picture.trials!;
  const device = picture.devices[0]!;
  const group = element("g", {}, "chance-results");
  fittedWords(group, results.label.x, results.label.y + results.label.height / 2, 15, results.label.width, "chance-results-label", context, (text) => text(CHANCE_WORDS.results, { n: trials.n }), "start");
  results.cells.forEach((cell, k) => {
    const index = trials.run[k];
    const outcome = index === undefined ? undefined : device.outcomes[index];
    const inset = 1.5;
    const square = { x: cell.x + inset, y: cell.y + inset, width: cell.width - 2 * inset, height: cell.height - 2 * inset, rx: 2.5 };
    if (!outcome) { group.append(element("rect", square, "chance-cell-empty")); return; }
    group.append(element("rect", square, `chance-cell ${colourClass(outcome)}`));
    if (outcome.event) group.append(element("circle", { cx: cell.x + cell.width / 2, cy: cell.y + cell.height / 2, r: cell.width * 0.22 }, "chance-cell-event"));
  });
  // The share bar, 0 to 1: the event's share filled, its probability a mark; both left out while hidden.
  const { bar } = results;
  group.append(element("rect", { x: bar.x, y: bar.y, width: bar.width, height: bar.height, rx: 4 }, "chance-bar-track"));
  if (trials.share_value !== undefined) group.append(element("rect", { x: bar.x, y: bar.y, width: bar.width * trials.share_value, height: bar.height, rx: 4 }, "chance-bar-share"));
  if (trials.probability_value !== undefined) {
    const x = bar.x + bar.width * trials.probability_value;
    group.append(element("line", { x1: x, y1: bar.y - 6, x2: x, y2: bar.y + bar.height + 6 }, "chance-bar-model"));
  }
  for (const [at, value] of [[0, "0"], [0.5, "1/2"], [1, "1"]] as const) {
    const x = bar.x + bar.width * at;
    group.append(element("line", { x1: x, y1: bar.y + bar.height, x2: x, y2: bar.y + bar.height + 4 }, "chance-bar-tick"));
    textAt(group, x, bar.y + bar.height + 13, CHANCE_TEXT, "chance-bar-number").textContent = value;
  }
  svg.append(group);
}

export function drawChance(svg: SVGSVGElement, picture: ChancePicture, plan: ChancePlan, context: CountersViewContext = {}): void {
  picture.devices.forEach((device, index) => {
    const place = plan.devices[index];
    if (!place) return;
    if (place.heading) {
      const heading = place.heading;
      fittedWords(svg, heading.x + heading.width / 2, heading.y + heading.height / 2, 16, heading.width, "chance-heading", context, (text) => text(index ? CHANCE_WORDS.second : CHANCE_WORDS.first, { kind: text(KIND[device.kind]) }));
    }
    drawDevice(svg, picture, device, place, context);
    if (place.answer) {
      const answer = place.answer;
      fittedWords(svg, answer.x + answer.width / 2, answer.y + answer.height / 2, 17, answer.width, "chance-device-answer", context, (text) => chanceDeviceAnswer(text, device));
    }
  });
  if (plan.results && picture.trials) drawResults(svg, picture, plan, context);
  fittedWords(svg, plan.width / 2, plan.answer.y + plan.answer.height / 2, 20, plan.width - 16, "chance-answer", context, (text) => chanceAnswer(text, picture));
}
