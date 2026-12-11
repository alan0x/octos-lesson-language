/**
 * Where the clock and the coins (decision 0040 §6, §11) put everything, in the picture's own units: pure, so the board
 * sizes a card and the tests check a picture without a browser. A card's size comes only from what the lesson fixes (the
 * clock's minute numbers, the coins' columns), never from what the learner moves: a column past ten pieces is drawn as a
 * stack of ten with "× n" in the room kept for it, so tapping a coin on never grows the card. A title is the card's
 * heading, written by the board above the picture (as every counters card's label), never in the picture too.
 */
import type { ClockPicture } from "./clock-component.js";
import type { CoinsPicture } from "./coins-component.js";
import type { Box, Circle } from "./counters-plan.js";

const WIDTH = 560;
const TEXT_ROW = 38;

// --- Clock ---

/** The face's box: as tall as wide, the same whether or not the minute numbers ring it. */
export const CLOCK_FACE = 288;

export interface ClockPlan {
  picture: "clock";
  width: number;
  height: number;
  center: { x: number; y: number };
  /** The face's rim; numerals inside it, the minute numbers (five_minutes) outside. */
  radius: number;
  /** The line under the face (always kept, so the card is one size whatever it writes). */
  readout: Box;
  /** `angle`: the line under the readout that writes the angle's degrees (kept whether they are written or ?). */
  angle?: Box;
  /** `angle`: how far from the centre the arc between the hands is drawn. */
  arc?: number;
}

export function planClock(picture: Pick<ClockPicture, "five_minutes"> & { angle?: unknown; turn?: unknown }): ClockPlan {
  const top = 8;
  const center = { x: WIDTH / 2, y: top + CLOCK_FACE / 2 };
  const radius = picture.five_minutes ? CLOCK_FACE / 2 - 26 : CLOCK_FACE / 2 - 6;
  const readout = { x: 0, y: top + CLOCK_FACE + 8, width: WIDTH, height: TEXT_ROW + 4 };
  const angle = picture.angle || picture.turn ? { x: 0, y: readout.y + readout.height, width: WIDTH, height: TEXT_ROW } : undefined;
  const bottom = angle ?? readout;
  return {
    picture: "clock", width: WIDTH, height: bottom.y + bottom.height + 6,
    center, radius, readout, ...(angle ? { angle, arc: Math.round(radius * 0.3) } : {}),
  };
}

/** A point on the face: `angle` degrees clockwise from 12, `distance` from the centre. */
export function onFace(plan: Pick<ClockPlan, "center">, angle: number, distance: number): { x: number; y: number } {
  const radians = (angle * Math.PI) / 180;
  return { x: plan.center.x + Math.sin(radians) * distance, y: plan.center.y - Math.cos(radians) * distance };
}

// --- Coins ---

/** How many pieces a column draws one by one; from the eleventh, a stack of ten and "× n" (§6). */
export const COINS_DRAWN = 10;
/** How far each piece of a column sits below the one before: the pieces overlap like a fanned pile. */
const PIECE_STEP = 12;
const COLUMN_MAX = 120;
const BUTTON_R = 16;
/** The narrowest column: its − and + side by side with room between them and the next column's (the browser check). */
const COLUMN_MIN = 4 * BUTTON_R + 18;

export interface CoinsColumnPlan {
  /** The column's whole box, from its first piece to its amount. */
  box: Box;
  /** The ten places a piece is drawn in, first (top) to tenth. */
  pieces: Box[];
  /**
   * `exchange`: the ten places side by side in rows, none on another, so the learner counts what the coin is traded
   * into (the browser check, 2026-12-10); used up to ten pieces, the pile and "× n" past ten.
   */
  spread?: Box[];
  /** Where "× n" is written once the count is past ten. */
  stack: Box;
  /** The learner's buttons, always drawn (decision: no hover-only controls). */
  add?: Circle;
  remove?: Circle;
  /** The amount the column makes (75¢). */
  amount: Box;
}

export interface CoinsPlan {
  picture: "coins";
  width: number;
  height: number;
  /** One per column kept (the room), largest coin first; a picture with fewer columns leaves the rest empty. */
  columns: CoinsColumnPlan[];
  /** `exchange`: the coin traded, the arrow, and the pieces' columns (drawn once traded, their room kept before). */
  exchange?: { coin: Box; arrow: { from: number; to: number; y: number }; area: Box };
  /** `change`: the room of the change's columns (drawn once given, the room kept before). */
  change?: { area: Box };
  /** The total, or `make`'s amount put out and the amount to make, or the trade written out. */
  total: Box;
}

/** A piece's size in a column this wide: a coin a circle, a note a short rectangle, both as large as the column lets. */
export function pieceSize(kind: "coin" | "note", columnWidth: number): { width: number; height: number } {
  const coin = Math.min(56, columnWidth - 14);
  return kind === "coin" ? { width: coin, height: coin } : { width: Math.min(84, columnWidth - 10), height: Math.min(40, coin * 0.72) };
}

/** The pile's height: the room ten pieces of a column take (the spread keeps to it, so the card is one size). */
const PILE_HEIGHT = (COINS_DRAWN - 1) * PIECE_STEP + 56;
/** `count` places (ten by default) in rows across a column this wide, as large as `height` lets, none on another. */
function spread(x: number, top: number, width: number, count = COINS_DRAWN, height = PILE_HEIGHT): Box[] {
  let best = { across: 1, size: 0 };
  for (let across = 1; across <= count; across += 1) {
    const rows = Math.ceil(count / across);
    const size = Math.min(56, width / across - 6, height / rows - 6);
    if (size > best.size) best = { across, size };
  }
  const cell = best.size + 6, rowsWidth = cell * best.across, left = x + (width - rowsWidth) / 2;
  // A piece is drawn at its column width less 14 (pieceSize): the place is that much wider than the piece.
  return Array.from({ length: count }, (_, at) => ({
    x: left + (at % best.across) * cell + cell / 2 - (best.size + 14) / 2, y: top + Math.floor(at / best.across) * cell, width: best.size + 14, height: best.size,
  }));
}

function column(x: number, top: number, width: number, buttons: boolean): CoinsColumnPlan {
  const piece = pieceSize("coin", width).height;
  const pieces = Array.from({ length: COINS_DRAWN }, (_, at) => ({ x, y: top + at * PIECE_STEP, width, height: piece }));
  const pileBottom = top + (COINS_DRAWN - 1) * PIECE_STEP + piece;
  const stack = { x, y: pileBottom + 2, width, height: 22 };
  const buttonsY = stack.y + stack.height + BUTTON_R + 4;
  const middle = x + width / 2;
  const amount = { x, y: buttons ? buttonsY + BUTTON_R + 6 : stack.y + stack.height + 2, width, height: 24 };
  return {
    box: { x, y: top, width, height: amount.y + amount.height - top },
    pieces, stack,
    ...(buttons ? { remove: { x: middle - BUTTON_R - 3, y: buttonsY, r: BUTTON_R }, add: { x: middle + BUTTON_R + 3, y: buttonsY, r: BUTTON_R } } : {}),
    amount,
  };
}

/** A change column's narrowest: no buttons, so a coin and its amount (12 kinds fit in 900). */
const CHANGE_COLUMN_MIN = 70;
/**
 * Up to four of one coin or note are laid side by side so the learner counts them (4¢, 4 × 1角, 4 × 1元: every change
 * below 100 dollars, 元 or pounds); a column of more (9 × $100) is drawn as one piece and "× n" (owner, 2026-12-11).
 */
export const CHANGE_MOST_OF_ONE = 4;
const CHANGE_HEIGHT = 2 * (56 + 6);

/**
 * `count` places side by side in a change column's room, as large as they fit, each row centred in the column: one coin
 * is drawn large in the middle, three as two over one.
 */
export function changePlaces(x: number, top: number, width: number, count: number): Box[] {
  const places = spread(x, top, width, Math.max(1, Math.min(count, CHANGE_MOST_OF_ONE)), CHANGE_HEIGHT);
  const rows = new Map<number, Box[]>();
  for (const place of places) rows.set(place.y, [...(rows.get(place.y) ?? []), place]);
  return [...rows.values()].flatMap((row) => {
    const left = Math.min(...row.map((place) => place.x)), right = Math.max(...row.map((place) => place.x + place.width));
    const shift = x + (width - (right - left)) / 2 - left;
    return row.map((place) => ({ ...place, x: place.x + shift }));
  });
}

/**
 * A change column: its places side by side (one place and "× n" under it past four) and the amount it makes under
 * them; no buttons.
 */
function changeColumn(x: number, top: number, width: number, count: number): CoinsColumnPlan {
  const stacked = count > CHANGE_MOST_OF_ONE;
  const places = changePlaces(x, top, width, stacked ? 1 : count);
  const amount = { x, y: top + CHANGE_HEIGHT + 4, width, height: 24 };
  const below = places[0]!.y + places[0]!.height + 6;
  return { box: { x, y: top, width, height: amount.y + amount.height - top }, pieces: places, spread: places, stack: { x, y: below, width, height: 22 }, amount };
}

export function planCoins(picture: Pick<CoinsPicture, "question" | "room" | "exchange"> & { columns?: ReadonlyArray<{ count: number }> }): CoinsPlan {
  const top = 10;
  if (picture.question === "change") {
    // The change's columns in a kept room, largest coin first; the sentence under them.
    const room = Math.max(1, picture.room);
    const cardWidth = Math.max(WIDTH, room * CHANGE_COLUMN_MIN + 24);
    const width = Math.max(CHANGE_COLUMN_MIN, Math.min(COLUMN_MAX, (cardWidth - 24) / room));
    const left = (cardWidth - width * room) / 2;
    // Each column's places for the coins it holds once the change is given; the column's box is the same whatever they are.
    const columns = Array.from({ length: room }, (_, at) => changeColumn(left + at * width, top + 4, width, picture.columns?.[at]?.count ?? CHANGE_MOST_OF_ONE));
    const area = { x: left, y: top, width: width * room, height: columns[0]!.box.height + 8 };
    const total = { x: 0, y: area.y + area.height + 10, width: cardWidth, height: TEXT_ROW };
    return { picture: "coins", width: cardWidth, height: total.y + total.height + 6, columns, change: { area }, total };
  }
  if (picture.question === "exchange") {
    // The coin on the left, the arrow, and up to four columns of what it is traded into on the right.
    const coin = { x: 16, y: top, width: 110, height: pieceSize("coin", 110).height };
    const area = { x: 190, y: top, width: WIDTH - 190 - 12, height: 0 };
    const kinds = Math.max(1, Math.min(4, new Set(picture.exchange?.pieces.map((piece) => piece.value) ?? []).size));
    const width = area.width / kinds;
    const columns = Array.from({ length: kinds }, (_, at) => ({ ...column(area.x + at * width, top, width, false), spread: spread(area.x + at * width, top, width) }));
    area.height = columns[0]!.box.height;
    const total = { x: 0, y: top + area.height + 10, width: WIDTH, height: TEXT_ROW };
    return { picture: "coins", width: WIDTH, height: total.y + total.height + 6, columns, exchange: { coin, arrow: { from: 136, to: 180, y: top + coin.height / 2 }, area }, total };
  }
  // Many columns widen the card (the room is the lesson's, so the size still never moves with a tap).
  const room = Math.max(1, picture.room);
  const cardWidth = Math.max(WIDTH, room * COLUMN_MIN + 16);
  const width = Math.max(COLUMN_MIN, Math.min(COLUMN_MAX, (cardWidth - 16) / room));
  const left = (cardWidth - width * room) / 2;
  const columns = Array.from({ length: room }, (_, at) => column(left + at * width, top, width, true));
  const total = { x: 0, y: columns[0]!.box.y + columns[0]!.box.height + 8, width: cardWidth, height: TEXT_ROW };
  return { picture: "coins", width: cardWidth, height: total.y + total.height + 6, columns, total };
}
