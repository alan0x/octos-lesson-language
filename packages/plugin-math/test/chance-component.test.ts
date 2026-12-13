// The chance card as a component (decision 0043 §1): every row of its free table (FREE-TABLE.md "## chance"), each
// question, the event's rules on numbers, the written probability (fraction, decimal, percent, likelihood word), the
// frame and the card's size never following a learner's control, the limits (greyed, never hidden), the draw tap, the
// fixed run of trials, and the answer ? until reveal, also in what the view draws.
import test from "node:test";
import assert from "node:assert/strict";
import {
  adjustableAddresses, applyLearnerSet, callComponent, componentCardFacts, learnerCanSet, parameterLimits, planLessonSet,
  type ComponentCardState, type JsonObject,
} from "../../core/src/index.js";
import {
  CHANCE_COMPONENT, CHANCE_LIMITS, chanceProbabilityOf, chanceRun, chanceShareLine, planCounters, renderCounters,
  type ChancePicture, type ChancePlan, type CountersPicture,
} from "../src/index.js";
import { CHANCE_WORDS, chanceAnswer } from "../src/chance-view.js";

const ID = "math/chance@1";
const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const call = (args: JsonObject) => callComponent({ component: ID, args }, "content", failing);
const pictureOf = (card: ComponentCardState) => card.derived as unknown as ChancePicture;
const planOf = (card: ComponentCardState) => planCounters(card.derived as unknown as CountersPicture) as ChancePlan;
const sizeOf = (card: ComponentCardState) => { const plan = planOf(card); return `${plan.width}×${plan.height}`; };
const factsOf = (card: ComponentCardState) => Object.fromEntries(componentCardFacts(card).map((fact) => [fact.name, fact]));
const reasons = (card: ComponentCardState) => (card.settled ?? []).map((record) => record.reason);
const fill = (source: string, values: Record<string, string | number> = {}) => source.replace(/\{(\w+)\}/g, (token, name: string) => (values[name] == null ? token : String(values[name])));
const answerOf = (card: ComponentCardState) => chanceAnswer(fill, pictureOf(card));

const DIE = [1, 2, 3, 4, 5, 6].map((n) => ({ label: String(n), number: n }));
const die = (more: JsonObject = {}): JsonObject => ({ question: "probability", device: "die", outcomes: DIE, ...more });
const BAG = [{ label: "red", colour: "red", count: 3, event: true }, { label: "blue", colour: "blue", count: 5 }];
const bag = (more: JsonObject = {}, outcomes: JsonObject[] = BAG): JsonObject => ({ question: "draw", device: "bag", outcomes, ...more });
const SPINNERS = [{ label: "A", count: 3, event: true }, { label: "B", count: 5 }, { label: "A", count: 1, event: true, device: 2 }, { label: "B", count: 1, device: 2 }];

/** Just enough SVG DOM to draw a card and read back its elements, classes, attributes and words. */
class FakeNode {
  children: FakeNode[] = [];
  attributes = new Map<string, string>();
  dataset: Record<string, string> = {};
  textContent = "";
  constructor(readonly tagName: string) {}
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  append(...nodes: FakeNode[]): void { this.children.push(...nodes); }
  all(): FakeNode[] { return this.children.flatMap((child) => [child, ...child.all()]); }
  classes(): string[] { return (this.getAttribute("class") ?? "").split(" ").filter(Boolean); }
}
function drawn(card: ComponentCardState, live = false): FakeNode {
  const globals = globalThis as unknown as Record<string, unknown>;
  const saved = globals.document;
  globals.document = { createElementNS: (_ns: string, name: string) => new FakeNode(name) };
  try {
    const parent = new FakeNode("div");
    renderCounters(parent as unknown as HTMLElement, card.derived as unknown as Record<string, unknown>, { live });
    return parent.children[0]!;
  } finally { globals.document = saved; }
}
const withClass = (svg: FakeNode, name: string) => svg.all().filter((node) => node.classes().includes(name));
/** Every text and attribute the view drew: what a learner or a screen reader could read. */
const everything = (svg: FakeNode) => svg.all().flatMap((node) => [node.textContent, ...node.attributes.values(), ...Object.values(node.dataset)]).join(" | ");

// --- The written probability ---

test("a probability is written as a fraction in lowest terms, a decimal, a percent and a likelihood word", () => {
  const cases: Array<[number, number, string, string]> = [
    [3, 8, "3/8 = 0.375 = 37.5%", "unlikely"],
    [2, 4, "1/2 = 0.5 = 50%", "even"],
    [1, 3, "1/3 ≈ 0.33 ≈ 33%", "unlikely"],
    [2, 3, "2/3 ≈ 0.67 ≈ 67%", "likely"],
    [1, 16, "1/16 ≈ 0.06 ≈ 6%", "unlikely"],
    [1, 7, "1/7 ≈ 0.14 ≈ 14%", "unlikely"],
    [0, 6, "0 = 0%", "impossible"],
    [6, 6, "1 = 100%", "certain"],
    [5, 8, "5/8 = 0.625 = 62.5%", "likely"],
  ];
  for (const [n, d, line, word] of cases) {
    const p = chanceProbabilityOf(n, d)!;
    assert.equal(p.line, line, `${n}/${d}`);
    assert.equal(p.word, word, `${n}/${d}`);
  }
  assert.equal(chanceProbabilityOf(0, 0), undefined, "nothing to choose from: no probability");
});

// --- The free table, row by row ---

test("free table: probability, no row marked (condition marked): the event is empty, 0, impossible; fact", () => {
  const card = call(die());
  const facts = factsOf(card);
  assert.equal(facts.probability!.text, "0");
  assert.equal(facts.likelihood!.text, "impossible");
  assert.equal(facts.unmarked!.text, "no outcome is marked");
  assert.ok(reasons(card).some((reason) => /no outcome is marked/u.test(reason)));
  assert.equal(answerOf(card), fill(CHANCE_WORDS.answer, { line: "0 = 0%", word: CHANCE_WORDS.impossible }));
});

test("free table: probability, every row marked: 1, certain", () => {
  const card = call(die({ outcomes: DIE.map((row) => ({ ...row, event: true })) }));
  assert.equal(factsOf(card).probability!.text, "1");
  assert.equal(factsOf(card).likelihood!.text, "certain");
  assert.equal(factsOf(card).unmarked, undefined);
});

test("free table: a rule and a row with no number: that row is outside the event; the fact lists it", () => {
  const card = call(die({ outcomes: [...DIE.slice(0, 5), { label: "star" }], condition: "even" }));
  const facts = factsOf(card);
  assert.equal(facts.no_number!.text, "star");
  assert.equal(facts.event!.text, "2, 4");
  assert.equal(facts.probability!.text, "1/3");
  assert.equal(pictureOf(card).devices[0]!.outcomes[5]!.event, false);
});

test("free table: a rule that compares with a number, none given: no outcome meets it, 0; the fact says so", () => {
  for (const condition of ["at_least", "at_most", "more_than", "less_than", "equal", "multiple_of"]) {
    const card = call(die({ condition }));
    assert.equal(factsOf(card).probability!.text, "0", condition);
    assert.ok(factsOf(card).rule_without_number, condition);
  }
});

test("free table: a rule and rows also marked: the rule decides; fact: the marks are not used", () => {
  const card = call(die({ outcomes: DIE.map((row) => ({ ...row, event: row.number === 1 })), condition: "at_least", number: 5 }));
  assert.equal(factsOf(card).event!.text, "5, 6");
  assert.equal(factsOf(card).probability!.text, "1/3");
  assert.equal(factsOf(card).marks_unused!.text, "the marks are not used");
});

test("free table: compare with no device 2 row is refused (empty required content); so is one with no device 1 row", () => {
  assert.throws(() => call({ question: "compare", device: "spinner", outcomes: SPINNERS.slice(0, 2) }), /second device's outcomes/u);
  assert.throws(() => call({ question: "compare", device: "spinner", outcomes: SPINNERS.slice(2) }), /first device's outcomes/u);
  // A required list with too few rows is core's refusal, as on every card.
  assert.throws(() => call(die({ outcomes: DIE.slice(0, 1) })), /2 to 24 rows/u);
});

test("free table: compare with second_device absent: the second device is the first's kind; given, its own", () => {
  const same = call({ question: "compare", device: "spinner", outcomes: SPINNERS });
  assert.deepEqual(pictureOf(same).devices.map((device) => device.kind), ["spinner", "spinner"]);
  const other = call({ question: "compare", device: "spinner", second_device: "bag", outcomes: SPINNERS });
  assert.deepEqual(pictureOf(other).devices.map((device) => device.kind), ["spinner", "bag"]);
});

test("free table: not compare with device 2 rows: one device with every row; fact: only compare has a second device", () => {
  const card = call({ question: "probability", device: "spinner", outcomes: SPINNERS });
  assert.equal(pictureOf(card).devices.length, 1);
  assert.equal(pictureOf(card).devices[0]!.outcomes.length, 4);
  assert.equal(factsOf(card).probability!.text, "2/5");
  assert.equal(factsOf(card).one_device!.text, "only compare has a second device");
  const second = call({ question: "probability", device: "spinner", second_device: "die", outcomes: SPINNERS.slice(0, 2) });
  assert.ok(reasons(second).some((reason) => /second_device is not used/u.test(reason)));
});

test("free table: draw with no row drawn: the bag before any draw; the learner draws", () => {
  const card = call(bag());
  const picture = pictureOf(card);
  assert.deepEqual(picture.draw, { out: 0, left: 8 });
  assert.equal(factsOf(card).drawn!.text, "none");
  assert.equal(factsOf(card).probability!.text, "3/8");
  assert.deepEqual(picture.devices[0]!.outcomes.map((outcome) => outcome.tap), [true, true]);
});

test("free table: draw with drawn above a row's count: taken down to the count; fact", () => {
  const card = call(bag({}, [{ label: "red", count: 3, event: true, drawn: 9 }, { label: "blue", count: 5, drawn: 1 }]));
  assert.equal(factsOf(card).drawn_capped!.text, "red: 3");
  assert.equal(factsOf(card).drawn!.text, "red: 3, blue: 1");
  assert.equal(factsOf(card).probability!.text, "0");
  assert.equal(factsOf(card).bag_after!.text, "a bag of 4 counters; red: 0, blue: 4");
  assert.deepEqual(pictureOf(card).devices[0]!.outcomes.map((outcome) => [outcome.drawn, outcome.left, outcome.tap]), [[3, 0, false], [1, 4, true]]);
});

test("free table: draw on a spinner, die or coin: drawn as probability; fact: only a bag's counters are taken out", () => {
  for (const device of ["spinner", "die", "coin"]) {
    const card = call({ question: "draw", device, outcomes: [{ label: "A", event: true, drawn: 1 }, { label: "B" }] });
    assert.equal(pictureOf(card).question, "probability", device);
    assert.equal(pictureOf(card).draw, undefined, device);
    assert.equal(factsOf(card).draw_not_bag!.text, "only a bag's counters are taken out", device);
    assert.equal(factsOf(card).probability!.text, "1/2", device);
    const taken = adjustableAddresses(CHANCE_COMPONENT, card.args).find((address) => address.row?.field.name === "taken")!;
    assert.equal(parameterLimits(CHANCE_COMPONENT, card, taken.path)?.disabled, true, `${device}: Draw greyed`);
  }
});

test("free table: trials on any device: the run is a pure function of the device's rows, 200 results", () => {
  for (const device of ["spinner", "bag", "die", "coin"]) {
    const args = { question: "trials", device, outcomes: [{ label: "A", count: 2, event: true }, { label: "B", count: 3 }] };
    const run = chanceRun(args);
    assert.equal(run.length, CHANCE_LIMITS.run, device);
    assert.deepEqual(chanceRun({ ...args, trials: 150, reveal: false, title: "Spin", condition: "marked" }), run, `${device}: the learner's values, the reveal and the title leave the run`);
    assert.deepEqual(chanceRun(structuredClone(args)), run, `${device}: the same rows, the same run`);
    assert.ok(run.every((index) => index === 0 || index === 1), device);
  }
  // Another device's rows, another run.
  const one = chanceRun({ question: "trials", device: "spinner", outcomes: [{ label: "A", count: 2 }, { label: "B", count: 3 }] });
  const two = chanceRun({ question: "trials", device: "spinner", outcomes: [{ label: "A", count: 3 }, { label: "B", count: 2 }] });
  assert.notDeepEqual(one, two);
});

test("free table: a die with other than 6 faces (the sum of counts): drawn with that many, stated as a fact", () => {
  const card = call({ question: "probability", device: "die", outcomes: [{ label: "1", number: 1, count: 2, event: true }, { label: "2", number: 2, count: 2 }] });
  assert.equal(factsOf(card).die_faces!.text, "a die with 4 faces");
  assert.equal(factsOf(card).probability!.text, "1/2");
  assert.equal(factsOf(call(die())).die_faces, undefined);
});

test("free table: a coin with other than 2 sides: the first two drawn; the fact names the rows not drawn", () => {
  const card = call({ question: "probability", device: "coin", outcomes: [{ label: "heads", event: true }, { label: "tails" }, { label: "edge" }] });
  assert.equal(pictureOf(card).devices[0]!.outcomes.length, 2);
  assert.equal(factsOf(card).coin_rows!.text, "edge not drawn");
  assert.equal(factsOf(card).probability!.text, "1/2");
  // A coin's side is one side, whatever its count.
  const counted = call({ question: "probability", device: "coin", outcomes: [{ label: "heads", count: 3, event: true }, { label: "tails" }] });
  assert.equal(factsOf(counted).probability!.text, "1/2");
  assert.ok(reasons(counted).some((reason) => /count is not used/u.test(reason)));
});

test("free table: colour absent: colours by row place from a fixed palette, skipping the colours rows state", () => {
  const card = call({ question: "probability", device: "bag", outcomes: [{ label: "a" }, { label: "b", colour: "red" }, { label: "c" }, { label: "d" }] });
  assert.deepEqual(pictureOf(card).devices[0]!.outcomes.map((outcome) => outcome.colour), ["blue", "red", "green", "yellow"]);
  assert.deepEqual(pictureOf(call(die())).devices[0]!.outcomes.map((outcome) => outcome.colour), ["red", "blue", "green", "yellow", "purple", "orange"]);
});

// --- The event's rules on numbers ---

test("the rules on numbers: even, odd and multiple_of with minus numbers and 0; prime from 2; each comparison", () => {
  const numbers = [-4, -3, -1, 0, 1, 2, 3, 9, 10];
  const outcomes = numbers.map((n) => ({ label: `n${n}`, number: n }));
  const eventOf = (condition: string, number?: number) => pictureOf(call({ question: "probability", device: "spinner", outcomes, condition, ...(number !== undefined ? { number } : {}) })).devices[0]!.outcomes.filter((outcome) => outcome.event).map((outcome) => outcome.number);
  assert.deepEqual(eventOf("even"), [-4, 0, 2, 10]);
  assert.deepEqual(eventOf("odd"), [-3, -1, 1, 3, 9]);
  assert.deepEqual(eventOf("prime"), [2, 3]);
  assert.deepEqual(eventOf("at_least", 3), [3, 9, 10]);
  assert.deepEqual(eventOf("at_most", 0), [-4, -3, -1, 0]);
  assert.deepEqual(eventOf("more_than", 3), [9, 10]);
  assert.deepEqual(eventOf("less_than", -1), [-4, -3]);
  assert.deepEqual(eventOf("equal", 9), [9]);
  assert.deepEqual(eventOf("multiple_of", 3), [-3, 0, 3, 9]);
  assert.deepEqual(eventOf("multiple_of", -2), [-4, 0, 2, 10]);
  assert.deepEqual(eventOf("multiple_of", 0), [0], "a multiple of 0 is only 0");
  // A number with a rule that takes none, or with marked, is not used: recorded.
  assert.ok(reasons(call(die({ condition: "even", number: 3 }))).some((reason) => /takes no number/u.test(reason)));
  assert.ok(reasons(call(die({ number: 3 }))).some((reason) => /number is not used/u.test(reason)));
});

// --- Each question ---

test("probability: a spinner's sections sized by their counts; the probability counts over the total, even when 360 does not divide", () => {
  const card = call({ question: "probability", device: "spinner", outcomes: [{ label: "red", count: 3, event: true }, { label: "blue", count: 4 }] });
  assert.equal(factsOf(card).probability!.text, "3/7");
  assert.equal(factsOf(card).decimal!.text, "≈ 0.43");
  assert.equal(factsOf(card).percent!.text, "≈ 43%");
  assert.equal(factsOf(card).device!.text, "a spinner of 7 sections; red: 3, blue: 4");
  const svg = drawn(card);
  // Each equal section drawn (7), the rim, and the event's outline.
  assert.equal(withClass(svg, "chance-section").length, 7);
  assert.equal(withClass(svg, "chance-event-outline").length, 1);
});

test("compare: both devices side by side, each with its probability, and which gives the event more often", () => {
  const card = call({ question: "compare", device: "spinner", outcomes: SPINNERS });
  const facts = factsOf(card);
  assert.equal(facts.first_probability!.text, "3/8");
  assert.equal(facts.second_probability!.text, "1/2");
  assert.equal(facts.more_often!.value, "second");
  assert.equal(pictureOf(card).more, "second");
  assert.equal(answerOf(card), CHANCE_WORDS.moreSecond);
  const equal = call({ question: "compare", device: "spinner", outcomes: [{ label: "A", event: true }, { label: "B" }, { label: "A", count: 2, event: true, device: 2 }, { label: "B", count: 2, device: 2 }] });
  assert.equal(factsOf(equal).more_often!.value, "equal");
  assert.equal(answerOf(equal), CHANCE_WORDS.moreEqual);
  // A device of one outcome is a whole circle, never a broken arc.
  const whole = call({ question: "compare", device: "spinner", outcomes: [{ label: "A", event: true }, { label: "B" }, { label: "A", event: true, device: 2 }] });
  assert.equal(factsOf(whole).second_probability!.text, "1");
  assert.equal(factsOf(whole).more_often!.value, "second");
  assert.ok(withClass(drawn(whole), "chance-section").some((node) => node.tagName === "circle"));
  // Each device's own probability row.
  const svg = drawn(card);
  assert.deepEqual(withClass(svg, "chance-device-answer").map((node) => node.textContent), [fill(CHANCE_WORDS.deviceAnswer, { line: "3/8 = 0.375 = 37.5%" }), fill(CHANCE_WORDS.deviceAnswer, { line: "1/2 = 0.5 = 50%" })]);
});

test("draw: the tap takes one counter of that colour out, never past its counters; the bag and probabilities after", () => {
  let card = call(bag({}, [{ label: "red", colour: "red", count: 2, event: true, drawn: 1 }, { label: "blue", colour: "blue", count: 3 }]));
  assert.equal(CHANCE_COMPONENT.tap!(card.args, card.frame, { kind: "take", place: 0 })!.path, "outcomes.r1.taken");
  const take = (place: number) => {
    const change = CHANCE_COMPONENT.tap!(card.args, card.frame, { kind: "take", place });
    if (!change) return false;
    card = applyLearnerSet(CHANCE_COMPONENT, card, change.path, change.value, failing);
    return true;
  };
  const size = sizeOf(card);
  assert.equal(take(0), true);
  assert.equal(take(0), false, "red has no counter left: the tap is not offered");
  assert.equal(pictureOf(card).devices[0]!.outcomes[0]!.tap, false);
  assert.deepEqual(pictureOf(card).draw, { out: 2, left: 3 });
  assert.equal(answerOf(card), fill(CHANCE_WORDS.drawAnswer, { line: "0 = 0%", word: CHANCE_WORDS.impossible }));
  for (let k = 0; k < 3; k += 1) assert.equal(take(1), true);
  assert.equal(take(1), false);
  assert.equal(pictureOf(card).devices[0]!.empty, true, "the bag is empty");
  assert.equal(pictureOf(card).devices[0]!.probability, undefined);
  assert.equal(answerOf(card), CHANCE_WORDS.empty, "probabilities stop being written");
  assert.equal(sizeOf(card), size, "the card keeps its size through every draw");
  // A tap of another kind, a place with no row, or another question: nothing.
  assert.equal(CHANCE_COMPONENT.tap!(card.args, card.frame, { kind: "spin", place: 1 }), undefined);
  assert.equal(CHANCE_COMPONENT.tap!(card.args, card.frame, { kind: "take", place: 9 }), undefined);
  const notDraw = call(die());
  assert.equal(CHANCE_COMPONENT.tap!(notDraw.args, notDraw.frame, { kind: "take", place: 0 }), undefined);
});

test("draw: the counters taken out are set aside in the tray, their places in the bag kept empty; a live card marks taps", () => {
  const card = call(bag({}, [{ label: "red", colour: "red", count: 3, event: true, drawn: 1 }, { label: "blue", colour: "blue", count: 2 }]));
  const moved = applyLearnerSet(CHANCE_COMPONENT, card, "outcomes.r2.taken", 1, failing);
  const svg = drawn(moved, true);
  assert.equal(withClass(svg, "chance-counter-empty").length, 2, "two places left empty in the bag");
  assert.equal(withClass(svg, "chance-out-drawn").length, 1, "the question's counter in the tray");
  assert.equal(withClass(svg, "chance-out-taken").length, 1, "the learner's counter in the tray");
  const taps = svg.all().filter((node) => node.dataset.ollTap).map((node) => node.dataset.ollTap);
  assert.deepEqual(taps, ["take:0", "take:0", "take:1"]);
  assert.deepEqual(drawn(moved, false).all().filter((node) => node.dataset.ollTap), [], "not live: no taps");
  assert.equal(factsOf(moved).bag_after!.text, "a bag of 4 counters; red: 2, blue: 2", "facts read the lesson's values: the learner's draw is not in them");
});

test("trials: the slider shows the first n of the fixed run; the tally and the event's share against its probability", () => {
  const args = { question: "trials", device: "spinner", outcomes: [{ label: "A", count: 1, event: true }, { label: "B", count: 3 }] };
  const run = chanceRun(args);
  let card = call(args);
  const size = sizeOf(card);
  assert.equal(pictureOf(card).trials!.n, 0);
  assert.equal(answerOf(card), fill(CHANCE_WORDS.trialsNone, { line: "1/4 = 0.25 = 25%" }));
  for (const n of [1, 20, 77, 200]) {
    card = applyLearnerSet(CHANCE_COMPONENT, card, "trials", n, failing);
    const trials = pictureOf(card).trials!;
    assert.deepEqual(trials.run, run.slice(0, n), `${n}: the first n of the same run`);
    const events = run.slice(0, n).filter((index) => index === 0).length;
    assert.equal(trials.events, events);
    assert.equal(pictureOf(card).devices[0]!.outcomes[0]!.tally, events);
    assert.equal(pictureOf(card).devices[0]!.outcomes[1]!.tally, n - events);
    assert.equal(trials.share, chanceShareLine(events, n));
    assert.equal(sizeOf(card), size, `${n}: the card keeps its size`);
    const svg = drawn(card);
    assert.equal(withClass(svg, "chance-cell").length, n);
    assert.equal(withClass(svg, "chance-cell-empty").length, CHANCE_LIMITS.run - n);
  }
  // Back to 20: the same first 20.
  card = applyLearnerSet(CHANCE_COMPONENT, card, "trials", 20, failing);
  assert.deepEqual(pictureOf(card).trials!.run, run.slice(0, 20));
  const facts = factsOf(card);
  assert.match(facts.run_tally!.text, /^A: \d+, B: \d+$/u);
  assert.equal(facts.run_share!.text, chanceShareLine(run.filter((index) => index === 0).length, 200));
  assert.match(facts.run_share!.text, /^\d+\/200 [=≈] /u, "the count over the results, not reduced");
  assert.equal(chanceShareLine(25, 50), "25/50 = 0.5 = 50%");
  assert.equal(chanceShareLine(0, 0), undefined);
  // The run's shares settle toward the model over 200: a sanity bound for this seed.
  assert.ok(Math.abs(run.filter((index) => index === 0).length / 200 - 0.25) < 0.1);
});

// --- Limits, frame, reveal ---

test("limits: trials 0–200, greyed unless trials; Draw 0 to a colour's counters left by the question, greyed unless a draw from a bag or none is left", () => {
  const limitOf = (card: ComponentCardState, path: string) => parameterLimits(CHANCE_COMPONENT, card, path);
  const trials = call({ question: "trials", device: "coin", outcomes: [{ label: "H" }, { label: "T" }] });
  assert.deepEqual(limitOf(trials, "trials"), { type: "integer", min: 0, max: 200 });
  assert.deepEqual(limitOf(call(die()), "trials"), { type: "integer", min: 0, max: 200, disabled: true });
  const draw = call(bag({}, [{ label: "red", count: 3, drawn: 1 }, { label: "blue", count: 2, drawn: 2 }]));
  assert.deepEqual(limitOf(draw, "outcomes.r1.taken"), { type: "integer", min: 0, max: 2 });
  assert.deepEqual(limitOf(draw, "outcomes.r2.taken"), { type: "integer", min: 0, max: 0, disabled: true });
  assert.deepEqual(limitOf(call(die()), "outcomes.r3.taken"), { type: "integer", min: 0, max: 1, disabled: true });
  assert.deepEqual(limitOf(call(die()), "reveal"), { type: "boolean" });
  assert.equal(learnerCanSet(CHANCE_COMPONENT, draw, "outcomes.r1.taken", 3), false, "never past the counters left");
  // Every control is offered on every question (greyed, never hidden).
  for (const args of [die(), bag(), trials.args, { question: "compare", device: "spinner", outcomes: SPINNERS }]) {
    const card = call(args as JsonObject);
    for (const address of adjustableAddresses(CHANCE_COMPONENT, card.args)) assert.ok(parameterLimits(CHANCE_COMPONENT, card, address.path), `${String(args.question)} ${address.path}`);
  }
  // The Trials slider writes n / 200; the Draw slider is named by its colour.
  assert.equal(CHANCE_COMPONENT.valueText!(trials.args, trials.frame, adjustableAddresses(CHANCE_COMPONENT, trials.args).find((address) => address.path === "trials")!, 37), "37 / 200");
  assert.deepEqual(CHANCE_COMPONENT.rowLabel!(draw.args, "outcomes", 0, "taken"), { key: "outcomes.*@taken" });
});

test("a lesson's Draw past the counters left comes down to them, recorded; a lesson's sets never move the frame", () => {
  const card = call(bag({}, [{ label: "red", count: 3, drawn: 1, taken: 7 }, { label: "blue", count: 2 }]));
  assert.equal((card.args.outcomes as JsonObject[])[0]!.taken, 2);
  assert.ok(reasons(card).some((reason) => /only 2 of red are left/u.test(reason)));
  assert.ok((card.settled ?? []).some((record) => record.field === "outcomes.r1.taken"), "the record names the control's path");
  // A lesson's set of each adjustable value (they still play, though the model never writes taken or trials): the frame,
  // the size and the settle records stay; a taken past the counters left is brought down.
  const lessonCard = call(bag({}, [{ label: "red", count: 9, event: true, drawn: 9 }, { label: "blue", count: 2, drawn: 0 }]));
  const frame = JSON.stringify(lessonCard.frame), size = sizeOf(lessonCard), records = (lessonCard.settled ?? []).length;
  let now = lessonCard;
  for (const [path, value] of [["reveal", false], ["trials", 120], ["outcomes.r2.taken", 40], ["outcomes.r1.taken", 3], ["reveal", true]] as const) {
    now = planLessonSet(CHANCE_COMPONENT, now, path, value, failing).card;
    assert.equal(JSON.stringify(now.frame), frame, `${path} = ${String(value)}: the frame stays`);
    assert.equal(sizeOf(now), size, `${path} = ${String(value)}: the size stays`);
  }
  assert.deepEqual((now.args.outcomes as JsonObject[]).map((row) => row.taken), [0, 2]);
  assert.deepEqual((now.lesson_args.outcomes as JsonObject[]).map((row) => row.taken), [0, 2]);
  const added = (now.settled ?? []).slice(records);
  assert.deepEqual(added.map((record) => record.field), ["outcomes.r2.taken", "outcomes.r1.taken"], "only the two clamps are recorded: no settle record repeats");
});

test("the frame and the card's size never follow a learner's control: every control over its whole range, on every question", () => {
  const lessons: JsonObject[] = [
    die({ condition: "prime" }),
    bag(),
    bag({}, [{ label: "red", count: 40, event: true, drawn: 3 }, ...Array.from({ length: 11 }, (_, k) => ({ label: `c${k}`, count: 40 }))]),
    { question: "trials", device: "die", outcomes: DIE, condition: "at_least", number: 5 },
    { question: "compare", device: "spinner", second_device: "bag", outcomes: SPINNERS },
    { question: "probability", device: "coin", outcomes: [{ label: "H", event: true }, { label: "T" }] },
  ];
  for (const args of lessons) {
    const start = call(args);
    const size = sizeOf(start), frame = JSON.stringify(start.frame);
    for (const address of adjustableAddresses(CHANCE_COMPONENT, start.args)) {
      const limits = CHANCE_COMPONENT.limits(start.args, start.frame, address)!;
      const values = limits.type === "boolean" ? [false, true] : limits.type === "integer" ? Array.from({ length: limits.max - limits.min + 1 }, (_, k) => limits.min + k) : [];
      let card = start;
      for (const value of values) {
        card = applyLearnerSet(CHANCE_COMPONENT, card, address.path, value, failing);
        assert.equal(sizeOf(card), size, `${String(args.question)} ${address.path} = ${String(value)}`);
        assert.equal(JSON.stringify(card.frame), frame);
      }
    }
    // Every taken at once at its top, every trials, hidden: still the same size.
    let all = start;
    for (const address of adjustableAddresses(CHANCE_COMPONENT, start.args)) {
      const limits = CHANCE_COMPONENT.limits(all.args, all.frame, address)!;
      if (limits.type === "integer") all = applyLearnerSet(CHANCE_COMPONENT, all, address.path, limits.max, failing);
    }
    all = applyLearnerSet(CHANCE_COMPONENT, all, "reveal", false, failing);
    assert.equal(sizeOf(all), size, `${String(args.question)}: everything at once`);
    assert.equal(planOf(all).width, 560);
  }
});

test("a large bag (12 colours of 40) draws every counter and every tray place inside the card", () => {
  const card = call(bag({}, Array.from({ length: 12 }, (_, k) => ({ label: `c${k}`, count: 40 }))));
  const plan = planOf(card);
  assert.equal(plan.devices[0]!.counters.length, 480);
  assert.equal(plan.devices[0]!.tray!.spots.length, 480);
  for (const spot of [...plan.devices[0]!.counters, ...plan.devices[0]!.tray!.spots]) {
    assert.ok(spot.r > 1 && spot.x - spot.r >= 0 && spot.x + spot.r <= plan.width && spot.y + spot.r <= plan.height);
  }
});

test("the answer is ? until reveal: in the picture, the answer row and everything the view draws", () => {
  const cases: JsonObject[] = [
    die({ condition: "even" }),
    bag({}, [{ label: "red", count: 3, event: true, drawn: 1 }, { label: "blue", count: 5 }]),
    { question: "trials", device: "spinner", outcomes: [{ label: "A", count: 1, event: true }, { label: "B", count: 3 }], trials: 40 },
    { question: "compare", device: "spinner", outcomes: SPINNERS },
  ];
  for (const args of cases) {
    const hidden = call({ ...args, reveal: false });
    const shown = call(args);
    const picture = pictureOf(hidden);
    assert.equal(picture.reveal, false);
    assert.ok(picture.devices.every((device) => device.probability === undefined && device.outcomes.every((outcome) => outcome.probability === undefined)), String(args.question));
    assert.equal(picture.more, undefined);
    assert.equal(picture.trials?.share, undefined);
    assert.equal(picture.trials?.events, undefined);
    assert.match(answerOf(hidden), /\?/u, String(args.question));
    const text = everything(drawn(hidden));
    for (const device of pictureOf(shown).devices) {
      assert.ok(!text.includes(device.probability!.line), `${String(args.question)}: the probability is not drawn`);
    }
    assert.ok(!/≈|%/u.test(text), `${String(args.question)}: no decimal or percent drawn`);
    // Shown: the answer is drawn.
    const line = pictureOf(shown).devices[0]!.probability!.line;
    assert.ok(everything(drawn(shown)).includes(args.question === "compare" ? CHANCE_WORDS.moreSecond : line), String(args.question));
  }
});

test("facts: the device, the event and the probability in every form; compare and draw name theirs", () => {
  const facts = factsOf(call(die({ condition: "even" })));
  assert.deepEqual(Object.fromEntries(["device", "event", "probability", "decimal", "percent", "likelihood"].map((name) => [name, facts[name]!.text])), {
    device: "a die of 6 faces; 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1", event: "2, 4, 6", probability: "1/2", decimal: "0.5", percent: "50%", likelihood: "even chance",
  });
  assert.equal(facts.probability!.value, "1/2");
  assert.equal(facts.decimal!.value, 0.5);
  const draw = factsOf(call(bag({}, [{ label: "red", count: 3, event: true, drawn: 1 }, { label: "blue", count: 5 }])));
  assert.equal(draw.device!.text, "a bag of 8 counters; red: 3, blue: 5");
  assert.equal(draw.bag_after!.text, "a bag of 7 counters; red: 2, blue: 5");
  assert.equal(draw.probability!.text, "2/7");
  assert.equal(draw.probabilities_after!.text, "red: 2/7, blue: 5/7");
  const empty = factsOf(call(bag({}, [{ label: "red", count: 1, event: true, drawn: 1 }, { label: "blue", count: 1, drawn: 1 }])));
  assert.equal(empty.probability!.value, null, "an empty bag: no probability");
  assert.equal(empty.probabilities_after!.value, null);
  for (const fact of componentCardFacts(call({ question: "compare", device: "spinner", outcomes: SPINNERS }))) {
    assert.ok(fact.name && fact.meaning && (fact.value === null || fact.text), fact.name);
  }
});

test("a die draws pips when every face is 1 to 6, its labels otherwise; the event's faces outlined", () => {
  const pips = drawn(call(die({ condition: "odd" })));
  assert.equal(withClass(pips, "chance-pip").length, 21);
  assert.equal(withClass(pips, "chance-face").filter((node) => node.classes().includes("chance-event")).length, 3);
  const labels = drawn(call({ question: "probability", device: "die", outcomes: [{ label: "A", event: true }, { label: "B" }, { label: "C", number: 7 }] }));
  assert.equal(withClass(labels, "chance-pip").length, 0);
  assert.deepEqual(withClass(labels, "chance-face-label").map((node) => node.textContent), ["A", "B", "C"]);
  const coin = drawn(call({ question: "probability", device: "coin", outcomes: [{ label: "heads", event: true }, { label: "tails" }] }));
  assert.deepEqual(withClass(coin, "chance-coin-label").map((node) => node.textContent), ["heads", "tails"]);
});

test("the plugin carries the card in 0.26.0, with its words", () => {
  assert.equal(CHANCE_COMPONENT.plugin.version, "0.26.0");
  assert.equal(CHANCE_COMPONENT.labels!["outcomes.*@taken"], "摸出 {label}");
  assert.equal(CHANCE_WORDS.name, "机会");
});
