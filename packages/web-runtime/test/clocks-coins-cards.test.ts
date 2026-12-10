// Clocks, time lines and coins in the web runtime (decision 0040): the clock and the coins drawn as `counters` cards,
// the time line as a number line with its time labels on the node; no card's size follows the learner (every control
// value, every tap: coins from 0 past 21 into stacks); taps change one count by the row's place, whatever order the
// columns are drawn in; the words follow the board's language.
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAuthoringLesson, type AuthoringLesson, type ComponentCardState } from "../../core/src/index.js";
import type { PlaybackCheckpoint } from "../../player-core/src/index.js";
import { componentControlModels, presentComponentNode, withTimeWords } from "../src/component-cards.js";
import { measureSemanticNode } from "../src/layout.js";
import { BrowserLessonSession, type PlaybackStore } from "../src/runtime.js";
import type { StudentOperationLog } from "../src/student-operations.js";
import type { StudentTaskProgressLog } from "../src/student-tasks.js";
import { uiText } from "../src/ui-localization.js";
import { TIME_COINS_WORDS, moneyWords, coinWords, timeWordsSource, planCoins, type CoinsPicture } from "../../plugin-math/src/index.js";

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
  assert.equal((wide.content as { caption: string }).caption, "下午8:15 − 上午7:15 = 13 h");
  assert.deepEqual(((wide as unknown as { number_line_view: { time: { words: Record<string, string> } } }).number_line_view.time.words), { next_day: "（第二天）", day_before: "（前一天）", noon: "中午", midnight: "午夜", am: "上午{time}", pm: "下午{time}" });
  assert.equal(componentControlModels(played("elapsed-value", CALLS.elapsed!).projection.board).find((model) => model.path === "duration")!.valueText, "35 min");
});

test("words: a time in words, Chinese money and the coins' lines in both languages", () => {
  const say = (locale: string, words: { source: string; values?: Record<string, string | number> }) => uiText(locale, words.source, words.values);
  const cases: Array<[number, string, string]> = [[180, "three o'clock", "3点整"], [195, "quarter past three", "3点一刻"], [210, "half past three", "3点半"], [225, "quarter to four", "差一刻4点"], [190, "ten past three", "3点10分"], [230, "ten to four", "差10分4点"], [187, "seven minutes past three", "3点7分"], [0, "twelve o'clock", "12点整"]];
  for (const [minutes, en, zh] of cases) {
    assert.equal(say("en-US", timeWordsSource(minutes)), en);
    assert.equal(say("zh-CN", timeWordsSource(minutes)), zh);
  }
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
  for (const source of Object.values(TIME_COINS_WORDS) as string[]) assert.doesNotMatch(uiText("en-US", source, { h: 3, n: 4, m: 10, r: 50, hw: "three", nw: "four", mw: "ten", rw: "fifty", y: 1, j: 2, f: 3, time: "3:45", amount: "$1", built: "$1", target: "$2", coin: "25¢" }), /[一-鿿]/u, source);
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
