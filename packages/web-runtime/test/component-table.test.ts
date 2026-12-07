// A data-chart component's table (decision 0034 §2, 修订 2): one path, whoever switches it. While `show_table` is on
// (the lesson's call, the lesson's set or the learner's switch) the table is under the chart inside the card, at the
// card's width, and the card is taller by exactly the table; switched off, the card is its own size again. A drag or a
// slider never resizes the card, with the table open or closed.
import test from "node:test";
import assert from "node:assert/strict";
import {
  adjustableAddresses, applyLearnerSet, callComponent, componentDefinition, parameterLimits, planLessonSet,
  type ComponentCardState, type JsonObject, type SemanticBoardState,
} from "../../core/src/index.js";
import { presentComponentNode } from "../src/component-cards.js";
import { GRID_COLUMNS, TABLE_GAP, cardSizeWithTable, componentTableSize, measureWithTable, tableShapeOf } from "../src/component-table.js";
import { measureSemanticNode } from "../src/layout.js";

type BoardNode = SemanticBoardState["nodes"][string];
const failing = (_path: string, message: string): never => { throw new Error(message); };
const words = { noSolution: "" };

test("a table's size follows its shape only: the card's width, a line per row or per ten values", () => {
  assert.deepEqual(componentTableSize({ kind: "rows", count: 4 }, 560), { width: 560, height: 28 + 4 * 24 + 8 });
  assert.equal(GRID_COLUMNS, 10);
  assert.equal(componentTableSize({ kind: "grid", count: 30 }, 560).height, 28 + 3 * 24 + 8);
  assert.equal(componentTableSize({ kind: "grid", count: 12 }, 560).height, 28 + 2 * 24 + 8);
  assert.deepEqual(cardSizeWithTable({ width: 560, height: 400 }, { kind: "rows", count: 4 }), { width: 560, height: 400 + 132 + TABLE_GAP });
  assert.deepEqual(tableShapeOf({ component_table: { kind: "rows", headings: [null, null], rows: [["a", "1"], ["", ""]] } }), { kind: "rows", count: 2 });
  assert.deepEqual(tableShapeOf({ component_table: { kind: "grid", heading: null, values: ["1", "", ""] } }), { kind: "grid", count: 3 });
  // No table shown, no room: a node from before (with the old `table_space`) is its own size too.
  assert.equal(tableShapeOf({}), undefined);
  assert.equal(tableShapeOf({ table_space: { kind: "rows", count: 4 } }), undefined);
  assert.deepEqual(measureWithTable({ table_space: { kind: "rows", count: 4 } }, { width: 560, height: 400 }), { width: 560, height: 400 });
  // What is written never changes the size: blank rows and filled rows measure the same.
  const node = { kind: "data_chart", content: { chart: "bar", categories: [{ as: "c1", label: "a", value: 2 }, { as: "c2", label: "b", value: 1 }], axis: { min: 0, max: 3, step: 1 } } };
  const blank = measureSemanticNode({ ...node, component_table: { kind: "rows", headings: [null, null], rows: [["", ""], ["", ""]] } });
  const filled = measureSemanticNode({ ...node, component_table: { kind: "rows", headings: ["Fruit", "Votes"], rows: [["apples", "123456789"], ["b", "1"]] } });
  assert.deepEqual(blank, filled);
  assert.deepEqual(blank, cardSizeWithTable(measureSemanticNode(node), { kind: "rows", count: 2 }));
});

// One call per chart of the family; the dot plot is CB-01's (twelve values, 41 and 52 among them) and the picture
// graph CB-08's.
const calls: Record<string, JsonObject> = {
  "dot plot (CB-01)": { component: "shared/dot_plot@1", args: {
    title: "Breath-Holding Times", value_label: "Time", unit: "seconds", show_mean: false, show_median: false,
    values: [18, 22, 25, 25, 27, 30, 30, 30, 33, 35, 41, 52].map((value) => ({ value })),
  } },
  "picture graph (CB-08)": { component: "shared/picture_graph@1", args: {
    title: "Pencils in the Box", value_label: "Pencils", category_label: "Color", unit: "pencils",
    rows: [{ label: "Red", value: 5 }, { label: "Other", value: 10 }],
  } },
  "bar chart": { component: "shared/bar_chart@1", args: {
    value_label: "Votes", category_label: "Fruit", rows: [["apples", 7], ["bananas", 9], ["oranges", 4], ["pears", 6]].map(([label, value]) => ({ label, value })),
  } },
  "line graph": { component: "shared/line_graph@1", args: {
    value_label: "Temperature", unit: "°C", points: ["Mon", "Tue", "Wed", "Thu", "Fri"].map((label, index) => ({ label, value: [14, 17, 16, 21, 19][index] })),
  } },
  "scatter plot": { component: "shared/scatter_plot@1", args: {
    x_label: "Hours", y_label: "Score", show_best_fit: true, pairs: [[1, 52], [2, 58], [3, 61], [4, 70], [5, 74], [6, 79]].map(([x, y]) => ({ x, y })),
  } },
  "dot plot (30 values)": { component: "shared/dot_plot@1", args: {
    value_label: "Score", values: [...Array.from({ length: 28 }, (_, index) => (index * 37) % 101), 0, 100].map((value) => ({ value })),
  } },
};

const measure = (card: ComponentCardState) => measureSemanticNode(presentComponentNode({ id: "card", kind: "component", content: card } as unknown as BoardNode, words));
const definitionOf = (card: ComponentCardState) => componentDefinition(card.component)!;

for (const [name, call] of Object.entries(calls)) {
  test(`${name}: the table opens and closes inside the bottom of the card, by the lesson or the learner, and nothing else resizes it`, () => {
    const plain = callComponent(structuredClone(call), "content", failing);
    const definition = definitionOf(plain);
    const own = measure(plain);
    const count = ((plain.args.rows ?? plain.args.values ?? plain.args.points ?? plain.args.pairs) as unknown[]).length;
    const shape = { kind: name.startsWith("dot plot") ? "grid" as const : "rows" as const, count };
    const open = cardSizeWithTable(own, shape);
    assert.equal(open.width, own.width, "the table is under the chart: the card keeps its width");
    assert.ok(open.height > own.height);

    // Every way to switch it on gives the same card; every way to switch it off gives the plain card back.
    const called = callComponent({ ...call, args: { ...(call.args as JsonObject), show_table: true } }, "content", failing);
    const byLesson = planLessonSet(definition, plain, "show_table", true, failing).card;
    const byLearner = applyLearnerSet(definition, plain, "show_table", true, failing);
    const on: Record<string, ComponentCardState> = { "the lesson's call": called, "the lesson's set": byLesson, "the learner's switch": byLearner };
    for (const [how, card] of Object.entries(on)) {
      assert.deepEqual(measure(card), open, `${how}: the card grows by the table`);
      assert.deepEqual(card.frame, plain.frame, `${how}: the frame keeps no room for the table`);
      assert.equal(card.derived.table_space, undefined);
      const off: Record<string, ComponentCardState> = {
        "the lesson's set": planLessonSet(definition, card, "show_table", false, failing).card,
        "the learner's switch": applyLearnerSet(definition, card, "show_table", false, failing),
      };
      for (const [closing, closed] of Object.entries(off)) {
        assert.deepEqual(measure(closed), own, `${how}, then ${closing} off: the card is its own size again`);
        assert.equal(closed.derived.table, undefined);
      }
    }

    // Every other control, from its lowest to its highest value, with the table open and closed: the card's size stays.
    for (const [state, card, size] of [["closed", plain, own], ["open", byLearner, open]] as const) {
      for (const address of adjustableAddresses(definition, card.args)) {
        if (address.path === "show_table") continue;
        const limits = parameterLimits(definition, card, address.path);
        const values: unknown[] = limits?.type === "boolean" ? [true, false]
          : limits && "min" in limits && limits.min !== undefined && limits.max !== undefined ? [limits.min, (limits.min + limits.max) / 2, limits.max] : [];
        let moved = card;
        for (const value of values) {
          const target = limits?.type === "integer" ? Math.round(Number(value)) : value;
          const step = limits && "step" in limits && limits.step ? limits.step : undefined;
          const onStep = typeof target === "number" && step && limits && "min" in limits && limits.min !== undefined
            ? Number((limits.min + Math.round((target - limits.min) / step) * step).toPrecision(12)) : target;
          moved = applyLearnerSet(definition, moved, address.path, onStep, failing);
          assert.deepEqual(measure(moved), size, `${address.path} = ${String(onStep)} with the table ${state}: the card keeps its size`);
        }
      }
    }
  });
}
