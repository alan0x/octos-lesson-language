/**
 * Real calls of every first-party component (moved from component-control-words.test.ts, 2026-12-12, so the empty-text
 * test reads the same calls). Not a test file: it holds no test.
 */
import type { JsonObject } from "../../core/src/index.js";

/** The balance's six counts, required (owner 2026-12-12): a call that writes one keeps its own. */
export const BALANCE_COUNTS = { left_boxes: 0, left_units: 0, left_groups: 1, right_boxes: 0, right_units: 0, right_groups: 1 };
const rows = (count: number, row: (index: number) => JsonObject) => Array.from({ length: count }, (_, index) => row(index));
/** Real calls of every first-party component, each with as many rows as it takes. */
export const CALLS: Record<string, JsonObject[]> = {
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
  "math/hundred_grid": [{ shaded: 35 }, { shaded: 7, unit: "tenths" }, { shaded: 30, area: "square_decimeter" }],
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
    { ...BALANCE_COUNTS, question: "missing", left_units: 7, right_boxes: 1, right_units: 2 },
    { ...BALANCE_COUNTS, question: "compare", left_blocks: [{ label: "apple" }], right_blocks: [{ label: "pear" }], heavier: "left" },
    // compare_named (decision 0042 §20): two named things and which is heavier; none of the pans' counts.
    { question: "compare_named", left_thing: "apple", right_thing: "pear", heavier: "left" },
    { ...BALANCE_COUNTS, question: "solve", left_boxes: 2, left_units: 3, right_units: 8 },
    { ...BALANCE_COUNTS, question: "solve", left_boxes: 2, left_units: 3, right_units: 8, letter: "x" },
    { ...BALANCE_COUNTS, question: "solve", left_boxes: 2, left_units: 3, right_units: 8, letter: "y" },
    { ...BALANCE_COUNTS, question: "solve", left_boxes: 2, left_units: 3, right_units: 8, letter: "n" },
    { ...BALANCE_COUNTS, question: "solve", left_boxes: 2, left_units: 3, right_units: 8, letter: "a" },
    { ...BALANCE_COUNTS, question: "solve", left_boxes: 2, left_units: 3, right_units: 8, letter: "□" },
    { ...BALANCE_COUNTS, question: "solve", left_boxes: 2, left_units: 3, right_units: 8, letter: "?" },
  ],
  // Probability and sets (decision 0043): each card's calls in its block.
  // chance start
  "math/chance": [
    { question: "probability", device: "die", outcomes: rows(6, (index) => ({ label: String(index + 1), number: index + 1, event: (index + 1) % 2 === 0 })), condition: "even" },
    { question: "draw", device: "bag", outcomes: [{ label: "red", colour: "red", count: 3, event: true, drawn: 1 }, { label: "blue", colour: "blue", count: 5, event: false }] },
    { question: "compare", device: "spinner", outcomes: [{ label: "A", count: 3, event: true }, { label: "B", count: 5, event: false }, { label: "A", count: 1, event: true, device: 2 }, { label: "B", count: 1, event: false, device: 2 }] },
    { question: "trials", device: "coin", outcomes: [{ label: "heads", event: true }, { label: "tails", event: false }], reveal: false },
  ],
  // chance end
  // sample_space start
  "math/sample_space": [
    { question: "count", first: [{ label: "H" }, { label: "T" }], second: rows(6, (index) => ({ label: String(index + 1), number: index + 1 })) },
    // given with a given mark (whole usable), a bag not put back as a tree with the answer kept back, and three dice past 36 leaves.
    { question: "given", first: rows(6, (index) => ({ label: String(index + 1), number: index + 1, given: index === 5 })), second: rows(6, (index) => ({ label: String(index + 1), number: index + 1 })), combine: "sum", condition: "at_least", number: 10 },
    { question: "probability", join: "and", first: [{ label: "red", count: 3, event: true }, { label: "blue", count: 2 }], second: [{ label: "red", count: 3, event: true }, { label: "blue", count: 2 }], replace: false, view: "tree", reveal: false },
    { question: "count", first: rows(6, (index) => ({ label: String(index + 1) })), second: rows(6, (index) => ({ label: String(index + 1) })), third: rows(6, (index) => ({ label: String(index + 1) })) },
  ],
  // sample_space end
  // venn start
  "math/venn": [
    { question: "sort", sets: [{ label: "Even", rule: "even" }, { label: "Multiples of 3", rule: "multiple_of", number: 3 }], items: rows(12, (index) => ({ label: String(index + 1), number: index + 1 })) },
    // rule: guess my rule on shapes (the Labels switch usable); place on a Carroll table; three stated sets.
    { question: "rule", sets: [{ label: "Four sides", rule: "four_sides" }, { label: "A right angle", rule: "right_angle" }], items: [{ label: "square", shape: "square" }, { label: "kite", shape: "kite" }, { label: "right triangle", shape: "right_triangle" }, { label: "circle", shape: "circle" }], reveal: false },
    { question: "place", view: "carroll", sets: [{ label: "Odd", rule: "odd" }, { label: "Prime", rule: "prime" }], items: rows(10, (index) => ({ label: String(index + 1), number: index + 1, asked: index === 6 })), reveal: false },
    { question: "sort", sets: [{ label: "Cats", rule: "stated" }, { label: "Dogs", rule: "stated" }, { label: "Fish", rule: "stated" }], items: [{ label: "Ana", in_first: true }, { label: "Ben", in_first: true, in_second: true }, { label: "Cy", in_third: true }, { label: "Di" }] },
  ],
  // venn end
  // two_way start
  "math/two_way": [
    { question: "missing", rows: [{ label: "Boys", first: 8, total: 15 }, { label: "Girls", second: 6 }], columns: [{ label: "Cats" }, { label: "Dogs" }], total: 30 },
    { question: "probability", rows: [{ label: "Boys", first: 8, second: 7, event: true }, { label: "Girls", first: 9, second: 6 }], columns: [{ label: "Cats", event: true }, { label: "Dogs" }], join: "or", reveal: false },
    { question: "given", rows: [{ label: "Boys", first: 8, second: 7, given: true }, { label: "Girls", first: 9, second: 6 }], columns: [{ label: "Cats", event: true }, { label: "Dogs" }], view: "venn" },
    // §20: a new given table gives the counts that work out its answer (here Walk within Year 8; other cells stay ?).
    { question: "given", rows: [{ label: "Walk", first: 12, second: 8, third: 5, event: true }, { label: "Bus", first: 6, total: 20 }, { label: "Car", total: 15 }], columns: [{ label: "Year 7" }, { label: "Year 8", given: true, total: 20 }, { label: "Year 9", total: 20 }], total: 60 },
  ],
  // two_way end
};
