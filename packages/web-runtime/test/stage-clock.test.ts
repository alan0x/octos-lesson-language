import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { normalizeAuthoringLesson, type AuthoringLesson, type ComponentCardState } from "../../core/src/index.js";
import type { PlaybackCheckpoint } from "../../player-core/src/index.js";
import { BrowserLessonSession, parseCanonicalJsonl, type PlaybackStore } from "../src/runtime.js";
import type { StudentOperationLog } from "../src/student-operations.js";
import type { StudentTaskProgressLog } from "../src/student-tasks.js";

/* North Star M2: the stage clock, a seek inside a Beat, and narration that starts again part way. */

class MemoryStore implements PlaybackStore {
  values = new Map<string, PlaybackCheckpoint>();
  studentOperations = new Map<string, StudentOperationLog>();
  studentTaskProgress = new Map<string, StudentTaskProgressLog>();
  saves = 0;
  load(key: string): PlaybackCheckpoint | undefined { return structuredClone(this.values.get(key)); }
  save(key: string, checkpoint: PlaybackCheckpoint): void { this.saves += 1; this.values.set(key, structuredClone(checkpoint)); }
  remove(key: string): void { this.values.delete(key); }
  loadStudentOperations(key: string): unknown { return structuredClone(this.studentOperations.get(key)); }
  saveStudentOperations(key: string, log: StudentOperationLog): void { this.studentOperations.set(key, structuredClone(log)); }
  removeStudentOperations(key: string): void { this.studentOperations.delete(key); }
  loadStudentTaskProgress(key: string): unknown { return structuredClone(this.studentTaskProgress.get(key)); }
  saveStudentTaskProgress(key: string, log: StudentTaskProgressLog): void { this.studentTaskProgress.set(key, structuredClone(log)); }
  removeStudentTaskProgress(key: string): void { this.studentTaskProgress.delete(key); }
}

const place = { relation: "new_region" };
const fruit = {
  component: "shared/bar_chart@1",
  args: {
    title: "Fruit", value_label: "Children", shown: 3,
    rows: [{ label: "apples", value: 6 }, { label: "bananas", value: 9 }, { label: "grapes", value: 4 }],
  },
};

/** A card, then a Beat whose speech sets its first bar to 10 (normal: 3.2 s), then a closing Beat. */
function setLesson(): AuthoringLesson {
  return {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Stage clock", goals: ["Look"] },
    steps: [{ key: "s", purpose: "Look", beats: [
      { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content: fruit, place }] },
      { key: "grow", say: "Watch the apples grow.", actions: [
        { do: "emphasize", target: "card", emphasis: "focus" },
        { do: "set", target: "card.rows.r1.value", value: 10, easing: "linear", duration_intent: "normal" },
      ] },
      { key: "after", say: "That is all.", actions: [{ do: "emphasize", target: "card", emphasis: "focus" }] },
    ] }],
    close: { summary: "Done.", focus: ["card"] },
  } as unknown as AuthoringLesson;
}
const setEvents = () => normalizeAuthoringLesson(setLesson(), { lessonId: "stage", boardId: "b", baseRevision: 0, regionIntent: "new_topic" });

const card = (session: BrowserLessonSession) => {
  const board = session.projection.board!;
  const id = Object.keys(board.nodes).find((key) => board.nodes[key]!.kind === "component")!;
  return { id, content: board.nodes[id]!.content as unknown as ComponentCardState };
};
const apples = (session: BrowserLessonSession) => (card(session).content.args.rows as Array<{ value: number }>)[0]!.value;

function tickElapsed(context: TestContext, duration: number): void {
  for (let elapsed = 0; elapsed < duration; elapsed += 16) context.mock.timers.tick(16);
}

/** Advances by hand into the Beat's speech phase, to just before its set. */
function toBeforeSet(session: BrowserLessonSession): string {
  for (;;) {
    const next = session.operations[session.cursor];
    assert.ok(next, "the set is reached");
    if (next.type === "action.apply" && next.action?.op === "lesson.parameter.set") break;
    session.advance();
  }
  const beatId = session.stagePosition.beatId!;
  assert.equal(session.stagePosition.phase, "during_speech");
  return beatId;
}

const external = { narrationTiming: "external" as const, reducedMotion: false };

/** The same lesson played straight through by hand, the learner's touch made at the same point. */
function straightBoard(): unknown {
  const session = new BrowserLessonSession(setEvents(), new MemoryStore(), "straight", external);
  toBeforeSet(session);
  session.changeStudentParameter(card(session).id, "rows.r1.value", 2, "touch");
  while (session.projection.status !== "completed") session.advance();
  return session.projection.board;
}

test("must-have (owner, 2026-12-17): paused part way through a learner-modified set, reloaded, resumed with delayed audio, sought back in the Beat", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const store = new MemoryStore();
  const session = new BrowserLessonSession(setEvents(), store, "stage", external);
  const beatId = toBeforeSet(session);
  const { id } = card(session);

  // The learner changes the bar before the lesson's set: the set starts from the learner's value.
  const touch = session.changeStudentParameter(id, "rows.r1.value", 2, "touch");
  assert.deepEqual([touch?.before, touch?.after], [{ value: 6 }, { value: 2 }]);
  session.play();
  const generation = session.stagePosition.seekGeneration;
  session.startNarration(beatId, session.playbackEpoch, { generation, offsetMs: 0 });
  assert.equal(apples(session), 2, "the set starts from the learner's value");
  // The highlight's slot (estimated ordinary delay) then the set's 3.2 s, linear: pause at its middle.
  const setStartsAt = (() => { let waited = 0; while (!session.lockedComponentCards.length && waited < 5_000) { tickElapsed(context, 16); waited += 16; } return waited; })();
  assert.ok(session.lockedComponentCards.includes(id), `the set plays (after ${setStartsAt} ms)`);
  tickElapsed(context, 1_600);
  session.pause();
  const midValue = apples(session);
  assert.ok(midValue > 4.5 && midValue < 7.5, `paused part way: ${midValue}`);
  const pausedAt = session.stagePosition.phaseMs;
  assert.ok(pausedAt >= 1_600, `phase time ${pausedAt}`);
  assert.equal(store.values.get("stage")!.projection.board!.nodes[id]!.content && ((store.values.get("stage")!.projection.board!.nodes[id]!.content as unknown as ComponentCardState).args.rows as Array<{ value: number }>)[0]!.value, 10, "the canonical checkpoint still holds where the set ends");

  // Reload from the checkpoint: the set is shown where it was paused, not at its end.
  const restored = new BrowserLessonSession(setEvents(), store, "stage", external);
  assert.equal(restored.failure, undefined);
  assert.ok(Math.abs(apples(restored) - midValue) < 0.05, `restored part way: ${apples(restored)} vs ${midValue}`);
  assert.equal(restored.stagePosition.beatId, beatId);
  assert.ok(Math.abs(restored.stagePosition.phaseMs - pausedAt) < 1, "the phase time is restored");
  assert.ok(Math.abs(restored.stagePosition.speechOffsetMs - pausedAt) < 1, "the clip is asked for from where it was paused");
  assert.equal(restored.studentOperations.length, 1, "the learner's earlier change is kept, and nothing is logged by the reload");

  // Resume: audio starts late. Nothing moves until it does.
  restored.play();
  tickElapsed(context, 1_000);
  assert.ok(Math.abs(apples(restored) - midValue) < 0.05, "held while the clip has not started");
  const restoredGeneration = restored.stagePosition.seekGeneration;
  restored.startNarration(beatId, restored.playbackEpoch, { generation: restoredGeneration, offsetMs: restored.stagePosition.speechOffsetMs });
  tickElapsed(context, 400);
  assert.ok(apples(restored) > midValue + 0.3, `goes on once the clip starts: ${apples(restored)}`);

  // Seek back within the same Beat: the phase from its start. The learner's change is kept in its place, after the
  // highlight, where it was made: at the phase's start the bar is as the phase began.
  restored.seekStage(beatId, "during_speech", 0);
  assert.equal(restored.failure, undefined);
  assert.equal(apples(restored), 6, "the bar as the phase began");
  assert.equal(restored.stagePosition.seekGeneration, restoredGeneration + 1);
  assert.equal(restored.stagePosition.playing, false);

  // The earlier playback request's callbacks are refused: nothing starts or ends with them.
  restored.play();
  restored.startNarration(beatId, restored.playbackEpoch, { generation: restoredGeneration, offsetMs: 0 });
  restored.completeNarration(beatId, restored.playbackEpoch, restoredGeneration);
  tickElapsed(context, 1_000);
  assert.equal(apples(restored), 6, "a stale start does not play the phase");
  assert.equal(restored.stagePosition.phaseMs, 0);
  assert.equal(restored.stagePosition.speechDone, false, "a stale completion does not end the narration");

  // The new request plays the phase again to its end, and the lesson goes on.
  const current = restored.stagePosition.seekGeneration;
  restored.startNarration(beatId, restored.playbackEpoch, { generation: current, offsetMs: 0 });
  while (!restored.lockedComponentCards.length) tickElapsed(context, 16);
  assert.ok(Math.abs(apples(restored) - 2) < 0.1, `at the learner's point the bar is theirs, and the set starts from it: ${apples(restored)}`);
  tickElapsed(context, 6_000);
  assert.equal(apples(restored), 10);
  restored.completeNarration(beatId, restored.playbackEpoch, current);
  tickElapsed(context, 2_000);
  assert.notEqual(restored.stagePosition.beatId, beatId, "past the Beat");
  restored.pause();
  while (restored.projection.status !== "completed") restored.advance();
  assert.deepEqual(restored.projection.board, straightBoard(), "the final board as a straight play has it");

  // Learner history: one change, its `before` as it was made, none added by reload, resume or seek.
  const log = restored.studentOperations;
  assert.equal(log.length, 1);
  assert.deepEqual([log[0]!.kind, (log[0] as { before: unknown }).before, (log[0] as { after: unknown }).after], ["parameter_change", { value: 6 }, { value: 2 }]);
});

test("after a reload part way through a set, a paused touch shows the set done first (decision 0032): its before is where the set ends", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const store = new MemoryStore();
  const session = new BrowserLessonSession(setEvents(), store, "touch", external);
  const beatId = toBeforeSet(session);
  session.play();
  session.startNarration(beatId, session.playbackEpoch, { generation: session.stagePosition.seekGeneration, offsetMs: 0 });
  while (!session.lockedComponentCards.length) tickElapsed(context, 16);
  tickElapsed(context, 1_600);
  session.pause();
  const restored = new BrowserLessonSession(setEvents(), store, "touch", external);
  assert.ok(apples(restored) > 6 && apples(restored) < 10);
  assert.deepEqual(restored.lockedComponentCards, [], "paused, the controls are free");
  const operation = restored.changeStudentParameter(card(restored).id, "rows.r1.value", 7, "touch");
  assert.deepEqual([operation?.before, operation?.after], [{ value: 10 }, { value: 7 }]);
});

test("a checkpoint saved before the stage clock restores as before: a set part way is shown done", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const store = new MemoryStore();
  const session = new BrowserLessonSession(setEvents(), store, "old", external);
  const beatId = toBeforeSet(session);
  session.play();
  session.startNarration(beatId, session.playbackEpoch, { offsetMs: 0 });
  while (!session.lockedComponentCards.length) tickElapsed(context, 16);
  tickElapsed(context, 1_600);
  session.pause();
  const saved = store.values.get("old")! as PlaybackCheckpoint & { stage?: unknown };
  delete saved.stage;
  store.values.set("old", saved);
  const restored = new BrowserLessonSession(setEvents(), store, "old", external);
  assert.equal(restored.failure, undefined);
  assert.equal(apples(restored), 10);
  assert.equal(restored.stagePosition.phaseMs, 0);
});

test("a saved set that is not the operation just applied is left out", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const store = new MemoryStore();
  const session = new BrowserLessonSession(setEvents(), store, "mismatch", external);
  const beatId = toBeforeSet(session);
  session.play();
  session.startNarration(beatId, session.playbackEpoch, { offsetMs: 0 });
  while (!session.lockedComponentCards.length) tickElapsed(context, 16);
  tickElapsed(context, 1_600);
  session.pause();
  const saved = store.values.get("mismatch")! as PlaybackCheckpoint & { stage: { parameter_animation: { action_id: string } } };
  saved.stage.parameter_animation.action_id = "another";
  store.values.set("mismatch", saved);
  const restored = new BrowserLessonSession(setEvents(), store, "mismatch", external);
  assert.equal(restored.failure, undefined);
  assert.equal(apples(restored), 10);
});

test("a clip that cannot start part way (native, LiveKit) starts the speech phase again with it, the learner's change kept", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const session = new BrowserLessonSession(setEvents(), new MemoryStore(), "native", external);
  const beatId = toBeforeSet(session);
  session.changeStudentParameter(card(session).id, "rows.r1.value", 2, "touch");
  session.play();
  session.startNarration(beatId, session.playbackEpoch, { generation: session.stagePosition.seekGeneration, offsetMs: 0 });
  while (!session.lockedComponentCards.length) tickElapsed(context, 16);
  tickElapsed(context, 1_600);
  session.pause();
  assert.ok(session.stagePosition.speechOffsetMs >= 1_600);
  const generation = session.stagePosition.seekGeneration;
  session.play();
  session.startNarration(beatId, session.playbackEpoch, { generation, offsetMs: 0 });
  assert.equal(apples(session), 6, "rewound with the clip to the phase's start");
  assert.ok(session.stagePosition.phaseMs < 1);
  assert.equal(session.studentOperations.length, 1, "no change logged by the rewind");
  while (!session.lockedComponentCards.length) tickElapsed(context, 16);
  assert.ok(Math.abs(apples(session) - 2) < 0.1, `the set starts again from the learner's value: ${apples(session)}`);
  tickElapsed(context, 6_000);
  assert.equal(apples(session), 10, "the set plays in full again");
});

test("a host that passes no offset or generation goes on from where the stage stands (Teach pages)", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const session = new BrowserLessonSession(setEvents(), new MemoryStore(), "teach", external);
  const beatId = toBeforeSet(session);
  session.play();
  session.startNarration(beatId);
  while (!session.lockedComponentCards.length) tickElapsed(context, 16);
  tickElapsed(context, 1_600);
  session.pause();
  const mid = apples(session);
  session.play();
  tickElapsed(context, 500);
  assert.equal(apples(session), mid, "held until the clip starts again");
  session.startNarration(beatId);
  tickElapsed(context, 200);
  assert.ok(apples(session) > mid, "goes on, no rewind");
});

test("no clip will start (audio off or failed while resuming): its completion lets the stage go on from where it is", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const session = new BrowserLessonSession(setEvents(), new MemoryStore(), "failed", external);
  const beatId = toBeforeSet(session);
  session.play();
  session.startNarration(beatId);
  while (!session.lockedComponentCards.length) tickElapsed(context, 16);
  tickElapsed(context, 1_600);
  session.pause();
  const mid = apples(session);
  session.play();
  session.completeNarration(beatId, session.playbackEpoch, session.stagePosition.seekGeneration);
  tickElapsed(context, 4_000);
  assert.ok(apples(session) > mid);
  assert.equal(apples(session), 10, "the set plays to its end; the voice's end does not cut it short");
});

test("a repeated start while a lesson's set plays leaves it to finish (it used to advance and cut it short)", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const session = new BrowserLessonSession(setEvents(), new MemoryStore(), "repeat", external);
  const beatId = toBeforeSet(session);
  session.play();
  session.startNarration(beatId);
  while (!session.lockedComponentCards.length) tickElapsed(context, 16);
  tickElapsed(context, 800);
  const cursor = session.cursor;
  session.startNarration(beatId);
  assert.equal(session.cursor, cursor, "no advance");
  assert.ok(session.lockedComponentCards.length, "still playing");
  assert.ok(apples(session) < 10);
});

test("seekStage lays the phase out with one save, and does not call a host's replaced advance", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const store = new MemoryStore();
  const session = new BrowserLessonSession(setEvents(), store, "quiet", external);
  const beatId = toBeforeSet(session);
  const original = session.advance.bind(session);
  let hostAdvances = 0;
  session.advance = () => { hostAdvances += 1; return original(); };
  const saves = store.saves;
  session.seekStage(beatId, "during_speech", 2_000);
  assert.equal(store.saves - saves, 1, "one save for the seek");
  assert.equal(hostAdvances, 0, "the host's advance (Learn's topic stop) is not called by the layout");
  assert.ok(apples(session) > 6 && apples(session) < 10, `the set part way at 2 s: ${apples(session)}`);
  assert.equal(session.stagePosition.phaseMs, 2_000);
  // Playing on goes through the host's advance, as ticks always have.
  session.play();
  session.startNarration(beatId, session.playbackEpoch, { generation: session.stagePosition.seekGeneration, offsetMs: 2_000 });
  session.completeNarration(beatId, session.playbackEpoch, session.stagePosition.seekGeneration);
  tickElapsed(context, 6_000);
  assert.ok(hostAdvances > 0);
});

test("while a clip drives the stage, a stall holds it, and the phase's time is the clip's", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const session = new BrowserLessonSession(setEvents(), new MemoryStore(), "media", external);
  const beatId = toBeforeSet(session);
  let position = 0;
  const clock = { read: () => ({ positionMs: position, durationMs: 8_000 }) };
  session.play();
  const generation = session.stagePosition.seekGeneration;
  session.attachMediaClock(beatId, generation, clock);
  session.startNarration(beatId, session.playbackEpoch, { generation, offsetMs: 0 });
  assert.equal(session.stagePosition.timing, "media");
  for (let index = 0; index < 60; index += 1) { position += 16; context.mock.timers.tick(16); }
  const at = session.stagePosition.phaseMs;
  assert.ok(Math.abs(at - 960) < 20, `phase time follows the clip: ${at}`);
  const cursor = session.cursor;
  const value = apples(session);
  tickElapsed(context, 3_000); // the clip stalls: its position does not move
  assert.ok(Math.abs(session.stagePosition.phaseMs - at) < 1, "a stalled clip holds the stage's time");
  assert.equal(session.cursor, cursor);
  assert.equal(apples(session), value);
  // A clock of an earlier request is ignored.
  session.attachMediaClock(beatId, generation - 1, { read: () => ({ positionMs: 99_999, durationMs: 99_999 }) });
  assert.ok(Math.abs(session.stagePosition.phaseMs - at) < 1);
});

/** A host playing the lesson from its start: each Beat's clip starts late, its clock attached first. */
function liveHost(context: TestContext, session: BrowserLessonSession, clipMs: (beatId: string) => number | undefined) {
  let position = 0;
  let clip: { beatId: string; generation: number; length?: number; started: boolean; delay: number } | undefined;
  session.play();
  return (until: () => boolean, limit = 60_000): number => {
    let waited = 0;
    while (!until() && waited < limit) {
      const stage = session.stagePosition;
      if (stage.beatId && !stage.speechDone && (!clip || clip.beatId !== stage.beatId || clip.generation !== stage.seekGeneration)) {
        clip = { beatId: stage.beatId, generation: stage.seekGeneration, length: clipMs(stage.beatId), started: false, delay: 300 };
        position = 0;
      }
      const next = session.operations[session.cursor];
      if (clip && !clip.started && next?.type === "phase.begin" && next.phase === "during_speech") {
        clip.delay -= 16;
        if (clip.delay <= 0) {
          clip.started = true;
          const length = clip.length;
          if (length) session.attachMediaClock(clip.beatId, clip.generation, { read: () => ({ positionMs: Math.min(position, length), durationMs: length }) });
          session.startNarration(clip.beatId, session.playbackEpoch, { generation: clip.generation, offsetMs: 0 });
        }
      } else if (clip?.started) {
        position += 16;
        if (position >= (clip.length ?? 2_000) && !session.stagePosition.speechDone) session.completeNarration(clip.beatId, session.playbackEpoch, clip.generation);
      }
      context.mock.timers.tick(16);
      waited += 16;
    }
    return waited;
  };
}

test("over a long clip, ordinary actions spread out in live play; a set keeps its own length; a short clip compresses nothing", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const measure = (clipMs?: number) => {
    const session = new BrowserLessonSession(setEvents(), new MemoryStore(), `spread-${clipMs}`, external);
    let growBeat: string | undefined;
    const clip = (beatId: string) => {
      const isGrow = session.operations.some((operation) => operation.beat_id === beatId && operation.action?.op === "lesson.parameter.set");
      if (isGrow) growBeat = beatId;
      return isGrow ? clipMs : 1_000;
    };
    const live = liveHost(context, session, clip);
    live(() => session.stagePosition.beatId === growBeat && session.stagePosition.phase === "during_speech");
    const begun = live(() => session.lockedComponentCards.length > 0);
    const length = live(() => session.lockedComponentCards.length === 0);
    return { begun, length };
  };
  const plain = measure();
  const long = measure(20_000);
  assert.ok(long.begun > plain.begun * 3, `ordinary actions spread: ${plain.begun} -> ${long.begun}`);
  assert.ok(Math.abs(long.length - plain.length) < 100, `the set keeps its length: ${plain.length} vs ${long.length}`);
  const short = measure(300);
  assert.ok(Math.abs(short.begun - plain.begun) < 50, `a short clip compresses nothing: ${short.begun} vs ${plain.begun}`);
});

test("paused after the speech phase's last action while the clip still speaks: resume holds for the clip; offset 0 rewinds, a seek-capable clip goes on", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  for (const native of [true, false]) {
    const session = new BrowserLessonSession(setEvents(), new MemoryStore(), `tail-${native}`, external);
    const beatId = toBeforeSet(session);
    session.seekStage(beatId, "during_speech", 0);
    session.play();
    const generation = session.stagePosition.seekGeneration;
    session.startNarration(beatId, session.playbackEpoch, { generation, offsetMs: 0 });
    // The set ends; the phase ends; the clip (12 s) is still speaking: the stage waits at narration.end.
    tickElapsed(context, 8_000);
    assert.equal(session.operations[session.cursor]?.type, "narration.end");
    assert.equal(apples(session), 10);
    session.pause();
    const offset = session.stagePosition.speechOffsetMs;
    assert.ok(offset > 7_000, `the clip is asked for from where it was: ${offset}`);
    session.play();
    tickElapsed(context, 500);
    assert.equal(session.operations[session.cursor]?.type, "narration.end", "held for the clip");
    session.startNarration(beatId, session.playbackEpoch, { generation, offsetMs: native ? 0 : offset });
    if (native) {
      assert.equal(apples(session), 6, "rewound with the clip to the phase's start");
      tickElapsed(context, 8_000);
      assert.equal(apples(session), 10, "and plays it again");
    } else {
      assert.equal(apples(session), 10, "a clip that started where asked goes on: nothing rewinds");
      assert.equal(session.operations[session.cursor]?.type, "narration.end");
    }
    session.completeNarration(beatId, session.playbackEpoch, generation);
    tickElapsed(context, 2_000);
    assert.notEqual(session.stagePosition.beatId, beatId, "the lesson goes on after the clip ends");
  }
});

test("a clip that ends before its set, its clock keeping its last position, does not freeze the stage", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const session = new BrowserLessonSession(setEvents(), new MemoryStore(), "overrun", external);
  const beatId = toBeforeSet(session);
  session.play();
  const generation = session.stagePosition.seekGeneration;
  let position = 0;
  // An Android media element: at its end it keeps reading its duration.
  session.attachMediaClock(beatId, generation, { read: () => ({ positionMs: Math.min(position, 1_000), durationMs: 1_000 }) });
  session.startNarration(beatId, session.playbackEpoch, { generation, offsetMs: 0 });
  for (let index = 0; index < 70; index += 1) { position += 16; context.mock.timers.tick(16); }
  const atEnd = apples(session);
  assert.ok(atEnd > 2 && atEnd < 10, `the set is on its way as the clip ends: ${atEnd}`);
  tickElapsed(context, 500); // no completion yet: the clip at its end no longer drives the stage
  assert.ok(apples(session) > atEnd, "the set goes on after the voice has ended");
  session.completeNarration(beatId, session.playbackEpoch, generation);
  tickElapsed(context, 4_000);
  assert.equal(apples(session), 10, "the set plays its full length");
  assert.notEqual(session.stagePosition.beatId, beatId, "past narration.end");
});

test("seekStage to another Beat saves once", () => {
  const store = new MemoryStore();
  const session = new BrowserLessonSession(setEvents(), store, "other-beat", external);
  const beatId = toBeforeSet(session);
  const first = session.outline.flatMap((step) => step.beats).find((beat) => beat.id !== beatId)!;
  const saves = store.saves;
  session.seekStage(first.id, "during_speech", 0);
  assert.equal(store.saves - saves, 1);
  assert.equal(session.stagePosition.beatId, first.id);
  assert.equal(session.stagePosition.phase, "during_speech");
});

test("while the clip plays, speechOffsetMs is where it is now (a clip started again mid-play starts there)", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const session = new BrowserLessonSession(setEvents(), new MemoryStore(), "live-offset", external);
  const beatId = toBeforeSet(session);
  session.seekStage(beatId, "during_speech", 0);
  session.play();
  session.startNarration(beatId, session.playbackEpoch, { generation: session.stagePosition.seekGeneration, offsetMs: 0 });
  tickElapsed(context, 1_000);
  const offset = session.stagePosition.speechOffsetMs;
  assert.ok(offset >= 990 && offset <= 1_020, `live: ${offset}`);
  session.pause();
  assert.ok(Math.abs(session.stagePosition.speechOffsetMs - offset) < 20, "frozen at the pause");
});

const unitCircleEvents = parseCanonicalJsonl(await readFile(resolve(process.cwd(), "examples/unit-circle-sine/lesson.canonical.jsonl"), "utf8"));

test("a learner's drag of a variable paused part way through its animate records the value drawn as before, also after a reload", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const store = new MemoryStore();
  const session = new BrowserLessonSession(unitCircleEvents, store, "animate", { reducedMotion: false });
  while (!session.activeVariableAnimation) assert.ok(session.advance());
  const destination = session.activeVariableAnimation!.to;
  session.play();
  tickElapsed(context, 900);
  session.pause();
  const drawn = session.projection.board!.variables!.theta!.value as number;
  assert.ok(drawn > 0 && drawn < destination, `part way: ${drawn}`);
  const restored = new BrowserLessonSession(unitCircleEvents, store, "animate", { reducedMotion: false });
  assert.ok(Math.abs((restored.projection.board!.variables!.theta!.value as number) - drawn) < 1e-9, "restored as drawn");
  for (const target of [session, restored]) {
    const gesture = target.beginStudentVariableOperation("theta", { control: "slider", input: "mouse" });
    target.updateStudentVariableOperation(gesture, 0.25);
    const operation = target.commitStudentVariableOperation(gesture, 0.25);
    assert.ok(operation);
    assert.ok(Math.abs(((operation as { before: { value: number } }).before.value) - drawn) < 1e-9, "before is the value drawn, not the destination");
    assert.notEqual((operation as { before: { value: number } }).before.value, destination);
  }
});
