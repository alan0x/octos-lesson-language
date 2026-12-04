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

// Where a label is written (a label keeps clear of the labels and points drawn before it).
test("a label keeps its usual spot whenever it covers nothing there", async () => {
  const { chooseGeometryLabelSpot, geometryLabelBox } = await import("../src/board-view.js");
  const frame = { width: 404, height: 280 };
  const spots = [{ x: 107, y: 93, anchor: "start" as const }, { x: 93, y: 93, anchor: "end" as const }, { x: 107, y: 114, anchor: "start" as const }];
  assert.equal(chooseGeometryLabelSpot("A", spots, [], frame), 0);
  // A label far away, and a line right through the usual spot, do not move it.
  const far = geometryLabelBox("B", { x: 300, y: 200, anchor: "start" });
  assert.equal(chooseGeometryLabelSpot("A", spots, [far], frame, [[0, 90, 404, 90]]), 0);
});

test("a label that would cover another label or a point takes the first of its spots that covers nothing", async () => {
  const { chooseGeometryLabelSpot, geometryLabelBox } = await import("../src/board-view.js");
  const frame = { width: 404, height: 280 };
  const spots = [{ x: 107, y: 93, anchor: "start" as const }, { x: 93, y: 93, anchor: "end" as const }, { x: 107, y: 114, anchor: "start" as const }, { x: 93, y: 114, anchor: "end" as const }];
  const size = geometryLabelBox("θ = 35°", { x: 120, y: 92, anchor: "middle" });
  assert.equal(chooseGeometryLabelSpot("A", spots, [size], frame), 1, "above left: the size is written above right");
  // A point's dot above left as well: below right.
  const dot = { left: 82, right: 93, top: 80, bottom: 91 };
  assert.equal(chooseGeometryLabelSpot("A", spots, [size, dot], frame), 2);
  // Nothing free: the spot that covers the fewest.
  const below = [geometryLabelBox("M", spots[2]!), geometryLabelBox("N", spots[3]!), geometryLabelBox("K", spots[3]!)];
  assert.equal(chooseGeometryLabelSpot("A", spots, [size, dot, ...below], frame), 0);
  assert.equal(chooseGeometryLabelSpot("A", spots, [size, size, dot, ...below], frame), 1);
});

test("a moved label stays inside the picture and, among free spots, off the lines", async () => {
  const { chooseGeometryLabelSpot, geometryLabelBox } = await import("../src/board-view.js");
  const frame = { width: 404, height: 280 };
  // A point at the picture's left edge: above left would be cut off, so below right.
  const edge = [{ x: 9, y: 93, anchor: "start" as const }, { x: -5, y: 93, anchor: "end" as const }, { x: 9, y: 114, anchor: "start" as const }];
  assert.equal(chooseGeometryLabelSpot("Start", edge, [geometryLabelBox("5 blocks", edge[0]!)], frame), 2);
  // A spot outside the picture that covers nothing loses to one inside it that covers a label (review of #144).
  const small = { width: 100, height: 100 };
  const crowded = [{ x: 20, y: 20, anchor: "start" as const }, { x: -20, y: 20, anchor: "start" as const }, { x: 20, y: 40, anchor: "start" as const }];
  const there = [geometryLabelBox("B", crowded[0]!), geometryLabelBox("C", crowded[0]!), geometryLabelBox("D", crowded[2]!)];
  assert.equal(chooseGeometryLabelSpot("A", crowded, there, small), 2);
  // A usual spot that covers nothing but is cut off by the picture's top: a spot inside the picture (round 2).
  const top = [{ x: 207, y: 4, anchor: "start" as const }, { x: 193, y: 4, anchor: "end" as const }, { x: 207, y: 25, anchor: "start" as const }];
  assert.equal(chooseGeometryLabelSpot("A", top, [], frame), 2);
  assert.equal(chooseGeometryLabelSpot("A", top.slice(0, 2), [], frame), 0, "no spot inside: the usual one");
  // Two free spots: the one no line runs through, though it comes later.
  const spots = [{ x: 107, y: 93, anchor: "start" as const }, { x: 93, y: 93, anchor: "end" as const }, { x: 107, y: 114, anchor: "start" as const }];
  const taken = [geometryLabelBox("θ", spots[0]!)];
  assert.equal(chooseGeometryLabelSpot("A", spots, taken, frame, [[60, 88, 100, 88]]), 2);
  assert.equal(chooseGeometryLabelSpot("A", spots, taken, frame, []), 1);
  // The chords of one curve (a circle's outline) count as one line: two chords of curve 1 through the second spot
  // tie with the one line through the third, and the earlier spot wins. Counted apart, they would lose to it.
  const curve = [[60, 86, 90, 89, 1], [90, 89, 120, 92, 1], [100, 108, 130, 108]] as const;
  assert.equal(chooseGeometryLabelSpot("A", spots, taken, frame, curve), 1);
  assert.equal(chooseGeometryLabelSpot("A", spots, taken, frame, [[60, 86, 90, 89], [90, 89, 120, 92], [100, 108, 130, 108]]), 2, "as separate lines, two are more than one");
  // An angle's size leaves a spot a circle's outline runs through, as it leaves one a line runs through.
  assert.equal(chooseGeometryLabelSpot("θ = 40.0°", spots, [], frame, [[100, 86, 120, 88, 1], [120, 88, 150, 92, 1]], undefined, true), 1);
});

test("a moved label stays where it moved to while that spot is free; an angle's size also leaves a spot a line runs through", async () => {
  const { chooseGeometryLabelSpot, geometryLabelBox } = await import("../src/board-view.js");
  const frame = { width: 404, height: 280 };
  const spots = [{ x: 107, y: 93, anchor: "start" as const }, { x: 93, y: 93, anchor: "end" as const }, { x: 107, y: 114, anchor: "start" as const }];
  // The usual spot is free again, but the label was last at spot 2: it stays.
  assert.equal(chooseGeometryLabelSpot("A", spots, [], frame, [], 2), 2);
  // Spot 2 is taken now: back to the usual spot.
  assert.equal(chooseGeometryLabelSpot("A", spots, [geometryLabelBox("M", spots[2]!)], frame, [], 2), 0);
  assert.equal(chooseGeometryLabelSpot("A", spots, [], frame, [], 7), 0, "a remembered spot the label no longer has");
  // An angle's size: a line through the usual spot, or within 2 px of it, moves it; any other label stays.
  const arm: [number, number, number, number] = [100, 95.5, 140, 95.5];
  assert.equal(chooseGeometryLabelSpot("35°", spots, [], frame, [arm]), 0);
  assert.equal(chooseGeometryLabelSpot("35°", spots, [], frame, [arm], undefined, true), 1);
  assert.equal(chooseGeometryLabelSpot("35°", spots, [], frame, [[100, 100, 140, 100]], undefined, true), 0, "a line 5 px below the text");
});

// A point's name moves off an axis or a right-angle square (the second step, after every label is written).
test("a point's name moves off an axis or a right-angle square, and no other line moves it", async () => {
  const { moveGeometryLabelOffLines } = await import("../src/board-view.js");
  const frame = { width: 404, height: 280 };
  // A point 20 px left of the y-axis: above right, then above left, below right, below left.
  const spots = [{ x: 187, y: 93, anchor: "start" as const }, { x: 173, y: 93, anchor: "end" as const }, { x: 187, y: 114, anchor: "start" as const }, { x: 173, y: 114, anchor: "end" as const }];
  const yAxis = [200, 0, 200, 280] as const;
  const move = (name: string, others: Parameters<typeof moveGeometryLabelOffLines>[4] = [], lines: Parameters<typeof moveGeometryLabelOffLines>[7] = [], previous?: number, keptOff: Parameters<typeof moveGeometryLabelOffLines>[6] = [yAxis], at = spots) =>
    moveGeometryLabelOffLines(name, name, at, 0, others, frame, keptOff, lines, previous);
  // The axis runs through the name above right: above left.
  assert.equal(move("A(−3, 2)"), 1);
  // No axis and no square through it: it stays, whatever other line runs through it.
  assert.equal(move("A(−3, 2)", [], [[150, 88, 260, 88]], undefined, []), 0);
  assert.equal(move("A(−3, 2)", [], [yAxis], undefined, []), 0, "an axis that is only among the figure's lines");
  // A short name that does not reach the axis stays.
  assert.equal(move("A"), 0);
  // A right-angle square's sides, which are not among the figure's lines: the corner's name moves off them.
  const corner = [{ x: 107, y: 93, anchor: "start" as const }, { x: 93, y: 93, anchor: "end" as const }];
  assert.equal(move("C", [], [], undefined, [[112.4, 100, 112.4, 87.6], [112.4, 87.6, 100, 87.6]], corner), 1);
  // A spot the picture's edge would cut is not taken: with the axis through both spots inside it, the name stays.
  const edge = [{ x: 27, y: 93, anchor: "start" as const }, { x: 13, y: 93, anchor: "end" as const }, { x: 27, y: 114, anchor: "start" as const }, { x: 13, y: 114, anchor: "end" as const }];
  assert.equal(move("A(−3, 2)", [], [], undefined, [[40, 0, 40, 280]], edge), 0);
});

test("a point's name never moves onto a label, takes the clear spot fewest lines run through, and stays where it moved", async () => {
  const { moveGeometryLabelOffLines, geometryLabelBox } = await import("../src/board-view.js");
  const frame = { width: 404, height: 280 };
  const spots = [{ x: 187, y: 93, anchor: "start" as const }, { x: 173, y: 93, anchor: "end" as const }, { x: 187, y: 114, anchor: "start" as const }, { x: 173, y: 114, anchor: "end" as const }];
  const yAxis = [200, 0, 200, 280] as const;
  const aboveLeft = geometryLabelBox("B(3, 2)", spots[1]!), belowLeft = geometryLabelBox("C(3, 1)", spots[3]!);
  // A label above left, written before or after this name: below left. Labels on both: it stays where it is,
  // with the axis through it, and no label is covered.
  assert.equal(moveGeometryLabelOffLines("A(−3, 2)", "A(−3, 2)", spots, 0, [aboveLeft], frame, [yAxis]), 3);
  assert.equal(moveGeometryLabelOffLines("A(−3, 2)", "A(−3, 2)", spots, 0, [aboveLeft, belowLeft], frame, [yAxis]), 0);
  // Two clear spots: the one no line of the figure runs through, though it comes later. Without the figure's lines
  // the earlier one wins, so this fails if only the axes were counted (review of #146).
  assert.equal(moveGeometryLabelOffLines("A(−3, 2)", "A(−3, 2)", spots, 0, [], frame, [yAxis], [[100, 90, 172, 90]]), 3);
  assert.equal(moveGeometryLabelOffLines("A(−3, 2)", "A(−3, 2)", spots, 0, [], frame, [yAxis], [[100, 111, 172, 111]]), 1);
  assert.equal(moveGeometryLabelOffLines("A(−3, 2)", "A(−3, 2)", spots, 0, [], frame, [yAxis], []), 1);
  // A side of the figure through every clear spot: one line there as here, so the name stays on the axis.
  assert.equal(moveGeometryLabelOffLines("A(−3, 2)", "A(−3, 2)", spots, 0, [], frame, [yAxis], [[100, 90, 172, 90], [100, 111, 172, 111]]), 0);
  // A side through each other spot too, and a square's two sides through the name where it is: one line is fewer than two.
  assert.equal(moveGeometryLabelOffLines("A(−3, 2)", "A(−3, 2)", spots, 0, [], frame, [[192.4, 100, 192.4, 87.6], [192.4, 87.6, 180, 87.6]], [[100, 90, 172, 90], [100, 111, 172, 111], [188, 111, 260, 111]]), 1);
  // The spot it was given is not the usual one (a label moved it there first): it is judged where it was given.
  assert.equal(moveGeometryLabelOffLines("A(−3, 2)", "A(−3, 2)", spots, 2, [], frame, [yAxis]), 1);
  assert.equal(moveGeometryLabelOffLines("A(−3, 2)", "A(−3, 2)", spots, 3, [], frame, [yAxis]), 3);
  // A new spot is chosen for the name at its longest; where it moved to, it stays while the name as written is clear.
  // A tick number that only the room reaches: a new spot would be below left, but a name already above left stays.
  const tick = { left: 100, right: 120, top: 80, bottom: 96 };
  assert.equal(moveGeometryLabelOffLines("A(−3.0, 2.0)", "A(−3, 2)", spots, 0, [tick], frame, [yAxis]), 3);
  assert.equal(moveGeometryLabelOffLines("A(−3.0, 2.0)", "A(−3, 2)", spots, 0, [tick], frame, [yAxis], [], 1), 1);
  assert.equal(moveGeometryLabelOffLines("A(−3.0, 2.0)", "A(−3, 2)", spots, 0, [{ ...tick, right: 140 }], frame, [yAxis], [], 1), 3, "the written name reaches it too");
  // The point crossed the axis: above left has the axis through it now, above right is clear again.
  const beyond = spots.map((spot) => ({ ...spot, x: spot.x + 40 }));
  assert.equal(moveGeometryLabelOffLines("A(3.0, 2.0)", "A(3, 2)", beyond, 0, [], frame, [yAxis], [], 1), 0);
  assert.equal(moveGeometryLabelOffLines("A(3.0, 2.0)", "A(3, 2)", beyond, 0, [], frame, [yAxis], [], 9), 0, "a remembered spot the name no longer has");
});

test("only the drawn part of a line is counted for a point's name: lines are cut to the plot", async () => {
  const { geometryDrawnLines, moveGeometryLabelOffLines } = await import("../src/board-view.js");
  const plot = { left: 40, right: 360, top: 20, bottom: 260 };
  // Inside, crossing the edge, wholly outside (above the plot), and a circle's chord that keeps its curve's number.
  assert.deepEqual(geometryDrawnLines([[100, 50, 200, 50], [300, 100, 400, 100], [100, 5, 200, 5], [350, 30, 380, 30, 2]], plot),
    [[100, 50, 200, 50], [300, 100, 360, 100], [350, 30, 360, 30, 2]]);
  // A name at the plot's top (review of #146). The axis runs through its usual spot, and so does a line that lies above
  // the plot and is not drawn; a drawn line runs through its other spot. Counted as written, the usual spot has two
  // lines and the name would leave the axis for a spot with one; as drawn it is one each, so it stays.
  const spots = [{ x: 187, y: 18, anchor: "start" as const }, { x: 173, y: 18, anchor: "end" as const }];
  const frame = { width: 404, height: 280 }, yAxis = [200, 20, 200, 260] as const;
  const written = [[190, 12, 260, 12], [100, 21, 172, 21]] as const;
  assert.equal(moveGeometryLabelOffLines("A(−3, 2)", "A(−3, 2)", spots, 0, [], frame, [yAxis], written), 1);
  assert.deepEqual(geometryDrawnLines(written, plot), [[100, 21, 172, 21]]);
  assert.equal(moveGeometryLabelOffLines("A(−3, 2)", "A(−3, 2)", spots, 0, [], frame, [yAxis], geometryDrawnLines(written, plot)), 0);
});

test("a label's box follows its anchor, and a Chinese label is wider than a Latin one of the same length", async () => {
  const { geometryLabelBox, geometryLabelWidth } = await import("../src/board-view.js");
  const width = geometryLabelWidth("AB = 6");
  const box = (anchor: "start" | "middle" | "end") => { const at = geometryLabelBox("AB = 6", { x: 100, y: 50, anchor }); return [at.left, at.right, at.top, at.bottom].map((value) => Math.round(value * 1e6) / 1e6); };
  const round = (values: number[]) => values.map((value) => Math.round(value * 1e6) / 1e6);
  assert.deepEqual(box("start"), round([100, 100 + width, 41, 52]));
  assert.deepEqual(box("end"), round([100 - width, 100, 41, 52]));
  assert.deepEqual(box("middle"), round([100 - width / 2, 100 + width / 2, 41, 52]));
  assert.equal(geometryLabelWidth("梯子长度"), 40);
  assert.ok(geometryLabelWidth("梯子长度") > geometryLabelWidth("abcd"));
  // Against what a browser draws for these (measured: 33.2, 51.5, 66.3): at most 3 px narrower, at most 6 px wider.
  for (const [label, drawn] of [["AB = 6", 33.2], ["Radius OP", 51.5], ["梯长5m = 7.17", 66.3]] as const) {
    assert.ok(geometryLabelWidth(label) > drawn - 3 && geometryLabelWidth(label) < drawn + 6, `${label}: ${geometryLabelWidth(label)} against ${drawn}`);
  }
});
