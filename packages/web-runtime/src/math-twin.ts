/**
 * The measurement twin of a typeset math line (Living Math lite, decision 0046): a hidden copy of the line in which every
 * atom of `latexTwinSource` is wrapped in an \htmlId, laid out with the same KaTeX settings, font and fit as the visible
 * formula, so each unit's box can be read and drawn over the visible line. The visible line keeps `trust: false`; the
 * twin is the only render with trust, and its trust is a function that admits only \htmlId with an id minted for that
 * one twin. A line containing \htmlId (or any excluded command) refuses to chunk, so no twin is built for it.
 */
import katex from "katex";
import { chunkLatex, latexTwinSource, type LatexChunks, type LatexUnit } from "../../core/src/latex-chunks.js";
import { KATEX_OPTIONS } from "./math-text.js";

export interface MeasuredUnit {
  key: string;
  atom: number;
  /** Its glyphs' boxes, each as tall as its line of text. */
  rects: Array<{ x: number; y: number; width: number; height: number }>;
  /** The same as tall and wide as the glyphs are drawn: what a stroke near them has to miss. */
  ink: Array<{ x: number; y: number; width: number; height: number }>;
}

/** What a check may inspect of a twin before it is removed: the twin element, the ids issued, any trust denial. */
export type MathTwinProbe = (twin: HTMLElement, detail: { issued: ReadonlySet<string>; denied: readonly string[] }) => void;

type TrustContext = { command: string; id?: string };

/**
 * Ids for ONE twin: `lm<80-bit random nonce, base36>-<n>`, a fresh nonce per twin from crypto.getRandomValues. `trust`
 * admits exactly the ids in `issued`; `clear` empties the set once the twin is measured.
 */
export function createTwinIds(): {
  idFor(path: string): string;
  trust(context: TrustContext): boolean;
  readonly issued: ReadonlySet<string>;
  readonly byPath: ReadonlyMap<string, string>;
  readonly denied: readonly string[];
  clear(): void;
} {
  const bytes = new Uint8Array(10);
  globalThis.crypto.getRandomValues(bytes);
  const nonce = Array.from(bytes, (byte) => byte.toString(36).padStart(2, "0")).join("");
  const issued = new Set<string>(); const byPath = new Map<string, string>(); const denied: string[] = [];
  let next = 0;
  return {
    idFor(path) {
      const id = `lm${nonce}-${(next++).toString(36)}`;
      issued.add(id); byPath.set(path, id);
      return id;
    },
    trust(context) {
      const ok = context.command === "\\htmlId" && typeof context.id === "string" && issued.has(context.id);
      if (!ok) denied.push(`${context.command}:${context.id ?? ""}`);
      return ok;
    },
    issued, byPath, denied,
    clear() { issued.clear(); byPath.clear(); },
  };
}

type Box = { left: number; top: number; right: number; bottom: number };

/** Elements whose border or background is ink: fraction bars, over- and underlines, boxes. */
const INK_CLASSES = ["frac-line", "overline-line", "underline-line", "katex-rule", "katex-sout", "fbox", "fcolorbox", "boxpad"];
export const KATEX_BASES = ".katex-html > .katex-base, .katex-html > .base";

let inkContext: CanvasRenderingContext2D | null | undefined;

/** What a text node's glyphs cover, from its font's own metrics; `line`, its line box, where those are not known. */
function glyphInk(text: Text, line: DOMRect): Box {
  inkContext ??= text.ownerDocument.createElement("canvas").getContext("2d");
  const style = getComputedStyle(text.parentElement!);
  if (!inkContext) return line;
  inkContext.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const glyphs = inkContext.measureText(text.data.trim());
  const scale = line.height / (glyphs.fontBoundingBoxAscent + glyphs.fontBoundingBoxDescent);
  if (!Number.isFinite(scale) || scale <= 0) return line;
  const baseline = line.top + glyphs.fontBoundingBoxAscent * scale;
  return {
    left: line.left - glyphs.actualBoundingBoxLeft * scale, right: line.left + glyphs.actualBoundingBoxRight * scale,
    top: baseline - glyphs.actualBoundingBoxAscent * scale, bottom: baseline + glyphs.actualBoundingBoxDescent * scale,
  };
}

/**
 * The ink of `element` in viewport px: glyph boxes (a Range over each text node), SVG (radicals, stretchy arrows) and
 * ruled elements. Pieces inside a nested wrapped element (any descendant carrying an id) belong to that element and are
 * left out, so a scripted base's box excludes its scripts and primes, and a fraction's own ink is its bar. `asDrawn`
 * takes each glyph as it is drawn instead of its line box.
 */
function ownInk(element: Element, asDrawn: boolean): Box | undefined {
  let box: Box | undefined;
  const add = (rect: Box): void => {
    if (rect.right <= rect.left && rect.bottom <= rect.top) return;
    box = box
      ? { left: Math.min(box.left, rect.left), top: Math.min(box.top, rect.top), right: Math.max(box.right, rect.right), bottom: Math.max(box.bottom, rect.bottom) }
      : { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
  };
  const range = element.ownerDocument.createRange();
  const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node instanceof Element && node !== element && node.hasAttribute("id")) return NodeFilter.FILTER_REJECT;
      if (node instanceof Element && node.localName === "svg") { add(node.getBoundingClientRect()); return NodeFilter.FILTER_REJECT; }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!node.textContent?.replace(/[\s​]/gu, "")) continue;
      range.selectNodeContents(node);
      const line = range.getBoundingClientRect();
      add(asDrawn ? glyphInk(node as Text, line) : line);
    } else if (INK_CLASSES.some((name) => (node as Element).classList.contains(name))) {
      add((node as Element).getBoundingClientRect());
    }
  }
  return box;
}

const boxOf = (element: Element, asDrawn: boolean): Box | undefined => {
  const ink = ownInk(element, asDrawn);
  if (ink) return ink;
  const rect = element.getBoundingClientRect();
  return rect.width > 0 || rect.height > 0 ? { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom } : undefined;
};

/** The \left..\right group's own span inside a wrapped element (a scripted one sits as the first child of the outer span). */
function leftRight(element: Element): Element | undefined {
  const inner = [...element.querySelectorAll(".minner")].find((each) => each.closest("[id]") === element);
  if (!inner) return undefined;
  return inner.lastElementChild?.classList.contains("msupsub") ? inner.firstElementChild ?? undefined : inner;
}

function unitBox(unit: LatexUnit, element: Element, middleIndex: number, asDrawn: boolean): Box | undefined {
  if (unit.part === "open" || unit.part === "close" || unit.part === "middle") {
    const group = leftRight(element);
    const delimiters = group ? [...group.children] : [];
    if (delimiters.length < 2) return undefined;
    if (unit.part === "open") return boxOf(delimiters[0]!, asDrawn);
    if (unit.part === "close") return boxOf(delimiters[delimiters.length - 1]!, asDrawn);
    const middles = delimiters.slice(1, -1).filter((each) => !each.hasAttribute("id") && !each.classList.contains("mspace"));
    const middle = middles[middleIndex];
    return middle ? boxOf(middle, asDrawn) : undefined;
  }
  return boxOf(element, asDrawn);
}

/** The formula's reference point: the left of its content (first base) and the top of its .katex-html. */
function reference(root: Element): { x: number; y: number } {
  const bases = [...root.parentElement!.querySelectorAll(KATEX_BASES)];
  const rootRect = root.getBoundingClientRect();
  const x = bases.length ? Math.min(...bases.map((base) => base.getBoundingClientRect().left)) : rootRect.left;
  return { x, y: rootRect.top };
}

/**
 * Measures a typeset line: `host` is the element `typesetMath(source, host, displayMode)` rendered into (it contains
 * .katex). Builds the hidden twin inside `host` (absolute, visibility hidden, aria-hidden, the host's font, and the
 * visible formula's fit transform), renders it with KaTeX trust as a function that admits only \htmlId with an id in
 * the exact set minted for this one twin, reads every unit's rects, removes the twin and clears the set. Rects are in
 * `host`'s own unscaled CSS px: a glyph's offset from the twin formula's reference point, added to the visible formula's
 * reference point, with any transform of host's ancestors divided out.
 * Returns undefined (silently) when the line refuses to chunk, KaTeX throws, or any issued id is missing.
 */
export function measureMathLine(
  host: HTMLElement,
  source: string,
  displayMode: boolean,
  probe?: MathTwinProbe,
): { chunks: LatexChunks; units: MeasuredUnit[] } | undefined {
  return measureMathLines([{ host, source, displayMode, probe }])[0];
}

interface MathLineRequest { host: HTMLElement; source: string; displayMode: boolean; probe?: MathTwinProbe }

/** Prepare off-tree, attach all twins together, then measure all of them before removing any. */
export function measureMathLines(requests: readonly MathLineRequest[]): ReturnType<typeof measureMathLine>[] {
  const cleanup: Array<() => void> = [];
  try {
    const twins = requests.map(request => prepareTwin(request, cleanup));
    for (const item of twins) if (item) item.host.append(item.twin);
    return twins.map(item => item?.read());
  } finally {
    for (const clear of cleanup) clear();
  }
}

function prepareTwin({ host, source, displayMode, probe }: MathLineRequest, cleanup: Array<() => void>) {
  const chunked = chunkLatex(source);
  if (!chunked.ok) return undefined;
  const visibleRoot = host.querySelector(".katex .katex-html");
  const visibleFormula = visibleRoot?.closest<HTMLElement>(".katex");
  if (!visibleRoot || !visibleFormula || host.offsetWidth <= 0) return undefined;
  const hostRect = host.getBoundingClientRect();
  const scale = hostRect.width / host.offsetWidth;
  if (!Number.isFinite(scale) || scale <= 0) return undefined;

  const ids = createTwinIds();
  const twin = host.ownerDocument.createElement("div");
  cleanup.push(() => { twin.remove(); ids.clear(); });
  twin.className = "math-twin";
  twin.setAttribute("aria-hidden", "true");
  const style = getComputedStyle(host);
  const contentWidth = host.clientWidth - (Number.parseFloat(style.paddingLeft) || 0) - (Number.parseFloat(style.paddingRight) || 0);
  twin.style.cssText = "position:absolute;left:0;top:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none;white-space:nowrap;"
    + (displayMode && contentWidth > 0 ? `width:${contentWidth}px;` : "width:max-content;");
  const twinSource = latexTwinSource(chunked.chunks, ids.idFor);
  try {
    katex.render(twinSource, twin, { ...KATEX_OPTIONS, displayMode, throwOnError: true, trust: (context) => ids.trust(context as TrustContext) });
  } catch {
    return undefined;
  }
  // The board may fit a long line with transform: scale() on .katex (fitRenderedMath): the twin takes the same fit.
  const twinFormula = twin.querySelector<HTMLElement>(".katex");
  const twinRoot = twin.querySelector(".katex .katex-html");
  if (!twinFormula || !twinRoot) return undefined;
  twinFormula.style.fontSize = getComputedStyle(visibleFormula).fontSize;
  // Inline base metrics on the visible line are not inherited by its twin.
  const bases = visibleRoot.querySelectorAll(KATEX_BASES);
  twinRoot.querySelectorAll<HTMLElement>(KATEX_BASES).forEach((base, index) => {
    if (bases[index]) base.style.fontSize = getComputedStyle(bases[index]).fontSize;
  });
  twinFormula.style.transform = visibleFormula.style.transform;
  twinFormula.style.transformOrigin = visibleFormula.style.transformOrigin;
  const visibleDisplay = visibleFormula.parentElement?.classList.contains("katex-display") ? visibleFormula.parentElement : undefined;
  if (visibleDisplay?.classList.contains("math-fitted")) twinFormula.parentElement?.classList.add("math-fitted");

  const elements = new Map<string, Element>();
  for (const element of twin.querySelectorAll("[id]")) {
    if (!ids.issued.has(element.id) || elements.has(element.id)) return undefined;
    elements.set(element.id, element);
  }
  if (elements.size !== ids.issued.size) return undefined;

  const read = () => {
    const from = reference(twinRoot); const to = reference(visibleRoot);
    const local = (box: Box) => ({
      x: (box.left - from.x + to.x - hostRect.left) / scale,
      y: (box.top - from.y + to.y - hostRect.top) / scale,
      width: (box.right - box.left) / scale,
      height: (box.bottom - box.top) / scale,
    });
    const middles = new Map<string, number>();
    const units = chunked.chunks.units.map((unit): MeasuredUnit => {
      const element = elements.get(ids.byPath.get(unit.path) ?? "");
      const middleIndex = unit.part === "middle" ? middles.get(unit.path) ?? 0 : 0;
      if (unit.part === "middle") middles.set(unit.path, middleIndex + 1);
      const measured = (asDrawn: boolean) => {
        const box = element ? unitBox(unit, element, middleIndex, asDrawn) : undefined;
        return box ? [local(box)] : [];
      };
      return { key: unit.key, atom: unit.atom, rects: measured(false), ink: measured(true) };
    });
    probe?.(twin, { issued: ids.issued, denied: ids.denied });
    return { chunks: chunked.chunks, units };
  };
  return { host, twin, read };
}
