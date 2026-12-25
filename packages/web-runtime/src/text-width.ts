/** Characters by how wide they are drawn, in ems (system-ui and Roboto at weight 600); any other is about 0.64. */
const CHARACTER_WIDTHS: ReadonlyArray<readonly [RegExp, number]> = [
  [/[\u0300-\u036f\u200b-\u200d\ufe0f]/u, 0],
  // Chinese, Japanese, Korean, full-width forms, circled numbers, arrows, a dash, an ellipsis, emoji.
  [/[\u1100-\u115f\u2014\u2026\u2190\u2192\u2194\u21d0-\u21d4\u2460-\u24ff\u25a0-\u27bf\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6\u{1f000}-\u{3ffff}]/u, 1],
  [/[\u00bc-\u00be\u2150-\u215e\u2189mMwW%@\u221e]/u, 0.94],
  [/[\u00b2\u00b3\u00b9\u2070-\u209f]/u, 0.38],
  [/[ijlI.,:;'|!\u00b7\u2018\u2019\s]/u, 0.31],
  [/[frt()[\]{}/\\\-\u00b0\u2225\u201c\u201d"]/u, 0.45],
  [/[acekosvxyzJ]/u, 0.58],
  [/[A-Z\u0391-\u03a9\u03c0\u03c6\u03c9\u221a\u22a5]/u, 0.73],
];
const characterWidth = (character: string) => CHARACTER_WIDTHS.find(([characters]) => characters.test(character))?.[1] ?? 0.64;

/** About how wide a label's text is drawn, in px, before there is an element to measure. */
export const textWidth = (text: string, fontSize: number): number =>
  fontSize * [...text].reduce((total, character) => total + characterWidth(character), 0);
