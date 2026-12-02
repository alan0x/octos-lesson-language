// Decision 0030 amendment 2 (owner, 2026-12-02, after paid run 2): a crossing and an arc through points follow the parts
// a lesson number moves. The player computes them from the figure as it stands; the builder writes them as constructions
// only when something they read moves, so a fixed construction is the plain numbers it always was.
import test from "node:test";
import assert from "node:assert/strict";
import {
  assertAuthoringSchema, assertExecutionSupported, deriveExecutionRequirements, normalizeAuthoringLesson, reduceCanonicalEvents,
  setLessonVariables, validateAuthoringLesson, type AuthoringLesson, type SemanticBoardState,
} from "../../core/src/index.js";
import { buildFigure, type FigureInput } from "../src/index.js";
import { evaluateGeometryConstructions, geometryCirclesCrossing, geometryLinesCrossing } from "../../core/src/geometry-constructions.js";
import { evaluateContentBindings } from "../../core/src/index.js";
import { figurePlace } from "./figure-examples.js";

const host = { lessonId: "constructions", boardId: "b", baseRevision: 0, regionIntent: "new_topic" as const };
type Figure = Omit<FigureInput, "as" | "role" | "place">;
const build = (figure: Figure) => buildFigure({ as: "f", role: "main_visual", place: figurePlace, ...figure });
const written = (figure: Figure) => (build(figure).actions[0] as any).content as Record<string, any>;

function lesson(figure: Figure, variable: { initial: number; min: number; max: number }): AuthoringLesson {
  return {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Constructions", goals: ["g"],
      variables: [{ as: "n1", ...variable, label: "n1", control: { kind: "slider", step: 1 } }] },
    steps: [{ key: "s1", purpose: "the figure", beats: [{ key: "b1", say: "Here is the figure.", actions: build(figure).actions }] }],
    close: { summary: "Done.", focus: ["f"] },
  } as unknown as AuthoringLesson;
}

/** The lesson's board, played: its figure's points and arcs by label (points) and order (arcs). */
function played(figure: Figure, variable: { initial: number; min: number; max: number }) {
  const document = lesson(figure, variable);
  assertAuthoringSchema(document);
  validateAuthoringLesson(document);
  const events = normalizeAuthoringLesson(document, host);
  let board: SemanticBoardState = reduceCanonicalEvents(events);
  const content = () => (Object.values(board.nodes).find((node: any) => node.kind === "geometry") as any).content;
  return {
    events,
    set(value: number) { board = setLessonVariables(board, { n1: value }); },
    point(label: string) { return content().points.find((point: any) => point.label === label); },
    arc(index: number) { return content().arcs[index]; },
  };
}

const close = (actual: number, expected: number, what: string) => assert.ok(Math.abs(actual - expected) < 1e-9, `${what}: ${actual}, expected ${expected}`);
const degrees = (from: { x: number; y: number }, at: { x: number; y: number }, to: { x: number; y: number }) => {
  const turn = Math.atan2(to.y - at.y, to.x - at.x) - Math.atan2(from.y - at.y, from.x - at.x);
  return ((turn * 180 / Math.PI) % 360 + 360) % 360;
};

// FIG-05 of paid run 2: a line turning about M crosses two parallels; the angles it makes with them stay equal.
const parallels: Figure = {
  frame: "plain",
  numbers: [{ name: "n1", initial: 50, min: 0, max: 150 }],
  points: [
    { name: "A", x: -4, y: 1 }, { name: "B", x: 4, y: 1 }, { name: "C", x: -4, y: -1 }, { name: "D", x: 4, y: -1 },
    { name: "M", x: 0, y: 0, hidden: true }, { name: "T", from: "M", distance: 3, angle: "n1", hidden: true },
    { name: "P", crossing: { lines: [["A", "B"], ["M", "T"]] } },
    { name: "Q", crossing: { lines: [["C", "D"], ["M", "T"]] } },
  ],
  segments: [{ from: "A", to: "B", kind: "line" }, { from: "C", to: "D", kind: "line" }, { from: "P", to: "Q", kind: "line" }],
  angles: [{ at: "P", from: "B", to: "M", show: "size" }, { at: "Q", from: "D", to: "M", show: "size" }],
};

test("FIG-05's turning line: the crossings move with the slider, and the angles they make stay equal", () => {
  const content = written(parallels);
  const p = content.points.find((point: any) => point.label === "P");
  assert.deepEqual(p.crossing, { lines: ["point-1", "point-2", "point-5", "point-6"] });
  close(p.x, 1 / Math.tan(50 * Math.PI / 180), "P starts on the line at 50°");
  assert.equal(p.y, 1);
  // Its place is the player's: no binding reads it.
  assert.equal((content.bindings ?? []).some((binding: any) => binding.target.startsWith("point-7.")), false);
  const lessonPlay = played(parallels, { initial: 50, min: 0, max: 150 });
  assert.ok(deriveExecutionRequirements(lessonPlay.events).requiredCapabilities.includes("geometry:constructions"));
  assert.equal(deriveExecutionRequirements(lessonPlay.events).minimumPlayerVersion, "0.23.0");
  assert.doesNotThrow(() => assertExecutionSupported(lessonPlay.events));
  for (const value of [50, 70, 120]) {
    lessonPlay.set(value);
    const [P, Q] = [lessonPlay.point("P"), lessonPlay.point("Q")];
    close(P.x, 1 / Math.tan(value * Math.PI / 180), `P at ${value}°`);
    close(Q.x, -1 / Math.tan(value * Math.PI / 180), `Q at ${value}°`);
    // The line rises from Q to M at the slider's angle from QD, and falls from P to M at the angle beside it from PB:
    // corresponding and co-interior angles, as the lesson says, whatever the slider.
    const M = { x: 0, y: 0 };
    close(360 - degrees({ x: 4, y: 1 }, P, M), 180 - value, `the angle at P at ${value}°`);
    close(degrees({ x: 4, y: -1 }, Q, M), value, `the angle at Q at ${value}°`);
  }
  // Turned flat, the line is parallel to both: the crossings have no place and are hidden, then come back.
  lessonPlay.set(0);
  assert.equal(lessonPlay.point("P").binding_undefined, true);
  lessonPlay.set(90);
  assert.equal(lessonPlay.point("P").binding_undefined, undefined);
  close(lessonPlay.point("P").x, 0, "P at 90°");
});

test("a compass with a slider for its opening: the crossing moves, and is hidden while the arcs do not meet", () => {
  const compass: Figure = {
    frame: "plain",
    numbers: [{ name: "n1", initial: 4, min: 2, max: 5 }],
    points: [
      { name: "A", x: -3, y: 0 }, { name: "B", x: 3, y: 0 },
      { name: "C", crossing: { circles: [{ center: "A", radius: "n1" }, { center: "B", radius: "n1" }], side: "left" } },
      { name: "D", crossing: { circles: [{ center: "A", radius: "n1" }, { center: "B", radius: "n1" }], side: "right" } },
    ],
    arcs: [{ center: "A", radius: "n1", from: -60, to: 60 }, { center: "B", radius: "n1", from: 120, to: 240 }],
    segments: [{ from: "C", to: "D", kind: "line", dashed: true }],
  };
  const content = written(compass);
  const c = content.points[2];
  assert.deepEqual(c.crossing, { circles: ["point-1", "point-2"], side: "left" });
  assert.deepEqual([c.first_radius, c.second_radius], [4, 4]);
  assert.ok(content.bindings.some((binding: any) => binding.target === "point-3.first_radius" && binding.expression === "(n1)"));
  const lessonPlay = played(compass, { initial: 4, min: 2, max: 5 });
  close(lessonPlay.point("C").y, Math.sqrt(7), "C at radius 4");
  close(lessonPlay.point("D").y, -Math.sqrt(7), "D at radius 4");
  lessonPlay.set(5);
  close(lessonPlay.point("C").y, 4, "C at radius 5");
  // Less than half of AB: the arcs do not meet; C and D are hidden, and come back.
  lessonPlay.set(2);
  assert.equal(lessonPlay.point("C").binding_undefined, true);
  lessonPlay.set(3);
  close(lessonPlay.point("C").y, 0, "C at radius 3 (the circles touch)");
  assert.equal(lessonPlay.point("C").binding_undefined, undefined);
});

test("FIG-08's arc through a moving point: its radius and ends are the player's, from the points as they move", () => {
  const inscribed: Figure = {
    frame: "plain",
    numbers: [{ name: "n1", initial: 40, min: 10, max: 80 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 4, y: 0 }, { name: "B", from: "O", distance: 4, angle: "2*n1" }],
    circles: [{ center: "O", radius: 4 }],
    arcs: [{ center: "O", through: ["A", "B"] }],
  };
  const content = written(inscribed);
  assert.deepEqual(content.arcs[0].through, ["point-2", "point-3"]);
  assert.equal((content.bindings ?? []).some((binding: any) => binding.target.startsWith("arc-1.")), false);
  close(content.arcs[0].radius, 4, "radius");
  close(content.arcs[0].end_angle, (80 + 12) * Math.PI / 180, "the arc runs 12° past B");
  const lessonPlay = played(inscribed, { initial: 40, min: 10, max: 80 });
  lessonPlay.set(70);
  close(lessonPlay.arc(0).start_angle, -12 * Math.PI / 180, "the arc starts 12° before A");
  close(lessonPlay.arc(0).end_angle, (140 + 12) * Math.PI / 180, "and runs 12° past B, which has moved");
});

test("a construction nothing moves is the plain numbers it always was; one that reads a moving part is refused where it cannot be followed", () => {
  const fixed = written({
    frame: "plain",
    points: [{ name: "A", x: -3, y: 0 }, { name: "B", x: 3, y: 0 },
      { name: "C", crossing: { circles: [{ center: "A", radius: 4 }, { center: "B", radius: 4 }], side: "left" } }],
    arcs: [{ center: "A", through: ["C"] }],
  });
  assert.equal(fixed.points[2].crossing, undefined);
  assert.equal(fixed.arcs[0].through, undefined);
  const turning = { ...parallels };
  // Parallel at the starting value: nowhere to start from.
  assert.throws(() => build({ ...turning, numbers: [{ name: "n1", initial: 0, min: 0, max: 150 }] }), /parallel at the lesson numbers' starting values/u);
  // A point measured from a moving crossing, or its image: no formula can follow it.
  assert.throws(() => build({ ...turning, points: [...turning.points, { name: "R", from: "P", distance: 1, angle: 0 }] }), /'P' is a crossing a lesson number moves/u);
  assert.throws(() => build({ ...turning, points: [...turning.points, { name: "R", image_of: "P", move: { slide: [1, 0] } }] }), /'P' is a crossing a lesson number moves/u);
  // Circles that do not meet at the start.
  assert.throws(() => build({ frame: "plain", numbers: [{ name: "n1", initial: 2, min: 2, max: 5 }],
    points: [{ name: "A", x: -3, y: 0 }, { name: "B", x: 3, y: 0 }, { name: "C", crossing: { circles: [{ center: "A", radius: "n1" }, { center: "B", radius: "n1" }] } }] }),
  /do not meet at the lesson numbers' starting values/u);
});

test("the geometry kind checks a construction as written: points before it, nothing bound that the player computes", () => {
  const document = (mutate: (content: any) => void) => {
    const built = lesson(parallels, { initial: 50, min: 0, max: 150 }) as any;
    mutate(built.steps[0].beats[0].actions[0].content);
    return built as AuthoringLesson;
  };
  // An OLL error names its field in its path and its reason in its message.
  const refused = (mutate: (content: any) => void, pattern: RegExp) => assert.throws(() => validateAuthoringLesson(document(mutate)),
    (error: { path?: string; message: string }) => pattern.test(`${error.path ?? ""} ${error.message}`));
  // A crossing reads points written before it.
  refused((content) => { content.points[6].crossing.lines[3] = "point-8"; }, /written before it/u);
  // Its place is never bound.
  refused((content) => { content.bindings.push({ target: "point-7.x", expression: "n1" }); }, /never bound/u);
  // Radii belong to a crossing of circles.
  refused((content) => { content.points[0].first_radius = 2; }, /belongs to a crossing of circles/u);
  refused((content) => { content.points[6].crossing = { circles: ["point-1", "point-2"], side: "left" }; }, /first_radius/u);
  refused((content) => { content.points[6].crossing = { circles: ["point-1", "point-2"] }; content.points[6].first_radius = 1; content.points[6].second_radius = 1; }, /left or right/u);
  // An arc through points has its radius and ends computed.
  refused((content) => {
    content.arcs = [{ as: "arc-1", center: "point-5", radius: 1, start_angle: 0, end_angle: 1, through: ["point-7"] }];
    content.bindings.push({ target: "arc-1.radius", expression: "n1/10" });
  }, /never bound/u);
  refused((content) => { content.arcs = [{ as: "arc-1", center: "point-5", radius: 1, start_angle: 0, end_angle: 1, through: ["point-5"] }]; }, /not its center/u);
  // Review of #140: a crossing is not dragged, and its radius is not written as its label.
  refused((content) => { content.points[6].interaction = { kind: "angle_control", variable: "n1", center: "point-5" }; }, /not dragged/u);
  refused((content) => {
    content.points[6].crossing = { circles: ["point-1", "point-2"], side: "left" }; content.points[6].first_radius = 5; content.points[6].second_radius = 5;
    content.bindings.push({ target: "point-7.first_radius", expression: "n1/10", label: { precision: 1 } });
  }, /not written as its label/u);
  // Round 2: no drag turns about a crossing; a binding that is not an object is refused as OLL's own error, not a crash.
  refused((content) => { content.points[5].interaction = { kind: "angle_control", variable: "n1", center: "point-7" }; }, /not turn about a crossing/u);
  assert.throws(() => validateAuthoringLesson(document((content) => { content.bindings.unshift(null); })),
    (error: { code?: string }) => typeof error.code === "string" && error.code.startsWith("OLL_"));
  // Codex: a target that is not text is refused as OLL's own error too.
  assert.throws(() => validateAuthoringLesson(document((content) => { content.bindings.unshift({ target: { toString: null }, expression: "1" }); })),
    (error: { code?: string }) => typeof error.code === "string" && error.code.startsWith("OLL_"));
  // Codex: the authoring schema refuses a crossing of nothing.
  assert.throws(() => assertAuthoringSchema(document((content) => { content.points[6].crossing = {}; })));
  // Confirmation: nor a crossing of lines with a side, or of lines and circles.
  assert.throws(() => assertAuthoringSchema(document((content) => { content.points[6].crossing = { lines: ["point-1", "point-2", "point-3", "point-4"], side: "left" }; })));
  assert.throws(() => assertAuthoringSchema(document((content) => { content.points[6].crossing = { lines: ["point-1", "point-2", "point-3", "point-4"], circles: ["point-1", "point-2"], side: "left" }; })));
});

test("review of #140: a plain frame holds a crossing wherever its lines meet at 15° or more, not where they turn nearly parallel", () => {
  const axes = written(parallels).axes;
  // The parallels run from −4 to 4. Turned to 3.125° (the frame's samples step 150/48) P would be at x = 18.3, which
  // fitted a frame of ±23.8. From 15° on P and Q stay within x = ±cot 15° = ±3.73, inside the parallels: the frame is
  // the parallels and T (y from −1 to 3), a span of 8, with its 15% room.
  close(axes.x.max, 4 + 8 * .15, "the frame's right side");
  close(axes.x.min, -4 - 8 * .15, "the frame's left side");
  // Round 2: a crossing of lines that never turn near parallel is held at every value, however far it goes: the
  // orthocentre-like H, where a vertical through C meets the line from A through E, reaches y = −10.67 at both ends.
  const orthocentre = written({
    frame: "plain", numbers: [{ name: "n1", initial: 2, min: -4, max: 8 }],
    points: [
      { name: "A", x: 0, y: 0 }, { name: "B", x: 4, y: 0 }, { name: "C", x: "n1", y: 3 }, { name: "D", x: "n1", y: 0 },
      { name: "E", x: 0.3, y: "(4-n1)/10" }, { name: "H", crossing: { lines: [["C", "D"], ["A", "E"]] } },
    ],
    segments: [{ from: "A", to: "B" }, { from: "C", to: "D" }],
  }).axes;
  assert.ok(orthocentre.y.min < -10.67, `H is held at both ends of n1: ${JSON.stringify(orthocentre)}`);
  // A crossing that stays near the rest is held at every value: a compass whose opening is a slider, without its arcs.
  const compass = written({
    frame: "plain", numbers: [{ name: "n1", initial: 4, min: 3, max: 6 }],
    points: [{ name: "A", x: -3, y: 0 }, { name: "B", x: 3, y: 0 }, { name: "C", crossing: { circles: [{ center: "A", radius: "n1" }, { center: "B", radius: "n1" }], side: "left" } }],
    segments: [{ from: "A", to: "C" }, { from: "B", to: "C" }],
  }).axes;
  // C rises to (0, √27) = (0, 5.196) at an opening of 6: the span is 6, and the frame holds C with its 15% room.
  close(compass.y.max, Math.sqrt(27) + 6 * .15, "the frame's top holds C at the widest opening");
});

test("a later section adds the moving crossings by a revision (amendment 1): they follow the slider as written ones do", () => {
  const first: Figure = { ...parallels, points: parallels.points.slice(0, 6), segments: parallels.segments!.slice(0, 2), angles: [] };
  const document = {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Constructions", goals: ["g"],
      variables: [{ as: "n1", initial: 50, min: 0, max: 150, label: "n1", control: { kind: "slider", step: 1 } }] },
    steps: [
      { key: "s1", purpose: "the parallels", beats: [{ key: "b1", say: "Two parallels.", actions: build(first).actions }] },
      { key: "s2", purpose: "the crossings", beats: [{ key: "b2", say: "The line crosses both.", actions: [{ do: "revise", target: "f", content: written(parallels), reason: "add the crossings" }] }] },
    ],
    close: { summary: "Done.", focus: ["f"] },
  } as unknown as AuthoringLesson;
  assertAuthoringSchema(document);
  validateAuthoringLesson(document);
  const events = normalizeAuthoringLesson(document, host);
  assert.ok(deriveExecutionRequirements(events).requiredCapabilities.includes("geometry:constructions"));
  let board = setLessonVariables(reduceCanonicalEvents(events), { n1: 120 });
  const p = (Object.values(board.nodes).find((node: any) => node.kind === "geometry") as any).content.points.find((point: any) => point.label === "P");
  assert.ok(p.crossing.lines.every((id: string) => id.includes(":fragment:point-")), JSON.stringify(p.crossing));
  close(p.x, 1 / Math.tan(120 * Math.PI / 180), "P after the revision, at 120°");
  board = setLessonVariables(board, { n1: 0 });
  assert.equal((Object.values(board.nodes).find((node: any) => node.kind === "geometry") as any).content.points.find((point: any) => point.label === "P").binding_undefined, true);
});

test("review of Coach #230: an arc through two points is refused where a lesson number takes them half a circle apart", () => {
  const arc = (max: number): Figure => ({
    frame: "plain", numbers: [{ name: "n1", initial: 60, min: 10, max }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 4, y: 0 }, { name: "B", from: "O", distance: 4, angle: "2*n1" }],
    arcs: [{ center: "O", through: ["A", "B"] }],
  });
  // B at 2·n1 passes 180° from A at n1 = 90: the short way from A to B would turn from above O to below it.
  assert.throws(() => build(arc(170)), /arcs\[0\]\.through: the two points pass half a circle apart as n1 moves/u);
  // Up to 2·89 = 178° they stay on one side: the arc follows B the whole way.
  assert.doesNotThrow(() => build(arc(89)));
  // A circle through a crossing says why it is refused.
  assert.throws(() => build({
    frame: "plain", numbers: [{ name: "n1", initial: 4, min: 3.5, max: 6 }],
    points: [{ name: "A", x: -3, y: 0 }, { name: "B", x: 3, y: 0 }, { name: "C", crossing: { circles: [{ center: "A", radius: "n1" }, { center: "B", radius: "n1" }], side: "left" } }],
    circles: [{ center: "A", through: "C" }],
  }), /not a crossing/u);
});

test("Codex review of #140: arcs checked over the numbers together; a radius with no value hides; the frame reaches the 15° boundary; tolerances", () => {
  // B leaves the arc's circle between the number's ends (at n1 = 1 it is at (0, 2), the arc's radius is 1).
  assert.throws(() => build({
    frame: "plain", numbers: [{ name: "n1", initial: 0, min: 0, max: 2 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 1, y: 0 }, { name: "B", x: 0, y: "1+n1*(2-n1)" }],
    arcs: [{ center: "O", through: ["A", "B"] }],
  }), /not the same distance from the center/u);
  // B passes half a circle from A only with both sliders at 1.
  assert.throws(() => build({
    frame: "plain", numbers: [{ name: "n1", initial: 0, min: 0, max: 2 }, { name: "n2", initial: 0, min: 0, max: 2 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 4, y: 0 }, { name: "B", from: "O", distance: 4, angle: "170+20*n1*(2-n1)*n2*(2-n2)" }],
    arcs: [{ center: "O", through: ["A", "B"] }],
  }), /pass half a circle apart/u);

  // A radius with no value at n1 = 1 hides the crossing there, and the slider's move does not fail.
  const compass = played({
    frame: "plain", numbers: [{ name: "n1", initial: 0, min: 0, max: 5 }],
    points: [{ name: "A", x: 0, y: 0 }, { name: "B", x: 1, y: 0 }, { name: "C", crossing: { circles: [{ center: "A", radius: "5/abs(n1-1)" }, { center: "B", radius: "5/abs(n1-1)" }], side: "left" } }],
  }, { initial: 0, min: 0, max: 5 });
  compass.set(1);
  assert.equal(compass.point("C").binding_undefined, true);
  compass.set(2);
  assert.equal(compass.point("C").binding_undefined, undefined);
  close(compass.point("C").x, 0.5, "C at n1 = 2");

  // Lines meeting at 15° or more only for a moment of a 0..48 slider: the frame holds the crossing at the boundary, x = cot 15°.
  const axes = written({
    frame: "plain", numbers: [{ name: "n1", initial: 1, min: 0, max: 48 }],
    points: [{ name: "A", x: 0, y: 1 }, { name: "B", x: 1, y: 1 }, { name: "O", x: 0, y: 0 }, { name: "T", x: 0.01, y: "0.01*n1" },
      { name: "H", crossing: { lines: [["A", "B"], ["O", "T"]] } }],
  }).axes;
  assert.ok(axes.x.max > 1 / Math.tan(15 * Math.PI / 180), `the frame holds H at the 15° boundary: ${JSON.stringify(axes)}`);
  // Confirmation: and what is drawn about it there, a circle of radius 2 about H.
  const about = written({
    frame: "plain", numbers: [{ name: "n1", initial: 1, min: 0, max: 48 }],
    points: [{ name: "A", x: 0, y: 1 }, { name: "B", x: 1, y: 1 }, { name: "O", x: 0, y: 0 }, { name: "T", x: 0.01, y: "0.01*n1" },
      { name: "H", crossing: { lines: [["A", "B"], ["O", "T"]] } }],
    circles: [{ center: "H", radius: 2 }],
  }).axes;
  assert.ok(about.x.max > 1 / Math.tan(15 * Math.PI / 180) + 2, `the frame holds the circle about H: ${JSON.stringify(about)}`);
  // Confirmation: a line turned parallel to one whose numbers were written to ten digits does not meet it far off the board.
  assert.equal(geometryLinesCrossing([[3, 0], [4, 1.732050808], [0, 0], [2 * Math.cos(Math.PI / 3), 2 * Math.sin(Math.PI / 3)]]), undefined);
  // Confirmation: a radius formula that cannot be read fails as any binding's does; one with no value hides.
  const content = { points: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 1, y: 0 },
    { id: "c", x: 0.5, y: 1, crossing: { circles: ["a", "b"], side: "left" }, first_radius: 2, second_radius: 2 }],
  bindings: [{ target: "c.first_radius", expression: "n9" }] };
  assert.throws(() => evaluateContentBindings(content as any, { n1: 1 }), (error: { code?: string }) => error.code === "OLL_BINDING_EVALUATION_FAILED");
  content.bindings[0]!.expression = "1/(n1-1)";
  assert.equal((evaluateContentBindings(content as any, { n1: 1 }).points as any)[2].binding_undefined, true);

  // A plot point's crossing (an axis label) is not a construction: it keeps its place.
  const plot = { points: [{ id: "p", x: 1, y: 1, crossing: { label: "axis" } }] };
  evaluateGeometryConstructions(plot);
  assert.deepEqual(plot.points[0], { id: "p", x: 1, y: 1, crossing: { label: "axis" } });
  // Tiny circles five times their radii apart do not meet; fixed lines meeting at 1e-10 still meet where the builder meets
  // them (to 1e-12), as before amendment 2.
  assert.equal(geometryCirclesCrossing([[0, 0], [0.00001, 0]], [0.000001, 0.000001], "left"), undefined);
  const met = geometryLinesCrossing([[0, 0], [100, 0], [0, -1e-8], [100, 1e-8]], 1e-12)!;
  close(met[0], 50, "the nearly parallel lines' crossing");
});
