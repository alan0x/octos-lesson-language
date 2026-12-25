import test from "node:test";
import assert from "node:assert/strict";
import type { Command, Editor } from "js-draw";
import { ProvisionalStrokes } from "../src/provisional-stroke.js";

/** js-draw's history, as far as it matters here. */
function setup() {
  const paper = new Set<string>(), undone: Command[] = [], done: Command[] = [], editor = {} as Editor;
  const add = (name: string): Command => ({
    apply: () => { paper.add(name); }, unapply: () => { paper.delete(name); }, onDrop: () => {}, description: () => name,
  });
  const history = {
    push(command: Command) { command.apply(editor); done.push(command); undone.length = 0; },
    undo() { const command = done.pop(); if (command) { undone.push(command); return command.unapply(editor); } },
    redo() { const command = undone.pop(); if (command) { done.push(command); return command.apply(editor); } },
  };
  const strokes = new ProvisionalStrokes();
  return { add, history, strokes, shown: () => [...paper].sort().join(""), remove: (name: string) => paper.delete(name),
    undo: () => strokes.step(history, "undo"), redo: () => strokes.step(history, "redo") };
}

test("a provisional stroke that stays is undone and redone like any other", () => {
  const { add, history, strokes, shown, undo, redo } = setup();
  history.push(add("a"));
  history.push(strokes.command(add("b")));
  undo();
  assert.equal(shown(), "a");
  redo();
  assert.equal(shown(), "ab");
});

test("a stroke taken back never returns, and undo and redo go on to the stroke beside it", () => {
  const { add, history, strokes, shown, remove, undo, redo } = setup();
  const rejected = strokes.command(add("x"));
  history.push(add("a"));
  history.push(rejected);
  rejected.revoke();
  remove("x");
  history.push(add("b"));
  const seen = [undo, undo, undo, redo, redo, redo].map((step) => { step(); return shown(); });
  assert.deepEqual(seen, ["a", "", "", "a", "ab", "ab"]);
});

test("a stroke that was undone before it was taken back is not redone", () => {
  const { add, history, strokes, shown, undo, redo } = setup();
  const rejected = strokes.command(add("x"));
  history.push(add("a"));
  history.push(rejected);
  undo();
  rejected.revoke();
  redo();
  assert.equal(shown(), "a");
  undo();
  assert.equal(shown(), "");
});
