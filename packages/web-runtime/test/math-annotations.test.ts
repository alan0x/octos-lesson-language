import test from "node:test";
import assert from "node:assert/strict";
import { highlightOpacity, linkPath, markLabelCenters, markPath, newAtoms, placeLabel } from "../src/math-annotations.js";

/* Decision 0046: the pure parts of drawing marks, links and a continued line's new parts. */

test("a continued line's new atoms: an LCS over the atoms' keys", () => {
  assert.deepEqual(newAtoms(["a", "=", "b"], ["a", "=", "b", "+", "c"]), [3, 4]);
  assert.deepEqual(newAtoms(["x", "+", "y"], ["x", "-", "y"]), [1]);
  // Nothing kept, or nothing new: no highlight (D6-b).
  assert.equal(newAtoms(["a", "b"], ["c", "d"]), undefined);
  assert.equal(newAtoms(["a", "b"], ["a", "b"]), undefined);
  assert.equal(newAtoms([], ["a"]), undefined);
  // A repeated key is matched in order.
  assert.deepEqual(newAtoms(["m", "=", "m"], ["m", "=", "2", "m"]), [2]);
});

test("strokes are the same on every draw for the same id, and differ between ids", () => {
  const box = { x: 10, y: 20, width: 40, height: 18 };
  for (const style of ["loop", "underline", "box"]) {
    assert.equal(markPath(style, box, "m-1"), markPath(style, box, "m-1"));
    assert.notEqual(markPath(style, box, "m-1"), markPath(style, box, "m-2"));
  }
});

test("a link goes round the ink between its ends, and its label sits where it covers nothing", () => {
  const from = { x: 10, y: 20, width: 40, height: 18 }, to = { x: 30, y: 120, width: 30, height: 18 };
  // A formula line straight between the two ends.
  const between = { x: -10, y: 60, width: 120, height: 30 };
  const route = linkPath(from, to, [between]);
  assert.deepEqual(route, linkPath(from, to, [between]));
  assert.match(route.d, /^M-?[\d.]+,-?[\d.]+ C/);
  assert.equal(route.crossings, 0);
  // Its label: the first place along it that covers nothing.
  const center = placeLabel("移项", route.labelCenters, [between]);
  assert.ok(center);
  const width = 8 + 2 * 11;
  const rect = { x: center!.x - width / 2, y: center!.y - 10, width, height: 20 };
  assert.ok(rect.x > between.x + between.width || rect.x + rect.width < between.x || rect.y > between.y + between.height || rect.y + rect.height < between.y);
  // Another card between the ends, clear of ink: the curve passes it by when it can.
  const card = { x: 70, y: 40, width: 60, height: 70 };
  const around = linkPath({ x: 10, y: 60, width: 30, height: 18 }, { x: 160, y: 60, width: 30, height: 18 }, [], [card]);
  assert.ok(around.along.every((point) => !(point.x > card.x && point.x < card.x + card.width && point.y > card.y && point.y < card.y + card.height)));
});

test("a mark's label takes the first place beside its target that covers nothing, or none", () => {
  // A fraction: the target is the denominator, the numerator right above it.
  const target = { x: 100, y: 140, width: 40, height: 20, line: { x: 60, y: 100, width: 120, height: 60 } };
  const numerator = { x: 100, y: 102, width: 40, height: 20 };
  const centers = markLabelCenters("box", target, "m");
  assert.ok(centers[0]!.y < target.y && centers[1]!.y > target.y + target.height);
  // Above is on the numerator: below it goes.
  assert.deepEqual(placeLabel("m", centers, [numerator, target]), centers[1]);
  // Ink all round: no label.
  assert.equal(placeLabel("m", centers, [{ x: -1000, y: -1000, width: 3000, height: 3000 }]), undefined);
});

test("the highlight fades in, then settles to a faint tint it keeps", () => {
  assert.equal(highlightOpacity(0), 0);
  assert.ok(highlightOpacity(0.4) > highlightOpacity(1));
  assert.ok(highlightOpacity(1) > 0.1 && highlightOpacity(1) < 0.3);
});
