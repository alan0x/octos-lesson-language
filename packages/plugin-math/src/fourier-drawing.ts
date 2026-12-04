/**
 * The Fourier drawing card (decision 0032): the learner draws anything, the card turns the drawing into a Fourier
 * series, and a chain of turning circles draws it again. It is a sealed card: the lesson writes it with no content
 * at all, and every number on it comes from the learner's drawing (or one of the card's own example drawings).
 *
 * This file holds what the card computes, with no DOM: the content check, the drawing resampled along its length,
 * the discrete Fourier transform, and the chain of circles at a moment. The view is fourier-drawing-view.ts.
 */

export const FOURIER_DRAWING_KIND = "fourier_drawing";
export const FOURIER_DRAWING_FEATURE = "plugin:math/fourier-drawing@1";
/** The math plugin version that introduced the card. */
export const FOURIER_DRAWING_PLUGIN_VERSION = "0.17.0";
/** The card has no parts and no bindable fields. */
export const FOURIER_DRAWING_BINDINGS = {} as const;

/** The drawing area's own units: every point, radius and example drawing is in these. */
export const FOURIER_DRAWING_WIDTH = 600;
export const FOURIER_DRAWING_HEIGHT = 400;
/** Points a drawing is resampled to, evenly along its length; also the number of terms of its series. */
export const FOURIER_DRAWING_SAMPLES = 256;
/**
 * The circle counts the learner's slider stops at: dense where each new circle changes the picture a lot, sparse
 * where it hardly does. The last stop is every circle there is, which passes through every resampled point.
 */
export const FOURIER_DRAWING_CIRCLE_STOPS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 130, 160, 200, FOURIER_DRAWING_SAMPLES - 1] as const;
/** The stop the card opens at, and returns to after each new drawing. */
export const FOURIER_DRAWING_DEFAULT_STOP = FOURIER_DRAWING_CIRCLE_STOPS.indexOf(30);

export interface FourierDrawingPoint { x: number; y: number }

/** One term of the series: a circle of radius `amplitude` turning `frequency` times per round, starting at `phase`. */
export interface FourierTerm {
  frequency: number;
  re: number;
  im: number;
  amplitude: number;
  phase: number;
}

/**
 * The series of a drawing: the fixed centre (frequency 0) and then every turning circle, largest first. Equal
 * radii keep the slower circle first, and of two equally fast the one turning forward, so the order is fixed.
 */
export interface FourierSeries {
  centre: FourierDrawingPoint;
  circles: FourierTerm[];
}

export type FourierDrawingFail = (path: string, message: string) => void;

/**
 * The card takes no content: the model only chooses it. Any field is refused by name, so a lesson can never
 * change what the card draws.
 */
export function validateFourierDrawingContent(content: unknown, path: string, fail: FourierDrawingFail): void {
  if (typeof content !== "object" || content === null || Array.isArray(content)) {
    fail(path, "A fourier drawing's content is an empty object");
    return;
  }
  for (const field of Object.keys(content)) {
    fail(`${path}/${field}`, `A fourier drawing takes no content: '${field}' is not one of its fields (decision 0032)`);
  }
}

const distance = (a: FourierDrawingPoint, b: FourierDrawingPoint) => Math.hypot(b.x - a.x, b.y - a.y);

/** Total length of a closed path: its pieces and the piece back from the last point to the first. */
export function closedPathLength(points: readonly FourierDrawingPoint[]): number {
  let length = 0;
  for (let index = 0; index < points.length; index += 1) length += distance(points[index]!, points[(index + 1) % points.length]!);
  return length;
}

/**
 * Strokes joined in the order they were drawn into one closed path. The pen's jump from one stroke to the next,
 * and from the last back to the first, is part of the path: a single curve has to go there too.
 */
export function joinStrokes(strokes: readonly (readonly FourierDrawingPoint[])[]): FourierDrawingPoint[] {
  const points: FourierDrawingPoint[] = [];
  for (const stroke of strokes) {
    for (const point of stroke) {
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
      const last = points[points.length - 1];
      if (last && last.x === point.x && last.y === point.y) continue;
      points.push({ x: point.x, y: point.y });
    }
  }
  return points;
}

/**
 * `count` points evenly spaced along a closed path, starting at its first point. Even spacing makes the series
 * describe the shape, not how fast the hand moved. Undefined when the path has no length.
 */
export function resampleClosedPath(points: readonly FourierDrawingPoint[], count = FOURIER_DRAWING_SAMPLES): FourierDrawingPoint[] | undefined {
  if (points.length < 2 || count < 1) return undefined;
  const total = closedPathLength(points);
  if (!(total > 0)) return undefined;
  const step = total / count;
  const result: FourierDrawingPoint[] = [];
  let piece = 0;
  let pieceStart = 0;
  let pieceLength = distance(points[0]!, points[1 % points.length]!);
  for (let index = 0; index < count; index += 1) {
    const at = index * step;
    while (pieceStart + pieceLength < at && piece < points.length - 1) {
      pieceStart += pieceLength;
      piece += 1;
      pieceLength = distance(points[piece]!, points[(piece + 1) % points.length]!);
    }
    const from = points[piece]!;
    const to = points[(piece + 1) % points.length]!;
    const along = pieceLength > 0 ? Math.min(1, Math.max(0, (at - pieceStart) / pieceLength)) : 0;
    result.push({ x: from.x + (to.x - from.x) * along, y: from.y + (to.y - from.y) * along });
  }
  return result;
}

/**
 * The discrete Fourier transform of evenly spaced points, read as complex numbers x + iy: N terms with frequencies
 * from −(N/2 − 1) to N/2. Summed whole, the series passes through every point at t = n/N.
 */
export function fourierSeries(samples: readonly FourierDrawingPoint[]): FourierSeries {
  const n = samples.length;
  if (n === 0) return { centre: { x: 0, y: 0 }, circles: [] };
  const terms: FourierTerm[] = [];
  const lowest = -Math.ceil(n / 2) + 1;
  for (let frequency = lowest; frequency < lowest + n; frequency += 1) {
    let re = 0;
    let im = 0;
    for (let index = 0; index < n; index += 1) {
      const angle = (-2 * Math.PI * frequency * index) / n;
      const { x, y } = samples[index]!;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      re += x * cos - y * sin;
      im += x * sin + y * cos;
    }
    re /= n;
    im /= n;
    terms.push({ frequency, re, im, amplitude: Math.hypot(re, im), phase: Math.atan2(im, re) });
  }
  const centreTerm = terms.find((term) => term.frequency === 0)!;
  const circles = terms
    .filter((term) => term.frequency !== 0)
    .sort((a, b) => b.amplitude - a.amplitude || Math.abs(a.frequency) - Math.abs(b.frequency) || b.frequency - a.frequency);
  return { centre: { x: centreTerm.re, y: centreTerm.im }, circles };
}

/**
 * The chain at moment t (0 to 1 is one round): the centre, then the end of each of the first `count` circles in
 * order. The last point is the pen.
 */
export function circleChain(series: FourierSeries, count: number, t: number): FourierDrawingPoint[] {
  const chain: FourierDrawingPoint[] = [{ ...series.centre }];
  let x = series.centre.x;
  let y = series.centre.y;
  const used = Math.max(0, Math.min(count, series.circles.length));
  for (let index = 0; index < used; index += 1) {
    const term = series.circles[index]!;
    const angle = 2 * Math.PI * term.frequency * t + term.phase;
    x += term.amplitude * Math.cos(angle);
    y += term.amplitude * Math.sin(angle);
    chain.push({ x, y });
  }
  return chain;
}

/** Where the pen of the first `count` circles is at moment t. */
export function seriesPoint(series: FourierSeries, count: number, t: number): FourierDrawingPoint {
  const chain = circleChain(series, count, t);
  return chain[chain.length - 1]!;
}

/** The whole curve the first `count` circles draw in one round, as `steps` points. */
export function seriesCurve(series: FourierSeries, count: number, steps = 720): FourierDrawingPoint[] {
  return Array.from({ length: steps }, (_, index) => seriesPoint(series, count, index / steps));
}

/** The series of a drawing given as strokes; undefined when the strokes have no length to draw. */
export function drawingSeries(strokes: readonly (readonly FourierDrawingPoint[])[]): FourierSeries | undefined {
  const samples = resampleClosedPath(joinStrokes(strokes));
  return samples ? fourierSeries(samples) : undefined;
}

/** Shortest drawing the card turns into circles, in its own units. A tap or a short flick is asked to try again. */
export const FOURIER_DRAWING_MIN_LENGTH = 40;

// ---------------------------------------------------------------- the card's own example drawings

export type FourierExampleName = "heart" | "star" | "house";

/** The card's example drawings, in the order "another example" steps through them. Each is one closed stroke. */
export const FOURIER_DRAWING_EXAMPLES: readonly FourierExampleName[] = ["star", "heart", "house"];

/** The name of each example, as the card writes it (Chinese source; the board translates). */
export const FOURIER_EXAMPLE_WORDS: Readonly<Record<FourierExampleName, string>> = { heart: "心形", star: "星星", house: "小房子" };

/** An example drawing as one stroke, centred in the drawing area. */
export function fourierExampleStroke(name: FourierExampleName): FourierDrawingPoint[] {
  const cx = FOURIER_DRAWING_WIDTH / 2;
  const cy = FOURIER_DRAWING_HEIGHT / 2;
  if (name === "heart") {
    return Array.from({ length: 160 }, (_, index) => {
      const t = (index / 160) * 2 * Math.PI;
      const x = 16 * Math.sin(t) ** 3;
      const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      return { x: cx + x * 10, y: cy - 15 - y * 10 };
    });
  }
  if (name === "star") {
    return Array.from({ length: 10 }, (_, index) => {
      const radius = index % 2 === 0 ? 165 : 66;
      const angle = -Math.PI / 2 + (index * Math.PI) / 5;
      return { x: cx + radius * Math.cos(angle), y: cy + 12 + radius * Math.sin(angle) };
    });
  }
  // A house with a pointed roof and a door, drawn in one line from the bottom left corner.
  return [
    { x: cx - 110, y: cy + 150 }, { x: cx - 110, y: cy - 20 }, { x: cx, y: cy - 150 }, { x: cx + 110, y: cy - 20 },
    { x: cx + 110, y: cy + 150 }, { x: cx + 30, y: cy + 150 }, { x: cx + 30, y: cy + 60 }, { x: cx - 30, y: cy + 60 },
    { x: cx - 30, y: cy + 150 },
  ];
}
