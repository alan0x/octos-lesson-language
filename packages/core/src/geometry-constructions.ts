// Decision 0030 amendments 2 and 3: the figure's constructions, computed from the points as they stand. The player computes a
// crossing and an arc through points each time the lesson numbers change (`evaluateGeometryConstructions`, called from
// `evaluateContentBindings`), and the figure builder uses the same functions for the places it fits a frame to.

type JsonObject = Record<string, any>;

/**
 * Decision 0030 amendment 2: the figure's crossings and arcs through points, from the points as they now stand, in order.
 * Two parallel lines, two circles that do not meet, or a point that has no place leave the crossing with no place, and an
 * arc through it with none: they are hidden (`binding_undefined`) until the lesson numbers bring them back. Amendment 3
 * adds where a line meets a circle (its radius in `first_radius`): none where the line misses it, or, on a ray, where
 * the crossing lies behind the ray's start.
 */
export function evaluateGeometryConstructions(content: JsonObject): void {
  const points = (Array.isArray(content.points) ? content.points : []) as JsonObject[];
  const arcs = (Array.isArray(content.arcs) ? content.arcs : []) as JsonObject[];
  if (!points.some(isGeometryCrossing) && !arcs.some(isArcThrough)) return;
  const byId = new Map<string, JsonObject>();
  for (const point of points) if (point && typeof point.id === "string") byId.set(point.id, point);
  const place = (id: unknown): [number, number] | undefined => {
    const point = typeof id === "string" ? byId.get(id) : undefined;
    if (!point || point.binding_undefined === true) return undefined;
    const [x, y] = [Number(point.x), Number(point.y)];
    return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : undefined;
  };
  for (const point of points) {
    if (!isGeometryCrossing(point)) continue;
    // A radius binding with no value at these numbers has already left it with no place (evaluateContentBindings).
    if (point.binding_undefined === true) continue;
    const crossing = point.crossing as JsonObject;
    const found = Array.isArray(crossing.lines)
      ? geometryLinesCrossing(crossing.lines.map(place))
      : Array.isArray(crossing.circles)
        ? geometryCirclesCrossing(crossing.circles.map(place), [Number(point.first_radius), Number(point.second_radius)], crossing.side === "right" ? "right" : "left")
        : Array.isArray(crossing.line)
          ? geometryLineCircleCrossing(crossing.line.map(place), place(crossing.circle), Number(point.first_radius), crossing.side === "back" ? "back" : "forward", crossing.ray === true)
          : undefined;
    if (found) {
      [point.x, point.y] = [roundGeometry(found[0]), roundGeometry(found[1])];
      delete point.binding_undefined;
    } else {
      point.binding_undefined = true;
    }
  }
  for (const arc of arcs) {
    if (!isArcThrough(arc)) continue;
    const center = place(arc.center);
    const through = arc.through.map(place);
    const sweep = center && through.every(Boolean) ? geometryArcThrough(center, through as Array<[number, number]>) : undefined;
    if (sweep) {
      [arc.radius, arc.start_angle, arc.end_angle] = sweep.map(roundGeometry);
      delete arc.binding_undefined;
    } else {
      arc.binding_undefined = true;
    }
  }
}

/**
 * A geometry point that is a crossing: its `crossing` has lines or circles. A plot point's `crossing` (an axis label) is
 * not one, and is left as it is (Codex review of #140).
 */
function isGeometryCrossing(point: unknown): point is JsonObject {
  const crossing = (point as JsonObject | null)?.crossing;
  return Boolean(crossing && typeof crossing === "object" && (Array.isArray(crossing.lines) || Array.isArray(crossing.circles) || Array.isArray(crossing.line)));
}

function isArcThrough(arc: unknown): arc is JsonObject {
  return Array.isArray((arc as JsonObject | null)?.through);
}

/**
 * Clears the "no place" marks of the constructions before the bindings are evaluated again, as a hidden-when-undefined
 * binding's mark is: content is re-evaluated in place, and each pass decides afresh.
 */
export function clearGeometryConstructionMarks(content: JsonObject): void {
  for (const point of Array.isArray(content.points) ? content.points : []) if (isGeometryCrossing(point)) delete point.binding_undefined;
  for (const arc of Array.isArray(content.arcs) ? content.arcs : []) if (isArcThrough(arc)) delete arc.binding_undefined;
}

/** Where the line through the first two points meets the line through the last two; none when they are parallel. */
export function geometryLinesCrossing(ends: ReadonlyArray<[number, number] | undefined>, parallel = 1e-9): [number, number] | undefined {
  if (ends.length !== 4 || ends.some((end) => end === undefined)) return undefined;
  const [p1, p2, p3, p4] = ends as Array<[number, number]>;
  const [d1x, d1y, d2x, d2y] = [p2![0] - p1![0], p2![1] - p1![1], p4![0] - p3![0], p4![1] - p3![1]];
  const scale = Math.max(Math.hypot(d1x, d1y), 1e-300) * Math.max(Math.hypot(d2x, d2y), 1e-300);
  const det = d1x * d2y - d1y * d2x;
  // Parallel when the sine of the angle between them is below `parallel`: 1e-9 for the player, above the rounding of a
  // figure's written numbers (ten digits), so lines turned parallel never meet far off the board. The builder meets fixed
  // lines to 1e-12, as before amendment 2 (Codex review of #140, and its confirmation).
  if (Math.hypot(d1x, d1y) < 1e-12 || Math.hypot(d2x, d2y) < 1e-12 || Math.abs(det) < parallel * scale) return undefined;
  const t = ((p3![0] - p1![0]) * d2y - (p3![1] - p1![1]) * d2x) / det;
  return [p1![0] + t * d1x, p1![1] + t * d1y];
}

/**
 * Where two circles meet, on the `side` of the line from the first center to the second ("left" is counter-clockwise from
 * it); none when they do not meet. Circles that touch meet at one point, on either side.
 */
export function geometryCirclesCrossing(centers: ReadonlyArray<[number, number] | undefined>, radii: readonly [number, number], side: "left" | "right"): [number, number] | undefined {
  if (centers.length !== 2 || centers.some((center) => center === undefined)) return undefined;
  const [[c1x, c1y], [c2x, c2y]] = centers as Array<[number, number]>;
  const [r1, r2] = radii;
  const d = Math.hypot(c2x - c1x, c2y - c1y);
  if (!(d > 0) || !(r1 > 0) || !(r2 > 0)) return undefined;
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  const h2 = r1 * r1 - a * a;
  // Touching within rounding, measured against the figure's own size: tiny circles apart do not meet (Codex review of #140).
  if (h2 < -1e-9 * Math.max(r1 * r1, r2 * r2, d * d)) return undefined;
  const h = Math.sqrt(Math.max(0, h2));
  const [ux, uy] = [(c2x - c1x) / d, (c2y - c1y) / d];
  const sign = side === "right" ? -1 : 1;
  return [c1x + a * ux - sign * h * uy, c1y + a * uy + sign * h * ux];
}

/**
 * Decision 0030 amendment 3: where the line through `ends` meets the circle of `radius` about `center`. Of its two
 * crossings, "forward" is the one farther along the line from its first point toward its second, "back" the nearer one;
 * a line that touches the circle meets it once, either way. With `ray`, it is the first crossing on the ray from the
 * first point through the second, ahead of it (`side` is not read), so an arm turned away from the circle meets nothing
 * behind or at its vertex.
 * None when the line misses the circle or a point has no place.
 */
export function geometryLineCircleCrossing(
  ends: ReadonlyArray<[number, number] | undefined>, center: [number, number] | undefined, radius: number, side: "forward" | "back", ray = false,
): [number, number] | undefined {
  if (ends.length !== 2 || ends.some((end) => end === undefined) || !center || !(radius > 0)) return undefined;
  const [[ax, ay], [bx, by]] = ends as Array<[number, number]>;
  const [dx, dy] = [bx! - ax!, by! - ay!];
  const length = Math.hypot(dx, dy);
  if (!(length > 1e-12)) return undefined;
  const [ux, uy] = [dx / length, dy / length];
  // The foot of the perpendicular from the center, `along` from the first point; the crossings are either side of it.
  const along = (center[0] - ax!) * ux + (center[1] - ay!) * uy;
  const [fx, fy] = [ax! + along * ux - center[0], ay! + along * uy - center[1]];
  const h2 = radius * radius - (fx * fx + fy * fy);
  // Touching within rounding, measured against the figure's own size, as two circles are (Codex review of #140).
  if (h2 < -1e-9 * Math.max(radius * radius, fx * fx + fy * fy)) return undefined;
  const half = Math.sqrt(Math.max(0, h2));
  let t: number;
  if (ray) {
    // An arm meets the circle where it first reaches it ahead of its vertex: the near crossing from outside, the one
    // crossing from inside or on it. A crossing at the vertex itself (an arm turned out of a circle the vertex lies on)
    // is no place: within 1e-6 of the figure's size, above the rounding of a vertex written to ten digits, so a vertex a
    // rounding inside its circle does not put the point on itself (review of #141). `side` is not read.
    const ahead = 1e-6 * Math.max(1, radius, Math.abs(along));
    const found = [along - half, along + half].find((each) => each > ahead);
    if (found === undefined) return undefined;
    t = found;
  } else {
    t = along + (side === "back" ? -1 : 1) * half;
  }
  return [ax! + t * ux, ay! + t * uy];
}

/**
 * An arc through one or two points, as a compass draws it: its radius is the first point's distance from the center; it
 * runs the short way from one point to the other, 12° past each, or 25° each side of one. Radians: [radius, start, end].
 */
export function geometryArcThrough(center: [number, number], through: ReadonlyArray<[number, number]>): [number, number, number] | undefined {
  const [cx, cy] = center;
  const first = through[0];
  if (!first) return undefined;
  const radius = Math.hypot(first[0] - cx, first[1] - cy);
  if (!(radius > 1e-12)) return undefined;
  const angle = ([x, y]: [number, number]) => Math.atan2(y - cy, x - cx) * 180 / Math.PI;
  let low: number, high: number;
  const second = through[1];
  if (second) {
    if (!(Math.hypot(second[0] - cx, second[1] - cy) > 1e-12)) return undefined;
    const start = angle(first);
    const turn = ((angle(second) - start + 540) % 360) - 180;
    [low, high] = turn >= 0 ? [start - 12, start + turn + 12] : [start + turn - 12, start + 12];
  } else {
    [low, high] = [angle(first) - 25, angle(first) + 25];
  }
  return [radius, low * Math.PI / 180, high * Math.PI / 180];
}

function roundGeometry(value: number): number {
  const rounded = Number(value.toFixed(12));
  return Object.is(rounded, -0) ? 0 : rounded;
}
