import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAuthoringLesson, parseAuthoringLessonJson } from "../../core/src/index.js";
import { planBarAxis, planDotAxis, planLineAxis, dataChartCard } from "../src/data-chart-builder.js";
import { DATA_CHART_EXAMPLES, exampleLesson, exampleStepCount } from "./data-chart-examples.js";

test("every example question's lesson passes the lesson check and normalizes", () => {
  assert.equal(DATA_CHART_EXAMPLES.length, 9);
  for (const example of DATA_CHART_EXAMPLES) {
    const lesson = exampleLesson(example);
    parseAuthoringLessonJson(JSON.stringify(lesson));
    assert.ok(normalizeAuthoringLesson(lesson, { lessonId: example.id, boardId: example.id, baseRevision: 0, regionIntent: "new_topic" }).length > 0, example.id);
    assert.ok(exampleStepCount(example) >= 0);
  }
});

test("the program chooses the scale: ones for short bars, a round step for tall ones, quarters for quarter-inch data", () => {
  assert.deepEqual(planBarAxis(4, 9), { min: 0, max: 10, step: 1 });
  assert.deepEqual(planBarAxis(10, 160), { min: 0, max: 180, step: 20 });
  assert.deepEqual(planDotAxis([2, 2.25, 2.5, 3.25], 2, 3.25), { min: 1.75, max: 3.5, step: 1, parts: 4 });
  assert.deepEqual(planDotAxis([2, 3, 21], 2, 21), { min: 1, max: 22, step: 1 });
});

test("a chart type goes to its kind: bars, icons and dots to data_chart; points and lines to plot", () => {
  const kinds = Object.fromEntries(DATA_CHART_EXAMPLES.map((example) => [example.id, dataChartCard(example.chart).kind]));
  assert.deepEqual(kinds, { "CH-01": "data_chart", "CH-01b": "data_chart", "CH-02": "data_chart", "CH-03": "data_chart", "CH-04": "plot", "CH-05": "plot", "CH-06": "plot", "CH-07": "data_chart", "CH-08": "plot" });
  const outlier = dataChartCard(DATA_CHART_EXAMPLES.find((example) => example.id === "CH-03")!.chart).content as Record<string, any>;
  assert.deepEqual(outlier.bindings, [{ target: "v7.value", expression: "n1" }]);
  assert.deepEqual([outlier.show_mean, outlier.show_median, "mean" in outlier, "median" in outlier], [true, true, false, false], "the content never carries the mean or the median");
});

test("review of #147: every dot on a tick, room under a negative bar, means rounded half up, parts only on the chart", async () => {
  const { formatDataChartNumber, planDataChart } = await import("../src/data-chart.js");
  const { deriveExecutionRequirements } = await import("../../core/src/index.js");
  // Hundredths: ticks of 0.01, so no two values share one and equal values stack (rule 6).
  assert.deepEqual(planDotAxis([1.23, 1.25, 1.27, 1.31, 1.31, 1.4], 1.23, 1.4), { min: 1.22, max: 1.41, step: 0.01, label_style: "decimal" });
  // Whole numbers over 41 values: counted in ones (the labels thin out; the ticks do not).
  assert.deepEqual(planDotAxis([131, 135, 136, 136, 137, 171], 131, 171), { min: 130, max: 172, step: 1 });
  // Multiples of 5 over a wide range: a tick every 5.
  assert.deepEqual(planDotAxis([0, 150, 300, 455], 0, 455), { min: 0, max: 460, step: 5 });
  assert.throws(() => planDotAxis([0, 101.5], 0, 101.5), /at most 100 ticks/u);
  assert.throws(() => planDotAxis([Math.PI], 3, 4), /thousandths/u);
  for (const values of [[1.23, 1.25, 1.27, 1.31, 1.31, 1.4], [131, 135, 136, 136, 137, 153, 153, 171]]) {
    const card = dataChartCard({ chart: "dot", rows: values.map((value) => ({ value })) });
    const plan = planDataChart(card.content) as { dots: Array<{ value: number; cx: number; level: number }> };
    for (const dot of plan.dots) {
      const below = plan.dots.filter((other) => other.value === dot.value && other.level < dot.level).length;
      assert.equal(dot.level, below, `${dot.value} stacks on its own column`);
    }
  }
  // A negative bar on the lowest grid line gets a step of room below it.
  assert.deepEqual(planBarAxis(-10, 5), { min: -12, max: 6, step: 2 });
  // A picture graph's icon keeps every column within the 20 icons it holds, or the chart is refused with the fact.
  const picture = (values: number[], icon_value?: 1 | 2 | 5 | 10) => dataChartCard({ chart: "picture", rows: values.map((value, index) => ({ label: `r${index}`, value })), ...(icon_value ? { icon_value } : {}) });
  assert.equal(picture([150, 12]).content.icon_value, 10);
  assert.equal(picture([24, 36]).content.icon_value, 5);
  assert.throws(() => picture([250, 12]), /at most 20 icons/u);
  assert.throws(() => picture([24, 36], 1), /at most 20 icons/u);
  assert.throws(() => picture([-1, 3]), /not negative/u);
  assert.equal(formatDataChartNumber(2.675), "2.68");
  assert.equal(formatDataChartNumber(1.005), "1.01");
  assert.equal(formatDataChartNumber(-1.275), "−1.27");
  // A line graph's pieces list no formula: an opt-in curve field, which needs player 0.25.0.
  const line = DATA_CHART_EXAMPLES.find((example) => example.chart.chart === "line")!;
  const events = normalizeAuthoringLesson(exampleLesson(line), { lessonId: "l", boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
  const required = deriveExecutionRequirements(events);
  assert.ok(required.requiredCapabilities.includes("plot:curve-no-legend"));
  assert.equal(required.minimumPlayerVersion, "0.25.0");
  // `categories` and `values` hold parts on the data chart only: another kind's content with such a list is read as before.
  const table = (extra: Record<string, unknown>) => JSON.stringify({ dsl: "octos.lesson", version: "0.1", profile: "authoring", lesson: { mode: "explain", language: "en-US", title: "T", goals: ["g"] },
    steps: [{ key: "s", purpose: "Look", beats: [{ key: "show", say: "Here.", actions: [{ do: "write", as: "card", kind: "table", role: "main_visual", content: { columns: ["a", "b"], rows: [["1", "2"]], ...extra }, place: { relation: "new_region" } }] },
      { key: "e", say: "x", actions: [{ do: "emphasize", target: "card#a", emphasis: "focus" }] }] }], close: { summary: "Done.", focus: ["card"] } });
  assert.throws(() => parseAuthoringLessonJson(table({ categories: [{ as: "a", label: "x" }] })), /Fragment 'a' does not exist on 'card'/u);
});

test("a line graph's axis: round numbers around the data, from 0 only when the data sits near 0", () => {
  // Temperatures 14 to 21: not forced down to 0.
  assert.deepEqual(planLineAxis(14, 21), { min: 12, max: 22, step: 2 });
  // Data near 0 within its own spread starts at 0.
  assert.deepEqual(planLineAxis(3, 40), { min: 0, max: 50, step: 10 });
  // Below 0 near 0: ends at 0.
  assert.deepEqual(planLineAxis(-40, -3), { min: -50, max: 0, step: 10 });
  // One value: a step each side.
  const flat = planLineAxis(5, 5);
  assert.ok(flat.min < 5 && flat.max > 5);
  for (const [low, high] of [[0.1, 0.4], [1200, 1450], [-3, 7], [98.2, 99.9], [0, 1e5]] as const) {
    const axis = planLineAxis(low, high);
    assert.ok(axis.min < low && axis.max > high || axis.min === 0 && low === 0, `${low}..${high}: room at each end`);
    assert.ok((axis.max - axis.min) / axis.step <= 20 + 1e-9, `${low}..${high}: at most 20 steps`);
  }
});
