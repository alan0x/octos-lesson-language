import test from "node:test";
import assert from "node:assert/strict";
import { deriveExecutionRequirements, normalizeAuthoringLesson, type AuthoringLesson } from "../src/index.js";

// Decision 0038: a practice queue on a task's availability.
function lesson(queue?: unknown): AuthoringLesson {
  return {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", title: "Queues", language: "en-US", goals: ["Practice"],
      variables: [{ as: "a", initial: 1, min: 0, max: 8, control: { kind: "slider", step: 1 } }],
      tasks: [{ as: "a-four", prompt: "Make a 4.", availability: { kind: "after_lesson", ...(queue === undefined ? {} : { queue }) },
        allowed_operations: [{ kind: "variable_change", variable: "a", controls: ["slider"] }],
        completion: { kind: "expression_target", expression: "a", value: 4, tolerance: .01 }, hints: ["Move the slider."] }],
    },
    steps: [{ key: "demo", purpose: "Show", beats: [{ key: "first", actions: [
      { do: "write", as: "prompt", kind: "text", role: "problem", content: { text: "Watch a" }, place: { relation: "new_region" } }] }] }],
    close: { summary: "Practice.", focus: ["prompt"] },
  } as unknown as AuthoringLesson;
}
const host = { lessonId: "q", boardId: "b", baseRevision: 0 };

test("a task with a queue needs student-tasks:queue (player 0.29.0); without one, nothing changes", () => {
  const queued = normalizeAuthoringLesson(lesson("lesson-2"), host);
  assert.equal((queued[0] as { lesson: { tasks: Array<{ availability: { queue?: string } }> } }).lesson.tasks[0]!.availability.queue, "lesson-2");
  const requirements = deriveExecutionRequirements(queued);
  assert.ok(requirements.requiredCapabilities.includes("student-tasks:queue"));
  assert.equal(requirements.minimumPlayerVersion, "0.29.0");
  const plain = deriveExecutionRequirements(normalizeAuthoringLesson(lesson(), host));
  assert.equal(plain.requiredCapabilities.includes("student-tasks:queue"), false);
  assert.notEqual(plain.minimumPlayerVersion, "0.29.0");
});

test("a queue must be an alias", () => {
  for (const queue of ["", "two words", 7]) assert.throws(() => normalizeAuthoringLesson(lesson(queue), host), Error, String(queue));
});
