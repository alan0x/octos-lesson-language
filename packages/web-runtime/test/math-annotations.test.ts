import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { highlightOpacity, labelWidth, linkPath, MARK_STROKE, markExtent, markLabelCenters, markPadding, markPath, newAtoms, placeLabel, targetBox, type MeasuredLine } from "../src/math-annotations.js";
import { chunkLatex } from "../../core/src/latex-chunks.js";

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

const pointsOf = (path: string) => [...path.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) }));

type TestBox = { x: number; y: number; width: number; height: number };
/** Points along a mark's whole stroke, not only its vertices: every 0.5 px or so. */
const strokePoints = (path: string) => {
  const points = pointsOf(path);
  if (path.includes("Q")) {
    const [a, c, b] = points as [typeof points[0], typeof points[0], typeof points[0]];
    return Array.from({ length: 200 }, (_unused, i) => { const t = i / 199, u = 1 - t; return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y }; });
  }
  if (path.endsWith("Z")) points.push(points[0]!);
  return points.slice(1).flatMap((to, index) => { const from = points[index]!, steps = Math.max(1, Math.ceil(2 * Math.hypot(to.x - from.x, to.y - from.y)));
    return Array.from({ length: steps + 1 }, (_unused, i) => ({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps })); });
};
const distance = (point: { x: number; y: number }, box: TestBox) =>
  Math.hypot(Math.max(box.x - point.x, point.x - box.x - box.width, 0), Math.max(box.y - point.y, point.y - box.y - box.height, 0));
const targets: TestBox[] = [[14, 18], [60, 20], [260, 24], [260, 80], [420, 80], [40, 60], [24, 200]].map(([width, height]) => ({ x: 10, y: 20, width: width!, height: height! }));
const ids = Array.from({ length: 40 }, (_unused, index) => `m-${index}`);

test("a mark never crosses its target nor leaves the room kept for it, whatever the target's shape", () => {
  const paddings = [undefined, { left: 0.3, right: 4.3, top: 10, bottom: 6 }, { left: 13, right: 9, top: 0.5, bottom: 0.5 }];
  for (const box of targets) for (const style of ["loop", "box", "underline"]) for (const padding of paddings) for (const id of ids) {
    const room = markExtent(style, box, padding), at = `${style} ${box.width}x${box.height} ${id} ${JSON.stringify(padding)}`;
    for (const point of strokePoints(markPath(style, box, id, padding))) {
      const within = point.x > box.x + 0.02 && point.x < box.x + box.width - 0.02 && point.y > box.y + 0.02 && point.y < box.y + box.height - 0.02;
      assert.ok(!within, `${at}: ${JSON.stringify(point)} is on the target`);
      const half = MARK_STROKE / 2 - 0.02;
      assert.ok(point.x - half >= room.x && point.x + half <= room.x + room.width && point.y - half >= room.y && point.y + half <= room.y + room.height, `${at}: ${JSON.stringify(point)} leaves ${JSON.stringify(room)}`);
    }
  }
});

test("a mark with room round it keeps clear of its target on every side, its corners included", () => {
  for (const box of targets) for (const [style, least] of [["loop", 3], ["box", 7], ["underline", 5]] as const) for (const id of ids) {
    const nearest = Math.min(...strokePoints(markPath(style, box, id)).map((point) => distance(point, box)));
    assert.ok(nearest >= least, `${style} ${box.width}x${box.height} ${id}: ${nearest.toFixed(1)} px from its target`);
  }
});

test("a mark's padding gives way to the other ink near it, down to a hair's breadth", () => {
  const box = { x: 100, y: 100, width: 40, height: 20 };
  assert.deepEqual(markPadding("loop", box, []), { left: 13, right: 13, top: 13, bottom: 13 });
  assert.deepEqual(markPadding("box", box, []), { left: 10, right: 10, top: 10, bottom: 10 });
  const near: Record<string, TestBox> = {
    "a letter right after it": { x: 141, y: 100, width: 12, height: 20 },
    "a sign 8 px before it": { x: 80, y: 104, width: 12, height: 12 },
    "a fraction's bar just under it": { x: 95, y: 121.5, width: 50, height: 1 },
    "a denominator 6 px under it": { x: 110, y: 126, width: 20, height: 20 },
    "a script off its corner": { x: 141.5, y: 86, width: 8, height: 12 },
    "the display line below": { x: 60, y: 124, width: 200, height: 20 },
  };
  for (const [name, other] of Object.entries(near)) for (const style of ["loop", "box", "underline"]) {
    const padding = markPadding(style, box, [other]);
    for (const id of ids) for (const point of strokePoints(markPath(style, box, id, padding))) {
      assert.ok(distance(point, other) > 0, `${style} by ${name}: its stroke runs over it`);
    }
    // Wide enough for the stroke: all of it stays off the ink.
    const gap = Math.max(other.x - 140, 100 - other.x - other.width, other.y - 120, 100 - other.y - other.height);
    if (gap >= MARK_STROKE) {
      const room = markExtent(style, box, padding);
      assert.ok(room.x + room.width <= other.x || other.x + other.width <= room.x || room.y + room.height <= other.y || other.y + other.height <= room.y, `${style} by ${name}: ${JSON.stringify(room)}`);
    }
  }
  // Ink inside the target's own box is no reason to shrink; opposite sides stay nearly even.
  assert.deepEqual(markPadding("box", box, [{ x: 110, y: 105, width: 10, height: 10 }]), markPadding("box", box, []));
  assert.deepEqual(markPadding("box", box, [near["a letter right after it"]!]), { left: 4.5, right: 0.5, top: 10, bottom: 10 });
});

test("a target's padding also gives way to the node's other display lines", () => {
  const line = (latex: string, y: number): MeasuredLine => {
    const chunked = chunkLatex(latex);
    assert.ok(chunked.ok);
    return { chunks: chunked.chunks, units: chunked.chunks.units.map((unit, index) => ({ key: unit.key, atom: unit.atom, rects: [{ x: index * 30, y: -8, width: 12, height: 36 }], ink: [{ x: index * 30, y: 0, width: 12, height: 20 }] })), offset: { x: 0, y } };
  };
  const alone = targetBox([line("a+b", 0)], "b", 1)!, above = targetBox([line("a+b", 0), line("c+d", 23)], "b", 1)!, below = targetBox([line("a+b", 0), line("c+d", 23)], "d", 1)!;
  // By the ink as drawn, not the taller line boxes, which overlap here.
  assert.deepEqual([alone.ink.y, alone.ink.height, alone.height], [0, 20, 36]);
  assert.equal(alone.padding("loop").bottom, 13);
  assert.ok(above.padding("loop").bottom <= 1.5);
  assert.ok(below.padding("loop").top <= 1.5);
});

test("a mark's stroke is counted as wide as the stylesheet draws it", () => {
  assert.match(readFileSync("packages/web-runtime/styles.css", "utf8"), new RegExp(`\\.math-mark \\{[^}]*stroke-width: ${MARK_STROKE};`));
});

test("a label's box is wider than its text by the same padding, in any script", () => {
  const ems = (text: string) => (labelWidth(text) - 22) / 13;
  assert.equal(ems("移项"), 2);
  assert.equal(ems("两边同时除以二"), 7);
  // Drawn widths at weight 600, in ems, system-ui to Roboto.
  for (const [text, least, most] of [["III", 0.84, 0.9], ["½", 0.83, 0.88], ["⅔", 0.95, 0.98], ["WWW", 2.82, 2.97], ["illi", 1.08, 1.12], ["−x²", 1.47, 1.57], ["αβθ", 1.82, 1.87], ["第 I 步", 2.5, 2.84], ["cancels", 3.65, 3.8]] as const) {
    assert.ok(ems(text) >= least - 0.12 && ems(text) <= most + 0.15, `${text}: ${ems(text).toFixed(2)} em for ${least}–${most}`);
  }
});

test("a mark's label fits the first place it prefers, whatever the style", () => {
  for (const style of ["loop", "box", "underline"]) for (const box of targets) {
    const target = { ...box, line: box }, extent = markExtent(style, box);
    assert.deepEqual(placeLabel("result", markLabelCenters(style, target, "result"), [box, extent]), markLabelCenters(style, target, "result")[0], style);
  }
  // An underline's label goes under it, loops' and boxes' above.
  const target = { x: 100, y: 100, width: 40, height: 20, line: { x: 0, y: 95, width: 300, height: 30 } };
  assert.ok(markLabelCenters("underline", target, "m")[0]!.y > 120 && markLabelCenters("loop", target, "m")[0]!.y < 100);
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
  const width = labelWidth("移项"), height = 28;
  const rect = { x: center!.x - width / 2, y: center!.y - height / 2, width, height };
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
