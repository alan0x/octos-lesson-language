// A data-chart component's table (decision 0034 §2): its size from its shape and place, and beside or under by the
// screen's room for a card.
import test from "node:test";
import assert from "node:assert/strict";
import { cardSizeWithTable, componentTablePlacement, componentTableSize, gridColumns, measureWithTable, tableShapeOf } from "../src/component-table.js";
import { cardFit, measureSemanticNode } from "../src/layout.js";

test("a table's size follows its shape and place, never what is shown", () => {
  assert.deepEqual(componentTableSize({ kind: "rows", count: 4 }, "beside", 560), { width: 200, height: 28 + 4 * 24 + 8 });
  assert.deepEqual(componentTableSize({ kind: "rows", count: 4 }, "below", 560), { width: 560, height: 28 + 4 * 24 + 8 });
  assert.deepEqual([gridColumns("beside"), gridColumns("below"), gridColumns("float")], [4, 10, 4]);
  assert.equal(componentTableSize({ kind: "grid", count: 30 }, "beside", 560).height, 28 + 8 * 24 + 8);
  assert.equal(componentTableSize({ kind: "grid", count: 30 }, "below", 560).height, 28 + 3 * 24 + 8);
  assert.deepEqual(tableShapeOf({ table_space: { kind: "grid", count: 30 } }), { kind: "grid", count: 30 });
  assert.deepEqual(tableShapeOf({ component_table: { kind: "rows", headings: [null, null], rows: [["a", "1"]] } }), { kind: "rows", count: 1 });
  assert.equal(tableShapeOf({}), undefined);
});

test("beside or under: whichever lets the camera show the chart larger on this screen; beside when unknown", () => {
  const card = { width: 560, height: 400 };
  const shape = { kind: "rows" as const, count: 4 };
  // 1024×768 and 1366×768 with the camera's margins (70 each side).
  const fit = (width: number, height: number) => ({ width: width - 140, height: height - 140 });
  assert.equal(componentTablePlacement(card, shape, fit(1024, 768)), "below");
  assert.equal(componentTablePlacement(card, shape, fit(1366, 768)), "beside");
  assert.equal(componentTablePlacement(card, shape), "beside");
  assert.deepEqual(cardSizeWithTable(card, shape, "beside"), { width: 776, height: 400 });
  assert.deepEqual(cardSizeWithTable(card, shape, "below"), { width: 560, height: 400 + 132 + 12 });
  // The layout measures a card that keeps room by the same rule; a card with a table shown but no room keeps its size.
  const node = { kind: "data_chart", content: { chart: "bar", categories: [{ as: "c1", label: "a", value: 2 }], axis: { min: 0, max: 3, step: 1 } } };
  const alone = measureSemanticNode(node);
  assert.deepEqual(measureSemanticNode({ ...node, component_table: { kind: "rows", headings: [null, null], rows: [["a", "2"]] } }), alone);
  const options = { cardFitWidth: 1366 - 140 - 38, cardFitHeight: 768 - 140 - 34 };
  const kept = { ...node, table_space: { kind: "rows", count: 1 } };
  assert.deepEqual(measureSemanticNode(kept, options), measureWithTable(kept, alone, cardFit(options)));
  assert.equal(measureSemanticNode(kept, options).width, 776);
});
