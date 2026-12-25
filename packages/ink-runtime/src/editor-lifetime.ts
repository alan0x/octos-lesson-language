interface Registration {
  type: string;
  listener: EventListenerOrEventListenerObject;
  capture: boolean;
  controller: AbortController;
  retire(): void;
}

interface Owner {
  registrations: Set<Registration>;
  observers: ResizeObserver[];
}

const constructing: Owner[] = [];

// A browser may remove a later registration of the same callback on abort.
// Retire the old controller on explicit removal, once or caller cancellation.
interface Registry {
  entries: Set<Registration>;
  restore(): void;
}

const registrations = new WeakMap<EventTarget, Registry>();

function captureOf(options?: boolean | EventListenerOptions): boolean {
  return typeof options === "boolean" ? options : !!options?.capture;
}

function interceptRemovals(target: EventTarget): Registry {
  const existing = registrations.get(target);
  if (existing) return existing;
  const entries = new Set<Registration>();
  const previous = Object.getOwnPropertyDescriptor(target, "removeEventListener");
  const remove = target.removeEventListener;
  function removeListener(this: EventTarget | undefined, type: string,
    listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions): void {
    const receiver = this ?? target;
    if (receiver === target && listener) {
      for (const entry of entries) {
        if (entry.listener === listener && entry.type === type && entry.capture === captureOf(options)) {
          entry.retire();
          break;
        }
      }
    }
    remove.call(receiver, type, listener, options);
  }
  Object.defineProperty(target, "removeEventListener", { configurable: true, writable: true, value: removeListener });
  const registry = {
    entries,
    restore() {
      registrations.delete(target);
      if (target.removeEventListener !== removeListener) return;
      if (previous) Object.defineProperty(target, "removeEventListener", previous);
      else Reflect.deleteProperty(target, "removeEventListener");
    },
  };
  registrations.set(target, registry);
  return registry;
}

// js-draw 1.33 installs anonymous clipboard and resize handlers during
// construction. Patch the module globals once, even on synchronous re-entry.
function intercept(restore: Array<() => void>): void {
  function replace(target: object, key: string, value: unknown): void {
    const previous = Object.getOwnPropertyDescriptor(target, key);
    Object.defineProperty(target, key, { configurable: true, writable: true, value });
    restore.push(() => {
      if (previous) Object.defineProperty(target, key, previous);
      else Reflect.deleteProperty(target, key);
    });
  }
  for (const target of [document, window] as EventTarget[]) {
    const add = target.addEventListener;
    replace(target, "addEventListener", function (this: EventTarget | undefined, type: string,
      listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions) {
      const receiver = this ?? target;
      const owner = constructing.at(-1);
      if (!owner || !listener || receiver !== target
        || (target === document ? type !== "copy" && type !== "paste" : type !== "resize")) {
        return add.call(receiver, type, listener, options);
      }
      const capture = captureOf(options);
      const signal = typeof options === "object" ? options?.signal : undefined;
      const once = typeof options === "object" && options?.once;
      if (signal?.aborted) return;
      const registry = interceptRemovals(target);
      for (const entry of registry.entries) {
        if (entry.listener === listener && entry.type === type && entry.capture === capture) return;
      }
      // Use the original identity so the browser ignores duplicates, even
      // when the first registration predates this mount.
      const controller = new AbortController();
      const entry: Registration = {
        type, listener, capture, controller,
        retire() {
          if (!registry.entries.delete(entry)) return;
          owner.registrations.delete(entry);
          signal?.removeEventListener("abort", cancel);
          if (once) target.removeEventListener(type, entry.retire, { capture });
          if (!registry.entries.size) registry.restore();
        },
      };
      const cancel = () => {
        entry.retire();
        controller.abort();
      };
      registry.entries.add(entry);
      owner.registrations.add(entry);
      signal?.addEventListener("abort", cancel, { once: true });
      if (once) add.call(target, type, entry.retire, { capture, once: true });
      add.call(target, type, listener, { ...(typeof options === "object" ? options : {}), capture, signal: controller.signal });
    });
  }
  if (typeof window.ResizeObserver === "function") {
    replace(window, "ResizeObserver", class extends window.ResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        super(callback);
        constructing.at(-1)?.observers.push(this);
      }
    });
  }
}

export function mountEditor<T extends { remove(): void }>(
  host: HTMLElement, create: () => T,
): { editor: T; disconnectClipboard: () => void; dispose: () => void } {
  const restore: Array<() => void> = [];
  const owner: Owner = { registrations: new Set(), observers: [] };
  let editor: T | undefined;
  let disposed = false;

  function disconnect(clipboardOnly: boolean): void {
    for (const entry of owner.registrations) {
      if (clipboardOnly && entry.type === "resize") continue;
      entry.retire();
      entry.controller.abort();
    }
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    const canvases = host.querySelectorAll("canvas");
    try {
      editor?.remove();
    } finally {
      disconnect(false);
      for (const observer of owner.observers.splice(0)) observer.disconnect();
      for (const canvas of canvases) {
        canvas.width = 0;
        canvas.height = 0;
      }
      host.remove();
    }
  }

  try {
    constructing.push(owner);
    try {
      if (constructing.length === 1) intercept(restore);
      editor = create();
    } finally {
      constructing.pop();
      for (const reset of restore.reverse()) reset();
    }
    return { editor, disconnectClipboard: () => disconnect(true), dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}

/** A failed restore must never overwrite the saved source. Always release after the last write settles. */
export async function closeEditor(
  ready: Promise<void>, flush: () => Promise<void>, release: () => void,
  hasUnsavedEdits: () => boolean = () => false,
): Promise<void> {
  try {
    try { await ready; } catch (error) {
      if (hasUnsavedEdits()) throw error;
      return;
    }
    await flush();
  } finally {
    release();
  }
}
