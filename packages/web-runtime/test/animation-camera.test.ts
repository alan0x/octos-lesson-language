import test from "node:test";
import assert from "node:assert/strict";
import { InfiniteBoardView } from "../src/board-view.js";
import type { CameraState } from "../src/camera.js";
import type { BoardLayout, Rect } from "../src/layout.js";
import type { PlaybackOperation } from "../../player-core/src/index.js";
import type { SemanticBoardState } from "../../core/src/index.js";

// While a card animates and the Beat's other targets (a note it writes) do not fit beside it, so that the usual
// frame would cut the card off, the card stays fully in view and the note is framed once the animation has
// ended (owner, 2026-11-29: PT-14, section 1, moment 3, where the camera moved to the note and cut off the trade
// card animating 1 → 2). Otherwise the camera is the one main chose: the cameras marked "main" were recorded on
// main before this change.

// Learn's desktop insets.
const insets = { top: 92, right: 28, bottom: 120, left: 28 };
const card: Rect = { x: 0, y: 0, width: 900, height: 600 };

interface Scenario {
  rects: Record<string, Rect>;
  floor: number;
  ceiling: number;
  screen?: [number, number];
  /** The current Beat's own targets. */
  beat?: string[];
  /** Cards bound to the animated variable. */
  bound?: string[];
  /** The animated variable's value as the board shows it when the animation's operation is rendered. */
  value?: number;
}

type View = CameraState & {
  lastAttentionTargets: string[];
  gesture: { isActive(): boolean };
  resize(): void;
  focusTargets(targetIds: string[]): void;
  setActiveRegion(regionId: string | undefined): void;
};

function harness({ rects, floor, ceiling, screen = [1920, 1080], beat = ["note"], bound = ["card"], value = 1 }: Scenario) {
  const [width, height] = screen;
  const viewport = { x: 0, y: 0, left: 0, top: 0, width, height, right: width, bottom: height } as DOMRect;
  const nodes = Object.fromEntries(Object.keys(rects).map((id) => [id, bound.includes(id)
    ? { id, kind: "place_value_trade", content: { bindings: [{ target: "finished", expression: "finished" }] } }
    : { id, kind: "note", content: {} }]));
  const board = { board_id: "b", nodes, groups: {}, connections: {}, focus: [], variables: { finished: { value } } } as unknown as SemanticBoardState;
  const layout = { nodes: rects, groups: {}, connections: {}, bounds: { x: 0, y: 0, width: 6000, height: 3000 } } as unknown as BoardLayout;
  let gestureActive = false;
  const view: View = Object.assign(Object.create(InfiniteBoardView.prototype), {
    viewport: { getBoundingClientRect: () => viewport, classList: { add() {}, remove() {} } },
    viewportInsets: insets,
    automaticCameraMinimumScale: floor,
    automaticCameraMaximumScale: ceiling,
    panX: 0, panY: 0, scale: 1,
    lastAttentionTargets: [], beatTargets: beat, stepContextTargets: [],
    layout, board,
    gesture: { isActive: () => gestureActive },
    cameraAuthority: { layoutReframeAllowed: true, beginManualNavigation() {} },
    resolveFocusRects: (ids: string[]) => ids.flatMap((id) => (rects[id] ? [rects[id]!] : [])),
    resumeAutomaticCamera: () => true,
    transform() {},
  });
  const frame = view as unknown as { operation?: PlaybackOperation; frameTeachingOperation(b: SemanticBoardState, l: BoardLayout, o: PlaybackOperation): void; replayPendingCameraFocus(): void };
  const camera = (): CameraState => ({ panX: view.panX, panY: view.panY, scale: view.scale });
  return {
    view, camera,
    play(operation: PlaybackOperation, onBoard = board) {
      frame.operation = operation;
      frame.frameTeachingOperation(onBoard, layout, operation);
      return camera();
    },
    gesture(active: boolean) { gestureActive = active; if (!active) frame.replayPendingCameraFocus(); },
    otherBoard: { ...board, board_id: "b2" } as SemanticBoardState,
    whole: (id: string, at: CameraState = camera()) => {
      const rect = rects[id]!;
      const left = at.panX + rect.x * at.scale, top = at.panY + rect.y * at.scale;
      return left >= insets.left - .01 && top >= insets.top - .01
        && left + rect.width * at.scale <= width - insets.right + .01
        && top + rect.height * at.scale <= height - insets.bottom + .01;
    },
  };
}

function operation(id: string, type: string, action?: Record<string, unknown>, beat = "moment-03"): PlaybackOperation {
  return { operation_id: id, type, step_id: "s1", beat_id: beat, ...(action ? { action } : {}) } as unknown as PlaybackOperation;
}
const writeNote = operation("o1", "action.apply", { op: "board.create", node: { id: "note" } });
const animate = operation("o2", "action.apply", { op: "lesson.variable.animate", animation: { variable: "finished", to: 2 } });
const phaseEnd = operation("o3", "phase.end");
const beatEnd = operation("o4", "beat.end");
const endEmphasis = operation("o3", "action.apply", { op: "board.emphasize", target: { node_id: "card" }, emphasis: "none" });
const nextBeat = operation("o3", "beat.begin", undefined, "moment-04");

const rounded = (camera: CameraState) => ({ panX: +camera.panX.toFixed(3), panY: +camera.panY.toFixed(3), scale: +camera.scale.toFixed(4) });

// A note that does not fit beside the card: together they would read at about .62 or .36.
const far: Rect = { x: 2400, y: 0, width: 400, height: 220 };
const farther: Rect = { x: 4400, y: 0, width: 400, height: 220 };

test("a card animating beside a note that does not fit with it stays in view; the note is framed after the animation", () => {
  // The note at about .62 is readable beside the card below Learn's desktop floor (see the next test).
  const cases = [[far, .9, 1.1], [farther, .18, 1.3], [farther, .55, .8], [farther, .9, 1.1]] as const;
  for (const [note, floor, ceiling] of cases) {
    const label = `note at x ${note.x}, floor ${floor}`;
    const scenario = { rects: { card, note }, floor, ceiling };
    const h = harness(scenario);
    assert.ok(h.whole("note", h.play(writeNote)), `${label}: the note is framed as it is written`);
    const during = h.play(animate);
    assert.ok(h.whole("card", during), `${label}: the card is fully in view while it animates`);
    assert.ok(!h.whole("note", during), `${label}: the note does not fit beside it`);
    h.view.resize();
    assert.ok(h.whole("card") && !h.whole("note"), `${label}: a resize meanwhile keeps the card`);
    const after = h.play(phaseEnd);
    assert.ok(h.whole("note", after), `${label}: the note is framed once the animation has ended`);
    assert.deepEqual(h.play(beatEnd), after, `${label}: the Beat's end keeps that frame`);

    // A host that skips to the Beat's end renders it right after the animation.
    const skipped = harness(scenario);
    skipped.play(writeNote);
    skipped.play(animate);
    assert.ok(skipped.whole("note", skipped.play(beatEnd)), `${label}: a skip to the Beat's end frames the note`);

    // An ended emphasis draws no attention: the note is still framed at it.
    const emphasis = harness(scenario);
    emphasis.play(writeNote);
    emphasis.play(animate);
    assert.ok(emphasis.whole("note", emphasis.play(endEmphasis)), `${label}: an ended emphasis leaves the note to be framed`);
  }
});

test("a note readable beside the animating card (at .55, or the host's floor when higher) is framed with it", () => {
  // The Step's card that matters now is the one animating (owner, 2026-11-29).
  for (const [floor, ceiling] of [[.18, 1.3], [.55, .8]] as const) {
    const h = harness({ rects: { card, note: far }, floor, ceiling });
    h.play(writeNote);
    const during = h.play(animate);
    assert.ok(h.whole("card", during) && h.whole("note", during), `floor ${floor}: both whole while it animates`);
    assert.ok(during.scale >= .55 - 1e-9, `floor ${floor}: at .55 or more`);
    assert.deepEqual(h.play(phaseEnd), during, `floor ${floor}: nothing waits for the animation's end`);
  }
});

test("what waits for the animation's end belongs to that Beat, board and region", () => {
  const scenario = { rects: { card, note: far }, floor: .9, ceiling: 1.1 };
  const beat = harness(scenario);
  beat.play(writeNote);
  const during = beat.play(animate);
  assert.deepEqual(beat.play(nextBeat), during, "another Beat's operation does not frame it");
  assert.deepEqual(beat.play(phaseEnd), during, "and it is gone afterwards");

  const board = harness(scenario);
  board.play(writeNote);
  const shown = board.play(animate);
  assert.deepEqual(board.play(phaseEnd, board.otherBoard), shown, "another board does not frame it");

  const region = harness(scenario);
  region.play(writeNote);
  const seen = region.play(animate);
  region.view.setActiveRegion("r2");
  region.view.setActiveRegion(undefined);
  assert.deepEqual(region.play(phaseEnd), seen, "a change of region drops it");
});

test("a request held back by a gesture keeps the animation's frame when it is replayed", () => {
  // A layout where the note, composed back in, would take the frame from the card.
  const tall: Rect = { x: 0, y: 0, width: 919, height: 678 };
  const h = harness({ rects: { card: tall, note: { x: 2073, y: 65, width: 312, height: 308 } }, floor: .9, ceiling: 1.1 });
  const written = h.play(writeNote);
  h.gesture(true);
  assert.deepEqual(h.play(animate), written, "the camera waits for the gesture");
  h.gesture(false);
  assert.ok(h.whole("card") && !h.whole("note"), "the replayed request frames the card, not the note");
  assert.ok(h.whole("note", h.play(phaseEnd)), "and the note once the animation has ended");
});

test("a note the card's own frame already shows whole belongs to that frame", () => {
  // Android's camera on 1366 x 768: main framed the note at .76 and cut the card; the card's own frame (.55)
  // shows the note whole too.
  const scenario: Scenario = { rects: { card: { x: 0, y: 0, width: 559, height: 735 }, note: { x: 635, y: 190, width: 753, height: 426 } },
    floor: .55, ceiling: .8, screen: [1366, 768] };
  for (const host of [false, true]) {
    const h = harness(scenario);
    h.play(writeNote);
    const during = h.play(animate);
    assert.ok(h.whole("card", during) && h.whole("note", during), "the card's frame shows the note whole");
    h.view.resize();
    assert.deepEqual(h.camera(), during, "a resize meanwhile keeps the frame");
    // Learn's host asks for the Beat's targets when the animation ends (host-camera-policy.ts).
    if (host) h.view.focusTargets(["note"]);
    assert.deepEqual(h.play(phaseEnd), during, `the frame stays when the animation ends${host ? ", also for the host's request" : ""}`);
    assert.deepEqual(h.play(beatEnd), during);
  }
});

test("a card and a note that fit together are framed as on main while it animates", () => {
  const cases: Array<{ name: string; scenario: Scenario; during: CameraState }> = [
    // Narrowed at Learn's desktop floor to the note and moved toward the card, which stays whole (review of #134).
    { name: "a 700-wide note at .9", scenario: { rects: { card, note: { x: 940, y: 0, width: 700, height: 220 } }, floor: .9, ceiling: 1.1 }, during: { panX: 222, panY: 256, scale: .9 } },
    { name: "a 1000-wide note at .9", scenario: { rects: { card, note: { x: 940, y: 0, width: 1000, height: 220 } }, floor: .9, ceiling: 1.1 }, during: { panX: 87, panY: 256, scale: .9 } },
    { name: "a 400-wide note at .9 on 1440 x 900", scenario: { rects: { card, note: { x: 940, y: 0, width: 400, height: 220 } }, floor: .9, ceiling: 1.1, screen: [1440, 900] }, during: { panX: 117, panY: 166, scale: .9 } },
    { name: "a 400-wide note at .9", scenario: { rects: { card, note: { x: 940, y: 0, width: 400, height: 220 } }, floor: .9, ceiling: 1.1 }, during: { panX: 269.007, panY: 216.6, scale: 1.0313 } },
    { name: "a 400-wide note at .55", scenario: { rects: { card, note: { x: 940, y: 0, width: 400, height: 220 } }, floor: .55, ceiling: .8 }, during: { panX: 424, panY: 286, scale: .8 } },
    { name: "a 1000-wide note at .55", scenario: { rects: { card, note: { x: 940, y: 0, width: 1000, height: 220 } }, floor: .55, ceiling: .8 }, during: { panX: 227.3, panY: 299.392, scale: .7554 } },
    { name: "a 1000-wide note at .18", scenario: { rects: { card, note: { x: 940, y: 0, width: 1000, height: 220 } }, floor: .18, ceiling: 1.3 }, during: { panX: 227.3, panY: 299.392, scale: .7554 } },
  ];
  for (const { name, scenario, during } of cases) {
    const h = harness(scenario);
    h.play(writeNote);
    const camera = h.play(animate);
    assert.deepEqual(rounded(camera), during, `${name}: main's camera`);
    assert.ok(h.whole("card", camera) && h.whole("note", camera), `${name}: both whole`);
    assert.deepEqual(h.play(phaseEnd), camera, `${name}: nothing waits for the animation's end`);
    assert.deepEqual(h.play(beatEnd), camera, name);
  }
});

test("a variable bound to two cards, the Beat's among them, frames the Beat's card as on main", () => {
  const card2: Rect = { x: 0, y: 700, width: 900, height: 600 };
  const h = harness({ rects: { card, card2 }, floor: .9, ceiling: 1.1, beat: ["card"], bound: ["card", "card2"] });
  const camera = h.play(animate);
  assert.deepEqual(rounded(camera), { panX: 555, panY: 108, scale: .9 }, "main's camera");
  assert.ok(h.whole("card", camera) && !h.whole("card2", camera));
  // With a note the Beat writes far away, the Beat's card is still the one kept.
  const withNote = harness({ rects: { card, card2, note: farther }, floor: .9, ceiling: 1.1, beat: ["card", "note"], bound: ["card", "card2"] });
  withNote.play(writeNote);
  assert.ok(withNote.whole("card", withNote.play(animate)), "the Beat's card stays in view while both animate");
  assert.ok(withNote.whole("note", withNote.play(phaseEnd)), "and the note is framed after");
});

test("an animation that does not play (reduced motion, or to the value it has) frames as on main", () => {
  const h = harness({ rects: { card, note: far }, floor: .9, ceiling: 1.1, value: 2 });
  const written = h.play(writeNote);
  assert.deepEqual(rounded(written), { panX: -1900, panY: 405, scale: 1.1 }, "main's camera");
  assert.deepEqual(h.play(animate), written, "no hop to the card");
  assert.deepEqual(h.play(phaseEnd), written);
  assert.deepEqual(h.play(beatEnd), written);
});

test("a Beat with no animation frames as on main", () => {
  const cases = [
    { floor: .9, ceiling: 1.1, written: { panX: -1900, panY: 405, scale: 1.1 } },
    { floor: .55, ceiling: .8, written: { panX: -1120, panY: 438, scale: .8 } },
  ];
  for (const { floor, ceiling, written } of cases) {
    const h = harness({ rects: { card, note: far }, floor, ceiling });
    const camera = h.play(writeNote);
    assert.deepEqual(rounded(camera), written);
    assert.deepEqual(h.play(phaseEnd), camera);
    assert.deepEqual(h.play(beatEnd), camera);
  }
});
