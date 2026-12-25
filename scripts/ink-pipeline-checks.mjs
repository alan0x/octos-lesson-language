// Runs inside the ink-zones browser fixture with the real editor and a native bridge stand-in.
export async function checkInkPipeline() {
  const { ink, view, OctosNativeInk: bridge } = window;
  const board = document.querySelector('#board');
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  const count = (object, name) => {
    const original = object[name];
    let calls = 0;
    object[name] = function (...args) {
      calls++;
      return original.apply(this, args);
    };
    return () => calls;
  };
  const resets = count(ink.editor.viewport, 'resetTransform');
  const paints = count(ink.editor, 'queueRerender');
  const configs = count(bridge, 'configure');
  const projections = count(ink.options, 'inkZones');
  const viewport = view.getCameraSnapshot().viewport;
  for (const mode of ['draw', 'navigate']) {
    ink.setMode(mode);
    const baseline = [resets(), paints(), configs(), projections()];
    for (let i = 1; i <= 40; i++) {
      const camera = { panX: -15 * i, panY: 0, scale: mode === 'draw' ? 1 : 1.25 };
      ink.updateWorldLayer({ viewport, camera, settled: false });
      check(ink.camera.panX === camera.panX, 'logical camera follows every frame');
    }
    check(resets() === baseline[0] && paints() === baseline[1], mode + ' repainted a hidden editor');
    check(configs() === baseline[2], mode + ' reconfigured unchanged native capture');
    check(projections() === baseline[3] + 40, 'one projection per frame');
    ink.updateWorldLayer({ viewport, camera: ink.camera, settled: true });
    check(resets() === baseline[0] + 1 && paints() > baseline[1], 'refresh at settlement');
  }
  ink.setMode('draw');
  ink.updateWorldLayer(view.getCameraSnapshot());
  const before = configs();
  ink.setPenWidth(9);
  ink.setPenWidth(9);
  check(configs() === before + 1, 'changed pen width is sent exactly once');

  const send = (type, id, x, y, pointerType = 'pen', samples = []) => {
    const event = new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true,
      pointerId: id, pointerType, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y });
    if (samples.length) Object.defineProperty(event, 'getCoalescedEvents', { value: () => samples });
    board.dispatchEvent(event);
  };
  // Verify the real gesture lifecycle as well as the controlled frame counts.
  const frame = () => new Promise(requestAnimationFrame);
  const viewportReads = count(board, 'getBoundingClientRect');
  for (let i = 0; i < 5; i++) {
    await frame();
    const snapshot = view.getCameraSnapshot();
    check(view.getCameraSnapshot().viewport === snapshot.viewport, 'one viewport per frame');
  }
  check(viewportReads() === 5, 'viewport expires on every frame');
  const pan = [resets(), paints(), configs()];
  send('pointerdown', 10, 600, 400, 'mouse');
  check(getComputedStyle(board).cursor === 'grabbing', 'mouse drag has a grabbing cursor');
  const button = document.createElement('button');
  button.style.cssText = 'position:absolute;left:30px;top:40px;width:90px;height:50px;z-index:5';
  board.append(button);
  const hit = document.elementFromPoint(60, 60);
  check(hit === button, 'drag leaves controls hittable');
  board.dispatchEvent(new Event('oll-ink-exclusions-changed'));
  check(window.native.some(([name, rects]) => name === 'exclude' && rects.includes('30,40,120,90')),
    'native exclusions include controls during drag');
  const wheel = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 30 });
  hit.dispatchEvent(wheel);
  check(!wheel.defaultPrevented, 'wheel over the control does not zoom');
  button.remove();
  view.releaseHostCamera();
  check(getComputedStyle(view.world).transitionDuration === '0s', 'gesture suppresses transitions after host release');
  for (let i = 1; i <= 4; i++) {
    send('pointermove', 10, 600 - 15 * i, 400, 'mouse');
    await frame();
  }
  check(view.getCameraState().panX === -60 && resets() === pan[0] && paints() === pan[1]
    && configs() === pan[2], 'hidden draw-mode canvas and capture stay idle during manual pan');
  send('pointerup', 10, 540, 400, 'mouse');
  await frame();
  check(board.style.cursor !== 'grabbing' && resets() === pan[0] + 1, 'pan settles and cursor clears at release');

  const seen = [];
  const stopWatching = view.subscribeCamera((_camera, snapshot) => seen.push(snapshot.settled));
  for (const end of ['pointerup', 'pointercancel', 'abort']) {
    send('pointerdown', 21, 600, 400, 'touch');
    // A container invalidation can publish a stationary gesture with no move pending.
    view.scheduleCameraNotifications();
    await frame();
    check(!view.cameraPending && seen.at(-1) === false, 'stationary touch published an unsettled frame');
    if (end === 'abort') view.abortActiveGesture();
    else send(end, 21, 600, 400, 'touch');
    await frame();
    check(seen.at(-1) === true, end + ' publishes the final settled camera');
  }
  stopWatching();

  // Move the container and glide from the manual camera. Write in the very
  // first settled frame, with no quiet-period polling or extra animation frame.
  board.style.transform = 'translate(13px, 17px)';
  window.anywhere = true;
  ink.refreshInkZones();
  const arrival = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('missing camera settlement')), 4000);
    const stop = view.subscribeCameraSettled((snapshot) => {
      stop();
      clearTimeout(timer);
      resolve(snapshot);
    });
  });
  const start = resets();
  view.showWorldRect({ x: 100, y: 50, width: 480, height: 270 });
  const landed = await arrival;
  check(landed.viewport.left === 13 && landed.viewport.top === 17, 'updated viewport origin');
  check(landed.camera.scale === 2 && landed.camera.panX === -200 && landed.camera.panY === -100, 'landed at target');
  check(resets() === start + 1, 'real glide refreshes the editor once');
  send('pointerdown', 1, 213, 217);
  send('pointerdown', 2, 600, 400, 'touch');
  const batch = (action, x) => window.__octosNativeInkBatch({
    pointerId: 7, action, pointerType: 'pen', points: [{ x, y: 217 }],
  });
  batch('down', 213);
  const point = ink.nativeInkPointers.get(7).points[0];
  check(point.x === 200 && point.y === 150 && !view.isGestureActive(), 'pen and palm at arrival');
  send('pointerup', 2, 600, 400, 'touch');
  send('pointerup', 1, 313, 217);
  batch('up', 313);
  check(ink.strokeBoundsAt({ x: 225, y: 150 }, 0), 'native stroke committed under pen');

  for (const mode of ['select', 'erase', 'draw']) {
    ink.setMode('draw');
    ink.updateWorldLayer({ viewport, camera: { panX: 500, panY: 80, scale: 1 }, settled: false });
    ink.setMode(mode);
    send('pointerdown', 3, 213, 217, 'mouse');
    const pointer = ink.activePointers.get(3);
    check(pointer.canvasPos.x === 200 && pointer.canvasPos.y === 150
      && pointer.screenPos.x === 200 && pointer.screenPos.y === 200, mode + ' uses the visible camera');
    const reads = count(view, 'getCameraSnapshot');
    const samples = [233, 253, 273].map((clientX) => new PointerEvent('pointermove',
      { clientX, clientY: 217, pointerId: 3, pointerType: 'mouse', isPrimary: true, buttons: 1 }));
    send('pointermove', 3, 293, 217, 'mouse', samples);
    check(reads() === 1, 'one view per coalesced move');
    if (mode === 'select') check(ink.selectionGesture.map((p) => p.x).join() === '200,210,220,230,240', 'selection samples');
    send('pointerup', 3, 313, 217, 'mouse');
  }
  await ink.saveNow();
  const revision = ink.state.content_revision;
  const component = ink.editor.image.getAllComponents().find((item) => item.isSelectable());
  const attributes = component.getLoadSaveData().svgAttrs;
  const id = attributes.findIndex(([name]) => name === 'data-octos-ink-component-id');
  check(id >= 0, 'saved component has a durable ID');
  attributes.splice(id, 1);
  ink.getVectorInkUpdate();
  check(!ink.state.saved && ink.state.content_revision === revision, 'ID repair invalidates metadata alone');
  check(await ink.saveNow(), 'updated ID is persisted');
  const exports = count(ink, 'exportSvg');
  const saved = ink.serialize();
  check(await ink.saveNow() === null && ink.serialize() === saved, 'clean freeze');
  await ink.destroy();
  check(exports() === 0, 'clean freeze and destroy do not export');

  // A failed AI write is still consumed. Retry the same immutable bytes,
  // then queue an undo and redo without allowing their writes to overtake.
  const writes = [];
  let fail = true;
  const store = {
    load: () => writes.at(-1) ?? null,
    save: (_key, record) => {
      if (fail) throw new Error('offline');
      writes.push(record);
    },
  };
  const mount = () => window.mountInkRuntime({ board: view, viewport: board, store,
    storageKey: 'retry', documentId: 'retry', autosaveDelayMs: 60000 });
  const writer = mount();
  await writer.ready;
  const exported = count(writer, 'exportSvg');
  const write = () => writer.writeAiPaths('shape', ['M 1 1 L 10 1 L 10 10 Z']);
  await write().then(() => { throw new Error('expected failure'); }, (error) => check(error.message === 'offline', 'storage failure'));
  check(!writer.state.saved && exported() === 1, 'failed save stays dirty');
  fail = false;
  const retry = writer.saveNow();
  check(retry === writer.saveNow(), 'same revision shares the in-flight save');
  await retry;
  check(!await write() && exported() === 1 && writes.length === 1, 'retry without re-export or duplicate AI writing');
  await writer.undo();
  const undone = writer.saveNow();
  await writer.redo();
  const redone = writer.saveNow();
  await undone;
  check(!writer.state.saved, 'older save cannot mark a later edit clean');
  await redone;
  check(writes.map((record) => record.document_version).join() === '1,2,3', 'ordered save versions');
  check(writes.every((record) => record.format_version === 2 && record.svg.includes('data-octos-ai-writing')), 'AI ledger survives undo');
  check(exported() === 3 && writer.state.saved, 'each edit exports once');
  await writer.destroy();
  const restored = mount();
  await restored.ready;
  const restoredExports = count(restored, 'exportSvg');
  await restored.saveNow();
  await restored.destroy();
  check(restoredExports() === 0 && writes.length === 3, 'restored document stays clean');
}

export async function checkCaptureRefresh() {
  const { ink, view, OctosNativeInk: bridge } = window;
  const board = document.querySelector('#board');
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  const messages = [];
  bridge.setInkZones = (message) => messages.push(message);
  let zones = null;
  ink.options.inkZones = () => zones;
  ink.refreshInkZones();
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('missing settlement for permission change')), 3000);
    const stop = view.subscribeCameraSettled(() => {
      stop();
      clearTimeout(timer);
      zones = [];
      ink.refreshInkZones();
      zones = null;
      ink.refreshInkZones();
      resolve();
    });
    view.showWorldRect({ x: 0, y: 0, width: 960, height: 540 });
  });
  check(messages.join() === 'null,[],null', 'explicit permission changes publish inside the same settlement frame');

  view.getCameraSnapshot();
  board.style.transform = 'translateX(100px)';
  window.__octosNativeInkBatch({ pointerId: 99, action: 'down', pointerType: 'pen', points: [{ x: 300, y: 225 }] });
  check(ink.nativeInkPointers.get(99)?.points[0]?.x === 200, 'native-first sample uses the new viewport origin');
  window.__octosNativeInkBatch({ pointerId: 99, action: 'cancel' });
  board.style.transform = '';
  let fail = true;
  bridge.setInkZones = (message) => {
    if (fail) { fail = false; throw new Error('bridge unavailable'); }
    messages.push(message);
  };
  zones = [];
  ink.refreshInkZones();
  check(messages.at(-1) === 'null', 'failed block was not delivered');
  ink.refreshInkZones();
  check(messages.at(-1) === '[]', 'identical block retried after bridge recovery');

  zones = [
    { left: 18, top: 40, right: 216, bottom: 92 },
    { left: 22, top: 190, right: 518, bottom: 244 },
  ];
  ink.refreshInkZones();
  check(messages.at(-1) === '[18,40,216,92,22,190,518,244]', 'all worksheet boxes published synchronously');

  // A fixed-height parent and a resized sibling leave all observed sizes unchanged.
  document.body.style.height = '540px';
  const sibling = document.createElement('div');
  board.before(sibling);
  ink.options.inkZones = ({ viewport: { left, top } }) =>
    [{ left: left + 100, top: top + 200, right: left + 400, bottom: top + 300 }];
  ink.refreshInkZones();
  check(messages.at(-1) === '[100,200,400,300]', 'initial zone published immediately');
  let bounds;
  bridge.configure = (_enabled, ...args) => { bounds = args.slice(0, 4); };
  view.getCameraSnapshot();
  sibling.style.height = '150px';
  const press = (type, x = 150) => board.dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, isPrimary: true, pointerId: 8, pointerType: 'pen',
    button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: 375,
  }));
  // The old native zone rejected this press, so there will be no batch.
  ink.syncEditorCamera({ panX: -80, panY: 50, scale: 2 });
  press('pointerdown');
  check(bounds?.join() === '0,150,960,690', 'pen-down refreshes relocated capture bounds');
  check(messages.at(-1) === '[100,350,400,450]', 'relocated zone published immediately');
  check(!view.isGestureActive(), 'relocated press does not pan');
  const down = ink.activePointers.get(8);
  check(down?.screenPos.x === 150 && down.screenPos.y === 225, 'fallback uses the visible camera at pointerdown');
  press('pointermove', 180);
  press('pointerup', 210);
  check(ink.state.component_count === 1 && ink.strokeBoundsAt({ x: 180, y: 225 }, 0),
    'first press after relocation commits ink under the pen without a native batch');
  const batch = (action, x) => window.__octosNativeInkBatch({
    pointerId: 7, action, pointerType: 'pen', points: [{ x, y: 375 }],
  });
  press('pointerdown');
  check(ink.nativeDomPointers.has(8), 'next press returns to native capture');
  batch('down', 150);
  press('pointerup', 210);
  batch('up', 210);
  check(ink.state.component_count === 2, 'next press at the same position uses refreshed native capture');
  // Both zones cover this press. A batch already waiting for its DOM event owns it.
  sibling.style.height = '160px';
  batch('down', 250);
  press('pointerdown', 250);
  check(ink.nativeDomPointers.has(8), 'a waiting native batch keeps the press');
  press('pointermove', 280);
  press('pointerup', 310);
  batch('up', 310);
  check(ink.state.component_count === 3 && ink.strokeBoundsAt({ x: 280, y: 215 }, 0),
    'native-first relocated press commits exactly once');
  sibling.style.height = '170px';
  press('pointerdown', 300);
  press('pointermove', 330);
  press('pointerup', 360);
  batch('down', 300);
  batch('up', 360);
  check(ink.state.component_count === 4 && ink.strokeBoundsAt({ x: 330, y: 205 }, 0),
    'a late native batch cannot duplicate the DOM stroke');
  sibling.remove();
  await ink.destroy();
}

export async function checkInkEdits() {
  const board = document.querySelector('#board');
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  const mount = (save) => window.mountInkRuntime({
    board: window.view, viewport: board, storageKey: 'edits', documentId: 'edits',
    store: { load: () => null, save }, autosaveDelayMs: 60000,
  });
  const path = 'M 150 200 L 190 200 L 190 240 Z';
  const send = (type, x) => board.dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, isPrimary: true, pointerId: 9, pointerType: 'mouse',
    button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: 220,
  }));
  const assertSaved = (record, label, size, expected) => {
    const svg = new DOMParser().parseFromString(record.svg, 'image/svg+xml').documentElement;
    document.body.append(svg);
    const paths = [...svg.querySelectorAll('path')];
    const translated = paths.filter((item) => item.getBBox().x === 250).length;
    svg.remove();
    check(paths.length === size && translated === expected,
      label + ': expected ' + expected + ' translated of ' + size + ', got ' + translated + ' of ' + paths.length);
  };
  for (const size of [1, 101]) {
    const writes = [];
    const ink = mount((_key, record) => writes.push(record));
    await ink.ready;
    await ink.writeAiPaths('selection', Array(size).fill(path));
    ink.selectAll();
    const expected = {
      source: await ink.captureSelectionSnapshot(),
      selectionRevision: ink.state.selection_revision,
      contentRevision: ink.state.content_revision,
    };
    const rejectStale = async (phase) => {
      check(ink.state.content_revision === expected.contentRevision
        && ink.state.selection_revision === expected.selectionRevision, phase + ' still has pre-move revisions');
      const error = await ink.replaceSelectionWithAiPaths('stale', [path], expected).catch((cause) => cause);
      check(error.code === 'INK_INVALID_RECORD', phase + ' rejects a stale replacement');
    };
    const stop = ink.subscribe(() => ink.serialize());
    send('pointerdown', 170);
    send('pointermove', 270);
    check(!ink.editor.image.getAllComponents().some((component) => component.isSelectable()), 'selection detached');
    if (size === 1) await rejectStale('active drag');
    ink.setPenWidth(6); // Trigger a subscriber read while the image is missing the selection.
    const duringDrag = ink.saveNow();
    send('pointerup', 270);
    if (size === 101) await rejectStale('chunked move');
    ink.serialize();
    await Promise.all([duringDrag, ink.saveNow()]);
    check(writes.length === 2, 'only the initial and completed images were persisted');
    assertSaved(writes.at(-1), 'selection move', size, size);
    stop();
    if (size === 101) {
      for (const direction of ['undo', 'redo']) {
        const completion = ink[direction]();
        ink.serialize();
        await completion;
        await ink.saveNow();
        assertSaved(writes.at(-1), direction, size, direction === 'undo' ? 0 : size);
      }
    }
    await ink.destroy();
  }

  // Hold the source import open until the selection tool dispatches a
  // chunked move. The import finishes before the next transform chunk.
  {
    const writes = [];
    const ink = mount((_key, record) => writes.push(record));
    await ink.ready;
    await ink.writeAiPaths('selection', Array(101).fill(path));
    ink.selectAll();
    const source = await window.createInkDocumentRecord({
      documentId: 'source', documentVersion: 1, editorVersion: '1',
      svg: '<svg xmlns="http://www.w3.org/2000/svg"><path d="M 5 5 L 10 5 L 10 10 Z"/></svg>',
    });
    ink.options.store.load = () => source;
    const load = ink.editor.loadFromSVG.bind(ink.editor);
    ink.editor.loadFromSVG = async (...args) => {
      await load(...args);
      send('pointerdown', 170);
      send('pointermove', 270);
      send('pointerup', 270);
    };
    const merged = await ink.mergeSavedDocument('source', 'source');
    assertSaved(merged, 'selection move during merge', 102, 101);
    check(ink.state.saved, 'merged transform is durable');
    await ink.destroy();
  }

  for (const persistent of [false, true]) {
    const attempts = [];
    const ink = mount((_key, record) => {
      attempts.push(record);
      if (attempts.length === 2) throw new Error('offline');
      if (persistent && attempts.length > 2) throw new Error('still offline');
    });
    await ink.ready;
    await ink.writeAiPaths('selection', Array(101).fill(path));
    ink.selectAll();
    send('pointerdown', 170);
    send('pointermove', 270);
    send('pointerup', 270);
    check(ink.pendingEdits.size > 0, 'move is still settling at teardown');
    const saving = ink.saveNow().catch((error) => error.message);
    const closed = ink.destroy().then(() => 'saved', (error) => error.message);
    check(await saving === 'offline', 'deferred writer sees the first failure');
    check(await closed === (persistent ? 'still offline' : 'saved'), 'teardown retries the deferred save');
    check(attempts.length === 3 && attempts[1].svg === attempts[2].svg
      && attempts[1].document_version === 2 && attempts[2].document_version === 2, 'one retry of the moved revision');
    assertSaved(attempts[2], 'teardown retry', 101, 101);
  }

  for (const persistent of [false, true]) {
    const attempts = [];
    let started;
    const firstWrite = new Promise((resolve) => { started = resolve; });
    const ink = mount((_key, record) => {
      attempts.push(record);
      if (attempts.length === 1) return new Promise((_, reject) => started(reject));
      if (persistent) throw new Error('still offline');
    });
    await ink.ready;
    const writing = ink.writeAiPaths('retry', [path]).catch((error) => error.message);
    const rejectFirst = await Promise.race([firstWrite, writing]);
    check(typeof rejectFirst === 'function', 'first save is in flight');
    const closed = ink.destroy().then(() => 'saved', (error) => error.message);
    await Promise.resolve();
    rejectFirst(new Error('offline'));
    check(await writing === 'offline', 'original writer sees the failure');
    check(await closed === (persistent ? 'still offline' : 'saved'), 'teardown reports the final attempt');
    check(attempts.length === 2 && attempts[0].svg === attempts[1].svg
      && attempts.every((record) => record.document_version === 1), 'one ordered retry of the same revision');
  }
}

export async function checkEditorLifetime() {
  const viewport = document.querySelector('#board');
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  // Node attaches abort handlers even to duplicate registrations. Exercise
  // real DOM identity, removal and disposal in the browser.
  for (const explicit of [false, true]) {
    let calls = 0;
    const listener = () => calls++;
    document.addEventListener('paste', listener, true);
    const mounted = window.mountEditor(document.createElement('div'), () => {
      document.addEventListener('paste', listener, { capture: true });
      return { remove() {} };
    });
    document.dispatchEvent(new Event('paste'));
    check(calls === 1, 'duplicate listener fires once');
    if (explicit) document.removeEventListener('paste', listener, true);
    mounted.dispose();
    document.dispatchEvent(new Event('paste'));
    check(calls === (explicit ? 1 : 2), 'host listener follows explicit removal');
    document.removeEventListener('paste', listener, true);
  }
  const active = { copy: new Set(), paste: new Set() };
  const add = document.addEventListener, remove = document.removeEventListener;
  const observer = window.ResizeObserver;
  document.addEventListener = function (type, listener, options) {
    active[type]?.add(listener);
    options?.signal?.addEventListener('abort', () => active[type]?.delete(listener), { once: true });
    add.call(this, type, listener, options);
  };
  document.removeEventListener = function (type, listener, options) {
    active[type]?.delete(listener);
    remove.call(this, type, listener, options);
  };
  // Keep the test's clipboard entirely inside the page.
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
  try {
    for (const mode of ['copy', 'pending', 'failure', 'restore']) {
      let release, start;
      const started = new Promise(resolve => { start = resolve; });
      const store = {
        load() { if (mode === 'restore') throw new Error('load'); return null; },
        save() {
          if (mode === 'failure') throw new Error('offline');
          if (mode === 'pending') return new Promise(resolve => { release = resolve; start(); });
        },
      };
      const ink = window.mountInkRuntime({ board: window.view, viewport, storageKey: 'test', documentId: 'test', store });
      const editor = ink.editor;
      const canvases = [...ink.host.querySelectorAll('canvas')];
      check(active.copy.size === 1 && active.paste.size === 1 && window.ResizeObserver === observer, 'editor registrations');
      check(canvases.length >= 2, 'both ink surfaces exist');
      if (mode === 'restore') {
        await ink.ready.catch(error => check(error.message === 'load', 'restore failed'));
      } else {
        await ink.ready;
        const edit = ink.writeAiPaths('shape', ['M 20 20 L 100 20 L 100 40 Z']).catch(error => error.message);
        if (mode === 'pending') await started;
        else await edit;
        if (mode === 'copy') {
          ink.selectAll();
          editor.focus();
          const clipboardData = new DataTransfer();
          for (const type of ['copy', 'paste']) {
            const event = new ClipboardEvent(type, { bubbles: true, cancelable: true, clipboardData });
            document.activeElement.dispatchEvent(event);
            check(event.defaultPrevented, type + ' handled while mounted');
          }
          for (let i = 0; i < 60 && ink.state.component_count < 2; i++) await new Promise(requestAnimationFrame);
          check(ink.state.component_count === 2, 'selection pasted once');
        }
      }
      const closed = ink.destroy();
      check(closed === ink.destroy(), 'destroy is idempotent');
      check(!active.copy.size && !active.paste.size, 'clipboard disconnected synchronously');
      if (release) {
        check(canvases.every(canvas => canvas.width && canvas.height), 'pending save keeps surfaces alive');
        release();
      }
      const result = await closed.then(() => 'closed', error => error.message);
      check(result === (mode === 'failure' ? 'offline' : 'closed'), 'save outcome ' + result);
      await new Promise(requestAnimationFrame);
      check(!active.copy.size && !active.paste.size, 'no retained clipboard listeners');
      check(!editor.onEdit && !ink.mounted, 'editor and board references cleared');
      check(canvases.every(canvas => !canvas.width && !canvas.height), 'canvases released');
    }
  } finally {
    delete navigator.clipboard;
    delete document.addEventListener;
    delete document.removeEventListener;
  }
}

// Control the storage and paste boundaries without depending on frame timing.
export async function checkClosing() {
  const viewport = document.querySelector('#board');
  const { view, OctosNativeInk: bridge } = window;
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  const gate = () => {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    return { promise, resolve };
  };
  const timeout = async operation => {
    let timer;
    try {
      return await Promise.race([operation, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('editor did not settle')), 3000);
      })]);
    } finally { clearTimeout(timer); }
  };
  const mount = (store, options) => window.mountInkRuntime({ board: view, viewport, store,
    storageKey: 'current', documentId: 'current', autosaveDelayMs: 60000, ...options });
  const path = 'M 20 20 L 120 20 L 120 50 Z';
  const clipboard = () => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"><path d="' + path + '"/></svg>');
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData });
    document.activeElement.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const writes = [];
  const writing = gate(), finish = gate();
  const writer = mount({ load: () => null, save: (_key, record) => {
    writes.push(record);
    if (writes.length === 2) { writing.resolve(); return finish.promise; }
  } });
  await writer.ready;
  await writer.writeAiPaths('shape', [path]);
  const component = writer.editor.image.getAllComponents().find(item => item.isSelectable());
  await writer.undo();
  writer.editor.focus();
  const release = view.releaseCameraAfterInk.bind(view);
  let reentered;
  view.releaseCameraAfterInk = () => { reentered = writer.destroy(); release(); };
  const closed = writer.destroy();
  view.releaseCameraAfterInk = release;
  check(closed === reentered, 'reentrant destroy shares the original promise');
  await timeout(writing.promise);
  check(!clipboard(), 'paste blocked during final write');
  await writer.redo();
  check(writer.state.component_count === 0 && writer.mounted, 'closing blocks edits and retains pending writer');
  // Model a completion from a tool already running when input disconnected.
  writer.editor.dispatch(writer.editor.image.addComponent(component));
  const late = writer.saveNow();
  finish.resolve();
  await timeout(Promise.all([closed, late]));
  check(!writer.mounted && writes.length === 3 && writes[2].document_version === 3
    && writes[2].svg.includes('<path'), 'teardown drains the later revision before releasing');
  writer.releaseEditor();

  const accepted = [];
  const immediate = mount({ load: () => null, save: (_key, record) => accepted.push(record) });
  const edit = immediate.writeAiPaths('shape', [path]);
  await timeout(Promise.all([edit, immediate.destroy()]));
  check(accepted.length === 1 && accepted[0].svg.includes('<path'), 'teardown drains edits waiting for restore');

  const source = writes[0];
  const nativeStroke = (pointerId, action) => window.__octosNativeInkBatch({
    action, pointerId, pointerType: 'pen', points: [{ x: action === 'down' ? 100 : 130, y: 120 }],
  });
  for (const explicit of [false, true]) {
    const read = gate(), saves = [];
    const ink = mount({ load: () => read.promise, save: (_key, record) => saves.push(record) });
    ink.setMode('draw');
    nativeStroke(8, 'down');
    nativeStroke(8, 'up');
    check(ink.state.component_count === 1, 'stroke completed while storage was pending');
    read.resolve(source);
    await timeout(ink.ready);
    check(!ink.state.saved && ink.state.component_count === 2, 'restore preserves dirty handwriting');
    if (explicit) await ink.saveNow();
    await timeout(ink.destroy());
    check(saves.length === 1 && saves[0].document_version === source.document_version + 1
      && saves[0].svg.match(/<path/g)?.length === 2, 'stored and newly written strokes persisted together');
  }

  {
    const read = gate(), saves = [];
    const ink = mount({ load: () => read.promise, save: (_key, record) => saves.push(record) });
    ink.setMode('draw');
    nativeStroke(8, 'down');
    nativeStroke(8, 'up');
    const canvases = [...ink.host.querySelectorAll('canvas')];
    const closing = ink.destroy();
    const error = new Error('read failed');
    read.resolve(Promise.reject(error));
    check(await timeout(closing.catch(reason => reason)) === error && !saves.length
      && !ink.mounted && canvases.every(canvas => !canvas.width && !canvas.height),
      'failed restore surfaces unsaved edits without overwriting or leaking');
  }

  {
    const started = gate(), release = gate(), records = [];
    const store = {
      load: () => records.at(-1) ?? null,
      async save(_key, record) {
        if (!records.length) { started.resolve(); await release.promise; }
        records.push(record);
      },
    };
    const older = mount(store, { storageKey: 'ink' });
    await older.ready;
    older.setMode('draw');
    nativeStroke(4, 'down');
    nativeStroke(4, 'up');
    const pending = older.saveNow();
    await timeout(started.promise);
    const newer = mount(store, { storageKey: 'ink' });
    newer.setMode('draw');
    nativeStroke(5, 'down');
    nativeStroke(5, 'up');
    release.resolve();
    await timeout(Promise.all([pending, newer.ready]));
    await newer.saveNow();
    await older.destroy();
    await newer.destroy();
    check(records.length === 2 && records[1].document_version === 2 && records[1].svg.match(/<path/g)?.length === 2,
      'replacement loads after pending write and preserves both strokes');
  }

  const buffered = [];
  const zoned = mount({ load: () => null, save: (_key, record) => buffered.push(record) },
    { inkZones: () => [{ left: 0, top: 0, right: 300, bottom: 300 }] });
  await zoned.ready;
  zoned.setMode('draw');
  nativeStroke(9, 'down');
  nativeStroke(9, 'up');
  check(zoned.nativeInkPointers.get(9)?.waiting?.ended, 'completed stroke awaits DOM press');
  const boxes = zoned.options.inkZones;
  zoned.options.inkZones = () => [];
  zoned.refreshInkZones();
  zoned.setMode('navigate');
  check(zoned.state.component_count === 1, 'navigate resolves the original press after zones close');
  zoned.options.inkZones = boxes;
  zoned.refreshInkZones();
  zoned.setMode('draw');
  for (const action of ['down', 'up', 'down', 'up', 'cancel', 'down', 'up']) nativeStroke(9, action);
  await timeout(zoned.destroy());
  check(buffered.length === 1 && buffered[0].svg.match(/<path/g)?.length === 4,
    'replacement, cancellation and close each commit a completed stroke once');

  for (const failed of [false, true]) {
    const read = gate();
    const saves = [];
    const ink = mount({ load: () => read.promise, save: (_key, record) => saves.push(record) });
    const early = ink.saveNow().then(() => 'saved', error => error.message);
    await new Promise(requestAnimationFrame);
    check(!saves.length, 'early save waits for load');
    viewport.style.display = 'none';
    const closing = ink.destroy();
    read.resolve(failed ? { ...source, document_id: 'other' } : source);
    await timeout(closing);
    viewport.style.display = '';
    check((await early === 'saved') !== failed && !saves.length && !ink.mounted,
      'hidden restore terminates without overwriting storage');
  }

  const detached = mount({ load: () => source, save: () => { throw new Error('unexpected save'); } });
  viewport.remove();
  await timeout(detached.ready);
  check(detached.state.component_count === 1, 'detached editor restores the model independently of paint');
  await timeout(detached.destroy());
  const wrapper = document.createElement('div');
  document.body.append(wrapper);
  wrapper.append(viewport);
  const frame = () => new Promise(requestAnimationFrame);
  await frame();
  await frame();
  const origins = [];
  const unsubscribe = view.subscribeCamera((_camera, snapshot) => origins.push(snapshot.viewport.left));
  wrapper.style.transform = 'translateX(30px)';
  await frame();
  await frame();
  check(origins.at(-1) === 30, 'camera observes the new ancestors after reparenting');
  unsubscribe();
  wrapper.replaceWith(viewport);
  await frame();

  const reading = gate(), loaded = gate(), merged = [];
  const destination = mount({
    load(key) { if (key === 'source') { reading.resolve(); return loaded.promise; } return null; },
    save: (_key, record) => merged.push(record),
  }, { storageKey: 'destination', documentId: 'destination' });
  await destination.ready;
  const merge = destination.mergeSavedDocument('source', 'current');
  await timeout(reading.promise);
  const closing = destination.destroy();
  await new Promise(requestAnimationFrame);
  check(destination.mounted, 'merge still owns its editor during source read');
  loaded.resolve(source);
  await timeout(Promise.all([merge, closing]));
  check(merged.length === 1 && merged[0].svg.includes('data-octos-ai-writing') && !destination.mounted,
    'accepted merge saved before release');

  const pasted = [], importing = gate(), proceed = gate();
  const receiver = mount({ load: () => null, save: (_key, record) => pasted.push(record) });
  await receiver.ready;
  receiver.editor.focus();
  const add = receiver.editor.addAndCenterComponents.bind(receiver.editor);
  receiver.editor.addAndCenterComponents = async (...args) => {
    importing.resolve();
    await proceed.promise;
    return add(...args);
  };
  check(clipboard(), 'accepted paste');
  const closePaste = receiver.destroy();
  await timeout(importing.promise);
  await new Promise(requestAnimationFrame);
  check(receiver.mounted && !clipboard(), 'only the accepted paste may finish');
  proceed.resolve();
  await timeout(closePaste);
  check(pasted.length === 1 && pasted[0].svg.includes('<path'), 'accepted paste persisted');

  const menuWrites = [], readingClipboard = gate(), clipboardItems = gate(), decoding = gate(), decoded = gate();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
    read() { readingClipboard.resolve(); return clipboardItems.promise; },
  } });
  try {
    const menu = mount({ load: () => null, save: (_key, record) => menuWrites.push(record) });
    await menu.ready;
    menu.setMode('select');
    const selection = menu.editor.toolController.getMatchingTools(window.SelectionTool)[0];
    const shown = selection.showContextMenu(window.Vec2.of(100, 100), false);
    menu.host.querySelector('.editor-popup-menu [role="menuitem"]').click();
    await timeout(readingClipboard.promise);
    const closing = menu.destroy();
    await frame();
    check(menu.mounted, 'selection-menu clipboard read retains editor');
    clipboardItems.resolve([{ types: ['image/svg+xml'], getType() { decoding.resolve(); return decoded.promise; } }]);
    await timeout(decoding.promise);
    await frame();
    check(menu.mounted, 'clipboard decoding retains editor');
    decoded.resolve(new Blob([source.svg], { type: 'image/svg+xml' }));
    await timeout(Promise.all([shown, closing]));
    check(menuWrites.length === 1 && menuWrites[0].svg.includes('<path') && !menu.mounted,
      'selection-menu paste imported and saved before release');
  } finally { delete navigator.clipboard; }

  const empty = { load: () => null, save() {} };
  const Item = window.ClipboardItem;
  try {
    for (const failure of ['constructor', 'write']) {
      const ink = mount(empty);
      await ink.ready;
      await ink.writeAiPaths('copy', [path]);
      ink.selectAll();
      ink.editor.focus();
      let formats;
      window.ClipboardItem = class {
        static supports(type) { return type === 'image/png'; }
        constructor(data) {
          formats = Object.keys(data);
          if (failure === 'constructor') throw new Error('unsupported');
        }
      };
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        write: () => Promise.reject(new Error('denied')),
      } });
      const clipboardData = new DataTransfer();
      document.activeElement.dispatchEvent(new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData }));
      await frame();
      check(formats?.join() === 'image/png' && clipboardData.getData('image/svg+xml').includes('<path'),
        failure + ' filters unsupported HTML and falls back to the original copy event');
      await ink.destroy();
    }
  } finally {
    window.ClipboardItem = Item;
    delete navigator.clipboard;
  }

  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
    read: () => Promise.reject(new Error('denied')),
  } });
  try {
    const records = [], fileRead = gate(), fileText = gate();
    const ink = mount({ load: () => null, save: (_key, record) => records.push(record) });
    await ink.ready;
    ink.setMode('select');
    const editor = ink.editor;
    const selection = editor.toolController.getMatchingTools(window.SelectionTool)[0];
    const shown = selection.showContextMenu(window.Vec2.of(100, 100), false);
    ink.host.querySelector('.editor-popup-menu [role="menuitem"]').click();
    await shown;
    await frame();
    const box = ink.host.querySelector('.clipboard-error-dialog textarea');
    check(box, 'selection menu opened the retry dialog');
    const file = new File([source.svg], 'ink.svg', { type: 'image/svg+xml' });
    file.text = () => { fileRead.resolve(); return fileText.promise; };
    const retry = () => {
      const clipboardData = new DataTransfer();
      clipboardData.items.add(file);
      box.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }));
    };
    retry();
    await timeout(fileRead.promise);
    const closed = ink.destroy();
    await frame();
    check(ink.mounted && editor.pastes.size, 'retry file decoding holds the editor');
    retry();
    await editor.addAndCenterComponents([component.clone()]);
    await editor.loadFrom({ start() { throw new Error('load after close'); } });
    fileText.resolve(source.svg);
    await timeout(closed);
    retry();
    await editor.loadFromSVG(source.svg);
    check(!ink.mounted && records.length === 1 && records[0].svg.match(/<path/g)?.length === 1
      && editor.image.getAllComponents().filter(item => item.isSelectable()).length === 1,
      'only the accepted retry imports, including after release');
  } finally { delete navigator.clipboard; }
  const listeners = view.cameraListeners.size;
  let failed = false;
  try { mount(empty, { inkZones() { throw new Error('zones'); } }); }
  catch (error) { failed = error.message === 'zones'; }
  check(failed && view.cameraListeners.size === listeners && !viewport.querySelector('.oll-ink-layer')
    && !window.__octosNativeInkBatch, 'failed replay unwinds acquired resources');

  const calls = [];
  bridge.configure = enabled => calls.push(enabled);
  bridge.setInkZones = zones => calls.push(zones);
  bridge.setExclusionRects = rects => calls.push('exclude:' + rects);
  bridge.cancel = id => calls.push('cancel:' + id);
  const restricted = mount(empty, { inkZones: () => [] });
  await restricted.ready;
  restricted.setMode('draw');
  check(calls.includes('[]'), 'previous editor forbids writing');
  calls.length = 0;
  const older = mount(empty);
  await older.ready;
  const control = document.createElement('button');
  control.style.cssText = 'position:absolute;left:10px;top:20px;width:60px;height:40px;z-index:5';
  viewport.append(control);
  older.setMode('draw');
  control.remove();
  const enabled = calls.indexOf(true);
  check(enabled >= 0 && calls.slice(0, enabled).includes('null')
    && calls.slice(0, enabled).includes('exclude:[10,20,70,60]'),
    'unrestricted replacement publishes zones and controls before enabling capture');
  await restricted.destroy();

  const original = window.__octosNativeInkBatch;
  calls.length = 0;
  failed = false;
  try { mount(empty, { inkZones() { throw new Error('replacement'); } }); }
  catch (error) { failed = error.message === 'replacement'; }
  check(failed && original === window.__octosNativeInkBatch && !calls.length && view.getInputOwner() === 'ink',
    'failed replacement leaves live bridge untouched');
  const setOwner = view.setInputOwner.bind(view);
  for (const failure of ['normalize', 'owner']) {
    if (failure === 'owner') view.setInputOwner = owner => {
      setOwner(owner);
      if (owner === 'runtime') throw new Error('owner');
    };
    let result;
    try {
      mount(empty, { inkZones: () => failure === 'owner' ? null : [{ get left() { throw new Error('normalize'); } }] });
    } catch (error) { result = error.message; }
    finally { view.setInputOwner = setOwner; }
    check(result === failure && original === window.__octosNativeInkBatch && !calls.length
      && view.getInputOwner() === 'ink' && !older.host.inert, 'rollback after ' + failure);
  }
  nativeStroke(31, 'down');
  check(older.nativeInkPointers.has(31), 'previous owner still receives ink');
  const newer = mount(empty);
  await newer.ready;
  newer.setMode('draw');
  const owner = window.__octosNativeInkBatch;
  nativeStroke(31, 'down');
  check(newer.nativeInkPointers.has(31) && !older.nativeInkPointers.size, 'pointer id reused by new owner');
  calls.length = 0;
  older.setMode('navigate');
  original({ action: 'cancel', pointerId: 31 });
  await older.destroy();
  check(owner === window.__octosNativeInkBatch && !calls.length && view.getInputOwner() === 'ink'
    && newer.nativeInkPointers.has(31), 'retired owner cannot cancel or reset new capture');
  await newer.destroy();
  check(!window.__octosNativeInkBatch && calls.includes(false), 'current owner disables bridge');

  let unavailable = true;
  calls.length = 0;
  bridge.setInkZones = zones => {
    if (unavailable) throw new Error('unavailable');
    calls.push(zones);
  };
  const retry = mount(empty, { inkZones: boxes });
  await retry.ready;
  retry.setMode('draw');
  check(!calls.includes(true), 'no capture before initial zone delivery');
  unavailable = false;
  await new Promise(resolve => setTimeout(resolve, 180));
  check(calls.indexOf('[0,0,300,300]') >= 0 && calls.indexOf(true) > calls.indexOf('[0,0,300,300]'),
    'stationary retry sends exact zones before capture');
  await retry.destroy();

  delete window.OctosNativeInk;
  const mouse = (type, x, y, target = viewport) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true,
    pointerType: 'mouse', pointerId: 12, isPrimary: true, clientX: x, clientY: y, button: 0, buttons: 1 }));
  {
    const other = viewport.cloneNode(false);
    other.removeAttribute('id');
    other.style.position = 'absolute';
    other.style.top = '0';
    document.body.append(other);
    const board = window.mountInfiniteBoard(other, () => undefined);
    const records = [new Map(), new Map()];
    const store = data => ({ load: key => data.get(key) ?? null, save: (key, record) => data.set(key, record) });
    const first = mount(store(records[0]), { storageKey: 'ink' });
    await first.ready;
    const second = mount(store(records[1]), { board: board.view, viewport: other, storageKey: 'ink' });
    await second.ready;
    check(first.mounted && !first.host.inert, 'a separate store must leave the first board active');
    for (const [ink, target, y] of [[first, viewport, 100], [second, other, 200]]) {
      ink.setMode('draw');
      mouse('pointerdown', 100, y, target);
      mouse('pointermove', 160, y, target);
      mouse('pointerup', 200, y, target);
      await ink.saveNow();
    }
    const [a, b] = records.map(data => data.get('ink')?.svg);
    check(a?.match(/<path/g)?.length === 1 && b?.match(/<path/g)?.length === 1 && a !== b,
      'independent boards save distinct strokes under the same key');
    await Promise.all([first.destroy(), second.destroy()]);
    board.destroy();
    other.remove();
  }
  for (const end of ['destroy', 'pointercancel', 'replacement']) {
    const saved = [];
    const eraser = mount({ load: () => null, save: (_key, record) => saved.push(record) }, { autosaveDelayMs: 10 });
    await eraser.ready;
    eraser.setMode('draw');
    for (const y of [100, 200]) {
      mouse('pointerdown', 100, y);
      mouse('pointermove', 160, y);
      mouse('pointerup', 200, y);
    }
    eraser.setMode('erase');
    if (end === 'replacement') {
      const active = mount(empty, { storageKey: 'other' });
      await active.ready;
      let holds = 0;
      const hold = view.holdCameraForInk;
      view.holdCameraForInk = () => { holds++; };
      mouse('pointerdown', 150, 80);
      mouse('pointermove', 150, 120);
      mouse('pointerup', 150, 120);
      view.holdCameraForInk = hold;
      check(!holds && !eraser.activePointers.size && eraser.host.inert, 'old eraser cannot take input or hold camera');
      await active.destroy();
    } else {
      mouse('pointerdown', 150, 80);
      mouse('pointermove', 150, 100);
      check(eraser.serialize().match(/<path/g)?.length === 1, 'erase preview removes one stroke');
      await new Promise(resolve => setTimeout(resolve, 30));
      check(!saved.length && !eraser.state.saved, 'autosave waits for erase decision');
      if (end === 'pointercancel') mouse('pointercancel', 150, 100);
    }
    await timeout(eraser.destroy());
    check(saved.length === 1 && saved[0].svg.match(/<path/g)?.length === 2, end + ' saves both original strokes');
  }
  const touch = mount(empty);
  await touch.ready;
  touch.setMode('draw');
  const held = new Set(), timers = new Set();
  viewport.setPointerCapture = id => held.add(id);
  viewport.releasePointerCapture = id => held.delete(id);
  const start = window.setTimeout, stop = window.clearTimeout;
  window.setTimeout = (fn, ms, ...args) => {
    const id = start(fn, ms, ...args);
    if (ms === 500) timers.add(id);
    return id;
  };
  window.clearTimeout = id => { timers.delete(id); stop(id); };
  try {
    viewport.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', pointerId: 41,
      clientX: 120, clientY: 130, buttons: 1, isPrimary: true, bubbles: true, cancelable: true }));
    check(held.has(41) && timers.size, 'stationary touch starts recognizer');
    await touch.destroy();
    check(!timers.size && !held.size, 'cancel releases capture and clears long press timer');
  } finally {
    window.setTimeout = start;
    window.clearTimeout = stop;
    delete viewport.setPointerCapture;
    delete viewport.releasePointerCapture;
    window.OctosNativeInk = bridge;
  }

  const large = await window.createInkDocumentRecord({
    documentId: 'current', documentVersion: 1, editorVersion: '1',
    svg: '<svg xmlns="http://www.w3.org/2000/svg">' + ('<path d="' + path + '"/>').repeat(520) + '</svg>',
  });
  const request = window.requestAnimationFrame;
  window.requestAnimationFrame = () => 1;
  try {
    const ink = mount({ load: () => large, save: () => { throw new Error('unexpected rewrite'); } });
    await timeout(ink.ready);
    check(ink.state.component_count === 520, 'large restore completes without a display frame');
    await timeout(ink.destroy());
    check(!ink.mounted, 'large hidden editor released');
    for (const undo of [false, true]) {
      const records = [];
      const receiver = mount({ load: () => null, save: (_key, record) => records.push(record) });
      await receiver.ready;
      receiver.editor.focus();
      const clipboardData = new DataTransfer();
      clipboardData.setData('image/svg+xml', large.svg);
      document.activeElement.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }));
      if (undo) {
        await timeout(receiver.drainOperations());
        await timeout(receiver.saveNow());
        check(receiver.state.component_count === 520, 'all components applied without frames');
        void receiver.undo();
        check(receiver.pendingEdits.size, 'chunked unapply still pending');
      }
      await timeout(receiver.destroy());
      check((records.at(-1)?.svg.match(/<path/g)?.length ?? 0) === (undo ? 0 : 520) && !receiver.mounted,
        'hidden close completes chunked ' + (undo ? 'undo' : 'paste'));
    }
  } finally { window.requestAnimationFrame = request; }
}
