// Component calls (decision 0032): signature checks, set addresses, one card recomputed per set, P7, the two
// pilots' truth tables (spec D2), and execution requirements.
import test from "node:test";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import {
  COMPONENT_KIND, FIRST_PARTY_COMPONENTS, FIRST_PARTY_EXTENSIONS, OLL_EXECUTION_FEATURES, compareExecutionVersions, OLL_PLAYER_EXECUTION_VERSION,
  adjustableAddresses, applyLearnerSet, assertAuthoringSchema, learnerCanSet, callComponent, checkComponentArgs, componentDefinition, componentSignature,
  checkComponentTarget, deriveExecutionRequirements, normalizeAuthoringLesson, parameterLimits, planLessonSet, reduceCanonicalEvents,
  setComponentParameter, setLessonVariable, validateAuthoringLesson, componentFeatures, componentParameterFeature, componentParameterUses, componentCardFacts,
  type AuthoringLesson, type ComponentCardState, type ComponentDefinition, type JsonObject,
} from "../src/index.js";
import { BAR_CHART_COMPONENT, planDataChart, validateDataChartContent } from "../../plugin-shared/src/index.js";
import { NUMBER_LINE_SOLUTION_COMPONENT, SOLUTION_FORM_NAMES, SOLUTION_FORMS } from "../../plugin-math/src/number-line-solution-component.js";
import { planNumberLineTicks, validateNumberLineContent } from "../../plugin-math/src/number-line.js";

const host = { lessonId: "l", boardId: "b", baseRevision: 0, regionIntent: "new_topic" as const };
const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };

const fruitCall = {
  component: "shared/bar_chart@1",
  args: { value_label: "Votes", rows: [{ label: "apples", value: 7 }, { label: "bananas", value: 9 }, { label: "oranges", value: 4 }], shown: 1 },
};
const solutionCall = { component: "math/number_line_solution@1", args: { relation: "a<x<b", a: 1, b: 5 } };

function lesson(beats: unknown[], extraWrites: unknown[] = [], variables: unknown[] = []): AuthoringLesson {
  return {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Charts", goals: ["Read a chart"], ...(variables.length ? { variables } : {}) },
    steps: [{ key: "s", purpose: "Look", beats: [
      { key: "show", say: "Here is the chart.", actions: [
        { do: "write", as: "chart", kind: "component", role: "main_visual", content: fruitCall, place: { relation: "new_region" } },
        ...extraWrites,
      ] },
      ...beats,
    ] }],
    close: { summary: "Done.", focus: ["chart"] },
  } as unknown as AuthoringLesson;
}
const beat = (key: string, ...actions: unknown[]) => ({ key, say: "Look.", actions });
const reduce = (document: AuthoringLesson) => reduceCanonicalEvents(normalizeAuthoringLesson(document, host));
const cardOf = (state: ReturnType<typeof reduce>, id = "l:node:chart") => state.nodes[id]!.content as unknown as ComponentCardState;

test("the static list holds the two pilots, the data-chart family, counters and groups, the tape family, the fraction models, the number line family and the clocks, time lines and coins, and the measuring scale; each signature exports as JSON", () => {
  assert.deepEqual(FIRST_PARTY_COMPONENTS.map((definition) => `${definition.id}@${definition.major}`), ["shared/bar_chart@1", "math/number_line_solution@1", "shared/line_graph@1", "shared/picture_graph@1", "shared/dot_plot@1", "shared/scatter_plot@1",
    "math/ten_frame@1", "math/part_whole@1", "math/equal_groups@1", "math/share@1", "math/compare_bars@1", "math/unit_bars@1", "math/ratio_table@1",
    "math/fraction_parts@1", "math/fraction_strips@1", "math/hundred_grid@1",
    "math/number_line_steps@1", "math/number_line_skips@1", "math/number_line_points@1", "math/number_line_names@1",
    "math/clock@1", "math/time_line@1", "math/coins@1",
    "math/ruler@1", "math/scale_reading@1", "math/protractor@1",
    "math/area_model@1", "math/algebra_tiles@1",
    "math/fraction_product@1",
    "math/balance@1",
    "math/chance@1", "math/sample_space@1", "math/venn@1", "math/two_way@1"]);
  const signature = componentSignature(BAR_CHART_COMPONENT);
  assert.equal(signature.component, "shared/bar_chart@1");
  assert.deepEqual(JSON.parse(JSON.stringify(signature)), signature);
  assert.throws(() => componentDefinition("shared/bar_chart@2"), /Unknown component 'shared\/bar_chart@2'/);
  assert.throws(() => componentDefinition("bar chart"), /<plugin>\/<name>@<major>/);
});

test("a call is checked against its signature: required, type, allowed values, unknown names", () => {
  const check = (args: unknown) => checkComponentArgs(BAR_CHART_COMPONENT, args, "args", failing);
  // A required parameter is written: its default never stands in (spec P6).
  assert.throws(() => check({ rows: fruitCall.args.rows }), /value_label' is required/);
  assert.throws(() => check({ ...fruitCall.args, shown: 1.5 }), /'shown' is a whole number/);
  assert.throws(() => check({ ...fruitCall.args, show_mean: "yes" }), /'show_mean' is true or false/);
  assert.throws(() => check({ ...fruitCall.args, rows: [] }), /1 to 12 rows/);
  assert.throws(() => check({ ...fruitCall.args, rows: [{ label: "a", value: 2e6 }] }), /at most 1000000/);
  assert.throws(() => check({ ...fruitCall.args, colour: "red" }), /has no parameter 'colour'; its parameters: rows, value_label/);
  assert.throws(() => check({ ...fruitCall.args, rows: [{ label: "a", value: 1, colour: "red" }] }), /has no 'colour'/);
  // The component's own rule: as many bars shown as there are rows at most.
  assert.throws(() => check({ ...fruitCall.args, shown: 4 }), /shown is at most the number of rows \(3\)/);
  const solution = (args: unknown) => checkComponentArgs(NUMBER_LINE_SOLUTION_COMPONENT, args, "args", failing);
  assert.throws(() => solution({ relation: "a<x<b", a: 1 }), /two bounds: give b/);
  assert.throws(() => solution({ relation: "x>a|x<b", a: 1, b: 2 }), /'relation' is one of/);
  assert.deepEqual(solution({ relation: "x>a", a: 1 }), { relation: "x>a", a: 1 });
});

test("rows are named by position when left out; a name is short ASCII and used once (owner 2026-12-06)", () => {
  const check = (rows: unknown[]) => checkComponentArgs(BAR_CHART_COMPONENT, { value_label: "n", rows }, "args", failing).rows as JsonObject[];
  assert.deepEqual(check([{ label: "a", value: 1 }, { label: "b", value: 2 }]).map((row) => row.name), ["r1", "r2"]);
  assert.deepEqual(check([{ name: "apples", label: "a", value: 1 }, { label: "b", value: 2 }]).map((row) => row.name), ["apples", "r2"]);
  assert.throws(() => check([{ name: "Äpfel", label: "a", value: 1 }]), /short lower-case ASCII/);
  assert.throws(() => check([{ name: "x", label: "a", value: 1 }, { name: "x", label: "b", value: 2 }]), /'x' is used twice/);
  // A row left unnamed whose place name is another row's own.
  assert.throws(() => check([{ label: "a", value: 1 }, { name: "r1", label: "b", value: 2 }]), /Row 1 has no name, and 'r1' is another row's/);
});

test("a component lesson validates and normalizes to the call with every row named", () => {
  const document = lesson([beat("more", { do: "set", target: "chart.shown", value: 2 }, { do: "set", target: "chart.rows.r2.value", value: 12 })]);
  assertAuthoringSchema(document);
  validateAuthoringLesson(document);
  const events = normalizeAuthoringLesson(document, host);
  const create = events[1]!.step!.beats[0]!.stage.during_speech[0]!;
  assert.deepEqual(Object.keys(create.node!.content), ["component", "args"]);
  assert.deepEqual((create.node!.content.args.rows as JsonObject[]).map((row) => row.name), ["r1", "r2", "r3"]);
  const set = events[1]!.step!.beats[1]!.stage.during_speech[1]!;
  assert.equal(set.op, "lesson.parameter.set");
  assert.deepEqual(set.target, { node_id: "l:node:chart" });
  assert.deepEqual(set.parameter, { path: "rows.r2.value", value: 12, easing: "linear", duration_intent: "normal" });
  const card = cardOf(reduceCanonicalEvents(events));
  assert.equal(card.args.shown, 2);
  assert.equal((card.args.rows as JsonObject[])[1]!.value, 12);
  assert.deepEqual(card.lesson_args, card.args);
  assert.deepEqual(card.moved, []);
  // 12 leaves the planned axis: the frame widened and the record says so (spec D2); the argument is the lesson's.
  assert.equal(card.settled?.length, 1);
  assert.equal(card.settled![0]!.field, "axis");
  assert.ok((card.frame.axis as JsonObject).max >= 12);
});

test("a set names a component card of the lesson and an adjustable parameter", () => {
  const refuses = (actions: unknown[], pattern: RegExp, extraWrites: unknown[] = []) =>
    assert.throws(() => validateAuthoringLesson(lesson([beat("b", ...actions)], extraWrites)), pattern);
  refuses([{ do: "set", target: "chart", value: 2 }], /names the card and its parameter/);
  refuses([{ do: "set", target: "nothing.shown", value: 2 }], /'nothing' is not defined/);
  refuses([{ do: "set", target: "note.text", value: 2 }], /'note' is not a component card/,
    [{ do: "write", as: "note", kind: "text", role: "note", content: { text: "Hi" }, place: { relation: "below", anchor: "chart" } }]);
  // Hidden parameters are fixed once the component is called (spec question 1).
  refuses([{ do: "set", target: "chart.value_label", value: "Count" }], /fixed once the component is called/);
  refuses([{ do: "set", target: "chart.rows.r2.label", value: "pears" }], /fixed once the component is called/);
  refuses([{ do: "set", target: "chart.rows.r9.value", value: 3 }], /No row 'r9'/);
  refuses([{ do: "set", target: "chart.colour", value: 3 }], /No parameter 'colour'/);
  refuses([{ do: "set", target: "chart.shown", value: "two" }], /'shown' is a finite number/);
  refuses([{ do: "set", target: "chart.shown", value: 4 }], /shown is at most the number of rows/);
  // A component card is changed by its parameters only.
  refuses([{ do: "revise", target: "chart", content: fruitCall, reason: "more" }], /not revised: set its parameters/);
  assert.throws(() => validateAuthoringLesson(lesson([], [{ do: "write", as: "c2", kind: "component", role: "main_visual", content: { ...fruitCall, bindings: [] }, place: { relation: "new_region" } }])),
    /content is its component and args, not 'bindings'/);
});

test("a set before its card is written is refused in playback order", () => {
  const document = lesson([]);
  (document.steps[0]!.beats[0]!.actions as unknown[]).push({ do: "set", when: "before_speech", target: "chart.shown", value: 2 });
  assert.throws(() => validateAuthoringLesson(document), /set before it is written/);
});

test("a set recomputes its own card only; a lesson number leaves component cards as they are", () => {
  const other = { do: "write", as: "line", kind: "component", role: "main_visual", content: solutionCall, place: { relation: "below", anchor: "chart" } };
  const variables = [{ as: "n", initial: 1, min: 0, max: 5 }];
  const before = reduce(lesson([], [other], variables));
  const after = reduce(lesson([beat("b", { do: "set", target: "chart.show_mean", value: true })], [other], variables));
  assert.deepEqual(after.nodes["l:node:line"], before.nodes["l:node:line"]);
  assert.notDeepEqual(after.nodes["l:node:chart"], before.nodes["l:node:chart"]);
  const moved = setLessonVariable(before, "n", 4);
  assert.deepEqual(moved.nodes["l:node:chart"], before.nodes["l:node:chart"]);
  assert.deepEqual(moved.nodes["l:node:line"], before.nodes["l:node:line"]);
});

test("the learner sets a parameter within its control's limits, through the same entry", () => {
  const state = reduce(lesson([]));
  const moved = setComponentParameter(state, "l:node:chart", "rows.r1.value", 3);
  assert.equal((cardOf(moved).args.rows as JsonObject[])[0]!.value, 3);
  assert.deepEqual(cardOf(moved).moved, ["rows.r1.value"]);
  assert.equal((cardOf(moved).lesson_args.rows as JsonObject[])[0]!.value, 7);
  // The axis is the frame: a learner's value never re-plans it.
  assert.deepEqual(cardOf(moved).frame, cardOf(state).frame);
  assert.equal(cardOf(state).args.shown, 1);
  assert.throws(() => setComponentParameter(state, "l:node:chart", "shown", 4), /cannot be set to 4/);
  assert.throws(() => setComponentParameter(state, "l:node:chart", "value_label", "n"), /fixed once the component is called/);
  assert.throws(() => setComponentParameter(state, "l:node:chart", "rows.r1.value", 1000), /cannot be set to 1000/);
  assert.equal(cardOf(setComponentParameter(state, "l:node:chart", "shown", 3)).args.shown, 3);
  assert.deepEqual(parameterLimits(BAR_CHART_COMPONENT, cardOf(state), "shown"), { type: "integer", min: 0, max: 3 });
  assert.deepEqual(adjustableAddresses(BAR_CHART_COMPONENT, cardOf(state).args).map((address) => address.path),
    ["rows.r1.value", "rows.r2.value", "rows.r3.value", "shown", "show_values", "show_mean", "show_median", "show_table"]);
});

/** A test component whose rule is a < b, for P7's branches. */
const ORDERED: ComponentDefinition = {
  id: "test/ordered", major: 1, feature: "plugin:test/ordered@1", plugin: { id: "test", version: "0.1.0" }, meaning: "two ordered numbers",
  signature: [
    { name: "a", meaning: "the smaller", type: "number", required: true, access: "adjustable" },
    { name: "b", meaning: "the larger", type: "number", required: true, access: "adjustable" },
  ],
  valid: (args) => (Number(args.a) < Number(args.b) ? true : { reason: "a is smaller than b" }),
  settle: (_args, previous) => ({ frame: previous ?? { min: 0, max: 10 }, records: [] }),
  limits: () => ({ type: "number", min: 0, max: 10, step: 1 }),
  derive: (args) => ({ a: args.a, b: args.b }),
};
const ordered = (a: number, b: number) => callComponent({ component: "test/ordered@1", args: { a, b } }, "content", failing, [ORDERED]);

test("P7: with no learner values, the lesson's set starts from its own last values", () => {
  const change = planLessonSet(ORDERED, ordered(2, 6), "a", 3);
  assert.deepEqual(change.start, { a: 2, b: 6 });
  assert.deepEqual(change.end, { a: 3, b: 6 });
  assert.deepEqual(change.reset, []);
});

test("P7: a learner value the lesson's change leaves valid is kept", () => {
  const card = applyLearnerSet(ORDERED, ordered(2, 6), "b", 8);
  const change = planLessonSet(ORDERED, card, "a", 5);
  assert.deepEqual(change.start, { a: 2, b: 8 });
  assert.deepEqual(change.end, { a: 5, b: 8 });
  assert.deepEqual(change.reset, []);
  assert.deepEqual(change.card.moved, ["b"]);
  assert.deepEqual(change.card.lesson_args, { a: 5, b: 6 });
});

test("P7: when the change with the learner's values is not valid, the learner's values return to the lesson's first", () => {
  // The lesson has (2, 6); the learner moves b to 4 (valid); the lesson sets a = 5: (5, 4) is not valid.
  const card = applyLearnerSet(ORDERED, ordered(2, 6), "b", 4);
  const change = planLessonSet(ORDERED, card, "a", 5);
  assert.deepEqual(change.reset, ["b"]);
  assert.deepEqual(change.start, { a: 2, b: 6 });
  assert.deepEqual(change.end, { a: 5, b: 6 });
  assert.deepEqual(change.card.moved, []);
  // The lesson setting the very parameter the learner moved takes it back as the lesson's.
  const same = planLessonSet(ORDERED, applyLearnerSet(ORDERED, ordered(2, 6), "a", 1), "a", 3);
  assert.deepEqual(same.end, { a: 3, b: 6 });
  assert.deepEqual(same.card.moved, []);
});

test("the learner cannot set an invalid combination", () => {
  assert.throws(() => applyLearnerSet(ORDERED, ordered(2, 6), "a", 7, failing), /a is smaller than b/);
});

test("a host asks whether the learner's control can set a value, without failing", () => {
  assert.equal(learnerCanSet(ORDERED, ordered(2, 6), "a", 3), true);
  assert.equal(learnerCanSet(ORDERED, ordered(2, 6), "a", 7), false, "not a valid combination");
  assert.equal(learnerCanSet(ORDERED, ordered(2, 6), "a", 11), false, "past the control's limits");
  assert.equal(learnerCanSet(ORDERED, ordered(2, 6), "a", "3"), false, "not a number");
  assert.equal(learnerCanSet(ORDERED, ordered(2, 6), "c", 1), false, "no such parameter");
});

// --- Bar chart truth table (spec D2) ---

const rowSets: Record<string, number[]> = {
  one: [5], three: [7, 9, 4], negative: [-3, 4, 0], decimals: [1.5, 2.25, 0.75], large: [1200, 5400, 300],
  twelve: [3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8],
};

test("bar chart: every shown count and switch draws a chart the data chart program accepts", () => {
  let cases = 0;
  for (const [name, values] of Object.entries(rowSets)) {
    const rows = values.map((value, index) => ({ label: `${name} ${index + 1}`, value }));
    for (const shown of [undefined, 0, 1, values.length]) {
      for (const flags of [0, 1, 2, 3, 4, 5, 6, 7]) {
        const args = {
          value_label: "Count", rows, ...(shown === undefined ? {} : { shown }),
          show_values: Boolean(flags & 1), show_mean: Boolean(flags & 2), show_median: Boolean(flags & 4),
        };
        const card = callComponent({ component: "shared/bar_chart@1", args }, "content", failing);
        assert.deepEqual(card.args, checkComponentArgs(BAR_CHART_COMPONENT, args, "args", failing), "settle never changes the arguments");
        const chart = card.derived.chart as JsonObject;
        validateDataChartContent(chart, `${name}/${shown}/${flags}`, failing);
        const plan = planDataChart(chart);
        const drawn = shown ?? values.length;
        assert.equal(plan.shown, drawn);
        const partial = (flags & 6) !== 0 && drawn > 0 && drawn < values.length;
        assert.equal(card.derived.statistics_of, partial ? drawn : undefined, `${name}/${shown}/${flags}`);
        if (plan.chart === "bar" && drawn > 0 && flags & 2) assert.ok(plan.mean, "the mean of the bars drawn is shown");
        cases += 1;
      }
    }
  }
  assert.equal(cases, 6 * 4 * 8);
});

test("bar chart: every value a row's control reaches stays on the axis and draws", () => {
  for (const values of Object.values(rowSets)) {
    const card = callComponent({ component: "shared/bar_chart@1", args: { value_label: "n", rows: values.map((value) => ({ label: "x", value })) } }, "content", failing);
    const limits = parameterLimits(BAR_CHART_COMPONENT, card, "rows.r1.value");
    assert.equal(limits?.type, "number");
    for (const value of [limits!.type === "number" ? limits!.min : 0, limits!.type === "number" ? limits!.max : 0]) {
      const moved = applyLearnerSet(BAR_CHART_COMPONENT, card, "rows.r1.value", value, failing);
      assert.deepEqual(moved.frame, card.frame);
      validateDataChartContent(moved.derived.chart, "moved", failing);
    }
  }
});

// --- Solution set truth table (spec D2): 4 one-bound forms + 8 two-bound forms × (a < b, a = b, a > b) = 28 rows ---

type Drawn = "ray" | "interval" | "point" | "empty" | "two rays" | "hole" | "whole";
function drawnAs(derived: JsonObject): Drawn {
  if (derived.empty) return "empty";
  const line = derived.line as JsonObject;
  if (line.points?.length) return "point";
  const intervals = line.intervals as JsonObject[];
  if (intervals.length === 1) {
    const [only] = intervals;
    if (only!.from === null && only!.to === null) return "whole";
    return only!.from === null || only!.to === null ? "ray" : "interval";
  }
  return intervals[0]!.to === intervals[1]!.from ? "hole" : "two rays";
}

test("solution set: the 28 rows draw what the form says, never an inverted bar", () => {
  const expected: Record<string, Drawn> = {};
  for (const form of ["x>a", "x>=a", "x<a", "x<=a"]) expected[`${form} one`] = "ray";
  for (const form of ["a<x<b", "a<=x<=b", "a<x<=b", "a<=x<b"]) {
    expected[`${form} a<b`] = "interval";
    expected[`${form} a=b`] = form === "a<=x<=b" ? "point" : "empty";
    expected[`${form} a>b`] = "empty";
  }
  for (const form of ["x<a|x>b", "x<=a|x>=b", "x<a|x>=b", "x<=a|x>b"]) {
    expected[`${form} a<b`] = "two rays";
    expected[`${form} a=b`] = form === "x<a|x>b" ? "hole" : "whole";
    expected[`${form} a>b`] = "whole";
  }
  assert.equal(Object.keys(expected).length, 28);
  for (const form of SOLUTION_FORM_NAMES) {
    const cases: Array<[string, JsonObject]> = SOLUTION_FORMS[form]!.bounds === 1
      ? [["one", { relation: form, a: 1.5 }]]
      : [["a<b", { relation: form, a: -2, b: 3 }], ["a=b", { relation: form, a: 2, b: 2 }], ["a>b", { relation: form, a: 4, b: -1 }]];
    for (const [order, args] of cases) {
      const card = callComponent({ component: "math/number_line_solution@1", args }, "content", failing);
      assert.equal(drawnAs(card.derived), expected[`${form} ${order}`], `${form} ${order}`);
      validateNumberLineContent(card.derived.line, `${form} ${order}`, failing);
      assert.ok(planNumberLineTicks(card.derived.line as never).length > 0);
      // Every interval drawn runs from the smaller end to the larger, with its ends as the form says.
      for (const interval of ((card.derived.line as JsonObject).intervals ?? []) as JsonObject[]) {
        if (interval.from !== null && interval.to !== null) assert.ok(interval.from < interval.to);
      }
    }
  }
});

test("solution set: the learner changes the form only to one with as many bounds; b only where the form has it", () => {
  const one = callComponent({ component: "math/number_line_solution@1", args: { relation: "x>a", a: 1 } }, "content", failing);
  assert.deepEqual(parameterLimits(NUMBER_LINE_SOLUTION_COMPONENT, one, "relation"), { type: "choice", choices: ["x>a", "x>=a", "x<a", "x<=a"] });
  assert.equal(parameterLimits(NUMBER_LINE_SOLUTION_COMPONENT, one, "b"), undefined);
  assert.throws(() => applyLearnerSet(NUMBER_LINE_SOLUTION_COMPONENT, one, "relation", "a<x<b", failing), /cannot be set/);
  assert.throws(() => applyLearnerSet(NUMBER_LINE_SOLUTION_COMPONENT, one, "b", 3, failing), /cannot change 'b' now/);
  const two = callComponent({ component: "math/number_line_solution@1", args: solutionCall.args }, "content", failing);
  const relation = parameterLimits(NUMBER_LINE_SOLUTION_COMPONENT, two, "relation");
  assert.equal(relation?.type === "choice" ? relation.choices.length : 0, 8);
  // The learner drags a past b: the set is empty, drawn as "no solution", never as an inverted bar.
  const range = (two.frame as JsonObject).range as JsonObject;
  const past = applyLearnerSet(NUMBER_LINE_SOLUTION_COMPONENT, two, "a", range.max, failing);
  assert.equal(past.derived.empty, true);
  assert.deepEqual(past.frame, two.frame);
  // The lesson may change the number of bounds; it gives b first.
  const lessonTwo = planLessonSet(NUMBER_LINE_SOLUTION_COMPONENT, planLessonSet(NUMBER_LINE_SOLUTION_COMPONENT, one, "b", 4).card, "relation", "a<=x<b");
  assert.equal(drawnAs(lessonTwo.card.derived), "interval");
  assert.throws(() => planLessonSet(NUMBER_LINE_SOLUTION_COMPONENT, one, "relation", "a<x<b", failing), /two bounds: give b/);
});

test("solution set: a bound the lesson sets off the line, or between its ticks, re-plans the line with a record", () => {
  const card = callComponent({ component: "math/number_line_solution@1", args: { relation: "x>=a", a: 2 } }, "content", failing);
  const far = planLessonSet(NUMBER_LINE_SOLUTION_COMPONENT, card, "a", 40).card;
  assert.equal(far.settled?.length, 1);
  assert.ok(((far.frame as JsonObject).range as JsonObject).max >= 40);
  const half = planLessonSet(NUMBER_LINE_SOLUTION_COMPONENT, card, "a", 2.5).card;
  assert.equal(((half.frame as JsonObject).ticks as JsonObject).subdivisions, 2);
  validateNumberLineContent(half.derived.line, "half", failing);
  assert.equal(half.args.a, 2.5);
});

test("the learner never re-plans a frame: a bound no tick holds, and a long line counted in tens", () => {
  for (const args of [{ relation: "a<x<b", a: 1, b: 3.3333 }, { relation: "a<x<b", a: 15, b: 100 }]) {
    const card = callComponent({ component: "math/number_line_solution@1", args }, "content", failing);
    const range = (card.frame as JsonObject).range as JsonObject;
    for (const value of [range.min, range.max, range.min, args.a]) {
      const moved = applyLearnerSet(NUMBER_LINE_SOLUTION_COMPONENT, card, "a", value, failing);
      assert.deepEqual(moved.frame, card.frame);
      assert.equal(moved.settled, undefined);
    }
    // A lesson set the line already holds, or cannot hold any better, changes and records nothing.
    const again = planLessonSet(NUMBER_LINE_SOLUTION_COMPONENT, card, "b", args.b).card;
    assert.deepEqual(again.frame, card.frame);
    assert.equal(again.settled, undefined);
  }
  // The lesson's 15 on a line counted in tens is a step its slider reaches.
  const long = callComponent({ component: "math/number_line_solution@1", args: { relation: "a<x<b", a: 15, b: 100 } }, "content", failing);
  const limits = parameterLimits(NUMBER_LINE_SOLUTION_COMPONENT, long, "a");
  assert.ok(limits?.type === "number" && Number.isInteger((15 - limits.min) / limits.step));
});

test("each component's feature and plugin version are the ones the execution check knows", () => {
  for (const definition of FIRST_PARTY_COMPONENTS) {
    const extension = FIRST_PARTY_EXTENSIONS.find((candidate) => candidate.plugin.id === definition.plugin.id);
    assert.ok(extension, definition.id);
    assert.equal(extension!.features[definition.feature], definition.plugin.version, definition.feature);
    assert.ok(compareExecutionVersions(extension!.plugin.version, definition.plugin.version) >= 0);
    // A call is detected as its own feature.
    const used: string[] = [];
    extension!.detect?.({ component: `${definition.id}@${definition.major}`, args: {} }, "component", (feature) => used.push(feature));
    assert.deepEqual(used, [definition.feature]);
  }
});

test("a component lesson requires player 0.26.0, the call's kind and action, and the component's plugin feature", () => {
  const document = lesson([beat("more", { do: "set", target: "chart.shown", value: 2 })], [
    { do: "write", as: "line", kind: "component", role: "main_visual", content: solutionCall, place: { relation: "below", anchor: "chart" } },
  ]);
  const requirements = deriveExecutionRequirements(normalizeAuthoringLesson(document, host));
  for (const feature of ["node:component", "action:lesson.parameter.set", "plugin:shared/bar-chart@1", "plugin:math/number-line-solution@1"]) {
    assert.ok(requirements.requiredCapabilities.includes(feature), feature);
  }
  assert.equal(requirements.minimumPlayerVersion, "0.26.0");
  assert.deepEqual(requirements.requiredPlugins, { math: "0.17.0", shared: "0.3.0" });
  assert.equal(OLL_EXECUTION_FEATURES["node:component"], "0.26.0");
  assert.equal(COMPONENT_KIND, "component");
  // The web runtime draws component cards and builds their controls (0.26.0); 0.27.0 adds practice targets on them;
  // 0.28.0 card tasks without hints, their target's control marked (decision 0032 amendment 5).
  // 0.29.0 practice queues (decision 0038); 0.30.0 held-back answers and practice openings (decision 0044).
  // 0.31.0 marks, links and continued math lines (decision 0046); 0.32.0 thinking questions with no answer (0047); 0.33.0 the sandbox widget (0048).
  assert.equal(OLL_PLAYER_EXECUTION_VERSION, "0.33.0");
});

// A parameter a component gains after its first version (`since`) is its own feature, so a lesson that writes it, or
// only `set`s it on a card called without it, needs the plugin version that added it.
const laterMean: ComponentDefinition = {
  ...BAR_CHART_COMPONENT,
  plugin: { id: "shared", version: "0.3.0" },
  signature: BAR_CHART_COMPONENT.signature.map((parameter) => (parameter.name === "show_mean" ? { ...parameter, since: "0.4.0" } : parameter)),
};
const laterRowField: ComponentDefinition = {
  ...BAR_CHART_COMPONENT,
  signature: BAR_CHART_COMPONENT.signature.map((parameter) => (parameter.name === "rows"
    ? { ...parameter, rows: { fields: parameter.rows!.fields.map((field) => (field.name === "value" ? { ...field, since: "0.4.0" } : field)) } } : parameter)),
};

test("a parameter added later is a feature of its own, named after the component's", () => {
  const mean = laterMean.signature.find((parameter) => parameter.name === "show_mean")!;
  assert.equal(componentParameterFeature(laterMean, mean), "plugin:shared/bar-chart-show-mean@1");
  assert.equal(componentParameterFeature(laterMean, laterMean.signature.find((parameter) => parameter.name === "shown")!), undefined);
  assert.deepEqual(componentFeatures(laterMean), { "plugin:shared/bar-chart@1": "0.3.0", "plugin:shared/bar-chart-show-mean@1": "0.4.0", "plugin:shared/bar-chart-show-table@1": "0.4.0" });
  const rows = laterRowField.signature.find((parameter) => parameter.name === "rows")!;
  assert.equal(componentParameterFeature(laterRowField, rows, rows.rows!.fields.find((field) => field.name === "value")), "plugin:shared/bar-chart-rows-value@1");
  assert.deepEqual(componentParameterUses(laterMean, { args: { ...fruitCall.args, show_mean: false } }), ["plugin:shared/bar-chart-show-mean@1"]);
  assert.deepEqual(componentParameterUses(laterMean, { args: fruitCall.args }), []);
  assert.deepEqual(componentParameterUses(laterMean, { path: "show_mean" }), ["plugin:shared/bar-chart-show-mean@1"]);
  assert.deepEqual(componentParameterUses(laterMean, { path: "shown" }), []);
  assert.deepEqual(componentParameterUses(laterRowField, { path: "rows.r2.value" }), ["plugin:shared/bar-chart-rows-value@1"]);
  assert.deepEqual(componentParameterUses(laterRowField, { args: fruitCall.args }), ["plugin:shared/bar-chart-rows-value@1"]);
  // The bar chart's show_table came in shared 0.4.0 (decision 0034 §2), part_whole's layout in math 0.20.0 (decision
  // 0036 §1), area_model's stated factors in math 0.27.0 (decision 0045 §2), the hundred grid's
  // area and reveal and the strips' aligned in math 0.28.0 (decision 0049); no other first-party parameter is later.
  for (const definition of FIRST_PARTY_COMPONENTS) {
    const later = definition === BAR_CHART_COMPONENT ? { "plugin:shared/bar-chart-show-table@1": "0.4.0" }
      : definition.id === "math/part_whole" ? { "plugin:math/part-whole-layout@1": "0.20.0" }
        : definition.id === "math/area_model" ? { "plugin:math/area-model-first-whole@1": "0.27.0", "plugin:math/area-model-second-whole@1": "0.27.0" }
          : definition.id === "math/hundred_grid" ? { "plugin:math/hundred-grid-area@1": "0.28.0", "plugin:math/hundred-grid-reveal@1": "0.28.0" }
            : definition.id === "math/fraction_strips" ? { "plugin:math/fraction-strips-aligned@1": "0.28.0" } : {};
    assert.deepEqual(componentFeatures(definition), { [definition.feature]: definition.plugin.version, ...later }, definition.id);
  }
});

test("a lesson that only sets a parameter added later requires the plugin version that added it", () => {
  const shared = FIRST_PARTY_EXTENSIONS.find((extension) => extension.plugin.id === "shared")!;
  const options = { components: [laterMean], extensions: [{ ...shared, plugin: { id: "shared", version: "0.4.0" }, features: { ...shared.features, ...componentFeatures(laterMean) } }] };
  // Called without show_mean; the lesson sets it later.
  const setOnly = deriveExecutionRequirements(normalizeAuthoringLesson(lesson([beat("mean", { do: "set", target: "chart.show_mean", value: true })]), host), options);
  assert.ok(setOnly.requiredCapabilities.includes("plugin:shared/bar-chart-show-mean@1"));
  assert.equal(setOnly.requiredPlugins?.shared, "0.4.0");
  // Another parameter's set needs only the component's own version.
  const other = deriveExecutionRequirements(normalizeAuthoringLesson(lesson([beat("more", { do: "set", target: "chart.shown", value: 2 })]), host), options);
  assert.ok(!other.requiredCapabilities.includes("plugin:shared/bar-chart-show-mean@1"));
  assert.equal(other.requiredPlugins?.shared, "0.3.0");
  // Written in the call itself.
  const written = lesson([]);
  ((written.steps[0]!.beats[0]!.actions[0] as unknown as { content: { args: JsonObject } }).content.args).show_mean = true;
  const writtenRequirements = deriveExecutionRequirements(normalizeAuthoringLesson(written, host), options);
  assert.equal(writtenRequirements.requiredPlugins?.shared, "0.4.0");
  // A player whose shared plugin is older refuses such a lesson before playback.
  assert.equal(compareExecutionVersions(setOnly.requiredPlugins!.shared!, "0.3.0") > 0, true);
});

// Computed facts (Phase 2B-1, owner decision 4): the bar chart's mean and median as the chart prints them.
test("a bar chart's facts are its mean and median of the bars drawn, printed as the chart prints them", () => {
  const factsOf = (card: ComponentCardState) => Object.fromEntries(componentCardFacts(card).map((fact) => [fact.name, fact]));
  const valueSets = [[7, 9, 4], [2.675, 1, 3.333], [-1.5, 2, -0.25, 8], [6], [1e6, -1e6, 3]];
  let compared = 0;
  for (const values of valueSets) {
    for (let shown = 0; shown <= values.length; shown += 1) {
      const card = callComponent({ component: "shared/bar_chart@1", args: { value_label: "n", rows: values.map((value, index) => ({ label: `c${index}`, value })), shown, show_mean: true, show_median: true } });
      const facts = factsOf(card);
      assert.equal(facts.drawn!.value, shown);
      // What the chart prints: the plan's text, which the view writes after "Mean" / "Median".
      const chart = card.derived.chart as JsonObject;
      const plan = planDataChart(chart, typeof card.derived.statistics_of === "number" ? { statisticsOf: card.derived.statistics_of } : {}) as { mean?: { text: string }; median?: { text: string } };
      if (shown === 0) {
        assert.equal(facts.mean!.value, null); assert.equal(facts.mean!.text, ""); assert.equal(plan.mean, undefined);
      } else {
        assert.equal(facts.mean!.text, plan.mean!.text); assert.equal(facts.median!.text, plan.median!.text);
        compared += 2;
      }
      // Of every bar too, while some are not drawn yet: what the chart prints once they all are.
      if (shown < values.length) {
        const all = planDataChart({ ...chart, shown: values.length }) as { mean: { text: string }; median: { text: string } };
        assert.equal(facts.mean_all!.text, all.mean.text); assert.equal(facts.median_all!.text, all.median.text);
      } else assert.equal(facts.mean_all, undefined);
    }
  }
  assert.equal(compared, 28, "printed values compared");
  // 2.675 rounds half up on the number as written, as the chart prints it.
  assert.equal(factsOf(callComponent({ component: "shared/bar_chart@1", args: { value_label: "n", rows: [{ label: "a", value: 2.675 }] } })).mean!.text, "2.68");
  assert.equal(factsOf(callComponent({ component: "shared/bar_chart@1", args: { value_label: "n", rows: [{ label: "a", value: -1.5 }] } })).mean!.text, "−1.5");
});

test("facts describe the card as the lesson left it, never a learner's values", () => {
  const state = reduce(lesson([beat("all", { do: "set", target: "chart.shown", value: 3 })]));
  const card = cardOf(state);
  const moved = applyLearnerSet(BAR_CHART_COMPONENT, card, "rows.r1.value", 1);
  assert.deepEqual(componentCardFacts(moved), componentCardFacts(card));
  assert.equal(componentCardFacts(card).find((fact) => fact.name === "mean")!.text, "6.67");
  // A component that computes nothing has no facts.
  assert.deepEqual(componentCardFacts(callComponent(solutionCall)), []);
});

// --- The bar chart's table (decision 0034 §2) ---

test("a bar chart called without show_table is byte for byte the 0.3.0 card, and needs only shared 0.3.0", () => {
  // The frame and the picture of every row of the truth table, and of a lesson set past the axis, as 0.3.0 made
  // them (digest taken before show_table was added). The control's step stays 0.3.0's too (decision 0034 修订 1
  // item 5, option C): off-step decimals are a recorded follow-up.
  const out: unknown[] = [];
  for (const [name, values] of Object.entries(rowSets)) {
    const rows = values.map((value, index) => ({ label: `${name} ${index + 1}`, value }));
    for (const shown of [undefined, 0, 1, values.length]) {
      for (const flags of [0, 1, 2, 3, 4, 5, 6, 7]) {
        const args = { value_label: "Count", rows, ...(shown === undefined ? {} : { shown }), show_values: Boolean(flags & 1), show_mean: Boolean(flags & 2), show_median: Boolean(flags & 4) };
        const card = callComponent({ component: "shared/bar_chart@1", args }, "content", failing);
        out.push([card.frame, card.derived]);
        const wide = planLessonSet(BAR_CHART_COMPONENT, card, "rows.r1.value", values[0]! * 3 + 20, failing).card;
        out.push([wide.frame, wide.derived, wide.settled ?? null]);
      }
    }
  }
  assert.equal(out.length, 384);
  assert.equal(createHash("sha256").update(JSON.stringify(out)).digest("hex"), "737f3393c4900010b7e6b09b6ec2c46e02d40dd7a12e772f548eb7bbeb9a2d9f");
  // Off-step decimals keep the 0.3.0 step, so a practice target between two is refused as 0.3.0 refuses it
  // (rows 1.5, 2, 3: steps of 1; 2.5 is between two), and a widening set keeps the frame's keys.
  const halfway = callComponent({ component: "shared/bar_chart@1", args: { value_label: "V", rows: [{ label: "a", value: 1.5 }, { label: "b", value: 2 }, { label: "c", value: 3 }] } }, "content", failing);
  assert.deepEqual(parameterLimits(BAR_CHART_COMPONENT, halfway, "rows.r2.value"), { type: "number", min: 0, max: 4, step: 1 });
  assert.deepEqual(checkComponentTarget(halfway, "rows.r2.value", 2.5), { code: "step", reason: "'rows.r2.value' moves in steps of 1 from 0; 2.5 is between two" });
  assert.deepEqual(Object.keys(halfway.frame), ["axis"]);
  assert.deepEqual(Object.keys(planLessonSet(BAR_CHART_COMPONENT, halfway, "rows.r1.value", 40.25, failing).card.frame), ["axis"]);
  const plain = callComponent({ component: "shared/bar_chart@1", args: { value_label: "Votes", rows: [{ label: "a", value: 2 }] } }, "content", failing);
  assert.deepEqual(Object.keys(plain.frame), ["axis"]);
  assert.deepEqual(Object.keys(plain.derived), ["chart"]);
  // A plain bar lesson still needs shared 0.3.0; a call with show_table, or a lesson that only sets it, needs 0.4.0.
  assert.deepEqual(deriveExecutionRequirements(normalizeAuthoringLesson(lesson([beat("more", { do: "set", target: "chart.shown", value: 2 })]), host)).requiredPlugins, { shared: "0.3.0" });
  const setOnly = deriveExecutionRequirements(normalizeAuthoringLesson(lesson([beat("table", { do: "set", target: "chart.show_table", value: true })]), host));
  assert.deepEqual(setOnly.requiredPlugins, { shared: "0.4.0" });
  assert.ok(setOnly.requiredCapabilities.includes("plugin:shared/bar-chart-show-table@1"));
  const written = lesson([]);
  ((written.steps[0]!.beats[0]!.actions[0] as unknown as { content: { args: JsonObject } }).content.args).show_table = false;
  assert.deepEqual(deriveExecutionRequirements(normalizeAuthoringLesson(written, host)).requiredPlugins, { shared: "0.4.0" });
});

test("a practice task on a parameter added later requires the plugin version that added it, as a set does", () => {
  const task = (parameter: string, value: unknown) => ({
    as: "t", prompt: "Make it so.", availability: { kind: "after_lesson" }, hints: ["Use the chart."],
    allowed_operations: [{ kind: "parameter_change", node: "chart", parameter }], completion: { kind: "component_target", node: "chart", parameter, value },
  });
  const withTask = (parameter: string, value: unknown) => {
    // A fresh call (an earlier test writes show_table into the shared call object).
    const document = structuredClone(lesson([]));
    (document.steps[0]!.beats[0]!.actions[0] as unknown as { content: JsonObject }).content = { component: "shared/bar_chart@1", args: { value_label: "Votes", rows: [{ label: "a", value: 7 }, { label: "b", value: 9 }, { label: "c", value: 4 }], shown: 1 } };
    (document.lesson as unknown as { tasks: unknown[] }).tasks = [task(parameter, value)];
    validateAuthoringLesson(structuredClone(document));
    return deriveExecutionRequirements(normalizeAuthoringLesson(document, host));
  };
  const table = withTask("show_table", true);
  assert.deepEqual(table.requiredPlugins, { shared: "0.4.0" });
  assert.ok(table.requiredCapabilities.includes("plugin:shared/bar-chart-show-table@1"));
  assert.ok(table.requiredCapabilities.includes("student-tasks:component_target"));
  // A target on a parameter the component always had needs only the component's own version.
  assert.deepEqual(withTask("shown", 3).requiredPlugins, { shared: "0.3.0" });
});

test("the table is shown while show_table is on, by the lesson or the learner; the frame never keeps room for it", () => {
  // Decision 0034 修订 2: one path. The table is in the picture exactly while show_table is on, whoever switched it;
  // the frame (the axis) is the same with it or without it, and nothing about the table is recorded.
  const card = callComponent(fruitCall, "content", failing);
  const table = (rows: string[][]) => ({ kind: "rows", headings: [null, "Votes"], rows });
  const truth: Array<[string, ComponentCardState, boolean]> = [];
  const opened = applyLearnerSet(BAR_CHART_COMPONENT, card, "show_table", true, failing);
  truth.push(["the learner opens it", opened, true]);
  // The lesson then sets another parameter: the learner's table stays open, with the new row written.
  const after = planLessonSet(BAR_CHART_COMPONENT, opened, "shown", 2, failing).card;
  assert.deepEqual(after.derived.table, table([["apples", "7"], ["bananas", "9"], ["", ""]]));
  truth.push(["the lesson sets another parameter", after, true]);
  truth.push(["the learner closes it", applyLearnerSet(BAR_CHART_COMPONENT, opened, "show_table", false, failing), false]);
  const shown = planLessonSet(BAR_CHART_COMPONENT, card, "show_table", true, failing);
  assert.equal(shown.card.settled, undefined, "nothing is recorded for the table");
  truth.push(["the lesson shows it", shown.card, true]);
  truth.push(["the lesson hides it", planLessonSet(BAR_CHART_COMPONENT, shown.card, "show_table", false, failing).card, false]);
  truth.push(["the learner closes the lesson's", applyLearnerSet(BAR_CHART_COMPONENT, shown.card, "show_table", false, failing), false]);
  const called = callComponent({ ...fruitCall, args: { ...fruitCall.args, show_table: true } }, "content", failing);
  assert.equal(called.settled, undefined);
  truth.push(["called with it", called, true]);
  for (const [how, each, on] of truth) {
    assert.deepEqual(each.frame, card.frame, `${how}: the frame is the axis alone`);
    assert.equal(each.derived.table_space, undefined, how);
    assert.equal(each.derived.table !== undefined, on, `${how}: the table is ${on ? "shown" : "gone"}`);
  }
  assert.deepEqual(opened.derived.table, table([["apples", "7"], ["", ""], ["", ""]]));
  // A learner's drag changes the table's cell.
  const dragged = applyLearnerSet(BAR_CHART_COMPONENT, called, "rows.r1.value", 3, failing);
  assert.deepEqual((dragged.derived.table as { rows: string[][] }).rows[0], ["apples", "3"]);
});
