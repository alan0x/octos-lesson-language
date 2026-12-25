import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { normalizeAuthoringLesson, type AuthoringLesson, type SandboxWidgetContent } from "../../core/src/index.js";
import type { PlaybackCheckpoint } from "../../player-core/src/index.js";
import { describeBoardTarget } from "../src/board-targets.js";
import { measureSemanticNode } from "../src/layout.js";
import { BrowserLessonSession, type PlaybackStore } from "../src/runtime.js";
import { sandboxWidgetLesson, sandboxWidgetSamples } from "./sandbox-widget-samples.js";

/* Decision 0048: a widget's state and progress are the stage clock's, as a component card's set is (North Star M2). */

class MemoryStore implements PlaybackStore {
  values = new Map<string, PlaybackCheckpoint>();
  load(key: string): PlaybackCheckpoint | undefined { return structuredClone(this.values.get(key)); }
  save(key: string, checkpoint: PlaybackCheckpoint): void { this.values.set(key, structuredClone(checkpoint)); }
  remove(key: string): void { this.values.delete(key); }
}

const events = () => normalizeAuthoringLesson(sandboxWidgetLesson(sandboxWidgetSamples.circuit, "normal") as unknown as AuthoringLesson,
  { lessonId: "widget", boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
const external = { narrationTiming: "external" as const, reducedMotion: false };
const shown = (session: BrowserLessonSession): Pick<SandboxWidgetContent, "state" | "progress"> => {
  const node = Object.values(session.projection.board!.nodes).find((item) => item.kind === "sandbox_widget")!;
  const { state, progress } = node.content as unknown as SandboxWidgetContent;
  return { state, progress };
};
const elapse = (context: TestContext, ms: number): void => { for (let left = ms; left > 0; left -= 16) context.mock.timers.tick(Math.min(16, left)); };
const clock = (context: TestContext): void => context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
const beats = (session: BrowserLessonSession): string[] => session.outline.flatMap((step) => step.beats).map((beat) => beat.id);
const start = (store = new MemoryStore(), options: ConstructorParameters<typeof BrowserLessonSession>[3] = external) => new BrowserLessonSession(events(), store, "widget", options);

test("a set takes the new state from 0 to 1, stands while paused, and goes on from there", (context) => {
  clock(context);
  const session = start();
  const [, closing] = beats(session);
  session.seekStage(closing!, "during_speech", 0);
  session.play();
  session.startNarration(closing!, session.playbackEpoch, { generation: session.stagePosition.seekGeneration, offsetMs: 0 });
  const seen: number[] = [];
  for (let i = 0; i < 60; i += 1) { elapse(context, 16); if (shown(session).state === "closed") seen.push(shown(session).progress); }
  assert.ok(seen.length > 20 && seen.every((value, i) => i === 0 || value >= seen[i - 1]!), "it only goes forward");
  assert.ok(seen.at(-1)! > 0 && seen.at(-1)! < 1);
  session.pause();
  const held = shown(session);
  elapse(context, 5_000);
  assert.deepEqual(shown(session), held, "paused, it stands");
  session.play();
  session.startNarration(closing!, session.playbackEpoch, { generation: session.stagePosition.seekGeneration, offsetMs: session.stagePosition.speechOffsetMs ?? 0 });
  elapse(context, 200);
  assert.ok(shown(session).progress > held.progress);
  elapse(context, 6_000);
  assert.deepEqual(shown(session), { state: "closed", progress: 1 });
});

test("the same moment shows the same picture however it is come to: forward, backward, or in another session", (context) => {
  clock(context);
  const session = start();
  const [, closing, more] = beats(session);
  const at = (target: BrowserLessonSession, beat: string, ms: number) => { target.seekStage(beat, "during_speech", ms); return shown(target); };
  const early = at(session, closing!, 700), late = at(session, closing!, 2_000);
  assert.ok(early.progress > 0 && early.progress < late.progress && late.progress < 1, JSON.stringify([early, late]));
  assert.equal(at(session, more!, 1_000).state, "more_volts");
  assert.deepEqual(at(session, closing!, 700), early, "back again");
  assert.deepEqual(at(session, closing!, 2_000), late, "and forward");
  assert.deepEqual(at(start(), closing!, 700), early, "a session that never played");
  assert.deepEqual(at(session, closing!, 60_000), { state: "closed", progress: 1 }, "past its end it is whole");
});

test("a reload part way comes back at the same progress", (context) => {
  clock(context);
  const store = new MemoryStore();
  const session = start(store);
  const [, closing] = beats(session);
  session.seekStage(closing!, "during_speech", 900);
  const held = shown(session);
  assert.ok(held.progress > 0 && held.progress < 1);
  assert.deepEqual(shown(start(store)), held);
  // A checkpoint whose set is not the one the widget holds shows the state whole.
  const [key, checkpoint] = [...store.values][0]!;
  const broken = structuredClone(checkpoint) as unknown as { stage: { parameter_animation: { path: string } } };
  assert.equal((broken.stage.parameter_animation as unknown as { widget: boolean }).widget, true);
  broken.stage.parameter_animation.path = "title";
  store.values.set(key, broken as unknown as PlaybackCheckpoint);
  assert.deepEqual(shown(start(store)), { state: "closed", progress: 1 });
});

test("with reduced motion a state is shown whole at once", (context) => {
  clock(context);
  const session = start(new MemoryStore(), { ...external, reducedMotion: true });
  const [, closing] = beats(session);
  session.seekStage(closing!, "during_speech", 700);
  assert.deepEqual(shown(session), { state: "closed", progress: 1 });
});

test("the card has one size, and is told about in the lesson's words, never its page", () => {
  const content = sandboxWidgetSamples.cell;
  assert.deepEqual(measureSemanticNode({ kind: "sandbox_widget", content }), measureSemanticNode({ kind: "sandbox_widget", content: sandboxWidgetSamples.circuit }));
  const told = describeBoardTarget({ id: "w", kind: "sandbox_widget", content });
  assert.deepEqual(told, { kind: "node", label: "Inside an animal cell", value: { state: "plain", shows: "An animal cell with no labels." } });
});

test("reload reconstructs canonical content and easing and follows the current motion preference", (context) => {
  clock(context);
  const store = new MemoryStore(), session = start(store);
  session.seekStage(beats(session)[1]!, "during_speech", 900);
  const held = shown(session);
  const checkpoint = store.load("widget")!;
  for (const states of [undefined, null, {}, [null]]) {
    const copy = structuredClone(checkpoint);
    const node = Object.values(copy.projection.board!.nodes).find((item) => item.kind === "sandbox_widget")!;
    Object.assign(node.content, { states, title: "Changed", html: "changed", progress: undefined, state: "unknown" });
    const animation = (copy as any).stage.parameter_animation;
    Object.assign(animation, { easing: "linear", duration_intent: "brief" });
    store.save("widget", copy);
    const restored = start(store);
    assert.deepEqual(shown(restored), held);
    const content = Object.values(restored.projection.board!.nodes).find((item) => item.kind === "sandbox_widget")!.content;
    assert.deepEqual(content, { ...sandboxWidgetSamples.circuit, ...held });
    store.save("widget", copy);
    assert.deepEqual(shown(start(store, { ...external, reducedMotion: true })), { state: held.state, progress: 1 });
  }
});

test("canonical practice references fail on compilation, append and checkpoint reconciliation", () => {
  for (const field of ["anchor", "completion", "operation"]) {
    const program = events();
    const widget = program[1]!.step!.beats[0]!.stage.during_speech[0]!.node!;
    const task = {
      as: "question", prompt: "Question", availability: { kind: "after_lesson" },
      anchor: field === "anchor" ? widget.id : "widget:node:note",
      allowed_operations: field === "operation" ? [{ kind: "parameter_change", node: widget.id, parameter: "state" }] : [{ kind: "answer_entry" }],
      completion: field === "completion" ? { kind: "component_target", node: widget.id, parameter: "state", value: "open" } : { kind: "numeric_answer", answer: "1" },
    };
    const store = new MemoryStore();
    const prior = new BrowserLessonSession(structuredClone(program), store, "widget", { ...external, incremental: true });
    prior.seekStage(beats(prior)[1]!, "during_speech", 900);
    program[0]!.lesson!.tasks = [task as never];
    const refused = /not practised or graded/u;
    assert.throws(() => new BrowserLessonSession(program, new MemoryStore(), "widget"), refused, field);
    const prefix = new BrowserLessonSession(program.slice(0, 1), new MemoryStore(), "widget", { incremental: true });
    assert.throws(() => prefix.appendEvents(program.slice(1)), refused, field);
    assert.throws(() => new BrowserLessonSession(program.slice(0, 1), store, "widget", { incremental: true, deliveredProgram: program }), refused, field);
  }
});

test("an incremental restore cannot grade a numeric task retained from a different opening", () => {
  const deliveredProgram = events(), store = new MemoryStore();
  const prior = new BrowserLessonSession(structuredClone(deliveredProgram), store, "widget", { incremental: true });
  prior.seek(prior.operations.length);
  const prefix = structuredClone(deliveredProgram.slice(0, 1));
  const anchor = deliveredProgram[1]!.step!.beats[0]!.stage.during_speech[0]!.node!.id;
  prefix[0]!.lesson!.tasks = [{
    as: "answer", anchor, prompt: "How many lamps?", hints: [], availability: { kind: "after_lesson" },
    allowed_operations: [{ kind: "answer_entry" }], completion: { kind: "numeric_answer", answer: "2" },
  }];
  const restored = new BrowserLessonSession(prefix, store, "widget", { incremental: true, deliveredProgram });
  assert.throws(() => restored.submitStudentAnswer("answer", "2"), /not available/u);
  assert.equal(restored.cursor, 0);
  assert.equal(store.load("widget"), undefined);
  assert.throws(() => restored.appendEvents(deliveredProgram.slice(1)), /not practised or graded/u);
});

type SpeechCheckpoint = PlaybackCheckpoint & {
  stage: { speech_phase: Pick<PlaybackCheckpoint, "cursor" | "projection"> };
};

test("seeking a restored incremental beat keeps new variables and earlier learner changes", () => {
  const program = events(), store = new MemoryStore();
  const variable = { as: "first", initial: 1, min: 0, max: 10 };
  program[0]!.lesson!.variables = [variable];
  const options = { ...external, incremental: true };
  const session = new BrowserLessonSession(structuredClone(program), store, "widget", options);
  const beat = beats(session)[1]!;
  session.seek(session.operations.findIndex((op) => op.beat_id === beat && op.type === "phase.begin" && op.phase === "during_speech"));
  session.changeStudentVariable("first", 4, { control: "slider", input: "mouse" });
  session.advance();
  session.seekStage(beat, "during_speech", 900);
  const saved = store.load("widget") as SpeechCheckpoint;
  program[0]!.lesson!.variables.push({ ...variable, as: "later", initial: 2, wrap: true });
  for (const legacy of [false, true]) {
    if (legacy) {
      // Older checkpoints can also lack a usable phase-start board.
      Reflect.deleteProperty(saved.stage.speech_phase, "inputs");
      Reflect.deleteProperty(saved.stage.speech_phase, "projection");
    }
    store.save("widget", saved);
    const restored = new BrowserLessonSession(program.slice(0, 1), store, "widget", { ...options, deliveredProgram: program });
    assert.equal(restored.cursor, session.cursor);
    assert.equal(restored.projection.board!.variables!.later!.value, 2);
    assert.equal(restored.projection.board!.variables!.later!.wrap, true);
    restored.setVariable("later", 7);
    restored.seekStage(beat, "during_speech", 0);
    assert.equal(restored.failure, undefined);
    assert.equal(restored.projection.board!.variables!.first!.value, 4);
    assert.equal(restored.projection.board!.variables!.later!.value, 2);
    restored.seekStage(beat, "during_speech", 900);
    assert.equal(restored.failure, undefined);
    assert.equal(restored.projection.board!.variables!.later!.value, 7);
    assert.deepEqual(shown(restored), shown(session));
  }
});

test("an ahead-of-phase action history cannot skip the closing set on seek", () => {
  const store = new MemoryStore(), session = start(store);
  const beat = beats(session)[1]!;
  session.seekStage(beat, "during_speech", 900);
  const saved = store.load("widget") as SpeechCheckpoint;
  const board = saved.stage.speech_phase.projection.board!;
  const expected = board.applied_actions;
  board.applied_actions = saved.projection.board!.applied_actions;
  assert.ok(board.applied_actions.length > expected.length);
  store.save("widget", saved);
  const restored = start(store);
  restored.seekStage(beat, "during_speech", 900);
  assert.equal(restored.failure, undefined);
  assert.equal(shown(restored).state, "closed");
  assert.deepEqual(shown(restored), shown(session));
  assert.deepEqual((store.load("widget") as SpeechCheckpoint).stage.speech_phase.projection.board!.applied_actions, expected);
});

for (const fault of ["invalid projection", "missing projection", "missing speech phase", "wrong phase cursor"]) {
  test(`external narration holds and rewinds despite ${fault}`, (context) => {
    clock(context);
    const store = new MemoryStore(), session = start(store);
    const beat = beats(session)[1]!;
    session.seekStage(beat, "during_speech", 0);
    const initial = shown(session), cursor = session.cursor;
    session.seekStage(beat, "during_speech", 900);
    const held = shown(session);
    assert.ok(held.progress > 0 && held.progress < 1);
    const saved = store.load("widget") as SpeechCheckpoint;
    const phase = saved.stage.speech_phase;
    if (fault === "invalid projection") phase.projection.board!.nodes = {};
    if (fault === "missing projection") Reflect.deleteProperty(phase, "projection");
    if (fault === "missing speech phase") Reflect.deleteProperty(saved.stage, "speech_phase");
    if (fault === "wrong phase cursor") phase.cursor = saved.cursor;
    store.save("widget", saved);
    const restored = start(store);
    assert.deepEqual(shown(restored), held);
    restored.play();
    elapse(context, 600);
    assert.deepEqual(shown(restored), held);
    assert.equal(restored.stagePosition.speechOffsetMs, 900);
    restored.startNarration(beat, restored.playbackEpoch, { offsetMs: 0 });
    assert.equal(restored.failure, undefined);
    assert.equal(restored.cursor, cursor);
    assert.equal(restored.stagePosition.speechOffsetMs, 0);
    assert.deepEqual(shown(restored), initial);
    restored.pause();
  });
}

for (const fault of ["missing widget", "wrong phase cursor", "changed widget content"]) {
  test(`speech snapshot with ${fault} preserves the main checkpoint and subsequent seeks`, () => {
    const store = new MemoryStore(), session = start(store);
    const beat = beats(session)[1]!;
    session.seekStage(beat, "during_speech", 900);
    const saved = store.load("widget") as SpeechCheckpoint;
    const phase = saved.stage.speech_phase;
    const nodes = phase.projection.board!.nodes;
    const widget = Object.values(nodes).find((node) => node.kind === "sandbox_widget")!;
    if (fault === "missing widget") delete nodes[widget.id];
    if (fault === "wrong phase cursor") phase.projection.cursor = ++phase.cursor;
    if (fault === "changed widget content") Object.assign(widget.content, { html: "changed", states: null });
    store.save("widget", saved);
    const restored = start(store);
    assert.equal(restored.cursor, session.cursor);
    assert.equal(restored.stagePosition.speechOffsetMs, 900);
    assert.deepEqual(shown(restored), shown(session));
    restored.pause();
    const retained = (store.load("widget") as SpeechCheckpoint).stage.speech_phase;
    assert.equal(retained.cursor, session.operations.findIndex(op => op.beat_id === beat
      && op.type === "phase.begin" && op.phase === "during_speech") + 1);
    assert.equal(retained.projection.cursor, retained.cursor);
    assert.deepEqual(retained.projection.board!.nodes[widget.id]!.content, sandboxWidgetSamples.circuit);
    restored.seekStage(beat, "during_speech", 900);
    assert.equal(restored.failure, undefined);
    assert.deepEqual(shown(restored), shown(session));
  });
}

test("skipped widget animation leaves the narration time for the preceding emphasis", (context) => {
  clock(context);
  const lesson = sandboxWidgetLesson(sandboxWidgetSamples.circuit, "normal") as unknown as AuthoringLesson;
  lesson.steps[0]!.beats[1]!.actions.unshift({ do: "emphasize", target: "note", emphasis: "focus" });
  const program = normalizeAuthoringLesson(lesson, { lessonId: "widget", boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
  const previous = Object.getOwnPropertyDescriptor(globalThis, "matchMedia");
  Object.defineProperty(globalThis, "matchMedia", { configurable: true, value: () => ({ matches: true }) });
  context.after(() => {
    if (previous) Object.defineProperty(globalThis, "matchMedia", previous);
    else Reflect.deleteProperty(globalThis, "matchMedia");
  });
  for (const reducedMotion of [true, undefined, false]) {
    const session = new BrowserLessonSession(program, new MemoryStore(), "widget", { narrationTiming: "external", reducedMotion });
    const beat = beats(session)[1]!;
    session.seekStage(beat, "during_speech", 0);
    session.attachMediaClock(beat, session.stagePosition.seekGeneration, { read: () => ({ positionMs: 0, durationMs: 8000 }) });
    session.seekStage(beat, "during_speech", 6000);
    assert.equal(session.failure, undefined);
    if (reducedMotion === false) {
      assert.ok(shown(session).progress > 0 && shown(session).progress < 1);
    } else {
      assert.equal(session.currentOperation?.action?.op, "board.emphasize");
      session.seekStage(beat, "during_speech", 7500);
      assert.deepEqual(shown(session), { state: "closed", progress: 1 });
    }
  }
});
