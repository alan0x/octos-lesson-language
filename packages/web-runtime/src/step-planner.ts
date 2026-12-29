import { planFocusCamera, unionRects, type CameraState, type ViewportInsets } from "./camera.js";
import type { Rect } from "./layout.js";

/**
 * Lays out one whole Step before it plays (decision 0050). A Step is placed from its own cards, the cards of the Steps
 * before it and the screen, never from a later Step, so the result is the same for a lesson that arrives Step by Step, a
 * packaged one, a replay and a jump. Pure: the board view measures the cards and draws what is revealed.
 */

/** Smallest scale a frame may have when nothing readable holds what a Beat needs. Reported, never counted as planned. */
export const LAST_RESORT_SCALE = .55;
const CARD_GAP = 16, COLUMN_GAP = 20, BESIDE_GAP = 28, STEP_GAP = 28, ROW_GAP = 72;
/** Clearance between a new block and the cards of other Steps. */
const CLEARANCE = 12;
const MAX_COLUMNS = 4;
/** Kept free around a frame when it cannot have the host's own margin. */
const SMALL_MARGIN = 12;
/** Candidates that get the full camera check, best estimate first. */
const CHECKED_CANDIDATES = 12;

export interface PlannerCard {
  id: string;
  /** Authored reference, when the explanation was placed beside a particular picture. */
  anchor?: string;
  visual: boolean;
  width: number;
  height: number;
  /** Room kept under the card for the controls the host docks there. */
  below: number;
}
export interface PlannerBeat { id: string; visuals: string[]; cards: string[]; implied?: true }
export interface PlannerStep { id: string; cards: PlannerCard[]; beats: PlannerBeat[] }

export interface PlannerScreen {
  width: number;
  height: number;
  insets: ViewportInsets;
  /** The scale the host wants lessons read at. */
  readingScale: number;
  /** The smallest scale that still counts as readable on this device. */
  minimumScale: number;
  maximumScale: number;
  /** `LAST_RESORT_SCALE`, or the host's own camera floor where that is lower (a phone, held close). */
  lastResortScale?: number;
}

export type StepArrangement = "beside" | "around" | "below" | "sequence";
export type OverflowReason =
  /** Everything is in the frame, but smaller than the device's readable scale. */
  | "small"
  /** Not every card the Beat works on fits with its visual. */
  | "cards"
  /** The visual does not fit in the frame with what is being written. */
  | "visual";

export interface PlannedFrame {
  beats: string[];
  /** Cards kept whole in the frame, revealed or not. */
  cards: string[];
  /** The visuals the frame's Beats are about; one that is not in `cards` is an overflow. */
  visuals: string[];
  overflow?: { reason: OverflowReason; missing: string[] };
  /** Beats of the frame whose Step only inherits its visual, and that had to go without it. */
  without?: number;
}

export interface PlannedStep {
  id: string;
  /** What was placed, to frame it again on another screen. */
  source: PlannerStep;
  /** Room reserved for each card of the Step, controls included, in region coordinates. */
  rects: Record<string, Rect>;
  /** The part of a card's room that is the card. */
  heights: Record<string, number>;
  frames: PlannedFrame[];
  arrangement: StepArrangement;
  /** The smallest frame's scale. */
  scale: number;
  /** The teaching row the Step is in, named by the row's first card. */
  row: string;
}

/** Measures cards at given widths: the tallest each gets in any state of the Step. */
export type MeasureHeights = (widths: Record<string, number>) => Record<string, number>;

const overlap = (a: Rect, b: Rect, gap = CLEARANCE) => a.x < b.x + b.width + gap && a.x + a.width + gap > b.x
  && a.y < b.y + b.height + gap && a.y + a.height + gap > b.y;
const right = (rect: Rect) => rect.x + rect.width;
const bottom = (rect: Rect) => rect.y + rect.height;
const unique = <T>(values: T[]) => [...new Set(values)];

/** The readable threshold may be higher than the absolute floor for an overflowing frame. */
export function readableMinimum(minimum: number, readingScale: number): number {
  return Math.min(readingScale, Number.isFinite(minimum) && minimum > 0 ? minimum : LAST_RESORT_SCALE);
}

const cameraFloor = (screen: PlannerScreen) => Math.min(screen.maximumScale,
  readableMinimum(screen.minimumScale, screen.readingScale), screen.lastResortScale ?? LAST_RESORT_SCALE);

/** Whether every part is inside the board's clear area at `camera`. */
export function showsWhole(parts: Rect[], camera: CameraState, screen: Pick<PlannerScreen, "width" | "height" | "insets">): boolean {
  const { insets } = screen;
  return parts.length > 0 && parts.every((part) => {
    const x = camera.panX + part.x * camera.scale, y = camera.panY + part.y * camera.scale;
    const w = part.width * camera.scale, h = part.height * camera.scale;
    return x >= (insets.left ?? 0) - .5 && y >= (insets.top ?? 0) - .5
      && x + w <= screen.width - (insets.right ?? 0) + .5 && y + h <= screen.height - (insets.bottom ?? 0) + .5
      && !(insets.occlusions ?? []).some((box) => x < box.x + box.width && x + w > box.x && y < box.y + box.height && y + h > box.y);
  });
}

/**
 * The camera that shows `parts` whole, clear of everything the host floats over the board. It keeps the host's margin
 * while the parts stay at the reading scale, gives up margin before size, and size last. Undefined below `floor`.
 */
export function frameCamera(parts: Rect[], screen: PlannerScreen, floor = readableMinimum(screen.minimumScale, screen.readingScale)): CameraState | undefined {
  if (!parts.length || !(screen.width > 0) || !(screen.height > 0)) return undefined;
  const wanted = Math.min(screen.readingScale, screen.maximumScale);
  const own = screen.insets.focusMargin ?? 70;
  let best: CameraState | undefined;
  for (const margin of unique([own, Math.min(own, 40), Math.min(own, 24), Math.min(own, SMALL_MARGIN)])) {
    const camera = planFocusCamera(parts, { panX: 0, panY: 0, scale: 1 }, screen, "course",
      { ...screen.insets, focusMargin: margin }, 0, screen.maximumScale, parts);
    if (!(camera.scale > 0) || !showsWhole(parts, camera, screen)) continue;
    if (camera.scale >= floor && camera.scale >= wanted - 1e-6) return camera;
    if (!best || camera.scale > best.scale) best = camera;
  }
  return best && best.scale >= floor ? best : undefined;
}

/** A single oversized card can still fail the fit test. Keep the floor and center the overflow. */
export function displayCamera(parts: Rect[], screen: PlannerScreen): CameraState {
  const floor = cameraFloor(screen);
  return frameCamera(parts, screen, floor) ?? planFocusCamera(parts, { panX: 0, panY: 0, scale: 1 },
    screen, "detail", { ...screen.insets, focusMargin: 0 }, floor, floor, parts);
}

/** Room for cards on the screen at a scale, in board units: a quick bound before the camera itself is asked. */
function room(screen: PlannerScreen, scale: number): { width: number; height: number } {
  const { insets } = screen;
  return {
    width: Math.max(1, (screen.width - (insets.left ?? 0) - (insets.right ?? 0) - 2 * SMALL_MARGIN) / scale),
    height: Math.max(1, (screen.height - (insets.top ?? 0) - (insets.bottom ?? 0) - 2 * SMALL_MARGIN) / scale),
  };
}

/** Splits ordered cards into `count` contiguous columns whose tallest is as short as it can be. */
function columnsOf(cards: PlannerCard[], count: number): PlannerCard[][] {
  const height = (from: number, to: number) => cards.slice(from, to).reduce((sum, card) => sum + card.height + CARD_GAP, -CARD_GAP);
  const solve = (from: number, left: number): { tallest: number; cuts: number[] } => {
    if (left === 1) return { tallest: height(from, cards.length), cuts: [cards.length] };
    let best = { tallest: Infinity, cuts: [] as number[] };
    for (let to = from + 1; to <= cards.length - left + 1; to += 1) {
      const rest = solve(to, left - 1);
      const tallest = Math.max(height(from, to), rest.tallest);
      if (tallest < best.tallest - .5) best = { tallest, cuts: [to, ...rest.cuts] };
    }
    return best;
  };
  let from = 0;
  return solve(0, count).cuts.map((to) => { const part = cards.slice(from, to); from = to; return part; });
}

interface Column { ids: string[]; x: number; y: number; width: number }
/** Cards placed relative to each other: visuals keep their size, text cards share their column's width. */
interface Block { rects: Record<string, Rect>; columns: Column[]; arrangement: StepArrangement; order: number }

function textBlock(cards: PlannerCard[], count: number, x: number, y: number): Block {
  const block: Block = { rects: {}, columns: [], arrangement: "beside", order: 0 };
  for (const part of columnsOf(cards, count)) {
    const width = Math.max(...part.map((card) => card.width));
    let top = y;
    for (const card of part) {
      block.rects[card.id] = { x, y: top, width, height: card.height };
      top += card.height + CARD_GAP;
    }
    block.columns.push({ ids: part.map((card) => card.id), x, y, width });
    x += width + COLUMN_GAP;
  }
  return block;
}

const size = (block: Block) => unionRects(Object.values(block.rects));
const counts = (cards: PlannerCard[]) => Array.from({ length: Math.min(MAX_COLUMNS, cards.length) }, (_, index) => index + 1);

/** A Step with visuals of its own: its cards beside, around or below them. */
function visualBlocks(step: PlannerStep): Block[] {
  const visuals = step.cards.filter((card) => card.visual);
  const lead = step.cards.slice(0, step.cards.findIndex((card) => card.visual));
  const text = step.cards.filter((card) => !card.visual);
  const rest = text.filter((card) => !lead.includes(card));
  const blocks: Block[] = [];
  const add = (arrangement: StepArrangement, ...parts: Block[]) => blocks.push({
    rects: Object.assign({}, ...parts.map((part) => part.rects)), columns: parts.flatMap((part) => part.columns),
    arrangement, order: blocks.length,
  });
  const bench = (stacked: boolean, x: number, y: number): Block => {
    const rects: Record<string, Rect> = {};
    for (const card of visuals) {
      rects[card.id] = { x, y, width: card.width, height: card.height + card.below };
      if (stacked) y += card.height + card.below + CARD_GAP;
      else x += card.width + CARD_GAP;
    }
    return { rects, columns: [], arrangement: "beside", order: 0 };
  };
  for (const stacked of visuals.length > 1 ? [false, true] : [false]) {
    if (!text.length) { add("beside", bench(stacked, 0, 0)); continue; }
    if (lead.length) for (const before of counts(lead).slice(0, 2)) {
      const left = textBlock(lead, before, 0, 0);
      const middle = bench(stacked, right(size(left)) + BESIDE_GAP, 0);
      if (!rest.length) add("around", left, middle);
      else for (const count of counts(rest)) add("around", left, middle, textBlock(rest, count, right(size(middle)) + BESIDE_GAP, 0));
    }
    const own = bench(stacked, 0, 0);
    for (const count of counts(text)) add("beside", own, textBlock(text, count, right(size(own)) + BESIDE_GAP, 0));
    for (const count of counts(text)) add("below", own, textBlock(text, count, 0, bottom(size(own)) + CARD_GAP));
    if (lead.length) {
      // One reading stream, for a tall narrow screen: what leads in, the visual, what follows.
      const above = textBlock(lead, 1, 0, 0), next = bench(stacked, 0, bottom(size(above)) + CARD_GAP);
      if (!rest.length) add("below", above, next);
      else for (const count of counts(rest)) add("below", above, next, textBlock(rest, count, 0, bottom(size(next)) + CARD_GAP));
    }
  }
  return blocks;
}

export interface PlannerBoard {
  /** Every earlier planned card's room. */
  placed: Record<string, Rect>;
  /** Which of them are visuals. */
  visuals: ReadonlySet<string>;
  /** Host content the cards stay clear of, in region coordinates. */
  obstacles: Rect[];
  /** The row each earlier card belongs to. */
  rowOf: Record<string, string>;
  /** The cards of the last planned Step. */
  previous: string[];
}

/** Places beside, under and past the cards around `anchor`, nearest the reader's line first. */
function spotsFor(block: Rect, anchor: Rect, board: PlannerBoard, window: { width: number; height: number }, gap = BESIDE_GAP): Array<{ x: number; y: number }> {
  const near = Object.entries(board.placed).filter(([, rect]) => Math.abs(rect.x - anchor.x) < window.width * 1.5
    && Math.abs(rect.y - anchor.y) < window.height * 1.5);
  const xs = unique([anchor.x, right(anchor) + gap, ...near.flatMap(([id, rect]) => [rect.x, right(rect) + (board.visuals.has(id) ? BESIDE_GAP : STEP_GAP)])].map(Math.round));
  const ys = unique([anchor.y, bottom(anchor) + CARD_GAP, ...near.flatMap(([id, rect]) => [rect.y, bottom(rect) + (board.visuals.has(id) ? CARD_GAP : STEP_GAP)])].map(Math.round));
  // The window bounds candidate generation only. A block can reach beyond it.
  const taken = [...Object.values(board.placed), ...board.obstacles];
  const spots: Array<{ x: number; y: number }> = [];
  for (const y of ys) for (const x of xs) {
    if (x < 0 || y < 0) continue;
    const at = { x, y, width: block.width, height: block.height };
    if (!taken.some((rect) => overlap(at, rect))) spots.push({ x, y });
  }
  return spots;
}

const moved = (block: Block, x: number, y: number): Block => ({
  ...block,
  rects: Object.fromEntries(Object.entries(block.rects).map(([id, rect]) => [id, { ...rect, x: rect.x + x, y: rect.y + y }])),
  columns: block.columns.map((column) => ({ ...column, x: column.x + x, y: column.y + y })),
});

interface BeatNeed { id: string; visuals: string[]; context: string[]; cards: string[]; earlier: string[] }

/** One frame per group of consecutive Beats, for a Step that does not fit a single frame. */
function beatFrames(needs: BeatNeed[], lastResort: number, shows: (ids: string[], floor?: number) => boolean): PlannedFrame[] {
  const frames: PlannedFrame[] = [];
  let open: PlannedFrame | undefined;
  let unnamed: string[] = [];
  const start = (frame: PlannedFrame) => { frame.beats.unshift(...unnamed); unnamed = []; frames.push(frame); open = frame.overflow ? undefined : frame; };
  for (const need of needs) {
    const core = unique([...need.visuals, ...need.cards]);
    const all = unique([...core, ...need.earlier]);
    const last = frames.at(-1);
    // A Beat that names nothing keeps the frame before it, or waits for the first.
    if (!all.length) {
      if (last) { last.beats.push(need.id); if (last.without) last.without += 1; } else unnamed.push(need.id);
      continue;
    }
    const inContext = unique([...all, ...need.context]);
    const joined = open && unique([...open.cards, ...inContext]);
    if (open && joined && shows(joined)) {
      open.beats.push(need.id);
      open.cards = joined;
      open.visuals = unique([...open.visuals, ...need.visuals]);
      continue;
    }
    if (shows(inContext)) { start({ beats: [need.id], cards: inContext, visuals: need.visuals }); continue; }
    const without = need.context.length ? { without: 1 } : {};
    if (need.context.length && open?.without && shows(unique([...open.cards, ...all]))) {
      open.beats.push(need.id);
      open.cards = unique([...open.cards, ...all]);
      open.without += 1;
      continue;
    }
    if (shows(all)) { start({ beats: [need.id], cards: all, visuals: need.visuals, ...without }); continue; }
    // Not everything fits. Cards of earlier Steps go first, then size, then this Beat's older cards; the visual goes last.
    const visual = need.visuals[0], latest = need.cards.at(-1);
    // When a comparison is too wide, the last visual may be on the opposite
    // side of the board. Try each partner with the explanation before giving up.
    const partner = () => {
      if (!latest || need.visuals.length < 2) return undefined;
      const options = need.visuals.map((id) => [id, ...need.cards]);
      return options.find((ids) => shows(ids)) ?? options.find((ids) => shows(ids, lastResort))
        ?? options.map(([id]) => [id!, latest]).find((ids) => shows(ids, lastResort));
    };
    const pair = [visual, latest].filter((id): id is string => Boolean(id));
    const [kept, reason]: [string[], OverflowReason] = shows(all, lastResort) ? [all, "small"]
      : core.length < all.length && shows(core) ? [core, "cards"]
        : shows(core, lastResort) ? [core, core.length < all.length ? "cards" : "small"]
          : need.visuals.length > 1 && latest ? [partner() ?? [latest], "visual"]
            : shows(pair, lastResort) ? [pair, need.visuals.length > 1 ? "visual" : "cards"]
              : [[latest ?? visual ?? need.earlier.at(-1)!], latest && visual ? "visual" : "cards"];
    start({ beats: [need.id], cards: kept, visuals: need.visuals, overflow: { reason, missing: all.filter((id) => !kept.includes(id)) }, ...without });
  }
  return frames;
}

/**
 * Groups consecutive Beats into as few frames as show, whole and readable, what each Beat needs. A visual a Step only
 * inherits from the lesson's flow (`implied`) is kept while it fits and is no failure when it does not.
 */
export function framesFor(step: PlannerStep, rects: Record<string, Rect>, screen: PlannerScreen): { frames: PlannedFrame[]; scale: number } {
  const own = new Set(step.cards.map((card) => card.id));
  const known = (ids: string[]) => ids.filter((id) => rects[id]);
  const shows = (ids: string[], floor?: number) => ids.length > 0 && frameCamera(ids.map((id) => rects[id]!), screen, floor) !== undefined;
  const needs = step.beats.map((beat) => {
    const visuals = known(beat.visuals), cards = known(beat.cards);
    if (visuals.length > 1) {
      // Preserve the authored partner, then a picture introduced in this Step,
      // ahead of earlier context if the comparison cannot fit.
      const anchors = new Set(step.cards.filter((card) => cards.includes(card.id)).map((card) => card.anchor));
      const rank = (id: string) => anchors.has(id) ? 0 : own.has(id) ? 1 : 2;
      visuals.sort((a, b) => rank(a) - rank(b));
    }
    return { id: beat.id, visuals: beat.implied ? [] : visuals, context: beat.implied ? visuals : [],
      cards: cards.filter((id) => own.has(id)), earlier: cards.filter((id) => !own.has(id)) };
  });
  // The whole Step in one frame: nothing moves while it plays.
  const required = unique([...step.cards.map((card) => card.id), ...needs.flatMap((need) => [...need.visuals, ...need.earlier])]);
  const context = unique(needs.flatMap((need) => need.context));
  const wholeFrame = (cards: string[], without = 0): PlannedFrame[] =>
    [{ beats: step.beats.map((beat) => beat.id), cards, visuals: unique(needs.flatMap((need) => need.visuals)), ...(without && { without }) }];
  let frames: PlannedFrame[];
  if (shows(unique([...required, ...context]))) frames = wholeFrame(unique([...required, ...context]));
  else if (!context.length && shows(required)) frames = wholeFrame(required);
  else {
    frames = beatFrames(needs, cameraFloor(screen), shows);
    // Moving for a visual the Step only inherits is worth it when some Beat then has it.
    if (context.length && shows(required) && frames.every((frame) => frame.without === frame.beats.length)) frames = wholeFrame(required, needs.length);
  }
  const scales = frames.map((frame) => displayCamera(frame.cards.map((id) => rects[id]!), screen).scale);
  return { frames, scale: scales.length ? Math.min(...scales) : screen.readingScale };
}

interface Candidate extends Block { frames: PlannedFrame[]; scale: number; newRow: boolean }

/** Lower is better, compared in order: what is lost, what a recap goes without, how many moves, how small. */
function cost(candidate: Candidate, screen: PlannerScreen): number[] {
  const weight = { visual: 4, cards: 2, small: 3 };
  return [
    candidate.frames.reduce((sum, frame) => sum + (frame.overflow ? weight[frame.overflow.reason] * frame.beats.length : 0), 0),
    // Losing every picture is worse than keeping the one being explained.
    candidate.frames.filter((frame) => frame.visuals.length && !frame.visuals.some((id) => frame.cards.includes(id))).length,
    candidate.frames.filter((frame) => frame.visuals.length > 1 && !frame.cards.includes(frame.visuals[0]!)).length,
    candidate.frames.reduce((sum, frame) => sum + (frame.without ?? 0), 0),
    candidate.frames.length,
    // Every scale from the reading scale up is as good.
    -Math.round(Math.min(candidate.scale, screen.readingScale) * 50),
  ];
}
const better = (a: number[], b: number[]) => { const at = a.findIndex((value, index) => value !== b[index]); return at >= 0 && a[at]! < b[at]!; };

export function planStep(step: PlannerStep, board: PlannerBoard, screen: PlannerScreen, measure: MeasureHeights): PlannedStep {
  screen = { ...screen, minimumScale: readableMinimum(screen.minimumScale, screen.readingScale) };
  const window = room(screen, screen.minimumScale);
  // A formula or note wider than the screen can show readably is set narrower, before anything is placed.
  const wide = step.cards.filter((card) => !card.visual && card.width > window.width);
  if (wide.length) {
    const heights = measure(Object.fromEntries(wide.map((card) => [card.id, Math.floor(window.width)])));
    step = { ...step, cards: step.cards.map((card) => wide.includes(card) ? { ...card, width: Math.floor(window.width), height: heights[card.id] ?? card.height } : card) };
  }
  const own = new Set(step.cards.map((card) => card.id));
  const inherited = unique(step.beats.flatMap((beat) => beat.visuals)).filter((id) => !own.has(id) && board.placed[id]);
  const placedRects = Object.values(board.placed);
  const rowTop = placedRects.length ? Math.max(...placedRects.map(bottom)) + ROW_GAP : 0;
  const text = step.cards.filter((card) => !card.visual);
  const hasVisual = text.length < step.cards.length;
  const blocks = !step.cards.length ? [] : hasVisual ? visualBlocks(step) : counts(text).map((count, order) => ({ ...textBlock(text, count, 0, 0), order }));
  // By the visual the Step goes on with, else by the earlier cards it points back at, else after the last Step.
  const recalled = unique(step.beats.flatMap((beat) => beat.cards)).filter((id) => !own.has(id) && board.placed[id]);
  const anchorIds = inherited.length ? inherited : hasVisual ? recalled : board.previous.filter((id) => board.placed[id]);
  const anchor = anchorIds.length ? unionRects(anchorIds.map((id) => board.placed[id]!)) : undefined;

  const evaluate = (block: Block, newRow: boolean): Candidate => ({ ...block, ...framesFor(step, { ...board.placed, ...block.rects }, screen), newRow });
  const atRow = (block: Block): Block => {
    const box = size(block);
    let y = rowTop;
    for (let pass = 0; pass <= board.obstacles.length; pass += 1) {
      const hits = board.obstacles.filter((rect) => overlap({ ...box, x: box.x, y: box.y + y }, rect));
      if (!hits.length) break;
      y = Math.max(...hits.map(bottom)) + BESIDE_GAP;
    }
    return moved(block, 0, y);
  };

  if (!step.cards.length) {
    return { id: step.id, source: step, rects: {}, heights: {}, arrangement: "beside", row: "", ...framesFor(step, board.placed, screen) };
  }
  // Estimate every place first; ask the camera only about the best of them.
  const options: Array<{ block: Block; newRow: boolean; estimate: number; preference: number }> = [];
  const estimate = (rects: Rect[]) => {
    const box = unionRects(rects), full = room(screen, 1);
    return Math.min(screen.readingScale, full.width / box.width, full.height / box.height);
  };
  for (const block of blocks) {
    if (anchor) for (const spot of spotsFor(size(block), anchor, board, window)) {
      const placed = moved(block, spot.x, spot.y);
      options.push({ block: placed, newRow: false, estimate: estimate([anchor, ...Object.values(placed.rects)]),
        // On the reader's line, then along it, then the fewest columns.
        preference: Math.abs(spot.y - anchor.y) * 4 + Math.max(0, spot.x - right(anchor)) + block.order * 40 });
    }
    if (!anchor || hasVisual) {
      const placed = atRow(block);
      options.push({ block: placed, newRow: true, estimate: estimate(Object.values(placed.rects)), preference: 1e5 + block.order * 40 });
    }
  }
  const rank = (scale: number) => Math.round(Math.min(scale, screen.readingScale) * 50);
  options.sort((a, b) => rank(b.estimate) - rank(a.estimate) || a.preference - b.preference);
  let best: Candidate | undefined;
  const consider = (candidate: Candidate) => { if (!best || better(cost(candidate, screen), cost(best, screen))) best = candidate; };
  for (const option of options.slice(0, CHECKED_CANDIDATES)) {
    consider(evaluate(option.block, option.newRow));
    if (best!.frames.length === 1 && !best!.frames[0]!.overflow && best!.scale >= screen.readingScale - 1e-6) break;
  }
  // The Step does not fit one frame: each Beat's cards take the best free place by the visual the Beat is about.
  if (!best || best.frames.length > 1 || best.frames[0]?.overflow) consider(sequence(step, board, screen, window, rowTop, atRow));

  const chosen = settleHeights(best!, step, measure);
  const first = step.cards[0]!.id;
  const row = chosen.newRow ? first : board.rowOf[anchorIds[0] ?? ""] ?? first;
  const below = new Map(step.cards.map((card) => [card.id, card.below]));
  return {
    id: step.id, source: step, rects: chosen.rects, arrangement: chosen.arrangement, row,
    heights: Object.fromEntries(Object.entries(chosen.rects).map(([id, rect]) => [id, rect.height - (below.get(id) ?? 0)])),
    ...framesFor(step, { ...board.placed, ...chosen.rects }, screen),
  };
}

function sequence(step: PlannerStep, board: PlannerBoard, screen: PlannerScreen, window: { width: number; height: number }, rowTop: number, atRow: (block: Block) => Block): Candidate {
  const byId = new Map(step.cards.map((card) => [card.id, card]));
  const own = step.cards.filter((card) => card.visual);
  const result: Block = { rects: {}, columns: [], arrangement: "sequence", order: 0 };
  const merge = (block: Block) => { Object.assign(result.rects, block.rects); result.columns.push(...block.columns); };
  const now = (): PlannerBoard => ({ ...board, placed: { ...board.placed, ...result.rects }, visuals: new Set([...board.visuals, ...own.map((card) => card.id)]) });
  let newRow = !Object.keys(board.placed).length;
  const benches = (cards: PlannerCard[]) => visualBlocks({ ...step, cards });
  const fit = (rects: Rect[]) => { const box = unionRects(rects); return Math.min(window.width / box.width, window.height / box.height) * screen.minimumScale; };
  // A visual a Beat uses with an earlier one stands by it, where both can be seen at once.
  for (const beat of step.beats) {
    const cards = own.filter((card) => beat.visuals.includes(card.id) && !result.rects[card.id]);
    const around = now();
    const partners = beat.visuals.filter((id) => around.placed[id]);
    if (!cards.length || !partners.length) continue;
    const anchor = unionRects(partners.map((id) => around.placed[id]!));
    const options = benches(cards).flatMap((block) => spotsFor(size(block), anchor, around, window, CARD_GAP).map((spot) => moved(block, spot.x, spot.y)))
      .map((block) => ({ block, fit: fit([anchor, ...Object.values(block.rects)]) }));
    const best = options.length ? options.reduce((a, b) => b.fit > a.fit + .02 ? b : a) : undefined;
    if (best && best.fit >= (screen.lastResortScale ?? LAST_RESORT_SCALE)) merge(best.block);
  }
  // The others open a row.
  const rest = own.filter((card) => !result.rects[card.id]);
  if (rest.length) {
    const row = benches(rest).map((block) => ({ block, fit: fit(Object.values(block.rects)) })).reduce((a, b) => b.fit > a.fit + .02 ? b : a).block;
    const taken = Math.max(0, ...Object.values(result.rects).map((rect) => bottom(rect) + ROW_GAP));
    const placed = atRow(row), top = Math.min(...Object.values(placed.rects).map((rect) => rect.y));
    merge(moved(placed, 0, Math.max(0, taken - top)));
    newRow = true;
  }
  const done = new Set(Object.keys(result.rects));
  for (const beat of step.beats) {
    const cards = beat.cards.flatMap((id) => { const card = byId.get(id); return card && !done.has(id) ? [card] : []; });
    if (!cards.length) continue;
    cards.forEach((card) => done.add(card.id));
    const around = now();
    const visuals = beat.visuals.filter((id) => around.placed[id]);
    // Do not center a derivation on the gap between two pictures that cannot
    // share a frame. Keep it by the authored anchor (or the new picture).
    if (visuals.length > 1 && fit(visuals.map((id) => around.placed[id]!)) < (screen.lastResortScale ?? LAST_RESORT_SCALE)) {
      const partner = cards.map((card) => card.anchor).find((id) => id && visuals.includes(id))
        ?? visuals.find((id) => byId.has(id));
      if (partner) visuals.splice(0, visuals.length, partner);
    }
    const previous = Object.keys(result.rects).slice(-1);
    const near = visuals.length ? visuals : previous.length ? previous : board.previous.filter((id) => board.placed[id]);
    const anchor = near.length ? unionRects(near.map((id) => around.placed[id]!)) : undefined;
    const places = counts(cards).flatMap((count) => {
      const block = textBlock(cards, count, 0, 0);
      const row = moved(block, 0, Math.max(rowTop, ...Object.values(around.placed).map((rect) => bottom(rect) + STEP_GAP)));
      return [...anchor ? spotsFor(size(block), anchor, around, window).map((spot) => moved(block, spot.x, spot.y)) : [], anchor ? row : atRow(block)];
    });
    const scored = places.map((block, order) => {
      const box = unionRects([...anchor ? [anchor] : [], ...Object.values(block.rects)]);
      return { block, order, fit: Math.min(window.width / box.width, window.height / box.height) * screen.minimumScale };
    }).sort((a, b) => Math.round(Math.min(b.fit, screen.readingScale) * 50) - Math.round(Math.min(a.fit, screen.readingScale) * 50) || a.order - b.order).slice(0, CHECKED_CANDIDATES);
    let best = scored[0]!, bestScale = -1;
    for (const option of scored) {
      const scale = frameCamera([...anchor ? [anchor] : [], ...Object.values(option.block.rects)], screen, 0)?.scale ?? 0;
      if (Math.min(scale, screen.readingScale) > bestScale + .02) { best = option; bestScale = Math.min(scale, screen.readingScale); }
    }
    merge(best.block);
  }
  // A card no Beat names (none today) still gets a place.
  const left = step.cards.filter((card) => !done.has(card.id));
  if (left.length) merge(moved(textBlock(left, 1, 0, 0), 0, Math.max(rowTop, ...Object.values(now().placed).map((rect) => bottom(rect) + STEP_GAP))));
  return { ...result, ...framesFor(step, { ...board.placed, ...result.rects }, screen), newRow };
}

/** Text cards widened to their column are often shorter: close the gaps that leaves. Never makes a card taller. */
function settleHeights(candidate: Candidate, step: PlannerStep, measure: MeasureHeights): Candidate {
  const cards = new Map(step.cards.map((card) => [card.id, card]));
  const widened = candidate.columns.flatMap((column) => column.ids.filter((id) => column.width > cards.get(id)!.width + .5).map((id) => [id, column.width] as const));
  if (!widened.length) return candidate;
  const heights = measure(Object.fromEntries(widened));
  const rects = { ...candidate.rects };
  for (const column of candidate.columns) {
    let y = column.y;
    for (const id of column.ids) {
      const height = Math.min(rects[id]!.height, heights[id] ?? Infinity);
      rects[id] = { ...rects[id]!, y, height };
      y += height + CARD_GAP;
    }
  }
  return { ...candidate, rects };
}

/** Moves down what a grown card (a table opened in it) would cover, and what that covers in turn. */
export function pushBelow(rects: Record<string, Rect>, id: string, height: number): void {
  const card = rects[id]!;
  const from = bottom(card), shift = height - card.height;
  card.height = height;
  const pushed = [card];
  const below = Object.entries(rects).filter(([other, rect]) => other !== id && rect.y >= from - 1).map(([, rect]) => rect).sort((a, b) => a.y - b.y);
  for (const rect of below) {
    if (!pushed.some((other) => overlap(rect, other) || (rect.x < right(other) && right(rect) > other.x))) continue;
    rect.y += shift;
    pushed.push(rect);
  }
}

/** A free place for a card that opens later (practice, a question): by its anchor, moving nothing. */
export function placeBeside(card: { width: number; height: number }, anchor: Rect, taken: Rect[]): Rect {
  const under = { x: anchor.x, y: bottom(anchor) + CARD_GAP, ...card };
  if (!taken.some((rect) => overlap(under, rect))) return under;
  const xs = unique([anchor.x, right(anchor) + BESIDE_GAP, ...taken.flatMap((rect) => [rect.x, right(rect) + BESIDE_GAP])]).filter((x) => x >= 0);
  const ys = unique([anchor.y, bottom(anchor) + CARD_GAP, ...taken.flatMap((rect) => [rect.y, bottom(rect) + CARD_GAP])]);
  let best = under, distance = Infinity;
  for (const y of ys) for (const x of xs) {
    const at = { x, y, ...card };
    const box = unionRects([anchor, at]);
    const away = Math.max(box.width - anchor.width, 0) + Math.max(box.height - anchor.height, 0);
    if (away < distance && !taken.some((rect) => overlap(at, rect))) { best = at; distance = away; }
  }
  return best;
}
