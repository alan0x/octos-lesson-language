// Held-back answers and practice openings on a component card (decision 0044): where a task opens, what the answer box
// expects (read from the card, never written by an author), the card fixed while it is open, the form check, the
// validator's refusals, normalization, and the player version.
import test from "node:test";
import assert from "node:assert/strict";
import {
  applyLearnerSet, callComponent, checkComponentAnswer, componentAnswerStart, componentHoldSwitches, componentPracticeStart, deriveExecutionRequirements,
  learnerCanSet, componentDefinition, normalizeAuthoringLesson, openComponentAnswer, reduceCanonicalEvents, revealAnsweredComponent,
  validateAuthoringLesson, validateAuthoringSchema, withPracticeOpening, type AuthoringLesson, type ComponentCardState,
} from "../src/index.js";

const host = { lessonId: "l", boardId: "b", baseRevision: 0, regionIntent: "new_topic" as const };
const tenCall = { component: "math/ten_frame@1", args: { first: 6, show_count: true } };
const partsCall = { component: "math/fraction_parts@1", args: { numerator: 3, denominator: 4 } };

function lesson(call: unknown, tasks: unknown[]): AuthoringLesson {
  return {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Cards", goals: ["Read a card"], ...(tasks.length ? { tasks } : {}) },
    steps: [{ key: "s", purpose: "Look", beats: [
      { key: "show", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content: call, place: { relation: "new_region" } }] },
    ] }],
    close: { summary: "Done.", focus: ["card"] },
  } as unknown as AuthoringLesson;
}
const target = (as: string, parameter: string, value: unknown, opens_with?: unknown[]) => ({
  as, prompt: "Make it so.", availability: { kind: "after_lesson" },
  ...(opens_with ? { opens_with } : {}),
  allowed_operations: [{ kind: "parameter_change", node: "card", parameter }],
  completion: { kind: "component_target", node: "card", parameter, value },
});
const answer = (as: string, fact: string, opens_with?: unknown[], extra: Record<string, unknown> = {}) => ({
  as, prompt: "How many?", availability: { kind: "after_lesson" },
  ...(opens_with ? { opens_with } : {}),
  anchor: "card", allowed_operations: [{ kind: "answer_entry" }],
  completion: { kind: "component_answer", node: "card", fact, ...extra },
});
const refusal = (document: AuthoringLesson): string => {
  try { validateAuthoringLesson(document); } catch (error) { return (error as Error).message; }
  return "accepted";
};
const tasksOf = (document: AuthoringLesson) =>
  (normalizeAuthoringLesson(document, host)[0] as unknown as { lesson: { tasks: Array<Record<string, unknown> & { completion: Record<string, unknown> }> } }).lesson.tasks;

test("K2N-08: the frame opens on 9, the learner crosses out 4, the box expects 5 and the counts are off until then", () => {
  const card = callComponent(tenCall);
  const steps = [{ opens_with: [{ parameter: "first", value: 9 }], target: { parameter: "crossed", value: 4 } }];
  const { card: open, expected } = componentAnswerStart(card, steps, undefined, "left");
  assert.deepEqual([open.args.first, open.args.crossed, open.args.show_count], [9, 4, false]);
  assert.deepEqual(expected, { answer: "5", form: "number", label: "剩下几个" });
  assert.deepEqual(open.answering, { fact: "left", hides: ["show_count"], masks: [] });
  // Fixed while it is open: no control changes it, and the core refuses a set that tries.
  const definition = componentDefinition(tenCall.component);
  assert.equal(learnerCanSet(definition, open, "crossed", 5), false);
  assert.throws(() => applyLearnerSet(definition, open, "crossed", 5), /holds an answer back/);
  // Answered: the counts are written again and the card is free.
  const state = reduceCanonicalEvents(normalizeAuthoringLesson(lesson(tenCall, []), host));
  const opened = openComponentAnswer(state, "l:node:card", steps, undefined, "left");
  const revealed = revealAnsweredComponent(opened, "l:node:card").nodes["l:node:card"]!.content as unknown as ComponentCardState;
  assert.equal(revealed.args.show_count, true);
  assert.equal(revealed.answering, undefined);
  assert.equal(learnerCanSet(definition, revealed, "crossed", 5), true);
});

test("K2N-20: 10 and 3 make 13, the learner crosses out 4, the box expects 9; the frame widens as a lesson's set would", () => {
  const card = callComponent(tenCall);
  const steps = [{ opens_with: [{ parameter: "first", value: 10 }, { parameter: "second", value: 3 }], target: { parameter: "crossed", value: 4 } }];
  const { card: open, expected } = componentAnswerStart(card, steps, undefined, "left");
  assert.equal(expected.answer, "9");
  assert.equal(open.frame.frames, 2, "13 counters need a second frame");
});

test("FR-05: the card opens on 12/3, the box expects 12/3 as drawn, the numerator's readout is masked", () => {
  const card = callComponent(partsCall);
  const opening = [{ parameter: "numerator", value: 12 }, { parameter: "denominator", value: 3 }];
  const { card: open, expected } = componentAnswerStart(card, [], opening, "fraction");
  assert.deepEqual(expected, { answer: "12/3", form: "as_drawn", label: "涂色部分是几分之几" });
  assert.deepEqual(open.answering, { fact: "fraction", hides: ["reveal"], masks: ["numerator"] });
  assert.equal(open.args.reveal, false);
  assert.equal(open.frame.wholes, 4, "12/3 needs four wholes: the frame widens");
  // As drawn: 12/3 only; 4, 4/1 and 24/6 are the right amount in the wrong form; 13/3 is wrong.
  const rows: Array<[string, boolean, string | undefined]> = [["12/3", true, undefined], ["4", false, "form"], ["4/1", false, "form"], ["24/6", false, "form"], ["13/3", false, "value"]];
  for (const [text, succeeded, reason] of rows) {
    const check = checkComponentAnswer(expected, text);
    assert.equal(check.readable, true, text);
    assert.equal(check.readable && check.succeeded, succeeded, text);
    assert.equal((check as { reason?: string }).reason, reason, text);
  }
  // A number form takes any equal value, as a numeric answer does.
  assert.deepEqual(checkComponentAnswer({ answer: "5", form: "number" }, "10/2"), { readable: true, value: 5, succeeded: true });
});

test("FR-06: 1/2 opened, cut into 4 by the learner, the box expects 4/8; the split readout is masked, the question's 1/2 stays", () => {
  const card = callComponent(partsCall);
  const steps = [{ opens_with: [{ parameter: "numerator", value: 1 }, { parameter: "denominator", value: 2 }], target: { parameter: "split", value: 4 } }];
  const { card: open, expected } = componentAnswerStart(card, steps, undefined, "recut");
  assert.equal(expected.answer, "4/8");
  assert.deepEqual(open.answering?.masks, ["split"]);
});

test("an opening is one state: written together, checked as the lesson's set would be, refused when settling changes a value", () => {
  const definition = componentDefinition(partsCall.component);
  const card = callComponent(partsCall);
  // 3/4 to 12/3 one value at a time would pass through 12/4 or 3/3; together it is one valid state.
  assert.equal(withPracticeOpening(definition, card, [{ parameter: "numerator", value: 12 }, { parameter: "denominator", value: 3 }]).args.numerator, 12);
  const throwsOn = (opening: unknown[], pattern: RegExp) => assert.throws(() => withPracticeOpening(definition, card, opening as never), pattern);
  throwsOn([{ parameter: "shape", value: "circle" }], /fixed once the component is called/);
  throwsOn([{ parameter: "numerator", value: 2 }, { parameter: "numerator", value: 3 }], /written twice/);
  throwsOn([{ parameter: "numerator", value: "two" }], /./);
  throwsOn([{ parameter: "numerator", value: 30 }, { parameter: "denominator", value: 2 }], /wholes/);
  throwsOn([{ parameter: "colour", value: 1 }], /./);
  // A value an earlier target left stays only where the card can show it: 4 crossed out of 3 counters is refused.
  const ten = callComponent(tenCall);
  assert.throws(() => componentPracticeStart(ten, [{ target: { parameter: "crossed", value: 4 } }, { opens_with: [{ parameter: "first", value: 3 }] }]), /leaves 'crossed' at 4/);
  assert.equal(componentPracticeStart(ten, [{ target: { parameter: "crossed", value: 4 } }, { opens_with: [{ parameter: "first", value: 3 }, { parameter: "crossed", value: 1 }] }]).args.crossed, 1);
  // The lesson's last values stay the lesson's; the learner's moves are gone.
  const start = componentPracticeStart({ ...card, args: { ...card.args, numerator: 1 }, moved: ["numerator"] }, []);
  assert.equal(start.args.numerator, 3);
  assert.deepEqual(start.moved, []);
});

test("a component_answer validates, normalizes with OLL's answer, form and words, and needs player 0.30.0", () => {
  const document = lesson(tenCall, [
    target("cross", "crossed", 4, [{ parameter: "first", value: 9 }]),
    answer("left", "left"),
  ]);
  assert.deepEqual(validateAuthoringSchema(document).errors, [], "the schema takes an opening and a held-back answer without hints");
  validateAuthoringLesson(document);
  const tasks = tasksOf(document);
  // An author's own answer, form and words are allowed by the schema (the validator checks they are OLL's); a fact name that is not one is not.
  assert.deepEqual(validateAuthoringSchema(lesson(tenCall, [answer("a", "left", [{ parameter: "first", value: 9 }], { answer: "9", form: "number", label: "剩下几个" })])).errors, []);
  assert.ok(validateAuthoringSchema(lesson(tenCall, [answer("a", "Left!")])).errors.length > 0);
  assert.ok(validateAuthoringSchema(lesson(tenCall, [{ ...answer("a", "left"), anchor: undefined }])).errors.length > 0, "the box needs its anchor");
  assert.deepEqual(tasks[1]!.completion, { kind: "component_answer", node: "l:node:card", fact: "left", answer: "5", form: "number", label: "剩下几个" });
  assert.equal(tasks[1]!.anchor, "l:node:card");
  assert.deepEqual(tasks[1]!.hints, []);
  const requirements = deriveExecutionRequirements(normalizeAuthoringLesson(document, host));
  assert.ok(requirements.requiredCapabilities.includes("student-tasks:component_answer"));
  assert.ok(requirements.requiredCapabilities.includes("student-tasks:opens_with"));
  assert.equal(requirements.minimumPlayerVersion, "0.30.0");
  // A lesson without either needs what it needed before.
  const before = deriveExecutionRequirements(normalizeAuthoringLesson(lesson(tenCall, [target("cross", "crossed", 2)]), host));
  assert.equal(before.minimumPlayerVersion, "0.28.0");
});

test("the validator refuses an answer the card cannot give where the task opens", () => {
  // The lesson's own numbers: the lesson worked them. Also when a default is written out, a switch flipped, or a value
  // the facts do not read written: every fact reads as at the lesson's last values.
  assert.match(refusal(lesson(tenCall, [answer("a", "left")])), /lesson's own numbers/);
  for (const opening of [[{ parameter: "second", value: 0 }], [{ parameter: "crossed", value: 0 }], [{ parameter: "show_count", value: false }], [{ parameter: "first", value: 6 }]]) {
    assert.match(refusal(lesson(tenCall, [answer("a", "left", opening)])), /lesson's own numbers/, JSON.stringify(opening));
  }
  assert.match(refusal(lesson(partsCall, [answer("a", "fraction", [{ parameter: "as_mixed", value: true }])])), /lesson's own numbers/);
  // A fact the component does not hold back, on this card or at all.
  assert.match(refusal(lesson(tenCall, [answer("a", "fraction", [{ parameter: "first", value: 8 }])])), /not an answer math\/ten_frame holds back/);
  assert.match(refusal(lesson({ component: "shared/bar_chart@1", args: { value_label: "Votes", rows: [{ label: "a", value: 3 }] } }, [answer("a", "total", [{ parameter: "rows.r1.value", value: 4 }])])), /holds no answer back/);
  // No recut until the parts are cut.
  assert.match(refusal(lesson(partsCall, [answer("a", "recut", [{ parameter: "numerator", value: 2 }])])), /no value where the task opens/);
  // An author's answer must be OLL's.
  assert.match(refusal(lesson(tenCall, [answer("a", "left", [{ parameter: "first", value: 9 }], { answer: "8" })])), /'8' is not '9'/);
  assert.equal(refusal(lesson(tenCall, [answer("a", "left", [{ parameter: "first", value: 9 }], { answer: "9", form: "number" })])), "accepted");
  // Anchored on its own card, with one answer_entry.
  assert.match(refusal(lesson(tenCall, [{ ...answer("a", "left", [{ parameter: "first", value: 9 }]), anchor: "other" }])), /anchor is completion.node/);
  assert.match(refusal(lesson(tenCall, [{ ...answer("a", "left", [{ parameter: "first", value: 9 }]), allowed_operations: [{ kind: "parameter_change" }] }])), /answer_entry/);
  // A target's opening is checked too, and the next task opens from it.
  assert.match(refusal(lesson(tenCall, [target("t", "crossed", 2, [{ parameter: "frame_size", value: "5" }])])), /fixed once the component is called/);
  assert.equal(refusal(lesson(tenCall, [target("t", "crossed", 4, [{ parameter: "first", value: 9 }]), target("u", "crossed", 8)])), "accepted");
  assert.match(refusal(lesson(tenCall, [target("t", "crossed", 4, [{ parameter: "first", value: 3 }])])), /./);
});

test("a target before a held-back answer holds that answer's switches off; never the switch the target moves", () => {
  const ten = callComponent({ component: "math/ten_frame@1", args: { first: 6, show_count: true } });
  const held = componentHoldSwitches(ten, ["left"], "crossed");
  assert.deepEqual([held.args.show_count, held.holding], [false, ["show_count"]]);
  assert.equal(learnerCanSet(componentDefinition("math/ten_frame@1"), held, "show_count", true), false);
  assert.equal(learnerCanSet(componentDefinition("math/ten_frame@1"), held, "crossed", 2), true);
  // A target on the switch itself could not be met if held: it is not held.
  assert.equal(componentHoldSwitches(ten, ["left"], "show_count"), ten);
  // The next task starts from the lesson's values, with nothing held.
  assert.equal(componentPracticeStart(held, []).holding, undefined);
});

test("open item 3 (owner): a 'how many more to make ten' question is refused where the answer is 0; asked elsewhere it holds", () => {
  const ten = callComponent(tenCall);
  // A whole number of tens (10, 20) and no counters at all: no counters make the next ten.
  for (const opening of [[{ parameter: "first", value: 10 }], [{ parameter: "first", value: 20 }], [{ parameter: "first", value: 7 }, { parameter: "second", value: 3 }], [{ parameter: "first", value: 0 }]]) {
    assert.throws(() => componentAnswerStart(ten, [], opening, "to_ten"), /'to_ten' is 0 where the task opens/u, JSON.stringify(opening));
  }
  assert.equal(componentAnswerStart(ten, [], [{ parameter: "first", value: 13 }], "to_ten").expected.answer, "7");
  // Only the question that has no answer: left and total at 10 are asked as before.
  assert.equal(componentAnswerStart(ten, [], [{ parameter: "first", value: 10 }], "total").expected.answer, "10");
  assert.equal(componentAnswerStart(ten, [], [{ parameter: "first", value: 10 }, { parameter: "crossed", value: 3 }], "left").expected.answer, "7");
});
