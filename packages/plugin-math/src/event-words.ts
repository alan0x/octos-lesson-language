/**
 * The event named in words on the sample space and the two-way table cards (decision 0043 §20, owner 2026-12-14): the
 * marked outcomes or categories, the connective that joins them (and / or), `not` around the whole, or a number rule.
 * The picture carries the event as data (language-free); this module writes it in the board's language through the
 * runtime's translator (the connectives and frame words are source texts the runtime localizes; the labels are the
 * lesson's own) and fits it in the card's fixed event row: one line, else two, at the row's size or a little smaller;
 * when that still does not fit, the longest groups are written by how many are marked ("one of 5 marked") until it does.
 * The row is the same height whatever is written, so the card's size never depends on the words.
 */
import { element, textAt, words as localized, type CountersViewContext, type Text } from "./counters-svg.js";

/** The event as data: groups joined by `join` (null with one group), `not` around the whole. */
export interface EventGroup {
  /** The stage (1, 2, 3) a sample space group belongs to; the axis a two-way group belongs to. */
  stage?: number;
  axis?: "rows" | "columns";
  labels: string[];
}
export type EventWords =
  | { kind: "marks"; not: boolean; join: "and" | "or" | null; groups: EventGroup[] }
  | { kind: "rule"; not: boolean; combine: "sum" | "product" | "difference"; condition: string; number?: number }
  | { kind: "none"; not: boolean };

/** The words, as source texts the runtime localizes (en-US in `ui-localization.ts`). */
export const EVENT_WORDS = {
  event: "事件：{event}",
  or: "{a} 或 {b}",
  and: "{a} 且 {b}",
  not: "不是（{event}）",
  stage: "第{stage}次是{labels}",
  stageShort: "第{stage}次是标出的 {n} 种之一",
  rowsShort: "标出的 {n} 行之一",
  columnsShort: "标出的 {n} 列之一",
  none: "没有标出的结果",
  noneTable: "整张表",
  sum: "前两次的和{condition}",
  product: "前两次的积{condition}",
  difference: "前两次的差{condition}",
  equal: " = {n}",
  at_least: " ≥ {n}",
  at_most: " ≤ {n}",
  more_than: " > {n}",
  less_than: " < {n}",
  multiple_of: "是 {n} 的倍数",
  even: "是偶数",
  odd: "是奇数",
  prime: "是质数",
} as const;

/** A label cut to `cut` characters with … (the grid or the table writes it whole). */
const cutLabel = (label: string, cut?: number) => (cut !== undefined && [...label].length > cut ? `${[...label].slice(0, Math.max(1, cut - 1)).join("")}…` : label);

/**
 * The event's words in the board's language; `short` lists the groups written by their count, `cut` the most characters a
 * label is written with.
 */
export function eventWordsText(words: EventWords, text: Text, short: ReadonlySet<number> = new Set(), table = false, cut?: number): string {
  let body: string;
  if (words.kind === "none") body = text(table ? EVENT_WORDS.noneTable : EVENT_WORDS.none);
  else if (words.kind === "rule") {
    const condition = (EVENT_WORDS as Record<string, string>)[words.condition] ?? EVENT_WORDS.equal;
    body = text(EVENT_WORDS[words.combine], { condition: text(condition, { n: words.number ?? "?" }) });
  } else {
    const alternatives = (labels: string[]) => labels.map((label) => cutLabel(label, cut)).reduce((a, b) => text(EVENT_WORDS.or, { a, b }));
    const parts = words.groups.map((group, index) => {
      if (short.has(index)) {
        if (group.stage !== undefined) return text(EVENT_WORDS.stageShort, { stage: group.stage, n: group.labels.length });
        return text(group.axis === "columns" ? EVENT_WORDS.columnsShort : EVENT_WORDS.rowsShort, { n: group.labels.length });
      }
      const listed = alternatives(group.labels);
      const part = group.stage !== undefined ? text(EVENT_WORDS.stage, { stage: group.stage, labels: listed }) : listed;
      // A group of alternatives beside another group is bracketed, so the connective between groups reads apart.
      return words.groups.length > 1 && group.labels.length > 1 ? `(${part})` : part;
    });
    const glue = words.join === "or" ? EVENT_WORDS.or : EVENT_WORDS.and;
    body = parts.reduce((a, b) => text(glue, { a, b }));
  }
  if (words.not) body = text(EVENT_WORDS.not, { event: body });
  return text(EVENT_WORDS.event, { event: body });
}

/** A text's width at `size`, on the safe side: a Chinese character a full size, capitals and digits wider than lower case. */
export function eventTextWidth(value: string, size: number): number {
  let width = 0;
  // At or above every glyph of Learn's board font (ui-sans-serif / system-ui on macOS) at weight 600, as measured over
  // printable ASCII and the event's own signs (2026-12-14, handoff join-followup/learn-browser/measure.json, in ems):
  // % W @ — m M up to 0.98; w … up to 0.89; capitals, digits and & # $ + < = > ^ ~ × ÷ ≥ ≤ up to 0.76; the rest up to
  // 0.62; a Han character or full-width sign 0.96; a space 0.25. Calibrated to that font: another may differ.
  for (const char of value) {
    width += /[⺀-鿿　-〿＀-￯]/u.test(char) ? size : char === " " ? size * 0.3 : /[WMm%@—]/u.test(char) ? size : /[w…]/u.test(char) ? size * 0.9
      : /[A-Z0-9≥≤&#$+<=>^~×÷]/u.test(char) ? size * 0.78 : size * 0.64;
  }
  return width;
}

/** The event row: its size and least size (in the picture's units) and the room it keeps (two lines). */
export const EVENT_ROW = Object.freeze({ height: 42, size: 16, least: 15, lines: 2 });

/**
 * The ways to write a text on two lines, best first. A text with connectives (" or ", " 或 ") breaks only before one:
 * outside a group's brackets first, the event's own connective first, each at the place that keeps the longer line
 * shortest; so a label is never split across the lines. A text with none breaks at the space that keeps the longer line
 * shortest.
 */
function splits(value: string, prefer: readonly string[] = []): Array<[string, string]> {
  const chars = [...value];
  const spaces = chars.map((char, index) => (char === " " ? index : -1)).filter((index) => index > 0 && index < chars.length - 1);
  const parts = (cut: number): [string, string] => [chars.slice(0, cut).join("").trim(), chars.slice(cut).join("").trim()];
  const wider = (cut: number) => Math.max(...parts(cut).map((line) => eventTextWidth(line, EVENT_ROW.size)));
  const best = (cuts: number[]) => (cuts.length ? cuts.reduce((a, b) => (wider(b) < wider(a) ? b : a)) : undefined);
  const depth = chars.map(((open) => (char: string) => (open += "(（".includes(char) ? 1 : ")）".includes(char) ? -1 : 0))(0));
  const before = prefer.map((word) => spaces.filter((index) => chars.slice(index, index + [...word].length).join("") === word));
  const all = before.flat();
  if (!all.length) { const cut = best(spaces); return cut === undefined ? [] : [parts(cut)]; }
  const outer = Math.min(...all.map((index) => depth[index]!));
  const order = [...before.map((cuts) => cuts.filter((index) => depth[index] === outer)), ...before, all];
  const cuts = order.map(best).filter((cut): cut is number => cut !== undefined);
  return cuts.filter((cut, index) => cuts.indexOf(cut) === index).map(parts);
}
/** Two lines of a text (its best way; see `splits`). */
function split(value: string, prefer: readonly string[] = []): [string, string] | undefined {
  return splits(value, prefer)[0];
}

/** How one text fits `width`: one line or two, at a size from `EVENT_ROW.size` down to `least`; undefined when it does not. */
function fit(value: string, width: number, least: number, prefer: readonly string[] = []): { lines: string[]; size: number } | undefined {
  const at = (lines: string[]) => {
    const natural = Math.max(...lines.map((line) => eventTextWidth(line, EVENT_ROW.size)));
    const size = natural <= width ? EVENT_ROW.size : Math.floor(((EVENT_ROW.size * width) / natural) * 10) / 10;
    return size >= least ? { lines, size } : undefined;
  };
  const one = at([value]);
  if (one) return one;
  for (const two of splits(value, prefer)) { const fitted = at(two); if (fitted) return fitted; }
  return undefined;
}

/**
 * The event's lines and size for a row `width` wide: as written when it fits; else the groups with the most text written
 * by their count, one at a time; then the longest labels cut with …, a character less each time down to 6, until it
 * fits. Only past all of that is it drawn under the row's least size (never below 9). The one case the tests find:
 * three stages of twelve marked each, all written by their count, nothing left to cut (14.6 in English).
 */
export function eventWordsLines(words: EventWords, text: Text, width: number, table = false): { lines: string[]; size: number; short: number[]; cut?: number } {
  const short = new Set<number>();
  const order = words.kind === "marks"
    ? words.groups.map((group, index) => ({ index, length: group.labels.join("").length, many: group.labels.length > 1 }))
      .filter((each) => each.many).sort((a, b) => b.length - a.length || a.index - b.index).map((each) => each.index)
    : [];
  const longest = words.kind === "marks" ? Math.max(...words.groups.flatMap((group) => group.labels.map((label) => [...label].length))) : 0;
  let cut: number | undefined;
  // The connectives as this board writes them (" or ", " 或 "): two lines break before one, the event's own first.
  const between = (key: string) => { const [, middle] = text(key, { a: "\u0001", b: "\u0002" }).split(/\u0001|\u0002/u); return middle ?? ""; };
  const joins = (words.kind === "marks" && words.join === "and" ? [EVENT_WORDS.and, EVENT_WORDS.or] : [EVENT_WORDS.or, EVENT_WORDS.and]).map(between).filter((word) => word.trim());
  for (let k = 0; ; k += 1) {
    const value = eventWordsText(words, text, short, table, cut);
    const fitted = fit(value, width, EVENT_ROW.least, joins);
    if (fitted) return { ...fitted, short: [...short], ...(cut !== undefined ? { cut } : {}) };
    if (k < order.length) short.add(order[k]!);
    else if ((cut ?? longest) > 6) cut = (cut ?? longest) - 1;
    else {
      const last = fit(value, width, 9, joins) ?? { lines: split(value, joins) ?? [value], size: 9 };
      return { ...last, short: [...short], ...(cut !== undefined ? { cut } : {}) };
    }
  }
}

/** The event row drawn in `box` (the card's fixed row): two text lines (the second empty for one line), centred; the whole text on the group for tests. */
export function drawEventRow(svg: SVGSVGElement, words: EventWords, box: { x: number; y: number; width: number; height: number }, context: CountersViewContext, className: string, table = false): void {
  const group = element("g", {}, `${className} event-row`);
  svg.append(group);
  const nodes = [0, 1].map(() => textAt(group, box.x + box.width / 2, box.y + box.height / 2, EVENT_ROW.size, `${className}-line`));
  localized(context, group, (text) => {
    const fitted = eventWordsLines(words, text, box.width - 32, table);
    group.setAttribute("data-text", fitted.lines.join(" "));
    group.setAttribute("data-size", String(fitted.size));
    group.setAttribute("data-short", fitted.short.join(","));
    group.setAttribute("data-cut", fitted.cut === undefined ? "" : String(fitted.cut));
    const step = fitted.size * 1.2;
    nodes.forEach((node, index) => {
      const line = fitted.lines[index] ?? "";
      node.textContent = line;
      node.setAttribute("font-size", String(fitted.size));
      node.setAttribute("y", String(Math.round((box.y + box.height / 2 + (index - (fitted.lines.length - 1) / 2) * step) * 100) / 100));
    });
  });
}
