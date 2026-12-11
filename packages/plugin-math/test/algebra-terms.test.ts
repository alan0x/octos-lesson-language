// The shared algebra of the area model and algebra tiles (decision 0042 §0.2, §2, §3, §5, §12): exact rationals, terms
// collected and multiplied, numbers split by place value, long division of numbers and of expressions, factoring, and
// the one writer. Each table row is an input as the model writes it and the result the owner checks.
import test from "node:test";
import assert from "node:assert/strict";
import {
  ZERO, bracketed, collect, commonFactor, rationalPlaces, divideExpressions, divideNumbers, expressionText, factorQuadratic, factorSum,
  joinParts, multiply, numberText, placeValueSplit, productText, radd, rational, rationalOfHeld, rdiv, rmul, sumText, termOf, termText,
  type Rational, type Term,
} from "../src/algebra-terms.js";

const r = (n: number, d = 1) => rational(n, d);
const t = (c: number | Rational, x = 0, y = 0): Term => termOf(typeof c === "number" ? r(c) : c, x, y);
const text = (terms: readonly Term[]) => expressionText(terms);
const fraction = (value: Rational) => numberText(value);

test("exact rationals: lowest terms, sign on the numerator, no floating point even past 2^53", () => {
  assert.deepEqual(rational(6, -8), { n: -3n, d: 4n });
  assert.deepEqual(radd(r(1, 3), r(1, 6)), { n: 1n, d: 2n });
  assert.deepEqual(rdiv(r(5), r(2)), { n: 5n, d: 2n });
  // 999,999.999 × 999,999.999 is exact (a float would lose the last digits).
  const big = rationalOfHeld(999_999.999, "0.001");
  const square = rmul(big, big);
  assert.equal(numberText(square, { decimal: true }), "999,999,998,000.000001");
  assert.throws(() => rational(1, 0), /denominator 0/u);
});

test("a held number back to the exact number written on its unit (decision 0039 §2's reader)", () => {
  const rows: Array<[number, string, string]> = [
    [2.65, "0.01", "53/20"], [0.3333333333, "1/3", "1/3"], [0.75, "1/8", "3/4"], [-1.5, "1/2", "-3/2"], [47, "1", "47"], [0.1 + 0.2, "0.1", "3/10"],
  ];
  for (const [held, unit, expected] of rows) {
    const value = rationalOfHeld(held, unit);
    assert.equal(`${value.n}${value.d === 1n ? "" : `/${value.d}`}`, expected, `${held} on ${unit}`);
  }
});

test("the writer: whole numbers with commas, decimals, fractions in lowest terms, mixed when asked, − as U+2212", () => {
  const rows: Array<[Rational, Parameters<typeof numberText>[1], string]> = [
    [r(1081), {}, "1,081"], [r(800), {}, "800"], [r(-12345), {}, "−12,345"], [r(53, 20), { decimal: true }, "2.65"], [r(53, 20), {}, "53/20"],
    [r(5, 2), {}, "5/2"], [r(5, 2), { mixed: true }, "2 1/2"], [r(-7, 2), { mixed: true }, "−3 1/2"], [r(1, 3), { decimal: true }, "1/3"],
    [r(1, 2), { mixed: true }, "1/2"], [r(3, 50), { decimal: true }, "0.06"], [ZERO, {}, "0"],
  ];
  for (const [value, style, expected] of rows) assert.equal(numberText(value, style), expected);
  const terms: Array<[Term, string]> = [
    [t(1, 2), "x²"], [t(-3, 1), "−3x"], [t(r(5, 2)), "5/2"], [t(1, 1), "x"], [t(-1, 1), "−x"], [t(1, 1, 1), "xy"], [t(2, 0, 2), "2y²"],
    [t(r(1, 2), 1), "(1/2)x"], [t(r(-3, 4), 0, 1), "−(3/4)y"], [t(1), "1"], [t(-1), "−1"], [t(1, 2, 1), "x²y"], [t(1300, 1), "1,300x"],
  ];
  for (const [term, expected] of terms) assert.equal(termText(term), expected);
  assert.equal(text([t(3, 1), t(2), t(-1, 1), t(-5)]), "3x + 2 − x − 5");
  assert.equal(text([]), "0");
  assert.equal(text([t(0, 1), t(0)]), "0");
  assert.equal(bracketed([t(1, 1), t(2)]), "(x + 2)");
  assert.equal(bracketed([t(3, 1)]), "3x");
  assert.equal(productText([[t(47)], [t(23)]]), "47 × 23");
  assert.equal(productText([[t(12)], [t(2), t(3)]]), "12 × (2 + 3)");
  assert.equal(productText([[t(2)], [t(1, 1), t(2)], [t(1, 1), t(3)]]), "2(x + 2)(x + 3)");
  assert.equal(productText([[t(3, 1)], [t(2, 1), t(3)]]), "3x(2x + 3)");
  assert.equal(productText([[t(1, 1), t(2)], [t(3)]]), "(x + 2) × 3");
  assert.equal(sumText([[t(800)], [t(140)], [t(120)], [t(21)]]), "800 + 140 + 120 + 21");
  assert.equal(sumText([[t(6)], [t(-4, 1)]]), "6 − 4x");
  assert.equal(sumText([[t(1, 1), t(2)], [t(3)]]), "(x + 2) + 3");
});

test("like terms collected in the usual order (x², xy, y², x, y, 1), zeros dropped", () => {
  assert.equal(text(collect([t(3, 1), t(2), t(-1, 1), t(-5)])), "2x − 3");
  assert.equal(text(collect([t(2), t(1, 0, 1), t(1, 1), t(1, 1, 1), t(1, 0, 2), t(1, 2)])), "x² + xy + y² + x + y + 2");
  assert.equal(text(collect([t(1, 1), t(-1, 1)])), "0");
});

test("truth table: products of two factors (47 × 23; 1 1/2 × parts; (x + 2)(x + 3); (2x − 1)(x + 4))", () => {
  const rows: Array<{ first: Term[]; second: Term[]; cells: string; total: string }> = [
    { first: [t(40), t(7)], second: [t(20), t(3)], cells: "800 + 140 + 120 + 21", total: "1,081" },
    { first: [t(1), t(r(1, 2))], second: [t(2), t(r(1, 3))], cells: "2 + 1 + 1/3 + 1/6", total: "7/2" },
    { first: [t(1, 1), t(2)], second: [t(1, 1), t(3)], cells: "x² + 2x + 3x + 6", total: "x² + 5x + 6" },
    { first: [t(2, 1), t(-1)], second: [t(1, 1), t(4)], cells: "2x² − x + 8x − 4", total: "2x² + 7x − 4" },
    { first: [t(1, 1), t(1, 0, 1)], second: [t(1, 1), t(2, 0, 1)], cells: "x² + xy + 2xy + 2y²", total: "x² + 3xy + 2y²" },
    { first: [t(rationalOfHeld(2.65, "0.01"))], second: [t(4)], cells: "53/5", total: "53/5" },
  ];
  for (const row of rows) {
    // Row by row (the second factor's parts down the side), each row across the first factor's parts.
    const cells = row.second.flatMap((down) => row.first.map((across) => multiply([across], [down])));
    assert.equal(sumText(cells), row.cells, row.total);
    assert.equal(text(multiply(row.first, row.second)), row.total);
  }
  assert.equal(numberText(r(53, 5), { decimal: true }), "10.6", "2.65 × 4 as the lesson writes decimals");
});

test("truth table: place value (47 → 40 + 7; 2.65 → 2 + 0.6 + 0.05; 12,345 joined into 4 parts)", () => {
  const rows: Array<[Rational, string, Parameters<typeof numberText>[1]?]> = [
    [r(47), "40 + 7"], [r(53, 20), "2 + 0.6 + 0.05", { decimal: true }], [r(12345), "10,000 + 2,000 + 300 + 40 + 5"], [r(1717), "1,000 + 700 + 10 + 7"],
    [r(3, 2), "1 + 1/2"], [r(7, 3), "2 + 1/3"], [r(1, 2), "1/2"], [r(0), "0"], [r(-47), "−40 − 7"], [r(105), "100 + 5"], [r(2003, 1000), "2 + 0.003", { decimal: true }],
  ];
  for (const [value, expected, style] of rows) assert.equal(sumText(placeValueSplit(value).map((part) => [t(part)]), style), expected, expected);
  const joined = joinParts(placeValueSplit(r(12345)).map((part) => [t(part)]))!;
  assert.equal(joined.length, 4);
  assert.equal(sumText(joined), "10,000 + 2,000 + 300 + 45");
  assert.equal(joinParts([[t(40)], [t(7)]]), undefined, "two parts are not joined");
  // Unlike terms joined into the last part stay a sum.
  const algebra = joinParts([[t(1, 2)], [t(1, 1)], [t(1)], [t(1, 0, 1)], [t(2)]])!;
  assert.equal(sumText(algebra), "x² + x + 1 + (y + 2)");
  assert.equal(rationalPlaces(r(1, 3)), undefined);
  assert.equal(rationalPlaces(r(53, 20)), 2);
});

test("truth table: division (1,717 ÷ 13 = 132 r 1; (x² + 5x + 6) ÷ (x + 2) = x + 3; remainders; two letters; 0)", () => {
  const numbers: Array<[Rational, Rational, string, string, string]> = [
    [r(1717), r(13), "132", "1", "100 + 30 + 2"], [r(1300), r(13), "100", "0", "100"], [r(5), r(13), "0", "5", ""],
    [r(15, 2), r(2), "15/4", "0", "3 + 0.7 + 0.05"], [r(-12), r(4), "−3", "0", "−3"], [r(7), r(0), "0", "7", ""],
  ];
  for (const [area, side, quotient, remainder, strips] of numbers) {
    const result = divideNumbers(area, side);
    assert.equal(fraction(result.quotient), quotient, `${fraction(area)} ÷ ${fraction(side)}`);
    assert.equal(fraction(result.remainder), remainder);
    assert.equal(result.strips.length ? sumText(result.strips.map((strip) => [t(strip)]), { decimal: true }) : "", strips);
  }
  const expressions: Array<[Term[], Term[], string, string]> = [
    [[t(1, 2), t(5, 1), t(6)], [t(1, 1), t(2)], "x + 3", "0"],
    [[t(1, 2), t(5, 1), t(7)], [t(1, 1), t(2)], "x + 3", "1"],
    [[t(2, 2), t(7, 1), t(-4)], [t(2, 1), t(-1)], "x + 4", "0"],
    [[t(6, 2), t(9, 1)], [t(3, 1)], "2x + 3", "0"],
    [[t(1, 2), t(3, 1, 1), t(2, 0, 2)], [t(1, 1), t(1, 0, 1)], "x + 2y", "0"],
    [[t(1, 2), t(1)], [t(2, 1)], "(1/2)x", "1"],
    [[t(12)], [t(1, 1)], "0", "12"],
  ];
  for (const [area, side, quotient, remainder] of expressions) {
    const result = divideExpressions(area, side);
    assert.equal(text(result.quotient), quotient, `${text(area)} ÷ ${text(side)}`);
    assert.equal(text(result.remainder), remainder, `${text(area)} ÷ ${text(side)}`);
    // Quotient × side + remainder is the area.
    assert.equal(text(collect([...multiply(result.quotient, side), ...result.remainder])), text(collect(area)));
  }
});

test("truth table: factoring (24 + 36 = 12 × (2 + 3); 3x(2x + 3); (x + 2)(x + 3); x² + x + 1 does not factor; two letters)", () => {
  const rows: Array<{ area: Term[]; kind: string; product: string; gcf: string; columns: string; rows: string }> = [
    { area: [t(24), t(36)], kind: "factored", product: "12 × (2 + 3)", gcf: "12", columns: "2 | 3", rows: "12" },
    { area: [t(6, 2), t(9, 1)], kind: "factored", product: "3x(2x + 3)", gcf: "3x", columns: "2x | 3", rows: "3x" },
    { area: [t(1, 2), t(5, 1), t(6)], kind: "factored", product: "(x + 2)(x + 3)", gcf: "1", columns: "x | 2", rows: "x | 3" },
    { area: [t(2, 2), t(10, 1), t(12)], kind: "factored", product: "2(x + 2)(x + 3)", gcf: "2", columns: "x | 2", rows: "2x | 6" },
    { area: [t(2, 2), t(7, 1), t(-4)], kind: "factored", product: "(x + 4)(2x − 1)", gcf: "1", columns: "x | 4", rows: "2x | −1" },
    { area: [t(1, 2), t(-9)], kind: "factored", product: "(x + 3)(x − 3)", gcf: "1", columns: "x | 3", rows: "x | −3" },
    { area: [t(1, 2), t(3, 1, 1), t(2, 0, 2)], kind: "factored", product: "(x + y)(x + 2y)", gcf: "1", columns: "x | y", rows: "x | 2y" },
    { area: [t(1, 0, 2), t(-5, 0, 1), t(6)], kind: "factored", product: "(y − 2)(y − 3)", gcf: "1", columns: "y | −2", rows: "y | −3" },
    { area: [t(-2, 1), t(-4)], kind: "factored", product: "−2(x + 2)", gcf: "−2", columns: "x | 2", rows: "−2" },
    { area: [t(2, 2), t(2, 1), t(2)], kind: "factored", product: "2(x² + x + 1)", gcf: "2", columns: "x² | x | 1", rows: "2" },
    { area: [t(1, 2), t(1, 1), t(1)], kind: "none", product: "", gcf: "1", columns: "x² + x + 1", rows: "1" },
    { area: [t(1, 2), t(9)], kind: "none", product: "", gcf: "1", columns: "x² + 9", rows: "1" },
    { area: [t(7), t(9)], kind: "none", product: "", gcf: "1", columns: "16", rows: "1" },
    { area: [t(rationalOfHeld(1.2, "0.1")), t(rationalOfHeld(0.8, "0.1"))], kind: "none", product: "", gcf: "1", columns: "2", rows: "1" },
    { area: [t(24)], kind: "single", product: "", gcf: "1", columns: "24", rows: "1" },
    { area: [t(6, 2)], kind: "single", product: "", gcf: "1", columns: "6x²", rows: "1" },
  ];
  for (const row of rows) {
    const at = text(row.area);
    const result = factorSum(row.area);
    assert.equal(result.kind, row.kind, at);
    assert.equal(result.factors.length ? productText(result.factors) : "", row.product, at);
    assert.equal(termText(result.gcf), row.gcf, at);
    assert.equal(result.columns.map((part) => text(part)).join(" | "), row.columns, at);
    assert.equal(result.rows.map((part) => text(part)).join(" | "), row.rows, at);
    // The cells add up to the area, whatever was found.
    const cells = result.rows.flatMap((down) => result.columns.map((across) => multiply(across, down)));
    assert.equal(text(collect(cells.flat())), text(collect(row.area)), `${at}: the cells add up to the area`);
    if (result.factors.length) assert.equal(text(result.factors.reduce((product, factor) => multiply(product, factor), [t(1)])), text(collect(row.area)), `${at}: the factors multiply back`);
  }
  assert.equal(factorQuadratic([t(1, 2), t(1, 1), t(1)]), undefined);
  assert.equal(termText(commonFactor([t(6, 2), t(9, 1)])), "3x");
});
