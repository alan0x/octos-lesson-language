// Browser checks for whole-Step planning (decision 0050): real fonts and card sizes, a lesson that arrives Step by Step
// against the same one delivered whole, playing against jumping, late fonts, and what measuring leaves behind (nothing).
import { chromium } from 'playwright-core';
import { build } from 'esbuild';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';

const temp = await mkdtemp(join(tmpdir(), 'oll-step-planning-'));
await build({ stdin: { contents: `
import './node_modules/katex/dist/katex.min.css';
import './packages/web-runtime/styles.css';
import { mountInfiniteBoard } from './packages/web-runtime/src/board-view.ts';
import { BrowserLessonSession } from './packages/web-runtime/src/runtime.ts';
import { normalizeAuthoringLesson } from './packages/core/src/index.ts';
import { sandboxWidgetSamples } from './packages/web-runtime/test/sandbox-widget-samples.ts';
Object.assign(window, { mountInfiniteBoard, BrowserLessonSession, normalizeAuthoringLesson, sandboxWidgetSamples });
`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'browser', outdir: temp, entryNames: 'probe',
splitting: true, loader: { '.woff2': 'file', '.woff': 'empty', '.ttf': 'empty' } });
let fontDelay = 0;
const types = { js: 'text/javascript', css: 'text/css', woff2: 'font/woff2' };
const server = createServer(async (req, res) => {
  const name = basename(new URL(req.url, 'http://local').pathname), type = types[name.split('.').at(-1)];
  if (!type) { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end('<!doctype html><link rel="stylesheet" href="/probe.css"><body style="margin:0"><script type="module" src="/probe.js"></script>'); return; }
  if (type === 'font/woff2' && fontDelay) await new Promise((done) => setTimeout(done, fontDelay));
  const body = await readFile(join(temp, name)).catch(() => undefined);
  res.writeHead(body ? 200 : 404, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(body);
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
const executablePath = process.env.OLL_CHROME_PATH ?? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((path) => existsSync(path));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

/** In the page: a lesson, and boards that play it. */
const prepare = () => {
  const { progress: _whole, ...circuit } = window.sandboxWidgetSamples.circuit;
  const under = (anchor) => ({ relation: 'below', anchor });
  const write = (as, kind, content, place) => ({ do: 'write', as, kind, role: kind === 'math' ? 'derivation' : kind === 'text' ? 'notes' : 'main_visual', content, place });
  const beat = (key, ...actions) => ({ key, say: `Beat ${key}.`, actions });
  const lesson = { dsl: 'octos.lesson', version: '0.1', profile: 'authoring',
    lesson: { mode: 'explain', language: 'en-US', title: 'Planned', goals: ['Look'] },
    steps: [
      { key: 'one', purpose: 'Look', beats: [
        beat('a', write('m1', 'math', { latex: '\\frac{2\\times 18}{\\sqrt{36}}=6\\neq 216' }, { relation: 'new_region' })),
        beat('b', write('w', 'sandbox_widget', circuit, under('m1'))),
        beat('c', write('n1', 'text', { text: 'The first text is long. It takes several lines here, before the lesson makes it short.' }, under('w'))),
        beat('d', { do: 'revise', target: 'n1', reason: 'shorter', content: { text: 'Short.' } }),
      ] },
      { key: 'two', purpose: 'Use', beats: [
        beat('e', { do: 'set', target: 'w.state', value: circuit.states[1].name }, write('m2', 'math', { latex: 'I=\\frac{U}{R_1+R_2}=\\frac{6}{12}' }, under('n1'))),
        beat('f', write('n2', 'text', { text: 'SECRET-LATER' }, under('m2'))),
        beat('g', write('m3', 'math', { latex: '\\sum_{k=1}^{12}k^2=\\frac{12\\cdot 13\\cdot 25}{6}=650' }, under('n2'))),
      ] },
      { key: 'three', purpose: 'Compare', beats: [
        beat('h', write('w2', 'sandbox_widget', circuit, under('m3'))),
        beat('i', write('n3', 'text', { text: 'Remember this.' }, under('w2'))),
      ] },
    ],
    close: { summary: 'Done.', focus: ['w2'] } };
  const normalize = (steps, focus) => window.normalizeAuthoringLesson({ ...lesson, steps, close: { ...lesson.close, focus } }, { lessonId: 'l', boardId: 'b', baseRevision: 0, regionIntent: 'new_topic' });
  const events = normalize(lesson.steps, lesson.close.focus);
  const picture = (name, anchor) => write(name, 'sandbox_widget', circuit, anchor ? under(anchor) : { relation: 'new_region' });
  const modify = { do: 'set', target: 'first.state', value: circuit.states[1].name };
  const summary = { ...write('summary', 'text', { text: 'Now remember the first circuit.' }, under('third')), when: 'after_speech' };
  const revisit = normalize([beat('a', picture('first')), beat('b', picture('second', 'first')),
    beat('c', picture('third', 'second')), beat('d', modify, summary)]
    .map(item => ({ key: item.key, purpose: 'Compare', beats: [item] })), ['summary']);
  const refocus = normalize([
    { key: 'start', purpose: 'Look', beats: [beat('a', picture('first'))] },
    { key: 'again', purpose: 'Return', beats: [beat('b', write('note', 'text', { text: 'Look again.' }, under('first')),
      { do: 'focus', targets: ['first'], intent: 'look_back' })] },
  ], ['first']);
  const store = { load: () => undefined, save: () => undefined, remove: () => undefined };
  const board = ({ width = 960, height = 800, planned = true, active = true, source = events, delivered = source.length, minimumScale = .72 } = {}) => {
    const host = document.body.appendChild(document.createElement('div'));
    host.style.cssText = `position:absolute;left:0;top:0;width:${width}px;height:${height}px`;
    const mounted = window.mountInfiniteBoard(host, () => undefined), { view } = mounted;
    view.setSandboxWidgetsEnabled(true);
    view.setViewportInsets({ top: 92, bottom: 120, left: 28, right: 28 });
    const session = new window.BrowserLessonSession(source.slice(0, delivered), store, `s${Math.random()}`, { narrationTiming: 'external', reducedMotion: true, incremental: true });
    const render = () => {
      const first = Object.values(session.projection.board?.nodes ?? {})[0], region = first && (first.region_id ?? '__legacy__');
      if (planned) view.setTeachingSteps(session.teachingSteps);
      if (region) {
        const size = { width: host.clientWidth, height: host.clientHeight };
        view.setRegionLayouts({ [region]: { x: 0, y: 0, flow: 'teaching',
          composition: { ...size, insets: { top: 92, bottom: 120, left: 28, right: 28 }, mode: 'progressive', readingScale: .9 },
          ...(planned ? { planning: { minimumScale } } : {}) } });
        if (active) view.setActiveRegion(region);
        else view.setSpotlight(session.spotlightTargets);
      }
      view.render(session.projection.board, session.currentOperation);
    };
    const beats = () => session.outline.flatMap((step) => step.beats).map((item) => item.id);
    const show = (id) => { session.seekStage(id, 'after_speech', 0); render(); };
    const look = () => ({ rects: structuredClone(view.layout.nodes), camera: [view.panX, view.panY, view.scale].map((value) => Math.round(value * 1e3) / 1e3) });
    return { host, view, session, render, beats, show, look, append: (to) => session.appendEvents(source.slice(session.events.length, to)), destroy: () => { mounted.destroy(); host.remove(); } };
  };
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  Object.assign(window, { lessonEvents: events, board, check, revisit, refocus });
};
const open = async () => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 820 } });
  page.on('pageerror', (error) => { throw error; });
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.waitForFunction(() => window.mountInfiniteBoard);
  await page.evaluate(prepare);
  return page;
};
try {
  const page = await open();
  await page.evaluate(async () => {
    const { board, check, lessonEvents } = window, fonts = () => document.fonts.ready.then(() => new Promise((done) => setTimeout(done, 120)));
    // Measuring: watch the page while whole Steps are planned.
    const seen = { frames: 0, hosts: 0, exposed: [] };
    const append = Element.prototype.append;
    const observer = new MutationObserver((records) => { for (const { addedNodes } of records) for (const node of addedNodes) if (node.isConnected && node.textContent?.includes('SECRET-LATER')) seen.exposed.push(node.className); });
    observer.observe(document.body, { childList: true, subtree: true });
    Element.prototype.append = function (...nodes) {
      for (const node of nodes) if (node instanceof HTMLElement && node.getAttribute('aria-hidden') === 'true' && node.inert && node.style.visibility === 'hidden') seen.hosts += 1;
      return append.apply(this, nodes);
    };
    const first = board();
    first.show(first.beats()[0]);
    await fonts();
    const idle = document.querySelectorAll('*').length;
    await new Promise((done) => setTimeout(done, 400));
    check(seen.hosts > 0, 'Steps were measured off the board');
    check(document.querySelectorAll('iframe').length === 0, 'no page of a later widget is made');
    check(document.querySelectorAll('*').length === idle, 'planning ahead leaves no element behind');
    check(!document.body.textContent.includes('SECRET-LATER') && !seen.exposed.length, 'no later card is on the page');
    check(first.view.stepPlanningDiagnostics.steps.length === 3, 'every delivered Step is planned ahead');
    check(first.view.stepPlanningDiagnostics.steps.slice(1).every((step) => step.ahead), 'before it is needed');
    Element.prototype.append = append;
    observer.disconnect();

    // Play through; nothing revealed moves, every Beat has its picture, the widget's page is never made again.
    const played = {};
    let before = {}, frame;
    for (const beat of first.beats()) {
      first.show(beat);
      await new Promise((done) => setTimeout(done, 60));
      const now = played[beat] = first.look();
      for (const [id, rect] of Object.entries(before)) for (const side of ['x', 'y', 'width']) check(Math.abs(now.rects[id][side] - rect[side]) < .01, `${id} moved at ${beat}`);
      before = now.rects;
      const current = first.host.querySelector('iframe');
      if (frame) check(current === frame, `the widget was made again at ${beat}`);
      frame ??= current;
    }
    const report = first.view.stepPlanningDiagnostics;
    check(!report.fallbacks.length && !report.visibilityFailures.length && !report.steps.some((step) => step.overflow.length), JSON.stringify(report));
    check(!Object.keys(report.drift).length, `cards are as tall as measured: ${JSON.stringify(report.drift)}`);

    // The same lesson a Step at a time: the same places and cameras at every moment.
    const live = board({ delivered: 2 });
    for (let count = 2; count <= lessonEvents.length; count += 1) {
      if (live.session.events.length < count) live.append(count);
      for (const beat of live.beats()) if (!live[beat]) { live[beat] = true; live.show(beat); check(JSON.stringify(live.look()) === JSON.stringify(played[beat]), `live and packaged differ at ${beat}: ${JSON.stringify([live.look(), played[beat]])}`); }
    }
    check(live.beats().length === first.beats().length, 'the whole lesson arrived');
    // Jumps, forward and back, and a board opened at the end.
    const beats = first.beats(), jump = board();
    for (const index of [beats.length - 1, 2, 5, 0, beats.length - 1]) { jump.show(beats[index]); check(JSON.stringify(jump.look()) === JSON.stringify(played[beats[index]]), `a jump to ${beats[index]} differs`); }

    // Another size, and back.
    const last = beats.at(-1);
    jump.host.style.width = '1280px'; jump.host.style.height = '720px'; jump.show(last);
    jump.host.style.width = '960px'; jump.host.style.height = '800px'; jump.show(last);
    check(JSON.stringify(jump.look().rects) === JSON.stringify(played[last].rects), 'the first size gives the first places again');
    // A hidden board cannot be measured: the earlier layout, and it says so.
    const hidden = board(); hidden.host.style.display = 'none'; hidden.show(beats[0]);
    check(hidden.view.stepPlanningDiagnostics.fallbacks[0]?.reason, 'a hidden board says why it is not planned');
    for (const item of [first, live, jump, hidden]) item.destroy();
    check(!document.querySelector('.board-node, iframe') , 'nothing is left');
  });
  await page.evaluate(() => {
    const { board, check, revisit, refocus } = window;
    const whole = (item, name) => {
      const { view, host } = item;
      const rect = Object.entries(view.layout.nodes).find(([id]) => id.endsWith(':' + name))[1];
      const x = view.panX + rect.x * view.scale, y = view.panY + rect.y * view.scale;
      return x >= 27.5 && y >= 91.5 && x + rect.width * view.scale <= host.clientWidth - 27.5
        && y + rect.height * view.scale <= host.clientHeight - 119.5;
    };
    const phone = board({ source: revisit, width: 390, height: 844, minimumScale: .55 });
    const beats = phone.beats();
    let expected;
    for (const from of [2, 0, 1]) {
      phone.show(beats[from]);
      phone.session.seekStage(beats[3], 'during_speech', 0);
      phone.render();
      const current = phone.look();
      check(whole(phone, 'first'), `modified widget offscreen from ${from}: ${JSON.stringify(current)}`);
      expected ??= current.camera;
      check(JSON.stringify(expected) === JSON.stringify(current.camera), 'speech camera depends on seek history');
    }
    phone.session.seekStage(beats[3], 'after_speech', 5000);
    phone.render();
    check(whole(phone, 'summary'), 'summary visible after speech');
    phone.destroy();

    const play = board({ source: revisit, width: 390, height: 844, minimumScale: .55 });
    let checked = false;
    while (play.session.advance()) {
      play.render();
      const op = play.session.currentOperation;
      if (op.beat_id === beats[3] && op.phase === 'during_speech') {
        check(whole(play, 'first'), `first widget offscreen at ${op.type}`);
        if (op.action) {
          checked = true;
          check(JSON.stringify(play.look().camera) === JSON.stringify(expected), 'playing and seeking disagree');
        }
      }
    }
    check(checked, 'played the modification');
    play.destroy();

    for (const active of [true, false]) {
      const item = board({ source: refocus, active });
      const cursor = item.session.operations.findLastIndex(op => op.type === 'step.commit') + 1;
      // Let the focus action set last attention to the inherited widget alone.
      while (item.session.projection.cursor < cursor - 1) {
        check(item.session.advance(), 'reached the last beat');
        item.render();
      }
      const before = item.look();
      check(whole(item, 'note') && whole(item, 'first'), 'inherited visual and note fit');
      check(item.session.advance().operation.type === 'step.commit', 'advanced to commit');
      item.render();
      check(JSON.stringify(before) === JSON.stringify(item.look()), 'commit changed the active frame');
      check(item.view.stepPlanningDiagnostics.steps.at(-1).frames > 0, 'planned without an explicit active region');
      item.show(item.beats()[0]);
      item.session.seek(cursor);
      item.render();
      check(JSON.stringify(before) === JSON.stringify(item.look()), 'direct seek to commit changed the active frame');
      item.destroy();
    }
    const landscape = board({ source: refocus, width: 844, height: 390, minimumScale: .55 });
    landscape.show(landscape.beats()[0]);
    check(landscape.view.scale === .55, 'oversized widget should stop at the last-resort floor');
    const report = landscape.view.stepPlanningDiagnostics.steps[0];
    check(report.scale === .55 && report.overflow.length, 'oversized widget must report overflow at the displayed scale');
    landscape.destroy();
    for (const minimumScale of [0, -1, NaN]) {
      const tiny = board({ source: refocus, width: 60, height: 390, minimumScale });
      tiny.show(tiny.beats()[1]);
      const { camera, rects } = tiny.look();
      check(camera.every(Number.isFinite) && camera[2] > 0, 'degenerate camera');
      check(Object.values(rects).every(rect => Number.isFinite(rect.width) && rect.width > 0), 'degenerate card');
      check(!tiny.view.stepPlanningDiagnostics.fallbacks.length, 'narrow board still planned');
      tiny.destroy();
    }
  });
  await page.close();
  // Fonts that arrive after the first plan give the layout they give when they are there at once.
  const layouts = [];
  for (fontDelay of [0, 900]) {
    const late = await open();
    layouts.push(await late.evaluate(async () => {
      const item = window.board(), beats = item.beats();
      item.show(beats[0]);
      const early = item.view.stepPlanningDiagnostics.steps.length;
      await new Promise((done) => setTimeout(done, 1_600));
      await document.fonts.ready;
      await new Promise((done) => setTimeout(done, 200));
      item.show(beats.at(-1));
      return { early, ...item.look() };
    }));
    await late.close();
  }
  if (!layouts[1].early) throw new Error('planned before the fonts came');
  delete layouts[0].early; delete layouts[1].early;
  if (JSON.stringify(layouts[0]) !== JSON.stringify(layouts[1])) throw new Error(`late fonts change the layout: ${JSON.stringify(layouts)}`);
  console.log('step planning browser checks: ok');
} finally {
  await browser.close();
  server.close();
  await rm(temp, { recursive: true, force: true });
}
