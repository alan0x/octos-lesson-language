import test from "node:test";
import assert from "node:assert/strict";
import { InfiniteBoardView } from "../src/board-view.js";
import type { CameraState } from "../src/camera.js";
import type { BoardLayout, Rect } from "../src/layout.js";
import type { PlaybackOperation } from "../../player-core/src/index.js";
import type { SemanticBoardState } from "../../core/src/index.js";

// A frame about a small item (a note, a formula) keeps the Step's current card in view beside it while both stay
// readable, instead of zooming in on the item alone with the card cut off (owner, 2026-11-29: PT-14 at 1366 x 768,
// the note framed alone at 1.1, the trade card cut off and half the screen empty). Cameras marked "main" were
// recorded on main before this change.

const insets = { top: 92, right: 28, bottom: 120, left: 28 };
// PT-14's first Step as Learn lays it out: the trade card, its formula and the note to its right.
const pt: Record<string, Rect> = {
  card: { x: 20, y: 20, width: 767, height: 539 },
  math: { x: 815, y: 20, width: 440, height: 72 },
  note: { x: 815, y: 108, width: 440, height: 100 },
};
const KIND: Record<string, string> = { card: "place_value_trade", card2: "plot", math: "math", note: "note" };

interface Scenario {
  rects: Record<string, Rect>;
  screen: [number, number];
  floor: number;
  ceiling: number;
  beat?: string[];
  step?: string[];
}

function harness({ rects, screen: [width, height], floor, ceiling, beat = ["note"], step = ["card", "math"] }: Scenario) {
  const viewport = { x: 0, y: 0, left: 0, top: 0, width, height, right: width, bottom: height } as DOMRect;
  const nodes = Object.fromEntries(Object.keys(rects).map((id) => [id, { id, kind: KIND[id], content: id === "card"
    ? { bindings: [{ target: "finished", expression: "finished" }] } : {} }]));
  const board = { board_id: "b", nodes, groups: {}, connections: {}, focus: [], variables: { finished: { value: 1 } } } as unknown as SemanticBoardState;
  const layout = { nodes: rects, groups: {}, connections: {}, bounds: { x: 0, y: 0, width: 6000, height: 3000 } } as unknown as BoardLayout;
  const view = Object.assign(Object.create(InfiniteBoardView.prototype), {
    viewport: { getBoundingClientRect: () => viewport, classList: { add() {}, remove() {} } },
    viewportInsets: insets, automaticCameraMinimumScale: floor, automaticCameraMaximumScale: ceiling,
    panX: 0, panY: 0, scale: 1, lastAttentionTargets: [], beatTargets: beat, stepContextTargets: step,
    layout, board, gesture: { isActive: () => false },
    cameraAuthority: { layoutReframeAllowed: true, beginManualNavigation() {} },
    resolveFocusRects: (ids: string[]) => ids.flatMap((id) => (rects[id] ? [rects[id]!] : [])),
    resumeAutomaticCamera: () => true, transform() {},
  }) as CameraState & { operation?: PlaybackOperation; frameTeachingOperation(b: SemanticBoardState, l: BoardLayout, o: PlaybackOperation): void };
  const camera = (): CameraState => ({ panX: view.panX, panY: view.panY, scale: view.scale });
  return {
    play(operation: PlaybackOperation) {
      view.operation = operation;
      view.frameTeachingOperation(board, layout, operation);
      return camera();
    },
    whole(id: string, at: CameraState = camera()) {
      const rect = rects[id]!;
      const left = at.panX + rect.x * at.scale, top = at.panY + rect.y * at.scale;
      return left >= insets.left - .01 && top >= insets.top - .01
        && left + rect.width * at.scale <= width - insets.right + .01 && top + rect.height * at.scale <= height - insets.bottom + .01;
    },
  };
}

const op = (id: string, type: string, action?: Record<string, unknown>) =>
  ({ operation_id: id, type, step_id: "s1", beat_id: "moment-03", ...(action ? { action } : {}) }) as unknown as PlaybackOperation;
const write = (id: string) => op(`write-${id}`, "action.apply", { op: "board.create", node: { id } });
const point = (id: string) => op(`point-${id}`, "action.apply", { op: "teacher.point", target: { node_id: id } });
const animate = op("animate", "action.apply", { op: "lesson.variable.animate", animation: { variable: "finished", to: 2 } });
const phaseEnd = op("phase-end", "phase.end");
const beatEnd = op("beat-end", "beat.end");
const rounded = (camera: CameraState) => ({ panX: +camera.panX.toFixed(3), panY: +camera.panY.toFixed(3), scale: +camera.scale.toFixed(4) });
const learnDesktop = { floor: .9, ceiling: 1.1 };

test("a note written beside the Step's card keeps the card in view at the host's floor (PT-14)", () => {
  // On main each was the note alone at 1.1 with the card cut off.
  const expected: Record<string, CameraState> = {
    "1440x900": { panX: 146.25, panY: 175.45, scale: .9 },
    "1366x768": { panX: 109.25, panY: 109.45, scale: .9 },
    "1280x800": { panX: 66.25, panY: 125.45, scale: .9 },
  };
  for (const [size, camera] of Object.entries(expected)) {
    const [width, height] = size.split("x").map(Number) as [number, number];
    const h = harness({ rects: pt, screen: [width, height], ...learnDesktop });
    const framed = h.play(write("note"));
    assert.deepEqual(rounded(framed), camera, size);
    assert.ok(h.whole("card", framed) && h.whole("math", framed) && h.whole("note", framed), `${size}: card, formula and note whole`);
  }
});

test("the Step's current card is the last teaching visual it wrote", () => {
  const h = harness({ rects: { ...pt, card2: { x: -3000, y: 20, width: 600, height: 400 } }, screen: [1366, 768], ...learnDesktop, step: ["card2", "card", "math"] });
  const framed = h.play(write("note"));
  assert.ok(h.whole("card", framed) && h.whole("note", framed) && !h.whole("card2", framed));
});

test("a formula pointed at keeps the Step's card in view too", () => {
  const h = harness({ rects: pt, screen: [1366, 768], ...learnDesktop });
  const framed = h.play(point("math"));
  assert.ok(h.whole("card", framed) && h.whole("math", framed));
  assert.ok(framed.scale >= .9 - 1e-9, "at or above the host's floor");
});

test("with Android's camera, or without a host floor, the card joins when the pair reads at .55 or more", () => {
  for (const camera of [{ floor: .55, ceiling: .8 }, { floor: .18, ceiling: 1.3 }]) {
    const h = harness({ rects: pt, screen: [1366, 768], ...camera });
    const framed = h.play(write("note"));
    assert.deepEqual(rounded(framed), { panX: 264.781, panY: 180.079, scale: .656 }, `floor ${camera.floor}`);
    assert.ok(h.whole("card", framed) && h.whole("note", framed));
  }
});

test("a card that cannot be readable beside the note leaves the note framed as on main, centred", () => {
  // A card too tall for the floor beside the note; a note too far to read beside the card without a host floor.
  const cases: Array<{ scenario: Scenario; main: CameraState }> = [
    { scenario: { rects: { ...pt, card: { x: 20, y: 20, width: 767, height: 900 } }, screen: [1366, 768], ...learnDesktop }, main: { panX: -455.5, panY: 196.2, scale: 1.1 } },
    { scenario: { rects: { ...pt, note: { x: 2600, y: 108, width: 440, height: 100 } }, screen: [1366, 768], floor: .18, ceiling: 1.3 }, main: { panX: -2983, panY: 164.6, scale: 1.3 } },
  ];
  for (const { scenario, main } of cases) {
    const h = harness(scenario);
    const framed = h.play(write("note"));
    assert.deepEqual(rounded(framed), main);
    assert.ok(!h.whole("card", framed) && h.whole("note", framed));
    // The note sits in the middle of the usable area.
    const note = scenario.rects.note!;
    const centre = framed.panX + (note.x + note.width / 2) * framed.scale;
    assert.ok(Math.abs(centre - (insets.left + (1366 - insets.left - insets.right) / 2)) < 1, "centred");
  }
});

test("frames already showing the card, frames about cards, and Steps without a card are as on main", () => {
  const cases: Array<{ name: string; scenario: Scenario; operation: PlaybackOperation; main: CameraState }> = [
    { name: "1920 x 1080 already keeps the card", scenario: { rects: pt, screen: [1920, 1080], ...learnDesktop }, operation: write("note"), main: { panX: 258.75, panY: 207.55, scale: 1.1 } },
    { name: "a second visual", scenario: { rects: { card: pt.card!, card2: { x: 815, y: 20, width: 500, height: 400 } }, screen: [1366, 768], ...learnDesktop, beat: ["card2"], step: ["card"] }, operation: write("card2"), main: { panX: -275.5, panY: 172, scale: .9 } },
    { name: "no card in the Step", scenario: { rects: { math: pt.math!, note: pt.note! }, screen: [1366, 768], ...learnDesktop, step: ["math"] }, operation: write("note"), main: { panX: -455.5, panY: 244.6, scale: 1.1 } },
    // The note's own frame already shows the card whole, without it joining: the frame stays the note's.
    { name: "the card already whole", scenario: { rects: { card: { x: 0, y: 0, width: 382, height: 618 }, math: { x: 416, y: 0, width: 421, height: 63 }, note: { x: 416, y: 213, width: 306, height: 242 } }, screen: [1920, 1080], floor: .18, ceiling: 1.3 }, operation: write("note"), main: { panX: 220.3, panY: 91.8, scale: 1.3 } },
    // A visual the Beat names is already in the frame: it is the frame's card.
    { name: "the Beat's own visual", scenario: { rects: { ...pt, card2: { x: 815, y: 230, width: 300, height: 200 } }, screen: [1366, 768], ...learnDesktop, beat: ["note", "card2"] }, operation: write("note"), main: { panX: -453.571, panY: 74.601, scale: 1.0981 } },
    // While the card animates, its frame is decided as before (the usual frame is the note's own).
    { name: "an animation", scenario: { rects: { card: { x: 0, y: 0, width: 839, height: 754 }, math: { x: 891, y: 0, width: 437, height: 64 }, note: { x: 268, y: 778, width: 373, height: 109 } }, screen: [1920, 1080], ...learnDesktop }, operation: animate, main: { panX: 582.45, panY: 186.7, scale: .9 } },
  ];
  for (const { name, scenario, operation, main } of cases) {
    assert.deepEqual(rounded(harness(scenario).play(operation)), main, name);
  }
});

test("PT-14's animation: the card and the note stay in view together through and after it", () => {
  for (const screen of [[1366, 768], [1280, 800]] as Array<[number, number]>) {
    const h = harness({ rects: pt, screen, ...learnDesktop });
    h.play(write("note"));
    for (const operation of [animate, phaseEnd, beatEnd]) {
      const framed = h.play(operation);
      assert.ok(h.whole("card", framed) && h.whole("note", framed), `${screen.join(" x ")}: ${operation.type} ${operation.action?.op ?? ""}`);
    }
  }
});
