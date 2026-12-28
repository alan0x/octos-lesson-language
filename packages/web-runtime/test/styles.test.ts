import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

test("Scene3D controls and fallback occupy separate layout rows", () => {
  const styles = readFileSync(
    resolve("packages/web-runtime/styles.css"),
    "utf8",
  );

  assert.match(
    styles,
    /grid-template-areas:\s*"visual"\s*"controls"\s*"fallback"/,
  );
  assert.match(styles, /\.scene3d-controls\s*\{[^}]*grid-area:\s*controls/);
  assert.doesNotMatch(
    styles,
    /\.scene3d-controls\s*\{[^}]*(?:position:\s*absolute|bottom:)/,
  );
  assert.match(styles, /\.scene3d-fallback\s*\{[^}]*grid-area:\s*fallback/);
});

test("the enlarged plot stays centered in the viewport", () => {
  const styles = readFileSync(
    resolve("packages/web-runtime/styles.css"),
    "utf8",
  );

  const dialogRule = /\.oll-plot-dialog,\s*\.oll-coordinate-dialog\s*\{[^}]*\}/;
  const match = styles.match(dialogRule)?.[0] ?? "";
  assert.match(match, /position:\s*fixed/);
  assert.match(match, /inset:\s*50% auto auto 50%/);
  assert.match(match, /transform:\s*translate\(-50%,-50%\)/);
  assert.match(match, /overflow:\s*auto/);
});

test("a latent 3D face shows only when emphasized and is pointable only from the front; a 3D card fits its title", () => {
  const styles = readFileSync(resolve("packages/web-runtime/styles.css"), "utf8");
  assert.match(styles, /\.scene3d-highlight-latent:not\(\[class\*="emphasis-"\]\)\s*\{[^}]*fill-opacity:\s*0/);
  assert.match(styles, /\.scene3d-highlight-latent\[data-facing="back"\]\s*\{[^}]*pointer-events:\s*none/);
  assert.match(styles, /\.scene3d-highlight\.scene3d-highlight-latent\[data-facing="front"\]\s*\{[^}]*pointer-events:\s*all/);
  assert.match(styles, /\.board-node\[data-kind="scene3d"\] > \.scene3d-runtime\s*\{[^}]*flex:\s*1 1 auto/);
  assert.match(styles, /\.scene3d-highlight-latent\[data-facing="back"\]:not\(\[class\*="emphasis-"\]\) \+ \.scene3d-highlight-label,/);
  assert.match(styles, /\.scene3d-tracked-highlight\[data-facing="back"\] \+ \.scene3d-highlight-label\s*\{[^}]*display:\s*none/);
  assert.match(styles, /\.scene3d-tracked-highlight\[data-facing="back"\]\[class\*="emphasis-"\]\s*\{[^}]*fill-opacity:\s*0/);
  assert.match(styles, /\.scene3d-face-hidden\s*\{[^}]*stroke-dasharray/);
});

test("a card's layout box includes its padding and border", () => {
  const styles = readFileSync(resolve("packages/web-runtime/styles.css"), "utf8");
  // The layout gives each card its full size; with content-box sizing the
  // padding and border were added on top (38px wider, 34px taller than laid
  // out), so cards crossed group frames and narrowed the gaps between them.
  assert.match(styles, /\.board-node\s*\{[^}]*box-sizing:\s*border-box/);
});

test("a hidden variable control is not drawn, though its row is a grid (review of #101)", () => {
  const styles = readFileSync(resolve("packages/web-runtime/styles.css"), "utf8");
  assert.match(styles, /\.oll-variable-control\[hidden\]\s*\{[^}]*display:\s*none/);
});

test("the board sets its own dark text colour, since its background is always light", () => {
  const styles = readFileSync(resolve("packages/web-runtime/styles.css"), "utf8");
  // Without it, cards inherited the host page's text colour, which is pale in a
  // dark app theme, so note and card titles were barely readable on the board.
  assert.match(styles, /\.oll-board-runtime\s*\{[^}]*[;{ ]color:\s*#2c2520[^}]*background-color:\s*#f8f5ed/);
});

test("the plot's description opens over the card, so the card keeps its height and nothing below it moves (owner, 2026-12-06)", () => {
  const styles = readFileSync(resolve("packages/web-runtime/styles.css"), "utf8");
  // The declarations of the rule that starts a line with exactly this selector.
  const rule = (selector: string) => {
    const start = styles.indexOf(`\n${selector} {`);
    return start < 0 ? "" : styles.slice(start, styles.indexOf("}", start));
  };
  assert.match(rule(".plot-details"), /position:\s*relative/);
  const hint = rule(".plot-details .plot-control-hint");
  // Out of the flow, above its summary, as wide as the card's content, on top, a long one scrolling.
  assert.match(hint, /position:\s*absolute/);
  assert.match(hint, /bottom:\s*calc\(100% \+ 2px\)/);
  assert.match(hint, /left:\s*0;\s*right:\s*0/);
  assert.match(hint, /z-index:\s*2/);
  assert.match(hint, /max-height:\s*160px/);
  assert.match(hint, /overflow-y:\s*auto/);
  assert.match(hint, /background:\s*#fffdf7/);
  // Opened and closed by its summary only: nothing about it on hover.
  assert.doesNotMatch(styles, /\.plot-details[^{]*:hover/);
});

test("a number line keeps a row for its zoom buttons only when it can zoom (owner, 2026-12-06)", () => {
  const styles = readFileSync(resolve("packages/web-runtime/styles.css"), "utf8");
  assert.match(styles, /\.number-line-view\.number-line-zoomable:first-child\s*\{\s*padding-top:\s*44px;\s*\}/);
  assert.match(styles, /\.board-node:has\(> \.number-line-view\.number-line-zoomable\) > \.node-title\s*\{\s*padding-right:\s*160px;\s*\}/);
  assert.doesNotMatch(styles, /\.number-line-view:first-child\s*\{/);
  assert.doesNotMatch(styles, /:has\(> \.number-line-view\) > \.node-title/);
});

const styles = readFileSync(resolve("packages/web-runtime/styles.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const stageRules = [...styles.matchAll(/([^{}]*presentation-stage[^{}]*)\{([^}]*)\}/g)].map(([, selector, body]) => ({
  selectors: selector.trim().split(/,\s*(?=:where\()/),
  declarations: body.split(";").map((part) => part.trim()).filter(Boolean).map((part) => part.split(/:\s*/)),
}));
const stageCard = ":where(:scope.presentation-stage) .board-node";
const unmarked = ':not([class*="emphasis-"])';
const litCard = stageCard + ".spot-lit:not(.kind-note)" + unmarked;
const note = stageCard + ".kind-note" + unmarked;
const litNote = stageCard + ".kind-note.spot-lit" + unmarked;

test("the stage presentation changes only paint, so every card keeps its box (North Star M1a)", () => {
  assert.ok(stageRules.length >= 8, `found ${stageRules.length} stage rules`);
  // Paint only: no border width or style, padding, margin, size, font, display or position.
  // B1: the takeaway's double underline is a background image (paint), placed in the card's own padding.
  const paint = new Set(["border-color", "border-radius", "background", "background-color", "background-image", "background-size", "background-position", "background-repeat", "box-shadow", "transition", "content", "opacity", "transform", "color", "animation"]);
  const barOnly = new Set(["position", "left", "right", "top", "bottom", "width", "pointer-events"]);
  for (const { selectors, declarations } of stageRules) {
    const onlyBars = selectors.every((selector) => selector.endsWith("::before"));
    for (const [property, value] of declarations) {
      if (onlyBars && barOnly.has(property)) continue;
      if (property === "overflow" && selectors.length === 1 && selectors[0] === litCard && value === "visible") continue;
      if (property === "box-shadow") assert.equal(value, "none");
      assert.ok(paint.has(property), `${selectors.join(", ")} sets ${property}`);
    }
  }
  // A mark keeps its outline: the frame rules are as weak as the base card rule.
  assert.match(styles, /:where\(:scope\.presentation-stage\) \.board-node \{/);
});

test("stage cards use a straight outside spotlight bar and notes recolor their one inside bar", () => {
  const rule = (selector: string) => Object.fromEntries(stageRules
    .filter(({ selectors }) => selectors.includes(selector))
    .flatMap(({ declarations }) => declarations));

  assert.equal(rule(litCard).overflow, "visible");
  assert.equal(rule(note)["background-color"], "rgba(252, 245, 224, 0.5)");
  assert.equal(rule(litNote)["background-color"], "rgba(254, 248, 228, 0.88)");
  assert.equal(rule(litNote).background, undefined, "a shorthand would erase the takeaway underline");
  for (const card of [litCard, note, litNote]) assert.equal(rule(card)["box-shadow"], "none");

  for (const [card, left, inset, color] of [[litCard, "-8px", "12px", "#168398"], [note, "0", "10px", "#dfb952"]]) {
    const bar = rule(card + "::before");
    assert.equal(bar.content, '""');
    assert.equal(bar.position, "absolute");
    assert.equal(bar["pointer-events"], "none");
    assert.equal(bar.width, "3px");
    assert.equal(bar["border-radius"], "999px");
    assert.equal(bar.left, left);
    assert.equal(bar.top, inset);
    assert.equal(bar.bottom, inset);
    assert.equal(bar.background, color);
  }
  assert.deepEqual(rule(litNote + "::before"), { width: "3.5px", background: "#168398" });
});
