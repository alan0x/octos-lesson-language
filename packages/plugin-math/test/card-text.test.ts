// Track B (2026-12-14): long and wide-glyph labels fit their boxes and never overlap, read from the drawn words with the
// board font's measured widths (card-text.ts); ordinary labels keep their full size.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { callComponent, type ComponentCardState, type JsonObject } from "../../core/src/index.js";
import { planCounters, renderCounters, type CountersPicture } from "../src/index.js";
import { CARD_LINE_PITCH, cardTextWidth } from "../src/card-text.js";

const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const SS = "math/sample_space@1", TW = "math/two_way@1";
const call = (component: string, args: JsonObject) => callComponent({ component, args }, "content", failing);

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

/** The tallest text box measured, in ems (getBoundingClientRect, 1.214 at 14). */
const BOX_HEIGHT = 1.214;
interface Written { text: string; left: number; right: number; top: number; bottom: number; size: number; classes: string[] }
/** Every word the card writes, as the box the board font gives it (the text's y is its middle). */
function written(card: ComponentCardState): Written[] {
  return drawn(card).all().filter((node) => node.tagName === "text" && node.textContent.trim()).map((node) => {
    const size = Number(node.getAttribute("font-size")), x = Number(node.getAttribute("x")), y = Number(node.getAttribute("y"));
    const width = cardTextWidth(node.textContent, size), anchor = node.getAttribute("text-anchor");
    const left = anchor === "start" ? x : anchor === "end" ? x - width : x - width / 2;
    return { text: node.textContent, left, right: left + width, top: y - (BOX_HEIGHT * size) / 2, bottom: y + (BOX_HEIGHT * size) / 2, size, classes: node.classes() };
  });
}
/** Pairs of words whose boxes cross by more than half a unit both ways. */
function crossing(words: Written[]): string[] {
  const out: string[] = [];
  words.forEach((a, i) => words.slice(i + 1).forEach((b) => {
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5) out.push(`${a.text}|${b.text}`);
  }));
  return out;
}

const W = (last: string) => "W".repeat(23) + last;
const HAN = (last: string) => "红".repeat(23) + last;
const LONG: Record<string, [string, JsonObject]> = {
  // The browser check's long cases (handoff join-followup prob-check/make.mjs): 24 characters, W the widest glyph.
  "grid 4×4": [SS, { question: "probability", join: "and", not: true, first: ["A", "B", "C", "D"].map((x, i) => ({ label: W(x), ...(i < 3 ? { event: true } : {}) })), second: ["E", "F", "G", "H"].map((x, i) => ({ label: W(x), ...(i > 0 ? { event: true } : {}) })) }],
  "grid 2×2": [SS, { question: "probability", join: "or", first: [{ label: W("A"), event: true }, { label: W("B") }], second: [{ label: W("C"), event: true }, { label: W("D") }] }],
  "grid 2×2, Chinese": [SS, { question: "probability", join: "or", first: [{ label: HAN("A"), event: true }, { label: HAN("B") }], second: [{ label: HAN("C"), event: true }, { label: HAN("D") }] }],
  "tree 3×3×3": [SS, { question: "probability", view: "tree", join: "or", first: ["A", "B", "C"].map((x, i) => ({ label: W(x), ...(i < 2 ? { event: true } : {}) })), second: ["D", "E", "F"].map((x, i) => ({ label: W(x), ...(i > 0 ? { event: true } : {}) })), third: ["G", "H", "I"].map((x, i) => ({ label: W(x), ...(i !== 1 ? { event: true } : {}) })) }],
  "tree 2×2×2": [SS, { question: "probability", view: "tree", join: "and", first: [{ label: W("A"), event: true }, { label: W("B") }], second: [{ label: W("C"), event: true }, { label: W("D") }], third: [{ label: W("E"), event: true }, { label: W("F") }] }],
  "table 3×3": [TW, { question: "probability", join: "or", not: true, rows: ["A", "B", "C"].map((x, i) => ({ label: W(x), first: i + 1, second: i + 2, third: i + 3, ...(i < 2 ? { event: true } : {}) })), columns: ["D", "E", "F"].map((x, i) => ({ label: W(x), ...(i > 0 ? { event: true } : {}) })) }],
  "table 2×2": [TW, { question: "probability", join: "or", not: true, rows: [{ label: W("A"), first: 3, second: 4, event: true }, { label: W("B"), first: 5, second: 6 }], columns: [{ label: W("C"), event: true }, { label: W("D") }] }],
  "table 2×2, Chinese": [TW, { question: "probability", join: "or", rows: [{ label: HAN("A"), first: 3, second: 4, event: true }, { label: HAN("B"), first: 5, second: 6 }], columns: [{ label: HAN("C"), event: true }, { label: HAN("D") }] }],
};

test("every measured glyph at every measured size is within its width (fixtures/card-text/widths.json)", () => {
  const { widths } = JSON.parse(readFileSync(resolve(process.cwd(), "fixtures/card-text/widths.json"), "utf8")) as { widths: Record<string, number> };
  const under = Object.entries(widths).flatMap(([key, em]) => {
    const at = key.lastIndexOf("@"), char = key.slice(0, at), size = Number(key.slice(at + 1));
    // A space measured between two letters: the width it adds.
    const estimate = char === " " ? cardTextWidth("a a", size) - cardTextWidth("aa", size) : cardTextWidth(char, size);
    return estimate + 1e-9 >= em * size ? [] : [`${key}: ${(estimate / size).toFixed(3)} < ${em}`];
  });
  assert.deepEqual(under, []);
  assert.ok(Object.keys(widths).length > 900, "every glyph at nine sizes");
  assert.ok(CARD_LINE_PITCH >= BOX_HEIGHT, "stacked lines' boxes never cross");
});

test("long and wide-glyph labels: every word inside the card, no two words crossing", () => {
  for (const [name, [component, args]] of Object.entries(LONG)) {
    const card = call(component, args);
    const plan = planCounters(card.derived as unknown as CountersPicture) as { width: number; height: number };
    const words = written(card);
    for (const word of words) assert.ok(word.left >= -0.5 && word.right <= plan.width + 0.5, `${name}: ${word.text} inside the card (${word.left.toFixed(1)}..${word.right.toFixed(1)} of ${plan.width})`);
    assert.deepEqual(crossing(words), [], name);
    // Shortened only below the least size, the whole name kept: every long label is still written in part.
    assert.ok(words.some((word) => /^W|^红/u.test(word.text)), `${name}: the labels written`);
  }
});

test("ordinary labels keep their full size", () => {
  const grid = written(call(SS, { question: "probability", join: "or", first: [{ label: "red", event: true }, { label: "white" }], second: [{ label: "red", event: true }, { label: "yellow" }, { label: "green" }] }));
  assert.deepEqual([...new Set(grid.filter((word) => word.classes.includes("sample-space-head-text")).map((word) => word.size))], [15]);
  assert.deepEqual([...new Set(grid.filter((word) => word.classes.includes("sample-space-cell-text")).map((word) => word.size))], [14]);
  const table = written(call(TW, { question: "probability", join: "and", rows: [{ label: "Boys", first: 8, second: 7, event: true }, { label: "Girls", first: 9, second: 6 }], columns: [{ label: "Cats", event: true }, { label: "Dogs" }] }));
  assert.deepEqual([...new Set(table.filter((word) => word.classes.includes("two-way-head") || word.classes.includes("two-way-label")).map((word) => word.size))], [16]);
  assert.deepEqual(crossing(table), []);
});

test("numbers are never split across lines or shortened: the densest grid, tree and table of numbers", () => {
  const nums = (n: number, at: (i: number) => JsonObject = () => ({})) => Array.from({ length: n }, (_, i) => ({ label: String(i + 1), ...at(i) }));
  const bag = (n: number) => Array.from({ length: n }, (_, i) => ({ label: ["red", "blue", "green", "yellow", "white", "black", "pink", "grey", "gold", "teal", "navy", "plum"][i]!, count: 20 - i, ...(i < 2 ? { event: true } : {}) }));
  const dense: Array<[string, JsonObject]> = [
    [SS, { question: "probability", combine: "product", number: 36, first: nums(12, (i) => ({ number: (i + 1) * 83 })), second: nums(12, (i) => ({ number: (i + 1) * 79 })) }],
    [SS, { question: "probability", combine: "sum", number: 13, first: nums(12, (i) => ({ number: i + 1 })), second: nums(12, (i) => ({ number: i + 1 })) }],
    [SS, { question: "probability", join: "or", replace: false, first: bag(12), second: bag(12) }],
    [SS, { question: "probability", join: "or", replace: false, view: "tree", first: bag(6), second: bag(6) }],
    // The number limits (±1000): products of 7 and 8 characters, written whole below the least size for words.
    [SS, { question: "probability", combine: "product", number: 1000, first: nums(12, (i) => ({ number: 1000 - i })), second: nums(12, (i) => ({ number: 1000 - i })) }],
    [SS, { question: "probability", combine: "product", number: -1000, first: nums(12, (i) => ({ number: -1000 + i })), second: nums(12, (i) => ({ number: 1000 - i })) }],
    // Decimal and negative labels, heads and nodes narrow enough to be written in two lines.
    [SS, { question: "probability", join: "and", first: nums(12, (i) => ({ label: `${(i + 1) * 1012.5}`, ...(i < 3 ? { event: true } : {}) })), second: nums(12, (i) => ({ label: `-${i + 1}.375` })) }],
    [SS, { question: "probability", join: "and", view: "tree", first: nums(6, (i) => ({ label: `${(i + 1) * 1012.5}`, ...(i < 3 ? { event: true } : {}) })), second: nums(6, (i) => ({ label: `-${i + 1}.375` })) }],
    [TW, { question: "probability", join: "or", rows: [{ label: "Year 7", first: 99999, second: 88888, third: 77777, event: true }, { label: "Year 8", first: 66666, second: 55555, third: 44444 }, { label: "Year 9", first: 33333, second: 22222, third: 11111 }], columns: [{ label: "Walk", event: true }, { label: "Bus" }, { label: "Car" }] }],
  ];
  for (const [component, args] of dense) {
    const words = written(call(component, args));
    const plan = planCounters(call(component, args).derived as unknown as CountersPicture) as { width: number };
    for (const word of words) {
      assert.ok(!/\d…$/u.test(word.text), `${word.text}: a number is never shortened`);
      assert.ok(word.left >= -0.5 && word.right <= plan.width + 0.5, `${word.text} inside the card`);
    }
    // Every number written whole, on one line: each product, and each decimal or negative label.
    const texts = new Set(words.map((word) => word.text.replace(/−/gu, "-")));
    const rows = (key: string) => (args[key] as JsonObject[] | undefined) ?? [];
    const whole = args.combine === "product"
      ? rows("first").flatMap((a) => rows("second").map((b) => String(Number(a.number) * Number(b.number))))
      : rows("first").concat(rows("second")).map((row) => String(row.label)).filter((label) => /\./u.test(label));
    for (const value of whole) assert.ok(texts.has(value) || [...texts].some((text) => text.split(/[ ,×]+/u).includes(value)), `${value} written whole`);
    assert.deepEqual(crossing(words), [], JSON.stringify(args).slice(0, 60));
  }
});

test("a grid writes its cells' probabilities in every cell or in none, each whole", () => {
  const names = ["red", "blue", "green", "yellow", "white", "black", "pink", "grey", "gold", "teal", "navy", "plum"];
  for (const replace of [false, true]) for (let n = 2; n <= 12; n++) {
    const bag = names.slice(0, n).map((label, i) => ({ label, count: replace ? 7 + i : 3 + i, ...(i === 0 ? { event: true } : {}) }));
    const words = written(call(SS, { question: "probability", join: "and", replace, first: bag, second: bag }));
    const p = words.filter((word) => word.classes.includes("sample-space-cell-p"));
    assert.ok(p.length === 0 || p.length === n * n, `${n}×${n} replace ${replace}: ${p.length} of ${n * n}`);
    assert.ok(p.every((word) => !word.text.endsWith("…") && word.size >= 7), `${n}×${n}: whole, at 7 or more`);
    if (n <= 8) assert.equal(p.length, n * n, `${n}×${n}: written`);
  }
});

test("long labels of digits: shortened like words when too wide even at 5, never crossing", () => {
  const digits = (n: number, last: string) => Array.from({ length: n }, (_, i) => ({ label: "9".repeat(23) + String.fromCharCode(65 + i) + last, ...(i === 0 ? { event: true } : {}) }));
  const pure = (n: number) => Array.from({ length: n }, (_, i) => ({ label: `${"9".repeat(20)}${1000 + i}`, ...(i === 0 ? { event: true } : {}) }));
  const cases: JsonObject[] = [
    { question: "probability", join: "and", first: pure(2), second: pure(2) },
    { question: "probability", join: "and", first: pure(4), second: pure(4) },
    { question: "probability", join: "and", first: pure(12), second: pure(12) },
    { question: "probability", join: "and", view: "tree", first: pure(3), second: pure(3), third: pure(3) },
    { question: "probability", join: "and", first: digits(2, ""), second: digits(2, "") },
    { question: "probability", join: "and", first: Array.from({ length: 4 }, (_, i) => ({ label: `1,000,000,00${i}`, ...(i === 0 ? { event: true } : {}) })), second: Array.from({ length: 4 }, (_, i) => ({ label: `2024.12.1${i}` })) },
  ];
  for (const args of cases) {
    const words = written(call(SS, args));
    const plan = planCounters(call(SS, args).derived as unknown as CountersPicture) as { width: number };
    for (const word of words) assert.ok(word.left >= -0.5 && word.right <= plan.width + 0.5, `${word.text} inside the card`);
    assert.deepEqual(crossing(words), [], JSON.stringify(args).slice(0, 80));
  }
});
