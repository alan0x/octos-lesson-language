// Browser checks for the teaching instruments (decision 0049), worked with by hand on their preview page: the runtime's
// own session, board, controls and practice, at a desktop size and at the TV page's 960×540 CSS pixels (DPR 2).
// - a card's elements stay when its values change (its pieces move, a button keeps the focus);
// - columns filled by a mouse drag, a finger, the grip and its arrow keys, and the buttons: one learner change each,
//   practice judged where a drag ends; nothing answers while the answer is held back;
// - strips cut with their steppers, shaded by a tap, pushed together; keys on the buttons;
// - the lesson's own changes play, replay and step back; reduced motion plays no filling;
// - no two texts on top of each other, nothing outside the card, words big enough to read on the TV.
// Screenshots: dist/teaching-instruments-check/ (OLL_TEACHING_INSTRUMENTS_SCREENSHOTS names another folder).
import { chromium } from "playwright-core";
import { existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { previewServer } from "./teaching-instruments-preview.mjs";

const server = await previewServer();
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const base = `http://127.0.0.1:${server.address().port}/`;
const shots = process.env.OLL_TEACHING_INSTRUMENTS_SCREENSHOTS ?? fileURLToPath(new URL("../dist/teaching-instruments-check", import.meta.url));
mkdirSync(shots, { recursive: true });
const executablePath = process.env.OLL_CHROME_PATH ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((path) => existsSync(path));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const failures = [];
const check = (condition, message) => { if (!condition) failures.push(message); };
const same = (actual, expected, message) => check(JSON.stringify(actual) === JSON.stringify(expected), `${message}: ${JSON.stringify(actual)}, not ${JSON.stringify(expected)}`);

async function scene(name, { lesson, lang = "zh-CN", tv = false, touch = false, reducedMotion = "no-preference", to = "end" }, work) {
  const context = await browser.newContext({ viewport: tv ? { width: 1520, height: 580 } : { width: 1500, height: 860 }, deviceScaleFactor: tv ? 2 : 1, hasTouch: touch, reducedMotion });
  const page = await context.newPage();
  page.on("pageerror", (error) => failures.push(`${name}: page error: ${error.message}`));
  await page.goto(`${base}?lesson=${lesson}&lang=${lang}&screen=${tv ? "tv" : "desktop"}`);
  await page.waitForFunction(() => window.preview?.session);
  // A box on screen to a tenth of a pixel: the camera's glide settles below that.
  await page.evaluate(() => { window.whole = (each) => { const box = each.getBoundingClientRect(); return [box.x, box.y, box.width, box.height].map((value) => Math.round(value * 10) / 10).join(" "); }; });
  const at = (where) => page.evaluate((to) => {
    if (to === "end") { const { session } = preview; while (session.projection.status !== "completed" && session.advance()); preview.draw(); } else preview.go(to);
  }, where);
  await at(to);
  await page.waitForTimeout(700);
  const kit = {
    page, at,
    args: () => page.evaluate(() => Object.values(preview.session.projection.board.nodes).find((node) => node.kind === "component").content.args),
    changes: () => page.evaluate(() => preview.session.studentOperations.length),
    tasks: () => page.evaluate(() => preview.session.studentTasks.map((task) => task.status)),
    centre: async (selector) => { const box = await page.locator(selector).first().boundingBox(); return [box.x + box.width / 2, box.y + box.height / 2]; },
    column: async (index) => { const box = await page.locator(".fraction-grid .fraction-cell").nth(index * 10 + 4).boundingBox(); return [box.x + box.width / 2, box.y + box.height / 2]; },
    press: async (selector) => { const [x, y] = await kit.centre(selector); await page.mouse.click(x, y); },
    shot: async (label) => { await page.locator("#frame").screenshot({ path: `${shots}/${label}.png` }); },
    tidy: async (label) => {
      const read = await page.evaluate(() => {
        const svg = document.querySelector("#board svg.counters"), own = svg.getBoundingClientRect(), shown = (each) => { const b = each.getBoundingClientRect(); return b.width || b.height ? b : undefined; };
        const texts = [...svg.querySelectorAll("text")].filter((each) => each.textContent && shown(each)).map((each) => ({ said: each.textContent, box: shown(each), size: parseFloat(getComputedStyle(each).fontSize) * own.width / svg.viewBox.baseVal.width }));
        const over = [];
        texts.forEach((a, i) => texts.slice(i + 1).forEach((b) => { if (Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left) > 1 && Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top) > 1) over.push(`${a.said} / ${b.said}`); }));
        const outside = [...svg.querySelectorAll("text, rect, line, path")].filter((each) => { const b = shown(each); return b && !each.classList.contains("instrument-press") && (b.left < own.left - 1 || b.right > own.right + 1 || b.top < own.top - 1 || b.bottom > own.bottom + 1); }).map((each) => each.getAttribute("class") + each.textContent);
        // A button's words stay on its face.
        const cramped = [...svg.querySelectorAll(".instrument-button")].filter((each) => shown(each)).filter((each) => { const face = each.querySelector(".instrument-face").getBoundingClientRect(), said = each.querySelector("text")?.getBoundingClientRect(); return said && (said.right > face.right - 3 || said.left < face.left + 3); }).map((each) => each.textContent);
        return { over, outside, cramped, smallest: Math.min(...texts.map((each) => each.size)) };
      });
      same([read.over, read.outside, read.cramped], [[], [], []], `${name} ${label}: texts apart, all of it inside`);
      if (tv) check(read.smallest >= 11, `${name} ${label}: the smallest words are ${read.smallest.toFixed(1)} CSS px on the TV`);
    },
  };
  try { await work(kit); } catch (error) { failures.push(`${name}: ${error.message.split("\n")[0]}`); }
  await context.close();
}

const area = async (kit, tv, lang) => {
  const { page, args, changes, tasks, centre, column, press } = kit, tag = `${tv ? "tv" : "desktop"}-${lang.slice(0, 2)}`;
  same((await args()).shaded, 100, `${tag} area: practice opens on the lesson's last value`);
  await kit.shot(`area-full-${tag}`); await kit.tidy("full");
  await page.evaluate(() => { window.kept = document.querySelector("#board svg.counters"); window.box = window.whole(document.querySelector("#board .board-node")); });
  // A drag from the first column past the target to the seventh and back is one change: 3 columns, a wrong try.
  const [x0, y] = await column(0);
  await page.mouse.move(x0, y); await page.mouse.down();
  for (const index of [2, 3, 6, 4, 2]) { const [x] = await column(index); await page.mouse.move(x, y, { steps: 3 }); if (index === 6) { await kit.shot(`area-dragging-${tag}`); same((await args()).shaded, 70, `${tag} drag: the squares follow`); } }
  same(await changes(), 0, `${tag} drag: nothing is logged before it ends`);
  await page.mouse.up();
  same([(await args()).shaded, await changes(), await tasks()], [30, 1, ["in_progress", "not_started"]], `${tag} drag`);
  await press('[data-button="add"]');
  same([await changes(), (await tasks())[0]], [2, "succeeded"], `${tag} one column more is the target`);
  // The second task: the whole square. The filling plays column by column; the card already holds 100.
  await press('[data-button="clear"]');
  same((await args()).shaded, 0, `${tag} cleared`);
  await kit.shot(`area-empty-${tag}`); await kit.tidy("empty");
  await press('[data-button="all"]');
  await page.waitForTimeout(260);
  const midway = await page.locator("#board .fraction-shaded").count();
  check(midway >= 10 && midway < 100, `${tag} filling plays by columns: ${midway} squares after a moment`);
  await page.waitForTimeout(1200);
  same([await page.locator("#board .fraction-shaded").count(), await tasks()], [100, ["succeeded", "succeeded"]], `${tag} filled`);
  check(await page.evaluate(() => window.kept === document.querySelector("#board svg.counters")), `${tag}: the picture was updated in place all along`);
  same(await page.evaluate(() => window.whole(document.querySelector("#board .board-node"))), await page.evaluate(() => window.box), `${tag}: the card never moved or changed size`);
  // The grip by hand and by key; it keeps the focus.
  await page.locator(".hundred-grip").focus();
  await page.keyboard.press("ArrowLeft"); await page.keyboard.press("ArrowLeft"); await page.keyboard.press("ArrowRight");
  same((await args()).shaded, 90, `${tag} arrow keys`);
  await page.keyboard.press("Home"); same((await args()).shaded, 0, `${tag} Home`);
  await page.keyboard.press("End"); same((await args()).shaded, 100, `${tag} End`);
  check(await page.evaluate(() => document.activeElement?.classList.contains("hundred-grip")), `${tag}: the grip keeps the focus`);
  await page.waitForTimeout(250);
  const [gx, gy] = await centre(".hundred-grip-face"), [to] = await column(5);
  await page.mouse.move(gx, gy); await page.mouse.down(); await page.mouse.move(to + 6, gy, { steps: 6 }); await page.mouse.up();
  same((await args()).shaded, 60, `${tag} the grip dragged`);
  await page.locator('[data-button="add"]').focus(); await page.keyboard.press("Enter"); await page.keyboard.press("Enter");
  same((await args()).shaded, 80, `${tag} Enter on a button, twice`);
  // Its answer held back: no button, no grip, and a press on the squares does nothing.
  await kit.at(3); await page.waitForTimeout(400);
  await kit.shot(`area-hidden-${tag}`); await kit.tidy("hidden");
  same(await page.locator("#board .instrument-button:visible, #board .hundred-grip:visible").count(), 0, `${tag} hidden: nothing to press`);
  const before = await changes(); await page.mouse.click(x0, y);
  same([await changes(), (await args()).shaded], [before, 70], `${tag} hidden: a press changes nothing`);
};
const compare = async (kit, tv, lang) => {
  const { page, args, changes, tasks, press } = kit, tag = `${tv ? "tv" : "desktop"}-${lang.slice(0, 2)}`;
  await kit.tidy("apart");
  await page.evaluate(() => { window.kept = document.querySelector("#board svg.counters"); window.box = window.whole(document.querySelector("#board .board-node")); });
  await press('[data-button="align"]'); await page.waitForTimeout(500);
  same([(await args()).aligned, await page.locator(".strip-end").count()], [true, 2], `${tag} together`);
  await kit.shot(`strips-together-${tag}`); await kit.tidy("together");
  // The practice asks for 3 parts: from 6, three presses, each its own change.
  for (let press_ = 0; press_ < 3; press_ += 1) await press('[data-strip="1"] [data-button="fewer"]');
  same([(await args()).strips[1].denominator, (await tasks())[0]], [3, "succeeded"], `${tag} the steppers`);
  await page.waitForTimeout(400);
  same(await page.locator('[data-strip="1"] .fraction-part').count(), 3, `${tag} three parts drawn`);
  await press('[data-oll-tap="part:102"]');
  same((await args()).strips[1].numerator, 3, `${tag} a part tapped is shaded up to`);
  const fewer = page.locator('[data-strip="1"] [data-button="fewer"]');
  same(await fewer.getAttribute("aria-disabled"), "true", `${tag} cannot cut below 3 shaded parts`);
  await press('[data-oll-tap="part:102"]');
  same((await args()).strips[1].numerator, 2, `${tag} and taken back`);
  same(await fewer.getAttribute("aria-disabled"), "false", `${tag} can cut back to 2 parts`);
  await page.locator('[data-strip="0"] [data-button="more"]').focus(); await page.keyboard.press("Space");
  same((await args()).strips[0].denominator, 3, `${tag} Space on a stepper`);
  await page.waitForTimeout(400); await kit.shot(`strips-changed-${tag}`); await kit.tidy("changed");
  check(await page.evaluate(() => window.kept === document.querySelector("#board svg.counters")), `${tag} strips: the picture was updated in place all along`);
  same(await page.evaluate(() => window.whole(document.querySelector("#board .board-node"))), await page.evaluate(() => window.box), `${tag} strips: the card never moved or changed size`);
  await kit.at(0); await page.waitForTimeout(400);
  await kit.shot(`strips-hidden-${tag}`); await kit.tidy("hidden");
  const before = await changes(); await press('[data-strip="1"] .fraction-part');
  same([await page.locator("#board .instrument-button:visible").count(), await changes()], [0, before], `${tag} strips hidden: nothing to press`);
};

try {
  const jobs = [
    ...[[false, "zh-CN"], [true, "zh-CN"], [true, "en-US"], [false, "en-US"]].flatMap(([tv, lang]) => [
      () => scene(`area ${tv ? "tv" : "desktop"} ${lang}`, { lesson: "area", lang, tv }, (kit) => area(kit, tv, lang)),
      () => scene(`compare ${tv ? "tv" : "desktop"} ${lang}`, { lesson: "compare", lang, tv }, (kit) => compare(kit, tv, lang)),
    ]),
    // A finger across the squares; a second one does nothing to the card.
    () => scene("touch", { lesson: "area", tv: true, touch: true }, async ({ page, args, changes, column }) => {
      const touch = await page.context().newCDPSession(page), [x, y] = await column(1), [to] = await column(7);
      const send = (type, points) => touch.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([px, py], id) => ({ x: px, y: py, id })) });
      await send("touchStart", [[x, y]]); await send("touchMove", [[(x + to) / 2, y]]); await send("touchMove", [[to, y]]);
      await send("touchStart", [[to, y], [x, y]]); await send("touchEnd", [[to, y]]); await send("touchEnd", []);
      same([(await args()).shaded, await changes()], [80, 1], "touch: one change to 8 columns");
    }),
    () => scene("reduced motion", { lesson: "area", reducedMotion: "reduce" }, async ({ page, press }) => {
      await press('[data-button="clear"]'); await press('[data-button="all"]');
      same(await page.locator("#board .fraction-shaded").count(), 100, "reduced motion: filled at once");
      same(await page.locator("#board .fraction-cell").first().evaluate((each) => getComputedStyle(each).animationName), "none", "reduced motion: no animation");
    }),
    // A prediction with "More controls" already open (review of 2026-12-28): the section stays open, and gives nothing away.
    ...[["area", 2, 3, 4, "shaded", "?", [["shaded", 70]]], ["compare", undefined, 0, 2, "reveal", undefined, [["reveal", false]]]].flatMap(([lesson, before, asks, shows, path, reads, held]) => [["zh-CN", false], ["en-US", true]].map(([lang, tv]) => () =>
      scene(`prediction ${lesson} ${lang}`, { lesson, lang, tv, to: before ?? shows }, async (kit) => {
        const { page, args, changes } = kit, control = `#controls [data-key$="|${path}"]`, tag = `prediction-${lesson}-${lang.slice(0, 2)}`;
        const all = () => page.evaluate(() => [...document.querySelectorAll("#controls .oll-component-control")].filter((each) => !each.hidden).map((each) => each.querySelector("input, select").disabled));
        const panel = () => page.evaluate(() => [document.querySelector("#controls details").open, document.querySelector("#controls").offsetHeight]);
        await page.locator("#controls summary").click();
        const opened = await panel();
        check(opened[0] && !(await all()).includes(true), `${tag}: every control works before`);
        for (const round of ["entered", "stepped back", "replayed"]) {
          if (round === "replayed") {
            await page.locator("#again").click();
            await page.waitForFunction((held) => { const { args } = Object.values(preview.session.projection.board?.nodes ?? {}).find((node) => node.kind === "component")?.content ?? { args: {} }; return args.reveal === false && held.every(([name, value]) => args[name] === value) && !preview.session.activePhaseTransition; }, held, { timeout: 30000 });
            await page.evaluate(() => preview.session.pause());
            // A replay clears the board, so the card and its controls are new: opened while the lesson asks, this time.
            await page.locator("#controls summary").click();
          } else await kit.at(asks);
          await page.waitForTimeout(150);
          same(await panel(), opened, `${tag} ${round}: the section open, the panel its size`);
          check((await all()).every(Boolean), `${tag} ${round}: every control greyed: ${await all()}`);
          if (reads) {
            const slider = await page.locator(control).evaluate((each) => [each.querySelector("output").textContent, each.querySelector("input").value, each.querySelector("input").getAttribute("aria-valuetext"), each.classList.contains("masked")]);
            same(slider, [reads, "0", reads, true], `${tag} ${round}: the slider`);
            check(!/70/.test(await page.locator("#controls").innerText()), `${tag} ${round}: the answer is nowhere in the controls`);
          }
          const logged = await changes(), card = JSON.stringify(await args());
          for (const each of await page.locator("#controls input").all()) if (await each.isVisible()) { const box = await each.boundingBox(); await page.mouse.click(box.x + box.width * .4, box.y + box.height / 2); }
          same([await changes(), JSON.stringify(await args())], [logged, card], `${tag} ${round}: pressing the controls changes nothing`);
          if (round === "entered") await page.screenshot({ path: `${shots}/${tag}.png` });
          await kit.at(shows); await page.waitForTimeout(150);
          check(!(await all()).includes(true), `${tag} ${round}, then shown: every control works again`);
        }
        const logged = await changes();
        await page.locator(`${control} input`).focus(); await page.keyboard.press(path === "shaded" ? "ArrowRight" : "Space");
        const value = (await args())[path];
        same([value, await changes()], [path === "shaded" ? 71 : false, logged + 1], `${tag}: worked again after the answer`);
        await page.waitForTimeout(100);
        check((await page.locator("#log").textContent()).endsWith(`: ${path} = ${value}`), `${tag}: the preview's log names the change: ${await page.locator("#log").textContent()}`);
      }))),
    // The lesson itself: played through, stepped back, and played again.
    () => scene("replay", { lesson: "equal", to: 0 }, async (kit) => {
      const { page, args } = kit;
      for (const [index, expected] of [[1, [true, undefined]], [2, [true, true]], [1, [true, undefined]], [0, [undefined, undefined]]]) {
        await kit.at(index); await page.waitForTimeout(100);
        const now = await args();
        same([now.aligned || undefined, now.common_unit || undefined], expected, `replay: beat ${index + 1}`);
      }
      await page.locator("#again").click(); await page.waitForTimeout(600);
      check(await page.evaluate(() => preview.session.isPlaying), "replay: it plays");
      await page.waitForFunction(() => preview.session.projection.status === "completed", null, { timeout: 40000 });
      same([(await args()).aligned, (await args()).common_unit], [true, true], "replay: ends where the lesson ends");
      await kit.shot("strips-equal-common"); await kit.tidy("common unit");
    }),
    ...["meter", "decimals", "past", "wall", "case-three", "case-half-half", "case-common", "case-fifth-third"].flatMap((lesson) => [
      () => scene(lesson, { lesson, tv: true, lang: "en-US" }, async (kit) => { await kit.shot(`${lesson}-tv-en`); await kit.tidy("end"); }),
      () => scene(lesson, { lesson }, async (kit) => { await kit.shot(`${lesson}-desktop-zh`); await kit.tidy("end"); }),
    ]),
  ];
  // Four pages at a time: quick, and light enough that a slow machine's timings still hold.
  await Promise.all(Array.from({ length: 4 }, async () => { for (let job = jobs.shift(); job; job = jobs.shift()) await job(); }));
} finally {
  await browser.close();
  server.close();
}
if (failures.length) { console.error(`${failures.length} failures:\n${failures.join("\n")}`); process.exit(1); }
console.log(`teaching instruments browser check passed (screenshots: ${shots})`);
