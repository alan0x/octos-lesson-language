// The data-chart family as components (decision 0034): each one's truth table (spec D2) over boundary and
// learner-reachable combinations, its refusals, its facts, and that every adjustable parameter has a control.
import test from "node:test";
import assert from "node:assert/strict";
import {
  adjustableAddresses, applyLearnerSet, callComponent, checkComponentTarget, componentCardFacts, componentParameterValue, parameterLimits, planLessonSet,
  type ComponentCardState, type ComponentDefinition, type JsonObject,
} from "../../core/src/index.js";
import {
  CONTROL_STEP_COUNT, DATA_CHART_LIMITS, DOT_PLOT_COMPONENT, LINE_GRAPH_COMPONENT, formatTableNumber, onControlStep, PICTURE_GRAPH_COMPONENT, SCATTER_PLOT_COMPONENT, dotPlotValueText, fitLine, lineEquation,
  pictureColumns, pictureIconValue, planDataChart, plotLabelStep, scatterOwnLine, writtenEquation, writtenFitLine,
  validateDataChartContent, type BarChartPlan, type DotPlotPlan, type LineGraphPlan, type PictureGraphPlan,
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
        assert.equal(card.frame.table, undefined, "the frame keeps no room for the table (decision 0034 修订 2)");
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
    for (const iconValue of [undefined, 1, 2, 3, 5, 10, 25, 100]) {
      for (const shown of [undefined, 0, values.length]) {
        for (const showTable of [false, true]) {
          const args = { value_label: "Books", rows: rowsFrom(values), ...(iconValue === undefined ? {} : { icon_value: iconValue }), ...(shown === undefined ? {} : { shown }), show_table: showTable };
          const at = `${name}/${iconValue}/${shown}/${showTable}`;
          const card = call("shared/picture_graph@1", args);
          const chart = chartOf(card);
          const plan = planDataChart(chart) as PictureGraphPlan;
          const key = iconValue ?? pictureIconValue(Math.max(...values));
          const needed = Math.max(1, Math.ceil(Math.max(...values) / key));
          assert.equal(plan.iconValue, key, `${at}: the key is the lesson's, else the body's`);
          assert.equal(plan.places, Math.min(needed, DATA_CHART_LIMITS.componentIcons), `${at}: room for the tallest column, up to the bound`);
          // A key of 1, 2, 5 or 10 and up to 20 icons a column: a chart a lesson's own picture graph could be.
          if (plan.places <= DATA_CHART_LIMITS.icons && [1, 2, 5, 10].includes(key) && needed <= DATA_CHART_LIMITS.componentIcons) validateDataChartContent(chart, at, failing);
          assert.equal(plan.columns.length, shown ?? values.length);
          checkPicture(plan, values, at);
          plan.columns.forEach((column, index) => {
            const past = values[index]! > plan.places * key;
            assert.equal(column.overflow?.side === "above", past, `${at}: column ${index + 1}'s over-mark`);
            assert.equal(column.count?.text, past ? String(values[index]) : undefined, `${at}: column ${index + 1}'s count written when past the icons`);
          });
          assert.equal(card.frame.table, undefined);
          assert.equal(card.derived.table !== undefined, showTable);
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
  assert.equal(cases, 7 * 8 * 3 * 2);
  assert.ok(reached > 500);
});

test("picture graph: the body's key keeps the tallest column to 10 icons, else 20, else 10 a icon", () => {
  assert.deepEqual([0, 8, 10, 11, 18, 20, 45, 50, 51, 100, 150, 200, 500].map(pictureIconValue), [1, 1, 1, 2, 2, 2, 5, 5, 10, 10, 10, 10, 10]);
  // A column's icons are one column up to 20; past 20 they wrap into narrow columns in the slot when that keeps them larger.
  assert.deepEqual(pictureColumns(20, 200), { columns: 1, rows: 20, pitch: 11 });
  const wide = pictureColumns(200, 266);
  assert.ok(wide.columns > 1 && wide.columns * wide.rows >= 200 && wide.pitch > 10, JSON.stringify(wide));
});

test("picture graph: past 200 icons a column fills to the top with its mark and its count; never refused, at the call or by a set", () => {
  const card = call("shared/picture_graph@1", { value_label: "Votes", icon_value: 1, rows: [{ label: "Yes", value: 500 }, { label: "No", value: 120 }] });
  assert.deepEqual(card.frame, { axis: { min: 0, max: DATA_CHART_LIMITS.componentIcons, step: 1 }, counts: 500 });
  // The lesson's own count is one the learner can move from: the control reaches it.
  assert.deepEqual(parameterLimits(PICTURE_GRAPH_COMPONENT, card, "rows.r1.value"), { type: "integer", min: 0, max: 500 });
  const nudged = applyLearnerSet(PICTURE_GRAPH_COMPONENT, card, "rows.r1.value", 499, failing);
  assert.equal((planDataChart(chartOf(nudged)) as PictureGraphPlan).columns[0]!.count?.text, "499");
  assert.throws(() => applyLearnerSet(PICTURE_GRAPH_COMPONENT, card, "rows.r1.value", 501, failing), /cannot be set to 501/);
  const plan = planDataChart(chartOf(card)) as PictureGraphPlan;
  assert.equal(plan.columns[0]!.icons.length, DATA_CHART_LIMITS.componentIcons);
  assert.equal(plan.columns[0]!.overflow?.side, "above");
  assert.equal(plan.columns[0]!.count?.text, "500");
  assert.ok(plan.columns[0]!.count!.y > 0 && plan.columns[0]!.count!.y < plan.plot.top, "the count over the column, in the room kept for it");
  assert.equal(plan.columns[1]!.icons.length, 120);
  assert.equal(plan.key.iconValue, 1);
  // A learner's count within the room: the card keeps its size (the room for counts is the frame's).
  const lowered = applyLearnerSet(PICTURE_GRAPH_COMPONENT, card, "rows.r1.value", 100, failing);
  assert.equal(planDataChart(chartOf(lowered)).height, plan.height);
  // A lesson's set past the bound, the body's key: the same, recorded once.
  const small = call("shared/picture_graph@1", { value_label: "v", rows: rowsFrom([4, 6]) });
  const set = planLessonSet(PICTURE_GRAPH_COMPONENT, small, "rows.r1.value", 5000, failing).card;
  assert.deepEqual(set.frame, { axis: { min: 0, max: DATA_CHART_LIMITS.componentIcons, step: 1 }, counts: 5000 });
  assert.deepEqual(set.settled?.map((record) => record.field), ["axis", "counts"]);
  const counted = planDataChart(chartOf(set)) as PictureGraphPlan;
  assert.equal(counted.columns[0]!.count?.text, "5000");
  assert.equal(counted.height, planDataChart(chartOf(applyLearnerSet(PICTURE_GRAPH_COMPONENT, set, "rows.r1.value", 3, failing))).height, "the room for the count stays while the learner lowers it");
  // A later, larger count is recorded (the reach grows); a smaller one changes nothing.
  const more = planLessonSet(PICTURE_GRAPH_COMPONENT, set, "rows.r2.value", 7000, failing).card;
  assert.deepEqual([more.frame.counts, more.settled?.slice(set.settled!.length).map((record) => record.field)], [7000, ["counts"]]);
  const less = planLessonSet(PICTURE_GRAPH_COMPONENT, more, "rows.r1.value", 600, failing).card;
  assert.deepEqual([less.frame.counts, less.settled?.length], [7000, more.settled?.length]);
  // Below the bound a lesson's larger count adds icons of the same key.
  const books = call("shared/picture_graph@1", { value_label: "Books", rows: rowsFrom([45, 12]) });
  assert.deepEqual(books.frame.axis, { min: 0, max: 45, step: 5 });
  assert.deepEqual(planLessonSet(PICTURE_GRAPH_COMPONENT, books, "rows.r1.value", 60, failing).card.frame.axis, { min: 0, max: 60, step: 5 });
  assert.deepEqual(parameterLimits(PICTURE_GRAPH_COMPONENT, books, "rows.r1.value"), { type: "integer", min: 0, max: 45 });
  assert.deepEqual(adjustableAddresses(PICTURE_GRAPH_COMPONENT, books.args).map((address) => address.path), ["rows.r1.value", "rows.r2.value", "shown", "show_table"]);
  assert.throws(() => applyLearnerSet(PICTURE_GRAPH_COMPONENT, books, "rows.r2.value", 50, failing), /cannot be set to 50/);
  // Without a key the body's (10) and any count: 10000 is 200 icons and the count.
  assert.deepEqual(call("shared/picture_graph@1", { value_label: "v", rows: rowsFrom([10000]) }).frame, { axis: { min: 0, max: 2000, step: 10 }, counts: 10000 });
});

test("picture graph: any whole key from 1 to 100, part icons for any key; the signature says so", () => {
  const key = PICTURE_GRAPH_COMPONENT.signature.find((parameter) => parameter.name === "icon_value")!;
  assert.deepEqual([key.type, key.allowed], ["integer", { min: 1, max: 100 }]);
  assert.match(key.meaning, /whole number from 1 to 100/);
  const plan = planDataChart(chartOf(call("shared/picture_graph@1", { value_label: "Books", icon_value: 4, rows: rowsFrom([10, 3]) }))) as PictureGraphPlan;
  assert.deepEqual(plan.columns.map((column) => column.icons.map((icon) => icon.part)), [[1, 1, 0.5], [0.75]], "10 is two icons of 4 and a half; 3 is three quarters of one");
  assert.equal(plan.key.iconValue, 4);
  const refuse = (extra: JsonObject, pattern: RegExp, rows: unknown[] = rowsFrom([4, 6])) =>
    assert.throws(() => call("shared/picture_graph@1", { value_label: "v", rows, ...extra } as JsonObject), pattern);
  refuse({ icon_value: 0 }, /icon_value/);
  refuse({ icon_value: 101 }, /icon_value/);
  refuse({ icon_value: 2.5 }, /icon_value/);
  refuse({}, /integer|whole/, [{ label: "a", value: 2.5 }]);
  refuse({}, /at least 0|minimum|0/, [{ label: "a", value: -1 }]);
  refuse({ shown: 3 }, /shown is at most the number of rows \(2\)/);
  refuse({}, /1 to 12 rows/, rowsFrom(Array.from({ length: 13 }, () => 1)));
});

test("picture graph: its fact is how many columns are drawn", () => {
  const card = call("shared/picture_graph@1", { value_label: "v", rows: rowsFrom([4, 6, 2]), shown: 1 });
  assert.deepEqual(componentCardFacts(card).map((fact) => [fact.name, fact.value]), [["drawn", 1]]);
});

// --- Dot plot ---

const valueSets: Record<string, number[]> = {
  quarters: [2.25, 2.5, 2.5, 3, 1.75, 2.25],
  whole: [1, 2, 2, 3, 3, 3, 4],
  scores: [...Array.from({ length: 28 }, (_, index) => (index * 37) % 101), 0, 100],
  fives: [55, 60, 60, 75, 90, 100],
  negative: [-3, -1, -1, 0, 2],
  hundredths: [0.12, 0.15, 0.15, 0.2],
  single: [5],
  stack30: Array.from({ length: 30 }, () => 7),
  // Past the line's ticks (修订 1): coarser ticks, the dots at their exact values.
  wide: [0, 1, 200],
  thousandths: [0.001, 0.2, 0.5, 0.5],
  // No step of their own (finer than thousandths): between the ticks, apart, equal ones stacked.
  ownless: [0.3333, 0.3334, 2.5, 3.14159, 3.14159],
};
const valueRows = (values: number[]) => values.map((value) => ({ value }));

/**
 * Dots sit at their exact values, never under the smallest size; equal values stack in one column, different values
 * never do (neighbours may overlap a little); every dot is inside the room kept.
 */
function checkDots(plan: DotPlotPlan, at: string) {
  assert.ok(plan.diameter >= DATA_CHART_LIMITS.componentDot - 1e-9, `${at}: dots of at least the smallest size: ${plan.diameter}`);
  const at0 = plan.line.x0, scale = (plan.line.x1 - plan.line.x0) / (plan.ticks.at(-1)!.value - plan.ticks[0]!.value);
  plan.dots.forEach((dot, index) => {
    assert.ok(dot.cy - dot.r >= plan.top - 1e-6 && dot.cy + dot.r <= plan.line.y + 1e-6, `${at}: a dot inside the room`);
    assert.ok(Math.abs(dot.cx - (at0 + (dot.value - plan.ticks[0]!.value) * scale)) < 1e-6, `${at}: ${dot.value} at its exact place`);
    assert.equal(dot.level, plan.dots.slice(0, index).filter((other) => other.value === dot.value).length, `${at}: ${dot.value} stacks on its equals only`);
    for (const other of plan.dots) {
      if (other.value === dot.value) assert.equal(other.cx, dot.cx, `${at}: equal values stack`);
      else assert.notEqual(other.cx, dot.cx, `${at}: ${dot.value} and ${other.value} in columns of their own`);
    }
  });
}

test("dot plot: every value set, shown count, mark and label style keeps the card's size and the dots apart", () => {
  let cases = 0, reached = 0;
  for (const [name, values] of Object.entries(valueSets)) {
    for (const labelStyle of [undefined, "fraction", "decimal"]) {
      for (const shown of [undefined, 0, values.length]) {
        for (const flags of [0, 1, 2, 3, 4, 5, 6, 7]) {
          const args = {
            value_label: "Length", values: valueRows(values), ...(labelStyle ? { label_style: labelStyle } : {}), ...(shown === undefined ? {} : { shown }),
            show_mean: Boolean(flags & 1), show_median: Boolean(flags & 2), show_table: Boolean(flags & 4),
          };
          const at = `${name}/${labelStyle}/${shown}/${flags}`;
          const card = call("shared/dot_plot@1", args as JsonObject);
          const plan = planDataChart(chartOf(card)) as DotPlotPlan;
          assert.equal(plan.dots.length, shown ?? values.length);
          checkDots(plan, at);
          if (flags & 1 && plan.dots.length) assert.ok(plan.mean, `${at}: the mean is marked`);
          if (flags & 2 && plan.dots.length) assert.ok(plan.median, `${at}: the median is marked`);
          if (flags & 4) {
            const grid = card.derived.table as { kind: string; values: string[] };
            assert.equal(grid.kind, "grid");
            assert.deepEqual(grid.values.map((value) => value !== ""), values.map((_, index) => index < (shown ?? values.length)), `${at}: values not drawn yet are blank`);
          }
          reached += learnerReach(DOT_PLOT_COMPONENT, card, (moved, where) => {
            const next = planDataChart(chartOf(moved)) as DotPlotPlan;
            assert.equal(next.height, plan.height, `${at} ${where}: the card keeps its size (room for both marks)`);
            assert.equal(next.diameter, plan.diameter, `${at} ${where}: the dots keep their size`);
            checkDots(next, `${at} ${where}`);
          });
          cases += 1;
        }
      }
    }
  }
  assert.equal(cases, 11 * 3 * 3 * 8);
  assert.ok(reached > 10000);
});

test("dot plot: the body picks the line from the values; 0 to 100 scores fit; past 150 ticks coarser ticks, nothing refused", () => {
  const line = (values: number[], extra: JsonObject = {}) => call("shared/dot_plot@1", { value_label: "v", values: valueRows(values), ...extra }).frame.axis;
  assert.deepEqual(line(valueSets.quarters!), { min: 1.5, max: 3.25, step: 1, parts: 4 });
  assert.deepEqual(line(valueSets.quarters!, { label_style: "decimal" }), { min: 1.5, max: 3.25, step: 1, parts: 4, label_style: "decimal" });
  assert.deepEqual(line(valueSets.scores!), { min: 0, max: 101, step: 1 });
  // The builder's rule: the smallest round step every value is on that fits the line (1 here: 47 ticks).
  assert.deepEqual(line(valueSets.fives!), { min: 54, max: 101, step: 1 });
  const scores = planDataChart(chartOf(call("shared/dot_plot@1", { value_label: "Score", values: valueRows(valueSets.scores!) }))) as DotPlotPlan;
  assert.equal(scores.ticks.length, 102);
  assert.ok(scores.labels.length <= 11, "a wide line writes some of its numbers");
  assert.equal(scores.diameter, DATA_CHART_LIMITS.componentDot, "scores one apart: the smallest dot, neighbours overlapping a little");
  // 0, 1 and 200 need 201 ticks one apart: ticks of 2, the learner still moving by 1, 0 and 1 apart.
  const wide = call("shared/dot_plot@1", { value_label: "v", values: valueRows([0, 1, 200]) });
  assert.deepEqual(wide.frame, { axis: { min: 0, max: 202, step: 2 }, unit: 1, stack: 1 });
  assert.deepEqual(parameterLimits(DOT_PLOT_COMPONENT, wide, "values.r1.value"), { type: "number", min: 0, max: 202, step: 1 });
  const widePlan = planDataChart(chartOf(wide)) as DotPlotPlan;
  assert.equal(widePlan.ticks.length, 102);
  assert.ok(widePlan.dots[1]!.cx > widePlan.dots[0]!.cx && widePlan.dots[1]!.level === 0, "1 beside 0, not on it");
  assert.deepEqual(call("shared/dot_plot@1", { value_label: "v", values: valueRows([0.001, 0.2, 0.5]) }).frame, { axis: { min: 0, max: 0.505, step: 0.005, label_style: "decimal" }, unit: 0.001, stack: 1 });
  assert.throws(() => call("shared/dot_plot@1", { value_label: "v", values: [] }), /1 to 30 rows/);
  assert.throws(() => call("shared/dot_plot@1", { value_label: "v", values: valueRows([1, 2]), shown: 3 }), /shown is at most the number of values \(2\)/);
  assert.throws(() => call("shared/dot_plot@1", { value_label: "v", values: valueRows([1, 2]), label_style: "percent" }), /fraction, decimal/);
});

test("dot plot: a lesson's value between ticks or past the line re-plans the line; its stack grows the room; a learner's never", () => {
  const whole = call("shared/dot_plot@1", { value_label: "v", values: valueRows(valueSets.whole!) });
  assert.deepEqual(parameterLimits(DOT_PLOT_COMPONENT, whole, "values.r1.value"), { type: "number", min: 0, max: 5, step: 1 });
  const half = planLessonSet(DOT_PLOT_COMPONENT, whole, "values.r1.value", 2.5, failing).card;
  // The line is planned again around the old one and the values: its end keeps room for a dot (half a unit now).
  assert.deepEqual(half.frame.axis, { min: 0, max: 5.5, step: 1, parts: 2 }, "2.5 gets its own tick");
  assert.deepEqual(half.settled?.map((record) => record.field), ["axis"]);
  // The learner's control steps from tick to tick (step 1 here) and stops at the line's ends.
  assert.throws(() => applyLearnerSet(DOT_PLOT_COMPONENT, whole, "values.r1.value", 6, failing), /cannot be set to 6/);
  // Past the line, near the bound: 0..101 holds 140 (143 ticks); 160 needs 163: coarser ticks, the learner's step stays 1.
  const scores = call("shared/dot_plot@1", { value_label: "v", values: valueRows(valueSets.scores!) });
  const far = planLessonSet(DOT_PLOT_COMPONENT, scores, "values.r2.value", 140, failing).card;
  assert.equal((far.frame.axis as { max: number }).max, 141);
  const farther = planLessonSet(DOT_PLOT_COMPONENT, far, "values.r3.value", 160, failing).card;
  assert.deepEqual([farther.frame.axis, farther.frame.unit], [{ min: 0, max: 162, step: 2 }, 1]);
  assert.deepEqual(parameterLimits(DOT_PLOT_COMPONENT, farther, "values.r1.value"), { type: "number", min: 0, max: 162, step: 1 });
  // Values finer than thousandths step by their own decimals (0.0001 here): a lesson's value on those steps inside the
  // line keeps it; one past the line plans it again; values one ten-thousandth apart never share a column, equal ones stack.
  const ownless = call("shared/dot_plot@1", { value_label: "v", values: valueRows([0.3333, 0.3334, 2.5]) });
  const inside = planLessonSet(DOT_PLOT_COMPONENT, ownless, "values.r3.value", 0.3334, failing).card;
  assert.deepEqual([inside.frame, inside.settled ?? []], [{ ...ownless.frame, stack: 2 }, [{ field: "stack", from: { stack: 1 }, to: { stack: 2 }, reason: "the lesson's values stack higher than the room kept" }]]);
  checkDots(planDataChart(chartOf(inside)) as DotPlotPlan, "0.3333 and two of 0.3334");
  // Its table writes them as given, also in fraction style (a line in hundred-thousandths has no fractions to write).
  const written = call("shared/dot_plot@1", { value_label: "v", label_style: "fraction", show_table: true, values: valueRows([0.3333, 0.3334, 2.5, 3.14159]) });
  assert.deepEqual((written.derived.table as { values: string[] }).values, ["0.3333", "0.3334", "2.5", "3.14159"]);
  const past = planLessonSet(DOT_PLOT_COMPONENT, ownless, "values.r3.value", 7.123456, failing).card;
  assert.deepEqual(past.settled?.map((record) => record.field), ["axis"]);
  assert.ok((past.frame.axis as { max: number }).max >= 7.123456);
  checkDots(planDataChart(chartOf(past)) as DotPlotPlan, "a value past the line, in millionths");
  // A lesson piling values on one tick grows the room once (recorded); the learner's pile is pressed together.
  let piled = whole;
  for (const row of ["r1", "r2", "r3", "r4"]) piled = planLessonSet(DOT_PLOT_COMPONENT, piled, `values.${row}.value`, 4, failing).card;
  assert.equal(piled.frame.stack, 5);
  let pushed = call("shared/dot_plot@1", { value_label: "v", values: valueRows(valueSets.scores!) });
  const before = planDataChart(chartOf(pushed)) as DotPlotPlan;
  for (let index = 1; index <= 30; index += 1) pushed = applyLearnerSet(DOT_PLOT_COMPONENT, pushed, `values.r${index}.value`, 50, failing);
  const after = planDataChart(chartOf(pushed)) as DotPlotPlan;
  assert.deepEqual(pushed.frame, call("shared/dot_plot@1", { value_label: "v", values: valueRows(valueSets.scores!) }).frame);
  assert.equal(after.height, before.height);
  assert.equal(new Set(after.dots.map((dot) => dot.cy.toFixed(3))).size, 30, "thirty dots on one tick: thirty places, pressed together");
  checkDots(after, "a learner's stack of 30");
});

test("dot plot: its facts are what the chart writes; the table writes the values the line's way", () => {
  const card = call("shared/dot_plot@1", { value_label: "Length", unit: "in", values: valueRows(valueSets.quarters!), shown: 4, show_mean: true, show_median: true, show_table: true });
  const plan = planDataChart(chartOf(card)) as DotPlotPlan;
  const facts = Object.fromEntries(componentCardFacts(card).map((fact) => [fact.name, fact]));
  assert.deepEqual(Object.keys(facts), ["drawn", "mean", "median", "mean_all", "median_all"]);
  assert.equal(facts.mean!.text, plan.mean!.text);
  assert.equal(facts.median!.text, plan.median!.text);
  const all = planDataChart(chartOf(applyLearnerSet(DOT_PLOT_COMPONENT, card, "shown", 6, failing))) as DotPlotPlan;
  assert.equal(facts.mean_all!.text, all.mean!.text);
  assert.equal(facts.median_all!.text, all.median!.text);
  // The marks off: the facts are the same numbers and texts, and their meanings say when the chart writes them.
  const off = Object.fromEntries(componentCardFacts(call("shared/dot_plot@1", { value_label: "Length", unit: "in", values: valueRows(valueSets.quarters!), shown: 4 })).map((fact) => [fact.name, fact]));
  assert.deepEqual(off, facts);
  assert.match(facts.mean!.meaning, /^the mean of the 4 values drawn, as the chart computes it and writes it when show_mean is on$/);
  assert.match(facts.median_all!.meaning, /once every value is drawn and show_median is on$/);
  const bar = Object.fromEntries(componentCardFacts(call("shared/bar_chart@1", { value_label: "v", rows: rowsFrom([4, 6, 2]), shown: 2 })).map((fact) => [fact.name, fact.meaning]));
  assert.equal(bar.median, "the median of the 2 bars drawn, as the chart computes it and writes it when show_median is on");
  assert.equal(bar.mean_all, "the mean of all 3 bars, as the chart computes it and writes it once every bar is drawn and show_mean is on");
  assert.deepEqual(card.derived.table, { kind: "grid", heading: "Length (in)", values: ["2 1/4", "2 1/2", "2 1/2", "3", "", ""] });
  assert.equal(dotPlotValueText(-1.25, { min: -2, max: 0, step: 1, parts: 4 }), "−1 1/4");
  assert.equal(dotPlotValueText(0.125, { min: 0, max: 1, step: 0.001, label_style: "decimal" }), "0.125");
  assert.equal(dotPlotValueText(2.5, { min: 0, max: 3, step: 1, parts: 2, label_style: "decimal" }), "2.5");
  assert.deepEqual(adjustableAddresses(DOT_PLOT_COMPONENT, card.args).map((address) => address.path).slice(-5), ["values.r6.value", "shown", "show_mean", "show_median", "show_table"]);
});

// --- Scatter plot ---

const pairSets: Record<string, Array<{ x: number; y: number; label?: string }>> = {
  study: [[1, 52], [2, 58], [3, 61], [4, 70], [5, 74], [6, 79]].map(([x, y]) => ({ x: x!, y: y! })),
  years: [[1990, 5.2], [2000, 6.1], [2010, 6.9], [2020, 7.8]].map(([x, y]) => ({ x: x!, y: y!, label: String(x) })),
  negative: [[-4, 3], [-2, 1], [0, -1], [3, -4]].map(([x, y]) => ({ x: x!, y: y! })),
  sameX: [[2, 1], [2, 5], [2, 3]].map(([x, y]) => ({ x: x!, y: y! })),
  two: [{ x: 0, y: 0 }, { x: 10, y: 1000 }],
  sixteen: Array.from({ length: 16 }, (_, index) => ({ x: index * 0.5, y: (index * 7) % 13 })),
};
type Plot = { axes: { x: { min: number; max: number }; y: { min: number; max: number } }; points: unknown[] };

test("scatter plot: every shown count, line and table switch keeps the frame and the axes; the lines are the body's", () => {
  let cases = 0, reached = 0;
  for (const [name, pairs] of Object.entries(pairSets)) {
    for (const shown of [undefined, 0, 1, pairs.length]) {
      for (const flags of [0, 1, 2, 3, 4, 7]) {
        for (const own of [{}, { own_slope: 0.5 }, { own_height: pairs[0]!.y }, { own_slope: -2, own_height: 0 }]) {
          const args = {
            x_label: "x", y_label: "y", pairs, ...(shown === undefined ? {} : { shown }), ...own,
            show_best_fit: Boolean(flags & 1), show_own_line: Boolean(flags & 2), show_table: Boolean(flags & 4),
          };
          const at = `${name}/${shown}/${flags}/${JSON.stringify(own)}`;
          const card = call("shared/scatter_plot@1", args as JsonObject);
          const plot = card.derived.plot as unknown as Plot;
          const drawn = pairs.slice(0, shown ?? pairs.length);
          assert.equal(plot.points.length, drawn.length);
          for (const pair of pairs) {
            assert.ok(pair.x >= plot.axes.x.min && pair.x <= plot.axes.x.max && pair.y >= plot.axes.y.min && pair.y <= plot.axes.y.max, `${at}: every pair inside the axes`);
          }
          assert.deepEqual(card.derived.best_fit, flags & 1 ? writtenFitLine(drawn, { x: plot.axes.x, y: plot.axes.y }) : "off");
          if (flags & 2) {
            const line = card.derived.own_line as { slope: number; height: number };
            const pivot = (Math.min(...pairs.map((pair) => pair.x)) + Math.max(...pairs.map((pair) => pair.x))) / 2;
            const height = "own_height" in own ? own.own_height! : (plot.axes.y.min + plot.axes.y.max) / 2;
            assert.ok(Math.abs(line.slope * pivot + line.height - height) < 1e-6, `${at}: the line passes its height at the middle of the x values`);
          } else assert.equal(card.derived.own_line, "off");
          assert.equal(card.frame.table, undefined);
          assert.equal(card.derived.table !== undefined, Boolean(flags & 4));
          reached += learnerReach(SCATTER_PLOT_COMPONENT, card, (moved, where) => {
            assert.deepEqual((moved.derived.plot as unknown as Plot).axes, plot.axes, `${at} ${where}: the axes stay`);
          });
          cases += 1;
        }
      }
    }
  }
  assert.equal(cases, 6 * 4 * 6 * 4);
  assert.ok(reached > 5000);
});

test("scatter plot: the learner's sets never change the frame; a lesson's x past the axes widens them and the pivot stays", () => {
  const card = call("shared/scatter_plot@1", { x_label: "Hours", y_label: "Score", pairs: pairSets.study!, show_own_line: true });
  assert.deepEqual(card.frame, { x: { min: 0, max: 7 }, y: { min: 50, max: 80 }, pivot: 3.5, slope: 10, step: 0.5, slope_step: 0.2 });
  assert.equal(componentParameterValue(card, "own_height"), 65, "left out, the line's height is the middle of the frame");
  assert.equal(componentParameterValue(card, "own_slope"), 0);
  assert.deepEqual(adjustableAddresses(SCATTER_PLOT_COMPONENT, card.args).map((address) => address.path).slice(-7),
    ["pairs.r6.y", "shown", "show_best_fit", "show_own_line", "show_table", "own_slope", "own_height"]);
  // D2: the learner's every reachable set, one after another, leaves the frame as the call made it.
  let moved = card;
  for (const [path, value] of [["own_slope", 10], ["own_slope", -10], ["own_height", 80], ["pairs.r1.y", 50], ["pairs.r6.y", 80], ["shown", 0], ["show_table", true], ["show_best_fit", true]] as const) {
    moved = applyLearnerSet(SCATTER_PLOT_COMPONENT, moved, path, value, failing);
    assert.deepEqual(moved.frame, card.frame, `after the learner's ${path} = ${value}`);
  }
  assert.throws(() => applyLearnerSet(SCATTER_PLOT_COMPONENT, card, "own_slope", 11, failing), /cannot be set to 11/);
  assert.throws(() => applyLearnerSet(SCATTER_PLOT_COMPONENT, card, "pairs.r1.x", 3, failing));
  // A row's x is fixed once called (a hidden row field), for the lesson too: the pivot can never move under the line.
  assert.throws(() => planLessonSet(SCATTER_PLOT_COMPONENT, card, "pairs.r6.x", 12, failing), /'x' is fixed once the component is called/);
  // A lesson's y past the axes widens them; the pivot stays.
  const later = planLessonSet(SCATTER_PLOT_COMPONENT, card, "pairs.r6.y", 120, failing).card;
  assert.ok((later.frame as { y: { max: number } }).y.max >= 120);
  assert.equal((later.frame as { pivot: number }).pivot, 3.5);
  assert.deepEqual(later.settled?.map((record) => record.field), ["axes"]);
  // A lesson's steeper own line widens the slope control; its height past the axes widens them.
  const steep = planLessonSet(SCATTER_PLOT_COMPONENT, card, "own_slope", 140, failing).card;
  assert.equal((steep.frame as { slope: number }).slope, 200);
  const high = planLessonSet(SCATTER_PLOT_COMPONENT, card, "own_height", 130, failing).card;
  assert.ok((high.frame as { y: { max: number } }).y.max >= 130);
  assert.deepEqual(scatterOwnLine(high.args, high.frame), { slope: 0, height: 130, equation: "y = 130" });
});

test("scatter plot: its facts are the points drawn and the line of best fit as its legend writes it, or why there is none", () => {
  const card = call("shared/scatter_plot@1", { x_label: "Year", y_label: "t", pairs: pairSets.years!, shown: 3 });
  const fit = writtenFitLine(pairSets.years!.slice(0, 3), card.frame as unknown as { x: { min: number; max: number }; y: { min: number; max: number } }) as { equation: string };
  assert.deepEqual(componentCardFacts(card).map((fact) => [fact.name, fact.value]), [["drawn", 3], ["best_fit", fit.equation]]);
  const one = call("shared/scatter_plot@1", { x_label: "x", y_label: "y", pairs: pairSets.study!, shown: 1 });
  assert.deepEqual(componentCardFacts(one)[1]!.value, null);
  assert.match(componentCardFacts(one)[1]!.meaning, /fewer than two points/);
  assert.match(componentCardFacts(call("shared/scatter_plot@1", { x_label: "x", y_label: "y", pairs: pairSets.sameX! }))[1]!.meaning, /same x/);
  assert.deepEqual(card.derived.table, undefined);
  const table = call("shared/scatter_plot@1", { x_label: "Year", y_label: "t", pairs: pairSets.years!, shown: 2, show_table: true }).derived.table;
  assert.deepEqual(table, { kind: "rows", headings: ["Year", "t"], rows: [["1990", "5.2"], ["2000", "6.1"], ["", ""], ["", ""]] });
  assert.throws(() => call("shared/scatter_plot@1", { x_label: "x", y_label: "y", pairs: [{ x: 1, y: 1 }] }), /2 to 16 rows/);
  assert.throws(() => call("shared/scatter_plot@1", { y_label: "y", pairs: pairSets.two! }), /x_label/);
});

// --- Every component: the frame is the lesson's ---

test("each chart: a lesson's set after the learner's extremes gives the frame the same set gives an untouched card", () => {
  const ends = (definition: ComponentDefinition, card: ComponentCardState, pick: (path: string) => boolean, end: "min" | "max") => {
    let moved = card;
    for (const address of adjustableAddresses(definition, card.args).filter((each) => pick(each.path))) {
      const limits = parameterLimits(definition, moved, address.path)!;
      if (limits.type === "number" || limits.type === "integer") moved = applyLearnerSet(definition, moved, address.path, limits[end], failing);
    }
    return moved;
  };
  const rows: Array<[ComponentDefinition, JsonObject, (path: string) => boolean, string, unknown]> = [
    [LINE_GRAPH_COMPONENT, { value_label: "v", points: pointSets.week! }, (path) => path.startsWith("points."), "show_values", true],
    [LINE_GRAPH_COMPONENT, { value_label: "v", points: pointSets.week! }, (path) => path.startsWith("points."), "points.r1.value", 30],
    [PICTURE_GRAPH_COMPONENT, { value_label: "v", rows: rowsFrom([4, 6, 2]) }, (path) => path.startsWith("rows."), "show_table", true],
    [PICTURE_GRAPH_COMPONENT, { value_label: "v", rows: rowsFrom([4, 6, 2]) }, (path) => path.startsWith("rows."), "rows.r3.value", 30],
    [DOT_PLOT_COMPONENT, { value_label: "v", values: valueRows(valueSets.scores!) }, (path) => path.startsWith("values."), "show_mean", true],
    [DOT_PLOT_COMPONENT, { value_label: "v", values: valueRows(valueSets.scores!) }, (path) => path.startsWith("values."), "values.r1.value", 120],
    [DOT_PLOT_COMPONENT, { value_label: "v", values: valueRows(valueSets.whole!) }, (path) => path.startsWith("values."), "values.r1.value", 2.5],
    [SCATTER_PLOT_COMPONENT, { x_label: "x", y_label: "y", pairs: pairSets.study! }, (path) => path.startsWith("pairs.") || path.startsWith("own_"), "show_own_line", true],
    [SCATTER_PLOT_COMPONENT, { x_label: "x", y_label: "y", pairs: pairSets.study! }, (path) => path.startsWith("pairs.") || path.startsWith("own_"), "own_slope", 40],
  ];
  for (const [definition, args, pick, path, value] of rows) {
    const card = call(`${definition.id}@1`, args);
    const untouched = planLessonSet(definition, card, path, value, failing).card;
    for (const end of ["min", "max"] as const) {
      // Every learner value piled at one end (thirty dots on one tick), then the lesson's set.
      const piled = ends(definition, card, pick, end);
      const after = planLessonSet(definition, piled, path, value, failing).card;
      assert.deepEqual(after.frame, untouched.frame, `${definition.id} ${path} after the learner's ${end}: the lesson's frame`);
      assert.deepEqual(after.settled, untouched.settled, `${definition.id} ${path} after the learner's ${end}: the same records`);
    }
  }
});

test("scatter plot: the written line of best fit is within half the y axis's finest label step of the exact fit at every data x", () => {
  const sets: Record<string, Array<{ x: number; y: number }>> = {
    years: pairSets.years!, yearsClose: [[1990, 50], [2000, 52], [2010, 53], [2020, 55]].map(([x, y]) => ({ x: x!, y: y! })),
    study: pairSets.study!, small: [[1, 2], [2, 3], [3, 5], [4, 4], [5, 6]].map(([x, y]) => ({ x: x!, y: y! })),
    negative: pairSets.negative!, tiny: [[0.1, 0.012], [0.2, 0.019], [0.3, 0.033], [0.4, 0.041]].map(([x, y]) => ({ x: x!, y: y! })),
    big: [[1000, 250000], [2000, 410000], [3000, 590000], [4000, 800000]].map(([x, y]) => ({ x: x!, y: y! })),
    sixteen: pairSets.sixteen!,
  };
  for (const [name, pairs] of Object.entries(sets)) {
    const card = call("shared/scatter_plot@1", { x_label: "x", y_label: "y", pairs, show_best_fit: true });
    const frame = card.frame as unknown as { x: { min: number; max: number }; y: { min: number; max: number } };
    const written = card.derived.best_fit as { slope: number; height: number; equation: string };
    const exact = fitLine(pairs) as { slope: number; height: number };
    const tolerance = plotLabelStep(frame.y) / 2;
    for (const { x } of pairs) {
      const error = Math.abs(written.slope * x + written.height - (exact.slope * x + exact.height));
      assert.ok(error < tolerance, `${name}: at x = ${x} the written line is ${error} from the fit (under ${tolerance})`);
    }
    assert.equal(written.equation, writtenEquation(written.slope, written.height));
    // The fact and the legend's equation are the same text.
    assert.equal(componentCardFacts(card).find((fact) => fact.name === "best_fit")!.text, written.equation, name);
  }
  // Years: the slope to thousandths; the 2-decimal rounding read 15.9 at 2020 (the lesson-written plot legend still does).
  const years = call("shared/scatter_plot@1", { x_label: "Year", y_label: "t", pairs: pairSets.years!, show_best_fit: true });
  assert.equal((years.derived.best_fit as { equation: string }).equation, "y = 0.086x − 165.93");
  assert.equal(lineEquation(0.086, -165.93), "y = 0.09x − 165.93");
});

test("scatter plot: the written equation is never coarser than two decimals; finer only where the tolerance rule needs it", () => {
  const written = (pairs: number[][]) => {
    const card = call("shared/scatter_plot@1", { x_label: "x", y_label: "y", pairs: pairs.map(([x, y]) => ({ x: x!, y: y! })), show_best_fit: true });
    const fit = card.derived.best_fit as { equation: string };
    assert.equal(componentCardFacts(card).find((fact) => fact.name === "best_fit")!.text, fit.equation, "the fact and the legend are the same text");
    return fit.equation;
  };
  // −10..10 (labels every 5): the exact line, as a person computes it, not rounded to the labels (was y = −1.8x + 2).
  assert.equal(written([[-4, 9], [-2, 5], [0, 2], [2, -1], [4, -6]]), "y = −1.8x + 1.8");
  // 0..7: as before.
  assert.equal(written([[1, 2], [2, 3], [3, 5], [4, 4], [5, 6]]), "y = 0.9x + 1.3");
  // Small numbers keep the digits the rule needs; years keep the slope's thousandths and now the intercept's hundredths.
  assert.equal(written([[0.1, 0.012], [0.2, 0.019], [0.3, 0.033], [0.4, 0.041]]), "y = 0.1x + 0.001");
  assert.equal(written(pairSets.years!.map(({ x, y }) => [x, y])), "y = 0.086x − 165.93");
  assert.equal(written([[1990, 50], [2000, 52], [2010, 53], [2020, 55]]), "y = 0.16x − 268.3");
  assert.equal(written([[1000, 250000], [2000, 410000], [3000, 590000], [4000, 800000]]), "y = 183x + 55000");
});


// --- Every chart: the lesson's values and the body's defaults are on their controls' steps (review of #160) ---

/**
 * Every adjustable number on the card, as the lesson wrote it or as the body defaults it, is inside its control and a
 * whole number of steps from the control's start: the learner can return to it, and a practice target on it is
 * never refused as between two steps.
 */
function checkReachable(definition: ComponentDefinition, card: ComponentCardState, at: string): number {
  let checked = 0;
  for (const address of adjustableAddresses(definition, card.args)) {
    const limits = parameterLimits(definition, card, address.path)!;
    if (limits.type !== "number" && limits.type !== "integer") continue;
    const value = componentParameterValue(card, address.path) as number;
    assert.ok(value >= limits.min - 1e-9 && value <= limits.max + 1e-9, `${at} ${address.path} = ${value}: inside ${limits.min}..${limits.max}`);
    if (limits.type === "integer") assert.ok(Number.isInteger(value), `${at} ${address.path} = ${value}: a whole number`);
    else assert.ok(onControlStep(value, limits.min, limits.step), `${at} ${address.path} = ${value}: on the steps of ${limits.step} from ${limits.min}`);
    checked += 1;
  }
  return checked;
}

test("the four new charts: each value the lesson writes and each default is exactly reachable by its control, at the call and after a lesson's set", () => {
  const ys: Record<string, number[]> = {
    whole: [7, 9, 4], decimals: [1.5, 2.25, 0.75], scores: [15, 47, 83, 121, 149], weights: [92, 137, 181, 220, 104],
    fine: [0.125, 0.004, 0.37], negative: [-3.5, 2, 0], thirteen: [0, 13, 6.5], pi: [3.14159, 2.71828, 1.41421],
  };
  let checked = 0;
  for (const [name, values] of Object.entries(ys)) {
    const rows = values.map((value, index) => ({ label: `C${index + 1}`, value }));
    const cards: Array<[ComponentDefinition, ComponentCardState, string]> = [
      // The bar chart keeps 0.3.0's steps (decision 0034 修订 1 item 5, option C): see the core's 0.3.0 card test.
      [LINE_GRAPH_COMPONENT, call("shared/line_graph@1", { value_label: "v", points: rows }), "points.r1.value"],
      [DOT_PLOT_COMPONENT, call("shared/dot_plot@1", { value_label: "v", values: valueRows(values) }), "values.r1.value"],
      [SCATTER_PLOT_COMPONENT, call("shared/scatter_plot@1", { x_label: "x", y_label: "y", pairs: values.map((y, index) => ({ x: index, y })), show_own_line: true }), "pairs.r1.y"],
      [SCATTER_PLOT_COMPONENT, call("shared/scatter_plot@1", { x_label: "x", y_label: "y", pairs: values.map((y, index) => ({ x: index, y })), show_own_line: true, own_slope: 0.75, own_height: values[1]! }), "own_slope"],
      ...(values.every((value) => Number.isInteger(value) && value >= 0)
        ? [[PICTURE_GRAPH_COMPONENT, call("shared/picture_graph@1", { value_label: "v", rows }), "rows.r1.value"] as [ComponentDefinition, ComponentCardState, string]] : []),
    ];
    for (const [definition, card, path] of cards) {
      const at = `${definition.id} ${name}`;
      checked += checkReachable(definition, card, at);
      // The learner holds other values on their controls' steps (a third of the way up each); then a lesson's set to a
      // value finer than any so far: its control's step follows, recorded, and every value, the lesson's and the
      // learner's, stays on a step. Then a lesson's value far past the axis: the steps never get coarser.
      let held = card;
      for (const address of adjustableAddresses(definition, card.args)) {
        const limits = parameterLimits(definition, held, address.path)!;
        if (address.path === path || limits.type !== "number") continue;
        held = applyLearnerSet(definition, held, address.path, Number((limits.min + Math.floor((limits.max - limits.min) / limits.step / 3) * limits.step).toPrecision(12)), failing);
      }
      const before = componentParameterValue(card, path) as number;
      const finer = Number((before + (path === "own_slope" ? 0.0125 : 0.001)).toPrecision(12));
      const set = planLessonSet(definition, held, path, definition === PICTURE_GRAPH_COMPONENT ? before + 1 : finer, failing).card;
      checked += checkReachable(definition, set, `${at} after the lesson's ${path}`);
      const far = planLessonSet(definition, set, path, definition === PICTURE_GRAPH_COMPONENT ? before * 5 + 7 : Number((Math.abs(before) * 10 + 1000.5).toPrecision(12)), failing).card;
      checked += checkReachable(definition, far, `${at} after the lesson's far ${path}`);
      // A practice target on the lesson's own value, from a card where the learner holds another: never between steps.
      const limits = parameterLimits(definition, set, path)!;
      if (limits.type === "number") {
        const elsewhere = applyLearnerSet(definition, set, path, limits.max, failing);
        const target = componentParameterValue(set, path);
        if (componentParameterValue(elsewhere, path) !== target) assert.equal(checkComponentTarget({ ...elsewhere, lesson_args: elsewhere.args }, path, target), true, `${at}: a target on ${path} = ${String(target)}`);
      }
    }
  }
  assert.ok(checked > 300, String(checked));
});

test("scatter plot: the review's cases: whole scores on a 0 to 200 axis step by ones; the default height is on its step; slope 0.75 is reachable", () => {
  const scores = call("shared/scatter_plot@1", { x_label: "h", y_label: "s", pairs: [[1, 15], [2, 47], [3, 83], [4, 121], [5, 149]].map(([x, y]) => ({ x: x!, y: y! })) });
  assert.deepEqual(parameterLimits(SCATTER_PLOT_COMPONENT, scores, "pairs.r1.y"), { type: "number", min: 0, max: 200, step: 1 });
  const thirteen = call("shared/scatter_plot@1", { x_label: "x", y_label: "y", pairs: [[0, 0], [1, 13], [2, 6.5]].map(([x, y]) => ({ x: x!, y: y! })), show_own_line: true });
  const height = componentParameterValue(thirteen, "own_height") as number, limits = parameterLimits(SCATTER_PLOT_COMPONENT, thirteen, "own_height")!;
  assert.ok(limits.type === "number" && onControlStep(height, limits.min, limits.step), `${height} on ${JSON.stringify(limits)}`);
  const slope = call("shared/scatter_plot@1", { x_label: "x", y_label: "y", pairs: pairSets.study!, own_slope: 0.75 });
  const slopeLimits = parameterLimits(SCATTER_PLOT_COMPONENT, slope, "own_slope")!;
  assert.ok(slopeLimits.type === "number" && onControlStep(0.75, slopeLimits.min, slopeLimits.step) && onControlStep(0, slopeLimits.min, slopeLimits.step), JSON.stringify(slopeLimits));
});

test("every chart's table writes each row's value as the lesson gave it, never rounded; the chart's own marks keep their format", () => {
  assert.deepEqual(["0.125", "0.004", "−3.5", "0.0000001", "123456789.123", "0", "0.333333333333"], [0.125, 0.004, -3.5, 1e-7, 123456789.123, -0, 1 / 3].map(formatTableNumber));
  const pairs = [{ x: 0.125, y: 0.004 }, { x: -2.675, y: 1234.5678 }];
  assert.deepEqual(call("shared/scatter_plot@1", { x_label: "x", y_label: "y", pairs, show_table: true }).derived.table,
    { kind: "rows", headings: ["x", "y"], rows: [["0.125", "0.004"], ["−2.675", "1234.5678"]] });
  const rows = [{ label: "a", value: 2.675 }, { label: "b", value: -0.125 }, { label: "c", value: 0.004 }];
  const values = ["2.675", "−0.125", "0.004"];
  const bar = call("shared/bar_chart@1", { value_label: "v", rows, show_table: true, show_values: true });
  assert.deepEqual((bar.derived.table as { rows: string[][] }).rows.map((row) => row[1]), values);
  // The bar's own labels keep the chart's format (hundredths).
  assert.deepEqual((planDataChart(chartOf(bar)) as BarChartPlan).bars.map((each) => each.valueText?.text), ["2.68", "−0.12", "0"]);
  const line = call("shared/line_graph@1", { value_label: "v", points: rows, show_table: true });
  assert.deepEqual((line.derived.table as { rows: string[][] }).rows.map((row) => row[1]), values);
  const picture = call("shared/picture_graph@1", { value_label: "v", rows: [{ label: "a", value: 123456 }], icon_value: 100, show_table: true });
  assert.deepEqual((picture.derived.table as { rows: string[][] }).rows, [["a", "123456"]]);
});

test("the four new charts: a lesson's set keeps the learner's values on steps: a finer step divides the old one, and widening never coarsens", () => {
  const rows = [1.5, 2, 3].map((value, index) => ({ label: `C${index + 1}`, value }));
  const cases: Array<[ComponentDefinition, ComponentCardState, string, string, number, number]> = [
    // [component, card, the learner's address and value (on the old step), the lesson's address and value (a step that does not divide the old)]
    [LINE_GRAPH_COMPONENT, call("shared/line_graph@1", { value_label: "v", points: rows }), "points.r2.value", "points.r1.value", 2.5, 1.2],
    [DOT_PLOT_COMPONENT, call("shared/dot_plot@1", { value_label: "v", values: valueRows([1.5, 2, 3]) }), "values.r2.value", "values.r1.value", 2.5, 1.2],
    [SCATTER_PLOT_COMPONENT, call("shared/scatter_plot@1", { x_label: "x", y_label: "y", pairs: [[0, 15], [1, 47], [2, 83.5]].map(([x, y]) => ({ x: x!, y: y! })) }), "pairs.r2.y", "pairs.r1.y", 47.5, 15.2],
    [SCATTER_PLOT_COMPONENT, call("shared/scatter_plot@1", { x_label: "x", y_label: "y", pairs: [[0, 15], [1, 47], [2, 83.5]].map(([x, y]) => ({ x: x!, y: y! })) }), "pairs.r2.y", "pairs.r3.y", 47.5, 950],
    [SCATTER_PLOT_COMPONENT, call("shared/scatter_plot@1", { x_label: "x", y_label: "y", pairs: pairSets.study!, own_slope: 0.5 }), "own_slope", "pairs.r1.y", 0.5, 400],
  ];
  for (const [definition, card, learnerPath, lessonPath, learnerValue, lessonValue] of cases) {
    const at = `${definition.id} ${learnerPath} = ${learnerValue}, then the lesson's ${lessonPath} = ${lessonValue}`;
    const held = applyLearnerSet(definition, card, learnerPath, learnerValue, failing);
    checkReachable(definition, held, `${at}: before`);
    const set = planLessonSet(definition, held, lessonPath, lessonValue, failing).card;
    assert.equal(componentParameterValue(set, learnerPath), learnerValue, `${at}: the learner's value stays`);
    checkReachable(definition, set, at);
  }
});

test("the four new charts: values finer than a control can hold (3.14159265359, a computed 1/3) get its finest step, within one step, and an unrelated set records nothing", () => {
  for (const value of [3.14159265359, 0.1 + 0.2, 1 / 3, 123456.789012]) {
    const values = [value, 1, 2];
    const rows = values.map((each, index) => ({ label: `C${index + 1}`, value: each }));
    for (const [definition, card, path] of [
      [LINE_GRAPH_COMPONENT, call("shared/line_graph@1", { value_label: "v", points: rows }), "points.r1.value"],
      [DOT_PLOT_COMPONENT, call("shared/dot_plot@1", { value_label: "v", values: valueRows(values) }), "values.r1.value"],
      [SCATTER_PLOT_COMPONENT, call("shared/scatter_plot@1", { x_label: "x", y_label: "y", pairs: values.map((y, x) => ({ x, y })) }), "pairs.r1.y"],
    ] as Array<[ComponentDefinition, ComponentCardState, string]>) {
      const at = `${definition.id} ${value}`;
      const limits = parameterLimits(definition, card, path)!;
      assert.ok(limits.type === "number" && (limits.max - limits.min) / limits.step <= 2 * CONTROL_STEP_COUNT, `${at}: ${JSON.stringify(limits)}`);
      const count = (value - limits.min) / limits.step;
      assert.ok(Math.abs(count - Math.round(count)) <= 0.5, `${at}: within half a step of a step`);
      const again = planLessonSet(definition, card, "shown", 2, failing).card;
      assert.deepEqual([again.frame, again.settled ?? []], [card.frame, []], `${at}: an unrelated set changes nothing`);
    }
  }
});

test("a value's name and unit that say the same thing are written once; a key of one icon writes no unit (owner, 2026-12-07)", () => {
  // CB-08: value_label "Pencils", unit "pencils", the key left to the body (1).
  const pencils = call("shared/picture_graph@1", { title: "Pencils in the Box", value_label: "Pencils", category_label: "Color", unit: "pencils", show_table: true, rows: [{ label: "Red", value: 5 }, { label: "Other", value: 10 }] });
  const plan = planDataChart(chartOf(pencils) as never) as PictureGraphPlan;
  assert.equal(plan.key.iconValue, 1);
  assert.equal(plan.key.unit, undefined, "never '1 pencils'");
  assert.equal(plan.valueTitle!.text, "Pencils");
  assert.deepEqual((pencils.derived.table as { headings: unknown[] }).headings, ["Color", "Pencils"]);
  // A key of more than one keeps its unit; a unit that is not the name again keeps its brackets.
  const twos = call("shared/picture_graph@1", { value_label: "Books read", unit: "books", icon_value: 2, show_table: true, rows: [{ label: "A", value: 8 }] });
  assert.equal((planDataChart(chartOf(twos) as never) as PictureGraphPlan).key.unit, "books");
  assert.deepEqual((twos.derived.table as { headings: unknown[] }).headings, [null, "Books read (books)"]);
  // The same in every chart that writes a value's name with its unit: the title and the table's heading.
  const rows = [{ label: "a", value: 2 }, { label: "b", value: 3 }];
  const truth: Array<[string, JsonObject, string, string]> = [
    ["shared/bar_chart@1", { value_label: "Pencils", unit: " PENCILS ", rows }, "Pencils", "Pencils"],
    ["shared/bar_chart@1", { value_label: "Votes", unit: "people", rows }, "Votes (people)", "Votes (people)"],
    ["shared/line_graph@1", { value_label: "Pencils", unit: "pencils", points: rows }, "Pencils", "Pencils"],
    ["shared/line_graph@1", { value_label: "Temperature", unit: "°C", points: rows }, "Temperature (°C)", "Temperature (°C)"],
    ["shared/dot_plot@1", { value_label: "Seconds", unit: "seconds", values: [{ value: 18 }, { value: 52 }] }, "Seconds", "Seconds"],
    ["shared/dot_plot@1", { value_label: "Time", unit: "seconds", values: [{ value: 18 }, { value: 52 }] }, "Time (seconds)", "Time (seconds)"],
  ];
  for (const [component, args, title, heading] of truth) {
    const card = call(component, { ...args, show_table: true });
    assert.equal(planDataChart(chartOf(card) as never).valueTitle!.text, title, `${component} ${JSON.stringify(args.unit)}: the title`);
    const table = card.derived.table as { kind: string; headings?: unknown[]; heading?: unknown };
    assert.equal(table.kind === "grid" ? table.heading : table.headings![1], heading, `${component} ${JSON.stringify(args.unit)}: the table's heading`);
  }
});
