// Decision 0030 amendment 1 (owner, 2026-12-01): a later section adds parts to a figure, and the figure keeps its
// sliders. A geometry revision carries the card's bindings, checked as when it was written; every other kind's revision
// still carries none. A point may show its coordinates, written by the player as it moves.
import test from "node:test";
import assert from "node:assert/strict";
import {
  assertAuthoringSchema, assertExecutionSupported, deriveExecutionRequirements, normalizeAuthoringLesson, reduceCanonicalEvents,
  setLessonVariables, validateAuthoringLesson, OLL_PLAYER_EXECUTION_VERSION, type AuthoringLesson,
} from "../../core/src/index.js";
import { buildFigure, type FigureInput } from "../src/index.js";
import { figurePlace } from "./figure-examples.js";

const host = { lessonId: "revise", boardId: "b", baseRevision: 0, regionIntent: "new_topic" as const };
const base: Omit<FigureInput, "as" | "role" | "place"> = {
  frame: "plain",
  numbers: [{ name: "n1", initial: 65, min: 10, max: 170 }],
  points: [{ name: "O", x: 0, y: 0 }, { name: "A", x: -3, y: 0 }, { name: "B", x: 3, y: 0 }, { name: "C", from: "O", distance: 3, angle: "n1" }],
  segments: [{ from: "A", to: "B", kind: "line" }, { from: "O", to: "C", kind: "ray" }],
};
// The same figure with the parts a later section adds: the second angle and C's coordinates.
const grown: Omit<FigureInput, "as" | "role" | "place"> = {
  ...base,
  points: [...base.points.slice(0, 3), { name: "C", from: "O", distance: 3, angle: "n1" }],
  angles: [{ at: "O", from: "B", to: "C", show: "size" }, { at: "O", from: "C", to: "A", show: "size" }],
};

function lesson(revisionContent: Record<string, unknown>, target = "f"): AuthoringLesson {
  const first = buildFigure({ as: "f", role: "main_visual", place: figurePlace, ...base });
  return {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Angles on a line", goals: ["g"],
      variables: [{ as: "n1", initial: 65, min: 10, max: 170, label: "angle", unit: "°", control: { kind: "slider", step: 1 } }] },
    steps: [
      { key: "s1", purpose: "the figure", beats: [{ key: "b1", say: "Here is the line.", actions: [...first.actions, { do: "write", as: "note", kind: "note", role: "note", content: { text: "A note." }, place: { relation: "new_region" } }] }] },
      { key: "s2", purpose: "the angles", beats: [{ key: "b2", say: "Now both angles.", actions: [{ do: "revise", target, content: revisionContent, reason: "add the angles the narration names" }] }] },
    ],
    close: { summary: "Done.", focus: ["f"] },
  } as unknown as AuthoringLesson;
}

const grownContent = () => (buildFigure({ as: "f", role: "main_visual", place: figurePlace, ...grown }).actions[0] as any).content;

test("a figure revised by a later section keeps its bindings: the added parts move with the slider", () => {
  assert.equal(OLL_PLAYER_EXECUTION_VERSION, "0.28.0"); // 0.28.0: card tasks without hints, their target marked (decision 0032 amendment 5)
  const revised = lesson(grownContent());
  assertAuthoringSchema(revised);
  validateAuthoringLesson(revised);
  const events = normalizeAuthoringLesson(revised, host);
  assert.ok(deriveExecutionRequirements(events).requiredCapabilities.includes("geometry:revised-bindings"));
  assert.doesNotThrow(() => assertExecutionSupported(events));
  let board = reduceCanonicalEvents(events);
  const figure = () => Object.values(board.nodes).find((node: any) => node.kind === "geometry") as any;
  assert.equal(figure().content.angle_marks.length, 2);
  board = setLessonVariables(board, { n1: 120 });
  const c = figure().content.points.find((point: any) => point.label === "C");
  assert.ok(Math.abs(c.x - 3 * Math.cos(120 * Math.PI / 180)) < 1e-9 && Math.abs(c.y - 3 * Math.sin(120 * Math.PI / 180)) < 1e-9, JSON.stringify(c));
});

test("a revision's bindings are checked as a write's: an unknown variable is refused, and other kinds take none", () => {
  const unknown = grownContent();
  unknown.bindings = unknown.bindings.map((binding: any) => ({ ...binding, expression: binding.expression.replaceAll("n1", "n9") }));
  assert.throws(() => validateAuthoringLesson(lesson(unknown)), /n9|not declared|Unknown variable/u);
  assert.throws(() => validateAuthoringLesson(lesson({ text: "A note.", bindings: [{ target: "x", expression: "n1" }] }, "note")), (error: any) => error.code === "OLL_INVALID_BINDING");
});

test("a point may show its coordinates; the player writes them as it moves", () => {
  const content = grownContent();
  const c = content.points.find((point: any) => point.label === "C");
  c.show_coordinates = true;
  const revised = lesson(content);
  assertAuthoringSchema(revised);
  validateAuthoringLesson(revised);
  const requirements = deriveExecutionRequirements(normalizeAuthoringLesson(revised, host));
  assert.ok(requirements.requiredCapabilities.includes("geometry:point-coordinates"));
});

test("amendment 1: a construction's crossings and its compass arcs are computed, so the arcs meet where the points are", () => {
  // Paid run 1's FIG-07 typed C at (0, 3.5) and each arc as ±40° about its center: C lies 49° from A, so the arcs ended
  // before they met. Here the author names what crosses and what the arcs pass through.
  const built = buildFigure({ as: "f", role: "main_visual", place: figurePlace, frame: "plain",
    points: [
      { name: "A", x: -3, y: 0 }, { name: "B", x: 3, y: 0 },
      { name: "C", crossing: { circles: [{ center: "A", radius: 4.6 }, { center: "B", radius: 4.6 }], side: "left" } },
      { name: "D", crossing: { circles: [{ center: "A", radius: 4.6 }, { center: "B", radius: 4.6 }], side: "right" } },
      { name: "O", crossing: { lines: [["A", "B"], ["C", "D"]] }, show_coordinates: true },
    ],
    arcs: [{ center: "A", through: ["C", "D"] }, { center: "B", through: ["C", "D"] }],
    segments: [{ from: "A", to: "B" }, { from: "C", to: "D", kind: "line" }],
  });
  const content = (built.actions[0] as any).content;
  const at = (label: string) => content.points.find((point: any) => point.label === label);
  const height = Math.sqrt(4.6 * 4.6 - 9);
  assert.ok(Math.abs(at("C").x) < 1e-9 && Math.abs(at("C").y - height) < 1e-9, JSON.stringify(at("C")));
  assert.ok(Math.abs(at("D").y + height) < 1e-9);
  assert.ok(Math.abs(at("O").x) < 1e-9 && Math.abs(at("O").y) < 1e-9);
  assert.equal(at("O").show_coordinates, true);
  // Each arc spans both crossings with room to spare, so the two arcs visibly meet at C and D.
  const toC = Math.atan2(height, 3);
  for (const arc of content.arcs) {
    assert.ok(Math.abs(arc.radius - 4.6) < 1e-9);
    const span = arc.end_angle - arc.start_angle;
    assert.ok(span > 2 * toC, `arc spans ${span} radians`);
  }
  assert.ok(content.arcs[0].start_angle < -toC && content.arcs[0].end_angle > toC);
});

test("amendment 1: crossings and arcs through points refuse what cannot be drawn; a moving one is the player's (amendment 2)", () => {
  const build = (points: any[], arcs: any[] = []) => () => buildFigure({ as: "f", role: "main_visual", place: figurePlace, frame: "plain", points, arcs });
  const AB = [{ name: "A", x: -3, y: 0 }, { name: "B", x: 3, y: 0 }];
  assert.throws(build([...AB, { name: "C", crossing: { circles: [{ center: "A", radius: 2 }, { center: "B", radius: 2 }] } }]), /do not meet/u);
  assert.throws(build([...AB, { name: "C", crossing: { lines: [["A", "B"], ["A", "B"]] } }]), /parallel/u);
  assert.throws(build([...AB, { name: "P", x: 0, y: 4 }], [{ center: "A", through: ["B", "P"] }]), /same distance/u);
  assert.throws(build([...AB], [{ center: "A", through: ["B"], radius: 6 }]), /computed/u);
  // Amendment 2: a crossing of a moving part is the player's (figure-constructions.test.ts).
  const moving = buildFigure({ as: "f", role: "main_visual", place: figurePlace, frame: "plain", numbers: [{ name: "n1", initial: 0, min: -1, max: 1 }],
    points: [{ name: "A", x: "n1", y: 0 }, { name: "B", x: 3, y: 0 }, { name: "P", x: 0, y: 2 }, { name: "Q", x: 1, y: 3 }, { name: "C", crossing: { lines: [["A", "B"], ["P", "Q"]] } }] });
  assert.deepEqual((moving.actions[0] as any).content.points[4].crossing, { lines: ["point-1", "point-2", "point-3", "point-4"] });
});

test("review of #139: a revised plain figure keeps its frame, and crossings refuse malformed input by its path", () => {
  const first = buildFigure({ as: "f", role: "main_visual", place: figurePlace, ...base });
  const firstAxes = (first.actions[0] as any).content.axes;
  // The same figure with a point inside the old frame: the frame does not move.
  const inside = buildFigure({ as: "f", role: "main_visual", place: figurePlace, ...base, points: [...base.points, { name: "E", x: 0.5, y: 0.5 }],
    keep_axes: { x: firstAxes.x, y: firstAxes.y } });
  assert.deepEqual([(inside.actions[0] as any).content.axes.x.min, (inside.actions[0] as any).content.axes.x.max, (inside.actions[0] as any).content.axes.y.min, (inside.actions[0] as any).content.axes.y.max],
    [firstAxes.x.min, firstAxes.x.max, firstAxes.y.min, firstAxes.y.max]);
  // A point past it grows the frame only on that side.
  const outside = buildFigure({ as: "f", role: "main_visual", place: figurePlace, ...base, points: [...base.points, { name: "E", x: 0, y: -6 }],
    keep_axes: { x: firstAxes.x, y: firstAxes.y } });
  const grown = (outside.actions[0] as any).content.axes;
  assert.equal(grown.y.max, firstAxes.y.max);
  assert.ok(grown.y.min < -6);
  // Round 2: a new part just inside the kept frame gets the same margin as the first parts, on its side only.
  const nearEdge = buildFigure({ as: "f", role: "main_visual", place: figurePlace, ...base, points: [...base.points, { name: "E", x: firstAxes.x.max - 0.01, y: 0 }],
    keep_axes: { x: firstAxes.x, y: firstAxes.y } });
  const nearAxes = (nearEdge.actions[0] as any).content.axes;
  assert.ok(nearAxes.x.max > firstAxes.x.max + 0.5, JSON.stringify(nearAxes));
  assert.deepEqual([nearAxes.x.min, nearAxes.y.min, nearAxes.y.max], [firstAxes.x.min, firstAxes.y.min, firstAxes.y.max]);
  assert.throws(() => buildFigure({ as: "f", role: "main_visual", place: figurePlace, ...base, keep_axes: { x: firstAxes.x } as any }), /keep_axes\.y/u);
  assert.throws(() => buildFigure({ as: "f", role: "main_visual", place: figurePlace, ...base, keep_axes: { x: { min: 1, max: -1 }, y: firstAxes.y } }), /keep_axes\.x/u);
  const build = (crossing: any, extra: any[] = []) => () => buildFigure({ as: "f", role: "main_visual", place: figurePlace, frame: "plain",
    points: [{ name: "A", x: -3, y: 0 }, { name: "B", from: "A", distance: 6, angle: 0 }, ...extra, { name: "C", crossing }] });
  assert.throws(build({ circles: [{ center: "A", radius: 4 }, null] }), /circles\[1\]: a circle is a center and a radius/u);
  assert.throws(build({ lines: [["A", "A"], ["A", "B"]] }), /two different points/u);
  assert.throws(build({ circles: [{ center: "A", radius: 4 }, { center: "B", radius: 4 }], lines: [["A", "B"], ["A", "B"]] }), /not both/u);
  assert.throws(build({ lines: [["A", "B"], ["A", "B"]], side: "left" }), /side/u);
  assert.throws(build({ side: "left" }), /two circles or of two lines/u);
  // B is fixed though given by a distance and an angle: a crossing of circles about it is computed.
  assert.doesNotThrow(build({ circles: [{ center: "A", radius: 4 }, { center: "B", radius: 4 }], side: "left" }));
});
