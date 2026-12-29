// The teaching instruments in a lesson session (decision 0049): a drag across the squares is one change, judged where it
// ends; a card the lesson is changing takes no hand; a seek back brings the lesson's own values.
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAuthoringLesson, type AuthoringLesson, type ComponentCardState } from "../../core/src/index.js";
import { InfiniteBoardView } from "../src/board-view.js";
import { componentControlModels } from "../src/component-cards.js";
import { BrowserLessonSession, type PlaybackStore } from "../src/runtime.js";
import { uiText } from "../src/ui-localization.js";
import { FRACTION_STRIPS_WORDS } from "../../plugin-math/src/fraction-strips-view.js";
import { HUNDRED_GRID_WORDS } from "../../plugin-math/src/hundred-grid-view.js";

const store = (): PlaybackStore => ({
  load: () => undefined, save: () => {}, remove: () => {}, loadStudentOperations: () => undefined, saveStudentOperations: () => {}, removeStudentOperations: () => {},
  loadStudentTaskProgress: () => undefined, saveStudentTaskProgress: () => {}, removeStudentTaskProgress: () => {},
} as unknown as PlaybackStore);
const lesson = (content: Record<string, unknown>, beats: unknown[] = [], tasks: unknown[] = []): AuthoringLesson => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "en-US", title: "T", goals: ["G"], ...(tasks.length ? { tasks } : {}) },
  steps: [{ key: "s", purpose: "P", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content, place: { relation: "new_region" } }] },
    ...beats,
  ] }],
  close: { summary: "Done.", focus: ["card"] },
} as unknown as AuthoringLesson);
const play = (name: string, authored: AuthoringLesson, storage = store()) => {
  const session = new BrowserLessonSession(normalizeAuthoringLesson(authored, { lessonId: name, boardId: "b", baseRevision: 0, regionIntent: "new_topic" }), storage, name, { reducedMotion: true });
  for (let index = 0; index < 60 && session.projection.status !== "completed"; index += 1) session.advance();
  const id = Object.keys(session.projection.board!.nodes).find((key) => session.projection.board!.nodes[key]!.kind === "component")!;
  return { session, id, args: () => (session.projection.board!.nodes[id]!.content as unknown as ComponentCardState).args };
};
const area = { component: "math/hundred_grid@1", args: { shaded: 0, area: "square_decimeter" } };

test("a grid drag is judged at pointer-up, never at the last move or on cancellation", () => {
  let saved: ReturnType<PlaybackStore["load"]>;
  const { session, id, args } = play("drag", lesson(area, [], [{
    as: "seven", prompt: "Fill 70.", availability: { kind: "after_lesson" }, hints: ["Columns of ten."],
    allowed_operations: [{ kind: "parameter_change", node: "card", parameter: "shaded" }], completion: { kind: "component_target", node: "card", parameter: "shaded", value: 70 },
  }]), { ...store(), save: (_, checkpoint) => { saved = checkpoint; } });
  // One column per test pixel. The browser need not send a move at the release position.
  const drag = () => {
    const at = (place: number) => ({ kind: "fill", place });
    const view = Object.assign(Object.create(InfiniteBoardView.prototype), {
      viewport: {}, cardTapHandler: { tap: session.tapStudentCard.bind(session) },
      countersDragging: { pointerId: 1, nodeId: id, input: "touch", at, last: at(0) },
    });
    view.moveCountersDrag(at(2));
    view.moveCountersDrag(at(7));
    assert.equal(args().shaded, 70, "the card follows the finger");
    return (type: "up" | "cancel", clientX: number) => view.onPointerEnd({ pointerId: 1, clientX }, type);
  };
  const release = drag();
  session.pause();
  assert.equal(saved?.projection.board?.nodes[id]?.content.args.shaded, 0, "a checkpoint excludes the preview");
  assert.equal(session.studentOperations.length, 0);
  assert.equal(session.studentTasks[0]!.attempts.length, 0);
  release("up", 9);
  assert.equal(args().shaded, 90);
  assert.equal(session.studentOperations.length, 1);
  assert.deepEqual([session.studentTasks[0]!.status, session.studentTasks[0]!.attempts.length], ["in_progress", 1]);
  const cancel = drag();
  cancel("cancel", 7);
  assert.equal(args().shaded, 90);
  assert.equal(session.studentOperations.length, 1);
  assert.equal(session.studentTasks[0]!.attempts.length, 1);
  session.tapStudentCard(id, { kind: "fill", place: 7, phase: "move" }, "touch");
  assert.equal(session.studentTasks[0]!.status, "in_progress");
  session.tapStudentCard(id, { kind: "fill", place: 7, phase: "end" }, "touch");
  assert.equal(session.studentTasks[0]!.status, "succeeded");
  assert.equal(session.studentOperations.length, 2);
});

test("a tap, the lesson's own set and a seek back all go through the same parameter", () => {
  const { session, id, args } = play("seek", lesson(area, [{ key: "all", say: "All of it.", actions: [{ do: "set", target: "card.shaded", value: 100 }] }]));
  assert.equal(args().shaded, 100);
  session.tapStudentCard(id, { kind: "clear", place: 0 }, "mouse");
  assert.equal(args().shaded, 0);
  const first = session.outline[0]!.beats[0]!;
  session.seekToBeat(first.id);
  assert.equal(args().shaded, 0);
  session.seekToBeat(session.outline[0]!.beats[1]!.id);
  assert.equal(args().shaded, 100, "the lesson's value stands again");
});

test("the controls wait in one section, except the amount on a card that is no area card", () => {
  const sections = (content: Record<string, unknown>) => {
    const { session } = play(`c${JSON.stringify(content).length}`, lesson(content));
    return Object.fromEntries(componentControlModels(session.projection.board!).filter((model) => !model.hidden).map((model) => [model.path, model.section]));
  };
  assert.deepEqual(sections(area), { shaded: "rows", area: "rows" });
  assert.deepEqual(sections({ component: "math/hundred_grid@1", args: { shaded: 35 } }), { shaded: "main", show_fraction: "rows", show_decimal: "rows", show_percent: "rows" });
  const strips = sections({ component: "math/fraction_strips@1", args: { strips: [{ numerator: 1, denominator: 2 }, { numerator: 1, denominator: 4 }] } });
  assert.ok(Object.keys(strips).length >= 6 && Object.values(strips).every((section) => section === "rows"));
});

test("every word on the pictures has an English one", () => {
  for (const word of [...Object.values(HUNDRED_GRID_WORDS), ...Object.values(FRACTION_STRIPS_WORDS), "平方分米", "平方厘米", "平方米", "分米", "厘米", "米", "更多调整", "整个正方形"]) {
    assert.doesNotMatch(uiText("en-US", word), /[⺀-鿿]/u, word);
  }
});

const sets = (key: string, ...pairs: Array<[string, unknown]>) => ({ key, say: "Look.", actions: pairs.map(([path, value]) => ({ do: "set", target: `card.${path}`, value })) });

for (const source of ["grid", "slider"]) test(`a lesson set during a ${source} drag never enters the learner's operation`, () => {
  const { session, id, args } = play(source, lesson({ component: area.component, args: { shaded: 30 } }, [sets("fill", ["shaded", 70])]));
  session.seekToBeat(session.outline[0]!.beats[0]!.id);
  assert.equal(args().shaded, 30);
  if (source === "grid") session.tapStudentCard(id, { kind: "fill", place: 4, phase: "move" }, "touch");
  else {
    session.handleStudentParameterInput(id, "shaded", 30, { phase: "start", input: "touch" });
    session.handleStudentParameterInput(id, "shaded", 40, { phase: "update", input: "touch" });
  }
  assert.equal(args().shaded, 40);
  while (args().shaded !== 70) assert.ok(session.advance());
  assert.equal(session.studentOperations.length, 0);
  if (source === "grid") session.tapStudentCard(id, { kind: "fill", place: 4, phase: "end" }, "touch");
  else session.handleStudentParameterInput(id, "shaded", 40, { phase: "commit", input: "touch" });
  assert.equal(args().shaded, 40);
  assert.deepEqual(session.studentOperations.map((op) => op.kind === "parameter_change" && [op.before.value, op.after.value]), [[30, 40]]);
});

// --- A prediction (`reveal` false in the lesson): nothing on the card gives the answer away, or changes the question ---

test("a rejected slider input leaves a paused prediction at its displayed count", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const authored = lesson({ component: area.component, args: { shaded: 30, reveal: false } }, [sets("fill", ["shaded", 70])]);
  const events = normalizeAuthoringLesson(authored, { lessonId: "paused", boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
  const session = new BrowserLessonSession(events, store(), "paused", { reducedMotion: false });
  while (session.currentOperation?.action?.op !== "lesson.parameter.set") assert.ok(session.advance());
  const [id] = session.lockedComponentCards;
  const count = () => (session.projection.board!.nodes[id!]!.content as unknown as ComponentCardState).args.shaded;
  session.play();
  context.mock.timers.tick(600);
  session.pause();
  const paused = count();
  assert.ok(paused > 30 && paused < 70);
  assert.equal(session.changeStudentParameter(id!, "shaded", 50, "touch"), undefined);
  assert.equal(count(), paused);
  assert.equal(session.studentOperations.length, 0);
});

const strips = (args: Record<string, unknown> = {}) => ({ component: "math/fraction_strips@1", args: { strips: [{ numerator: 1, denominator: 2 }, { numerator: 1, denominator: 4 }], ...args } });
const models = (session: BrowserLessonSession) => Object.fromEntries(componentControlModels(session.projection.board!, { locked: (id) => session.lockedComponentCards.includes(id) })
  .filter((model) => !model.hidden).map((model) => [model.path, model]));
/** Every way in for the learner, each of which would change the card if it were taken. */
const tryAll = (session: BrowserLessonSession, id: string, paths: Array<[string, number | boolean | string]>, taps: string[]) => {
  for (const [path, value] of paths) assert.equal(session.changeStudentParameter(id, path, value, "mouse"), undefined, path);
  for (const kind of taps) for (const phase of [undefined, "move", "end"] as const) assert.ok("refused" in session.tapStudentCard(id, { kind, place: 1, ...(phase ? { phase } : {}) }, "touch"), kind);
};

test("a hundred grid's prediction: every control greyed, the count reads ?, no change taken; all of it back once shown, and again on a step back and a replay", () => {
  const { session, id, args } = play("predict-grid", lesson(area, [sets("ask", ["reveal", false], ["shaded", 70]), sets("show", ["reveal", true]), sets("on", ["shaded", 80])]));
  const beats = session.outline[0]!.beats;
  const asks = (at: string) => {
    assert.deepEqual([args().shaded, args().reveal], [70, false], at);
    const now = models(session);
    assert.ok(now.shaded!.disabled && now.area!.disabled, `${at}: greyed, not gone, so nothing under the card moves`);
    assert.deepEqual([now.shaded!.masked, now.shaded!.valueText], [true, "?"], at);
    const logged = session.studentOperations.length;
    tryAll(session, id, [["shaded", 30], ["area", "square_meter"], ["reveal", true]], ["fill", "add", "all", "clear"]);
    assert.deepEqual([args().shaded, args().area, args().reveal, session.studentOperations.length], [70, "square_decimeter", false, logged], at);
  };
  const free = (at: string) => {
    const now = models(session);
    assert.deepEqual([now.shaded!.disabled, now.shaded!.masked, session.lockedComponentCards], [false, undefined, []], at);
    assert.ok(session.changeStudentParameter(id, "shaded", 50, "mouse"), at);
    assert.ok("operation" in session.tapStudentCard(id, { kind: "add", place: 0 }, "mouse"), at);
    assert.equal(args().shaded, 60, at);
  };
  session.seekToBeat(beats[0]!.id); free("before it asks");
  session.seekToBeat(beats[1]!.id); asks("asked");
  session.seekToBeat(beats[2]!.id); free("shown");
  session.seekToBeat(beats[1]!.id); asks("stepped back");
  session.reset();
  while (!session.projection.board?.nodes[id] || args().reveal !== false || args().shaded !== 70) session.advance();
  asks("replayed");
  while (session.projection.status !== "completed") session.advance();
  free("the lesson over");
});

test("the strips' prediction: Show answer shows nothing until the lesson does; an answer the learner hides is theirs to show again", () => {
  const { session, id, args } = play("predict-strips", lesson(strips({ reveal: false }), [sets("together", ["aligned", true]), sets("show", ["reveal", true]), sets("cut", ["strips.r2.denominator", 6])]));
  const beats = session.outline[0]!.beats;
  for (const at of [0, 1]) {
    session.seekToBeat(beats[at]!.id);
    assert.ok(Object.values(models(session)).every((model) => model.disabled && !model.masked), "greyed; the fractions are on the card, so nothing reads ?");
    tryAll(session, id, [["reveal", true], ["common_unit", true], ["aligned", at === 0], ["strips.r2.denominator", 3], ["strips.r1.numerator", 0]], ["align", "more", "fewer", "part"]);
    assert.deepEqual([args().reveal, args().common_unit, args().aligned === true, session.studentOperations.length], [false, undefined, at === 1, 0]);
  }
  session.seekToBeat(beats[2]!.id);
  assert.ok(session.changeStudentParameter(id, "reveal", false, "mouse"));
  assert.deepEqual([args().reveal, session.lockedComponentCards], [false, []], "hidden by hand: not the lesson's question");
  assert.ok(session.changeStudentParameter(id, "strips.r2.denominator", 3, "mouse"));
  assert.ok(session.changeStudentParameter(id, "reveal", true, "mouse"));
});

test("a slider held as the prediction opens moves the card no further, and leaves no change behind", () => {
  const authored = lesson(area, [sets("fill", ["shaded", 30]), sets("ask", ["reveal", false], ["shaded", 70])]);
  const { session, id, args } = play("predict-held", authored);
  session.seekToBeat(session.outline[0]!.beats[1]!.id);
  session.handleStudentParameterInput(id, "shaded", 30, { phase: "start", input: "touch" });
  session.handleStudentParameterInput(id, "shaded", 45, { phase: "update", input: "touch" });
  assert.equal(args().shaded, 45);
  while (args().reveal !== false || args().shaded !== 70) session.advance();
  const logged = session.studentOperations.length;
  assert.equal(session.handleStudentParameterInput(id, "shaded", 52, { phase: "update", input: "touch" }), undefined);
  assert.equal(session.handleStudentParameterInput(id, "shaded", 52, { phase: "commit", input: "touch" }), undefined);
  assert.deepEqual([args().shaded, session.studentOperations.length], [70, logged]);
});

test("a lesson that ends with its answer held back leaves the card to its practice and to the learner, as before", () => {
  const { session, id, args } = play("predict-end", lesson(strips({ reveal: false }), [], [{
    as: "third", prompt: "Cut it into 3.", availability: { kind: "after_lesson" }, hints: ["Parts."],
    allowed_operations: [{ kind: "parameter_change", node: "card", parameter: "strips.r2.denominator" }],
    completion: { kind: "component_target", node: "card", parameter: "strips.r2.denominator", value: 3 },
  }]));
  assert.deepEqual([session.lockedComponentCards, session.studentTasks[0]!.available], [[], true]);
  session.changeStudentParameter(id, "strips.r2.denominator", 3, "mouse");
  assert.equal(session.studentTasks[0]!.status, "succeeded");
  assert.ok(session.changeStudentParameter(id, "reveal", true, "mouse"));
  assert.equal(args().reveal, true);
});
