import type { CanonicalEvent, SemanticBoardState } from "../../core/src/index.js";
import { SET_ACTION_OP } from "../../core/src/components.js";
import { SANDBOX_WIDGET_KIND } from "../../core/src/sandbox-widget.js";
import { HeadlessLessonPlayer, type PlaybackCompileOptions, type PlaybackOperation } from "../../player-core/src/index.js";
import { isTeachingVisualKind } from "./teaching-layout.js";
import { variableAnimationFocusTargets } from "./variable-targets.js";

/** An optional, speculative projection must never prevent ordinary playback. */
export type TeachingProjection = TeachingStep[] | "projection-error" | "work-limit";

/** One Beat of a Step as the layout planner needs it. */
export interface TeachingBeat {
  id: string;
  /** The visuals this Beat explains or operates; without any of its own, those its Step is about. */
  visuals: string[];
  /** The formulas and notes it writes or points at. */
  cards: string[];
  /** The visuals come only from the lesson's flow (an earlier Step's), not from anything this Step names. */
  implied?: true;
}

/**
 * One complete Step, projected ahead of playback. It holds nothing of later Steps, so a lesson whose Steps arrive one at
 * a time and the same lesson delivered whole give the same list. It is data for the host's own layout: nothing in it is
 * on the board, and a host must not show it.
 */
export interface TeachingStep {
  id: string;
  regionId: string;
  /** The cards this Step creates, in the order it creates them. */
  created: string[];
  beats: TeachingBeat[];
  /** The Step's cards in each state that can change their size: before every change to one, and at the Step's end. */
  states: SemanticBoardState[];
  /** The whole board at the Step's end. */
  end: SemanticBoardState;
}

/** Whether an action can give a card already on the board another size, or take it away. */
const resizes = (action: NonNullable<PlaybackOperation["action"]>, board: SemanticBoardState): boolean =>
  action.op === "board.create" ? action.node?.placement?.relation === "replaces"
    : action.op === "board.hide" || ["board.revise", SET_ACTION_OP, "lesson.variable.animate", "card.tap", "lesson.phase.start"].includes(action.op)
      // A widget keeps its card's size in every state.
      && board.nodes[action.target?.node_id ?? ""]?.kind !== SANDBOX_WIDGET_KIND;

const unique = (ids: string[]) => [...new Set(ids)];

/** The cards an action is about, with a group's members and a connection's ends. */
function actionCards(operation: PlaybackOperation, board: SemanticBoardState): string[] {
  const action = operation.action;
  if (!action) return [];
  const found: string[] = [];
  const seen = new Set<string>();
  const visit = (id: unknown): void => {
    if (typeof id !== "string" || seen.has(id)) return;
    seen.add(id);
    if (board.nodes[id]) { found.push(id); return; }
    for (const member of board.groups[id]?.members ?? []) visit(member);
    const connection = board.connections[id];
    for (const end of [connection?.from, connection?.to]) visit(end?.node_id ?? end?.group_id ?? end?.connection_id);
  };
  const target = action.target as Record<string, unknown> | undefined;
  if (action.op === "board.create") found.push(String(action.node?.id));
  for (const id of action.focus?.targets ?? []) visit(id);
  for (const id of [target?.node_id, target?.group_id, target?.connection_id]) visit(id);
  for (const member of action.group?.members ?? []) visit(member);
  for (const end of [action.connection?.from, action.connection?.to]) visit(end?.node_id ?? end?.group_id);
  visit(action.mark?.target.node_id);
  visit(action.link?.from.node_id);
  visit(action.link?.to.node_id);
  if (action.animation) variableAnimationFocusTargets(board, action.animation.variable).forEach(visit);
  return found;
}

/** The part of a board that sizes `ids`. */
function sizingState(board: SemanticBoardState, ids: Set<string>): SemanticBoardState {
  return structuredClone({
    ...board, groups: {}, connections: {}, focus: [],
    nodes: Object.fromEntries(Object.entries(board.nodes).filter(([id]) => ids.has(id))),
  });
}

/** Projects every complete Step of `events`. Steps in `known` (by id) are reused as they are: a Step never changes. */
export function projectTeachingSteps(
  events: CanonicalEvent[],
  options: PlaybackCompileOptions = {},
  known: ReadonlyMap<string, TeachingStep> = new Map(),
): TeachingStep[] {
  const player = new HeadlessLessonPlayer(events, { ...options, allowIncomplete: true });
  const steps: TeachingStep[] = [];
  const visual = (board: SemanticBoardState, id: string) => isTeachingVisualKind(String(board.nodes[id]?.kind ?? ""));
  let step: TeachingStep | undefined;
  let used: Array<TeachingBeat & { hidden: Set<string> }> = [];
  let before = new Set<string>();
  /** What the lesson last taught with, for a Step that names no visual. */
  let taught: string[] = [];

  player.walk((operation, board) => {
    if (!operation || !board) return;
    if (operation.type === "step.begin") {
      step = { id: operation.step_id!, regionId: "__legacy__", created: [], beats: [], states: [], end: board };
      used = [];
      before = new Set(Object.keys(board.nodes).filter((id) => !board.nodes[id]!.hidden));
      return;
    }
    if (!step) return;
    if (operation.type === "beat.begin") used.push({ id: operation.beat_id!, visuals: [], cards: [], hidden: new Set() });
    if (operation.type === "beat.end") {
      // Visibility belongs to this Beat. A later hide cannot erase an earlier teaching requirement.
      const beat = used.at(-1)!;
      beat.hidden = new Set(Object.keys(board.nodes).filter((id) => board.nodes[id]!.hidden));
      beat.visuals = beat.visuals.filter((id) => !beat.hidden.has(id));
      beat.cards = beat.cards.filter((id) => !beat.hidden.has(id));
    }
    if (operation.type === "action.apply" && operation.action) {
      const { action } = operation;
      if (!known.has(step.id) && step.created.length && resizes(action, board)) step.states.push(sizingState(board, new Set(step.created)));
      const beat = used.at(-1)!;
      if (action.op === "board.create" && action.node) {
        step.created.push(action.node.id);
        if (step.created.length === 1) step.regionId = action.node.region_id || "__legacy__";
        (isTeachingVisualKind(String(action.node.kind ?? "")) ? beat.visuals : beat.cards).push(action.node.id);
      } else {
        for (const id of actionCards(operation, board)) (visual(board, id) ? beat.visuals : beat.cards).push(id);
      }
    }
    if (operation.type !== "step.commit") return;
    const named = unique(used.flatMap((beat) => beat.visuals));
    // Before the Step reaches a visual, its Beats are about the one it will use that is already on the board.
    const inherited = named.filter((id) => before.has(id));
    let current = named.length ? inherited.slice(0, 1) : taught;
    step.beats = used.map((beat) => {
      current = beat.visuals.length ? unique(beat.visuals) : current.filter((id) => !beat.hidden.has(id));
      const implied = !named.length && current.length > 0;
      return { id: beat.id, visuals: current, cards: unique(beat.cards), ...(implied ? { implied: true as const } : {}) };
    });
    taught = current;
    const done = known.get(step.id);
    if (done) steps.push(done);
    else {
      if (!step.created.length) step.regionId = board.nodes[step.beats.flatMap((beat) => [...beat.visuals, ...beat.cards])[0] ?? ""]?.region_id || step.regionId;
      step.states.push(sizingState(board, new Set(step.created)));
      step.end = structuredClone(board);
      steps.push(step);
    }
    step = undefined;
  });
  return steps;
}
