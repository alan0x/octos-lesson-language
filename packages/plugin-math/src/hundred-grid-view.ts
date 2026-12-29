/**
 * The hundred grid as a teaching instrument (decision 0049): squares filled column by column, by hand or by the lesson,
 * with what is written following them. On an area card the sides' lengths, the count by columns and, once a whole is
 * filled, how the side and the area each grow; on any other card the fraction, decimal and percent.
 */
import { element, textAt, words, type CountersViewContext, type Text } from "./counters-svg.js";
import { fractionLineSize, hundredGridForms, hundredGridTerms, planHundredGrid, type HundredGridPlan } from "./fraction-plan.js";
import { drawTerms } from "./fraction-terms-view.js";
import { HUNDRED_GRID_SIDE, hundredGridAt, hundredGridColumns, type HundredGridPicture } from "./hundred-grid-component.js";
import { button, icon, raisedColours, reducedMotion } from "./instrument-view.js";

/** The hundred grid's own words, as source texts the runtime localizes. */
export const HUNDRED_GRID_WORDS = {
  side: "1 {whole} = {n} {cell}",
  length: "{n} {cell}",
  wholeSquare: "整个正方形：1 {unit}",
  smallSquare: "每个小格：1 {unit}",
  each: "每列格数",
  columns: "已铺列数",
  extra: "另外几格",
  squares: "已铺格数",
  relation: "{a} {whole} = {b} {cell}",
  sideTimes: "边长 {n} 倍",
  areaTimes: "面积 {n} 倍",
  add: "铺一列",
  all: "铺满",
  clear: "清空",
  filled: "{columns} 列，{squares} 格",
} as const;
const LENGTHS = { m: "米", dm: "分米", cm: "厘米" } as const;
const AREAS = { m: "平方米", dm: "平方分米", cm: "平方厘米" } as const;

interface GridState {
  picture: HundredGridPicture;
  plan: HundredGridPlan;
  /** The amount on screen: behind the picture's while a filling plays. */
  shown: number;
  timer?: ReturnType<typeof setTimeout>;
  cells: SVGRectElement[];
  grip: SVGGElement;
  numbers: SVGGElement;
  buttons: SVGGElement;
  raised: (name: string) => string;
}
const states = new WeakMap<SVGSVGElement, GridState>();
/** One column of a filling played by the card: slow enough to count along. */
const FILL_STEP_MS = 110;

const line = (parent: Element, x1: number, y1: number, x2: number, y2: number, className: string) => parent.append(element("line", { x1, y1, x2, y2 }, className));

/** A side as a ruler edge: ten small lengths along it, and its length in both units. */
function drawSides(svg: SVGSVGElement, plan: HundredGridPlan, area: NonNullable<HundredGridPicture["area"]>, context: CountersViewContext): void {
  const layer = element("g", {}, "hundred-sides");
  const values = (text: Text) => ({ n: HUNDRED_GRID_SIDE, whole: text(LENGTHS[area.whole]), cell: text(LENGTHS[area.cell]) });
  plan.grids.forEach(({ box }) => {
    const y = box.y - 14, step = box.width / HUNDRED_GRID_SIDE;
    line(layer, box.x, y, box.x + box.width, y, "hundred-side");
    for (let at = 0; at <= HUNDRED_GRID_SIDE; at += 1) line(layer, box.x + at * step, y - (at % HUNDRED_GRID_SIDE ? 3 : 7), box.x + at * step, y + (at % HUNDRED_GRID_SIDE ? 3 : 7), "hundred-side");
    const said = textAt(layer, box.x + box.width / 2, y - 22, 19, "hundred-length");
    words(context, said, (text) => { said.textContent = text(HUNDRED_GRID_WORDS.side, values(text)); });
  });
  const { box } = plan.grids[0]!, x = box.x - 14, step = box.height / HUNDRED_GRID_SIDE;
  line(layer, x, box.y, x, box.y + box.height, "hundred-side");
  for (let at = 0; at <= HUNDRED_GRID_SIDE; at += 1) line(layer, x - (at % HUNDRED_GRID_SIDE ? 3 : 7), box.y + at * step, x + (at % HUNDRED_GRID_SIDE ? 3 : 7), box.y + at * step, "hundred-side");
  const middle = box.y + box.height / 2;
  const said = textAt(layer, x - 24, middle, 19, "hundred-length");
  said.setAttribute("transform", `rotate(-90 ${x - 24} ${middle})`);
  words(context, said, (text) => { said.textContent = text(HUNDRED_GRID_WORDS.length, values(text)); });
  svg.append(layer);
}

/** What the squares are: the whole one, and one small one. */
function drawLegend(svg: SVGSVGElement, box: { x: number; y: number }, area: NonNullable<HundredGridPicture["area"]>, context: CountersViewContext): void {
  const layer = element("g", {}, "hundred-legend");
  layer.append(element("rect", { x: box.x + 1, y: box.y + 1, width: 24, height: 24, rx: 4 }, "hundred-legend-whole"));
  layer.append(element("rect", { x: box.x + 7, y: box.y + 38, width: 12, height: 12, rx: 2 }, "hundred-legend-cell"));
  ([["wholeSquare", area.whole, 13], ["smallSquare", area.cell, 44]] as const).forEach(([word, unit, y]) => {
    const said = textAt(layer, box.x + 38, box.y + y, 19, "hundred-legend-words", "start");
    words(context, said, (text) => { said.textContent = text(HUNDRED_GRID_WORDS[word], { unit: text(AREAS[unit]) }); });
  });
  svg.append(layer);
}

/** 10 × 3 + 5 = 35, each number under its name: squares in a column, columns filled, squares past them, all of them. */
function drawCount(layer: SVGGElement, picture: HundredGridPicture, box: { x: number; y: number }, context: CountersViewContext): void {
  const { each, full, extra } = hundredGridColumns(picture);
  // The last is the widest: three digits, and the line under it.
  const terms: Array<{ sign?: string; value: string; word: string; role: string }> = [
    { value: String(each), word: HUNDRED_GRID_WORDS.each, role: "each" },
    { sign: "×", value: String(full), word: HUNDRED_GRID_WORDS.columns, role: "columns" },
    ...(extra ? [{ sign: "+", value: String(extra), word: HUNDRED_GRID_WORDS.extra, role: "columns" }] : []),
    { sign: "=", value: picture.hidden ? "?" : String(picture.shaded), word: HUNDRED_GRID_WORDS.squares, role: "total" },
  ];
  const wide = extra ? 54 : 66, last = extra ? 74 : 92, gap = extra ? 22 : 34, size = extra ? 36 : 44;
  terms.forEach((term, index) => {
    const left = box.x + index * (wide + gap), cx = left + (term.role === "total" ? last : wide) / 2;
    if (term.sign) textAt(layer, left - gap / 2, box.y + 56, 26, "hundred-sign").textContent = term.sign;
    const name = textAt(layer, cx, box.y + 12, extra ? 15 : 17, `hundred-name hundred-${term.role}`);
    words(context, name, (text) => { name.textContent = text(term.word); });
    if (term.role === "total") layer.append(element("path", { d: `M${cx - 34} ${box.y + 87}Q${cx} ${box.y + 80} ${cx + 34} ${box.y + 84}` }, "hundred-underline"));
    textAt(layer, cx, box.y + 56, size, `hundred-number hundred-${term.role}`).textContent = term.value;
  });
}

/** A whole filled: what it is in small squares, and how the side and the area each compare with a small square's. */
function drawRelation(layer: SVGGElement, picture: HundredGridPicture, box: { x: number; y: number; height: number }, context: CountersViewContext): void {
  if (!picture.area || picture.hidden || picture.shaded === 0 || picture.shaded % picture.per_whole) return;
  const { whole, cell } = picture.area;
  const said = textAt(layer, box.x, box.y + 13, 21, "hundred-relation", "start");
  words(context, said, (text) => { said.textContent = text(HUNDRED_GRID_WORDS.relation, { a: picture.shaded / picture.per_whole, whole: text(AREAS[whole]), b: picture.shaded, cell: text(AREAS[cell]) }); });
  if (box.height < 60) return;
  const y = box.y + 48;
  // A line ten times as long, a square ten times as long and ten times as wide.
  line(layer, box.x + 2, y, box.x + 24, y, "hundred-scale-side");
  layer.append(element("rect", { x: box.x + 146, y: y - 11, width: 22, height: 22, rx: 3 }, "hundred-scale-area"));
  ([["sideTimes", HUNDRED_GRID_SIDE, 34, "side"], ["areaTimes", picture.per_whole, 178, "area"]] as const).forEach(([word, n, x, role]) => {
    const words_ = textAt(layer, box.x + x, y, 18, `hundred-scale hundred-scale-${role}-words`, "start");
    words(context, words_, (text) => { words_.textContent = text(HUNDRED_GRID_WORDS[word], { n }); });
  });
}

/** The written forms beside one square: each on its own line, the fraction largest. */
function drawForms(layer: SVGGElement, picture: HundredGridPicture, plan: HundredGridPlan): void {
  if (picture.grids > 1) {
    const terms = hundredGridTerms(picture);
    drawTerms(layer, terms, plan.text, { size: fractionLineSize(terms, plan.text.width, 28), align: "start" });
    return;
  }
  const forms = hundredGridForms(picture);
  const heights = forms.map((terms) => (terms.some((term) => typeof term === "object" && !("text" in term)) ? 92 : 56));
  let y = plan.text.y + (plan.text.height - heights.reduce((sum, height) => sum + height, 0)) / 2;
  forms.forEach((terms, at) => {
    const written = at ? ["=" as const, ...terms] : terms;
    drawTerms(layer, written, { x: plan.text.x, y, width: plan.text.width, height: heights[at]! }, { size: fractionLineSize(written, plan.text.width, 36), align: "start" });
    y += heights[at]!;
  });
}

/** Brings the squares, the grip, the numbers and the buttons to `state.shown`; new pieces drop in when `arrive`. */
function paint(state: GridState, context: CountersViewContext, arrive: boolean): void {
  const { plan } = state, picture = hundredGridAt(state.picture, state.shown);
  const { each, full, extra } = hundredGridColumns(picture), capacity = picture.grids * picture.per_whole;
  // The column being worked on: the one begun; on an area card also the last one filled, until a whole is full.
  const active = extra ? full : picture.area && picture.shaded % picture.per_whole ? full - 1 : -1;
  state.cells.forEach((cell, index) => {
    const on = index < picture.shaded, was = cell.classList.contains("fraction-shaded");
    const working = on && Math.floor(index / each) === active;
    const arriving = on && (was ? cell.classList.contains("hundred-arrive") : arrive);
    if (arriving && !was) cell.style.animationDelay = `${(index % each) * 12}ms`;
    cell.setAttribute("class", `fraction-cell${on ? ` fraction-shaded hundred-${working ? "active" : "done"}` : ""}${arriving ? " hundred-arrive" : ""}`);
    cell.style.fill = on ? state.raised(working ? "gold" : "teal") : "";
  });
  const columns = Math.ceil(picture.shaded / each), at = Math.min(picture.grids - 1, Math.max(0, Math.ceil(columns / HUNDRED_GRID_SIDE) - 1)), { box } = plan.grids[at]!;
  state.grip.style.transform = `translate(${box.x + ((columns - at * HUNDRED_GRID_SIDE) * box.width) / HUNDRED_GRID_SIDE}px, 0px)`;
  const works = context.tappable === true && !picture.hidden;
  state.grip.style.display = works ? "" : "none";
  state.grip.setAttribute("aria-valuenow", String(columns));
  words(context, state.grip, (text) => {
    state.grip.setAttribute("aria-label", text(HUNDRED_GRID_WORDS.columns));
    state.grip.setAttribute("aria-valuetext", text(HUNDRED_GRID_WORDS.filled, { columns: full, squares: picture.shaded }));
  });
  state.numbers.replaceChildren();
  if (picture.area) {
    drawCount(state.numbers, picture, plan.text, context);
    if (plan.relation) drawRelation(state.numbers, picture, plan.relation, context);
  } else drawForms(state.numbers, picture, plan);
  // Buttons follow what the card holds, not the step of a filling on screen.
  state.buttons.style.display = works ? "" : "none";
  if (!works) return;
  const held = state.picture.shaded, say = (word: string) => (text: Text) => text(word);
  button(state.buttons, "clear", plan.buttons.clear, { tap: "clear:0", icon: "clear", name: say(HUNDRED_GRID_WORDS.clear), enabled: held > 0 }, context);
  button(state.buttons, "add", plan.buttons.add, { tap: "add:0", icon: "add", say: say(HUNDRED_GRID_WORDS.add), name: say(HUNDRED_GRID_WORDS.add), enabled: held < capacity }, context);
  button(state.buttons, "all", plan.buttons.all, { tap: "all:0", icon: "all", say: say(HUNDRED_GRID_WORDS.all), name: say(HUNDRED_GRID_WORDS.all), enabled: held < capacity, look: "main" }, context);
}

export function drawHundredGrid(svg: SVGSVGElement, picture: HundredGridPicture, plan: HundredGridPlan, context: CountersViewContext): void {
  const raised = raisedColours(svg, ["teal", "gold"], plan.grids[0]!.pieces[0]!.height);
  if (picture.area) drawSides(svg, plan, picture.area, context);
  if (picture.area && plan.legend) drawLegend(svg, plan.legend, picture.area, context);
  const cells: SVGRectElement[] = [];
  const squares = element("g", { "data-oll-drag": "columns" }, "hundred-squares");
  plan.grids.forEach((grid, at) => {
    const group = element("g", { "data-grid": at }, "fraction-grid");
    group.append(element("rect", { x: grid.box.x - 3, y: grid.box.y - 3, width: grid.box.width + 6, height: grid.box.height + 6, rx: 8 }, "hundred-board"));
    for (const piece of grid.pieces) {
      const cell = element("rect", { x: piece.x + 1.5, y: piece.y + 1, width: piece.width - 3, height: piece.height - 2, rx: Math.min(4, piece.width * 0.13) }, "fraction-cell");
      cells.push(cell);
      group.append(cell);
    }
    squares.append(group);
  });
  svg.append(squares);
  // The grip under the last column filled: dragged, or moved with the arrow keys.
  const first = plan.grids[0]!.box;
  const grip = element("g", { "data-oll-drag": "grip", role: "slider", tabindex: 0, "aria-valuemin": 0, "aria-valuemax": picture.grids * HUNDRED_GRID_SIDE }, "hundred-grip");
  grip.append(element("line", { x1: 0, y1: first.y - 5, x2: 0, y2: plan.grip - 14 }, "hundred-grip-line"));
  grip.append(element("rect", { x: -27, y: plan.grip - 21, width: 54, height: 42 }, "instrument-press"));
  grip.append(element("rect", { x: -23, y: plan.grip - 16, width: 46, height: 32, rx: 16 }, "hundred-grip-face"));
  icon(grip, "grip", 0, plan.grip, 20);
  const numbers = element("g", {}, "hundred-numbers"), buttons = element("g", {}, "instrument-buttons");
  svg.append(grip, numbers, buttons);
  const state: GridState = { picture, plan, shown: picture.shaded, cells, grip, numbers, buttons, raised };
  states.set(svg, state);
  paint(state, context, false);
}

/** What a redraw in place cannot change: the squares, their pieces, and the units their sides are written in. */
const frameOf = (picture: HundredGridPicture) => JSON.stringify([picture.per_whole, picture.grids, picture.area ?? null, picture.area_room ?? null]);

export function updateHundredGrid(svg: SVGSVGElement, picture: HundredGridPicture, context: CountersViewContext): boolean {
  const state = states.get(svg);
  if (!state || frameOf(state.picture) !== frameOf(picture)) return false;
  const same = state.timer !== undefined && picture.shaded === state.picture.shaded;
  state.picture = picture;
  state.plan = planHundredGrid(picture);
  // Redrawn for another reason (it became live again) while its filling plays: the filling goes on.
  if (same && !picture.hidden) { paint(state, context, true); return true; }
  if (state.timer !== undefined) clearTimeout(state.timer);
  delete state.timer;
  const { each } = hundredGridColumns(picture);
  if (context.tapped === "all" && picture.shaded - state.shown > each && !reducedMotion()) {
    const step = () => {
      state.shown = Math.min(state.picture.shaded, (Math.floor(state.shown / each) + 1) * each);
      if (state.shown < state.picture.shaded && svg.isConnected) state.timer = setTimeout(step, FILL_STEP_MS);
      else { delete state.timer; state.shown = state.picture.shaded; }
      paint(state, context, true);
    };
    step();
    return true;
  }
  state.shown = picture.shaded;
  paint(state, context, true);
  return true;
}

/**
 * A drag that began at `clientX` on the squares or the grip: where the pointer is, in columns filled. On the squares a
 * column is filled once the pointer is a little way into it; the grip keeps its place under the pointer.
 */
export function hundredGridDrag(svg: SVGSVGElement, from: "columns" | "grip", clientX: number): ((clientX: number) => { kind: string; place: number }) | undefined {
  const state = states.get(svg);
  if (!state || state.picture.hidden) return undefined;
  const { plan } = state;
  const across = (x: number) => {
    const rect = svg.getBoundingClientRect(), at = ((x - rect.left) * plan.width) / Math.max(1, rect.width);
    const last = plan.grids.length - 1;
    const index = Math.min(last, plan.grids.findIndex(({ box }, each) => each === last || at < (box.x + box.width + plan.grids[each + 1]!.box.x) / 2));
    const { box } = plan.grids[index]!;
    return index * HUNDRED_GRID_SIDE + Math.min(HUNDRED_GRID_SIDE, Math.max(0, ((at - box.x) * HUNDRED_GRID_SIDE) / box.width));
  };
  const held = Math.ceil(state.picture.shaded / hundredGridColumns(state.picture).each), off = from === "grip" ? held - across(clientX) : 0;
  const most = plan.grids.length * HUNDRED_GRID_SIDE;
  return (x) => ({ kind: "fill", place: Math.min(most, Math.max(0, from === "grip" ? Math.round(across(x) + off) : Math.ceil(across(x) - 0.1))) });
}

/** An arrow, Home or End on the grip: the columns it fills. */
export function hundredGridKey(svg: SVGSVGElement, key: string): { kind: string; place: number } | undefined {
  const state = states.get(svg);
  if (!state || state.picture.hidden) return undefined;
  const { full, extra } = hundredGridColumns(state.picture), most = state.plan.grids.length * HUNDRED_GRID_SIDE;
  const place = key === "ArrowRight" || key === "ArrowUp" ? full + 1 : key === "ArrowLeft" || key === "ArrowDown" ? (extra ? full : full - 1) : key === "Home" ? 0 : key === "End" ? most : undefined;
  return place === undefined ? undefined : { kind: "fill", place: Math.min(most, Math.max(0, place)) };
}
