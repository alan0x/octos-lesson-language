/**
 * An optional text written empty, or as spaces only, is read as left out, with a record (owner 2026-12-12, after the
 * 2B-7a schema probe: a reply wrote the balance's `box_label` and `unit` as "" and the card was refused). Every
 * first-party component's optional text, top-level and in rows: the card and its facts are those of the call without the
 * field; only the record differs. Required text, numbers written as text, other types and length limits stay strict.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  FIRST_PARTY_COMPONENTS, callComponent, componentCardFacts, parameterApplies,
  type ComponentCardState, type ComponentDefinition, type ComponentParameter, type JsonObject,
} from "../../core/src/index.js";
import { CALLS } from "./component-sample-calls.js";

const optionalText = (parameter: ComponentParameter) => parameter.type === "text" && !parameter.required && !parameter.program;

/** Each component's optional text inputs: top-level, and row fields as `rows.field`. */
function inventory(definition: ComponentDefinition): { top: string[]; rows: string[] } {
  const top = definition.signature.filter(optionalText).map((parameter) => parameter.name);
  const rows = definition.signature.filter((parameter) => parameter.type === "rows" && !parameter.program)
    .flatMap((parameter) => (parameter.rows?.fields ?? []).filter(optionalText).map((field) => `${parameter.name}.${field.name}`));
  return { top, rows };
}

const call = (definition: ComponentDefinition, args: JsonObject) => callComponent({ component: `${definition.id}@${definition.major}`, args });
/** The card as drawn and told: everything but the settle records. */
const drawn = (card: ComponentCardState) => ({ args: card.args, frame: card.frame, derived: card.derived, lesson_args: card.lesson_args, facts: componentCardFacts(card) });

test("the inventory: every optional text input of every first-party component, top-level and in rows", () => {
  const each = FIRST_PARTY_COMPONENTS.map((definition) => ({ id: definition.id, ...inventory(definition) }));
  const top = each.filter((entry) => entry.top.length), any = each.filter((entry) => entry.top.length || entry.rows.length);
  const counts = {
    top_fields: top.reduce((sum, entry) => sum + entry.top.length, 0), top_components: top.length,
    all_fields: any.reduce((sum, entry) => sum + entry.top.length + entry.rows.length, 0), all_components: any.length,
  };
  console.log(JSON.stringify({ counts, by_component: Object.fromEntries(any.map((entry) => [entry.id, [...entry.top, ...entry.rows]])) }));
  // area_model's first_whole and second_whole (decision 0045 §2) are the last two.
  assert.deepEqual(counts, { top_fields: 49, top_components: 31, all_fields: 58, all_components: 33 });
});

test("an empty or spaces-only optional text draws the card and facts of the call without it, recorded, never refused", () => {
  const exercised = new Set<string>();
  for (const definition of FIRST_PARTY_COMPONENTS) {
    const { top, rows } = inventory(definition);
    for (const base of CALLS[definition.id] ?? []) {
      const without = call(definition, base);
      for (const name of top) {
        const parameter = definition.signature.find((each) => each.name === name)!;
        // A text its set requires stays strict (below); one another set's text: an empty one is left out too.
        if (parameter.required_when && parameterApplies(definition, base, parameter)) continue;
        const { [name]: _given, ...omitted } = base;
        const reference = call(definition, omitted);
        for (const empty of ["", "   "]) {
          const card = call(definition, { ...omitted, [name]: empty });
          assert.deepEqual(drawn(card), drawn(reference), `${definition.id} ${name}=${JSON.stringify(empty)}`);
          assert.deepEqual(card.settled?.[0], { field: name, from: { value: empty }, to: {}, reason: "an empty optional text is read as left out" }, `${definition.id} ${name}: recorded first`);
          assert.deepEqual(card.settled?.slice(1), reference.settled ?? [], `${definition.id} ${name}: the other records as without it`);
        }
        exercised.add(`${definition.id} ${name}`);
      }
      for (const path of rows) {
        const [list, field] = path.split(".") as [string, string];
        const given = base[list];
        if (!Array.isArray(given) || !given.length) continue;
        const withoutField = given.map((row, index) => {
          if (index !== 0) return row;
          const { [field]: _dropped, ...rest } = row as JsonObject;
          return rest;
        });
        const reference = call(definition, { ...base, [list]: withoutField });
        for (const empty of ["", " \t "]) {
          const card = call(definition, { ...base, [list]: withoutField.map((row, index) => (index === 0 ? { ...(row as JsonObject), [field]: empty } : row)) });
          assert.deepEqual(drawn(card), drawn(reference), `${definition.id} ${path}=${JSON.stringify(empty)}`);
          assert.deepEqual(card.settled?.[0], { field: `${list}[0].${field}`, from: { value: empty }, to: {}, reason: "an empty optional text is read as left out" });
        }
        exercised.add(`${definition.id} ${path}`);
      }
    }
    // Every input is exercised by at least one call of the shared table.
    for (const name of [...top, ...rows]) {
      const parameter = definition.signature.find((each) => each.name === name);
      if (parameter?.required_when && (CALLS[definition.id] ?? []).every((base) => parameterApplies(definition, base, parameter))) continue;
      assert.ok(exercised.has(`${definition.id} ${name}`), `${definition.id} ${name}: no call of the table exercises it`);
    }
  }
  // Without a write the record is absent: a card that drew before draws exactly as before.
  for (const definition of FIRST_PARTY_COMPONENTS) for (const base of CALLS[definition.id] ?? []) {
    assert.ok(!(call(definition, base).settled ?? []).some((record) => record.reason === "an empty optional text is read as left out"), definition.id);
  }
});

test("required text, numbers written as text, other types and length limits stay strict", () => {
  // A required row text: a bar chart row's label.
  const bar = FIRST_PARTY_COMPONENTS.find((each) => each.id === "shared/bar_chart")!;
  const rows = (CALLS["shared/bar_chart"]![0]!.rows as JsonObject[]).slice(0, 3);
  assert.equal(bar.signature.find((each) => each.name === "rows")!.rows!.fields.find((each) => each.name === "label")!.required, true);
  assert.throws(() => call(bar, { ...CALLS["shared/bar_chart"]![0]!, rows: [{ ...rows[0]!, label: "" }, ...rows.slice(1)] }), /'label' is text/u);
  assert.throws(() => call(bar, { ...CALLS["shared/bar_chart"]![0]!, value_label: "" }), /'value_label' is text/u, "a required top-level text");
  // A number written as text (the balance's block value) and a choice are not text: empty stays refused.
  const balance = FIRST_PARTY_COMPONENTS.find((each) => each.id === "math/balance")!;
  const counts = { left_boxes: 0, left_units: 0, left_groups: 1, right_boxes: 0, right_units: 0, right_groups: 1 };
  assert.throws(() => call(balance, { ...counts, question: "compare", left_blocks: [{ value: "" }], right_units: 1 }), /number written as text/u);
  assert.throws(() => call(balance, { ...counts, question: "compare", right_units: 1, letter: "" }), /'letter' is one of/u);
  // Length limits: a written text over its limit is refused as before.
  assert.throws(() => call(balance, { ...counts, question: "compare", right_units: 1, box_label: "x".repeat(25) }), /at most 24 characters/u);
  // The 2B-7a S10 reply with its texts left out: the counts are now required, so it is refused for them, never drawn 0 = 0.
  assert.throws(() => call(balance, { question: "solve", left_groups: 3, box_label: "", unit: "", heavier: "level", reveal: true }), /'left_boxes' is required/u);
  // S10 as the question writes it, its optional texts empty: the card of 3(x + 2) = 21, recorded.
  const s10 = call(balance, { question: "solve", left_groups: 3, left_boxes: 1, left_units: 2, right_groups: 1, right_boxes: 0, right_units: 21, box_label: "", unit: " ", heavier: "level", reveal: true });
  const facts = Object.fromEntries(componentCardFacts(s10).map((fact) => [fact.name, fact.text]));
  assert.equal(facts.left, "3(x + 2)");
  assert.equal(facts.right, "21");
  assert.equal(facts.expanded, "3(x + 2) = 3x + 6");
  assert.equal(facts.solution, "x = 5");
  assert.deepEqual(s10.settled?.slice(0, 2).map((record) => record.field), ["box_label", "unit"]);
});

test("spaces past a text's declared length are refused, as any text past it is; spaces within it are left out", () => {
  // Owner 2026-12-12: the balance's unit (at most 12) took 13 spaces and left them out while 13 letters were refused.
  // Every optional text with a limit, top-level and in rows: at the limit, left out and recorded; one past it, refused.
  const checked = new Set<string>();
  for (const definition of FIRST_PARTY_COMPONENTS) {
    const { top, rows } = inventory(definition);
    for (const base of CALLS[definition.id] ?? []) {
      for (const name of top) {
        const parameter = definition.signature.find((each) => each.name === name)!;
        const limit = parameter.allowed?.max_length;
        // One its set requires stays strict; one another question's set holds is refused for that, whatever its length.
        if (limit === undefined || (parameter.required_when && parameterApplies(definition, base, parameter)) || !parameterApplies(definition, base, parameter)) continue;
        const { [name]: _given, ...omitted } = base;
        const at = call(definition, { ...omitted, [name]: " ".repeat(limit) });
        assert.deepEqual(drawn(at), drawn(call(definition, omitted)), `${definition.id} ${name}: ${limit} spaces`);
        assert.throws(() => call(definition, { ...omitted, [name]: " ".repeat(limit + 1) }), new RegExp(`at most ${limit} characters`, "u"), `${definition.id} ${name}: ${limit + 1} spaces`);
        assert.throws(() => call(definition, { ...omitted, [name]: "x".repeat(limit + 1) }), new RegExp(`at most ${limit} characters`, "u"), `${definition.id} ${name}: ${limit + 1} letters`);
        checked.add(`${definition.id} ${name}`);
      }
      for (const path of rows) {
        const [list, field] = path.split(".") as [string, string];
        const limit = definition.signature.find((each) => each.name === list)!.rows!.fields.find((each) => each.name === field)!.allowed?.max_length;
        const given = base[list];
        if (limit === undefined || !Array.isArray(given) || !given.length) continue;
        const withText = (text: string) => ({ ...base, [list]: given.map((row, index) => (index === 0 ? { ...(row as JsonObject), [field]: text } : row)) });
        const { [field]: _dropped, ...first } = given[0] as JsonObject;
        assert.deepEqual(drawn(call(definition, withText(" ".repeat(limit)))), drawn(call(definition, { ...base, [list]: [first, ...given.slice(1)] })), `${definition.id} ${path}: ${limit} spaces`);
        assert.throws(() => call(definition, withText(" ".repeat(limit + 1))), new RegExp(`at most ${limit} characters`, "u"), `${definition.id} ${path}: ${limit + 1} spaces`);
        checked.add(`${definition.id} ${path}`);
      }
    }
  }
  console.log(JSON.stringify({ limited_inputs_checked: checked.size }));
  assert.ok(checked.has("math/balance unit"));
  assert.ok(checked.has("math/balance left_blocks.label"));
  const balance = FIRST_PARTY_COMPONENTS.find((each) => each.id === "math/balance")!;
  const counts = { left_boxes: 0, left_units: 0, left_groups: 1, right_boxes: 0, right_units: 0, right_groups: 1 };
  assert.throws(() => call(balance, { ...counts, question: "compare", right_units: 1, unit: " ".repeat(13) }), /'unit' is at most 12 characters/u);
  assert.equal(call(balance, { ...counts, question: "compare", right_units: 1, unit: " ".repeat(12) }).args.unit, undefined);
});
