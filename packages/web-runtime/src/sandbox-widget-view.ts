/**
 * The sandbox widget's card (decision 0048). The ready page owns its stage during navigation.
 * A transparent cover gives the stage back to the board while another tool owns input.
 *
 * The frame is made once and never moved in the document: a frame that is moved starts again. The board's redraws only
 * send it the state it should show. The page is checked here before it runs, whoever wrote or stored it; a page that
 * is refused, does not answer in time or fails leaves the card its words: the title and what each state shows.
 */
import {
  SANDBOX_WIDGET_LIMITS, readSandboxWidgetMessage, sandboxWidgetStateMessage, type SandboxWidgetContent,
} from "../../core/src/sandbox-widget.js";
import { bindUi, ui } from "./ui-localization.js";

export interface SandboxWidgetViewContext {
  /** A node id can be reused on a different board. */
  boardId?: string;
  /** Whether this host runs widgets at all. Without it the card is its words. */
  enabled: boolean;
  atCapacity?: boolean;
  navigating?: boolean;
  /** Temporarily cover the frame without ending an ongoing replay. */
  gestureActive?: boolean;
}

type Status = "checking" | "starting" | "ready" | "text";
const replayMs = { brief: 1_800, normal: 3_200, extended: 5_400 };
const requestCooldownMs = 300;

/** Share checks by immutable page and state names. Timeouts and load errors can be retried. */
type Preparation = Promise<{ reason: string } | { srcdoc: string }>;
const checked = new Map<string, Preparation>();

class CheckTimeout extends Error {}

function prepare(content: SandboxWidgetContent, host: Window): Preparation {
  const html = content.html;
  if (html.length > SANDBOX_WIDGET_LIMITS.htmlBytes) return Promise.resolve({ reason: "oversized page" });
  const states = content.states.map(({ name, shows }) => ({ name, shows }));
  const key = JSON.stringify([html, states.map((state) => state.name)]);
  const known = checked.get(key);
  if (known) return known;
  const deadline = performance.now() + SANDBOX_WIDGET_LIMITS.checkMs;
  let timer: number;
  const timeout = new Promise<never>((_, reject) => {
    timer = host.setTimeout(() => reject(new CheckTimeout()), SANDBOX_WIDGET_LIMITS.checkMs);
  });
  const load = import("../../core/src/sandbox-widget-check.js").then(({ prepareSandboxWidget }) => {
    if (performance.now() >= deadline) throw new CheckTimeout();
    return prepareSandboxWidget({ html, states });
  });
  // A synchronous pass can return after the deadline before the timer gets a turn.
  const result = Promise.race([load, timeout]).then((answer) => {
    if (performance.now() >= deadline) throw new CheckTimeout();
    return answer;
  }).finally(() => host.clearTimeout(timer));
  checked.set(key, result);
  result.catch(() => { if (checked.get(key) === result) checked.delete(key); });
  if (checked.size > 16) checked.delete(checked.keys().next().value!);
  return result;
}

// A host may reuse and mutate the same object between renders. Copy metadata once per page.
function snapshotContent(content: SandboxWidgetContent): SandboxWidgetContent {
  return { ...content, states: content.states.map(({ name, shows }) => ({ name, shows })) };
}

function samePage(a: SandboxWidgetContent, b: SandboxWidgetContent): boolean {
  return a.html === b.html && a.title === b.title && a.states.length === b.states.length &&
    a.states.every((state, i) => state.name === b.states[i]?.name && state.shows === b.states[i]?.shows);
}

/** The frame a page runs in: its scripts, and nothing else of a page's rights. */
export function sandboxWidgetFrame(document: Document, srcdoc: string): HTMLIFrameElement {
  const frame = document.createElement("iframe");
  frame.className = "sandbox-widget-frame";
  frame.setAttribute("sandbox", "allow-scripts");
  frame.setAttribute("referrerpolicy", "no-referrer");
  frame.setAttribute("allow", "");
  frame.tabIndex = -1;
  frame.srcdoc = srcdoc;
  return frame;
}

class SandboxWidgetView {
  private readonly replayButton: HTMLButtonElement;
  private readonly unbindReplay: () => void;
  private readonly stage: HTMLElement;
  private readonly cover: HTMLElement;
  private readonly host: Window;
  private frame?: HTMLIFrameElement;
  private status: Status = "checking";
  private readyTimer?: number;
  private sendFrame?: number;
  private replay?: { start?: number; duration: number };
  private lastStart = -Infinity;
  private loads = 0;
  private seq = 0;
  /** The state and progress last sent, so a redraw that changes neither (a pause, a pan) sends nothing. */
  private sent?: string;
  private disposed = false;

  constructor(private readonly card: HTMLElement, private readonly content: SandboxWidgetContent, private direct: boolean,
    private readonly boardId?: string) {
    const document = card.ownerDocument;
    this.host = document.defaultView!;
    const header = document.createElement("div");
    header.className = "sandbox-widget-header";
    const title = document.createElement("div");
    title.className = "node-title";
    title.textContent = content.title;
    const button = document.createElement("button");
    this.replayButton = button;
    button.type = "button";
    button.className = "sandbox-widget-replay";
    button.hidden = true;
    button.dataset.ollBoardInput = "ignore";
    button.dataset.ollInkInput = "ignore";
    button.addEventListener("pointerdown", event => event.stopPropagation());
    button.addEventListener("click", event => {
      event.stopPropagation();
      if (this.replay) this.stopReplay();
      else this.startReplay();
    });
    this.unbindReplay = bindUi(card, button, "text", this.labelReplay);
    header.append(title, button);
    this.stage = document.createElement("div");
    this.stage.className = "sandbox-widget-stage";
    this.cover = document.createElement("div");
    this.cover.className = "sandbox-widget-cover";
    this.stage.append(this.cover);
    card.replaceChildren(header, this.stage);
    this.setStatus("checking");
    void this.initialize();
  }

  private async initialize(): Promise<void> {
    try {
      const result = await prepare(this.content, this.host);
      if (this.disposed || this.status !== "checking") return;
      if ("reason" in result) this.fail("refused: " + result.reason);
      else this.start(result.srcdoc);
    } catch (error) {
      this.fail(error instanceof CheckTimeout ? "check timed out" : "could not check or start the page");
    }
  }

  /** Only redraws of the same board may keep a live frame and its replay. */
  shows(content: SandboxWidgetContent, boardId?: string): boolean {
    return boardId === this.boardId && samePage(content, this.content);
  }

  update(content: SandboxWidgetContent): void {
    const stateChanged = content.state !== this.content.state;
    const changed = stateChanged || content.progress !== this.content.progress;
    this.content.state = content.state;
    this.content.progress = content.progress;
    if (this.status === "text") { if (stateChanged) this.markCurrent(); return; }
    if (!changed) return;
    // The pending frame, if any, will send the new lesson sample instead.
    this.clearReplay();
    const disabled = !this.lessonSettled;
    if (this.replayButton.disabled !== disabled) this.replayButton.disabled = disabled;
    if (stateChanged) this.describe();
    this.scheduleSend();
  }

  dispose(): void {
    this.disposed = true;
    this.stop();
    delete this.card.dataset.widgetStatus;
    delete this.card.dataset.widgetReason;
  }

  private setStatus(status: Status): void {
    this.status = status;
    this.card.dataset.widgetStatus = status;
    if (status !== "text") delete this.card.dataset.widgetReason;
  }

  private readonly loaded = (): void => {
    if (this.frame && ++this.loads > 1) this.fail("the page left its frame");
  };

  private start(srcdoc: string): void {
    const frame = sandboxWidgetFrame(this.card.ownerDocument, srcdoc);
    // The page as loaded once; a second load means it has gone somewhere else.
    frame.addEventListener("load", this.loaded);
    this.frame = frame;
    this.describe();
    this.setStatus("starting");
    this.host.addEventListener("message", this.hear);
    this.readyTimer = this.host.setTimeout(() => this.fail("not ready in time"), SANDBOX_WIDGET_LIMITS.readyMs);
    this.stage.prepend(frame);
  }

  private readonly hear = (event: MessageEvent): void => {
    // Only this card's own frame, whose page has no origin; any other page may post to the lesson's window too.
    if (!this.frame || event.source !== this.frame.contentWindow || event.origin !== "null") return;
    const message = readSandboxWidgetMessage(event.data);
    if (!message) return;
    if (message.type === "oll:error") { this.fail(`error: ${message.message}`); return; }
    if (message.type === "oll:play") {
      // Focus alone can last forever. Require a recent browser gesture too, so replies
      // to oll:state cannot keep restarting the clock after the learner walks away.
      if (this.card.ownerDocument.activeElement !== this.frame || !this.host.navigator.userActivation?.isActive
        || this.host.performance.now() - this.lastStart < requestCooldownMs) return;
      this.startReplay(message.duration);
      return;
    }
    // Answered once: a page that asked again and again would have made itself a clock.
    if (this.status !== "starting") return;
    this.host.clearTimeout(this.readyTimer);
    this.setStatus("ready");
    this.card.ownerDocument.addEventListener("visibilitychange", this.visibilityChanged);
    this.replayButton.disabled = !this.lessonSettled;
    // Post the initial state before the learner can reach the controls.
    this.send();
    this.syncInput();
  };

  private readonly labelReplay = (): void => {
    this.replayButton.textContent = ui(this.card, this.replay ? "停止" : "演示");
    this.replayButton.dataset.playing = String(!!this.replay);
  };

  private get lessonSettled(): boolean { return (this.content.progress ?? 1) >= 1; }

  private startReplay(duration: keyof typeof replayMs = "normal"): void {
    if (this.status !== "ready" || !this.direct || this.card.ownerDocument.hidden || !this.lessonSettled) return;
    this.lastStart = this.host.performance.now();
    this.replay = { duration: replayMs[duration] };
    this.labelReplay();
    this.scheduleSend();
  }

  private clearReplay(): void {
    if (!this.replay) return;
    this.replay = undefined;
    this.labelReplay();
  }

  private stopReplay(): void {
    if (!this.replay) return;
    this.clearReplay();
    this.scheduleSend();
  }

  private readonly visibilityChanged = (): void => {
    if (this.card.ownerDocument.hidden) this.stopReplay();
  };

  /** Lesson updates and local replay share a single pending frame. Restarting replaces only the sweep. */
  private scheduleSend(): void {
    if (this.status !== "ready" || this.sendFrame !== undefined) return;
    this.sendFrame = this.host.requestAnimationFrame(now => {
      this.sendFrame = undefined;
      if (!this.replay) return this.send();
      this.replay.start ??= now;
      const progress = Math.min(1, (now - this.replay.start) / this.replay.duration);
      this.send(progress);
      if (progress === 1) this.clearReplay();
      else this.scheduleSend();
    });
  }

  private cancelSend(): void {
    if (this.sendFrame !== undefined) this.host.cancelAnimationFrame(this.sendFrame);
    this.sendFrame = undefined;
  }

  private send(progress = this.content.progress ?? 1): void {
    if (this.status !== "ready") return;
    const state = this.content.state;
    const key = JSON.stringify([state, progress]);
    if (key === this.sent) return;
    this.sent = key;
    this.seq += 1;
    // The page has no origin to name; the message holds nothing but the state's name and its progress.
    this.frame!.contentWindow?.postMessage(sandboxWidgetStateMessage(this.seq, { state, progress }), "*");
  }

  setNavigating(navigating: boolean, gestureActive = false): void {
    this.direct = navigating && !gestureActive;
    if (!navigating) this.stopReplay();
    this.syncInput();
  }

  private syncInput(): void {
    if (this.frame && this.status === "ready") {
      const hidden = !this.direct;
      if (this.replayButton.hidden !== hidden) this.replayButton.hidden = hidden;
      setWidgetStageInput(this.stage, this.cover, this.frame, this.direct);
    }
  }

  private shown(): string {
    return this.content.states.find((state) => state.name === this.content.state)?.shows ?? "";
  }

  /** The picture in words, for a screen reader. */
  private describe(): void {
    if (this.frame) this.frame.title = [this.content.title, this.shown()].filter(Boolean).join(" · ");
  }

  private stop(): void {
    this.clearReplay();
    this.cancelSend();
    this.setNavigating(false);
    this.card.ownerDocument.removeEventListener("visibilitychange", this.visibilityChanged);
    this.unbindReplay();
    this.replayButton.remove();
    this.host.removeEventListener("message", this.hear);
    this.host.clearTimeout(this.readyTimer);
    // Out of the document, the page stops.
    this.frame?.removeEventListener("load", this.loaded);
    this.frame?.remove();
    this.frame = undefined;
  }

  /** The card's words in place of its picture, at the same size. */
  private fail(reason: string): void {
    if (this.disposed || this.status === "text") return;
    this.stop();
    this.setStatus("text");
    this.card.dataset.widgetReason = reason;
    this.stage.remove();
    this.card.append(wordsOf(this.card.ownerDocument, this.content));
    this.markCurrent();
  }

  private markCurrent(): void { markCurrentState(this.card, this.content.state); }
}

function wordsOf(document: Document, content: SandboxWidgetContent): HTMLElement {
  const list = document.createElement("ul");
  list.className = "sandbox-widget-words";
  for (const state of content.states) {
    const item = document.createElement("li");
    item.dataset.state = state.name;
    item.textContent = state.shows;
    list.append(item);
  }
  return list;
}

function markCurrentState(card: HTMLElement, state: string): void {
  for (const item of card.querySelectorAll<HTMLElement>(".sandbox-widget-words > li")) {
    if (item.dataset.state === state) item.setAttribute("aria-current", "true");
    else item.removeAttribute("aria-current");
  }
}

const words = new WeakMap<HTMLElement, SandboxWidgetContent>();
const views = new WeakMap<HTMLElement, SandboxWidgetView>();

/** The stage and replay control opt out. The title and card padding remain board pan targets. */
export function setWidgetStageInput(stage: HTMLElement, cover: HTMLElement, frame: HTMLIFrameElement, direct: boolean): void {
  if (cover.hidden === direct) return;
  cover.hidden = direct;
  frame.tabIndex = direct ? 0 : -1;
  if (direct) {
    stage.dataset.ollBoardInput = "ignore";
    stage.dataset.ollInkInput = "ignore";
  } else {
    delete stage.dataset.ollBoardInput;
    delete stage.dataset.ollInkInput;
    if (stage.ownerDocument.activeElement === frame) frame.blur();
  }
  stage.dispatchEvent(new Event("oll-ink-exclusions-changed", { bubbles: true }));
}

/** Ownership can change without a redraw, including while the page is loading. */
export function setSandboxWidgetNavigating(card: HTMLElement, navigating: boolean, gestureActive = false): void {
  views.get(card)?.setNavigating(navigating, gestureActive);
}

/** Draws the card or brings it to the content's state, its frame kept. */
export function syncSandboxWidget(card: HTMLElement, content: SandboxWidgetContent, context: SandboxWidgetViewContext): void {
  // A host can also supply a board directly, without passing through canonical replay.
  if (!content || !Array.isArray(content.states) || content.states.length < SANDBOX_WIDGET_LIMITS.minStates ||
      content.states.length > SANDBOX_WIDGET_LIMITS.maxStates || typeof content.html !== "string" ||
      !content.states.every((state) => typeof state?.name === "string" && typeof state?.shows === "string")) {
    disposeSandboxWidget(card);
    card.textContent = typeof content?.title === "string" ? content.title : "";
    card.dataset.widgetStatus = "text";
    card.dataset.widgetReason = "invalid widget content";
    return;
  }
  if (!context.enabled) {
    const cached = words.get(card);
    const reason = context.atCapacity ? "live widget limit" : "this host does not run widgets";
    if (cached && samePage(content, cached)) {
      if (cached.state !== content.state) markCurrentState(card, content.state);
      if (card.dataset.widgetReason !== reason) card.dataset.widgetReason = reason;
      cached.state = content.state;
      cached.progress = content.progress;
      return;
    }
    disposeSandboxWidget(card);
    words.set(card, snapshotContent(content));
    const title = card.ownerDocument.createElement("div");
    title.className = "node-title";
    title.textContent = content.title;
    card.replaceChildren(title, wordsOf(card.ownerDocument, content));
    markCurrentState(card, content.state);
    card.dataset.widgetStatus = "text";
    card.dataset.widgetReason = reason;
    return;
  }
  const view = views.get(card);
  const navigating = context.navigating ?? true;
  if (view?.shows(content, context.boardId)) {
    view.update(content);
    view.setNavigating(navigating, context.gestureActive);
    return;
  }
  disposeSandboxWidget(card);
  views.set(card, new SandboxWidgetView(card, snapshotContent(content), navigating && !context.gestureActive, context.boardId));
}

export function disposeSandboxWidget(card: HTMLElement): void {
  views.get(card)?.dispose();
  views.delete(card);
  words.delete(card);
  delete card.dataset.widgetStatus;
  delete card.dataset.widgetReason;
}
