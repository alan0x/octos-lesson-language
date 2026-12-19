// Derives packages/core/src/latex-allowlist.ts from KaTeX's own source: src/symbols.ts, src/functions/*.ts, src/macros.ts
// (and environments.ts, unicode tables). The source is copied to a temporary directory and EXECUTED with Node's
// TypeScript type stripping (a resolve hook adds the missing ".ts" extensions), so every table is KaTeX's real runtime
// registry. Static scans are used only for (a) which file registered a name and (b) four constants KaTeX does not
// export (the delimiter Set and delimiterSizes classes in delimsizing.ts, the \dots tables in macros.ts).
//
//   node scripts/derive-latex-allowlist.mjs                 writes packages/core/src/latex-allowlist.ts
//   node scripts/derive-latex-allowlist.mjs --check         exits 1 when the committed module differs
//   node scripts/derive-latex-allowlist.mjs --katex <dir>   derives from another KaTeX package directory
//   node scripts/derive-latex-allowlist.mjs --out <file>    writes the module elsewhere
//
// Closure (owner ruling T1-a, two tiers): a macro is writable when its expansion uses only writable commands or KaTeX
// internals (tier B, expansion-only); \char and \raisebox are admitted only inside built-in expansions with constant
// arguments. A model line may never contain a tier-B command or an excluded one.
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { register } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const argv = process.argv.slice(2);
const option = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const REPO = fileURLToPath(new URL("..", import.meta.url));
const KATEX_PKG = option("--katex") ?? join(REPO, "node_modules", "katex");
const OUT = option("--out") ?? join(REPO, "packages", "core", "src", "latex-allowlist.ts");
const CHECK = argv.includes("--check");

const version = JSON.parse(readFileSync(join(KATEX_PKG, "package.json"), "utf8")).version;
// Node refuses type stripping under node_modules, so the source is executed from a temporary copy.
const tmp = mkdtempSync(join(tmpdir(), "katex-src-"));
const SRC = pathToFileURL(`${tmp}/`);
let module;
try {
  cpSync(join(KATEX_PKG, "src"), tmp, { recursive: true });
  register(new URL("./katex-source-hooks.mjs", import.meta.url).href);
  module = await derive();
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (CHECK) {
  let committed = "";
  try { committed = readFileSync(OUT, "utf8"); } catch { /* missing counts as different */ }
  if (committed !== module) {
    console.error(`[derive-latex-allowlist] ${OUT} differs from the module derived from KaTeX ${version}; run node scripts/derive-latex-allowlist.mjs`);
    process.exit(1);
  }
  console.log(`[derive-latex-allowlist] ${OUT} matches KaTeX ${version}`);
} else {
  writeFileSync(OUT, module);
  console.log(`[derive-latex-allowlist] wrote ${OUT} from KaTeX ${version}`);
}

async function derive() {
  const load = async (rel) => import(new URL(rel, SRC).href);
  const functions = (await load("functions.ts")).default;
  const macros = (await load("macros.ts")).default;
  const symbols = (await load("symbols.ts")).default;
  const { supportedCodepoint } = await load("unicodeScripts.ts");
  const unicodeSymbols = (await load("unicodeSymbols.js")).default;
  const { uSubsAndSups, unicodeSubRegEx } = await load("unicodeSupOrSub.ts");
  const environments = (await load("environments.ts")).default;

  // Ranges where KaTeX's supportedCodepoint() is true (its scriptData table is not exported).
  const supportedBlocks = [];
  for (let cp = 0, start = -1; cp <= 0x110000; cp++) {
    const ok = cp < 0x110000 && supportedCodepoint(cp);
    if (ok && start < 0) start = cp;
    if (!ok && start >= 0) { supportedBlocks.push([start, cp - 1]); start = -1; }
  }

  // ---------- static scans ----------
  const read = (rel) => readFileSync(new URL(rel, SRC), "utf8");
  const jsStr = (s) => JSON.parse(`"${s.replace(/"/gu, '\\"').replace(/\\'/gu, "'")}"`);
  const strLits = (text) => [...text.matchAll(/"((?:[^"\\]|\\.)*)"/gu)].map((m) => JSON.parse(`"${m[1]}"`));
  /** String literals of a JS array starting at text[i] (just after its "["), string-aware, until the closing "]". */
  function arrayStrings(text, i) {
    const out = [];
    while (i < text.length) {
      const c = text[i];
      if (c === "]") return out;
      if (c === '"' || c === "'") {
        let j = i + 1; while (text[j] !== c) j += text[j] === "\\" ? 2 : 1;
        out.push(c === '"' ? JSON.parse(text.slice(i, j + 1)) : jsStr(text.slice(i + 1, j))); i = j + 1; continue;
      }
      if (c === "/" && text[i + 1] === "/") { i = text.indexOf("\n", i); continue; }
      i++;
    }
    return out;
  }
  /** name -> file that registered it (functions: `names: [...]` arrays; macros: defineMacro("name", ...)). */
  const fnFile = {}, macroFile = {};
  const files = [...readdirSync(new URL("functions/", SRC)).filter((f) => f.endsWith(".ts")).sort().map((f) => `functions/${f}`),
    ...readdirSync(new URL("environments/", SRC)).filter((f) => f.endsWith(".ts")).sort().map((f) => `environments/${f}`), "macros.ts"];
  for (const f of files) {
    const text = read(f);
    for (const m of text.matchAll(/names:\s*\[/gu)) for (const n of arrayStrings(text, m.index + m[0].length)) fnFile[n] ??= f;
    for (const m of text.matchAll(/defineMacro\(\s*"((?:[^"\\]|\\.)*)"/gu)) macroFile[JSON.parse(`"${m[1]}"`)] ??= f;
  }
  // Names built from a const array (op.ts singleCharBigOps, sizing.ts sizeFuncs): the file that registered the other
  // names of the same node type.
  const typeFile = {};
  for (const f of files) for (const m of read(f).matchAll(/defineFunction\(\{\s*type:\s*"([^"]+)"/gu)) typeFile[m[1]] ??= f;
  for (const [n, sp] of Object.entries(functions)) if (fnFile[n]) typeFile[sp.type] ??= fnFile[n];
  for (const [n, sp] of Object.entries(functions)) if (!fnFile[n]) fnFile[n] = typeFile[sp.type] ?? `?(${sp.type})`;
  const unattributed = Object.entries(fnFile).filter(([, f]) => f.startsWith("?"));
  if (unattributed.length) throw new Error(`unattributed functions: ${unattributed.map(([n]) => n).join(" ")}`);
  for (const n of Object.keys(macros)) macroFile[n] ??= "?";
  const delimsizing = read("functions/delimsizing.ts");
  const delimiters = strLits(/const delimiters = new Set\(\[([\s\S]*?)\]\);/u.exec(delimsizing)[1]);
  const delimMclass = Object.fromEntries([...delimsizing.matchAll(/"((?:[^"\\]|\\.)*)"\s*:\s*\{mclass:\s*"m(\w+)"/gu)].map((m) => [JSON.parse(`"${m[1]}"`), m[2]]));
  const macrosSrc = read("macros.ts");
  const objLit = (name) => Object.fromEntries([...new RegExp(`const ${name}[^=]*=\\s*\\{([\\s\\S]*?)\\n\\};`, "u").exec(macrosSrc)[1]
    .matchAll(/'((?:[^'\\]|\\.)*)'\s*:\s*('((?:[^'\\]|\\.)*)'|true)/gu)].map((m) => [jsStr(m[1]), m[3] !== undefined ? jsStr(m[3]) : true]));
  const dotsByToken = objLit("dotsByToken"), spaceAfterDots = objLit("spaceAfterDots");
  const dotsbGroups = strLits(/const dotsbGroups = new Set\(\[([^\]]*)\]\)/u.exec(macrosSrc)[1].replace(/'/gu, '"'));

  // ---------- exclusions: every one has a reason ----------
  const FILE_EXCLUDED = {
    "functions/href.ts": "unsafe: link/URL (trust-gated in KaTeX)",
    "functions/html.ts": "unsafe: sets HTML id/class/style/data attributes (trust-gated); engine-only",
    "functions/includegraphics.ts": "unsafe: loads an image URL (trust-gated)",
    "functions/def.ts": "unsafe: macro definition or assignment",
    "functions/verb.ts": "not a formula: verbatim text bypasses tokenization",
    "functions/raisebox.ts": "owner-listed: arbitrary vertical shift",
    "functions/char.ts": "owner-listed: raw character code",
    "functions/cr.ts": "multi-line: line break",
    "functions/environment.ts": "environment: multi-row",
    "environments/cd.ts": "environment: commutative-diagram helpers",
    "environments/array.ts": "environment: multi-row",
    "functions/math.ts": "math-mode switch: not valid inside a math line",
    "functions/sizing.ts": "not chunkable: group-scoped size declaration",
    "functions/styling.ts": "not chunkable: group-scoped style declaration",
  };
  const NAME_EXCLUDED = {
    "\\color": "not chunkable: group-scoped colour declaration (\\textcolor{c}{x} is writable)",
    "\\rm": "not chunkable: group-scoped font declaration", "\\sf": "not chunkable: group-scoped font declaration",
    "\\tt": "not chunkable: group-scoped font declaration", "\\bf": "not chunkable: group-scoped font declaration",
    "\\it": "not chunkable: group-scoped font declaration", "\\cal": "not chunkable: group-scoped font declaration",
    "\\noexpand": "unsafe: expansion control", "\\expandafter": "unsafe: expansion control",
    "\\char": "owner-listed: raw character code",
    "\\newcommand": "unsafe: macro definition", "\\renewcommand": "unsafe: macro definition", "\\providecommand": "unsafe: macro definition",
    "\\message": "not a formula: console output", "\\errmessage": "not a formula: console output", "\\show": "not a formula: console output",
    "\\tag": "not a formula: equation tag", "\\tag@paren": "not a formula: equation tag", "\\tag@literal": "not a formula: equation tag",
    "\\bgroup": "brace alias: hides group structure", "\\egroup": "brace alias: hides group structure",
    "\\rq": "expands to a script token (')", "\\lq": "expands to a character math mode rejects (`)",
    "\\url": "unsafe: link/URL (trust-gated in KaTeX)",
    "\\rule": "not a formula glyph: filled box",
  };
  const INFIX_REASON = "not chunkable: infix operator restructures the enclosing group (\\frac and \\binom are writable)";
  // Tier B (expansion-only): KaTeX internals its own built-in expansions use, which a model line may not contain.
  const EXPANSION_ONLY = {
    "\\relax": "no-op internal", "\\TextOrMath": "internal conditional", "\\tmspace": "internal helper of \\, \\: \\; \\!",
    "\\DOTSB": "no-op marker", "\\DOTSI": "no-op marker", "\\DOTSX": "no-op marker",
    "\\mathchoice": "internal style switch (\\colon, \\bmod, \\pmod)",
    "\\html@mathml": "internal: HTML and MathML branches", "\\rule": "filled box (the \\vdots strut)",
    "$": "math switch inside \\boxed", "\\displaystyle": "style inside \\boxed",
    "\\scriptsize": "size inside built-in symbol bodies", "\\tiny": "size inside built-in symbol bodies", "\\normalsize": "size inside \\dddot",
    "\\scriptstyle": "style inside \\TeX and \\LaTeX", "\\rm": "font inside \\bmod and \\pmod",
    // TeX glue and kern primitives (owner ruling T1-a names \hskip): \quad and \hspace reach them only by expansion.
    "\\hskip": "TeX glue primitive (inside \\quad, \\hspace)", "\\kern": "TeX kern primitive", "\\mkern": "TeX kern primitive",
    "\\mskip": "TeX glue primitive",
  };
  // Owner-listed commands admitted ONLY inside KaTeX's built-in expansions with constant arguments.
  const OWNER_LISTED_CONST_OK = new Set(["\\char", "\\raisebox"]);
  // Function-bodied macros have no body string to check: the one hand-written table.
  const FUNC_MACROS = {
    "\\dots": { tier: "A", lookahead: "dots", cls: "inner" }, "\\dotso": { tier: "A", lookahead: "dotso", cls: "inner" },
    "\\dotsc": { tier: "A", lookahead: "dotsc", cls: "inner" }, "\\cdots": { tier: "A", lookahead: "cdots", cls: "inner" },
    "\\@firstoftwo": { tier: "B", why: "internal argument selector" }, "\\@secondoftwo": { tier: "B", why: "internal argument selector" },
    "\\@ifnextchar": { tier: "B", why: "internal lookahead conditional" }, "\\TextOrMath": { tier: "B", why: "internal mode conditional" },
    "\\bra@ket": { tier: "B", args: 5, why: "internal helper of \\Braket" }, "\\bra@set": { tier: "B", args: 5, why: "internal helper of \\Set and \\set" },
    "\\noexpand": { tier: "X" }, "\\expandafter": { tier: "X" }, "\\char": { tier: "X" }, "\\newcommand": { tier: "X" },
    "\\renewcommand": { tier: "X" }, "\\providecommand": { tier: "X" }, "\\message": { tier: "X" }, "\\errmessage": { tier: "X" },
    "\\show": { tier: "X" }, "\\tag@literal": { tier: "X" },
  };
  const OPAQUE_MACROS = new Set(["\\Braket", "\\Set", "\\set"]); // their helper rebinds | inside the argument: never chunk inside

  // ---------- classes ----------
  const GROUP_CLASS = { "accent-token": "accent", "op-token": "op", mathord: "mathord", textord: "textord", bin: "bin", rel: "rel", open: "open", close: "close", punct: "punct", inner: "inner", spacing: "spacing" };
  const TYPE_CLASS = { accent: "ord", accentUnder: "ord", xArrow: "rel", pmb: "ord", color: "auto", enclose: "ord", text: "ord", font: "ord", genfrac: "ord", horizBrace: "ord", hbox: "ord", kern: "spacing", lap: "ord", mathchoice: "auto", op: "op", operatorname: "op", overline: "ord", phantom: "ord", vphantom: "ord", rule: "ord", smash: "ord", sqrt: "ord", underline: "ord", vcenter: "ord", leftright: "inner", "leftright-right": "inner", middle: "middle", internal: "internal", styling: "decl", sizing: "decl" };
  const fnClass = (name, spec) => {
    if (spec.type === "mclass") return /^\\math(ord|bin|rel|open|close|punct|inner)$/u.test(name) ? name.slice(5) : name === "\\stackrel" ? "rel" : "auto";
    if (spec.type === "delimsizing") return delimMclass[name] ?? "ord";
    if (spec.type === "font" && spec.numArgs === 0) return "decl";
    return TYPE_CLASS[spec.type] ?? "ord";
  };
  const ARGTYPE_KIND = { math: "math", original: "math", text: "text", hbox: "text", color: "color", size: "size", raw: "raw", url: "url", primitive: "delim" };
  const fnArgs = (spec) => {
    const n = spec.numOptionalArgs ?? 0; const types = spec.argTypes ?? [];
    const kind = (i) => (types[i] ? ARGTYPE_KIND[types[i]] : ["delimsizing", "leftright", "leftright-right", "middle"].includes(spec.type) ? "delim" : "math");
    return { opt: Array.from({ length: n }, (_, i) => kind(i)), args: Array.from({ length: spec.numArgs }, (_, i) => kind(n + i)) };
  };

  // ---------- KaTeX's Lexer token rules, for macro bodies ----------
  function lexTokens(src) {
    const out = []; const re = /([ \r\n\t]+)|\\(\n|[ \r\t]+\n?)[ \r\t]*|(\\[a-zA-Z@]+)[ \r\n\t]*|(\\[^\uD800-\uDFFF])|([\uD800-\uDBFF][\uDC00-\uDFFF][̀-ͯ]*|[^\uD800-\uDFFF][̀-ͯ]*)/gu;
    let m; while ((m = re.exec(src))) { if (m[1]) continue; out.push(m[2] !== undefined ? "\\ " : m[3] ?? m[4] ?? m[5]); }
    return out;
  }

  // ---------- tiers A/B/X for functions and symbols ----------
  const commands = {}; const excluded = {}; const expansionOnly = {};
  const exclude = (name, src, reason) => { excluded[name] = { src, reason }; };
  for (const [name, spec] of Object.entries(functions)) {
    const src = fnFile[name]; const { opt, args } = fnArgs(spec);
    const entry = { src, type: spec.type, class: fnClass(name, spec), args, opt, inArg: !!spec.allowedInArgument, inText: !!spec.allowedInText };
    if (FILE_EXCLUDED[src]) { if (EXPANSION_ONLY[name]) expansionOnly[name] = { src, reason: EXPANSION_ONLY[name] }; exclude(name, src, FILE_EXCLUDED[src]); continue; }
    if (NAME_EXCLUDED[name]) { if (EXPANSION_ONLY[name]) expansionOnly[name] = { src, reason: EXPANSION_ONLY[name] }; exclude(name, src, NAME_EXCLUDED[name]); continue; }
    if (spec.infix) { exclude(name, src, INFIX_REASON); continue; }
    if (name.startsWith("\\\\")) { exclude(name, src, "internal: name unreachable from source"); continue; }
    if (name.includes("@") || EXPANSION_ONLY[name]) { expansionOnly[name] = { src, reason: EXPANSION_ONLY[name] ?? "internal @-name", ...entry }; continue; }
    if (spec.allowedInMath === false) { exclude(name, src, "not allowed in math mode"); continue; }
    if (args.some((k) => k === "raw" || k === "url")) { exclude(name, src, "raw or URL argument"); continue; }
    if (spec.type === "leftright" || spec.type === "leftright-right" || spec.type === "middle") entry.pair = true;
    if ((spec.type === "genfrac" || spec.type === "sqrt") && args.every((k) => k === "math")) entry.chunk = true;
    commands[name] = entry;
  }
  // Functions shadow symbols of the same name (KaTeX's parser tries functions first).
  const mathChars = {};
  for (const [name, info] of Object.entries(symbols.math)) {
    const cls = GROUP_CLASS[info.group] ?? info.group;
    if (!name.startsWith("\\") || name === "\\") { if (name.length > 0 && name !== "\\") mathChars[name] = cls; continue; }
    if (functions[name]) continue;
    if (name.includes("@")) { expansionOnly[name] = { src: "symbols.ts", reason: "internal @-name", class: cls }; continue; }
    if (NAME_EXCLUDED[name]) { exclude(name, "symbols.ts", NAME_EXCLUDED[name]); continue; }
    commands[name] = { src: "symbols.ts", class: cls, args: [], opt: [], inArg: true, inText: name in symbols.text };
  }
  const textSymbolCommands = Object.keys(symbols.text).filter((n) => n.startsWith("\\") && !n.includes("@"));

  // ---------- macros: closure ----------
  const SPECIAL_SCRIPT = new Set(["'", "^", "_"]);
  const macroTier = {};
  function constArgsOk(body, cmd) {
    // \char`x / \char"hex and \raisebox{size}{content}: the argument text must hold no #n parameter.
    let i = body.indexOf(cmd);
    while (i >= 0) {
      const rest = body.slice(i + cmd.length);
      const span = cmd === "\\char" ? rest.slice(0, 8) : (/^\{[^{}]*\}\{(?:[^{}]|\{[^{}]*\})*\}/u.exec(rest)?.[0] ?? rest);
      if (/#/u.test(span)) return false;
      i = body.indexOf(cmd, i + 1);
    }
    return true;
  }
  const tierOf = (name, stack = []) => {
    if (macroTier[name]) return macroTier[name];
    if (stack.includes(name)) return { tier: "X", strict: false, reason: "recursive macro" };
    const body = macros[name]; let r;
    if (NAME_EXCLUDED[name]) r = { tier: "X", reason: NAME_EXCLUDED[name] };
    else if (typeof body !== "string") {
      const f = FUNC_MACROS[name] ?? { tier: "X", why: typeof body === "object" ? "object macro (unreviewed)" : "function macro (unreviewed)" };
      r = { tier: f.tier, strict: f.tier === "A", reason: f.why ?? NAME_EXCLUDED[name] ?? "function-bodied macro" };
    } else {
      const toks = lexTokens(body); let strict = true; let bad = null; let depth = 0;
      for (const t of toks) { if (t === "{") depth++; if (t === "}") depth--; if (depth < 0) bad = "unbalanced braces"; }
      if (depth !== 0) bad = "unbalanced braces";
      if (toks.length === 1 && SPECIAL_SCRIPT.has(toks[0])) bad = "expands to a script token";
      for (const t of toks) {
        if (bad) break;
        if (!t.startsWith("\\") && t !== "$" && t !== "~") continue;
        if (t === "\\ ") continue;
        if (commands[t]) continue;
        if (t === "\\limits" || t === "\\nolimits") continue; // parser limit controls (Parser.ts)
        if (OWNER_LISTED_CONST_OK.has(t)) { if (constArgsOk(body, t)) { strict = false; continue; } bad = `uses ${t} with a parameter argument`; break; }
        if (t in macros) { const s = tierOf(t, [...stack, name]); if (s.tier === "X") { bad = `uses ${t} (${s.reason})`; break; } if (s.tier === "B" || !s.strict) strict = false; continue; }
        if (expansionOnly[t]) { strict = false; continue; }
        bad = `uses ${t} (${excluded[t]?.reason ?? "unknown"})`;
      }
      if (bad) r = { tier: "X", reason: bad };
      else if (name.includes("@") || EXPANSION_ONLY[name]) r = { tier: "B", strict, reason: EXPANSION_ONLY[name] ?? "internal @-name" };
      else if (toks.length > 0 && toks.every((t) => t === "\\relax")) r = { tier: "B", strict, reason: "no-op (\\relax)" };
      else r = { tier: "A", strict };
    }
    return (macroTier[name] = r);
  };
  for (const name of Object.keys(macros)) tierOf(name);

  // Argument kind of a #n inside a body: the argument slot of the nearest command it sits in ($ in between means math).
  function paramKinds(body, arity) {
    const toks = lexTokens(body); const kinds = [];
    for (let p = 1; p <= arity; p++) {
      const at = toks.findIndex((t, i) => t === "#" && toks[i + 1] === String(p)); let kind = "math";
      if (at >= 0) {
        const prev = toks[at - 1]; const pe = commands[prev] ?? expansionOnly[prev];
        if (pe?.args?.length) kind = pe.args[0];
        else {
          let depth = 0;
          for (let i = at - 1; i >= 0; i--) {
            const t = toks[i];
            if (t === "}") depth++;
            else if (t === "$" && depth === 0) { kind = "math"; break; }
            else if (t === "{") {
              if (depth > 0) { depth--; continue; }
              let j = i - 1; let slot = 0;
              while (j >= 0 && toks[j] === "}") { let d = 0; for (; j >= 0; j--) { if (toks[j] === "}") d++; if (toks[j] === "{" && --d === 0) break; } j--; slot++; }
              const ce = commands[toks[j]] ?? expansionOnly[toks[j]]; if (ce?.args) { kind = ce.args[slot] ?? "math"; break; }
            }
          }
        }
      }
      kinds.push(kind);
    }
    return kinds;
  }
  // Class of a macro body: reads the body as KaTeX would see its atoms (skips each command's arguments, drops no-op
  // markers and spacing, takes the HTML branch of \html@mathml). One visible atom gives its class; several give "ord".
  function skipGroup(k, i) { if (k[i] !== "{") return i + 1; let d = 0; for (; i < k.length; i++) { if (k[i] === "{") d++; if (k[i] === "}" && --d === 0) return i + 1; } return i; }
  function skipArg(k, i, kind) {
    if (k[i] === "#") return i + 2;
    if (kind === "size" && k[i] !== "{") { while (i < k.length && /^[-+ 0-9.]$/u.test(k[i])) i++; let n = 0; while (n < 2 && i < k.length && /^[a-z]$/u.test(k[i])) { i++; n++; } return i; }
    return skipGroup(k, i);
  }
  function tokenClass(t) {
    const e = commands[t] ?? expansionOnly[t];
    if (e?.class && !e.macro) return e.class;
    const m = macros[t];
    if (typeof m === "string") { const star = /^\\@ifstar(\\[a-zA-Z@]+)(\\[a-zA-Z@]+)$/u.exec(m); return star ? tokenClass(star[2]) : macroClass(m); }
    if (FUNC_MACROS[t]?.cls) return FUNC_MACROS[t].cls;
    if (t === "\\TextOrMath" || t === "\\tmspace") return "spacing";
    return mathChars[t] ?? "ord";
  }
  function tokenArgs(t) {
    if (functions[t]) { const a = fnArgs(functions[t]); return { opt: a.opt.length, kinds: a.args }; }
    const m = macros[t];
    if (typeof m === "string") { const star = /^\\@ifstar(\\[a-zA-Z@]+)(\\[a-zA-Z@]+)$/u.exec(m); if (star) return { star: true, ...tokenArgs(star[2]) }; return { opt: 0, kinds: Array(macroArity(m)).fill("math") }; }
    if (FUNC_MACROS[t]?.args) return { opt: 0, kinds: Array(FUNC_MACROS[t].args).fill("math") };
    if (t === "\\TextOrMath" || t === "\\@firstoftwo" || t === "\\@secondoftwo") return { opt: 0, kinds: ["math", "math"] };
    if (t === "\\tmspace") return { opt: 0, kinds: ["math", "math", "math"] };
    return { opt: 0, kinds: [] };
  }
  function macroArity(body) { let arity = 0; for (const m of body.matchAll(/#(\d)/gu)) arity = Math.max(arity, +m[1]); return arity; }
  /** Argument kinds the body's last command still needs after the body ends (they are read from the line). */
  function pendingArgs(body) {
    const k = lexTokens(body); let i = 0; let pending = [];
    while (i < k.length) {
      const t = k[i]; pending = [];
      if (t === "{") { i = skipGroup(k, i); continue; }
      if (t === "#") { i += 2; continue; }
      i++; const a = tokenArgs(t); if (a.star && k[i] === "*") i++;
      for (let o = 0; o < a.opt; o++) if (k[i] === "[") { while (i < k.length && k[i] !== "]") i++; i++; }
      for (let n = 0; n < a.kinds.length; n++) { if (i >= k.length) { pending = a.kinds.slice(n); break; } i = skipArg(k, i, a.kinds[n]); }
    }
    return pending;
  }
  function macroClass(body) {
    let k = lexTokens(body).filter((t) => !["\\DOTSB", "\\DOTSI", "\\DOTSX", "\\relax", "\\nobreak", "\\allowbreak", "\\limits", "\\nolimits"].includes(t));
    if (k[0] === "\\html@mathml") { const e = skipGroup(k, 1); k = k.slice(2, e - 1); }
    const classes = []; let i = 0;
    while (i < k.length) {
      const t = k[i];
      if (t === "{") { const e = skipGroup(k, i); const inner = macroClass(k.slice(i + 1, e - 1).join(" ")); classes.push(inner === "spacing" ? "spacing" : "ord"); i = e; continue; }
      if (t === "#") { classes.push("ord"); i += 2; continue; }
      classes.push(t === "\\mathchoice" ? "spacing" : tokenClass(t)); i++;
      const a = tokenArgs(t); if (a.star && k[i] === "*") i++;
      for (let o = 0; o < a.opt; o++) if (k[i] === "[") { while (i < k.length && k[i] !== "]") i++; i++; }
      for (const kind of a.kinds) i = skipArg(k, i, kind);
    }
    const visible = classes.filter((c) => c !== "spacing" && c !== "internal");
    return visible.length === 0 ? "spacing" : visible.length === 1 ? visible[0] : "ord";
  }
  for (const [name, body] of Object.entries(macros)) {
    const t = macroTier[name]; const src = macroFile[name];
    if (t.tier === "X") { exclude(name, src, t.reason); continue; }
    if (t.tier === "B") { expansionOnly[name] = { src, reason: t.reason }; continue; }
    let entry;
    if (typeof body !== "string") entry = { src, macro: "function", class: FUNC_MACROS[name].cls, args: [], opt: [], lookahead: FUNC_MACROS[name].lookahead };
    else {
      const star = /^\\@ifstar(\\[a-zA-Z@]+)(\\[a-zA-Z@]+)$/u.exec(body);
      if (star) {
        const callee = star[2]; const ce = functions[callee] ? fnArgs(functions[callee]) : { opt: [], args: paramKinds(macros[callee], macroArity(macros[callee])) };
        entry = { src, macro: "star", expansion: body, star: true, class: functions[callee] ? fnClass(callee, functions[callee]) : macroClass(macros[callee]), args: ce.args, opt: ce.opt };
      } else {
        entry = { src, macro: "string", expansion: body, class: macroClass(body), args: paramKinds(body, macroArity(body)), opt: [] };
        // Tail call: the body's last command may still need arguments, which then come from the line (\Set{...}).
        const pending = pendingArgs(body); if (pending.length) entry.args = [...entry.args, ...pending];
      }
      if (OPAQUE_MACROS.has(name)) entry.opaque = true;
    }
    if (entry.args.some((k) => k === "raw" || k === "url")) { exclude(name, src, "raw or URL argument"); continue; }
    entry.twoTier = !t.strict; entry.inArg = entry.args.length === 0; entry.inText = true;
    if (!commands[name]) commands[name] = entry;
  }
  // Unicode characters handled as functions or macros (≠ -> \neq) leave the command table for the character table.
  const charMacros = {};
  for (const [n, e] of Object.entries(commands)) if (!n.startsWith("\\")) { charMacros[n] = e; delete commands[n]; }
  const textCommands = [...new Set([...textSymbolCommands, ...Object.entries(commands).filter(([, e]) => e.inText).map(([n]) => n)])]
    .filter((n) => !excluded[n] && !expansionOnly[n]).sort();

  // ---------- emission ----------
  const category = (reason) => reason.includes("unsafe") ? "unsafe" : reason.includes("multi-line") ? "multi-line"
    : reason.includes("environment:") ? "environment" : "other";
  const compact = (e) => {
    const out = { class: e.class };
    if (e.args?.length) out.args = e.args;
    if (e.opt?.length) out.opt = e.opt;
    if (e.star) out.star = true;
    if (e.lookahead) out.lookahead = e.lookahead;
    if (e.pair) out.pair = true;
    if (e.chunk) out.chunk = true;
    if (e.macro) out.macro = e.macro;
    if (e.expansion !== undefined) out.expansion = e.expansion;
    if (e.inArg) out.inArg = true;
    if (e.type === "delimsizing") out.delimsizing = true;
    if (e.opaque) out.opaque = true;
    if (e.src === "symbols.ts") out.symbol = true;
    if (e.twoTier) out.twoTier = true;
    return out;
  };
  const sorted = (obj) => Object.keys(obj).sort().map((k) => [k, obj[k]]);
  const recordLines = (obj, value) => sorted(obj).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(value(v))},`).join("\n");
  const excludedTable = Object.fromEntries(Object.entries(excluded).map(([n, e]) => [n, [category(e.reason), e.reason]]));
  const counts = {
    katexFunctions: Object.keys(functions).length, katexMacros: Object.keys(macros).length, katexMathSymbols: Object.keys(symbols.math).length,
    katexEnvironments: Object.keys(environments).length,
    writableCommands: Object.keys(commands).length, writableTwoTierOnly: Object.values(commands).filter((e) => e.twoTier).length,
    mathChars: Object.keys(mathChars).length, charMacros: Object.keys(charMacros).length, textCommands: textCommands.length,
    internal: Object.keys(expansionOnly).length, excluded: Object.keys(excluded).length,
  };
  const environmentNames = Object.keys(environments).sort();
  return `// GENERATED by scripts/derive-latex-allowlist.mjs from KaTeX ${version} (src/symbols.ts, src/functions/*.ts, src/macros.ts,
// executed). Do not edit by hand: regenerate with \`node scripts/derive-latex-allowlist.mjs\`; \`npm run check:latex-allowlist\`
// fails when this file and the installed KaTeX disagree.
//
// Two-tier closure (owner ruling T1-a): LATEX_COMMANDS is what a model line may contain; LATEX_INTERNAL_COMMANDS are KaTeX
// internals that only KaTeX's own expansions use (\\quad -> \\hskip1em\\relax), and a line containing one is refused.
// Every excluded name carries its reason. Environments (${environmentNames.length}) are refused through \\begin and \\end.

export type LatexArgKind = "math" | "text" | "size" | "color" | "delim";
export type LatexExclusion = "unsafe" | "multi-line" | "environment" | "other";

export interface LatexCommandEntry {
  /** Atom class: a symbol group (rel, bin, ...), or ord/op/inner/spacing/auto/decl for functions and macros. */
  readonly class: string;
  readonly args?: readonly LatexArgKind[];
  readonly opt?: readonly LatexArgKind[];
  readonly star?: true;
  /** \\dots and its forms: KaTeX picks the glyph from the next token. */
  readonly lookahead?: "dots" | "dotso" | "dotsc" | "cdots";
  /** \\left, \\right, \\middle. */
  readonly pair?: true;
  /** Math arguments chunked recursively (\\frac, \\sqrt, \\binom ...). */
  readonly chunk?: true;
  readonly macro?: "string" | "star" | "function";
  readonly expansion?: string;
  /** Allowed as an unbraced argument. */
  readonly inArg?: true;
  readonly delimsizing?: true;
  /** Its argument is never chunked (the helper rebinds | inside it). */
  readonly opaque?: true;
  /** Registered in symbols.ts. */
  readonly symbol?: true;
  /** Admitted only by the two-tier closure: its expansion uses a KaTeX internal. */
  readonly twoTier?: true;
}

export const LATEX_KATEX_VERSION = ${JSON.stringify(version)};

export const LATEX_ALLOWLIST_COUNTS = ${JSON.stringify(counts)} as const;

export const LATEX_COMMANDS: Readonly<Record<string, LatexCommandEntry>> = {
${recordLines(commands, compact)}
};

/** Single characters KaTeX handles as functions or macros (≠ -> \\neq). */
export const LATEX_CHAR_MACROS: Readonly<Record<string, LatexCommandEntry>> = {
${recordLines(charMacros, compact)}
};

/** Single math-mode characters and their symbol group. */
export const LATEX_MATH_CHARS: Readonly<Record<string, string>> = {
${recordLines(mathChars, (v) => v)}
};

/** Commands allowed inside a text argument (\\text{...}). */
export const LATEX_TEXT_COMMANDS: readonly string[] = ${JSON.stringify(textCommands)};

/** Tier B: KaTeX internals, only inside KaTeX's own expansions. */
export const LATEX_INTERNAL_COMMANDS: readonly string[] = ${JSON.stringify(Object.keys(expansionOnly).sort())};

/** Excluded names: [category, reason]. */
export const LATEX_EXCLUDED: Readonly<Record<string, readonly [LatexExclusion, string]>> = {
${recordLines(excludedTable, (v) => v)}
};

/** Delimiters \\left, \\right, \\middle and the \\big family accept (delimsizing.ts). */
export const LATEX_DELIMITERS: readonly string[] = ${JSON.stringify(delimiters)};

/** Unicode sub- and superscript characters and the ASCII they stand for (unicodeSupOrSub.ts). */
export const LATEX_UNICODE_SCRIPTS: Readonly<Record<string, string>> = ${JSON.stringify(uSubsAndSups)};
export const LATEX_UNICODE_SUBSCRIPT_PATTERN = ${JSON.stringify(unicodeSubRegEx.source)};

/** macros.ts: how \\dots chooses its form from the next token. */
export const LATEX_DOTS_BY_TOKEN: Readonly<Record<string, string>> = ${JSON.stringify(dotsByToken)};
export const LATEX_SPACE_AFTER_DOTS: Readonly<Record<string, true>> = ${JSON.stringify(spaceAfterDots)};
export const LATEX_DOTSB_GROUPS: readonly string[] = ${JSON.stringify(dotsbGroups)};

/** Codepoint ranges where KaTeX's supportedCodepoint() is true. */
export const LATEX_SUPPORTED_CODEPOINTS: readonly (readonly [number, number])[] = ${JSON.stringify(supportedBlocks)};

/** Accented letters KaTeX decomposes (unicodeSymbols.js), as one string. */
export const LATEX_UNICODE_SYMBOLS = ${JSON.stringify(Object.keys(unicodeSymbols).join(""))};
`;
}
