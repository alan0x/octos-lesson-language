// The two-way table as a component (decision 0043 §4): every row of its free table (FREE-TABLE.md "two_way") as a test;
// each question; the table finished from what is given, totals that disagree (a full row, a conflict found only after a
// cell is worked out, a count that would fall below 0); the event's cells (and, or, not, a way with no marks), the
// whole, the share in lowest terms; the answer ? until reveal; the learner's `whole` and `reveal` swept with the frame,
// the card's size and the facts unchanged; `whole` greyed (never hidden) when there is no given mark; the venn view.
import test from "node:test";
import assert from "node:assert/strict";
import {
  adjustableAddresses, applyLearnerSet, callComponent, componentCardFacts, componentParameterValue, parameterLimits,
  type ComponentCardState, type JsonObject,
} from "../../core/src/index.js";
import {
  TWO_WAY_COMPONENT, TWO_WAY_REGIONS, TWO_WAY_REGION_EDGES, TWO_WAY_WIDTH, TWO_WAY_WORDS, planCounters, renderCounters, twoWayOutlineEdges, twoWayShareText,
  twoWayTextWidth, type CountersPicture, type TwoWayPicture, type TwoWayPlan,
} from "../src/index.js";
import { twoWayAnswerText } from "../src/two-way-view.js";
import { EVENT_ROW } from "../src/event-words.js";

const ID = "math/two_way@1";
const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const call = (args: JsonObject) => callComponent({ component: ID, args }, "content", failing);
// A call played back from recorded events (§20): a card a new call may no longer write (no event marked) still draws.
const recorded = (args: JsonObject) => callComponent({ component: ID, args }, "content", failing, undefined, { recorded: true });
const pictureOf = (card: ComponentCardState) => card.derived as unknown as TwoWayPicture;
const planOf = (card: ComponentCardState) => planCounters(card.derived as unknown as CountersPicture) as TwoWayPlan;
const sizeOf = (card: ComponentCardState) => { const plan = planOf(card); return `${plan.width}×${plan.height}`; };
const factsOf = (card: ComponentCardState) => Object.fromEntries(componentCardFacts(card).map((fact) => [fact.name, fact]));
const reasons = (card: ComponentCardState) => (card.settled ?? []).map((record) => record.reason);
const fill = (source: string, values: Record<string, string | number> = {}) => source.replace(/\{(\w+)\}/g, (token, name: string) => (values[name] == null ? token : String(values[name])));
const texts = (card: ComponentCardState) => {
  const p = pictureOf(card);
  return { cells: p.cells.map((line) => line.map((count) => count.text)), rows: p.row_totals.map((count) => count.text), columns: p.column_totals.map((count) => count.text), total: p.total.text };
};
const states = (card: ComponentCardState) => pictureOf(card).cells.map((line) => line.map((count) => count.state));
const answerText = (card: ComponentCardState) => twoWayAnswerText(pictureOf(card), fill);

/** Just enough SVG DOM to draw a card and read back its elements, classes, attributes and words. */
class FakeNode {
  children: FakeNode[] = [];
  attributes = new Map<string, string>();
  dataset: Record<string, string> = {};
  textContent = "";
  constructor(readonly tagName: string) {}
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  append(...nodes: FakeNode[]): void { this.children.push(...nodes); }
  all(): FakeNode[] { return this.children.flatMap((child) => [child, ...child.all()]); }
  classes(): string[] { return (this.getAttribute("class") ?? "").split(" ").filter(Boolean); }
  number(name: string): number { return Number(this.getAttribute(name)); }
}
function drawn(card: ComponentCardState): FakeNode {
  const globals = globalThis as unknown as Record<string, unknown>;
  const saved = globals.document;
  globals.document = { createElementNS: (_ns: string, name: string) => new FakeNode(name) };
  try {
    const parent = new FakeNode("div");
    renderCounters(parent as unknown as HTMLElement, card.derived as unknown as Record<string, unknown>);
    return parent.children[0]!;
  } finally { globals.document = saved; }
}
const withClass = (svg: FakeNode, name: string) => svg.all().filter((node) => node.classes().includes(name));

const PETS = (rows: JsonObject[], more: JsonObject = {}): JsonObject => ({ rows, columns: [{ label: "Cats" }, { label: "Dogs" }], ...more });
const FULL = [{ label: "Boys", first: 8, second: 7 }, { label: "Girls", first: 9, second: 6 }];

/** Every learner control at every value: the frame, the card's size and the facts stay; the drawing stays inside. */
function sweep(card: ComponentCardState, at: string): number {
  let count = 0;
  const size = sizeOf(card), frame = JSON.stringify(card.frame), facts = JSON.stringify(componentCardFacts(card));
  const addresses = adjustableAddresses(TWO_WAY_COMPONENT, card.args).map((address) => address.path);
  assert.deepEqual(addresses, ["whole", "reveal"], at);
  const values: Record<string, unknown[]> = { whole: ["table", "given", "table"], reveal: [false, true, false] };
  for (const path of addresses) {
    for (const value of values[path]!) {
      const moved = applyLearnerSet(TWO_WAY_COMPONENT, card, path, value, failing);
      assert.equal(JSON.stringify(moved.frame), frame, `${at} ${path} = ${String(value)}: the frame stays`);
      assert.equal(sizeOf(moved), size, `${at} ${path} = ${String(value)}: the card keeps its size`);
      assert.equal(JSON.stringify(componentCardFacts(moved)), facts, `${at} ${path} = ${String(value)}: the facts read the lesson's values`);
      drawsInside(moved, `${at} ${path} = ${String(value)}`);
      // And both at once.
      for (const other of values[path === "whole" ? "reveal" : "whole"]!) {
        const both = applyLearnerSet(TWO_WAY_COMPONENT, moved, path === "whole" ? "reveal" : "whole", other, failing);
        assert.equal(sizeOf(both), size, `${at} ${path} = ${String(value)} with ${String(other)}`);
      }
      count += 1;
    }
  }
  return count;
}

/** Every box of the plan inside the card. */
function drawsInside(card: ComponentCardState, at: string): void {
  const plan = planOf(card);
  const inside = (x: number, y: number) => x >= -0.01 && y >= -0.01 && x <= plan.width + 0.01 && y <= plan.height + 0.01;
  for (const box of [plan.answer, plan.legend, plan.venn?.box, plan.venn?.totals]) {
    if (!box) continue;
    assert.ok(inside(box.x, box.y) && inside(box.x + box.width, box.y + box.height), `${at}: ${JSON.stringify(box)} inside ${plan.width}×${plan.height}`);
  }
  for (const x of plan.xs ?? []) for (const y of plan.ys ?? []) assert.ok(inside(x, y), `${at}: (${x}, ${y})`);
  if (plan.venn) {
    const { left, right, radius, box } = plan.venn;
    assert.ok(left.x - radius >= box.x && right.x + radius <= box.x + box.width && left.y - radius >= box.y && left.y + radius <= box.y + box.height, `${at}: the circles inside the rectangle`);
  }
}

test("the two-way table arrives in math 0.26.0, as a counters picture 560 wide", () => {
  assert.equal(TWO_WAY_COMPONENT.plugin.version, "0.26.0");
  assert.equal(TWO_WAY_COMPONENT.feature, "plugin:math/two-way@1");
  const card = call({ question: "missing", ...PETS(FULL) });
  assert.equal(pictureOf(card).picture, "two_way");
  assert.equal(planOf(card).width, TWO_WAY_WIDTH);
  assert.equal(TWO_WAY_WIDTH, 560);
});

test("the signature is the frozen v7 one (§20: join has no default): names, types, required, defaults, allowed, access, program and model", () => {
  const shape = (parameter: (typeof TWO_WAY_COMPONENT.signature)[number]): unknown => ({
    name: parameter.name, type: parameter.type, required: parameter.required, default: parameter.default, allowed: parameter.allowed, access: parameter.access,
    program: parameter.program, model: parameter.model, rows: parameter.rows?.fields.map(shape),
  });
  const count = (name: string) => ({ name, type: "integer", required: false, default: undefined, allowed: { min: 0, max: 100000 }, access: "hidden", program: undefined, model: undefined, rows: undefined });
  const mark = (name: string) => ({ name, type: "boolean", required: false, default: false, allowed: undefined, access: "hidden", program: undefined, model: undefined, rows: undefined });
  const label = { name: "label", type: "text", required: true, default: undefined, allowed: { max_length: 24 }, access: "hidden", program: undefined, model: undefined, rows: undefined };
  assert.deepEqual(JSON.parse(JSON.stringify(TWO_WAY_COMPONENT.signature.map(shape))), JSON.parse(JSON.stringify([
    { name: "question", type: "choice", required: true, allowed: { choices: ["missing", "probability", "given"] }, access: "hidden" },
    { name: "rows", type: "rows", required: true, allowed: { min_rows: 2, max_rows: 3 }, access: "hidden", rows: [label, count("first"), count("second"), count("third"), count("total"), mark("event"), mark("given")] },
    { name: "columns", type: "rows", required: true, allowed: { min_rows: 2, max_rows: 3 }, access: "hidden", rows: [label, count("total"), mark("event"), mark("given")] },
    count("total"),
    { name: "join", type: "choice", required: false, allowed: { choices: ["and", "or"] }, access: "hidden" },
    { name: "not", type: "boolean", required: false, default: false, access: "hidden" },
    { name: "view", type: "choice", required: false, default: "table", allowed: { choices: ["table", "venn"] }, access: "hidden" },
    { name: "whole", type: "choice", required: false, allowed: { choices: ["table", "given"] }, access: "adjustable", program: true, model: "none" },
    { name: "reveal", type: "boolean", required: false, default: true, access: "adjustable" },
    { name: "title", type: "text", required: false, allowed: { max_length: 120 }, access: "hidden" },
  ])));
});

// --- The free table, row by row ---

test("free table: missing: every cell and total the given counts fix; the rest ?, fact \"not enough counts\"", () => {
  // Enough counts: 8 + ? = 15, 15 + ? = 30, ? + 6 = 15 …: the whole table.
  const full = call({ question: "missing", ...PETS([{ label: "Boys", first: 8, total: 15 }, { label: "Girls", second: 6 }]), total: 30 });
  assert.deepEqual(texts(full), { cells: [["8", "7"], ["9", "6"]], rows: ["15", "15"], columns: ["17", "13"], total: "30" });
  assert.deepEqual(states(full), [["given", "worked"], ["worked", "given"]]);
  assert.equal(pictureOf(full).row_totals[0]!.state, "given");
  assert.equal(pictureOf(full).total.state, "given");
  assert.equal(factsOf(full).not_enough, undefined);
  assert.equal(factsOf(full).worked!.text, "Boys, Dogs: 7; Girls, Cats: 9; the Girls total: 15; the Cats total: 17; the Dogs total: 13");
  // Too few: only the Boys row is fixed.
  const short = call({ question: "missing", ...PETS([{ label: "Boys", first: 8, total: 15 }, { label: "Girls" }]) });
  assert.deepEqual(texts(short), { cells: [["8", "7"], ["?", "?"]], rows: ["15", "?"], columns: ["?", "?"], total: "?" });
  assert.deepEqual(states(short), [["given", "worked"], ["unknown", "unknown"]]);
  const facts = factsOf(short);
  assert.equal(facts.not_enough!.text, "Girls, Cats; Girls, Dogs; the Girls total; the Cats total; the Dogs total; the table's total");
  assert.match(facts.not_enough!.meaning, /not enough counts/);
  assert.ok(reasons(short).includes("not enough counts to work these out"));
  assert.deepEqual(pictureOf(short).answer, { kind: "counts", complete: false, hidden: false });
  assert.equal(answerText(short), TWO_WAY_WORDS.countsShort);
  // A total of 0 makes every count left in it 0 (counts are never below 0).
  const zero = call({ question: "missing", ...PETS([{ label: "Boys", total: 0 }, { label: "Girls", first: 4, second: 5 }]) });
  assert.deepEqual(texts(zero), { cells: [["0", "0"], ["4", "5"]], rows: ["0", "9"], columns: ["4", "5"], total: "9" });
});

test("free table: totals that disagree: the cells as given, the worked-out total written, the stated total in a fact", () => {
  // A full row: 3 + 4 is 7, stated 8.
  const row = call({ question: "missing", ...PETS([{ label: "Boys", first: 3, second: 4, total: 8 }, { label: "Girls", first: 9, second: 6 }]), total: 22 });
  assert.deepEqual(texts(row), { cells: [["3", "4"], ["9", "6"]], rows: ["7", "15"], columns: ["12", "10"], total: "22" });
  assert.equal(pictureOf(row).row_totals[0]!.state, "worked");
  assert.equal(pictureOf(row).total.state, "given", "22 agrees with the cells: kept as given");
  assert.equal(factsOf(row).disagree!.text, "the Boys total is stated as 8; the counts give 7");
  assert.ok(reasons(row).includes("a stated total disagrees with the counts: the cells as given, the worked-out total written"));
  assert.deepEqual(row.settled!.find((record) => record.field === "total")!.from, { stated: "the Boys total: 8" });
  // Totals against totals: the rows' totals give 30, the table's total is stated 31: the rows win (cells, then rows'
  // totals, then columns', then the table's).
  const grand = call({ question: "missing", ...PETS([{ label: "Boys", total: 15 }, { label: "Girls", total: 15 }]), total: 31 });
  assert.equal(texts(grand).total, "30");
  assert.equal(factsOf(grand).disagree!.text, "the table's total is stated as 31; the counts give 30");
  // A conflict found only after a cell is worked out: Boys 3 + ? = 10 makes Dogs' Boys cell 7; Dogs' total says 4.
  const late = call({ question: "missing", rows: [{ label: "Boys", first: 3, total: 10 }, { label: "Girls", second: 0 }], columns: [{ label: "Cats" }, { label: "Dogs", total: 4 }] });
  assert.deepEqual(texts(late).cells[0], ["3", "7"]);
  assert.equal(texts(late).columns[1], "7");
  assert.equal(factsOf(late).disagree!.text, "the Dogs total is stated as 4; the counts give 7");
  // A count that would fall below 0: a total of 5 over a given cell of 8 is not kept; with the other cell unknown, the
  // total cannot be worked out: ?, and the fact says so.
  const below = call({ question: "missing", ...PETS([{ label: "Boys", first: 8, total: 5 }, { label: "Girls", first: 1, second: 2 }]) });
  assert.deepEqual(texts(below).cells, [["8", "?"], ["1", "2"]]);
  assert.equal(texts(below).rows[0], "?");
  assert.equal(pictureOf(below).row_totals[0]!.state, "unknown");
  assert.equal(factsOf(below).disagree!.text, "the Boys total is stated as 5; the counts give no total (not enough counts)");
  assert.ok(factsOf(below).not_enough, "and the counts left are not enough");
  for (const card of [row, grand, late, below]) for (const line of pictureOf(card).cells) for (const count of line) assert.ok(count.text === "?" || Number(count.text.replace(/,/g, "")) >= 0, "never a count below 0");
});

test("free table: a third count with two columns is not used; fact", () => {
  const card = call({ question: "missing", ...PETS([{ label: "Boys", first: 8, second: 7, third: 4 }, { label: "Girls", first: 9, second: 6 }]) });
  assert.deepEqual(texts(card), { cells: [["8", "7"], ["9", "6"]], rows: ["15", "15"], columns: ["17", "13"], total: "30" });
  assert.equal(factsOf(card).third_unused!.text, "Boys: 4");
  assert.ok(reasons(card).includes("a third count with two columns: not used"));
  // With three columns it is the third column's count.
  const three = call({ question: "missing", rows: [{ label: "Boys", first: 8, second: 7, third: 4 }, { label: "Girls", first: 9, second: 6, third: 1 }], columns: [{ label: "Cats" }, { label: "Dogs" }, { label: "Fish" }] });
  assert.deepEqual(texts(three).rows, ["19", "16"]);
  assert.equal(factsOf(three).third_unused, undefined);
});

test("free table: probability, nothing marked: the whole table, probability 1; fact", () => {
  // A new call marks its event (§20, owner 2026-12-14): refused by name, with reveal for holding the answer back.
  for (const question of ["probability", "given"]) {
    assert.throws(() => call({ question, ...PETS(FULL) }), /content\/args: question is \w+ and no row or column carries event: true: .*marked event: true when the card is created.*reveal: false/);
  }
  assert.throws(() => call({ question: "probability", ...PETS(FULL), not: true }), /no row or column carries event: true/);
  // A card recorded before (played back) draws as it was drawn.
  const card = recorded({ question: "probability", ...PETS(FULL) });
  assert.deepEqual(pictureOf(card).event, [[true, true], [true, true]]);
  assert.equal(factsOf(card).probability!.text, "30/30 = 1 = 100%");
  assert.equal(factsOf(card).probability!.value, 1);
  assert.match(factsOf(card).event!.meaning, /no category is marked: the event is the whole table/);
  assert.ok(reasons(card).includes("no category is marked: the event is the whole table"));
  // With not, nothing marked is no cell: 0.
  assert.equal(factsOf(recorded({ question: "probability", ...PETS(FULL), not: true })).probability!.text, "0/30 = 0 = 0%");
});

test("free table: a way with no marks under and takes every category; or takes the marked ways only; not is every other cell", () => {
  const rowOnly = PETS([{ ...FULL[0]!, event: true }, FULL[1]!]);
  assert.deepEqual(pictureOf(call({ question: "probability", ...rowOnly })).event, [[true, true], [false, false]], "and: the Boys row, every column");
  assert.equal(factsOf(call({ question: "probability", ...rowOnly })).probability!.text, "15/30 = 1/2 = 0.5 = 50%");
  assert.deepEqual(pictureOf(call({ question: "probability", ...rowOnly, join: "or" })).event, [[true, true], [false, false]], "or: the Boys row only, never the whole table");
  const both = { rows: [{ ...FULL[0]!, event: true }, FULL[1]!], columns: [{ label: "Cats", event: true }, { label: "Dogs" }] };
  // A row and a column both marked: join decides, and a call without it is refused by name (§20, no default).
  assert.throws(() => call({ question: "probability", ...both }), /join: 'join' is required here: a row and a column both carry event marks/);
  assert.throws(() => call({ question: "given", ...both }), /'join' is required here/);
  assert.deepEqual(pictureOf(call({ question: "probability", ...both, join: "and" })).event, [[true, false], [false, false]]);
  assert.equal(factsOf(call({ question: "probability", ...both, join: "and" })).probability!.text, "8/30 = 4/15 ≈ 0.267 ≈ 26.7%");
  assert.equal(factsOf(call({ question: "probability", ...both, join: "and" })).event!.meaning, "the event's count: Boys and Cats");
  assert.equal(factsOf(call({ question: "probability", ...both, join: "and" })).event_in_words!.text, "Boys and Cats");
  assert.equal(factsOf(call({ question: "probability", ...both, join: "or" })).event_in_words!.text, "Boys or Cats");
  // One way marked, given marks, or missing: join decides nothing and is never required.
  call({ question: "probability", ...rowOnly });
  call({ question: "missing", ...both });
  call({ question: "given", rows: [{ ...FULL[0]!, given: true }, FULL[1]!], columns: [{ label: "Cats", event: true, given: true }, { label: "Dogs" }] });
  assert.deepEqual(pictureOf(call({ question: "probability", ...both, join: "or" })).event, [[true, true], [true, false]]);
  assert.equal(factsOf(call({ question: "probability", ...both, join: "or" })).probability!.text, "24/30 = 4/5 = 0.8 = 80%");
  assert.deepEqual(pictureOf(call({ question: "probability", ...both, join: "and", not: true })).event, [[false, true], [true, true]]);
  assert.equal(factsOf(call({ question: "probability", ...both, join: "and", not: true })).event!.meaning, "the event's count: not (Boys and Cats)");
  // Several rows marked: their union, in the and of the columns.
  const many = call({ question: "probability", join: "and", rows: [{ label: "A", first: 1, second: 2, event: true }, { label: "B", first: 3, second: 4, event: true }, { label: "C", first: 5, second: 6 }], columns: [{ label: "X" }, { label: "Y", event: true }] });
  assert.deepEqual(pictureOf(many).event, [[false, true], [false, true], [false, false]]);
  assert.equal(factsOf(many).event!.text, "6");
});

test("free table: given, no given mark: the whole is the table; fact", () => {
  const card = call({ question: "given", rows: FULL, columns: [{ label: "Cats", event: true }, { label: "Dogs" }] });
  assert.equal(factsOf(card).probability!.text, "17/30 ≈ 0.567 ≈ 56.7%");
  assert.equal(factsOf(card).whole_count!.text, "30");
  assert.match(factsOf(card).whole_count!.meaning, /no given mark: the whole is the table/);
  assert.ok(reasons(card).includes("given with no given mark: the whole is the table"));
  assert.equal(pictureOf(card).given_rows, undefined, "nothing outlined");
});

test("free table: given on a whole of 0: the share is not written; fact: the whole is 0", () => {
  const card = call({ question: "given", rows: [{ label: "Boys", first: 0, second: 0, given: true }, { label: "Girls", first: 9, second: 6 }], columns: [{ label: "Cats", event: true }, { label: "Dogs" }] });
  assert.equal(pictureOf(card).answer.kind, "zero");
  assert.equal(factsOf(card).probability!.value, null);
  assert.equal(factsOf(card).probability!.text, "");
  assert.match(factsOf(card).probability!.meaning, /the whole is 0/);
  assert.ok(reasons(card).includes("the whole is 0: the share is not written"));
  assert.equal(answerText(card), TWO_WAY_WORDS.zero);
  assert.equal(answerText(applyLearnerSet(TWO_WAY_COMPONENT, card, "reveal", false, failing)), "P = ?");
  // The same for probability on a table of 0.
  const empty = recorded({ question: "probability", ...PETS([{ label: "Boys", first: 0, second: 0 }, { label: "Girls", first: 0, second: 0 }]) });
  assert.equal(pictureOf(empty).answer.kind, "zero");
  assert.match(factsOf(empty).probability!.meaning, /table's total is 0/);
});

test("free table: view venn on a table that is not 2 × 2: the table; fact", () => {
  const card = call({ question: "missing", rows: [{ label: "A", first: 1, second: 2, third: 3 }, { label: "B", first: 4, second: 5, third: 6 }], columns: [{ label: "X" }, { label: "Y" }, { label: "Z" }], view: "venn" });
  assert.equal(pictureOf(card).view, "table");
  assert.equal(card.frame.view, "table");
  assert.equal(factsOf(card).view!.text, "table");
  assert.ok(reasons(card).includes("two circles show two yes-or-no variables (2 × 2): the table is drawn"));
  const venn = call({ question: "missing", ...PETS(FULL), view: "venn" });
  assert.equal(pictureOf(venn).view, "venn");
  assert.equal(factsOf(venn).view, undefined);
});

// --- The questions and the answer ---

test("each question's answer: missing (the counts), probability (of the table), given (within the whole); ? until reveal", () => {
  const given = { rows: [{ label: "Boys", first: 8, second: 7, given: true }, { label: "Girls", first: 9, second: 6 }], columns: [{ label: "Cats", event: true }, { label: "Dogs" }] };
  const probability = call({ question: "probability", ...given });
  assert.equal(factsOf(probability).probability!.text, "17/30 ≈ 0.567 ≈ 56.7%", "probability is of the whole table: the given mark is outlined, not used");
  assert.ok(reasons(probability).includes("probability is of the whole table: the given marks are outlined, not used in the answer"));
  const conditional = call({ question: "given", ...given });
  assert.equal(factsOf(conditional).probability!.text, "8/15 ≈ 0.533 ≈ 53.3%");
  assert.equal(factsOf(conditional).whole_count!.text, "15");
  assert.equal(factsOf(conditional).event!.text, "17");
  assert.equal(answerText(conditional), "P = 8/15 ≈ 0.533 ≈ 53.3%");
  const hidden = call({ question: "given", ...given, reveal: false });
  assert.equal(answerText(hidden), "P = ?");
  assert.equal(pictureOf(hidden).answer.hidden, true);
  assert.equal(JSON.stringify(componentCardFacts(hidden)), JSON.stringify(componentCardFacts(conditional)), "facts never read reveal");
  // Several given categories: their union is the whole (Boys or Cats: 8 + 7 + 9).
  const union = call({ question: "given", rows: [{ label: "Boys", first: 8, second: 7, given: true }, { label: "Girls", first: 9, second: 6 }], columns: [{ label: "Cats", given: true }, { label: "Dogs", event: true }] });
  assert.equal(factsOf(union).whole_count!.text, "24");
  assert.equal(factsOf(union).probability!.text, "7/24 ≈ 0.292 ≈ 29.2%");
  // missing: the worked-out counts are ? until reveal (drawn as the answer's ?); a count nothing fixes is ? either way.
  const missing = { question: "missing", ...PETS([{ label: "Boys", first: 8, total: 15 }, { label: "Girls" }]) };
  const shown = call(missing), kept = call({ ...missing, reveal: false });
  assert.equal(pictureOf(shown).cells[0]![1]!.text, "7");
  assert.deepEqual(pictureOf(kept).cells[0]![1], { text: "?", state: "worked", hidden: true });
  assert.deepEqual(pictureOf(kept).cells[1]![0], { text: "?", state: "unknown", hidden: false });
  assert.deepEqual(pictureOf(kept).cells[0]![0], { text: "8", state: "given", hidden: false }, "a given count is never kept back");
  assert.equal(answerText(kept), TWO_WAY_WORDS.countsHidden);
  assert.equal(answerText(call({ question: "missing", ...PETS(FULL) })), TWO_WAY_WORDS.countsDone);
  // probability and given never hide the table's own counts: only the share.
  assert.equal(pictureOf(call({ question: "probability", ...PETS([{ label: "Boys", first: 8, total: 15, event: true }, { label: "Girls", first: 9, second: 6 }]), reveal: false })).cells[0]![1]!.text, "7");
});

test("the share's count from the totals when cells are not known; not written when the counts do not fix it", () => {
  // P(Boys) from the Boys total and the table's total, with no cell given.
  const card = call({ question: "probability", ...PETS([{ label: "Boys", total: 15, event: true }, { label: "Girls" }]), total: 30 });
  assert.equal(factsOf(card).probability!.text, "15/30 = 1/2 = 0.5 = 50%");
  assert.ok(factsOf(card).not_enough, "the cells are still ?");
  // P(not Cats) from the Cats total alone.
  const not = call({ question: "probability", rows: [{ label: "Boys" }, { label: "Girls" }], columns: [{ label: "Cats", total: 12, event: true }, { label: "Dogs" }], total: 30, not: true });
  assert.equal(factsOf(not).probability!.text, "18/30 = 3/5 = 0.6 = 60%");
  // Boys and Cats with no cell known: a new call is refused (counts are hidden: no later set can add them).
  const underdetermined = { question: "probability", join: "and", rows: [{ label: "Boys", total: 15, event: true }, { label: "Girls" }], columns: [{ label: "Cats", total: 12, event: true }, { label: "Dogs" }], total: 30 };
  assert.throws(() => call(underdetermined), /content\/args: question is probability and the counts given do not work out the answer \(unknown: Boys, Cats; .*\): the counts are written in rows and columns when the table is created.*reveal: false/);
  // Played back from recorded events: drawn, the share not written.
  const unknown = recorded(underdetermined);
  assert.equal(pictureOf(unknown).answer.kind, "unknown");
  assert.equal(factsOf(unknown).probability!.value, null);
  assert.match(factsOf(unknown).probability!.meaning, /not enough counts/);
  assert.ok(reasons(unknown).includes("not enough counts to work out the share"));
  assert.equal(answerText(unknown), TWO_WAY_WORDS.unknown);
});

test("a new probability or given table gives the counts that work out its answer; missing is never asked", () => {
  // TW04 r1's shape (round 2's paid check): both marks and the total, no other count.
  const bare = { question: "probability", join: "or", rows: [{ label: "Piano", event: true }, { label: "No Piano" }], columns: [{ label: "Violin", event: true }, { label: "No Violin" }], total: 45, reveal: false };
  assert.throws(() => call(bare), /question is probability and the counts given do not work out the answer \(unknown: .*Piano, Violin.*\)/);
  assert.throws(() => call({ ...bare, question: "given", rows: [{ label: "Piano", given: true }, { label: "No Piano" }] }), /question is given and the counts given do not work out the answer/);
  assert.equal(pictureOf(recorded(bare)).answer.kind, "unknown");
  // Enough counts for the answer (the cells still partly ?): accepted.
  assert.equal(factsOf(call({ ...bare, rows: [{ label: "Piano", first: 8, total: 24, event: true }, { label: "No Piano" }], columns: [{ label: "Violin", total: 17, event: true }, { label: "No Violin" }] })).probability!.text, "33/45 = 11/15 ≈ 0.733 ≈ 73.3%");
  // A missing question with no counts but the total: accepted (the counts are what it asks).
  assert.equal(pictureOf(call({ question: "missing", rows: [{ label: "Piano" }, { label: "No Piano" }], columns: [{ label: "Violin" }, { label: "No Violin" }], total: 45 })).answer.kind, "counts");
});

test("the share's writing: counts, lowest terms, decimal and percent, = when exact and ≈ when rounded", () => {
  assert.equal(twoWayShareText(12, 30), "12/30 = 2/5 = 0.4 = 40%");
  assert.equal(twoWayShareText(1, 3), "1/3 ≈ 0.333 ≈ 33.3%");
  assert.equal(twoWayShareText(2, 3), "2/3 ≈ 0.667 ≈ 66.7%");
  assert.equal(twoWayShareText(1, 8), "1/8 = 0.125 = 12.5%");
  assert.equal(twoWayShareText(1, 16), "1/16 ≈ 0.063 ≈ 6.3%");
  assert.equal(twoWayShareText(0, 12), "0/12 = 0 = 0%");
  assert.equal(twoWayShareText(30, 30), "30/30 = 1 = 100%");
  assert.equal(twoWayShareText(1500, 100000), "1,500/100,000 = 3/200 = 0.015 = 1.5%");
});

// --- Controls ---

test("limits: whole is a choice, greyed (never hidden) when no category is given; reveal a switch; nothing else", () => {
  const plain = recorded({ question: "probability", ...PETS(FULL) });
  assert.deepEqual(parameterLimits(TWO_WAY_COMPONENT, plain, "whole"), { type: "choice", choices: ["table", "given"], disabled: true });
  assert.deepEqual(parameterLimits(TWO_WAY_COMPONENT, plain, "reveal"), { type: "boolean" });
  const given = call({ question: "given", rows: [{ ...FULL[0]!, given: true }, FULL[1]!], columns: [{ label: "Cats", event: true }, { label: "Dogs" }] });
  assert.deepEqual(parameterLimits(TWO_WAY_COMPONENT, given, "whole"), { type: "choice", choices: ["table", "given"] });
  // A given mark under missing or probability still lets the learner choose the whole (it is outlined).
  const marked = call({ question: "missing", rows: [{ ...FULL[0]!, given: true }, FULL[1]!], columns: [{ label: "Cats" }, { label: "Dogs" }] });
  assert.equal(parameterLimits(TWO_WAY_COMPONENT, marked, "whole")!.disabled, undefined);
  assert.ok(reasons(marked).includes("missing asks for counts: the event and given marks are not used"));
  assert.equal(TWO_WAY_COMPONENT.labels!.whole, "整体");
  assert.equal(TWO_WAY_COMPONENT.labels!.reveal, "写出答案");
});

test("the learner's whole: given greys every count outside the given rows and columns, table greys nothing; the share follows it", () => {
  const card = call({ question: "given", rows: [{ ...FULL[0]!, given: true }, FULL[1]!], columns: [{ label: "Cats", event: true }, { label: "Dogs" }] });
  // Unset, the whole is the question's own: given, the Boys row; the share is the question's answer.
  assert.equal(componentParameterValue(card, "whole"), "given");
  assert.equal(pictureOf(card).grey, true, "unset on given: the given whole");
  const svg = drawn(card);
  const places = withClass(svg, "two-way-out").filter((node) => node.tagName === "rect").map((node) => node.getAttribute("data-place")).sort();
  // The Boys row (its two cells and its total) stays; the Girls row and the totals' row are greyed.
  assert.deepEqual(places, ["1:0", "1:1", "1:2", "2:0", "2:1", "2:2"]);
  assert.equal(answerText(card), `P = ${factsOf(card).probability!.text}`, "the question's whole: the question's answer");
  // The table as the whole (owner 2026-12-13): nothing greyed, and the share written is the event of the whole table.
  const table = applyLearnerSet(TWO_WAY_COMPONENT, card, "whole", "table", failing);
  assert.equal(pictureOf(table).grey, false);
  assert.equal(withClass(drawn(table), "two-way-out").length, 0);
  assert.notEqual(answerText(table), answerText(card));
  const back = applyLearnerSet(TWO_WAY_COMPONENT, table, "whole", "given", failing);
  assert.equal(answerText(back), answerText(card));
  // The facts stay the question's answer whichever whole the learner looks at.
  assert.deepEqual(factsOf(table).probability, factsOf(card).probability);
  // probability with a given mark: unset is the table; given writes the share within the given row.
  const marked = call({ question: "probability", rows: [{ ...FULL[0]!, given: true }, FULL[1]!], columns: [{ label: "Cats", event: true }, { label: "Dogs" }] });
  assert.equal(componentParameterValue(marked, "whole"), "table");
  assert.equal(pictureOf(marked).grey, false);
  const within = applyLearnerSet(TWO_WAY_COMPONENT, marked, "whole", "given", failing);
  assert.equal(answerText(within), answerText(card));
  // No given mark: the learner's given changes nothing.
  const plain = recorded({ question: "probability", ...PETS(FULL) });
  assert.equal(pictureOf(applyLearnerSet(TWO_WAY_COMPONENT, plain, "whole", "given", failing)).grey, false);
});

test("the card's size comes from the lesson only: every control at every value, over every shape of table", () => {
  let count = 0;
  const shapes: JsonObject[] = [
    { question: "missing", ...PETS([{ label: "Boys", first: 8, total: 15 }, { label: "Girls", second: 6 }]), total: 30 },
    { question: "probability", ...PETS([{ ...FULL[0]!, event: true }, FULL[1]!]), view: "venn" },
    { question: "given", rows: [{ ...FULL[0]!, given: true }, FULL[1]!], columns: [{ label: "Cats", event: true }, { label: "Dogs" }] },
    { question: "given", rows: [{ ...FULL[0]!, given: true }, FULL[1]!], columns: [{ label: "Cats", event: true }, { label: "Dogs", given: true }], view: "venn", reveal: false },
    { question: "given", rows: [{ label: "A", first: 1, second: 2, third: 3, given: true }, { label: "B", first: 4, second: 5, third: 6 }, { label: "C", first: 7, second: 8, third: 9 }], columns: [{ label: "X", event: true }, { label: "Y" }, { label: "Z", given: true }] },
    { question: "missing", rows: [{ label: "A", first: 1 }, { label: "B" }, { label: "C" }], columns: [{ label: "X" }, { label: "Y" }], view: "venn" },
  ];
  const heights = new Set<string>();
  for (const [index, args] of shapes.entries()) {
    const card = call(args);
    heights.add(sizeOf(card));
    count += sweep(card, `shape ${index}`);
  }
  assert.ok(count >= 30, `${count} states`);
  assert.ok(heights.size >= 3, "a 2-row table, a 3-row table and the venn are different sizes, each fixed");
  // The size follows rows, view and whether the question names an event (§20: probability and given keep the event row):
  // never the counts, the marks or the words.
  // Played back (§20): some shapes measured here give too few counts for a new call's answer; the size is the same.
  const size = (args: JsonObject) => sizeOf(recorded(args));
  assert.equal(sizeOf(recorded({ question: "probability", ...PETS(FULL) })), size({ question: "given", rows: [{ label: "A", total: 100000, given: true }, { label: "B" }], columns: [{ label: "X", event: true }, { label: "Y" }, { label: "Z" }] }));
  const long = "W".repeat(24);
  const three = (label: (k: number) => string, more: JsonObject = {}) => size({ question: "probability", rows: [0, 1, 2].map((k) => ({ label: label(k), first: k, event: k < 2 })), columns: [0, 1, 2].map((k) => ({ label: label(k + 3), event: k > 0 })), join: "and", ...more });
  assert.equal(three((k) => `${long.slice(1)}${k}`, { join: "or", not: true }), three((k) => String(k)), "the words (long labels, or, not) never change the height");
  assert.equal(Number(size({ question: "missing", ...PETS(FULL) }).split("×")[1]) + EVENT_ROW.height, Number(sizeOf(recorded({ question: "probability", ...PETS(FULL) })).split("×")[1]));
});

// --- Facts ---

test("the facts are the card's own writing of the lesson's values", () => {
  const card = call({ question: "given", rows: [{ ...FULL[0]!, given: true }, FULL[1]!], columns: [{ label: "Cats", event: true }, { label: "Dogs" }] });
  const facts = factsOf(card);
  assert.deepEqual(Object.keys(facts), ["table", "worked", "event", "event_in_words", "whole_count", "probability"]);
  assert.equal(facts.event_in_words!.text, "Cats");
  assert.equal(facts.table!.text, "Boys: Cats 8, Dogs 7, total 15; Girls: Cats 9, Dogs 6, total 15; column totals: Cats 17, Dogs 13; table total 30");
  assert.equal(facts.probability!.text, twoWayAnswerText(pictureOf(card), fill).replace(/^P = /u, ""), "the fact is what the card writes");
  assert.equal(facts.probability!.value, 8 / 15);
  assert.equal(facts.whole_count!.meaning, "the whole: Boys");
  for (const fact of componentCardFacts(card)) {
    assert.ok(fact.meaning.trim(), fact.name);
    if (fact.value === null) assert.equal(fact.text, "", fact.name);
    else if (typeof fact.value === "string") assert.equal(fact.text, fact.value, fact.name);
    else assert.ok(fact.text.length > 0, fact.name);
  }
  // Counts over a thousand are written with commas, on the card and in the facts.
  const big = call({ question: "missing", ...PETS([{ label: "Boys", first: 1500, second: 98500 }, { label: "Girls", first: 0, second: 0 }]) });
  assert.equal(texts(big).rows[0], "100,000");
  assert.match(factsOf(big).table!.text, /total 100,000/);
});

// --- Drawing ---

test("the table drawn: given counts plain, worked-out ones in their own style, ? kept back; event highlighted; whole outlined", () => {
  const card = call({ question: "missing", ...PETS([{ label: "Boys", first: 8, total: 15 }, { label: "Girls" }]), reveal: false });
  const svg = drawn(card);
  const counts = withClass(svg, "two-way-count").filter((node) => node.getAttribute("data-state"));
  const byState = (state: string) => counts.filter((node) => node.getAttribute("data-state") === state).map((node) => node.textContent);
  assert.deepEqual(byState("given"), ["8", "15"]);
  assert.deepEqual(byState("hidden"), ["?"]);
  assert.equal(byState("unknown").length, 6);
  assert.ok(withClass(svg, "two-way-hidden").length === 1 && withClass(svg, "two-way-unknown").length === 6, "the answer's ? and the unknown ? are drawn differently");
  const revealed = drawn(call({ question: "missing", ...PETS([{ label: "Boys", first: 8, total: 15 }, { label: "Girls" }]) }));
  assert.deepEqual(withClass(revealed, "two-way-worked").filter((node) => node.getAttribute("data-state")).map((node) => node.textContent), ["7"]);
  // The headers and the totals' names (the board's language writes Total).
  assert.deepEqual(withClass(revealed, "two-way-head").map((node) => node.textContent), ["Cats", "Dogs", TWO_WAY_WORDS.total]);
  assert.deepEqual(withClass(revealed, "two-way-label").map((node) => node.textContent), ["Boys", "Girls", TWO_WAY_WORDS.total]);
  // The event's cells highlighted; the given whole's outline.
  const event = drawn(call({ question: "given", rows: [{ ...FULL[0]!, given: true }, FULL[1]!], columns: [{ label: "Cats", event: true }, { label: "Dogs" }] }));
  assert.deepEqual(withClass(event, "two-way-event").map((node) => node.getAttribute("data-place")), ["0:0", "1:0"]);
  const outline = withClass(event, "two-way-whole");
  assert.equal(outline.length, 1);
  // The Boys row with its total: a rectangle's four sides of edges (3 places across, 1 down: 3 + 3 + 1 + 1).
  assert.equal(outline[0]!.getAttribute("d")!.match(/M/g)!.length, 8);
  assert.equal(withClass(svg, "two-way-whole").length, 0, "no given mark: no outline");
  // The answer's row and the legend.
  assert.equal(withClass(svg, "two-way-answer")[0]!.textContent, TWO_WAY_WORDS.countsHidden);
  assert.deepEqual(withClass(svg, "two-way-legend-text").map((node) => node.textContent), [TWO_WAY_WORDS.given, TWO_WAY_WORDS.worked]);
});

test("the outline is the edges taken once: a row with a column is a cross, a lens's sides are inside two regions", () => {
  assert.deepEqual(twoWayOutlineEdges([["a", "b"], ["b", "c"]]), ["a", "c"]);
  // In the venn: both circles' regions together are bounded by the outer arcs only.
  assert.deepEqual(twoWayOutlineEdges([TWO_WAY_REGION_EDGES.both, TWO_WAY_REGION_EDGES.left, TWO_WAY_REGION_EDGES.right]).sort(), ["left_outer", "right_outer"]);
  // The left circle is its two arcs; everything outside it is the rectangle and the left circle.
  assert.deepEqual(twoWayOutlineEdges([TWO_WAY_REGION_EDGES.both, TWO_WAY_REGION_EDGES.left]).sort(), ["left_inner", "left_outer"]);
  assert.deepEqual(twoWayOutlineEdges([TWO_WAY_REGION_EDGES.right, TWO_WAY_REGION_EDGES.outside]).sort(), ["box", "left_inner", "left_outer"]);
  assert.deepEqual(TWO_WAY_REGIONS, [["both", "left"], ["right", "outside"]]);
});

test("the venn view: two circles in a rectangle, the four cells as the four regions; event, whole and grey on regions", () => {
  const card = call({ question: "given", rows: [{ label: "Boys", first: 8, second: 7, given: true }, { label: "Girls", first: 9, second: 6 }], columns: [{ label: "Cats", event: true }, { label: "Dogs" }], view: "venn" });
  const svg = drawn(card);
  assert.equal(withClass(svg, "two-way-circle").length, 2);
  assert.equal(withClass(svg, "two-way-box").length, 1);
  const regions = withClass(svg, "two-way-region");
  assert.deepEqual(regions.map((node) => node.getAttribute("data-region")), ["both", "left", "right", "outside"]);
  assert.deepEqual(withClass(svg, "two-way-event").map((node) => node.getAttribute("data-region")), ["both", "right"], "the Cats column: inside the right circle");
  const counts = withClass(svg, "two-way-count").filter((node) => node.getAttribute("data-state")).map((node) => node.textContent);
  assert.deepEqual(counts, ["8", "7", "9", "6"]);
  assert.deepEqual(withClass(svg, "two-way-name").map((node) => node.textContent), ["Boys (15)", "Cats (17)", fill(TWO_WAY_WORDS.totalOf, { n: "30" }), "Girls (15) · Dogs (13)"]);
  // The whole (Boys: the left circle) outlined by its two arcs.
  assert.equal(withClass(svg, "two-way-whole")[0]!.getAttribute("d")!.match(/M/g)!.length, 2);
  const greyed = drawn(applyLearnerSet(TWO_WAY_COMPONENT, card, "whole", "given", failing));
  assert.deepEqual(withClass(greyed, "two-way-out").filter((node) => node.tagName === "path").map((node) => node.getAttribute("data-region")), ["right", "outside"]);
  // missing in the venn: the worked-out regions ? until reveal.
  const missing = drawn(call({ question: "missing", rows: [{ label: "Boys", first: 8, total: 15 }, { label: "Girls", second: 6 }], columns: [{ label: "Cats" }, { label: "Dogs" }], total: 30, view: "venn", reveal: false }));
  assert.deepEqual(withClass(missing, "two-way-count").filter((node) => node.getAttribute("data-state")).map((node) => node.textContent), ["8", "?", "?", "6"]);
});

test("words fit: 24-character labels and six-digit counts in three columns stay in their places", () => {
  const long = "A".repeat(12) + "B".repeat(12);
  const card = call({ question: "missing", rows: [{ label: long, first: 100000, second: 100000, third: 100000 }, { label: "长".repeat(24), first: 99999 }, { label: long }], columns: [{ label: long }, { label: "宽".repeat(24) }, { label: long }] });
  const plan = planOf(card);
  const svg = drawn(card);
  for (const node of svg.all().filter((each) => each.tagName === "text" && each.textContent)) {
    const width = twoWayTextWidth(node.textContent, node.number("font-size"));
    const anchor = node.getAttribute("text-anchor");
    const left = anchor === "start" ? node.number("x") : anchor === "end" ? node.number("x") - width : node.number("x") - width / 2;
    assert.ok(left >= -0.5 && left + width <= plan.width + 0.5, `${node.textContent} inside the card`);
    const y = node.number("y"), size = node.number("font-size");
    if (node.classes().includes("two-way-head")) {
      const at = plan.xs!.findIndex((edge, index) => index > 0 && edge > node.number("x")) - 1;
      assert.ok(left >= plan.xs![at]! && left + width <= plan.xs![at + 1]!, `${node.textContent}: within its column`);
      assert.ok(y - size / 2 >= plan.ys![0]! && y + size / 2 <= plan.ys![1]!, `${node.textContent}: within the header row`);
    }
    if (node.classes().includes("two-way-label")) {
      assert.ok(left >= plan.xs![0]! && left + width <= plan.xs![1]!, `${node.textContent}: within the names' column`);
      const at = plan.ys!.findIndex((edge) => edge > y) - 1;
      assert.ok(y - size / 2 >= plan.ys![at]! && y + size / 2 <= plan.ys![at + 1]!, `${node.textContent}: within its row`);
    }
    if (node.classes().includes("two-way-count") && node.getAttribute("data-state")) {
      const column = (plan.xs![3]! - plan.xs![2]!);
      assert.ok(width <= column, `${node.textContent}: within its column (${width} ≤ ${column})`);
    }
  }
  assert.equal(pictureOf(card).row_totals[0]!.text, "300,000");
  // The venn's names with their totals: within their half of the rectangle.
  const venn = call({ question: "missing", rows: [{ label: "长".repeat(24), first: 100000, second: 100000 }, { label: long }], columns: [{ label: long, total: 100000 }, { label: "宽".repeat(24) }], view: "venn" });
  const vennPlan = planOf(venn).venn!;
  for (const node of withClass(drawn(venn), "two-way-name")) {
    const width = twoWayTextWidth(node.textContent, node.number("font-size"));
    const anchor = node.getAttribute("text-anchor");
    const left = anchor === "start" ? node.number("x") : anchor === "end" ? node.number("x") - width : node.number("x") - width / 2;
    const under = node.number("y") > vennPlan.box.y + vennPlan.box.height;
    if (under) assert.ok(left >= 0 && left + width <= TWO_WAY_WIDTH, `${node.textContent}: the totals' line inside the card`);
    else assert.ok(left >= vennPlan.box.x - 0.5 && left + width <= vennPlan.box.x + vennPlan.box.width + 0.5, `${node.textContent} inside the rectangle`);
    if (!under && anchor !== "middle" && !node.classes().includes("two-way-given") && !node.classes().includes("two-way-worked") && !node.classes().includes("two-way-unknown")) {
      assert.ok(width <= vennPlan.names.width + 0.5, `${node.textContent}: within its half`);
      assert.ok(node.number("y") - node.number("font-size") / 2 >= vennPlan.box.y, `${node.textContent}: below the rectangle's top`);
    }
  }
});

test("only empty required content is refused: fewer than two rows or columns", () => {
  assert.throws(() => call({ question: "missing", rows: [{ label: "Boys" }], columns: [{ label: "Cats" }, { label: "Dogs" }] }));
  assert.throws(() => call({ question: "missing", rows: [{ label: "Boys" }, { label: "Girls" }], columns: [{ label: "Cats" }] }));
  // Nothing given at all: drawn, every count ?.
  const card = call({ question: "missing", ...PETS([{ label: "Boys" }, { label: "Girls" }]) });
  assert.ok(texts(card).cells.flat().every((text) => text === "?"));
  // An empty title is read as left out (core's rule).
  assert.equal(pictureOf(call({ question: "missing", ...PETS(FULL), title: "  " })).label, undefined);
  assert.equal(pictureOf(call({ question: "missing", ...PETS(FULL), title: "Pets" })).label, "Pets");
});
