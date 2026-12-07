// Practice targets on a component card's parameter (decision 0032 amendment 3): the shared check's table, the
// validator's refusals in task order, where a task opens, and the player version it needs.
import test from "node:test";
import assert from "node:assert/strict";
import {
  callComponent, checkComponentTarget, componentTargetMet, componentTaskStart, deriveExecutionRequirements, normalizeAuthoringLesson,
  openComponentTask, reduceCanonicalEvents, setComponentParameter, validateAuthoringLesson,
  type AuthoringLesson, type ComponentCardState,
} from "../src/index.js";

const host = { lessonId: "l", boardId: "b", baseRevision: 0, regionIntent: "new_topic" as const };
const fruitCall = {
  component: "shared/bar_chart@1",
  args: { value_label: "Votes", rows: [{ label: "apples", value: 7 }, { label: "bananas", value: 9 }, { label: "oranges", value: 4 }], shown: 1 },
};
const solutionCall = { component: "math/number_line_solution@1", args: { relation: "a<x<b", a: 1, b: 5 } };
const chart = () => callComponent(fruitCall);
const line = () => callComponent(solutionCall);

test("the shared check: an adjustable parameter, a value of its type within the control's range and on its steps, not already shown", () => {
  // The chart's axis runs 0 to 10 in whole steps; the solution line's range is -1 to 7.
  const rows: Array<[ComponentCardState, string, unknown, true | string]> = [
    [chart(), "rows.r2.value", 6, true],
    [chart(), "rows.r2.value", 10, true],
    [chart(), "shown", 3, true],
    [chart(), "show_mean", true, true],
    [chart(), "rows.r2.value", 9, "already"],
    [chart(), "shown", 1, "already"],
    [chart(), "rows.r2.value", 12, "range"],
    [chart(), "rows.r2.value", -1, "range"],
    [chart(), "shown", 4, "range"],
    [chart(), "rows.r2.value", 5.5, "step"],
    [chart(), "rows.r2.value", "six", "type"],
    [chart(), "show_mean", 1, "type"],
    [chart(), "rows.r2.label", "pears", "parameter"],
    [chart(), "rows.r9.value", 3, "parameter"],
    [chart(), "value_label", "People", "parameter"],
    [chart(), "colour", "red", "parameter"],
    [line(), "a", 2, true],
    [line(), "relation", "a<=x<b", true],
    [line(), "a", 1, "already"],
    [line(), "a", 9, "range"],
    [line(), "relation", "x<a", "range"],
    [line(), "a", 2.5, "step"],
  ];
  for (const [card, path, value, expected] of rows) {
    const verdict = checkComponentTarget(card, path, value);
    assert.equal(verdict === true ? true : verdict.code, expected, `${card.component} ${path} = ${JSON.stringify(value)}`);
    if (verdict !== true) assert.ok(verdict.reason.length > 0);
  }
  // A one-bound form has no control for b.
  const oneBound = callComponent({ component: "math/number_line_solution@1", args: { relation: "x<a", a: 3 } });
  assert.equal((checkComponentTarget(oneBound, "b", 4) as { code: string }).code, "range");
  // A lesson value halfway between two steps shows neither (review of #158).
  const halfway = callComponent({ ...fruitCall, args: { ...fruitCall.args, rows: [{ label: "apples", value: 7 }, { label: "bananas", value: 9.5 }] } });
  assert.equal(checkComponentTarget(halfway, "rows.r2.value", 9), true);
  assert.equal(checkComponentTarget(halfway, "rows.r2.value", 10), true);
  // An unset shown stands for every row: all three is already shown.
  const all = callComponent({ ...fruitCall, args: { ...fruitCall.args, shown: undefined } });
  assert.equal((checkComponentTarget(all, "shown", 3) as { code: string }).code, "already");
});

test("a number counts as met less than half its control's step away; anything else exactly", () => {
  const card = chart();
  const moved = (value: number) => ({ ...card, args: { ...card.args, rows: (card.args.rows as Array<Record<string, unknown>>).map((row) => row.name === "r2" ? { ...row, value } : row) } }) as ComponentCardState;
  assert.equal(componentTargetMet(moved(6.4), "rows.r2.value", 6), true);
  assert.equal(componentTargetMet(moved(6.6), "rows.r2.value", 6), false);
  assert.equal(componentTargetMet(moved(6.5), "rows.r2.value", 6), false);
  assert.equal(componentTargetMet(card, "show_mean", false), true);
  assert.equal(componentTargetMet(card, "shown", 2), false);
  assert.equal(componentTargetMet(card, "rows.r9.value", 9), false);
});

test("a task opens on the lesson's last values with the earlier targets applied, the learner's values gone, the frame kept", () => {
  let card = chart();
  const state = reduceCanonicalEvents(normalizeAuthoringLesson(lesson([]), host));
  let board = setComponentParameter(state, "l:node:chart", "rows.r1.value", 2);
  card = board.nodes["l:node:chart"]!.content as unknown as ComponentCardState;
  assert.deepEqual(card.moved, ["rows.r1.value"]);
  board = openComponentTask(board, "l:node:chart", [{ parameter: "rows.r2.value", value: 6 }]);
  const opened = board.nodes["l:node:chart"]!.content as unknown as ComponentCardState;
  assert.deepEqual((opened.args.rows as Array<{ value: number }>).map((row) => row.value), [7, 6, 4]);
  assert.deepEqual(opened.moved, []);
  assert.deepEqual(opened.frame, card.frame);
  assert.deepEqual(opened.lesson_args, card.lesson_args, "the lesson's last values stay the lesson's");
  assert.deepEqual(componentTaskStart(card, []).args, card.lesson_args);
});

function lesson(tasks: unknown[], beats: unknown[] = [], extra: unknown[] = []): AuthoringLesson {
  return {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Charts", goals: ["Read a chart"], ...(tasks.length ? { tasks } : {}) },
    steps: [{ key: "s", purpose: "Look", beats: [
      { key: "show", say: "Here is the chart.", actions: [
        { do: "write", as: "chart", kind: "component", role: "main_visual", content: fruitCall, place: { relation: "new_region" } },
        ...extra,
      ] },
      ...beats,
    ] }],
    close: { summary: "Done.", focus: ["chart"] },
  } as unknown as AuthoringLesson;
}
const target = (as: string, parameter: string, value: unknown, node = "chart") => ({
  as, prompt: "Make it so.", availability: { kind: "after_lesson" }, hints: ["Use the chart."],
  allowed_operations: [{ kind: "parameter_change", node, parameter }],
  completion: { kind: "component_target", node, parameter, value },
});
const refusal = (document: AuthoringLesson): string => {
  try { validateAuthoringLesson(document); } catch (error) { return (error as Error).message; }
  return "accepted";
};

test("a component target validates, normalizes to the card's node, and needs player 0.27.0", () => {
  const document = lesson([target("bananas", "rows.r2.value", 6), target("more", "shown", 3)]);
  validateAuthoringLesson(document);
  const events = normalizeAuthoringLesson(document, host);
  const tasks = (events[0] as { lesson: { tasks: Array<{ completion: { node: string }; allowed_operations: Array<{ node: string }> }> } }).lesson.tasks;
  assert.equal(tasks[0]!.completion.node, "l:node:chart");
  assert.equal(tasks[0]!.allowed_operations[0]!.node, "l:node:chart");
  const requirements = deriveExecutionRequirements(events);
  assert.ok(requirements.requiredCapabilities.includes("student-tasks:component_target"));
  assert.equal(requirements.minimumPlayerVersion, "0.27.0");
});

test("the validator refuses a target the task could not run, judged on the card where it opens, in task order", () => {
  // Already shown where the lesson leaves the card: the lesson's own set made it so.
  assert.match(refusal(lesson([target("t", "shown", 3)], [{ key: "more", say: "All of them.", actions: [{ do: "set", target: "chart.shown", value: 3 }] }])), /already shows/);
  // A later task opens from the earlier target: the same target again is already shown.
  assert.match(refusal(lesson([target("a", "rows.r2.value", 6), target("b", "rows.r2.value", 6)])), /already shows/);
  // A lesson set widens nothing the learner can reach: past the axis is out of range.
  assert.match(refusal(lesson([target("t", "rows.r2.value", 40)])), /can be set to 0 to 10/);
  assert.match(refusal(lesson([target("t", "rows.r2.value", 5.5)])), /steps of 1/);
  assert.match(refusal(lesson([target("t", "rows.r2.label", "pears")])), /fixed once the component is called/);
  assert.match(refusal(lesson([target("t", "shown", 3, "nothing")])), /component card the lesson writes/);
  // Exactly one operation: this parameter on this card.
  const wrongOperation = { ...target("t", "shown", 3), allowed_operations: [{ kind: "parameter_change", node: "chart", parameter: "show_mean" }] };
  assert.match(refusal(lesson([wrongOperation])), /exactly one operation/);
  // A practice start is for lesson numbers.
  assert.match(refusal(lesson([{ ...target("t", "shown", 3), start: { kind: "practice", variables: [] } }])), /Practice starts/);
  // The second card's target starts from its own lesson values, not the first card's targets.
  assert.equal(refusal(lesson([target("a", "shown", 3), target("b", "a", 2, "line")], [], [
    { do: "write", as: "line", kind: "component", role: "main_visual", content: solutionCall, place: { relation: "below", anchor: "chart" } },
  ])), "accepted");
});
