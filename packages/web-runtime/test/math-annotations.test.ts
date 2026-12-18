import test from "node:test";
import assert from "node:assert/strict";
import { highlightOpacity, linkPath, markPath, newAtoms } from "../src/math-annotations.js";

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
  const route = linkPath(box, { x: 30, y: 120, width: 30, height: 18 }, "l-1");
  assert.deepEqual(route, linkPath(box, { x: 30, y: 120, width: 30, height: 18 }, "l-1"));
  assert.match(route.d, /^M[\d.]+,[\d.]+ C/);
  // The arc bows to the left of both ends, and its label is on it.
  assert.ok(route.label.x < 10);
});

test("the highlight fades in, then settles to a faint tint it keeps", () => {
  assert.equal(highlightOpacity(0), 0);
  assert.ok(highlightOpacity(0.4) > highlightOpacity(1));
  assert.ok(highlightOpacity(1) > 0.1 && highlightOpacity(1) < 0.3);
});
