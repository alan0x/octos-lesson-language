/**
 * Algebra tiles as SVG (decision 0042 §3 `view: tiles`, §5, §12): one tile, positive in one colour and negative in a
 * second, each labelled (x², −x, 1); a pile past twelve as one tile and "× n" (the runtime's words, as coins write it);
 * and a tray's groups as `flowTiles` places them. The algebra tiles card and the area model's tile rectangle draw here.
 */
import { element, textAt, words, type CountersViewContext } from "./counters-svg.js";
import { tileLabel, type PlacedGroup, type TileKind } from "./tiles-plan.js";

/** The tiles' own words, as source texts the runtime localizes. */
export const TILES_WORDS = { times: "× {n}" } as const;

/** One tile at a box: its body in its sign's colour (an outline when taken away or removed) and its label on it. */
export function drawTile(parent: Element, box: { x: number; y: number; width: number; height: number }, kind: TileKind, sign: number, mark?: string): void {
  const group = element("g", { "data-tile": kind }, `tile tile-${sign < 0 ? "negative" : "positive"}${mark ? ` tile-${mark}` : ""}`);
  group.append(element("rect", { x: box.x, y: box.y, width: Math.max(1, box.width), height: Math.max(1, box.height), rx: Math.min(3, box.width / 6) }, "tile-body"));
  const label = tileLabel(kind, sign);
  const size = Math.max(9, Math.min(16, Math.min(box.width / (label.length * 0.62 + 0.4), box.height * 0.6)));
  textAt(group, box.x + box.width / 2, box.y + box.height / 2, size, "tile-label").textContent = label;
  parent.append(group);
}

/** A tray's groups, each tile at its box (offset by the zone's corner), a pile's "× n" beside its one tile. */
export function drawGroups(parent: Element, groups: readonly PlacedGroup[], at: { x: number; y: number }, context: CountersViewContext): void {
  for (const placed of groups) {
    for (const tile of placed.tiles) drawTile(parent, { x: at.x + tile.x, y: at.y + tile.y, width: tile.width, height: tile.height }, tile.kind, tile.sign, tile.mark);
    if (placed.pile) {
      const many = textAt(parent, at.x + placed.pile.x, at.y + placed.pile.y, 15, `tile-pile${placed.group.mark ? ` tile-${placed.group.mark}` : ""}`, "start");
      words(context, many, (text) => { many.textContent = text(TILES_WORDS.times, { n: placed.group.count }); });
    }
  }
}
