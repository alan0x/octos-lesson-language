// Decision 0030: the numbers the player computes on a figure, and where it draws a ray or a line.
import test from "node:test";
import assert from "node:assert/strict";
import { angleMarkSweep, extendedSegmentEnds, formatGeometryLength, roundedAngleDegrees } from "../src/board-view.js";

const degrees = (at: [number, number], from: [number, number], to: [number, number]) => {
  const sweep = angleMarkSweep({ x: at[0], y: at[1] }, { x: from[0], y: from[1] }, { x: to[0], y: to[1] });
  return sweep && roundedAngleDegrees(sweep.sweep);
};

test("an angle mark is the smaller angle, whatever order its points are written in", () => {
  assert.equal(degrees([0, 0], [1, 0], [0, 1]), 90);
  assert.equal(degrees([0, 0], [0, 1], [1, 0]), 90);
  const at60 = [Math.cos(Math.PI / 3), Math.sin(Math.PI / 3)] as [number, number];
  assert.equal(degrees([0, 0], [1, 0], at60), 60);
  // A reflex reading is never shown: 300° counter-clockwise is 60° the other way.
  assert.equal(degrees([0, 0], at60, [1, 0]), 60);
  assert.equal(degrees([0, 0], [1, 0], [-1, 0]), 180);
  assert.equal(degrees([0, 0], [0, 0], [1, 0]), undefined, "no angle at a point that coincides with an arm");
});

test("sizes are rounded once, to one decimal place, and a right angle is the rounded 90", () => {
  assert.equal(roundedAngleDegrees(37.5 * Math.PI / 180), 37.5);
  assert.equal(roundedAngleDegrees(89.96 * Math.PI / 180), 90);
  assert.equal(roundedAngleDegrees(89.9 * Math.PI / 180), 89.9);
  assert.equal(formatGeometryLength(Math.hypot(3, 4)), "5");
  assert.equal(formatGeometryLength(Math.sqrt(16)), "4");
  assert.equal(formatGeometryLength(Math.sqrt(7)), "2.65");
  assert.equal(formatGeometryLength(-0.0001), "0");
});

test("a ray runs on past its second point and a line past both, beyond the frame", () => {
  const viewport = { xRange: { min: -5, max: 5 }, yRange: { min: -4, max: 4 } };
  const from = { x: 0, y: 0 }, to = { x: 1, y: 1 };
  assert.deepEqual(extendedSegmentEnds(from, to, undefined, viewport), { start: from, end: to });
  const ray = extendedSegmentEnds(from, to, "ray", viewport);
  assert.deepEqual(ray.start, from);
  assert.ok(ray.end.x > 5 && ray.end.y > 4 && Math.abs(ray.end.x - ray.end.y) < 1e-9);
  const line = extendedSegmentEnds(from, to, "line", viewport);
  assert.ok(line.start.x < -5 && line.start.y < -4 && line.end.x > 5);
  assert.deepEqual(extendedSegmentEnds(from, from, "line", viewport), { start: from, end: from }, "no direction, nothing extended");
});

test("amendment 1: a point's coordinates are written from where it is now, to one decimal place", async () => {
  const { formatGeometryCoordinates } = await import("../src/board-view.js");
  assert.equal(formatGeometryCoordinates(-1.0000000001, 1), "(\u22121, 1)");
  assert.equal(formatGeometryCoordinates(0.66, 1.34), "(0.7, 1.3)");
  assert.equal(formatGeometryCoordinates(-0.01, 4), "(0, 4)");
});
