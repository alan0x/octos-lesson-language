import type { Rect } from "./layout.js";

/**
 * Keeps learner camera movement authoritative until a genuinely new teaching
 * camera request is applied. Re-rendering the same playback operation and
 * recomputing host insets are not teaching requests.
 */
export class TeachingCameraAuthority {
  private manual = false;
  /**
   * The learner moved the board (pan, wheel, pinch, a zoom control) while the host's learner hold is on
   * (`setLearnerHold`, North Star M1b). Unlike `manual`, a new teaching operation does not end it: only the host's
   * `releaseLearnerHold` (its "back to the lesson" control, a seek, a new question) does.
   */
  private learnerHold = false;
  private learnerHoldEnabled = false;
  private boardId?: string;
  private operationId?: string;
  private exclusiveHost = false;
  /** The host shows an exact part of the board (`showWorldRect`), and the learner has not moved it since. */
  private exactHost = false;

  observeRender(boardId: string | undefined, operationId: string | undefined): boolean {
    const changed = boardId !== this.boardId || operationId !== this.operationId;
    this.boardId = boardId;
    this.operationId = operationId;
    return changed;
  }

  beginManualNavigation(): void {
    this.manual = true;
  }

  /** Off by default: hosts that never opt in keep the camera's earlier behaviour exactly. */
  setLearnerHold(enabled: boolean): boolean {
    this.learnerHoldEnabled = enabled;
    if (enabled || !this.learnerHold) return false;
    this.learnerHold = false;
    return true;
  }

  get learnerHoldAvailable(): boolean {
    return this.learnerHoldEnabled;
  }

  /** The learner actually moved the board. Returns whether a learner hold began. */
  beginLearnerNavigation(): boolean {
    this.manual = true;
    this.exactHost = false;
    if (!this.learnerHoldEnabled || this.learnerHold) return false;
    this.learnerHold = true;
    return true;
  }

  get learnerHeld(): boolean {
    return this.learnerHold;
  }

  /**
   * Ends a learner hold and any earlier host hold: the learner asked for the lesson's camera back, and the host frames
   * what it wants next. Returns whether a learner hold was held.
   */
  releaseLearnerHold(): boolean {
    const held = this.learnerHold;
    this.learnerHold = false;
    this.manual = false;
    this.exclusiveHost = false;
    this.exactHost = false;
    return held;
  }

  /**
   * Keep a host-requested camera position stable across ordinary layout and
   * viewport-inset refreshes. A genuinely new teaching operation may still
   * call resumeTeachingCamera before applying its own focus request.
   * With `exact` the host shows a place on the board, not cards: cards that
   * move in a new layout do not take the camera with them.
   */
  holdHostCamera(exclusive = false, exact = false): void {
    this.manual = true;
    this.exclusiveHost = exclusive;
    this.exactHost = exact;
  }

  resumeTeachingCamera(): boolean {
    if (this.exclusiveHost || this.learnerHold) return false;
    this.manual = false;
    this.exactHost = false;
    return true;
  }

  /** The learner moved the board, whether or not that holds the camera (`setLearnerHold`): the exact view is over. */
  leaveExactView(): void {
    this.exactHost = false;
  }

  get followsCards(): boolean {
    return !this.exactHost;
  }

  releaseHostCamera(): void {
    this.exclusiveHost = false;
    this.exactHost = false;
    this.manual = false;
  }

  get layoutReframeAllowed(): boolean {
    return !this.manual && !this.learnerHold;
  }

  reset(): void {
    this.manual = false;
    this.learnerHold = false;
    this.exclusiveHost = false;
    this.exactHost = false;
    this.boardId = undefined;
    this.operationId = undefined;
  }
}

export interface CameraState {
  panX: number;
  panY: number;
  scale: number;
}

export interface BoardPoint {
  x: number;
  y: number;
}

/** Convert a point in persistent whiteboard coordinates to viewport-local pixels. */
export function boardToViewportPoint(point: BoardPoint, camera: CameraState): BoardPoint {
  return {
    x: camera.panX + point.x * camera.scale,
    y: camera.panY + point.y * camera.scale,
  };
}

/** Convert viewport-local pixels back to persistent whiteboard coordinates. */
export function viewportToBoardPoint(point: BoardPoint, camera: CameraState): BoardPoint {
  if (!Number.isFinite(camera.scale) || camera.scale <= 0) {
    throw new Error("Camera scale must be a positive finite number");
  }
  return {
    x: (point.x - camera.panX) / camera.scale,
    y: (point.y - camera.panY) / camera.scale,
  };
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface ViewportInsets {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
  /** Optional host-specific margin around automatically focused content. */
  focusMargin?: number;
  /** Viewport-local rectangles occupied by floating host UI. */
  occlusions?: ViewportOcclusion[];
}

export interface ViewportOcclusion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type AttentionMode = "detail" | "relationship" | "overview" | "course";

const FOCUS_MARGIN = 70;
/** The teaching camera's margin around what it frames, when the host sets none (`ViewportInsets.focusMargin`). */
export const CAMERA_FOCUS_MARGIN = FOCUS_MARGIN;
const REVEAL_MARGIN = FOCUS_MARGIN;
const MIN_READABLE_FOCUS_WIDTH = 240;
const MIN_AUTOMATIC_SCALE = .18;
// Lesson cards are DOM/SVG rather than fixed-resolution images, so on large
// viewports the camera may zoom past 1:1. Browsers still rasterize the final
// transformed scene; avoid assuming every fractional zoom is pixel-crisp.
const MAX_AUTOMATIC_SCALE = 1.3;
// An occlusion that enters the usable viewport by less than this on either
// axis is a sliver (e.g. a collapsed avatar peeking 2px above the bottom
// inset). Inflating it by the focus margin would amputate a whole strip of
// the safe viewport for an overlap the learner cannot even see, and the
// grid search's winner-take-all tie-break turns that into a discontinuous
// camera jump when the sliver crosses the threshold.
const MIN_OCCLUSION_OVERLAP = 8;
// Readability and centeredness trade off: a side column that fits the scene
// only marginally better but sits far off-center reads as a framing bug to
// the viewer. Candidates within this ratio of the best fit compete on
// distance to the usable area's center instead.
const NEAR_FIT_RATIO = .85;
// Clearance kept between centred content and floating UI it does not overlap.
const OCCLUSION_CLEARANCE = 8;

const COMPOSITION_TARGET: Record<AttentionMode, number> = {
  detail: .78,
  relationship: .85,
  overview: .88,
  // Course framing is a navigation boundary, not a teaching close-up. Keep
  // the complete course visible, but do not reserve the broad surrounding
  // context used while a teacher is explaining one diagram.
  course: 1,
};

export function unionRects(rects: Rect[]): Rect {
  const left = Math.min(...rects.map((rect) => rect.x));
  const top = Math.min(...rects.map((rect) => rect.y));
  const right = Math.max(...rects.map((rect) => rect.x + rect.width));
  const bottom = Math.max(...rects.map((rect) => rect.y + rect.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function visibleAt(
  rect: Rect,
  camera: CameraState,
  viewport: ViewportSize,
  margin: number,
  insets: ViewportInsets,
  parts?: Rect[],
): boolean {
  const safe = safeViewport(viewport, insets, margin, rect, NEAR_FIT_RATIO, MAX_AUTOMATIC_SCALE, parts);
  const left = camera.panX + rect.x * camera.scale;
  const right = left + rect.width * camera.scale;
  const top = camera.panY + rect.y * camera.scale;
  const bottom = top + rect.height * camera.scale;
  return left >= safe.left
    && right <= safe.right
    && top >= safe.top
    && bottom <= safe.bottom;
}

function inset(value: number | undefined): number {
  return Number.isFinite(value) ? Math.max(0, value ?? 0) : 0;
}

function configuredFocusMargin(insets: ViewportInsets): number {
  return Number.isFinite(insets.focusMargin)
    ? Math.max(0, insets.focusMargin ?? 0)
    : FOCUS_MARGIN;
}

function safeViewport(
  viewport: ViewportSize,
  insets: ViewportInsets,
  margin: number,
  content?: Rect,
  nearFitRatio = NEAR_FIT_RATIO,
  scaleCeiling = MAX_AUTOMATIC_SCALE,
  parts: Rect[] = content ? [content] : [],
): { left: number; top: number; right: number; bottom: number; width: number; height: number } {
  const base = {
    left: inset(insets.left) + margin,
    top: inset(insets.top) + margin,
    right: viewport.width - inset(insets.right) - margin,
    bottom: viewport.height - inset(insets.bottom) - margin,
  };
  base.right = Math.max(base.left + 1, base.right);
  base.bottom = Math.max(base.top + 1, base.bottom);
  const occlusions = (insets.occlusions ?? []).flatMap((occlusion) => {
    if (![occlusion.x, occlusion.y, occlusion.width, occlusion.height].every(Number.isFinite)
      || occlusion.width <= 0 || occlusion.height <= 0) return [];
    const overlapWidth = Math.min(base.right, occlusion.x + occlusion.width)
      - Math.max(base.left, occlusion.x);
    const overlapHeight = Math.min(base.bottom, occlusion.y + occlusion.height)
      - Math.max(base.top, occlusion.y);
    if (overlapWidth < MIN_OCCLUSION_OVERLAP || overlapHeight < MIN_OCCLUSION_OVERLAP) return [];
    const left = Math.max(base.left, occlusion.x - margin);
    const top = Math.max(base.top, occlusion.y - margin);
    const right = Math.min(base.right, occlusion.x + occlusion.width + margin);
    const bottom = Math.min(base.bottom, occlusion.y + occlusion.height + margin);
    return right > left && bottom > top ? [{ left, top, right, bottom }] : [];
  });
  if (occlusions.length === 0) {
    return { ...base, width: base.right - base.left, height: base.bottom - base.top };
  }
  // Floating UI only matters where the content would actually be. If every
  // part of the content, fitted and centred in the whole safe area, stays
  // clear of every occlusion (e.g. a small avatar beside an empty corner of
  // the course), keep the whole area rather than a smaller rectangle beside
  // the occlusion that shifts the scene.
  if (content) {
    const width = base.right - base.left, height = base.bottom - base.top;
    const scale = Math.min(scaleCeiling, width / Math.max(1, content.width), height / Math.max(1, content.height));
    const originX = base.left + width / 2 - (content.x + content.width / 2) * scale;
    const originY = base.top + height / 2 - (content.y + content.height / 2) * scale;
    const clear = parts.every((part) => {
      const left = originX + part.x * scale - OCCLUSION_CLEARANCE;
      const top = originY + part.y * scale - OCCLUSION_CLEARANCE;
      const right = originX + (part.x + part.width) * scale + OCCLUSION_CLEARANCE;
      const bottom = originY + (part.y + part.height) * scale + OCCLUSION_CLEARANCE;
      return (insets.occlusions ?? []).every((occlusion) => !(
        left < occlusion.x + occlusion.width && right > occlusion.x
        && top < occlusion.y + occlusion.height && bottom > occlusion.y));
    });
    if (clear) return { ...base, width, height };
  }
  const xs = [...new Set([base.left, base.right, ...occlusions.flatMap((item) => [item.left, item.right])])];
  const ys = [...new Set([base.top, base.bottom, ...occlusions.flatMap((item) => [item.top, item.bottom])])];
  interface Candidate {
    left: number; top: number; right: number; bottom: number;
    width: number; height: number; area: number; fit: number;
  }
  const candidates: Candidate[] = [];
  for (const left of xs) for (const right of xs) for (const top of ys) for (const bottom of ys) {
    if (right <= left || bottom <= top) continue;
    const overlaps = occlusions.some((item) => left < item.right && right > item.left
      && top < item.bottom && bottom > item.top);
    if (overlaps) continue;
    const width = right - left;
    const height = bottom - top;
    const area = width * height;
    // Every teaching-camera plan is capped. Once a clear rectangle can
    // show the complete scene at that scale, a larger theoretical fit only
    // means unused zoom headroom, so near-best candidates are treated as
    // equal and the most centered one wins instead of the largest.
    const fit = content
      ? Math.min(
          scaleCeiling,
          width / Math.max(1, content.width),
          height / Math.max(1, content.height),
        )
      : area;
    candidates.push({ left, top, right, bottom, width, height, area, fit });
  }
  if (candidates.length === 0) {
    return { ...base, width: base.right - base.left, height: base.bottom - base.top };
  }
  const bestFit = Math.max(...candidates.map((candidate) => candidate.fit));
  const centerX = (base.left + base.right) / 2;
  const centerY = (base.top + base.bottom) / 2;
  let best = candidates[0]!;
  let bestDistance = Number.POSITIVE_INFINITY;
  let bestArea = -1;
  for (const candidate of candidates) {
    if (candidate.fit + .000001 < bestFit * nearFitRatio) continue;
    const distance = Math.hypot(
      candidate.left + candidate.width / 2 - centerX,
      candidate.top + candidate.height / 2 - centerY,
    );
    if (distance < bestDistance - .5
      || (Math.abs(distance - bestDistance) <= .5 && candidate.area > bestArea)) {
      best = candidate;
      bestDistance = distance;
      bestArea = candidate.area;
    }
  }
  return best;
}

function centeredCamera(
  rect: Rect,
  scale: number,
  viewport: ViewportSize,
  insets: ViewportInsets,
  nearFitRatio = NEAR_FIT_RATIO,
  scaleCeiling = MAX_AUTOMATIC_SCALE,
  parts?: Rect[],
): CameraState {
  const safe = safeViewport(viewport, insets, configuredFocusMargin(insets), rect, nearFitRatio, scaleCeiling, parts);
  return {
    scale,
    panX: safe.left + safe.width / 2 - (rect.x + rect.width / 2) * scale,
    panY: safe.top + safe.height / 2 - (rect.y + rect.height / 2) * scale,
  };
}

function composedAt(
  rect: Rect,
  camera: CameraState,
  viewport: ViewportSize,
  insets: ViewportInsets,
  parts?: Rect[],
): boolean {
  const safe = safeViewport(viewport, insets, configuredFocusMargin(insets), rect, NEAR_FIT_RATIO, MAX_AUTOMATIC_SCALE, parts);
  const sceneCenterX = camera.panX + (rect.x + rect.width / 2) * camera.scale;
  const sceneCenterY = camera.panY + (rect.y + rect.height / 2) * camera.scale;
  return Math.abs(sceneCenterX - (safe.left + safe.width / 2)) < 1
    && Math.abs(sceneCenterY - (safe.top + safe.height / 2)) < 1;
}

/**
 * Compose an explicit teaching focus. The resulting scale is not a camera preset:
 * it is derived from the target geometry and current viewport so the complete
 * teaching scene stays readable and occupies a deliberate share of the view.
 * `parts` are the cards inside the targets that floating UI must not cover;
 * by default the whole target area counts.
 */
export function planFocusCamera(
  targets: Rect[],
  current: CameraState,
  viewport: ViewportSize,
  mode: AttentionMode,
  insets: ViewportInsets = {},
  automaticScaleFloor = MIN_AUTOMATIC_SCALE,
  automaticScaleCeiling = MAX_AUTOMATIC_SCALE,
  parts?: Rect[],
): CameraState {
  if (!targets.length) return current;
  const ceiling = Math.max(MIN_AUTOMATIC_SCALE, Math.min(MAX_AUTOMATIC_SCALE, automaticScaleCeiling));
  // Overview already includes all course content. Keep a small safety margin,
  // rather than reserving the broad context used during teaching close-ups.
  if (mode === "course") insets = {...insets, focusMargin: insets.focusMargin ?? 24};
  const scene = unionRects(targets);
  const margin = configuredFocusMargin(insets);
  // Course framing uses the same centred near-fit choice as teaching: a
  // strict best fit let a small corner toolbar push the whole course aside.
  const safe = safeViewport(viewport, insets, margin, scene, NEAR_FIT_RATIO, ceiling, parts);
  const safeWidth = safe.width;
  const safeHeight = safe.height;
  // A relationship is only intelligible when every related target stays in
  // frame. Device readability floors remain appropriate for a single card,
  // but must not crop a multi-card comparison or shared-variable animation.
  const scaleFloor = mode === "course" ? 0 : mode === "relationship"
    ? MIN_AUTOMATIC_SCALE
    : Math.min(ceiling, Math.max(MIN_AUTOMATIC_SCALE, automaticScaleFloor));
  const fitScale = Math.min(
    ceiling,
    Math.max(
      scaleFloor,
      Math.min(safeWidth / Math.max(1, scene.width), safeHeight / Math.max(1, scene.height)),
    ),
  );

  const sceneExtent = Math.max(scene.width / safeWidth, scene.height / safeHeight);
  const compositionScale = COMPOSITION_TARGET[mode] / Math.max(.001, sceneExtent);
  const readableScale = Math.max(...targets.map((rect) => MIN_READABLE_FOCUS_WIDTH / Math.max(1, rect.width)));
  const scale = Math.min(fitScale, Math.max(scaleFloor, readableScale, compositionScale));

  if (
    current.scale >= scaleFloor && Math.abs(scale - current.scale) < .000_001
    && visibleAt(scene, current, viewport, margin, insets, parts)
    && composedAt(scene, current, viewport, insets, parts)
  ) return current;
  return centeredCamera(scene, scale, viewport, insets, NEAR_FIT_RATIO, ceiling, parts);
}

// A planned teaching move is skipped when the current camera already shows
// the scene completely, near the planned scale and close to the centre of the
// usable viewport. Pointing at or re-focusing something the learner can
// already see must not slide the whole board.
const HOLD_SCALE_RATIO = 1.18;
/**
 * Off-centre share tolerated when re-focusing part of the scene already
 * framed: the frame was centred on the whole composition, so a part of it may
 * sit anywhere inside the view.
 */
export const HOLD_CENTER_SHARE_FRAMED = Number.POSITIVE_INFINITY;
/** Off-centre share tolerated for a scene that adds content to the frame. */
export const HOLD_CENTER_SHARE_NEW = .05;

/** Whether `targets` are shown whole at `current`, inside the safe viewport as a held teaching frame needs them. */
export function shownWholeInFrame(
  targets: Rect[],
  current: CameraState,
  viewport: ViewportSize,
  insets: ViewportInsets = {},
): boolean {
  if (!targets.length) return false;
  const margin = Math.min(configuredFocusMargin(insets), REVEAL_MARGIN) / 2;
  return visibleAt(unionRects(targets), current, viewport, margin, insets);
}

/**
 * Whether `current` is an acceptable stand-in for `planned` when framing
 * `targets`: every target is fully inside the safe viewport, the scale is
 * within a small ratio of the planned scale, and the scene centre stays near
 * the middle of the usable area.
 */
export function holdsTeachingFrame(
  targets: Rect[],
  current: CameraState,
  planned: CameraState,
  viewport: ViewportSize,
  insets: ViewportInsets = {},
  centerShare = HOLD_CENTER_SHARE_FRAMED,
  readableScale = Number.POSITIVE_INFINITY,
  minimumScale = 0,
): boolean {
  if (!targets.length || !(current.scale > 0) || !(planned.scale > 0)) return false;
  // The hold tolerance and same-Beat exemption never lower the new frame's floor.
  if (current.scale < minimumScale) return false;
  const ratio = current.scale / planned.scale;
  if (ratio > HOLD_SCALE_RATIO) return false;
  // Zooming in is not required while the current view is already readable:
  // pointing at a card inside a readable frame keeps that frame.
  if (ratio < 1 / HOLD_SCALE_RATIO && current.scale < readableScale) return false;
  const scene = unionRects(targets);
  if (!shownWholeInFrame(targets, current, viewport, insets)) return false;
  const safe = safeViewport(viewport, insets, configuredFocusMargin(insets), scene);
  const centerX = current.panX + (scene.x + scene.width / 2) * current.scale;
  const centerY = current.panY + (scene.y + scene.height / 2) * current.scale;
  return Math.abs(centerX - (safe.left + safe.width / 2)) <= safe.width * centerShare
    && Math.abs(centerY - (safe.top + safe.height / 2)) <= safe.height * centerShare;
}

export function planRevealCamera(
  rect: Rect,
  current: CameraState,
  viewport: ViewportSize,
  insets: ViewportInsets = {},
): CameraState {
  if (visibleAt(rect, current, viewport, REVEAL_MARGIN, insets)) return current;
  const safe = safeViewport(viewport, insets, REVEAL_MARGIN, rect);
  let { panX, panY } = current;
  const left = panX + rect.x * current.scale;
  const right = left + rect.width * current.scale;
  const top = panY + rect.y * current.scale;
  const bottom = top + rect.height * current.scale;
  if (left < safe.left) panX += safe.left - left;
  else if (right > safe.right) panX -= right - safe.right;
  if (top < safe.top) panY += safe.top - top;
  else if (bottom > safe.bottom) panY -= bottom - safe.bottom;
  return { panX, panY, scale: current.scale };
}
