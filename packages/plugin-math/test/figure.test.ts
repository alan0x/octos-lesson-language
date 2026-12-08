// The figure (decision 0030): the builder on the 8 example questions, the kind's additions in a lesson (schema,
// validation, normalization, execution requirements, the reducer's "appears from"), the caps no allowed figure can
// pass, and the rules a written figure must keep.
import test from "node:test";
import assert from "node:assert/strict";
import {
  assertAuthoringSchema, assertExecutionSupported, deriveExecutionRequirements, normalizeAuthoringLesson, reduceCanonicalEvents,
  setLessonVariables, validateAuthoringLesson, OLL_PLAYER_EXECUTION_VERSION, type AuthoringLesson,
} from "../../core/src/index.js";
import { evaluateMathExpression } from "../../core/src/math-expression.js";
import { FIGURE_LIMITS, MATH_BUILDERS, buildFigure, type FigureInput, type FigurePoint } from "../src/index.js";
import { numeral } from "../src/figure-builder.js";
import { FIGURE_EXAMPLES, buildExample, exampleLesson, figurePlace } from "./figure-examples.js";

const host = (lessonId: string) => ({ lessonId, boardId: "b", baseRevision: 0, regionIntent: "new_topic" as const });
const content = (lesson: AuthoringLesson) => (lesson.steps[0]!.beats[0]!.actions[0] as any).content;
const figureNode = (board: any) => Object.values(board.nodes).find((node: any) => node.kind === "geometry") as any;
const build = (figure: Omit<FigureInput, "as" | "role" | "place">) => buildFigure({ as: "f", role: "main_visual", place: figurePlace, ...figure });
const written = (built: { actions: unknown[] }) => (built.actions[0] as any).content as Record<string, any>;
const plainNumbers = (count: number) => Array.from({ length: count }, (_, index) => ({ name: `n${index + 1}`, initial: 1, min: 1, max: 2 }));

test("the builder is the math plugin's `figure` recipe; the player is at 0.24.0 (amendment 3)", () => {
  assert.equal(MATH_BUILDERS.figure, buildFigure);
  assert.equal(OLL_PLAYER_EXECUTION_VERSION, "0.28.0"); // 0.28.0: card tasks without hints, their target marked (decision 0032 amendment 5)
});

test("every example question's figure builds into a lesson that validates, normalizes and plays its steps", () => {
  assert.equal(FIGURE_EXAMPLES.length, 8);
  assert.deepEqual(FIGURE_EXAMPLES.map((example) => example.language).sort(), ["en-US", "en-US", "en-US", "en-US", "zh-CN", "zh-CN", "zh-CN", "zh-CN"]);
  for (const example of FIGURE_EXAMPLES) {
    const lesson = exampleLesson(example);
    assertAuthoringSchema(lesson);
    validateAuthoringLesson(lesson);
    const events = normalizeAuthoringLesson(lesson, host(example.id));
    const requirements = deriveExecutionRequirements(events);
    assert.doesNotThrow(() => assertExecutionSupported(events), example.id);
    let board = reduceCanonicalEvents(events);
    for (const values of example.steps) board = setLessonVariables(board, values);
    // Every point stays a finite place through the steps.
    for (const point of figureNode(board).content.points) assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y), `${example.id} ${point.id}`);
    const kindFeatures = requirements.requiredCapabilities.filter((feature) => feature.startsWith("geometry:"));
    assert.ok(kindFeatures.length > 0 || example.figure.frame === "coordinates", `${example.id} needs a 0030 feature`);
    if (kindFeatures.length) assert.equal(requirements.minimumPlayerVersion, "0.21.0", example.id);
  }
});

test("the kind's additions each declare their feature, and an older player refuses them", () => {
  const byId = Object.fromEntries(FIGURE_EXAMPLES.map((example) => [example.id, example]));
  const features = (id: string) => deriveExecutionRequirements(normalizeAuthoringLesson(exampleLesson(byId[id]!), host(id))).requiredCapabilities;
  assert.ok(features("fig-3-ladder-zh").includes("geometry:frame"));
  assert.ok(features("fig-3-ladder-zh").includes("geometry:angle-marks"));
  assert.ok(features("fig-3-ladder-zh").includes("geometry:segment-lengths"));
  assert.ok(features("fig-1-map-walk-en").includes("geometry:appears-from"));
  assert.ok(!features("fig-1-map-walk-en").includes("geometry:frame"), "a numbered plane is today's frame");
  assert.ok(features("fig-4-straight-angle-en").includes("geometry:extended-segments"));
  const events = normalizeAuthoringLesson(exampleLesson(byId["fig-3-ladder-zh"]!), host("old"));
  assert.throws(() => assertExecutionSupported(events, "0.20.0"), /0\.21\.0/);
  // A figure without the additions is today's geometry card: no new feature, the old player plays it.
  const old = build({ frame: "coordinates", x: { min: 0, max: 4 }, y: { min: 0, max: 4 }, points: [{ name: "A", x: 1, y: 1 }, { name: "B", x: 3, y: 2 }], segments: [{ from: "A", to: "B" }] });
  assert.equal(written(old).frame, undefined);
  const plain = exampleLesson({ ...byId["fig-1-map-walk-en"]!, steps: [], figure: { ...byId["fig-1-map-walk-en"]!.figure, numbers: [], length_unit: undefined,
    points: [{ name: "A", x: 1, y: 1 }, { name: "B", x: 3, y: 2 }], segments: [{ from: "A", to: "B" }] } });
  const oldEvents = normalizeAuthoringLesson(plain, host("plain"));
  assert.deepEqual(deriveExecutionRequirements(oldEvents).requiredCapabilities.filter((feature) => feature.startsWith("geometry:")), []);
  assert.doesNotThrow(() => assertExecutionSupported(oldEvents, "0.20.0"));
});

test("a part appears once its lesson number reaches the value, and hides again below it", () => {
  const example = FIGURE_EXAMPLES.find((candidate) => candidate.id === "fig-7-perpendicular-bisector-zh")!;
  // The reduced lesson has played its steps; start the card over at the first step.
  const board = setLessonVariables(reduceCanonicalEvents(normalizeAuthoringLesson(exampleLesson(example), host("steps"))), { n1: 0 });
  const hidden = (state: any) => {
    const node = figureNode(state).content;
    return ["points", "segments", "arcs", "angle_marks"].flatMap((field) => (node[field] ?? []).filter((item: any) => item.appears_hidden === true).map((item: any) => item.id.split(":").at(-1)));
  };
  assert.deepEqual(hidden(board).length, 9, "everything but A, B and AB starts hidden");
  const counts = [1, 2, 3, 4].map((value) => hidden(setLessonVariables(board, { n1: value })).length);
  assert.deepEqual(counts, [8, 5, 3, 0], "an arc; the other arc and where they cross; the bisector and M; the equal lengths and the right angle");
  assert.equal(hidden(setLessonVariables(setLessonVariables(board, { n1: 4 }), { n1: 1 })).length, 8, "a step back hides them again");
});

test("an angle mark's points are normalized to the card's own fragments, so a lesson can point at the mark", () => {
  const example = FIGURE_EXAMPLES.find((candidate) => candidate.id === "fig-8-inscribed-angle-en")!;
  const node = figureNode(reduceCanonicalEvents(normalizeAuthoringLesson(exampleLesson(example), host("marks"))));
  const mark = node.content.angle_marks[0];
  assert.match(mark.id, /:fragment:angle-1$/);
  for (const field of ["at", "from", "to"]) assert.match(mark[field], /:fragment:point-\d+$/);
});

test("derived points: a turn, a reflection, a slide, a scale and a point at a distance and angle land where they should", () => {
  const built = build({
    frame: "plain", numbers: [{ name: "n1", initial: 90, min: 0, max: 180 }],
    points: [
      { name: "O", x: 0, y: 0 }, { name: "A", x: 2, y: 1 }, { name: "m", x: 1, y: 0, hidden: true },
      { name: "turned", image_of: "A", move: { turn: "n1", about: "O" } },
      { name: "mirrored", image_of: "A", move: { reflect: ["O", "m"] } },
      { name: "P", from: "O", distance: 2, angle: "n1" },
      { name: "slid", image_of: "P", move: { slide: [1, "n1/90"] } },
      { name: "scaled", image_of: "P", move: { scale: 1.5, about: "O" } },
    ],
  });
  const points = written(built).points as Array<{ x: number; y: number; label?: string }>;
  const at = (label: string) => { const point = points.find((candidate) => candidate.label === label)!; return [point.x, point.y]; };
  assert.deepEqual(at("turned"), [-1, 2]);
  assert.deepEqual(at("mirrored"), [2, -1]);
  assert.deepEqual(at("P"), [0, 2]);
  assert.deepEqual(at("slid"), [1, 3]);
  assert.deepEqual(at("scaled"), [0, 3]);
  assert.deepEqual(built.degree_numbers, ["n1"], "P's angle is the lesson number itself, so the learner turns P");
  const turnable = points.find((point) => point.label === "P") as any;
  assert.deepEqual(turnable.interaction, { kind: "angle_control", variable: "n1", center: "point-1" });
});

test("no figure within the limits passes the kind's caps: 64 bindings, 256 characters a formula", () => {
  const formula = (name: string, tail = "1") => `${name}+${"0".repeat(FIGURE_LIMITS.formula_length - name.length - 3)}+${tail}`;
  assert.equal(formula("n1").length, FIGURE_LIMITS.formula_length);
  const numbers = plainNumbers(4);
  // Every allowed derivation, each with the longest formulas, and every circle and arc moving in all three fields.
  // Fixed points at the widest numeral a formula can carry (10 significant digits; numeral() in the builder).
  const wide = -0.000001234567891;
  assert.equal(numeral(wide).length, 18);
  const points: FigurePoint[] = [
    { name: "fixed", x: wide, y: wide }, { name: "m", x: -wide * 3, y: wide * 7 },
    { name: "C", x: formula("n1"), y: formula("n2") },
    { name: "Q", from: "C", distance: formula("n3"), angle: formula("n4") },
    { name: "turned", image_of: "C", move: { turn: formula("n1"), about: "fixed" } },
    { name: "mirrored", image_of: "C", move: { reflect: ["fixed", "m"] } },
    { name: "slidQ", image_of: "Q", move: { slide: [formula("n1"), formula("n2")] } },
    { name: "scaledQ", image_of: "Q", move: { scale: formula("n3"), about: "fixed" } },
    { name: "D", x: formula("n2", "9"), y: formula("n3") }, { name: "E", x: formula("n3"), y: formula("n4") },
    { name: "F", from: "D", distance: formula("n1"), angle: formula("n2") }, { name: "G", from: "E", distance: formula("n2"), angle: formula("n3") },
  ];
  assert.equal(points.length, FIGURE_LIMITS.points);
  const built = build({
    frame: "plain", numbers, points,
    circles: [{ center: "C", through: "D" }, ...Array.from({ length: 3 }, () => ({ center: "Q", radius: formula("n1") }))],
    arcs: Array.from({ length: 4 }, () => ({ center: "C", radius: formula("n2"), from: formula("n3"), to: formula("n4") })),
  });
  const bindings = written(built).bindings as Array<{ expression: string }>;
  assert.ok(bindings.length <= 64, `${bindings.length} bindings`);
  const longest = Math.max(...bindings.map((binding) => binding.expression.length));
  assert.ok(longest <= 256, `longest formula ${longest}`);
  console.log(`# longest formula in the widest figure: ${longest} characters`);
  // And the lesson around it validates with the kind's own checks.
  const lesson = {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "t", goals: ["g"], variables: numbers.map((number) => ({ as: number.name, initial: number.initial, min: number.min, max: number.max })) },
    steps: [{ key: "s", purpose: "p", beats: [{ key: "b", say: "Look.", actions: built.actions }] }],
    close: { summary: "s", focus: [built.whole] },
  } as unknown as AuthoringLesson;
  assert.doesNotThrow(() => validateAuthoringLesson(lesson));
});

test("the written figure's rules", () => {
  const base = { frame: "plain" as const, numbers: plainNumbers(1) };
  const fails = (figure: Partial<FigureInput>, pattern: RegExp) => assert.throws(() => build({ ...base, points: [], ...figure } as any), pattern);
  fails({ points: [{ name: "A", x: 0, y: 0 }, { name: "B", from: "A", distance: 1, angle: 0 }, { name: "C", from: "B", distance: 1, angle: 0 }] }, /measured from a point given by coordinates/);
  fails({ points: [{ name: "O", x: 0, y: 0 }, { name: "B", from: "O", distance: 1, angle: 0 }, { name: "C", image_of: "B", move: { turn: 30, about: "O" } }] }, /turned or reflected point is the image of a point given by coordinates/);
  fails({ points: [{ name: "O", x: "n1", y: 0 }, { name: "A", x: 1, y: 1 }, { name: "C", image_of: "A", move: { turn: 30, about: "O" } }] }, /fixed point: no lesson number moves it/);
  fails({ points: [{ name: "A", x: `n1+${"1".repeat(30)}`, y: 0 }] }, /at most 32 characters/);
  fails({ points: [{ name: "A", x: "q+1", y: 0 }] }, /figure points\[0\]\.x/);
  fails({ points: [{ name: "A", x: 0, y: 0 }, { name: "A", x: 1, y: 0 }] }, /written twice/);
  fails({ points: [{ name: "A", x: 0, y: 0 }, { name: "B", x: 1, y: 0 }], segments: [{ from: "A", to: "B", kind: "ray", show_length: true }] }, /no length/);
  fails({ points: [{ name: "A", x: 0, y: 0 }, { name: "B", x: 1, y: 0 }], circles: [{ center: "A", radius: 1, through: "B" }] }, /not both/);
  fails({ points: [{ name: "A", x: 0, y: 0 }], circles: [{ center: "A", radius: "n1-1.5" }] }, /above 0/);
  fails({ points: [{ name: "A", x: 0, y: 0, appears: { number: "n9", from: 1 } }] }, /not a lesson number/);
  fails({ frame: "coordinates", points: [{ name: "A", x: 0, y: 0 }] } as any, /needs its range/);
  fails({ points: Array.from({ length: 13 }, (_, index) => ({ name: `p${index}`, x: index, y: 0 })) }, /1 to 12 points/);
});

test("a plain figure's frame holds a turning point wherever the slider puts it, not only at the slider's ends (review of #137)", () => {
  // The review's case: example 4 starting at 10° (range 10..170): C passes the top at 90°, which min, start and max miss.
  const inside = (figure: Omit<FigureInput, "as" | "role" | "place">) => {
    const card = written(build(figure));
    const numbers = figure.numbers ?? [];
    let worst = 0;
    // Each number swept densely on its own, the others at their start.
    for (const number of numbers) {
      for (let step = 0; step <= 200; step += 1) {
        const values = { ...Object.fromEntries(numbers.map((each) => [each.name, each.initial])), [number.name]: number.min + (number.max - number.min) * step / 200 };
        for (const binding of card.bindings ?? []) {
          const [alias, field] = String(binding.target).split(".");
          if (!alias!.startsWith("point-") || (field !== "x" && field !== "y")) continue;
          const at = evaluateMathExpression(binding.expression, values);
          const axis = card.axes[field];
          worst = Math.max(worst, axis.min - at, at - axis.max);
        }
      }
    }
    return worst <= 1e-9;
  };
  const straight = FIGURE_EXAMPLES.find((example) => example.id === "fig-4-straight-angle-en")!.figure;
  assert.ok(inside({ ...straight, numbers: [{ name: "n1", initial: 10, min: 10, max: 170 }] }), "C at 90° is inside the frame");
  assert.ok(inside({ frame: "plain", numbers: [{ name: "n1", initial: 0, min: 0, max: 180 }], points: [{ name: "O", x: 0, y: 0 }, { name: "P", from: "O", distance: 3, angle: "n1" }] }));
  assert.ok(inside({ frame: "plain", numbers: [{ name: "n1", initial: 0, min: 0, max: 360 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 2, y: 0 }, { name: "B", image_of: "A", move: { turn: "n1", about: "O" } }] }), "a turned image");
  assert.ok(inside({ frame: "plain", numbers: [{ name: "n1", initial: 0, min: 0, max: 360 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "P", from: "O", distance: 2, angle: "n1" }, { name: "Q", image_of: "P", move: { slide: [5, 1] } }, { name: "R", image_of: "P", move: { scale: -1.5, about: "O" } }] }), "a slid and a scaled image of a turning point");
  assert.ok(inside({ frame: "plain", numbers: [{ name: "n1", initial: 0, min: 0, max: 180 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "P", x: "3*cos(n1*pi/180)", y: "3*sin(n1*pi/180)" }] }), "a point by coordinates whose formula curves");
  for (const example of FIGURE_EXAMPLES.filter((each) => each.figure.frame === "plain")) assert.ok(inside(example.figure), example.id);
});

test("a plain figure's frame holds every place its points and circles reach over the lesson numbers' ranges", () => {
  const built = build({
    frame: "plain", numbers: [{ name: "n1", initial: 0, min: -5, max: 5 }],
    points: [{ name: "O", x: 0, y: 0 }, { name: "P", x: "n1", y: 1 }], circles: [{ center: "O", radius: 2 }],
  });
  const axes = written(built).axes as any;
  assert.ok(axes.x.min < -5 && axes.x.max > 5 && axes.y.min < -2 && axes.y.max > 2);
  // The degree-to-radian conversion of arcs: the recipe takes degrees.
  const arc = written(build({ frame: "plain", points: [{ name: "O", x: 0, y: 0 }], arcs: [{ center: "O", radius: 1, from: 0, to: 62 }] })).arcs as any[];
  assert.ok(Math.abs(arc[0].end_angle - 62 * Math.PI / 180) < 1e-9);
  assert.equal(evaluateMathExpression("(62*pi/180)", {}), 62 * Math.PI / 180);
});
