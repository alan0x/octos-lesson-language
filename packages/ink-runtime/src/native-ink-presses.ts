export interface InkCamera { panX: number; panY: number; scale: number }
/** Where the board was seen: its camera, and where its viewport began in the window. */
export interface InkView { camera: InkCamera; left: number; top: number }

/** A press as the page heard of it (`pointerdown`), and whose it became. */
export interface NativePress {
  pointerId: number;
  /** `clientX`, `clientY` and `timeStamp` of the event. */
  x: number;
  y: number;
  at: number;
  /** Whether it is the APK's to draw. */
  ink: boolean;
  /** The APK is known not to draw at this press, so a stroke is given to it only when their times agree. */
  silent?: boolean;
  /** The view when it lifted. Points of it that arrive later were drawn on the board as it was then. */
  view?: InkView;
}

/** Where a stroke of the APK began, and when by the APK's clock. */
export interface NativeStrokeStart { x: number; y: number; time?: number }

const isTimed = (time: number | undefined): time is number => time !== undefined && Number.isFinite(time) && time > 0;

/** The two hear of one touch at the same place, but for rounding. */
const SAME_PLACE_PX = 4;
/** And at the same moment: both times come from the touch itself, whenever it is delivered. */
const SAME_TIME_MS = 30;
/** Once a stroke has waited in vain by the clock, a press this fresh at its place is its own: the clock was wrong. */
const FRESH_MS = 1000;
const KEPT_PRESSES = 16;

/**
 * Finds the press a stroke of the APK belongs to. The APK numbers its strokes itself and they arrive on a way of their
 * own, before the page's event or long after it, so place and time are what the two have in common. Their clocks
 * differ by a constant, which the first pair tells. Until then the oldest press at the place is the stroke's: both sides
 * keep their order, however late the strokes come. A press made after the page was told of a stroke is never that
 * stroke's, though: a touch comes before what is told of it.
 */
export class NativeInkPresses {
  private presses: NativePress[] = [];
  private readonly down = new Map<number, NativePress>();
  private clock?: number;

  add(press: NativePress): void {
    this.presses.push(press);
    if (this.presses.length > KEPT_PRESSES) this.presses.shift();
    this.down.set(press.pointerId, press);
  }

  lift(pointerId: number, { camera, left, top }: InkView): void {
    const press = this.down.get(pointerId);
    if (press) press.view = { camera: { ...camera }, left, top };
    this.down.delete(pointerId);
  }

  /**
   * The press of a stroke that began here, once. Undefined when the page has not heard of it yet. `told` is when the
   * page was told of the stroke, by the page's clock. `overdue`: there is no more reason to wait, so a press fresh at
   * that time counts whatever the clocks say.
   */
  take({ x, y, time }: NativeStrokeStart, told: number, overdue = false): NativePress | undefined {
    const near = this.presses.filter((press) => Math.hypot(press.x - x, press.y - y) <= SAME_PLACE_PX && press.at <= told + SAME_TIME_MS);
    const timed = isTimed(time);
    const { clock } = this;
    const drawn = near.filter((candidate) => !candidate.silent);
    const press = !timed || clock === undefined ? drawn[0]
      : near.find((candidate) => Math.abs(time - clock - candidate.at) <= SAME_TIME_MS)
        ?? (overdue ? drawn.filter((candidate) => told - candidate.at <= FRESH_MS).at(-1) : undefined);
    if (!press) return undefined;
    this.presses = this.presses.filter((other) => other !== press);
    if (timed) this.clock = time - press.at;
    return press;
  }

  /**
   * Whether a stroke whose own press the page has not heard of was under way when `press` landed. Not when `press` came
   * first and is only heard of late, as the first finger of a pinch, nor when it may be the stroke's own.
   */
  underWay({ x, y, time }: NativeStrokeStart, told: number, press: { x: number; y: number; at: number }): boolean {
    const began = isTimed(time) && this.clock !== undefined ? Math.min(told, time - this.clock) : undefined;
    const own = Math.hypot(press.x - x, press.y - y) <= SAME_PLACE_PX
      && (began === undefined ? press.at <= told + SAME_TIME_MS : Math.abs(press.at - began) <= SAME_TIME_MS);
    return !own && (began ?? told) <= press.at;
  }

  clear(): void {
    this.presses = [];
    this.down.clear();
  }
}
