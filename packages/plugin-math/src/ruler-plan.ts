/**
 * Where the ruler (decision 0041 §3, §6) puts everything, in the picture's own units: pure, so the board sizes a card and
 * the tests check a picture without a browser. The card's size comes only from what the lesson fixes: how many objects
 * the question has (`question`), whether a second scale runs along the bottom (`second_scale`) and whether a joined row
 * is kept (`joined`). The ruler is always as wide; a longer ruler draws its units closer together. Nothing the learner
 * moves (an object's position, `reveal`) changes a box.
 */
import type { RulerPicture } from "./ruler-component.js";
import type { Box } from "./counters-plan.js";

const WIDTH = 560;
/**
 * The ruler's first and last mark: room on the left for a number centred on the first mark (and a break); on the right
 * the body runs on past the last mark to hold the unit's name, clear of the last number (the browser check).
 */
export const RULER_X0 = 28;
export const RULER_X1 = 490;
/** How far the body runs on past the last mark, and where the unit's name begins. */
export const RULER_TAIL = 60;
export const RULER_UNIT_AT = 20;
const TOP = 10;
const LANE = 36;
const BAR = 24;
const GAP = 10;
/** The ruler's body: marks and numbers along the top edge; with a second scale, along the bottom edge too. */
const BODY = 66;
const BODY_TWO = 116;
const TEXT_ROW = 38;

export interface RulerPlan {
  picture: "ruler";
  width: number;
  height: number;
  /** The ruler's first and last mark, across. */
  x0: number;
  x1: number;
  /** Each object's bar, first then second (the second drawn above the first). */
  lanes: Box[];
  /** The ruler's body. */
  body: Box;
  /** `joined`: the row under the ruler where the two objects are laid end to end (kept whether or not they are shown). */
  joined?: Box;
  /** The answer's row (always kept). */
  answer: Box;
  /** A bar's height within its lane. */
  bar: number;
}

export function planRuler(picture: Pick<RulerPicture, "objects" | "second" | "joined">): RulerPlan {
  const count = picture.objects.length;
  // The second object above the first, so the first lies nearest the ruler.
  const lanes: Box[] = Array.from({ length: count }, (_unused, index) => ({ x: RULER_X0, y: TOP + (count - 1 - index) * LANE, width: RULER_X1 - RULER_X0, height: LANE }));
  const body = { x: RULER_X0, y: TOP + count * LANE + GAP, width: RULER_X1 - RULER_X0, height: picture.second ? BODY_TWO : BODY };
  const joined = picture.joined ? { x: RULER_X0, y: body.y + body.height + GAP, width: RULER_X1 - RULER_X0, height: LANE } : undefined;
  const after = joined ?? body;
  const answer = { x: 0, y: after.y + after.height + 6, width: WIDTH, height: TEXT_ROW };
  return { picture: "ruler", width: WIDTH, height: answer.y + answer.height + 6, x0: RULER_X0, x1: RULER_X1, lanes, body, ...(joined ? { joined } : {}), answer, bar: BAR };
}

/** Where a mark lies across the ruler. */
export function rulerX(plan: Pick<RulerPlan, "x0" | "x1">, picture: Pick<RulerPicture, "from" | "to">, mark: number): number {
  return plan.x0 + ((mark - picture.from) / Math.max(1e-9, picture.to - picture.from)) * (plan.x1 - plan.x0);
}

/**
 * The marks of a scale from `from` to `to` (one unit's): each mark's value and its level (0 a numbered mark, 1 a whole
 * unit, 2 a half, 3 a quarter, 4 finer), the finest at `minor` apart.
 */
export function rulerMarks(from: number, to: number, minor: number, labels: number): Array<{ value: number; level: number; numbered: boolean }> {
  const out: Array<{ value: number; level: number; numbered: boolean }> = [];
  const first = Math.ceil(from / minor - 1e-9), last = Math.floor(to / minor + 1e-9);
  if (last - first > 4000) return out;
  for (let k = first; k <= last; k += 1) {
    const value = Math.round(k * minor * 1e6) / 1e6;
    const whole = Math.abs(value - Math.round(value)) < 1e-6;
    const numbered = whole && Math.abs(value / labels - Math.round(value / labels)) < 1e-6;
    const level = numbered ? 0 : whole ? 1 : Math.abs(value * 2 - Math.round(value * 2)) < 1e-6 ? 2 : Math.abs(value * 4 - Math.round(value * 4)) < 1e-6 ? 3 : 4;
    out.push({ value, level, numbered });
  }
  return out;
}
