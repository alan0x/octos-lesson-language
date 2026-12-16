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

test("an empty board or no Beat spotlights nothing", () => {
  assert.deepEqual(spotlightTargets({ board: null, operations: [], outline: [], beatId: "b", cursor: 0 }), []);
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
