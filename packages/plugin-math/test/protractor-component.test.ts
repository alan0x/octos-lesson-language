// The protractor as a component (decision 0041 §5): its truth table (spec D2) over every question × first arm ×
// scale × full circle, every row of §8, the ring that reads the angle in all four arm and side cases, each adjustable
// parameter swept over its range with the card's size and frame unchanged, the facts written as the card writes them
// and read from the lesson's values only, refusals that say how to write, and no slider with a single value.
import test from "node:test";
import assert from "node:assert/strict";
import {
  adjustableAddresses, applyLearnerSet, callComponent, checkComponentArgs, componentCardFacts, parameterLimits, planLessonSet,
  type ComponentCardState, type JsonObject,
} from "../../core/src/index.js";
import {
  PROTRACTOR_COMPONENT, PROTRACTOR_WORDS, angleKind, armDirection, degreeText, inTurn, kindWords, planCounters, protractorReadout, renderCounters,
  ringReading, type CountersPicture, type ProtractorPicture,
} from "../src/index.js";
import { RING_DIGIT_WIDTH, RING_TEXT_HEIGHT, ringNumberPlaces, type ProtractorPlan } from "../src/protractor-plan.js";
import type { ProtractorRing } from "../src/protractor-component.js";

const ID = "math/protractor@1";
const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const call = (args: JsonObject) => callComponent({ component: ID, args }, "content", failing);
const pictureOf = (card: ComponentCardState) => card.derived as unknown as ProtractorPicture;
const sizeOf = (card: ComponentCardState) => { const plan = planCounters(card.derived as unknown as CountersPicture); return `${plan.width}×${plan.height}`; };
const fact = (card: ComponentCardState, name: string) => componentCardFacts(card).find((each) => each.name === name);
const fill = (source: string, values: Record<string, string | number> = {}) => source.replace(/\{(\w+)\}/g, (token, name: string) => (values[name] == null ? token : String(values[name])));

/** Just enough SVG DOM to draw a card and read back its elements, classes and words. */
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
function drawn(card: ComponentCardState): FakeNode {
  const globals = globalThis as unknown as Record<string, unknown>;
  const saved = globals.document;
  globals.document = { createElementNS: (_ns: string, name: string) => new FakeNode(name) };
  try {
    const parent = new FakeNode("div");
    renderCounters(parent as unknown as HTMLElement, card.derived as unknown as Record<string, unknown>);
    return parent.children[0]!;
  } finally { globals.document = saved; }
}
const withClass = (svg: FakeNode, name: string) => svg.all().filter((node) => node.classes().includes(name));

/** Every adjustable address over its whole range, a step at a time: the frame and the card's size stay. */
function sweep(card: ComponentCardState, at: string): number {
  let states = 0;
  const size = sizeOf(card);
  for (const address of adjustableAddresses(PROTRACTOR_COMPONENT, card.args)) {
    const limits = parameterLimits(PROTRACTOR_COMPONENT, card, address.path);
    if (!limits) continue;
    const values = limits.type === "number" ? Array.from({ length: Math.round((limits.max - limits.min) / limits.step) + 1 }, (_, index) => limits.min + index * limits.step)
      : limits.type === "boolean" ? [true, false] : [];
    if (limits.type === "number") assert.ok(limits.max > limits.min, `${at} ${address.path}: no slider with a single value`);
    for (const value of values) {
      const moved = applyLearnerSet(PROTRACTOR_COMPONENT, card, address.path, value, failing);
      assert.deepEqual(moved.frame, card.frame, `${at} ${address.path} = ${String(value)}: the frame stays`);
      assert.equal(sizeOf(moved), size, `${at} ${address.path} = ${String(value)}: the card keeps its size`);
      assert.deepEqual(componentCardFacts(moved), componentCardFacts(card), `${at} ${address.path} = ${String(value)}: the facts read the lesson's values`);
      states += 1;
    }
  }
  return states;
}

const ANGLES = ["0", "35", "90", "127.5", "180", "250", "360"];

test("every question × first arm × scale × full circle draws, at every kind of angle, and keeps its size under every learner value", () => {
  let cards = 0, states = 0;
  for (const question of ["measure", "draw"]) {
    for (const first_arm of ["right", "left"]) {
      for (const scale of ["both", "one", "none"]) {
        for (const full_circle of [false, true]) {
          for (const angle of ANGLES) {
            const at = `${question} ${first_arm} ${scale} ${full_circle ? "full" : "half"} ${angle}`;
            const card = call({ question, angle, first_arm, scale, full_circle, ...(question === "draw" ? { arm: "0" } : {}) });
            const picture = pictureOf(card);
            const degrees = Number(angle);
            assert.equal(picture.picture, "protractor", at);
            assert.equal(picture.ring, first_arm === "right" ? "inner" : "outer", at);
            assert.equal(picture.span, full_circle || degrees > 180 ? 360 : 180, at);
            assert.equal(picture.readout.kind, angleKind(degrees), at);
            assert.equal(picture.reflex !== undefined, !full_circle && degrees > 180, `${at}: the 360° − x line is kept exactly when a half protractor's lesson angle is past 180°`);
            const svg = drawn(card);
            const numbers = withClass(svg, "protractor-number");
            const perRing = full_circle ? 36 : 19;
            assert.equal(numbers.length, scale === "both" ? 2 * perRing : scale === "one" ? perRing : 0, `${at}: numbers`);
            if (scale !== "none") assert.ok(withClass(svg, "protractor-number-read").every((node) => node.classes().includes(`protractor-number-${picture.ring}`)), `${at}: the ring read stands out`);
            assert.equal(withClass(svg, "protractor-arm").length, question === "draw" ? 3 : 2, `${at}: arms (draw adds the dashed right arm)`);
            assert.equal(withClass(svg, "protractor-readout").length, 1, at);
            cards += 1;
            states += sweep(card, at);
          }
        }
      }
    }
  }
  assert.equal(cards, 2 * 2 * 3 * 2 * ANGLES.length);
  assert.ok(states > 10_000, `${states} learner states swept`);
});

test("the ring whose 0 is on the first arm reads the angle: right reads the inner, left the outer; past 180° a half protractor turned over reads the smaller angle", () => {
  for (const first of ["right", "left"] as const) {
    const ring = first === "right" ? "inner" : "outer";
    for (const full of [false, true]) {
      for (let degrees = 0; degrees <= 360; degrees += 0.5) {
        const flipped = !full && degrees > 180;
        assert.equal(ringReading(ring, armDirection(first, 0), flipped), 0, `${first} ${degrees}: the first arm reads 0`);
        const read = ringReading(ring, armDirection(first, degrees), flipped);
        const expected = flipped ? 360 - degrees : full ? degrees % 360 : degrees;
        assert.ok(Math.abs(read - expected) < 1e-9, `${first} ${full ? "full" : "half"} ${degrees}: reads ${read}, not ${expected}`);
        // The other ring reads the supplement on a half protractor: the wrong reading the card teaches against.
        if (!full && !flipped) assert.ok(Math.abs(ringReading(ring === "inner" ? "outer" : "inner", armDirection(first, degrees), false) - (180 - degrees)) < 1e-9);
      }
    }
  }
  assert.equal(fact(call({ question: "measure", angle: "35" }), "scale_read")!.text, "inner");
  assert.equal(fact(call({ question: "measure", angle: "35", first_arm: "left" }), "scale_read")!.text, "outer");
});

test("§8: degrees past a turn or below 0 are brought into a turn with a record; 360 stays a full turn; a fraction of a degree is drawn as given", () => {
  const rows: Array<[string, number, RegExp | undefined]> = [
    ["400", 40, /whole turns/], ["−30", 30, /minus sign/], ["-30°", 30, /minus sign/], ["720", 360, /whole turns/], ["-400", 40, /minus sign/],
    ["360", 360, undefined], ["0", 0, undefined], ["37.5", 37.5, undefined], ["35°", 35, undefined], ["35 度", 35, undefined], ["1 1/2", 1.5, undefined],
  ];
  for (const [written, degrees, reason] of rows) {
    const card = call({ question: "measure", angle: written });
    assert.equal(card.args.angle, degrees, written);
    assert.equal(pictureOf(card).degrees, degrees, written);
    const records = (card.settled ?? []).filter((record) => record.field === "angle");
    if (reason) { assert.equal(records.length, 1, written); assert.match(records[0]!.reason, reason, written); }
    else assert.equal(records.length, 0, written);
  }
  // A fraction of a degree: drawn and written as given, the slider in whole degrees, the lesson's value between two steps.
  const half = call({ question: "measure", angle: "37.5" });
  assert.equal(fact(half, "angle")!.text, "37.5°");
  assert.deepEqual(parameterLimits(PROTRACTOR_COMPONENT, half, "angle"), { type: "number", min: 0, max: 180, step: 1 });
  // The arm is read the same way.
  const draw = call({ question: "draw", angle: "120", arm: "-90" });
  assert.equal(draw.args.arm, 90);
  assert.ok((draw.settled ?? []).some((record) => record.field === "arm" && /minus sign/.test(record.reason)));
  // A unit mark that is not ° is read as the number alone, recorded.
  const marked = call({ question: "measure", angle: "45 cm" });
  assert.equal(marked.args.angle, 45);
  assert.ok((marked.settled ?? []).some((record) => /unit mark other than °/.test(record.reason)));
});

test("§8: a later set to another number leaves the note of how the first was written behind, and records nothing again", () => {
  const card = call({ question: "measure", angle: "400" });
  assert.equal(card.args.angle_written, 400);
  const set = planLessonSet(PROTRACTOR_COMPONENT, card, "angle", 60, failing).card;
  assert.equal(set.args.angle, 60);
  assert.equal("angle_written" in set.lesson_args, false);
  assert.equal(set.settled!.length, card.settled!.length);
});

test("§8: 0°, 90°, 180° and 360° are drawn and named; the kinds run zero, acute, right, obtuse, straight, reflex, full", () => {
  const kinds: Array<[number, string]> = [[0, "zero"], [1, "acute"], [89.5, "acute"], [90, "right"], [90.5, "obtuse"], [179, "obtuse"], [180, "straight"], [181, "reflex"], [359, "reflex"], [360, "full"]];
  for (const [degrees, kind] of kinds) assert.equal(angleKind(degrees), kind, String(degrees));
  for (const degrees of ["0", "180", "360"]) {
    const card = call({ question: "measure", angle: degrees });
    assert.equal(pictureOf(card).readout.kind, angleKind(Number(degrees)));
    assert.ok(drawn(card), degrees);
  }
  assert.equal(inTurn(360), 360);
  assert.equal(inTurn(1080), 360);
  assert.equal(inTurn(361), 1);
});

test("§5: past 180° a half protractor is turned over and writes 360° − x; a full circle reads it directly", () => {
  const half = call({ question: "measure", angle: "250" });
  assert.equal(pictureOf(half).flipped, true);
  assert.deepEqual(pictureOf(half).reflex, { smaller: 110, degrees: 250, hidden: false, shown: true });
  assert.equal(fact(half, "reflex_sentence")!.text, "360° − 110° = 250°");
  const svg = drawn(half);
  assert.equal(withClass(svg, "protractor-reflex")[0]!.textContent, fact(half, "reflex_sentence")!.text, "the card writes the fact's sentence");
  assert.equal(withClass(svg, "protractor-smaller").length, 1, "the smaller angle the protractor measures is drawn");
  const full = call({ question: "measure", angle: "250", full_circle: true });
  assert.equal(pictureOf(full).flipped, false);
  assert.equal(pictureOf(full).reflex, undefined);
  assert.equal(fact(full, "reflex_sentence"), undefined);
  // On a card whose lesson angle is past 180°, the learner's angle below 180° keeps the line's room and writes nothing in it.
  const below = applyLearnerSet(PROTRACTOR_COMPONENT, half, "angle", 120, failing);
  assert.equal(pictureOf(below).flipped, false);
  assert.equal(pictureOf(below).reflex!.shown, false);
  assert.equal(sizeOf(below), sizeOf(half));
  assert.equal(withClass(drawn(below), "protractor-reflex").length, 0);
  // Hidden: the line keeps its room and writes ? for both numbers.
  const hidden = call({ question: "measure", angle: "250", reveal: false });
  assert.equal(withClass(drawn(hidden), "protractor-reflex")[0]!.textContent, "360° − ? = ?");
});

test("§6: the span is the lesson's: within a half turn the slider stops at 180 and no lower half is kept; a lesson's set only widens it, recorded", () => {
  const small = call({ question: "measure", angle: "35" });
  assert.equal(small.frame.span, 180);
  assert.equal(parameterLimits(PROTRACTOR_COMPONENT, small, "angle")!.type === "number" && (parameterLimits(PROTRACTOR_COMPONENT, small, "angle") as { max: number }).max, 180);
  const smallPlan = planCounters(small.derived as unknown as CountersPicture) as { lower: boolean; height: number };
  assert.equal(smallPlan.lower, false);
  const wide = planLessonSet(PROTRACTOR_COMPONENT, small, "angle", 250, failing).card;
  assert.equal(wide.frame.span, 360);
  assert.ok(wide.settled!.some((record) => record.field === "span"));
  assert.ok((planCounters(wide.derived as unknown as CountersPicture) as { height: number }).height > smallPlan.height);
  const back = planLessonSet(PROTRACTOR_COMPONENT, wide, "angle", 35, failing).card;
  assert.equal(back.frame.span, 360, "never narrows");
  assert.equal(sizeOf(back), sizeOf(wide));
  assert.equal(call({ question: "measure", angle: "35", full_circle: true }).frame.span, 360);
  // A learner can never widen it: the slider stops at 180.
  assert.throws(() => applyLearnerSet(PROTRACTOR_COMPONENT, small, "angle", 250, failing));
});

test("§8: draw's arm never starts at the answer at the call (0, or 90 for a zero angle), recorded; a later set there is kept", () => {
  const at = call({ question: "draw", angle: "120", arm: "120" });
  assert.equal(at.args.arm, 0);
  assert.ok(at.settled!.some((record) => record.field === "arm" && record.reason === "the arm started at the answer"));
  const zero = call({ question: "draw", angle: "0" });
  assert.equal(zero.args.arm, 90, "the default arm 0 is the zero angle's answer");
  const later = planLessonSet(PROTRACTOR_COMPONENT, at, "arm", 120, failing).card;
  assert.equal(later.args.arm, 120, "the lesson shows the answer");
  // Revealed, the right arm is dashed; hidden, only the learner's.
  assert.equal(pictureOf(at).answer, 120);
  assert.equal(pictureOf(call({ question: "draw", angle: "120", reveal: false })).answer, undefined);
  // The learner's arm moves; the angle is not a control on draw, the arm is not one on measure.
  assert.equal(parameterLimits(PROTRACTOR_COMPONENT, at, "angle"), undefined);
  assert.equal(parameterLimits(PROTRACTOR_COMPONENT, call({ question: "measure", angle: "35" }), "arm"), undefined);
});

test("the slider writes degrees, and ? while they are the hidden answer of a measure; the arm of a draw is never ?", () => {
  const value = (card: ComponentCardState, path: string, raw: number) => PROTRACTOR_COMPONENT.valueText!(card.args, card.frame, adjustableAddresses(PROTRACTOR_COMPONENT, card.args).find((each) => each.path === path)!, raw);
  assert.equal(value(call({ question: "measure", angle: "35" }), "angle", 35), "35°");
  assert.equal(value(call({ question: "measure", angle: "35", reveal: false }), "angle", 35), "?");
  assert.equal(value(call({ question: "draw", angle: "35", reveal: false }), "arm", 20), "20°");
  assert.equal(degreeText(37.5), "37.5°");
  assert.equal(degreeText(12.25), "12.25°");
});

test("the facts are written as the card writes them, from the lesson's values", () => {
  for (const [args, line] of [
    [{ question: "measure", angle: "35" }, "35°（锐角）"],
    [{ question: "measure", angle: "90", name: "∠ABC" }, "∠ABC = 90°（直角）"],
    [{ question: "measure", angle: "35", reveal: false }, "?"],
    [{ question: "measure", angle: "35", reveal: false, name: "∠ABC" }, "∠ABC = ?"],
    [{ question: "draw", angle: "135" }, "画一个 135° 的角"],
    [{ question: "draw", angle: "135", name: "∠PQR" }, "画 ∠PQR = 135°"],
  ] as Array<[JsonObject, string]>) {
    const card = call(args);
    const svg = drawn(card);
    assert.equal(withClass(svg, "protractor-readout")[0]!.textContent, line, JSON.stringify(args));
    if (line !== "?" && !line.endsWith("?")) assert.ok(line.includes(fact(card, "angle")!.text), `${line}: the fact's degrees`);
  }
  const card = call({ question: "measure", angle: "127.5" });
  const readout = protractorReadout(pictureOf(card));
  assert.equal(fill(readout.source, { ...readout.values, kind: kindWords(readout.kind!) }), "127.5°（钝角）");
  assert.equal(fact(card, "kind")!.text, "obtuse");
  assert.equal(fact(card, "other")!.text, "232.5°");
  assert.equal(kindWords("reflex"), PROTRACTOR_WORDS.reflexKind);
});

test("refusals say how to write it: unreadable degrees, a name or title too long, a choice outside the list", () => {
  for (const angle of ["三十度", "a few", "35 degrees west", "½"]) {
    assert.throws(() => call({ question: "measure", angle }), /write the angle in degrees as the question writes it, such as 35, 35° or 127\.5/, angle);
  }
  assert.throws(() => call({ question: "measure", angle: "35", name: "∠".padEnd(25, "A") }), /at most 24 characters/);
  assert.throws(() => call({ question: "measure", angle: "35", title: "T".repeat(121) }), /at most 120 characters/);
  assert.throws(() => call({ question: "read", angle: "35" }), /one of measure, draw/);
  assert.throws(() => call({ question: "measure", angle: "35", first_arm: "up" }), /one of right, left/);
  assert.throws(() => call({ question: "measure", angle: "35", scale: "outer" }), /one of both, one, none/);
  // A held number outside a turn is the lesson's own value and is refused as any value past its range.
  assert.throws(() => checkComponentArgs(PROTRACTOR_COMPONENT, { question: "measure", angle: 400 }, "args", failing), /at most 360/);
});

test("the signature: every text has a length; the program's fields are the program's; no branch-only field", () => {
  for (const parameter of PROTRACTOR_COMPONENT.signature) {
    if (parameter.type === "text") assert.ok(parameter.allowed?.max_length, parameter.name);
    assert.equal("required_when" in parameter, false, parameter.name);
  }
  assert.deepEqual(PROTRACTOR_COMPONENT.signature.filter((parameter) => parameter.program).map((parameter) => parameter.name), ["angle_written", "arm_written", "mark_note"]);
  assert.deepEqual(PROTRACTOR_COMPONENT.signature.filter((parameter) => parameter.access === "adjustable").map((parameter) => parameter.name), ["angle", "arm", "reveal"]);
});

test("the rings' numbers stand clear of each other and of the base line, in every picture the card draws (browser check, 2026-12-11)", () => {
  const box = ({ value, x, y, size }: { value: number; x: number; y: number; size: number }) => {
    const width = RING_DIGIT_WIDTH * size * String(value).length, height = RING_TEXT_HEIGHT * size;
    return { value, left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 };
  };
  const gap = (a: ReturnType<typeof box>, b: ReturnType<typeof box>) => Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom);
  let pictures = 0;
  for (const full_circle of [false, true]) for (const flipped of full_circle ? [false] : [false, true]) for (const first_arm of ["right", "left"] as const) for (const scale of ["both", "one"] as const) {
    const picture = pictureOf(call({ question: "measure", angle: flipped ? "250" : "35", first_arm, scale, full_circle }));
    assert.equal(picture.flipped, flipped);
    const plan = planCounters(picture as unknown as CountersPicture) as ProtractorPlan;
    const rings: ProtractorRing[] = scale === "both" ? ["outer", "inner"] : [picture.ring];
    const boxes = rings.flatMap((ring) => ringNumberPlaces(plan, picture, ring).map((place) => ({ ring, ...box(place) })));
    for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) {
      assert.ok(gap(boxes[i], boxes[j]) >= 1, `${JSON.stringify({ full_circle, flipped, first_arm, scale })}: ${boxes[i].ring} ${boxes[i].value} and ${boxes[j].ring} ${boxes[j].value} ${gap(boxes[i], boxes[j]).toFixed(2)}`);
    }
    // A half protractor's numbers stay on its side of the base line, clear of the arms lying on it.
    if (!full_circle) for (const each of boxes) assert.ok(flipped ? each.top >= plan.center.y + 1 : each.bottom <= plan.center.y - 1, `${each.ring} ${each.value}`);
    // The base line's numbers on a full circle are lifted above it, clear of an arm along it.
    else for (const each of boxes.filter((b) => b.value % 180 === 0 && Math.abs(b.top + b.bottom - 2 * plan.center.y) < 40)) assert.ok(each.bottom <= plan.center.y - 1, `${each.ring} ${each.value}`);
    // Every number inside the picture.
    for (const each of boxes) assert.ok(each.left >= 0 && each.right <= plan.width && each.top >= 0 && each.bottom <= plan.height, `${each.ring} ${each.value}`);
    pictures += 1;
  }
  assert.equal(pictures, 12);
});
