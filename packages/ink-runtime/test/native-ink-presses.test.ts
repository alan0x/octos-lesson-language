import test from "node:test";
import assert from "node:assert/strict";
import { NativeInkPresses } from "../src/native-ink-presses.js";

const press = (pointerId: number, x: number, y: number, at: number, ink: boolean) => ({ pointerId, x, y, at, ink });
/** Told of long after every press here, unless `told` says otherwise. */
const take = (presses: NativeInkPresses, x: number, y: number, time?: number, told = 1e6, overdue = false) =>
  presses.take({ x, y, ...(time === undefined ? {} : { time }) }, told, overdue);
/** The APK counts from another moment than the page. */
const APK = 5_000_000;

test("a stroke finds the press at its place, once, however late it arrives", () => {
  const presses = new NativeInkPresses();
  presses.add(press(1, 100, 100, 1000, false));
  presses.add(press(2, 300, 100, 1100, true));
  assert.equal(take(presses, 101.4, 99.2, APK + 1000)?.pointerId, 1);
  assert.equal(take(presses, 100, 100, APK + 1000), undefined);
  assert.equal(take(presses, 200, 100, APK + 1100), undefined, "nobody pressed there");
  assert.equal(take(presses, 300, 100, APK + 1100)?.pointerId, 2);
});

test("a stroke that is here before its own press is not given an older one at the same place", () => {
  const presses = new NativeInkPresses();
  presses.add(press(1, 10, 10, 500, true));
  take(presses, 10, 10, APK + 500);
  presses.add(press(2, 100, 100, 1000, false));
  assert.equal(take(presses, 100, 100, APK + 1400), undefined, "its own event has not come");
  presses.add(press(3, 100, 100, 1401, true));
  assert.equal(take(presses, 100, 100, APK + 1400)?.pointerId, 3);
});

test("clocks that do not agree after all are given up when the wait is over, and learnt again", () => {
  const presses = new NativeInkPresses();
  presses.add(press(1, 10, 10, 500, true));
  take(presses, 10, 10, 700);
  presses.add(press(2, 10, 10, 2000, true));
  assert.equal(take(presses, 10, 10, APK + 2000), undefined);
  assert.equal(take(presses, 10, 10, APK + 2000, 2150, true)?.pointerId, 2);
  presses.add(press(3, 10, 10, 3000, true));
  assert.equal(take(presses, 10, 10, APK + 3000)?.pointerId, 3);
});

test("strokes that begin at one place keep their order until the clocks are known, with times and without", () => {
  for (const time of [(at: number) => APK + at, () => undefined]) {
    const presses = new NativeInkPresses();
    presses.add(press(1, 10, 10, 500, false));
    presses.add(press(2, 10, 10, 900, true));
    presses.add(press(3, 10, 10, 2900, true));
    assert.deepEqual([500, 900, 2900].map((at) => take(presses, 10, 10, time(at))?.pointerId), [1, 2, 3]);
  }
});

test("a press the app draws nothing at is passed over, but known again by its time", () => {
  const presses = new NativeInkPresses();
  presses.add({ ...press(1, 10, 10, 500, false), silent: true });
  assert.equal(take(presses, 10, 10, APK + 900), undefined, "its own press has not come");
  assert.equal(take(presses, 10, 10, APK + 900, 1050, true), undefined, "nor when the wait is over");
  presses.add(press(2, 10, 10, 900, true));
  assert.equal(take(presses, 10, 10, APK + 900)?.pointerId, 2);
  assert.equal(take(presses, 10, 10, APK + 500)?.pointerId, 1);
});

test("when the wait is over an old press does not stand in for the one that never came", () => {
  const presses = new NativeInkPresses();
  presses.add(press(1, 50, 50, 100, true));
  take(presses, 50, 50, APK + 100);
  presses.add(press(2, 10, 10, 500, false));
  assert.equal(take(presses, 10, 10, APK + 4000, 4150, true), undefined);
  presses.add(press(3, 10, 10, 4300, true));
  assert.equal(take(presses, 10, 10, APK + 4300)?.pointerId, 3, "and the clocks still agree");
});

test("a press keeps the view it lifted under, also for a stroke that has it already", () => {
  const presses = new NativeInkPresses();
  const camera = { panX: 1, panY: 2, scale: 3 };
  presses.add(press(1, 10, 10, 500, true));
  const taken = take(presses, 10, 10)!;
  assert.equal(taken.view, undefined);
  presses.lift(1, { camera, left: 7, top: 8 });
  camera.panX = 99;
  assert.deepEqual(taken.view, { camera: { panX: 1, panY: 2, scale: 3 }, left: 7, top: 8 });
});

test("a press made after the page was told of a stroke is never that stroke's, whatever the clocks", () => {
  for (const time of [undefined, APK + 1000]) {
    const presses = new NativeInkPresses();
    // A stroke whose own press never comes, told of at 1005; then a pinch from the same place, and its own message.
    presses.add(press(1, 100, 100, 1800, false));
    assert.equal(take(presses, 100, 100, time, 1005), undefined, "the finished stroke is left alone");
    assert.equal(take(presses, 100, 100, time, 1005, true), undefined);
    assert.equal(take(presses, 100, 100, time && time + 800, 1810)?.pointerId, 1, "and the press is still there for its own");
  }
});

test("a stroke's own press may be heard of long after the stroke, and then takes it back", () => {
  const presses = new NativeInkPresses();
  presses.add(press(1, 100, 100, 1000, false));
  assert.equal(take(presses, 100, 100, undefined, 1005)?.ink, false);
});

test("a stroke without a press of its own is under way for what lands later, not for what landed first", () => {
  const presses = new NativeInkPresses(), stroke = { x: 100, y: 100, time: APK + 1000 };
  const landed = (x: number, at: number) => presses.underWay(stroke, 1040, { x, y: 100, at });
  assert.equal(landed(600, 1300), true, "a palm");
  assert.equal(landed(600, 990), false, "the first finger of a pinch, heard of late");
  assert.equal(landed(101, 1000), false, "its own press");
  assert.equal(landed(101, 1300), true, "another one at the same place");
  // With the clocks known it is judged from when it began, not from when it was told.
  presses.add(press(9, 10, 10, 500, true));
  take(presses, 10, 10, APK + 500);
  assert.equal(landed(600, 1020), true);
  assert.equal(landed(600, 990), false);
  assert.equal(landed(101, 1001), false);
  assert.equal(landed(101, 1100), true);
});
