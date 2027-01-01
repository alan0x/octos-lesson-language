import {
  OllError, applyCanonicalAction, assertNoWidgetPractice, checkComponentAnswer, checkNumericAnswer, checkNumericRow,
  createSemanticBoardState, numericRowBlanks, scene3dViewForIntent, setComponentParameter, setLessonVariables,
  type AuthoringCardStudentTask, type AuthoringComponentAnswerStudentTask, type AuthoringComponentStudentTask,
  type AuthoringStudentTask, type CanonicalAction, type CanonicalEvent, type Delivery, type PracticeStep,
} from "../../core/src/index.js";
import {
  SET_ACTION_OP, applyLearnerSet, checkComponentArgs, componentCardAt, componentDefinition, componentParameterValue, componentPracticeStart, componentTargetMet, componentTaskStart, learnerCanSet,
  parameterAddress, parameterValue, planLessonSet, withParameter,
  type ComponentCardState, type ComponentDefinition,
} from "../../core/src/components.js";
import { projectTeachingSteps, type TeachingProjection } from "./step-projection.js";
import { spotlightTargets } from "./spotlight.js";
import { SANDBOX_WIDGET_KIND } from "../../core/src/sandbox-widget.js";
import { createStudentParameterOperation, type StudentParameterOperation } from "./student-operations.js";
import { baseTenMat, baseTenSliderMove, type BaseTenRefusal, type BaseTenStep, type BaseTenTap } from "../../plugin-math/src/base-ten-trade.js";
import { BASE_TEN_TRADE_CARD, tapCardKind, type CardTap, type TapCardKind } from "../../core/src/cards.js";
import { cardSliderAliases, cardSliderTarget, type CardSliderTarget } from "./card-slider.js";
import { DEMONSTRATION_SLOT_MS } from "../../plugin-math/src/demonstration-pace.js";
import { EQUAL_GROUPS_COMPONENT_ID } from "../../plugin-math/src/equal-groups-component.js";
import { PART_WHOLE_COMPONENT_ID } from "../../plugin-math/src/part-whole-component.js";
import { COMPARE_BARS_COMPONENT_ID } from "../../plugin-math/src/compare-bars-component.js";
import { UNIT_BARS_COMPONENT_ID } from "../../plugin-math/src/unit-bars-component.js";
import { RATIO_TABLE_COMPONENT_ID } from "../../plugin-math/src/ratio-table-component.js";
import { SHARE_COMPONENT_ID } from "../../plugin-math/src/share-component.js";
import { FRACTION_PARTS_COMPONENT_ID } from "../../plugin-math/src/fraction-parts-component.js";
import { FRACTION_STRIPS_COMPONENT_ID } from "../../plugin-math/src/fraction-strips-component.js";
import { HUNDRED_GRID_COMPONENT_ID } from "../../plugin-math/src/hundred-grid-component.js";
import { TEN_FRAME_COMPONENT_ID } from "../../plugin-math/src/ten-frame-component.js";
import {
  HeadlessLessonPlayer,
  type PlaybackAppendResult,
  type PlaybackCheckpoint,
  type PlaybackFrame,
  type PlaybackOutlineStep,
  type PlaybackOperation,
  type PlaybackProjection,
  type PlaybackVariableAnimation,
} from "../../player-core/src/index.js";
import {
  createStudentScene3dViewOperation,
  createStudentInkSelectionOperation,
  emptyStudentOperationLog,
  parseStudentOperationLog,
  type StudentInkSelectionOperation,
  type StudentInkSelectionSource,
  type StudentAnswerOperation,
  type StudentCardSubmitOperation,
  type StudentCardTapOperation,
  type StudentInputMethod,
  type StudentRowOperation,
  type StudentOperation,
  type StudentOperationLog,
  type StudentScene3dControl,
  type StudentScene3dViewOperation,
  type StudentScene3dViewState,
  type StudentVariableOperation,
  type StudentVariableOperationContext,
  STUDENT_VARIABLE_CONTROLS,
} from "./student-operations.js";
import {
  emptyStudentTaskProgressLog,
  evaluateStudentTaskOperation,
  parseStudentTaskProgressLog,
  studentTaskHints,
  activeStudentTasks,
  studentTaskQueues,
  taskSnapshots,
  type StudentTaskProgressLog,
  type StudentTaskSnapshot,
} from "./student-tasks.js";

export interface PlaybackFailure {
  stage: "append" | "playback" | "animation" | "seek" | "input";
  code: string;
  path?: string;
  message: string;
  cursor: number;
  eventIndex?: number;
}

export interface PhaseTransition {
  key: string;
  kind: "replay" | "practice";
  from: Record<string, number>;
  to: Record<string, number>;
  progress: number;
}

type PhaseCheckpoint = {
  epoch: number;
  practiceEpochs: Record<string, number>;
  ready: string[];
  transition?: PhaseTransition;
};
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

const easedProgress = ({ easing, progress }: Pick<ParameterAnimation, "easing" | "progress">): number => easing === "ease_in_out"
  ? (progress < .5 ? 2 * progress ** 2 : 1 - (-2 * progress + 2) ** 2 / 2) : progress;

/** A lesson's `set` of a number on a component card as it plays (decision 0032 §3). */
interface ParameterAnimation {
  action_id: string; nodeId: string; path: string; start: Record<string, unknown>;
  from: number; to: number; integer: boolean; progress: number;
  easing: "linear" | "ease_in_out"; duration_intent: "brief" | "normal" | "extended";
  /** The lesson was asking for a prediction when the change began. Keep it locked until the change finishes. */
  prediction?: true;
  /** A sandbox widget's state on its way (decision 0048): the card holds the state, and its progress goes from 0 to 1. */
  widget?: true;
}

/**
 * A learner's change of the board while a speech phase plays: kept, in its place, when the phase is shown again. Its
 * place is the operation it followed (`cursor`) and the moment (`phase_ms`: time into the speech phase, whose clock
 * runs from the phase's start to `narration.end`; owner, 2026-12-17). Left out (a checkpoint of an earlier build),
 * the change is laid as its operation is reached.
 */
type LearnerOverride =
  | { cursor: number; phase_ms?: number; kind: "variables"; values: Record<string, number> }
  | { cursor: number; phase_ms?: number; kind: "parameter"; nodeId: string; path: string; value: number | boolean | string };

type PhaseInput = DistributiveOmit<LearnerOverride, "cursor" | "phase_ms">;
type ParameterInput = Extract<PhaseInput, { kind: "parameter" }>;
type PhaseComponent = Pick<ComponentCardState, "component" | "args" | "moved">;
interface PhaseStart {
  components: Record<string, PhaseComponent>;
  variables: Record<string, number>;
}
interface SpeechPhase {
  beat_id: string;
  cursor: number;
  projection: PlaybackProjection;
  inputs: PhaseStart;
  /** The first sequence not yet committed at phase.begin, for stores that lose both snapshots. */
  first_override_sequence?: number;
  overrides: LearnerOverride[];
}
type SavedSpeechPhase = Omit<SpeechPhase, "projection" | "inputs"> & {
  projection?: PlaybackProjection;
  /** Earlier builds saved an ordered list of individual edits. */
  inputs?: PhaseStart | PhaseInput[];
};

/** Keep the live values independent of the cached projection, including in stores that use structuredClone. */
function phaseStart(board: PlaybackProjection["board"]): PhaseStart {
  const components: PhaseStart["components"] = {};
  for (const node of Object.values(board?.nodes ?? {})) {
    if (node.kind !== "component") continue;
    const { component, args, moved } = node.content as unknown as ComponentCardState;
    components[node.id] = structuredClone({ component, args, moved });
  }
  const variables = Object.fromEntries(Object.entries(board?.variables ?? {}).map(([alias, variable]) => [alias, variable.value]));
  return { components, variables };
}

/** Check the final combination together. Replaying individual edits loses clamps made between commits. */
function phaseComponent(card: ComponentCardState, saved?: PhaseComponent): ComponentCardState | undefined {
  if (saved?.component !== card.component || !Array.isArray(saved.moved)) return undefined;
  try {
    const definition = componentDefinition(card.component);
    const args = checkComponentArgs(definition, saved.args, "args");
    // A valid call could still be a different card. Fixed fields and row identities cannot change after creation.
    for (const { name, access, rows } of definition.signature) {
      if (!rows) {
        if (access === "hidden" && args[name] !== card.args[name]) return undefined;
        continue;
      }
      const original = card.args[name] ?? [];
      const restored = args[name] ?? [];
      if (original.length !== restored.length) return undefined;
      for (const [index, row] of restored.entries()) {
        if (row.name !== original[index].name || rows.fields.some(field =>
          field.access === "hidden" && row[field.name] !== original[index][field.name])) return undefined;
      }
    }
    for (const path of saved.moved) {
      const address = parameterAddress(definition.signature, args, path);
      const value = parameterValue(args, address);
      if (value !== undefined && definition.limits(args, card.frame, address)
        && !learnerCanSet(definition, { ...card, args }, path, value)) return undefined;
    }
    // Frame, lesson_args and all other card metadata belong to the canonical node.
    return { ...componentCardAt(card, args), moved: [...new Set(saved.moved)] };
  } catch { return undefined; }
}

/** Only used when neither saved start supplies a value. Full seeks and phase.begin bound the relevant edits. */
function legacyPhaseInputs(phase: SavedSpeechPhase, log: StudentOperation[], first: number) {
  const parameters: ParameterInput[] = [];
  const variables: Record<string, number> = {};
  if (Array.isArray(phase.inputs)) {
    for (const input of phase.inputs) {
      if (input?.kind === "parameter") parameters.push(input);
      if (input?.kind === "variables") Object.assign(variables, input.values);
    }
    return { parameters, variables };
  }

  let end = phase.first_override_sequence;
  if (end === undefined || !Number.isSafeInteger(end) || end < first) {
    // Several log entries can coalesce into one override, so matching its last value cannot locate phase.begin.
    if (phase.overrides.length) return { parameters, variables };
    end = Infinity;
  }
  for (const op of log) {
    if (op.sequence < first || op.sequence >= end) continue;
    if (op.kind === "parameter_change") {
      parameters.push({ kind: "parameter", nodeId: op.target.node_id, path: op.target.path, value: op.after.value });
    } else if (op.kind === "variable_change") {
      variables[op.target.alias] = op.after.value;
    }
  }
  return { parameters, variables };
}

/** Last resort for a card with neither a saved start nor a usable phase projection. */
function legacyPhaseComponent(card: ComponentCardState, nodeId: string, current: PlaybackProjection, actions: PlaybackOperation[],
  overrides: LearnerOverride[], edits: ParameterInput[]): ComponentCardState {
  const definition = componentDefinition(card.component);
  const apply = (path: string, value: unknown) => {
    try { card = applyLearnerSet(definition, card, path, value); }
    catch { /* An earlier edit may no longer fit the lesson's final bounds. */ }
  };
  const setDuringSpeech = actions.some(({ action }) => action?.op === SET_ACTION_OP && action.target?.node_id === nodeId);
  const timed = new Set(overrides.flatMap(input => input.kind === "parameter" && input.nodeId === nodeId ? [input.path] : []));
  const node = current.board?.nodes?.[nodeId];
  const latest = node?.content as unknown as ComponentCardState | undefined;
  const moved = latest?.component === card.component && Array.isArray(latest.moved) ? latest.moved : [];
  for (const edit of edits) {
    if (edit.nodeId === nodeId && (setDuringSpeech || moved.includes(edit.path) || timed.has(edit.path))) apply(edit.path, edit.value);
  }
  // A speech edit can clamp other paths. Only an untouched card still has its phase-start values.
  if (!setDuringSpeech && !timed.size && latest) {
    for (const path of moved) {
      try { apply(path, componentParameterValue(latest, path)); }
      catch { /* Ignore a stale path in an older checkpoint. */ }
    }
  }
  return card;
}

/**
 * Where the stage clock stands (North Star M2): browser playback state, never part of the Canonical Lesson. The
 * speech phase's start is kept so it can be shown again from its start (`seekStage`, a clip that cannot start part
 * way) without replaying the lesson from its first operation, which would drop the learner's changes.
 */
interface StageCheckpoint {
  seek_generation: number;
  /** A full seek resets the board but retains the student log. */
  first_parameter_sequence?: number;
  beat_id?: string;
  phase?: string;
  phase_ms: number;
  /** Time since the clip started, to `narration.end` (after the speech phase's actions the clip may still play). */
  speech_ms?: number;
  /** How much the speech phase's ordinary actions are spread over the clip (1: as authored). */
  spread?: number;
  /** What is left of the wait after the operation just applied (as authored, before the speed): it is kept on reload. */
  delay_ms?: number;
  /** The Beat's clip has ended (or no clip will play): after a reload it is not played again, nor waited for. */
  speech_done?: boolean;
  /** A lesson's set on its way, with what it was resolved from: its start cannot be rebuilt from where it ends. */
  parameter_animation?: ParameterAnimation & { duration_ms: number };
  speech_phase?: SavedSpeechPhase;
}

type BrowserCheckpoint = PlaybackCheckpoint & {
  runtime_failure?: PlaybackFailure;
  phase_state?: PhaseCheckpoint;
  stage?: StageCheckpoint;
};

/** A read-only media clock: the position of the clip that plays the current narration, or null once it stops. */
export interface StageMediaClock {
  read(): { positionMs: number; durationMs: number } | null;
}

/** The stage clock's position (North Star M2). */
export interface StagePosition {
  /** Changes on every seek, reset and pause: callbacks from an earlier playback request are refused by it. */
  seekGeneration: number;
  beatId?: string;
  phase?: string;
  /** Time in the current phase, frozen while paused; during audible speech, the clip's position. */
  phaseMs: number;
  playing: boolean;
  /** `media` while the narration's clip drives time. */
  timing: "estimated" | "media";
  /** The current Beat's narration has ended (its clip, or its estimate): nothing is left to say. */
  speechDone: boolean;
  /** Where a host's narration clip should start for the current request (external timing). */
  speechOffsetMs: number;
}

/** What the host says when its narration clip starts (external timing). */
export interface NarrationStart {
  /** The `seekGeneration` the clip was started for; a start of another is refused. */
  generation?: number;
  /** Where the clip actually started. Less than asked (a clip that cannot start part way): the phase starts again
   * with it. Omitted: as asked. */
  offsetMs?: number;
}

export interface PlaybackStore {
  load(key: string): PlaybackCheckpoint | undefined;
  save(key: string, checkpoint: PlaybackCheckpoint): void;
  remove(key: string): void;
  loadStudentOperations?(key: string): unknown;
  saveStudentOperations?(key: string, log: StudentOperationLog): void;
  removeStudentOperations?(key: string): void;
  loadStudentTaskProgress?(key: string): unknown;
  saveStudentTaskProgress?(key: string, log: StudentTaskProgressLog): void;
  removeStudentTaskProgress?(key: string): void;
}

/**
 * A task's meaning, for comparing a saved lesson with the delivered one: its practice queue (decision 0038) says when
 * it opens, not what it asks, so a host that starts naming queues keeps the learner's saved playback.
 */
function taskMeaning(task: AuthoringStudentTask | undefined): string {
  if (!task) return JSON.stringify(task);
  const { queue: _queue, ...availability } = task.availability;
  return JSON.stringify({ ...task, availability });
}

function lessonOpenCanExtend(
  delivered: CanonicalEvent,
  saved: CanonicalEvent,
): boolean {
  if (delivered.event !== "lesson.open" || saved.event !== "lesson.open") {
    return false;
  }
  const deliveredCopy = structuredClone(delivered);
  const savedCopy = structuredClone(saved);
  const deliveredVariables = deliveredCopy.lesson?.variables ?? [];
  const savedVariables = savedCopy.lesson?.variables ?? [];
  const deliveredTasks = deliveredCopy.lesson?.tasks ?? [];
  const savedTasks = savedCopy.lesson?.tasks ?? [];
  const deliveredReflections = deliveredCopy.lesson?.reflections ?? [];
  const savedReflections = savedCopy.lesson?.reflections ?? [];
  // Later teaching turns may add thinking questions as well as variables
  // and tasks. Existing definitions must still retain their meaning.
  if (deliveredCopy.lesson) {
    delete deliveredCopy.lesson.tasks;
    delete deliveredCopy.lesson.variables;
    delete deliveredCopy.lesson.reflections;
  }
  if (savedCopy.lesson) {
    delete savedCopy.lesson.tasks;
    delete savedCopy.lesson.variables;
    delete savedCopy.lesson.reflections;
  }
  if (JSON.stringify(deliveredCopy) !== JSON.stringify(savedCopy)) return false;
  const deliveredByAlias = new Map(
    deliveredVariables.map((variable) => [variable.as, variable]),
  );
  const deliveredTasksByAlias = new Map(
    deliveredTasks.map((task) => [task.as, task]),
  );
  const deliveredReflectionsByAlias = new Map(
    deliveredReflections.map((reflection) => [reflection.as, reflection]),
  );
  return savedVariables.every((variable) =>
    JSON.stringify(deliveredByAlias.get(variable.as)) === JSON.stringify(variable))
    && savedTasks.every((task) =>
      taskMeaning(deliveredTasksByAlias.get(task.as)) === taskMeaning(task))
    && savedReflections.every((reflection) =>
      JSON.stringify(deliveredReflectionsByAlias.get(reflection.as)) === JSON.stringify(reflection));
}

function checkpointPrefixMatchesDeliveredProgram(
  delivered: CanonicalEvent[],
  checkpointEvents: CanonicalEvent[],
  requireCompleteCheckpointCoverage: boolean,
): boolean {
  if (requireCompleteCheckpointCoverage && checkpointEvents.length > delivered.length) {
    return false;
  }
  const overlap = Math.min(delivered.length, checkpointEvents.length);
  if (overlap === 0) return false;
  for (let index = 0; index < overlap; index += 1) {
    const current = delivered[index]!;
    const saved = checkpointEvents[index]!;
    if (index === 0 && lessonOpenCanExtend(current, saved)) continue;
    if (JSON.stringify(current) !== JSON.stringify(saved)) {
      return false;
    }
  }
  return true;
}

export class LocalPlaybackStore implements PlaybackStore {
  load(key: string): PlaybackCheckpoint | undefined {
    try { const value = localStorage.getItem(key); return value ? JSON.parse(value) as PlaybackCheckpoint : undefined; } catch { return undefined; }
  }
  save(key: string, checkpoint: PlaybackCheckpoint): void { try { localStorage.setItem(key, JSON.stringify(checkpoint)); } catch {} }
  remove(key: string): void { try { localStorage.removeItem(key); } catch {} }
  loadStudentOperations(key: string): unknown {
    try {
      const value = localStorage.getItem(`${key}:student-operations:v1`);
      return value ? JSON.parse(value) : undefined;
    } catch {
      this.removeStudentOperations(key);
      return undefined;
    }
  }
  saveStudentOperations(key: string, log: StudentOperationLog): void {
    try { localStorage.setItem(`${key}:student-operations:v1`, JSON.stringify(log)); } catch {}
  }
  removeStudentOperations(key: string): void {
    try { localStorage.removeItem(`${key}:student-operations:v1`); } catch {}
  }
  loadStudentTaskProgress(key: string): unknown {
    try {
      const value = localStorage.getItem(`${key}:student-task-progress:v1`);
      return value ? JSON.parse(value) : undefined;
    } catch {
      this.removeStudentTaskProgress(key);
      return undefined;
    }
  }
  saveStudentTaskProgress(key: string, log: StudentTaskProgressLog): void {
    try { localStorage.setItem(`${key}:student-task-progress:v1`, JSON.stringify(log)); } catch {}
  }
  removeStudentTaskProgress(key: string): void {
    try { localStorage.removeItem(`${key}:student-task-progress:v1`); } catch {}
  }
}

export function parseCanonicalJsonl(source: string): CanonicalEvent[] {
  return source.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => JSON.parse(line) as CanonicalEvent);
}

const MIN_NARRATION_MS = 1_800;
const MAX_NARRATION_MS = 45_000;

function normalizedSpeed(speed: number): number {
  return Number.isFinite(speed) && speed > 0 ? speed : 1;
}

function deliveryMultiplier(delivery?: Delivery): number {
  if (delivery === "careful") return 1.2;
  if (delivery === "patient") return 1.15;
  if (delivery === "emphatic") return 1.1;
  if (delivery === "encouraging") return 1.05;
  return 1;
}

/**
 * Estimate a learner-readable narration duration. This is deliberately a
 * teaching clock rather than a TTS synchronizer: the host may play audio in
 * parallel, while the Runtime guarantees that the caption and its Beat do not
 * disappear before a learner has had a reasonable chance to follow them.
 */
/**
 * A value part-way through a variable animation. A wrapping variable (an angle
 * over one full turn) goes the shorter way round, crossing from max to min.
 */
export function animatedVariableValue(
  from: number,
  to: number,
  eased: number,
  variable?: { min: number; max: number; wrap?: true },
): number {
  if (!variable?.wrap) return from + (to - from) * eased;
  const period = variable.max - variable.min;
  let delta = to - from;
  if (Math.abs(delta) > period / 2) delta -= Math.sign(delta) * period;
  const value = from + delta * eased;
  const inside = ((value - variable.min) % period + period) % period + variable.min;
  // The end of the range is the same place as its start: keep an exact max.
  return Math.abs(value - variable.max) < 1e-9 ? variable.max : inside;
}

export function narrationDuration(
  text: string,
  delivery?: Delivery,
  speed = 1,
): number {
  const cjkCharacters = text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu)?.length ?? 0;
  const latinWords = text.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)?.length ?? 0;
  const mathTokens = text.match(/(?:\d+(?:\.\d+)?|[=+\-×÷√∠△π²³])/g)?.length ?? 0;
  const shortPauses = text.match(/[,，、;；:：]/g)?.length ?? 0;
  const sentencePauses = text.match(/[.!?。！？]/g)?.length ?? 0;
  const estimated = (
    700
    + cjkCharacters * 170
    + latinWords * 300
    + mathTokens * 180
    + shortPauses * 100
    + sentencePauses * 220
  ) * deliveryMultiplier(delivery);
  const base = Math.min(MAX_NARRATION_MS, Math.max(MIN_NARRATION_MS, estimated));
  return Math.max(18, base / normalizedSpeed(speed));
}

function visibleContentLength(value: unknown): number {
  if (typeof value === "string") return [...value].length;
  if (typeof value === "number") return String(value).length;
  if (Array.isArray(value)) {
    return value.reduce((total, item) => total + visibleContentLength(item), 0);
  }
  if (value && typeof value === "object") {
    return Object.entries(value).reduce(
      (total, [key, item]) => total + (
        key === "id" || key.endsWith("_id") ? 0 : visibleContentLength(item)
      ),
      0,
    );
  }
  return 0;
}

/**
 * Living Math lite (decision 0046): how a mark, a link and a continued line's highlight play on the stage clock. Each
 * is drawn within its operation's slot, from the slot's start (a highlight from the end of the line's write-in), and
 * is then held as drawn; the slot is at least as long as the drawing and a short hold.
 */
export const MATH_ANNOTATION_TIMING = Object.freeze({
  /** A mark's stroke. */
  markMs: 600,
  /** A link's arc. */
  linkMs: 800,
  /** A continued line's write-in (the board's `write-in` animation), before its highlight starts. */
  writeInMs: 340,
  /** The highlight fading in and settling to a faint tint. */
  highlightMs: 900,
  /** Held as drawn before the next operation. */
  holdMs: 250,
});

/** Where an operation's drawing starts and how long it lasts, in base milliseconds into its slot (decision 0046). */
export function mathAnnotationWindow(action: CanonicalAction | undefined): { start: number; length: number } | undefined {
  if (action?.op === "math.mark") return { start: 0, length: MATH_ANNOTATION_TIMING.markMs };
  if (action?.op === "math.link") return { start: 0, length: MATH_ANNOTATION_TIMING.linkMs };
  if (action?.op === "board.create" && action.node?.kind === "math" && typeof action.node.continues === "string") {
    return { start: MATH_ANNOTATION_TIMING.writeInMs, length: MATH_ANNOTATION_TIMING.highlightMs };
  }
  return undefined;
}

function actionBaseDelay(operation: PlaybackOperation): number {
  const action = operation.action;
  if (!action) return 650;
  const annotation = mathAnnotationWindow(action);
  if (action.op === "math.mark" || action.op === "math.link") return annotation!.start + annotation!.length + MATH_ANNOTATION_TIMING.holdMs;
  if (action.op === "board.create") {
    const kind = typeof action.node?.kind === "string" ? action.node.kind : "";
    const length = visibleContentLength(action.node?.content);
    if (kind === "math") return Math.max(1_100 + Math.min(2_200, length * 55), annotation ? annotation.start + annotation.length + MATH_ANNOTATION_TIMING.holdMs : 0);
    if (kind === "table") return 1_600 + Math.min(1_800, length * 12);
    if (["diagram", "plot", "image", "ink", "shape"].includes(kind)) return 1_800;
    if (kind === "text" || kind === "note") {
      return 700 + Math.min(1_700, length * 28);
    }
    return 1_000 + Math.min(1_200, length * 20);
  }
  if (action.op === "board.revise") {
    return 850 + Math.min(1_800, visibleContentLength(action.revision?.content) * 35);
  }
  if (action.op === "board.focus") return 900;
  if (action.op === "board.group") return 850;
  if (action.op === "board.connect") return 700;
  if (action.op === "board.emphasize") return 650;
  if (action.op === "teacher.point") return 450;
  if (action.op === "teacher.expression") return 500;
  return 650;
}

/** The pause between two sentences of the same speech. */
const CONTINUOUS_BEAT_GAP_MS = 250;

function operationBaseDelay(operation: PlaybackOperation): number {
  if (operation.type === "action.apply") return actionBaseDelay(operation);
  if (operation.continues) return operation.type === "beat.end" ? CONTINUOUS_BEAT_GAP_MS : 18;
  if (operation.type === "narration.begin") return 180;
  if (operation.type === "narration.end") return 160;
  if (operation.type === "beat.end") return 700;
  if (operation.type === "step.commit") return 1_200;
  if (operation.type === "step.begin") return 120;
  if (operation.type === "beat.begin") return 100;
  if (operation.type === "phase.begin" || operation.type === "phase.end") return 50;
  return 100;
}

export function operationDelay(operation: PlaybackOperation, speed = 1): number {
  return Math.max(18, operationBaseDelay(operation) / normalizedSpeed(speed));
}

const dragPersistIntervalMs = 400;

export function variableAnimationDuration(
  intent: PlaybackVariableAnimation["duration_intent"],
  speed = 1,
): number {
  const duration = intent === "brief" ? 1_800 : intent === "extended" ? 5_400 : 3_200;
  return Math.max(32, duration / normalizedSpeed(speed));
}

export interface ReflectionSnapshot {
  id: string;
  prompt: string;
  /** The reference answer; absent when the question has none (an open question: nothing to reveal). */
  answer?: string;
  /** Canonical node ID of the board card that poses the question. */
  anchor: string;
  /** True once the after-lesson window is open. */
  available: boolean;
}

export interface BrowserLessonSessionOptions {
  incremental?: boolean;
  /**
   * Latest complete prefix currently delivered by the host. It is used only
   * to reject a stale incremental checkpoint before that checkpoint can
   * replace the host's newer lesson structure.
   */
  deliveredProgram?: CanonicalEvent[];
  /**
   * `estimated` advances from narration using the Runtime's reading budget.
   * `external` waits for the host audio player to call startNarration() before
   * during-speech actions and completeNarration() before the narration ends.
   */
  narrationTiming?: "estimated" | "external";
  reducedMotion?: boolean;
  /** The stage clock's time source (milliseconds); `Date.now` when left out. */
  now?: () => number;
}

/**
 * The components drawn as `counters` cards (decisions 0035 and 0036): a lesson's set of one left out starts from what
 * is drawn (a ratio table's `shown`: every column).
 */
const COUNTERS_COMPONENT_IDS: ReadonlySet<string> = new Set([
  TEN_FRAME_COMPONENT_ID, PART_WHOLE_COMPONENT_ID, EQUAL_GROUPS_COMPONENT_ID, SHARE_COMPONENT_ID,
  COMPARE_BARS_COMPONENT_ID, UNIT_BARS_COMPONENT_ID, RATIO_TABLE_COMPONENT_ID,
  FRACTION_PARTS_COMPONENT_ID, FRACTION_STRIPS_COMPONENT_ID, HUNDRED_GRID_COMPONENT_ID,
]);

/** A saved learner's change that can be laid again: its point in the phase and a value of the right kind. */
function validOverride(value: unknown, phaseCursor: number, operations: number): value is LearnerOverride {
  if (!value || typeof value !== "object") return false;
  const entry = value as Record<string, unknown>;
  if (!Number.isSafeInteger(entry.cursor) || (entry.cursor as number) < phaseCursor || (entry.cursor as number) > operations) return false;
  if (entry.phase_ms !== undefined && !(typeof entry.phase_ms === "number" && Number.isFinite(entry.phase_ms) && entry.phase_ms >= 0)) return false;
  if (entry.kind === "variables") {
    const values = entry.values;
    return Boolean(values) && typeof values === "object" && !Array.isArray(values) && Object.keys(values as object).length > 0
      && Object.values(values as object).every((item) => typeof item === "number" && Number.isFinite(item));
  }
  if (entry.kind === "parameter") {
    return typeof entry.nodeId === "string" && typeof entry.path === "string"
      && ((typeof entry.value === "number" && Number.isFinite(entry.value)) || typeof entry.value === "boolean" || typeof entry.value === "string");
  }
  return false;
}

/** A missing phase start can change a control's bounds. Test each edit on a copy, including earlier edits and
 * lesson actions still ahead of the saved cursor. Equal timestamps retain the learner's input order. */
function replayableOverrides(start: PlaybackProjection, operations: PlaybackOperation[], overrides: LearnerOverride[]): LearnerOverride[] {
  if (!start.board || !overrides.length) return [];
  let board = structuredClone(start.board);
  let cursor = start.cursor;
  const accepted: LearnerOverride[] = [];
  const ordered = structuredClone(overrides).sort((a, b) => a.cursor - b.cursor || (a.phase_ms ?? 0) - (b.phase_ms ?? 0));
  for (const override of ordered) {
    while (cursor < override.cursor) {
      const operation = operations[cursor++]!;
      if (operation.type === "narration.end" || operation.type === "beat.end") return accepted;
      if (operation.action) {
        // If a future action cannot run, leave playback to report it at that cursor.
        try { applyCanonicalAction(board, operation.action); }
        catch { return accepted; }
      }
    }
    try {
      board = override.kind === "variables"
        ? setLessonVariables(board, override.values)
        : setComponentParameter(board, override.nodeId, override.path, override.value);
      accepted.push(override);
    } catch {
      // Both setters are atomic. Later edits can still apply to the last accepted board.
    }
  }
  return accepted;
}

/** A media clock's reading that is a position (finite, not negative), or null. */
function usableReading(read: { positionMs: number; durationMs: number } | null | undefined): { positionMs: number; durationMs: number } | null {
  return read && typeof read.positionMs === "number" && Number.isFinite(read.positionMs) && read.positionMs >= 0 ? read : null;
}

export class BrowserLessonSession {
  private player: HeadlessLessonPlayer;
  private failureState?: PlaybackFailure;
  private phaseState: PhaseCheckpoint = { epoch: 1, practiceEpochs: {}, ready: [] };
  private phaseTimer?: ReturnType<typeof setTimeout>;
  private phaseStartedAt?: number;
  private phaseStartProgress = 0;
  private phaseLastPersistAt = 0;
  private readonly invalidatedStudentOperations = new Set<string>();
  private timer?: ReturnType<typeof setTimeout>;
  private timerStartedAt?: number;
  private scheduledBaseDelay?: number;
  private scheduledSpeed = 1;
  private narrationRemainingBaseMs?: number;
  private startedExternalNarrationBeatId?: string;
  private completedExternalNarrationBeatId?: string;
  private playing = false;
  private followAppends = false;
  private speed = 1;
  private seekAttentionTargets: string[] = [];
  private currentFrame?: PlaybackFrame;
  private variableAnimation?: PlaybackVariableAnimation;
  private variableAnimationTimer?: ReturnType<typeof setTimeout>;
  /** A lesson's `set` of a number on a component card as it plays (decision 0032 §3); saved with the stage clock. */
  private parameterAnimation?: ParameterAnimation;
  private parameterAnimationTimer?: ReturnType<typeof setTimeout>;
  private parameterAnimationStartedAt?: number;
  /** Frames for hosts while a mark, a link or a highlight is drawn (decision 0046); never the clock. */
  private mathAnnotationFrameTimer?: ReturnType<typeof setTimeout>;
  private parameterAnimationStartProgress = 0;
  /** Keep the learner's last accepted value separate from any intervening lesson set. */
  private readonly pendingParameterOperations = new Map<string, {
    nodeId: string; path: string; before: ParameterInput["value"]; after: ParameterInput["value"]; input: StudentInputMethod;
    picture?: { preview?: ParameterInput["value"] };
  }>();
  /** The steps of the card demonstration the current animation plays (`cardDemonstrationValues`), by its action. */
  private demonstrationValues?: { action_id: string; from: number; values: number[] | undefined };
  private dragPersistTimer?: ReturnType<typeof setTimeout>;
  private lastDragPersistAt = 0;
  private variableAnimationStartedAt?: number;
  private variableAnimationStartProgress = 0;
  private readonly listeners = new Set<() => void>();
  private studentOperationLog: StudentOperationLog;
  private readonly studentTaskDefinitions: AuthoringStudentTask[];
  private studentTaskProgressLog: StudentTaskProgressLog;
  private deliverySettled = false;
  private nextStudentOperationSequence = 1;
  private firstParameterSequence = 1;
  private suppressStudentTaskEvaluation = false;
  private readonly pendingStudentVariableOperations = new Map<string, {
    sequence: number;
    alias: string;
    before: number;
    control: StudentVariableOperationContext["control"];
    input: StudentVariableOperationContext["input"];
    accepted: boolean;
    /** A slider on a card's count (decision 0023 amendment 4): its moves are trades, each tap logged. */
    card?: CardSliderTarget;
  }>();
  /** The variables whose slider trades on a card (amendment 4), by the number of events they were read from. */
  private cardSliderCache?: { events: number; aliases: Set<string> };
  /** Taps a card's slider made since the board last drew them, per card, so it animates each trade. */
  private readonly cardSliderSteps = new Map<string, BaseTenStep[]>();
  private readonly pendingStudentScene3dOperations = new Map<string, {
    sequence: number;
    nodeId: string;
    before: StudentScene3dViewState;
    after: StudentScene3dViewState;
    control: StudentScene3dControl;
    input: StudentInputMethod;
  }>();
  private discardedIncompatibleCheckpoint = false;
  /* North Star M2: the stage clock. */
  private readonly now: () => number;
  private timeBase: { wall: number; virtual: number };
  private mediaClock?: { beatId: string; generation: number; clock: StageMediaClock; anchorVirtual: number; anchorMedia?: number };
  private seekGenerationValue = 0;
  private phaseElapsedMs = 0;
  private phaseRunStartedAt?: number;
  /** Time since the clip started (external timing), from the speech phase's beginning to `narration.end`. */
  private speechElapsedMs = 0;
  private speechRunStartedAt?: number;
  private speechPhase?: SpeechPhase;
  /** Where the clip should start when the speech phase plays on (paused part way, or restored). */
  private speechOffsetMs = 0;
  private speechSpread = 1;
  /** A fast-forward (`seekStage`) applies operations without a save or a host update for each. */
  private quiet = false;
  /** The speech phase's time a fast-forward stands at (live play reads the clock). */
  private layoutMs?: number;
  /** The learner's changes already on the board in this showing of the speech phase; the others are still ahead. */
  private laidOverrides = new Set<LearnerOverride>();
  private overrideTimer?: ReturnType<typeof setTimeout>;
  /** Set while `advance` saves an operation played on by `tick` (its wait is set after the save). */
  private applyingInPlay = false;

  constructor(
    readonly events: CanonicalEvent[],
    private readonly store: PlaybackStore,
    private readonly storageKey: string,
    private readonly options: BrowserLessonSessionOptions = {},
  ) {
    this.now = options.now ?? (() => Date.now());
    const wall = this.now();
    this.timeBase = { wall, virtual: wall };
    // Incremental hosts can replace an early playable prefix with the final
    // artifact while restoring playback from the prefix checkpoint. Keep the
    // newest lesson-level task definitions before restorePlayer() replaces
    // this.events with the checkpoint's Canonical events.
    assertNoWidgetPractice(this.events);
    if (options.deliveredProgram) assertNoWidgetPractice(options.deliveredProgram);
    this.studentTaskDefinitions = structuredClone(this.events[0]?.lesson?.tasks ?? []);
    this.studentOperationLog = this.restoreStudentOperations();
    this.player = this.restorePlayer();
    this.studentTaskProgressLog = this.restoreStudentTaskProgress();
    this.nextStudentOperationSequence =
      (this.studentOperationLog.operations.at(-1)?.sequence ?? 0) + 1;
    if (!this.player.cursor) this.firstParameterSequence = this.nextStudentOperationSequence;
    if (this.player.cursor > 0) this.currentFrame = {
      operation: this.player.operations[this.player.cursor - 1]!,
      projection: this.player.snapshot,
    };
    const narration = this.player.snapshot.current_narration;
    if (narration && this.options.narrationTiming !== "external") {
      this.narrationRemainingBaseMs = narrationDuration(
        narration.text,
        narration.delivery,
      );
    }
    // A practice card restored already complete (its completing tap saved, its submission lost) closes its task.
    this.settleJudgedCardTask();
  }

  get playbackEpoch(): number { return this.phaseState.epoch; }

  /** The stage clock's position (North Star M2); a host reads it, never sets it. */
  get stagePosition(): StagePosition {
    const snapshot = this.player.snapshot;
    const beatId = snapshot.current_beat_id;
    return {
      seekGeneration: this.seekGenerationValue,
      ...(beatId ? { beatId } : {}),
      ...(snapshot.current_phase ? { phase: snapshot.current_phase } : {}),
      phaseMs: this.phaseMs(),
      playing: this.playing,
      timing: this.mediaDrivesTime() ? "media" : "estimated",
      speechDone: Boolean(beatId) && (!snapshot.current_narration || this.completedExternalNarrationBeatId === beatId),
      // While the clip plays, where it is now: a clip started again mid-play starts there.
      speechOffsetMs: this.playing && this.speechBegun() && this.startedExternalNarrationBeatId === beatId ? this.speechMs() : this.speechOffsetMs,
    };
  }

  /**
   * The clip that plays the current narration, from its start (external timing): while it plays, its position is
   * the stage's time, so the lesson's actions keep to the voice. The clock is read, never driven: audio is not moved
   * to follow the stage. One for another Beat or an earlier playback request is ignored; null detaches it.
   */
  attachMediaClock(beatId: string, generation: number, clock: StageMediaClock | null): void {
    if (!clock) {
      if (this.mediaClock?.beatId === beatId && this.mediaClock.generation === generation) {
        this.clockNow();
        this.mediaClock = undefined;
      }
      return;
    }
    if (generation !== this.seekGenerationValue || this.player.snapshot.current_beat_id !== beatId) return;
    const anchorVirtual = this.clockNow();
    const reading = usableReading(clock.read());
    // A reading that is not a position yet (NaN, negative) anchors nothing: the clock anchors at its first usable one.
    this.mediaClock = { beatId, generation, clock, anchorVirtual, ...(reading ? { anchorMedia: reading.positionMs } : {}) };
    // A clip heard from its start sets how the phase's ordinary actions spread over it; one resumed part way keeps
    // the spread the phase was laid out with.
    if (reading && this.speechMs() < 50 && reading.positionMs < 50) this.speechSpread = this.speechSpreadFor(reading.durationMs);
  }

  /**
   * The stage's time: the time source, or while the narration's clip plays, that clip's position, continuous across
   * a change of source (a clip that starts, ends or stalls). Every animation and wait is measured on it.
   */
  private clockNow(): number {
    const wall = this.now();
    const media = this.mediaDrivesTime() ? this.mediaClock : undefined;
    const read = media ? usableReading(media.clock.read()) : null;
    // A clip at its end (a media element keeps its last position) no longer drives the stage.
    const reading = read && !(Number.isFinite(read.durationMs) && read.durationMs > 0 && read.positionMs >= read.durationMs - 1) ? read : null;
    if (reading && media && media.anchorMedia === undefined) {
      // The clip's first usable position: from here its position drives the stage, from where the stage stands.
      media.anchorVirtual = this.timeBase.virtual + (wall - this.timeBase.wall);
      media.anchorMedia = reading.positionMs;
    }
    let value = reading && media && media.anchorMedia !== undefined
      ? media.anchorVirtual + (reading.positionMs - media.anchorMedia)
      : this.timeBase.virtual + (wall - this.timeBase.wall);
    if (!Number.isFinite(value) || value < this.timeBase.virtual) value = this.timeBase.virtual;
    this.timeBase = { wall, virtual: value };
    return value;
  }

  private mediaDrivesTime(): boolean {
    const media = this.mediaClock;
    return Boolean(media && this.playing && media.generation === this.seekGenerationValue
      && media.beatId === this.player.snapshot.current_beat_id);
  }

  private phaseMs(): number {
    return this.phaseElapsedMs + (this.phaseRunStartedAt !== undefined ? Math.max(0, this.clockNow() - this.phaseRunStartedAt) : 0);
  }

  private speechMs(): number {
    return this.speechElapsedMs + (this.speechRunStartedAt !== undefined ? Math.max(0, this.clockNow() - this.speechRunStartedAt) : 0);
  }

  private freezePhaseTime(): void {
    this.phaseElapsedMs = this.phaseMs();
    this.phaseRunStartedAt = undefined;
    this.speechElapsedMs = this.speechMs();
    this.speechRunStartedAt = undefined;
  }

  private runPhaseTime(): void {
    if (this.phaseRunStartedAt === undefined) this.phaseRunStartedAt = this.clockNow();
    // The speech phase's clock (where a learner's change is kept) runs to narration.end, with any timing.
    if (this.speechPhase?.beat_id === this.player.snapshot.current_beat_id && this.speechRunStartedAt === undefined) this.speechRunStartedAt = this.clockNow();
  }

  /** The current Beat's speech has begun and not ended (external timing): from its speech phase to `narration.end`. */
  private speechBegun(): boolean {
    const snapshot = this.player.snapshot;
    const beatId = snapshot.current_beat_id;
    return this.options.narrationTiming === "external" && Boolean(beatId) && Boolean(snapshot.current_narration)
      && this.speechPhase?.beat_id === beatId;
  }

  get activePhaseTransition(): PhaseTransition | undefined {
    return this.phaseState.transition ? structuredClone(this.phaseState.transition) : undefined;
  }

  get failure(): PlaybackFailure | undefined {
    return this.failureState ? structuredClone(this.failureState) : undefined;
  }

  /** Stop at the last accepted state. Recovery is explicit (reset/new source). */
  reportFailure(stage: PlaybackFailure["stage"], error: unknown): void {
    if (this.failureState) return;
    const detail = error instanceof Error ? error : new Error(String(error));
    const fields = detail as Error & { code?: unknown; path?: unknown };
    this.failureState = {
      stage,
      code: typeof fields.code === "string" ? fields.code : "OLL_RUNTIME_FAILURE",
      ...(typeof fields.path === "string" ? { path: fields.path } : {}),
      message: detail.message,
      cursor: this.player.cursor,
      eventIndex: this.player.operations[this.player.cursor]?.event_index,
    };
    // Do not freeze by evaluating another animation frame: that can fail again.
    this.discardScheduledDelay();
    this.stopOverrideTimer();
    this.stopPhaseTimer();
    if (this.variableAnimationTimer !== undefined) clearTimeout(this.variableAnimationTimer);
    this.variableAnimationTimer = undefined;
    this.variableAnimationStartedAt = undefined;
    this.discardParameterAnimation();
    this.playing = false;
    this.followAppends = false;
    this.pendingStudentVariableOperations.clear();
    this.pendingStudentScene3dOperations.clear();
    if (this.player.cursor > 0 && this.player.status !== "completed") this.player.pause();
    this.persist();
    this.emit();
  }

  get operations(): PlaybackOperation[] { return this.player.operations; }
  get cursor(): number { return this.player.cursor; }
  /**
   * The playback state hosts draw. While a lesson's `set` plays (decision 0032), its card is shown on its way; the
   * player itself, and every checkpoint, already hold the card where the set ends.
   */
  get projection(): PlaybackProjection {
    const snapshot = this.withMathAnnotationProgress(this.player.snapshot);
    const animation = this.parameterAnimation;
    const node = animation ? snapshot.board?.nodes?.[animation.nodeId] : undefined;
    if (animation && node) {
      node.content = animation.widget
        ? { ...node.content, progress: easedProgress(animation) }
        : componentCardAt(node.content as unknown as ComponentCardState, this.parameterAnimationArgs(animation));
    }
    // A picture drag changes only this copy, never the checkpoint or the state used for grading.
    for (const { nodeId, path, picture } of this.pendingParameterOperations.values()) {
      const target = snapshot.board?.nodes[nodeId];
      if (!target || picture?.preview === undefined) continue;
      const card = target.content as unknown as ComponentCardState;
      const address = parameterAddress(componentDefinition(card.component).signature, card.args, path);
      target.content = componentCardAt(card, withParameter(card.args, address, picture.preview));
    }
    return snapshot;
  }

  /**
   * How far the current operation's mark, link or highlight is drawn (decision 0046), from 0 to 1, or undefined when
   * the current operation draws none (everything already on the board is drawn whole). A pure function of how far
   * the stage clock is into the operation's slot: paused, it stands; after a seek or a reload, it is where the slot
   * stands (the slot's remaining wait is what the clock keeps); with reduced motion (as the host says, or as the page
   * asks when the host does not say) it is 1.
   */
  mathAnnotationProgress(): { action_id: string; progress: number } | undefined {
    const operation = this.currentFrame?.operation;
    const window = operation?.type === "action.apply" ? mathAnnotationWindow(operation.action) : undefined;
    if (!operation?.action || !window) return undefined;
    if (this.demonstrationsAtOnce()) return { action_id: operation.action.action_id, progress: 1 };
    const elapsed = this.slotElapsedBaseMs(operation);
    // The write-in is the board's CSS animation, in real time: at another speed it ends at another point of the slot.
    const start = window.start * (window.start ? this.speed : 1);
    return { action_id: operation.action.action_id, progress: Math.min(1, Math.max(0, (elapsed - start) / window.length)) };
  }

  /** Base milliseconds of the current operation's slot already played: its whole slot less the wait still left. */
  private slotElapsedBaseMs(operation: PlaybackOperation): number {
    if (this.scheduledBaseDelay === undefined) return Number.POSITIVE_INFINITY;
    const slot = this.frameBaseDelay(operation) * this.spreadFor(operation);
    const running = this.timer !== undefined && this.timerStartedAt !== undefined
      ? Math.max(0, this.clockNow() - this.timerStartedAt) * this.scheduledSpeed : 0;
    return Math.max(0, slot - Math.max(0, this.scheduledBaseDelay - running));
  }

  /** The snapshot with the current mark, link or highlight's progress on its node (decision 0046). */
  private withMathAnnotationProgress(snapshot: PlaybackProjection): PlaybackProjection {
    const current = this.mathAnnotationProgress();
    const action = this.currentFrame?.operation.action;
    if (!current || current.progress >= 1 || !snapshot.board || !action) return snapshot;
    const nodes = snapshot.board.nodes;
    const at = (nodeId: string | undefined, change: (node: (typeof nodes)[string]) => (typeof nodes)[string]) => {
      const node = nodeId ? nodes[nodeId] : undefined;
      return node ? { ...snapshot, board: { ...snapshot.board!, nodes: { ...nodes, [nodeId!]: change(node) } } } : snapshot;
    };
    if (action.op === "board.create") return at(action.node?.id, (node) => ({ ...node, continues_progress: current.progress }));
    const holder = action.op === "math.mark" ? action.mark?.target.node_id : action.link?.to.node_id;
    const field = action.op === "math.mark" ? "marks" : "links";
    return at(holder, (node) => ({
      ...node,
      [field]: (node[field] as Array<Record<string, unknown>> | undefined)?.map((item) => item.id === action.action_id ? { ...item, progress: current.progress } : item),
    }));
  }

  /** While a mark, a link or a highlight is being drawn, hosts are told each frame (the clock itself is the slot's). */
  private scheduleMathAnnotationFrames(): void {
    this.stopMathAnnotationFrames();
    const first = this.mathAnnotationProgress();
    if (!this.playing || !first || first.progress >= 1) return;
    const frame = () => {
      this.mathAnnotationFrameTimer = undefined;
      if (!this.playing) return;
      const current = this.mathAnnotationProgress();
      this.emit();
      if (current && current.progress < 1) this.mathAnnotationFrameTimer = setTimeout(frame, 16);
    };
    this.mathAnnotationFrameTimer = setTimeout(frame, 16);
  }

  private stopMathAnnotationFrames(): void {
    if (this.mathAnnotationFrameTimer !== undefined) clearTimeout(this.mathAnnotationFrameTimer);
    this.mathAnnotationFrameTimer = undefined;
  }
  /** The component cards the learner cannot change now: the lesson is playing its change of one, or waits for a prediction on it. */
  get lockedComponentCards(): string[] {
    const animated = this.parameterAnimation && this.playing ? this.parameterAnimation.nodeId : undefined;
    return Object.keys(this.player.snapshot.board?.nodes ?? {}).filter((nodeId) => nodeId === animated || this.predictionOpen(nodeId));
  }
  /**
   * The lesson holds this card's answer back (decision 0049). As the lesson last set it: an answer the learner hid by
   * hand is theirs to show again. A lesson that has ended asks nothing more: its practice, and the learner, have the card.
   */
  private predictionOpen(nodeId: string): boolean {
    if (this.baseStudentTaskWindowOpen) return false;
    // The board already holds the end of a set, even when paused before the last balance step is drawn.
    if (this.parameterAnimation?.nodeId === nodeId && this.parameterAnimation.prediction) return true;
    const node = this.player.snapshot.board?.nodes?.[nodeId];
    if (node?.kind !== "component") return false;
    const card = node.content as unknown as ComponentCardState;
    try { return componentDefinition(card.component).withholds?.(card.lesson_args) !== undefined; } catch { return false; }
  }
  get outline(): PlaybackOutlineStep[] { return this.player.outline; }
  private teachingStepCache?: { count: number; steps: TeachingProjection };
  /**
   * Every delivered Step projected ahead of playback, for a host that lets the board plan whole Steps
   * (`InfiniteBoardView.setTeachingSteps`, decision 0050). The same array until another Step arrives. It is layout
   * input, not lesson state: nothing in it has played, and a host must not show or announce any of it.
   */
  get teachingSteps(): TeachingProjection {
    const cached = this.teachingStepCache;
    if (cached?.count === this.events.length) return cached.steps;
    // Bound the extra walk and snapshot copies before allocating a second player. Never
    // interrupt a live player or retry a failed projection on every frame.
    let steps: TeachingProjection;
    try {
      const previous = cached && Array.isArray(cached.steps) ? cached.steps : [];
      const known = new Map(previous.map((step) => [step.id, step]));
      const operations = this.player.operations;
      steps = operations.length > 4096 || operations.filter((op) => op.action?.op === "board.create").length > 128
        ? "work-limit" : projectTeachingSteps(this.events, {}, known);
    } catch {
      steps = "projection-error";
    }
    this.teachingStepCache = { count: this.events.length, steps };
    return steps;
  }
  get currentOperation(): PlaybackOperation | undefined { return this.currentFrame?.operation; }
  get attentionTargets(): string[] { return [...this.seekAttentionTargets]; }
  /**
   * The composition already declared by the current Beat's focus action.
   * Hosts may use this as a zero-delay camera hint while board content is
   * arriving; it does not apply another OLL action or change playback timing.
   */
  get compositionTargets(): string[] {
    const beatId = this.currentOperation?.beat_id ?? this.player.snapshot.current_beat_id;
    if (!beatId) return [];
    for (const step of this.player.outline) {
      const beat = step.beats.find((candidate) => candidate.id === beatId);
      if (!beat) continue;
      // Cards this Beat writes belong to what the narration is about, even
      // when its declared focus names only the diagram being discussed.
      const created = this.player.operations
        .slice(beat.start_cursor, Math.min(beat.end_cursor, this.player.cursor) + 1)
        .flatMap((operation) => operation.action?.op === "board.create" && operation.action.node?.id
          ? [operation.action.node.id as string] : []);
      return [...new Set([...beat.focus_targets, ...created])];
    }
    return [];
  }
  /**
   * The cards a stage board spotlights now (`spotlightTargets`): a function of the lesson and this playback
   * position, so playing to a point and seeking to it give the same set. Empty when nothing is spotlit.
   */
  get spotlightTargets(): string[] {
    return spotlightTargets({
      board: this.player.snapshot.board,
      operations: this.player.operations,
      outline: this.player.outline,
      cursor: this.player.cursor,
    });
  }
  /**
   * Cards the current Step wrote before the current Beat. The camera keeps
   * them in frame beside the Beat's own targets while both stay readable, so
   * a formula written a moment ago does not drop off screen when the next
   * Beat of the same Step points back at the diagram.
   */
  get stepContextTargets(): string[] {
    const beatId = this.currentOperation?.beat_id ?? this.player.snapshot.current_beat_id;
    if (!beatId) return [];
    for (const step of this.player.outline) {
      const beat = step.beats.find((candidate) => candidate.id === beatId);
      if (!beat) continue;
      return [...new Set(this.player.operations
        .slice(step.start_cursor, beat.start_cursor)
        .flatMap((operation) => operation.action?.op === "board.create" && operation.action.node?.id
          ? [operation.action.node.id as string] : []))];
    }
    return [];
  }
  get studentOperations(): StudentOperation[] { return structuredClone(this.studentOperationLog.operations); }
  /**
   * Each scene shows its authored camera, then the latest lesson view intent
   * played so far, then any later turn by the learner. A learner turn recorded
   * before that intent played gives way to it; older records without a
   * playback position count as after it.
   */
  get scene3dViews(): Record<string, StudentScene3dViewState> {
    const views: Record<string, StudentScene3dViewState> = {};
    const intentPlayedAt = new Map<string, number>();
    for (let index = 0; index < this.player.cursor; index += 1) {
      const action = this.player.operations[index]?.action;
      if (action?.op === "scene3d.view" && action.target?.node_id) intentPlayedAt.set(action.target.node_id, index);
    }
    for (const node of Object.values(this.player.snapshot.board?.nodes ?? {})) {
      if (node.kind !== "scene3d") continue;
      const camera = structuredClone(node.content.camera) as StudentScene3dViewState;
      views[node.id] = node.view_intent ? scene3dViewForIntent(node.content, node.view_intent, camera) : camera;
    }
    for (const operation of this.studentOperationLog.operations) {
      if (operation.kind !== "scene3d_view") continue;
      const playedAt = intentPlayedAt.get(operation.target.node_id);
      if (playedAt !== undefined && operation.playback_cursor !== undefined && operation.playback_cursor <= playedAt) continue;
      views[operation.target.node_id] = structuredClone(operation.after);
    }
    return views;
  }
  get studentTasks(): StudentTaskSnapshot[] {
    return taskSnapshots(
      this.studentTaskDefinitions,
      this.studentTaskProgressLog,
      this.studentTaskWindowOpen,
      (task) => this.studentTaskPracticeLaid(task),
    );
  }
  /**
   * Thinking questions of this lesson. They become available with the
   * after-lesson window; the host shows each as its own card beside its
   * anchor, with the answer collapsed (a question with no reference answer has none to show).
   */
  get reflections(): ReflectionSnapshot[] {
    return (this.events[0]?.lesson?.reflections ?? []).map((reflection) => ({
      id: reflection.as,
      prompt: reflection.prompt,
      ...(reflection.answer === undefined ? {} : { answer: reflection.answer }),
      anchor: reflection.anchor,
      available: this.studentTaskWindowOpen,
    }));
  }
  get isDeliverySettled(): boolean { return this.studentTaskWindowOpen; }
  get isPlaying(): boolean { return this.playing; }
  get activeVariableAnimation(): PlaybackVariableAnimation | undefined { return this.variableAnimation ? structuredClone(this.variableAnimation) : undefined; }
  get status(): PlaybackProjection["status"] { return this.player.status === "playing" && !this.playing ? "paused" : this.player.status; }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    this.activatePractice();
    if (this.phaseState.transition?.kind === "practice" && !this.failureState) this.schedulePhaseTransition();
    return () => this.listeners.delete(listener);
  }
  /**
   * Tell an incremental Runtime that every event currently promised by the
   * host has arrived. The classroom may remain open for a future turn, but
   * after-lesson tasks for the current delivery can now be attempted.
   */
  setDeliverySettled(settled: boolean): void {
    if (!this.options.incremental || this.deliverySettled === settled) return;
    this.deliverySettled = settled;
    this.activatePractice();
    this.emit();
  }
  setSpeed(speed: number): void {
    if (this.failureState) return;
    const nextSpeed = normalizedSpeed(speed);
    if (nextSpeed === this.speed) return;
    this.freezeScheduledDelay();
    this.freezeVariableAnimation();
    this.freezeParameterAnimation();
    this.freezePhaseTransition();
    this.speed = nextSpeed;
    // Held for a clip that has not started again: nothing plays on until it does (`startNarration`).
    if (this.playing && this.awaitingSpeechStart()) return;
    if (this.phaseState.transition && !this.failureState) this.schedulePhaseTransition();
    if (this.playing && this.variableAnimation) this.scheduleVariableAnimation();
    if (this.playing && this.parameterAnimation) this.scheduleParameterAnimation();
    if (this.playing && this.scheduledBaseDelay !== undefined) {
      this.schedulePendingDelay();
    }
  }

  play(): void {
    if (this.failureState) return;
    if (this.phaseState.transition?.kind === "practice") {
      this.schedulePhaseTransition();
      return;
    }
    if (this.failureState || this.player.status === "completed" || this.playing) return;
    this.followAppends = true;
    if (this.player.status === "waiting") {
      this.emit();
      return;
    }
    if (this.player.status === "paused") this.player.resume();
    this.playing = true;
    this.emit();
    // Part way through a speech phase whose voice is to start again (external timing): everything waits, held where
    // it stands, until the clip says where it started (`startNarration`), so the actions keep to the voice.
    if (this.awaitingSpeechStart()) return;
    this.resumeScheduling();
  }

  /** Paused or restored part way through a speech phase whose clip has not started again yet. */
  private awaitingSpeechStart(): boolean {
    const beatId = this.player.snapshot.current_beat_id;
    return this.speechBegun() && this.startedExternalNarrationBeatId !== beatId && this.completedExternalNarrationBeatId !== beatId;
  }

  private resumeScheduling(): void {
    if (!this.playing || this.failureState) return;
    this.runPhaseTime();
    this.armOverrideTimer();
    if (this.phaseState.transition) {
      this.schedulePhaseTransition();
      return;
    }
    if (this.variableAnimation) {
      this.scheduleVariableAnimation();
      return;
    }
    if (this.parameterAnimation) {
      this.scheduleParameterAnimation();
      return;
    }
    if (this.scheduledBaseDelay !== undefined) this.schedulePendingDelay();
    else this.tick();
  }

  pause(): void {
    if (this.failureState) return;
    this.freezePhaseTransition();
    this.freezeScheduledDelay();
    this.freezeVariableAnimation();
    this.freezeParameterAnimation();
    const wasPlaying = this.playing;
    this.freezePhaseTime();
    this.stopOverrideTimer();
    // The voice stops with the stage: part way through a speech phase, it starts again where the stage stands.
    // Until `narration.end`: after the phase's last action the clip may still be speaking. Before the phase (its
    // clip started within the lead-in), the clip starts again from its start: the phase waits for it again.
    const beatId = this.player.snapshot.current_beat_id;
    if (wasPlaying && this.options.narrationTiming === "external" && this.player.snapshot.current_narration
      && this.completedExternalNarrationBeatId !== beatId) {
      if (this.speechBegun()) this.speechOffsetMs = this.speechElapsedMs;
      this.startedExternalNarrationBeatId = undefined;
    }
    // A new playback request: a clip's start or end from before the pause (a late decode) is refused.
    if (wasPlaying) this.seekGenerationValue += 1;
    this.mediaClock = undefined;
    this.playing = false;
    this.followAppends = false;
    if (this.player.cursor > 0 && this.player.status !== "completed") this.player.pause();
    this.persist();
    this.emit();
  }

  advance(): PlaybackFrame | undefined {
    if (this.failureState) return undefined;
    try {
      const completedPhase = Boolean(this.phaseState.transition);
      if (this.phaseState.transition) this.completePhaseTransition();
      if (this.player.status === "completed") {
        if (completedPhase) {
          this.persist();
          this.emit();
        }
        return undefined;
      }
      if (this.variableAnimation) this.completeVariableAnimation();
      if (this.parameterAnimation) this.discardParameterAnimation();
      // A learner's change made before the next operation is on the board before it is applied, its moment come or
      // not (a faster replay, a step, a seek past it): the next operation then starts from it, as it did.
      this.flushLearnerOverrides();
      if (this.player.status === "paused") this.player.resume();
      const nextOperation = this.player.operations[this.player.cursor];
      // A lesson's set of a component card: the card before it, so the change can be shown from where it starts.
      const setAction = nextOperation?.action?.op === SET_ACTION_OP ? nextOperation.action : undefined;
      const cardBefore = setAction?.target?.node_id
        ? this.player.snapshot.board?.nodes?.[setAction.target.node_id]?.content as unknown as ComponentCardState | undefined
        : undefined;
      const phase = nextOperation?.action?.transition;
      const phaseFrom = phase ? Object.fromEntries(Object.keys(phase.values).map(alias =>
        [alias, this.player.snapshot.board?.variables?.[alias]?.value as number])) : undefined;
      const animation = nextOperation?.action?.op === "lesson.variable.animate"
        ? nextOperation.action.animation
        : undefined;
      const from = animation
        ? this.player.snapshot.board?.variables?.[animation.variable]?.value
        : undefined;
      const frame = this.player.advance() ?? undefined;
      this.seekAttentionTargets = [];
      this.currentFrame = frame;
      if (frame?.operation.type === "narration.begin" && frame.operation.narration) {
        this.startedExternalNarrationBeatId = undefined;
        this.completedExternalNarrationBeatId = undefined;
        this.narrationRemainingBaseMs = this.options.narrationTiming === "external"
          ? undefined
          : narrationDuration(
              frame.operation.narration.text,
              frame.operation.narration.delivery,
            );
      } else if (frame?.operation.type === "narration.end") {
        this.narrationRemainingBaseMs = undefined;
        this.startedExternalNarrationBeatId = undefined;
        this.completedExternalNarrationBeatId = undefined;
      }
      if (
        frame?.operation.type === "action.apply"
        && frame.operation.action?.animation
        && from !== undefined
        && from !== frame.operation.action.animation.to
        && !this.options.reducedMotion
      ) {
        const declaration = frame.operation.action.animation;
        this.player.setVariable(declaration.variable, from);
        this.variableAnimation = {
          action_id: frame.operation.action.action_id,
          variable: declaration.variable,
          from,
          to: declaration.to,
          progress: 0,
          easing: declaration.easing,
          duration_intent: declaration.duration_intent,
        };
        // A card's demonstration with reduced motion (the page's, when the host does not say) changes at once.
        if (this.cardDemonstrationValues(this.variableAnimation) && this.demonstrationsAtOnce()) {
          this.player.setVariable(declaration.variable, declaration.to);
          this.variableAnimation = undefined;
        }
      }
      if (frame?.operation.type === "action.apply" && setAction && cardBefore) this.beginParameterAnimation(setAction, cardBefore);
      if (phase && frame) {
        const key = `playback:${this.phaseState.epoch}:${frame.operation.action!.action_id}`;
        this.beginPhaseTransition(key, "replay", phase.values, phaseFrom);
      }
      if (frame) this.stageAfterOperation(frame.operation);
      this.activatePractice();
      if (this.quiet) return frame;
      this.applyingInPlay = this.playing;
      try { this.persist(); } finally { this.applyingInPlay = false; }
      this.emit();
      return frame;
    } catch (error) {
      this.reportFailure("playback", error);
      return undefined;
    }
  }

  step(): PlaybackFrame | undefined {
    this.pause();
    this.discardScheduledDelay();
    const frame = this.advance();
    this.pause();
    return frame;
  }

  advanceBeat(): void {
    this.pause();
    this.discardScheduledDelay();
    let frame: PlaybackFrame | undefined;
    do { frame = this.advance(); } while (frame && frame.operation.type !== "beat.end" && this.player.status !== "completed");
    if (this.player.status !== "completed" && this.player.status !== "waiting") this.pause();
  }

  /**
   * Release the externally timed start boundary for during-speech actions.
   * Stale starts are ignored so a late audio decode from an interrupted Beat
   * cannot release the current Beat.
   */
  startNarration(beatId: string, epoch = this.phaseState.epoch, start: NarrationStart = {}): void {
    if (epoch !== this.phaseState.epoch || this.phaseState.transition || this.failureState) return;
    if (start.generation !== undefined && start.generation !== this.seekGenerationValue) return;
    if (this.options.narrationTiming !== "external") return;
    if (
      !this.player.snapshot.current_narration ||
      this.player.snapshot.current_beat_id !== beatId
    ) {
      return;
    }
    // The voice starts again part way through its speech phase (after a pause, a restore or `seekStage`): where it
    // started is where the stage goes on. A clip that could not start part way says so, and the phase starts again
    // with it (owner, 2026-12-17); one that did not say (a host that passes no offset) goes on from where the stage is.
    if (this.awaitingSpeechStart()) {
      const offset = start.offsetMs;
      const rewinds = offset !== undefined && offset + 50 < this.speechOffsetMs && this.speechPhase?.beat_id === beatId;
      // Paused, a start that would rewind the board moves nothing: the clip is asked for again when the lesson plays on.
      if (rewinds && !this.playing) return;
      this.startedExternalNarrationBeatId = beatId;
      if (rewinds) {
        try {
          this.restoreSpeechPhase();
          this.fastForwardPhase(offset);
          this.speechElapsedMs = offset;
        } catch (error) {
          this.reportFailure("seek", error);
          return;
        }
        this.persist();
        this.emit();
      }
      this.speechOffsetMs = start.offsetMs ?? this.speechOffsetMs;
      this.resumeScheduling();
      return;
    }
    const nextOperation = this.player.operations[this.player.cursor];
    const wasWaitingForStart =
      (nextOperation?.type === "phase.begin" &&
        nextOperation.phase === "during_speech") ||
      this.player.snapshot.current_phase === "during_speech";
    this.startedExternalNarrationBeatId = beatId;
    // A clip that starts within the lead-in after narration.begin starts the speech phase with it: the phase's time
    // is the clip's from its first sound, not the lead-in's end (review of #186: a 1,000 ms clip read as 830 ms).
    if (this.playing && nextOperation?.type === "phase.begin" && nextOperation.phase === "during_speech"
      && this.currentFrame?.operation.type === "narration.begin" && this.scheduledBaseDelay !== undefined) {
      this.discardScheduledDelay();
      this.tick();
      return;
    }
    if (
      this.playing &&
      this.scheduledBaseDelay === undefined &&
      // A repeated or resumed start while a lesson's animation plays leaves it to finish: a card's demonstration
      // to its steps (owner, 2026-11-27), any other animation to its duration (owner, 2026-12-06), a lesson's set
      // of a card to its end (North Star M2: an advance here would cut it short).
      !this.variableAnimation &&
      !this.parameterAnimation &&
      wasWaitingForStart
    ) {
      this.tick();
    }
  }

  /**
   * Release an externally timed narration boundary. Stale completions are
   * ignored so an interrupted clip from the previous Beat cannot advance the
   * current lesson. Completion also releases the start boundary so disabled
   * or failed audio can fall back to visible narration without deadlocking.
   */
  completeNarration(beatId: string, epoch = this.phaseState.epoch, generation?: number): void {
    if (epoch !== this.phaseState.epoch || this.phaseState.transition || this.failureState) return;
    if (generation !== undefined && generation !== this.seekGenerationValue) return;
    if (this.options.narrationTiming !== "external") return;
    if (
      !this.player.snapshot.current_narration ||
      this.player.snapshot.current_beat_id !== beatId
    ) {
      return;
    }
    // The clip has ended: the stage's time is the time source again (an animation may go on after the voice).
    if (this.mediaClock?.beatId === beatId) { this.clockNow(); this.mediaClock = undefined; }
    // No voice will start (audio off or failed) while the stage waits for it part way: it goes on from where it is.
    if (this.awaitingSpeechStart()) {
      this.startedExternalNarrationBeatId = beatId;
      this.completedExternalNarrationBeatId = beatId;
      this.persist();
      this.resumeScheduling();
      return;
    }
    this.startedExternalNarrationBeatId = beatId;
    this.completedExternalNarrationBeatId = beatId;
    // Saved at once: a reload while a lesson's animation goes on after the voice does not play the clip again.
    this.persist();
    const nextOperation = this.player.operations[this.player.cursor];
    const wasWaitingForStart =
      (nextOperation?.type === "phase.begin" &&
        nextOperation.phase === "during_speech") ||
      this.player.snapshot.current_phase === "during_speech";
    // A lesson's set still on its way finishes first (decision 0032): its end goes on with the lesson, and the
    // completion recorded here lets the narration end then.
    if (
      this.playing &&
      !this.parameterAnimation &&
      this.scheduledBaseDelay === undefined &&
      // A lesson's animation is never cut short by audio that ends first: a card's demonstration plays its last
      // step (owner, 2026-11-27), any other animation its full duration (owner, 2026-12-06); its end goes on to the
      // narration's end.
      !this.variableAnimation &&
      (nextOperation?.type === "narration.end" ||
        wasWaitingForStart)
    ) {
      this.tick();
    }
  }

  seek(cursor: number, attentionTargets: string[] = [], newEpoch = true): void {
    if (this.failureState) return;
    try {
      const projection = this.player.seek(cursor);
      this.stopPhaseTimer();
      this.phaseState.transition = undefined;
      if (newEpoch) {
        this.phaseState.epoch += 1;
        // A card task's practice pile is laid again when the lesson ends again (review of #87): after a
        // replay the board holds the lesson's pile, which the narration has already answered.
        // A component target's card opens again as the author's check saw it (decision 0032 amendment 3).
        const cardPractice = this.studentTaskDefinitions.filter((task) => task.completion.kind === "card_fact" || task.completion.kind === "component_target" || task.completion.kind === "component_answer" || this.tradesOnCard(task)).map((task) => `practice:${task.as}:`);
        this.phaseState.ready = this.phaseState.ready.filter(key => !key.startsWith("playback:") && !cardPractice.some((prefix) => key.startsWith(prefix)));
      }
      this.freezeScheduledDelay();
      this.discardScheduledDelay();
      this.playing = false;
      this.resetStageClock();
      this.cardSliderSteps.clear();
      this.followAppends = false;
      this.narrationRemainingBaseMs = undefined;
      this.startedExternalNarrationBeatId = undefined;
      this.completedExternalNarrationBeatId = undefined;
      this.discardVariableAnimation();
      this.discardParameterAnimation();
      this.pendingStudentVariableOperations.clear();
      this.pendingParameterOperations.clear();
      this.seekAttentionTargets = [...attentionTargets];
      this.currentFrame = cursor > 0
        ? {
            operation: this.player.operations[cursor - 1]!,
            projection,
          }
        : undefined;
      const narration = projection.current_narration;
      if (narration && this.options.narrationTiming !== "external") {
        this.narrationRemainingBaseMs = narrationDuration(
          narration.text,
          narration.delivery,
        );
      }
      this.activatePractice();
      if (cursor === 0) this.store.remove(this.storageKey);
      else this.persist();
      this.emit();
    } catch (error) {
      this.reportFailure("seek", error);
      return;
    }
  }

  seekToStep(
    stepId: string,
    boundary: "start" | "end" = "end",
  ): void {
    const step = this.outline.find((item) => item.id === stepId);
    if (!step) throw new RangeError(`Unknown lesson step '${stepId}'`);
    this.seek(
      boundary === "start" ? step.start_cursor : step.end_cursor,
      step.focus_targets,
      boundary === "start",
    );
  }

  seekToBeat(
    beatId: string,
    boundary: "start" | "end" = "end",
  ): void {
    const beat = this.outline
      .flatMap((step) => step.beats)
      .find((item) => item.id === beatId);
    if (!beat) throw new RangeError(`Unknown lesson beat '${beatId}'`);
    this.seek(
      boundary === "start" ? beat.start_cursor : beat.end_cursor,
      beat.focus_targets,
      boundary === "start",
    );
  }

  appendEvents(events: CanonicalEvent[]): PlaybackAppendResult {
    if (this.failureState) throw new Error(this.failureState.message);
    try {
      if (this.studentTaskDefinitions.length) {
        assertNoWidgetPractice(events, this.studentTaskDefinitions);
      }
      const result = this.player.appendEvents(events);
      if (result.accepted > 0) {
        this.events.splice(0, this.events.length, ...this.player.canonicalEvents);
        this.persist();
        this.emit();
        if (this.followAppends && !this.playing && this.player.status !== "completed") {
          if (this.player.status === "paused") this.player.resume();
          this.playing = true;
          this.emit();
          this.tick();
        }
      }
      return result;
    } catch (error) {
      this.reportFailure("append", error);
      throw error;
    }
  }

  reset(): void {
    this.pause();
    this.stopPhaseTimer();
    this.phaseState = { epoch: this.phaseState.epoch + 1, practiceEpochs: {}, ready: [] };
    this.discardScheduledDelay();
    this.narrationRemainingBaseMs = undefined;
    this.startedExternalNarrationBeatId = undefined;
    this.completedExternalNarrationBeatId = undefined;
    this.seekAttentionTargets = [];
    this.discardVariableAnimation();
    this.discardParameterAnimation();
    this.pendingStudentVariableOperations.clear();
    this.pendingParameterOperations.clear();
    this.cardSliderSteps.clear();
    this.store.remove(this.storageKey);
    this.player = new HeadlessLessonPlayer(this.events, { allowIncomplete: this.options.incremental });
    this.resetStageClock();
    this.currentFrame = undefined;
    this.failureState = undefined;
    this.emit();
  }

  /** A seek or a reset: a new playback request, every phase's time from zero. */
  private resetStageClock(): void {
    this.firstParameterSequence = this.nextStudentOperationSequence;
    this.seekGenerationValue += 1;
    this.stopOverrideTimer();
    this.laidOverrides.clear();
    this.phaseElapsedMs = 0;
    this.phaseRunStartedAt = undefined;
    this.mediaClock = undefined;
    this.speechPhase = undefined;
    this.speechOffsetMs = 0;
    this.speechSpread = 1;
    this.speechElapsedMs = 0;
    this.speechRunStartedAt = undefined;
  }

  /**
   * The stage clock after an operation: a phase's time starts at its beginning; a speech phase's start is kept, so it
   * can be shown again from there; a learner's change whose moment has come is laid again.
   */
  private stageAfterOperation(operation: PlaybackOperation): void {
    if (operation.type === "phase.begin" || operation.type === "phase.end") {
      this.phaseElapsedMs = 0;
      this.phaseRunStartedAt = this.playing && !this.quiet ? this.clockNow() : undefined;
    }
    if (operation.type === "phase.begin" && operation.phase === "during_speech" && operation.beat_id) {
      const replaying = this.speechPhase?.beat_id === operation.beat_id && this.speechPhase.cursor === this.player.cursor;
      if (!replaying) {
        this.speechPhase = this.captureSpeechPhase(operation.beat_id, this.player);
        this.laidOverrides.clear();
        this.speechOffsetMs = 0;
        this.speechElapsedMs = 0;
        this.speechRunStartedAt = this.playing && !this.quiet ? this.clockNow() : undefined;
      }
    }
    if (operation.type === "beat.end" || operation.type === "narration.end") {
      this.speechPhase = undefined;
      this.laidOverrides.clear();
      this.speechOffsetMs = 0;
      this.speechSpread = 1;
      this.speechElapsedMs = 0;
      this.speechRunStartedAt = undefined;
      this.mediaClock = undefined;
    }
    this.layLearnerOverrides();
    this.armOverrideTimer();
  }

  /** The speech phase's time the stage stands at: a fast-forward's, or the clock's. */
  private overrideClockMs(): number { return this.layoutMs ?? this.speechMs(); }

  /**
   * A learner's change of the board while a speech phase plays is kept with the point it was made at: the operation
   * it followed and its moment in the phase. Changes of the same thing from an earlier showing of the phase, still
   * ahead of the stage, give way to it.
   */
  private recordLearnerOverride(override: PhaseInput): void {
    const phase = this.speechPhase;
    if (!phase || phase.beat_id !== this.player.snapshot.current_beat_id || this.quiet) return;
    const cursor = this.player.cursor;
    const at = this.overrideClockMs();
    phase.overrides = phase.overrides.flatMap((earlier) => {
      if (this.laidOverrides.has(earlier)) return [earlier];
      if (override.kind === "parameter") {
        return earlier.kind === "parameter" && earlier.nodeId === override.nodeId && earlier.path === override.path ? [] : [earlier];
      }
      if (earlier.kind !== "variables") return [earlier];
      const values = Object.fromEntries(Object.entries(earlier.values).filter(([alias]) => !(alias in override.values)));
      return Object.keys(values).length ? [{ ...earlier, values }] : [];
    });
    // After the changes already on the board, before those still ahead.
    let index = 0;
    while (index < phase.overrides.length && this.laidOverrides.has(phase.overrides[index]!)) index += 1;
    const last = phase.overrides[index - 1];
    // A drag's many values at one point are one change: its last value, at its last moment.
    if (last?.cursor === cursor && last.kind === "variables" && override.kind === "variables") {
      last.values = { ...last.values, ...override.values };
      last.phase_ms = at;
      return;
    }
    if (last?.cursor === cursor && last.kind === "parameter" && override.kind === "parameter"
      && last.nodeId === override.nodeId && last.path === override.path) {
      last.value = override.value;
      last.phase_ms = at;
      return;
    }
    const entry = { ...override, cursor, phase_ms: at } as LearnerOverride;
    phase.overrides.splice(index, 0, entry);
    this.laidOverrides.add(entry);
  }

  /**
   * Lays the learner's changes whose moment has come: made after an earlier operation of the phase, or after this one
   * by the phase's time now. A touch on a lesson's animation shows it done there (`ended`: the time of the first such).
   */
  private layLearnerOverrides(): { laid: boolean; ended?: number } {
    const phase = this.speechPhase;
    if (!phase || this.player.snapshot.current_beat_id !== phase.beat_id) return { laid: false };
    const cursor = this.player.cursor;
    const at = this.overrideClockMs();
    let laid = false;
    let ended: number | undefined;
    for (const override of phase.overrides) {
      if (this.laidOverrides.has(override) || override.cursor > cursor) continue;
      if (override.cursor === cursor && (override.phase_ms ?? 0) > at + 0.5) continue;
      try {
        if (override.kind === "variables") this.player.setVariables(override.values);
        else this.player.setParameter(override.nodeId, override.path, override.value);
      } catch (error) {
        // A new edit after rewind can invalidate a previously valid change. Leave any animation running.
        if (!(error instanceof OllError)) throw error;
        phase.overrides = phase.overrides.filter(entry => entry !== override);
        continue;
      }
      this.laidOverrides.add(override);
      laid = true;
      if (override.kind === "variables") {
        if (!this.variableAnimation || !(this.variableAnimation.variable in override.values)) continue;
        this.discardVariableAnimation();
      } else {
        if (this.parameterAnimation?.nodeId !== override.nodeId) continue;
        this.discardParameterAnimation();
      }
      ended ??= Math.max(0, override.phase_ms ?? 0);
    }
    return { laid, ...(ended !== undefined ? { ended } : {}) };
  }

  /** Lays every learner's change made at or before the current operation, whatever its moment. */
  private flushLearnerOverrides(): void {
    const layout = this.layoutMs;
    this.layoutMs = Number.POSITIVE_INFINITY;
    try { this.layLearnerOverrides(); } finally { this.layoutMs = layout; }
  }

  /** In live play, the next of the learner's changes still ahead at this operation is laid at its moment. */
  private armOverrideTimer(): void {
    this.stopOverrideTimer();
    const phase = this.speechPhase;
    if (!this.playing || this.quiet || this.failureState || !phase || phase.beat_id !== this.player.snapshot.current_beat_id
      || this.awaitingSpeechStart()) return;
    const cursor = this.player.cursor;
    const next = phase.overrides.find((override) => !this.laidOverrides.has(override) && override.cursor === cursor);
    if (!next) return;
    this.overrideTimer = setTimeout(() => {
      this.overrideTimer = undefined;
      if (!this.playing || this.quiet || this.failureState) return;
      let result: ReturnType<BrowserLessonSession["layLearnerOverrides"]>;
      try { result = this.layLearnerOverrides(); } catch (error) { this.reportFailure("input", error); return; }
      if (result.laid) {
        this.persist();
        this.emit();
      }
      // As a touch on a paused animation ends it, the lesson goes on from the touch.
      if (result.ended !== undefined && !this.variableAnimation && !this.parameterAnimation && !this.phaseState.transition
        && this.scheduledBaseDelay === undefined) {
        this.tick();
        return;
      }
      this.armOverrideTimer();
    }, Math.max(16, (next.phase_ms ?? 0) - this.speechMs()));
  }

  private stopOverrideTimer(): void {
    if (this.overrideTimer !== undefined) clearTimeout(this.overrideTimer);
    this.overrideTimer = undefined;
  }

  /** How long an operation holds the stage before the next one, at the current speed (what `tick` waits). */
  private operationSlotMs(operation: PlaybackOperation): number {
    if (this.phaseState.transition) return variableAnimationDuration("brief", this.speed);
    if (this.variableAnimation) return this.variableAnimationLength(this.variableAnimation) + 180 / this.speed;
    if (this.parameterAnimation) return this.parameterAnimationLength() + 180 / this.speed;
    return Math.max(18, this.frameBaseDelay(operation) * this.spreadFor(operation) / this.speed);
  }

  /**
   * Ordinary actions of a speech phase are spread over its clip when the clip is longer than they are (owner,
   * 2026-12-17). A card's demonstration keeps its slots and an animation its length: neither is shortened, and they
   * may go on after the voice has ended.
   */
  private spreadFor(operation: PlaybackOperation): number {
    if (this.speechSpread === 1 || this.player.snapshot.current_phase !== "during_speech") return 1;
    if (operation.type !== "action.apply" || operation.action?.op === "card.tap" || operation.action?.animation
      || operation.action?.op === SET_ACTION_OP || operation.action?.transition) return 1;
    return this.speechSpread;
  }

  /** The spread of the current Beat's speech phase over a clip of this length (1 when nothing would be stretched). */
  private speechSpreadFor(clipMs: number): number {
    const { current_beat_id: beatId, board } = this.player.snapshot;
    if (!beatId || !Number.isFinite(clipMs) || clipMs <= 0) return 1;
    const operations = this.player.operations;
    const begin = operations.findIndex((operation) => operation.beat_id === beatId && operation.type === "phase.begin" && operation.phase === "during_speech");
    if (begin < 0) return 1;
    let ordinary = 0;
    const plain = (operation: PlaybackOperation) => Math.max(18, operationBaseDelay(operation) / this.speed);
    let fixed = plain(operations[begin]!);
    // A widget may be created and then set within this same phase.
    const widgets = new Set<string>();
    // The variables as the phase's animations leave them, for the next animation's start.
    const moved: Record<string, number> = {};
    for (let index = begin + 1; index < operations.length; index += 1) {
      const operation = operations[index]!;
      if (operation.type === "phase.end" || operation.beat_id !== beatId) break;
      const action = operation.action;
      if (action?.node?.kind === SANDBOX_WIDGET_KIND) widgets.add(action.node.id);
      if (action?.animation) {
        const declaration = action.animation;
        const from = moved[declaration.variable] ?? board?.variables?.[declaration.variable]?.value;
        moved[declaration.variable] = declaration.to;
        if (typeof from !== "number" || from === declaration.to || this.options.reducedMotion) { fixed += plain(operation); continue; }
        // A card's demonstration takes a step's slot for each of its steps (or none with reduced motion).
        const steps = this.demonstrationSteps({ action_id: action.action_id, variable: declaration.variable, from, to: declaration.to,
          progress: 0, easing: declaration.easing, duration_intent: declaration.duration_intent });
        if (steps && this.demonstrationsAtOnce()) fixed += plain(operation);
        else fixed += (steps ? Math.max(32, steps.length * DEMONSTRATION_SLOT_MS / this.speed) : variableAnimationDuration(declaration.duration_intent, this.speed)) + 180 / this.speed;
      } else if (action?.op === SET_ACTION_OP) {
        const id = action.target!.node_id!;
        const widget = board?.nodes[id]?.kind === SANDBOX_WIDGET_KIND || widgets.has(id);
        fixed += this.setAtOnce(widget) ? plain(operation)
          : variableAnimationDuration(action.parameter?.duration_intent ?? "normal", this.speed) + 180 / this.speed;
      } else if (action?.transition) fixed += variableAnimationDuration("brief", this.speed);
      else if (action?.op === "card.tap" && !this.demonstrationsAtOnce()) fixed += DEMONSTRATION_SLOT_MS / this.speed;
      else if (operation.type === "action.apply") ordinary += Math.max(18, operationBaseDelay(operation) / this.speed);
      else fixed += Math.max(18, operationBaseDelay(operation) / this.speed);
    }
    if (ordinary <= 0) return 1;
    return Math.max(1, (clipMs - fixed) / ordinary);
  }

  private captureSpeechPhase(beatId: string, player: HeadlessLessonPlayer): SpeechPhase {
    const projection = player.snapshot;
    return { beat_id: beatId, cursor: player.cursor, projection, inputs: phaseStart(projection.board),
      first_override_sequence: this.nextStudentOperationSequence, overrides: [] };
  }

  /** Replay the reconciled lesson first. A checkpoint can supply values, never board structure or action history. */
  private rebuildSpeechPhase(events: CanonicalEvent[], phase: SavedSpeechPhase, current: PlaybackProjection,
    addedVariables: ReadonlySet<string>): SpeechPhase {
    const start = new HeadlessLessonPlayer(events, { allowIncomplete: this.options.incremental });
    const canonical = start.seek(phase.cursor);
    const cached = phase.projection;
    const prior = cached?.cursor === phase.cursor && cached.current_beat_id === phase.beat_id
      && cached.current_phase === "during_speech" && cached.lesson_id === canonical.lesson_id ? cached.board : undefined;
    const snapshot = Array.isArray(phase.inputs) ? undefined : phase.inputs;
    const actions = start.operations.slice(phase.cursor, current.cursor);
    let legacy: ReturnType<typeof legacyPhaseInputs> | undefined;
    const fallback = () => legacy ??= legacyPhaseInputs(phase, this.studentOperationLog.operations, this.firstParameterSequence);

    const values: Record<string, number> = {};
    for (const [alias, variable] of Object.entries(canonical.board?.variables ?? {})) {
      if (addedVariables.has(alias)) continue;
      let value = [snapshot?.variables?.[alias], prior?.variables?.[alias]?.value].find(Number.isFinite);
      if (value === undefined) {
        // Only an untouched variable still has its phase-start value in the main checkpoint.
        const changed = actions.some(({ action }) => action?.animation?.variable === alias
          || action?.transition?.values[alias] !== undefined || action?.op === "card.tap")
          || phase.overrides.some(input => input.kind === "variables" && alias in input.values);
        value = changed ? fallback().variables[alias] : current.board?.variables?.[alias]?.value;
      }
      if (value !== undefined && Number.isFinite(value) && value !== variable.value) {
        values[alias] = Math.max(variable.min, Math.min(variable.max, value));
      }
    }
    if (Object.keys(values).length) {
      try { canonical.board = start.setVariables(values); }
      catch { /* Keep canonical values if the combination violates a binding. */ }
    }

    for (const node of Object.values(canonical.board?.nodes ?? {})) {
      if (node.kind !== "component") continue;
      const card = node.content as unknown as ComponentCardState;
      const previous = prior?.nodes?.[node.id];
      const saved = phaseComponent(card, snapshot?.components?.[node.id])
        ?? (previous?.kind === "component" && previous.id === node.id
          ? phaseComponent(card, previous.content as unknown as PhaseComponent) : undefined);
      node.content = saved ?? legacyPhaseComponent(card, node.id, current, actions, phase.overrides, fallback().parameters);
    }
    return { beat_id: phase.beat_id, cursor: phase.cursor, projection: canonical, inputs: phaseStart(canonical.board),
      first_override_sequence: phase.first_override_sequence, overrides: replayableOverrides(canonical, start.operations, phase.overrides) };
  }

  /** The board and session as the current speech phase began, with the learner's changes made at its start. */
  private restoreSpeechPhase(): void {
    const saved = this.speechPhase!;
    // A transition on its way finishes as if it ran its course (its key ready), before the board goes back.
    if (this.phaseState.transition) this.completePhaseTransition();
    // The in-memory projection was captured live or rebuilt on restore. Appends can increase its operation count.
    const projection = { ...saved.projection, total_operations: this.player.operations.length };
    this.player = HeadlessLessonPlayer.fromCheckpoint(this.events, { ...this.player.checkpoint(), cursor: saved.cursor, projection },
      { allowIncomplete: this.options.incremental });
    this.discardScheduledDelay();
    this.discardVariableAnimation();
    this.discardParameterAnimation();
    this.stopPhaseTimer();
    this.phaseState.transition = undefined;
    this.stopOverrideTimer();
    this.cardSliderSteps.clear();
    // A learner's gesture under way ends with the board it was made on: its next update or commit is ignored.
    for (const id of this.pendingStudentVariableOperations.keys()) this.invalidatedStudentOperations.add(id);
    this.pendingStudentVariableOperations.clear();
    this.pendingParameterOperations.clear();
    this.currentFrame = { operation: this.player.operations[saved.cursor - 1]!, projection: this.player.snapshot };
    this.phaseElapsedMs = 0;
    this.phaseRunStartedAt = undefined;
    this.speechElapsedMs = 0;
    this.speechRunStartedAt = undefined;
    this.laidOverrides.clear();
    this.layLearnerOverrides();
  }

  /**
   * Applies the phase's operations whose time has come by `phaseMs`, from its start: the one whose slot holds
   * that time is left part way (an animation at its progress, a wait with what remains of it); one whose slot has
   * run its course is done (its animation at its end). The learner's changes are laid at their moments. No save or
   * host update for each operation; the caller saves once.
   */
  private fastForwardPhase(phaseMs: number): void {
    const target = Math.max(0, phaseMs);
    const begin = this.player.operations[this.player.cursor - 1];
    let time = begin ? this.operationSlotMs(begin) : 0;
    const playing = this.playing;
    this.quiet = true;
    // Nothing is timed while the phase is laid out: its own timers start when it plays on.
    this.playing = false;
    try {
      this.layoutMs = Math.min(time, target);
      this.layLearnerOverrides();
      while (time <= target) {
        const next = this.player.operations[this.player.cursor];
        if (!next || next.type === "phase.end" || next.type === "beat.end") break;
        this.layoutMs = time;
        // The session's own advance: a host's replacement (Learn's topic stop) is for playback, not for a layout.
        const frame = BrowserLessonSession.prototype.advance.call(this);
        if (!frame) break;
        const slot = this.operationSlotMs(frame.operation);
        // A learner's touch on this operation's animation, within its slot, ends it there: the next operation follows.
        this.layoutMs = Math.min(time + slot, target);
        const touched = this.layLearnerOverrides().ended;
        if (touched !== undefined && !this.variableAnimation && !this.parameterAnimation) {
          time = Math.max(time, Math.min(touched, target));
          continue;
        }
        if (time + slot > target) {
          this.holdPartWay(target - time);
          time = target;
          break;
        }
        time += slot;
        this.finishSlot();
      }
      this.layoutMs = target;
      this.layLearnerOverrides();
      // Only the phase's own start can hold more than the time asked for.
      if (time > target && this.scheduledBaseDelay === undefined && !this.variableAnimation && !this.parameterAnimation) {
        this.scheduledBaseDelay = (time - target) * this.speed;
      }
    } finally {
      this.layoutMs = undefined;
      this.quiet = false;
      this.playing = playing;
    }
    this.phaseElapsedMs = target;
    this.phaseRunStartedAt = undefined;
  }

  /** The operation just applied has had its whole slot: an animation or a transition it began is at its end. */
  private finishSlot(): void {
    if (this.phaseState.transition) this.completePhaseTransition();
    if (this.variableAnimation) this.completeVariableAnimation();
    if (this.parameterAnimation) this.discardParameterAnimation();
  }

  /** The operation just applied, `inside` milliseconds into its slot: its animation part way, or what is left to wait. */
  private holdPartWay(inside: number): void {
    const operation = this.currentFrame?.operation;
    if (this.phaseState.transition) {
      const length = variableAnimationDuration("brief", this.speed);
      if (inside < length) this.applyPhaseProgress(inside / length);
      else this.completePhaseTransition();
      return;
    }
    if (this.variableAnimation) {
      const length = this.variableAnimationLength(this.variableAnimation);
      if (inside < length) { this.applyVariableAnimationProgress(inside / length); return; }
      this.completeVariableAnimation();
      this.scheduledBaseDelay = Math.max(0, 180 - (inside - length) * this.speed);
      return;
    }
    if (this.parameterAnimation) {
      const length = this.parameterAnimationLength();
      if (inside < length) { this.parameterAnimation.progress = inside / length; return; }
      this.discardParameterAnimation();
      this.scheduledBaseDelay = Math.max(0, 180 - (inside - length) * this.speed);
      return;
    }
    if (operation) this.scheduledBaseDelay = Math.max(0, (this.operationSlotMs(operation) - inside) * this.speed);
  }

  /**
   * Shows a Beat's phase as it stands `phaseMs` into it (North Star M2). Within the current Beat's speech phase it
   * starts from that phase's start (the learner's changes kept); elsewhere it seeks to the phase's start, as a seek to
   * a Beat does. A new playback request: callbacks of an earlier one are refused from now.
   */
  seekStage(beatId: string, phase: string, phaseMs: number): void {
    if (this.failureState) return;
    if (!Number.isFinite(phaseMs) || phaseMs < 0) throw new RangeError("phaseMs must be a finite, non-negative number");
    try {
      const fromStart = this.speechPhase?.beat_id === beatId && phase === "during_speech";
      if (fromStart) {
        this.restoreSpeechPhase();
        this.seekGenerationValue += 1;
        this.narrationRemainingBaseMs = undefined;
        this.mediaClock = undefined;
      } else {
        const beat = this.outline.flatMap((step) => step.beats).find((item) => item.id === beatId);
        if (!beat) throw new RangeError(`Unknown lesson beat '${beatId}'`);
        const begin = this.player.operations.findIndex((operation, index) => index >= beat.start_cursor && index <= beat.end_cursor
          && operation.type === "phase.begin" && operation.phase === phase);
        if (begin < 0) throw new RangeError(`Beat '${beatId}' has no phase '${phase}'`);
        this.quiet = true;
        try { this.seek(begin + 1, beat.focus_targets, false); } finally { this.quiet = false; }
        if (phase === "during_speech") {
          this.speechPhase = this.captureSpeechPhase(beatId, this.player);
          this.laidOverrides.clear();
        }
      }
      this.playing = false;
      this.startedExternalNarrationBeatId = undefined;
      this.completedExternalNarrationBeatId = undefined;
      this.fastForwardPhase(phaseMs);
      this.speechOffsetMs = phase === "during_speech" ? phaseMs : 0;
      this.speechElapsedMs = this.speechOffsetMs;
      this.speechRunStartedAt = undefined;
      this.followAppends = false;
      if (this.player.status !== "completed" && this.player.cursor > 0) this.player.pause();
      this.persist();
      this.emit();
    } catch (error) {
      this.reportFailure("seek", error);
    }
  }

  private tick(): void {
    if (!this.playing || this.failureState) return;
    const nextOperation = this.player.operations[this.player.cursor];
    if (
      this.options.narrationTiming === "external" &&
      this.player.snapshot.current_narration &&
      ((nextOperation?.type === "phase.begin" &&
        nextOperation.phase === "during_speech") ||
        this.player.snapshot.current_phase === "during_speech")
    ) {
      if (this.startedExternalNarrationBeatId !== nextOperation.beat_id) return;
    }
    if (
      nextOperation?.type === "narration.end" &&
      this.options.narrationTiming === "external"
    ) {
      if (this.completedExternalNarrationBeatId !== nextOperation.beat_id) return;
      this.startedExternalNarrationBeatId = undefined;
      this.completedExternalNarrationBeatId = undefined;
    }
    if (
      nextOperation?.type === "narration.end" &&
      this.options.narrationTiming !== "external" &&
      this.narrationRemainingBaseMs !== undefined &&
      this.narrationRemainingBaseMs > 0
    ) {
      this.scheduleBaseDelay(this.narrationRemainingBaseMs);
      return;
    }
    const frame = this.advance();
    if (!frame || this.player.status === "completed") {
      this.playing = false;
      if (this.player.status === "completed") this.followAppends = false;
      this.emit();
      return;
    }
    if (this.phaseState.transition) {
      this.schedulePhaseTransition();
      return;
    }
    if (this.variableAnimation) {
      this.scheduleVariableAnimation();
      return;
    }
    if (this.parameterAnimation) {
      this.scheduleParameterAnimation();
      return;
    }
    this.scheduleBaseDelay(this.frameBaseDelay(frame.operation) * this.spreadFor(frame.operation));
  }

  /**
   * A lesson's tap on a tap card (the mat, the chart) is one demonstration step: it takes a step's slot, its
   * animation and a hold, before the lesson goes on (owner, 2026-11-27). With reduced motion it changes at once
   * and the lesson does not wait for it.
   */
  private frameBaseDelay(operation: PlaybackOperation): number {
    if (!this.demonstrationsAtOnce() && operation.type === "action.apply" && operation.action?.op === "card.tap") return DEMONSTRATION_SLOT_MS;
    return operationBaseDelay(operation);
  }

  /**
   * A card's demonstration changes at once, with no steps to wait for: with reduced motion, as the host says, or
   * as the page asks when the host does not say (the card views follow the page's setting too).
   */
  private demonstrationsAtOnce(): boolean {
    if (this.options.reducedMotion !== undefined) return this.options.reducedMotion;
    try { return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
  }

  /**
   * The values a tap card's demonstration passes through, one per card action (`CardDemonstration.stepValues`),
   * when this animation moves the demonstration field of a card on the board (owner, 2026-11-27: a demonstration
   * plays one action at a time, a step's slot each, and the lesson goes on after the last). Undefined for any other
   * animation, which eases as its duration intent says. Computed from the board and the animation's own `from`, so
   * a restored checkpoint gets the same steps.
   */
  private cardDemonstrationValues(animation: PlaybackVariableAnimation): number[] | undefined {
    if (this.demonstrationValues?.action_id === animation.action_id && this.demonstrationValues.from === animation.from) return this.demonstrationValues.values;
    const values = this.demonstrationSteps(animation);
    this.demonstrationValues = { action_id: animation.action_id, from: animation.from, values };
    return values;
  }

  /** A card demonstration's steps for this animation, on the board as it stands (not remembered). */
  private demonstrationSteps(animation: PlaybackVariableAnimation): number[] | undefined {
    let values: number[] | undefined;
    const board = this.player.snapshot.board;
    for (const node of Object.values(board?.nodes ?? {})) {
      const card = tapCardKind(node.kind);
      const demonstration = card?.demonstration;
      if (!card || !demonstration) continue;
      const bindings = (node.content?.bindings ?? []) as Array<{ target: string; expression: string }>;
      if (!bindings.some((binding) => binding.target === demonstration.field && binding.expression.trim() === animation.variable)) continue;
      const bound = new Map(bindings.map((binding) => [binding.target, binding.expression.trim()]));
      try {
        const content = card.contentAt(node.content, (target) => (target === demonstration.field ? animation.from : board?.variables?.[bound.get(target) ?? ""]?.value));
        const steps = demonstration.stepValues(content, animation.from, animation.to);
        if (steps.length) values = steps;
      } catch { /* a card the program cannot read: the animation eases as any other */ }
      break;
    }
    return values;
  }

  /** How long an animation takes at the current speed: a card demonstration's steps, or its duration intent. */
  private variableAnimationLength(animation: PlaybackVariableAnimation): number {
    const steps = this.cardDemonstrationValues(animation);
    return steps ? Math.max(32, steps.length * DEMONSTRATION_SLOT_MS / this.speed) : variableAnimationDuration(animation.duration_intent, this.speed);
  }

  setVariable(alias: string, value: number): void {
    // A slider on a card's count trades, and only while a task allows it (decision 0023 amendment 4).
    if (this.isCardSlider(alias)) {
      const card = cardSliderTarget(this.player.snapshot.board, alias);
      if (card && this.cardSliderLive(alias)) this.moveCardSlider(card, value, "unknown");
      else this.emit();
      return;
    }
    this.applyManualVariable(alias, value);
  }

  /** Whether this variable's slider trades on a card the lesson writes (amendment 4), drawn yet or not. */
  private isCardSlider(alias: string): boolean {
    if (this.cardSliderCache?.events !== this.events.length) this.cardSliderCache = { events: this.events.length, aliases: cardSliderAliases(this.events) };
    return this.cardSliderCache.aliases.has(alias);
  }

  /**
   * Whether the learner may move this variable's slider now. A slider on a card's count (decision 0023
   * amendment 4) is live only while the open task allows it, so it never changes the pile a lesson's own
   * tap meets; any other slider is live as before.
   */
  studentVariableLive(alias: string): boolean {
    return !this.isCardSlider(alias) || this.cardSliderLive(alias);
  }

  /**
   * The taps a card's slider made since this was last asked, each with the mat it leaves, and forgets them:
   * the board animates each trade from them, one after another (decision 0023 amendment 4).
   */
  takeStudentCardSteps(nodeId: string): BaseTenStep[] {
    const steps = this.cardSliderSteps.get(nodeId) ?? [];
    this.cardSliderSteps.delete(nodeId);
    return structuredClone(steps);
  }

  /**
   * Start one learner gesture. Reusing an already committed operationId is a
   * no-op so a host retry cannot duplicate the student's history.
   */
  beginStudentVariableOperation(
    alias: string,
    context: StudentVariableOperationContext,
  ): string {
    if (this.failureState) throw new Error(this.failureState.message);
    if (this.phaseState.transition) return "";
    const variable = this.player.snapshot.board?.variables?.[alias];
    if (!variable) throw new Error(`Unknown lesson variable '${alias}'`);
    if (!Number.isFinite(variable.value)) throw new Error(`Lesson variable '${alias}' has no finite value`);
    if (!STUDENT_VARIABLE_CONTROLS.has(context.control)) {
      throw new Error(`Unsupported student variable control '${String(context.control)}'`);
    }
    if (!["mouse", "touch", "pen", "keyboard", "unknown"].includes(context.input)) {
      throw new Error(`Unsupported student input method '${String(context.input)}'`);
    }
    // A card's count moves only by its slider while a task allows it. A host's reset of one count is refused
    // (review of Learn #233: it drew a pile the card's rules never made); a task's retry lays its whole pile.
    const card = !this.isCardSlider(alias) ? undefined : cardSliderTarget(this.player.snapshot.board, alias);
    if (this.isCardSlider(alias) && (!card || context.control !== "slider" || !this.cardSliderLive(alias))) {
      this.emit();
      return "";
    }
    const requestedId = context.operationId?.trim();
    if (context.operationId !== undefined && (!requestedId || requestedId.length > 256)) {
      throw new Error("Student operationId must be between 1 and 256 characters");
    }
    const id = requestedId
      ?? `${this.player.snapshot.lesson_id}:student-operation:${this.nextStudentOperationSequence}`;
    const completed = this.studentOperationLog.operations.find((operation) => operation.id === id);
    if (completed) {
      if (
        completed.kind !== "variable_change" ||
        completed.target.alias !== alias ||
        completed.control !== context.control ||
        completed.input !== context.input
      ) {
        throw new Error(`Student operationId '${id}' was already used for a different operation`);
      }
      return id;
    }
    const pending = this.pendingStudentVariableOperations.get(id);
    if (pending) {
      if (pending.alias !== alias || pending.control !== context.control || pending.input !== context.input) {
        throw new Error(`Student operationId '${id}' is already active for a different operation`);
      }
      return id;
    }
    const activeAlias = [...this.pendingStudentVariableOperations.entries()]
      .find(([, operation]) => operation.alias === alias);
    if (activeAlias) {
      const [activeId, operation] = activeAlias;
      if (operation.control === context.control && operation.input === context.input) return activeId;
      throw new Error(`Lesson variable '${alias}' already has an active student operation`);
    }
    const sequence = this.nextStudentOperationSequence;
    this.nextStudentOperationSequence += 1;
    this.pendingStudentVariableOperations.set(id, {
      sequence,
      alias,
      before: variable.value,
      control: context.control,
      input: context.input,
      accepted: false,
      ...(card ? { card } : {}),
    });
    return id;
  }

  updateStudentVariableOperation(operationId: string, value: number): void {
    if (!operationId || this.failureState || this.phaseState.transition || this.invalidatedStudentOperations.has(operationId)) return;
    if (this.studentOperationLog.operations.some((operation) => operation.id === operationId)) return;
    const pending = this.pendingStudentVariableOperations.get(operationId);
    if (!pending) throw new Error(`Student operation '${operationId}' has not started`);
    pending.accepted = (pending.card
      ? this.moveCardSlider(pending.card, value, pending.input, true)
      : this.applyManualVariable(pending.alias, value, true)) || pending.accepted;
  }

  commitStudentVariableOperation(
    operationId: string,
    value?: number,
  ): StudentVariableOperation | undefined {
    if (!operationId || this.failureState || this.phaseState.transition || this.invalidatedStudentOperations.has(operationId)) return undefined;
    const completed = this.studentOperationLog.operations.find((operation) => operation.id === operationId);
    if (completed) {
      if (completed.kind !== "variable_change") {
        throw new Error("Student operation ID is not a variable operation");
      }
      return structuredClone(completed);
    }
    const pending = this.pendingStudentVariableOperations.get(operationId);
    if (!pending) throw new Error(`Student operation '${operationId}' has not started`);
    if (value !== undefined) {
      pending.accepted = (pending.card
        ? this.moveCardSlider(pending.card, value, pending.input)
        : this.applyManualVariable(pending.alias, value)) || pending.accepted;
    }
    if (this.failureState) return undefined;
    const after = this.player.snapshot.board?.variables?.[pending.alias]?.value;
    this.pendingStudentVariableOperations.delete(operationId);
    if (!pending.accepted) return undefined;
    if (!Number.isFinite(after)) throw new Error(`Lesson variable '${pending.alias}' has no finite value`);
    if (Math.abs((after as number) - pending.before) <= 1e-12) return undefined;
    const operation: StudentVariableOperation = {
      profile: "octos.student.operation",
      version: "0.1",
      id: operationId,
      // A card slider's gesture follows the trades it logged, so the log replays in order (amendment 4).
      sequence: pending.card ? this.nextStudentOperationSequence++ : pending.sequence,
      lesson_id: this.player.snapshot.lesson_id,
      kind: "variable_change",
      target: { kind: "lesson_variable", alias: pending.alias },
      before: { value: pending.before },
      after: { value: after as number },
      control: pending.control,
      input: pending.input,
    };
    const previousProgress = structuredClone(this.studentTaskProgressLog);
    try {
      this.evaluateStudentTasks(operation);
    } catch (error) {
      this.studentTaskProgressLog = previousProgress;
      this.reportFailure("input", error);
      return undefined;
    }
    this.studentOperationLog.operations.push(operation);
    this.studentOperationLog.operations.sort((left, right) => left.sequence - right.sequence);
    this.persistStudentOperations();
    this.persistStudentTaskProgress();
    this.activatePractice();
    this.emit();
    return structuredClone(operation);
  }

  changeStudentVariable(
    alias: string,
    value: number,
    context: StudentVariableOperationContext,
  ): StudentVariableOperation | undefined {
    const operationId = this.beginStudentVariableOperation(alias, context);
    return this.commitStudentVariableOperation(operationId, value);
  }

  recordStudentInkSelection(
    source: StudentInkSelectionSource,
    input: StudentInputMethod,
  ): StudentInkSelectionOperation {
    const id = [
      this.player.snapshot.lesson_id,
      "ink-selection",
      source.source_id,
    ].join(":");
    const existing = this.studentOperationLog.operations.find(
      (operation) => operation.id === id,
    );
    if (existing) {
      if (
        existing.kind !== "ink_selection"
        || JSON.stringify(existing.target) !== JSON.stringify({
          kind: "ink_selection_source",
          ...source,
        })
        || existing.input !== input
      ) {
        throw new Error("Student selection source was already recorded differently");
      }
      return structuredClone(existing);
    }
    const operation = createStudentInkSelectionOperation({
      lessonId: this.player.snapshot.lesson_id,
      sequence: this.nextStudentOperationSequence,
      source,
      input,
    });
    this.nextStudentOperationSequence += 1;
    this.studentOperationLog.operations.push(operation);
    this.persistStudentOperations();
    this.emit();
    return structuredClone(operation);
  }

  handleStudentScene3dInput(
    nodeId: string,
    view: StudentScene3dViewState,
    event: {
      phase: "start" | "update" | "commit";
      control: StudentScene3dControl;
      input: StudentInputMethod;
      operation_id?: string;
    },
  ): string | StudentScene3dViewOperation | undefined {
    if (this.failureState || this.phaseState.transition) return undefined;
    const node = this.player.snapshot.board?.nodes?.[nodeId];
    if (node?.kind !== "scene3d") throw new Error(`Unknown 3D scene '${nodeId}'`);
    if (![view.yaw, view.pitch, view.zoom].every(Number.isFinite)
      || view.pitch < -Math.PI / 2 || view.pitch > Math.PI / 2
      || view.zoom < .2 || view.zoom > 5) {
      throw new Error("Invalid 3D view state");
    }
    if (event.phase === "start") {
      const id = event.operation_id?.trim()
        || `${this.player.snapshot.lesson_id}:student-operation:${this.nextStudentOperationSequence}`;
      if (!id || id.length > 256) throw new Error("Student operationId must be between 1 and 256 characters");
      const completed = this.studentOperationLog.operations.find((operation) => operation.id === id);
      if (completed) {
        if (completed.kind !== "scene3d_view" || completed.target.node_id !== nodeId) {
          throw new Error(`Student operationId '${id}' was already used differently`);
        }
        return id;
      }
      if (!this.pendingStudentScene3dOperations.has(id)) {
        const sequence = this.nextStudentOperationSequence;
        this.nextStudentOperationSequence += 1;
        this.pendingStudentScene3dOperations.set(id, {
          sequence,
          nodeId,
          before: structuredClone(view),
          after: structuredClone(view),
          control: event.control,
          input: event.input,
        });
      }
      return id;
    }
    const id = event.operation_id?.trim();
    if (!id) throw new Error("3D view update requires operation_id");
    if (this.studentOperationLog.operations.some((operation) => operation.id === id)) {
      return this.studentOperationLog.operations.find(
        (operation): operation is StudentScene3dViewOperation =>
          operation.id === id && operation.kind === "scene3d_view",
      );
    }
    const pending = this.pendingStudentScene3dOperations.get(id);
    if (!pending || pending.nodeId !== nodeId) throw new Error(`3D operation '${id}' has not started`);
    pending.after = structuredClone(view);
    if (event.phase === "update") return id;
    this.pendingStudentScene3dOperations.delete(id);
    const unchanged = Math.abs(pending.before.yaw - view.yaw) <= 1e-12
      && Math.abs(pending.before.pitch - view.pitch) <= 1e-12
      && Math.abs(pending.before.zoom - view.zoom) <= 1e-12;
    if (unchanged) return undefined;
    const operation = createStudentScene3dViewOperation({
      lessonId: this.player.snapshot.lesson_id,
      sequence: pending.sequence,
      nodeId,
      before: pending.before,
      after: view,
      control: pending.control,
      input: pending.input,
      operationId: id,
      playbackCursor: this.player.cursor,
    });
    const previousProgress = structuredClone(this.studentTaskProgressLog);
    try {
      this.evaluateStudentTasks(operation);
    } catch (error) {
      this.studentTaskProgressLog = previousProgress;
      this.reportFailure("input", error);
      return undefined;
    }
    this.studentOperationLog.operations.push(operation);
    this.studentOperationLog.operations.sort((left, right) => left.sequence - right.sequence);
    this.persistStudentOperations();
    this.persistStudentTaskProgress();
    this.activatePractice();
    this.emit();
    return structuredClone(operation);
  }

  requestStudentTaskHint(taskId: string): StudentTaskSnapshot {
    const definition = this.studentTaskDefinitions.find((task) => task.as === taskId);
    const progress = this.studentTaskProgressLog.tasks.find((task) => task.task_id === taskId);
    if (!definition || !progress) throw new Error(`Unknown student task '${taskId}'`);
    if (!this.studentTaskWindowOpen) throw new Error(`Student task '${taskId}' is not available before the lesson completes`);
    if (!this.studentTasks.find((task) => task.task_id === taskId)?.available) {
      throw new Error(`Student task '${taskId}' is not currently available`);
    }
    // A task with no hints (a card task, decision 0032 amendment 5) has none to give: nothing changes.
    if (progress.status !== "succeeded" && studentTaskHints(definition).length > 0) {
      progress.hints_revealed = Math.min(studentTaskHints(definition).length, progress.hints_revealed + 1);
      progress.status = "needs_hint";
      this.persistStudentTaskProgress();
      this.emit();
    }
    return this.studentTasks.find((task) => task.task_id === taskId)!;
  }

  /**
   * Submit a typed answer to the open numeric answer task. Text that cannot be
   * read as a number is returned as `unreadable` and is not an attempt.
   */
  submitStudentAnswer(
    taskId: string,
    text: string,
    input: StudentInputMethod = "keyboard",
  ): StudentTaskSnapshot | { unreadable: true } {
    const definition = this.studentTaskDefinitions.find((task) => task.as === taskId);
    const progress = this.studentTaskProgressLog.tasks.find((task) => task.task_id === taskId);
    if (!definition || !progress) throw new Error(`Unknown student task '${taskId}'`);
    if (definition.completion.kind !== "numeric_answer" && definition.completion.kind !== "component_answer") throw new Error(`Student task '${taskId}' does not take a typed answer`);
    if (!this.studentTaskWindowOpen) throw new Error(`Student task '${taskId}' is not available before the lesson completes`);
    if (!this.studentTasks.find((task) => task.task_id === taskId)?.available) {
      throw new Error(`Student task '${taskId}' is not currently available`);
    }
    if (progress.status === "succeeded") return this.studentTasks.find((task) => task.task_id === taskId)!;
    const readable = definition.completion.kind === "component_answer"
      ? checkComponentAnswer({ answer: definition.completion.answer!, form: definition.completion.form ?? "number" }, text).readable
      : checkNumericAnswer(definition.completion, text).readable;
    if (!readable) return { unreadable: true };
    const sequence = this.nextStudentOperationSequence;
    this.nextStudentOperationSequence += 1;
    const operation: StudentAnswerOperation = {
      profile: "octos.student.operation",
      version: "0.1",
      id: `${this.player.snapshot.lesson_id}:answer:${sequence}`,
      sequence,
      lesson_id: this.player.snapshot.lesson_id,
      kind: "answer_submit",
      target: { kind: "student_task", task_id: taskId },
      answer: text,
      input,
    };
    const previousProgress = structuredClone(this.studentTaskProgressLog);
    try {
      this.evaluateStudentTasks(operation);
    } catch (error) {
      this.studentTaskProgressLog = previousProgress;
      this.reportFailure("input", error);
      return this.studentTasks.find((task) => task.task_id === taskId)!;
    }
    this.studentOperationLog.operations.push(operation);
    this.persistStudentOperations();
    this.persistStudentTaskProgress();
    // A held-back answer answered (decision 0044): its card writes the value and is free again.
    if (definition.completion.kind === "component_answer" && this.studentTaskProgressLog.tasks.find((task) => task.task_id === taskId)?.status === "succeeded") {
      try { this.player.revealComponentAnswer(definition.completion.node); } catch (error) { this.reportFailure("input", error); }
    }
    // The next task may start from a practice pile of its own: lay it now, as the card's "done" does, or its
    // window stays shut until a reload (BT-31, base-ten check 4: a mat task after a typed answer never opened).
    this.activatePractice();
    this.persist();
    this.emit();
    return this.studentTasks.find((task) => task.task_id === taskId)!;
  }

  /** The component of a component card whose picture takes taps (decision 0035 §5), if this node is one. */
  private tappableComponent(nodeId: string): ComponentDefinition | undefined {
    const node = this.player.snapshot.board?.nodes?.[nodeId];
    if (node?.kind !== "component" || node.hidden) return undefined;
    const reference = (node.content as unknown as ComponentCardState | undefined)?.component;
    try {
      const definition = componentDefinition(reference);
      return definition.tap ? definition : undefined;
    } catch { return undefined; }
  }

  /**
   * Whether the open task lets the learner tap this card now (decision 0023). Outside such a task (the
   * lesson playing, another task open, a practice pile still arriving) the card is inert, so taps never
   * fight the lesson and the picture never changes under a typed answer.
   */
  studentCardLive(nodeId: string): boolean {
    // A component the learner taps (decision 0035 §5: the ten frame) is live as its controls are: always, except while
    // the lesson plays its change of this card (P5), or the lesson has failed or is between phases.
    // A held-back answer open on it (decision 0044) fixes the card: no tap changes the picture under the typed answer.
    if (this.tappableComponent(nodeId)) {
      const answering = (this.player.snapshot.board!.nodes[nodeId]!.content as unknown as ComponentCardState).answering !== undefined;
      return !answering && !this.predictionOpen(nodeId) && !this.failureState && !this.phaseState.transition && !(this.parameterAnimation?.nodeId === nodeId && this.playing);
    }
    if (this.failureState || !this.studentTaskWindowOpen) return false;
    return this.openStudentTasks().some((definition) => definition.completion.kind === "card_fact"
      && (definition as AuthoringCardStudentTask).allowed_operations.some((operation) => operation.kind === "card_tap" && operation.node === nodeId));
  }

  /**
   * One tap on a card. The card's rules decide what it changes; every changed count is written to its
   * bound lesson variable in one step and logged as one operation. A tap the rules refuse changes
   * nothing, is not logged, and returns the card's reason for the learner.
   */
  tapStudentCard(nodeId: string, tap: BaseTenTap, input?: StudentInputMethod): { operation: StudentCardTapOperation } | { refused: BaseTenRefusal | "inert"; message: string };
  /**
   * On a tap card the operation is a card tap; on a component's picture (the ten frame, decision 0035 §5) it is the
   * parameter change the tap made (`kind: "parameter_change"`), as `changeStudentParameter` returns it.
   */
  tapStudentCard(nodeId: string, tap: CardTap, input?: StudentInputMethod): { operation: StudentCardTapOperation } | { refused: string; message: string };
  tapStudentCard(
    nodeId: string,
    tap: CardTap,
    input: StudentInputMethod = "unknown",
  ): { operation: StudentCardTapOperation | StudentParameterOperation } | { refused: string; message: string } {
    const refuse = () => {
      for (const [key, pending] of this.pendingParameterOperations) {
        if (pending.nodeId === nodeId && pending.picture) {
          this.pendingParameterOperations.delete(key);
          this.emit();
        }
      }
      return { refused: "inert", message: "" };
    };
    if (tap.phase === "cancel" || !this.studentCardLive(nodeId)) return refuse();
    // A tap on a component's picture (decision 0035 §5) is the change its control makes, through the same entry
    // (`handleStudentParameterInput`), within the same limits; a change past them is left alone, as a control's is.
    const component = this.tappableComponent(nodeId);
    if (component) {
      const card = this.player.snapshot.board!.nodes[nodeId]!.content as unknown as ComponentCardState;
      const change = component.tap!(card.args, card.frame, tap);
      if (!change || !learnerCanSet(component, card, change.path, change.value)) return refuse();
      // A drag across the picture (decision 0049) is one change, as a slider's drag is: logged, and judged by a practice
      // task, where it ends, never at a value it passes.
      if (tap.phase === "move") {
        const key = `${nodeId}|${change.path}`;
        const before = this.pendingParameterOperations.get(key)?.before ?? componentParameterValue(card, change.path) as ParameterInput["value"];
        this.pendingParameterOperations.set(key, { nodeId, path: change.path, before, after: before, input, picture: { preview: change.value } });
        this.emit();
        return { refused: "inert", message: "" };
      }
      if (tap.phase === "end") {
        const ended = this.handleStudentParameterInput(nodeId, change.path, change.value, { phase: "commit", input });
        return ended ? { operation: ended } : { refused: "inert", message: "" };
      }
      const operation = this.changeStudentParameter(nodeId, change.path, change.value, input);
      return operation ? { operation } : { refused: "inert", message: "" };
    }
    const node = this.player.snapshot.board?.nodes?.[nodeId];
    const card = tapCardKind(node?.kind);
    if (!node || !card) throw new Error(`Card '${nodeId}' is not a card the learner taps`);
    const before = card.state(node.content);
    const result = card.apply(before, tap);
    if (!result.ok) return { refused: result.reason, message: card.refusalText(result.reason, tap.place, card.language(node.content), before) };
    const changes = this.cardChanges(nodeId, card, before, result.state);
    try {
      const values = Object.fromEntries(changes.map((change) => [change.alias, change.after]));
      this.player.setVariables(values);
      this.recordLearnerOverride({ kind: "variables", values });
    } catch (error) {
      this.reportFailure("input", error);
      return { refused: "inert", message: "" };
    }
    const sequence = this.nextStudentOperationSequence;
    this.nextStudentOperationSequence += 1;
    const operation: StudentCardTapOperation = {
      profile: "octos.student.operation",
      version: "0.1",
      id: `${this.player.snapshot.lesson_id}:card-tap:${sequence}`,
      sequence,
      lesson_id: this.player.snapshot.lesson_id,
      kind: "card_tap",
      target: { kind: "card_node", node_id: nodeId },
      tap: { kind: tap.kind, place: tap.place } as StudentCardTapOperation["tap"],
      changes,
      input,
    };
    this.studentOperationLog.operations.push(operation);
    this.persistStudentOperations();
    this.persist();
    // A fact the card judges on each tap (decision 0026: the chart is complete) ends its task on the tap that
    // makes it true: the player says "done" for the learner, so there is no "done" to tap.
    if (this.submitJudgedCardTask(nodeId, input)) return { operation: structuredClone(operation) };
    this.emit();
    return { operation: structuredClone(operation) };
  }

  /**
   * Submits the open card task on this card when its fact is one the card judges on each tap and the card now
   * holds it. Returns whether it did (the submission saves and emits).
   */
  private submitJudgedCardTask(nodeId: string, input: StudentInputMethod): boolean {
    const definition = this.openStudentTasks().find((task) => task.completion.kind === "card_fact" && task.completion.node === nodeId);
    if (definition?.completion.kind !== "card_fact") return false;
    const node = this.player.snapshot.board?.nodes?.[nodeId];
    const card = tapCardKind(node?.kind);
    const fact = card && typeof definition.completion.fact === "string" && Object.hasOwn(card.facts, definition.completion.fact) ? card.facts[definition.completion.fact] : undefined;
    if (!node || !card || !fact?.judgedOnTap || !fact.read(definition.completion, card.state(node.content)).succeeded) return false;
    this.submitStudentCard(definition.as, input);
    return true;
  }

  /**
   * Whether a card task may be submitted now: always, unless its fact is judged on each tap and the card does not
   * hold it (then there is no "done"; decision 0026).
   */
  private judgedCardTaskHolds(definition: AuthoringStudentTask): boolean {
    if (definition.completion.kind !== "card_fact") return true;
    const completion = (definition as AuthoringCardStudentTask).completion;
    const node = this.player.snapshot.board?.nodes?.[completion.node];
    const card = tapCardKind(node?.kind);
    const fact = card && typeof completion.fact === "string" && Object.hasOwn(card.facts, completion.fact) ? card.facts[completion.fact] : undefined;
    if (!fact?.judgedOnTap) return true;
    return !!node && !!card && fact.read(completion, card.state(node.content)).succeeded;
  }

  /**
   * A practice card laid or restored already holding a fact judged on each tap (its completing tap was saved but
   * its submission was not) is submitted now, so its task never stays open with nothing left to tap.
   */
  private settleJudgedCardTask(): void {
    if (this.settlingCardTask || this.failureState || !this.studentTaskWindowOpen || this.phaseState.transition) return;
    // Every queue's open task (decision 0038).
    for (const definition of this.openStudentTasks()) {
      if (this.failureState || this.phaseState.transition) return;
      if (definition.completion.kind === "component_target") {
        this.settleComponentTask(definition as AuthoringComponentStudentTask);
        continue;
      }
      if (definition.completion.kind !== "card_fact") continue;
      this.settlingCardTask = true;
      try {
        this.submitJudgedCardTask(definition.completion.node, "unknown");
      } finally {
        this.settlingCardTask = false;
      }
    }
  }
  private settlingCardTask = false;

  /**
   * A component task opened, whose card was saved showing its target by a learner's gesture that was never logged
   * (a reload mid-drag; review of #158): the gesture is logged now, from where the task opened to where the card is.
   */
  private settleComponentTask(task: AuthoringComponentStudentTask): void {
    const { node, parameter, value } = task.completion;
    if (!this.phaseState.ready.includes(this.practiceKey(task.as))) return;
    if ([...this.pendingParameterOperations.keys()].some((key) => key.startsWith(`${node}|`))) return;
    const card = this.player.snapshot.board?.nodes?.[node]?.content as unknown as ComponentCardState | undefined;
    if (!card?.moved?.includes(parameter) || !componentTargetMet(card, parameter, value)) return;
    const before = componentParameterValue(componentPracticeStart(card, task.opens_with?.length ? [...this.earlierComponentTargets(task), { opens_with: task.opens_with }] : this.earlierComponentTargets(task)), parameter) as number | boolean | string;
    const after = componentParameterValue(card, parameter) as number | boolean | string;
    this.pendingParameterOperations.set(`${node}|${parameter}`, { nodeId: node, path: parameter, before, after, input: "unknown" });
    this.logParameterOperation(`${node}|${parameter}`);
  }

  /** The openings and targets of the tasks before this one on the same card, in order: where this task opens from. */
  private earlierComponentTargets(task: AuthoringComponentStudentTask | AuthoringComponentAnswerStudentTask): PracticeStep[] {
    const node = task.completion.node;
    return this.studentTaskDefinitions.slice(0, this.studentTaskDefinitions.indexOf(task)).flatMap((candidate): PracticeStep[] => {
      // Decision 0044: an earlier task's opening, and its target, on the same card.
      if (candidate.completion.kind === "component_target" && candidate.completion.node === node) {
        const target = candidate as AuthoringComponentStudentTask;
        return [{ ...(target.opens_with?.length ? { opens_with: target.opens_with } : {}), target: { parameter: target.completion.parameter, value: target.completion.value } }];
      }
      if (candidate.completion.kind === "component_answer" && candidate.completion.node === node) {
        const answer = candidate as AuthoringComponentAnswerStudentTask;
        return answer.opens_with?.length ? [{ opens_with: answer.opens_with }] : [];
      }
      return [];
    });
  }

  /** The held-back answers after this task on the same card (decision 0044 待定 5): their switches stay off from here. */
  private laterComponentAnswers(task: AuthoringComponentStudentTask): string[] {
    const node = task.completion.node;
    return this.studentTaskDefinitions.slice(this.studentTaskDefinitions.indexOf(task) + 1).flatMap((candidate) =>
      candidate.completion.kind === "component_answer" && candidate.completion.node === node ? [(candidate as AuthoringComponentAnswerStudentTask).completion.fact] : []);
  }

  /** Whether the open task lets the learner move this card count's slider (decision 0023 amendment 4). */
  private cardSliderLive(alias: string): boolean {
    if (this.failureState || !this.studentTaskWindowOpen || !cardSliderTarget(this.player.snapshot.board, alias)) return false;
    return this.openStudentTasks().some((definition) => (definition.allowed_operations as Array<{ kind: string; variable?: string; controls?: string[] }>)
      .some((operation) => operation.kind === "variable_change" && operation.variable === alias && operation.controls?.includes("slider")));
  }

  /** Whether a task lets the learner trade with a slider on a card's count, whether or not the card is drawn yet. */
  private tradesOnCard(task: AuthoringStudentTask): boolean {
    return (task.allowed_operations as Array<{ kind: string; variable?: string }>).some((operation) => operation.kind === "variable_change"
      && operation.variable !== undefined && this.isCardSlider(operation.variable));
  }

  /** The lesson variables a change of the card's state writes, each with its value before and after. */
  private cardChanges(nodeId: string, card: TapCardKind, before: unknown, after: unknown): Array<{ alias: string; before: number; after: number }> {
    const node = this.player.snapshot.board?.nodes?.[nodeId];
    const bound = new Map(((node?.content?.bindings ?? []) as Array<{ target: string; expression: string }>)
      .map((binding) => [binding.target, binding.expression.trim()]));
    return card.changes(before, after).map((change) => {
      const alias = bound.get(card.fieldTarget(node?.content, change.place, change.field));
      if (!alias || !this.player.snapshot.board?.variables?.[alias]) throw new Error(`Card '${nodeId}' has no variable for ${change.field} of place ${change.place}`);
      return { alias, before: change.before, after: change.after };
    });
  }

  /**
   * Moves a slider on a card's count toward a value (decision 0023 amendment 4). Each stop is one trade made
   * by the card's own tap rules, never a direct write: down, ten of the place gather into its tray and make
   * one of the next place; up, one of the next place breaks into the tray and the ten are taken out. A stop
   * the rules refuse cannot be reached, so the slider settles on the nearest stop it can. Every tap is
   * logged as a `card_tap` (`control: "slider"`), so replaying the log through the tap rules makes the same
   * pile; the board is given each tap to animate. Returns whether the pile changed.
   */
  private moveCardSlider(card: CardSliderTarget, value: number, input: StudentInputMethod, duringDrag = false): boolean {
    if (this.failureState || this.phaseState.transition) return false;
    const node = this.player.snapshot.board?.nodes?.[card.nodeId];
    if (!node || node.kind !== "base_ten_trade") return false;
    const before = baseTenMat(node.content);
    const move = baseTenSliderMove(before, card.place, value);
    if (!move.steps.length) {
      // The thumb settles back on the stop the pile is at; a gesture's end saves the pile its drag left.
      if (!duringDrag) this.persist();
      this.emit();
      return false;
    }
    let operations: StudentCardTapOperation[];
    try {
      let mat = before;
      let sequence = this.nextStudentOperationSequence;
      operations = move.steps.map((step) => {
        const changes = this.cardChanges(card.nodeId, BASE_TEN_TRADE_CARD, mat, step.mat);
        mat = step.mat;
        return {
          profile: "octos.student.operation", version: "0.1",
          id: `${this.player.snapshot.lesson_id}:card-tap:${sequence}`, sequence: sequence++,
          lesson_id: this.player.snapshot.lesson_id, kind: "card_tap",
          target: { kind: "card_node", node_id: card.nodeId },
          tap: { kind: step.tap.kind, place: step.tap.place }, changes, input, control: "slider",
        };
      });
      const values = Object.fromEntries(this.cardChanges(card.nodeId, BASE_TEN_TRADE_CARD, before, move.mat).map((change) => [change.alias, change.after]));
      this.player.setVariables(values);
      this.recordLearnerOverride({ kind: "variables", values });
      this.nextStudentOperationSequence = sequence;
    } catch (error) {
      this.reportFailure("input", error);
      return false;
    }
    this.studentOperationLog.operations.push(...operations);
    // The taps and the pile they make are saved together, as a tap's are, also mid-drag (review of #99): a page
    // closed at any moment restores the pile its saved taps replay to.
    this.persistStudentOperations();
    this.persist();
    const steps = [...(this.cardSliderSteps.get(card.nodeId) ?? []), ...move.steps];
    // A host that never draws them keeps only the latest few trades.
    this.cardSliderSteps.set(card.nodeId, steps.slice(-240));
    this.emit();
    return true;
  }

  /**
   * Submit a row of blanks to the open row task (decision 0023 amendment 1), each blank's text by its name.
   * A blank left empty or unreadable makes the row `unreadable` (those blanks are named) and is not an attempt.
   */
  submitStudentRow(
    taskId: string,
    answers: Readonly<Record<string, string>>,
    input: StudentInputMethod = "keyboard",
  ): StudentTaskSnapshot | { unreadable: string[] } {
    const definition = this.studentTaskDefinitions.find((task) => task.as === taskId);
    const progress = this.studentTaskProgressLog.tasks.find((task) => task.task_id === taskId);
    if (!definition || !progress) throw new Error(`Unknown student task '${taskId}'`);
    if (definition.completion.kind !== "numeric_row") throw new Error(`Student task '${taskId}' is not a row of blanks`);
    if (!this.studentTaskWindowOpen) throw new Error(`Student task '${taskId}' is not available before the lesson completes`);
    if (!this.studentTasks.find((task) => task.task_id === taskId)?.available) {
      throw new Error(`Student task '${taskId}' is not currently available`);
    }
    if (progress.status === "succeeded") return this.studentTasks.find((task) => task.task_id === taskId)!;
    const check = checkNumericRow(definition.completion, answers);
    if (!check.readable) return { unreadable: check.unreadable };
    const sequence = this.nextStudentOperationSequence;
    this.nextStudentOperationSequence += 1;
    const operation: StudentRowOperation = {
      profile: "octos.student.operation",
      version: "0.1",
      id: `${this.player.snapshot.lesson_id}:row:${sequence}`,
      sequence,
      lesson_id: this.player.snapshot.lesson_id,
      kind: "row_submit",
      target: { kind: "student_task", task_id: taskId },
      // Only the row's own blanks are kept, so a saved row always parses again (review of #91).
      answers: Object.fromEntries(numericRowBlanks(definition.completion).map((blank) => blank.as).map((name) => [name, String(answers[name] ?? "").slice(0, 64)])),
      input,
    };
    const previousProgress = structuredClone(this.studentTaskProgressLog);
    try {
      this.evaluateStudentTasks(operation);
    } catch (error) {
      this.studentTaskProgressLog = previousProgress;
      this.reportFailure("input", error);
      return this.studentTasks.find((task) => task.task_id === taskId)!;
    }
    this.studentOperationLog.operations.push(operation);
    this.persistStudentOperations();
    this.persistStudentTaskProgress();
    // The next task may start from a practice pile of its own: lay it now, as the card's "done" does, or its
    // window stays shut until a reload (BT-31, base-ten check 4: a mat task after a typed answer never opened).
    this.activatePractice();
    this.persist();
    this.emit();
    return this.studentTasks.find((task) => task.task_id === taskId)!;
  }

  /** The learner says "done" on the open card task; the card's program judges what the learner made. */
  submitStudentCard(taskId: string, input: StudentInputMethod = "unknown"): StudentTaskSnapshot {
    const definition = this.studentTaskDefinitions.find((task) => task.as === taskId);
    const progress = this.studentTaskProgressLog.tasks.find((task) => task.task_id === taskId);
    if (!definition || !progress) throw new Error(`Unknown student task '${taskId}'`);
    if (definition.completion.kind !== "card_fact") throw new Error(`Student task '${taskId}' is not a card task`);
    if (!this.studentTaskWindowOpen) throw new Error(`Student task '${taskId}' is not available before the lesson completes`);
    if (!this.studentTasks.find((task) => task.task_id === taskId)?.available) {
      throw new Error(`Student task '${taskId}' is not currently available`);
    }
    if (progress.status === "succeeded") return this.studentTasks.find((task) => task.task_id === taskId)!;
    // A fact the card judges on each tap has no "done" (decision 0026): a host's "done" on a card that does not
    // hold it yet changes nothing and is no attempt; the tap that completes the card submits it.
    if (!this.judgedCardTaskHolds(definition)) return this.studentTasks.find((task) => task.task_id === taskId)!;
    const sequence = this.nextStudentOperationSequence;
    this.nextStudentOperationSequence += 1;
    const pile = this.cardPile(definition.completion.node);
    const operation: StudentCardSubmitOperation = {
      profile: "octos.student.operation",
      version: "0.1",
      id: `${this.player.snapshot.lesson_id}:card-submit:${sequence}`,
      sequence,
      lesson_id: this.player.snapshot.lesson_id,
      kind: "card_submit",
      target: { kind: "student_task", task_id: taskId },
      input,
      ...(pile ? { pile } : {}),
    };
    const previousProgress = structuredClone(this.studentTaskProgressLog);
    try {
      this.evaluateStudentTasks(operation);
    } catch (error) {
      this.studentTaskProgressLog = previousProgress;
      this.reportFailure("input", error);
      return this.studentTasks.find((task) => task.task_id === taskId)!;
    }
    this.studentOperationLog.operations.push(operation);
    this.persistStudentOperations();
    this.persistStudentTaskProgress();
    this.activatePractice();
    // The tidy pile laid after "done" is saved now, not only on the next change (review of #93).
    this.persist();
    this.emit();
    return this.studentTasks.find((task) => task.task_id === taskId)!;
  }

  retryStudentTask(
    taskId: string,
    input: StudentVariableOperationContext["input"] = "unknown",
  ): StudentTaskSnapshot {
    const definition = this.studentTaskDefinitions.find((task) => task.as === taskId);
    const progress = this.studentTaskProgressLog.tasks.find((task) => task.task_id === taskId);
    if (!definition || !progress) throw new Error(`Unknown student task '${taskId}'`);
    if (!this.studentTaskWindowOpen) throw new Error(`Student task '${taskId}' is not available before the lesson completes`);
    if (!this.studentTasks.find((task) => task.task_id === taskId)?.available) {
      throw new Error(`Student task '${taskId}' is not currently available`);
    }
    // A task with a start, or on a component card (which reopens where its task opens; review of #158), is retried
    // through a new practice key.
    if (definition.start || definition.completion.kind === "component_target" || definition.completion.kind === "component_answer") {
      progress.status = "not_started";
      this.phaseState.practiceEpochs[taskId] = (this.phaseState.practiceEpochs[taskId] ?? 0) + 1;
      // The later tasks on the same component card open again from the retried one's target (review of #158, round 2).
      if (definition.completion.kind === "component_target" || definition.completion.kind === "component_answer") {
        const node = definition.completion.node;
        for (const later of this.studentTaskDefinitions.slice(this.studentTaskDefinitions.indexOf(definition) + 1)) {
          if ((later.completion.kind === "component_target" || later.completion.kind === "component_answer") && later.completion.node === node) {
            this.phaseState.practiceEpochs[later.as] = (this.phaseState.practiceEpochs[later.as] ?? 0) + 1;
          }
        }
      }
      this.activatePractice();
      this.persistStudentTaskProgress();
      this.emit();
      return this.studentTasks.find(task => task.task_id === taskId)!;
    }
    this.suppressStudentTaskEvaluation = true;
    try {
      if (definition.completion.kind === "expression_target") {
        const allowed = definition.allowed_operations.flatMap((operation) => operation.kind === "variable_change" ? [operation.variable] : []);
        // A task with a card's count slider always has a start (amendment 4), so it is retried above.
        const variables = allowed;
        for (const alias of variables) {
          const initial = this.player.snapshot.board?.variables?.[alias]?.initial;
          if (Number.isFinite(initial)) this.changeStudentVariable(alias, initial as number, { control: "reset", input });
        }
      } else if (definition.completion.kind === "scene3d_view_target") {
        const nodeId = definition.completion.node;
        const node = this.player.snapshot.board?.nodes?.[nodeId];
        const current = this.scene3dViews[nodeId];
        const initial = node?.kind === "scene3d" ? node.content.camera as StudentScene3dViewState : undefined;
        if (current && initial) {
          const operationId = this.handleStudentScene3dInput(nodeId, current, {
            phase: "start", control: "reset", input,
          });
          if (typeof operationId === "string") {
            this.handleStudentScene3dInput(nodeId, initial, {
              phase: "commit", control: "reset", input, operation_id: operationId,
            });
          }
        }
      }
    } finally {
      this.suppressStudentTaskEvaluation = false;
    }
    progress.status = "not_started";
    this.persistStudentTaskProgress();
    this.emit();
    return this.studentTasks.find((task) => task.task_id === taskId)!;
  }

  private applyManualVariable(alias: string, value: number, duringDrag = false): boolean {
    if (this.failureState || this.phaseState.transition) return false;
    if (this.playing && this.variableAnimation?.variable === alias) return false;
    if (!this.playing && this.variableAnimation?.variable === alias) this.discardVariableAnimation();
    try {
      this.player.setVariable(alias, value);
      this.recordLearnerOverride({ kind: "variables", values: { [alias]: value } });
    } catch (error) {
      this.reportFailure("input", error);
      return false;
    }
    if (duringDrag) this.persistDuringDrag();
    else this.persist();
    this.emit();
    return true;
  }

  /**
   * A drag emits an update per frame. Each checkpoint clones the whole
   * projection and rewrites the stored document, so save at most every
   * `dragPersistIntervalMs` plus once more when the drag pauses; the commit
   * that ends the gesture still saves immediately.
   */
  private persistDuringDrag(): void {
    // Throttle, not debounce: an armed timer keeps its deadline while updates
    // keep arriving, so a long drag still saves every interval.
    if (this.dragPersistTimer !== undefined) return;
    const wait = dragPersistIntervalMs - (Date.now() - this.lastDragPersistAt);
    if (wait <= 0) {
      this.persist();
      return;
    }
    this.dragPersistTimer = setTimeout(() => {
      this.dragPersistTimer = undefined;
      this.persist();
    }, wait);
  }

  private practiceKey(taskId: string): string {
    return `practice:${taskId}:${this.phaseState.practiceEpochs[taskId] ?? 0}`;
  }

  /**
   * Lays each practice queue's practice (decision 0038), one queue after another: a queue whose practice eases in
   * holds the rest until it has, and its completion calls this again.
   */
  private activatePractice(): void {
    if (!this.baseStudentTaskWindowOpen || this.phaseState.transition) return;
    for (const { tasks, active } of studentTaskQueues(this.studentTaskDefinitions, this.studentTaskProgressLog)) {
      if (this.failureState || this.phaseState.transition) break;
      this.activateQueuePractice(tasks, active);
    }
    this.settleJudgedCardTask();
  }

  private activateQueuePractice(tasks: AuthoringStudentTask[], definition: AuthoringStudentTask | undefined): void {
    const activeIndex = definition ? tasks.indexOf(definition) : -1;
    if (definition?.completion.kind === "component_target") {
      this.openComponentTask(definition as AuthoringComponentStudentTask);
      return;
    }
    if (definition?.completion.kind === "component_answer") {
      this.openComponentAnswer(definition as AuthoringComponentAnswerStudentTask);
      return;
    }
    let key: string;
    let values: Record<string, number>;
    if (definition?.start) {
      key = this.practiceKey(definition.as);
      values = Object.fromEntries((definition.start.variables ?? []).map(alias => [
        alias, definition.start!.values?.[alias] ?? this.player.snapshot.board?.variables?.[alias]?.initial as number,
      ]));
    } else {
      // A card task already done (decision 0023): its mat shows the learner's traded pile while later tasks
      // ask about it, also after a replay (review of #87). Trading never changes the value, so a finished mat
      // holds the practice pile's digits; it is laid tidy, trays empty (a learner may finish with a few in a tray).
      // Only this queue's tasks (decision 0038): another lesson's done card is not this task's picture.
      const done = tasks.slice(0, activeIndex < 0 ? undefined : activeIndex).reverse()
        .find(task => task.completion.kind === "card_fact") as AuthoringCardStudentTask | undefined;
      const traded = done?.start ? this.donePracticePile(done) : undefined;
      if (!done || !traded) return;
      key = `${this.practiceKey(done.as)}:done`;
      values = traded;
    }
    try {
      this.beginPhaseTransition(key, "practice", values);
      if (this.phaseState.transition) this.schedulePhaseTransition();
    } catch (error) {
      this.reportFailure("animation", error);
    }
  }

  /**
   * A practice task on a component card opens once per lesson ending (decision 0032 amendment 3; owner 2026-12-06,
   * decision 3 (a)): the card returns to the lesson's last values, with the earlier tasks' targets on that card
   * applied, so the task opens on the picture the author's check saw. At once: a reset is not a demonstration.
   */
  private openComponentTask(task: AuthoringComponentStudentTask): void {
    const key = this.practiceKey(task.as);
    if (this.phaseState.ready.includes(key)) return;
    const earlier = this.earlierComponentTargets(task);
    // A gesture still open on the card is logged as it stood first (logging may itself open this task).
    for (const pending of [...this.pendingParameterOperations.keys()]) if (pending.startsWith(`${task.completion.node}|`)) this.logParameterOperation(pending);
    if (this.phaseState.ready.includes(key)) return;
    try {
      this.player.openComponentTask(task.completion.node, earlier, task.opens_with, { facts: this.laterComponentAnswers(task), target: task.completion.parameter });
    } catch (error) {
      this.reportFailure("animation", error);
      return;
    }
    this.phaseState.ready.push(key);
    this.persist();
  }

  /**
   * A held-back answer's task opens once per lesson ending (decision 0044): its card where the earlier tasks left it,
   * with its own opening, the switches that write the value off, and the card fixed until the learner answers.
   */
  private openComponentAnswer(task: AuthoringComponentAnswerStudentTask): void {
    const key = this.practiceKey(task.as);
    if (this.phaseState.ready.includes(key)) return;
    for (const pending of [...this.pendingParameterOperations.keys()]) if (pending.startsWith(`${task.completion.node}|`)) this.logParameterOperation(pending);
    if (this.phaseState.ready.includes(key)) return;
    try {
      this.player.openComponentAnswer(task.completion.node, this.earlierComponentTargets(task), task.opens_with, task.completion.fact);
    } catch (error) {
      this.reportFailure("animation", error);
      return;
    }
    this.phaseState.ready.push(key);
    this.persist();
  }

  /**
   * A card task's pile once it is done, by the card's own rule for its fact: a trading task's practice pile
   * once every trade is made, a count task's pile as the learner left it (amendment 5).
   */
  private donePracticePile(task: AuthoringCardStudentTask): Record<string, number> | undefined {
    const node = this.player.snapshot.board?.nodes?.[task.completion.node];
    const variables = this.player.snapshot.board?.variables;
    const card = tapCardKind(node?.kind);
    if (!node || !card || !variables || !task.start) return undefined;
    const fact = typeof task.completion.fact === "string" && Object.hasOwn(card.facts, task.completion.fact) ? card.facts[task.completion.fact] : undefined;
    const logged = [...this.studentOperationLog.operations].reverse()
      .find((operation) => operation.kind === "card_submit" && operation.target.task_id === task.as && operation.pile) as StudentCardSubmitOperation | undefined;
    return fact?.donePile({
      content: node.content,
      completion: task.completion,
      startValue: (alias) => alias === undefined ? 0 : task.start!.values?.[alias] ?? variables[alias]?.initial ?? 0,
      submitted: logged?.pile,
    });
  }

  /**
   * The variables bound to a card-level field (a chart's number): bound by a bare name, not `part.field`; and
   * every variable of a card whose fields all change at once (a trade card's column states, decision 0026).
   */
  private cardFieldAliases(): Set<string> {
    const aliases = new Set<string>();
    for (const node of Object.values(this.player.snapshot.board?.nodes ?? {})) {
      const card = tapCardKind(node.kind);
      if (!card) continue;
      for (const binding of (node.content?.bindings ?? []) as Array<{ target: string; expression: string }>) {
        if (!binding.target.includes(".") || card.fieldsAtOnce) aliases.add(binding.expression.trim());
      }
    }
    return aliases;
  }

  /** A card's bound fields as they stand (counts and trays, a chart's number), by variable (whole numbers), or undefined. */
  private cardPile(nodeId: string): Record<string, number> | undefined {
    const node = this.player.snapshot.board?.nodes?.[nodeId];
    const variables = this.player.snapshot.board?.variables;
    if (!node || !tapCardKind(node.kind) || !variables) return undefined;
    const pile: Record<string, number> = {};
    for (const binding of (node.content.bindings ?? []) as Array<{ expression: string }>) {
      const value = variables[binding.expression.trim()]?.value;
      if (typeof value === "number" && Number.isFinite(value)) pile[binding.expression.trim()] = Math.max(0, Math.round(value));
    }
    return Object.keys(pile).length ? pile : undefined;
  }

  private beginPhaseTransition(key: string, kind: PhaseTransition["kind"], to: Record<string, number>, from?: Record<string, number>): void {
    if (this.phaseState.ready.includes(key)) return;
    const initial = { ...(from ?? Object.fromEntries(Object.keys(to).map(alias =>
      [alias, this.player.snapshot.board?.variables?.[alias]?.value as number]))) };
    // A card's own number (a chart's `target`, decision 0025) changes at once: easing it would show the numbers between.
    const jumps = this.cardFieldAliases();
    for (const alias of Object.keys(to)) if (jumps.has(alias)) initial[alias] = to[alias]!;
    if (this.options.reducedMotion || Object.entries(to).every(([alias, value]) => initial[alias] === value)) {
      this.player.setVariables(to);
      this.phaseState.ready.push(key);
      return;
    }
    this.player.setVariables(initial);
    this.cardSliderSteps.clear();
    for (const id of this.pendingStudentVariableOperations.keys()) this.invalidatedStudentOperations.add(id);
    this.pendingStudentVariableOperations.clear();
    this.pendingStudentScene3dOperations.clear();
    this.phaseState.transition = { key, kind, from: initial, to: structuredClone(to), progress: 0 };
  }

  private stopPhaseTimer(): void {
    if (this.phaseTimer !== undefined) clearTimeout(this.phaseTimer);
    this.phaseTimer = undefined;
    this.phaseStartedAt = undefined;
  }

  private applyPhaseProgress(progress: number): void {
    const transition = this.phaseState.transition;
    if (!transition) return;
    const bounded = Math.max(0, Math.min(1, progress));
    const eased = bounded < .5 ? 2 * bounded * bounded : 1 - (-2 * bounded + 2) ** 2 / 2;
    this.player.setVariables(Object.fromEntries(Object.entries(transition.to).map(([alias, to]) =>
      [alias, transition.from[alias]! + (to - transition.from[alias]!) * eased])));
    transition.progress = bounded;
  }

  private completePhaseTransition(): void {
    const transition = this.phaseState.transition;
    if (!transition) return;
    this.applyPhaseProgress(1);
    this.phaseState.ready.push(transition.key);
    this.phaseState.transition = undefined;
    this.stopPhaseTimer();
    // The next queue's practice is laid in its turn (decision 0038), however this one finished (its timer, or a
    // host's advance).
    if (transition.kind === "practice") this.activatePractice();
  }

  private freezePhaseTransition(): void {
    if (!this.phaseState.transition || this.phaseStartedAt === undefined) return;
    const progress = this.phaseStartProgress + (this.clockNow() - this.phaseStartedAt) / variableAnimationDuration("brief", this.speed);
    try { this.applyPhaseProgress(progress); }
    catch (error) { this.reportFailure("animation", error); }
    this.stopPhaseTimer();
  }

  private schedulePhaseTransition(): void {
    const transition = this.phaseState.transition;
    if (!transition || this.failureState || (transition.kind === "replay" && !this.playing)) return;
    this.stopPhaseTimer();
    this.phaseStartedAt = this.clockNow();
    this.phaseStartProgress = transition.progress;
    const update = () => {
      if (this.phaseState.transition !== transition || this.failureState || this.phaseStartedAt === undefined) return;
      try {
        const progress = this.phaseStartProgress + (this.clockNow() - this.phaseStartedAt) / variableAnimationDuration("brief", this.speed);
        this.applyPhaseProgress(progress);
        if (progress >= 1) {
          this.completePhaseTransition();
          this.persist();
          this.emit();
          if (this.playing) this.tick();
          return;
        }
        if (Date.now() - this.phaseLastPersistAt >= 200) {
          this.persist();
          this.phaseLastPersistAt = Date.now();
        }
        this.emit();
        this.phaseTimer = setTimeout(update, 16);
      } catch (error) { this.reportFailure("animation", error); }
    };
    this.phaseTimer = setTimeout(update, 16);
    this.persist();
  }

  private easedVariableProgress(animation: PlaybackVariableAnimation): number {
    if (animation.easing === "ease_in_out") {
      return animation.progress < .5
        ? 2 * animation.progress * animation.progress
        : 1 - (-2 * animation.progress + 2) ** 2 / 2;
    }
    return animation.progress;
  }

  private applyVariableAnimationProgress(progress: number): void {
    const animation = this.variableAnimation;
    if (!animation) return;
    const next = { ...animation, progress: Math.max(0, Math.min(1, progress)) };
    const steps = this.cardDemonstrationValues(animation);
    const declaration = this.player.snapshot.board?.variables?.[animation.variable];
    // A card demonstration is stepped: step i's value is set as its slot begins, so its action plays, then holds.
    const value = next.progress >= 1 ? animation.to
      : steps ? steps[Math.min(steps.length - 1, Math.floor(next.progress * steps.length + 1e-9))]!
        : animatedVariableValue(animation.from, animation.to, this.easedVariableProgress(next), declaration);
    this.player.setVariable(animation.variable, value);
    animation.progress = next.progress;
  }

  private scheduleVariableAnimation(): void {
    const animation = this.variableAnimation;
    if (!this.playing || !animation) return;
    if (this.variableAnimationTimer !== undefined) clearTimeout(this.variableAnimationTimer);
    this.variableAnimationStartProgress = animation.progress;
    this.variableAnimationStartedAt = this.clockNow();
    const duration = this.variableAnimationLength(animation);
    const remainingDuration = duration * (1 - animation.progress);
    const update = () => {
      const active = this.variableAnimation;
      if (!this.playing || !active || this.variableAnimationStartedAt === undefined) return;
      const elapsed = Math.max(0, this.clockNow() - this.variableAnimationStartedAt);
      const progress = this.variableAnimationStartProgress
        + (1 - this.variableAnimationStartProgress) * Math.min(1, elapsed / Math.max(1, remainingDuration));
      try {
        this.applyVariableAnimationProgress(progress);
      } catch (error) {
        this.reportFailure("animation", error);
        return;
      }
      this.emit();
      if (progress >= 1) {
        this.variableAnimation = undefined;
        this.variableAnimationTimer = undefined;
        this.variableAnimationStartedAt = undefined;
        this.persist();
        this.scheduleBaseDelay(180);
        return;
      }
      this.variableAnimationTimer = setTimeout(update, 16);
    };
    this.variableAnimationTimer = setTimeout(update, 16);
  }

  private freezeVariableAnimation(): void {
    if (!this.variableAnimation || this.variableAnimationStartedAt === undefined) return;
    const duration = this.variableAnimationLength(this.variableAnimation);
    const remainingDuration = duration * (1 - this.variableAnimationStartProgress);
    const elapsed = Math.max(0, this.clockNow() - this.variableAnimationStartedAt);
    const progress = this.variableAnimationStartProgress
      + (1 - this.variableAnimationStartProgress) * Math.min(1, elapsed / Math.max(1, remainingDuration));
    try {
      this.applyVariableAnimationProgress(progress);
    } catch (error) {
      this.reportFailure("animation", error);
      return;
    }
    if (this.variableAnimationTimer !== undefined) clearTimeout(this.variableAnimationTimer);
    this.variableAnimationTimer = undefined;
    this.variableAnimationStartedAt = undefined;
  }

  private completeVariableAnimation(): void {
    const animation = this.variableAnimation;
    if (!animation) return;
    if (this.variableAnimationTimer !== undefined) clearTimeout(this.variableAnimationTimer);
    this.player.setVariable(animation.variable, animation.to);
    this.variableAnimation = undefined;
    this.variableAnimationTimer = undefined;
    this.variableAnimationStartedAt = undefined;
  }

  private discardVariableAnimation(): void {
    if (this.variableAnimationTimer !== undefined) clearTimeout(this.variableAnimationTimer);
    this.variableAnimation = undefined;
    this.variableAnimationTimer = undefined;
    this.variableAnimationStartedAt = undefined;
  }

  /**
   * The learner moves a component card's control (decision 0032 §3): each update sets the parameter through the
   * same entry as the lesson's `set`, and the gesture is logged once, as it ends. Refused while the lesson is
   * changing that card (its controls are locked).
   */
  handleStudentParameterInput(
    nodeId: string, path: string, value: number | boolean | string,
    event: { phase: "start" | "update" | "commit"; input: StudentInputMethod },
  ): StudentParameterOperation | undefined {
    if (this.failureState || this.phaseState.transition) return undefined;
    const key = `${nodeId}|${path}`;
    // A prediction locks the card even while paused. A refused touch must leave the animation where it is.
    if (this.predictionOpen(nodeId)) {
      this.pendingParameterOperations.delete(key);
      this.emit();
      return undefined;
    }
    // While the lesson plays its change of this card the controls are locked; paused, a touch shows the change done.
    if (this.parameterAnimation?.nodeId === nodeId) {
      if (this.playing) {
        if (event.phase === "commit") return this.logParameterOperation(key);
        this.emit();
        return undefined;
      }
      this.discardParameterAnimation();
    }
    const card = this.player.snapshot.board?.nodes?.[nodeId]?.content as unknown as ComponentCardState | undefined;
    if (!card) return undefined;
    // As the card shows it: an unset parameter is its default, else the body's rule (review of #158).
    const current = componentParameterValue(card, path) as number | boolean | string;
    let pending = this.pendingParameterOperations.get(key);
    if (event.phase === "start" || !pending) {
      pending = { nodeId, path, before: current, after: current, input: event.input };
      this.pendingParameterOperations.set(key, pending);
    }
    if (event.phase !== "start" && current !== value) {
      // A value the control's limits do not allow now is left alone: the control is drawn again at the card's value.
      if (!learnerCanSet(componentDefinition(card.component), card, path, value)) {
        if (event.phase === "commit") return this.logParameterOperation(key);
        this.emit();
        return undefined;
      }
      try {
        this.player.setParameter(nodeId, path, value);
        pending.after = value;
        this.recordLearnerOverride({ kind: "parameter", nodeId, path, value });
      } catch (error) {
        this.reportFailure("input", error);
        return undefined;
      }
    }
    if (event.phase !== "commit") {
      if (event.phase === "update") this.persistDuringDrag();
      this.emit();
      return undefined;
    }
    return this.logParameterOperation(key);
  }

  /** One learner change of a component parameter, made at once (a switch, a choice, a typed value). */
  changeStudentParameter(nodeId: string, path: string, value: number | boolean | string, input: StudentInputMethod = "unknown"): StudentParameterOperation | undefined {
    this.handleStudentParameterInput(nodeId, path, value, { phase: "start", input });
    return this.handleStudentParameterInput(nodeId, path, value, { phase: "commit", input });
  }

  private logParameterOperation(key: string): StudentParameterOperation | undefined {
    const pending = this.pendingParameterOperations.get(key);
    this.pendingParameterOperations.delete(key);
    if (!pending) return undefined;
    const { after } = pending;
    if (after === pending.before) { this.persist(); this.emit(); return undefined; }
    const operation = createStudentParameterOperation({
      lessonId: this.player.snapshot.lesson_id, sequence: this.nextStudentOperationSequence,
      nodeId: pending.nodeId, path: pending.path, before: pending.before, after, input: pending.input,
    });
    this.nextStudentOperationSequence += 1;
    // A practice target on this card judges the change (decision 0032 amendment 3).
    const previousProgress = structuredClone(this.studentTaskProgressLog);
    try {
      this.evaluateStudentTasks(operation);
    } catch (error) {
      this.studentTaskProgressLog = previousProgress;
      this.reportFailure("input", error);
      return undefined;
    }
    this.studentOperationLog.operations.push(operation);
    this.persistStudentOperations();
    this.persistStudentTaskProgress();
    this.persist();
    this.activatePractice();
    this.emit();
    return structuredClone(operation);
  }

  private setAtOnce(widget: boolean): boolean {
    return widget ? this.demonstrationsAtOnce() : Boolean(this.options.reducedMotion);
  }

  /**
   * The lesson's set has been applied (the board holds where it ends). A number is shown moving there, an integer
   * step by step; a switch or a choice changes at once. A drag of the same parameter keeps its original starting value.
   * Where the set starts (the learner's values, or the lesson's own after P7's reset) is the core's to say.
   */
  private beginParameterAnimation(action: NonNullable<PlaybackOperation["action"]>, before: ComponentCardState): void {
    const nodeId = action.target!.node_id!;
    for (const [key, pending] of this.pendingParameterOperations) {
      if (pending.nodeId !== nodeId) continue;
      if (pending.picture) delete pending.picture.preview;
      else if (pending.path !== action.parameter?.path) this.logParameterOperation(key);
    }
    const widget = this.player.snapshot.board?.nodes?.[nodeId]?.kind === SANDBOX_WIDGET_KIND;
    if (!action.parameter || this.setAtOnce(widget)) return;
    if (widget) {
      this.parameterAnimation = {
        action_id: action.action_id, nodeId, path: action.parameter.path, start: {}, from: 0, to: 1, integer: false, progress: 0,
        easing: action.parameter.easing, duration_intent: action.parameter.duration_intent, widget: true,
      };
      return;
    }
    const definition = componentDefinition(before.component);
    const change = planLessonSet(definition, before, action.parameter.path, action.parameter.value);
    const address = parameterAddress(definition.signature, change.end, action.parameter.path);
    // A number written as text (`exact`) is held as a number, and plays as one.
    const declared = (address.row?.field ?? address.parameter).type;
    const type = declared === "exact" ? "number" : declared;
    const set = parameterValue(change.start, address);
    // Counters and groups (decision 0035): a parameter left out is drawn as its default or its body's rule for an
    // unset one (equal groups' `shown`: every group; share's `dealt`: the whole total), and the set starts from what is
    // drawn (review of #164). The components shipped before start a `shown` left out from what is drawn, below.
    const from = set === undefined && COUNTERS_COMPONENT_IDS.has(definition.id)
      ? componentParameterValue({ ...before, args: change.start }, action.parameter.path) : set;
    const to = parameterValue(change.end, address);
    if ((type !== "number" && type !== "integer") || typeof from !== "number" || typeof to !== "number" || from === to) {
      // A data chart's `shown` left out means all: a step-by-step reveal from it starts at what is drawn, the chart's
      // whole list (its bars, values, points or pairs; owner, 2026-12-08: the dot plot, line graph and scatter plot
      // started from 0).
      if (!(type === "integer" && from === undefined && typeof to === "number" && address.parameter.name === "shown")) return;
    }
    const start = typeof from === "number" ? from : componentParameterValue({ ...before, args: change.start }, action.parameter.path);
    if (typeof start !== "number" || start === to) return;
    this.parameterAnimation = {
      action_id: action.action_id, nodeId, path: action.parameter.path, start: change.start,
      from: start, to: to as number, integer: type === "integer", progress: 0,
      ...(definition.withholds?.(before.lesson_args) !== undefined ? { prediction: true } : {}),
      easing: action.parameter.easing, duration_intent: action.parameter.duration_intent,
    };
  }

  private parameterAnimationArgs(animation: NonNullable<BrowserLessonSession["parameterAnimation"]>): Record<string, unknown> {
    const definition = componentDefinition((this.player.snapshot.board!.nodes[animation.nodeId]!.content as unknown as ComponentCardState).component);
    const address = parameterAddress(definition.signature, animation.start, animation.path);
    const raw = animation.from + (animation.to - animation.from) * (animation.integer ? animation.progress : easedProgress(animation));
    const value = animation.integer ? Math.round(raw) : raw;
    return withParameter(animation.start, address, value);
  }

  private parameterAnimationLength(): number {
    return variableAnimationDuration(this.parameterAnimation?.duration_intent ?? "normal", this.speed);
  }

  private currentParameterProgress(): number {
    if (this.parameterAnimationStartedAt === undefined) return this.parameterAnimation?.progress ?? 1;
    const remaining = this.parameterAnimationLength() * (1 - this.parameterAnimationStartProgress);
    const elapsed = Math.max(0, this.clockNow() - this.parameterAnimationStartedAt);
    return this.parameterAnimationStartProgress + (1 - this.parameterAnimationStartProgress) * Math.min(1, elapsed / Math.max(1, remaining));
  }

  private scheduleParameterAnimation(): void {
    const animation = this.parameterAnimation;
    if (!this.playing || !animation) return;
    if (this.parameterAnimationTimer !== undefined) clearTimeout(this.parameterAnimationTimer);
    this.parameterAnimationStartProgress = animation.progress;
    this.parameterAnimationStartedAt = this.clockNow();
    const update = () => {
      const active = this.parameterAnimation;
      if (!this.playing || !active || this.parameterAnimationStartedAt === undefined) return;
      active.progress = this.currentParameterProgress();
      if (active.progress >= 1) {
        this.discardParameterAnimation();
        this.emit();
        this.scheduleBaseDelay(180);
        return;
      }
      this.emit();
      this.parameterAnimationTimer = setTimeout(update, 16);
    };
    this.parameterAnimationTimer = setTimeout(update, 16);
  }

  private freezeParameterAnimation(): void {
    if (!this.parameterAnimation || this.parameterAnimationStartedAt === undefined) return;
    this.parameterAnimation.progress = this.currentParameterProgress();
    if (this.parameterAnimationTimer !== undefined) clearTimeout(this.parameterAnimationTimer);
    this.parameterAnimationTimer = undefined;
    this.parameterAnimationStartedAt = undefined;
  }

  /** The card is shown where the set ends; the board already holds it there. */
  private discardParameterAnimation(): void {
    if (this.parameterAnimationTimer !== undefined) clearTimeout(this.parameterAnimationTimer);
    this.parameterAnimation = undefined;
    this.parameterAnimationTimer = undefined;
    this.parameterAnimationStartedAt = undefined;
  }

  private scheduleBaseDelay(baseDelay: number): void {
    this.scheduledBaseDelay = Math.max(0, baseDelay);
    this.schedulePendingDelay();
  }

  private schedulePendingDelay(): void {
    if (!this.playing || this.scheduledBaseDelay === undefined) return;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.scheduledSpeed = this.speed;
    this.timerStartedAt = this.clockNow();
    this.scheduleMathAnnotationFrames();
    const delay = Math.max(18, this.scheduledBaseDelay / this.scheduledSpeed);
    this.timer = setTimeout(() => {
      // Measured on the stage's time: while a clip drives it and stalls, the wait is not over yet.
      const elapsed = this.timerStartedAt === undefined ? Infinity : (this.clockNow() - this.timerStartedAt) * this.scheduledSpeed;
      if (this.mediaDrivesTime() && this.scheduledBaseDelay !== undefined && elapsed + 1 < this.scheduledBaseDelay) {
        this.timer = undefined;
        this.scheduledBaseDelay -= Math.max(0, elapsed);
        this.consumeNarrationTime(Math.max(0, elapsed));
        this.schedulePendingDelay();
        return;
      }
      const consumed = this.scheduledBaseDelay ?? 0;
      this.consumeNarrationTime(consumed);
      this.timer = undefined;
      this.timerStartedAt = undefined;
      this.scheduledBaseDelay = undefined;
      this.tick();
    }, delay);
  }

  private freezeScheduledDelay(): void {
    this.stopMathAnnotationFrames();
    if (
      this.timer === undefined ||
      this.timerStartedAt === undefined ||
      this.scheduledBaseDelay === undefined
    ) return;
    const elapsed = Math.max(0, this.clockNow() - this.timerStartedAt);
    const consumed = Math.min(
      this.scheduledBaseDelay,
      elapsed * this.scheduledSpeed,
    );
    this.scheduledBaseDelay -= consumed;
    this.consumeNarrationTime(consumed);
    clearTimeout(this.timer);
    this.timer = undefined;
    this.timerStartedAt = undefined;
    if (this.scheduledBaseDelay <= 0) this.scheduledBaseDelay = undefined;
  }

  private discardScheduledDelay(): void {
    this.stopMathAnnotationFrames();
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    this.timerStartedAt = undefined;
    this.scheduledBaseDelay = undefined;
  }

  private consumeNarrationTime(baseDuration: number): void {
    if (this.narrationRemainingBaseMs === undefined) return;
    this.narrationRemainingBaseMs = Math.max(
      0,
      this.narrationRemainingBaseMs - baseDuration,
    );
  }

  private restorePlayer(): HeadlessLessonPlayer {
    const checkpoint = this.store.load(this.storageKey);
    const options = { allowIncomplete: this.options.incremental };
    if (!checkpoint) return new HeadlessLessonPlayer(this.events, options);
    try {
      const checkpointEvents = this.options.incremental
        && checkpoint.canonical_events?.length
        ? checkpoint.canonical_events
        : undefined;
      const deliveredProgram = this.options.deliveredProgram ?? this.events;
      if (checkpointEvents
        && !checkpointPrefixMatchesDeliveredProgram(
          deliveredProgram,
          checkpointEvents,
          Boolean(this.options.deliveredProgram),
        )) {
        throw new Error("Saved incremental program does not match the delivered lesson");
      }
      if (checkpointEvents) {
        assertNoWidgetPractice([...deliveredProgram, ...checkpointEvents]);
        // An incremental checkpoint may remember later steps, but cannot supply new executable pages.
        for (const event of checkpointEvents.slice(deliveredProgram.length)) for (const beat of event.step?.beats ?? []) {
          if (Object.values(beat.stage).some((actions) => actions.some((a) => a.node?.kind === SANDBOX_WIDGET_KIND))) {
            throw new Error("Undelivered widget in checkpoint");
          }
        }
      }
      const events = checkpointEvents ? structuredClone(checkpointEvents) : this.events;
      const restoredCheckpoint = structuredClone(checkpoint);
      const addedAliases = new Set<string>();
      if (checkpointEvents && lessonOpenCanExtend(deliveredProgram[0]!, events[0]!)) {
        const deliveredOpen = structuredClone(deliveredProgram[0]!);
        const savedAliases = new Set(
          events[0]?.lesson?.variables?.map((variable) => variable.as) ?? [],
        );
        const addedVariables = (deliveredOpen.lesson?.variables ?? []).filter(
          (variable) => !savedAliases.has(variable.as),
        );
        events[0] = deliveredOpen;
        if (restoredCheckpoint.projection.board && addedVariables.length > 0) {
          restoredCheckpoint.projection.board.variables ??= {};
          const variables = createSemanticBoardState(deliveredOpen).variables!;
          for (const variable of addedVariables) {
            addedAliases.add(variable.as);
            restoredCheckpoint.projection.board.variables[variable.as] = variables[variable.as]!;
          }
        }
        restoredCheckpoint.program_fingerprint = new HeadlessLessonPlayer(
          events,
          options,
        ).program_fingerprint;
      }
      // The retained tasks can come from a different opening than either reconciled stream.
      assertNoWidgetPractice(events, this.studentTaskDefinitions);
      const player = HeadlessLessonPlayer.fromCheckpoint(
        events,
        restoredCheckpoint,
        options,
      );
      this.variableAnimation = checkpoint.variable_animation ? structuredClone(checkpoint.variable_animation) : undefined;
      this.restoreStage(player, (checkpoint as BrowserCheckpoint).stage, events, addedAliases);
      const savedPhases = (checkpoint as BrowserCheckpoint).phase_state;
      if (savedPhases) {
        if (!Number.isSafeInteger(savedPhases.epoch) || !Array.isArray(savedPhases.ready)
          || !savedPhases.practiceEpochs || (savedPhases.transition && (
            !Number.isFinite(savedPhases.transition.progress) || savedPhases.transition.progress < 0 || savedPhases.transition.progress > 1
          ))) throw new Error("Invalid phase checkpoint");
        this.phaseState = structuredClone(savedPhases);
        if (this.phaseState.transition) this.scheduledBaseDelay = undefined;
      }
      const savedFailure = (checkpoint as BrowserCheckpoint).runtime_failure;
      if (savedFailure && typeof savedFailure.message === "string" && typeof savedFailure.code === "string") {
        this.failureState = structuredClone(savedFailure);
      }
      this.events.splice(0, this.events.length, ...player.canonicalEvents);
      return player;
    }
    catch {
      this.discardedIncompatibleCheckpoint = true;
      this.store.removeStudentOperations?.(this.storageKey);
      this.studentOperationLog = emptyStudentOperationLog(this.events[0]!.lesson_id);
      this.discardParameterAnimation();
      this.discardVariableAnimation();
      this.speechPhase = undefined;
      this.store.remove(this.storageKey);
      return new HeadlessLessonPlayer(this.events, options);
    }
  }

  private restoreStudentOperations(): StudentOperationLog {
    const lessonId = this.events[0]!.lesson_id;
    const raw = this.store.loadStudentOperations?.(this.storageKey);
    if (raw === undefined) return emptyStudentOperationLog(lessonId);
    const restored = parseStudentOperationLog(raw, lessonId);
    if (restored) return restored;
    this.store.removeStudentOperations?.(this.storageKey);
    return emptyStudentOperationLog(lessonId);
  }

  private restoreStudentTaskProgress(): StudentTaskProgressLog {
    const lessonId = this.player.snapshot.lesson_id;
    const empty = emptyStudentTaskProgressLog(lessonId, this.studentTaskDefinitions);
    if (this.discardedIncompatibleCheckpoint) {
      this.store.removeStudentTaskProgress?.(this.storageKey);
      return empty;
    }
    const raw = this.store.loadStudentTaskProgress?.(this.storageKey);
    if (raw === undefined) return empty;
    const restored = parseStudentTaskProgressLog(raw, lessonId, this.studentTaskDefinitions);
    const operationIds = new Set(this.studentOperationLog.operations.map((operation) => operation.id));
    if (restored && restored.tasks.every((task) =>
      task.attempts.every((attempt) => operationIds.has(attempt.operation_id)))) return restored;
    this.store.removeStudentTaskProgress?.(this.storageKey);
    return empty;
  }

  private evaluateStudentTasks(operation: StudentOperation): void {
    if (this.suppressStudentTaskEvaluation || !this.studentTaskWindowOpen) return;
    const board = this.player.snapshot.board;
    if (!board) return;
    // Each queue's open task in lesson order (decision 0038); an operation is an attempt at one task at most.
    for (const definition of this.openStudentTasks()) {
      const progress = this.studentTaskProgressLog.tasks.find((task) => task.task_id === definition.as);
      if (progress && evaluateStudentTaskOperation(definition, progress, operation, board)) return;
    }
  }

  /**
   * The after-lesson window: the lesson has ended and no practice is easing in. A task in it is open when it is its
   * queue's first unfinished task and its practice is laid (`openStudentTasks`, decision 0038).
   */
  private get studentTaskWindowOpen(): boolean {
    return !this.phaseState.transition && this.baseStudentTaskWindowOpen;
  }

  /** Whether a task's practice is laid: a task with a start, or on a component card, once its practice key is ready. */
  private studentTaskPracticeLaid(definition: AuthoringStudentTask): boolean {
    return (!definition.start && definition.completion.kind !== "component_target" && definition.completion.kind !== "component_answer") || this.phaseState.ready.includes(this.practiceKey(definition.as));
  }

  /** Every queue's first unfinished task whose practice is laid, in lesson order; none while the window is shut. */
  private openStudentTasks(): AuthoringStudentTask[] {
    if (!this.studentTaskWindowOpen) return [];
    return activeStudentTasks(this.studentTaskDefinitions, this.studentTaskProgressLog).filter((task) => this.studentTaskPracticeLaid(task));
  }

  private get baseStudentTaskWindowOpen(): boolean {
    return !this.failureState && (this.player.status === "completed"
      || (
        Boolean(this.options.incremental)
        && this.deliverySettled
        && this.player.cursor === this.player.operations.length
      ));
  }

  private persistStudentOperations(): void {
    try {
      this.store.saveStudentOperations?.(
        this.storageKey,
        structuredClone(this.studentOperationLog),
      );
    } catch {}
  }

  private persistStudentTaskProgress(): void {
    try {
      this.store.saveStudentTaskProgress?.(
        this.storageKey,
        structuredClone(this.studentTaskProgressLog),
      );
    } catch {}
  }

  private persist(): void {
    if (this.quiet) return;
    if (this.dragPersistTimer !== undefined) {
      clearTimeout(this.dragPersistTimer);
      this.dragPersistTimer = undefined;
    }
    this.lastDragPersistAt = Date.now();
    if (this.player.cursor === 0) return;
    try {
      const checkpoint: BrowserCheckpoint = this.player.checkpoint();
      if (this.failureState) checkpoint.runtime_failure = structuredClone(this.failureState);
      checkpoint.phase_state = structuredClone(this.phaseState);
      if (this.variableAnimation) checkpoint.variable_animation = structuredClone(this.variableAnimation);
      checkpoint.stage = this.stageCheckpoint();
      this.store.save(this.storageKey, checkpoint);
    } catch {}
  }

  /** The stage clock as saved: where the phase stands, a set on its way, the speech phase's start. */
  private stageCheckpoint(): StageCheckpoint {
    const snapshot = this.player.snapshot;
    const animation = this.parameterAnimation;
    if (animation && this.parameterAnimationStartedAt !== undefined) animation.progress = this.currentParameterProgress();
    const delay = this.remainingDelayBase();
    return {
      seek_generation: this.seekGenerationValue,
      ...(this.firstParameterSequence > 1 ? { first_parameter_sequence: this.firstParameterSequence } : {}),
      ...(snapshot.current_beat_id ? { beat_id: snapshot.current_beat_id } : {}),
      ...(snapshot.current_phase ? { phase: snapshot.current_phase } : {}),
      phase_ms: this.phaseMs(),
      ...(this.speechPhase && this.speechPhase.beat_id === snapshot.current_beat_id ? { speech_ms: this.speechMs() } : {}),
      ...(this.speechSpread !== 1 ? { spread: this.speechSpread } : {}),
      ...(delay !== undefined && delay > 0 ? { delay_ms: delay } : {}),
      ...(snapshot.current_narration && snapshot.current_beat_id && this.completedExternalNarrationBeatId === snapshot.current_beat_id ? { speech_done: true } : {}),
      ...(animation ? { parameter_animation: { ...structuredClone(animation), duration_ms: variableAnimationDuration(animation.duration_intent, 1) } } : {}),
      ...(this.speechPhase ? { speech_phase: structuredClone(this.speechPhase) } : {}),
    };
  }

  /**
   * What is left of the wait after the operation just applied, as authored (before the speed). Saved as an operation
   * is applied in play, before its wait is set, the whole of it is ahead.
   */
  private remainingDelayBase(): number | undefined {
    if (this.phaseState.transition || this.variableAnimation || this.parameterAnimation) return undefined;
    if (this.scheduledBaseDelay !== undefined) {
      if (this.timer === undefined || this.timerStartedAt === undefined) return this.scheduledBaseDelay;
      return Math.max(0, this.scheduledBaseDelay - Math.max(0, this.clockNow() - this.timerStartedAt) * this.scheduledSpeed);
    }
    const operation = this.currentFrame?.operation;
    return this.applyingInPlay && operation ? this.frameBaseDelay(operation) * this.spreadFor(operation) : undefined;
  }

  /**
   * The stage clock as it was saved, checked against where the lesson stands: a set on its way must be the operation
   * just applied, on a card the board has; a speech phase's start must be in the current Beat. What does not fit is
   * left out (the set is shown done, as a checkpoint without it has it).
   */
  private restoreStage(player: HeadlessLessonPlayer, saved: StageCheckpoint | undefined, events: CanonicalEvent[], addedAliases: ReadonlySet<string>): void {
    if (!saved || typeof saved !== "object") return;
    const snapshot = player.snapshot;
    if (Number.isSafeInteger(saved.seek_generation) && saved.seek_generation >= 0) this.seekGenerationValue = saved.seek_generation;
    const first = saved.first_parameter_sequence;
    if (first !== undefined && Number.isSafeInteger(first) && first > 0 && first <= (this.studentOperationLog.operations.at(-1)?.sequence ?? 0) + 1) {
      this.firstParameterSequence = first;
    }
    const samePlace = saved.beat_id === snapshot.current_beat_id && saved.phase === snapshot.current_phase;
    if (samePlace && Number.isFinite(saved.phase_ms) && saved.phase_ms >= 0) this.phaseElapsedMs = saved.phase_ms;
    if (samePlace && typeof saved.spread === "number" && Number.isFinite(saved.spread) && saved.spread >= 1) this.speechSpread = saved.spread;
    const animation = saved.parameter_animation;
    const operation = player.operations[player.cursor - 1];
    const card = animation ? snapshot.board?.nodes?.[animation.nodeId]?.content as unknown as ComponentCardState | undefined : undefined;
    // It ends where the board holds the set's end (the canonical target, as resolved).
    let ends = false;
    // A sandbox widget holds the state it was set to; its progress is the clock's alone.
    const widget = !!animation && snapshot.board?.nodes?.[animation.nodeId]?.kind === SANDBOX_WIDGET_KIND;
    if (widget) ends = (card as unknown as { state?: unknown }).state === operation?.action?.parameter?.value;
    else try { ends = Boolean(card?.component) && Math.abs((componentParameterValue(card!, animation!.path) as number) - animation!.to) < 1e-9; } catch { ends = false; }
    if (animation && operation?.type === "action.apply" && operation.action?.action_id === animation.action_id
      && operation.action.op === SET_ACTION_OP && operation.action.target?.node_id === animation.nodeId
      && operation.action.parameter?.path === animation.path && (card?.component || widget) && ends
      && Number.isFinite(animation.progress) && animation.progress >= 0 && animation.progress < 1
      && Number.isFinite(animation.from) && Number.isFinite(animation.to) && animation.start && typeof animation.start === "object") {
      const { duration_ms: _duration, ...descriptor } = animation;
      const { easing, duration_intent } = operation.action.parameter;
      if (widget) {
        if (!this.demonstrationsAtOnce()) {
          this.parameterAnimation = { action_id: operation.action.action_id, nodeId: animation.nodeId, path: operation.action.parameter.path,
            start: {}, from: 0, to: 1, integer: false, progress: animation.progress, easing, duration_intent, widget: true };
        }
      } else if (!this.options.reducedMotion) {
        this.parameterAnimation = { ...structuredClone(descriptor), widget: undefined, easing, duration_intent };
      }
    }
    // The clip can still be speaking after phase.end. Only an already reached phase.begin can anchor a rewind.
    const beatId = snapshot.current_beat_id;
    const begin = beatId && (snapshot.current_phase === "during_speech" || snapshot.current_narration)
      ? player.operations.findIndex((op, index) => index < snapshot.cursor && op.beat_id === beatId
        && op.type === "phase.begin" && op.phase === "during_speech") : -1;
    if (beatId && begin >= 0) {
      const cursor = begin + 1;
      const cached = saved.speech_phase?.beat_id === beatId ? saved.speech_phase : undefined;
      const speech = Number.isFinite(saved.speech_ms) && saved.speech_ms! >= 0 ? saved.speech_ms! : this.phaseElapsedMs;
      this.speechElapsedMs = speech;
      if (snapshot.current_narration) this.speechOffsetMs = speech;
      const overrides = Array.isArray(cached?.overrides)
        ? cached.overrides.filter((override) => validOverride(override, cursor, player.operations.length)) : [];
      this.speechPhase = this.rebuildSpeechPhase(events, { ...cached, beat_id: beatId, cursor, overrides }, snapshot, addedAliases);
      // The changes before this point are on the saved board already; the others are still ahead.
      this.laidOverrides = new Set(this.speechPhase.overrides.filter((override) => override.cursor < player.cursor
        || (override.cursor === player.cursor && (override.phase_ms ?? 0) <= speech + 0.5)));
    }
    if (samePlace && !this.variableAnimation && !this.parameterAnimation && typeof saved.delay_ms === "number"
      && Number.isFinite(saved.delay_ms) && saved.delay_ms > 0) this.scheduledBaseDelay = Math.min(saved.delay_ms, 600_000);
    if (saved.speech_done === true && snapshot.current_narration && snapshot.current_beat_id && saved.beat_id === snapshot.current_beat_id) {
      this.startedExternalNarrationBeatId = snapshot.current_beat_id;
      this.completedExternalNarrationBeatId = snapshot.current_beat_id;
    }
  }

  private emit(): void { if (!this.quiet) for (const listener of this.listeners) listener(); }
}
