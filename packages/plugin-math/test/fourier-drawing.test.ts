// The Fourier drawing card (decision 0033): the series of a drawing (resampled along its length, then the discrete
// Fourier transform), the chain of circles, the card's own example drawings, its sealed content, and a lesson that
// writes it: core validation, normalization, the reducer and the execution requirements.
import test from "node:test";
import assert from "node:assert/strict";
import {
  assertAuthoringSchema, assertExecutionSupported, deriveExecutionRequirements, normalizeAuthoringLesson, reduceCanonicalEvents, validateAuthoringLesson,
  type AuthoringLesson,
} from "../../core/src/index.js";
import { MATH_PLUGIN_MANIFEST, buildFourierDrawing } from "../src/index.js";
import {
  FOURIER_DRAWING_CIRCLE_STOPS, FOURIER_DRAWING_DEFAULT_STOP, FOURIER_DRAWING_EXAMPLES, FOURIER_DRAWING_FEATURE, FOURIER_DRAWING_HEIGHT,
  FOURIER_DRAWING_KIND, FOURIER_DRAWING_PLUGIN_VERSION, FOURIER_DRAWING_SAMPLES, FOURIER_DRAWING_WIDTH, circleChain, closedPathLength, drawingSeries,
  fourierExampleStroke, fourierSeries, joinStrokes, resampleClosedPath, seriesCurve, seriesPoint, validateFourierDrawingContent,
  type FourierDrawingPoint,
} from "../src/fourier-drawing.js";

const close = (actual: number, expected: number, within = 1e-6, message?: string) =>
  assert.ok(Math.abs(actual - expected) <= within, message ?? `${actual} is not within ${within} of ${expected}`);
const gap = (a: FourierDrawingPoint, b: FourierDrawingPoint) => Math.hypot(a.x - b.x, a.y - b.y);

/** The furthest any point of the target is from the nearest point of the curve. */
function furthestMiss(target: readonly FourierDrawingPoint[], curve: readonly FourierDrawingPoint[]): number {
  return Math.max(...target.map((point) => Math.min(...curve.map((other) => gap(point, other)))));
}

test("a closed path is resampled evenly along its length, starting at its first point", () => {
  const square = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
  assert.equal(closedPathLength(square), 400);
  const samples = resampleClosedPath(square, 8)!;
  assert.deepEqual(samples, [
    { x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 100, y: 100 }, { x: 50, y: 100 }, { x: 0, y: 100 }, { x: 0, y: 50 },
  ]);
  // A hand that slows down on one side leaves more raw points there; the samples stay evenly spaced.
  const slow = [{ x: 0, y: 0 }, ...Array.from({ length: 99 }, (_, index) => ({ x: index + 1, y: 0 })), { x: 100, y: 100 }, { x: 0, y: 100 }];
  const even = resampleClosedPath(slow, 64)!;
  const spacing = closedPathLength(slow) / 64;
  for (let index = 1; index < even.length; index += 1) assert.ok(gap(even[index - 1]!, even[index]!) <= spacing + 1e-9);
  assert.equal(resampleClosedPath([{ x: 3, y: 3 }, { x: 3, y: 3 }]), undefined, "a tap has no length");
  assert.equal(resampleClosedPath([{ x: 3, y: 3 }]), undefined);
});

test("strokes are joined in the order drawn; repeated and unreadable points are left out", () => {
  const joined = joinStrokes([[{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 }], [{ x: Number.NaN, y: 1 }, { x: 10, y: 0 }, { x: 10, y: 10 }]]);
  assert.deepEqual(joined, [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }]);
});

test("the whole series passes through every resampled point; the centre is the drawing's centre", () => {
  for (const name of FOURIER_DRAWING_EXAMPLES) {
    const samples = resampleClosedPath(fourierExampleStroke(name))!;
    assert.equal(samples.length, FOURIER_DRAWING_SAMPLES);
    const series = fourierSeries(samples);
    assert.equal(series.circles.length, FOURIER_DRAWING_SAMPLES - 1);
    const mean = samples.reduce((sum, point) => ({ x: sum.x + point.x / samples.length, y: sum.y + point.y / samples.length }), { x: 0, y: 0 });
    close(series.centre.x, mean.x, 1e-9);
    close(series.centre.y, mean.y, 1e-9);
    samples.forEach((point, index) => {
      const drawn = seriesPoint(series, series.circles.length, index / samples.length);
      close(drawn.x, point.x, 1e-6, `${name} x at sample ${index}`);
      close(drawn.y, point.y, 1e-6, `${name} y at sample ${index}`);
    });
  }
});

test("circles come largest first, ties to the slower and then the forward one, so the order is fixed", () => {
  const series = drawingSeries([fourierExampleStroke("star")])!;
  const frequencies = new Set(series.circles.map((term) => term.frequency));
  assert.equal(frequencies.size, series.circles.length, "every frequency once");
  assert.ok(!frequencies.has(0), "the centre is not a circle");
  for (let index = 1; index < series.circles.length; index += 1) {
    const [before, after] = [series.circles[index - 1]!, series.circles[index]!];
    assert.ok(before.amplitude >= after.amplitude, "largest first");
    if (before.amplitude === after.amplitude) assert.ok(Math.abs(before.frequency) <= Math.abs(after.frequency));
  }
  // A circle traced once forward is one circle turning once, and nothing else.
  const ring = Array.from({ length: 64 }, (_, index) => ({ x: 300 + 100 * Math.cos((2 * Math.PI * index) / 64), y: 200 + 100 * Math.sin((2 * Math.PI * index) / 64) }));
  const ringSeries = fourierSeries(ring);
  assert.equal(ringSeries.circles[0]!.frequency, 1);
  close(ringSeries.circles[0]!.amplitude, 100, 1e-9);
  close(ringSeries.circles[1]!.amplitude, 0, 1e-9);
});

test("the chain starts at the centre and each link is one circle's radius", () => {
  const series = drawingSeries([fourierExampleStroke("heart")])!;
  const chain = circleChain(series, 5, 0.3);
  assert.equal(chain.length, 6);
  assert.deepEqual(chain[0], series.centre);
  for (let index = 1; index < chain.length; index += 1) close(gap(chain[index - 1]!, chain[index]!), series.circles[index - 1]!.amplitude, 1e-9);
  assert.deepEqual(chain[5], seriesPoint(series, 5, 0.3));
  assert.equal(circleChain(series, 9999, 0).length, series.circles.length + 1, "never more circles than the series has");
  assert.deepEqual(circleChain(series, 0, 0.7), [series.centre], "no circles: the pen stays at the centre");
});

test("more circles draw closer: the star's corners need many, and every stop draws at least as close as the one before", () => {
  const star = fourierExampleStroke("star");
  const series = drawingSeries([star])!;
  const target = resampleClosedPath(star)!;
  const misses = FOURIER_DRAWING_CIRCLE_STOPS.map((count) => furthestMiss(target, seriesCurve(series, count, 1024)));
  for (let index = 1; index < misses.length; index += 1) assert.ok(misses[index]! <= misses[index - 1]! + 1.5, `stop ${index}: ${misses[index]} after ${misses[index - 1]}`);
  assert.ok(misses[0]! > 40, "one circle is a round blob, far from the corners");
  assert.ok(misses[FOURIER_DRAWING_DEFAULT_STOP]! < 12, `the opening stop (30 circles) is close: ${misses[FOURIER_DRAWING_DEFAULT_STOP]}`);
  assert.ok(misses[misses.length - 1]! < 1, "every circle: on the drawing");
});

test("the example drawings fit inside the drawing area", () => {
  for (const name of FOURIER_DRAWING_EXAMPLES) {
    for (const point of fourierExampleStroke(name)) {
      assert.ok(point.x > 10 && point.x < FOURIER_DRAWING_WIDTH - 10 && point.y > 10 && point.y < FOURIER_DRAWING_HEIGHT - 10, `${name} ${point.x},${point.y}`);
    }
  }
});

test("the card is sealed: its content is empty, and any field is refused by name", () => {
  const faults: string[] = [];
  const fail = (path: string, message: string) => faults.push(`${path}: ${message}`);
  validateFourierDrawingContent({}, "/content", fail);
  assert.deepEqual(faults, []);
  validateFourierDrawingContent({ title: "Draw", strokes: [] }, "/content", fail);
  assert.deepEqual(faults, [
    "/content/title: A fourier drawing takes no content: 'title' is not one of its fields (decision 0033)",
    "/content/strokes: A fourier drawing takes no content: 'strokes' is not one of its fields (decision 0033)",
  ]);
  faults.length = 0;
  validateFourierDrawingContent([], "/content", fail);
  assert.deepEqual(faults, ["/content: A fourier drawing's content is an empty object"]);
});

const host = { lessonId: "fd", boardId: "fd", baseRevision: 0, regionIntent: "new_topic" } as const;
function lesson(content: Record<string, unknown> = {}, revise?: Record<string, unknown>): AuthoringLesson {
  const built = buildFourierDrawing({ as: "fourier", role: "main_visual", place: { relation: "new_region" } });
  const write = { ...(built.actions[0] as any), content };
  return {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Drawing with circles", goals: ["See a drawing made from turning circles"] },
    steps: [{ key: "s", purpose: "Watch, then draw", beats: [
      { key: "b", say: "Each circle turns at a steady speed; the last one carries the pen.", actions: [write] },
      ...(revise ? [{ key: "r", say: "Again.", actions: [{ do: "revise", target: "fourier", reason: "again", content: revise }] }] : []),
    ] }],
    close: { summary: "Turning circles can draw any closed picture.", focus: ["fourier"] },
  } as unknown as AuthoringLesson;
}

test("the builder writes the card with empty content; the lesson validates, plays and needs math 0.18.0", () => {
  const built = buildFourierDrawing({ as: "fourier", role: "main_visual", place: { relation: "new_region" } });
  assert.deepEqual(built, {
    actions: [{ do: "write", as: "fourier", kind: FOURIER_DRAWING_KIND, role: "main_visual", content: {}, place: { relation: "new_region" } }],
    whole: "fourier", parts: { whole: "fourier" },
  });
  const document = lesson();
  assert.doesNotThrow(() => assertAuthoringSchema(document));
  assert.doesNotThrow(() => validateAuthoringLesson(document));
  const events = normalizeAuthoringLesson(document, host);
  const board = reduceCanonicalEvents(events) as any;
  const node = Object.values(board.nodes).find((candidate: any) => candidate.kind === FOURIER_DRAWING_KIND) as any;
  assert.ok(node, "the card is on the board");
  assert.deepEqual(node.content, {});
  assert.equal(MATH_PLUGIN_MANIFEST.version, FOURIER_DRAWING_PLUGIN_VERSION);
  const requirements = deriveExecutionRequirements(events);
  assert.ok(requirements.requiredCapabilities.includes(FOURIER_DRAWING_FEATURE));
  assert.ok(!requirements.requiredCapabilities.includes(`node:${FOURIER_DRAWING_KIND}`));
  assert.deepEqual(requirements.requiredPlugins, { math: "0.18.0" });
  assert.doesNotThrow(() => assertExecutionSupported(events));
  assert.throws(() => assertExecutionSupported(events, undefined, undefined, { extensions: [{ plugin: { id: "math", version: "0.17.0" }, features: {} }] }), /math' plugin 0.18.0; installed 0.17.0/);
});

test("a lesson cannot give the card content, when it writes it or when it revises it", () => {
  const refused = (document: AuthoringLesson, path: RegExp) => assert.throws(() => validateAuthoringLesson(document), (error: any) => {
    assert.equal(error.code, "OLL_INVALID_OPERATION_PAYLOAD");
    assert.match(error.path, path);
    assert.match(error.message, /takes no content/);
    return true;
  });
  refused(lesson({ speed: 2 }), /^\/steps\/0\/beats\/0\/actions\/0\/content\/speed$/);
  refused(lesson({}, { example: "star" }), /^\/steps\/0\/beats\/1\/actions\/0\/content\/example$/);
  assert.doesNotThrow(() => validateAuthoringLesson(lesson({}, {})), "an empty revision changes nothing and is allowed");
});
