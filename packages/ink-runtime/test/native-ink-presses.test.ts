import test from "node:test";
import assert from "node:assert/strict";
import { NativeInkPresses } from "../src/native-ink-presses.js";

const press = (pointerId: number, x: number, y: number, at: number, ink: boolean) => ({ pointerId, x, y, at, ink });
/** The APK counts from another moment than the page. */
const APK = 5_000_000;

test("a stroke finds the press at its place, once, however late it arrives", () => {
  const presses = new NativeInkPresses();
  presses.add(press(1, 100, 100, 1000, false));
  presses.add(press(2, 300, 100, 1100, true));
  assert.equal(presses.take(101.4, 99.2, APK + 1000)?.pointerId, 1);
  assert.equal(presses.take(100, 100, APK + 1000), undefined);
  assert.equal(presses.take(200, 100, APK + 1100), undefined, "nobody pressed there");
  assert.equal(presses.take(300, 100, APK + 1100)?.pointerId, 2);
});

test("a stroke that is here before its own press is not given an older one at the same place", () => {
  const presses = new NativeInkPresses();
  presses.add(press(1, 10, 10, 500, true));
  presses.take(10, 10, APK + 500);
  presses.add(press(2, 100, 100, 1000, false));
  assert.equal(presses.take(100, 100, APK + 1400), undefined, "its own event has not come");
  presses.add(press(3, 100, 100, 1401, true));
  assert.equal(presses.take(100, 100, APK + 1400)?.pointerId, 3);
});

test("clocks that do not agree after all are given up when the wait is over, and learnt again", () => {
  const presses = new NativeInkPresses();
  presses.add(press(1, 10, 10, 500, true));
  presses.take(10, 10, 700);
  presses.add(press(2, 10, 10, 2000, true));
  assert.equal(presses.take(10, 10, APK + 2000), undefined);
  assert.equal(presses.take(10, 10, APK + 2000, true)?.pointerId, 2);
  presses.add(press(3, 10, 10, 3000, true));
  assert.equal(presses.take(10, 10, APK + 3000)?.pointerId, 3);
});

test("without times the last press at the place counts", () => {
  const presses = new NativeInkPresses();
  presses.add(press(1, 10, 10, 500, false));
  presses.add(press(2, 10, 10, 900, true));
  assert.equal(presses.take(10, 10)?.pointerId, 2);
});

test("a press keeps the camera it lifted under, also for a stroke that has it already", () => {
  const presses = new NativeInkPresses();
  const camera = { panX: 1, panY: 2, scale: 3 };
  presses.add(press(1, 10, 10, 500, true));
  const taken = presses.take(10, 10)!;
  assert.equal(taken.camera, undefined);
  presses.lift(1, camera);
  camera.panX = 99;
  assert.deepEqual(taken.camera, { panX: 1, panY: 2, scale: 3 });
});
