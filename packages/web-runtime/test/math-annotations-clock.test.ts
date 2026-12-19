import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { normalizeAuthoringLesson, type AuthoringLesson } from "../../core/src/index.js";
import type { PlaybackCheckpoint } from "../../player-core/src/index.js";
import { BrowserLessonSession, MATH_ANNOTATION_TIMING, type PlaybackStore } from "../src/runtime.js";
import type { StudentOperationLog } from "../src/student-operations.js";
import type { StudentTaskProgressLog } from "../src/student-tasks.js";

/* Decision 0046: a mark, a link and a continued line's highlight are drawn on the stage clock (North Star M2). */

class MemoryStore implements PlaybackStore {
  values = new Map<string, PlaybackCheckpoint>();
  load(key: string): PlaybackCheckpoint | undefined { return structuredClone(this.values.get(key)); }
  save(key: string, checkpoint: PlaybackCheckpoint): void { this.values.set(key, structuredClone(checkpoint)); }
  remove(key: string): void { this.values.delete(key); }
  loadStudentOperations(): unknown { return undefined; }
  saveStudentOperations(_key: string, _log: StudentOperationLog): void {}
  removeStudentOperations(): void {}
  loadStudentTaskProgress(): unknown { return undefined; }
  saveStudentTaskProgress(_key: string, _log: StudentTaskProgressLog): void {}
  removeStudentTaskProgress(): void {}
}

const math = (as: string, latex: string, extra: Record<string, unknown> = {}) => ({
  do: "write", as, kind: "math", role: "derivation", content: { latex }, when: "after_speech",
  place: as === "a" ? { relation: "new_region", region_role: "work" } : { relation: "below", anchor: "a" }, ...extra,
});

function lesson(): AuthoringLesson {
  return {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Logs", goals: ["Look"] },
    steps: [{ key: "s", purpose: "Look", beats: [
      { key: "b1", say: "First.", actions: [math("a", "mn = \\log_2 3 \\cdot \\log_3 4")] },
      { key: "b2", say: "Then.", actions: [
        math("b", "mn = \\frac{\\lg 3}{\\lg 2} \\cdot \\frac{\\lg 4}{\\lg 3}", { continues: "a" }),
        { do: "mark", target: { node: "b", text: "\\lg 3", nth: 2 }, style: "loop", when: "after_speech" },
        { do: "link", from: { node: "a", text: "\\log_2 3" }, to: { node: "b", text: "\\lg 2" }, when: "after_speech" },
      ] },
      { key: "b3", say: "Done.", actions: [{ do: "emphasize", target: "b", emphasis: "focus" }] },
    ] }],
    close: { summary: "Done.", focus: ["b"] },
  } as unknown as AuthoringLesson;
}
const events = () => normalizeAuthoringLesson(lesson(), { lessonId: "marks", boardId: "board", baseRevision: 0, regionIntent: "new_topic" });

function tickElapsed(context: TestContext, duration: number): void {
  for (let elapsed = 0; elapsed < duration; elapsed += 16) context.mock.timers.tick(16);
}

/** Advances by hand to just before the first operation with this op. */
function toBefore(session: BrowserLessonSession, op: string): void {
  for (;;) {
    const next = session.operations[session.cursor];
    assert.ok(next, `${op} is reached`);
    if (next.type === "action.apply" && next.action?.op === op) return;
    session.advance();
  }
}

const markOf = (session: BrowserLessonSession) => Object.values(session.projection.board!.nodes).flatMap((node) => (node.marks as Array<Record<string, unknown>> | undefined) ?? [])[0];

test("a mark is drawn over its slot on the stage clock: paused it stands, reloaded it is where it was, then drawn whole", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const store = new MemoryStore();
  const session = new BrowserLessonSession(events(), store, "marks", { reducedMotion: false });
  toBefore(session, "math.mark");
  session.play();
  // The play applies the mark at once: the slot starts now.
  assert.equal(session.currentOperation?.action?.op, "math.mark");
  assert.equal(markOf(session)!.progress, 0);
  tickElapsed(context, MATH_ANNOTATION_TIMING.markMs / 2);
  const half = session.mathAnnotationProgress()!.progress;
  assert.ok(half > 0.4 && half < 0.6, `about half drawn: ${half}`);
  assert.equal(markOf(session)!.progress, half, "the host draws the projection's progress");
  session.pause();
  tickElapsed(context, 2_000);
  assert.equal(session.mathAnnotationProgress()!.progress, half, "paused, it stands");

  // Reloaded from the checkpoint: the slot's remaining wait is the clock's, so the mark is where it was.
  const restored = new BrowserLessonSession(events(), store, "marks", { reducedMotion: false });
  assert.equal(restored.currentOperation?.action?.op, "math.mark");
  assert.ok(Math.abs(restored.mathAnnotationProgress()!.progress - half) < 0.03, `restored part way: ${restored.mathAnnotationProgress()!.progress} vs ${half}`);
  restored.play();
  tickElapsed(context, MATH_ANNOTATION_TIMING.markMs);
  assert.equal("progress" in (markOf(restored) ?? {}), false, "drawn whole: no progress on the board");
});

test("the link and the continued line's highlight are drawn the same way; the highlight starts after the write-in", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const session = new BrowserLessonSession(events(), new MemoryStore(), "links", { reducedMotion: false });
  toBefore(session, "board.create");
  session.advance();
  toBefore(session, "board.create");
  session.play();
  const created = session.currentOperation!.action!;
  assert.equal(typeof created.node!.continues, "string");
  tickElapsed(context, MATH_ANNOTATION_TIMING.writeInMs - 40);
  assert.equal(session.mathAnnotationProgress()!.progress, 0, "nothing highlighted while the line is written");
  assert.equal(session.projection.board!.nodes[created.node!.id]!.continues_progress, 0);
  tickElapsed(context, 40 + MATH_ANNOTATION_TIMING.highlightMs / 2);
  const half = session.mathAnnotationProgress()!.progress;
  assert.ok(half > 0.4 && half < 0.6, `about half: ${half}`);
  const linked = new BrowserLessonSession(events(), new MemoryStore(), "links-2", { reducedMotion: false });
  toBefore(linked, "math.link");
  linked.play();
  tickElapsed(context, MATH_ANNOTATION_TIMING.linkMs / 4);
  const link = Object.values(linked.projection.board!.nodes).flatMap((node) => (node.links as Array<Record<string, unknown>> | undefined) ?? [])[0]!;
  assert.ok((link.progress as number) > 0.15 && (link.progress as number) < 0.35, `a quarter: ${link.progress}`);
});

test("a seek into the Beat lands each drawing as the clock has it there: a finished one whole, the one under way part drawn", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  // Played straight through from the start, where does the mark start in its phase?
  const straight = new BrowserLessonSession(events(), new MemoryStore(), "straight", { reducedMotion: false });
  straight.play();
  for (let waited = 0; straight.currentOperation?.action?.op !== "math.mark" && waited < 60_000; waited += 16) context.mock.timers.tick(16);
  assert.equal(straight.currentOperation?.action?.op, "math.mark");
  const { beatId, phase, phaseMs: markStart } = straight.stagePosition;
  straight.pause();
  const session = new BrowserLessonSession(events(), new MemoryStore(), "seek", { reducedMotion: false });
  session.seekStage(beatId!, phase!, markStart + MATH_ANNOTATION_TIMING.markMs / 2);
  assert.equal(session.currentOperation?.action?.op, "math.mark");
  const sought = session.mathAnnotationProgress()!.progress;
  assert.ok(Math.abs(sought - 0.5) < 0.05, `half drawn after the seek: ${sought}`);
  session.seekStage(beatId!, phase!, markStart + MATH_ANNOTATION_TIMING.markMs + MATH_ANNOTATION_TIMING.holdMs + 50);
  assert.notEqual(session.currentOperation?.action?.op, "math.mark", "past the mark's slot");
  assert.equal("progress" in (markOf(session) ?? {}), false, "the finished mark is whole");
});

test("with reduced motion every drawing is whole at once", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const session = new BrowserLessonSession(events(), new MemoryStore(), "reduced", { reducedMotion: true });
  toBefore(session, "math.mark");
  session.play();
  assert.equal(session.mathAnnotationProgress()!.progress, 1);
  assert.equal("progress" in (markOf(session) ?? {}), false);
});

test("external narration (as Learn plays): a mark during the speech, paused part way and resumed with a late clip, stands until the clip starts and goes on from there", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const during: AuthoringLesson = {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Logs", goals: ["Look"] },
    steps: [{ key: "s", purpose: "Look", beats: [
      { key: "b1", say: "First.", actions: [math("a", "mn = \\log_2 3 \\cdot \\log_3 4")] },
      { key: "b2", say: "Look at the base two logarithm of three, here, and keep it in mind for the next line.", actions: [
        { do: "mark", target: { node: "a", text: "\\log_2 3" }, style: "loop" }] },
      { key: "b3", say: "Done.", actions: [{ do: "emphasize", target: "a", emphasis: "focus" }] },
    ] }],
    close: { summary: "Done.", focus: ["a"] },
  } as unknown as AuthoringLesson;
  const duringEvents = () => normalizeAuthoringLesson(during, { lessonId: "during", boardId: "board", baseRevision: 0, regionIntent: "new_topic" });
  const external = { narrationTiming: "external" as const, reducedMotion: false };
  const store = new MemoryStore();
  const session = new BrowserLessonSession(duringEvents(), store, "during", external);
  // To the speech phase of b2, the clip started.
  for (;;) {
    const next = session.operations[session.cursor];
    if (next?.type === "phase.begin" && session.operations[session.cursor + 1]?.action?.op === "math.mark") break;
    session.advance();
  }
  const beatId = session.operations[session.cursor]!.beat_id!;
  session.play();
  session.startNarration(beatId, session.playbackEpoch, { generation: session.stagePosition.seekGeneration, offsetMs: 0 });
  for (let waited = 0; session.currentOperation?.action?.op !== "math.mark" && waited < 10_000; waited += 16) context.mock.timers.tick(16);
  assert.equal(session.currentOperation?.action?.op, "math.mark");
  tickElapsed(context, MATH_ANNOTATION_TIMING.markMs / 2);
  session.pause();
  const paused = session.mathAnnotationProgress()!.progress;
  assert.ok(paused > 0.3 && paused < 0.7, `part way: ${paused}`);

  // Resumed, the clip not yet started: the mark stands where it was (never whole, then drawn again).
  session.play();
  for (const wait of [16, 200, 800]) {
    tickElapsed(context, wait);
    assert.ok(Math.abs(markOf(session)!.progress as number - paused) < 0.02, `held while waiting for the clip: ${markOf(session)!.progress}`);
  }
  session.startNarration(beatId, session.playbackEpoch, { generation: session.stagePosition.seekGeneration, offsetMs: session.stagePosition.speechOffsetMs });
  tickElapsed(context, 100);
  const after = session.mathAnnotationProgress()!.progress;
  assert.ok(after > paused && after < paused + 0.3, `goes on from where it stood: ${paused} -> ${after}`);

  // Reloaded while paused part way: restored there.
  session.pause();
  const before = session.mathAnnotationProgress()!.progress;
  const restored = new BrowserLessonSession(duringEvents(), store, "during", external);
  assert.ok(Math.abs(restored.mathAnnotationProgress()!.progress - before) < 0.03, `restored: ${restored.mathAnnotationProgress()!.progress} vs ${before}`);
});

test("a Beat that only marks and links names the cards they are on: from its start, after a seek into it and restored", () => {
  const annotating = (): AuthoringLesson => ({
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Logs", goals: ["Look"] },
    steps: [{ key: "s", purpose: "Look", beats: [
      { key: "b1", say: "First.", actions: [math("a", "mn = \\log_2 3 \\cdot \\log_3 4"), math("b", "mn = \\frac{\\lg 3}{\\lg 2} \\cdot \\frac{\\lg 4}{\\lg 3}")] },
      { key: "b2", say: "Look at these.", actions: [
        { do: "mark", target: { node: "b", text: "\\lg 3", nth: 2 }, style: "loop", when: "after_speech" },
        { do: "link", from: { node: "a", text: "\\log_2 3" }, to: { node: "b", text: "\\lg 2" }, when: "after_speech" },
      ] },
    ] }],
    close: { summary: "Done.", focus: ["b"] },
  } as unknown as AuthoringLesson);
  const lessonEvents = normalizeAuthoringLesson(annotating(), { lessonId: "annotating", boardId: "board", baseRevision: 0, regionIntent: "new_topic" });
  const store = new MemoryStore();
  const session = new BrowserLessonSession(lessonEvents, store, "annotating", { reducedMotion: false });
  const [b1, b2] = session.outline[0]!.beats;
  const ids = (list: string[]) => list.map((id) => id.split(":").pop()).sort();
  assert.deepEqual(ids(b1!.focus_targets), ["a", "b"]);
  assert.deepEqual(ids(b2!.focus_targets), ["a", "b"]);
  // At the Beat's start, before either drawing: the camera hint already names both cards.
  session.seekToBeat(b2!.id, "start");
  assert.deepEqual(ids(session.attentionTargets), ["a", "b"]);
  toBefore(session, "math.mark");
  assert.equal(session.stagePosition.beatId, b2!.id);
  assert.equal(markOf(session), undefined, "nothing drawn yet");
  assert.deepEqual(ids(session.compositionTargets), ["a", "b"]);
  // Restored there from the saved progress (a reload), and viewed at its end.
  const restored = new BrowserLessonSession(lessonEvents, store, "annotating", { reducedMotion: false });
  assert.equal(restored.stagePosition.beatId, b2!.id);
  assert.deepEqual(ids(restored.compositionTargets), ["a", "b"]);
  session.seekToBeat(b2!.id, "end");
  assert.deepEqual(ids(session.attentionTargets), ["a", "b"]);
});
