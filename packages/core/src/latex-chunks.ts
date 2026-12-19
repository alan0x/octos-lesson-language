/**
 * A math line cut into the parts the board can point at (Living Math lite, decision 0046): top-level atoms for the `continues`
 * highlight, flat units for mark and link targets, and the measurement twin's source, in which every atom is wrapped
 * in an \htmlId the engine issues. Pure: no DOM and no KaTeX parse. Every command is checked against
 * `latex-allowlist.ts`, which is generated from KaTeX's own registries; anything not accepted refuses the line, and the
 * board then shows it as today, untouched, with trust off.
 *
 * Reading rules (as KaTeX's parser reads the source):
 * - TeX single-token arguments: `x^12` is x with superscript 1, then 2; `\frac12x` is \frac{1}{2}, then x.
 * - A numeral is one atom with one unit (owner ruling T3-b): a maximal run of ASCII digits with at most one decimal
 *   point between two digits (`360`, `1.25`), even when a script attaches. KaTeX itself puts the script on the last
 *   digit (`360^\circ` is 3, 6, 0^\circ) and, at build time, merges any adjacent symbols of one class and font into
 *   one text node (`36`, `1/2`, `∣1.2∣`, `0.6666...`, `mn`); following that merge would be plain-run wrapping, which
 *   ruling T2-b leaves out, so only the numeral is kept whole.
 * - Scripts stay with their atom: primes, \limits, \nolimits and Unicode script characters (`x²`) too. The base of a
 *   scripted atom is never wrapped on its own (its box is read with a DOM Range).
 * - Text arguments (\text{...}, \textbf, \fbox ...) are not tokenized: their source is kept byte for byte, and every
 *   command in them must be allowed in text mode.
 * - \left/\right pair strictly; \middle only directly inside a pair. Spacing atoms carry no unit and are not wrapped.
 * - \dots picks its form from the next token, as KaTeX's macro does; the twin writes the form KaTeX chose, because
 *   inside \htmlId{..}{\dots} the next token would be "}".
 */
import {
  LATEX_CHAR_MACROS,
  LATEX_COMMANDS,
  LATEX_DELIMITERS,
  LATEX_DOTS_BY_TOKEN,
  LATEX_DOTSB_GROUPS,
  LATEX_EXCLUDED,
  LATEX_INTERNAL_COMMANDS,
  LATEX_MATH_CHARS,
  LATEX_SPACE_AFTER_DOTS,
  LATEX_SUPPORTED_CODEPOINTS,
  LATEX_TEXT_COMMANDS,
  LATEX_UNICODE_SCRIPTS,
  LATEX_UNICODE_SUBSCRIPT_PATTERN,
  LATEX_UNICODE_SYMBOLS,
  type LatexArgKind,
  type LatexCommandEntry,
} from "./latex-allowlist.js";

export interface LatexUnit {
  key: string;
  atom: number;
  path: string;
  part: "whole" | "base" | "open" | "close" | "radical" | "fracline" | "middle";
}

export interface LatexChunks {
  source: string;
  atoms: unknown[];
  units: LatexUnit[];
  atomKeys: string[];
  atomIndexes: number[];
}

/** Why a line does not chunk. */
export type LatexRefusal =
  | "empty"
  | "multi-line"
  | "environment"
  | "unsafe-command"
  | "excluded-command"
  | "internal-command"
  | "unknown-command"
  | "refused-character"
  | "unsupported-character"
  | "unbalanced-braces"
  | "unbalanced-brackets"
  | "unpaired-left-right"
  | "invalid-delimiter"
  | "misplaced-middle"
  | "script-in-text"
  | "math-in-text"
  | "command-in-text"
  | "missing-argument"
  | "invalid-argument"
  | "unbraced-argument"
  | "double-script"
  | "misplaced-script"
  | "misplaced-limits";

export type LatexChunkResult =
  | { ok: true; chunks: LatexChunks }
  | { ok: false; reason: LatexRefusal; detail?: string };

// ---------- atoms ----------

type AtomKind = "sym" | "dots" | "run" | "group" | "empty" | "lr" | "middle" | "space" | "cmd";

interface Script {
  mark: "^" | "_";
  src: string;
  line: Atom[];
  primes?: number;
  withSup?: boolean;
}

interface Arg {
  kind: LatexArgKind;
  src: string;
  atoms?: Atom[];
  next: number;
}

interface Atom {
  k: AtomKind;
  cls: string;
  tok?: string;
  src?: string;
  children?: Atom[][];
  head?: string;
  tail?: string;
  cmd?: string;
  star?: boolean;
  opts?: Arg[];
  args?: Arg[];
  look?: string;
  next?: { raw: string; once: string };
  parts?: Atom[];
  scripts?: Script[];
  limits?: string;
}

class Refusal extends Error {
  constructor(readonly reason: LatexRefusal, readonly detail?: string) {
    super(reason);
  }
}
function refuse(reason: LatexRefusal, detail?: string): never {
  throw new Refusal(reason, detail);
}

const DELIMS = new Set(LATEX_DELIMITERS);
const TEXT_CMDS = new Set(LATEX_TEXT_COMMANDS);
const INTERNAL = new Set(LATEX_INTERNAL_COMMANDS);
const UNICODE_SYMBOLS = new Set(Array.from(LATEX_UNICODE_SYMBOLS));
const USUB = new RegExp(LATEX_UNICODE_SUBSCRIPT_PATTERN, "u");
const UNITS = new Set(["em", "ex", "mu", "pt", "mm", "cm", "in", "bp", "pc", "dd", "cc", "nd", "nc", "sp", "px"]);
const COLOR = /^(#[a-f0-9]{3,4}|#[a-f0-9]{6}|#[a-f0-9]{8}|[a-f0-9]{6}|[a-z]+)$/iu;
const SIZE_BRACED = /^\s*[-+]?\s*(\d+(?:\.\d*)?|\.\d+)\s*([a-z]{2})\s*$/u;
const SIZE_BARE = /^[-+]? *(\d+\.\d*|\d+|\.\d*) *([a-z]{2})/u;
/** Characters a line may not contain: the reason each would break the line. */
const REFUSED_CHARS: Readonly<Record<string, string>> = { "&": "alignment", "#": "macro parameter", "$": "math switch", "%": "comment" };
const SCRIPT = new Set(["^", "_", "'"]);
const MULTI_LINE = new Set(["&", "\\\\", "\\cr", "\\newline"]);
const own = <T>(table: Readonly<Record<string, T>>, key: string): T | undefined => (Object.hasOwn(table, key) ? table[key] : undefined);

const isDigit = (t: string | undefined): boolean => t !== undefined && t.length === 1 && t >= "0" && t <= "9";
const isUScript = (t: string | undefined): boolean => t !== undefined && own(LATEX_UNICODE_SCRIPTS, t) !== undefined;
const INNER_RUN = (a: Atom): boolean => (a.k === "sym" || a.k === "dots" || a.k === "run") && a.cls === "inner" && !a.scripts && !a.limits;

interface Token { t: string; pos: number; end: number }

/** KaTeX's token rules (Lexer.ts); tokens keep their source offsets. */
function lex(src: string): Token[] {
  const out: Token[] = [];
  const re = /([ \r\n\t]+)|\\(\n|[ \r\t]+\n?)[ \r\t]*|(\\[a-zA-Z@]+)[ \r\n\t]*|(\\[^\uD800-\uDFFF])|([\uD800-\uDBFF][\uDC00-\uDFFF][̀-ͯ]*|[^\uD800-\uDFFF][̀-ͯ]*)/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    if (m[0] === "") { re.lastIndex++; continue; }
    if (m[1]) continue;
    out.push({ t: m[2] !== undefined ? "\\ " : m[3] ?? m[4] ?? m[5]!, pos: m.index, end: re.lastIndex });
  }
  return out;
}

const supported = (cp: number): boolean => LATEX_SUPPORTED_CODEPOINTS.some(([a, b]) => cp >= a && cp <= b);

/** A single character in math mode: its class, the entry of a character macro (≠), or a refusal. */
function charInfo(t: string): { cls?: string; entry?: LatexCommandEntry } {
  if (own(REFUSED_CHARS, t) !== undefined) refuse("refused-character", t);
  const cls = own(LATEX_MATH_CHARS, t);
  if (cls !== undefined) return { cls };
  const entry = own(LATEX_CHAR_MACROS, t);
  if (entry) return { entry };
  const base = String.fromCodePoint(t.codePointAt(0)!);
  const baseCls = own(LATEX_MATH_CHARS, base);
  if (baseCls !== undefined) return { cls: baseCls };
  if (UNICODE_SYMBOLS.has(base)) return { cls: "mathord" };
  if (supported(base.codePointAt(0)!)) return { cls: "textord" };
  return refuse("unsupported-character", `U+${base.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`);
}

function refuseCommand(t: string): never {
  const excluded = own(LATEX_EXCLUDED, t);
  if (excluded) {
    const [category] = excluded;
    return refuse(category === "unsafe" ? "unsafe-command" : category === "multi-line" ? "multi-line" : category === "environment" ? "environment" : "excluded-command", t);
  }
  if (INTERNAL.has(t)) return refuse("internal-command", t);
  return refuse("unknown-command", /^\\[a-zA-Z@]+$/u.test(t) ? t : "\\<symbol>");
}

class Parser {
  readonly toks: Token[];
  constructor(readonly src: string) { this.toks = lex(src); }
  t(k: number): string | undefined { return this.toks[k]?.t; }
  raw(k0: number, k1: number): string { return k0 >= k1 ? "" : this.src.slice(this.toks[k0]!.pos, this.toks[k1 - 1]!.end); }
  rawInner(kOpen: number, kClose: number): string { return this.src.slice(this.toks[kOpen]!.end, this.toks[kClose]!.pos); }
  matchBrace(k: number): number {
    let d = 0;
    for (let j = k; j < this.toks.length; j++) { const t = this.t(j); if (t === "{") d++; else if (t === "}" && --d === 0) return j; }
    return refuse("unbalanced-braces");
  }
  matchBracket(k: number): number {
    let d = 0;
    for (let j = k + 1; j < this.toks.length; j++) { const t = this.t(j); if (t === "{") d++; else if (t === "}") d--; else if (t === "]" && d === 0) return j; }
    return refuse("unbalanced-brackets");
  }
  entryOf(t: string): LatexCommandEntry {
    return own(LATEX_COMMANDS, t) ?? refuseCommand(t);
  }

  /** Atoms of tokens [k, end). `pair`: directly inside \left..\right, where \middle is allowed. */
  list(k: number, end: number, pair = false): Atom[] {
    const atoms: Atom[] = [];
    while (k < end) {
      const t = this.t(k)!;
      if (t === "\\right") refuse("unpaired-left-right", t);
      if (t === "}") refuse("unbalanced-braces");
      let atom: Atom; let next: number;
      if (isDigit(t)) {
        // A numeral: digits with at most one decimal point between two digits, one atom even when a script follows.
        let j = k; let dot = false;
        while (j < end && (isDigit(this.t(j)) || (!dot && j > k && this.t(j) === "." && isDigit(this.t(j + 1)) && j + 1 < end))) { if (this.t(j) === ".") dot = true; j++; }
        atom = { k: "sym", tok: this.toks.slice(k, j).map((x) => x.t).join(""), cls: "textord" }; next = j;
      } else if (t === "\\middle") {
        if (!pair) refuse("misplaced-middle");
        const d = this.t(k + 1);
        if (d === undefined || !DELIMS.has(d)) refuse("invalid-delimiter", "\\middle");
        atoms.push({ k: "middle", tok: `\\middle${d}`, cls: "middle" }); k += 2;
        if (SCRIPT.has(this.t(k) ?? "") || isUScript(this.t(k))) refuse("misplaced-script", "\\middle");
        continue;
      } else {
        [atom, next] = this.atomAt(k, end);
      }
      k = this.scripts(atom, next, end);
      if (atom.k === "dots") atom.next = this.dotsNext(k);
      // KaTeX combines adjacent bare symbol glyphs of one class into one box; for class inner (\ldots\ldots, \dots\dots)
      // that also drops the inner-inner thin space, so such a run is ONE atom.
      const prev = atoms[atoms.length - 1];
      if (prev && INNER_RUN(prev) && INNER_RUN(atom)) {
        if (prev.k !== "run") atoms[atoms.length - 1] = { k: "run", cls: "inner", parts: [prev] };
        atoms[atoms.length - 1]!.parts!.push(atom);
        continue;
      }
      atoms.push(atom);
    }
    return atoms;
  }

  /** One atom (no scripts) starting at token k: [atom, next k]. */
  atomAt(k: number, end: number): [Atom, number] {
    const t = this.t(k)!;
    if (t === "{") {
      const close = this.matchBrace(k);
      if (close >= end) refuse("unbalanced-braces");
      return [{ k: "group", cls: "ord", src: this.rawInner(k, close), children: [this.list(k + 1, close)] }, close + 1];
    }
    if (t === "^" || t === "_" || t === "'" || isUScript(t)) return [{ k: "empty", cls: "ord" }, k];
    if (t === "\\limits" || t === "\\nolimits") refuse("misplaced-limits", t);
    if (t === "\\left") {
      const d = this.t(k + 1);
      if (d === undefined || !DELIMS.has(d)) refuse("invalid-delimiter", "\\left");
      let depth = 0; let j = k;
      for (; j < end; j++) { const x = this.t(j); if (x === "\\left") depth++; else if (x === "\\right" && --depth === 0) break; }
      if (j >= end) refuse("unpaired-left-right", "\\left");
      const dr = this.t(j + 1);
      if (dr === undefined || !DELIMS.has(dr)) refuse("invalid-delimiter", "\\right");
      return [{ k: "lr", cls: "inner", head: `\\left${d}`, tail: `\\right${dr}`, children: [this.list(k + 2, j, true)] }, j + 2];
    }
    if (t.startsWith("\\")) return this.fromEntry(t, this.entryOf(t), k, end);
    const c = charInfo(t);
    if (c.entry) return this.fromEntry(t, c.entry, k, end);
    return [{ k: "sym", tok: t, cls: c.cls! }, k + 1];
  }

  fromEntry(t: string, e: LatexCommandEntry, k: number, end: number): [Atom, number] {
    if (e.pair) refuse("unpaired-left-right", t);
    if (e.lookahead) return [{ k: "dots", tok: t, look: e.lookahead, cls: e.class }, k + 1];
    let n = k + 1; let star = false;
    if (e.star && this.t(n) === "*") { star = true; n++; }
    const opts: Arg[] = []; const args: Arg[] = [];
    for (const kind of e.opt ?? []) {
      if (this.t(n) !== "[") continue;
      const close = this.matchBracket(n);
      if (close >= end) refuse("unbalanced-brackets");
      opts.push(this.argFromRange(kind, n, close)); n = close + 1;
    }
    for (const kind of e.args ?? []) { const a = this.readArg(kind, n, end); args.push(a); n = a.next; }
    const leaf = !e.args?.length && opts.length === 0;
    if (e.class === "spacing") return [{ k: "space", src: this.raw(k, n).trim(), cls: "spacing" }, n];
    if (leaf && !star) return [{ k: "sym", tok: t, cls: e.class }, n];
    if (e.delimsizing) return [{ k: "sym", tok: `${t}${args[0]!.src}`, cls: e.class }, n];
    return [{ k: "cmd", cmd: t, star, opts, args, cls: e.class, children: e.chunk ? args.map((a) => a.atoms!) : undefined }, n];
  }

  /** An optional argument [k0 .. close]: the tokens between the brackets. */
  argFromRange(kind: LatexArgKind, k0: number, close: number): Arg {
    const src = this.rawInner(k0, close);
    if (kind === "math") return { kind, src, atoms: this.list(k0 + 1, close), next: close + 1 };
    if (kind === "text") { this.checkText(k0 + 1, close); return { kind, src, next: close + 1 }; }
    if (kind === "size") { const m = SIZE_BRACED.exec(src); if (!m || !UNITS.has(m[2]!)) refuse("invalid-argument", "size"); return { kind, src, next: close + 1 }; }
    if (kind === "color") { if (!COLOR.test(src.trim())) refuse("invalid-argument", "color"); return { kind, src, next: close + 1 }; }
    return refuse("invalid-argument", kind);
  }

  /** A mandatory argument at token n: a {...} group or ONE token (TeX's rule: x^12 reads only "1"). */
  readArg(kind: LatexArgKind, n: number, end: number): Arg {
    const t = this.t(n);
    if (t === undefined || n >= end || t === "}") return refuse("missing-argument");
    if (kind === "delim") { if (!DELIMS.has(t)) refuse("invalid-delimiter", t); return { kind, src: t, next: n + 1 }; }
    if (kind === "size") {
      if (t === "{") {
        const close = this.matchBrace(n); const src = this.rawInner(n, close); const m = SIZE_BRACED.exec(src);
        if (!m || !UNITS.has(m[2]!)) refuse("invalid-argument", "size");
        return { kind, src, next: close + 1 };
      }
      const rest = this.src.slice(this.toks[n]!.pos); const m = SIZE_BARE.exec(rest);
      if (!m || !UNITS.has(m[2]!)) return refuse("invalid-argument", "size");
      const stop = this.toks[n]!.pos + m[0].length; let j = n;
      while (j < this.toks.length && this.toks[j]!.pos < stop) j++;
      return { kind, src: m[0], next: j };
    }
    if (t === "{") {
      const close = this.matchBrace(n);
      if (close >= end) refuse("unbalanced-braces");
      const src = this.rawInner(n, close);
      if (kind === "math") return { kind, src, atoms: this.list(n + 1, close), next: close + 1 };
      if (kind === "text") { this.checkText(n + 1, close); return { kind, src, next: close + 1 }; }
      if (kind === "color") { if (!COLOR.test(src.trim())) refuse("invalid-argument", "color"); return { kind, src, next: close + 1 }; }
      return refuse("invalid-argument", kind);
    }
    if (t === "^" || t === "_" || t === "'" || t === "&") return refuse("missing-argument");
    if (kind === "color") return refuse("invalid-argument", "color");
    if (kind === "text") { this.checkText(n, n + 1); return { kind, src: t, next: n + 1 }; }
    // math, one token
    if (t.startsWith("\\")) {
      const e = this.entryOf(t);
      if (e.class === "spacing") refuse("unbraced-argument", t);
      // KaTeX expands a macro and reads only its first token as the argument: accept a body that is a single token.
      if (e.macro && e.macro !== "function" && !(e.expansion !== undefined && lex(e.expansion).length === 1)) refuse("unbraced-argument", t);
      if ((e.args?.length || e.pair) && !e.inArg) refuse("unbraced-argument", t);
      const [atom, next] = this.fromEntry(t, e, n, end);
      return { kind, src: this.raw(n, next), atoms: [atom], next };
    }
    const c = charInfo(t);
    if (c.entry) {
      if (c.entry.args?.length) refuse("unbraced-argument", t);
      const [atom] = this.fromEntry(t, c.entry, n, end);
      return { kind, src: t, atoms: [atom], next: n + 1 };
    }
    return { kind, src: t, atoms: [{ k: "sym", tok: t, cls: c.cls! }], next: n + 1 };
  }

  /** Text-mode argument tokens [k0, k1): never tokenized as math, but every command must be allowed in text mode. */
  checkText(k0: number, k1: number): void {
    for (let j = k0; j < k1; j++) {
      const t = this.t(j)!;
      if (t === "$") refuse("math-in-text");
      if (t === "^" || t === "_") refuse("script-in-text", t);
      if (t === "%" || t === "#" || t === "&") refuse("refused-character", t);
      if (t.startsWith("\\") && t !== "\\ ") {
        if (own(LATEX_EXCLUDED, t) || INTERNAL.has(t)) refuseCommand(t);
        if (!TEXT_CMDS.has(t)) refuse("command-in-text", /^\\[a-zA-Z@]+$/u.test(t) ? t : "\\<symbol>");
      }
    }
  }

  /** Scripts after an atom: ^ _ ' \limits \nolimits and Unicode script characters (Parser.parseAtom). */
  scripts(atom: Atom, k: number, end: number): number {
    let sup = false, sub = false;
    while (k < end) {
      const t = this.t(k)!;
      if (t === "\\limits" || t === "\\nolimits") {
        if (atom.cls !== "op") refuse("misplaced-limits", t);
        atom.limits = t; k++; continue;
      }
      if (atom.k === "space" && (SCRIPT.has(t) || isUScript(t))) refuse("misplaced-script", "spacing");
      if (t === "^" || t === "_") {
        if (t === "^" ? sup : sub) refuse("double-script", t);
        const a = this.readArg("math", k + 1, end);
        (atom.scripts ??= []).push({ mark: t, src: a.src, line: a.atoms! });
        if (t === "^") sup = true; else sub = true;
        k = a.next; continue;
      }
      if (t === "'") {
        if (sup) refuse("double-script", "^");
        let n = 0; while (this.t(k) === "'") { n++; k++; }
        const sc: Script = { mark: "^", primes: n, src: "", line: [] };
        if (this.t(k) === "^" && k < end) { const a = this.readArg("math", k + 1, end); sc.src = a.src; sc.line = a.atoms!; sc.withSup = true; k = a.next; }
        (atom.scripts ??= []).push(sc); sup = true; continue;
      }
      if (isUScript(t)) {
        const isSub = USUB.test(t); const mark = isSub ? "_" : "^";
        if (isSub ? sub : sup) refuse("double-script", mark);
        let mapped = ""; let j = k;
        while (j < end && isUScript(this.t(j)) && USUB.test(this.t(j)!) === isSub) { mapped += LATEX_UNICODE_SCRIPTS[this.t(j)!]; j++; }
        const sp = new Parser(mapped);
        (atom.scripts ??= []).push({ mark, src: mapped, line: sp.list(0, sp.toks.length) });
        if (isSub) sub = true; else sup = true;
        k = j; continue;
      }
      break;
    }
    return k;
  }

  /** The token KaTeX's \dots family sees next: future() (raw), and expandAfterFuture(), which expands ONE step. */
  dotsNext(k: number): { raw: string; once: string } {
    const raw = this.t(k) ?? "EOF";
    const e = own(LATEX_COMMANDS, raw) ?? own(LATEX_CHAR_MACROS, raw);
    const once = e?.expansion !== undefined ? (lex(e.expansion)[0]?.t ?? raw) : raw;
    return { raw, once };
  }
}

/** KaTeX's \dots family, resolved from the next token (macros.ts: dotsByToken, spaceAfterDots). */
function resolveDots(look: string, next: { raw: string; once: string }): string | undefined {
  const space = (n: string): boolean => own(LATEX_SPACE_AFTER_DOTS, n) !== undefined;
  let which = look;
  let n = next.raw;
  if (look === "dots") {
    which = "dotso"; const x = next.once; n = next.once; // after expandAfterFuture the expanded token is on top
    const byToken = own(LATEX_DOTS_BY_TOKEN, x);
    if (byToken !== undefined) which = byToken.slice(1);
    else if (x.slice(0, 4) === "\\not") which = "dotsb";
    else {
      const cls = own(LATEX_MATH_CHARS, x) ?? (own(LATEX_COMMANDS, x)?.symbol ? LATEX_COMMANDS[x]!.class : undefined);
      if (cls !== undefined && LATEX_DOTSB_GROUPS.includes(cls)) which = "dotsb";
    }
  }
  switch (which) {
    case "dotso": return space(n) ? "\\ldots\\," : "\\ldots";
    case "dotsc": return space(n) && n !== "," ? "\\ldots\\," : "\\ldots";
    case "dotsb": case "dotsm": case "cdots": return space(n) ? "\\@cdots\\," : "\\@cdots";
    case "dotsi": return space(n) ? "\\!\\@cdots\\," : "\\!\\@cdots";
    case "dotsx": return "\\ldots\\,";
    default: return undefined;
  }
}

// ---------- emission ----------

const optSrc = (atom: Atom): string => (atom.opts ?? []).map((o) => `[${o.src}]`).join("");
function scriptsPlain(atom: Atom, inner?: (sc: Script, i: number) => string): string {
  let s = atom.limits ?? "";
  (atom.scripts ?? []).forEach((sc, i) => {
    if (sc.primes) { s += "'".repeat(sc.primes); if (sc.withSup) s += `^{${inner ? inner(sc, i) : sc.src}}`; return; }
    s += `${sc.mark}{${inner ? inner(sc, i) : sc.src}}`;
  });
  return s;
}
function bodyPlain(atom: Atom): string {
  switch (atom.k) {
    case "lr": return `${atom.head} ${atom.children![0]!.map((a) => bodyPlain(a) + scriptsPlain(a)).join(" ")} ${atom.tail}`;
    case "cmd": return `${atom.cmd}${atom.star ? "*" : ""}${optSrc(atom)}${atom.args!.map((a) => `{${a.src}}`).join("")}`;
    case "group": return `{${atom.src}}`;
    case "empty": return "";
    case "space": return atom.src!;
    case "middle": return atom.tok!;
    case "run": return atom.parts!.map(bodyPlain).join(" ");
    default: return atom.tok!;
  }
}
/**
 * The atom's key: its source with no ids, re-emitted from its parts, so source spacing in math never changes a key
 * (`x^\alpha ` and `x^{\alpha}` are one key). Text arguments keep their source exactly (\text{ ones} and \text{ones}
 * render differently).
 */
function keyOf(atom: Atom): string { return keyBody(atom) + keyScripts(atom); }
const keyList = (atoms: Atom[]): string => atoms.map(keyOf).join(" ");
const argKey = (arg: Arg): string => (arg.atoms ? keyList(arg.atoms) : arg.kind === "text" ? arg.src : arg.src.trim());
function keyBody(atom: Atom): string {
  switch (atom.k) {
    case "lr": return `${atom.head} ${keyList(atom.children![0]!)} ${atom.tail}`;
    case "cmd": return `${atom.cmd}${atom.star ? "*" : ""}${atom.opts!.map((o) => `[${argKey(o)}]`).join("")}${atom.args!.map((a) => `{${argKey(a)}}`).join("")}`;
    case "group": return `{${keyList(atom.children![0]!)}}`;
    case "space": return atom.src!;
    default: return bodyPlain(atom);
  }
}
function keyScripts(atom: Atom): string {
  let s = atom.limits ?? "";
  for (const sc of atom.scripts ?? []) {
    if (sc.primes) { s += "'".repeat(sc.primes); if (sc.withSup) s += `^{${keyList(sc.line)}}`; continue; }
    s += `${sc.mark}{${keyList(sc.line)}}`;
  }
  return s;
}

/** Flat units: one per leaf, delimiter, fraction or radical, script leaf and prime; spacing has none. */
function flatUnits(atoms: Atom[], top: number | undefined, prefix: string, mark: string, out: LatexUnit[]): void {
  atoms.forEach((atom, index) => {
    const path = `${prefix}-${index}`; const atomIndex = top ?? index;
    if (atom.k === "space") return;
    if (atom.k === "middle") { out.push({ key: mark + atom.tok, atom: atomIndex, path: prefix.replace(/i$/u, ""), part: "middle" }); return; }
    if (atom.k === "lr") {
      out.push({ key: mark + atom.head, atom: atomIndex, path, part: "open" });
      flatUnits(atom.children![0]!, atomIndex, `${path}i`, mark, out);
      out.push({ key: mark + atom.tail, atom: atomIndex, path, part: "close" });
    } else if (atom.k === "cmd" && atom.children) {
      out.push({ key: mark + atom.cmd, atom: atomIndex, path, part: atom.cmd === "\\sqrt" ? "radical" : "fracline" });
      atom.children.forEach((c, a) => flatUnits(c, atomIndex, `${path}a${a}`, mark, out));
    } else if (atom.k === "group") flatUnits(atom.children![0]!, atomIndex, `${path}g`, mark, out);
    else if (atom.k !== "empty") out.push({ key: mark + keyBody(atom), atom: atomIndex, path, part: atom.scripts ? "base" : "whole" });
    (atom.scripts ?? []).forEach((sc, s) => {
      if (sc.primes) for (let i = 0; i < sc.primes; i++) out.push({ key: `${mark}^'`, atom: atomIndex, path: `${path}p`, part: "whole" });
      flatUnits(sc.line, atomIndex, `${path}s${s}`, mark + sc.mark, out);
    });
  });
}

/** The line chunked into atoms and units, or the reason it refuses (the board then shows it untouched, trust off). */
export function chunkLatex(source: string): LatexChunkResult {
  try {
    const p = new Parser(source);
    if (p.toks.length === 0) return { ok: false, reason: "empty" };
    // Whole-line refusals first, so a line's reason does not depend on which of them comes first.
    for (const x of p.toks) if (x.t === "\\begin" || x.t === "\\end") return { ok: false, reason: "environment", detail: x.t };
    for (const x of p.toks) if (MULTI_LINE.has(x.t)) return { ok: false, reason: "multi-line", detail: x.t };
    const atoms = p.list(0, p.toks.length);
    const units: LatexUnit[] = [];
    flatUnits(atoms, undefined, "r", "", units);
    const atomIndexes = atoms.flatMap((atom, index) => (atom.k === "space" ? [] : [index]));
    return { ok: true, chunks: { source, atoms, units, atomKeys: atomIndexes.map((i) => keyOf(atoms[i]!)), atomIndexes } };
  } catch (error) {
    if (error instanceof Refusal) return error.detail === undefined ? { ok: false, reason: error.reason } : { ok: false, reason: error.reason, detail: error.detail };
    throw error;
  }
}

/** nth (1-based) run of the line's flat unit keys equal to the target text's unit keys; undefined if absent, refused, or fewer matches. */
export function resolveLatexTarget(line: LatexChunks, text: string, nth = 1): LatexUnit[] | undefined {
  if (!Number.isInteger(nth) || nth < 1) return undefined;
  const target = chunkLatex(text);
  if (!target.ok) return undefined;
  const keys = target.chunks.units.map((unit) => unit.key);
  if (keys.length === 0) return undefined;
  let seen = 0;
  for (let i = 0; i + keys.length <= line.units.length; i++) {
    if (keys.every((key, j) => line.units[i + j]!.key === key) && ++seen === nth) return line.units.slice(i, i + keys.length);
  }
  return undefined;
}

/** A relation sign (`=`, `<`, `\\leq` ...), as KaTeX's symbol tables class it, with no script attached. */
function isRelationKey(key: string): boolean {
  const command = own(LATEX_COMMANDS, key) ?? own(LATEX_CHAR_MACROS, key);
  return own(LATEX_MATH_CHARS, key) === "rel" || (command?.class === "rel" && command.args === undefined);
}

/**
 * Top-level atom indexes of `next` that are new against `previous`: a longest common subsequence over atomKeys, and among
 * equally long ones the one that keeps the most relation signs, so an unchanged `=` is not lit when the sides move
 * (`F = ma` to `a = F/m` keeps `=` and `m`, not `F` and `m`). undefined when no atom of next is kept, or none is new.
 */
export function changedLatexAtoms(previous: LatexChunks, next: LatexChunks): number[] | undefined {
  const a = previous.atomKeys, b = next.atomKeys; const n = a.length, m = b.length;
  // Score = kept atoms * (n + 1) + kept relation signs: length first, relations only break ties.
  const weight = (key: string): number => (n + 1) + (isRelationKey(key) ? 1 : 0);
  const L = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    const skip = Math.max(L[i + 1]![j]!, L[i]![j + 1]!);
    L[i]![j] = a[i] === b[j] ? Math.max(skip, L[i + 1]![j + 1]! + weight(a[i]!)) : skip;
  }
  if (L[0]![0] === 0) return undefined;
  const added: number[] = []; let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j] && L[i]![j] === L[i + 1]![j + 1]! + weight(a[i]!)) { i++; j++; } else if (L[i + 1]![j]! >= L[i]![j + 1]!) i++; else added.push(next.atomIndexes[j++]!);
  }
  while (j < m) added.push(next.atomIndexes[j++]!);
  return added.length ? added : undefined;
}

/**
 * The twin's LaTeX: atoms wrapped in \htmlId{<id>}{…} with ids from `idFor(path)`, never wrapping a scripted base.
 * Children (fraction and radical arguments, script contents, braced groups, \left..\right contents) are wrapped too,
 * and a scripted atom's primes are wrapped as one element (`f'` is KaTeX's f^{\prime}). Spacing and \middle are
 * written as they are; \dots is written in the form KaTeX chose in the plain line.
 */
export function latexTwinSource(chunks: LatexChunks, idFor: (path: string) => string): string {
  return wrap(chunks.atoms as Atom[], idFor, "r");
}

function wrap(atoms: Atom[], idFor: (path: string) => string, prefix: string): string {
  return atoms.map((atom, index) => {
    const path = `${prefix}-${index}`;
    if (atom.k === "space" || atom.k === "middle") return bodyPlain(atom) + scriptsPlain(atom);
    const id = idFor(path);
    let body: string;
    if (atom.k === "lr") body = `${atom.head} ${wrap(atom.children![0]!, idFor, `${path}i`)} ${atom.tail}`;
    else if (atom.k === "cmd" && atom.children) body = `${atom.cmd}${atom.star ? "*" : ""}${optSrc(atom)}${atom.children.map((c, a) => `{${wrap(c, idFor, `${path}a${a}`)}}`).join("")}`;
    else if (atom.k === "group") body = `{${wrap(atom.children![0]!, idFor, `${path}g`)}}`;
    else if (atom.k === "dots") body = resolveDots(atom.look!, atom.next!) ?? atom.tok!;
    else if (atom.k === "run") body = atom.parts!.map((p) => (p.k === "dots" ? resolveDots(p.look!, p.next!) ?? p.tok! : bodyPlain(p))).join(" ");
    else body = bodyPlain(atom);
    body += atom.limits ?? "";
    (atom.scripts ?? []).forEach((sc, s) => {
      const inner = wrap(sc.line, idFor, `${path}s${s}`);
      if (sc.primes) body += `^{\\htmlId{${idFor(`${path}p`)}}{${"\\prime".repeat(sc.primes)}}${sc.withSup ? `{${inner}}` : ""}}`;
      else body += `${sc.mark}{${inner}}`;
    });
    return `\\htmlId{${id}}{${body}}`;
  }).join(" ");
}
