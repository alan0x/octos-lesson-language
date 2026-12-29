// The hundred grid and the fraction strips as teaching instruments (decision 0049): `area`, `reveal` and `aligned`, what
// each card writes and says, the taps on the picture, a card whose size nothing on it changes, and every lesson written
// before them drawn from the same picture, under the same requirements.
import test from "node:test";
import assert from "node:assert/strict";
import {
  applyLearnerSet, callComponent, componentCardFacts, componentDefinition, deriveExecutionRequirements, learnerCanSet, normalizeAuthoringLesson, planLessonSet,
  type AuthoringLesson, type ComponentCardState, type JsonObject,
} from "../../core/src/index.js";
import {
  hundredGridColumns, hundredGridTerms, planCounters, stripPartPlace, stripsComparisonStrips, stripsComparisonTerms, type CountersPicture, type FractionStripsPicture,
  type FractionStripsPlan, type HundredGridPicture, type HundredGridPlan,
} from "../src/index.js";

const failing = (path: string, message: string): never => { throw new Error(`${path}: ${message}`); };
const grid = (args: JsonObject) => callComponent({ component: "math/hundred_grid@1", args }, "content", failing);
const strips = (fractions: Array<[number, number, string?]>, more: JsonObject = {}) => callComponent({
  component: "math/fraction_strips@1", args: { strips: fractions.map(([numerator, denominator, label]) => ({ numerator, denominator, ...(label ? { label } : {}) })), ...more },
}, "content", failing);
const pictureOf = <T>(card: ComponentCardState) => card.derived as unknown as T;
const planOf = <T>(card: ComponentCardState) => planCounters(card.derived as unknown as CountersPicture) as unknown as T;
const sizeOf = (card: ComponentCardState) => { const plan = planOf<{ width: number; height: number }>(card); return `${plan.width}×${plan.height}`; };
const tapped = (card: ComponentCardState, kind: string, place = 0) => componentDefinition(card.component)!.tap!(card.args, card.frame, { kind, place });
const facts = (card: ComponentCardState) => Object.fromEntries(componentCardFacts(card).map((fact) => [fact.name, fact.text]));

test("an area card says what its squares are, counts by columns, and compares a side with an area", () => {
  assert.deepEqual(facts(grid({ shaded: 70, area: "square_decimeter" })), { area: "70 cm²", columns: "10 × 7 = 70", sides: "1 dm = 10 cm", whole_area: "1 dm² = 100 cm²" });
  assert.deepEqual(facts(grid({ shaded: 35, area: "square_meter" })), { area: "35 dm²", columns: "10 × 3 + 5 = 35", sides: "1 m = 10 dm", whole_area: "1 m² = 100 dm²" });
  assert.deepEqual([0, 10, 35, 100, 135].map((shaded) => { const { full, extra } = hundredGridColumns(pictureOf(grid({ shaded }))); return [full, extra]; }), [[0, 0], [1, 0], [3, 5], [10, 0], [13, 5]]);
  // No fraction, decimal or percent stands on it, asked for or not.
  assert.deepEqual(hundredGridTerms(pictureOf(grid({ shaded: 70, area: "square_decimeter", show_percent: true }))), []);
  // The area is of whole small squares: tenths have none.
  assert.throws(() => grid({ shaded: 7, unit: "tenths", area: "square_decimeter" }), /area/);
});

test("a hidden answer is a ? wherever it would stand, takes no tap, and keeps its room", () => {
  const shown = grid({ shaded: 35, show_percent: true }), hidden = grid({ shaded: 35, show_percent: true, reveal: false });
  assert.equal(sizeOf(hidden), sizeOf(shown));
  assert.deepEqual(hundredGridTerms(pictureOf(hidden)), ["?"]);
  for (const kind of ["add", "all", "clear"]) assert.equal(tapped(hidden, kind), undefined);
  // The learner has no control of it: only the lesson turns it.
  assert.equal(learnerCanSet(componentDefinition("math/hundred_grid@1")!, hidden, "reveal", true), false);
  const pair = strips([[1, 2], [1, 4]], { reveal: false });
  assert.equal(sizeOf(pair), sizeOf(strips([[1, 2], [1, 4]])));
  for (const kind of ["align", "more", "fewer", "part"]) assert.equal(tapped(pair, kind), undefined);
});

test("the grid's taps fill, add, fill all and clear by columns, and never past the squares drawn", () => {
  const card = grid({ shaded: 35, area: "square_decimeter" });
  assert.deepEqual(tapped(card, "add"), { path: "shaded", value: 40 }, "a begun column is finished first");
  assert.deepEqual(tapped(grid({ shaded: 40 }), "add"), { path: "shaded", value: 50 });
  assert.deepEqual(tapped(card, "fill", 7), { path: "shaded", value: 70 });
  assert.deepEqual(tapped(card, "all"), { path: "shaded", value: 100 });
  assert.deepEqual(tapped(card, "clear"), { path: "shaded", value: 0 });
  assert.deepEqual(tapped(card, "fill", 11), { path: "shaded", value: 100 });
  assert.deepEqual(tapped(grid({ shaded: 135 }), "all"), { path: "shaded", value: 200 });
  assert.deepEqual(tapped(grid({ shaded: 7, unit: "tenths" }), "add"), { path: "shaded", value: 8 }, "a tenth is a column");
});

test("the strips' taps cut, shade and line up; what the card refuses, a tap does not change", () => {
  const card = strips([[1, 2], [2, 3]]);
  assert.deepEqual(tapped(card, "align"), { path: "aligned", value: true });
  assert.deepEqual(tapped(card, "more", 1), { path: "strips.r2.denominator", value: 4 });
  assert.deepEqual(tapped(card, "fewer", 0), { path: "strips.r1.denominator", value: 1 });
  assert.equal(tapped(strips([[2, 2], [1, 2]]), "fewer"), undefined, "two shaded parts cannot fit in one");
  assert.equal(tapped(strips([[1, 1], [1, 2]]), "fewer", 0), undefined, "one part is the whole strip");
  assert.equal(tapped(strips([[1, 12], [1, 2]]), "more", 0), undefined, "twelve parts at most");
  assert.equal(tapped(strips([[1, 8], [1, 4]], { common_unit: true }), "more", 1), undefined, "8 and 5 have no common unit of 24 or fewer");
  assert.deepEqual(tapped(card, "part", stripPartPlace(1, 0)), { path: "strips.r2.numerator", value: 1 });
  assert.equal(tapped(card, "part", stripPartPlace(1, 3)), undefined);
  assert.equal(tapped(card, "more", 2), undefined);
});

test("two strips are compared in the lesson's order, with any of < = >; three and four from least to greatest", () => {
  const signs = (fractions: Array<[number, number]>) => stripsComparisonTerms(pictureOf(strips(fractions))).filter((term) => typeof term === "string").join("");
  assert.deepEqual([[[1, 2], [1, 4]], [[1, 2], [1, 6]], [[1, 2], [1, 2]], [[1, 5], [1, 3]], [[2, 3], [4, 6]]].map((pair) => signs(pair as Array<[number, number]>)), [">", ">", "=", "<", "="]);
  assert.deepEqual(stripsComparisonStrips(pictureOf(strips([[1, 2], [1, 4]]))).filter((index) => index !== undefined), [0, 1]);
  assert.equal(signs([[1, 2], [1, 3], [1, 4]]), "<<");
  assert.deepEqual(stripsComparisonStrips(pictureOf(strips([[1, 2], [1, 3], [1, 4], [2, 8]]))).filter((index) => index !== undefined), [2, 3, 1, 0], "each keeps its strip's colour");
});

test("equal fractions end on one line, unequal ones on lines of their own; pushing the strips together never resizes the card", () => {
  for (const fractions of [[[1, 2], [1, 4]], [[2, 3], [4, 6]], [[1, 2], [1, 3], [1, 4]], [[1, 2], [2, 4], [3, 6], [5, 10]]] as Array<Array<[number, number]>>) {
    const apart = strips(fractions), together = strips(fractions, { aligned: true }), plan = planOf<FractionStripsPlan>(together);
    assert.equal(sizeOf(apart), sizeOf(together));
    assert.equal(plan.ends.x.length, new Set(fractions.map(([n, d]) => n / d)).size);
    // Together, each strip meets the one above it; apart, none overlap.
    plan.strips.slice(1).forEach((strip, index) => {
      const above = plan.strips[index]!;
      assert.ok(Math.abs(above.box.y + above.shift + above.box.height - (strip.box.y + strip.shift)) < 0.01);
      assert.ok(strip.box.y > above.box.y + above.box.height);
    });
  }
});

test("one size for every amount and both hidden states, on every kind of card", () => {
  for (const args of [{ area: "square_decimeter" }, { area: "square_meter" }, { show_percent: true }, {}] as JsonObject[]) {
    const sizes = new Set([0, 10, 35, 70, 100].flatMap((shaded) => [true, false].map((reveal) => sizeOf(grid({ ...args, shaded, reveal })))));
    assert.equal(sizes.size, 1, JSON.stringify(args));
  }
  const drawn = grid({ shaded: 0, area: "square_decimeter" }), definition = componentDefinition("math/hundred_grid@1")!;
  for (const shaded of [10, 99, 100]) assert.equal(sizeOf(applyLearnerSet(definition, drawn, "shaded", shaded, failing)), sizeOf(drawn));
  const plan = planOf<HundredGridPlan>(drawn);
  // Bigger than the 220 of before, for a TV; and with the card's words and buttons, above a 960×540 page's caption.
  assert.ok(plan.grids[0]!.box.width >= 260);
  assert.ok(plan.buttons.all.y + plan.buttons.all.height <= 296 && plan.relation!.y + plan.relation!.height <= plan.buttons.all.y);
});

const lesson = (component: string, args: JsonObject, sets: Array<[string, unknown]> = []): AuthoringLesson => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring", lesson: { mode: "explain", language: "zh-CN", title: "T", goals: ["G"] },
  steps: [{ key: "s", purpose: "P", beats: [
    { key: "a", say: "看。", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content: { component, args }, place: { relation: "new_region" } }] },
    ...(sets.length ? [{ key: "b", say: "变。", actions: sets.map(([path, value]) => ({ do: "set", target: `card.${path}`, value })) }] : []),
  ] }],
  close: { summary: "Done.", focus: ["card"] },
} as unknown as AuthoringLesson);
const needs = (component: string, args: JsonObject, sets?: Array<[string, unknown]>) =>
  deriveExecutionRequirements(normalizeAuthoringLesson(lesson(component, args, sets), { lessonId: "l", boardId: "b", baseRevision: 0, regionIntent: "new_topic" }));

test("a lesson needs a new parameter's feature only when it writes it; one from before asks for no more than it did", () => {
  const two = { strips: [{ numerator: 1, denominator: 2 }, { numerator: 1, denominator: 4 }] };
  const news = (requirements: ReturnType<typeof needs>) => requirements.requiredCapabilities.filter((each) => /hundred-grid-|fraction-strips-/.test(each)).sort();
  assert.deepEqual(news(needs("math/hundred_grid@1", { shaded: 35 }, [["shaded", 60]])), []);
  assert.deepEqual(news(needs("math/fraction_strips@1", two, [["reveal", false]])), []);
  assert.deepEqual(news(needs("math/hundred_grid@1", { shaded: 0, area: "square_decimeter" }, [["reveal", false]])), ["plugin:math/hundred-grid-area@1", "plugin:math/hundred-grid-reveal@1"]);
  assert.deepEqual(news(needs("math/fraction_strips@1", two, [["aligned", true]])), ["plugin:math/fraction-strips-aligned@1"]);
});

test("parameters used only in a practice opening require their introducing math version", () => {
  for (const [parameter, value] of [["area", "square_meter"], ["reveal", false], ["aligned", true]] as const) {
    const pair = parameter === "aligned";
    const authored = pair ? lesson("math/fraction_strips@1", { strips: [{ numerator: 1, denominator: 2 }, { numerator: 1, denominator: 4 }] })
      : lesson("math/hundred_grid@1", { shaded: 0 });
    const target = { node: "card", parameter: pair ? "strips.r2.denominator" : "shaded" };
    authored.lesson.tasks = [{
      as: "change", prompt: "Change it.", availability: { kind: "after_lesson" }, opens_with: [{ parameter, value }],
      allowed_operations: [{ kind: "parameter_change", ...target }], completion: { kind: "component_target", ...target, value: pair ? 3 : 70 },
    }];
    const events = normalizeAuthoringLesson(authored, { lessonId: "l", boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
    assert.equal(deriveExecutionRequirements(events).requiredPlugins?.math, "0.28.0", parameter);
  }
});

test("a card that uses none of them holds the picture it always held", () => {
  assert.deepEqual(Object.keys(pictureOf<HundredGridPicture>(grid({ shaded: 35 }))).filter((key) => ["area", "area_room", "hidden"].includes(key)), []);
  assert.deepEqual(Object.keys(pictureOf<FractionStripsPicture>(strips([[1, 2], [1, 4]]))).filter((key) => key === "aligned"), []);
});

test("a lesson may turn a card into an area card, and between its two units; the card has the room from the start", () => {
  const definition = componentDefinition("math/hundred_grid@1")!;
  const from = grid({ shaded: 100, area: "square_decimeter" });
  const meters = planLessonSet(definition, from, "area", "square_meter", failing).card;
  assert.equal(facts(meters).whole_area, "1 m² = 100 dm²");
  assert.equal(sizeOf(meters), sizeOf(from));
  const none = planLessonSet(definition, from, "area", "none", failing).card;
  assert.equal(sizeOf(none), sizeOf(from), "back to the written forms, on the same card");
  assert.equal(facts(none).percent, "100%");
});
