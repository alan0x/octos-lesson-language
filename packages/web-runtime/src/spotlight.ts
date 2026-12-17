import type { SemanticBoardState } from "../../core/src/index.js";
import type { PlaybackOperation, PlaybackOutlineStep } from "../../player-core/src/index.js";
import { variableAnimationFocusTargets } from "./variable-targets.js";

/**
 * The spotlight (North Star M1a): the cards the lesson is about at this point of playback. A stage board keeps them
 * at full strength and dims the rest of the lesson.
 *
 * It is a function of the lesson and the playback position only, never of what was shown before, so playing to a
 * point and seeking to it give the same set. It is every card the latest Beat begun has acted on so far: focused,
 * written, revised, emphasised, connected, grouped, pointed at, or moved by an animated variable. Only operations
 * already applied count (those before `cursor`). Each target is resolved to the cards shown on the board now: a group
 * to its members, a connection to its two ends, a fragment to its card, a replaced card to its replacement.
 *
 * The latest Beat begun keeps the spotlight after it ends, through the Step's commit and the next Step's opening,
 * until the next Beat begins. When none of its cards is on the board (a Beat that writes only after its speech), the
 * latest earlier Beat with a card on the board keeps it, so attention stays until something replaces it. Before the
 * first Beat and once the lesson has closed (until a Beat begins after the close), nothing is spotlit; an empty result
 * dims nothing.
 */
export function spotlightTargets(input: {
  board: SemanticBoardState | null | undefined;
  operations: readonly PlaybackOperation[];
  outline: readonly PlaybackOutlineStep[];
  /** The player's cursor: the number of operations applied. */
  cursor: number;
}): string[] {
  const { board, operations, outline, cursor } = input;
  if (!board) return [];
  const applied = operations.slice(0, cursor);
  // A close ends the spotlight; a Beat begun after it (a stream that goes on) starts it again.
  let closedAt = -1;
  applied.forEach((operation, index) => { if (operation.type === "lesson.close") closedAt = index; });
  const beats = outline.flatMap((step) => step.beats);
  for (let index = beats.length - 1; index >= 0; index -= 1) {
    const beat = beats[index]!;
    if (beat.start_cursor >= cursor) continue;
    if (beat.start_cursor < closedAt) break;
    const candidates = applied.slice(beat.start_cursor, beat.end_cursor).flatMap((operation) => operationTargets(board, operation));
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
