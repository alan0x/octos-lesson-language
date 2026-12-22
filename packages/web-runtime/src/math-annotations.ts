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
/** The space a mark leaves between its target and its stroke, on each side. */
interface Padding { left: number; right: number; top: number; bottom: number }
interface Target extends Box { line: Box; padding: (style: string) => Padding }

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

/** What a mark leaves round its target: `most` where there is room, never less than `least`. */
const MARK_PADDING: Readonly<Record<string, { most: { x: number; y: number }; least: { x: number; y: number } }>> = {
  loop: { most: { x: 13, y: 10 }, least: { x: 8, y: 6 } },
  box: { most: { x: 10, y: 8 }, least: { x: 6, y: 5 } },
  underline: { most: { x: 3, y: 6 }, least: { x: 2, y: 3 } },
};
const paddingOf = (style: string) => MARK_PADDING[style] ?? MARK_PADDING.loop!;

/**
 * A mark's padding on each side of its target: full where nothing is near, less where the line's other ink is (up to
 * that ink beside it; half way to it above and below, where a fraction's bar runs between the two).
 */
export function markPadding(style: string, box: Box, others: ReadonlyArray<Rect>): Padding {
  const { most, least } = paddingOf(style);
  const fit = (gap: number, axis: "x" | "y") => Math.max(least[axis], Math.min(most[axis], gap));
  let left = Infinity, right = Infinity, top = Infinity, bottom = Infinity;
  for (const other of others) {
    if (other.y < box.y + box.height && box.y < other.y + other.height) {
      if (other.x >= box.x + box.width) right = Math.min(right, other.x - box.x - box.width);
      else if (other.x + other.width <= box.x) left = Math.min(left, box.x - other.x - other.width);
    } else if (other.x < box.x + box.width && box.x < other.x + other.width) {
      if (other.y >= box.y + box.height) bottom = Math.min(bottom, (other.y - box.y - box.height) / 2);
      else top = Math.min(top, (box.y - other.y - other.height) / 2);
    }
  }
  // The two sides of one direction stay nearly even, so the target looks centred.
  const even = (a: number, b: number): [number, number] => [Math.min(a, b + 3), Math.min(b, a + 3)];
  const [leftFit, rightFit] = even(fit(left - 2, "x"), fit(right - 2, "x")), [topFit, bottomFit] = even(fit(top, "y"), fit(bottom, "y"));
  return { left: leftFit, right: rightFit, top: topFit, bottom: bottomFit };
}

/** The box of a target's nth run over the node's lines in order, with its line's box and the room round it, or
 * undefined (skipped silently). */
export function targetBox(lines: ReadonlyArray<MeasuredLine>, text: string, nth: number): Target | undefined {
  let seen = 0;
  for (const line of lines) {
    for (let k = 1; k <= 9; k += 1) {
      const units = resolveLatexTarget(line.chunks, text, k);
      if (!units) break;
      seen += 1;
      if (seen !== nth) continue;
      const box = unionBox(unitRects(line, units));
      const lineBox = unionBox(unitRects(line, line.chunks.units));
      const others = unitRects(line, line.chunks.units.filter((unit) => !units.includes(unit)));
      return box && lineBox ? { ...box, line: lineBox, padding: (style) => markPadding(style, box, others) } : undefined;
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

const padded = (box: Box, { left, right, top, bottom }: Padding): Rect =>
  ({ x: box.x - left, y: box.y - top, width: box.width + left + right, height: box.height + top + bottom });

/** The mark's path around (loop, box) or under (underline) a box, in node coordinates. */
export function markPath(style: string, box: Box, id: string, padding: Padding = markPadding(style, box, [])): string {
  const random = seeded(id);
  const wobble = (amount: number) => (random() - 0.5) * amount;
  if (style === "underline") {
    const y = box.y + box.height + padding.bottom;
    const left = box.x - padding.left, right = box.x + box.width + padding.right, middle = (left + right) / 2;
    return `M${left.toFixed(1)},${(y + wobble(1.5)).toFixed(1)} Q${middle.toFixed(1)},${(y + 2 + wobble(1.5)).toFixed(1)} ${right.toFixed(1)},${(y + wobble(1.5)).toFixed(1)}`;
  }
  if (style === "box") {
    const around = padded(box, padding), x0 = around.x, y0 = around.y, x1 = x0 + around.width, y1 = y0 + around.height;
    return `M${(x0 + wobble(1)).toFixed(1)},${y0.toFixed(1)} L${x1.toFixed(1)},${(y0 + wobble(1)).toFixed(1)} L${(x1 + wobble(1)).toFixed(1)},${y1.toFixed(1)} L${x0.toFixed(1)},${(y1 + wobble(1)).toFixed(1)} Z`;
  }
  // A loop drawn by hand, starting near its top left and overshooting its start a little. A little squarer than an
  // ellipse, which would cut the corners of what it goes round; the longer the target, the squarer.
  const around = padded(box, padding), rx = around.width / 2, ry = around.height / 2, cx = around.x + rx, cy = around.y + ry;
  const roundness = Math.max(0.5, 0.74 - 0.03 * Math.max(box.width / box.height, box.height / box.width));
  const squarer = (value: number) => Math.sign(value) * Math.abs(value) ** roundness;
  const points: string[] = [];
  const start = -2.3 + wobble(0.3), steps = 44, sweep = Math.PI * 2 + 0.35;
  for (let step = 0; step <= steps; step += 1) {
    const angle = start + (sweep * step) / steps;
    const grow = 1 + (step / steps) * 0.06 + wobble(0.025);
    points.push(`${(cx + squarer(Math.cos(angle)) * rx * grow).toFixed(1)},${(cy + squarer(Math.sin(angle)) * ry * grow).toFixed(1)}`);
  }
  return `M${points[0]} L${points.slice(1).join(" ")}`;
}

interface Point { x: number; y: number }
const LABEL_HEIGHT = 28;
const LABEL_FONT = 13, LABEL_PADDING = 11;
/** About how wide a character is drawn, in ems: a Chinese character is a full em, twice a Latin letter. */
const characterWidth = (character: string) =>
  /[^\u0000-\u024f]/u.test(character) ? 1 : /[mwMW%@]/.test(character) ? 0.95 : /[A-Z]/.test(character) ? 0.74 : /[ijlI.,:;'|! ]/.test(character) ? 0.36 : 0.64;
/** A label's box: its text as wide as it is drawn, and its padding on both sides. */
export const labelWidth = (text: string) =>
  2 * LABEL_PADDING + LABEL_FONT * [...text].reduce((total, character) => total + characterWidth(character), 0);
const overlaps = (a: Rect, b: Rect, margin = 0) =>
  a.x < b.x + b.width + margin && b.x < a.x + a.width + margin && a.y < b.y + b.height + margin && b.y < a.y + a.height + margin;
const inside = (point: Point, rect: Rect, margin = 0) =>
  point.x >= rect.x - margin && point.x <= rect.x + rect.width + margin && point.y >= rect.y - margin && point.y <= rect.y + rect.height + margin;
const inflate = (rect: Rect, by: number): Rect => ({ x: rect.x - by, y: rect.y - by, width: rect.width + 2 * by, height: rect.height + 2 * by });

/** The first of `centers` where a label of `text` covers nothing in `blocked`; undefined when every one does. */
export function placeLabel(text: string, centers: ReadonlyArray<Point>, blocked: ReadonlyArray<Rect>): Point | undefined {
  const width = labelWidth(text);
  return centers.find((center) => {
    const rect = { x: center.x - width / 2, y: center.y - LABEL_HEIGHT / 2, width, height: LABEL_HEIGHT };
    return !blocked.some((other) => overlaps(rect, other, 2));
  });
}

/** Where a mark's label may sit, in order: beside its target (above, below, right, left), then outside its line. */
export function markLabelCenters(style: string, target: Box & { line: Box }, text: string): Point[] {
  const pad = Math.max(paddingOf(style).most.x, paddingOf(style).most.y), half = labelWidth(text) / 2, cx = target.x + target.width / 2, cy = target.y + target.height / 2, line = target.line;
  const above = { x: cx, y: target.y - pad - LABEL_HEIGHT / 2 - 2 }, below = { x: cx, y: target.y + target.height + pad + LABEL_HEIGHT / 2 + 2 };
  return [
    ...(style === "underline" ? [below, above] : [above, below]),
    { x: target.x + target.width + pad + 4 + half, y: cy },
    { x: target.x - pad - 4 - half, y: cy },
    { x: cx, y: line.y - LABEL_HEIGHT / 2 - 6 },
    { x: cx, y: line.y + line.height + LABEL_HEIGHT / 2 + 6 },
    { x: line.x + line.width + 8 + half, y: cy },
    { x: line.x - 8 - half, y: cy },
  ];
}

const bezier = (a: Point, c1: Point, c2: Point, b: Point, t: number): Point => {
  const u = 1 - t;
  return { x: u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x, y: u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y };
};

const routes = new Map<string, ReturnType<typeof routeLink>>();

/**
 * A curve from one box to another (world coordinates) that crosses as little ink as it can: it leaves each box from a
 * point on one of its sides (a quarter, half or three quarters along), outward, and of every pair of such points and
 * six reaches the one crossing the fewest points of `blocked` (the boxes themselves are where it may touch) wins, then
 * the one passing least over `cards` (the other cards' bodies), then the shortest. The same boxes give the same curve
 * (and it is kept while they do). `along` are points on it; `labelCenters` where its label may sit, from the middle out.
 */
export function linkPath(from: Box, to: Box, blocked: ReadonlyArray<Rect> = [], cards: ReadonlyArray<Rect> = []): { d: string; crossings: number; along: Point[]; labelCenters: Point[] } {
  const round = (rect: Rect) => [rect.x, rect.y, rect.width, rect.height].map((value) => Math.round(value)).join(",");
  const key = [from, to].map(round).join("|") + "#" + blocked.map(round).join(";") + "#" + cards.map(round).join(";");
  let route = routes.get(key);
  if (!route) {
    route = routeLink(from, to, blocked, cards);
    if (routes.size > 200) routes.clear();
    routes.set(key, route);
  }
  return route;
}

function routeLink(from: Box, to: Box, blocked: ReadonlyArray<Rect>, cards: ReadonlyArray<Rect>): { d: string; crossings: number; along: Point[]; labelCenters: Point[] } {
  const sides = (box: Box) => [0.25, 0.5, 0.75].flatMap((at) => [
    { at: { x: box.x + box.width * at, y: box.y - 3 }, out: { x: 0, y: -1 } },
    { at: { x: box.x + box.width * at, y: box.y + box.height + 3 }, out: { x: 0, y: 1 } },
    { at: { x: box.x - 3, y: box.y + box.height * at }, out: { x: -1, y: 0 } },
    { at: { x: box.x + box.width + 3, y: box.y + box.height * at }, out: { x: 1, y: 0 } },
  ]);
  const free = [inflate(from, 6), inflate(to, 6)];
  const span = Math.hypot(to.x - from.x, to.y - from.y) + from.width + to.width;
  // Only ink and cards a curve could reach.
  const area = inflate(unionBox([from, to])!, 1.5 * span + 60);
  const ink = blocked.filter((rect) => overlaps(rect, area)), bodies = cards.filter((rect) => overlaps(rect, area));
  let best: { a: Point; c1: Point; c2: Point; b: Point; crossings: number; over: number; length: number } | undefined;
  for (const start of sides(from)) for (const end of sides(to)) for (const share of [0.2, 0.35, 0.5, 0.7, 1, 1.4]) {
    const a = start.at, b = end.at;
    const reach = 24 + share * Math.hypot(b.x - a.x, b.y - a.y);
    const c1 = { x: a.x + start.out.x * reach, y: a.y + start.out.y * reach }, c2 = { x: b.x + end.out.x * reach, y: b.y + end.out.y * reach };
    // Sampled every 3 px or so of its control polygon (a curve is never longer), so no glyph falls between two samples.
    const steps = Math.max(48, Math.ceil((Math.hypot(c1.x - a.x, c1.y - a.y) + Math.hypot(c2.x - c1.x, c2.y - c1.y) + Math.hypot(b.x - c2.x, b.y - c2.y)) / 3));
    let crossings = 0, over = 0, length = 0, previous = a, worse = false;
    for (let step = 1; step <= steps; step += 1) {
      const point = bezier(a, c1, c2, b, step / steps);
      length += Math.hypot(point.x - previous.x, point.y - previous.y);
      previous = point;
      if (free.some((rect) => inside(point, rect))) continue;
      if (ink.some((rect) => inside(point, rect, 2))) {
        crossings += 1;
        // Already worse than the best so far: no need to follow it further.
        if (best && crossings > best.crossings) { worse = true; break; }
      }
      if (bodies.some((rect) => inside(point, rect))) over += 1;
    }
    if (worse) continue;
    const better = !best || crossings < best.crossings || (crossings === best.crossings && (over < best.over || (over === best.over && length < best.length - 0.5)));
    if (better) best = { a, c1, c2, b, crossings, over, length };
  }
  const { a, c1, c2, b } = best!;
  const f = (point: Point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`;
  return {
    d: `M${f(a)} C${f(c1)} ${f(c2)} ${f(b)}`,
    crossings: best!.crossings,
    along: Array.from({ length: 25 }, (_unused, step) => bezier(a, c1, c2, b, step / 24)),
    labelCenters: [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8].map((t) => bezier(a, c1, c2, b, t)),
  };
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
  const width = labelWidth(text);
  group.append(svg("rect", { x: String(x - width / 2), y: String(y - LABEL_HEIGHT / 2), width: String(width), height: String(LABEL_HEIGHT), rx: "11" }));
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
  // The ink a label or a link should not cover, in world coordinates: a measured line's units, else the formula
  // parts (KaTeX's .base boxes) or the whole card; and every label placed so far.
  const worldRect = world.getBoundingClientRect();
  const scale = worldRect.width ? world.offsetWidth / worldRect.width : 1;
  const toWorld = (rect: DOMRect): Rect => ({ x: (rect.left - worldRect.left) * scale, y: (rect.top - worldRect.top) * scale, width: rect.width * scale, height: rect.height * scale });
  // Labels are placed last, clear of the ink, every mark and every link: [text, where it may sit, its group, progress, id].
  const pendingLabels: Array<[string, Point[], SVGGElement, number, string]> = [];
  const drawnExtents: Array<[string, Rect]> = [];
  const cardRect = new Map<string, Rect>();
  let ink: Rect[] | undefined;
  const visible = () => Object.values(board.nodes).filter((node) => elements.get(node.id) && rects[node.id] && !node.hidden);
  const blocked = (): Rect[] => {
    ink ??= visible().flatMap((node) => {
      const element = elements.get(node.id)!;
      const lines = measured.get(node.id);
      if (lines) return lines.flatMap((line) => unitRects(line, line.chunks.units));
      const parts = [...element.querySelectorAll(".katex-html .base")].map((part) => toWorld(part.getBoundingClientRect()));
      return (parts.length ? parts : [toWorld(element.getBoundingClientRect())]).filter((rect) => rect.width > 0 && rect.height > 0);
    });
    return ink;
  };
  const cardsBut = (ids: ReadonlyArray<string>): Rect[] => visible().filter((node) => !ids.includes(node.id)).map((node) => {
    if (!cardRect.has(node.id)) cardRect.set(node.id, toWorld(elements.get(node.id)!.getBoundingClientRect()));
    return cardRect.get(node.id)!;
  });
  // Every annotated node is measured first, so the ink is the same whichever is drawn first.
  for (const node of Object.values(board.nodes)) {
    if (node.kind !== "math") continue;
    if ((node.marks as unknown[] | undefined)?.length || typeof node.continues === "string") linesOf(node.id);
    for (const link of (node.links ?? []) as Array<Record<string, any>>) { linesOf(String(link.from?.node_id ?? "")); linesOf(String(link.to?.node_id ?? "")); }
  }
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
      const padding = box.padding(String(mark.style));
      const drawn: SVGElement[] = [stroke(markPath(String(mark.style), box, String(mark.id), padding), `math-mark math-mark-${String(mark.style)}`, progress, String(mark.id))];
      {
      }
      const group = onCards(node.id, drawn);
      layer.append(group);
      drawnExtents.push([String(mark.id), inflate(padded(box, padding), 2)]);
      if (typeof mark.label === "string" && mark.label) pendingLabels.push([mark.label, markLabelCenters(String(mark.style), box, mark.label), group, progress, String(mark.id)]);
    }
    for (const link of links) {
      const ends = [link.from, link.to].map((end: Record<string, any> | undefined) => {
        const endLines = linesOf(String(end?.node_id ?? ""));
        return endLines ? targetBox(endLines, String(end?.text ?? ""), Number(end?.nth ?? 1)) : undefined;
      });
      if (!ends[0] || !ends[1]) continue;
      const progress = clampProgress(link.progress);
      const route = linkPath(ends[0], ends[1], blocked(), cardsBut([String(link.from?.node_id), String(link.to?.node_id)]));
      const group = onCards(`${String(link.from?.node_id)} ${String(link.to?.node_id)}`, [stroke(route.d, "math-link", progress, String(link.id))]);
      layer.append(group);
      // A link's label sits on its own stroke, never on another's.
      drawnExtents.push(...route.along.map((point): [string, Rect] => [`link:${String(link.id)}`, { x: point.x - 3, y: point.y - 3, width: 6, height: 6 }]));
      if (typeof link.label === "string" && link.label) pendingLabels.push([link.label, route.labelCenters, group, progress, String(link.id)]);
    }
  }
  // Each label at the first place beside its mark or along its link that covers no formula, card, mark, link or other
  // label; none when no place is.
  const placed: Rect[] = [];
  for (const [text, centers, group, progress, id] of pendingLabels) {
    const center = placeLabel(text, centers, [...blocked(), ...drawnExtents.filter(([owner]) => owner !== `link:${id}`).map(([, rect]) => rect), ...placed]);
    if (!center) continue;
    const width = labelWidth(text);
    placed.push({ x: center.x - width / 2, y: center.y - LABEL_HEIGHT / 2, width, height: LABEL_HEIGHT });
    group.append(label(text, center.x, center.y, progress, "math-annotation-label", id));
  }
}
