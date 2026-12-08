// Counters and groups in the web runtime (decision 0035): each component drawn as a `counters` card whose size never
// follows the learner's counts; every adjustable parameter has a control; ten-frame taps change the same parameters
// through the same entry as the controls, within the same limits, locked while the lesson plays its change of the card.
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { adjustableAddresses, componentDefinition, normalizeAuthoringLesson, type AuthoringLesson, type ComponentCardState } from "../../core/src/index.js";
import type { PlaybackCheckpoint } from "../../player-core/src/index.js";
import { componentControlModels, presentComponentNode } from "../src/component-cards.js";
import { measureSemanticNode } from "../src/layout.js";
import { BrowserLessonSession, type PlaybackStore } from "../src/runtime.js";
import type { StudentOperationLog } from "../src/student-operations.js";
import type { StudentTaskProgressLog } from "../src/student-tasks.js";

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

const lesson = (content: Record<string, unknown>, beats: unknown[] = []): AuthoringLesson => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "en-US", title: "Counters", goals: ["Count"] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content, place: { relation: "new_region" } }] },
    ...beats,
  ] }],
  close: { summary: "Done.", focus: ["card"] },
} as unknown as AuthoringLesson);
const events = (name: string, authored: AuthoringLesson) => normalizeAuthoringLesson(authored, { lessonId: name, boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
const played = (name: string, content: Record<string, unknown>, beats: unknown[] = [], reducedMotion = true) => {
  const session = new BrowserLessonSession(events(name, lesson(content, beats)), new MemoryStore(), name, { reducedMotion });
  for (let index = 0; index < 50 && session.projection.status !== "completed"; index += 1) session.advance();
  return session;
};
const idOf = (session: BrowserLessonSession) => Object.keys(session.projection.board!.nodes).find((key) => session.projection.board!.nodes[key]!.kind === "component")!;
const cardOf = (session: BrowserLessonSession) => session.projection.board!.nodes[idOf(session)]!.content as unknown as ComponentCardState;
const sizeOf = (session: BrowserLessonSession) => JSON.stringify(measureSemanticNode(presentComponentNode(session.projection.board!.nodes[idOf(session)]!, { noSolution: "" })));

const CALLS = {
  ten: { component: "math/ten_frame@1", args: { first: 7, show_count: true, label: "Apples" } },
  five: { component: "math/ten_frame@1", args: { first: 3, frame_size: "5" } },
  bond: { component: "math/part_whole@1", args: { given: "parts", parts: [{ value: 6 }, { value: 4 }] } },
  missing: { component: "math/part_whole@1", args: { given: "whole_and_part", whole: 10, part: 6 } },
  groups: { component: "math/equal_groups@1", args: { groups: 3, size: 4, layout: "array" } },
  share: { component: "math/share@1", args: { total: 13, by: "groups", count: 4 } },
};

test("each counters component is drawn as a counters card; every adjustable parameter has a control; the card's size never follows the learner", () => {
  for (const [name, call] of Object.entries(CALLS)) {
    const session = played(name, call);
    const id = idOf(session);
    const node = presentComponentNode(session.projection.board!.nodes[id]!, { noSolution: "" });
    assert.equal(node.kind, "counters", name);
    assert.equal((node.content as { picture: string }).picture, call.component.slice(5, -2), name);
    const size = sizeOf(session);
    const definition = componentDefinition(call.component);
    const models = componentControlModels(session.projection.board);
    assert.deepEqual(models.map((model) => model.path), adjustableAddresses(definition, cardOf(session).args).map((address) => address.path), name);
    for (const model of models.filter((each) => !each.hidden)) {
      assert.ok(model.type === "boolean" || model.type === "integer", `${name} ${model.path}: a slider or a checkbox`);
      const values = model.type === "boolean" ? [true, false] : [model.min!, model.max!];
      for (const value of values) {
        session.changeStudentParameter(id, model.path, value, "mouse");
        assert.equal(sizeOf(session), size, `${name} ${model.path} = ${String(value)}: the card keeps its size`);
      }
    }
  }
});

test("ten frame taps: an empty cell, a counter and a crossed-out counter each change the parameter §5 names, logged as the control's change", () => {
  for (const call of [CALLS.ten, CALLS.five]) {
    const session = played(`tap-${"frame_size" in call.args ? call.args.frame_size : "10"}`, call);
    const id = idOf(session);
    assert.equal(session.studentCardLive(id), true, "live like the controls once the lesson is not changing it");
    const first = Number(call.args.first);
    const tapped = session.tapStudentCard(id, { kind: "empty", place: first });
    assert.ok("operation" in tapped);
    const operation = (tapped as unknown as { operation: { kind: string; target: unknown; before: unknown; after: unknown; input: string } }).operation;
    assert.deepEqual([operation.kind, operation.target, operation.before, operation.after], ["parameter_change", { kind: "component_parameter", node_id: id, path: "first" }, { value: first }, { value: first + 1 }]);
    session.tapStudentCard(id, { kind: "counter", place: 0 }, "touch");
    assert.equal(cardOf(session).args.crossed, 1);
    session.tapStudentCard(id, { kind: "crossed", place: first });
    assert.equal(cardOf(session).args.crossed, 0);
    // With a second colour, an empty cell adds to it.
    session.changeStudentParameter(id, "second", 2);
    session.tapStudentCard(id, { kind: "empty", place: 15 });
    assert.equal(cardOf(session).args.second, 3);
    // At 20 a tap does not move: past the control's limits, left alone.
    session.changeStudentParameter(id, "second", 0);
    session.changeStudentParameter(id, "first", 20);
    const before = session.studentOperations.length;
    assert.deepEqual(session.tapStudentCard(id, { kind: "empty", place: 30 }), { refused: "inert", message: "" });
    assert.equal(cardOf(session).args.first, 20);
    assert.equal(session.studentOperations.length, before, "nothing logged");
  }
  // Pictures with no taps are never live.
  const groups = played("groups-tap", CALLS.groups);
  assert.equal(groups.studentCardLive(idOf(groups)), false);
});

function tickElapsed(context: TestContext, duration: number): void {
  for (let elapsed = 0; elapsed < duration; elapsed += 16) context.mock.timers.tick(16);
}

test("ten frame taps are locked while the lesson plays its change of the card, as the controls are", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const session = new BrowserLessonSession(events("lock", lesson(CALLS.ten, [{ key: "g", say: "More.", actions: [{ do: "set", target: "card.first", value: 12 }] }])), new MemoryStore(), "lock", { reducedMotion: false });
  let frame;
  do frame = session.advance(); while (frame && !(frame.operation.type === "action.apply" && frame.operation.action?.op === "lesson.parameter.set"));
  const id = idOf(session);
  session.play();
  assert.deepEqual(session.lockedComponentCards, [id]);
  assert.equal(session.studentCardLive(id), false);
  assert.deepEqual(session.tapStudentCard(id, { kind: "empty", place: 15 }), { refused: "inert", message: "" });
  tickElapsed(context, 12_000);
  assert.deepEqual(session.lockedComponentCards, []);
  assert.equal(session.studentCardLive(id), true);
  assert.equal(cardOf(session).args.first, 12);
});
