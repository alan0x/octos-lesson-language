import {
  BaseTool,
  Color4,
  Stroke,
  Editor,
  EditorEventType,
  Erase,
  EraserTool,
  getLocalizationTable,
  isRestylableComponent,
  Mat33,
  PanZoomTool,
  PasteHandler,
  PenTool,
  Pointer,
  PointerDevice,
  Rect2,
  InputEvtType,
  SelectAllShortcutHandler,
  SelectionMode,
  SelectionTool,
  SVGRenderer,
  ToolSwitcherShortcut,
  UndoRedoShortcut,
  uniteCommands,
  Vec2,
  __js_draw__version,
  type AbstractComponent,
  type Command,
} from "js-draw";
import type {
  CameraSnapshot,
  InfiniteBoardView,
  StudentInputMethod,
} from "../../web-runtime/src/index.js";
import {
  LocalInkDocumentStore,
  InkRuntimeError,
  assertInkDocumentIntegrity,
  createInkDocumentRecord,
  readInkDocumentForMerge,
  type InkDocumentRecord,
  type InkDocumentStore,
} from "./persistence.js";
import { ProvisionalStrokes, type ProvisionalCommand } from "./provisional-stroke.js";
import { closeEditor, mountEditor } from "./editor-lifetime.js";
import { inkInputTargetsInteractiveUi } from "./input-routing.js";
import { coalescedPointerSamples } from "./pointer-samples.js";
import { applyInkKeyboardPolicy } from "./keyboard-policy.js";
import { shouldIgnoreTouchForPalmRejection } from "./palm-rejection.js";
import {
  shouldArbitrateTouchMarquee,
  TOUCH_MARQUEE_HOLD_MS,
  TouchMarqueeArbiter,
  type TouchMarqueeActivation,
} from "./touch-marquee.js";
import { createInkSelectionSnapshot } from "./selection.js";
import {
  assignPersistentInkComponentIds,
  ensurePersistentInkComponentIds,
  hasPersistentInkComponentId,
  markAiInkComponent,
  stampInkComponentsDrawnAt,
} from "./component-identity.js";
import {
  INK_SELECTION_FORMAT_VERSION,
  AI_INK_SELECTION_FORMAT_VERSION,
  inkSelectionPathRegion,
  inkSelectionRectangleRegion,
  inkSelectionSourceExists,
  type InkSelectionBounds,
  type InkSelectionPoint,
  type InkSelectionRegion,
  type InkSelectionSnapshot,
} from "./selection-record.js";
import {
  restrictSelectionToTranslation,
  type SelectionToolAccess,
} from "./selection-lock.js";
import { planInkVectorUpdate } from "./vector-update.js";
import { boardContactsRest, insideInkZones, moveBoardContact, NativeInkZones, routeInkPress, type BoardContact, type InkPressRoute, type InkZone } from "./ink-zones.js";
import { collectNativeInkExclusionRects } from "./native-ink-exclusion.js";
import { NativeInkPresses, type InkCamera, type NativePress } from "./native-ink-presses.js";
import { smoothedInkPathData } from "./native-ink-path.js";
import { InkContentGeometryCache } from "./content-geometry-cache.js";

import { readAiWritingRecords, writeAiWritingRecords, type AiWritingRecord } from "./ai-writing-record.js";

export type InkMode = "navigate" | "draw" | "erase" | "select";
export type InkSelectionMode = "rectangle" | "lasso";

export interface InkRuntimeState {
  mode: InkMode;
  component_count: number;
  selected_count: number;
  /** Changes whenever the selected components change, even when the count is unchanged. */
  selection_revision: number;
  /** Changes only when durable ink content changes. */
  content_revision: number;
  /** Board-coordinate bounds occupied by all student ink. */
  content_bounds?: InkSelectionBounds | null;
  /**
   * Nearby strokes coalesced into independent occupied areas. This is layout
   * metadata only: the saved ink document remains one global SVG.
   */
  content_bounds_list?: InkSelectionBounds[];
  pen_color: string;
  selection_color: string | null;
  selection_input: StudentInputMethod;
  selection_mode: InkSelectionMode;
  selection_transform_enabled: boolean;
  document_version: number;
  saved: boolean;
}

export interface InkVectorComponent {
  id: string;
  z_index: number;
  element: SVGGElement;
}

export type InkVectorUpdate = {
  kind: "full" | "delta";
  revision: number;
  upsert: InkVectorComponent[];
  remove_ids: string[];
  root?: SVGSVGElement;
};

export interface MountInkRuntimeOptions {
  board: InfiniteBoardView;
  viewport: HTMLElement;
  storageKey: string;
  documentId: string;
  locale?: string;
  store?: InkDocumentStore;
  autosaveDelayMs?: number;
  /**
   * `hold` preserves touch pan while selecting; `direct` gives the selection
   * tool the first touch immediately. Large touch whiteboards should use
   * `direct` so a drag starts a marquee without a long press.
   */
  touchMarqueeActivation?: TouchMarqueeActivation;
  /**
   * Where the learner may write now, in viewport CSS px (`clientX`/`clientY`); `null` for anywhere, which is also what
   * leaving it out means. While drawing or erasing, a press outside every zone is the board's: one pointer pans it and
   * two pinch it, with a pen, a finger or a mouse. A contact that lands while a stroke is being written is ignored,
   * and a hand that already rests on the board does not keep a pen or a finger in a zone from writing.
   * While the answer is `null` input is routed as if the option were left out.
   * It is asked at every press and camera frame; call `refreshInkZones()` when the zones change for another reason.
   */
  inkZones?: (snapshot: CameraSnapshot) => readonly InkZone[] | null;
  /**
   * Opt in while an external surface shows active and committed ink. Camera
   * projection and native capture stay live. The editor catches up on arrival
   * or synchronously before any interaction that needs its canvas.
   */
  deferHiddenEditorRender?: () => boolean;
}

interface NativeInkSample {
  x: number;
  y: number;
  pressure?: number;
  time?: number;
}

interface NativeInkBatch {
  pointerId?: number;
  action?: "down" | "move" | "up" | "cancel";
  pointerType?: string;
  points?: NativeInkSample[];
}

interface NativeInkBridge {
  configure(
    enabled: boolean,
    left: number,
    top: number,
    right: number,
    bottom: number,
    pixelRatio: number,
    color: string,
    width: number,
  ): void;
  cancel(pointerId: number): void;
  acknowledge(pointerId: number): void;
  /** JSON array of flattened CSS-px rectangles; absent on older APKs. */
  setExclusionRects?(rects: string): void;
  /** JSON: flattened CSS-px rectangles a stroke may start in, or `null` for anywhere; absent on older APKs. */
  setInkZones?(zones: string): void;
}

/** Throttle for re-measuring controls that native ink must not draw over, and how long zones stand still first. */
const NATIVE_INK_EXCLUSION_REFRESH_MS = 120;
/** How long a stroke of the APK waits for the page's own event of the same touch before it is judged by itself. */
const NATIVE_INK_PRESS_WAIT_MS = 150;
/** And how long that event may still come and take the stroke back. */
const NATIVE_INK_UNHEARD_MS = 2000;

type NativeInkWindow = Window & {
  OctosNativeInk?: NativeInkBridge;
  __octosNativeInkBatch?: (batch: NativeInkBatch) => void;
};

interface NativeInkPointer {
  points: Array<{ x: number; y: number; pressure: number; time: number }>;
  pointerType: "pen" | "touch";
  first: NativeInkSample;
  /** When it came, by the page's clock. */
  at: number;
  /** The page's event of the same touch. */
  press?: NativePress;
  /** Until that event has come: what was drawn meanwhile, and whether the stroke has ended. */
  waiting?: { samples: NativeInkSample[]; ended: boolean; timer: ReturnType<typeof setTimeout> };
}

function boardPointUnder(point: { x: number; y: number }, camera: InkCamera): { x: number; y: number } {
  return { x: (point.x - camera.panX) / camera.scale, y: (point.y - camera.panY) / camera.scale };
}

interface InkExport {
  readonly documentId: string;
  readonly revision: number;
  readonly metadataRevision: number;
  readonly svg: string;
  readonly containsAiWriting: boolean;
}

// js-draw pushes history (and emits CommandDone) before async apply finishes.
// Observe the actual result, including commands dispatched by the selection tool.
class InkEditor extends Editor {
  readonly loadedComponents = new WeakSet<AbstractComponent>();

  private loadingDocument = false;

  // Restore and merge may have been accepted before shutdown, while their
  // storage reads were still pending. js-draw calls loadFrom synchronously.
  loadDocument(svg: string, sanitize = false): Promise<void> {
    this.loadingDocument = true;
    try { return this.loadFromSVG(svg, sanitize); }
    finally { this.loadingDocument = false; }
  }

  private yieldToBrowser(): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, 0));
  }

  // js-draw 1.33 waits on an animation frame between chunks, even for undo.
  // Keep the same order and progress UI without depending on a visible tab.
  override async asyncApplyOrUnapplyCommands(commands: Command[], apply: boolean, chunkSize: number): Promise<void> {
    if (commands.length <= chunkSize) return super.asyncApplyOrUnapplyCommands(commands, apply, chunkSize);
    this.display.setDraftMode(true);
    try {
      for (let i = 0; i < commands.length; i += chunkSize) {
        this.showLoadingWarning(i / commands.length);
        for (const command of commands.slice(i, i + chunkSize)) {
          const result = apply ? command.apply(this) : command.unapply(this);
          if (result) await result;
        }
        if (i + chunkSize < commands.length) {
          if (this.acceptingPaste && !document.hidden) void this.queueRerender();
          await this.yieldToBrowser();
        }
      }
    } finally {
      this.display.setDraftMode(false);
      this.hideLoadingWarning();
    }
  }

  // Keep js-draw's import, background and viewport handling, but supply a
  // progress callback that can yield even when no display frames are produced.
  override loadFrom(loader: Parameters<Editor["loadFrom"]>[0]): Promise<void> {
    if (!this.acceptingPaste && !this.loadingDocument) return Promise.resolve();
    const task = super.loadFrom({
      start: (add, _progress, bounds) => loader.start(component => {
        this.loadedComponents.add(component);
        return add(component);
      }, (count, total) => {
        if (count % 500 !== 0) return;
        this.showLoadingWarning(count / total);
        return this.yieldToBrowser();
      }, bounds),
    });
    return this.loadingDocument ? task : this.trackPaste(task);
  }

  onEdit?: (command: Command, result: void | Promise<void>) => void | Promise<void>;

  // ClipboardHandler finishes reading before PasteHandler finishes importing.
  // Track both lifetimes, including imports that dispatch after closing starts.
  readonly pastes = new Set<Promise<unknown>>();
  private readonly pasteComponents = new WeakSet<AbstractComponent[]>();
  acceptingPaste = true;

  private trackPaste<T>(task: Promise<T>): Promise<T> {
    const pending = task.finally(() => this.pastes.delete(pending));
    this.pastes.add(pending);
    return pending;
  }

  protected override handlePaste(event: DragEvent | ClipboardEvent): Promise<boolean | undefined> {
    return this.acceptingPaste ? this.trackPaste(super.handlePaste(event)) : Promise.resolve(false);
  }

  // The selection menu creates its own ClipboardHandler. Its clipboardApi
  // hook runs before the first await, independently of focus and handlePaste.
  // Dispatch here so decoding stays inside the tracked read. Return no data
  // for the handler to decode a second time after the operation completes.
  readClipboard(): Promise<Map<string, Blob | string>> {
    if (!this.acceptingPaste) return Promise.resolve(new Map());
    return this.trackPaste(this.pasteClipboardItems()).catch(error => {
      // A failed read must not open a new modal on a retiring editor.
      if (this.acceptingPaste) throw error;
    }).then(() => new Map());
  }

  private async pasteClipboardItems(): Promise<void> {
    const items = await navigator.clipboard.read();
    for (const mime of ["image/svg+xml", "text/html", "image/png", "image/jpeg", "text/plain"]) {
      for (const item of items) {
        if (!item.types.includes(mime)) continue;
        const blob = await item.getType(mime);
        const data = mime === "image/png" || mime === "image/jpeg"
          ? await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(reader.error);
            reader.onabort = () => reject(new Error("Clipboard read aborted"));
            reader.readAsDataURL(blob);
          })
          : await blob.text();
        if (data && this.toolController.dispatchInputEvent({ kind: InputEvtType.PasteEvent, mime, data })) return;
      }
    }
  }

  private copyEvent?: Event;
  readonly copying = (event: Event): void => {
    this.copyEvent = event;
    setTimeout(() => { if (this.copyEvent === event) this.copyEvent = undefined; }, 0);
  };

  // Keep js-draw's own ClipboardItem filtering and copy-to-event fallback
  // for the entire synchronous dispatch, including the retry dialog.
  override getCurrentSettings(): ReturnType<Editor["getCurrentSettings"]> {
    const settings = super.getCurrentSettings();
    return this.copyEvent?.eventPhase ? { ...settings, clipboardApi: null } : settings;
  }

  trackPasteImports(): void {
    const root = this.getRootElement();
    root.addEventListener("dragstart", this.copying, true);

    // The retry dialog installs its own ClipboardHandler before focusing the
    // textarea. Track the whole read (including file decoding) and don't let
    // the same paste bubble to the editor a second time.
    const retries = new WeakSet<HTMLTextAreaElement>();
    root.addEventListener("focusin", ({ target }) => {
      if (!(target instanceof HTMLTextAreaElement) || !target.closest(".clipboard-error-dialog")
        || retries.has(target)) return;
      retries.add(target);
      const paste = target.onpaste, drop = target.ondrop;
      const retry = (event: ClipboardEvent | DragEvent) => {
        event.preventDefault();
        event.stopPropagation();
        if (!this.acceptingPaste) return;
        const task = event instanceof ClipboardEvent ? paste?.call(target, event) : drop?.call(target, event);
        // A failed retry leaves the dialog open for another attempt.
        return this.trackPaste(Promise.resolve(task)).catch(() => undefined);
      };
      target.onpaste = target.ondrop = retry;
    });

    // In the pinned js-draw 1.33, onPaste returns a boolean immediately
    // and only calls onComplete on success. Observe the import promises
    // themselves so a rejected import cannot leave teardown waiting.
    const methods = ["doSVGPaste", "doTextPaste", "doImagePaste"] as const;
    for (const handler of this.toolController.getMatchingTools(PasteHandler)) {
      const imports = handler as unknown as Record<typeof methods[number], (data: string) => Promise<void>> & {
        addComponentsFromPaste(components: AbstractComponent[]): Promise<void>;
      };
      const add = imports.addComponentsFromPaste.bind(handler);
      imports.addComponentsFromPaste = components => {
        this.pasteComponents.add(components);
        return add(components);
      };
      for (const method of methods) {
        const run = imports[method].bind(handler);
        imports[method] = data => this.acceptingPaste || this.pastes.size
          ? this.trackPaste(run(data)) : Promise.resolve();
      }
    }
  }

  override addAndCenterComponents(...args: Parameters<Editor["addAndCenterComponents"]>): Promise<void> {
    const accepted = this.pasteComponents.delete(args[0]);
    if (!this.acceptingPaste && !accepted) return Promise.resolve();
    return this.trackPaste(super.addAndCenterComponents(...args));
  }

  override remove(): void {
    // js-draw 1.33 does not cancel ScrollbarTool's three-second fade on
    // removal. Its callback otherwise retains the entire detached editor.
    for (const tool of this.toolController.getMatchingTools(BaseTool as new () => BaseTool)) {
      if (tool.description === "scrollbar" && "fadeOutTimeout" in tool && typeof tool.fadeOutTimeout === "number") {
        window.clearTimeout(tool.fadeOutTimeout);
      }
    }
    super.remove();
  }

  override dispatchNoAnnounce(command: Command, addToHistory = false): void | Promise<void> {
    const result = super.dispatchNoAnnounce(command, addToHistory);
    return addToHistory && this.onEdit ? this.onEdit(command, result) : result;
  }
}

function gestureBarrier() {
  let finish!: () => void;
  const done = new Promise<void>(resolve => { finish = resolve; });
  return { done, finish };
}

// Mounts can briefly overlap during a host handoff.
const nativeOwners = new WeakMap<Window, InkRuntime>();
const writers = new Map<string, InkRuntime>();
const inputOwners = new WeakMap<InfiniteBoardView, InkRuntime>();

export class InkRuntime {
  /** The saved model has loaded. A hidden editor may paint later. */
  readonly ready: Promise<void>;
  private mounted?: {
    options: MountInkRuntimeOptions;
    host: HTMLElement;
    editor: InkEditor;
    disconnectClipboard: () => void;
    dispose: () => void;
  };
  private get editor(): InkEditor { return this.mounted!.editor; }
  private get host(): HTMLElement { return this.mounted!.host; }
  private get options(): MountInkRuntimeOptions { return this.mounted!.options; }
  private readonly editorSubscriptions: Array<{ remove(): void }> = [];
  private modeValue: InkMode = "navigate";
  private selectedComponents: AbstractComponent[] = [];
  private selectionRevision = 0;
  private penColor = "#176b62";
  private selectionInput: StudentInputMethod = "unknown";
  private selectionMode: InkSelectionMode = "rectangle";
  private selectionTransformEnabled = false;
  private selectionRegionValid = false;
  private documentVersion = 0;
  private savedSvg = "";
  private aiWritingRecords: AiWritingRecord[] = [];
  private changeRevision = 0;
  private savedChangeRevision = 0;
  private metadataRevision = 0;
  private savedMetadataRevision = 0;
  private exported?: InkExport;
  private readonly pendingEdits = new Set<Promise<void>>();
  private eraseGesture?: ReturnType<typeof gestureBarrier>;
  private selectionDrag?: ReturnType<typeof gestureBarrier>;
  private saving?: InkExport;
  private vectorComponentRefs: Map<string, AbstractComponent> | null = null;
  private vectorRevision = -1;
  private readonly contentGeometryCache = new InkContentGeometryCache();
  private saveTimer?: ReturnType<typeof setTimeout>;
  private readonly deferredSaves = new Set<Promise<InkDocumentRecord | null>>();
  private saveQueue: Promise<InkDocumentRecord | null> = Promise.resolve(null);
  private destroyPromise?: Promise<void>;
  private restored = false;
  // These operations can themselves save. Waiting for them inside enqueueSave
  // would deadlock. Only teardown waits for the whole operation.
  private readonly operations = new Set<Promise<unknown>>();
  private ledgerCommand?: Command;
  private appliedPixelRatio?: number;
  private camera: InkCamera;
  private editorCamera?: InkCamera;
  private nativeConfiguration?: Parameters<NativeInkBridge["configure"]>;
  private expectedViewportTransform = Mat33.identity;
  private readonly activePointers = new Map<number, Pointer>();
  private nativeInkBridge: NativeInkBridge | null = null;
  private readonly nativeInkPointers = new Map<number, NativeInkPointer>();
  /** Presses the APK draws, with the kind of pointer. */
  private readonly nativeDomPointers = new Map<number, string>();
  /** Contacts that landed while a stroke was being written: nobody's until they lift. */
  private readonly ignoredPointers = new Map<number, string>();
  /** Contacts on the board outside the writing zones. */
  private readonly boardContacts = new Map<number, BoardContact & { type: string }>();
  private readonly nativeInkPresses = new NativeInkPresses();
  /** Strokes of the APK that were drawn or taken back before the page heard of their touch. */
  private nativeInkUnheard: Array<{ first: NativeInkSample; at: number; drawn?: { stroke: Stroke; command: ProvisionalCommand } }> = [];
  private readonly provisionalStrokes = new ProvisionalStrokes();
  private nativeInkZones?: NativeInkZones;
  private projectedFrame?: CameraSnapshot;
  private nativeBatch?: NativeInkWindow["__octosNativeInkBatch"];
  private nativeInkExclusionTimer?: ReturnType<typeof setTimeout>;
  private nativeInkExclusionObserver?: MutationObserver;
  private nativeInkExclusionKey = "";
  /** Timestamp of the most recent pen down/move, for palm rejection. */
  private lastPenActiveAt?: number;
  private selectionGesture: InkSelectionPoint[] = [];
  private readonly listeners = new Set<(state: InkRuntimeState) => void>();
  private readonly geometryListeners = new Set<() => void>();
  private geometryFrame?: number;
  private removeInputListeners?: () => void;
  private unsubscribeCamera?: () => void;

  private constructor(options: MountInkRuntimeOptions, host: HTMLElement, camera: InkCamera) {
    this.camera = camera;
    this.mounted = { options, host, ...mountEditor(host, () => InkRuntime.createEditor(host, options.locale)) };
    try {
      this.prepareEditor();
      this.removeInputListeners = this.prepareBoardInput();
      let initialFrame: CameraSnapshot | undefined;
      let mounting = true;
      this.unsubscribeCamera = options.board.subscribeCamera((_camera, snapshot) => {
        // A host proxy may still forward only the original camera argument.
        const frame = snapshot ?? options.board.getCameraSnapshot();
        if (mounting) initialFrame = frame;
        this.updateWorldLayer(frame);
      });
      this.setMode("navigate");
      mounting = false;
      this.acquireInput(initialFrame ?? options.board.getCameraSnapshot(true));
    } catch (error) {
      try { this.disconnectInput(); } finally { this.releaseEditor(); }
      throw error;
    }
    // A replacement must read after the last write, including a close already
    // in progress. The retiring editor retains its own shutdown result.
    const previous = writers.get(options.storageKey);
    writers.set(options.storageKey, this);
    const restore = previous
      ? previous.destroy().catch(() => undefined).then(() => this.restoreSavedDocument())
      : this.restoreSavedDocument();
    this.ready = restore.then(() => { this.restored = true; });
  }

  static mount(options: MountInkRuntimeOptions): InkRuntime {
    const host = options.viewport.ownerDocument.createElement("div");
    host.className = "oll-ink-layer";
    host.dataset.ollInkLayer = "";
    host.style.inset = "0";
    host.style.width = "100%";
    host.style.height = "100%";
    const renderedCamera = options.board.getCameraState();
    options.viewport.append(host);
    try {
      return new InkRuntime(options, host, renderedCamera);
    } catch (cause) {
      host.remove();
      throw cause;
    }
  }

  private static createEditor(host: HTMLElement, locale?: string): InkEditor {
    const documentLocale = host.ownerDocument.documentElement.lang;
    const userLocales = locale
      ? [locale]
      : documentLocale
        ? [documentLocale]
        : host.ownerDocument.defaultView?.navigator.languages;
    const editor: InkEditor = new InkEditor(host, {
      wheelEventsEnabled: false,
      // The host board owns zoom, including small whole-course overviews.
      // Clamping its transform here makes ViewportChanged fight the board
      // camera recursively and aborts subsequent camera notifications.
      localization: getLocalizationTable(userLocales),
      appInfo: { name: "Octos student ink" },
      clipboardApi: {
        read: () => editor.readClipboard(),
        write(data) {
          // Preserve js-draw's SVG-as-HTML fallback on browsers without SVG clipboard support.
          const formats: Record<string, Blob | Promise<Blob>> = {};
          for (const [type, value] of data) {
            const blob = typeof value === "string" ? new Blob([value], { type }) : value;
            if (type === "image/svg+xml") formats["text/html"] ??= blob;
            formats[type] = blob;
          }
          if (typeof ClipboardItem.supports === "function") {
            for (const type of Object.keys(formats)) if (!ClipboardItem.supports(type)) delete formats[type];
          }
          return navigator.clipboard.write([new ClipboardItem(formats)]);
        },
      },
    });
    return editor;
  }

  private get store(): InkDocumentStore { return this.options.store ?? new LocalInkDocumentStore(); }
  private get autosaveDelay(): number { return Math.max(0, this.options.autosaveDelayMs ?? 420); }

  private getTool<T extends BaseTool>(tool: new (...args: any[]) => T): T {
    const match = this.editor.toolController.getMatchingTools(tool)[0];
    if (!match) throw new Error(`js-draw did not provide ${tool.name}`);
    return match;
  }

  private prepareEditor(): void {
    this.editor.trackPasteImports();
    this.enableInfiniteCanvas();
    this.resetEditorViewport();
    // Undo/redo and select-all belong to the host application layer: js-draw
    // calls preventDefault but not stopPropagation, so leaving its handlers
    // enabled would run each shortcut twice. ToolSwitcherShortcut maps digit
    // keys straight to tools, bypassing setMode's four-mode model.
    applyInkKeyboardPolicy(this.editor, [
      UndoRedoShortcut,
      ToolSwitcherShortcut,
      SelectAllShortcutHandler,
    ]);
    for (const tool of this.editor.toolController.getMatchingTools(PanZoomTool)) tool.setEnabled(false);
    for (const pen of this.editor.toolController.getMatchingTools(PenTool)) {
      pen.setPressureSensitivityEnabled(true);
      pen.setStrokeAutocorrectEnabled(false);
    }
    this.getTool(PenTool).setColor(Color4.fromHex(this.penColor));
    this.editorSubscriptions.push(this.editor.notifier.on(EditorEventType.SelectionUpdated, (event) => {
      if (event.kind !== EditorEventType.SelectionUpdated) return;
      const previousComponents = this.selectedComponents;
      this.selectedComponents = [...event.selectedComponents];
      const selectionChanged = previousComponents.length !== this.selectedComponents.length
        || previousComponents.some((component, index) => component !== this.selectedComponents[index]);
      if (this.selectedComponents.length === 0) {
        this.selectionRegionValid = false;
      } else if (selectionChanged) {
        this.selectionRegionValid = this.selectionGesture.length > 1;
      }
      this.selectionTransformEnabled = this.selectedComponents.length > 0;
      this.selectionRevision += 1;
      restrictSelectionToTranslation(
        this.getTool(SelectionTool) as unknown as SelectionToolAccess,
      );
      this.emit();
    }));
    this.editorSubscriptions.push(this.editor.notifier.on(EditorEventType.ViewportChanged, () => {
      // Selection and imported documents can ask js-draw to zoom. Ignore that:
      // Octos' world is the only camera and this nested viewport is fixed.
      if (!this.editor.viewport.canvasToScreenTransform.eq(this.expectedViewportTransform, 1e-6)) {
        this.editor.viewport.resetTransform(this.expectedViewportTransform);
      }
    }));
    // Imports use non-history commands. Only the exact ledger command
    // below publishes its revision separately from the history callback.
    this.editor.onEdit = (command, result) => command === this.ledgerCommand ? result : this.finishEdit(result);
  }

  private finishEdit(result: void | Promise<void>, undo = false): void | Promise<void> {
    const commit = () => {
      if (!undo) {
        // Strokes loaded from a saved document keep their original time.
        stampInkComponentsDrawnAt(
          this.editor.image.getAllComponents().filter((component) => !this.editor.loadedComponents.has(component)),
          Date.now(),
        );
      }
      this.documentChanged();
    };
    if (!result) return commit();
    const pending = result.finally(() => {
      this.pendingEdits.delete(pending);
      commit();
    });
    this.pendingEdits.add(pending);
    return pending;
  }

  private finishErase(): void {
    if (!this.eraseGesture) return;
    // The tool removes components provisionally until pointer-up or cancel.
    this.exported = undefined;
    this.eraseGesture.finish();
    this.eraseGesture = undefined;
  }

  private finishSelectionDrag(cancel = false): void {
    if (!this.selectionDrag) return;
    if (cancel) this.getTool(SelectionTool).onGestureCancel();
    this.selectionDrag.finish();
    this.selectionDrag = undefined;
  }

  private documentChanged(): void {
    this.changeRevision += 1;
    this.scheduleSave();
    this.scheduleGeometryNotification();
    this.emit();
  }

  private resetEditorViewport(): void {
    this.editorCamera = this.camera;
    this.expectedViewportTransform = Mat33.translation(
      Vec2.of(this.camera.panX, this.camera.panY),
    ).rightMul(Mat33.scaling2D(this.camera.scale));
    this.editor.viewport.resetTransform(this.expectedViewportTransform);
  }

  private updateWorldLayer(snapshot: CameraSnapshot): void {
    this.camera = snapshot.camera;
    this.syncNativeInkCapture(snapshot);
    if (!snapshot.settled && this.activePointers.size === 0
      && (this.modeValue === "navigate" || (this.modeValue === "draw" && this.nativeInkBridge))
      && this.options.deferHiddenEditorRender?.()) return;
    this.syncEditorCamera(snapshot.camera);
  }

  private syncEditorCamera(camera: InkCamera): void {
    this.camera = camera;
    const previous = this.editorCamera;
    const moved = !previous || previous.panX !== camera.panX || previous.panY !== camera.panY || previous.scale !== camera.scale;
    if (moved) this.resetEditorViewport();
    let resized = false;
    const hostWindow = this.options.viewport.ownerDocument.defaultView;
    if (hostWindow) {
      const ratio = Math.max(.1, Math.min(4, hostWindow.devicePixelRatio));
      if (this.appliedPixelRatio === undefined || Math.abs(ratio - this.appliedPixelRatio) >= .02) {
        resized = true;
        this.appliedPixelRatio = ratio;
        void this.editor.display.setDevicePixelRatio(ratio);
      }
    }
    if (moved || resized) void this.editor.queueRerender();
  }

  private nativeBoundsChanged({ left, top, right, bottom }: CameraSnapshot["viewport"]): boolean {
    const config = this.nativeConfiguration;
    return !config || config[1] !== left || config[2] !== top || config[3] !== right || config[4] !== bottom;
  }

  private acquireInput(snapshot: CameraSnapshot): void {
    const { board, viewport, inkZones } = this.options;
    const win = viewport.ownerDocument.defaultView as NativeInkWindow | null;
    const previous = inputOwners.get(board);
    const native = win && this.nativeBatch ? nativeOwners.get(win) : undefined;
    const otherBoard = native && native !== previous ? native.options.board : undefined;
    const otherOwner = otherBoard?.getInputOwner?.() ?? (native?.modeValue === "navigate" ? "runtime" : "ink");
    const callback = win?.__octosNativeInkBatch;
    const owner = board.getInputOwner?.() ?? (previous && previous.modeValue !== "navigate" ? "ink" : "runtime");
    // Read host-provided coordinates (including getters) before changing owners.
    const publishZones = this.nativeInkZones?.prepare(inkZones?.(snapshot) ?? null, snapshot.settled);
    const config = this.nativeInkBridge && win ? this.captureSettings(snapshot, win) : undefined;
    try {
      board.setInputOwner("runtime");
      otherBoard?.setInputOwner("runtime");
      if (win && this.nativeBatch) win.__octosNativeInkBatch = this.nativeBatch;
    } catch (error) {
      if (win && win.__octosNativeInkBatch !== callback) win.__octosNativeInkBatch = callback;
      if (board.getInputOwner?.() !== owner) board.setInputOwner(owner);
      if (otherBoard && otherBoard.getInputOwner?.() !== otherOwner) otherBoard.setInputOwner(otherOwner);
      throw error;
    }

    previous?.retireInput(true);
    if (native && native !== previous) native.retireInput(true);
    inputOwners.set(board, this);
    if (win && this.nativeBatch && config && this.nativeInkBridge) {
      nativeOwners.set(win, this);
      this.configureNativeInk(this.nativeInkBridge, config);
      publishZones?.();
      this.projectedFrame = snapshot;
      this.stopNativeInkExclusions();
    }
  }

  private ownsInput(): boolean {
    return !!this.mounted && inputOwners.get(this.options.board) === this && (!this.nativeInkBridge || this.ownsNativeBridge());
  }

  private ownsNativeBridge(): boolean {
    if (!this.nativeBatch) return false;
    const win = this.options.viewport.ownerDocument.defaultView as NativeInkWindow | null;
    return !!win && nativeOwners.get(win) === this && win.__octosNativeInkBatch === this.nativeBatch;
  }

  private syncNativeInkCapture(frame?: CameraSnapshot): void {
    const bridge = this.nativeInkBridge;
    const hostWindow = this.options.viewport.ownerDocument.defaultView;
    if (!bridge || !hostWindow || !this.ownsNativeBridge()) return;
    const snapshot = frame ?? this.options.board.getCameraSnapshot(true);
    // The APK must have the zones before capture is enabled, even when
    // moving the board leaves every argument to configure unchanged.
    const rect = snapshot.viewport;
    // A reflow can relocate a stationary board between frames. Publish its
    // new boxes together with the bounds, without a camera debounce.
    const relocated = snapshot.settled && !!this.nativeConfiguration && this.nativeBoundsChanged(rect);
    if (relocated || snapshot !== this.projectedFrame) this.projectInkZones(snapshot, relocated);
    // A new owner cannot reuse controls or restrictions from its predecessor.
    this.syncNativeInkExclusions(this.modeValue === "draw" && !this.nativeConfiguration?.[0]);
    this.configureNativeInk(bridge, this.captureSettings(snapshot, hostWindow));
  }

  private captureSettings({ viewport: rect }: CameraSnapshot, win: Window): Parameters<NativeInkBridge["configure"]> {
    return [
      this.modeValue === "draw" && (this.nativeInkZones?.delivered ?? true),
      rect.left, rect.top, rect.right, rect.bottom,
      win.devicePixelRatio || 1, this.penColor, Math.max(.5, this.getTool(PenTool).getThickness() * .5),
    ];
  }

  private configureNativeInk(bridge: NativeInkBridge, args: Parameters<NativeInkBridge["configure"]>): void {
    if (!this.ownsNativeBridge() || this.nativeConfiguration?.every((value, index) => value === args[index])) return;
    try {
      bridge.configure(...args);
      this.nativeConfiguration = args;
    } catch {
      // Retry even an identical configuration if the bridge comes back.
      this.nativeConfiguration = undefined;
    }
  }

  /** Reproject when the host changes the writing boxes independently of the camera. */
  refreshInkZones(): void {
    if (this.destroyPromise) return;
    if (!this.nativeInkZones || !this.ownsInput()) return;
    const snapshot = this.options.board.getCameraSnapshot(true);
    this.projectInkZones(snapshot);
    if (this.modeValue === "draw" && !this.nativeConfiguration?.[0]) this.syncNativeInkCapture(snapshot);
  }

  private projectInkZones(snapshot: CameraSnapshot, immediate = false): void {
    if (!this.nativeInkZones || !this.ownsNativeBridge()) return;
    this.nativeInkZones.update(this.options.inkZones?.(snapshot) ?? null, immediate || snapshot.settled);
    this.projectedFrame = snapshot;
  }

  /** Where a stroke may start now. The APK's own list where it draws, so that both always agree. */
  private inkZones(native: boolean, snapshot?: CameraSnapshot): readonly InkZone[] | null {
    if (!this.options.inkZones) return null;
    if (native && this.nativeInkZones) return this.nativeInkZones.zones;
    return this.options.inkZones(snapshot ?? this.options.board.getCameraSnapshot(true));
  }

  /**
   * Keep the APK's list of controls over the board current while drawing.
   * DOM changes and camera moves both reach here; measuring is throttled
   * because camera transitions call syncNativeInkCapture every frame.
   */
  private syncNativeInkExclusions(immediate = false): void {
    const bridge = this.nativeInkBridge;
    const document = this.options.viewport.ownerDocument;
    const hostWindow = document.defaultView;
    if (
      !bridge
      || !this.ownsNativeBridge()
      || typeof bridge.setExclusionRects !== "function"
      || !hostWindow
      || this.modeValue !== "draw"
    ) {
      this.stopNativeInkExclusions();
      return;
    }
    if (!this.nativeInkExclusionObserver && typeof hostWindow.MutationObserver === "function") {
      this.nativeInkExclusionObserver = new hostWindow.MutationObserver(() =>
        this.syncNativeInkExclusions());
      this.nativeInkExclusionObserver.observe(document.body ?? document.documentElement, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["class", "hidden", "disabled", "contenteditable", "data-oll-ink-input"],
      });
    }
    if (this.nativeInkExclusionTimer !== undefined) {
      if (!immediate) return;
      clearTimeout(this.nativeInkExclusionTimer);
    }
    const refresh = () => {
      this.nativeInkExclusionTimer = undefined;
      if (this.modeValue !== "draw" || this.nativeInkBridge !== bridge) return;
      // Controls and bounds must be measured in the same layout pass.
      const rect = this.options.viewport.getBoundingClientRect();
      const key = JSON.stringify(collectNativeInkExclusionRects(document, rect));
      this.sendNativeInkExclusions(key);
    };
    if (immediate) refresh();
    else this.nativeInkExclusionTimer = setTimeout(refresh, NATIVE_INK_EXCLUSION_REFRESH_MS);
  }

  private sendNativeInkExclusions(key: string): void {
    const bridge = this.nativeInkBridge;
    if (!bridge?.setExclusionRects || !this.ownsNativeBridge() || key === this.nativeInkExclusionKey) return;
    try {
      bridge.setExclusionRects(key);
      this.nativeInkExclusionKey = key;
    } catch { /* Leave the last successful key so the next refresh retries. */ }
  }

  private stopNativeInkExclusions(): void {
    this.nativeInkExclusionObserver?.disconnect();
    this.nativeInkExclusionObserver = undefined;
    if (this.nativeInkExclusionTimer !== undefined) clearTimeout(this.nativeInkExclusionTimer);
    this.nativeInkExclusionTimer = undefined;
    if (this.nativeInkExclusionKey === "[]") return;
    // Outside draw mode the APK does not capture; clear so a stale list never
    // outlives the controls it described.
    this.sendNativeInkExclusions("[]");
  }

  private nativeInputPathAt(x: number, y: number): EventTarget[] {
    const document = this.options.viewport.ownerDocument;
    const result: EventTarget[] = [];
    let current = document.elementFromPoint(x, y);
    while (current) {
      result.push(current);
      current = current.parentElement;
    }
    result.push(document);
    if (document.defaultView) result.push(document.defaultView);
    return result;
  }

  private appendNativeInkPoints(
    pointer: NativeInkPointer,
    samples: readonly NativeInkSample[],
    snapshot?: CameraSnapshot,
  ): void {
    const frame = pointer.press?.view ?? snapshot ?? this.options.board.getCameraSnapshot(true);
    const camera = frame.camera;
    const viewportRect = "viewport" in frame ? frame.viewport : frame;
    const minimumBoardDistance = .2 / Math.max(.01, camera.scale);
    for (const sample of samples) {
      if (!sample || !Number.isFinite(sample.x) || !Number.isFinite(sample.y)) {
        continue;
      }
      const point = { x: sample.x - viewportRect.left, y: sample.y - viewportRect.top };
      const boardPoint = boardPointUnder(point, camera);
      const previous = pointer.points.at(-1);
      if (
        previous
        && Math.hypot(boardPoint.x - previous.x, boardPoint.y - previous.y)
          < minimumBoardDistance
      ) continue;
      pointer.points.push({
        x: boardPoint.x,
        y: boardPoint.y,
        pressure: Number.isFinite(sample.pressure) ? sample.pressure! : .5,
        time: Number.isFinite(sample.time) ? sample.time! : 0,
      });
    }
  }

  private handleNativeInkBatch(batch: NativeInkBatch): void {
    const bridge = this.nativeInkBridge;
    const pointerId = Number(batch?.pointerId);
    if (!bridge || !Number.isInteger(pointerId)) return;
    const cancel = () => this.cancelNativeInk(pointerId);
    if (this.modeValue !== "draw") {
      cancel();
      return;
    }
    const samples = Array.isArray(batch?.points) ? batch.points : [];
    const prior = this.nativeInkPointers.get(pointerId);
    if (prior?.waiting?.ended) {
      this.settleNativeInk(pointerId, prior, true);
      if (batch.action !== "down") return;
    }
    if (batch.action === "down") {
      clearTimeout(prior?.waiting?.timer);
      const first = samples[0];
      const at = this.pageTime();
      // With zones the page has decided already whose this touch is, or is about to. That holds, wherever the zones
      // are by the time the APK's message arrives.
      const press = first && this.nativeInkPresses.take(first, at);
      const zones = this.inkZones(true);
      // An APK without `setInkZones` draws anywhere: outside the zones its line is taken back.
      if (!first || (press ? !press.ink : this.options.board.isPanOverrideActive()
        || !insideInkZones(zones, first.x, first.y) || inkInputTargetsInteractiveUi(this.nativeInputPathAt(first.x, first.y)))) {
        if (first && !press) this.nativeInkUnheard.push({ first, at });
        cancel();
        return;
      }
      const pointer: NativeInkPointer = {
        points: [],
        first,
        at,
        pointerType: batch.pointerType === "pen" ? "pen" : "touch",
        ...(press ? { press } : {}),
      };
      this.nativeInkPointers.set(pointerId, pointer);
      // The page's event stops a gliding board only when it comes, and every point is where the board is seen.
      const snapshot = press ? undefined : this.options.board.getCameraSnapshot(true);
      if (snapshot) this.holdBoardForInk(snapshot);
      if (press || zones === null) this.appendNativeInkPoints(pointer, samples, snapshot);
      else {
        pointer.waiting = {
          samples: [...samples],
          ended: false,
          timer: setTimeout(() => {
            if (this.ownsInput()) this.settleNativeInk(pointerId, pointer, true);
          }, NATIVE_INK_PRESS_WAIT_MS),
        };
      }
      return;
    }
    const pointer = this.nativeInkPointers.get(pointerId);
    if (!pointer) {
      cancel();
      return;
    }
    if (batch.action === "cancel") {
      cancel();
      return;
    }
    if (pointer.waiting) {
      pointer.waiting.samples.push(...samples);
      pointer.waiting.ended = batch.action === "up";
      return;
    }
    this.appendNativeInkPoints(pointer, samples);
    if (batch.action === "up") this.commitNativeInk(pointerId, pointer);
  }

  private cancelNativeInk(pointerId: number): void {
    clearTimeout(this.nativeInkPointers.get(pointerId)?.waiting?.timer);
    this.nativeInkPointers.delete(pointerId);
    try { if (this.ownsNativeBridge()) this.nativeInkBridge?.cancel(pointerId); } catch { /* Activity may be closing. */ }
    this.releaseBoardAfterInk();
  }

  /** The clock of `event.timeStamp`. */
  private pageTime(): number {
    return (this.options.viewport.ownerDocument.defaultView ?? globalThis).performance.now();
  }

  /** Whether a waiting or already drawn native stroke claimed this DOM press. */
  private settleNativeInkPresses(current: NativePress): boolean {
    let claimed = false;
    const now = this.pageTime();
    this.nativeInkUnheard = this.nativeInkUnheard.filter(({ first, at, drawn }) => {
      if (now - at > NATIVE_INK_UNHEARD_MS) return false;
      const press = this.nativeInkPresses.take(first, at);
      if (press === current && drawn) claimed = true;
      if (press && !press.ink && drawn) {
        // It never was the learner's, so there is nothing to undo either.
        drawn.command.revoke();
        void this.editor.dispatchNoAnnounce(new Erase([drawn.stroke]), false);
        this.documentChanged();
      }
      return !press;
    });
    for (const [id, pointer] of [...this.nativeInkPointers]) {
      this.settleNativeInk(id, pointer);
      if (pointer.press === current) claimed = true;
    }
    return claimed;
  }

  /** Strokes that came before the page's event of their touch: decided once it is here, or `overdue`. */
  private settleNativeInk(pointerId: number, pointer: NativeInkPointer, overdue = false): void {
    const { waiting, first } = pointer;
    if (this.nativeInkPointers.get(pointerId) !== pointer) return;
    if (pointer.press) return;
    const press = this.nativeInkPresses.take(first, pointer.at, overdue);
    if (!press && !overdue) return;
    const ink = press ? press.ink
      // Native down already passed the zone test. Only contact arbitration
      // remains, even if a refresh has since moved or closed the box.
      : this.routePress(null, first.x, first.y, pointer.pointerType, pointer.at, pointer) === "write";
    if (!ink) {
      if (!press) this.nativeInkUnheard.push({ first, at: pointer.at });
      this.cancelNativeInk(pointerId);
      return;
    }
    if (press) pointer.press = press;
    // Drawn already as far as it has come, as no zones held it up or the wait was over.
    if (!waiting) return;
    clearTimeout(waiting.timer);
    pointer.waiting = undefined;
    if (!press) {
      this.takeBoardFromPalm();
      this.holdBoardForInk();
    }
    this.appendNativeInkPoints(pointer, waiting.samples);
    if (waiting.ended) this.commitNativeInk(pointerId, pointer);
  }

  /** What was being written when `press` landed. `self`: the stroke of the APK that is being decided, if any. */
  private writingNow(press: { x: number; y: number; at: number }, self?: NativeInkPointer): "none" | "pen" | "other" {
    // The others of the APK's have their press among `nativeDomPointers`.
    const unheard = [...this.nativeInkPointers.values()].filter((pointer) => pointer !== self && !pointer.press
      && !pointer.waiting?.ended && this.nativeInkPresses.underWay(pointer.first, pointer.at, press));
    const strokes = [...this.nativeDomPointers.values(), ...unheard.map((pointer) => pointer.pointerType), ...[...this.activePointers.values()]
      .map((pointer) => pointer.device === PointerDevice.Pen || pointer.device === PointerDevice.Eraser ? "pen" : "touch")];
    return strokes.length === 0 ? "none" : strokes.includes("pen") ? "pen" : "other";
  }

  /** Whose a press at this moment is, on a board with writing zones. */
  private routePress(zones: readonly InkZone[] | null, x: number, y: number, pointerType: string, at: number, self?: NativeInkPointer): InkPressRoute {
    return routeInkPress({
      inZone: insideInkZones(zones, x, y),
      pointerType,
      writing: this.writingNow({ x, y, at }, self),
      boardGesture: this.options.board.isGestureActive(),
      boardResting: boardContactsRest(this.boardContacts.values(), at),
      palm: pointerType === "touch" && shouldIgnoreTouchForPalmRejection(at, this.lastPenActiveAt),
    });
  }

  /** Ink with the board in hand is written over a palm that landed first: it lets go, and the paper stays still. */
  private takeBoardFromPalm(): void {
    if (this.options.board.isGestureActive()) this.options.board.abortActiveGesture();
    this.boardContacts.clear();
  }

  /** A press drawing or erasing: the board stands still under it, where it is seen, also in the middle of a move. */
  private holdBoardForInk(snapshot = this.options.board.getCameraSnapshot(true)): void {
    this.camera = snapshot.camera;
    if (this.options.board.holdCameraForInk(snapshot)) this.updateWorldLayer(snapshot);
  }

  /** Once nothing writes any more the board goes on to where it was going. */
  private releaseBoardAfterInk(): void {
    // A stroke of the APK whose touch the page has not heard of holds the board by itself.
    if (inputOwners.get(this.options.board) === this && this.nativeDomPointers.size === 0 && this.activePointers.size === 0
      && ![...this.nativeInkPointers.values()].some((pointer) => !pointer.press)) this.options.board.releaseCameraAfterInk();
  }

  private commitNativeInk(pointerId: number, pointer: NativeInkPointer): void {
    const bridge = this.nativeInkBridge;
    this.nativeInkPointers.delete(pointerId);
    const points = pointer.points;
    let drawn: { stroke: Stroke; command: ProvisionalCommand } | undefined;
    if (points.length > 0) {
      const pathPoints = points.length === 1
        ? [points[0]!, { x: points[0]!.x + .01, y: points[0]!.y }]
        : points;
      // Same midpoint curve the native overlay drew, so the handoff is still.
      const path = smoothedInkPathData(pathPoints);
      // Vendor touch pressure is noisy. Keep native preview and committed ink
      // at the same stable thickness.
      const pressure = .5;
      const width = this.getTool(PenTool).getThickness() * pressure
        / Math.max(.01, (pointer.press?.view?.camera ?? this.camera).scale);
      const stroke = Stroke.fromStroked(path, {
        color: Color4.fromHex(this.penColor),
        width,
      });
      if (pointer.press) {
        this.editor.dispatch(this.editor.image.addComponent(stroke));
      } else {
        drawn = { stroke, command: this.provisionalStrokes.command(this.editor.image.addComponent(stroke)) };
        this.editor.dispatch(drawn.command);
      }
    }
    if (!pointer.press) this.nativeInkUnheard.push({ first: pointer.first, at: pointer.at, ...(drawn ? { drawn } : {}) });
    this.releaseBoardAfterInk();
    const batch = this.nativeBatch;
    const hostWindow = this.options.viewport.ownerDocument.defaultView as NativeInkWindow | null;
    const acknowledge = () => {
      if (!batch || hostWindow?.__octosNativeInkBatch !== batch || nativeOwners.get(hostWindow) !== this) return;
      try { bridge?.acknowledge(pointerId); } catch { /* Activity may be closing. */ }
    };
    // Wait until the committed SVG has reached a browser paint before removing
    // the native preview, avoiding an empty compositing frame on old WebViews.
    if (hostWindow?.requestAnimationFrame) {
      hostWindow.requestAnimationFrame(acknowledge);
    } else {
      setTimeout(acknowledge, 16);
    }
  }

  private prepareBoardInput(): () => void {
    const inputTarget = this.options.viewport;
    const listeners: Array<[string, EventListener]> = [];
    const hostWindow = inputTarget.ownerDocument.defaultView as NativeInkWindow | null;
    const candidateBridge = hostWindow?.OctosNativeInk;
    if (candidateBridge && typeof candidateBridge.configure === "function") {
      this.nativeInkBridge = candidateBridge;
      if (typeof candidateBridge.setInkZones === "function") {
        this.nativeInkZones = new NativeInkZones(
          (message) => {
            if (this.ownsNativeBridge()) candidateBridge.setInkZones!(message);
          }, NATIVE_INK_EXCLUSION_REFRESH_MS, () => this.syncNativeInkCapture(),
        );
      }
      this.nativeBatch = (batch) => {
        if (!this.destroyPromise && this.ownsInput() && this.nativeConfiguration?.[0]) this.handleNativeInkBatch(batch);
      };
    }
    const add = (name: string, listener: EventListener) => {
      // js-draw's materialized selection overlay can stop pointer events
      // before they bubble to the host viewport. Capture them first so direct
      // selection dragging works when the ink layer is mounted alongside the
      // whiteboard's world layers, as it is in the real product.
      const owned: EventListener = event => {
        if (!this.destroyPromise && this.ownsInput()) listener(event);
      };
      inputTarget.addEventListener(name, owned, { capture: true });
      listeners.push([name, owned]);
    };
    const pointerDevice = (event: PointerEvent): PointerDevice => {
      if (event.pointerType === "pen" && (event.buttons & 0x20) !== 0) return PointerDevice.Eraser;
      if (event.pointerType === "pen") return PointerDevice.Pen;
      if (event.pointerType === "touch") return PointerDevice.Touch;
      // Right-button *downs* never reach js-draw anymore (they pan the board,
      // see onPointerDown below); this mapping still describes button chords
      // during a left-button stroke the way js-draw itself would.
      if (event.pointerType === "mouse" && (event.buttons & 0x2) !== 0) return PointerDevice.RightButtonMouse;
      if (event.pointerType === "mouse") return PointerDevice.PrimaryButtonMouse;
      return PointerDevice.Other;
    };
    const pointerBoardPoint = (event: PointerEvent, { camera, viewport }: CameraSnapshot): InkSelectionPoint =>
      boardPointUnder({ x: event.clientX - viewport.left, y: event.clientY - viewport.top }, camera);
    const mappedPointer = (event: PointerEvent, down: boolean, boardPoint: InkSelectionPoint): Pointer => {
      return Pointer.ofCanvasPoint(
        Vec2.of(boardPoint.x, boardPoint.y),
        down,
        this.editor.viewport,
        event.pointerId,
        pointerDevice(event),
        event.isPrimary,
        event.pressure,
        event.timeStamp,
      );
    };
    const allPointers = (): Pointer[] => [...this.activePointers.values()];
    const dispatchDown = (event: PointerEvent, snapshot: CameraSnapshot): void => {
      this.syncEditorCamera(snapshot.camera);
      const point = pointerBoardPoint(event, snapshot);
      if (this.modeValue === "select") {
        if (this.selectedComponents.length > 0) {
          this.selectionRegionValid = false;
          // The selection tool detaches the strokes until pointer-up.
          this.selectionDrag ??= gestureBarrier();
        }
        this.selectionInput = event.pointerType === "touch"
          ? "touch"
          : event.pointerType === "pen"
            ? "pen"
            : event.pointerType === "mouse"
              ? "mouse"
              : "unknown";
        this.selectionGesture = [point];
      }
      const pointer = mappedPointer(event, true, point);
      if (this.modeValue === "erase" || pointer.device === PointerDevice.Eraser) this.eraseGesture ??= gestureBarrier();
      this.activePointers.set(pointer.id, pointer);
      try { inputTarget.setPointerCapture(event.pointerId); } catch { /* Synthetic tests may not support capture. */ }
      this.editor.display.onPointerEvent(event);
      this.editor.toolController.dispatchInputEvent({
        kind: InputEvtType.PointerDownEvt,
        current: pointer,
        allPointers: allPointers(),
      });
    };
    const dispatchMove = (event: PointerEvent, snapshot: CameraSnapshot): void => {
      const next = pointerBoardPoint(event, snapshot);
      const pointer = mappedPointer(event, true, next);
      if (this.modeValue === "select") {
        const previousPoint = this.selectionGesture.at(-1);
        if (!previousPoint || Math.hypot(next.x - previousPoint.x, next.y - previousPoint.y) >= 2) {
          this.selectionGesture.push(next);
        }
      }
      this.activePointers.set(pointer.id, pointer);
      this.editor.display.onPointerEvent(event);
      this.editor.toolController.dispatchInputEvent({
        kind: InputEvtType.PointerMoveEvt,
        current: pointer,
        allPointers: allPointers(),
      });
      if (this.modeValue === "select" && this.selectedComponents.length > 0) this.scheduleGeometryNotification();
    };
    const dispatchUp = (event: PointerEvent, snapshot: CameraSnapshot): void => {
      this.syncEditorCamera(snapshot.camera);
      const point = pointerBoardPoint(event, snapshot);
      const pointer = mappedPointer(event, false, point);
      if (this.modeValue === "select") this.selectionGesture.push(point);
      this.activePointers.set(pointer.id, pointer);
      this.editor.display.onPointerEvent(event);
      this.editor.toolController.dispatchInputEvent({
        kind: InputEvtType.PointerUpEvt,
        current: pointer,
        allPointers: allPointers(),
      });
      this.activePointers.delete(pointer.id);
      if (!this.activePointers.size) {
        this.finishSelectionDrag();
        this.finishErase();
      }
      try { inputTarget.releasePointerCapture(event.pointerId); } catch { /* Synthetic tests may not support capture. */ }
      if (this.modeValue === "select" && this.selectedComponents.length > 0) {
        this.selectionTransformEnabled = true;
        restrictSelectionToTranslation(
          this.getTool(SelectionTool) as unknown as SelectionToolAccess,
        );
      }
    };
    // Long-press marquee arbitration (select mode, touch only): a touch down
    // is buffered while a hold timer runs. See touch-marquee.ts for the pure
    // state machine. While pending, events are NOT intercepted, so the board
    // may already be panning with this finger.
    let pendingMarquee: {
      pointerId: number;
      arbiter: TouchMarqueeArbiter;
      events: PointerEvent[];
      timer: ReturnType<typeof setTimeout>;
    } | undefined;
    const discardPendingMarquee = (): void => {
      if (!pendingMarquee) return;
      clearTimeout(pendingMarquee.timer);
      pendingMarquee.arbiter.cancel();
      pendingMarquee = undefined;
    };
    const resolveMarqueeHold = (): void => {
      const pending = pendingMarquee;
      pendingMarquee = undefined;
      if (!this.ownsInput() || !pending || pending.arbiter.holdElapsed() !== "marquee") return;
      // The mode may have changed during the hold; the buffered events then
      // already happened as board pan and there is nothing to select.
      if (this.modeValue !== "select") return;
      // The same finger may have been panning the board until now; that pan
      // must stop before js-draw takes the pointer.
      this.options.board.abortActiveGesture();
      const snapshot = this.options.board.getCameraSnapshot(true);
      dispatchDown(pending.events[0]!, snapshot);
      for (const event of pending.events.slice(1)) dispatchMove(event, snapshot);
    };
    const onPointerDown = (rawEvent: Event) => {
      const event = rawEvent as PointerEvent;
      if (event.pointerType === "pen") this.lastPenActiveAt = event.timeStamp;
      if (this.modeValue === "navigate") return;
      const interactive = inkInputTargetsInteractiveUi(rawEvent.composedPath());
      const apkPress = this.nativeConfiguration?.[0] === true
        && this.modeValue === "draw"
        && (event.pointerType === "touch" || event.pointerType === "pen");
      // The other end of a pen erases, in draw mode too.
      const eraserTip = event.pointerType === "pen" && (event.button === 5 || (event.buttons & 0x20) !== 0);
      // While the space bar pans, every press is the board's.
      const panOverride = this.options.board.isPanOverrideActive();
      let nativePress = apkPress && !panOverride;
      /** Holds a stroke the APK draws from this touch to the decision made here. `silent`: it is known to draw none. */
      const decide = (ink: boolean, silent = false): NativePress | undefined => {
        if (!apkPress || !(ink || panOverride || this.options.inkZones)) return;
        const press = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, ink, silent };
        this.nativeInkPresses.add(press);
        if (!this.settleNativeInkPresses(press)) return press;
      };
      if (interactive) {
        decide(false, typeof this.nativeInkBridge?.setExclusionRects === "function");
        return;
      }
      const snapshot = this.options.board.getCameraSnapshot(true);
      const relocated = apkPress && this.nativeBoundsChanged(snapshot.viewport);
      const oldBounds = this.nativeConfiguration;
      const oldZones = this.nativeInkZones?.zones ?? null;
      if (relocated) this.syncNativeInkCapture(snapshot);
      if (panOverride) {
        // Outside the zones nothing is drawn that would ever claim this press.
        decide(false, this.nativeInkZones !== undefined && !insideInkZones(this.inkZones(true), event.clientX, event.clientY));
        return;
      }
      // With writing zones every press belongs to one side from the start: ink inside a box, the board outside.
      // Without any (`null`) everything below decides, as on a board that never had them.
      const zones = (this.modeValue === "draw" || this.modeValue === "erase")
        && (event.button === 0 || eraserTip) ? this.inkZones(nativePress, snapshot) : null;
      if (zones) {
        // The first contact of its kind: any other still listed lifted where this layer could not see it.
        if (event.isPrimary) {
          for (const pointers of [this.nativeDomPointers, this.ignoredPointers]) {
            for (const [id, type] of pointers) if (type === event.pointerType) pointers.delete(id);
          }
          for (const [id, { type }] of this.boardContacts) if (type === event.pointerType) this.boardContacts.delete(id);
        }
        const route = this.routePress(zones, event.clientX, event.clientY, event.pointerType, event.timeStamp);
        // An APK that knows the zones draws in them only.
        const silent = this.nativeInkZones !== undefined && !insideInkZones(zones, event.clientX, event.clientY);
        if (route === "write" && eraserTip) nativePress = false;
        if (route === "board") {
          decide(false, silent);
          this.boardContacts.set(event.pointerId, { type: event.pointerType, x: event.clientX, y: event.clientY, at: event.timeStamp });
          this.options.board.takePointer(event);
          return;
        }
        if (route === "ignore") {
          decide(false, silent);
          this.ignoredPointers.set(event.pointerId, event.pointerType);
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        this.takeBoardFromPalm();
      }
      if (nativePress) {
        this.holdBoardForInk(snapshot);
        // First, for its stroke may be complete already, and the board would be let go.
        this.nativeDomPointers.set(event.pointerId, event.pointerType);
        const unmatched = decide(true);
        event.preventDefault();
        event.stopPropagation();
        if (relocated && unmatched) {
          // Android hit-tested the old layout before pointerdown. Draw here
          // and decline any late batch if the two capture areas overlapped.
          unmatched.ink = false;
          unmatched.silent = !oldBounds || unmatched.x < oldBounds[1] || unmatched.y < oldBounds[2]
            || unmatched.x >= oldBounds[3] || unmatched.y >= oldBounds[4]
            || !insideInkZones(oldZones, unmatched.x, unmatched.y);
          this.nativeDomPointers.delete(event.pointerId);
          dispatchDown(event, snapshot);
        }
        return;
      }
      // Pan-override protocol (capture here, bubble at the board): right and
      // middle button drags, and left-button drags while the board's space-pan
      // override is held, pan the board camera in every tool mode. They are
      // not ink input, so they must bubble to the board untouched — no
      // stopPropagation, no pointer tracking, no js-draw dispatch. This also
      // keeps right-button drags from drawing strokes. Receiving end:
      // InfiniteBoardView.onPointerDown in packages/web-runtime/src/board-view.ts
      // (the auxiliaryPan/spacePan path). Touch long-press in select mode is
      // arbitrated below instead of being intercepted immediately.
      // The space-pan override has returned above.
      if (event.button !== 0 && !(zones && eraserTip)) return;
      // Palm rejection: while a pen is (or just was) active, a touch contact
      // is a resting palm, not drawing input. It is not tracked or dispatched,
      // and it is NOT intercepted, so it bubbles to the board as a pan
      // candidate — writing with the pen while the other hand drags the
      // canvas works. Receiving end: the touch-pan path of
      // InfiniteBoardView.onPointerDown.
      if (
        event.pointerType === "touch"
        && shouldIgnoreTouchForPalmRejection(event.timeStamp, this.lastPenActiveAt)
      ) return;
      if (
        this.modeValue === "select"
        && shouldArbitrateTouchMarquee(
          this.options.touchMarqueeActivation ?? "hold",
          event.pointerType,
        )
      ) {
        if (pendingMarquee) {
          // A second finger joining mid-hold makes this a two-finger board
          // gesture: abandon the marquee and let both touches pan.
          discardPendingMarquee();
          return;
        }
        // Long-press arbitration: buffer the down and deliberate. The event
        // is not intercepted, so the board treats this finger as a pan
        // candidate until the hold resolves (see resolveMarqueeHold). Mouse
        // and pen skip arbitration and select immediately below.
        pendingMarquee = {
          pointerId: event.pointerId,
          arbiter: new TouchMarqueeArbiter(),
          events: [event],
          timer: setTimeout(resolveMarqueeHold, TOUCH_MARQUEE_HOLD_MS),
        };
        pendingMarquee.arbiter.begin(event.clientX, event.clientY);
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (zones && eraserTip) decide(false);
      if (this.modeValue !== "select") this.holdBoardForInk(snapshot);
      dispatchDown(event, snapshot);
    };
    const onPointerMove = (rawEvent: Event) => {
      const event = rawEvent as PointerEvent;
      const contact = this.boardContacts.get(event.pointerId);
      if (contact) moveBoardContact(contact, event.clientX, event.clientY, event.timeStamp);
      if (event.pointerType === "pen" && this.nativeDomPointers.has(event.pointerId)) this.lastPenActiveAt = event.timeStamp;
      if (this.nativeDomPointers.has(event.pointerId) || this.ignoredPointers.has(event.pointerId)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      // Pen hovers/moves keep the palm-rejection window open even for pens
      // whose driver reports hover moves; only tracked (button-down) pen
      // pointers reach the dispatch path below.
      if (event.pointerType === "pen") this.lastPenActiveAt = event.timeStamp;
      if (pendingMarquee && event.pointerId === pendingMarquee.pointerId) {
        pendingMarquee.events.push(event);
        // Too much travel during the hold commits the gesture to board pan;
        // the buffered events are dropped (they already panned live).
        if (pendingMarquee.arbiter.move(event.clientX, event.clientY) === "pan") discardPendingMarquee();
        return;
      }
      const previous = this.activePointers.get(event.pointerId);
      if (!previous) return;
      event.preventDefault();
      event.stopPropagation();
      const snapshot = this.options.board.getCameraSnapshot(true);
      this.syncEditorCamera(snapshot.camera);
      for (const sample of coalescedPointerSamples(event)) {
        dispatchMove(sample, snapshot);
      }
    };
    const onPointerUp = (rawEvent: Event) => {
      const event = rawEvent as PointerEvent;
      this.boardContacts.delete(event.pointerId);
      const frame = this.nativeInkBridge ? this.options.board.getCameraSnapshot(true) : undefined;
      if (frame) {
        const { left, top } = frame.viewport;
        this.nativeInkPresses.lift(event.pointerId, { camera: frame.camera, left, top });
      }
      const native = this.nativeDomPointers.delete(event.pointerId);
      if (native || this.ignoredPointers.delete(event.pointerId)) {
        event.preventDefault();
        event.stopPropagation();
        if (native) this.releaseBoardAfterInk();
        return;
      }
      if (pendingMarquee && event.pointerId === pendingMarquee.pointerId) {
        const tapped = pendingMarquee.arbiter.end() === "tap";
        const pendingEvents = pendingMarquee.events;
        discardPendingMarquee();
        // A cancelled touch never selects; its events already only panned.
        if (rawEvent.type !== "pointercancel" && tapped && this.modeValue === "select") {
          // Quick tap: replay down+up so js-draw click-selects (or clears the
          // selection on empty space), matching mouse behavior. This live up
          // is NOT stopped, so the board cleanly ends any pan it started.
          const snapshot = frame ?? this.options.board.getCameraSnapshot(true);
          dispatchDown(pendingEvents[0]!, snapshot);
          dispatchUp(event, snapshot);
        }
        return;
      }
      if (!this.activePointers.has(event.pointerId)) return;
      event.preventDefault();
      event.stopPropagation();
      if (this.eraseGesture && event.type === "pointercancel") {
        this.editor.toolController.dispatchInputEvent({ kind: InputEvtType.GestureCancelEvt });
      }
      dispatchUp(event, frame ?? this.options.board.getCameraSnapshot(true));
      this.releaseBoardAfterInk();
    };
    // Change hit regions for future presses only. An active stroke keeps its original owner.
    add("oll-ink-exclusions-changed", () => this.syncNativeInkExclusions(true));
    add("pointerdown", onPointerDown);
    add("pointermove", onPointerMove);
    add("pointerup", onPointerUp);
    add("pointercancel", onPointerUp);
    add("contextmenu", (event) => {
      if (this.modeValue !== "navigate") event.preventDefault();
    });
    const editor = this.editor;
    hostWindow?.addEventListener("copy", editor.copying, true);
    return () => {
      hostWindow?.removeEventListener("copy", editor.copying, true);
      for (const [name, listener] of listeners) {
        inputTarget.removeEventListener(name, listener, { capture: true });
      }
      if (this.nativeInkBridge && this.ownsNativeBridge()) {
        this.configureNativeInk(this.nativeInkBridge, [false, 0, 0, 0, 0, 1, this.penColor, 1]);
      }
      this.stopNativeInkExclusions();
      this.nativeInkZones?.dispose();
      for (const pointer of this.nativeInkPointers.values()) clearTimeout(pointer.waiting?.timer);
      this.nativeInkPointers.clear();
      this.nativeInkPresses.clear();
      this.nativeInkUnheard = [];
      this.nativeDomPointers.clear();
      this.ignoredPointers.clear();
      this.boardContacts.clear();
      if (this.activePointers.size) {
        // Cancel the tool before feeding up events to the input filters.
        // ContextMenuRecognizer only destroys its hold timer on pointer-up.
        const controller = this.editor.toolController;
        controller.dispatchInputEvent({ kind: InputEvtType.GestureCancelEvt });
        for (const pointer of this.activePointers.values()) {
          const current = Pointer.ofCanvasPoint(pointer.canvasPos, false, this.editor.viewport,
            pointer.id, pointer.device, pointer.isPrimary, pointer.pressure);
          controller.dispatchInputEvent({ kind: InputEvtType.PointerUpEvt, current, allPointers: [current] });
          try { inputTarget.releasePointerCapture(pointer.id); } catch { /* Already released. */ }
        }
        this.activePointers.clear();
        this.finishErase();
      }
      if (inputOwners.get(this.options.board) === this) this.releaseBoardAfterInk();
      discardPendingMarquee();
    };
  }

  private scheduleGeometryNotification(): void {
    if (this.geometryFrame !== undefined) return;
    const hostWindow = this.host.ownerDocument.defaultView;
    if (!hostWindow) {
      for (const listener of this.geometryListeners) listener();
      return;
    }
    this.geometryFrame = hostWindow.requestAnimationFrame(() => {
      this.geometryFrame = undefined;
      for (const listener of this.geometryListeners) listener();
    });
  }

  subscribeGeometry(listener: () => void): () => void {
    this.geometryListeners.add(listener);
    return () => this.geometryListeners.delete(listener);
  }

  private enableInfiniteCanvas(): void {
    // js-draw uses a fixed export rectangle by default and renders that rectangle
    // as a grey page boundary. Student ink lives on Octos' infinite board, so its
    // export bounds must follow the ink instead of appearing as a separate page.
    this.editor.dispatchNoAnnounce(this.editor.image.setAutoresizeEnabled(true), false);
  }

  private getSelectionColor(): string | null {
    const colors = this.selectedComponents.flatMap((component) => {
      if (!isRestylableComponent(component)) return [];
      const color = component.getStyle().color;
      return color ? [color] : [];
    });
    return colors.length > 0 ? Color4.average(colors).toHexString().slice(0, 7) : null;
  }

  private async restoreSavedDocument(): Promise<void> {
    const record = await this.store.load(this.options.storageKey);
    if (!record) {
      if (!this.changeRevision && !this.pendingEdits.size && !this.eraseGesture && !this.selectionDrag) this.rememberSaved(this.currentExport());
      this.emit();
      return;
    }
    await assertInkDocumentIntegrity(record);
    if (record.document_id !== this.options.documentId) {
      throw new InkRuntimeError("INK_INVALID_RECORD", "Saved ink document belongs to a different session");
    }
    const sourceSvg = new DOMParser().parseFromString(record.svg, "image/svg+xml").documentElement as unknown as SVGElement;
    this.aiWritingRecords = readAiWritingRecords(sourceSvg);
    await this.editor.loadDocument(record.svg);
    this.enableInfiniteCanvas();
    this.documentVersion = record.document_version;
    this.metadataRevision += 1;
    // Loading invalidates revision-zero geometry. Only a pristine editor
    // represents the stored baseline: input was live throughout the read.
    const edited = this.changeRevision !== 0 || this.pendingEdits.size > 0 || !!this.eraseGesture || !!this.selectionDrag;
    this.changeRevision += 1;
    if (edited) this.scheduleSave();
    else this.rememberSaved(this.currentExport());
    this.resetEditorViewport();
    // Request the initial Android paint independently of persistence.
    // js-draw never resolves a rerender on a zero-size display.
    if (!this.destroyPromise) void this.editor.queueRerender();
    this.emit();
  }

  get state(): InkRuntimeState {
    const geometry = this.contentGeometryCache.read(
      this.changeRevision,
      this.editor.image.getAllComponents(),
    );
    return {
      mode: this.modeValue,
      component_count: geometry.component_count,
      selected_count: this.selectedComponents.length,
      selection_revision: this.selectionRevision,
      content_revision: this.changeRevision,
      content_bounds: geometry.content_bounds,
      content_bounds_list: geometry.content_bounds_list,
      pen_color: this.penColor,
      selection_color: this.getSelectionColor(),
      selection_input: this.selectionInput,
      selection_mode: this.selectionMode,
      selection_transform_enabled: this.selectionTransformEnabled,
      document_version: this.documentVersion,
      saved: !this.pendingEdits.size && this.changeRevision === this.savedChangeRevision && this.metadataRevision === this.savedMetadataRevision,
    };
  }

  private createVectorRenderer(): {
    element: SVGSVGElement;
    renderer: SVGRenderer;
  } {
    const viewport = this.editor.viewport.getTemporaryClone();
    viewport.resetTransform(Mat33.identity);
    return SVGRenderer.fromViewport(viewport, {
      sanitize: false,
      useViewBoxForPositioning: true,
    });
  }

  private renderVectorComponent(
    component: AbstractComponent,
    id: string,
  ): InkVectorComponent {
    const { element, renderer } = this.createVectorRenderer();
    component.render(renderer);
    const wrapper = this.host.ownerDocument.createElementNS(
      "http://www.w3.org/2000/svg",
      "g",
    );
    wrapper.dataset.octosVectorComponentId = id;
    wrapper.dataset.octosVectorZ = String(component.getZIndex());
    for (const child of [...element.children]) {
      if (child.id === "js-draw-style-sheet") continue;
      wrapper.append(child);
    }
    return { id, z_index: component.getZIndex(), element: wrapper };
  }

  /**
   * Returns only vector components structurally changed since the preceding
   * call. Transform/style changes fall back to a complete component refresh;
   * ordinary pen additions, erasing and undo/redo remain incremental.
   */
  getVectorInkUpdate(): InkVectorUpdate {
    const components = this.editor.image.getAllComponents()
      .filter((component) => component.isSelectable())
      .sort((left, right) => left.getZIndex() - right.getZIndex());
    const ids = this.componentIds(components);
    const identities = components.map((component, index) => ({
      id: ids[index]!,
      reference: component,
    }));
    const plan = planInkVectorUpdate(
      this.vectorComponentRefs,
      identities,
      this.vectorRevision !== this.changeRevision,
    );
    const byId = new Map(identities.map(({ id, reference }) => [id, reference]));
    const update: InkVectorUpdate = {
      kind: plan.kind,
      revision: this.changeRevision,
      upsert: plan.upsert_ids.map((id) =>
        this.renderVectorComponent(byId.get(id)!, id)),
      remove_ids: plan.remove_ids,
    };
    if (plan.kind === "full") {
      update.root = this.createVectorRenderer().element;
    }
    this.vectorComponentRefs = byId;
    this.vectorRevision = this.changeRevision;
    return update;
  }

  subscribe(listener: (state: InkRuntimeState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  /** Update descriptions in place; keep the editor, undo stack, and active strokes. */
  setLocale(locale: string): void {
    this.options.locale = locale;
    Object.assign(this.editor.localization, getLocalizationTable([locale]));
  }

  setMode(mode: InkMode): void {
    if (this.destroyPromise) return;
    this.finishSelectionDrag(true);
    if (mode !== "draw") this.finishNativeStrokes();
    this.modeValue = mode;
    this.selectionTransformEnabled = false;
    this.selectionRegionValid = false;
    if (this.ownsInput()) this.options.board.setInputOwner(mode === "navigate" ? "runtime" : "ink");
    if (mode === "select" || mode === "erase" || (mode === "draw" && !this.nativeInkBridge)) {
      this.syncEditorCamera(this.options.board.getCameraState());
    }
    for (const pen of this.editor.toolController.getMatchingTools(PenTool)) pen.setEnabled(false);
    for (const eraser of this.editor.toolController.getMatchingTools(EraserTool)) eraser.setEnabled(false);
    for (const selection of this.editor.toolController.getMatchingTools(SelectionTool)) selection.setEnabled(false);
    if (mode !== "select") {
      this.selectedComponents = [];
      this.selectionGesture = [];
    }
    if (mode === "draw") this.getTool(PenTool).setEnabled(true);
    if (mode === "erase") this.getTool(EraserTool).setEnabled(true);
    if (mode === "select") {
      const selection = this.getTool(SelectionTool);
      selection.modeValue.set(this.selectionMode === "rectangle" ? SelectionMode.Rectangle : SelectionMode.Lasso);
      selection.setEnabled(true);
      restrictSelectionToTranslation(selection as unknown as SelectionToolAccess);
    }
    if (mode !== "draw") {
      for (const pointerId of [...this.nativeInkPointers.keys()]) this.cancelNativeInk(pointerId);
      this.nativeInkPresses.clear();
      this.nativeInkUnheard = [];
      this.nativeDomPointers.clear();
      this.releaseBoardAfterInk();
    }
    this.syncNativeInkCapture();
    this.emit();
  }

  private stepHistory(direction: "undo" | "redo"): void | Promise<void> {
    if (this.destroyPromise) return;
    const history = this.editor.history;
    const available = direction === "undo" ? history.undoStackSize : history.redoStackSize;
    if (!available) return;
    return this.finishEdit(this.provisionalStrokes.step(history, direction), direction === "undo");
  }

  undo(): void | Promise<void> { return this.stepHistory("undo"); }
  redo(): void | Promise<void> { return this.stepHistory("redo"); }

  selectAll(): void {
    if (this.destroyPromise) return;
    this.finishSelectionDrag(true);
    if (this.modeValue !== "select") this.setMode("select");
    const selection = this.getTool(SelectionTool);
    selection.setEnabled(true);
    this.selectionRegionValid = false;
    this.selectionGesture = [];
    selection.setSelection(this.editor.image.getAllComponents());
  }

  clearSelection(): void {
    if (this.destroyPromise) return;
    this.finishSelectionDrag(true);
    this.getTool(SelectionTool).clearSelection();
  }

  /**
   * The box of the stroke under a board point (within `tolerance` board units),
   * the smallest when strokes overlap; null when no stroke is there. Lets a
   * host point at one stroke of live handwriting.
   */
  strokeBoundsAt(point: { x: number; y: number }, tolerance = 12): InkSelectionBounds | null {
    let best: Rect2 | null = null;
    for (const component of this.editor.image.getAllComponents()) {
      if (!component.isSelectable()) continue;
      const box = component.getExactBBox();
      const near = box.grownBy(tolerance);
      if (!near.containsPoint(Vec2.of(point.x, point.y))) continue;
      if (!best || box.area < best.area) best = box;
    }
    return best ? { x: best.x, y: best.y, width: best.width, height: best.height } : null;
  }

  /** Removes the selected strokes, for example once something neat replaces them. Undo restores them. */
  async deleteSelection(): Promise<void> {
    if (this.destroyPromise) return;
    const components = this.selectedComponents;
    if (!components.length) return;
    this.clearSelection();
    await this.editor.dispatch(new Erase(components));
  }

  setSelectionMode(mode: InkSelectionMode): void {
    if (this.destroyPromise) return;
    this.selectionMode = mode;
    if (this.modeValue === "select") this.setMode("select");
    else this.emit();
  }

  setPenColor(color: string): void {
    if (this.destroyPromise) return;
    const parsed = Color4.fromHex(color);
    this.penColor = parsed.toHexString().slice(0, 7);
    this.getTool(PenTool).setColor(parsed);
    this.syncNativeInkCapture();
    this.emit();
  }

  setPenWidth(width: number): void {
    if (this.destroyPromise) return;
    if (!Number.isFinite(width)) return;
    this.getTool(PenTool).setThickness(Math.min(16, Math.max(1, width)));
    this.syncNativeInkCapture();
    this.emit();
  }

  setSelectionColor(color: string): void | Promise<void> {
    if (this.destroyPromise) return;
    const parsed = Color4.fromHex(color);
    const commands = this.selectedComponents.flatMap((component) =>
      isRestylableComponent(component) ? [component.updateStyle({ color: parsed })] : [],
    );
    if (commands.length === 0) return;
    return this.editor.dispatch(uniteCommands(commands));
  }

  private componentIds(components: AbstractComponent[]): string[] {
    return assignPersistentInkComponentIds(components, () => { this.metadataRevision += 1; });
  }

  private currentExport(): InkExport {
    const { documentId } = this.options;
    const cached = this.exported;
    if (cached && cached.documentId === documentId && cached.revision === this.changeRevision
      && cached.metadataRevision === this.metadataRevision) return cached;
    // Export can itself assign durable component IDs. Key the immutable string
    // by the resulting metadata revision, and never retain a mutable SVG tree.
    const svg = this.exportSvg().outerHTML;
    const snapshot = {
      documentId, svg, revision: this.changeRevision, metadataRevision: this.metadataRevision,
      containsAiWriting: this.aiWritingRecords.length > 0,
    };
    if (!this.eraseGesture && !this.selectionDrag && !this.pendingEdits.size && !this.ledgerCommand) this.exported = snapshot;
    return snapshot;
  }

  private rememberSaved(snapshot: InkExport): void {
    this.savedSvg = snapshot.svg;
    this.savedChangeRevision = snapshot.revision;
    this.savedMetadataRevision = snapshot.metadataRevision;
  }

  private exportSvg(): SVGElement {
    this.componentIds(this.editor.image.getAllComponents().filter((component) => component.isSelectable()));
    const svg = this.editor.toSVG();
    writeAiWritingRecords(svg, this.aiWritingRecords);
    return svg;
  }

  private acceptOperation<T>(start: () => Promise<T>): Promise<T> {
    if (this.destroyPromise) return Promise.reject(new InkRuntimeError("INK_INVALID_RECORD", "Ink runtime is closed"));
    const operation = start().finally(() => this.operations.delete(operation));
    this.operations.add(operation);
    return operation;
  }

  /** One artifact is one undoable addition; consumption survives user edits. */
  async writeAiPaths(artifactId: string, paths: string[], color = "#84523c"): Promise<boolean> {
    return this.acceptOperation(() => this.commitAiPaths(artifactId, paths, color));
  }

  /**
   * Replace the selected strokes with AI paths in one undoable command, but only
   * if the selection, its strokes and the document are exactly those captured in
   * `expected`. One undo restores the original strokes.
   */
  async replaceSelectionWithAiPaths(
    artifactId: string,
    paths: string[],
    expected: { source: InkSelectionSnapshot; selectionRevision: number; contentRevision: number },
    color = "#243c39",
  ): Promise<boolean> {
    return this.acceptOperation(() => this.commitAiPaths(artifactId, paths, color, expected));
  }

  private async commitAiPaths(
    artifactId: string,
    paths: string[],
    color: string,
    expected?: { source: InkSelectionSnapshot; selectionRevision: number; contentRevision: number },
  ): Promise<boolean> {
    await this.ready;
    if (!artifactId || artifactId.length > 512 || paths.length === 0 || paths.length > 2048
      || paths.some((path) => !path || path.length > 200_000)
      || paths.reduce((sum, path) => sum + path.length, 0) > 4_000_000) {
      throw new InkRuntimeError("INK_INVALID_RECORD", "AI writing exceeds its geometry budget");
    }
    if (this.aiWritingRecords.some((record) => record.artifact_id === artifactId)) {
      // A prior save may have failed. Persist the current user-edited document,
      // never reconstruct missing strokes from an already consumed artifact.
      await this.enqueueSave();
      return false;
    }
    if (this.aiWritingRecords.length >= 4096) {
      throw new InkRuntimeError("INK_INVALID_RECORD", "AI writing ledger is full");
    }
    const replacing = expected ? [...this.selectedComponents] : [];
    if (expected) {
      const expectedIds = expected.source.component_ids ?? [];
      const selectedIds = this.componentIds(replacing);
      // Revisions still describe the old selection until a chunked move finishes.
      if (this.selectionDrag || this.pendingEdits.size
        || this.options.documentId !== expected.source.document_id
        || this.changeRevision !== expected.contentRevision
        || this.selectionRevision !== expected.selectionRevision
        || !expectedIds.length || expectedIds.length !== selectedIds.length
        || new Set(expectedIds).size !== expectedIds.length
        || selectedIds.some((id) => !expectedIds.includes(id))) {
        throw new InkRuntimeError("INK_INVALID_RECORD", "The selected handwriting changed before replacement");
      }
    }
    const components = paths.map((path) => Stroke.fromFilled(path, Color4.fromHex(color)));
    components.forEach(markAiInkComponent);
    const componentIds = ensurePersistentInkComponentIds(components);
    const command = uniteCommands([
      ...(expected ? [new Erase(replacing)] : []),
      ...components.map((component) => this.editor.image.addComponent(component)),
    ],
      { description: /^zh(?:-|$)/i.test(this.options.locale ?? this.host.ownerDocument.documentElement.lang)
        ? "小章鱼板书" : "Octos board writing" });
    this.ledgerCommand = command;
    try {
      if (expected) this.clearSelection();
      // Filled-stroke additions are synchronous. Keep dispatch and the ledger in
      // the same JS turn so neither autosave nor another writer can observe half.
      this.editor.dispatch(command);
      this.aiWritingRecords.push({ artifact_id: artifactId, component_ids: componentIds });
      this.metadataRevision += 1;
      this.changeRevision += 1;
    } catch (cause) {
      command.unapply(this.editor);
      throw cause;
    } finally {
      this.ledgerCommand = undefined;
    }
    // Geometry and consumption metadata share one checksummed storage record.
    // On storage failure keep the visible transaction available for save retry.
    await this.enqueueSave();
    this.emit();
    return true;
  }

  saveNow(): Promise<InkDocumentRecord | null> {
    if (this.destroyPromise) return this.destroyPromise.then(() => null);
    return this.enqueueSave();
  }

  private enqueueSave(): Promise<InkDocumentRecord | null> {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    // Pointer-up can start a chunked transform. Recheck all barriers before
    // taking the immutable snapshot, even for autosave and teardown.
    const gesture = this.eraseGesture ?? this.selectionDrag;
    if (!this.restored || gesture || this.pendingEdits.size) {
      const ready = !this.restored ? this.ready : gesture?.done ?? Promise.all(this.pendingEdits);
      const deferred = ready.then(() => this.enqueueSave()).finally(() => this.deferredSaves.delete(deferred));
      this.deferredSaves.add(deferred);
      return deferred;
    }
    const snapshot = this.currentExport();
    if (this.saving === snapshot) return this.saveQueue;
    this.saving = snapshot;
    const { svg, documentId, containsAiWriting } = snapshot;
    // Compare only at the head of the queue. An older pending write can
    // change the stored SVG even when this edit restored the previous one.
    this.saveQueue = this.saveQueue.catch(() => null).then(async () => {
      let record: InkDocumentRecord | null = null;
      if (svg !== this.savedSvg) {
        record = await createInkDocumentRecord({
          documentId,
          documentVersion: this.documentVersion + 1,
          editorVersion: __js_draw__version.number,
          svg,
          containsAiWriting,
        });
        await this.store.save(this.options.storageKey, record);
        this.documentVersion = record.document_version;
      }
      this.rememberSaved(snapshot);
      this.emit();
      return record;
    }).finally(() => {
      if (this.saving === snapshot) this.saving = undefined;
    });
    return this.saveQueue;
  }

  /**
   * Append a previously saved, immutable ink document to this document.
   *
   * Replaying a lesson uses a fresh document so old annotations do not cover
   * the lesson. Once playback finishes, the host calls this method to restore
   * the earlier annotations alongside anything written during the replay. The
   * source record is only read; the merged result is saved under this
   * runtime's own storage key.
   */
  mergeSavedDocument(storageKey: string, documentId: string): Promise<InkDocumentRecord | null> {
    return this.acceptOperation(() => this.mergeDocument(storageKey, documentId));
  }

  private async mergeDocument(storageKey: string, documentId: string): Promise<InkDocumentRecord | null> {
    await this.ready;
    await this.enqueueSave();
    const source = await readInkDocumentForMerge(
      this.store,
      storageKey,
      documentId,
    );
    if (!source) return null;
    if (source.document_id === this.options.documentId) return null;
    // A save must wait for the entire import as well as any independent
    // history commands that started while the loader was yielding.
    const importing = this.importDocument(source).finally(() => this.pendingEdits.delete(importing));
    this.pendingEdits.add(importing);
    await importing;
    this.emit();
    return this.enqueueSave();
  }

  private async importDocument(source: InkDocumentRecord): Promise<void> {
    const sourceSvg = new DOMParser().parseFromString(source.svg, "image/svg+xml").documentElement as unknown as SVGElement;
    const sourceRecords = readAiWritingRecords(sourceSvg);
    await this.editor.loadDocument(source.svg, true);
    const existing = new Set(this.aiWritingRecords.map((record) => record.artifact_id));
    const added = sourceRecords.filter((record) => !existing.has(record.artifact_id));
    this.aiWritingRecords.push(...added);
    if (added.length) this.metadataRevision += 1;
    this.enableInfiniteCanvas();
    this.resetEditorViewport();
    this.changeRevision += 1;
  }

  async captureSelectionSnapshot(onCaptured?: (selection: { bounds: InkSelectionBounds; region?: InkSelectionRegion }) => void): Promise<InkSelectionSnapshot> {
    if (this.destroyPromise) throw new InkRuntimeError("INK_INVALID_RECORD", "Ink runtime is closed");
    // Attach stable IDs before saving. js-draw recreates its private component
    // IDs when loading SVG, but preserves these data-* attributes.
    this.componentIds(this.selectedComponents);
    const region: InkSelectionRegion | undefined = this.selectionRegionValid && this.selectionMode === "rectangle"
      ? inkSelectionRectangleRegion(this.selectionGesture)
      : this.selectionRegionValid
        ? inkSelectionPathRegion(this.selectionGesture)
        : undefined;
    if (onCaptured && this.selectedComponents.length) {
      const bounds = Rect2.union(...this.selectedComponents.map((component) => component.getExactBBox()));
      onCaptured({ bounds: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height }, region });
    }
    const captured = createInkSelectionSnapshot({
      components: this.selectedComponents,
      documentId: this.options.documentId,
      documentVersion: this.documentVersion,
      ...(region ? { region } : {}),
    });
    // SVG, region and component identities are frozen before persistence yields.
    // A selection change during save must not alter this utterance's source.
    void captured.catch(() => undefined);
    await this.saveNow();
    return { ...await captured, document_version: this.documentVersion };
  }

  /** Return the current bounds of the exact strokes captured by a source. */
  getSelectionSourceBounds(snapshot: InkSelectionSnapshot): InkSelectionBounds | null {
    if (
      snapshot.format_version !== INK_SELECTION_FORMAT_VERSION
      && snapshot.format_version !== AI_INK_SELECTION_FORMAT_VERSION
    ) return null;
    const componentIds = snapshot.component_ids;
    if (!componentIds?.length) return null;
    // js-draw temporarily removes a transforming selection from the ordinary
    // image list. Include the live selection so callers can follow it before
    // pointer-up, not just after the move command is committed.
    const available = [...new Set([
      ...this.selectedComponents,
      ...this.editor.image.getAllComponents(),
    ])];
    const components = componentIds.map((componentId) =>
      available.find((component) => hasPersistentInkComponentId(component, componentId))
    );
    if (components.some((component) => !component)) return null;
    const liveSelection = this.getTool(SelectionTool).getSelection();
    const liveSelected = new Set(liveSelection?.getSelectedObjects() ?? []);
    const liveTransform = liveSelection?.getTransform();
    const bounds = Rect2.union(...components.map((component) => {
      const exact = component!.getExactBBox();
      return liveTransform && liveSelected.has(component!)
        ? exact.transformedBoundingBox(liveTransform)
        : exact;
    }));
    return {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
    };
  }

  /**
   * Check whether the immutable strokes behind an assistance source still
   * exist in the current document. `null` means the snapshot predates source
   * tracking and cannot be checked safely.
   */
  hasSelectionSource(snapshot: InkSelectionSnapshot): boolean | null {
    if (snapshot.format_version === INK_SELECTION_FORMAT_VERSION || snapshot.format_version === AI_INK_SELECTION_FORMAT_VERSION) {
      // js-draw temporarily removes selected components from the ordinary
      // image list while it prepares a move command. They still exist in the
      // live selection and must not be reported as erased during that window.
      const liveSelected = this.getTool(SelectionTool).getSelection()?.getSelectedObjects() ?? [];
      const components = [...new Set([
        ...liveSelected,
        ...this.editor.image.getAllComponents(),
      ])];
      return inkSelectionSourceExists(
        snapshot,
        (componentId) => components.some((component) =>
          hasPersistentInkComponentId(component, componentId)
        ),
      );
    }
    // Older snapshots contain js-draw's transient in-memory IDs. They remain
    // readable, but after a reload their absence cannot prove an erase. New
    // captures use the persistent format above.
    return null;
  }

  serialize(): string { return this.currentExport().svg; }

  private retireInput(replaced = false): void {
    if (!this.removeInputListeners) return;
    this.editor.acceptingPaste = false;
    this.mounted!.disconnectClipboard();
    this.host.inert = true;
    this.finishNativeStrokes();
    this.finishSelectionDrag(true);
    this.disconnectInput(replaced);
  }

  private finishNativeStrokes(): void {
    // A completed native stroke may still be waiting for its matching DOM
    // press. Resolve it with the normal timeout policy while we own the board.
    for (const [id, pointer] of this.nativeInkPointers) {
      if (pointer.waiting?.ended) this.settleNativeInk(id, pointer, true);
    }
  }

  private disconnectInput(replaced = false): void {
    this.unsubscribeCamera?.();
    this.unsubscribeCamera = undefined;
    this.removeInputListeners?.();
    this.removeInputListeners = undefined;
    const { board, viewport } = this.options;
    if (!replaced && this.ownsInput()) board.setInputOwner("runtime");
    if (inputOwners.get(board) === this) inputOwners.delete(board);
    const win = viewport.ownerDocument.defaultView as NativeInkWindow | null;
    if (win && this.ownsNativeBridge()) delete win.__octosNativeInkBatch;
    if (win && nativeOwners.get(win) === this) nativeOwners.delete(win);
    this.nativeBatch = undefined;
    this.nativeInkBridge = null;
    this.nativeInkZones = undefined;
    this.geometryListeners.clear();
  }

  private releaseEditor(): void {
    const mounted = this.mounted;
    if (!mounted) return;
    const key = mounted.options.storageKey;
    if (writers.get(key) === this) writers.delete(key);
    this.mounted = undefined;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    if (this.geometryFrame !== undefined) mounted.host.ownerDocument.defaultView?.cancelAnimationFrame(this.geometryFrame);
    this.listeners.clear();
    mounted.editor.onEdit = undefined;
    for (const subscription of this.editorSubscriptions.splice(0)) subscription.remove();
    this.vectorComponentRefs = null;
    this.selectedComponents = [];
    mounted.dispose();
  }

  private async drainOperations(): Promise<void> {
    // An accepted clipboard read can start a second asynchronous SVG import.
    while (this.operations.size || this.editor.pastes.size) {
      await Promise.allSettled([...this.operations, ...this.editor.pastes]);
    }
    await Promise.allSettled(this.pendingEdits);
    // Deferred requests must see their own result before the final retry.
    await Promise.allSettled(this.deferredSaves);
    await this.saveQueue.catch(() => null);
  }

  private async flushChanges(): Promise<void> {
    // A command already dispatched can publish its revision during a write.
    do {
      await this.enqueueSave();
    } while (this.pendingEdits.size || this.changeRevision !== this.savedChangeRevision
      || this.metadataRevision !== this.savedMetadataRevision);
  }

  destroy(): Promise<void> {
    if (this.destroyPromise) return this.destroyPromise;
    // Publish before disconnecting: host callbacks may synchronously re-enter.
    this.destroyPromise = closeEditor(
      this.ready.finally(() => this.drainOperations()),
      () => this.flushChanges(),
      () => this.releaseEditor(),
      () => this.changeRevision !== 0 || this.pendingEdits.size > 0,
    );
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.retireInput();
    return this.destroyPromise;
  }

  private scheduleSave(): void {
    if (this.destroyPromise) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    // Keep a failed autosave dirty for a later edit or explicit save. Callers
    // joining the same write still receive the original rejection.
    this.saveTimer = setTimeout(() => { void this.saveNow().catch(() => undefined); }, this.autosaveDelay);
  }

  private emit(): void {
    const state = this.state;
    for (const listener of this.listeners) listener(state);
  }
}

export function mountInkRuntime(options: MountInkRuntimeOptions): InkRuntime {
  return InkRuntime.mount(options);
}
