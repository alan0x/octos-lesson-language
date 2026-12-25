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
import { KATEX_BASES, measureMathLines, type MeasuredUnit } from "./math-twin.js";
import { textWidth } from "./text-width.js";

const SVG_NS = "http://www.w3.org/2000/svg";

interface Box { x: number; y: number; width: number; height: number }
export interface MeasuredLine { chunks: LatexChunks; units: MeasuredUnit[]; offset: { x: number; y: number } }
interface Rect { x: number; y: number; width: number; height: number }
/** The space a mark leaves between its target and its stroke, on each side. */
interface Padding { left: number; right: number; top: number; bottom: number }
/** A target's box (`ink`: as its glyphs are drawn, which its mark goes round), its line's box, and the room round its ink. */
interface Target extends Box { ink: Box; line: Box; padding: (style: string) => Padding }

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

interface PendingLine { host: HTMLElement; source: string; displayMode: boolean; key: string }

const measurements = new WeakMap<HTMLElement, { key: string; line: Omit<MeasuredLine, "offset"> }>();

export function invalidateMathAnnotations(element: HTMLElement): void {
  for (const host of element.querySelectorAll<HTMLElement>(".math-render, .math-line")) measurements.delete(host);
}

/**
 * A node's lines measured, in the world's own (unscaled) coordinates: each line is placed where the board drew it (its
 * card may be shown off its layout rect, as a focused card is), not where the layout put the card. Measurements are
 * cached per host while unchanged.
 */
function prepareNode(
  element: HTMLElement, node: Record<string, any>, worldRect: DOMRect, scale: number,
  pending: PendingLine[], hidden: Set<Element>, visible: Set<Element>,
): (() => MeasuredLine[] | undefined) | undefined {
  const sources = displayLineSources(node);
  const hosts = sources ? displayLineHosts(element, sources.length) : undefined;
  if (!sources || !hosts || !scale) return undefined;
  const offsets = hosts.map((host, index) => {
    const formula = host.querySelector<HTMLElement>(".katex");
    // Font loads change intrinsic glyph widths even when the line box stays fixed.
    const parts = [...(formula?.querySelector(".katex-html")?.children ?? [])].map((part) =>
      [part.clientWidth, part.clientHeight].join("x")).join(",");
    const style = getComputedStyle(host);
    const key = [sources[index], host.clientWidth, host.clientHeight, style.padding, style.lineHeight,
      style.fontSize, formula && getComputedStyle(formula).fontSize, formula?.style.transform, parts].join("|");
    visible.add(host);
    if (formula) visible.add(formula);
    const rect = host.getBoundingClientRect();
    const bounds = formula?.getBoundingClientRect();
    if (!rect.width || !rect.height || !bounds?.width || !bounds.height) {
      hidden.add(formula ?? host);
      measurements.delete(host);
    } else if (measurements.get(host)?.key !== key) pending.push({ host, source: sources[index]!, displayMode: true, key });
    return { x: (rect.left - worldRect.left) * scale, y: (rect.top - worldRect.top) * scale };
  });
  return () => {
    const lines: MeasuredLine[] = [];
    for (const [index, host] of hosts.entries()) {
      const line = measurements.get(host)?.line;
      if (!line) return undefined;
      lines.push({ ...line, offset: offsets[index]! });
    }
    return lines;
  };
}

function unionBox(rects: ReadonlyArray<Rect>): Box | undefined {
  if (!rects.length) return undefined;
  const left = Math.min(...rects.map((rect) => rect.x)), top = Math.min(...rects.map((rect) => rect.y));
  const right = Math.max(...rects.map((rect) => rect.x + rect.width)), bottom = Math.max(...rects.map((rect) => rect.y + rect.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** The rects (node coordinates) of a run of a line's units: their boxes, or their ink as drawn. */
function unitRects(line: MeasuredLine, units: ReadonlyArray<LatexUnit>, of: "rects" | "ink" = "rects"): Rect[] {
  return units.flatMap((unit) => {
    const index = line.chunks.units.indexOf(unit);
    return (index >= 0 ? line.units[index]?.[of] ?? [] : []).map((rect) => ({ ...rect, x: rect.x + line.offset.x, y: rect.y + line.offset.y }));
  });
}

/** The width a mark is drawn with (`.math-mark` in styles.css). */
export const MARK_STROKE = 2.4;
/** What a mark leaves round its target where there is room, to the middle of its stroke. */
const MARK_PADDING: Readonly<Record<string, { x: number; y: number }>> = {
  loop: { x: 13, y: 13 },
  box: { x: 10, y: 10 },
  underline: { x: 3, y: 8 },
};

/**
 * A mark's padding on each side of its target: full where nothing is near, and never so much that its stroke reaches
 * the other ink (its line's and the node's other display lines'). In a gap narrower than the stroke needs, the middle
 * of the gap. Ink off a corner, such as a script, limits the side it is further away on, which costs the least.
 */
export function markPadding(style: string, box: Box, others: ReadonlyArray<Rect>): Padding {
  const most = MARK_PADDING[style] ?? MARK_PADDING.loop!;
  const room: Padding = { left: Infinity, right: Infinity, top: Infinity, bottom: Infinity };
  for (const other of others) {
    const gaps: Padding = {
      left: box.x - other.x - other.width, right: other.x - box.x - box.width,
      top: box.y - other.y - other.height, bottom: other.y - box.y - box.height,
    };
    const side = (Object.keys(gaps) as Array<keyof Padding>).reduce((best, each) => (gaps[each] > gaps[best] ? each : best));
    // Ink within the target's own box: no side keeps clear of it.
    const x = other.x + other.width / 2, y = other.y + other.height / 2;
    if (gaps[side] < 0 && x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height) continue;
    room[side] = Math.min(room[side], Math.max(0, gaps[side]));
  }
  const fit = (gap: number, wanted: number) => Math.min(wanted, Math.max(gap / 2, gap - MARK_STROKE / 2 - 1));
  // The two sides of one direction stay nearly even, so the target looks centred.
  const even = (a: number, b: number): [number, number] => [Math.min(a, b + 4), Math.min(b, a + 4)];
  const [left, right] = even(fit(room.left, most.x), fit(room.right, most.x)), [top, bottom] = even(fit(room.top, most.y), fit(room.bottom, most.y));
  return { left, right, top, bottom };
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
      const box = unionBox(unitRects(line, units)), ink = unionBox(unitRects(line, units, "ink"));
      const lineBox = unionBox(unitRects(line, line.chunks.units));
      const others = lines.flatMap((each) => unitRects(each, each === line ? line.chunks.units.filter((unit) => !units.includes(unit)) : each.chunks.units, "ink"));
      return box && ink && lineBox ? { ...box, ink, line: lineBox, padding: (style) => markPadding(style, ink, others) } : undefined;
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

/** The room a mark takes, its stroke included: nothing it draws falls outside. */
export function markExtent(style: string, box: Box, padding: Padding = markPadding(style, box, [])): Rect {
  const drawn = padded(box, padding);
  const ends = style === "underline" ? { ...drawn, y: box.y + box.height, height: padding.bottom } : drawn;
  return inflate(ends, MARK_STROKE / 2);
}

/**
 * A rounded rectangle a loop goes along: `share` of the way out from the box to its padding. The corners' radii are 2.2
 * times the padding there (half the side at most), which leaves the box's own corners inside, whatever its shape.
 */
function loopContour(box: Box, padding: Padding, share: number): Point[] {
  const at = { left: padding.left * share, right: padding.right * share, top: padding.top * share, bottom: padding.bottom * share };
  const around = padded(box, at), right = around.x + around.width, bottom = around.y + around.height;
  const corner = (x: number, y: number, padX: number, padY: number, from: number): Point[] => {
    const rx = Math.min(around.width / 2, 2.2 * padX), ry = Math.min(around.height / 2, 2.2 * padY);
    const cx = x === around.x ? x + rx : x - rx, cy = y === around.y ? y + ry : y - ry;
    return Array.from({ length: 9 }, (_unused, step) => {
      const angle = from + (Math.PI / 2) * (step / 8);
      return { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
    });
  };
  // Clockwise from the top edge's left end.
  return [
    ...corner(right, around.y, at.right, at.top, -Math.PI / 2), ...corner(right, bottom, at.right, at.bottom, 0),
    ...corner(around.x, bottom, at.left, at.bottom, Math.PI / 2), ...corner(around.x, around.y, at.left, at.top, Math.PI),
  ];
}

/** The mark's path around (loop, box) or under (underline) a box, in node coordinates: always between the box and
 * its padding, so it never crosses the target nor leaves the room kept for it. */
export function markPath(style: string, box: Box, id: string, padding: Padding = markPadding(style, box, [])): string {
  const random = seeded(id);
  const f = (point: Point) => `${point.x.toFixed(2)},${point.y.toFixed(2)}`;
  if (style === "underline") {
    const lowest = box.y + box.height + padding.bottom, sag = Math.min(2, padding.bottom * 0.4);
    const left = box.x - padding.left, right = box.x + box.width + padding.right;
    const end = () => lowest - sag * (0.5 + 0.4 * random());
    return `M${f({ x: left, y: end() })} Q${f({ x: (left + right) / 2, y: lowest })} ${f({ x: right, y: end() })}`;
  }
  if (style === "box") {
    const around = padded(box, padding), right = around.x + around.width, bottom = around.y + around.height;
    // Each corner a little off, inward.
    const off = (pad: number) => random() * Math.min(1, pad * 0.3);
    return `M${f({ x: around.x + off(padding.left), y: around.y })} L${f({ x: right, y: around.y + off(padding.top) })} `
      + `L${f({ x: right - off(padding.right), y: bottom })} L${f({ x: around.x, y: bottom - off(padding.bottom) })} Z`;
  }
  // A loop drawn by hand: once round and a little further, drifting outward so its end passes outside its start.
  const total = loopContour(box, padding, 1).length, overshoot = 5, phase = random() * 6, first = 27 + Math.floor(random() * 4);
  const points = Array.from({ length: total + overshoot + 1 }, (_unused, step) => {
    const share = 0.8 + 0.16 * (step / (total + overshoot)) + 0.04 * Math.sin(phase + step / 4);
    return loopContour(box, padding, Math.min(1, share))[(first + step) % total]!;
  });
  return `M${points.map(f).join(" L")}`;
}

interface Point { x: number; y: number }
const LABEL_HEIGHT = 28;
const LABEL_FONT = 13, LABEL_PADDING = 11;
/** A label's box: its text as wide as it is drawn, and its padding on both sides. */
export const labelWidth = (text: string) =>
  2 * LABEL_PADDING + textWidth(text, LABEL_FONT);
const overlaps = (a: Rect, b: Rect, margin = 0) =>
  a.x < b.x + b.width + margin && b.x < a.x + a.width + margin && a.y < b.y + b.height + margin && b.y < a.y + a.height + margin;
const inside = (point: Point, rect: Rect, margin = 0) =>
  point.x >= rect.x - margin && point.x <= rect.x + rect.width + margin && point.y >= rect.y - margin && point.y <= rect.y + rect.height + margin;
const inflate = (rect: Rect, by: number): Rect => ({ x: rect.x - by, y: rect.y - by, width: rect.width + 2 * by, height: rect.height + 2 * by });

/** What a label keeps from everything it must not cover, at least; its first places keep a little more. */
const LABEL_CLEAR = 2, LABEL_GAP = 4;
/** The first of `centers` where a label of `text` covers nothing in `blocked`; undefined when every one does. */
export function placeLabel(text: string, centers: ReadonlyArray<Point>, blocked: ReadonlyArray<Rect>): Point | undefined {
  const width = labelWidth(text);
  return centers.find((center) => {
    const rect = { x: center.x - width / 2, y: center.y - LABEL_HEIGHT / 2, width, height: LABEL_HEIGHT };
    return !blocked.some((other) => overlaps(rect, other, LABEL_CLEAR));
  });
}

/** Where a mark's label may sit, in order: beside the mark as drawn (above, below, right, left), then outside its line. */
export function markLabelCenters(style: string, target: Box & { line: Box }, text: string, extent: Rect = markExtent(style, target)): Point[] {
  const half = labelWidth(text) / 2, tall = LABEL_HEIGHT / 2, cx = target.x + target.width / 2, cy = target.y + target.height / 2;
  // An underline takes no room above its target, whose own ink the label keeps clear of there.
  const mark = unionBox([target, extent])!, all = unionBox([target.line, extent])!;
  const around = ({ x, y, width, height }: Rect, gap: number) => ({
    above: { x: cx, y: y - gap - tall }, below: { x: cx, y: y + height + gap + tall },
    right: { x: x + width + gap + half, y: cy }, left: { x: x - gap - half, y: cy },
  });
  const near = around(mark, LABEL_GAP), far = around(all, LABEL_GAP + 2);
  return [...(style === "underline" ? [near.below, near.above] : [near.above, near.below]), near.right, near.left, far.above, far.below, far.right, far.left];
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
  hidden: Set<Element>, visible: Set<Element>,
): boolean {
  const targets = new Set<string>();
  let hasLinks = false, needsInk = false;
  for (const node of Object.values(board.nodes)) {
    if (node.kind !== "math") continue;
    const marks = (node.marks ?? []) as Array<Record<string, any>>;
    if (marks.length || typeof node.continues === "string") targets.add(node.id);
    if (marks.some(mark => mark.label)) needsInk = true;
    for (const link of (node.links ?? []) as Array<Record<string, any>>) {
      hasLinks = needsInk = true;
      targets.add(String(link.from?.node_id ?? ""));
      targets.add(String(link.to?.node_id ?? ""));
    }
  }
  if (!targets.size) {
    world.querySelector(":scope > svg.math-annotation-layer")?.remove();
    return true;
  }

  // The ink a label or a link should not cover, in world coordinates: a measured line's units, else the formula
  // parts (KaTeX's .base boxes) or the whole card; and every label placed so far.
  const worldRect = world.getBoundingClientRect();
  const scale = worldRect.width ? world.offsetWidth / worldRect.width : 0;
  if (!scale || !worldRect.height) {
    world.querySelector(":scope > svg.math-annotation-layer")?.remove();
    hidden.add(world);
    return false;
  }
  const toWorld = (rect: DOMRect): Rect => ({ x: (rect.left - worldRect.left) * scale, y: (rect.top - worldRect.top) * scale, width: rect.width * scale, height: rect.height * scale });
  // Labels are placed last, clear of the ink, every mark and every link: [text, where it may sit, its group, progress, id].
  const pendingLabels: Array<[string, Point[], SVGGElement, number, string]> = [];
  const drawnExtents: Array<[string, Rect]> = [];
  // Read all live geometry before attaching measurement twins or changing the overlay.
  const pending: PendingLine[] = [];
  const prepared = new Map<string, () => MeasuredLine[] | undefined>();
  const cardRects = new Map<string, Rect>();
  const fallbackInk = new Map<string, Rect[]>();
  for (const node of Object.values(board.nodes)) {
    const element = elements.get(node.id);
    if (!element || !rects[node.id] || node.hidden) continue;
    if (targets.has(node.id) && node.kind === "math") {
      const read = prepareNode(element, node, worldRect, scale, pending, hidden, visible);
      if (read) prepared.set(node.id, read);
    }
    if (hasLinks) cardRects.set(node.id, toWorld(element.getBoundingClientRect()));
    if (!needsInk) continue;
    const parts = [...element.querySelectorAll(KATEX_BASES)].map(part => toWorld(part.getBoundingClientRect()));
    if (!parts.length) parts.push(cardRects.get(node.id) ?? toWorld(element.getBoundingClientRect()));
    fallbackInk.set(node.id, parts.filter(rect => rect.width > 0 && rect.height > 0));
  }
  let complete = true;
  measureMathLines(pending).forEach((line, index) => {
    const { host, key } = pending[index]!;
    if (line) measurements.set(host, { key, line });
    else {
      measurements.delete(host);
      complete = false;
    }
  });
  const measured = new Map([...prepared].map(([id, read]) => [id, read()]));
  const ink = [...fallbackInk].flatMap(([id, fallback]) =>
    measured.get(id)?.flatMap(line => unitRects(line, line.chunks.units)) ?? fallback);
  const cardsBut = (ids: readonly string[]) => [...cardRects].flatMap(([id, rect]) => ids.includes(id) ? [] : [rect]);
  const layer = world.ownerDocument.createDocumentFragment();
  const highlights = svg("g", {}, "math-highlights");
  layer.append(highlights);
  for (const node of Object.values(board.nodes)) {
    if (node.kind !== "math") continue;
    const marks = (node.marks ?? []) as Array<Record<string, any>>;
    const links = (node.links ?? []) as Array<Record<string, any>>;
    const highlighted = typeof node.continues === "string";
    if (!marks.length && !links.length && !highlighted) continue;
    const lines = measured.get(node.id);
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
      const drawn: SVGElement[] = [stroke(markPath(String(mark.style), box.ink, String(mark.id), padding), `math-mark math-mark-${String(mark.style)}`, progress, String(mark.id))];
      const group = onCards(node.id, drawn);
      layer.append(group);
      const extent = markExtent(String(mark.style), box.ink, padding);
      drawnExtents.push([String(mark.id), extent]);
      if (typeof mark.label === "string" && mark.label) pendingLabels.push([mark.label, markLabelCenters(String(mark.style), box, mark.label, extent), group, progress, String(mark.id)]);
    }
    for (const link of links) {
      const ends = [link.from, link.to].map((end: Record<string, any> | undefined) => {
        const endLines = measured.get(String(end?.node_id ?? ""));
        return endLines ? targetBox(endLines, String(end?.text ?? ""), Number(end?.nth ?? 1)) : undefined;
      });
      if (!ends[0] || !ends[1]) continue;
      const progress = clampProgress(link.progress);
      const route = linkPath(ends[0], ends[1], ink, cardsBut([String(link.from?.node_id), String(link.to?.node_id)]));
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
    const center = placeLabel(text, centers, [...ink, ...drawnExtents.filter(([owner]) => owner !== `link:${id}`).map(([, rect]) => rect), ...placed]);
    if (!center) continue;
    const width = labelWidth(text);
    placed.push({ x: center.x - width / 2, y: center.y - LABEL_HEIGHT / 2, width, height: LABEL_HEIGHT });
    group.append(label(text, center.x, center.y, progress, "math-annotation-label", id));
  }
  annotationLayer(world).replaceChildren(layer);
  return complete && !hidden.size;
}
