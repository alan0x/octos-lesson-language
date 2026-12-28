import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { reduceCanonicalEvents, type SemanticBoardState } from "../../core/src/index.js";
import { computeBoardLayout, measureSemanticNode, targetRect, type BoardLayout, type MeasuredNodeSizes } from "../src/layout.js";
import { planPlaceValueTrade } from "../../plugin-math/src/place-value-trade.js";
import { planPlaceValueTimesTen } from "../../plugin-math/src/place-value-times-ten.js";
import { planPlaceValueCompare } from "../../plugin-math/src/place-value-compare.js";
import { planMakeTen } from "../../plugin-math/src/make-ten.js";
import { parseCanonicalJsonl } from "../src/runtime.js";

const source = await readFile(resolve(process.cwd(), "examples/quadratic/lesson.canonical.jsonl"), "utf8");
const state = reduceCanonicalEvents(parseCanonicalJsonl(source));

test("semantic placements produce finite browser rectangles", () => {
  const layout = computeBoardLayout(state);
  assert.equal(Object.keys(layout.nodes).length, Object.keys(state.nodes).length);
  assert.equal(Object.keys(layout.groups).length, Object.keys(state.groups).length);
  for (const rect of [...Object.values(layout.nodes), ...Object.values(layout.groups)]) {
    assert.ok(Number.isFinite(rect.x) && Number.isFinite(rect.y));
    assert.ok(rect.width > 0 && rect.height > 0);
  }
  assert.ok(layout.bounds.width > 600);
  assert.ok(layout.bounds.height > 400);
});

test("layout resolves node, group and connection targets", () => {
  const layout = computeBoardLayout(state);
  const nodeId = Object.keys(state.nodes)[0]!;
  const groupId = Object.keys(state.groups)[0]!;
  const connectionId = Object.keys(state.connections)[0]!;
  assert.ok(targetRect(state, layout, { node_id: nodeId }));
  assert.ok(targetRect(state, layout, { group_id: groupId }));
  assert.ok(targetRect(state, layout, { connection_id: connectionId }));
});

test("node measurement expands visual-heavy kinds", () => {
  assert.ok(measureSemanticNode({ kind: "plot", content: {} }).height > measureSemanticNode({ kind: "text", content: { text: "短句" } }).height);
  assert.ok(measureSemanticNode({ kind: "plot", content: {} }).height >= 300, "plot reserves room for exploration and feedback controls");
  assert.ok(measureSemanticNode({ kind: "table", content: { columns: [1, 2, 3, 4], rows: [[1, 2, 3, 4]] } }).width >= 400);
});

test("a number line's estimate keeps room for its zoom row and strip only when it can zoom (owner, 2026-12-06)", () => {
  const line = (content: Record<string, unknown>) => measureSemanticNode({ kind: "number_line", content }).height;
  // 0..7 on whole ticks cannot zoom: no strip under it, no row for buttons.
  assert.equal(line({ range: { min: 0, max: 7 }, ticks: { step: 1 } }), 120);
  assert.equal(line({ title: "Count on", range: { min: 0, max: 7 }, ticks: { step: 1 } }), 120 + 32);
  // 0..70 can: its strip (14) and, untitled, a row for its buttons (44).
  assert.equal(line({ range: { min: 0, max: 70 }, ticks: { step: 1 } }), 134 + 44);
  assert.equal(line({ title: "Pages", range: { min: 0, max: 70 }, ticks: { step: 1 } }), 134 + 32);
  // A card with no range yet is estimated as one that can zoom, as before.
  assert.equal(line({}), 134 + 44);
});

test("node measurement ignores canonical identifiers that are not rendered", () => {
  const visible = { kind: "math", content: { fragments: [{ latex: "x=1" }] } };
  const canonical = { kind: "math", content: { fragments: [{ id: "lesson:a-very-long-canonical-fragment-identifier", latex: "x=1" }] } };
  assert.deepEqual(measureSemanticNode(canonical), measureSemanticNode(visible));
});

test("measured browser heights replace estimates and move dependent nodes", () => {
  const firstNodeId = Object.keys(state.nodes)[0]!;
  const dependentNode = Object.values(state.nodes).find((node) => node.placement?.anchor === firstNodeId && node.placement?.relation === "below");
  assert.ok(dependentNode);
  const estimated = computeBoardLayout(state);
  const expanded = computeBoardLayout(state, {
    [firstNodeId]: { width: estimated.nodes[firstNodeId]!.width, height: estimated.nodes[firstNodeId]!.height + 180 },
  });
  assert.equal(expanded.nodes[firstNodeId]!.height, estimated.nodes[firstNodeId]!.height + 180);
  assert.ok(expanded.nodes[dependentNode.id]!.y >= expanded.nodes[firstNodeId]!.y + expanded.nodes[firstNodeId]!.height);
  assert.ok(expanded.nodes[dependentNode.id]!.y > estimated.nodes[dependentNode.id]!.y);
});

test("a new topic starts beyond prior group bounds without moving existing content", () => {
  const oldTopic: SemanticBoardState = {
    board_id: "board",
    revision: 1,
    nodes: {
      "old-a": {
        id: "old-a",
        region_id: "topic-old",
        content: { text: "旧课程" },
        placement: { relation: "new_region" },
      },
      "old-b": {
        id: "old-b",
        region_id: "topic-old",
        content: { text: "旧课程答案" },
        placement: { relation: "below", anchor: "old-a" },
      },
    },
    groups: {
      "old-group": {
        id: "old-group",
        members: ["old-a", "old-b"],
      },
    },
    connections: {},
    focus: [],
    applied_lessons: [],
    applied_steps: [],
    applied_actions: [],
  };
  const priorLayout = computeBoardLayout(oldTopic);
  const combined: SemanticBoardState = structuredClone(oldTopic);
  combined.nodes["new-a"] = {
    id: "new-a",
    region_id: "topic-new",
    content: { text: "圆周长公式" },
    placement: { relation: "new_region" },
  };
  combined.nodes["new-b"] = {
    id: "new-b",
    region_id: "topic-new",
    content: { text: "C = πd" },
    placement: { relation: "below", anchor: "new-a" },
  };

  const layout = computeBoardLayout(combined);
  assert.deepEqual(layout.nodes["old-a"], priorLayout.nodes["old-a"]);
  assert.deepEqual(layout.nodes["old-b"], priorLayout.nodes["old-b"]);
  const oldGroup = layout.groups["old-group"]!;
  assert.ok(layout.nodes["new-a"]!.x > oldGroup.x + oldGroup.width);
  assert.equal(layout.nodes["new-b"]!.x, layout.nodes["new-a"]!.x);
});

test("host course origins keep independent regions stable as content arrives", () => {
  const board: SemanticBoardState = {
    board_id: "board",
    revision: 1,
    nodes: {
      first: {
        id: "first",
        region_id: "course-a",
        content: { text: "第一课" },
        placement: { relation: "new_region" },
      },
      second: {
        id: "second",
        region_id: "course-b",
        content: { text: "第二课" },
        placement: { relation: "new_region" },
      },
    },
    groups: {},
    connections: {},
    focus: [],
    applied_lessons: [],
    applied_steps: [],
    applied_actions: [],
  };
  const constraints = {
    "course-a": { x: 420, y: 160, reservedWidth: 1_100 },
    "course-b": { x: 1_800, y: 160, reservedWidth: 1_100 },
  };
  const initial = computeBoardLayout(board, {}, { regions: constraints });
  assert.equal(initial.nodes.first?.x, 420);
  assert.equal(initial.nodes.second?.x, 1_800);
  assert.deepEqual(initial.regions?.["course-a"], initial.nodes.first);
  assert.deepEqual(initial.regions?.["course-b"], initial.nodes.second);

  board.nodes["first-detail"] = {
    id: "first-detail",
    region_id: "course-a",
    content: { text: "第一课后续分段内容" },
    placement: { relation: "below", anchor: "first" },
  };
  const expanded = computeBoardLayout(board, {}, { regions: constraints });
  assert.equal(expanded.nodes.first?.x, initial.nodes.first?.x);
  assert.equal(expanded.nodes.second?.x, initial.nodes.second?.x);
  assert.ok(expanded.regions!["course-a"]!.height > initial.regions!["course-a"]!.height);
});

test("host course origins are not shifted away from the question card", () => {
  const board: SemanticBoardState = {
    board_id: "board",
    revision: 1,
    nodes: {
      first: {
        id: "first",
        region_id: "course-a",
        content: { text: "第一课" },
        placement: { relation: "new_region" },
      },
    },
    groups: {},
    connections: {},
    focus: [],
    applied_lessons: [],
    applied_steps: [],
    applied_actions: [],
  };

  const layout = computeBoardLayout(board, {}, {
    regions: {
      "course-a": { x: 320, y: 0, reservedWidth: 1_100 },
    },
  });

  assert.equal(layout.nodes.first?.x, 320);
  assert.equal(layout.nodes.first?.y, 0);
});

test("long below chains wrap into readable columns inside one course region", () => {
  const nodeIds = Array.from({ length: 12 }, (_unused, index) => `formula-${index + 1}`);
  const board: SemanticBoardState = {
    board_id: "board",
    revision: 1,
    nodes: Object.fromEntries(nodeIds.map((id, index) => [id, {
      id,
      kind: "math",
      region_id: "course-a",
      content: { latex: `S_${index + 1}=a_1+\\cdots+a_n` },
      placement: index === 0
        ? { relation: "new_region" }
        : { relation: "below", anchor: nodeIds[index - 1], gap: "normal" },
    }])),
    groups: {},
    connections: {},
    focus: [],
    applied_lessons: [],
    applied_steps: [],
    applied_actions: [],
  };

  const layout = computeBoardLayout(board, {}, {
    regions: { "course-a": { x: 420, y: 160, reservedWidth: 1_100 } },
  });
  const first = layout.nodes[nodeIds[0]!]!;
  const last = layout.nodes[nodeIds.at(-1)!]!;
  assert.ok(last.x > first.x, "the chain should continue in a later column");
  assert.ok(layout.regions!["course-a"]!.height <= 1_150);
  assert.ok(layout.regions!["course-a"]!.width > first.width * 2);
});

test("reading flow keeps one visual lane beside an ordered derivation lane", () => {
  const board: SemanticBoardState = {
    board_id: "board",
    revision: 1,
    nodes: {
      visual: {
        id: "visual",
        kind: "geometry",
        region_id: "course-a",
        content: {},
        placement: { relation: "new_region" },
      },
      first: {
        id: "first",
        kind: "math",
        region_id: "course-a",
        content: { latex: "a" },
        placement: { relation: "new_region" },
      },
      second: {
        id: "second",
        kind: "math",
        region_id: "course-a",
        content: { latex: "b" },
        placement: { relation: "below", anchor: "visual" },
      },
      third: {
        id: "third",
        kind: "math",
        region_id: "course-a",
        content: { latex: "c" },
        placement: { relation: "below", anchor: "second" },
      },
    },
    groups: {},
    connections: {},
    focus: [],
    applied_lessons: [],
    applied_steps: [],
    applied_actions: [],
  };
  const layout = computeBoardLayout(board, {
    visual: { width: 380, height: 300 },
    first: { width: 440, height: 96 },
    second: { width: 440, height: 96 },
    third: { width: 440, height: 96 },
  }, {
    regions: {
      "course-a": { x: 420, y: 160, reservedWidth: 1_100, flow: "reading" },
    },
  });
  assert.deepEqual([layout.nodes.first!.y, layout.nodes.second!.y, layout.nodes.third!.y], [160, 284, 408]);
  assert.ok(layout.nodes.first!.x >= layout.nodes.visual!.x + layout.nodes.visual!.width + 54);
});

test("reading flow starts a new narrative column after four cards", () => {
  const ids = Array.from({ length: 9 }, (_unused, index) => `card-${index + 1}`);
  const board: SemanticBoardState = {
    board_id: "board",
    revision: 1,
    nodes: Object.fromEntries(ids.map((id) => [id, {
      id,
      kind: "math",
      region_id: "course-a",
      content: { latex: id },
      placement: { relation: "new_region" },
    }])),
    groups: {}, connections: {}, focus: [], applied_lessons: [], applied_steps: [], applied_actions: [],
  };
  const layout = computeBoardLayout(board, Object.fromEntries(ids.map((id) => [id, { width: 320, height: 96 }])), {
    regions: { "course-a": { x: 420, y: 160, reservedWidth: 1_100, flow: "reading" } },
  });
  const columns = new Map<number, string[]>();
  for (const id of ids) {
    const x = layout.nodes[id]!.x;
    columns.set(x, [...(columns.get(x) ?? []), id]);
  }
  assert.equal(columns.size, 3);
  assert.deepEqual([...columns.values()].map((column) => column.length), [4, 4, 1]);
  assert.ok(layout.regions!["course-a"]!.height <= 760);
});

test("host controls reserve board space below their semantic visual", () => {
  const board: SemanticBoardState = {
    board_id: "board",
    revision: 1,
    nodes: {
      plot: {
        id: "plot",
        kind: "plot",
        region_id: "course-a",
        content: {},
        placement: { relation: "new_region" },
      },
      formula: {
        id: "formula",
        kind: "math",
        region_id: "course-a",
        content: { latex: "y=x^2" },
        placement: { relation: "new_region" },
      },
    },
    groups: {},
    connections: {},
    focus: [],
    applied_lessons: [],
    applied_steps: [],
    applied_actions: [],
  };
  const layout = computeBoardLayout(board, {
    plot: { width: 340, height: 230 },
    formula: { width: 440, height: 96 },
  }, {
    regions: {
      "course-a": {
        x: 420,
        y: 160,
        reservedWidth: 1_100,
        flow: "reading",
        attachments: [{
          id: "course-a:controls",
          anchorNodeId: "plot",
          width: 520,
          height: 120,
          gap: 42,
        }],
      },
    },
  });
  const controls = layout.attachments["course-a:controls"]!;
  assert.equal(controls.x, layout.nodes.plot!.x);
  assert.equal(controls.y, layout.nodes.plot!.y + layout.nodes.plot!.height + 42);
  assert.ok(layout.regions!["course-a"]!.y + layout.regions!["course-a"]!.height >= controls.y + controls.height);
});

test("one interaction attachment stays with its complete linked visual scene", () => {
  const board: SemanticBoardState = {
    board_id: "board",
    revision: 1,
    nodes: {
      geometry: {
        id: "geometry",
        kind: "geometry",
        region_id: "course-a",
        content: {},
        placement: { relation: "new_region" },
      },
      plot: {
        id: "plot",
        kind: "plot",
        region_id: "course-a",
        content: {},
        placement: { relation: "right_of", anchor: "geometry", gap: "normal" },
      },
      formula: {
        id: "formula",
        kind: "math",
        region_id: "course-a",
        content: { latex: "y=\\sin\\theta" },
        placement: { relation: "new_region" },
      },
      note: {
        id: "note",
        kind: "note",
        region_id: "course-a",
        content: { title: "旋转与波动", items: ["圆上点的高度映射为正弦值"] },
        placement: { relation: "below", anchor: "formula" },
      },
    },
    groups: {},
    connections: {},
    focus: [],
    applied_lessons: [],
    applied_steps: [],
    applied_actions: [],
  };
  const layout = computeBoardLayout(board, {
    geometry: { width: 420, height: 320 },
    plot: { width: 360, height: 280 },
    formula: { width: 300, height: 100 },
    note: { width: 360, height: 130 },
  }, {
    regions: {
      "course-a": {
        x: 320,
        y: 160,
        reservedWidth: 1_300,
        flow: "reading",
        attachments: [{
          id: "course-a:interaction",
          anchorNodeId: "plot",
          anchorNodeIds: ["geometry", "plot"],
          width: 360,
          height: 250,
          gap: 42,
        }],
      },
    },
  });

  const geometry = layout.nodes.geometry!;
  const plot = layout.nodes.plot!;
  const formula = layout.nodes.formula!;
  const note = layout.nodes.note!;
  const interaction = layout.attachments["course-a:interaction"]!;
  const visualLeft = Math.min(geometry.x, plot.x);
  const visualRight = Math.max(
    geometry.x + geometry.width,
    plot.x + plot.width,
  );
  const visualBottom = Math.max(
    geometry.y + geometry.height,
    plot.y + plot.height,
  );

  assert.equal(interaction.x, visualLeft);
  assert.equal(interaction.y, visualBottom + 42);
  assert.ok(formula.x >= visualRight + 54);
  assert.equal(formula.y, 160);
  assert.equal(note.x, formula.x);
  assert.ok(note.y > formula.y);
  assert.ok(note.y + note.height < interaction.y + interaction.height);
});

test("narrative cards below an interactive visual group use its adjacent reading lane", () => {
  const board: SemanticBoardState = {
    board_id: "board",
    revision: 1,
    nodes: {
      intro: {
        id: "intro",
        kind: "math",
        region_id: "course-a",
        content: { latex: "y=\\sin(x)" },
        placement: { relation: "new_region" },
      },
      geometry: {
        id: "geometry",
        kind: "geometry",
        region_id: "course-a",
        content: {},
        placement: { relation: "new_region" },
      },
      plot: {
        id: "plot",
        kind: "plot",
        region_id: "course-a",
        content: {},
        placement: { relation: "right_of", anchor: "geometry", gap: "normal" },
      },
      note: {
        id: "note",
        kind: "note",
        region_id: "course-a",
        content: { title: "正弦函数基本认识" },
        placement: { relation: "below", anchor: "visuals" },
      },
      formula: {
        id: "formula",
        kind: "math",
        region_id: "course-a",
        content: { latex: "y=\\sin(x)" },
        placement: { relation: "below", anchor: "visuals" },
      },
    },
    groups: {
      visuals: {
        id: "visuals",
        members: ["geometry", "plot"],
      },
    },
    connections: {},
    focus: [],
    applied_lessons: [],
    applied_steps: [],
    applied_actions: [],
  };
  const layout = computeBoardLayout(board, {
    intro: { width: 280, height: 96 },
    geometry: { width: 380, height: 300 },
    plot: { width: 360, height: 297 },
    note: { width: 400, height: 135 },
    formula: { width: 280, height: 96 },
  }, {
    regions: {
      "course-a": {
        x: 340,
        y: 90,
        reservedWidth: 1_180,
        flow: "reading",
        attachments: [{
          id: "course-a:interaction",
          anchorNodeId: "plot",
          anchorNodeIds: ["geometry", "plot"],
          width: 360,
          height: 420,
          gap: 42,
        }],
      },
    },
  });

  const interaction = layout.attachments["course-a:interaction"]!;
  const geometry = layout.nodes.geometry!;
  const plot = layout.nodes.plot!;
  const note = layout.nodes.note!;
  const formula = layout.nodes.formula!;
  const visualBottom = Math.max(
    geometry.y + geometry.height,
    plot.y + plot.height,
  );

  assert.equal(interaction.x, Math.min(geometry.x, plot.x));
  assert.equal(interaction.y, visualBottom + 42);
  assert.equal(note.x, layout.nodes.intro!.x);
  assert.ok(
    note.x >= interaction.x + interaction.width + 12,
    "narrative must stay beside, rather than below, the interaction lane",
  );
  assert.ok(
    note.y < interaction.y + interaction.height,
    "future interaction height must not push narrative below the whole attachment",
  );
  assert.equal(formula.x, note.x);
  assert.ok(formula.y >= note.y + note.height + 12);
});

test("host obstacles move new lesson cards out of occupied whiteboard space", () => {
  const board: SemanticBoardState = {
    board_id: "board",
    revision: 1,
    nodes: {
      formula: {
        id: "formula",
        kind: "math",
        region_id: "course-a",
        content: { latex: "x^2" },
        placement: { relation: "new_region" },
      },
    },
    groups: {},
    connections: {},
    focus: [],
    applied_lessons: [],
    applied_steps: [],
    applied_actions: [],
  };
  const obstacle = { x: 100, y: 90, width: 360, height: 180 };
  const layout = computeBoardLayout(
    board,
    { formula: { width: 300, height: 100 } },
    {
      regions: {
        "course-a": {
          x: 100,
          y: 90,
          obstacles: [obstacle],
        },
      },
    },
  );

  assert.equal(layout.nodes.formula!.x, obstacle.x + obstacle.width + 28);
  assert.equal(layout.nodes.formula!.y, 90);
});

test("an independent formula starts below a linked visual row", () => {
  const board: SemanticBoardState = {
    board_id: "board",
    revision: 1,
    nodes: {
      geometry: {
        id: "geometry",
        kind: "geometry",
        region_id: "course-a",
        content: {},
        placement: { relation: "new_region" },
      },
      plot: {
        id: "plot",
        kind: "plot",
        region_id: "course-a",
        content: {},
        placement: { relation: "right_of", anchor: "geometry", gap: "normal" },
      },
      formula: {
        id: "formula",
        kind: "math",
        region_id: "course-a",
        content: { latex: "y=\\sin\\theta" },
        placement: { relation: "new_region" },
      },
    },
    groups: {},
    connections: {},
    focus: [],
    applied_lessons: [],
    applied_steps: [],
    applied_actions: [],
  };
  const sizes = {
    geometry: { width: 420, height: 320 },
    plot: { width: 360, height: 280 },
    formula: { width: 300, height: 110 },
  };
  const layout = computeBoardLayout(board, sizes, {
    regions: { "course-a": { x: 320, y: 160, reservedWidth: 1_100 } },
  });
  const geometry = layout.nodes.geometry!;
  const plot = layout.nodes.plot!;
  const formula = layout.nodes.formula!;
  const visualBottom = Math.max(geometry.y + geometry.height, plot.y + plot.height);
  assert.ok(formula.y >= visualBottom, "the formula must not collide with either linked visual");
  assert.ok(formula.y - visualBottom <= 88, "the formula should remain adjacent to the visual row");
});

test("a linked visual row is stable when an independent formula arrives between its nodes", () => {
  const board: SemanticBoardState = {
    board_id: "board",
    revision: 1,
    nodes: Object.fromEntries([
      ["geometry", {
        id: "geometry",
        kind: "geometry",
        region_id: "course-a",
        content: {},
        placement: { relation: "new_region" },
      }],
      ["formula", {
        id: "formula",
        kind: "math",
        region_id: "course-a",
        content: { latex: "y=\\sin\\theta" },
        placement: { relation: "new_region" },
      }],
      ["plot", {
        id: "plot",
        kind: "plot",
        region_id: "course-a",
        content: {},
        placement: { relation: "new_region" },
      }],
    ]),
    groups: {},
    connections: {
      mapping: {
        id: "mapping",
        from: { node_id: "geometry" },
        to: { node_id: "plot" },
        relation: "maps_to",
      },
    },
    focus: [],
    applied_lessons: [],
    applied_steps: [],
    applied_actions: [],
  };
  const sizes = {
    geometry: { width: 420, height: 320 },
    plot: { width: 360, height: 280 },
    formula: { width: 300, height: 110 },
  };
  const layout = computeBoardLayout(board, sizes, {
    regions: { "course-a": { x: 320, y: 160, reservedWidth: 1_100 } },
  });
  const geometry = layout.nodes.geometry!;
  const plot = layout.nodes.plot!;
  const formula = layout.nodes.formula!;
  assert.equal(plot.x - (geometry.x + geometry.width), 54);
  assert.ok(formula.y >= Math.max(geometry.y + geometry.height, plot.y + plot.height));
});

test("connection direction places the source before a target created earlier", () => {
  const board: SemanticBoardState = {
    board_id: "board",
    revision: 1,
    nodes: Object.fromEntries([
      ["plot", {
        id: "plot",
        kind: "plot",
        region_id: "course-a",
        content: {},
        placement: { relation: "new_region" },
      }],
      ["geometry", {
        id: "geometry",
        kind: "geometry",
        region_id: "course-a",
        content: {},
        placement: { relation: "new_region" },
      }],
    ]),
    groups: {},
    connections: {
      mapping: {
        id: "mapping",
        from: { node_id: "geometry" },
        to: { node_id: "plot" },
        relation: "maps_to",
      },
    },
    focus: [],
    applied_lessons: [],
    applied_steps: [],
    applied_actions: [],
  };
  const layout = computeBoardLayout(board);
  const geometry = layout.nodes.geometry!;
  const plot = layout.nodes.plot!;
  assert.equal(plot.x - (geometry.x + geometry.width), 54);
});

test("connected visual nodes in one region are laid out as one nearby teaching scene", () => {
  const related: SemanticBoardState = {
    board_id: "board",
    revision: 1,
    nodes: {
      geometry: {
        id: "geometry",
        kind: "geometry",
        region_id: "topic",
        content: {},
        placement: { relation: "new_region" },
      },
      plot: {
        id: "plot",
        kind: "plot",
        region_id: "topic",
        content: {},
        placement: { relation: "new_region" },
      },
    },
    groups: {},
    connections: {
      mapping: {
        id: "mapping",
        from: { node_id: "geometry" },
        to: { node_id: "plot" },
        relation: "maps_to",
      },
    },
    focus: [],
    applied_lessons: [],
    applied_steps: [],
    applied_actions: [],
  };
  const layout = computeBoardLayout(related);
  const geometry = layout.nodes.geometry!;
  const plot = layout.nodes.plot!;
  assert.equal(plot.x - (geometry.x + geometry.width), 54);
  assert.ok(Math.abs((plot.y + plot.height / 2) - (geometry.y + geometry.height / 2)) < .001);
});

test("a later connection cannot reuse an occupied teaching-scene column", () => {
  const related: SemanticBoardState = {
    board_id: "board",
    revision: 1,
    nodes: Object.fromEntries(["geometry", "plot", "formula"].map((id) => [id, {
      id,
      kind: id === "geometry" ? "geometry" : id === "plot" ? "plot" : "math",
      region_id: "topic",
      content: {},
      placement: { relation: "new_region" },
    }])),
    groups: {},
    connections: {
      mapping: {
        id: "mapping",
        from: { node_id: "geometry" },
        to: { node_id: "plot" },
        relation: "maps_to",
      },
      explanation: {
        id: "explanation",
        from: { node_id: "geometry" },
        to: { node_id: "formula" },
        relation: "explains",
      },
    },
    focus: [],
    applied_lessons: [],
    applied_steps: [],
    applied_actions: [],
  };
  const layout = computeBoardLayout(related);
  const plot = layout.nodes.plot!;
  const formula = layout.nodes.formula!;
  assert.ok(formula.y >= plot.y + plot.height, "the third node starts a new row");
});

test("teaching layout keeps comparisons aligned despite earlier notes and isolates practice", () => {
  const board: SemanticBoardState = { board_id: "teaching", revision: 1, nodes: {
    intro: {id:"intro",kind:"note",region_id:"r",content:{}},
    a: {id:"a",kind:"scene3d",region_id:"r",content:{}},
    b: {id:"b",kind:"geometry",region_id:"r",content:{},placement:{relation:"right_of",anchor:"a"}},
    formula: {id:"formula",kind:"math",region_id:"r",content:{latex:"r^2=h"},placement:{relation:"below",anchor:"b"}},
  }, groups:{},connections:{},focus:[],applied_lessons:[],applied_steps:[],applied_actions:[] };
  const controls = {id:"controls",kind:"control" as const,anchorNodeId:"b",anchorNodeIds:["a","b"],width:360,height:44,gap:24};
  const region = {x:20,y:20,reservedWidth:1100,flow:"teaching" as const,nodeSections:{intro:"1",a:"1",b:"1",formula:"2"},attachments:[controls]};
  const first = computeBoardLayout(board,{}, {regions:{r:region}});
  assert.equal(first.nodes.a!.y,first.nodes.b!.y);
  assert.ok(first.nodes.a!.y>first.nodes.intro!.y+first.nodes.intro!.height);
  assert.equal(first.attachments.controls!.y,Math.max(first.nodes.a!.y+first.nodes.a!.height,first.nodes.b!.y+first.nodes.b!.height)+24);
  assert.equal(first.attachments.controls!.x,20+(460+28+440-360)/2);
  const practice=computeBoardLayout(board,{}, {regions:{r:{...region,attachments:[controls,{...controls,id:"task",kind:"task",height:180}]}}});
  assert.deepEqual(practice.nodes,first.nodes);
  assert.deepEqual(practice.attachments.controls,first.attachments.controls);
  assert.ok(practice.attachments.task!.y>practice.nodes.formula!.y+practice.nodes.formula!.height);
  const narrow=computeBoardLayout(board,{}, {regions:{r:{...region,reservedWidth:500}}});
  assert.equal(narrow.nodes.a!.x,narrow.nodes.b!.x);
  assert.ok(narrow.nodes.b!.y>narrow.nodes.a!.y+narrow.nodes.a!.height);
  const obstacle={x:20,y:first.nodes.a!.y,width:500,height:200};
  const avoided=computeBoardLayout(board,{}, {regions:{r:{...region,obstacles:[obstacle]}}});
  assert.equal(avoided.nodes.a!.y,avoided.nodes.b!.y);
  assert.ok(avoided.nodes.a!.y>=obstacle.y+obstacle.height);
});

test("teaching narrative flow keeps five cards within the reading width", () => {
  const nodes=Object.fromEntries(Array.from({length:5},(_,i)=>[`n${i}`,{id:`n${i}`,kind:"note",region_id:"r",content:{text:"note"}}]));
  const board={board_id:"b",revision:1,nodes,groups:{},connections:{},focus:[],applied_lessons:[],applied_steps:[],applied_actions:[]} as SemanticBoardState;
  const result=computeBoardLayout(board,{}, {regions:{r:{x:20,y:20,reservedWidth:600,flow:"teaching"}}});
  for(const r of Object.values(result.nodes))assert.ok(r.x+r.width<=620);
  assert.ok(result.nodes.n4!.y>result.nodes.n0!.y);
  assert.deepEqual(computeBoardLayout(board,{}, {regions:{r:{x:20,y:20,reservedWidth:600,flow:"teaching"}}}),result);
});

test('viewport-aware overview uses horizontal space, includes tasks and preserves comparison alignment', () => {
  const board: SemanticBoardState = {board_id:'b',revision:1,nodes:{
    a:{id:'a',kind:'scene3d',region_id:'r',content:{}},
    b:{id:'b',kind:'scene3d',region_id:'r',content:{},placement:{relation:'right_of',anchor:'a'}},
    c:{id:'c',kind:'plot',region_id:'r',content:{}},
    d:{id:'d',kind:'note',region_id:'r',content:{}},
    e:{id:'e',kind:'math',region_id:'r',content:{}},
  },groups:{},connections:{},focus:[],applied_lessons:[],applied_steps:[],applied_actions:[]};
  const region = {x:20,y:20,flow:'teaching' as const,nodeSections:{a:'1',b:'1',c:'2',d:'3',e:'4'},
    composition:{width:1920,height:1080,mode:'overview' as const,insets:{top:92,bottom:120}},
    attachments:[{id:'slider',kind:'control' as const,anchorNodeId:'a',width:360,height:44,gap:24},
      {id:'task',kind:'task' as const,anchorNodeId:'a',width:360,height:240}]};
  const layout = computeBoardLayout(board,{}, {regions:{r:region}});
  assert.equal(layout.nodes.a!.y,layout.nodes.b!.y);
  assert.equal(layout.attachments.slider!.y,layout.nodes.a!.y+layout.nodes.a!.height+8,'shared controls dock under the first visual');
  assert.ok(layout.bounds.width >= 900, 'comparison pair still uses horizontal space');
  const rects=[...Object.values(layout.nodes),...Object.values(layout.attachments)];
  for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++) {
    const a=rects[i]!,b=rects[j]!;
    assert.ok(!(a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y),'cards and attachments must not overlap');
  }
  assert.deepEqual(computeBoardLayout(board,{}, {regions:{r:region}}),layout);
  const narrow=computeBoardLayout(board,{}, {regions:{r:{...region,composition:{...region.composition,width:700}}}});
  assert.ok(narrow.nodes.b!.y>=narrow.nodes.a!.y+narrow.nodes.a!.height,'a comparison pair that does not fit the narrow stream stacks');
  assert.ok(narrow.nodes.c!.y>narrow.nodes.b!.y+narrow.nodes.b!.height);
  const obstacle={...layout.bounds};
  const avoided=computeBoardLayout(board,{}, {regions:{r:{...region,obstacles:[obstacle]}}});
  assert.ok(Math.min(...Object.values(avoided.nodes).map(r=>r.y))>=obstacle.y+obstacle.height);
});

test('progressive composition keeps controls docked under their visual when practice opens', () => {
  const board={board_id:'b',revision:1,nodes:{a:{id:'a',kind:'scene3d',region_id:'r',content:{}}},groups:{},connections:{},focus:[],applied_lessons:[],applied_steps:[],applied_actions:[]} as SemanticBoardState;
  const control={id:'c',kind:'control' as const,anchorNodeId:'a',width:360,height:44};
  const region={x:20,y:20,flow:'teaching' as const,composition:{width:1920,height:1080,mode:'progressive' as const},attachments:[control]};
  const before=computeBoardLayout(board,{}, {regions:{r:region}});
  const after=computeBoardLayout(board,{}, {regions:{r:{...region,attachments:[control,{...control,id:'t',kind:'task',height:400}]}}});
  for (const layout of [before, after]) {
    assert.equal(layout.attachments.c!.x, layout.nodes.a!.x);
    assert.equal(layout.attachments.c!.y, layout.nodes.a!.y + layout.nodes.a!.height + 8);
  }
});


test("annotated cards retain their positions when an overview is requested", () => {
  const board={board_id:'b',revision:1,nodes:{a:{id:'a',kind:'scene3d',region_id:'r',content:{}},b:{id:'b',kind:'note',region_id:'r',content:{}}},groups:{},connections:{},focus:[],applied_lessons:[],applied_steps:[],applied_actions:[]} as SemanticBoardState;
  const pinned={x:150,y:200,width:460,height:360};
  const result=computeBoardLayout(board,{}, {regions:{r:{x:20,y:20,flow:'teaching',composition:{width:1920,height:1080,mode:'overview'},pinned:{nodes:{a:pinned},attachments:{}}}}});
  assert.deepEqual(result.nodes.a,pinned);
  assert.ok(result.nodes.b!.y>=pinned.y+pinned.height);
});

// --- Stage Rows × Step Columns teaching layout ---

const emptyBoard = (nodes: Record<string, unknown>) => ({ board_id: "b", revision: 1, nodes, groups: {}, connections: {},
  focus: [], applied_lessons: [], applied_steps: [], applied_actions: [] }) as unknown as SemanticBoardState;
const card = (id: string, kind: string, extra: Record<string, unknown> = {}) => ({ id, kind, region_id: "r", content: {}, ...extra });
const wideComposition = { width: 1920, height: 1080, mode: "progressive" as const, insets: { top: 92, bottom: 120, left: 28, right: 28 } };

test("each stage is one row and each step opens its own column in narration order", () => {
  const board = emptyBoard({ s1v: card("s1v", "scene3d"), s1m: card("s1m", "math"),
    s2v: card("s2v", "plot"), s2m: card("s2m", "math"), s3n: card("s3n", "note"), s3o: card("s3o", "note"), s3p: card("s3p", "note") });
  const region = { x: 20, y: 20, flow: "teaching" as const,
    nodeSections: { s1v: "1", s1m: "1", s2v: "2", s2m: "2", s3n: "3", s3o: "3", s3p: "3" }, composition: wideComposition };
  const layout = computeBoardLayout(board, {}, { regions: { r: region } });
  const n = layout.nodes;
  assert.ok(Math.max(n.s1v!.y + n.s1v!.height, n.s1m!.y + n.s1m!.height) <= Math.min(n.s2v!.y, n.s2m!.y), "stage 1 row is above stage 2 row");
  assert.equal(n.s1m!.y, n.s1v!.y, "explanation starts on the stage's top line");
  assert.ok(n.s1m!.x > n.s1v!.x + n.s1v!.width, "explanation reads after the visual");
  assert.equal(n.s3n!.y, n.s2m!.y, "a step without a visual joins the current stage row");
  assert.ok(n.s3n!.x >= n.s2m!.x + n.s2m!.width + 40, "a new step opens a new column to the right");
  assert.equal(n.s2v!.x, n.s1v!.x, "rows share one left edge");
  assert.deepEqual(computeBoardLayout(board, {}, { regions: { r: region } }), layout, "layout is deterministic");
});

test("neat math that replaced handwriting keeps the handwriting's turn above later writing", async () => {
  const { visibleBoard } = await import("../src/visible-board.js");
  // A formula, two pieces of handwriting below it, and Neat math that replaced the first one.
  const state = emptyBoard({
    formula: card("formula", "math", { placement: { relation: "new_region" } }),
    ink: card("ink", "ink", { hidden: true, replaced_by: "neat", placement: { relation: "below", anchor: "formula" } }),
    ink2: card("ink2", "ink", { placement: { relation: "below", anchor: "ink" } }),
    neat: card("neat", "math", { placement: { relation: "replaces", anchor: "ink" } }),
  });
  const region = { x: 20, y: 20, flow: "teaching" as const, nodeSections: { formula: "1", ink: "2", ink2: "2", neat: "2" }, composition: wideComposition };
  const shown = visibleBoard(state);
  assert.equal(shown.nodes.neat!.in_place_of, "ink");
  const n = computeBoardLayout(shown, {}, { regions: { r: region } }).nodes;
  assert.ok(n.neat!.y < n.ink2!.y, "the Neat math stays where the handwriting was, above the later writing");
});

test("arriving cards never move existing cards; widths may only grow", () => {
  const kinds: Record<string, string> = { a: "scene3d", b: "math", c: "note", d: "math", e: "plot", f: "note" };
  const sections: Record<string, string> = { a: "1", b: "1", c: "2", d: "2", e: "3", f: "3" };
  const order = ["a", "b", "c", "d", "e", "f"];
  const measured: MeasuredNodeSizes = { a: { width: 460, height: 360 }, b: { width: 200, height: 72 }, c: { width: 300, height: 140 },
    d: { width: 520, height: 90 }, e: { width: 440, height: 360 }, f: { width: 330, height: 150 } };
  const run = (count: number) => {
    const keys = order.slice(0, count);
    return computeBoardLayout(emptyBoard(Object.fromEntries(keys.map(k => [k, card(k, kinds[k]!)]))),
      Object.fromEntries(keys.map(k => [k, measured[k]!])), { regions: { r: { x: 20, y: 20, flow: "teaching",
        nodeSections: Object.fromEntries(keys.map(k => [k, sections[k]!])),
        plannedSteps: { "1": { visual: 1, math: 1 }, "2": { math: 1, text: 1 }, "3": { visual: 1, text: 1 } },
        composition: wideComposition } } });
  };
  let previous = run(1);
  for (let count = 2; count <= order.length; count++) {
    const next = run(count);
    for (const [id, rect] of Object.entries(previous.nodes)) {
      assert.equal(next.nodes[id]!.x, rect.x, `${id} keeps x when card ${count} arrives`);
      assert.equal(next.nodes[id]!.y, rect.y, `${id} keeps y when card ${count} arrives`);
      assert.ok(next.nodes[id]!.width >= rect.width, `${id} never narrows`);
    }
    previous = next;
  }
  assert.equal(previous.nodes.c!.width, previous.nodes.d!.width, "text cards in one column share its width");
});

test("a single visual's controls dock under it at its width; practice opens on its left", () => {
  const board = emptyBoard({ scene: card("scene", "scene3d"), m: card("m", "math") });
  const control = { id: "slider", kind: "control" as const, anchorNodeId: "scene", width: 360, height: 44, gap: 24 };
  const region = { x: 20, y: 20, flow: "teaching" as const, nodeSections: { scene: "1", m: "2" },
    plannedSteps: { "1": { visual: 1 }, "2": { math: 1 } }, composition: wideComposition, attachments: [control] };
  const before = computeBoardLayout(board, {}, { regions: { r: region } });
  const scene = before.nodes.scene!;
  assert.deepEqual(before.attachments.slider, { x: scene.x, y: scene.y + scene.height + 8, width: scene.width, height: 44 },
    "controls dock under the visual at its width");
  assert.equal(scene.x, 20, "controls take no row width during the lesson");
  assert.equal(before.nodes.m!.x, scene.x + scene.width + 28, "explanation starts right next to the visual");
  const after = computeBoardLayout(board, {}, { regions: { r: { ...region,
    attachments: [control, { id: "task", kind: "task" as const, anchorNodeId: "scene", width: 330, height: 190 }] } } });
  assert.equal(after.attachments.task!.x, 20, "practice opens left of the visual");
  assert.equal(after.attachments.task!.y, after.nodes.scene!.y, "practice shares the visual's top line");
  assert.equal(after.attachments.slider!.x, after.nodes.scene!.x, "controls stay docked when practice opens");
});

test("comparison visuals share controls below them and practice beside the controls", () => {
  const board = emptyBoard({ a: card("a", "scene3d"), b: card("b", "geometry", { role: "comparison_visual", placement: { relation: "right_of", anchor: "a" } }) });
  const control = { id: "slider", kind: "control" as const, anchorNodeId: "b", anchorNodeIds: ["a", "b"], width: 360, height: 44 };
  const region = { x: 20, y: 20, flow: "teaching" as const, nodeSections: { a: "1", b: "1" },
    plannedSteps: { "1": { visual: 2 } }, composition: wideComposition, attachments: [control] };
  const layout = computeBoardLayout(board, {}, { regions: { r: region } });
  assert.equal(layout.nodes.a!.y, layout.nodes.b!.y, "comparison visuals share a top line");
  assert.deepEqual(layout.attachments.slider, { x: layout.nodes.a!.x, y: layout.nodes.a!.y + layout.nodes.a!.height + 8,
    width: layout.nodes.a!.width, height: 44 }, "shared controls dock under the first visual at its width");
  const opened = computeBoardLayout(board, {}, { regions: { r: { ...region,
    attachments: [control, { id: "task", kind: "task" as const, anchorNodeId: "b", anchorNodeIds: ["a", "b"], width: 330, height: 190 }] } } });
  const slider = opened.attachments.slider!, task = opened.attachments.task!;
  assert.equal(task.x, slider.x + slider.width + 16, "practice sits beside the shared controls");
  assert.ok(task.y >= Math.max(slider.y, opened.nodes.b!.y + opened.nodes.b!.height), "practice starts below the visual above it");
  assert.deepEqual(opened.attachments.slider, layout.attachments.slider, "controls keep their place when practice opens");
  assert.deepEqual(opened.nodes, layout.nodes);
});

test("opening practice shifts later content without re-splitting any step", () => {
  const board = emptyBoard({ a: card("a", "geometry"), b: card("b", "plot", { role: "comparison_visual", placement: { relation: "right_of", anchor: "a" } }),
    m1: card("m1", "math"), n1: card("n1", "note"), m2: card("m2", "math"), n2: card("n2", "note") });
  const measured: MeasuredNodeSizes = { a: { width: 440, height: 380 }, b: { width: 440, height: 360 }, m1: { width: 300, height: 72 },
    n1: { width: 300, height: 135 }, m2: { width: 590, height: 72 }, n2: { width: 590, height: 135 } };
  const control = { id: "slider", kind: "control" as const, anchorNodeId: "b", anchorNodeIds: ["a", "b"], width: 360, height: 44 };
  const region = { x: 20, y: 20, flow: "teaching" as const, nodeSections: { a: "1", b: "1", m1: "4", n1: "4", m2: "4", n2: "4" },
    plannedSteps: { "1": { visual: 2 }, "4": { math: 2, text: 2 } }, composition: { ...wideComposition, width: 1440, height: 900 }, attachments: [control] };
  const before = computeBoardLayout(board, measured, { regions: { r: region } });
  const after = computeBoardLayout(board, measured, { regions: { r: { ...region,
    attachments: [control, { id: "task", kind: "task" as const, anchorNodeId: "b", anchorNodeIds: ["a", "b"], width: 360, height: 190 }] } } });
  const dy = after.nodes.m1!.y - before.nodes.m1!.y;
  for (const id of ["m1", "n1", "m2", "n2"]) {
    assert.equal(after.nodes[id]!.x, before.nodes[id]!.x, `${id} keeps its column`);
    assert.equal(after.nodes[id]!.y - before.nodes[id]!.y, dy, `${id} shifts with its row`);
  }
});

test("no space is reserved for practice before it opens", () => {
  const board = emptyBoard({ a: card("a", "geometry"), b: card("b", "plot", { role: "comparison_visual", placement: { relation: "right_of", anchor: "a" } }),
    c: card("c", "plot"), m: card("m", "math") });
  const control = { id: "slider", kind: "control" as const, anchorNodeId: "b", anchorNodeIds: ["a", "b"], width: 360, height: 44 };
  const region = { x: 20, y: 20, flow: "teaching" as const, nodeSections: { a: "1", b: "1", c: "2", m: "2" },
    plannedSteps: { "1": { visual: 2 }, "2": { visual: 1, math: 1 } }, composition: wideComposition, attachments: [control] };
  const layout = computeBoardLayout(board, {}, { regions: { r: region } });
  const rowOneBottom = layout.attachments.slider!.y + layout.attachments.slider!.height;
  assert.equal(layout.nodes.c!.y, rowOneBottom + 72, "the next row starts right after the controls");
});

test("a later comparison visual declared right_of an earlier visual joins that row", () => {
  const board = emptyBoard({ circle: card("circle", "geometry"), cos: card("cos", "plot"),
    compare: card("compare", "plot", { role: "comparison_visual", placement: { relation: "right_of", anchor: "pair" } }),
    f: card("f", "math") });
  (board.groups as Record<string, unknown>).pair = { id: "pair", members: ["circle", "cos"] };
  const region = { x: 20, y: 20, flow: "teaching" as const, nodeSections: { circle: "1", cos: "1", compare: "3", f: "3" },
    plannedSteps: { "1": { visual: 2 }, "3": { visual: 1, math: 1 } }, composition: wideComposition };
  const layout = computeBoardLayout(board, {}, { regions: { r: region } });
  assert.equal(layout.nodes.compare!.y, layout.nodes.circle!.y, "the comparison view shares the earlier row's top line");
  assert.ok(layout.nodes.compare!.x > layout.nodes.cos!.x + layout.nodes.cos!.width, "and sits to the right of the compared figures");
  assert.ok(layout.nodes.f!.x > layout.nodes.compare!.x + layout.nodes.compare!.width, "the step's text follows it on the same row");
  const plainBoard = emptyBoard({ circle: card("circle", "geometry"), cos: card("cos", "plot"), other: card("other", "plot"), f: card("f", "math") });
  const plain = computeBoardLayout(plainBoard, {}, { regions: { r: { ...region, nodeSections: { circle: "1", cos: "1", other: "3", f: "3" } } } });
  assert.ok(plain.nodes.other!.y > plain.nodes.circle!.y + plain.nodes.circle!.height, "an undeclared new visual still opens a new row");
});

test("a right_of comparison diagram stays beside the original when its Step starts with math", () => {
  const board = emptyBoard({
    first: card("first", "diagram"), eq: card("eq", "math"),
    second: card("second", "diagram", { role: "comparison_visual", placement: { relation: "right_of", anchor: "first" } }),
  });
  const diagram = { width: 480, height: 320 };
  const { nodes } = computeBoardLayout(board, { first: diagram, second: diagram, eq: { width: 300, height: 72 } }, {
    regions: { r: { x: 20, y: 20, flow: "teaching", composition: { ...wideComposition, width: 1100 },
      nodeSections: { first: "one", eq: "two", second: "two" } } },
  });
  assert.equal(nodes.second!.y, nodes.first!.y);
  assert.equal(nodes.second!.x, nodes.first!.x + diagram.width + 28);
  assert.ok(nodes.eq!.y >= nodes.second!.y + diagram.height);
});

test("a supporting visual declared right_of a formula in the current row joins that row beside it", () => {
  const board = emptyBoard({ grid: card("grid", "geometry"), slope: card("slope", "math"),
    graph: card("graph", "plot", { role: "supporting_visual", placement: { relation: "right_of", anchor: "slope" } }) });
  const region = { x: 20, y: 20, flow: "teaching" as const, nodeSections: { grid: "card-2", slope: "card-3", graph: "card-4" }, composition: wideComposition };
  const layout = computeBoardLayout(board, {}, { regions: { r: region } });
  const n = layout.nodes;
  assert.equal(n.slope!.y, n.grid!.y, "the formula's card continues the grid's row");
  assert.equal(n.graph!.y, n.grid!.y, "the graph joins that row");
  assert.ok(n.graph!.x > n.slope!.x + n.slope!.width, "right after the formula");
  assert.ok(n.graph!.x - (n.slope!.x + n.slope!.width) <= 80, "and close to it");
  const plain = computeBoardLayout(emptyBoard({ grid: card("grid", "geometry"), slope: card("slope", "math"), graph: card("graph", "plot") }), {}, { regions: { r: region } });
  assert.ok(plain.nodes.graph!.y > plain.nodes.grid!.y + plain.nodes.grid!.height, "without the declaration a new graph opens the next row");
  const comparison = computeBoardLayout(emptyBoard({ grid: card("grid", "geometry"), slope: card("slope", "math"),
    graph: card("graph", "plot", { role: "comparison_visual", placement: { relation: "right_of", anchor: "slope" } }) }), {}, { regions: { r: region } });
  assert.ok(comparison.nodes.graph!.y > comparison.nodes.grid!.y, "a comparison view still compares figures only");
});

test("a lead-in column never splits a comparison pair that fits the reading width", () => {
  const board = emptyBoard({ f: card("f", "math"), a: card("a", "scene3d"),
    b: card("b", "scene3d", { role: "comparison_visual", placement: { relation: "right_of", anchor: "a" } }) });
  const measured: MeasuredNodeSizes = { f: { width: 382, height: 100 }, a: { width: 460, height: 360 }, b: { width: 440, height: 360 } };
  const layout = computeBoardLayout(board, measured, { regions: { r: { x: 20, y: 20, flow: "teaching",
    nodeSections: { f: "1", a: "1", b: "1" }, plannedSteps: { "1": { visual: 2, math: 1 } },
    composition: { width: 1280, height: 720, mode: "progressive", insets: { top: 92, bottom: 120, left: 28, right: 28 } } } } });
  assert.equal(layout.nodes.a!.y, layout.nodes.b!.y, "the pair keeps one top line");
  assert.ok(layout.nodes.a!.x > layout.nodes.f!.x + layout.nodes.f!.width, "the lead-in stays left of the pair");
});

test("planned step contents split a long step into balanced columns when it starts", () => {
  const cards = ["n1", "m1", "m2", "n2", "m3"];
  const kinds: Record<string, string> = { v: "plot", n1: "note", m1: "math", m2: "math", n2: "note", m3: "math" };
  const measured: MeasuredNodeSizes = { v: { width: 440, height: 360 }, n1: { width: 330, height: 150 }, m1: { width: 200, height: 60 },
    m2: { width: 480, height: 60 }, n2: { width: 300, height: 150 }, m3: { width: 580, height: 60 } };
  const run = (keys: string[]) => computeBoardLayout(emptyBoard(Object.fromEntries(keys.map(k => [k, card(k, kinds[k]!)]))),
    Object.fromEntries(keys.map(k => [k, measured[k]!])), { regions: { r: { x: 20, y: 20, flow: "teaching",
      nodeSections: Object.fromEntries(keys.map(k => [k, k === "v" ? "1" : "2"])),
      plannedSteps: { "1": { visual: 1 }, "2": { math: 3, text: 2 } }, composition: wideComposition } } });
  const full = run(["v", ...cards]);
  const columns = new Set(cards.map(id => full.nodes[id]!.x));
  assert.ok(columns.size >= 2, "a step taller than the row is split into columns up front");
  const rowBottom = full.nodes.v!.y + full.nodes.v!.height;
  for (const id of cards) assert.ok(full.nodes[id]!.y + full.nodes[id]!.height <= rowBottom + 200, `${id} stays near the row height`);
  for (let count = 1; count < cards.length; count++) {
    const partial = run(["v", ...cards.slice(0, count)]);
    for (const id of cards.slice(0, count)) {
      assert.equal(partial.nodes[id]!.x, full.nodes[id]!.x, `${id} x is fixed from the moment it appears`);
      assert.equal(partial.nodes[id]!.y, full.nodes[id]!.y, `${id} y is fixed from the moment it appears`);
    }
  }
});

test("a step that does not fit the reading width starts the next band at the row's left edge", () => {
  const nodes: Record<string, unknown> = { v: card("v", "plot") };
  const nodeSections: Record<string, string> = { v: "1" };
  const measured: MeasuredNodeSizes = { v: { width: 440, height: 360 } };
  for (let step = 2; step <= 7; step++) {
    nodes[`m${step}`] = card(`m${step}`, "math");
    nodeSections[`m${step}`] = String(step);
    measured[`m${step}`] = { width: 420, height: 80 };
    for (const extra of ["b", "c"]) {
      nodes[`m${step}${extra}`] = card(`m${step}${extra}`, "math");
      nodeSections[`m${step}${extra}`] = String(step);
      measured[`m${step}${extra}`] = { width: 420, height: 200 };
    }
  }
  const layout = computeBoardLayout(emptyBoard(nodes), measured, { regions: { r: { x: 20, y: 20, flow: "teaching", nodeSections,
    composition: { ...wideComposition, width: 1440, height: 900 } } } });
  const readingRight = 20 + (1440 - 56 - 80) / 0.9;
  for (const rect of Object.values(layout.nodes)) assert.ok(rect.x + rect.width <= readingRight + 1, "no column passes the reading width");
  const wrapped = Object.keys(nodes).filter(id => layout.nodes[id]!.y > layout.nodes.v!.y + layout.nodes.v!.height);
  assert.ok(wrapped.length > 0, "later steps continue on a band below");
  assert.equal(Math.min(...wrapped.map(id => layout.nodes[id]!.x)), 20, "the band starts at the row's left edge");
});

test("explicit relations place a card under the visual it explains or beside the card it explains", () => {
  const board = emptyBoard({ a: card("a", "scene3d"), b: card("b", "scene3d", { role: "comparison_visual", placement: { relation: "right_of", anchor: "a" } }),
    fb: card("fb", "math"), f: card("f", "math"), n: card("n", "note") });
  const region = { x: 20, y: 20, flow: "teaching" as const, nodeSections: { a: "1", b: "1", fb: "2", f: "2", n: "2" },
    plannedSteps: { "1": { visual: 2 }, "2": { math: 2, text: 1 } }, composition: wideComposition };
  const plain = computeBoardLayout(board, {}, { regions: { r: region } });
  const related = computeBoardLayout(board, {}, { regions: { r: { ...region, relations: { fb: ["b"], n: ["f"] } } } });
  assert.equal(related.nodes.fb!.x, related.nodes.b!.x, "a card explaining a visual is written under it");
  assert.ok(related.nodes.fb!.y >= related.nodes.b!.y + related.nodes.b!.height);
  assert.equal(related.nodes.n!.y, related.nodes.f!.y, "a note explaining a card shares its top line");
  assert.ok(related.nodes.n!.x > related.nodes.f!.x + related.nodes.f!.width - 1, "and sits to its right");
  assert.notDeepEqual(plain.nodes.fb, related.nodes.fb, "without relations the card stays in the step column");
});

test("narrow windows use one readable stream with text cards at stream width", () => {
  const board = emptyBoard({ a: card("a", "scene3d"), b: card("b", "math"), c: card("c", "math"), d: card("d", "note") });
  const region = { x: 20, y: 20, flow: "teaching" as const, nodeSections: { a: "1", b: "1", c: "2", d: "3" },
    composition: { width: 700, height: 1000, mode: "progressive" as const, insets: { top: 78, bottom: 180, left: 18, right: 18 } } };
  const layout = computeBoardLayout(board, {}, { regions: { r: region } });
  const order = ["a", "b", "c", "d"].map(id => layout.nodes[id]!);
  for (let i = 1; i < order.length; i++) assert.ok(order[i]!.y >= order[i - 1]!.y + order[i - 1]!.height, "cards stack in narration order");
  for (const rect of order) assert.equal(rect.x, 20, "one left edge");
  assert.equal(layout.nodes.b!.width, layout.nodes.d!.width, "text cards share the stream width");
});

test("planned visual capacity reserves the second slot before the card exists", () => {
  const board = { board_id: "b", revision: 1, nodes: {
    v1: { id: "v1", kind: "scene3d", region_id: "r", content: {} },
    f1: { id: "f1", kind: "math", region_id: "r", content: {} },
  }, groups: {}, connections: {}, focus: [], applied_lessons: [], applied_steps: [], applied_actions: [] } as unknown as SemanticBoardState;
  const region = { x: 20, y: 20, flow: "teaching" as const,
    nodeSections: { v1: "1", f1: "1" },
    plannedSteps: { "1": { visual: 2, math: 1 } },
    composition: { width: 1920, height: 1080, mode: "overview" as const } };
  const before = computeBoardLayout(board, {}, { regions: { r: region } });
  assert.ok(before.nodes.f1!.x >= 936 + 28, "math waits behind the reserved double visual slot");
  const withSecond = { ...board, nodes: { ...board.nodes,
    v2: { id: "v2", kind: "scene3d", region_id: "r", content: {} } } } as unknown as SemanticBoardState;
  const after = computeBoardLayout(withSecond, {}, { regions: { r: { ...region,
    nodeSections: { v1: "1", f1: "1", v2: "1" } } } });
  assert.deepEqual(after.nodes.v1, before.nodes.v1, "first visual never moves");
  assert.deepEqual(after.nodes.f1, before.nodes.f1, "formula never moves");
  assert.ok(after.nodes.v2!.x > after.nodes.v1!.x && after.nodes.v2!.y === after.nodes.v1!.y, "second visual fills the reserved slot beside the first");
});

test("animation camera frames the Beat target with the animated visuals only when readable", async () => {
  const { animationFocusTargets } = await import("../src/board-view.js");
  assert.deepEqual(animationFocusTargets(["circle", "cos"], ["circle"], () => false), ["circle", "cos"], "a Beat target among the animated visuals changes nothing");
  assert.deepEqual(animationFocusTargets(["circle", "cos"], ["compare"], () => true), ["circle", "cos", "compare"], "frame both when readable");
  assert.deepEqual(animationFocusTargets(["circle", "cos"], ["compare"], () => false), ["compare"], "otherwise keep the Beat target");
  assert.deepEqual(animationFocusTargets(["circle", "cos"], [], () => false), ["circle", "cos"], "without a Beat target follow the animation");
});

test("the host reading scale sizes teaching rows for the camera that will read them", () => {
  // A meeting display reads rows at a smaller scale than the 0.9 default, so
  // the same step fits beside its visual instead of wrapping below it.
  const board = emptyBoard({ v: card("v", "plot"), m: card("m", "math"), n: card("n", "note"), n2: card("n2", "note"), n3: card("n3", "note") });
  const sizes: MeasuredNodeSizes = { v: { width: 440, height: 360 }, m: { width: 300, height: 90 },
    n: { width: 430, height: 100 }, n2: { width: 430, height: 100 }, n3: { width: 430, height: 100 } };
  const tv = { width: 960, height: 540, mode: "progressive" as const, insets: { top: 83, bottom: 45 } };
  const region = (readingScale?: number) => ({ x: 20, y: 20, flow: "teaching" as const,
    nodeSections: { v: "1", m: "1", n: "2", n2: "2", n3: "2" }, composition: { ...tv, ...(readingScale ? { readingScale } : {}) } });
  const defaultScale = computeBoardLayout(board, sizes, { regions: { r: region() } }).nodes;
  const meetingScale = computeBoardLayout(board, sizes, { regions: { r: region(.6) } }).nodes;
  assert.ok(defaultScale.n!.y > defaultScale.v!.y + defaultScale.v!.height, "at 0.9 the second step wraps below the row");
  assert.equal(meetingScale.n!.y, meetingScale.v!.y, "at the host scale the second step stays on the row");
});

test("a short step continues under the previous step's column instead of opening one at the row's end", () => {
  // Quadrants: two interval formulas in step 2, one more in step 3. The third
  // interval belongs under the first two, not at the far right of the row.
  const board = emptyBoard({ v: card("v", "plot"), n: card("n", "note"), a: card("a", "math"), b: card("b", "math"), c: card("c", "math") });
  const sizes: MeasuredNodeSizes = { v: { width: 900, height: 380 }, n: { width: 430, height: 156 },
    a: { width: 244, height: 107 }, b: { width: 244, height: 113 }, c: { width: 329, height: 86 } };
  const layout = computeBoardLayout(board, sizes, { regions: { r: { x: 20, y: 20, flow: "teaching",
    nodeSections: { v: "1", n: "1", a: "2", b: "2", c: "3" },
    plannedSteps: { "1": { visual: 1, text: 1 }, "2": { math: 2 }, "3": { math: 1 } }, composition: wideComposition } } }).nodes;
  assert.equal(layout.c!.x, layout.a!.x, "step 3 shares step 2's column");
  assert.ok(layout.c!.y >= layout.b!.y + layout.b!.height + 40, "a step gap separates the two steps");
  assert.ok(layout.a!.width >= 329, "the column widens to the stacked card");
});

test("a card that does not fit the row back-fills an earlier column before starting a band", () => {
  // Partial derivative on a meeting display: lead-in formula, 3D scene, then
  // a note that no longer fits to the right. It goes under the formula.
  const board = emptyBoard({ m: card("m", "math"), s: card("s", "scene3d"), n: card("n", "note") });
  const sizes: MeasuredNodeSizes = { m: { width: 382, height: 72 }, s: { width: 820, height: 360 }, n: { width: 302, height: 135 } };
  const layout = computeBoardLayout(board, sizes, { regions: { r: { x: 20, y: 20, flow: "teaching",
    nodeSections: { m: "1", s: "1", n: "1" }, plannedSteps: { "1": { visual: 1, math: 1, text: 1 } },
    composition: { width: 960, height: 540, mode: "progressive", insets: { top: 83, bottom: 45 }, readingScale: .68 } } } }).nodes;
  assert.equal(layout.n!.x, layout.m!.x, "the note joins the lead-in column");
  assert.ok(layout.n!.y < layout.s!.y + layout.s!.height, "it stays beside the scene instead of a band below");
});

test("a thinking-question card opens under its anchor and moves only the content below it", () => {
  const board = emptyBoard({ v: card("v", "plot"), q: card("q", "note"), z: card("z", "math") });
  const sizes: MeasuredNodeSizes = { v: { width: 440, height: 360 }, q: { width: 330, height: 120 }, z: { width: 330, height: 80 } };
  const region = (withCard: boolean) => ({ x: 20, y: 20, flow: "teaching" as const, nodeSections: { v: "1", q: "1", z: "1" },
    composition: wideComposition,
    ...(withCard ? { attachments: [{ id: "think", kind: "reflection" as const, anchorNodeId: "q", width: 330, height: 90 }] } : {}) });
  const before = computeBoardLayout(board, sizes, { regions: { r: region(false) } });
  const after = computeBoardLayout(board, sizes, { regions: { r: region(true) } });
  const think = after.attachments.think!;
  assert.equal(think.x, after.nodes.q!.x);
  assert.equal(think.y, after.nodes.q!.y + after.nodes.q!.height + 16);
  assert.equal(after.nodes.z!.y, before.nodes.z!.y + 90 + 16, "the card below moves down once");
  assert.deepEqual(after.nodes.v, before.nodes.v, "the visual beside it stays");
});


test("several question cards on one card stack in their order, under its practice task (decision 0023)", () => {
  const board = emptyBoard({ mat: card("mat", "base_ten_trade"), z: card("z", "math") });
  const sizes: MeasuredNodeSizes = { mat: { width: 600, height: 300 }, z: { width: 330, height: 80 } };
  const task = { id: "done", kind: "task" as const, anchorNodeId: "mat", ownerNodeId: "mat", anchorNodeIds: ["mat"], width: 330, height: 120 };
  const question = (id: string) => ({ id, kind: "reflection" as const, anchorNodeId: "mat", width: 330, height: 90 });
  const layout = computeBoardLayout(board, sizes, { regions: { r: { x: 20, y: 20, flow: "teaching", nodeSections: { mat: "1", z: "1" },
    composition: wideComposition, attachments: [task, question("number"), question("counts"), question("parts")] } } });
  const order = ["number", "counts", "parts"].map(id => layout.attachments[id]!);
  assert.ok(order[0]!.y < order[1]!.y && order[1]!.y < order[2]!.y, `questions in order: ${order.map(r => r.y).join(" < ")}`);
  for (let i = 1; i < order.length; i += 1) assert.ok(order[i]!.y >= order[i - 1]!.y + order[i - 1]!.height, "no overlap");
  const done = layout.attachments.done!;
  if (done.y >= layout.nodes.mat!.y + layout.nodes.mat!.height) assert.ok(order[0]!.y >= done.y + done.height, "questions under the practice task below the card");
});

test("a question card ignores a task listed with its card but docked elsewhere (review of #92)", () => {
  const board = emptyBoard({ a: card("a", "geometry"), b: card("b", "plot"), c: card("c", "plot") });
  const sizes: MeasuredNodeSizes = { a: { width: 440, height: 360 }, b: { width: 440, height: 360 }, c: { width: 440, height: 360 } };
  const question = { id: "q", kind: "reflection" as const, anchorNodeId: "a", width: 330, height: 90 };
  for (const task of [
    { id: "t", kind: "task" as const, anchorNodeId: "b", ownerNodeId: "a", anchorNodeIds: ["b"], width: 330, height: 200 },
    { id: "t", kind: "task" as const, anchorNodeId: "a", ownerNodeId: "c", anchorNodeIds: ["a", "c"], width: 330, height: 200 },
  ]) {
    const layout = computeBoardLayout(board, sizes, { regions: { r: { x: 20, y: 20, flow: "teaching", nodeSections: { a: "1", b: "1", c: "2" },
      plannedSteps: { "1": { visual: 2 }, "2": { visual: 1 } }, composition: { ...wideComposition, width: 1920 }, attachments: [task, question] } } });
    const t = layout.attachments.t!, a = layout.nodes.a!;
    const under = t.x < a.x + a.width && t.x + t.width > a.x && t.y >= a.y + a.height - 1 && t.y <= a.y + a.height + 48;
    const expected = under ? t.y + t.height + 16 : a.y + a.height + 16;
    assert.equal(layout.attachments.q!.y, expected, `question on a with task ${JSON.stringify({ anchor: task.anchorNodeId, owner: task.ownerNodeId, at: t })}`);
  }
});

test("cross-row dependencies do not reserve a shared task twice", () => {
  const board = emptyBoard({ a: card("a", "geometry"), b: card("b", "plot"), c: card("c", "plot") });
  const measured = { a: { width: 440, height: 380 }, b: { width: 440, height: 360 }, c: { width: 440, height: 360 } };
  for (const width of [1920, 700]) {
    const control = { id: "slider", kind: "control" as const, anchorNodeId: "c", ownerNodeId: "a",
      anchorNodeIds: ["a", "b", "c"], width: 360, height: 34 };
    const task = { id: "task", kind: "task" as const, anchorNodeId: "c", ownerNodeId: "c",
      anchorNodeIds: ["a", "b", "c"], width: 330, height: 191 };
    const region = { x: 20, y: 20, flow: "teaching" as const, nodeSections: { a: "1", b: "1", c: "2" },
      plannedSteps: { "1": { visual: 2 }, "2": { visual: 1 } }, composition: { ...wideComposition, width }, attachments: [control] };
    const before = computeBoardLayout(board, measured, { regions: { r: region } });
    const opened = computeBoardLayout(board, measured, { regions: { r: { ...region, attachments: [control, task] } } });
    assert.deepEqual(opened.nodes.a, before.nodes.a);
    assert.deepEqual(opened.nodes.b, before.nodes.b);
    assert.deepEqual(opened.attachments.slider, before.attachments.slider, "the shared slider stays in its first row");
    assert.equal(opened.nodes.c!.y, before.nodes.c!.y, "opening a later-row task leaves no phantom space in the first row");
    assert.ok(opened.attachments.task!.y >= opened.nodes.c!.y + opened.nodes.c!.height);
    assert.equal(Object.keys(opened.attachments).length, 2);
  }
});

test("an attachment waits for its declared owner and preserves multiple independent tasks", () => {
  const board = emptyBoard({ a: card("a", "plot"), b: card("b", "plot") });
  const task = { id: "first", kind: "task" as const, anchorNodeId: "b", ownerNodeId: "b", anchorNodeIds: ["a", "b"], width: 330, height: 150 };
  for (const width of [1920, 700]) {
    const region = { x: 20, y: 20, flow: "teaching" as const, nodeSections: { a: "1", b: "2" },
      composition: { ...wideComposition, width }, attachments: [task, { ...task, id: "second", height: 170 }] };
    const partial = structuredClone(board); delete partial.nodes.b;
    const pending = computeBoardLayout(partial, {}, { regions: { r: region } });
    assert.deepEqual(pending.attachments, {}, "future ownership does not fall back to an earlier dependency");
    const ready = computeBoardLayout(board, {}, { regions: { r: region } });
    assert.ok(ready.attachments.first && ready.attachments.second, "neither task is overwritten during clustering");
    assert.ok(ready.attachments.second!.y >= ready.attachments.first!.y + ready.attachments.first!.height);
  }
});


test("a task and an explanation anchored under the same visual do not overlap", () => {
  const board = emptyBoard({ a: card("a", "plot"), n: card("n", "note") });
  const region = { x: 20, y: 20, flow: "teaching" as const, nodeSections: { a: "1", n: "2" },
    composition: wideComposition, relations: { n: ["a"] },
    attachments: [{ id: "task", kind: "task" as const, anchorNodeId: "a", width: 330, height: 191 }] };
  const layout = computeBoardLayout(board, {}, { regions: { r: region } });
  assert.ok(layout.nodes.n!.y >= layout.attachments.task!.y + layout.attachments.task!.height);
});


test("polygon perimeter legends reserve card height without changing existing geometry", () => {
  const plain = {kind:"geometry",content:{caption:"Bounds"}};
  const measured = {kind:"geometry",content:{caption:"Bounds",regular_polygons:[{show_measurements:true},{show_measurements:true}]}};
  assert.deepEqual(measureSemanticNode(plain), {width:440,height:420});
  assert.equal(measureSemanticNode(measured).height,516);
});

test("a card shown in place of handwriting is centred where the ink was, at its own size", () => {
  const board = emptyBoard({
    grid: card("grid", "geometry", { placement: { relation: "new_region" } }),
    ink: card("ink", "ink", { placement: { relation: "annotates", anchor: "grid" }, content: { annotation: { x: 0.5, y: 0.5, width: 0.25, height: 0.25 } } }),
    neat: card("neat", "math", { placement: { relation: "annotates", anchor: "grid", annotation: { x: 0.5, y: 0.5, width: 0.25, height: 0.25 } } }),
  });
  const layout = computeBoardLayout(board, { grid: { width: 400, height: 400 }, neat: { width: 160, height: 80 } });
  const grid = layout.nodes.grid!;
  assert.deepEqual(layout.nodes.ink, { x: grid.x + 200, y: grid.y + 200, width: 100, height: 100 });
  assert.deepEqual(layout.nodes.neat, { x: grid.x + 170, y: grid.y + 210, width: 160, height: 80 });
});

test("an annotation without a card to sit on still gets a place on the board", () => {
  const board = emptyBoard({
    lost: card("lost", "math", { placement: { relation: "annotates", anchor: "gone", annotation: { x: 0, y: 0, width: 1, height: 1 } } }),
    stacked: card("stacked", "math", { placement: { relation: "annotates", anchor: "lost", annotation: { x: 0, y: 0, width: 1, height: 1 } } }),
  });
  const layout = computeBoardLayout(board);
  assert.ok(layout.nodes.lost && layout.nodes.stacked);
});

test("a card grows with the cards that continue it, framed as one block, where they were drawn (player 0.9.0)", () => {
  const node = (id: string, kind: string, placement: Record<string, unknown>, content: Record<string, unknown> = {}) =>
    ({ id, kind, role: "derivation", content, placement });
  const nodes = {
    problem: node("problem", "math", { relation: "new_region" }, { fragments: [{ id: "f", latex: "3x+5=20" }] }),
    steps: node("steps", "ink", { relation: "continues", anchor: "problem", offset: { x: 20, y: 90 } }, { drawn_size: { width: 260, height: 50 } }),
    answer: node("answer", "math", { relation: "continues", anchor: "steps", offset: { x: 100, y: 70 }, align: "equals" }, { fragments: [{ id: "f", latex: "x=5" }] }),
    after: node("after", "note", { relation: "below", anchor: "problem" }, { title: "Check it" }),
  };
  const board = { board_id: "b", revision: 1, focus: [], groups: {}, connections: {}, applied_lessons: [], applied_steps: [], applied_actions: [], nodes } as unknown as SemanticBoardState;
  const sizes: MeasuredNodeSizes = { problem: { width: 200, height: 72 }, answer: { width: 90, height: 60 }, after: { width: 240, height: 80 } };
  // The problem's "=" is 120 units in; the answer's is 30.
  const layout = computeBoardLayout(board, sizes, { equalsX: { problem: 120, answer: 30 } });
  const { problem, steps, answer, after } = layout.nodes;
  assert.deepEqual([steps!.x - problem!.x, steps!.y - problem!.y], [20, 90]);
  assert.deepEqual([steps!.width, steps!.height], [260, 50], "ink keeps its drawn size");
  assert.equal(answer!.y - problem!.y, 160, "offsets add up along the chain");
  assert.equal(answer!.x + 30, problem!.x + 120, "the answer's '=' lines up with the problem's");
  const block = layout.blocks!.problem!;
  assert.deepEqual(block, { x: problem!.x, y: problem!.y, width: 280, height: 220 });
  assert.ok(after!.y >= block.y + block.height, "the next card goes below the whole block");
  assert.equal(layout.blocks!.steps, undefined);
});

test("ink drawn very wide is scaled down to fit; ink without a drawn size keeps the old card", () => {
  assert.deepEqual(measureSemanticNode({ kind: "ink", content: { drawn_size: { width: 2400, height: 300 } } }), { width: 1200, height: 150 });
  assert.deepEqual(measureSemanticNode({ kind: "ink", content: {} }), { width: 340, height: 230 });
});

test("a plugin visual (the number line) gets a teaching stage: its controls and practice never cover the cards around it", () => {
  // The AI lesson for −3 + 5 as Learn laid it out (2026-11-12): the number line, the equation and a
  // note in step 1, a typed question attached to the note, plus the line's slider panel and practice.
  // Treated as text, the line had no stage, and its panels landed on the equation and the note.
  for (const kind of ["number_line", "plot"]) {
    const board = emptyBoard({
      line: card("line", kind), eq: card("eq", "math"), rule: card("rule", "note"),
    });
    const region = { x: 20, y: 20, flow: "teaching" as const, nodeSections: { line: "1", eq: "1", rule: "1" }, composition: wideComposition,
      attachments: [
        { id: "controls", kind: "control" as const, anchorNodeId: "line", ownerNodeId: "line", anchorNodeIds: ["line"], width: 360, height: 64, gap: 24 },
        { id: "tasks", kind: "task" as const, anchorNodeId: "line", ownerNodeId: "line", anchorNodeIds: ["line"], width: 330, height: 180, gap: 28 },
        { id: "question", kind: "reflection" as const, anchorNodeId: "rule", width: 330, height: 160 },
      ] };
    const layout = computeBoardLayout(board, { line: { width: 560, height: 200 }, eq: { width: 440, height: 72 }, rule: { width: 440, height: 130 } }, { regions: { r: region } });
    const rects = Object.entries({ ...layout.nodes, ...layout.attachments });
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const [an, a] = rects[i]!, [bn, b] = rects[j]!;
      assert.ok(!(a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y), `${kind}: ${an} overlaps ${bn}`);
    }
    assert.equal(layout.attachments.controls!.x, layout.nodes.line!.x, `${kind}: controls dock under the visual`);
  }
});

test("a counters card (decision 0035) is a visual like a data chart: its controls dock under it, room is kept, practice is placed, nothing covers the math and note below", () => {
  // Learn, 2026-12-08: a counters card counted as text, so its controls and practice got no place; Learn put them 42 px
  // under the card, over the math line and the note OLL had placed 36 px under it (8 of 8 real lessons).
  const layoutFor = (kind: string) => {
    const board = emptyBoard({ card: card("card", kind), eq: card("eq", "math"), rule: card("rule", "note") });
    const region = { x: 20, y: 20, flow: "teaching" as const, nodeSections: { card: "1", eq: "1", rule: "1" }, composition: wideComposition,
      attachments: [
        { id: "controls", kind: "control" as const, anchorNodeId: "card", ownerNodeId: "card", anchorNodeIds: ["card"], width: 420, height: 180, gap: 24 },
        { id: "tasks", kind: "task" as const, anchorNodeId: "card", ownerNodeId: "card", anchorNodeIds: ["card"], width: 330, height: 180, gap: 28 },
        { id: "answer", kind: "reflection" as const, anchorNodeId: "eq", width: 330, height: 150 },
      ] };
    return computeBoardLayout(board, { card: { width: 598, height: 390 }, eq: { width: 440, height: 72 }, rule: { width: 440, height: 130 } }, { regions: { r: region } });
  };
  const counters = layoutFor("counters");
  assert.ok(counters.attachments.controls && counters.attachments.tasks, "the controls and the practice are placed");
  assert.equal(counters.attachments.controls!.x, counters.nodes.card!.x, "the controls dock under the card");
  assert.ok(counters.attachments.controls!.y >= counters.nodes.card!.y + counters.nodes.card!.height, "under it");
  const rects = Object.entries({ ...counters.nodes, ...counters.attachments });
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const [an, a] = rects[i]!, [bn, b] = rects[j]!;
    assert.ok(!(a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y), `${an} overlaps ${bn}`);
  }
  // Exactly as a data chart of the same size is laid out.
  const chart = layoutFor("data_chart");
  assert.deepEqual(counters.nodes, chart.nodes);
  assert.deepEqual(counters.attachments, chart.attachments);
});

test("in reading flow a plugin visual (the number line) takes the visual lane exactly like a plot", () => {
  // Saved and imported courses use reading flow. Before, a number line counted as text there, so the
  // cards explaining it were stacked into its column instead of beside it.
  const layoutFor = (kind: string) => computeBoardLayout(emptyBoard({
    visual: card("visual", kind, { region_id: "course-a", placement: { relation: "new_region" } }),
    eq: card("eq", "math", { region_id: "course-a", placement: { relation: "below", anchor: "visual" } }),
    rule: card("rule", "note", { region_id: "course-a", placement: { relation: "below", anchor: "eq" } }),
  }) as SemanticBoardState, {
    visual: { width: 560, height: 200 }, eq: { width: 440, height: 72 }, rule: { width: 440, height: 130 },
  }, { regions: { "course-a": { x: 420, y: 160, reservedWidth: 1_100, flow: "reading" } } });
  const line = layoutFor("number_line");
  assert.deepEqual(line.nodes, layoutFor("plot").nodes);
  assert.deepEqual(layoutFor("counters").nodes, line.nodes, "a counters card too (decision 0035)");
  assert.ok(line.nodes.eq!.x >= line.nodes.visual!.x + line.nodes.visual!.width, "the equation sits beside the line");
});

test("a question card under a short formula keeps the width the host asked for and covers nothing", () => {
  // A real −3 + 5 lesson (2026-11-13): the typed question hung under "−3 + 5 = 2", about 150 wide,
  // and took that width, so its question and answer box spilled out of the card.
  // The formula's column holds nothing wider (the note comes a step later), as in that lesson.
  for (const width of [1440, 1920]) for (const mode of ["progressive", "overview"] as const) {
    const board = emptyBoard({ line: card("line", "number_line"), eq: card("eq", "math"), rule: card("rule", "note") });
    const region = { x: 20, y: 20, flow: "teaching" as const, nodeSections: { line: "1", eq: "1", rule: "2" },
      composition: { ...wideComposition, width, mode },
      attachments: [
        { id: "controls", kind: "control" as const, anchorNodeId: "line", ownerNodeId: "line", anchorNodeIds: ["line"], width: 360, height: 64, gap: 24 },
        { id: "tasks", kind: "task" as const, anchorNodeId: "line", ownerNodeId: "line", anchorNodeIds: ["line"], width: 330, height: 180, gap: 28 },
        { id: "answer", kind: "reflection" as const, anchorNodeId: "eq", width: 330, height: 150 },
      ] };
    const layout = computeBoardLayout(board, { line: { width: 560, height: 200 }, eq: { width: 150, height: 72 }, rule: { width: 440, height: 130 } }, { regions: { r: region } });
    const answer = layout.attachments.answer!;
    assert.ok(answer.width >= 330, `${width} ${mode}: the card keeps at least its width (${answer.width})`);
    assert.equal(answer.x, layout.nodes.eq!.x, `${width} ${mode}: it opens under its formula`);
    assert.ok(answer.y >= layout.nodes.eq!.y + layout.nodes.eq!.height, `${width} ${mode}: below the formula`);
    const rects = Object.entries({ ...layout.nodes, ...layout.attachments });
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const [an, a] = rects[i]!, [bn, b] = rects[j]!;
      assert.ok(!(a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y), `${width} ${mode}: ${an} overlaps ${bn}`);
    }
  }
});

test("a question card wider than its formula opens below a card beside the formula instead of over it", () => {
  // The formula is 150 wide with a plot 28 px to its right: a 330 card directly under the formula
  // would cover the plot, so it opens below the plot, still at the formula's x.
  for (const width of [1440, 1920]) {
    const board = emptyBoard({ eq: card("eq", "math"), p: card("p", "plot") });
    const layout = computeBoardLayout(board, { eq: { width: 150, height: 72 }, p: { width: 440, height: 300 } }, { regions: { r: {
      x: 20, y: 20, flow: "teaching" as const, nodeSections: { eq: "1", p: "1" },
      composition: { ...wideComposition, width, mode: "overview" as const },
      attachments: [{ id: "answer", kind: "reflection" as const, anchorNodeId: "eq", width: 330, height: 160 }] } } });
    const answer = layout.attachments.answer!, plot = layout.nodes.p!;
    assert.ok(plot.x < layout.nodes.eq!.x + 330, `${width}: the plot is within reach of a 330 card`);
    assert.equal(answer.width, 330);
    assert.equal(answer.x, layout.nodes.eq!.x);
    assert.ok(answer.y >= plot.y + plot.height, `${width}: the card opens below the plot (${answer.y} vs ${plot.y + plot.height})`);
  }
});

test("a place-value chart is sized from its plan, and on a narrow screen from its wrapped rows (decision 0025)", () => {
  const places = [6, 5, 4, 3, 2, 1, 0, -1, -2, -3].map((place) => ({ id: `p${place + 3}`, place, count: 0 }));
  const content = { mode: "build", given: "name", top_place: 6, decimals: true, target: 4_050_000, places };
  const node = { id: "chart", kind: "place_value_chart", content };
  const fit = 375 - 2 * 24 - 2 * 19;
  const desktop = measureSemanticNode(node);
  const phone = measureSemanticNode(node, { cardFitWidth: fit });
  // One row of ten columns at its natural size, plus the card's frame; on a phone three rows, under half as wide.
  assert.equal(desktop.width, 830 + 38);
  assert.ok(phone.width < desktop.width / 2, `phone width ${phone.width}`);
  assert.ok(phone.height > 2 * desktop.height, `phone height ${phone.height}`);
  // The board's layout passes the screen's width to every measure it makes.
  const board = emptyBoard({ chart: card("chart", "place_value_chart", { content }) });
  assert.equal(computeBoardLayout(board, {}, { cardFitWidth: fit }).nodes.chart!.width, phone.width);
});

test("a place-value trade card is sized from its plan at its natural size, desktop only (decision 0026)", () => {
  const content = { operation: "add", top_place: 3, low_place: -2, a: 4_999_990, b: 3_999_990, finished: 0,
    places: [3, 2, 1, 0, -1, -2].map((place) => ({ id: `p${place + 3}`, place, status: 0 })) };
  const node = { id: "sum", kind: "place_value_trade", content };
  const plan = planPlaceValueTrade(content);
  const size = measureSemanticNode(node);
  assert.deepEqual(size, { width: Math.ceil(plan.width) + 38, height: Math.ceil(plan.height) + 34 + 96 });
  // Six columns fit a 1,024 px window with the card's frame; a narrow screen does not change the card.
  assert.ok(size.width <= 1024, `${size.width}`);
  assert.deepEqual(measureSemanticNode(node, { cardFitWidth: 375 - 2 * 24 - 2 * 19 }), size);
});

test("a make-ten card is sized from its plan at its natural size, desktop only (decision 0027)", () => {
  const content = { a: 8, b: 6, filled: 8, moved: 0 };
  const node = { id: "frames", kind: "make_ten", content };
  const plan = planMakeTen(content);
  const size = measureSemanticNode(node);
  assert.deepEqual(size, { width: Math.ceil(plan.width) + 38, height: Math.ceil(plan.height) + 34 + 96 });
  assert.ok(size.width <= 1024, `${size.width}`);
  assert.deepEqual(measureSemanticNode(node, { cardFitWidth: 375 - 2 * 24 - 2 * 19 }), size);
});

test("a place-value times-ten card is sized from its plan at its natural size, desktop only (decision 0028)", () => {
  // The widest: 9 ones -> hundredths, two places apart, with the decimal point.
  const content = { question: "count", toward: "right", apart: 2, amount: 9000, target: 10, counted_in: 1000, moved_once: 0, moved_twice: 0 };
  const node = { id: "chart", kind: "place_value_times_ten", content };
  const plan = planPlaceValueTimesTen(content);
  const size = measureSemanticNode(node);
  assert.deepEqual(size, { width: Math.ceil(plan.width) + 38, height: Math.ceil(plan.height) + 34 + 118 });
  assert.ok(size.width <= 1024, `${size.width}`);
  // Moving every row changes nothing about the card's size; nor does a narrow screen.
  assert.deepEqual(measureSemanticNode({ ...node, content: { ...content, moved_once: 511, moved_twice: 511 } }), size);
  assert.deepEqual(measureSemanticNode(node, { cardFitWidth: 375 - 2 * 24 - 2 * 19 }), size);
  // A small card keeps a width its lines fit.
  const small = measureSemanticNode({ id: "c", kind: "place_value_times_ten", content: { question: "count", toward: "right", apart: 1, amount: 1000, target: 100, counted_in: 1000, moved_once: 0 } });
  assert.ok(small.width >= 520 + 38, `${small.width}`);
});

test("a place-value compare card is sized from its plan: the chart and its sentence, desktop only (decision 0029)", () => {
  // The widest: seven columns with the decimal point.
  const content = { a: 3456789, b: 3456798, compared: 0, marked: 0, signed: 0 };
  const node = { id: "chart", kind: "place_value_compare", content };
  const plan = planPlaceValueCompare(content);
  const size = measureSemanticNode(node);
  assert.deepEqual(size, { width: Math.max(Math.ceil(plan.width), Math.ceil(plan.sentence.width), 520) + 38, height: Math.ceil(plan.height + plan.sentence.height) + 34 + 136 });
  assert.ok(size.width <= 1024, `${size.width}`);
  // Judging, signing or the demonstration changes nothing about the card's size; nor does a narrow screen.
  for (const state of [{ marked: 6 }, { marked: 6, signed: 1 }, { compared: 8 }]) assert.deepEqual(measureSemanticNode({ ...node, content: { ...content, ...state } }), size);
  assert.deepEqual(measureSemanticNode(node, { cardFitWidth: 375 - 2 * 24 - 2 * 19 }), size);
  // 1,000,000 and 999,999: seven columns too.
  assert.ok(measureSemanticNode({ id: "c", kind: "place_value_compare", content: { a: 1_000_000_000, b: 999_999_000, compared: 0, marked: 0, signed: 0 } }).width <= 1024);
});

test("widget derivations fill the right column across Steps and a new visual starts a stable row", () => {
  const kinds = ["sandbox_widget", "math", "note", "math", "math", "note", "math", "math", "sandbox_widget", "math"];
  const sections = ["a", "a", "b", "b", "b", "b", "b", "b", "c", "d"];
  const layout = (length: number) => {
    const entries = kinds.slice(0, length).map((kind, i) => [String(i), card(String(i), kind)] as const);
    const sizes = Object.fromEntries(entries.map(([id, node]) => [id, node.kind === "sandbox_widget"
      ? { width: 520, height: 430 } : { width: node.kind === "math" ? 380.8 : 350, height: node.kind === "math" ? 90 : 130 }]));
    return computeBoardLayout(emptyBoard(Object.fromEntries(entries)), sizes, { regions: { r: {
      x: 20, y: 20, flow: "teaching", composition: { width: 1384, height: 680, mode: "progressive" },
      plannedSteps: { a: { visual: 1, math: 1 }, b: { math: 4, text: 2 }, c: { visual: 1 }, d: { math: 1 } },
      nodeSections: Object.fromEntries(sections.map((section, i) => [String(i), section])),
    } } });
  };
  const { nodes, teachingStages } = layout(kinds.length);
  for (let i = 1; i < kinds.length; i++) {
    for (const [id, rect] of Object.entries(layout(i).nodes)) assert.deepEqual(rect, nodes[id]);
  }
  assert.equal(nodes[1]!.x, nodes[0]!.x + 520 + 28);
  assert.equal(nodes[2]!.x, nodes[1]!.x);
  assert.ok(nodes[2]!.y > nodes[1]!.y && nodes[2]!.y < nodes[0]!.y + 430);
  assert.ok(nodes[7]!.x > nodes[2]!.x);
  assert.ok(nodes[8]!.y > nodes[0]!.y + 430 && nodes[8]!.x === nodes[0]!.x);
  assert.equal(nodes[9]!.y, nodes[8]!.y);
  assert.deepEqual(teachingStages!.stageVisuals[teachingStages!.stageOfNode[3]!]!, ["0"]);
  assert.deepEqual(teachingStages!.stageVisuals[teachingStages!.stageOfNode[9]!]!, ["8"]);
});

test("appending explanations to a widget proof leaves both equations and earlier notes in place", () => {
  const board = emptyBoard({ widget: card("widget", "sandbox_widget") });
  const eq = { width: 300, height: 72 }, note = { width: 300, height: 120 };
  const relations: Record<string, string[]> = {};
  const layout = () => computeBoardLayout(board, { eqA: eq, eqB: eq, note, more: note }, { regions: { r: {
    x: 20, y: 20, flow: "teaching", composition: wideComposition, relations,
    nodeSections: { widget: "one", eqA: "one", eqB: "one", note: "one", more: "two" },
  } } }).nodes;
  let before = layout();
  for (const [id, kind] of [["eqA", "math"], ["eqB", "math"], ["note", "note"], ["more", "note"]] as const) {
    board.nodes[id] = card(id, kind);
    if (kind === "note") relations[id] = ["eqB"];
    const after = layout(), added = after[id]!;
    for (const [prior, rect] of Object.entries(before)) {
      assert.deepEqual(after[prior], rect, `${id} moved ${prior}`);
      assert.ok(added.x >= rect.x + rect.width || added.y >= rect.y + rect.height, `${id} overlaps ${prior}`);
    }
    before = after;
  }
  assert.equal(before.eqA!.y, before.eqB!.y);
});

test("an explanation in a reopened leading column clears the widget at 1000px", () => {
  const board = emptyBoard({ leadingEq: card("leadingEq", "math"), widget: card("widget", "sandbox_widget"),
    eq2: card("eq2", "math"), note: card("note", "note") });
  const eq = { width: 300, height: 72 };
  const { nodes } = computeBoardLayout(board, { leadingEq: eq, eq2: eq, note: { width: 300, height: 120 } }, { regions: { r: {
    x: 0, y: 0, flow: "teaching", composition: { width: 1000, height: 800, mode: "progressive" },
    nodeSections: { leadingEq: "one", widget: "one", eq2: "one", note: "one" }, relations: { note: ["eq2"] },
  } } });
  assert.equal(nodes.widget!.width, 520);
  assert.equal(nodes.eq2!.x, nodes.leadingEq!.x);
  assert.ok(nodes.eq2!.y < nodes.widget!.y + nodes.widget!.height);
  const entries = Object.entries(nodes);
  assert.equal(entries.length, 4);
  for (const [i, [id, a]] of entries.entries()) for (const [other, b] of entries.slice(i + 1)) {
    assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y,
      `${id} overlaps ${other}`);
  }
});

test("notes in successive Steps explaining the same widget equation stack without overlap", () => {
  const board = emptyBoard({ widget: card("widget", "sandbox_widget"), eq: card("eq", "math"), a: card("a", "note") });
  const size = { width: 300, height: 120 };
  const layout = () => computeBoardLayout(board, { eq: size, a: size, b: size }, { regions: { r: {
    x: 20, y: 20, flow: "teaching", composition: wideComposition,
    nodeSections: { widget: "one", eq: "one", a: "two", b: "three" }, relations: { a: ["eq"], b: ["eq"] },
  } } }).nodes;
  const before = layout();
  board.nodes.b = card("b", "note");
  const { eq, a, b } = layout();
  assert.deepEqual(a, before.a);
  assert.ok(a!.x >= eq!.x + eq!.width && a!.y === eq!.y);
  assert.equal(b!.x, a!.x);
  assert.ok(b!.y >= a!.y + a!.height);
});

for (const planned of [true, false]) {
  for (const firstKind of ["plot", "sandbox_widget"]) {
    test(`a ${planned ? "planned" : "dynamic"} widget after a ${firstKind} and math leaves the equation in place`, () => {
      for (const width of [360, 1000, 1920]) {
        const board = emptyBoard({ first: card("first", firstKind) });
        const layout = () => computeBoardLayout(board, { eq: { width: 300, height: 72 } }, { regions: { r: {
          x: 20, y: 20, flow: "teaching", composition: { width, height: 800, mode: "progressive" },
          nodeSections: { first: "one", eq: "one", second: "one" },
          plannedSteps: planned ? { one: { visual: 2, math: 1 } } : undefined,
        } } });
        const first = layout().nodes.first!;
        board.nodes.eq = card("eq", "math");
        const eq = layout().nodes.eq!;
        board.nodes.second = card("second", "sandbox_widget");
        const { nodes, teachingStages } = layout();
        assert.deepEqual(nodes.first, first);
        assert.deepEqual(nodes.eq, eq);
        assert.deepEqual(teachingStages!.stageVisuals[teachingStages!.stageOfNode.eq!], ["first", "second"]);
        const second = nodes.second!;
        for (const prior of [first, eq]) {
          assert.ok(second.x >= prior.x + prior.width || second.y >= prior.y + prior.height, String(width));
        }
      }
    });
  }
}

test("a relation in a later widget stage leaves the earlier equations in place", () => {
  const board = emptyBoard({ first: card("first", "sandbox_widget"), a: card("a", "math"), b: card("b", "math") });
  const size = { width: 300, height: 72 };
  const layout = (relations?: Record<string, string[]>) => computeBoardLayout(board, { a: size, b: size, c: size }, { regions: { r: {
    x: 20, y: 20, flow: "teaching", composition: wideComposition, relations,
    nodeSections: { first: "one", a: "one", b: "one", second: "two", c: "two", note: "two" },
  } } }).nodes;
  const before = layout();
  assert.equal(before.a!.y, before.b!.y);
  board.nodes.second = card("second", "sandbox_widget");
  board.nodes.c = card("c", "math");
  board.nodes.note = card("note", "note", { placement: { relation: "right_of", anchor: "c" } });
  const after = layout({ note: ["c"] });
  assert.equal(after.note!.y, after.c!.y);
  assert.ok(after.note!.x >= after.c!.x + after.c!.width);
  for (const [id, rect] of Object.entries(before)) assert.deepEqual(after[id], rect);
});

test("paired widgets own one stage and keep their intrinsic iframe layout on a 360px board", () => {
  const state = emptyBoard({ left: card("left", "sandbox_widget"), right: card("right", "sandbox_widget"),
    proof: card("proof", "math") });
  const layout = (width: number) => computeBoardLayout(state, {}, { regions: { r: {
    x: 20, y: 20, flow: "teaching", composition: { width, height: 844, mode: "progressive" },
    nodeSections: { left: "pair", right: "pair", proof: "later" },
  } } });
  const wide = layout(1920);
  assert.equal(wide.nodes.left!.y, wide.nodes.right!.y);
  assert.ok(wide.nodes.proof!.x > wide.nodes.right!.x);
  const phone = layout(360);
  for (const board of [wide, phone]) {
    const stages = board.teachingStages!;
    assert.deepEqual(stages.stageVisuals[stages.stageOfNode.proof!], ["left", "right"]);
  }
  for (const id of ["left", "right"]) {
    assert.equal(phone.nodes[id]!.width, 520);
    assert.equal(phone.nodes[id]!.height, 430);
  }
  assert.ok(phone.nodes.right!.y >= phone.nodes.left!.y + 430);
  assert.ok(phone.nodes.proof!.y >= phone.nodes.right!.y + 430);
});

test("portrait flow reserves the full expanded widget continuation block before the next card", () => {
  const state = emptyBoard({ widget: card("widget", "sandbox_widget"),
    line: card("line", "math", { placement: { relation: "continues", anchor: "widget", offset: { x: 0, y: 450 } } }),
    next: card("next", "note") });
  const { nodes, blocks, teachingStages } = computeBoardLayout(state, { line: { width: 300, height: 72 } }, {
    regions: { r: { x: 20, y: 20, flow: "teaching", composition: { width: 360, height: 800, mode: "progressive" },
      nodeSections: { widget: "a", line: "b", next: "c" } } },
  });
  assert.deepEqual(blocks!.widget, { x: 20, y: 20, width: 520, height: 522 });
  assert.equal(nodes.line!.y, nodes.widget!.y + 450);
  assert.ok(nodes.next!.y >= nodes.line!.y + nodes.line!.height);
  assert.deepEqual(teachingStages!.stageVisuals[teachingStages!.stageOfNode.line!], ["widget"]);
});

test("a new widget at 820px leaves the previous visual and its proof side by side", () => {
  const state = emptyBoard({ plot: card("plot", "plot"), line: card("line", "math") });
  const layout = () => computeBoardLayout(state, { line: { width: 300, height: 72 } }, { regions: { r: {
    x: 20, y: 20, flow: "teaching", composition: { width: 820, height: 800, mode: "progressive" },
    nodeSections: { plot: "a", line: "b", widget: "c" },
  } } }).nodes;
  const before = layout();
  assert.ok(before.line!.x > before.plot!.x);
  state.nodes.widget = card("widget", "sandbox_widget");
  const after = layout();
  assert.deepEqual(after.plot, before.plot);
  assert.deepEqual(after.line, before.line);
  assert.ok(after.widget!.y >= before.plot!.y + before.plot!.height);
});

test("practice under a plot clears the wrapped widget in the same step at 900px", () => {
  const state = emptyBoard({ plot: card("plot", "plot"), widget: card("widget", "sandbox_widget") });
  const { nodes, attachments } = computeBoardLayout(state, {
    plot: { width: 440, height: 390 }, widget: { width: 520, height: 430 },
  }, { regions: { r: {
    x: 0, y: 0, flow: "teaching", composition: { width: 900, height: 800, mode: "progressive" },
    nodeSections: { plot: "one", widget: "one" },
    attachments: [{ id: "practice", kind: "task", anchorNodeId: "plot", width: 330, height: 191 }],
  } } });
  const plot = nodes.plot!, widget = nodes.widget!, practice = attachments.practice!;
  assert.equal(widget.x, plot.x);
  assert.ok(widget.y >= plot.y + plot.height);
  assert.ok(practice.y >= plot.y + plot.height);
  assert.ok(practice.y >= widget.y + widget.height);
});

test("a plot explanation at 820px preserves the positions of all earlier cards in either arrival order", () => {
  const state = emptyBoard({ plot: card("plot", "plot"), eq: card("eq", "math") });
  const layout = (nodeSections: Record<string, string>) => computeBoardLayout(state, { eq: { width: 300, height: 72 } },
    { regions: { r: { x: 0, y: 0, flow: "teaching", composition: { width: 820, height: 800, mode: "progressive" },
      nodeSections, relations: { eq: ["plot"] } } } });
  const before = layout({ plot: "one", eq: "two" });
  assert.equal(before.nodes.eq!.y, 406);
  state.nodes.widget = card("widget", "sandbox_widget");
  const leadIn = layout({ plot: "one", eq: "two", widget: "two" });
  assert.deepEqual(leadIn.nodes.plot, before.nodes.plot);
  assert.deepEqual(leadIn.nodes.eq, before.nodes.eq);
  const stages = leadIn.teachingStages!.stageOfNode;
  assert.equal(stages.eq, stages.plot);
  assert.notEqual(stages.widget, stages.eq);
  assert.ok(leadIn.nodes.widget!.y >= leadIn.nodes.eq!.y + leadIn.nodes.eq!.height);

  delete state.nodes.eq;
  const order = { plot: "one", widget: "two", eq: "two" };
  const placed = layout(order).nodes;
  assert.equal(placed.widget!.y, 462);
  state.nodes.eq = card("eq", "math");
  const { nodes, teachingStages } = layout(order);
  assert.deepEqual(nodes.plot, placed.plot);
  assert.deepEqual(nodes.widget, placed.widget);
  assert.equal(teachingStages!.stageOfNode.eq, teachingStages!.stageOfNode.widget);
  assert.ok(nodes.widget!.y >= nodes.plot!.y + nodes.plot!.height);
  assert.ok(nodes.eq!.y >= nodes.plot!.y + nodes.plot!.height);
  assert.ok(nodes.eq!.y >= nodes.widget!.y + nodes.widget!.height);
});

function assertNoTeachingOverlap({ nodes, attachments }: BoardLayout) {
  const entries = [...Object.entries(nodes), ...Object.entries(attachments)];
  for (const [i, [id, a]] of entries.entries()) {
    for (const [other, b] of entries.slice(i + 1)) {
      assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y,
        `${id} overlaps ${other}`);
    }
  }
}

for (const { width, insets, y } of [
  { width: 460, insets: undefined, y: 426 },
  { width: 300, insets: { left: 28, right: 28 }, y: 430 },
]) {
  test(`a late widget at 820px leaves the ${width}px equation in the preceding stage`, () => {
    const state = emptyBoard({ plot: card("plot", "plot") });
    const layout = () => computeBoardLayout(state, { eq: { width, height: 72 } }, { regions: { r: {
      x: 0, y: 0, flow: "teaching", composition: { width: 820, height: 800, mode: "progressive", insets },
      nodeSections: { plot: "one", eq: "two", widget: "two" }, relations: { eq: ["plot"] },
    } } });
    const plot = layout().nodes.plot!;
    state.nodes.eq = card("eq", "math");
    const before = layout();
    assert.deepEqual(before.nodes.plot, plot);
    assert.equal(before.nodes.eq!.y, y);
    state.nodes.widget = card("widget", "sandbox_widget");
    const after = layout();
    assert.deepEqual(after.nodes.plot, plot);
    assert.deepEqual(after.nodes.eq, before.nodes.eq);
    const stages = after.teachingStages!.stageOfNode;
    assert.equal(stages.eq, stages.plot);
    assert.notEqual(stages.widget, stages.eq);
    assert.ok(after.nodes.widget!.y >= y + before.nodes.eq!.height);
    assertNoTeachingOverlap(after);
  });
}

for (const kind of ["sandbox_widget", "plot"]) {
  test(`a late equation after a ${kind} cannot backfill over the previous plots' controls or practice`, () => {
    const state = emptyBoard({ plot1: card("plot1", "plot"), plot2: card("plot2", "plot"), next: card("next", kind) });
    const layout = () => computeBoardLayout(state, { eq: { width: 300, height: 72 } }, { regions: { r: {
      x: 0, y: 0, flow: "teaching", composition: { width: 1000, height: 800, mode: "progressive" },
      nodeSections: { plot1: "one", plot2: "one", next: "two", eq: "two" }, relations: { eq: ["plot2"] },
      attachments: [
        { id: "control1", kind: "control", anchorNodeId: "plot1", width: 330, height: 80 },
        { id: "control2", kind: "control", anchorNodeId: "plot2", width: 330, height: 80 },
        { id: "practice", kind: "task", anchorNodeId: "plot2", width: 330, height: 191 },
      ],
    } } });
    const before = layout();
    assert.deepEqual(before.attachments.practice, { x: 456, y: 510, width: 330, height: 191 });
    assert.ok(before.attachments.control1 && before.attachments.control2);
    state.nodes.eq = card("eq", "math");
    const after = layout();
    for (const [id, rect] of Object.entries(before.nodes)) assert.deepEqual(after.nodes[id], rect);
    assert.deepEqual(after.attachments, before.attachments);
    assertNoTeachingOverlap(after);
    assert.equal(after.teachingStages!.stageOfNode.eq, after.teachingStages!.stageOfNode.next);
  });
}

test("a later right_of comparison joins a packed widget proof without reflowing the equations", () => {
  for (const width of [1100, 1600]) {
    const state = emptyBoard({ widget: card("widget", "sandbox_widget"), a: card("a", "math"), b: card("b", "math") });
    const size = { width: 300, height: 72 };
    const layout = () => computeBoardLayout(state, { a: size, b: size }, { regions: { r: {
      x: 20, y: 20, flow: "teaching", composition: { width, height: 800, mode: "progressive" },
      nodeSections: { widget: "one", a: "two", b: "two", compare: "three" },
    } } });
    const before = layout().nodes;
    assert.equal(before.a!.y, before.b!.y);
    state.nodes.compare = card("compare", "plot", { role: "comparison_visual", placement: { relation: "right_of", anchor: "widget" } });
    const { nodes, teachingStages } = layout();
    for (const [id, rect] of Object.entries(before)) assert.deepEqual(nodes[id], rect);
    assert.deepEqual(teachingStages!.stageVisuals[teachingStages!.stageOfNode.a!], ["widget", "compare"]);
    if (width === 1600) assert.ok(nodes.compare!.x > nodes.b!.x + nodes.b!.width && nodes.compare!.y === nodes.widget!.y);
    else assert.ok(nodes.compare!.y > nodes.widget!.y + nodes.widget!.height);
  }
});

test("regions reusing section names have independent teaching stage ownership", () => {
  const state = emptyBoard({
    a: card("a", "sandbox_widget"), proofA: card("proofA", "math"),
    b: card("b", "sandbox_widget", { region_id: "other" }), proofB: card("proofB", "math", { region_id: "other" }),
  });
  const region = { x: 20, y: 20, flow: "teaching" as const, composition: wideComposition };
  const { teachingStages } = computeBoardLayout(state, {}, { regions: {
    r: { ...region, nodeSections: { a: "start", proofA: "proof" } },
    other: { ...region, nodeSections: { b: "start", proofB: "proof" } },
  } });
  const { stageOfNode, stageVisuals } = teachingStages!;
  assert.deepEqual(stageVisuals[stageOfNode.proofA!], ["a"]);
  assert.deepEqual(stageVisuals[stageOfNode.proofB!], ["b"]);
});

test("wide widget proof rows wrap in creation order and leave the second derivation beside the widget", () => {
  const sizes = [
    [520, 430], [243, 76], [405, 135], [579, 72], [243, 76], [389, 135], [355, 72], [586, 72],
    [440, 135], [355, 72], [586, 72], [243, 76], [378, 135],
  ] as const;
  const layout = (count: number) => {
    const cards = sizes.slice(0, count);
    const board = emptyBoard(Object.fromEntries(cards.map(([, h], i) =>
      [i, card(String(i), i === 0 ? "sandbox_widget" : h === 135 ? "note" : "math")])));
    return computeBoardLayout(board, Object.fromEntries(cards.map(([width, height], i) => [i, { width, height }])), {
      regions: { r: { x: 20, y: 20, flow: "teaching",
        nodeSections: Object.fromEntries(cards.map((_, i) => [i, i < 2 ? "a" : i < 8 ? "b" : "c"])),
        composition: { width: 1280, height: 800, mode: "progressive", insets: { left: 28, right: 28, top: 92, bottom: 120 } },
      } },
    }).nodes;
  };
  const nodes = layout(sizes.length);
  assert.equal(nodes[7]!.x, nodes[1]!.x);
  assert.ok(nodes[7]!.y < nodes[0]!.y + nodes[0]!.height);
  for (let i = 0; i < sizes.length; i++) {
    const r = nodes[i]!;
    assert.deepEqual(layout(i + 1)[i], r, "appending cards never moves a previous card");
    assert.ok((r.y + r.height - 20) * .72 <= 588 && (r.x + r.width - 20) * .72 <= 1224);
    for (let j = 0; j < i; j++) {
      const prior = nodes[j]!;
      assert.ok(r.y >= prior.y + prior.height || r.x >= prior.x + prior.width, `cards ${j} and ${i}`);
    }
  }
});
