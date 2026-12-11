/**
 * The clock and the coins (decision 0040 §11, §12) as SVG, drawn on `counters` cards from a component card's derived
 * picture and its plan. Words are source texts the runtime localizes (`localize`), so they follow the board's language:
 * a time in words (quarter to four, 3时45分), a.m. and p.m. (上午, 下午; 中午 and 午夜 at 12:00), Chinese money (5角, 5 jiao). A live coins card
 * marks each column's + and − for a tap (`data-oll-tap`: `add` or `remove`, with the row's place) and, on a trade, the
 * coin (`trade`); the board sends the tap to the card's component.
 */
import { element, round, textAt, words, type CountersViewContext, type Text } from "./counters-svg.js";
import { degreesText, type ClockPicture } from "./clock-component.js";
import type { CoinsPicture, MoneyWords } from "./coins-component.js";
import { CHANGE_MOST_OF_ONE, COINS_DRAWN, onFace, pieceSize, type ClockPlan, type CoinsPlan, type CoinsColumnPlan } from "./time-coins-plan.js";
import { writeTime } from "./time-common.js";

/** The clock's and the coins' own words, as source texts the runtime localizes. */
export const TIME_COINS_WORDS = {
  clock: "钟面",
  coins: "钱币",
  past: "过",
  to: "差",
  am: "上午{time}",
  pm: "下午{time}",
  noonTime: "中午{time}",
  midnightTime: "午夜{time}",
  // The hour after midnight in Chinese is 凌晨0:30, 凌晨0时30分 (English 12:30 am, half past twelve am); the hour after
  // noon is 中午12:30, with noonTime's text (owner, 2026-12-11).
  earlyTime: "凌晨0:{mm}",
  earlyWords: "凌晨{time}",
  // The Chinese forms are the school form 几时几分 (owner, 2026-12-10), as the facts write it; each has its own source
  // text so the English one is its own (quarter past three, twenty to four). {mm} is the minutes as {m} is.
  oclock: "{h}时",
  quarterPast: "{h}时15分",
  halfPast: "{h}时30分",
  quarterTo: "{h}时45分",
  minutesPast: "{h}时{m}分",
  minutesTo: "{h}时{mm}分",
  // The angle between the hands (owner, 2026-12-11): its degrees under the time, ? while they are the hidden answer.
  angle: "夹角 {degrees}",
  // How far a hand turns (owner, 2026-12-11): its degrees, and the time taken on the line above.
  turned: "转了 {degrees}",
  hoursMinutes: "{h}小时{m}分钟", hours: "{h}小时", minutes: "{m}分钟",
  total: "一共 {amount}",
  made: "凑出 {built}，要凑 {target}",
  add: "加一个 {coin}",
  remove: "拿走一个 {coin}",
  trade: "换开 {coin}",
  // The change (owner, 2026-12-11): the amount paid take away the price; ? while it is the hidden answer.
  change: "找回 {paid} − {price} = {change}",
  times: "× {n}",
  yuan: "{y}元", jiao: "{j}角", fen: "{f}分", yuanJiao: "{y}元{j}角", yuanFen: "{y}元{f}分", jiaoFen: "{j}角{f}分", yuanJiaoFen: "{y}元{j}角{f}分",
} as const;

const HOUR_NAMES = ["twelve", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven"];
const MINUTE_NAMES: Record<number, string> = { 5: "five", 10: "ten", 20: "twenty", 25: "twenty-five" };
const NUMBER_NAMES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty"];
const minuteName = (m: number) => MINUTE_NAMES[m] ?? `${m < 20 ? NUMBER_NAMES[m] : `${TENS[Math.floor(m / 10)]}${m % 10 ? `-${NUMBER_NAMES[m % 10]}` : ""}`} minute${m === 1 ? "" : "s"}`;

/**
 * A time in words as a source text and its values (§12): the Chinese source writes digits (3时10分, 3时45分), the
 * English text the words (ten past three, quarter to four). Both forms' values are given; each text takes its own.
 */
export function timeWordsSource(minutes: number): { source: string; values: Record<string, string | number> } {
  const clock = ((minutes % 1440) + 1440) % 1440;
  const hour = Math.floor(clock / 60), m = clock % 60;
  const h = hour % 12 || 12, n = (hour + 1) % 12 || 12;
  const values = { h, n, m, mm: m, r: 60 - m, hw: HOUR_NAMES[h % 12]!, nw: HOUR_NAMES[n % 12]!, mw: minuteName(m), rw: minuteName(60 - m) };
  const source = m === 0 ? TIME_COINS_WORDS.oclock : m === 15 ? TIME_COINS_WORDS.quarterPast : m === 30 ? TIME_COINS_WORDS.halfPast
    : m === 45 ? TIME_COINS_WORDS.quarterTo : m < 30 ? TIME_COINS_WORDS.minutesPast : TIME_COINS_WORDS.minutesTo;
  return { source, values };
}

/**
 * How far past the rim the half words (过, 差; past, to) begin, their inner edge. Until 2026-12-10 they were centred 30
 * past it, so 过 and 差 (15 wide) began at 22.5 and touched the 15 and 45 (which end about 23 past it); now they begin
 * at 34, 11.5 further out, and a wider English word ("past") keeps the same gap.
 */
export const HALF_WORD_OUT = 34;

const ROMAN = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];

function hand(svg: SVGSVGElement, plan: ClockPlan, angle: number, length: number, className: string): void {
  const tip = onFace(plan, angle, length), tail = onFace(plan, angle + 180, length * 0.14);
  svg.append(element("line", { x1: tail.x, y1: tail.y, x2: tip.x, y2: tip.y }, className));
}

export function drawClock(svg: SVGSVGElement, picture: ClockPicture, plan: ClockPlan, context: CountersViewContext): void {
  const { center, radius } = plan;
  // The halves: past on the right, to on the left, lightly shaded, named outside the rim.
  if (picture.halves) {
    svg.append(element("path", { d: `M${round(center.x)} ${round(center.y - radius)}A${radius} ${radius} 0 0 1 ${round(center.x)} ${round(center.y + radius)}Z` }, "clock-half-past"));
    svg.append(element("path", { d: `M${round(center.x)} ${round(center.y - radius)}A${radius} ${radius} 0 0 0 ${round(center.x)} ${round(center.y + radius)}Z` }, "clock-half-to"));
  }
  svg.append(element("circle", { cx: center.x, cy: center.y, r: radius }, "clock-face"));
  if (picture.halves) {
    // Their inner edge HALF_WORD_OUT past the rim, clear of the 15 and the 45 the minute numbers write there, in either
    // language whatever the word's width (owner, 2026-12-10: nudged about 12 outward).
    const past = textAt(svg, center.x + radius + HALF_WORD_OUT, center.y, 15, "clock-half-word", "start");
    const to = textAt(svg, center.x - radius - HALF_WORD_OUT, center.y, 15, "clock-half-word", "end");
    words(context, past, (text) => { past.textContent = text(TIME_COINS_WORDS.past); });
    words(context, to, (text) => { to.textContent = text(TIME_COINS_WORDS.to); });
  }
  // Sixty minute marks, every fifth long; the hours' numerals inside; the minutes' numbers outside (five_minutes).
  for (let mark = 0; mark < 60; mark += 1) {
    const long = mark % 5 === 0;
    const outer = onFace(plan, mark * 6, radius - 3), inner = onFace(plan, mark * 6, radius - (long ? 15 : 8));
    svg.append(element("line", { x1: inner.x, y1: inner.y, x2: outer.x, y2: outer.y }, long ? "clock-mark clock-mark-hour" : "clock-mark"));
  }
  for (let hour = 0; hour < 12; hour += 1) {
    const at = onFace(plan, hour * 30, radius - 34);
    textAt(svg, at.x, at.y, picture.numerals === "roman" ? 19 : 24, "clock-numeral").textContent = picture.numerals === "roman" ? ROMAN[hour]! : String(hour || 12);
    if (picture.five_minutes) {
      const out = onFace(plan, hour * 30, radius + 15);
      textAt(svg, out.x, out.y, 13, "clock-minute-number").textContent = String(hour * 5).padStart(2, "0");
    }
  }
  // The right hands (a revealed set) dashed, under the learner's.
  if (picture.answer) {
    hand(svg, plan, picture.answer.hour, radius * 0.5, "clock-hand clock-hour clock-answer");
    hand(svg, plan, picture.answer.minute, radius * 0.8, "clock-hand clock-minute clock-answer");
  }
  // The angle between the hands: a shaded arc from one hand clockwise to the other, under the hands.
  if (picture.angle && plan.arc && picture.angle.degrees > 0) {
    const { from, degrees } = picture.angle;
    const start = onFace(plan, from, plan.arc), end = onFace(plan, from + degrees, plan.arc);
    svg.append(element("path", { d: `M${round(center.x)} ${round(center.y)}L${round(start.x)} ${round(start.y)}A${plan.arc} ${plan.arc} 0 0 1 ${round(end.x)} ${round(end.y)}Z` }, "clock-angle"));
  }
  // A turn: the sweep from where the hand started, clockwise, and the hand's start dashed. Past a full turn, a ring.
  if (picture.turn && plan.arc) {
    const { from, degrees } = picture.turn;
    const rest = degrees % 360;
    if (degrees >= 360) svg.append(element("circle", { cx: center.x, cy: center.y, r: plan.arc }, "clock-angle clock-turn-full"));
    if (rest > 0) {
      const start = onFace(plan, from, plan.arc), end = onFace(plan, from + rest, plan.arc);
      svg.append(element("path", { d: `M${round(center.x)} ${round(center.y)}L${round(start.x)} ${round(start.y)}A${plan.arc} ${plan.arc} 0 ${rest > 180 ? 1 : 0} 1 ${round(end.x)} ${round(end.y)}Z` }, "clock-angle"));
    }
    const length = picture.turn.hand === "hour" ? radius * 0.5 : radius * 0.8;
    hand(svg, plan, from, length, `clock-hand ${picture.turn.hand === "hour" ? "clock-hour" : "clock-minute"} clock-turn-start`);
  }
  hand(svg, plan, picture.hands.hour, radius * 0.5, "clock-hand clock-hour");
  hand(svg, plan, picture.hands.minute, radius * 0.8, "clock-hand clock-minute");
  svg.append(element("circle", { cx: center.x, cy: center.y, r: 6 }, "clock-pin"));
  if (picture.turn && plan.angle) {
    const { turn } = picture;
    const degrees = textAt(svg, plan.width / 2, plan.angle.y + plan.angle.height / 2, 22, "clock-angle-text");
    words(context, degrees, (text: Text) => { degrees.textContent = text(TIME_COINS_WORDS.turned, { degrees: turn.hidden ? "?" : degreesText(turn.degrees) }); });
  }
  if (picture.angle && plan.angle) {
    const { angle } = picture;
    const degrees = textAt(svg, plan.width / 2, plan.angle.y + plan.angle.height / 2, 22, "clock-angle-text");
    words(context, degrees, (text: Text) => { degrees.textContent = text(TIME_COINS_WORDS.angle, { degrees: angle.hidden ? "?" : degreesText(angle.degrees) }); });
  }
  // The line under the face.
  const { readout } = picture;
  if (readout.kind === "none") return;
  const line = textAt(svg, plan.width / 2, plan.readout.y + plan.readout.height / 2, 24, "clock-readout");
  words(context, line, (text: Text) => {
    if (readout.hidden) { line.textContent = "?"; return; }
    // A turn's time taken, in the board's words (20分钟, 20 min).
    if (readout.duration !== undefined) {
      const h = Math.floor(readout.duration / 60), m = readout.duration % 60;
      line.textContent = h && m ? text(TIME_COINS_WORDS.hoursMinutes, { h, m }) : h ? text(TIME_COINS_WORDS.hours, { h }) : text(TIME_COINS_WORDS.minutes, { m });
      return;
    }
    const clock = ((readout.minutes % 1440) + 1440) % 1440, pm = clock >= 720;
    let body: string;
    // The hour after midnight (0:01 to 0:59) is 凌晨0:30 and 凌晨0时30分 (owner, 2026-12-11).
    const early = readout.period && clock > 0 && clock < 60;
    if (readout.kind === "words") { const time = timeWordsSource(readout.minutes); body = text(time.source, early ? { ...time.values, h: 0 } : time.values); }
    else if (early) { line.textContent = text(TIME_COINS_WORDS.earlyTime, { mm: String(clock).padStart(2, "0") }); return; }
    else body = writeTime(readout.minutes, readout.format, false);
    // 12:00 at noon and midnight: 中午, 午夜 (English 12:00 pm, 12:00 am; owner, 2026-12-10); the hour after noon 中午.
    const period = early ? TIME_COINS_WORDS.earlyWords : clock === 0 ? TIME_COINS_WORDS.midnightTime : clock >= 720 && clock < 780 ? TIME_COINS_WORDS.noonTime : pm ? TIME_COINS_WORDS.pm : TIME_COINS_WORDS.am;
    line.textContent = readout.period ? text(period, { time: body }) : body;
  });
}

// --- Coins ---

const say = (text: Text, money: MoneyWords) => text(money.source, money.values);

function piece(parent: Element, kind: "coin" | "note", box: { x: number; y: number }, width: number, money: MoneyWords, context: CountersViewContext, value: number, ghost = false): void {
  const size = pieceSize(kind, width);
  const cx = box.x + width / 2;
  const group = element("g", { "data-value": value }, `coin-piece coin-${kind}${ghost ? " coin-ghost" : ""}`);
  if (kind === "coin") group.append(element("circle", { cx, cy: box.y + size.height / 2, r: size.height / 2 }, "coin-body"));
  else group.append(element("rect", { x: cx - size.width / 2, y: box.y, width: size.width, height: size.height, rx: 4 }, "coin-body"));
  const label = textAt(group, cx, box.y + size.height / 2, size.height > 44 ? 14 : 12, "coin-label");
  words(context, label, (text) => { label.textContent = say(text, money); });
  parent.append(group);
}

/**
 * A column of pieces: one by one up to ten; from the eleventh, the ten as a stack and "× n" under it (§6). An empty column
 * shows its coin faintly, dashed, so the learner sees which coin its + puts out (the browser check, 2026-12-10).
 */
function pile(svg: SVGSVGElement, plan: CoinsColumnPlan, kind: "coin" | "note", value: number, money: MoneyWords, count: number, context: CountersViewContext): void {
  if (count === 0) piece(svg, kind, plan.pieces[0]!, plan.box.width, money, context, value, true);
  const drawn = Math.min(count, COINS_DRAWN);
  const places = plan.spread && count <= COINS_DRAWN ? plan.spread : plan.pieces;
  for (let at = 0; at < drawn; at += 1) piece(svg, kind, places[at]!, places[at]!.width, money, context, value);
  if (count > COINS_DRAWN) {
    const many = textAt(svg, plan.box.x + plan.box.width / 2, plan.stack.y + plan.stack.height / 2, 15, "coin-stack");
    words(context, many, (text) => { many.textContent = text(TIME_COINS_WORDS.times, { n: count }); });
  }
}

function button(svg: SVGSVGElement, circle: { x: number; y: number; r: number }, sign: "+" | "−", tap: string, label: string, money: MoneyWords, context: CountersViewContext): void {
  const group = element("g", {}, `coin-button${context.live ? "" : " coin-button-off"}`);
  group.append(element("circle", { cx: circle.x, cy: circle.y, r: circle.r }, "coin-button-ring"));
  textAt(group, circle.x, circle.y, 20, "coin-button-sign").textContent = sign;
  if (context.live) {
    group.dataset.ollTap = tap;
    group.setAttribute("tabindex", "0");
    group.setAttribute("role", "button");
    words(context, group, (text) => group.setAttribute("aria-label", text(label, { coin: say(text, money) })));
  }
  svg.append(group);
}

export function drawCoins(svg: SVGSVGElement, picture: CoinsPicture, plan: CoinsPlan, context: CountersViewContext): void {
  const totalY = plan.total.y + plan.total.height / 2;
  if (picture.exchange && plan.exchange) {
    const { coin, pieces, traded } = picture.exchange;
    const group = element("g", {}, "coin-trade");
    piece(group, coin.kind, plan.exchange.coin, plan.exchange.coin.width, coin.words, context, coin.value);
    if (context.live) {
      group.dataset.ollTap = "trade:0";
      group.setAttribute("tabindex", "0");
      group.setAttribute("role", "button");
      words(context, group, (text) => group.setAttribute("aria-label", text(TIME_COINS_WORDS.trade, { coin: say(text, coin.words) })));
    }
    svg.append(group);
    const { arrow } = plan.exchange;
    svg.append(element("path", { d: `M${arrow.from} ${arrow.y}L${arrow.to} ${arrow.y}M${arrow.to - 9} ${arrow.y - 7}L${arrow.to} ${arrow.y}L${arrow.to - 9} ${arrow.y + 7}` }, "coin-arrow"));
    // Before the trade the pieces' room is kept, dashed, so the card is one size before and after.
    svg.append(element("rect", { x: plan.exchange.area.x - 4, y: plan.exchange.area.y - 4, width: plan.exchange.area.width + 8, height: plan.exchange.area.height + 8, rx: 8 }, traded ? "coin-area" : "coin-area coin-area-waiting"));
    if (traded) pieces.forEach((each, at) => { const column = plan.columns[at]; if (column) pile(svg, column, each.kind, each.value, each.words, each.count, context); });
    const sentence = textAt(svg, plan.width / 2, totalY, 20, "coin-total");
    words(context, sentence, (text) => {
      sentence.textContent = traded ? `${say(text, coin.words)} = ${pieces.map((each) => `${each.count} × ${say(text, each.words)}`).join(" + ")}` : `${say(text, coin.words)} = ?`;
    });
    return;
  }
  if (picture.change && plan.change) {
    const { change } = picture;
    // Before the change is given its room is kept, dashed, so the card is one size before and after.
    const { area } = plan.change;
    svg.append(element("rect", { x: area.x - 4, y: area.y - 4, width: area.width + 8, height: area.height + 8, rx: 8 }, change.given ? "coin-area" : "coin-area coin-area-waiting"));
    picture.columns.forEach((column, at) => {
      const place = plan.columns[at];
      if (!place) return;
      // Up to four side by side; past four, one piece and "× n" (owner, 2026-12-11).
      if (column.count > CHANGE_MOST_OF_ONE) {
        piece(svg, column.kind, place.pieces[0]!, place.pieces[0]!.width, column.words, context, column.value);
        const many = textAt(svg, place.box.x + place.box.width / 2, place.stack.y + place.stack.height / 2, 15, "coin-stack");
        words(context, many, (text) => { many.textContent = text(TIME_COINS_WORDS.times, { n: column.count }); });
      } else pile(svg, place, column.kind, column.value, column.words, column.count, context);
      const amount = textAt(svg, place.box.x + place.box.width / 2, place.amount.y + place.amount.height / 2, 15, "coin-amount");
      words(context, amount, (text) => { amount.textContent = column.amount ? say(text, column.amount) : ""; });
    });
    const sentence = textAt(svg, plan.width / 2, totalY, 22, "coin-total");
    words(context, sentence, (text) => {
      const paid = say(text, change.paid), price = say(text, change.price);
      sentence.textContent = change.short ? `${paid} < ${price}` : text(TIME_COINS_WORDS.change, { paid, price, change: change.given ? say(text, change.amount) : "?" });
    });
    return;
  }
  picture.columns.forEach((column, at) => {
    const place = plan.columns[at];
    if (!place) return;
    pile(svg, place, column.kind, column.value, column.words, column.count, context);
    if (place.remove) button(svg, place.remove, "−", `remove:${column.row}`, TIME_COINS_WORDS.remove, column.words, context);
    if (place.add) button(svg, place.add, "+", `add:${column.row}`, TIME_COINS_WORDS.add, column.words, context);
    const amount = textAt(svg, place.box.x + place.box.width / 2, place.amount.y + place.amount.height / 2, 15, "coin-amount");
    words(context, amount, (text) => { amount.textContent = column.amount ? say(text, column.amount) : "?"; });
  });
  const line = textAt(svg, plan.width / 2, totalY, 22, picture.make?.done ? "coin-total coin-done" : "coin-total");
  words(context, line, (text) => {
    if (picture.make) line.textContent = text(TIME_COINS_WORDS.made, { built: say(text, picture.make.built), target: say(text, picture.make.target) });
    else line.textContent = text(TIME_COINS_WORDS.total, { amount: picture.total?.words ? say(text, picture.total.words) : "?" });
  });
}
