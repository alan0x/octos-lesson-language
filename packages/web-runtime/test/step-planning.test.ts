import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeAuthoringLesson, reduceCanonicalEvents, type AuthoringLesson, type CanonicalEvent } from "../../core/src/index.js";
import { computeBoardLayout, type MeasuredNodeSizes, type Rect, type RegionLayoutConstraint } from "../src/layout.js";
import { frameCamera, framesFor, LAST_RESORT_SCALE, planStep, showsWhole, type PlannedStep, type PlannerBoard, type PlannerCard, type PlannerScreen, type PlannerStep } from "../src/step-planner.js";
import { StepPlanning } from "../src/step-planning.js";
import { BrowserLessonSession } from "../src/runtime.js";
import { projectTeachingSteps, type TeachingStep } from "../src/step-projection.js";
import { visibleBoard } from "../src/visible-board.js";
import { sandboxWidgetSamples } from "./sandbox-widget-samples.js";

/* Decision 0050: a Step is laid out whole, before it plays, from itself, the Steps before it and the screen. */

const under = (anchor: string) => ({ relation: "below", anchor });
const start = { relation: "new_region" };
const { progress: _whole, ...circuit } = sandboxWidgetSamples.circuit;
const math = (as: string, latex: string, place: unknown) => ({ do: "write", as, kind: "math", role: "derivation", content: { latex }, place });
const note = (as: string, text: string, place: unknown) => ({ do: "write", as, kind: "text", role: "notes", content: { text }, place });
const widget = (as: string, place: unknown) => ({ do: "write", as, kind: "sandbox_widget", role: "main_visual", content: structuredClone(circuit), place });
const bars = (as: string, place: unknown) => ({ do: "write", as, kind: "component", role: "main_visual", place, content: { component: "shared/bar_chart@1",
  args: { title: "Fruit", value_label: "Children", shown: 1, rows: [{ label: "apples", value: 6 }, { label: "grapes", value: 4 }] } } });
const beat = (key: string, ...actions: unknown[]) => ({ key, say: `Beat ${key}.`, actions });

/** A formula leads in to the picture; the second Step goes on with it; the third names no picture. */
const authored = {
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "en-US", title: "Lead-in", goals: ["Look"] },
  steps: [
    { key: "one", purpose: "Look", beats: [
      beat("a", math("m1", "2\\times18=36", start)), beat("b", widget("w", under("m1"))), beat("c", note("n1", "It closes.", under("w"))),
    ] },
    { key: "two", purpose: "Use", beats: [
      beat("d", { do: "set", target: "w.state", value: circuit.states[1]!.name }, note("n2", "Now look again.", under("n1"))),
      beat("e", math("m2", "I=\\frac{U}{R}", under("n2"))), beat("f", { do: "focus", targets: ["m2"], intent: "look_back" }),
    ] },
    { key: "three", purpose: "Close", beats: [beat("g", note("n3", "Remember this.", under("m2")))] },
  ],
  close: { summary: "Done.", focus: ["w"] },
};
const events = (lesson: unknown = authored): CanonicalEvent[] => normalizeAuthoringLesson(structuredClone(lesson) as AuthoringLesson,
  { lessonId: "l", boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
const last = (id: string) => id.split(":").at(-1)!;

test("a Step is projected with what each Beat is about, and the same one however many Steps have arrived", () => {
  const all = events(), whole = projectTeachingSteps(all);
  assert.equal(whole.length, 3);
  const cards = whole.map((step) => step.created.map(last));
  assert.deepEqual(cards, [["m1", "w", "n1"], ["n2", "m2"], ["n3"]]);
  const [one, two, three] = whole as [TeachingStep, TeachingStep, TeachingStep];
  assert.deepEqual(one.beats.map((item) => item.visuals.map(last)), [[], ["w"], ["w"]], "nothing is claimed for the lead-in");
  assert.deepEqual(two.beats.map((item) => item.visuals.map(last)), [["w"], ["w"], ["w"]], "the picture goes on from Step one");
  assert.ok(two.beats.every((item) => !item.implied));
  assert.deepEqual(three.beats.map((item) => [item.visuals.map(last), item.implied]), [[["w"], true]], "only the lesson's flow says so");
  // One Step more at a time, as a live lesson arrives.
  let known = new Map<string, TeachingStep>();
  for (let count = 1; count <= all.length; count += 1) {
    const steps = projectTeachingSteps(all.slice(0, count), {}, known);
    assert.deepEqual(steps, whole.slice(0, steps.length));
    steps.forEach((step, index) => { const before = [...known.values()][index]; if (before) assert.equal(step, before, "a known Step is not projected again"); });
    known = new Map(steps.map((step) => [step.id, step]));
  }
  assert.equal(known.size, 3);
});

test("every state that can change a card's size is kept, not only the Step's end", () => {
  const lesson = structuredClone(authored) as { steps: unknown[] };
  lesson.steps = [{ key: "one", purpose: "Look", beats: [
    beat("a", bars("chart", start), note("long", "A long first text that takes several lines before the lesson shortens it.", under("chart"))),
    beat("b", { do: "revise", target: "long", reason: "shorter", content: { text: "Short." } }),
    beat("c", { do: "set", target: "chart.shown", value: 2 }),
  ] }];
  (lesson as unknown as { close: unknown }).close = { summary: "Done.", focus: ["chart"] };
  const [step] = projectTeachingSteps(events(lesson));
  const texts = step!.states.map((state) => (Object.values(state.nodes).find((node) => last(node.id) === "long")!.content as { text: string }).text);
  assert.ok(texts[0]!.startsWith("A long first text"), "before the revision");
  assert.equal(texts.at(-1), "Short.");
  assert.ok(texts.length >= 3, "and before the set");
});

const desktop: PlannerScreen = { width: 960, height: 800, insets: { top: 92, right: 28, bottom: 120, left: 28, occlusions: [{ x: 812, y: 620, width: 120, height: 160 }] },
  readingScale: .9, minimumScale: .72, maximumScale: 1.1 };
const empty: PlannerBoard = { placed: {}, visuals: new Set(), obstacles: [], rowOf: {}, previous: [] };
const visual = (id: string, width = 520, height = 430, below = 0): PlannerCard => ({ id, visual: true, width, height, below });
const text = (id: string, width = 240, height = 114): PlannerCard => ({ id, visual: false, width, height, below: 0 });
const same = (cards: PlannerCard[]) => (widths: Record<string, number>) => Object.fromEntries(cards.filter((card) => widths[card.id]).map((card) => [card.id, card.height]));
const plan = (step: PlannerStep, board = empty, screen = desktop) => planStep(step, board, screen, same(step.cards));
const after = (planned: PlannedStep, board: PlannerBoard = empty): PlannerBoard => ({
  obstacles: [], previous: Object.keys(planned.rects), placed: { ...board.placed, ...planned.rects },
  visuals: new Set([...board.visuals, ...planned.source.cards.filter((card) => card.visual).map((card) => card.id)]),
  rowOf: { ...board.rowOf, ...Object.fromEntries(Object.keys(planned.rects).map((id) => [id, planned.row])) },
});
const apart = (rects: Record<string, Rect>) => {
  const list = Object.entries(rects);
  for (const [i, [a, p]] of list.entries()) for (const [b, q] of list.slice(i + 1)) {
    assert.ok(p.x >= q.x + q.width || q.x >= p.x + p.width || p.y >= q.y + q.height || q.y >= p.y + p.height, `${a} and ${b} overlap`);
  }
};
/** Every Beat's frame shows, on this screen, all it needs, clear of the floating controls, at a readable size. */
const composed = (planned: PlannedStep, placed: Record<string, Rect>, screen = desktop) => {
  for (const frame of planned.frames) {
    assert.equal(frame.overflow, undefined);
    const parts = frame.cards.map((id) => placed[id]!);
    const camera = frameCamera(parts, screen)!;
    assert.ok(camera && camera.scale >= screen.minimumScale && showsWhole(parts, camera, screen));
    for (const id of frame.beats) for (const need of planned.source.beats.find((item) => item.id === id)!.visuals) assert.ok(frame.cards.includes(need), `${id} shows ${need}`);
  }
};

test("a lead-in, its picture and what follows share one frame, and the next Step goes on beside the same picture", () => {
  const one = plan({ id: "1", cards: [text("m1", 240, 72), visual("w"), text("n1"), text("m2", 240, 72)], beats: [
    { id: "a", visuals: [], cards: ["m1"] }, { id: "b", visuals: ["w"], cards: [] }, { id: "c", visuals: ["w"], cards: ["n1"] }, { id: "d", visuals: ["w"], cards: ["m2"] }] });
  assert.equal(one.frames.length, 1, "the camera does not move during the Step");
  composed(one, one.rects);
  const board = after(one);
  const two = plan({ id: "2", cards: [text("m3", 190, 72), text("n2", 240, 135), text("m4", 190, 72), text("n3", 240, 135)],
    beats: ["m3", "n2", "m4", "n3"].map((id) => ({ id: `b-${id}`, visuals: ["w"], cards: [id] })) }, board);
  const placed = { ...board.placed, ...two.rects };
  apart(placed);
  composed(two, placed);
  assert.deepEqual(Object.fromEntries(Object.keys(one.rects).map((id) => [id, placed[id]])), one.rects, "nothing of Step one moves");
});

test("two pictures a Beat compares stand side by side, also when one is from an earlier Step", () => {
  const one = plan({ id: "1", cards: [visual("left", 400, 300)], beats: [{ id: "a", visuals: ["left"], cards: [] }] });
  const step: PlannerStep = { id: "2", cards: [visual("right", 400, 300), text("n"), visual("other", 400, 300)], beats: [
    { id: "b", visuals: ["left", "right"], cards: [] }, { id: "c", visuals: ["left", "right"], cards: ["n"] }, { id: "d", visuals: ["other"], cards: [] }] };
  const two = plan(step, after(one));
  const placed = { ...one.rects, ...two.rects };
  apart(placed);
  composed(two, placed);
});

test("a Step too large for the screen is split between Beats, with the picture in every frame", () => {
  const notes = Array.from({ length: 6 }, (_, index) => text(`n${index}`, 440, 156));
  const step: PlannerStep = { id: "1", cards: [visual("w", 520, 300), ...notes], beats: notes.map((card) => ({ id: card.id, visuals: ["w"], cards: [card.id] })) };
  const planned = plan(step);
  assert.ok(planned.frames.length > 1);
  apart(planned.rects);
  for (const frame of planned.frames) assert.ok(frame.cards.includes("w"), "never a note alone");
  assert.deepEqual(planned.frames.flatMap((frame) => frame.beats), step.beats.map((item) => item.id));
});

test("what cannot be shown at a readable size is reported, not counted as planned", () => {
  const small = plan({ id: "1", cards: [visual("tall", 520, 900)], beats: [{ id: "a", visuals: ["tall"], cards: [] }] });
  assert.equal(small.frames[0]!.overflow?.reason, "small");
  const huge = plan({ id: "1", cards: [visual("w", 1400, 900), text("n", 440, 600)], beats: [{ id: "a", visuals: ["w"], cards: ["n"] }] });
  assert.equal(huge.frames[0]!.overflow?.reason, "visual");
  assert.deepEqual(huge.frames[0]!.overflow?.missing, ["w"]);
  assert.ok(frameCamera([huge.rects.n!], desktop, LAST_RESORT_SCALE));
});

test("a formula wider than the screen is measured narrower before anything is placed", () => {
  const card = text("wide", 2000, 72), asked: number[] = [];
  const planned = planStep({ id: "1", cards: [card], beats: [{ id: "a", visuals: [], cards: ["wide"] }] }, empty, desktop, (widths) => { asked.push(widths.wide!); return { wide: 180 }; });
  assert.ok(asked[0]! < 1300);
  assert.equal(planned.rects.wide!.height, 180);
  composed(planned, planned.rects);
});

test("a comparison keeps the partner beside the explanation when the other picture is too far away", () => {
  const step = { id: "compare", cards: [text("check"), text("summary")],
    beats: [{ id: "b", visuals: ["near", "far"], cards: ["check", "summary"] }] };
  const rects = {
    near: { x: 0, y: 0, width: 450, height: 400 },
    far: { x: 3000, y: 0, width: 440, height: 400 },
    check: { x: 480, y: 0, width: 240, height: 90 },
    summary: { x: 480, y: 110, width: 240, height: 90 },
  };
  const [frame] = framesFor(step, rects, desktop).frames;
  assert.deepEqual(frame!.cards, ["near", "check", "summary"]);
  assert.deepEqual(frame!.overflow, { reason: "visual", missing: ["far"] });
  const room = { ...rects.near, height: 610 };
  const shown = planner().detail({ ...frame!, step: "compare", missing: ["far"], parts: [], camera: { scale: 1, panX: 0, panY: 0 } },
    [rects.check], { nodes: rects, reserved: { near: room }, groups: {}, attachments: {}, bounds: room }, desktop);
  assert.ok(shown && showsWhole([room, rects.check], shown.camera, desktop));
});

test("an explanation follows its own visual when the comparison cannot fit even at last resort", () => {
  const left = { x: 0, y: 0, width: 598, height: 374 };
  const right = { x: 2400, y: 0, width: 598, height: 670 };
  const tv: PlannerScreen = { width: 960, height: 540, insets: { top: 42, bottom: 64, focusMargin: 24 },
    readingScale: .68, minimumScale: .68, maximumScale: .8 };
  const earlier = { ...empty, placed: { left, right }, visuals: new Set(["left", "right"]) };
  for (const anchor of ["left", "right"]) {
    const step = { id: "verify", cards: [{ ...text("check", 579, 72), anchor }, text("summary", 440, 135)],
      beats: [{ id: "explain", visuals: ["left", "right"], cards: ["check", "summary"] }] };
    const frame = plan(step, earlier, tv).frames[0]!;
    assert.ok(frame.cards.includes(anchor));
    assert.ok(frame.cards.includes("check"));
    assert.equal(frame.overflow?.reason, "visual");
  }
});

test("a recap keeps the picture it only inherits while that fits, and goes without it rather than shrink", () => {
  const one = plan({ id: "1", cards: [visual("w")], beats: [{ id: "a", visuals: ["w"], cards: [] }] });
  const recap = (width: number, height: number) => ({ id: "2", cards: [text("n", width, height)], beats: [{ id: "b", visuals: ["w"], cards: ["n"], implied: true as const }] });
  const near = plan(recap(440, 100), after(one)).frames[0]!, tall = plan(recap(900, 500), after(one)).frames[0]!;
  assert.deepEqual([[...near.cards].sort(), near.without, near.overflow], [["n", "w"], undefined, undefined]);
  assert.deepEqual([tall.cards, tall.without, tall.overflow], [["n"], 1, undefined]);
});

test("frames are made again for another screen without moving a card", () => {
  const planned = plan({ id: "1", cards: [visual("w"), text("n", 440)], beats: [{ id: "a", visuals: ["w"], cards: [] }, { id: "b", visuals: ["w"], cards: ["n"] }] });
  const phone: PlannerScreen = { width: 390, height: 844, insets: { top: 96, right: 18, bottom: 60, left: 18, focusMargin: 24 }, readingScale: .9, minimumScale: .55, maximumScale: 1.1 };
  const before = structuredClone(planned.rects), { frames } = framesFor(planned.source, planned.rects, phone);
  assert.ok(frames.length >= 1);
  assert.deepEqual(planned.rects, before);
});

/* The planned region on a board: no DOM, sizes given. */
const all = events(), steps = projectTeachingSteps(all);
const [region] = new Set(steps.map((step) => step.regionId));
const sizes = (step: { created: string[] }): MeasuredNodeSizes => Object.fromEntries(step.created.map((id) => [id, last(id) === "w" ? { width: 520, height: 430 } : { width: 240, height: 90 }]));
const measured = Object.assign({}, ...steps.map(sizes)) as MeasuredNodeSizes;
const constraint = (more: Partial<RegionLayoutConstraint> = {}): Record<string, RegionLayoutConstraint> => ({ [region!]: { x: 40, y: 30, flow: "teaching",
  composition: { width: 960, height: 800, insets: { top: 92, right: 28, bottom: 120, left: 28 }, mode: "progressive", readingScale: .9 }, planning: { minimumScale: .72 }, ...more } });
/** Lays out the board after `count` events, given the Steps of the first `delivered`. */
function at(planning: StepPlanning, count: number, delivered = all.length, more: Partial<RegionLayoutConstraint> = {}, grown: MeasuredNodeSizes = {}) {
  const known = projectTeachingSteps(all.slice(0, delivered)).map((step, index) => ({ ...steps[index]!, id: step.id }));
  planning.setSteps(known);
  const board = reduceCanonicalEvents(all.slice(0, count));
  const regions = planning.regions(constraint(more), board, undefined, "", { maximumScale: 1.1, lastResortScale: .55 });
  return computeBoardLayout(board, { ...measured, ...grown }, { regions });
}
const planner = () => new StepPlanning((states) => sizes({ created: Object.keys(states.at(-1)!.nodes) }));

test("a lesson that arrives Step by Step and one delivered whole have the same layout at every moment, and nothing moves", () => {
  const live = planner(), packaged = planner();
  let before: Record<string, Rect> = {};
  for (let count = 2; count <= all.length; count += 1) {
    const one = at(live, count, count), whole = at(packaged, count);
    assert.deepEqual(one.nodes, whole.nodes);
    for (const [id, rect] of Object.entries(before)) assert.deepEqual(one.nodes[id], rect);
    before = one.nodes;
  }
  assert.equal(Object.keys(before).length, 6);
  // Opened at the end, as a restore or a jump does.
  assert.deepEqual(at(planner(), all.length).nodes, before);
  assert.deepEqual(live.diagnostics.fallbacks, []);
});

test("controls dock in the room kept for them; a practice card opens in free space; neither moves a card", () => {
  const w = steps[0]!.created[1]!, plain = { planning: { minimumScale: .72, controls: { [w]: 60 } } };
  const alone = at(planner(), all.length, all.length, plain);
  const docked = at(planner(), all.length, all.length, { ...plain, attachments: [
    { id: "slider", anchorNodeId: w, width: 300, height: 60, kind: "control", ownerNodeId: w },
    { id: "practice", anchorNodeId: w, width: 320, height: 200, kind: "task" }] });
  assert.deepEqual(docked.nodes, alone.nodes);
  apart({ ...docked.nodes, ...docked.attachments });
  assert.equal(docked.attachments.slider!.x, docked.nodes[w]!.x);
});

test("practice and answers on one card stack under it in their order; one with no room there opens beside it", () => {
  const cards = [{ id: "practice", width: 330, height: 180, kind: "task" as const }, { id: "row", width: 330, height: 200, kind: "reflection" as const },
    { id: "total", width: 330, height: 140, kind: "reflection" as const }];
  const on = (anchorNodeId: string) => at(planner(), all.length, all.length, { attachments: cards.map((card) => ({ ...card, anchorNodeId })) });
  // The lowest card has the board under it to itself.
  const free = on("").nodes, bottomOf = (rect: Rect) => rect.y + rect.height;
  const lowest = Object.keys(free).sort((a, b) => bottomOf(free[b]!) - bottomOf(free[a]!))[0]!;
  const open = on(lowest), { practice, row, total } = open.attachments as Record<string, Rect>;
  for (const card of [practice!, row!, total!]) assert.equal(card.x, open.nodes[lowest]!.x);
  assert.ok(bottomOf(open.nodes[lowest]!) < practice!.y && bottomOf(practice!) < row!.y && bottomOf(row!) < total!.y);
  // The first card has others right under it: they stay, and nothing lies over anything.
  const held = on(steps[0]!.created[0]!);
  assert.deepEqual(held.nodes, free);
  apart({ ...held.nodes, ...held.attachments });
});

test("a card that outgrows its room pushes down only what is under it, and is noted", () => {
  const w = steps[0]!.created[1]!, planning = planner();
  const before = at(planning, all.length), grown = { [w]: { width: 520, height: 700 } }, now = at(planning, all.length, all.length, {}, grown);
  apart(now.nodes);
  for (const [id, rect] of Object.entries(now.nodes)) {
    assert.equal(rect.x, before.nodes[id]!.x);
    if (rect.y !== before.nodes[id]!.y) assert.equal(rect.y - before.nodes[id]!.y, 270);
  }
  planning.noteDrift(now, { ...measured, ...grown });
  assert.deepEqual(planning.diagnostics.drift, { [w]: 270 });
});

test("a region that cannot be planned keeps the earlier layout and says why", () => {
  const board = reduceCanonicalEvents(all), regions = constraint();
  const none = planner();
  none.setSteps([]);
  assert.deepEqual(none.regions(regions, board, undefined, "", { maximumScale: 1.1, lastResortScale: .55 }), regions);
  assert.equal(none.diagnostics.fallbacks[0]!.reason, "no-steps");
  const hidden = new StepPlanning(() => undefined);
  hidden.setSteps(steps);
  assert.deepEqual(hidden.regions(regions, board, undefined, "", { maximumScale: 1.1, lastResortScale: .55 }), regions);
  assert.equal(hidden.diagnostics.fallbacks[0]!.reason, "unmeasurable");
  assert.deepEqual(hidden.diagnostics.steps, [], "a fallback is no planned Step");
  // Without `planning` nothing is asked and nothing changes.
  const { planning: _planning, ...before } = regions[region!]!;
  const untouched = { [region!]: before };
  assert.equal(hidden.regions(untouched, board, undefined, "", { maximumScale: 1.1, lastResortScale: .55 }), untouched);
});

const limits = { maximumScale: 1.1, lastResortScale: .55 };
test("projection failure is cached, leaves playback intact and reports a fallback", () => {
  const session = new BrowserLessonSession(events(), { load: () => undefined, save: () => undefined, remove: () => undefined }, "test");
  const op = session.operations[0]!;
  let calls = 0;
  const original = Object.getOwnPropertyDescriptor(op, "action");
  Object.defineProperty(op, "action", { configurable: true, get() { calls++; throw new Error("projection failed"); } });
  assert.equal(session.teachingSteps, "projection-error");
  if (original) Object.defineProperty(op, "action", original);
  else delete op.action;
  assert.equal(session.teachingSteps, "projection-error");
  assert.equal(calls, 1);
  const view = planner(), regions = constraint();
  view.setSteps(session.teachingSteps);
  assert.deepEqual(view.regions(regions, reduceCanonicalEvents(all), undefined, "", limits), regions);
  assert.equal(view.diagnostics.fallbacks[0]!.reason, "projection-error");
  assert.ok(session.advance());
});

test("oversized Steps and thrown measurements fall back without retrying on every render", () => {
  const board = reduceCanonicalEvents(all), regions = constraint();
  let calls = 0;
  const view = new StepPlanning(() => { calls++; throw new Error("no DOM"); });
  view.setSteps([{ ...steps[0]!, created: Array(17).fill(steps[0]!.created[0]!) }]);
  assert.deepEqual(view.regions(regions, board, undefined, "", limits), regions);
  assert.equal(view.diagnostics.fallbacks[0]!.reason, "work-limit");
  assert.equal(calls, 0);
  view.setSteps(steps);
  for (let i = 0; i < 3; i++) assert.deepEqual(view.regions(regions, board, undefined, "", limits), regions);
  assert.equal(view.diagnostics.fallbacks[0]!.reason, "measurement-error");
  assert.equal(calls, 1);
});

test("a failed background plan leaves the current Step in place until the failing Step is reached", () => {
  let failures = 0;
  const view = new StepPlanning((states) => {
    if (states === steps[1]!.states) { failures++; throw new Error("failed lookahead"); }
    return sizes({ created: Object.keys(states.at(-1)!.nodes) });
  });
  view.setSteps(steps);
  const first = reduceCanonicalEvents(all.slice(0, 2)), regions = constraint();
  const before = view.regions(regions, first, undefined, "", limits);
  assert.equal(before[region!]!.planned?.length, 1);
  assert.equal(view.prepareNext(regions, "", limits), false);
  assert.equal(view.diagnostics.fallbacks[0]!.reason, "measurement-error");
  assert.deepEqual(view.regions(regions, first, undefined, "", limits), before);
  assert.deepEqual(view.regions(regions, reduceCanonicalEvents(all), undefined, "", limits), regions);
  assert.equal(failures, 1);
});

test("a candidate near an older widget must clear cards beyond the search window", () => {
  const screen = { ...desktop, width: 375, height: 667, insets: { top: 92, bottom: 120, left: 28, right: 28 } };
  const placed = Object.fromEntries(["one", "two", "three"].map((id, i) => [id, { x: 0, y: i * 502, width: 520, height: 430 }]));
  const board = { ...empty, placed, visuals: new Set(Object.keys(placed)), obstacles: [{ x: 540, y: 0, width: 500, height: 1500 }] };
  const next = plan({ id: "4", cards: [text("note")], beats: [{ id: "b", visuals: ["one"], cards: ["note"] }] }, board, screen);
  apart({ ...placed, ...next.rects });
});

test("lookahead never expands the visible layout or displaces a practice card or another region", () => {
  const lesson = { ...authored, steps: [
    { key: "one", purpose: "Show", beats: [beat("a", widget("w", start))] },
    { key: "two", purpose: "Add", beats: [beat("b", widget("w2", under("w")))] },
  ] };
  const program = events(lesson), projected = projectTeachingSteps(program);
  const board = reduceCanonicalEvents(program.slice(0, 2)), w = projected[0]!.created[0]!;
  const view = planner();
  view.setSteps(projected);
  const regions = constraint({ attachments: [{ id: "practice", anchorNodeId: w, kind: "task", width: 300, height: 180 }] });
  const current = () => view.regions(regions, board, projected[0]!.id, "", limits);
  const before = current();
  const layout = (constraints: typeof regions) => computeBoardLayout(board, measured, { regions: constraints });
  const first = layout(before);
  view.prepareNext(regions, "", limits);
  assert.ok(view.diagnostics.steps.at(-1)!.ahead);
  assert.equal(before[region!]!.planned!.length, 1, "published plans are snapshots");
  assert.deepEqual(layout(current()), first);
  const other = { ...board.nodes[w]!, id: "other", region_id: "other" };
  board.nodes.other = other;
  const multi = { other: { x: 40, y: 720, flow: "teaching" as const }, ...constraint() };
  const render = (state: typeof board) => computeBoardLayout(state, { ...measured, other: { width: 520, height: 430 } },
    { regions: view.regions(multi, state, undefined, "", limits) });
  const shown = render(board);
  assert.deepEqual(shown.nodes[w], first.nodes[w]);
  const later = reduceCanonicalEvents(program);
  later.nodes.other = other;
  const expanded = render(later);
  assert.deepEqual(expanded.nodes[w], shown.nodes[w]);
  assert.deepEqual(expanded.nodes.other, shown.nodes.other);
  apart(expanded.nodes);
});

test("a planned replacement shares the handwriting's room in learner-taught-slope-v2", () => {
  const program = readFileSync("examples/learner-taught-slope-v2/lesson.canonical.jsonl", "utf8").trim().split("\n").map(line => JSON.parse(line) as CanonicalEvent);
  const projected = projectTeachingSteps(program), step = projected[0]!;
  const view = new StepPlanning(() => sizes(step));
  view.setSteps(projected);
  const ink = step.created.find(id => last(id) === "ink-fraction")!, neat = step.created.find(id => last(id) === "neat-fraction")!;
  const render = (state: TeachingStep["end"]) => {
    const board = visibleBoard(state);
    const regions = view.regions({ [step.regionId]: constraint()[region!]! }, board, step.id, "", limits);
    return computeBoardLayout(board, sizes(step), { regions });
  };
  const before = render(step.states.find(state => state.nodes[ink] && !state.nodes[neat])!);
  const after = render(step.end);
  assert.equal(before.reserved![neat], undefined, "no separate space for the replacement");
  assert.deepEqual(after.nodes[neat], before.nodes[ink]);
  assert.deepEqual(after.reserved![neat], after.reserved![ink]);
});

test("a hide action drops the picture from that Beat and any inherited recap", () => {
  const lesson = { ...authored, lesson: { ...authored.lesson, mode: "learner_taught", author: {
    kind: "learner", learner_ref: "learner:demo-riley", presented_by: { avatar_ref: "avatar:owl", voice_ref: "voice:learner-bright-2" },
  } }, steps: [
    { key: "one", purpose: "Show", beats: [beat("a", widget("w", start))] },
    { key: "two", purpose: "Hide", beats: [beat("b", { do: "hide", target: "w" }, note("n", "Done", start))] },
    { key: "three", purpose: "Recall", beats: [beat("c", note("end", "Remember", under("n")))] },
  ], close: { summary: "Done", focus: ["end"] } };
  const projected = projectTeachingSteps(events(lesson));
  assert.deepEqual(projected.flatMap(step => step.beats.map(item => item.visuals.map(last))), [["w"], [], []]);
});

test("planned cards, controls and their camera reservations honor world-space ink pins", () => {
  const w = steps[0]!.created[1]!;
  const pin = { x: 750, y: 220, width: 520, height: 430 };
  const slider = { x: 750, y: 658, width: 520, height: 60 };
  const pinned = structuredClone({ nodes: { [w]: pin }, attachments: { slider } });
  const result = at(planner(), all.length, all.length, {
    pinned, attachments: [{ id: "slider", anchorNodeId: w, kind: "control", width: 520, height: 60 }],
  });
  assert.deepEqual(result.nodes[w], pin);
  assert.deepEqual(result.attachments.slider, slider);
  assert.deepEqual(result.reserved![w], { ...pin, height: 498 });
  assert.deepEqual(pinned, { nodes: { [w]: pin }, attachments: { slider } });
  apart({ ...result.nodes, ...result.attachments });
});

test("narrow screens and invalid minimum scales always give finite positive sizes", () => {
  const step = { id: "1", cards: [text("note")], beats: [{ id: "a", visuals: [], cards: ["note"] }] };
  for (const width of [60, 0, 390]) for (const minimumScale of [.55, 0, -1, NaN]) {
    const screen = { ...desktop, width, minimumScale };
    const result = plan(step, empty, screen);
    const rect = result.rects.note!;
    assert.ok(Number.isFinite(rect.width) && rect.width > 0);
    assert.ok(Number.isFinite(result.scale) && result.scale > 0);
  }
});

test("an oversized visual reports overflow at the last-resort floor on a landscape phone", () => {
  const screen = { ...desktop, width: 844, height: 390, minimumScale: .55, insets: { top: 92, bottom: 120 } };
  const planned = plan({ id: "1", cards: [visual("w")], beats: [{ id: "a", visuals: ["w"], cards: [] }] }, empty, screen);
  assert.equal(planned.scale, .55);
  assert.ok(planned.frames[0]!.overflow);
});

test("a future focus-only Step cannot supply a frame until playback reaches it", () => {
  const program = events({ ...authored, steps: [
    { key: "one", purpose: "Show", beats: [beat("a", widget("w", start))] },
    { key: "two", purpose: "Recall", beats: [beat("b", { do: "focus", targets: ["w"], intent: "look_back" })] },
  ] });
  const view = planner(), projected = projectTeachingSteps(program);
  view.setSteps(projected);
  const board = reduceCanonicalEvents(program.slice(0, 2));
  const render = (index: number) => {
    const regions = view.regions(constraint(), board, projected[index]!.id, "", limits);
    return computeBoardLayout(board, measured, { regions });
  };
  const layout = render(0);
  view.prepareNext(constraint(), "", limits);
  assert.deepEqual(view.frames(region!, layout, desktop).map(frame => frame.step), [projected[0]!.id]);
  assert.deepEqual(view.frames(region!, render(1), desktop).map(frame => frame.step), projected.map(step => step.id));
});
