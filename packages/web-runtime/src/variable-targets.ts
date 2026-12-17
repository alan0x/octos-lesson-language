import type { SemanticBoardState } from "../../core/src/index.js";

/** The cards whose bindings or plotted curves use `variable`: what an animation of it moves. */
export function variableAnimationFocusTargets(
  board: SemanticBoardState,
  variable: string,
): string[] {
  const token = new RegExp(`(^|[^a-z0-9_])${variable.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9_]|$)`, "i");
  return Object.values(board.nodes)
    .filter((node) => (
      (Array.isArray(node.content?.bindings) ? node.content.bindings : [])
        .some((binding: Record<string, unknown>) => typeof binding.expression === "string" && token.test(binding.expression))
      || (node.kind === "plot" && (Array.isArray(node.content?.curves) ? node.content.curves : [])
        .some((curve: Record<string, unknown>) => typeof curve.expression === "string" && token.test(curve.expression)))
    ))
    .map((node) => node.id);
}
