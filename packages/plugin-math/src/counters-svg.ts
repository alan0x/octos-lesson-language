/**
 * The SVG helpers the `counters` card views share (decisions 0035 and 0036): elements in the picture's own units,
 * text placed by its middle, and words written in the board's language through the runtime's translator.
 */
export type Text = (source: string, values?: Record<string, string | number>) => string;

export interface CountersViewContext {
  /** Writes an element's words now and again whenever the board's language changes. Default: the source text. */
  localize?(element: Element, apply: (text: Text) => void): void;
  /** The learner can tap the ten frame now (not while the lesson changes this card). */
  live?: boolean;
}

export const SVG = "http://www.w3.org/2000/svg";
export const round = (value: number) => Math.round(value * 100) / 100;

export function element<K extends keyof SVGElementTagNameMap>(name: K, attributes: Record<string, string | number>, className?: string): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, typeof value === "number" ? String(round(value)) : value);
  if (className) node.setAttribute("class", className);
  return node;
}

export function sourceText(source: string, values: Record<string, string | number> = {}): string {
  return source.replace(/\{(\w+)\}/g, (token, name: string) => (values[name] == null ? token : String(values[name])));
}

export function words(context: CountersViewContext, target: Element, write: (text: Text) => void): void {
  if (context.localize) context.localize(target, write);
  else write(sourceText);
}

export function textAt(parent: Element, x: number, y: number, size: number, className: string, anchor = "middle"): SVGTextElement {
  const text = element("text", { x, y, "font-size": size, "text-anchor": anchor, "dominant-baseline": "central" }, className);
  parent.append(text);
  return text;
}
