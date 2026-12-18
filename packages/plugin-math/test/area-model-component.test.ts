// The area model as a component (decision 0042 §3): its truth table (spec D2) over every question, split and view and
// every area-model row of §9. Calls are written as the model writes them (coefficients as text). Each row checks the
// parts drawn, the cells, the line under the rectangle and the facts the owner relies on; every card draws inside
// itself and keeps its size under every learner value (Split, Cells, Show answer); settled cases carry a record, and
// only unreadable or too-large numbers are refused, with words that say how to write them.
import test from "node:test";
import assert from "node:assert/strict";
import { applyLearnerSet, callComponent, componentCardFacts, learnerCanSet, parameterLimits, planLessonSet, type ComponentCardState, type JsonObject } from "../../core/src/index.js";
import {
  AREA_MODEL_COMPONENT, areaTotalLine, planCounters, textWidth, shareOut,
  type AreaModelPicture, type AreaModelPlan, type CountersPicture,
} from "../src/index.js";

const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const call = (args: JsonObject) => callComponent({ component: "math/area_model@1", args }, "content", failing);
const pictureOf = (card: ComponentCardState) => card.derived as unknown as AreaModelPicture;
const planOf = (card: ComponentCardState) => planCounters(card.derived as unknown as CountersPicture) as AreaModelPlan;
const sizeOf = (card: ComponentCardState) => { const plan = planOf(card); return `${plan.width}×${plan.height}`; };
const factsOf = (card: ComponentCardState) => Object.fromEntries(componentCardFacts(card).map((fact) => [fact.name, fact]));
const reasons = (card: ComponentCardState) => (card.settled ?? []).map((record) => record.reason);
const sides = (list: AreaModelPicture["columns"]) => list.map((side) => side.text).join(" | ");
const cellsText = (card: ComponentCardState) => pictureOf(card).cells.map((row) => row.map((cell) => cell.text).join(" ")).join(" / ");
const line = (card: ComponentCardState) => { const { source, values } = areaTotalLine(pictureOf(card).total); return source.replace(/\{(\w+)\}/gu, (_t, name: string) => values[name] ?? ""); };
/** Terms as the model writes them: [coefficient, x, y]. */
const rows = (...terms: Array<[string, number?, number?]>) => terms.map(([coefficient, x, y]) => ({ coefficient, ...(x ? { x } : {}), ...(y ? { y } : {}) }));

/** Every box inside the card; the cells tile the rectangle; each column at least as wide as its widest text needs. */
function drawsInside(card: ComponentCardState, at: string): void {
  const plan = planOf(card), picture = pictureOf(card);
  const inside = (box: { x: number; y: number; width: number; height: number }, what: string) =>
    assert.ok(box.x >= -0.01 && box.y >= -0.01 && box.x + box.width <= plan.width + 0.01 && box.y + box.height <= plan.height + 0.01, `${at}: ${what} ${JSON.stringify(box)} inside ${plan.width}×${plan.height}`);
  inside(plan.rect, "rectangle");
  inside(plan.total, "total");
  plan.cells.flat().forEach((box, index) => { inside(box, `cell ${index}`); assert.ok(box.width > 0 && box.height > 0, `${at}: cell ${index} drawn`); });
  if (plan.remainder) inside(plan.remainder, "remainder");
  assert.equal(plan.cells.length, picture.rows.length, at);
  assert.equal(plan.cells[0]!.length, picture.columns.length, at);
  if (picture.view === "grid") {
    picture.columns.forEach((side, c) => {
      const widest = Math.max(textWidth(side.text, plan.labelFont), ...picture.cells.map((row) => textWidth(row[c]!.text, plan.cellFont)));
      assert.ok(plan.columns[c]!.width >= widest - 0.01, `${at}: column ${c} (${side.text}) is ${plan.columns[c]!.width} wide, its text needs ${widest}`);
    });
  }
}

/** Every value of every control (Split, Cells, Show answer): the size, the frame and the line's answer never change. */
function sweep(card: ComponentCardState, at: string): number {
  const size = sizeOf(card), frame = JSON.stringify(card.frame), rhs = pictureOf(card).total.rhs, width = planOf(card).rect.width, height = planOf(card).rect.height;
  let states = 0;
  for (const path of ["first_split", "cells", "reveal"]) {
    const limits = parameterLimits(AREA_MODEL_COMPONENT, card, path);
    if (path === "first_split" && !card.frame.split) { assert.equal(limits, undefined, `${at}: no Split without a two-part first factor`); continue; }
    if (path === "first_split" && !limits) continue;
    assert.ok(limits, `${at}: ${path} has a control`);
    const values = limits!.type === "boolean" ? [false, true] : limits!.type === "integer" ? Array.from({ length: limits!.max - limits!.min + 1 }, (_u, k) => limits!.min + k) : [];
    if (limits!.type === "integer") assert.ok(limits!.max > limits!.min, `${at}: ${path} has more than one value`);
    let moved = card;
    for (const value of values) {
      assert.ok(learnerCanSet(AREA_MODEL_COMPONENT, moved, path, value), `${at}: ${path} = ${value}`);
      moved = applyLearnerSet(AREA_MODEL_COMPONENT, moved, path, value, failing);
      assert.equal(sizeOf(moved), size, `${at}: ${path} = ${value} keeps the size`);
      assert.equal(JSON.stringify(moved.frame), frame, `${at}: the frame stays`);
      assert.equal(pictureOf(moved).total.rhs, rhs, `${at}: ${path} = ${value} keeps the answer`);
      assert.ok(Math.abs(planOf(moved).rect.width - width) < 1e-6 && Math.abs(planOf(moved).rect.height - height) < 1e-6, `${at}: ${path} = ${value} keeps the rectangle`);
      drawsInside(moved, `${at} ${path}=${value}`);
      states += 1;
    }
  }
  assert.throws(() => parameterLimits(AREA_MODEL_COMPONENT, card, "question"), /fixed once the component is called/u, `${at}: no control changes the question`);
  return states;
}

interface Row { args: JsonObject; columns: string; rows: string; cells: string; line: string; facts: Record<string, string>; records?: string[]; cellCount?: number; view?: string }

const PRODUCTS: Record<string, Row> = {
  "47 × 23 by place value": {
    args: { question: "product", first: rows(["47"]), second: rows(["23"]), split: "place_value" },
    columns: "40 | 7", rows: "20 | 3", cells: "800 140 / 120 21", line: "47 × 23 = 1,081",
    facts: { parts: "40 × 20 = 800, 7 × 20 = 140, 40 × 3 = 120, 7 × 3 = 21", total: "1,081", sentence: "47 × 23 = 800 + 140 + 120 + 21 = 1,081" },
  },
  "47 × 23 given as parts": {
    args: { question: "product", first: rows(["40"], ["7"]), second: rows(["20"], ["3"]) },
    columns: "40 | 7", rows: "20 | 3", cells: "800 140 / 120 21", line: "47 × 23 = 1,081",
    facts: { total: "1,081", sentence: "47 × 23 = 800 + 140 + 120 + 21 = 1,081" },
  },
  "2.65 split by place value": {
    args: { question: "product", first: rows(["2.65"]), second: rows(["4"]), split: "place_value" },
    columns: "2 | 0.6 | 0.05", rows: "4", cells: "8 2.4 0.2", line: "2.65 × 4 = 10.6",
    facts: { parts: "2 × 4 = 8, 0.6 × 4 = 2.4, 0.05 × 4 = 0.2", total: "10.6", sentence: "2.65 × 4 = 8 + 2.4 + 0.2 = 10.6" },
  },
  "1 1/2 × 2 1/3, each split by place value (mixed)": {
    args: { question: "product", first: rows(["1 1/2"]), second: rows(["2 1/3"]), split: "place_value" },
    columns: "1 | 1/2", rows: "2 | 1/3", cells: "2 1 / 1/3 1/6", line: "1 1/2 × 2 1/3 = 3 1/2",
    facts: { total: "3 1/2", sentence: "1 1/2 × 2 1/3 = 2 + 1 + 1/3 + 1/6 = 3 1/2" },
  },
  "1 1/2 × parts, written as fractions": {
    args: { question: "product", first: rows(["1"], ["1/2"]), second: rows(["2"], ["1/3"]) },
    columns: "1 | 1/2", rows: "2 | 1/3", cells: "2 1 / 1/3 1/6", line: "3/2 × 7/3 = 7/2",
    facts: { total: "7/2", sentence: "3/2 × 7/3 = 2 + 1 + 1/3 + 1/6 = 7/2" },
  },
  "(x + 2)(x + 3)": {
    args: { question: "product", first: rows(["1", 1], ["2"]), second: rows(["1", 1], ["3"]) },
    columns: "x | 2", rows: "x | 3", cells: "x² 2x / 3x 6", line: "(x + 2)(x + 3) = x² + 5x + 6",
    facts: { parts: "x × x = x², 2 × x = 2x, x × 3 = 3x, 2 × 3 = 6", total: "x² + 5x + 6", sentence: "(x + 2)(x + 3) = x² + 2x + 3x + 6 = x² + 5x + 6" },
  },
  "(2x − 1)(x + 4)": {
    args: { question: "product", first: rows(["2", 1], ["−1"]), second: rows(["1", 1], ["4"]) },
    columns: "2x | −1", rows: "x | 4", cells: "2x² −x / 8x −4", line: "(2x − 1)(x + 4) = 2x² + 7x − 4",
    facts: { total: "2x² + 7x − 4", sentence: "(2x − 1)(x + 4) = 2x² − x + 8x − 4 = 2x² + 7x − 4" },
  },
  "3x(2x + 3) as a product": {
    args: { question: "product", first: rows(["3", 1]), second: rows(["2", 1], ["3"]) },
    columns: "3x", rows: "2x | 3", cells: "6x² / 9x", line: "3x(2x + 3) = 6x² + 9x",
    facts: { total: "6x² + 9x" },
  },
  "two letters: (x + y)(x + 2y)": {
    args: { question: "product", first: rows(["1", 1], ["1", 0, 1]), second: rows(["1", 1], ["2", 0, 1]) },
    columns: "x | y", rows: "x | 2y", cells: "x² xy / 2xy 2y²", line: "(x + y)(x + 2y) = x² + 3xy + 2y²",
    facts: { total: "x² + 3xy + 2y²" },
  },
  "x and y to the second power: (x² + y)(x − y²)": {
    args: { question: "product", first: rows(["1", 2], ["1", 0, 1]), second: rows(["1", 1], ["-1", 0, 2]) },
    columns: "x² | y", rows: "x | −y²", cells: "x³ xy / −x²y² −y³", line: "(x² + y)(x − y²) = −x²y² + x³ − y³ + xy",
    facts: { total: "−x²y² + x³ − y³ + xy" },
  },
  "5-part place-value factor joined into 4 parts": {
    args: { question: "product", first: rows(["12,345"]), second: rows(["3"]), split: "place_value" },
    columns: "10,000 | 2,000 | 300 | 45", rows: "3", cells: "30,000 6,000 900 135", line: "12,345 × 3 = 37,035",
    facts: { total: "37,035", sentence: "12,345 × 3 = 30,000 + 6,000 + 900 + 135 = 37,035" },
    records: ["more than 4 parts on a side: the parts past the third are joined into the last (10,000 + 2,000 + 300 + 45)"],
  },
  "six written parts joined into 4": {
    args: { question: "product", first: rows(["1", 2], ["1", 1], ["1"], ["1", 0, 1], ["2"], ["3"]), second: rows(["2"]) },
    columns: "x² | x | 1 | y + 5", rows: "2", cells: "2x² 2x 2 2y + 10", line: "(x² + x + y + 6) × 2 = 2x² + 2x + 2y + 12",
    facts: { total: "2x² + 2x + 2y + 12" },
    records: ["more than 4 parts on a side: the parts past the third are joined into the last (x² + x + 1 + (y + 5))"],
  },
  "place value on a factor written as parts: drawn as written": {
    args: { question: "product", first: rows(["40"], ["7"]), second: rows(["23"]), split: "place_value" },
    columns: "40 | 7", rows: "20 | 3", cells: "800 140 / 120 21", line: "47 × 23 = 1,081",
    facts: { total: "1,081" },
    records: ["first is written as 2 parts: drawn as written, not split by place value"],
  },
  "place value on a letter: drawn as written": {
    args: { question: "product", first: rows(["3", 1]), second: rows(["12"]), split: "place_value" },
    columns: "3x", rows: "10 | 2", cells: "30x / 6x", line: "3x × 12 = 36x",
    facts: { total: "36x" },
    records: ["first has a letter: drawn as written, not split by place value"],
  },
  "a negative part: (x − 3)(x + 2)": {
    args: { question: "product", first: rows(["1", 1], ["-3"]), second: rows(["1", 1], ["2"]) },
    columns: "x | −3", rows: "x | 2", cells: "x² −3x / 2x −6", line: "(x − 3)(x + 2) = x² − x − 6",
    facts: { total: "x² − x − 6" },
  },
  "a small part beside a large one: 407 × 3": {
    args: { question: "product", first: rows(["400"], ["7"]), second: rows(["3"]) },
    columns: "400 | 7", rows: "3", cells: "1,200 21", line: "407 × 3 = 1,221",
    facts: { total: "1,221" },
  },
};

const SIDES: Record<string, Row> = {
  "1717 ÷ 13 = 132 r 1": {
    args: { question: "side", first: rows(["13"]), area: rows(["1,717"]) },
    columns: "100 | 30 | 2", rows: "13", cells: "1,300 390 26", line: "1,717 ÷ 13 = 132 余 1", cellCount: 4,
    facts: { quotient: "132", remainder: "1", parts: "13 × 100 = 1,300, 13 × 30 = 390, 13 × 2 = 26", sentence: "1,717 ÷ 13 = 100 + 30 + 2 = 132 r 1" },
  },
  "1717 ÷ 13 with the side by place value": {
    args: { question: "side", first: rows(["13"]), area: rows(["1717"]), split: "place_value" },
    columns: "100 | 30 | 2", rows: "10 | 3", cells: "1,000 300 20 / 300 90 6", line: "1,717 ÷ 13 = 132 余 1", cellCount: 7,
    facts: { quotient: "132", remainder: "1" },
  },
  "(x² + 5x + 6) ÷ (x + 2)": {
    args: { question: "side", first: rows(["1", 1], ["2"]), area: rows(["1", 2], ["5", 1], ["6"]) },
    columns: "x | 3", rows: "x | 2", cells: "x² 3x / 2x 6", line: "(x² + 5x + 6) ÷ (x + 2) = x + 3",
    facts: { quotient: "x + 3", remainder: "0", parts: "x × x = x², x × 3 = 3x, 2 × x = 2x, 2 × 3 = 6", sentence: "(x² + 5x + 6) ÷ (x + 2) = x + 3" },
  },
  "(x² + 5x + 7) ÷ (x + 2): a remainder": {
    args: { question: "side", first: rows(["1", 1], ["2"]), area: rows(["1", 2], ["5", 1], ["7"]) },
    columns: "x | 3", rows: "x | 2", cells: "x² 3x / 2x 6", line: "(x² + 5x + 7) ÷ (x + 2) = x + 3 余 1", cellCount: 5,
    facts: { quotient: "x + 3", remainder: "1", sentence: "(x² + 5x + 7) ÷ (x + 2) = x + 3 r 1" },
  },
  "two letters: (x² + 3xy + 2y²) ÷ (x + y)": {
    args: { question: "side", first: rows(["1", 1], ["1", 0, 1]), area: rows(["1", 2], ["3", 1, 1], ["2", 0, 2]) },
    columns: "x | 2y", rows: "x | y", cells: "x² 2xy / xy 2y²", line: "(x² + 3xy + 2y²) ÷ (x + y) = x + 2y",
    facts: { quotient: "x + 2y", remainder: "0" },
  },
  "5 ÷ 13: all remainder": {
    args: { question: "side", first: rows(["13"]), area: rows(["5"]) },
    columns: "", rows: "13", cells: "", line: "5 ÷ 13 = 0 余 5", cellCount: 1,
    facts: { quotient: "0", remainder: "5" },
  },
  "7.5 ÷ 2: decimal strips": {
    args: { question: "side", first: rows(["2"]), area: rows(["7.5"]) },
    columns: "3 | 0.7 | 0.05", rows: "2", cells: "6 1.4 0.1", line: "7.5 ÷ 2 = 3.75",
    facts: { quotient: "3.75", remainder: "0", sentence: "7.5 ÷ 2 = 3 + 0.7 + 0.05 = 3.75" },
  },
  "side 0": {
    args: { question: "side", first: rows(["0"]), area: rows(["12"]) },
    columns: "", rows: "0", cells: "12", line: "12 ÷ 0：不能除以 0", cellCount: 1,
    facts: { quotient: "", sentence: "12 ÷ 0: cannot divide by 0" },
    records: ["the side is 0: an area cannot be divided by 0; the area is drawn as one cell"],
  },
};

const FACTORS: Record<string, Row> = {
  "24 + 36 = 12 × (2 + 3)": {
    args: { question: "factor", area: rows(["24"], ["36"]) },
    columns: "2 | 3", rows: "12", cells: "24 36", line: "24 + 36 = 12 × (2 + 3)",
    facts: { factors: "12 × (2 + 3)", gcf: "12", sentence: "24 + 36 = 12 × (2 + 3)" },
  },
  "3x(2x + 3) factor": {
    args: { question: "factor", area: rows(["6", 2], ["9", 1]) },
    columns: "2x | 3", rows: "3x", cells: "6x² 9x", line: "6x² + 9x = 3x(2x + 3)",
    facts: { factors: "3x(2x + 3)", gcf: "3x", sentence: "6x² + 9x = 3x(2x + 3)" },
  },
  "x² + 5x + 6 = (x + 2)(x + 3)": {
    args: { question: "factor", area: rows(["1", 2], ["5", 1], ["6"]) },
    columns: "x | 2", rows: "x | 3", cells: "x² 2x / 3x 6", line: "x² + 5x + 6 = (x + 2)(x + 3)",
    facts: { factors: "(x + 2)(x + 3)", gcf: "1" },
  },
  "common factor then a trinomial: 2x² + 10x + 12": {
    args: { question: "factor", area: rows(["2", 2], ["10", 1], ["12"]) },
    columns: "x | 2", rows: "2x | 6", cells: "2x² 4x / 6x 12", line: "2x² + 10x + 12 = 2(x + 2)(x + 3)",
    facts: { factors: "2(x + 2)(x + 3)", gcf: "2" },
  },
  "two letters: x² + 3xy + 2y²": {
    args: { question: "factor", area: rows(["1", 2], ["3", 1, 1], ["2", 0, 2]) },
    columns: "x | y", rows: "x | 2y", cells: "x² xy / 2xy 2y²", line: "x² + 3xy + 2y² = (x + y)(x + 2y)",
    facts: { factors: "(x + y)(x + 2y)" },
  },
  "x² + x + 1 does not factor": {
    args: { question: "factor", area: rows(["1", 2], ["1", 1], ["1"]) },
    columns: "", rows: "", cells: "x² + x + 1", line: "x² + x + 1：在整数范围内不能分解", cellCount: 1,
    facts: { factors: "does not factor over the integers", gcf: "1", sentence: "x² + x + 1: does not factor over the integers" },
  },
  "7 + 9: no common factor": {
    args: { question: "factor", area: rows(["7"], ["9"]) },
    columns: "", rows: "", cells: "7 + 9", line: "7 + 9：没有大于 1 的公因数", cellCount: 1,
    facts: { factors: "no common factor greater than 1", gcf: "1" },
  },
  "one number: nothing to factor": {
    args: { question: "factor", area: rows(["24"]) },
    columns: "", rows: "", cells: "24", line: "24：只有一项，不用分解", cellCount: 1,
    facts: { factors: "one term: nothing to factor" },
    records: ["one term or one number: there is nothing to factor; drawn as one cell"],
  },
  "place value on factor: the sum as written": {
    args: { question: "factor", area: rows(["24"], ["36"]), split: "place_value" },
    columns: "2 | 3", rows: "12", cells: "24 36", line: "24 + 36 = 12 × (2 + 3)",
    facts: { factors: "12 × (2 + 3)" },
    records: ["factor takes the sum's terms as written: nothing is split by place value"],
  },
};

function check(table: Record<string, Row>): number {
  let states = 0;
  for (const [at, row] of Object.entries(table)) {
    const card = call(row.args);
    const picture = pictureOf(card);
    assert.equal(sides(picture.columns), row.columns, `${at}: columns`);
    assert.equal(sides(picture.rows), row.rows, `${at}: rows`);
    assert.equal(cellsText(card), row.cells, `${at}: cells`);
    assert.equal(line(card), row.line, `${at}: the line under the rectangle`);
    const facts = factsOf(card);
    for (const [name, text] of Object.entries(row.facts)) assert.equal(facts[name]?.text, text, `${at}: fact ${name}`);
    assert.deepEqual(reasons(card), row.records ?? [], `${at}: records`);
    if (row.cellCount !== undefined) assert.equal(card.frame.cells, row.cellCount, `${at}: cells`);
    assert.equal(picture.view, row.view ?? "grid", at);
    drawsInside(card, at);
    states += sweep(card, at);
  }
  return states;
}

test("truth table: product (partial products and their total)", () => {
  assert.ok(check(PRODUCTS) > 60);
});

test("truth table: side (the other side strip by strip, a remainder as a last column, side 0 settled)", () => {
  assert.ok(check(SIDES) > 20);
  const remainder = call(SIDES["1717 ÷ 13 = 132 r 1"]!.args);
  assert.equal(pictureOf(remainder).remainder?.cell.text, "1");
  assert.ok(planOf(remainder).remainder!.width > 0, "the remainder is drawn as a column");
  const zero = call(SIDES["side 0"]!.args);
  assert.equal(pictureOf(zero).unsplit, true);
  assert.equal(factsOf(zero).quotient!.value, null);
});

test("truth table: factor (common factor, trinomials, does not factor)", () => {
  assert.ok(check(FACTORS) > 20);
});

test("the Split slider (§3): only for two positive whole parts; the product stays; the rectangle's width never changes", () => {
  const card = call({ question: "product", first: rows(["5"], ["2"]), second: rows(["3"]) });
  assert.deepEqual(parameterLimits(AREA_MODEL_COMPONENT, card, "first_split"), { type: "integer", min: 1, max: 6 });
  const { rect } = planOf(card);
  const lines: number[] = [];
  for (let first = 1; first <= 6; first += 1) {
    const moved = applyLearnerSet(AREA_MODEL_COMPONENT, card, "first_split", first, failing);
    assert.equal(sides(pictureOf(moved).columns), `${first} | ${7 - first}`);
    assert.equal(cellsText(moved), `${first * 3} ${(7 - first) * 3}`);
    assert.equal(line(moved), "7 × 3 = 21", "the product stays");
    const plan = planOf(moved);
    assert.ok(Math.abs(plan.rect.width - rect.width) < 1e-9 && Math.abs(plan.rect.x - rect.x) < 1e-9, "only the line between the columns moves");
    lines.push(plan.columns[1]!.x);
    // Each part keeps the room its widest text over the whole range needs (18 at 6).
    for (const column of plan.columns) assert.ok(column.width >= textWidth("18", plan.cellFont) - 1e-9);
  }
  for (let at = 1; at < lines.length; at += 1) assert.ok(lines[at]! >= lines[at - 1]! - 1e-9, "the line moves one way as the first part grows");
  const valueText = (value: number) => AREA_MODEL_COMPONENT.valueText!(card.args, card.frame, { path: "first_split", parameter: AREA_MODEL_COMPONENT.signature.find((each) => each.name === "first_split")! }, value);
  assert.equal(valueText(5), "5 + 2");
  assert.equal(valueText(4), "4 + 3");
  // No Split: three parts, a letter, a fraction, a negative part, 1 + 1 (one value only), factor.
  for (const args of [
    { question: "product", first: rows(["5"], ["2"], ["1"]), second: rows(["3"]) },
    { question: "product", first: rows(["1", 1], ["2"]), second: rows(["3"]) },
    { question: "product", first: rows(["1/2"], ["2"]), second: rows(["3"]) },
    { question: "product", first: rows(["5"], ["-2"]), second: rows(["3"]) },
    { question: "product", first: rows(["1"], ["1"]), second: rows(["3"]) },
    { question: "factor", area: rows(["24"], ["36"]) },
    // 47 split by place value is 40 + 7 drawn, but the lesson wrote one number: its place-value parts stay.
    { question: "product", first: rows(["47"]), second: rows(["23"]), split: "place_value" },
    { question: "side", first: rows(["13"]), area: rows(["1717"]), split: "place_value" },
  ]) assert.equal(parameterLimits(AREA_MODEL_COMPONENT, call(args), "first_split"), undefined, JSON.stringify(args));
  // The side given as two whole parts splits down the side, the quotient staying.
  const side = call({ question: "side", first: rows(["10"], ["3"]), area: rows(["1717"]) });
  assert.deepEqual(parameterLimits(AREA_MODEL_COMPONENT, side, "first_split"), { type: "integer", min: 1, max: 12 });
  const moved = applyLearnerSet(AREA_MODEL_COMPONENT, side, "first_split", 9, failing);
  assert.equal(sides(pictureOf(moved).rows), "9 | 4");
  assert.equal(line(moved), "1,717 ÷ 13 = 132 余 1");
  // A lesson's set past the factor is settled to its end, recorded; facts follow the lesson's split.
  const set = planLessonSet(AREA_MODEL_COMPONENT, card, "first_split", 40, failing).card;
  assert.equal(set.args.first_split, 6);
  assert.deepEqual((set.settled ?? []).map((record) => record.reason), ["the first factor is 7: its first part is 1 to 6"]);
  assert.equal(factsOf(set).parts!.text, "6 × 3 = 18, 1 × 3 = 3");
});

test("40 and 7 are not drawn 40:7: a small part has the width its text needs; the rest share by size", () => {
  const card = call(PRODUCTS["a small part beside a large one: 407 × 3"]!.args);
  const plan = planOf(card);
  assert.ok(plan.columns[1]!.width >= textWidth("21", plan.cellFont), "the 7 holds its 21");
  assert.ok(plan.columns[1]!.width < plan.columns[0]!.width, "and is still the narrower");
  assert.deepEqual(shareOut(100, [40, 7], [10, 30]).map(Math.round), [70, 30]);
  assert.deepEqual(shareOut(100, [1, 1], [60, 60]).map(Math.round), [50, 50]);
});

test("the Cells slider fills one cell at a time; the total shows when all are filled and reveal is on", () => {
  const card = call(PRODUCTS["47 × 23 by place value"]!.args);
  assert.deepEqual(parameterLimits(AREA_MODEL_COMPONENT, card, "cells"), { type: "integer", min: 0, max: 4 });
  for (let filled = 0; filled <= 4; filled += 1) {
    const moved = applyLearnerSet(AREA_MODEL_COMPONENT, card, "cells", filled, failing);
    assert.equal(pictureOf(moved).cells.flat().filter((cell) => cell.filled).length, filled);
    assert.equal(line(moved), filled === 4 ? "47 × 23 = 1,081" : "47 × 23 = ?");
    const valueText = AREA_MODEL_COMPONENT.valueText!(moved.args, moved.frame, { path: "cells", parameter: AREA_MODEL_COMPONENT.signature.find((each) => each.name === "cells")! }, filled);
    assert.equal(valueText, `${filled} / 4`);
  }
  // The first cells to fill are the first row's, then the next (800, 140, 120, 21).
  const two = applyLearnerSet(AREA_MODEL_COMPONENT, card, "cells", 2, failing);
  assert.deepEqual(pictureOf(two).cells.map((row) => row.map((cell) => cell.filled)), [[true, true], [false, false]]);
  // The remainder's column fills last.
  const side = call(SIDES["1717 ÷ 13 = 132 r 1"]!.args);
  const three = applyLearnerSet(AREA_MODEL_COMPONENT, side, "cells", 3, failing);
  assert.equal(pictureOf(three).remainder!.cell.filled, false);
  assert.equal(pictureOf(applyLearnerSet(AREA_MODEL_COMPONENT, side, "cells", 4, failing)).remainder!.cell.filled, true);
  // A lesson's set of more cells than there are is settled, recorded.
  const set = planLessonSet(AREA_MODEL_COMPONENT, card, "cells", 9, failing).card;
  assert.equal(set.args.cells, 4);
  assert.deepEqual((set.settled ?? []).map((record) => record.reason), ["the rectangle has 4 cells"]);
});

test("? while hidden: product's cells, side's quotient and remainder, factor's factors (its cells are the sum given)", () => {
  const product = call({ ...PRODUCTS["47 × 23 by place value"]!.args, reveal: false });
  assert.ok(pictureOf(product).cells.flat().every((cell) => cell.hidden));
  assert.ok(pictureOf(product).columns.every((side) => !side.hidden), "the factors are given");
  assert.equal(line(product), "47 × 23 = ?");
  const side = call({ ...SIDES["1717 ÷ 13 = 132 r 1"]!.args, reveal: false });
  assert.ok(pictureOf(side).columns.every((each) => each.hidden) && pictureOf(side).rows.every((each) => !each.hidden));
  assert.ok(pictureOf(side).cells.flat().every((cell) => cell.hidden) && pictureOf(side).remainder!.cell.hidden);
  assert.equal(line(side), "1,717 ÷ 13 = ?");
  const factor = call({ ...FACTORS["24 + 36 = 12 × (2 + 3)"]!.args, reveal: false });
  assert.ok(pictureOf(factor).columns.every((each) => each.hidden) && pictureOf(factor).rows.every((each) => each.hidden));
  assert.ok(pictureOf(factor).cells.flat().every((cell) => !cell.hidden), "the sum's parts are given");
  assert.equal(line(factor), "24 + 36 = ?");
  const none = call({ ...FACTORS["x² + x + 1 does not factor"]!.args, reveal: false });
  assert.equal(line(none), "x² + x + 1 = ?");
  const zero = call({ ...SIDES["side 0"]!.args, reveal: false });
  assert.equal(line(zero), "12 ÷ 0 = ?");
  // The facts read the lesson's values, never reveal.
  assert.deepEqual(componentCardFacts(product), componentCardFacts(call(PRODUCTS["47 × 23 by place value"]!.args)));
});

test("view: tiles (§3, owner decision 7 (a)): unit squares for whole numbers to 12, algebra tiles for x, y and numbers, else the grid (a record)", () => {
  const units = call({ question: "product", first: rows(["5"], ["2"]), second: rows(["4"]), view: "tiles" });
  assert.equal(pictureOf(units).view, "tiles");
  assert.equal(pictureOf(units).tiles, "units");
  const unit = planOf(units).unit!;
  assert.ok(Math.abs(planOf(units).columns[0]!.width - 5 * unit) < 1e-9 && Math.abs(planOf(units).rows[0]!.height - 4 * unit) < 1e-9, "every unit square to scale");
  assert.ok(sweep(units, "units") > 5);
  const algebra = call({ question: "product", first: rows(["1", 1], ["2"]), second: rows(["1", 1], ["3"]), view: "tiles" });
  assert.equal(pictureOf(algebra).tiles, "algebra");
  assert.deepEqual(pictureOf(algebra).cells.flat().map((cell) => cell.tile?.kind), ["x2", "x", "x", "1"]);
  assert.ok(planOf(algebra).unit! >= 14);
  assert.ok(Math.abs(planOf(algebra).columns[0]!.width / planOf(algebra).columns[1]!.width - 2.5 / 2) < 1e-9, "x is 2.5 units, 2 is 2");
  const negative = call({ question: "product", first: rows(["2", 1], ["-1"]), second: rows(["1", 1], ["4"]), view: "tiles" });
  assert.deepEqual(pictureOf(negative).cells.flat().map((cell) => `${cell.tile?.sign}${cell.tile?.kind}`), ["1x2", "-1x", "1x", "-11"]);
  const factor = call({ question: "factor", area: rows(["24"], ["36"]), view: "tiles" });
  assert.equal(pictureOf(factor).tiles, "units");
  const side = call({ question: "side", first: rows(["3"]), area: rows(["14"]), view: "tiles" });
  assert.equal(pictureOf(side).tiles, "units");
  assert.equal(pictureOf(side).remainder?.units, 2, "the remainder as 2 unit squares in a column one unit wide");
  // The grid instead, recorded: past 12; a decimal; x² along a side; a remainder in x; too many tiles to label.
  const grid = "the parts are not whole numbers up to 12 or algebra tiles (x, y and whole numbers up to 12, a rectangle with tiles large enough to label): drawn as a grid";
  for (const args of [
    { question: "product", first: rows(["47"]), second: rows(["23"]), view: "tiles" },
    { question: "product", first: rows(["2.5"]), second: rows(["4"]), view: "tiles" },
    { question: "product", first: rows(["1", 2]), second: rows(["1", 1]), view: "tiles" },
    { question: "side", first: rows(["1", 1], ["2"]), area: rows(["1", 2], ["5", 1], ["7"]), view: "tiles" },
    { question: "product", first: rows(["12", 1], ["12"]), second: rows(["12", 1], ["12"]), view: "tiles" },
    { question: "factor", area: rows(["1", 2], ["1", 1], ["1"]), view: "tiles" },
  ]) {
    const card = call(args);
    assert.equal(pictureOf(card).view, "grid", JSON.stringify(args));
    assert.deepEqual(reasons(card), [grid], JSON.stringify(args));
    drawsInside(card, JSON.stringify(args));
  }
});

test("only unreadable or too-large numbers are refused, with words that say how to write them; questions' commas are read", () => {
  assert.throws(() => call({ question: "product", first: rows(["three"]), second: rows(["4"]) }), /first\/0\/coefficient: 'coefficient' "three" is not a number as written: write the number as the question writes it, such as 3, −2, 0.75, 3\/4 or 1 3\/4/u);
  assert.throws(() => call({ question: "product", first: rows(["1/30"]), second: rows(["4"]) }), /a fraction's denominator is 1 to 24/u);
  assert.throws(() => call({ question: "product", first: rows(["2000000"]), second: rows(["4"]) }), /'coefficient' is at most 1000000/u);
  assert.throws(() => call({ question: "product", first: rows(["1", 3]), second: rows(["4"]) }), /'x' is at most 2/u);
  assert.throws(() => call({ question: "side", first: rows(["13"]), second: rows(["4"]), area: rows(["26"]) }), /'second' is written only when question is product/u);
  assert.equal(call({ question: "side", first: rows(["13"]), area: rows(["1,717"]) }).args.area instanceof Array, true);
  assert.equal(factsOf(call({ question: "product", first: rows(["−1.5"]), second: rows(["2"]) })).total!.text, "−3");
  // Nine rows are refused by the schema's count (Coach does not send it; core refuses, as for every rows parameter).
  assert.throws(() => call({ question: "factor", area: rows(...Array.from({ length: 9 }, (): [string] => ["1"])) }), /'area' has 1 to 8 rows/u);
});

test("the facts are the card's own writing, of the lesson's values only", () => {
  const card = call(PRODUCTS["(x + 2)(x + 3)"]!.args);
  const moved = applyLearnerSet(AREA_MODEL_COMPONENT, applyLearnerSet(AREA_MODEL_COMPONENT, card, "reveal", false, failing), "cells", 1, failing);
  assert.deepEqual(componentCardFacts(moved), componentCardFacts(card));
  assert.equal(pictureOf(card).total.rhs, factsOf(card).total!.text, "the line and the fact write the same expression");
  const written = AREA_MODEL_COMPONENT.written!;
  assert.equal(written.text(call({ question: "product", first: rows(["2.65"]), second: rows(["4"]) }).args, "first.r1.coefficient"), "2.65");
  assert.equal(written.text(call({ question: "product", first: rows(["1 1/2"]), second: rows(["4"]) }).args, "first.r1.coefficient"), "1 1/2");
});

test("card sizes over the tables: the largest and smallest, and the smallest drawn piece", () => {
  const cards = [...Object.values(PRODUCTS), ...Object.values(SIDES), ...Object.values(FACTORS)].map((row) => call(row.args));
  const heights = cards.map((card) => planOf(card).height);
  const smallestCell = Math.min(...cards.flatMap((card) => planOf(card).cells.flat().map((box) => Math.min(box.width, box.height))));
  assert.ok(Math.max(...heights) <= 420 && Math.min(...heights) >= 150, `heights ${Math.min(...heights)}–${Math.max(...heights)}`);
  assert.ok(smallestCell >= 20, `smallest cell edge ${smallestCell}`);
  for (const card of cards) assert.equal(planOf(card).width, 560);
});

// Owner 2026-12-12 (the step-1 probe's A1 and A4, as the model wrote them): the first factor is drawn across the top,
// one column per part, and the second down the left, one row per part; the parameter meanings say so.
test("product orientation: first across the top (columns), second down the left (rows), as the step-1 cards were drawn", () => {
  const a1 = call({ question: "product", first: rows(["1", 1], ["2"]), second: rows(["1", 1], ["3"]), view: "tiles", reveal: true });
  const a1Picture = pictureOf(a1), a1Plan = planOf(a1);
  assert.equal(a1Picture.tiles, "algebra");
  assert.equal(sides(a1Picture.columns), "x | 2");
  assert.equal(sides(a1Picture.rows), "x | 3");
  // Columns side by side along the top edge; rows stacked down the left edge.
  assert.ok(a1Plan.columns.every((box) => box.y === a1Plan.rect.y) && a1Plan.columns[1]!.x > a1Plan.columns[0]!.x);
  assert.ok(a1Plan.rows.every((box) => box.x === a1Plan.rect.x) && a1Plan.rows[1]!.y > a1Plan.rows[0]!.y);
  const a4 = call({ question: "product", first: rows(["4"]), second: rows(["6"]), view: "tiles", reveal: true });
  const a4Picture = pictureOf(a4), a4Plan = planOf(a4);
  assert.equal(a4Picture.tiles, "units");
  assert.equal(sides(a4Picture.columns), "4");
  assert.equal(sides(a4Picture.rows), "6");
  // 4 unit squares across (4 columns of squares) and 6 down (6 rows of 4): not 4 rows of 6.
  assert.equal(Math.round(a4Plan.rect.width / a4Plan.unit!), 4);
  assert.equal(Math.round(a4Plan.rect.height / a4Plan.unit!), 6);
  const meaning = (name: string) => AREA_MODEL_COMPONENT.signature.find((parameter) => parameter.name === name)!.meaning;
  assert.match(meaning("first"), /across the top/u);
  assert.match(meaning("second"), /down the left/u);
});

test("side and factor orientation, as the meanings state: side's given side down the left; factor's first bracket across the top", () => {
  const side = call({ question: "side", first: rows(["1", 1], ["2"]), area: rows(["1", 2], ["5", 1], ["6"]) });
  assert.equal(sides(pictureOf(side).rows), "x | 2");
  assert.equal(sides(pictureOf(side).columns), "x | 3");
  const factor = call({ question: "factor", area: rows(["1", 2], ["5", 1], ["6"]) });
  const f = factsOf(factor).factors!.text;
  const first = f.slice(1, f.indexOf(")"));
  assert.equal(sides(pictureOf(factor).columns).replace(/ \| /gu, " + "), first);
  const common = call({ question: "factor", area: rows(["6", 1], ["9"]) });
  assert.equal(factsOf(common).factors!.text, "3(2x + 3)");
  assert.equal(sides(pictureOf(common).rows), "3");
  assert.equal(sides(pictureOf(common).columns), "2x | 3");
});

// --- Decision 0045 §2: a product's stated factors (owner 2026-12-17, U2-m4: 36 × 25 drawn as 13 × 25 = 325) ---

test("0045: parts that do not add up to the stated factor are drawn as the stated factor, recorded (U2-m4's call)", () => {
  // The call U2-m4's model wrote, with the stated factors Coach now asks for: 9 and 4 are a factor split of 36, not its parts.
  const card = call({ question: "product", first: rows(["9"], ["4"]), second: rows(["25"]), first_whole: "36", second_whole: "25", split: "given" });
  assert.equal(line(card), "36 × 25 = 900");
  assert.equal(sides(pictureOf(card).columns), "30 | 6");
  assert.equal(sides(pictureOf(card).rows), "25");
  assert.equal(cellsText(card), "750 150");
  assert.equal(factsOf(card).total!.value, 900);
  assert.deepEqual(reasons(card), ["the parts 9 + 4 make 13, not the factor the question states (36): drawn as 36, split by place value"]);
  assert.equal(card.settled![0]!.field, "first");
  assert.equal(card.frame.split, undefined, "no Split: the stated factor is drawn by place value");
  drawsInside(card, "U2-m4");
  sweep(card, "U2-m4");
});

test("0045: parts that add up to the stated factor are drawn as written, with no record, and keep their Split", () => {
  const card = call({ question: "product", first: rows(["30"], ["6"]), second: rows(["20"], ["5"]), first_whole: "36", second_whole: "25" });
  assert.equal(line(card), "36 × 25 = 900");
  assert.equal(sides(pictureOf(card).columns), "30 | 6");
  assert.equal(sides(pictureOf(card).rows), "20 | 5");
  assert.deepEqual(card.settled ?? [], []);
  assert.deepEqual(card.frame.split, { axis: "columns", total: 36, first: 30 });
  // One row with split place_value, and a compensation split (100 − 2 for 98), both add up: drawn as before.
  assert.equal(sides(pictureOf(call({ question: "product", first: rows(["47"]), second: rows(["3"]), first_whole: "47", second_whole: "3", split: "place_value" })).columns), "40 | 7");
  const compensation = call({ question: "product", first: rows(["100"], ["-2"]), second: rows(["25"]), first_whole: "98", second_whole: "25" });
  assert.equal(line(compensation), "98 × 25 = 2,450");
  assert.deepEqual(compensation.settled ?? [], []);
});

test("0045: the second factor, decimals, mixed numbers, thousands commas and expressions are compared exactly", () => {
  const second = call({ question: "product", first: rows(["36"]), second: rows(["5"], ["5"]), first_whole: "36", second_whole: "25" });
  assert.equal(line(second), "36 × 25 = 900");
  assert.equal(sides(pictureOf(second).rows), "20 | 5");
  assert.deepEqual(reasons(second), ["the parts 5 + 5 make 10, not the factor the question states (25): drawn as 25, split by place value"]);
  assert.deepEqual(call({ question: "product", first: rows(["2"], ["0.65"]), second: rows(["4"]), first_whole: "2.65", second_whole: "4" }).settled ?? [], []);
  assert.deepEqual(call({ question: "product", first: rows(["1"], ["1/2"]), second: rows(["4"]), first_whole: "1 1/2", second_whole: "4" }).settled ?? [], []);
  assert.deepEqual(call({ question: "product", first: rows(["1,000"], ["717"]), second: rows(["3"]), first_whole: "1,717", second_whole: "3" }).settled ?? [], []);
  // Terms in x: x + 2 as x and 2 adds up; written as 2x and 1 it does not, and is drawn term by term.
  assert.deepEqual(call({ question: "product", first: rows(["1", 1], ["2"]), second: rows(["1", 1], ["3"]), first_whole: "x + 2", second_whole: "x + 3" }).settled ?? [], []);
  const wrong = call({ question: "product", first: rows(["2", 1], ["1"]), second: rows(["1", 1], ["3"]), first_whole: "x + 2", second_whole: "x + 3" });
  assert.equal(line(wrong), "(x + 2)(x + 3) = x² + 5x + 6");
  assert.equal(sides(pictureOf(wrong).columns), "x | 2");
  assert.match(reasons(wrong)[0]!, /^the parts 2x \+ 1 make 2x \+ 1, not the factor the question states \(x \+ 2\): drawn as x \+ 2, term by term$/u);
  assert.deepEqual(call({ question: "product", first: rows(["1", 2], ["5", 1], ["6"]), second: rows(["1"]), first_whole: "x² + 5x + 6", second_whole: "1" }).settled ?? [], []);
  assert.deepEqual(call({ question: "product", first: rows(["3", 1, 1]), second: rows(["2", 0, 1]), first_whole: "3xy", second_whole: "2y" }).settled ?? [], []);
  assert.deepEqual(call({ question: "product", first: rows(["1", 1], ["-3"]), second: rows(["2"]), first_whole: "x − 3", second_whole: "2" }).settled ?? [], []);
  // A factor in brackets, as a product writes it: one pair around the whole factor (full-width too) is read away.
  assert.deepEqual(call({ question: "product", first: rows(["1", 1], ["2"]), second: rows(["1", 1], ["3"]), first_whole: "(x + 2)", second_whole: "（x + 3）" }).settled ?? [], []);
  assert.deepEqual(call({ question: "product", first: rows(["30"], ["6"]), second: rows(["25"]), first_whole: "(36)", second_whole: "25" }).settled ?? [], []);
});

test("0045: a lesson written before 0045 (no stated factor) is drawn from its parts, as before", () => {
  const card = call({ question: "product", first: rows(["9"], ["4"]), second: rows(["25"]) });
  assert.equal(line(card), "13 × 25 = 325");
  assert.deepEqual(card.settled ?? [], []);
});

test("0045: a stated factor that is not a number or a sum of terms is refused, with words; it belongs only to product", () => {
  for (const written of ["9 × 4", "36 apples", "3a + 1", "x^3", "1".repeat(41), "(x + 2)(x + 3)", "((x + 2))"]) {
    assert.throws(() => call({ question: "product", first: rows(["36"]), second: rows(["25"]), first_whole: written, second_whole: "25" }), /first_whole/u, written);
  }
  // Written empty, it is read as left out with a record (core's rule for an optional text, owner 2026-12-12): drawn from the parts.
  const empty = call({ question: "product", first: rows(["9"], ["4"]), second: rows(["25"]), first_whole: "", second_whole: "25" });
  assert.equal(line(empty), "13 × 25 = 325");
  assert.equal(empty.settled!.length, 1);
  assert.equal(empty.settled![0]!.field, "first_whole");
  assert.throws(() => call({ question: "side", first: rows(["12"]), area: rows(["144"]), first_whole: "12" }), /first_whole/u);
  assert.throws(() => call({ question: "factor", area: rows(["24"], ["36"]), second_whole: "12" }), /second_whole/u);
});

test("0045: a stated factor's numbers are held to a row's coefficient limit (1,000,000), never rounded", () => {
  // 9007199254740993 is not held exactly by a number (it would read as …992): refused, with the limit in the words.
  for (const written of ["9007199254740993", "1,000,001", "-1000000.5", "1000001x + 2"]) {
    assert.throws(() => call({ question: "product", first: rows(["36"]), second: rows(["25"]), first_whole: written, second_whole: "25" }), /first_whole.*1,000,000/u, written);
  }
  assert.equal(line(call({ question: "product", first: rows(["600000"], ["400000"]), second: rows(["2"]), first_whole: "1,000,000", second_whole: "2" })), "1,000,000 × 2 = 2,000,000");
  // Parts are each held to the limit, so their sum can pass it: such a factor, stated, is refused as any factor past it.
  assert.throws(() => call({ question: "product", first: rows(["900000"], ["900000"]), second: rows(["2"]), first_whole: "1,800,000", second_whole: "2" }), /first_whole.*1,000,000/u);
  // A long decimal under the limit has no unit to be held on (thousandths at most): refused, never rounded to a near number.
  assert.throws(() => call({ question: "product", first: rows(["2"], ["0.123"]), second: rows(["1"]), first_whole: "2.123456789", second_whole: "1" }), /first_whole/u);
});
