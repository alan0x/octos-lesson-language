/**
 * Where the two way card (decision 0043) puts everything, in the picture's own units: pure, so the board sizes a
 * card and the tests check a picture without a browser. The card's size comes only from the lesson's frame. STUB: filled
 * on the build line.
 */
import type { TwoWayPicture } from "./two-way-component.js";

export const TWO_WAY_WIDTH = 560;

export interface TwoWayPlan {
  picture: "two_way";
  width: number;
  height: number;
}

export function planTwoWay(picture: TwoWayPicture): TwoWayPlan {
  void picture;
  return { picture: "two_way", width: TWO_WAY_WIDTH, height: 320 };
}
