// Browser checks for writing zones and exact camera moves: a press in a box writes and one outside it moves the board,
// with a mouse, a pen and fingers, in the page and with a stand-in for the Android app's native ink.
import { checkEditorLifetime, checkClosing, checkInkPipeline, checkInkEdits, checkCaptureRefresh } from './ink-pipeline-checks.mjs';
import { chromium } from 'playwright-core';
import { build } from 'esbuild';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const temp = await mkdtemp(join(tmpdir(), 'oll-ink-zones-'));
await build({ stdin: { contents: `
import './packages/web-runtime/styles.css';
import './packages/ink-runtime/styles.css';
import { mountInfiniteBoard } from './packages/web-runtime/src/board-view.ts';
import { mountEditor } from './packages/ink-runtime/src/editor-lifetime.ts';
import { SelectionTool, Vec2 } from "js-draw";
import { mountInkRuntime, createInkDocumentRecord } from './packages/ink-runtime/src/index.ts';
Object.assign(window, { mountEditor, mountInfiniteBoard, mountInkRuntime, createInkDocumentRecord, SelectionTool, Vec2 });
`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'browser', outfile: join(temp, 'probe.js'),
loader: { '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.svg': 'text' } });
const [bundle, styles] = await Promise.all(['probe.js', 'probe.css'].map((name) => readFile(join(temp, name))));
const server = createServer((req, res) => {
  const [type, body] = req.url === '/probe.js' ? ['text/javascript', bundle] : req.url === '/probe.css' ? ['text/css', styles]
    : ['text/html', '<!doctype html><link rel="stylesheet" href="/probe.css"><body style="margin:0"><div id="board" style="position:relative;width:960px;height:540px;overflow:hidden;touch-action:none"></div><script type="module" src="/probe.js"></script>'];
  res.setHeader('Content-Type', type);
  res.end(body);
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
const executablePath = process.env.OLL_CHROME_PATH ?? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((path) => existsSync(path));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const check = (ok, message) => { if (!ok) throw new Error(message); };
const errors = [];

/** One box at (100, 200) 300 x 100 in board units. `bridge`: none, 'current' or 'older' (no `setInkZones`). */
async function open(bridge) {
  const context = await browser.newContext({ viewport: { width: 960, height: 540 }, hasTouch: true });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.waitForFunction(() => window.mountInfiniteBoard);
  await page.evaluate(async (bridge) => {
    window.native = [];
    if (bridge) {
      const log = (name) => (...args) => window.native.push([name, ...args]);
      window.OctosNativeInk = { configure() {}, cancel: log('cancel'), acknowledge: log('acknowledge'), setExclusionRects: log('exclude') };
      if (bridge === 'current') window.OctosNativeInk.setInkZones = log('zones');
    }
    // `window.landed`: when touches the page hears of late were made, one for each.
    window.addEventListener('pointerdown', (event) => {
      if (window.landed?.length) Object.defineProperty(event, 'timeStamp', { value: window.landed.shift() });
      window.lastPress = event.timeStamp;
    }, true);
    const viewport = document.querySelector('#board');
    const { view } = window.mountInfiniteBoard(viewport, () => undefined);
    view.setLearnerHold(true);
    const box = { x: 100, y: 200, width: 300, height: 100 };
    const ink = window.mountInkRuntime({ board: view, viewport, storageKey: 'k', documentId: 'd', locale: 'en',
      deferHiddenEditorRender: () => window.deferEditor === true,
      inkZones: ({ camera }) => {
        if (window.anywhere) return null;
        const { panX, panY, scale } = camera;
        const left = panX + box.x * scale, top = panY + box.y * scale;
        return [{ left, top, right: left + box.width * scale, bottom: top + box.height * scale }];
      },
    });
    await ink.ready;
    view.showWorldRect({ x: 0, y: 0, width: 960, height: 540 });
    ink.setMode('draw');
    Object.assign(window, { view, ink });
  }, bridge);
  if (bridge === 'current') {
    check(await page.evaluate(() => window.native.filter(([name]) => name === 'zones').at(-1)?.[1]
      === '[100,200,400,300]'), 'initial worksheet box available before the first wait');
  }
  await page.waitForTimeout(950);
  const cdp = await context.newCDPSession(page);
  const touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
  return {
    page, touch,
    pen: (type, x, y) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen' }),
    state: () => page.evaluate(() => ({ camera: window.view.getCameraState(), strokes: window.ink.state.component_count, native: window.native })),
    reset: async () => { await page.evaluate(() => window.view.showWorldRect({ x: 0, y: 0, width: 960, height: 540 })); await page.waitForTimeout(950); },
    /** A message of the stand-in for the app. `time`: when the touch was, by the app's own clock. */
    batch: (action, x, y, id = 7, time) => page.evaluate(([action, x, y, id, time]) => window.__octosNativeInkBatch({ pointerId: id, action, pointerType: 'touch', points: [{ x, y, ...(time ? { time } : {}) }] }), [action, x, y, id, time]),
    now: () => page.evaluate(() => performance.now()),
    heardLate: (...times) => page.evaluate((times) => { window.landed = times; }, times),
    lastPress: () => page.evaluate(() => 5_000_000 + window.lastPress),
    cancelled: (id) => page.evaluate((id) => window.native.some(([name, stroke]) => name === 'cancel' && stroke === id), id),
    close: () => context.close(),
  };
}
const at = (camera, panX, panY, scale = 1) => Math.abs(camera.panX - panX) < .6 && Math.abs(camera.panY - panY) < .6 && Math.abs(camera.scale - scale) < .002;
const say = JSON.stringify;

async function inThePage() {
  const h = await open();
  await h.page.evaluate(() => {
    const board = document.querySelector('#board');
    window.dragClasses = [];
    new MutationObserver(changes => window.dragClasses.push(...changes.map(change => change.oldValue)))
      .observe(board, { attributeFilter: ['class'], attributeOldValue: true });
  });
  const drags = {
    mouse: async (x, y, dx, dy) => { await h.page.mouse.move(x, y); await h.page.mouse.down(); await h.page.mouse.move(x + dx, y + dy, { steps: 6 }); await h.page.mouse.up(); },
    pen: async (x, y, dx, dy) => { await h.pen('mousePressed', x, y); for (let i = 1; i <= 6; i += 1) await h.pen('mouseMoved', x + dx * i / 6, y + dy * i / 6); await h.pen('mouseReleased', x + dx, y + dy); },
    finger: async (x, y, dx, dy) => { await h.touch('touchStart', [1, x, y]); for (let i = 1; i <= 6; i += 1) await h.touch('touchMove', [1, x + dx * i / 6, y + dy * i / 6]); await h.touch('touchEnd'); },
  };
  let strokes = 0;
  for (const name of ['mouse', 'finger', 'pen']) {
    await drags[name](600, 400, -60, 30);
    check(await h.page.evaluate(() => document.querySelector('#board').style.cursor !== 'grabbing'
      && !window.dragClasses.some(value => value?.split(' ').includes('dragging'))), 'drag cursor released without viewport class changes');
    let now = await h.state();
    check(at(now.camera, -60, 30) && now.strokes === strokes, `a ${name} outside the box pans 1:1 and draws nothing (${say(now)})`);
    await h.reset();
    await drags[name](150, 220, 80, 40);
    now = await h.state();
    strokes += 1;
    check(at(now.camera, 0, 0) && now.strokes === strokes, `a ${name} in the box writes and the board stays (${say(now)})`);
  }
  // The palm rule of a pen just used is over.
  await h.page.waitForTimeout(700);
  await h.touch('touchStart', [1, 600, 400]);
  await h.touch('touchStart', [1, 600, 400], [2, 300, 250]);
  for (let i = 1; i <= 5; i += 1) await h.touch('touchMove', [1, 600 + 6 * i, 400 + 3 * i], [2, 300 - 6 * i, 250 - 3 * i]);
  await h.touch('touchEnd');
  let now = await h.state();
  check(Math.abs(now.camera.scale - 1.2) < .01 && now.strokes === strokes, `a pinch begun outside zooms, with a finger landing in the box too (${say(now)})`);
  await h.reset();
  await h.touch('touchStart', [1, 150, 230]);
  await h.touch('touchMove', [1, 180, 240]);
  await h.touch('touchStart', [1, 180, 240], [2, 700, 450]);
  await h.touch('touchMove', [1, 210, 250], [2, 740, 470]);
  await h.touch('touchMove', [1, 240, 260], [2, 780, 490]);
  await h.touch('touchEnd');
  now = await h.state();
  strokes += 1;
  check(at(now.camera, 0, 0) && now.strokes === strokes, `a palm during a stroke changes nothing (${say(now)})`);
  await h.page.evaluate(() => window.ink.setMode('erase'));
  await drags.mouse(600, 400, 50, 0);
  check(at((await h.state()).camera, 50, 0), 'the eraser outside the box pans too');
  await h.reset();
  await drags.mouse(100, 250, 300, 0);
  check((await h.state()).strokes < strokes, 'and erases in the box');

  // No zones: the whole board is for writing again, and a second finger does what it did without the option.
  await h.page.evaluate(() => { window.anywhere = true; window.ink.setMode('draw'); });
  const written = (await h.state()).strokes;
  await drags.mouse(600, 400, 50, 0);
  now = await h.state();
  check(at(now.camera, 0, 0) && now.strokes === written + 1, `with null zones a drag anywhere writes (${say(now)})`);
  await h.page.evaluate(() => { window.anywhere = false; });

  // The glide: from what is seen, stopped by a drag, finished after a tap.
  const next = () => h.page.evaluate(() => window.view.showWorldRect({ x: 0, y: 600, width: 960, height: 540 }));
  await h.reset();
  await h.page.mouse.click(700, 450);
  await next();
  await h.page.waitForTimeout(60);
  const middle = (await h.state()).camera.panY;
  check(middle < 0 && middle > -599, `after a tap the board still glides (${middle})`);
  const caught = await h.page.evaluate(() => {
    const press = (type, y) => document.querySelector('#board').dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, pointerId: 9, pointerType: 'touch', button: 0, clientX: 700, clientY: y }));
    const before = window.view.getCameraState().panY;
    press('pointerdown', 450);
    const held = window.view.getCameraState().panY;
    press('pointermove', 470);
    const moved = window.view.getCameraState().panY;
    press('pointerup', 470);
    return { before, held, moved };
  });
  check(Math.abs(caught.held - caught.before) < 2 && Math.abs(caught.moved - caught.held - 20) < .6, `a drag takes the board where it is seen (${say(caught)})`);
  await h.reset();
  await next();
  await h.page.waitForTimeout(60);
  await h.page.mouse.click(700, 450);
  await h.page.waitForTimeout(950);
  check(at((await h.state()).camera, 0, -600), 'a tap during the glide lets it finish');

  // A hand that lies beside the box is no finger of a pinch.
  await h.page.evaluate(() => window.ink.setMode('draw'));
  await h.reset();
  strokes = (await h.state()).strokes;
  await h.touch('touchStart', [1, 600, 400]);
  await h.page.waitForTimeout(350);
  await h.touch('touchStart', [1, 600, 400], [2, 150, 230]);
  await h.touch('touchMove', [1, 603, 401], [2, 250, 240]);
  await h.touch('touchEnd');
  now = await h.state();
  check(at(now.camera, 0, 0) && now.strokes === strokes + 1, `a finger in the box writes over a resting palm (${say(now)})`);

  // Writing and erasing while the board glides: it stops under the pen, and goes on afterwards.
  await h.page.evaluate(() => { window.anywhere = true; });
  const gliding = async (mode) => {
    await h.page.evaluate((mode) => window.ink.setMode(mode), mode);
    await h.reset();
    return h.page.evaluate(async () => {
      const board = document.querySelector('#board'), frame = () => new Promise(requestAnimationFrame), wait = (ms) => new Promise((done) => setTimeout(done, ms));
      const send = (type, x) => board.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: x, clientY: 420 }));
      window.view.showWorldRect({ x: 0, y: 600, width: 960, height: 540 });
      await wait(70);
      const before = window.ink.state.component_count;
      send('pointerdown', 500);
      const { panY } = window.view.getCameraState();
      for (let x = 520; x <= 700; x += 20) { await frame(); send('pointermove', x); }
      const end = window.view.getCameraState().panY;
      send('pointerup', 700);
      const drawn = window.ink.strokeBoundsAt({ x: 600, y: 420 - panY }, 4);
      await wait(950);
      return { panY, end, drawn, after: window.view.getCameraState(), count: window.ink.state.component_count - before };
    });
  };
  let glide = await gliding('draw');
  check(glide.panY < -1 && glide.panY > -599 && glide.end === glide.panY && glide.drawn?.height < 12 && glide.drawn.width > 190, `a line drawn during a glide is as straight as it was drawn (${say(glide)})`);
  check(at(glide.after, 0, -600), `and the glide goes on (${say(glide.after)})`);
  glide = await gliding('erase');
  check(glide.panY < -1 && glide.end === glide.panY && at(glide.after, 0, -600), `the eraser stops it too (${say(glide)})`);
  await h.page.evaluate(() => { window.anywhere = false; window.ink.setMode('draw'); });

  // The other end of a pen: erases in a box, moves the board outside.
  await h.page.waitForTimeout(700);
  await h.reset();
  const tip = (fromX, toX, y) => h.page.evaluate(([fromX, toX, y]) => {
    const send = (type, x, button, buttons) => document.querySelector('#board').dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, pointerId: 5, pointerType: 'pen', button, buttons, clientX: x, clientY: y }));
    send('pointerdown', fromX, 5, 32);
    for (let step = 1; step <= 8; step += 1) send('pointermove', fromX + (toX - fromX) * step / 8, -1, 32);
    send('pointerup', toX, 5, 0);
  }, [fromX, toX, y]);
  strokes = (await h.state()).strokes;
  await drags.mouse(150, 280, 100, 0);
  check((await h.state()).strokes === strokes + 1, 'a line to erase');
  await tip(600, 650, 400);
  now = await h.state();
  check(at(now.camera, 50, 0) && now.strokes === strokes + 1, `the eraser tip outside the box pans (${say(now)})`);
  await h.reset();
  await tip(120, 300, 280);
  now = await h.state();
  check(at(now.camera, 0, 0) && now.strokes <= strokes, `and erases in it (${say(now)})`);
  await h.close();
}

async function withNativeInk(kind) {
  const h = await open(kind);
  const zones = async () => (await h.state()).native.filter(([name]) => name === 'zones').map(([, list]) => list);
  if (kind === 'current') check((await zones()).at(-1) === '[100,200,400,300]', `the app knows the box (${say(await zones())})`);
  const { batch, cancelled } = h;
  // Outside the box. Only an older app draws there, and its line is taken back.
  await h.touch('touchStart', [1, 600, 400]);
  if (kind === 'older') await batch('down', 600, 400);
  await h.touch('touchMove', [1, 580, 410]);
  await h.touch('touchMove', [1, 560, 420]);
  const moving = (await zones()).at(-1);
  await h.touch('touchEnd');
  let now = await h.state();
  check(at(now.camera, -40, 20) && now.strokes === 0, `one finger outside the box pans (${say(now)})`);
  if (kind === 'older') check(now.native.some(([name]) => name === 'cancel'), 'an older app is told to take its line back');
  else {
    check(moving === '[]', `nothing may be drawn while the board moves (${moving})`);
    await h.page.waitForTimeout(250);
    check((await zones()).at(-1) === '[60,220,360,320]', 'the box is told again where it came to rest');
  }
  await h.touch('touchStart', [1, 100, 250]);
  await batch('down', 100, 250);
  await h.touch('touchStart', [1, 100, 250], [2, 700, 450]);
  await h.touch('touchMove', [1, 150, 260], [2, 720, 460]);
  await batch('move', 150, 260);
  await h.touch('touchEnd');
  await batch('up', 160, 262);
  await h.page.waitForTimeout(80);
  now = await h.state();
  check(at(now.camera, -40, 20) && now.strokes === 1, `a stroke in the box is kept and the palm moves nothing (${say(now)})`);
  await h.touch('touchStart', [1, 700, 400]);
  await h.touch('touchStart', [1, 700, 400], [2, 800, 400]);
  await h.touch('touchMove', [1, 700, 400], [2, 850, 400]);
  await h.touch('touchEnd');
  check(Math.abs((await h.state()).camera.scale - 1.5) < .01, 'two fingers outside the box pinch');

  // Strokes follow the page's decision for their touch, not what lies under them when their message arrives.
  const home = async () => { await h.reset(); await h.page.waitForTimeout(200); return (await h.state()).strokes; };
  let strokes = await home();
  await h.touch('touchStart', [1, 150, 230]);
  await batch('down', 150, 230, 20);
  await h.touch('touchStart', [1, 150, 230], [2, 350, 280]);
  await batch('down', 350, 280, 21);
  await h.touch('touchMove', [1, 200, 240], [2, 340, 270]);
  await batch('move', 200, 240, 20);
  await batch('up', 340, 270, 21);
  await h.touch('touchEnd');
  await batch('up', 220, 240, 20);
  now = await h.state();
  check(at(now.camera, 0, 0) && now.strokes === strokes + 1 && await cancelled(21) && !await cancelled(20), `a second finger in the box adds no stroke and costs none (${say(now)})`);
  strokes = await home();
  await h.touch('touchStart', [1, 600, 400]);
  if (kind === 'older') await batch('down', 600, 400, 22);
  await h.touch('touchStart', [1, 600, 400], [2, 300, 250]);
  await batch('down', 300, 250, 23);
  await h.touch('touchMove', [1, 630, 415], [2, 270, 235]);
  await batch('move', 270, 235, 23);
  await h.touch('touchEnd');
  await batch('up', 270, 235, 23);
  now = await h.state();
  check(Math.abs(now.camera.scale - 1.2) < .01 && now.strokes === strokes && await cancelled(23), `a pinch with a finger in the box only zooms (${say(now)})`);
  // The box has moved under the place of the press before the message comes.
  strokes = await home() + 1;
  await h.touch('touchStart', [1, 130, 220]);
  await batch('down', 130, 220, 19, await h.lastPress());
  await h.touch('touchEnd');
  await batch('up', 140, 230, 19);
  await h.touch('touchStart', [1, 450, 250]);
  const dragged = await h.lastPress();
  await h.touch('touchMove', [1, 520, 250]);
  await h.touch('touchMove', [1, 580, 250]);
  await h.touch('touchEnd');
  await h.page.waitForTimeout(250);
  await batch('down', 450, 250, 24, dragged);
  await batch('up', 460, 260, 24);
  now = await h.state();
  check(now.strokes === strokes && await cancelled(24), `a late message of a drag draws nothing (${say(now)})`);
  // And one of a stroke lies where it was drawn, although the board has moved since.
  strokes = await home();
  await h.touch('touchStart', [1, 160, 290]);
  await h.touch('touchMove', [1, 260, 290]);
  await h.touch('touchEnd');
  await h.page.evaluate(() => window.view.showWorldRect({ x: 0, y: 600, width: 960, height: 540 }));
  await h.page.waitForTimeout(950);
  await batch('down', 160, 290, 25);
  await batch('move', 210, 290, 25);
  await batch('up', 260, 290, 25);
  const late = await h.page.evaluate(() => window.ink.strokeBoundsAt({ x: 210, y: 290 }, 2));
  check((await h.state()).strokes === strokes + 1 && late && Math.abs(late.x - 160) < 8 && Math.abs(late.y - 290) < 8, `a late stroke lies where it was drawn (${say(late)})`);
  // The message first, then the page's event; and one whose event never comes.
  strokes = await home();
  await h.heardLate(await h.now());
  await batch('down', 150, 230, 26);
  await batch('up', 200, 230, 26);
  check((await h.state()).strokes === strokes, 'a stroke waits for the page to decide');
  await h.touch('touchStart', [1, 150, 230]);
  check((await h.state()).strokes === strokes + 1, 'and is kept once it has');
  await h.touch('touchEnd');
  await batch('down', 150, 260, 27);
  await batch('up', 200, 260, 27);
  await h.page.waitForTimeout(220);
  check((await h.state()).strokes === strokes + 2, 'a stroke without an event of its own is judged by the box');
  strokes = await home();
  await h.touch('touchStart', [1, 600, 400]);
  await h.page.waitForTimeout(350);
  await h.touch('touchStart', [1, 600, 400], [2, 150, 230]);
  await batch('down', 150, 230, 28);
  await h.touch('touchMove', [1, 602, 401], [2, 250, 230]);
  await batch('move', 250, 230, 28);
  await h.touch('touchEnd');
  await batch('up', 250, 230, 28);
  now = await h.state();
  check(at(now.camera, 0, 0) && now.strokes === strokes + 1, `a finger in the box writes over a resting palm (${say(now)})`);
  await h.close();
}

/** The app's messages and the page's own events of the same touches, far apart. */
async function nativeOutOfStep(kind) {
  const h = await open(kind);
  const { batch, cancelled } = h, wait = (ms) => h.page.waitForTimeout(ms);
  const boundsAt = (x, y) => h.page.evaluate(([x, y]) => window.ink.strokeBoundsAt({ x, y }, 3), [x, y]);
  const home = async () => { await h.reset(); await wait(200); return (await h.state()).strokes; };
  const show = async (y) => { await h.page.evaluate((y) => window.view.showWorldRect({ x: 0, y, width: 960, height: 540 }), y); await wait(1150); };

  // Before the clocks are known: two touches at one place on the screen, the board moved between them, and both told late.
  let strokes = await home();
  const line = async (x, y) => { await h.touch('touchStart', [1, x, y]); await h.touch('touchMove', [1, x + 60, y]); await h.touch('touchEnd'); };
  const told = async (id, x, y) => { await batch('down', x, y, id); await batch('move', x + 30, y, id); await batch('up', x + 60, y, id); };
  await line(200, 270);
  await show(-50);
  await line(200, 270);
  await show(0);
  await told(1, 200, 270);
  check(await boundsAt(230, 270) && !await boundsAt(230, 220), 'the first of two strokes at one place on the screen is the first');
  await told(2, 200, 270);
  check(await boundsAt(230, 220) && (await h.state()).strokes === strokes + 2, 'and the second the second');
  // A drag that brings the box under the place where it began, then a stroke there. The newer app draws nothing at a drag.
  strokes = await home();
  await h.touch('touchStart', [1, 450, 250]);
  await h.touch('touchMove', [1, 500, 250]);
  await h.touch('touchMove', [1, 550, 250]);
  await h.touch('touchEnd');
  await wait(250);
  await line(430, 250);
  await line(450, 250);
  await told(4, 430, 250);
  if (kind === 'older') await told(3, 450, 250);
  await told(5, 450, 250);
  let now = await h.state();
  check(now.strokes === strokes + 2 && !await cancelled(5) && await cancelled(3) === (kind === 'older'), `a drag does not take the place of the stroke after it (${say(now)})`);

  // Two fingers, one in the box, whose own events come only after the app's stroke was taken for writing.
  const saved = () => h.page.evaluate(() => Object.values(localStorage).join('').split('<path').length);
  let savedWithIt = 0;
  for (const complete of [false, true]) {
    const id = complete ? 11 : 10;
    strokes = await home();
    const landed = await h.now();
    await h.heardLate(landed - 20, landed);
    await batch('down', 300, 250, id);
    if (complete) await batch('up', 290, 245, id);
    await wait(220);
    if (complete) {
      check((await h.state()).strokes === strokes + 1, 'judged by the box as long as nothing else is known');
      await wait(450);
      savedWithIt = await saved();
    }
    await h.touch('touchStart', [1, 600, 400]);
    await h.touch('touchStart', [1, 600, 400], [2, 300, 250]);
    await h.touch('touchMove', [1, 630, 415], [2, 270, 235]);
    if (!complete) { await batch('move', 270, 235, id); await batch('up', 270, 235, id); }
    await h.touch('touchEnd');
    now = await h.state();
    check(Math.abs(now.camera.scale - 1.2) < .01 && now.strokes === strokes && (complete || await cancelled(id)), `a pinch heard of late only zooms (${say(now)})`);
    // As if it had never been drawn: it leaves what is saved, and undo and redo go to the stroke before it.
    if (complete) {
      await wait(600);
      check(await saved() === savedWithIt - 1, 'nor is it kept in what is saved');
    }
    const count = async (step) => { await h.page.evaluate((step) => window.ink[step]?.(), step); return (await h.state()).strokes; };
    check(say([await count('undo'), await count('redo'), await count('redo')]) === say([strokes - 1, strokes, strokes]), 'nor does undo bring it back');
  }

  // Written while the page hears nothing of the finger, with a palm landing beside it.
  strokes = await home();
  await batch('down', 150, 230, 12);
  await wait(220);
  await h.touch('touchStart', [1, 600, 400]);
  await h.touch('touchMove', [1, 660, 430]);
  await batch('move', 200, 230, 12);
  await h.touch('touchMove', [1, 700, 450]);
  now = await h.state();
  await batch('up', 250, 230, 12);
  await h.touch('touchEnd');
  const straight = await boundsAt(200, 230);
  check(at(now.camera, 0, 0) && (await h.state()).strokes === strokes + 1 && straight?.height < 8, `a palm that lands beside such a stroke moves nothing (${say([now, straight])})`);
  // A pinch from the place where it began, soon after: another touch altogether.
  await h.touch('touchStart', [1, 600, 400]);
  await h.touch('touchStart', [1, 600, 400], [2, 150, 230]);
  await h.touch('touchMove', [1, 645, 417], [2, 105, 213]);
  await h.touch('touchEnd');
  now = await h.state();
  check(Math.abs(now.camera.scale - 1.2) < .01 && now.strokes === strokes + 1, `a later pinch leaves the finished stroke alone (${say(now)})`);
  await batch('down', 150, 230, 13);
  check(await cancelled(13), 'and its own message is held to what the page decided');

  // A resting palm, and a stroke whose own event does not come in time; a palm that shifted and rests again.
  strokes = await home();
  await h.touch('touchStart', [1, 600, 400]);
  await wait(350);
  await batch('down', 150, 230, 20);
  await wait(220);
  await h.touch('touchMove', [1, 640, 420]);
  await batch('move', 200, 230, 20);
  await batch('up', 250, 230, 20);
  now = await h.state();
  check(at(now.camera, 0, 0) && now.strokes === strokes + 1 && !await cancelled(20), `a palm does not take back what is written beside it (${say(now)})`);
  await h.touch('touchEnd');
  strokes = await home();
  await h.touch('touchStart', [1, 600, 400]);
  await h.touch('touchMove', [1, 622, 400]);
  await wait(450);
  const shifted = (await h.state()).camera;
  await h.touch('touchStart', [1, 622, 400], [2, 180, 250]);
  await batch('down', 180, 250, 21);
  await h.touch('touchMove', [1, 623, 401], [2, 280, 250]);
  await batch('up', 280, 250, 21);
  await h.touch('touchEnd');
  now = await h.state();
  check(at(now.camera, shifted.panX, shifted.panY) && now.strokes === strokes + 1, `a palm that shifted and rests again keeps no finger from writing (${say(now)})`);

  // The app's message comes first while the board glides, and the page hears of the touch late or never.
  await h.page.evaluate(() => { window.anywhere = true; window.ink.refreshInkZones(); });
  for (const heard of [true, false]) {
    await home();
    const glide = await h.page.evaluate(async (heard) => {
      const pause = (ms) => new Promise((done) => setTimeout(done, ms)), id = heard ? 30 : 31;
      const tell = (action, x) => window.__octosNativeInkBatch({ pointerId: id, action, pointerType: 'touch', points: [{ x, y: 420 }] });
      const touch = (type, x) => document.querySelector('#board').dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, pointerId: 3, pointerType: 'touch', button: 0, buttons: 1, clientX: x, clientY: 420 }));
      window.view.showWorldRect({ x: 0, y: 600, width: 960, height: 540 });
      await pause(70);
      tell('down', 500);
      const { panY } = window.view.getCameraState();
      if (heard) window.landed = [performance.now()];
      await pause(60);
      if (heard) touch('pointerdown', 500);
      for (let x = 520; x <= 700; x += 20) { await pause(16); tell('move', x); }
      const end = window.view.getCameraState().panY;
      tell('up', 700);
      if (heard) touch('pointerup', 700);
      const drawn = window.ink.strokeBoundsAt({ x: 600, y: 420 - panY }, 4);
      await pause(950);
      return { panY, end, drawn, after: window.view.getCameraState() };
    }, heard);
    check(glide.panY < -1 && glide.panY > -599 && glide.end === glide.panY && glide.drawn?.height < 8 && glide.drawn.width > 190, `the app's stroke stops a gliding board at once (${say(glide)})`);
    check(at(glide.after, 0, -600), `which goes on afterwards (${say(glide.after)})`);
  }
  await h.page.evaluate(() => { window.anywhere = false; window.ink.refreshInkZones(); });

  // The board itself has moved in the window before a stroke is told.
  strokes = await home();
  await line(150, 290);
  await h.page.evaluate(() => Object.assign(document.querySelector('#board').style, { left: '60px', top: '40px' }));
  await told(40, 150, 290);
  const lying = await boundsAt(180, 290);
  await h.page.evaluate(() => Object.assign(document.querySelector('#board').style, { left: '', top: '' }));
  check(lying && Math.abs(lying.x - 150) < 8 && Math.abs(lying.y - 290) < 8, `a late stroke lies where it was drawn, wherever the board is in the window (${say(lying)})`);

  // Dragged with the space bar from outside the box, which then lies under that place. The newer app tells nothing of it.
  strokes = await home();
  await h.page.keyboard.down('Space');
  await h.touch('touchStart', [1, 450, 250]);
  await h.touch('touchMove', [1, 550, 250]);
  await h.touch('touchEnd');
  await h.page.keyboard.up('Space');
  if (kind === 'older') { await batch('down', 450, 250, 41); check(await cancelled(41), 'an older app draws there in vain'); }
  await wait(250);
  await line(450, 250);
  await told(42, 450, 250);
  now = await h.state();
  check(at(now.camera, 100, 0) && now.strokes === strokes + 1 && !await cancelled(42), `a drag with the space bar costs the stroke after it nothing (${say(now)})`);

  // The space bar pans, in the box and outside, whichever message comes first.
  for (const [x, first] of [[600, true], [180, true], [180, false]]) {
    strokes = await home();
    const id = 50 + x + Number(first);
    await h.page.keyboard.down('Space');
    if (first) await batch('down', x, 270, id);
    await h.touch('touchStart', [1, x, 270]);
    if (!first) await batch('down', x, 270, id);
    await h.touch('touchMove', [1, x + 40, 290]);
    await batch('up', x + 40, 290, id);
    await h.touch('touchEnd');
    await h.page.keyboard.up('Space');
    await wait(200);
    now = await h.state();
    check(at(now.camera, 40, 20) && now.strokes === strokes && await cancelled(id), `with the space bar held a touch pans (${say(now)})`);
  }
  await h.close();
}

/** Two fingers on a number line: the board's with ink and zones, the line's without ink. */
async function onANumberLine() {
  const h = await open();
  await h.page.evaluate(() => {
    const line = { id: 'line', kind: 'number_line', role: 'main_visual', content: { range: { min: -17, max: 17 }, ticks: { step: 1 } }, region_id: 'lesson', state: 'active' };
    window.view.setRegionLayouts({ lesson: { x: 460, y: 200, flow: 'teaching' } });
    window.view.render({ board_id: 'b', revision: 1, nodes: { line }, connections: {}, groups: {}, focus: [], applied_lessons: [], applied_steps: [], applied_actions: [] }, null);
  });
  const pinch = async (mode) => {
    await h.page.evaluate((mode) => window.ink.setMode(mode), mode);
    await h.reset();
    const place = await h.page.evaluate(() => {
      window.view.showWorldRect({ x: 0, y: 0, width: 960, height: 540 });
      const { left, top, width, height } = document.querySelector('.number-line-view svg').getBoundingClientRect();
      return { x: Math.min(left + width / 2, 860), y: top + height / 2 };
    });
    const ticks = () => h.page.evaluate(() => document.querySelector('.number-line-view').textContent);
    const before = await ticks();
    await h.touch('touchStart', [1, place.x - 40, place.y]);
    await h.touch('touchStart', [1, place.x - 40, place.y], [2, place.x + 40, place.y]);
    await h.touch('touchMove', [1, place.x - 80, place.y], [2, place.x + 80, place.y]);
    await h.touch('touchEnd');
    return { line: await ticks() !== before, scale: (await h.state()).camera.scale };
  };
  const reading = await pinch('navigate');
  check(reading.line && Math.abs(reading.scale - 1) < .01, `without ink a pinch on a number line zooms it (${say(reading)})`);
  const writing = await pinch('draw');
  check(!writing.line && Math.abs(writing.scale - 2) < .02, `with ink it zooms the board (${say(writing)})`);
  await h.close();
}

/** Lesson cards beside the page are laid out again while the camera is on its way to it, and once it is there. */
async function besideMovingCards() {
  const h = await open();
  const cards = (x, show) => h.page.evaluate(([x, show]) => {
    if (show) window.view.showWorldRect(show, { exclusive: true });
    const card = (id) => ({ id, kind: 'note', role: 'support', content: { text: id }, region_id: 'lesson', state: 'active' });
    window.lesson ??= { board_id: 'b', revision: 1, nodes: { one: card('one'), two: card('two') }, connections: {}, groups: {}, focus: [], applied_lessons: [], applied_steps: [], applied_actions: [] };
    window.view.setRegionLayouts({ lesson: { x, y: 90, flow: 'teaching' } });
    if (!window.drawn) window.view.render(window.lesson, null);
    window.drawn = true;
    return window.view.getRegionBoundsMap().lesson?.x;
  }, [x, show]);
  const first = await cards(1000);
  await h.page.evaluate(() => window.view.focusWorldRect({ x: 1000, y: 0, width: 960, height: 540 }, { exclusive: true }));
  await h.page.waitForTimeout(950);
  const second = await cards(1200, { x: 0, y: 600, width: 960, height: 540 });
  check(second - first === 200, `the cards moved (${first} to ${second})`);
  await h.page.waitForTimeout(950);
  let { camera } = await h.state();
  check(at(camera, 0, -600), `cards that move do not stop the move to the page (${say(camera)})`);
  await h.page.evaluate(() => window.view.showWorldRect({ x: 900, y: 0, width: 960, height: 540 }, { exclusive: true }));
  await h.page.waitForTimeout(950);
  await cards(1300);
  ({ camera } = await h.state());
  check(at(camera, -900, 0), `nor take the page with them (${say(camera)})`);
  await h.close();
}

async function checkReleasedBoards() {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.waitForFunction(() => window.mountInfiniteBoard);
  const session = await page.context().newCDPSession(page);
  const listenerCount = async () => {
    let count = 0;
    for (const expression of ['window', 'document', 'document.fonts', 'visualViewport', 'document.querySelector("#board")']) {
      const { result: { objectId } } = await session.send('Runtime.evaluate', { expression });
      const { listeners } = await session.send('DOMDebugger.getEventListeners', { objectId, depth: 0 });
      count += listeners.length;
      await session.send('Runtime.releaseObject', { objectId });
    }
    return count;
  };
  const baseline = await listenerCount();
  await page.evaluate(async () => {
    const viewport = document.querySelector('#board');
    window.weak = { boards: [], canvases: [] };
    for (let cycle = 0; cycle < 7; cycle++) {
      const mounted = window.mountInfiniteBoard(viewport);
      const ink = window.mountInkRuntime({ board: mounted.view, viewport, storageKey: 'cycles', documentId: 'cycles' });
      await ink.ready;
      window.weak.boards.push(new WeakRef(mounted.view), new WeakRef(mounted.elements.world));
      for (const canvas of ink.host.querySelectorAll('canvas')) window.weak.canvases.push(new WeakRef(canvas));
      await ink.destroy();
      mounted.destroy();
    }
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await session.send('HeapProfiler.collectGarbage');
  const retained = await page.evaluate(() => Object.fromEntries(Object.entries(window.weak).map(([key, refs]) =>
    [key, refs.filter(ref => ref.deref()).length])));
  retained.listeners = await listenerCount() - baseline;
  console.log('7 mount cycles, retained:', retained);
  check(!retained.boards && !retained.canvases && !retained.listeners, 'board disposal leaked resources');
  await page.close();
}

try {
  await checkReleasedBoards();
  const pipeline = await open('current');
  await pipeline.page.evaluate(() => { window.deferEditor = true; });
  await pipeline.page.evaluate(checkInkPipeline);
  await pipeline.close();
  const regression = await open('current');
  await regression.page.evaluate(checkCaptureRefresh);
  await regression.page.evaluate(checkInkEdits);
  await regression.page.evaluate(checkEditorLifetime);
  await regression.page.evaluate(checkClosing);
  await regression.close();
  await Promise.all([besideMovingCards(), inThePage(), withNativeInk('current'), withNativeInk('older'), nativeOutOfStep('current'), nativeOutOfStep('older'), onANumberLine()]);
  check(!errors.length, `Browser errors: ${errors.join('; ')}`);
  console.log('ink zones browser checks: ok');
} finally {
  await browser.close();
  server.close();
  await rm(temp, { recursive: true, force: true });
}
