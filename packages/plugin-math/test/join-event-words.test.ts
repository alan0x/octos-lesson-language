// Decision 0043 §20 (owner 2026-12-14): the sample space's and the two-way table's `join` has no default and is required
// only where it decides the event (two or more marked stages with combine none; a marked row and a marked column), never
// for count or missing and never because of given marks; a call without it is refused by name. The event is named in
// words on the card (both languages, a fixed row) and in the facts, from the event as data: the bag's labels without
// replacement, a stage's alternatives grouped, not around the whole, a number rule in words.
import test from "node:test";
import assert from "node:assert/strict";
import { applyLearnerSet, callComponent, componentCardFacts, normalizeAuthoringLesson, reduceCanonicalEvents, type ComponentCardState, type JsonObject } from "../../core/src/index.js";
import { SAMPLE_SPACE_COMPONENT, TWO_WAY_COMPONENT, planCounters, renderCounters, type CountersPicture } from "../src/index.js";
import { sampleSpaceJoinDecides, type SampleSpacePicture } from "../src/sample-space-component.js";
import { twoWayJoinDecides, type TwoWayPicture } from "../src/two-way-component.js";
import { EVENT_ROW, eventTextWidth, eventWordsLines, eventWordsText, type EventWords } from "../src/event-words.js";
import { uiText } from "../../web-runtime/src/ui-localization.js";

const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const space = (args: JsonObject) => callComponent({ component: "math/sample_space@1", args }, "content", failing);
const table = (args: JsonObject) => callComponent({ component: "math/two_way@1", args }, "content", failing);
// Played back from recorded events: a card a new call may no longer write (no event marked, §20) still draws.
const recordedSpace = (args: JsonObject) => callComponent({ component: "math/sample_space@1", args }, "content", failing, undefined, { recorded: true });
const recordedTable = (args: JsonObject) => callComponent({ component: "math/two_way@1", args }, "content", failing, undefined, { recorded: true });
const facts = (card: ComponentCardState) => Object.fromEntries(componentCardFacts(card).map((fact) => [fact.name, fact.text]));
const english = (source: string, values: Record<string, string | number> = {}) => uiText("en-US", source, values);
const chinese = (source: string, values: Record<string, string | number> = {}) => uiText("zh-CN", source, values);
const coin = (marks: { H?: JsonObject; T?: JsonObject } = {}) => [{ label: "H", ...(marks.H ?? {}) }, { label: "T", ...(marks.T ?? {}) }];
const bag = (marks: { red?: JsonObject; blue?: JsonObject } = {}) => [{ label: "red", count: 3, ...(marks.red ?? {}) }, { label: "blue", count: 2, ...(marks.blue ?? {}) }];
const die = (marked: number[] = [], field = "event") => Array.from({ length: 6 }, (_, k) => ({ label: String(k + 1), number: k + 1, ...(marked.includes(k + 1) ? { [field]: true } : {}) }));
const PETS = (rows: JsonObject[], columns: JsonObject[], more: JsonObject = {}) => ({ rows, columns, ...more });
const BOYS = { label: "Boys", first: 8, second: 7 }, GIRLS = { label: "Girls", first: 9, second: 6 };

// --- join: required only where it decides ---

test("sample_space: two or more marked stages (combine none) need join; a call without it is refused by name", () => {
  const ss03 = { question: "probability", first: coin({ H: { event: true } }), second: coin({ H: { event: true } }) };
  assert.throws(() => space(ss03), /content\/args\/join: 'join' is required here: the first, second stages carry event marks/);
  assert.throws(() => space({ ...ss03, question: "given", first: coin({ H: { event: true, given: true } }) }), /'join' is required here/);
  assert.throws(() => space({ question: "probability", first: coin({ H: { event: true } }), second: coin(), third: coin({ H: { event: true } }) }), /the first, third stages carry/);
  // Without replacement the second stage's marks are read by row place, so they count as the second stage's.
  assert.throws(() => space({ question: "probability", first: bag({ red: { event: true } }), second: bag({ red: { event: true } }), replace: false }), /'join' is required here/);
  // A value outside the choices is refused by the choice check (never read as and).
  assert.throws(() => space({ ...ss03, join: "both" }), /join/);
  // Written: drawn, each as written ("at least one head" is or: 3/4; both heads is and: 1/4).
  assert.equal(facts(space({ ...ss03, join: "or" })).answer, "3/4");
  assert.equal(facts(space({ ...ss03, join: "and" })).answer, "1/4");
});

test("sample_space: join is never required for count, a number rule, one marked stage or given marks", () => {
  const cases: Array<[string, JsonObject]> = [
    ["count with marks on two stages", { question: "count", first: coin({ H: { event: true } }), second: coin({ H: { event: true } }) }],
    ["combine sum with marks on two stages", { question: "probability", first: die([6]), second: die([6]), combine: "sum", condition: "equal", number: 7 }],
    ["one marked stage", { question: "probability", first: coin({ H: { event: true } }), second: coin() }],
    ["given marks on two stages, the event on one", { question: "given", first: die([6, 5], "given"), second: die([1], "given"), third: die([6]) }],
  ];
  for (const [name, args] of cases) {
    assert.equal(sampleSpaceJoinDecides(args), false, name);
    space(args);
  }
  // Nothing marked: join decides nothing; a new call is refused for its missing event (not for join), a recorded one draws.
  assert.equal(sampleSpaceJoinDecides({ question: "probability", first: coin(), second: coin() }), false);
  assert.throws(() => space({ question: "probability", first: coin(), second: coin() }), (error: Error) => /no outcome carries event: true/.test(error.message) && !/'join'/.test(error.message));
  recordedSpace({ question: "probability", first: coin(), second: coin() });
});

// Coach asks every create of these two cards for join (owner 2026-12-14). Where it decides nothing, and or or changes
// nothing: the picture, the facts (the event in words among them) and the settle records are those of no join at all.
test("join written where it decides nothing changes nothing drawn, no fact, no event words and no note", () => {
  const without = (args: JsonObject) => { const { join: _join, ...rest } = args; return rest; };
  const seen = (card: ComponentCardState) => JSON.stringify({ derived: card.derived, frame: card.frame, settled: card.settled ?? [], facts: componentCardFacts(card) });
  const cases: Array<[string, (args: JsonObject) => ComponentCardState, JsonObject]> = [
    ["sample_space count, nothing marked", space, { question: "count", first: coin(), second: coin() }],
    ["sample_space combine sum, marks on two stages", space, { question: "probability", first: die([6]), second: die([6]), combine: "sum", condition: "equal", number: 7 }],
    ["sample_space combine product, given", space, { question: "given", first: die([6], "given"), second: die(), combine: "product", condition: "prime" }],
    ["sample_space one marked stage", space, { question: "probability", first: coin({ H: { event: true } }), second: coin() }],
    ["sample_space one marked stage, not", space, { question: "probability", first: coin({ H: { event: true } }), second: die(), not: true }],
    ["sample_space one marked stage of three", space, { question: "probability", first: coin(), second: coin(), third: coin({ T: { event: true } }) }],
    ["sample_space given marks on two stages, the event on one", space, { question: "given", first: die([6, 5], "given"), second: die([1], "given"), third: die([6]) }],
    ["sample_space without replacement, one marked stage", space, { question: "probability", first: bag({ red: { event: true } }), second: bag(), replace: false }],
    ["two_way missing, a row and a column marked", table, { question: "missing", ...PETS([{ ...BOYS, event: true }, GIRLS], [{ label: "Cats", event: true }, { label: "Dogs" }]) }],
    ["two_way one row marked", table, { question: "probability", ...PETS([{ ...BOYS, event: true }, GIRLS], [{ label: "Cats" }, { label: "Dogs" }]) }],
    ["two_way two rows marked", table, { question: "probability", ...PETS([{ ...BOYS, event: true }, { ...GIRLS, event: true }], [{ label: "Cats" }, { label: "Dogs" }]) }],
    ["two_way one column marked, given row", table, { question: "given", ...PETS([{ ...BOYS, given: true }, GIRLS], [{ label: "Cats", event: true, given: true }, { label: "Dogs" }]) }],
  ];
  for (const [name, call, args] of cases) {
    const base = seen(call(without(args)));
    for (const join of ["and", "or"]) assert.equal(seen(call({ ...args, join })), base, `${name}, join ${join}`);
  }
  // count with marks on two stages: the count, the facts and the notes are the same; the marked outcomes the grid
  // highlights follow join (and: both marked; or: either), as they followed the default and in 0.46.0.
  const count = { question: "count", first: coin({ H: { event: true } }), second: coin({ H: { event: true } }) };
  const facts = (card: ComponentCardState) => JSON.stringify({ settled: card.settled ?? [], facts: componentCardFacts(card) });
  const highlighted = (card: ComponentCardState) => (card.derived as unknown as SampleSpacePicture).outcomes.filter((outcome) => outcome.event).length;
  assert.equal(facts(space({ ...count, join: "or" })), facts(space(count)));
  assert.equal(facts(space({ ...count, join: "and" })), facts(space(count)));
  assert.deepEqual([highlighted(space(count)), highlighted(space({ ...count, join: "and" })), highlighted(space({ ...count, join: "or" }))], [1, 1, 3]);
});

test("two_way: a marked row and a marked column need join; one way, given marks or missing never do", () => {
  const both = PETS([{ ...BOYS, event: true }, GIRLS], [{ label: "Cats", event: true }, { label: "Dogs" }]);
  assert.throws(() => table({ question: "probability", ...both }), /content\/args\/join: 'join' is required here: a row and a column both carry event marks/);
  assert.throws(() => table({ question: "given", ...both, rows: [{ ...BOYS, event: true, given: true }, GIRLS] }), /'join' is required here/);
  assert.equal(facts(table({ question: "probability", ...both, join: "or" })).probability, "24/30 = 4/5 = 0.8 = 80%");
  const fine: JsonObject[] = [
    { question: "missing", ...both },
    { question: "probability", ...PETS([{ ...BOYS, event: true }, { ...GIRLS, event: true }], [{ label: "Cats" }, { label: "Dogs" }]) },
    { question: "given", ...PETS([{ ...BOYS, given: true }, GIRLS], [{ label: "Cats", event: true, given: true }, { label: "Dogs" }]) },
  ];
  for (const args of fine) { assert.equal(twoWayJoinDecides(args), false, JSON.stringify(args)); table(args); }
});

test("no learner control can make a card need join: the rule reads only values fixed at the call", () => {
  const space1 = space({ question: "given", join: "or", first: coin({ H: { event: true, given: true } }), second: coin({ H: { event: true } }), steps: 2 });
  for (const [name, value] of [["whole", "given"], ["whole", "all"], ["steps", 0], ["steps", 4], ["reveal", false]] as const) applyLearnerSet(SAMPLE_SPACE_COMPONENT, space1, name, value, failing);
  const table1 = table({ question: "given", join: "and", ...PETS([{ ...BOYS, event: true, given: true }, GIRLS], [{ label: "Cats", event: true }, { label: "Dogs" }]) });
  for (const [name, value] of [["whole", "given"], ["whole", "table"], ["reveal", false]] as const) applyLearnerSet(TWO_WAY_COMPONENT, table1, name, value, failing);
});

// --- The event in words ---

const wordsOf = (card: ComponentCardState) => (card.derived as unknown as SampleSpacePicture | TwoWayPicture).event_words!;

test("the event in words, both languages, on the card and in the facts", () => {
  const atLeastOne = space({ question: "probability", join: "or", first: coin({ H: { event: true } }), second: coin({ H: { event: true } }) });
  assert.equal(eventWordsText(wordsOf(atLeastOne), chinese), "事件：第1次是H 或 第2次是H");
  assert.equal(eventWordsText(wordsOf(atLeastOne), english), "Event: stage 1 is H or stage 2 is H");
  assert.equal(facts(atLeastOne).event_in_words, "first: H or second: H");
  // Without replacement: the bag's labels, whatever the later stage wrote.
  const noReplace = space({ question: "probability", join: "and", first: bag({ red: { event: true } }), second: [{ label: "green", count: 7, event: true }, { label: "x", count: 2 }], replace: false });
  assert.equal(eventWordsText(wordsOf(noReplace), english), "Event: stage 1 is red and stage 2 is red");
  // A stage's alternatives grouped; not around the whole.
  const grouped = space({ question: "probability", join: "and", not: true, first: die([1, 2]), second: die([6]) });
  assert.equal(eventWordsText(wordsOf(grouped), english), "Event: not ((stage 1 is 1 or 2) and stage 2 is 6)");
  assert.equal(eventWordsText(wordsOf(grouped), chinese), "事件：不是（(第1次是1 或 2) 且 第2次是6）");
  assert.equal(facts(grouped).event_in_words, "not ((first: 1 or 2) and second: 6)");
  // A number rule; nothing marked.
  const rule = space({ question: "probability", first: die(), second: die(), combine: "sum", condition: "at_least", number: 10 });
  assert.equal(eventWordsText(wordsOf(rule), english), "Event: the sum of the first two ≥ 10");
  assert.equal(eventWordsText(wordsOf(rule), chinese), "事件：前两次的和 ≥ 10");
  assert.equal(facts(rule).event_in_words, "the first two stages' sum is at least 10");
  const prime = space({ question: "probability", first: die(), second: die(), combine: "product", condition: "prime" });
  assert.equal(eventWordsText(wordsOf(prime), english), "Event: the product of the first two is prime");
  assert.equal(eventWordsText(wordsOf(recordedSpace({ question: "probability", first: coin(), second: coin() })), english), "Event: no outcome marked");
  // The two-way table: rows and columns, the whole table when nothing is marked.
  const piano = table({ question: "probability", join: "or", ...PETS([{ ...BOYS, event: true }, GIRLS], [{ label: "Cats", event: true }, { label: "Dogs" }]) });
  assert.equal(eventWordsText(wordsOf(piano), english, new Set(), true), "Event: Boys or Cats");
  assert.equal(eventWordsText(wordsOf(piano), chinese, new Set(), true), "事件：Boys 或 Cats");
  assert.equal(eventWordsText(wordsOf(recordedTable({ question: "probability", ...PETS([BOYS, GIRLS], [{ label: "Cats" }, { label: "Dogs" }]) })), english, new Set(), true), "Event: the whole table");
  // count and missing name no event.
  assert.equal((space({ question: "count", first: coin(), second: coin() }).derived as unknown as SampleSpacePicture).event_words, undefined);
  assert.equal((table({ question: "missing", ...PETS([BOYS, GIRLS], [{ label: "Cats" }, { label: "Dogs" }]) }).derived as unknown as TwoWayPicture).event_words, undefined);
});

test("the event row fits: two lines at the least size or more, the longest groups by their count when needed; the row never grows", () => {
  const width = 560 - 32;
  const label = (k: number, chinese = false) => (chinese ? "红".repeat(23) : "W".repeat(23)) + String.fromCharCode(65 + k);
  for (const [name, text, long] of [["en", english, false], ["zh", chinese, true]] as const) {
    const twelve = (stage: number): { stage: number; labels: string[] } => ({ stage, labels: Array.from({ length: 12 }, (_, k) => label(k, long)) });
    const cases: EventWords[] = [
      { kind: "marks", not: true, join: "or", groups: [twelve(1), twelve(2), twelve(3)] },
      { kind: "marks", not: false, join: "and", groups: [{ stage: 1, labels: [label(0, long)] }, { stage: 2, labels: [label(1, long)] }, { stage: 3, labels: [label(2, long)] }] },
      { kind: "marks", not: true, join: "or", groups: [{ axis: "rows", labels: [0, 1, 2].map((k) => label(k, long)) }, { axis: "columns", labels: [3, 4, 5].map((k) => label(k, long)) }] },
    ];
    for (const words of cases) {
      const fitted = eventWordsLines(words, text, width, true);
      assert.ok(fitted.lines.length <= EVENT_ROW.lines, `${name}: ${fitted.lines.length} lines`);
      // Three stages of twelve marked each, all written by their count (nothing left to cut): 14.6 in English, the one case
      // under the row's least size, drawn smaller rather than leaving the row.
      const allShort = words.kind === "marks" && fitted.short.length === words.groups.length && words.groups.every((group) => group.labels.length > 1);
      assert.ok(fitted.size >= (allShort ? 14.5 : EVENT_ROW.least), `${name}: size ${fitted.size}`);
      for (const line of fitted.lines) assert.ok(eventTextWidth(line, fitted.size) <= width, `${name}: ${line}`);
      // The connective is still written between the groups.
      if (words.kind === "marks" && words.join) assert.match(fitted.lines.join(" "), name === "en" ? new RegExp(` ${words.join} `) : / [或且] /);
    }
  }
});

test("two lines break before a connective, the event's own first, not inside a group", () => {
  const width = 560 - 32;
  const three = (labels: string[][], join: "and" | "or", not = false): EventWords => ({ kind: "marks", not, join, groups: labels.map((each, k) => ({ stage: k + 1, labels: each })) });
  for (const [name, text, or, and] of [["en", english, "or", "and"], ["zh", chinese, "或", "且"]] as const) {
    const cases: [EventWords, string][] = [
      [three([["A", "B"], ["E", "F"], ["G", "I"]], "or"), or],
      [three([["W".repeat(23) + "A", "W".repeat(23) + "B"], ["W".repeat(23) + "E", "W".repeat(23) + "F"], ["W".repeat(23) + "G", "W".repeat(23) + "I"]], "or"), or],
      [three([["red marble", "blue marble", "green marble"], ["yellow marble", "white marble"]], "and", true), and],
    ];
    for (const [words, word] of cases) {
      const fitted = eventWordsLines(words, text, width);
      if (fitted.lines.length < 2) continue;
      assert.ok(fitted.lines[1]!.startsWith(`${word} `), `${name}: ${JSON.stringify(fitted.lines)}`);
    }
  }
});

test("a label is never split across the two lines; the row fits at its least size or more", () => {
  const W = (n: number, last: string, zh: boolean) => (zh ? "红 " : "W ").repeat(n).trim() + last;
  for (const [name, text, zh] of [["en", english, false], ["zh", chinese, true]] as const) {
    // The card's row: 560 wide, 16 each side.
    for (const width of [528]) {
      for (const n of [1, 2, 4, 6, 8, 11]) {
        for (const join of ["and", "or"] as const) {
          // Labels with spaces inside (up to 23 characters), as "red marble" has.
          const labels = [W(n, "A", zh), W(n, "B", zh), W(n, "C", zh), W(n, "D", zh)];
          const words: EventWords = { kind: "marks", not: n % 2 === 0, join, groups: [{ stage: 1, labels: labels.slice(0, 2) }, { stage: 2, labels: [labels[2]!] }, { stage: 3, labels: [labels[3]!, "E"] }] };
          const fitted = eventWordsLines(words, text, width);
          const at = `${name} ${width} ${n} ${join}`;
          assert.ok(fitted.size >= EVENT_ROW.least, `${at}: size ${fitted.size}`);
          if (fitted.lines.length === 2) assert.match(fitted.lines[1]!, zh ? /^(或|且) / : /^(or|and) /u, `${at}: ${JSON.stringify(fitted.lines)}`);
        }
      }
    }
  }
});

// --- Recorded lessons (owner 2026-12-14): a new call needs join; a recorded call played back reads it as and ---

const lessonWith = (content: JsonObject) => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring", lesson: { mode: "explain", language: "en-US", title: "Join", goals: ["Look"] },
  steps: [{ key: "s", purpose: "Look", beats: [{ key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content, place: { relation: "new_region" } }] }] }],
  close: { summary: "Done.", focus: ["card"] },
});
const normalized = (content: JsonObject) => normalizeAuthoringLesson(lessonWith(content) as never, { lessonId: "recorded", boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
/** The recorded events with the card's join taken out, as a lesson recorded before §20 holds them. */
const withoutJoin = (events: unknown[]) => JSON.parse(JSON.stringify(events), (key, value) => (value && typeof value === "object" && !Array.isArray(value) && typeof value.component === "string" && value.args && typeof value.args === "object" ? { ...value, args: Object.fromEntries(Object.entries(value.args).filter(([name]) => name !== "join")) } : value));
const cardOf = (state: ReturnType<typeof reduceCanonicalEvents>) => Object.values(state.nodes).find((node) => (node as { kind?: string }).kind === "component") as { content: ComponentCardState } | undefined;
const TWO_HEADS = { component: "math/sample_space@1", args: { question: "probability", first: coin({ H: { event: true } }), second: coin({ H: { event: true } }) } };
const PIANO = { component: "math/two_way@1", args: { question: "probability", ...PETS([{ ...BOYS, label: "Piano", event: true }, { ...GIRLS, label: "No piano" }], [{ label: "Violin", event: true }, { label: "No violin" }]) } };

test("a new call without join where it decides is refused: the call, the lesson's own check and its events all name join", () => {
  for (const content of [TWO_HEADS, PIANO]) {
    assert.throws(() => callComponent(content as JsonObject), /'join' is required here/u, content.component);
    assert.throws(() => normalized(content as JsonObject), /'join' is required here/u, `${content.component}: authoring`);
  }
});

test("a recorded call played back without join reads it as and (as it was drawn); a recorded join is kept, or stays or", () => {
  for (const content of [TWO_HEADS, PIANO]) {
    for (const join of ["and", "or"] as const) {
      const events = normalized({ ...content, args: { ...content.args, join } } as JsonObject) as unknown[];
      const kept = cardOf(reduceCanonicalEvents(events as never));
      assert.equal(kept?.content.args.join, join, `${content.component} ${join}: recorded join kept`);
      if (join === "or") assert.match(facts(kept!.content).event_in_words!, / or /u, content.component);
    }
    const old = withoutJoin(normalized({ ...content, args: { ...content.args, join: "and" } } as JsonObject) as unknown[]);
    assert.equal(JSON.stringify(old).includes("\"join\":"), false, `${content.component}: the recorded call has no join`);
    const played = cardOf(reduceCanonicalEvents(old as never));
    assert.equal(played?.content.args.join, "and", `${content.component}: read as and`);
    assert.match(facts(played!.content).event_in_words!, / and /u, content.component);
    // Only playback reads it so: the same call made new is still refused.
    assert.throws(() => callComponent(content as JsonObject), /'join' is required here/u);
  }
});

// A new probability or given card marks its event (owner 2026-12-14); a recorded one played back draws as it was drawn.
/** The recorded events with every event mark taken out, as a lesson recorded before the check could hold them. */
const withoutMarks = (events: unknown[]) => JSON.parse(JSON.stringify(events), (key, value) => (key === "event" && value === true ? undefined : value));

test("a new probability or given card with no event marked is refused, in the call and the lesson's own check; a recorded one plays back", () => {
  const marked = [{ ...TWO_HEADS, args: { ...TWO_HEADS.args, join: "and" } }, { ...PIANO, args: { ...PIANO.args, join: "and" } }];
  for (const content of marked) {
    const unmarked = withoutMarks([content])[0] as JsonObject;
    assert.equal(JSON.stringify(unmarked).includes("\"event\":true"), false);
    assert.throws(() => callComponent(unmarked), /carries event: true.*when the card is created.*reveal: false/u, content.component);
    assert.throws(() => normalized(unmarked), /carries event: true.*when the card is created/u, `${content.component}: authoring`);
    const old = withoutMarks(normalized(content as JsonObject) as unknown[]);
    assert.equal(JSON.stringify(old).includes("\"event\":true"), false, `${content.component}: the recorded call has no event mark`);
    const played = cardOf(reduceCanonicalEvents(old as never));
    assert.ok(played, `${content.component}: played back`);
    assert.ok((played!.content.settled ?? []).some((record) => /no outcome is marked event|no category is marked/u.test(record.reason)), `${content.component}: drawn as before, with its note`);
  }
});

// --- Drawn ---

class FakeNode {
  children: FakeNode[] = [];
  dataset: Record<string, string> = {};
  attributes = new Map<string, string>();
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
const rowOf = (svg: FakeNode) => svg.all().filter((node) => node.classes().includes("event-row"));

test("the event row is drawn for probability and given, inside the card, and not for count or missing", () => {
  const cards: Array<[ComponentCardState, string | undefined]> = [
    [space({ question: "probability", join: "or", first: coin({ H: { event: true } }), second: coin({ H: { event: true } }) }), "事件：第1次是H 或 第2次是H"],
    [space({ question: "given", first: die([6], "given"), second: die([6]) }), "事件：第2次是6"],
    [space({ question: "count", first: coin(), second: coin() }), undefined],
    [table({ question: "probability", join: "or", ...PETS([{ ...BOYS, event: true }, GIRLS], [{ label: "Cats", event: true }, { label: "Dogs" }]) }), "事件：Boys 或 Cats"],
    [table({ question: "missing", ...PETS([BOYS, GIRLS], [{ label: "Cats" }, { label: "Dogs" }]) }), undefined],
  ];
  for (const [card, expected] of cards) {
    const row = rowOf(drawn(card));
    if (expected === undefined) { assert.equal(row.length, 0); continue; }
    assert.equal(row.length, 1);
    assert.equal(row[0]!.getAttribute("data-text"), expected);
    const plan = planCounters(card.derived as unknown as CountersPicture) as unknown as { height: number; event?: { y: number; height: number }; answer: { y: number } };
    assert.ok(plan.event && plan.event.y + plan.event.height <= plan.answer.y && plan.answer.y < plan.height);
  }
});
