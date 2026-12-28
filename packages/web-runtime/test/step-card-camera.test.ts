import test from "node:test";
import assert from "node:assert/strict";
import { InfiniteBoardView } from "../src/board-view.js";
import type { CameraState } from "../src/camera.js";
import { computeBoardLayout, type BoardLayout, type Rect } from "../src/layout.js";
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
const KIND: Record<string, string> = { card: "place_value_trade", A: "place_value_trade", card2: "plot", B: "plot", card0: "plot", V0: "plot", math: "math", note: "note", far: "note" };

interface Scenario {
  rects: Record<string, Rect>;
  screen: [number, number];
  floor: number;
  ceiling: number;
  beat?: string[];
  step?: string[];
  /** Region of each card (with `active`, the active region). */
  regions?: Record<string, string>;
  active?: string;
  /** Rects a card's focus adds (a supporting visual). */
  supporting?: Record<string, string[]>;
}

function harness({ rects, screen: [startWidth, startHeight], floor, ceiling, beat = ["note"], step = ["card", "math"], regions, active, supporting = {} }: Scenario) {
  let width = startWidth, height = startHeight;
  const viewport = () => ({ x: 0, y: 0, left: 0, top: 0, width, height, right: width, bottom: height }) as DOMRect;
  const gesture = { active: false };
  const nodes = Object.fromEntries(Object.keys(rects).map((id) => [id, { id, kind: KIND[id], ...(regions?.[id] ? { region_id: regions[id] } : {}),
    content: id === "card" || id === "A" ? { bindings: [{ target: "finished", expression: "finished" }] } : {} }]));
  const board = { board_id: "b", nodes, groups: {}, connections: {}, focus: [], variables: { finished: { value: 1 } } } as unknown as SemanticBoardState;
  const layout = { nodes: rects, groups: {}, connections: {}, bounds: { x: 0, y: 0, width: 6000, height: 3000 } } as unknown as BoardLayout;
  const view = Object.assign(Object.create(InfiniteBoardView.prototype), {
    viewport: { getBoundingClientRect: viewport, classList: { add() {}, remove() {} } },
    viewportInsets: insets, automaticCameraMinimumScale: floor, automaticCameraMaximumScale: ceiling,
    panX: 0, panY: 0, scale: 1, lastAttentionTargets: [], beatTargets: beat, stepContextTargets: step,
    layout, board, gesture: { isActive: () => gesture.active },
    cameraAuthority: { layoutReframeAllowed: true, beginManualNavigation() {} },
    activeRegionId: active,
    resolveFocusRects: (ids: string[]) => ids.flatMap((id) => [id, ...(supporting[id] ?? [])].flatMap((each) => (rects[each] ? [rects[each]!] : []))),
    resumeAutomaticCamera: () => true, transform() {},
  }) as CameraState & { operation?: PlaybackOperation; frameTeachingOperation(b: SemanticBoardState, l: BoardLayout, o: PlaybackOperation): void; focusTargets(ids: string[]): void; replayPendingCameraFocus(): void };
  const camera = (): CameraState => ({ panX: view.panX, panY: view.panY, scale: view.scale });
  return {
    play(operation: PlaybackOperation) {
      view.operation = operation;
      view.frameTeachingOperation(board, layout, operation);
      return camera();
    },
    resize(screen?: [number, number]) {
      if (screen) [width, height] = screen;
      (view as unknown as { resize(): void }).resize();
      return camera();
    },
    /** A touch gesture holds requests back; when it ends the last one is replayed. */
    gesture(active: boolean) { gesture.active = active; if (!active) view.replayPendingCameraFocus(); return camera(); },
    /** Learn's request for the Beat's targets when an animation ends (host-camera-policy.ts). */
    focus(ids: string[]) { view.focusTargets(ids); return camera(); },
    whole(id: string, at: CameraState = camera()) {
      const rect = rects[id]!;
      const left = at.panX + rect.x * at.scale, top = at.panY + rect.y * at.scale;
      return left >= insets.left - .01 && top >= insets.top - .01
        && left + rect.width * at.scale <= width - insets.right + .01 && top + rect.height * at.scale <= height - insets.bottom + .01;
    },
  };
}

const op = (id: string, type: string, action?: Record<string, unknown>, beat = "moment-03") =>
  ({ operation_id: id, type, step_id: "s1", beat_id: beat, ...(action ? { action } : {}) }) as unknown as PlaybackOperation;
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

// Two cards in the Step (review of #136): A animates beside the note, B is the Step's last card elsewhere.
const k = .8 / 1.1;
const scaled = (r: Rect): Rect => ({ x: r.x * k, y: r.y * k, width: r.width * k, height: r.height * k });
const twoCards: Record<string, Rect> = {
  A: scaled({ x: -660, y: -300, width: 650, height: 690 }), note: scaled({ x: 0, y: 0, width: 300, height: 90 }),
  B: scaled({ x: 700, y: -100, width: 600, height: 300 }), far: { x: 3000, y: 2000, width: 400, height: 300 },
};
const elsewhere = op("point-far", "action.apply", { op: "teacher.point", target: { node_id: "far" } }, "moment-02");

test("the card animated in this Beat is the one kept, through the animation and the host's request at its end", () => {
  for (const camera of [learnDesktop, { floor: .55, ceiling: .8 }, { floor: .18, ceiling: 1.3 }]) for (const screen of [[1280, 800], [1366, 768], [1920, 1080]] as Array<[number, number]>) {
    const label = `${screen.join(" x ")}, floor ${camera.floor}`;
    const h = harness({ rects: twoCards, screen, ...camera, step: ["A", "B"] });
    h.play(elsewhere);
    const during = h.play(animate);
    assert.ok(h.whole("A", during), `${label}: A whole while it animates`);
    if (!h.whole("note", during)) continue;
    assert.ok(h.whole("A", h.focus(["note"])), `${label}: the host's request keeps A`);
    assert.ok(h.whole("A", h.play(phaseEnd)), `${label}: and so does the animation's end`);
  }
});

test("the animated card comes before a card written in this Beat, and an earlier Beat's animation does not count", () => {
  for (const camera of [learnDesktop, { floor: .55, ceiling: .8 }, { floor: .18, ceiling: 1.3 }]) for (const screen of [[1280, 800], [1366, 768]] as Array<[number, number]>) {
    const label = `${screen.join(" x ")}, floor ${camera.floor}`;
    // B is written in this Beat with the note, far away; A animates beside the note.
    const farB: Record<string, Rect> = { ...twoCards, B: { x: 3000, y: -100, width: 600, height: 300 } };
    const h = harness({ rects: farB, screen, ...camera, beat: ["B", "note"], step: ["A"] });
    h.play(elsewhere);
    const during = h.play(animate);
    if (h.whole("A", during)) assert.ok(h.whole("A", h.focus(["note"])), `${label}: the host's request for the note keeps A`);
    // A animated in the Beat before: the note's frame takes the Step's last card, B, as with no animation.
    const before = harness({ rects: twoCards, screen, ...camera, step: ["A", "B"] });
    before.play({ ...animate, beat_id: "moment-02" } as PlaybackOperation);
    const fresh = harness({ rects: twoCards, screen, ...camera, step: ["A", "B"] });
    fresh.play({ ...animate, beat_id: "moment-02", action: { ...animate.action, animation: { variable: "other", to: 2 } } } as PlaybackOperation);
    const framed = before.play(write("note")), plain = fresh.play(write("note"));
    assert.equal(before.whole("B", framed), fresh.whole("B", plain), `${label}: B as with no animation`);
    assert.equal(before.whole("A", framed), fresh.whole("A", plain), `${label}: A as with no animation`);
  }
});

test("a card of the Step the usual frame shows whole is never cut to show another", () => {
  // The note's frame shows A whole; B, the Step's last card, is to the right. On 1280 x 800 the frame with B
  // cut A (review of #136). Cameras recorded on main.
  const rects: Record<string, Rect> = { A: { x: 0, y: 0, width: 273, height: 343 }, note: { x: 303, y: 49, width: 241, height: 136 }, B: { x: 707, y: -58, width: 572, height: 465 } };
  const cases = [
    { camera: learnDesktop, main: { panX: 174.15, panY: 257.3, scale: 1.1 } },
    { camera: { floor: .55, ceiling: .8 }, main: { panX: 128.4, panY: 246.4, scale: .8 } },
    { camera: { floor: .18, ceiling: 1.3 }, main: { panX: 89.45, panY: 233.9, scale: 1.3 } },
  ];
  for (const { camera, main } of cases) {
    const h = harness({ rects, screen: [1280, 800], ...camera, step: ["A", "B"] });
    const framed = h.play(write("note"));
    assert.ok(h.whole("A", framed) && h.whole("note", framed), `floor ${camera.floor}`);
    assert.deepEqual(rounded(framed), main, `floor ${camera.floor}: as on main`);
  }
});

test("a card written in this Beat is the one kept, before an older card of the Step", () => {
  for (const camera of [learnDesktop, { floor: .55, ceiling: .8 }]) {
    for (const rects of [pt, { ...pt, card0: { x: -900, y: 20, width: 600, height: 400 } }, { ...pt, card0: { x: 1500, y: 20, width: 400, height: 300 } }]) {
      const h = harness({ rects, screen: [1366, 768], ...camera, beat: ["card", "note"], step: rects.card0 ? ["card0", "math"] : ["math"] });
      h.play(write("card"));
      const framed = h.play(write("note"));
      assert.ok(h.whole("card", framed) && h.whole("note", framed), `floor ${camera.floor}, card0 ${JSON.stringify(rects.card0 ?? null)}`);
    }
  }
});

test("the card is kept only when the frame with it shows both whole at or above the host floor and .55", () => {
  // A card that fits whole at .9 (600 x .9 = 540 of 556 px) joins; a taller one does not, and the note's own frame stays.
  // Without the formula: the frame at the floor would show the note and only part of the card.
  const bare = { card: { x: 20, y: 20, width: 767, height: 640 }, note: pt.note! };
  const b = harness({ rects: bare, screen: [1366, 768], ...learnDesktop, step: ["card"] });
  const alone = b.play(write("note"));
  assert.ok(!b.whole("card", alone) && b.whole("note", alone) && alone.scale === 1.1, "the note alone, as before");
  for (const [height, joins] of [[600, true], [640, false], [700, false]] as const) {
    const rects = { ...pt, card: { x: 20, y: 20, width: 767, height } };
    const h = harness({ rects, screen: [1366, 768], ...learnDesktop });
    const framed = h.play(write("note"));
    assert.equal(h.whole("card", framed), joins, `height ${height}`);
    // As on main: the note alone at 1.1, centred.
    if (!joins) assert.deepEqual(rounded(framed), { panX: -455.5, panY: 196.2, scale: 1.1 });
    else assert.ok(framed.scale >= .9 - 1e-9);
  }
});

test("only a card in the active region is kept", () => {
  const regions = { card: "r2", math: "r", note: "r" };
  const h = harness({ rects: pt, screen: [1366, 768], ...learnDesktop, regions, active: "r" });
  const framed = h.play(write("note"));
  assert.ok(!h.whole("card", framed));
  assert.deepEqual(framed, harness({ rects: pt, screen: [1366, 768], ...learnDesktop, regions, active: "r", step: ["math"] }).play(write("note")));
  const same = harness({ rects: pt, screen: [1366, 768], ...learnDesktop, regions: { card: "r", math: "r", note: "r" }, active: "r" });
  assert.ok(same.whole("card", same.play(write("note"))), "in the same region it is kept");
});

test("a frame about a visual too (named, or a note's supporting visual) is unchanged", () => {
  // A focus naming the note and a visual of an earlier Step; the note's supporting visual added by its focus.
  const rects: Record<string, Rect> = { ...pt, V0: { x: 815, y: 230, width: 300, height: 200 } };
  const focusBoth = op("focus", "action.apply", { op: "board.focus", focus: { targets: ["note", "V0"] } });
  for (const [name, scenario, operation] of [
    ["named", { rects, screen: [1366, 768], ...learnDesktop }, focusBoth],
    ["supporting", { rects, screen: [1366, 768], ...learnDesktop, supporting: { note: ["V0"] } }, write("note")],
  ] as Array<[string, Scenario, PlaybackOperation]>) {
    const framed = harness(scenario).play(operation);
    assert.deepEqual(framed, harness({ ...scenario, step: ["math"] }).play(operation), name);
  }
});

test("through PT-14's animation the frame planned is the frame applied: both whole", () => {
  const rects = { card: { x: 0, y: 0, width: 839, height: 754 }, math: { x: 891, y: 0, width: 437, height: 64 }, note: { x: 268, y: 778, width: 373, height: 109 } };
  const h = harness({ rects, screen: [1920, 1080], ...learnDesktop });
  const during = h.play(animate);
  assert.ok(h.whole("card", during) && h.whole("note", during));
});

test("after the animation, a frame showing the animated card and the note is kept for the host's request", () => {
  // Another visual (card2, not the Step's) sits below the note: re-planning would frame the note with it and cut the card.
  const rects: Record<string, Rect> = { card: { x: 0, y: 0, width: 351, height: 636 }, card2: { x: 535, y: 976, width: 678, height: 314 }, note: { x: 190, y: 667, width: 488, height: 177 } };
  const h = harness({ rects, screen: [1920, 1080], floor: .55, ceiling: .8, step: ["card"] });
  h.play(write("note"));
  const during = h.play(animate);
  assert.ok(h.whole("card", during) && h.whole("note", during));
  assert.deepEqual(h.focus(["note"]), during, "kept");
});

test("unless the usual frame shows a card of the Beat's own that this frame does not", () => {
  const rects: Record<string, Rect> = { card: { x: 0, y: 0, width: 526, height: 690 }, card2: { x: 613, y: 592, width: 364, height: 375 }, note: { x: 672, y: 194, width: 192, height: 182 } };
  const h = harness({ rects, screen: [1440, 900], floor: .55, ceiling: .8, beat: ["card2", "note"], step: ["card"] });
  h.play(write("card2"));
  h.play(write("note"));
  h.play(animate);
  const asked = h.focus(["note"]);
  assert.ok(h.whole("card2", asked) && h.whole("note", asked), "the Beat's card is shown with the note");
});

test("an animated card in the Beat comes before a card written in it", () => {
  // B is written with the note; A, the Step's earlier card, animates beside the note.
  const rects: Record<string, Rect> = { card: { x: 0, y: 0, width: 704, height: 425 }, card2: { x: 99, y: 979, width: 813, height: 545 }, note: { x: 239, y: 459, width: 186, height: 277 } };
  const h = harness({ rects, screen: [1920, 1080], ...learnDesktop, beat: ["card2", "note"], step: ["card"] });
  h.play(write("card2"));
  h.play(write("note"));
  h.play(animate);
  h.focus(["note"]);
  const after = h.play(phaseEnd);
  assert.ok(h.whole("card", after) && h.whole("note", after));
});

test("a resize while the card animates in its own frame keeps that frame", () => {
  // Another visual beside the note keeps the note from joining the card; a resize must not compose it back in.
  const rects: Record<string, Rect> = { card: { x: 0, y: 0, width: 885, height: 264 }, card2: { x: 1046, y: 355, width: 627, height: 213 }, note: { x: 1059, y: 64, width: 355, height: 157 } };
  const h = harness({ rects, screen: [1440, 900], floor: .55, ceiling: .8, step: [] });
  h.play(write("note"));
  const during = h.play(animate);
  assert.ok(h.whole("card", during) && !h.whole("note", during));
  assert.deepEqual(h.resize(), during);
});

test("the Step's card never joins at the cost of a card the frame showed whole", () => {
  // The note's frame shows its formula; the frame with the Step's card would cut the formula.
  const rects: Record<string, Rect> = { card: { x: 0, y: 0, width: 1065, height: 333 }, card2: { x: -887, y: 164, width: 420, height: 316 }, math: { x: 1095, y: 0, width: 469, height: 104 }, note: { x: 1095, y: 292, width: 284, height: 167 } };
  const h = harness({ rects, screen: [1920, 1080], floor: .55, ceiling: .8, step: ["card", "card2", "math"] });
  const framed = h.play(write("note"));
  assert.ok(h.whole("math", framed) && h.whole("note", framed));
  // While a card animates, the choice with the Step's card does not cut what the choice without it shows.
  const wide: Record<string, Rect> = { card: { x: 0, y: 0, width: 955, height: 356 }, card2: { x: 327, y: 995, width: 689, height: 557 }, math: { x: 984, y: 0, width: 240, height: 95 }, note: { x: 101, y: 411, width: 548, height: 84 } };
  const a = harness({ rects: wide, screen: [1366, 768], ...learnDesktop });
  const during = a.play(animate);
  assert.deepEqual(rounded(during), { panX: 98, panY: 199.853, scale: .9559 }, "main's camera");
  assert.ok(a.whole("card", during) && a.whole("math", during));
  // Held back by a gesture and replayed, the request is planned the same way.
  const g = harness({ rects: wide, screen: [1366, 768], ...learnDesktop });
  g.gesture(true);
  g.play(animate);
  assert.deepEqual(rounded(g.gesture(false)), { panX: 98, panY: 199.853, scale: .9559 }, "replayed as planned");
});

test("a new window size after the animation re-plans the frame, centred as on main (review of #136)", () => {
  // PT-14 on Learn's desktop camera: the note written, the card animated, the phase ended, then the window grows.
  for (const screen of [[1280, 800], [1366, 768]] as Array<[number, number]>) {
    const h = harness({ rects: pt, screen, ...learnDesktop });
    h.play(write("note"));
    h.play(animate);
    h.play(phaseEnd);
    const grown = h.resize([1920, 1080]);
    const left = grown.panX + pt.card!.x * grown.scale, right = grown.panX + (pt.note!.x + pt.note!.width) * grown.scale;
    assert.equal(grown.scale, 1.1, `${screen.join(" x ")}: main's scale`);
    assert.deepEqual([Math.round(left), Math.round(right)], [281, 1639], `${screen.join(" x ")}: the content centred at x 281 to 1639`);
    assert.ok(h.whole("card", grown) && h.whole("note", grown));
  }
});

// Exercise the real supporting-visual resolver as well as the Step fallback.
function widgetCameraHarness(pair = false, floor = .9, width = 1280, height = 800) {
  const rects: Record<string, Rect> = {
    first: { x: 20, y: 20, width: pair ? 250 : 520, height: 430 },
    ...(pair ? { peer: { x: 290, y: 20, width: 250, height: 430 } } : {}),
    proof: { x: 568, y: 210, width: 570, height: 80 },
    formula: { x: 568, y: 648, width: 586, height: 72 },
    conclusion: { x: 20, y: 665, width: 440, height: 135 },
    overflow: { x: 20, y: 780, width: 440, height: 72 },
    history: { x: 1200, y: 210, width: 150, height: 80 },
    second: { x: 20, y: 1100, width: 520, height: 430 },
    next: { x: 568, y: 1250, width: 570, height: 80 },
    far: { x: 568, y: 2400, width: 400, height: 80 },
  };
  const stageVisuals = { a: pair ? ["first", "peer"] : ["first"], b: ["second"] };
  const stageOfNode = { first: "a", peer: "a", proof: "a", formula: "a", conclusion: "a", overflow: "a", second: "b", next: "b", far: "b" };
  const widgets = Object.values(stageVisuals).flat();
  const nodes = Object.fromEntries(Object.keys(rects).map(id => [id, {
    id, region_id: "r", kind: widgets.includes(id) ? "sandbox_widget" : id === "conclusion" ? "note" : "math",
  }]));
  const board = { board_id: "lesson", nodes, groups: {}, connections: {}, focus: [] } as unknown as SemanticBoardState;
  let gesturing = false;
  const view = Object.assign(Object.create(InfiniteBoardView.prototype), {
    board, layout: { nodes: rects, teachingStages: { stageVisuals, stageOfNode }, groups: {}, attachments: {} },
    regionLayouts: {}, activeRegionId: "r", viewportInsets: insets, automaticCameraMinimumScale: floor,
    cameraAuthority: { learnerHeld: false }, gesture: { isActive: () => gesturing }, resumeAutomaticCamera: () => true,
    beatTargets: [], lastAttentionTargets: [], beginManualNavigation() {},
    automaticCameraMaximumScale: 1.1, scale: 1, panX: 0, panY: 0, stepContextTargets: [],
    readViewport: () => ({ width, height }), transform() {},
  });
  const framed = () => ({ scale: view.scale, widgets: view.getFramedStageVisuals() });
  const focusOperation = (...targets: string[]) => {
    const id = targets.join("-");
    view.operation = op(id, "action.apply", { op: "board.focus", focus: { targets } }, id);
    view.frameTeachingOperation(board, view.layout, view.operation);
    return framed();
  };
  return {
    board, rects, focusOperation, framed,
    occlude(box: Rect) { view.viewportInsets = { ...insets, occlusions: [box] }; },
    screenTop(id: string) { return view.panY + view.layout.nodes[id].y * view.scale; },
    translateLayout(dx: number, dy: number) {
      const nodes = Object.fromEntries(Object.entries(rects).map(([id, r]) =>
        [id, { ...r, x: r.x + dx, y: r.y + dy }]));
      view.layout = { ...view.layout, nodes };
      view.panX -= dx * view.scale;
      view.panY -= dy * view.scale;
      return nodes;
    },
    whole(id: string) {
      const r = view.layout.nodes[id] as Rect;
      const left = view.panX + r.x * view.scale, top = view.panY + r.y * view.scale;
      return left >= insets.left && top >= insets.top && left + r.width * view.scale <= width - insets.right
        && top + r.height * view.scale <= height - insets.bottom;
    },
    useLayout(layout: BoardLayout) { view.layout = layout; },
    addReflection(anchorNodeId: string) {
      const anchor = rects[anchorNodeId]!;
      const reflection = { id: "question", kind: "reflection", anchorNodeId, width: anchor.width, height: 180 };
      view.regionLayouts.r = { x: 0, y: 0, attachments: [reflection] };
      view.layout.attachments.question = { ...anchor, y: anchor.y + anchor.height + 16, height: reflection.height };
    },
    gesture(active: boolean) {
      gesturing = active;
      if (!active) view.replayPendingCameraFocus();
      return framed();
    },
    boardFocus(...targets: string[]) {
      view.setBeatTargets(targets);
      return focusOperation(...targets);
    },
    writeWithComparison(id: string, earlier: string) {
      view.operation = write(id);
      view.beatTargets = [id, earlier];
      view.focusTargets(view.beatTargets);
      return view.getFramedStageVisuals();
    },
    focus(id: string, raw = false) {
      view.beatTargets = [id];
      const request = raw ? [rects[id]] : view.resolveFocusRects([id], board, view.layout);
      view.focusRects([id], request, board);
      return { scale: view.scale, widgets: view.getFramedStageVisuals(), count: request.length };
    },
  };
}

test("a later Step frames its widget at .90 even when a solo equation reads at 1.10 and history gets cut", () => {
  const h = widgetCameraHarness();
  assert.deepEqual(h.focus("proof"), { scale: .9, widgets: ["first"], count: 2 });
  assert.deepEqual(h.focus("next"), { scale: .9, widgets: ["second"], count: 2 });
  assert.deepEqual(h.focus("far"), { scale: 1.1, widgets: [], count: 1 });
});

test("a 360px viewport fits a whole natural-size widget even at the desktop host setting", () => {
  for (const floor of [.18, .55, .9]) {
    const h = widgetCameraHarness(false, floor, 360);
    const framed = h.boardFocus("first");
    assert.deepEqual(framed.widgets, ["first"]);
    assert.ok(framed.scale >= .55);
    assert.ok(h.whole("first"));
  }
});

test("portrait board.focus keeps the widget ahead of its reflection without Beat targets", () => {
  const h = widgetCameraHarness(false, .9, 360);
  h.addReflection("first");
  const framed = h.focusOperation("first");
  assert.ok(framed.scale >= .55 && framed.scale < .72);
  assert.ok(h.whole("first"));
  assert.deepEqual(framed.widgets, ["first"]);
});

test("portrait board.focus keeps the safe widget frame if panning toward a reflection would cover the replay corner", () => {
  const overlay = { x: 245, y: 200, width: 80, height: 45 };
  const h = widgetCameraHarness(false, .9, 360);
  h.occlude(overlay);
  h.addReflection("first");
  const framed = h.focusOperation("first");
  assert.ok(h.whole("first"));
  assert.ok(h.screenTop("first") >= overlay.y + overlay.height);
  assert.deepEqual(framed.widgets, ["first"]);
});

test("spotlight checks the current proof and widget after a compensated passive relayout", () => {
  const h = widgetCameraHarness();
  assert.deepEqual(h.boardFocus("proof").widgets, ["first"]);
  const moved = h.translateLayout(1500, 900);
  assert.ok(h.whole("first") && h.whole("proof"));
  assert.deepEqual(h.framed().widgets, ["first"]);
  moved.proof = { ...moved.proof!, x: 4000 };
  assert.ok(h.whole("first") && !h.whole("proof"));
  assert.deepEqual(h.framed().widgets, []);
});

test("deferred widget focus follows the new layout after a gesture", () => {
  const h = widgetCameraHarness(false, .9, 360);
  h.gesture(true);
  assert.equal(h.boardFocus("first").scale, 1);
  h.rects.first = { ...h.rects.first!, x: 900, y: 1300 };
  const framed = h.gesture(false);
  assert.ok(framed.scale >= .55 && framed.scale < .72);
  assert.ok(h.whole("first"));
  assert.deepEqual(framed.widgets, ["first"]);
});

test("a 320px viewport keeps the device floor even when the widget exceeds the safe width", () => {
  for (const floor of [.18, .55, .9]) {
    const h = widgetCameraHarness(false, floor, 320);
    const framed = h.boardFocus("first");
    assert.ok(framed.scale >= .55);
    assert.ok(!h.whole("first"));
    assert.deepEqual(framed.widgets, []);
  }
});

function stackedVisuals(firstKind: string, peerKind: string) {
  const h = widgetCameraHarness(true, .9, 960, 900);
  h.board.nodes.first!.kind = firstKind;
  h.board.nodes.peer!.kind = peerKind;
  h.rects.first = { x: 20, y: 20, width: 520, height: 430 };
  h.rects.peer = { x: 20, y: 466, width: 520, height: 430 };
  return h;
}

test("board.focus fits two stacked widgets in the 688px teaching area at the stage floor", () => {
  const h = stackedVisuals("sandbox_widget", "sandbox_widget");
  const framed = h.boardFocus("first", "peer");
  assert.ok(framed.scale >= .72 && framed.scale < .9);
  assert.ok(h.whole("first") && h.whole("peer"));
  assert.deepEqual(framed.widgets, ["first", "peer"]);
});

test("board.focus can fit a widget with a different visual at the stage floor", () => {
  const h = stackedVisuals("plot", "sandbox_widget");
  const framed = h.boardFocus("first", "peer");
  assert.ok(framed.scale >= .72 && framed.scale < .9);
  assert.ok(h.whole("first") && h.whole("peer"));
});

test("board.focus still fits both stacked widgets after dropping a distant earlier target", () => {
  const h = stackedVisuals("sandbox_widget", "sandbox_widget");
  const framed = h.boardFocus("history", "first", "peer");
  assert.ok(framed.scale >= .72 && framed.scale < .9);
  assert.ok(!h.whole("history") && h.whole("first") && h.whole("peer"));
  assert.deepEqual(framed.widgets, ["first", "peer"]);
});

test("board.focus on two stacked ordinary visuals retains the .90 host floor", () => {
  const h = stackedVisuals("plot", "diagram");
  assert.ok(h.boardFocus("first", "peer").scale >= .9);
});

test("board.focus keeps the latest full-size widget with its equation when both widgets cannot fit", () => {
  for (const raw of [false, true]) {
    const h = widgetCameraHarness(true);
    h.rects.first = { x: 20, y: 20, width: 520, height: 430 };
    h.rects.peer = { x: 20, y: 466, width: 520, height: 430 };
    h.rects.proof = { x: 568, y: 650, width: 570, height: 80 };
    const framed = raw ? h.focus("proof", true) : h.boardFocus("proof");
    assert.deepEqual(framed.widgets, ["peer"]);
    assert.ok(framed.scale >= .72);
    assert.ok(h.whole("peer") && h.whole("proof") && !h.whole("first"));
  }
});

test("board.focus tries an earlier widget at the stage floor if the latest is out of reach", () => {
  const h = widgetCameraHarness(true);
  h.rects.first = { x: 20, y: 20, width: 520, height: 430 };
  h.rects.peer = { x: 20, y: 1600, width: 520, height: 430 };
  const framed = h.boardFocus("formula");
  assert.deepEqual(framed.widgets, ["first"]);
  assert.ok(framed.scale >= .72 && framed.scale < .9);
  assert.ok(h.whole("first") && h.whole("formula"));
});

test("board.focus follows a lead-in equation placed under the preceding stage's widget", () => {
  const h = widgetCameraHarness();
  const { first, proof, second } = h.board.nodes;
  h.board.nodes = { first: first!, proof: proof!, second: second! };
  const layout = computeBoardLayout(h.board, { proof: { width: 300, height: 72 } }, { regions: { r: {
    x: 20, y: 20, flow: "teaching", composition: { width: 1280, height: 800, mode: "progressive" },
    nodeSections: { first: "one", proof: "two", second: "two" }, relations: { proof: ["first"] },
  } } });
  assert.equal(layout.nodes.proof!.x, layout.nodes.first!.x);
  assert.ok(layout.nodes.proof!.y < layout.nodes.second!.y);
  const { stageOfNode, stageVisuals } = layout.teachingStages!;
  assert.deepEqual(stageVisuals[stageOfNode.proof!], ["first"]);
  assert.deepEqual(stageVisuals[stageOfNode.second!], ["second"]);
  h.useLayout(layout);
  assert.deepEqual(h.boardFocus("proof").widgets, ["first"]);
});

test("a closer picture from the next stage cannot crowd the widget out of a formula focus", () => {
  for (const kind of ["geometry", "plot", "image"]) {
    const h = widgetCameraHarness();
    h.board.nodes.second!.kind = kind;
    h.rects.second = { x: 568, y: 792, width: 340, height: 230 };
    assert.deepEqual(h.boardFocus("formula").widgets, ["first"], kind);
  }
});

test("an ordinary picture inside an elastic widget frame restores the host scale floor", () => {
  const h = widgetCameraHarness();
  const elastic = h.boardFocus("formula");
  assert.ok(elastic.scale > .8 && elastic.scale < .81);
  // A replacement picture centred in the old scene is already whole at
  // that scale and within the usual 18% camera-hold tolerance.
  h.board.nodes.second!.kind = "plot";
  h.rects.second = { x: 87, y: 170, width: 1000, height: 400 };
  assert.deepEqual(h.boardFocus("second"), { scale: .9, widgets: [] });
});

test("the stage fallback keeps both comparison widgets when the Step itself names neither", () => {
  const h = widgetCameraHarness(true);
  const pair = h.focus("proof", true);
  assert.ok(pair.scale >= .9);
  assert.deepEqual(pair.widgets, ["first", "peer"]);
  assert.deepEqual(h.focus("next", true), { scale: .9, widgets: ["second"], count: 1 });
});

test("a Beat linking back to a previous row still frames the new equation with its own widget on write", () => {
  assert.deepEqual(widgetCameraHarness().writeWithComparison("next", "proof"), ["second"]);
});

test("a 700px widget and formula scene fits the 588px desktop teaching area below .90", () => {
  for (const raw of [false, true]) {
    const framed = widgetCameraHarness().focus("formula", raw);
    assert.equal(framed.count, raw ? 1 : 2, "the support resolver and Step fallback both admit the widget");
    assert.deepEqual(framed.widgets, ["first"]);
    assert.ok(framed.scale >= .75 && framed.scale <= .85, String(framed.scale));
  }
});

test("board.focus on a formula and a closing note reports the whole owning widget for the spotlight", () => {
  const h = widgetCameraHarness();
  h.focus("next");
  for (const id of ["formula", "conclusion"]) {
    const result = h.boardFocus(id);
    assert.deepEqual(result.widgets, ["first"]);
    assert.ok(result.scale >= .72 && result.scale < .9);
  }
});

test("a join below .72 is refused on desktop but can still use the .55 device floor", () => {
  assert.deepEqual(widgetCameraHarness().focus("overflow"), { count: 1, widgets: [], scale: 1.1 });
  const small = widgetCameraHarness(false, .55).focus("overflow");
  assert.deepEqual(small.widgets, ["first"]);
  assert.ok(small.scale >= .55 && small.scale < .72);
});

test("an ordinary Step card and formula spanning the same 700px retain the .90 desktop floor", () => {
  const rects = {
    card: { x: 20, y: 20, width: 520, height: 430 },
    math: { x: 568, y: 648, width: 586, height: 72 },
  };
  const h = harness({ rects, screen: [1280, 800], ...learnDesktop, beat: ["math"], step: ["card"] });
  const camera = h.play(write("math"));
  assert.ok(camera.scale >= .9 && h.whole("math") && !h.whole("card"));
});
