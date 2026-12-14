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
