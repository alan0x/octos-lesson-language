// Decision 0046 (Living Math lite): a mark on a run of a formula, a link between two runs, and a math line that
// continues an earlier one. Authoring validation, canonical events, the board state, and the player they need.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  deriveExecutionRequirements,
  normalizeAuthoringLesson,
  reduceCanonicalEvents,
  validateAuthoringLesson,
  validateAuthoringSchema,
  type AuthoringAction,
  type AuthoringLesson,
} from "../src/index.js";

const host = { lessonId: "lesson-living-math", boardId: "board-1", baseRevision: 0, regionIntent: "new_topic" as const };

const write = (as: string, latex: string, extra: Record<string, unknown> = {}): AuthoringAction => ({
  do: "write", as, kind: "math", role: "derivation", content: { latex },
  place: as === "a" ? { relation: "new_region", region_role: "work" } : { relation: "below", anchor: "a" }, ...extra,
} as AuthoringAction);

function lesson(actions: AuthoringAction[], later: AuthoringAction[] = []): AuthoringLesson {
  return {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Logs", goals: ["Multiply two logs"] },
    steps: [
      { key: "one", purpose: "Write the facts", beats: [{ key: "b1", say: "First the facts.", actions }] },
      ...(later.length ? [{ key: "two", purpose: "Use them", beats: [{ key: "b2", say: "Now combine.", actions: later }] }] : []),
    ],
    close: { summary: "mn = 2", focus: ["a"] },
  } as AuthoringLesson;
}

const facts = [write("a", "2^m = 3 \\Rightarrow m = \\log_2 3"), write("b", "mn = \\log_2 3 \\cdot \\log_3 4")];

test("a mark, a link and a continued line validate, against the schema too", () => {
  const document = lesson(facts, [
    write("c", "mn = \\frac{\\lg 3}{\\lg 2} \\cdot \\frac{\\lg 4}{\\lg 3}", { continues: "b" }),
    { do: "mark", target: { node: "c", text: "\\lg 3", nth: 2 }, style: "loop", label: "cancels" } as AuthoringAction,
    { do: "link", from: { node: "a", text: "\\log_2 3" }, to: { node: "b", text: "\\log_2 3" } } as AuthoringAction,
  ]);
  assert.deepEqual(validateAuthoringSchema(document).errors ?? [], []);
  validateAuthoringLesson(document);
});

test("canonical events: continues names the node; math.mark and math.link carry node ids, text and nth", () => {
  const document = lesson(facts, [
    write("c", "mn = \\frac{\\lg 4}{\\lg 2} = 2", { continues: "b" }),
    { do: "mark", target: { node: "c", text: "= 2" }, style: "box" } as AuthoringAction,
    { do: "link", from: { node: "a", text: "\\log_2 3" }, to: { node: "c", text: "\\lg 4" }, label: "same" } as AuthoringAction,
  ]);
  const events = normalizeAuthoringLesson(document, host);
  const actions = events.flatMap((event) => event.step?.beats ?? []).flatMap((beat) => Object.values(beat.stage).flat());
  const nodeId = (alias: string) => actions.find((action) => action.op === "board.create" && action.node && JSON.stringify(action.node.content).includes(alias === "a" ? "2^m" : alias === "b" ? "\\\\log_3 4" : "= 2"))!.node!.id;
  const created = actions.find((action) => action.op === "board.create" && action.node?.continues !== undefined)!;
  assert.equal(created.node!.continues, nodeId("b"));
  const mark = actions.find((action) => action.op === "math.mark")!;
  assert.deepEqual(mark.mark, { target: { node_id: nodeId("c"), text: "= 2", nth: 1 }, style: "box" });
  const link = actions.find((action) => action.op === "math.link")!;
  assert.deepEqual(link.link, { from: { node_id: nodeId("a"), text: "\\log_2 3", nth: 1 }, to: { node_id: nodeId("c"), text: "\\lg 4", nth: 1 }, label: "same" });

  // The board keeps a mark on the node it marks, a link on the node it ends at; other nodes are as before.
  const board = reduceCanonicalEvents(events);
  assert.deepEqual(board.nodes[nodeId("c")]!.marks, [{ id: mark.action_id, ...mark.mark }]);
  assert.deepEqual(board.nodes[nodeId("c")]!.links, [{ id: link.action_id, ...link.link }]);
  assert.equal("marks" in board.nodes[nodeId("a")]!, false);
  assert.equal("links" in board.nodes[nodeId("b")]!, false);
  assert.equal(board.nodes[nodeId("c")]!.continues, nodeId("b"));

  const requirements = deriveExecutionRequirements(events);
  assert.equal(requirements.minimumPlayerVersion, "0.31.0");
  for (const feature of ["action:math.mark", "action:math.link", "math:continues"]) assert.ok(requirements.requiredCapabilities.includes(feature), feature);
});

test("a lesson without marks, links or continued lines needs no new player feature", () => {
  const events = normalizeAuthoringLesson(lesson(facts), host);
  const requirements = deriveExecutionRequirements(events);
  for (const feature of ["action:math.mark", "action:math.link", "math:continues"]) assert.equal(requirements.requiredCapabilities.includes(feature), false, feature);
  const board = reduceCanonicalEvents(events);
  for (const node of Object.values(board.nodes)) for (const field of ["marks", "links", "continues"]) assert.equal(field in node, false, field);
});

for (const [why, later, pattern] of [
  ["a mark on a card not written yet", [{ do: "mark", target: { node: "c", text: "x" }, style: "loop" }, write("c", "x = 1")], /not a math card this lesson has written/u],
  ["a mark on a card that is not math", [{ do: "write", as: "n", kind: "note", role: "explanation", content: { text: "Hi" }, place: { relation: "below", anchor: "a" } }, { do: "mark", target: { node: "n", text: "Hi" }, style: "loop" }], /not a math card this lesson has written/u],
  ["a link to an unknown card", [{ do: "link", from: { node: "a", text: "m" }, to: { node: "zz", text: "m" } }], /not a math card this lesson has written/u],
  ["an unknown style", [{ do: "mark", target: { node: "a", text: "m" }, style: "circle" }], /style/u],
  ["a label of 13 characters", [{ do: "mark", target: { node: "a", text: "m" }, style: "loop", label: "thirteen char" }], /label/u],
  ["an empty label", [{ do: "mark", target: { node: "a", text: "m" }, style: "loop", label: " " }], /label/u],
  ["nth 0", [{ do: "mark", target: { node: "a", text: "m", nth: 0 }, style: "loop" }], /nth/u],
  ["nth 10", [{ do: "mark", target: { node: "a", text: "m", nth: 10 }, style: "loop" }], /nth/u],
  ["empty text", [{ do: "mark", target: { node: "a", text: " " }, style: "loop" }], /text/u],
  ["an unknown target field", [{ do: "mark", target: { node: "a", text: "m", at: 1 }, style: "loop" }], /target field/u],
  ["a mark with an alias", [{ do: "mark", as: "m1", target: { node: "a", text: "m" }, style: "loop" }], /no alias/u],
  ["a style on a connect", [{ do: "connect", as: "k", from: "a", to: "b", relation: "next", style: "loop" }], /style/u],
  ["continues on a note", [{ do: "write", as: "n", kind: "note", role: "explanation", content: { text: "Hi" }, place: { relation: "below", anchor: "a" }, continues: "a" }], /Only a math card continues/u],
  // Playback order, not list order: the card is written after the speech, the mark plays during it.
  ["a mark during the speech on a card written after it", [{ do: "write", as: "c", kind: "math", role: "derivation", content: { latex: "x = 1" }, place: { relation: "below", anchor: "a" }, when: "after_speech" }, { do: "mark", target: { node: "c", text: "x" }, style: "loop" }], /not a math card this lesson has written/u],
  ["continues of a card not written yet", [write("c", "x = 1", { continues: "d" }), write("d", "x = 2")], /not a math card this lesson has written/u],
  ["continues on a revise", [{ do: "revise", target: "a", content: { latex: "m = 1" }, reason: "fix", continues: "b" }], /Only a new math card continues/u],
] as Array<[string, AuthoringAction[], RegExp]>) {
  test(`refused: ${why}`, () => {
    assert.throws(() => validateAuthoringLesson(lesson(facts, later)), pattern);
  });
}

test("no example lesson has a mark, a link or a continued line (their goldens stand as before)", async () => {
  const root = process.cwd();
  const manifest = JSON.parse(await readFile(resolve(root, "examples/manifest.json"), "utf8")) as Array<{ name: string }>;
  for (const entry of manifest) {
    const source = await readFile(resolve(root, "examples", entry.name, "lesson.authoring.json"), "utf8");
    assert.equal(/"do":\s*"(?:mark|link)"|"continues":\s*"/u.test(source), false, entry.name);
  }
});
