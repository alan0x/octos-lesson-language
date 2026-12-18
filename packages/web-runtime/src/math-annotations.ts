/**
 * Living Math lite (decision 0046): marks, links and the light highlight of a continued line's new parts, drawn over
 * the board's own typeset formulas. Boxes come from the hidden measurement twin (`measureMathLine`); a run a line does
 * not have, or a line that cannot be measured, is skipped silently (the formula itself is never touched). How far
 * each is drawn is the stage clock's (the session's projection: `progress` on a mark or a link, `continues_progress`
 * on a continued node); without it, everything is drawn whole.
 */
import type { SemanticBoardState } from "../../core/src/index.js";
import { changedLatexAtoms, chunkLatex, resolveLatexTarget, type LatexChunks, type LatexUnit } from "../../core/src/latex-chunks.js";
import { mathDisplayLines, mathSource } from "./math-text.js";
import { measureMathLine, type MeasuredUnit } from "./math-twin.js";

const SVG_NS = "http://www.w3.org/2000/svg";

interface Box { x: number; y: number; width: number; height: number }
interface MeasuredLine { chunks: LatexChunks; units: MeasuredUnit[]; offset: { x: number; y: number } }
interface Rect { x: number; y: number; width: number; height: number }

/** The display lines of a math node as the board draws them, each with its source (the board cuts at arrows). */
function displayLineSources(node: Record<string, any>): string[] | undefined {
  const content = node.content ?? {};
  if (Array.isArray(content.fragments) || (typeof content.text === "string" && !content.latex)) return undefined;
  const source = mathSource(content);
  return source ? mathDisplayLines(source) : undefined;
}

/** The elements the board typeset each display line into (`renderMath`): one `.math-line` each, or the render. */
function displayLineHosts(element: HTMLElement, count: number): HTMLElement[] | undefined {
  const render = element.querySelector<HTMLElement>(".math-render");
  if (!render || render.classList.contains("math-plain-text") || render.classList.contains("math-fragments")) return undefined;
  const lines = [...render.querySelectorAll<HTMLElement>(":scope > .math-line")];
  const hosts = lines.length ? lines : [render];
  // A line the board showed as text (decision 0045) has no formula to measure.
  if (hosts.length !== count || hosts.some((host) => !host.querySelector(".katex"))) return undefined;
  return hosts;
}

const measurements = new WeakMap<HTMLElement, { key: string; line: Omit<MeasuredLine, "offset"> | undefined }>();

/**
 * A node's lines measured, in the world's own (unscaled) coordinates: each line is placed where the board drew it (its
 * card may be shown off its layout rect, as a focused card is), not where the layout put the card. Measurements are
 * cached per host while unchanged.
 */
function measureNode(element: HTMLElement, node: Record<string, any>, world: HTMLElement): MeasuredLine[] | undefined {
  const sources = displayLineSources(node);
  const hosts = sources ? displayLineHosts(element, sources.length) : undefined;
  if (!sources || !hosts) return undefined;
  const worldRect = world.getBoundingClientRect();
  if (!worldRect.width || !world.offsetWidth) return undefined;
  const scale = world.offsetWidth / worldRect.width;
  const lines: MeasuredLine[] = [];
  for (const [index, host] of hosts.entries()) {
    const formula = host.querySelector<HTMLElement>(".katex");
    // Measured again when the line's width, its fit or its glyphs change: the formula's own parts (inline blocks) are
    // as wide as their glyphs, so a font that loads after the first measure changes the key (a display formula itself
    // is as wide as its line, whatever its fonts).
    const parts = [...(formula?.querySelector(".katex-html")?.children ?? [])].map((part) => (part as HTMLElement).offsetWidth).join(",");
    const key = `${sources[index]}|${host.clientWidth}|${formula?.style.transform ?? ""}|${parts}`;
    let cached = measurements.get(host);
    if (cached?.key !== key) {
      cached = { key, line: measureMathLine(host, sources[index]!, true) };
      measurements.set(host, cached);
    }
    if (!cached.line) return undefined;
    const hostRect = host.getBoundingClientRect();
    lines.push({ ...cached.line, offset: { x: (hostRect.left - worldRect.left) * scale, y: (hostRect.top - worldRect.top) * scale } });
  }
  return lines;
}

function unionBox(rects: ReadonlyArray<Rect>): Box | undefined {
  if (!rects.length) return undefined;
  const left = Math.min(...rects.map((rect) => rect.x)), top = Math.min(...rects.map((rect) => rect.y));
  const right = Math.max(...rects.map((rect) => rect.x + rect.width)), bottom = Math.max(...rects.map((rect) => rect.y + rect.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** The rects (node coordinates) of a run of a line's units. */
function unitRects(line: MeasuredLine, units: ReadonlyArray<LatexUnit>): Rect[] {
  return units.flatMap((unit) => {
    const index = line.chunks.units.indexOf(unit);
    return (index >= 0 ? line.units[index]?.rects ?? [] : []).map((rect) => ({ ...rect, x: rect.x + line.offset.x, y: rect.y + line.offset.y }));
  });
}

/** The box of a target's nth run over the node's lines in order, or undefined (skipped silently). */
export function targetBox(lines: ReadonlyArray<MeasuredLine>, text: string, nth: number): Box | undefined {
  let seen = 0;
  for (const line of lines) {
    for (let k = 1; k <= 9; k += 1) {
      const units = resolveLatexTarget(line.chunks, text, k);
      if (!units) break;
      seen += 1;
      if (seen === nth) return unionBox(unitRects(line, units));
    }
  }
  return undefined;
}

/**
 * The top-level atoms of a line that are new against the line it continues (decision 0046, owner rulings H1-a and
 * D6-b): an LCS over the atoms' keys across each node's display lines. None when no atom is kept (nothing continues)
 * or none is new; none when either line cannot be chunked.
 */
export function newAtoms(previousKeys: ReadonlyArray<string>, nextKeys: ReadonlyArray<string>): number[] | undefined {
  // The core's diff, over the atoms of every display line in order (it reads only the keys and their indexes).
  const lines = (keys: ReadonlyArray<string>) => ({ atomKeys: [...keys], atomIndexes: keys.map((_key, index) => index) }) as unknown as LatexChunks;
  return changedLatexAtoms(lines(previousKeys), lines(nextKeys));
}

/** The keys of a source's top-level atoms over its display lines, or undefined when a line cannot be chunked. */
function sourceAtomKeys(node: Record<string, any> | undefined): string[] | undefined {
  const sources = node ? displayLineSources(node) : undefined;
  if (!sources) return undefined;
  const keys: string[] = [];
  for (const source of sources) {
    const result = chunkLatex(source);
    if (!result.ok) return undefined;
    keys.push(...result.chunks.atomKeys);
  }
  return keys;
}

/** A small, fixed pseudo-random sequence from an id: a hand-drawn stroke that is the same on every draw. */
function seeded(id: string): () => number {
  let state = 2166136261;
  for (const character of id) state = Math.imul(state ^ character.charCodeAt(0), 16777619);
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822507);
    state = Math.imul(state ^ (state >>> 13), 3266489909);
    state ^= state >>> 16;
    return (state >>> 0) / 4294967296;
  };
}

/** The mark's path around (loop, box) or under (underline) a box, in node coordinates. */
export function markPath(style: string, box: Box, id: string): string {
  const random = seeded(id);
  const wobble = (amount: number) => (random() - 0.5) * amount;
  if (style === "underline") {
    const y = box.y + box.height + 3;
    const left = box.x - 2, right = box.x + box.width + 2, middle = (left + right) / 2;
    return `M${left.toFixed(1)},${(y + wobble(1.5)).toFixed(1)} Q${middle.toFixed(1)},${(y + 2 + wobble(1.5)).toFixed(1)} ${right.toFixed(1)},${(y + wobble(1.5)).toFixed(1)}`;
  }
  if (style === "box") {
    const pad = 4, x0 = box.x - pad, y0 = box.y - pad, x1 = box.x + box.width + pad, y1 = box.y + box.height + pad;
    return `M${(x0 + wobble(1)).toFixed(1)},${y0.toFixed(1)} L${x1.toFixed(1)},${(y0 + wobble(1)).toFixed(1)} L${(x1 + wobble(1)).toFixed(1)},${y1.toFixed(1)} L${x0.toFixed(1)},${(y1 + wobble(1)).toFixed(1)} Z`;
  }
  // A loop: an ellipse drawn by hand, starting near its top left and overshooting its start a little.
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const rx = box.width / 2 + 7, ry = box.height / 2 + 6;
  const points: string[] = [];
  const start = -2.3 + wobble(0.3), steps = 28, sweep = Math.PI * 2 + 0.35;
  for (let step = 0; step <= steps; step += 1) {
    const angle = start + (sweep * step) / steps;
    const grow = 1 + (step / steps) * 0.06 + wobble(0.025);
    points.push(`${(cx + Math.cos(angle) * rx * grow).toFixed(1)},${(cy + Math.sin(angle) * ry * grow).toFixed(1)}`);
  }
  return `M${points[0]} L${points.slice(1).join(" ")}`;
}

/** An arc from one box to another (world coordinates), bowing to the left of the two, and where its label sits. */
export function linkPath(from: Box, to: Box, id: string): { d: string; label: { x: number; y: number } } {
  const random = seeded(id);
  const start = { x: from.x + from.width / 2, y: from.y + from.height + 2 };
  const end = { x: to.x + to.width / 2, y: to.y - 2 };
  const reversed = end.y < start.y;
  const a = reversed ? { x: from.x + from.width / 2, y: from.y - 2 } : start;
  const b = reversed ? { x: to.x + to.width / 2, y: to.y + to.height + 2 } : end;
  const bow = 28 + Math.min(60, Math.abs(b.y - a.y) * 0.25) + (random() - 0.5) * 6;
  const left = Math.min(a.x, b.x) - bow;
  const c1 = { x: left, y: a.y + (b.y - a.y) * 0.15 }, c2 = { x: left, y: a.y + (b.y - a.y) * 0.85 };
  const label = { x: 0.125 * a.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * b.x, y: 0.125 * a.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * b.y };
  return { d: `M${a.x.toFixed(1)},${a.y.toFixed(1)} C${c1.x.toFixed(1)},${c1.y.toFixed(1)} ${c2.x.toFixed(1)},${c2.y.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`, label };
}

/** The highlight's strength as it is drawn: fades in, then settles to a faint tint (kept). */
export function highlightOpacity(progress: number): number {
  const peak = 0.55, rest = 0.22;
  return progress < 0.4 ? (progress / 0.4) * peak : peak - ((progress - 0.4) / 0.6) * (peak - rest);
}

const clampProgress = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1);

function svg<K extends keyof SVGElementTagNameMap>(name: K, attributes: Record<string, string>, className?: string): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  if (className) element.setAttribute("class", className);
  return element;
}

function stroke(d: string, className: string, progress: number, id: string): SVGPathElement {
  // Drawn along its length as the clock goes (pathLength 1).
  const path = svg("path", { d, pathLength: "1", "stroke-dasharray": "1", "stroke-dashoffset": String(1 - progress) }, className);
  path.dataset.id = id;
  return path;
}

function label(text: string, x: number, y: number, progress: number, className: string, id: string): SVGGElement {
  const group = svg("g", { opacity: String(Math.max(0, Math.min(1, (progress - 0.6) / 0.4))) }, className);
  group.dataset.id = id;
  const width = 8 + [...text].length * 11;
  group.append(svg("rect", { x: String(x - width / 2), y: String(y - 10), width: String(width), height: "20", rx: "9" }));
  const value = svg("text", { x: String(x), y: String(y), "text-anchor": "middle", "dominant-baseline": "middle" });
  value.textContent = text;
  group.append(value);
  return group;
}

/**
 * A drawing wrapped with the cards it is on (`data-nodes`): the spotlight's opacity goes on the wrapper, never on the
 * drawing's own (a highlight's tint, a label fading in).
 */
function onCards(nodes: string, children: ReadonlyArray<SVGElement>): SVGGElement {
  const group = svg("g", {});
  group.dataset.nodes = nodes;
  group.append(...children);
  return group;
}

/** The world layer every mark, link and highlight is drawn on, above the cards (made when first needed). */
function annotationLayer(world: HTMLElement): SVGSVGElement {
  let layer = world.querySelector<SVGSVGElement>(":scope > svg.math-annotation-layer");
  if (!layer) {
    layer = document.createElementNS(SVG_NS, "svg");
    layer.setAttribute("class", "math-annotation-layer");
    layer.setAttribute("aria-hidden", "true");
    world.insertBefore(layer, world.querySelector(":scope > .connection-label-layer"));
  }
  return layer;
}

/**
 * Draws every mark, link and highlight of the board (decision 0046) on one world layer above the cards (a mark or its
 * label near a card's edge is never cut off by the card). `elements` are the board's node elements by id, `rects`
 * their world rects. Nothing is drawn for a node the board does not show or hides. Each drawing names its cards in
 * `data-nodes` (a link both ends), so the stage's spotlight dims it with them.
 */
export function renderMathAnnotations(
  board: SemanticBoardState,
  elements: ReadonlyMap<string, HTMLElement>,
  rects: Readonly<Record<string, Rect>>,
  world: HTMLElement,
): void {
  const layer = annotationLayer(world);
  layer.replaceChildren();
  const measured = new Map<string, MeasuredLine[] | undefined>();
  /** A node's measured lines, in world coordinates. */
  const linesOf = (id: string) => {
    if (!measured.has(id)) {
      const node = board.nodes[id], element = elements.get(id);
      measured.set(id, node?.kind === "math" && element && rects[id] && !node.hidden ? measureNode(element, node, world) : undefined);
    }
    return measured.get(id);
  };
  const highlights = svg("g", {}, "math-highlights");
  layer.append(highlights);
  for (const node of Object.values(board.nodes)) {
    if (node.kind !== "math") continue;
    const marks = (node.marks ?? []) as Array<Record<string, any>>;
    const links = (node.links ?? []) as Array<Record<string, any>>;
    const highlighted = typeof node.continues === "string";
    if (!marks.length && !links.length && !highlighted) continue;
    const lines = linesOf(node.id);
    if (lines && highlighted) {
      const previous = sourceAtomKeys(board.nodes[node.continues as string]);
      const next = lines.flatMap((line, lineIndex) => line.chunks.atomKeys.map((key, position) => ({ key, line: lineIndex, atom: line.chunks.atomIndexes[position]! })));
      const added = previous ? newAtoms(previous, next.map((atom) => atom.key)) : undefined;
      const opacity = highlightOpacity(clampProgress(node.continues_progress));
      for (const index of added ?? []) {
        const { line, atom } = next[index]!;
        const box = unionBox(unitRects(lines[line]!, lines[line]!.chunks.units.filter((unit) => unit.atom === atom)));
        if (!box) continue;
        const highlight = svg("rect", { x: String(box.x - 2), y: String(box.y - 1), width: String(box.width + 4), height: String(box.height + 2), rx: "3", opacity: opacity.toFixed(3) }, "math-highlight");
        highlight.dataset.id = node.id;
        highlights.append(onCards(node.id, [highlight]));
      }
    }
    for (const mark of lines ? marks : []) {
      const box = targetBox(lines!, String(mark.target?.text ?? ""), Number(mark.target?.nth ?? 1));
      if (!box) continue;
      const progress = clampProgress(mark.progress);
      const drawn: SVGElement[] = [stroke(markPath(String(mark.style), box, String(mark.id)), `math-mark math-mark-${String(mark.style)}`, progress, String(mark.id))];
      if (typeof mark.label === "string" && mark.label) {
        const below = mark.style === "underline";
        drawn.push(label(mark.label, box.x + box.width / 2, below ? box.y + box.height + 20 : box.y - 18, progress, "math-annotation-label", String(mark.id)));
      }
      layer.append(onCards(node.id, drawn));
    }
    for (const link of links) {
      const ends = [link.from, link.to].map((end: Record<string, any> | undefined) => {
        const endLines = linesOf(String(end?.node_id ?? ""));
        return endLines ? targetBox(endLines, String(end?.text ?? ""), Number(end?.nth ?? 1)) : undefined;
      });
      if (!ends[0] || !ends[1]) continue;
      const progress = clampProgress(link.progress);
      const route = linkPath(ends[0], ends[1], String(link.id));
      const drawn: SVGElement[] = [stroke(route.d, "math-link", progress, String(link.id))];
      if (typeof link.label === "string" && link.label) drawn.push(label(link.label, route.label.x, route.label.y, progress, "math-annotation-label", String(link.id)));
      layer.append(onCards(`${String(link.from?.node_id)} ${String(link.to?.node_id)}`, drawn));
    }
  }
}
