/**
 * What the two teaching instruments (decision 0049: the hundred grid and the fraction strips) draw alike: raised pieces,
 * buttons on the card, and a picture kept in place while its values change, so pieces move instead of blinking, and a
 * button keeps the keyboard's focus. Buttons are taps on the picture (decision 0035 §5): `data-oll-tap` names the piece.
 */
import { element, textAt, words, type CountersViewContext, type Text } from "./counters-svg.js";
import type { PlanButton } from "./fraction-plan.js";

let drawn = 0;

/** The raised colours of a card's pieces, `height` tall, as gradients of its own: a light top edge, the colour, a darker foot. */
export function raisedColours(svg: SVGSVGElement, names: readonly string[], height: number): (name: string) => string {
  const edge = Math.min(0.07, 4 / height), foot = 1 - Math.min(0.1, 6 / height);
  const own = `oll-raised-${(drawn += 1)}`;
  const defs = element("defs", {});
  for (const name of names) {
    const gradient = element("linearGradient", { id: `${own}-${name}`, x1: 0, y1: 0, x2: 0, y2: 1 }, `raised raised-${name}`);
    for (const [offset, part] of [[0, "edge"], [edge, "edge"], [edge, "top"], [foot, "face"], [foot, "foot"], [1, "foot"]] as const) {
      gradient.append(element("stop", { offset: String(offset) }, `raised-${part}`));
    }
    defs.append(gradient);
  }
  svg.append(defs);
  return (name) => `url(#${own}-${name})`;
}

/** 24-unit line icons, drawn beside a button's words or alone. */
const ICONS = {
  clear: "M4 10A8.5 8.5 0 1 1 6 18M4 4V10H10",
  add: "M5 12H19M12 5V19",
  fewer: "M5 12H19",
  all: "M7 5L19 12 7 19Z",
  together: "M4 4H20V11H4ZM4 13H20V20H4Z",
  apart: "M4 3H20V9H4ZM4 15H20V21H4Z",
  grip: "M3 12H21M8 7L3 12 8 17M16 7L21 12 16 17",
} as const;
export type InstrumentIcon = keyof typeof ICONS;

export function icon(parent: Element, name: InstrumentIcon, x: number, y: number, size: number): SVGPathElement {
  const path = element("path", { d: ICONS[name], transform: `translate(${x - size / 2} ${y - size / 2}) scale(${size / 24})` }, `instrument-icon instrument-icon-${name}`);
  parent.append(path);
  return path;
}

export interface InstrumentButton {
  /** What its tap is: `add:0`. */
  tap: string;
  icon: InstrumentIcon;
  /** Its words on the button; without them, `name` is what a screen reader hears. */
  say?: (text: Text) => string;
  name: (text: Text) => string;
  enabled: boolean;
  /** `main`: the action the card puts first; `quiet`: a small round step beside a strip. */
  look?: "main" | "quiet";
  tone?: number;
  pressed?: boolean;
}

/** Draws a button, or brings one drawn before to this state: the element stays, so focus stays on it. */
export function button(parent: Element, key: string, box: PlanButton, state: InstrumentButton, context: CountersViewContext): void {
  let group = [...parent.children].find((child) => (child as SVGElement).dataset.button === key) as SVGGElement | undefined;
  if (!group) {
    group = element("g", { "data-button": key, role: "button" });
    // A press a little outside a small button is still its own: at least 44 units each way.
    const grow = Math.max(0, (44 - box.height) / 2);
    group.append(element("rect", { x: box.x - grow, y: box.y - grow, width: box.width + 2 * grow, height: box.height + 2 * grow }, "instrument-press"));
    group.append(element("rect", { x: box.x, y: box.y, width: box.width, height: box.height, rx: Math.min(14, box.height / 2) }, "instrument-face"));
    group.append(element("g", {}, "instrument-words"));
    parent.append(group);
  }
  const live = context.live === true && state.enabled;
  group.setAttribute("class", `instrument-button${state.look ? ` instrument-${state.look}` : ""}${state.tone === undefined ? "" : ` tone-${state.tone}`}${state.enabled ? "" : " instrument-off"}${context.live ? "" : " instrument-waiting"}`);
  group.setAttribute("aria-disabled", String(!live));
  if (state.pressed !== undefined) group.setAttribute("aria-pressed", String(state.pressed));
  group.setAttribute("tabindex", state.enabled ? "0" : "-1");
  group.dataset.ollTap = state.tap;
  const inner = group.lastElementChild!;
  words(context, inner, (text) => {
    group!.setAttribute("aria-label", state.name(text));
    inner.replaceChildren();
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    if (!state.say) { icon(inner, state.icon, cx, cy, Math.min(22, box.height * 0.5)); return; }
    // The icon and the words, centred together; words too long for the button are written smaller, never cut.
    const said = state.say(text), wide = [...said].reduce((sum, character) => sum + (/[⺀-鿿]/u.test(character) ? 1 : /[ilj.,' ]/u.test(character) ? 0.3 : 0.64), 0);
    const size = Math.min(17, (box.width - 46) / Math.max(1, wide)), from = cx - (wide * size + 24) / 2;
    icon(inner, state.icon, from + 9, cy, 18);
    textAt(inner, from + 24, cy, size, "instrument-label", "start").textContent = said;
  });
}

export const reducedMotion = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
