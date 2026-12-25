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
    assert.notEqual(session.stagePosition.seekGeneration, generation, "a pause is a new playback request");
    const resumed = session.stagePosition.seekGeneration;
    session.play();
    tickElapsed(context, 500);
    assert.equal(session.operations[session.cursor]?.type, "narration.end", "held for the clip");
    session.startNarration(beatId, session.playbackEpoch, { generation: resumed, offsetMs: native ? 0 : offset });
    if (native) {
      assert.equal(apples(session), 6, "rewound with the clip to the phase's start");
      tickElapsed(context, 8_000);
      assert.equal(apples(session), 10, "and plays it again");
    } else {
      assert.equal(apples(session), 10, "a clip that started where asked goes on: nothing rewinds");
      assert.equal(session.operations[session.cursor]?.type, "narration.end");
    }
    session.completeNarration(beatId, session.playbackEpoch, resumed);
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

/* Review of #186 (2026-12-17): regressions for the fix round. */

/** Plays on in 16 ms ticks until `done`, failing (not hanging) after `limit` ms. */
function waitFor(context: TestContext, done: () => boolean, what: string, limit = 10_000): void {
  for (let waited = 0; !done(); waited += 16) {
    assert.ok(waited < limit, `${what} (waited ${limit} ms)`);
    context.mock.timers.tick(16);
  }
}

/** A note, then a Beat whose speech animates h from 1 to 7 (normal: 3.2 s, linear), then a closing Beat. */
const animateEvents = () => normalizeAuthoringLesson({
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "en-US", title: "Animate", goals: ["Look"],
    variables: [{ as: "h", initial: 1, min: 0, max: 8, control: { kind: "slider", step: 1 } }] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "note", kind: "text", role: "problem", content: { text: "Height" }, place }] },
    { key: "rise", say: "Watch it rise.", actions: [
      { do: "emphasize", target: "note", emphasis: "focus" },
      { do: "animate", variable: "h", value: 7, easing: "linear", duration_intent: "normal" },
    ] },
    { key: "after", say: "That is all.", actions: [{ do: "emphasize", target: "note", emphasis: "focus" }] },
  ] }],
  close: { summary: "Done.", focus: ["note"] },
} as unknown as AuthoringLesson, { lessonId: "animate", boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
const h = (session: BrowserLessonSession) => session.projection.board!.variables!.h!.value as number;

function toBeforeAnimate(session: BrowserLessonSession): string {
  while (!(session.operations[session.cursor]?.action?.op === "lesson.variable.animate")) assert.ok(session.advance());
  return session.stagePosition.beatId!;
}

/** Advances by hand to just before the narration of the Beat that holds the set. */
function toBeforeSetNarration(session: BrowserLessonSession): string {
  for (;;) {
    const next = session.operations[session.cursor]!;
    if (next.type === "narration.begin" && session.operations.some((operation) => operation.beat_id === next.beat_id && operation.action?.op === "lesson.parameter.set")) return next.beat_id!;
    assert.ok(session.advance());
  }
}

type PhaseCheckpoint = PlaybackCheckpoint & {
  stage: { speech_phase: {
    inputs?: { components: Record<string, Pick<ComponentCardState, "component" | "args" | "moved">>; variables: Record<string, number> };
    projection?: PlaybackCheckpoint["projection"];
    first_override_sequence?: number;
    overrides: unknown[];
  } };
};

function componentStart({ component, args, moved }: ComponentCardState) {
  return { component, args, moved };
}

test("a component change before speech survives a later set and a reload with no cached projection", () => {
  const store = new MemoryStore();
  const session = new BrowserLessonSession(setEvents(), store, "earlier", external);
  const beat = toBeforeSetNarration(session);
  session.changeStudentParameter(card(session).id, "rows.r1.value", 2, "touch");
  toBeforeSet(session);
  session.seekStage(beat, "during_speech", 5_000);
  assert.equal(apples(session), 10);
  const saved = store.load("earlier")! as PhaseCheckpoint;
  for (const source of ["phase inputs", "legacy projection", "log without overrides"]) {
    const copy = structuredClone(saved);
    const phase = copy.stage.speech_phase;
    assert.equal(phase.overrides.length, 0);
    if (source !== "phase inputs") {
      delete phase.inputs;
      delete phase.first_override_sequence;
    }
    if (source !== "legacy projection") delete phase.projection;
    store.save("earlier", copy);
    const restored = new BrowserLessonSession(setEvents(), store, "earlier", external);
    restored.seekStage(beat, "during_speech", 0);
    assert.equal(restored.failure, undefined);
    assert.equal(apples(restored), 2);
    assert.deepEqual(restored.studentOperations, session.studentOperations);
  }
});

test("phase inputs keep a drag in progress after an earlier commit on the same control", () => {
  const store = new MemoryStore();
  const start = () => new BrowserLessonSession(setEvents(), store, "drag", external);
  const session = start();
  const beat = toBeforeSetNarration(session);
  const { id } = card(session);
  assert.ok(session.changeStudentParameter(id, "rows.r1.value", 5));
  session.handleStudentParameterInput(id, "rows.r1.value", 5, { phase: "start", input: "touch" });
  session.handleStudentParameterInput(id, "rows.r1.value", 2, { phase: "update", input: "touch" });
  toBeforeSet(session);
  assert.equal(apples(session), 2);
  const restored = start();
  restored.seekStage(beat, "during_speech", 0);
  assert.equal(restored.failure, undefined);
  assert.equal(apples(restored), 2);
  assert.equal(restored.studentOperations.length, 1);
});

test("phase inputs exclude edits before a full seek and later speech edits of the same control", () => {
  const store = new MemoryStore();
  const start = () => new BrowserLessonSession(setEvents(), store, "bounds", external);
  const earlier = start();
  const beat = toBeforeSetNarration(earlier);
  const { id } = card(earlier);
  assert.ok(earlier.changeStudentParameter(id, "rows.r1.value", 5));
  earlier.seek(earlier.cursor);
  const session = start();
  assert.equal(apples(session), 6);
  assert.ok(session.changeStudentParameter(id, "rows.r1.value", 2));
  const expected = componentStart(card(session).content);
  toBeforeSet(session);
  session.seekStage(beat, "during_speech", 100);
  assert.ok(session.changeStudentParameter(id, "rows.r1.value", 3));
  const saved = store.load("bounds") as PhaseCheckpoint;
  assert.deepEqual(saved.stage.speech_phase.inputs?.components[id], expected);
  assert.equal(saved.stage.speech_phase.first_override_sequence, 3);
  delete saved.stage.speech_phase.inputs;
  delete saved.stage.speech_phase.projection;
  store.save("bounds", saved);
  const restored = start();
  restored.seekStage(beat, "during_speech", 0);
  assert.equal(apples(restored), 2);
  assert.deepEqual((store.load("bounds") as PhaseCheckpoint).stage.speech_phase.inputs?.components[id], expected);
  restored.seekStage(beat, "during_speech", 100);
  assert.equal(apples(restored), 3);
  assert.deepEqual(restored.studentOperations, session.studentOperations);
});

const dependentControls = [
  {
    content: { component: "math/fraction_parts@1", args: { numerator: 7, denominator: 8 } },
    edits: [["denominator", 9], ["numerator", 1], ["denominator", 4]],
    during: ["split", 4],
    read: ({ numerator, denominator, split }: ComponentCardState["derived"]) => [numerator, denominator, split],
    initial: [7, 8, 1], beforeSpeech: [1, 4, 1], duringSpeech: [1, 4, 4],
  },
  {
    content: { component: "math/ten_frame@1", args: { first: 7 } },
    // Lowering first clamps crossed twice, first to 2 and finally from 6 to 4.
    edits: [["crossed", 4], ["first", 2], ["first", 7], ["crossed", 6], ["first", 4]],
    during: ["show_count", true],
    read: ({ counts, show_count }: ComponentCardState["derived"]) => {
      const { first, crossed, left } = counts as Record<string, number>;
      return [first, crossed, left, show_count];
    },
    initial: [7, 0, 7, false], beforeSpeech: [4, 4, 0, false], duringSpeech: [4, 4, 0, true],
  },
] as const;

for (const example of dependentControls) {
  for (const source of ["phase inputs", "legacy checkpoint", "bounded student log", "legacy projection only", "legacy edit list only"]) {
    test(`${example.content.component} replays dependent controls in order after reload from ${source}`, () => {
      const lesson = setLesson();
      lesson.steps[0]!.beats = [
        { key: "show", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content: example.content, place }] },
        { key: "look", say: "Look again.", actions: [{ do: "emphasize", target: "card", emphasis: "focus" }] },
      ] as AuthoringLesson["steps"][number]["beats"];
      const events = normalizeAuthoringLesson(lesson, { lessonId: "controls", boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
      const store = new MemoryStore();
      const start = () => new BrowserLessonSession(events, store, "controls", external);
      const read = (session: BrowserLessonSession) => example.read(card(session).content.derived);
      const session = start();
      const beat = session.outline[0]!.beats[1]!.id;
      session.seek(session.operations.findIndex(op => op.beat_id === beat && op.type === "phase.begin" && op.phase === "during_speech"));
      const { id } = card(session);
      assert.deepEqual(read(session), example.initial);
      for (const [path, value] of example.edits) assert.ok(session.changeStudentParameter(id, path, value));
      assert.deepEqual(read(session), example.beforeSpeech);
      const expected = componentStart(card(session).content);
      const edits = session.studentOperations.flatMap(op => op.kind === "parameter_change"
        ? [{ kind: "parameter", nodeId: op.target.node_id, path: op.target.path, value: op.after.value }] : []);
      assert.deepEqual(edits.map(({ path, value }) => [path, value]), example.edits);
      session.advance();
      session.seekStage(beat, "during_speech", 900);
      assert.ok(session.changeStudentParameter(id, example.during[0], example.during[1]));
      assert.deepEqual(read(session), example.duringSpeech);
      const saved = store.load("controls") as PhaseCheckpoint;
      const phase = saved.stage.speech_phase;
      assert.deepEqual(phase.inputs?.components[id], expected);
      if (source !== "phase inputs") delete phase.inputs;
      if (source !== "phase inputs" && source !== "bounded student log") delete phase.first_override_sequence;
      if (source === "phase inputs" || source === "bounded student log" || source === "legacy edit list only") delete phase.projection;
      if (source === "legacy edit list only") Object.assign(phase, { inputs: edits });
      const noLog = source === "legacy projection only" || source === "legacy edit list only";
      if (noLog) store.removeStudentOperations("controls");
      store.save("controls", saved);
      const restored = start();
      assert.deepEqual(read(restored), example.duringSpeech);
      restored.seekStage(beat, "during_speech", 0);
      assert.equal(restored.failure, undefined);
      assert.deepEqual(read(restored), example.beforeSpeech);
      assert.deepEqual((store.load("controls") as PhaseCheckpoint).stage.speech_phase.inputs?.components[id], expected);
      restored.seekStage(beat, "during_speech", 900);
      assert.equal(restored.failure, undefined);
      assert.deepEqual(read(restored), example.duringSpeech);
      assert.deepEqual(restored.studentOperations, noLog ? [] : session.studentOperations);
    });
  }
}

function tenFrameStart(lessonSet?: "before" | "during") {
  const lesson = setLesson();
  lesson.steps[0]!.beats = [
    { key: "show", say: "Here it is.", actions: [
      { do: "write", as: "card", kind: "component", role: "main_visual", content: dependentControls[1].content, place },
      ...(lessonSet === "before" ? [{ do: "set", target: "card.first", value: 2 }] : []),
    ] },
    { key: "look", say: "Look again.", actions: [
      { do: "emphasize", target: "card", emphasis: "focus" },
      ...(lessonSet === "during" ? [{ do: "set", target: "card.first", value: 9 }] : []),
    ] },
  ] as AuthoringLesson["steps"][number]["beats"];
  const events = normalizeAuthoringLesson(lesson, { lessonId: "frame", boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
  const store = new MemoryStore();
  const reload = () => new BrowserLessonSession(events, store, "frame", external);
  const session = reload();
  const beat = session.outline[0]!.beats[1]!.id;
  const begin = session.operations.findIndex(op => op.beat_id === beat && op.type === "phase.begin" && op.phase === "during_speech");
  session.seek(lessonSet === "before" ? session.operations.findIndex(op => op.action?.op === "lesson.parameter.set") : begin);
  const { id } = card(session);
  const read = (player: BrowserLessonSession) => dependentControls[1].read(card(player).content.derived);
  assert.deepEqual(read(session), [7, 0, 7, false]);
  const enterSpeech = () => {
    while (session.cursor <= begin) assert.ok(session.advance());
    session.seekStage(beat, "during_speech", 900);
  };
  return { session, beat, id, enterSpeech, read, store, reload };
}

function tenFrameSpeech(lessonSet = false) {
  const frame = tenFrameStart(lessonSet ? "before" : undefined);
  assert.ok(frame.session.changeStudentParameter(frame.id, "crossed", 4));
  return frame;
}

for (const source of ["stripped checkpoint", "bounded log with an uncommitted drag"]) {
  test(`ten frame drops crossed=9 when a ${source} loses first=10 before speech`, () => {
    const { session, beat, id, enterSpeech, read, store, reload } = tenFrameStart();
    const committed = source === "stripped checkpoint";
    if (committed) {
      assert.ok(session.changeStudentParameter(id, "first", 10));
    } else {
      session.handleStudentParameterInput(id, "first", 7, { phase: "start", input: "touch" });
      session.handleStudentParameterInput(id, "first", 10, { phase: "update", input: "touch" });
      assert.equal(session.studentOperations.length, 0);
    }
    enterSpeech();
    assert.deepEqual(read(session), [10, 0, 10, false]);
    assert.ok(session.changeStudentParameter(id, "crossed", 9));
    const saved = store.load("frame") as PhaseCheckpoint;
    const phase = saved.stage.speech_phase;
    assert.equal(phase.first_override_sequence, committed ? 2 : 1);
    assert.equal(phase.overrides.length, 1);
    delete phase.inputs;
    delete phase.projection;
    if (committed) delete phase.first_override_sequence;
    store.save("frame", saved);

    const restored = reload();
    assert.equal(restored.failure, undefined);
    assert.deepEqual(read(restored), [10, 9, 1, false]);
    restored.seekStage(beat, "during_speech", 0);
    assert.equal(restored.failure, undefined);
    assert.deepEqual(read(restored), [7, 0, 7, false]);
    assert.deepEqual((store.load("frame") as PhaseCheckpoint).stage.speech_phase.overrides, []);
    restored.seekStage(beat, "during_speech", 900);
    assert.equal(restored.failure, undefined);
    assert.deepEqual(read(restored), [7, 0, 7, false]);
    const again = reload();
    assert.equal(again.failure, undefined);
    assert.equal(again.stagePosition.speechOffsetMs, 900);
    assert.deepEqual(read(again), [7, 0, 7, false]);
    assert.deepEqual(again.studentOperations, session.studentOperations);
  });
}

test("ten frame validates future overrides against the lesson set and earlier learner edits", () => {
  const { session, beat, id, enterSpeech, read, reload } = tenFrameStart("during");
  enterSpeech();
  session.seekStage(beat, "during_speech", 5_000);
  assert.ok(session.changeStudentParameter(id, "crossed", 9));
  session.seekStage(beat, "during_speech", 5_500);
  assert.ok(session.changeStudentParameter(id, "first", 10));
  assert.ok(session.changeStudentParameter(id, "crossed", 10));
  session.seekStage(beat, "during_speech", 0);
  const restored = reload();
  assert.deepEqual(read(restored), [7, 0, 7, false]);
  restored.seekStage(beat, "during_speech", 5_000);
  assert.equal(restored.failure, undefined);
  assert.deepEqual(read(restored), [9, 9, 0, false]);
  restored.seekStage(beat, "during_speech", 5_500);
  assert.equal(restored.failure, undefined);
  assert.deepEqual(read(restored), [10, 10, 0, false]);
});

test("a new edit after rewind can invalidate a restored override without blocking later edits", () => {
  const { session, beat, id, enterSpeech, read, store, reload } = tenFrameStart();
  assert.ok(session.changeStudentParameter(id, "first", 10));
  enterSpeech();
  assert.ok(session.changeStudentParameter(id, "crossed", 9));
  assert.ok(session.changeStudentParameter(id, "show_count", true));
  const restored = reload();
  restored.seekStage(beat, "during_speech", 0);
  assert.ok(restored.changeStudentParameter(id, "first", 7));
  restored.seekStage(beat, "during_speech", 900);
  assert.equal(restored.failure, undefined);
  assert.deepEqual(read(restored), [7, 0, 7, true]);
  assert.equal((store.load("frame") as PhaseCheckpoint).stage.speech_phase.overrides.length, 2);
  const again = reload();
  assert.equal(again.failure, undefined);
  assert.deepEqual(read(again), [7, 0, 7, true]);
});

function checkClampedRewind(frame: ReturnType<typeof tenFrameSpeech>, counts: number[]) {
  const { session, beat, id, enterSpeech, read, store, reload } = frame;
  enterSpeech();
  assert.deepEqual(read(session), [...counts, false]);
  // Without speech edits the current card still contains clamps missing from the log.
  const untouched = store.load("frame") as PhaseCheckpoint;
  delete untouched.stage.speech_phase.inputs;
  delete untouched.stage.speech_phase.projection;
  delete untouched.stage.speech_phase.first_override_sequence;
  store.save("frame", untouched);
  const fromLog = reload();
  fromLog.seekStage(beat, "during_speech", 0);
  assert.equal(fromLog.failure, undefined);
  assert.deepEqual(read(fromLog), [...counts, false]);

  assert.ok(session.changeStudentParameter(id, "show_count", true));
  const original = store.load("frame") as PhaseCheckpoint;
  for (const source of ["complete", "snapshot only", "legacy projection"]) {
    const saved = structuredClone(original);
    const phase = saved.stage.speech_phase;
    if (source === "snapshot only") delete phase.projection;
    if (source === "legacy projection") {
      delete phase.inputs;
      delete phase.first_override_sequence;
    }
    store.save("frame", saved);
    const restored = reload();
    assert.deepEqual(read(restored), [...counts, true], source);
    restored.seekStage(beat, "during_speech", 0);
    assert.equal(restored.failure, undefined);
    assert.deepEqual(read(restored), [...counts, false], source);
    restored.seekStage(beat, "during_speech", 900);
    assert.equal(restored.failure, undefined);
    assert.deepEqual(read(restored), [...counts, true], source);
    assert.deepEqual(restored.studentOperations, session.studentOperations);
  }
}

test("ten frame rewind keeps crossed clamped by a lesson set after the learner edit", () => {
  checkClampedRewind(tenFrameSpeech(true), [2, 2, 0]);
});

test("ten frame rewind keeps crossed clamped by an unlogged intermediate drag value", () => {
  const frame = tenFrameSpeech();
  const { session, id } = frame;
  session.handleStudentParameterInput(id, "first", 7, { phase: "start", input: "touch" });
  session.handleStudentParameterInput(id, "first", 2, { phase: "update", input: "touch" });
  session.handleStudentParameterInput(id, "first", 5, { phase: "update", input: "touch" });
  assert.ok(session.handleStudentParameterInput(id, "first", 5, { phase: "commit", input: "touch" }));
  assert.equal(session.studentOperations.length, 2);
  checkClampedRewind(frame, [5, 2, 3]);
});

test("ten frame rewind excludes a clamp caused by a speech edit to another control", () => {
  const { session, beat, id, enterSpeech, read, store, reload } = tenFrameSpeech();
  enterSpeech();
  assert.ok(session.changeStudentParameter(id, "first", 2));
  assert.deepEqual(read(session), [2, 2, 0, false]);
  const saved = store.load("frame") as PhaseCheckpoint;
  const phase = saved.stage.speech_phase;
  assert.equal(phase.first_override_sequence, 2);
  delete phase.inputs;
  delete phase.projection;
  store.save("frame", saved);
  const restored = reload();
  restored.seekStage(beat, "during_speech", 0);
  assert.equal(restored.failure, undefined);
  assert.deepEqual(read(restored), [7, 4, 3, false]);
  restored.seekStage(beat, "during_speech", 900);
  assert.equal(restored.failure, undefined);
  assert.deepEqual(read(restored), [2, 2, 0, false]);
});

test("ten frame rewind never treats a coalesced speech edit as a pre-speech value", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const { session, beat, id, enterSpeech, read, store, reload } = tenFrameSpeech();
  enterSpeech();
  assert.ok(session.changeStudentParameter(id, "crossed", 1));
  assert.ok(session.changeStudentParameter(id, "crossed", 3));
  const saved = store.load("frame") as PhaseCheckpoint;
  assert.equal(session.studentOperations.length, 3);
  assert.equal(saved.stage.speech_phase.overrides.length, 1);
  assert.ok(saved.stage.speech_phase.projection?.board!.nodes[id]);
  for (const source of ["complete", "legacy projection", "stripped"]) {
    const copy = structuredClone(saved);
    const phase = copy.stage.speech_phase;
    if (source !== "complete") {
      delete phase.first_override_sequence;
      delete phase.inputs;
    }
    if (source === "stripped") delete phase.projection;
    store.save("frame", copy);
    const restored = reload();
    const cursor = restored.cursor;
    restored.play();
    tickElapsed(context, 500);
    assert.equal(restored.cursor, cursor, source);
    assert.equal(restored.stagePosition.speechOffsetMs, 900, source);
    assert.deepEqual(read(restored), [7, 3, 4, false], source);
    restored.startNarration(beat, restored.playbackEpoch, { generation: restored.stagePosition.seekGeneration, offsetMs: 0 });
    assert.equal(restored.failure, undefined);
    assert.equal(restored.stagePosition.speechOffsetMs, 0, source);
    assert.deepEqual(read(restored), source === "stripped" ? [7, 0, 7, false] : [7, 4, 3, false], source);
    restored.seekStage(beat, "during_speech", 900);
    assert.equal(restored.failure, undefined);
    assert.deepEqual(read(restored), [7, 3, 4, false], source);
    assert.deepEqual(restored.studentOperations, session.studentOperations);
  }
});

test("invalid phase components fall back to the other saved start, then the bounded log", () => {
  const { session, beat, id, enterSpeech, store, reload } = tenFrameSpeech();
  const expected = card(session).content;
  enterSpeech();
  session.changeStudentParameter(id, "crossed", 1);
  session.changeStudentParameter(id, "crossed", 3);
  const saved = store.load("frame") as PhaseCheckpoint;
  const phase = saved.stage.speech_phase;
  phase.inputs!.components[id]!.args = { first: -1, crossed: 1 };
  const board = phase.projection!.board!;
  const prior = board.nodes[id]!;
  const actions = board.applied_actions;
  board.applied_actions = saved.projection.board!.applied_actions;
  assert.ok(board.applied_actions.length > actions.length);
  Object.assign(prior.content, { lesson_args: {}, frame: {}, derived: {} });
  prior.hidden = true;
  const log = store.loadStudentOperations("frame") as StudentOperationLog;
  store.removeStudentOperations("frame");
  for (const invalidProjection of [false, true]) {
    if (invalidProjection) {
      prior.content.args = { first: 7, crossed: 8 };
      store.saveStudentOperations("frame", log);
    }
    store.save("frame", saved);
    const restored = reload();
    restored.seekStage(beat, "during_speech", 0);
    assert.equal(restored.failure, undefined);
    assert.deepEqual(card(restored).content, expected);
    assert.deepEqual(restored.projection.board!.applied_actions, actions);
    assert.ok(!restored.projection.board!.nodes[id]!.hidden);
  }
});

test("a missing phase snapshot and projection use the log boundary before coalesced variable edits", () => {
  const program = animateEvents(), store = new MemoryStore();
  const reload = () => new BrowserLessonSession(program, store, "animate", external);
  const session = reload();
  const beat = session.outline[0]!.beats[1]!.id;
  session.seek(session.operations.findIndex(op => op.beat_id === beat && op.type === "phase.begin" && op.phase === "during_speech"));
  const change = (value: number) => session.changeStudentVariable("h", value, { control: "slider", input: "mouse" });
  assert.ok(change(4));
  session.advance();
  session.seekStage(beat, "during_speech", 100);
  assert.ok(change(2));
  assert.ok(change(3));
  const saved = store.load("animate") as PhaseCheckpoint;
  delete saved.stage.speech_phase.inputs;
  delete saved.stage.speech_phase.projection;
  store.save("animate", saved);
  const restored = reload();
  restored.seekStage(beat, "during_speech", 0);
  assert.equal(h(restored), 4);
  restored.seekStage(beat, "during_speech", 100);
  assert.equal(h(restored), 3);
  assert.equal(restored.failure, undefined);
});

test("phase variable values use canonical bounds and cannot supply a newly delivered variable", () => {
  const program = animateEvents(), store = new MemoryStore();
  const options = { ...external, incremental: true };
  const session = new BrowserLessonSession(structuredClone(program), store, "animate", options);
  const beat = session.outline[0]!.beats[1]!.id;
  session.seek(session.operations.findIndex(op => op.beat_id === beat && op.type === "phase.begin" && op.phase === "during_speech"));
  session.setVariable("h", 4);
  session.advance();
  session.seekStage(beat, "during_speech", 900);
  const saved = store.load("animate") as PhaseCheckpoint;
  const phase = saved.stage.speech_phase;
  assert.deepEqual(phase.inputs!.variables, { h: 4 });
  phase.inputs!.variables = { h: 99, later: 7 };
  phase.projection!.board!.variables!.later = { initial: 7, min: 0, max: 10, value: 7 };
  store.save("animate", saved);
  program[0]!.lesson!.variables!.push({ as: "later", initial: 2, min: 0, max: 10 });
  const restored = new BrowserLessonSession(program.slice(0, 1), store, "animate", { ...options, deliveredProgram: program });
  restored.seekStage(beat, "during_speech", 0);
  assert.equal(restored.failure, undefined);
  assert.equal(h(restored), 8);
  assert.equal(restored.projection.board!.variables!.later!.value, 2);
});

test("review P1: a seek past the phase's last set or animate, into phase.end, shows it done (it showed its start)", () => {
  for (const at of [4_000, 4_080, 5_000, 60_000]) {
    const session = new BrowserLessonSession(setEvents(), new MemoryStore(), `past-${at}`, external);
    session.seekStage(toBeforeSet(session), "during_speech", at);
    assert.equal(session.failure, undefined);
    assert.equal(apples(session), 10, `set, at ${at} ms`);
    assert.deepEqual(session.lockedComponentCards, []);
    const animated = new BrowserLessonSession(animateEvents(), new MemoryStore(), `past-animate-${at}`, external);
    animated.seekStage(toBeforeAnimate(animated), "during_speech", at);
    assert.equal(animated.failure, undefined);
    assert.equal(h(animated), 7, `animate, at ${at} ms`);
    assert.equal(animated.activeVariableAnimation, undefined);
  }
});

test("review P1: a reload without a pause keeps the wait still to come (a spread action's slot over a 20 s clip)", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const store = new MemoryStore();
  const session = new BrowserLessonSession(setEvents(), store, "wait", external);
  const beatId = toBeforeSet(session);
  session.seekStage(beatId, "during_speech", 0);
  session.play();
  const generation = session.stagePosition.seekGeneration;
  let position = 0;
  session.attachMediaClock(beatId, generation, { read: () => ({ positionMs: position, durationMs: 20_000 }) });
  session.startNarration(beatId, session.playbackEpoch, { generation, offsetMs: 0 });
  for (let index = 0; index < 63; index += 1) { position += 16; context.mock.timers.tick(16); }
  assert.equal(session.operations[session.cursor - 1]?.action?.op, "board.emphasize", "waiting after the highlight");
  // The page closes here: nothing pauses or saves.
  const restored = new BrowserLessonSession(setEvents(), store, "wait", external);
  assert.equal(restored.failure, undefined);
  restored.play();
  restored.startNarration(beatId, restored.playbackEpoch, { generation: restored.stagePosition.seekGeneration, offsetMs: restored.stagePosition.speechOffsetMs });
  tickElapsed(context, 5_000);
  assert.deepEqual(restored.lockedComponentCards, [], "the highlight's spread wait is still on (it was skipped)");
  tickElapsed(context, 13_000);
  assert.ok(restored.lockedComponentCards.length, "then the set plays");
});

test("review P1: a reload after a short clip ended during the set keeps the narration done: no clip waited for, nothing rewound", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const store = new MemoryStore();
  const session = new BrowserLessonSession(setEvents(), store, "done", external);
  const beatId = toBeforeSet(session);
  session.play();
  const generation = session.stagePosition.seekGeneration;
  session.startNarration(beatId, session.playbackEpoch, { generation, offsetMs: 0 });
  while (!session.lockedComponentCards.length) tickElapsed(context, 16);
  tickElapsed(context, 800);
  session.completeNarration(beatId, session.playbackEpoch, generation);
  assert.equal(session.stagePosition.speechDone, true);
  const mid = apples(session);
  // The page closes during the set, after the clip ended: no pause.
  const restored = new BrowserLessonSession(setEvents(), store, "done", external);
  assert.equal(restored.stagePosition.speechDone, true, "the clip's end is kept");
  assert.ok(Math.abs(apples(restored) - mid) < 0.05, `restored part way: ${apples(restored)}`);
  restored.play();
  // A host that plays the clip anyway (native, from 0) rewinds nothing.
  restored.startNarration(beatId, restored.playbackEpoch, { generation: restored.stagePosition.seekGeneration, offsetMs: 0 });
  assert.ok(apples(restored) >= mid - 0.05, `not rewound: ${apples(restored)}`);
  tickElapsed(context, 5_000);
  assert.equal(apples(restored), 10);
  assert.notEqual(restored.stagePosition.beatId, beatId, "on past narration.end without waiting for a clip");
});

test("review P1: a clip that starts 10 ms into the lead-in starts the speech phase with it (no 170 ms drift); a pause before the clip holds for the new one", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const session = new BrowserLessonSession(setEvents(), new MemoryStore(), "fast", external);
  const beatId = toBeforeSetNarration(session);
  session.play();
  assert.equal(session.operations[session.cursor - 1]?.type, "narration.begin");
  context.mock.timers.tick(10);
  let position = 0;
  const generation = session.stagePosition.seekGeneration;
  session.attachMediaClock(beatId, generation, { read: () => ({ positionMs: position, durationMs: 8_000 }) });
  session.startNarration(beatId, session.playbackEpoch, { generation, offsetMs: 0 });
  assert.equal(session.stagePosition.phase, "during_speech", "the speech phase begins with the clip");
  for (let index = 0; index < 62; index += 1) { position += 16; context.mock.timers.tick(16); }
  const speech = session.stagePosition.speechOffsetMs;
  assert.ok(Math.abs(speech - 992) < 20, `the phase's time is the clip's: ${speech} vs 992`);
  // Paused 100 ms in, while the clip is held: the stage waits for the clip asked for again.
  session.pause();
  session.play();
  tickElapsed(context, 500);
  assert.ok(Math.abs(session.stagePosition.phaseMs - speech) < 20, "held until the clip starts again");

  // Paused within the lead-in, before any clip: the start of the request from before the pause (a late decode) is
  // refused, and on play the phase waits for the new clip.
  const second = new BrowserLessonSession(setEvents(), new MemoryStore(), "fast-2", external);
  toBeforeSetNarration(second);
  second.play();
  const before = second.stagePosition.seekGeneration;
  context.mock.timers.tick(100);
  second.pause();
  second.startNarration(beatId, second.playbackEpoch, { generation: before, offsetMs: 0 });
  second.play();
  tickElapsed(context, 1_000);
  assert.equal(second.operations[second.cursor]?.type, "phase.begin", "the phase waits for the new clip");
  second.startNarration(beatId, second.playbackEpoch, { generation: second.stagePosition.seekGeneration, offsetMs: 0 });
  assert.equal(second.stagePosition.phase, "during_speech");
});

test("ruling 1 (owner, 2026-12-17): a touch 1.6 s into a set comes back at that moment on a native rewind, not as the set starts", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const session = new BrowserLessonSession(setEvents(), new MemoryStore(), "moment", external);
  const beatId = toBeforeSet(session);
  const { id } = card(session);
  session.play();
  session.startNarration(beatId, session.playbackEpoch, { generation: session.stagePosition.seekGeneration, offsetMs: 0 });
  waitFor(context, () => session.lockedComponentCards.length > 0, "the set plays");
  tickElapsed(context, 1_600);
  session.pause();
  const touch = session.changeStudentParameter(id, "rows.r1.value", 3, "touch");
  assert.deepEqual([touch?.before, touch?.after], [{ value: 10 }, { value: 3 }], "decision 0032: the set is shown done first");
  session.play();
  session.startNarration(beatId, session.playbackEpoch, { generation: session.stagePosition.seekGeneration, offsetMs: 0 });
  assert.equal(apples(session), 6, "rewound with the clip");
  waitFor(context, () => session.lockedComponentCards.length > 0, "the set plays");
  assert.ok(apples(session) >= 6 && apples(session) < 6.2, `as the set starts, the lesson's: ${apples(session)}`);
  tickElapsed(context, 800);
  assert.ok(apples(session) >= 6.9 && apples(session) < 10, `part way, the lesson's: ${apples(session)}`);
  tickElapsed(context, 900);
  assert.equal(apples(session), 3, "at the touch's moment, the learner's");
  assert.deepEqual(session.lockedComponentCards, [], "the touch ended the set there");
  session.completeNarration(beatId, session.playbackEpoch, session.stagePosition.seekGeneration);
  tickElapsed(context, 3_000);
  assert.notEqual(session.stagePosition.beatId, beatId);
  assert.equal(apples(session), 3);
  assert.equal(session.studentOperations.length, 1, "no change logged by the rewind");
});

test("review P2: an unusable first reading of the clip (NaN) does not stop the stage clock or make it jump", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const session = new BrowserLessonSession(setEvents(), new MemoryStore(), "nan", external);
  const beatId = toBeforeSet(session);
  session.seekStage(beatId, "during_speech", 0);
  session.play();
  const generation = session.stagePosition.seekGeneration;
  let position = Number.NaN;
  session.attachMediaClock(beatId, generation, { read: () => ({ positionMs: position, durationMs: 8_000 }) });
  session.startNarration(beatId, session.playbackEpoch, { generation, offsetMs: 0 });
  tickElapsed(context, 160);
  position = 5_000;
  for (let index = 0; index < 30; index += 1) { position += 16; context.mock.timers.tick(16); }
  const at = session.stagePosition.phaseMs;
  assert.ok(Number.isFinite(at) && at > 500 && at < 1_000, `the stage's time goes on, from where it stood: ${at}`);
});

test("review P2: held for the clip after a pause, a speed change plays nothing on", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const session = new BrowserLessonSession(setEvents(), new MemoryStore(), "speed", external);
  const beatId = toBeforeSet(session);
  session.play();
  session.startNarration(beatId, session.playbackEpoch, { generation: session.stagePosition.seekGeneration, offsetMs: 0 });
  while (!session.lockedComponentCards.length) tickElapsed(context, 16);
  tickElapsed(context, 1_600);
  session.pause();
  const mid = apples(session);
  const phaseMs = session.stagePosition.phaseMs;
  session.play();
  session.setSpeed(2);
  tickElapsed(context, 1_000);
  assert.equal(apples(session), mid);
  assert.equal(session.stagePosition.phaseMs, phaseMs);
});

test("review P2: a clip's start or end from before a pause (a late decode) neither rewinds the paused board nor releases the resume", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const session = new BrowserLessonSession(setEvents(), new MemoryStore(), "late", external);
  const beatId = toBeforeSet(session);
  session.play();
  const generation = session.stagePosition.seekGeneration;
  session.startNarration(beatId, session.playbackEpoch, { generation, offsetMs: 0 });
  while (!session.lockedComponentCards.length) tickElapsed(context, 16);
  tickElapsed(context, 1_600);
  session.pause();
  const mid = apples(session);
  assert.notEqual(session.stagePosition.seekGeneration, generation, "a pause is a new playback request");
  session.startNarration(beatId, session.playbackEpoch, { generation, offsetMs: 0 });
  assert.equal(apples(session), mid, "the paused board is not rewound");
  session.completeNarration(beatId, session.playbackEpoch, generation);
  assert.equal(session.stagePosition.speechDone, false);
  session.play();
  tickElapsed(context, 500);
  assert.equal(apples(session), mid, "still held for the new clip");
  // Paused, the current request's start moves nothing either.
  session.pause();
  session.startNarration(beatId, session.playbackEpoch, { generation: session.stagePosition.seekGeneration, offsetMs: 0 });
  assert.equal(apples(session), mid);
});

test("review P2: a learner's drag under way when the phase rewinds ends quietly (no 'has not started')", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const session = new BrowserLessonSession(animateEvents(), new MemoryStore(), "drag", external);
  const beatId = toBeforeAnimate(session);
  session.play();
  session.startNarration(beatId, session.playbackEpoch, { generation: session.stagePosition.seekGeneration, offsetMs: 0 });
  tickElapsed(context, 1_500);
  session.pause();
  const gesture = session.beginStudentVariableOperation("h", { control: "slider", input: "touch" });
  session.updateStudentVariableOperation(gesture, 2);
  session.play();
  session.startNarration(beatId, session.playbackEpoch, { generation: session.stagePosition.seekGeneration, offsetMs: 0 });
  assert.equal(h(session), 1, "rewound");
  assert.doesNotThrow(() => session.updateStudentVariableOperation(gesture, 3));
  assert.equal(session.commitStudentVariableOperation(gesture, 3), undefined);
  assert.equal(session.failure, undefined);
});

test("review P2: a saved set whose end is not the board's, and malformed saved changes, are left out one by one", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const store = new MemoryStore();
  const session = new BrowserLessonSession(setEvents(), store, "malformed", external);
  const beatId = toBeforeSet(session);
  session.changeStudentParameter(card(session).id, "rows.r1.value", 2, "touch");
  session.play();
  session.startNarration(beatId, session.playbackEpoch, { generation: session.stagePosition.seekGeneration, offsetMs: 0 });
  while (!session.lockedComponentCards.length) tickElapsed(context, 16);
  tickElapsed(context, 1_600);
  session.pause();
  const saved = store.values.get("malformed")! as PlaybackCheckpoint & { stage: { parameter_animation: { to: number }; speech_phase: { overrides: unknown[] } } };
  saved.stage.parameter_animation.to = 99;
  saved.stage.speech_phase.overrides = [null, 7, { kind: "variables" }, { cursor: "x", kind: "parameter" }, { cursor: 1, kind: "parameter", nodeId: "n", path: "p", value: null }, ...saved.stage.speech_phase.overrides];
  store.values.set("malformed", saved);
  const restored = new BrowserLessonSession(setEvents(), store, "malformed", external);
  assert.equal(restored.failure, undefined);
  assert.equal(apples(restored), 10, "the set whose end is not the board's is shown done");
  restored.play();
  restored.startNarration(beatId, restored.playbackEpoch, { generation: restored.stagePosition.seekGeneration, offsetMs: 0 });
  assert.equal(restored.failure, undefined);
  assert.equal(apples(restored), 6, "rewound");
  while (!restored.lockedComponentCards.length) tickElapsed(context, 16);
  assert.ok(Math.abs(apples(restored) - 2) < 0.1, `the learner's valid change is kept: ${apples(restored)}`);
});

/** The set lesson with a second set of the same bar after the first (to 4). */
const twoSetEvents = () => {
  const lesson = setLesson() as unknown as { steps: Array<{ beats: Array<{ actions: unknown[] }> }> };
  lesson.steps[0]!.beats[1]!.actions.push({ do: "set", target: "card.rows.r1.value", value: 4, easing: "linear", duration_intent: "brief" });
  return normalizeAuthoringLesson(lesson as unknown as AuthoringLesson, { lessonId: "stage", boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
};

test("review (advisor): a learner's change whose moment has not come is laid before the next operation, never on top of it", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  // Straight play: the touch mid-way through the first set, then the second set moves the bar on from it.
  const straight = new BrowserLessonSession(twoSetEvents(), new MemoryStore(), "two-straight", external);
  toBeforeSet(straight);
  straight.advance();
  straight.changeStudentParameter(card(straight).id, "rows.r1.value", 3, "touch");
  while (straight.projection.status !== "completed") straight.advance();
  assert.equal(apples(straight), 4);

  for (const replay of ["faster", "stepped", "seek"] as const) {
    const session = new BrowserLessonSession(twoSetEvents(), new MemoryStore(), `two-${replay}`, external);
    const beatId = toBeforeSet(session);
    session.play();
    session.startNarration(beatId, session.playbackEpoch, { generation: session.stagePosition.seekGeneration, offsetMs: 0 });
    waitFor(context, () => session.lockedComponentCards.length > 0, "the first set plays");
    tickElapsed(context, 1_600);
    session.pause();
    session.changeStudentParameter(card(session).id, "rows.r1.value", 3, "touch");
    if (replay === "seek") {
      // A seek past the touch's moment, beyond the slot it was made in.
      session.seekStage(beatId, "during_speech", 60_000);
    } else {
      session.play();
      session.startNarration(beatId, session.playbackEpoch, { generation: session.stagePosition.seekGeneration, offsetMs: 0 });
      assert.equal(apples(session), 6, `${replay}: rewound`);
      if (replay === "faster") {
        session.setSpeed(2);
        tickElapsed(context, 8_000);
      } else {
        session.pause();
        for (let index = 0; index < 4; index += 1) session.step();
      }
    }
    while (session.projection.status !== "completed") session.advance();
    assert.equal(apples(session), 4, `${replay}: the second set moves the bar on from the learner's value`);
    assert.deepEqual(session.projection.board, straight.projection.board, `${replay}: the board a straight play has`);
  }
});

test("ruling 1 through a seek and a reload: the touch's moment holds in a fast-forward and after a restore", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const store = new MemoryStore();
  const session = new BrowserLessonSession(setEvents(), store, "moment-seek", external);
  const beatId = toBeforeSet(session);
  session.play();
  session.startNarration(beatId, session.playbackEpoch, { generation: session.stagePosition.seekGeneration, offsetMs: 0 });
  waitFor(context, () => session.lockedComponentCards.length > 0, "the set plays");
  tickElapsed(context, 1_600);
  session.pause();
  const moment = session.stagePosition.speechOffsetMs;
  session.changeStudentParameter(card(session).id, "rows.r1.value", 3, "touch");
  session.seekStage(beatId, "during_speech", moment - 200);
  assert.ok(apples(session) > 6 && apples(session) < 10, `just before the touch, the lesson's set part way: ${apples(session)}`);
  session.seekStage(beatId, "during_speech", moment + 200);
  assert.equal(apples(session), 3, "just after it, the learner's");
  assert.deepEqual(session.lockedComponentCards, []);
  // Saved just before the touch's moment, then reloaded: the touch is still ahead, and comes at its moment.
  session.seekStage(beatId, "during_speech", moment - 300);
  const restored = new BrowserLessonSession(setEvents(), store, "moment-seek", external);
  assert.ok(apples(restored) > 6 && apples(restored) < 10, `restored before the touch: ${apples(restored)}`);
  restored.play();
  restored.startNarration(beatId, restored.playbackEpoch, { generation: restored.stagePosition.seekGeneration, offsetMs: restored.stagePosition.speechOffsetMs });
  tickElapsed(context, 150);
  assert.notEqual(apples(restored), 3, "not yet");
  tickElapsed(context, 250);
  assert.equal(apples(restored), 3, "at its moment");
});
