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
  const pan = [resets(), paints(), configs()];
  send('pointerdown', 10, 600, 400, 'mouse');
  for (let i = 1; i <= 4; i++) {
    send('pointermove', 10, 600 - 15 * i, 400, 'mouse');
    await frame();
  }
  check(view.getCameraState().panX === -60 && resets() === pan[0] && paints() === pan[1]
    && configs() === pan[2], 'hidden draw-mode canvas and capture stay idle during manual pan');
  send('pointerup', 10, 540, 400, 'mouse');
  await frame();
  check(resets() === pan[0] + 1, 'pan settles at release');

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
