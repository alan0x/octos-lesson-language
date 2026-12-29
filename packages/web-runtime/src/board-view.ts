import { bindUi, boardUiLocale, ui, setBoardUiLocale, disposeBoardUiLocale } from "./ui-localization.js";
import { COMPONENT_PLOT_WORDS, presentComponentCards } from "./component-cards.js";
import { COMPONENT_KIND } from "../../core/src/components.js";
import { SANDBOX_WIDGET_KIND, SANDBOX_WIDGET_LIMITS, type SandboxWidgetContent } from "../../core/src/sandbox-widget.js";
import { disposeSandboxWidget, setSandboxWidgetNavigating, syncSandboxWidget } from "./sandbox-widget-view.js";
import { regularPolygonGeometry } from "../../core/src/regular-polygon.js";
import { disposePlotExplorer, renderPlotExplorer, updatePlotExplorer } from "./plot-explorer.js";
import { disposeGeometryExplorer, renderGeometryExplorer } from "./geometry-explorer.js";
import { planAxisTicks } from "./axis-ticks.js";
import { visibleBoard } from "./visible-board.js";
import { numberLineZoomControl, renderNumberLine, type NumberLineComponentView, type NumberLineViewContext, type NumberLineZoomControl } from "../../plugin-math/src/number-line-view.js";
import { renderFractionModel } from "../../plugin-math/src/fraction-model-view.js";
import { renderDataChart } from "../../plugin-shared/src/data-chart-view.js";
import { baseTenStepDelay, baseTenStepFrames, renderBaseTenTrade, updateBaseTenTrade, type BaseTenTradeViewContext } from "../../plugin-math/src/base-ten-trade-view.js";
import { demonstrationStepMs } from "../../plugin-math/src/demonstration-pace.js";
import { baseTenMat, type BaseTenMat, type BaseTenStep, type BaseTenTap } from "../../plugin-math/src/base-ten-trade.js";
import { renderPlaceValueChart, updatePlaceValueChart, type PlaceValueChartViewContext } from "../../plugin-math/src/place-value-chart-view.js";
import { planPlaceValueChart } from "../../plugin-math/src/place-value-chart.js";
import { renderPlaceValueTrade, updatePlaceValueTrade, type PlaceValueTradeViewContext } from "../../plugin-math/src/place-value-trade-view.js";
import { renderMakeTen, updateMakeTen, type MakeTenViewContext } from "../../plugin-math/src/make-ten-view.js";
import { countersDrag, countersKey, renderCounters, updateCounters, type CountersViewContext } from "../../plugin-math/src/counters-view.js";

/** A tape or fraction picture's corner tag (decisions 0036, 0037): bars, a ratio table or a double number line; none for the counters pictures of 0035. */
export function tapeCardTag(content: unknown): string | undefined {
  const picture = (content as { picture?: unknown; layout?: unknown; view?: unknown } | undefined) ?? {};
  if (picture.picture === "compare_bars" || picture.picture === "unit_bars" || (picture.picture === "part_whole" && picture.layout === "bar")) return "bars";
  if (picture.picture === "ratio_table") return picture.layout === "double_number_line" ? "double number line" : "ratio table";
  // The fraction pictures (decision 0037 §12).
  if (picture.picture === "fraction_parts") return "fractions";
  if (picture.picture === "fraction_strips") return "fraction strips";
  if (picture.picture === "hundred_grid") return "hundred grid";
  // The clock and coins pictures (decision 0040 §11).
  if (picture.picture === "clock") return "clock";
  if (picture.picture === "coins") return "coins";
  // The measuring pictures (decision 0041 §11).
  if (picture.picture === "ruler") return "ruler";
  if (picture.picture === "scale") return "scale";
  if (picture.picture === "protractor") return "protractor";
  // Algebra and area (decision 0042 §12).
  if (picture.picture === "area_model") return "area model";
  if (picture.picture === "algebra_tiles") return "algebra tiles";
  if (picture.picture === "fraction_product") return "fraction × fraction";
  if (picture.picture === "balance") return "balance";
  // Probability and sets (decision 0043 §12).
  if (picture.picture === "chance") return "chance";
  if (picture.picture === "sample_space") return "outcomes";
  if (picture.picture === "venn") return picture.view === "carroll" ? "carroll" : "venn";
  if (picture.picture === "two_way") return "two-way table";
  return undefined;
}

/**
 * A number line card's corner word: a time line (one with a time view, decision 0040 §11) is tagged "time line" (owner,
 * 2026-12-11), as the clock and coins cards are; every other number line keeps its kind. Only the tag changes: the
 * card's `data-kind` stays number_line, which panning and input routing read.
 */
function numberLineCardTag(view: unknown): string | undefined {
  const time = (view as { time?: unknown } | undefined)?.time;
  return time && typeof time === "object" ? "time line" : undefined;
}
import { renderPlaceValueTimesTen, updatePlaceValueTimesTen, type PlaceValueTimesTenViewContext } from "../../plugin-math/src/place-value-times-ten-view.js";
import { renderPlaceValueCompare, updatePlaceValueCompare, type PlaceValueCompareViewContext } from "../../plugin-math/src/place-value-compare-view.js";
import { tapCardKind, type CardTap } from "../../core/src/cards.js";
import { numberLineDragValue, NUMBER_LINE_ZOOM, type NumberLineContent, type NumberLineWindow } from "../../plugin-math/src/number-line.js";
import { limitInkStrokes, prepareStrokeReplay, sanitizeInkSvg } from "./ink-snapshot.js";
import { variableAnimationFocusTargets } from "./variable-targets.js";
export { variableAnimationFocusTargets };
import { inlineMathSegments, referencedMathVariables, type CanonicalAction, type CanonicalTarget, type SemanticBoardState } from "../../core/src/index.js";
import { PLUGIN_PICTURE_KINDS, STAGE_WIDGET_MIN_SCALE } from "./teaching-layout.js";
import { StepPlanning, type CameraLimits, type PlannedCamera, type StepPlanningDiagnostics } from "./step-planning.js";
import { LAST_RESORT_SCALE, readableMinimum, showsWhole, type PlannerScreen } from "./step-planner.js";
import type { TeachingProjection } from "./step-projection.js";
// The inline-math rule lives in core so the player shortens titles by it too; re-exported for hosts.
export { inlineMathSegments, type InlineTextSegment } from "../../core/src/index.js";
import type { PlaybackOperation } from "../../player-core/src/index.js";
import katex from "katex";
import { KATEX_OPTIONS, mathDisplayLines, mathSource } from "./math-text.js";
// Formula text and the parse check, shared with Coach without the board (decision 0045 §1).
export { mathDisplayLines, mathRenders, mathSource } from "./math-text.js";
import { KATEX_BASES } from "./math-twin.js";
import { invalidateMathAnnotations, renderMathAnnotations } from "./math-annotations.js";
import type { ImageAssetResolver } from "./assets.js";
import {
  describeBoardTarget,
  rankBoardTargets,
  targetQueryScore,
  type BoardTargetCandidate,
  type BoardTargetQuery,
} from "./board-targets.js";
import {
  boardToViewportPoint,
  HOLD_CENTER_SHARE_FRAMED,
  HOLD_CENTER_SHARE_NEW,
  holdsTeachingFrame,
  planFocusCamera,
  planRevealCamera,
  shownWholeInFrame,
  unionRects,
  viewportToBoardPoint,
  type AttentionMode,
  TeachingCameraAuthority,
  type BoardPoint,
  type CameraState,
  type ViewportInsets,
  CAMERA_FOCUS_MARGIN,
} from "./camera.js";
import {
  boardWheelTargetsNumberLine,
  boardInputTargetsInteractiveUi,
  boardKeyboardTargetsTextInput,
  boardWheelTargetsInteractiveUi,
  isAuxiliaryPanButton,
} from "./input-routing.js";
import {
  BoardGestureRecognizer,
  type BoardGestureAction,
  type GesturePointerEventType,
  trackpadPinchZoomFactor,
} from "./gestures.js";
import { computeConnectionRoute, routePath, stackConnectionLabel } from "./connection-layout.js";
import { syncComponentTable } from "./component-table.js";
import {
  CARD_FRAME,
  computeBoardLayout,
  cycleDiagramAspect,
  cycleDiagramPath,
  inkDrawnSize,
  measureSemanticNode,
  targetRect,
  type BoardLayout,
  type MeasuredNodeSizes,
  type Rect,
  type RegionLayoutConstraint,
} from "./layout.js";
import {
  secantMeasurement,
  secantLineInWindow,
  plotFrame,
  zeroAxisPosition,
  plotPathData,
  referencedPlotVariables,
  sampleImplicitPlotExpression,
  samplePlotExpression,
  formatPointLabel,
  curveLegendText,
  plotEdgeIndicator,
  curveSeriesIndices,
  onCurveInterval,
  evaluatePlotExpression,
  type PlotRange,
  plotSampleAnimation,
  type PlotSampleAnimation,
} from "./plot.js";
import {
  studentInputMethod,
  type StudentInputMethod,
  type StudentVariableInputHandler,
} from "./student-operations.js";
import {
  renderScene3d,
  disposeScene3d,
  updateScene3d,
  scene3dVariableSignature,
  type Scene3dViewInputHandler,
  type Scene3dViewState,
} from "./scene3d.js";

const SVG_NS = "http://www.w3.org/2000/svg";
/** Space between a growing card's frame and the cards inside it. */
const BLOCK_PADDING = 14;
const EMPHASIS_CLASSES = ["emphasis-focus", "emphasis-supporting", "emphasis-warning", "emphasis-resolved"];
const EMPHASIS_KINDS = new Set(["focus", "supporting", "warning", "resolved"]);

function text(value: unknown): string { return typeof value === "string" || typeof value === "number" ? String(value) : ""; }
function setRect(element: HTMLElement, rect: Rect): void {
  Object.assign(element.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px` });
}

/**
 * Renders lesson text with inline math (`$…$`, `$$…$$`, `\(…\)`; an escaped `\$` is not math) the way
 * board cards do, replacing the element's content. Hosts use it for lesson text they draw themselves
 * (titles, practice prompts, questions), so `$` means the same on every card.
 */
/**
 * A formula typeset into the element, or, when KaTeX cannot parse it (an unclosed brace, an environment KaTeX lacks), its
 * source as plain text in the formula's place (decision 0045 §1, owner 2026-12-17): a learner never sees KaTeX's red
 * error text. The element is marked `math-as-text`, which the teaching observer counts.
 */
export function typesetMath(source: string, element: HTMLElement, displayMode: boolean): void {
  try {
    katex.render(source, element, { ...KATEX_OPTIONS, displayMode, throwOnError: true });
  } catch {
    element.replaceChildren();
    element.classList.add("math-as-text");
    element.textContent = source;
  }
}

export function renderInlineText(element: HTMLElement, value: string): void {
  element.replaceChildren();
  const segments = inlineMathSegments(value);
  if (segments.every((segment) => segment.kind === "text")) {
    element.textContent = value;
  } else {
    for (const segment of segments) {
      if (segment.kind === "text") {
        element.append(document.createTextNode(segment.value));
        continue;
      }
      const math = document.createElement("span");
      math.className = "inline-math";
      typesetMath(segment.value, math, false);
      element.append(math);
    }
  }
}

function appendText(parent: HTMLElement, value: string, className?: string): HTMLElement {
  const element = document.createElement("div");
  if (className) element.className = className;
  renderInlineText(element, value);
  parent.append(element);
  return element;
}

function latestEmphasis(owner: Record<string, any>, fragmentId?: string): string | undefined {
  const entries = Array.isArray(owner.emphasis) ? owner.emphasis : [];
  return [...entries].reverse().find((entry: Record<string, any>) => fragmentId
    ? entry.target?.fragment_id === fragmentId
    : !entry.target?.fragment_id)?.emphasis;
}

/** An emphasis that ends an earlier one draws no attention, so the camera stays. */
function isEndedEmphasis(action: Record<string, any> | undefined): boolean {
  return action?.op === "board.emphasize" && String(action.emphasis ?? "").trim().toLowerCase() === "none";
}

export function emphasisClassName(emphasis: string | undefined): string | undefined {
  const normalized = emphasis?.trim().toLowerCase();
  // `none` ends an earlier emphasis of the same target (player 0.7.0).
  if (!normalized || normalized === "none") return undefined;
  // The frozen OLL schema permits descriptive strings here, while the visual
  // runtime currently exposes four semantic emphasis styles. Unknown values
  // still mean "draw attention"; degrade them to focus instead of injecting
  // model-authored prose into DOMTokenList and crashing the whole lesson.
  return `emphasis-${EMPHASIS_KINDS.has(normalized) ? normalized : "focus"}`;
}

export function cameraFocusTargets(
  operation: PlaybackOperation | undefined,
  boardFocus: string[],
  lastAttentionTargets: string[],
): string[] {
  const operationFocus = operation?.action?.focus?.targets ?? [];
  if (operationFocus.length) return operationFocus;
  if (operation?.type !== "beat.end" && operation?.type !== "step.commit") return [];
  return lastAttentionTargets.length ? lastAttentionTargets : boardFocus;
}

export function focusTargetsInRegion(
  board: SemanticBoardState,
  targetIds: string[],
  regionId: string | undefined,
): string[] {
  if (!regionId) return [...targetIds];
  const regionsFor = (id: string, visited = new Set<string>()): Set<string> => {
    if (visited.has(id)) return new Set();
    visited.add(id);
    const node = board.nodes[id];
    if (node) return new Set([node.region_id ?? "__legacy__"]);
    const regions = new Set<string>();
    const group = board.groups[id];
    for (const member of group?.members ?? []) {
      for (const memberRegion of regionsFor(member, new Set(visited))) regions.add(memberRegion);
    }
    const connection = board.connections[id];
    for (const endpoint of [connection?.from, connection?.to]) {
      const endpointId = endpoint?.node_id ?? endpoint?.group_id ?? endpoint?.connection_id;
      if (!endpointId) continue;
      for (const endpointRegion of regionsFor(endpointId, new Set(visited))) regions.add(endpointRegion);
    }
    return regions;
  };
  return targetIds.filter((id) => regionsFor(id).has(regionId));
}

/**
 * Chooses what the camera frames while a variable animation plays. The
 * animated visuals normally win, but when the current Beat's own targets (what
 * the narration and pointer are about) are not among them, the camera frames
 * both when that stays readable, and otherwise keeps the Beat's targets.
 */
export function animationFocusTargets(
  animatedTargets: string[],
  beatTargets: string[],
  readableTogether: (targets: string[]) => boolean,
): string[] {
  const outside = beatTargets.filter((id) => !animatedTargets.includes(id));
  if (!animatedTargets.length) return [...beatTargets];
  if (!outside.length) return [...animatedTargets];
  const union = [...animatedTargets, ...outside];
  return readableTogether(union) ? union : [...beatTargets];
}

/** Whether the rects lie whole inside the viewport less its insets at `camera`. */
function insideViewport(rects: Rect[], camera: CameraState, viewport: { width: number; height: number }, insets: ViewportInsets): boolean {
  const inset = (value: number | undefined) => (Number.isFinite(value) ? Math.max(0, value!) : 0);
  return rects.length > 0 && rects.every((rect) => camera.panX + rect.x * camera.scale >= inset(insets.left) - .5
    && camera.panY + rect.y * camera.scale >= inset(insets.top) - .5
    && camera.panX + (rect.x + rect.width) * camera.scale <= viewport.width - inset(insets.right) + .5
    && camera.panY + (rect.y + rect.height) * camera.scale <= viewport.height - inset(insets.bottom) + .5);
}

/** The Beat's own targets join a narrower request only if the frame keeps this share of its scale. */
const BEAT_CONTEXT_MIN_SCALE_SHARE = .8;
/** A Beat's composed frame at or above this scale is readable on any host. */
const CONTEXT_READABLE_SCALE = .55;
/** Earlier cards of the Step join only if the frame stays nearly as close. */
const STEP_CONTEXT_MIN_SCALE_SHARE = .92;

/** A supporting visual joins a note's frame only if the frame keeps this share of its scale. */
const SUPPORTING_VISUAL_MIN_SCALE_SHARE = .85;

/** Lowest camera scale at which an animation is framed together with the Beat target. */
export const ANIMATION_CONTEXT_MIN_SCALE = .75;

const PRIMARY_TEACHING_VISUAL_KINDS = new Set<string>([
  "geometry",
  "plot",
  "scene3d",
  "diagram",
  "image",
  "ink",
  "table",
  SANDBOX_WIDGET_KIND,
  ...PLUGIN_PICTURE_KINDS,
]);

function connectionPeerId(
  connection: Record<string, any>,
  nodeId: string,
): string | undefined {
  const endpointId = (endpoint: Record<string, any> | undefined) =>
    endpoint?.node_id ?? endpoint?.group_id ?? endpoint?.connection_id;
  const from = endpointId(connection.from);
  const to = endpointId(connection.to);
  return from === nodeId ? to : to === nodeId ? from : undefined;
}

/**
 * Keep the visual being explained in the camera composition even when a Beat
 * focuses only a supporting formula or note. This uses existing region,
 * connection, and layout data; it does not infer meaning from lesson prose.
 */
export function supportingVisualFocusTargets(
  targetIds: string[],
  board: SemanticBoardState,
  layout: BoardLayout,
): string[] {
  const result = new Set<string>();
  for (const targetId of targetIds) {
    const node = board.nodes[targetId];
    if (!node || typeof node.region_id !== "string" || !node.region_id) continue;
    const nodeKind = String(node.kind ?? "");
    if (PRIMARY_TEACHING_VISUAL_KINDS.has(nodeKind)) {
      for (const connection of Object.values(board.connections)) {
        const peerId = connectionPeerId(connection, targetId);
        const peer = peerId ? board.nodes[peerId] : undefined;
        if (peer && peer.region_id === node.region_id
          && PRIMARY_TEACHING_VISUAL_KINDS.has(String(peer.kind ?? ""))) {
          result.add(peer.id);
        }
      }
      continue;
    }

    const targetRect = layout.nodes[targetId];
    if (!targetRect) continue;
    const stages = layout.teachingStages;
    const stage = stages?.stageOfNode[targetId];
    // A proof can be closer to the next row's picture than to its own
    // widget. Keep that picture out of the required teaching frame.
    const hasWidget = stage && stages?.stageVisuals[stage]?.some(id => board.nodes[id]?.kind === SANDBOX_WIDGET_KIND);
    const candidates = Object.values(board.nodes).filter((candidate) =>
      (!stage || (!hasWidget && candidate.kind !== SANDBOX_WIDGET_KIND) || stages?.stageOfNode[candidate.id] === stage)
      && candidate.id !== targetId
      && candidate.region_id === node.region_id
      && PRIMARY_TEACHING_VISUAL_KINDS.has(String(candidate.kind ?? ""))
      && Boolean(layout.nodes[candidate.id]));
    const centerDistance = (candidate: typeof candidates[number]) => {
      const rect = layout.nodes[candidate.id]!;
      return Math.hypot(
        rect.x + rect.width / 2 - (targetRect.x + targetRect.width / 2),
        rect.y + rect.height / 2 - (targetRect.y + targetRect.height / 2),
      );
    };
    candidates.sort((left, right) => centerDistance(left) - centerDistance(right));
    if (candidates[0]) result.add(candidates[0].id);
  }
  return [...result];
}

function toggleClass(element: Element, name: string, enabled: boolean): void {
  if (element.classList.contains(name) !== enabled) element.classList.toggle(name, enabled);
}

// Keep independent stage and widget classes in place through layout passes.
function syncCardClasses(element: HTMLElement, desired: string[]): void {
  for (const name of ["spot-lit", "spot-dimmed", "spot-receded", "takeaway"]) {
    if (element.classList.contains(name)) desired.push(name);
  }
  if (element.classList.length !== desired.length || desired.some(name => !element.classList.contains(name))) {
    element.className = desired.join(" ");
  }
}

function applyEmphasisClass(element: Element, emphasis: string | undefined): void {
  const className = emphasisClassName(emphasis);
  if (className) element.classList.add(className);
}

function syncEmphasisClass(element: Element, emphasis: string | undefined): void {
  const desired = emphasisClassName(emphasis);
  for (const name of EMPHASIS_CLASSES) toggleClass(element, name, name === desired);
}

function nodeContentSignature(node: Record<string, any>): string {
  // A component card's drawing context besides its content (decision 0032/0034): its statistics' count and its table.
  return JSON.stringify({ kind: node.kind, role: node.role, content: node.content, statistics_of: node.statistics_of, table: node.component_table, line: node.number_line_view });
}

function plotVariableSignature(node: Record<string, any>, variables: Record<string, number>): string {
  const expressions = Array.isArray(node.content?.curves)
    ? node.content.curves.map((curve: Record<string, any>) => text(curve.expression)).filter(Boolean)
    : [];
  if (Array.isArray(node.content?.bindings)) {
    for (const binding of node.content.bindings) {
      const expr = text(binding.expression);
      if (expr) expressions.push(expr);
    }
  }
  return JSON.stringify(referencedPlotVariables(expressions, variables));
}

export function isPlainTextMathContent(content: Record<string, any>): boolean {
  return typeof content.text === "string"
    && content.text.trim().length > 0
    && !content.latex
    && !content.expression
    && !content.statement
    && !content.rule
    && !content.derivation
    && !content.result
    && !Array.isArray(content.fragments);
}

export function fitMathScale(contentWidth: number, availableWidth: number): number {
  if (contentWidth <= 0 || availableWidth <= 0 || contentWidth <= availableWidth) return 1;
  return availableWidth / contentWidth;
}

export function mathCardWidth(
  renderedContentWidth: number,
  horizontalInsets: number,
  maximumWidth = 680,
): number | undefined {
  if (!Number.isFinite(renderedContentWidth) || renderedContentWidth <= 0) return undefined;
  if (!Number.isFinite(horizontalInsets) || horizontalInsets < 0) return undefined;
  if (!Number.isFinite(maximumWidth) || maximumWidth <= 0) return undefined;
  return Math.ceil(Math.min(maximumWidth, renderedContentWidth + horizontalInsets));
}

function resetRenderedMathFit(parent: HTMLElement): void {
  for (const display of parent.querySelectorAll<HTMLElement>(".katex-display")) {
    const formula = display.querySelector<HTMLElement>(".katex");
    if (!display.classList.contains("math-fitted")) continue;
    display.classList.remove("math-fitted");
    formula?.style.removeProperty("transform");
    formula?.style.removeProperty("transform-origin");
  }
}

function horizontalPadding(style: CSSStyleDeclaration): number {
  return (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
}

function renderedMathIntrinsicWidth(parent: HTMLElement): number | undefined {
  const render = parent.querySelector<HTMLElement>(".math-render");
  if (!render || render.classList.contains("math-plain-text")) return undefined;
  const formulas = [...render.querySelectorAll<HTMLElement>(".katex")];
  const width = parent.offsetWidth;
  const viewportScale = width > 0
    ? parent.getBoundingClientRect().width / width
    : 1;
  if (!Number.isFinite(viewportScale) || viewportScale <= 0) return undefined;
  // A display-mode .katex is a block and stretches to the current card width.
  // Its scrollWidth therefore measures the provisional card, not the formula.
  // KaTeX uses either .base or .katex-base for the intrinsic inline blocks.
  // Cancel the board camera transform without rounding each fragment to pixels.
  const widths = formulas.map((formula) => {
    const bases = formula.querySelectorAll<HTMLElement>(KATEX_BASES);
    const line = formula.closest(".math-line, .math-fragment");
    return [...bases].reduce(
      (width, base) => width + base.getBoundingClientRect().width / viewportScale,
      line ? horizontalPadding(getComputedStyle(line)) : 0,
    );
  }).filter((width) => width > 0);
  if (!widths.length) return undefined;
  const style = getComputedStyle(render);
  const padding = horizontalPadding(style);
  if (!render.classList.contains("math-fragments")) return padding + Math.max(...widths);
  const gap = Number.parseFloat(style.columnGap);
  return widths.reduce((total, width) => total + width, padding)
    + Math.max(0, widths.length - 1) * (Number.isFinite(gap) ? gap : 0);
}

function mathMetrics(element: HTMLElement, style: CSSStyleDeclaration): string {
  const metrics = [style.padding, style.borderWidth, style.fontFamily, style.fontSize, style.fontWeight,
    style.fontStyle, style.lineHeight, style.letterSpacing, style.minHeight];
  for (const part of element.querySelectorAll(".math-render, .math-line, .math-fragment, .katex")) {
    const child = getComputedStyle(part);
    metrics.push(child.fontSize, child.lineHeight, child.padding, child.letterSpacing);
    if (part.classList.contains("math-render")) metrics.push(child.columnGap, child.rowGap);
  }
  for (const base of element.querySelectorAll<HTMLElement>(KATEX_BASES)) {
    metrics.push(getComputedStyle(base).fontSize, String(base.offsetWidth), String(base.offsetHeight));
  }
  return metrics.join("|");
}

function renderedMathCardWidth(intrinsicWidth: number, style: CSSStyleDeclaration): number | undefined {
  const horizontalInsets = [
    style.paddingLeft,
    style.paddingRight,
    style.borderLeftWidth,
    style.borderRightWidth,
  ].reduce((total, value) => total + (Number.parseFloat(value) || 0), 0);
  return mathCardWidth(intrinsicWidth, horizontalInsets);
}

interface MathFit { display: HTMLElement; formula: HTMLElement; scale: number }

function measureMathFit(parent: HTMLElement, fits: MathFit[]): void {
  const render = parent.querySelector<HTMLElement>(".math-render");
  if (!render || render.classList.contains("math-fragments") || render.classList.contains("math-plain-text")) return;
  const displays = render.querySelectorAll<HTMLElement>(".katex-display");
  for (const display of displays) {
    const formula = display.querySelector<HTMLElement>(".katex");
    const container = display.closest<HTMLElement>(".math-line") ?? render;
    if (!formula) continue;
    const scale = fitMathScale(formula.scrollWidth, container.clientWidth - horizontalPadding(getComputedStyle(container)));
    if (scale < 1) fits.push({ display, formula, scale });
  }
}

function renderMath(parent: HTMLElement, node: Record<string, any>): void {
  const content = node.content ?? {};
  const fragments = Array.isArray(content.fragments) ? content.fragments as Record<string, any>[] : [];
  const element = document.createElement("div"); element.className = "math-render";
  // Authoring models occasionally classify a multi-line explanation as a
  // math card while supplying only `content.text`. Feeding that prose to
  // KaTeX collapses line breaks into one enormous formula and forces a
  // horizontal scrollbar. Keep the semantic card, but render its actual
  // payload as readable multi-line text when no mathematical source exists.
  if (isPlainTextMathContent(content)) {
    element.classList.add("math-plain-text");
    element.textContent = content.text;
    parent.append(element);
    return;
  }
  if (fragments.length) {
    element.classList.add("math-fragments");
    for (const fragment of fragments) {
      const part = document.createElement("span"); part.className = "math-fragment"; part.dataset.id = text(fragment.id);
      applyEmphasisClass(part, latestEmphasis(node, text(fragment.id)));
      typesetMath(text(fragment.latex || fragment.text), part, false);
      element.append(part);
    }
    parent.append(element); return;
  }
  const source = mathSource(content);
  if (!source) { bindUi(parent,element,"text",()=>{element.textContent=ui(parent,"（空公式）");}); parent.append(element); return; }
  const lines = mathDisplayLines(source);
  if (lines.length > 1) {
    element.classList.add("math-lines");
    for (const line of lines) {
      const part = document.createElement("div");
      part.className = "math-line";
      typesetMath(line, part, true);
      element.append(part);
    }
    parent.append(element);
    return;
  }
  typesetMath(source, element, true);
  parent.append(element);
}

const PLOT_LEFT = 28;
const PLOT_RIGHT = 292;
const PLOT_TOP = 8;
const PLOT_BOTTOM = 132;

function plotRange(value: unknown, fallback: PlotRange): PlotRange {
  const candidate = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const min = Number(candidate.min);
  const max = Number(candidate.max);
  return Number.isFinite(min) && Number.isFinite(max) && max > min ? { min, max } : fallback;
}

function appendPlotLine(
  svg: SVGSVGElement,
  className: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): SVGLineElement {
  const line = document.createElementNS(SVG_NS, "line");
  line.setAttribute("x1", String(x1));
  line.setAttribute("y1", String(y1));
  line.setAttribute("x2", String(x2));
  line.setAttribute("y2", String(y2));
  line.classList.add(...className.split(/\s+/u).filter(Boolean));
  svg.append(line);
  return line;
}

function appendPlotLabel(svg: SVGSVGElement, value: string, x: number, y: number, anchor = "middle"): void {
  const label = document.createElementNS(SVG_NS, "text");
  label.setAttribute("x", String(x));
  label.setAttribute("y", String(y));
  label.setAttribute("text-anchor", anchor);
  label.classList.add("plot-axis-label");
  label.textContent = value;
  svg.append(label);
}

let plotClipSequence = 0;
let geometryClipSequence = 0;
const plotTickSteps = new WeakMap<HTMLElement, { x: number; y: number }>();
const plotFrames = new WeakMap<HTMLElement, {
  svg: SVGSVGElement; staticKey: string; clipId: string; staticCount: number;
}>();
const geometryTickSteps = new WeakMap<HTMLElement, { x: number; y: number }>();

/**
 * Intervals marked on a plot's axes (decision 0018): a domain along the x-axis, a range along the
 * y-axis, drawn like the number line's. They sit on the zero axis, or on the frame's bottom or left edge
 * when 0 is outside the window. A finite end in the window is a filled dot (closed) or a ring (open);
 * an unbounded end that leaves the window gets an arrowhead at the frame edge; a finite end beyond the
 * window has no mark. An interval whose bound end does not exist for the current values is not drawn.
 */
function drawPlotIntervals(
  svg: SVGSVGElement,
  node: Record<string, any>,
  content: Record<string, any>,
  frame: { xRange: PlotRange; yRange: PlotRange; mapX: (value: number) => number; mapY: (value: number) => number; left: number; right: number; top: number; bottom: number },
): void {
  const { xRange, yRange, mapX, mapY } = frame;
  for (const interval of Array.isArray(content.intervals) ? content.intervals : []) {
    if (interval.binding_undefined === true) continue;
    const horizontal = interval.axis === "x";
    const range = horizontal ? xRange : yRange;
    const map = horizontal ? mapX : mapY;
    const from = interval.from === null ? -Infinity : Number(interval.from);
    const to = interval.to === null ? Infinity : Number(interval.to);
    if (Number.isNaN(from) || Number.isNaN(to) || from > to) continue;
    const low = Math.max(from, range.min), high = Math.min(to, range.max);
    if (low > high) continue;
    // Where the bar lies across the axis: on the zero axis, else on the frame edge.
    const across = horizontal ? (zeroAxisPosition(yRange, mapY) ?? frame.bottom) : (zeroAxisPosition(xRange, mapX) ?? frame.left);
    const at = (value: number) => horizontal ? { x: map(value), y: across } : { x: across, y: map(value) };
    const group = document.createElementNS(SVG_NS, "g");
    group.classList.add("plot-interval");
    group.dataset.id = text(interval.id);
    if (low < high) {
      const a = at(low), b = at(high);
      appendPlotLine(svg, "plot-interval-bar", a.x, a.y, b.x, b.y);
      group.append(svg.lastChild!);
    }
    for (const [value, unbounded, sign] of [[from, interval.from === null, -1], [to, interval.to === null, 1]] as const) {
      if (unbounded && (sign < 0 ? range.min > from : range.max < to)) {
        // An arrowhead at the frame edge, pointing out of the window.
        const edge = at(sign < 0 ? range.min : range.max);
        const direction = horizontal ? sign : -sign;
        const head = document.createElementNS(SVG_NS, "path");
        head.setAttribute("d", horizontal
          ? `M${edge.x},${edge.y} l${-direction * 9},-6 m${direction * 9},6 l${-direction * 9},6`
          : `M${edge.x},${edge.y} l-6,${-direction * 9} m6,${direction * 9} l6,${-direction * 9}`);
        head.classList.add("plot-interval-bar", "plot-interval-arrow");
        group.append(head);
      }
    }
    // Closed ends after open ones, so a single value (both ends closed) reads as one filled dot.
    const ends = ([[from, interval.from_closed !== false], [to, interval.to_closed !== false]] as const)
      .filter(([value]) => Number.isFinite(value) && value >= range.min && value <= range.max);
    for (const [value, closed] of [...ends.filter(([, closed]) => !closed), ...ends.filter(([, closed]) => closed)]) {
      const point = at(value);
      const dot = document.createElementNS(SVG_NS, "circle");
      dot.setAttribute("cx", String(point.x));
      dot.setAttribute("cy", String(point.y));
      dot.setAttribute("r", "5");
      dot.classList.add(closed ? "plot-interval-end-closed" : "plot-interval-end-open");
      group.append(dot);
    }
    if (typeof interval.label === "string" && interval.label) {
      const middle = at((low + high) / 2);
      const label = document.createElementNS(SVG_NS, "text");
      label.setAttribute("x", String(horizontal ? middle.x : middle.x + 9));
      label.setAttribute("y", String(horizontal ? middle.y - 9 : middle.y + 4));
      label.setAttribute("text-anchor", horizontal ? "middle" : "start");
      label.classList.add("plot-interval-label");
      label.textContent = interval.label;
      group.append(label);
    }
    applyEmphasisClass(group, latestEmphasis(node, text(interval.id)));
    svg.append(group);
  }
}

function drawPlot(
  parent: HTMLElement,
  node: Record<string, any>,
  variables: Record<string, number>,
  width = 300,
  height = 150,
): void {
  const content = node.content ?? {};
  const axes = content.axes ?? {};
  const xRange = plotRange(axes.x, { min: -5, max: 5 });
  const yRange = plotRange(axes.y, { min: -5, max: 5 });
  const {left:PLOT_LEFT,right:PLOT_RIGHT,top:PLOT_TOP,bottom:PLOT_BOTTOM}=plotFrame(width,height,xRange,yRange,axes.equal_scale===true);
  const mapX = (value: number) => PLOT_LEFT + (value - xRange.min) / (xRange.max - xRange.min) * (PLOT_RIGHT - PLOT_LEFT);
  const mapY = (value: number) => PLOT_BOTTOM - (value - yRange.min) / (yRange.max - yRange.min) * (PLOT_BOTTOM - PLOT_TOP);
  const priorFrame = plotFrames.get(parent);
  const staticKey = JSON.stringify([width, height, axes]);
  const reuseFrame = priorFrame?.staticKey === staticKey && priorFrame.svg.parentNode === parent;
  const svg = reuseFrame ? priorFrame.svg : document.createElementNS(SVG_NS, "svg");
  if (!reuseFrame) {
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.classList.add("plot-preview");
  } else {
    while (svg.childNodes.length > priorFrame.staticCount) svg.lastChild!.remove();
  }
  const clipId = reuseFrame ? priorFrame.clipId : `plot-clip-${++plotClipSequence}`;
  if (!reuseFrame) {
    const previousTickSteps = plotTickSteps.get(parent);
    const piX = axes.x?.ticks === "pi";
    const equalUnits = axes.equal_scale === true;
    // Label spacing follows the widest label the range can produce.
    const labelWidth = (range: PlotRange) => 6.5 * Math.max(...[range.min, range.max].map(value =>
      Number(value.toPrecision(4)).toString().length)) + 14;
    const planX = (step?: number) => planAxisTicks(xRange, PLOT_RIGHT - PLOT_LEFT, {
      minMajorPixelSpacing: Math.max(40, labelWidth(xRange)),
      previousStep: previousTickSteps?.x,
      ...(piX ? { unit: "pi" as const } : step ? { step } : {}),
    });
    const planY = (step?: number) => planAxisTicks(yRange, PLOT_BOTTOM - PLOT_TOP, {
      minMajorPixelSpacing: 34,
      previousStep: previousTickSteps?.y,
      ...(step ? { step } : {}),
    });
    let xTicks = planX();
    let yTicks = planY();
    // Equal units read as equal only when both axes count in the same step.
    if (equalUnits && !piX && xTicks.step !== yTicks.step) {
      const shared = Math.max(xTicks.step, yTicks.step);
      xTicks = planX(shared);
      yTicks = planY(shared);
    }
    plotTickSteps.set(parent, { x: xTicks.step, y: yTicks.step });
    for (const value of xTicks.minor) {
      const x = mapX(value);
      appendPlotLine(svg, "plot-grid plot-grid-minor", x, PLOT_TOP, x, PLOT_BOTTOM);
    }
    for (const value of yTicks.minor) {
      const y = mapY(value);
      appendPlotLine(svg, "plot-grid plot-grid-minor", PLOT_LEFT, y, PLOT_RIGHT, y);
    }
    for (const value of xTicks.major) {
      const x = mapX(value);
      appendPlotLine(svg, "plot-grid", x, PLOT_TOP, x, PLOT_BOTTOM);
      appendPlotLabel(svg, xTicks.format(value), x, height-4);
    }
    for (const value of yTicks.major) {
      const y = mapY(value);
      appendPlotLine(svg, "plot-grid", PLOT_LEFT, y, PLOT_RIGHT, y);
      appendPlotLabel(svg, yTicks.format(value), PLOT_LEFT - 5, y + 3, "end");
    }
    const xAxisY = zeroAxisPosition(yRange, mapY);
    const yAxisX = zeroAxisPosition(xRange, mapX);
    if (xAxisY !== undefined) appendPlotLine(svg, "plot-axis", PLOT_LEFT, xAxisY, PLOT_RIGHT, xAxisY);
    if (yAxisX !== undefined) appendPlotLine(svg, "plot-axis", yAxisX, PLOT_TOP, yAxisX, PLOT_BOTTOM);
    appendPlotLabel(svg, text(axes.x?.label || "x"), PLOT_RIGHT, PLOT_BOTTOM - 5, "end");
    appendPlotLabel(svg, text(axes.y?.label || "y"), PLOT_LEFT + 6, PLOT_TOP + 9, "start");

    const defs = document.createElementNS(SVG_NS, "defs");
    const clip = document.createElementNS(SVG_NS, "clipPath");
    clip.setAttribute("id", clipId);
    const clipRect = document.createElementNS(SVG_NS, "rect");
    for (const [key, value] of Object.entries({x:PLOT_LEFT,y:PLOT_TOP,width:PLOT_RIGHT-PLOT_LEFT,height:PLOT_BOTTOM-PLOT_TOP})) clipRect.setAttribute(key, String(value));
    clip.append(clipRect); defs.append(clip); svg.append(defs);
    plotFrames.set(parent, { svg, staticKey, clipId, staticCount: svg.childNodes.length });
  }

  for (const guide of Array.isArray(content.guides) ? content.guides : []) {
    // A guide whose bound value does not exist for the current values (decision 0018) is not drawn.
    if (guide.binding_undefined === true) continue;
    const value = Number(guide.value);
    if (!Number.isFinite(value)) continue;
    const horizontal = guide.kind === "horizontal_line";
    if (horizontal ? value < yRange.min || value > yRange.max : value < xRange.min || value > xRange.max) continue;
    const line = horizontal
      ? appendPlotLine(svg, "plot-guide", PLOT_LEFT, mapY(value), PLOT_RIGHT, mapY(value))
      : appendPlotLine(svg, "plot-guide", mapX(value), PLOT_TOP, mapX(value), PLOT_BOTTOM);
    line.dataset.id = text(guide.id);
    applyEmphasisClass(line, latestEmphasis(node, text(guide.id)));
    if (guide.label) {
      appendPlotLabel(
        svg,
        text(guide.label),
        horizontal ? PLOT_RIGHT - 3 : mapX(value) + 4,
        horizontal ? mapY(value) - 4 : PLOT_TOP + 10,
        horizontal ? "end" : "start",
      );
    }
  }

  drawPlotIntervals(svg, node, content, { xRange, yRange, mapX, mapY, left: PLOT_LEFT, right: PLOT_RIGHT, top: PLOT_TOP, bottom: PLOT_BOTTOM });

  const curves = Array.isArray(content.curves) ? content.curves : [];
  const seriesOf = curveSeriesIndices(curves);
  const renderedCurves: Array<{ curve: Record<string, any>; series: number }> = [];
  curves.forEach((curve: Record<string, any>, index: number) => {
    const expression = text(curve.expression);
    if (!expression) return;
    try {
      // A piece of a piecewise function is sampled only on its interval, ends included (decision 0018).
      const from = typeof curve.from === "number" ? curve.from : -Infinity;
      const to = typeof curve.to === "number" ? curve.to : Infinity;
      const pieceRange = { min: Math.max(from, xRange.min), max: Math.min(to, xRange.max) };
      if (curve.kind !== "implicit" && pieceRange.max <= pieceRange.min) return;
      const pathData = plotPathData(
        curve.kind === "implicit"
          ? sampleImplicitPlotExpression(expression, xRange, yRange, {
              level: Number(curve.level ?? 0),
              samples: Number(curve.samples ?? 80),
              variables,
            })
          : samplePlotExpression(expression, pieceRange, yRange,
            Math.max(2, Math.round(Math.min(1001, Math.max(241, width)) * (pieceRange.max - pieceRange.min) / (xRange.max - xRange.min))), variables),
        mapX,
        mapY,
      );
      if (!pathData) return;
      const path = document.createElementNS(SVG_NS, "path");
      const series = Number(curve.plotSeries ?? seriesOf[index]) % 6;
      path.setAttribute("d", pathData);
      path.setAttribute("clip-path", `url(#${clipId})`);
      path.classList.add("plot-curve", `plot-series-${series}`);
      if (series > 0) path.setAttribute("stroke-dasharray", ["", "6 3", "2 3", "8 3 2 3", "10 4", "3 2"][series]!);
      if (curve.id) {
        path.dataset.id = text(curve.id);
        applyEmphasisClass(path, latestEmphasis(node, text(curve.id)));
      }
      const curveDepVars = Object.keys(referencedPlotVariables([expression], variables));
      if (curveDepVars.length > 0) {
        path.dataset.ollDependentVariables = curveDepVars.join(" ");
      }
      svg.append(path);
      renderedCurves.push({ curve, series });
    } catch {
      // Invalid model-authored expressions must not crash the rest of the lesson.
    }
  });

  // A piece's ends: a filled dot where the piece includes its end, a ring where it does not. Rings go
  // first, so where one piece's open end meets the next piece's closed end the filled dot shows.
  const curveEnds: Array<{ x: number; y: number; closed: boolean; series: number; id: string }> = [];
  curves.forEach((curve: Record<string, any>, index: number) => {
    if (curve.kind === "implicit") return;
    for (const end of ["from", "to"] as const) {
      const x = curve[end];
      if (typeof x !== "number" || x < xRange.min || x > xRange.max) continue;
      let y: number;
      try { y = evaluatePlotExpression(text(curve.expression), x, variables); } catch { continue; }
      if (!Number.isFinite(y) || y < yRange.min || y > yRange.max) continue;
      curveEnds.push({ x, y, closed: curve[`${end}_closed`] !== false, series: Number(curve.plotSeries ?? seriesOf[index]) % 6, id: text(curve.id) });
    }
  });
  for (const end of [...curveEnds.filter((item) => !item.closed), ...curveEnds.filter((item) => item.closed)]) {
    const dot = document.createElementNS(SVG_NS, "circle");
    dot.setAttribute("cx", String(mapX(end.x)));
    dot.setAttribute("cy", String(mapY(end.y)));
    dot.setAttribute("r", "4.5");
    dot.classList.add(end.closed ? "plot-curve-end" : "plot-hole", `plot-series-${end.series}`);
    if (end.id) dot.dataset.curve = end.id;
    svg.append(dot);
  }

  // Removable discontinuities: an open circle where the curve has no value.
  curves.forEach((curve: Record<string, any>, index: number) => {
    if (!Array.isArray(curve.holes)) return;
    const series = Number(curve.plotSeries ?? seriesOf[index]) % 6;
    for (const hole of curve.holes) {
      const hx = Number(hole?.x), hy = Number(hole?.y);
      if (![hx, hy].every(Number.isFinite) || hx < xRange.min || hx > xRange.max || hy < yRange.min || hy > yRange.max) continue;
      const ring = document.createElementNS(SVG_NS, "circle");
      ring.setAttribute("cx", String(mapX(hx)));
      ring.setAttribute("cy", String(mapY(hy)));
      ring.setAttribute("r", "4");
      ring.classList.add("plot-hole", `plot-series-${series}`);
      svg.append(ring);
    }
  });

  // Labels placed so far (estimated boxes; a new frame is not in the document yet, so it cannot be
  // measured). Marks often coincide (a y-intercept on reference point A, a vertex on a double root), so
  // each point label takes the first free spot around its point (decision 0018).
  const placedLabels: Array<{ x: number; y: number; right: number; bottom: number; text: string }> = [];
  const labelBox = (value: string, x: number, y: number, anchor: string) => {
    const width = [...value].reduce((sum, char) => sum + (char.codePointAt(0)! > 0x2e80 ? 11 : 6.5), 0);
    const left = anchor === "end" ? x - width : anchor === "middle" ? x - width / 2 : x;
    return { x: left, y: y - 11, right: left + width, bottom: y + 2, text: value };
  };
  const collides = (box: { x: number; y: number; right: number; bottom: number }) =>
    placedLabels.some((other) => box.x < other.right && other.x < box.right && box.y < other.bottom && other.y < box.bottom);

  let measurementText: (()=>string) | undefined;
  let controlHint: (()=>string) | undefined;
  // The secant measures the first two points (the samples or slope references); points after them are
  // marks such as an intercept or a vertex (decision 0018), which must not turn the measurement off.
  if (content.measurement === "secant" && Array.isArray(content.points) && content.points.length >= 2) {
    const [a,b] = content.points;
    // A point hidden where the curve has no value keeps a stale y: there is nothing to measure.
    const hidden = [a, b].find((point) => point.binding_undefined === true);
    const measurement = hidden ? undefined : secantMeasurement(a,b);
    let secantSegment: SVGLineElement | undefined;
    if (measurement) {
      const line = appendPlotLine(svg, "plot-secant", mapX(a.x), mapY(a.y), mapX(b.x), mapY(b.y));
      secantSegment = line;
      line.setAttribute("clip-path", `url(#${clipId})`);
      const dx = appendPlotLine(svg, "plot-guide", mapX(a.x), mapY(a.y), mapX(b.x), mapY(a.y));
      const dy = appendPlotLine(svg, "plot-guide", mapX(b.x), mapY(a.y), mapX(b.x), mapY(b.y));
      dx.setAttribute("clip-path", `url(#${clipId})`); dy.setAttribute("clip-path", `url(#${clipId})`);
      // The legs are named where there is room (decision 0018: the slope triangle reads as run and rise).
      const run = Math.abs(mapX(b.x) - mapX(a.x)), rise = Math.abs(mapY(b.y) - mapY(a.y));
      const legLabel = (value: string, x: number, y: number, anchor: string) => {
        const label = document.createElementNS(SVG_NS, "text");
        label.setAttribute("x", String(x)); label.setAttribute("y", String(y)); label.setAttribute("text-anchor", anchor);
        label.classList.add("plot-leg-label");
        label.textContent = value;
        svg.append(label);
        placedLabels.push(labelBox(value, x, y, anchor));
      };
      // Δx sits on the side of its leg away from the triangle; Δy outside the vertical leg. A label whose
      // spot falls outside the frame (a point off the window, a panned view) is left out, like its clipped leg.
      const inFrame = (x: number, y: number) => x >= PLOT_LEFT && x <= PLOT_RIGHT && y >= PLOT_TOP + 8 && y <= PLOT_BOTTOM + 2;
      const runLabel = { x: (mapX(a.x) + mapX(b.x)) / 2, y: mapY(a.y) + (b.y >= a.y ? 14 : -6) };
      const riseLabel = { x: mapX(b.x) + (b.x >= a.x ? 6 : -6), y: (mapY(a.y) + mapY(b.y)) / 2 + 4 };
      if (run >= 22 && inFrame(runLabel.x, runLabel.y)) legLabel("Δx", runLabel.x, runLabel.y, "middle");
      if (rise >= 18 && inFrame(riseLabel.x, riseLabel.y)) legLabel("Δy", riseLabel.x, riseLabel.y, b.x >= a.x ? "start" : "end");
    }
    const display = (n:number) => Number(n.toPrecision(5)).toString();
    // On a straight line the two points' slope is the line's slope: say "slope", not "secant slope";
    // "slope" only when every curve both points lie on is straight there (not simply the first curve: a
    // lesson may draw a tangent line before the parabola it samples, or a line through A and B over a
    // curve). A whole curve is probed beyond the points as well; a piece only between them.
    let onCurves = 0, straight = true;
    for (const curve of measurement && Array.isArray(content.curves) ? content.curves : []) {
      if (curve.kind === "implicit" || typeof curve.expression !== "string") continue;
      let counted = false;
      try {
        const f = (x: number) => evaluatePlotExpression(curve.expression, x, variables);
        const near = (x: number, y: number) => Math.abs(f(x) - y) <= 1e-6 * Math.max(1, Math.abs(y));
        if (!onCurveInterval(curve, a.x) || !onCurveInterval(curve, b.x) || !near(a.x, a.y) || !near(b.x, b.y)) continue;
        onCurves += 1; counted = true;
        const span = Math.max(1, Math.abs(a.x), Math.abs(b.x));
        const piece = typeof curve.from === "number" || typeof curve.to === "number";
        const xs = piece
          ? [a.x, a.x + (b.x - a.x) / 4, (a.x + b.x) / 2, a.x + 3 * (b.x - a.x) / 4, b.x]
          : [a.x - span, a.x, (a.x + b.x) / 2, b.x, b.x + span];
        const slope = (b.y - a.y) / (b.x - a.x);
        if (!xs.every((x) => { const y = f(x); return Number.isFinite(y) && Math.abs(y - (a.y + slope * (x - a.x))) <= 1e-9 * Math.max(1, Math.abs(y)); })) straight = false;
      } catch { if (counted) straight = false; }
    }
    straight = straight && onCurves > 0;
    // The secant as the line through both points, across the window (2026-12-20, fix 2): drawn under the segment, so
    // the segment and its Δx, Δy legs read as before, and its direction stays visible as one point nears the other
    // (the segment alone is about 1 px at x = 1.01 on y = x²). Not on a straight line, where it would only draw over the
    // curve itself. Points that coincide or are too close for a slope draw no line, as they draw no segment.
    const through = measurement && secantSegment && !straight ? secantLineInWindow(a, b, xRange, yRange) : undefined;
    if (through && secantSegment) {
      const full = appendPlotLine(svg, "plot-secant-line", mapX(through.from.x), mapY(through.from.y), mapX(through.to.x), mapY(through.to.y));
      full.setAttribute("clip-path", `url(#${clipId})`);
      svg.insertBefore(full, secantSegment);
    }
    measurementText = ()=>{
      if (hidden) return text(hidden.label)
        ? ui(parent,"函数在{point}的横坐标处没有定义，不能计算斜率。",{point:text(hidden.label)})
        : ui(parent,"函数在其中一点的横坐标处没有定义，不能计算斜率。");
      if (!measurement) return ui(parent,"两点横坐标重合或过近，不能用 Δy/Δx 计算斜率。");
      const values = {dx:display(measurement.dx),dy:display(measurement.dy),slope:display(measurement.slope)};
      // "=" when the shown digits are the slope (up to rounding noise: 0.3 from 0.6 - 0.3), else "≈".
      const exact = Math.abs(Number(values.slope) - measurement.slope) <= 1e-12 * Math.max(1, Math.abs(measurement.slope));
      return straight
        ? ui(parent, exact ? "Δx = {dx} · Δy = {dy} · 斜率 = {slope}" : "Δx = {dx} · Δy = {dy} · 斜率 ≈ {slope}", values)
        : ui(parent,"Δx = {dx} · Δy = {dy} · 割线斜率 ≈ {slope}", values);
    };
    if (typeof content.hint === "string" && content.hint.trim()) {
      controlHint = ()=>content.hint.trim();
    } else {
      const pointNames = content.points.slice(0, 2).map((p: any) => text(p.label)).filter(Boolean);
      const pointsRef = ()=>pointNames.length === 2 ? ui(parent,"{first}、{second}",{first:pointNames[0],second:pointNames[1]}) : ui(parent,"两点");
      controlHint = ()=>ui(parent,content.sample_input === "fixed_x"
        ? "{points}的横坐标固定；曲线参数变化时同步观察两点与割线。"
        : "通过滑块调整{points}的横坐标。",{points:pointsRef()});
    }
  }

  for (const point of Array.isArray(content.points) ? content.points : []) {
    if (point.binding_undefined === true) continue;
    const pointX = Number(point.x);
    const pointY = Number(point.y);
    if (!Number.isFinite(pointX) || !Number.isFinite(pointY)) continue;
    if (pointX < xRange.min || pointX > xRange.max || pointY < yRange.min || pointY > yRange.max) {
      // Off-screen points keep a marker on the frame edge, pointing at them.
      const edge = plotEdgeIndicator({ x: pointX, y: pointY }, { x: xRange, y: yRange });
      if (edge) {
        const ex = mapX(edge.x), ey = mapY(edge.y);
        const angle = Math.atan2(mapY(pointY) - ey, mapX(pointX) - ex);
        const tip = (distance: number, turn: number) => `${ex + Math.cos(angle + turn) * distance},${ey + Math.sin(angle + turn) * distance}`;
        const arrow = document.createElementNS(SVG_NS, "polygon");
        arrow.setAttribute("points", [tip(0, 0), tip(-11, 0.45), tip(-11, -0.45)].join(" "));
        arrow.classList.add("plot-edge-indicator");
        arrow.dataset.id = text(point.id);
        svg.append(arrow);
        if (point.label) {
          const marker = document.createElementNS(SVG_NS, "text");
          const nearRight = ex > PLOT_RIGHT - 30, nearTop = ey < PLOT_TOP + 14;
          marker.setAttribute("x", String(nearRight ? ex - 14 : ex + 10));
          marker.setAttribute("y", String(nearTop ? ey + 18 : ey - 6));
          if (nearRight) marker.setAttribute("text-anchor", "end");
          marker.classList.add("plot-label", "plot-edge-label");
          marker.textContent = formatPointLabel(text(point.label), pointX, pointY);
          svg.append(marker);
        }
      }
      continue;
    }
    const x = mapX(pointX);
    const y = mapY(pointY);
    const dot = document.createElementNS(SVG_NS, "circle");
    dot.setAttribute("cx", String(x));
    dot.setAttribute("cy", String(y));
    dot.setAttribute("r", "5");
    dot.classList.add("plot-point");
    dot.dataset.id = text(point.id);
    applyEmphasisClass(dot, latestEmphasis(node, text(point.id)));

    const pointId = text(point.id || point.as);
    const pointBindings = (Array.isArray(content.bindings) ? content.bindings : []).filter(
      (b: any) => typeof b.target === "string" && pointId && (b.target.startsWith(`${pointId}.`) || (point.as && b.target.startsWith(`${point.as}.`))),
    );
    const pointDepVars = new Set<string>();
    for (const b of pointBindings) {
      if (typeof b.expression === "string") {
        for (const v of referencedMathVariables(b.expression, Object.keys(variables))) {
          pointDepVars.add(v);
        }
      }
    }
    if (pointDepVars.size > 0) {
      dot.dataset.ollDependentVariables = Array.from(pointDepVars).join(" ");
    }

    svg.append(dot);
    if (point.label) {
      const formattedLabel = formatPointLabel(text(point.label), pointX, pointY);
      const isNearRight = x > PLOT_RIGHT - 44;
      const isNearTop = y < PLOT_TOP + 18;
      // The usual spot first (above right, or flipped near an edge), then the other three corners.
      const spots = [
        { x: isNearRight ? x - 8 : x + 8, y: isNearTop ? y + 16 : y - 8, anchor: isNearRight ? "end" : "start" },
        { x: isNearRight ? x - 8 : x + 8, y: isNearTop ? y - 8 : y + 16, anchor: isNearRight ? "end" : "start" },
        { x: isNearRight ? x + 8 : x - 8, y: isNearTop ? y + 16 : y - 8, anchor: isNearRight ? "start" : "end" },
        { x: isNearRight ? x + 8 : x - 8, y: isNearTop ? y - 8 : y + 16, anchor: isNearRight ? "start" : "end" },
      ];
      const usual = labelBox(formattedLabel, spots[0]!.x, spots[0]!.y, spots[0]!.anchor);
      // Two marks with the same name at the same spot (a double root's two x-intercepts) read as one label.
      const duplicate = placedLabels.some((other) => other.text === formattedLabel && Math.abs(other.x - usual.x) < 1 && Math.abs(other.y - usual.y) < 1);
      if (!duplicate) {
        const spot = spots.find((candidate) => !collides(labelBox(formattedLabel, candidate.x, candidate.y, candidate.anchor))) ?? spots[0]!;
        const pointLabel = document.createElementNS(SVG_NS, "text");
        pointLabel.setAttribute("x", String(spot.x));
        pointLabel.setAttribute("y", String(spot.y));
        if (spot.anchor !== "start") pointLabel.setAttribute("text-anchor", spot.anchor);
        pointLabel.classList.add("plot-label");
        pointLabel.textContent = formattedLabel;
        svg.append(pointLabel);
        placedLabels.push(labelBox(formattedLabel, spot.x, spot.y, spot.anchor));
      }
    }
  }
  // Explorer redraws keep the previous SVG mounted; a new frame replaces it.
  if (!reuseFrame) {
    if (priorFrame?.svg.parentNode === parent) priorFrame.svg.replaceWith(svg);
    else parent.append(svg);
  }

  if (measurementText) { const output=appendText(parent,"","plot-measurement");const message=measurementText;bindUi(parent,output,"text",()=>{output.textContent=message();}); }
  if (controlHint) {
    // The description opens over the card (styles.css), so the card keeps its height and the legend and
    // readout below it stay in place (owner, 2026-12-06). Its summary is a control: board and ink input pass it by.
    const details = document.createElement("details");
    details.className = "plot-details";
    details.dataset.ollBoardInput = "ignore";
    details.dataset.ollInkInput = "ignore";
    const summary = document.createElement("summary");
    bindUi(parent,summary,"text",()=>{summary.textContent=ui(parent,"说明");});
    details.append(summary);
    const hint=appendText(details,"","plot-control-hint");const message=controlHint;bindUi(parent,hint,"text",()=>{hint.textContent=message();});
    parent.append(details);
  }

  if (renderedCurves.some(({ curve }) => curve.legend !== false)) {
    const legend = document.createElement("div");
    legend.className = "plot-legend";
    for (const { curve, series } of renderedCurves) {
      // A curve that asks for none has no legend item (decision 0031: a line graph's pieces).
      if (curve.legend === false) continue;
      const displayText = curveLegendText({ label: text(curve.label), expression: curve.expression }, variables);
      appendText(
        legend,
        displayText,
        `plot-legend-item plot-series-${series}`,
      );
    }
    parent.append(legend);
  }
}

export interface GeometryViewport {
  xRange: PlotRange;
  yRange: PlotRange;
  scale: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  mapX(value: number): number;
  mapY(value: number): number;
}

export function geometryViewport(axes: Record<string, any>, width = 300, height = 210): GeometryViewport {
  const xRange = plotRange(axes?.x, { min: -1.25, max: 1.25 });
  const yRange = plotRange(axes?.y, { min: -1.25, max: 1.25 });
  const frame = plotFrame(width, height, xRange, yRange, true);
  const frameWidth = frame.right - frame.left;
  const frameHeight = frame.bottom - frame.top;
  const scale = Math.min(frameWidth / (xRange.max - xRange.min), frameHeight / (yRange.max - yRange.min));
  const renderedWidth = (xRange.max - xRange.min) * scale;
  const renderedHeight = (yRange.max - yRange.min) * scale;
  const left = frame.left + (frameWidth - renderedWidth) / 2;
  const top = frame.top + (frameHeight - renderedHeight) / 2;
  return {
    xRange,
    yRange,
    scale,
    left,
    right: left + renderedWidth,
    top,
    bottom: top + renderedHeight,
    mapX: (value: number) => left + (value - xRange.min) * scale,
    mapY: (value: number) => top + (yRange.max - value) * scale,
  };
}

export function geometryArcPath(
  viewport: GeometryViewport,
  center: { x: number; y: number },
  radius: number,
  startAngle: number,
  endAngle: number,
): string {
  const delta = endAngle - startAngle;
  const startX = viewport.mapX(center.x + Math.cos(startAngle) * radius);
  const startY = viewport.mapY(center.y + Math.sin(startAngle) * radius);
  const endX = viewport.mapX(center.x + Math.cos(endAngle) * radius);
  const endY = viewport.mapY(center.y + Math.sin(endAngle) * radius);
  const largeArc = Math.abs(delta) > Math.PI ? 1 : 0;
  const sweep = delta >= 0 ? 0 : 1;
  const renderedRadius = radius * viewport.scale;
  return `M ${startX} ${startY} A ${renderedRadius} ${renderedRadius} 0 ${largeArc} ${sweep} ${endX} ${endY}`;
}

/** Decision 0030: one rule for every number the player computes on a figure. */
export function formatGeometryLength(value: number): string {
  const rounded = Number(value.toFixed(2));
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

/** A point's coordinates as the player writes them, to one decimal place, with a true minus sign: (−1, 1), (0.7, 1.3). */
export function formatGeometryCoordinates(x: number, y: number): string {
  // A true minus sign (U+2212), as decision 0030 amendment 1 writes A′(−1, 1).
  const one = (value: number) => { const rounded = Number(value.toFixed(1)); return String(Object.is(rounded, -0) ? 0 : rounded).replace("-", "\u2212"); };
  return `(${one(x)}, ${one(y)})`;
}

/** A coordinate at its longest as written: its whole part and one decimal place. */
const coordinateRoom = (value: number): string => { const rounded = Number(value.toFixed(1)); return `${rounded < 0 ? "\u2212" : ""}${Math.abs(rounded).toFixed(1)}`; };

/** An angle's size in degrees, to one decimal place (37.5°); the square mark is drawn from this rounded value. */
export function roundedAngleDegrees(radians: number): number {
  return Number((Math.abs(radians) * 180 / Math.PI).toFixed(1));
}

function measureLabel(label: unknown, measure: string): string {
  return label === undefined || label === "" ? measure : `${text(label)} = ${measure}`;
}

/** Where a segment is drawn: as written, or run on to the frame's edge as a ray (past `to`) or a line (both ways). */
export function extendedSegmentEnds(
  from: { x: number; y: number },
  to: { x: number; y: number },
  extend: unknown,
  viewport: Pick<GeometryViewport, "xRange" | "yRange">,
): { start: { x: number; y: number }; end: { x: number; y: number } } {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if ((extend !== "ray" && extend !== "line") || !(length > 0)) return { start: from, end: to };
  // Far enough to leave the frame from any point inside it.
  const reach = 2 * ((viewport.xRange.max - viewport.xRange.min) + (viewport.yRange.max - viewport.yRange.min))
    + Math.hypot(from.x, from.y);
  const dx = (to.x - from.x) / length;
  const dy = (to.y - from.y) / length;
  return {
    start: extend === "line" ? { x: from.x - dx * reach, y: from.y - dy * reach } : from,
    end: { x: from.x + dx * reach, y: from.y + dy * reach },
  };
}

/** The smaller angle at `at` from the ray to `from` to the ray to `to` (radians, signed counter-clockwise). */
export function angleMarkSweep(
  at: { x: number; y: number },
  from: { x: number; y: number },
  to: { x: number; y: number },
): { start: number; sweep: number } | undefined {
  if (Math.hypot(from.x - at.x, from.y - at.y) === 0 || Math.hypot(to.x - at.x, to.y - at.y) === 0) return undefined;
  const start = Math.atan2(from.y - at.y, from.x - at.x);
  let sweep = Math.atan2(to.y - at.y, to.x - at.x) - start;
  while (sweep > Math.PI) sweep -= 2 * Math.PI;
  while (sweep <= -Math.PI) sweep += 2 * Math.PI;
  return { start, sweep };
}

const ANGLE_MARK_PX = 20;

/** Where a label is written: the start, middle or end of its text (as SVG's text-anchor) on its baseline. */
export interface GeometryLabelSpot { x: number; y: number; anchor: "start" | "middle" | "end" }
export interface GeometryLabelBox { left: number; right: number; top: number; bottom: number }

/** A label's width as drawn (10 px, semibold), estimated: the picture is not in the document yet, so it cannot be measured. */
export function geometryLabelWidth(value: string): number {
  let width = 0;
  for (const character of value) {
    // Fitted to the widths a browser draws (2,317 labels of recorded lessons), rounded up a little.
    width += character.codePointAt(0)! > 0x2e80 ? 10
      : /\s/u.test(character) ? 2.6
      : /[.,:;'′’!|ijl]/u.test(character) ? 3.1
      : /[()[\]°]/u.test(character) ? 4.8
      : /[mwMW@%]/u.test(character) ? 9.8
      : /[=+−<>?∠△\u0370-\u03ff-]/u.test(character) ? 7
      : /[A-Z0-9]/u.test(character) ? 6.5
      : 6;
  }
  return width;
}

export function geometryLabelBox(value: string, spot: GeometryLabelSpot): GeometryLabelBox {
  const width = geometryLabelWidth(value);
  const left = spot.anchor === "end" ? spot.x - width : spot.anchor === "middle" ? spot.x - width / 2 : spot.x;
  return { left, right: left + width, top: spot.y - 9, bottom: spot.y + 2 };
}

const geometryBoxesOverlap = (a: GeometryLabelBox, b: GeometryLabelBox): boolean =>
  Math.min(a.right, b.right) - Math.max(a.left, b.left) > .5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > .5;

/** Whether the stretch from (x1, y1) to (x2, y2) passes through the box. */
/** The part of a line inside a box (Liang-Barsky), or undefined when none of it is. */
function clipGeometryLine(line: readonly [number, number, number, number], box: GeometryLabelBox): [number, number, number, number] | undefined {
  const [x1, y1, x2, y2] = line;
  const dx = x2 - x1, dy = y2 - y1;
  let enter = 0, leave = 1;
  for (const [step, room] of [[-dx, x1 - box.left], [dx, box.right - x1], [-dy, y1 - box.top], [dy, box.bottom - y1]] as const) {
    if (step === 0) { if (room < 0) return undefined; continue; }
    const at = room / step;
    if (step < 0) enter = Math.max(enter, at); else leave = Math.min(leave, at);
    if (enter > leave) return undefined;
  }
  return [x1 + enter * dx, y1 + enter * dy, x1 + leave * dx, y1 + leave * dy];
}

function lineCrossesGeometryBox(line: GeometryLabelLine, box: GeometryLabelBox): boolean {
  const [x1, y1, x2, y2] = line;
  let enter = 0, leave = 1;
  for (const [delta, low, high] of [[x2 - x1, box.left - x1, box.right - x1], [y2 - y1, box.top - y1, box.bottom - y1]] as const) {
    if (delta === 0) { if (low > 0 || high < 0) return false; continue; }
    const a = low / delta, b = high / delta;
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
    if (enter > leave) return false;
  }
  return true;
}

/** A drawn line a label keeps off, in pixels: x1, y1, x2, y2, and for a chord of a curve, that curve's number. */
export type GeometryLabelLine = readonly [number, number, number, number, number?];

/**
 * How many of the lines run through a label's box. A line counts when it passes within 2 px of the text: a label
 * resting on a line reads as struck through. The chords of one curve count as one line.
 */
function geometryLinesThrough(lines: ReadonlyArray<GeometryLabelLine>, box: GeometryLabelBox): number {
  const near = { left: box.left - 2, right: box.right + 2, top: box.top - 2, bottom: box.bottom + 2 };
  const crossing = lines.filter((line) => lineCrossesGeometryBox(line, near));
  return crossing.filter((line) => line[4] === undefined).length + new Set(crossing.flatMap((line) => (line[4] === undefined ? [] : [line[4]]))).size;
}

/**
 * Which of a label's spots it is written at. The first is its usual one, and it keeps that whenever the label covers
 * nothing there and is not cut off by the picture's edge. Otherwise it takes a spot inside the picture that covers the fewest labels and points already drawn;
 * among equals, the one fewest lines run through, then the earliest. `previous` is the spot it had when the figure was
 * last drawn. `clearOfLines` (an angle's name or size, which sits between the angle's arms) also counts a line through
 * the label as a reason to leave a spot. A line's fifth number, when it has one, names the curve it is a chord of (a
 * circle's or an arc's outline): the chords of one curve count as one line.
 *
 * "Covers" is judged on estimated boxes, a little wider than the text and with room for a number's decimal places, so
 * a label within a few pixels of another may move although the two did not touch as drawn.
 */
export function chooseGeometryLabelSpot(
  value: string,
  spots: readonly GeometryLabelSpot[],
  taken: readonly GeometryLabelBox[],
  frame: { width: number; height: number },
  lines: ReadonlyArray<GeometryLabelLine> = [],
  previous?: number,
  clearOfLines = false,
): number {
  const boxes = spots.map((spot) => geometryLabelBox(value, spot));
  const covered = boxes.map((box) => taken.filter((other) => geometryBoxesOverlap(box, other)).length);
  const outsideAt = (box: GeometryLabelBox) => box.left < 0 || box.top < 0 || box.right > frame.width || box.bottom > frame.height;
  const crossedAt = (box: GeometryLabelBox) => geometryLinesThrough(lines, box);
  const free = (index: number) => covered[index] === 0 && (!clearOfLines || crossedAt(boxes[index]!) === 0);
  // A label that moved stays where it moved to while that spot is free: it does not hop back and forth as a slider moves.
  if (previous !== undefined && previous > 0 && previous < spots.length && free(previous) && !outsideAt(boxes[previous]!)) return previous;
  // The usual spot, unless the label would be cut off there and another spot is inside the picture.
  if (free(0) && (!outsideAt(boxes[0]!) || boxes.every(outsideAt))) return 0;
  // Spots inside the picture first (outside it the label is cut off), then the fewest covered, then the fewest lines.
  let best = 0, bestCost = [Infinity, Infinity, Infinity];
  boxes.forEach((box, index) => {
    const cost = [outsideAt(box) ? 1 : 0, covered[index]!, crossedAt(box)];
    const differs = cost.findIndex((value, at) => value !== bestCost[at]);
    if (differs >= 0 && cost[differs]! < bestCost[differs]!) { best = index; bestCost = cost; }
  });
  return best;
}

/**
 * The lines as drawn: each cut to the plot (everything in a figure is clipped to it), without those of which nothing
 * is inside. A chord keeps its curve's number.
 */
export function geometryDrawnLines(lines: ReadonlyArray<GeometryLabelLine>, plot: GeometryLabelBox): GeometryLabelLine[] {
  return lines.flatMap((line): GeometryLabelLine[] => {
    const inside = clipGeometryLine([line[0], line[1], line[2], line[3]], plot);
    return inside ? [line[4] === undefined ? inside : [...inside, line[4]]] : [];
  });
}

/**
 * Where a point's name goes when one of `keptOff` (the axes, the right-angle squares) runs through it at `placed`, the
 * spot it was given among the other labels. It moves only to a spot inside the picture that covers nothing in
 * `others` (every other label and point drawn, whichever was drawn first) and that none of `keptOff` runs through;
 * among those, the one fewest of `lines` run through, then the earliest, and only when fewer run through it than at
 * `placed`. With no such spot it stays at `placed`. So no other label changes place for it, it never moves onto one,
 * and no more lines run through it than before.
 *
 * `room` is the name at its longest (its coordinates with all their decimal places): a new spot is chosen for that.
 * `previous` is the spot it last moved to: it stays there while the name as written now (`shown`) is clear there, so
 * it does not change spots each time the room it keeps, but does not fill, reaches a tick number.
 */
export function moveGeometryLabelOffLines(
  room: string,
  shown: string,
  spots: readonly GeometryLabelSpot[],
  placed: number,
  others: readonly GeometryLabelBox[],
  frame: { width: number; height: number },
  keptOff: ReadonlyArray<GeometryLabelLine>,
  lines: ReadonlyArray<GeometryLabelLine> = [],
  previous?: number,
): number {
  const clearAt = (value: string, index: number) => {
    const box = geometryLabelBox(value, spots[index]!);
    return box.left >= 0 && box.top >= 0 && box.right <= frame.width && box.bottom <= frame.height
      && !others.some((other) => geometryBoxesOverlap(box, other)) && geometryLinesThrough(keptOff, box) === 0;
  };
  if (previous !== undefined && previous !== placed && previous >= 0 && previous < spots.length && clearAt(shown, previous)) return previous;
  if (!spots[placed] || geometryLinesThrough(keptOff, geometryLabelBox(room, spots[placed]!)) === 0) return placed;
  // Only for a spot fewer lines run through than here: an axis is not left for a side of the figure.
  const counted = [...new Set([...lines, ...keptOff])];
  let best = placed, fewest = geometryLinesThrough(counted, geometryLabelBox(room, spots[placed]!));
  spots.forEach((spot, index) => {
    if (index === placed || !clearAt(room, index)) return;
    const through = geometryLinesThrough(counted, geometryLabelBox(room, spot));
    if (through < fewest) { best = index; fewest = through; }
  });
  return best;
}

/**
 * Writes a label at the spot chosen for it, and returns it. `room` is the label at its longest (a size or a length
 * with all its decimal places): the spot is chosen for that, so a label does not change spots each time the number in it
 * gains or loses a decimal place as a slider moves.
 */
type GeometryLabelWriter = (key: string, value: unknown, spots: readonly GeometryLabelSpot[], room?: string, clearOfLines?: boolean) => SVGTextElement;

function drawAngleMark(
  svg: SVGSVGElement,
  viewport: GeometryViewport,
  node: Record<string, any>,
  mark: Record<string, any>,
  at: { x: number; y: number },
  from: { x: number; y: number },
  to: { x: number; y: number },
  clipId: string,
  writeLabel: GeometryLabelWriter,
): GeometryLabelLine[] {
  const angle = angleMarkSweep(at, from, to);
  if (!angle) return [];
  const degrees = roundedAngleDegrees(angle.sweep);
  const radius = ANGLE_MARK_PX / viewport.scale;
  let element: SVGElement;
  // A right angle's square, as its two drawn sides in pixels: a point's name keeps off them.
  let square: GeometryLabelLine[] = [];
  if (degrees === 90) {
    // A right angle is a square, drawn only when the angle is 90° as shown.
    const side = radius * .62;
    const u = { x: Math.cos(angle.start), y: Math.sin(angle.start) };
    const v = { x: Math.cos(angle.start + angle.sweep), y: Math.sin(angle.start + angle.sweep) };
    const place = (a: number, b: number) => [viewport.mapX(at.x + (u.x * a + v.x * b) * side), viewport.mapY(at.y + (u.y * a + v.y * b) * side)] as const;
    const corner = (a: number, b: number) => place(a, b).join(",");
    element = document.createElementNS(SVG_NS, "polyline");
    element.setAttribute("points", [corner(1, 0), corner(1, 1), corner(0, 1)].join(" "));
    square = [[...place(1, 0), ...place(1, 1)], [...place(1, 1), ...place(0, 1)]];
    element.classList.add("geometry-angle-mark", "geometry-angle-square");
  } else {
    element = document.createElementNS(SVG_NS, "path");
    element.setAttribute("d", geometryArcPath(viewport, at, radius, angle.start, angle.start + angle.sweep));
    element.classList.add("geometry-angle-mark");
  }
  element.setAttribute("clip-path", `url(#${clipId})`);
  element.dataset.id = text(mark.id);
  element.dataset.degrees = String(degrees);
  applyEmphasisClass(element, latestEmphasis(node, text(mark.id)));
  svg.append(element);
  const shown = mark.show === "size" ? measureLabel(mark.label, `${degrees}°`) : mark.label;
  if (!shown) return square;
  const room = mark.show === "size" ? measureLabel(mark.label, `${degrees.toFixed(1)}°`) : text(shown);
  const middle = angle.start + angle.sweep / 2;
  // On the angle's bisector, just past the mark. A long label there would reach back over the corner, so the other
  // spots stand clear of the mark by the label's own size, then further out.
  const labelRadius = radius + 12 / viewport.scale;
  const cornerX = viewport.mapX(at.x), cornerY = viewport.mapY(at.y);
  const halfWidth = geometryLabelWidth(room) / 2;
  // Centred `further` px clear of the mark, in the direction `turn` (radians) off the bisector.
  const clearOf = (turn: number, further: number): GeometryLabelSpot => {
    const ux = Math.cos(middle + turn), uy = -Math.sin(middle + turn);
    const reach = ANGLE_MARK_PX + 4 + Math.abs(ux) * halfWidth + Math.abs(uy) * 5.5 + further;
    return { x: cornerX + ux * reach, y: cornerY + uy * reach + 3.5, anchor: "middle" };
  };
  // Just outside each arm.
  const beside = Math.abs(angle.sweep) / 2 + .45;
  const label = writeLabel(`angle:${text(mark.id)}`, shown, [
    { x: viewport.mapX(at.x + Math.cos(middle) * labelRadius), y: viewport.mapY(at.y + Math.sin(middle) * labelRadius) + 3, anchor: "middle" },
    clearOf(0, 0), clearOf(0, 10), clearOf(0, 20), clearOf(0, 32),
    clearOf(beside, 0), clearOf(-beside, 0), clearOf(beside, 14), clearOf(-beside, 14),
  ], room, true);
  if (mark.show === "size") { label.classList.add("geometry-measure"); label.dataset.measure = "angle"; label.dataset.for = text(mark.id); }
  return square;
}

function appendGeometryLabelElement(svg: SVGSVGElement, value: unknown, x: number, y: number, anchor = "start"): SVGTextElement {
  const label = document.createElementNS(SVG_NS, "text");
  label.setAttribute("x", String(x));
  label.setAttribute("y", String(y));
  label.setAttribute("text-anchor", anchor);
  label.classList.add("geometry-label");
  label.textContent = text(value);
  svg.append(label);
  return label;
}

function drawGeometry(parent: HTMLElement, node: Record<string, any>, width = 404, height = 280, labelSpots?: Map<string, number>): void {
  const content = node.content ?? {};
  const viewport = geometryViewport(content.axes ?? {}, width, height);
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.classList.add("geometry-preview");
  const clipId = `geometry-clip-${++geometryClipSequence}`;
  const defs = document.createElementNS(SVG_NS, "defs");
  const clip = document.createElementNS(SVG_NS, "clipPath");
  clip.setAttribute("id", clipId);
  const clipRect = document.createElementNS(SVG_NS, "rect");
  for (const [key, value] of Object.entries({
    x: viewport.left,
    y: viewport.top,
    width: viewport.right - viewport.left,
    height: viewport.bottom - viewport.top,
  })) clipRect.setAttribute(key, String(value));
  clip.append(clipRect);
  defs.append(clip);
  svg.append(defs);

  // Every label and point drawn so far, as boxes, and every line: a label whose usual spot would cover one of them is
  // written at another of its spots (chooseGeometryLabelSpot).
  const taken: GeometryLabelBox[] = [];
  const lines: GeometryLabelLine[] = [];
  // What a point's name also keeps off: the axes and the right-angle squares, as drawn. A point is where its figure's
  // lines meet, so its name stands beside those; an axis or a square through the name is not one of them (after paid
  // run 6: the y-axis ran through a mirrored point's coordinates, and a corner's name hid its square).
  const offPointNames: GeometryLabelLine[] = [];
  // A part with no id has no spot to remember: its key would be shared with every other such part.
  const rememberedFor = (key: string) => (key === "" || key.endsWith(":") ? undefined : labelSpots);
  const placeLabel = (key: string, value: unknown, spots: readonly GeometryLabelSpot[], room?: string, clearOfLines?: boolean) => {
    const shown = text(value);
    const remembered = rememberedFor(key);
    const index = chooseGeometryLabelSpot(room ?? shown, spots, taken, { width, height }, lines, remembered?.get(key), clearOfLines);
    if (index > 0) remembered?.set(key, index); else remembered?.delete(key);
    const spot = spots[index]!;
    const takenAt = taken.push(geometryLabelBox(room ?? shown, spot)) - 1;
    const label = appendGeometryLabelElement(svg, shown, spot.x, spot.y, spot.anchor);
    if (index > 0) label.dataset.spot = String(index);
    return { label, key, spots, shown, room: room ?? shown, index, takenAt };
  };
  const writeLabel: GeometryLabelWriter = (key, value, spots, room, clearOfLines) => placeLabel(key, value, spots, room, clearOfLines).label;
  // The points' names as written, for their second step (below, after the last of them).
  const pointNames: Array<ReturnType<typeof placeLabel>> = [];
  // A regular polygon's sides: counted in that second step only, so the first step is as it was.
  const regularSides: GeometryLabelLine[] = [];
  const appendGeometryLabel = (_svg: SVGSVGElement, value: unknown, x: number, y: number, anchor: GeometryLabelSpot["anchor"] = "start"): void => {
    writeLabel("", value, [{ x, y, anchor }]);
  };

  const points = new Map<string, Record<string, any>>();
  for (const point of Array.isArray(content.points) ? content.points : []) {
    const x = Number(point.x);
    const y = Number(point.y);
    // A crossing with no place (two lines turned parallel, decision 0030 amendment 2) takes its parts with it. Any other
    // point a binding leaves undefined hides only its dot, as before (review of #140: older lessons draw unchanged).
    if (point.binding_undefined === true && point.crossing !== undefined) continue;
    if (point.id && Number.isFinite(x) && Number.isFinite(y)) points.set(text(point.id), { ...point, x, y });
  }
  for (const point of points.values()) {
    if (point.visible === false || point.binding_undefined === true || point.appears_hidden === true) continue;
    const x = viewport.mapX(point.x), y = viewport.mapY(point.y);
    // Only the part of the dot inside the frame is drawn: a point outside it is in no label's way.
    const dot = { left: Math.max(x - 5.4, viewport.left), right: Math.min(x + 5.4, viewport.right), top: Math.max(y - 5.4, viewport.top), bottom: Math.min(y + 5.4, viewport.bottom) };
    if (dot.right > dot.left && dot.bottom > dot.top) taken.push(dot);
  }
  for (const segment of Array.isArray(content.segments) ? content.segments : []) {
    const from = points.get(text(segment.from)), to = points.get(text(segment.to));
    if (segment.appears_hidden === true || !from || !to) continue;
    const ends = extendedSegmentEnds(from as { x: number; y: number }, to as { x: number; y: number }, segment.extend, viewport);
    lines.push([viewport.mapX(ends.start.x), viewport.mapY(ends.start.y), viewport.mapX(ends.end.x), viewport.mapY(ends.end.y)]);
  }
  for (const polygon of Array.isArray(content.polygons) ? content.polygons : []) {
    const corners = Array.isArray(polygon.points) ? polygon.points.map((point: unknown) => points.get(text(point))) : [];
    if (polygon.appears_hidden === true || corners.length < 3 || corners.some((corner: unknown) => !corner)) continue;
    corners.forEach((corner: any, index: number) => {
      const next = corners[(index + 1) % corners.length];
      lines.push([viewport.mapX(corner.x), viewport.mapY(corner.y), viewport.mapX(next.x), viewport.mapY(next.y)]);
    });
  }
  // A circle's or an arc's outline is a line too, as short chords of one curve: a size written across a circle reads
  // as struck through just as on a segment (after paid run 5: the angle sizes moved off the segments onto the circle).
  // Only what is drawn counts: the part inside the plot (the outline is clipped to it), and no arc of no length.
  const plot = { left: viewport.left, right: viewport.right, top: viewport.top, bottom: viewport.bottom };
  const drawnLine = (x1: number, y1: number, x2: number, y2: number, curve?: number) => {
    const inside = clipGeometryLine([x1, y1, x2, y2], plot);
    if (inside) lines.push(curve === undefined ? inside : [...inside, curve]);
  };
  let curves = 0;
  const outline = (center: { x: number; y: number }, radius: number, start: number, end: number) => {
    // As the arc's path is drawn: from start towards end, at most once round.
    const sweep = Math.max(-2 * Math.PI, Math.min(2 * Math.PI, end - start));
    if (Math.abs(sweep) < 1e-9) return;
    const curve = curves += 1;
    // Chords short enough to stay within half a pixel of the outline, whatever the radius (at most 2,048 a turn).
    const pixels = radius * viewport.scale;
    const step = Math.max(Math.PI / 1024, Math.min(Math.PI / 12, 2 * Math.acos(Math.max(0, 1 - .5 / pixels))));
    const chords = Math.max(2, Math.ceil(Math.abs(sweep) / step));
    const at = (index: number) => { const angle = start + sweep * index / chords; return [viewport.mapX(center.x + Math.cos(angle) * radius), viewport.mapY(center.y + Math.sin(angle) * radius)] as const; };
    for (let index = 0, from = at(0); index < chords; index += 1) { const to = at(index + 1); drawnLine(from[0], from[1], to[0], to[1], curve); from = to; }
  };
  for (const circle of Array.isArray(content.circles) ? content.circles : []) {
    if (circle.appears_hidden === true) continue;
    const center = points.get(text(circle.center)), radius = Number(circle.radius);
    if (!center || !Number.isFinite(radius) || radius <= 0) continue;
    outline(center as { x: number; y: number }, radius, 0, 2 * Math.PI);
  }
  for (const arc of Array.isArray(content.arcs) ? content.arcs : []) {
    if (arc.appears_hidden === true || (arc.binding_undefined === true && arc.through !== undefined)) continue;
    const center = points.get(text(arc.center)), radius = Number(arc.radius), start = Number(arc.start_angle), end = Number(arc.end_angle);
    if (!center || ![radius, start, end].every(Number.isFinite) || radius <= 0) continue;
    outline(center as { x: number; y: number }, radius, start, end);
    // A filled sector also draws its two radii.
    if (arc.filled) for (const angle of [start, end]) {
      drawnLine(viewport.mapX(center.x), viewport.mapY(center.y), viewport.mapX(center.x + Math.cos(angle) * radius), viewport.mapY(center.y + Math.sin(angle) * radius));
    }
  }

  const previousTickSteps = geometryTickSteps.get(parent);
  const xTicks = planAxisTicks(viewport.xRange, viewport.right - viewport.left, {
    minMajorPixelSpacing: 42,
    previousStep: previousTickSteps?.x,
  });
  const yTicks = planAxisTicks(viewport.yRange, viewport.bottom - viewport.top, {
    minMajorPixelSpacing: 34,
    previousStep: previousTickSteps?.y,
  });
  geometryTickSteps.set(parent, { x: xTicks.step, y: yTicks.step });
  // Decision 0030: "grid" draws the grid lines only (no numbers, no axes); "plain" draws no frame at all.
  const frame = content.frame === "grid" || content.frame === "plain" ? content.frame : "coordinates";
  if (frame !== "plain") {
  for (const value of xTicks.minor) {
    const x = viewport.mapX(value);
    appendPlotLine(svg, "geometry-grid geometry-grid-minor", x, viewport.top, x, viewport.bottom);
  }
  for (const value of yTicks.minor) {
    const y = viewport.mapY(value);
    appendPlotLine(svg, "geometry-grid geometry-grid-minor", viewport.left, y, viewport.right, y);
  }
  for (const value of xTicks.major) {
    const x = viewport.mapX(value);
    appendPlotLine(svg, "geometry-grid", x, viewport.top, x, viewport.bottom);
    if (frame === "coordinates") appendGeometryLabel(svg, xTicks.format(value), x, height - 4, "middle");
  }
  for (const value of yTicks.major) {
    const y = viewport.mapY(value);
    appendPlotLine(svg, "geometry-grid", viewport.left, y, viewport.right, y);
    if (frame === "coordinates") appendGeometryLabel(svg, yTicks.format(value), viewport.left - 5, y + 3, "end");
  }
  }
  if (frame === "coordinates") {
  const zeroY = zeroAxisPosition(viewport.yRange, viewport.mapY);
  const zeroX = zeroAxisPosition(viewport.xRange, viewport.mapX);
  for (const axis of [
    ...(zeroY === undefined ? [] : [[viewport.left, zeroY, viewport.right, zeroY] as const]),
    ...(zeroX === undefined ? [] : [[zeroX, viewport.top, zeroX, viewport.bottom] as const]),
  ]) { appendPlotLine(svg, "geometry-axis", ...axis); lines.push(axis); offPointNames.push(axis); }
  const xAxisY = zeroY ?? viewport.bottom;
  const yAxisX = zeroX ?? viewport.left;
  // An axis's name sits at its far end: above the x-axis, right of the y-axis. When a point is there: on the axis's
  // other side, then further from the axis (x) or further down it (y).
  writeLabel("axis:x", content.axes?.x?.label ?? "x", [{ x: viewport.right - 2, y: xAxisY - 5, anchor: "end" }, { x: viewport.right - 2, y: xAxisY + 13, anchor: "end" },
    { x: viewport.right - 2, y: xAxisY - 19, anchor: "end" }, { x: viewport.right - 2, y: xAxisY + 27, anchor: "end" }]);
  writeLabel("axis:y", content.axes?.y?.label ?? "y", [{ x: yAxisX + 5, y: viewport.top + 10, anchor: "start" }, { x: yAxisX - 5, y: viewport.top + 10, anchor: "end" },
    { x: yAxisX + 5, y: viewport.top + 24, anchor: "start" }, { x: yAxisX + 5, y: viewport.top + 38, anchor: "start" }]);
  }

  let externalLabelIndex = 0;
  for (const polygon of Array.isArray(content.polygons) ? content.polygons : []) {
    if (polygon.appears_hidden === true) continue;
    const vertices = Array.isArray(polygon.points)
      ? polygon.points.map((point: unknown) => points.get(text(point))).filter(Boolean)
      : [];
    if (vertices.length < 3 || vertices.length !== polygon.points.length) continue;
    const element = document.createElementNS(SVG_NS, "polygon");
    element.setAttribute("points", vertices.map((point: any) => (
      `${viewport.mapX(point.x)},${viewport.mapY(point.y)}`
    )).join(" "));
    element.classList.add("geometry-polygon", `geometry-polygon-${text(polygon.tone || "primary")}`);
    element.setAttribute("clip-path", `url(#${clipId})`);
    element.dataset.id = text(polygon.id);
    applyEmphasisClass(element, latestEmphasis(node, text(polygon.id)));
    svg.append(element);
    if (polygon.label) {
      const centroid = vertices.reduce((sum: { x: number; y: number }, point: any) => ({
        x: sum.x + point.x / vertices.length,
        y: sum.y + point.y / vertices.length,
      }), { x: 0, y: 0 });
      const rendered: Array<{ x: number; y: number }> = vertices.map((point: any) => ({
        x: viewport.mapX(point.x),
        y: viewport.mapY(point.y),
      }));
      const polygonWidth = Math.max(...rendered.map((point) => point.x)) - Math.min(...rendered.map((point) => point.x));
      const polygonHeight = Math.max(...rendered.map((point) => point.y)) - Math.min(...rendered.map((point) => point.y));
      const estimatedLabelWidth = [...text(polygon.label)].reduce((sum, character) =>
        sum + (/[^\u0000-\u00ff]/u.test(character) ? 10 : 6), 0);
      const centerX = viewport.mapX(centroid.x);
      const centerY = viewport.mapY(centroid.y);
      if (polygonWidth >= estimatedLabelWidth + 10 && polygonHeight >= 18) {
        writeLabel(`polygon:${text(polygon.id)}`, polygon.label, [0, 13, -13, 26, -26].map((down): GeometryLabelSpot => ({ x: centerX, y: centerY + down, anchor: "middle" })));
      } else {
        const labelX = viewport.right - 4;
        const labelY = viewport.top + 18 + externalLabelIndex * 17;
        const leader = appendPlotLine(svg, "geometry-label-leader", centerX, centerY, labelX - estimatedLabelWidth - 5, labelY - 3);
        leader.setAttribute("pointer-events", "none");
        appendGeometryLabel(svg, polygon.label, labelX, labelY, "end");
        externalLabelIndex += 1;
      }
    }
  }

  const measurements: Array<{ label: string; tone: string; sides: number; perimeter: number; ratio: number }> = [];
  for (const polygon of Array.isArray(content.regular_polygons) ? content.regular_polygons : []) {
    const center = points.get(text(polygon.center));
    if (!center) continue;
    const shape = regularPolygonGeometry(center as { x: number; y: number }, Number(polygon.radius), Number(polygon.sides), polygon.relation, Number(polygon.rotation ?? 0));
    const element = document.createElementNS(SVG_NS, "polygon");
    element.setAttribute("points", shape.vertices.map(point => `${viewport.mapX(point.x)},${viewport.mapY(point.y)}`).join(" "));
    shape.vertices.forEach((point, index) => {
      const next = shape.vertices[(index + 1) % shape.vertices.length]!;
      regularSides.push([viewport.mapX(point.x), viewport.mapY(point.y), viewport.mapX(next.x), viewport.mapY(next.y)]);
    });
    element.classList.add("geometry-polygon", "geometry-regular-polygon", `geometry-polygon-${text(polygon.tone || "primary")}`);
    element.setAttribute("clip-path", `url(#${clipId})`);
    bindUi(parent,element,"aria",()=>{element.setAttribute("aria-label",ui(parent,"{label}，{sides} 边",{label:polygon.label||polygon.relation,sides:shape.sides}));});
    element.dataset.id = text(polygon.id);
    element.dataset.sides = String(shape.sides);
    element.dataset.relation = polygon.relation;
    applyEmphasisClass(element, latestEmphasis(node, text(polygon.id)));
    svg.append(element);
    if (polygon.show_measurements) measurements.push({ label: polygon.label || polygon.relation, tone: polygon.tone || "primary", sides: shape.sides, perimeter: shape.perimeter, ratio: shape.perimeterOverDiameter });
  }
  for (const circle of Array.isArray(content.circles) ? content.circles : []) {
    if (circle.appears_hidden === true) continue;
    const center = points.get(text(circle.center));
    const radius = Number(circle.radius);
    if (!center || !Number.isFinite(radius) || radius < 0) continue;
    if (radius === 0) {
      if (circle.label) appendGeometryLabel(svg, circle.label, viewport.mapX(center.x) - 4, viewport.mapY(center.y) - 8, "end");
      continue;
    }
    const element = document.createElementNS(SVG_NS, "circle");
    element.setAttribute("cx", String(viewport.mapX(center.x)));
    element.setAttribute("cy", String(viewport.mapY(center.y)));
    element.setAttribute("r", String(radius * viewport.scale));
    element.setAttribute("clip-path", `url(#${clipId})`);
    element.classList.add("geometry-circle");
    element.dataset.id = text(circle.id);
    applyEmphasisClass(element, latestEmphasis(node, text(circle.id)));
    svg.append(element);
    if (circle.label) {
      // Inside the circle at its right, above the centre line; then below that line, at the top, at the bottom, at the left.
      const cx = viewport.mapX(center.x), cy = viewport.mapY(center.y), reach = radius * viewport.scale;
      writeLabel(`circle:${text(circle.id)}`, circle.label, [
        { x: viewport.mapX(center.x + radius) - 4, y: cy - 8, anchor: "end" },
        { x: cx + reach - 4, y: cy + 16, anchor: "end" },
        { x: cx, y: cy - reach + 14, anchor: "middle" },
        { x: cx, y: cy + reach - 6, anchor: "middle" },
        { x: cx - reach + 4, y: cy - 8, anchor: "start" },
        { x: cx - reach + 4, y: cy + 16, anchor: "start" },
      ]);
    }
  }

  for (const segment of Array.isArray(content.segments) ? content.segments : []) {
    if (segment.appears_hidden === true) continue;
    const from = points.get(text(segment.from));
    const to = points.get(text(segment.to));
    if (!from || !to) continue;
    // Decision 0030: a ray runs on past `to`, a line past both ends, to the frame's edge (the clip cuts them there).
    const ends = extendedSegmentEnds(from as { x: number; y: number }, to as { x: number; y: number }, segment.extend, viewport);
    const line = appendPlotLine(svg, "geometry-segment", viewport.mapX(ends.start.x), viewport.mapY(ends.start.y), viewport.mapX(ends.end.x), viewport.mapY(ends.end.y));
    line.setAttribute("clip-path", `url(#${clipId})`);
    line.classList.add(`geometry-segment-${text(segment.style || "solid")}`);
    if (segment.extend) line.dataset.extend = text(segment.extend);
    line.dataset.id = text(segment.id);
    applyEmphasisClass(line, latestEmphasis(node, text(segment.id)));
    // Decision 0030: a shown length is the segment's own, computed here from where its ends are now.
    const length = segment.show_length === true ? Math.hypot(to.x - from.x, to.y - from.y) : undefined;
    const segmentLabel = length === undefined ? segment.label : measureLabel(segment.label, `${formatGeometryLength(length)}${content.length_unit ? ` ${text(content.length_unit)}` : ""}`);
    if (segmentLabel) {
      // At the middle, above right; then the middle's other three corners; then the same a third of the way from each end.
      const x1 = viewport.mapX(from.x), y1 = viewport.mapY(from.y), x2 = viewport.mapX(to.x), y2 = viewport.mapY(to.y);
      const around = (share: number): GeometryLabelSpot[] => {
        const x = x1 + (x2 - x1) * share, y = y1 + (y2 - y1) * share;
        return [{ x: x + 5, y: y - 6, anchor: "start" }, { x: x - 5, y: y + 14, anchor: "end" }, { x: x + 5, y: y + 14, anchor: "start" }, { x: x - 5, y: y - 6, anchor: "end" }];
      };
      const labelElement = writeLabel(`segment:${text(segment.id)}`, segmentLabel, [
        { x: (viewport.mapX(from.x) + viewport.mapX(to.x)) / 2 + 5, y: (viewport.mapY(from.y) + viewport.mapY(to.y)) / 2 - 6, anchor: "start" },
        ...around(.5).slice(1), ...around(.3), ...around(.7),
      ], length === undefined ? undefined : measureLabel(segment.label, `${length.toFixed(2)}${content.length_unit ? ` ${text(content.length_unit)}` : ""}`));
      if (length !== undefined) { labelElement.classList.add("geometry-measure"); labelElement.dataset.measure = "length"; labelElement.dataset.for = text(segment.id); }
    }
  }

  for (const mark of Array.isArray(content.angle_marks) ? content.angle_marks : []) {
    if (mark.appears_hidden === true) continue;
    const at = points.get(text(mark.at));
    const from = points.get(text(mark.from));
    const to = points.get(text(mark.to));
    if (!at || !from || !to) continue;
    // Only the part of a square inside the plot is drawn (the mark is clipped to it).
    for (const side of drawAngleMark(svg, viewport, node, mark, at as { x: number; y: number }, from as { x: number; y: number }, to as { x: number; y: number }, clipId, writeLabel)) {
      const inside = clipGeometryLine([side[0], side[1], side[2], side[3]], plot);
      if (inside) offPointNames.push(inside);
    }
  }

  for (const arc of Array.isArray(content.arcs) ? content.arcs : []) {
    if (arc.appears_hidden === true || (arc.binding_undefined === true && arc.through !== undefined)) continue;
    const center = points.get(text(arc.center));
    const radius = Number(arc.radius);
    const startAngle = Number(arc.start_angle);
    const endAngle = Number(arc.end_angle);
    if (!center || ![radius, startAngle, endAngle].every(Number.isFinite) || radius < 0) continue;
    if (radius === 0) {
      if (arc.label) appendGeometryLabel(svg, arc.label, viewport.mapX(center.x), viewport.mapY(center.y) - 8, "middle");
      continue;
    }
    const path = document.createElementNS(SVG_NS, "path");
    const arcPath = geometryArcPath(viewport, { x: center.x, y: center.y }, radius, startAngle, endAngle);
    path.setAttribute("d", arc.filled ? `${arcPath} L ${viewport.mapX(center.x)} ${viewport.mapY(center.y)} Z` : arcPath);
    if (arc.filled) path.classList.add("geometry-sector");
    path.classList.add("geometry-arc");
    path.setAttribute("clip-path", `url(#${clipId})`);
    path.dataset.id = text(arc.id);
    applyEmphasisClass(path, latestEmphasis(node, text(arc.id)));
    svg.append(path);
    if (arc.label) {
      const middle = (startAngle + endAngle) / 2;
      // At the arc's middle, just outside it; then further out.
      const usualX = viewport.mapX(center.x + Math.cos(middle) * (radius + .1)), usualY = viewport.mapY(center.y + Math.sin(middle) * (radius + .1));
      writeLabel(`arc:${text(arc.id)}`, arc.label, [0, 14, 28].map((further): GeometryLabelSpot => ({ x: usualX + Math.cos(middle) * further, y: usualY - Math.sin(middle) * further, anchor: "middle" })));
    }
  }

  const orderedPoints = [...points.values()].sort((left, right) => {
    const leftIsControl = left.interaction?.kind === "angle_control" ? 1 : 0;
    const rightIsControl = right.interaction?.kind === "angle_control" ? 1 : 0;
    return leftIsControl - rightIsControl;
  });
  for (const point of orderedPoints) {
    if (point.visible === false || point.binding_undefined === true || point.appears_hidden === true) continue;
    const x = viewport.mapX(point.x);
    const y = viewport.mapY(point.y);
    const dot = document.createElementNS(SVG_NS, "circle");
    dot.setAttribute("cx", String(x));
    dot.setAttribute("cy", String(y));
    dot.setAttribute("r", "4.5");
    dot.classList.add("geometry-point");
    dot.setAttribute("clip-path", `url(#${clipId})`);
    dot.dataset.id = text(point.id);
    const interaction = point.interaction;
    const interactionCenter = interaction?.kind === "angle_control"
      ? points.get(text(interaction.center))
      : undefined;
    if (interactionCenter && typeof interaction.variable === "string") {
      dot.classList.add("geometry-control-point");
      dot.dataset.ollVariableControl = interaction.variable;
      dot.dataset.angleCenterX = String(viewport.mapX(interactionCenter.x));
      dot.dataset.angleCenterY = String(viewport.mapY(interactionCenter.y));
      bindUi(parent,dot,"aria",()=>{dot.setAttribute("aria-label",ui(parent,"{label}：拖动改变角度",{label:point.label||interaction.variable}));});
    }
    applyEmphasisClass(dot, latestEmphasis(node, text(point.id)));
    svg.append(dot);
    // Decision 0030 amendment 1: a point's coordinates are written by the player from where it is now, so they follow it.
    const pointLabel = point.show_coordinates === true ? `${point.label ? text(point.label) : ""}${formatGeometryCoordinates(point.x, point.y)}` : point.label;
    if (pointLabel) {
      // Above right of the point; then above left, below right, below left, straight above, below, right, left.
      const written = placeLabel(`point:${text(point.id)}`, pointLabel, [
        { x: x + 7, y: y - 7, anchor: "start" }, { x: x - 7, y: y - 7, anchor: "end" },
        { x: x + 7, y: y + 14, anchor: "start" }, { x: x - 7, y: y + 14, anchor: "end" },
        { x, y: y - 10, anchor: "middle" }, { x, y: y + 18, anchor: "middle" },
        { x: x + 9, y: y + 3.5, anchor: "start" }, { x: x - 9, y: y + 3.5, anchor: "end" },
      ], point.show_coordinates === true ? `${point.label ? text(point.label) : ""}(${coordinateRoom(point.x)}, ${coordinateRoom(point.y)})` : undefined);
      pointNames.push(written);
      const labelElement = written.label;
      if (point.show_coordinates === true) { labelElement.classList.add("geometry-measure"); labelElement.dataset.measure = "coordinates"; labelElement.dataset.for = text(point.id); }
    }
  }
  // A point's name that an axis or a right-angle square runs through moves off it, when one of its spots is clear of
  // them and of every label and point in the picture. Every other label is already where it would be without this
  // step, and stays there. The spot it moved to is remembered apart from the spot it was given (`off:…`), and it stays
  // there while it is clear, also once the axis or the square is gone from the spot it was given.
  // The lines counted are the figure's lines as drawn: cut to the plot, with the regular polygons' sides. The axes are
  // in `offPointNames` already.
  const drawnLines = pointNames.length ? geometryDrawnLines([...lines.filter((line) => !offPointNames.includes(line)), ...regularSides], plot) : [];
  for (const name of pointNames) {
    const remembered = rememberedFor(name.key);
    // No part's own key begins with "off:" (they begin with the part's kind), so this cannot be another label's.
    const movedKey = `off:${name.key}`;
    const index = moveGeometryLabelOffLines(name.room, name.shown, name.spots, name.index, taken.filter((_, at) => at !== name.takenAt),
      { width, height }, offPointNames, drawnLines, remembered?.get(movedKey));
    if (index === name.index) { remembered?.delete(movedKey); continue; }
    remembered?.set(movedKey, index);
    const spot = name.spots[index]!;
    taken[name.takenAt] = geometryLabelBox(name.room, spot);
    name.label.setAttribute("x", String(spot.x));
    name.label.setAttribute("y", String(spot.y));
    name.label.setAttribute("text-anchor", spot.anchor);
    if (index > 0) name.label.dataset.spot = String(index); else delete name.label.dataset.spot;
  }
  parent.append(svg);
  if (measurements.length) {
    const legend = document.createElement("div");
    legend.className = "geometry-measurements";
    legend.setAttribute("aria-live", "off");
    for (const measurement of measurements) {
      const row = document.createElement("div");
      row.className = `geometry-measurement geometry-measurement-${measurement.tone}`;
      bindUi(parent,row,"text",()=>{row.textContent=ui(parent,"{label} · {sides} 边 · 周长 {perimeter} · 周长÷直径 {ratio}",{label:measurement.label,sides:measurement.sides,perimeter:measurement.perimeter.toFixed(6),ratio:measurement.ratio.toFixed(9)});});
      legend.append(row);
    }
    parent.append(legend);
  }
  if (content.caption) appendText(parent, text(content.caption), "geometry-caption");
}

function diagramPosition(position: string | undefined, index: number, total: number): { x: number; y: number } {
  const semantic: Record<string, { x: number; y: number }> = {
    top: { x: 150, y: 24 }, top_left: { x: 58, y: 34 }, top_right: { x: 242, y: 34 },
    left: { x: 44, y: 94 }, center: { x: 150, y: 94 }, right: { x: 256, y: 94 },
    bottom_left: { x: 42, y: 164 }, bottom_center: { x: 150, y: 164 }, bottom_right: { x: 258, y: 164 }, bottom: { x: 150, y: 164 },
  };
  if (position && semantic[position]) return semantic[position]!;
  const angle = (Math.PI * 2 * index / Math.max(1, total)) - Math.PI / 2;
  return { x: 150 + Math.cos(angle) * 105, y: 94 + Math.sin(angle) * 68 };
}

function orderedDiagramPath(content: Record<string, any>): string[] | undefined {
  const elements = Array.isArray(content.elements) ? content.elements : [];
  const edges = Array.isArray(content.edges) ? content.edges : [];
  if (elements.length < 2 || elements.length > 8 || edges.length !== elements.length - 1) return undefined;
  if (elements.some((element: Record<string, any>) => text(element.semantic_position))) return undefined;
  const ids = new Set(elements.map((element: Record<string, any>) => text(element.id)).filter(Boolean));
  if (ids.size !== elements.length) return undefined;
  const incoming = new Map([...ids].map((id) => [id, 0]));
  const outgoing = new Map([...ids].map((id) => [id, [] as string[]]));
  for (const edge of edges) {
    const from = text(edge.from);
    const to = text(edge.to);
    if (!ids.has(from) || !ids.has(to) || from === to) return undefined;
    incoming.set(to, (incoming.get(to) ?? 0) + 1);
    outgoing.get(from)!.push(to);
  }
  const starts = [...ids].filter((id) => (incoming.get(id) ?? 0) === 0);
  const ends = [...ids].filter((id) => (outgoing.get(id)?.length ?? 0) === 0);
  if (starts.length !== 1 || ends.length !== 1) return undefined;
  if ([...ids].some((id) => (incoming.get(id) ?? 0) > 1 || (outgoing.get(id)?.length ?? 0) > 1)) return undefined;
  const ordered: string[] = [];
  const visited = new Set<string>();
  let current: string | undefined = starts[0];
  while (current && !visited.has(current)) {
    ordered.push(current);
    visited.add(current);
    current = outgoing.get(current)?.[0];
  }
  return ordered.length === ids.size ? ordered : undefined;
}

function diagramTextUnits(value: string): number {
  return [...value].reduce((total, character) => total + (/[^\u0000-\u00ff]/u.test(character) ? 2 : 1), 0);
}

export function wrapDiagramLabel(value: string, maxUnits: number): string[] {
  const lines: string[] = [];
  let line = "";
  let units = 0;
  for (const character of [...value.trim()]) {
    const characterUnits = /[^\u0000-\u00ff]/u.test(character) ? 2 : 1;
    if (line && units + characterUnits > maxUnits) {
      lines.push(line.trimEnd());
      line = "";
      units = 0;
    }
    if (!line && /\s/u.test(character)) continue;
    line += character;
    units += characterUnits;
  }
  if (line) lines.push(line.trimEnd());
  return lines.length ? lines : [""];
}

export interface DiagramPointLayout {
  x: number;
  y: number;
  label: string;
  lines: string[];
  width?: number;
  height?: number;
}

/** Line height of a label in a cycle's box, in drawing units. */
const RING_LINE_HEIGHT = 20;

export interface DiagramLayout {
  width: number;
  height: number;
  points: Map<string, DiagramPointLayout>;
  ordered: boolean;
  /** Boxes joined in order (a chain of steps or a cycle): each edge is drawn as an arrow from box to box. */
  directed?: boolean;
  /** A cycle drawn on a ring (its labels are larger). */
  ring?: boolean;
}

export function diagramLayout(content: Record<string, any>): DiagramLayout {
  const elements = Array.isArray(content.elements) ? content.elements : [];
  const orderedPath = orderedDiagramPath(content);
  const ring = orderedPath ? undefined : cycleDiagramPath(content);
  if (ring) {
    // Boxes round an ellipse, the first at the top, going clockwise.
    const nodeWidth = ring.length <= 4 ? 150 : 124;
    const elementById = new Map(elements.map((element: Record<string, any>) => [text(element.id), element]));
    // A ring has room for larger words than a chain of steps (diagram-ring labels are 17 units).
    const lineSets = ring.map((id) => wrapDiagramLabel(text(elementById.get(id)?.label), ring.length <= 4 ? 8 : 6));
    const nodeHeights = lineSets.map((lines) => Math.max(46, 20 + lines.length * RING_LINE_HEIGHT));
    const tallest = Math.max(...nodeHeights);
    const width = 520, height = Math.round(520 * cycleDiagramAspect(ring.length));
    const rx = width / 2 - nodeWidth / 2 - 14, ry = height / 2 - tallest / 2 - 12;
    return {
      width, height, ordered: true, directed: true, ring: true,
      points: new Map(ring.map((id, index) => {
        const angle = -Math.PI / 2 + (2 * Math.PI * index) / ring.length;
        return [id, { x: width / 2 + rx * Math.cos(angle), y: height / 2 + ry * Math.sin(angle), label: text(elementById.get(id)?.label), lines: lineSets[index]!, width: nodeWidth, height: nodeHeights[index]! }];
      })),
    };
  }
  if (!orderedPath) {
    return {
      width: 300,
      height: 190,
      ordered: false,
      points: new Map(elements.map((element: Record<string, any>, index: number) => {
        const label = text(element.label);
        return [text(element.id), {
          ...diagramPosition(text(element.semantic_position), index, elements.length),
          label,
          lines: [label],
        }];
      })),
    };
  }

  const elementById = new Map(elements.map((element: Record<string, any>) => [text(element.id), element]));
  const longestLabel = Math.max(0, ...elements.map((element: Record<string, any>) => diagramTextUnits(text(element.label))));
  const columns = longestLabel > 12 ? Math.min(2, elements.length) : Math.min(4, elements.length);
  const nodeWidth = columns <= 2 ? 190 : 96;
  const maxLabelUnits = columns <= 2 ? 18 : 8;
  const rows = Math.ceil(elements.length / columns);
  const lineSets = orderedPath.map((id) => wrapDiagramLabel(text(elementById.get(id)?.label), maxLabelUnits));
  const nodeHeights = lineSets.map((lines) => Math.max(42, 18 + lines.length * 17));
  const rowHeights = Array.from({ length: rows }, (_unused, row) => Math.max(
    ...nodeHeights.slice(row * columns, Math.min((row + 1) * columns, nodeHeights.length)),
  ));
  const rowCenters: number[] = [];
  let cursorY = 22;
  for (const rowHeight of rowHeights) {
    rowCenters.push(cursorY + rowHeight / 2);
    cursorY += rowHeight + 54;
  }
  const width = 480;
  const height = Math.max(190, cursorY - 32);
  const orderedIndex = new Map(orderedPath.map((id, index) => [id, index]));
  return {
    width,
    height,
    ordered: true,
    directed: true,
    points: new Map(elements.map((element: Record<string, any>) => {
      const index = orderedIndex.get(text(element.id))!;
      const row = Math.floor(index / columns);
      const indexInRow = index % columns;
      const column = row % 2 === 0 ? indexInRow : columns - 1 - indexInRow;
      const x = columns === 1 ? width / 2 : width * (column + .5) / columns;
      const label = text(element.label);
      return [text(element.id), {
        x,
        y: rowCenters[row]!,
        label,
        lines: lineSets[index]!,
        width: nodeWidth,
        height: nodeHeights[index]!,
      }];
    })),
  };
}

function diagramPoints(content: Record<string, any>): Map<string, DiagramPointLayout> {
  return diagramLayout(content).points;
}

export interface DiagramConnectionGeometry {
  from: { x: number; y: number };
  to: { x: number; y: number };
  label: string;
  labelPosition: { x: number; y: number; width: number };
}

export interface InfiniteBoardElements {
  viewport: HTMLElement;
  world: HTMLElement;
  nodes: HTMLElement;
  groups: HTMLElement;
  connections: SVGSVGElement;
  connectionLabels: SVGSVGElement;
  pointer: HTMLElement;
}

export function connectionDisplayLabel(connection: Record<string, any>): string {
  return text(connection.label);
}

export interface MountedInfiniteBoard {
  view: InfiniteBoardView;
  elements: InfiniteBoardElements;
  destroy(): void;
}

export type BoardInputOwner = "runtime" | "ink" | "course-object";
export type CameraListener = (camera: CameraState) => void;

export interface CameraSnapshot {
  readonly camera: Readonly<CameraState>;
  /** Window-relative CSS pixels, shared by projection and pointer routing. */
  readonly viewport: Readonly<Pick<DOMRect, "left" | "top" | "right" | "bottom" | "width" | "height">>;
  readonly settled: boolean;
}

type CameraFrameListener = (camera: CameraState, snapshot: CameraSnapshot) => void;
export type VariableInputHandler = StudentVariableInputHandler;
/**
 * Taps on a card the learner works on (decision 0023). `live` says whether the open task lets the learner
 * tap the card now; `tap` applies the card's rules and returns the card's reason when it refuses.
 */
export interface CardTapHandler {
  live(nodeId: string): boolean;
  /** One tap: its kind and its place's index in the card kind's places (a mat's `BaseTenTap`, a chart's index). */
  tap(nodeId: string, tap: CardTap, input: ReturnType<typeof studentInputMethod>): { operation: unknown } | { refused: string; message: string };
  /**
   * The taps a slider on the card's count made since last asked, each with the mat it leaves, forgotten once
   * returned (the session's `takeStudentCardSteps`; decision 0023 amendment 4). The card animates each trade
   * from them, one after another. Without it a slider's trades place the units directly.
   */
  takeSteps?(nodeId: string): BaseTenStep[];
}

/** What a counters picture is drawn with: the learner's hand on it, and its words in the board's language. */
const countersContext = (parent: Element, state: Pick<CountersViewContext, "live" | "tappable" | "tapped"> = {}): CountersViewContext => ({
  live: false, ...state,
  localize: (element, apply) => bindUi(parent, element, "counters", () => apply((source, values) => ui(parent, source, values))),
});

const matKey = (mat: BaseTenMat): string => `${mat.columns}:${mat.counts.join(",")}/${mat.trays.join(",")}`;

/**
 * A card's heading: its own title or label, as the lesson wrote it. A role ("main_visual") is the lesson's internal
 * name for the card's part in it and is never shown (owner, 2026-11-27); a card without a title has no heading.
 * Learner ink speaks for itself.
 */
export function cardHeading(node: { kind?: unknown; content?: Record<string, unknown> | null }): string {
  const content = node.content ?? {};
  return node.kind === "ink" ? "" : text(content.title || content.label || "");
}

export function angleControlValue(
  rawAngle: number,
  currentValue: number,
  min: number,
  max: number,
  unit?: string,
): number {
  const normalizedUnit = unit?.trim().toLowerCase() ?? "";
  const usesDegrees = !/弧度|radian|rad/u.test(normalizedUnit)
    && /角度|度|°|degree|deg/u.test(normalizedUnit);
  const valueAtPointer = usesDegrees ? rawAngle * 180 / Math.PI : rawAngle;
  const turn = usesDegrees ? 360 : Math.PI * 2;
  const firstTurn = Math.ceil((min - valueAtPointer) / turn - 1e-10);
  const lastTurn = Math.floor((max - valueAtPointer) / turn + 1e-10);
  if (firstTurn <= lastTurn) {
    const closestTurn = Math.min(
      lastTurn,
      Math.max(firstTurn, Math.round((currentValue - valueAtPointer) / turn)),
    );
    return Math.min(max, Math.max(min, valueAtPointer + closestTurn * turn));
  }
  return Math.min(max, Math.max(min, valueAtPointer));
}

export function diagramConnectionGeometry(content: Record<string, any>, connection: Record<string, any>): DiagramConnectionGeometry | undefined {
  const points = diagramPoints(content);
  const from = points.get(text(connection.from?.fragment_id));
  const to = points.get(text(connection.to?.fragment_id));
  if (!from || !to) return undefined;
  const label = connectionDisplayLabel(connection);
  const width = Math.min(112, Math.max(42, [...label].reduce((total, character) => total + (/[^\u0000-\u00ff]/.test(character) ? 12 : 7), 0) + 16));
  return {
    from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y }, label,
    labelPosition: { x: (from.x + to.x) / 2 + width / 2 + 12, y: (from.y + to.y) / 2, width },
  };
}

/** Where the line from a box's centre towards `toward` leaves the box, a few units out. */
function boxEdgePoint(box: DiagramPointLayout, toward: { x: number; y: number }): { x: number; y: number } {
  const dx = toward.x - box.x, dy = toward.y - box.y;
  const halfWidth = (box.width ?? 0) / 2 + 4, halfHeight = (box.height ?? 0) / 2 + 4;
  if ((!dx && !dy) || !(halfWidth > 4 && halfHeight > 4)) return { x: box.x, y: box.y };
  const scale = Math.min(dx ? halfWidth / Math.abs(dx) : Infinity, dy ? halfHeight / Math.abs(dy) : Infinity);
  return { x: box.x + dx * Math.min(1, scale), y: box.y + dy * Math.min(1, scale) };
}

function renderDiagram(parent: HTMLElement, node: Record<string, any>): void {
  const content = node.content ?? {};
  const layout = diagramLayout(content);
  const points = layout.points;
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${layout.width} ${layout.height}`);
  svg.classList.add("diagram-preview");
  if (layout.ring) svg.classList.add("diagram-ring");
  for (const region of Array.isArray(content.regions) ? content.regions : []) {
    const members = (region.members ?? []).map((id: string) => points.get(id)).filter(Boolean) as { x: number; y: number }[];
    if (members.length < 3) continue;
    const polygon = document.createElementNS(SVG_NS, "polygon");
    polygon.setAttribute("points", members.map((point) => `${point.x},${point.y}`).join(" "));
    polygon.classList.add("diagram-region"); polygon.dataset.id = text(region.id); applyEmphasisClass(polygon, latestEmphasis(node, text(region.id))); svg.append(polygon);
  }
  // Steps and cycles read in one direction: their edges are arrows from box edge to box edge.
  const arrowId = layout.directed ? `diagram-arrow-${String(node.id ?? "").replace(/[^A-Za-z0-9_-]/g, "-")}` : "";
  if (layout.directed) {
    const defs = document.createElementNS(SVG_NS, "defs");
    const marker = document.createElementNS(SVG_NS, "marker");
    marker.setAttribute("id", arrowId); marker.setAttribute("viewBox", "0 0 10 10"); marker.setAttribute("refX", "9"); marker.setAttribute("refY", "5");
    marker.setAttribute("markerWidth", "7"); marker.setAttribute("markerHeight", "7"); marker.setAttribute("orient", "auto-start-reverse");
    const head = document.createElementNS(SVG_NS, "path"); head.setAttribute("d", "M0,0 L10,5 L0,10 Z"); head.classList.add("diagram-arrowhead");
    marker.append(head); defs.append(marker); svg.append(defs);
  }
  for (const edge of Array.isArray(content.edges) ? content.edges : []) {
    const center = { from: points.get(text(edge.from)), to: points.get(text(edge.to)) };
    if (!center.from || !center.to) continue;
    const from = layout.directed ? boxEdgePoint(center.from, center.to) : center.from;
    const to = layout.directed ? boxEdgePoint(center.to, center.from) : center.to;
    const line = document.createElementNS(SVG_NS, "line");
    line.setAttribute("x1", String(from.x)); line.setAttribute("y1", String(from.y)); line.setAttribute("x2", String(to.x)); line.setAttribute("y2", String(to.y));
    if (layout.directed) line.setAttribute("marker-end", `url(#${arrowId})`);
    line.classList.add("diagram-edge"); line.dataset.id = text(edge.id); applyEmphasisClass(line, latestEmphasis(node, text(edge.id))); svg.append(line);
    if (edge.label) {
      const label = document.createElementNS(SVG_NS, "text"); label.setAttribute("x", String((from.x + to.x) / 2)); label.setAttribute("y", String((from.y + to.y) / 2 - 6));
      label.setAttribute("text-anchor", "middle"); label.classList.add("diagram-edge-label"); label.textContent = text(edge.label); svg.append(label);
    }
  }
  for (const [pointId, point] of points) {
    if (point.width && point.height) {
      const box = document.createElementNS(SVG_NS, "rect");
      box.setAttribute("x", String(point.x - point.width / 2)); box.setAttribute("y", String(point.y - point.height / 2));
      box.setAttribute("width", String(point.width)); box.setAttribute("height", String(point.height)); box.setAttribute("rx", "10");
      box.classList.add("diagram-node"); box.dataset.id = pointId; applyEmphasisClass(box, latestEmphasis(node, pointId)); svg.append(box);
      const anchor = document.createElementNS(SVG_NS, "circle"); anchor.setAttribute("cx", String(point.x)); anchor.setAttribute("cy", String(point.y)); anchor.setAttribute("r", "0"); anchor.classList.add("diagram-point", "diagram-anchor"); svg.append(anchor);
      const label = document.createElementNS(SVG_NS, "text"); label.setAttribute("x", String(point.x)); label.setAttribute("text-anchor", "middle"); label.classList.add("diagram-label");
      const lineHeight = layout.ring ? RING_LINE_HEIGHT : 17;
      const firstY = point.y - (point.lines.length - 1) * lineHeight / 2 + (layout.ring ? 6 : 5);
      point.lines.forEach((line, index) => {
        const span = document.createElementNS(SVG_NS, "tspan"); span.setAttribute("x", String(point.x)); span.setAttribute("y", String(firstY + index * lineHeight)); span.textContent = line; label.append(span);
      });
      svg.append(label);
    } else {
      const dot = document.createElementNS(SVG_NS, "circle"); dot.setAttribute("cx", String(point.x)); dot.setAttribute("cy", String(point.y)); dot.setAttribute("r", "4"); dot.classList.add("diagram-point"); dot.dataset.id = pointId; applyEmphasisClass(dot, latestEmphasis(node, pointId)); svg.append(dot);
      const label = document.createElementNS(SVG_NS, "text"); label.setAttribute("x", String(point.x + 8)); label.setAttribute("y", String(point.y - 7)); label.classList.add("diagram-label"); label.textContent = point.label; svg.append(label);
    }
  }
  parent.append(svg);
}

function renderImage(parent: HTMLElement, node: Record<string, any>, resolveAsset: ImageAssetResolver): void {
  const content = node.content ?? {};
  const asset = resolveAsset(text(content.asset_id));
  if (!asset) {
    const placeholder=appendText(parent, "", "image-placeholder");
    bindUi(parent,placeholder,"text",()=>{placeholder.textContent=text(content.alt||ui(parent,"受控课程图片"));});
    const regions = Array.isArray(content.regions) ? content.regions : [];
    if (regions.length) {
      const pills = document.createElement("div"); pills.className = "region-pills";
      for (const region of regions) {
        const pill = appendText(pills, text(region.label || region.source_region), "");
        pill.dataset.id = text(region.id); applyEmphasisClass(pill, latestEmphasis(node, text(region.id)));
      }
      parent.append(pills);
    }
    return;
  }
  const frame = document.createElement("figure");
  frame.className = "lesson-image-frame";
  frame.style.aspectRatio = `${asset.intrinsic_width} / ${asset.intrinsic_height}`;
  const image = document.createElement("img");
  image.className = "lesson-image";
  image.src = asset.src;
  bindUi(parent,image,"alt",()=>{image.alt=text(content.alt||ui(parent,"课程图片"));});
  image.draggable = false;
  frame.append(image);
  for (const region of Array.isArray(content.regions) ? content.regions : []) {
    const bounds = asset.regions[text(region.source_region)];
    if (!bounds) continue;
    const overlay = document.createElement("div");
    overlay.className = "image-region";
    overlay.dataset.id = text(region.id);
    overlay.dataset.label = text(region.label);
    Object.assign(overlay.style, {
      left: `${bounds.x * 100}%`, top: `${bounds.y * 100}%`,
      width: `${bounds.width * 100}%`, height: `${bounds.height * 100}%`,
    });
    applyEmphasisClass(overlay, latestEmphasis(node, text(region.id)));
    frame.append(overlay);
  }
  parent.append(frame);
}

// A learner's own ink, shown from the frozen snapshot the host resolves. A
// missing snapshot is shown as a failure, never silently dropped.
/** How many of an ink card's strokes it shows: its first `shown_strokes`, else all. */
function shownStrokeCount(node: Record<string, any>): number {
  const shown = node.content?.shown_strokes;
  return Number.isInteger(shown) && shown >= 0 ? shown : Number.POSITIVE_INFINITY;
}

function renderInk(parent: HTMLElement, node: Record<string, any>, resolveAsset: ImageAssetResolver, replayFrom: number | undefined): void {
  const content = node.content ?? {};
  const asset = resolveAsset(text(content.snapshot_id));
  const svg = asset?.svg ? sanitizeInkSvg(asset.svg, parent.ownerDocument) : undefined;
  if (!asset || (asset.svg !== undefined && !svg)) {
    const missing = appendText(parent, "", "lesson-ink-missing");
    missing.dataset.snapshotId = text(content.snapshot_id);
    bindUi(parent, missing, "text", () => { missing.textContent = ui(parent, "这段手写暂时无法显示：{description}", { description: text(content.alt) }); });
    return;
  }
  const frame = document.createElement("figure");
  frame.className = "lesson-ink-frame";
  frame.style.aspectRatio = `${asset.intrinsic_width} / ${asset.intrinsic_height}`;
  frame.setAttribute("role", "img");
  bindUi(parent, frame, "aria-label", () => { frame.setAttribute("aria-label", text(content.alt)); });
  if (svg) {
    svg.classList.add("lesson-ink");
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    const shown = shownStrokeCount(node);
    if (Number.isFinite(shown)) limitInkStrokes(svg, shown);
    if (replayFrom !== undefined && replayFrom < shown && content.replay === "stroke_order") prepareStrokeReplay(svg, undefined, replayFrom);
    frame.append(svg);
  } else {
    const image = document.createElement("img");
    image.className = "lesson-image lesson-ink";
    image.src = asset.src;
    image.alt = "";
    image.draggable = false;
    frame.append(image);
  }
  for (const selection of Array.isArray(content.selections) ? content.selections : []) {
    const bounds = asset.regions[text(selection.selection_id)];
    if (!bounds) continue;
    const overlay = document.createElement("div");
    overlay.className = "image-region";
    overlay.dataset.id = text(selection.id);
    overlay.dataset.label = text(selection.label);
    Object.assign(overlay.style, {
      left: `${bounds.x * 100}%`, top: `${bounds.y * 100}%`,
      width: `${bounds.width * 100}%`, height: `${bounds.height * 100}%`,
    });
    applyEmphasisClass(overlay, latestEmphasis(node, text(selection.id)));
    frame.append(overlay);
  }
  parent.append(frame);
}

function renderContent(
  parent: HTMLElement,
  node: Record<string, any>,
  resolveAsset: ImageAssetResolver,
  sceneView?: Scene3dViewState,
  sceneInput?: Scene3dViewInputHandler,
  variables: Record<string, number> = {},
  /** Draw ink strokes from this stroke on, one after another; undefined shows it still. */
  replayInkFrom?: number,
  plotAnimation?: PlotSampleAnimation,
  /** The board's variables with their ranges (number lines size moving cards from them). */
  variableStates?: Readonly<Record<string, { value: number; initial: number; min: number; max: number }>>,
  /** A number line's zoom window, kept by the board, and how it hears the learner zoomed (decision 0024). */
  numberLineZoom?: NumberLineViewContext["zoom"],
  /** A place-value chart's state of play on the board: live, its notice, and the screen's width (decision 0025). */
  placeValueChart?: PlaceValueChartViewContext,
  /** A place-value trade card's state of play on the board: live, and a refused tap with its notice (decision 0026). */
  placeValueTrade?: PlaceValueTradeViewContext,
  /** A make-ten card's state of play on the board: live, the tap and counter that made it, a refused tap (decision 0027). */
  makeTen?: MakeTenViewContext,
  /** A place-value times-ten card's state of play on the board: live, and a refused tap with its notice (decision 0028). */
  placeValueTimesTen?: PlaceValueTimesTenViewContext,
  /** A place-value compare card's state of play on the board: live, and a refused tap with its notice (decision 0029). */
  placeValueCompare?: PlaceValueCompareViewContext,
  /** Whether a counters component's picture takes the learner's taps now (decision 0035 §5), and whether the host takes any. */
  counters?: Pick<CountersViewContext, "live" | "tappable">,
): void {
  const content = node.content ?? {};
  const title = cardHeading(node);
  if (title) appendText(parent, title, "node-title");
  if (node.kind === "geometry") { renderGeometryExplorer(parent, node, drawGeometry); return; }
  // The math plugin's number line (decision 0013); it marks its own parts for emphasis.
  if (node.kind === "number_line") {
    renderNumberLine(parent, content, {
      applyEmphasis: (element, id) => applyEmphasisClass(element, latestEmphasis(node, id)),
      ...(variableStates ? { variables: variableStates } : {}),
      ...(numberLineZoom ? { zoom: numberLineZoom } : {}),
      localize: (element, apply) => bindUi(parent, element, "number-line", () => apply((source) => ui(parent, source))),
      // A component card's own drawing (decision 0039 §13): read only from a presented component node.
      ...(typeof node.component === "string" && node.number_line_view && typeof node.number_line_view === "object" ? { component: node.number_line_view as NumberLineComponentView } : {}),
    });
    return;
  }
  // The math plugin's fraction model (decision 0021); it marks its own fractions for emphasis.
  if (node.kind === "fraction_model") { renderFractionModel(parent, content, { applyEmphasis: (element, id) => applyEmphasisClass(element, latestEmphasis(node, id)) }); return; }
  // The shared plugin's data chart (decision 0031); it marks its own categories and values for emphasis.
  if (node.kind === "data_chart") {
    renderDataChart(parent, content, {
      applyEmphasis: (element, id) => applyEmphasisClass(element, latestEmphasis(node, id)),
      // A bar chart component with some bars not drawn yet: its statistics say of how many (decision 0032).
      ...(typeof node.statistics_of === "number" ? { statisticsOf: node.statistics_of } : {}),
      localize: (element, apply) => bindUi(parent, element, "data-chart", () => apply((source) => ui(parent, source))),
    });
    return;
  }
  // The math plugin's trading mat (decision 0023); it marks its own places for emphasis. Taps arrive with the tap control.
  if (node.kind === "base_ten_trade") { renderBaseTenTrade(parent, content, { applyEmphasis: (element, id) => applyEmphasisClass(element, latestEmphasis(node, id)) }); return; }
  // The math plugin's place-value chart (decision 0025); it marks its own places for emphasis, and taps arrive as the mat's do.
  if (node.kind === "place_value_chart") {
    renderPlaceValueChart(parent, content, placeValueChart ?? { applyEmphasis: (element, id) => applyEmphasisClass(element, latestEmphasis(node, id)) });
    return;
  }
  // The math plugin's place-value trade card (decision 0026): the chart as the written method; taps arrive as the chart's do.
  if (node.kind === "place_value_trade") {
    renderPlaceValueTrade(parent, content, placeValueTrade ?? { applyEmphasis: (element, id) => applyEmphasisClass(element, latestEmphasis(node, id)) });
    return;
  }
  // The math plugin's make-ten card (decision 0027): two ten frames; the counter tapped is the one that moves.
  if (node.kind === "make_ten") {
    renderMakeTen(parent, content, makeTen ?? { applyEmphasis: (element, id) => applyEmphasisClass(element, latestEmphasis(node, id)) });
    return;
  }
  // The math plugin's place-value times-ten card (decision 0028): an amount counted in another unit; taps arrive as the trade card's do.
  if (node.kind === "place_value_times_ten") {
    renderPlaceValueTimesTen(parent, content, placeValueTimesTen ?? { applyEmphasis: (element, id) => applyEmphasisClass(element, latestEmphasis(node, id)) });
    return;
  }
  // The math plugin's place-value compare card (decision 0029): two numbers compared by place; taps arrive as the trade card's do.
  if (node.kind === "place_value_compare") {
    renderPlaceValueCompare(parent, content, placeValueCompare ?? { applyEmphasis: (element, id) => applyEmphasisClass(element, latestEmphasis(node, id)) });
    return;
  }
  // A counters-and-groups component's picture (decision 0035); its words follow the board's language.
  if (node.kind === "counters") {
    renderCounters(parent, content, countersContext(parent, counters));
    return;
  }
  if (node.kind === "plot") { renderPlotExplorer(parent, node, variables, drawPlot, plotAnimation); return; }
  if (node.kind === "scene3d") {
    try {
      renderScene3d(parent, node, sceneView, variables, sceneInput);
    } catch {
      const fallback=appendText(parent,"","scene3d-fallback-error");
      bindUi(parent,fallback,"text",()=>{fallback.textContent=ui(parent,"三维场景暂时无法交互。静态说明：{description}",{description:text(content.fallback||content.caption||ui(parent,"请结合旁白理解空间关系。"))});});
    }
    // A solid's measures, computed by the program (decision 0019), one line per solid.
    if (typeof content.caption === "string" && content.caption.trim()) appendText(parent, text(content.caption), "node-caption scene3d-caption");
    return;
  }
  if (node.kind === "diagram" && Array.isArray(content.elements)) { renderDiagram(parent, node); return; }
  if (node.kind === "math") { renderMath(parent, node); if (content.caption) appendText(parent, text(content.caption), "node-caption"); return; }
  if (node.kind === "image") {
    renderImage(parent, node, resolveAsset); return;
  }
  if (node.kind === "ink") {
    renderInk(parent, node, resolveAsset, replayInkFrom); return;
  }
  if (node.kind === "table") {
    const table = document.createElement("table"); table.className = "content-table";
    if (Array.isArray(content.columns)) {
      const row = document.createElement("tr");
      content.columns.forEach((column: unknown, columnIndex: number) => {
        const cell = document.createElement("th");
        const value = text(column);
        cell.dataset.ollTargetId = `${node.id}:table:header:${columnIndex}`;
        cell.dataset.ollTargetKind = "table-cell";
        cell.dataset.ollTargetLabel = value;
        cell.dataset.ollTargetValue = value;
        renderInlineText(cell, value);
        row.append(cell);
      });
      table.append(row);
    }
    for (const [rowIndex, values] of (Array.isArray(content.rows) ? content.rows : []).entries()) {
      const row = document.createElement("tr");
      for (const [columnIndex, value] of values.entries()) {
        const cell = document.createElement("td");
        const rendered = text(value);
        cell.dataset.ollTargetId = `${node.id}:table:row:${rowIndex}:column:${columnIndex}`;
        cell.dataset.ollTargetKind = "table-cell";
        cell.dataset.ollTargetLabel = rendered;
        cell.dataset.ollTargetValue = rendered;
        renderInlineText(cell, rendered);
        row.append(cell);
      }
      table.append(row);
    }
    parent.append(table); return;
  }
  if (Array.isArray(content.fragments)) {
    const fragments = document.createElement("div"); fragments.className = "text-fragments";
    for (const fragment of content.fragments) {
      const part = document.createElement("span"); part.className = "text-fragment"; part.dataset.id = text(fragment.id);
      renderInlineText(part, text(fragment.text || fragment.latex)); applyEmphasisClass(part, latestEmphasis(node, text(fragment.id))); fragments.append(part);
    }
    parent.append(fragments);
  } else if (node.kind === "diagram" && (Array.isArray(content.sequence) || Array.isArray(content.items))) {
    const sequence = document.createElement("div"); sequence.className = "diagram-sequence";
    const values = content.sequence ?? content.items;
    values.forEach((value: unknown, index: number) => {
      appendText(sequence, typeof value === "object" ? text((value as any).text || (value as any).label || JSON.stringify(value)) : text(value));
      if (index < values.length - 1) appendText(sequence, "→", "").tagName && (sequence.lastElementChild!.className = "");
    });
    parent.append(sequence);
  } else {
    const items = content.items ?? content.details ?? content.lines;
    const primary = text(content.text || content.expression || content.statement || content.rule || content.derivation || content.result || content.caption);
    if (primary) appendText(parent, primary);
    else if (Object.keys(content).length && !Array.isArray(items)) appendText(parent, Object.entries(content).slice(0, 5).map(([key, value]) => `${key}: ${text(value) || JSON.stringify(value)}`).join("\n"));
  }
  const items = content.items ?? content.details ?? content.lines;
  if (Array.isArray(items)) {
    const list = document.createElement("ul"); list.className = "content-list";
    for (const item of items) { const li = document.createElement("li"); renderInlineText(li, text(item) || JSON.stringify(item)); list.append(li); }
    parent.append(list);
  }
  if (content.caption) appendText(parent, text(content.caption), "node-caption");
}

function connectionTargetRect(board: SemanticBoardState, layout: BoardLayout, target: Record<string, any>): Rect | undefined {
  const nodeId = target?.node_id;
  const fragmentId = target?.fragment_id;
  if (nodeId && fragmentId) {
    const node = board.nodes[nodeId]; const nodeRect = layout.nodes[nodeId];
    if (node?.kind === "diagram" && nodeRect) {
      const diagram = diagramLayout(node.content ?? {});
      const point = diagram.points.get(fragmentId);
      if (point) {
        const innerWidth = Math.max(1, nodeRect.width - 36); const innerHeight = Math.max(1, nodeRect.height - 52);
        return { x: nodeRect.x + 18 + point.x / diagram.width * innerWidth - 4, y: nodeRect.y + 36 + point.y / diagram.height * innerHeight - 4, width: 8, height: 8 };
      }
    }
  }
  return targetRect(board, layout, target);
}

/** How a board draws its cards (`InfiniteBoardView.setPresentation`). */
export type BoardPresentation = "card" | "stage";

/** A teaching focus a learner hold kept from the camera, as it was asked for (North Star M1b). */
interface HeldTeachingFocus { targets: string[]; rects: Rect[]; own?: string[]; animation?: boolean }
/** What "back to the lesson" frames: what the hold kept, and the host's own suggestions when it kept nothing. */
interface LearnerFollow {
  frame?: { focus: HeldTeachingFocus; at: number } | { layout: true; at: number };
  base?: CameraState;
  targets: string[];
  fallbackRect?: Rect;
}

/** How far the board zooms out and in, by hand or by a host's exact request. */
const BOARD_SCALE_MIN = .15;
const BOARD_SCALE_MAX = 2.2;

function disposeNodeView(element: HTMLElement): void {
  disposePlotExplorer(element);
  disposeGeometryExplorer(element);
  disposeScene3d(element);
  disposeSandboxWidget(element);
}

export class InfiniteBoardView {
  private panX = 80;
  private panY = 60;
  private scale = .78;
  private layout?: BoardLayout;
  private layoutMeasuredSizes?: MeasuredNodeSizes;
  /** Each math card's first "=", from its left edge (board units). */
  private readonly equalsX: Record<string, number> = {};
  private readonly blockElements = new Map<string, HTMLElement>();
  private layoutSemanticSizes?: string;
  private staticProjectionKey?: string;
  private readonly mathStyles = new WeakMap<HTMLElement, string>();
  private measurable = true;
  private readonly annotationTargets = new Set<Element>();
  private readonly hiddenAnnotationTargets = new Set<Element>();
  private annotationObserver?: MutationObserver;
  private annotationFrame?: number;

  private readonly intrinsicMathWidths = new WeakMap<HTMLElement, number>();
  private mouseDrag?: { pointerId: number; buttonMask: number; cursor: string };
  private gestureTransition?: string;
  private board?: SemanticBoardState;
  private operation?: PlaybackOperation;
  private lastAttentionTargets: string[] = [];
  /** IDs kept in the destination frame. Passive relayout can replace their rects. */
  private framedFocus?: string[];
  /** How cards are drawn (`setPresentation`): framed cards, or the open stage of a played lesson. */
  private presentation: BoardPresentation = "card";
  /** The cards the host spotlights (`setSpotlight`); empty spotlights nothing. */
  private spotlight: string[] = [];
  /** The cards the host marks as a lesson's takeaway (`setTakeaways`): its close's math, text and note cards. */
  private takeaways = new Set<string>();
  private beatTargets: string[] = [];
  private stepContextTargets: string[] = [];
  /** The Beat's targets an animation left out of frame, framed once it has ended. */
  private afterAnimation?: { beatId: string; boardId: string; targets: string[] };
  /** Whether the operation that starts an animation is being framed. */
  private framingAnimation = false;
  /** Whether the frame is being re-planned for a new viewport size or insets. */
  private reframingForLayout = false;
  /** The visuals an animation of the current Beat moves (playing, or just ended). */
  private lastAnimation?: { beatId: string; boardId: string; targets: string[] };
  /** What a playing animation's own frame is about, for the operation that plays it. */
  private animationFrameOwn?: { operationId: string; own: string[] };
  private activeRegionId?: string;
  private readonly gesture = new BoardGestureRecognizer();
  /** Latest teaching-camera request deferred while a touch gesture owns the camera. */
  private pendingCameraFocus?: { targetIds: string[]; own?: string[] };
  /** Space-pan override: space+left drag pans in any tool mode. */
  private spacePanHeld = false;
  private spacePanPointerId?: number;
  /** Presses the ink layer left to the board (`takePointer`), whatever the device. */
  private readonly releasedPresses = new WeakSet<Event>();
  /** Where a camera move was going when a press stopped it: it goes on there if the press moves nothing. */
  private interruptedGlide?: CameraState;
  /** A stroke is being drawn or erased: an interrupted move waits for its end (`holdCameraForInk`). */
  private inkHoldsCamera = false;
  private variableDragging?: {
    pointerId: number;
    alias: string;
    operationId?: string;
    input: StudentInputMethod;
    lastValue: number;
    centerX: number;
    centerY: number;
    rect: DOMRect;
    viewBoxWidth: number;
    viewBoxHeight: number;
    /** A point dragged along a number line (decision 0013) instead of around a centre. */
    line?: { x0: number; x1: number; min: number; max: number; grid: Pick<NumberLineContent, "range" | "ticks"> };
  };
  private variableInputHandler?: VariableInputHandler;
  private cardTapHandler?: CardTapHandler;
  /** A refused tap's reason, shown under the card until the next tap. */
  private readonly cardNotices = new Map<string, string>();
  /** The tap a card's notice answers (a trade card says it at that column, decision 0026). */
  private readonly cardRefusals = new Map<string, CardTap>();
  /** The kind of tap a counters picture is being changed by, while its change is drawn (decision 0049). */
  private readonly countersTaps = new Map<string, string>();
  /** A drag across a counters picture (decision 0049): one learner change, however many places it crosses. */
  private countersDragging?: { pointerId: number; nodeId: string; input: ReturnType<typeof studentInputMethod>; at: NonNullable<ReturnType<typeof countersDrag>>; last: { kind: string; place: number } };
  /** The tap that made a card's next state, so the card animates it; used once. */
  private readonly cardSteps = new Map<string, NonNullable<BaseTenTradeViewContext["step"]>>();
  /**
   * A slider's trades a card is still drawing, a tap at a time (decision 0023 amendment 4): the frames left
   * and the card's state of play for the next frame.
   */
  private readonly cardQueues = new Map<string, {
    element: HTMLElement;
    frames: ReturnType<typeof baseTenStepFrames>;
    /** What came after the trades (the task ended, the next practice pile): drawn, without a step, once they are. */
    then?: Record<string, unknown>;
    context: BaseTenTradeViewContext;
    timer?: ReturnType<typeof setTimeout>;
  }>();
  /** The lesson tap (a demonstration's `card.tap`) each card last animated, so a redraw does not repeat it. */
  private readonly cardLessonTaps = new Map<string, string>();
  /** The session's playback speed (`setPlaybackSpeed`): a card's demonstration step animates `DEMONSTRATION_STEP_MS` over it. */
  private playbackSpeed = 1;
  /** What a card draws besides its counts (title, caption, columns); a change redraws it in full (review of #88). */
  private readonly cardFrames = new Map<string, string>();
  /** The rows each place-value chart was last drawn in, so a resize that changes them redraws it. */
  private readonly renderedPlaceValueBands = new Map<string, number[][]>();
  private renderedSemanticBoard: SemanticBoardState | null = null;
  private renderedOperation?: PlaybackOperation;
  private scene3dInputHandler?: Scene3dViewInputHandler;
  private scene3dViews: Record<string, Scene3dViewState> = {};
  /**
   * Number lines the learner zoomed (decision 0024), by card: a view only, never in the lesson or its
   * log. A redraw keeps the window; the teaching camera taking over again shows the whole lines.
   */
  private readonly numberLineWindows = new Map<string, NumberLineWindow>();
  /**
   * The number line card each pointer of the board's gesture went down on, and whether on the line
   * itself: a pinch with both fingers on one card zooms its line, and a drag on a zoomed line moves it.
   */
  private readonly lineGesturePointers = new Map<number, { card: Element; onLine: boolean } | undefined>();
  private regionLayouts: Record<string, RegionLayoutConstraint> = {};
  /** Whole-Step planning (decision 0050): idle until the host gives Steps and asks a region to be planned. */
  private readonly stepPlanning = new StepPlanning((states, widths) => this.measureOffBoard(states, widths));
  private stepPreparation?: ReturnType<Window["setTimeout"]>;
  private plannedCameras?: { layout: BoardLayout; key: string; frames: PlannedCamera[] };
  /** The planned frame last given to the camera. */
  private plannedFrameKey?: string;
  private readonly cameraAuthority = new TeachingCameraAuthority();
  private cameraFrame?: number;
  private cameraPending?: symbol;
  private transitionTimeout?: ReturnType<typeof setTimeout>;
  private publishing?: CameraSnapshot;
  private viewportBounds?: CameraSnapshot["viewport"];
  private viewportTime?: CSSNumberish | null;
  private visibleCamera?: { time: CSSNumberish; camera: CameraState };
  private lastFrame?: CameraSnapshot;
  private lastPixelRatio?: number;
  private readonly stopViewportTracking: () => void;
  private inputOwner: BoardInputOwner = "runtime";
  private sandboxWidgetsEnabled = false;
  private viewportInsets: ViewportInsets = {};
  private automaticCameraMinimumScale = .18;
  private automaticCameraMaximumScale = 1.3;
  /** Scene the teaching camera last composed; subsets of it may be held off-centre. */
  private lastFramedScene?: Rect;
  /** Beat whose request last composed or confirmed `lastFramedScene`. */
  private lastFramedBeat?: string;
  private readonly cameraListeners = new Set<CameraFrameListener>();
  private readonly settledListeners = new Set<(snapshot: CameraSnapshot) => void>();
  private readonly learnerHoldListeners = new Set<(held: boolean) => void>();
  /**
   * The latest framing a learner hold kept from the camera (M1b): the focus teaching asked for (an operation's, a
   * host's, a finished animation's), resolved when it was asked, or a re-plan for a new size.
   */
  private heldTeachingFrame?:
    | { focus: HeldTeachingFocus; at: number }
    | { layout: true; at: number };
  /** A "back to the lesson" pressed while a gesture was still on the board, run when the gesture ends. */
  private pendingLearnerFollow?: LearnerFollow;
  /** Where teaching left the camera when the learner took it, kept with the cards through reflows while held. */
  private heldBaseCamera?: CameraState;
  private readonly nodeElements = new Map<string, HTMLElement>();
  private readonly nodeContentSignatures = new Map<string, string>();
  /** How many strokes each ink card showed when it was last drawn (Infinity for all). */
  private readonly inkShownStrokes = new Map<string, number>();
  /**
   * Last measured size of each card for its content signature and layout
   * width. A variable change re-renders only the visuals bound to it; reusing
   * the other cards' sizes avoids forcing a browser layout per card on every
   * animation frame (which made sliders and their values stutter).
   */
  private readonly nodeMeasurements = new Map<string, { key: string; size: { width: number; height: number } }>();
  private readonly groupElements = new Map<string, HTMLElement>();
  private nodeInstanceSequence = 0;
  private disposed = false;
  private fontReflowFrame?: number;
  /**
   * Plot cards whose size was reused while a variable drag redrew them. Their
   * real height is checked once the updates settle, so a legend that wrapped
   * differently still reflows the board.
   */
  private readonly plotsAwaitingRemeasure = new Set<string>();
  private layoutRevisionCounter = 0;
  private plotRemeasureTimer?: ReturnType<Window["setTimeout"]>;

  // A CSS transform can hide a formula without producing a resize. Retry on
  // reveal, without polling a hidden board or repeatedly rebuilding its twins.
  private annotationsVisible(): boolean {
    for (const target of this.annotationTargets) {
      const bounds = target.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return false;
    }
    return true;
  }

  private readonly retryAnnotations = (): void => {
    if (this.disposed || !this.hiddenAnnotationTargets.size || this.annotationFrame !== undefined) return;
    this.annotationFrame = this.hostWindow.requestAnimationFrame(() => {
      this.annotationFrame = undefined;
      for (const target of this.hiddenAnnotationTargets) {
        const bounds = target.getBoundingClientRect();
        if (bounds.width && bounds.height) {
          this.render(this.renderedSemanticBoard, this.renderedOperation);
          break;
        }
      }
    });
  };

  private drawAnnotations(board: SemanticBoardState, layout: BoardLayout): boolean {
    this.annotationTargets.clear();
    const complete = renderMathAnnotations(board, this.nodeElements, layout.nodes, this.world,
      this.hiddenAnnotationTargets, this.annotationTargets);
    if (this.hiddenAnnotationTargets.size) {
      this.annotationObserver ??= new MutationObserver(this.retryAnnotations);
      this.annotationObserver.observe(this.world, {
        attributes: true, subtree: true, attributeFilter: ["style", "class", "hidden"],
      });
    }
    return complete;
  }

  private invalidateMath(element: HTMLElement): void {
    this.mathStyles.delete(element);
    this.intrinsicMathWidths.delete(element);
    invalidateMathAnnotations(element);
  }

  private readonly handleFontsLoaded = (): void => {
    if (this.disposed || this.fontReflowFrame !== undefined) return;
    this.fontReflowFrame = this.hostWindow.requestAnimationFrame(() => {
      this.fontReflowFrame = undefined;
      this.stepPlanning.invalidate();
      this.nodeMeasurements.clear();
      this.staticProjectionKey = undefined;
      for (const element of this.nodeElements.values()) this.invalidateMath(element);
      if (!this.disposed && this.board) this.render(this.board, this.operation);
    });
  };
  private readonly hostWindow: Window;
  private readonly handleCameraTransitionStart = (event: TransitionEvent): void => this.onCameraTransitionStart(event);
  private readonly handleCameraTransitionEnd = (event: TransitionEvent): void => this.onCameraTransitionEnd(event);

  private onCameraTransitionStart(event: TransitionEvent): void {
    if (event.target !== this.world || event.propertyName !== "transform" || typeof this.world.getAnimations === "function") return;
    // Some WebViews expose transition events but no animation list. Allow
    // extra time beyond the longest CSS duration in case the end event is lost.
    const durations = this.hostWindow.getComputedStyle(this.world).transitionDuration || "1s";
    const longest = Math.max(0, ...durations.split(",").map((value) =>
      parseFloat(value) * (value.trim().endsWith("ms") ? 1 : 1000)));
    clearTimeout(this.transitionTimeout);
    this.transitionTimeout = setTimeout(() => {
      this.transitionTimeout = undefined;
      this.scheduleCameraNotifications();
    }, longest + 500);
    this.followCamera();
  }

  private onCameraTransitionEnd(event: TransitionEvent): void {
    if (event.target !== this.world || event.propertyName !== "transform") return;
    clearTimeout(this.transitionTimeout);
    this.transitionTimeout = undefined;
    this.visibleCamera = undefined;
    // A replacement transition may start in the same event batch.
    if (event.type === "transitioncancel") {
      this.scheduleCameraNotifications();
      return;
    }
    // An already queued animation frame will pick up the final transform.
    if (this.cameraFrame === undefined) this.publishCamera();
  }

  private readonly handleWheel = (event: WheelEvent): void => this.onWheel(event);
  private readonly handlePointerDown = (event: PointerEvent): void => this.onPointerDown(event);
  private readonly handlePointerMove = (event: PointerEvent): void => this.onPointerMove(event);
  private readonly handlePointerUp = (event: PointerEvent): void => this.onPointerEnd(event, "up");
  private readonly handlePointerCancel = (event: PointerEvent): void => this.onPointerEnd(event, "cancel");
  private readonly handleLostCapture = (event: PointerEvent): void => {
    // Ignore capture changes from controls inside the board.
    if (event.target === this.viewport) this.onPointerEnd(event, "cancel");
  };
  private readonly handleKeyDown = (event: KeyboardEvent): void => this.onKeyDown(event);
  private readonly handleKeyUp = (event: KeyboardEvent): void => this.onKeyUp(event);
  private readonly handleWindowBlur = (): void => {
    this.releaseSpacePan();
    this.finishVariableDrag();
    if (this.gesture.isActive()) this.abortActiveGesture();
  };
  private readonly handleContextMenu = (event: Event): void => event.preventDefault();

  constructor(
    private readonly viewport: HTMLElement,
    private readonly world: HTMLElement,
    private readonly nodes: HTMLElement,
    private readonly groups: HTMLElement,
    private readonly connections: SVGSVGElement,
    private readonly connectionLabels: SVGSVGElement,
    private readonly pointer: HTMLElement,
    private readonly resolveAsset: ImageAssetResolver = () => undefined,
  ) {
    const hostWindow = viewport.ownerDocument.defaultView;
    if (!hostWindow) throw new Error("InfiniteBoardView requires a viewport attached to a browser document");
    this.hostWindow = hostWindow;
    setBoardUiLocale(viewport, "zh-CN");
    this.stopViewportTracking = this.trackViewport();
    world.addEventListener("transitionstart", this.handleCameraTransitionStart);
    world.addEventListener("transitioncancel", this.handleCameraTransitionEnd);
    world.addEventListener("transitionend", this.handleCameraTransitionEnd);
    // Font metrics may settle after the last playback operation. Coalesce font
    // events, and never let a disposed board schedule another render.
    const fonts = viewport.ownerDocument.fonts;
    fonts?.addEventListener("loadingdone", this.handleFontsLoaded);
    void fonts?.ready.then(this.handleFontsLoaded);
    viewport.addEventListener("wheel", this.handleWheel, { passive: false });
    viewport.addEventListener("pointerdown", this.handlePointerDown);
    viewport.addEventListener("lostpointercapture", this.handleLostCapture);
    // Right-button drag pans the board, so the browser context menu would
    // interrupt a first-class gesture anywhere over the canvas.
    viewport.addEventListener("contextmenu", this.handleContextMenu);
    hostWindow.addEventListener("pointermove", this.handlePointerMove);
    hostWindow.addEventListener("pointerup", this.handlePointerUp);
    hostWindow.addEventListener("pointercancel", this.handlePointerCancel);
    hostWindow.addEventListener("keydown", this.handleKeyDown);
    hostWindow.addEventListener("keyup", this.handleKeyUp);
    hostWindow.addEventListener("blur", this.handleWindowBlur);
    this.applyTransform();
  }

  /**
   * Runs the pages of sandbox widgets (decision 0048). Off until the host says so: then a widget's card is its title and
   * what each state shows. A host turns it on only where a page in a frame cannot reach anything of the host's: its
   * own page has `frame-src 'none'`, and no native bridge is given to frames.
   */
  setSandboxWidgetsEnabled(enabled: boolean): void {
    if (this.disposed || enabled === this.sandboxWidgetsEnabled) return;
    this.sandboxWidgetsEnabled = enabled;
    if (this.renderedSemanticBoard) this.render(this.renderedSemanticBoard, this.renderedOperation);
  }

  /**
   * Changes whenever card positions or sizes may have changed. A render that
   * reused the previous layout (typically a slider frame) leaves it unchanged,
   * so hosts can skip re-measuring card bounds.
   */
  get layoutRevision(): number { return this.layoutRevisionCounter; }

  render(semanticBoard: SemanticBoardState | null, operation?: PlaybackOperation): void {
    this.annotationObserver?.disconnect();
    this.hiddenAnnotationTargets.clear();
    this.renderedSemanticBoard = semanticBoard;
    this.renderedOperation = operation;
    // Hidden and replaced cards leave the board the learner sees; a component card is drawn as its picture's kind
    // (decision 0032).
    const board = semanticBoard ? this.drawnBoard(semanticBoard) : semanticBoard;
    const teachingCameraChanged = this.cameraAuthority.observeRender(
      board?.board_id,
      operation?.operation_id,
    );
    // Parameter updates usually keep card dimensions and placement unchanged.
    // Try the current widths first; only reflow if semantic or measured sizes
    // changed. Avoid alternating intrinsic/final-width DOM measurements on
    // every slider frame, which also forced layout for unrelated math cards.
    const fit = board ? { cardFitWidth: this.cardFitWidth(), cardFitHeight: this.cardFitHeight() } : {};
    const regions = board && this.stepPlanning.active
      ? this.stepPlanning.regions(this.regionLayouts, board, operation?.step_id, this.planningStyle(), this.planningLimits()) : this.regionLayouts;
    // Text and formula cards depend only on the projection and layout inputs.
    // Interactive cards also depend on live host state (including widget permissions).
    const staticKey = board && Object.values(board.nodes).every(node =>
      node.kind === "math" || node.kind === "text" || node.kind === "note")
      ? JSON.stringify([board, operation, fit, regions, this.activeRegionId]) : undefined;
    // Batch style reads before any card writes. A host stylesheet can change
    // padding or line metrics independently of the semantic board.
    this.measurable = true;
    for (const [id, element] of this.nodeElements) {
      // A new projection may reuse every stored size (for example, only
      // focus changed). Do not commit it while those cards have no boxes.
      if (this.measurable && staticKey && staticKey !== this.staticProjectionKey && this.nodeMeasurements.has(id)) {
        const bounds = element.getBoundingClientRect();
        this.measurable = bounds.width > 0 && bounds.height > 0;
      }
      const previous = this.mathStyles.get(element);
      if (previous && previous !== mathMetrics(element, getComputedStyle(element))) {
        this.invalidateMath(element);
        this.nodeMeasurements.delete(id);
        this.staticProjectionKey = undefined;
      }
    }
    if (!teachingCameraChanged && board && staticKey && staticKey === this.staticProjectionKey && this.layout
      && this.annotationsVisible()) {
      this.board = board;
      this.operation = operation;
      if (operation?.action?.op === "board.create" && operation.action.node) {
        const created = this.nodeElements.get(operation.action.node.id);
        if (created) toggleClass(created, "active", false);
      }
      if (!this.pointer.hidden) this.pointer.hidden = true;
      this.renderPointer(board, this.layout, operation);
      return;
    }
    this.staticProjectionKey = undefined;
    const layoutOptions = { regions, equalsX: this.equalsX, ...fit };
    const semanticSizes = board ? JSON.stringify(Object.values(board.nodes).map(node =>
      [node.id, node.kind, measureSemanticNode(node, fit)])) : undefined;
    if (!teachingCameraChanged && board && this.board?.board_id === board.board_id
      && this.layout && this.layoutMeasuredSizes && semanticSizes === this.layoutSemanticSizes) {
      const candidate = computeBoardLayout(board, this.layoutMeasuredSizes, layoutOptions);
      if (JSON.stringify(candidate) === JSON.stringify(this.layout)) {
        // An edit can move the equals sign inside a card without resizing it.
        const priorEqualsX = { ...this.equalsX };
        const priorSizes = new Map([...this.nodeMeasurements].map(([id, measurement]) => [id, measurement.size]));
        const sizes = this.syncNodes(board, this.layout, fit.cardFitWidth, operation?.action, true);
        const unchanged = Object.keys(sizes).length === priorSizes.size && Object.entries(sizes).every(([id, size]) => {
          const prior = priorSizes.get(id);
          return prior && priorEqualsX[id] === this.equalsX[id]
            && Math.abs(prior.width - size.width) < .5 && Math.abs(prior.height - size.height) < .5;
        });
        if (unchanged) {
          this.board = board;
          this.operation = operation;
          this.pointer.hidden = true;
          this.positionNodes(this.layout);
          this.syncGroups(board, this.layout, operation?.action);
          this.renderConnections(board, this.layout);
          const annotated = this.drawAnnotations(board, this.layout);
          this.applySpotlight();
          this.renderPointer(board, this.layout, operation);
          if (this.measurable && annotated) this.staticProjectionKey = staticKey;
          return;
        }
      }
    }
    // While the learner holds the camera (North Star M1b), a new operation's reflow keeps the cards they look at still.
    // A host's exact view is of a place on the board, which stays where it is when cards move, also on the way there.
    const stableAnchor = (!teachingCameraChanged || this.cameraAuthority.learnerHeld) && this.cameraAuthority.followsCards && this.board?.board_id === board?.board_id
      ? this.captureReflowAnchor(board) : undefined;
    // The camera teaching left keeps its own cards still too, as a camera never held would.
    const heldBaseAnchor = this.cameraAuthority.learnerHeld && this.heldBaseCamera && this.board?.board_id === board?.board_id
      ? this.captureReflowAnchor(board, this.heldBaseCamera) : undefined;
    // A component card whose table the learner (not a lesson's operation, which the teaching camera frames) just
    // opened or closed: the card grew or shrank under its chart (decision 0034 修订 2), so it is brought into view.
    const tableToggled = !teachingCameraChanged && board && this.board?.board_id === board.board_id
      ? Object.keys(board.nodes).filter((id) => this.board?.nodes[id] && Boolean(board.nodes[id]!.component_table) !== Boolean(this.board.nodes[id]!.component_table))
      : [];
    if (this.board?.board_id !== board?.board_id) {
      this.lastAttentionTargets = []; this.lastFramedScene = undefined; this.numberLineWindows.clear();
      this.framedFocus = undefined;
      this.pendingCameraFocus = undefined;
      // Another board: what the hold kept of the last one does not apply to it (a release frames the host's targets).
      this.heldBaseCamera = undefined; this.heldTeachingFrame = undefined;
    }
    this.board = board ?? undefined;
    this.operation = operation;
    this.pointer.hidden = true;
    this.layoutRevisionCounter += 1;
    if (!board) { this.clearBoard(); return; }
    const provisionalLayout = computeBoardLayout(board, {}, layoutOptions);
    // Non-math cards report the width they were rendered at, which in a
    // teaching row may already be stretched to their column. Their layout
    // input width is their natural width instead.
    const intrinsicSizes = Object.fromEntries(Object.entries(
      this.syncNodes(board, provisionalLayout, fit.cardFitWidth, operation?.action),
    ).map(([id, size]) => {
      const node = board.nodes[id];
      return [id, node && node.kind !== "math"
        ? { width: measureSemanticNode(node, layoutOptions).width, height: size.height }
        : size];
    }));
    let measuredNodeSizes = intrinsicSizes;
    let layout = computeBoardLayout(board, measuredNodeSizes, layoutOptions);
    // Reading columns may narrow or stretch a card after its intrinsic-width
    // measurement. Measure heights at the final width, but keep each card's
    // intrinsic width as the layout input: feeding a stretched width back in
    // made a card look wider than its column and jump to a new band when a
    // later card widened that column.
    let measuredAt = Object.fromEntries(Object.entries(intrinsicSizes).map(([id, size]) => [id, size.width]));
    for (let pass = 0; pass < 3; pass += 1) {
      const changedWidth = Object.entries(measuredAt).some(([id, width]) =>
        Math.abs(width - (layout.nodes[id]?.width ?? width)) >= .5);
      if (!changedWidth) break;
      const remeasured = this.syncNodes(board, layout, fit.cardFitWidth, operation?.action, true);
      measuredAt = Object.fromEntries(Object.entries(remeasured).map(([id, size]) => [id, size.width]));
      measuredNodeSizes = Object.fromEntries(Object.entries(remeasured).map(([id, size]) => [id, {
        width: intrinsicSizes[id]?.width ?? size.width,
        height: size.height,
      }]));
      layout = computeBoardLayout(board, measuredNodeSizes, layoutOptions);
    }
    this.layout = layout;
    this.layoutMeasuredSizes = measuredNodeSizes;
    if (layout.reserved) this.stepPlanning.noteDrift(layout, measuredNodeSizes);
    this.scheduleStepPreparation();
    this.layoutSemanticSizes = semanticSizes;
    this.world.style.width = `${Math.max(1800, layout.bounds.x + layout.bounds.width + 300)}px`;
    this.world.style.height = `${Math.max(1200, layout.bounds.y + layout.bounds.height + 300)}px`;
    this.positionNodes(layout);
    this.syncGroups(board, layout, operation?.action);
    this.renderConnections(board, layout);
    const annotated = this.drawAnnotations(board, layout);
    this.applySpotlight();
    this.renderPointer(board, layout, operation);
    if (this.measurable && annotated) this.staticProjectionKey = staticKey;
    if (heldBaseAnchor && this.heldBaseCamera) {
      const current = layout.nodes[heldBaseAnchor.id];
      if (current) {
        this.heldBaseCamera = {
          panX: heldBaseAnchor.camera.panX + (heldBaseAnchor.x - current.x) * heldBaseAnchor.camera.scale,
          panY: heldBaseAnchor.camera.panY + (heldBaseAnchor.y - current.y) * heldBaseAnchor.camera.scale,
          scale: heldBaseAnchor.camera.scale,
        };
      }
    }
    if (stableAnchor) {
      const current = layout.nodes[stableAnchor.id];
      if (current) {
        const dx = (stableAnchor.x - current.x) * stableAnchor.camera.scale;
        const dy = (stableAnchor.y - current.y) * stableAnchor.camera.scale;
        if (Math.abs(dx) > .01 || Math.abs(dy) > .01) {
          this.panX = stableAnchor.camera.panX + dx;
          this.panY = stableAnchor.camera.panY + dy;
          this.scale = stableAnchor.camera.scale;
          const transition = this.world.style.transition;
          this.world.style.transition = "none";
          this.transform();
          // Commit compensation without animating a passive layout change.
          this.world.getBoundingClientRect();
          this.world.style.transition = transition;
          // A move that waits for a press to end was toward these cards: it goes where they are now.
          const waiting = this.interruptedGlide;
          if (waiting) {
            this.interruptedGlide = {
              panX: waiting.panX + (stableAnchor.x - current.x) * waiting.scale,
              panY: waiting.panY + (stableAnchor.y - current.y) * waiting.scale,
              scale: waiting.scale,
            };
          }
        }
      }
    }
    if (teachingCameraChanged) this.frameTeachingOperation(board, layout, operation);
    else if (tableToggled.length) this.revealGrownCards(tableToggled.map((id) => layout.nodes[id]).filter((rect): rect is Rect => Boolean(rect)));
  }

  /** The board as cards are drawn: hidden and replaced cards left out, component cards as their pictures. */
  private drawnBoard(semanticBoard: SemanticBoardState): SemanticBoardState {
    return presentComponentCards(visibleBoard(semanticBoard), {
      noSolution: ui(this.viewport, "无解"),
      ...Object.fromEntries(Object.entries(COMPONENT_PLOT_WORDS).map(([key, source]) => [key, ui(this.viewport, source)])),
    });
  }

  /**
   * The Steps of the lessons on the board, as far as they are delivered (`BrowserLessonSession.teachingSteps`), for
   * regions that ask for planning (`RegionLayoutConstraint.planning`, decision 0050). Give them before the render that
   * needs them. Nothing of them is shown: they only tell the layout how much room a Step will need.
   */
  setTeachingSteps(steps: TeachingProjection): void {
    if (!this.stepPlanning.setSteps(steps)) return;
    this.staticProjectionKey = undefined;
    // KaTeX's fonts load when a formula first needs them, and a formula measured before that is too narrow.
    for (const face of this.viewport.ownerDocument.fonts ?? []) {
      if (/^"?KaTeX_(Main|Math|Size[12]|AMS)/.test(face.family) && face.status === "unloaded") face.load().catch(() => undefined);
    }
    this.scheduleStepPreparation();
  }

  /** What planning did on this board, for local diagnosis: ids and numbers, no lesson content. */
  get stepPlanningDiagnostics(): StepPlanningDiagnostics { return this.stepPlanning.diagnostics; }

  private planningLimits(): CameraLimits {
    return { maximumScale: this.automaticCameraMaximumScale, lastResortScale: LAST_RESORT_SCALE };
  }

  /** What changes a card's size without changing its content. */
  private planningStyle(): string { return `${this.presentation}|${boardUiLocale(this.viewport)}|${this.cardFitWidth()}|${this.cardFitHeight()}`; }

  /** Plans the Steps that wait, one at a time between frames, so that a Step is ready before it plays. */
  private scheduleStepPreparation(): void {
    if (this.disposed || this.stepPreparation !== undefined || !this.stepPlanning.active) return;
    this.stepPreparation = this.hostWindow.setTimeout(() => {
      this.stepPreparation = undefined;
      if (!this.disposed && this.board && this.stepPlanning.prepareNext(this.regionLayouts, this.planningStyle(), this.planningLimits())) this.scheduleStepPreparation();
    }, 60);
  }

  /**
   * Sizes cards that are not on the board with the board's own drawing and measuring code, in a hidden, inert copy of
   * its viewport that is gone again before this returns: nothing is painted, and assistive technology and the host's
   * observers of the board never see it. Widgets have a fixed size, so no page of theirs is made, and images are sized
   * without loading them. Undefined when nothing can be measured (a hidden board).
   */
  private measureOffBoard(states: SemanticBoardState[], widths?: Record<string, number>): MeasuredNodeSizes | undefined {
    const parent = this.viewport.parentElement;
    if (!parent || !this.viewport.clientWidth) return undefined;
    const host = this.viewport.cloneNode(false) as HTMLElement;
    host.removeAttribute("id");
    host.setAttribute("aria-hidden", "true");
    host.inert = true;
    Object.assign(host.style, { position: "absolute", left: "0", top: "0", width: `${this.viewport.clientWidth}px`, height: `${this.viewport.clientHeight}px`,
      visibility: "hidden", pointerEvents: "none", contain: "strict", transition: "none" });
    parent.append(host);
    let mounted: MountedInfiniteBoard | undefined;
    try {
      mounted = mountInfiniteBoard(host, (id) => { const asset = this.resolveAsset(id); return asset && { ...asset, src: "data:," }; });
      setBoardUiLocale(host, boardUiLocale(this.viewport));
      const fit = { cardFitWidth: this.cardFitWidth(), cardFitHeight: this.cardFitHeight() };
      const largest: MeasuredNodeSizes = {};
      for (const state of states) {
        const sizes = mounted.view.sizeCards(state, fit, widths);
        if (!sizes) return undefined;
        for (const [id, size] of Object.entries(sizes)) {
          const known = largest[id];
          largest[id] = known ? { width: Math.max(known.width, size.width), height: Math.max(known.height, size.height) } : size;
        }
      }
      return largest;
    } finally {
      try { mounted?.destroy(); } finally { host.remove(); }
    }
  }

  /** `measureOffBoard`'s own board: the sizes of a state's cards, at `widths` or at each card's own width. */
  private sizeCards(state: SemanticBoardState, fit: { cardFitWidth?: number; cardFitHeight?: number }, widths?: Record<string, number>): MeasuredNodeSizes | undefined {
    const board = this.drawnBoard(state);
    const sizes: MeasuredNodeSizes = {};
    const drawn: SemanticBoardState = { ...board, nodes: {} };
    const rects: Record<string, Rect> = {};
    for (const node of Object.values(board.nodes)) {
      // A card that continues another, or is drawn on one, takes no room of its own.
      if (["annotates", "continues"].includes(node.placement?.relation ?? "") || (widths && widths[node.id] === undefined)) continue;
      const own = measureSemanticNode(node, fit);
      if (node.kind === SANDBOX_WIDGET_KIND) { sizes[node.id] = own; continue; }
      drawn.nodes[node.id] = node;
      rects[node.id] = { x: 0, y: 0, width: widths?.[node.id] ?? own.width, height: own.height };
    }
    this.measurable = true;
    Object.assign(sizes, this.syncNodes(drawn, { nodes: rects, groups: {}, attachments: {}, bounds: { x: 0, y: 0, width: 0, height: 0 } }, fit.cardFitWidth, undefined, Boolean(widths)));
    return this.measurable ? sizes : undefined;
  }

  /** A host may spotlight a card without explicitly activating its region. */
  private plannedRegion(targetIds: string[], board: SemanticBoardState): string | undefined {
    if (this.activeRegionId !== undefined) return this.activeRegionId;
    const action = this.operation?.action;
    for (const id of [...targetIds, action?.node?.id, action?.target?.node_id, ...this.spotlight, ...this.beatTargets, ...board.focus]) {
      if (id && board.nodes[id]) return board.nodes[id]!.region_id ?? "__legacy__";
    }
    return this.stepPlanning.regionForStep(this.operation?.step_id);
  }

  /** Select by playback position, including a commit with a Step id but no Beat id. */
  private plannedFrameFor(targetIds: string[]): PlannedCamera | undefined {
    const { layout, board, operation } = this;
    if (!layout?.reserved || !board) return undefined;
    const regionId = this.plannedRegion(targetIds, board);
    const region = regionId && this.regionLayouts[regionId];
    if (!regionId || !region || !region.planning) return undefined;
    const { width, height } = this.readViewport();
    const readingScale = Math.min(region.composition?.readingScale ?? .9, this.automaticCameraMaximumScale);
    const screen: PlannerScreen = { width, height, insets: this.viewportInsets, readingScale,
      minimumScale: readableMinimum(region.planning.minimumScale, readingScale), ...this.planningLimits() };
    const key = JSON.stringify([regionId, screen]);
    if (this.plannedCameras?.layout !== layout || this.plannedCameras.key !== key) {
      this.plannedCameras = { layout, key, frames: this.stepPlanning.frames(regionId, layout, screen) };
    }
    const { frames } = this.plannedCameras;
    const now = operation?.type === "step.commit"
      ? frames.map((frame) => frame.step).lastIndexOf(operation.step_id!)
      : frames.findIndex((frame) => frame.beats.includes(operation?.beat_id ?? ""));
    const current = frames[now];
    const holds = (frame: PlannedCamera) => frame.cards.some((id) => layout.nodes[id])
      && targetIds.every((id) => frame.cards.includes(id) || (!board.nodes[id] && Boolean(targetRect(board, layout, id))));
    if (current) {
      // An overflow frame may keep only an after-speech summary. Until it appears, frame the
      // revealed picture even on a phase boundary with no action or host focus request.
      const visible = current.visuals.filter((id) => layout.nodes[id]);
      const active = operation?.action?.target?.node_id;
      const speaking = operation?.phase === "during_speech";
      const missingVisual = visible.length && !visible.some((id) => current.cards.includes(id));
      const needsPicture = missingVisual && (speaking || !current.cards.some((id) => layout.nodes[id]));
      const modified = speaking && active && visible.includes(active) && current.missing.includes(active);
      if (!needsPicture && !modified && holds(current)) return current;
      const targets = modified ? [active] : needsPicture && !targetIds.length ? visible.slice(0, 1) : targetIds;
      if (targets.length && targets.every((id) => layout.nodes[id] && (current.cards.includes(id) || current.missing.includes(id)))) {
        const parts = targets.map((id) => layout.reserved?.[id] ?? layout.nodes[id]!);
        const detail = this.stepPlanning.detail(current, parts, layout, screen);
        if (detail) return { ...detail, cards: targets };
      }
    }
    // A jump may explicitly ask for the next frame before the playback operation changes.
    return targetIds.length ? frames.slice(now + 1).find(holds) : undefined;
  }

  private frameKey(frame: PlannedCamera): string {
    return JSON.stringify([frame.step, frame.beats, frame.cards, frame.camera]);
  }

  /** Moves the camera to a planned frame, and checks that it shows what the Beat needs. */
  private showPlannedFrame(frame: PlannedCamera, targetIds: string[]): void {
    const layout = this.layout!;
    this.plannedFrameKey = this.frameKey(frame);
    this.framedFocus = targetIds.filter((id) => layout.nodes[id]);
    this.lastFramedScene = unionRects(frame.parts);
    this.lastFramedBeat = this.operation?.beat_id;
    const { width, height } = this.readViewport();
    const revealed = frame.visuals.filter((id) => layout.nodes[id]);
    this.stepPlanning.noteFrame(this.operation?.beat_id ?? frame.beats[0]!, revealed.filter((id) =>
      !showsWhole([layout.nodes[id]!], frame.camera, { width, height, insets: this.viewportInsets })));
    const { panX, panY, scale } = frame.camera;
    if (panX === this.panX && panY === this.panY && scale === this.scale) return;
    this.panX = panX; this.panY = panY; this.scale = scale;
    this.transform();
  }

  /**
   * Keeps cards the learner just resized by an explicit switch (a component's table, decision 0034 修订 2) whole on
   * screen: the camera stays when they are; otherwise it moves, and zooms out only as far as needed, never in.
   */
  private revealGrownCards(rects: Rect[]): void {
    if (!rects.length || this.gesture.phase !== "idle") return;
    const viewport = this.readViewport();
    if (!(viewport.width > 0) || !(viewport.height > 0)) return;
    const current = this.getCameraState();
    if (shownWholeInFrame(rects, current, viewport, this.viewportInsets)) return;
    const fitted = planFocusCamera(rects, current, viewport, "detail", this.viewportInsets,
      Math.min(this.automaticCameraMinimumScale, current.scale), Math.min(this.automaticCameraMaximumScale, current.scale));
    // Never closer than the learner's view: past the automatic range, the card is only moved into view.
    const camera = fitted.scale > current.scale + 1e-6 ? planRevealCamera(unionRects(rects), current, viewport, this.viewportInsets) : fitted;
    this.interruptedGlide = undefined;
    this.panX = camera.panX;
    this.panY = camera.panY;
    this.scale = camera.scale;
    this.transform();
  }

  /**
   * Frames what a new playback operation is about: its declared focus, an
   * animation's visuals, a card it writes or points at, or the Beat's targets
   * an animation left out of frame once that animation has ended.
   */
  private frameTeachingOperation(board: SemanticBoardState, layout: BoardLayout, operation: PlaybackOperation | undefined): void {
    this.framingAnimation = Boolean(operation?.action?.animation);
    try {
      this.frameOperation(board, layout, operation);
    } finally {
      this.framingAnimation = false;
    }
  }
  private frameOperation(board: SemanticBoardState, layout: BoardLayout, operation: PlaybackOperation | undefined): void {
    // A planned Beat has its frame before it writes or points at anything, as soon as a card of the frame is shown.
    const planned = operation?.beat_id || operation?.type === "step.commit" ? this.plannedFrameFor([]) : undefined;
    if (planned && this.frameKey(planned) !== this.plannedFrameKey) {
      const shown = planned.cards.filter((id) => layout.nodes[id]);
      const rects = shown.map((id) => layout.nodes[id]!);
      if (this.resumeAutomaticCamera()) this.requestTeachingFocus(shown, rects, board);
      else this.holdTeachingFocus(shown, rects);
    }
    // The player gives the operation after an animation (whichever it is: the
    // phase's end, or the narration's end under external narration) only once
    // the animation has ended, so the Beat's targets it left out are framed
    // now, unless this operation frames something of its own.
    const pending = this.afterAnimation;
    const afterAnimation = pending && pending.beatId === operation?.beat_id && pending.boardId === board.board_id ? pending.targets : [];
    this.afterAnimation = undefined;
    this.animationFrameOwn = undefined;
    // End markers carry no new action. Last attention can belong to a different Step after a seek.
    if (planned && (operation?.type === "beat.end" || operation?.type === "step.commit")) return;
    const animatedTargets = operation?.action?.animation
      ? variableAnimationFocusTargets(board, operation.action.animation.variable)
      : [];
    // A host that renders the Beat's end first (a skip) frames them there.
    const declaredFocusTargets = cameraFocusTargets(
      operation,
      board.focus,
      afterAnimation.length ? afterAnimation : this.lastAttentionTargets,
    );
    const animationTargets = focusTargetsInRegion(board, animatedTargets, this.activeRegionId);
    const beatTargets = focusTargetsInRegion(board, this.beatTargets, this.activeRegionId);
    // An ended emphasis draws no attention, so it leaves what waits for the animation's end in place.
    const writesOrPoints = ["board.create", "board.revise", "board.emphasize", "teacher.point"].includes(operation?.action?.op ?? "")
      && !isEndedEmphasis(operation?.action);
    let requestedFocusTargets = animatedTargets.length
      ? animationFocusTargets(
          animationTargets,
          beatTargets,
          (targets) => this.readableTogether(targets, board, layout),
        )
      : declaredFocusTargets.length || writesOrPoints ? declaredFocusTargets : afterAnimation;
    let own: string[] | undefined;
    let deferred: string[] = [];
    const animation = operation?.action?.animation;
    // An animation plays when the player set its variable back to where it starts (not with reduced motion, nor
    // to the value it already has). While it plays, when the usual frame (with the Beat's other targets) would
    // not show the animated visuals that their own frame shows whole, the animated visuals are framed, and the
    // Beat's other targets wait for the animation's end (owner, 2026-11-29: PT-14, a card cut off while it
    // animated beside a new note). Otherwise the frame is the usual one.
    const plays = animation !== undefined && board.variables?.[animation.variable]?.value !== animation.to;
    if (plays && animationTargets.length && operation?.beat_id) this.lastAnimation = { beatId: operation.beat_id, boardId: board.board_id, targets: animationTargets };
    const outside = beatTargets.filter((id) => !animationTargets.includes(id));
    if (plays && animationTargets.length && outside.length) {
      const shared = animationTargets.filter((id) => beatTargets.includes(id));
      const animationOwn = shared.length ? shared : animationTargets;
      const viewport = this.readViewport();
      const rectsOf = (ids: string[]) => this.resolveFocusRects(focusTargetsInRegion(board, ids, this.activeRegionId), board, layout);
      const alone = this.planTeachingFrame(animationTargets, rectsOf(animationTargets), board, animationOwn).camera;
      const cutBy = (camera: CameraState) => animationTargets.some((id) => {
        const rects = rectsOf([id]);
        return insideViewport(rects, alone, viewport, this.viewportInsets) && !insideViewport(rects, camera, viewport, this.viewportInsets);
      });
      // The usual frame keeps the Step's card beside a small item (`planTeachingFrame`), unless the frame chosen
      // without it showed a card whole that this choice would cut: then the choice is that one. (When the frame
      // without the card keeps the animated card whole, the usual frame is that frame: the Step's card shown whole
      // is never left for another.)
      const usual = this.planTeachingFrame(requestedFocusTargets, rectsOf(requestedFocusTargets), board).camera;
      const plain = this.planTeachingFrame(requestedFocusTargets, rectsOf(requestedFocusTargets), board, this.beatTargets, false).camera;
      let cut = cutBy(usual);
      if (this.cutsShownCard(board, cutBy(plain) ? alone : plain, cut ? alone : usual)) cut = cutBy(plain);
      if (cut) {
        requestedFocusTargets = animationTargets;
        own = animationOwn;
        deferred = outside;
      }
    }
    const focusTargets = focusTargetsInRegion(board, requestedFocusTargets, this.activeRegionId);
    const focusRects = this.resolveFocusRects(focusTargets, board, layout);
    // Held by the learner (M1b), teaching moves on as if the frame were shown: only the camera stays.
    if (focusRects.length && (this.resumeAutomaticCamera() || this.holdTeachingFocus(focusTargets, focusRects, own))) {
      if (!this.cameraAuthority.learnerHeld) this.requestTeachingFocus(focusTargets, focusRects, board, own);
      if (own && operation?.operation_id) this.animationFrameOwn = { operationId: operation.operation_id, own };
      // Left-out targets the animation's frame already shows whole stay in it when they are asked for: a frame
      // showing the animated card and what is asked for is kept (`planTeachingFrame`).
      if (deferred.length && operation?.beat_id) this.afterAnimation = { beatId: operation.beat_id, boardId: board.board_id, targets: deferred };
    }
    else if (writesOrPoints) {
      const activeTarget = operation?.action?.op === "board.create" ? operation.action.node?.id : operation?.action?.target;
      const activeId = operation?.action?.op === "board.create"
        ? operation.action.node?.id
        : operation?.action?.target?.node_id
          ?? operation?.action?.target?.group_id
          ?? operation?.action?.target?.connection_id;
      // Resolve the card exactly as an explicit focus would (including its
      // controls), so pointing at a visual never frames it differently from
      // the Beat that focused it a moment earlier.
      const activeInRegion = Boolean(activeId && focusTargetsInRegion(board, [activeId], this.activeRegionId).length);
      const activeRects = activeInRegion ? this.resolveFocusRects([activeId!], board, layout) : [];
      if (!activeRects.length && activeInRegion && activeTarget) {
        const rect = targetRect(board, layout, activeTarget);
        if (rect) activeRects.push(rect);
      }
      if (activeRects.length && this.resumeAutomaticCamera()) {
        this.requestTeachingFocus(activeId ? [activeId] : [], activeRects, board);
      }
      else if (activeRects.length) this.holdTeachingFocus(activeId ? [activeId] : [], activeRects);
    }
  }

  /**
   * A teaching focus the learner hold keeps from the camera (M1b): kept for "back to the lesson", and teaching's own
   * state moves on as if it were shown (what the lesson last drew attention to). Not while a host holds the camera.
   */
  private holdTeachingFocus(targetIds: string[], rects: Rect[], own?: string[]): boolean {
    if (!this.cameraAuthority.learnerHeld || !rects.length) return false;
    this.framedFocus = undefined;
    if (targetIds.length) this.lastAttentionTargets = [...targetIds];
    this.heldTeachingFrame = {
      // Asked by an animation's own operation: planned as that operation plans it (`planTeachingFrame`).
      focus: { targets: [...targetIds], rects: [...rects], ...(own ? { own: [...own] } : {}), ...(this.framingAnimation ? { animation: true } : {}) },
      at: performance.now(),
    };
    return true;
  }

  private captureReflowAnchor(
    board: SemanticBoardState | null,
    camera: CameraState = this.getCameraState(),
  ): { id: string; x: number; y: number; camera: CameraState } | undefined {
    if (!board || !this.layout || this.gesture.phase !== "idle") return undefined;
    const width = this.viewport.clientWidth;
    const height = this.viewport.clientHeight;
    const visible = Object.entries(this.layout.nodes).filter(([id, rect]) => {
      if (!board.nodes[id]) return false;
      const x = camera.panX + rect.x * camera.scale;
      const y = camera.panY + rect.y * camera.scale;
      return x < width && y < height && x + rect.width * camera.scale > 0
        && y + rect.height * camera.scale > 0;
    });
    const focused = new Set(board.focus);
    visible.sort(([a, ra], [b, rb]) => {
      const priority = Number(focused.has(b)) - Number(focused.has(a));
      if (priority) return priority;
      const distance = (r: Rect) => Math.hypot(camera.panX + (r.x + r.width / 2) * camera.scale - width / 2,
        camera.panY + (r.y + r.height / 2) * camera.scale - height / 2);
      return distance(ra) - distance(rb);
    });
    const first = visible[0];
    return first ? { id: first[0], x: first[1].x, y: first[1].y, camera } : undefined;
  }

  setViewportInsets(insets: ViewportInsets): void {
    this.viewportInsets = { ...insets };
    this.resize();
  }

  /**
   * The width in screen pixels a card can take at most: the viewport less its insets, the teaching camera's
   * focus margins and a card's frame. A place-value chart too wide for it wraps into rows (decision 0025).
   * Undefined before the board has a size.
   */
  /** The height a card can take at most on this screen, as `cardFitWidth`. */
  private cardFitHeight(): number | undefined {
    const height = this.viewport.clientHeight;
    if (!height) return undefined;
    const inset = (value: number | undefined) => (Number.isFinite(value) ? Math.max(0, value!) : 0);
    const margin = Number.isFinite(this.viewportInsets.focusMargin) ? Math.max(0, this.viewportInsets.focusMargin!) : CAMERA_FOCUS_MARGIN;
    return Math.max(1, height - inset(this.viewportInsets.top) - inset(this.viewportInsets.bottom) - 2 * margin - 2 * CARD_FRAME.y);
  }

  private cardFitWidth(): number | undefined {
    const width = this.viewport.clientWidth;
    if (!width) return undefined;
    const inset = (value: number | undefined) => (Number.isFinite(value) ? Math.max(0, value!) : 0);
    const margin = Number.isFinite(this.viewportInsets.focusMargin) ? Math.max(0, this.viewportInsets.focusMargin!) : CAMERA_FOCUS_MARGIN;
    return Math.max(1, width - inset(this.viewportInsets.left) - inset(this.viewportInsets.right) - 2 * margin - 2 * CARD_FRAME.x);
  }

  /** A chart's rows at this screen's width; a change redraws it. */
  private placeValueBands(content: unknown, fitWidth: number | undefined): number[][] {
    return planPlaceValueChart(content, fitWidth === undefined ? {} : { fitWidth }).bands;
  }

  private trackViewport(): () => void {
    const win = this.hostWindow;
    const invalidate = () => {
      this.retryAnnotations();
      this.viewportBounds = undefined;
      this.visibleCamera = undefined;
      this.scheduleCameraNotifications();
    };
    // Origin can change without a resize (scroll, reflow, or a translated
    // ancestor). Keep frame sampling during motion and refresh on every press.
    const resize = typeof ResizeObserver === "function" ? new ResizeObserver(invalidate) : undefined;
    // A sibling can move the viewport without resizing any ancestor.
    const shifts = typeof PerformanceObserver === "function" && PerformanceObserver.supportedEntryTypes?.includes("layout-shift")
      ? new PerformanceObserver(invalidate) : undefined;
    shifts?.observe({ type: "layout-shift" });
    const containers: HTMLElement[] = [];
    const observePath = () => {
      movement.disconnect();
      resize?.disconnect();
      containers.length = 0;
      for (let node: HTMLElement | null = this.viewport; node; node = node.parentElement) {
        containers.push(node);
        resize?.observe(node);
        movement.observe(node, { attributes: true, attributeFilter: ["style", "class", "hidden"], childList: true });
      }
      // A later insertion need not touch any of the old ancestors.
      if (!this.viewport.isConnected) movement.observe(this.viewport.ownerDocument, { childList: true, subtree: true });
    };
    const movement = new MutationObserver(() => {
      if (containers.some((node, index) => node.parentElement !== (containers[index + 1] ?? null))) observePath();
      invalidate();
    });
    observePath();
    const motionEvents = ["transitionrun", "transitionend", "transitioncancel", "animationstart", "animationend", "animationcancel"];
    const moved = (event: Event) => {
      if (!containers.includes(event.target as HTMLElement)) return;
      invalidate();
    };
    const press = () => {
      this.viewportBounds = undefined;
      this.visibleCamera = undefined;
    };
    this.viewport.addEventListener("pointerdown", press, true);
    win.addEventListener("resize", invalidate);
    win.addEventListener("scroll", invalidate, true);
    win.visualViewport?.addEventListener("resize", invalidate);
    win.visualViewport?.addEventListener("scroll", invalidate);
    for (const type of motionEvents) win.addEventListener(type, moved, true);
    return () => {
      resize?.disconnect();
      movement.disconnect();
      shifts?.disconnect();
      this.viewport.removeEventListener("pointerdown", press, true);
      win.removeEventListener("resize", invalidate);
      win.removeEventListener("scroll", invalidate, true);
      win.visualViewport?.removeEventListener("resize", invalidate);
      win.visualViewport?.removeEventListener("scroll", invalidate);
      for (const type of motionEvents) win.removeEventListener(type, moved, true);
    };
  }

  private readViewport(reuseFrame = false): CameraSnapshot["viewport"] {
    const time = this.viewport.ownerDocument?.timeline?.currentTime;
    if (reuseFrame && this.viewportBounds && time != null && this.viewportTime === time) return this.viewportBounds;
    const { left, top, right, bottom, width, height } = this.viewport.getBoundingClientRect();
    this.viewportTime = time;
    return this.viewportBounds = Object.freeze({ left, top, right, bottom, width, height });
  }

  /** Returns the camera currently visible on screen, including CSS-transition frames. */
  getCameraState(): CameraState {
    if (this.publishing) return this.publishing.camera;
    const time = this.viewport.ownerDocument?.timeline?.currentTime;
    if (time == null) return this.readCamera();
    if (this.visibleCamera?.time !== time) this.visibleCamera = { time, camera: this.readCamera() };
    return { ...this.visibleCamera.camera };
  }

  private readCamera(): CameraState {
    const transform = this.hostWindow.getComputedStyle(this.world).transform;
    if (transform && transform !== "none") {
      const match2d = /^matrix\(([^)]+)\)$/.exec(transform);
      if (match2d) {
        const values = match2d[1]!.split(",").map(Number);
        if (values.length === 6 && values.every(Number.isFinite)) {
          return { panX: values[4]!, panY: values[5]!, scale: Math.hypot(values[0]!, values[1]!) };
        }
      }
      const match3d = /^matrix3d\(([^)]+)\)$/.exec(transform);
      if (match3d) {
        const values = match3d[1]!.split(",").map(Number);
        if (values.length === 16 && values.every(Number.isFinite)) {
          return { panX: values[12]!, panY: values[13]!, scale: Math.hypot(values[0]!, values[1]!) };
        }
      }
    }
    return { panX: this.panX, panY: this.panY, scale: this.scale };
  }

  private reachedTarget(camera: CameraState): boolean {
    // Older WebViews serialize large matrix translations with limited precision.
    return Math.abs(camera.panX - this.panX) < Math.max(.01, Math.abs(this.panX) * .000005)
      && Math.abs(camera.panY - this.panY) < Math.max(.01, Math.abs(this.panY) * .000005)
      && Math.abs(camera.scale - this.scale) < .0001;
  }

  /** A single immutable view for projection. Input can request fresh bounds after synchronous reflow. */
  getCameraSnapshot(freshViewport = false): CameraSnapshot {
    if (!freshViewport && this.publishing) return this.publishing;
    const camera = Object.freeze(this.getCameraState());
    const viewport = this.readViewport(!freshViewport);
    // A rounded matrix can match slightly before the real transition ends.
    // Immediate moves and reduced motion have no running transform to wait for.
    const settled = !this.gesture.isActive() && !this.interruptedGlide && this.reachedTarget(camera)
      && !this.transformRunning();
    return Object.freeze({ camera, viewport, settled });
  }

  private transformRunning(): boolean {
    if (typeof this.world.getAnimations !== "function") return this.transitionTimeout !== undefined;
    return this.world.getAnimations().some((animation) => "transitionProperty" in animation
      && animation.transitionProperty === "transform" && animation.playState === "running");
  }

  /** Replays the visible frame immediately. The first argument remains the camera state. */
  subscribeCamera(listener: CameraFrameListener): () => void {
    const existing = this.cameraListeners.has(listener);
    this.cameraListeners.add(listener);
    try {
      const snapshot = this.getCameraSnapshot();
      this.withSnapshot(snapshot, () => listener(snapshot.camera, snapshot));
      if (!snapshot.settled) this.followCamera();
    } catch (error) {
      if (!existing) this.cameraListeners.delete(listener);
      this.clearUnobservedMove();
      throw error;
    }
    return () => {
      this.cameraListeners.delete(listener);
      this.clearUnobservedMove();
    };
  }

  /** Once per completed movement, including immediate moves. No initial replay. */
  subscribeCameraSettled(listener: (snapshot: CameraSnapshot) => void): () => void {
    this.settledListeners.add(listener);
    const snapshot = this.getCameraSnapshot();
    // During an arrival callback the published frame can still describe the
    // previous destination even though a new move has already started.
    if (!this.cameraPending && (!snapshot.settled || !this.reachedTarget(snapshot.camera))) this.followCamera();
    return () => {
      this.settledListeners.delete(listener);
      this.clearUnobservedMove();
    };
  }

  private withSnapshot(snapshot: CameraSnapshot, notify: () => void): void {
    const previous = this.publishing;
    this.publishing = snapshot;
    try { notify(); } finally { this.publishing = previous; }
  }

  boardToViewport(point: BoardPoint): BoardPoint {
    return boardToViewportPoint(point, this.getCameraState());
  }

  viewportToBoard(point: BoardPoint): BoardPoint {
    return viewportToBoardPoint(point, this.getCameraState());
  }

  /**
   * Resolves lesson-owned objects under a student selection. This is a
   * read-only, on-demand query: normal lesson rendering never builds or walks
   * this index, so adding selection assistance cannot delay first playback.
   */
  queryBoardTargets(query: BoardTargetQuery): BoardTargetCandidate[] {
    if (!this.board || !this.layout
      || !Number.isFinite(query.bounds.x) || !Number.isFinite(query.bounds.y)
      || !Number.isFinite(query.bounds.width) || query.bounds.width <= 0
      || !Number.isFinite(query.bounds.height) || query.bounds.height <= 0) {
      return [];
    }
    const candidates: BoardTargetCandidate[] = [];
    const viewportRect = this.viewport.getBoundingClientRect();
    const domWorldRect = (element: Element): Rect | undefined => {
      const rect = element.getBoundingClientRect();
      if (![rect.left, rect.top, rect.width, rect.height].every(Number.isFinite)
        || rect.width <= 0 || rect.height <= 0) return undefined;
      const topLeft = this.viewportToBoard({
        x: rect.left - viewportRect.left,
        y: rect.top - viewportRect.top,
      });
      const bottomRight = this.viewportToBoard({
        x: rect.right - viewportRect.left,
        y: rect.bottom - viewportRect.top,
      });
      return {
        x: Math.min(topLeft.x, bottomRight.x),
        y: Math.min(topLeft.y, bottomRight.y),
        width: Math.abs(bottomRight.x - topLeft.x),
        height: Math.abs(bottomRight.y - topLeft.y),
      };
    };
    const push = (
      targetId: string,
      nodeId: string,
      bounds: Rect,
      zIndex: number,
      elementId?: string,
      description = describeBoardTarget(this.board!.nodes[nodeId] as Record<string, unknown>, elementId),
    ) => {
      const score = targetQueryScore(bounds, query);
      if (!score) return;
      candidates.push({
        target_id: targetId,
        node_id: nodeId,
        ...(elementId ? { element_id: elementId } : {}),
        ...description,
        world_bounds: bounds,
        ...score,
        z_index: zIndex,
      });
    };
    const nodes = Object.values(this.board.nodes);
    nodes.forEach((node, nodeIndex) => {
      const nodeBounds = this.layout!.nodes[node.id];
      if (!nodeBounds) return;
      push(node.id, node.id, nodeBounds, nodeIndex);
      const nodeElement = this.nodeElements.get(node.id);
      if (!nodeElement) return;
      for (const element of nodeElement.querySelectorAll<HTMLElement | SVGElement>(
        "[data-id], [data-oll-target-id]",
      )) {
        const elementId = element.dataset.ollTargetId ?? element.dataset.id;
        if (!elementId) continue;
        const bounds = domWorldRect(element);
        if (!bounds) continue;
        if (element.dataset.ollTargetKind === "table-cell") {
          push(
            elementId,
            node.id,
            bounds,
            nodeIndex + 1,
            elementId,
            {
              kind: "table-cell",
              label: element.dataset.ollTargetLabel,
              value: element.dataset.ollTargetValue,
            },
          );
        } else {
          push(elementId, node.id, bounds, nodeIndex + 1, elementId,
            describeBoardTarget(node as Record<string, unknown>, elementId, element.textContent ?? undefined));
          const objectId = element.dataset.scene3dObjectId;
          if (objectId) push(objectId, node.id, bounds, nodeIndex + 1, objectId);
        }
      }
    });
    const bestByTarget = new Map<string, BoardTargetCandidate>();
    for (const candidate of candidates) {
      const current = bestByTarget.get(candidate.target_id);
      if (!current || candidate.overlap > current.overlap
        || (candidate.overlap === current.overlap && candidate.distance < current.distance)) {
        bestByTarget.set(candidate.target_id, candidate);
      }
    }
    return rankBoardTargets([...bestByTarget.values()], query.limit);
  }

  setInputOwner(owner: BoardInputOwner): void {
    if (owner === this.inputOwner) return;
    this.inputOwner = owner;
    this.syncWidgetInput();
    if (owner !== "runtime") {
      // Another layer is taking pointer ownership: abort any in-flight board
      // gesture outright so a pending pan/pinch cannot keep moving the
      // camera (or later replay a deferred teaching focus) under new input.
      this.resetGesture();
      this.pendingCameraFocus = undefined;
      this.spacePanPointerId = undefined;
      this.finishVariableDrag();
      this.finishGestureStyles();
      this.resumeInterruptedGlide();
    }
  }

  getInputOwner(): BoardInputOwner { return this.inputOwner; }

  /**
   * True while the space-pan override is held. The ink runtime queries this
   * from its capture-phase pointerdown handler: space+left drags must bubble
   * to this view's pan gesture instead of starting an ink stroke. See
   * prepareBoardInput in packages/ink-runtime/src/runtime.ts.
   */
  isPanOverrideActive(): boolean { return this.spacePanHeld; }

  /** True while a pointer pans or pinches the board. */
  isGestureActive(): boolean { return this.gesture.isActive(); }

  /**
   * The ink layer leaves this press to the board while it owns the input: a drag from it pans and a second one
   * pinches, with a pen, a finger or a mouse. Call it from a capture-phase handler and let the event through.
   */
  takePointer(event: PointerEvent): void { this.releasedPresses.add(event); }

  /**
   * The ink layer took a press that draws or erases: a camera move running now stops where it is seen, so that the
   * stroke lies where it was drawn. Returns whether one was running. It goes on after `releaseCameraAfterInk`.
   */
  holdCameraForInk(visible?: CameraSnapshot): boolean {
    this.inkHoldsCamera = true;
    return this.interruptGlide(visible?.camera);
  }

  releaseCameraAfterInk(): void {
    if (!this.inkHoldsCamera) return;
    this.inkHoldsCamera = false;
    if (this.gesture.isActive()) return;
    // Another request took the camera meanwhile: the next move glides again.
    if (!this.interruptedGlide && this.cameraAuthority.layoutReframeAllowed) this.viewport.classList.remove("manual-navigation");
    this.resumeInterruptedGlide();
  }

  /**
   * Aborts any in-flight pan/pinch without changing input ownership. The ink
   * runtime calls this when a touch long-press resolves to marquee selection:
   * until the hold elapsed, the same finger was allowed to pan the board (its
   * events bubble while ink deliberates), and that pan must stop before
   * js-draw takes the pointer.
   */
  abortActiveGesture(): void {
    if (this.gesture.isActive()) this.beginManualNavigation();
    this.resetGesture();
    this.spacePanPointerId = undefined;
    this.finishGestureStyles();
    this.resumeInterruptedGlide();
    this.replayPendingCameraFocus();
  }

  private onKeyDown(event: KeyboardEvent): void {
    // Enter or Space on a focused card element taps it (decision 0023).
    const tapTarget = (event.key === "Enter" || event.key === " ") && event.target instanceof Element ? event.target.closest("[data-oll-tap]") : null;
    if (tapTarget && this.tapCard(tapTarget, "keyboard")) { event.preventDefault(); return; }
    // The arrow keys move a picture's grip a place at a time (decision 0049).
    const moved = event.target instanceof Element ? countersKey(event.target, event.key) : undefined;
    const movedCard = moved && (event.target as Element).closest<HTMLElement>(".board-node")?.dataset.id;
    if (moved && movedCard && this.cardTapHandler?.live(movedCard)) {
      event.preventDefault();
      event.stopPropagation();
      this.cardTapHandler.tap(movedCard, moved, "keyboard");
      return;
    }
    if (event.code !== "Space" || boardKeyboardTargetsTextInput(event.target)) return;
    // Keep space from re-triggering a toolbar control that still has focus.
    event.preventDefault();
    if (this.spacePanHeld) return;
    this.spacePanHeld = true;
    this.viewport.classList.add("space-panning");
  }
  private onKeyUp(event: KeyboardEvent): void {
    if (event.code === "Space") this.releaseSpacePan();
  }
  private releaseSpacePan(): void {
    this.spacePanHeld = false;
    this.viewport.classList.remove("space-panning");
    if (this.spacePanPointerId === undefined) return;
    // Abort a space-pan drag the moment space is released, like Figma/Miro.
    // Cancelling only this pointer keeps any concurrent touch gesture alive.
    this.lineGesturePointers.delete(this.spacePanPointerId);
    this.releaseBoardPointer(this.spacePanPointerId);
    this.gesture.handlePointer({ pointerId: this.spacePanPointerId, x: 0, y: 0, type: "cancel" });
    this.spacePanPointerId = undefined;
    if (!this.gesture.isActive()) {
      this.finishGestureStyles();
      this.resumeInterruptedGlide();
      this.replayPendingCameraFocus();
    }
  }

  /** Update UI labels in place without changing the camera, gestures, or lesson. */
  setLocale(locale: string): void {
    setBoardUiLocale(this.viewport, locale);
    // A component card's own words are in its drawing's content ("No solution"): draw it again in the new language.
    if (Object.values(this.renderedSemanticBoard?.nodes ?? {}).some((node) => node.kind === COMPONENT_KIND)) {
      this.render(this.renderedSemanticBoard, this.renderedOperation);
    }
  }

  setVariableInputHandler(handler: VariableInputHandler | undefined): void {
    if (!handler) this.finishVariableDrag();
    this.variableInputHandler = handler;
  }

  /**
   * The session's playback speed (`BrowserLessonSession.setSpeed`). A tap card's demonstration step animates over
   * `DEMONSTRATION_STEP_MS` divided by it, as long as the session gives the step (owner, 2026-11-27). A host that
   * changes the speed tells the board too; without it the board takes speed 1.
   */
  setPlaybackSpeed(speed: number): void {
    this.playbackSpeed = Number.isFinite(speed) && speed > 0 ? speed : 1;
  }

  setCardTapHandler(handler: CardTapHandler | undefined): void {
    this.cardTapHandler = handler;
    this.cardNotices.clear();
    this.cardRefusals.clear();
    this.cardSteps.clear();
    for (const nodeId of [...this.cardQueues.keys()]) this.stopCardSteps(nodeId);
  }

  /** Draws a slider's trades on a card one tap after another, after any it is still drawing. */
  private playCardSteps(nodeId: string, element: HTMLElement, content: Record<string, unknown>, steps: readonly BaseTenStep[], context: BaseTenTradeViewContext): boolean {
    if (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // With reduced motion the units are placed at once, as a tap's are.
      this.stopCardSteps(nodeId);
      return updateBaseTenTrade(element, content, context);
    }
    let queue = this.cardQueues.get(nodeId);
    if (!queue || queue.element !== element) {
      this.stopCardSteps(nodeId);
      queue = { element, frames: [], context };
      this.cardQueues.set(nodeId, queue);
    }
    queue.frames.push(...baseTenStepFrames(content, steps));
    queue.context = context;
    queue.then = undefined;
    if (queue.timer === undefined) this.nextCardStep(nodeId);
    return true;
  }

  private nextCardStep(nodeId: string): void {
    const queue = this.cardQueues.get(nodeId);
    if (!queue) return;
    const frame = queue.frames.shift();
    if (!frame) {
      this.cardQueues.delete(nodeId);
      if (queue.then) try { updateBaseTenTrade(queue.element, queue.then, queue.context); } catch { /* the next render redraws it */ }
      return;
    }
    let drawn = false;
    try { drawn = updateBaseTenTrade(queue.element, frame.content, { ...queue.context, step: frame.step }); } catch { drawn = false; }
    if (!drawn) { this.cardQueues.delete(nodeId); return; }
    queue.timer = setTimeout(() => {
      queue.timer = undefined;
      this.nextCardStep(nodeId);
    }, baseTenStepDelay(frame.step.tap, queue.frames[0]?.step.tap));
  }

  private stopCardSteps(nodeId: string): void {
    const queue = this.cardQueues.get(nodeId);
    if (queue?.timer !== undefined) clearTimeout(queue.timer);
    this.cardQueues.delete(nodeId);
  }

  /** A tap or Enter on a card element marked `data-oll-tap`; true when the card took it. */
  private tapCard(target: Element, input: ReturnType<typeof studentInputMethod>): boolean {
    const handler = this.cardTapHandler;
    const nodeId = target.closest<HTMLElement>(".board-node")?.dataset.id;
    const spec = (target as HTMLElement | SVGElement).dataset?.ollTap;
    if (!handler || !nodeId || !spec || !handler.live(nodeId)) return false;
    const [kind, placeText] = spec.split(":");
    // A counters component's piece (decision 0035 §5): the session turns the tap into the same change a control makes.
    if (this.board?.nodes[nodeId]?.kind === "counters") {
      const at = Number(placeText);
      if (!kind || !Number.isInteger(at) || at < 0) return false;
      this.countersTaps.set(nodeId, kind);
      handler.tap(nodeId, { kind, place: at }, input);
      this.countersTaps.delete(nodeId);
      return true;
    }
    const card = tapCardKind(this.board?.nodes[nodeId]?.kind);
    const place = Number(placeText);
    if (!card || !card.taps.includes(kind ?? "") || !Number.isInteger(place) || place < 0 || place >= card.places.length) return false;
    const tap = { kind: kind!, place } as CardTap;
    const piece = (target as HTMLElement | SVGElement).dataset.ollPiece;
    this.cardNotices.delete(nodeId);
    this.cardRefusals.delete(nodeId);
    this.cardSteps.set(nodeId, { tap: tap as BaseTenTap, ...(piece ? { piece } : {}) });
    const result = handler.tap(nodeId, tap, input);
    if ("refused" in result) {
      this.cardSteps.delete(nodeId);
      if (result.message) { this.cardNotices.set(nodeId, result.message); this.cardRefusals.set(nodeId, tap); }
      this.render(this.renderedSemanticBoard, this.renderedOperation);
    }
    return true;
  }

  setScene3dInputHandler(handler: Scene3dViewInputHandler | undefined): void {
    this.scene3dInputHandler = handler;
  }

  private readonly handleScene3dInput: Scene3dViewInputHandler = (nodeId, view, event) => {
    if (event.phase !== "start") {
      // Local view changes redraw the SVG before the host updates the board.
      const node = this.board?.nodes[nodeId];
      const element = this.nodeElements.get(nodeId);
      if (element && node?.emphasis?.length) this.syncNodeFragmentEmphasis(element, node);
    }
    return this.scene3dInputHandler?.(nodeId, view, event);
  };

  setScene3dViews(views: Record<string, Scene3dViewState>): void {
    this.scene3dViews = structuredClone(views);
  }

  /**
   * Pins logical course regions to host-selected board coordinates. Updating
   * these constraints reflows the board without creating a teaching-camera
   * request, so ordinary layout bookkeeping cannot steal the learner's view.
   */
  setRegionLayouts(layouts: Record<string, RegionLayoutConstraint>): void {
    if (JSON.stringify(layouts) === JSON.stringify(this.regionLayouts)) return;
    const viewportChanged = Object.keys({ ...this.regionLayouts, ...layouts }).some((key) =>
      this.regionLayouts[key]?.composition?.width !== layouts[key]?.composition?.width
      || this.regionLayouts[key]?.composition?.height !== layouts[key]?.composition?.height);
    this.regionLayouts = structuredClone(layouts);
    if (this.board) {
      this.render(this.board, this.operation);
      if (viewportChanged) this.resize();
    }
  }

  /** Limits automatic teaching-camera decisions to the currently playing course. */
  setActiveRegion(regionId: string | undefined): void {
    if (regionId === this.activeRegionId) return;
    this.activeRegionId = regionId;
    this.lastAttentionTargets = [];
    this.framedFocus = undefined;
    this.pendingCameraFocus = undefined;
    this.afterAnimation = undefined;
    this.lastFramedScene = undefined;
    // Another lesson plays: what the hold kept of the last one does not apply (a release frames this one).
    this.heldBaseCamera = undefined;
    this.heldTeachingFrame = undefined;
  }

  /**
   * How cards are drawn (North Star M1a). "card" (the default) draws each card in its frame with its kind in the
   * corner, as an editor needs. "stage" draws a played lesson as one open board: no frames, backgrounds, shadows or
   * corner tags, notes as marginal notes, and the spotlight (`setSpotlight`) dims what the lesson is not about.
   * Only paint changes: every card keeps its border width and padding, so boxes, layout, the camera and anything
   * anchored to a card (ink, docked controls) stay exactly where they are.
   */
  setPresentation(presentation: BoardPresentation): void {
    const next = presentation === "stage" ? "stage" : "card";
    if (this.presentation === next) return;
    this.presentation = next;
    toggleClass(this.viewport, "presentation-stage", this.presentation === "stage");
    this.applySpotlight();
  }

  /**
   * The cards a stage board spotlights (the session's `spotlightTargets`). In the active region (`setActiveRegion`),
   * other cards dim; cards of other regions recede further. An empty list, a list with no card of the active region,
   * or the "card" presentation dims nothing. A card's annotation follows its card; a group frame or connection
   * dims when none of its cards is spotlit.
   */
  setSpotlight(targetIds: readonly string[]): void {
    const next = [...new Set(targetIds)];
    if (next.length === this.spotlight.length && next.every((id, index) => id === this.spotlight[index])) return;
    this.spotlight = next;
    this.applySpotlight();
  }

  /**
   * The cards a stage board marks as a lesson's takeaway (B1, owner 2026-12-17): the cards its close names, once the
   * host says the lesson has reached them. Only math, text and note cards are marked (never a figure), and only on the
   * stage; a card with an emphasis mark keeps that mark instead.
   */
  setTakeaways(targetIds: readonly string[]): void {
    const next = new Set(targetIds);
    const current = this.takeaways ?? new Set<string>();
    if (next.size === current.size && [...next].every((id) => current.has(id))) return;
    this.takeaways = next;
    this.applySpotlight();
  }

  /** The spotlight state each card is drawn with: "lit", "dimmed", "receded", or none when nothing is dimmed. */
  getSpotlightStates(): Record<string, "lit" | "dimmed" | "receded"> {
    return Object.fromEntries([...this.nodeElements.keys()].flatMap((id) => {
      const state = this.spotlightStateOf(id);
      return state ? [[id, state]] : [];
    }));
  }

  private spotlightStateOf(id: string): "lit" | "dimmed" | "receded" | undefined {
    const board = this.board;
    if (this.presentation !== "stage" || !board || !this.spotlight.length) return undefined;
    const lit = new Set(this.spotlight.filter((target) => board.nodes[target]));
    const regionOf = (nodeId: string) => board.nodes[nodeId]?.region_id ?? "__legacy__";
    // With no region named as playing (a host that clears it between Steps), the spotlit cards' lessons are playing.
    const litRegions = new Set([...lit].map(regionOf));
    const inActive = (nodeId: string) => this.activeRegionId ? regionOf(nodeId) === this.activeRegionId : litRegions.has(regionOf(nodeId));
    if (![...lit].some(inActive)) return undefined;
    // An annotation (ink or neat math written on a card) follows its card.
    const anchorOf = (nodeId: string, seen = new Set<string>()): string => {
      const node = board.nodes[nodeId];
      const anchor = node?.placement?.relation === "annotates" ? node.placement.anchor : undefined;
      return typeof anchor === "string" && board.nodes[anchor] && !seen.has(anchor) ? anchorOf(anchor, seen.add(nodeId)) : nodeId;
    };
    const subject = anchorOf(id);
    if (lit.has(subject) || lit.has(id)) return "lit";
    return inActive(subject) ? "dimmed" : "receded";
  }

  private applySpotlight(): void {
    const board = this.board;
    const states = new Map<string, "lit" | "dimmed" | "receded" | undefined>();
    const stateOf = (id: string) => {
      if (!states.has(id)) states.set(id, this.spotlightStateOf(id));
      return states.get(id);
    };
    const mark = (element: Element, state: "lit" | "dimmed" | "receded" | undefined) => {
      toggleClass(element, "spot-dimmed", state === "dimmed");
      toggleClass(element, "spot-receded", state === "receded");
    };
    // A lit card carries spot-lit too (B1: the stage's focus accent is drawn from the spotlight itself), and a takeaway
    // card (setTakeaways) carries takeaway.
    const takeawayKinds = new Set(["math", "text", "note"]);
    for (const [id, element] of this.nodeElements) {
      const state = stateOf(id);
      mark(element, state);
      // Only the spotlight's own cards, never ink: an annotation that follows its lit card, or ink the spotlight names, is
      // not accented itself.
      toggleClass(element, "spot-lit", state === "lit" && this.spotlight.includes(id) && board?.nodes[id]?.kind !== "ink");
      toggleClass(element, "takeaway", this.presentation === "stage" && Boolean(this.takeaways?.has(id)) && takeawayKinds.has(String(board?.nodes[id]?.kind ?? "")));
    }
    // A frame or a line about several cards takes the strongest state among them.
    const strongest = (ids: string[]) => {
      const found = ids.map(stateOf);
      if (!found.length || found.some((state) => state === undefined || state === "lit")) return undefined;
      return found.includes("dimmed") ? "dimmed" as const : "receded" as const;
    };
    const membersOf = (id: string, seen = new Set<string>()): string[] => {
      if (!board || seen.has(id)) return [];
      seen.add(id);
      if (board.nodes[id]) return [id];
      const group = board.groups[id];
      if (group) return (group.members ?? []).flatMap((member: string) => membersOf(member, seen));
      const connection = board.connections[id];
      if (connection) return [connection.from, connection.to].flatMap((end) => {
        const endId = end?.node_id ?? end?.group_id ?? end?.connection_id;
        return endId ? membersOf(endId, seen) : [];
      });
      return [];
    };
    for (const [id, element] of this.groupElements) mark(element, strongest(membersOf(id)));
    for (const element of this.connections.querySelectorAll<SVGElement>(".connection-line[data-id]")) mark(element, strongest(membersOf(element.dataset.id!)));
    for (const element of this.connectionLabels.querySelectorAll<SVGElement>(".connection-label-badge[data-id]")) mark(element, strongest(membersOf(element.dataset.id!)));
    // Marks, links and highlights (decision 0046) with the cards they are drawn on.
    for (const element of this.world?.querySelectorAll<SVGElement>(":scope > svg.math-annotation-layer [data-nodes]") ?? []) {
      mark(element, strongest(element.dataset.nodes!.split(" ").flatMap((id) => membersOf(id))));
    }
  }

  /** The current Beat's own targets (focus, pointer, created cards), supplied by the host. */
  setBeatTargets(targetIds: string[], stepContext: string[] = []): void {
    this.beatTargets = [...targetIds];
    this.stepContextTargets = [...stepContext];
  }

  /** Sets a readability floor for ordinary automatic teaching-camera moves. */
  setAutomaticCameraMinimumScale(scale: number): void {
    if (!Number.isFinite(scale)) return;
    this.automaticCameraMinimumScale = Math.min(1, Math.max(.18, scale));
  }

  /**
   * Sets the zoom ceiling for automatic teaching-camera moves. Hosts pass a
   * value near their teaching layout's reading scale so a single diagram is
   * not magnified until its neighbours in the same row fall off screen.
   */
  setAutomaticCameraMaximumScale(scale: number): void {
    if (!Number.isFinite(scale)) return;
    this.automaticCameraMaximumScale = Math.min(1.3, Math.max(.18, scale));
  }

  getRegionBounds(regionId: string): Rect | undefined {
    const bounds = this.layout?.regions?.[regionId];
    return bounds ? { ...bounds } : undefined;
  }

  getRegionBoundsMap(): Record<string, Rect> {
    return structuredClone(this.layout?.regions ?? {});
  }

  getAttachmentBoundsMap(): Record<string, Rect> {
    return structuredClone(this.layout?.attachments ?? {});
  }

  /**
   * Adds a course-owned layer to the board's world coordinate space, on top of the cards, or behind everything
   * with `behind`.
   *
   * The layer inherits the exact same pan/zoom transform as lesson nodes,
   * connections, and plots. Interactive content must use this instead of
   * mounting a second full-viewport canvas with a separately synchronized
   * camera.
   */
  mountWorldLayer(layer: HTMLElement, options: { behind?: boolean } = {}): () => void {
    if (layer.ownerDocument !== this.viewport.ownerDocument) {
      throw new Error("Board world layers must belong to the viewport document");
    }
    layer.dataset.ollBoardWorldLayer = "";
    // A layer behind (lesson zones, North Star M1a) is drawn under the connections, groups and cards.
    if (options.behind) this.world.prepend(layer);
    else this.world.append(layer);
    return () => {
      delete layer.dataset.ollBoardWorldLayer;
      layer.remove();
    };
  }

  focusTargets(targetIds: string[]): void {
    if (!this.layout || !this.board || targetIds.length === 0) return;
    let activeTargets = focusTargetsInRegion(this.board, targetIds, this.activeRegionId);
    if (activeTargets.length === 0) return;
    // A host can request the entire Beat on a write, including an earlier
    // row's equation that a later math link will compare. Until that link,
    // treat the earlier row as Beat context, keeping the new write primary.
    const action = this.operation?.action;
    const written = action?.op === "board.create" ? action.node?.id : undefined;
    const stages = this.layout.teachingStages;
    if (written && stages && activeTargets.length > 1 && activeTargets.includes(written)
      && activeTargets.every(id => this.beatTargets.includes(id) && !PRIMARY_TEACHING_VISUAL_KINDS.has(this.board!.nodes[id]?.kind))
      && this.stageWidgets([written], this.board, this.layout).length) {
      activeTargets = activeTargets.filter(id => stages.stageOfNode[id] === stages.stageOfNode[written]);
    }
    const rects = this.resolveFocusRects(activeTargets, this.board, this.layout);
    if (rects.length === 0) return;
    if (!this.resumeAutomaticCamera()) {
      this.holdTeachingFocus(activeTargets, rects);
      return;
    }
    this.focusRects(activeTargets, rects, this.board);
  }

  /**
   * Moves the teaching camera to host-owned content mounted in board/world
   * coordinates, such as a pending learner question and its loading card.
   * This is an explicit one-shot request from the host; ordinary renders and
   * elapsed time never call it automatically. `parts` optionally lists the
   * cards inside `rect`, so floating UI beside an empty corner of it does not
   * push the frame aside.
   */
  focusWorldRect(
    rect: Rect,
    options: { exclusive?: boolean; framing?: "content" | "course"; parts?: Rect[] } = {},
  ): Rect | undefined {
    if (![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite)
      || rect.width <= 0 || rect.height <= 0) return undefined;
    const viewport = this.readViewport();
    const camera = planFocusCamera(
      [rect],
      { panX: this.panX, panY: this.panY, scale: this.scale },
      viewport,
      options.framing === "course" ? "course" : "detail",
      this.viewportInsets,
      this.automaticCameraMinimumScale,
      this.automaticCameraMaximumScale,
      options.parts?.length ? options.parts : undefined,
    );
    this.interruptedGlide = undefined;
    this.cameraAuthority.holdHostCamera(options.exclusive === true);
    this.lastFramedScene = undefined;
    this.panX = camera.panX;
    this.panY = camera.panY;
    this.scale = camera.scale;
    this.transform();
    return {
      x: -camera.panX / camera.scale,
      y: -camera.panY / camera.scale,
      width: viewport.width / camera.scale,
      height: viewport.height / camera.scale,
    };
  }

  /**
   * Shows exactly this rectangle of the board, centred, from wherever the learner left the camera: for host content
   * laid out in screens of its own (a worksheet's pages). Unlike `focusWorldRect` it plans nothing: the insets, the
   * automatic scale limits and what floats over the board do not change where it lands. `scale` replaces the scale
   * that fits the rectangle. A gesture on the board ends, and the camera glides from what is on screen.
   */
  showWorldRect(rect: Rect, options: { scale?: number; exclusive?: boolean } = {}): void {
    if (![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite)
      || rect.width <= 0 || rect.height <= 0) return;
    const view = this.viewport.getBoundingClientRect();
    if (!(view.width > 0 && view.height > 0)) return;
    const asked = options.scale !== undefined && Number.isFinite(options.scale) && options.scale > 0
      ? options.scale
      : Math.min(view.width / rect.width, view.height / rect.height);
    const scale = Math.min(BOARD_SCALE_MAX, Math.max(BOARD_SCALE_MIN, asked));
    this.interruptedGlide = undefined;
    this.abortActiveGesture();
    this.freezeAtVisibleCamera();
    this.cameraAuthority.holdHostCamera(options.exclusive === true, true);
    this.lastFramedScene = undefined;
    this.glideTo({
      panX: (view.width - rect.width * scale) / 2 - rect.x * scale,
      panY: (view.height - rect.height * scale) / 2 - rect.y * scale,
      scale,
    });
  }

  /**
   * Stops a running camera move where it is seen. The camera's own numbers are already the end of the move, so
   * whatever starts from them (a drag, the next move) would first jump there. Returns where it was going.
   */
  private freezeAtVisibleCamera(visible?: CameraState): CameraState | undefined {
    // Under manual navigation the camera has no transition: what is seen is where it is.
    if (this.viewport.classList.contains("manual-navigation")) return undefined;
    const seen = visible ?? this.getCameraState();
    const target = { panX: this.panX, panY: this.panY, scale: this.scale };
    if (this.reachedTarget(seen) && !this.transformRunning()) return undefined;
    this.panX = seen.panX;
    this.panY = seen.panY;
    this.scale = seen.scale;
    this.viewport.classList.add("manual-navigation");
    this.transform();
    return target;
  }

  /** Stops a running camera move for a press, to go on after it unless a newer request took the camera. */
  private interruptGlide(visible?: CameraState): boolean {
    const target = this.freezeAtVisibleCamera(visible);
    if (target) this.interruptedGlide = target;
    return target !== undefined;
  }

  /** Moves the camera with its transition, also right after manual navigation, which has none. */
  private glideTo(camera: CameraState): void {
    this.viewport.classList.remove("manual-navigation");
    // The browser must see the transition back on before the transform changes, or the camera would snap.
    void this.world.offsetWidth;
    this.panX = camera.panX;
    this.panY = camera.panY;
    this.scale = camera.scale;
    this.transform();
  }

  /** A press that stopped a camera move without moving the board: the move goes on to where it was going. */
  private resumeInterruptedGlide(): void {
    if (this.inkHoldsCamera) return;
    const target = this.interruptedGlide;
    this.interruptedGlide = undefined;
    if (target) this.glideTo(target);
    else if (this.cameraPending || this.lastFrame?.settled === false) this.scheduleCameraNotifications();
  }

  releaseHostCamera(): void {
    this.cameraAuthority.releaseHostCamera();
    // A learner hold (`setLearnerHold`) outlives the host's release, and so does its manual-navigation look.
    if (!this.cameraAuthority.learnerHeld) this.viewport.classList.remove("manual-navigation");
  }

  resize(): void {
    if (this.annotationObserver) this.retryAnnotations();
    this.viewportBounds = undefined;
    // A screen turned or resized may change a place-value chart's rows (decision 0025): draw the board again.
    if (this.board && this.layout && Object.values(this.board.nodes).some((node) => node.kind === "place_value_chart"
      && JSON.stringify(this.placeValueBands(node.content, this.cardFitWidth())) !== JSON.stringify(this.renderedPlaceValueBands.get(node.id)))) {
      this.render(this.renderedSemanticBoard, this.renderedOperation);
    }
    if (!this.layout || !this.board) return;
    if (!this.cameraAuthority.layoutReframeAllowed) {
      // Held by the learner: a camera never held would re-plan its frame for the new size, so the release does.
      if (this.cameraAuthority.learnerHeld) this.heldTeachingFrame = { layout: true, at: performance.now() };
      return;
    }
    this.reframeForNewSize();
  }

  private reframeForNewSize(): boolean {
    // A new size or new insets re-plan the frame: the frame held after an animation is not kept.
    this.reframingForLayout = true;
    try {
      return this.reframeForLayout();
    } finally {
      this.reframingForLayout = false;
    }
  }

  /** Frames what the current operation is about; false when nothing it could frame is shown. */
  private reframeForLayout(): boolean {
    if (!this.layout || !this.board) return false;
    const operationFocus = focusTargetsInRegion(
      this.board,
      this.operation?.action?.focus?.targets ?? [],
      this.activeRegionId,
    );
    const operationFocusRects = this.resolveFocusRects(operationFocus, this.board, this.layout);
    if (operationFocusRects.length) {
      this.focusRects(operationFocus, operationFocusRects, this.board);
      return true;
    }
    const activeTarget = this.operation?.action?.op === "board.create"
      ? this.operation.action.node?.id
      : this.operation?.action?.target;
    const activeId = this.operation?.action?.op === "board.create"
      ? this.operation.action.node?.id
      : this.operation?.action?.target?.node_id
        ?? this.operation?.action?.target?.group_id
        ?? this.operation?.action?.target?.connection_id;
    const activeInRegion = Boolean(activeId && focusTargetsInRegion(this.board, [activeId], this.activeRegionId).length);
    const activeRects = activeInRegion ? this.resolveFocusRects([activeId!], this.board, this.layout) : [];
    if (!activeRects.length && activeInRegion && activeTarget) {
      const rect = targetRect(this.board, this.layout, activeTarget);
      if (rect) activeRects.push(rect);
    }
    if (activeRects.length) {
      this.focusRects(activeId ? [activeId] : [], activeRects, this.board);
      return true;
    }
    const priorTargets = focusTargetsInRegion(this.board, this.lastAttentionTargets, this.activeRegionId);
    const priorRects = this.resolveFocusRects(priorTargets, this.board, this.layout);
    if (priorRects.length) {
      // While an animation plays in its own frame, its visuals stay that frame's own.
      const animationOwn = this.animationFrameOwn?.operationId === this.operation?.operation_id ? this.animationFrameOwn?.own : undefined;
      this.focusRects(priorTargets, priorRects, this.board, animationOwn);
      return true;
    }
    const boardFocus = focusTargetsInRegion(this.board, this.board.focus, this.activeRegionId);
    const focusRects = this.resolveFocusRects(boardFocus, this.board, this.layout);
    if (!focusRects.length) return false;
    this.focusRects(boardFocus, focusRects, this.board);
    return true;
  }

  fit(): void {
    if (!this.layout) return;
    this.interruptedGlide = undefined;
    const camera = planFocusCamera(
      [this.layout.bounds],
      { panX: this.panX, panY: this.panY, scale: this.scale },
      this.readViewport(),
      "overview",
      this.viewportInsets,
    );
    this.scale = camera.scale;
    this.panX = camera.panX;
    this.panY = camera.panY;
    this.transform();
  }

  zoomBy(factor: number): void {
    // A host's zoom control is the learner moving the board (North Star M1b); without the hold, unchanged.
    this.markLearnerMove();
    this.zoomAt(factor, this.viewport.clientWidth / 2, this.viewport.clientHeight / 2);
  }

  /**
   * North Star M1b, off by default. While on, the learner moving the board (a pan, the wheel, a pinch, the host's
   * `zoomBy`) holds the camera where they put it: teaching operations, Beats and Steps no longer take it back, until
   * the host calls `releaseLearnerHold` (its "back to the lesson" control, a seek, a new question). Moving a number
   * line, drawing, selecting or pressing without moving the board does not hold it.
   */
  setLearnerHold(enabled: boolean): void {
    if (!this.cameraAuthority.setLearnerHold(enabled)) return;
    this.heldTeachingFrame = undefined;
    this.heldBaseCamera = undefined;
    this.pendingLearnerFollow = undefined;
    this.learnerHoldChanged(false);
  }

  /** Whether the learner holds the camera (`setLearnerHold`). */
  isLearnerHeld(): boolean {
    return this.cameraAuthority.learnerHeld;
  }

  /**
   * When (`performance.now()`) the hold last kept a framing from the camera, or undefined when it kept none: a host
   * holding frames of its own back compares it with theirs to replay the latest one.
   */
  heldTeachingFrameTime(): number | undefined {
    return this.cameraAuthority.learnerHeld ? this.heldTeachingFrame?.at : undefined;
  }

  /** Called with true when the learner takes the camera and false when the hold ends. */
  subscribeLearnerHold(listener: (held: boolean) => void): () => void {
    this.learnerHoldListeners.add(listener);
    return () => this.learnerHoldListeners.delete(listener);
  }

  /**
   * Ends the learner hold (and any host hold) so teaching frames the camera again. With `reframe`, the camera frames
   * the lesson now:
   * - from where teaching left the camera when the learner took it (kept with its cards through reflows), the latest
   *   framing the hold kept from it: a teaching focus (an operation's, a host's, a finished animation's) or a re-plan
   *   for a new size; with none, that camera;
   * - when the hold kept nothing of the lesson playing now (another region or board began meanwhile), or it was not
   *   held: `targets` when any is shown in the active region, then what the current operation is about, then
   *   `fallbackRect` (the host's frame of the lesson playing, framed as a course).
   * Pressed while a gesture is on the board, the reframe runs when it ends, unless the learner moves the board again
   * first (the hold is then back as it was). Returns whether the learner held the camera.
   */
  releaseLearnerHold(options: { reframe?: boolean; targets?: readonly string[]; fallbackRect?: Rect } = {}): boolean {
    const held = this.cameraAuthority.releaseLearnerHold();
    const follow: LearnerFollow = {
      ...(this.heldTeachingFrame ? { frame: this.heldTeachingFrame } : {}),
      ...(held && this.heldBaseCamera ? { base: this.heldBaseCamera } : {}),
      targets: [...options.targets ?? []],
      ...(options.fallbackRect ? { fallbackRect: options.fallbackRect } : {}),
    };
    this.heldTeachingFrame = undefined;
    this.heldBaseCamera = undefined;
    this.pendingLearnerFollow = undefined;
    this.viewport.classList.remove("manual-navigation");
    this.lastFramedScene = undefined;
    if (held) this.learnerHoldChanged(false);
    if (!options.reframe || !this.layout || !this.board) return held;
    if (this.gesture.phase !== "idle") this.pendingLearnerFollow = follow;
    else this.followLesson(follow);
    return held;
  }

  private followLesson(follow: LearnerFollow): void {
    if (!this.layout || !this.board) return;
    this.showWholeNumberLines();
    const { frame, base } = follow;
    if (base || frame) {
      // The planner keeps a frame that already fits, and a scale it can: it starts where a camera never held is.
      // Across a change of board or lesson there is no such camera, and it starts from the current one.
      this.interruptedGlide = undefined;
      if (base) {
        this.panX = base.panX;
        this.panY = base.panY;
        this.scale = base.scale;
      }
      let framed = false;
      if (frame && "layout" in frame) framed = this.reframeForNewSize();
      else if (frame) {
        this.framingAnimation = frame.focus.animation === true;
        try {
          framed = this.focusOn(frame.focus.targets, frame.focus.own) || this.focusOnRects(frame.focus);
        } finally {
          this.framingAnimation = false;
        }
      }
      if (framed || base) {
        this.transform();
        return;
      }
    }
    if (this.focusOn(follow.targets) || this.reframeForLayout()) return;
    if (follow.fallbackRect) this.focusWorldRect(follow.fallbackRect, { framing: "course" });
  }

  /** Frames targets shown in the active region, as they are laid out now. */
  private focusOn(targetIds: string[], own?: string[]): boolean {
    if (!this.layout || !this.board) return false;
    const targets = focusTargetsInRegion(this.board, targetIds, this.activeRegionId);
    const rects = this.resolveFocusRects(targets, this.board, this.layout);
    if (rects.length === 0) return false;
    this.focusRects(targets, rects, this.board, own);
    return true;
  }

  /** A held focus whose targets no longer resolve (a connection, a part of a card): the rects it was asked with. */
  private focusOnRects(focus: HeldTeachingFocus): boolean {
    if (!this.board || !focus.rects.length) return false;
    this.focusRects(focus.targets, focus.rects, this.board, focus.own);
    return true;
  }

  private markLearnerMove(): void {
    const interrupted = this.interruptedGlide;
    this.interruptedGlide = undefined;
    this.cameraAuthority.leaveExactView();
    if (!this.cameraAuthority.learnerHoldAvailable) return;
    this.beginManualNavigation();
    if (!this.cameraAuthority.beginLearnerNavigation()) return;
    // Moving on in a gesture during which "back to the lesson" was pressed: the hold is back as it was.
    const follow = this.pendingLearnerFollow;
    this.pendingLearnerFollow = undefined;
    // Where teaching set the camera (an animation toward it may still be running): where a camera never held ends.
    // A press stops such an animation where it is seen, so its end is kept apart.
    this.heldBaseCamera = follow ? follow.base : interrupted ?? { panX: this.panX, panY: this.panY, scale: this.scale };
    this.heldTeachingFrame = follow?.frame;
    // A teaching focus waiting for the gesture is kept as the framing the hold held back, the latest one. What waits
    // for an animation's end stays: the hold keeps that frame too when the animation ends.
    const pending = this.takePendingCameraFocus();
    if (pending) this.holdTeachingFocus(pending.targetIds, pending.rects, pending.own);
    this.learnerHoldChanged(true);
  }

  private learnerHoldChanged(held: boolean): void {
    for (const listener of [...this.learnerHoldListeners]) listener(held);
  }

  dispose(): void {
    disposeBoardUiLocale(this.viewport);
    this.disposed = true;
    this.viewport.ownerDocument.fonts?.removeEventListener("loadingdone", this.handleFontsLoaded);
    if (this.fontReflowFrame !== undefined) this.hostWindow.cancelAnimationFrame(this.fontReflowFrame);
    if (this.plotRemeasureTimer !== undefined) this.hostWindow.clearTimeout(this.plotRemeasureTimer);
    if (this.stepPreparation !== undefined) this.hostWindow.clearTimeout(this.stepPreparation);
    for (const element of this.nodeElements.values()) disposeNodeView(element);
    this.viewport.removeEventListener("wheel", this.handleWheel);
    this.viewport.removeEventListener("pointerdown", this.handlePointerDown);
    this.viewport.removeEventListener("lostpointercapture", this.handleLostCapture);
    this.viewport.removeEventListener("contextmenu", this.handleContextMenu);
    this.hostWindow.removeEventListener("pointermove", this.handlePointerMove);
    this.hostWindow.removeEventListener("pointerup", this.handlePointerUp);
    this.hostWindow.removeEventListener("pointercancel", this.handlePointerCancel);
    this.hostWindow.removeEventListener("keydown", this.handleKeyDown);
    this.hostWindow.removeEventListener("keyup", this.handleKeyUp);
    this.hostWindow.removeEventListener("blur", this.handleWindowBlur);
    this.cameraAuthority.reset();
    if (this.cameraFrame !== undefined) this.hostWindow.cancelAnimationFrame(this.cameraFrame);
    this.resetGesture();
    this.pendingCameraFocus = undefined;
    this.spacePanHeld = false;
    this.spacePanPointerId = undefined;
    this.finishVariableDrag();
    this.variableInputHandler = undefined;
    this.scene3dInputHandler = undefined;
    this.regionLayouts = {};
    this.activeRegionId = undefined;
    this.stopViewportTracking();
    this.annotationObserver?.disconnect();
    this.hiddenAnnotationTargets.clear();
    this.annotationTargets.clear();
    if (this.annotationFrame !== undefined) this.hostWindow.cancelAnimationFrame(this.annotationFrame);
    this.settledListeners.clear();
    clearTimeout(this.transitionTimeout);
    this.world.removeEventListener("transitionstart", this.handleCameraTransitionStart);
    this.world.removeEventListener("transitioncancel", this.handleCameraTransitionEnd);
    this.world.removeEventListener("transitionend", this.handleCameraTransitionEnd);
    this.cameraListeners.clear();
    this.learnerHoldListeners.clear();
    this.finishGestureStyles();
    this.viewport.classList.remove("manual-navigation", "space-panning", "presentation-stage");
  }

  private clearBoard(): void {
    this.annotationTargets.clear();
    for (const element of this.nodeElements.values()) disposeNodeView(element);
    this.nodes.replaceChildren(); this.groups.replaceChildren(); this.connections.replaceChildren(); this.connectionLabels.replaceChildren();
    this.world.querySelector(":scope > svg.math-annotation-layer")?.remove();
    this.nodeElements.clear(); this.nodeContentSignatures.clear(); this.numberLineWindows.clear(); this.inkShownStrokes.clear(); this.plotsAwaitingRemeasure.clear(); this.nodeMeasurements.clear(); this.groupElements.clear(); this.blockElements.clear(); for (const id of Object.keys(this.equalsX)) delete this.equalsX[id]; this.layout = undefined; this.layoutMeasuredSizes = undefined; this.layoutSemanticSizes = undefined;
    this.lastAttentionTargets = [];
    this.lastFramedScene = undefined;
  }

  private syncNodes(
    board: SemanticBoardState, layout: BoardLayout, fitWidth: number | undefined,
    action?: CanonicalAction, constrainWidth = false,
  ): MeasuredNodeSizes {
    const activeCreateId = action?.op === "board.create" ? action.node?.id : undefined;
    // Writing revised to show more of its strokes draws just the new ones.
    const activeReviseId = action?.op === "board.revise" ? action.target?.node_id : undefined;
    const arrivingFocus = action?.op === "board.focus" ? new Set(action.focus?.targets ?? []) : undefined;
    const variableValues = Object.fromEntries(Object.entries(board.variables ?? {}).map(
      ([alias, variable]) => [alias, variable.value],
    ));
    const measured: MeasuredNodeSizes = {};
    const dirty: Array<{
      id: string; element: HTMLElement; key: string; math: boolean; annotation: boolean;
      provisional: Rect; fixedVisualSize: boolean; mathWidth?: number;
    }> = [];
    for (const [id, element] of this.nodeElements) {
      if (board.nodes[id]) continue;
      disposeNodeView(element);
      element.remove(); this.nodeElements.delete(id); this.nodeContentSignatures.delete(id); this.plotsAwaitingRemeasure.delete(id); this.nodeMeasurements.delete(id);
    }
    let widgetCount = 0;
    for (const node of Object.values(board.nodes)) {
      const kind = String(node.kind ?? "text");
      const fixedVisualSize = kind === "geometry" || kind === "scene3d" || kind === SANDBOX_WIDGET_KIND
        || (kind === "diagram" && Array.isArray(node.content?.elements))
        || (node.placement?.relation === "annotates" && node.content?.annotation !== undefined)
        // Ink kept at the size it was drawn is exactly that size.
        || (kind === "ink" && inkDrawnSize(node.content) !== undefined);
      let element = this.nodeElements.get(node.id);
      const created = !element;
      if (!element) {
        element = document.createElement("article");
        element.dataset.id = node.id;
        element.dataset.instanceId = `node-instance-${++this.nodeInstanceSequence}`;
        this.nodeElements.set(node.id, element);
        this.nodes.append(element);
      }
      if (!created && element.dataset.kind !== kind) disposeNodeView(element);
      const classes = ["board-node", `kind-${kind}`];
      if (node.placement?.relation === "annotates") classes.push("annotation");
      if (kind === "ink" && inkDrawnSize(node.content)) classes.push("drawn");
      if (layout.blocks?.[node.id] || (node.placement?.relation === "continues" && layout.blocks)) classes.push("continued");
      if (created && node.id === activeCreateId) classes.push("active");
      if (board.focus.includes(node.id)) classes.push("focused");
      if (arrivingFocus?.has(node.id)) classes.push("focus-arrive");
      const emphasis = emphasisClassName(latestEmphasis(node));
      if (emphasis) classes.push(emphasis);
      syncCardClasses(element, classes);
      if (element.dataset.kind !== kind) element.dataset.kind = kind;
      // The corner tag names a tape picture drawn on a counters card by what it is (decision 0036), not "counters".
      const tag = kind === "counters" ? tapeCardTag(node.content) : kind === "number_line" ? numberLineCardTag(node.number_line_view) : kind === SANDBOX_WIDGET_KIND ? "demo" : undefined;
      if (element.dataset.tag !== tag) {
        if (tag) element.dataset.tag = tag;
        else delete element.dataset.tag;
      }
      if (element.dataset.plotViewScope !== board.board_id) element.dataset.plotViewScope = board.board_id;
      const plotAnimation = kind === "plot" ? plotSampleAnimation(node.content ?? {}, action?.animation) : undefined;
      // Fixed geometry is independent of the immutable page and the current clock sample.
      // The view compares those separately without serializing the HTML on each tick.
      if (kind === SANDBOX_WIDGET_KIND) {
        const atCapacity = this.sandboxWidgetsEnabled && ++widgetCount > SANDBOX_WIDGET_LIMITS.liveFrames;
        syncSandboxWidget(element, node.content as unknown as SandboxWidgetContent, {
          boardId: board.board_id, enabled: this.sandboxWidgetsEnabled && !atCapacity, atCapacity,
          navigating: this.widgetsNavigating(), gestureActive: this.gesture.isActive(),
        });
      }
      const signature = kind === SANDBOX_WIDGET_KIND ? SANDBOX_WIDGET_KIND : nodeContentSignature(node)
        + JSON.stringify(kind === "scene3d" ? this.scene3dViews[node.id] ?? null : null)
        + (kind === "plot" ? plotVariableSignature(node, variableValues) + JSON.stringify(plotAnimation ?? null) : "")
        + (kind === "scene3d" ? scene3dVariableSignature(node, variableValues) : "")
        + (kind === "base_ten_trade" ? JSON.stringify([this.cardTapHandler?.live(node.id) ?? false, this.cardNotices.get(node.id) ?? ""]) : "")
        + (kind === "place_value_chart" ? JSON.stringify([this.cardTapHandler?.live(node.id) ?? false, this.cardNotices.get(node.id) ?? "", this.placeValueBands(node.content, fitWidth)]) : "")
        + (kind === "place_value_trade" ? JSON.stringify([this.cardTapHandler?.live(node.id) ?? false, this.cardNotices.get(node.id) ?? "", this.cardRefusals.get(node.id) ?? null]) : "")
        + (kind === "make_ten" ? JSON.stringify([this.cardTapHandler?.live(node.id) ?? false, this.cardNotices.get(node.id) ?? "", this.cardRefusals.get(node.id) ?? null]) : "")
        + (kind === "place_value_times_ten" ? JSON.stringify([this.cardTapHandler?.live(node.id) ?? false, this.cardNotices.get(node.id) ?? "", this.cardRefusals.get(node.id) ?? null]) : "")
        + (kind === "place_value_compare" ? JSON.stringify([this.cardTapHandler?.live(node.id) ?? false, this.cardNotices.get(node.id) ?? "", this.cardRefusals.get(node.id) ?? null]) : "")
        + (kind === "counters" ? JSON.stringify([this.cardTapHandler?.live(node.id) ?? false, this.cardTapHandler !== undefined]) : "");
      if (this.nodeContentSignatures.get(node.id) !== signature) {
        if (kind === "math" || this.mathStyles.has(element)) this.invalidateMath(element);
        let updated = kind === SANDBOX_WIDGET_KIND;
        if (kind === "plot") {
          try { updated = updatePlotExplorer(element, node, variableValues, plotAnimation); }
          catch { /* Recreate the plot if an incremental update cannot render. */ }
        }
        if (kind === "scene3d") {
          try {
            updated = updateScene3d(element, node, this.scene3dViews[node.id],
              variableValues, this.handleScene3dInput);
          } catch { /* Recreate through the existing static fallback on failure. */ }
        }
        // The teaching instruments (decision 0049) update in place, so their pieces move and a button keeps its focus.
        const countersState = kind === "counters" ? { live: this.cardTapHandler?.live(node.id) ?? false, tappable: this.cardTapHandler !== undefined } : undefined;
        if (countersState) {
          const tapped = this.countersTaps.get(node.id);
          try { updated = updateCounters(element, node.content ?? {}, countersContext(element, { ...countersState, ...(tapped ? { tapped } : {}) })); } catch { updated = false; }
        }
        // The trading mat updates in place, so every unit keeps its identity and a tap animates.
        const cardContext = kind === "base_ten_trade" ? {
          applyEmphasis: (target: Element, id: string) => applyEmphasisClass(target, latestEmphasis(node, id)),
          live: this.cardTapHandler?.live(node.id) ?? false,
          notice: this.cardNotices.get(node.id) ?? "",
        } : undefined;
        const cardFrame = cardContext ? JSON.stringify([node.role, node.content?.title, node.content?.label, node.content?.caption, node.content?.columns]) : "";
        if (cardContext && this.cardFrames.get(node.id) === cardFrame) {
          let step = this.cardSteps.get(node.id);
          this.cardSteps.delete(node.id);
          // A demonstration tap animates like a learner's, once per lesson action, at a demonstration step's pace.
          let lessonTap = false;
          if (!step && action?.op === "card.tap" && action.tap && action.target?.node_id === node.id && this.cardLessonTaps.get(node.id) !== action.action_id) {
            step = { tap: action.tap as BaseTenTap };
            lessonTap = true;
            this.cardLessonTaps.set(node.id, action.action_id);
          }
          // A slider's trades (amendment 4) animate one tap after another, as the taps do.
          const slid = this.cardTapHandler?.takeSteps?.(node.id) ?? [];
          const content = node.content ?? {};
          const queue = this.cardQueues.get(node.id);
          if (!step && slid.length && matKey(slid.at(-1)!.mat) === matKey(baseTenMat(content))) {
            try { updated = this.playCardSteps(node.id, element, content, slid, cardContext); } catch { updated = false; }
          } else if (!step && queue && queue.element === element) {
            // Still drawing a slider's trades: what came after them (the task ended, the next practice pile
            // arrived) is drawn once they are, so the last trade is never cut short.
            queue.context = cardContext;
            queue.then = content;
            updated = true;
          } else {
            this.stopCardSteps(node.id);
            const pace = lessonTap ? { demonstrationMs: demonstrationStepMs(this.playbackSpeed) } : {};
            try { updated = updateBaseTenTrade(element, content, { ...cardContext, ...(step ? { step } : {}), ...pace }); } catch { updated = false; }
          }
        }
        // The place-value chart updates in place too, so a disk drawn stays and a new one pops in.
        const chartContext: PlaceValueChartViewContext | undefined = kind === "place_value_chart" ? {
          applyEmphasis: (target: Element, id: string) => applyEmphasisClass(target, latestEmphasis(node, id)),
          live: this.cardTapHandler?.live(node.id) ?? false,
          notice: this.cardNotices.get(node.id) ?? "",
          ...(fitWidth !== undefined ? { fitWidth } : {}),
          // The lesson's own tap on the chart (a take-out) is a demonstration step.
          ...(action?.op === "card.tap" && action.target?.node_id === node.id ? { demonstrationMs: demonstrationStepMs(this.playbackSpeed) } : {}),
        } : undefined;
        if (chartContext) {
          this.renderedPlaceValueBands.set(node.id, this.placeValueBands(node.content, fitWidth));
          try { updated = updatePlaceValueChart(element, node.content ?? {}, chartContext); } catch { updated = false; }
        }
        // The trade card updates in place too, so the rules' actions (a tap, the demonstration's next columns) animate.
        const refusedTap = this.cardRefusals.get(node.id);
        const tradeContext: PlaceValueTradeViewContext | undefined = kind === "place_value_trade" ? {
          applyEmphasis: (target: Element, id: string) => applyEmphasisClass(target, latestEmphasis(node, id)),
          live: this.cardTapHandler?.live(node.id) ?? false,
          notice: this.cardNotices.get(node.id) ?? "",
          demonstrationMs: demonstrationStepMs(this.playbackSpeed),
          ...(refusedTap ? { refused: { kind: refusedTap.kind, place: refusedTap.place } } : {}),
        } : undefined;
        if (tradeContext) {
          try { updated = updatePlaceValueTrade(element, node.content ?? {}, tradeContext); } catch { updated = false; }
        }
        // The make-ten card updates in place: the counter tapped moves (its piece), the demonstration one at a time.
        let makeTenContext: MakeTenViewContext | undefined;
        if (kind === "make_ten") {
          const step = this.cardSteps.get(node.id);
          this.cardSteps.delete(node.id);
          makeTenContext = {
            applyEmphasis: (target: Element, id: string) => applyEmphasisClass(target, latestEmphasis(node, id)),
            live: this.cardTapHandler?.live(node.id) ?? false,
            notice: this.cardNotices.get(node.id) ?? "",
            demonstrationMs: demonstrationStepMs(this.playbackSpeed),
            ...(refusedTap ? { refused: { kind: refusedTap.kind, place: refusedTap.place } } : {}),
            ...(step ? { step: { tap: { kind: step.tap.kind, place: step.tap.place }, ...(step.piece ? { piece: step.piece } : {}) } } : {}),
          };
          try { updated = updateMakeTen(element, node.content ?? {}, makeTenContext); } catch { updated = false; }
        }
        // The times-ten card updates in place too, so a tap's move and the demonstration's next rows animate.
        const timesTenContext: PlaceValueTimesTenViewContext | undefined = kind === "place_value_times_ten" ? {
          applyEmphasis: (target: Element, id: string) => applyEmphasisClass(target, latestEmphasis(node, id)),
          live: this.cardTapHandler?.live(node.id) ?? false,
          notice: this.cardNotices.get(node.id) ?? "",
          demonstrationMs: demonstrationStepMs(this.playbackSpeed),
          ...(refusedTap ? { refused: { kind: refusedTap.kind, place: refusedTap.place } } : {}),
        } : undefined;
        if (timesTenContext) {
          try { updated = updatePlaceValueTimesTen(element, node.content ?? {}, timesTenContext); } catch { updated = false; }
        }
        // The compare card updates in place too, so a judgement pulses and the demonstration plays one step at a time.
        const compareContext: PlaceValueCompareViewContext | undefined = kind === "place_value_compare" ? {
          applyEmphasis: (target: Element, id: string) => applyEmphasisClass(target, latestEmphasis(node, id)),
          live: this.cardTapHandler?.live(node.id) ?? false,
          notice: this.cardNotices.get(node.id) ?? "",
          demonstrationMs: demonstrationStepMs(this.playbackSpeed),
          ...(refusedTap ? { refused: { kind: refusedTap.kind, place: refusedTap.place } } : {}),
        } : undefined;
        if (compareContext) {
          try { updated = updatePlaceValueCompare(element, node.content ?? {}, compareContext); } catch { updated = false; }
        }
        if (!updated) {
          if (cardContext) this.stopCardSteps(node.id);
          disposeScene3d(element);
          element.replaceChildren();
          const shownBefore = this.inkShownStrokes.get(node.id);
          renderContent(
            element, node, this.resolveAsset,
            this.scene3dViews[node.id], this.handleScene3dInput, variableValues,
            created && node.id === activeCreateId ? 0
              : kind === "ink" && node.id === activeReviseId && shownBefore !== undefined ? shownBefore : undefined,
            plotAnimation,
            board.variables,
            kind === "number_line" ? {
              ...(this.numberLineWindows.has(node.id) ? { window: this.numberLineWindows.get(node.id)! } : {}),
              change: (window) => this.numberLineZoomed(node.id, window),
            } : undefined,
            chartContext,
            tradeContext,
            makeTenContext,
            timesTenContext,
            compareContext,
            countersState,
          );
          if (kind === "ink") this.inkShownStrokes.set(node.id, shownStrokeCount(node));
          if (cardContext) { updateBaseTenTrade(element, node.content ?? {}, cardContext); this.cardFrames.set(node.id, cardFrame); this.cardSteps.delete(node.id); }
        }
        // A plot redrawn in place keeps its frame while a variable changes
        // its curves and legend. Re-measuring it forces a synchronous browser
        // layout of the whole board on every slider frame, so its size is
        // reused and verified once the updates settle.
        if (kind === "plot" && updated) this.plotsAwaitingRemeasure.add(node.id);
        // A data-chart component's table, under its chart inside the card while it is shown (decision 0034 修订 2); a
        // plot redrawn in place keeps its explorer and gets its table again.
        if (node.component_table || element.querySelector(":scope > .component-table")) {
          syncComponentTable(element, node, measureSemanticNode({ ...node, component_table: undefined }, {}));
        }
        this.nodeContentSignatures.set(node.id, signature);
      }
      this.syncNodeFragmentEmphasis(element, node);
      setRect(element, layout.nodes[node.id]!);
      const measureKey = kind === SANDBOX_WIDGET_KIND
        ? `widget:${layout.nodes[node.id]!.width}x${layout.nodes[node.id]!.height}`
        : `${this.plotsAwaitingRemeasure.has(node.id) ? "live-plot" : signature}\u0000${layout.nodes[node.id]!.width}\u0000${constrainWidth}`;
      const metricKey = node.placement?.relation === "annotates" ? "annotation:" + measureKey : measureKey;
      const cachedMeasurement = this.nodeMeasurements.get(node.id);
      if (!created && cachedMeasurement?.key === metricKey) {
        measured[node.id] = { ...cachedMeasurement.size };
        continue;
      }
      const provisional = layout.nodes[node.id]!;
      if (kind === "math") resetRenderedMathFit(element);
      else if (!fixedVisualSize) element.style.height = "auto";
      dirty.push({ id: node.id, element, key: metricKey, provisional, fixedVisualSize, math: kind === "math",
        annotation: node.placement?.relation === "annotates" });
    }

    // Each pass has a constant number of layout barriers, independent of card count.
    // Read intrinsic formula widths with all previous fitting transforms removed.
    const math = dirty.filter((card) => card.math);
    for (const card of math) {
      const style = getComputedStyle(card.element);
      this.mathStyles.set(card.element, mathMetrics(card.element, style));
      const intrinsic = this.intrinsicMathWidths.get(card.element) ?? renderedMathIntrinsicWidth(card.element);
      if (intrinsic === undefined) continue;
      this.intrinsicMathWidths.set(card.element, intrinsic);
      const width = renderedMathCardWidth(intrinsic, style);
      if (width !== undefined) card.mathWidth = constrainWidth ? Math.min(width, card.provisional.width) : width;
    }
    for (const { element, mathWidth } of math) {
      if (mathWidth) element.style.width = `${mathWidth}px`;
    }
    // Align continuations at the unscaled relation, at the chosen card width.
    for (const { element, id } of math) this.measureEquals(element, id);
    for (const { element, fixedVisualSize } of math) {
      if (!fixedVisualSize) element.style.height = "auto";
    }
    const fits: MathFit[] = [];
    for (const { element } of math) measureMathFit(element, fits);
    for (const { display, formula, scale } of fits) {
      display.classList.add("math-fitted");
      formula.style.transform = `scale(${scale})`;
      formula.style.transformOrigin = "left center";
    }
    for (const { id, element, key, provisional, fixedVisualSize, mathWidth, math, annotation } of dirty) {
      const size = {
        width: mathWidth ?? provisional.width,
        height: fixedVisualSize ? provisional.height
          : math ? Math.max(annotation ? 0 : 72, element.offsetHeight)
            : Math.max(72, Math.ceil(element.scrollHeight + 8)),
      };
      measured[id] = size;
      const drawn = element.getBoundingClientRect();
      if (drawn.width > 0 && drawn.height > 0) {
        this.nodeMeasurements.set(id, { key, size: { ...size } });
      } else {
        this.measurable = false;
        this.nodeMeasurements.delete(id);
        if (math) this.invalidateMath(element);
      }
    }
    this.scheduleRemeasureOfRedrawnPlots();
    return measured;
  }

  private scheduleRemeasureOfRedrawnPlots(): void {
    if (this.plotRemeasureTimer !== undefined) {
      this.hostWindow.clearTimeout(this.plotRemeasureTimer);
      this.plotRemeasureTimer = undefined;
    }
    if (!this.plotsAwaitingRemeasure.size || this.disposed) return;
    this.plotRemeasureTimer = this.hostWindow.setTimeout(() => {
      this.plotRemeasureTimer = undefined;
      for (const id of this.plotsAwaitingRemeasure) {
        const measurement = this.nodeMeasurements.get(id);
        // Keep the last size for the unchanged-size comparison in render().
        if (measurement) this.nodeMeasurements.set(id, { key: "", size: measurement.size });
      }
      this.plotsAwaitingRemeasure.clear();
      if (!this.disposed && this.board) this.render(this.board, this.operation);
    }, 200);
  }

  private syncNodeFragmentEmphasis(element: HTMLElement, node: Record<string, any>): void {
    for (const fragment of element.querySelectorAll<HTMLElement | SVGElement>("[data-id]")) {
      const { id, scene3dObjectId } = fragment.dataset;
      if (!id) continue;
      // Older lessons could mark a solid as a whole before its faces were addressable.
      const emphasis = latestEmphasis(node, id) ?? (scene3dObjectId ? latestEmphasis(node, scene3dObjectId) : undefined);
      syncEmphasisClass(fragment, emphasis);
    }
  }

  private positionNodes(layout: BoardLayout): void {
    for (const element of this.nodes.querySelectorAll<HTMLElement>(".board-node")) {
      const id = element.dataset.id;
      if (id && layout.nodes[id]) setRect(element, layout.nodes[id]!);
    }
  }

  /**
   * Where a math card's first "=" is, from its left edge in board units, so a
   * line that continues it can line its "=" up (player 0.9.0).
   */
  private measureEquals(element: HTMLElement, id: string): void {
    const relation = [...element.querySelectorAll<HTMLElement>(".katex-html .mrel")].find((candidate) => candidate.textContent?.trim() === "=");
    const card = element.getBoundingClientRect();
    const width = element.offsetWidth;
    const scale = width > 0 ? card.width / width : 0;
    if (!relation || !(scale > 0)) { delete this.equalsX[id]; return; }
    const sign = relation.getBoundingClientRect();
    // Undoing the camera transform can introduce tiny rounding differences. Keep the
    // layout input stable when the same relation is measured again at another zoom.
    const x = (sign.left + sign.width / 2 - card.left) / scale;
    const previous = this.equalsX[id];
    if (previous === undefined || Math.abs(x - previous) >= .01) this.equalsX[id] = x;
  }

  /** The frame of each card that others continue, around the whole block. */
  private syncBlocks(layout: BoardLayout): void {
    const blocks = layout.blocks ?? {};
    for (const [id, element] of this.blockElements) {
      if (blocks[id]) continue;
      element.remove(); this.blockElements.delete(id);
    }
    for (const [id, rect] of Object.entries(blocks)) {
      let element = this.blockElements.get(id);
      if (!element) {
        element = document.createElement("div"); element.className = "board-continued"; element.dataset.id = id;
        this.blockElements.set(id, element); this.groups.append(element);
      }
      setRect(element, { x: rect.x - BLOCK_PADDING, y: rect.y - BLOCK_PADDING, width: rect.width + 2 * BLOCK_PADDING, height: rect.height + 2 * BLOCK_PADDING });
    }
  }

  private syncGroups(board: SemanticBoardState, layout: BoardLayout, action?: CanonicalAction): void {
    this.syncBlocks(layout);
    const arrivingFocus = action?.op === "board.focus" ? new Set(action.focus?.targets ?? []) : undefined;
    for (const [id, element] of this.groupElements) {
      if (board.groups[id]) continue;
      element.remove(); this.groupElements.delete(id);
    }
    for (const group of Object.values(board.groups)) {
      const rect = layout.groups[group.id]; if (!rect) continue;
      // A group frame only renders when its members form a contiguous block:
      // if any unrelated card intrudes into the padded frame, the frame would
      // paint over that card, so the grouping stays semantic-only.
      const memberIds = new Set<string>();
      const collect = (id: string, seen = new Set<string>()) => {
        if (seen.has(id)) return; seen.add(id);
        for (const member of board.groups[id]?.members ?? []) {
          if (board.nodes[member]) memberIds.add(member); else collect(member, seen);
        }
      };
      collect(group.id);
      const intrudes = Object.entries(layout.nodes).some(([id, card]) => {
        if (memberIds.has(id)) return false;
        const overlapX = Math.min(card.x + card.width, rect.x + rect.width) - Math.max(card.x, rect.x);
        const overlapY = Math.min(card.y + card.height, rect.y + rect.height) - Math.max(card.y, rect.y);
        return overlapX > 12 && overlapY > 12;
      }) || Object.values(layout.attachments).some((card) => {
        const overlapX = Math.min(card.x + card.width, rect.x + rect.width) - Math.max(card.x, rect.x);
        const overlapY = Math.min(card.y + card.height, rect.y + rect.height) - Math.max(card.y, rect.y);
        return overlapX > 0 && overlapY > 0;
      });
      if (intrudes) continue;
      let element = this.groupElements.get(group.id);
      if (!element) {
        element = document.createElement("div"); element.dataset.id = group.id;
        appendText(element, "", "group-label"); this.groupElements.set(group.id, element); this.groups.append(element);
      }
      const classes = ["board-group"];
      if (board.focus.includes(group.id)) classes.push("focused");
      if (arrivingFocus?.has(group.id)) classes.push("focus-arrive");
      syncCardClasses(element, classes);
      setRect(element, rect);
      const label = element.querySelector<HTMLElement>(".group-label");
      if (label) bindUi(this.viewport,label,"text",()=>{label.textContent=text(group.title||ui(this.viewport,"知识组"));});
    }
  }

  private renderConnections(board: SemanticBoardState, layout: BoardLayout): void {
    this.connections.replaceChildren(); this.connectionLabels.replaceChildren();
    for (const element of this.nodes.querySelectorAll(".diagram-connection, .diagram-connection-badge")) element.remove();
    const defs = document.createElementNS(SVG_NS, "defs");
    const marker = document.createElementNS(SVG_NS, "marker"); marker.setAttribute("id", "arrowhead"); marker.setAttribute("markerWidth", "8"); marker.setAttribute("markerHeight", "8"); marker.setAttribute("refX", "7"); marker.setAttribute("refY", "4"); marker.setAttribute("orient", "auto");
    const triangle = document.createElementNS(SVG_NS, "path"); triangle.setAttribute("d", "M0,0 L8,4 L0,8 Z"); triangle.setAttribute("fill", "#6e8d86"); marker.append(triangle); defs.append(marker); this.connections.append(defs);
    const occupiedLabels: Rect[] = Object.values(layout.nodes).map((rect) => ({ ...rect }));
    for (const connection of Object.values(board.connections)) {
      if (this.renderInternalDiagramConnection(board, connection)) continue;
      const fromRect = connectionTargetRect(board, layout, connection.from); const toRect = connectionTargetRect(board, layout, connection.to);
      if (!fromRect || !toRect) continue;
      const labelText = connectionDisplayLabel(connection);
      const internalFragments = connection.from.node_id === connection.to.node_id && Boolean(connection.from.fragment_id && connection.to.fragment_id);
      const routeObstacles = Object.entries(layout.nodes)
        .filter(([nodeId]) => nodeId !== connection.from.node_id && nodeId !== connection.to.node_id)
        .map(([, rect]) => rect);
      const route = labelText
        ? stackConnectionLabel(
            computeConnectionRoute(fromRect, toRect, labelText, internalFragments, routeObstacles),
            occupiedLabels,
            [fromRect, toRect],
          )
        : computeConnectionRoute(fromRect, toRect, labelText, internalFragments, routeObstacles);
      const path = document.createElementNS(SVG_NS, "path"); path.classList.add("connection-line"); path.dataset.id = connection.id; path.setAttribute("d", routePath(route)); this.connections.append(path);
      if (this.operation?.action?.op === "board.focus" && this.operation.action.focus?.targets.includes(connection.id)) path.classList.add("focus-arrive");
      if (labelText && !route.label.hidden) {
        const badge = document.createElementNS(SVG_NS, "g"); badge.classList.add("connection-label-badge"); badge.dataset.id = connection.id;
        const background = document.createElementNS(SVG_NS, "rect"); background.setAttribute("x", String(route.label.x - route.label.width / 2)); background.setAttribute("y", String(route.label.y - route.label.height / 2)); background.setAttribute("width", String(route.label.width)); background.setAttribute("height", String(route.label.height)); background.setAttribute("rx", "9");
        const label = document.createElementNS(SVG_NS, "text"); label.classList.add("connection-label"); label.setAttribute("x", String(route.label.x)); label.setAttribute("y", String(route.label.y)); label.setAttribute("text-anchor", "middle"); label.setAttribute("dominant-baseline", "middle"); label.textContent = labelText;
        badge.append(background, label); this.connectionLabels.append(badge);
      }
    }
  }

  private renderInternalDiagramConnection(board: SemanticBoardState, connection: Record<string, any>): boolean {
    const nodeId = connection.from?.node_id;
    if (!nodeId || nodeId !== connection.to?.node_id || !connection.from?.fragment_id || !connection.to?.fragment_id) return false;
    const node = board.nodes[nodeId];
    if (node?.kind !== "diagram") return false;
    const geometry = diagramConnectionGeometry(node.content ?? {}, connection);
    if (!geometry) return false;
    const nodeElement = [...this.nodes.querySelectorAll<HTMLElement>(".board-node")].find((element) => element.dataset.id === nodeId);
    const svg = nodeElement?.querySelector<SVGSVGElement>(".diagram-preview");
    if (!svg) return false;

    const line = document.createElementNS(SVG_NS, "line");
    line.classList.add("diagram-connection"); line.dataset.id = connection.id;
    applyEmphasisClass(line, latestEmphasis(connection));
    if (board.focus.includes(connection.id)) line.classList.add("focused");
    line.setAttribute("x1", String(geometry.from.x)); line.setAttribute("y1", String(geometry.from.y));
    line.setAttribute("x2", String(geometry.to.x)); line.setAttribute("y2", String(geometry.to.y));
    const firstPoint = svg.querySelector(".diagram-point");
    svg.insertBefore(line, firstPoint);

    if (geometry.label) {
      const badge = document.createElementNS(SVG_NS, "g"); badge.classList.add("diagram-connection-badge"); badge.dataset.id = connection.id;
      const background = document.createElementNS(SVG_NS, "rect");
      background.setAttribute("x", String(geometry.labelPosition.x - geometry.labelPosition.width / 2)); background.setAttribute("y", String(geometry.labelPosition.y - 11));
      background.setAttribute("width", String(geometry.labelPosition.width)); background.setAttribute("height", "22"); background.setAttribute("rx", "8");
      const label = document.createElementNS(SVG_NS, "text"); label.setAttribute("x", String(geometry.labelPosition.x)); label.setAttribute("y", String(geometry.labelPosition.y));
      label.setAttribute("text-anchor", "middle"); label.setAttribute("dominant-baseline", "middle"); label.textContent = geometry.label;
      badge.append(background, label); svg.append(badge);
    }
    return true;
  }

  private renderPointer(board: SemanticBoardState, layout: BoardLayout, operation?: PlaybackOperation): void {
    if (operation?.type !== "action.apply" || operation.action?.op !== "teacher.point") return;
    this.placePointer(board, layout, operation.action.target);
  }

  /**
   * Shows the teacher's pointer on a target of the board as rendered now, as a
   * point action does in playback; a hosted recorder uses it to show where the
   * learner pointed. Undefined hides it.
   */
  showPointer(target: CanonicalTarget | undefined): void {
    this.pointer.hidden = true;
    if (target && this.board && this.layout) this.placePointer(this.board, this.layout, target);
  }

  /** Shows the teacher's pointer at a board point, such as on a stroke still being written. */
  showPointerAt(point: BoardPoint): void {
    this.pointer.style.left = `${point.x - 13}px`; this.pointer.style.top = `${point.y - 13}px`; this.pointer.hidden = false;
  }

  /** A part of a card (a point, a curve, a term) is pointed at itself; a whole card at its corner. */
  private placePointer(board: SemanticBoardState, layout: BoardLayout, target: CanonicalTarget | undefined): void {
    const part = typeof target?.fragment_id === "string" ? this.fragmentRect(target.fragment_id) : undefined;
    if (part) {
      this.pointer.style.left = `${part.x + part.width / 2 - 13}px`; this.pointer.style.top = `${part.y + part.height / 2 - 13}px`; this.pointer.hidden = false;
      return;
    }
    const rect = targetRect(board, layout, target); if (!rect) return;
    this.pointer.style.left = `${rect.x + rect.width - 8}px`; this.pointer.style.top = `${rect.y - 18}px`; this.pointer.hidden = false;
  }

  /**
   * Where a rendered fragment sits on the board, in board coordinates. Its box
   * is taken as fractions of its card's drawn box, so the camera moving or the
   * card's own arrival animation does not shift it.
   */
  private fragmentRect(fragmentId: string): Rect | undefined {
    const fragments = [...this.nodes.querySelectorAll<HTMLElement | SVGElement>("[data-id]")];
    const element = fragments.find((candidate) => candidate.dataset.scene3dObjectId === fragmentId)
      ?? fragments.find((candidate) => candidate.dataset.id === fragmentId);
    const card = element?.closest<HTMLElement>(".board-node");
    if (!element || !card) return undefined;
    const box = element.getBoundingClientRect();
    const drawn = card.getBoundingClientRect();
    const left = parseFloat(card.style.left), top = parseFloat(card.style.top);
    const width = card.offsetWidth, height = card.offsetHeight;
    if (!(drawn.width > 0 && drawn.height > 0) || !(box.width > 0 || box.height > 0) || !Number.isFinite(left) || !Number.isFinite(top)) return undefined;
    const sx = width / drawn.width, sy = height / drawn.height;
    return { x: left + (box.left - drawn.left) * sx, y: top + (box.top - drawn.top) * sy, width: box.width * sx, height: box.height * sy };
  }

  private applyTransform(): void {
    this.viewportBounds = undefined;
    this.visibleCamera = undefined;
    this.world.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.scale})`;
  }

  private transform(): void {
    this.applyTransform();
    this.cameraPending = undefined;
    this.followCamera();
  }

  private clearUnobservedMove(): void {
    if (!this.cameraListeners.size && !this.settledListeners.size) this.cameraPending = undefined;
  }

  private followCamera(): void {
    if (!this.cameraListeners.size && !this.settledListeners.size) return;
    this.cameraPending ??= Symbol();
    this.scheduleCameraNotifications();
  }

  private scheduleCameraNotifications(): void {
    if (this.disposed || this.cameraFrame !== undefined || (!this.cameraListeners.size && !this.settledListeners.size)) return;
    this.cameraFrame = this.hostWindow.requestAnimationFrame(() => {
      this.cameraFrame = undefined;
      this.publishCamera(true);
    });
  }

  private publishCamera(skipUnchanged = false): void {
    if (this.disposed || (!this.cameraListeners.size && !this.settledListeners.size)) return;
    const snapshot = this.getCameraSnapshot();
    // Container observers can also see unrelated UI updates by subscribers.
    // Do not start a feedback loop when the effective geometry stayed put.
    const previous = this.lastFrame;
    if (skipUnchanged && !this.cameraPending && previous && snapshot.settled && previous.settled
      && this.lastPixelRatio === this.hostWindow.devicePixelRatio
      && previous.camera.panX === snapshot.camera.panX && previous.camera.panY === snapshot.camera.panY
      && previous.camera.scale === snapshot.camera.scale
      && previous.viewport.left === snapshot.viewport.left && previous.viewport.top === snapshot.viewport.top
      && previous.viewport.width === snapshot.viewport.width && previous.viewport.height === snapshot.viewport.height) return;
    this.lastFrame = snapshot;
    this.lastPixelRatio = this.hostWindow.devicePixelRatio;
    const move = this.cameraPending;
    const arrivals = move && snapshot.settled ? [...this.settledListeners] : [];
    this.withSnapshot(snapshot, () => {
      for (const listener of this.cameraListeners) listener(snapshot.camera, snapshot);
      // A listener may have started a different move. A press that paused
      // the glide or an active drag schedules its own next frame on release.
      if (this.cameraFrame !== undefined || this.gesture.isActive() || this.interruptedGlide) return;
      if (!snapshot.settled || !this.reachedTarget(snapshot.camera)) {
        this.followCamera();
      } else if (move && this.cameraPending === move) {
        this.cameraPending = undefined;
        for (const listener of arrivals) listener(snapshot);
      }
    });
  }

  private stageWidgets(ids: string[], board: SemanticBoardState, layout: BoardLayout): string[] {
    const stages = layout.teachingStages;
    const stage = ids.length ? stages?.stageOfNode[ids[0]!] : undefined;
    if (!stages || !stage || !ids.every(id => stages.stageOfNode[id] === stage)) return [];
    return focusTargetsInRegion(board, stages.stageVisuals[stage] ?? [], this.activeRegionId)
      .filter(id => board.nodes[id]?.kind === SANDBOX_WIDGET_KIND && layout.nodes[id]);
  }

  /**
   * Widgets sharing the current teaching request's destination frame.
   * Spotlight follows the camera target immediately, even during a CSS
   * transition. This does not measure visibility at an intermediate frame.
   */
  getFramedStageVisuals(): string[] {
    const { board, layout, framedFocus } = this;
    if (!board || !layout || !framedFocus) return [];
    const widgets = this.stageWidgets(framedFocus, board, layout);
    if (!widgets.length) return [];
    const camera = { panX: this.panX, panY: this.panY, scale: this.scale };
    const rects = framedFocus.map(id => layout.nodes[id]);
    if (!rects.every((rect): rect is Rect => Boolean(rect)) || !this.wholeWidgetFrame(rects, camera)) return [];
    return widgets.filter(id => this.wholeWidgetFrame([layout.nodes[id]!], camera));
  }

  private wholeWidgetFrame(rects: Rect[], camera: CameraState, viewport = this.readViewport()): boolean {
    if (!insideViewport(rects, camera, viewport, this.viewportInsets)) return false;
    return !this.viewportInsets.occlusions?.some(box => rects.some(rect => {
      const x = camera.panX + rect.x * camera.scale, y = camera.panY + rect.y * camera.scale;
      return x < box.x + box.width && x + rect.width * camera.scale > box.x
        && y < box.y + box.height && y + rect.height * camera.scale > box.y;
    }));
  }

  // Only add implicit stage context to a derivation. Explicitly targeted
  // visuals are already part of the composition in planComposedFrame.
  private derivationWidgets(ids: string[], board: SemanticBoardState, layout: BoardLayout): string[] {
    const widgets = this.stageWidgets(ids, board, layout);
    if (!widgets.length || ids.every(id => widgets.includes(id))) return [];
    return ids.every(id => widgets.includes(id) || ["math", "note", "text"].includes(board.nodes[id]?.kind))
      ? widgets : [];
  }

  // Stage visuals are in creation order. Prefer the full comparison, then
  // try each widget newest first without dropping any explicit focus target.
  private widgetFocusGroups(widgets: string[]): string[][] {
    return widgets.length > 1 ? [widgets, ...[...widgets].reverse().map(id => [id])] : [widgets];
  }

  private stageWidgetFloor(): number {
    return Math.max(CONTEXT_READABLE_SCALE, Math.min(this.automaticCameraMinimumScale, STAGE_WIDGET_MIN_SCALE));
  }

  private widgetCamera(rects: Rect[]): CameraState | undefined {
    const viewport = this.readViewport();
    const current = { panX: this.panX, panY: this.panY, scale: this.scale };
    const floor = this.stageWidgetFloor();
    const preferred = Math.max(this.automaticCameraMinimumScale, CONTEXT_READABLE_SCALE);
    const ceiling = this.automaticCameraMaximumScale;
    if (ceiling < floor) return undefined;
    const planned = planFocusCamera(rects, current, viewport, "relationship", this.viewportInsets,
      preferred, ceiling, rects);
    if (planned.scale >= preferred && this.wholeWidgetFrame(rects, planned)) return planned;
    // Preserve the host scale whenever both cards already fit. Otherwise
    // spend the optional focus margin before giving up the teaching visual.
    if (preferred <= ceiling) {
      const atHost = planFocusCamera(rects, current, viewport, "detail", this.viewportInsets, preferred, preferred, rects);
      if (this.wholeWidgetFrame(rects, atHost)) return atHost;
    }
    if (preferred <= floor) return undefined;
    const fit = planFocusCamera(rects, current, viewport, "course",
      { ...this.viewportInsets, focusMargin: 12 }, floor, Math.min(preferred, ceiling), rects);
    if (fit.scale >= floor && this.wholeWidgetFrame(rects, fit)) return fit;
    const atFloor = planFocusCamera(rects, current, viewport, "detail",
      { ...this.viewportInsets, focusMargin: 0 }, floor, floor, rects);
    return this.wholeWidgetFrame(rects, atFloor) ? atFloor : undefined;
  }

  private resolveFocusRects(targetIds: string[], board: SemanticBoardState, layout: BoardLayout): Rect[] {
    const own = this.collectFocusRects(targetIds, board, layout);
    const supporting = supportingVisualFocusTargets(targetIds, board, layout)
      .filter((id) => !targetIds.includes(id));
    if (!own.length || !supporting.length) return own;
    const widgets = this.derivationWidgets(targetIds, board, layout);
    if (supporting.some(id => widgets.includes(id))) {
      for (const group of this.widgetFocusGroups(widgets)) {
        const joined = this.collectFocusRects([...targetIds, ...group], board, layout);
        if (this.widgetCamera(joined)) return joined;
      }
      return own;
    }
    const withSupport = this.collectFocusRects([...targetIds, ...supporting], board, layout);
    // The visual a note explains joins the frame only while both stay
    // readable together; otherwise a note far below its diagram would shrink
    // the camera a little more with every card added to the row.
    const viewport = this.readViewport();
    const plan = (rects: Rect[]) => planFocusCamera(
      rects,
      { panX: this.panX, panY: this.panY, scale: this.scale },
      viewport,
      rects.length > 1 ? "relationship" : "detail",
      this.viewportInsets,
      this.automaticCameraMinimumScale,
      this.automaticCameraMaximumScale,
    ).scale;
    return plan(withSupport) >= plan(own) * SUPPORTING_VISUAL_MIN_SCALE_SHARE ? withSupport : own;
  }
  private collectFocusRects(targetIds: string[], board: SemanticBoardState, layout: BoardLayout): Rect[] {
    const rects: Rect[] = [];
    const visited = new Set<string>();
    const visit = (id: string): void => {
      if (visited.has(id)) return;
      visited.add(id);
      const rect = targetRect(board, layout, id);
      if (rect) rects.push(rect);
      const group = board.groups[id];
      for (const member of group?.members ?? []) visit(member);
      const connection = board.connections[id];
      for (const endpoint of [connection?.from, connection?.to]) {
        const endpointId = endpoint?.node_id ?? endpoint?.group_id ?? endpoint?.connection_id;
        if (endpointId) visit(endpointId);
      }
    };
    for (const id of targetIds) visit(id);
    // Course controls and tasks are laid out as attachments beneath their
    // semantic anchor nodes. They share the same teaching scene, so a camera
    // focused on an anchor must reserve room for the visible attachment too.
    for (const constraint of Object.values(this.regionLayouts)) {
      for (const attachment of constraint.attachments ?? []) {
        const anchorIds = attachment.anchorNodeIds?.length
          ? attachment.anchorNodeIds
          : [attachment.anchorNodeId];
        if (!anchorIds.some((id) => visited.has(id))) continue;
        const rect = layout.attachments[attachment.id];
        const focusHeight = Number.isFinite(attachment.focusHeight)
          ? Math.min(
              rect?.height ?? 0,
              Math.max(0, attachment.focusHeight ?? 0),
            )
          : rect?.height;
        if (rect && focusHeight) rects.push({ ...rect, height: focusHeight });
      }
    }
    return rects;
  }
  /**
   * Applies a teaching-camera focus request, unless a pointer gesture is in
   * flight. Applying an automatic camera mid-gesture would move the pinch
   * baselines under the learner's fingers, so the newest request is deferred
   * and replayed when the last pointer lifts. The manual-navigation flag is
   * re-asserted meanwhile so gesture transforms stay transition-free.
   */
  private readableTogether(targetIds: string[], board: SemanticBoardState, layout: BoardLayout): boolean {
    const rects = this.resolveFocusRects(targetIds, board, layout);
    if (!rects.length) return false;
    const camera = planFocusCamera(
      rects,
      { panX: this.panX, panY: this.panY, scale: this.scale },
      this.readViewport(),
      "relationship",
      this.viewportInsets,
      this.automaticCameraMinimumScale,
      this.automaticCameraMaximumScale,
    );
    return camera.scale >= ANIMATION_CONTEXT_MIN_SCALE;
  }

  private requestTeachingFocus(targetIds: string[], rects: Rect[], board: SemanticBoardState, own?: string[]): void {
    if (this.gesture.isActive()) {
      this.pendingCameraFocus = { targetIds, own };
      this.beginManualNavigation();
      return;
    }
    this.pendingCameraFocus = undefined;
    this.focusRects(targetIds, rects, board, own);
  }
  // A relayout during the gesture may have replaced or moved every card.
  // Resolve the request against the same layout the camera will plan with.
  private takePendingCameraFocus() {
    const pending = this.pendingCameraFocus;
    this.pendingCameraFocus = undefined;
    if (!pending || !this.board || !this.layout) return;
    const targetIds = focusTargetsInRegion(this.board, pending.targetIds, this.activeRegionId);
    const rects = this.resolveFocusRects(targetIds, this.board, this.layout);
    if (rects.length) return { targetIds, rects, board: this.board, own: pending.own };
  }
  private replayPendingCameraFocus(): void {
    // "Back to the lesson" pressed during the gesture comes first, unless the learner took the camera again since.
    const follow = this.pendingLearnerFollow;
    this.pendingLearnerFollow = undefined;
    if (follow && !this.cameraAuthority.learnerHeld) this.followLesson(follow);
    const pending = this.takePendingCameraFocus();
    if (!pending) return;
    if (this.resumeAutomaticCamera()) this.focusRects(pending.targetIds, pending.rects, pending.board, pending.own);
    else this.holdTeachingFocus(pending.targetIds, pending.rects, pending.own);
  }
  /**
   * Adds the current Beat's own targets, then cards the Step wrote earlier,
   * to an automatic request while the frame stays readable. Pointing at a
   * diagram therefore keeps the formula being explained beside it instead of
   * sliding it off screen, and every request inside one Beat composes the
   * same scene. `own` replaces the Beat's targets when the request is about
   * something else of its own (a playing animation's frame).
   */
  private withTeachingContext(targetIds: string[], rects: Rect[], board: SemanticBoardState, own = this.beatTargets): Rect[] {
    const layout = this.layout;
    if (!layout || !rects.length) return rects;
    const viewport = this.readViewport();
    const plan = (candidate: Rect[]) => planFocusCamera(
      candidate,
      { panX: this.panX, panY: this.panY, scale: this.scale },
      viewport,
      candidate.length > 1 ? "relationship" : "detail",
      this.viewportInsets,
      this.automaticCameraMinimumScale,
      this.automaticCameraMaximumScale,
    ).scale;
    // A composed frame is kept when it costs little zoom, or when it is still
    // comfortably readable on this device even if it costs more.
    const readable = Math.max(this.automaticCameraMinimumScale, CONTEXT_READABLE_SCALE);
    const extend = (current: Rect[], ids: string[], share: number, allowReadable: boolean): Rect[] => {
      const extra = this.resolveFocusRects(ids, board, layout);
      if (!extra.length) return current;
      const candidate = [...current, ...extra];
      const scale = plan(candidate);
      return scale >= plan(current) * share || (allowReadable && scale >= readable) ? candidate : current;
    };
    const known = new Set(targetIds);
    const beat = focusTargetsInRegion(board, own, this.activeRegionId).filter((id) => !known.has(id));
    beat.forEach((id) => known.add(id));
    let result = beat.length ? extend(rects, beat, BEAT_CONTEXT_MIN_SCALE_SHARE, true) : rects;
    const step = focusTargetsInRegion(board, this.stepContextTargets, this.activeRegionId)
      .filter((id) => !known.has(id) && board.nodes[id]);
    if (step.length) result = extend(result, step, STEP_CONTEXT_MIN_SCALE_SHARE, false);
    return result;
  }
  /**
   * The Step's card that matters now, for a frame about small items only (notes, formulas), when that frame would
   * show none of the Step's teaching cards whole and has no teaching visual in it (a supporting visual makes it a
   * frame about a visual). In order: the card animated in this Beat (playing, or just ended), the last card
   * written in this Beat, the last card the Step wrote before it; only in the active region.
   */
  /** The teaching visuals an animation of the current Beat moves (playing, or just ended), in the active region. */
  private animatedCards(board: SemanticBoardState): string[] {
    const animation = this.lastAnimation;
    if (!animation || animation.beatId !== this.operation?.beat_id || animation.boardId !== board.board_id) return [];
    return focusTargetsInRegion(board, animation.targets, this.activeRegionId)
      .filter((id) => PRIMARY_TEACHING_VISUAL_KINDS.has(String(board.nodes[id]?.kind ?? "")));
  }
  private stepCardFor(targetIds: string[], composed: Rect[], board: SemanticBoardState, usual: CameraState): string[] {
    const layout = this.layout;
    if (!layout || !targetIds.length) return [];
    const visual = (id: string) => PRIMARY_TEACHING_VISUAL_KINDS.has(String(board.nodes[id]?.kind ?? ""));
    // Cards only (not groups or connections); a named visual is in the frame, so the check below covers it.
    if (!targetIds.every((id) => board.nodes[id])) return [];
    const same = (a: Rect, b: Rect | undefined) => Boolean(b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);
    const widgets = this.derivationWidgets(targetIds, board, layout);
    const cards = (ids: string[]) => focusTargetsInRegion(board, ids, this.activeRegionId).filter((id) => board.nodes[id] && visual(id));
    const animated = this.animatedCards(board), written = cards(this.beatTargets), earlier = cards(this.stepContextTargets);
    const preferred = animated[0] ?? written.at(-1) ?? earlier.at(-1);
    if (widgets.length && (!preferred || widgets.includes(preferred))) return widgets;
    if (Object.keys(board.nodes).some((id) => visual(id) && composed.some((rect) => same(rect, layout.nodes[id])))) return [];
    const viewport = this.readViewport();
    const shown = (id: string) => insideViewport(this.resolveFocusRects([id], board, layout), usual, viewport, this.viewportInsets);
    // A card of the Step the usual frame shows whole is never cut to show another.
    if ([...animated, ...written, ...earlier].some(shown)) return [];
    return preferred ? [preferred] : [];
  }
  /**
   * The rects that can share the screen at the host's readable floor. What
   * the current Beat is about (`own`) is kept longest: context and attached
   * controls are dropped first, oldest first, so a long demonstration on an
   * earlier card never leaves only its slider in the frame.
   */
  private readableRects(rects: Rect[], current: CameraState, viewport: CameraSnapshot["viewport"], own: Rect[] = [],
    widgets: Set<Rect> = new Set(), joined: Set<Rect> = widgets): Rect[] {
    const floor = this.automaticCameraMinimumScale;
    const isOwn = (rect: Rect) => own.some((mine) => mine.x === rect.x && mine.y === rect.y && mine.width === rect.width && mine.height === rect.height);
    let kept = rects;
    while (kept.length > 1) {
      // Recheck the remaining composition after dropping context. Only
      // frames that still contain a widget can use the elastic floor.
      if (kept.some(rect => widgets.has(rect))) {
        if (this.widgetCamera(kept)) break;
      } else if (planFocusCamera(kept, current, viewport, "relationship", this.viewportInsets,
        floor, this.automaticCameraMaximumScale).scale >= floor - .000_001) break;
      // Drop unrelated history before separating the widget from its proof.
      let context = kept.findIndex(rect => !isOwn(rect) && !joined.has(rect));
      if (context < 0 && joined.size) context = kept.findIndex(rect => !isOwn(rect));
      kept = context >= 0 && kept.some(isOwn) ? kept.filter((_, index) => index !== context) : kept.slice(1);
    }
    return kept;
  }
  /**
   * Moves a narrowed frame toward the cards it left out, as far as the kept
   * cards stay fully inside the usable viewport, so earlier related cards
   * remain partly or wholly visible.
   */
  private towardLeftContext(camera: CameraState, kept: Rect[], all: Rect[], viewport: CameraSnapshot["viewport"]): CameraState {
    const keptRect = unionRects(kept); const allRect = unionRects(all);
    const margin = 16; const insets = this.viewportInsets;
    const left = (insets.left ?? 0) + margin; const right = viewport.width - (insets.right ?? 0) - margin;
    const top = (insets.top ?? 0) + margin; const bottom = viewport.height - (insets.bottom ?? 0) - margin;
    const toward = (pan: number, low: number, high: number, start: number, end: number, keptStart: number, keptEnd: number) => {
      const centred = (low + high) / 2 - ((start + end) / 2) * camera.scale;
      const min = low - keptStart * camera.scale; const max = high - keptEnd * camera.scale;
      return min <= max ? Math.min(max, Math.max(min, centred)) : pan;
    };
    const panned = {
      scale: camera.scale,
      panX: toward(camera.panX, left, right, allRect.x, allRect.x + allRect.width, keptRect.x, keptRect.x + keptRect.width),
      panY: toward(camera.panY, top, bottom, allRect.y, allRect.y + allRect.height, keptRect.y, keptRect.y + keptRect.height),
    };
    return this.wholeWidgetFrame(kept, panned, viewport) ? panned : camera;
  }
  /**
   * `ownTargets` (default: the Beat's targets) are what the frame is about: they
   * are composed in and kept longest when not everything fits.
   */
  private focusRects(targetIds: string[], requestedRects: Rect[], board: SemanticBoardState, ownTargets = this.beatTargets): void {
    if (targetIds.length) this.lastAttentionTargets = [...targetIds];
    // A press may have stopped an older move (`interruptGlide`): this request replaces it, also when it moves nothing.
    this.interruptedGlide = undefined;
    const planned = this.plannedFrameFor(targetIds);
    if (planned) { this.showPlannedFrame(planned, targetIds); return; }
    this.plannedFrameKey = undefined;
    const { camera, scene, held, withinFrame, rects } = this.planTeachingFrame(targetIds, requestedRects, board, ownTargets);
    // History and attachments trimmed by the planner cannot veto the spotlight.
    this.framedFocus = targetIds.filter(id => this.layout && rects.includes(this.layout.nodes[id]!));
    const beat = this.operation?.beat_id;
    if (held) {
      if (!withinFrame) this.lastFramedScene = scene;
      this.lastFramedBeat = beat;
      return;
    }
    this.lastFramedScene = scene;
    this.lastFramedBeat = beat;
    this.panX = camera.panX;
    this.panY = camera.panY;
    this.scale = camera.scale;
    this.transform();
  }
  /**
   * The camera a teaching request would leave on screen (the current one when it is held), without moving it.
   * A frame about small items that would show none of the Step's teaching cards whole keeps the card that
   * matters now (`stepCardFor`) beside them, when that frame shows the card and the items whole at a readable
   * scale (owner, 2026-11-29: a note zoomed alone to the ceiling, the card cut off and half the screen empty).
   * Otherwise the frame is unchanged. The frame planned here is the one applied.
   */
  private planTeachingFrame(targetIds: string[], requestedRects: Rect[], board: SemanticBoardState, ownTargets = this.beatTargets, withStepCard = true): {
    camera: CameraState; scene: Rect; rects: Rect[]; held: boolean; withinFrame: boolean;
  } {
    // After the animation's own operation, a frame that shows the card animated in this Beat whole and everything
    // asked for is kept (as when Learn asks for the Beat's targets at the animation's end), unless the usual frame
    // would show one of the Beat's own targets this frame does not. A new viewport size re-plans it.
    const current = { panX: this.panX, panY: this.panY, scale: this.scale };
    const viewport = this.readViewport();
    const layout = this.layout;
    const composed = this.withTeachingContext(targetIds, requestedRects, board, ownTargets);
    const usual = this.planComposedFrame(targetIds, composed, board, ownTargets);
    const animated = this.framingAnimation || this.reframingForLayout || !withStepCard || !layout ? [] : this.animatedCards(board);
    if (animated.length && current.scale >= usual.minimumScale
      && insideViewport([...this.resolveFocusRects(animated, board, layout!), ...requestedRects], current, viewport, this.viewportInsets)) {
      const whole = (id: string, camera: CameraState) => insideViewport(this.resolveFocusRects([id], board, layout!), camera, viewport, this.viewportInsets);
      const gains = focusTargetsInRegion(board, ownTargets, this.activeRegionId).some((id) => whole(id, usual.camera) && !whole(id, current));
      if (!gains) return { camera: current, scene: unionRects(requestedRects), rects: requestedRects, held: true, withinFrame: true };
    }
    const cards = withStepCard ? this.stepCardFor(targetIds, composed, board, usual.camera) : [];
    const cardId = cards[0];
    if (layout && cardId && board.nodes[cardId]?.kind === SANDBOX_WIDGET_KIND
      && this.derivationWidgets(targetIds, board, layout).includes(cardId)) {
      // Keep the requested cards and their row together before admitting earlier
      // work. Unrelated history must not veto this frame via cutsShownCard.
      const beat = focusTargetsInRegion(board, ownTargets, this.activeRegionId);
      const beatRects = this.collectFocusRects(beat, board, layout);
      for (const group of this.widgetFocusGroups(cards)) {
        const required = [...new Set([...requestedRects, ...group.map(id => layout.nodes[id]!)])];
        const together = [...new Set([...required, ...beatRects])];
        for (const rects of together.length > required.length ? [together, required] : [required]) {
          if (usual.camera.scale >= this.stageWidgetFloor() && this.wholeWidgetFrame(rects, usual.camera)) return usual;
          const camera = this.widgetCamera(rects);
          if (camera) return { camera, scene: unionRects(rects), rects, held: false, withinFrame: false };
        }
      }
      return usual;
    }
    const card = cardId && layout ? this.resolveFocusRects([cardId], board, layout) : [];
    if (!card.length) return usual;
    // The frame with the card is used only when it shows the card and the items whole at a readable scale. The
    // card is context there: when not everything fits at the floor, the items are kept and the frame moves
    // toward the card.
    const joined = this.planComposedFrame(targetIds, [...composed, ...card], board, ownTargets.filter((id) => id !== cardId));
    const readable = Math.max(this.automaticCameraMinimumScale, CONTEXT_READABLE_SCALE);
    return joined.camera.scale >= readable - .000_001
      && insideViewport([...card, ...requestedRects], joined.camera, viewport, this.viewportInsets)
      && !this.cutsShownCard(board, usual.camera, joined.camera) ? joined : usual;
  }
  /** Whether `next` cuts a card (of any kind or region) that `before` shows whole. */
  private cutsShownCard(board: SemanticBoardState, before: CameraState, next: CameraState): boolean {
    const layout = this.layout;
    if (!layout) return false;
    const viewport = this.readViewport();
    return Object.keys(board.nodes)
      .some((id) => {
        const rects = this.resolveFocusRects([id], board, layout);
        return rects.length > 0 && insideViewport(rects, before, viewport, this.viewportInsets) && !insideViewport(rects, next, viewport, this.viewportInsets);
      });
  }
  private planComposedFrame(targetIds: string[], composed: Rect[], board: SemanticBoardState, ownTargets: string[]): {
    camera: CameraState; scene: Rect; rects: Rect[]; held: boolean; withinFrame: boolean; minimumScale: number;
  } {
    const viewport = this.readViewport();
    const current = { panX: this.panX, panY: this.panY, scale: this.scale };
    // Keep explicitly requested cards ahead of their attachments even when
    // the host supplies no Beat targets.
    const layout = this.layout;
    const primary = this.operation?.action?.op === "board.focus" || !ownTargets.length ? targetIds : ownTargets;
    const own = layout ? focusTargetsInRegion(board, primary, this.activeRegionId)
      .flatMap((id) => { const rect = targetRect(board, layout, id); return rect ? [rect] : []; }) : [];
    // The elastic floor follows the actual composition, including explicit
    // comparisons that have no derivation or shared stage metadata.
    const widgets = new Set<Rect>();
    if (layout && composed.length > 1) {
      for (const id of Object.keys(board.nodes)) {
        const rect = layout.nodes[id];
        if (board.nodes[id]?.kind === SANDBOX_WIDGET_KIND && rect && composed.includes(rect)) widgets.add(rect);
      }
    }
    const joined = new Set(widgets);
    if (layout && widgets.size) for (const id of targetIds) {
      const rect = targetRect(board, layout, id);
      if (rect) joined.add(rect);
    }
    const rects = this.readableRects(composed, current, viewport, own, widgets, joined);
    const widgetFrame = rects.length > 1 && rects.some(rect => widgets.has(rect)) ? this.widgetCamera(rects) : undefined;
    const narrowed = rects.length < composed.length;
    const mode: AttentionMode = narrowed
      ? (rects.length > 1 ? "relationship" : "detail")
      : rects.length > 1 || targetIds.some((id) => Boolean(board.connections[id]))
        ? "relationship"
        : targetIds.some((id) => Boolean(board.groups[id]))
          ? "overview"
          : "detail";
    // A narrowed frame stays at the floor so the cards left beside it remain
    // as visible as possible, instead of zooming in on what was kept.
    let planned = widgetFrame ?? planFocusCamera(
      rects,
      current,
      viewport,
      mode,
      this.viewportInsets,
      this.automaticCameraMinimumScale,
      narrowed ? this.automaticCameraMinimumScale : this.automaticCameraMaximumScale,
    );
    // A portrait board can be narrower than one widget at the host floor.
    // Fit its controls by scaling the camera, keeping the iframe layout intact.
    let minimumScale = widgetFrame ? this.stageWidgetFloor() : this.automaticCameraMinimumScale;
    if (rects.length === 1 && targetIds.some(id => board.nodes[id]?.kind === SANDBOX_WIDGET_KIND && layout?.nodes[id] === rects[0])) {
      if (planned.scale < CONTEXT_READABLE_SCALE || !this.wholeWidgetFrame(rects, planned)) {
        // Spend the decorative margin, but keep the device floor even when
        // the natural-size widget then extends into the viewport insets.
        const ceiling = Math.max(CONTEXT_READABLE_SCALE, this.automaticCameraMaximumScale);
        planned = planFocusCamera(rects, current, viewport, "detail", { ...this.viewportInsets, focusMargin: 12 },
          CONTEXT_READABLE_SCALE, ceiling);
        if (!this.wholeWidgetFrame(rects, planned)) {
          planned = planFocusCamera(rects, current, viewport, "detail", { ...this.viewportInsets, focusMargin: 0 },
            CONTEXT_READABLE_SCALE, ceiling);
        }
      }
      minimumScale = Math.min(Math.max(minimumScale, CONTEXT_READABLE_SCALE), planned.scale);
    }
    const camera = narrowed && !widgetFrame ? this.towardLeftContext(planned, rects, composed, viewport) : planned;
    // Every automatic teaching request passes through here. When the scene
    // is already fully visible, close to the planned scale and near the
    // centre, keep the camera still instead of re-centring on each pointer,
    // focus or Beat boundary.
    // A request for part of the scene already on screen may stay a little
    // off-centre; a scene that adds content is centred properly.
    const scene = unionRects(rects);
    const framed = this.lastFramedScene;
    const withinFrame = Boolean(framed
      && scene.x >= framed.x - 1 && scene.y >= framed.y - 1
      && scene.x + scene.width <= framed.x + framed.width + 1
      && scene.y + scene.height <= framed.y + framed.height + 1);
    const centerShare = withinFrame ? HOLD_CENTER_SHARE_FRAMED : HOLD_CENTER_SHARE_NEW;
    // Within one Beat the composed frame already chose its scale, so a
    // request inside it never zooms in. A new Beat whose subject sits inside
    // a wider earlier frame is re-framed when it can be shown clearly larger.
    const beat = this.operation?.beat_id;
    const sameBeat = beat !== undefined && beat === this.lastFramedBeat;
    const readable = withinFrame && sameBeat ? 0 : Number.POSITIVE_INFINITY;
    const held = holdsTeachingFrame(rects, current, camera, viewport, this.viewportInsets, centerShare, readable, minimumScale);
    return { camera: held ? current : camera, scene, rects, held, withinFrame, minimumScale };
  }
  private onWheel(event: WheelEvent): void {
    if (this.inputOwner === "course-object") return;
    // Over a number line card the wheel zooms the line, never the board (decision 0024), also at the
    // line's limits and on a line too short to zoom at all.
    const line = numberLineZoomControl(boardWheelTargetsNumberLine(event.composedPath()) as Element | undefined);
    if (line) {
      event.preventDefault();
      if (event.deltaY === 0) return;
      line.zoomAt(event.ctrlKey ? trackpadPinchZoomFactor(event.deltaY, event.deltaMode)
        : event.deltaY < 0 ? NUMBER_LINE_ZOOM.wheelFactor : 1 / NUMBER_LINE_ZOOM.wheelFactor, event.clientX);
      return;
    }
    if (boardWheelTargetsInteractiveUi(event.composedPath())) return;
    event.preventDefault();
    this.beginManualNavigation();
    this.markLearnerMove();
    const rect = this.readViewport();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (event.ctrlKey) {
      // Trackpad pinch-to-zoom reports as ctrlKey+wheel: zoom smoothly,
      // proportional to pinch velocity, anchored at the pointer.
      this.zoomAt(trackpadPinchZoomFactor(event.deltaY, event.deltaMode), x, y);
      return;
    }
    // Ordinary mouse-wheel zoom keeps fixed steps (Miro-style).
    this.zoomAt(event.deltaY < 0 ? 1.1 : .9, x, y);
  }
  private beginManualNavigation(): void {
    this.cameraAuthority.beginManualNavigation();
    this.lastFramedScene = undefined;
    if (!this.viewport.classList.contains?.("manual-navigation")) this.viewport.classList.add("manual-navigation");
  }
  private resumeAutomaticCamera(): boolean {
    if (!this.cameraAuthority.resumeTeachingCamera()) return false;
    this.viewport.classList.remove("manual-navigation");
    this.showWholeNumberLines();
    return true;
  }
  /** The learner zoomed or moved a number line: manual navigation, as a pan or zoom of the board is (0024). */
  private numberLineZoomed(id: string, window: NumberLineWindow | undefined): void {
    if (window) this.numberLineWindows.set(id, window);
    else this.numberLineWindows.delete(id);
    this.beginManualNavigation();
    // The card redrew its line in place; its parts take the board's latest emphasis again.
    const element = this.nodeElements.get(id), node = this.board?.nodes[id];
    if (element && node) this.syncNodeFragmentEmphasis(element, node);
  }
  /** The teaching camera takes over again: every zoomed number line shows its whole range (0024 §7). */
  private showWholeNumberLines(): void {
    for (const id of this.numberLineWindows.keys()) {
      const element = this.nodeElements.get(id), node = this.board?.nodes[id];
      numberLineZoomControl(element)?.showWhole();
      if (element && node) this.syncNodeFragmentEmphasis(element, node);
    }
    this.numberLineWindows.clear();
  }
  private zoomAt(factor: number, x: number, y: number): void { const next = Math.min(BOARD_SCALE_MAX, Math.max(BOARD_SCALE_MIN, this.scale * factor)); const worldX = (x - this.panX) / this.scale; const worldY = (y - this.panY) / this.scale; this.scale = next; this.panX = x - worldX * next; this.panY = y - worldY * next; this.transform(); }
  private startCountersDrag(event: PointerEvent): boolean {
    const part = (event.target as Element).closest?.("[data-oll-drag]"), nodeId = part?.closest<HTMLElement>(".board-node")?.dataset.id;
    if (!part || !nodeId || this.variableDragging || !this.cardTapHandler?.live(nodeId)) return false;
    // A second finger while one drags is the card's too, and does nothing.
    const at = this.countersDragging ? undefined : countersDrag(part, event.clientX);
    if (!at && !this.countersDragging) return false;
    event.preventDefault();
    event.stopPropagation();
    if (!at) return true;
    this.countersDragging = { pointerId: event.pointerId, nodeId, input: studentInputMethod(event.pointerType), at, last: { kind: "", place: -1 } };
    this.captureBoardPointer(event);
    this.moveCountersDrag(at(event.clientX));
    return true;
  }
  private moveCountersDrag(to: { kind: string; place: number }): void {
    const drag = this.countersDragging;
    if (!drag || (to.kind === drag.last.kind && to.place === drag.last.place)) return;
    drag.last = to;
    this.cardTapHandler?.tap(drag.nodeId, { ...to, phase: "move" }, drag.input);
  }
  private updateVariableDrag(event: PointerEvent): void {
    const drag = this.variableDragging;
    const variable = drag && this.board?.variables?.[drag.alias];
    if (!drag || !variable || !this.variableInputHandler || drag.rect.width <= 0 || drag.rect.height <= 0) return;
    const x = (event.clientX - drag.rect.left) / drag.rect.width * drag.viewBoxWidth;
    const y = (event.clientY - drag.rect.top) / drag.rect.height * drag.viewBoxHeight;
    let value: number;
    if (drag.line) {
      // Along the line, snapped to its smallest tick, within the variable's range.
      // Inside the window the line shows when it is zoomed in (decision 0024); the same stops either way.
      value = Math.min(variable.max, Math.max(variable.min, numberLineDragValue(drag.line, x)));
      if (value === drag.lastValue) return;
    } else {
      const rawAngle = Math.atan2(drag.centerY - y, x - drag.centerX);
      value = angleControlValue(rawAngle, variable.value, variable.min, variable.max, variable.unit);
    }
    if (Number.isFinite(value)) {
      drag.lastValue = value;
      this.variableInputHandler(drag.alias, value, {
        phase: "update",
        control: drag.line ? "number_line_point" : "geometry_point",
        input: drag.input,
        ...(drag.operationId ? { operation_id: drag.operationId } : {}),
      });
    }
  }
  private onPointerDown(event: PointerEvent): void {
    // Pan overrides work in every tool mode: middle/right-button drags always
    // pan, and so does a left-button drag while space is held. Ink lets these
    // bubble here from its capture-phase handler (cross-reference:
    // prepareBoardInput in packages/ink-runtime/src/runtime.ts); P5 long-press
    // marquee will instead decide after a delay whether ink intercepts.
    const auxiliaryPan = isAuxiliaryPanButton(event.button);
    const spacePan = event.button === 0 && this.spacePanHeld;
    // While ink owns primary input, the only touch downs that can bubble here
    // are ones ink deliberately released: palm-rejected touches (pen in use)
    // and, in select mode, touches whose long-press marquee arbitration is
    // still pending. Both are pan candidates — the multi-pointer gesture
    // recognizer already tolerates a pen stroke happening alongside.
    // A host with writing zones also releases every press outside them (`takePointer`), pen and mouse included.
    const released = this.releasedPresses.has(event);
    const inkReleasedTouchPan = released || (this.inputOwner === "ink" && event.pointerType === "touch");
    if (
      (this.inputOwner !== "runtime" && !auxiliaryPan && !spacePan && !inkReleasedTouchPan)
      || boardInputTargetsInteractiveUi(event.composedPath())
    ) return;
    // A drag across a picture's squares, or of its grip (decision 0049), is the card's; so is the press that begins it.
    if (!released && !auxiliaryPan && !spacePan && event.button === 0 && this.startCountersDrag(event)) return;
    // A tap on a card the learner works on (decision 0023) is the card's, not a pan. A press the ink layer left to the
    // board (`takePointer`) is the board's wherever it lands: it may be the second finger of a pinch.
    const tapTarget = released ? null : settledTapTarget((event.target as Element).closest?.("[data-oll-tap]") ?? null, event.clientX, event.clientY);
    if (tapTarget && !auxiliaryPan && !spacePan && event.button === 0 && (tapTarget === SWALLOWED_TAP || this.tapCard(tapTarget, studentInputMethod(event.pointerType)))) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (this.variableDragging) return;
    const control = (event.target as Element).closest<SVGElement>("[data-oll-variable-control]");
    const svg = control?.closest<SVGSVGElement>("svg");
    const alias = control?.dataset.ollVariableControl;
    const centerX = Number(control?.dataset.angleCenterX);
    const centerY = Number(control?.dataset.angleCenterY);
    const viewBox = svg?.viewBox.baseVal;
    const variable = alias ? this.board?.variables?.[alias] : undefined;
    const line = control?.dataset.ollControlKind === "number_line_point" ? numberLineDrag(control) : undefined;
    if (
      !auxiliaryPan && !spacePan && !inkReleasedTouchPan
      && line && svg && alias && variable && this.variableInputHandler
      && viewBox && Number.isFinite(viewBox.width) && viewBox.width > 0 && Number.isFinite(viewBox.height) && viewBox.height > 0
    ) {
      event.preventDefault();
      const input = studentInputMethod(event.pointerType);
      const operationId = this.variableInputHandler(alias, variable.value, { phase: "start", control: "number_line_point", input });
      this.variableDragging = {
        pointerId: event.pointerId,
        alias, ...(typeof operationId === "string" ? { operationId } : {}), input, lastValue: variable.value,
        centerX: 0, centerY: 0, rect: svg.getBoundingClientRect(), viewBoxWidth: viewBox.width, viewBoxHeight: viewBox.height, line,
      };
      this.captureBoardPointer(event);
      this.updateVariableDrag(event);
      return;
    }
    if (
      !auxiliaryPan && !spacePan && !inkReleasedTouchPan
      && control && svg && alias && variable && this.variableInputHandler
      && Number.isFinite(centerX) && Number.isFinite(centerY)
      && viewBox && Number.isFinite(viewBox.width) && viewBox.width > 0
      && Number.isFinite(viewBox.height) && viewBox.height > 0
    ) {
      event.preventDefault();
      const input = studentInputMethod(event.pointerType);
      const operationId = this.variableInputHandler(alias, variable.value, {
        phase: "start",
        control: "geometry_point",
        input,
      });
      this.variableDragging = {
        pointerId: event.pointerId,
        alias,
        ...(typeof operationId === "string" ? { operationId } : {}),
        input,
        lastValue: variable.value,
        centerX,
        centerY,
        rect: svg.getBoundingClientRect(),
        viewBoxWidth: viewBox.width,
        viewBoxHeight: viewBox.height,
      };
      this.captureBoardPointer(event);
      this.updateVariableDrag(event);
      return;
    }
    // Middle-button autoscroll and other button defaults would fight the pan.
    if (auxiliaryPan || spacePan) event.preventDefault();
    if (!this.gesture.isActive()) this.interruptGlide();
    this.beginManualNavigation();
    // A finger or mouse on a number line card may pinch its line, or move the line when it is zoomed in
    // (decision 0024); the recognizer follows at most two pointers, and so does this. One the ink layer left to the
    // board moves the board, wherever it lands.
    if (this.lineGesturePointers.size < 2 || this.lineGesturePointers.has(event.pointerId)) {
      const card = auxiliaryPan || spacePan || released ? null : (event.target as Element).closest?.(".board-node[data-kind='number_line']") ?? null;
      const line = numberLineZoomControl(card);
      this.lineGesturePointers.set(event.pointerId, card && line ? { card, onLine: line.onLine(event.target) } : undefined);
    }
    if (!this.lineGesturePointers.has(event.pointerId)) return;
    this.feedGesture(event, "down");
    this.captureBoardPointer(event);
    if (spacePan) this.spacePanPointerId = event.pointerId;
    if (!this.gesture.isActive()) return;
    // Camera authority can change mid-gesture. Suppress transitions on the
    // moving layer itself until the last pointer leaves.
    if (this.gestureTransition === undefined) {
      this.gestureTransition = this.world.style.transition;
      this.world.style.transition = "none";
    }
  }
  private widgetsNavigating(): boolean {
    return this.inputOwner === "runtime" && !this.variableDragging && !this.countersDragging;
  }
  private syncWidgetInput(): void {
    if (!this.sandboxWidgetsEnabled || this.disposed) return;
    const navigating = this.widgetsNavigating(), gestureActive = this.gesture.isActive();
    for (const card of this.nodeElements.values()) setSandboxWidgetNavigating(card, navigating, gestureActive);
  }
  private captureBoardPointer(event: PointerEvent): void {
    // Keep even a newly ready frame covered if the browser cannot capture.
    try { this.viewport.setPointerCapture?.(event.pointerId); } catch { /* Pointer already inactive. */ }
    this.syncWidgetInput();
    if (event.pointerType === "mouse" && !this.mouseDrag) {
      // Middle and right buttons also start pans. Track the initiating button.
      const buttonMask = event.button === 1 ? 4 : event.button === 2 ? 2 : 1;
      this.mouseDrag = { pointerId: event.pointerId, buttonMask, cursor: this.viewport.style.cursor };
      this.viewport.style.cursor = "grabbing";
    }
  }
  private releaseBoardPointer(pointerId: number): void {
    if (this.mouseDrag && this.mouseDrag.pointerId === pointerId) {
      this.viewport.style.cursor = this.mouseDrag.cursor;
      this.mouseDrag = undefined;
    }
    if (this.viewport.hasPointerCapture?.(pointerId)) this.viewport.releasePointerCapture(pointerId);
  }
  private resetGesture(): void {
    this.gesture.reset();
    for (const id of this.lineGesturePointers.keys()) this.releaseBoardPointer(id);
    this.lineGesturePointers.clear();
  }
  private finishGestureStyles(): void {
    this.syncWidgetInput();
    if (this.gestureTransition === undefined) return;
    this.world.style.transition = this.gestureTransition;
    this.gestureTransition = undefined;
  }
  private onPointerMove(event: PointerEvent): void {
    if (event.pointerType === "mouse" && this.mouseDrag && this.mouseDrag.pointerId === event.pointerId
        && (event.buttons & this.mouseDrag.buttonMask) === 0) {
      this.onPointerEnd(event, "cancel");
      return;
    }
    if (this.countersDragging && this.countersDragging.pointerId === event.pointerId) {
      event.preventDefault();
      this.moveCountersDrag(this.countersDragging.at(event.clientX));
      return;
    }
    if (this.variableDragging && this.variableDragging.pointerId === event.pointerId) {
      event.preventDefault();
      this.updateVariableDrag(event);
      return;
    }
    if (!this.gesture.isActive()) return;
    this.feedGesture(event, "move");
  }
  private onPointerEnd(event: PointerEvent, type: "up" | "cancel"): void {
    if (this.countersDragging && this.countersDragging.pointerId === event.pointerId) {
      const { nodeId, at, last, input } = this.countersDragging;
      this.countersDragging = undefined;
      this.releaseBoardPointer(event.pointerId);
      this.syncWidgetInput();
      this.cardTapHandler?.tap(nodeId, type === "up" ? { ...at(event.clientX), phase: "end" } : { ...last, phase: "cancel" }, input);
      return;
    }
    if (this.variableDragging && this.variableDragging.pointerId === event.pointerId) this.finishVariableDrag();
    if (!this.lineGesturePointers.has(event.pointerId)) return;
    if (event.pointerId === this.spacePanPointerId) this.spacePanPointerId = undefined;
    this.beginManualNavigation();
    this.feedGesture(event, type);
    this.releaseBoardPointer(event.pointerId);
    if (!this.gesture.isActive()) {
      this.finishGestureStyles();
      this.resumeInterruptedGlide();
      // A teaching focus deferred while the gesture owned the camera is
      // replayed exactly once, when the last pointer lifts.
      this.replayPendingCameraFocus();
    }
  }
  private feedGesture(event: PointerEvent, type: GesturePointerEventType): void {
    const rect = this.readViewport();
    const actions = this.gesture.handlePointer({
      pointerId: event.pointerId,
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      type,
    });
    this.applyGestureActions(actions);
    if (type === "up" || type === "cancel") this.lineGesturePointers.delete(event.pointerId);
    if (!this.gesture.isActive()) this.lineGesturePointers.clear();
  }
  /**
   * The number line a board gesture moves instead of the camera (decision 0024): two fingers that went
   * down on one number line card zoom its line, and one pointer that went down on a zoomed line moves it.
   * Anything else (one finger on a line at rest, a pinch across two cards) moves the board as before.
   */
  private gestureNumberLine(): NumberLineZoomControl | undefined {
    const pointers = [...this.lineGesturePointers.values()];
    const first = pointers[0];
    if (!first || pointers.some((pointer) => pointer?.card !== first.card)) return undefined;
    const line = numberLineZoomControl(first.card);
    if (!line?.zoomable) return undefined;
    const phase = this.gesture.phase;
    if (phase === "pinching" && pointers.length === 2) return line;
    if (phase === "panning" && pointers.length === 1 && first.onLine && line.zoomed) return line;
    return undefined;
  }
  private applyGestureActions(actions: BoardGestureAction[]): void {
    const line = this.gestureNumberLine();
    for (const action of actions) {
      if (line) {
        if (action.type === "panBy") line.panBy(action.dx);
        else if (action.type === "zoomAt") line.zoomAt(action.factor, action.x + this.readViewport().left);
        continue;
      }
      if ((action.type === "panBy" && (action.dx !== 0 || action.dy !== 0)) || (action.type === "zoomAt" && action.factor !== 1)) this.markLearnerMove();
      if (action.type === "panBy") {
        this.panX += action.dx;
        this.panY += action.dy;
        this.transform();
      } else if (action.type === "zoomAt") {
        this.zoomAt(action.factor, action.x, action.y);
      }
    }
  }

  private finishVariableDrag(): void {
    const drag = this.variableDragging;
    if (!drag) return;
    this.variableDragging = undefined;
    this.releaseBoardPointer(drag.pointerId);
    this.syncWidgetInput();
    this.variableInputHandler?.(drag.alias, drag.lastValue, {
      phase: "commit",
      control: drag.line ? "number_line_point" : "geometry_point",
      input: drag.input,
      ...(drag.operationId ? { operation_id: drag.operationId } : {}),
    });
  }
}

/** The drag geometry a number line put on its point's handle (number-line-view.ts). */
function numberLineDrag(control: SVGElement): { x0: number; x1: number; min: number; max: number; grid: Pick<NumberLineContent, "range" | "ticks"> } | undefined {
  const { lineX0, lineX1, lineMin, lineMax, lineTicks } = control.dataset;
  const [x0, x1, min, max] = [lineX0, lineX1, lineMin, lineMax].map(Number);
  if (![x0, x1, min, max].every(Number.isFinite) || !(x1! > x0!) || !(max! > min!) || !lineTicks) return undefined;
  try {
    return { x0: x0!, x1: x1!, min: min!, max: max!, grid: JSON.parse(lineTicks) };
  } catch {
    return undefined;
  }
}

export function mountInfiniteBoard(
  viewport: HTMLElement,
  resolveAsset: ImageAssetResolver = () => undefined,
): MountedInfiniteBoard {
  if (viewport.querySelector(":scope > [data-oll-board-runtime-world]")) {
    throw new Error("This viewport already contains a mounted OLL board Runtime");
  }
  const document = viewport.ownerDocument;
  const createLayer = (className: string): HTMLDivElement => {
    const element = document.createElement("div");
    element.className = className;
    return element;
  };
  const createSvgLayer = (className: string): SVGSVGElement => {
    const element = document.createElementNS(SVG_NS, "svg");
    element.setAttribute("class", className);
    return element;
  };

  const world = createLayer("world");
  world.dataset.ollBoardRuntimeWorld = "";
  const connections = createSvgLayer("connection-layer");
  const groups = createLayer("layer group-layer");
  const nodes = createLayer("layer node-layer");
  const connectionLabels = createSvgLayer("connection-label-layer");
  const pointer = createLayer("teacher-pointer");
  pointer.hidden = true;
  pointer.textContent = "●";
  world.append(connections, groups, nodes, connectionLabels, pointer);
  const addedViewportClass = !viewport.classList.contains("viewport");
  viewport.classList.add("viewport", "oll-board-runtime");
  viewport.prepend(world);

  const elements: InfiniteBoardElements = { viewport, world, nodes, groups, connections, connectionLabels, pointer };
  const view = new InfiniteBoardView(viewport, world, nodes, groups, connections, connectionLabels, pointer, resolveAsset);
  return {
    view,
    elements,
    destroy() {
      view.dispose();
      world.remove();
      viewport.classList.remove("oll-board-runtime");
      if (addedViewportClass) viewport.classList.remove("viewport");
    },
  };
}

/** A tap the card takes without acting on it (see `settledTapTarget`). */
const SWALLOWED_TAP = Symbol("swallowed tap") as unknown as Element;

/**
 * The element a pointer tap acts on. A trading-mat unit still moving into or out of a tray (decision 0023)
 * is not tapped: a quick second tap where the next unit now lay hit it and took it back out (Learn on CI).
 * The tap goes to a settled unit of the same place under the pointer, else it is taken and does nothing: it
 * never falls through to a button the moving unit crosses, or to the board as a pan (review of #96).
 */
function settledTapTarget(target: Element | null, x: number, y: number): Element | null {
  if (!target?.classList.contains("base-ten-moving")) return target;
  const place = (target as SVGElement).dataset.place;
  const card = target.closest(".board-node");
  for (const hit of document.elementsFromPoint(x, y)) {
    if (target.contains(hit)) continue;
    const unit = hit.closest(".base-ten-unit");
    if (unit && !unit.classList.contains("base-ten-moving") && (unit as SVGElement).dataset.place === place && unit.closest(".board-node") === card && unit.hasAttribute("data-oll-tap")) return unit;
    break;
  }
  return SWALLOWED_TAP;
}
