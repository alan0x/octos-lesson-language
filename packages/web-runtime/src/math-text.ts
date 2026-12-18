/**
 * A lesson formula's text as the board shows it, without the DOM (decision 0045 §1): the source a math card shows, its
 * cut into lines at top-level implication arrows, and whether KaTeX typesets each, with the settings the board uses. The
 * board renders from these, and Coach checks a lesson's formulas with them, so both read a formula the same way.
 */
import katex from "katex";

const text = (value: unknown): string => (typeof value === "string" || typeof value === "number" ? String(value) : "");

/** KaTeX's settings for every formula a lesson shows. */
export const KATEX_OPTIONS = { strict: "ignore", trust: false, output: "htmlAndMathml" } as const;

/**
 * Whether KaTeX typesets this source as a lesson shows it (decision 0045 §1): the same parse and settings as
 * `typesetMath`, so a host or Coach can tell beforehand which formulas a lesson would show as plain text.
 */
export function mathRenders(source: string, displayMode: boolean): boolean {
  try {
    katex.renderToString(source, { ...KATEX_OPTIONS, displayMode, throwOnError: true });
    return true;
  } catch {
    return false;
  }
}

export function mathSource(content: Record<string, any>): string {
  const raw = Array.isArray(content.fragments)
    ? content.fragments.map((fragment: Record<string, any>) => text(fragment.latex || fragment.text)).filter(Boolean).join(" ")
    : text(content.latex || content.expression || content.statement || content.rule || content.derivation || content.result || content.text);
  const trimmed = raw.trim();
  if (trimmed.startsWith("$$") && trimmed.endsWith("$$")) return trimmed.slice(2, -2).trim();
  if (trimmed.startsWith("\\[") && trimmed.endsWith("\\]")) return trimmed.slice(2, -2).trim();
  if (trimmed.startsWith("$") && trimmed.endsWith("$")) return trimmed.slice(1, -1).trim();
  return trimmed;
}

export function mathDisplayLines(source: string): string[] {
  const parts = topLevelImplicationParts(source).map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2 || (parts.length === 2 && source.length < 52)) {
    return [source];
  }
  return [parts[0]!, ...parts.slice(1).map((part) => `\\Rightarrow ${part}`)];
}

const IMPLICATION_ARROWS = ["=>", "⟹", "⇒", "\\Rightarrow", "\\Longrightarrow", "\\implies"] as const;

/**
 * The formula cut at its implication arrows, only where the formula is at its top level: an arrow inside braces, an
 * environment (\begin{aligned} … \end{aligned}) or \left … \right belongs to that part, which a cut would leave
 * unclosed for KaTeX to show in red (the figure's paid run 2, FIG-07: an aligned proof with \implies on each line).
 */
/** KaTeX's commands with an optional argument in brackets: \sqrt[3]{x}, and the labelled arrows (\xrightarrow[below]{above}). */
const OPTIONAL_ARGUMENT_COMMANDS = /^(?:sqrt|x(?:[lL]eft|[rR]ight|hook|mapsto|twohead|longequal|tofrom)[A-Za-z]*)$/u;

function topLevelImplicationParts(source: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  // The optional argument of a command that takes one ([…] after \sqrt or a labelled arrow's name, spaces allowed:
  // \xrightarrow [p \implies q]{…}) holds its arrows too (Codex review of #140); a bracket anywhere else, after \in
  // included, is the formula's own text (an interval [0, 1)).
  let optional = 0;
  let start = 0;
  let index = 0;
  while (index < source.length) {
    const rest = source.slice(index);
    const command = /^\\([A-Za-z]+)/u.exec(rest)?.[1];
    if (depth === 0) {
      // A command arrow ends at its name (\Rightarrowtail is not one); => in <=> or ==> is not one either (review of #140).
      const arrow = IMPLICATION_ARROWS.find((each) => rest.startsWith(each)
        && !(each.startsWith("\\") && /^[A-Za-z]/u.test(rest.slice(each.length)))
        && !(each === "=>" && /[<=]$/u.test(source.slice(0, index))));
      if (arrow) {
        parts.push(source.slice(start, index));
        index += arrow.length;
        start = index;
        continue;
      }
    }
    if (command === "begin" || command === "left") { depth += 1; index += command.length + 1; continue; }
    if (command === "end" || command === "right") { depth = Math.max(0, depth - 1); index += command.length + 1; continue; }
    if (command) {
      index += command.length + 1;
      const opening = /^\s*\[/u.exec(source.slice(index));
      if (opening && OPTIONAL_ARGUMENT_COMMANDS.test(command)) { depth += 1; optional += 1; index += opening[0].length; }
      continue;
    }
    if (rest[0] === "]" && optional > 0) { depth = Math.max(0, depth - 1); optional -= 1; index += 1; continue; }
    // An escaped character (\{, \}, a \\ line break) is the formula's own text, never a brace.
    if (rest.startsWith("\\")) { index += 2; continue; }
    if (rest[0] === "{") depth += 1;
    else if (rest[0] === "}") depth = Math.max(0, depth - 1);
    index += 1;
  }
  parts.push(source.slice(start));
  return parts;
}
