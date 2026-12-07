// The data chart's own program (decision 0031): its content rules and where everything is drawn.
import test from "node:test";
import assert from "node:assert/strict";
import {
  DATA_CHART_BINDINGS, DATA_CHART_FEATURE, DATA_CHART_KIND, DATA_CHART_LIMITS, DATA_CHART_LINE_FEATURE, DATA_CHART_VIEW_WIDTH,
  dataChartStats, dataChartTextWidth, fitCategoryLabels, formatDataChartNumber, pictureIcons, planDataChart, planDotPlotTicks, stackDots,
  thinLineLabels, validateDataChartContent, type BarChartPlan, type DotPlotPlan, type LineGraphPlan, type PictureGraphPlan,
} from "../src/data-chart.js";
import type { TickLabel } from "../../plugin-math/src/number-line.js";

const fail = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const valid = (content: unknown) => validateDataChartContent(content, "/content", fail);
const invalid = (content: unknown, pattern: RegExp) => assert.throws(() => valid(content), pattern);
const bar = (content: Record<string, unknown>) => planDataChart(content) as BarChartPlan;
const picture = (content: Record<string, unknown>) => planDataChart(content) as PictureGraphPlan;
const dot = (content: Record<string, unknown>) => planDataChart(content) as DotPlotPlan;
const line = (content: Record<string, unknown>) => planDataChart(content) as LineGraphPlan;
const show = (label?: TickLabel) => !label ? "" : label.kind === "text" ? label.text
  : `${label.negative ? "-" : ""}${label.whole !== undefined ? `${label.whole} ` : ""}${label.numerator}/${label.denominator}`;

const categories = (...values: Array<[string, number]>) => values.map(([label, value], index) => ({ as: `c${index + 1}`, label, value }));
const values = (...numbers: number[]) => numbers.map((value, index) => ({ as: `v${index + 1}`, value }));

const fruit = { chart: "bar", categories: categories(["apples", 6], ["bananas", 9], ["grapes", 4], ["oranges", 7]), axis: { min: 0, max: 10, step: 1 } };
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const rainfall = [12, 15, 30, 55, 90, 140, 160, 150, 80, 40, 20, 10];
const rain = {
  chart: "bar", categories: categories(...months.map((month, index): [string, number] => [month, rainfall[index]!])),
  axis: { min: 0, max: 160, step: 20 }, value_label: "Rainfall", unit: "mm", category_label: "Month",
};
const quarters = { chart: "dot", values: values(2, 2.25, 2.25, 2.5, 2.5, 2.5, 2.75, 3, 3, 3.25), axis: { min: 2, max: 3.5, step: 1, parts: 4, label_style: "fraction" }, value_label: "Length", unit: "inches" };
const outlier = { chart: "dot", values: values(2, 3, 3, 4, 4, 5, 21), axis: { min: 0, max: 22, step: 1 }, show_mean: true, show_median: true };

test("the kind, its feature and what a lesson number may drive", () => {
  assert.equal(DATA_CHART_KIND, "data_chart");
  assert.equal(DATA_CHART_FEATURE, "plugin:shared/data-chart@1");
  assert.deepEqual(DATA_CHART_BINDINGS, { categories: ["value"], values: ["value"], points: ["value"] });
  assert.equal(DATA_CHART_LINE_FEATURE, "plugin:shared/data-chart-line@1");
});

test("the three charts are accepted", () => {
  valid(fruit);
  valid({ ...fruit, title: "Fruit we like", show_values: true, show_mean: true, show_median: true, shown: 2 });
  valid({ ...fruit, chart: "picture", icon_value: 2 });
  valid({ ...fruit, chart: "picture" });
  valid(rain);
  valid(quarters);
  valid(outlier);
  valid({ ...outlier, shown: 0 });
  valid({ chart: "dot", values: values(0.5, 1.5), axis: { min: 0, max: 2, step: 0.5 } });
  // Bars may hang below zero.
  valid({ chart: "bar", categories: categories(["Mon", -3], ["Tue", 4]), axis: { min: -5, max: 5, step: 1 } });
});

test("a field the chart does not draw is refused, by name", () => {
  invalid({ ...fruit, colour: "red" }, /\/content\/colour: Unknown data chart field 'colour'/);
  invalid({ ...fruit, chart: "pie" }, /\/content\/chart: The chart is bar, picture, dot or line/);
  invalid({ ...fruit, values: values(1) }, /\/content\/values: A bar chart has no 'values'/);
  invalid({ ...fruit, icon_value: 2 }, /A bar chart has no 'icon_value'/);
  invalid({ ...fruit, chart: "picture", show_mean: true }, /A picture graph has no 'show_mean'/);
  invalid({ ...fruit, chart: "picture", show_values: true }, /A picture graph has no 'show_values'/);
  invalid({ ...outlier, categories: fruit.categories }, /A dot plot has no 'categories'/);
  invalid({ ...outlier, show_values: true }, /A dot plot has no 'show_values'/);
  invalid({ ...outlier, category_label: "x" }, /A dot plot has no 'category_label'/);
  invalid({ ...fruit, axis: { min: 0, max: 10, step: 1, parts: 4 } }, /\/content\/axis\/parts: Unknown data chart field 'parts'/);
  invalid({ ...fruit, categories: [{ as: "c1", label: "apples", value: 6, colour: "red" }] }, /\/content\/categories\/0\/colour/);
  invalid({ ...outlier, values: [{ as: "v1", value: 2, label: "two" }] }, /\/content\/values\/0\/label/);
});

test("limits: 12 categories, 30 values, 20 steps, 100 ticks, 20 icons, 12 parts", () => {
  assert.deepEqual([DATA_CHART_LIMITS.categories, DATA_CHART_LIMITS.values, DATA_CHART_LIMITS.parts], [12, 30, 12]);
  const many = (count: number) => categories(...Array.from({ length: count }, (_unused, index): [string, number] => [`n${index}`, 1]));
  valid({ ...fruit, categories: many(12) });
  invalid({ ...fruit, categories: many(13) }, /A bar chart has 1 to 12 categories/);
  invalid({ ...fruit, categories: [] }, /A bar chart has 1 to 12 categories/);
  invalid({ chart: "bar", axis: fruit.axis }, /A bar chart has 1 to 12 categories/);
  valid({ ...outlier, values: values(...Array.from({ length: 30 }, () => 3)) });
  invalid({ ...outlier, values: values(...Array.from({ length: 31 }, () => 3)) }, /A dot plot has 1 to 30 values/);
  valid({ ...fruit, axis: { min: 0, max: 20, step: 1 } });
  invalid({ ...fruit, axis: { min: 0, max: 21, step: 1 } }, /more than 20 steps/);
  valid({ ...outlier, values: values(3), axis: { min: 0, max: 100, step: 1 } });
  invalid({ ...outlier, values: values(3), axis: { min: 0, max: 101, step: 1 } }, /more than 100 of the smallest ticks/);
  invalid({ ...quarters, axis: { min: 0, max: 10, step: 1, parts: 12 } }, /more than 100 of the smallest ticks/);
  invalid({ ...quarters, axis: { min: 2, max: 3.5, step: 1, parts: 13 } }, /Parts are a whole number from 1 to 12/);
  invalid({ ...quarters, axis: { min: 2, max: 3.5, step: 0.5, parts: 4 } }, /Units cut into parts need a whole-number step/);
  invalid({ ...quarters, axis: { min: 2, max: 3.5, step: 0.5, label_style: "fraction" } }, /Fraction labels need a whole-number step/);
  invalid({ ...quarters, axis: { min: 2, max: 3.5, step: 1, label_style: "mixed" } }, /The label style is fraction or decimal/);
  // A picture graph's axis is its room: max ÷ icon_value places, counted from 0.
  valid({ ...fruit, chart: "picture", icon_value: 10, axis: { min: 0, max: 200, step: 10 } });
  invalid({ ...fruit, chart: "picture", icon_value: 5, axis: { min: 0, max: 105, step: 10 } }, /A column holds at most 20 icons/);
  invalid({ ...fruit, chart: "picture", axis: { min: 1, max: 10, step: 1 } }, /A picture graph counts its icons from 0/);
  invalid({ ...fruit, chart: "picture", icon_value: 3 }, /One icon stands for 1, 2, 5 or 10/);
});

test("the axis is given: min below max, a positive step", () => {
  invalid({ ...fruit, axis: undefined }, /\/content\/axis: Expected an object/);
  invalid({ ...fruit, axis: { min: 0, max: 10 } }, /\/content\/axis\/step/);
  invalid({ ...fruit, axis: { min: 10, max: 10, step: 1 } }, /The axis needs min < max/);
  invalid({ ...fruit, axis: { min: 0, max: 10, step: 0 } }, /The tick step is a positive number/);
  invalid({ ...fruit, axis: { min: 0, max: 1e7, step: 1e6 } }, /\/content\/axis\/max: Expected a number between/);
  invalid({ ...fruit, axis: { min: 0, max: 10, step: 1, auto: true } }, /\/content\/axis\/auto/);
});

test("a written value lies on the axis; a value a lesson number drives may leave it", () => {
  const over = categories(["apples", 6], ["bananas", 12]);
  invalid({ ...fruit, categories: over }, /\/content\/categories\/1\/value: A written value lies on the axis \(0 to 10\)/);
  valid({ ...fruit, categories: over, bindings: [{ target: "c2.value", expression: "n1" }] });
  invalid({ ...outlier, values: values(2, 30) }, /\/content\/values\/1\/value: A written value lies on the axis/);
  valid({ ...outlier, values: values(2, 30), bindings: [{ target: "v2.value", expression: "n1" }] });
  invalid({ ...fruit, categories: [{ as: "c1", label: "apples", value: "6" }] }, /\/content\/categories\/0\/value: Expected a number/);
  invalid({ ...fruit, categories: [{ as: "c1", label: "apples", value: Number.NaN }] }, /Expected a number/);
  invalid({ ...fruit, categories: [{ label: "apples", value: 6 }] }, /\/content\/categories\/0\/as: Each item has a name/);
  invalid({ ...fruit, categories: [{ as: "c1", label: " ", value: 6 }] }, /A category's name is text of 1 to 40 characters/);
  invalid({ ...fruit, categories: [{ as: "c1", label: "x".repeat(41), value: 6 }] }, /A category's name is text of 1 to 40 characters/);
});

test("shown counts the first items; a binding has only a target and an expression", () => {
  valid({ ...fruit, shown: 0 });
  valid({ ...fruit, shown: 4 });
  invalid({ ...fruit, shown: 5 }, /shown is a whole number from 0 to 4, the number of categories/);
  invalid({ ...fruit, shown: 1.5 }, /shown is a whole number/);
  invalid({ ...fruit, shown: -1 }, /shown is a whole number/);
  invalid({ ...fruit, bindings: [{ target: "c1.value", expression: "n1", label: { precision: 0 } }] }, /\/content\/bindings\/0\/label: Unknown data chart field 'label'/);
  invalid({ ...fruit, show_values: "yes" }, /\/content\/show_values: Expected true or false/);
});

test("numbers are printed with at most two decimals", () => {
  assert.equal(formatDataChartNumber(6), "6");
  assert.equal(formatDataChartNumber(6.5), "6.5");
  assert.equal(formatDataChartNumber(19 / 3), "6.33");
  assert.equal(formatDataChartNumber(2.999), "3");
  assert.equal(formatDataChartNumber(-1.25), "−1.25");
  assert.equal(formatDataChartNumber(-0.001), "0");
});

test("the mean and the median come from the values", () => {
  assert.deepEqual(dataChartStats([2, 3, 3, 4, 4, 5, 21]), { mean: 6, median: 4 });
  assert.deepEqual(dataChartStats([2, 3, 3, 4, 4, 5, 5]), { mean: 26 / 7, median: 4 });
  assert.deepEqual(dataChartStats([1, 2, 3, 4]), { mean: 2.5, median: 2.5 });
  assert.deepEqual(dataChartStats([7]), { mean: 7, median: 7 });
  assert.equal(dataChartStats([]), undefined);
  // A value that is not a number is left out.
  assert.deepEqual(dataChartStats([1, Number.NaN, 3]), { mean: 2, median: 2 });
});

test("a bar chart: one slot per category, heights on the given scale", () => {
  const plan = bar(fruit);
  assert.equal(plan.chart, "bar");
  assert.equal(plan.width, DATA_CHART_VIEW_WIDTH);
  assert.equal(plan.bars.length, 4);
  assert.deepEqual(plan.ticks.map((tick) => tick.label), ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
  const span = plan.plot.bottom - plan.plot.top;
  const unit = span / 10;
  for (const [index, value] of [6, 9, 4, 7].entries()) {
    const rect = plan.bars[index]!.rect!;
    assert.ok(Math.abs(rect.height - value * unit) < 1e-6, `bar ${index} is ${value} units tall`);
    assert.ok(Math.abs(rect.y + rect.height - plan.baselineY) < 1e-6, "bars stand on the baseline");
    assert.ok(rect.x >= plan.plot.x0 && rect.x + rect.width <= plan.plot.x1);
  }
  assert.equal(plan.baselineY, plan.plot.bottom);
  // Bars sit side by side, apart, in the order written.
  for (let index = 1; index < 4; index += 1) assert.ok(plan.bars[index]!.rect!.x > plan.bars[index - 1]!.rect!.x + plan.bars[index - 1]!.rect!.width);
  assert.deepEqual(plan.bars.map((each) => each.label.lines), [["apples"], ["bananas"], ["grapes"], ["oranges"]]);
  assert.equal(plan.bars[0]!.valueText, undefined);
  assert.deepEqual(bar({ ...fruit, show_values: true }).bars.map((each) => each.valueText!.text), ["6", "9", "4", "7"]);
});

test("a value between two grid lines lands between them", () => {
  const plan = bar({ ...fruit, axis: { min: 0, max: 10, step: 2 } });
  assert.deepEqual(plan.ticks.map((tick) => tick.value), [0, 2, 4, 6, 8, 10]);
  const top = (index: number) => plan.bars[index]!.rect!.y;
  const line = (value: number) => plan.ticks.find((tick) => tick.value === value)!.y;
  assert.ok(top(3) < line(6) && top(3) > line(8), "7 ends between the lines for 6 and 8");
  assert.ok(Math.abs(top(3) - (line(6) + line(8)) / 2) < 1e-6, "halfway");
  assert.ok(Math.abs(top(1) - (line(8) + line(10)) / 2) < 1e-6, "9 is halfway between 8 and 10");
});

test("shown draws the first N; the frame, the slots and the card do not move", () => {
  const whole = bar(fruit);
  for (let shown = 0; shown <= 4; shown += 1) {
    const plan = bar({ ...fruit, shown });
    assert.equal(plan.shown, shown);
    assert.equal(plan.bars.length, shown);
    assert.deepEqual(plan.bars, whole.bars.slice(0, shown), "each bar is where it will stay");
    assert.deepEqual([plan.height, plan.plot, plan.ticks], [whole.height, whole.plot, whole.ticks]);
  }
  const dots = dot(quarters);
  for (let shown = 0; shown <= 10; shown += 1) {
    const plan = dot({ ...quarters, shown });
    assert.deepEqual(plan.dots, dots.dots.slice(0, shown));
    assert.deepEqual([plan.height, plan.line, plan.diameter, plan.labels], [dots.height, dots.line, dots.diameter, dots.labels]);
  }
  const icons = picture({ ...fruit, chart: "picture" });
  assert.deepEqual(picture({ ...fruit, chart: "picture", shown: 2 }).columns, icons.columns.slice(0, 2));
  assert.equal(picture({ ...fruit, chart: "picture", shown: 2 }).height, icons.height);
});

test("twelve bars: every month's name fits its slot", () => {
  const plan = bar(rain);
  assert.equal(plan.bars.length, 12);
  assert.deepEqual(plan.ticks.map((tick) => tick.label), ["0", "20", "40", "60", "80", "100", "120", "140", "160"]);
  const slot = (plan.plot.x1 - plan.plot.x0) / 12;
  for (const each of plan.bars) {
    assert.equal(each.label.lines.length, 1);
    assert.ok(dataChartTextWidth(each.label.lines[0]!, each.label.fontSize) <= slot - 6);
  }
  assert.equal(plan.valueTitle!.text, "Rainfall (mm)");
  assert.equal(plan.categoryTitle!.text, "Month");
  assert.ok(Math.abs(plan.bars[6]!.rect!.y - plan.plot.top) < 1e-6, "160 reaches the top of the axis");
});

test("category names wrap by words, then shrink, then are cut", () => {
  assert.deepEqual(fitCategoryLabels(months, 34), { fontSize: 13, lineHeight: 16, rows: 1, lines: months.map((month) => [month]) });
  const wrapped = fitCategoryLabels(["Ice cream", "Hot chocolate", "Tea"], 62);
  assert.deepEqual(wrapped.lines, [["Ice cream"], ["Hot", "chocolate"], ["Tea"]]);
  assert.equal(wrapped.rows, 2);
  const full = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const shrunk = fitCategoryLabels(full, 50);
  assert.ok(shrunk.fontSize < 13 && shrunk.fontSize >= 9, `September at ${shrunk.fontSize}px`);
  assert.ok(shrunk.lines.every((lines, index) => lines.length === 1 && lines[0] === full[index]));
  const cut = fitCategoryLabels(["Supercalifragilisticexpialidocious", "ok"], 40);
  assert.equal(cut.fontSize, 9);
  assert.equal(cut.lines[0]!.length, 3);
  assert.ok(cut.lines[0]!.at(-1)!.endsWith("…"));
  assert.ok(cut.lines[0]!.every((line) => dataChartTextWidth(line, 9) <= 40));
  // Only the word that is too wide is cut; the other names keep their words whole.
  const mixed = fitCategoryLabels(["By school bus", "Supercalifragilistic"], 40);
  assert.deepEqual(mixed.lines[0], ["By", "school", "bus"]);
  assert.ok(mixed.lines[1]!.length > 1 && mixed.lines[1]!.join("").replace("…", "").length <= "Supercalifragilistic".length);
  // At the smallest size a name may use the rest of its slot before a word is cut.
  assert.deepEqual(fitCategoryLabels(["By underground train"], 53, 4).lines, [["By", "underground", "train"]]);
  assert.notDeepEqual(fitCategoryLabels(["By underground train"], 53).lines, [["By", "underground", "train"]]);
  // Chinese names break between characters.
  assert.deepEqual(fitCategoryLabels(["苹果", "火龙果和香蕉"], 44).lines, [["苹果"], ["火龙果", "和香蕉"]]);
  for (const fit of [wrapped, shrunk, cut]) assert.ok(fit.lines.flat().every((line) => dataChartTextWidth(line, fit.fontSize) <= (fit === wrapped ? 62 : fit === shrunk ? 50 : 40)));
});

test("a bar past an end of the axis stops at the edge, with a mark and its true number", () => {
  const moved = { ...fruit, show_values: true, categories: categories(["apples", 6], ["bananas", 14]), bindings: [{ target: "c2.value", expression: "n1" }] };
  valid(moved);
  const plan = bar(moved);
  const high = plan.bars[1]!;
  assert.equal(high.rect!.y, plan.plot.top, "clamped at the top of the axis");
  assert.deepEqual(high.overflow!.side, "above");
  assert.ok(high.overflow!.y < plan.plot.top);
  assert.equal(high.valueText!.text, "14");
  assert.ok(high.valueText!.y < high.overflow!.y, "the number clears the mark");
  assert.equal(plan.bars[0]!.overflow, undefined);
  const low = bar({ ...moved, categories: categories(["apples", 6], ["bananas", -3]) }).bars[1]!;
  assert.equal(low.rect!.height, 0);
  assert.equal(low.overflow!.side, "below");
  // The card is the same size wherever the bound value stands.
  assert.equal(bar({ ...moved, categories: categories(["apples", 6], ["bananas", 2]) }).height, plan.height);
  // A value that is not a number draws no bar, and does not throw.
  const missing = bar({ ...moved, show_mean: true, categories: [{ as: "c1", label: "apples", value: 6 }, { as: "c2", label: "bananas", value: Number.NaN }] });
  assert.equal(missing.bars[1]!.rect, undefined);
  assert.equal(missing.mean!.value, 6);
});

test("bars below zero hang from the zero line", () => {
  const plan = bar({ chart: "bar", categories: categories(["Mon", -3], ["Tue", 4]), axis: { min: -5, max: 5, step: 1 } });
  const zero = plan.ticks.find((tick) => tick.value === 0)!.y;
  assert.equal(plan.baselineY, zero);
  assert.ok(Math.abs(plan.bars[0]!.rect!.y - zero) < 1e-6 && plan.bars[0]!.rect!.height > 0, "−3 hangs down from 0");
  assert.ok(Math.abs(plan.bars[1]!.rect!.y + plan.bars[1]!.rect!.height - zero) < 1e-6, "4 stands on 0");
});

test("a bar chart's mean and median are lines across it, with words that never share a place", () => {
  const plan = bar({ ...fruit, show_mean: true, show_median: true });
  assert.equal(plan.mean!.text, "6.5");
  assert.equal(plan.median!.text, "6.5");
  assert.equal(plan.mean!.at, plan.median!.at);
  assert.ok(plan.mean!.label.y < plan.mean!.at && plan.median!.label.y > plan.median!.at);
  const two = bar({ ...fruit, show_mean: true, show_median: true, shown: 3 });
  assert.equal(two.mean!.text, "6.33");
  assert.equal(two.median!.text, "6");
  assert.ok(two.mean!.at < two.median!.at, "the larger value is higher up");
  assert.equal(bar({ ...fruit, show_mean: true, shown: 0 }).mean, undefined, "nothing drawn, nothing to average");
  // Room for the words is kept on the right whether or not they are drawn yet.
  assert.equal(bar({ ...fruit, show_mean: true, shown: 0 }).plot.x1, plan.plot.x1);
  assert.ok(plan.plot.x1 < bar(fruit).plot.x1);
});

test("a picture graph: whole icons and a part of one, never a refusal", () => {
  assert.deepEqual(pictureIcons(6, 1), { whole: 6, part: 0 });
  assert.deepEqual(pictureIcons(7, 2), { whole: 3, part: 0.5 });
  assert.deepEqual(pictureIcons(9, 2), { whole: 4, part: 0.5 });
  assert.deepEqual(pictureIcons(7, 5), { whole: 1, part: 0.4 });
  assert.deepEqual(pictureIcons(25, 10), { whole: 2, part: 0.5 });
  assert.deepEqual(pictureIcons(0, 5), { whole: 0, part: 0 });
  assert.deepEqual(pictureIcons(-2, 1), { whole: 0, part: 0 });
  const ones = picture({ ...fruit, chart: "picture" });
  assert.equal(ones.places, 10);
  assert.deepEqual(ones.columns.map((column) => column.icons.length), [6, 9, 4, 7]);
  assert.ok(ones.columns.every((column) => column.icons.every((icon) => icon.part === 1)));
  const twos = picture({ ...fruit, chart: "picture", icon_value: 2 });
  assert.equal(twos.places, 5);
  assert.deepEqual(twos.columns.map((column) => column.icons.map((icon) => icon.part)), [[1, 1, 1], [1, 1, 1, 1, 0.5], [1, 1], [1, 1, 1, 0.5]]);
  assert.deepEqual(twos.key, { x: twos.key.x, y: twos.key.y, iconValue: 2 });
  for (const plan of [ones, twos]) {
    for (const column of plan.columns) {
      // Icons stack upward from the baseline, touching none of their neighbours, inside the plot.
      column.icons.forEach((icon, index) => {
        assert.equal(icon.cx, column.icons[0]!.cx);
        if (index) assert.ok(column.icons[index - 1]!.cy - icon.cy >= 2 * icon.r);
        assert.ok(icon.cy + icon.r <= plan.plot.bottom && icon.cy - icon.r >= plan.plot.top - 4);
      });
    }
  }
  // Past the room: the column is full, with a mark above it.
  const over = picture({ ...fruit, chart: "picture", categories: categories(["apples", 13]), bindings: [{ target: "c1.value", expression: "n1" }] });
  assert.equal(over.columns[0]!.icons.length, 10);
  assert.equal(over.columns[0]!.overflow!.side, "above");
  assert.ok(over.columns[0]!.overflow!.y > 0);
  // The key writes the unit when one icon stands for more than one; for one it reads "Each ● stands for 1", never
  // "1 books" (owner, 2026-12-07: the lesson's unit is a plural word and is never inflected).
  assert.equal(picture({ ...fruit, chart: "picture", unit: "books", icon_value: 2 }).key.unit, "books");
  assert.equal(picture({ ...fruit, chart: "picture", unit: "books", icon_value: 1 }).key.unit, undefined);
  assert.equal(picture({ ...fruit, chart: "picture", unit: "books" }).key.iconValue, 1);
  assert.equal(picture({ ...fruit, chart: "picture", unit: "books" }).key.unit, undefined);
});

test("a dot plot's line is the number line's: quarters named in lowest terms", () => {
  assert.deepEqual(planDotPlotTicks(quarters.axis as never).map((tick) => show(tick.label)), ["2", "2 1/4", "2 1/2", "2 3/4", "3", "3 1/4", "3 1/2"]);
  assert.deepEqual(planDotPlotTicks({ min: 0, max: 1, step: 1, parts: 4 }).map((tick) => show(tick.label)), ["0", "1/4", "1/2", "3/4", "1"]);
  assert.deepEqual(planDotPlotTicks({ min: 2, max: 3, step: 1, parts: 4, label_style: "decimal" }).map((tick) => show(tick.label)), ["2", "2.25", "2.5", "2.75", "3"]);
  assert.deepEqual(planDotPlotTicks({ min: 0, max: 4, step: 1 }).map((tick) => show(tick.label)), ["0", "1", "2", "3", "4"]);
  assert.deepEqual(planDotPlotTicks({ min: 0, max: 1, step: 0.5 }).map((tick) => show(tick.label)), ["0", "0.5", "1"]);
  // Steps of 2 with halves: every half is a tick, the even numbers are the major ones.
  const halves = planDotPlotTicks({ min: 0, max: 4, step: 2, parts: 2 });
  assert.deepEqual(halves.map((tick) => show(tick.label)), ["0", "1/2", "1", "1 1/2", "2", "2 1/2", "3", "3 1/2", "4"]);
  assert.deepEqual(halves.filter((tick) => tick.major).map((tick) => tick.value), [0, 2, 4]);
  const plan = dot(quarters);
  assert.equal(plan.ticks.length, 7);
  assert.deepEqual(plan.labels.map((label) => show(label.label)), ["2", "2 1/4", "2 1/2", "2 3/4", "3", "3 1/4", "3 1/2"]);
  assert.equal(plan.valueTitle!.text, "Length (inches)");
});

test("equal values stack upward in a column", () => {
  const plan = dot(quarters);
  assert.deepEqual(plan.dots.map((each) => each.level), [0, 0, 1, 0, 1, 2, 0, 0, 1, 0]);
  const at = (value: number) => plan.dots.filter((each) => each.value === value);
  assert.equal(at(2.5).length, 3);
  assert.ok(at(2.5).every((each) => each.cx === at(2.5)[0]!.cx), "one column");
  assert.ok(at(2.5)[0]!.cy > at(2.5)[1]!.cy && at(2.5)[1]!.cy > at(2.5)[2]!.cy, "upward");
  assert.ok(Math.abs((at(2.5)[0]!.cy - at(2.5)[1]!.cy) - plan.diameter) < 1e-6, "touching, not overlapping");
  assert.ok(plan.dots.every((each) => each.cy + each.r < plan.line.y && each.cy - each.r >= plan.top - 1e-6));
  // Values land where they are on the line: 2 1/4 a quarter of the way from 2 to 3.
  const x = (value: number) => plan.ticks.find((tick) => tick.value === value)!.x;
  assert.ok(Math.abs(at(2.25)[0]!.cx - (x(2) + (x(3) - x(2)) / 4)) < 1e-6);
  // A value between two ticks lands between them.
  const between = dot({ chart: "dot", values: values(2.6), axis: { min: 2, max: 3, step: 1, parts: 4 } });
  const tick = (value: number) => between.ticks.find((each) => each.value === value)!.x;
  assert.ok(between.dots[0]!.cx > tick(2.5) && between.dots[0]!.cx < tick(2.75));
});

test("stackDots: a dot takes the lowest level where it touches none placed before it", () => {
  assert.deepEqual(stackDots([10, 10, 10, 40, 10], 18), [0, 1, 2, 0, 3]);
  assert.deepEqual(stackDots([10, 28, 46], 18), [0, 0, 0], "neighbouring ticks a dot apart do not touch");
  assert.deepEqual(stackDots([10, 20, 30], 18), [0, 1, 0], "a dot sliding past climbs over the one in its way");
  assert.deepEqual(stackDots([], 18), []);
});

test("thirty values with a stack of nine: the dots shrink to fit, inside the card", () => {
  const data = [...Array.from({ length: 9 }, () => 5), ...Array.from({ length: 6 }, () => 4), ...Array.from({ length: 5 }, () => 6), 1, 2, 2, 3, 3, 3, 7, 7, 8, 9];
  assert.equal(data.length, 30);
  const content = { chart: "dot", values: values(...data), axis: { min: 0, max: 10, step: 1 } };
  valid(content);
  const plan = dot(content);
  assert.equal(plan.dots.length, 30);
  assert.equal(Math.max(...plan.dots.map((each) => each.level)), 8);
  assert.ok(plan.diameter <= 18);
  assert.ok(plan.dots.every((each) => each.cy - each.r >= plan.top - 1e-6 && each.cy + each.r < plan.line.y), "every dot between the top and the line");
  // All thirty on one value: thirty small dots, still inside.
  const tower = dot({ chart: "dot", values: values(...Array.from({ length: 30 }, () => 5)), axis: { min: 0, max: 10, step: 1 } });
  assert.equal(Math.max(...tower.dots.map((each) => each.level)), 29);
  assert.ok(tower.diameter < 6 && tower.diameter >= 5);
  assert.ok(tower.dots.every((each) => each.cy - each.r >= tower.top - 1e-6));
  // Crowded ticks: a dot is never wider than the smallest tick.
  const crowded = dot({ chart: "dot", values: values(1, 1.1, 1.2), axis: { min: 0, max: 5, step: 1, parts: 10 } });
  const spacing = crowded.ticks[1]!.x - crowded.ticks[0]!.x;
  assert.ok(crowded.diameter <= spacing + 1e-9);
  assert.deepEqual(crowded.dots.map((each) => each.level), [0, 0, 0]);
});

test("a dot plot's mean and median: computed from the dots drawn, placed on the line", () => {
  const plan = dot(outlier);
  assert.equal(plan.mean!.value, 6);
  assert.equal(plan.mean!.text, "6");
  assert.equal(plan.median!.value, 4);
  const x = (value: number) => plan.ticks.find((tick) => tick.value === value)!.x;
  assert.ok(Math.abs(plan.mean!.at - x(6)) < 1e-6 && Math.abs(plan.median!.at - x(4)) < 1e-6);
  // The outlier pulled in to 5: the mean moves, the median stays.
  const pulled = dot({ ...outlier, values: values(2, 3, 3, 4, 4, 5, 5) });
  assert.equal(pulled.mean!.text, "3.71");
  assert.ok(pulled.mean!.at < plan.mean!.at);
  assert.equal(pulled.median!.at, plan.median!.at);
  // The words sit on different rows: the median's above the stacks, the mean's below the line.
  assert.ok(plan.median!.label.y < plan.top && plan.mean!.label.y > plan.line.y);
  // Only the values drawn count.
  const first = dot({ ...outlier, shown: 3 });
  assert.equal(first.mean!.text, "2.67");
  assert.equal(first.median!.text, "3");
  assert.equal(dot({ ...outlier, shown: 0 }).mean, undefined);
  assert.equal(dot({ ...outlier, shown: 0 }).height, plan.height);
  // Without the marks the card is lower, and nothing is planned for them.
  const plain = dot({ ...outlier, show_mean: false, show_median: false });
  assert.equal(plain.mean, undefined);
  assert.ok(plain.height < plan.height);
});

test("a bound dot: the axis and the dots keep their size wherever it goes", () => {
  const bound = (last: number) => dot({ ...outlier, values: values(2, 3, 3, 4, 4, 5, last), bindings: [{ target: "v7.value", expression: "n1" }] });
  const start = bound(21);
  for (const last of [21, 13.4, 5.6, 5, 3, 0, -4, 30]) {
    const plan = bound(last);
    assert.deepEqual([plan.height, plan.line, plan.diameter, plan.ticks, plan.labels], [start.height, start.line, start.diameter, start.ticks, start.labels], `at ${last}`);
    assert.deepEqual(plan.dots.slice(0, 6), start.dots.slice(0, 6), "the written dots stay put");
    assert.ok(plan.dots.every((each) => each.cy - each.r >= plan.top - 1e-6));
  }
  // Landing on 5 it sits on the 5 already there; on 3, on the two there.
  assert.equal(bound(5).dots[6]!.level, 1);
  assert.equal(bound(3).dots[6]!.level, 2);
  assert.equal(bound(5).dots[6]!.cx, bound(5).dots[5]!.cx);
  // Past an end of the line it waits at the edge, marked; the mean still counts its true value.
  const over = bound(30);
  assert.equal(over.dots[6]!.cx, over.line.x1);
  assert.equal(over.dots[6]!.overflow!.side, "above");
  assert.ok(over.dots[6]!.overflow!.x > over.line.x1);
  assert.equal(over.mean!.value, 51 / 7);
  const under = bound(-4);
  assert.equal(under.dots[6]!.cx, under.line.x0);
  assert.equal(under.dots[6]!.overflow!.side, "below");
  assert.ok(under.dots[6]!.overflow!.x < under.line.x0);
  // Canonical content names the bound value by its fragment id.
  const canonical = dot({
    ...outlier, values: [{ id: "l:node:chart:fragment:v1", value: 3 }, { id: "l:node:chart:fragment:v2", value: 3 }],
    bindings: [{ target: "l:node:chart:fragment:v2.value", expression: "n1" }],
  });
  assert.deepEqual(canonical.dots.map((each) => each.id), ["l:node:chart:fragment:v1", "l:node:chart:fragment:v2"]);
  assert.deepEqual(canonical.dots.map((each) => each.level), [0, 1]);
});

// A line graph (Phase 2B-1): named points along the bottom, joined in order.
const points = (...rows: Array<[string, number, number?]>) => rows.map(([label, value, x], index) => ({ as: `p${index + 1}`, label, value, ...(x !== undefined ? { x } : {}) }));
const temps = { chart: "line", points: points(["Mon", 14], ["Tue", 17], ["Wed", 16], ["Thu", 21], ["Fri", 19]), axis: { min: 10, max: 24, step: 2 }, value_label: "Temperature", unit: "°C", category_label: "Day" };
const years = (...xs: number[]) => ({ chart: "line", points: points(...xs.map((x, index): [string, number, number] => [String(x), 100 + index * 10, x])), axis: { min: 90, max: 200, step: 10 } });

test("a line graph: its points, their names and numbers; x on every point or none, increasing", () => {
  valid(temps);
  valid({ ...temps, show_values: true, shown: 2 });
  valid(years(2000, 2005, 2010, 2020));
  invalid({ ...temps, points: [] }, /1 to 16 points/);
  invalid({ ...temps, points: points(...Array.from({ length: 17 }, (_, index): [string, number] => [`d${index}`, 12])) }, /1 to 16 points/);
  invalid({ ...temps, show_mean: true }, /show_mean/);
  invalid({ ...temps, points: [{ as: "p1", label: "", value: 12 }] }, /point's name is text/);
  invalid({ ...temps, points: [{ as: "p1", label: "Mon", value: 12, y: 3 }] }, /y/);
  invalid({ ...temps, points: [{ as: "p1", label: "Mon", value: 12, x: "soon" }] }, /\/points\/0\/x/);
  // Some points with x and some without: no number is invented for the others.
  invalid({ ...temps, points: points(["Mon", 14, 1], ["Tue", 17], ["Wed", 16, 3]) }, /\/points\/1\/x: Every point has an x, or none does/);
  // Equal or decreasing x: the points are never re-ordered.
  invalid(years(2000, 2005, 2005), /\/points\/2\/x: The points' x values increase left to right: point 3's is not more than point 2's/);
  invalid(years(2000, 2010, 2005), /\/points\/2\/x: The points' x values increase/);
  invalid({ ...temps, points: points(["Mon", 30]) }, /A written value lies on the axis \(10 to 24\)/);
  invalid({ ...temps, axis: { min: 0, max: 100, step: 1 } }, /more than 20 steps/);
});

test("a line graph's axis need not start at 0; its points join in order", () => {
  const plan = line(temps);
  assert.equal(plan.spacing, "even");
  assert.deepEqual(plan.ticks.map((tick) => tick.value), [10, 12, 14, 16, 18, 20, 22, 24]);
  assert.equal(plan.ticks[0]!.y, plan.plot.bottom);
  assert.equal(plan.ticks.at(-1)!.y, plan.plot.top);
  // Evenly: one slot per point, the point in its middle.
  const slot = (plan.plot.x1 - plan.plot.x0) / 5;
  plan.points.forEach((point, index) => assert.ok(Math.abs(point.cx - (plan.plot.x0 + slot * (index + 0.5))) < 1e-9));
  assert.deepEqual(plan.points.map((point) => point.cy), [14, 17, 16, 21, 19].map((value) => plan.plot.bottom - (value - 10) / 14 * (plan.plot.bottom - plan.plot.top)));
  assert.equal(plan.segments.length, 4);
  plan.segments.forEach((segment, index) => assert.deepEqual(segment, { x1: plan.points[index]!.cx, y1: plan.points[index]!.cy, x2: plan.points[index + 1]!.cx, y2: plan.points[index + 1]!.cy }));
  assert.ok(plan.labels.every((label) => label.shown), "evenly spaced names are all written");
  assert.equal(plan.valueTitle!.text, "Temperature (°C)");
  assert.equal(plan.categoryTitle!.text, "Day");
  assert.ok(plan.points.every((point) => !point.valueText));
  const values = line({ ...temps, show_values: true });
  assert.deepEqual(values.points.map((point) => point.valueText!.text), ["14", "17", "16", "21", "19"]);
  // Away from the lines: under a point lower than its neighbours (Mon, Wed, and Fri after Thu), above the others.
  assert.deepEqual(values.points.map((point) => point.valueText!.y > point.cy), [true, false, true, false, true]);
  assert.deepEqual(line({ ...temps, show_values: true, shown: 3 }).points.map((point) => point.valueText!.y), values.points.slice(0, 3).map((point) => point.valueText!.y), "the place does not depend on shown");
});

test("a line graph's shown draws and joins the first N; the frame, the marks and the names do not move", () => {
  const all = line(temps);
  for (const shown of [0, 1, 2, 5]) {
    const plan = line({ ...temps, shown });
    assert.equal(plan.points.length, shown);
    assert.equal(plan.segments.length, Math.max(0, shown - 1));
    assert.deepEqual([plan.height, plan.plot, plan.ticks, plan.marks, plan.labels], [all.height, all.plot, all.ticks, all.marks, all.labels], `shown ${shown}`);
    assert.deepEqual(plan.points, all.points.slice(0, shown));
  }
});

test("points spaced by x: in proportion between the first and the last; evenly spaced x lands where even spacing does", () => {
  const even = line(temps);
  const byX = line({ ...temps, points: temps.points.map((point, index) => ({ ...point, x: 10 + index * 5 })) });
  assert.equal(byX.spacing, "by_x");
  byX.points.forEach((point, index) => assert.ok(Math.abs(point.cx - even.points[index]!.cx) < 1e-9));
  const gaps = line(years(2000, 2001, 2010, 2020));
  const [a, b, c, d] = gaps.points.map((point) => point.cx) as [number, number, number, number];
  assert.ok(Math.abs((b - a) / (d - a) - 1 / 20) < 1e-9);
  assert.ok(Math.abs((c - a) / (d - a) - 10 / 20) < 1e-9);
  assert.deepEqual(gaps.marks.map((mark) => mark.x), [a, b, c, d]);
});

test("names of points close together are thinned: the first and the last always, then each that meets none kept", () => {
  assert.deepEqual(thinLineLabels([0, 10, 50, 100], [30, 30, 30, 30]), [true, false, true, true]);
  assert.deepEqual(thinLineLabels([0, 95, 100], [30, 30, 30]), [true, false, true]);
  assert.deepEqual(thinLineLabels([50], [30]), [true]);
  const close = line(years(2000, 2001, 2002, 2010, 2020));
  assert.deepEqual(close.labels.map((label) => label.shown), [true, false, false, true, true]);
  assert.equal(close.marks.length, 5, "every point keeps its mark on the bottom line");
});

test("a point with no number breaks the line: its neighbours are not joined across it", () => {
  const plan = line({ ...temps, points: temps.points.map((point, index) => index === 2 ? { ...point, value: Number.NaN } : point) });
  assert.deepEqual(plan.points.map((point) => point.id), ["p1", "p2", "p4", "p5"]);
  assert.deepEqual(plan.segments.map((segment) => [segment.x1, segment.x2]), [[plan.points[0]!.cx, plan.points[1]!.cx], [plan.points[2]!.cx, plan.points[3]!.cx]]);
});

test("a bound point past an end of the axis waits at the edge with a mark; the chart keeps its size", () => {
  const bound = (value: number) => line({ ...temps, points: points(["Mon", 14], ["Tue", value]), bindings: [{ target: "p2.value", expression: "n1" }] });
  const start = bound(17);
  for (const value of [17, 30, 2]) {
    const plan = bound(value);
    assert.deepEqual([plan.height, plan.ticks, plan.marks], [start.height, start.ticks, start.marks]);
  }
  assert.equal(bound(30).points[1]!.cy, start.plot.top);
  assert.equal(bound(30).points[1]!.overflow!.side, "above");
  assert.equal(bound(2).points[1]!.cy, start.plot.bottom);
  assert.equal(bound(2).points[1]!.overflow!.side, "below");
});
