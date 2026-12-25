import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { sandboxWidgetLesson, sandboxWidgetSamples } from "../../web-runtime/test/sandbox-widget-samples.js";
import { resolve } from "node:path";
import {
  applyCanonicalAction,
  assertExecutionSupported,
  deriveExecutionRequirements,
  assertExecutionDeclaration,
  createSemanticBoardState,
  normalizeAuthoringLesson,
  reduceCanonicalEvents,
  type AuthoringLesson,
  type CanonicalEvent,
  type NormalizationHost,
  type ResourceContext,
} from "../../core/src/index.js";
import {
  HeadlessLessonPlayer,
  projectLessonEvents,
  PlaybackError,
  buildPlaybackOutline,
  compilePlaybackOperations,
  runPlaybackConformance,
} from "../src/index.js";

interface ManifestEntry extends NormalizationHost {
  name: string;
  contextFile?: string;
  resourceContext?: ResourceContext;
}

const root = process.cwd();
const manifest = JSON.parse(await readFile(resolve(root, "examples/manifest.json"), "utf8")) as ManifestEntry[];
const lessons = await Promise.all(manifest.map(async (entry) => {
  const directory = resolve(root, "examples", entry.name);
  const host = {
    ...entry,
    ...(entry.contextFile ? { resourceContext: JSON.parse(await readFile(resolve(directory, entry.contextFile), "utf8")) as ResourceContext } : {}),
  };
  const authoring = JSON.parse(await readFile(resolve(directory, "lesson.authoring.json"), "utf8")) as AuthoringLesson;
  return { entry: host, events: normalizeAuthoringLesson(authoring, host) };
}));
const quadratic = lessons.find((item) => item.entry.name === "quadratic")!;
const quadraticV2 = lessons.find((item) => item.entry.name === "quadratic-v2")!;
const geometryV2 = lessons.find((item) => item.entry.name === "geometry-auxiliary-line-v2")!;
const scienceV2 = lessons.find((item) => item.entry.name === "science-transpiration-v2")!;
const englishV2 = lessons.find((item) => item.entry.name === "english-relative-clause-v2")!;

function localId(value: string | undefined): string | undefined {
  return value?.split(":").at(-1);
}

function playToBeatEnds(events: CanonicalEvent[]) {
  const player = new HeadlessLessonPlayer(events);
  return player.playAll()
    .filter((frame) => frame.operation.type === "beat.end")
    .map((frame) => ({
      beat: localId(frame.operation.beat_id)!,
      board: frame.projection.board!,
    }));
}

test("every golden lesson passes headless playback conformance", () => {
  for (const lesson of lessons) {
    const result = runPlaybackConformance(lesson.events);
    assert.equal(result.final_state_matches_reducer, true);
    assert.ok(result.operation_count > result.action_count);
    assert.ok(result.action_count > 0);
    assert.ok(result.checkpoint_count > 0);
    assert.equal(result.final_revision, lesson.entry.baseRevision + lesson.events.length - 2);
  }
});

test("during_speech actions are enclosed by narration markers", () => {
  const operations = compilePlaybackOperations(quadratic.events);
  const beat = operations.filter((operation) => operation.beat_id === quadratic.events[1]!.step!.beats[0]!.id);
  const narrationBegin = beat.findIndex((operation) => operation.type === "narration.begin");
  const narrationEnd = beat.findIndex((operation) => operation.type === "narration.end");
  const duringActions = beat.map((operation, index) => ({ operation, index })).filter(({ operation }) => operation.type === "action.apply" && operation.phase === "during_speech");
  assert.ok(narrationBegin >= 0 && narrationEnd > narrationBegin);
  assert.ok(duringActions.every(({ index }) => index > narrationBegin && index < narrationEnd));
});

test("the board grows progressively instead of exposing the final lesson", () => {
  const player = new HeadlessLessonPlayer(quadratic.events);
  const finalNodeCount = Object.keys(reduceCanonicalEvents(quadratic.events).nodes).length;
  const actionFrames = player.playAll().filter((frame) => frame.operation.type === "action.apply");
  const firstCreate = actionFrames.find((frame) => frame.operation.action?.op === "board.create")!;
  assert.equal(Object.keys(firstCreate.projection.board!.nodes).length, 1);
  assert.ok(Object.keys(firstCreate.projection.board!.nodes).length < finalNodeCount);
  assert.equal(Object.keys(actionFrames.at(-1)!.projection.board!.nodes).length, finalNodeCount);
});

test("geometry V2 constructs the proof progressively at teaching keyframes", () => {
  const frames = playToBeatEnds(geometryV2.events);
  assert.deepEqual(frames.map((frame) => frame.beat), [
    "show-givens-and-goal",
    "draw-ad",
    "match-isosceles-sides",
    "match-midpoint-halves",
    "mark-common-side",
    "conclude-sss",
    "derive-angle-bisector",
    "compare-d-angles",
    "use-straight-angle",
    "conclude-perpendicular",
    "show-proof-route",
  ]);

  const node = (name: string) => `lesson-geometry-v2-001:node:${name}`;
  const connection = (name: string) => `lesson-geometry-v2-001:connection:${name}`;
  const fragment = (nodeName: string, name: string) => `${node(nodeName)}:fragment:${name}`;
  const emphasis = (board: (typeof frames)[number]["board"], owner: string, target: string) => {
    const entries = board.nodes[owner]?.emphasis ?? board.connections[owner]?.emphasis ?? [];
    return entries.filter((entry) => {
      const canonicalTarget = entry.target as { fragment_id?: string; connection_id?: string };
      return canonicalTarget.fragment_id === target || canonicalTarget.connection_id === target;
    }).at(-1)?.emphasis;
  };
  const rows = (frame: (typeof frames)[number]) => frame.board.nodes[node("sss-table")]?.content.rows as unknown[][] | undefined;

  assert.equal(frames[0]!.board.connections[connection("auxiliary-ad")], undefined, "AD must not exist before the construction beat");
  assert.ok(frames[1]!.board.connections[connection("auxiliary-ad")], "the construction beat must draw AD");
  assert.equal(rows(frames[2]!)?.length, 1, "first side pair should create one evidence row");
  assert.equal(rows(frames[3]!)?.length, 2, "second side pair should add exactly one row");
  assert.equal(rows(frames[4]!)?.length, 3, "the common side should complete the third row");

  assert.equal(emphasis(frames[2]!.board, node("clean-diagram"), fragment("clean-diagram", "side-ab")), "focus");
  assert.equal(emphasis(frames[3]!.board, node("clean-diagram"), fragment("clean-diagram", "side-ab")), "resolved");
  assert.equal(emphasis(frames[3]!.board, node("clean-diagram"), fragment("clean-diagram", "segment-bd")), "focus");
  assert.equal(emphasis(frames[4]!.board, connection("auxiliary-ad"), connection("auxiliary-ad")), "focus");
  assert.equal(emphasis(frames[5]!.board, connection("auxiliary-ad"), connection("auxiliary-ad")), "resolved");

  assert.deepEqual(frames[2]!.board.focus, [node("clean-diagram"), node("sss-table")]);
  assert.deepEqual(frames[5]!.board.focus, [node("sss-table"), node("congruence-result")]);
  assert.deepEqual(frames[6]!.board.focus, [node("angle-result")]);
  assert.deepEqual(frames[7]!.board.focus, [node("perpendicular-derivation")]);
  assert.match(String(frames[8]!.board.nodes[node("perpendicular-derivation")]?.content.latex), /180\^\\circ/);
  assert.doesNotMatch(String(frames[8]!.board.nodes[node("perpendicular-derivation")]?.content.latex), /\\perp/);
  assert.match(String(frames[9]!.board.nodes[node("perpendicular-derivation")]?.content.latex), /\\perp/);
  assert.deepEqual(frames[10]!.board.focus, ["lesson-geometry-v2-001:group:summary-group"]);
});

test("quadratic V2 completes the square progressively at teaching keyframes", () => {
  const frames = playToBeatEnds(quadraticV2.events);
  assert.deepEqual(frames.map((frame) => frame.beat), [
    "show-problem-and-goal",
    "isolate-quadratic-part",
    "halve-linear-coefficient",
    "build-perfect-square",
    "add-and-subtract-nine",
    "replace-with-square",
    "simplify-constant",
    "locate-vertex",
    "read-vertex-and-axis",
    "describe-translation",
    "show-complete-route",
  ]);

  const node = (name: string) => `lesson-quadratic-v2-001:node:${name}`;
  const fragment = (nodeName: string, name: string) => `${node(nodeName)}:fragment:${name}`;
  const emphasis = (board: (typeof frames)[number]["board"], owner: string, target: string) => {
    const entries = board.nodes[owner]?.emphasis ?? [];
    return entries.filter((entry) => (entry.target as { fragment_id?: string }).fragment_id === target).at(-1)?.emphasis;
  };

  assert.equal(frames[1]!.board.nodes[node("half-coefficient")], undefined, "coefficient calculation must wait for its own Beat");
  assert.equal(emphasis(frames[1]!.board, node("original"), fragment("original", "linear")), "focus");
  assert.match(String(frames[2]!.board.nodes[node("half-coefficient")]?.content.fragments?.[2]?.latex), /=3/);
  assert.equal(frames[2]!.board.nodes[node("square-identity")], undefined, "perfect-square identity must not appear early");
  assert.match(String(frames[3]!.board.nodes[node("square-identity")]?.content.fragments?.[2]?.latex), /\(x\+3\)\^2/);

  assert.equal(frames[3]!.board.nodes[node("balanced-expression")], undefined, "the equality invariant belongs to the next Beat");
  assert.equal(emphasis(frames[4]!.board, node("balanced-expression"), fragment("balanced-expression", "add-nine")), "focus");
  assert.equal(emphasis(frames[4]!.board, node("balanced-expression"), fragment("balanced-expression", "subtract-nine")), "focus");
  assert.equal(frames[4]!.board.nodes[node("vertex-form")], undefined, "the final form must not skip the replacement Beat");
  assert.match(String(frames[5]!.board.nodes[node("grouped-form")]?.content.fragments?.[2]?.latex), /-9\+5/);
  assert.match(String(frames[6]!.board.nodes[node("vertex-form")]?.content.fragments?.[2]?.latex), /-4/);

  assert.equal(frames[6]!.board.nodes[node("parabola")], undefined, "graph interpretation starts only after the algebra is complete");
  assert.ok(frames[7]!.board.nodes[node("parabola")]);
  assert.deepEqual(frames[7]!.board.focus, [node("parabola")]);
  assert.deepEqual(frames[8]!.board.focus, [node("parabola"), node("graph-facts")]);
  assert.deepEqual(frames[9]!.board.focus, [node("translation-note")]);
  assert.deepEqual(frames[10]!.board.focus, ["lesson-quadratic-v2-001:group:summary-group"]);
});

test("science V2 moves from image evidence to a mechanism progressively", () => {
  const frames = playToBeatEnds(scienceV2.events);
  assert.deepEqual(frames.map((frame) => frame.beat), [
    "show-experiment-and-question",
    "observe-left-droplets",
    "compare-leafless-control",
    "infer-leaf-relationship",
    "absorb-water-through-roots",
    "transport-water-to-leaves",
    "release-water-vapor",
    "condense-on-bag",
    "return-to-experiment",
    "separate-evidence-and-model",
    "show-complete-route",
  ]);

  const node = (name: string) => `lesson-science-transpiration-v2-001:node:${name}`;
  const fragment = (nodeName: string, name: string) => `${node(nodeName)}:fragment:${name}`;
  const emphasis = (board: (typeof frames)[number]["board"], owner: string, target: string) => {
    const entries = board.nodes[owner]?.emphasis ?? [];
    return entries.filter((entry) => (entry.target as { fragment_id?: string }).fragment_id === target).at(-1)?.emphasis;
  };
  const rows = (frame: (typeof frames)[number], name: string) => frame.board.nodes[node(name)]?.content.rows as unknown[][] | undefined;
  const sequence = (frame: (typeof frames)[number], name: string) => frame.board.nodes[node(name)]?.content.sequence as unknown[] | undefined;

  assert.equal(frames[0]!.board.nodes[node("experiment-image")]?.content.asset_id, "asset-transpiration-control-001");
  assert.equal(frames[0]!.board.nodes[node("evidence-table")], undefined, "the first Beat must not pre-interpret the image");
  assert.equal(rows(frames[1]!, "evidence-table")?.length, 1);
  assert.equal(emphasis(frames[1]!.board, node("experiment-image"), fragment("experiment-image", "droplets")), "focus");
  assert.equal(rows(frames[2]!, "evidence-table")?.length, 2);
  assert.equal(emphasis(frames[2]!.board, node("experiment-image"), fragment("experiment-image", "droplets")), "resolved");
  assert.equal(emphasis(frames[2]!.board, node("experiment-image"), fragment("experiment-image", "control-bag")), "focus");

  assert.equal(frames[2]!.board.nodes[node("first-inference")], undefined, "comparison must precede inference");
  assert.ok(frames[3]!.board.nodes[node("first-inference")]);
  assert.equal(frames[3]!.board.nodes[node("water-path")], undefined, "the hidden mechanism starts after the evidence section");
  assert.equal(sequence(frames[4]!, "water-path")?.length, 2);
  assert.equal(sequence(frames[5]!, "water-path")?.length, 4);
  assert.equal(sequence(frames[6]!, "water-path")?.length, 6);
  assert.equal(frames[6]!.board.nodes[node("condensation-path")], undefined, "condensation belongs to its own Beat");
  assert.equal(sequence(frames[7]!, "condensation-path")?.length, 4);

  assert.ok(frames[8]!.board.nodes[node("model-check")], "the completed model must return to the source comparison");
  assert.equal(rows(frames[9]!, "reasoning-layers")?.length, 3);
  assert.deepEqual(frames[9]!.board.focus, [node("reasoning-layers")]);
  assert.deepEqual(frames[10]!.board.focus, ["lesson-science-transpiration-v2-001:group:summary-group"]);
});

test("English V2 derives the relative pronoun role from addressable text evidence", () => {
  const frames = playToBeatEnds(englishV2.events);
  assert.deepEqual(frames.map((frame) => frame.beat), [
    "show-sentence-and-goal",
    "bracket-relative-clause",
    "remove-relative-clause",
    "label-main-roles",
    "attach-clause-to-book",
    "reconstruct-ordinary-clause",
    "replace-book-with-that",
    "label-inner-roles",
    "combine-meaning-layers",
    "translate-in-chinese-order",
    "show-complete-route",
  ]);

  const node = (name: string) => `lesson-english-v2-001:node:${name}`;
  const connection = (name: string) => `lesson-english-v2-001:connection:${name}`;
  const fragment = (nodeName: string, name: string) => `${node(nodeName)}:fragment:${name}`;
  const emphasis = (board: (typeof frames)[number]["board"], owner: string, target: string) => {
    const entries = board.nodes[owner]?.emphasis ?? [];
    return entries.filter((entry) => (entry.target as { fragment_id?: string }).fragment_id === target).at(-1)?.emphasis;
  };
  const rows = (frame: (typeof frames)[number], name: string) => frame.board.nodes[node(name)]?.content.rows as unknown[][] | undefined;
  const fragments = (frame: (typeof frames)[number], name: string) => frame.board.nodes[node(name)]?.content.fragments as Array<{ text?: string }> | undefined;

  assert.match(String(frames[0]!.board.nodes[node("topic-card")]?.content.title), /that 引导的定语从句/);
  assert.equal(frames[0]!.board.nodes[node("clause-bracket")], undefined, "the opening Beat must not pre-label the middle clause");
  assert.equal(emphasis(frames[1]!.board, node("original-sentence"), fragment("original-sentence", "relative-clause")), "focus");
  assert.equal(frames[1]!.board.nodes[node("main-clause")], undefined, "bracketing must precede extraction");
  assert.ok(frames[2]!.board.nodes[node("main-clause")]);
  assert.equal(frames[2]!.board.nodes[node("antecedent-note")], undefined, "main clause must be established before attachment");
  assert.equal(rows(frames[3]!, "main-role-table")?.length, 3);
  assert.ok(frames[3]!.board.groups["lesson-english-v2-001:group:main-analysis-group"]);
  assert.equal(frames[3]!.board.connections[connection("clause-modifies-book")], undefined);

  assert.ok(frames[4]!.board.connections[connection("clause-modifies-book")]);
  assert.equal(frames[4]!.board.nodes[node("ordinary-clause")], undefined, "the ordinary clause belongs to the next Beat");
  assert.match(String(fragments(frames[5]!, "ordinary-clause")?.[3]?.text), /the book/);
  assert.equal(frames[5]!.board.nodes[node("relative-structure")], undefined, "that must not appear before the repeated noun is shown");
  assert.equal(fragments(frames[6]!, "relative-structure")?.[0]?.text, "that");
  assert.ok(frames[6]!.board.connections[connection("book-to-that")]);
  assert.equal(frames[6]!.board.nodes[node("relative-role-table")], undefined, "role labels follow the transformation evidence");
  assert.equal(rows(frames[7]!, "relative-role-table")?.length, 4);
  assert.ok(frames[7]!.board.groups["lesson-english-v2-001:group:clause-analysis-group"]);

  assert.equal(rows(frames[8]!, "meaning-layers")?.length, 2);
  assert.deepEqual(fragments(frames[9]!, "chinese-order")?.map((item) => item.text), ["你给我的", "那本书", "很精彩。"]) ;
  assert.ok(frames[9]!.board.groups["lesson-english-v2-001:group:meaning-group"]);
  assert.equal(frames[4]!.board.nodes[node("antecedent-note")]?.placement.anchor, "lesson-english-v2-001:group:main-analysis-group");
  assert.equal(frames[8]!.board.nodes[node("meaning-layers")]?.placement.anchor, "lesson-english-v2-001:group:clause-analysis-group");
  assert.equal(frames[10]!.board.nodes[node("lesson-route")]?.placement.anchor, "lesson-english-v2-001:group:meaning-group");
  assert.deepEqual(frames[10]!.board.focus, ["lesson-english-v2-001:group:summary-group"]);
});

test("every geometry V2 beat narrates one visible board transition", () => {
  for (const event of geometryV2.events) {
    for (const beat of event.step?.beats ?? []) {
      assert.ok(beat.narration?.text.trim(), `${beat.id} must contain narration`);
      const actions = Object.values(beat.stage).flat();
      assert.ok(actions.length > 0, `${beat.id} must change the classroom state`);
      assert.ok(actions.some((action) => ["board.create", "board.connect", "board.revise", "board.emphasize"].includes(action.op)), `${beat.id} must produce a visible transition`);
      assert.ok(beat.stage.after_speech.some((action) => action.op === "board.focus"), `${beat.id} must finish on an explicit teaching focus`);
    }
  }
});

test("every quadratic V2 beat narrates one visible board transition", () => {
  for (const event of quadraticV2.events) {
    for (const beat of event.step?.beats ?? []) {
      assert.ok(beat.narration?.text.trim(), `${beat.id} must contain narration`);
      const actions = Object.values(beat.stage).flat();
      assert.ok(actions.length > 0, `${beat.id} must change the classroom state`);
      assert.ok(actions.some((action) => ["board.create", "board.connect", "board.emphasize"].includes(action.op)), `${beat.id} must produce a visible transition`);
      assert.ok(beat.stage.after_speech.some((action) => action.op === "board.focus"), `${beat.id} must finish on an explicit teaching focus`);
    }
  }
});

test("every science V2 beat narrates one visible board transition", () => {
  for (const event of scienceV2.events) {
    for (const beat of event.step?.beats ?? []) {
      assert.ok(beat.narration?.text.trim(), `${beat.id} must contain narration`);
      const actions = Object.values(beat.stage).flat();
      assert.ok(actions.length > 0, `${beat.id} must change the classroom state`);
      assert.ok(actions.some((action) => ["board.create", "board.connect", "board.revise", "board.emphasize"].includes(action.op)), `${beat.id} must produce a visible transition`);
      assert.ok(beat.stage.after_speech.some((action) => action.op === "board.focus"), `${beat.id} must finish on an explicit teaching focus`);
    }
  }
});

test("every English V2 beat narrates one visible board transition", () => {
  for (const event of englishV2.events) {
    for (const beat of event.step?.beats ?? []) {
      assert.ok(beat.narration?.text.trim(), `${beat.id} must contain narration`);
      const actions = Object.values(beat.stage).flat();
      assert.ok(actions.length > 0, `${beat.id} must change the classroom state`);
      assert.ok(actions.some((action) => ["board.create", "board.connect", "board.emphasize"].includes(action.op)), `${beat.id} must produce a visible transition`);
      assert.ok(beat.stage.after_speech.some((action) => action.op === "board.focus"), `${beat.id} must finish on an explicit teaching focus`);
    }
  }
});

test("pause, checkpoint, refresh and resume converge to the same final state", () => {
  const player = new HeadlessLessonPlayer(quadratic.events);
  while (player.cursor < Math.floor(player.operations.length / 2)) player.advance();
  player.pause();
  assert.throws(() => player.advance(), (error) => error instanceof PlaybackError && error.code === "OLL_PLAYBACK_PAUSED");
  const checkpoint = player.checkpoint();
  const restored = HeadlessLessonPlayer.fromCheckpoint(quadratic.events, JSON.parse(JSON.stringify(checkpoint)));
  assert.equal(restored.status, "paused");
  restored.resume();
  restored.playAll();
  assert.deepEqual(restored.finalState(), reduceCanonicalEvents(quadratic.events));
});

test("checkpoint cannot be restored against a different Canonical program", () => {
  const player = new HeadlessLessonPlayer(quadratic.events);
  player.advance();
  const checkpoint = player.checkpoint();
  const other = structuredClone(quadratic.events);
  other[1]!.step!.purpose = "changed program";
  assert.throws(
    () => HeadlessLessonPlayer.fromCheckpoint(other, checkpoint),
    (error) => error instanceof PlaybackError && error.code === "OLL_CHECKPOINT_PROGRAM_MISMATCH",
  );
});

test("duplicate action replay is idempotent but a new action cannot overwrite a node", () => {
  const open = quadratic.events[0]!;
  const firstCreate = quadratic.events.flatMap((event) => event.step?.beats ?? [])
    .flatMap((beat) => Object.values(beat.stage).flat())
    .find((action) => action.op === "board.create")!;
  const state = createSemanticBoardState(open);
  assert.equal(applyCanonicalAction(state, firstCreate), true);
  const baseline = structuredClone(state);
  assert.equal(applyCanonicalAction(state, firstCreate), false);
  assert.deepEqual(state, baseline);
  const conflicting = structuredClone(firstCreate);
  conflicting.action_id = `${firstCreate.action_id}:conflict`;
  assert.throws(() => applyCanonicalAction(state, conflicting), /already exists/);
  assert.deepEqual(state, baseline);
});

test("event sequence and close boundaries are enforced before playback", () => {
  const invalidSequence = structuredClone(quadratic.events);
  invalidSequence[1]!.sequence = 9;
  assert.throws(() => new HeadlessLessonPlayer(invalidSequence), (error) => error instanceof PlaybackError && error.code === "OLL_PLAYBACK_SEQUENCE");

  const afterClose = structuredClone(quadratic.events) as CanonicalEvent[];
  afterClose.push(structuredClone(afterClose[1]!));
  afterClose.at(-1)!.sequence = afterClose.length - 1;
  assert.throws(() => new HeadlessLessonPlayer(afterClose), (error) => error instanceof PlaybackError && error.code === "OLL_PLAYBACK_AFTER_CLOSE");
});

test("incremental playback waits at an accepted prefix and resumes through lesson.close", () => {
  const player = new HeadlessLessonPlayer(quadratic.events.slice(0, 2), { allowIncomplete: true });
  player.playAll();
  assert.equal(player.status, "waiting");
  assert.deepEqual(player.snapshot.board?.applied_steps, [quadratic.events[1]!.step!.id]);

  for (const event of quadratic.events.slice(2)) {
    const result = player.appendEvents([event]);
    assert.equal(result.accepted, 1);
    assert.equal(result.duplicates, 0);
    player.resume();
    player.playAll();
  }

  assert.equal(player.status, "completed");
  assert.deepEqual(player.finalState(), reduceCanonicalEvents(quadratic.events));
});

test("playback outline exposes stable Step and Beat seek boundaries", () => {
  const outline = buildPlaybackOutline(quadratic.events);
  assert.equal(outline.length, quadratic.events.length - 2);
  assert.equal(outline[0]?.title, quadratic.events[1]?.step?.purpose);
  assert.equal(outline[0]?.beats.length, quadratic.events[1]?.step?.beats.length);
  assert.ok((outline[0]?.start_cursor ?? -1) < (outline[0]?.end_cursor ?? -1));
  assert.ok((outline[0]?.focus_targets.length ?? 0) > 0);
  assert.ok(
    quadratic.events[1]?.step?.beats[0]?.narration?.text.startsWith(
      outline[0]?.beats[0]?.title ?? "",
    ),
  );
});

test("seek deterministically rebuilds playback state in both directions", () => {
  const player = new HeadlessLessonPlayer(quadratic.events);
  const [firstStep, secondStep] = player.outline;
  assert.ok(firstStep);
  assert.ok(secondStep);

  player.seek(secondStep.end_cursor);
  assert.equal(player.status, "paused");
  assert.deepEqual(
    player.snapshot.board?.applied_steps,
    [firstStep.id, secondStep.id],
  );

  const expected = new HeadlessLessonPlayer(quadratic.events);
  while (expected.cursor < firstStep.end_cursor) expected.advance();
  player.seek(firstStep.end_cursor);
  assert.equal(player.cursor, expected.cursor);
  assert.deepEqual(player.snapshot.board, expected.snapshot.board);

  player.seek(0);
  assert.equal(player.status, "ready");
  assert.equal(player.snapshot.board, null);
  assert.throws(
    () => player.seek(player.operations.length + 1),
    (error) =>
      error instanceof PlaybackError && error.code === "OLL_PLAYBACK_CURSOR",
  );
});

test("incremental append is idempotent and rejects gaps or conflicting retries atomically", () => {
  const prefix = quadratic.events.slice(0, 2);
  const player = new HeadlessLessonPlayer(prefix, { allowIncomplete: true });
  const duplicate = player.appendEvents([structuredClone(prefix[1]!)]);
  assert.deepEqual(duplicate, { accepted: 0, duplicates: 1, total_events: 2, closed: false });

  const before = player.canonicalEvents;
  const conflict = structuredClone(prefix[1]!);
  conflict.step!.purpose = "conflicting retry";
  assert.throws(
    () => player.appendEvents([conflict]),
    (error) => error instanceof PlaybackError && error.code === "OLL_PLAYBACK_EVENT_CONFLICT",
  );
  const gap = structuredClone(quadratic.events[2]!);
  gap.sequence = 4;
  assert.throws(
    () => player.appendEvents([gap]),
    (error) => error instanceof PlaybackError && error.code === "OLL_PLAYBACK_SEQUENCE",
  );
  assert.deepEqual(player.canonicalEvents, before);
});


test("failed action rolls back partial board changes and preserves the operation cursor", () => {
  const player = new HeadlessLessonPlayer(quadratic.events);
  player.advance();
  const before = player.snapshot;
  const implementation = player as unknown as {
    projection: typeof before;
    applyOperation: () => void;
  };
  implementation.applyOperation = () => {
    implementation.projection.board!.revision += 100;
    throw new Error("injected action failure after mutation");
  };
  assert.throws(() => player.advance(), /injected action failure/);
  assert.deepEqual(player.snapshot, before);
});

test("failed seek preserves the previous board, cursor and frame history", () => {
  const player = new HeadlessLessonPlayer(quadratic.events);
  while (player.cursor < 10) player.advance();
  const before = player.snapshot;
  const implementation = player as unknown as {
    applyOperation: (operation: unknown) => void;
    frames: unknown[];
  };
  const priorFrames = structuredClone(implementation.frames);
  const original = implementation.applyOperation.bind(player);
  let count = 0;
  implementation.applyOperation = (operation) => {
    original(operation);
    if (++count === 3) throw new Error("injected seek failure");
  };
  assert.throws(() => player.seek(8), /injected seek failure/);
  assert.deepEqual(player.snapshot, before);
  assert.deepEqual(implementation.frames, priorFrames);
});


test("capabilities derive from content, with deterministic ordering and legacy compatibility", () => {
  const requirements = deriveExecutionRequirements(geometryV2.events);
  assert.equal(requirements.minimumPlayerVersion, "0.1.0");
  assert.ok(requirements.requiredCapabilities.includes("node:diagram"));
  assert.deepEqual(requirements.requiredCapabilities, [...requirements.requiredCapabilities].sort());
  assert.doesNotThrow(() => assertExecutionDeclaration(geometryV2.events, { minimumPlayerVersion: "0.1.0" }));
  assert.throws(() => assertExecutionDeclaration(geometryV2.events, {
    minimumPlayerVersion: "0.1.0", requiredCapabilities: ["canonical:0.1"],
  }), /omits/);
  assert.throws(() => assertExecutionSupported(geometryV2.events, "0.1.0", ["canonical:0.1"]), /does not support/);
});

test("unknown executable features are rejected before an incremental append is accepted", () => {
  const player = new HeadlessLessonPlayer([quadratic.events[0]!], { allowIncomplete: true });
  const next = structuredClone(quadratic.events[1]!);
  const action = next.step!.beats.flatMap(beat => Object.values(beat.stage).flat())[0]!;
  action.op = "lesson.future.operation";
  assert.throws(() => player.appendEvents([next]), /Unsupported executable capability/);
  assert.equal(player.canonicalEvents.length, 1);
  assert.equal(player.cursor, 0);
});

test("a beat title never cuts through a formula, and a '.' inside one does not end the sentence", () => {
  // A quadratic lesson (2026-11-12): "比如 $0.1$，…" was shortened to "比如 $0." and showed raw dollars.
  const titleFor = (text: string) => {
    const events = structuredClone(quadratic.events);
    events[1]!.step!.beats[0]!.narration!.text = text;
    return buildPlaybackOutline(events)[0]!.beats[0]!.title;
  };
  assert.equal(titleFor("思考一下：如果 $a$ 变成一个非常小的正数，比如 $0.1$，抛物线的开口会发生什么变化呢？后面还有。"),
    "思考一下：如果 $a$ 变成一个非常小的正数，比如 $0.1$，抛物线的开口会发生什么变化…");
  assert.equal(titleFor("比如 $0.1$ 时开口更宽。下一句。"), "比如 $0.1$ 时开口更宽。");
  // Too long: the formula that would not fit is left out whole, not cut.
  assert.equal(titleFor("我们把这一长串式子写出来看看规律到底是什么吧 $y = a x^3 + b x^2 + c x + d$ 再继续"),
    "我们把这一长串式子写出来看看规律到底是什么吧…");
  // Plain text keeps the old behavior: first sentence, at most 42 characters.
  assert.equal(titleFor("第一句。第二句。"), "第一句。");
  assert.equal(titleFor("一".repeat(60)), `${"一".repeat(41)}…`);
  // A price is text, so its "." can end the sentence as before.
  assert.equal(titleFor("It costs $5. Then more."), "It costs $5.");
});

function growingLesson(count: number): CanonicalEvent[] {
  const lesson = {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: "Series", goals: ["Compare terms"] },
    steps: Array.from({ length: count }, (_, index) => ({
      key: `s${index}`, purpose: "Add a term", beats: [{
        key: `b${index}`, say: "Compare the terms.", actions: [
          { do: "write", as: `term${index}`, kind: "math", role: "derivation", content: { latex: `x=${index}` },
            place: index ? { relation: "below", anchor: `term${index - 1}` } : { relation: "new_region", region_role: "work" } },
          { do: "mark", target: { node: `term${index}`, text: "x" }, style: "loop", when: "after_speech" },
        ],
      }],
    })),
    close: { summary: "Done.", focus: ["term0"] },
  };
  return normalizeAuthoringLesson(lesson as AuthoringLesson, quadratic.entry);
}

test("frame-free projection matches playback across appends, reset, annotations and widget states", () => {
  const widget = normalizeAuthoringLesson(sandboxWidgetLesson(sandboxWidgetSamples.circuit) as unknown as AuthoringLesson, quadratic.entry);
  const annotated = growingLesson(3);
  const first = compilePlaybackOperations(annotated).find(op => op.action?.node)?.action?.node!;
  annotated[3]!.step!.beats[0]!.stage.after_speech.push({
    op: "board.hide", action_id: "hide", target: { node_id: first.id },
  });
  for (const events of [...lessons.map(lesson => lesson.events), widget, annotated]) {
    const full = new HeadlessLessonPlayer(events);
    const frames = full.playAll();
    const expected = frames.at(-1)!.projection;
    assert.deepEqual(projectLessonEvents(events), expected.board);
    const player = new HeadlessLessonPlayer(events.slice(0, 1), { allowIncomplete: true });
    for (const event of events.slice(1)) {
      const prefix = player.projectRemaining();
      assert.deepEqual(prefix, frames[player.cursor - 1]!.projection.board);
      prefix.focus.push("external");
      player.appendEvents([event]);
    }
    assert.deepEqual(player.projectRemaining(), expected.board);
    assert.deepEqual(player.snapshot, expected);
    assert.deepEqual(player.trace, []);
    player.seek(0);
    const initial = player.advance()!;
    const restored = HeadlessLessonPlayer.fromCheckpoint(events, player.checkpoint());
    assert.deepEqual(restored.projectRemaining(), expected.board);
    assert.deepEqual(player.projectRemaining(), expected.board);
    assert.deepEqual(player.trace, [initial]);
  }
});

test("a failed projection rolls back the entire batch", () => {
  const player = new HeadlessLessonPlayer(growingLesson(3));
  player.advance();
  const before = player.snapshot;
  const last = player.operations.filter(op => op.action?.mark).at(-1)!;
  last.action!.mark!.target.node_id = "missing";
  assert.throws(() => player.projectRemaining(), /not found/);
  assert.deepEqual(player.snapshot, before);
  assert.equal(player.trace.length, 1);
});

test("growing boards clone a bounded number of projections independent of operation count", (t) => {
  const events = growingLesson(96);
  const clone = structuredClone;
  const copies = t.mock.method(globalThis, "structuredClone", clone);
  const player = new HeadlessLessonPlayer(events);
  const result = player.projectRemaining();
  assert.equal(Object.keys(result.nodes).length, 96);
  assert.ok(player.operations.length > 300);
  const snapshots = copies.mock.calls.filter(({ arguments: [value] }) =>
    value && typeof value === "object" && ("cursor" in value || "nodes" in value));
  assert.ok(snapshots.length <= 2, `copied the growing state ${snapshots.length} times`);
  assert.deepEqual(player.trace, []);
});

test("quadratic final state owns its nodes and emphasis targets across seeks", () => {
  const player = new HeadlessLessonPlayer(quadratic.events);
  const fingerprint = player.program_fingerprint;
  player.projectRemaining();
  const expected = player.finalState();
  const node = Object.values(player.finalState().nodes).find(node => node.emphasis?.length)!;
  node.emphasis![0]!.target.node_id = "missing";
  node.content.changed = true;
  assert.equal(player.program_fingerprint, fingerprint);
  assert.deepEqual(player.finalState(), expected);
  player.seek(player.operations.length);
  assert.deepEqual(player.finalState(), expected);
});

test("appended events and retained operation payloads cannot change the canonical program", () => {
  const events = structuredClone(quadratic.events);
  const player = new HeadlessLessonPlayer(events.slice(0, 1), { allowIncomplete: true });
  player.appendEvents(events.slice(1, -1));
  const retained = player.operations.find(op => op.action?.node)!.action!.node!;
  const narration = player.operations.find(op => op.narration)!.narration!;
  events[1]!.step!.beats[0]!.narration!.text = "changed";
  const original = events.flatMap(event => event.step?.beats ?? [])
    .flatMap(beat => Object.values(beat.stage).flat()).find(action => action.node)!;
  original.node!.content.changed = true;
  retained.content.changed = true;
  player.appendEvents(events.slice(-1));
  retained.id = "missing";
  narration.text = "changed again";
  assert.deepEqual(player.canonicalEvents, quadratic.events);
  assert.deepEqual(player.projectRemaining(), new HeadlessLessonPlayer(quadratic.events).projectRemaining());
});
