import test from "node:test";
import assert from "node:assert/strict";
import { setWidgetStageInput } from "../src/sandbox-widget-view.js";

test("a ready stage releases both input exclusions and keyboard focus for ink, then resumes immediately", () => {
  let blurred = 0, changes = 0;
  const frame = { tabIndex: -1, blur: () => blurred++ } as unknown as HTMLIFrameElement;
  const stage = Object.assign(new EventTarget(), { dataset: {}, ownerDocument: { activeElement: frame } }) as unknown as HTMLElement;
  stage.addEventListener("oll-ink-exclusions-changed", () => changes++);
  const cover = { hidden: false } as HTMLElement;
  for (const direct of [true, false, true]) {
    setWidgetStageInput(stage, cover, frame, direct);
    setWidgetStageInput(stage, cover, frame, direct);
    assert.equal(cover.hidden, direct);
    assert.equal(frame.tabIndex, direct ? 0 : -1);
    assert.deepEqual(stage.dataset, direct ? { ollBoardInput: "ignore", ollInkInput: "ignore" } : {});
  }
  assert.equal(blurred, 1);
  assert.equal(changes, 3);
});
