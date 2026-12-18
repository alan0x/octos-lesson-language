import type { CanonicalAction, SemanticBoardState } from "../../core/src/index.js";
import type { PlaybackOperation } from "../../player-core/src/index.js";

export interface TeachingRectObservation {
  id: string;
  kind: string;
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
  fully_in_view: boolean;
}

export interface TeachingFrameObservation {
  profile: "octos.teaching-playback.observation";
  version: "0.1";
  lesson_id: string;
  cursor: number;
  operation_type: PlaybackOperation["type"];
  beat_id?: string;
  action_op?: CanonicalAction["op"];
  viewport: { width: number; height: number };
  world_scale: number;
  node_count: number;
  connection_count: number;
  group_count: number;
  new_nodes: number;
  new_connections: number;
  new_groups: number;
  focus_targets: string[];
  focal_nodes: TeachingRectObservation[];
  active_targets: TeachingRectObservation[];
  min_focal_node_width: number | null;
  /** Whether every focused card fits on screen at once with body text of at least 12.5 px. */
  focus_fits_readably: boolean;
  /** The same, for the current action's targets. */
  active_targets_fit_readably: boolean;
  min_focal_body_font_px: number | null;
  min_focal_diagram_edge_px: number | null;
  math_errors: number;
  content_overflows: string[];
  label_node_overlaps: Array<{ label_id: string; node_id: string }>;
  duplicate_internal_connections: string[];
  image_load_failures: string[];
  image_pending: string[];
  node_instances: Record<string, string>;
  remounted_nodes: string[];
}

export interface TeachingGateIssue {
  code: string;
  message: string;
  targets?: string[];
}

export interface TeachingGateResult {
  passed: boolean;
  issues: TeachingGateIssue[];
}

const ROUND = 100;
function rounded(value: number): number { return Math.round(value * ROUND) / ROUND; }

function intersects(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function observeRect(element: Element, viewport: DOMRect, id: string): TeachingRectObservation {
  const rect = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  const visible = style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) > 0
    && rect.width >= 0 && rect.height >= 0 && intersects(
      new DOMRect(rect.left, rect.top, Math.max(1, rect.width), Math.max(1, rect.height)),
      viewport,
    );
  const tolerance = 1;
  return {
    id,
    kind: element instanceof HTMLElement ? element.dataset.kind ?? element.classList[0] ?? element.tagName.toLowerCase() : element.classList[0] ?? element.tagName.toLowerCase(),
    x: rounded(rect.left - viewport.left), y: rounded(rect.top - viewport.top),
    width: rounded(rect.width), height: rounded(rect.height), visible,
    fully_in_view: visible && rect.left >= viewport.left - tolerance && rect.top >= viewport.top - tolerance
      && rect.right <= viewport.right + tolerance && rect.bottom <= viewport.bottom + tolerance,
  };
}

function elementById(root: ParentNode, id: string): Element | undefined {
  const candidates = [...root.querySelectorAll<Element>("[data-id]")].filter((element) => (element as HTMLElement).dataset.id === id);
  const preferred = ["board-node", "board-group", "diagram-edge", "diagram-point", "diagram-region", "diagram-connection", "connection-line"];
  return preferred.flatMap((className) => candidates.filter((element) => element.classList.contains(className)))[0] ?? candidates[0];
}

function targetId(target: Record<string, unknown> | undefined): string | undefined {
  return target?.fragment_id as string | undefined
    ?? target?.node_id as string | undefined
    ?? target?.connection_id as string | undefined
    ?? target?.group_id as string | undefined;
}

function activeTargetIds(action: CanonicalAction | undefined): string[] {
  // Hiding a card is meant to take it off the board.
  if (!action || action.op === "board.hide") return [];
  if (action.op === "board.focus") return [...(action.focus?.targets ?? [])];
  const direct = action.node?.id ?? action.connection?.id ?? action.group?.id ?? targetId(action.target as Record<string, unknown> | undefined);
  return direct ? [direct] : [];
}

function memberNodeIds(board: SemanticBoardState, targets: readonly string[]): string[] {
  const result = new Set<string>();
  const visit = (id: string, seen = new Set<string>()) => {
    if (seen.has(id)) return;
    seen.add(id);
    if (board.nodes[id]) { result.add(id); return; }
    const group = board.groups[id];
    for (const member of (group?.members as string[] | undefined) ?? []) visit(member, seen);
  };
  for (const target of targets) visit(target);
  return [...result];
}

function focalNodeIds(board: SemanticBoardState): string[] {
  return memberNodeIds(board, board.focus);
}

// A group whose frame would cover unrelated cards is drawn without a frame,
// so what the learner sees of it is its member cards.
function observeFramelessGroup(world: HTMLElement, board: SemanticBoardState, viewport: DOMRect, id: string): TeachingRectObservation | undefined {
  if (!board.groups[id]) return undefined;
  const members = memberNodeIds(board, [id]).map((member) => elementById(world, member)).filter(Boolean) as Element[];
  if (!members.length) return undefined;
  const rects = members.map((element) => observeRect(element, viewport, id));
  const left = Math.min(...rects.map((rect) => rect.x)); const top = Math.min(...rects.map((rect) => rect.y));
  return {
    id, kind: "group-members", x: left, y: top,
    width: rounded(Math.max(...rects.map((rect) => rect.x + rect.width)) - left),
    height: rounded(Math.max(...rects.map((rect) => rect.y + rect.height)) - top),
    visible: rects.some((rect) => rect.visible), fully_in_view: rects.every((rect) => rect.fully_in_view),
  };
}

// The computed font size ignores the board camera and fitted-math transforms,
// so a 14 px card text at camera scale 0.3 still reads as 14. Compare the
// rendered box with its layout box to get the size the learner actually sees.
function onScreenScale(element: Element): number {
  if (!(element instanceof HTMLElement) || element.offsetWidth <= 0) return 1;
  return element.getBoundingClientRect().width / element.offsetWidth;
}

export const MIN_READABLE_TEXT_PX = 12.5;

// Cards that cannot share the screen without shrinking text below the
// readable size may be framed one at a time: the teaching camera keeps the
// newest readable and leaves earlier ones beside the frame.
function fitsReadably(rects: TeachingRectObservation[], usable: { width: number; height: number }, minimumFont: number | null): boolean {
  if (rects.length < 2 || minimumFont === null) return true;
  const left = Math.min(...rects.map((rect) => rect.x)); const top = Math.min(...rects.map((rect) => rect.y));
  const width = Math.max(...rects.map((rect) => rect.x + rect.width)) - left;
  const height = Math.max(...rects.map((rect) => rect.y + rect.height)) - top;
  const shrink = Math.min(1, usable.width / Math.max(1, width), usable.height / Math.max(1, height));
  return minimumFont * shrink >= MIN_READABLE_TEXT_PX;
}

function minimumFontSize(nodes: Element[]): number | null {
  const sizes: number[] = [];
  for (const node of nodes) {
    const candidates = node.querySelectorAll<Element>(
      ".node-title, .content-list, .content-table, .diagram-sequence, .math-render, :scope > div:not(.node-caption):not(.node-title)",
    );
    for (const element of candidates) {
      if (!element.textContent?.trim()) continue;
      const size = Number.parseFloat(getComputedStyle(element).fontSize) * onScreenScale(element);
      if (Number.isFinite(size)) sizes.push(size);
    }
  }
  return sizes.length ? rounded(Math.min(...sizes)) : null;
}

function minimumDiagramEdge(nodes: Element[]): number | null {
  const majorEdges = nodes.map((node) => [...node.querySelectorAll<SVGElement>(".diagram-edge")].map((edge) => {
    const rect = edge.getBoundingClientRect();
    return Math.hypot(rect.width, rect.height);
  })).filter((lengths) => lengths.length).map((lengths) => Math.max(...lengths));
  return majorEdges.length ? rounded(Math.min(...majorEdges)) : null;
}

function worldScale(world: HTMLElement): number {
  const transform = getComputedStyle(world).transform;
  if (!transform || transform === "none") return 1;
  return rounded(new DOMMatrixReadOnly(transform).a);
}

export function collectTeachingObservation(input: {
  viewport: HTMLElement;
  world: HTMLElement;
  board: SemanticBoardState;
  operation: PlaybackOperation;
  cursor: number;
  /** Host chrome over the board; content beneath it is not visible to the learner. */
  insets?: { top?: number; right?: number; bottom?: number; left?: number };
}): TeachingFrameObservation {
  const { viewport, world, board, operation, cursor, insets = {} } = input;
  const viewportRect = viewport.getBoundingClientRect();
  const usable = {
    width: viewportRect.width - (insets.left ?? 0) - (insets.right ?? 0),
    height: viewportRect.height - (insets.top ?? 0) - (insets.bottom ?? 0),
  };
  const focalPairs = focalNodeIds(board).map((id) => ({ id, element: elementById(world, id) })).filter((pair) => pair.element) as Array<{ id: string; element: Element }>;
  const focalElements = focalPairs.map((pair) => pair.element);
  const focalNodes = focalPairs.map((pair) => observeRect(pair.element, viewportRect, pair.id));
  const activeIds = activeTargetIds(operation.action);
  const activeTargets = activeIds.map((id) => {
    const element = elementById(world, id);
    return element ? observeRect(element, viewportRect, id) : observeFramelessGroup(world, board, viewportRect, id) ?? {
      id, kind: "missing", x: 0, y: 0, width: 0, height: 0, visible: false, fully_in_view: false,
    };
  });

  const contentOverflows = [...world.querySelectorAll<HTMLElement>(".board-node")]
    .filter((element) => {
      const visualRoot = element.querySelector<HTMLElement>(".diagram-preview, .plot-preview, .lesson-image-frame");
      if (visualRoot) {
        const cardRect = element.getBoundingClientRect(); const contentRect = visualRoot.getBoundingClientRect(); const tolerance = 2;
        return contentRect.left < cardRect.left - tolerance || contentRect.right > cardRect.right + tolerance
          || contentRect.top < cardRect.top - tolerance || contentRect.bottom > cardRect.bottom + tolerance;
      }
      const rendered = element.matches(".kind-math")
        ? [...element.querySelectorAll<HTMLElement>(".math-fragment, .katex-display")]
        : [];
      const cardRect = element.getBoundingClientRect(); const tolerance = 2;
      return element.scrollWidth > element.clientWidth + 2 || element.scrollHeight > element.clientHeight + 2 || rendered.some((child) => {
        const contentRect = child!.getBoundingClientRect();
        return contentRect.left < cardRect.left - tolerance || contentRect.right > cardRect.right + tolerance
          || contentRect.top < cardRect.top - tolerance || contentRect.bottom > cardRect.bottom + tolerance;
      });
    })
    .map((element) => element.dataset.id ?? "unknown");

  const nodeElements = [...world.querySelectorAll<HTMLElement>(".board-node")];
  const labelNodeOverlaps: Array<{ label_id: string; node_id: string }> = [];
  for (const label of world.querySelectorAll<SVGGElement>(".connection-label-badge")) {
    const labelRect = label.getBoundingClientRect();
    for (const node of nodeElements) {
      if (intersects(labelRect, node.getBoundingClientRect())) {
        labelNodeOverlaps.push({ label_id: label.dataset.id ?? "unknown", node_id: node.dataset.id ?? "unknown" });
      }
    }
  }

  const internalIds = new Set([...world.querySelectorAll<SVGElement>(".diagram-connection")].map((element) => element.dataset.id).filter(Boolean) as string[]);
  const externalIds = new Set([...world.querySelectorAll<SVGElement>(".connection-line")].map((element) => element.dataset.id).filter(Boolean) as string[]);
  const duplicateInternalConnections = [...internalIds].filter((id) => externalIds.has(id));
  const images = [...world.querySelectorAll<HTMLImageElement>(".lesson-image")];
  const imageLoadFailures = [
    ...images.filter((image) => image.complete && image.naturalWidth === 0)
      .map((image) => image.closest<HTMLElement>(".board-node")?.dataset.id ?? image.src),
    // A learner ink snapshot the host could not resolve is a missing asset too.
    ...[...world.querySelectorAll<HTMLElement>(".lesson-ink-missing")]
      .map((element) => element.closest<HTMLElement>(".board-node")?.dataset.id ?? element.dataset.snapshotId ?? "ink"),
  ];
  const imagePending = images.filter((image) => !image.complete)
    .map((image) => image.closest<HTMLElement>(".board-node")?.dataset.id ?? image.src);
  const nodeInstances = Object.fromEntries(nodeElements.map((element) => [element.dataset.id ?? "unknown", element.dataset.instanceId ?? "missing"]));

  return {
    profile: "octos.teaching-playback.observation", version: "0.1", lesson_id: operation.lesson_id,
    cursor, operation_type: operation.type, ...(operation.beat_id ? { beat_id: operation.beat_id } : {}),
    ...(operation.action?.op ? { action_op: operation.action.op } : {}),
    viewport: { width: rounded(viewportRect.width), height: rounded(viewportRect.height) }, world_scale: worldScale(world),
    node_count: Object.keys(board.nodes).length, connection_count: Object.keys(board.connections).length, group_count: Object.keys(board.groups).length,
    new_nodes: 0, new_connections: 0, new_groups: 0,
    focus_targets: [...board.focus], focal_nodes: focalNodes, active_targets: activeTargets,
    min_focal_node_width: focalNodes.length ? rounded(Math.min(...focalNodes.map((node) => node.width))) : null,
    focus_fits_readably: fitsReadably(focalNodes, usable, minimumFontSize(focalElements)),
    active_targets_fit_readably: fitsReadably(activeTargets, usable, minimumFontSize(activeIds.map((id) => elementById(world, id)).filter(Boolean) as Element[])),
    min_focal_body_font_px: minimumFontSize(focalElements), min_focal_diagram_edge_px: minimumDiagramEdge(focalElements),
    math_errors: world.querySelectorAll(".katex-error, .math-as-text").length, content_overflows: [...new Set(contentOverflows)],
    label_node_overlaps: labelNodeOverlaps, duplicate_internal_connections: duplicateInternalConnections,
    image_load_failures: imageLoadFailures, image_pending: imagePending,
    node_instances: nodeInstances, remounted_nodes: [],
  };
}

export function evaluateTeachingObservation(observation: TeachingFrameObservation): TeachingGateResult {
  const issues: TeachingGateIssue[] = [];
  const add = (code: string, message: string, targets?: string[]) => issues.push({ code, message, ...(targets?.length ? { targets } : {}) });

  if (observation.math_errors) add("G3_MATH_ERROR", `${observation.math_errors} KaTeX render error(s)`);
  if (observation.content_overflows.length) add("G3_CONTENT_OVERFLOW", "Rendered content exceeds its board card", observation.content_overflows);
  if (observation.label_node_overlaps.length) add("G1_LABEL_NODE_OVERLAP", "Connection label overlaps a board node", observation.label_node_overlaps.map((item) => `${item.label_id}->${item.node_id}`));
  if (observation.duplicate_internal_connections.length) add("G1_DUPLICATE_DIAGRAM_CONNECTION", "Diagram-internal connection was also rendered on the outer board", observation.duplicate_internal_connections);
  if (observation.image_load_failures.length) add("G3_ASSET_LOAD_FAILED", "A lesson image failed to load", observation.image_load_failures);
  if (observation.image_pending.length) add("G3_ASSET_NOT_READY", "A lesson image was observed before loading completed", observation.image_pending);
  if (observation.remounted_nodes.length) add("G1_NODE_REMOUNTED", "An existing board node was destroyed and recreated during playback", observation.remounted_nodes);

  if (observation.operation_type === "action.apply" && observation.active_targets.length) {
    const missing = observation.active_targets.filter((target) => !target.visible).map((target) => target.id);
    const framedOneAtATime = observation.active_targets_fit_readably === false
      && observation.active_targets.some((target) => target.visible);
    if (missing.length && !framedOneAtATime) add("G1_ACTIVE_TARGET_NOT_VISIBLE", "The current action target is not visible", missing);
  }

  if (observation.operation_type === "beat.end") {
    if (!observation.focus_targets.length) add("G1_MISSING_BEAT_FOCUS", "Beat ends without an explicit teaching focus");
    const outOfView = observation.focal_nodes.filter((node) => !node.fully_in_view).map((node) => node.id);
    const framedOneAtATime = observation.focus_fits_readably === false
      && observation.focal_nodes.some((node) => node.fully_in_view);
    if (outOfView.length && !framedOneAtATime) add("G3_FOCUS_OUT_OF_VIEW", "Focused board node is outside the viewport", outOfView);
    // Cards are sized to their content, so a short formula is a narrow card
    // that is still readable. Card width is recorded, not gated; readability
    // is judged by on-screen text size and diagram edge length.
    // Desktop hosts read teaching rows at camera scale 0.9, which shows 14 px
    // body text at about 12.6 px on screen.
    if (observation.min_focal_body_font_px !== null && observation.min_focal_body_font_px < MIN_READABLE_TEXT_PX) {
      add("G3_TEXT_TOO_SMALL", `Smallest focused body text is ${observation.min_focal_body_font_px}px on screen; expected at least 12.5px`);
    }
    if (observation.min_focal_diagram_edge_px !== null && observation.min_focal_diagram_edge_px < 120) {
      add("G3_DIAGRAM_TOO_SMALL", `Smallest focused diagram edge is ${observation.min_focal_diagram_edge_px}px; expected at least 120px`);
    }
    if (observation.new_nodes > 3) add("G2_TOO_MANY_NEW_NODES", `Beat creates ${observation.new_nodes} nodes; expected at most 3`);
  }
  return { passed: issues.length === 0, issues };
}
