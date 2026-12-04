/**
 * Builds a `fourier_drawing` card (decision 0032) for Coach's recipe and Studio's tool alike. The card is sealed:
 * the caller chooses only where it goes. There is nothing to pass, so there is nothing a lesson can get wrong.
 */
import type { AuthoringAction, Placement } from "../../core/src/index.js";
import { FOURIER_DRAWING_KIND } from "./fourier-drawing.js";

export interface FourierDrawingInput {
  as: string;
  role: string;
  place: Placement | Record<string, unknown>;
}

export interface BuiltFourierDrawing {
  actions: AuthoringAction[];
  whole: string;
  /** Part name to OLL reference: only `whole` (the card has no addressable parts). */
  parts: Record<string, string>;
}

export function buildFourierDrawing(input: FourierDrawingInput): BuiltFourierDrawing {
  return {
    actions: [{ do: "write", as: input.as, kind: FOURIER_DRAWING_KIND, role: input.role, content: {}, place: input.place } as unknown as AuthoringAction],
    whole: input.as,
    parts: { whole: input.as },
  };
}
