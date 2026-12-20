import type { OllNodeKind } from "./capabilities.js";
import type { NumericAnswerCompletion, NumericRowCompletion } from "./numeric-answer.js";
import type { BaseTenPlaceName } from "../../plugin-math/src/base-ten-trade.js";
import type { PlaceValueTap } from "../../plugin-math/src/place-value-chart.js";
import type { PlaceValueTradeTapKind } from "../../plugin-math/src/place-value-trade.js";
import type { MakeTenTapKind } from "../../plugin-math/src/make-ten.js";
import type { PlaceValueTimesTenTapKind } from "../../plugin-math/src/place-value-times-ten.js";
import type { PlaceValueCompareTapKind } from "../../plugin-math/src/place-value-compare.js";

/**
 * A tap a card takes: the trading mat's (decision 0023), the place-value chart's (decision 0025), the place-value
 * trade card's (decision 0026), the make-ten card's (decision 0027) or the place-value times-ten card's (decision
 * 0028; the last three a learner's only, never the lesson's).
 */
export type CardTapKind = "gather" | "ungather" | "make" | "break" | PlaceValueTap["tap"] | PlaceValueTradeTapKind | MakeTenTapKind | PlaceValueTimesTenTapKind | PlaceValueCompareTapKind;
/** A place an authoring tap names: the mat's, or a chart's alias (`ones`, `tenths`, `hundred-thousands`). */
export type CardTapPlaceName = BaseTenPlaceName | "thousandths" | "hundredths" | "tenths" | "thousands" | "ten-thousands" | "hundred-thousands" | "millions";

export type Alias = string;
export type LocalReference = string;
export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };
// Node content remains intentionally extensible in v0.1. Kind-specific content
// schemas will replace this boundary as the visual vocabulary stabilizes.
export type JsonObject = { [key: string]: any };

export type Delivery = "neutral" | "patient" | "encouraging" | "careful" | "emphatic";
export type ActionPhase = "before_speech" | "during_speech" | "after_speech";
export type NodeKind = OllNodeKind;
export type PlacementRelation = "new_region" | "below" | "above" | "left_of" | "right_of" | "near" | "inside" | "overlay" | "annotates" | "replaces" | "continues";
export type RegistryEntryType = "node" | "connection" | "group";

export interface Placement {
  relation: PlacementRelation;
  anchor?: Alias;
  region_role?: string;
  /**
   * "equals" (player 0.9.0): a math card that continues another, or replaces
   * a card that did, lines its "=" up with the math above it.
   */
  align?: "start" | "center" | "end" | "equals";
  gap?: "compact" | "normal" | "spacious";
  /**
   * `continues` only (player 0.9.0): where this card sits relative to its
   * anchor's top-left corner, in board units, as the learner drew it.
   */
  offset?: { x: number; y: number };
}

interface BaseAction {
  when?: ActionPhase;
}

export interface WriteAction extends BaseAction {
  do: "write";
  as: Alias;
  kind: NodeKind;
  role: string;
  content: JsonObject;
  place: Placement;
  /** The learner ink selection this card was made from, as the learner confirmed it. */
  source?: { selection: string; confirmed_by: "learner" };
  /**
   * A math card only (decision 0046): the earlier math card this line continues. The player lightly highlights the
   * parts of this line that are new against that one, after it is written. Not a placement (`place.relation:
   * "continues"` positions a card); a card may have either, both or neither.
   */
  continues?: Alias;
}

export interface ReviseAction extends BaseAction {
  do: "revise";
  target: LocalReference;
  content: JsonObject;
  reason: string;
}

export interface EmphasizeAction extends BaseAction {
  do: "emphasize";
  target: LocalReference;
  emphasis: string;
}

export interface ConnectAction extends BaseAction {
  do: "connect";
  as: Alias;
  from: LocalReference;
  to: LocalReference;
  relation: string;
  label?: string;
}

/**
 * A run of a math card's formula (decision 0046): `text` is LaTeX matched against the line's units, spacing aside; the
 * `nth` match (default 1). A run the line does not have is skipped by the player, silently.
 */
export interface MathTarget {
  node: LocalReference;
  text: string;
  nth?: number;
}

/** Marks a run of a math card's formula: a loop around it, a line under it, or a box (decision 0046). */
export interface MarkAction extends BaseAction {
  do: "mark";
  target: MathTarget;
  style: "loop" | "underline" | "box";
  /** At most 12 characters, beside the mark. */
  label?: string;
}

/** An arc from a run of one math card's formula to a run of another's, or of the same one (decision 0046). */
export interface LinkAction extends BaseAction {
  do: "link";
  from: MathTarget;
  to: MathTarget;
  /** At most 12 characters, on the arc. */
  label?: string;
}

export interface GroupAction extends BaseAction {
  do: "group";
  as: Alias;
  role: string;
  label: string;
  members: LocalReference[];
}

export interface FocusAction extends BaseAction {
  do: "focus";
  targets: LocalReference[];
  intent: string;
}

export interface PointAction extends BaseAction {
  do: "point";
  target: LocalReference;
}

export interface ExpressionAction extends BaseAction {
  do: "expression";
  expression: string;
}

export interface AnimateVariableAction extends BaseAction {
  do: "animate";
  variable: string;
  value: number;
  easing?: "linear" | "ease_in_out";
  duration_intent?: "brief" | "normal" | "extended";
}

/**
 * Sets a parameter of a component card (decision 0032 §3): `chart.shown`, or a row's field `chart.rows.r2.value`.
 * A number moves smoothly, an integer step by step, a choice or a switch at once.
 */
export interface SetParameterAction extends BaseAction {
  do: "set";
  target: string;
  value: number | boolean | string;
  easing?: "linear" | "ease_in_out";
  duration_intent?: "brief" | "normal" | "extended";
}

/** A learner hides their own card in a learner-taught lesson. */
export interface HideAction extends BaseAction {
  do: "hide";
  target: LocalReference;
}

/** Turns a 3D scene to show one of its highlighted parts, or to a named view. */
export interface ViewAction extends BaseAction {
  do: "view";
  target: LocalReference;
  show?: LocalReference;
  preset?: "front" | "top" | "side" | "isometric";
}

/**
 * The lesson taps a card the way a learner would (decision 0023): a demonstration made of the same taps,
 * judged by the card's own rules. `at` is the place tapped: gather ones, make a ten from the ones' tray
 * (`make` at `ones`), break a ten (`break` at `tens`). On a place-value chart (decision 0025): add a disk at
 * `tens`, remove one, or take out the `tenths`.
 */
export interface TapCardAction extends BaseAction {
  do: "tap";
  target: Alias;
  tap: CardTapKind;
  at: CardTapPlaceName;
}

export type AuthoringAction =
  | TapCardAction
  | ViewAction
  | HideAction
  | WriteAction
  | ReviseAction
  | EmphasizeAction
  | ConnectAction
  | MarkAction
  | LinkAction
  | GroupAction
  | FocusAction
  | PointAction
  | ExpressionAction
  | AnimateVariableAction
  | SetParameterAction;

export interface PhaseStartPolicy {
  kind: "continue" | "replay" | "practice";
  variables?: string[];
  values?: Record<string, number>;
}

export interface AuthoringBeat {
  start?: PhaseStartPolicy;
  key: Alias;
  say?: string;
  delivery?: Delivery;
  /** "continuous": the beat follows straight on from the one before, like the next sentence of the same speech. */
  pace?: "continuous";
  actions: AuthoringAction[];
}

export interface AuthoringStep {
  key: Alias;
  purpose: string;
  beats: AuthoringBeat[];
}

export interface AuthoringVariable {
  as: string;
  initial: number;
  min: number;
  max: number;
  /**
   * min and max are the same place, as for an angle over one full turn
   * (player 0.7.0): values stay within [min, max] and an animation takes the
   * shorter way round.
   */
  wrap?: true;
  label?: string;
  unit?: string;
  control?: {
    kind: "slider";
    step?: number;
  };
}

export type StudentTaskVariableControl = "slider" | "geometry_point" | "number_line_point";

export type StudentTaskScene3dControl = "orbit" | "zoom" | "preset" | "reset";

export type StudentTaskScene3dViewMatch = "view_direction" | "camera_pose";

interface AuthoringStudentTaskBase {
  start?: PhaseStartPolicy;
  as: Alias;
  prompt: string;
  availability: {
    kind: "after_lesson";
    /**
     * Practice queue (decision 0038). Tasks with the same queue open one after another, in lesson order; queues are
     * independent of each other. Absent: the one shared queue, as before.
     */
    queue?: Alias;
  };
  hints: string[];
  hint_after_attempts?: number;
  success_message?: string;
}

export interface AuthoringVariableStudentTask extends AuthoringStudentTaskBase {
  allowed_operations: Array<{
    kind: "variable_change";
    variable: string;
    controls: StudentTaskVariableControl[];
  }>;
  completion: {
    kind: "expression_target";
    expression: string;
    value: number;
    tolerance: number;
  };
}

export interface AuthoringScene3dStudentTask extends AuthoringStudentTaskBase {
  allowed_operations: Array<{
    kind: "scene3d_view";
    node: Alias;
    controls: StudentTaskScene3dControl[];
  }>;
  completion: {
    kind: "scene3d_view_target";
    node: Alias;
    match?: StudentTaskScene3dViewMatch;
    yaw: number;
    pitch: number;
    zoom: number;
    angular_tolerance: number;
    zoom_tolerance: number;
  };
}

/**
 * A question the learner answers by typing a number. It sits by the board
 * card that poses it, like a reflection, and the program checks the answer.
 */
export interface AuthoringAnswerStudentTask extends AuthoringStudentTaskBase {
  /** Board card (node alias; a canonical node ID after normalization) the task sits by. */
  anchor: Alias;
  allowed_operations: Array<{ kind: "answer_entry" }>;
  completion: NumericAnswerCompletion;
}

/**
 * A task the learner does on a card by tapping it, then says "done" (decision 0023, player 0.14.0). The
 * card's own program judges a fact of what the learner made, only when the learner submits; taps are
 * not attempts. Every count the card's taps change is bound to its own lesson variable.
 */
export type CardFact = "no_trade_left" | "count" | "built" | "pulled_all" | "complete";

export interface AuthoringCardStudentTask extends AuthoringStudentTaskBase {
  /**
   * Tapping the card and saying done; and, besides, its count sliders, which trade (decision 0023 amendment 4).
   * A fact the card judges on each tap (`complete`) allows only tapping the card.
   */
  allowed_operations: Array<{ kind: "card_tap"; node: Alias } | { kind: "card_submit" } | { kind: "variable_change"; variable: string; controls: ["slider"] }>;
  completion: {
    kind: "card_fact";
    /** The card (node alias; a canonical node ID after normalization). */
    node: Alias;
    /**
     * `no_trade_left`: every place below the highest is under ten. `count` (amendment 5, player 0.15.0):
     * the place `at` holds exactly `value` (its tray included), a target the learner reaches by tapping.
     * On a place-value chart (decision 0025, player 0.16.0): `built`, the chart holds exactly its number
     * (a task to build), or `pulled_all`, every place is taken out (a task to pull apart). On a place-value
     * trade card (decision 0026, player 0.17.0): `complete`, every column is finished; judged on each tap, so the
     * task allows only `card_tap` and ends on the tap that completes the chart (there is no "done"). On a make-ten
     * card (decision 0027, player 0.18.0): `complete`, the bigger addend's frame holds ten, judged on each tap the same way.
     */
    fact: CardFact;
    /** With `count`: the place counted. */
    at?: BaseTenPlaceName;
    /** With `count`: the count asked for, a whole number. */
    value?: number;
  };
}

/** A row of blanks the learner fills in one go, by the board card it asks about (decision 0023 amendment 1). */
export interface AuthoringRowStudentTask extends AuthoringStudentTaskBase {
  anchor: Alias;
  allowed_operations: Array<{ kind: "row_entry" }>;
  completion: NumericRowCompletion;
}

/**
 * A practice target on one adjustable parameter of a component card (decision 0032 amendment 3, player 0.27.0): the
 * learner reaches it with the card's own control. Each change of that parameter is an attempt.
 */
export interface AuthoringComponentStudentTask extends Omit<AuthoringStudentTaskBase, "hints"> {
  /**
   * Optional on a card task (decision 0032 amendment 5; owner, 2026-12-08): the program marks the target's control
   * while the task is open, so a lesson may write no hints, and then no `hint_after_attempts`. Normalization writes
   * `[]` for hints left out, so a canonical task always has the array.
   */
  hints?: string[];
  /**
   * The question numbers the card opens on (decision 0044), written as a `set` writes them, all at once: this task's
   * and every later task's on the same card start from them. Left out: the card opens where the earlier tasks left it.
   */
  opens_with?: Array<{ parameter: string; value: number | boolean | string }>;
  /** Exactly one: the learner changes this parameter on this card. */
  allowed_operations: Array<{ kind: "parameter_change"; node: Alias; parameter: string }>;
  completion: {
    kind: "component_target";
    /** The component card (node alias; a canonical node ID after normalization). */
    node: Alias;
    /** The parameter's address, as a `set` names it after the card's alias: `shown`, `rows.r2.value`. */
    parameter: string;
    /** The value asked for; a number counts less than half its control's step away. */
    value: number | boolean | string;
  };
}

/**
 * A value the card holds back, typed by the learner (decision 0044, player 0.30.0). The card opens where the earlier
 * tasks on it left it, with this task's own opening; the switches that write the value are off and the card is fixed
 * until it is answered. The program reads the expected answer from the card: an author never writes it.
 */
export interface AuthoringComponentAnswerStudentTask extends Omit<AuthoringStudentTaskBase, "hints"> {
  /** Optional, as on a card target (decision 0032 amendment 5): the label beside the box says what to type. */
  hints?: string[];
  /** The component card (node alias; a canonical node ID after normalization): the answer box sits by it. */
  anchor: Alias;
  /** The question numbers the card opens on, as on a card target. */
  opens_with?: Array<{ parameter: string; value: number | boolean | string }>;
  allowed_operations: Array<{ kind: "answer_entry" }>;
  completion: {
    kind: "component_answer";
    /** The card; the same as `anchor`. */
    node: Alias;
    /** One of the answers the card's component declares (`left`, `fraction`). */
    fact: string;
    /** Written by OLL from the card where the task opens (normalization): the fact as the card writes it. */
    answer?: string;
    /** Written by OLL: the component's form for the fact (`number`, `as_drawn`). */
    form?: "number" | "as_drawn";
    /** Written by OLL: the component's words beside the box, a source text the host localizes. */
    label?: string;
  };
}

export type AuthoringStudentTask =
  | AuthoringComponentAnswerStudentTask
  | AuthoringRowStudentTask
  | AuthoringComponentStudentTask
  | AuthoringVariableStudentTask
  | AuthoringScene3dStudentTask
  | AuthoringAnswerStudentTask
  | AuthoringCardStudentTask;

/**
 * A thinking question the learner answers alone. It appears after the lesson
 * as its own card beside the board card that poses it; the reference answer
 * stays collapsed until the learner opens it. Nothing is graded.
 */
export interface AuthoringReflection {
  as: Alias;
  prompt: string;
  /**
   * The reference answer, kept collapsed until the learner opens it. A question with no single answer (why it works,
   * what changes if, say it in your own words) has none: the field is left out, never empty
   * (`reflections:no_answer`, player 0.32.0).
   */
  answer?: string;
  /** Board card (node alias; a canonical node ID after normalization) the card sits by. */
  anchor: Alias;
  availability: {
    kind: "after_lesson";
  };
}

export type LessonMode = "explain" | "learner_taught";

/** A learner who taught the lesson, by opaque reference only, and how it is presented. */
export interface LessonAuthor {
  kind: "learner";
  learner_ref: string;
  presented_by: { avatar_ref: string; voice_ref: string };
}

export interface AuthoringLesson {
  dsl: "octos.lesson";
  version: "0.1";
  profile: "authoring";
  board_context?: AuthoringBoardContext;
  lesson: {
    mode: LessonMode;
    /** Present exactly when a learner authored the lesson (`learner_taught`). */
    author?: LessonAuthor;
    language: string;
    title: string;
    goals: string[];
    variables?: AuthoringVariable[];
    tasks?: AuthoringStudentTask[];
    reflections?: AuthoringReflection[];
    adaptation?: {
      strategies?: string[];
      context_refs?: string[];
    };
  };
  steps: AuthoringStep[];
  close: {
    summary: string;
    focus: LocalReference[];
  };
}

export interface AuthoringExternalBoardReference {
  as: Alias;
  type: RegistryEntryType;
  target_id: string;
  label?: string;
  fragments: Array<{ as: Alias; target_id: string }>;
}

export interface AuthoringBoardContext {
  board_id: string;
  revision: number;
  references: AuthoringExternalBoardReference[];
}

export interface SessionRegion {
  region_id: string;
  label?: string;
  confidence?: string;
}

export interface SessionAsset {
  asset_id: string;
  media_type?: string;
  alt?: string;
  regions?: SessionRegion[];
}

/** A frozen selection of the learner's own ink that a learner-taught lesson may show. */
export interface SessionInkSnapshot {
  snapshot_id: string;
  sha256: string;
  selection_ids?: string[];
}

export interface ResourceContext {
  session_id?: string;
  request?: string;
  assets?: SessionAsset[];
  ink_snapshots?: SessionInkSnapshot[];
}

export interface NormalizationHost {
  lessonId: string;
  boardId: string;
  baseRevision: number;
  regionIntent?: "new_topic" | "continue_topic" | "extend_near_anchor";
  regionId?: string;
  resourceContext?: ResourceContext;
}

export interface RegistryEntry {
  type: RegistryEntryType;
  fragments: Set<string>;
  id?: string;
  external?: boolean;
  fragmentIds?: Map<string, string>;
  /** A written node's kind, for the parts only one kind has (the data chart's categories and values, decision 0031). */
  kind?: string;
}

export interface CanonicalTarget {
  node_id?: string;
  fragment_id?: string;
  group_id?: string;
  connection_id?: string;
}

export interface CanonicalAction {
  transition?: {
    kind: "replay";
    values: Record<string, number>;
    source_path: string;
  };
  action_id: string;
  op: string;
  node?: JsonObject & { id: string; content: JsonObject };
  connection?: JsonObject & { id: string };
  group?: JsonObject & { id: string };
  focus?: { targets: string[]; intent: string };
  target?: CanonicalTarget;
  emphasis?: string;
  expression?: string;
  animation?: {
    variable: string;
    to: number;
    easing: "linear" | "ease_in_out";
    duration_intent: "brief" | "normal" | "extended";
  };
  revision?: { content: JsonObject; reason: string };
  /** lesson.parameter.set: the component card's parameter, as `shown` or `rows.r2.value` (decision 0032). */
  parameter?: {
    path: string;
    value: number | boolean | string;
    easing: "linear" | "ease_in_out";
    duration_intent: "brief" | "normal" | "extended";
  };
  /**
   * card.tap: what the lesson taps on a card, at a place's index into its kind's places: on the mat 0 = ones
   * (decision 0023); on a place-value chart the place plus three, 3 = ones (decision 0025).
   */
  tap?: { kind: CardTapKind; place: number };
  /** scene3d.view: a highlighted part to show, or a named view. */
  view?: { show?: CanonicalTarget; preset?: "front" | "top" | "side" | "isometric" };
  /** math.mark (decision 0046). */
  mark?: { target: CanonicalMathTarget; style: "loop" | "underline" | "box"; label?: string };
  /** math.link (decision 0046). */
  link?: { from: CanonicalMathTarget; to: CanonicalMathTarget; label?: string };
}

/** A run of a math node's formula (decision 0046). */
export interface CanonicalMathTarget {
  node_id: string;
  text: string;
  nth: number;
}

export interface CanonicalEvent {
  dsl: "octos.lesson";
  version: "0.1";
  profile: "canonical";
  event: "lesson.open" | "lesson.step" | "lesson.close";
  lesson_id: string;
  sequence: number;
  board?: {
    board_id: string;
    base_revision: number;
    region_intent: string;
    region_id?: string;
  };
  lesson?: AuthoringLesson["lesson"];
  step?: {
    id: string;
    purpose: string;
    beats: Array<{
      id: string;
      narration?: { text: string; delivery?: Delivery };
      pace?: "continuous";
      stage: Record<ActionPhase, CanonicalAction[]>;
    }>;
  };
  result?: {
    summary: string;
    summary_node_refs: string[];
    suggested_focus: string[];
  };
}

export interface SemanticBoardState {
  board_id: string;
  revision: number;
  nodes: Record<string, JsonObject & { id: string; content: JsonObject; emphasis?: JsonObject[] }>;
  connections: Record<string, JsonObject & { id: string; emphasis?: JsonObject[] }>;
  groups: Record<string, JsonObject & { id: string; emphasis?: JsonObject[] }>;
  focus: string[];
  applied_lessons: string[];
  applied_steps: string[];
  applied_actions: string[];
  variables?: Record<string, {
    value: number;
    initial: number;
    min: number;
    max: number;
    wrap?: true;
    label?: string;
    unit?: string;
    control?: {
      kind: "slider";
      step?: number;
    };
  }>;
}

export interface SchemaValidationResult {
  valid: boolean;
  errors: Array<{
    instancePath: string;
    schemaPath: string;
    keyword: string;
    message: string;
  }>;
}
