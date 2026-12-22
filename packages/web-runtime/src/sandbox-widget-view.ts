/**
 * The sandbox widget's card (decision 0048): the lesson's page in a sandboxed frame, a clear cover over it so the board
 * moves and is written on as over any card, and a button that lifts the cover for the learner to try the page.
 *
 * The frame is made once and never moved in the document: a frame that is moved starts again. The board's redraws only
 * send it the state it should show. The page is checked here before it runs, whoever wrote or stored it; a page that
 * is refused, does not answer in time or fails leaves the card its words: the title and what each state shows.
 */
import {
  SANDBOX_WIDGET_LIMITS, readSandboxWidgetMessage, sandboxWidgetDocument, sandboxWidgetStateMessage, type SandboxWidgetContent,
} from "../../core/src/sandbox-widget.js";
import { bindUi, ui } from "./ui-localization.js";

export interface SandboxWidgetViewContext {
  /** Whether this host runs widgets at all. Without it the card is its words. */
  enabled: boolean;
}

type Status = "checking" | "starting" | "ready" | "text";

/** Pages found good, by their text, so a card drawn again does not wait for the check. */
const checked = new Map<string, Promise<string | undefined>>();
const CHECKED_KEPT = 16;

/** Why a page may not run; `undefined` when it may. The parsers are loaded with the first widget. */
function refusal(content: SandboxWidgetContent): Promise<string | undefined> {
  const key = JSON.stringify([content.html, content.states.map((state) => state.name)]);
  const known = checked.get(key);
  if (known) return known;
  const result = import("../../core/src/sandbox-widget-check.js").then(({ checkSandboxWidget }) => {
    const [problem] = checkSandboxWidget(content);
    return problem && `${problem.rule}: ${problem.message}${problem.line ? ` (line ${problem.line})` : ""}`;
  });
  checked.set(key, result);
  // A check that could not be loaded is tried again with the next card.
  result.catch(() => checked.delete(key));
  if (checked.size > CHECKED_KEPT) checked.delete(checked.keys().next().value!);
  return result;
}

/** The frame a page runs in: its scripts, and nothing else of a page's rights. */
export function sandboxWidgetFrame(document: Document, html: string): HTMLIFrameElement {
  const frame = document.createElement("iframe");
  frame.className = "sandbox-widget-frame";
  frame.setAttribute("sandbox", "allow-scripts");
  frame.setAttribute("referrerpolicy", "no-referrer");
  frame.setAttribute("allow", "");
  frame.tabIndex = -1;
  frame.srcdoc = sandboxWidgetDocument(html);
  return frame;
}

class SandboxWidgetView {
  private readonly stage: HTMLElement;
  private readonly cover: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly button: HTMLButtonElement;
  private readonly host: Window;
  private frame?: HTMLIFrameElement;
  private status: Status = "checking";
  private trying = false;
  private readyTimer?: number;
  private sendFrame?: number;
  private loads = 0;
  private seq = 0;
  /** The state and progress last sent, so a redraw that changes neither (a pause, a pan) sends nothing. */
  private sent?: string;
  private disposed = false;

  constructor(private readonly card: HTMLElement, private content: SandboxWidgetContent) {
    const document = card.ownerDocument;
    this.host = document.defaultView!;
    const title = document.createElement("div");
    title.className = "node-title";
    title.textContent = content.title;
    this.stage = document.createElement("div");
    this.stage.className = "sandbox-widget-stage";
    this.cover = document.createElement("div");
    this.cover.className = "sandbox-widget-cover";
    this.bar = document.createElement("div");
    this.bar.className = "sandbox-widget-bar";
    this.button = document.createElement("button");
    this.button.type = "button";
    this.button.className = "sandbox-widget-try";
    this.button.hidden = true;
    this.button.addEventListener("click", () => this.setTrying(!this.trying));
    this.bar.append(this.button);
    this.stage.append(this.cover);
    card.replaceChildren(title, this.stage, this.bar);
    this.nameButton();
    this.setStatus("checking");
    void refusal(content).then((reason) => {
      if (this.disposed) return;
      if (reason) this.fail(`refused: ${reason}`);
      else this.start();
    }, () => { if (!this.disposed) this.fail("the check could not be loaded"); });
  }

  /** Whether this card can go on showing the content: the same page with the same states. */
  shows(content: SandboxWidgetContent): boolean {
    return content.html === this.content.html && content.title === this.content.title && JSON.stringify(content.states) === JSON.stringify(this.content.states);
  }

  update(content: SandboxWidgetContent): void {
    const changed = content.state !== this.content.state || content.progress !== this.content.progress;
    this.content = content;
    if (this.status === "text") { this.markCurrent(); return; }
    if (!changed) return;
    this.describe();
    // The lesson moves the picture: it is the lesson's again, whatever the learner had made of it.
    if (this.trying) this.setTrying(false);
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
  }

  private start(): void {
    const frame = sandboxWidgetFrame(this.card.ownerDocument, this.content.html);
    // The page as loaded once; a second load means it has gone somewhere else.
    frame.addEventListener("load", () => { this.loads += 1; if (this.loads > 1) this.fail("the page left its frame"); });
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
    // Answered once: a page that asked again and again would have made itself a clock.
    if (this.status !== "starting") return;
    this.host.clearTimeout(this.readyTimer);
    this.setStatus("ready");
    this.button.hidden = false;
    this.send();
  };

  /** One message a frame at most, with the latest state. */
  private scheduleSend(): void {
    if (this.status !== "ready" || this.sendFrame !== undefined) return;
    this.sendFrame = this.host.requestAnimationFrame(() => { this.sendFrame = undefined; this.send(); });
  }

  private send(again = false): void {
    if (this.status !== "ready") return;
    const key = JSON.stringify([this.content.state, this.content.progress]);
    if (!again && key === this.sent) return;
    this.sent = key;
    this.seq += 1;
    // The page has no origin to name; the message holds nothing but the state's name and its progress.
    this.frame!.contentWindow?.postMessage(sandboxWidgetStateMessage(this.seq, this.content), "*");
  }

  private setTrying(trying: boolean): void {
    if (trying === this.trying || (trying && this.status !== "ready")) return;
    this.trying = trying;
    this.card.classList.toggle("trying", trying);
    this.cover.hidden = trying;
    if (trying) {
      this.stage.dataset.ollBoardInput = "ignore";
      this.stage.dataset.ollInkInput = "ignore";
      this.frame!.tabIndex = 0;
    } else {
      delete this.stage.dataset.ollBoardInput;
      delete this.stage.dataset.ollInkInput;
      if (this.frame) {
        this.frame.tabIndex = -1;
        if (this.card.ownerDocument.activeElement === this.frame) this.frame.blur();
      }
      // Back to the lesson's picture, whatever the learner left.
      this.send(true);
    }
    this.nameButton();
  }

  private nameButton(): void {
    this.button.setAttribute("aria-pressed", String(this.trying));
    bindUi(this.card, this.button, "sandbox-widget", () => { this.button.textContent = ui(this.card, this.trying ? "完成" : "试一试"); });
  }

  private shown(): string {
    return this.content.states.find((state) => state.name === this.content.state)?.shows ?? "";
  }

  /** The picture in words, for a screen reader. */
  private describe(): void {
    if (this.frame) this.frame.title = [this.content.title, this.shown()].filter(Boolean).join(" · ");
  }

  private stop(): void {
    this.host.removeEventListener("message", this.hear);
    this.host.clearTimeout(this.readyTimer);
    if (this.sendFrame !== undefined) this.host.cancelAnimationFrame(this.sendFrame);
    this.sendFrame = undefined;
    // Out of the document, the page stops.
    this.frame?.remove();
    this.frame = undefined;
  }

  /** The card's words in place of its picture, at the same size. */
  private fail(reason: string): void {
    if (this.status === "text") return;
    if (this.trying) this.setTrying(false);
    this.stop();
    this.setStatus("text");
    this.card.dataset.widgetReason = reason;
    this.button.hidden = true;
    this.stage.remove();
    this.bar.remove();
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

const views = new WeakMap<HTMLElement, SandboxWidgetView>();

/** Draws the card or brings it to the content's state, its frame kept. */
export function syncSandboxWidget(card: HTMLElement, content: SandboxWidgetContent, context: SandboxWidgetViewContext): void {
  if (!context.enabled) {
    disposeSandboxWidget(card);
    const title = card.ownerDocument.createElement("div");
    title.className = "node-title";
    title.textContent = content.title;
    card.replaceChildren(title, wordsOf(card.ownerDocument, content));
    markCurrentState(card, content.state);
    card.dataset.widgetStatus = "text";
    card.dataset.widgetReason = "this host does not run widgets";
    return;
  }
  const view = views.get(card);
  if (view?.shows(content)) { view.update(content); return; }
  disposeSandboxWidget(card);
  views.set(card, new SandboxWidgetView(card, content));
}

export function disposeSandboxWidget(card: HTMLElement): void {
  views.get(card)?.dispose();
  views.delete(card);
}
