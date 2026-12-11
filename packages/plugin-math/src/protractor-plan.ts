/**
 * Where the protractor (decision 0041 §5, §6) puts everything, in the picture's own units: pure, so the board sizes a
 * card and the tests check a picture without a browser. The card's size comes only from what the lesson fixes (a full
 * circle, a span past a half turn, which keeps the lower half and the 360° − x line), never from the learner's angle.
 * A title is the card's heading, written by the board above the picture, never in the picture too.
 */
import type { ProtractorPicture, ProtractorRing } from "./protractor-component.js";
import type { Box } from "./counters-plan.js";

const WIDTH = 560;
const TEXT_ROW = 40;
const TOP = 10;
/**
 * The protractor's rim. Large enough that both rings' upright numbers, every 10°, stand clear of each other (the browser
 * check, 2026-12-11: at 206 the inner ring's three-digit numbers and the base line's 0 and 10 touched).
 */
export const PROTRACTOR_RADIUS = 232;
/**
 * Each ring's numbers: how far inside the rim, and their size. The inner ring's are smaller, as on a printed protractor;
 * the rings are far enough apart that on a full circle two three-digit numbers in one direction stand apart.
 */
export const RING_NUMBERS: Record<ProtractorRing, { inset: number; size: number }> = {
  outer: { inset: 30, size: 14 },
  inner: { inset: 64, size: 12 },
};
/** A number's box, as the browser draws the card's digits: 0.67 em wide a digit (bold), 1.23 em tall. */
export const RING_DIGIT_WIDTH = 0.67;
export const RING_TEXT_HEIGHT = 1.23;
/** How far a number on the base line (0, 180) stands clear of it. */
const BASE_CLEAR = 2;
/** How far an arm reaches past the rim, so its end is seen beyond the numbers. */
const ARM_PAST = 30;

export interface ProtractorPlan {
  picture: "protractor";
  width: number;
  height: number;
  /** The vertex: the protractor's centre, on its base line. */
  center: { x: number; y: number };
  radius: number;
  /** How long an arm is drawn. */
  arm: number;
  /** How far from the vertex the angle's arc is drawn. */
  arc: number;
  /** Whether the room below the base line is kept (a full circle, or a lesson angle past 180°). */
  lower: boolean;
  /** The line under the protractor (always kept). */
  readout: Box;
  /** The 360° − x line (kept on a half protractor whose span is 360). */
  reflex?: Box;
}

export function planProtractor(picture: Pick<ProtractorPicture, "full_circle" | "span"> & { reflex?: unknown }): ProtractorPlan {
  const arm = PROTRACTOR_RADIUS + ARM_PAST;
  const lower = picture.full_circle || picture.span === 360;
  const center = { x: WIDTH / 2, y: TOP + arm };
  const below = lower ? center.y + arm : center.y + 14;
  const readout = { x: 0, y: below + 8, width: WIDTH, height: TEXT_ROW };
  const reflex = picture.reflex ? { x: 0, y: readout.y + readout.height, width: WIDTH, height: TEXT_ROW } : undefined;
  const bottom = reflex ?? readout;
  return {
    picture: "protractor", width: WIDTH, height: bottom.y + bottom.height + 6,
    center, radius: PROTRACTOR_RADIUS, arm, arc: 54, lower, readout, ...(reflex ? { reflex } : {}),
  };
}

/**
 * The direction an arm points, in degrees counter-clockwise from pointing right (§5): the first arm points right (0)
 * or left (180), and the angle opens upward from it, so past 180° the second arm lies below the base line.
 */
export function armDirection(firstArm: "right" | "left", degrees: number): number {
  return firstArm === "right" ? degrees : 180 - degrees;
}

/** A point `distance` from the vertex in `direction` (degrees counter-clockwise from pointing right). */
export function onProtractor(plan: Pick<ProtractorPlan, "center">, direction: number, distance: number): { x: number; y: number } {
  const radians = (direction * Math.PI) / 180;
  return { x: plan.center.x + Math.cos(radians) * distance, y: plan.center.y - Math.sin(radians) * distance };
}

/**
 * Where a ring's number `value` sits (§5): the inner ring counts from 0 on the right, the outer from 0 on the left, both
 * up over the top; a half protractor turned over (`flipped`, the lower side) mirrors both across the base line.
 */
export function ringDirection(ring: ProtractorRing, value: number, flipped: boolean): number {
  const upright = ring === "inner" ? value : 180 - value;
  return flipped ? -upright : upright;
}

/**
 * Where each of a ring's numbers stands, every 10° (§5): on its direction, its distance inside the rim; a number on the
 * base line (0, 180) is lifted clear of it, to the protractor's side, as on a printed protractor, so no arm lies on it.
 */
export function ringNumberPlaces(plan: Pick<ProtractorPlan, "center" | "radius">, picture: Pick<ProtractorPicture, "full_circle" | "flipped">, ring: ProtractorRing): Array<{ value: number; x: number; y: number; size: number }> {
  const { inset, size } = RING_NUMBERS[ring];
  const last = picture.full_circle ? 350 : 180;
  const places: Array<{ value: number; x: number; y: number; size: number }> = [];
  for (let value = 0; value <= last; value += 10) {
    const direction = ringDirection(ring, value, picture.flipped);
    const point = onProtractor(plan, direction, plan.radius - inset);
    const onBase = Math.abs(Math.sin((direction * Math.PI) / 180)) < 1e-9;
    const lift = onBase ? (picture.flipped ? 1 : -1) * ((size * RING_TEXT_HEIGHT) / 2 + BASE_CLEAR) : 0;
    places.push({ value, x: point.x, y: point.y + lift, size });
  }
  return places;
}

/**
 * The number a ring reads where an arm points (§5): the angle from that ring's 0, so the first arm reads 0 on the ring
 * the program chose, and the second arm reads the angle (the smaller one on a protractor turned over).
 */
export function ringReading(ring: ProtractorRing, direction: number, flipped: boolean): number {
  const d = flipped ? -direction : direction;
  const value = ring === "inner" ? d : 180 - d;
  return ((value % 360) + 360) % 360;
}
