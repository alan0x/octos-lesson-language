// The data-chart family as components (decision 0034): each one's truth table (spec D2) over boundary and
// learner-reachable combinations, its refusals, its facts, and that every adjustable parameter has a control.
import test from "node:test";
import assert from "node:assert/strict";
import {
  adjustableAddresses, applyLearnerSet, callComponent, componentCardFacts, componentParameterValue, parameterLimits, planLessonSet,
  type ComponentCardState, type ComponentDefinition, type JsonObject,
} from "../../core/src/index.js";
import {
  DATA_CHART_LIMITS, LINE_GRAPH_COMPONENT, PICTURE_GRAPH_COMPONENT, pictureColumns, pictureIconValue, planDataChart, validateDataChartContent,
  type LineGraphPlan, type PictureGraphPlan,
} from "../src/index.js";

const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const call = (component: string, args: JsonObject) => callComponent({ component, args }, "content", failing);

/**
 * Every adjustable address of the card has a control (limits) now; each number the learner can reach (the ends of its
 * control) and each switch keeps the frame, draws a chart the data chart program accepts, and keeps the card's size.
 */
export function learnerReach(definition: ComponentDefinition, card: ComponentCardState, check: (moved: ComponentCardState, at: string) => void): number {
  let states = 0;
  for (const address of adjustableAddresses(definition, card.args)) {
    const limits = parameterLimits(definition, card, address.path);
    assert.ok(limits, `${address.path} has a control`);
    const values = limits!.type === "number" || limits!.type === "integer" ? [limits!.min, limits!.max] : limits!.type === "boolean" ? [true, false] : limits!.choices;
    for (const value of values) {
      const moved = applyLearnerSet(definition, card, address.path, value, failing);
      assert.deepEqual(moved.frame, card.frame, `${address.path} = ${String(value)}: the frame stays`);
      check(moved, `${address.path} = ${String(value)}`);
      states += 1;
    }
  }
  return states;
}

const chartOf = (card: ComponentCardState) => card.derived.chart as JsonObject;

// --- Line graph ---

const days = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const pointSets: Record<string, Array<{ label: string; value: number; x?: number }>> = {
  week: days.map((label, index) => ({ label, value: [14, 17, 16, 21, 19][index]! })),
  years: [[1990, 50], [2000, 62], [2005, 70], [2020, 110]].map(([x, value]) => ({ label: String(x), value: value!, x: x! })),
  negative: [-8, -3, 2, -1].map((value, index) => ({ label: `T${index + 1}`, value })),
  decimals: [0.25, 0.5, 0.45, 0.8].map((value, index) => ({ label: `w${index + 1}`, value })),
  large: [12000, 15500, 14000].map((value, index) => ({ label: `Y${index + 1}`, value })),
  flat: [5, 5, 5].map((value, index) => ({ label: `d${index + 1}`, value })),
  two: [{ label: "start", value: 3 }, { label: "end", value: 9 }],
  sixteen: Array.from({ length: 16 }, (_, index) => ({ label: `${index + 1}`, value: (index * 7) % 11 })),
};

test("line graph: every shown count and switch draws a line graph the data chart program accepts; one size", () => {
  let cases = 0, reached = 0;
  for (const [name, points] of Object.entries(pointSets)) {
    for (const shown of [undefined, 0, 1, points.length]) {
      for (const flags of [0, 1, 2, 3]) {
        const args = { value_label: "Value", points, ...(shown === undefined ? {} : { shown }), show_values: Boolean(flags & 1), show_table: Boolean(flags & 2) };
        const card = call("shared/line_graph@1", args);
        const chart = chartOf(card);
        validateDataChartContent(chart, `${name}/${shown}/${flags}`, failing);
        const plan = planDataChart(chart) as LineGraphPlan;
        const drawn = shown ?? points.length;
        assert.equal(plan.chart, "line");
        assert.equal(plan.points.length, drawn);
        assert.equal(plan.segments.length, Math.max(0, drawn - 1));
        assert.equal(plan.spacing, points.every((point) => point.x !== undefined) ? "by_x" : "even");
        assert.equal(card.frame.table === true, flags >= 2, "room for the table only when the lesson shows it");
        if (flags & 2) {
          const rows = (card.derived.table as { rows: string[][] }).rows;
          assert.equal(rows.length, points.length);
          assert.deepEqual(rows.map((row) => row[0] !== ""), points.map((_, index) => index < drawn), "rows not drawn yet are blank");
        } else assert.equal(card.derived.table, undefined);
        reached += learnerReach(LINE_GRAPH_COMPONENT, card, (moved, at) => {
          validateDataChartContent(chartOf(moved), at, failing);
          assert.equal(planDataChart(chartOf(moved)).height, plan.height, `${name} ${at}: the card keeps its size`);
        });
        cases += 1;
      }
    }
  }
  assert.equal(cases, 8 * 4 * 4);
  assert.ok(reached > 1000);
});

test("line graph: the value axis need not start at 0; a lesson's value past it widens it, a learner's never", () => {
  const week = call("shared/line_graph@1", { value_label: "°C", points: pointSets.week! });
  assert.deepEqual(week.frame.axis, { min: 12, max: 22, step: 2 });
  assert.deepEqual(parameterLimits(LINE_GRAPH_COMPONENT, week, "points.r1.value"), { type: "number", min: 12, max: 22, step: 1 });
  const hot = planLessonSet(LINE_GRAPH_COMPONENT, week, "points.r4.value", 30, failing).card;
  assert.ok((hot.frame.axis as { max: number }).max >= 30);
  assert.deepEqual(hot.settled?.map((record) => record.field), ["axis"]);
  assert.throws(() => applyLearnerSet(LINE_GRAPH_COMPONENT, week, "points.r4.value", 30, failing), /cannot be set to 30/);
  // Only the points' values are the learner's: names and x are fixed.
  assert.deepEqual(adjustableAddresses(LINE_GRAPH_COMPONENT, week.args).map((address) => address.path),
    ["points.r1.value", "points.r2.value", "points.r3.value", "points.r4.value", "points.r5.value", "shown", "show_values", "show_table"]);
  assert.equal(componentParameterValue(week, "shown"), 5);
});

test("line graph: x on some points only, equal or decreasing x, too few or too many points are refused", () => {
  const refuse = (points: unknown[], pattern: RegExp, extra: JsonObject = {}) =>
    assert.throws(() => call("shared/line_graph@1", { value_label: "v", points, ...extra } as JsonObject), pattern);
  refuse([{ label: "a", value: 1, x: 1 }, { label: "b", value: 2 }], /every point has an x, or none does/);
  refuse([{ label: "a", value: 1, x: 1 }, { label: "b", value: 2, x: 1 }], /point 2's is not more than point 1's/);
  refuse([{ label: "a", value: 1, x: 3 }, { label: "b", value: 2, x: 1 }], /point 2's is not more than point 1's/);
  refuse([{ label: "a", value: 1 }], /2 to 16 rows/);
  refuse(Array.from({ length: 17 }, (_, index) => ({ label: `${index}`, value: 1 })), /2 to 16 rows/);
  refuse(pointSets.two!, /shown is at most the number of points \(2\)/, { shown: 3 });
  refuse([{ label: "a", value: 1 }, { label: "b", value: 2, colour: "red" }], /has no 'colour'/);
});

test("line graph: its fact is how many points are drawn, from the lesson's values", () => {
  const card = call("shared/line_graph@1", { value_label: "v", points: pointSets.week!, shown: 2 });
  assert.deepEqual(componentCardFacts(card).map((fact) => [fact.name, fact.value, fact.text]), [["drawn", 2, "2"]]);
  const moved = applyLearnerSet(LINE_GRAPH_COMPONENT, card, "shown", 5, failing);
  assert.deepEqual(componentCardFacts(moved).map((fact) => fact.value), [2], "a learner's values are never facts");
});

// --- Picture graph ---

const rowSets: Record<string, number[]> = {
  small: [4, 6, 2],
  zeros: [0, 0],
  one: [7],
  twenty: [20, 3, 11],
  past20: [45, 12],
  hundreds: [500, 120, 0],
  twelve: Array.from({ length: 12 }, (_, index) => (index * 5) % 17),
};
const rowsFrom = (values: number[]) => values.map((value, index) => ({ label: `C${index + 1}`, value }));

/** Every icon lies in its column's slot and inside the plot; each column draws its count in icons of the key. */
function checkPicture(plan: PictureGraphPlan, values: number[], at: string) {
  const slot = (plan.plot.x1 - plan.plot.x0) / values.length;
  plan.columns.forEach((column, index) => {
    const middle = plan.plot.x0 + slot * (index + 0.5);
    const whole = column.icons.filter((icon) => icon.part === 1).length;
    const part = column.icons.find((icon) => icon.part < 1)?.part ?? 0;
    assert.ok(Math.abs(whole * plan.iconValue + part * plan.iconValue - Math.min(values[index]!, plan.places * plan.iconValue)) < 1e-6, `${at}: column ${index + 1} draws its count`);
    for (const icon of column.icons) {
      assert.ok(icon.r > 0, `${at}: an icon is drawn`);
      assert.ok(Math.abs(icon.cx - middle) + icon.r <= slot / 2 + 1e-6, `${at}: column ${index + 1}'s icons stay in its slot`);
      // The column stands 3 above the baseline (as the data chart always drew it), so a full column may reach 3 over the top.
      assert.ok(icon.cy - icon.r >= plan.plot.top - 3 - 1e-6 && icon.cy + icon.r <= plan.plot.bottom + 1e-6, `${at}: icons stay in the plot`);
    }
  });
}

test("picture graph: every key, shown count and switch draws the counts in icons; past 20 they shrink; one size", () => {
  let cases = 0, reached = 0;
  for (const [name, values] of Object.entries(rowSets)) {
    for (const iconValue of [undefined, 1, 2, 5, 10]) {
      for (const shown of [undefined, 0, values.length]) {
        for (const showTable of [false, true]) {
          const args = { value_label: "Books", rows: rowsFrom(values), ...(iconValue === undefined ? {} : { icon_value: iconValue }), ...(shown === undefined ? {} : { shown }), show_table: showTable };
          const at = `${name}/${iconValue}/${shown}/${showTable}`;
          const card = call("shared/picture_graph@1", args);
          const chart = chartOf(card);
          const plan = planDataChart(chart) as PictureGraphPlan;
          const key = iconValue ?? pictureIconValue(Math.max(...values));
          assert.equal(plan.iconValue, key, `${at}: the key is the lesson's, else the body's`);
          assert.equal(plan.places, Math.max(1, Math.ceil(Math.max(...values) / key)), `${at}: room for the tallest column`);
          // Up to 20 icons a column the chart is one the data chart program's own picture graphs also accept.
          if (plan.places <= DATA_CHART_LIMITS.icons) validateDataChartContent(chart, at, failing);
          assert.equal(plan.columns.length, shown ?? values.length);
          checkPicture(plan, values, at);
          assert.equal(card.frame.table === true, showTable);
          if (showTable) assert.equal((card.derived.table as { rows: unknown[] }).rows.length, values.length);
          reached += learnerReach(PICTURE_GRAPH_COMPONENT, card, (moved, where) => {
            const next = planDataChart(chartOf(moved)) as PictureGraphPlan;
            assert.equal(next.height, plan.height, `${at} ${where}: the card keeps its size`);
            assert.equal(next.iconValue, key, `${at} ${where}: the key never changes`);
            checkPicture(next, (moved.args.rows as Array<{ value: number }>).map((row) => row.value), `${at} ${where}`);
          });
          cases += 1;
        }
      }
    }
  }
  assert.equal(cases, 7 * 5 * 3 * 2);
  assert.ok(reached > 500);
});

test("picture graph: the body's key keeps the tallest column to 10 icons, else 20, else 10 a icon", () => {
  assert.deepEqual([0, 8, 10, 11, 18, 20, 45, 50, 51, 100, 150, 200, 500].map(pictureIconValue), [1, 1, 1, 2, 2, 2, 5, 5, 10, 10, 10, 10, 10]);
  // A column's icons are one column up to 20; past 20 they wrap into narrow columns in the slot when that keeps them larger.
  assert.deepEqual(pictureColumns(20, 200), { columns: 1, rows: 20, pitch: 11 });
  const wide = pictureColumns(500, 266);
  assert.ok(wide.columns > 1 && wide.columns * wide.rows >= 500 && wide.pitch > 10, JSON.stringify(wide));
});

test("picture graph: a key of 1 with a count of 500 still draws; a lesson's larger count adds icons, the key stays", () => {
  const card = call("shared/picture_graph@1", { value_label: "Votes", icon_value: 1, rows: [{ label: "Yes", value: 500 }, { label: "No", value: 120 }] });
  assert.deepEqual(card.frame.axis, { min: 0, max: 500, step: 1 });
  const plan = planDataChart(chartOf(card)) as PictureGraphPlan;
  assert.equal(plan.columns[0]!.icons.length, 500);
  assert.equal(plan.columns[1]!.icons.length, 120);
  assert.equal(plan.key.iconValue, 1);
  const bigger = planLessonSet(PICTURE_GRAPH_COMPONENT, card, "rows.r2.value", 640, failing).card;
  assert.deepEqual(bigger.frame.axis, { min: 0, max: 640, step: 1 });
  assert.deepEqual(bigger.settled?.map((record) => record.field), ["axis"]);
  assert.equal((planDataChart(chartOf(bigger)) as PictureGraphPlan).key.iconValue, 1);
  assert.throws(() => applyLearnerSet(PICTURE_GRAPH_COMPONENT, card, "rows.r2.value", 640, failing), /cannot be set to 640/);
  // The body's key: 45 is 9 icons of 5; a lesson's 60 makes it 12 icons of 5, never a new key.
  const books = call("shared/picture_graph@1", { value_label: "Books", rows: rowsFrom([45, 12]) });
  assert.deepEqual(books.frame.axis, { min: 0, max: 45, step: 5 });
  assert.deepEqual(planLessonSet(PICTURE_GRAPH_COMPONENT, books, "rows.r1.value", 60, failing).card.frame.axis, { min: 0, max: 60, step: 5 });
  assert.deepEqual(parameterLimits(PICTURE_GRAPH_COMPONENT, books, "rows.r1.value"), { type: "integer", min: 0, max: 45 });
  assert.deepEqual(adjustableAddresses(PICTURE_GRAPH_COMPONENT, books.args).map((address) => address.path), ["rows.r1.value", "rows.r2.value", "shown", "show_table"]);
});

test("picture graph: a key other than 1, 2, 5, 10, a count not whole or below 0, and a column past the one bound are refused", () => {
  const refuse = (extra: JsonObject, pattern: RegExp, rows: unknown[] = rowsFrom([4, 6])) =>
    assert.throws(() => call("shared/picture_graph@1", { value_label: "v", rows, ...extra } as JsonObject), pattern);
  refuse({ icon_value: 3 }, /icon_value is 1, 2, 5 or 10/);
  refuse({ icon_value: 20 }, /icon_value/);
  refuse({}, /integer|whole/, [{ label: "a", value: 2.5 }]);
  refuse({}, /at least 0|minimum|0/, [{ label: "a", value: -1 }]);
  refuse({ shown: 3 }, /shown is at most the number of rows \(2\)/);
  refuse({ icon_value: 1 }, new RegExp(`at most ${DATA_CHART_LIMITS.componentIcons} icons`), rowsFrom([DATA_CHART_LIMITS.componentIcons + 1]));
  refuse({}, /1 to 12 rows/, rowsFrom(Array.from({ length: 13 }, () => 1)));
  // Without a key the body's (10) holds 10000 in the bound.
  assert.equal((call("shared/picture_graph@1", { value_label: "v", rows: rowsFrom([10000]) }).frame.axis as { step: number }).step, 10);
});

test("picture graph: its fact is how many columns are drawn", () => {
  const card = call("shared/picture_graph@1", { value_label: "v", rows: rowsFrom([4, 6, 2]), shown: 1 });
  assert.deepEqual(componentCardFacts(card).map((fact) => [fact.name, fact.value]), [["drawn", 1]]);
});
