/**
 * The figure (decision 0030): one instrument for points, segments, rays, lines, polygons, circles, arcs and angle
 * marks, on a numbered coordinate plane, a plain grid or a plain page. The author (the model, or Studio) writes the
 * figure as typed values: points by coordinates, by a distance and an angle from another point, or as the image of
 * another point under a slide, a turn, a reflection or a scale. A coordinate, a distance, an angle or a factor is a
 * number or a formula in the lesson numbers. Angles are in degrees, counter-clockwise from the right.
 *
 * The builder writes a `geometry` card: derived points become formulas in the lesson numbers (a binding cannot read
 * another binding), degrees become radians, and a plain figure's frame is fitted to every place its points reach.
 * Every length and angle shown is computed by the player from the figure as it stands, never written here. A crossing
 * or an arc through points is computed here when nothing it reads moves; when a lesson number moves it, it is written
 * as a construction the player computes from the figure as it stands (amendment 2), as no formula could follow it.
 * Amendment 3: a point given from another may instead keep its distance or its angle and lie on a line or a circle the
 * figure draws; the builder places it where the two meet (a new construction where a line meets a circle).
 *
 * Limits keep every figure inside the kind's caps: at most 12 points, 8 circles and arcs and 16 other parts (64
 * bindings: 2 per moving point, at most 3 per circle or arc), formulas of at most 32 characters, and derived points
 * one step from points given by coordinates (a slide or a scale may also take a point at a distance and angle), so
 * no written formula passes the 256 characters a binding allows.
 */
import type { AuthoringAction, Placement } from "../../core/src/index.js";
import { compileMathExpression, referencedMathVariables, type CompiledMathExpression } from "../../core/src/math-expression.js";
import { geometryArcThrough, geometryCirclesCrossing, geometryLineCircleCrossing, geometryLinesCrossing } from "../../core/src/geometry-constructions.js";

export const FIGURE_LIMITS = { points: 12, circles_and_arcs: 8, other_parts: 16, formula_length: 32, numbers: 4 } as const;
export const FIGURE_FRAMES = ["coordinates", "grid", "plain"] as const;
export type FigureFrame = typeof FIGURE_FRAMES[number];

/** A number, or a formula in the lesson numbers (at most 32 characters). */
export type FigureValue = number | string;
export interface FigureLessonNumber { name: string; initial: number; min: number; max: number }
/** The part is shown once the lesson number reaches `from`. */
export interface FigureAppears { number: string; from: number }
interface PointCommon { name: string; label?: string; hidden?: boolean; show_coordinates?: boolean; appears?: FigureAppears }
export type FigurePoint =
  | (PointCommon & { x: FigureValue; y: FigureValue })
  | (PointCommon & FigureFromPoint)
  | (PointCommon & { image_of: string; move: FigureMove })
  | (PointCommon & { crossing: FigureCrossing });
/**
 * A point given from another (`from`): at a distance and an angle (degrees, counter-clockwise from the right), or
 * (amendment 3) at one of them and where it lies (`on_line`, two points on the line; `on_circle`, the center of a circle
 * the figure draws). With `angle_from`, the angle is the angle at `from` between the ray toward `angle_from` and the ray
 * toward this point, opening on the `side` of the first ray ("left", counter-clockwise, or "right"; unwritten, the side
 * where the point has a place at the numbers' starts, left first), between 0° and 180°: the angle the figure shows there.
 * A distance and `on_line` is a point that keeps its distance from a moving point while it lies on the line (a ladder's
 * top on its wall): of the two places, the one between the line's two points at the numbers' starts (else the one nearer
 * their middle), whatever order they are named in. A distance and `on_circle` meet two circles, on the `side` of the line
 * from `from` to the circle's center (unwritten, as for an angle). An angle and `on_circle`: where the angle's arm, leaving `from`, meets the circle.
 * A line is two points on it, or one point and the line's direction (`line_angle`, degrees counter-clockwise from the
 * right; owner, 2026-12-02, paid run 4: a track the figure draws with one point only, such as a side from a corner). The
 * direction also picks the place: a distance meets such a line at the place farther along it.
 */
export interface FigureFromPoint {
  from: string;
  distance?: FigureValue;
  angle?: FigureValue;
  angle_from?: string;
  side?: "left" | "right";
  on_line?: [string, string] | [string];
  line_angle?: FigureValue;
  on_circle?: string;
}
/**
 * Where two parts cross (amendment 1): two circles (compass marks), the point on the `side` of the line from the first
 * centre to the second ("left" is counter-clockwise from it); or two lines, each through two points. Computed here when
 * the parts are fixed, by the player when a lesson number moves them (amendment 2).
 */
export interface FigureCrossing {
  circles?: [{ center: string; radius: FigureValue }, { center: string; radius: FigureValue }];
  side?: "left" | "right";
  lines?: [[string, string], [string, string]];
}
export type FigureMove =
  | { slide: [FigureValue, FigureValue] }
  | { turn: FigureValue; about: string }
  | { reflect: [string, string] }
  | { scale: FigureValue; about: string };
export interface FigureSegment { from: string; to: string; kind?: "segment" | "ray" | "line"; dashed?: boolean; show_length?: boolean; label?: string; appears?: FigureAppears }
export interface FigurePolygon { corners: string[]; label?: string; appears?: FigureAppears }
export interface FigureCircle { center: string; radius?: FigureValue; through?: string; label?: string; appears?: FigureAppears }
/** An arc by its radius and its ends in degrees, or (amendment 1) through one or two points: the radius and the ends are computed (amendment 2: by the player when the points move). */
export interface FigureArc { center: string; radius?: FigureValue; from?: FigureValue; to?: FigureValue; through?: string[]; label?: string; appears?: FigureAppears }
export interface FigureAngle { at: string; from: string; to: string; show: "mark" | "size"; label?: string; appears?: FigureAppears }
export interface FigureAxis { min: number; max: number; label?: string }

export interface FigureInput {
  as: string;
  role: string;
  place: Placement | Record<string, unknown>;
  title?: string;
  frame: FigureFrame;
  /** The plane's ranges, for a coordinate plane or a grid. A plain figure is fitted to its points. */
  x?: FigureAxis;
  y?: FigureAxis;
  length_unit?: string;
  /**
   * A revision's frame (amendment 1, review of #139): the axes the figure was drawn with. A plain figure keeps them and
   * grows only where a new part reaches past them, so parts already on the board do not move.
   */
  keep_axes?: { x: { min: number; max: number }; y: { min: number; max: number } };
  numbers?: FigureLessonNumber[];
  points: FigurePoint[];
  segments?: FigureSegment[];
  polygons?: FigurePolygon[];
  circles?: FigureCircle[];
  arcs?: FigureArc[];
  angles?: FigureAngle[];
}

export interface BuiltFigure {
  actions: AuthoringAction[];
  whole: string;
  parts: Record<string, string>;
  /** Lesson numbers the learner turns by dragging a point: declare them in degrees (unit "°"). */
  degree_numbers: string[];
  /**
   * The written segments (their indices) whose two ends are at one place at the starting values and every sampled value:
   * drawn, they show nothing but a label (paid run 4's FIG-08: an added diameter PD with D written where P was). The
   * author decides what to do with them (Coach leaves an added one out).
   */
  coincident_segments: number[];
  /**
   * Each written point that is at an earlier point's place at the starting values and every sampled value, with that
   * earlier point (indices into `points`): drawn, its name sits on the other's (paid run 4's FIG-08: D written where P
   * was, its label over P's and the angle's). The author decides what to do with them (Coach leaves out an added one
   * that nothing kept uses).
   */
  coincident_points: Array<{ point: number; with: number }>;
}

class FigureError extends Error {
  constructor(path: string, message: string) { super(`figure ${path}: ${message}`); this.name = "FigureError"; }
}

type Source = "coordinates" | "polar" | "image" | "construction";
type Place = [number, number];
/**
 * A crossing the player computes (amendment 2): of two lines through four points, or of two circles; amendment 3: of a
 * line through two points and a circle, the crossing farther along the line ("forward"), on the ray from its first point
 * for an angle's arm.
 */
type Construction =
  | { lines: [Resolved, Resolved, Resolved, Resolved] }
  | { circles: [Resolved, Resolved]; radii: [string, string]; side: "left" | "right"; radiusPaths?: [string, string] }
  | { line: [Resolved, Resolved]; center: Resolved; radius: string; side: "forward" | "back"; ray: boolean; radiusPath?: string };
/** A point as written: its coordinates as formulas, or (a construction) none, its place computed by the player. */
interface Resolved { alias: string; source: Source; x: string; y: string; constant: boolean; construction?: Construction }

export function buildFigure(input: FigureInput): BuiltFigure {
  if (!FIGURE_FRAMES.includes(input.frame)) throw new FigureError("frame", `must be one of ${FIGURE_FRAMES.join(", ")}`);
  const numbers = input.numbers ?? [];
  if (numbers.length > FIGURE_LIMITS.numbers) throw new FigureError("numbers", `at most ${FIGURE_LIMITS.numbers}`);
  if (input.keep_axes !== undefined) {
    for (const axis of ["x", "y"] as const) {
      const range = (input.keep_axes as Record<string, { min?: unknown; max?: unknown } | undefined>)[axis];
      if (!range || !Number.isFinite(range.min) || !Number.isFinite(range.max) || !((range.max as number) > (range.min as number))) {
        throw new FigureError(`keep_axes.${axis}`, "the frame on the board: min and max, finite, max above min");
      }
    }
  }
  const names = numbers.map((number) => number.name);
  for (const number of numbers) {
    if (!(number.min <= number.initial && number.initial <= number.max)) throw new FigureError(`numbers.${number.name}`, "initial must lie in min..max");
  }
  const points = input.points ?? [];
  const segments = input.segments ?? [];
  const polygons = input.polygons ?? [];
  const circles = input.circles ?? [];
  const arcs = input.arcs ?? [];
  const angles = input.angles ?? [];
  if (points.length < 1 || points.length > FIGURE_LIMITS.points) throw new FigureError("points", `1 to ${FIGURE_LIMITS.points} points`);
  if (circles.length + arcs.length > FIGURE_LIMITS.circles_and_arcs) throw new FigureError("circles", `at most ${FIGURE_LIMITS.circles_and_arcs} circles and arcs`);
  if (segments.length + polygons.length + angles.length > FIGURE_LIMITS.other_parts) throw new FigureError("segments", `at most ${FIGURE_LIMITS.other_parts} segments, polygons and angle marks`);

  /** A value as an expression: a number in brackets, or a checked formula in brackets. */
  const value = (raw: FigureValue, path: string): string => {
    if (typeof raw === "number") {
      if (!Number.isFinite(raw)) throw new FigureError(path, "must be a finite number");
      return `(${numeral(raw)})`;
    }
    if (typeof raw !== "string" || !raw.trim()) throw new FigureError(path, "must be a number or a formula");
    if (raw.length > FIGURE_LIMITS.formula_length) throw new FigureError(path, `a formula has at most ${FIGURE_LIMITS.formula_length} characters`);
    try { compileMathExpression(raw, names); } catch (error) { throw new FigureError(path, (error as Error).message); }
    return `(${raw.trim()})`;
  };
  const radians = (degrees: string) => `(${degrees}*pi/180)`;
  const isConstant = (expression: string) => referencedMathVariables(expression, names).length === 0;
  const initial = Object.fromEntries(numbers.map((number) => [number.name, number.initial]));
  const sampleCombos = combinations(numbers);
  /**
   * A point's place at the lesson numbers' values `combo`; none where a crossing has none (amendment 2). A formula with no
   * value there fails, as it always has: the figure is refused.
   */
  const placeAt = (point: Resolved, combo: Record<string, number>): Place | undefined => {
    const construction = point.construction;
    if (!construction) return [evaluateMathExpression(point.x, combo), evaluateMathExpression(point.y, combo)];
    if ("lines" in construction) return geometryLinesCrossing(construction.lines.map((end) => placeAt(end, combo)));
    if ("line" in construction) {
      return geometryLineCircleCrossing(construction.line.map((end) => placeAt(end, combo)), placeAt(construction.center, combo),
        evaluateMathExpression(construction.radius, combo), construction.side, construction.ray);
    }
    const radii: [number, number] = [evaluateMathExpression(construction.radii[0], combo), evaluateMathExpression(construction.radii[1], combo)];
    return geometryCirclesCrossing(construction.circles.map((center) => placeAt(center, combo)), radii, construction.side);
  };

  // Points, in order: a derived point refers to a point written before it.
  const resolved = new Map<string, Resolved>();
  const pointByName = (name: unknown, path: string): Resolved => {
    const found = typeof name === "string" ? resolved.get(name) : undefined;
    if (!found) throw new FigureError(path, `point '${String(name)}' is not written before it is used`);
    return found;
  };
  const fixed = (name: string, path: string): { x: string; y: string } => {
    const point = pointByName(name, path);
    // Any point no lesson number moves (round 2 of #139): its place is evaluated to numbers, so formulas stay short.
    if (!point.constant) throw new FigureError(path, `'${name}' must be a fixed point: no lesson number moves it`);
    return { x: numeral(evaluateMathExpression(point.x, {})), y: numeral(evaluateMathExpression(point.y, {})) };
  };
  const degreeNumbers = new Set<string>();
  /** A fixed point's coordinates as numbers: any point no lesson number moves (review of #139: not only one given by x and y). */
  const fixedAt = (point: Resolved): Place => [evaluateMathExpression(point.x, {}), evaluateMathExpression(point.y, {})];
  /**
   * Where two circles, or two lines, cross (amendment 1). Computed here when no lesson number moves them; otherwise a
   * construction the player computes as they move (amendment 2), which must have a place at the numbers' starting values
   * (it is hidden wherever else it has none: two lines turned parallel, two circles drawn apart).
   */
  const crossingOf = (crossing: FigureCrossing, at: string): { place: Place; construction?: Construction } => {
    if (crossing?.circles !== undefined && crossing?.lines !== undefined) throw new FigureError(at, "a crossing of circles or of lines, not both");
    if (crossing?.lines !== undefined && crossing?.side !== undefined) throw new FigureError(`${at}.side`, "a side chooses between two circles' crossings");
    let construction: Construction;
    if (crossing?.circles !== undefined) {
      if (!Array.isArray(crossing.circles) || crossing.circles.length !== 2) throw new FigureError(`${at}.circles`, "two circles, each a center and a radius");
      crossing.circles.forEach((circle, k) => {
        if (!circle || typeof circle !== "object" || typeof circle.center !== "string" || circle.radius === undefined) throw new FigureError(`${at}.circles[${k}]`, "a circle is a center and a radius");
      });
      if (crossing.side !== undefined && crossing.side !== "left" && crossing.side !== "right") throw new FigureError(`${at}.side`, "left or right");
      const centers = crossing.circles.map((circle, k) => pointByName(circle.center, `${at}.circles[${k}].center`)) as [Resolved, Resolved];
      const radii = crossing.circles.map((circle, k) => value(circle.radius, `${at}.circles[${k}].radius`)) as [string, string];
      radii.forEach((radius, k) => {
        for (const combo of sampleCombos) {
          if (!(evaluateMathExpression(radius, combo) > 0)) throw new FigureError(`${at}.circles[${k}].radius`, "must stay above 0 over the lesson numbers' ranges");
        }
      });
      if (centers[0] === centers[1]) throw new FigureError(`${at}.circles`, "two circles with different centers and radii above 0");
      construction = { circles: centers, radii, side: crossing.side === "right" ? "right" : "left" };
      const starts = centers.map((center) => placeAt(center, initial));
      if (starts.every(Boolean) && Math.hypot(starts[1]![0] - starts[0]![0], starts[1]![1] - starts[0]![1]) === 0) {
        throw new FigureError(`${at}.circles`, "two circles with different centers and radii above 0");
      }
      const moving = centers.some((center) => !center.constant) || radii.some((radius) => !isConstant(radius));
      const place = placeAt({ alias: "", source: "construction", x: "", y: "", constant: false, construction }, initial);
      if (!place) throw new FigureError(`${at}.circles`, moving ? "the two circles do not meet at the lesson numbers' starting values" : "the two circles do not meet");
      return moving ? { place, construction } : { place };
    }
    if (crossing?.lines !== undefined) {
      if (!Array.isArray(crossing.lines) || crossing.lines.length !== 2 || crossing.lines.some((line) => !Array.isArray(line) || line.length !== 2)) {
        throw new FigureError(`${at}.lines`, "two lines, each through two points");
      }
      const ends = crossing.lines.flatMap((line, k) => line.map((name, j) => pointByName(name, `${at}.lines[${k}][${j}]`))) as [Resolved, Resolved, Resolved, Resolved];
      [[ends[0], ends[1]], [ends[2], ends[3]]].forEach(([a, b], k) => {
        const [p, q] = [placeAt(a!, initial), placeAt(b!, initial)];
        if (a === b || (p && q && Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-12)) throw new FigureError(`${at}.lines[${k}]`, "a line is through two different points");
      });
      construction = { lines: ends };
      const moving = ends.some((end) => !end.constant);
      // Fixed lines meet unless parallel to within 1e-12, as before amendment 2: their numbers are the figure's own. Moving
      // ones are met by the player, whose places carry the written numbers' rounding (Codex review of #140).
      const place = moving
        ? placeAt({ alias: "", source: "construction", x: "", y: "", constant: false, construction }, initial)
        : geometryLinesCrossing(ends.map(fixedAt), 1e-12);
      if (!place) throw new FigureError(`${at}.lines`, moving ? "the two lines are parallel at the lesson numbers' starting values" : "the two lines are parallel");
      return moving ? { place, construction } : { place };
    }
    throw new FigureError(at, "a crossing of two circles or of two lines");
  };
  /**
   * Each number swept over its range in 96 steps, at a joint grid of the others' values (their starts and 9, 5 or 3
   * evenly spaced values for 2, 3 or 4 numbers): where two numbers moved together reach what neither does alone (Codex
   * review of #140: an arc that flips only with both sliders at 1). Used for constructions that read moving parts.
   */
  const jointSweeps = sweeps(numbers, 96, (others) => gridCombinations(others, [1, 1, 9, 5, 3][numbers.length] ?? 3));
  /**
   * The checks of an arc through points whose centre or points move, in one walk over the joint sweeps: the two points
   * stay the same distance from the centre wherever they have a place (Codex review of #140: B off the arc between the
   * numbers' ends), and less than half a circle apart, since the arc runs the short way from the first to the second and
   * would jump to the centre's other side there (review of Coach #230: B turning past 180° from A flipped the arc).
   */
  const holdsAsAnArc = (center: Resolved, through: Resolved[], at: string) => {
    for (const sweep of jointSweeps) {
      let before: number | undefined;
      for (const value of sweep.values) {
        const combo = { ...sweep.rest, [sweep.name]: value };
        const [c, a, b] = [placeAt(center, combo), placeAt(through[0]!, combo), through[1] ? placeAt(through[1], combo) : undefined];
        if (!c || !a || (through[1] && !b)) { before = undefined; continue; }
        if (!b) continue;
        const radius = Math.hypot(a[0] - c[0], a[1] - c[1]);
        if (Math.abs(Math.hypot(b[0] - c[0], b[1] - c[1]) - radius) > 1e-6 * Math.max(1, radius)) {
          throw new FigureError(at, "the two points are not the same distance from the center");
        }
        const turn = ((Math.atan2(b[1] - c[1], b[0] - c[0]) - Math.atan2(a[1] - c[1], a[0] - c[0])) * 180 / Math.PI + 540) % 360 - 180;
        if (before !== undefined && Math.abs(turn - before) > 180) {
          throw new FigureError(at, `the two points pass half a circle apart as ${sweep.name} moves, where the arc would jump to the centre's other side: keep them less than 180° apart over the numbers' ranges`);
        }
        before = turn;
      }
    }
  };
  /**
   * Amendment 1: an arc through one or two points, as a compass draws it. The radius is the first point's distance from
   * the center; the arc runs the short way from one point to the other, 12° past each, or 25° each side of one. Computed
   * here when no lesson number moves the points; otherwise by the player as they move (amendment 2).
   */
  const arcThrough = (arc: FigureArc, path: string): { radius: string; start: string; end: string } | { through: Resolved[]; sweep: [number, number, number] } => {
    if (!Array.isArray(arc.through) || arc.through.length < 1 || arc.through.length > 2) throw new FigureError(`${path}.through`, "one or two points the arc passes through");
    if (arc.radius !== undefined || arc.from !== undefined || arc.to !== undefined) throw new FigureError(`${path}.through`, "an arc through points takes no radius, from or to: they are computed");
    const center = pointByName(arc.center, `${path}.center`);
    const through = arc.through.map((name, k) => pointByName(name, `${path}.through[${k}]`));
    if (through.includes(center)) throw new FigureError(`${path}.through`, "a point the arc passes through is not its center");
    if (through.length === 2 && through[0] === through[1]) throw new FigureError(`${path}.through`, "two different points");
    // The two points stay the same distance from the center: checked here at the starts (and the samples when nothing
    // moves), and over the joint sweeps by holdsAsAnArc when something does.
    const moving = [center, ...through].some((point) => !point.constant);
    for (const combo of [initial, ...(moving ? [] : sampleCombos)]) {
      const [c, a, b] = [placeAt(center, combo), placeAt(through[0]!, combo), through[1] ? placeAt(through[1], combo) : undefined];
      if (!c || !a) continue;
      const radius = Math.hypot(a[0] - c[0], a[1] - c[1]);
      if (combo === initial && !(radius > 0)) throw new FigureError(`${path}.through`, "a point the arc passes through is not its center");
      if (b && Math.abs(Math.hypot(b[0] - c[0], b[1] - c[1]) - radius) > 1e-6 * Math.max(1, radius)) {
        throw new FigureError(`${path}.through`, "the two points are not the same distance from the center");
      }
    }
    if (moving) {
      holdsAsAnArc(center, through, `${path}.through`);
      const starts = [center, ...through].map((point) => placeAt(point, initial));
      const sweep = starts.every(Boolean) ? geometryArcThrough(starts[0]!, starts.slice(1) as Place[]) : undefined;
      if (!sweep) throw new FigureError(`${path}.through`, "the points have no place at the lesson numbers' starting values");
      return { through, sweep };
    }
    const [cx, cy] = fixedAt(center);
    const ends = through.map(fixedAt);
    const radius = Math.hypot(ends[0]![0] - cx, ends[0]![1] - cy);
    const angle = ([x, y]: Place) => Math.atan2(y - cy, x - cx) * 180 / Math.PI;
    let low: number, high: number;
    if (ends[1]) {
      const first = angle(ends[0]!);
      const turn = ((angle(ends[1]) - first + 540) % 360) - 180;
      [low, high] = turn >= 0 ? [first - 12, first + turn + 12] : [first + turn - 12, first + 12];
    } else {
      [low, high] = [angle(ends[0]!) - 25, angle(ends[0]!) + 25];
    }
    return { radius: `(${numeral(radius)})`, start: radians(`(${numeral(low)})`), end: radians(`(${numeral(high)})`) };
  };
  /**
   * Amendment 3: the circle the figure draws about `name` (the first), as a center and a radius formula, for a point
   * that lies on it.
   */
  const circleAbout = (name: string, at: string): { center: Resolved; radius: string; path: string } => {
    const center = pointByName(name, at);
    const index = circles.findIndex((circle) => circle.center === name);
    const circle = circles[index];
    if (!circle) throw new FigureError(at, `a point lies on a circle the figure draws: no circle is drawn about '${name}'`);
    // Which of two circles about one centre is never read from the order they are listed in (review of #141).
    if (circles.some((other, k) => k !== index && other.center === name)) {
      throw new FigureError(at, `two circles are drawn about '${name}': a point lies on a circle with its own centre`);
    }
    const path = `circles[${index}].${circle.through === undefined ? "radius" : "through"}`;
    if (circle.radius !== undefined && circle.through === undefined) return { center, radius: value(circle.radius, `circles[${index}].radius`), path };
    const through = typeof circle.through === "string" ? resolved.get(circle.through) : undefined;
    if (!through) throw new FigureError(at, `the circle about '${name}' passes through '${String(circle.through)}', which is not written before this point`);
    if (center.source !== "coordinates" || through.source !== "coordinates") {
      throw new FigureError(`circles[${index}].through`, "a circle through a point needs its centre and that point given by coordinates (not a crossing, a distance and angle, or an image)");
    }
    return { center, radius: `sqrt((${through.x}-${center.x})^2+(${through.y}-${center.y})^2)`, path };
  };
  /**
   * A point given from another (`FigureFromPoint`): by a distance and an angle, as a polar formula; or (amendment 3) by
   * one of them and the line or circle it lies on, as a crossing, computed here when nothing it reads moves and by the
   * player otherwise. An angle's arm is drawn through a hidden point (`helper`), the ray toward `angle_from` turned by
   * the angle about `from`: the figure's own points and limits do not count it.
   */
  /**
   * Which of a line's two crossings with the circle of `radius` about `center` a point keeps its distance on, as the player's
   * side along the line from its first named point toward its second (amendment 3). Not by the order the points are named
   * (owner, 2026-11-28: no meaning from a slot's position): at the numbers' starts, the crossing that lies between the two
   * named points, as a ladder's top lies on the wall drawn from its foot to its top; when both or neither do, the one
   * nearer their middle; mirrored about it, the higher, then the one to the right.
   */
  const lineSide = (line: [Resolved, Resolved], center: Resolved, radius: string): "forward" | "back" => {
    // Where the line touches the circle at the starts (one place), the first moment the two crossings part decides
    // (Codex review of #141: a ladder starting flat on the ground went up or down the wall by naming order).
    const moments = [initial, ...sampleCombos, ...jointSweeps.flatMap((sweep) => sweep.values.map((at) => ({ ...sweep.rest, [sweep.name]: at })))];
    for (const combo of moments) {
      const side = lineSideAt(line, center, radius, combo);
      if (side) return side;
    }
    return "forward";
  };
  /** `lineSide` at one moment; undefined where the line misses or touches the circle there. */
  const lineSideAt = (line: [Resolved, Resolved], center: Resolved, radius: string, combo: Record<string, number>): "forward" | "back" | undefined => {
    const [a, b, c] = [placeAt(line[0], combo), placeAt(line[1], combo), placeAt(center, combo)];
    if (!a || !b || !c) return undefined;
    const r = evaluateMathExpression(radius, combo);
    const [forward, back] = (["forward", "back"] as const).map((side) => geometryLineCircleCrossing([a, b], c, r, side));
    if (!forward || !back) return undefined;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!(length > 1e-12) || Math.hypot(forward[0] - back[0], forward[1] - back[1]) <= 1e-9 * Math.max(1, length, Math.abs(r))) return undefined;
    const along = (place: Place) => ((place[0] - a[0]) * (b[0] - a[0]) + (place[1] - a[1]) * (b[1] - a[1])) / length;
    const within = (place: Place) => along(place) >= -1e-9 * Math.max(1, length) && along(place) <= length * (1 + 1e-9);
    if (within(forward) !== within(back)) return within(forward) ? "forward" : "back";
    const [toForward, toBack] = [Math.abs(along(forward) - length / 2), Math.abs(along(back) - length / 2)];
    const scale = 1e-9 * Math.max(1, length, Math.abs(r));
    if (Math.abs(toForward - toBack) > scale) return toForward < toBack ? "forward" : "back";
    // Mirrored about the middle: the higher, then the one to the right.
    if (Math.abs(forward[1] - back[1]) > scale) return forward[1] > back[1] ? "forward" : "back";
    return forward[0] >= back[0] ? "forward" : "back";
  };
  const fromPoint = (point: FigureFromPoint, from: Resolved, path: string, alias: string): { source: Source; x: string; y: string; construction?: Construction; helper?: Resolved; lineHelper?: Resolved } => {
    if (point.on_line !== undefined && point.on_circle !== undefined) throw new FigureError(path, "a point lies on one line or one circle");
    if (point.side !== undefined && point.side !== "left" && point.side !== "right") throw new FigureError(`${path}.side`, "left or right");
    const hasDistance = point.distance !== undefined;
    const hasAngle = point.angle !== undefined;
    const lies = point.on_line !== undefined || point.on_circle !== undefined;
    if (point.angle_from !== undefined && !hasAngle) throw new FigureError(`${path}.angle_from`, "an angle measured from a point: write the angle too");
    if (point.side !== undefined && point.angle_from === undefined && !(hasDistance && point.on_circle !== undefined)) {
      throw new FigureError(`${path}.side`, "a side is where an angle measured from angle_from opens, or which of two circles' crossings");
    }
    // Before any branch returns (Codex review of #142: a polar point kept a direction it never used).
    if (point.line_angle !== undefined && !(Array.isArray(point.on_line) && point.on_line.length === 1)) {
      throw new FigureError(`${path}.line_angle`, "a line's direction goes with one point on the line");
    }
    if (!lies && !(hasDistance && hasAngle)) throw new FigureError(path, "a point from another has a distance and an angle, or one of them and on_line or on_circle");
    if (lies && hasDistance === hasAngle) {
      throw new FigureError(path, hasDistance
        ? "a point on a line or circle has a distance or an angle from `from`, not both: where it lies gives the other"
        : "a point on a line or circle also has a distance or an angle from `from`");
    }
    const distance = hasDistance ? value(point.distance as FigureValue, `${path}.distance`) : undefined;
    const angle = hasAngle ? value(point.angle as FigureValue, `${path}.angle`) : undefined;
    // The arm's direction: an angle from the right, or from the ray toward `angle_from`, on its side.
    let toward: Resolved | undefined;
    if (point.angle_from !== undefined) {
      toward = pointByName(point.angle_from, `${path}.angle_from`);
      if (toward === from) throw new FigureError(`${path}.angle_from`, "an angle is measured from a ray toward another point than `from`");
      if (toward.source === "construction") throw new FigureError(`${path}.angle_from`, `'${point.angle_from}' is a crossing a lesson number moves: no angle is measured from it`);
      // Over the joint sweeps as well as the ends: an angle formula may pass 180° between them (review of #141).
      const combos = [...sampleCombos, ...jointSweeps.flatMap((sweep) => sweep.values.map((at) => ({ ...sweep.rest, [sweep.name]: at })))];
      for (const combo of combos) {
        const [v, u] = [placeAt(from, combo)!, placeAt(toward, combo)!];
        if (!(Math.hypot(u[0] - v[0], u[1] - v[1]) > 1e-12)) throw new FigureError(`${path}.angle_from`, "the ray toward angle_from needs it apart from `from`");
        // The figure shows the smaller angle at `from` (the player's angle mark): the angle stays within 0° to 180°.
        const size = evaluateMathExpression(angle!, combo);
        if (size < -1e-9 || size > 180 + 1e-9) throw new FigureError(`${path}.angle`, "an angle measured from angle_from stays between 0° and 180° over the lesson numbers' ranges: the figure shows the smaller angle there");
      }
    }
    /** A point on the arm, as formulas: `angle_from` turned about `from` toward `side`, or one unit from `from` toward the angle. */
    const armOn = (side: "left" | "right") => {
      if (angle === undefined) return undefined;
      const turn = radians(side === "right" ? `(-${angle})` : angle);
      return toward
        ? { x: `${from.x}+(${toward.x}-${from.x})*cos${turn}-(${toward.y}-${from.y})*sin${turn}`, y: `${from.y}+(${toward.x}-${from.x})*sin${turn}+(${toward.y}-${from.y})*cos${turn}` }
        : { x: `${from.x}+cos${turn}`, y: `${from.y}+sin${turn}` };
    };
    const arm = armOn(point.side === "right" ? "right" : "left");
    // A side is a choice for an angle measured from `angle_from`, and for a distance on a circle (which of two circles' crossings).
    const sideMatters = (angle !== undefined && toward !== undefined) || (distance !== undefined && point.on_circle !== undefined);
    if (!lies) {
      // A distance and an angle: a polar formula. From a ray toward a fixed point, the ray's own direction is a number.
      if (!toward) return { source: "polar", x: `${from.x}+${distance}*cos(${radians(angle!)})`, y: `${from.y}+${distance}*sin(${radians(angle!)})` };
      // Measured from a ray, the angle is the figure's own only on the arm's side of `from` (Codex review of #141: a
      // distance turning negative put the point on the far side, where the mark shows 180° less the angle).
      for (const combo of [...sampleCombos, ...jointSweeps.flatMap((sweep) => sweep.values.map((at) => ({ ...sweep.rest, [sweep.name]: at })))]) {
        if (!(evaluateMathExpression(distance!, combo) > 0)) throw new FigureError(`${path}.distance`, "with angle_from, the distance stays above 0 over the lesson numbers' ranges: below 0 the point is on the other side, and the figure shows another angle");
      }
      if (from.constant && toward.constant) {
        const [v, u] = [fixedAt(from), fixedAt(toward)];
        const base = numeral(Math.atan2(u[1] - v[1], u[0] - v[0]) * 180 / Math.PI);
        const direction = radians(point.side === "right" ? `(${base}-${angle})` : `(${base}+${angle})`);
        return { source: "polar", x: `${from.x}+${distance}*cos${direction}`, y: `${from.y}+${distance}*sin${direction}` };
      }
      const length = `sqrt((${toward.x}-${from.x})^2+(${toward.y}-${from.y})^2)`;
      return { source: "polar", x: `${from.x}+${distance}*(${arm!.x}-${from.x})/${length}`, y: `${from.y}+${distance}*(${arm!.y}-${from.y})/${length}` };
    }
    // Above 0 where the lesson starts; as the numbers move, a distance at or below 0 leaves the point with no place there,
    // hidden by the player as a line that misses the circle is (a ladder's length on a slider from 0, paid run 1's FIG-03).
    if (distance !== undefined && !(evaluateMathExpression(distance, initial) > 0)) {
      throw new FigureError(`${path}.distance`, "must be above 0 at the lesson numbers' starting values");
    }
    // A line through one point in a direction: the hidden point one unit along it, written just before this point.
    let lineHelper: Resolved | undefined;
    const line = point.on_line === undefined ? undefined : (() => {
      if (!Array.isArray(point.on_line) || (point.on_line.length !== 2 && point.on_line.length !== 1)) {
        throw new FigureError(`${path}.on_line`, "two points on the line, or one point and the line's direction");
      }
      if (point.on_line.length === 1) {
        const through = pointByName(point.on_line[0], `${path}.on_line[0]`);
        if (point.line_angle === undefined) throw new FigureError(`${path}.line_angle`, "a line through one point: write its direction (degrees, counter-clockwise from the right)");
        if (through.source === "construction") throw new FigureError(`${path}.on_line[0]`, `'${point.on_line[0]}' is a crossing a lesson number moves: name two points on the line`);
        const direction = radians(value(point.line_angle, `${path}.line_angle`));
        const [x, y] = [`${through.x}+cos${direction}`, `${through.y}+sin${direction}`];
        lineHelper = { alias: `${alias}-line`, source: "image", x, y, constant: isConstant(x) && isConstant(y) };
        return [through, lineHelper] as [Resolved, Resolved];
      }
      const ends = point.on_line.map((name, k) => pointByName(name, `${path}.on_line[${k}]`)) as [Resolved, Resolved];
      const [p, q] = ends.map((end) => placeAt(end, initial));
      if (ends[0] === ends[1] || (p && q && Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-12)) throw new FigureError(`${path}.on_line`, "a line is through two different points");
      return ends;
    })();
    const circle = point.on_circle === undefined ? undefined : circleAbout(String(point.on_circle), `${path}.on_circle`);
    if (circle && circle.center === from && distance !== undefined) throw new FigureError(`${path}.on_circle`, "a point at a distance from a circle's own center: write the circle's radius as the distance, or a direction");
    /**
     * The construction on one side. An unwritten `side` is the one where the point has a place at the numbers' starts, left
     * first (an angle's arm turned away from the circle or line has none there; it meets a line only ahead of `from`).
     */
    const make = (side: "left" | "right") => {
      const sideArm = armOn(side);
      const helper: Resolved | undefined = sideArm ? { alias: `${alias}-arm`, source: "image", x: sideArm.x, y: sideArm.y, constant: isConstant(sideArm.x) && isConstant(sideArm.y) } : undefined;
      let construction: Construction;
      if (helper && line) construction = { lines: [from, helper, line[0], line[1]] };
      // The arm's first crossing ahead of `from` (the player's ray), from inside, on or outside the circle.
      else if (helper) construction = { line: [from, helper], center: circle!.center, radius: circle!.radius, side: "forward", ray: true, radiusPath: circle!.path };
      // A line given by its direction: the place farther along it. Two points: `lineSide`, whatever order they are named in.
      else if (line) construction = { line, center: from, radius: distance!, side: lineHelper ? "forward" : lineSide(line, from, distance!), ray: false, radiusPath: `${path}.distance` };
      else construction = { circles: [from, circle!.center], radii: [distance!, circle!.radius], side, radiusPaths: [`${path}.distance`, circle!.path] };
      const probe: Resolved = { alias, source: "construction", x: "", y: "", constant: false, construction };
      const place = placeAt(probe, initial);
      // An arm's line meets a line on either side of `from`: it has a place there only ahead on its ray.
      const ahead = !place || !helper || !line || (() => {
        const [v, d] = [placeAt(from, initial), placeAt(helper, initial)];
        return !v || !d || (place[0] - v[0]) * (d[0] - v[0]) + (place[1] - v[1]) * (d[1] - v[1]) >= -1e-9 * Math.max(1, Math.hypot(d[0] - v[0], d[1] - v[1]) ** 2);
      })();
      return { helper, construction, probe, place, ahead };
    };
    const sides: Array<"left" | "right"> = point.side === "right" ? ["right"] : point.side === "left" || !sideMatters ? ["left"] : ["left", "right"];
    let made = make(sides[0]!);
    if (!(made.place && made.ahead) && sides[1]) {
      const other = make(sides[1]);
      if (other.place && other.ahead) made = other;
    }
    const { helper, construction, probe, place } = made;
    if (helper && line) {
      // A line through `from` meets every arm there: the point would sit on `from` whatever the angle (review of #141).
      const [v, a, b] = [placeAt(from, initial), placeAt(line[0], initial), placeAt(line[1], initial)];
      if (v && a && b && Math.abs((b[0] - a[0]) * (v[1] - a[1]) - (b[1] - a[1]) * (v[0] - a[0])) <= 1e-9 * Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1]) ** 2)) {
        throw new FigureError(`${path}.on_line`, `the line passes through '${point.from}': an angle's arm from it meets the line only there`);
      }
    }
    const reads = [from, ...(helper ? [helper] : []), ...(line ?? []), ...(circle ? [circle.center] : [])];
    const moving = reads.some((part) => !part.constant) || [distance, circle?.radius].some((formula) => formula !== undefined && !isConstant(formula));
    if (!place) {
      throw new FigureError(path, helper
        ? `the angle's arm from '${point.from}' meets ${line ? "the line" : "the circle"} nowhere${moving ? " at the lesson numbers' starting values" : ""}`
        : `${line ? "the line" : "the circle"} is out of reach at that distance from '${point.from}'${moving ? " at the lesson numbers' starting values" : ""}`);
    }
    if (helper && line && moving) {
      // An arm meets a line on its ray only: behind `from`, the figure would show 180° less the angle (the slider and the
      // figure would disagree, as paid run 3's FIG-08 did).
      for (const sweep of jointSweeps) {
        for (const at of sweep.values) {
          const combo = { ...sweep.rest, [sweep.name]: at };
          const [p, v, d] = [placeAt(probe, combo), placeAt(from, combo), placeAt(helper, combo)];
          if (p && v && d && (p[0] - v[0]) * (d[0] - v[0]) + (p[1] - v[1]) * (d[1] - v[1]) < -1e-9 * Math.max(1, Math.hypot(d[0] - v[0], d[1] - v[1]) ** 2)) {
            throw new FigureError(`${path}.on_line`, `the angle's arm meets the line behind '${point.from}' as ${sweep.name} moves: keep the angle where its arm reaches the line`);
          }
        }
      }
    }
    if (helper && line && !moving && (place[0] - fixedAt(from)[0]) * (fixedAt(helper)[0] - fixedAt(from)[0]) + (place[1] - fixedAt(from)[1]) * (fixedAt(helper)[1] - fixedAt(from)[1]) < 0) {
      throw new FigureError(`${path}.on_line`, `the angle's arm meets the line behind '${point.from}'`);
    }
    if (!moving) return { source: "coordinates", x: `(${numeral(place[0])})`, y: `(${numeral(place[1])})` };
    return { source: "construction", x: "", y: "", construction, ...(helper ? { helper } : {}), ...(lineHelper ? { lineHelper } : {}) };
  };
  const geometryPoints: Array<Record<string, unknown>> = [];
  /** Every point written, in order, with its entry and its path: the figure's own, and the hidden points arms run through. */
  /** `whole`: the path names the field the point comes from (an arm's hidden point: the angle), not its own x and y. */
  const placed: Array<{ entry: Resolved; written: Record<string, unknown>; path: string; whole?: boolean }> = [];
  points.forEach((point, index) => {
    const path = `points[${index}]`;
    if (typeof point.name !== "string" || !point.name.trim() || point.name.length > 24) throw new FigureError(`${path}.name`, "a name of 1 to 24 characters");
    if (resolved.has(point.name)) throw new FigureError(`${path}.name`, `'${point.name}' is written twice`);
    let x: string, y: string, source: Source;
    let interaction: Record<string, unknown> | undefined;
    let construction: Construction | undefined;
    let helper: Resolved | undefined;
    let lineHelper: Resolved | undefined;
    if ("x" in point) {
      source = "coordinates";
      x = value(point.x, `${path}.x`);
      y = value(point.y, `${path}.y`);
    } else if ("from" in point) {
      const from = pointByName(point.from, `${path}.from`);
      if (from.source === "construction") throw new FigureError(`${path}.from`, `'${point.from}' is a crossing a lesson number moves: no point can be measured from it`);
      if (from.source !== "coordinates") throw new FigureError(`${path}.from`, "a point at a distance and angle is measured from a point given by coordinates");
      const given = fromPoint(point, from, path, `point-${index + 1}`);
      source = given.source;
      [x, y] = [given.x, given.y];
      construction = given.construction;
      helper = given.helper;
      lineHelper = given.lineHelper;
      // The learner turns this point about `from` when its angle is a lesson number itself, measured from the right (the
      // player's turn control sets the number to the pointer's angle, so nothing may be added to it).
      if (source === "polar" && point.angle_from === undefined && typeof point.angle === "string" && names.includes(point.angle.trim())) {
        interaction = { kind: "angle_control", variable: point.angle.trim(), center: from.alias };
        degreeNumbers.add(point.angle.trim());
      }
    } else if ("image_of" in point) {
      source = "image";
      const of = pointByName(point.image_of, `${path}.image_of`);
      if (of.source === "construction") throw new FigureError(`${path}.image_of`, `'${point.image_of}' is a crossing a lesson number moves: it has no image`);
      const move = point.move as Record<string, unknown>;
      if ("slide" in move || "scale" in move) {
        if (of.source === "image") throw new FigureError(`${path}.image_of`, "an image is of a point given by coordinates, or by a distance and angle");
      } else if (of.source !== "coordinates") {
        throw new FigureError(`${path}.image_of`, "a turned or reflected point is the image of a point given by coordinates");
      }
      if ("slide" in move) {
        const by = move.slide as FigureValue[];
        if (!Array.isArray(by) || by.length !== 2) throw new FigureError(`${path}.move.slide`, "a slide is [right, up]");
        const [dx, dy] = [value(by[0]!, `${path}.move.slide[0]`), value(by[1]!, `${path}.move.slide[1]`)];
        x = `${of.x}+${dx}`;
        y = `${of.y}+${dy}`;
      } else if ("turn" in move) {
        const c = fixed(String(move.about), `${path}.move.about`);
        const t = radians(value(move.turn as FigureValue, `${path}.move.turn`));
        x = `(${c.x})+(${of.x}-(${c.x}))*cos${t}-(${of.y}-(${c.y}))*sin${t}`;
        y = `(${c.y})+(${of.x}-(${c.x}))*sin${t}+(${of.y}-(${c.y}))*cos${t}`;
      } else if ("reflect" in move) {
        const across = move.reflect as string[];
        if (!Array.isArray(across) || across.length !== 2) throw new FigureError(`${path}.move.reflect`, "a reflection is across the line through two points");
        const a = fixed(across[0]!, `${path}.move.reflect[0]`);
        const b = fixed(across[1]!, `${path}.move.reflect[1]`);
        const [ax, ay, bx, by] = [a.x, a.y, b.x, b.y].map(Number) as [number, number, number, number];
        const length = Math.hypot(bx - ax, by - ay);
        if (!(length > 0)) throw new FigureError(`${path}.move.reflect`, "the two points must differ");
        const ux = numeral((bx - ax) / length), uy = numeral((by - ay) / length);
        const along = `((${of.x}-(${a.x}))*(${ux})+(${of.y}-(${a.y}))*(${uy}))`;
        x = `2*((${a.x})+${along}*(${ux}))-${of.x}`;
        y = `2*((${a.y})+${along}*(${uy}))-${of.y}`;
      } else if ("scale" in move) {
        const c = fixed(String(move.about), `${path}.move.about`);
        const k = value(move.scale as FigureValue, `${path}.move.scale`);
        x = `(${c.x})+${k}*(${of.x}-(${c.x}))`;
        y = `(${c.y})+${k}*(${of.y}-(${c.y}))`;
      } else {
        throw new FigureError(`${path}.move`, "a slide, turn, reflect or scale");
      }
    } else if ("crossing" in point) {
      const crossing = crossingOf(point.crossing, `${path}.crossing`);
      construction = crossing.construction;
      source = construction ? "construction" : "coordinates";
      [x, y] = construction ? ["", ""] : [`(${numeral(crossing.place[0])})`, `(${numeral(crossing.place[1])})`];
    } else {
      throw new FigureError(path, "a point is given by x and y, by from, distance and angle, by image_of and move, or by crossing");
    }
    const alias = `point-${index + 1}`;
    const entry: Resolved = { alias, source, x, y, constant: !construction && isConstant(x) && isConstant(y), ...(construction ? { construction } : {}) };
    resolved.set(point.name, entry);
    if (helper) {
      // Amendment 3: the hidden point an angle's arm is drawn through, just before the point that reads it.
      const written = { as: helper.alias, x: 0, y: 0, visible: false };
      geometryPoints.push(written);
      placed.push({ entry: helper, written, path: `${path}.angle`, whole: true });
    }
    if (lineHelper) {
      // The hidden point that, with the point named, gives the line by its direction.
      const written = { as: lineHelper.alias, x: 0, y: 0, visible: false };
      geometryPoints.push(written);
      placed.push({ entry: lineHelper, written, path: `${path}.line_angle`, whole: true });
    }
    const written: Record<string, unknown> = {
      as: alias,
      x: 0, y: 0, // replaced below at the lesson numbers' starting values
      ...(point.hidden ? { visible: false } : { label: point.label ?? point.name }),
      ...(point.show_coordinates === true && !point.hidden ? { show_coordinates: true } : {}),
      ...appears(point.appears, `${path}.appears`),
      ...(interaction ? { interaction } : {}),
      // Amendment 2: the player computes this point from the points it names, as they move.
      ...(construction ? { crossing: "lines" in construction
        ? { lines: construction.lines.map((end) => end.alias) }
        : "line" in construction
          ? { line: construction.line.map((end) => end.alias), circle: construction.center.alias, side: construction.side, ...(construction.ray ? { ray: true } : {}) }
          : { circles: construction.circles.map((center) => center.alias), side: construction.side } } : {}),
    };
    geometryPoints.push(written);
    placed.push({ entry, written, path });
  });

  /** When an angle's drawn side shows: the latest of the angle's, its vertex's and its point's (on the first one's number). */
  /** A side's gate: the latest of its angle's, vertex's and point's; null where they are on two numbers. */
  function sideAppears(angle: FigureAngle, end: string): FigureAppears | undefined | null {
    const of = (name: string) => (points.find((point) => point.name === name) as PointCommon | undefined)?.appears;
    const all = [angle.appears, of(angle.at), of(end)].map(gateOf).filter((each): each is FigureAppears => each !== undefined);
    if (all.some((each) => each.number !== all[0]!.number)) return null;
    return all.reduce<FigureAppears | undefined>((latest, each) => (!latest || each.from > latest.from ? each : latest), undefined);
  }

  function appears(raw: FigureAppears | undefined, path: string): Record<string, unknown> {
    if (raw === undefined) return {};
    if (!names.includes(raw.number)) throw new FigureError(`${path}.number`, `'${raw.number}' is not a lesson number`);
    if (!Number.isFinite(raw.from)) throw new FigureError(`${path}.from`, "must be a number");
    return { appears_from: { variable: raw.number, value: raw.from } };
  }

  const bindings: Array<Record<string, unknown>> = [];
  const bind = (target: string, expression: string, path: string): number => {
    if (expression.length > 256) throw new FigureError(path, "the formula is too long once written out");
    const start = evaluateMathExpression(expression, initial);
    if (!isConstant(expression)) bindings.push({ target, expression });
    return start;
  };
  for (const { entry, written, path, whole } of placed) {
    if (entry.construction) {
      // Its place at the starting values (checked to have one); a crossing of circles carries its radii, a crossing of a
      // line and a circle the circle's radius (amendment 3).
      const [startX, startY] = placeAt(entry, initial)!;
      written.x = round12(startX);
      written.y = round12(startY);
      if ("circles" in entry.construction) {
        const [first, second] = entry.construction.radiusPaths ?? [`${path}.crossing.circles[0].radius`, `${path}.crossing.circles[1].radius`];
        written.first_radius = round12(bind(`${entry.alias}.first_radius`, entry.construction.radii[0], first));
        written.second_radius = round12(bind(`${entry.alias}.second_radius`, entry.construction.radii[1], second));
      } else if ("line" in entry.construction) {
        written.first_radius = round12(bind(`${entry.alias}.first_radius`, entry.construction.radius, entry.construction.radiusPath ?? `${path}.radius`));
      }
      continue;
    }
    written.x = round12(bind(`${entry.alias}.x`, entry.x, whole ? path : `${path}.x`));
    written.y = round12(bind(`${entry.alias}.y`, entry.y, whole ? path : `${path}.y`));
  }

  const geometrySegments = segments.map((segment, index) => {
    const path = `segments[${index}]`;
    const kind = segment.kind ?? "segment";
    if (!["segment", "ray", "line"].includes(kind)) throw new FigureError(`${path}.kind`, "segment, ray or line");
    if (segment.show_length && kind !== "segment") throw new FigureError(`${path}.show_length`, "a ray or a line has no length");
    const from = pointByName(segment.from, `${path}.from`).alias;
    const to = pointByName(segment.to, `${path}.to`).alias;
    if (from === to) throw new FigureError(path, "two different points");
    return {
      as: `segment-${index + 1}`, from, to, style: segment.dashed ? "dashed" : "solid",
      ...(kind === "segment" ? {} : { extend: kind }),
      ...(segment.show_length ? { show_length: true } : {}),
      ...(segment.label ? { label: segment.label } : {}),
      ...appears(segment.appears, `${path}.appears`),
    };
  });
  const geometryPolygons = polygons.map((polygon, index) => {
    const path = `polygons[${index}]`;
    if (!Array.isArray(polygon.corners) || new Set(polygon.corners).size < 3 || new Set(polygon.corners).size !== polygon.corners.length) {
      throw new FigureError(`${path}.corners`, "three or more different points");
    }
    return {
      as: `polygon-${index + 1}`, points: polygon.corners.map((corner, corner_index) => pointByName(corner, `${path}.corners[${corner_index}]`).alias),
      ...(polygon.label ? { label: polygon.label } : {}),
      ...appears(polygon.appears, `${path}.appears`),
    };
  });
  /**
   * Whether a plain frame holds a point at the lesson numbers' values `combo` (amendment 2): every point but a crossing
   * of two lines that meet there at less than FRAME_CROSSING_DEGREES, nearly parallel, where it runs off without bound,
   * and anything read from one (review of #140, rounds 1 and 2: holding it fitted a frame six times the figure; letting
   * every moving crossing of lines go by its distance instead cut off an orthocentre that stays bounded).
   */
  const heldAt = (point: Resolved, combo: Record<string, number>): boolean => {
    const construction = point.construction;
    if (!construction) return true;
    if ("circles" in construction) return construction.circles.every((center) => heldAt(center, combo));
    if ("line" in construction) return [...construction.line, construction.center].every((part) => heldAt(part, combo));
    if (!construction.lines.every((end) => heldAt(end, combo))) return false;
    const [a, b, c, d] = construction.lines.map((end) => placeAt(end, combo));
    if (!a || !b || !c || !d) return false;
    const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]];
    return Math.abs(ux * vy - uy * vx) >= Math.sin(FRAME_CROSSING_DEGREES * Math.PI / 180) * Math.hypot(ux, uy) * Math.hypot(vx, vy);
  };
  /**
   * The places each circle and arc reaches at the lesson numbers' values, for a plain figure's frame, with the points it
   * is drawn about or through: the frame holds it, whole, where it holds them.
   */
  const reaches: Array<{ about: Resolved[]; at: (combo: Record<string, number>) => Place[] }> = [];
  const geometryCircles = circles.map((circle, index) => {
    const path = `circles[${index}]`;
    const alias = `circle-${index + 1}`;
    const center = pointByName(circle.center, `${path}.center`);
    let radius: string;
    if (circle.through !== undefined && circle.radius === undefined) {
      const through = pointByName(circle.through, `${path}.through`);
      if (center.source !== "coordinates" || through.source !== "coordinates") {
        throw new FigureError(`${path}.through`, "a circle through a point needs its centre and that point given by coordinates (not a crossing, a distance and angle, or an image)");
      }
      radius = `sqrt((${through.x}-${center.x})^2+(${through.y}-${center.y})^2)`;
    } else if (circle.radius !== undefined && circle.through === undefined) {
      radius = value(circle.radius, `${path}.radius`);
    } else {
      throw new FigureError(path, "a circle has a radius or a point it passes through, not both");
    }
    for (const combo of sampleCombos) {
      if (!(evaluateMathExpression(radius, combo) > 0)) throw new FigureError(`${path}.radius`, "must stay above 0 over the lesson numbers' ranges");
    }
    reaches.push({ about: [center], at: (combo) => {
      const place = placeAt(center, combo);
      if (!place) return [];
      const reach = evaluateMathExpression(radius, combo);
      return [[place[0] - reach, place[1] - reach], [place[0] + reach, place[1] + reach]];
    } });
    return {
      as: alias, center: center.alias, radius: round12(bind(`${alias}.radius`, radius, `${path}.radius`)),
      ...(circle.label ? { label: circle.label } : {}),
      ...appears(circle.appears, `${path}.appears`),
    };
  });
  /** The places along an arc of `radius` about `center` from `start` to `end` (radians). */
  const alongArc = ([x, y]: Place, radius: number, start: number, end: number): Place[] =>
    Array.from({ length: 33 }, (_unused, step): Place => {
      const angle = start + (end - start) * step / 32;
      return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
    });
  const geometryArcs = arcs.map((arc, index) => {
    const path = `arcs[${index}]`;
    const alias = `arc-${index + 1}`;
    const center = pointByName(arc.center, `${path}.center`);
    const through = arc.through === undefined ? undefined : arcThrough(arc, path);
    if (through && "sweep" in through) {
      // Amendment 2: the player computes its radius and ends from the points as they move; none is bound.
      const sweepAt = (combo: Record<string, number>) => {
        const places = [center, ...through.through].map((point) => placeAt(point, combo));
        return places.every(Boolean) ? geometryArcThrough(places[0]!, places.slice(1) as Place[]) : undefined;
      };
      reaches.push({ about: [center, ...through.through], at: (combo) => {
        const sweep = sweepAt(combo);
        const place = placeAt(center, combo);
        return sweep && place ? alongArc(place, ...sweep) : [];
      } });
      return {
        as: alias, center: center.alias,
        radius: round12(through.sweep[0]), start_angle: round12(through.sweep[1]), end_angle: round12(through.sweep[2]),
        through: through.through.map((point) => point.alias),
        ...(arc.label ? { label: arc.label } : {}),
        ...appears(arc.appears, `${path}.appears`),
      };
    }
    const radius = through ? through.radius : value(arc.radius as FigureValue, `${path}.radius`);
    for (const combo of sampleCombos) {
      if (!(evaluateMathExpression(radius, combo) > 0)) throw new FigureError(`${path}.radius`, "must stay above 0 over the lesson numbers' ranges");
    }
    const [start, end] = through ? [through.start, through.end] : [radians(value(arc.from as FigureValue, `${path}.from`)), radians(value(arc.to as FigureValue, `${path}.to`))];
    reaches.push({ about: [center], at: (combo) => {
      const place = placeAt(center, combo);
      if (!place) return [];
      // An arc reaches only the points along it (a compass mark is not its whole circle).
      return alongArc(place, evaluateMathExpression(radius, combo), evaluateMathExpression(start, combo), evaluateMathExpression(end, combo));
    } });
    return {
      as: alias, center: center.alias,
      radius: round12(bind(`${alias}.radius`, radius, `${path}.radius`)),
      start_angle: round12(bind(`${alias}.start_angle`, start, `${path}.from`)),
      end_angle: round12(bind(`${alias}.end_angle`, end, `${path}.to`)),
      ...(arc.label ? { label: arc.label } : {}),
      ...appears(arc.appears, `${path}.appears`),
    };
  });
  const geometryAngles = angles.map((angle, index) => {
    const path = `angles[${index}]`;
    if (angle.show !== "mark" && angle.show !== "size") throw new FigureError(`${path}.show`, "mark or size");
    const at = pointByName(angle.at, `${path}.at`).alias;
    const from = pointByName(angle.from, `${path}.from`).alias;
    const to = pointByName(angle.to, `${path}.to`).alias;
    if (new Set([at, from, to]).size < 3) throw new FigureError(path, "three different points");
    return {
      as: `angle-${index + 1}`, at, from, to, show: angle.show,
      ...(angle.label ? { label: angle.label } : {}),
      ...appears(angle.appears, `${path}.appears`),
    };
  });
  // An angle is drawn with its two sides (owner, 2026-12-02, paid run 4's FIG-08: marks with no arms): a side no drawn
  // segment, ray, line or polygon edge already covers from the vertex toward its point is drawn here, a plain segment
  // shown with the angle. Covered means at the starting values and every sampled value; these are the figure's own, not
  // the model's parts, so they count toward no limit.
  // The moments the checks below read (Codex review of #142): the starts, the corners of the ranges and the joint sweeps,
  // as the builder's other checks of moving parts; a place a formula has no value at counts as no place there.
  // The starts, the corners of the ranges, and each number swept alone in 48 steps with the others at their starts: enough
  // for a side or a part of no length between the ends (Codex review of #142, round 1), and light (round 2: the joint
  // sweeps made a moving figure with four numbers take 116 ms a build).
  const checkMoments = [initial, ...sampleCombos, ...sweeps(numbers, 48, () => [initial]).flatMap((sweep) => sweep.values.map((at) => ({ ...sweep.rest, [sweep.name]: at })))];
  // Each point's place at each moment, evaluated once (Codex review of #142, round 2: a fixed figure with four numbers
  // took 280 ms): a fixed point's place is its place at the start, and a coincidence check of fixed ends reads the start only.
  const placesByPoint = new Map<Resolved, Array<Place | undefined>>();
  const placeOrNone = (point: Resolved, moment: number): Place | undefined => {
    let places = placesByPoint.get(point);
    if (!places) placesByPoint.set(point, places = []);
    if (moment in places) return places[moment];
    if (point.constant && moment !== 0) return places[moment] = placeOrNone(point, 0);
    let place: Place | undefined;
    try {
      const found = placeAt(point, checkMoments[moment]!);
      place = found && Number.isFinite(found[0]) && Number.isFinite(found[1]) ? found : undefined;
    } catch { place = undefined; }
    return places[moment] = place;
  };
  const momentsFor = (points: Resolved[]) => (points.every((point) => point.constant) ? [0] : checkMoments.map((_moment, index) => index));
  // A step gate, with one that holds over its number's whole range read as none (Codex review of #142, round 2: a point
  // always shown kept its angle's side from being drawn).
  const gateOf = (raw: FigureAppears | undefined): FigureAppears | undefined => {
    const number = raw && numbers.find((each) => each.name === raw.number);
    return raw && !(number && number.min >= raw.from) ? raw : undefined;
  };
  const shownAt = (gate: FigureAppears | undefined, moment: number) => gate === undefined || checkMoments[moment]![gate.number]! >= gate.from;
  // Whether a side drawn with gate `drawn` already shows wherever one with gate `side` would.
  const noLater = (drawn: FigureAppears | undefined, side: FigureAppears | undefined) => drawn === undefined
    || (side !== undefined && drawn.number === side.number && drawn.from <= side.from);
  const drawnLines = [
    ...segments.map((segment) => ({ ends: [resolved.get(segment.from)!, resolved.get(segment.to)!], kind: segment.kind ?? "segment", appears: gateOf(segment.appears) })),
    ...polygons.flatMap((polygon) => polygon.corners.map((corner, k) => ({
      ends: [resolved.get(corner)!, resolved.get(polygon.corners[(k + 1) % polygon.corners.length]!)!], kind: "segment", appears: gateOf(polygon.appears) }))),
  ];
  const coversAt = (vertex: Place, toward: Place, a: Place, b: Place, kind: string): boolean => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const arm = Math.hypot(toward[0] - vertex[0], toward[1] - vertex[1]);
    if (!(length > 1e-12) || !(arm > 1e-12) || !Number.isFinite(length) || !Number.isFinite(arm)) return false;
    const off = (p: Place) => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / length;
    const tolerance = 1e-9 * Math.max(1, length, arm);
    if (off(vertex) > tolerance || off(toward) > tolerance) return false;
    if (kind === "line") return true;
    // Along the part from its first point (0) to its second (1): the vertex itself on the ink, and the ink going on from
    // it toward the point (Codex review of #142: a part starting a unit past the vertex is no side), by a step a thousand
    // times the slack (round 2: a step inside the slack let a ray pointing away from the point count).
    const along = (p: Place) => ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (length * length);
    const slack = tolerance / length;
    const onInk = (t: number) => t >= -slack && (kind === "ray" || t <= 1 + slack);
    const [v, t] = [along(vertex), along(toward)];
    return onInk(v) && onInk(v + Math.sign(t - v) * 1000 * slack);
  };
  const angleSides: Array<Record<string, unknown> & { key: string; gate: FigureAppears | undefined }> = [];
  angles.forEach((angle, index) => {
    const vertex = resolved.get(angle.at)!;
    for (const end of [angle.from, angle.to]) {
      const toward = resolved.get(end)!;
      const gate = sideAppears(angle, end);
      // Gates on two numbers cannot be joined into one: no side is drawn rather than one shown before its point.
      if (gate === null) continue;
      const key = [vertex.alias, toward.alias].sort().join(" ");
      // A side on the same two points shows already wherever this one would.
      if (angleSides.some((side) => side.key === key && noLater(side.gate, gate))) continue;
      // Covered at every moment the side would show (round 2: a gap only while the angle is hidden added a side).
      const covered = checkMoments.every((_combo, moment) => {
        if (!shownAt(gate, moment)) return true;
        const [v, t] = [placeOrNone(vertex, moment), placeOrNone(toward, moment)];
        if (!v || !t) return true;
        return drawnLines.some(({ ends, kind, appears: shown }) => {
          if (!shownAt(shown, moment)) return false;
          const [a, b] = ends.map((each) => placeOrNone(each, moment));
          return a !== undefined && b !== undefined && coversAt(v, t, a, b, kind);
        });
      });
      if (covered) continue;
      // A side this one shows wherever it would is no longer needed (round 2: listed later-first, both were drawn).
      for (let k = angleSides.length - 1; k >= 0; k -= 1) if (angleSides[k]!.key === key && noLater(gate, angleSides[k]!.gate)) angleSides.splice(k, 1);
      angleSides.push({
        key, gate, as: `angle-${index + 1}-side-${end === angle.from ? 1 : 2}`, from: vertex.alias, to: toward.alias, style: "solid",
        ...appears(gate, `angles[${index}].appears`),
      });
    }
  });
  if (bindings.length > 64) throw new FigureError("points", "the figure moves too many parts");

  /** The places a plain frame holds at `combo`; where the lesson starts (`all`), every place, as it must be seen there. */
  const placesAt = (combo: Record<string, number>, all = false): Place[] => [
    ...[...resolved.values()].flatMap((point) => {
      const place = all || heldAt(point, combo) ? placeAt(point, combo) : undefined;
      return place ? [place] : [];
    }),
    ...reaches.flatMap((reach) => (all || reach.about.every((point) => heldAt(point, combo)) ? reach.at(combo) : [])),
  ];
  /**
   * Where a crossing of lines starts or stops being held between two of a sweep's samples, its place at the 15° boundary
   * itself, found by bisection: it is the farthest the frame holds it, which a window narrower than a sample's step
   * would miss (Codex review of #140: lines meeting at 16.7° for a moment of a 0..48 slider, cut off at x = 3.33).
   */
  const boundaryPlaces = (): Place[] => {
    const crossings = [...resolved.values()].filter((point) => point.construction && "lines" in point.construction);
    if (crossings.length === 0) return [];
    const found: Place[] = [];
    for (const sweep of sweeps(numbers, 48, (others) => combinations(others))) {
      const at = (value: number) => ({ ...sweep.rest, [sweep.name]: value });
      for (let step = 1; step < sweep.values.length; step += 1) {
        for (const point of crossings) {
          let [low, high] = [sweep.values[step - 1]!, sweep.values[step]!];
          const heldLow = heldAt(point, at(low));
          if (heldLow === heldAt(point, at(high))) continue;
          for (let round = 0; round < 40; round += 1) {
            const middle = (low + high) / 2;
            if (heldAt(point, at(middle)) === heldLow) low = middle; else high = middle;
          }
          // Everything the frame holds there: the crossing, and what is drawn about it.
          found.push(...placesAt(at(heldLow ? low : high)));
        }
      }
    }
    return found;
  };
  const axes = input.frame === "plain"
    ? plainAxes([...frameCombos(numbers).flatMap((combo) => placesAt(combo)), ...placesAt(initial, true), ...boundaryPlaces()], input.keep_axes)
    : planeAxes(input.x, input.y);
  const geometry: Record<string, unknown> = {
    ...(input.title ? { title: input.title } : {}),
    ...(input.frame === "coordinates" ? {} : { frame: input.frame }),
    ...(input.length_unit ? { length_unit: input.length_unit } : {}),
    axes,
    points: geometryPoints,
    ...(geometryPolygons.length ? { polygons: geometryPolygons } : {}),
    ...(geometryCircles.length ? { circles: geometryCircles } : {}),
    ...(geometrySegments.length + angleSides.length ? { segments: [...geometrySegments, ...angleSides.map(({ key: _key, gate: _gate, ...side }) => side)] } : {}),
    ...(geometryArcs.length ? { arcs: geometryArcs } : {}),
    ...(geometryAngles.length ? { angle_marks: geometryAngles } : {}),
    ...(bindings.length ? { bindings } : {}),
  };
  const base = input.as;
  const parts: Record<string, string> = { whole: base };
  for (const point of points) parts[`point:${point.name}`] = `${base}#${resolved.get(point.name)!.alias}`;
  for (const [field, items] of [["segment", geometrySegments], ["polygon", geometryPolygons], ["circle", geometryCircles], ["arc", geometryArcs], ["angle", geometryAngles]] as const) {
    items.forEach((item, index) => { parts[`${field}:${index + 1}`] = `${base}#${item.as}`; });
  }
  // One place on the board: within a billionth of the frame's span (sub-pixel at any size the board draws it; review of
  // #143, round 2: a fixed floor joined points on a frame a billionth wide), or of the largest coordinate (rounding).
  const frameSpan = (() => {
    const { x, y } = axes as { x?: { min?: number; max?: number }; y?: { min?: number; max?: number } };
    const span = Math.max(Number(x?.max) - Number(x?.min), Number(y?.max) - Number(y?.min));
    return Number.isFinite(span) && span > 0 ? span : 1;
  })();
  const samePlace = (p: Place, q: Place) => {
    const apart = Math.hypot(q[0] - p[0], q[1] - p[1]);
    // Overflowing distances are apart (round 2 of #142); the largest coordinate cannot overflow (round 1 of #143).
    return Number.isFinite(apart) && apart <= Math.max(1e-9 * frameSpan, 1e-12 * Math.max(Math.abs(p[0]), Math.abs(p[1]), Math.abs(q[0]), Math.abs(q[1])));
  };
  /** Two points at one place at the starts and every sampled moment where both have a place. */
  function atOnePlace(a: Resolved, b: Resolved): boolean {
    const places = momentsFor([a, b]).map((moment) => [placeOrNone(a, moment), placeOrNone(b, moment)] as const)
      .filter((pair): pair is readonly [Place, Place] => pair[0] !== undefined && pair[1] !== undefined);
    return places.length > 0 && places.every(([p, q]) => samePlace(p, q));
  }
  /**
   * `point` is never drawn alone: wherever it is shown and has a place, `earlier` is shown (its gate opens no later, on
   * the same number) and has the same place (review of #143, round 2: thresholds between samples, and an earlier crossing
   * that has no place at a sampled value).
   */
  function coveredBy(point: FigurePoint, earlier: FigurePoint): boolean {
    if (point.hidden || earlier.hidden || !noLater(gateOf(earlier.appears), gateOf(point.appears))) return false;
    const a = resolved.get(point.name)!, b = resolved.get(earlier.name)!;
    const moments = momentsFor([a, b]).filter((moment) => placeOrNone(a, moment) !== undefined);
    return moments.length > 0 && moments.every((moment) => {
      const q = placeOrNone(b, moment);
      return q !== undefined && samePlace(placeOrNone(a, moment)!, q);
    });
  }
  return {
    actions: [{ do: "write", as: base, kind: "geometry", role: input.role, content: geometry, place: input.place } as AuthoringAction],
    whole: base,
    parts,
    degree_numbers: [...degreeNumbers],
    coincident_segments: segments.flatMap((segment, index) => (atOnePlace(resolved.get(segment.from)!, resolved.get(segment.to)!) ? [index] : [])),
    // A shown point never drawn apart from an earlier shown one (`coveredBy`).
    coincident_points: points.flatMap((point, index) => {
      const earlier = points.slice(0, index).findIndex((other) => coveredBy(point, other));
      return earlier >= 0 ? [{ point: index, with: earlier }] : [];
    }),
  };
}

/**
 * A number as written into a formula: 10 significant digits, so a numeral is at most 18 characters
 * ("-0.000001234567891"). Formula lengths are bounded with this (see the caps test).
 */
export function numeral(value: number): string {
  const written = Number(value.toPrecision(10));
  return String(Object.is(written, -0) ? 0 : written);
}

function round12(value: number): number {
  const rounded = Number(value.toFixed(12));
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Where a plain frame looks: every number at its minimum, start and maximum in every combination, and each number in
 * turn at 48 even steps across its range with the others at those three values. A point that turns, or a formula that
 * curves, reaches its far places between a number's ends (review of #137); the frame's 15% margin covers what falls
 * between two steps.
 */
function frameCombos(numbers: readonly FigureLessonNumber[]): Array<Record<string, number>> {
  const combos = combinations(numbers);
  numbers.forEach((number, index) => {
    const others = combinations(numbers.filter((_, other) => other !== index));
    for (let step = 0; step <= 48; step += 1) {
      const value = number.min + (number.max - number.min) * step / 48;
      for (const rest of others) combos.push({ ...rest, [number.name]: value });
    }
  });
  return combos;
}

/** Each number in turn over its range in `steps` steps, the others at each of `rest(others)`'s combinations. */
function sweeps(
  numbers: readonly FigureLessonNumber[], steps: number, rest: (others: readonly FigureLessonNumber[]) => Array<Record<string, number>>,
): Array<{ name: string; rest: Record<string, number>; values: number[] }> {
  return numbers.flatMap((number, index) => rest(numbers.filter((_, other) => other !== index)).map((others) => ({
    name: number.name, rest: others,
    values: Array.from({ length: steps + 1 }, (_unused, step) => number.min + (number.max - number.min) * step / steps),
  })));
}

/** Each number at its start and at `count` evenly spaced values over its range, in every combination. */
function gridCombinations(numbers: readonly FigureLessonNumber[], count: number): Array<Record<string, number>> {
  let combos: Array<Record<string, number>> = [{}];
  for (const number of numbers) {
    const values = [number.initial, ...Array.from({ length: count }, (_unused, step) => number.min + (number.max - number.min) * step / Math.max(1, count - 1))];
    combos = combos.flatMap((combo) => values.map((value) => ({ ...combo, [number.name]: value })));
  }
  return combos;
}

/**
 * A formula's value at the lesson numbers' values, compiled once per formula and set of names: the checks of moving
 * constructions evaluate the same formulas at thousands of values (Codex review of #140: five arcs through moving points
 * took 2.2 s with a compile on every evaluation). Not finite fails, as `evaluateMathExpression` does.
 */
const COMPILED = new Map<string, CompiledMathExpression>();
function evaluateMathExpression(expression: string, variables: Record<string, number>): number {
  const names = Object.keys(variables).sort();
  const key = `${expression}\u0000${names.join(",")}`;
  let compiled = COMPILED.get(key);
  if (!compiled) {
    compiled = compileMathExpression(expression, names);
    if (COMPILED.size > 4096) COMPILED.clear();
    COMPILED.set(key, compiled);
  }
  const result = compiled(variables);
  if (!Number.isFinite(result)) throw new Error("Expression result is not finite");
  return result;
}

/** Each lesson number at its minimum, start and maximum, in every combination (at most 3^4 = 81). */
function combinations(numbers: readonly FigureLessonNumber[]): Array<Record<string, number>> {
  let combos: Array<Record<string, number>> = [{}];
  for (const number of numbers) {
    combos = combos.flatMap((combo) => [...new Set([number.min, number.initial, number.max])].map((value) => ({ ...combo, [number.name]: value })));
  }
  return combos;
}

function planeAxes(x: FigureAxis | undefined, y: FigureAxis | undefined): Record<string, unknown> {
  for (const [name, axis] of [["x", x], ["y", y]] as const) {
    if (!axis || !Number.isFinite(axis.min) || !Number.isFinite(axis.max) || !(axis.max > axis.min)) {
      throw new FigureError(name, "a coordinate plane or a grid needs its range, with max above min");
    }
  }
  return {
    x: { min: x!.min, max: x!.max, ...(x!.label ? { label: x!.label } : {}) },
    y: { min: y!.min, max: y!.max, ...(y!.label ? { label: y!.label } : {}) },
    equal_scale: true,
  };
}

/** Two lines that meet at less than this (degrees) are nearly parallel: a plain frame lets their crossing go (amendment 2). */
const FRAME_CROSSING_DEGREES = 15;

/**
 * A plain figure's frame: every place its points, circles and arcs reach over the lesson numbers' ranges, with room.
 *
 * Amendment 2: everything is held where the lesson starts. Elsewhere a crossing of two lines is held only where they
 * meet at FRAME_CROSSING_DEGREES or more: turned nearly parallel it runs off without bound (a line turning across two
 * parallels from 0° fitted a frame six times their width), so there it leaves the frame, as on paper, rather than
 * shrinking the whole figure; a circle or arc about it goes with it, whole. A crossing of circles stays on its circles
 * and is held everywhere. Where a crossing has no place it reaches nowhere.
 */
function plainAxes(places: ReadonlyArray<[number, number]>, keep?: FigureInput["keep_axes"]): Record<string, unknown> {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of places) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const span = Math.max(maxX - minX, maxY - minY, 1);
  const pad = span * .15;
  // A revision keeps the frame it was drawn with (review of #139): a side moves out only where a part needs the margin the
  // frame was drawn with (15% of the first span, which the kept frame holds as 0.15/1.3 of its own), so the parts already
  // on the board stay where they are, and a new part near an edge keeps the same room as the first ones (round 2).
  const keptMargin = keep ? Math.max(keep.x.max - keep.x.min, keep.y.max - keep.y.min) * .15 / 1.3 : 0;
  const side = (reach: number, padded: number, kept: number | undefined, low: boolean) =>
    kept === undefined ? padded
      : low ? (reach - keptMargin < kept - 1e-9 ? reach - keptMargin : kept)
        : (reach + keptMargin > kept + 1e-9 ? reach + keptMargin : kept);
  return {
    x: { min: round12(side(minX, minX - pad, keep?.x.min, true)), max: round12(side(maxX, maxX + pad, keep?.x.max, false)) },
    y: { min: round12(side(minY, minY - pad, keep?.y.min, true)), max: round12(side(maxY, maxY + pad, keep?.y.max, false)) },
    equal_scale: true,
  };
}
