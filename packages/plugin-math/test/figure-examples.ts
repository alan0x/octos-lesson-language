// The figure's 8 example questions (decision 0030; owner-approved scope note, Learn
// docs/instrument-plan/figure-scope.md). Each is the figure a lesson on that question would draw, written as the
// author writes it. The prompts are verbatim and frozen: they are the phase's exit test. Shared by the unit tests,
// the browser check and the test page (scripts/figure-test-page.mjs).
import type { AuthoringLesson } from "../../core/src/index.js";
import { buildFigure, type BuiltFigure, type FigureInput, type FigureLessonNumber } from "../src/figure-builder.js";

export interface FigureExample {
  id: string;
  language: "en-US" | "zh-CN";
  kind: string;
  prompt: string;
  /** What the learner can move, in words, for the test page. */
  moves: string;
  /** Each lesson number's name on its slider. */
  labels?: Record<string, string>;
  /** Values the lesson animates its numbers to, in order (the test page's "play" steps). */
  steps: Array<Record<string, number>>;
  figure: Omit<FigureInput, "as" | "role" | "place">;
}

const step = (n1: number) => ({ name: "n1", initial: 0, min: 0, max: n1 } satisfies FigureLessonNumber);

export const FIGURE_EXAMPLES: FigureExample[] = [
  {
    id: "fig-1-map-walk-en", labels: { n1: "step" }, language: "en-US", kind: "coordinate plane (5.G.A.2)",
    prompt: "On a town map grid the school is at (2, 5) and the pool is at (7, 1). Walking only along the grid lines, how many blocks right and how many blocks down is it from the school to the pool?",
    moves: "The two legs of the walk appear one at a time.",
    steps: [{ n1: 1 }, { n1: 2 }],
    figure: {
      title: "School to pool", frame: "coordinates", x: { min: 0, max: 8 }, y: { min: 0, max: 6 }, length_unit: "blocks",
      numbers: [step(2)],
      points: [{ name: "School", x: 2, y: 5 }, { name: "Pool", x: 7, y: 1 }, { name: "corner", x: 7, y: 5, label: "", appears: { number: "n1", from: 1 } }],
      segments: [
        { from: "School", to: "corner", show_length: true, appears: { number: "n1", from: 1 } },
        { from: "corner", to: "Pool", show_length: true, appears: { number: "n1", from: 2 } },
      ],
    },
  },
  {
    id: "fig-2-reflect-points-zh", labels: { n1: "P 的横坐标", n2: "P 的纵坐标" }, language: "zh-CN", kind: "coordinate plane (6.NS.C.6b, C.8)",
    prompt: "点 (−3, 2) 和点 (3, 2) 关于哪条坐标轴对称？这两个点相距多远？",
    moves: "Two sliders move P; its mirror image P′ follows across the y-axis.",
    steps: [{ n1: -1 }, { n2: -2 }, { n1: -3, n2: 2 }],
    figure: {
      title: "关于 y 轴对称", frame: "coordinates", x: { min: -5, max: 5 }, y: { min: -4, max: 4 },
      numbers: [{ name: "n1", initial: -3, min: -4, max: -1 }, { name: "n2", initial: 2, min: -3, max: 3 }],
      points: [
        { name: "O", x: 0, y: 0, hidden: true }, { name: "up", x: 0, y: 1, hidden: true },
        { name: "P", x: "n1", y: "n2" },
        { name: "P′", image_of: "P", move: { reflect: ["O", "up"] } },
      ],
      segments: [{ from: "P", to: "P′", dashed: true, show_length: true }],
    },
  },
  {
    id: "fig-3-ladder-zh", language: "zh-CN", kind: "polygon (8.G.B.7)",
    prompt: "一架 5 米长的梯子斜靠在墙上，梯子底端离墙脚 3 米。梯子顶端离地面有多高？",
    moves: "Nothing moves.",
    steps: [],
    figure: {
      title: "梯子靠墙", frame: "plain", length_unit: "米",
      points: [{ name: "C", x: 0, y: 0 }, { name: "A", x: 0, y: 4 }, { name: "B", x: 3, y: 0 }],
      segments: [
        { from: "C", to: "A", label: "?" },
        { from: "C", to: "B", show_length: true },
        { from: "A", to: "B", show_length: true },
      ],
      angles: [{ at: "C", from: "B", to: "A", show: "mark" }],
    },
  },
  {
    id: "fig-4-straight-angle-en", labels: { n1: "angle BOC" }, language: "en-US", kind: "angles (4.MD.C.7)",
    prompt: "Two angles sit side by side and together make a straight line. One of them is 65 degrees. What is the other one, and why?",
    moves: "Drag C round O (or its slider): both sizes change and still make 180°.",
    steps: [{ n1: 40 }, { n1: 120 }, { n1: 65 }],
    figure: {
      title: "Angles on a straight line", frame: "plain",
      numbers: [{ name: "n1", initial: 65, min: 10, max: 170 }],
      points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: -3, y: 0 }, { name: "B", x: 3, y: 0 }, { name: "C", from: "O", distance: 3, angle: "n1" }],
      segments: [{ from: "A", to: "B", kind: "line" }, { from: "O", to: "C", kind: "ray" }],
      angles: [{ at: "O", from: "B", to: "C", show: "size" }, { at: "O", from: "C", to: "A", show: "size" }],
    },
  },
  {
    id: "fig-5-parallel-lines-zh", labels: { n1: "截线的角度" }, language: "zh-CN", kind: "angles (8.G.A.5)",
    prompt: "两条平行线被第三条直线所截，为什么同位角相等？内错角呢？",
    moves: "Drag Q (or the slider): the crossing line turns, and the marked angles stay equal.",
    steps: [{ n1: 45 }, { n1: 120 }, { n1: 70 }],
    figure: {
      title: "平行线与截线", frame: "plain",
      numbers: [{ name: "n1", initial: 70, min: 35, max: 145 }],
      points: [
        { name: "P", x: 0, y: 0 }, { name: "a1", x: -4, y: 0, hidden: true }, { name: "a2", x: 4, y: 0, hidden: true },
        { name: "b1", x: -4, y: 2.5, hidden: true }, { name: "b2", x: 4, y: 2.5, hidden: true },
        { name: "Q", from: "P", distance: "2.5/sin(n1*pi/180)", angle: "n1" },
        { name: "T", from: "P", distance: "2.5/sin(n1*pi/180)+1.5", angle: "n1", hidden: true },
      ],
      segments: [{ from: "a1", to: "a2", kind: "line" }, { from: "b1", to: "b2", kind: "line" }, { from: "P", to: "Q", kind: "line" }],
      angles: [
        { at: "P", from: "a2", to: "Q", show: "size", label: "∠1" },
        { at: "Q", from: "b2", to: "T", show: "size", label: "∠2" },
        { at: "Q", from: "b1", to: "P", show: "size", label: "∠3" },
      ],
    },
  },
  {
    id: "fig-6-rotate-triangle-en", labels: { n1: "turn" }, language: "en-US", kind: "moves (8.G.A.3)",
    prompt: "Turn the triangle with corners (1, 1), (4, 1) and (1, 3) a quarter turn counterclockwise about the origin. Where does each corner land, and what rule do the coordinates follow?",
    moves: "A slider turns the image from 0° to 90° about O.",
    steps: [{ n1: 45 }, { n1: 90 }],
    figure: {
      title: "A quarter turn about the origin", frame: "coordinates", x: { min: -4, max: 5 }, y: { min: -1, max: 5 },
      numbers: [{ name: "n1", initial: 0, min: 0, max: 90 }],
      points: [
        { name: "O", x: 0, y: 0 }, { name: "A", x: 1, y: 1 }, { name: "B", x: 4, y: 1 }, { name: "C", x: 1, y: 3 },
        { name: "A′", image_of: "A", move: { turn: "n1", about: "O" } },
        { name: "B′", image_of: "B", move: { turn: "n1", about: "O" } },
        { name: "C′", image_of: "C", move: { turn: "n1", about: "O" } },
      ],
      polygons: [{ corners: ["A", "B", "C"] }, { corners: ["A′", "B′", "C′"] }],
    },
  },
  {
    id: "fig-7-perpendicular-bisector-zh", labels: { n1: "步骤" }, language: "zh-CN", kind: "constructions (HSG.CO.D.12)",
    prompt: "怎样只用圆规和直尺作出一条线段的垂直平分线？为什么这样作出来的线是对的？",
    moves: "The construction appears step by step.",
    steps: [{ n1: 1 }, { n1: 2 }, { n1: 3 }, { n1: 4 }],
    figure: {
      title: "作垂直平分线", frame: "plain", length_unit: "厘米",
      numbers: [step(4)],
      points: [
        { name: "A", x: -3, y: 0 }, { name: "B", x: 3, y: 0 },
        { name: "P", x: 0, y: "sqrt(7)", appears: { number: "n1", from: 2 } },
        { name: "Q", x: 0, y: "-sqrt(7)", appears: { number: "n1", from: 2 } },
        { name: "M", x: 0, y: 0, appears: { number: "n1", from: 3 } },
      ],
      segments: [
        { from: "A", to: "B" },
        { from: "P", to: "Q", kind: "line", appears: { number: "n1", from: 3 } },
        { from: "A", to: "P", dashed: true, show_length: true, appears: { number: "n1", from: 4 } },
        { from: "B", to: "P", dashed: true, show_length: true, appears: { number: "n1", from: 4 } },
      ],
      arcs: [
        { center: "A", radius: 4, from: -50, to: 50, appears: { number: "n1", from: 1 } },
        { center: "B", radius: 4, from: 130, to: 230, appears: { number: "n1", from: 2 } },
      ],
      angles: [{ at: "M", from: "B", to: "P", show: "mark", appears: { number: "n1", from: 4 } }],
    },
  },
  {
    id: "fig-8-inscribed-angle-en", labels: { n1: "where P is" }, language: "en-US", kind: "circle (HSG.C.A.2)",
    prompt: "A central angle and an inscribed angle stand on the same arc of a circle. Why is the inscribed angle always half of the central angle, wherever its vertex sits on the far side of the circle?",
    moves: "Drag P along the far side of the circle (or its slider): the inscribed angle stays half the central one.",
    steps: [{ n1: 50 }, { n1: 130 }, { n1: 90 }],
    figure: {
      title: "Central and inscribed angles", frame: "plain",
      numbers: [{ name: "n1", initial: 90, min: 40, max: 140 }],
      points: [
        { name: "O", x: 0, y: 0 },
        { name: "A", from: "O", distance: 3, angle: 210 },
        { name: "B", from: "O", distance: 3, angle: 330 },
        { name: "P", from: "O", distance: 3, angle: "n1" },
      ],
      circles: [{ center: "O", radius: 3 }],
      segments: [{ from: "O", to: "A" }, { from: "O", to: "B" }, { from: "P", to: "A" }, { from: "P", to: "B" }],
      angles: [{ at: "O", from: "A", to: "B", show: "size" }, { at: "P", from: "A", to: "B", show: "size" }],
    },
  },
];

/** Cases the browser check adds to the page (not example questions): what the examples leave out. */
export const FIGURE_CHECK_CASES: FigureExample[] = [
  {
    id: "check-grid-appears", labels: { n1: "step" }, language: "en-US", kind: "check: a plain grid; a polygon and a circle that appear",
    prompt: "(Browser check only.) A grid with no numbers or axes; a square and a circle appear at step 1.",
    moves: "One step.",
    steps: [{ n1: 1 }],
    figure: {
      title: "Grid", frame: "grid", x: { min: 0, max: 6 }, y: { min: 0, max: 4 },
      numbers: [step(1)],
      points: [{ name: "A", x: 1, y: 1 }, { name: "B", x: 3, y: 1 }, { name: "C", x: 3, y: 3 }, { name: "D", x: 1, y: 3 }, { name: "O", x: 5, y: 2 }],
      polygons: [{ corners: ["A", "B", "C", "D"], appears: { number: "n1", from: 1 } }],
      circles: [{ center: "O", radius: 0.8, appears: { number: "n1", from: 1 } }],
    },
  },
  // Amendment 2: constructions the player computes as the parts they read move.
  {
    id: "check-turning-crossings", labels: { n1: "turn" }, language: "en-US", kind: "check: crossings that move (amendment 2)",
    prompt: "(Browser check only.) A line turning about M crosses two parallels at P and Q; the angles at P and Q stay equal; turned flat it meets neither.",
    moves: "The line turns; P and Q follow it.",
    steps: [{ n1: 120 }, { n1: 0 }, { n1: 70 }],
    figure: {
      title: "Turning line", frame: "plain",
      numbers: [{ name: "n1", initial: 50, min: 0, max: 150 }],
      points: [
        { name: "A", x: -4, y: 1 }, { name: "B", x: 4, y: 1 }, { name: "C", x: -4, y: -1 }, { name: "D", x: 4, y: -1 },
        { name: "M", x: 0, y: 0, hidden: true }, { name: "T", from: "M", distance: 3, angle: "n1", hidden: true },
        { name: "P", crossing: { lines: [["A", "B"], ["M", "T"]] } }, { name: "Q", crossing: { lines: [["C", "D"], ["M", "T"]] } },
      ],
      segments: [{ from: "A", to: "B", kind: "line" }, { from: "C", to: "D", kind: "line" }, { from: "Q", to: "P", kind: "line" }],
      angles: [{ at: "P", from: "B", to: "T", show: "size" }, { at: "Q", from: "D", to: "P", show: "size" }],
    },
  },
  {
    id: "check-compass-opening", labels: { n1: "opening" }, language: "en-US", kind: "check: a compass whose opening is a slider (amendment 2)",
    prompt: "(Browser check only.) Arcs about A and B of the same radius cross at C and D; under half of AB they do not meet.",
    moves: "The compass opens and closes; C and D follow it.",
    steps: [{ n1: 5 }, { n1: 2 }, { n1: 4 }],
    figure: {
      title: "Compass", frame: "plain",
      numbers: [{ name: "n1", initial: 4, min: 2, max: 5 }],
      points: [
        { name: "A", x: -3, y: 0 }, { name: "B", x: 3, y: 0 },
        { name: "C", crossing: { circles: [{ center: "A", radius: "n1" }, { center: "B", radius: "n1" }], side: "left" } },
        { name: "D", crossing: { circles: [{ center: "A", radius: "n1" }, { center: "B", radius: "n1" }], side: "right" } },
      ],
      arcs: [{ center: "A", radius: "n1", from: -70, to: 70 }, { center: "B", radius: "n1", from: 110, to: 250 }],
      segments: [{ from: "A", to: "B" }, { from: "A", to: "C", show_length: true }, { from: "B", to: "C", show_length: true }, { from: "C", to: "D", kind: "line", dashed: true }],
    },
  },
  {
    id: "check-arc-through-moving", labels: { n1: "half the central angle" }, language: "en-US", kind: "check: an arc through a moving point (amendment 2)",
    prompt: "(Browser check only.) An arc about O through A and B, where B turns round the circle: the arc follows B.",
    moves: "B turns; the arc from A to B follows it.",
    steps: [{ n1: 70 }, { n1: 20 }],
    figure: {
      title: "Arc through B", frame: "plain",
      numbers: [{ name: "n1", initial: 40, min: 10, max: 80 }],
      points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: 4, y: 0 }, { name: "B", from: "O", distance: 4, angle: "2*n1" }],
      segments: [{ from: "O", to: "A" }, { from: "O", to: "B" }],
      arcs: [{ center: "O", through: ["A", "B"] }],
    },
  },
  // Amendment 3: a point says where it lies and keeps its length or its angle; the player follows it.
  {
    id: "check-ladder-keeps-length", labels: { n1: "foot from the wall" }, language: "en-US", kind: "check: a point that keeps its length on a line (amendment 3)",
    prompt: "(Browser check only.) A 5 m ladder whose foot slides along the ground; its top stays on the wall.",
    moves: "The foot slides; the top slides down the wall and the ladder stays 5.",
    steps: [{ n1: 4.5 }, { n1: 1 }],
    figure: {
      title: "Ladder", frame: "plain",
      numbers: [{ name: "n1", initial: 3, min: 1, max: 4.5 }],
      points: [
        { name: "O", x: 0, y: 0 }, { name: "W", x: 0, y: 6, hidden: true }, { name: "A", x: "n1", y: 0 },
        { name: "B", from: "A", distance: 5, on_line: ["O", "W"] },
      ],
      segments: [{ from: "O", to: "W" }, { from: "O", to: "A" }, { from: "A", to: "B", show_length: true }],
    },
  },
  {
    id: "check-inscribed-on-circle", labels: { n1: "∠BAP" }, language: "en-US", kind: "check: an angle whose arm ends on a circle (amendment 3)",
    prompt: "(Browser check only.) ∠BAP is the slider; P is where its arm meets the circle, so the angle shown is the slider's.",
    moves: "The angle opens; P moves round the circle.",
    steps: [{ n1: 55 }, { n1: 70 }, { n1: 20 }],
    figure: {
      title: "Inscribed angle", frame: "plain",
      numbers: [{ name: "n1", initial: 35, min: 5, max: 80 }],
      points: [
        { name: "O", x: 0, y: 0 }, { name: "A", x: -4, y: 0 }, { name: "B", x: 2, y: 3.464101615 },
        { name: "P", from: "A", angle: "n1", angle_from: "B", on_circle: "O" },
      ],
      circles: [{ center: "O", radius: 4 }],
      segments: [{ from: "A", to: "B" }, { from: "A", to: "P" }],
      angles: [{ at: "A", from: "B", to: "P", show: "size" }],
    },
  },
  // Labels that would be written on one another: each angle's size beside its corner's name, a name on the middle of a
  // diameter where the centre's name is, and two points at one place.
  {
    id: "check-label-places", labels: { n1: "∠BOP" }, language: "en-US", kind: "check: labels keep clear of one another",
    prompt: "(Browser check only.) The angle at the centre and the angle at A on the circle, each with its size; the diameter is named where O is; Q is where B is.",
    moves: "P moves round the circle; the labels stay readable.",
    steps: [{ n1: 100 }, { n1: 150 }, { n1: 30 }],
    figure: {
      title: "Label places", frame: "plain",
      numbers: [{ name: "n1", initial: 60, min: 20, max: 160 }],
      points: [
        { name: "O", x: 0, y: 0 }, { name: "A", x: -4, y: 0 }, { name: "B", x: 4, y: 0 }, { name: "Q", x: 4, y: 0 },
        { name: "P", from: "O", distance: 4, angle: "n1" },
      ],
      circles: [{ center: "O", radius: 4 }],
      segments: [{ from: "A", to: "B", label: "Diameter AB" }, { from: "A", to: "P" }, { from: "O", to: "P" }],
      angles: [{ at: "A", from: "B", to: "P", label: "Inscribed angle", show: "size" }, { at: "O", from: "B", to: "P", label: "Central angle", show: "size" }],
    },
  },
  // A point's name keeps off the axes: a point a little left of the y-axis and its mirror image, each with its
  // coordinates. At its usual spot (above right) A's name would be written across the y-axis.
  {
    id: "check-names-off-axes", labels: { n1: "x of A" }, language: "en-US", kind: "check: a point's name keeps off the axes",
    prompt: "(Browser check only.) A point close to the y-axis and its mirror image in it, each with its coordinates.",
    moves: "A moves across the y-axis; no axis runs through a name.",
    steps: [{ n1: -1 }, { n1: 1 }, { n1: 6 }],
    figure: {
      title: "Names off the axes", frame: "coordinates", x: { min: -10, max: 10 }, y: { min: -10, max: 10 },
      numbers: [{ name: "n1", initial: -3, min: -8, max: 8 }],
      points: [{ name: "A", x: "n1", y: 2, show_coordinates: true }, { name: "A′", x: "-n1", y: 2, show_coordinates: true }],
      segments: [{ from: "A", to: "A′" }],
    },
  },
  // Three names in a row beside the y-axis (review of OLL #146): moving the first off the axis must not push the
  // other two onto each other. A name moves only to a spot that covers nothing, and the others stay where they were.
  {
    id: "check-names-crowded-at-axis", labels: { n1: "step" }, language: "en-US", kind: "check: a name moves off an axis only onto a clear spot",
    prompt: "(Browser check only.) Three points in a row a little left of the y-axis, each with its coordinates.",
    moves: "Nothing moves; no name is written on another.",
    steps: [{ n1: 1 }],
    figure: {
      title: "Names in a row at an axis", frame: "coordinates", x: { min: -10, max: 10 }, y: { min: -10, max: 10 },
      numbers: [{ name: "n1", initial: 0, min: 0, max: 1 }],
      points: [
        { name: "Point A", x: -3.2, y: 7.1, show_coordinates: true }, { name: "Point B", x: -3.95, y: 7.1, show_coordinates: true },
        { name: "Point C", x: -5, y: 7.35, show_coordinates: true },
      ],
    },
  },
  // A right angle at the plot's right edge (review of OLL #146): the square is cut off there, and the part of it that
  // is not drawn does not move the corner's name.
  {
    id: "check-square-at-edge", labels: { n1: "step" }, language: "en-US", kind: "check: only the drawn part of a right-angle square moves a name",
    prompt: "(Browser check only.) A right angle whose corner is at the right edge of the picture.",
    moves: "Nothing moves; the corner's name stays above right.",
    steps: [{ n1: 1 }],
    figure: {
      title: "A right angle at the edge", frame: "coordinates", x: { min: -10, max: 10 }, y: { min: -10, max: 10 },
      numbers: [{ name: "n1", initial: 0, min: 0, max: 1 }],
      points: [
        { name: "A", x: 9.9, y: 1 }, { name: "B", x: 10, y: 1, hidden: true }, { name: "C", x: 9.9, y: 2, hidden: true },
        { name: "D", x: -6, y: -6 }, { name: "E", x: -2, y: -6, hidden: true }, { name: "F", x: -6, y: -2, hidden: true },
      ],
      angles: [{ at: "A", from: "B", to: "C", show: "mark" }, { at: "D", from: "E", to: "F", show: "mark" }],
    },
  },
];

export const figurePlace = { relation: "new_region" } as const;

export function buildExample(example: FigureExample): BuiltFigure {
  return buildFigure({ as: "figure", role: "main_visual", place: figurePlace, ...example.figure });
}

/** A lesson that draws the example's figure, declares its numbers (in degrees where a point is turned) and plays its steps. */
export function exampleLesson(example: FigureExample): AuthoringLesson {
  const built = buildExample(example);
  const variables = (example.figure.numbers ?? []).map((number) => ({
    as: number.name, initial: number.initial, min: number.min, max: number.max, label: example.labels?.[number.name] ?? number.name,
    ...(built.degree_numbers.includes(number.name) ? { unit: "°" } : {}),
    control: { kind: "slider", step: 1 },
  }));
  const beats = example.steps.map((values, index) => ({
    key: `step-${index + 1}`, say: example.language === "zh-CN" ? "看。" : "Look.",
    actions: Object.entries(values).map(([variable, value]) => ({ do: "animate", variable, value })),
  }));
  return {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: example.language, title: example.figure.title ?? example.id, goals: [example.prompt], ...(variables.length ? { variables } : {}) },
    steps: [{ key: "s", purpose: "Look at the figure", beats: [{ key: "b", say: example.language === "zh-CN" ? "这是图。" : "Here is the figure.", actions: built.actions }, ...beats] }],
    close: { summary: example.language === "zh-CN" ? "完。" : "Done.", focus: [built.whole] },
  } as unknown as AuthoringLesson;
}
