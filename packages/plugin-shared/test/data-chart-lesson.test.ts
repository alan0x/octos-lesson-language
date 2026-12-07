// The data chart inside a lesson (decision 0031): core validation, canonical ids, bindings, revisions that
// build the chart up, and execution requirements.
import test from "node:test";
import assert from "node:assert/strict";
import {
  FIRST_PARTY_EXTENSIONS, OLL_BINDING_CAPABILITIES, OLL_PLUGIN_NODE_KINDS, SHARED_PLUGIN_INSTALLED,
  assertAuthoringSchema, assertExecutionSupported, deriveExecutionRequirements, normalizeAuthoringLesson, reduceCanonicalEvents,
  validateAuthoringLesson, type AuthoringLesson,
} from "../../core/src/index.js";
import { measureSemanticNode } from "../../web-runtime/src/layout.js";
import { DATA_CHART_BINDINGS, DATA_CHART_FEATURE, DATA_CHART_KIND, DATA_CHART_LINE_FEATURE, DATA_CHART_PLUGIN_VERSION, SHARED_PLUGIN_MANIFEST, planDataChart } from "../src/index.js";

const host = { lessonId: "l", boardId: "b", baseRevision: 0, regionIntent: "new_topic" as const };

function lesson(content: Record<string, unknown>, beats: unknown[] = [], variables: unknown[] = []): AuthoringLesson {
  return {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Reading data", goals: ["Read a chart"], ...(variables.length ? { variables } : {}) },
    steps: [{ key: "s", purpose: "Look", beats: [
      { key: "show", say: "Here is the chart.", actions: [{ do: "write", as: "chart", kind: "data_chart", role: "main_visual", content, place: { relation: "new_region" } }] },
      ...beats,
    ] }],
    close: { summary: "Done.", focus: ["chart"] },
  } as unknown as AuthoringLesson;
}

const fruit = {
  chart: "bar", title: "Fruit we like",
  categories: [{ as: "c1", label: "apples", value: 6 }, { as: "c2", label: "bananas", value: 9 }, { as: "c3", label: "grapes", value: 4 }, { as: "c4", label: "oranges", value: 7 }],
  axis: { min: 0, max: 10, step: 1 },
};
const outlier = {
  chart: "dot", values: [2, 3, 3, 4, 4, 5, 21].map((value, index) => ({ as: `v${index + 1}`, value })),
  axis: { min: 0, max: 22, step: 1 }, show_mean: true, show_median: true,
  bindings: [{ target: "v7.value", expression: "last" }],
};
const last = { as: "last", initial: 21, min: 0, max: 30, label: "The last value", control: { kind: "slider", step: 1 } };
const beat = (key: string, ...actions: unknown[]) => ({ key, say: "Look.", actions });
const chartOf = (document: AuthoringLesson) => reduceCanonicalEvents(normalizeAuthoringLesson(document, host)).nodes["l:node:chart"]!;

test("the data chart is a first-party plugin kind with its own bindings", () => {
  assert.ok((OLL_PLUGIN_NODE_KINDS as readonly string[]).includes(DATA_CHART_KIND));
  assert.equal(OLL_BINDING_CAPABILITIES.data_chart, DATA_CHART_BINDINGS);
});

test("a data chart lesson validates; its categories get canonical ids", () => {
  const document = lesson(fruit, [beat("point", { do: "emphasize", target: "chart#c2", emphasis: "focus" })]);
  assertAuthoringSchema(document);
  validateAuthoringLesson(document);
  const node = chartOf(document);
  assert.equal(node.kind, "data_chart");
  assert.deepEqual((node.content.categories as Array<{ id: string }>).map((category) => category.id),
    ["l:node:chart:fragment:c1", "l:node:chart:fragment:c2", "l:node:chart:fragment:c3", "l:node:chart:fragment:c4"]);
  assert.deepEqual(node.emphasis?.map((entry) => entry.target?.fragment_id), ["l:node:chart:fragment:c2"]);
  // A part that is not on the chart cannot be pointed at.
  assert.throws(() => validateAuthoringLesson(lesson(fruit, [beat("point", { do: "emphasize", target: "chart#c9", emphasis: "focus" })])), /c9/);
  // The chart's own rules reach the lesson's author with the content's path.
  assert.throws(() => validateAuthoringLesson(lesson({ ...fruit, axis: { min: 0, max: 5, step: 1 } })),
    (error: Error & { code?: string; path?: string }) => error.code === "OLL_INVALID_OPERATION_PAYLOAD" && /categories\/0\/value/.test(String(error.path)) && /lies on the axis/.test(error.message));
  assert.throws(() => validateAuthoringLesson(lesson({ ...fruit, chart: "picture", show_mean: true })), /A picture graph has no 'show_mean'/);
  // Two items may not share a name.
  assert.throws(() => validateAuthoringLesson(lesson({ ...fruit, categories: [fruit.categories[0], { ...fruit.categories[1], as: "c1" }] })), /duplicated/);
});

test("a bound value follows its lesson number, off the axis and back, and the card keeps its size", () => {
  const document = lesson(outlier, [beat("pull", { do: "animate", variable: "last", value: 5 })], [last]);
  assertAuthoringSchema(document);
  validateAuthoringLesson(document);
  const events = normalizeAuthoringLesson(document, host);
  const written = reduceCanonicalEvents(events.slice(0, 1)).nodes["l:node:chart"];
  const node = reduceCanonicalEvents(events).nodes["l:node:chart"]!;
  const value = (content: Record<string, unknown>) => (content.values as Array<{ id: string; value: number }>).at(-1)!;
  assert.equal(value(node.content).id, "l:node:chart:fragment:v7");
  assert.equal(value(node.content).value, 5, "after the animation the last dot is at 5");
  assert.deepEqual(node.content.bindings, [{ target: "l:node:chart:fragment:v7.value", expression: "last" }]);
  if (written) assert.equal(value(written.content).value, 21);
  // The lesson number may go past the axis (0 to 30 on a line that ends at 22): the content is still valid.
  const size = (at: number) => measureSemanticNode({ id: "chart", kind: "data_chart", content: { ...node.content, values: [...(node.content.values as unknown[]).slice(0, 6), { id: "l:node:chart:fragment:v7", value: at }] } });
  assert.deepEqual(size(30), size(5));
  assert.deepEqual(size(21), size(0));
  assert.equal(size(5).width, 560);
});

test("the player's own content names the bound dot: the dots keep one size as it joins a stack", () => {
  // Nine dots at 5 and one a lesson number drives: room is kept for ten, wherever the tenth is.
  const tall = {
    chart: "dot", values: [5, 5, 5, 5, 5, 5, 5, 5, 5, 9].map((value, index) => ({ as: `v${index + 1}`, value })),
    axis: { min: 0, max: 10, step: 1 }, bindings: [{ target: "v10.value", expression: "last" }],
  };
  const node = chartOf(lesson(tall, [], [{ ...last, initial: 9, max: 10 }]));
  // The content as the board holds it: parts by canonical id, the binding's target by the same id.
  assert.deepEqual(node.content.bindings, [{ target: "l:node:chart:fragment:v10.value", expression: "last" }]);
  const at = (value: number, content: Record<string, unknown> = node.content) => {
    const plan = planDataChart({ ...content, values: [...(content.values as unknown[]).slice(0, 9), { id: "l:node:chart:fragment:v10", value }] });
    if (plan.chart !== "dot") throw new Error("expected a dot plot");
    return plan;
  };
  assert.equal(at(9).dots[0]!.r, at(5).dots[0]!.r, "the dots do not shrink when the tenth joins the stack");
  assert.equal(at(5).dots.at(-1)!.level, 9, "the tenth dot is on top of the nine");
  assert.deepEqual(at(9).line, at(5).line);
  assert.equal(at(9).height, at(5).height);
  // Without the binding the same values would be drawn larger while the tenth stands alone: the room is the binding's doing.
  const { bindings: _bindings, ...unbound } = node.content;
  assert.ok(at(9, unbound).dots[0]!.r > at(9).dots[0]!.r);
});

test("only a value is bound: not a name, not the axis, not a label written from the number", () => {
  const bound = (binding: Record<string, unknown>) => lesson({ ...fruit, bindings: [binding] }, [], [{ as: "n1", initial: 6, min: 0, max: 10, label: "n" }]);
  validateAuthoringLesson(bound({ target: "c2.value", expression: "n1" }));
  assert.throws(() => validateAuthoringLesson(bound({ target: "c1.label", expression: "n1" })),
    (error: Error & { code?: string }) => error.code === "OLL_REFERENCE_NOT_FOUND" && /not a supported numeric field/.test(error.message));
  assert.throws(() => validateAuthoringLesson(bound({ target: "axis.max", expression: "n1" })), /not a supported numeric field/);
  assert.throws(() => validateAuthoringLesson(bound({ target: "c9.value", expression: "n1" })), /not a supported numeric field/);
  assert.throws(() => validateAuthoringLesson(bound({ target: "c2.value", expression: "n1", label: { precision: 0 } })), /Unknown data chart field 'label'/);
  assert.throws(() => validateAuthoringLesson(bound({ target: "c2.value", expression: "missing" })), (error: Error & { code?: string }) => error.code === "OLL_INVALID_BINDING");
});

test("a chart is built up by revising it with a larger shown", () => {
  const steps = [2, 3, 4].map((shown) => beat(`show-${shown}`, { do: "revise", target: "chart", reason: "the next bar", content: { ...fruit, shown } }));
  const document = lesson({ ...fruit, shown: 1 }, steps);
  assertAuthoringSchema(document);
  validateAuthoringLesson(document);
  const events = normalizeAuthoringLesson(document, host);
  const node = reduceCanonicalEvents(events).nodes["l:node:chart"]!;
  assert.equal(node.content.shown, 4);
  assert.deepEqual((node.content.categories as Array<{ id: string }>).map((category) => category.id.split(":").at(-1)), ["c1", "c2", "c3", "c4"]);
  assert.equal(planDataChart(node.content).shown, 4);
  // A revised chart is still pointed at by its parts.
  validateAuthoringLesson(lesson({ ...fruit, shown: 1 }, [...steps, beat("point", { do: "emphasize", target: "chart#c4", emphasis: "focus" })]));
  // A revision is checked like the card as written.
  assert.throws(() => validateAuthoringLesson(lesson({ ...fruit, shown: 1 }, [beat("more", { do: "revise", target: "chart", reason: "more", content: { ...fruit, shown: 5 } })])),
    (error: Error & { code?: string }) => error.code === "OLL_INVALID_OPERATION_PAYLOAD" && /shown is a whole number from 0 to 4/.test(error.message));
  // The core rule stays: only a geometry card is revised with its bindings.
  const variables = [{ as: "n1", initial: 6, min: 0, max: 10, label: "n" }];
  const bindings = [{ target: "c2.value", expression: "n1" }];
  assert.throws(() => validateAuthoringLesson(lesson({ ...fruit, shown: 1, bindings }, [beat("more", { do: "revise", target: "chart", reason: "more", content: { ...fruit, shown: 2, bindings } })], variables)),
    (error: Error & { code?: string }) => error.code === "OLL_INVALID_BINDING" && /only a geometry card is revised with its bindings/.test(error.message));
});

test("a data chart requires the shared plugin's feature, not a core node feature", () => {
  const events = normalizeAuthoringLesson(lesson(fruit), host);
  const requirements = deriveExecutionRequirements(events);
  assert.ok(requirements.requiredCapabilities.includes(DATA_CHART_FEATURE));
  assert.ok(!requirements.requiredCapabilities.includes("node:data_chart"));
  assert.deepEqual(requirements.requiredPlugins, { shared: "0.2.0" });
  assert.equal(DATA_CHART_PLUGIN_VERSION, "0.2.0");
  // The core does not load the plugin's index; the version it ships the shared plugin at is the manifest's.
  assert.equal(SHARED_PLUGIN_INSTALLED.version, SHARED_PLUGIN_MANIFEST.version);
  assert.equal(SHARED_PLUGIN_INSTALLED.id, SHARED_PLUGIN_MANIFEST.id);
  assert.deepEqual(FIRST_PARTY_EXTENSIONS.map((extension) => extension.plugin.id), ["math", "shared"]);
  assert.doesNotThrow(() => assertExecutionSupported(events));
  // A player without the shared plugin, or with the one before the chart, refuses the lesson before playback.
  assert.throws(() => assertExecutionSupported(events, undefined, undefined, { firstParty: false }), /requires the 'shared' plugin 0.2.0, which is not installed/);
  assert.throws(() => assertExecutionSupported(events, undefined, undefined, {
    extensions: [{ plugin: { id: "shared", version: "0.1.0" }, features: {} }],
  }), /requires the 'shared' plugin 0.2.0; installed 0.1.0/);
  // A chart with a bound value also needs value bindings, as every bound card does.
  const bound = deriveExecutionRequirements(normalizeAuthoringLesson(lesson(outlier, [], [last]), host));
  assert.ok(bound.requiredCapabilities.includes("value-bindings"));
  assert.deepEqual(bound.requiredPlugins, { shared: "0.2.0" });
});

test("a line graph requires the shared plugin 0.4.0; an older plugin's data chart refuses the lesson before playback", () => {
  const temps = { chart: "line", points: [{ as: "p1", label: "Mon", value: 14 }, { as: "p2", label: "Tue", value: 17 }], axis: { min: 10, max: 20, step: 2 } };
  // The schema takes a line graph with every field it draws; its points are parts the lesson points at and binds.
  const years = {
    chart: "line", title: "Trees", value_label: "Trees", unit: "trees", category_label: "Year", show_values: true, shown: 1,
    points: [{ as: "p1", label: "2000", value: 50, x: 2000 }, { as: "p2", label: "2010", value: 90, x: 2010 }], axis: { min: 40, max: 120, step: 10 },
    bindings: [{ target: "p2.value", expression: "n" }],
  };
  const document = lesson(years, [beat("point", { do: "emphasize", target: "chart#p2", emphasis: "focus" })], [{ as: "n", initial: 90, min: 40, max: 120, label: "n" }]);
  assertAuthoringSchema(document);
  validateAuthoringLesson(document);
  assert.throws(() => assertAuthoringSchema(lesson({ ...years, points: [{ as: "p1", label: "2000", value: 50, y: 1 }] })));
  const events = normalizeAuthoringLesson(lesson(temps), host);
  const requirements = deriveExecutionRequirements(events);
  assert.ok(requirements.requiredCapabilities.includes(DATA_CHART_FEATURE));
  assert.ok(requirements.requiredCapabilities.includes(DATA_CHART_LINE_FEATURE));
  assert.deepEqual(requirements.requiredPlugins, { shared: "0.4.0" });
  assert.doesNotThrow(() => assertExecutionSupported(events));
  // The shared plugin as 0.3.0 shipped it: the same detection, without the line feature.
  const shared = FIRST_PARTY_EXTENSIONS.find((extension) => extension.plugin.id === "shared")!;
  const features = Object.fromEntries(Object.entries(shared.features).filter(([, version]) => version !== "0.4.0"));
  assert.ok(!(DATA_CHART_LINE_FEATURE in features));
  const older = { ...shared, plugin: { id: "shared", version: "0.3.0" }, features };
  assert.throws(() => assertExecutionSupported(events, undefined, undefined, { extensions: [older] }), /requires the 'shared' plugin 0.4.0; installed 0.3.0/);
  // A bar chart still needs only 0.2.0.
  assert.deepEqual(deriveExecutionRequirements(normalizeAuthoringLesson(lesson(fruit), host)).requiredPlugins, { shared: "0.2.0" });
});

test("a revision of a chart written in an earlier event still requires the feature", () => {
  const steps = [beat("more", { do: "revise", target: "chart", reason: "the next bar", content: { ...fruit, shown: 2 } })];
  const document = lesson({ ...fruit, shown: 1 }, []);
  (document.steps as unknown[]).push({ key: "t", purpose: "More", beats: steps });
  validateAuthoringLesson(document);
  const events = normalizeAuthoringLesson(document, host);
  const later = events.filter((event) => JSON.stringify(event).includes("board.revise") && !JSON.stringify(event).includes("board.create"));
  if (later.length) assert.ok(deriveExecutionRequirements(later).requiredCapabilities.includes(DATA_CHART_FEATURE));
  assert.ok(deriveExecutionRequirements(events).requiredCapabilities.includes(DATA_CHART_FEATURE));
});

test("the card is sized from its plan: one size per chart, whatever is shown", () => {
  const size = (content: Record<string, unknown>) => measureSemanticNode({ id: "chart", kind: "data_chart", content });
  assert.equal(size(fruit).width, 560);
  assert.deepEqual(size({ ...fruit, shown: 1 }), size(fruit));
  assert.ok(size(fruit).height > size({ ...fruit, title: undefined }).height, "a title adds its row");
  assert.ok(size(fruit).height < 400 && size(fruit).height > 280);
  const { bindings: _bindings, ...plain } = outlier;
  assert.ok(size(plain).height < size(fruit).height, "a dot plot is lower than a bar chart");
});
