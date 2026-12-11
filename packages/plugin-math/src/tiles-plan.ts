/**
 * Algebra tiles laid out (decision 0042 §3 `view: tiles`, §5, §7, §12): the six tiles (x², x, 1, and y, y², xy), their
 * sizes for a length of x, piles past twelve, and the flow of tiles in a tray. Pure, in the picture's own units (one a
 * pixel at the card's natural size), so the board sizes a card and the tests check a picture without a browser. The
 * algebra tiles card and the area model's tile rectangle both draw from here (`tiles-view.ts`).
 */
import type { Box } from "./counters-plan.js";

/** The six tiles: x² (x by x), xy (x by y), y² (y by y), x (x by 1), y (y by 1), 1 (1 by 1). */
export const TILE_KINDS = ["x2", "xy", "y2", "x", "y", "1"] as const;
export type TileKind = typeof TILE_KINDS[number];

/**
 * The length of y, in units (§5 is silent on y): fixed, not a whole number, and never one of the x slider's values (1.5
 * to 5 by 0.5), so a y tile is never as long as an x tile and is never read as so many units.
 */
export const TILE_Y = 1.75;
/** The length of x on the area model's tile rectangle (§3 `view: tiles`): fixed, not a whole number (as the slider's default). */
export const AREA_TILE_X = 2.5;
/** The algebra tiles' x slider (§5, §8): 1.5 to 5 by 0.5, 2.5 when the lesson leaves it. */
export const TILE_X = Object.freeze({ min: 1.5, max: 5, step: 0.5, default: 2.5 });
export const TILE_X_VALUES: readonly number[] = Object.freeze(Array.from({ length: Math.round((TILE_X.max - TILE_X.min) / TILE_X.step) + 1 }, (_, at) => TILE_X.min + at * TILE_X.step));
/** The most tiles of one kind drawn one by one (§5): past it, one tile and "× n", as coins past their drawn count. */
export const TILES_DRAWN = 12;

/** The tile of a term with these powers of x and y; undefined when no tile is that term (x²y, x²y²: §9's refusal). */
export function tileKindOf(x: number, y: number): TileKind | undefined {
  if (x === 2 && y === 0) return "x2";
  if (x === 1 && y === 1) return "xy";
  if (x === 0 && y === 2) return "y2";
  if (x === 1 && y === 0) return "x";
  if (x === 0 && y === 1) return "y";
  if (x === 0 && y === 0) return "1";
  return undefined;
}
/** The powers of x and y a tile stands for. */
export const TILE_POWERS: Readonly<Record<TileKind, { x: number; y: number }>> = { x2: { x: 2, y: 0 }, xy: { x: 1, y: 1 }, y2: { x: 0, y: 2 }, x: { x: 1, y: 0 }, y: { x: 0, y: 1 }, "1": { x: 0, y: 0 } };

/** What a tile is written as on it (§5): x², −x, 1, −1, xy, −y². The same in every language. */
export function tileLabel(kind: TileKind, sign: number): string {
  const name = kind === "x2" ? "x²" : kind === "y2" ? "y²" : kind;
  return sign < 0 ? `−${name}` : name;
}

/** A side's length for one of x, y or 1 (§3: a part's letter). */
export const sideLength = (letter: "x" | "y" | "1", x: number): number => (letter === "x" ? x : letter === "y" ? TILE_Y : 1);

/** A tile's width and height in units, as a tray lays it (§5: x and y stand up, so they line up with x² and y²). */
export function tileSize(kind: TileKind, x: number): { width: number; height: number } {
  switch (kind) {
    case "x2": return { width: x, height: x };
    case "xy": return { width: x, height: TILE_Y };
    case "y2": return { width: TILE_Y, height: TILE_Y };
    case "x": return { width: 1, height: x };
    case "y": return { width: 1, height: TILE_Y };
    case "1": return { width: 1, height: 1 };
  }
}

/**
 * A group of tiles of one kind and sign, side by side in a tray: `added` a zero pair's tile put in (subtract, §5 step
 * 1), `taken` a tile taken away (drawn as an outline), `removed` a zero pair's tile taken out (drawn as an outline).
 */
export interface TileGroup { kind: TileKind; sign: 1 | -1; count: number; mark?: "added" | "taken" | "removed" }
/** One area of the tray: the whole tray, or one of the two expressions (`first`, `second`) with its caption. */
export interface TileZone { role: "all" | "first" | "second"; groups: TileGroup[] }

/** A tile placed (its box in the picture's units), or the pile's one tile and where "× n" is written beside it. */
export interface PlacedTile extends Box { kind: TileKind; sign: 1 | -1; mark?: TileGroup["mark"] }
export interface PlacedGroup { group: TileGroup; tiles: PlacedTile[]; pile?: { x: number; y: number } }

const TILE_GAP = 3;
const GROUP_GAP = 12;
const LINE_GAP = 8;
/** The room "× 20" takes beside a pile's tile. */
const PILE_TEXT = 40;
/** A zone's caption row (an expression's text above its tiles), and the gap between zones. */
export const ZONE_CAPTION = 24;
export const ZONE_GAP = 10;

/**
 * One zone's groups flowing left to right in `width`, wrapping to a new line (a group wider than the line wraps within
 * itself), at `unit` pixels a unit and x this long: each tile's box (from the zone's top left) and the height used.
 */
export function flowTiles(groups: readonly TileGroup[], width: number, unit: number, x: number, drawnMost = TILES_DRAWN): { groups: PlacedGroup[]; height: number } {
  const placed: PlacedGroup[] = [];
  let cursor = 0, lineTop = 0, lineHeight = 0, first = true;
  const newLine = () => { lineTop += lineHeight + LINE_GAP; cursor = 0; lineHeight = 0; first = true; };
  for (const group of groups) {
    if (group.count <= 0) continue;
    const size = tileSize(group.kind, x);
    const w = size.width * unit, h = size.height * unit;
    const pile = group.count > drawnMost;
    const drawn = pile ? 1 : group.count;
    const tiles: PlacedTile[] = [];
    // A group starts on a new line when its first tile (and a pile's "× n") does not fit after the last group.
    const lead = w + (pile ? PILE_TEXT : 0);
    if (!first && cursor + GROUP_GAP + lead > width) newLine();
    else if (!first) cursor += GROUP_GAP;
    for (let at = 0; at < drawn; at += 1) {
      if (at > 0 && cursor + TILE_GAP + w > width) newLine();
      else if (at > 0) cursor += TILE_GAP;
      tiles.push({ x: cursor, y: lineTop, width: w, height: h, kind: group.kind, sign: group.sign, ...(group.mark ? { mark: group.mark } : {}) });
      cursor += w;
      lineHeight = Math.max(lineHeight, h);
      first = false;
    }
    let pileAt: { x: number; y: number } | undefined;
    if (pile) {
      pileAt = { x: cursor + 6, y: lineTop + h / 2 };
      cursor += PILE_TEXT;
    }
    placed.push({ group, tiles, ...(pileAt ? { pile: pileAt } : {}) });
  }
  return { groups: placed, height: placed.length ? lineTop + lineHeight : 0 };
}

/** A step's zones stacked, each with its caption row when it has one: the height they take. */
export function zonesHeight(zones: readonly TileZone[], width: number, unit: number, x: number, drawnMost = TILES_DRAWN): number {
  return zones.reduce((total, zone, index) => total + (index ? ZONE_GAP : 0) + (zone.role === "all" ? 0 : ZONE_CAPTION) + Math.max(unit, flowTiles(zone.groups, width, unit, x, drawnMost).height), 0);
}

/**
 * The pixels a unit may be on a tray, largest first. The least, 20, is the smallest at which every tile's label fits on
 * it (a unit tile's "−1" at the label's least font, `tiles-view.ts`): at 1366 wide the board draws it about 15 px. Below
 * it (12 was the least before Learn's browser check, 2026-12-11) the labels spilled out of the tiles.
 */
export const TRAY_UNITS: readonly number[] = Object.freeze([30, 26, 22, 20]);
/**
 * How many tiles of one kind a tray draws one by one before it piles them (one tile and "× n", §5), most first: twelve
 * while the tray fits at a legible unit, fewer when it does not.
 */
export const TRAY_DRAWN: readonly number[] = Object.freeze([TILES_DRAWN, 10, 8, 6, 4, 2, 1]);

/**
 * The tray (§5, §7): planned from every step's tiles at every length of x the slider reaches, so neither the step nor x
 * ever changes its size. The most tiles drawn one by one is the largest of `TRAY_DRAWN`, and the unit the largest of
 * `TRAY_UNITS`, at which the tallest step fits `most`; the tray is as tall as that step. When none fits (every kind
 * piled at x 5, in both expressions), the least unit and one tile a kind, and the tray is taller.
 */
export function planTray(steps: ReadonlyArray<readonly TileZone[]>, width: number, xs: readonly number[] = TILE_X_VALUES, most = 380): { unit: number; height: number; drawnMost: number } {
  const tallest = (unit: number, drawnMost: number) => Math.max(unit, ...steps.flatMap((zones) => xs.map((x) => zonesHeight(zones, width, unit, x, drawnMost))));
  for (const drawnMost of TRAY_DRAWN) for (const unit of TRAY_UNITS) {
    const height = tallest(unit, drawnMost);
    if (height <= most) return { unit, height, drawnMost };
  }
  const unit = TRAY_UNITS[TRAY_UNITS.length - 1]!, drawnMost = TRAY_DRAWN[TRAY_DRAWN.length - 1]!;
  return { unit, height: tallest(unit, drawnMost), drawnMost };
}

/**
 * The area model's tile rectangle (§3 `view: tiles`): the pixels a unit is when the top is `across` units long and the
 * side `down` units, in a box `width` by `height` (at most 40, so a small rectangle is not drawn huge).
 */
export function rectangleUnit(across: number, down: number, width: number, height: number): number {
  return Math.min(40, width / Math.max(1e-9, across), height / Math.max(1e-9, down));
}
/** The least unit a tile rectangle is drawn at: smaller, its tiles cannot be labelled, and the grid is drawn instead (a record). */
export const RECTANGLE_LEAST_UNIT = 14;
