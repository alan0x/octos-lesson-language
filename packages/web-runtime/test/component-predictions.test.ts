// A held-back answer on the native math cards (decision 0049 §4, amendment 1): while the lesson waits for a prediction no
// control, step or readout gives it away; the lesson's own sets still play; the card is the learner's again once the
// lesson shows the answer or ends. Cards whose `reveal` is off but which ask for the learner's hand are never fixed.
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAuthoringLesson, type AuthoringLesson, type ComponentCardState } from "../../core/src/index.js";
import { componentControlModels } from "../src/component-cards.js";
import { BrowserLessonSession, type PlaybackStore } from "../src/runtime.js";

type Value = number | boolean | string;
type Change = [path: string, value: Value];

const store = (): PlaybackStore => ({
  load: () => undefined, save: () => {}, remove: () => {}, loadStudentOperations: () => undefined, saveStudentOperations: () => {}, removeStudentOperations: () => {},
  loadStudentTaskProgress: () => undefined, saveStudentTaskProgress: () => {}, removeStudentTaskProgress: () => {},
} as unknown as PlaybackStore);
const sets = (key: string, ...changes: Change[]) => ({ key, say: "Look.", actions: changes.map(([path, value]) => ({ do: "set", target: `card.${path}`, value })) });
/** A beat that leaves the card alone. */
const talk = (key: string) => ({ key, say: "Look.", actions: [{ do: "write", as: `${key}-note`, kind: "text", role: "explanation", content: { text: "A note." }, place: { relation: "below", anchor: "card" } }] });
const lesson = (component: string, args: Record<string, unknown>, beats: unknown[] = [], tasks: unknown[] = []): AuthoringLesson => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "en-US", title: "T", goals: ["G"], ...(tasks.length ? { tasks } : {}) },
  steps: [{ key: "s", purpose: "P", beats: [
    { key: "b", say: "What do you think?", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content: { component: `math/${component}@1`, args }, place: { relation: "new_region" } }] },
    ...beats,
  ] }],
  close: { summary: "Done.", focus: ["card"] },
} as unknown as AuthoringLesson);

const open = (name: string, authored: AuthoringLesson, reducedMotion = true) => {
  const session = new BrowserLessonSession(normalizeAuthoringLesson(authored, { lessonId: name, boardId: "b", baseRevision: 0, regionIntent: "new_topic" }), store(), name, { reducedMotion });
  const nodes = () => session.projection.board?.nodes ?? {};
  const id = () => Object.keys(nodes()).find((key) => nodes()[key]!.kind === "component")!;
  const card = () => nodes()[id()]!.content as unknown as ComponentCardState;
  return {
    session, id, card,
    to: (beat: number) => session.seekToBeat(session.outline[0]!.beats[beat]!.id),
    end: () => { for (let index = 0; index < 80 && session.projection.status !== "completed"; index += 1) session.advance(); assert.equal(session.projection.status, "completed"); },
    change: ([path, value]: Change) => session.changeStudentParameter(id(), path, value, "mouse"),
    models: () => componentControlModels(session.projection.board!, { locked: (node) => session.lockedComponentCards.includes(node) }).filter((model) => !model.hidden),
  };
};
type Opened = ReturnType<typeof open>;

/** Each card as the grade 4 lessons ask with it: `gives` would write the answer or its working, `moves` changes the question. */
const ASKS: Array<{ name: string; component: string; args: Record<string, unknown>; gives: Change[]; moves: Change; masked: string[]; step?: Change }> = [
  { name: "a protractor to read", component: "protractor", args: { question: "measure", angle: 60, scale: "both" }, gives: [], moves: ["angle", 59], masked: ["angle"] },
  {
    name: "a ratio table", component: "ratio_table", gives: [["show_factors", true]], moves: ["rows.r1.value", 25], masked: [], step: ["shown", 2],
    args: { quantities: [{ name: "r1", base: 12 }, { name: "r2", base: 1740 }], rows: [{ name: "r1", value: 24, of: 1 }, { name: "r2", value: 48, of: 1 }], shown: 1, show_factors: false },
  },
  { name: "equal jumps to count", component: "number_line_skips", args: { unknown: "count", start: "0", size: "60", end: "240" }, gives: [], moves: ["end", 239], masked: [] },
  {
    name: "a path whose end is asked", component: "number_line_steps", gives: [["shown", 1], ["shown", 2]], moves: ["start", 4.99], masked: [], step: ["shown", 2],
    args: { unknown: "end", start: "5", moves: [{ name: "m1", by: "-1" }, { name: "m2", by: "-0.36" }], shown: 0 },
  },
  { name: "a path whose move is asked", component: "number_line_steps", args: { unknown: "move", start: "8", end: "12" }, gives: [], moves: ["start", 7], masked: [] },
  {
    name: "points to put in order", component: "number_line_points", gives: [], moves: ["values.r2.value", 0.39], masked: [],
    args: { values: [{ name: "r1", value: "0.34", label: "A" }, { name: "r2", value: "0.38", label: "B" }, { name: "r3", value: "0.40", label: "C" }], show: "order", zoom: true },
  },
  {
    name: "a quotient on the area model", component: "area_model", gives: [["cells", 1], ["cells", 2]], moves: ["cells", 1], masked: ["cells"], step: ["cells", 2],
    args: { question: "side", first: [{ name: "r1", coefficient: 28 }], area: [{ name: "r1", coefficient: 197 }], view: "grid", cells: 0 },
  },
  {
    name: "a product on the area model", component: "area_model", gives: [["cells", 2]], moves: ["first_split", 9], masked: [], step: ["cells", 1],
    args: { question: "product", first: [{ name: "r1", coefficient: 10 }, { name: "r2", coefficient: 2 }], second: [{ name: "r1", coefficient: 25 }], cells: 0 },
  },
  { name: "a missing part", component: "part_whole", args: { given: "whole_and_part", whole: 85, part: 38, layout: "bar", show_facts: false }, gives: [["show_facts", true]], moves: ["part", 39], masked: [] },
  { name: "unit bars", component: "unit_bars", args: { bars: [{ name: "r1", units: 1 }, { name: "r2", units: 3 }], given: "total", value: 48 }, gives: [], moves: ["value", 49], masked: [] },
  {
    name: "a balance to solve", component: "balance", gives: [["step", 1], ["divided", true]], moves: ["value", 5], masked: [],
    args: { question: "solve", left_boxes: 4, left_units: 0, left_groups: 1, right_boxes: 0, right_units: 0, right_groups: 1, right_blocks: [{ name: "r1", value: "96" }], letter: "□", step: 0 },
  },
];

/** Nothing the learner can reach is taken, shown or logged. */
const held = (opened: Opened, ask: typeof ASKS[number], at: string) => {
  const { session, id, card, models, change } = opened;
  const before = JSON.stringify(card().derived), logged = session.studentOperations.length;
  assert.deepEqual(session.lockedComponentCards, [id()], at);
  assert.ok(models().length > 0 && models().every((model) => model.disabled), `${at}: greyed, never gone`);
  assert.deepEqual(models().filter((model) => model.masked && model.valueText === "?").map((model) => model.path), ask.masked, at);
  for (const each of [["reveal", true], ...ask.gives, ask.moves] as Change[]) assert.equal(change(each), undefined, `${at}: ${each[0]}`);
  assert.equal(session.studentCardLive(id()), false, at);
  assert.deepEqual([JSON.stringify(card().derived), session.studentOperations.length], [before, logged], `${at}: the picture stands`);
};
/** Every control answers again, with its readout. */
const free = (opened: Opened, at: string) => {
  assert.deepEqual(opened.session.lockedComponentCards, [], at);
  assert.ok(opened.models().some((model) => !model.disabled) && opened.models().every((model) => !model.masked), at);
};

for (const ask of ASKS) {
  const args = { ...ask.args, reveal: false };

  test(`${ask.name}: held until the lesson shows the answer, then the learner's; held again on a step back`, () => {
    const opened = open(`show-${ask.name}`, lesson(ask.component, args, [sets("show", ["reveal", true]), talk("after")]));
    const { card, change, to } = opened;
    to(0); held(opened, ask, "asked");
    const asked = structuredClone(card().args);
    to(1); free(opened, "shown");
    assert.equal(card().args.reveal, true);
    assert.ok(change(ask.moves), "the learner explores");
    // Hidden by hand is not the lesson's question: the card stays free, and the answer can be shown again.
    assert.ok(change(["reveal", false]));
    free(opened, "hidden by the learner");
    assert.ok(change(["reveal", true]));
    to(0); held(opened, ask, "stepped back");
    assert.deepEqual(card().args, asked, "the lesson's own values again");
  });

  test(`${ask.name}: held while the lesson plays and while it is paused`, (context) => {
    context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
    const opened = open(`play-${ask.name}`, lesson(ask.component, args, [talk("wait"), sets("show", ["reveal", true])]), false);
    const { session } = opened;
    session.play();
    for (let index = 0; index < 400 && !session.lockedComponentCards.length; index += 1) context.mock.timers.tick(50);
    held(opened, ask, "playing");
    session.pause(); held(opened, ask, "paused");
    session.play();
    for (let index = 0; index < 4000 && session.lockedComponentCards.length; index += 1) context.mock.timers.tick(50);
    session.pause();
    assert.equal(opened.card().args.reveal, true, "the lesson's own set opens it");
    free(opened, "shown in playback");
  });

  test(`${ask.name}: a lesson that ends unanswered leaves the card to the learner`, () => {
    const opened = open(`end-${ask.name}`, lesson(ask.component, args));
    opened.end();
    free(opened, "over");
    assert.ok(opened.change(["reveal", true]));
    assert.equal(opened.card().args.reveal, true);
  });

  if (ask.step) test(`${ask.name}: the lesson's own step plays, and the answer is still held`, () => {
    const opened = open(`step-${ask.name}`, lesson(ask.component, args, [sets("step", ask.step!), sets("show", ["reveal", true])]));
    opened.to(1);
    assert.equal(opened.card().args[ask.step![0]], ask.step![1]);
    held(opened, ask, "stepped");
  });
}

test("asking for the order clears a learner's reveal, while an ordinary set keeps it", () => {
  const ask = ASKS.find((ask) => ask.component === "number_line_points")!;
  const opened = open("ask-order", lesson(ask.component, { ...ask.args, show: "none", reveal: false }, [
    sets("move", ["values.r1.value", "0.33"]), sets("ask", ["show", "order"]),
  ]));
  const { session, card, change } = opened;
  opened.to(0);
  assert.ok(change(["reveal", true]));
  while (card().args.values[0].value !== 0.33) assert.ok(session.advance());
  free(opened, "points only");
  assert.equal(card().args.reveal, true);
  assert.deepEqual(card().moved, ["reveal"]);
  while (card().args.show !== "order") assert.ok(session.advance());
  assert.equal(card().derived.caption, "?");
  assert.deepEqual(card().args, card().lesson_args);
  assert.deepEqual(card().moved, []);
  held(opened, ask, "order asked");
});

test("hiding the balance solution returns a learner's last step to the lesson's equation", () => {
  const ask = ASKS.find((ask) => ask.component === "balance")!;
  const opened = open("ask-balance", lesson(ask.component, { ...ask.args, reveal: true }, [sets("ask", ["reveal", false])]));
  const { session, card, change } = opened;
  opened.to(0);
  assert.ok(change(["step", 1]));
  assert.equal(card().derived.step.equation, "□ = 24");
  while (card().args.reveal !== false) assert.ok(session.advance());
  assert.equal(card().derived.step.equation, "4□ = 96");
  assert.deepEqual(card().args, card().lesson_args);
  assert.deepEqual(card().moved, []);
  held(opened, ask, "solution asked");
});

test("pausing the last balance step keeps the prediction locked until the animation finishes", (context) => {
  context.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const ask = ASKS.find((ask) => ask.component === "balance")!;
  const opened = open("pause-balance", lesson(ask.component, { ...ask.args, reveal: false }, [sets("divide", ["step", 1]), talk("after")]), false);
  const { session, card } = opened;
  while (session.currentOperation?.action?.op !== "lesson.parameter.set") assert.ok(session.advance());
  session.play();
  context.mock.timers.tick(100);
  session.pause();
  assert.equal(card().lesson_args.step, 1);
  assert.equal(card().derived.step.equation, "4□ = 96");
  held(opened, ask, "paused before division");
  assert.equal(session.studentOperations.length, 0);
  // Integer steps round to the next equation before the animation itself finishes.
  session.play();
  for (let index = 0; index < 400 && card().args.step === 0; index += 1) context.mock.timers.tick(16);
  session.pause();
  assert.equal(card().derived.step.equation, "□ = 24");
  held(opened, ask, "paused while the final step is still animating");
  session.play();
  for (let index = 0; index < 400 && session.lockedComponentCards.length; index += 1) context.mock.timers.tick(16);
  session.pause();
  assert.equal(card().derived.step.equation, "□ = 24");
  free(opened, "division finished");
  assert.ok(opened.change(["reveal", true]));
});

test("a balance is held only until the lesson has drawn its last step: the solution is then on the card", () => {
  const { args } = ASKS.find((ask) => ask.component === "balance")!;
  const opened = open("balance-last", lesson("balance", { ...args, reveal: false }, [sets("divide", ["step", 1]), talk("after")]));
  opened.to(0); assert.equal(opened.session.lockedComponentCards.length, 1);
  opened.to(1); free(opened, "the last step");
});

/** `reveal` off, and the hand on the card is the lesson's own activity, or nothing is asked. */
const HANDS: Array<{ name: string; component: string; args: Record<string, unknown>; move: Change }> = [
  { name: "an angle to draw", component: "protractor", args: { question: "draw", angle: 75, arm: 0, reveal: false }, move: ["arm", 40] },
  { name: "points alone", component: "number_line_points", args: { values: [{ name: "r1", value: "258" }, { name: "r2", value: "269" }], show: "none", reveal: false }, move: ["values.r1.value", 260] },
  { name: "a weight to try", component: "balance", args: { question: "missing", left_boxes: 0, left_units: 7, left_groups: 1, right_boxes: 1, right_units: 5, right_groups: 1, letter: "□", reveal: false }, move: ["value", 3] },
  { name: "a bond with no reveal written", component: "part_whole", args: { given: "parts", parts: [{ name: "r1", value: 6 }, { name: "r2", value: 4 }] }, move: ["parts.r1.value", 7] },
  { name: "bars with no reveal written", component: "unit_bars", args: { bars: [{ name: "r1", units: 5 }], given: "total", value: 40, shaded: 2 }, move: ["shaded", 3] },
];
for (const hand of HANDS) test(`${hand.name}: the learner's throughout the lesson`, () => {
  const opened = open(`hand-${hand.name}`, lesson(hand.component, hand.args, [talk("on")]));
  opened.to(0);
  free(opened, "during the lesson");
  assert.ok(opened.change(hand.move));
  assert.ok(opened.change(["reveal", true]));
});

test("practice on a card whose answer the lesson never showed is open and judged as before", () => {
  const opened = open("practice", lesson("number_line_skips", { unknown: "count", start: "0", size: "60", end: "240", reveal: false }, [], [{
    as: "size", prompt: "Make each jump 80.", availability: { kind: "after_lesson" }, hints: ["Bigger jumps."],
    allowed_operations: [{ kind: "parameter_change", node: "card", parameter: "size" }], completion: { kind: "component_target", node: "card", parameter: "size", value: 80 },
  }]));
  opened.end();
  assert.equal(opened.session.studentTasks[0]!.available, true);
  assert.ok(opened.change(["size", 80]));
  assert.equal(opened.session.studentTasks[0]!.status, "succeeded");
});
