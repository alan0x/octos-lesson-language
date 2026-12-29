import { OLL_NODE_KINDS, OLL_CANONICAL_BINDING_CAPABILITIES, OLL_CANONICAL_CARD_BINDING_CAPABILITIES, OLL_PLUGIN_NODE_KINDS } from "./capabilities.js";
import { MATH_PLUGIN_MANIFEST } from "../../plugin-math/src/manifest.js";
import {
  NUMBER_LINE_FEATURE, NUMBER_LINE_JUMP_LANES_FEATURE, NUMBER_LINE_JUMP_LANES_VERSION, NUMBER_LINE_KIND, NUMBER_LINE_PLUGIN_VERSION, usesJumpLanes,
  type NumberLineContent,
} from "../../plugin-math/src/number-line.js";
import { FRACTION_MODEL_FEATURE, FRACTION_MODEL_KIND, FRACTION_MODEL_PLUGIN_VERSION } from "../../plugin-math/src/fraction-model.js";
import {
  BASE_TEN_TRADE_FEATURE, BASE_TEN_TRADE_KIND, BASE_TEN_TRADE_LANGUAGE_FEATURE, BASE_TEN_TRADE_LANGUAGE_VERSION, BASE_TEN_TRADE_PLUGIN_VERSION,
  BASE_TEN_TRADE_SLIDER_FEATURE, BASE_TEN_TRADE_SLIDER_VERSION, baseTenSliderPlace,
} from "../../plugin-math/src/base-ten-trade.js";
import { PLACE_VALUE_CHART_FEATURE, PLACE_VALUE_CHART_KIND, PLACE_VALUE_CHART_PLUGIN_VERSION } from "../../plugin-math/src/place-value-chart.js";
import { PLACE_VALUE_TRADE_FEATURE, PLACE_VALUE_TRADE_KIND, PLACE_VALUE_TRADE_PLUGIN_VERSION } from "../../plugin-math/src/place-value-trade.js";
import { MAKE_TEN_FEATURE, MAKE_TEN_KIND, MAKE_TEN_PLUGIN_VERSION } from "../../plugin-math/src/make-ten.js";
import {
  PLACE_VALUE_TIMES_TEN_DIGIT_ONE_TIMES_FEATURE, PLACE_VALUE_TIMES_TEN_DIGIT_ONE_TIMES_VERSION, PLACE_VALUE_TIMES_TEN_FEATURE, PLACE_VALUE_TIMES_TEN_KIND,
  PLACE_VALUE_TIMES_TEN_PLUGIN_VERSION, placeValueTimesTenUsesDigitOneTimes,
} from "../../plugin-math/src/place-value-times-ten.js";
import { PLACE_VALUE_COMPARE_FEATURE, PLACE_VALUE_COMPARE_KIND, PLACE_VALUE_COMPARE_PLUGIN_VERSION } from "../../plugin-math/src/place-value-compare.js";
import { DATA_CHART_FEATURE, DATA_CHART_KIND, DATA_CHART_LINE_FEATURE, DATA_CHART_LINE_PLUGIN_VERSION, DATA_CHART_PLUGIN_VERSION } from "../../plugin-shared/src/data-chart.js";
import { BAR_CHART_COMPONENT_FEATURE, BAR_CHART_COMPONENT_ID, BAR_CHART_COMPONENT_PLUGIN_VERSION } from "../../plugin-shared/src/bar-chart-component.js";
import {
  NUMBER_LINE_SOLUTION_COMPONENT_FEATURE, NUMBER_LINE_SOLUTION_COMPONENT_ID, NUMBER_LINE_SOLUTION_COMPONENT_PLUGIN_VERSION,
} from "../../plugin-math/src/number-line-solution-component.js";
import { SANDBOX_WIDGET_KIND, validateSandboxWidgetContent } from "./sandbox-widget.js";
import type { AuthoringStudentTask, CanonicalEvent } from "./types.js";
import type { ComponentDefinition } from "./component-types.js";
import { FIRST_PARTY_COMPONENTS, SET_ACTION_OP, componentFeatures, componentParameterUses } from "./components.js";

/** Executable feature versions, independent of the npm prerelease label. */
export const OLL_PLAYER_EXECUTION_VERSION = "0.33.0";
export const OLL_EXECUTION_FEATURES: Readonly<Record<string, string>> = Object.freeze({
  "canonical:0.1": "0.1.0",
  ...Object.fromEntries(OLL_NODE_KINDS.map(kind => [`node:${kind}`, "0.1.0"])),
  ...Object.fromEntries([
    "board.create", "board.revise", "board.emphasize", "board.connect", "board.group",
    "board.focus", "teacher.point", "teacher.expression", "lesson.variable.animate",
  ].map(op => [`action:${op}`, "0.1.0"])),
  "variables": "0.1.0",
  "geometry:regular-polygons": "0.4.0",
  "value-bindings": "0.1.0",
  "binding-labels": "0.2.0",
  "bound-zero-radius": "0.2.0",
  "action:lesson.phase.start": "0.2.0",
  "practice-start": "0.2.0",
  "student-tasks:expression_target": "0.1.0",
  "student-tasks:scene3d_view_target": "0.1.0",
  "student-tasks:numeric_answer": "0.5.0",
  // Decision 0032 amendment 3: a practice target on a component card's parameter, reached with the card's own control.
  "student-tasks:component_target": "0.27.0",
  // Decision 0032 amendment 5: a card task with no hints; the player marks the target's control while it is open and
  // never asks the learner to look at a hint. An older player shows neither a hint nor a mark.
  "student-tasks:component_target:no_hints": "0.28.0",
  // Decision 0038: practice queues; an older player would open one task at a time across the whole board.
  "student-tasks:queue": "0.29.0",
  // Decision 0044: a value the card holds back, typed by the learner and read from the card by the player; and a card
  // task that opens the card on new question numbers. An older player has neither.
  "student-tasks:component_answer": "0.30.0",
  "student-tasks:opens_with": "0.30.0",
  // Decision 0023: the learner taps a card and says "done"; an older player has no taps or card facts.
  "student-tasks:card_fact": "0.14.0",
  // Decision 0023 amendment 5: a count the learner taps the card to; an older player knows only no_trade_left.
  "student-tasks:card_fact:count": "0.15.0",
  // Decision 0025: a place-value chart is built, or pulled apart; an older player knows only the mat's facts.
  "student-tasks:card_fact:built": "0.16.0",
  "student-tasks:card_fact:pulled_all": "0.16.0",
  // Decision 0026: the place-value trade card is complete; its task ends on the tap that completes it, with no
  // "done" (the player submits it). An older player knows neither the fact nor a task without "done".
  "student-tasks:card_fact:complete": "0.17.0",
  // Decision 0026: the player draws and plays the place-value trade card (its demonstration by columns finished,
  // its taps); a lesson that only demonstrates it needs that player too.
  "card:place_value_trade": "0.17.0",
  // Decision 0027: the player draws and plays the make-ten card (its demonstration by the count in the bigger
  // frame, its taps, its task ending on the tap that makes the ten); a lesson that only demonstrates it needs it too.
  "card:make_ten": "0.18.0",
  // Decision 0028: the player draws and plays the place-value times-ten card (its demonstration by "counted in",
  // its row taps); a lesson that only demonstrates it needs that player too.
  "card:place_value_times_ten": "0.19.0",
  // Decision 0029: the player draws and plays the place-value compare card (its demonstration by "compared", its
  // judgements and its sign, its task ending on the true sign); a lesson that only demonstrates it needs that player too.
  "card:place_value_compare": "0.20.0",
  // Decision 0030, the figure: an older player would draw the numbered grid a plain figure leaves out (giving away a
  // length the lesson asks for), every step of a construction at once, no angle or length it computes, and a ray or
  // a line as a segment.
  "geometry:frame": "0.21.0",
  "geometry:appears-from": "0.21.0",
  "geometry:angle-marks": "0.21.0",
  "geometry:segment-lengths": "0.21.0",
  "geometry:extended-segments": "0.21.0",
  // Decision 0030 amendment 1: a figure revised with its bindings (parts a later section adds keep moving with the
  // sliders); an older player refuses the revision's bindings. A point's coordinates written by the player as it moves.
  "geometry:revised-bindings": "0.22.0",
  "geometry:point-coordinates": "0.22.0",
  // Decision 0030 amendment 2: a crossing and an arc through points that the player computes from the figure as it
  // stands, so they follow the parts the lesson numbers move; an older player would leave them where they started.
  "geometry:constructions": "0.23.0",
  // Decision 0030 amendment 3: where a line meets a circle, computed by the player (a point that keeps its distance from
  // a moving point while it lies on a line; an angle's arm ending on a circle); an older player has no such crossing.
  "geometry:line-circle-crossing": "0.24.0",
  // A plot curve with `legend: false` (the data chart's line graph, decision 0031); an older player listed its formula.
  "plot:curve-no-legend": "0.25.0",
  // Decision 0025: a card-level field bound by its bare name (the chart's number); an older player cannot place it.
  "value-bindings:card-field": "0.16.0",
  // Decision 0023 amendment 1: a row of blanks answered in one go; an older player has no such question.
  "student-tasks:numeric_row": "0.14.0",
  // The lesson taps a card by the card's rules (a demonstration); an older player does not know the action.
  "action:card.tap": "0.14.0",
  "reflections": "0.3.0",
  // Decision 0047: a thinking question with no reference answer; an older player would offer to show an answer it
  // does not have.
  "reflections:no_answer": "0.32.0",
  "binding-hide-undefined": "0.3.0",
  "lesson-mode:learner_taught": "0.6.0",
  "node:ink": "0.6.0",
  "placement:annotates": "0.6.0",
  "placement:replaces": "0.6.0",
  "action:board.hide": "0.6.0",
  "write-source": "0.6.0",
  "action:scene3d.view": "0.6.0",
  "emphasis:none": "0.7.0",
  "variables:wrap": "0.7.0",
  "scene3d:latent-highlights": "0.7.0",
  "ink:shown-strokes": "0.8.0",
  "beat-pace:continuous": "0.8.0",
  "placement:continues": "0.9.0",
  "ink:drawn-size": "0.9.0",
  "scene3d:more-solids": "0.9.0",
  "scene3d:unfold": "0.9.0",
  "scene3d:face-targets": "0.10.0",
  // Decision 0018. An older player would draw a piece as the whole curve, or a guide at a stale value.
  "plot:curve-intervals": "0.11.0",
  "plot:axis-intervals": "0.11.0",
  "plot:guide-hide-undefined": "0.11.0",
  // A secant over the first two of more points (marks after A and B); an older player drew no triangle then.
  "plot:secant-first-two": "0.11.0",
  // A secant point hidden where the curve has no value; an older player measured it at a stale y.
  "plot:secant-hide-undefined": "0.12.0",
  // A line under a 3D scene (a solid's volume, surface area or counts); an older player left it out.
  "scene3d:caption": "0.13.0",
  // Decision 0032: a component call and the lesson's `set`; the player runs the component's body. Each component is
  // also its plugin's feature.
  "node:component": "0.26.0",
  "action:lesson.parameter.set": "0.26.0",
  // Decision 0046: a mark on a run of a formula, an arc between two runs, and a math line that continues another (its
  // new parts lightly highlighted). An older player knows neither action, and would draw the line with no highlight.
  "action:math.mark": "0.31.0",
  "action:math.link": "0.31.0",
  "math:continues": "0.31.0",
  // Decision 0048: a page in a sandboxed frame. An older player has no such card (its `set` was a component's only).
  "node:sandbox_widget": "0.33.0",
});

/** The component a call names, at its major version (`shared/bar_chart@1`), when the content is a call. */
const calls = (content: Readonly<Record<string, unknown>>, kind: string | undefined, id: string) =>
  kind === "component" && content.component === `${id}@1`;

/** 3D solids added in player 0.9.0 (prisms, pyramids, frustums, hemispheres, tori, regular polyhedra). */
const MORE_SOLIDS = new Set(["prism", "pyramid", "frustum", "hemisphere", "torus", "tetrahedron", "octahedron", "dodecahedron", "icosahedron", "ellipsoid"]);

export interface ExecutionRequirements {
  minimumPlayerVersion: string;
  requiredCapabilities: string[];
  /** Subject plugins the lesson needs, each with the lowest version that has every feature used. Absent when none. */
  requiredPlugins?: Record<string, string>;
}

/**
 * A subject plugin's runtime extension (decision 0012). The host installs it
 * next to the player; lessons only name its features.
 */
export interface ExecutionExtension {
  plugin: { id: string; version: string };
  /** Feature name, `plugin:<id>/<name>@<major>`, to the plugin version that introduced it. */
  features: Readonly<Record<string, string>>;
  /**
   * Reports the plugin features a node's or revision's content uses. `kind`
   * is the node's kind; it is undefined for a revision of a node created
   * outside these events (already on the board), so a detector must then
   * judge from the content alone.
   */
  detect?(content: Readonly<Record<string, unknown>>, kind: string | undefined, use: (feature: string) => void, lesson?: ExecutionLessonContext): void;
}

/** What a detector may read of the lesson besides the content: its variables, with any control, and its start piles. */
export interface ExecutionLessonContext {
  variables: ReadonlyArray<{ as: string; control?: { kind: string; step?: number } }>;
  /**
   * The values the lesson's starts lay, by variable: the variables' initial values, and each practice's and each
   * replay's start over them. A bound card is drawn at each, so a detector judges it there too (a times-ten card
   * practised on a pair whose digit is 1; 0028 revision 4).
   */
  piles?: ReadonlyArray<Readonly<Record<string, number>>>;
}

export interface ExecutionOptions {
  /** The components a lesson's calls are looked up in (default: the first-party list); tests pass their own. */
  components?: readonly ComponentDefinition[];
  /** Installed plugin extensions; their features join the core table. */
  extensions?: readonly ExecutionExtension[];
  /**
   * First-party plugins ship with OLL and are always installed (decision 0013
   * §3); they join `extensions` unless one of the same id is passed. False
   * leaves them out, as a player without them would.
   */
  firstParty?: boolean;
}

const looksLikeNumberLine = (content: Readonly<Record<string, unknown>>) =>
  typeof content.range === "object" && content.range !== null
  && ["points", "jumps", "intervals", "ticks"].some((field) => field in content);

/**
 * The shared plugin as this player ships it. Its manifest lives in the plugin's index, which the core does
 * not load (the index reads the core's types and holds the plugin's builders); a test keeps this version
 * equal to `SHARED_PLUGIN_MANIFEST.version`.
 */
export const SHARED_PLUGIN_INSTALLED = { id: "shared", version: "0.4.0" } as const;

const looksLikeDataChart = (content: Readonly<Record<string, unknown>>) =>
  (content.chart === "bar" || content.chart === "picture" || content.chart === "dot" || content.chart === "line")
  && typeof content.axis === "object" && content.axis !== null;

/** The features of the first-party components a plugin ships (each component's own, and its later parameters'). */
const pluginComponentFeatures = (plugin: string): Record<string, string> =>
  Object.assign({}, ...FIRST_PARTY_COMPONENTS.filter((definition) => definition.plugin.id === plugin).map(componentFeatures));
const sharedComponentFeatures = () => pluginComponentFeatures("shared");

/** The shared plugin's runtime extension: the data chart (decision 0031). */
const SHARED_EXTENSION: ExecutionExtension = {
  plugin: { id: SHARED_PLUGIN_INSTALLED.id, version: SHARED_PLUGIN_INSTALLED.version },
  // Each component's feature, and one per parameter it gained later (decision 0032 §6).
  features: { [DATA_CHART_FEATURE]: DATA_CHART_PLUGIN_VERSION, [DATA_CHART_LINE_FEATURE]: DATA_CHART_LINE_PLUGIN_VERSION, [BAR_CHART_COMPONENT_FEATURE]: BAR_CHART_COMPONENT_PLUGIN_VERSION, ...sharedComponentFeatures() },
  detect(content, kind, use) {
    // A chart built up by revisions: one of a card created elsewhere is known by its own fields.
    if (kind === DATA_CHART_KIND || (kind === undefined && looksLikeDataChart(content))) {
      use(DATA_CHART_FEATURE);
      // A line graph (Phase 2B-1): a data chart of an older plugin refuses it.
      if (content.chart === "line") use(DATA_CHART_LINE_FEATURE);
    }
    // A call of any of the plugin's components (the bar chart; the data-chart family, decision 0034).
    for (const definition of FIRST_PARTY_COMPONENTS) {
      if (definition.plugin.id === "shared" && kind === "component" && content.component === `${definition.id}@${definition.major}`) use(definition.feature);
    }
  },
};

/** The first-party plugins' runtime extensions. */
export const FIRST_PARTY_EXTENSIONS: readonly ExecutionExtension[] = Object.freeze([
  {
    plugin: { id: MATH_PLUGIN_MANIFEST.id, version: MATH_PLUGIN_MANIFEST.version },
    features: { [NUMBER_LINE_FEATURE]: NUMBER_LINE_PLUGIN_VERSION, [NUMBER_LINE_JUMP_LANES_FEATURE]: NUMBER_LINE_JUMP_LANES_VERSION, [FRACTION_MODEL_FEATURE]: FRACTION_MODEL_PLUGIN_VERSION, [BASE_TEN_TRADE_FEATURE]: BASE_TEN_TRADE_PLUGIN_VERSION, [BASE_TEN_TRADE_LANGUAGE_FEATURE]: BASE_TEN_TRADE_LANGUAGE_VERSION, [BASE_TEN_TRADE_SLIDER_FEATURE]: BASE_TEN_TRADE_SLIDER_VERSION, [PLACE_VALUE_CHART_FEATURE]: PLACE_VALUE_CHART_PLUGIN_VERSION, [PLACE_VALUE_TRADE_FEATURE]: PLACE_VALUE_TRADE_PLUGIN_VERSION, [MAKE_TEN_FEATURE]: MAKE_TEN_PLUGIN_VERSION, [PLACE_VALUE_TIMES_TEN_FEATURE]: PLACE_VALUE_TIMES_TEN_PLUGIN_VERSION, [PLACE_VALUE_TIMES_TEN_DIGIT_ONE_TIMES_FEATURE]: PLACE_VALUE_TIMES_TEN_DIGIT_ONE_TIMES_VERSION, [PLACE_VALUE_COMPARE_FEATURE]: PLACE_VALUE_COMPARE_PLUGIN_VERSION, [NUMBER_LINE_SOLUTION_COMPONENT_FEATURE]: NUMBER_LINE_SOLUTION_COMPONENT_PLUGIN_VERSION, ...pluginComponentFeatures("math") },
    detect(content, kind, use, lesson) {
      // A call of any of the plugin's components (the solution set; counters and groups, decision 0035).
      for (const definition of FIRST_PARTY_COMPONENTS) {
        if (definition.plugin.id === "math" && kind === "component" && content.component === `${definition.id}@${definition.major}`) use(definition.feature);
      }
      if (kind === NUMBER_LINE_KIND || (kind === undefined && looksLikeNumberLine(content))) {
        use(NUMBER_LINE_FEATURE);
        if (usesJumpLanes(content as unknown as NumberLineContent)) use(NUMBER_LINE_JUMP_LANES_FEATURE);
      }
      if (kind === FRACTION_MODEL_KIND) use(FRACTION_MODEL_FEATURE);
      if (kind === BASE_TEN_TRADE_KIND) {
        use(BASE_TEN_TRADE_FEATURE);
        // Only a mat that names its language needs a player that reads it (amendment 3).
        if (content.language !== undefined) use(BASE_TEN_TRADE_LANGUAGE_FEATURE);
        // A slider on a place's count moves by trades (amendment 4); an older player would write the count directly.
        if (lesson?.variables.some((variable) => variable.control?.kind === "slider" && baseTenSliderPlace(content, variable.as) !== undefined)) use(BASE_TEN_TRADE_SLIDER_FEATURE);
      }
      if (kind === PLACE_VALUE_CHART_KIND) use(PLACE_VALUE_CHART_FEATURE);
      if (kind === PLACE_VALUE_TRADE_KIND) use(PLACE_VALUE_TRADE_FEATURE);
      if (kind === MAKE_TEN_KIND) use(MAKE_TEN_FEATURE);
      if (kind === PLACE_VALUE_TIMES_TEN_KIND) use(PLACE_VALUE_TIMES_TEN_FEATURE);
      // A times pair whose digit is 1, written or laid by a start (0028 revision 4): an older plugin read it as a count.
      // A revision of a card created elsewhere is known by its own fields.
      if ((kind === PLACE_VALUE_TIMES_TEN_KIND || (kind === undefined && "counted_in" in content)) && placeValueTimesTenUsesDigitOneTimes(content, lesson?.piles)) {
        use(PLACE_VALUE_TIMES_TEN_DIGIT_ONE_TIMES_FEATURE);
      }
      if (kind === PLACE_VALUE_COMPARE_KIND) use(PLACE_VALUE_COMPARE_FEATURE);
    },
  },
  SHARED_EXTENSION,
]);

/** Every first-party plugin feature, with the plugin version that introduced it. */
const FIRST_PARTY_FEATURES: Readonly<Record<string, string>> = Object.freeze(Object.assign({}, ...FIRST_PARTY_EXTENSIONS.map((extension) => extension.features)));

/** First-party plugin node kinds and the feature each requires. */
const PLUGIN_NODE_FEATURES: Readonly<Record<string, string>> = Object.freeze({ [NUMBER_LINE_KIND]: NUMBER_LINE_FEATURE, [FRACTION_MODEL_KIND]: FRACTION_MODEL_FEATURE, [BASE_TEN_TRADE_KIND]: BASE_TEN_TRADE_FEATURE, [PLACE_VALUE_CHART_KIND]: PLACE_VALUE_CHART_FEATURE, [PLACE_VALUE_TRADE_KIND]: PLACE_VALUE_TRADE_FEATURE, [MAKE_TEN_KIND]: MAKE_TEN_FEATURE, [PLACE_VALUE_TIMES_TEN_KIND]: PLACE_VALUE_TIMES_TEN_FEATURE, [PLACE_VALUE_COMPARE_KIND]: PLACE_VALUE_COMPARE_FEATURE, [DATA_CHART_KIND]: DATA_CHART_FEATURE });

/** The extensions a check uses: those passed, plus first-party plugins not overridden. */
export function installedExtensions(options: ExecutionOptions = {}): readonly ExecutionExtension[] {
  const passed = options.extensions ?? [];
  if (options.firstParty === false) return passed;
  const ids = new Set(passed.map((extension) => extension.plugin.id));
  return [...FIRST_PARTY_EXTENSIONS.filter((extension) => !ids.has(extension.plugin.id)), ...passed];
}

const PLUGIN_ID = /^[a-z][a-z0-9-]{0,31}$/;
const PLUGIN_FEATURE = /^plugin:([a-z][a-z0-9-]{0,31})\/[a-z0-9][a-z0-9-]{0,47}@[1-9]\d*$/;

/**
 * The core feature table plus the installed plugins' features. A plugin may
 * only declare namespaced features of its own, introduced no later than its
 * installed version; core features cannot be redefined.
 */
export function composeExecutionFeatures(extensions: readonly ExecutionExtension[] = []): Readonly<Record<string, string>> {
  const table: Record<string, string> = { ...OLL_EXECUTION_FEATURES };
  const plugins = new Set<string>();
  for (const [index, extension] of extensions.entries()) {
    const path = `extensions/${index}`;
    const { id, version } = extension.plugin;
    if (!PLUGIN_ID.test(id)) throw new ExecutionCapabilityError(`${path}/plugin/id`, `Invalid plugin id '${id}'`);
    if (plugins.has(id)) throw new ExecutionCapabilityError(`${path}/plugin/id`, `Plugin '${id}' is installed twice`);
    plugins.add(id);
    compareExecutionVersions(version, version);
    for (const [feature, minimum] of Object.entries(extension.features)) {
      const match = PLUGIN_FEATURE.exec(feature);
      if (!match || match[1] !== id) {
        throw new ExecutionCapabilityError(`${path}/features`, `Plugin '${id}' may only declare features named 'plugin:${id}/<name>@<major>', not '${feature}'`);
      }
      if (compareExecutionVersions(minimum, version) > 0) {
        throw new ExecutionCapabilityError(`${path}/features`, `Feature '${feature}' needs plugin ${id} ${minimum}, newer than installed ${version}`);
      }
      table[feature] = minimum;
    }
  }
  return Object.freeze(table);
}

const pluginOf = (feature: string) => PLUGIN_FEATURE.exec(feature)?.[1];

export class ExecutionCapabilityError extends Error {
  readonly code = "OLL_UNSUPPORTED_CAPABILITY";
  constructor(readonly path: string, message: string) {
    super(message);
    this.name = "ExecutionCapabilityError";
  }
}

export function compareExecutionVersions(left: string, right: string): number {
  const parse = (value: string) => {
    const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(value);
    if (!match) throw new ExecutionCapabilityError("minimumPlayerVersion", `Invalid execution version '${value}'`);
    return match.slice(1).map(Number);
  };
  const a = parse(left), b = parse(right);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return 0;
}

/** Task definitions precede creates. Recheck the whole candidate whenever an incremental prefix grows. */
export function assertNoWidgetPractice(events: readonly CanonicalEvent[], retained: readonly AuthoringStudentTask[] = []): void {
  const tasks = [...retained, ...events.flatMap((event) => event.lesson?.tasks ?? [])];
  if (!tasks.length) return;
  const widgets = new Set<string>();
  for (const event of events) for (const beat of event.step?.beats ?? []) {
    for (const actions of Object.values(beat.stage)) for (const action of actions ?? []) {
      if (action.op === "board.create" && action.node?.kind === SANDBOX_WIDGET_KIND) widgets.add(action.node.id);
    }
  }
  if (!widgets.size) return;
  for (const task of tasks) {
    const ids = ["anchor" in task && task.anchor, "node" in task.completion && task.completion.node,
      ...task.allowed_operations.map((op) => "node" in op && op.node)];
    if (ids.some((id) => typeof id === "string" && widgets.has(id))) {
      throw new ExecutionCapabilityError("/lesson/tasks/" + task.as, "A sandbox widget is not practised or graded");
    }
  }
}

/** Inspect structural units only; never infer intention from narration or labels. */
export function deriveExecutionRequirements(events: readonly CanonicalEvent[], options: ExecutionOptions = {}): ExecutionRequirements {
  assertNoWidgetPractice(events);
  const extensions = installedExtensions(options);
  const features = extensions.length ? composeExecutionFeatures(extensions) : OLL_EXECUTION_FEATURES;
  const required = new Set<string>();
  // Node kinds created in these events, so revisions reach detectors with their kind.
  const kinds = new Map<string, string>();
  // The component each component card calls, so a `set` of a parameter added later requires its plugin version.
  const components = options.components ?? FIRST_PARTY_COMPONENTS;
  const cardCalls = new Map<string, ComponentDefinition>();
  // A practice task's parameters on component cards, by card: read once every card's call is known (a lesson's tasks
  // come before its steps).
  const taskParameters: Array<{ node: string; parameter: string; path: string }> = [];
  const definitionOf = (reference: unknown) => components.find((definition) => reference === `${definition.id}@${definition.major}`);
  // The lesson's variables, from its opening event, for detectors that read a card's bound controls; and its start
  // piles (the variables' initial values, each practice's and each replay's start over them), gathered before the
  // events are read because a task's start is declared before the card it lays.
  const variables = events.flatMap((event) => event.lesson?.variables ?? []);
  const initials: Record<string, number> = Object.fromEntries(variables.flatMap((variable) => (typeof variable.initial === "number" ? [[variable.as, variable.initial]] : [])));
  const starts = events.flatMap((event) => [
    ...(event.lesson?.tasks ?? []).flatMap((task) => (task.start?.values ? [task.start.values] : [])),
    ...(event.step?.beats ?? []).flatMap((beat) => Object.values(beat.stage).flatMap((actions) => (actions ?? []).flatMap((action) => (action.transition?.values ? [action.transition.values] : [])))),
  ]);
  const lesson: ExecutionLessonContext = { variables, piles: [initials, ...starts.map((values) => ({ ...initials, ...values }))] };
  const add = (feature: string, path: string) => {
    // A first-party plugin feature is known even when that plugin is left out,
    // so the player's check can say which plugin is missing.
    if (!Object.hasOwn(features, feature) && !Object.hasOwn(FIRST_PARTY_FEATURES, feature)) {
      throw new ExecutionCapabilityError(path, `Unsupported executable capability '${feature}'`);
    }
    required.add(feature);
  };
  const content = (value: Record<string, unknown> | undefined, path: string, kind?: string) => {
    if (!value) return;
    for (const extension of extensions) extension.detect?.(value, kind, (feature) => add(feature, path), lesson);
    if (Array.isArray(value.regular_polygons) && value.regular_polygons.length) add("geometry:regular-polygons", path);
    if (kind === "geometry") {
      const parts = (field: string) => Array.isArray(value[field]) ? value[field] as Array<Record<string, unknown>> : [];
      if (value.frame !== undefined && value.frame !== "coordinates") add("geometry:frame", `${path}/frame`);
      if (["points", "polygons", "circles", "segments", "arcs", "angle_marks"].some((field) => parts(field).some((item) => item.appears_from !== undefined))) {
        add("geometry:appears-from", path);
      }
      if (parts("angle_marks").length) add("geometry:angle-marks", `${path}/angle_marks`);
      if (parts("segments").some((segment) => segment.show_length === true)) add("geometry:segment-lengths", `${path}/segments`);
      if (parts("segments").some((segment) => segment.extend !== undefined)) add("geometry:extended-segments", `${path}/segments`);
      if (parts("points").some((point) => point.show_coordinates === true)) add("geometry:point-coordinates", `${path}/points`);
      if (parts("points").some((point) => point.crossing !== undefined) || parts("arcs").some((arc) => arc.through !== undefined)) {
        add("geometry:constructions", path);
      }
      if (parts("points").some((point) => point.crossing !== null && typeof point.crossing === "object" && (point.crossing as Record<string, unknown>).line !== undefined)) {
        add("geometry:line-circle-crossing", `${path}/points`);
      }
    }
    if (Array.isArray(value.highlights) && value.highlights.some((highlight) => (highlight as { shown?: unknown }).shown === "when_emphasized")) add("scene3d:latent-highlights", path);
    if (Array.isArray(value.objects) && value.objects.some((object) => object.face_targets === true)) add("scene3d:face-targets", path);
    // Written or revised: a caption the player draws (decision 0019); an older player left it out.
    if (kind === "scene3d" && typeof value.caption === "string" && value.caption.trim()) add("scene3d:caption", `${path}/caption`);
    if (kind === "plot") {
      const curves = Array.isArray(value.curves) ? value.curves as Array<Record<string, unknown>> : [];
      if (curves.some((curve) => ["from", "to", "from_closed", "to_closed", "series"].some((field) => curve[field] !== undefined))) add("plot:curve-intervals", `${path}/curves`);
      if (curves.some((curve) => curve.legend === false)) add("plot:curve-no-legend", `${path}/curves`);
      if (Array.isArray(value.intervals) && value.intervals.length) add("plot:axis-intervals", `${path}/intervals`);
      if (value.measurement === "secant" && Array.isArray(value.points) && value.points.length > 2) add("plot:secant-first-two", `${path}/points`);
      const secantIds = value.measurement === "secant" && Array.isArray(value.points)
        ? new Set((value.points as Array<Record<string, unknown>>).slice(0, 2).map((point) => String(point.id ?? point.as))) : new Set<string>();
      if (Array.isArray(value.bindings) && value.bindings.some((binding) => (binding as { hide_when_undefined?: unknown }).hide_when_undefined === true
        && secantIds.has(String((binding as { target?: unknown }).target).split(".").slice(0, -1).join(".")))) add("plot:secant-hide-undefined", `${path}/bindings`);
      const guideIds = new Set((Array.isArray(value.guides) ? value.guides as Array<Record<string, unknown>> : []).map((guide) => String(guide.id ?? guide.as)));
      if (Array.isArray(value.bindings) && value.bindings.some((binding) => (binding as { hide_when_undefined?: unknown }).hide_when_undefined === true
        && guideIds.has(String((binding as { target?: unknown }).target).split(".").slice(0, -1).join(".")))) add("plot:guide-hide-undefined", `${path}/bindings`);
    }
    const bindings = value.bindings;
    if (Array.isArray(bindings) && bindings.length) {
      add("value-bindings", path);
      for (const [index, binding] of bindings.entries()) {
        if ((binding as { label?: unknown }).label !== undefined) add("binding-labels", `${path}/bindings/${index}`);
        if ((binding as { allow_zero?: unknown }).allow_zero !== undefined) add("bound-zero-radius", `${path}/bindings/${index}`);
        if ((binding as { hide_when_undefined?: unknown }).hide_when_undefined !== undefined) add("binding-hide-undefined", `${path}/bindings/${index}`);
        const target = (binding as { target?: string }).target;
        // A card-level field is bound by its bare name (decision 0025).
        if (typeof target === "string" && !target.includes(".")) {
          if (!OLL_CANONICAL_CARD_BINDING_CAPABILITIES.includes(target)) throw new ExecutionCapabilityError(`${path}/bindings/${index}`, `Unsupported card binding '${target}'`);
          add("value-bindings:card-field", `${path}/bindings/${index}`);
          continue;
        }
        const property = { property: target?.split(".").at(-1) };
        // Full reference and numerical validation remains owned by the core validator.
        if (property.property && !Object.values(OLL_CANONICAL_BINDING_CAPABILITIES)
          .some(properties => properties.includes(property.property!))) {
          throw new ExecutionCapabilityError(`${path}/bindings/${index}`, `Unsupported binding property '${property.property}'`);
        }
      }
    }
  };
  for (const [index, event] of events.entries()) {
    const path = `/events/${index}`;
    add(`canonical:${event.version}`, `${path}/version`);
    if (event.lesson?.mode === "learner_taught") add("lesson-mode:learner_taught", `${path}/lesson/mode`);
    if (event.lesson?.variables?.length) add("variables", `${path}/lesson/variables`);
    if (event.lesson?.variables?.some((variable) => variable.wrap)) add("variables:wrap", `${path}/lesson/variables`);
    if (event.lesson?.reflections?.length) add("reflections", `${path}/lesson/reflections`);
    for (const reflection of event.lesson?.reflections ?? []) {
      if (reflection.answer === undefined) add("reflections:no_answer", `${path}/lesson/reflections/${reflection.as}`);
    }
    for (const task of event.lesson?.tasks ?? []) {
      if (task.start) add("practice-start", `${path}/lesson/tasks/${task.as}/start`);
      if (task.availability?.queue !== undefined) add("student-tasks:queue", `${path}/lesson/tasks/${task.as}/availability/queue`);
      add(`student-tasks:${task.completion.kind}`, `${path}/lesson/tasks/${task.as}`);
      // Every fact after the first (no_trade_left) needs the player that introduced it.
      if (task.completion.kind === "card_fact" && task.completion.fact !== "no_trade_left") add(`student-tasks:card_fact:${String(task.completion.fact)}`, `${path}/lesson/tasks/${task.as}/completion/fact`);
      // A target or an allowed change on a component's parameter uses that parameter, as a set does.
      if (task.completion.kind === "component_target" && !(task.hints ?? []).length) add("student-tasks:component_target:no_hints", `${path}/lesson/tasks/${task.as}/hints`);
      if ("opens_with" in task && task.opens_with?.length) {
        const opening = `${path}/lesson/tasks/${task.as}/opens_with`;
        add("student-tasks:opens_with", opening);
        for (const [index, { parameter }] of task.opens_with.entries()) {
          taskParameters.push({ node: task.completion.node, parameter, path: `${opening}/${index}/parameter` });
        }
      }
      if (task.completion.kind === "component_target") taskParameters.push({ node: String(task.completion.node), parameter: String(task.completion.parameter), path: `${path}/lesson/tasks/${task.as}/completion/parameter` });
      for (const [index, operation] of (task.allowed_operations as ReadonlyArray<{ kind: string; node?: unknown; parameter?: unknown }>).entries()) {
        if (operation.kind === "parameter_change") taskParameters.push({ node: String(operation.node), parameter: String(operation.parameter), path: `${path}/lesson/tasks/${task.as}/allowed_operations/${index}/parameter` });
      }
    }
    for (const beat of event.step?.beats ?? []) {
      if (beat.pace === "continuous") add("beat-pace:continuous", `${path}/step/beats/${beat.id}/pace`);
      // Scan in playback order so a revision sees the kind of a node created
      // earlier in the beat, regardless of the stage keys' order in JSON.
      for (const phase of ["before_speech", "during_speech", "after_speech"] as const) for (const action of beat.stage[phase] ?? []) {
        const actionPath = `${path}/actions/${action.action_id}`;
        add(`action:${action.op}`, actionPath);
        if (action.op === "board.emphasize" && action.emphasis === "none") add("emphasis:none", `${actionPath}/emphasis`);
        const inkContent = action.node?.kind === "ink" ? action.node.content : action.op === "board.revise" ? action.revision?.content : undefined;
        if (inkContent && (inkContent as { shown_strokes?: unknown }).shown_strokes !== undefined) add("ink:shown-strokes", `${actionPath}`);
        if (inkContent && (inkContent as { drawn_size?: unknown }).drawn_size !== undefined) add("ink:drawn-size", `${actionPath}`);
        if (action.node) {
          // A first-party plugin's node kind is required through its plugin feature, whether or not that plugin is installed.
          const pluginFeature = PLUGIN_NODE_FEATURES[String(action.node.kind)];
          if (pluginFeature) add(pluginFeature, `${actionPath}/node/kind`);
          else add(`node:${String(action.node.kind)}`, `${actionPath}/node/kind`);
          if (action.node.kind === PLACE_VALUE_TRADE_KIND) add("card:place_value_trade", `${actionPath}/node/kind`);
          if (action.node.kind === MAKE_TEN_KIND) add("card:make_ten", `${actionPath}/node/kind`);
          if (action.node.kind === PLACE_VALUE_TIMES_TEN_KIND) add("card:place_value_times_ten", `${actionPath}/node/kind`);
          if (action.node.kind === PLACE_VALUE_COMPARE_KIND) add("card:place_value_compare", `${actionPath}/node/kind`);
          const relation = action.node.placement?.relation;
          if (relation === "annotates" || relation === "replaces" || relation === "continues") add(`placement:${relation}`, `${actionPath}/node/placement`);
          if (action.node.source !== undefined) add("write-source", `${actionPath}/node/source`);
          if (action.node.continues !== undefined) add("math:continues", `${actionPath}/node/continues`);
          if (action.node.kind === SANDBOX_WIDGET_KIND) {
            validateSandboxWidgetContent(action.node.content, actionPath + "/node/content", (path, message) => { throw new ExecutionCapabilityError(path, message); });
          }
          kinds.set(action.node.id, String(action.node.kind));
          content(action.node.content, `${actionPath}/node/content`, String(action.node.kind));
          if (action.node.kind === "component") {
            const definition = definitionOf((action.node.content as { component?: unknown } | undefined)?.component);
            if (definition) {
              cardCalls.set(action.node.id, definition);
              for (const feature of componentParameterUses(definition, { args: (action.node.content as { args?: unknown }).args })) add(feature, `${actionPath}/node/content/args`);
            }
          }
          if (action.node.kind === "scene3d") {
            const scene = action.node.content as { objects?: Array<Record<string, unknown>>; bindings?: Array<{ target?: string }> };
            if ((scene.objects ?? []).some((object) => MORE_SOLIDS.has(String(object.kind)) || object.base !== undefined || object.top_scale !== undefined)) {
              add("scene3d:more-solids", `${actionPath}/node/content/objects`);
            }
            if ((scene.objects ?? []).some((object) => object.unfold !== undefined) || (scene.bindings ?? []).some((binding) => String(binding.target).endsWith(".unfold"))) {
              add("scene3d:unfold", `${actionPath}/node/content`);
            }
          }
        }
        // A set of a parameter its component gained later needs that plugin version, though the card was called without it.
        if (action.op === SET_ACTION_OP && action.parameter) {
          const definition = action.target?.node_id === undefined ? undefined : cardCalls.get(action.target.node_id);
          if (definition) for (const feature of componentParameterUses(definition, { path: action.parameter.path })) add(feature, `${actionPath}/parameter/path`);
        }
        if (action.revision) {
          const target = action.target?.node_id;
          content(action.revision.content, `${actionPath}/revision/content`, target === undefined ? undefined : kinds.get(target));
          const revisedBindings = (action.revision.content as { bindings?: unknown }).bindings;
          if (target !== undefined && kinds.get(target) === "geometry" && Array.isArray(revisedBindings) && revisedBindings.length) {
            add("geometry:revised-bindings", `${actionPath}/revision/content/bindings`);
          }
        }
      }
    }
  }
  for (const use of taskParameters) {
    const definition = cardCalls.get(use.node);
    if (definition) for (const feature of componentParameterUses(definition, { path: use.parameter })) add(feature, use.path);
  }
  const requiredCapabilities = [...required].sort();
  // Core features set the player version; plugin features set their plugin's version.
  let minimumPlayerVersion = "0.1.0";
  // A Map: plugin ids such as "constructor" must not meet inherited properties.
  const pluginMinimums = new Map<string, string>();
  for (const feature of requiredCapabilities) {
    const minimum = features[feature] ?? FIRST_PARTY_FEATURES[feature]!;
    const plugin = pluginOf(feature);
    if (plugin) {
      const current = pluginMinimums.get(plugin);
      if (current === undefined || compareExecutionVersions(minimum, current) > 0) pluginMinimums.set(plugin, minimum);
    } else if (compareExecutionVersions(minimum, minimumPlayerVersion) > 0) {
      minimumPlayerVersion = minimum;
    }
  }
  return { minimumPlayerVersion, requiredCapabilities, ...(pluginMinimums.size ? { requiredPlugins: Object.fromEntries(pluginMinimums) } : {}) };
}

export function assertExecutionSupported(
  events: readonly CanonicalEvent[],
  playerVersion = OLL_PLAYER_EXECUTION_VERSION,
  supportedCapabilities?: readonly string[],
  options: ExecutionOptions = {},
): ExecutionRequirements {
  const extensions = installedExtensions(options);
  const requirements = deriveExecutionRequirements(events, options);
  const available = new Set(supportedCapabilities ?? Object.keys(composeExecutionFeatures(extensions)));
  if (compareExecutionVersions(requirements.minimumPlayerVersion, playerVersion) > 0) {
    throw new ExecutionCapabilityError("minimumPlayerVersion", `Lesson requires player ${requirements.minimumPlayerVersion}`);
  }
  for (const [plugin, minimum] of Object.entries(requirements.requiredPlugins ?? {})) {
    const installed = extensions.find((extension) => extension.plugin.id === plugin)?.plugin.version;
    if (!installed) throw new ExecutionCapabilityError("requiredPlugins", `Lesson requires the '${plugin}' plugin ${minimum}, which is not installed`);
    if (compareExecutionVersions(minimum, installed) > 0) {
      throw new ExecutionCapabilityError("requiredPlugins", `Lesson requires the '${plugin}' plugin ${minimum}; installed ${installed}`);
    }
  }
  for (const capability of requirements.requiredCapabilities) {
    if (!available.has(capability)) throw new ExecutionCapabilityError("requiredCapabilities", `Player does not support '${capability}'`);
  }
  return requirements;
}

export function assertExecutionDeclaration(
  events: readonly CanonicalEvent[],
  declaration: { minimumPlayerVersion: string; requiredCapabilities?: readonly string[] },
  options: ExecutionOptions = {},
): ExecutionRequirements {
  const features = composeExecutionFeatures(installedExtensions(options));
  const requirements = assertExecutionSupported(events, undefined, undefined, options);
  if (compareExecutionVersions(declaration.minimumPlayerVersion, requirements.minimumPlayerVersion) < 0) {
    throw new ExecutionCapabilityError("minimumPlayerVersion", "Declared player version is lower than the content requires");
  }
  // Legacy 0.1 packs remain valid without a new declaration. New feature packs,
  // and any lesson that needs a plugin, must declare it.
  if (!declaration.requiredCapabilities && (requirements.minimumPlayerVersion !== "0.1.0" || requirements.requiredPlugins)) {
    throw new ExecutionCapabilityError("requiredCapabilities", "New executable features require a capability declaration");
  }
  if (declaration.requiredCapabilities) {
    for (const feature of requirements.requiredCapabilities) {
      if (!declaration.requiredCapabilities.includes(feature)) {
        throw new ExecutionCapabilityError("requiredCapabilities", `Declaration omits '${feature}'`);
      }
    }
    for (const feature of declaration.requiredCapabilities) {
      if (!Object.hasOwn(features, feature)) {
        throw new ExecutionCapabilityError("requiredCapabilities", `Unsupported declared capability '${feature}'`);
      }
    }
  }
  return requirements;
}

/**
 * Checks a lesson package's declared requirements against this player before
 * any lesson event is read: its version, each core feature, and each plugin
 * feature with the installed plugin. Messages name what is missing.
 */
export function assertDeclarationPlayable(
  declaration: { minimumPlayerVersion: string; requiredCapabilities?: readonly string[] },
  playerVersion = OLL_PLAYER_EXECUTION_VERSION,
  options: ExecutionOptions = {},
): void {
  if (compareExecutionVersions(declaration.minimumPlayerVersion, playerVersion) > 0) {
    throw new ExecutionCapabilityError("minimumPlayerVersion", `Lesson requires player ${declaration.minimumPlayerVersion}`);
  }
  const extensions = installedExtensions(options);
  const features = composeExecutionFeatures(extensions);
  for (const feature of declaration.requiredCapabilities ?? []) {
    if (Object.hasOwn(features, feature)) continue;
    const plugin = pluginOf(feature);
    if (!plugin) throw new ExecutionCapabilityError("requiredCapabilities", `Player does not support '${feature}'`);
    const installed = extensions.find((extension) => extension.plugin.id === plugin)?.plugin.version;
    throw new ExecutionCapabilityError("requiredPlugins", installed
      ? `Lesson uses '${feature}', which the installed '${plugin}' plugin ${installed} does not have`
      : `Lesson requires the '${plugin}' plugin, which is not installed`);
  }
}

