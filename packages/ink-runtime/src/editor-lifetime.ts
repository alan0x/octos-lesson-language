interface Registration {
  target: EventTarget;
  type: string;
  listener: EventListenerOrEventListenerObject;
  capture: boolean;
  signal?: AbortSignal;
}

interface Owner {
  registrations: Registration[];
  observers: ResizeObserver[];
}

const constructing: Owner[] = [];
// A duplicate registered by an outer constructor after an inner one returns
// still belongs to the first registrant.
const owned = new WeakMap<EventListenerOrEventListenerObject, Set<Registration>>();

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
      add.call(receiver, type, listener, options);
      if (!owner || !listener || receiver !== target) return;
      if (target === document ? type !== "copy" && type !== "paste" : type !== "resize") return;
      const capture = typeof options === "boolean" ? options : !!options?.capture;
      const signal = typeof options === "object" ? options?.signal : undefined;
      if (signal?.aborted) return;
      const entries = owned.get(listener) ?? new Set<Registration>();
      for (const entry of entries) {
        if (!entry.signal?.aborted && entry.target === target && entry.type === type && entry.capture === capture) return;
      }
      const entry = { target, type, listener, capture, signal };
      owned.set(listener, entries.add(entry));
      owner.registrations.push(entry);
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
  const owner: Owner = { registrations: [], observers: [] };
  let editor: T | undefined;
  let disposed = false;

  function disconnect(clipboardOnly: boolean): void {
    owner.registrations = owner.registrations.filter(entry => {
      const { target, type, listener, capture, signal } = entry;
      if (clipboardOnly && type === "resize") return true;
      owned.get(listener)?.delete(entry);
      if (!signal?.aborted) target.removeEventListener(type, listener, { capture });
      return false;
    });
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
): Promise<void> {
  try {
    try { await ready; } catch { return; }
    await flush();
  } finally {
    release();
  }
}
