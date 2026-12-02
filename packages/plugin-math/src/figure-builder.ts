/**
 * The figure (decision 0030): one instrument for points, segments, rays, lines, polygons, circles, arcs and angle
 * marks, on a numbered coordinate plane, a plain grid or a plain page. The author (the model, or Studio) writes the
 * figure as typed values: points by coordinates, by a distance and an angle from another point, or as the image of
 * another point under a slide, a turn, a reflection or a scale. A coordinate, a distance, an angle or a factor is a
 * number or a formula in the lesson numbers. Angles are in degrees, counter-clockwise from the right.
 *
 * The builder writes a `geometry` card: derived points become formulas in the lesson numbers (a binding cannot read
 * another binding), degrees become radians, and a plain figure's frame is fitted to every place its points reach.
 * Every length and angle shown is computed by the player from the figure as it stands, never written here.
 *
 * Limits keep every figure inside the kind's caps: at most 12 points, 8 circles and arcs and 16 other parts (64
 * bindings: 2 per moving point, at most 3 per circle or arc), formulas of at most 32 characters, and derived points
 * one step from points given by coordinates (a slide or a scale may also take a point at a distance and angle), so
 * no written formula passes the 256 characters a binding allows.
 */
import type { AuthoringAction, Placement } from "../../core/src/index.js";
import { compileMathExpression, evaluateMathExpression, referencedMathVariables } from "../../core/src/math-expression.js";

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
  | (PointCommon & { from: string; distance: FigureValue; angle: FigureValue })
  | (PointCommon & { image_of: string; move: FigureMove })
  | (PointCommon & { crossing: FigureCrossing });
/**
 * Where two fixed parts cross, computed here (amendment 1): two circles (compass marks), the point on the `side` of the
 * line from the first centre to the second ("left" is counter-clockwise from it); or two lines, each through two points.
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
/** An arc by its radius and its ends in degrees, or (amendment 1) through one or two fixed points: the radius and the ends are computed. */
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
}

class FigureError extends Error {
  constructor(path: string, message: string) { super(`figure ${path}: ${message}`); this.name = "FigureError"; }
}

type Source = "coordinates" | "polar" | "image";
interface Resolved { alias: string; source: Source; x: string; y: string; constant: boolean }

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
  const fixedAt = (name: string, at: string): [number, number] => {
    const point = pointByName(name, at);
    if (!point.constant) throw new FigureError(at, `'${name}' moves with a lesson number: a crossing or an arc through points is of fixed points`);
    return [evaluateMathExpression(point.x, {}), evaluateMathExpression(point.y, {})];
  };
  /** A number that no lesson number changes. */
  const constantValue = (raw: FigureValue, at: string): number => {
    const expression = value(raw, at);
    if (!isConstant(expression)) throw new FigureError(at, "a crossing or an arc through points is of fixed parts: no lesson number here");
    return evaluateMathExpression(expression, {});
  };
  /** Amendment 1: where two fixed circles, or two fixed lines, cross. */
  const crossingPoint = (crossing: FigureCrossing, at: string): [number, number] => {
    if (crossing?.circles !== undefined && crossing?.lines !== undefined) throw new FigureError(at, "a crossing of circles or of lines, not both");
    if (crossing?.lines !== undefined && crossing?.side !== undefined) throw new FigureError(`${at}.side`, "a side chooses between two circles' crossings");
    if (crossing?.circles !== undefined) {
      if (!Array.isArray(crossing.circles) || crossing.circles.length !== 2) throw new FigureError(`${at}.circles`, "two circles, each a center and a radius");
      crossing.circles.forEach((circle, k) => {
        if (!circle || typeof circle !== "object" || typeof circle.center !== "string" || circle.radius === undefined) throw new FigureError(`${at}.circles[${k}]`, "a circle is a center and a radius");
      });
      const [[c1x, c1y], [c2x, c2y]] = crossing.circles.map((circle, k) => fixedAt(circle.center, `${at}.circles[${k}].center`));
      const [r1, r2] = crossing.circles.map((circle, k) => constantValue(circle.radius, `${at}.circles[${k}].radius`));
      const d = Math.hypot(c2x - c1x, c2y - c1y);
      if (!(d > 0) || !(r1! > 0) || !(r2! > 0)) throw new FigureError(`${at}.circles`, "two circles with different centers and radii above 0");
      const a = (r1! * r1! - r2! * r2! + d * d) / (2 * d);
      const h2 = r1! * r1! - a * a;
      if (h2 < -1e-9 * Math.max(1, r1! * r1!)) throw new FigureError(`${at}.circles`, "the two circles do not meet");
      const h = Math.sqrt(Math.max(0, h2));
      const [ux, uy] = [(c2x - c1x) / d, (c2y - c1y) / d];
      const sign = crossing.side === "right" ? -1 : 1;
      if (crossing.side !== undefined && crossing.side !== "left" && crossing.side !== "right") throw new FigureError(`${at}.side`, "left or right");
      return [c1x + a * ux - sign * h * uy, c1y + a * uy + sign * h * ux];
    }
    if (crossing?.lines !== undefined) {
      if (!Array.isArray(crossing.lines) || crossing.lines.length !== 2 || crossing.lines.some((line) => !Array.isArray(line) || line.length !== 2)) {
        throw new FigureError(`${at}.lines`, "two lines, each through two points");
      }
      const [[p1, p2], [p3, p4]] = crossing.lines.map((line, k) => line.map((name, j) => fixedAt(name, `${at}.lines[${k}][${j}]`)));
      [[p1, p2], [p3, p4]].forEach(([a, b], k) => {
        if (Math.hypot(b![0] - a![0], b![1] - a![1]) < 1e-12) throw new FigureError(`${at}.lines[${k}]`, "a line is through two different points");
      });
      const [d1x, d1y, d2x, d2y] = [p2![0] - p1![0], p2![1] - p1![1], p4![0] - p3![0], p4![1] - p3![1]];
      const det = d1x * d2y - d1y * d2x;
      if (Math.abs(det) < 1e-12) throw new FigureError(`${at}.lines`, "the two lines are parallel");
      const t = ((p3![0] - p1![0]) * d2y - (p3![1] - p1![1]) * d2x) / det;
      return [p1![0] + t * d1x, p1![1] + t * d1y];
    }
    throw new FigureError(at, "a crossing of two circles or of two lines");
  };
  /**
   * Amendment 1: an arc through one or two fixed points, as a compass draws it. The radius is the first point's distance
   * from the center; the arc runs the short way from one point to the other, 12° past each, or 25° each side of one.
   */
  const arcThrough = (arc: FigureArc, path: string): { radius: string; start: string; end: string } => {
    if (!Array.isArray(arc.through) || arc.through.length < 1 || arc.through.length > 2) throw new FigureError(`${path}.through`, "one or two points the arc passes through");
    if (arc.radius !== undefined || arc.from !== undefined || arc.to !== undefined) throw new FigureError(`${path}.through`, "an arc through points takes no radius, from or to: they are computed");
    const [cx, cy] = fixedAt(arc.center, `${path}.center`);
    const ends = arc.through.map((name, k) => fixedAt(name, `${path}.through[${k}]`));
    const radius = Math.hypot(ends[0]![0] - cx, ends[0]![1] - cy);
    if (!(radius > 0)) throw new FigureError(`${path}.through`, "a point the arc passes through is not its center");
    if (ends[1] && Math.abs(Math.hypot(ends[1][0] - cx, ends[1][1] - cy) - radius) > 1e-6 * Math.max(1, radius)) {
      throw new FigureError(`${path}.through`, "the two points are not the same distance from the center");
    }
    const angle = ([x, y]: [number, number]) => Math.atan2(y - cy, x - cx) * 180 / Math.PI;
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
  const geometryPoints: Array<Record<string, unknown>> = [];
  points.forEach((point, index) => {
    const path = `points[${index}]`;
    if (typeof point.name !== "string" || !point.name.trim() || point.name.length > 24) throw new FigureError(`${path}.name`, "a name of 1 to 24 characters");
    if (resolved.has(point.name)) throw new FigureError(`${path}.name`, `'${point.name}' is written twice`);
    let x: string, y: string, source: Source;
    let interaction: Record<string, unknown> | undefined;
    if ("x" in point) {
      source = "coordinates";
      x = value(point.x, `${path}.x`);
      y = value(point.y, `${path}.y`);
    } else if ("from" in point) {
      source = "polar";
      const from = pointByName(point.from, `${path}.from`);
      if (from.source !== "coordinates") throw new FigureError(`${path}.from`, "a point at a distance and angle is measured from a point given by coordinates");
      const distance = value(point.distance, `${path}.distance`);
      const angle = value(point.angle, `${path}.angle`);
      x = `${from.x}+${distance}*cos(${radians(angle)})`;
      y = `${from.y}+${distance}*sin(${radians(angle)})`;
      // The learner turns this point about `from` when its angle is a lesson number itself (the player's turn control
      // sets the number to the pointer's angle, so nothing may be added to it).
      if (typeof point.angle === "string" && names.includes(point.angle.trim())) {
        interaction = { kind: "angle_control", variable: point.angle.trim(), center: from.alias };
        degreeNumbers.add(point.angle.trim());
      }
    } else if ("image_of" in point) {
      source = "image";
      const of = pointByName(point.image_of, `${path}.image_of`);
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
      source = "coordinates";
      const [px, py] = crossingPoint(point.crossing, `${path}.crossing`);
      x = `(${numeral(px)})`;
      y = `(${numeral(py)})`;
    } else {
      throw new FigureError(path, "a point is given by x and y, by from, distance and angle, by image_of and move, or by crossing");
    }
    const alias = `point-${index + 1}`;
    const entry: Resolved = { alias, source, x, y, constant: isConstant(x) && isConstant(y) };
    resolved.set(point.name, entry);
    geometryPoints.push({
      as: alias,
      x: 0, y: 0, // replaced below at the lesson numbers' starting values
      ...(point.hidden ? { visible: false } : { label: point.label ?? point.name }),
      ...(point.show_coordinates === true && !point.hidden ? { show_coordinates: true } : {}),
      ...appears(point.appears, `${path}.appears`),
      ...(interaction ? { interaction } : {}),
    });
  });

  function appears(raw: FigureAppears | undefined, path: string): Record<string, unknown> {
    if (raw === undefined) return {};
    if (!names.includes(raw.number)) throw new FigureError(`${path}.number`, `'${raw.number}' is not a lesson number`);
    if (!Number.isFinite(raw.from)) throw new FigureError(`${path}.from`, "must be a number");
    return { appears_from: { variable: raw.number, value: raw.from } };
  }

  const bindings: Array<Record<string, unknown>> = [];
  const initial = Object.fromEntries(numbers.map((number) => [number.name, number.initial]));
  const bind = (target: string, expression: string, path: string): number => {
    if (expression.length > 256) throw new FigureError(path, "the formula is too long once written out");
    const start = evaluateMathExpression(expression, initial);
    if (!isConstant(expression)) bindings.push({ target, expression });
    return start;
  };
  for (const [index, point] of points.entries()) {
    const entry = resolved.get(point.name)!;
    geometryPoints[index]!.x = round12(bind(`${entry.alias}.x`, entry.x, `points[${index}].x`));
    geometryPoints[index]!.y = round12(bind(`${entry.alias}.y`, entry.y, `points[${index}].y`));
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
  const sampleCombos = combinations(numbers);
  /** Each circle's and arc's centre and radius formula, for a plain figure's frame. */
  const reaches: Reach[] = [];
  const geometryCircles = circles.map((circle, index) => {
    const path = `circles[${index}]`;
    const alias = `circle-${index + 1}`;
    const center = pointByName(circle.center, `${path}.center`);
    let radius: string;
    if (circle.through !== undefined && circle.radius === undefined) {
      const through = pointByName(circle.through, `${path}.through`);
      if (center.source !== "coordinates" || through.source !== "coordinates") throw new FigureError(`${path}.through`, "a circle through a point needs its centre and that point given by coordinates");
      radius = `sqrt((${through.x}-${center.x})^2+(${through.y}-${center.y})^2)`;
    } else if (circle.radius !== undefined && circle.through === undefined) {
      radius = value(circle.radius, `${path}.radius`);
    } else {
      throw new FigureError(path, "a circle has a radius or a point it passes through, not both");
    }
    for (const combo of sampleCombos) {
      if (!(evaluateMathExpression(radius, combo) > 0)) throw new FigureError(`${path}.radius`, "must stay above 0 over the lesson numbers' ranges");
    }
    reaches.push({ center, radius });
    return {
      as: alias, center: center.alias, radius: round12(bind(`${alias}.radius`, radius, `${path}.radius`)),
      ...(circle.label ? { label: circle.label } : {}),
      ...appears(circle.appears, `${path}.appears`),
    };
  });
  const geometryArcs = arcs.map((arc, index) => {
    const path = `arcs[${index}]`;
    const alias = `arc-${index + 1}`;
    const center = pointByName(arc.center, `${path}.center`);
    const through = arc.through === undefined ? undefined : arcThrough(arc, path);
    const radius = through ? through.radius : value(arc.radius as FigureValue, `${path}.radius`);
    for (const combo of sampleCombos) {
      if (!(evaluateMathExpression(radius, combo) > 0)) throw new FigureError(`${path}.radius`, "must stay above 0 over the lesson numbers' ranges");
    }
    const [start, end] = through ? [through.start, through.end] : [radians(value(arc.from as FigureValue, `${path}.from`)), radians(value(arc.to as FigureValue, `${path}.to`))];
    reaches.push({ center, radius, start, end });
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
  if (bindings.length > 64) throw new FigureError("points", "the figure moves too many parts");

  const axes = input.frame === "plain" ? plainAxes(resolved, reaches, frameCombos(numbers), input.keep_axes) : planeAxes(input.x, input.y);
  const geometry: Record<string, unknown> = {
    ...(input.title ? { title: input.title } : {}),
    ...(input.frame === "coordinates" ? {} : { frame: input.frame }),
    ...(input.length_unit ? { length_unit: input.length_unit } : {}),
    axes,
    points: geometryPoints,
    ...(geometryPolygons.length ? { polygons: geometryPolygons } : {}),
    ...(geometryCircles.length ? { circles: geometryCircles } : {}),
    ...(geometrySegments.length ? { segments: geometrySegments } : {}),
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
  return {
    actions: [{ do: "write", as: base, kind: "geometry", role: input.role, content: geometry, place: input.place } as AuthoringAction],
    whole: base,
    parts,
    degree_numbers: [...degreeNumbers],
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

/** A circle (no angles) or an arc (its start and end, in radians) that a plain frame must hold. */
interface Reach { center: Resolved; radius: string; start?: string; end?: string }

/** A plain figure's frame: every place its points, circles and arcs reach over the lesson numbers' ranges, with room. */
function plainAxes(
  resolved: Map<string, Resolved>,
  reaches: readonly Reach[],
  combos: ReadonlyArray<Record<string, number>>,
  keep?: FigureInput["keep_axes"],
): Record<string, unknown> {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const take = (x: number, y: number, reach = 0) => {
    minX = Math.min(minX, x - reach); maxX = Math.max(maxX, x + reach);
    minY = Math.min(minY, y - reach); maxY = Math.max(maxY, y + reach);
  };
  for (const combo of combos) {
    for (const point of resolved.values()) take(evaluateMathExpression(point.x, combo), evaluateMathExpression(point.y, combo));
    for (const { center, radius, start, end } of reaches) {
      const [x, y, r] = [center.x, center.y, radius].map((expression) => evaluateMathExpression(expression, combo)) as [number, number, number];
      if (start === undefined || end === undefined) { take(x, y, r); continue; }
      // An arc reaches only the points along it (a compass mark is not its whole circle).
      const [from, to] = [evaluateMathExpression(start, combo), evaluateMathExpression(end, combo)];
      for (let step = 0; step <= 32; step += 1) {
        const angle = from + (to - from) * step / 32;
        take(x + r * Math.cos(angle), y + r * Math.sin(angle));
      }
    }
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
