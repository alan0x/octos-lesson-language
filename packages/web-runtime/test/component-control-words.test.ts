/**
 * Every word a first-party component's controls can show, in every UI language (owner, 2026-12-07: a component's
 * control text is its own, supplied by OLL): the host passes `componentControlWords` as the controls' words.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { FIRST_PARTY_COMPONENTS, callComponent, type ComponentCardState, type ComponentDefinition, type JsonObject, type SemanticBoardState } from "../../core/src/index.js";
import { ComponentControlsView, componentControlModels, componentControlWords, type ComponentControlLabel } from "../src/index.js";

const LOCALES = ["zh-CN", "en-US"] as const;
/** CJK, CJK punctuation (「」、。) and full-width forms (（）：，). */
const CHINESE = /[⺀-鿿　-〿＀-￯]/u;

/** What the controls ask their words for, read from a component's signature and words (`labelOf`'s rule). */
function signatureWords(definition: ComponentDefinition): { source: string; row: boolean }[] {
  const labels = definition.labels ?? {};
  const words: { source: string; row: boolean }[] = [];
  for (const parameter of definition.signature) {
    if (parameter.type === "rows") {
      if (!parameter.rows?.fields.some((field) => field.access === "adjustable")) continue;
      words.push({ source: labels[parameter.name] ?? "每一行的数", row: false });
      // A row with a label of its own is named by the lesson's text; one without, by its place; a row whose every
      // adjustable field has words of its own (a fraction strip's numerator and denominator, decision 0037 §9), by those.
      const byField = parameter.rows.fields.filter((field) => field.access === "adjustable").every((field) => labels[`${parameter.name}.*@${field.name}`]);
      // A row every row of which `rowLabel` names by a variant (a coin by its value, decision 0040 §14) has no place words.
      const byVariant = definition.rowLabel !== undefined && labels[`${parameter.name}.*`] === undefined && Object.keys(labels).some((key) => key.startsWith(`${parameter.name}.*@`));
      if (!byField && !byVariant && (parameter.rows.fields.some((field) => field.name === "label" && !field.required)
        || !parameter.rows.fields.some((field) => field.name === "label"))) words.push({ source: labels[`${parameter.name}.*`] ?? "第 {n} 个数", row: true });
      for (const [key, source] of Object.entries(labels)) if (key.startsWith(`${parameter.name}.*@`)) words.push({ source, row: true });
    } else if (parameter.access === "adjustable") {
      words.push({ source: labels[parameter.name] ?? parameter.name, row: false });
      // Words that follow a choice's value (`count?by=group_size`).
      for (const [key, source] of Object.entries(labels)) if (key.startsWith(`${parameter.name}?`)) words.push({ source, row: false });
      // A choice of solution forms joins two parts with "or".
      if (parameter.type === "choice") words.push({ source: "或", row: false });
    }
  }
  return words;
}

const rows = (count: number, row: (index: number) => JsonObject) => Array.from({ length: count }, (_, index) => row(index));
/** Real calls of every first-party component, each with as many rows as it takes. */
const CALLS: Record<string, JsonObject[]> = {
  "shared/bar_chart": [{ value_label: "Children", rows: rows(12, (index) => ({ label: `c${index + 1}`, value: index })) }],
  "math/number_line_solution": [{ relation: "x<a|x>b", a: 1, b: 5 }, { relation: "x>=a", a: 2 }],
  "shared/line_graph": [{ value_label: "Height", points: rows(16, (index) => ({ label: `w${index + 1}`, value: index })) }],
  "shared/picture_graph": [{ value_label: "Books", rows: rows(12, (index) => ({ label: `k${index + 1}`, value: index })) }],
  "shared/dot_plot": [{ value_label: "Score", values: rows(30, (index) => ({ value: index })) }],
  "shared/scatter_plot": [
    { x_label: "Hours", y_label: "Score", pairs: rows(16, (index) => ({ x: index, y: 2 * index })) },
    { x_label: "Hours", y_label: "Score", pairs: rows(3, (index) => (index === 1 ? { x: index, y: index, label: "Ann" } : { x: index, y: index })) },
  ],
  // Counters and groups (decision 0035): part_whole once per `given`.
  "math/ten_frame": [{ first: 7, second: 5, crossed: 2 }],
  "math/part_whole": [{ given: "parts", parts: rows(3, (index) => ({ value: index + 2 })) }, { given: "whole_and_part", whole: 10, part: 6 }],
  "math/equal_groups": [{ groups: 3, size: 4 }],
  "math/share": [{ total: 12, by: "groups", count: 3 }, { total: 12, by: "group_size", count: 3 }],
  // Tape diagrams, bar models and ratio tables (decision 0036): every given, both layouts, rows without labels.
  "math/compare_bars": [{ given: "amounts", first: 12, second: 7 }, { given: "difference", first: 12, difference: 5, direction: "more" }],
  "math/unit_bars": [
    { bars: rows(3, (index) => ({ units: index + 2 })), given: "total", value: 36 },
    { bars: rows(2, (index) => ({ units: index + 2 })), given: "bar", known_bar: 2, value: 12 },
    { bars: rows(2, (index) => ({ units: index + 2 })), given: "difference", value: 4 },
    { bars: rows(1, () => ({ units: 5 })), given: "unit", value: 4 },
  ],
  "math/ratio_table": [
    { quantities: rows(3, (index) => ({ base: index + 1 })), rows: rows(8, (index) => ({ value: index + 2, of: (index % 3) + 1 })) },
    { quantities: rows(2, (index) => ({ base: index + 2, label: `q${index + 1}` })), rows: rows(2, (index) => ({ value: 4 + index * 2, of: index + 1 })), layout: "double_number_line" },
    { quantities: rows(2, (index) => ({ base: index + 2 })), rows: rows(3, (index) => ({ value: 4 + index, of: 1 })) },
  ],
  // Fraction models (decision 0037): a strip's two sliders by its place, and by its name when it has one (§9).
  "math/fraction_parts": [{ numerator: 7, denominator: 4, split: 2 }],
  "math/fraction_strips": [
    { strips: rows(4, (index) => ({ numerator: 1, denominator: index + 2 })) },
    { strips: rows(2, (index) => ({ numerator: 1, denominator: index + 2, label: `s${index + 1}` })) },
  ],
  "math/hundred_grid": [{ shaded: 35 }, { shaded: 7, unit: "tenths" }],
  // The number line family (decision 0039): every unknown; rows by their place, and by their name when they have one.
  "math/number_line_steps": [
    { unknown: "end", start: 38, moves: [{ by: 5 }, { by: -3 }, { by: 10, label: "tens" }], via: "next_ten" },
    { unknown: "start", end: 8, moves: [{ by: 3 }] },
    { unknown: "move", start: 5, end: 12 },
  ],
  "math/number_line_skips": [
    { unknown: "end", size: 3, count: 4, direction: "forward" },
    { unknown: "count", end: 14, size: 3 },
    { unknown: "size", start: 2, end: 14, count: 4 },
  ],
  "math/number_line_points": [
    { values: rows(8, (index) => ({ value: index - 3 })) },
    { values: [{ value: 0.75, unit: "0.01", label: "Ana" }, { value: 0.5, unit: "1/2" }], show: "gaps", zoom: true },
  ],
  "math/number_line_names": [
    { values: [{ value: 0.75, unit: "1/8" }], lines: rows(3, (index) => ({ parts: [2, 4, 8][index]! })), as_lowest: true, as_decimal: true, as_percent: true },
    { values: rows(3, (index) => ({ value: (index + 1) / 4, unit: "1/4", ...(index === 2 ? { label: "c" } : {}) })) },
  ],
  // Clocks, time lines and coins (decision 0040): held values, as a call's times and amounts are once read (minutes, smallest units).
  "math/clock": [{ question: "read", time: 225 }, { question: "set", time: 225, hands: 0, display: "words", format: "24" }],
  "math/time_line": [
    { unknown: "end", start: 165, duration: 35 }, { unknown: "start", end: 200, duration: 95, route: "direct" },
    { unknown: "duration", start: 1410, end: 1515, end_day: "next" },
  ],
  "math/coins": [
    { question: "total", currency: "USD", coins: [{ value: 25, count: 3 }, { value: 10, count: 2 }] },
    { question: "make", currency: "CNY", amount: 125, coins: [{ value: 100, count: 0 }, { value: 10, count: 0 }, { value: 5, count: 0 }] },
    { question: "exchange", currency: "GBP", coin: 100, into: 10 },
  ],
  // Measuring tools (decision 0041): held values, as a call's measures are once read.
  "math/ruler": [
    { question: "length", ruler: "cm", start: 3, end: 10.5, broken: true },
    { question: "difference", ruler: "in_8", start: 0, end: 4.5, second_start: 1, second_end: 3.25, second_scale: true },
  ],
  // The measuring scale (decision 0041 §4): a reading, and a change whose controls are named 之前 and 之后.
  "math/scale_reading": [
    { question: "reading", scale: "jug_ml", reading: 730 },
    { question: "change", scale: "dial_kg", reading: 1.5, second: 2, second_scale: true },
  ],
  // Measuring tools (decision 0041): held values, as a call's degrees are once read.
  "math/protractor": [{ question: "measure", angle: 35 }, { question: "draw", angle: 250, arm: 0, first_arm: "left" }],
  // Algebra and area (decision 0042): held values; a two-part first factor has its Split control.
  "math/area_model": [
    { question: "product", first: [{ coefficient: 5 }, { coefficient: 2 }], second: [{ coefficient: 3 }] },
    { question: "factor", area: [{ coefficient: 24 }, { coefficient: 36 }] },
  ],
  "math/algebra_tiles": [{ question: "collect", first: [{ coefficient: 3, x: 1 }, { coefficient: -1 }] }],
  // Algebra and area (decision 0042): both numerators on squares, the bar's darkened parts, and share's one slider.
  "math/fraction_product": [
    { question: "product", first_numerator: 2, first_denominator: 3, second_numerator: 3, second_denominator: 4 },
    { question: "product", first_numerator: 2, first_denominator: 3, second_numerator: 3, second_denominator: 4, view: "bar" },
    { question: "share", first_numerator: 1, first_denominator: 3, parts: 4 },
  ],
  // The balance (decision 0042 §15): its controls named by the letter, each letter once, and missing's □ with no letter.
  "math/balance": [
    { question: "missing", left_units: 7, right_boxes: 1, right_units: 2 },
    { question: "solve", left_boxes: 2, left_units: 3, right_units: 8 },
    { question: "solve", left_boxes: 2, left_units: 3, right_units: 8, letter: "x" },
    { question: "solve", left_boxes: 2, left_units: 3, right_units: 8, letter: "y" },
    { question: "solve", left_boxes: 2, left_units: 3, right_units: 8, letter: "n" },
    { question: "solve", left_boxes: 2, left_units: 3, right_units: 8, letter: "a" },
    { question: "solve", left_boxes: 2, left_units: 3, right_units: 8, letter: "□" },
    { question: "solve", left_boxes: 2, left_units: 3, right_units: 8, letter: "?" },
  ],
};

function boardOf(card: ComponentCardState): SemanticBoardState {
  return { nodes: { c: { id: "c", kind: "component", content: card } } } as unknown as SemanticBoardState;
}
function modelsOf(definition: ComponentDefinition, args: JsonObject) {
  return componentControlModels(boardOf(callComponent({ component: `${definition.id}@${definition.major}`, args })));
}
const sourceOf = (label: ComponentControlLabel | undefined) => (label && "source" in label ? label.source : undefined);

/** Fills the source text's own tokens with plain numbers: what the Chinese controls showed before this change. */
const filled = (source: string, values: Record<string, string | number> = {}) =>
  source.replace(/\{(\w+)\}/g, (token, name: string) => (values[name] == null ? token : String(values[name])));

test("every first-party component has real calls here, and every adjustable parameter has words of its own", () => {
  assert.deepEqual(FIRST_PARTY_COMPONENTS.map((definition) => definition.id).sort(), Object.keys(CALLS).sort());
  for (const definition of FIRST_PARTY_COMPONENTS) {
    for (const parameter of definition.signature) {
      if (parameter.type !== "rows" && parameter.access === "adjustable") assert.ok(definition.labels?.[parameter.name], `${definition.id} ${parameter.name} is named by its id`);
      if (parameter.type === "rows" && parameter.rows?.fields.some((field) => field.access === "adjustable")) assert.ok(definition.labels?.[parameter.name], `${definition.id} ${parameter.name}: no section words`);
    }
  }
});

test("the controls ask for exactly the words the signatures give, and real calls reach every one", () => {
  for (const definition of FIRST_PARTY_COMPONENTS) {
    const expected = new Set(signatureWords(definition).map((word) => word.source).filter((source) => source !== "或"));
    const asked = new Set<string>();
    for (const args of CALLS[definition.id]!) {
      for (const model of modelsOf(definition, args)) {
        for (const label of [model.label, model.sectionLabel]) {
          const source = sourceOf(label);
          if (source === undefined) continue;
          assert.ok(expected.has(source), `${definition.id} ${model.path}: ${source}`);
          asked.add(source);
        }
      }
    }
    assert.deepEqual([...asked].sort(), [...expected].sort(), definition.id);
  }
});

test("share's count is named by what by gives: Groups, or Group size (owner, 2026-12-08)", () => {
  const share = FIRST_PARTY_COMPONENTS.find((candidate) => candidate.id === "math/share")!;
  const countWords = (by: string) => {
    const model = modelsOf(share, { total: 12, by, count: 3 }).find((candidate) => candidate.path === "count")!;
    return LOCALES.map((locale) => componentControlWords(sourceOf(model.label)!, undefined, locale));
  };
  assert.deepEqual(countWords("groups"), ["组数", "Groups"]);
  assert.deepEqual(countWords("group_size"), ["每组几个", "Group size"]);
  // Equal groups' size uses the same words.
  const equal = FIRST_PARTY_COMPONENTS.find((candidate) => candidate.id === "math/equal_groups")!;
  const size = modelsOf(equal, { groups: 3, size: 4 }).find((candidate) => candidate.path === "size")!;
  assert.equal(componentControlWords(sourceOf(size.label)!, undefined, "en-US"), "Group size");
});

test("truth table: every control word × every language, placeholders filled, English with no Chinese, Chinese as the source", () => {
  let cells = 0;
  for (const definition of FIRST_PARTY_COMPONENTS) {
    for (const { source, row } of signatureWords(definition)) {
      for (const n of row ? [1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 30] : [undefined]) {
        // A row's other placeholders (a ratio table's column: its quantity's name, or its place; a fraction strip's name) filled too.
        const values = n === undefined ? undefined : { n, quantity: "km", q: 2, label: "Ana" };
        for (const locale of LOCALES) {
          const text = componentControlWords(source, values, locale);
          const cell = `${definition.id} ${source} ${n ?? ""} ${locale}: ${text}`;
          assert.doesNotMatch(text, /[{}]/u, cell);
          assert.ok(text.trim(), cell);
          if (locale === "en-US") assert.doesNotMatch(text, CHINESE, cell);
          else assert.equal(text, filled(source, values), cell);
          cells += 1;
        }
      }
    }
  }
  assert.ok(cells > 100, `${cells} cells`);
});

test("a row named by its place: English ordinals, Chinese as before", () => {
  const places = [1, 2, 3, 4, 10, 11, 12, 13, 14, 20, 21, 22, 23, 24, 30, 101, 102, 103, 111, 112, 113, 121];
  assert.deepEqual(places.map((n) => componentControlWords("第 {n} 个数", { n }, "en-US")), [
    "1st value", "2nd value", "3rd value", "4th value", "10th value", "11th value", "12th value", "13th value", "14th value",
    "20th value", "21st value", "22nd value", "23rd value", "24th value", "30th value",
    "101st value", "102nd value", "103rd value", "111th value", "112th value", "113th value", "121st value",
  ]);
  assert.equal(componentControlWords("第 {n} 个数", { n: 3 }, "zh-CN"), "第 3 个数");
  assert.equal(componentControlWords("第 {n} 个数", { n: 21 }, "zh-CN"), "第 21 个数");
  // The host's locale as it writes it: any zh is Chinese; any other language is English.
  assert.equal(componentControlWords("第 {n} 个数", { n: 3 }, "zh"), "第 3 个数");
  assert.equal(componentControlWords("第 {n} 个数", { n: 3 }, "zh-TW"), "第 3 个数");
  assert.equal(componentControlWords("第 {n} 个数", { n: 3 }, "en"), "3rd value");
  assert.equal(componentControlWords("第 {n} 个数", { n: 3 }, "fr-FR"), "3rd value");
  // A word without tokens needs no values; a value that is not there leaves its token, as `ui` does.
  assert.equal(componentControlWords("画出的数", undefined, "en-US"), "Values shown");
  assert.equal(componentControlWords("第 {n} 个数", {}, "zh-CN"), "第 {n} 个数");
});

test("every dot plot value and scatter point is named by its place through the real models", () => {
  for (const id of ["shared/dot_plot", "shared/scatter_plot"]) {
    const definition = FIRST_PARTY_COMPONENTS.find((candidate) => candidate.id === id)!;
    const models = modelsOf(definition, CALLS[id]![0]!).filter((model) => model.section === "rows");
    models.forEach((model, index) => {
      const label = model.label as { source: string; values: Record<string, number> };
      assert.equal(componentControlWords(label.source, label.values, "zh-CN"), `第 ${index + 1} 个数`);
      assert.match(componentControlWords(label.source, label.values, "en-US"), /^\d+(st|nd|rd|th) value$/u);
    });
    const english = models.map((model) => { const label = model.label as { source: string; values: Record<string, number> }; return componentControlWords(label.source, label.values, "en-US"); });
    assert.equal(english.length, id === "shared/dot_plot" ? 30 : 16);
    assert.deepEqual([0, 1, 2, 3, 10, 11, 12, 15].map((index) => english[index]), ["1st value", "2nd value", "3rd value", "4th value", "11th value", "12th value", "13th value", "16th value"]);
    if (id === "shared/dot_plot") assert.deepEqual([20, 21, 22, 29].map((index) => english[index]), ["21st value", "22nd value", "23rd value", "30th value"]);
  }
  // A scatter point with a label of its own is named by the lesson's text, in both languages.
  const scatter = FIRST_PARTY_COMPONENTS.find((candidate) => candidate.id === "shared/scatter_plot")!;
  const named = modelsOf(scatter, CALLS["shared/scatter_plot"]![1]!).filter((model) => model.section === "rows").map((model) => model.label);
  assert.deepEqual(named, [{ source: "第 {n} 个数", values: { n: 1 } }, { text: "Ann" }, { source: "第 {n} 个数", values: { n: 3 } }]);
});

/** Just enough DOM for `ComponentControlsView`: elements, attributes, children, options. */
class FakeElement {
  children: FakeElement[] = [];
  parent: FakeElement | null = null;
  attributes = new Map<string, string>();
  dataset: Record<string, string> = {};
  hidden = false;
  open = false;
  disabled = false;
  checked = false;
  value = "";
  type = "";
  min = ""; max = ""; step = "";
  className = "";
  private text = "";
  classList = { toggle: () => undefined };
  constructor(readonly tagName: string) {}
  get textContent(): string { return this.children.length ? this.children.map((child) => child.textContent).join("") : this.text; }
  set textContent(value: string) { this.children = []; this.text = value; }
  get firstElementChild(): FakeElement | null { return this.children[0] ?? null; }
  get options(): FakeElement[] { return this.children; }
  append(...nodes: FakeElement[]): void { for (const node of nodes) { node.remove(); node.parent = this; this.children.push(node); } }
  replaceChildren(...nodes: FakeElement[]): void { for (const child of this.children) child.parent = null; this.children = []; this.append(...nodes); }
  remove(): void { if (this.parent) this.parent.children = this.parent.children.filter((child) => child !== this); this.parent = null; }
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  addEventListener(): void {}
  all(): FakeElement[] { return this.children.flatMap((child) => [child, ...child.all()]); }
}
class FakeSelect extends FakeElement {}

test("the controls view with componentControlWords: labels, aria-labels, the section title and the forms' 'or' in the host's language", () => {
  const globals = globalThis as unknown as Record<string, unknown>;
  const saved = { document: globals.document, HTMLSelectElement: globals.HTMLSelectElement };
  globals.document = { createElement: (tag: string) => (tag === "select" ? new FakeSelect(tag) : new FakeElement(tag)) };
  globals.HTMLSelectElement = FakeSelect;
  try {
    for (const definition of FIRST_PARTY_COMPONENTS) {
      for (const args of CALLS[definition.id]!) {
        const models = modelsOf(definition, args);
        type Read = { labels: string[]; arias: string[]; sections: string[]; options: string[] };
        const readView = (container: FakeElement): Read => {
          const elements = container.all();
          const controls = elements.filter((element) => element.className === "oll-component-control");
          return {
            labels: controls.map((control) => control.firstElementChild!.textContent),
            arias: controls.map((control) => control.children[1]!.getAttribute("aria-label")!),
            sections: elements.filter((element) => element.tagName === "summary").map((element) => element.textContent).filter(Boolean),
            options: elements.filter((element) => element.tagName === "option").map((element) => element.textContent),
          };
        };
        const read: Record<string, Read> = {}, switched: Record<string, Read> = {};
        for (const locale of LOCALES) {
          const container = new FakeElement("div");
          let language: string = locale;
          const view = new ComponentControlsView(container as unknown as HTMLElement, () => undefined, (source, values) => componentControlWords(source, values, language));
          view.render(models);
          const { labels, arias, sections, options } = read[locale] = readView(container);
          assert.deepEqual(arias, labels, `${definition.id} ${locale}: aria-labels`);
          for (const text of [...labels, ...sections, ...options]) {
            assert.doesNotMatch(text, /[{}]/u, `${definition.id} ${locale}: ${text}`);
            // A row's own label is the lesson's text, never translated (these fixtures write them in English).
            if (locale === "en-US") assert.doesNotMatch(text, CHINESE, `${definition.id} ${locale}: ${text}`);
          }
          // The view follows the host's language at its next render, as Learn's switch does: the same elements now
          // read as a view made in the other language.
          language = locale === "en-US" ? "zh-CN" : "en-US";
          view.render(models);
          switched[language] = readView(container);
        }
        for (const locale of LOCALES) assert.deepEqual(switched[locale], read[locale], `${definition.id}: switched to ${locale}`);
        assert.notDeepEqual(read["zh-CN"], read["en-US"], definition.id);
        // Chinese is each source text with its numbers, as the controls showed it before (the main controls, then
        // the rows' section).
        const inPlace = [...models.filter((model) => model.section === "main"), ...models.filter((model) => model.section === "rows")];
        assert.deepEqual(read["zh-CN"]!.labels, inPlace.map((model) => ("text" in model.label ? model.label.text : filled(model.label.source, model.label.values as Record<string, number> | undefined))), definition.id);
        if (definition.id === "math/number_line_solution" && args.b !== undefined) {
          assert.ok(read["en-US"]!.options.includes("x < a or x > b") && read["zh-CN"]!.options.includes("x < a 或 x > b"), JSON.stringify(read));
        }
        if (definition.id === "shared/dot_plot") {
          assert.deepEqual(read["en-US"]!.sections, ["Values"]);
          assert.deepEqual(read["zh-CN"]!.sections, ["每个数"]);
          assert.deepEqual([0, 1, 2, 10, 20, 29].map((index) => read["en-US"]!.labels[4 + index]), ["1st value", "2nd value", "3rd value", "11th value", "21st value", "30th value"]);
          assert.deepEqual(read["en-US"]!.labels.slice(0, 4), ["Values shown", "Mean", "Median", "Show table"]);
        }
      }
    }
    // A host that passes no words gets the source text (Chinese) with its numbers, never a raw token.
    const container = new FakeElement("div");
    const dot = FIRST_PARTY_COMPONENTS.find((candidate) => candidate.id === "shared/dot_plot")!;
    new ComponentControlsView(container as unknown as HTMLElement, () => undefined).render(modelsOf(dot, CALLS["shared/dot_plot"]![0]!));
    const labels = container.all().filter((element) => element.className === "oll-component-control").map((control) => control.firstElementChild!.textContent);
    assert.deepEqual(labels.slice(4, 7), ["第 1 个数", "第 2 个数", "第 3 个数"]);
  } finally {
    globals.document = saved.document;
    globals.HTMLSelectElement = saved.HTMLSelectElement;
  }
});

test("a ratio table's column names the quantity its number is in once any column is given in another (0036 amendment 1)", () => {
  const table = FIRST_PARTY_COMPONENTS.find((candidate) => candidate.id === "math/ratio_table")!;
  const columnWords = (args: JsonObject) => modelsOf(table, args).filter((model) => /^rows\.r\d+\.value$/u.test(model.path))
    .map((model) => LOCALES.map((locale) => componentControlWords(sourceOf(model.label)!, "source" in model.label ? model.label.values : undefined, locale)));
  // Mixed, with names: each column says its quantity's.
  assert.deepEqual(columnWords({ quantities: [{ base: 1, label: "km" }, { base: 1000, label: "m" }], rows: [{ value: 2, of: 1 }, { value: 3500, of: 2 }] }),
    [["第 1 列（km）", "Column 1 (km)"], ["第 2 列（m）", "Column 2 (m)"]]);
  // Every column in the second quantity (TB-05): named too, since the top row is not what the slider moves.
  assert.deepEqual(columnWords({ quantities: [{ base: 6, label: "Fuel (L)" }, { base: 100, label: "Distance (km)" }], rows: [{ value: 250, of: 2 }] }),
    [["第 1 列（Distance (km)）", "Column 1 (Distance (km))"]]);
  // No names: the quantity's place.
  assert.deepEqual(columnWords({ quantities: [{ base: 1 }, { base: 2 }], rows: [{ value: 2, of: 1 }, { value: 6, of: 2 }] }),
    [["第 1 列（第 1 个量）", "Column 1 (quantity 1)"], ["第 2 列（第 2 个量）", "Column 2 (quantity 2)"]]);
  // Every column in the first quantity: as before.
  assert.deepEqual(columnWords({ quantities: [{ base: 3, label: "Flour" }, { base: 5, label: "Sugar" }], rows: [{ value: 6, of: 1 }] }), [["第 1 列", "Column 1"]]);
});

test("a fraction strip's two sliders each name their field: by the strip's place, or its name (decision 0037 §9)", () => {
  const strips = FIRST_PARTY_COMPONENTS.find((candidate) => candidate.id === "math/fraction_strips")!;
  const words = (args: JsonObject) => modelsOf(strips, args).filter((model) => model.path.startsWith("strips."))
    .map((model) => LOCALES.map((locale) => componentControlWords(sourceOf(model.label)!, "source" in model.label ? model.label.values : undefined, locale)));
  assert.deepEqual(words({ strips: [{ numerator: 1, denominator: 2 }, { numerator: 2, denominator: 3 }] }), [
    ["第 1 条的分子", "Strip 1 numerator"], ["第 1 条的分母", "Strip 1 denominator"], ["第 2 条的分子", "Strip 2 numerator"], ["第 2 条的分母", "Strip 2 denominator"],
  ]);
  assert.deepEqual(words({ strips: [{ numerator: 1, denominator: 2, label: "Ana" }, { numerator: 2, denominator: 3 }] }), [
    ["Ana：分子", "Ana: numerator"], ["Ana：分母", "Ana: denominator"], ["第 2 条的分子", "Strip 2 numerator"], ["第 2 条的分母", "Strip 2 denominator"],
  ]);
});

test("a move's label names its control only while the move is the lesson's value; then its place (decision 0039 §4)", async () => {
  const { applyLearnerSet } = await import("../../core/src/index.js");
  const steps = FIRST_PARTY_COMPONENTS.find((each) => each.id === "math/number_line_steps")!;
  const card = callComponent({ component: "math/number_line_steps@1", args: { unknown: "end", start: 38, moves: [{ by: 5 }, { by: -3, label: "take 3" }] } });
  const named = (state: ComponentCardState) => componentControlModels(boardOf(state)).find((model) => model.path === "moves.r2.by")!.label;
  assert.deepEqual(named(card), { text: "take 3" });
  const moved = applyLearnerSet(steps, card, "moves.r2.by", -4);
  assert.deepEqual(named(moved), { source: steps.labels!["moves.*"], values: { n: 2 } });
  assert.equal(componentControlWords(sourceOf(named(moved))!, { n: 2 }, "en-US"), "Step 2");
  assert.deepEqual(named(applyLearnerSet(steps, moved, "moves.r2.by", -3)), { text: "take 3" });
});

test("a lesson's set that changes a labelled move names the control by its place too; a number written as text is a slider (owner 2026-12-09)", async () => {
  const { planLessonSet } = await import("../../core/src/index.js");
  const steps = FIRST_PARTY_COMPONENTS.find((each) => each.id === "math/number_line_steps")!;
  const card = callComponent({ component: "math/number_line_steps@1", args: { unknown: "end", start: "38", moves: [{ by: "5" }, { by: "-3", label: "take 3" }] } });
  const model = (state: ComponentCardState) => componentControlModels(boardOf(state)).find((each) => each.path === "moves.r2.by")!;
  assert.deepEqual(model(card).label, { text: "take 3" });
  assert.equal(model(card).type, "number");
  const set = planLessonSet(steps, card, "moves.r2.by", "-4").card;
  assert.equal(componentControlWords(sourceOf(model(set).label)!, { n: 2 }, "en-US"), "Step 2");
  assert.deepEqual(model(planLessonSet(steps, set, "moves.r2.by", "-3").card).label, { text: "take 3" });
});

test("a point's label that is only a number does not name its control: its place, 第 {n} 个数 / 1st value; words do (owner 2026-12-09)", () => {
  for (const id of ["math/number_line_points", "math/number_line_names"]) {
    const definition = FIRST_PARTY_COMPONENTS.find((each) => each.id === id)!;
    const values = id.endsWith("points") ? [{ value: "0.37", label: "0.37" }, { value: "1/2", label: "Ana" }] : [{ value: "3/4", label: "3/4" }, { value: "1/2", label: "Home" }];
    const labels = modelsOf(definition, { values }).filter((each) => each.path.startsWith("values.")).map((each) => each.label);
    const first = labels[0]!;
    // The shared place words for a row with no name (dot plot, picture graph …): 0039 §14 wrote "Number {n}" in error.
    assert.equal(componentControlWords(sourceOf(first)!, { n: 1 }, "en-US"), "1st value", id);
    assert.equal(componentControlWords(sourceOf(first)!, { n: 1 }, "zh-CN"), "第 1 个数", id);
    assert.deepEqual(labels[1], { text: values[1]!.label }, id);
  }
});
