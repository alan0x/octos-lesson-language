import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAuthoringLesson, parseAuthoringLessonJson } from "../../core/src/index.js";
import { planBarAxis, planDotAxis, dataChartCard } from "../src/data-chart-builder.js";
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
