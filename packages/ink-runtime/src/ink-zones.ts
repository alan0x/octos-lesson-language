/** Where a stroke may start, in viewport CSS px. */
export interface InkZone {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Whether a stroke may start here; `null` zones mean anywhere. */
export function insideInkZones(zones: readonly InkZone[] | null, x: number, y: number): boolean {
  return zones === null
    || zones.some((zone) => x >= zone.left && x < zone.right && y >= zone.top && y < zone.bottom);
}

/** Whole px, without empty zones: a camera that has all but settled gives the same list. */
export function settledInkZones(zones: readonly InkZone[] | null): InkZone[] | null {
  return zones && zones.map((zone) => ({
    left: Math.round(zone.left),
    top: Math.round(zone.top),
    right: Math.round(zone.right),
    bottom: Math.round(zone.bottom),
  })).filter((zone) => [zone.left, zone.top, zone.right, zone.bottom].every(Number.isFinite)
    && zone.right > zone.left && zone.bottom > zone.top);
}

/** What the APK takes: `"null"` for anywhere, else a flat list of left, top, right, bottom (`"[]"` is nowhere). */
export function inkZonesMessage(zones: readonly InkZone[] | null): string {
  return JSON.stringify(zones && zones.flatMap((zone) => [zone.left, zone.top, zone.right, zone.bottom]));
}

/**
 * - `write`: the press is ink's.
 * - `board`: the press is the board's, which pans, or pinches with a second one.
 * - `ignore`: nobody's. A contact that lands while a stroke is being written, or a touch between two pen strokes:
 *   usually a resting palm. It neither ends the stroke nor moves the paper under it.
 */
export type InkPressRoute = "write" | "board" | "ignore";

/** How long the contacts on the board have lain still when a finger beside them means to write, not to pinch. */
export const RESTING_CONTACT_MS = 300;
/** A resting hand still wavers a little. */
export const RESTING_CONTACT_PX = 12;

/** A contact on the board: where it has been still, and since when. */
export interface BoardContact { x: number; y: number; at: number }

/** Follows a contact. Once it has gone further than a resting hand wavers, its rest begins anew where it is then. */
export function moveBoardContact(contact: BoardContact, x: number, y: number, now: number): void {
  if (Math.hypot(x - contact.x, y - contact.y) > RESTING_CONTACT_PX) Object.assign(contact, { x, y, at: now });
}

/** Whether everything that touches the board only rests there: a palm that landed before the writing finger. */
export function boardContactsRest(contacts: Iterable<BoardContact>, now: number): boolean {
  const all = [...contacts];
  return all.length > 0 && all.every((contact) => now - contact.at >= RESTING_CONTACT_MS);
}

export function routeInkPress(press: {
  inZone: boolean;
  pointerType: string;
  /** Whether a stroke is being written now, and whether with a pen. */
  writing: "none" | "pen" | "other";
  /** Whether the board is being dragged or pinched now. */
  boardGesture: boolean;
  /** Whether what holds the board only rests on it (`boardContactsRest`). */
  boardResting?: boolean;
  /** A touch while a pen is, or just was, in use. */
  palm?: boolean;
}): InkPressRoute {
  // A pen in a box writes whatever else touches the screen: the palm often lands before it.
  if (press.inZone && press.pointerType === "pen" && press.writing !== "pen") return "write";
  if (press.writing !== "none" || press.palm) return "ignore";
  if (!press.inZone || (press.boardGesture && !press.boardResting)) return "board";
  return "write";
}

/**
 * The zones the APK works with. It decides at touch-down, before the page hears of the touch, so it must never hold
 * the rectangles of a board that has moved on: it gets "nowhere" as soon as they change, and the new ones once they
 * have stood still for `settleMs`. A stationary board relocated by layout can publish its new bounds and boxes together.
 */
export class NativeInkZones {
  private sent?: string;
  private latest: string | undefined;
  private current: InkZone[] | null = null;
  private timer?: ReturnType<typeof setTimeout>;
  private retry?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly send: (message: string) => void,
    private readonly settleMs: number,
    private readonly onRecovery?: () => void,
  ) {}

  get delivered(): boolean { return this.sent !== undefined; }

  /** What the APK was last told, which is also what the page must decide a finger or pen press by. */
  get zones(): readonly InkZone[] | null { return this.current; }

  update(measured: readonly InkZone[] | null, immediate = false): void {
    const zones = settledInkZones(measured);
    this.publish(zones, inkZonesMessage(zones), immediate);
  }

  /** Validate a host projection before transferring ownership of the bridge. */
  prepare(measured: readonly InkZone[] | null, immediate: boolean): () => void {
    const zones = settledInkZones(measured);
    const message = inkZonesMessage(zones);
    return () => this.publish(zones, message, immediate);
  }

  private publish(zones: InkZone[] | null, message: string, immediate: boolean): void {
    if (!immediate && message === this.latest) {
      // Retry a failed block or final list without extending the quiet period.
      if (this.timer === undefined) this.tell(zones, message);
      else this.tell([]);
      return;
    }
    this.latest = message;
    this.stopTimer();
    if (immediate || !zones?.length) {
      this.tell(zones, message);
      return;
    }
    this.tell([]);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.tell(zones, message);
    }, this.settleMs);
  }

  /** Leaves the APK writing anywhere, as without zones. */
  dispose(): void {
    this.stopTimer();
    if (this.latest !== undefined) this.tell(null);
    clearTimeout(this.retry);
    this.latest = undefined;
    this.sent = undefined;
  }

  private stopTimer(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }

  private tell(zones: InkZone[] | null, message = inkZonesMessage(zones)): void {
    clearTimeout(this.retry);
    if (message === this.sent) return;
    try {
      this.send(message);
      this.sent = message;
      this.current = zones;
    } catch {
      // There may be no more frames on a stationary board. A newer message
      // or disposal cancels this retry.
      this.retry = setTimeout(() => {
        this.tell(zones, message);
        if (message === this.sent) this.onRecovery?.();
      }, this.settleMs);
    }
  }
}
