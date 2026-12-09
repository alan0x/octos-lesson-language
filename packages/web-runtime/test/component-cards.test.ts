import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { callComponent, componentCardFacts, normalizeAuthoringLesson, reduceCanonicalEvents, type AuthoringLesson, type ComponentCardState, type ComponentDefinition, type JsonObject, type SemanticBoardState } from "../../core/src/index.js";
import { BAR_CHART_COMPONENT } from "../../plugin-shared/src/bar-chart-component.js";
import type { PlaybackCheckpoint } from "../../player-core/src/index.js";
import { COMPONENT_PLOT_WORDS, COMPONENT_ROWS_SECTION_LABEL, componentControlModels, componentPlotContent, formatSolutionForm, presentComponentCards, presentComponentNode, scatterPlotLines } from "../src/component-cards.js";
import { BrowserLessonSession, type PlaybackStore } from "../src/runtime.js";
import { parseStudentOperationLog, type StudentOperationLog } from "../src/student-operations.js";
import type { StudentTaskProgressLog } from "../src/student-tasks.js";

class MemoryStore implements PlaybackStore {
  values = new Map<string, PlaybackCheckpoint>();
  studentOperations = new Map<string, StudentOperationLog>();
  studentTaskProgress = new Map<string, StudentTaskProgressLog>();
  load(key: string): PlaybackCheckpoint | undefined { return structuredClone(this.values.get(key)); }
  save(key: string, checkpoint: PlaybackCheckpoint): void { this.values.set(key, structuredClone(checkpoint)); }
  remove(key: string): void { this.values.delete(key); }
  loadStudentOperations(key: string): unknown { return structuredClone(this.studentOperations.get(key)); }
  saveStudentOperations(key: string, log: StudentOperationLog): void { this.studentOperations.set(key, structuredClone(log)); }
  removeStudentOperations(key: string): void { this.studentOperations.delete(key); }
  loadStudentTaskProgress(key: string): unknown { return structuredClone(this.studentTaskProgress.get(key)); }
  saveStudentTaskProgress(key: string, log: StudentTaskProgressLog): void { this.studentTaskProgress.set(key, structuredClone(log)); }
  removeStudentTaskProgress(key: string): void { this.studentTaskProgress.delete(key); }
}

const place = { relation: "new_region" };
function lesson(content: Record<string, unknown>, beats: unknown[] = []): AuthoringLesson {
  return {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Components", goals: ["Look"] },
    steps: [{ key: "s", purpose: "Look", beats: [
      { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content, place }] },
      ...beats,
    ] }],
    close: { summary: "Done.", focus: ["card"] },
  } as unknown as AuthoringLesson;
}
const set = (key: string, target: string, value: unknown, extra: Record<string, unknown> = {}) =>
  ({ key, say: "Look.", actions: [{ do: "set", target: `card.${target}`, value, ...extra }] });
const events = (name: string, authored: AuthoringLesson) =>
  normalizeAuthoringLesson(authored, { lessonId: name, boardId: "b", baseRevision: 0, regionIntent: "new_topic" });

const fruit = {
  component: "shared/bar_chart@1",
  args: {
    title: "Fruit", value_label: "Children", shown: 2, show_mean: true,
    rows: [{ label: "apples", value: 6 }, { label: "bananas", value: 9 }, { label: "grapes", value: 4 }],
  },
};
const solution = (relation: string, a: number, b?: number) =>
  ({ component: "math/number_line_solution@1", args: { relation, a, ...(b === undefined ? {} : { b }) } });
const board = (content: Record<string, unknown>, beats: unknown[] = []): SemanticBoardState =>
  reduceCanonicalEvents(events("board", lesson(content, beats)));
const cardId = (state: SemanticBoardState) => Object.keys(state.nodes)[0]!;
const words = { noSolution: "No solution" };

test("a bar chart component is drawn as a data chart, its statistics of the bars drawn", () => {
  const state = board(fruit);
  const presented = presentComponentCards(state, words).nodes[cardId(state)]!;
  assert.equal(presented.kind, "data_chart");
  assert.equal((presented as { statistics_of?: number }).statistics_of, 2);
  const chart = presented.content as { chart: string; categories: unknown[] };
  assert.equal(chart.chart, "bar");
  // The node on the board is untouched.
  assert.equal(state.nodes[cardId(state)]!.kind, "component");
  const all = board({ ...fruit, args: { ...fruit.args, shown: 3 } });
  assert.equal((presentComponentCards(all, words).nodes[cardId(all)] as { statistics_of?: number }).statistics_of, undefined);
});

test("a solution set is drawn as a number line; the empty set says so, any other keeps the words row", () => {
  const empty = board(solution("a<x<b", 4, 1));
  const shown = presentComponentCards(empty, words).nodes[cardId(empty)]!;
  assert.equal(shown.kind, "number_line");
  assert.equal((shown.content as { caption: string }).caption, "No solution");
  const ray = board(solution("x>=a", 2));
  assert.equal((presentComponentCards(ray, words).nodes[cardId(ray)]!.content as { caption: string }).caption, " ");
  // A board with no component card is the same object.
  const plain = { ...ray, nodes: {} };
  assert.equal(presentComponentCards(plain, words), plain);
});

test("controls: one per adjustable parameter, row values in their own section, named by the row", () => {
  const state = board(fruit);
  const id = cardId(state);
  const models = componentControlModels(state);
  assert.deepEqual(models.map((model) => model.path), ["rows.r1.value", "rows.r2.value", "rows.r3.value", "shown", "show_values", "show_mean", "show_median", "show_table"]);
  assert.deepEqual(models.map((model) => model.key), models.map((model) => `${id}|${model.path}`));
  const shown = models.find((model) => model.path === "shown")!;
  assert.deepEqual([shown.type, shown.value, shown.min, shown.max, shown.step, shown.section], ["integer", 2, 0, 3, 1, "main"]);
  const values = models.find((model) => model.path === "show_values")!;
  assert.deepEqual([values.type, values.value, values.label], ["boolean", false, { source: "显示数值" }]);
  const row = models.find((model) => model.path === "rows.r2.value")!;
  assert.deepEqual([row.type, row.value, row.section, row.label], ["number", 9, "rows", { text: "bananas" }]);
  assert.ok(row.min! <= 0 && row.max! >= 9);
  assert.ok(models.every((model) => !model.disabled && !model.hidden));
  assert.ok(componentControlModels(state, { locked: (node) => node === id }).every((model) => model.disabled));
  assert.deepEqual(componentControlModels(null), []);
});

test("controls: a one-bound form offers forms with one bound and no b; a two-bound form, forms with two", () => {
  const ray = componentControlModels(board(solution("x>a", 2)));
  const relation = ray.find((model) => model.path === "relation")!;
  assert.deepEqual(relation.choices, ["x>a", "x>=a", "x<a", "x<=a"]);
  assert.equal(ray.find((model) => model.path === "b")!.hidden, true);
  const a = ray.find((model) => model.path === "a")!;
  assert.deepEqual([a.value, a.min, a.max, a.step, a.hidden], [2, 0, 4, 1, false]);
  const interval = componentControlModels(board(solution("a<=x<b", -1.5, 3)));
  assert.equal(interval.find((model) => model.path === "relation")!.choices!.length, 8);
  assert.equal(interval.find((model) => model.path === "a")!.step, 0.5);
  assert.equal(interval.find((model) => model.path === "b")!.hidden, false);
});

test("a solution form reads as an inequality", () => {
  assert.equal(formatSolutionForm("a<=x<b", "or"), "a ≤ x < b");
  assert.equal(formatSolutionForm("x<a|x>=b", "or"), "x < a or x ≥ b");
  assert.equal(formatSolutionForm("x>a", "或"), "x > a");
});

function playThrough(session: BrowserLessonSession): void {
  while (session.projection.status !== "completed") session.advance();
}

test("a learner's gesture sets the parameter as it goes, keeps the frame, and is logged once with before and after", () => {
  const store = new MemoryStore();
  const session = new BrowserLessonSession(events("drag", lesson(fruit)), store, "drag");
  playThrough(session);
  const id = cardId(session.projection.board!);
  const before = structuredClone(session.projection.board!.nodes[id]!.content as unknown as ComponentCardState);
  session.handleStudentParameterInput(id, "rows.r1.value", 6, { phase: "start", input: "mouse" });
  const top = (before.frame as { axis: { max: number } }).axis.max;
  session.handleStudentParameterInput(id, "rows.r1.value", top, { phase: "update", input: "mouse" });
  const moving = session.projection.board!.nodes[id]!.content as unknown as ComponentCardState;
  assert.equal((moving.args.rows as Array<{ value: number }>)[0]!.value, top);
  assert.deepEqual(moving.frame, before.frame, "a learner's value at the axis's end keeps the axis");
  // A value past the control's limits (a host's own control should not send one) is left alone, and the lesson goes on.
  session.handleStudentParameterInput(id, "rows.r1.value", top * 10, { phase: "update", input: "mouse" });
  assert.equal(((session.projection.board!.nodes[id]!.content as unknown as ComponentCardState).args.rows as Array<{ value: number }>)[0]!.value, top);
  assert.equal(session.failure, undefined);
  assert.equal(session.studentOperations.length, 0, "nothing is logged mid-gesture");
  const logged = session.handleStudentParameterInput(id, "rows.r1.value", 8, { phase: "commit", input: "mouse" });
  assert.ok(logged);
  assert.deepEqual([logged.kind, logged.target, logged.before, logged.after, logged.input],
    ["parameter_change", { kind: "component_parameter", node_id: id, path: "rows.r1.value" }, { value: 6 }, { value: 8 }, "mouse"]);
  assert.deepEqual((session.projection.board!.nodes[id]!.content as unknown as ComponentCardState).moved, ["rows.r1.value"]);
  // The log reads back, and a session restored from the store has the learner's value.
  assert.equal(parseStudentOperationLog(store.studentOperations.get("drag"), "drag")?.operations.length, 1);
  const restored = new BrowserLessonSession(events("drag", lesson(fruit)), store, "drag");
  assert.equal(((restored.projection.board!.nodes[id]!.content as unknown as ComponentCardState).args.rows as Array<{ value: number }>)[0]!.value, 8);
  // A gesture that ends where it began logs nothing.
  assert.equal(session.changeStudentParameter(id, "show_mean", true, "mouse"), undefined);
  assert.equal(session.studentOperations.length, 1);
});

function tickElapsed(context: TestContext, duration: number): void {
  for (let elapsed = 0; elapsed < duration; elapsed += 16) context.mock.timers.tick(16);
}

test("a lesson's set plays: the card on its way with its controls locked, the board and checkpoint already where it ends", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const store = new MemoryStore();
  const authored = lesson({ ...fruit, args: { ...fruit.args, shown: 3 } }, [set("grow", "rows.r1.value", 10, { duration_intent: "brief" })]);
  const session = new BrowserLessonSession(events("grow", authored), store, "grow", { reducedMotion: false });
  let frame;
  do frame = session.advance(); while (frame && !(frame.operation.type === "action.apply" && frame.operation.action?.op === "lesson.parameter.set"));
  assert.ok(frame, "the set applies");
  const id = cardId(session.projection.board!);
  const shownValue = () => ((session.projection.board!.nodes[id]!.content as unknown as ComponentCardState).args.rows as Array<{ value: number }>)[0]!.value;
  const savedValue = () => ((store.values.get("grow")!.projection.board!.nodes[id]!.content as unknown as ComponentCardState).args.rows as Array<{ value: number }>)[0]!.value;
  assert.equal(shownValue(), 6, "shown from where it starts");
  assert.equal(savedValue(), 10, "the checkpoint holds where it ends");
  session.play();
  assert.deepEqual(session.lockedComponentCards, [id]);
  tickElapsed(context, 900);
  assert.ok(shownValue() > 6 && shownValue() < 10, `on its way: ${shownValue()}`);
  // The learner's touch is refused while it plays.
  assert.equal(session.changeStudentParameter(id, "rows.r1.value", 2), undefined);
  assert.ok(shownValue() > 6);
  tickElapsed(context, 1_000);
  assert.equal(shownValue(), 10);
  assert.deepEqual(session.lockedComponentCards, []);
});

test("paused mid-change, the controls are free and a touch shows the change done first", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const authored = lesson({ ...fruit, args: { ...fruit.args, shown: 3 } }, [set("grow", "rows.r1.value", 10)]);
  const session = new BrowserLessonSession(events("pause", authored), new MemoryStore(), "pause", { reducedMotion: false });
  let frame;
  do frame = session.advance(); while (frame && !(frame.operation.type === "action.apply" && frame.operation.action?.op === "lesson.parameter.set"));
  const id = cardId(session.projection.board!);
  session.play();
  tickElapsed(context, 600);
  session.pause();
  assert.deepEqual(session.lockedComponentCards, []);
  const operation = session.changeStudentParameter(id, "rows.r2.value", 3, "touch");
  assert.ok(operation);
  const card = session.projection.board!.nodes[id]!.content as unknown as ComponentCardState;
  assert.deepEqual((card.args.rows as Array<{ value: number }>).map((row) => row.value), [10, 3, 4]);
});

test("with reduced motion a lesson's set shows at once", () => {
  const authored = lesson({ ...fruit, args: { ...fruit.args, shown: 1 } }, [set("all", "shown", 3)]);
  const session = new BrowserLessonSession(events("reduced", authored), new MemoryStore(), "reduced", { reducedMotion: true });
  let frame;
  do frame = session.advance(); while (frame && !(frame.operation.type === "action.apply" && frame.operation.action?.op === "lesson.parameter.set"));
  const id = cardId(session.projection.board!);
  assert.equal((session.projection.board!.nodes[id]!.content as unknown as ComponentCardState).args.shown, 3);
  assert.deepEqual(session.lockedComponentCards, []);
});

function advanceToSet(session: BrowserLessonSession): void {
  let frame;
  do frame = session.advance(); while (frame && !(frame.operation.type === "action.apply" && frame.operation.action?.op === "lesson.parameter.set"));
  assert.ok(frame, "the set applies");
}
const rowValue = (session: BrowserLessonSession, index: number) => {
  const board = session.projection.board!;
  return ((board.nodes[cardId(board)]!.content as unknown as ComponentCardState).args.rows as Array<{ value: number }>)[index]!.value;
};

test("a set's play goes on from where it was at a new speed, and ends where it ends", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const authored = lesson({ ...fruit, args: { ...fruit.args, shown: 3 } }, [set("grow", "rows.r1.value", 10, { duration_intent: "brief" })]);
  const session = new BrowserLessonSession(events("speed", authored), new MemoryStore(), "speed", { reducedMotion: false });
  advanceToSet(session);
  session.play();
  tickElapsed(context, 450);
  const before = rowValue(session, 0);
  session.setSpeed(2);
  assert.ok(Math.abs(rowValue(session, 0) - before) < 0.2, "no jump at the change of speed");
  // Brief is 1.8 s; a quarter played at speed 1 leaves 1.35 s, 675 ms at speed 2.
  tickElapsed(context, 720);
  assert.equal(rowValue(session, 0), 10);
  assert.deepEqual(session.lockedComponentCards, []);
});

test("a seek or a restart in the middle of a set's play shows the board as it is, with nothing locked", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const authored = lesson({ ...fruit, args: { ...fruit.args, shown: 3 } }, [set("grow", "rows.r1.value", 10)]);
  const session = new BrowserLessonSession(events("seek", authored), new MemoryStore(), "seek", { reducedMotion: false });
  advanceToSet(session);
  const end = session.cursor;
  session.play();
  tickElapsed(context, 600);
  assert.ok(rowValue(session, 0) > 6 && rowValue(session, 0) < 10);
  session.pause();
  session.seek(end);
  assert.equal(rowValue(session, 0), 10, "seeking to the set shows where it ends");
  assert.deepEqual(session.lockedComponentCards, []);
  // A restart while the set plays.
  session.reset();
  advanceToSet(session);
  session.play();
  tickElapsed(context, 600);
  assert.deepEqual(session.lockedComponentCards, [cardId(session.projection.board!)]);
  session.reset();
  assert.deepEqual(session.lockedComponentCards, []);
  assert.equal(Object.keys(session.projection.board?.nodes ?? {}).length, 0, "back before the write, no card");
});

test("a bar chart whose shown is left out reveals from all its bars", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const { shown: _omit, ...args } = fruit.args;
  const authored = lesson({ ...fruit, args }, [set("one", "shown", 1)]);
  const session = new BrowserLessonSession(events("omit", authored), new MemoryStore(), "omit", { reducedMotion: false });
  advanceToSet(session);
  const shown = () => { const board = session.projection.board!; return (board.nodes[cardId(board)]!.content as unknown as ComponentCardState).args.shown; };
  assert.equal(shown(), 3, "it starts at the row count");
  session.play();
  tickElapsed(context, 1_600);
  assert.equal(shown(), 2, "one bar at a time");
  tickElapsed(context, 2_000);
  assert.equal(shown(), 1);
});

// A chart's `shown` left out draws every value; a lesson's `shown` set starts from what is drawn, as the bar chart's does
// (owner, 2026-12-08: the dot plot, line graph and scatter plot started from 0, so every dot vanished first).
for (const [name, card] of [
  ["dot plot", { component: "shared/dot_plot@1", args: { value_label: "Score", values: [1, 2, 3, 4, 5, 6].map((value) => ({ value })) } }],
  ["line graph", { component: "shared/line_graph@1", args: { value_label: "Height", points: [1, 2, 3, 4, 5, 6].map((value) => ({ label: `w${value}`, value })) } }],
  ["scatter plot", { component: "shared/scatter_plot@1", args: { x_label: "Hours", y_label: "Score", pairs: [1, 2, 3, 4, 5, 6].map((x) => ({ x, y: 2 * x })) } }],
] as const) {
  test(`a ${name} whose shown is left out animates a lesson's shown set from all its values`, (context) => {
    context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
    const id = name.replace(" ", "-");
    const session = new BrowserLessonSession(events(id, lesson(card, [set("four", "shown", 4)])), new MemoryStore(), id, { reducedMotion: false });
    advanceToSet(session);
    const shown = () => { const board = session.projection.board!; return (board.nodes[cardId(board)]!.content as unknown as ComponentCardState).args.shown; };
    assert.equal(shown(), 6, "it starts at the 6 values drawn");
    session.play();
    const seen: unknown[] = [];
    for (let elapsed = 0; elapsed < 12_000; elapsed += 100) { tickElapsed(context, 100); seen.push(shown()); }
    assert.ok(seen.every((value) => typeof value === "number" && value >= 4 && value <= 6), `down from 6: ${[...new Set(seen)]}`);
    assert.ok(seen.includes(5), "one value at a time");
    assert.equal(shown(), 4);
  });
}

test("with the voice's own timing, the audio ending in the middle of a set's play lets the play finish", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const authored = lesson({ ...fruit, args: { ...fruit.args, shown: 3 } }, [set("grow", "rows.r1.value", 10)]);
  const session = new BrowserLessonSession(events("voice", authored), new MemoryStore(), "voice", { reducedMotion: false, narrationTiming: "external" });
  session.play();
  const started = new Set<string>();
  const seen: number[] = [];
  let completedMidway = false;
  for (let elapsed = 0; elapsed < 30_000 && session.projection.status !== "completed"; elapsed += 16) {
    const beat = session.projection.current_beat_id;
    if (beat && session.projection.current_narration && !started.has(beat)) { started.add(beat); session.startNarration(beat); }
    const board = session.projection.board;
    const node = board ? Object.values(board.nodes)[0] : undefined;
    const value = node ? ((node.content as unknown as ComponentCardState).args.rows as Array<{ value: number }>)[0]!.value : undefined;
    if (value !== undefined) seen.push(value);
    // The voice finishes while the set is still on its way.
    if (!completedMidway && session.lockedComponentCards.length && value !== undefined && value > 7) {
      completedMidway = true;
      session.completeNarration(beat!);
    }
    // Every other beat's voice ends a moment after it starts.
    if (beat && started.has(beat) && !session.lockedComponentCards.length && session.currentOperation?.type !== "action.apply") session.completeNarration(beat);
    context.mock.timers.tick(16);
  }
  assert.ok(completedMidway, "the audio ended while the set played");
  const after = seen.slice(seen.findIndex((value) => value > 7));
  assert.ok(after.some((value) => value > 7 && value < 10) && after.filter((value) => value > 7 && value < 10).length > 5, `the play went on after the audio ended: ${[...new Set(after)].slice(0, 8)}`);
  assert.equal(seen.at(-1), 10);
  assert.equal(session.projection.status, "completed");
});

test("a practice target: the card opens at the lesson's values, only the targeted parameter's changes are attempts, the next task opens from the first's target", () => {
  const store = new MemoryStore();
  const target = (as: string, parameter: string, value: unknown) => ({
    as, prompt: "Make it so.", availability: { kind: "after_lesson" }, hints: ["Use the chart."], hint_after_attempts: 2,
    allowed_operations: [{ kind: "parameter_change", node: "card", parameter }],
    completion: { kind: "component_target", node: "card", parameter, value },
  });
  const authored = lesson(fruit, [{ key: "more", say: "All of them.", actions: [{ do: "set", target: "card.shown", value: 3 }] }]);
  (authored.lesson as { tasks?: unknown[] }).tasks = [target("bananas", "rows.r2.value", 4), target("mean", "show_mean", false)];
  const session = new BrowserLessonSession(events("task", authored), store, "task");
  while (!Object.keys(session.projection.board?.nodes ?? {}).length) session.advance();
  const id = cardId(session.projection.board!);
  const card = () => session.projection.board!.nodes[id]!.content as unknown as ComponentCardState;
  const values = () => (card().args.rows as Array<{ value: number }>).map((row) => row.value);
  // The learner moves a bar while the lesson plays; the first task opens on the lesson's last values.
  session.changeStudentParameter(id, "rows.r1.value", 2, "mouse");
  assert.deepEqual(values(), [2, 9, 4]);
  playThrough(session);
  assert.deepEqual(values(), [6, 9, 4], "the first task opens on the lesson's last values");
  assert.deepEqual(card().moved, []);
  assert.equal(session.studentTasks[0]!.available, true);
  // Another parameter on the card is no attempt; a wrong value of the targeted one is.
  session.changeStudentParameter(id, "rows.r3.value", 7, "mouse");
  assert.equal(session.studentTasks[0]!.attempts.length, 0);
  session.changeStudentParameter(id, "rows.r2.value", 5, "mouse");
  assert.deepEqual([session.studentTasks[0]!.status, session.studentTasks[0]!.attempts.length], ["in_progress", 1]);
  session.changeStudentParameter(id, "rows.r2.value", 4, "keyboard");
  assert.equal(session.studentTasks[0]!.status, "succeeded");
  // The second task opens from the first's target, the learner's other bar back at the lesson's value.
  assert.deepEqual(values(), [6, 4, 4]);
  assert.equal(card().args.show_mean, true);
  assert.equal(session.studentTasks[1]!.available, true);
  session.changeStudentParameter(id, "show_mean", false, "mouse");
  assert.equal(session.studentTasks[1]!.status, "succeeded");
  // The progress reads back with the operations, and a restored session opens nothing again.
  const restored = new BrowserLessonSession(events("task", authored), store, "task");
  assert.deepEqual(restored.studentTasks.map((task) => task.status), ["succeeded", "succeeded"]);
  assert.equal((restored.projection.board!.nodes[id]!.content as unknown as ComponentCardState).args.show_mean, false);
});

test("a card task without hints: the snapshot has none, failed attempts never ask for one, a hint request changes nothing", () => {
  // Decision 0032 amendment 5: the program marks the target's control; the lesson writes no hints.
  const store = new MemoryStore();
  const authored = lesson(fruit);
  (authored.lesson as { tasks?: unknown[] }).tasks = [{
    as: "bananas", prompt: "Make the bananas 4.", availability: { kind: "after_lesson" },
    allowed_operations: [{ kind: "parameter_change", node: "card", parameter: "rows.r2.value" }],
    completion: { kind: "component_target", node: "card", parameter: "rows.r2.value", value: 4 },
  }];
  const session = new BrowserLessonSession(events("hintless", authored), store, "hintless");
  playThrough(session);
  const id = cardId(session.projection.board!);
  assert.deepEqual(session.studentTasks[0]!.hints, []);
  assert.equal(session.studentTasks[0]!.current_hint, undefined);
  for (const value of [5, 6, 7]) session.changeStudentParameter(id, "rows.r2.value", value, "mouse");
  assert.deepEqual([session.studentTasks[0]!.status, session.studentTasks[0]!.attempts.length], ["in_progress", 3], "never needs_hint: there is no hint to look at");
  assert.equal(session.requestStudentTaskHint("bananas").status, "in_progress");
  assert.equal(session.studentTasks[0]!.hints_revealed, 0);
  session.changeStudentParameter(id, "rows.r2.value", 4, "keyboard");
  assert.equal(session.studentTasks[0]!.status, "succeeded");
  // The progress reads back (hints revealed 0 of none).
  const restored = new BrowserLessonSession(events("hintless", authored), store, "hintless");
  assert.deepEqual(restored.studentTasks.map((task) => [task.status, task.hints_revealed, task.hints.length]), [["succeeded", 0, 0]]);
});

test("a practice target on a parameter the lesson leaves unset is logged from the value the card shows; a retry reopens where the task opens; a gesture lost to a reload is logged on restore", (context: TestContext) => {
  // Review of #158: `shown` unset (every row) and `show_mean` at its default read as undefined, so the change threw.
  const store = new MemoryStore();
  const target = (as: string, parameter: string, value: unknown) => ({
    as, prompt: "Make it so.", availability: { kind: "after_lesson" }, hints: ["Use the chart."], hint_after_attempts: 2,
    allowed_operations: [{ kind: "parameter_change", node: "card", parameter }],
    completion: { kind: "component_target", node: "card", parameter, value },
  });
  const { shown: _shown, show_mean: _mean, ...unset } = fruit.args;
  const authored = lesson({ ...fruit, args: unset });
  (authored.lesson as { tasks?: unknown[] }).tasks = [target("mean", "show_mean", true), target("fewer", "shown", 2), target("bananas", "rows.r2.value", 5)];
  const session = new BrowserLessonSession(events("unset", authored), store, "unset");
  playThrough(session);
  const id = cardId(session.projection.board!);
  const card = () => session.projection.board!.nodes[id]!.content as unknown as ComponentCardState;
  const operation = session.changeStudentParameter(id, "show_mean", true, "mouse");
  assert.deepEqual([operation?.before, operation?.after], [{ value: false }, { value: true }]);
  assert.equal(session.studentTasks[0]!.status, "succeeded");
  const fewer = session.changeStudentParameter(id, "shown", 2, "mouse");
  assert.deepEqual([fewer?.before, fewer?.after], [{ value: 3 }, { value: 2 }]);
  assert.equal(session.studentTasks[1]!.status, "succeeded");
  // A retry of a done task reopens it where it opened, not on its own target.
  session.retryStudentTask("fewer");
  assert.equal(card().args.shown, undefined);
  assert.equal(card().args.show_mean, true, "the earlier task's target stays");
  assert.equal(session.studentTasks[1]!.status, "not_started");
  session.changeStudentParameter(id, "shown", 2, "mouse");
  assert.equal(session.studentTasks[1]!.status, "succeeded");
  // Retrying the first task, the learner sets the next task's target on the way: the next task still opens from the
  // first's target, its own value back where it opens (review of #158, round 2).
  session.retryStudentTask("mean");
  session.changeStudentParameter(id, "rows.r2.value", 5, "mouse");
  session.changeStudentParameter(id, "show_mean", true, "mouse");
  assert.equal(session.studentTasks[0]!.status, "succeeded");
  assert.equal(session.studentTasks[2]!.status, "not_started");
  assert.deepEqual((card().args.rows as Array<{ value: number }>).map((row) => row.value), [6, 9, 4], "the open task opens again where it opens");
  assert.equal(card().args.shown, 2, "the done task's target stays");
  // A drag reaches the target, is saved on the drag's own timer, and the page reloads before it ends: the restored
  // session logs it.
  context.mock.timers.enable({ apis: ["setTimeout"] });
  session.handleStudentParameterInput(id, "rows.r2.value", 9, { phase: "start", input: "mouse" });
  session.handleStudentParameterInput(id, "rows.r2.value", 5, { phase: "update", input: "mouse" });
  context.mock.timers.tick(5_000);
  assert.equal(session.studentTasks[2]!.attempts.length, 0);
  const restored = new BrowserLessonSession(events("unset", authored), store, "unset");
  assert.deepEqual(restored.studentTasks.map((task) => task.status), ["succeeded", "succeeded", "succeeded"]);
  assert.equal(restored.studentTasks[2]!.attempts.length, 1);
});

// A component whose rows have no label and are not named `rows` (a dot plot's values), with no words of its own for
// its rows section: the controls assume nothing of the bar chart (Phase 2B-1).
const valuesComponent: ComponentDefinition = {
  ...BAR_CHART_COMPONENT,
  id: "test/values",
  signature: [
    { name: "values", meaning: "the values", type: "rows", required: true, access: "hidden", allowed: { min_rows: 1, max_rows: 30 },
      rows: { fields: [{ name: "value", meaning: "a value", type: "number", required: true, access: "adjustable" }] } },
    { name: "shown", meaning: "how many are drawn", type: "integer", required: false, access: "adjustable", allowed: { min: 0, max: 30 } },
  ],
  labels: { shown: "画出的点数", "values.*": "第 {n} 个值" },
  valid: () => true,
  settle: () => ({ frame: { axis: { min: 0, max: 10, step: 1 } }, records: [] }),
  limits: (args, _frame, address) => address.row ? { type: "number", min: 0, max: 10, step: 1 }
    : { type: "integer", min: 0, max: (args.values as unknown[]).length },
  unset: (args, address) => address.parameter.name === "shown" ? (args.values as unknown[]).length : undefined,
  derive: () => ({}),
};
const valuesBoard = (args: JsonObject, definition = valuesComponent): SemanticBoardState => {
  const card = callComponent({ component: "test/values@1", args }, "content", undefined, [definition]);
  return { board_id: "b", nodes: { "n:card": { id: "n:card", kind: "component", content: card as unknown as JsonObject } }, variables: {}, focus: [] } as unknown as SemanticBoardState;
};

test("controls of a component that is not the bar chart: shown from the body's rule, rows named by place", () => {
  const models = componentControlModels(valuesBoard({ values: [{ value: 3 }, { value: 5 }, { value: 5 }] }), { components: [valuesComponent] });
  // `shown` left unset shows every value, by the body's own rule (it used to read a bar chart's `rows`: 0).
  assert.equal(models.find((model) => model.path === "shown")!.value, 3);
  assert.deepEqual(models.find((model) => model.path === "shown")!.label, { source: "画出的点数" });
  // A row with no label is named by its place, never by its id (r2).
  const second = models.find((model) => model.path === "values.r2.value")!;
  assert.deepEqual(second.label, { source: "第 {n} 个值", values: { n: 2 } });
  // With no words for its rows section, the section has a general name, not the bar chart's.
  assert.deepEqual(second.sectionLabel, { source: "每一行的数" });
  // With no words for a row either, the general one.
  const bare = { ...valuesComponent, labels: {} };
  const bareModels = componentControlModels(valuesBoard({ values: [{ value: 1 }] }, bare), { components: [bare] });
  assert.deepEqual(bareModels.find((model) => model.path === "values.r1.value")!.label, { source: "第 {n} 个数", values: { n: 1 } });
  assert.deepEqual(bareModels.find((model) => model.path === "shown")!.label, { source: "shown" });
  // The bar chart names its own section, from its definition.
  const barRow = componentControlModels(board(fruit)).find((model) => model.section === "rows")!;
  assert.deepEqual(barRow.sectionLabel, { source: COMPONENT_ROWS_SECTION_LABEL });
  // A component with no presenter is left as the call.
  const node = valuesBoard({ values: [{ value: 1 }] }).nodes["n:card"]!;
  assert.equal(presentComponentNode(node, words), node);
});

test("a scatter plot's two lines keep their places and styles, drawn or not, with the board's words", () => {
  const words = { noSolution: "No solution", bestFit: "line of best fit", ownLine: "line fitted by eye", noFitSameX: "No line of best fit: every point has the same x", noFitFewPoints: "No line of best fit: fewer than two points" };
  const picture = { title: "Hours and scores", axes: { x: { min: 0, max: 6, label: "hours" }, y: { min: 0, max: 8, label: "score" } }, points: [{ id: "p1", x: 1, y: 2 }, { id: "p2", x: 2, y: 3 }] };
  const both = componentPlotContent(picture, scatterPlotLines({ slope: 0.9, height: 1.3 }, { slope: 1, height: 0.5 }, words)) as Record<string, any>;
  assert.deepEqual(both.curves.map((curve: Record<string, unknown>) => [curve.id, curve.plotSeries, curve.label]), [
    ["best-fit", 0, "line of best fit（y = 0.9x + 1.3）"], ["own-line", 1, "line fitted by eye（y = x + 0.5）"],
  ]);
  assert.deepEqual(both.legend_rows.map((row: Record<string, unknown>) => [row.id, row.series, row.drawn]), [["best-fit", 0, true], ["own-line", 1, true]]);
  // The own line alone keeps its own style (series 1), not the first place's.
  const own = componentPlotContent(picture, scatterPlotLines("off", { slope: 1, height: 0.5 }, words)) as Record<string, any>;
  assert.deepEqual(own.curves.map((curve: Record<string, unknown>) => [curve.id, curve.plotSeries]), [["own-line", 1]]);
  assert.deepEqual(own.legend_rows.map((row: Record<string, unknown>) => [row.id, row.drawn, row.text]), [["best-fit", false, ""], ["own-line", true, "line fitted by eye（y = x + 0.5）"]]);
  // No line of best fit: the reason in its row.
  const same = componentPlotContent(picture, scatterPlotLines("same_x", "off", words)) as Record<string, any>;
  assert.deepEqual(same.curves, []);
  assert.deepEqual(same.legend_rows.map((row: Record<string, unknown>) => [row.id, row.drawn, row.text]), [["best-fit", false, words.noFitSameX], ["own-line", false, ""]]);
  assert.equal((componentPlotContent(picture, scatterPlotLines("few_points", "off", words)) as Record<string, any>).legend_rows[0].text, words.noFitFewPoints);
  // A host that passes only the words it had gets the source texts, which the runtime localizes.
  assert.equal(scatterPlotLines("same_x", "off", { noSolution: "无解" })[0]!.missing, COMPONENT_PLOT_WORDS.noFitSameX);
  // The picture is copied, not shared.
  assert.notEqual(both.points, picture.points);
  assert.deepEqual(both.axes, picture.axes);
});

test("a scatter plot component is drawn as a component's plot: its legend in the language's brackets, its best fit the fact's", () => {
  const card = callComponent({ component: "shared/scatter_plot@1", args: {
    x_label: "Hours", y_label: "Score", show_best_fit: true, show_own_line: true, own_slope: 2,
    pairs: [[1, 52], [2, 58], [3, 61], [4, 70], [5, 74], [6, 79]].map(([x, y]) => ({ x: x!, y: y! })),
  } }, "content", (path, message) => { throw new Error(`${path}: ${message}`); });
  const node = { id: "n:card", kind: "component", content: card as unknown as JsonObject } as unknown as SemanticBoardState["nodes"][string];
  const english = { noSolution: "No solution", bestFit: "line of best fit", ownLine: "line fitted by eye", lineLabel: "{name} ({equation})" };
  const drawn = presentComponentNode(node, english) as Record<string, any>;
  assert.equal(drawn.kind, "plot");
  assert.equal(drawn.component, "shared/scatter_plot@1");
  assert.deepEqual(drawn.content.axes, { x: { min: 0, max: 7, label: "Hours" }, y: { min: 50, max: 80, label: "Score" } });
  assert.equal(drawn.content.points.length, 6);
  const fact = componentCardFacts(card).find((each) => each.name === "best_fit")!;
  assert.deepEqual(drawn.content.legend_rows.map((row: Record<string, unknown>) => row.text), [`line of best fit (${fact.text})`, "line fitted by eye (y = 2x + 58)"]);
  assert.ok(!JSON.stringify(drawn.content.legend_rows).includes("（"), "no full-width bracket in English");
  // Chinese: the source words, in full-width brackets.
  const chinese = presentComponentNode(node, { noSolution: "无解" }) as Record<string, any>;
  assert.equal(chinese.content.legend_rows[1].text, "目测拟合线（y = 2x + 58）");
});

test("a scatter plot component writes its equation to the label step its card shows at rest", async () => {
  const { planAxisTicks } = await import("../src/axis-ticks.js");
  const { plotSurfaceSize, PLOT_FRAME_MARGIN } = await import("../src/plot.js");
  const { plotLabelStep } = await import("../../plugin-shared/src/data-chart-plot.js");
  for (const y of [{ min: 0, max: 7 }, { min: 5, max: 8 }, { min: 49, max: 56 }, { min: -10, max: 10 }, { min: 0, max: 0.045 }, { min: 0, max: 900000 }, { min: 40, max: 100 }]) {
    const x = { min: 0, max: 10 };
    const surface = plotSurfaceSize({ large: false, adaptive: false, viewport: { width: 1366, height: 768 }, x, y });
    const card = planAxisTicks(y, surface.height - PLOT_FRAME_MARGIN.y, { minMajorPixelSpacing: 34 });
    assert.equal(plotLabelStep(y), card.step, `${y.min}..${y.max}`);
  }
});

test("two lessons' practice targets on two cards open together; each change counts only for its own card's task (decision 0038)", () => {
  const target = (as: string, node: string, parameter: string, value: unknown, queue?: string) => ({
    as, prompt: "Make it so.", availability: { kind: "after_lesson", ...(queue ? { queue } : {}) }, hints: ["Use the chart."],
    allowed_operations: [{ kind: "parameter_change", node, parameter }],
    completion: { kind: "component_target", node, parameter, value },
  });
  const authored = lesson(fruit, [{ key: "second", say: "And another.", actions: [
    { do: "write", as: "card2", kind: "component", role: "diagram", content: fruit, place: { relation: "new_region" } }] }]);
  (authored.lesson as { tasks?: unknown[] }).tasks = [
    target("first-bananas", "card", "rows.r2.value", 4), target("first-mean", "card", "show_mean", false),
    target("second-apples", "card2", "rows.r1.value", 2, "lesson-2"),
  ];
  const session = new BrowserLessonSession(events("two-cards", authored), new MemoryStore(), "two-cards");
  playThrough(session);
  const [first, second] = Object.keys(session.projection.board!.nodes);
  const values = (id: string) => ((session.projection.board!.nodes[id]!.content as unknown as ComponentCardState).args.rows as Array<{ value: number }>).map((row) => row.value);
  const available = () => session.studentTasks.map((task) => [task.task_id, task.available]);
  assert.deepEqual(available(), [["first-bananas", true], ["first-mean", false], ["second-apples", true]]);
  // The learner moves another bar on the first card, then does the second card's task.
  session.changeStudentParameter(first!, "rows.r1.value", 3, "mouse");
  session.changeStudentParameter(second!, "rows.r1.value", 2, "mouse");
  assert.deepEqual(session.studentTasks.map((task) => [task.status, task.attempts.length]), [["not_started", 0], ["not_started", 0], ["succeeded", 1]]);
  assert.deepEqual(values(first!), [3, 9, 4], "the first card keeps the learner's state");
  assert.deepEqual(available(), [["first-bananas", true], ["first-mean", false], ["second-apples", true]]);
  session.changeStudentParameter(first!, "rows.r2.value", 4, "mouse");
  assert.deepEqual(available(), [["first-bananas", true], ["first-mean", true], ["second-apples", true]]);
});
