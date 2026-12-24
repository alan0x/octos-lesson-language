import type { Command } from "js-draw";

/** Puts a stroke on the paper that may still turn out to be none. */
export interface ProvisionalCommand extends Command {
  /** From now on undo and redo pass it by. Taking the stroke off the paper is up to the caller. */
  revoke(): void;
}

interface UndoHistory {
  undo(): void | Promise<void>;
  redo(): void | Promise<void>;
}

/**
 * js-draw's history has no way to drop an entry. So the entry of a stroke that was taken back stays where it is and does
 * nothing, and undo and redo go straight on to the next one: the stroke is as if it had never been.
 */
export class ProvisionalStrokes {
  private passedBy = false;

  command(add: Command): ProvisionalCommand {
    let revoked = false;
    const unlessRevoked = (run: () => void | Promise<void>) => {
      if (!revoked) return run();
      this.passedBy = true;
    };
    return {
      apply: (editor) => unlessRevoked(() => add.apply(editor)),
      unapply: (editor) => unlessRevoked(() => add.unapply(editor)),
      onDrop: (editor) => add.onDrop(editor),
      description: (editor, localization) => add.description(editor, localization),
      revoke: () => { revoked = true; },
    };
  }

  /** One step the learner can see. */
  step(history: UndoHistory, direction: "undo" | "redo"): void | Promise<void> {
    let result: void | Promise<void>;
    do {
      this.passedBy = false;
      result = history[direction]();
    } while (this.passedBy);
    return result;
  }
}
