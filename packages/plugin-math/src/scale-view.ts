/**
 * A measuring scale (decision 0041 §4, §11, §12) as SVG, drawn on a `counters` card from a component card's derived
 * picture and its plan: a jug with its level, a dial with its pointer, a thermometer with its column, a straight scale
 * with its pointer. Marks are numbered as the picture gives them; units and the line under the instrument are source
 * texts the runtime localizes (`localize`), so they follow the board's language (250毫升, 250 ml).
 */
import { element, round, textAt, words, type CountersViewContext, type Text } from "./counters-svg.js";
import { measureText, type ScalePicture, type ScaleUnit } from "./scale-reading-component.js";
import { along, dialAngle, numberWidth, onDial, scaleFraction, type ScalePlan } from "./scale-plan.js";

/** The scale's own words, as source texts the runtime localizes. */
export const SCALE_WORDS = {
  jug: "量杯",
  dial: "盘秤",
  thermometer: "温度计",
  straight: "直的刻度",
  reading: "读数 {amount}",
  change: "{before} → {after}：{change}",
  up: "多了 {amount}",
  down: "少了 {amount}",
} as const;

/**
 * A number with its unit (§12): Chinese 毫升, 升, 杯, 液量盎司, 克, 千克, 磅, 盎司, °C, °F, 牛; English ml, L, cups, fl oz,
 * g, kg, lb, oz, °C, °F, N. `{cups}` is the English word's number (cup, cups); the Chinese takes none.
 */
export const SCALE_UNIT_WORDS: Readonly<Record<ScaleUnit, string>> = {
  ml: "{n}毫升", L: "{n}升", cup: "{n}杯", "fl oz": "{n}液量盎司", g: "{n}克", kg: "{n}千克", lb: "{n}磅", oz: "{n}盎司",
  "°C": "{n}°C", "°F": "{n}°F", N: "{n}牛",
};

/** A number and its unit in the board's words; with no number, the unit's name alone (毫升, ml). */
export function unitWords(text: Text, unit: ScaleUnit, value?: number): string {
  return text(SCALE_UNIT_WORDS[unit], { n: value === undefined ? "" : measureText(value), cups: value !== undefined && Math.abs(value) === 1 ? "cup" : "cups" }).trim();
}

const MAJOR = 22, MINOR = 11;

/** A straight instrument's marks and numbers along one side; `numbered` says which are numbered. */
function linearMarks(svg: SVGSVGElement, picture: ScalePicture, line: { from: { x: number; y: number }; to: { x: number; y: number }; out: { x: number; y: number } }, marks: ReadonlyArray<{ at: number; text: string; numbered: boolean }>, second: boolean): void {
  // Marks grow into the body: against `out`.
  const into = { x: -line.out.x, y: -line.out.y };
  for (const mark of marks) {
    const point = along(line, scaleFraction(picture, mark.at));
    const length = mark.numbered ? (second ? MINOR + 4 : MAJOR) : (second ? MINOR - 3 : MINOR);
    svg.append(element("line", { x1: point.x, y1: point.y, x2: point.x + into.x * length, y2: point.y + into.y * length }, second ? "scale-mark scale-second-mark" : mark.numbered ? "scale-mark scale-mark-major" : "scale-mark"));
    if (!mark.numbered) continue;
    const gap = 9;
    const anchor = line.out.x < 0 ? "end" : line.out.x > 0 ? "start" : "middle";
    const offset = line.out.y !== 0 ? 11 : 0;
    textAt(svg, point.x + line.out.x * gap, point.y + line.out.y * (gap + offset), second ? 12 : 15, second ? "scale-number scale-second-number" : "scale-number", anchor).textContent = mark.text;
  }
}

/** The unit's name at the far end of a straight scale (the top of a jug or thermometer, the right of a bar). */
function unitName(svg: SVGSVGElement, line: { to: { x: number; y: number }; out: { x: number; y: number } }, unit: ScaleUnit, context: CountersViewContext, second: boolean, last = ""): void {
  const vertical = line.out.y === 0;
  // Across a bar: past the half of the last number that reaches beyond the end.
  const x = vertical ? line.to.x + line.out.x * 9 : line.to.x + Math.max(28, numberWidth(last, second ? 12 : 15) / 2 + 10);
  const y = vertical ? line.to.y - 30 : line.to.y + line.out.y * 20;
  const name = textAt(svg, x, y, second ? 12 : 15, second ? "scale-unit scale-second-number" : "scale-unit", vertical ? (line.out.x < 0 ? "end" : "start") : "start");
  words(context, name, (text) => { name.textContent = unitWords(text, unit); });
}

const primaryMarks = (picture: ScalePicture) => picture.marks.map((at) => ({ at, text: measureText(at), numbered: picture.labels.some((value) => Math.abs(value - at) < 1e-9) }));
const secondMarks = (picture: ScalePicture) => (picture.second?.marks ?? []).map((mark) => ({ at: mark.at, text: measureText(mark.value), numbered: mark.numbered }));

function drawLinear(svg: SVGSVGElement, picture: ScalePicture, plan: ScalePlan, context: CountersViewContext): void {
  const { body, axis } = plan;
  if (!body || !axis) return;
  const level = along(axis, scaleFraction(picture, picture.level));
  if (picture.instrument === "jug") {
    // The liquid from the bottom to the level, then the jug's outline over it.
    svg.append(element("rect", { x: body.x + 2, y: level.y, width: body.width - 4, height: Math.max(0, body.y + body.height - 2 - level.y) }, "scale-liquid"));
    svg.append(element("path", { d: `M${body.x} ${body.y}L${body.x} ${body.y + body.height}L${body.x + body.width} ${body.y + body.height}L${body.x + body.width} ${body.y}` }, "scale-body scale-jug"));
    svg.append(element("line", { x1: body.x, y1: level.y, x2: body.x + body.width, y2: level.y }, "scale-level"));
  } else if (picture.instrument === "thermometer" && plan.bulb) {
    const { bulb } = plan;
    svg.append(element("rect", { x: body.x, y: body.y, width: body.width, height: body.height + 6, rx: body.width / 2 }, "scale-body scale-tube"));
    svg.append(element("circle", { cx: bulb.x, cy: bulb.y, r: bulb.r }, "scale-body scale-bulb"));
    svg.append(element("circle", { cx: bulb.x, cy: bulb.y, r: bulb.r - 5 }, "scale-column"));
    svg.append(element("rect", { x: body.x + 6, y: level.y, width: body.width - 12, height: Math.max(0, bulb.y - level.y) }, "scale-column"));
  } else {
    svg.append(element("rect", { x: body.x, y: body.y, width: body.width, height: body.height, rx: 6 }, "scale-body"));
  }
  linearMarks(svg, picture, axis, primaryMarks(picture), false);
  const lastNumber = (marks: ReadonlyArray<{ at: number; text: string; numbered: boolean }>) => marks.filter((mark) => mark.numbered && Math.abs(mark.at - picture.to) < (picture.to - picture.from) * 0.08).map((mark) => mark.text).at(-1) ?? "";
  unitName(svg, axis, picture.unit, context, false, lastNumber(primaryMarks(picture)));
  if (picture.second) {
    linearMarks(svg, picture, axis.second, secondMarks(picture), true);
    unitName(svg, axis.second, picture.second.unit, context, true, lastNumber(secondMarks(picture)));
  }
  // A change's first reading: a dashed level (or pointer) where it was.
  if (picture.before !== undefined) {
    const before = along(axis, scaleFraction(picture, picture.before));
    if (picture.instrument === "straight") svg.append(element("line", { x1: before.x, y1: body.y - 8, x2: before.x, y2: body.y + body.height + 8 }, "scale-pointer scale-before"));
    else svg.append(element("line", { x1: body.x - 6, y1: before.y, x2: body.x + body.width + 6, y2: before.y }, "scale-level scale-before"));
  }
  if (picture.instrument === "straight") {
    svg.append(element("line", { x1: level.x, y1: body.y - 8, x2: level.x, y2: body.y + body.height + 8 }, "scale-pointer"));
    // Its tip below the bar, where no second unit's numbers are.
    if (!picture.second) svg.append(element("path", { d: `M${round(level.x - 8)} ${round(body.y + body.height + 20)}L${round(level.x)} ${round(body.y + body.height + 8)}L${round(level.x + 8)} ${round(body.y + body.height + 20)}Z` }, "scale-pointer-tip"));
  }
}

/** The dial's face behind a number (its width from its characters, digits at about 0.6 em), so no pointer crosses it. */
function backing(svg: SVGSVGElement, at: { x: number; y: number }, text: string, size: number): void {
  const width = text.length * size * 0.62 + 6, height = size + 4;
  svg.append(element("rect", { x: round(at.x - width / 2), y: round(at.y - height / 2), width: round(width), height: round(height), rx: 3 }, "scale-backing"));
}

function drawDial(svg: SVGSVGElement, picture: ScalePicture, plan: ScalePlan, context: CountersViewContext): void {
  const { dial } = plan;
  if (!dial) return;
  svg.append(element("circle", { cx: dial.x, cy: dial.y, r: dial.r }, "scale-body scale-dial"));
  // The pointers first, the numbers over them on a halo of the dial's face: a pointer never hides a number.
  const pointer = (value: number, className: string) => {
    const tip = onDial(dial, dialAngle(dial, scaleFraction(picture, value)), dial.r - 20);
    svg.append(element("line", { x1: dial.x, y1: dial.y, x2: tip.x, y2: tip.y }, className));
  };
  if (picture.before !== undefined) pointer(picture.before, "scale-pointer scale-before");
  pointer(picture.level, "scale-pointer");
  for (const mark of primaryMarks(picture)) {
    const angle = dialAngle(dial, scaleFraction(picture, mark.at));
    const outer = onDial(dial, angle, dial.r - 4), inner = onDial(dial, angle, dial.r - 4 - (mark.numbered ? MAJOR : MINOR));
    svg.append(element("line", { x1: inner.x, y1: inner.y, x2: outer.x, y2: outer.y }, mark.numbered ? "scale-mark scale-mark-major" : "scale-mark"));
    if (mark.numbered) {
      const at = onDial(dial, angle, dial.r - 42);
      backing(svg, at, mark.text, 15);
      textAt(svg, at.x, at.y, 15, "scale-number").textContent = mark.text;
    }
  }
  // The second unit inside, smaller, on its own marks.
  if (picture.second) {
    for (const mark of secondMarks(picture)) {
      const angle = dialAngle(dial, scaleFraction(picture, mark.at));
      const outer = onDial(dial, angle, dial.r - 62), inner = onDial(dial, angle, dial.r - 62 - (mark.numbered ? 9 : 5));
      svg.append(element("line", { x1: inner.x, y1: inner.y, x2: outer.x, y2: outer.y }, "scale-mark scale-second-mark"));
      if (mark.numbered) {
        const at = onDial(dial, angle, dial.r - 82);
        backing(svg, at, mark.text, 12);
        textAt(svg, at.x, at.y, 12, "scale-number scale-second-number").textContent = mark.text;
      }
    }
  }
  const unit = textAt(svg, dial.x, dial.y + dial.r * 0.42, 16, "scale-unit");
  words(context, unit, (text) => { unit.textContent = unitWords(text, picture.unit); });
  if (picture.second) {
    const other = picture.second.unit;
    const name = textAt(svg, dial.x, dial.y + dial.r * 0.42 + 20, 12, "scale-unit scale-second-number");
    words(context, name, (text) => { name.textContent = unitWords(text, other); });
  }
  svg.append(element("circle", { cx: dial.x, cy: dial.y, r: 8 }, "scale-hub"));
}

export function drawScale(svg: SVGSVGElement, picture: ScalePicture, plan: ScalePlan, context: CountersViewContext): void {
  if (picture.instrument === "dial") drawDial(svg, picture, plan, context);
  else drawLinear(svg, picture, plan, context);
  // The line under the instrument: the reading, or the change; ? while it is the hidden answer.
  const { readout } = picture;
  const line = textAt(svg, plan.width / 2, plan.readout.y + plan.readout.height / 2, 22, "scale-readout");
  words(context, line, (text: Text) => {
    if (readout.change) {
      const { before, after, difference } = readout.change;
      // Two readings the same: the change is written 0 (§8), with its unit.
      const change = readout.hidden ? "?" : Math.abs(difference) < 1e-9 ? unitWords(text, picture.unit, 0)
        : text(difference > 0 ? SCALE_WORDS.up : SCALE_WORDS.down, { amount: unitWords(text, picture.unit, Math.abs(difference)) });
      line.textContent = text(SCALE_WORDS.change, { before: unitWords(text, picture.unit, before), after: unitWords(text, picture.unit, after), change });
      return;
    }
    line.textContent = text(SCALE_WORDS.reading, { amount: readout.hidden ? "?" : unitWords(text, picture.unit, readout.reading ?? 0) });
  });
}
