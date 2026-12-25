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
