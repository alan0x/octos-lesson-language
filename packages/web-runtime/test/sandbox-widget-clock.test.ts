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
