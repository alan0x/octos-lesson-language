import type { SemanticBoardState } from "../../core/src/index.js";
import type { PlaybackOperation, PlaybackOutlineStep } from "../../player-core/src/index.js";
import { variableAnimationFocusTargets } from "./variable-targets.js";

/**
 * The spotlight (North Star M1a): the cards the lesson is about at this point of playback. A stage board keeps them
 * at full strength and dims the rest of the lesson.
 *
 * It is a function of the lesson and the playback position only, never of what was shown before, so playing to a
 * point and seeking to it give the same set. It is the current Beat's composition (the cards its focus names, or,
 * when it names none, every card its actions touch; the same set the host camera composes, `compositionTargets`)
 * together with every card the Beat has acted on so far: written, revised, marked, pointed at, tapped, set, or
 * moved by an animated variable. Each target is resolved to the cards shown on the board now: a group to its
 * members, a connection to its two ends, a fragment to its card, a replaced card to its replacement.
 *
 * When none of those cards is on the board yet (a Beat that writes only after its speech), the latest earlier Beat
 * with a card on the board keeps the spotlight, so attention stays until something replaces it. An empty result means
 * nothing is spotlit and nothing is dimmed.
 */
export function spotlightTargets(input: {
  board: SemanticBoardState | null | undefined;
  operations: readonly PlaybackOperation[];
  outline: readonly PlaybackOutlineStep[];
  /** The Beat playing (the current operation's Beat, else the snapshot's). */
  beatId: string | undefined;
  /** The player's cursor: operations up to and including it count for the current Beat (as `compositionTargets`). */
  cursor: number;
}): string[] {
  const { board, operations, outline, beatId, cursor } = input;
  if (!board || !beatId) return [];
  const beats = outline.flatMap((step) => step.beats);
  const current = beats.findIndex((beat) => beat.id === beatId);
  if (current < 0) return [];
  for (let index = current; index >= 0; index -= 1) {
    const beat = beats[index]!;
    const last = index === current ? Math.min(beat.end_cursor - 1, cursor) : beat.end_cursor - 1;
    const candidates = [
      ...beat.focus_targets,
      ...operations.slice(beat.start_cursor, last + 1).flatMap((operation) => operationTargets(board, operation)),
    ];
    const shown = resolveShownNodes(board, candidates);
    if (shown.length) return shown;
  }
  return [];
}

/** The cards an operation acts on (none for one that only leaves the board or changes no card). */
function operationTargets(board: SemanticBoardState, operation: PlaybackOperation): string[] {
  const action = operation.action;
  if (!action || action.op === "board.hide") return [];
  if (action.op === "board.focus") return action.focus?.targets ?? [];
  if (action.op === "lesson.variable.animate") {
    const variable = action.animation?.variable;
    return typeof variable === "string" ? variableAnimationFocusTargets(board, variable) : [];
  }
  const target = action.target;
  return [
    action.node?.id,
    action.connection?.id,
    action.group?.id,
    target?.node_id,
    target?.group_id,
    target?.connection_id,
  ].filter((id): id is string => typeof id === "string" && id.length > 0);
}

/** Each target as the cards shown on the board for it, in order, without repeats. */
export function resolveShownNodes(board: SemanticBoardState, targets: readonly string[]): string[] {
  const shown: string[] = [];
  const add = (id: string | undefined) => { if (id && !shown.includes(id)) shown.push(id); };
  const resolve = (id: string, seen: Set<string>): void => {
    if (seen.has(id)) return;
    seen.add(id);
    if (board.nodes[id]) { add(shownInPlaceOf(board, id)); return; }
    const group = board.groups[id];
    if (group) { for (const member of group.members ?? []) resolve(member, seen); return; }
    const connection = board.connections[id];
    if (connection) {
      for (const end of [connection.from, connection.to]) {
        const endId = end?.node_id ?? end?.group_id ?? end?.connection_id;
        if (endId) resolve(endId, seen);
      }
      return;
    }
    const fragment = id.indexOf(":fragment:");
    if (fragment > 0) resolve(id.slice(0, fragment), seen);
  };
  for (const target of targets) resolve(target, new Set());
  return shown;
}

/** The card shown in place of `id`: itself, its final replacement, or none (as `visibleBoard`). */
function shownInPlaceOf(board: SemanticBoardState, id: string, seen = new Set<string>()): string | undefined {
  const node = board.nodes[id];
  if (!node || seen.has(id)) return undefined;
  seen.add(id);
  if (!node.hidden) return id;
  return typeof node.replaced_by === "string" ? shownInPlaceOf(board, node.replaced_by, seen) : undefined;
}
