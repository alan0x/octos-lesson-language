import test from "node:test";
import assert from "node:assert/strict";
import { InfiniteBoardView } from "../src/board-view.js";

// North Star M1a: how a stage board draws the spotlight the host gives it.

function fakeElement() {
  const classes = new Set<string>();
  return {
    classes,
    classList: {
      toggle(name: string, on?: boolean) { if (on ?? !classes.has(name)) classes.add(name); else classes.delete(name); return classes.has(name); },
      contains: (name: string) => classes.has(name),
    },
  };
}

function harness() {
  const node = (id: string, region: string, placement?: Record<string, unknown>) => ({ id, kind: "text", region_id: region, content: {}, ...(placement ? { placement } : {}) });
  const board = {
    board_id: "b",
    nodes: {
      a: node("a", "r1"), b: node("b", "r1"), c: node("c", "r2"),
      "ink-on-a": node("ink-on-a", "r1", { relation: "annotates", anchor: "a" }),
      "ink-on-b": node("ink-on-b", "r1", { relation: "annotates", anchor: "b" }),
    },
    groups: { g: { id: "g", members: ["b", "c"] } },
    connections: { k: { id: "k", from: { node_id: "a" }, to: { node_id: "b" } } },
    focus: [],
  };
  const elements = new Map(Object.keys(board.nodes).map((id) => [id, fakeElement()]));
  const group = fakeElement();
  const viewportClasses = fakeElement();
  const view = Object.assign(Object.create(InfiniteBoardView.prototype), {
    board, presentation: "card", spotlight: [], activeRegionId: "r1",
    nodeElements: elements, groupElements: new Map([["g", group]]),
    connections: { querySelectorAll: () => [] }, connectionLabels: { querySelectorAll: () => [] },
    viewport: viewportClasses,
  }) as InfiniteBoardView;
  const state = (id: string) => elements.get(id)!.classes.has("spot-dimmed") ? "dimmed" : elements.get(id)!.classes.has("spot-receded") ? "receded" : "full";
  return { view, state, group, viewportClasses };
}

test("the card presentation dims nothing", () => {
  const { view, state } = harness();
  view.setSpotlight(["a"]);
  assert.deepEqual(["a", "b", "c"].map(state), ["full", "full", "full"]);
  assert.deepEqual(view.getSpotlightStates(), {});
});

test("a stage board dims the rest of the playing lesson and recedes other lessons", () => {
  const { view, state, group, viewportClasses } = harness();
  view.setPresentation("stage");
  assert.ok(viewportClasses.classes.has("presentation-stage"));
  view.setSpotlight(["a"]);
  assert.deepEqual(["a", "b", "c"].map(state), ["full", "dimmed", "receded"]);
  // An annotation follows its card.
  assert.equal(state("ink-on-a"), "full");
  assert.equal(state("ink-on-b"), "dimmed");
  // A group with no spotlit member dims with its strongest member.
  assert.ok(group.classes.has("spot-dimmed"));
  view.setSpotlight(["b"]);
  assert.ok(!group.classes.has("spot-dimmed") && !group.classes.has("spot-receded"));
});

test("an empty spotlight, or one with no card of the playing lesson, dims nothing", () => {
  const { view, state } = harness();
  view.setPresentation("stage");
  view.setSpotlight([]);
  assert.deepEqual(["a", "b", "c"].map(state), ["full", "full", "full"]);
  view.setSpotlight(["c"]);
  assert.deepEqual(["a", "b", "c"].map(state), ["full", "full", "full"]);
  view.setSpotlight(["gone"]);
  assert.deepEqual(["a", "b", "c"].map(state), ["full", "full", "full"]);
});

test("switching back to cards clears the dimming", () => {
  const { view, state, viewportClasses } = harness();
  view.setPresentation("stage");
  view.setSpotlight(["a"]);
  view.setPresentation("card");
  assert.ok(!viewportClasses.classes.has("presentation-stage"));
  assert.deepEqual(["a", "b", "c"].map(state), ["full", "full", "full"]);
});

test("with no lesson named as playing (between two Steps), the spotlit cards' lesson is the playing one", () => {
  const { view, state } = harness();
  view.setPresentation("stage");
  // The host names the region, then gives the spotlight (as Learn does on every frame).
  view.setActiveRegion(undefined);
  view.setSpotlight(["a"]);
  // Other lessons stay receded instead of rising to dimmed for the Step's commit pause.
  assert.deepEqual(["a", "b", "c"].map(state), ["full", "dimmed", "receded"]);
  view.setActiveRegion("r1");
  view.setSpotlight(["a"]);
  assert.deepEqual(["a", "b", "c"].map(state), ["full", "dimmed", "receded"]);
});

test("B1: the lit card carries spot-lit (the stage's focus accent comes from the spotlight itself)", () => {
  const { view } = harness();
  const classes = (id: string) => (view as unknown as { nodeElements: Map<string, ReturnType<typeof fakeElement>> }).nodeElements.get(id)!.classes;
  view.setSpotlight(["a"]);
  assert.ok(!classes("a").has("spot-lit"), "the card presentation lights nothing");
  view.setPresentation("stage");
  assert.ok(classes("a").has("spot-lit"));
  assert.ok(!classes("b").has("spot-lit") && !classes("c").has("spot-lit"));
  // Ink written on the lit card follows its spotlight state but carries no accent of its own.
  assert.ok(!classes("ink-on-a").has("spot-lit"));
  view.setSpotlight(["b"]);
  assert.ok(!classes("a").has("spot-lit") && classes("b").has("spot-lit"));
  // A finished lesson (an empty spotlight) lights nothing.
  view.setSpotlight([]);
  assert.ok(!classes("b").has("spot-lit"));
});

test("B1: ink the spotlight names explicitly carries no spot-lit; the card beside it does", () => {
  const { view } = harness();
  const board = (view as unknown as { board: { nodes: Record<string, { kind: string }> } }).board;
  board.nodes["ink-on-a"]!.kind = "ink";
  const classes = (id: string) => (view as unknown as { nodeElements: Map<string, ReturnType<typeof fakeElement>> }).nodeElements.get(id)!.classes;
  view.setPresentation("stage");
  view.setSpotlight(["a", "ink-on-a"]);
  assert.ok(classes("a").has("spot-lit"));
  assert.ok(!classes("ink-on-a").has("spot-lit"));
  assert.ok(!classes("ink-on-a").has("spot-dimmed") && !classes("ink-on-a").has("spot-receded"), "the ink itself stays lit");
});

test("B1: takeaways mark the close's math, text and note cards on the stage only, never a figure", () => {
  const { view } = harness();
  const board = (view as unknown as { board: { nodes: Record<string, { kind: string }> } }).board;
  board.nodes.b!.kind = "geometry";
  board.nodes.c!.kind = "note";
  const classes = (id: string) => (view as unknown as { nodeElements: Map<string, ReturnType<typeof fakeElement>> }).nodeElements.get(id)!.classes;
  view.setTakeaways(["a", "b", "c"]);
  assert.ok(!classes("a").has("takeaway"), "the card presentation marks nothing");
  view.setPresentation("stage");
  assert.deepEqual(["a", "b", "c"].map((id) => classes(id).has("takeaway")), [true, false, true]);
  view.setTakeaways([]);
  assert.deepEqual(["a", "b", "c"].map((id) => classes(id).has("takeaway")), [false, false, false]);
});
