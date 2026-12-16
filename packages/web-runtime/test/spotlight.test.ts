import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import type { PlaybackCheckpoint } from "../../player-core/src/index.js";
import { BrowserLessonSession, parseCanonicalJsonl, type PlaybackStore } from "../src/runtime.js";
import { resolveShownNodes, spotlightTargets } from "../src/spotlight.js";
import { variableAnimationFocusTargets } from "../src/variable-targets.js";

// North Star M1a: the spotlight is a function of the lesson and the playback position. These invariants are checked
// on every example lesson of the repository (unrelated subjects and authors), at every operation.

class MemoryStore implements PlaybackStore {
  values = new Map<string, PlaybackCheckpoint>();
  load(key: string): PlaybackCheckpoint | undefined { return structuredClone(this.values.get(key)); }
  save(key: string, checkpoint: PlaybackCheckpoint): void { this.values.set(key, structuredClone(checkpoint)); }
  remove(key: string): void { this.values.delete(key); }
  loadStudentOperations(): unknown { return undefined; }
  saveStudentOperations(): void {}
  loadStudentTaskProgress(): unknown { return undefined; }
  saveStudentTaskProgress(): void {}
}

const examples = resolve("examples");
const lessons = readdirSync(examples)
  .map((name) => resolve(examples, name, "lesson.canonical.jsonl"))
  .filter((path) => existsSync(path))
  .map((path) => ({ name: path.split("/").at(-2)!, events: parseCanonicalJsonl(readFileSync(path, "utf8")) }));

test("the example lessons are there to check", () => {
  assert.ok(lessons.length >= 8, `found ${lessons.length}`);
});

/** The cards the operation itself acts on (what a learner sees change or being pointed at now). */
function ownCards(session: BrowserLessonSession): string[] {
  const board = session.projection.board;
  const action = session.currentOperation?.action;
  if (!board || !action || action.op === "board.hide") return [];
  const ids = action.op === "lesson.variable.animate"
    ? variableAnimationFocusTargets(board, action.animation?.variable ?? "")
    : [action.node?.id, action.target?.node_id, action.target?.group_id, action.target?.connection_id, action.connection?.id, action.group?.id]
      .filter((id): id is string => Boolean(id));
  return resolveShownNodes(board, ids);
}

for (const { name, events } of lessons) {
  test(`${name}: the card an operation acts on is never dimmed, and every spotlit card is on the board`, () => {
    const session = new BrowserLessonSession(events, new MemoryStore(), `spotlight-${name}`);
    let steps = 0;
    for (let frame = session.advance(); frame; frame = session.advance()) {
      steps += 1;
      const board = session.projection.board;
      const spot = session.spotlightTargets;
      for (const id of ownCards(session)) {
        assert.ok(spot.includes(id), `${name} @${session.projection.cursor} ${session.currentOperation?.action?.op}: ${id} is acted on but not spotlit (${JSON.stringify(spot)})`);
      }
      for (const id of spot) {
        assert.ok(board?.nodes[id] && !board.nodes[id]!.hidden, `${name} @${session.projection.cursor}: spotlit ${id} is not shown`);
      }
      assert.equal(new Set(spot).size, spot.length, `${name}: no repeats`);
    }
    assert.ok(steps > 0);
  });

  test(`${name}: seeking to a Beat gives the same spotlight as playing to it`, () => {
    const played = new BrowserLessonSession(events, new MemoryStore(), `played-${name}`);
    const atBeatEnd = new Map<string, string[]>();
    for (let frame = played.advance(); frame; frame = played.advance()) {
      if (frame.operation.type === "beat.end" && frame.operation.beat_id) atBeatEnd.set(frame.operation.beat_id, played.spotlightTargets);
    }
    assert.ok(atBeatEnd.size > 0);
    // Seek in reverse order, so a seek never follows the play it is compared with.
    for (const beatId of [...atBeatEnd.keys()].reverse()) {
      const sought = new BrowserLessonSession(events, new MemoryStore(), `sought-${name}-${beatId}`);
      sought.seekToBeat(beatId, "end");
      assert.deepEqual(sought.spotlightTargets, atBeatEnd.get(beatId), `${name} ${beatId}`);
    }
  });
}

test("an empty board, or a lesson before its first Beat, spotlights nothing", () => {
  assert.deepEqual(spotlightTargets({ board: null, operations: [], outline: [], cursor: 0 }), []);
  const { events } = lessons[0]!;
  const session = new BrowserLessonSession(events, new MemoryStore(), "empty");
  assert.deepEqual(session.spotlightTargets, []);
});

test("a Beat with nothing on the board yet keeps the latest earlier Beat's cards", () => {
  // Beat 2 writes its card only after its speech: until then beat 1's card stays spotlit.
  const lesson = [
    { dsl: "octos.lesson", version: "0.1", profile: "canonical", event: "lesson.open", lesson_id: "l", sequence: 0, board: { board_id: "b", base_revision: 0, region_intent: "new_topic" }, lesson: { mode: "explain", language: "en-US", title: "t", goals: ["g"] } },
    { dsl: "octos.lesson", version: "0.1", profile: "canonical", event: "lesson.step", lesson_id: "l", sequence: 1, step: { id: "l:step:1", purpose: "p", beats: [
      { id: "l:beat:1", narration: { text: "One." }, stage: { before_speech: [], during_speech: [{ action_id: "a1", op: "board.create", node: { id: "l:node:a", kind: "text", content: { text: "A" }, placement: { relation: "new_region" } } }], after_speech: [] } },
      { id: "l:beat:2", narration: { text: "Two." }, stage: { before_speech: [], during_speech: [], after_speech: [{ action_id: "a2", op: "board.create", node: { id: "l:node:b", kind: "text", content: { text: "B" }, placement: { relation: "below", anchor: "l:node:a" } } }] } },
    ] } },
    { dsl: "octos.lesson", version: "0.1", profile: "canonical", event: "lesson.close", lesson_id: "l", sequence: 2, close: { reason: "completed" } },
  ];
  const session = new BrowserLessonSession(parseCanonicalJsonl(lesson.map((event) => JSON.stringify(event)).join("\n")), new MemoryStore(), "keep");
  const seen: Array<{ beat?: string; type: string; created?: string; spot: string[] }> = [];
  for (let frame = session.advance(); frame; frame = session.advance()) {
    seen.push({ beat: frame.operation.beat_id, type: frame.operation.type, created: frame.operation.action?.node?.id, spot: session.spotlightTargets });
  }
  const speech2 = seen.find((each) => each.beat === "l:beat:2" && each.type === "narration.begin");
  assert.deepEqual(speech2?.spot, ["l:node:a"], "beat 2's speech keeps card A");
  assert.deepEqual(seen.find((each) => each.created === "l:node:b")?.spot, ["l:node:b"], "once B is written it takes the spotlight");
  assert.deepEqual(seen.at(-1)?.spot, [], "after the lesson closes nothing is spotlit");
});

/** The spotlight from the lesson and the cursor alone, with the operations not yet applied removed. */
function spotlightFromAppliedOnly(session: BrowserLessonSession): string[] {
  const input = {
    board: session.projection.board,
    operations: session.operations.slice(0, session.cursor),
    outline: session.outline,
    cursor: session.cursor,
  };
  return spotlightTargets(input);
}

for (const { name, events } of lessons) {
  test(`${name}: between two Steps the last Beat's cards stay spotlit, and no unapplied operation counts`, () => {
    const session = new BrowserLessonSession(events, new MemoryStore(), `boundary-${name}`);
    let atBeatEnd: string[] = [];
    let boundaries = 0;
    let closed = false;
    for (let frame = session.advance(); frame; frame = session.advance()) {
      const { type } = frame.operation;
      const spot = session.spotlightTargets;
      assert.deepEqual(spot, spotlightFromAppliedOnly(session), `${name} @${session.cursor} ${type}: an operation not yet applied changed the spotlight`);
      if (type === "lesson.close") closed = true;
      if (closed) { assert.deepEqual(spot, [], `${name}: nothing is spotlit once the lesson closes`); continue; }
      if (type === "beat.end") atBeatEnd = spot;
      // From a Beat's end to the next Beat's start (the Step's commit pause included), attention stays where it was.
      const between = type === "step.commit" || type === "step.begin" || type === "beat.end";
      if (between && atBeatEnd.length) {
        boundaries += type === "step.commit" ? 1 : 0;
        const board = session.projection.board!;
        const kept = resolveShownNodes(board, atBeatEnd);
        if (kept.length) assert.deepEqual(spot, kept, `${name} @${session.cursor} ${type}: the spotlight changed between Beats`);
        else assert.ok(spot.length, `${name} @${session.cursor} ${type}: nothing spotlit between Beats`);
      }
    }
    assert.ok(boundaries > 0, `${name}: no Step boundary checked`);
  });
}

test("an operation counts only once applied, even the next one in the same phase", () => {
  // Beat 2 declares its focus (card A), writes C, then emphasises B in the same phase: B is not spotlit until then.
  const lesson = [
    { dsl: "octos.lesson", version: "0.1", profile: "canonical", event: "lesson.open", lesson_id: "l", sequence: 0, board: { board_id: "b", base_revision: 0, region_intent: "new_topic" }, lesson: { mode: "explain", language: "en-US", title: "t", goals: ["g"] } },
    { dsl: "octos.lesson", version: "0.1", profile: "canonical", event: "lesson.step", lesson_id: "l", sequence: 1, step: { id: "l:step:1", purpose: "p", beats: [
      { id: "l:beat:1", narration: { text: "One." }, stage: { before_speech: [], during_speech: [
        { action_id: "a1", op: "board.create", node: { id: "l:node:a", kind: "text", content: { text: "A" }, placement: { relation: "new_region" } } },
        { action_id: "a2", op: "board.create", node: { id: "l:node:b", kind: "text", content: { text: "B" }, placement: { relation: "below", anchor: "l:node:a" } } },
      ], after_speech: [] } },
      { id: "l:beat:2", narration: { text: "Two." }, stage: { before_speech: [
        { action_id: "a3", op: "board.focus", focus: { targets: ["l:node:a"] } },
      ], during_speech: [
        { action_id: "a4", op: "board.create", node: { id: "l:node:c", kind: "text", content: { text: "C" }, placement: { relation: "below", anchor: "l:node:b" } } },
        { action_id: "a5", op: "board.emphasize", target: { node_id: "l:node:b" }, emphasis: "focus" },
      ], after_speech: [] } },
    ] } },
    { dsl: "octos.lesson", version: "0.1", profile: "canonical", event: "lesson.close", lesson_id: "l", sequence: 2, close: { reason: "completed" } },
  ];
  const session = new BrowserLessonSession(parseCanonicalJsonl(lesson.map((event) => JSON.stringify(event)).join("\n")), new MemoryStore(), "applied");
  const seen: Array<{ action?: string; spot: string[] }> = [];
  for (let frame = session.advance(); frame; frame = session.advance()) seen.push({ action: frame.operation.action?.action_id, spot: session.spotlightTargets });
  assert.deepEqual(seen.find((each) => each.action === "a4")?.spot, ["l:node:a", "l:node:c"], "C is written; B's emphasis has not happened yet");
  assert.deepEqual(seen.find((each) => each.action === "a5")?.spot, ["l:node:a", "l:node:c", "l:node:b"], "B is spotlit once emphasised");
});

test("a close ends the spotlight, and a Beat after the close starts it again", () => {
  const op = (type: string, extra: Record<string, unknown> = {}) => ({ type, ...extra }) as unknown as Parameters<typeof spotlightTargets>[0]["operations"][number];
  const create = (id: string) => op("action.apply", { action: { op: "board.create", node: { id } } });
  const operations = [op("lesson.open"), op("beat.begin"), create("a"), op("beat.end"), op("lesson.close"), op("beat.begin"), create("b"), op("beat.end")];
  const outline = [{ id: "s", beats: [{ id: "b1", start_cursor: 1, end_cursor: 4, focus_targets: [] }, { id: "b2", start_cursor: 5, end_cursor: 8, focus_targets: [] }] }] as unknown as Parameters<typeof spotlightTargets>[0]["outline"];
  const board = { nodes: { a: { id: "a" }, b: { id: "b" } }, groups: {}, connections: {} } as unknown as Parameters<typeof spotlightTargets>[0]["board"];
  const at = (cursor: number) => spotlightTargets({ board, operations, outline, cursor });
  assert.deepEqual(at(4), ["a"], "the Beat's card holds after it ends");
  assert.deepEqual(at(5), [], "nothing once the lesson closes");
  assert.deepEqual(at(6), [], "a Beat begun after the close with nothing yet spotlights nothing from before the close");
  assert.deepEqual(at(7), ["b"], "the new Beat's card");
});
