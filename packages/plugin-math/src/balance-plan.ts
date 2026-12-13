/**
 * Where the balance (decision 0042 §6, §7, §12) puts everything, in the picture's own units: pure, so the board sizes a
 * card and the tests check a picture without a browser. Every place on a pan comes from the lesson's hidden values (the
 * boxes, unit weights, blocks and groups it writes; `solve` keeps room for the block a division may leave), so a box or
 * weight the learner takes off leaves an empty place and the card never changes size. The beam tilts within its largest
 * angle, and the room above the pans holds a pan lifted that far; the buttons' row (`solve`) and the answer's row are
 * always kept.
 */
import type { BalancePanPicture, BalancePicture } from "./balance-component.js";
import type { Box } from "./counters-plan.js";

const WIDTH = 560;
/** The pans' centres across, the room their things lie in, and the trays under them. */
const PAN_X = [140, 420] as const;
const ROOM = 228;
const TRAY = 236;
const TRAY_H = 8;
const POST = 16;
/** Half the beam, and its largest angle (§7: "梁的倾斜有最大的角度"). */
export const BALANCE_BEAM_HALF = 140;
export const BALANCE_MAX_ANGLE = 12;
const LIFT = Math.ceil(BALANCE_BEAM_HALF * Math.sin((BALANCE_MAX_ANGLE * Math.PI) / 180)) + 1;
const TOP = 8;
/** The stand under the beam: a post and a foot. */
const STAND = 64;
const FOOT_H = 10;
const LEGEND = 26;
const TAPS = 52;
/** The step's row (§20, `solve`): always kept, so the card's size never follows the step. */
const STEP_ROW = 30;
export const BALANCE_TAP = { width: 120, height: 38 } as const;
const ANSWER = 38;
/** The things at the card's natural size (before a full pan draws them smaller). */
const BOX = 34;
const CUBE = 16;
const GAP = 4;
const PAD = 5;
const BLOCK_H = 38;
const RESULT_W = 64;
/** A pile of more unit weights than this is drawn as one and "× n" (a §17 item: a pan stays readable). */
export const BALANCE_PILE = 12;
const PILE_TEXT = 40;
/** The tallest the things on a pan may stand before they are drawn smaller, and the smallest they are drawn. */
const MOST_HEIGHT = 150;
const LEAST_SCALE = 0.5;

export interface BalancePanPlan {
  /** The tray the things lie on, and the post from the beam's end up to it. */
  tray: Box;
  post: { x: number; y1: number; y2: number };
  /** Each group's frame (two groups or more). */
  frames: Box[];
  /** Each box's place, each unit weight's place (undefined when it is in a pile), each pile, each block's place. */
  boxes: Box[];
  cubes: Array<Box | undefined>;
  piles: Array<{ box: Box; text: { x: number; y: number }; cubes: number[] }>;
  blocks: Box[];
  /** Each lifting weight's place (§20). */
  lifts: Box[];
  /** The place of the block a division may leave. */
  result?: Box;
}

export interface BalancePlan {
  picture: "balance";
  width: number;
  height: number;
  /** The things' size as drawn: 1 at the natural size. */
  scale: number;
  /** The drawn box and unit weight edge. */
  box: number;
  cube: number;
  pivot: { x: number; y: number };
  /** The beam's two ends as tilted now, left then right; the angle in degrees (+: the left end down). */
  ends: [{ x: number; y: number }, { x: number; y: number }];
  angle: number;
  stand: { foot: Box; height: number };
  pans: [BalancePanPlan, BalancePanPlan];
  legend?: Box;
  /** `solve`: the buttons' places (each drawn only while it is legal). */
  taps?: { units: Box; boxes: Box; divide: Box };
  /** `solve`: the step's row. */
  step?: Box;
  answer: Box;
}

type Piece = { w: number; h: number; place: (box: Box) => void };

/** Pieces laid left to right in rows `width` wide, each row's pieces standing on its foot; the rows' total height. */
function flow(pieces: Piece[], width: number, gap: number, origin: { x: number; y: number }, commit: boolean): { height: number } {
  const rows: Piece[][] = [];
  let row: Piece[] = [], used = 0;
  for (const piece of pieces) {
    if (row.length && used + gap + piece.w > width + 1e-9) { rows.push(row); row = []; used = 0; }
    used += (row.length ? gap : 0) + piece.w;
    row.push(piece);
  }
  if (row.length) rows.push(row);
  let y = origin.y;
  rows.forEach((pieces, index) => {
    const height = Math.max(...pieces.map((piece) => piece.h));
    let x = origin.x;
    for (const piece of pieces) {
      if (commit) piece.place({ x, y: y + height - piece.h, width: piece.w, height: piece.h });
      x += piece.w + gap;
    }
    y += height + (index < rows.length - 1 ? gap : 0);
  });
  return { height: y - origin.y };
}

/** A block's width: its number and unit, or its name, whichever is longer (the view fits the words to it). */
export function blockWidth(block: { text?: string; label?: string }, unit: string | undefined, scale: number): number {
  const number = block.text ? `${block.text}${unit ? ` ${unit}` : ""}` : "?";
  const longest = Math.max(textLength(number), block.label ? textLength(block.label) * 0.85 : 0);
  return Math.min(120, Math.max(44, longest * 7.5 + 16)) * scale;
}
/** Characters counted as a Latin letter's width; a Chinese character is two. */
export const textLength = (text: string) => [...text].reduce((sum, char) => sum + (/[⺀-￿]/u.test(char) ? 1.8 : 1), 0);

/** How many groups a row of frames holds (§6: framed groups). */
const columnsFor = (groups: number) => (groups <= 3 ? groups : groups === 4 ? 2 : groups <= 6 ? 3 : groups <= 8 ? 4 : 5);

/** One pan's places at a scale, from its top-left corner; returns its height. */
function layPan(pan: BalancePanPicture, unit: string | undefined, scale: number, origin: { x: number; y: number }, out: BalancePanPlan | undefined): number {
  const box = BOX * scale, cube = CUBE * scale, gap = GAP * scale, pad = PAD * scale;
  const commit = out !== undefined;
  const cubesOf = (group: number) => pan.cubes.map((each, index) => (each.group === group ? index : -1)).filter((index) => index >= 0);
  const lifts = pan.lifts ?? [];
  // A lifting weight in a group's frame is no wider than the frame's inside (the view fits its number to it).
  let widest = Infinity;
  const liftPiece = (index: number): Piece => ({ w: Math.min(widest, blockWidth({ text: `−${lifts[index]!.text}`, ...(lifts[index]!.label ? { label: lifts[index]!.label } : {}) }, unit, scale)), h: BLOCK_H * scale, place: (at) => { out!.lifts[index] = at; } });
  const liftsOf = (group: number) => lifts.map((each, index) => (each.group === group ? index : -1)).filter((index) => index >= 0);
  const pieces = (boxes: number[], cubes: number[], group?: number): Piece[] => {
    const list: Piece[] = boxes.map((index) => ({ w: box, h: box, place: (at) => { out!.boxes[index] = at; } }));
    // A group's lifting weight (§20) stands with its boxes, as its minus unit weights are written there.
    if (group !== undefined) for (const index of liftsOf(group)) list.push(liftPiece(index));
    if (cubes.length > BALANCE_PILE) {
      list.push({ w: cube + PILE_TEXT * scale, h: cube, place: (at) => { out!.piles.push({ box: { x: at.x, y: at.y, width: cube, height: cube }, text: { x: at.x + cube + 4 * scale, y: at.y + cube / 2 }, cubes }); } });
    } else for (const index of cubes) list.push({ w: cube, h: cube, place: (at) => { out!.cubes[index] = at; } });
    return list;
  };
  // The loose things on top: unit weights added to settle a minus number, the blocks, the room for a division's block.
  const loose: Piece[] = [...pieces([], cubesOf(-1)), ...liftsOf(-1).map(liftPiece)];
  pan.blocks.forEach((block, index) => loose.push({ w: blockWidth(block, unit, scale), h: BLOCK_H * scale, place: (at) => { out!.blocks[index] = at; } }));
  if (pan.room) loose.push({ w: RESULT_W * scale, h: BLOCK_H * scale, place: (at) => { out!.result = at; } });
  const looseHeight = loose.length ? flow(loose, ROOM, gap, origin, false).height : 0;
  if (loose.length) flow(loose, ROOM, gap, origin, commit);
  const below = { x: origin.x, y: origin.y + (looseHeight ? looseHeight + gap : 0) };
  const boxesOf = (group: number) => pan.boxes.map((each, index) => (each.group === group ? index : -1)).filter((index) => index >= 0);
  if (pan.groups < 2) {
    const own = pieces(boxesOf(0), cubesOf(0), 0);
    const height = own.length ? flow(own, ROOM, gap, below, commit).height : 0;
    return below.y - origin.y + height;
  }
  // Two groups or more: each in its frame, the frames in rows.
  const columns = columnsFor(pan.groups);
  const frameWidth = (ROOM - (columns - 1) * gap) / columns;
  const inner = frameWidth - 2 * pad;
  widest = inner;
  const innerHeight = Math.max(cube, flow(pieces(boxesOf(0), cubesOf(0), 0), inner, gap, { x: 0, y: 0 }, false).height);
  const frameHeight = innerHeight + 2 * pad;
  for (let group = 0; group < pan.groups; group += 1) {
    const x = below.x + (group % columns) * (frameWidth + gap), y = below.y + Math.floor(group / columns) * (frameHeight + gap);
    if (commit) {
      out!.frames[group] = { x, y, width: frameWidth, height: frameHeight };
      const own = pieces(boxesOf(group), cubesOf(group), group);
      const height = flow(own, inner, gap, { x: 0, y: 0 }, false).height;
      flow(own, inner, gap, { x: x + pad, y: y + pad + innerHeight - height }, true);
    }
  }
  const rows = Math.ceil(pan.groups / columns);
  return below.y - origin.y + rows * frameHeight + (rows - 1) * gap;
}

const blank = (): BalancePanPlan => ({ tray: { x: 0, y: 0, width: 0, height: 0 }, post: { x: 0, y1: 0, y2: 0 }, frames: [], boxes: [], cubes: [], piles: [], blocks: [], lifts: [] });

/** The things drawn at the largest scale (1 down to 0.5) at which both pans stand no taller than the room above them. */
function scaleFor(picture: Pick<BalancePicture, "pans" | "unit">): { scale: number; height: number } {
  for (let step = 0; ; step += 1) {
    const scale = Math.max(LEAST_SCALE, 1 - step * 0.05);
    const height = Math.max(...picture.pans.map((pan) => layPan(pan, picture.unit, scale, { x: 0, y: 0 }, undefined)));
    if (height <= MOST_HEIGHT || scale <= LEAST_SCALE) return { scale, height: Math.max(height, BOX * scale) };
  }
}

export function planBalance(picture: Pick<BalancePicture, "pans" | "unit" | "tilt" | "boxLabel" | "taps" | "step">): BalancePlan {
  const { scale, height: things } = scaleFor(picture);
  const restTray = TOP + LIFT + things;
  const pivot = { x: WIDTH / 2, y: restTray + TRAY_H + POST };
  const angle = Math.max(-1, Math.min(1, picture.tilt)) * BALANCE_MAX_ANGLE;
  const radians = (angle * Math.PI) / 180;
  const dx = BALANCE_BEAM_HALF * Math.cos(radians), dy = BALANCE_BEAM_HALF * Math.sin(radians);
  const ends: BalancePlan["ends"] = [{ x: pivot.x - dx, y: pivot.y + dy }, { x: pivot.x + dx, y: pivot.y - dy }];
  const pans = picture.pans.map((pan, index) => {
    const plan = blank();
    // Each pan moves with its end of the beam; its things stand on its tray, the tallest pan's top at the room's top.
    // At rest the beam's ends are under the pans' centres (280 ∓ 140).
    const shiftX = ends[index]!.x - PAN_X[index]!;
    const shiftY = ends[index]!.y - pivot.y;
    const own = layPan(pan, picture.unit, scale, { x: 0, y: 0 }, undefined);
    const origin = { x: PAN_X[index]! - ROOM / 2 + shiftX, y: restTray - own + shiftY };
    layPan(pan, picture.unit, scale, origin, plan);
    plan.tray = { x: PAN_X[index]! - TRAY / 2 + shiftX, y: restTray + shiftY, width: TRAY, height: TRAY_H };
    plan.post = { x: ends[index]!.x, y1: restTray + TRAY_H + shiftY, y2: ends[index]!.y };
    return plan;
  }) as [BalancePanPlan, BalancePanPlan];
  const foot = { x: pivot.x - 80, y: pivot.y + STAND, width: 160, height: FOOT_H };
  let y = foot.y + foot.height + 8;
  const legend = picture.boxLabel ? { x: 0, y, width: WIDTH, height: LEGEND } : undefined;
  if (legend) y += LEGEND;
  const step = picture.step ? { x: 0, y, width: WIDTH, height: STEP_ROW } : undefined;
  if (step) y += STEP_ROW;
  let taps: BalancePlan["taps"];
  if (picture.taps) {
    const at = (cx: number) => ({ x: cx - BALANCE_TAP.width / 2, y: y + (TAPS - BALANCE_TAP.height) / 2, width: BALANCE_TAP.width, height: BALANCE_TAP.height });
    taps = { units: at(WIDTH / 2 - 140), boxes: at(WIDTH / 2), divide: at(WIDTH / 2 + 140) };
    y += TAPS;
  }
  const answer = { x: 0, y, width: WIDTH, height: ANSWER };
  return {
    picture: "balance", width: WIDTH, height: answer.y + answer.height + 6, scale, box: BOX * scale, cube: CUBE * scale,
    pivot, ends, angle, stand: { foot, height: STAND }, pans, ...(legend ? { legend } : {}), ...(step ? { step } : {}), ...(taps ? { taps } : {}), answer,
  };
}
