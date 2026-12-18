// Browser checks for the Living Math measurement twin (packages/web-runtime/src/math-twin.ts), with the runtime's own
// stylesheet and KaTeX's real fonts (embedded, every face loaded before measuring):
// - render identity over the LaTeX corpus (packages/core/test/fixtures/latex-corpus.json), display and inline: every
//   glyph of the twin at the visible line's position within 4/64 px (owner ruling T2-b), relative to each formula's
//   reference point (content left, .katex-html top); every issued id present exactly once; no trust denial;
// - measureMathLine returns a rect for every unit of the fixture lines, and a unit's rect lands on the visible glyphs:
//   the scripted numeral "360" in 360^\circ (read without its script), also under a board camera scale and a fitted line;
// - security: a forged \htmlId gets no element (the line refuses; and in a twin, the exact-set trust denies it); hostile
//   lines create no id, link, image, injected class or data- attribute in a visible trust:false render.
import { chromium } from "playwright-core";
import { build } from "esbuild";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";

const corpus = JSON.parse(readFileSync(new URL("../packages/core/test/fixtures/latex-corpus.json", import.meta.url), "utf8"));
const LIMIT = 4 / 64; // ruling T2-b: the twin may deviate by at most 4/64 px per glyph position
const FIXTURE_LINES = [
  "2^m = 3 \\Rightarrow m = \\log_2 3", "3^n = 4 \\Rightarrow n = \\log_3 4", "mn = \\log_2 3 \\cdot \\log_3 4",
  "mn = \\frac{\\lg 3}{\\lg 2} \\cdot \\frac{\\lg 4}{\\lg 3}", "mn = \\frac{\\lg 4}{\\lg 2} = 2",
  "v = v_0 + at", "E_k = \\frac{1}{2}mv^2", "E_k = \\frac{1}{2}m(v_0 + at)^2",
  "\\sin^2\\theta + \\cos^2\\theta = 1", "\\frac{\\sin^2\\theta}{\\cos^2\\theta} + \\frac{\\cos^2\\theta}{\\cos^2\\theta} = \\frac{1}{\\cos^2\\theta}",
  "\\tan^2\\theta + 1 = \\sec^2\\theta", "360^\\circ \\div 12 = 30^\\circ",
  "f''^2 + f'(x)", "\\left( \\frac{a}{b} \\right)^2", "\\left\\{ x \\middle| x > 0 \\right\\}", "\\sqrt[3]{x^{12}} + \\binom{n}{k}",
  "\\sum\\limits_{i=1}^n i = \\lim_{x \\to 0} \\frac{\\sin x}{x}", "a \\xrightarrow[below]{above} b", "x² + y₁ = 1.25",
];
// The feature lines of the tokenizer study (render identity of each reading rule), beside the fixture lines.
const FEATURES = ["\\sqrt2x", "\\sqrt[3]{8} = 2", "a \\xrightarrow[below]{above} b", "\\left\\{ x \\middle| x > 0 \\right\\}", "\\left. \\frac{dy}{dx} \\right|_{x=0}",
  "f''^2 + f'(x)", "x²+y₁", "\\sum\\limits_{i=1}^n i", "{}^{14}C", "x^\\frac12", "(1 + \\cdots)", "a_1 + \\dots + a_n", "a_1, \\dots, a_n", "\\dots\\dots 2",
  "\\operatorname*{arg\\,max}_x f(x)", "\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1", "\\int_0^1 x^2 \\, dx", "\\vec{AB} \\cdot \\vec v", "\\overset{?}{=}", "x \\neq 0 \\implies x^2 > 0",
  "a \\quad b \\qquad c \\, d \\hspace{1em} e", "\\textcolor{red}{x+1} = \\boxed{y}", "\\Set{x | x > 0}", "\\pmod{7}", "\\bigl( x \\bigr)", "\\binom{n}{k} = \\frac{n!}{k!(n-k)!}",
  "x \\le 3 个", "\\not\\in", "\\mathbb{R}^n", "^\\circ C", "12^2 + 3.5^2", "\\text{if } x \\ne 0", "\\sqrt[n]{x^{12}}", "f'_1 + x'^{2}_3", "10^{-3} \\times 2.5^2"];
const EXTRA_LINES = [...new Set([...FIXTURE_LINES, ...FEATURES])].filter((line) => !corpus.includes(line));
const FORGED = "lm0123456789abcdefghij-0";
const HOSTILE = [
  "\\href{javascript:alert(1)}{x}", "\\url{https://example.invalid/}", "\\htmlStyle{color:red}{x}", "\\htmlClass{injected}{x}",
  "\\htmlData{foo=bar}{x}", "\\includegraphics[height=1em]{x.png}", "\\def\\x{1}\\x", "\\newcommand{\\x}{1}\\x", "\\let\\x=y\\x",
  `\\htmlId{${FORGED}}{x}`, "\\gdef\\x{1}", "\\renewcommand{\\x}{1}", "\\raisebox{1em}{x}", "\\char\"41", "\\verb|x|",
  "\\begin{matrix}a\\end{matrix}", "\\expandafter x", "\\bgroup x\\egroup",
];
const PLACES = [
  (h) => `y = ${h} + 1`, (h) => `\\text{a ${h}}`, (h) => `\\text{a $${h}$}`, (h) => `\\sqrt[${h}]{2}`, (h) => `x^{${h}}`,
  (h) => `\\frac{${h}}{2}`, (h) => `\\left( ${h} \\right)`, (h) => `\\operatorname{${h}}`, (h) => `\\textcolor{red}{${h}}`,
  (h) => `\\boxed{${h}}`, (h) => `a \\xrightarrow[${h}]{f} b`, (h) => `\\vec{${h}}`,
];
const hostileLines = HOSTILE.flatMap((h) => PLACES.map((place) => place(h)));

const bundle = await build({
  stdin: { contents: `
    import "./packages/web-runtime/styles.css";
    import { typesetMath, fitMathScale } from "./packages/web-runtime/src/board-view.ts";
    import { measureMathLine, createTwinIds } from "./packages/web-runtime/src/math-twin.ts";
    import { KATEX_OPTIONS } from "./packages/web-runtime/src/math-text.ts";
    import { chunkLatex, latexTwinSource } from "./packages/core/src/latex-chunks.ts";
    import katex from "katex";
    Object.assign(window, { typesetMath, fitMathScale, measureMathLine, createTwinIds, KATEX_OPTIONS, chunkLatex, latexTwinSource, katex });
  `, resolveDir: process.cwd(), loader: "ts" },
  bundle: true, format: "esm", platform: "browser", write: false, outdir: "/out",
  // KaTeX's fonts are embedded so glyph metrics are real (an empty font would make render identity meaningless).
  loader: { ".woff2": "dataurl", ".woff": "empty", ".ttf": "empty", ".svg": "text" },
});
const js = bundle.outputFiles.find((file) => file.path.endsWith(".js")).contents;
const css = bundle.outputFiles.find((file) => file.path.endsWith(".css"))?.contents ?? "";
const server = createServer((request, response) => {
  response.setHeader("Content-Type", request.url === "/probe.js" ? "text/javascript" : request.url === "/probe.css" ? "text/css" : "text/html");
  response.end(request.url === "/probe.js" ? js : request.url === "/probe.css" ? css
    : '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/probe.css"><body style="font-size:24px"><div id="stage" style="position:relative;width:2400px"></div><script type="module" src="/probe.js"></script></body>');
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const executablePath = process.env.OLL_CHROME_PATH ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((path) => existsSync(path));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const failures = [];
const check = (condition, message) => { if (!condition) failures.push(message); };
const summary = { browser: `${executablePath ?? "playwright default"} (${browser.version()})` };
try {
  const page = await browser.newPage({ viewport: { width: 2400, height: 1200 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => (route.request().url().startsWith(`http://127.0.0.1:${server.address().port}/`) ? route.continue() : route.abort()));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.measureMathLine);
  const fonts = await page.evaluate(async () => {
    await Promise.all([...document.fonts].map((face) => face.load().catch(() => null)));
    await document.fonts.ready;
    const faces = [...document.fonts];
    return { total: faces.length, loaded: faces.filter((face) => face.status === "loaded").length, katex: window.katex.version };
  });
  summary.fonts = fonts;
  check(fonts.total >= 20 && fonts.loaded === fonts.total, `all KaTeX font faces load: ${JSON.stringify(fonts)}`);

  // Shared page helpers: hosts as the board makes them, glyph lists relative to a formula's reference point.
  await page.evaluate(() => {
    // Hosts as the board makes them: a single display line, an inline fragment, one line of a cut formula (.math-line),
    // and a display line in a narrow card under a camera scale, fitted with the board's own scale (fitRenderedMath).
    window.typesetIn = (kind, source) => {
      const stage = document.querySelector("#stage");
      if (kind === "display" || kind === "inline") { const host = window.makeHost(kind === "display"); window.typesetMath(source, host, kind === "display"); return host; }
      if (kind === "lines") {
        const render = document.createElement("div"); render.className = "math-render math-lines"; stage.append(render);
        const before = document.createElement("div"); before.className = "math-line"; render.append(before); window.typesetMath("a = b", before, true);
        const host = document.createElement("div"); host.className = "math-line"; render.append(host); window.typesetMath(source, host, true);
        return host;
      }
      const world = document.createElement("div"); world.style.cssText = "position:absolute;left:21.4px;top:9.3px;transform-origin:0 0;transform:scale(1.25)"; stage.append(world);
      const card = document.createElement("div"); card.style.cssText = "width:260px;padding:11px"; world.append(card);
      const host = window.makeHost(true, card); window.typesetMath(source, host, true);
      const display = host.querySelector(".katex-display"); const formula = display?.querySelector(".katex");
      if (formula) {
        const scale = window.fitMathScale(formula.scrollWidth, host.clientWidth);
        if (scale < 1) { display.classList.add("math-fitted"); formula.style.transform = `scale(${scale})`; formula.style.transformOrigin = "left center"; host.dataset.fitted = "1"; }
      }
      return host;
    };
    window.makeHost = (displayMode, parent = document.querySelector("#stage")) => {
      if (displayMode) { const host = document.createElement("div"); host.className = "math-render"; parent.append(host); return host; }
      const render = document.createElement("div"); render.className = "math-render math-fragments"; parent.append(render);
      const host = document.createElement("span"); host.className = "math-fragment"; render.append(host); return host;
    };
    window.reference = (root) => {
      const bases = [...root.parentElement.querySelectorAll(".katex-html > .katex-base, .katex-html > .base")];
      const rect = root.getBoundingClientRect();
      return { x: bases.length ? Math.min(...bases.map((base) => base.getBoundingClientRect().left)) : rect.left, y: rect.top };
    };
    window.glyphs = (formula) => {
      const root = formula.querySelector(".katex-html"); const ref = window.reference(root); const out = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let node;
      while ((node = walker.nextNode())) {
        let offset = 0;
        for (const ch of [...node.textContent]) {
          const range = document.createRange(); range.setStart(node, offset); range.setEnd(node, offset + ch.length); offset += ch.length;
          if (!ch.replace(/[\s\u200b]/gu, "")) continue;
          const r = range.getBoundingClientRect(); out.push([ch, r.left - ref.x, r.top - ref.y, r.width, r.height]);
        }
      }
      for (const e of root.querySelectorAll("svg, .frac-line")) { const r = e.getBoundingClientRect(); out.push(["#", r.left - ref.x, r.top - ref.y, r.width, r.height]); }
      return out;
    };
    window.compare = (a, b) => {
      if (a.length !== b.length) return { dev: Infinity, why: `glyph count ${a.length} vs ${b.length}` };
      let dev = 0; let why;
      a.forEach((x, k) => { const y = b[k]; if (x[0] !== y[0]) { dev = Infinity; why = `glyph ${x[0]} vs ${y[0]}`; } for (let j = 1; j < 5; j++) dev = Math.max(dev, Math.abs(x[j] - y[j])); });
      return { dev, why };
    };
  });

  // Negative control: the comparison sees a twin that wraps a scripted base on its own (the subscript loses the base's
  // italic correction), and one that splits \dots\dots (KaTeX's merged inner run).
  const control = await page.evaluate(() => [["P_1 + V_2", "\\htmlId{a}{P}_{1} + \\htmlId{b}{V}_{2}"], ["a \\dots\\dots b", "a \\htmlId{a}{\\ldots} \\htmlId{b}{\\ldots} b"]].map(([plain, wrapped]) => {
    const stage = document.querySelector("#stage"); stage.replaceChildren();
    const a = window.makeHost(true); window.typesetMath(plain, a, true);
    const b = window.makeHost(true); window.katex.render(wrapped, b, { ...window.KATEX_OPTIONS, displayMode: true, throwOnError: true, trust: true });
    return window.compare(window.glyphs(a.querySelector(".katex")), window.glyphs(b.querySelector(".katex"))).dev;
  }));
  summary.negativeControlPx = control;
  check(control.every((dev) => dev > LIMIT), `the comparison detects a wrapped scripted base and a split \\dots run: ${control.join(", ")}`);

  // 1. Render identity over the corpus.
  const lines = [...corpus, ...EXTRA_LINES]; // every corpus line (the refused ones must stay unmeasured), then the extras
  const identity = { display: [], inline: [], lines: [], fitted: [] };
  for (const kind of Object.keys(identity)) {
    for (let i = 0; i < lines.length; i += 100) {
      identity[kind].push(...await page.evaluate(({ batch, kind, extras }) => batch.map((source) => {
        const stage = document.querySelector("#stage"); stage.replaceChildren();
        const displayMode = kind !== "inline";
        const host = window.typesetIn(kind, source);
        const row = { source, extra: extras.includes(source), fitted: host.dataset.fitted === "1", chunks: window.chunkLatex(source).ok, plainThrew: host.classList.contains("math-as-text") };
        let probed = false;
        const measured = window.measureMathLine(host, source, displayMode, (twin, { issued, denied }) => {
          probed = true;
          row.issued = issued.size;
          row.presentOnce = [...issued].filter((id) => twin.querySelectorAll(`[id="${id}"]`).length === 1).length;
          row.foreign = [...twin.querySelectorAll("[id]")].filter((element) => !issued.has(element.id)).length;
          row.denied = denied.length;
          const c = window.compare(window.glyphs(host.querySelector(".katex")), window.glyphs(twin.querySelector(".katex")));
          row.dev = c.dev; row.why = c.why;
        });
        row.measured = Boolean(measured);
        row.unitsWithoutRect = measured ? measured.units.filter((unit) => unit.rects.length === 0).map((unit) => unit.key) : [];
        row.probed = probed;
        row.twinLeft = host.querySelectorAll(".math-twin").length;
        row.visibleIds = host.querySelectorAll("[id]").length;
        return row;
      }), { batch: lines.slice(i, i + 100), kind, extras: EXTRA_LINES }));
    }
  }
  for (const [mode, all] of Object.entries(identity)) {
    const extras = all.filter((row) => row.extra);
    const rows = all.filter((row) => !row.extra);
    const extraChunked = extras.filter((row) => row.chunks && !row.plainThrew);
    summary[`${mode}Extras`] = { lines: extras.length, chunked: extraChunked.length, worstPx: Math.max(0, ...extraChunked.map((row) => row.dev)), overLimit: extraChunked.filter((row) => !(row.dev <= LIMIT)).map((row) => row.source) };
    check(extraChunked.length === extras.length && extraChunked.every((row) => row.measured && row.dev <= LIMIT && row.denied === 0 && row.presentOnce === row.issued && row.unitsWithoutRect.every((key) => key === "\\left." || key === "\\right.")),
      `${mode}: fixture and feature lines chunk, measure, and stay within 4/64 px: ${JSON.stringify(summary[`${mode}Extras`])}`);
    const chunked = rows.filter((row) => row.chunks && !row.plainThrew);
    const over = chunked.filter((row) => !(row.dev <= LIMIT));
    const layoutUnits = {};
    for (const row of chunked) { const u = Number.isFinite(row.dev) ? Math.round(row.dev * 64) : "inf"; layoutUnits[u] = (layoutUnits[u] ?? 0) + 1; }
    summary[mode] = {
      lines: rows.length, chunked: chunked.length, measured: chunked.filter((row) => row.measured).length, fitted: chunked.filter((row) => row.fitted).length,
      worstPx: Math.max(0, ...chunked.filter((row) => Number.isFinite(row.dev)).map((row) => row.dev)),
      over002: chunked.filter((row) => row.dev > 0.02).length, overLimit: over.length, deviationIn64ths: layoutUnits,
      idsIssued: chunked.reduce((n, row) => n + (row.issued ?? 0), 0), idsPresentOnce: chunked.reduce((n, row) => n + (row.presentOnce ?? 0), 0),
      trustDenials: chunked.reduce((n, row) => n + (row.denied ?? 0), 0), foreignIds: chunked.reduce((n, row) => n + (row.foreign ?? 0), 0),
      over002Lines: chunked.filter((row) => row.dev > 0.02).map((row) => `${(row.dev * 64).toFixed(0)}/64: ${row.source}`).slice(0, 20),
    };
    check(over.length === 0, `${mode}: twin within 4/64 px of the visible line on every chunked line: ${over.slice(0, 5).map((row) => `${row.source} (${row.dev}${row.why ? `, ${row.why}` : ""})`).join(" | ")}`);
    check(chunked.every((row) => row.measured && row.probed), `${mode}: measureMathLine measures every chunked line: ${chunked.filter((row) => !row.measured).slice(0, 5).map((row) => row.source).join(" | ")}`);
    check(summary[mode].idsIssued === summary[mode].idsPresentOnce && summary[mode].trustDenials === 0 && summary[mode].foreignIds === 0, `${mode}: every issued id present once, no trust denial, no foreign id: ${JSON.stringify(summary[mode])}`);
    check(rows.every((row) => row.twinLeft === 0 && row.visibleIds === 0), `${mode}: the twin is removed and the visible line has no id`);
    check(rows.filter((row) => !row.chunks).every((row) => !row.measured), `${mode}: a line that refuses to chunk is not measured`);
    check(chunked.every((row) => row.unitsWithoutRect.every((key) => key === "\\left." || key === "\\right.")), `${mode}: every unit has a rect: ${chunked.filter((row) => row.unitsWithoutRect.length).slice(0, 5).map((row) => `${row.source}: ${row.unitsWithoutRect.join(" ")}`).join(" | ")}`);
  }

  // 2. Units land on the visible glyphs: fixture lines, and the scripted numeral read without its script.
  const landing = await page.evaluate(({ lines }) => {
    const out = { units: [], numeral: [] };
    const stage = document.querySelector("#stage");
    for (const displayMode of [true, false]) {
      for (const source of lines) {
        stage.replaceChildren();
        const host = window.makeHost(displayMode); window.typesetMath(source, host, displayMode);
        const measured = window.measureMathLine(host, source, displayMode);
        out.units.push({ source, displayMode, measured: Boolean(measured), empty: measured ? measured.units.filter((unit) => !unit.rects.length || unit.rects[0].width <= 0 || unit.rects[0].height <= 0).map((unit) => unit.key) : [] });
      }
    }
    // The numeral 360 under three conditions: plain, a board camera scale on an ancestor, and a fitted (scaled) line.
    const source = "360^\\circ \\div 12 = 30^\\circ";
    for (const [label, camera, fit] of [["plain", 1, 1], ["camera 1.5", 1.5, 1], ["camera 0.75, fitted 0.8", 0.75, 0.8]]) {
      stage.replaceChildren();
      const world = document.createElement("div"); world.style.cssText = `position:absolute;left:37.3px;top:11.7px;width:900px;transform-origin:0 0;transform:scale(${camera})`;
      stage.append(world);
      const card = document.createElement("div"); card.style.cssText = "width:600px;padding:13px"; world.append(card);
      const host = window.makeHost(true, card); window.typesetMath(source, host, true);
      if (fit !== 1) {
        const formula = host.querySelector(".katex"); host.querySelector(".katex-display").classList.add("math-fitted");
        formula.style.transform = `scale(${fit})`; formula.style.transformOrigin = "left center";
      }
      const measured = window.measureMathLine(host, source, true);
      const hostRect = host.getBoundingClientRect(); const s = hostRect.width / host.offsetWidth;
      // The visible glyphs 3, 6, 0 and the first ∘, in host px.
      const chars = [];
      const walker = document.createTreeWalker(host.querySelector(".katex-html"), NodeFilter.SHOW_TEXT); let node;
      while ((node = walker.nextNode())) { let o = 0; for (const ch of [...node.textContent]) { const r = document.createRange(); r.setStart(node, o); r.setEnd(node, o + ch.length); o += ch.length; if (ch.trim()) chars.push({ ch, box: r.getBoundingClientRect() }); } }
      const local = (b) => ({ left: (b.left - hostRect.left) / s, top: (b.top - hostRect.top) / s, right: (b.right - hostRect.left) / s, bottom: (b.bottom - hostRect.top) / s });
      const digits = chars.slice(0, 3).map((c) => local(c.box)); const circ = local(chars[3].box);
      const expect = { left: Math.min(...digits.map((d) => d.left)), top: Math.min(...digits.map((d) => d.top)), right: Math.max(...digits.map((d) => d.right)), bottom: Math.max(...digits.map((d) => d.bottom)) };
      const unit = measured?.units[0];
      const rect = unit?.rects[0];
      out.numeral.push({ label, glyphs: chars.slice(0, 4).map((c) => c.ch).join(""), key: unit?.key, rect, expect, circLeft: circ.left,
        dev: rect ? Math.max(Math.abs(rect.x - expect.left), Math.abs(rect.y - expect.top), Math.abs(rect.x + rect.width - expect.right), Math.abs(rect.y + rect.height - expect.bottom)) : Infinity });
    }
    return out;
  }, { lines: FIXTURE_LINES });
  summary.fixtureUnits = { lines: landing.units.length, measured: landing.units.filter((row) => row.measured).length, unitsWithoutBox: landing.units.flatMap((row) => row.empty) };
  check(landing.units.every((row) => row.measured && row.empty.length === 0), `every unit of the fixture lines has a non-empty rect: ${JSON.stringify(landing.units.filter((row) => !row.measured || row.empty.length))}`);
  summary.numeral = landing.numeral.map((row) => ({ label: row.label, key: row.key, devPx: row.dev, rightOfRect: row.rect && row.rect.x + row.rect.width, circLeft: row.circLeft }));
  for (const row of landing.numeral) {
    check(row.glyphs === "360∘" && row.key === "360" && row.dev <= LIMIT && row.rect.x + row.rect.width <= row.circLeft + LIMIT,
      `${row.label}: the unit 360 covers the visible 3, 6, 0 and not the ∘: ${JSON.stringify(row)}`);
  }

  // Parts with their own ink: a fraction's bar between numerator and denominator, the delimiters of \left..\right around
  // the content with \middle between, the radical around its radicand, \binom's parentheses around its arguments, a
  // scripted base without its script, and primes after their base.
  const parts = await page.evaluate(() => {
    const measure = (source) => {
      document.querySelector("#stage").replaceChildren();
      const host = window.typesetIn("display", source);
      const measured = window.measureMathLine(host, source, true);
      return measured.units.map((unit) => { const r = unit.rects[0]; return { key: unit.key, left: r.x, right: r.x + r.width, top: r.y, bottom: r.y + r.height, mid: r.y + r.height / 2, height: r.height }; });
    };
    const [bar, a, b] = measure("\\frac{a}{b}");
    const [open, x, middle, y, close] = measure("\\left( x \\middle| y \\right)");
    const [radical, radicand] = measure("\\sqrt{x}");
    const [parens, n, k] = measure("\\binom{n}{k}");
    const [base, script] = measure("x_{12}");
    const [f, prime] = measure("f'");
    return {
      bar: bar.key === "\\frac" && bar.height < 0.2 * a.height && a.mid < bar.top && bar.bottom < b.mid && bar.right - bar.left >= a.right - a.left - 0.1,
      delimiters: open.key === "\\left(" && close.key === "\\right)" && middle.key === "\\middle|"
        && open.right <= x.left + 0.1 && x.right <= middle.left + 0.1 && middle.right <= y.left + 0.1 && y.right <= close.left + 0.1 && open.height > x.height * 0.9,
      radical: radical.key === "\\sqrt" && radical.left < radicand.left && radical.right >= radicand.right - 0.1 && radical.top < radicand.top,
      binom: parens.key === "\\binom" && parens.left < Math.min(n.left, k.left) && parens.right > Math.max(n.right, k.right),
      scriptedBase: base.key === "x" && script.key === "_12" && base.right <= script.left + 0.1,
      prime: f.key === "f" && prime.key === "^'" && f.right <= prime.left + 0.5 && prime.top < f.top + f.height / 2,
    };
  });
  summary.parts = parts;
  check(Object.values(parts).every(Boolean), `unit rects of parts land where their ink is: ${JSON.stringify(parts)}`);

  // 3. Security.
  const security = await page.evaluate(({ forged, hostileLines }) => {
    const stage = document.querySelector("#stage"); stage.replaceChildren();
    const out = {};
    // (a) A line carrying its own \htmlId refuses: no twin, no element with that id.
    const host = window.makeHost(true); const line = `\\htmlId{${forged}}{x} + 1`;
    window.typesetMath(line, host, true);
    out.forgedLineMeasured = Boolean(window.measureMathLine(host, line, true));
    out.forgedElements = document.querySelectorAll(`[id="${forged}"]`).length;
    // (b) Rendered twin-style anyway, next to a legitimate twin: the exact-set trust admits only its own ids.
    const previous = window.createTwinIds(); const chunks = window.chunkLatex("x + 1").chunks;
    const stale = window.latexTwinSource(chunks, previous.idFor) && [...previous.issued][0]; previous.clear();
    const ids = window.createTwinIds(); const legit = window.latexTwinSource(chunks, ids.idFor);
    const twinHost = window.makeHost(true);
    window.katex.render(`${legit} \\quad \\htmlId{${forged}}{y} \\htmlId{${stale}}{z} \\htmlClass{injected}{w}`, twinHost, { ...window.KATEX_OPTIONS, displayMode: true, throwOnError: true, trust: ids.trust });
    out.trustDenied = ids.denied;
    out.forgedInTwin = twinHost.querySelectorAll(`[id="${forged}"], [id="${stale}"], .injected`).length;
    out.legitPresent = [...ids.issued].filter((id) => twinHost.querySelectorAll(`[id="${id}"]`).length === 1).length;
    out.legitIssued = ids.issued.size;
    out.idPattern = [...ids.issued].every((id) => /^lm[0-9a-z]{20}-[0-9a-z]+$/u.test(id));
    stage.replaceChildren();
    // (c) Visible renders (trust:false) of hostile lines: no id, link, image, injected class or data- attribute.
    const bad = []; let threw = 0;
    for (const source of ["\\htmlId{victim}{x} + 1", "x^{\\htmlId{victim}{2}}", "\\text{\\htmlId{victim}{x}}", ...hostileLines]) {
      const h = window.makeHost(true); window.typesetMath(source, h, true);
      if (h.classList.contains("math-as-text")) threw += 1;
      const hit = h.querySelectorAll("[id], a, img, .injected").length + [...h.querySelectorAll("*")].filter((e) => [...e.attributes].some((a) => a.name.startsWith("data-"))).length;
      if (hit) bad.push(source);
      if (window.measureMathLine(h, source, true)) bad.push(`measured: ${source}`);
      h.closest(".math-render").remove();
    }
    out.hostile = { lines: hostileLines.length + 3, threwShownAsText: threw, bad };
    return out;
  }, { forged: FORGED, hostileLines });
  summary.security = security;
  check(!security.forgedLineMeasured && security.forgedElements === 0, `a forged \\htmlId line is not measured and makes no element: ${JSON.stringify(security)}`);
  check(security.forgedInTwin === 0 && security.legitPresent === security.legitIssued && security.idPattern
    && security.trustDenied.length === 3 && security.trustDenied[0] === `\\htmlId:${FORGED}` && security.trustDenied[1].startsWith("\\htmlId:lm")
    && security.trustDenied[2].startsWith("\\htmlClass"),
  `the exact-set trust denies a forged id, a stale id and \\htmlClass in a twin: ${JSON.stringify(security)}`);
  check(security.hostile.bad.length === 0, `hostile lines make no id, link, image, class or data- attribute, and are not measured: ${security.hostile.bad.slice(0, 5).join(" | ")}`);
  check(errors.length === 0, `no page errors: ${errors.join(" | ")}`);
} finally {
  await browser.close();
  server.close();
}
console.log(JSON.stringify(summary, null, 1));
if (failures.length) {
  console.error(`check-latex-twin-browser: ${failures.length} failure(s)`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log("check-latex-twin-browser: ok");
