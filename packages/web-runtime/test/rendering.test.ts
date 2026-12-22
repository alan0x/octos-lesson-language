import test from "node:test";
import assert from "node:assert/strict";
import { boundaryPoint, computeConnectionRoute, connectionLabelWidth, routePath, stackConnectionLabel } from "../src/connection-layout.js";
import { angleControlValue, cameraFocusTargets, cardHeading, connectionDisplayLabel, diagramConnectionGeometry, diagramLayout, emphasisClassName, fitMathScale, focusTargetsInRegion, geometryArcPath, geometryViewport, inlineMathSegments, isPlainTextMathContent, mathCardWidth, mathDisplayLines, mathSource, supportingVisualFocusTargets, variableAnimationFocusTargets, wrapDiagramLabel } from "../src/board-view.js";
import { inlineMathSpans } from "../../core/src/index.js";
import { normalizeScene3dView, projectScene3dPoint, roundSolidFacets, scene3dSectionIntersections } from "../src/scene3d.js";
import { boardToViewportPoint, HOLD_CENTER_SHARE_NEW, holdsTeachingFrame, planFocusCamera, planRevealCamera, TeachingCameraAuthority, viewportToBoardPoint } from "../src/camera.js";
import {
  boardInputTargetsInteractiveUi,
  boardWheelTargetsInteractiveUi,
} from "../src/input-routing.js";
import { describeBoardTarget } from "../src/board-targets.js";
import { measureSemanticNode } from "../src/layout.js";
import { solidFaceKeys } from "../../core/src/solid-face-targets.js";

test("every solid exposes the same face keys through its mesh and its lesson targets", () => {
  const kinds = ["box", "prism", "pyramid", "cylinder", "cone", "frustum", "sphere", "hemisphere", "ellipsoid", "torus", "tetrahedron", "octahedron", "dodecahedron", "icosahedron"];
  const common = { center: { x: 0, y: 0, z: 0 }, size: { x: 4, y: 3, z: 2 }, radius: 2, top_radius: 1, height: 4, sides: 5, tube: .5, radii: { x: 2, y: 1, z: 1 } };
  const objects = [...kinds.map((kind) => ({ ...common, kind })),
    { ...common, kind: "pyramid", top_scale: .4 },
    { ...common, kind: "prism", base: [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 0, y: 4 }] },
  ];
  for (const object of objects) {
    const foldable = ["box", "prism", "pyramid", "cylinder", "cone"].includes(object.kind);
    for (const unfold of foldable ? [0, .5, 1] : [0]) {
      const groups = new Set(roundSolidFacets({ ...object, unfold }).map((facet) => facet.surface));
      assert.deepEqual(groups, new Set(solidFaceKeys(object)), `${object.kind} at unfold=${unfold}`);
    }
  }
});

test("solid faces and their parent remain distinct board targets", () => {
  const object = { id: "lesson:node:can:fragment:solid", kind: "cylinder", face_targets: true, label: "Can" };
  const node = { kind: "scene3d", content: { objects: [object] } };
  assert.equal(describeBoardTarget(node, object.id).kind, "scene3d-object");
  assert.deepEqual(describeBoardTarget(node, `${object.id}-top-face`), {
    kind: "scene3d-face", label: "Can top", value: { object_id: object.id, surface: "top" },
  });
});

test("geometry polygons are addressable teaching targets", () => {
  assert.deepEqual(describeBoardTarget({
    kind: "geometry",
    content: {
      polygons: [{
        id: "geometry-1:fragment:piece-1",
        points: ["point-1", "point-2", "point-3"],
        label: "三角形 1",
      }],
    },
  }, "geometry-1:fragment:piece-1"), {
    kind: "geometry-polygon",
    label: "三角形 1",
    value: { points: ["point-1", "point-2", "point-3"] },
  });
});

function assertOrthogonal(points: Array<{ x: number; y: number }>): void {
  for (let index = 1; index < points.length; index += 1) {
    const prior = points[index - 1]!;
    const point = points[index]!;
    assert.ok(
      prior.x === point.x || prior.y === point.y,
      `segment ${index - 1} must be horizontal or vertical`,
    );
  }
}

test("world-coordinate controls keep pointer and wheel input away from board navigation", () => {
  const markedCard = {
    tagName: "DIV",
    getAttribute: (name: string) => name === "data-oll-ink-input" ? "ignore" : null,
  };
  const slider = {
    tagName: "INPUT",
    getAttribute: () => null,
  };
  const boardSpace = {
    tagName: "DIV",
    getAttribute: () => null,
  };

  assert.equal(boardInputTargetsInteractiveUi([slider, markedCard]), true);
  assert.equal(boardInputTargetsInteractiveUi([markedCard]), true);
  assert.equal(boardInputTargetsInteractiveUi([boardSpace]), false);
  assert.equal(boardWheelTargetsInteractiveUi([markedCard]), false);
  assert.equal(boardWheelTargetsInteractiveUi([slider, markedCard]), true);
  const wheelPassHost = {
    tagName: "DIV",
    getAttribute: (name: string) => name === "data-oll-board-wheel" ? "pass" : null,
  };
  assert.equal(boardWheelTargetsInteractiveUi([slider, wheelPassHost]), false);
});

test("public camera coordinates round-trip between board and viewport space", () => {
  const camera = { panX: -120, panY: 48, scale: .625 };
  const boardPoint = { x: 832, y: 416 };
  const viewportPoint = boardToViewportPoint(boardPoint, camera);
  assert.deepEqual(viewportPoint, { x: 400, y: 308 });
  assert.deepEqual(viewportToBoardPoint(viewportPoint, camera), boardPoint);
  assert.throws(
    () => viewportToBoardPoint(viewportPoint, { ...camera, scale: 0 }),
    /positive finite/,
  );
});

test("learner camera control persists until a new teaching camera request is applied", () => {
  const authority = new TeachingCameraAuthority();

  assert.equal(authority.observeRender("board-1", "operation-1"), true);
  assert.equal(authority.layoutReframeAllowed, true);

  authority.beginManualNavigation();
  assert.equal(authority.layoutReframeAllowed, false);
  assert.equal(
    authority.observeRender("board-1", "operation-1"),
    false,
    "re-rendering the same operation must not become a new teaching camera request",
  );
  assert.equal(
    authority.layoutReframeAllowed,
    false,
    "elapsed time and layout observation must not revoke learner camera control",
  );

  assert.equal(authority.observeRender("board-1", "operation-2"), true);
  assert.equal(authority.layoutReframeAllowed, false);
  authority.resumeTeachingCamera();
  assert.equal(authority.layoutReframeAllowed, true);
});

test("host camera focus survives layout refresh until a new teaching request", () => {
  const authority = new TeachingCameraAuthority();

  assert.equal(authority.observeRender("board-1", "operation-1"), true);
  authority.holdHostCamera();
  assert.equal(
    authority.layoutReframeAllowed,
    false,
    "host focus must not be overwritten by viewport inset or layout refreshes",
  );

  assert.equal(authority.observeRender("board-1", "operation-1"), false);
  assert.equal(authority.layoutReframeAllowed, false);

  assert.equal(authority.observeRender("board-1", "operation-2"), true);
  authority.resumeTeachingCamera();
  assert.equal(
    authority.layoutReframeAllowed,
    true,
    "a new teaching operation may deliberately take camera control",
  );
});

test("exclusive host camera survives later operations until explicitly released", () => {
  const authority = new TeachingCameraAuthority();

  assert.equal(authority.observeRender("board-1", "operation-1"), true);
  authority.holdHostCamera(true);
  assert.equal(authority.layoutReframeAllowed, false);

  assert.equal(authority.observeRender("board-1", "operation-2"), true);
  assert.equal(
    authority.resumeTeachingCamera(),
    false,
    "a later operation must not steal an exclusive host camera",
  );
  assert.equal(authority.layoutReframeAllowed, false);

  authority.releaseHostCamera();
  assert.equal(authority.layoutReframeAllowed, true);
  assert.equal(
    authority.resumeTeachingCamera(),
    true,
    "teaching focus may resume after the host explicitly releases the camera",
  );
});

test("course framing fills the safe viewport instead of reserving teaching context", () => {
  const current = { panX: 0, panY: 0, scale: 1 };
  const viewport = { width: 1710, height: 927 };
  const insets = { top: 92, right: 28, bottom: 190, left: 28 };
  const course = { x: 1174.2, y: 120, width: 1219.2, height: 1222 };

  const teaching = planFocusCamera([course], current, viewport, "detail", insets);
  const completedCourse = planFocusCamera([course], current, viewport, "course", insets);

  assert.ok(completedCourse.scale > teaching.scale * 1.25);
  assert.ok(viewport.width / completedCourse.scale < 4_200);
  assert.ok(viewport.height / completedCourse.scale < 2_300);
});

test("course framing no longer exposes an entire three-course row", () => {
  const viewport = { width: 1710, height: 927 };
  const currentCourse = { x: 3234.8, y: 90, width: 1219.2, height: 1222 };
  const oldestCourse = { x: 100, y: 90, width: 1500, height: 1115 };
  const camera = planFocusCamera(
    [currentCourse],
    { panX: 0, panY: 0, scale: 1 },
    viewport,
    "course",
    { top: 92, right: 28, bottom: 190, left: 28 },
  );
  const visibleLeft = -camera.panX / camera.scale;
  const visibleRight = visibleLeft + viewport.width / camera.scale;

  assert.ok(visibleLeft > oldestCourse.x + oldestCourse.width);
  assert.ok(visibleLeft < currentCourse.x);
  assert.ok(visibleRight > currentCourse.x + currentCourse.width);
});

test("math content resolves LaTeX from canonical forms and strips display delimiters", () => {
  assert.equal(mathSource({ expression: "$$x^2+6x+5$$" }), "x^2+6x+5");
  assert.equal(mathSource({ statement: "\\[\\triangle ABD\\cong\\triangle ACD\\]" }), "\\triangle ABD\\cong\\triangle ACD");
  assert.equal(mathSource({ fragments: [{ latex: "x^2" }, { latex: "6x" }] }), "x^2 6x");
});

test("text-only math content is identified for readable prose fallback", () => {
  assert.equal(isPlainTextMathContent({ text: "核心推导：\n(-1) × (-1) = 1" }), true);
  assert.equal(isPlainTextMathContent({ text: "说明", latex: "(-1)\\times(-1)=1" }), false);
  assert.equal(isPlainTextMathContent({ fragments: [{ latex: "x=1" }] }), false);
});

test("ordinary text separates explicit inline LaTeX without treating unmatched dollars as math", () => {
  assert.deepEqual(
    inlineMathSegments("若式子 $\\sqrt{x-1}$ 有意义，则 \\(x \\ge 1\\)，费用为 $5"),
    [
      { kind: "text", value: "若式子 " },
      { kind: "math", value: "\\sqrt{x-1}" },
      { kind: "text", value: " 有意义，则 " },
      { kind: "math", value: "x \\ge 1" },
      { kind: "text", value: "，费用为 $5" },
    ],
  );
  // Each segment's place in the text, delimiters included (decision 0045 §1): adjacent formulas keep their own.
  const spanned = "\\(x+1\\)\\(x-1\\) and $\\frac{1$";
  assert.deepEqual(inlineMathSpans(spanned).map((span) => [span.kind, spanned.slice(span.start, span.end)]), [
    ["math", "\\(x+1\\)"], ["math", "\\(x-1\\)"], ["text", " and "], ["math", "$\\frac{1$"],
  ]);
  assert.deepEqual(inlineMathSpans(""), [{ kind: "text", value: "", start: 0, end: 0 }]);
  assert.deepEqual(inlineMathSegments("普通文字不含公式"), [
    { kind: "text", value: "普通文字不含公式" },
  ]);
  assert.deepEqual(inlineMathSegments("结论是 $$x=1$$。"), [
    { kind: "text", value: "结论是 " },
    { kind: "math", value: "x=1" },
    { kind: "text", value: "。" },
  ]);
});

test("long implication chains become readable display lines", () => {
  assert.deepEqual(
    mathDisplayLines("[(x+3)+x]\\times2=30 => (2x+3)\\times2=30 => 2x+3=15"),
    [
      "[(x+3)+x]\\times2=30",
      "\\Rightarrow (2x+3)\\times2=30",
      "\\Rightarrow 2x+3=15",
    ],
  );
  assert.deepEqual(mathDisplayLines("x+1=2"), ["x+1=2"]);
});

test("an arrow inside an environment, braces or \\left … \\right stays in its part (the figure's paid run 2, FIG-07)", () => {
  // The model's aligned proof: each line begins with \implies inside the environment. Cut there, each piece was left
  // unclosed and drawn in red.
  const proof = "\\begin{aligned} &AC = BC, \\, AD = BD, \\, CD = CD \\\\ &\\implies \\Delta ACD \\cong \\Delta BCD (SSS) \\\\ &\\implies CD \\perp AB \\text{ 且 } CD \\text{ 平分 } AB \\end{aligned}";
  assert.deepEqual(mathDisplayLines(proof), [proof]);
  const braced = "\\text{if } \\left( a \\Rightarrow b \\right) \\text{ and } {p \\implies q} \\text{ hold, the two statements agree}";
  assert.deepEqual(mathDisplayLines(braced), [braced]);
  // Arrows at the top level are still cut, around an environment that holds its own.
  assert.deepEqual(
    mathDisplayLines("\\begin{cases} x+y=5 \\\\ x-y=1 \\end{cases} \\implies 2x=6 \\implies x=3, \\; y=2 \\text{ for the system}"),
    ["\\begin{cases} x+y=5 \\\\ x-y=1 \\end{cases}", "\\Rightarrow 2x=6", "\\Rightarrow x=3, \\; y=2 \\text{ for the system}"],
  );
  // A command that only begins like an arrow is not one.
  assert.deepEqual(mathDisplayLines("a \\Rightarrowtail b, with a longer explanation after it to pass the length"), ["a \\Rightarrowtail b, with a longer explanation after it to pass the length"]);
  // Review of #140: <=> is an equivalence, not an implication arrow with a stray <.
  const equivalence = "x^2 = 4 <=> x = 2 \\text{ or } x = -2 \\text{ for every real number x here}";
  assert.deepEqual(mathDisplayLines(equivalence), [equivalence]);
  // Codex review of #140: an arrow in a command's optional argument stays in it; an interval's bracket is plain text.
  const labelled = "a \\xrightarrow[p \\implies q]{a+b+c+d+e+f+g+h+i+j+k+l+m+n} b \\text{ for the labelled arrow here}";
  assert.deepEqual(mathDisplayLines(labelled), [labelled]);
  const spaced = "a \\xrightarrow [p \\implies q]{a+b+c+d+e+f+g+h+i+j+k+l+m+n} b \\text{ for the labelled arrow here}";
  assert.deepEqual(mathDisplayLines(spaced), [spaced]);
  assert.deepEqual(mathDisplayLines("x\\in[0, 1) \\implies x^2 \\in[0, 1) \\text{ since squaring keeps the order there}"),
    ["x\\in[0, 1)", "\\Rightarrow x^2 \\in[0, 1) \\text{ since squaring keeps the order there}"]);
  assert.deepEqual(mathDisplayLines("x \\in [0, 1) \\implies x^2 \\in [0, 1) \\text{ since squaring keeps the order there}"),
    ["x \\in [0, 1)", "\\Rightarrow x^2 \\in [0, 1) \\text{ since squaring keeps the order there}"]);
});

test("single-line math scales down to the available card width", () => {
  assert.equal(fitMathScale(800, 600), 0.75);
  assert.equal(fitMathScale(400, 600), 1);
  assert.equal(fitMathScale(0, 600), 1);
});

test("math cards use rendered KaTeX width plus their horizontal insets", () => {
  assert.equal(mathCardWidth(304.2, 38), 343);
  assert.equal(mathCardWidth(900, 38), 680);
  assert.equal(mathCardWidth(120, 38), 158);
  assert.equal(mathCardWidth(0, 38), undefined);
  assert.equal(mathCardWidth(120, -1), undefined);
});

test("model-authored emphasis prose degrades to a safe focus class", () => {
  assert.equal(emphasisClassName("supporting"), "emphasis-supporting");
  assert.equal(emphasisClassName("  WARNING  "), "emphasis-warning");
  assert.equal(emphasisClassName("结论：(-3) × (-2) = 6"), "emphasis-focus");
  assert.equal(emphasisClassName(undefined), undefined);
});

test("an emphasis of none ends the earlier emphasis", () => {
  assert.equal(emphasisClassName("none"), undefined);
  assert.equal(emphasisClassName(" None "), undefined);
});

test("beat boundaries preserve the latest visible teaching target", () => {
  const boundary = {
    operation_id: "lesson:beat:end",
    type: "beat.end",
    lesson_id: "lesson",
    event_index: 3,
  } as const;
  assert.deepEqual(cameraFocusTargets(boundary, ["old-lesson"], ["current-problem"]), [
    "current-problem",
  ]);
  assert.deepEqual(cameraFocusTargets(boundary, ["old-lesson"], []), ["old-lesson"]);
});

test("a declared board focus action takes priority over automatic attention", () => {
  const focus = {
    operation_id: "lesson:focus",
    type: "action.apply",
    lesson_id: "lesson",
    event_index: 3,
    action: {
      action_id: "focus-action",
      op: "board.focus",
      focus: { targets: ["declared-target"], intent: "show-target" },
    },
  } as const;
  assert.deepEqual(
    cameraFocusTargets(focus as any, ["old"], ["attention"]),
    ["declared-target"],
  );
});

test("automatic camera targets cannot leak from another course region", () => {
  const board = {
    nodes: {
      old: { id: "old", region_id: "course-old" },
      current: { id: "current", region_id: "course-current" },
    },
    groups: {},
    connections: {},
  } as any;
  assert.deepEqual(focusTargetsInRegion(board, ["old", "current"], "course-current"), ["current"]);
  assert.deepEqual(focusTargetsInRegion(board, ["old"], "course-current"), []);
});

test("variable animation focuses every node driven by the shared variable", () => {
  const board = {
    nodes: {
      circle: { id: "circle", content: { bindings: [{ expression: "cos(theta)" }] } },
      plot: { id: "plot", content: { bindings: [{ expression: "sin(theta)" }] } },
      note: { id: "note", content: { text: "theta is mentioned but not bound" } },
    },
  } as any;
  assert.deepEqual(variableAnimationFocusTargets(board, "theta"), ["circle", "plot"]);
});

test("supporting formula focus keeps the nearest visual in the same lesson region", () => {
  const board = {
    nodes: {
      scene: { id: "scene", kind: "scene3d", region_id: "topic" },
      section: { id: "section", kind: "geometry", region_id: "topic" },
      formula: { id: "formula", kind: "math", region_id: "topic" },
      prior: { id: "prior", kind: "plot", region_id: "prior-topic" },
    },
    connections: {},
  } as any;
  const layout = {
    nodes: {
      scene: { x: 100, y: 100, width: 460, height: 360 },
      section: { x: 620, y: 100, width: 380, height: 300 },
      formula: { x: 120, y: 510, width: 280, height: 96 },
      prior: { x: 120, y: 650, width: 340, height: 230 },
    },
    groups: {},
    attachments: {},
    bounds: { x: 0, y: 0, width: 1200, height: 900 },
  };
  assert.deepEqual(supportingVisualFocusTargets(["formula"], board, layout), ["scene"]);
});

test("focused visual keeps directly connected visual context", () => {
  const board = {
    nodes: {
      circle: { id: "circle", kind: "geometry", region_id: "topic" },
      sine: { id: "sine", kind: "plot", region_id: "topic" },
      oldPlot: { id: "oldPlot", kind: "plot", region_id: "old-topic" },
    },
    connections: {
      mapping: {
        id: "mapping",
        from: { node_id: "circle" },
        to: { node_id: "sine" },
      },
    },
  } as any;
  const layout = {
    nodes: {
      circle: { x: 100, y: 100, width: 380, height: 300 },
      sine: { x: 534, y: 135, width: 340, height: 230 },
      oldPlot: { x: 100, y: 500, width: 340, height: 230 },
    },
    groups: {},
    attachments: {},
    bounds: { x: 0, y: 0, width: 1000, height: 800 },
  };
  assert.deepEqual(supportingVisualFocusTargets(["circle"], board, layout), ["sine"]);
});

test("connections attach to card boundaries instead of running through card centers", () => {
  const from = { x: 40, y: 80, width: 260, height: 180 };
  const to = { x: 350, y: 80, width: 420, height: 220 };
  const edge = boundaryPoint(from, { x: 560, y: 190 });
  assert.equal(edge.x, 300);
  assert.ok(edge.y > from.y && edge.y < from.y + from.height);
  const route = computeConnectionRoute(from, to, "去掉无关视觉信息");
  assert.equal(route.start.x, 300);
  assert.equal(route.end.x, 350);
  assertOrthogonal(route.points);
  assert.doesNotMatch(routePath(route), / C /);
  assert.match(routePath(route), / Q /, "orthogonal corners should use a small radius");
});

test("overlapping group connections route above both group boundaries", () => {
  const from = { x: 100, y: 120, width: 760, height: 520 };
  const to = { x: 680, y: 130, width: 720, height: 640 };
  const route = computeConnectionRoute(from, to, "从直观到证明");
  assert.deepEqual(route.start, { x: 480, y: 120 });
  assert.deepEqual(route.end, { x: 1040, y: 130 });
  assert.ok(route.points[1]!.y < from.y);
  assert.ok(route.points.at(-2)!.y < to.y);
  assertOrthogonal(route.points);
});

test("diagram fragment connections keep their endpoints inside the diagram", () => {
  const pointA = { x: 186, y: 104, width: 8, height: 8 };
  const pointD = { x: 186, y: 238, width: 8, height: 8 };
  const route = computeConnectionRoute(pointA, pointD, "辅助线 AD", true);
  assert.deepEqual(route.start, { x: 190, y: 108 });
  assert.deepEqual(route.end, { x: 190, y: 242 });
});

test("connection labels stack instead of covering one another", () => {
  const from = { x: 40, y: 80, width: 100, height: 120 };
  const to = { x: 500, y: 80, width: 100, height: 120 };
  const occupied: Array<{ x: number; y: number; width: number; height: number }> = [];
  const first = stackConnectionLabel(computeConnectionRoute(from, to, "对应角相等"), occupied);
  const second = stackConnectionLabel(computeConnectionRoute(from, to, "对应角相等且构成平角"), occupied);
  assert.notDeepEqual(
    { x: second.label.x, y: second.label.y },
    { x: first.label.x, y: first.label.y },
  );
  assert.equal(routePath(first), routePath(second), "label avoidance must not bend or move the connector");
  assert.equal(first.label.hidden, undefined);
  assert.equal(second.label.hidden, undefined);
});

test("a connection's label leaves room round its text, however long, and still fits between two cards", () => {
  // Chinese is 1 em at 11 px; Latin about two thirds.
  assert.equal(connectionLabelWidth("两边同时除以二") - 7 * 11, 32);
  assert.equal(connectionLabelWidth("把左边的每一项都移到等号右边并且同时改变符号") - 22 * 11, 32);
  assert.ok(connectionLabelWidth("divide both sides by two") >= 24 * 11 * 0.5 + 32);
  const from = { x: 120, y: 100, width: 400, height: 130 }, to = { x: 120, y: 284, width: 400, height: 130 };
  const route = stackConnectionLabel(computeConnectionRoute(from, to, "推导出"), [from, to], [from, to]);
  assert.equal(route.label.height, 28);
  assert.ok(!route.label.hidden && route.label.y - 14 > from.y + from.height && route.label.y + 14 < to.y);
});

test("vertical card connections stay between their endpoints instead of detouring to a far edge", () => {
  const from = { x: 120, y: 280, width: 680, height: 136 };
  const to = { x: 120, y: 470, width: 286, height: 130 };
  const route = computeConnectionRoute(from, to, "");
  assertOrthogonal(route.points);
  assert.ok(Math.max(...route.points.map((point) => point.x)) <= from.x + from.width);
  assert.ok(Math.min(...route.points.map((point) => point.y)) >= from.y + from.height);
  assert.ok(Math.max(...route.points.map((point) => point.y)) <= to.y);
});

test("connection routing avoids nearby cards without considering distant topics", () => {
  const from = { x: 0, y: 0, width: 100, height: 100 };
  const to = { x: 400, y: 0, width: 100, height: 100 };
  const blocker = { x: 220, y: 35, width: 60, height: 100 };
  const distantTopic = { x: 10_000, y: 10_000, width: 600, height: 400 };
  const route = computeConnectionRoute(from, to, "", false, [blocker, distantTopic]);
  assertOrthogonal(route.points);
  assert.ok(Math.min(...route.points.map((point) => point.y)) < from.y);
  assert.ok(Math.max(...route.points.map((point) => point.x)) < 1_000);
});

test("connection labels require explicit learner-facing text", () => {
  assert.equal(connectionDisplayLabel({ relation: "evolves_to" }), "");
  assert.equal(connectionDisplayLabel({ relation: "derives", label: "推导出" }), "推导出");
});

test("diagram-internal connections resolve exact fragment coordinates", () => {
  const content = {
    elements: [
      { id: "point-a", label: "A", semantic_position: "top" },
      { id: "point-d", label: "D", semantic_position: "bottom_center" },
    ],
  };
  const geometry = diagramConnectionGeometry(content, {
    label: "辅助线 AD",
    from: { node_id: "triangle", fragment_id: "point-a" },
    to: { node_id: "triangle", fragment_id: "point-d" },
  });
  assert.ok(geometry);
  assert.deepEqual(geometry.from, { x: 150, y: 24 });
  assert.deepEqual(geometry.to, { x: 150, y: 164 });
  assert.ok(geometry.labelPosition.x > geometry.from.x, "label should sit beside the segment, not on top of it");
});

test("a simple process diagram follows edge order instead of a radial relationship layout", () => {
  const content = {
    elements: [
      { id: "calculate", label: "计算" },
      { id: "observe", label: "观察" },
      { id: "conclude", label: "结论" },
      { id: "verify", label: "验证" },
    ],
    edges: [
      { id: "edge-1", from: "observe", to: "calculate" },
      { id: "edge-2", from: "calculate", to: "verify" },
      { id: "edge-3", from: "verify", to: "conclude" },
    ],
  };
  const first = diagramConnectionGeometry(content, {
    from: { fragment_id: "observe" },
    to: { fragment_id: "calculate" },
  });
  const second = diagramConnectionGeometry(content, {
    from: { fragment_id: "calculate" },
    to: { fragment_id: "verify" },
  });
  const third = diagramConnectionGeometry(content, {
    from: { fragment_id: "verify" },
    to: { fragment_id: "conclude" },
  });
  assert.ok(first && second && third);
  assert.equal(first.from.y, first.to.y);
  assert.equal(second.from.y, second.to.y);
  assert.equal(third.from.y, third.to.y);
  assert.ok(first.from.x < first.to.x);
  assert.ok(second.from.x < second.to.x);
  assert.ok(third.from.x < third.to.x);
});

test("long process labels wrap inside non-overlapping diagram nodes", () => {
  const content = {
    elements: [
      { id: "input", label: "输入两个需要求最大公约数的整数" },
      { id: "divide", label: "计算被除数除以除数得到的余数" },
      { id: "check", label: "判断当前余数是否已经等于零" },
      { id: "finish", label: "输出最后一个非零余数作为答案" },
    ],
    edges: [
      { id: "edge-1", from: "input", to: "divide" },
      { id: "edge-2", from: "divide", to: "check" },
      { id: "edge-3", from: "check", to: "finish" },
    ],
  };
  const layout = diagramLayout(content);
  assert.equal(layout.ordered, true);
  assert.ok(layout.height >= 190);
  assert.ok(wrapDiagramLabel(content.elements[0]!.label, 18).length > 1);
  const nodes = [...layout.points.values()].map((point) => ({
    x: point.x - point.width! / 2,
    y: point.y - point.height! / 2,
    width: point.width!,
    height: point.height!,
  }));
  for (let left = 0; left < nodes.length; left += 1) {
    for (let right = left + 1; right < nodes.length; right += 1) {
      const a = nodes[left]!;
      const b = nodes[right]!;
      assert.equal(
        a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y,
        false,
      );
    }
  }
});

test("geometry viewport preserves equal coordinate scale for circles", () => {
  const viewport = geometryViewport({
    x: { min: -1.25, max: 1.25 },
    y: { min: -1.25, max: 1.25 },
    equal_scale: true,
  });
  assert.ok(viewport.scale > 0);
  assert.equal(viewport.mapX(1) - viewport.mapX(0), viewport.mapY(0) - viewport.mapY(1));
});

test("geometry arc uses the same rendered radius in both SVG dimensions", () => {
  const viewport = geometryViewport({
    x: { min: -1.25, max: 1.25 },
    y: { min: -1.25, max: 1.25 },
    equal_scale: true,
  });
  const path = geometryArcPath(viewport, { x: 0, y: 0 }, .3, 0, Math.PI / 3);
  const radius = .3 * viewport.scale;
  assert.match(path, new RegExp(`A ${radius} ${radius} 0 0 0`));
  assert.ok(path.startsWith(`M ${viewport.mapX(.3)} ${viewport.mapY(0)}`));
});

test("angle controls choose the equivalent angle nearest the current shared value", () => {
  assert.ok(Math.abs(angleControlValue(-Math.PI / 2, 3 * Math.PI / 2, 0, 2 * Math.PI) - 3 * Math.PI / 2) < 1e-12);
  assert.equal(angleControlValue(0, 0, 0, 2 * Math.PI), 0);
  assert.equal(angleControlValue(0, 2 * Math.PI, 0, 2 * Math.PI), 2 * Math.PI);
  assert.ok(Math.abs(angleControlValue(Math.PI / 2, 0, -Math.PI, Math.PI) - Math.PI / 2) < 1e-12);
});

test("angle controls write values using the declared angle unit", () => {
  assert.ok(Math.abs(angleControlValue(Math.PI / 2, 0, 0, 360, "度") - 90) < 1e-12);
  assert.ok(Math.abs(angleControlValue(-Math.PI / 2, 270, 0, 360, "degree") - 270) < 1e-12);
  assert.equal(angleControlValue(0, 360, 0, 360, "°"), 360);
  assert.ok(Math.abs(angleControlValue(Math.PI / 2, 0, 0, 2 * Math.PI, "弧度") - Math.PI / 2) < 1e-12);
});

test("3D projection responds deterministically to orbit and clamps unsafe camera values", () => {
  const front = projectScene3dPoint({ x: 1, y: 0, z: 0 }, { yaw: 0, pitch: 0, zoom: 1 });
  const rotated = projectScene3dPoint({ x: 1, y: 0, z: 0 }, { yaw: Math.PI / 2, pitch: 0, zoom: 1 });
  assert.ok(front.x > rotated.x);
  assert.notEqual(front.depth, rotated.depth);
  assert.deepEqual(
    normalizeScene3dView({ yaw: Number.NaN, pitch: 20, zoom: 100 }),
    { yaw: 0, pitch: Math.PI / 2, zoom: 5 },
  );
});

test("3D box sections render the bounded solid intersection instead of only a reference plane", () => {
  const content = {
    objects: [{
      as: "cube",
      kind: "box",
      center: { x: 0, y: 0, z: 0 },
      size: { x: 2, y: 2, z: 2 },
    }],
  };
  const intersections = scene3dSectionIntersections(content, {
    as: "slice",
    axis: "z",
    value: .25,
    targets: ["cube"],
    display: "plane_and_intersection",
  });
  assert.equal(intersections.length, 1);
  assert.equal(intersections[0]!.solid, true);
  assert.equal(intersections[0]!.closed, true);
  assert.ok(intersections[0]!.points.every((point) => Math.abs(point.z - .25) < 1e-9));
  assert.equal(Math.min(...intersections[0]!.points.map((point) => point.x)), -1);
  assert.equal(Math.max(...intersections[0]!.points.map((point) => point.x)), 1);
  assert.deepEqual(scene3dSectionIntersections(content, {
    axis: "z",
    value: 1.5,
    targets: ["cube"],
    display: "intersection",
  }), []);
});

test("3D function-surface sections change their contour when the shared height changes", () => {
  const content = {
    objects: [{
      as: "paraboloid",
      kind: "surface",
      expression: "x^2+y^2",
      x_range: { min: -2, max: 2 },
      y_range: { min: -2, max: 2 },
      samples: 24,
    }],
  };
  const contour = (value: number) => scene3dSectionIntersections(content, {
    axis: "z",
    value,
    targets: ["paraboloid"],
    display: "plane_and_intersection",
  }, { k: value });
  const low = contour(.25);
  const high = contour(1);
  assert.equal(low.length, 1);
  assert.equal(high.length, 1);
  assert.equal(high[0]!.solid, false);
  assert.equal(high[0]!.closed, true);
  const maxRadius = (points: Array<{ x: number; y: number }>) =>
    Math.max(...points.map((point) => Math.hypot(point.x, point.y)));
  assert.ok(maxRadius(low[0]!.points) < maxRadius(high[0]!.points));
  assert.ok(Math.abs(maxRadius(high[0]!.points) - 1) < .05);
});

test("3D implicit surfaces render three-variable equations and support sections", () => {
  const content = {
    objects: [{
      as: "superellipsoid",
      kind: "implicit_surface",
      expression: "x^4+y^4+z^4-1",
      level: 0,
      x_range: { min: -1.2, max: 1.2 },
      y_range: { min: -1.2, max: 1.2 },
      z_range: { min: -1.2, max: 1.2 },
      samples: 12,
    }],
  };
  const intersections = scene3dSectionIntersections(content, {
    axis: "z",
    value: 0,
    targets: ["superellipsoid"],
    display: "plane_and_intersection",
  });
  assert.ok(intersections.length >= 1);
  assert.ok(intersections.every((path) => path.solid));
  assert.ok(intersections.some((path) => path.closed));
  const points = intersections.flatMap((path) => path.points);
  assert.ok(Math.min(...points.map((point) => point.x)) < -.95);
  assert.ok(Math.max(...points.map((point) => point.x)) > .95);
  assert.ok(Math.min(...points.map((point) => point.y)) < -.95);
  assert.ok(Math.max(...points.map((point) => point.y)) > .95);
});

test("focus keeps an already composed target steady", () => {
  const current = { panX: 40.69411764705876, panY: 156.82352941176467, scale: 1.2158823529411766 };
  assert.strictEqual(
    planFocusCamera(
      [{ x: 120, y: 140, width: 680, height: 120 }],
      current,
      { width: 1200, height: 800 },
      "detail",
    ),
    current,
  );
});

test("focus recenters a merely visible target that is outside the teaching center", () => {
  const current = { panX: 80, panY: 60, scale: 1 };
  const focused = planFocusCamera(
    [{ x: 120, y: 140, width: 240, height: 120 }],
    current,
    { width: 1200, height: 800 },
    "detail",
  );
  assert.notStrictEqual(focused, current);
  assert.equal(focused.panX + 240 * focused.scale, 600);
  assert.equal(focused.panY + 200 * focused.scale, 400);
});

test("detail focus derives its zoom from target size instead of a fixed camera scale", () => {
  const current = { panX: 80, panY: 60, scale: .61 };
  const narrow = planFocusCamera(
    [{ x: 120, y: 140, width: 240, height: 120 }],
    current,
    { width: 1200, height: 800 },
    "detail",
  );
  const wide = planFocusCamera(
    [{ x: 120, y: 140, width: 900, height: 120 }],
    current,
    { width: 1200, height: 800 },
    "detail",
  );
  assert.equal(narrow.scale, 1.3);
  assert.ok(wide.scale > current.scale && wide.scale < narrow.scale);
});

test("focus changes scale when the target is too small or the teaching scene is too large", () => {
  const tiny = planFocusCamera(
    [{ x: 1200, y: 900, width: 500, height: 120 }],
    { panX: 0, panY: 0, scale: .2 },
    { width: 1200, height: 800 },
    "detail",
  );
  assert.equal(tiny.scale, 1.3);

  const large = planFocusCamera(
    [{ x: 100, y: 100, width: 1800, height: 1100 }],
    { panX: 0, panY: 0, scale: .78 },
    { width: 1200, height: 800 },
    "overview",
  );
  assert.ok(large.scale < .78);
});

test("relationship focus composes all declared targets as one attention scene", () => {
  const focused = planFocusCamera(
    [
      { x: 100, y: 120, width: 420, height: 180 },
      { x: 620, y: 120, width: 420, height: 180 },
    ],
    { panX: 0, panY: 0, scale: .35 },
    { width: 1200, height: 800 },
    "relationship",
  );
  assert.ok(focused.scale > .35);
  const sceneCenterX = 570;
  assert.ok(Math.abs(focused.panX + sceneCenterX * focused.scale - 600) < .001,
    "the complete two-card relationship should be centered");
});

test("relationship focus may relax a device readability floor to keep every target visible", () => {
  const focused = planFocusCamera(
    [
      { x: 100, y: 100, width: 520, height: 420 },
      { x: 100, y: 620, width: 520, height: 420 },
    ],
    { panX: 0, panY: 0, scale: .55 },
    { width: 1200, height: 800 },
    "relationship",
    { top: 70, bottom: 170 },
    .55,
  );
  assert.ok(focused.scale < .55);
  const top = focused.panY + 100 * focused.scale;
  const bottom = focused.panY + 1040 * focused.scale;
  assert.ok(top >= 140 - .001);
  assert.ok(bottom <= 560 + .001);
});

test("detail focus preserves a device readability floor", () => {
  const focused = planFocusCamera(
    [{ x: 100, y: 100, width: 520, height: 940 }],
    { panX: 0, panY: 0, scale: .55 },
    { width: 1200, height: 800 },
    "detail",
    { top: 70, bottom: 170 },
    .55,
  );
  assert.equal(focused.scale, .55);
});

test("focus centers teaching content inside the host's unobstructed viewport", () => {
  const focused = planFocusCamera(
    [{ x: 1000, y: 800, width: 420, height: 160 }],
    { panX: 0, panY: 0, scale: .78 },
    { width: 1200, height: 800 },
    "detail",
    { top: 90, right: 260, bottom: 180, left: 20 },
  );
  const targetCenterX = 1_210;
  const targetCenterY = 880;
  const safeCenterX = (20 + 70 + 1200 - 260 - 70) / 2;
  const safeCenterY = (90 + 70 + 800 - 180 - 70) / 2;
  assert.ok(Math.abs(focused.panX + targetCenterX * focused.scale - safeCenterX) < .001);
  assert.ok(Math.abs(focused.panY + targetCenterY * focused.scale - safeCenterY) < .001);
});

test("focus avoids the actual floating UI rectangle instead of reserving an entire edge", () => {
  // Centred in the whole area the wide scene would run under the panel on the
  // right, so the camera uses the clear area left of it (not a whole edge band).
  const scene = { x: 1000, y: 800, width: 900, height: 160 };
  const occlusion = { x: 900, y: 120, width: 260, height: 400 };
  const focused = planFocusCamera([scene], { panX: 0, panY: 0, scale: .78 }, { width: 1200, height: 800 }, "detail",
    { occlusions: [occlusion] });
  const left = focused.panX + scene.x * focused.scale, right = left + scene.width * focused.scale;
  const top = focused.panY + scene.y * focused.scale, bottom = top + scene.height * focused.scale;
  assert.ok(right <= occlusion.x || bottom <= occlusion.y || top >= occlusion.y + occlusion.height, "the scene clears the panel");
  assert.ok(Math.abs((left + right) / 2 - (70 + 830) / 2) < .001, "centred in the clear area left of the panel");
});

test("focus chooses the unobstructed rectangle that best fits the teaching scene", () => {
  const focused = planFocusCamera(
    [
      { x: 3714.85, y: 90, width: 380, height: 300 },
      { x: 4148.85, y: 501, width: 440, height: 135 },
    ],
    { panX: 0, panY: 0, scale: .55 },
    { width: 960, height: 540 },
    "relationship",
    {
      focusMargin: 24,
      occlusions: [
        { x: 6, y: 9, width: 65, height: 30 },
        { x: 74, y: 6, width: 880, height: 36 },
        { x: 8, y: 48, width: 314, height: 35 },
        { x: 220, y: 495, width: 520, height: 37 },
        { x: 658, y: 421, width: 292, height: 65 },
      ],
    },
    .55,
  );

  // The centered candidate trades ~2% of scale for a placement closer to the
  // screen center (364 vs 329); both stay above the readable floor.
  assert.ok(Math.abs(focused.scale - .616704805) < .000_001);
});

test("focus stays centered when a bottom dock and a side column both leave room", () => {
  const scene = [
    { x: 20, y: 20, width: 380, height: 390 },
    { x: 20, y: 452, width: 360, height: 162 },
  ];
  const occlusions = [
    { x: 6, y: 9, width: 65, height: 30 },
    { x: 74, y: 6, width: 1840, height: 36 },
    { x: 8, y: 48, width: 308.640625, height: 35 },
    { x: 1854, y: 970, width: 56, height: 56 },
    { x: 700, y: 1035, width: 520, height: 37 },
  ];
  const focused = planFocusCamera(scene, { panX: 80, panY: 60, scale: .78 }, { width: 1920, height: 1080 }, "relationship",
    { focusMargin: 24, occlusions }, .55);
  const left = focused.panX + 20 * focused.scale, right = focused.panX + 400 * focused.scale;
  const top = focused.panY + 20 * focused.scale, bottom = focused.panY + 614 * focused.scale;
  assert.ok(Math.abs((left + right) / 2 - 960) < .001, "the bottom dock must not push a fully fitting lesson into a side column");
  for (const o of occlusions) {
    assert.ok(right <= o.x || left >= o.x + o.width || bottom <= o.y || top >= o.y + o.height, "the lesson clears every piece of chrome");
  }
});

test("focus ignores a floating control that only sliver-overlaps the usable viewport", () => {
  // A collapsed teacher avatar sits inside the bottom inset and enters the
  // usable viewport by only 2px. Inflating that sliver by the focus margin
  // must not amputate the safe viewport's right edge and shove the lesson
  // into a narrower column.
  const focused = planFocusCamera(
    [
      { x: 20, y: 20, width: 360, height: 332 },
      { x: 20, y: 394, width: 360, height: 162 },
    ],
    { panX: 80, panY: 60, scale: .78 },
    { width: 1400, height: 900 },
    "detail",
    {
      top: 92, right: 28, bottom: 190, left: 28,
      occlusions: [{ x: 1282, y: 708, width: 94, height: 94 }],
    },
  );
  // Sliver ignored: the safe viewport is the full inset box
  // [98..1302]×[162..640] with center (700, 401); scene center is (200, 288).
  assert.ok(Math.abs(focused.panX - (700 - 200 * focused.scale)) < .001);
  assert.ok(Math.abs(focused.panY - (401 - 288 * focused.scale)) < .001);
});

test("focus prefers the centered candidate when a side column fits only marginally better", () => {
  // TV viewport trace (960x540, Android insets): the portrait scene fits the
  // right-of-toolbar column ~11% better than the near-center strip, but the
  // column centers content at x=605 while the strip centers it at x=482 —
  // almost the viewport center. Near-ties must hold the screen center.
  const focused = planFocusCamera(
    [
      { x: 20.6, y: 19.7, width: 360, height: 390.9 },
      { x: 20.6, y: 451, width: 360, height: 161.8 },
    ],
    { panX: 80, panY: 60, scale: .78 },
    { width: 960, height: 540 },
    "detail",
    {
      focusMargin: 24,
      occlusions: [
        { x: 6, y: 9, width: 65, height: 30 },
        { x: 74, y: 6, width: 880, height: 36 },
        { x: 8, y: 48, width: 309, height: 35 },
        { x: 894, y: 430, width: 56, height: 56 },
        { x: 220, y: 495, width: 520, height: 37 },
      ],
    },
    .55,
  );
  // The centered strip [95..870]x[107..471] centers the scene at x=482.5.
  const sceneCenterX = 20.6 + 360 / 2;
  assert.ok(
    Math.abs(focused.panX + sceneCenterX * focused.scale - 482.5) < .5,
    `expected the centered strip to win, got scene center ${
      focused.panX + sceneCenterX * focused.scale
    } (off-center column would give 605.5)`,
  );
});

test("focus still avoids a floating control that meaningfully overlaps the usable viewport", () => {
  // The control sits where the centred scene would be, so the scene moves to
  // the clear column beside it.
  const occlusion = { x: 640, y: 420, width: 94, height: 94 };
  const focused = planFocusCamera(
    [
      { x: 20, y: 20, width: 360, height: 332 },
      { x: 20, y: 394, width: 360, height: 162 },
    ],
    { panX: 80, panY: 60, scale: .78 },
    { width: 1400, height: 900 },
    "detail",
    { top: 92, right: 28, bottom: 190, left: 28, occlusions: [occlusion] },
  );
  const left = focused.panX + 20 * focused.scale, right = focused.panX + 380 * focused.scale;
  const top = focused.panY + 20 * focused.scale, bottom = focused.panY + 556 * focused.scale;
  assert.ok(right <= occlusion.x || left >= occlusion.x + occlusion.width || bottom <= occlusion.y || top >= occlusion.y + occlusion.height,
    "the scene clears the control");
});

test("course framing checks the avatar against the course cards, not the empty corner of their bounds", () => {
  // Meeting display: a wide course whose bounds would reach the avatar only in
  // the empty space under its right-hand note.
  const cards = [
    { x: 0, y: 0, width: 300, height: 120 },
    { x: 340, y: 0, width: 420, height: 420 },
    { x: 800, y: 0, width: 250, height: 200 },
  ];
  const course = { x: 0, y: 0, width: 1050, height: 420 };
  const insets = { top: 83, bottom: 45, focusMargin: 24, occlusions: [{ x: 894, y: 430, width: 56, height: 56 }] };
  const bounded = planFocusCamera([course], { panX: 0, panY: 0, scale: 1 }, { width: 960, height: 540 }, "course", insets, .55, .8);
  const carded = planFocusCamera([course], { panX: 0, panY: 0, scale: 1 }, { width: 960, height: 540 }, "course", insets, .55, .8, cards);
  const offset = (camera: { panX: number; scale: number }) =>
    camera.panX - (960 - (camera.panX + course.width * camera.scale));
  assert.ok(offset(bounded) < -1, "the bounds alone overlap the avatar and are moved aside");
  assert.ok(Math.abs(offset(carded)) < .001, `the cards clear the avatar, so the course stays centred (offset ${offset(carded).toFixed(1)})`);
});

test("a small corner avatar does not shift a centred course overview", () => {
  // Meeting display: the finished course is tall and fits centred without
  // touching the teacher avatar in the bottom-right corner.
  const course = { x: 0, y: 0, width: 1200, height: 1400 };
  const camera = planFocusCamera([course], { panX: 0, panY: 0, scale: 1 }, { width: 960, height: 540 }, "course",
    { top: 83, bottom: 45, focusMargin: 24, occlusions: [{ x: 894, y: 430, width: 56, height: 56 }] });
  const left = camera.panX, right = 960 - (camera.panX + course.width * camera.scale);
  assert.ok(Math.abs(left - right) < .001, `course sits centred (left ${left.toFixed(1)}, right ${right.toFixed(1)})`);
});

test("overview focus keeps small member cards readable inside a larger group", () => {
  const focused = planFocusCamera(
    [
      { x: 100, y: 100, width: 846, height: 330 },
      { x: 134, y: 134, width: 480, height: 260 },
      { x: 668, y: 184, width: 249, height: 130 },
    ],
    { panX: 60, panY: 80, scale: .78 },
    { width: 960, height: 608 },
    "overview",
  );
  assert.ok(focused.scale > .96 && focused.scale < .97);
  assert.ok(249 * focused.scale >= 240);
});

test("reveal pans without changing zoom and stays still for visible nodes", () => {
  const current = { panX: 80, panY: 60, scale: .78 };
  assert.strictEqual(
    planRevealCamera(
      { x: 120, y: 140, width: 420, height: 120 },
      current,
      { width: 1200, height: 800 },
    ),
    current,
  );
  const revealed = planRevealCamera(
    { x: 120, y: 1100, width: 420, height: 120 },
    current,
    { width: 1200, height: 800 },
  );
  assert.equal(revealed.scale, current.scale);
  assert.notEqual(revealed.panY, current.panY);
});


test("course overview ignores readability floors when they would crop course content", () => {
  const rect = {x:0,y:0,width:4000,height:6000};
  const camera=planFocusCamera([rect],{panX:0,panY:0,scale:1},{width:960,height:540},"course",{top:60,bottom:100},.55);
  assert.ok(camera.scale<.18);
  assert.ok(camera.panX>=0 && camera.panY>=60);
  assert.ok(camera.panX+rect.width*camera.scale<=960);
  assert.ok(camera.panY+rect.height*camera.scale<=440);
});

test("a teaching frame is held while its scene is visible, readable and near the centre", () => {
  const viewport = { width: 1600, height: 900 };
  const scene = { x: 0, y: 0, width: 600, height: 400 };
  const planned = planFocusCamera([scene], { panX: 0, panY: 0, scale: .5 }, viewport, "detail", {});
  assert.equal(holdsTeachingFrame([scene], planned, planned, viewport), true);
  const nudged = { ...planned, panX: planned.panX + 40 };
  assert.equal(holdsTeachingFrame([scene], nudged, planned, viewport), true, "a small offset does not re-centre");
  const offCentre = { ...planned, panX: planned.panX + 420 };
  assert.equal(holdsTeachingFrame([scene], offCentre, planned, viewport, {}, HOLD_CENTER_SHARE_NEW), false,
    "new content is centred properly");
  const tooSmall = { ...planned, scale: planned.scale * .6 };
  assert.equal(holdsTeachingFrame([scene], tooSmall, planned, viewport), false, "a much smaller view zooms in");
  assert.equal(holdsTeachingFrame([scene], tooSmall, planned, viewport, {}, Number.POSITIVE_INFINITY, 0), true,
    "inside an already composed frame, zooming in is not required");
  const clipped = { ...planned, panX: planned.panX + 1200 };
  assert.equal(holdsTeachingFrame([scene], clipped, planned, viewport, {}, Number.POSITIVE_INFINITY, 0), false,
    "a scene that is not fully visible always moves the camera");
});

test("the automatic zoom ceiling keeps a single diagram near the reading scale", () => {
  const viewport = { width: 1984, height: 1286 };
  const plot = { x: 0, y: 0, width: 440, height: 400 };
  const insets = { top: 136, bottom: 120, left: 28, right: 28 };
  assert.equal(planFocusCamera([plot], { panX: 0, panY: 0, scale: 1 }, viewport, "detail", insets).scale, 1.3);
  assert.equal(planFocusCamera([plot], { panX: 0, panY: 0, scale: 1 }, viewport, "detail", insets, .18, 1.1).scale, 1.1);
});

test("course framing prefers the centred clear area among near-equal fits", () => {
  // Beside the toolbar the course fits ~10% larger but sits far off-centre;
  // below it the fit is nearly as good and horizontally centred. (A strict
  // best fit picked the side area and pushed the finished course aside.)
  const viewport = { width: 1600, height: 900 };
  const course = { x: 0, y: 0, width: 400, height: 1200 };
  const camera = planFocusCamera([course], { panX: 0, panY: 0, scale: 1 }, viewport, "course",
    { focusMargin: 24, occlusions: [{ x: 8, y: 48, width: 309, height: 35 }] });
  const left = camera.panX;
  const right = viewport.width - (camera.panX + course.width * camera.scale);
  assert.ok(Math.abs(left - right) < 2, `course sits centred (left ${left.toFixed(1)}, right ${right.toFixed(1)})`);
});

test("a cycle of boxes is laid out on a ring, first at the top and clockwise, with arrows", () => {
  const content = {
    title: "水的循环",
    elements: [{ id: "sea", label: "海洋" }, { id: "vapour", label: "水蒸气" }, { id: "cloud", label: "云" }, { id: "rain", label: "下雨" }],
    edges: [
      { id: "e1", from: "sea", to: "vapour" }, { id: "e2", from: "vapour", to: "cloud" },
      { id: "e3", from: "cloud", to: "rain" }, { id: "e4", from: "rain", to: "sea" },
    ],
  };
  const layout = diagramLayout(content);
  assert.equal(layout.directed, true);
  const [sea, vapour, cloud, rain] = ["sea", "vapour", "cloud", "rain"].map((id) => layout.points.get(id)!);
  assert.ok(sea!.width && sea!.height, "each step is a box");
  assert.ok(sea!.y < cloud!.y, "the first box is at the top");
  assert.ok(vapour!.x > rain!.x, "going round clockwise");
  assert.equal(Math.round(sea!.x), layout.width / 2);
  assert.ok(measureSemanticNode({ kind: "diagram", content }).height > 300, "the card keeps the ring's proportions");
  // A geometry figure made of points keeps its own layout, with plain segments.
  const triangle = {
    elements: [{ id: "a", kind: "point", label: "A" }, { id: "b", kind: "point", label: "B" }, { id: "c", kind: "point", label: "C" }],
    edges: [{ id: "ab", from: "a", to: "b" }, { id: "bc", from: "b", to: "c" }, { id: "ca", from: "c", to: "a" }],
  };
  assert.equal(diagramLayout(triangle).directed, undefined);
  assert.equal(diagramLayout(triangle).points.get("a")!.width, undefined);
});

test("round solids are facets with outward normals, and only those facing the viewer are drawn", () => {
  const cylinder = roundSolidFacets({ kind: "cylinder", center: { x: 0, y: 0, z: 0 }, radius: 2, height: 3 });
  assert.equal(cylinder.filter((facet) => facet.part === "side").length, 40);
  assert.equal(cylinder.filter((facet) => facet.part === "face").length, 2);
  for (const facet of cylinder) {
    const centre = facet.points.reduce((sum, point) => ({ x: sum.x + point.x / facet.points.length, y: sum.y + point.y / facet.points.length, z: sum.z + point.z / facet.points.length }), { x: 0, y: 0, z: 0 });
    assert.ok(centre.x * facet.normal.x + centre.y * facet.normal.y + centre.z * facet.normal.z > 0, "normals point outwards");
  }
  const facing = (view: { yaw: number; pitch: number; zoom: number }, facets: typeof cylinder) => facets.filter((facet) => {
    const centre = facet.points[0]!;
    // Clearly facing: more than a glancing angle.
    return projectScene3dPoint({ x: centre.x + facet.normal.x, y: centre.y + facet.normal.y, z: centre.z + facet.normal.z }, view).depth - projectScene3dPoint(centre, view).depth > 0.05;
  });
  // From straight above only the top cap faces the viewer; from the side, about half the side and no caps.
  const above = facing({ yaw: 0, pitch: Math.PI / 2 - 0.01, zoom: 1 }, cylinder);
  assert.deepEqual(above.map((facet) => facet.part), ["face"]);
  const side = facing({ yaw: 0, pitch: 0, zoom: 1 }, cylinder);
  assert.ok(side.every((facet) => facet.part === "side") && side.length >= 18 && side.length <= 22);
  assert.equal(roundSolidFacets({ kind: "cone", center: { x: 0, y: 0, z: 0 }, radius: 1, height: 2 }).length, 41);
  assert.equal(roundSolidFacets({ kind: "sphere", center: { x: 0, y: 0, z: 0 }, radius: 1 }).length, 640);
});

test("a label with no room on its arrow sits beside it, outside both cards", () => {
  const top = { x: 100, y: 100, width: 260, height: 80 };
  const bottom = { x: 100, y: 194, width: 260, height: 80 };
  const route = computeConnectionRoute(top, bottom, "会让", false, []);
  const crowded = stackConnectionLabel(route, [top, bottom]);
  const placed = stackConnectionLabel(route, [top, bottom], [top, bottom]);
  assert.equal(crowded.label.hidden, true, "without room and without the cards to step around, the label is dropped");
  assert.notEqual(placed.label.hidden, true);
  assert.ok(placed.label.x - placed.label.width / 2 >= 360, "beside the cards, not over them");
  assert.ok(placed.label.y > 180 && placed.label.y < 194, "level with the arrow");
});

test("hosts get the same inline-math reading as board cards from the package entry", async () => {
  // Learn draws practice prompts, questions and the lesson title itself; a model writes them like card
  // text (a quadratic lesson, 2026-11-12), so the host must split them by the same rule.
  const entry = await import("../src/index.js");
  assert.equal(entry.inlineMathSegments, inlineMathSegments);
  assert.equal(typeof entry.renderInlineText, "function");
  assert.deepEqual(entry.inlineMathSegments("请你把滑块 $a$ 的数值调到 $5$。"), [
    { kind: "text", value: "请你把滑块 " },
    { kind: "math", value: "a" },
    { kind: "text", value: " 的数值调到 " },
    { kind: "math", value: "5" },
    { kind: "text", value: "。" },
  ]);
  assert.deepEqual(entry.inlineMathSegments("价格是 \\$5，不是公式"), [{ kind: "text", value: "价格是 \\$5，不是公式" }]);
});

test("prices stay text: a closing dollar follows a non-space and is not followed by a digit", () => {
  // US word problems: two prices in one sentence were read as one formula ("5 and a pen costs").
  assert.deepEqual(inlineMathSegments("A book costs $5 and a pen costs $10."), [{ kind: "text", value: "A book costs $5 and a pen costs $10." }]);
  assert.deepEqual(inlineMathSegments("费用为 $5，另付 $3"), [{ kind: "text", value: "费用为 $5，另付 $3" }]);
  assert.deepEqual(inlineMathSegments("It costs $ 4 or $ 5"), [{ kind: "text", value: "It costs $ 4 or $ 5" }]);
  // Math written the way lessons write it is unchanged.
  assert.deepEqual(inlineMathSegments("Solve $x+1=2$ for $x$."), [
    { kind: "text", value: "Solve " }, { kind: "math", value: "x+1=2" }, { kind: "text", value: " for " }, { kind: "math", value: "x" }, { kind: "text", value: "." },
  ]);
  assert.deepEqual(inlineMathSegments("调到 $5$，再看 $a = 4$ 时"), [
    { kind: "text", value: "调到 " }, { kind: "math", value: "5" }, { kind: "text", value: "，再看 " }, { kind: "math", value: "a = 4" }, { kind: "text", value: " 时" },
  ]);
});

test("focusing a formula keeps a plugin visual (the number line) in frame, as it keeps a plot", () => {
  // A beat on "−3 + 5 = 2" under its number line must not frame the equation alone.
  const board = {
    nodes: {
      line: { id: "line", kind: "number_line", region_id: "topic" },
      formula: { id: "formula", kind: "math", region_id: "topic" },
    },
    connections: {},
  } as any;
  const layout = {
    nodes: {
      line: { x: 100, y: 100, width: 560, height: 200 },
      formula: { x: 120, y: 340, width: 280, height: 72 },
    },
    groups: {},
    attachments: {},
    bounds: { x: 0, y: 0, width: 1200, height: 900 },
  };
  assert.deepEqual(supportingVisualFocusTargets(["formula"], board, layout), ["line"]);
});

test("a card's heading is its title or label, never its role (owner, 2026-11-27)", () => {
  // A place-value chart written with a role and no title has no heading (it showed "main_visual").
  assert.equal(cardHeading({ kind: "place_value_chart", role: "main_visual", content: { mode: "apart" } } as never), "");
  for (const kind of ["base_ten_trade", "place_value_trade", "make_ten", "place_value_times_ten", "number_line", "plot", "diagram", "text", "table"]) {
    assert.equal(cardHeading({ kind, role: "supporting_visual", content: {} } as never), "", kind);
  }
  // A title or label the lesson wrote stays.
  assert.equal(cardHeading({ kind: "number_line", role: "main_visual", content: { title: "Round 347 to the nearest ten" } } as never), "Round 347 to the nearest ten");
  assert.equal(cardHeading({ kind: "diagram", role: "main_visual", content: { label: "The water cycle" } } as never), "The water cycle");
  assert.equal(cardHeading({ kind: "ink", role: "learner_ink", content: { title: "Mine" } } as never), "", "learner ink speaks for itself");
});

test("0045 §1: a formula KaTeX cannot parse is shown as its source, never KaTeX's red error", async () => {
  const { mathRenders, typesetMath } = await import("../src/board-view.js");
  // U1-m4's unclosed brace, an array column spec KaTeX lacks, an environment it lacks: none typesets.
  for (const source of ["A = \\frac{A_0}{\\sin(\\theta)", "\\begin{array}{r@{\\quad}l} & 3.45 \\\\ + & 2.80 \\end{array}", "\\begin{rarray}{r} 3.75 \\end{rarray}", "6.\\text{___}"]) {
    assert.equal(mathRenders(source, true), false, source);
    assert.equal(mathRenders(source, false), false, source);
    // The failure path touches only the element: the source as its text, marked for the teaching observer.
    const classes = new Set<string>();
    const element = { textContent: "", replaceChildren() { this.textContent = ""; }, classList: { add: (name: string) => classes.add(name) } };
    typesetMath(source, element as unknown as HTMLElement, true);
    assert.equal(element.textContent, source);
    assert.ok(classes.has("math-as-text"));
  }
  for (const source of ["A = \\frac{A_0}{\\sin(\\theta)}", "\\begin{array}{rl} & 3.45 \\\\ + & 2.80 \\end{array}", "36 \\times 25 = 900"]) assert.equal(mathRenders(source, true), true, source);
});
