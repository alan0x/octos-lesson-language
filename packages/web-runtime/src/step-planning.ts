import type { SemanticBoardState } from "../../core/src/index.js";
import type { CameraState } from "./camera.js";
import type { BoardLayout, MeasuredNodeSizes, Rect, RegionLayoutConstraint } from "./layout.js";
import type { TeachingProjection, TeachingStep } from "./step-projection.js";
import {
  displayCamera, frameCamera, framesFor, LAST_RESORT_SCALE, planStep, readableMinimum, showsWhole,
  type OverflowReason, type PlannedStep, type PlannerBoard, type PlannerCard, type PlannerScreen,
} from "./step-planner.js";
import { isTeachingVisualKind } from "./teaching-layout.js";

/** Why a region is laid out card by card although its host asked for planning. */
export type PlanningFallback =
  /** The board has no size, or the host gave no `composition`. */
  | "no-screen"
  /** The host gave no Steps for the region. */
  | "no-steps"
  /** Cards could not be measured (a hidden board). */
  | "unmeasurable"
  | "projection-error" | "measurement-error" | "planning-error" | "work-limit";

export interface StepPlanReport {
  id: string;
  regionId: string;
  arrangement: PlannedStep["arrangement"];
  /** The smallest scale among its frames on the current screen. */
  scale: number;
  frames: number;
  /** Beats whose frame is not a readable composition of all they need. */
  overflow: Array<{ beats: string[]; reason: OverflowReason; missing: string[] }>;
  milliseconds: number;
  /** Planned while an earlier Step was playing, not when its first card was needed. */
  ahead: boolean;
}

/** What planning did, for local diagnosis. Card and Step ids only, never lesson content; nothing sends it anywhere. */
export interface StepPlanningDiagnostics {
  steps: StepPlanReport[];
  fallbacks: Array<{ regionId: string; reason: PlanningFallback }>;
  /** Cards that needed more room than was measured for them, in board units. */
  drift: Record<string, number>;
  /** Frames shown without a required, revealed visual whole and clear of the host's floating controls. */
  visibilityFailures: Array<{ beat: string; missing: string[] }>;
}

export interface PlannedCamera { step: string; beats: string[]; cards: string[]; visuals: string[]; missing: string[]; parts: Rect[]; camera: CameraState }

/** Measures cards off the board: each one's largest size over the states, at `widths` or at its own width. */
export type MeasureStates = (states: SemanticBoardState[], widths?: Record<string, number>) => MeasuredNodeSizes | undefined;

interface RegionPlan { key: string; screen: PlannerScreen; steps: PlannedStep[]; visible: PlannedStep[]; board: PlannerBoard }

/** A camera close enough to the wanted one, that already shows a frame, is kept: nothing moves for a small gain. */
const KEEP_SCALE_RATIO = 1.18;

/** The automatic camera's own limits on this device. */
export type CameraLimits = Required<Pick<PlannerScreen, "maximumScale" | "lastResortScale">>;

const screenOf = (source: NonNullable<NonNullable<RegionLayoutConstraint["planning"]>["screen"]>, minimumScale: number, limits: CameraLimits): PlannerScreen => {
  const readingScale = source.readingScale && source.readingScale > 0 ? source.readingScale : .9;
  return { width: source.width, height: source.height, insets: source.insets ?? {}, readingScale, minimumScale: readableMinimum(minimumScale, readingScale), ...limits };
};

/** The planned Steps of a board and what its view needs of them. Holds no DOM. */
export class StepPlanning {
  private steps: TeachingStep[] = [];
  private projectionFailure?: Exclude<TeachingProjection, TeachingStep[]>;
  private readonly rejected = new WeakMap<TeachingStep, PlanningFallback>();
  private readonly plans = new Map<string, RegionPlan>();
  private readonly sizes = new Map<TeachingStep, MeasuredNodeSizes>();
  private readonly reports = new Map<string, StepPlanReport>();
  private readonly fallbacks = new Map<string, PlanningFallback>();
  private drift: Record<string, number> = {};
  private failures = new Map<string, { beat: string; missing: string[] }>();
  private epoch = 0;
  private style = "";

  constructor(private readonly measure: MeasureStates) {}

  get active(): boolean { return Boolean(this.projectionFailure) || this.steps.length > 0; }

  setSteps(projection: TeachingProjection): boolean {
    const steps = Array.isArray(projection) ? projection : [];
    const failure = typeof projection === "string" ? projection : undefined;
    if (failure === this.projectionFailure && (steps === this.steps || (!steps.length && !this.steps.length))) return false;
    this.projectionFailure = failure;
    if (failure || (this.steps.length && !steps.includes(this.steps[0]!))) {
      this.invalidate();
      this.reports.clear();
      this.failures.clear();
      this.fallbacks.clear();
      this.drift = {};
    }
    this.steps = steps;
    for (const step of this.sizes.keys()) if (!steps.includes(step)) this.sizes.delete(step);
    return true;
  }

  regionForStep(stepId: string | undefined): string | undefined {
    return this.steps.find((step) => step.id === stepId)?.regionId;
  }

  private restyle(style: string): void {
    if (style !== this.style) this.invalidate();
    this.style = style;
  }

  /** Card sizes may have changed (fonts, style, language): every size is measured again. */
  invalidate(): void {
    this.epoch += 1;
    this.sizes.clear();
    this.plans.clear();
  }

  /**
   * The host's regions with the plans of every Step the board needs now: those with a card on it, and the one playing.
   * A region that cannot be planned is returned as the host gave it, and says why in the diagnostics.
   */
  regions(regions: Record<string, RegionLayoutConstraint>, board: SemanticBoardState, stepId: string | undefined, style: string, limits: CameraLimits): Record<string, RegionLayoutConstraint> {
    this.fallbacks.clear();
    if (!Object.values(regions).some((region) => region.planning)) return regions;
    this.restyle(style);
    return Object.fromEntries(Object.entries(regions).map(([id, region]) => {
      if (!region.planning || region.flow !== "teaching") return [id, region];
      const own = this.steps.filter((step) => step.regionId === id);
      const cards = Object.values(board.nodes).filter((node) => (node.region_id ?? "__legacy__") === id);
      if (!cards.length) return [id, region];
      const last = own.reduce((found, step, index) => step.id === stepId || step.created.some((card) => board.nodes[card]) ? index : found, -1);
      const plan = this.projectionFailure ?? (last < 0 ? "no-steps" : this.planThrough(id, region, own.slice(0, last + 1), limits, false));
      if (typeof plan === "string") { this.fallbacks.set(id, plan); return [id, region]; }
      // Background preparation extends the cache. Publish only an immutable prefix for this render.
      plan.visible = plan.steps.slice(0, last + 1);
      return [id, { ...region, planned: plan.visible }];
    }));
  }

  /** Plans one more Step ahead of playback. Returns whether another is waiting. */
  prepareNext(regions: Record<string, RegionLayoutConstraint>, style: string, limits: CameraLimits): boolean {
    this.restyle(style);
    for (const [id, region] of Object.entries(regions)) {
      const plan = region.planning && this.plans.get(id);
      if (!plan) continue;
      const own = this.steps.filter((step) => step.regionId === id);
      if (own.length <= plan.steps.length) continue;
      const prepared = this.planThrough(id, region, own.slice(0, plan.steps.length + 1), limits, true);
      if (typeof prepared === "string") {
        this.fallbacks.set(id, prepared);
        continue;
      }
      return own.length > plan.steps.length || Object.keys(regions).length > 1;
    }
    return false;
  }

  private planThrough(id: string, region: RegionLayoutConstraint, steps: TeachingStep[], limits: CameraLimits, ahead: boolean): RegionPlan | PlanningFallback {
    const source = region.planning!.screen ?? region.composition;
    if (!source || ![source.width, source.height].every(size => Number.isFinite(size) && size > 0)) return "no-screen";
    const screen = screenOf(source, region.planning!.minimumScale, limits);
    const obstacles = (region.obstacles ?? []).map((rect) => ({ ...rect, x: rect.x - region.x, y: rect.y - region.y }));
    // The host's floating controls come and go while a lesson plays: every Step is placed for those of the first plan, so
    // that where a card is does not depend on when its Step was planned.
    const key = JSON.stringify([this.epoch, screen.width, screen.height, screen.readingScale, screen.minimumScale, limits, obstacles]);
    let plan = this.plans.get(id);
    if (!plan || plan.key !== key || !plan.steps.every((step, index) => !steps[index] || steps[index]!.id === step.id)) {
      plan = { key, screen, steps: [], visible: [], board: { placed: {}, visuals: new Set(), obstacles, rowOf: {}, previous: [] } };
    }
    for (const step of steps.slice(plan.steps.length)) {
      const rejected = this.rejected.get(step);
      if (rejected) return rejected;
      // Deterministic work limits, independent of CPU speed. Bound column partitions,
      // placement candidates and off-board measurements before any of those loops run.
      if (step.created.length > 16 || step.states.length > 64 || step.beats.length > 64
          || Object.keys(plan.board.placed).length > 96 || obstacles.length > 128) {
        this.rejected.set(step, "work-limit");
        return "work-limit";
      }
      let reason: PlanningFallback = "measurement-error";
      try {
        const started = performance.now();
        const natural = this.sizes.get(step) ?? this.measure(step.states);
        if (!natural) return "unmeasurable";
        this.sizes.set(step, natural);
        const cards: PlannerCard[] = [];
        for (const card of step.created) {
          const size = natural[card];
          if (!size) continue;
          const node = step.end.nodes[card];
          const anchor = node?.placement?.anchor;
          // The original and its replacement never occupy two places. Reserve the larger size when
          // both are in this Step. An earlier Step's room stays fixed until the replacement appears.
          if (node?.placement?.relation === "replaces" && anchor) {
            const original = cards.find((item) => item.id === anchor);
            if (original) {
              original.width = Math.max(original.width, size.width);
              original.height = Math.max(original.height, size.height);
              continue;
            }
            if (plan.board.placed[anchor]) continue;
          }
          const controls = region.planning!.controls?.[card] ?? 0;
          cards.push({ id: card, anchor, visual: isTeachingVisualKind(String(node?.kind)), ...size, below: controls > 0 ? controls + 8 : 0 });
        }
        reason = "planning-error";
        const planned = planStep({ id: step.id, cards, beats: step.beats }, plan.board, plan.screen, (widths) => {
          reason = "measurement-error";
          const sizes = this.measure(step.states, widths);
          reason = "planning-error";
          return Object.fromEntries(Object.entries(sizes ?? {}).map(([card, size]) => [card, size.height]));
        });
        plan.steps.push(planned);
        const own = Object.keys(planned.rects);
        plan.board = {
          obstacles, previous: own.length ? own : plan.board.previous,
          placed: { ...plan.board.placed, ...planned.rects },
          visuals: new Set([...plan.board.visuals, ...cards.filter((card) => card.visual).map((card) => card.id)]),
          rowOf: { ...plan.board.rowOf, ...Object.fromEntries(own.map((card) => [card, planned.row])) },
        };
        this.reports.set(step.id, { id: step.id, regionId: id, arrangement: planned.arrangement, scale: planned.scale, frames: 0, overflow: [],
          milliseconds: performance.now() - started, ahead });
      } catch {
        // A failed lookahead must not disturb the current Step. Fall back only when
        // playback actually reaches the failing Step, and never retry it on each render.
        this.rejected.set(step, reason);
        return reason;
      }
    }
    this.plans.set(id, plan);
    return plan;
  }

  /**
   * The frames of a region's planned Steps on the screen as it is now, in playing order. A frame the camera before it
   * already shows keeps that camera, so the same moment has the same camera however playback got there.
   */
  frames(regionId: string, layout: BoardLayout, screen: PlannerScreen): PlannedCamera[] {
    try {
      return this.buildFrames(regionId, layout, screen);
    } catch {
      // A changed viewport can trigger a new camera calculation during playback.
      // Let the normal camera handle this request, then use the unplanned layout.
      this.fallbacks.set(regionId, "planning-error");
      const plan = this.plans.get(regionId);
      const first = this.steps.find((step) => step.regionId === regionId);
      if (first && plan) this.rejected.set(first, "planning-error");
      this.plans.delete(regionId);
      return [];
    }
  }

  private buildFrames(regionId: string, layout: BoardLayout, screen: PlannerScreen): PlannedCamera[] {
    const plan = this.plans.get(regionId);
    if (!plan || !layout.reserved) return [];
    const rects = { ...layout.nodes, ...layout.reserved };
    const cameras: PlannedCamera[] = [];
    for (const step of plan.visible) {
      // A layout can still predate the current projection.
      if (!step.source.cards.every((card) => rects[card.id])) break;
      const { frames, scale } = framesFor(step.source, rects, screen);
      const report = this.reports.get(step.id);
      if (report) {
        Object.assign(report, { scale, frames: frames.length });
        report.overflow = frames.flatMap(({ beats, overflow }) => overflow ? [{ beats, ...overflow }] : []);
      }
      for (const frame of frames) {
        const parts = frame.cards.map((card) => rects[card]!);
        const wanted = displayCamera(parts, screen);
        const before = cameras.at(-1)?.camera;
        const keep = before && before.scale >= Math.min(wanted.scale, screen.readingScale) - 1e-6
          && wanted.scale <= before.scale * KEEP_SCALE_RATIO && showsWhole(parts, before, screen);
        cameras.push({ step: step.id, beats: frame.beats, cards: frame.cards, visuals: frame.visuals, missing: frame.overflow?.missing ?? [], parts, camera: keep ? before : wanted });
      }
    }
    return cameras;
  }

  /**
   * The camera for a card its Beat's frame has no room for, while the Beat works on it: with the Beat's visuals when they
   * fit together at all, else by itself.
   */
  detail(frame: PlannedCamera, targets: Rect[], layout: BoardLayout, screen: PlannerScreen): PlannedCamera | undefined {
    // Reserved rooms include the live controls. A tighter picture-only box
    // can put its sliders underneath the caption even when they fit.
    const visuals = frame.visuals.flatMap((id) => layout.nodes[id] ? [layout.reserved?.[id] ?? layout.nodes[id]!] : []);
    const singles = visuals.length > 1 ? visuals.map((visual) => [visual, ...targets]) : [];
    for (const parts of [[...visuals, ...targets], ...singles, targets]) {
      const camera = frameCamera(parts, screen, screen.lastResortScale ?? LAST_RESORT_SCALE);
      if (camera) return { ...frame, parts, camera };
    }
    return targets.length ? { ...frame, parts: targets, camera: displayCamera(targets, screen) } : undefined;
  }

  /** Room a revealed card needed beyond what was measured for it. */
  noteDrift(layout: BoardLayout, sizes: MeasuredNodeSizes): void {
    for (const plan of this.plans.values()) for (const step of plan.steps) for (const [id, height] of Object.entries(step.heights)) {
      const more = layout.nodes[id] && sizes[id] ? sizes[id]!.height - height : 0;
      if (more > 1) this.drift[id] = Math.round(more);
    }
  }

  noteFrame(beat: string, missing: string[]): void {
    if (missing.length) this.failures.set(beat, { beat, missing });
    else this.failures.delete(beat);
  }

  get diagnostics(): StepPlanningDiagnostics {
    const planned = new Set([...this.plans.values()].flatMap((plan) => plan.steps.map((step) => step.id)));
    return structuredClone({
      steps: [...this.reports.values()].filter((report) => planned.has(report.id)),
      fallbacks: [...this.fallbacks].map(([regionId, reason]) => ({ regionId, reason })),
      drift: this.drift, visibilityFailures: [...this.failures.values()],
    });
  }
}
