import test from "node:test";
import assert from "node:assert/strict";
import { boardContactsRest, insideInkZones, moveBoardContact, NativeInkZones, routeInkPress } from "../src/ink-zones.js";

const box = { left: 100, top: 50, right: 200, bottom: 90 };
const press = { inZone: true, pointerType: "touch", writing: "none", boardGesture: false } as const;

test("no zones is anywhere, an empty list is nowhere", () => {
  assert.equal(insideInkZones(null, 5, 5), true);
  assert.equal(insideInkZones([], 150, 60), false);
  assert.equal(insideInkZones([box], 100, 50), true);
  assert.equal(insideInkZones([box], 200, 60), false);
  assert.equal(insideInkZones([box], 150, 49), false);
});

for (const pointerType of ["pen", "touch", "mouse"]) {
  test(`a ${pointerType} writes in a box and moves the board outside it`, () => {
    assert.equal(routeInkPress({ ...press, pointerType }), "write");
    assert.equal(routeInkPress({ ...press, pointerType, inZone: false }), "board");
  });
}

test("a second finger joins the gesture on the board, also when it lands in a box", () => {
  assert.equal(routeInkPress({ ...press, boardGesture: true }), "board");
  assert.equal(routeInkPress({ ...press, boardGesture: true, inZone: false }), "board");
});

test("a contact during a stroke is nobody's: a resting palm neither ends it nor moves the paper", () => {
  for (const inZone of [true, false]) {
    for (const writing of ["pen", "other"] as const) {
      assert.equal(routeInkPress({ ...press, inZone, writing }), "ignore");
    }
  }
});

test("a pen in a box writes although the palm landed first", () => {
  assert.equal(routeInkPress({ ...press, pointerType: "pen", boardGesture: true }), "write");
  assert.equal(routeInkPress({ ...press, pointerType: "pen", writing: "other" }), "write");
  assert.equal(routeInkPress({ ...press, pointerType: "pen", inZone: false }), "board");
});

test("a finger in a box writes over a hand that only rests on the board, and pinches with one that moves", () => {
  const rest = { ...press, boardGesture: true, boardResting: true };
  assert.equal(routeInkPress(rest), "write");
  assert.equal(routeInkPress({ ...rest, inZone: false }), "board");
  assert.equal(routeInkPress({ ...rest, writing: "other" }), "ignore");
  assert.equal(boardContactsRest([], 1000), false, "held by something else, such as the middle button");
  const palm = { x: 600, y: 400, at: 0 };
  assert.equal(boardContactsRest([palm], 299), false, "two fingers of a pinch land together");
  assert.equal(boardContactsRest([palm], 300), true);
  assert.equal(boardContactsRest([palm, { x: 0, y: 0, at: 700 }], 900), false);
});

test("a palm that shifted rests again from its last real movement on, without lifting", () => {
  const palm = { x: 600, y: 400, at: 0 };
  moveBoardContact(palm, 608, 405, 200);
  assert.equal(palm.at, 0, "it only wavers");
  moveBoardContact(palm, 622, 400, 400);
  assert.equal(boardContactsRest([palm], 699), false);
  moveBoardContact(palm, 625, 402, 650);
  assert.equal(boardContactsRest([palm], 700), true);
  // A finger that keeps moving never rests.
  for (let now = 700; now <= 2000; now += 50) moveBoardContact(palm, palm.x + 13, 400, now);
  assert.equal(boardContactsRest([palm], 2000), false);
});

test("a palm between two pen strokes neither writes nor moves the board", () => {
  assert.equal(routeInkPress({ ...press, palm: true }), "ignore");
  assert.equal(routeInkPress({ ...press, palm: true, inZone: false }), "ignore");
});

test("the APK hears 'nowhere' as soon as the boxes move and the new ones once they stand still", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sent: string[] = [];
  const zones = new NativeInkZones((message) => sent.push(message), 120);
  zones.update([box]);
  assert.deepEqual(sent, ["[]"]);
  assert.deepEqual(zones.zones, [], "the page decides by what the APK knows");
  t.mock.timers.tick(100);
  // The camera moves on: the wait starts again, and nothing is sent twice for a list that has not changed.
  zones.update([{ ...box, left: 120 }]);
  zones.update([{ ...box, left: 120.2 }]);
  t.mock.timers.tick(100);
  assert.deepEqual(sent, ["[]"], "moving boxes restart the timer without resending the block");
  t.mock.timers.tick(20);
  assert.deepEqual(sent.at(-1), "[120,50,200,90]");
  assert.deepEqual(zones.zones, [{ ...box, left: 120 }]);
  zones.update([{ ...box, left: 119.8 }]);
  assert.equal(sent.length, 2, "less than a pixel is not a move");
});

test("no zones and no boxes on screen are told at once, and leaving gives the APK the whole board back", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sent: string[] = [];
  const zones = new NativeInkZones((message) => sent.push(message), 120);
  zones.update(null);
  zones.update([{ ...box, right: 100 }]);
  assert.deepEqual(sent, ["null", "[]"], "an empty rectangle is no zone");
  zones.update([box]);
  zones.dispose();
  t.mock.timers.tick(500);
  assert.deepEqual(sent, ["null", "[]", "null"], "a list still waiting is not sent after the end");
});

test("forty projections block capture once and settle 120 ms after the last change", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sent: string[] = [];
  const zones = new NativeInkZones((message) => sent.push(message), 120);
  zones.update(null);
  for (let i = 1; i <= 40; i++) {
    t.mock.timers.tick(16);
    zones.update([{ ...box, left: box.left + i }]);
  }
  t.mock.timers.tick(119);
  assert.deepEqual(sent, ["null", "[]"]);
  assert.deepEqual(zones.zones, []);
  t.mock.timers.tick(1);
  zones.update([]);
  zones.update(null);
  assert.deepEqual(sent, ["null", "[]", "[140,50,200,90]", "[]", "null"]);
  assert.equal(zones.zones, null);
});

test("failed bridge messages retry on the next identical projection, including after debounce", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sent: string[] = [];
  let fail = false;
  const zones = new NativeInkZones((message) => {
    if (fail) {
      fail = false;
      throw new Error("bridge unavailable");
    }
    sent.push(message);
  }, 120);
  zones.update(null);
  fail = true;
  zones.update([box]);
  assert.equal(zones.zones, null);
  zones.update([box]);
  assert.deepEqual(zones.zones, []);
  fail = true;
  t.mock.timers.tick(120);
  assert.deepEqual(zones.zones, []);
  zones.update([box]);
  zones.update([box]);
  assert.deepEqual(zones.zones, [box]);
  fail = true;
  zones.update(null);
  assert.deepEqual(zones.zones, [box]);
  zones.update(null);
  assert.deepEqual(sent, ["null", "[]", "[100,50,200,90]", "null"]);
});

test("native capture waits for successful delivery and retries only current zones", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let offline = true, recovered = 0;
  const sent: string[] = [];
  const zones = new NativeInkZones(message => {
    if (offline) throw new Error("offline");
    sent.push(message);
  }, 120, () => recovered++);
  zones.update(null);
  zones.update([box], true);
  assert.equal(zones.delivered, false);
  offline = false;
  t.mock.timers.tick(120);
  assert.deepEqual(sent, ["[100,50,200,90]"]);
  assert.equal(zones.delivered, true);
  assert.equal(recovered, 1);
  offline = true;
  zones.update([]);
  zones.dispose();
  offline = false;
  t.mock.timers.tick(500);
  assert.equal(sent.length, 1);
});
