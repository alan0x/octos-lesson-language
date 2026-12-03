// Decision 0030 amendment 3, step B (owner, 2026-12-02, after paid run 3): a point given from another says where it lies
// (on a line or on a circle the figure draws) and keeps one of its distance or its angle; the builder places it where the
// two meet, and the player follows it as the sliders move. One construction is new to the player: where a line meets a
// circle. Paid run 3's ladder (FIG-03) kept its foot on a slider and stretched; its inscribed angle (FIG-08) disagreed
// with its slider. Here both hold by construction.
import test from "node:test";
import assert from "node:assert/strict";
import {
  assertAuthoringSchema, assertExecutionSupported, deriveExecutionRequirements, normalizeAuthoringLesson, reduceCanonicalEvents,
  setLessonVariables, validateAuthoringLesson, type AuthoringLesson, type SemanticBoardState,
} from "../../core/src/index.js";
import { buildFigure, type FigureInput } from "../src/index.js";
import { geometryLineCircleCrossing } from "../../core/src/geometry-constructions.js";
import { figurePlace } from "./figure-examples.js";

const host = { lessonId: "relations", boardId: "b", baseRevision: 0, regionIntent: "new_topic" as const };
type Figure = Omit<FigureInput, "as" | "role" | "place">;
const build = (figure: Figure) => buildFigure({ as: "f", role: "main_visual", place: figurePlace, ...figure });
const written = (figure: Figure) => (build(figure).actions[0] as any).content as Record<string, any>;

function lesson(figure: Figure, variable: { initial: number; min: number; max: number }): AuthoringLesson {
  return {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Relations", goals: ["g"],
      variables: [{ as: "n1", ...variable, label: "n1", control: { kind: "slider", step: 1 } }] },
    steps: [{ key: "s1", purpose: "the figure", beats: [{ key: "b1", say: "Here is the figure.", actions: build(figure).actions }] }],
    close: { summary: "Done.", focus: ["f"] },
  } as unknown as AuthoringLesson;
}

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
  };
}

const close = (actual: number, expected: number, what: string) => assert.ok(Math.abs(actual - expected) < 1e-9, `${what}: ${actual}, expected ${expected}`);
/** The smaller angle at `at` between the rays to `from` and `to`, in degrees: what the player's angle mark shows. */
const shown = (from: { x: number; y: number }, at: { x: number; y: number }, to: { x: number; y: number }) => {
  let turn = Math.atan2(to.y - at.y, to.x - at.x) - Math.atan2(from.y - at.y, from.x - at.x);
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn <= -Math.PI) turn += 2 * Math.PI;
  return Math.abs(turn) * 180 / Math.PI;
};

// Run 1's FIG-03: a 5 m ladder against a wall; its foot slides along the ground on the slider, its top stays on the wall.
const ladder = (foot: string | number, length: string | number): Figure => ({
  frame: "plain",
  numbers: [{ name: "n1", initial: typeof foot === "string" ? 3 : 5, min: typeof foot === "string" ? 1 : 3.5, max: typeof foot === "string" ? 4.5 : 6 }],
  points: [
    { name: "O", x: 0, y: 0 }, { name: "W", x: 0, y: 6, hidden: true }, { name: "A", x: foot, y: 0 },
    { name: "B", from: "A", distance: length, on_line: ["O", "W"] },
  ],
  segments: [{ from: "O", to: "W" }, { from: "A", to: "B", show_length: true }, { from: "O", to: "A" }],
});

test("the ladder: its top is where the wall meets the circle of its length about its foot, so it keeps its length", () => {
  const content = written(ladder("n1", 5));
  const b = content.points.find((point: any) => point.label === "B");
  assert.deepEqual(b.crossing, { line: ["point-1", "point-2"], circle: "point-3", side: "forward" });
  assert.equal(b.first_radius, 5);
  close(b.x, 0, "B starts on the wall");
  close(b.y, 4, "B starts at 4 (3, 4, 5)");
  const lessonPlay = played(ladder("n1", 5), { initial: 3, min: 1, max: 4.5 });
  const requirements = deriveExecutionRequirements(lessonPlay.events);
  assert.ok(requirements.requiredCapabilities.includes("geometry:line-circle-crossing"));
  assert.equal(requirements.minimumPlayerVersion, "0.24.0");
  assert.doesNotThrow(() => assertExecutionSupported(lessonPlay.events));
  for (const foot of [1, 2.5, 4.5]) {
    lessonPlay.set(foot);
    const [A, B] = [lessonPlay.point("A"), lessonPlay.point("B")];
    close(A.x, foot, `the foot at ${foot}`);
    close(B.x, 0, `the top on the wall at ${foot}`);
    close(Math.hypot(B.x - A.x, B.y - A.y), 5, `the ladder's length at ${foot}`);
    assert.ok(B.y > 0, "the top is the crossing up the wall, toward W");
  }
});

test("a ladder's length on a slider from 0: the top has no place at 0 and is hidden, and the slider stays", () => {
  const figure = ladder(3, "n1");
  figure.numbers = [{ name: "n1", initial: 5, min: 0, max: 10 }];
  const lessonPlay = played(figure, { initial: 5, min: 0, max: 10 });
  close(lessonPlay.point("B").y, 4, "the top at the start");
  lessonPlay.set(0);
  assert.equal(lessonPlay.point("B").binding_undefined, true, "no place at length 0");
  lessonPlay.set(8);
  close(lessonPlay.point("B").y, Math.sqrt(64 - 9), "back on the wall");
  // At the start it must have a place.
  figure.numbers = [{ name: "n1", initial: 0, min: 0, max: 10 }];
  assert.throws(() => build(figure), /above 0 at the lesson numbers' starting values/u);
});

test("which crossing on the wall does not depend on the order its two points are named: the one between them", () => {
  for (const wall of [["O", "W"], ["W", "O"]] as const) {
    const figure = ladder("n1", 5);
    (figure.points[3] as any).on_line = [...wall];
    const lessonPlay = played(figure, { initial: 3, min: 1, max: 4.5 });
    for (const foot of [1, 3, 4.5]) {
      lessonPlay.set(foot);
      close(lessonPlay.point("B").y, Math.sqrt(25 - foot * foot), `the top above the ground, wall named ${wall.join(", ")}, foot at ${foot}`);
    }
  }
});

test("two crossings mirrored about the middle of the line's points: the one to the right, whatever the naming order", () => {
  for (const ends of [["L", "R"], ["R", "L"]] as const) {
    const figure: Figure = {
      frame: "plain",
      numbers: [{ name: "n1", initial: 3, min: 1, max: 4 }],
      points: [{ name: "L", x: -6, y: 0 }, { name: "R", x: 6, y: 0 }, { name: "C", x: 0, y: "n1" },
        { name: "D", from: "C", distance: 5, on_line: [...ends] }],
      segments: [{ from: "L", to: "R" }, { from: "C", to: "D" }],
    };
    const lessonPlay = played(figure, { initial: 3, min: 1, max: 4 });
    close(lessonPlay.point("D").x, 4, `D to the right, line named ${ends.join(", ")}`);
  }
});

test("an unwritten side is the one where the point has a place at the start: an arm that meets its line only turning clockwise", () => {
  const figure = transversal();
  const p = figure.points[4] as any;
  // Line 2 below line 1: counter-clockwise, the arm points away from it; clockwise, it meets it.
  figure.points[2] = { name: "L", x: -4, y: -2 };
  figure.points[3] = { name: "R", x: 4, y: -2 };
  const lessonPlay = played(figure, { initial: 60, min: 30, max: 150 });
  close(lessonPlay.point("P").y, -2, "P on line 2");
  close(shown({ x: 4, y: 0 }, { x: 0, y: 0 }, lessonPlay.point("P")), 60, "the angle at V");
  // Written left, it is refused with its reason.
  p.side = "left";
  assert.throws(() => build(figure), /meets the line nowhere|behind 'V'/u);
});

test("the ladder's length as the slider (run 1's twelfth lost slider): the radius is bound, and the top hides where it cannot reach", () => {
  const content = written(ladder(3, "n1"));
  assert.deepEqual(content.bindings, [{ target: "point-4.first_radius", expression: "(n1)" }]);
  const lessonPlay = played(ladder(3, "n1"), { initial: 5, min: 2, max: 6 });
  for (const length of [3.5, 5, 6]) {
    lessonPlay.set(length);
    const B = lessonPlay.point("B");
    assert.equal(B.binding_undefined, undefined);
    close(Math.hypot(B.x - 3, B.y), length, `the ladder is ${length}`);
  }
  // Shorter than the foot is from the wall, the ladder cannot reach it: the top has no place and is hidden.
  lessonPlay.set(2);
  assert.equal(lessonPlay.point("B").binding_undefined, true);
  lessonPlay.set(5);
  close(lessonPlay.point("B").y, 4, "back at 5");
});

// Run 3's FIG-08: an inscribed angle ∠BAP on the slider, P on the circle. The slider and the angle the figure shows agree.
const inscribed = (side?: "left" | "right"): Figure => ({
  frame: "plain",
  numbers: [{ name: "n1", initial: 35, min: 5, max: 80 }],
  points: [
    { name: "O", x: 0, y: 0 }, { name: "A", x: -5, y: 0 }, { name: "B", x: 2.5, y: 4.330127019 },
    { name: "P", from: "A", angle: "n1", angle_from: "B", on_circle: "O", ...(side ? { side } : {}) },
  ],
  circles: [{ center: "O", radius: 5 }],
  segments: [{ from: "A", to: "B" }, { from: "A", to: "P" }],
  angles: [{ at: "A", from: "B", to: "P", show: "size" }],
});

test("the inscribed angle: P is where the angle's arm meets the circle, so the slider is the angle shown, on either side", () => {
  for (const side of [undefined, "right"] as const) {
    const content = written(inscribed(side));
    const p = content.points.find((point: any) => point.label === "P");
    const arm = content.points.find((point: any) => point.as === "point-4-arm");
    assert.equal(arm.visible, false, "the arm runs through a hidden point");
    assert.ok(content.points.indexOf(arm) < content.points.indexOf(p), "written before the point that reads it");
    assert.deepEqual(p.crossing, { line: ["point-2", "point-4-arm"], circle: "point-1", side: "forward", ray: true });
    const lessonPlay = played(inscribed(side), { initial: 35, min: 5, max: 80 });
    for (const angle of [5, 35, 55]) {
      lessonPlay.set(angle);
      const [A, B, P] = [lessonPlay.point("A"), lessonPlay.point("B"), lessonPlay.point("P")];
      close(Math.hypot(P.x, P.y), 5, `P on the circle at ${angle}°`);
      close(shown(B, A, P), angle, `∠BAP at ${angle}° (${side ?? "left"})`);
      // Left of the ray AB is counter-clockwise from it; right, clockwise.
      const turn = (B.x - A.x) * (P.y - A.y) - (B.y - A.y) * (P.x - A.x);
      assert.ok(side === "right" ? turn < 0 : turn > 0, `P opens on the ${side ?? "left"} at ${angle}°`);
    }
    // Opening left past 60°, the arm leaves the circle at A itself: P has no place there and is hidden, not drawn on A.
    if (side === undefined) {
      lessonPlay.set(70);
      assert.equal(lessonPlay.point("P").binding_undefined, true);
    }
  }
});

// The turning transversal (run 2's FIG-05): an arm from V on line 1 meets line 2; the angle it makes is the slider's.
const transversal = (side?: "left" | "right"): Figure => ({
  frame: "plain",
  numbers: [{ name: "n1", initial: 60, min: 30, max: 150 }],
  points: [
    { name: "V", x: 0, y: 0 }, { name: "U", x: 4, y: 0 }, { name: "L", x: -4, y: 2 }, { name: "R", x: 4, y: 2 },
    { name: "P", from: "V", angle: "n1", angle_from: "U", on_line: ["L", "R"], ...(side ? { side } : {}) },
  ],
  segments: [{ from: "V", to: "U", kind: "line" }, { from: "L", to: "R", kind: "line" }, { from: "V", to: "P", kind: "line" }],
});

test("an arm that ends on a line: the existing crossing of two lines, through the arm's hidden point", () => {
  const content = written(transversal());
  const p = content.points.find((point: any) => point.label === "P");
  assert.deepEqual(p.crossing, { lines: ["point-1", "point-5-arm", "point-3", "point-4"] });
  const lessonPlay = played(transversal(), { initial: 60, min: 30, max: 150 });
  for (const angle of [30, 90, 150]) {
    lessonPlay.set(angle);
    const P = lessonPlay.point("P");
    close(P.y, 2, `P on line 2 at ${angle}°`);
    close(P.x, 2 / Math.tan(angle * Math.PI / 180), `P at ${angle}°`);
    close(shown({ x: 4, y: 0 }, { x: 0, y: 0 }, P), angle, `the angle at V at ${angle}°`);
  }
  // Opening clockwise, the arm points away from line 2 and meets it only behind V, where the figure would show 180° less
  // the slider: refused with its reason.
  assert.throws(() => build(transversal("right")), /the angle's arm meets the line behind 'V'/u);
});

test("an angle measured from another point, with a distance: a polar point whose direction starts from the ray", () => {
  const figure: Figure = {
    frame: "plain",
    numbers: [{ name: "n1", initial: 40, min: 0, max: 180 }],
    points: [{ name: "A", x: 1, y: 1 }, { name: "B", x: 4, y: 5 }, { name: "C", from: "A", distance: 2, angle: "n1", angle_from: "B" }],
    angles: [{ at: "A", from: "B", to: "C", show: "size" }],
  };
  const content = written(figure);
  // A and B are fixed: the ray's own direction is a number, and C is a polar formula as before.
  assert.ok(content.bindings.every((binding: any) => !binding.expression.includes("sqrt")), JSON.stringify(content.bindings));
  assert.equal(content.points[2].interaction, undefined, "the turn control sets an angle from the right: not offered here");
  const lessonPlay = played(figure, { initial: 40, min: 0, max: 180 });
  for (const angle of [10, 40, 120, 170]) {
    lessonPlay.set(angle);
    const C = lessonPlay.point("C");
    close(Math.hypot(C.x - 1, C.y - 1), 2, `C keeps its distance at ${angle}°`);
    // The ray's direction is written to ten digits: the angle shown is the slider's to a millionth of a degree.
    assert.ok(Math.abs(shown({ x: 4, y: 5 }, { x: 1, y: 1 }, C) - angle) < 1e-6, `∠BAC at ${angle}°`);
  }
});

test("nothing moves: the place is computed here and written as numbers, with no new player feature", () => {
  const content = written(ladder(3, 5));
  const b = content.points.find((point: any) => point.label === "B");
  assert.equal(b.crossing, undefined);
  assert.deepEqual([b.x, b.y], [0, 4]);
  assert.equal(content.points.some((point: any) => String(point.as).endsWith("-arm")), false);
  const fixed = written({ ...inscribed(), numbers: [], points: inscribed().points.map((point) => (point.name === "P" ? { ...point, angle: 30 } : point)) as Figure["points"] });
  assert.equal(fixed.points.some((point: any) => point.crossing !== undefined || String(point.as).endsWith("-arm")), false);
});

test("what a point on a line or circle cannot be: refused with its reason", () => {
  const point = (extra: Record<string, unknown>): Figure => ({
    frame: "plain", numbers: [{ name: "n1", initial: 3, min: 1, max: 4 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "W", x: 0, y: 6 }, { name: "A", x: "n1", y: 0 }, { name: "B", from: "A", ...extra } as any],
    circles: [{ center: "O", radius: 5 }],
  });
  const cases: Array<[Record<string, unknown>, RegExp]> = [
    [{ distance: 5, angle: 30, on_line: ["O", "W"] }, /not both: where it lies gives the other/u],
    [{ on_line: ["O", "W"] }, /also has a distance or an angle/u],
    [{ distance: 5, on_line: ["O", "W"], on_circle: "O" }, /one line or one circle/u],
    [{ angle: 30, on_circle: "W" }, /no circle is drawn about 'W'/u],
    [{ angle: 150, angle_from: "W", on_circle: "O", side: "right" }, /./u],
    [{ distance: 0.5, on_line: ["O", "W"] }, /out of reach at that distance from 'A'/u],
    [{ angle: "n1*60", angle_from: "O", distance: 2 }, /stays between 0° and 180°/u],
    [{ distance: 5, angle_from: "O", on_line: ["O", "W"] }, /write the angle too/u],
    [{ distance: 5, side: "left", on_line: ["O", "W"] }, /a side is where an angle/u],
    [{ distance: 2, angle: 10 }, /./u],
  ];
  for (const [extra, message] of cases) {
    if (message.source === ".") { assert.doesNotThrow(() => build(point(extra))); continue; }
    assert.throws(() => build(point(extra)), message, JSON.stringify(extra));
  }
});

test("the player's line and circle: forward and back along the line, a ray, a miss and a touch", () => {
  const circle: [number, number] = [0, 0];
  assert.deepEqual(geometryLineCircleCrossing([[-10, 3], [10, 3]], circle, 5, "forward"), [4, 3]);
  assert.deepEqual(geometryLineCircleCrossing([[-10, 3], [10, 3]], circle, 5, "back"), [-4, 3]);
  assert.deepEqual(geometryLineCircleCrossing([[10, 3], [-10, 3]], circle, 5, "forward"), [-4, 3]);
  // On a ray from (6, 3) away from the circle, nothing lies ahead.
  assert.equal(geometryLineCircleCrossing([[6, 3], [10, 3]], circle, 5, "forward", true), undefined);
  assert.deepEqual(geometryLineCircleCrossing([[6, 3], [10, 3]], circle, 5, "forward"), [4, 3]);
  // From a point on the circle, forward along a chord is its other end; the start itself lies on the ray.
  const [x, y] = geometryLineCircleCrossing([[-5, 0], [0, 5]], circle, 5, "forward", true)!;
  close(x, 0, "the chord's other end, x"); close(y, 5, "the chord's other end, y");
  assert.equal(geometryLineCircleCrossing([[-10, 6], [10, 6]], circle, 5, "forward"), undefined);
  assert.deepEqual(geometryLineCircleCrossing([[-10, 5], [10, 5]], circle, 5, "back"), [0, 5]);
  assert.equal(geometryLineCircleCrossing([[1, 1], [1, 1]], circle, 5, "forward"), undefined);
});

test("a geometry card's line and circle crossing is checked: two points on the line, a circle's center, a side along the line, one radius", () => {
  const base = written(ladder("n1", 5));
  const check = (change: (content: any) => void, message: RegExp) => {
    const content = structuredClone(base);
    change(content);
    const document = lesson(ladder("n1", 5), { initial: 3, min: 1, max: 4.5 }) as any;
    document.steps[0].beats[0].actions[0].content = content;
    assert.throws(() => validateAuthoringLesson(document), message);
  };
  const b = (content: any) => content.points.find((point: any) => point.label === "B");
  check((content) => { b(content).crossing.side = "left"; }, /forward or back/u);
  check((content) => { b(content).crossing.line = ["point-1"]; }, /two points on it/u);
  check((content) => { b(content).crossing.line = ["point-1", "point-1"]; }, /two different points/u);
  check((content) => { b(content).crossing.circle = "point-9"; }, /not one/u);
  check((content) => { b(content).second_radius = 2; }, /one radius, its first_radius/u);
  check((content) => { delete b(content).first_radius; }, /finite number/u);
  check((content) => { b(content).crossing.lines = ["point-1", "point-2", "point-1", "point-3"]; }, /two lines, of two circles, or of a line and a circle/u);
  check((content) => { content.points[0].crossing = { lines: ["point-1", "point-2", "point-1", "point-3"], ray: true }; }, /./u);
});

test("review of #141: an angle that passes 180° between its range's ends is refused; the arm from outside meets the near side", () => {
  // 100 + 400·n1·(1 − n1) is 100 at both ends and 200 in the middle.
  const passing: Figure = {
    frame: "plain", numbers: [{ name: "n1", initial: 0, min: 0, max: 1 }],
    points: [{ name: "A", x: 0, y: 0 }, { name: "B", x: 4, y: 0 }, { name: "P", from: "A", distance: 2, angle: "100+400*n1*(1-n1)", angle_from: "B" }],
    segments: [{ from: "A", to: "P" }],
  };
  assert.throws(() => build(passing), /between 0° and 180°/u);
  // From outside the circle, the arm's first crossing: the near side, as the slider turns it.
  const secant: Figure = {
    frame: "plain", numbers: [{ name: "n1", initial: 0, min: -20, max: 20 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: -10, y: 0 }, { name: "P", from: "A", angle: "n1", on_circle: "O" }],
    circles: [{ center: "O", radius: 5 }], segments: [{ from: "A", to: "P" }],
  };
  const lessonPlay = played(secant, { initial: 0, min: -20, max: 20 });
  close(lessonPlay.point("P").x, -5, "the near crossing at 0°");
  lessonPlay.set(20);
  const p = lessonPlay.point("P");
  close(Math.hypot(p.x, p.y), 5, "on the circle at 20°");
  assert.ok(p.x < 0, `the near side at 20°: ${p.x}`);
});

test("review of #141: a vertex a rounding inside its circle, its arm turned out: no place, not the vertex", () => {
  const angle = 4 * Math.PI / 180;
  const vertex: [number, number] = [Number((5 * Math.cos(angle)).toFixed(10)), Number((5 * Math.sin(angle)).toFixed(10))];
  // The tangent at the vertex turned 1° outward.
  const out = angle + Math.PI / 2 - Math.PI / 180;
  assert.equal(geometryLineCircleCrossing([vertex, [vertex[0] + Math.cos(out), vertex[1] + Math.sin(out)]], [0, 0], 5, "forward", true), undefined);
});

test("review of #141: two circles about one centre, and an arm on a line through its vertex, are refused", () => {
  const concentric: Figure = {
    frame: "plain", numbers: [],
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: -8, y: 0 }, { name: "P", from: "A", angle: 10, on_circle: "O" }],
    circles: [{ center: "O", radius: 2 }, { center: "O", radius: 5 }],
  };
  assert.throws(() => build(concentric), /two circles are drawn about 'O'/u);
  const through: Figure = {
    frame: "plain", numbers: [{ name: "n1", initial: 60, min: 30, max: 150 }],
    points: [{ name: "V", x: 0, y: 0 }, { name: "U", x: 4, y: 0 }, { name: "P", from: "V", angle: "n1", on_line: ["V", "U"] }],
  };
  assert.throws(() => build(through), /points\[2\]\.on_line: the line passes through 'V'/u);
});

test("Codex review of #141: a ladder that starts flat goes up the wall whatever the naming order; a negative distance from a ray is refused", () => {
  for (const ends of [["L", "R"], ["R", "L"]] as const) {
    const figure: Figure = {
      frame: "plain", numbers: [{ name: "n1", initial: 5, min: 1, max: 5 }],
      points: [{ name: "L", x: 0, y: 0 }, { name: "R", x: 0, y: 6 }, { name: "C", x: "n1", y: 0 }, { name: "P", from: "C", distance: 5, on_line: [...ends] }],
      segments: [{ from: "C", to: "P" }],
    };
    const lessonPlay = played(figure, { initial: 5, min: 1, max: 5 });
    lessonPlay.set(3);
    close(lessonPlay.point("P").y, 4, `up the wall, named ${ends.join(", ")}`);
  }
  const negative: Figure = {
    frame: "plain", numbers: [{ name: "n1", initial: 30, min: 20, max: 60 }],
    points: [{ name: "A", x: 0, y: 0 }, { name: "B", x: 1, y: 0 }, { name: "P", from: "A", angle_from: "B", angle: "n1", distance: "45-n1" }],
  };
  assert.throws(() => build(negative), /the distance stays above 0/u);
});
