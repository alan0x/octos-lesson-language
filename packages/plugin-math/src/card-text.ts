// A card's words fitted to their boxes without measuring them (the card's size and layout come from the lesson only):
// a text's width from each glyph's measured width, and the pitch between stacked lines.
//
// Calibrated to Learn's board font (ui-sans-serif / system-ui on macOS), measured in a counters card on 2026-12-14
// (handoff track-b-labels/measure/sizes.json): every printable ASCII glyph and the signs below, with each of the cards'
// text classes (weights 400 to 700, tabular digits), at SVG font sizes 7 to 20. A glyph's width is its widest at 14 and
// above, rounded up to 0.01 em; below 14 the font writes every glyph wider by the same amount (0.046 em at 7, nothing at
// 14), so that is added per glyph. The widths never fall below what was measured at any size; another font may differ.

/** Printable ASCII, "!" (33) to "~" (126), in ems. */
const ASCII = [
  0.35, 0.56, 0.67, 0.67, 1.03, 0.74, 0.34, 0.42, 0.42, 0.48, 0.67, 0.34, 0.48, 0.34, 0.33, 0.68, 0.67, 0.67, 0.67, 0.68,
  0.67, 0.68, 0.67, 0.69, 0.68, 0.34, 0.34, 0.67, 0.67, 0.67, 0.55, 0.92, 0.73, 0.69, 0.74, 0.74, 0.62, 0.59, 0.75, 0.78,
  0.31, 0.59, 0.7, 0.59, 0.9, 0.76, 0.78, 0.67, 0.78, 0.69, 0.67, 0.65, 0.75, 0.72, 1, 0.72, 0.7, 0.67, 0.42, 0.33, 0.42,
  0.67, 0.62, 0.49, 0.58, 0.65, 0.58, 0.65, 0.59, 0.41, 0.64, 0.63, 0.28, 0.28, 0.6, 0.29, 0.93, 0.62, 0.61, 0.64, 0.64,
  0.43, 0.56, 0.41, 0.62, 0.58, 0.84, 0.57, 0.59, 0.56, 0.42, 0.29, 0.42, 0.67,
];
/** Signs the cards write, in ems. */
const SIGNS = new Map<string, number>(Object.entries({
  "…": 0.95, "—": 0.91, "–": 0.62, "×": 0.67, "÷": 0.67, "≥": 0.67, "≤": 0.67, "°": 0.48, "·": 0.34, "²": 0.38, "³": 0.39,
  "½": 0.92, "é": 0.59, "ü": 0.62, "ñ": 0.62, "ç": 0.58,
}));
/** A Han character or a full-width sign (0.993 measured). */
const WIDE = 1;
/** A space between words (0.27 measured). */
const SPACE = 0.27;
/** Any other glyph: as wide as the widest letters but W. */
const OTHER = 0.93;
/** Below 14, every glyph is wider by this much per size step (0.046 em at 7). */
const SMALL_STEP = 0.0066;

/** One glyph's width in ems at the card's sizes of 14 and above. */
function glyphWidth(char: string): number {
  const code = char.codePointAt(0)!;
  if (code >= 33 && code <= 126) return ASCII[code - 33]!;
  if (/[⺀-鿿豈-﫿　-〿＀-￯]/u.test(char)) return WIDE;
  if (/\s/u.test(char)) return SPACE;
  return SIGNS.get(char) ?? OTHER;
}

/** A text's width at `size`, never below what the board font writes with any of the cards' text classes. */
export function cardTextWidth(text: string, size: number): number {
  const small = Math.max(0, (14 - size) * SMALL_STEP);
  let ems = 0;
  for (const char of text) ems += glyphWidth(char) + small;
  return ems * size;
}

/** The pitch between stacked lines, in ems: above the text box's height (1.214 em at 14, the tallest measured). */
export const CARD_LINE_PITCH = 1.25;

/**
 * The largest size, at most `size` and in steps of 0.1, at which `text` is at most `width` wide (`cardTextWidth`, which
 * is not proportional to the size below 14); `least` when even that is too wide.
 */
export function cardFitSize(text: string, width: number, size: number, least = 0.1): number {
  if (cardTextWidth(text, size) <= width) return size;
  let low = least, high = size;
  if (cardTextWidth(text, low) > width) return least;
  // Bisection on tenths: `low` always fits, `high` never does.
  while (high - low > 0.1 + 1e-9) {
    const middle = Math.floor(((low + high) / 2) * 10) / 10;
    if (middle <= low) break;
    if (cardTextWidth(text, middle) <= width) low = middle; else high = middle;
  }
  return Math.floor(low * 10 + 1e-9) / 10;
}
