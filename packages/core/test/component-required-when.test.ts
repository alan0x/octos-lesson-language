// Decision 0035's core changes: `required_when` (a field required only with one value of a choice, and refused with
// another), a bound settled at a call kept as a record, the math plugin's components as its features; and the six
// components of decisions 0032 and 0034 exactly as they were.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  FIRST_PARTY_COMPONENTS, callComponent, checkComponentArgs, checkComponentTarget, componentFeatures, componentSignature, deriveExecutionRequirements,
  learnerCanSet, normalizeAuthoringLesson, planLessonSet, applyLearnerSet,
  type AuthoringLesson, type ComponentDefinition,
} from "../src/index.js";

const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };

/** A test component with two sets of facts, chosen by `given` (part_whole's shape). */
const TWO_SETS: ComponentDefinition = {
  id: "test/two_sets", major: 1, feature: "plugin:test/two-sets@1", plugin: { id: "test", version: "0.1.0" }, meaning: "a or b and c",
  signature: [
    { name: "given", meaning: "which set", type: "choice", required: true, default: "a", allowed: { choices: ["a", "bc"] }, access: "hidden" },
    { name: "a", meaning: "set a", type: "integer", required: false, allowed: { min: 0, max: 9 }, access: "adjustable", required_when: { parameter: "given", equals: "a" } },
    { name: "b", meaning: "set bc", type: "integer", required: false, allowed: { min: 0, max: 9 }, access: "adjustable", required_when: { parameter: "given", equals: "bc" } },
    { name: "c", meaning: "set bc", type: "integer", required: false, allowed: { min: 0, max: 9 }, access: "adjustable", required_when: { parameter: "given", equals: "bc" } },
  ],
  valid: () => true,
  settle: (_args, previous) => ({ frame: previous ?? {}, records: [] }),
  limits: () => ({ type: "integer", min: 0, max: 9 }),
  derive: (args) => ({ ...args }),
};

test("required_when: each value of the choice requires its own fields; a missing one and one of the other set are both refused", () => {
  const check = (args: Record<string, unknown>) => checkComponentArgs(TWO_SETS, args, "args", failing);
  assert.deepEqual(check({ given: "a", a: 1 }), { given: "a", a: 1 });
  assert.deepEqual(check({ given: "bc", b: 1, c: 2 }), { given: "bc", b: 1, c: 2 });
  assert.throws(() => check({ given: "a" }), /'a' is required when given is a/);
  assert.throws(() => check({ given: "bc", b: 1 }), /'c' is required when given is bc/);
  assert.throws(() => check({ given: "a", a: 1, b: 2 }), /'b' is written only when given is bc/);
  assert.throws(() => check({ given: "bc", a: 1, b: 2, c: 3 }), /'a' is written only when given is a/);
  // A set of the other set's field is refused too, by the lesson and by the learner; a target on it is not a task.
  const card = callComponent({ component: "test/two_sets@1", args: { given: "a", a: 1 } }, "content", failing, [TWO_SETS]);
  assert.throws(() => planLessonSet(TWO_SETS, card, "b", 3, failing), /'b' is written only when given is bc/);
  assert.equal(learnerCanSet(TWO_SETS, card, "b", 3), false);
  assert.throws(() => applyLearnerSet(TWO_SETS, card, "b", 3, failing), /cannot change 'b'/);
  assert.equal((checkComponentTarget(card, "b", 3, [TWO_SETS]) as { code: string }).code, "parameter");
  assert.equal(planLessonSet(TWO_SETS, card, "a", 4, failing).card.args.a, 4);
});

test("a whole-number parameter on a number control stays whole for the learner", () => {
  const STEPPED: ComponentDefinition = { ...TWO_SETS, limits: () => ({ type: "number", min: 0, max: 9, step: 1 }) };
  const card = callComponent({ component: "test/two_sets@1", args: { given: "a", a: 1 } }, "content", failing, [STEPPED]);
  assert.equal(learnerCanSet(STEPPED, card, "a", 2), true);
  assert.equal(learnerCanSet(STEPPED, card, "a", 2.5), false);
});

/**
 * The six components of decisions 0032 and 0034, as OLL exposes them (signature JSON, meaning, features, the
 * learner's words), digested at main 3d51a69 before decision 0035: byte for byte the same. Coach derives its request
 * text and schema from these; that its own output is unchanged is Coach's to test. The scatter plot's words changed on
 * 2026-12-08 (owner: concise control labels): its digest is re-recorded; its signature, meaning and features are
 * main's, byte for byte.
 */
const BEFORE_0035: Record<string, [number, string]> = {
  "shared/bar_chart@1": [2385, "c9bfb0e0372c868549a5fc602f9bab47035505595a0c3550539ccc7492b08068"],
  "math/number_line_solution@1": [1338, "fe0bd03db916bdf1560719c561fdd86b0cfb9044fbca904dfffa45fa544fd863"],
  "shared/line_graph@1": [2341, "dbc585c80002883f6b774c4ae7d6b4aa711b858f5774fc44ce246c9a3ca74524"],
  "shared/picture_graph@1": [2198, "7e6ee13100f2c5cd40116119068e882db6d27062ded841112d5de18f1d9ee567"],
  "shared/dot_plot@1": [2204, "5514e84174a2da7b8cc3b807d72209f5a030c9b1c559eaa99b2dd2abb0a2d671"],
  "shared/scatter_plot@1": [2686, "4e07a3b941ab728d4f939597e5a39ce506f41c9ea23c0f2cc3659b1be5907286"],
};

test("the six earlier components' signatures, meanings and features are main's; their words as recorded (the scatter plot's since 2026-12-08)", () => {
  for (const [reference, [length, digest]] of Object.entries(BEFORE_0035)) {
    const definition = FIRST_PARTY_COMPONENTS.find((candidate) => `${candidate.id}@${candidate.major}` === reference)!;
    const json = JSON.stringify({ signature: componentSignature(definition), features: componentFeatures(definition), labels: definition.labels ?? null, plugin: definition.plugin, feature: definition.feature });
    assert.equal(json.length, length, reference);
    assert.equal(createHash("sha256").update(json).digest("hex"), digest, reference);
    assert.ok(!definition.signature.some((parameter) => parameter.required_when), `${reference} uses no required_when`);
    assert.equal(definition.tap, undefined, `${reference} takes no taps`);
  }
});

test("a call of an earlier component records nothing, as before; a bound settled at a call of a new one is kept", () => {
  const calls: Record<string, Record<string, unknown>> = {
    "shared/bar_chart@1": { value_label: "n", rows: [{ label: "a", value: 3 }] },
    "math/number_line_solution@1": { relation: "x>a", a: 2 },
    "shared/line_graph@1": { value_label: "n", points: [{ label: "a", value: 3 }, { label: "b", value: 1 }] },
    "shared/picture_graph@1": { value_label: "n", rows: [{ label: "a", value: 500 }] },
    "shared/dot_plot@1": { value_label: "n", values: [{ value: 3.14159 }] },
    "shared/scatter_plot@1": { x_label: "x", y_label: "y", pairs: [{ x: 1, y: 2 }, { x: 2, y: 3 }] },
  };
  for (const [component, args] of Object.entries(calls)) assert.equal(callComponent({ component, args }, "content", failing).settled, undefined, component);
  assert.equal(callComponent({ component: "math/ten_frame@1", args: { first: 3, crossed: 5 } }, "content", failing).settled?.length, 1);
});

test("a counters lesson requires the math plugin 0.19.0 and its component's feature, on player 0.26.0", () => {
  const document = {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Counters", goals: ["Count"] },
    steps: [{ key: "s", purpose: "Look", beats: [
      { key: "b", say: "Here.", actions: [{ do: "write", as: "frame", kind: "component", role: "main_visual", content: { component: "math/ten_frame@1", args: { first: 7 } }, place: { relation: "new_region" } }] },
      { key: "c", say: "More.", actions: [{ do: "set", target: "frame.second", value: 5 }] },
    ] }],
    close: { summary: "Done.", focus: ["frame"] },
  } as unknown as AuthoringLesson;
  const requirements = deriveExecutionRequirements(normalizeAuthoringLesson(document, { lessonId: "l", boardId: "b", baseRevision: 0, regionIntent: "new_topic" }));
  assert.ok(requirements.requiredCapabilities.includes("plugin:math/ten-frame@1"));
  assert.deepEqual(requirements.requiredPlugins, { math: "0.19.0" });
  assert.equal(requirements.minimumPlayerVersion, "0.26.0");
});
