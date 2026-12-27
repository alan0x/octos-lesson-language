import test from "node:test";
import assert from "node:assert/strict";
import { InfiniteBoardView } from "../src/board-view.js";
import { TeachingCameraAuthority, type CameraState } from "../src/camera.js";
import { BoardGestureRecognizer } from "../src/gestures.js";

// A host's exact camera move (`showWorldRect`), and a press during a camera move, which stops it where it is seen.

const page = { x: 0, y: 600, width: 960, height: 540 };

function harness(size: [number, number] = [960, 540]) {
  const [width, height] = size;
  const classes = new Set<string>();
  // What the browser shows: the end of the last move, unless a test puts it on the way there.
  const screen: { seen?: CameraState } = {};
  const moves: Array<CameraState & { glides: boolean }> = [];
  const view = Object.assign(Object.create(InfiniteBoardView.prototype), {
    viewport: {
      style: { cursor: "" },
      getBoundingClientRect: () => ({ left: 0, top: 0, width, height }) as DOMRect,
      classList: {
        add: (name: string) => classes.add(name),
        remove: (...names: string[]) => names.forEach((name) => classes.delete(name)),
        contains: (name: string) => classes.has(name),
      },
    },
    world: { offsetWidth: 1, style: { transition: "" } },
    viewportInsets: { top: 92, bottom: 120 }, automaticCameraMinimumScale: .55, automaticCameraMaximumScale: .8,
    panX: 0, panY: 0, scale: 1, inputOwner: "ink", spacePanHeld: false,
    gesture: new BoardGestureRecognizer(), lineGesturePointers: new Map(), numberLineWindows: new Map(),
    cameraAuthority: new TeachingCameraAuthority(), learnerHoldListeners: new Set(), releasedPresses: new WeakSet(),
    getCameraState() { return screen.seen ?? { panX: this.panX, panY: this.panY, scale: this.scale }; },
    transform() {
      screen.seen = undefined;
      moves.push({ panX: this.panX, panY: this.panY, scale: this.scale, glides: !classes.has("manual-navigation") });
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  }) as Record<string, any>;
  const pointer = (id: number, x: number, y: number, pointerType = "mouse") => ({
    pointerId: id, clientX: x, clientY: y, pointerType, button: 0, buttons: 1, target: { closest: () => null },
    composedPath: () => [], preventDefault() {}, stopPropagation() {},
  }) as unknown as PointerEvent;
  return {
    view, classes, screen, moves,
    camera: (): CameraState => ({ panX: view.panX, panY: view.panY, scale: view.scale }),
    press(id: number, x: number, y: number, type?: string, released = true) {
      const event = pointer(id, x, y, type);
      if (released) view.takePointer(event);
      view.onPointerDown(event);
    },
    move(id: number, x: number, y: number) { view.onPointerMove(pointer(id, x, y)); },
    lift(id: number, x: number, y: number) { view.onPointerEnd(pointer(id, x, y), "up"); },
  };
}

for (const [name, start] of [
  ["the opening view", { panX: 0, panY: 0, scale: 1 }],
  ["a panned board", { panX: -431, panY: 77, scale: 1 }],
  ["a zoomed-in board", { panX: -900, panY: -800, scale: 2.1 }],
  ["a zoomed-out board", { panX: 300, panY: 200, scale: .3 }],
] as const) {
  test(`a page fills the screen exactly from ${name}, whatever the insets and scale limits`, () => {
    const h = harness();
    Object.assign(h.view, start);
    h.classes.add("manual-navigation");
    h.view.showWorldRect(page);
    assert.deepEqual(h.camera(), { panX: 0, panY: -600, scale: 1 });
    assert.equal(h.moves.at(-1)!.glides, true, "also after the learner touched the board");
  });
}

test("a larger or differently shaped screen shows the page whole and centred", () => {
  const h = harness([1280, 800]);
  h.view.showWorldRect(page);
  assert.equal(h.view.scale, 1280 / 960);
  assert.equal(h.view.panX, 0);
  assert.equal(h.view.panY, (800 - 720) / 2 - 800);
});

test("a given scale is kept within the board's own limits, and a broken rectangle moves nothing", () => {
  const h = harness();
  h.view.showWorldRect(page, { scale: .5 });
  assert.deepEqual(h.camera(), { panX: 240, panY: 135 - 300, scale: .5 });
  h.view.showWorldRect(page, { scale: 40 });
  assert.equal(h.view.scale, 2.2);
  const before = h.moves.length;
  h.view.showWorldRect({ ...page, width: 0 });
  h.view.showWorldRect({ ...page, x: Number.NaN });
  assert.equal(h.moves.length, before);
});

test("the move starts from what is seen, ends a drag, and holds the camera from layout re-plans", () => {
  const h = harness();
  h.press(1, 400, 300);
  h.move(1, 380, 300);
  h.view.showWorldRect(page);
  assert.equal(h.view.isGestureActive(), false);
  h.move(1, 100, 100);
  assert.deepEqual(h.camera(), { panX: 0, panY: -600, scale: 1 }, "a finger still down cannot drag it away");
  assert.equal(h.view.cameraAuthority.layoutReframeAllowed, false);
  h.screen.seen = { panX: 0, panY: -200, scale: 1 };
  h.view.showWorldRect({ ...page, y: 1200 });
  assert.deepEqual(h.moves.slice(-2), [
    { panX: 0, panY: -200, scale: 1, glides: false },
    { panX: 0, panY: -1200, scale: 1, glides: true },
  ]);
});

test("a drag during a camera move takes the board where it is seen", () => {
  const h = harness();
  h.view.showWorldRect(page);
  h.screen.seen = { panX: 0, panY: -150, scale: 1 };
  h.press(1, 400, 300);
  assert.deepEqual(h.camera(), { panX: 0, panY: -150, scale: 1 });
  h.move(1, 410, 295);
  h.lift(1, 410, 295);
  assert.deepEqual(h.camera(), { panX: 10, panY: -155, scale: 1 });
});

test("a tap during a camera move lets it go on to its end", () => {
  const h = harness();
  h.view.showWorldRect(page);
  h.screen.seen = { panX: 0, panY: -150, scale: 1 };
  h.press(1, 400, 300);
  h.lift(1, 400, 300);
  assert.deepEqual(h.moves.at(-1), { panX: 0, panY: -600, scale: 1, glides: true });
});

test("while ink owns the input, a mouse or pen moves the board only from a press ink released", () => {
  for (const type of ["mouse", "pen"]) {
    const h = harness();
    h.press(1, 400, 300, type, false);
    h.move(1, 440, 300);
    assert.deepEqual(h.camera(), { panX: 0, panY: 0, scale: 1 });
    h.press(2, 400, 300, type);
    h.move(2, 440, 280);
    assert.deepEqual(h.camera(), { panX: 40, panY: -20, scale: 1 });
  }
});

test("two released fingers pinch the board", () => {
  const h = harness();
  h.press(1, 400, 300, "touch");
  h.press(2, 500, 300, "touch");
  h.move(2, 600, 300);
  assert.equal(h.view.scale, 2);
  h.lift(2, 600, 300);
  const camera = h.camera();
  h.move(1, 405, 300);
  assert.deepEqual(h.camera(), { ...camera, panX: camera.panX + 5 }, "one finger goes on panning, without a jump");
});

test("an exact view is of a place, not of cards, until the learner or another request moves the camera", () => {
  const authority = new TeachingCameraAuthority();
  const show = () => { authority.holdHostCamera(true, true); assert.equal(authority.followsCards, false); };
  assert.equal(authority.followsCards, true);
  show();
  authority.beginManualNavigation(); // a press that moved nothing
  assert.equal(authority.followsCards, false);
  authority.beginLearnerNavigation();
  assert.equal(authority.followsCards, true);
  for (const leave of [() => authority.holdHostCamera(true), () => authority.releaseHostCamera(), () => authority.releaseLearnerHold(), () => authority.reset()]) {
    show();
    leave();
    assert.equal(authority.followsCards, true);
  }
});

const stopped = { panX: 0, panY: -150, scale: 1 };

for (const request of ["focusWorldRect", "focusRects", "showWorldRect", "fit"] as const) {
  test(`a press during a move does not bring that move back after a newer ${request}`, () => {
    const h = harness();
    h.view.showWorldRect(page);
    h.screen.seen = { ...stopped };
    h.press(1, 400, 300);
    if (request === "focusWorldRect") h.view.focusWorldRect({ x: 2000, y: 0, width: 400, height: 300 }, { exclusive: true });
    else if (request === "showWorldRect") h.view.showWorldRect({ ...page, y: 1200 });
    else if (request === "fit") {
      h.view.layout = { bounds: { x: 2000, y: 0, width: 400, height: 300 } };
      h.view.fit();
    }
    else {
      h.view.planTeachingFrame = () => ({ camera: { panX: -700, panY: 5, scale: .8 }, held: false, withinFrame: false });
      h.view.focusRects([], [], {}, []);
    }
    const asked = h.camera();
    assert.notDeepEqual(asked, { panX: 0, panY: -600, scale: 1 });
    h.lift(1, 400, 300);
    assert.deepEqual(h.camera(), asked);
  });
}

test("a stroke stops a camera move where it is seen, and the move goes on when it ends", () => {
  const h = harness();
  assert.equal(h.view.holdCameraForInk(), false, "nothing moves");
  h.view.releaseCameraAfterInk();
  assert.equal(h.moves.length, 0);
  h.view.showWorldRect(page);
  h.screen.seen = { ...stopped };
  assert.equal(h.view.holdCameraForInk(), true);
  assert.deepEqual(h.moves.at(-1), { ...stopped, glides: false });
  assert.equal(h.view.holdCameraForInk(), false, "a second pen finds it at rest");
  // A palm that taps the board meanwhile does not set it moving under the pen.
  h.press(2, 700, 400, "touch");
  h.lift(2, 700, 400);
  assert.deepEqual(h.camera(), stopped);
  h.view.releaseCameraAfterInk();
  assert.deepEqual(h.moves.at(-1), { panX: 0, panY: -600, scale: 1, glides: true });
});

test("a newer request during a stroke is not undone when it ends", () => {
  const h = harness();
  h.view.showWorldRect(page);
  h.screen.seen = { ...stopped };
  h.view.holdCameraForInk();
  h.view.focusWorldRect({ x: 2000, y: 0, width: 400, height: 300 }, { exclusive: true });
  const asked = h.camera();
  h.view.releaseCameraAfterInk();
  assert.deepEqual(h.camera(), asked);
});

test("moving the board ends an exact view, whether or not the host holds the camera for the learner", () => {
  for (const hold of [false, true]) {
    const h = harness();
    h.view.setLearnerHold(hold);
    h.view.showWorldRect(page);
    h.press(1, 400, 300);
    assert.equal(h.view.cameraAuthority.followsCards, false, "a press alone moves nothing");
    h.move(1, 420, 300);
    assert.equal(h.view.cameraAuthority.followsCards, true);
  }
});

test("a press the ink layer left to the board is the board's on a live card and a lesson's control too", () => {
  const taps: string[] = [], drags: string[] = [];
  const h = harness();
  h.view.tapCard = () => { taps.push("card"); return true; };
  h.view.variableInputHandler = (alias: string) => { drags.push(alias); };
  h.view.board = { nodes: {}, variables: { a: { value: 1, min: 0, max: 5 } } };
  const svg = { viewBox: { baseVal: { width: 100, height: 100 } }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) };
  const control = { closest: () => svg, dataset: { ollVariableControl: "a", angleCenterX: "50", angleCenterY: "50" } };
  const card = { classList: { contains: () => false }, dataset: { ollTap: "piece:0" }, closest: () => null, getBoundingClientRect: () => ({ left: 0, top: 0, right: 900, bottom: 500, width: 900, height: 500 }) };
  const target = { closest: (selector: string) => selector === "[data-oll-tap]" ? card : selector === "[data-oll-variable-control]" ? control : null };
  const pinch = (owner: string) => {
    h.view.inputOwner = owner;
    h.press(1, 400, 300, "touch");
    const second = { pointerId: 2, clientX: 500, clientY: 300, pointerType: "touch", button: 0, target, composedPath: () => [], preventDefault() {}, stopPropagation() {} } as unknown as PointerEvent;
    h.view.takePointer(second);
    h.view.onPointerDown(second);
    h.move(2, 600, 300);
    const { scale } = h.view;
    h.lift(1, 400, 300); h.lift(2, 600, 300);
    Object.assign(h.view, { panX: 0, panY: 0, scale: 1 });
    return scale;
  };
  assert.equal(pinch("ink"), 2);
  assert.equal(pinch("runtime"), 2);
  assert.deepEqual([taps, drags], [[], []]);
});

test("focus reads the new viewport width even before a resize notification", () => {
  const h = harness();
  h.view.viewport.ownerDocument = { timeline: { currentTime: 10 } };
  h.view.getCameraSnapshot();
  h.view.viewport.getBoundingClientRect = () => ({ left: 0, top: 0, width: 480, height: 540 });
  const target = { x: 800, y: 100, width: 300, height: 200 };
  const expected = harness([480, 540]);
  expected.view.focusWorldRect(target);
  h.view.focusWorldRect(target);
  assert.deepEqual(h.camera(), expected.camera());
  assert.equal(h.view.panX + 950 * h.view.scale, 240);
});

test("camera release cannot re-enable transitions until the last pointer leaves", () => {
  const h = harness();
  const { world, viewport } = h.view;
  world.style.transition = "transform 1s";
  viewport.style.cursor = "crosshair";
  h.press(1, 40, 50);
  h.press(2, 100, 100, "touch");
  h.view.releaseHostCamera();
  assert.equal(world.style.transition, "none");
  assert.equal(viewport.style.cursor, "grabbing");
  h.lift(1, 40, 50);
  assert.equal(viewport.style.cursor, "crosshair");
  assert.equal(world.style.transition, "none");
  h.view.abortActiveGesture();
  assert.equal(world.style.transition, "transform 1s");
  h.press(3, 10, 20);
  h.view.releaseHostCamera();
  h.move(3, 40, 20);
  assert.equal(world.style.transition, "none");
  h.lift(3, 40, 20);
  assert.equal(world.style.transition, "transform 1s");
});
