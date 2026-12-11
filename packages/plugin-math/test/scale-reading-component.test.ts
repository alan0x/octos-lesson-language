// `math/scale_reading@1` (decision 0041 §4): its truth table (spec D2). Every question × scale × second unit draws a
// real picture; every §8 row is settled with a record or refused with words that say how to write it; every adjustable
// parameter has a control with more than one value; the card keeps its size and its frame under every learner value; a
// lesson value past the scale lengthens it once (never shortens it); the facts read the lesson's values as the card
// writes them.
import test from "node:test";
import assert from "node:assert/strict";
import {
  applyLearnerSet, callComponent, componentCardFacts, componentDefinition, parameterLimits, planLessonSet,
  type ComponentCardState,
} from "../../core/src/index.js";
import {
  measureText, SCALES, SCALE_CHOICES, SECOND_UNIT, SCALE_MOST_MARKS, SCALE_READING_COMPONENT, convertMeasure, scaleAmountText, changeText, marksAround,
  planScaleRange, type ScalePicture,
} from "../src/scale-reading-component.js";
import { planCounters } from "../src/counters-plan.js";
import { numberWidth, planScale, STRAIGHT_LENGTH } from "../src/scale-plan.js";
import { MEASURE_PLUGIN_VERSION } from "../src/measure-common.js";
import { SCALE_UNIT_WORDS, SCALE_WORDS, unitWords } from "../src/scale-view.js";
import { MATH_COMPONENT_LINES } from "../src/index.js";
import { uiText } from "../../web-runtime/src/ui-localization.js";

const ID = "math/scale_reading@1";
const definition = componentDefinition(ID);
const call = (args: Record<string, unknown>) => callComponent({ component: ID, args });
const picture = (card: ComponentCardState) => card.derived as unknown as ScalePicture;
const fact = (card: ComponentCardState, name: string) => componentCardFacts(card).find((each) => each.name === name);
const size = (card: ComponentCardState) => JSON.stringify((({ width, height }) => ({ width, height }))(planCounters(picture(card))));
const reasons = (card: ComponentCardState) => (card.settled ?? []).map((record) => record.reason);
/** English, as the board writes it: the source text through the catalogue. */
const english = (source: string, values: Record<string, string | number> = {}) => uiText("en-US", source, values);
const chinese = (source: string, values: Record<string, string | number> = {}) => uiText("zh-CN", source, values);

/** A reading in the middle of a typical range for each unit, as the question writes it. */
const TYPICAL: Readonly<Record<string, [string, string]>> = {
  ml: ["750", "300"], L: ["1.5", "0.75"], cup: ["2 1/2", "1"], "fl oz": ["12", "4"], g: ["650", "200"], kg: ["2.4", "1.5"],
  lb: ["3 1/4", "1"], oz: ["9", "14"], "°C": ["−5", "12"], "°F": ["72", "98.6"], N: ["3.5", "1.2"],
};

test("the signature: question and scale as choices (table 4.1's 15 values), second only for change, every text with its length, math 0.24.0", () => {
  assert.equal(definition, SCALE_READING_COMPONENT);
  assert.equal(definition.plugin.version, MEASURE_PLUGIN_VERSION);
  assert.equal(SCALE_CHOICES.length, 15);
  const by = Object.fromEntries(definition.signature.map((parameter) => [parameter.name, parameter]));
  assert.deepEqual(by.question!.allowed!.choices, ["reading", "change"]);
  assert.deepEqual(by.scale!.allowed!.choices, SCALE_CHOICES);
  assert.deepEqual(by.second!.required_when, { parameter: "question", equals: "change" });
  for (const name of ["reading", "second", "from", "to", "interval"]) assert.equal(by[name]!.type, "exact", name);
  for (const parameter of definition.signature) if (parameter.type === "text") assert.ok(parameter.allowed?.max_length, parameter.name);
  assert.equal(by.title!.allowed!.max_length, 120);
  assert.deepEqual(definition.signature.filter((parameter) => parameter.access === "adjustable").map((parameter) => parameter.name), ["reading", "second", "reveal"]);
  assert.ok(by.mark_note!.program);
  // The Jev line (§10): at most 200 characters, no digits.
  const line = MATH_COMPONENT_LINES.scale_reading!;
  assert.ok(line.length <= 200, `${line.length}`);
  assert.doesNotMatch(line, /\d/u);
});

test("every question × scale × second unit draws: the levels inside the range, marks on it, the second unit only where one exists, one size for all", () => {
  const sizes = new Set<string>();
  for (const scale of SCALE_CHOICES) {
    const { instrument, unit } = SCALES[scale]!;
    for (const question of ["reading", "change"] as const) {
      for (const second_scale of [false, true]) {
        const [first, other] = TYPICAL[unit]!;
        const card = call({ question, scale, reading: first, ...(question === "change" ? { second: other } : {}), second_scale });
        const drawn = picture(card);
        const name = `${scale} ${question} ${second_scale}`;
        assert.equal(drawn.instrument, instrument, name);
        assert.equal(drawn.unit, unit, name);
        assert.ok(drawn.from < drawn.to, name);
        assert.ok(drawn.level >= drawn.from && drawn.level <= drawn.to, name);
        if (question === "change") assert.ok(drawn.before! >= drawn.from && drawn.before! <= drawn.to, name);
        assert.ok(drawn.marks.length >= 4 && drawn.marks.length <= SCALE_MOST_MARKS + 1, `${name}: ${drawn.marks.length} marks`);
        assert.ok(drawn.labels.length >= 2, name);
        for (const label of drawn.labels) assert.ok(drawn.marks.some((mark) => Math.abs(mark - label) < 1e-9), `${name}: ${label} is a mark`);
        assert.equal(Boolean(drawn.second), second_scale && SECOND_UNIT[unit] !== undefined, name);
        if (drawn.second) {
          assert.ok(drawn.second.marks.length >= 2, name);
          for (const mark of drawn.second.marks) assert.ok(mark.at >= drawn.from - 1e-6 && mark.at <= drawn.to + 1e-6, name);
        }
        sizes.add(size(card));
      }
    }
  }
  // Every instrument is one size: the card's size never depends on the range, readings or units.
  assert.equal(sizes.size, 1);
  for (const instrument of ["jug", "dial", "thermometer", "straight"] as const) assert.equal(JSON.stringify((({ width, height }) => ({ width, height }))(planScale({ instrument }))), [...sizes][0]);
});

test("the range and marks (§4): from 0 to the next round number past the readings; marks 1, 2 or 5 × 10ⁿ; the question's own range and interval", () => {
  const range = (args: Record<string, unknown>) => (({ from, to, mark, label }) => ({ from, to, mark, label }))(call({ question: "reading", ...args }).frame as Record<string, number>);
  assert.deepEqual(range({ scale: "jug_ml", reading: "750" }), { from: 0, to: 800, mark: 50, label: 100 });
  assert.deepEqual(range({ scale: "thermometer_c", reading: "37" }), { from: 0, to: 40, mark: 2, label: 10 });
  assert.deepEqual(range({ scale: "dial_kg", reading: "1.5" }), { from: 0, to: 1.6, mark: 0.1, label: 0.2 });
  assert.deepEqual(range({ scale: "straight_n", reading: "3.5" }), { from: 0, to: 4, mark: 0.2, label: 1 });
  // A reading on the very end of a range the program chose gets one more step of room.
  assert.deepEqual(range({ scale: "jug_ml", reading: "1000" }), { from: 0, to: 1200, mark: 100, label: 200 });
  // The question's range and interval are drawn as it gives them.
  assert.deepEqual(range({ scale: "jug_ml", reading: "250", from: "0", to: "500", interval: "20 ml" }), { from: 0, to: 500, mark: 20, label: 100 });
  assert.deepEqual(range({ scale: "jug_ml", reading: "35", from: "3", to: "43", interval: "5" }), { from: 3, to: 43, mark: 5, label: 5 });
  // A thermometer below 0 runs below 0, and as far above (no record: a thermometer reads below 0).
  const cold = call({ question: "reading", scale: "thermometer_c", reading: "−5" });
  assert.deepEqual(((cold.frame as { from: number; to: number }).from < -5), true);
  assert.ok((cold.frame as { to: number }).to >= 5);
  assert.deepEqual(reasons(cold), []);
  // Every mark is a round number of the unit: 1, 2 or 5 × 10ⁿ, and every numbered step a multiple of it.
  for (const reading of [0.3, 1, 2.4, 7, 12.5, 37, 98.6, 250, 730, 1234, 99999]) {
    const planned = planScaleRange({ readings: [reading], thermometer: false });
    const power = Math.floor(Math.log10(planned.mark) + 1e-9);
    assert.ok([1, 2, 5].includes(Number((planned.mark / 10 ** power).toPrecision(6))), `${reading}: ${planned.mark}`);
    assert.ok(Math.abs(planned.label / planned.mark - Math.round(planned.label / planned.mark)) < 1e-6, `${reading}`);
    assert.ok(planned.from <= 0 && planned.to > reading, `${reading}`);
  }
});

test("§8: every row of the table, settled with a record or drawn as written", () => {
  const rows: Array<[string, Record<string, unknown>, (card: ComponentCardState) => void]> = [
    ["a reading past the question's range: the scale is longer", { scale: "jug_ml", reading: "1200", from: "0", to: "1000" }, (card) => {
      assert.ok((card.frame as { to: number }).to >= 1200);
      assert.deepEqual(reasons(card), ["a reading is past the range the question gives: the scale is longer"]);
    }],
    ["from after to: swapped", { scale: "jug_ml", reading: "250", from: "500", to: "0" }, (card) => {
      assert.deepEqual([(card.frame as { from: number }).from, (card.frame as { to: number }).to], [0, 500]);
      assert.deepEqual(reasons(card), ["the scale's start was after its end: the two are swapped"]);
    }],
    ["an interval of 0: the program's marks", { scale: "jug_ml", reading: "250", interval: "0" }, (card) => {
      assert.equal((card.frame as { mark: number }).mark, 20);
      assert.deepEqual(reasons(card), ["the interval does not fit the scale: the program's marks are drawn"]);
    }],
    // A negative interval is settled as 0 is, never refused (owner, 2026-12-11).
    ["a negative interval: the program's marks, as for 0", { scale: "jug_ml", reading: "250", interval: "-20" }, (card) => {
      assert.equal((card.frame as { mark: number }).mark, 20);
      assert.deepEqual(reasons(card), ["the interval does not fit the scale: the program's marks are drawn"]);
    }],
    ["a negative decimal interval with its unit: the program's marks", { scale: "dial_kg", reading: "1.5", interval: "-0.5 kg" }, (card) => {
      assert.deepEqual(reasons(card), ["the interval does not fit the scale: the program's marks are drawn"]);
    }],
    ["an interval past the range: the program's marks", { scale: "jug_ml", reading: "250", from: "0", to: "500", interval: "800" }, (card) => {
      assert.ok((card.frame as { mark: number }).mark < 500);
      assert.deepEqual(reasons(card), ["the interval does not fit the scale: the program's marks are drawn"]);
    }],
    ["an interval of more than 50 marks: its multiples, the question's interval in the facts", { scale: "jug_ml", reading: "250", from: "0", to: "500", interval: "1" }, (card) => {
      const frame = card.frame as { from: number; to: number; mark: number };
      assert.ok((frame.to - frame.from) / frame.mark <= SCALE_MOST_MARKS);
      assert.equal(frame.mark % 1, 0);
      assert.equal(fact(card, "interval")!.text, "1 ml");
      assert.deepEqual(reasons(card), ["the interval makes more than 50 marks: only its multiples are drawn"]);
    }],
    ["a temperature below 0: the thermometer runs below 0", { scale: "thermometer_f", reading: "−12" }, (card) => {
      assert.ok((card.frame as { from: number }).from < -12);
      assert.deepEqual(reasons(card), []);
    }],
    ["a jug below 0: drawn as written, recorded", { scale: "jug_ml", reading: "−50" }, (card) => {
      assert.ok((card.frame as { from: number }).from < -50);
      assert.equal(picture(card).level, -50);
      assert.deepEqual(reasons(card), ["a reading below 0: the scale runs below 0, the reading as written"]);
    }],
    ["a dial below 0: drawn as written, recorded", { scale: "dial_g", reading: "−20" }, (card) => {
      assert.deepEqual(reasons(card), ["a reading below 0: the scale runs below 0, the reading as written"]);
    }],
    ["newtons with a second unit: none drawn, recorded", { scale: "straight_n", reading: "3", second_scale: true }, (card) => {
      assert.equal(picture(card).second, undefined);
      assert.equal(fact(card, "other_unit"), undefined);
      assert.deepEqual(reasons(card), ["newtons have no second unit: none is drawn"]);
    }],
    ["a change of nothing: the change is written 0", { question: "change", scale: "jug_ml", reading: "300", second: "300" }, (card) => {
      assert.equal(fact(card, "change")!.text, "0 ml");
      assert.equal(picture(card).readout.change!.difference, 0);
    }],
    ["a foreign unit mark: the number read alone, recorded", { scale: "jug_ml", reading: "3 cups" }, (card) => {
      assert.equal(picture(card).level, 3);
      assert.deepEqual(reasons(card), ["a unit mark the card does not write: the number is read alone"]);
    }],
    ["the card's own mark, and a degree sign on a thermometer: no record", { scale: "thermometer_c", reading: "−5°", second: undefined }, (card) => {
      assert.equal(picture(card).level, -5);
      assert.deepEqual(reasons(card), []);
    }],
    ["a reading between marks: drawn at its level, the marks either side in the facts", { scale: "jug_ml", reading: "730 ml" }, (card) => {
      assert.equal(picture(card).level, 730);
      assert.equal(fact(card, "between")!.text, "700 ml and 750 ml");
    }],
  ];
  for (const [name, args, check] of rows) {
    const { second, ...rest } = args as { second?: unknown };
    const card = call({ question: "reading", ...rest, ...(second !== undefined ? { second } : {}) });
    check(card);
    assert.ok(name);
  }
});

test("§8: what is refused says why, and how to write a number", () => {
  const refused = (args: Record<string, unknown>, message: RegExp) => assert.throws(() => call(args), message, JSON.stringify(args));
  refused({ question: "reading", scale: "jug_ml", reading: "三百" }, /such as 3, 10\.5 or 2 3\/8/u);
  refused({ question: "reading", scale: "jug_ml", reading: "a few" }, /such as 3, 10\.5 or 2 3\/8/u);
  refused({ question: "reading", scale: "jug_ml", reading: "1 l 250 ml" }, /such as 3, 10\.5 or 2 3\/8/u);
  refused({ question: "reading", scale: "jug_ml", reading: "200000" }, /at most 100000/u);
  refused({ question: "reading", scale: "thermometer_c", reading: "−2000" }, /at least -1000/u);
  refused({ question: "reading", scale: "jug_c", reading: "3" }, /'scale' is one of/u);
  refused({ question: "measure", scale: "jug_ml", reading: "3" }, /'question' is one of/u);
  refused({ question: "change", scale: "jug_ml", reading: "3" }, /second/u);
  refused({ question: "reading", scale: "jug_ml", reading: "3", second: "4" }, /second/u);
  refused({ question: "reading", scale: "jug_ml", reading: "3", title: "x".repeat(121) }, /at most 120 characters/u);
});

test("the learner's sliders: more than one value, within the range, half a mark a step; the card and its frame never change under them", () => {
  for (const scale of SCALE_CHOICES) {
    const { unit } = SCALES[scale]!;
    for (const question of ["reading", "change"] as const) {
      const [first, other] = TYPICAL[unit]!;
      let card = call({ question, scale, reading: first, ...(question === "change" ? { second: other } : {}), second_scale: true });
      const frame = JSON.stringify(card.frame), drawn = size(card), facts = JSON.stringify(componentCardFacts(card));
      for (const path of question === "change" ? ["reading", "second"] : ["reading"]) {
        const limits = parameterLimits(definition, card, path) as { type: "number"; min: number; max: number; step: number };
        assert.equal(limits.type, "number", `${scale} ${path}`);
        assert.ok(limits.max > limits.min, `${scale} ${path}: more than one value`);
        assert.equal(limits.step, (card.frame as { mark: number }).mark / 2);
        const steps = Math.round((limits.max - limits.min) / limits.step);
        for (let at = 0; at <= steps; at += 1) {
          card = applyLearnerSet(definition, card, path, Number((limits.min + at * limits.step).toPrecision(12)));
          assert.equal(size(card), drawn, `${scale} ${path} step ${at}`);
          assert.equal(JSON.stringify(card.frame), frame);
          // The facts read the lesson's values, never the learner's.
          assert.equal(JSON.stringify(componentCardFacts(card)), facts);
        }
      }
      for (const value of [false, true, false]) card = applyLearnerSet(definition, card, "reveal", value);
      assert.equal(size(card), drawn);
    }
  }
});

test("a lesson value past the scale lengthens it once, recorded; one inside it keeps the scale; it never shortens", () => {
  const card = call({ question: "reading", scale: "jug_ml", reading: "300" });
  const inside = planLessonSet(definition, card, "reading", "150").card;
  assert.equal(JSON.stringify(inside.frame), JSON.stringify(card.frame));
  const past = planLessonSet(definition, card, "reading", "900").card;
  assert.ok((past.frame as { to: number }).to >= 900);
  assert.deepEqual(reasons(past), ["the lesson set a reading past the scale: the scale is longer"]);
  const back = planLessonSet(definition, past, "reading", "100").card;
  assert.equal((back.frame as { to: number }).to, (past.frame as { to: number }).to);
  assert.deepEqual(reasons(back), reasons(past));
});

test("the facts (§9) and the card write the same: the reading, the interval, between, the range, the change, the second unit", () => {
  const reading = call({ question: "reading", scale: "dial_kg", reading: "1.5", second_scale: true });
  assert.deepEqual(componentCardFacts(reading).map(({ name, text }) => [name, text]), [
    ["reading", "1.5 kg"], ["interval", "0.1 kg"], ["range", "0 kg to 1.6 kg"], ["other_unit", "≈ 3.31 lb"],
  ]);
  // The card's line, in English, is the fact's text after "reading".
  const drawn = picture(reading);
  assert.equal(english(SCALE_WORDS.reading, { amount: unitWords(english, drawn.unit, drawn.readout.reading) }), `reading ${fact(reading, "reading")!.text}`);
  assert.equal(chinese(SCALE_WORDS.reading, { amount: unitWords(chinese, drawn.unit, drawn.readout.reading) }), "读数 1.5千克");
  const change = call({ question: "change", scale: "jug_ml", reading: "300", second: "100" });
  assert.deepEqual(componentCardFacts(change).map(({ name, text }) => [name, text]), [
    ["reading", "300 ml"], ["second", "100 ml"], ["interval", "20 ml"], ["range", "0 ml to 400 ml"], ["change", "down 200 ml"],
  ]);
  const { before, after, difference } = picture(change).readout.change!;
  const line = (say: typeof english) => say(SCALE_WORDS.change, { before: unitWords(say, "ml", before), after: unitWords(say, "ml", after), change: say(difference > 0 ? SCALE_WORDS.up : SCALE_WORDS.down, { amount: unitWords(say, "ml", Math.abs(difference)) }) });
  assert.equal(line(english), `300 ml → 100 ml: ${fact(change, "change")!.text}`);
  assert.equal(line(chinese), "300毫升 → 100毫升：少了 200毫升");
  // Every unit, in both languages, with a number and alone; a cup is a cup, two are cups.
  for (const [unit, source] of Object.entries(SCALE_UNIT_WORDS)) {
    assert.equal(unitWords(english, unit as keyof typeof SCALE_UNIT_WORDS, 2), scaleAmountText(2, unit as keyof typeof SCALE_UNIT_WORDS), unit);
    assert.notEqual(chinese(source, { n: "2" }), english(source, { n: "2", cups: "cups" }), unit === "°C" || unit === "°F" ? "" : unit);
  }
  assert.equal(scaleAmountText(1, "cup"), "1 cup");
  assert.equal(unitWords(english, "cup", 1), "1 cup");
  assert.deepEqual(["ml", "L", "cup", "fl oz", "g", "kg", "lb", "oz", "°C", "°F", "N"].map((unit) => unitWords(chinese, unit as keyof typeof SCALE_UNIT_WORDS)), ["毫升", "升", "杯", "液量盎司", "克", "千克", "磅", "盎司", "°C", "°F", "牛"]);
  assert.equal(changeText(25, "°C"), "up 25 °C");
  // A hidden change: the two readings are the question's (no ?); the change is ? on the card, the facts as always.
  const hiddenChange = call({ question: "change", scale: "jug_ml", reading: "300", second: "100", reveal: false });
  assert.deepEqual(picture(hiddenChange).readout, { hidden: true, change: { before: 300, after: 100, difference: -200 } });
  assert.equal(fact(hiddenChange, "change")!.text, "down 200 ml");
  assert.deepEqual(marksAround({ from: 0, to: 100, mark: 10 }, 35), { below: 30, above: 40 });
  assert.equal(marksAround({ from: 0, to: 100, mark: 10 }, 30), undefined);
});

test("the second unit (table 4.1): each pair converts both ways; its marks are its own round numbers at their places", () => {
  for (const [unit, other] of Object.entries(SECOND_UNIT)) {
    if (!other) continue;
    const there = convertMeasure(10, unit as keyof typeof SECOND_UNIT, other);
    assert.ok(Math.abs(convertMeasure(there, other, unit as keyof typeof SECOND_UNIT) - 10) < 1e-9, unit);
  }
  assert.equal(convertMeasure(100, "°C", "°F"), 212);
  assert.ok(Math.abs(convertMeasure(1, "kg", "lb") - 2.20462) < 1e-4);
  const card = call({ question: "reading", scale: "thermometer_c", reading: "20", second_scale: true });
  const second = picture(card).second!;
  assert.equal(second.unit, "°F");
  for (const mark of second.marks) assert.ok(Math.abs(convertMeasure(mark.at, "°C", "°F") - mark.value) < 1e-6);
  assert.ok(second.marks.some((mark) => mark.numbered));
});

test("the controls: names in both languages (之前 and 之后 on a change card), values with units, ? only for a hidden reading", () => {
  const labels = definition.labels!;
  assert.deepEqual([labels.reading, labels["reading?question=change"], labels.second, labels.reveal], ["读数", "之前", "之后", "写出答案"]);
  assert.deepEqual([english("读数"), english("之前"), english("之后"), english("写出答案")], ["Reading", "Before", "After", "Show answer"]);
  const address = (name: string) => ({ path: name, parameter: definition.signature.find((each) => each.name === name)! });
  const hidden = call({ question: "reading", scale: "jug_ml", reading: "250", reveal: false });
  assert.equal(definition.valueText!(hidden.args, hidden.frame, address("reading"), 250), "?");
  const shown = call({ question: "reading", scale: "thermometer_c", reading: "−5" });
  assert.equal(definition.valueText!(shown.args, shown.frame, address("reading"), -5), "−5 °C");
  const change = call({ question: "change", scale: "dial_kg", reading: "1.5", second: "2", reveal: false });
  assert.equal(definition.valueText!(change.args, change.frame, address("reading"), 1.5), "1.5 kg");
  assert.equal(definition.valueText!(change.args, change.frame, address("second"), 2), "2 kg");
  assert.equal(definition.valueText!(change.args, change.frame, address("reveal"), true), undefined);
  // The written text Coach tells later sections reads back to the same number.
  assert.equal(definition.written!.text(shown.args, "reading"), "−5 °C");
  assert.equal(call({ question: "reading", scale: "thermometer_c", reading: definition.written!.text(shown.args, "reading") }).args.reading, -5);
});

test("a straight scale's numbers never touch: long ones keep every second (fifth …) number, the unit's name past the last", () => {
  for (const [scale, reading] of [["straight_g", "100000"], ["straight_lb", "75000"], ["straight_kg", "2.4"], ["straight_n", "3.5"], ["straight_oz", "−900"]] as const) {
    const drawn = picture(call({ question: "reading", scale, reading, second_scale: true }));
    const room = (values: number[], from: number, to: number, size: number) => {
      const scaleBy = STRAIGHT_LENGTH / (to - from);
      for (let at = 1; at < values.length; at += 1) {
        const gap = (values[at]! - values[at - 1]!) * scaleBy;
        assert.ok(gap >= (numberWidth(measureText(values[at]!), size) + numberWidth(measureText(values[at - 1]!), size)) / 2 + 4, `${scale}: ${values[at - 1]} and ${values[at]} touch`);
      }
    };
    assert.ok(drawn.labels.length >= 2, scale);
    room(drawn.labels, drawn.from, drawn.to, 15);
    if (drawn.second) room(drawn.second.marks.filter((mark) => mark.numbered).map((mark) => mark.value), convertMeasure(drawn.from, drawn.unit, drawn.second.unit), convertMeasure(drawn.to, drawn.unit, drawn.second.unit), 12);
  }
});
