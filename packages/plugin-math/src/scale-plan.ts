/**
 * Where a measuring scale (decision 0041 §4, §6) puts everything, in the picture's own units: pure, so the board sizes a
 * card and the tests check a picture without a browser. Every instrument is one size whatever its range, readings or
 * second unit: the range comes from the lesson's values (the frame), and the learner's reading only moves along it.
 * A title is the card's heading, written by the board above the picture, never in the picture too.
 */
import type { ScaleInstrument, ScalePicture } from "./scale-reading-component.js";
import type { Box, Circle } from "./counters-plan.js";

export const SCALE_WIDTH = 560;
/** A straight scale's length along its bar, from its first mark to its last. */
export const STRAIGHT_LENGTH = 420;
/** About how wide a number is written: digits at 0.62 of the font size. */
export const numberWidth = (text: string, size: number) => text.length * size * 0.62;
/** The line under the instrument (always kept, so the card is one size whatever it writes). */
const READOUT_TOP = 338;
const READOUT_HEIGHT = 40;

export interface ScalePlan {
  picture: "scale";
  instrument: ScaleInstrument;
  width: number;
  height: number;
  /** The jug's body, the thermometer's tube or the straight scale's bar. */
  body?: Box;
  /** The thermometer's bulb. */
  bulb?: Circle;
  /** The dial: its rim, and the arc its scale sweeps (degrees clockwise from 12, from `start` through `sweep`). */
  dial?: Circle & { start: number; sweep: number };
  /**
   * A straight instrument's scale: the range's start and end in the picture (`from` → `to`), the side its marks grow
   * into and its numbers sit on (`out`: a unit vector away from the body), and where the second unit's go.
   */
  axis?: { from: { x: number; y: number }; to: { x: number; y: number }; out: { x: number; y: number }; second: { from: { x: number; y: number }; to: { x: number; y: number }; out: { x: number; y: number } } };
  readout: Box;
}

const LINEAR: Readonly<Record<Exclude<ScaleInstrument, "dial">, () => Omit<ScalePlan, "picture" | "width" | "height" | "readout" | "instrument">>> = {
  // A jug standing upright: its scale up the left side, the second unit's up the right.
  jug: () => ({
    body: { x: 205, y: 36, width: 150, height: 284 },
    axis: { from: { x: 205, y: 310 }, to: { x: 205, y: 60 }, out: { x: -1, y: 0 }, second: { from: { x: 355, y: 310 }, to: { x: 355, y: 60 }, out: { x: 1, y: 0 } } },
  }),
  // A thermometer: a tube on a bulb, its scale up the left, the second unit's up the right.
  thermometer: () => ({
    body: { x: 268, y: 26, width: 24, height: 270 },
    bulb: { x: 280, y: 306, r: 22 },
    axis: { from: { x: 268, y: 276 }, to: { x: 268, y: 48 }, out: { x: -1, y: 0 }, second: { from: { x: 292, y: 276 }, to: { x: 292, y: 48 }, out: { x: 1, y: 0 } } },
  }),
  // A straight scale lying across (a spring balance, a forcemeter): its numbers above, the second unit's below.
  straight: () => ({
    body: { x: 50, y: 150, width: 460, height: 48 },
    axis: { from: { x: 70, y: 150 }, to: { x: 70 + STRAIGHT_LENGTH, y: 150 }, out: { x: 0, y: -1 }, second: { from: { x: 70, y: 198 }, to: { x: 70 + STRAIGHT_LENGTH, y: 198 }, out: { x: 0, y: 1 } } },
  }),
};

export function planScale(picture: Pick<ScalePicture, "instrument">): ScalePlan {
  const readout = { x: 0, y: READOUT_TOP, width: SCALE_WIDTH, height: READOUT_HEIGHT };
  const base = { picture: "scale" as const, instrument: picture.instrument, width: SCALE_WIDTH, height: READOUT_TOP + READOUT_HEIGHT + 6, readout };
  // A dial: three quarters of a circle, from bottom left round the top to bottom right.
  if (picture.instrument === "dial") return { ...base, dial: { x: SCALE_WIDTH / 2, y: 178, r: 150, start: -135, sweep: 270 } };
  return { ...base, ...LINEAR[picture.instrument]() };
}

/** Where along the range a value lies, 0 at its start and 1 at its end. */
export const scaleFraction = (picture: Pick<ScalePicture, "from" | "to">, value: number) => (picture.to === picture.from ? 0 : (value - picture.from) / (picture.to - picture.from));

/** A point on a straight line from `from` to `to`, a fraction of the way. */
export const along = (line: { from: { x: number; y: number }; to: { x: number; y: number } }, t: number) => ({
  x: line.from.x + (line.to.x - line.from.x) * t, y: line.from.y + (line.to.y - line.from.y) * t,
});

/** A dial's angle for a fraction of its range (degrees clockwise from 12), and a point at that angle. */
export const dialAngle = (dial: NonNullable<ScalePlan["dial"]>, t: number) => dial.start + dial.sweep * t;
export function onDial(dial: Circle, angle: number, distance: number): { x: number; y: number } {
  const radians = (angle * Math.PI) / 180;
  return { x: dial.x + Math.sin(radians) * distance, y: dial.y - Math.cos(radians) * distance };
}
