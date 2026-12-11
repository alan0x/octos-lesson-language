// Clocks, time lines and coins in the web runtime (decision 0040): the clock and the coins drawn as `counters` cards,
// the time line as a number line with its time labels on the node; no card's size follows the learner (every control
// value, every tap: coins from 0 past 21 into stacks); taps change one count by the row's place, whatever order the
// columns are drawn in; the words follow the board's language.
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAuthoringLesson, type AuthoringLesson, type ComponentCardState } from "../../core/src/index.js";
import type { PlaybackCheckpoint } from "../../player-core/src/index.js";
import { componentControlModels, presentComponentNode, withDurationWords, withTimeWords } from "../src/component-cards.js";
import { timeTickText } from "../../plugin-math/src/number-line-view.js";
import { timeWords } from "../../plugin-math/src/time-common.js";
import { measureSemanticNode } from "../src/layout.js";
import { BrowserLessonSession, type PlaybackStore } from "../src/runtime.js";
import type { StudentOperationLog } from "../src/student-operations.js";
import type { StudentTaskProgressLog } from "../src/student-tasks.js";
import { uiText } from "../src/ui-localization.js";
import { TIME_COINS_WORDS, moneyWords, coinWords, timeWordsSource, planCoins, type CoinsPicture } from "../../plugin-math/src/index.js";
import { HALF_WORD_OUT } from "../../plugin-math/src/time-coins-view.js";
import { COIN_VALUES, COINS_COMPONENT as coinsComponent } from "../../plugin-math/src/coins-component.js";

class MemoryStore implements PlaybackStore {
  values = new Map<string, PlaybackCheckpoint>();
  load(key: string): PlaybackCheckpoint | undefined { return structuredClone(this.values.get(key)); }
  save(key: string, checkpoint: PlaybackCheckpoint): void { this.values.set(key, structuredClone(checkpoint)); }
  remove(key: string): void { this.values.delete(key); }
  loadStudentOperations(): unknown { return undefined; }
  saveStudentOperations(_key: string, _log: StudentOperationLog): void { /* kept in the session */ }
  removeStudentOperations(): void { /* nothing kept */ }
  loadStudentTaskProgress(): unknown { return undefined; }
  saveStudentTaskProgress(_key: string, _log: StudentTaskProgressLog): void { /* kept in the session */ }
  removeStudentTaskProgress(): void { /* nothing kept */ }
}

const lesson = (content: Record<string, unknown>): AuthoringLesson => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "en-US", title: "Time and money", goals: ["Read"] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content, place: { relation: "new_region" } }] },
  ] }],
  close: { summary: "Done.", focus: ["card"] },
} as unknown as AuthoringLesson);
const played = (name: string, call: Record<string, unknown>) => {
  const { kind: _kind, ...content } = call;
  const session = new BrowserLessonSession(normalizeAuthoringLesson(lesson(content), { lessonId: name, boardId: "b", baseRevision: 0, regionIntent: "new_topic" }), new MemoryStore(), name, { reducedMotion: true });
  for (let index = 0; index < 50 && session.projection.status !== "completed"; index += 1) session.advance();
  return session;
};
const idOf = (session: BrowserLessonSession) => Object.keys(session.projection.board!.nodes).find((key) => session.projection.board!.nodes[key]!.kind === "component")!;
const cardOf = (session: BrowserLessonSession) => session.projection.board!.nodes[idOf(session)]!.content as unknown as ComponentCardState;
const presented = (session: BrowserLessonSession) => presentComponentNode(session.projection.board!.nodes[idOf(session)]!, { noSolution: "" });
const sizeOf = (session: BrowserLessonSession) => JSON.stringify(measureSemanticNode(presented(session)));

// As the model writes them: times and amounts as the question writes them.
const CALLS: Record<string, { component: string; args: Record<string, unknown>; kind: string }> = {
  read: { component: "math/clock@1", args: { question: "read", time: "3:45 pm", display: "words" }, kind: "counters" },
  set: { component: "math/clock@1", args: { question: "set", time: "8:20", hands: "12:00", marks: "five_minutes", halves: true }, kind: "counters" },
  elapsed: { component: "math/time_line@1", args: { unknown: "end", start: "2:45", duration: "35 min" }, kind: "number_line" },
  overnight: { component: "math/time_line@1", args: { unknown: "duration", start: "11:30 pm", end: "1:15 am", end_day: "next" }, kind: "number_line" },
  wide: { component: "math/time_line@1", args: { unknown: "duration", start: "7:15 am", end: "8:15 pm", end_day: "same" }, kind: "number_line" },
  total: { component: "math/coins@1", args: { question: "total", currency: "USD", coins: [{ value: 10, count: 2 }, { value: 25, count: 3 }, { value: 100, count: 1 }] }, kind: "counters" },
  make: { component: "math/coins@1", args: { question: "make", currency: "CNY", amount: 125, coins: [{ value: 5, count: 0 }, { value: 10, count: 0 }, { value: 100, count: 0 }] }, kind: "counters" },
  trade: { component: "math/coins@1", args: { question: "exchange", currency: "GBP", coin: 100, into: 20, reveal: false }, kind: "counters" },
};

test("each is drawn as its kind, and its size never follows the learner: every control at every step of its slider", () => {
  for (const [name, call] of Object.entries(CALLS)) {
    const session = played(name, call);
    const id = idOf(session);
    assert.equal(presented(session).kind, call.kind, name);
    const size = sizeOf(session);
    for (const model of componentControlModels(session.projection.board).filter((each) => !each.hidden)) {
      const values = model.type === "boolean" ? [true, false, true] : Array.from({ length: Math.floor((model.max! - model.min!) / model.step!) + 1 }, (_, at) => model.min! + at * model.step!);
      for (const value of values) {
        session.changeStudentParameter(id, model.path, value, "mouse");
        assert.equal(sizeOf(session), size, `${name} ${model.path} = ${String(value)}: the card keeps its size`);
      }
    }
  }
});

test("coins: tapping + from 0 past 21 into stacks, then − back to 0, in every column, never changes the card's size; past 50 and below 0 a tap changes nothing", () => {
  const session = played("taps", CALLS.make!);
  const id = idOf(session);
  const size = sizeOf(session);
  const rows = (cardOf(session).args.coins as Array<{ value: number }>).length;
  for (let row = 0; row < rows; row += 1) {
    const path = `coins.r${row + 1}.count`;
    for (let count = 1; count <= 50; count += 1) {
      assert.ok("operation" in session.tapStudentCard(id, { kind: "add", place: row }, "touch"), `${path} + to ${count}`);
      assert.equal((cardOf(session).args.coins as Array<{ count: number }>)[row]!.count, count);
      assert.equal(sizeOf(session), size, `${path} = ${count}: the card keeps its size`);
    }
    assert.ok(!("operation" in session.tapStudentCard(id, { kind: "add", place: row })), `${path}: past 50 a tap changes nothing`);
    for (let count = 49; count >= 0; count -= 1) session.tapStudentCard(id, { kind: "remove", place: row });
    assert.equal((cardOf(session).args.coins as Array<{ count: number }>)[row]!.count, 0);
    assert.ok(!("operation" in session.tapStudentCard(id, { kind: "remove", place: row })), `${path}: below 0 a tap changes nothing`);
    assert.equal(sizeOf(session), size);
  }
});

test("coins: a tap names the row, not the column's place: the columns are drawn largest first", () => {
  const session = played("rows", CALLS.total!);
  const id = idOf(session);
  const picture = presented(session).content as unknown as CoinsPicture;
  assert.deepEqual(picture.columns.map((column) => [column.value, column.row]), [[100, 2], [25, 1], [10, 0]]);
  session.tapStudentCard(id, { kind: "add", place: 0 });
  assert.deepEqual((cardOf(session).args.coins as Array<{ value: number; count: number }>).map((row) => [row.value, row.count]), [[10, 3], [25, 3], [100, 1]]);
  // The trade: a tap on the coin is `reveal`, the control the card names Trade.
  const trade = played("trade", CALLS.trade!);
  trade.tapStudentCard(idOf(trade), { kind: "trade", place: 0 });
  assert.equal(cardOf(trade).args.reveal, true);
  const control = componentControlModels(trade.projection.board).find((model) => model.path === "reveal")!;
  assert.deepEqual([uiText("en-US", (control.label as { source: string }).source), uiText("zh-CN", (control.label as { source: string }).source)], ["Trade", "换开"]);
  // The trade's room is kept before it: the card is one size before and after.
  assert.equal(JSON.stringify(planCoins({ ...(presented(played("trade-2", CALLS.trade!)).content as unknown as CoinsPicture) })), JSON.stringify(planCoins(presented(trade).content as unknown as CoinsPicture)));
});

test("the clock's and the time line's sliders write times; a hidden answer reads ?", () => {
  const read = played("read-value", { ...CALLS.read!, args: { ...CALLS.read!.args, reveal: false } });
  const time = componentControlModels(read.projection.board).find((model) => model.path === "time")!;
  assert.equal(time.valueText, "?");
  const set = played("set-value", CALLS.set!);
  assert.equal(componentControlModels(set.projection.board).find((model) => model.path === "hands")!.valueText, "12:00");
  const night = played("night-value", CALLS.overnight!);
  const end = componentControlModels(night.projection.board).find((model) => model.path === "end")!;
  assert.equal(end.valueText, "1:15 {am} {next_day}");
  const english = { nextDay: uiText("en-US", "（第二天）"), dayBefore: uiText("en-US", "（前一天）"), am: uiText("en-US", "上午{time}"), pm: uiText("en-US", "下午{time}") };
  assert.equal(withTimeWords(end.valueText!, english), "1:15 am (next day)");
  assert.equal(withTimeWords(end.valueText!, { nextDay: "（第二天）", dayBefore: "（前一天）", am: "上午{time}", pm: "下午{time}" }), "上午1:15（第二天）");
  // A Chinese time line writes 上午 and 下午 on its ticks and its sentence, never am or pm (the browser check, 2026-12-10).
  const wideSession = played("wide-words", CALLS.wide!);
  const wide = presentComponentNode(wideSession.projection.board!.nodes[idOf(wideSession)]!, { noSolution: "", am: "上午{time}", pm: "下午{time}" });
  assert.equal((wide.content as { caption: string }).caption, "下午8:15 − 上午7:15 = 13小时");
  assert.deepEqual(((wide.content as { jumps: Array<{ label: string }> }).jumps).map((jump) => jump.label), ["+45分钟", "+12小时", "+15分钟"]);
  const englishWide = presentComponentNode(wideSession.projection.board!.nodes[idOf(wideSession)]!, { noSolution: "", am: "{time} am", pm: "{time} pm", hoursMinutes: "{h} h {m} min", hours: "{h} h", minutes: "{m} min" });
  assert.equal((englishWide.content as { caption: string }).caption, "8:15 pm − 7:15 am = 13 h");
  assert.equal(withDurationWords("1 h 45 min", {}), "1小时45分钟");
  assert.deepEqual(((wide as unknown as { number_line_view: { time: { words: Record<string, string> } } }).number_line_view.time.words), { next_day: "（第二天）", day_before: "（前一天）", noon: "中午", midnight: "午夜", am: "上午{time}", pm: "下午{time}", noon_time: "中午{time}", midnight_time: "午夜{time}", early_time: "凌晨0:{mm}" });
  assert.equal(componentControlModels(played("elapsed-value", CALLS.elapsed!).projection.board).find((model) => model.path === "duration")!.valueText, "35 min");
});

test("noon and midnight (owner, 2026-12-10): Chinese writes 中午12:00 and 午夜12:00, never 下午12:00 or 上午12:00; English keeps 12:00 pm and 12:00 am", () => {
  const chinese = { nextDay: "（第二天）", dayBefore: "（前一天）", am: "上午{time}", pm: "下午{time}", noonTime: "中午{time}", midnightTime: "午夜{time}" };
  const english = Object.fromEntries(Object.entries(chinese).map(([key, source]) => [key, uiText("en-US", source)]));
  assert.equal(withTimeWords("12:00 {pm}", chinese), "中午12:00");
  assert.equal(withTimeWords("12:00 {am}", chinese), "午夜12:00");
  assert.equal(withTimeWords("12:00 {am} {next_day}", chinese), "午夜12:00（第二天）");
  assert.equal(withTimeWords("12:30 {pm} − 12:00 {pm}", chinese), "中午12:30 − 中午12:00");
  assert.equal(withTimeWords("12:00 {pm}", english), "12:00 pm");
  assert.equal(withTimeWords("12:00 {am} {next_day}", english), "12:00 am (next day)");
  // Without the noon and midnight words (an older caller), as before.
  assert.equal(withTimeWords("12:00 {pm}", { am: "{time} am", pm: "{time} pm", noonTime: "{time} pm", midnightTime: "{time} am" }), "12:00 pm");
  // Ticks: a line whose times carry a.m. or p.m.; a whole-day line still names noon and midnight by word only.
  const zhWords = { noon: "中午", midnight: "午夜", am: "上午{time}", pm: "下午{time}", noon_time: "中午{time}", midnight_time: "午夜{time}" };
  const enWords = Object.fromEntries(Object.entries(zhWords).map(([key, source]) => [key, uiText("en-US", source)]));
  const line = { format: "12" as const, periods: true, first: 600 };
  assert.deepEqual([660, 720, 780].map((value) => timeTickText(value, { ...line, words: zhWords })), ["上午11:00", "中午12:00", "下午1:00"]);
  assert.deepEqual([660, 720, 780].map((value) => timeTickText(value, { ...line, words: enWords })), ["11:00 am", "12:00 pm", "1:00 pm"]);
  assert.equal(timeTickText(0, { format: "12", periods: true, first: 0, words: zhWords }), "午夜12:00");
  assert.equal(timeTickText(1440, { format: "12", periods: true, first: 1320, words: zhWords }), "午夜");
  assert.equal(timeTickText(720, { format: "12", periods: true, first: 0, day: true, words: zhWords }), "中午");
  assert.equal(timeTickText(720, { format: "24", periods: false, first: 600, words: zhWords }), "12:00");
  assert.equal(timeTickText(0, { format: "24", periods: false, first: 0, words: zhWords }), "00:00");
  // The clock's line in words and its facts' Chinese.
  assert.equal(uiText("zh-CN", TIME_COINS_WORDS.noonTime, { time: "12时" }), "中午12时");
  assert.equal(uiText("en-US", TIME_COINS_WORDS.noonTime, { time: "twelve o'clock" }), "twelve o'clock pm");
  assert.deepEqual([timeWords(720, "zh", true), timeWords(0, "zh", true), timeWords(780, "zh", true)], ["中午12时", "午夜12时", "下午1时"]);
  assert.deepEqual([timeWords(720, "en", true), timeWords(0, "en", true)], ["twelve o'clock pm", "twelve o'clock am"]);
});

test("the hour after midnight and after noon (owner, 2026-12-11): Chinese writes 凌晨0:30 and 中午12:30; English keeps 12:30 am and 12:30 pm", async () => {
  const { readTime, writeTime, markTime } = await import("../../plugin-math/src/time-common.js");
  const chinese = { am: "上午{time}", pm: "下午{time}", noonTime: "中午{time}", midnightTime: "午夜{time}", earlyTime: "凌晨0:{mm}" };
  const english = Object.fromEntries(Object.entries(chinese).map(([key, source]) => [key, uiText("en-US", source)]));
  assert.deepEqual(["12:01 {am}", "12:30 {am}", "12:59 {am}", "12:01 {pm}", "12:45 {pm}", "1:00 {am}", "1:00 {pm}", "11:59 {pm}"].map((text) => withTimeWords(text, chinese)),
    ["凌晨0:01", "凌晨0:30", "凌晨0:59", "中午12:01", "中午12:45", "上午1:00", "下午1:00", "下午11:59"]);
  // Every minute of the day: English is unchanged (h:mm am/pm), Chinese never writes 上午12 or 下午12.
  for (let minute = 0; minute < 1440; minute += 1) {
    const marked = markTime(minute, "12", true);
    assert.equal(withTimeWords(marked, english), writeTime(minute, "12", true), String(minute));
    assert.doesNotMatch(withTimeWords(marked, chinese), /^(上午|下午)12:/u, String(minute));
  }
  // Ticks (a line whose times carry a.m. or p.m.); a whole-day line and the midnight a line crosses keep their words.
  const zhWords = { noon: "中午", midnight: "午夜", am: "上午{time}", pm: "下午{time}", noon_time: "中午{time}", midnight_time: "午夜{time}", early_time: "凌晨0:{mm}" };
  const enWords = Object.fromEntries(Object.entries(zhWords).map(([key, source]) => [key, uiText("en-US", source)]));
  const line = { format: "12" as const, periods: true, first: 0 };
  assert.deepEqual([15, 30, 60, 735, 750, 780].map((value) => timeTickText(value, { ...line, words: zhWords })), ["凌晨0:15", "凌晨0:30", "上午1:00", "中午12:15", "中午12:30", "下午1:00"]);
  assert.deepEqual([15, 30, 60, 735, 750, 780].map((value) => timeTickText(value, { ...line, words: enWords })), ["12:15 am", "12:30 am", "1:00 am", "12:15 pm", "12:30 pm", "1:00 pm"]);
  assert.equal(timeTickText(1440, { format: "12", periods: true, first: 1320, words: zhWords }), "午夜");
  assert.equal(timeTickText(720, { format: "12", periods: true, first: 0, day: true, words: zhWords }), "中午");
  // The facts' Chinese words, and the clock's words readout: 凌晨0时30分, 中午12时30分.
  assert.deepEqual([30, 40, 750, 0, 720, 60].map((minute) => timeWords(minute, "zh", true)), ["凌晨0时30分", "凌晨0时40分", "中午12时30分", "午夜12时", "中午12时", "上午1时"]);
  assert.deepEqual([timeWords(30, "zh", false), timeWords(30, "en", true)], ["12时30分", "half past twelve am"]);
  assert.equal(uiText("zh-CN", TIME_COINS_WORDS.earlyWords, { time: uiText("zh-CN", TIME_COINS_WORDS.halfPast, { ...timeWordsSource(30).values, h: 0 }) }), "凌晨0时30分");
  assert.equal(uiText("en-US", TIME_COINS_WORDS.earlyWords, { time: uiText("en-US", TIME_COINS_WORDS.halfPast, { ...timeWordsSource(30).values, h: 0 }) }), "half past twelve am");
  assert.deepEqual([uiText("zh-CN", TIME_COINS_WORDS.earlyTime, { mm: "30" }), uiText("en-US", TIME_COINS_WORDS.earlyTime, { mm: "30" })], ["凌晨0:30", "12:30 am"]);
  // Read back as written, without a note: 凌晨0:30 is 0:30 a.m.; 中午12:30 is 12:30 p.m.
  assert.deepEqual(readTime("凌晨0:30"), { minutes: 30, period: "am" });
  assert.deepEqual(readTime("中午12:30"), { minutes: 750, period: "pm" });
  assert.deepEqual(readTime("凌晨0时30分"), { minutes: 30, period: "am" });
});

test("the clock's angle (owner, 2026-12-11): every minute's angle between the hands, the arc, ? while hidden, and a slider that writes the time", async () => {
  const { handsAngle, degreesText } = await import("../../plugin-math/src/clock-component.js");
  const { componentCardFacts } = await import("../../core/src/index.js");
  for (let minute = 0; minute < 1440; minute += 1) {
    const h = Math.floor(minute / 60) % 12, m = minute % 60;
    const raw = Math.abs(30 * h - 5.5 * m) % 360;
    const angle = handsAngle(minute);
    assert.equal(angle.degrees, Math.min(raw, 360 - raw), String(minute));
    assert.equal(angle.degrees + angle.larger, 360);
    assert.ok(angle.degrees >= 0 && angle.degrees <= 180);
    assert.ok(Math.abs((((angle.to - angle.from) % 360) + 360) % 360 - (angle.degrees % 360)) < 1e-9, `${minute}: the arc turns clockwise from one hand to the other`);
  }
  assert.deepEqual([180, 195, 0, 360, 380].map((minute) => degreesText(handsAngle(minute).degrees)), ["90°", "7.5°", "0°", "180°", "70°"]);
  const call = { component: "math/clock@1", args: { question: "angle", time: "3:00", reveal: false }, kind: "counters" };
  const session = played("angle", call);
  const picture = presented(session).content as unknown as { angle: { degrees: number; hidden: boolean }; readout: { hidden: boolean } };
  assert.deepEqual([picture.angle.degrees, picture.angle.hidden, picture.readout.hidden], [90, true, false]);
  const facts = Object.fromEntries(componentCardFacts(cardOf(session)).map((fact) => [fact.name, fact.text]));
  assert.deepEqual([facts.angle, facts.hour_hand, facts.minute_hand], ["90°", "90°", "0°"]);
  // The time is given, so its slider writes it (never ?), while the degrees are kept back.
  assert.equal(componentControlModels(session.projection.board).find((model) => model.path === "time")!.valueText, "3:00");
  // One size whether the degrees are written or ?.
  assert.equal(sizeOf(session), sizeOf(played("angle-shown", { ...call, args: { ...call.args, reveal: true } })));
  assert.deepEqual([uiText("zh-CN", TIME_COINS_WORDS.angle, { degrees: "90°" }), uiText("en-US", TIME_COINS_WORDS.angle, { degrees: "90°" })], ["夹角 90°", "angle 90°"]);
});

test("the clock's turn (owner, 2026-12-11): how far a hand turns, its sweep from where it started, ? while hidden, the time taken on the line", async () => {
  const { handTurn } = await import("../../plugin-math/src/clock-component.js");
  const { componentCardFacts } = await import("../../core/src/index.js");
  const { planClock } = await import("../../plugin-math/src/time-coins-plan.js");
  // 6° a minute for the minute hand, half a degree for the hour hand, for every time taken up to a day.
  for (let minutes = 0; minutes <= 1440; minutes += 1) {
    assert.equal(handTurn(0, minutes, "minute").degrees, minutes * 6);
    assert.equal(handTurn(0, minutes, "hour").degrees, minutes / 2);
  }
  assert.deepEqual(handTurn(185, 20, "minute"), { from: 30, degrees: 120 });
  // AN-03 and AN-04 of the Jev check: 20 minutes is 120°; from 12 to 3 is 15 minutes, 90°.
  const call = { component: "math/clock@1", args: { question: "turn", time: "12:00", duration: "20 min", hand: "minute", reveal: false }, kind: "counters" };
  const session = played("turn", call);
  const picture = presented(session).content as unknown as { turn: { hand: string; from: number; degrees: number; hidden: boolean }; readout: { duration: number }; hands: { minute: number } };
  assert.deepEqual([picture.turn.hand, picture.turn.from, picture.turn.degrees, picture.turn.hidden, picture.readout.duration, picture.hands.minute], ["minute", 0, 120, true, 20, 120]);
  const facts = Object.fromEntries(componentCardFacts(cardOf(session)).map((fact) => [fact.name, fact.text]));
  assert.deepEqual([facts.turn, facts.minute_turn, facts.hour_turn, facts.duration, facts.end], ["120°", "120°", "10°", "20 min", "12:20"]);
  const quarter = played("turn-zh", { ...call, args: { question: "turn", time: "12:00", duration: "15分钟", hand: "minute" } });
  assert.equal(componentCardFacts(cardOf(quarter)).find((fact) => fact.name === "turn")!.text, "90°");
  const hour = played("turn-hour", { ...call, args: { question: "turn", time: "3:00", duration: "2 h", hand: "hour" } });
  assert.equal(componentCardFacts(cardOf(hour)).find((fact) => fact.name === "turn")!.text, "60°");
  const day = played("turn-day", { ...call, args: { question: "turn", time: "0:00", duration: "1 h 30 min", hand: "minute" } });
  assert.match(String(componentCardFacts(cardOf(day)).find((fact) => fact.name === "turn")!.meaning), /1 full turn and 180°/u);
  // The sliders: the time taken writes 20 min; the time writes a time, never ?.
  const models = componentControlModels(session.projection.board);
  assert.equal(models.find((model) => model.path === "duration")!.valueText, "20 min");
  assert.equal(models.find((model) => model.path === "time")!.valueText, "12:00");
  // One size whether the degrees are written or ?, and the same as an angle card's.
  assert.equal(sizeOf(session), sizeOf(played("turn-shown", { ...call, args: { ...call.args, reveal: true } })));
  assert.deepEqual(planClock({ five_minutes: false, turn: {} }), planClock({ five_minutes: false, angle: {} }));
  assert.deepEqual([uiText("zh-CN", TIME_COINS_WORDS.turned, { degrees: "120°" }), uiText("en-US", TIME_COINS_WORDS.turned, { degrees: "120°" })], ["转了 120°", "turned 120°"]);
  // A turn past a day is refused by name, as a time line's.
  assert.throws(() => played("turn-long", { ...call, args: { ...call.args, duration: "25 h" } }));
});

test("the coins' change (owner, 2026-12-11): the change and its fewest coins, the count up, a short payment settled, one size before and after", async () => {
  const { change, countUp } = await import("../../plugin-math/src/coins-component.js");
  const { componentCardFacts } = await import("../../core/src/index.js");
  const { planCoins, CHANGE_MOST_OF_ONE } = await import("../../plugin-math/src/time-coins-plan.js");
  assert.deepEqual(change(72, 100, "USD"), { amount: 28, pieces: [25, 1, 1, 1], short: 0 });
  assert.deepEqual(countUp(72, [25, 1, 1, 1]), [72, 73, 74, 75, 100]);
  assert.deepEqual(change(100, 50, "USD"), { amount: 0, pieces: [], short: 50 });
  const call = { component: "math/coins@1", args: { question: "change", currency: "USD", price: 72, paid: 100, reveal: false }, kind: "counters" };
  const hidden = played("change", call);
  const shown = played("change-shown", { ...call, args: { ...call.args, reveal: true } });
  const facts = Object.fromEntries(componentCardFacts(cardOf(shown)).map((fact) => [fact.name, fact.text]));
  assert.deepEqual([facts.change, facts.change_coins, facts.count_up], ["28¢ = $0.28", "25¢ + 1¢ + 1¢ + 1¢", "72¢ → 73¢ → 74¢ → 75¢ → $1"]);
  const picture = (session: BrowserLessonSession) => presented(session).content as unknown as CoinsPicture;
  assert.deepEqual([picture(hidden).columns.length, picture(hidden).room, picture(hidden).change!.given], [0, 2, false]);
  assert.deepEqual(picture(shown).columns.map((column) => [column.value, column.count]), [[25, 1], [1, 3]]);
  assert.equal(sizeOf(hidden), sizeOf(shown));
  assert.equal(uiText("en-US", TIME_COINS_WORDS.change, { paid: "$1", price: "72¢", change: "28¢" }), "change $1 − 72¢ = 28¢");
  // A payment less than the price: no change, recorded, the card drawn.
  const short = played("change-short", { ...call, args: { ...call.args, paid: 50 } });
  assert.match(String(componentCardFacts(cardOf(short)).find((fact) => fact.name === "change")!.text), /22¢ less than the price/u);
  assert.equal(picture(short).change!.short, true);
  // Every price and amount paid up to the limit draws: the most kinds any change needs fits the card's columns.
  const { changeValues, fewest } = await import("../../plugin-math/src/coins-component.js");
  // Everyday US change (owner, 2026-12-11): no half-dollar, no $2 note.
  assert.deepEqual([change(25, 100, "USD").pieces, change(100, 500, "USD").pieces], [[25, 25, 25], [100, 100, 100, 100]]);
  assert.deepEqual(changeValues("USD"), [1, 5, 10, 25, 100, 500, 1000, 2000, 5000, 10000]);
  // Up to 100,000 (owner, 2026-12-11): a column past four is one piece and × n, inside its room.
  const big = change(1, 100_000, "CNY");
  assert.deepEqual([big.amount, big.pieces.filter((each) => each === 10_000).length], [99_999, 9]);
  const bigSession = played("change-big", { ...call, args: { question: "change", currency: "CNY", price: 1, paid: 100_000 } });
  assert.equal(componentCardFacts(cardOf(bigSession)).find((fact) => fact.name === "change")!.text, "999元9角9分 = 999.99元");
  const bigPlan = planCoins(picture(bigSession));
  const stacked = bigPlan.columns[0]!;
  assert.equal(stacked.spread!.length, 1);
  assert.ok(stacked.stack.y >= stacked.spread![0]!.y + stacked.spread![0]!.height && stacked.stack.y + stacked.stack.height <= stacked.amount.y, "× n sits under its piece, above the amount");
  for (const currency of ["USD", "CNY", "GBP"] as const) {
    const values = changeValues(currency);
    let most = 0, ofOne = 0;
    // Below 100 (dollars, 元, pounds) no column holds more than four, so every piece is laid out to count.
    for (let amount = 1; amount < 10_000; amount += 1) {
      const pieces = fewest(amount, values)!;
      most = Math.max(most, new Set(pieces).size);
      for (const value of new Set(pieces)) ofOne = Math.max(ofOne, pieces.filter((each) => each === value).length);
    }
    assert.ok(ofOne <= CHANGE_MOST_OF_ONE, `${currency}: ${ofOne} of one coin`);
    for (const count of [1, 2, 3, 4]) for (const room of [1, 2, most]) {
    const plan = planCoins({ question: "change", room, columns: Array.from({ length: room }, () => ({ count })) });
    assert.equal(plan.columns.length, room);
    assert.ok(plan.width <= 900, `${currency}: ${room} kinds in ${plan.width}`);
    // The card's size is the room's, whatever the counts.
    assert.deepEqual([plan.width, plan.height], [planCoins({ question: "change", room }).width, planCoins({ question: "change", room }).height]);
    const area = plan.change!.area;
    for (const column of plan.columns) {
      assert.ok(column.box.x >= 0 && column.box.x + column.box.width <= plan.width);
      // The places lie side by side, none on another, inside the area (each piece's drawn square: its place less 14),
      // each row centred in the column.
      const drawn = column.spread!.map((place) => ({ x: place.x + 7, y: place.y, size: place.height }));
      assert.equal(drawn.length, count);
      for (const row of new Set(drawn.map((each) => each.y))) {
        const inRow = drawn.filter((each) => each.y === row);
        const middle = (Math.min(...inRow.map((each) => each.x)) + Math.max(...inRow.map((each) => each.x + each.size))) / 2;
        assert.ok(Math.abs(middle - (column.box.x + column.box.width / 2)) < 0.5, `${currency} ${count} in ${room}: a row is off the column's middle`);
      }
      for (const each of drawn) assert.ok(each.size >= 24 && each.x >= area.x - 0.5 && each.x + each.size <= area.x + area.width + 0.5 && each.y + each.size <= area.y + area.height + 0.5, `${currency}: a piece leaves the area`);
      for (let i = 0; i < drawn.length; i += 1) for (let j = i + 1; j < drawn.length; j += 1) {
        const p = drawn[i]!, q = drawn[j]!;
        assert.ok(p.x + p.size <= q.x + 0.5 || q.x + q.size <= p.x + 0.5 || p.y + p.size <= q.y + 0.5 || q.y + q.size <= p.y + 0.5, `${currency}: places ${i} and ${j} overlap`);
      }
    }
    }
  }
});

test("the clock's corner words and the coin values (owner, 2026-12-10)", () => {
  // 过 and 差 begin 34 past the rim (their inner edge), clear of the 15 and the 45 the minute numbers write at the rim + 15.
  assert.equal(HALF_WORD_OUT, 34);
  // A coin's value is one of the 14 values the three currencies' coins and notes have, in the schema's signature too.
  assert.deepEqual(COIN_VALUES, [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000, 5000, 10000]);
  const signature = coinsComponent.signature;
  const valuesOf = (name: string) => (name === "value" ? signature.find((each) => each.name === "coins")!.rows!.fields.find((field) => field.name === "value") : signature.find((each) => each.name === name))!.allowed!.values;
  for (const name of ["value", "coin", "into"]) assert.deepEqual(valuesOf(name), COIN_VALUES, name);
  for (const name of ["amount"]) assert.equal(signature.find((each) => each.name === name)!.allowed!.values, undefined, name);
  assert.equal(signature.find((each) => each.name === "coins")!.rows!.fields.find((field) => field.name === "count")!.allowed!.values, undefined);
});

test("words: a time in words, Chinese money and the coins' lines in both languages", () => {
  const say = (locale: string, words: { source: string; values?: Record<string, string | number> }) => uiText(locale, words.source, words.values);
  // Chinese: the school form 几时几分, the facts' own (owner, 2026-12-10); English unchanged.
  const cases: Array<[number, string, string]> = [[180, "three o'clock", "3时"], [195, "quarter past three", "3时15分"], [210, "half past three", "3时30分"], [225, "quarter to four", "3时45分"], [190, "ten past three", "3时10分"], [230, "ten to four", "3时50分"], [187, "seven minutes past three", "3时7分"], [0, "twelve o'clock", "12时"]];
  for (const [minutes, en, zh] of cases) {
    assert.equal(say("en-US", timeWordsSource(minutes)), en);
    assert.equal(say("zh-CN", timeWordsSource(minutes)), zh);
  }
  for (let minutes = 0; minutes < 1440; minutes += 1) assert.equal(say("zh-CN", timeWordsSource(minutes)), timeWords(minutes, "zh", false), String(minutes));
  assert.equal(uiText("en-US", TIME_COINS_WORDS.pm, { time: "3:45" }), "3:45 pm");
  assert.equal(uiText("zh-CN", TIME_COINS_WORDS.pm, { time: "3:45" }), "下午3:45");
  assert.deepEqual([say("en-US", moneyWords(165, "CNY")), say("zh-CN", moneyWords(165, "CNY"))], ["1 yuan 6 jiao 5 fen", "1元6角5分"]);
  assert.deepEqual([say("en-US", moneyWords(105, "CNY")), say("zh-CN", moneyWords(105, "CNY"))], ["1 yuan 5 fen", "1元5分"]);
  assert.deepEqual([say("en-US", moneyWords(0, "CNY")), say("zh-CN", moneyWords(0, "CNY"))], ["0 yuan", "0元"]);
  assert.deepEqual([say("en-US", coinWords(50, "CNY")), say("zh-CN", coinWords(50, "CNY"))], ["5 jiao", "5角"]);
  for (const [amount, currency, text] of [[125, "USD", "$1.25"], [65, "USD", "65¢"], [200, "GBP", "£2"], [5, "GBP", "5p"]] as const) {
    assert.equal(say("en-US", moneyWords(amount, currency)), text);
    assert.equal(say("zh-CN", moneyWords(amount, currency)), text);
  }
  for (const source of Object.values(TIME_COINS_WORDS) as string[]) assert.doesNotMatch(uiText("en-US", source, { h: 3, n: 4, m: 10, mm: 10, r: 50, hw: "three", nw: "four", mw: "ten", rw: "fifty", y: 1, j: 2, f: 3, time: "3:45", amount: "$1", built: "$1", target: "$2", coin: "25¢" }), /[一-鿿]/u, source);
});

test("coins layout (the browser check, 2026-12-10): with 1 to 8 columns no two buttons overlap and every column is wide enough for its − and +; the title is the card's heading only", async () => {
  const { planCoins, planClock } = await import("../../plugin-math/src/time-coins-plan.js");
  for (let room = 1; room <= 8; room += 1) {
    const plan = planCoins({ question: "total", room });
    const buttons = plan.columns.flatMap((column) => [column.remove!, column.add!]);
    for (let i = 0; i < buttons.length; i += 1) for (let j = i + 1; j < buttons.length; j += 1) {
      const a = buttons[i]!, b = buttons[j]!;
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r + 4, `${room} columns: buttons ${i} and ${j} overlap`);
    }
    for (const column of plan.columns) {
      assert.ok(column.remove!.x - column.remove!.r >= column.box.x && column.add!.x + column.add!.r <= column.box.x + column.box.width, `${room} columns: a button leaves its column`);
      assert.ok(column.box.x >= 0 && column.box.x + column.box.width <= plan.width, `${room} columns: a column leaves the card`);
    }
  }
  assert.equal("title" in planClock({ five_minutes: false }), false);
  const titled = played("titled", { component: "math/clock@1", args: { question: "read", time: "3:45", title: "When does the film start?" } });
  const node = presentComponentNode(titled.projection.board!.nodes[idOf(titled)]!, { noSolution: "" });
  assert.equal((node.content as { label?: string }).label, "When does the film start?");
  assert.equal("title" in (node.content as object), false);
});

test("times and durations as questions write them (the forms check, 2026-12-10): each read, none refused into a retry", async () => {
  const { readTime, readDuration } = await import("../../plugin-math/src/time-common.js");
  const TIMES: Array<[string, number]> = [
    ["3:45", 225], ["3:45 pm", 945], ["3:45 PM", 945], ["3:45pm", 945], ["3:45 p.m.", 945], ["15:45", 945], ["03:45", 225], ["3.45 pm", 945],
    ["下午3:45", 945], ["3点45分", 225], ["下午3点45分", 945], ["3点", 180], ["3点半", 210], ["8点一刻", 495], ["8点整", 480], ["上午8点", 480],
    ["noon", 720], ["12 noon", 720], ["midnight", 0], ["3 pm", 900], ["3pm", 900], ["3 o'clock", 180], ["five o'clock", 300],
    ["half past three", 210], ["quarter to four", 225], ["a quarter past 6", 375], ["20 past 6", 380], ["ten to nine", 530], ["25 minutes to 12", 695], ["24:00", 1440],
  ];
  for (const [text, minutes] of TIMES) assert.equal(readTime(text)?.minutes, minutes, text);
  // Not times: a bare number, a time past the day, half to.
  for (const text of ["3", "3/4", "25:00", "3:75", "half to four"]) assert.equal(readTime(text), undefined, text);
  const DURATIONS: Array<[string, number]> = [
    ["35 min", 35], ["35 minutes", 35], ["1 h 45 min", 105], ["1 hour 45 minutes", 105], ["1h45m", 105], ["2 hours", 120], ["90 minutes", 90], ["1.5 h", 90],
    ["45分钟", 45], ["1小时45分", 105], ["2小时", 120], ["半小时", 30], ["一刻钟", 15], ["一个半小时", 90], ["2个半小时", 150],
    // The word forms a turn's question writes (2026-12-11): read for the time line too.
    ["a quarter of an hour", 15], ["Half an hour", 30], ["three quarters of an hour", 45], ["an hour", 60], ["an hour and a half", 90],
    ["3刻钟", 45], ["两刻钟", 30], ["一小时", 60], ["两个小时", 120], ["十二小时", 720],
  ];
  for (const [text, minutes] of DURATIONS) assert.equal(readDuration(text), minutes, text);
  for (const text of ["3/4", "1.23 h", "abc", "20"]) assert.equal(readDuration(text), undefined, text);
});

test("exchange layout (the browser check, 2026-12-10): up to ten traded pieces lie side by side, none on another, inside the area, for 1 to 4 kinds", async () => {
  const { planCoins } = await import("../../plugin-math/src/time-coins-plan.js");
  for (let kinds = 1; kinds <= 4; kinds += 1) {
    const pieces = Array.from({ length: kinds }, (_, at) => ({ value: [50, 20, 10, 5][at]! }));
    const plan = planCoins({ question: "exchange", room: 1, exchange: { pieces } as never });
    const area = plan.exchange!.area;
    for (const column of plan.columns) {
      const places = column.spread!;
      assert.equal(places.length, 10);
      // Each piece's drawn square (its place less 14 across), inside the area and on no other.
      const drawn = places.map((place) => ({ x: place.x + 7, y: place.y, size: place.height }));
      for (const each of drawn) assert.ok(each.x >= area.x - 0.5 && each.x + each.size <= area.x + area.width + 0.5 && each.y + each.size <= area.y + area.height + 0.5, `${kinds} kinds: a piece leaves the area`);
      for (let i = 0; i < drawn.length; i += 1) for (let j = i + 1; j < drawn.length; j += 1) {
        const a = drawn[i]!, b = drawn[j]!;
        assert.ok(a.x + a.size <= b.x + 0.5 || b.x + b.size <= a.x + 0.5 || a.y + a.size <= b.y + 0.5 || b.y + b.size <= a.y + 0.5, `${kinds} kinds: pieces ${i} and ${j} overlap`);
      }
      assert.ok(drawn[0]!.size >= 24, `${kinds} kinds: pieces of ${drawn[0]!.size} px`);
    }
  }
});
