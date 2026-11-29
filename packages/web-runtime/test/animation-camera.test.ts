import test from "node:test";
import assert from "node:assert/strict";
import { InfiniteBoardView } from "../src/board-view.js";
import type { CameraState } from "../src/camera.js";
import type { BoardLayout, Rect } from "../src/layout.js";
import type { PlaybackOperation } from "../../player-core/src/index.js";
import type { SemanticBoardState } from "../../core/src/index.js";

// While a card animates and the Beat writes a note that does not fit beside it at a readable scale, the
// card stays fully in view and the note is framed once the animation has ended (owner, 2026-11-29: PT-14,
// section 1, moment 3, where the camera moved to the note and cut off the trade card animating 1 → 2).

const screen = { x: 0, y: 0, left: 0, top: 0, width: 1920, height: 1080, right: 1920, bottom: 1080 } as DOMRect;
// Learn's desktop insets.
const insets = { top: 92, right: 28, bottom: 120, left: 28 };
const card: Rect = { x: 0, y: 0, width: 900, height: 600 };

interface Harness {
  view: CameraState & { lastAttentionTargets: string[]; resize(): void; focusTargets(targetIds: string[]): void };
  play(operation: PlaybackOperation): CameraState;
}

function harness(note: Rect, floor: number, ceiling: number, cardRect: Rect = card): Harness {
  const rects: Record<string, Rect> = { card: cardRect, note };
  const board = {
    board_id: "b",
    nodes: {
      card: { id: "card", kind: "place_value_trade", content: { bindings: [{ target: "finished", expression: "finished" }] } },
      note: { id: "note", kind: "note", content: {} },
    },
    groups: {}, connections: {}, focus: [],
  } as unknown as SemanticBoardState;
  const layout = { nodes: rects, groups: {}, connections: {}, bounds: { x: 0, y: 0, width: 6000, height: 2000 } } as unknown as BoardLayout;
  const view: Harness["view"] = Object.assign(Object.create(InfiniteBoardView.prototype), {
    viewport: { getBoundingClientRect: () => screen, classList: { add() {}, remove() {} } },
    viewportInsets: insets,
    automaticCameraMinimumScale: floor,
    automaticCameraMaximumScale: ceiling,
    panX: 0, panY: 0, scale: 1,
    lastAttentionTargets: [], beatTargets: ["note"], stepContextTargets: [],
    layout, board,
    gesture: { isActive: () => false },
    cameraAuthority: { layoutReframeAllowed: true },
    resolveFocusRects: (ids: string[]) => ids.flatMap((id) => (rects[id] ? [rects[id]!] : [])),
    resumeAutomaticCamera: () => true,
    transform() {},
  });
  const frame = view as unknown as { operation?: PlaybackOperation; frameTeachingOperation(b: SemanticBoardState, l: BoardLayout, o: PlaybackOperation): void };
  return {
    view,
    play(operation) {
      frame.operation = operation;
      frame.frameTeachingOperation(board, layout, operation);
      return { panX: view.panX, panY: view.panY, scale: view.scale };
    },
  };
}

function operation(id: string, type: string, action?: Record<string, unknown>): PlaybackOperation {
  return { operation_id: id, type, step_id: "s1", beat_id: "moment-03", ...(action ? { action } : {}) } as unknown as PlaybackOperation;
}
const writeNote = operation("o1", "action.apply", { op: "board.create", node: { id: "note" } });
const animate = operation("o2", "action.apply", { op: "lesson.variable.animate", animation: { variable: "finished", to: 2 } });
const phaseEnd = operation("o3", "phase.end");
const beatEnd = operation("o4", "beat.end");

function fullyInView(rect: Rect, camera: CameraState): boolean {
  const left = camera.panX + rect.x * camera.scale, top = camera.panY + rect.y * camera.scale;
  return left >= insets.left - .01 && top >= insets.top - .01
    && left + rect.width * camera.scale <= screen.width - insets.right + .01
    && top + rect.height * camera.scale <= screen.height - insets.bottom + .01;
}

const rounded = (camera: CameraState) => ({ panX: +camera.panX.toFixed(3), panY: +camera.panY.toFixed(3), scale: +camera.scale.toFixed(4) });

test("a card animating beside a note that does not fit with it stays in view; the note is framed after the animation", () => {
  const cases = [
    // Together they would read at about .62 (between Android's floor and .75), at about .36, and on
    // Learn's desktop floor (.9) at about .76: above .75, yet narrowed to the note before.
    { name: "at .62", note: { x: 2400, y: 0, width: 400, height: 220 }, floors: [[.18, 1.3], [.55, .8], [.9, 1.1]] },
    { name: "at .36", note: { x: 4400, y: 0, width: 400, height: 220 }, floors: [[.18, 1.3], [.55, .8], [.9, 1.1]] },
    { name: "at .76 below the floor", note: { x: 940, y: 0, width: 1000, height: 220 }, floors: [[.9, 1.1]] },
  ];
  for (const { name, note, floors } of cases) for (const [floor, ceiling] of floors) {
    const label = `${name}, floor ${floor}`;
    const { view, play } = harness(note, floor!, ceiling!);
    assert.ok(fullyInView(note, play(writeNote)), `${label}: the note is framed as it is written`);
    const during = play(animate);
    assert.ok(fullyInView(card, during), `${label}: the card is fully in view while it animates`);
    assert.ok(!fullyInView(note, during), `${label}: the note does not fit beside it`);
    view.resize();
    assert.ok(fullyInView(card, view), `${label}: a resize meanwhile keeps the card in view`);
    assert.ok(!fullyInView(note, view), `${label}: and does not compose the note back in`);
    const after = play(phaseEnd);
    assert.ok(fullyInView(note, after), `${label}: the note is framed once the animation has ended`);
    assert.deepEqual(play(beatEnd), after, `${label}: the Beat's end keeps that frame`);
    // A host that skips to the Beat's end renders it right after the animation.
    const skipped = harness(note, floor!, ceiling!);
    skipped.play(writeNote);
    skipped.play(animate);
    assert.ok(fullyInView(note, skipped.play(beatEnd)), `${label}: a skip to the Beat's end frames the note`);
  }
});

test("a note the card's own frame already shows whole belongs to that frame", () => {
  // PT-14 at 1440 x 900: the card's frame shows the note too, though they do not fit together at the floor.
  // A tall card framed at .9 under Learn's desktop floor, and a note just below it: together about .87.
  const tall: Rect = { x: 0, y: 0, width: 900, height: 800 };
  const note: Rect = { x: 0, y: 810, width: 600, height: 30 };
  for (const host of [false, true]) {
    const { view, play } = harness(note, .9, 1.1, tall);
    play(writeNote);
    const during = play(animate);
    assert.ok(fullyInView(tall, during) && fullyInView(note, during), "the card's frame shows the note whole");
    // Learn's host asks for the Beat's targets when the animation ends (host-camera-policy.ts).
    if (host) view.focusTargets(["note"]);
    assert.deepEqual(play(phaseEnd), during, `the frame stays when the animation ends${host ? ", also for the host's request" : ""}`);
    assert.deepEqual(play(beatEnd), during);
  }
});

test("a card and a note that fit together are framed together while it animates, as before", () => {
  // Cameras recorded on main before this change.
  const cases = [
    { note: { x: 940, y: 0, width: 400, height: 220 }, floor: .9, ceiling: 1.1, during: { panX: 269.007, panY: 216.6, scale: 1.0313 } },
    { note: { x: 940, y: 0, width: 400, height: 220 }, floor: .55, ceiling: .8, during: { panX: 424, panY: 286, scale: .8 } },
    { note: { x: 940, y: 0, width: 1000, height: 220 }, floor: .55, ceiling: .8, during: { panX: 227.3, panY: 299.392, scale: .7554 } },
    { note: { x: 940, y: 0, width: 1000, height: 220 }, floor: .18, ceiling: 1.3, during: { panX: 227.3, panY: 299.392, scale: .7554 } },
  ];
  for (const { note, floor, ceiling, during } of cases) {
    const { play } = harness(note, floor, ceiling);
    play(writeNote);
    const camera = play(animate);
    assert.deepEqual(rounded(camera), during);
    assert.ok(fullyInView(card, camera) && fullyInView(note, camera));
    assert.deepEqual(play(phaseEnd), camera, "nothing waits for the animation's end");
    assert.deepEqual(play(beatEnd), camera);
  }
});

test("a Beat with no animation frames as before", () => {
  // Cameras recorded on main before this change.
  const cases = [
    { floor: .9, ceiling: 1.1, written: { panX: -1900, panY: 405, scale: 1.1 } },
    { floor: .55, ceiling: .8, written: { panX: -1120, panY: 438, scale: .8 } },
  ];
  for (const { floor, ceiling, written } of cases) {
    const { play } = harness({ x: 2400, y: 0, width: 400, height: 220 }, floor, ceiling);
    const camera = play(writeNote);
    assert.deepEqual(rounded(camera), written);
    assert.deepEqual(play(phaseEnd), camera);
    assert.deepEqual(play(beatEnd), camera);
  }
});
