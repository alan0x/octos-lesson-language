/**
 * Where the venn card (decision 0043) puts everything, in the picture's own units: pure, so the board sizes a
 * card and the tests check a picture without a browser. The card's size comes only from the lesson's frame. STUB: filled
 * on the build line.
 */
import type { VennPicture } from "./venn-component.js";

export const VENN_WIDTH = 560;

export interface VennPlan {
  picture: "venn";
  width: number;
  height: number;
}

export function planVenn(picture: VennPicture): VennPlan {
  void picture;
  return { picture: "venn", width: VENN_WIDTH, height: 320 };
}
