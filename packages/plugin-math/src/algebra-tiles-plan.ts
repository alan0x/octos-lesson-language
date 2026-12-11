/**
 * Where the algebra tiles card (decision 0042 §5, §7) puts everything, in the picture's own units: pure, so the board
 * sizes a card and the tests check a picture without a browser. The tray is planned from every step's tiles at every
 * length of x the slider reaches (`planTray`), so neither Steps nor Length of x ever changes the card's size; the step
 * shown is laid out inside it.
 */
import type { AlgebraTilesPicture } from "./algebra-tiles-component.js";
import type { Box } from "./counters-plan.js";
import { ZONE_CAPTION, ZONE_GAP, flowTiles, planTray, type PlacedGroup } from "./tiles-plan.js";
import { textWidth } from "./area-model-plan.js";

const WIDTH = 560;
const PAD = 10;
const NAME_ROW = 30;
const INSET = 10;
const RESULT_ROW = 40;

export interface AlgebraTilesPlan {
  picture: "algebra_tiles";
  width: number;
  height: number;
  /** The step's name above the tray. */
  name: Box;
  tray: Box;
  /** The pixels a unit is on this card (a unit tile's side). */
  unit: number;
  /** The most tiles of one kind drawn one by one on this card before a pile (`planTray`). */
  drawnMost: number;
  /** The step's zones: each one's caption row (two expressions) and its tiles' corner and places. */
  zones: Array<{ role: string; caption?: Box; at: { x: number; y: number }; height: number; groups: PlacedGroup[] }>;
  result: Box;
  /** The line's font, from its longest form (the answer written), so `reveal` never changes it. */
  resultFont: number;
}

export function planAlgebraTiles(picture: Pick<AlgebraTilesPicture, "steps" | "step" | "x" | "result">): AlgebraTilesPlan {
  const inner = WIDTH - 2 * PAD - 2 * INSET;
  const { unit, height, drawnMost } = planTray(picture.steps, inner);
  const name = { x: 0, y: 4, width: WIDTH, height: NAME_ROW };
  const tray = { x: PAD, y: name.y + name.height + 2, width: WIDTH - 2 * PAD, height: height + 2 * INSET };
  const zones: AlgebraTilesPlan["zones"] = [];
  let y = tray.y + INSET;
  (picture.steps[picture.step] ?? []).forEach((zone, index) => {
    if (index) y += ZONE_GAP;
    const caption = zone.role === "all" ? undefined : { x: tray.x + INSET, y, width: inner, height: ZONE_CAPTION };
    if (caption) y += ZONE_CAPTION;
    const flow = flowTiles(zone.groups, inner, unit, picture.x, drawnMost);
    const used = Math.max(unit, flow.height);
    zones.push({ role: zone.role, ...(caption ? { caption } : {}), at: { x: tray.x + INSET, y }, height: used, groups: flow.groups });
    y += used;
  });
  const result = { x: 0, y: tray.y + tray.height + 8, width: WIDTH, height: RESULT_ROW };
  const line = `${picture.result.lhs} = ${picture.result.rhs}`;
  const resultFont = Math.max(12, Math.min(20, 20 * (WIDTH - 2 * PAD) / Math.max(1, textWidth(line, 20))));
  return { picture: "algebra_tiles", width: WIDTH, height: result.y + result.height + 4, name, tray, unit, drawnMost, zones, result, resultFont };
}
