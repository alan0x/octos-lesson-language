/**
 * js-draw 1.33 installs anonymous document clipboard handlers and a resize
 * observer (or window resize handler) in its constructor. remove() only
 * detaches the container and tools. Scope interception to that synchronous
 * call, restoring even inherited methods before any editor setup or await.
 */
export function mountEditor<T extends { remove(): void }>(
  host: HTMLElement, create: () => T,
): { editor: T; dispose: () => void } {
  const restore: Array<() => void> = [];
  const cleanup: Array<() => void> = [];
  function replace(target: object, key: string, value: unknown): void {
    const previous = Object.getOwnPropertyDescriptor(target, key);
    Object.defineProperty(target, key, { configurable: true, writable: true, value });
    restore.push(() => {
      if (previous) Object.defineProperty(target, key, previous);
      else Reflect.deleteProperty(target, key);
    });
  }

  let editor: T | undefined;
  function dispose(): void {
    const canvases = host.querySelectorAll("canvas");
    try {
      editor?.remove();
    } finally {
      for (const release of cleanup.splice(0)) release();
      for (const canvas of canvases) {
        canvas.width = 0;
        canvas.height = 0;
      }
      host.remove();
    }
  }

  try {
    try {
      // js-draw uses the module's globals even if the host was adopted.
      for (const target of [document, window] as EventTarget[]) {
        const add = target.addEventListener;
        replace(target, "addEventListener", function (this: EventTarget | undefined, type: string,
          listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions) {
          const receiver = this ?? target;
          add.call(receiver, type, listener, options);
          if (!listener || receiver !== target) return;
          const capture = typeof options === "boolean" ? options : !!options?.capture;
          cleanup.push(() => target.removeEventListener(type, listener, { capture }));
        });
      }
      if (typeof window.ResizeObserver === "function") {
        replace(window, "ResizeObserver", class extends window.ResizeObserver {
          constructor(callback: ResizeObserverCallback) {
            super(callback);
            cleanup.push(() => this.disconnect());
          }
        });
      }
      editor = create();
    } finally {
      for (const reset of restore.reverse()) reset();
    }
    return { editor, dispose };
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
