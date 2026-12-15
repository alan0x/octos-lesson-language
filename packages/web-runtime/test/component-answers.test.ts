// Held-back answers in the web runtime (decision 0044): the ten frame's tap-then-answer chain (K2N-08), the fraction
// card's as-drawn answer (FR-05), the card fixed and its readouts masked while the box is open, the value written once it
// is answered, and the card's size the same throughout.
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAuthoringLesson, type AuthoringLesson, type ComponentCardState } from "../../core/src/index.js";
import type { PlaybackCheckpoint } from "../../player-core/src/index.js";
import { componentControlModels, presentComponentNode } from "../src/component-cards.js";
import { measureSemanticNode } from "../src/layout.js";
import { BrowserLessonSession, type PlaybackStore } from "../src/runtime.js";
import type { StudentOperationLog } from "../src/student-operations.js";
import type { StudentTaskProgressLog } from "../src/student-tasks.js";
import { uiText } from "../src/ui-localization.js";

class MemoryStore implements PlaybackStore {
  values = new Map<string, PlaybackCheckpoint>();
  operations: unknown; progress: unknown;
  load(key: string): PlaybackCheckpoint | undefined { return structuredClone(this.values.get(key)); }
  save(key: string, checkpoint: PlaybackCheckpoint): void { this.values.set(key, structuredClone(checkpoint)); }
  remove(key: string): void { this.values.delete(key); }
  loadStudentOperations(): unknown { return structuredClone(this.operations); }
  saveStudentOperations(_key: string, log: StudentOperationLog): void { this.operations = structuredClone(log); }
  removeStudentOperations(): void { this.operations = undefined; }
  loadStudentTaskProgress(): unknown { return structuredClone(this.progress); }
  saveStudentTaskProgress(_key: string, log: StudentTaskProgressLog): void { this.progress = structuredClone(log); }
  removeStudentTaskProgress(): void { this.progress = undefined; }
}

const lesson = (call: unknown, tasks: unknown[]): AuthoringLesson => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "en-US", title: "Cards", goals: ["Count"], tasks },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content: call, place: { relation: "new_region" } }] },
  ] }],
  close: { summary: "Done.", focus: ["card"] },
} as unknown as AuthoringLesson);
/** The card's measured size as the lesson leaves it, before any practice opens (the last size before completion). */
const lessonEndSizes = new Map<string, string>();
const session = (name: string, authored: AuthoringLesson, store = new MemoryStore()) => {
  const played = new BrowserLessonSession(normalizeAuthoringLesson(authored, { lessonId: name, boardId: "b", baseRevision: 0, regionIntent: "new_topic" }), store, name, { reducedMotion: true });
  for (let index = 0; index < 50 && played.projection.status !== "completed"; index += 1) {
    if (Object.values(played.projection.board?.nodes ?? {}).some((node) => node.kind === "component")) lessonEndSizes.set(name, sizeOf(played));
    played.advance();
  }
  return played;
};
const idOf = (played: BrowserLessonSession) => Object.keys(played.projection.board!.nodes).find((key) => played.projection.board!.nodes[key]!.kind === "component")!;
const cardOf = (played: BrowserLessonSession) => played.projection.board!.nodes[idOf(played)]!.content as unknown as ComponentCardState;
const sizeOf = (played: BrowserLessonSession) => JSON.stringify(measureSemanticNode(presentComponentNode(played.projection.board!.nodes[idOf(played)]!, { noSolution: "" })));

const tenCall = { component: "math/ten_frame@1", args: { first: 6, show_count: true } };
const crossTask = {
  as: "cross", prompt: "Take 4 away.", availability: { kind: "after_lesson" }, opens_with: [{ parameter: "first", value: 9 }],
  allowed_operations: [{ kind: "parameter_change", node: "card", parameter: "crossed" }],
  completion: { kind: "component_target", node: "card", parameter: "crossed", value: 4 },
};
const leftTask = {
  as: "left", prompt: "How many are left?", availability: { kind: "after_lesson" },
  anchor: "card", allowed_operations: [{ kind: "answer_entry" }], completion: { kind: "component_answer", node: "card", fact: "left" },
};

test("K2N-08: the frame opens on 9, four taps cross four out, the box opens with the counts off and the card fixed, 5 is right and the counts come back", () => {
  const store = new MemoryStore();
  const played = session("k2n08", lesson(tenCall, [crossTask, leftTask]), store);
  const id = idOf(played);
  assert.deepEqual([cardOf(played).args.first, cardOf(played).args.crossed ?? 0], [9, 0], "the target opens on the question's 9");
  const size = sizeOf(played);
  console.log(`# k2n08 card size: lesson end ${lessonEndSizes.get("k2n08")}, opened ${size}`);
  // The answer after it holds the counts off from the target's start (待定 5): no "Left 6" a tap before 5, and the
  // learner cannot switch them on; the counters still tap.
  assert.deepEqual([cardOf(played).args.show_count, cardOf(played).holding], [false, ["show_count"]]);
  const showCount = () => componentControlModels(played.projection.board).find((model) => model.path === "show_count")!;
  assert.equal(showCount().disabled, true);
  assert.equal(componentControlModels(played.projection.board).find((model) => model.path === "crossed")!.disabled, false);
  assert.equal(played.changeStudentParameter(id, "show_count", true, "mouse"), undefined);
  assert.equal(cardOf(played).args.show_count, false, "the held switch cannot be set");
  // Four taps on the last counters cross them out: the target is met by taps alone.
  for (const [index, place] of [8, 7, 6, 5].entries()) {
    const tapped = played.tapStudentCard(id, { kind: "counter", place });
    assert.ok("operation" in tapped, `tap ${place}`);
    if (index === 2) {
      const words = JSON.stringify(presentComponentNode(played.projection.board!.nodes[id]!, { noSolution: "" }));
      assert.ok(!/Left|剩下/u.test(words), "the counts stay off on the way to the target");
    }
  }
  assert.equal(played.studentTasks[0]!.status, "succeeded");
  // The box opens on the frame where the target left it: the counts are off, every control greyed, taps inert.
  assert.equal(played.studentTasks[1]!.available, true);
  assert.deepEqual([cardOf(played).args.crossed, cardOf(played).args.show_count], [4, false]);
  assert.ok(cardOf(played).answering);
  assert.ok(componentControlModels(played.projection.board).every((model) => model.disabled), "every control greyed");
  assert.equal(played.studentCardLive(id), false);
  assert.deepEqual(played.tapStudentCard(id, { kind: "counter", place: 4 }), { refused: "inert", message: "" });
  assert.equal(played.changeStudentParameter(id, "crossed", 5, "mouse"), undefined);
  assert.equal(cardOf(played).args.crossed, 4, "the picture never changes under the typed answer");
  assert.equal(sizeOf(played), size, "the card keeps its size while the box is open");
  // A reload while the box is open opens it again on the same fixed card.
  const midway = session("k2n08", lesson(tenCall, [crossTask, leftTask]), store);
  assert.deepEqual([cardOf(midway).args.crossed, cardOf(midway).args.show_count, Boolean(cardOf(midway).answering)], [4, false, true]);
  assert.equal(midway.studentCardLive(id), false);
  // A wrong answer leaves it fixed; 5 is right, and the counts are written again.
  played.submitStudentAnswer("left", "6");
  assert.equal(played.studentTasks[1]!.status, "in_progress");
  assert.ok(cardOf(played).answering);
  played.submitStudentAnswer("left", "5");
  assert.equal(played.studentTasks[1]!.status, "succeeded");
  assert.equal(cardOf(played).args.show_count, true);
  assert.equal(cardOf(played).answering, undefined);
  assert.equal(sizeOf(played), size, "the card keeps its size once answered");
  assert.ok(componentControlModels(played.projection.board).some((model) => !model.disabled), "the card is free again");
  // A reload reads back the answered card.
  const restored = session("k2n08", lesson(tenCall, [crossTask, leftTask]), store);
  assert.deepEqual(restored.studentTasks.map((task) => task.status), ["succeeded", "succeeded"]);
  assert.equal(cardOf(restored).answering, undefined);
});

test("FR-05: 12/3 opens with the fraction off and the numerator's readout '?'; 4 is a mistake of form, 12/3 is right and revealed", () => {
  const partsCall = { component: "math/fraction_parts@1", args: { numerator: 3, denominator: 4 } };
  const task = {
    as: "shaded", prompt: "What fraction is shaded?", availability: { kind: "after_lesson" },
    opens_with: [{ parameter: "numerator", value: 12 }, { parameter: "denominator", value: 3 }],
    anchor: "card", allowed_operations: [{ kind: "answer_entry" }], completion: { kind: "component_answer", node: "card", fact: "fraction" },
  };
  const played = session("fr05", lesson(partsCall, [task]));
  // The opening widens the frame as a lesson's set of 12/3 would (decision 0044 待定 1): one whole at the lesson's end,
  // four once the task opens; then the size holds while the box is open and once it is answered.
  const lessonEnd = JSON.parse(lessonEndSizes.get("fr05")!) as { width: number; height: number };
  const opened = JSON.parse(sizeOf(played)) as { width: number; height: number };
  assert.ok(opened.width >= lessonEnd.width && opened.height >= lessonEnd.height, `${JSON.stringify(lessonEnd)} -> ${JSON.stringify(opened)}`);
  console.log(`# fr05 card size: lesson end ${JSON.stringify(lessonEnd)}, opened ${JSON.stringify(opened)}`);
  const models = componentControlModels(played.projection.board);
  assert.deepEqual([cardOf(played).args.numerator, cardOf(played).args.denominator, cardOf(played).args.reveal], [12, 3, false]);
  assert.equal(models.find((model) => model.path === "numerator")!.valueText, "?");
  assert.notEqual(models.find((model) => model.path === "denominator")!.valueText, "?");
  assert.ok(models.every((model) => model.disabled));
  const size = sizeOf(played);
  played.submitStudentAnswer("shaded", "4");
  assert.equal(played.studentTasks[0]!.status, "in_progress");
  assert.equal(played.studentTasks[0]!.attempts.at(-1)!.succeeded, false);
  played.submitStudentAnswer("shaded", "12/3");
  assert.equal(played.studentTasks[0]!.status, "succeeded");
  assert.equal(cardOf(played).args.reveal, true);
  assert.equal(sizeOf(played), size);
  assert.notEqual(componentControlModels(played.projection.board).find((model) => model.path === "numerator")!.valueText, "?");
});

test("FR-06 chain: the cut's target opens with the answer held off; a reload mid-target and a retry keep it held", () => {
  const partsCall = { component: "math/fraction_parts@1", args: { numerator: 3, denominator: 4 } };
  const cut = {
    as: "cut", prompt: "Cut each half into 4.", availability: { kind: "after_lesson" }, opens_with: [{ parameter: "numerator", value: 1 }, { parameter: "denominator", value: 2 }],
    allowed_operations: [{ kind: "parameter_change", node: "card", parameter: "split" }], completion: { kind: "component_target", node: "card", parameter: "split", value: 4 },
  };
  const recut = { as: "recut", prompt: "What fraction is shaded now?", availability: { kind: "after_lesson" }, anchor: "card", allowed_operations: [{ kind: "answer_entry" }], completion: { kind: "component_answer", node: "card", fact: "recut" } };
  const store = new MemoryStore();
  const played = session("fr06", lesson(partsCall, [cut, recut]), store);
  const id = idOf(played);
  assert.deepEqual([cardOf(played).args.reveal, cardOf(played).holding], [false, ["reveal"]]);
  const model = (path: string) => componentControlModels(played.projection.board).find((each) => each.path === path)!;
  assert.deepEqual([model("reveal").disabled, model("split").disabled], [true, false]);
  // On the way to 4: the card writes no 2/4.
  played.changeStudentParameter(id, "split", 2, "mouse");
  assert.equal(cardOf(played).args.split, 2);
  assert.equal(cardOf(played).args.reveal, false);
  assert.equal(played.changeStudentParameter(id, "reveal", true, "mouse"), undefined);
  assert.equal(cardOf(played).args.reveal, false);
  // A reload mid-target: still held.
  const midway = session("fr06", lesson(partsCall, [cut, recut]), store);
  assert.deepEqual([cardOf(midway).args.reveal, cardOf(midway).holding], [false, ["reveal"]]);
  // A retry opens the target again, held.
  played.retryStudentTask("cut");
  assert.deepEqual([cardOf(played).args.split ?? 1, cardOf(played).args.reveal, cardOf(played).holding], [1, false, ["reveal"]]);
  played.changeStudentParameter(id, "split", 4, "mouse");
  assert.equal(played.studentTasks[0]!.status, "succeeded");
  // The box opens: split masked with no position; the held switch now the answer's own.
  assert.ok(cardOf(played).answering);
  assert.equal(cardOf(played).holding, undefined);
  assert.deepEqual([model("split").valueText, model("split").masked], ["?", true]);
  assert.equal(model("numerator").masked, undefined);
  played.submitStudentAnswer("recut", "1/2");
  assert.equal(played.studentTasks[1]!.attempts.at(-1)!.succeeded, false);
  played.submitStudentAnswer("recut", "4/8");
  assert.equal(played.studentTasks[1]!.status, "succeeded");
  assert.deepEqual([cardOf(played).args.reveal, model("split").masked], [true, undefined]);
});

test("K2N-20: 10 and 3 open on a second frame within the card's room: the card keeps the lesson's size through the answer", () => {
  const twoColours = { ...crossTask, opens_with: [{ parameter: "first", value: 10 }, { parameter: "second", value: 3 }] };
  const played = session("k2n20", lesson(tenCall, [twoColours, leftTask]));
  const id = idOf(played);
  const opened = sizeOf(played);
  console.log(`# k2n20 card size: lesson end ${lessonEndSizes.get("k2n20")}, opened ${opened}`);
  assert.equal(cardOf(played).frame.frames, 2, "13 counters fill a second frame");
  assert.equal(opened, lessonEndSizes.get("k2n20"), "a counters card keeps its room (decision 0035): the second frame does not grow it");
  for (const place of [12, 11, 10, 9]) played.tapStudentCard(id, { kind: "counter", place });
  assert.equal(played.studentTasks[0]!.status, "succeeded");
  assert.equal(sizeOf(played), opened);
  played.submitStudentAnswer("left", "9");
  assert.equal(played.studentTasks[1]!.status, "succeeded");
  assert.equal(sizeOf(played), opened);
});

test("the words beside each pilot's box have English", () => {
  for (const source of ["剩下几个", "再放几个凑满十", "一共几个", "涂色部分是几分之几", "每份再切开后是几分之几"]) {
    assert.notEqual(uiText("en-US", source), source, source);
  }
});
