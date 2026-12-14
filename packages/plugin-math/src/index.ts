/**
 * The math subject plugin's shared layer (decision 0012): its manifest, its
 * Jev subject line, and recipe builders that turn neutral input into OLL
 * authoring actions. Coach (from a Lesson Plan) and Studio (from a recording)
 * both call these builders, so a recipe is written once. Part names are the
 * builder's; callers map any older names they saved.
 */
import type { AuthoringAction, Placement } from "../../core/src/index.js";

export { MATH_PLUGIN_MANIFEST } from "./manifest.js";
// How fast a lesson's demonstration plays on a tap card, one action at a time (owner, 2026-11-27).
export { DEMONSTRATION_HOLD_MS, DEMONSTRATION_SLOT_MS, DEMONSTRATION_STEP_MS, demonstrationStepMs } from "./demonstration-pace.js";

/** The plugin's choice in the Jev subject question, per language. */
export const MATH_SUBJECT_DESCRIPTION = {
  "zh-CN": "数学：数与运算、代数、函数与图像、几何、统计与概率",
  "en-US": "Mathematics: number, algebra, functions and graphs, geometry, statistics and probability",
} as const;

/**
 * The math plugin's choices in the Jev component question (decision 0012 revision 1), by Coach recipe ID:
 * one line per component, opening with what the learner sees. English for every lesson language: the probe
 * measured Chinese requests with these English lines (2026-11-28). plugin-subjects puts them in Coach's order.
 */
export const MATH_COMPONENT_LINES: Readonly<Record<string, string>> = {
  function_plot: "A flat graph of y = f(x) on x-y axes; changing a number in the formula reshapes the curve. Can mark intercepts, vertex, axis of symmetry, a slope triangle, domain and range, or a piecewise rule.",
  unit_circle_projection: "The unit circle with a point turning through an angle, its height (or across-distance) traced out as the sine (or cosine) wave: where sin and cos come from and why they repeat.",
  circle_polygon_bounds: "Estimating pi: a circle squeezed between inscribed and circumscribed regular polygons; as the sides increase, their perimeter-to-diameter ratios close in on pi from both sides.",
  circle_and_arc: "One circle with a radius and a central angle that opens and closes, showing the arc it cuts off: central angles, arcs, arc length, and degrees around a circle.",
  function_surface_with_section: "A 3D graph of z = f(x, y) to turn around, cut by a moving plane that shows the curve where they meet: two-variable functions, traces and level curves.",
  implicit_surface_with_section: "A 3D surface given by one equation in x, y and z (sphere, ellipsoid, cone, hyperboloid), cut by a plane square to an axis to show the slice: quadric surfaces and their cross-sections.",
  coordinate_circle: "A circle on x-y coordinate axes set by its center and radius: the equation (x - h)^2 + (y - k)^2 = r^2, and how changing the center or radius moves or resizes it.",
  rectangle_unit_square_array: "A rectangle tiled by unit squares in rows and columns (up to 8 a side): area by counting squares, length times width, square units, and area versus perimeter.",
  geometric_rearrangement: "Area proofs by moving pieces: four right triangles in a square proving the Pythagorean theorem, squares and rectangles making the square of a sum, or two right triangles forming a rectangle.",
  circle_area_rearrangement: "A circle cut into equal wedges and laid out alternately into a near-rectangle with base half the circumference and height the radius: why a circle's area is pi r squared.",
  // number_line and number_line_compare (decision 0013) are retired from Jev (decision 0039 §12): their questions go to
  // number_line_steps, number_line_skips and number_line_points.
  number_line_solution: "An inequality's solution set on a number line: open or closed endpoints with a ray or an interval, for x > a, a <= x < b, or an absolute-value inequality once solved.",
  number_line_rounding: "Rounding on a number line: the number placed between the two round numbers on either side, with the halfway mark, to see which is nearer (nearest hundred, ten, one, tenth or hundredth).",
  // Widened to one jump (decision 0039 §12); Coach reads it as math/number_line_steps@1 and as the legacy recipe.
  number_line_steps: "A number line with a path of one to four jumps, each its own amount: adding or subtracting on a line, tens then ones, getting to the next ten or whole first, or counting up to find a difference.",
  solid_3d: "Everyday 3D solids (cube, box, cylinder, cone, sphere, prism, pyramid) to turn around, one or two together: volume, surface area, faces, edges and vertices, nets, and horizontal slices.",
  base_ten_trade: "Base-ten blocks for grades 1-2: a pile of loose ones and tens (and hundreds) where ten ones are traded for one ten and ten tens for one hundred, until the pile reads as a two- or three-digit number.",
  place_value_chart: "A place-value chart with value disks for grades 4-5 (to millions and thousandths): build one number from its word name or expanded form, or pull it apart into what each digit is worth.",
  place_value_trade: "Column addition or subtraction on a place-value chart with disks, each carry or borrow a trade of ten for one: multi-digit numbers up to hundred-thousands, or decimals to hundredths.",
  make_ten: "Two ten frames for adding two one-digit numbers whose sum passes ten: part of one addend fills the other's frame to ten, so the sum becomes ten plus the rest (grade 1 make-ten strategy).",
  place_value_times_ten: "A place-value chart counting the same amount in a different unit: one of a place breaks into ten of the place to its right, ten join into one to its left; also 'ten times' or 'one tenth of'.",
  place_value_compare: "Two multi-digit whole numbers or decimals lined up place by place in one chart and compared digit by digit from the largest place, until the first different digit decides which is greater.",
  // The figure (decision 0030; Learn docs/INSTRUMENT_PLAN.md phase 1): named for figures built from points that none of the
  // fixed geometry cards above draws (Learn docs/instrument-plan/figure-scope.md, "Components already on").
  figure: "Points joined into a geometry figure on a grid or a plain page: segments, rays, lines, polygons, circles, arcs, angle marks and lengths measured live; angle facts, transformations, constructions.",
  // The two components built on the figure (the third track; Coach right_triangle_leg and point_mirror_in_axis, paid run 6,
  // switched on by the owner on 2026-12-04): the lines Coach's run 6 asked Jev with, but that the triangle's names no control
  // ("on a slider" became "that changes").
  right_triangle_leg: "A right triangle with a hypotenuse of fixed length and one known leg that changes, the other leg following: finding a missing leg with the Pythagorean theorem.",
  point_mirror_in_axis: "A point on x-y coordinate axes and its mirror image in the x-axis or the y-axis, moving together with both coordinates shown: reflection in an axis and how the coordinates change.",
  // Counters and groups (decision 0035 §8), verbatim: Jev's names; Coach reads each as its route B component
  // (math/ten_frame@1 and so on). Asked after every earlier line, so none moves. make_ten's line is unchanged.
  ten_frame: "Ten frames (or five frames) of counters for numbers up to 20, in two colours, some crossed out: counting, a number as ten and some more, the pairs that make ten, joining and taking away within 20.",
  // part_whole's line names the bar too (decision 0036 §10); it keeps its place.
  part_whole: "A part-whole diagram, as a number bond or a bar: a whole and two or three parts, with one number to find: splitting a number into parts, a missing part, and the related addition and subtraction facts.",
  equal_groups: "Equal groups of counters, in rings or as an array of rows and columns: multiplication as groups of one size, counting the counters group by group, and an array turned to show the factors can swap.",
  share: "Counters shared equally into groups, one at a time or a group at a time, with any left over set apart: division as sharing or as grouping, remainders, odd and even, and a fraction of a set.",
  // Tape diagrams, bar models and ratio tables (decision 0036 §10), verbatim: asked after every earlier line, so none
  // moves. The 0.12 floor is read again after the Jev check (paid; the owner's go-ahead first).
  compare_bars: "Two bars lined up at the left, with the difference between them marked: comparing two amounts, how many more or fewer, how much longer or shorter, and finding one amount from the other.",
  unit_bars: "Bars made of equal units, with one value known: a fraction or percent of an amount, sharing a quantity equally, dividing in a ratio, and one amount as a number of times another.",
  ratio_table: "A ratio table or a double number line of equivalent pairs: equivalent ratios, unit rates and unit prices, converting units, scale drawings and maps, and scaling a proportional relationship.",
  // Fraction models (decision 0037 §10), verbatim: asked after every earlier line. fraction_model's line (decision
  // 0021) is gone: the card is retired (§1), so Jev is no longer asked about it.
  fraction_parts: "One fraction as equal parts of a bar, circle or rectangle, some shaded: naming fractions, unit fractions, fractions of one or more wholes, mixed numbers, and each part cut again for equal fractions.",
  fraction_strips: "Two to four fractions on strips of the same whole, one above another: comparing and ordering fractions, equivalent fractions, and fractions recut to a common unit.",
  hundred_grid: "A ten-by-ten grid of hundredths with some squares shaded: hundredths and tenths as fractions and decimals, decimals and percents of one whole, and amounts over one whole on a second grid.",
  // The number line family (decision 0039 §12), verbatim: asked after every earlier line.
  number_line_skips: "A number line with equal jumps from a start: skip counting, repeated addition and multiplication, division as how many jumps fit, and counting on in equal fraction or decimal steps.",
  number_line_points: "Several numbers as points on a line: placing, comparing and ordering whole numbers, fractions, decimals or negatives, the gaps between them or distance from zero, and a closer look between two ticks.",
  number_line_names: "One point on a number line with several names: equivalent fractions on lines cut into different parts, a fraction as a decimal or percent, and improper fractions as mixed numbers.",
  // Clocks, time lines and coins (decision 0040 §10), verbatim: asked after every earlier line. No line names making
  // change (a number line's counting up) or turns and angles (the figure).
  clock: "An analogue clock with hour and minute hands, and the time as digits or words: reading and setting times to the hour, half hour, five minutes or minute, a.m. and p.m., and 12- or 24-hour time.",
  // math/time_line@1's line, named clock_duration (owner, 2026-12-11): under the name time_line Jev reached
  // history-year questions with every wording tried; under clock_duration this wording clears them (the name test).
  clock_duration: "A day's clock times in hours and minutes: a start, a wait (55 min, 1 h 10 min) and an end, jumping to the next hour then the minutes, across noon or midnight; clock times only, not years.",
  coins: "Coins and notes of one currency (US, Chinese or British money): counting a set, making an amount, trading a coin for smaller ones, and writing an amount both in cents and in dollars.",
  // Measuring tools (decision 0041 §10 and §19), verbatim: asked after every earlier line. Reworded after the first Jev
  // check (owner, 2026-12-11): the scale line drew pan-balance questions; the rewording drops "scale" and "how much longer
  // one is" and names the numbers each card is drawn from.
  ruler: "A ruler in cm or inches with one or two objects laid along it at given marks: a length from any starting mark, the difference of two measured lengths, two lengths joined, and reading between marks.",
  scale_reading: "A measuring jug, a dial with a pointer, a thermometer or a straight strip of numbered marks: reading the number shown between marks, and the change between two readings, in metric or US units.",
  protractor: "A protractor with inner and outer scales laid on an angle's two arms: measuring an angle with it or drawing one of given degrees, reading the scale that starts on the first arm, and reflex angles.",
  // Algebra and area (decision 0042 §11), verbatim: asked after every earlier line, so none moves. Reworded after the Jev
  // check (owner, 2026-12-12): products and factorising "with algebra tiles" went to algebra_tiles, which cannot multiply;
  // the area model's line now names its algebra tiles, and algebra_tiles' its rows.
  area_model: "A rectangle split by the parts of two factors, drawn as a grid, unit squares or algebra tiles: products and partial products of numbers or of terms in x and y, division strip by strip, factorising.",
  fraction_product: "A fraction times a fraction on a unit square cut both ways (the overlap is the product), or a fraction of a fraction on a bar; a fraction shared into equal parts.",
  algebra_tiles: "Algebra tiles laid in rows for one or two expressions: x², x and unit tiles, negatives in a second colour; like terms collected, zero pairs removed, expressions added or subtracted.",
  balance: "A pan balance with unknown boxes, unit weights and numbered blocks on each pan: level or tipped, the box's value that levels it, and the same step on both pans to solve.",
  // Probability and sets (decision 0043 §10): asked after every earlier line, so none moves.
  chance: "A spinner, bag of counters, die or coin: an event's probability as a fraction, two devices compared, a draw without replacement, or repeated trials.",
  sample_space: "Outcomes of two or three stages as a grid or a tree: every outcome listed and counted, an event's outcomes marked, its probability, conditional.",
  venn: "A Venn or Carroll diagram sorting up to twenty given items into one to three overlapping or nested sets: numbers by factors or multiples, shapes by properties.",
  two_way: "A two-way table, or a two-circle Venn, of counts: missing counts filled in; the probability of and, or, not, or of one row or column as the whole.",
};

/** A lesson number driving a recipe, as the caller's OLL expression. */
export interface BuilderNumber {
  /** OLL expression for the value, such as "theta" or "round(n1)". */
  expression: string;
  /** The value when the lesson starts, in the recipe's own unit. */
  initial: number;
  min?: number;
  max?: number;
}

export interface BuiltRecipe {
  actions: AuthoringAction[];
  /** The node a reference to the whole recipe points at. */
  whole: string;
  /** Logical part name to OLL reference ("node" or "node#fragment"). */
  parts: Record<string, string>;
}

// ---------------------------------------------------------------- unit circle

export interface UnitCircleInput {
  /** Node alias the caller chose. With a graph, the circle and graph are `${as}-circle` and `${as}-plot`, grouped as `as`. */
  as: string;
  role: string;
  place: Placement | Record<string, unknown>;
  /**
   * The angle in radians. `variable` is the OLL variable the moving point
   * drags; `expression` is the angle as an expression of it (for example a
   * degree variable scaled to radians). Without it the point is fixed.
   */
  angle?: BuilderNumber & { variable: string };
  /** The fixed angle in radians when there is no angle number. Default π/3. */
  fixed_angle?: number;
  text: {
    title?: string;
    /** Label of the moving point. Default "P(cos θ, sin θ)". */
    point_label?: string;
    radius_label?: string;
    foot_label?: string;
  };
  /** Also draw the sin or cos graph, linked and grouped with the circle. */
  graph?: {
    projection: "sin" | "cos";
    title: string;
    link_label: string;
    group_label: string;
  };
}

export const UNIT_CIRCLE_PART_IDS = {
  unit_circle: "unit-circle",
  moving_point: "moving-point",
  projection_foot: "projection-foot",
  radius: "radius",
  projection_line: "projection",
  angle: "angle",
  origin: "origin",
} as const;

export function buildUnitCircle(input: UnitCircleInput): BuiltRecipe {
  const theta = input.angle ? input.angle.initial : input.fixed_angle ?? Math.PI / 3;
  const variable = input.angle?.variable;
  const angleExpression = input.angle?.expression;
  const circle = input.graph ? `${input.as}-circle` : input.as;
  const geometry: Record<string, unknown> = {
    ...(input.text.title !== undefined ? { title: input.text.title } : {}),
    axes: {
      x: { min: -1.25, max: 1.25, label: "x" },
      y: { min: -1.25, max: 1.25, label: "y" },
      equal_scale: true,
    },
    points: [
      { as: "origin", x: 0, y: 0, label: "O" },
      {
        as: "moving-point",
        x: Math.cos(theta),
        y: Math.sin(theta),
        label: input.text.point_label ?? "P(cos θ, sin θ)",
        ...(variable ? { interaction: { kind: "angle_control", variable, center: "origin" } } : {}),
      },
      { as: "projection-foot", x: Math.cos(theta), y: 0, ...(input.text.foot_label !== undefined ? { label: input.text.foot_label } : {}) },
    ],
    circles: [{ as: "unit-circle", center: "origin", radius: 1, label: "r = 1" }],
    segments: [
      { as: "radius", from: "origin", to: "moving-point", ...(input.text.radius_label !== undefined ? { label: input.text.radius_label } : {}), style: "solid" },
      { as: "projection", from: "moving-point", to: "projection-foot", style: "projection", label: "sin θ" },
    ],
    arcs: [{ as: "angle", center: "origin", radius: 0.28, start_angle: 0, end_angle: theta, label: "θ" }],
    ...(angleExpression ? {
      bindings: [
        { target: "moving-point.x", expression: `cos(${angleExpression})` },
        { target: "moving-point.y", expression: `sin(${angleExpression})` },
        { target: "projection-foot.x", expression: `cos(${angleExpression})` },
        { target: "angle.end_angle", expression: angleExpression },
      ],
    } : {}),
  };
  const circleParts = {
    unit_circle: `${circle}#unit-circle`,
    moving_point: `${circle}#moving-point`,
    radius: `${circle}#radius`,
    projection_line: `${circle}#projection`,
  };
  if (!input.graph) {
    return {
      actions: [{ do: "write", as: circle, kind: "geometry", role: input.role, content: geometry, place: input.place } as AuthoringAction],
      whole: circle,
      parts: { whole: circle, ...circleParts, ...(variable ? { primary_control: `${circle}#moving-point` } : {}) },
    };
  }
  const { projection, title, link_label, group_label } = input.graph;
  const plot = `${input.as}-plot`;
  const plotContent: Record<string, unknown> = {
    title,
    axes: {
      x: { min: input.angle?.min ?? 0, max: input.angle?.max ?? Math.PI * 2, label: "θ" },
      y: { min: -1.2, max: 1.2, label: "y" },
    },
    curves: [{ as: "primary-curve", expression: `${projection}(x)`, label: `y = ${projection}(x)` }],
    points: [{ as: "moving-point", x: theta, y: Math[projection](theta), label: `P(θ, ${projection}(θ))` }],
    ...(angleExpression ? {
      bindings: [
        { target: "moving-point.x", expression: angleExpression },
        { target: "moving-point.y", expression: `${projection}(${angleExpression})` },
      ],
    } : {}),
  };
  return {
    actions: [
      { do: "write", as: circle, kind: "geometry", role: input.role, content: geometry, place: input.place },
      { do: "write", as: plot, kind: "plot", role: input.role, content: plotContent, place: { relation: "right_of", anchor: circle, gap: "normal" } },
      { do: "connect", as: `${input.as}-link`, from: circle, to: plot, relation: "maps_to", label: link_label },
      { do: "group", as: input.as, role: input.role, label: group_label, members: [circle, plot] },
    ] as AuthoringAction[],
    whole: input.as,
    parts: {
      whole: input.as,
      ...circleParts,
      primary_curve: `${plot}#primary-curve`,
      ...(variable ? { primary_control: `${circle}#moving-point` } : {}),
    },
  };
}

// ------------------------------------------------------- regular polygons

export interface CirclePolygonsInput {
  as: string;
  role: string;
  place: Placement | Record<string, unknown>;
  radius: number;
  /** The side count: a number (driven by `expression`) or a fixed count. */
  sides: BuilderNumber | number;
  /** Also draw the circumscribed polygon, for perimeter bounds on π. */
  circumscribed: boolean;
  text: {
    title?: string;
    inscribed_label: string;
    circumscribed_label?: string;
    caption?: string;
  };
}

export const CIRCLE_POLYGON_PART_IDS = {
  center: "center",
  circle: "circle",
  inscribed_polygon: "inscribed",
  circumscribed_polygon: "circumscribed",
} as const;

export function buildCirclePolygons(input: CirclePolygonsInput): BuiltRecipe {
  const { radius } = input;
  const driven = typeof input.sides === "number" ? undefined : input.sides;
  const sides = typeof input.sides === "number" ? input.sides : input.sides.initial;
  // The outer polygon fits even at the smallest permitted side count.
  const extent = input.circumscribed
    ? radius / Math.cos(Math.PI / (driven?.min ?? sides)) * 1.18
    : radius * 1.3;
  const polygon = (as: "inscribed" | "circumscribed", label: string | undefined) => ({
    as, center: "center", radius, sides, relation: as,
    ...(input.circumscribed ? { tone: as === "inscribed" ? "primary" : "accent" } : {}),
    label, show_measurements: true,
  });
  const content: Record<string, unknown> = {
    ...(input.text.title !== undefined ? { title: input.text.title } : {}),
    axes: { x: { min: -extent, max: extent, label: "x" }, y: { min: -extent, max: extent, label: "y" }, equal_scale: true },
    points: [{ as: "center", x: 0, y: 0, label: "O" }],
    circles: [{ as: "circle", center: "center", radius, label: `r = ${radius}` }],
    regular_polygons: [
      polygon("inscribed", input.text.inscribed_label),
      ...(input.circumscribed ? [polygon("circumscribed", input.text.circumscribed_label)] : []),
    ],
    ...(input.text.caption !== undefined ? { caption: input.text.caption } : {}),
    ...(driven ? { bindings: [
      { target: "inscribed.sides", expression: driven.expression },
      ...(input.circumscribed ? [{ target: "circumscribed.sides", expression: driven.expression }] : []),
    ] } : {}),
  };
  return {
    actions: [{ do: "write", as: input.as, kind: "geometry", role: input.role, content, place: input.place } as AuthoringAction],
    whole: input.as,
    parts: {
      whole: input.as,
      circle: `${input.as}#circle`,
      inscribed_polygon: `${input.as}#inscribed`,
      ...(input.circumscribed ? { circumscribed_polygon: `${input.as}#circumscribed` } : {}),
      primary_control: input.as,
    },
  };
}


// -------------------------------------------------------------- function plot

/** The curve name of curve `index` (0-based): the first is the primary curve. */
export const functionCurveId = (index: number) => (index === 0 ? "primary-curve" : `curve-${String(index + 1).padStart(2, "0")}`);

/**
 * Substitutes x in the primary curve with an expression. A plain variable or
 * non-negative number is inserted as it is; anything else is parenthesized so
 * x^2 at "theta+1" stays (theta+1)^2.
 */
function substituteX(expression: string, value: string): string {
  const atomic = /^(?:[A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?)$/.test(value);
  return expression.replace(/\bx\b/gu, atomic ? value : `(${value})`);
}

export interface FunctionPlotInput {
  as: string;
  role: string;
  place: Placement | Record<string, unknown>;
  title?: string;
  /** Axes as the plot shows them; the caller decides the viewport. */
  axes: Record<string, unknown>;
  /** Curves in order; the first is the primary curve the points follow. */
  curves: Array<Record<string, unknown> & { expression: string }>;
  /**
   * Points that move along the primary curve: x follows `x_expression`, y is
   * the primary curve at that x. Two points are A and B of a secant.
   */
  samples?: Array<{ x: number; y: number; label: string; x_expression: string }>;
  /** Fixed-x points whose y follows the primary curve as its parameters change (slope references). */
  references?: Array<{ x: number; y: number; label: string }>;
}

export const FUNCTION_PLOT_POINT_IDS = { samples: ["moving-point", "second-point"], references: ["reference-a", "reference-b"] } as const;

export function buildFunctionPlot(input: FunctionPlotInput): BuiltRecipe {
  const primary = input.curves[0]!.expression;
  const content: Record<string, unknown> = {
    ...(input.title !== undefined ? { title: input.title } : {}),
    axes: input.axes,
    // The builder names the curves; a caller's own "as" is ignored so the part names stay true.
    curves: input.curves.map(({ as: _ignored, ...curve }, index) => ({ as: functionCurveId(index), ...curve })),
  };
  if (input.samples?.length) {
    content.points = input.samples.map((sample, index) => ({ as: FUNCTION_PLOT_POINT_IDS.samples[index], x: sample.x, y: sample.y, label: sample.label }));
    content.bindings = input.samples.flatMap((sample, index) => {
      const point = FUNCTION_PLOT_POINT_IDS.samples[index];
      // A point dragged to where the curve has no value (a pole such as x = -1 on 2/(x + 1)) hides there
      // instead of failing the lesson; its x is the slider's value, always defined.
      return [{ target: `${point}.x`, expression: sample.x_expression },
        { target: `${point}.y`, expression: substituteX(primary, sample.x_expression), hide_when_undefined: true }];
    });
    if (input.samples.length === 2) content.measurement = "secant";
  } else if (input.references?.length) {
    content.points = input.references.map((reference, index) => ({ as: FUNCTION_PLOT_POINT_IDS.references[index], x: reference.x, y: reference.y, label: reference.label }));
    content.bindings = input.references.map((reference, index) => ({ target: `${FUNCTION_PLOT_POINT_IDS.references[index]}.y`, expression: substituteX(primary, String(reference.x)) }));
    content.measurement = "secant";
    content.sample_input = "fixed_x";
  }
  return {
    actions: [{ do: "write", as: input.as, kind: "plot", role: input.role, content, place: input.place } as AuthoringAction],
    whole: input.as,
    parts: {
      whole: input.as,
      primary_curve: `${input.as}#primary-curve`,
      ...(input.samples?.length ? { moving_point: `${input.as}#moving-point` } : {}),
    },
  };
}

export {
  SOLID_PAIR_CAMERA, SOLID_SCENE_CAMERA, baseCorners, boxFaces, buildSolid, compositeHeight, describeSolid, centredBaseCorners, regularRadius, solidNetXReach, solidObjects, solidUnfolds, solidXReach, solidZRange,
  type BoxFaceNames, type CompositeSolid, type Solid, type SolidBase, type SolidSceneInput, type SolidShape,
} from "./solids.js";
export {
  exactNumber, integerSqrt, quantityText, solidHasMeasure, solidMeasures, solidMeasuresText,
  type Fraction, type SolidMeasureKind, type SolidMeasures, type SolidQuantity,
} from "./solid-measures.js";
import { buildSolid } from "./solids.js";

export {
  buildCircleAndArc, buildCircleAreaRearrangement, buildCoordinateCircle, buildGeometricRearrangement, buildUnitSquareArray,
  type CircleAndArcInput, type CircleAreaInput, type CoordinateCircleInput, type GeometricRearrangementInput, type Translate, type UnitSquareArrayInput,
} from "./geometry.js";
export {
  REARRANGEMENT_CONSTRUCTIONS, REARRANGEMENT_FACTS, rearrangementRecipe,
  type RearrangementConstruction, type RearrangementRecipe, type RigidPose,
} from "./rearrangement.js";
import { buildCircleAndArc, buildCircleAreaRearrangement, buildCoordinateCircle, buildGeometricRearrangement, buildUnitSquareArray } from "./geometry.js";
// The figure: points, segments, rays, lines, polygons, circles, arcs and angle marks from typed values (decision 0030).
export {
  FIGURE_FRAMES, FIGURE_LIMITS, buildFigure,
  type BuiltFigure, type FigureAngle, type FigureAppears, type FigureArc, type FigureAxis, type FigureCircle, type FigureFrame,
  type FigureInput, type FigureLessonNumber, type FigureMove, type FigurePoint, type FigurePolygon, type FigureSegment, type FigureValue,
} from "./figure-builder.js";
import { buildFigure } from "./figure-builder.js";

export {
  SURFACE_SCENE_CAMERA, buildCubeWithSection, buildFunctionSurface, buildImplicitSurface,
  type FunctionSurfaceInput, type ImplicitSurfaceInput, type SectionInput,
} from "./surfaces.js";
export {
  buildImplicitSurfaceObject, implicitSurfaceDomain,
  type ImplicitSurfaceDomain, type ImplicitSurfaceObject, type Scene3dRange,
} from "./scene3d-surfaces.js";
import { buildCubeWithSection, buildFunctionSurface, buildImplicitSurface } from "./surfaces.js";

/** The math plugin's recipe builders, by recipe name. */
import { buildNumberLine } from "./number-line-builder.js";
import { buildFractionModel } from "./fraction-model-builder.js";
import { buildBaseTenTrade } from "./base-ten-trade-builder.js";
import { buildPlaceValueChart } from "./place-value-chart-builder.js";
import { buildPlaceValueTrade } from "./place-value-trade-builder.js";
import { buildMakeTen } from "./make-ten-builder.js";
import { buildPlaceValueTimesTen } from "./place-value-times-ten-builder.js";
import { buildPlaceValueCompare } from "./place-value-compare-builder.js";
export { buildNumberLine, type BuilderValue, type BuiltNumberLine, type DrivenValue, type NumberLineInput } from "./number-line-builder.js";
export * from "./number-line.js";
export * from "./number-line-form.js";
export * from "./number-line-solution-component.js";
// Counters and groups (decision 0035).
export * from "./counters-common.js";
export * from "./ten-frame-component.js";
export * from "./part-whole-component.js";
export * from "./equal-groups-component.js";
export * from "./share-component.js";
export * from "./counters-plan.js";
export { renderCounters, countersName, COUNTERS_WORDS, TAPE_WORDS, FRACTION_WORDS, type CountersViewContext } from "./counters-view.js";
// Fraction models (decision 0037).
export * from "./fraction-common.js";
export * from "./fraction-parts-component.js";
export * from "./fraction-strips-component.js";
export * from "./hundred-grid-component.js";
// The number line family (decision 0039).
export { NUMBER_LINE_COMPONENTS_PLUGIN_VERSION, NUMBER_LINE_UNITS } from "./number-line-common.js";
export * from "./number-line-steps-component.js";
export * from "./number-line-skips-component.js";
export * from "./time-common.js";
export * from "./clock-component.js";
export * from "./time-line-component.js";
export * from "./coins-component.js";
export * from "./time-coins-plan.js";
export { TIME_COINS_WORDS, timeWordsSource } from "./time-coins-view.js";
// Measuring tools (decision 0041).
export * from "./measure-common.js";
export * from "./ruler-component.js";
export * from "./ruler-plan.js";
export { RULER_WORDS, rulerMeasure } from "./ruler-view.js";
export * from "./scale-reading-component.js";
export * from "./scale-plan.js";
export { SCALE_WORDS, SCALE_UNIT_WORDS, unitWords } from "./scale-view.js";
export * from "./protractor-component.js";
export * from "./protractor-plan.js";
export { PROTRACTOR_WORDS, kindWords, protractorReadout } from "./protractor-view.js";
// Algebra and area (decision 0042).
export * from "./algebra-terms.js";
export * from "./tiles-plan.js";
export { TILES_WORDS } from "./tiles-view.js";
export * from "./area-model-component.js";
export * from "./area-model-plan.js";
export { AREA_MODEL_WORDS } from "./area-model-view.js";
export * from "./algebra-tiles-component.js";
export * from "./algebra-tiles-plan.js";
export { ALGEBRA_TILES_WORDS } from "./algebra-tiles-view.js";
// Algebra and area (decision 0042): the fraction product.
export * from "./fraction-product-component.js";
export * from "./fraction-product-plan.js";
export { FRACTION_PRODUCT_WORDS, FRACTION_PRODUCT_BAR_CUT_MIN } from "./fraction-product-view.js";
// Algebra and area (decision 0042): the balance.
export * from "./balance-component.js";
export * from "./balance-plan.js";
export { BALANCE_WORDS, balanceAnswer } from "./balance-view.js";
// Probability and sets (decision 0043).
export * from "./chance-component.js";
export * from "./chance-plan.js";
export { CHANCE_WORDS } from "./chance-view.js";
export * from "./sample-space-component.js";
export * from "./sample-space-plan.js";
export { SAMPLE_SPACE_WORDS } from "./sample-space-view.js";
export * from "./venn-component.js";
export * from "./venn-plan.js";
export { VENN_WORDS } from "./venn-view.js";
export * from "./two-way-component.js";
export * from "./two-way-plan.js";
export { TWO_WAY_WORDS } from "./two-way-view.js";
export * from "./number-line-points-component.js";
export * from "./number-line-names-component.js";
export * from "./fraction-plan.js";
// Tape diagrams, bar models and ratio tables (decision 0036).
export * from "./tape-common.js";
export * from "./compare-bars-component.js";
export * from "./unit-bars-component.js";
export * from "./ratio-table-component.js";
export * from "./tape-plan.js";
export { tapeShown } from "./tape-view.js";
// Function-plot derivations shared by Coach and Studio (decision 0018): marks, domain and range bars.
export * from "./plot-tokens.js";
export { PLOT_MARKS, markParts, polynomialOf, type MarkPart, type PlotMark } from "./plot-marks.js";
export { formulaBars, pieceBars, type AxisBar, type SignCheck } from "./plot-domain-range.js";
export { intervalOf, signOf, type Interval } from "./interval.js";
export { renderNumberLine, planNumberLineCard, numberLineZoomControl, numberLineZoomable, NUMBER_LINE_VIEW_WIDTH, type NumberLineCardPlan, type NumberLineViewContext, type NumberLineZoomControl } from "./number-line-view.js";
// The fraction model (decision 0021, amended).
export * from "./fraction-model.js";
export { buildFractionModel, type BuiltFractionModel, type FractionModelInput } from "./fraction-model-builder.js";
export { renderFractionModel } from "./fraction-model-view.js";
// Trading tens and ones (decision 0023).
export * from "./base-ten-trade.js";
export { buildBaseTenTrade, type BuiltBaseTenTrade, type BaseTenTradeInput } from "./base-ten-trade-builder.js";
export { renderBaseTenTrade, type BaseTenTradeViewContext } from "./base-ten-trade-view.js";
// How to work a tapped card, by its kind.
export { cardHowTo } from "./card-how-to.js";
// The place-value chart (decision 0025).
export * from "./place-value-chart.js";
export { buildPlaceValueChart, type BuiltPlaceValueChart, type PlaceValueChartInput } from "./place-value-chart-builder.js";
export { renderPlaceValueChart, updatePlaceValueChart, type PlaceValueChartViewContext } from "./place-value-chart-view.js";
// Adding and subtracting on the place-value chart, drawn as the written column method (decision 0026).
export * from "./place-value-trade.js";
export { buildPlaceValueTrade, type BuiltPlaceValueTrade, type PlaceValueTradeInput } from "./place-value-trade-builder.js";
export { renderPlaceValueTrade, updatePlaceValueTrade, type PlaceValueTradeViewContext } from "./place-value-trade-view.js";
// Making ten to add on two ten frames (decision 0027).
export * from "./make-ten.js";
export { buildMakeTen, type BuiltMakeTen, type MakeTenInput } from "./make-ten-builder.js";
export { renderMakeTen, updateMakeTen, type MakeTenViewContext } from "./make-ten-view.js";
// Ten of one place make one of the next: an amount counted in another unit (decision 0028).
export * from "./place-value-times-ten.js";
export { buildPlaceValueTimesTen, type BuiltPlaceValueTimesTen, type PlaceValueTimesTenInput } from "./place-value-times-ten-builder.js";
export { renderPlaceValueTimesTen, updatePlaceValueTimesTen, type PlaceValueTimesTenViewContext } from "./place-value-times-ten-view.js";
// Comparing two numbers by place, from the largest place down (decision 0029).
export * from "./place-value-compare.js";
export { buildPlaceValueCompare, type BuiltPlaceValueCompare, type PlaceValueCompareInput } from "./place-value-compare-builder.js";
export { PLACE_VALUE_COMPARE_QUICK_MS, renderPlaceValueCompare, updatePlaceValueCompare, type PlaceValueCompareViewContext } from "./place-value-compare-view.js";

export const MATH_BUILDERS = {
  function_plot: buildFunctionPlot,
  number_line: buildNumberLine,
  fraction_model: buildFractionModel,
  base_ten_trade: buildBaseTenTrade,
  place_value_chart: buildPlaceValueChart,
  place_value_trade: buildPlaceValueTrade,
  make_ten: buildMakeTen,
  place_value_times_ten: buildPlaceValueTimesTen,
  place_value_compare: buildPlaceValueCompare,
  figure: buildFigure,
  circle_and_arc: buildCircleAndArc,
  coordinate_circle: buildCoordinateCircle,
  rectangle_unit_square_array: buildUnitSquareArray,
  circle_area_rearrangement: buildCircleAreaRearrangement,
  geometric_rearrangement: buildGeometricRearrangement,
  cube_with_section: buildCubeWithSection,
  function_surface_with_section: buildFunctionSurface,
  implicit_surface_with_section: buildImplicitSurface,
  solid_3d: buildSolid,
  unit_circle_projection: buildUnitCircle,
  circle_polygon_bounds: buildCirclePolygons,
} as const;
