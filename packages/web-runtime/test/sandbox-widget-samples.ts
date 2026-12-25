/**
 * Three sandbox widgets written by hand (decision 0048), for the checks and the local preview: a series circuit, a
 * tangent to a circle and an animal cell. Each draws its picture only from the state and progress it is sent; what the
 * learner changes is put back by the next state.
 */
import type { SandboxWidgetContent } from "../../core/src/index.js";

const READY = `parent.postMessage({ type: "oll:ready", v: 1 }, "*");`;
/** Every sample's helpers: an SVG element with its attributes, and a number between two. */
const HELPERS = `const NS = "http://www.w3.org/2000/svg";
const make = (parentNode, tag, attributes, words) => {
  const node = tag === "g" ? document.createElementNS(NS, "g")
    : tag === "path" ? document.createElementNS(NS, "path")
    : tag === "text" ? document.createElementNS(NS, "text")
    : tag === "ellipse" ? document.createElementNS(NS, "ellipse") : document.createElementNS(NS, "circle");
  ${["x", "y", "cx", "cy", "r", "rx", "ry", "d", "class", "fill", "opacity", "transform", "stroke", "stroke-width",
    "stroke-linecap", "font-size", "font-weight", "text-anchor"].map((key) =>
      `if (attributes["${key}"] !== undefined) node.setAttribute("${key}", attributes["${key}"]);`).join("\n  ")}
  if (words) node.textContent = words;
  parentNode.append(node);
  return node;
};
const between = (from, to, t) => from + (to - from) * t;`;

const circuit = `<style>
.wrap { display: flex; flex-direction: column; height: 100%; }
svg { flex: 1; min-height: 0; }
.row { display: flex; gap: 10px; align-items: center; padding: 4px 12px 8px; }
button { min-width: 112px; min-height: 36px; border: 1px solid #3f4a63; border-radius: 8px; background: #f4f6fb; font: inherit; }
input { flex: 1; min-width: 0; }
output { min-width: 118px; white-space: nowrap; text-align: right; font-variant-numeric: tabular-nums; }
</style>
<div class="wrap">
  <svg id="view" viewBox="0 0 480 250"></svg>
  <div class="row"><button id="switch" type="button"></button><label for="volts">Battery</label><input id="volts" type="range" min="1" max="12" step="1" value="6"><output id="read"></output></div>
</div>
<script>
${HELPERS}
const view = document.getElementById("view"), button = document.getElementById("switch"), slider = document.getElementById("volts"), read = document.getElementById("read");
const OHMS = 6, DOTS = 24;
// The wire as one loop, clockwise from the battery's + side: corners and the length up to each.
const corners = [[60, 90], [60, 40], [420, 40], [420, 210], [60, 210], [60, 122]];
const lengths = [0];
for (let i = 1; i < corners.length; i++) lengths.push(lengths[i - 1] + Math.hypot(corners[i][0] - corners[i - 1][0], corners[i][1] - corners[i - 1][1]));
const total = lengths.at(-1);
const at = (distance) => {
  for (let i = 1; i < corners.length; i++) {
    if (distance <= lengths[i]) {
      const t = (distance - lengths[i - 1]) / (lengths[i] - lengths[i - 1]);
      return [between(corners[i - 1][0], corners[i][0], t), between(corners[i - 1][1], corners[i][1], t)];
    }
  }
  return corners.at(-1);
};
make(view, "path", { d: "M60 90V40H190M250 40H420V95M420 155V210H270M210 210H60V122", fill: "none", stroke: "#3f4a63", "stroke-width": 4 });
// The battery, its long + plate at the top.
make(view, "path", { d: "M36 94H84", stroke: "#1d2433", "stroke-width": 4 });
make(view, "path", { d: "M46 118H74", stroke: "#1d2433", "stroke-width": 9 });
make(view, "text", { x: 92, y: 100, "font-size": 16 }, "+");
const label = make(view, "text", { x: 92, y: 122, "font-size": 15 }, "");
const lever = make(view, "path", { d: "", stroke: "#a8392c", "stroke-width": 5, "stroke-linecap": "round" });
make(view, "circle", { cx: 190, cy: 40, r: 5, fill: "#1d2433" });
make(view, "circle", { cx: 250, cy: 40, r: 5, fill: "#1d2433" });
const lamp = (x, y, name, nx, ny) => {
  const glow = make(view, "circle", { cx: x, cy: y, r: 46, fill: "#ffd34d", opacity: 0 });
  const bulb = make(view, "circle", { cx: x, cy: y, r: 30, fill: "#fff", stroke: "#1d2433", "stroke-width": 3 });
  make(view, "path", { d: "M" + (x - 21) + " " + (y - 21) + "L" + (x + 21) + " " + (y + 21) + "M" + (x + 21) + " " + (y - 21) + "L" + (x - 21) + " " + (y + 21), stroke: "#1d2433", "stroke-width": 3 });
  make(view, "text", { x: nx, y: ny, "font-size": 15, "text-anchor": "middle" }, name);
  return { glow, bulb };
};
const lamps = [lamp(420, 125, "Lamp 1", 356, 130), lamp(240, 210, "Lamp 2", 240, 166)];
const dots = Array.from({ length: DOTS }, () => make(view, "circle", { r: 5, fill: "#1f77b4" }));
let closed = false, moved = 0;
const draw = () => {
  const volts = Number(slider.value), amps = closed ? volts / (2 * OHMS) : 0;
  label.textContent = volts + " V";
  lever.setAttribute("d", closed ? "M190 40L250 40" : "M190 40L242 12");
  button.textContent = closed ? "Open switch" : "Close switch";
  read.textContent = "Current " + amps.toFixed(2) + " A";
  for (const one of lamps) {
    one.glow.setAttribute("opacity", amps * 0.7);
    one.bulb.setAttribute("fill", closed ? "#fff3c4" : "#fff");
  }
  dots.forEach((dot, i) => {
    const spot = at(((i + moved) / DOTS % 1) * total);
    dot.setAttribute("cx", spot[0]);
    dot.setAttribute("cy", spot[1]);
    dot.setAttribute("opacity", closed ? 1 : 0);
  });
};
button.addEventListener("click", () => { closed = !closed; draw(); });
slider.addEventListener("input", draw);
addEventListener("message", (event) => {
  const { type, state, progress } = event.data;
  if (type !== "oll:state") return;
  // The switch closes at once; while the state plays, the charge goes a quarter of the way round.
  closed = state !== "open";
  slider.value = state === "more_volts" ? 12 : 6;
  moved = closed ? progress * DOTS / 4 : 0;
  draw();
});
${READY}
</script>`;

const tangent = `<style>
.wrap { display: flex; flex-direction: column; height: 100%; }
svg { flex: 1; min-height: 0; }
.row { display: flex; gap: 10px; align-items: center; padding: 4px 12px 8px; }
input { flex: 1; min-width: 0; }
output { min-width: 190px; white-space: nowrap; text-align: right; font-variant-numeric: tabular-nums; }
</style>
<div class="wrap">
  <svg id="view" viewBox="-240 -130 480 260"></svg>
  <div class="row"><label for="turn">Move T</label><input id="turn" type="range" min="10" max="170" step="1" value="60"><output id="read"></output></div>
</div>
<script>
${HELPERS}
const view = document.getElementById("view"), slider = document.getElementById("turn"), read = document.getElementById("read");
const R = 95;
make(view, "circle", { cx: 0, cy: 0, r: R, fill: "#eef5fb", stroke: "#1f5f99", "stroke-width": 3 });
const line = make(view, "path", { d: "", stroke: "#a8392c", "stroke-width": 3.5 });
const radius = make(view, "path", { d: "", stroke: "#1d2433", "stroke-width": 3 });
const square = make(view, "path", { d: "", fill: "none", stroke: "#2e7d4f", "stroke-width": 2.5 });
make(view, "circle", { cx: 0, cy: 0, r: 4.5, fill: "#1d2433" });
make(view, "text", { x: -16, y: 18, "font-size": 16 }, "O");
const second = make(view, "circle", { r: 5.5, fill: "#a8392c" });
const point = make(view, "circle", { r: 6, fill: "#1d2433" });
const name = make(view, "text", { "font-size": 16, "text-anchor": "middle" }, "T");
// The line cuts the circle at T and at a second point, gap degrees further round; at 0 it touches.
let gap = 70;
const draw = () => {
  const turn = Number(slider.value) * Math.PI / 180, other = turn + gap * Math.PI / 180;
  const x = R * Math.cos(turn), y = -R * Math.sin(turn);
  // A chord makes a right angle with the direction half way between its ends.
  const middle = (turn + other) / 2, dx = -Math.sin(middle), dy = -Math.cos(middle);
  const touches = gap < 0.05;
  line.setAttribute("d", "M" + (x - 300 * dx) + " " + (y - 300 * dy) + "L" + (x + 300 * dx) + " " + (y + 300 * dy));
  radius.setAttribute("d", "M0 0L" + x + " " + y);
  point.setAttribute("cx", x); point.setAttribute("cy", y);
  name.setAttribute("x", x * 1.2); name.setAttribute("y", y * 1.2 + 5);
  second.setAttribute("cx", R * Math.cos(other)); second.setAttribute("cy", -R * Math.sin(other));
  second.setAttribute("opacity", touches ? 0 : 1);
  const s = 14, ux = -x / R, uy = -y / R;
  square.setAttribute("d", touches ? "M" + (x + s * ux) + " " + (y + s * uy) + "l" + s * dx + " " + s * dy + "l" + -s * ux + " " + -s * uy : "");
  read.textContent = "Angle OT and line: " + (90 - gap / 2).toFixed(0) + "°";
};
slider.addEventListener("input", draw);
addEventListener("message", (event) => {
  const { type, state, progress } = event.data;
  if (type !== "oll:state") return;
  slider.value = state === "around" ? between(60, 130, progress) : 60;
  gap = state === "secant" ? 70 : state === "tangent" ? between(70, 0, progress) : 0;
  draw();
});
${READY}
</script>`;

const cell = `<style>
.wrap { display: flex; flex-direction: column; height: 100%; }
svg { flex: 1; min-height: 0; }
.part { cursor: pointer; }
p { margin: 0; min-height: 48px; padding: 4px 14px 6px; }
</style>
<div class="wrap">
  <svg id="view" viewBox="0 0 480 270">
    <defs><radialGradient id="inside"><stop offset="0" stop-color="#fdf6e3"/><stop offset="1" stop-color="#f6e3c0"/></radialGradient></defs>
  </svg>
  <p id="read"></p>
</div>
<script>
${HELPERS}
const view = document.getElementById("view"), read = document.getElementById("read");
const parts = [
  { id: "membrane", says: "Cell membrane: controls what goes into and out of the cell.", label: [392, 40, "Cell membrane"], from: [352, 62] },
  { id: "cytoplasm", says: "Cytoplasm: the jelly-like inside, where most of the cell's reactions happen.", label: [58, 40, "Cytoplasm"], from: [140, 90] },
  { id: "nucleus", says: "Nucleus: holds the DNA and controls the cell's activities.", label: [240, 24, "Nucleus"], from: [232, 96] },
  { id: "mitochondria", says: "Mitochondria: release energy from glucose by aerobic respiration.", label: [408, 252, "Mitochondria"], from: [340, 190] },
];
const groups = parts.map(() => make(view, "g", { class: "part" }));
make(groups[0], "ellipse", { cx: 240, cy: 140, rx: 190, ry: 108, fill: "#c98b4a" });
make(groups[1], "ellipse", { cx: 240, cy: 140, rx: 182, ry: 100, fill: "url(#inside)" });
make(groups[2], "circle", { cx: 225, cy: 135, r: 44, fill: "#b9a0d6", stroke: "#6b4c94", "stroke-width": 3 });
make(groups[2], "circle", { cx: 236, cy: 128, r: 13, fill: "#6b4c94" });
for (const [x, y, turn] of [[335, 180, -25], [130, 160, 30], [330, 105, 20], [190, 210, 0]]) {
  const one = make(groups[3], "g", { transform: "translate(" + x + " " + y + ") rotate(" + turn + ")" });
  make(one, "ellipse", { cx: 0, cy: 0, rx: 27, ry: 13, fill: "#f2a08a", stroke: "#a8392c", "stroke-width": 2.5 });
  make(one, "path", { d: "M-19 0q4 -9 8 0t8 0t8 0t8 0t6 -2", fill: "none", stroke: "#a8392c", "stroke-width": 2 });
}
const marks = parts.map((part) => {
  const { label, from } = part;
  const mark = make(view, "g", { opacity: 0 });
  make(mark, "path", { d: "M" + label[0] + " " + (label[1] + (label[1] < 135 ? 5 : -15)) + "L" + from[0] + " " + from[1], stroke: "#1d2433", "stroke-width": 1.5 });
  make(mark, "circle", { cx: from[0], cy: from[1], r: 3, fill: "#1d2433" });
  make(mark, "text", { x: label[0], y: label[1], "text-anchor": "middle", "font-size": 16, "font-weight": 600 }, label[2]);
  return mark;
});
// Strengths: how plainly each label shows, 0 to 1; the chosen part stands out and is told about below.
const draw = (chosen, strengths) => {
  for (let i = 0; i < parts.length; i++) {
    const id = parts[i].id;
    marks[i].setAttribute("opacity", strengths[i]);
    groups[i].setAttribute("opacity", chosen && id !== chosen && id !== "membrane" && id !== "cytoplasm" ? 0.3 : 1);
  }
  read.textContent = chosen ? parts.find((part) => part.id === chosen).says : "Tap a part of the cell to see what it does.";
};
const only = (chosen, strength) => draw(chosen, parts.map((part) => (part.id === chosen ? strength : 0)));
for (let i = 0; i < parts.length; i++) groups[i].addEventListener("click", () => only(parts[i].id, 1));
addEventListener("message", (event) => {
  const { type, state, progress } = event.data;
  if (type !== "oll:state") return;
  if (state === "plain") draw("", parts.map(() => 0));
  // One label after another.
  else if (state === "labels") draw("", parts.map((id, i) => Math.min(1, Math.max(0, progress * parts.length - i))));
  else only(state, progress);
});
${READY}
</script>`;

export const sandboxWidgetSamples: Readonly<Record<"circuit" | "tangent" | "cell", SandboxWidgetContent>> = {
  circuit: {
    title: "Two lamps in series", html: circuit, state: "open", progress: 1,
    states: [
      { name: "open", shows: "The switch is open: no current flows and both lamps are off." },
      { name: "closed", shows: "The switch is closed: the same 0.50 A flows through both lamps." },
      { name: "more_volts", shows: "At 12 V the current doubles to 1.00 A and both lamps are brighter." },
    ],
  },
  tangent: {
    title: "When a line just touches a circle", html: tangent, state: "secant", progress: 1,
    states: [
      { name: "secant", shows: "A line through T cuts the circle at a second point." },
      { name: "tangent", shows: "The second point reaches T: the line touches the circle only there." },
      { name: "around", shows: "Wherever T is, the tangent makes a right angle with the radius OT." },
    ],
  },
  cell: {
    title: "Inside an animal cell", html: cell, state: "plain", progress: 1,
    states: [
      { name: "plain", shows: "An animal cell with no labels." },
      { name: "labels", shows: "Its membrane, cytoplasm, nucleus and mitochondria are named." },
      { name: "nucleus", shows: "The nucleus holds the DNA and controls the cell." },
      { name: "mitochondria", shows: "Mitochondria release energy from glucose." },
    ],
  },
};

const SAYS: Readonly<Record<string, string>> = {
  closed: "Close the switch. The same current goes through one lamp and then the other.",
  more_volts: "Now use a battery of twelve volts. Twice the push gives twice the current.",
  tangent: "Bring the second point round to T. The line now touches the circle at one point only.",
  around: "Slide T along the circle. The angle with the radius stays ninety degrees.",
  labels: "Here are four of its parts, one at a time.",
  nucleus: "The nucleus holds the DNA and controls what the cell does.",
  mitochondria: "Mitochondria release the energy that the cell uses.",
};

/** A lesson that writes the widget with a note beside it, and then sets each of its later states in turn. */
export function sandboxWidgetLesson(content: SandboxWidgetContent, duration: "brief" | "normal" | "extended" = "extended"): Record<string, unknown> {
  const { progress: _whole, ...written } = content;
  return {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: content.title, goals: ["See it move"] },
    steps: [{ key: "look", purpose: "Look", beats: [
      { key: "start", say: "Look at this picture first.", actions: [
        { do: "write", as: "widget", kind: "sandbox_widget", role: "main_visual", content: structuredClone(written), place: { relation: "new_region" } },
        { do: "write", as: "note", kind: "text", role: "notes", content: { text: "Press Try it to use the picture yourself. Press Done to go back to the lesson." }, place: { relation: "right_of", anchor: "widget" } },
      ] },
      ...content.states.slice(1).map((state) => ({ key: state.name.replaceAll("_", "-"), say: SAYS[state.name] ?? state.shows, actions: [
        { do: "set", target: "widget.state", value: state.name, duration_intent: duration, easing: "ease_in_out" },
      ] })),
    ] }],
    close: { summary: content.states.at(-1)!.shows, focus: ["widget"] },
  };
}
