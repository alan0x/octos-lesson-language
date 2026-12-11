/**
 * Terms and expressions for the area model and algebra tiles (decision 0042 §0.2, §2, §12): one term is a coefficient
 * and the powers of x and y (`{ coefficient, x, y }`: 3x is {3, 1, 0}, xy is {1, 1, 1}, 5 is {5, 0, 0}); an expression
 * is the rows of terms in the question's order. Pure and exact: coefficients are rationals of big integers (no floating
 * point in the math), so 2.65 × 1.375 or a sum of sixteen partial products is exact at any size the cards take. One
 * writer for terms and expressions (x², −3x, 5/2; a coefficient 1 left out; − as U+2212, as every card writes minus).
 */
import type { JsonObject } from "../../core/src/types.js";
import { unitOf } from "./number-line-common.js";

// --- Exact rationals ---

/** n/d in lowest terms, d > 0, the sign on n. */
export interface Rational { n: bigint; d: bigint }

const babs = (a: bigint): bigint => (a < 0n ? -a : a);
export function bigGcd(a: bigint, b: bigint): bigint {
  let x = babs(a), y = babs(b);
  while (y) [x, y] = [y, x % y];
  return x;
}

export function rational(n: bigint | number, d: bigint | number = 1n): Rational {
  let nn = typeof n === "bigint" ? n : BigInt(n), dd = typeof d === "bigint" ? d : BigInt(d);
  if (dd === 0n) throw new RangeError("a rational with denominator 0");
  if (dd < 0n) { nn = -nn; dd = -dd; }
  const g = bigGcd(nn, dd) || 1n;
  return { n: nn / g, d: dd / g };
}
export const ZERO: Rational = { n: 0n, d: 1n };
export const ONE: Rational = { n: 1n, d: 1n };
export const radd = (a: Rational, b: Rational): Rational => rational(a.n * b.d + b.n * a.d, a.d * b.d);
export const rsub = (a: Rational, b: Rational): Rational => rational(a.n * b.d - b.n * a.d, a.d * b.d);
export const rmul = (a: Rational, b: Rational): Rational => rational(a.n * b.n, a.d * b.d);
export const rdiv = (a: Rational, b: Rational): Rational => rational(a.n * b.d, a.d * b.n);
export const rneg = (a: Rational): Rational => ({ n: -a.n, d: a.d });
export const rabs = (a: Rational): Rational => ({ n: babs(a.n), d: a.d });
export const rcmp = (a: Rational, b: Rational): number => { const diff = a.n * b.d - b.n * a.d; return diff < 0n ? -1 : diff > 0n ? 1 : 0; };
export const isZero = (a: Rational): boolean => a.n === 0n;
export const isInteger = (a: Rational): boolean => a.d === 1n;
export const sign = (a: Rational): number => (a.n < 0n ? -1 : a.n > 0n ? 1 : 0);
/** As a JavaScript number (for the card's sizes and a fact's `value`; never for the math). */
export const rnum = (a: Rational): number => Number(a.n) / Number(a.d);

/**
 * A number the card holds (a `written` value, decision 0039 §2) back to the exact number it was written as, on the unit
 * it was written on (6/8 on eighths, 2.65 on hundredths): the nearest multiple of the unit.
 */
export function rationalOfHeld(value: unknown, unitText: unknown = "1"): Rational {
  const unit = unitOf(unitText);
  const v = typeof value === "number" && Number.isFinite(value) ? value : 0;
  return rational(BigInt(Math.round(v * unit.denominator)), BigInt(unit.denominator));
}

// --- Terms ---

/** One term: an exact coefficient and the powers of x and y. */
export interface Term { coefficient: Rational; x: number; y: number }

const keyOf = (term: Pick<Term, "x" | "y">) => `${term.x},${term.y}`;
export const termOf = (coefficient: Rational | number, x = 0, y = 0): Term => ({ coefficient: typeof coefficient === "number" ? rational(coefficient) : coefficient, x, y });
export const isConstant = (term: Term): boolean => term.x === 0 && term.y === 0;
/** Every term a number (no x, no y): the card works with numbers, not expressions. */
export const allConstant = (terms: readonly Term[]): boolean => terms.every(isConstant);

/**
 * A rows parameter of terms as the card holds it: each row's coefficient (an exact number held on its row's `unit`, or a
 * whole number) and its powers of x and y (0 when left out).
 */
export function termsOfRows(rows: unknown): Term[] {
  if (!Array.isArray(rows)) return [];
  return (rows as JsonObject[]).map((row) => termOf(rationalOfHeld(row.coefficient, row.unit ?? "1"), whole(row.x), whole(row.y)));
}
const whole = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0);

/** The usual order of an expression's terms: higher degree first, then the higher power of x (x², xy, y², x, y, 1). */
export function termOrder(a: Pick<Term, "x" | "y">, b: Pick<Term, "x" | "y">): number {
  return (b.x + b.y) - (a.x + a.y) || b.x - a.x;
}

/** Like terms collected (their coefficients added), terms of 0 dropped, in the usual order. Empty: the sum is 0. */
export function collect(terms: readonly Term[]): Term[] {
  const sums = new Map<string, Term>();
  for (const term of terms) {
    const key = keyOf(term);
    const before = sums.get(key);
    sums.set(key, before ? { ...before, coefficient: radd(before.coefficient, term.coefficient) } : { ...term });
  }
  return [...sums.values()].filter((term) => !isZero(term.coefficient)).sort(termOrder);
}

export const multiplyTerm = (a: Term, b: Term): Term => ({ coefficient: rmul(a.coefficient, b.coefficient), x: a.x + b.x, y: a.y + b.y });
/** Two term lists multiplied out and collected. */
export function multiply(a: readonly Term[], b: readonly Term[]): Term[] {
  return collect(a.flatMap((left) => b.map((right) => multiplyTerm(left, right))));
}
export const negate = (terms: readonly Term[]): Term[] => terms.map((term) => ({ ...term, coefficient: rneg(term.coefficient) }));
export const sumOf = (terms: readonly Term[]): Rational => terms.reduce((total, term) => radd(total, term.coefficient), ZERO);
/** Two expressions the same once collected. */
export const sameExpression = (a: readonly Term[], b: readonly Term[]): boolean => {
  const x = collect(a), y = collect(b);
  return x.length === y.length && x.every((term, index) => keyOf(term) === keyOf(y[index]!) && rcmp(term.coefficient, y[index]!.coefficient) === 0);
};

// --- Place value ---

/**
 * A number split by place value (§3 `place_value`): 47 → 40 + 7; 2.65 → 2 + 0.6 + 0.05; 12,345 → 10,000 + 2,000 + 300
 * + 40 + 5; a zero digit gives no part. A fraction part with no short decimal stays one part (7/3 → 2 + 1/3). 0 is one
 * part, 0. A negative number's parts are all negative.
 */
export function placeValueSplit(value: Rational): Rational[] {
  const negative = value.n < 0n;
  const size = rabs(value);
  const whole = size.n / size.d;
  const rest = rational(size.n - whole * size.d, size.d);
  const parts: Rational[] = [];
  const digits = whole.toString();
  for (let at = 0; at < digits.length; at += 1) {
    const digit = BigInt(digits[at]!);
    if (digit) parts.push(rational(digit * 10n ** BigInt(digits.length - 1 - at)));
  }
  if (!isZero(rest)) {
    const places = rationalPlaces(rest);
    if (places === undefined) parts.push(rest);
    else {
      const scaled = (rest.n * 10n ** BigInt(places)) / rest.d;
      const text = scaled.toString().padStart(places, "0");
      for (let at = 0; at < text.length; at += 1) {
        const digit = BigInt(text[at]!);
        if (digit) parts.push(rational(digit, 10n ** BigInt(at + 1)));
      }
    }
  }
  if (!parts.length) parts.push(ZERO);
  return negative ? parts.map(rneg) : parts;
}

/** The decimal places that write a rational exactly, when it has a short decimal (at most 6); undefined otherwise. */
export function rationalPlaces(value: Rational): number | undefined {
  let rest = value.d, twos = 0, fives = 0;
  while (rest % 2n === 0n) { rest /= 2n; twos += 1; }
  while (rest % 5n === 0n) { rest /= 5n; fives += 1; }
  if (rest !== 1n) return undefined;
  const places = Math.max(twos, fives);
  return places <= 6 ? places : undefined;
}

/** A part of a factor: usually one term; the rest of a long factor joined into its last part (§9) is several. */
export type Part = Term[];

/**
 * At most `most` parts a side (§3: 4, so 16 cells): the parts past the last kept one are joined into it, collected
 * (12,345 by place value: 10,000 + 2,000 + 300 + 45). Undefined when nothing was joined.
 */
export function joinParts(parts: readonly Part[], most = 4): Part[] | undefined {
  if (parts.length <= most) return undefined;
  return [...parts.slice(0, most - 1), collect(parts.slice(most - 1).flat())];
}

// --- Division ---

/** Lexical order on x then y: the leading term of an expression in long division. */
const lexFirst = (a: Pick<Term, "x" | "y">, b: Pick<Term, "x" | "y">) => b.x - a.x || b.y - a.y;

/**
 * Long division of one expression by another (§3 `side`): the quotient's terms in order and the remainder, collected.
 * Terms are ordered by the power of x, then of y, so one letter is the school's long division and two letters
 * (x² + 3xy + 2y² ÷ (x + y) = x + 2y) divide the same way. A divisor of 0 gives no quotient (the caller settles it).
 */
export function divideExpressions(area: readonly Term[], side: readonly Term[]): { quotient: Term[]; remainder: Term[] } {
  const divisor = collect(side).sort(lexFirst);
  if (!divisor.length) return { quotient: [], remainder: collect(area) };
  const lead = divisor[0]!;
  let rest = collect(area);
  const quotient: Term[] = [], remainder: Term[] = [];
  for (let guard = 0; rest.length && guard < 200; guard += 1) {
    const top = [...rest].sort(lexFirst)[0]!;
    if (top.x >= lead.x && top.y >= lead.y) {
      const step: Term = { coefficient: rdiv(top.coefficient, lead.coefficient), x: top.x - lead.x, y: top.y - lead.y };
      quotient.push(step);
      rest = collect([...rest, ...negate(divisor.map((term) => multiplyTerm(step, term)))]);
    } else {
      remainder.push(top);
      rest = rest.filter((term) => term !== top);
    }
  }
  return { quotient: collect(quotient).sort(lexFirst), remainder: collect(remainder) };
}

/**
 * A number divided by a number (§3 `side`): two whole numbers, the area at least 0 and the side more than 0, give a
 * whole quotient and a remainder (1,717 ÷ 13 = 132 r 1); any other two (decimals, fractions, a negative) give the exact
 * quotient and no remainder (7.5 ÷ 2 = 3.75). The quotient's strips are its place values (100 + 30 + 2).
 */
export function divideNumbers(area: Rational, side: Rational): { quotient: Rational; remainder: Rational; strips: Rational[] } {
  if (isZero(side)) return { quotient: ZERO, remainder: area, strips: [] };
  if (isInteger(area) && isInteger(side) && area.n >= 0n && side.n > 0n) {
    const q = area.n / side.n;
    const quotient = rational(q), remainder = rational(area.n - q * side.n);
    return { quotient, remainder, strips: isZero(quotient) ? [] : placeValueSplit(quotient) };
  }
  const quotient = rdiv(area, side);
  return { quotient, remainder: ZERO, strips: isZero(quotient) ? [] : placeValueSplit(quotient) };
}

// --- Factoring ---

const intGcd = (values: readonly bigint[]) => values.reduce((g, value) => bigGcd(g, value), 0n);

/**
 * The greatest common factor of an expression's terms: the whole-number gcd of the coefficients (1 when one is not a whole
 * number), negative when the first term is (−2x − 4 = −2(x + 2)), with the lowest power of x and of y they share.
 */
export function commonFactor(terms: readonly Term[]): Term {
  // As written (a sum of numbers keeps its parts: 24 + 36, never 60); an expression is collected by the caller.
  const list = terms.filter((term) => !isZero(term.coefficient));
  if (!list.length) return termOf(ONE);
  const whole = list.every((term) => isInteger(term.coefficient));
  let g = whole ? intGcd(list.map((term) => term.coefficient.n)) : 1n;
  if (g === 0n) g = 1n;
  if (list[0]!.coefficient.n < 0n) g = -g;
  return { coefficient: rational(g), x: Math.min(...list.map((term) => term.x)), y: Math.min(...list.map((term) => term.y)) };
}

export const isOne = (term: Term) => isConstant(term) && rcmp(term.coefficient, ONE) === 0;
export const divideTerm = (a: Term, b: Term): Term => ({ coefficient: rdiv(a.coefficient, b.coefficient), x: a.x - b.x, y: a.y - b.y });

function divisors(value: bigint): bigint[] {
  const size = babs(value);
  const out: bigint[] = [];
  for (let k = 1n; k * k <= size; k += 1n) if (size % k === 0n) { out.push(k); if (k * k !== size) out.push(size / k); }
  return out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * A quadratic trinomial (or a difference of squares) as two linear factors with whole-number coefficients (§3
 * `factor`): a u² + b uv + c v², where u is x or y and v is 1, or u is x and v is y (x² + 3xy + 2y² = (x + y)(x + 2y)).
 * Undefined when its terms are not such a quadratic or it does not factor over the integers (x² + x + 1).
 */
export function factorQuadratic(terms: readonly Term[]): [Term[], Term[]] | undefined {
  const list = collect(terms);
  if (list.length < 2 || !list.every((term) => isInteger(term.coefficient))) return undefined;
  const keys = new Set(list.map(keyOf));
  const shapes: Array<{ u: [number, number]; v: [number, number] }> = [
    { u: [1, 0], v: [0, 0] }, { u: [0, 1], v: [0, 0] }, { u: [1, 0], v: [0, 1] },
  ];
  for (const { u, v } of shapes) {
    const sq = (p: [number, number]): [number, number] => [2 * p[0], 2 * p[1]];
    const uu = sq(u), vv = sq(v), uv: [number, number] = [u[0] + v[0], u[1] + v[1]];
    const allowed = new Set([uu, uv, vv].map(([x, y]) => `${x},${y}`));
    if (![...keys].every((key) => allowed.has(key)) || !keys.has(`${uu[0]},${uu[1]}`) || !keys.has(`${vv[0]},${vv[1]}`)) continue;
    const coefficient = (p: [number, number]) => list.find((term) => term.x === p[0] && term.y === p[1])?.coefficient.n ?? 0n;
    const a = coefficient(uu), b = coefficient(uv), c = coefficient(vv);
    for (const p of divisors(a)) {
      const r = a / p;
      for (const size of divisors(c)) {
        for (const q of [size, -size]) {
          const s = c / q;
          if (p * s + q * r !== b) continue;
          const linear = (lead: bigint, rest: bigint): Term[] => [termOf(rational(lead), u[0], u[1]), termOf(rational(rest), v[0], v[1])].filter((term) => term.coefficient.n !== 0n);
          return [linear(p, q), linear(r, s)];
        }
      }
    }
    return undefined;
  }
  return undefined;
}

/** What `factor` finds (§3): the factors, and the rectangle they draw (its columns along the top, its rows down the side). */
export interface Factored {
  /**
   * `factored`: a common factor greater than 1, or two binomials, or both; `none`: no common factor and no two factors
   * over the integers (drawn unsplit, one cell); `single`: one term or one number, nothing to factor (drawn unsplit).
   */
  kind: "factored" | "none" | "single";
  /** The greatest common factor (1 when there is none). */
  gcf: Term;
  /** The factors as written, in order (12 and 2 + 3; 2, x + 2 and x + 3); empty for none and single. */
  factors: Term[][];
  columns: Part[];
  rows: Part[];
}

/**
 * The factors of a sum (§3 `factor`). Numbers (every term a number): the greatest common factor of the parts as written
 * (24 + 36 = 12 × (2 + 3)); whole numbers only, so a part that is not a whole number leaves gcf 1. Expressions: like
 * terms collected, the common factor taken out first, then a quadratic trinomial left inside factored into two
 * linear factors over the integers. With both, the common factor is drawn into the rows' factor (2x² + 10x + 12 is
 * drawn (x + 2) along the top and 2x + 6 down the side), so the cells still add up to the area.
 */
export function factorSum(area: readonly Term[]): Factored {
  const unsplit = (kind: "none" | "single", gcf: Term = termOf(ONE)): Factored => ({ kind, gcf, factors: [], columns: [collect(area)], rows: [[termOf(ONE)]] });
  if (allConstant(area)) {
    const parts = area.filter((term) => !isZero(term.coefficient));
    if (parts.length < 2) return unsplit("single");
    const g = commonFactor(parts);
    if (isOne(g) || !parts.every((term) => isInteger(term.coefficient))) return unsplit("none", isOne(g) ? g : termOf(ONE));
    const inner = parts.map((term) => divideTerm(term, g));
    return { kind: "factored", gcf: g, factors: [[g], inner], columns: inner.map((term) => [term]), rows: [[g]] };
  }
  const terms = collect(area);
  if (terms.length < 2) return unsplit("single");
  const g = commonFactor(terms);
  const inner = terms.map((term) => divideTerm(term, g));
  const pair = factorQuadratic(inner);
  if (pair) {
    const [first, second] = pair;
    return {
      kind: "factored", gcf: g, factors: isOne(g) ? [first, second] : [[g], first, second],
      columns: first.map((term) => [term]), rows: second.map((term) => [multiplyTerm(g, term)]),
    };
  }
  if (!isOne(g)) return { kind: "factored", gcf: g, factors: [[g], inner], columns: inner.map((term) => [term]), rows: [[g]] };
  return unsplit("none");
}

// --- Writing ---

/**
 * How numbers are written (§2): `decimal` when the lesson wrote decimals (2.65 split into 2 + 0.6 + 0.05; a value with
 * no short decimal is still a fraction); otherwise whole numbers and fractions in lowest terms (5/2), mixed (2 1/2)
 * for a number past 1 when the lesson wrote a mixed number.
 */
export interface NumberStyle { decimal?: boolean; mixed?: boolean }

/** Whole digits with a comma every three places from 1,000 (1,081; 12,345), as 0042 writes them. */
function groupDigits(digits: string): string {
  return digits.length < 4 ? digits : digits.replace(/\B(?=(\d{3})+(?!\d))/gu, ",");
}

/** A number as the cards write it: 1,081; −3; 0.65; 5/2; 1 1/2. */
export function numberText(value: Rational, style: NumberStyle = {}): string {
  const minus = value.n < 0n ? "−" : "";
  const size = rabs(value);
  if (size.d === 1n) return `${minus}${groupDigits(size.n.toString())}`;
  const places = style.decimal ? rationalPlaces(size) : undefined;
  if (places !== undefined) {
    const whole = size.n / size.d;
    const rest = ((size.n - whole * size.d) * 10n ** BigInt(places)) / size.d;
    return `${minus}${groupDigits(whole.toString())}.${rest.toString().padStart(places, "0").replace(/0+$/u, "")}`;
  }
  if (style.mixed && size.n > size.d) {
    const whole = size.n / size.d;
    return `${minus}${groupDigits(whole.toString())} ${size.n - whole * size.d}/${size.d}`;
  }
  return `${minus}${size.n}/${size.d}`;
}

const SUPERSCRIPT: Readonly<Record<number, string>> = { 2: "²", 3: "³", 4: "⁴" };
const power = (letter: string, n: number) => (n <= 0 ? "" : n === 1 ? letter : `${letter}${SUPERSCRIPT[n] ?? `^${n}`}`);
/** A term's letters: x², xy, y², x²y. */
export const lettersOf = (term: Pick<Term, "x" | "y">): string => `${power("x", term.x)}${power("y", term.y)}`;

/**
 * One term as the cards write it (§2): 3x, −x, x², 5/2, (1/2)x; the coefficient 1 left out before letters. A fraction
 * before letters is put in brackets, so (1/2)x is never read as 1/(2x).
 */
export function termText(term: Term, style: NumberStyle = {}): string {
  const letters = lettersOf(term);
  if (!letters) return numberText(term.coefficient, style);
  const c = term.coefficient;
  if (c.d === 1n && babs(c.n) === 1n) return `${c.n < 0n ? "−" : ""}${letters}`;
  const number = numberText(rabs(c), { ...style, mixed: false });
  const written = number.includes("/") ? `(${number})` : number;
  return `${c.n < 0n ? "−" : ""}${written}${letters}`;
}

/** An expression in the order given: 3x + 2 − x − 5; x² + 5x + 6; 0 when it has no terms (or only terms of 0). */
export function expressionText(terms: readonly Term[], style: NumberStyle = {}): string {
  const list = terms.filter((term) => !isZero(term.coefficient));
  if (!list.length) return "0";
  return list.map((term, index) => {
    if (!index) return termText(term, style);
    return term.coefficient.n < 0n ? ` − ${termText({ ...term, coefficient: rneg(term.coefficient) }, style)}` : ` + ${termText(term, style)}`;
  }).join("");
}

/** An expression in brackets when it has more than one term: (x + 2), 3x, (2 + 3). */
export function bracketed(terms: readonly Term[], style: NumberStyle = {}): string {
  const text = expressionText(terms, style);
  return terms.filter((term) => !isZero(term.coefficient)).length > 1 ? `(${text})` : text;
}

/**
 * Factors written as a product (§3): numbers with ×, each sum in brackets (47 × 23; 12 × (2 + 3)); expressions side by
 * side before a bracket (2(x + 2)(x + 3); 3x(2x + 3)) and with × otherwise ((x + 2) × 3).
 */
export function productText(factors: ReadonlyArray<readonly Term[]>, style: NumberStyle = {}): string {
  const numbers = factors.every((factor) => allConstant(factor));
  return factors.map((factor, index) => {
    const text = bracketed(factor, style);
    if (!index) return text;
    return !numbers && text.startsWith("(") ? text : ` × ${text}`;
  }).join("");
}

/** A sum of partial products in order, each written as it is (800 + 140 + 120 + 21; x² + 2x + 3x + 6; 6 − 4x). */
export function sumText(parts: ReadonlyArray<readonly Term[]>, style: NumberStyle = {}): string {
  return parts.map((part, index) => {
    const list = collect(part);
    if (list.length > 1) return `${index ? " + " : ""}(${expressionText(list, style)})`;
    const term = list[0] ?? termOf(ZERO);
    if (!index) return termText(term, style);
    return term.coefficient.n < 0n ? ` − ${termText({ ...term, coefficient: rneg(term.coefficient) }, style)}` : ` + ${termText(term, style)}`;
  }).join("");
}

/** A term as JSON for a picture (language-free): its coefficient as the card writes it, and its powers. */
export const termJson = (term: Term) => ({ n: term.coefficient.n.toString(), d: term.coefficient.d.toString(), x: term.x, y: term.y });
export const termFromJson = (json: { n: string; d: string; x: number; y: number }): Term => ({ coefficient: rational(BigInt(json.n), BigInt(json.d)), x: json.x, y: json.y });
