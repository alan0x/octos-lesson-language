import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { closeEditor, mountEditor } from "../src/editor-lifetime.js";

function environment(t: TestContext) {
  let disconnected = 0;
  const doc = new EventTarget();
  const win = Object.assign(new EventTarget(), {
    ResizeObserver: class { disconnect() { disconnected++; } },
  });
  Object.assign(globalThis, { document: doc, window: win });
  t.after(() => {
    Reflect.deleteProperty(globalThis, "document");
    Reflect.deleteProperty(globalThis, "window");
  });
  const calls: string[] = [];
  const create = () => {
    const record = (event: Event) => calls.push(event.type);
    document.addEventListener("copy", record);
    document.addEventListener("paste", record, { capture: true });
    window.addEventListener("resize", record, true);
    new window.ResizeObserver(() => {});
    return { remove() {} };
  };
  const send = () => {
    for (const type of ["copy", "paste"]) doc.dispatchEvent(new Event(type));
    win.dispatchEvent(new Event("resize"));
    return calls.splice(0);
  };
  const canvases = Array.from({ length: 2 }, () => ({ width: 1920, height: 1080 }));
  const host = { querySelectorAll: () => canvases, remove() {} } as unknown as HTMLElement;
  return { create, host, canvases, send, disconnected: () => disconnected };
}

test("each ink mount releases only its own clipboard, resize and canvas resources", (t) => {
  const { create, host, canvases, send, disconnected } = environment(t);
  const original = window.ResizeObserver;
  let external = 0;
  document.addEventListener("copy", () => external++);
  for (let cycle = 1; cycle <= 7; cycle++) {
    for (const canvas of canvases) Object.assign(canvas, { width: 1920, height: 1080 });
    const { dispose } = mountEditor(host, create);
    assert.equal(Object.hasOwn(document, "addEventListener"), false);
    assert.equal(window.ResizeObserver, original);
    assert.deepEqual(send(), ["copy", "paste", "resize"]);
    dispose();
    assert.deepEqual(send(), []);
    assert.equal(disconnected(), cycle);
    assert.ok(canvases.every(canvas => !canvas.width && !canvas.height));
  }
  assert.equal(external, 14);
});

test("failed construction and removal both restore globals and release editor resources", (t) => {
  const { create, host, canvases, send, disconnected } = environment(t);
  const original = window.ResizeObserver;
  assert.throws(() => mountEditor(host, () => { create(); throw new Error("construction"); }), /construction/);
  assert.equal(window.ResizeObserver, original);
  assert.equal(Object.hasOwn(window, "addEventListener"), false);
  assert.deepEqual(send(), []);
  const mounted = mountEditor(host, () => ({ ...create(), remove() { throw new Error("removal"); } }));
  assert.throws(mounted.dispose, /removal/);
  assert.deepEqual(send(), []);
  assert.equal(disconnected(), 2);
  assert.ok(canvases.every(canvas => canvas.width === 0 && canvas.height === 0));
});

test("a pending final write keeps the editor alive until rejection, then releases both surfaces", async (t) => {
  const { create, host, canvases, send, disconnected } = environment(t);
  const mounted = mountEditor(host, create);
  let fail!: (reason: Error) => void;
  const writing = new Promise<void>((_, reject) => { fail = reject; });
  const closed = closeEditor(Promise.resolve(), () => writing, mounted.dispose);
  await Promise.resolve();
  assert.deepEqual(send(), ["copy", "paste", "resize"]);
  assert.ok(canvases.every(canvas => canvas.width && canvas.height));
  fail(new Error("offline"));
  await assert.rejects(closed, /offline/);
  assert.deepEqual(send(), []);
  assert.equal(disconnected(), 1);
  assert.ok(canvases.every(canvas => canvas.width === 0 && canvas.height === 0));
});

test("restore errors release clipboard listeners without writing", async (t) => {
  const { create, host, send } = environment(t);
  const mounted = mountEditor(host, create);
  await closeEditor(Promise.reject(new Error("load")), async () => assert.fail("unexpected save"), mounted.dispose);
  assert.deepEqual(send(), []);
});

for (const throwing of [false, true]) {
  test(`nested editor retains its listeners and observer after outer ${throwing ? "failure" : "disposal"}`, (t) => {
    const { host, create, send, disconnected } = environment(t);
    const original = Object.getOwnPropertyDescriptors(window);
    let inner!: ReturnType<typeof mountEditor>;
    const outer = () => mountEditor(host, () => {
      const observer = window.ResizeObserver;
      const result = create();
      inner = mountEditor(host, create);
      assert.equal(window.ResizeObserver, observer);
      assert.equal(send().length, 6);
      if (throwing) throw new Error("outer");
      return result;
    });
    if (throwing) assert.throws(outer, /outer/);
    else outer().dispose();
    assert.equal(Object.hasOwn(window, "addEventListener"), false);
    assert.equal(Object.hasOwn(document, "addEventListener"), false);
    assert.equal(disconnected(), 1);
    assert.deepEqual(send(), ["copy", "paste", "resize"]);
    inner.disconnectClipboard();
    assert.deepEqual(send(), ["resize"]);
    inner.dispose();
    inner.dispose();
    assert.equal(disconnected(), 2);
    assert.deepEqual(Object.getOwnPropertyDescriptors(window), original);
    assert.deepEqual(send(), []);
  });
}

test("only live distinct editor registrations are removed", (t) => {
  const { host } = environment(t);
  const removed = t.mock.method(document, "removeEventListener");
  const listener = () => {};
  const mounted = mountEditor(host, () => {
    document.addEventListener("paste", listener, { signal: AbortSignal.abort() });
    document.addEventListener("copy", listener);
    document.addEventListener("copy", listener, { capture: false });
    document.addEventListener("copy", listener, true);
    document.addEventListener("change", listener);
    return { remove() {} };
  });
  document.addEventListener("paste", listener);
  mounted.dispose();
  assert.deepEqual(removed.mock.calls.map(call => call.arguments[0]), ["copy", "copy"]);
});

test("a duplicate registration after returning from a nested mount stays with its first owner", t => {
  const { host } = environment(t);
  let calls = 0;
  const create = () => {
    document.addEventListener("paste", listener);
    return { remove() {} };
  };
  const listener = () => { calls++; };
  let inner!: ReturnType<typeof mountEditor>;
  const outer = mountEditor(host, () => {
    inner = mountEditor(host, create);
    return create();
  });
  outer.dispose();
  document.dispatchEvent(new Event("paste"));
  assert.equal(calls, 1);
  inner.dispose();
  document.dispatchEvent(new Event("paste"));
  assert.equal(calls, 1);
});

test("an explicit removal also removes a pre-existing duplicate while mounted", t => {
  const { host } = environment(t);
  let calls = 0;
  const listener = () => { calls++; };
  document.addEventListener("paste", listener);
  const mounted = mountEditor(host, () => {
    document.addEventListener("paste", listener);
    return { remove() {} };
  });
  document.dispatchEvent(new Event("paste"));
  assert.equal(calls, 1);
  document.removeEventListener("paste", listener);
  document.dispatchEvent(new Event("paste"));
  mounted.dispose();
  document.dispatchEvent(new Event("paste"));
  assert.equal(calls, 1);
});

test("restore failure with accepted edits rejects shutdown after releasing the editor", async t => {
  const { create, host, send, disconnected } = environment(t);
  const mounted = mountEditor(host, create);
  const error = new Error("storage read failed");
  await assert.rejects(closeEditor(Promise.reject(error), async () => assert.fail("unexpected save"),
    mounted.dispose, () => true), error);
  assert.deepEqual(send(), []);
  assert.equal(disconnected(), 1);
});

for (const end of ["once", "remove", "abort"]) {
  test(`a listener registered again by the host survives editor ${end}`, t => {
    const { host } = environment(t);
    const controller = new AbortController();
    let calls = 0;
    const listener = { handleEvent() { calls++; } };
    const mounted = mountEditor(host, () => {
      document.addEventListener("copy", listener, { capture: true, once: end === "once", signal: controller.signal });
      return { remove() {} };
    });
    if (end === "once") document.dispatchEvent(new Event("copy"));
    else if (end === "remove") document.removeEventListener("copy", listener, { capture: true });
    else controller.abort();
    assert.equal(Object.hasOwn(document, "removeEventListener"), false);
    document.dispatchEvent(new Event("copy"));
    assert.equal(calls, end === "once" ? 1 : 0);
    document.addEventListener("copy", listener, true);
    mounted.dispose();
    document.dispatchEvent(new Event("copy"));
    assert.equal(calls, end === "once" ? 2 : 1);
  });
}
