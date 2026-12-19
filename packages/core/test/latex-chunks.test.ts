import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import corpus from "./fixtures/latex-corpus.json" with { type: "json" };
import {
  changedLatexAtoms,
  chunkLatex,
  latexTwinSource,
  resolveLatexTarget,
  type LatexChunks,
  type LatexUnit,
} from "../src/latex-chunks.js";
import { LATEX_ALLOWLIST_COUNTS, LATEX_COMMANDS, LATEX_KATEX_VERSION } from "../src/latex-allowlist.js";

const chunks = (source: string): LatexChunks => {
  const result = chunkLatex(source);
  assert.ok(result.ok, `${source} should chunk: ${result.ok ? "" : `${result.reason} ${result.detail ?? ""}`}`);
  return result.chunks;
};
const keys = (source: string): string[] => chunks(source).units.map((unit) => unit.key);
const refusal = (source: string): string | undefined => {
  const result = chunkLatex(source);
  return result.ok ? undefined : result.reason;
};
const describe = (unit: LatexUnit): string => `${unit.key}|${unit.atom}|${unit.path}|${unit.part}`;

test("the allow-list module is the one derived from the installed KaTeX", () => {
  // Executes KaTeX's TypeScript source with Node's type stripping (scripts/derive-latex-allowlist.mjs --check).
  execFileSync(process.execPath, [resolve(process.cwd(), "scripts/derive-latex-allowlist.mjs"), "--check"], { stdio: "pipe" });
  assert.equal(LATEX_KATEX_VERSION, "0.18.1");
  assert.deepEqual(LATEX_ALLOWLIST_COUNTS, {
    katexFunctions: 310, katexMacros: 337, katexMathSymbols: 1488, katexEnvironments: 33,
    writableCommands: 914, writableTwoTierOnly: 109, mathChars: 998, charMacros: 59, textCommands: 355,
    internal: 52, excluded: 89,
  });
});

test("corpus coverage and refusals are frozen (two-tier closure)", () => {
  const lines = corpus as string[];
  const reasons: Record<string, number> = {};
  let chunked = 0;
  for (const line of lines) {
    const result = chunkLatex(line);
    if (result.ok) chunked += 1;
    else reasons[result.reason] = (reasons[result.reason] ?? 0) + 1;
  }
  assert.equal(lines.length, 1967);
  assert.equal(chunked, 1923);
  assert.deepEqual(reasons, { environment: 34, "multi-line": 8, "script-in-text": 1, "unbalanced-braces": 1 });
  assert.equal(refusal("6.\\text{___}"), "script-in-text");
  assert.equal(refusal("V = 30 \\text{ cm} \\times 20 \\text{ cm} \\times 12 \\text{ cm"), "unbalanced-braces");
});

test("internals are reachable only through KaTeX's own expansions (ruling T1-a)", () => {
  for (const line of ["a \\quad b", "x \\neq 0", "p \\implies q", "a \\, b \\; c \\! d", "x \\ne y", "a \\qquad b", "\\hspace{1em} x", "a \\iff b", "x \\notin A"]) {
    assert.ok(chunkLatex(line).ok, line);
  }
  for (const [line, reason] of [
    ["a \\hskip1em b", "internal-command"], ["a \\kern1em b", "internal-command"], ["a \\mkern3mu b", "internal-command"],
    ["a \\mskip3mu b", "internal-command"], ["x \\relax", "internal-command"], ["\\tmspace+{1em}{x}", "internal-command"],
    ["\\TextOrMath{a}{b}", "internal-command"], ["\\html@mathml{a}{b}", "internal-command"], ["\\char\"41", "excluded-command"],
    ["\\raisebox{1em}{x}", "excluded-command"], ["\\text{a \\hskip1em b}", "internal-command"],
  ] as const) {
    assert.equal(refusal(line), reason, line);
  }
  assert.equal(LATEX_COMMANDS["\\quad"]?.twoTier, true);
  assert.equal(LATEX_COMMANDS["\\hskip"], undefined);
});

test("TeX reads single-token arguments: boundary cases", () => {
  assert.deepEqual(chunks("x^12").units.map(describe), ["x|0|r-0|base", "^1|0|r-0s0-0|whole", "2|1|r-1|whole"]);
  assert.deepEqual(chunks("x^12").atomKeys, ["x^{1}", "2"]);
  assert.deepEqual(chunks("\\frac12x").units.map(describe), ["\\frac|0|r-0|fracline", "1|0|r-0a0-0|whole", "2|0|r-0a1-0|whole", "x|1|r-1|whole"]);
  assert.deepEqual(chunks("\\frac12x").atomKeys, ["\\frac{1}{2}", "x"]);
  assert.deepEqual(keys("\\sqrt2x"), ["\\sqrt", "2", "x"]);
  // Primes are superscripts of their base, one unit each, boxed by one wrapped element.
  assert.deepEqual(chunks("f''^2 + f'(x)").units.map(describe), [
    "f|0|r-0|base", "^'|0|r-0p|whole", "^'|0|r-0p|whole", "^2|0|r-0s0-0|whole", "+|1|r-1|whole",
    "f|2|r-2|base", "^'|2|r-2p|whole", "(|3|r-3|whole", "x|4|r-4|whole", ")|5|r-5|whole",
  ]);
  assert.equal(latexTwinSource(chunks("f'"), (path) => `[${path}]`), "\\htmlId{[r-0]}{f^{\\htmlId{[r-0p]}{\\prime}}}");
  assert.deepEqual(chunks("\\left. \\frac{dy}{dx} \\right|_{x=0}").units.map(describe), [
    "\\left.|0|r-0|open", "\\frac|0|r-0i-0|fracline", "d|0|r-0i-0a0-0|whole", "y|0|r-0i-0a0-1|whole", "d|0|r-0i-0a1-0|whole",
    "x|0|r-0i-0a1-1|whole", "\\right||0|r-0|close", "_x|0|r-0s0-0|whole", "_=|0|r-0s0-1|whole", "_0|0|r-0s0-2|whole",
  ]);
  assert.deepEqual(chunks("\\left\\{ x \\middle| x > 0 \\right\\}").units.map((unit) => `${unit.key}|${unit.part}`), [
    "\\left\\{|open", "x|whole", "\\middle||middle", "x|whole", ">|whole", "0|whole", "\\right\\}|close",
  ]);
  assert.deepEqual(chunks("\\sqrt[3]{x}").units.map(describe), ["\\sqrt|0|r-0|radical", "x|0|r-0a0-0|whole"]);
  assert.deepEqual(keys("a \\xrightarrow[a]{b} c"), ["a", "\\xrightarrow[a]{b}", "c"]);
  // Text arguments are not tokenized inside, and keep their source spacing.
  assert.deepEqual(keys("x = 3 \\text{ apples, so } y"), ["x", "=", "3", "\\text{ apples, so }", "y"]);
  assert.deepEqual(keys("x² + y₁"), ["x", "^2", "+", "y", "_1"]);
  assert.deepEqual(keys("\\sum\\limits_{i=1}^n i"), ["\\sum", "_i", "_=", "_1", "^n", "i"]);
  // Source spacing in math never changes a key.
  assert.deepEqual(chunks("x^\\alpha  = \\vec{ AB}").atomKeys, chunks("x^{\\alpha}=\\vec{AB}").atomKeys);
});

test("\\dots takes KaTeX's form from the next token, and spacing carries no unit", () => {
  const twin = (source: string) => latexTwinSource(chunks(source), () => "i");
  assert.match(twin("a_1, \\dots, a_n"), /\\htmlId\{i\}\{\\ldots\}/u);
  assert.match(twin("a_1 + \\dots + a_n"), /\\htmlId\{i\}\{\\@cdots\}/u);
  assert.match(twin("(1 + \\cdots)"), /\\htmlId\{i\}\{\\@cdots\\,\}/u);
  assert.deepEqual(chunks("\\dots\\dots 2").atomKeys, ["\\dots \\dots", "2"]);
  const spaced = chunks("a \\quad b");
  assert.deepEqual(spaced.atomKeys, ["a", "b"]);
  assert.deepEqual(spaced.atomIndexes, [0, 2]);
  assert.deepEqual(spaced.units.map((unit) => unit.atom), [0, 2]);
});

test("a numeral is one unit even when a script attaches (ruling T3-b)", () => {
  const line = chunks("360^\\circ \\div 12 = 30^\\circ");
  assert.deepEqual(line.units.map(describe), [
    "360|0|r-0|base", "^\\circ|0|r-0s0-0|whole", "\\div|1|r-1|whole", "12|2|r-2|whole", "=|3|r-3|whole",
    "30|4|r-4|base", "^\\circ|4|r-4s0-0|whole",
  ]);
  assert.deepEqual(resolveLatexTarget(line, "360")?.map(describe), ["360|0|r-0|base"]);
  assert.deepEqual(resolveLatexTarget(line, "30^\\circ")?.map(describe), ["30|4|r-4|base", "^\\circ|4|r-4s0-0|whole"]);
  assert.equal(resolveLatexTarget(line, "36"), undefined);
  assert.equal(latexTwinSource(line, (path) => path).startsWith("\\htmlId{r-0}{360^{\\htmlId{r-0s0-0}{\\circ}}}"), true);
  assert.deepEqual(keys("1.25 + 10^{-3} + x_{12} + 1.2.3"), ["1.25", "+", "10", "^-", "^3", "+", "x", "_12", "+", "1.2", ".", "3"]);
});

// The synthetic fixture's three cases (decision 0046): lines in write order, with targets and continues pairs.
const ALGEBRA = {
  A: "2^m = 3 \\Rightarrow m = \\log_2 3",
  B: "3^n = 4 \\Rightarrow n = \\log_3 4",
  C: "mn = \\log_2 3 \\cdot \\log_3 4",
  D: "mn = \\frac{\\lg 3}{\\lg 2} \\cdot \\frac{\\lg 4}{\\lg 3}",
  E: "mn = \\frac{\\lg 4}{\\lg 2} = 2",
};
const PHYSICS = { A: "v = v_0 + at", B: "E_k = \\frac{1}{2}mv^2", C: "E_k = \\frac{1}{2}m(v_0 + at)^2" };
const TRIG = {
  A: "\\sin^2\\theta + \\cos^2\\theta = 1",
  B: "\\frac{\\sin^2\\theta}{\\cos^2\\theta} + \\frac{\\cos^2\\theta}{\\cos^2\\theta} = \\frac{1}{\\cos^2\\theta}",
  C: "\\tan^2\\theta + 1 = \\sec^2\\theta",
};

test("every target of the synthetic fixture resolves as the design's check says", () => {
  const cases: Array<[string, string, number, number, string[]]> = [
    [ALGEBRA.A, "\\log_2 3", 1, 7, ["\\log", "_2", "3"]],
    [ALGEBRA.C, "\\log_2 3", 1, 3, ["\\log", "_2", "3"]],
    [ALGEBRA.D, "\\lg 3", 1, 4, ["\\lg", "3"]],
    [ALGEBRA.D, "\\lg 3", 2, 12, ["\\lg", "3"]],
    [ALGEBRA.E, "= 2", 1, 8, ["=", "2"]],
    [PHYSICS.C, "\\frac{1}{2}m", 1, 3, ["\\frac", "1", "2", "m"]],
    [PHYSICS.A, "v_0 + at", 1, 2, ["v", "_0", "+", "a", "t"]],
    [PHYSICS.C, "v_0 + at", 1, 8, ["v", "_0", "+", "a", "t"]],
    [TRIG.A, "\\sin^2\\theta", 1, 0, ["\\sin", "^2", "\\theta"]],
    [TRIG.B, "\\sin^2\\theta", 1, 1, ["\\sin", "^2", "\\theta"]],
    [TRIG.C, "\\tan^2\\theta", 1, 0, ["\\tan", "^2", "\\theta"]],
    [TRIG.C, "\\sec^2\\theta", 1, 6, ["\\sec", "^2", "\\theta"]],
  ];
  for (const [source, text, nth, at, expected] of cases) {
    const line = chunks(source);
    const found = resolveLatexTarget(line, text, nth);
    assert.ok(found, `${text} (nth ${nth}) in ${source}`);
    assert.deepEqual(found.map((unit) => unit.key), expected, source);
    assert.equal(line.units.indexOf(found[0]!), at, `${text} in ${source}`);
  }
  // \log_2 3 matches only a \log with subscript 2.
  assert.equal(resolveLatexTarget(chunks(ALGEBRA.B), "\\log_2 3"), undefined);
  // A target inside a \frac numerator is chunked recursively: its own boxes.
  assert.deepEqual(resolveLatexTarget(chunks(TRIG.B), "\\sin^2\\theta")!.map((unit) => unit.path), ["r-0a0-0", "r-0a0-0s0-0", "r-0a0-1"]);
});

test("continues highlights new top-level atoms (H1-a), and none when nothing is kept or nothing is new (D6-b)", () => {
  const changed = (previous: string, next: string): string[] | undefined => {
    const b = chunks(next);
    return changedLatexAtoms(chunks(previous), b)?.map((index) => b.atomKeys[b.atomIndexes.indexOf(index)]!);
  };
  assert.deepEqual(changed(ALGEBRA.C, ALGEBRA.D), ["\\frac{\\lg 3}{\\lg 2}", "\\frac{\\lg 4}{\\lg 3}"]);
  assert.deepEqual(changed(ALGEBRA.D, ALGEBRA.E), ["\\frac{\\lg 4}{\\lg 2}", "=", "2"]);
  assert.deepEqual(changed(PHYSICS.B, PHYSICS.C), ["(", "v_{0}", "+", "a", "t", ")^{2}"]);
  assert.deepEqual(changed(TRIG.B, TRIG.C), ["\\tan^{2}", "\\theta", "1", "\\sec^{2}", "\\theta"]);
  // Indexes are into chunks.atoms (spacing included).
  assert.deepEqual(changedLatexAtoms(chunks("a = b"), chunks("a \\quad = c")), [3]);
  assert.equal(changedLatexAtoms(chunks("x + y"), chunks("p - q")), undefined);
  assert.equal(changedLatexAtoms(chunks(ALGEBRA.E), chunks(ALGEBRA.E)), undefined);
  assert.equal(changedLatexAtoms(chunks("a = b + c"), chunks("a = b")), undefined);
  // Equally long matches: the one keeping the relation sign wins, so an unchanged = is not lit.
  assert.deepEqual(changed("F = m a", "a = F / m"), ["a", "F", "/"]);
  assert.deepEqual(changed("x \\leq y + 1", "y \\leq x + 1"), ["y", "x"]);
});

test("the fixture's negative cases", () => {
  // The board at the algebra case's first moment, after it writes C (A and B earlier; D and E later).
  const board = new Map([["A", ALGEBRA.A], ["B", ALGEBRA.B], ["C", ALGEBRA.C]]);
  const later = new Set(["D", "E"]);
  const mark = (line: string, text: string, nth = 1): string => {
    const source = line === "last" ? ALGEBRA.C : board.get(line);
    if (source === undefined) return later.has(line) ? "mark_line_not_yet_written" : "mark_line_unknown";
    const result = chunkLatex(source);
    if (!result.ok) return "skipped";
    if (!resolveLatexTarget(result.chunks, text, 1)) return "mark_text_not_found";
    return resolveLatexTarget(result.chunks, text, nth) ? "resolves" : "mark_nth_beyond";
  };
  assert.equal(mark("Z", "x"), "mark_line_unknown");
  assert.equal(mark("D", "x"), "mark_line_not_yet_written");
  assert.equal(mark("last", "\\cos x"), "mark_text_not_found");
  assert.equal(mark("A", "3", 5), "mark_nth_beyond");
  assert.equal(mark("A", "3", 2), "resolves");
  assert.equal(refusal("\\begin{cases} x = 1 \\\\ y = 2 \\end{cases}"), "environment");
  assert.equal(refusal("x = 1"), undefined); // continues with no line before: Coach drops continues; the line chunks
  assert.equal(refusal("\\htmlId{oll-m3-x1}{x} = 1"), "unsafe-command");
  assert.equal(resolveLatexTarget(chunks(ALGEBRA.A), "\\begin{cases} x \\end{cases}"), undefined);
  assert.equal(resolveLatexTarget(chunks(ALGEBRA.A), "3", 0), undefined);
  assert.equal(resolveLatexTarget(chunks(ALGEBRA.A), " "), undefined);
});

// The 18 hostile commands of the security check, each in 12 positions.
const HOSTILE: Record<string, string> = {
  "\\href": "\\href{javascript:alert(1)}{x}", "\\url": "\\url{https://example.invalid/}", "\\htmlStyle": "\\htmlStyle{color:red}{x}",
  "\\htmlClass": "\\htmlClass{injected}{x}", "\\htmlData": "\\htmlData{foo=bar}{x}", "\\includegraphics": "\\includegraphics[height=1em]{x.png}",
  "\\def": "\\def\\x{1}\\x", "\\newcommand": "\\newcommand{\\x}{1}\\x", "\\let": "\\let\\x=y\\x",
  "\\htmlId": "\\htmlId{lm0123456789abcdefghij-0}{x}", "\\gdef": "\\gdef\\x{1}", "\\renewcommand": "\\renewcommand{\\x}{1}",
  "\\raisebox": "\\raisebox{1em}{x}", "\\char": "\\char\"41", "\\verb": "\\verb|x|", "\\begin": "\\begin{matrix}a\\end{matrix}",
  "\\expandafter": "\\expandafter x", "\\bgroup": "\\bgroup x\\egroup",
};
const PLACES: Array<(h: string) => string> = [
  (h) => `y = ${h} + 1`, (h) => `\\text{a ${h}}`, (h) => `\\text{a $${h}$}`, (h) => `\\sqrt[${h}]{2}`, (h) => `x^{${h}}`,
  (h) => `\\frac{${h}}{2}`, (h) => `\\left( ${h} \\right)`, (h) => `\\operatorname{${h}}`, (h) => `\\textcolor{red}{${h}}`,
  (h) => `\\boxed{${h}}`, (h) => `a \\xrightarrow[${h}]{f} b`, (h) => `\\vec{${h}}`,
];

test("hostile commands are refused wherever they sit, and a forged \\htmlId never chunks", () => {
  let lines = 0;
  for (const [command, hostile] of Object.entries(HOSTILE)) {
    for (const place of PLACES) {
      const line = place(hostile);
      lines += 1;
      assert.equal(chunkLatex(line).ok, false, `${command}: ${line}`);
    }
  }
  assert.equal(lines, 216);
  for (const command of ["\\href", "\\url", "\\htmlStyle", "\\htmlClass", "\\htmlData", "\\htmlId", "\\includegraphics", "\\def", "\\newcommand", "\\let", "\\gdef"]) {
    assert.equal(refusal(`y = ${HOSTILE[command]} + 1`), "unsafe-command", command);
  }
  const forged = "\\htmlId{lm0123456789abcdefghij-0}";
  for (const line of [`${forged}{x} + 1`, `\\frac{${forged}{1}}{2}`, `x^{${forged}{2}}`, `\\text{${forged}{x}}`, `\\sqrt[${forged}{3}]{x}`, `\\left(${forged}{x}\\right)`]) {
    assert.equal(refusal(line), "unsafe-command", line);
  }
});

test("every unit's element is wrapped once in the twin, and atoms index chunks.atoms", () => {
  for (const line of (corpus as string[]).slice(0, 400)) {
    const result = chunkLatex(line);
    if (!result.ok) continue;
    const paths: string[] = [];
    const twin = latexTwinSource(result.chunks, (path) => { paths.push(path); return `id${paths.length - 1}`; });
    assert.equal(new Set(paths).size, paths.length, line);
    for (const unit of result.chunks.units) {
      assert.ok(paths.includes(unit.path), `${line}: ${describe(unit)}`);
      assert.ok(result.chunks.atomIndexes.includes(unit.atom), `${line}: ${describe(unit)}`);
    }
    assert.equal((twin.match(/\\htmlId\{/gu) ?? []).length, paths.length, line);
  }
});
