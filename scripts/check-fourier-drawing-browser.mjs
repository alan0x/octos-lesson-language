// Browser checks for the Fourier drawing (decision 0033), on its test page (scripts/fourier-drawing-test-page.mjs),
// with the runtime's own stylesheet. The lesson writes the card with empty content, as Coach will.
// - the card opens on its first example (the star) drawn by 30 turning circles, and it moves;
// - its words follow the board's language (English and Chinese boards);
// - drawing in the card with the mouse never pans the board;
// - a drawing of two strokes is redrawn: "Your drawing", 30 circles, the three largest listed;
// - with every circle, the redrawn curve lies on the drawn line (sampled pixels along the drawing);
// - one pointer draws at a time; a short flick is too short by the line drawn; the wheel over the card zooms the board;
// - a tap is too short and is asked to try again; "another example" steps to the heart;
// - no page error. A screenshot of each state is saved in dist/fourier-drawing-check/ (OLL_FOURIER_SCREENSHOTS
//   names another folder).
import { chromium } from "playwright-core";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { fourierDrawingTestPage } from "./fourier-drawing-test-page.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const shots = resolve(process.env.OLL_FOURIER_SCREENSHOTS ?? `${root}/dist/fourier-drawing-check`);
mkdirSync(shots, { recursive: true });
const pagePath = `${shots}/page.html`;
writeFileSync(pagePath, await fourierDrawingTestPage());

const executablePath = process.env.OLL_CHROME_PATH ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((path) => existsSync(path));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const failures = [];
const check = (condition, message) => { if (!condition) failures.push(message); else console.log(`ok - ${message}`); };

try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await page.goto(pathToFileURL(pagePath).href);
  await page.waitForFunction(() => [...document.querySelectorAll(".example")].every((section) => section.dataset.framed === "true"), null, { timeout: 15000 });
  await page.waitForTimeout(300);

  const card = (id) => `#${id} .board-node[data-kind="fourier_drawing"] .fourier-drawing`;
  const en = card("fourier-en-US");
  const zh = card("fourier-zh-CN");
  const read = (selector) => page.$eval(selector, (root) => ({
    mode: root.dataset.mode, circles: Number(root.dataset.circles),
    title: root.querySelector(".fourier-drawing-title").textContent,
    caption: root.querySelector(".fourier-drawing-caption").textContent,
    terms: root.querySelector(".fourier-drawing-terms").textContent,
    message: root.querySelector(".fourier-drawing-message").hidden ? "" : root.querySelector(".fourier-drawing-message").textContent,
  }));
  const pixels = (selector) => page.$eval(`${selector} canvas`, (canvas) => {
    const data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
    let hash = 0;
    for (let index = 0; index < data.length; index += 97) hash = (hash * 31 + data[index]) | 0;
    return hash;
  });

  // 1. Opening state and language.
  const first = await read(en);
  check(first.mode === "example" && first.circles === 30, `opens on its example with 30 circles (${first.mode}, ${first.circles})`);
  check(first.title === "Drawing with turning circles" && first.caption === "Example: a star", `English words (${first.title} / ${first.caption})`);
  check(/^30 circles\. The three largest: radius \d+, speed [+−]\d+; radius \d+, speed [+−]\d+; radius \d+, speed [+−]\d+\.$/u.test(first.terms), `the three largest circles listed: ${first.terms}`);
  const chinese = await read(zh);
  check(chinese.title === "用转动的圆画画" && chinese.caption === "样图：星星", `Chinese words (${chinese.title} / ${chinese.caption})`);
  const before = await pixels(en);
  await page.waitForTimeout(600);
  check(before !== await pixels(en), "the circles move on their own");
  await page.locator(`#fourier-en-US .board`).screenshot({ path: `${shots}/1-example.png` });

  // 2. Drawing never pans the board.
  const box = await page.locator(`${en} canvas`).boundingBox();
  const at = (x, y) => ({ x: box.x + (x / 600) * box.width, y: box.y + (y / 400) * box.height });
  const world = () => page.$eval("#fourier-en-US [data-oll-board-runtime-world]", (element) => element.style.transform || getComputedStyle(element).transform);
  const worldBefore = await world();
  const strokeA = [[150, 300], [200, 120], [260, 300]];
  const strokeB = [[330, 120], [450, 120], [450, 300], [330, 300], [330, 130]];
  const draw = async (points) => {
    const [startX, startY] = points[0];
    await page.mouse.move(at(startX, startY).x, at(startX, startY).y);
    await page.mouse.down();
    for (let index = 1; index < points.length; index += 1) {
      const [x0, y0] = points[index - 1];
      const [x1, y1] = points[index];
      for (let step = 1; step <= 12; step += 1) {
        const point = at(x0 + ((x1 - x0) * step) / 12, y0 + ((y1 - y0) * step) / 12);
        await page.mouse.move(point.x, point.y);
      }
    }
    await page.mouse.up();
  };
  await draw(strokeA);
  await page.waitForTimeout(200);
  check((await read(en)).mode === "drawing", "a stroke soon after another is still the same drawing");
  await draw(strokeB);
  check(await world() === worldBefore, `drawing in the card does not pan the board (${worldBefore})`);

  // 3. The drawing redrawn with circles.
  await page.waitForTimeout(1100);
  const redrawn = await read(en);
  check(redrawn.mode === "redrawn" && redrawn.caption === "Your drawing" && redrawn.circles === 30, `redrawn: ${redrawn.mode}, ${redrawn.caption}, ${redrawn.circles}`);
  check(redrawn.terms.startsWith("30 circles."), `the terms say 30 circles: ${redrawn.terms}`);
  await page.waitForTimeout(4000);
  await page.locator(`#fourier-en-US .board`).screenshot({ path: `${shots}/2-redrawing.png` });

  // 4. Every circle, paused (the whole curve shown): the curve lies on the drawn line.
  await page.click(`${en} .fourier-drawing-play`);
  await page.$eval(`${en} .fourier-drawing-range`, (range) => { range.value = range.max; range.dispatchEvent(new Event("input", { bubbles: true })); });
  check((await read(en)).circles === 255, "the last stop uses every circle (255)");
  await page.click(`${en} .fourier-drawing-show-circles`);
  const onLine = await page.$eval(`${en} canvas`, (canvas, strokes) => {
    const context = canvas.getContext("2d");
    const ratio = canvas.width / 600;
    const red = (x, y) => {
      // Is there trace colour within 3 units of (x, y)?
      const size = Math.ceil(6 * ratio);
      const data = context.getImageData(Math.round((x - 3) * ratio), Math.round((y - 3) * ratio), size, size).data;
      for (let index = 0; index < data.length; index += 4) if (data[index] > 170 && data[index + 1] < 120 && data[index + 2] < 100) return true;
      return false;
    };
    let hits = 0, total = 0;
    for (const stroke of strokes) {
      for (let index = 1; index < stroke.length; index += 1) {
        for (let step = 0; step < 10; step += 1) {
          const x = stroke[index - 1][0] + ((stroke[index][0] - stroke[index - 1][0]) * step) / 10;
          const y = stroke[index - 1][1] + ((stroke[index][1] - stroke[index - 1][1]) * step) / 10;
          total += 1;
          if (red(x, y)) hits += 1;
        }
      }
    }
    return { hits, total };
  }, [strokeA, strokeB]);
  check(onLine.hits / onLine.total >= 0.97, `with every circle the curve lies on the drawing: ${onLine.hits} of ${onLine.total} points`);
  await page.locator(`#fourier-en-US .board`).screenshot({ path: `${shots}/3-every-circle.png` });

  // 5. Few circles: the curve misses the corners.
  await page.$eval(`${en} .fourier-drawing-range`, (range) => { range.value = "2"; range.dispatchEvent(new Event("input", { bubbles: true })); });
  check((await read(en)).circles === 3, "three circles");
  await page.locator(`#fourier-en-US .board`).screenshot({ path: `${shots}/4-three-circles.png` });

  // 6. "Another example" while a drawing waits for its next stroke: the example stays (the waiting drawing is dropped).
  await draw([[100, 100], [200, 150], [120, 250]]);
  await page.click(`${en} .fourier-drawing-another`);
  await page.waitForTimeout(1100);
  const kept = await read(en);
  check(kept.mode === "example" && kept.message === "", `"another example" right after a stroke keeps the example (${kept.mode}, "${kept.message}")`);
  // After "clear", the slider's count is its stop even before anything is drawn.
  await page.click(`${en} .fourier-drawing-clear`);
  await page.$eval(`${en} .fourier-drawing-range`, (range) => { range.value = "5"; range.dispatchEvent(new Event("input", { bubbles: true })); });
  check(await page.$eval(`${en} .fourier-drawing-count`, (node) => node.textContent) === "6", "after clear the slider shows its stop (6)");

  // 6b. One pointer draws at a time: a second finger's lift does not end the first finger's stroke.
  const pointer = (type, id, [x, y]) => page.$eval(`${en} canvas`, (canvas, { type, id, x, y }) => {
    canvas.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", isPrimary: id === 11, button: type === "pointermove" ? -1 : 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y, bubbles: true, cancelable: true }));
  }, { type, id, ...at(...[x, y]) });
  await pointer("pointerdown", 11, [100, 100]);
  for (const [x, y] of [[150, 120], [200, 140], [250, 160]]) await pointer("pointermove", 11, [x, y]);
  await pointer("pointerdown", 12, [500, 350]);
  await pointer("pointermove", 12, [520, 360]);
  await pointer("pointerup", 12, [520, 360]);
  await page.waitForTimeout(1000);
  const held = await read(en);
  // A stroke that had ended would be redrawn (or refused) 0.7 s later: still drawing means it is open.
  check(held.mode === "drawing" && held.message.startsWith("Stop when you are done"), `a second finger lifting leaves the first finger's stroke open (${held.mode}, "${held.message}")`);
  for (const [x, y] of [[300, 220], [250, 300], [150, 280]]) await pointer("pointermove", 11, [x, y]);
  await pointer("pointerup", 11, [150, 280]);
  await page.waitForTimeout(1100);
  check((await read(en)).mode === "redrawn", "the first finger's lift ends the stroke, and it is redrawn");

  // 6c. A short flick is too short by the line drawn (its jump back is not counted).
  await draw([[300, 200], [312, 200], [325, 200]]);
  await page.waitForTimeout(1100);
  check((await read(en)).message === "Draw a longer line and try again", `a 25-unit flick is too short: "${(await read(en)).message}"`);

  // 6d. The wheel over the card still zooms the board.
  const zoomBefore = await world();
  const middle = at(300, 200);
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.wheel(0, -200);
  await page.waitForTimeout(400);
  check(await world() !== zoomBefore, "the wheel over the drawing box zooms the board");

  // 7. A tap is too short; "another example" steps through the card's examples.
  const tap = at(300, 200);
  await page.mouse.click(tap.x, tap.y);
  await page.waitForTimeout(1000);
  check((await read(en)).message === "Draw a longer line and try again", `a tap asks for a longer line: "${(await read(en)).message}"`);
  await page.click(`${en} .fourier-drawing-another`);
  const example = await read(en);
  check(example.mode === "example" && example.caption === "Example: a star" && example.circles === 30, `"another example" after a drawing shows the example again (${example.caption})`);
  await page.click(`${en} .fourier-drawing-another`);
  check((await read(en)).caption === "Example: a heart", "and the next one is the heart");
  await page.click(`${en} .fourier-drawing-another`);
  check((await read(en)).caption === "Example: a house", "then the house");
  await page.click(`${en} .fourier-drawing-play`);
  await page.waitForTimeout(2500);
  await page.locator(`#fourier-en-US .board`).screenshot({ path: `${shots}/5-house.png` });
  await page.locator(`#fourier-zh-CN .board`).screenshot({ path: `${shots}/6-chinese.png` });

  check(errors.length === 0, `no page errors${errors.length ? `: ${errors.join(" | ")}` : ""}`);
} finally {
  await browser.close();
}

if (failures.length) {
  console.error(`\n${failures.length} check(s) failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(`\nfourier drawing browser checks passed; screenshots in ${shots}`);
