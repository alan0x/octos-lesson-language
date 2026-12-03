// Decision 0030, after paid run 4 (owner, 2026-12-02). Two changes:
// - A line is two points on it, or one point and its direction (`line_angle`). Run 4's ladder drew its wall with one point,
//   the wall's foot, so `on_line` (two points) could not be written without inventing a hidden point.
// - An angle is drawn with its two sides. Run 4's FIG-08 showed two angle marks with no arms.
import test from "node:test";
import assert from "node:assert/strict";
import {
  assertAuthoringSchema, normalizeAuthoringLesson, reduceCanonicalEvents, setLessonVariables, validateAuthoringLesson,
  type AuthoringLesson, type SemanticBoardState,
} from "../../core/src/index.js";
import { buildFigure, FIGURE_LIMITS, type FigureInput } from "../src/index.js";
import { figurePlace } from "./figure-examples.js";

const host = { lessonId: "line-direction", boardId: "b", baseRevision: 0, regionIntent: "new_topic" as const };
type Figure = Omit<FigureInput, "as" | "role" | "place">;
const build = (figure: Figure) => buildFigure({ as: "f", role: "main_visual", place: figurePlace, ...figure });
const written = (figure: Figure) => (build(figure).actions[0] as any).content as Record<string, any>;
const close = (actual: number, expected: number, what: string) => assert.ok(Math.abs(actual - expected) < 1e-9, `${what}: ${actual}, expected ${expected}`);

function played(figure: Figure, variable: { initial: number; min: number; max: number }) {
  const document = {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Line direction", goals: ["g"],
      variables: [{ as: "n1", ...variable, label: "n1", control: { kind: "slider", step: 1 } }] },
    steps: [{ key: "s1", purpose: "the figure", beats: [{ key: "b1", say: "Here is the figure.", actions: build(figure).actions }] }],
    close: { summary: "Done.", focus: ["f"] },
  } as unknown as AuthoringLesson;
  assertAuthoringSchema(document);
  validateAuthoringLesson(document);
  let board: SemanticBoardState = reduceCanonicalEvents(normalizeAuthoringLesson(document, host));
  const content = () => (Object.values(board.nodes).find((node: any) => node.kind === "geometry") as any).content;
  return {
    set(value: number) { board = setLessonVariables(board, { n1: value }); },
    point(label: string) { return content().points.find((point: any) => point.label === label); },
  };
}

// A rod of length 5: one end slides along a track (the slider), the other end stays on a second track that the figure
// draws with one point only, at its corner O, and a direction.
const rod = (direction: string | number, corner: [number, number] = [0, 0], length: string | number = 5): Figure => ({
  frame: "plain",
  numbers: [{ name: "n1", initial: 3, min: 1, max: 6 }],
  points: [
    { name: "O", x: corner[0], y: corner[1] }, { name: "A", x: "n1", y: 0 },
    { name: "B", from: "A", distance: length, on_line: ["O"], line_angle: direction },
  ],
  segments: [{ from: "O", to: "B" }, { from: "A", to: "B", show_length: true }, { from: "O", to: "A" }],
});

test("a line through one point and its direction: the point keeps its distance and stays on that line", () => {
  const content = written(rod(90));
  const helper = content.points.find((point: any) => point.as === "point-3-line");
  assert.deepEqual(helper, { as: "point-3-line", x: 0, y: 1, visible: false }, "the hidden point one unit along the line, before the point");
  const b = content.points.find((point: any) => point.label === "B");
  assert.deepEqual(b.crossing, { line: ["point-1", "point-3-line"], circle: "point-2", side: "forward" });
  close(b.x, 0, "B starts on the line");
  close(b.y, 4, "B starts at 4");
  const play = played(rod(90), { initial: 3, min: 1, max: 6 });
  for (const foot of [1, 2.5, 4.5]) {
    play.set(foot);
    const [A, B] = [play.point("A"), play.point("B")];
    close(B.x, 0, `on the line at ${foot}`);
    close(Math.hypot(B.x - A.x, B.y - A.y), 5, `the length at ${foot}`);
    assert.ok(B.y > 0, "the place farther along the direction");
  }
  play.set(6);
  assert.equal(play.point("B").binding_undefined, true, "out of reach: hidden");
});

test("the direction picks the place: 270 is the other way along the same line", () => {
  const b = written(rod(270)).points.find((point: any) => point.label === "B");
  close(b.x, 0, "on the line");
  close(b.y, -4, "the place farther along 270");
});

test("the place is the one farther along the direction, even where the other is nearer the line's point", () => {
  // The line's point at (0, -3), straight up: from A = (3, 0) the length 5 meets x = 0 at y = 4 and y = -4. The one nearer
  // the point (and nearer the middle of it and the hidden point, the two-point rule) is y = -4; along the direction, y = 4.
  const b = written(rod(90, [0, -3])).points.find((point: any) => point.label === "B");
  close(b.y, 4, "up the line");
});

test("a line's direction may be a lesson number: the line turns about its point", () => {
  const figure: Figure = {
    frame: "plain",
    numbers: [{ name: "n1", initial: 60, min: 30, max: 150 }],
    points: [{ name: "M", x: 0, y: 0 }, { name: "A", x: 0, y: 2 }, { name: "P", from: "A", distance: 3, on_line: ["M"], line_angle: "n1" }],
  };
  const play = played(figure, { initial: 60, min: 30, max: 150 });
  for (const turn of [30, 60, 120]) {
    play.set(turn);
    const P = play.point("P");
    close(Math.hypot(P.x, P.y - 2), 3, `the distance at ${turn}`);
    close(Math.abs(P.x * Math.sin(turn * Math.PI / 180) - P.y * Math.cos(turn * Math.PI / 180)), 0, `on the turned line at ${turn}`);
  }
});

test("an angle's arm meets a line given by its direction", () => {
  const content = written({
    frame: "plain",
    points: [{ name: "V", x: 0, y: 0 }, { name: "M", x: 0, y: 3 }, { name: "P", from: "V", angle: 45, on_line: ["M"], line_angle: 0 }],
  });
  const p = content.points.find((point: any) => point.label === "P");
  close(p.x, 3, "x");
  close(p.y, 3, "y");
});

test("a line's direction goes with one point; one point needs its direction", () => {
  const base = (extra: Record<string, unknown>): Figure => ({
    frame: "plain", points: [{ name: "O", x: 0, y: 0 }, { name: "W", x: 0, y: 6 }, { name: "A", x: 3, y: 0 }, { name: "B", from: "A", distance: 5, ...extra } as any],
  });
  assert.throws(() => build(base({ on_line: ["O", "W"], line_angle: 90 })), /points\[3\]\.line_angle: a line's direction goes with one point on the line/u);
  assert.throws(() => build(base({ line_angle: 90, on_circle: "O" })), /line_angle: a line's direction goes with one point/u);
  assert.throws(() => build(base({ on_line: ["O"] })), /points\[3\]\.line_angle: a line through one point: write its direction/u);
  assert.throws(() => build(base({ on_line: [] })), /on_line: two points on the line, or one point and the line's direction/u);
});

// An angle is drawn with its two sides.
const sides = (content: Record<string, any>) => (content.segments ?? []).filter((segment: any) => /^angle-\d+-side-\d$/u.test(segment.as));

test("an angle with no drawn sides gets both, from its vertex, with the angle", () => {
  const content = written({
    frame: "plain",
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 4, y: 0 }, { name: "B", x: 0, y: 4 }, { name: "P", x: -4, y: 0 }],
    angles: [{ at: "O", from: "A", to: "B", show: "size" }, { at: "P", from: "A", to: "B", show: "size" }],
  });
  assert.deepEqual(sides(content), [
    { as: "angle-1-side-1", from: "point-1", to: "point-2", style: "solid" },
    { as: "angle-1-side-2", from: "point-1", to: "point-3", style: "solid" },
    { as: "angle-2-side-1", from: "point-4", to: "point-2", style: "solid" },
    { as: "angle-2-side-2", from: "point-4", to: "point-3", style: "solid" },
  ]);
});

test("a side already drawn is not drawn again: a segment, a dashed line through both, a ray, a polygon's edge", () => {
  const content = written({
    frame: "plain",
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 4, y: 0 }, { name: "B", x: 0, y: 4 }, { name: "C", x: -2, y: 0 }, { name: "D", x: 0, y: -2 }],
    segments: [{ from: "C", to: "A", kind: "line", dashed: true }, { from: "D", to: "B", kind: "ray" }],
    polygons: [{ corners: ["O", "A", "B"] }],
    angles: [{ at: "O", from: "A", to: "B", show: "mark" }, { at: "A", from: "O", to: "B", show: "mark" }],
  });
  assert.deepEqual(sides(content), []);
});

test("a segment through the vertex running away from the point does not cover that side", () => {
  const content = written({
    frame: "plain",
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 4, y: 0 }, { name: "B", x: 0, y: 4 }, { name: "C", x: -3, y: 0 }],
    segments: [{ from: "O", to: "C" }, { from: "O", to: "B" }],
    angles: [{ at: "O", from: "A", to: "B", show: "mark" }],
  });
  assert.deepEqual(sides(content).map((side: any) => side.to), ["point-2"], "only OA is drawn: OC runs the other way, OB is drawn");
});

test("a side shared by two angles is drawn once; a side shows with its angle, or with the later of its points", () => {
  const content = written({
    frame: "plain",
    numbers: [{ name: "n1", initial: 1, min: 1, max: 3 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 4, y: 0 }, { name: "B", x: 0, y: 4, appears: { number: "n1", from: 2 } }, { name: "C", x: -4, y: 0 }],
    angles: [{ at: "O", from: "A", to: "B", show: "mark" }, { at: "O", from: "B", to: "C", show: "mark", appears: { number: "n1", from: 3 } }],
  });
  assert.deepEqual(sides(content), [
    { as: "angle-1-side-1", from: "point-1", to: "point-2", style: "solid" },
    { as: "angle-1-side-2", from: "point-1", to: "point-3", style: "solid", appears_from: { variable: "n1", value: 2 } },
    { as: "angle-2-side-2", from: "point-1", to: "point-4", style: "solid", appears_from: { variable: "n1", value: 3 } },
  ]);
});

test("a side covered at the start but not as the numbers move is drawn", () => {
  const content = written({
    frame: "plain",
    numbers: [{ name: "n1", initial: 0, min: 0, max: 2 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 4, y: "n1" }, { name: "E", x: 6, y: 0 }, { name: "B", x: 0, y: 4 }],
    segments: [{ from: "O", to: "E" }, { from: "O", to: "B" }],
    angles: [{ at: "O", from: "A", to: "B", show: "mark" }],
  });
  assert.deepEqual(sides(content).map((side: any) => side.to), ["point-2"]);
});

test("the drawn sides count toward no limit: a figure at the part limit with every angle bare builds", () => {
  const angles = Array.from({ length: FIGURE_LIMITS.other_parts }, (_unused, index) => ({ at: "O", from: `P${index % 11}`, to: `P${(index + 1) % 11}`, show: "mark" as const }));
  const content = written({
    frame: "plain",
    points: [{ name: "O", x: 0, y: 0 }, ...Array.from({ length: 11 }, (_unused, index) => ({ name: `P${index}`, x: Math.cos(index), y: Math.sin(index) }))],
    angles,
  });
  assert.equal(sides(content).length, 11, "each of the 11 sides once");
});

test("the builder names the segments whose two ends stay at one place", () => {
  const built = build({
    frame: "plain",
    numbers: [{ name: "n1", initial: 40, min: 30, max: 140 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "P", x: -4, y: 0 }, { name: "B", from: "O", distance: 4, angle: "n1" },
      { name: "D", from: "O", distance: 4, angle: 180 }, { name: "E", from: "O", distance: 4, angle: "180+n1-n1" }, { name: "F", x: "n1/10", y: 0 }],
    segments: [{ from: "P", to: "B" }, { from: "P", to: "D" }, { from: "D", to: "E" }, { from: "O", to: "F" }],
  });
  assert.deepEqual(built.coincident_segments, [1, 2], "PD and DE stay at one place; PB and OF do not");
});

// Codex review of #142, round 1.
test("a point's direction with no one-point line is refused also where the point needs no line", () => {
  assert.throws(() => build({ frame: "plain", points: [{ name: "O", x: 0, y: 0 }, { name: "P", from: "O", distance: 2, angle: 0, line_angle: 90 } as any] }),
    /points\[1\]\.line_angle: a line's direction goes with one point on the line/u);
});

test("a place with no value at a sampled moment builds as before: the checks read it as no place", () => {
  const built = build({
    frame: "grid", x: { min: -1, max: 8 }, y: { min: -1, max: 8 },
    numbers: [{ name: "n1", initial: 1, min: 0, max: 2 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "W", x: 0, y: 6 }, { name: "A", x: 3, y: 0 }, { name: "P", from: "A", distance: "5/(2-n1)", on_line: ["O", "W"] }],
    segments: [{ from: "O", to: "P" }],
    angles: [{ at: "O", from: "A", to: "P", show: "mark" }],
  } as Figure);
  assert.deepEqual(built.coincident_segments, []);
});

test("a side is covered only by ink at the vertex itself, not by a part starting past it", () => {
  const content = written({
    frame: "plain",
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 4, y: 0 }, { name: "B", x: 0, y: 4 }, { name: "S", x: 1, y: 0 }, { name: "T", x: 2000001, y: 0 }],
    segments: [{ from: "S", to: "T" }, { from: "O", to: "B" }],
    angles: [{ at: "O", from: "A", to: "B", show: "mark" }],
  });
  assert.deepEqual(sides(content).map((side: any) => side.to), ["point-2"]);
});

test("a side covered at one vertex is still checked at the other", () => {
  const content = written({
    frame: "plain",
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 4, y: 0 }, { name: "B", x: 0, y: 4 }, { name: "C", x: 4, y: 4 }, { name: "S", x: 1, y: 0 }],
    segments: [{ from: "O", to: "S" }, { from: "O", to: "B" }, { from: "A", to: "C" }],
    angles: [{ at: "O", from: "A", to: "B", show: "mark" }, { at: "A", from: "O", to: "C", show: "mark" }],
  });
  assert.deepEqual(sides(content).map((side: any) => [side.from, side.to]), [["point-2", "point-1"]], "AO at A: OS covers only O's side");
});

test("a part shown at a later step is no side until then; a shared side shows with the earlier angle in either order", () => {
  const gated = written({
    frame: "plain",
    numbers: [{ name: "n1", initial: 0, min: 0, max: 3 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 4, y: 0 }, { name: "B", x: 0, y: 4 }],
    segments: [{ from: "O", to: "A", appears: { number: "n1", from: 1 } }, { from: "O", to: "B" }],
    angles: [{ at: "O", from: "A", to: "B", show: "mark" }],
  });
  assert.deepEqual(sides(gated).map((side: any) => side.to), ["point-2"]);
  const shared = (first: number, second: number) => sides(written({
    frame: "plain",
    numbers: [{ name: "n1", initial: 0, min: 0, max: 3 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 4, y: 0 }, { name: "B", x: 0, y: 4 }, { name: "C", x: -4, y: 0 }],
    segments: [{ from: "O", to: "B" }, { from: "O", to: "C" }],
    angles: [{ at: "O", from: "A", to: "B", show: "mark", appears: { number: "n1", from: first } }, { at: "O", from: "A", to: "C", show: "mark", appears: { number: "n1", from: second } }],
  })).map((side: any) => side.appears_from.value);
  assert.deepEqual(shared(2, 1), [1], "the later-listed angle shows first: its side is drawn with it, and serves both");
  assert.deepEqual(shared(1, 2), [1], "the earlier angle's side serves both");
});

test("a side whose gates are on two numbers is not drawn", () => {
  const content = written({
    frame: "plain",
    numbers: [{ name: "n1", initial: 0, min: 0, max: 2 }, { name: "n2", initial: 0, min: 0, max: 2 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 4, y: 0, appears: { number: "n2", from: 1 } }, { name: "B", x: 0, y: 4 }],
    angles: [{ at: "O", from: "A", to: "B", show: "mark", appears: { number: "n1", from: 1 } }],
  });
  assert.deepEqual(sides(content).map((side: any) => side.to), ["point-3"]);
});

test("the checks read the sweeps between the ends: a part with length there is no coincident one, a side bare there is drawn", () => {
  const built = build({
    frame: "plain",
    numbers: [{ name: "n1", initial: 1, min: 0, max: 4 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "B", x: 0, y: 4 }, { name: "C", x: 6, y: 0 }, { name: "D", x: 4, y: 0 }, { name: "A", x: 4, y: "n1*(n1-1)*(n1-4)" }],
    segments: [{ from: "O", to: "C" }, { from: "O", to: "B" }, { from: "D", to: "A" }],
    angles: [{ at: "O", from: "A", to: "B", show: "mark" }],
  });
  assert.deepEqual(built.coincident_segments, []);
  assert.deepEqual(sides((built.actions[0] as any).content).map((side: any) => side.to), ["point-5"]);
});

test("two ends at one place or not, whichever is written first", () => {
  const ends = (first: string, second: string) => build({
    frame: "plain", points: [{ name: "A", x: 999999999, y: 0 }, { name: "B", x: 1000000000, y: 0 }], segments: [{ from: first, to: second }],
  }).coincident_segments;
  assert.deepEqual(ends("A", "B"), []);
  assert.deepEqual(ends("B", "A"), []);
});

// Codex review of #142, round 2.
test("a ray from the vertex pointing away from the point does not cover that side, however short", () => {
  const content = written({
    frame: "plain",
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 4, y: 0 }, { name: "B", x: 0, y: 4 }, { name: "S", x: -0.001, y: 0 }],
    segments: [{ from: "O", to: "S", kind: "ray" }, { from: "O", to: "B" }],
    angles: [{ at: "O", from: "A", to: "B", show: "mark" }],
  });
  assert.deepEqual(sides(content).map((side: any) => side.to), ["point-2"]);
});

test("a gate that holds over its number's whole range is no gate: the side is drawn with the angle", () => {
  const content = written({
    frame: "plain",
    numbers: [{ name: "n1", initial: 0, min: 0, max: 3 }, { name: "n2", initial: 1, min: 1, max: 2 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 4, y: 0, appears: { number: "n2", from: 1 } }, { name: "B", x: 0, y: 4 }],
    angles: [{ at: "O", from: "A", to: "B", show: "mark", appears: { number: "n1", from: 1 } }],
  });
  assert.deepEqual(sides(content).map((side: any) => [side.to, side.appears_from?.value]), [["point-2", 1], ["point-3", 1]]);
});

test("a side is checked only where its angle shows", () => {
  const content = written({
    frame: "plain",
    numbers: [{ name: "n1", initial: 0, min: 0, max: 2 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 4, y: 0 }, { name: "B", x: 0, y: 4 }, { name: "C", x: 4, y: "n1*(abs(n1-1)-(n1-1))" }],
    segments: [{ from: "O", to: "C", dashed: true }, { from: "O", to: "B" }],
    angles: [{ at: "O", from: "A", to: "B", show: "mark", appears: { number: "n1", from: 1 } }],
  });
  assert.deepEqual(sides(content), []);
});

test("a shared side is drawn once with the earlier gate, whichever angle is listed first", () => {
  const shared = (first: number, second: number) => sides(written({
    frame: "plain",
    numbers: [{ name: "n1", initial: 0, min: 0, max: 3 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 4, y: 0 }, { name: "B", x: 0, y: 4 }, { name: "C", x: 0, y: -4 }],
    segments: [{ from: "O", to: "B" }, { from: "O", to: "C" }],
    angles: [{ at: "O", from: "A", to: "B", show: "mark", appears: { number: "n1", from: first } }, { at: "O", from: "A", to: "C", show: "mark", appears: { number: "n1", from: second } }],
  })).map((side: any) => side.appears_from.value);
  assert.deepEqual(shared(2, 1), [1]);
  assert.deepEqual(shared(1, 2), [1]);
});

test("a fixed figure with four numbers builds quickly; overflowing ends are apart", () => {
  const points = Array.from({ length: 12 }, (_unused, i) => ({ name: `P${i}`, x: (i % 4) - 1, y: Math.floor(i / 4) }));
  const figure = {
    frame: "grid", x: { min: -2, max: 4 }, y: { min: -1, max: 4 },
    numbers: ["n1", "n2", "n3", "n4"].map((name) => ({ name, initial: 1, min: 0, max: 4 })),
    points,
    segments: [...points.map((_point, i) => ({ from: `P${i}`, to: `P${(i + 1) % 12}` })), { from: "P0", to: "P2" }, { from: "P1", to: "P3" }, { from: "P2", to: "P4" }, { from: "P3", to: "P5" }],
  } as Figure;
  build(figure);
  const started = performance.now();
  for (let k = 0; k < 5; k += 1) build(figure);
  assert.ok((performance.now() - started) / 5 < 50, `${((performance.now() - started) / 5).toFixed(1)} ms a build`);
  const far = build({ frame: "grid", x: { min: 0, max: 1.4e308 }, y: { min: 0, max: 1.4e308 }, points: [{ name: "A", x: 0, y: 0 }, { name: "B", x: 1.3e308, y: 1.3e308 }], segments: [{ from: "A", to: "B" }] } as Figure);
  assert.deepEqual(far.coincident_segments, []);
});

// After the Codex reviews of #142 (owner, 2026-12-02): FIG-08's D, written where P is, sat its label on P's.
test("the builder names the points at an earlier point's place, with that point", () => {
  const built = build({
    frame: "plain",
    numbers: [{ name: "n1", initial: 40, min: 30, max: 140 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "P", x: -4, y: 0 }, { name: "B", from: "O", distance: 4, angle: "n1" },
      { name: "D", from: "O", distance: 4, angle: 180 }, { name: "E", x: "n1/10-4", y: 0 }, { name: "F", from: "O", distance: 4, angle: "n1+360" }],
  });
  assert.deepEqual(built.coincident_points, [{ point: 3, with: 1 }, { point: 5, with: 2 }], "D stays on P and F on B; E only meets P nowhere");
});

test("a point is not named at an earlier point that is hidden, or not shown whenever it is (review of #143)", () => {
  const numbers = [{ name: "n1", initial: 1, min: 1, max: 3 }];
  const at = (points: unknown[]) => build({ frame: "plain", numbers, points } as never).coincident_points;
  assert.deepEqual(at([{ name: "A", x: 0, y: 0, hidden: true }, { name: "B", x: 0, y: 0 }]), [], "A hidden: B is the only one drawn there");
  assert.deepEqual(at([{ name: "A", x: 0, y: 0, appears: { number: "n1", from: 2 } }, { name: "B", x: 0, y: 0 }]), [], "A appears later than B");
  assert.deepEqual(at([{ name: "A", x: 0, y: 0 }, { name: "B", x: 0, y: 0, appears: { number: "n1", from: 2 } }]), [{ point: 1, with: 0 }], "A is there whenever B is");
  assert.deepEqual(at([{ name: "A", x: 0, y: 0 }, { name: "B", x: 0, y: 0, hidden: true }]), [], "a hidden point is never named");
});

// Review of #143, round 2.
test("a later threshold, an earlier point without a place, or a frame a billionth wide: the point is not named", () => {
  const at = (input: unknown) => build(input as never).coincident_points;
  const n1 = (initial: number, min: number, max: number) => [{ name: "n1", initial, min, max }];
  assert.deepEqual(at({ frame: "plain", numbers: n1(0, 0, 1), points: [{ name: "A", x: 0, y: 0, appears: { number: "n1", from: 0.51 } }, { name: "B", x: 0, y: 0, appears: { number: "n1", from: 0.501 } }] }), [],
    "A appears later than B: between the two, B is alone");
  assert.deepEqual(at({ frame: "plain", numbers: n1(0, 0, 1), points: [{ name: "A", x: 0, y: 0, appears: { number: "n1", from: 0.5 } }, { name: "B", x: 0, y: 0, appears: { number: "n1", from: 0.6 } }] }), [{ point: 1, with: 0 }]);
  assert.deepEqual(at({ frame: "plain", numbers: n1(1, 0, 2), points: [{ name: "O", x: 0, y: 0, hidden: true }, { name: "H", x: 1, y: 0, hidden: true }, { name: "V", x: 1, y: "n1", hidden: true },
    { name: "A", crossing: { lines: [["O", "H"], ["O", "V"]] } }, { name: "B", x: 0, y: 0 }] }), [], "where the lines are one, A has no place and B is alone");
  const tiny = build({ frame: "grid", x: { min: -1e-9, max: 1e-9 }, y: { min: -1e-9, max: 1e-9 }, points: [{ name: "A", x: 0, y: 0 }, { name: "B", x: 8e-10, y: 0 }], segments: [{ from: "A", to: "B" }] } as never);
  assert.deepEqual([tiny.coincident_points, tiny.coincident_segments], [[], []], "apart on a frame that small");
});

test("places the board draws as one are one place; huge coordinates are compared without overflow (review of #143)", () => {
  const at = (points: unknown[], extra = {}) => build({ frame: "plain", points, ...extra } as never).coincident_points;
  assert.deepEqual(at([{ name: "A", x: -4.9e-13, y: -4.9e-13 }, { name: "B", x: 4.9e-13, y: 4.9e-13 }, { name: "C", x: 1, y: 0 }]), [{ point: 1, with: 0 }]);
  assert.deepEqual(at([{ name: "A", x: 1.3e308, y: 1.4e308 }, { name: "B", x: 1.4e308, y: 1.4e308 }]), []);
});
