/**
 * Where the chance card (decision 0043) puts everything, in the picture's own units: pure, so the board sizes a
 * card and the tests check a picture without a browser. The card's size comes only from the lesson's frame. STUB: filled
 * on the build line.
 */
import type { ChancePicture } from "./chance-component.js";

export const CHANCE_WIDTH = 560;

export interface ChancePlan {
  picture: "chance";
  width: number;
  height: number;
}

export function planChance(picture: ChancePicture): ChancePlan {
  void picture;
  return { picture: "chance", width: CHANCE_WIDTH, height: 320 };
}
