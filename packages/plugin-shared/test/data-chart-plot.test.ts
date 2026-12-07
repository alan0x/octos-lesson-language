import test from "node:test";
import assert from "node:assert/strict";
import { compileMathExpression, validateAuthoringLesson, type AuthoringLesson } from "../../core/src/index.js";
import { bestFitLine, fitLine, lineEquation, lineExpression, planChartAxis, plotChartContent, type PlotChartInput } from "../src/data-chart-plot.js";

function lessonWith(content: Record<string, unknown>, variables: unknown[] = []): AuthoringLesson {
  return {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Chart check", goals: ["Check the chart"], variables },
    steps: [{ key: "show", purpose: "Show it", beats: [{ key: "beat", say: "Here it is.", actions: [
      { do: "write", as: "chart", kind: "plot", role: "main_visual", content, place: { relation: "new_region" } }] }] }],
    close: { summary: "Done.", focus: ["chart"] },
  } as unknown as AuthoringLesson;
}
const slider = (as: string, initial: number, min: number, max: number) => ({ as, label: as, initial, min, max, control: { kind: "slider", step: 1 } });
const PRACTICE: Array<[number, number]> = [[1, 62], [2, 65], [3, 71], [4, 70], [5, 78], [6, 80], [7, 85], [8, 88]];
const value = (expression: string, scope: Record<string, number> = {}) => compileMathExpression(expression, Object.keys(scope))(scope);

test("an axis ends on round numbers, with room, and starts at 0 when the data sits near 0", () => {
  assert.deepEqual(planChartAxis(1, 8), { min: 0, max: 10 });
  assert.deepEqual(planChartAxis(62, 88), { min: 60, max: 90 });
  assert.deepEqual(planChartAxis(-10, 14), { min: -15, max: 15 });
  assert.deepEqual(planChartAxis(5, 5), { min: 3.5, max: 6.5 });
});

test("a scatter plot is points on a plot; the learner's line is a curve on two lesson numbers", () => {
  const input: PlotChartInput = {
    chart: "scatter", pairs: PRACTICE.map(([x, y]) => ({ x, y })), x_label: "hours", y_label: "score", show: ["tilt_line"],
    lesson_numbers: [{ name: "n1", initial: 2, min: 0, max: 6 }, { name: "n2", initial: 60, min: 50, max: 70 }], tilt: { slope: "n1", height: "n2" },
  };
  const content = plotChartContent(input) as Record<string, any>;
  validateAuthoringLesson(lessonWith(content, [slider("n1", 2, 0, 6), slider("n2", 60, 50, 70)]));
  assert.equal(content.points.length, 8);
  assert.deepEqual(content.curves, [{ as: "tilt-line", expression: "n1*x+n2", label: "line" }]);
  assert.deepEqual(content.axes, { x: { min: 0, max: 10, label: "hours" }, y: { min: 60, max: 90, label: "score" } });
});

test("the line of best fit is computed by the program, and follows a value on a lesson number", () => {
  const fixed = plotChartContent({ chart: "scatter", pairs: [[10, 27], [20, 54], [30, 80], [40, 109], [50, 135]].map(([x, y]) => ({ x: x!, y: y! })), show: ["best_fit"] }) as Record<string, any>;
  validateAuthoringLesson(lessonWith(fixed));
  const fit = fixed.curves[0].expression as string;
  assert.ok(Math.abs(value(fit, { x: 30 }) - 81) < 1e-9 && Math.abs(value(fit, { x: 40 }) - value(fit, { x: 30 }) - 27.1) < 1e-9, fit);
  // No slope triangle (review of #147): the still line's legend gives its equation, computed by the program.
  assert.equal(fixed.measurement, undefined);
  assert.equal(fixed.points.length, 5);
  assert.equal(fixed.curves[0].label, "line of best fit（y = 2.71x − 0.3）");
  assert.equal(fixed.bindings, undefined);

  const numbers = [{ name: "n1", initial: 88, min: 56, max: 94 }];
  const moving = plotChartContent({ chart: "scatter", pairs: PRACTICE.map(([x, y], index) => ({ x, y: index === 7 ? "n1" : y })), show: ["best_fit"], lesson_numbers: numbers }) as Record<string, any>;
  validateAuthoringLesson(lessonWith(moving, [slider("n1", 88, 56, 94)]));
  for (const last of [56, 60, 88, 94]) {
    const pairs = PRACTICE.map(([x, y], index) => [x, index === 7 ? last : y] as const);
    const mx = 4.5, my = pairs.reduce((a, pair) => a + pair[1], 0) / 8;
    const slope = pairs.reduce((a, [x, y]) => a + (x - mx) * (y - my), 0) / 42;
    assert.ok(Math.abs(value(moving.curves[0].expression, { x: 6, n1: last }) - (my + slope * 1.5)) < 1e-9, `last = ${last}`);
  }
  // The moved point follows its number; the line's legend is its label, the player adds the equation at the values.
  assert.deepEqual(moving.bindings.map((binding: { target: string }) => binding.target), ["p8.y"]);
  assert.equal(moving.curves[0].label, "line of best fit");
  // The axis holds the whole range the slider can reach, so it never changes while it moves.
  assert.deepEqual(moving.axes.y, { min: 50, max: 100, label: "" });
  assert.equal(bestFitLine([{ x: { text: "3", initial: 3, min: 3, max: 3, bound: false }, y: { text: "1", initial: 1, min: 1, max: 1, bound: false } },
    { x: { text: "3", initial: 3, min: 3, max: 3, bound: false }, y: { text: "2", initial: 2, min: 2, max: 2, bound: false } }]), undefined);
});

test("a line graph joins neighbours with straight pieces of one function, and is built up by `shown`", () => {
  const temps = [-10, -5, 0, 0, 0, 0, 6, 14];
  const input: PlotChartInput = { chart: "line", pairs: temps.map((y, x) => ({ x, y })), x_label: "minutes", y_label: "°C" };
  const all = plotChartContent(input) as Record<string, any>;
  validateAuthoringLesson(lessonWith(all));
  assert.equal(all.curves.length, 7);
  assert.ok(all.curves.every((curve: { series: string }) => curve.series === "data"));
  temps.slice(0, -1).forEach((y, index) => {
    assert.ok(Math.abs(value(all.curves[index].expression, { x: index }) - y) < 1e-9 && Math.abs(value(all.curves[index].expression, { x: index + 1 }) - temps[index + 1]!) < 1e-9);
  });
  const three = plotChartContent({ ...input, shown: 3 }) as Record<string, any>;
  validateAuthoringLesson(lessonWith(three));
  assert.deepEqual([three.points.length, three.curves.length], [3, 2]);
  assert.deepEqual(three.axes, all.axes, "the axes do not change as readings are added");
  assert.throws(() => plotChartContent({ chart: "line", pairs: [{ x: 2, y: 1 }, { x: 2, y: 3 }] }), /increase/u);
  // The pieces are the data's line, not formulas: no legend item (review of #147).
  assert.ok(all.curves.every((curve: { legend?: boolean }) => curve.legend === false));
  assert.throws(() => plotChartContent({ chart: "scatter", pairs: Array.from({ length: 17 }, (_, x) => ({ x, y: x })) }), /1 to 16/u);
});

test("review of #147: names x and y, an x on a slider under the line of best fit, and a still line from plain numbers", () => {
  const pairs = [{ x: 1, y: 2 }, { x: 2, y: 4 }, { x: 3, y: "x" }];
  assert.throws(() => plotChartContent({ chart: "scatter", pairs, show: ["best_fit"], lesson_numbers: [{ name: "x", initial: 5, min: 0, max: 8 }] }), /not x or y/u);
  assert.throws(() => plotChartContent({ chart: "line", pairs: [{ x: 0, y: "y" }, { x: 1, y: 2 }], lesson_numbers: [{ name: "y", initial: 1, min: 0, max: 8 }] }), /not x or y/u);
  // With the line of best fit every x is a plain number: a bound x could make them all equal and the line undefined.
  assert.throws(() => plotChartContent({ chart: "scatter", pairs: [{ x: 3, y: 2 }, { x: "n1", y: 6 }], show: ["best_fit"], lesson_numbers: [{ name: "n1", initial: 5, min: 0, max: 8 }] }), /plain numbers/u);
  // Without it an x may follow a lesson number.
  const free = plotChartContent({ chart: "scatter", pairs: [{ x: 3, y: 2 }, { x: "n1", y: 6 }], lesson_numbers: [{ name: "n1", initial: 5, min: 0, max: 8 }] }) as Record<string, any>;
  validateAuthoringLesson(lessonWith(free, [slider("n1", 5, 0, 8)]));
  // A line across the plot from plain numbers is drawn still, its equation in the legend.
  const still = plotChartContent({ chart: "scatter", pairs: PRACTICE.map(([x, y]) => ({ x, y })), show: ["tilt_line"], tilt: { slope: 3.5, height: 58 }, line_label: "直线" }) as Record<string, any>;
  validateAuthoringLesson(lessonWith(still));
  assert.deepEqual(still.curves, [{ as: "tilt-line", expression: "3.5*x+58", label: "直线（y = 3.5x + 58）" }]);
});

test("a component's line of best fit from plain numbers, or why there is none; its expression draws it", () => {
  assert.deepEqual(fitLine([{ x: 1, y: 3 }, { x: 2, y: 5 }, { x: 3, y: 8 }, { x: 4, y: 10 }]), { slope: 2.4, height: 0.5 });
  assert.equal(fitLine([]), "few_points");
  assert.equal(fitLine([{ x: 2, y: 3 }]), "few_points");
  assert.equal(fitLine([{ x: 2, y: 3 }, { x: 2, y: 9 }, { x: 2, y: 1 }]), "same_x");
  for (const [slope, height] of [[2.4, 0.5], [-0.5, -2], [0, 3], [1e-7, -123.45], [-123.45, -678.9]] as const) {
    const expression = lineExpression(slope, height);
    assert.ok(!/e[-+]?\d/u.test(expression) && !expression.includes("--") && !expression.includes("+-"), expression);
    for (const x of [-3, 0, 2.5]) assert.ok(Math.abs(value(expression, { x }) - (slope * x + height)) < 1e-9, `${expression} at ${x}`);
  }
  assert.equal(lineEquation(-123.45, -678.9), "y = −123.45x − 678.9");
});
