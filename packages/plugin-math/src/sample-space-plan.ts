/**
 * Where the sample space card (decision 0043) puts everything, in the picture's own units: pure, so the board sizes a
 * card and the tests check a picture without a browser. The card's size comes only from the lesson's frame. STUB: filled
 * on the build line.
 */
import type { SampleSpacePicture } from "./sample-space-component.js";

export const SAMPLE_SPACE_WIDTH = 560;

export interface SampleSpacePlan {
  picture: "sample_space";
  width: number;
  height: number;
}

export function planSampleSpace(picture: SampleSpacePicture): SampleSpacePlan {
  void picture;
  return { picture: "sample_space", width: SAMPLE_SPACE_WIDTH, height: 320 };
}
