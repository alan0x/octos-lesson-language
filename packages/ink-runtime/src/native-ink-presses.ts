export interface InkCamera { panX: number; panY: number; scale: number }

/** A press as the page heard of it (`pointerdown`), and whose it became. */
export interface NativePress {
  pointerId: number;
  /** `clientX`, `clientY` and `timeStamp` of the event. */
  x: number;
  y: number;
  at: number;
  /** Whether it is the APK's to draw. */
  ink: boolean;
  /** The camera when it lifted. Points of it that arrive later were drawn on the board as it was then. */
  camera?: InkCamera;
}

/** The two hear of one touch at the same place, but for rounding. */
const SAME_PLACE_PX = 4;
/** And at the same moment: both times come from the touch itself, whenever it is delivered. */
const SAME_TIME_MS = 30;
const KEPT_PRESSES = 16;

/**
 * Finds the press a stroke of the APK belongs to. The APK numbers its strokes itself and they arrive on a way of their
 * own, before the page's event or long after it, so place and time are what the two have in common. Their clocks
 * differ by a constant, which the first pair tells.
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

  lift(pointerId: number, camera: InkCamera): void {
    const press = this.down.get(pointerId);
    if (press) press.camera = { ...camera };
    this.down.delete(pointerId);
  }

  /**
   * The press of a stroke that began here, once. Undefined when the page has not heard of it yet; `latest` takes the
   * last press at this place whatever the clocks say, for when there is no more reason to wait.
   */
  take(x: number, y: number, time?: number, latest = false): NativePress | undefined {
    const near = this.presses.filter((press) => Math.hypot(press.x - x, press.y - y) <= SAME_PLACE_PX);
    const timed = time !== undefined && Number.isFinite(time) && time > 0;
    const { clock } = this;
    const press = timed && clock !== undefined && !latest
      ? near.find((candidate) => Math.abs(time - clock - candidate.at) <= SAME_TIME_MS)
      : near.at(-1);
    if (!press) return undefined;
    this.presses = this.presses.filter((other) => other !== press);
    if (timed) this.clock = time - press.at;
    return press;
  }

  clear(): void {
    this.presses = [];
    this.down.clear();
  }
}
