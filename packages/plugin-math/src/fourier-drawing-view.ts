/**
 * Draws a `fourier_drawing` card (decision 0033). The card is sealed: it reads nothing from the lesson. It opens on
 * one of its own example drawings being drawn by turning circles, so a lesson watched on a large screen shows the
 * idea at once; the learner then draws their own picture and watches it drawn again.
 *
 * Everything the learner does stays inside the card: the drawing area owns its pointer input (the board neither
 * pans nor inks there), and the buttons and the slider are plain form controls. Nothing is sent to the lesson.
 * The card's words are its own, written in Chinese and shown in the board's language.
 */
import {
  FOURIER_DRAWING_CIRCLE_STOPS, FOURIER_DRAWING_DEFAULT_STOP, FOURIER_DRAWING_EXAMPLES, FOURIER_DRAWING_HEIGHT,
  FOURIER_DRAWING_MIN_LENGTH, FOURIER_DRAWING_WIDTH, FOURIER_EXAMPLE_WORDS, circleChain, closedPathLength, drawingSeries,
  fourierExampleStroke, joinStrokes, seriesCurve,
  type FourierDrawingPoint, type FourierExampleName, type FourierSeries,
} from "./fourier-drawing.js";

export interface FourierDrawingViewContext {
  /**
   * Sets the card's own words in the board's language: `apply` is called with a function from the Chinese source
   * text to the text to show, now and again when the language changes.
   */
  localize?(element: Element, apply: (text: (source: string) => string) => void): void;
  /** Start still (the whole curve shown) instead of moving. Default: the reader's reduced-motion setting. */
  reducedMotion?: boolean;
}

/** One round of the circles, in milliseconds. */
export const FOURIER_DRAWING_ROUND_MS = 9000;
/** How long the card waits after the pen lifts for another stroke before it draws the picture with circles. */
export const FOURIER_DRAWING_STROKE_PAUSE_MS = 700;

const WORDS = {
  title: "用转动的圆画画",
  howTo: "在框里画一幅画，一笔或几笔都行。停笔后，一串转动的圆会把它重新画出来：每个圆都匀速转，最后一个圆上的笔画出这幅画。",
  drawHere: "在这里画画",
  tooShort: "画长一点，再试一次",
  drawing: "画好了就停笔……",
  another: "换一幅样图",
  clear: "清空",
  pause: "暂停",
  play: "继续",
  showCircles: "显示圆",
  circles: "圆的个数",
  example: "样图：{name}",
  yours: "你的画",
  terms: "{count} 个圆。最大的三个：{list}。",
  termsOne: "1 个圆：{list}。",
  termsTwo: "2 个圆：{list}。",
  term: "半径 {radius}、转速 {speed}",
  speedNote: "转速是画一遍的时间里这个圆转几圈；负数是反着转。圆越多，画得越像。",
} as const;

const COLORS = {
  paper: "#fffdf7",
  grid: "#efe9dc",
  target: "#cfc6b2",
  ink: "#23302d",
  circle: "rgba(42, 120, 110, 0.32)",
  arm: "rgba(42, 120, 110, 0.75)",
  trace: "#d0573c",
  pen: "#b23a22",
} as const;

type Mode = "example" | "drawing" | "redrawn";

interface CardState {
  mode: Mode;
  example: number;
  strokes: FourierDrawingPoint[][];
  /** The stroke the pen is drawing now. */
  stroke: FourierDrawingPoint[] | undefined;
  series: FourierSeries | undefined;
  stop: number;
  curve: FourierDrawingPoint[];
  showCircles: boolean;
  playing: boolean;
  /** Progress through the current round, 0 to 1, and whether the first round has finished. */
  t: number;
  roundDone: boolean;
  last: number | undefined;
  message: "drawHere" | "tooShort" | "drawing" | undefined;
  finishTimer: ReturnType<typeof setTimeout> | undefined;
}

const html = <K extends keyof HTMLElementTagNameMap>(name: K, className: string, attributes: Record<string, string> = {}): HTMLElementTagNameMap[K] => {
  const node = document.createElement(name);
  node.className = className;
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
};

const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/gu, (token, name: string) => String(values[name] ?? token));

const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0");

function prefersReducedMotion(): boolean {
  try { return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
}

/** Renders the card into `parent`. The card keeps its own state and animation until it leaves the page. */
export function renderFourierDrawing(parent: HTMLElement, _content: unknown, context: FourierDrawingViewContext = {}): HTMLElement {
  // The wheel still zooms the board over the card: nothing in the card uses it.
  const root = html("div", "fourier-drawing", { "data-oll-board-wheel": "pass" });
  const title = html("h3", "fourier-drawing-title");
  const howTo = html("p", "fourier-drawing-how-to");
  const stage = html("div", "fourier-drawing-stage");
  const canvas = html("canvas", "fourier-drawing-canvas", {
    "data-oll-board-input": "ignore",
    "data-oll-ink-input": "ignore",
    role: "img",
  });
  const message = html("p", "fourier-drawing-message", { "aria-live": "polite" });
  stage.append(canvas, message);

  // The controls row is the card's own input too: a press on a label or between buttons never pans the board.
  const controls = html("div", "fourier-drawing-controls", { "data-oll-board-input": "ignore", "data-oll-ink-input": "ignore" });
  const another = html("button", "fourier-drawing-another", { type: "button" });
  const clear = html("button", "fourier-drawing-clear", { type: "button" });
  const playButton = html("button", "fourier-drawing-play", { type: "button" });
  const circlesToggle = html("label", "fourier-drawing-toggle");
  const circlesBox = html("input", "fourier-drawing-show-circles", { type: "checkbox" });
  const circlesToggleWords = html("span", "");
  circlesToggle.append(circlesBox, circlesToggleWords);
  const slider = html("label", "fourier-drawing-slider");
  const sliderWords = html("span", "fourier-drawing-slider-words");
  const range = html("input", "fourier-drawing-range", {
    type: "range", min: "0", max: String(FOURIER_DRAWING_CIRCLE_STOPS.length - 1), step: "1",
  });
  const count = html("output", "fourier-drawing-count");
  slider.append(sliderWords, range, count);
  controls.append(another, clear, playButton, circlesToggle, slider);

  const caption = html("p", "fourier-drawing-caption");
  const terms = html("p", "fourier-drawing-terms");
  const note = html("p", "fourier-drawing-note");
  root.append(title, howTo, stage, controls, caption, terms, note);
  parent.append(root);

  const reducedMotion = context.reducedMotion ?? prefersReducedMotion();
  const state: CardState = {
    mode: "example", example: 0, strokes: [], stroke: undefined, series: undefined,
    stop: FOURIER_DRAWING_DEFAULT_STOP, curve: [], showCircles: true, playing: !reducedMotion,
    t: 0, roundDone: false, last: undefined, message: undefined, finishTimer: undefined,
  };
  let text: (source: string) => string = (source) => source;

  // The circles drawn: the slider's stop, or all the series has when that is fewer. With nothing drawn yet, the stop.
  const circleCount = () => Math.min(FOURIER_DRAWING_CIRCLE_STOPS[state.stop]!, state.series?.circles.length ?? Infinity);

  const writeWords = () => {
    title.textContent = text(WORDS.title);
    howTo.textContent = text(WORDS.howTo);
    another.textContent = text(WORDS.another);
    clear.textContent = text(WORDS.clear);
    playButton.textContent = text(state.playing ? WORDS.pause : WORDS.play);
    circlesToggleWords.textContent = text(WORDS.showCircles);
    sliderWords.textContent = text(WORDS.circles);
    count.textContent = String(circleCount());
    message.textContent = state.message ? text(WORDS[state.message]) : "";
    message.hidden = !state.message;
    const exampleName = FOURIER_DRAWING_EXAMPLES[state.example]!;
    caption.textContent = state.mode === "example"
      ? fill(text(WORDS.example), { name: text(FOURIER_EXAMPLE_WORDS[exampleName]) })
      : state.mode === "redrawn" ? text(WORDS.yours) : "";
    const largest = (state.series?.circles ?? []).slice(0, Math.min(3, circleCount()));
    terms.textContent = state.series && state.mode !== "drawing"
      ? fill(text(circleCount() === 1 ? WORDS.termsOne : circleCount() === 2 ? WORDS.termsTwo : WORDS.terms), {
        count: circleCount(),
        list: largest.map((term) => fill(text(WORDS.term), { radius: Math.round(term.amplitude), speed: signed(term.frequency) })).join(text("；")),
      })
      : "";
    note.textContent = text(WORDS.speedNote);
    canvas.setAttribute("aria-label", [caption.textContent, terms.textContent].filter(Boolean).join(" "));
    root.dataset.mode = state.mode;
    root.dataset.circles = String(circleCount());
  };

  // ---------------------------------------------------------------- drawing on the canvas

  const scale = () => Math.min(3, Math.max(1, (globalThis.devicePixelRatio || 1) * 1.5));
  canvas.width = Math.round(FOURIER_DRAWING_WIDTH * scale());
  canvas.height = Math.round(FOURIER_DRAWING_HEIGHT * scale());
  const pen = canvas.getContext("2d");

  const line = (points: readonly FourierDrawingPoint[], close: boolean) => {
    if (!pen || points.length === 0) return;
    pen.beginPath();
    pen.moveTo(points[0]!.x, points[0]!.y);
    for (let index = 1; index < points.length; index += 1) pen.lineTo(points[index]!.x, points[index]!.y);
    if (close) pen.closePath();
    pen.stroke();
  };

  const paint = () => {
    if (!pen) return;
    const ratio = canvas.width / FOURIER_DRAWING_WIDTH;
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.fillStyle = COLORS.paper;
    pen.fillRect(0, 0, FOURIER_DRAWING_WIDTH, FOURIER_DRAWING_HEIGHT);
    pen.strokeStyle = COLORS.grid;
    pen.lineWidth = 1;
    for (let x = 50; x < FOURIER_DRAWING_WIDTH; x += 50) line([{ x, y: 0 }, { x, y: FOURIER_DRAWING_HEIGHT }], false);
    for (let y = 50; y < FOURIER_DRAWING_HEIGHT; y += 50) line([{ x: 0, y }, { x: FOURIER_DRAWING_WIDTH, y }], false);
    pen.lineCap = "round";
    pen.lineJoin = "round";

    // The drawing being made, or the drawing the circles are copying (faint).
    const drawn = state.mode === "example" ? [fourierExampleStroke(FOURIER_DRAWING_EXAMPLES[state.example]!)] : state.strokes;
    pen.strokeStyle = state.mode === "drawing" ? COLORS.ink : COLORS.target;
    pen.lineWidth = state.mode === "drawing" ? 3 : 2.5;
    for (const stroke of drawn) line(stroke, state.mode === "example");
    if (state.stroke) line(state.stroke, false);
    // The pen's jumps between strokes, and back from the last to the first, are part of the one curve the circles
    // draw: shown faint and dashed, so the line the circles draw there is expected.
    if (state.mode === "redrawn" && drawn.length > 0) {
      pen.setLineDash([5, 6]);
      pen.lineWidth = 1.5;
      for (let index = 0; index < drawn.length; index += 1) {
        const from = drawn[index]![drawn[index]!.length - 1];
        const to = drawn[(index + 1) % drawn.length]![0];
        if (from && to) line([from, to], false);
      }
      pen.setLineDash([]);
    }
    if (state.mode === "drawing" || !state.series) return;

    // The curve drawn so far: the first round grows with t; after it the whole curve stays.
    const steps = state.curve.length;
    const upTo = state.roundDone ? steps : Math.floor(state.t * steps);
    pen.strokeStyle = COLORS.trace;
    pen.lineWidth = 2.6;
    if (upTo > 1) line(state.curve.slice(0, upTo + (state.roundDone ? 0 : 1)), state.roundDone);

    // The chain of circles at this moment, and the pen at its end.
    const chain = circleChain(state.series, circleCount(), state.t);
    if (state.showCircles) {
      pen.lineWidth = 1;
      for (let index = 0; index < chain.length - 1; index += 1) {
        const centre = chain[index]!;
        const radius = Math.hypot(chain[index + 1]!.x - centre.x, chain[index + 1]!.y - centre.y);
        if (radius < 0.6) continue;
        pen.strokeStyle = COLORS.circle;
        pen.beginPath();
        pen.arc(centre.x, centre.y, radius, 0, 2 * Math.PI);
        pen.stroke();
      }
      pen.strokeStyle = COLORS.arm;
      pen.lineWidth = 1.4;
      line(chain, false);
    }
    const tip = chain[chain.length - 1]!;
    pen.fillStyle = COLORS.pen;
    pen.beginPath();
    pen.arc(tip.x, tip.y, 4.5, 0, 2 * Math.PI);
    pen.fill();
  };

  // ---------------------------------------------------------------- what the card shows

  const restartRound = () => {
    state.t = 0;
    state.roundDone = false;
    state.last = undefined;
    state.curve = state.series ? seriesCurve(state.series, circleCount()) : [];
    if (!state.playing) { state.t = 0; state.roundDone = true; }
  };

  const showExample = (index: number) => {
    // A drawing still waiting for its next stroke is dropped: the example replaces it.
    if (state.finishTimer) { clearTimeout(state.finishTimer); state.finishTimer = undefined; }
    state.mode = "example";
    state.example = index % FOURIER_DRAWING_EXAMPLES.length;
    state.strokes = [];
    state.stroke = undefined;
    state.message = undefined;
    state.series = drawingSeries([fourierExampleStroke(FOURIER_DRAWING_EXAMPLES[state.example]! as FourierExampleName)]);
    state.stop = FOURIER_DRAWING_DEFAULT_STOP;
    range.value = String(state.stop);
    restartRound();
    writeWords();
    paint();
  };

  const finishDrawing = () => {
    state.finishTimer = undefined;
    const joined = joinStrokes(state.strokes);
    // Long enough by the line drawn: the closing jump back to the start is not counted.
    const drawn = closedPathLength(joined) - (joined.length ? Math.hypot(joined[0]!.x - joined[joined.length - 1]!.x, joined[0]!.y - joined[joined.length - 1]!.y) : 0);
    const series = joined.length >= 3 && drawn >= FOURIER_DRAWING_MIN_LENGTH ? drawingSeries(state.strokes) : undefined;
    if (!series) {
      state.strokes = [];
      state.series = undefined;
      state.message = "tooShort";
      writeWords();
      paint();
      return;
    }
    state.mode = "redrawn";
    state.series = series;
    state.message = undefined;
    state.stop = FOURIER_DRAWING_DEFAULT_STOP;
    range.value = String(state.stop);
    restartRound();
    writeWords();
    paint();
  };

  const toPoint = (event: PointerEvent): FourierDrawingPoint => {
    // The drawing fills the canvas's inner box: its border is left out, at the scale the board shows the card.
    const box = canvas.getBoundingClientRect();
    const scaleX = canvas.offsetWidth ? box.width / canvas.offsetWidth : 1;
    const scaleY = canvas.offsetHeight ? box.height / canvas.offsetHeight : 1;
    const left = box.left + canvas.clientLeft * scaleX, top = box.top + canvas.clientTop * scaleY;
    const width = (canvas.clientWidth * scaleX) || box.width || 1, height = (canvas.clientHeight * scaleY) || box.height || 1;
    return {
      x: Math.min(FOURIER_DRAWING_WIDTH, Math.max(0, ((event.clientX - left) * FOURIER_DRAWING_WIDTH) / width)),
      y: Math.min(FOURIER_DRAWING_HEIGHT, Math.max(0, ((event.clientY - top) * FOURIER_DRAWING_HEIGHT) / height)),
    };
  };

  // One pointer draws at a time: while a stroke is open, a second finger or a palm is left out.
  let drawingPointer: number | undefined;
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    if (state.stroke) return;
    drawingPointer = event.pointerId;
    try { canvas.setPointerCapture(event.pointerId); } catch { /* A synthetic event has no pointer to capture. */ }
    if (state.finishTimer) { clearTimeout(state.finishTimer); state.finishTimer = undefined; }
    // A stroke after the picture was drawn with circles starts a new picture; a stroke soon after another adds to it.
    if (state.mode !== "drawing") { state.strokes = []; state.series = undefined; }
    state.mode = "drawing";
    state.message = "drawing";
    state.stroke = [toPoint(event)];
    writeWords();
    paint();
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!state.stroke || event.pointerId !== drawingPointer) return;
    const point = toPoint(event);
    const last = state.stroke[state.stroke.length - 1]!;
    if (Math.hypot(point.x - last.x, point.y - last.y) < 1.5) return;
    state.stroke.push(point);
    paint();
  });
  const endStroke = (event: PointerEvent) => {
    if (!state.stroke || event.pointerId !== drawingPointer) return;
    state.strokes.push(state.stroke);
    state.stroke = undefined;
    drawingPointer = undefined;
    state.finishTimer = setTimeout(finishDrawing, FOURIER_DRAWING_STROKE_PAUSE_MS);
  };
  canvas.addEventListener("pointerup", endStroke);
  canvas.addEventListener("pointercancel", endStroke);
  canvas.addEventListener("lostpointercapture", endStroke);

  another.addEventListener("click", () => showExample(state.mode === "example" ? state.example + 1 : state.example));
  clear.addEventListener("click", () => {
    if (state.finishTimer) { clearTimeout(state.finishTimer); state.finishTimer = undefined; }
    state.mode = "drawing";
    state.strokes = [];
    state.stroke = undefined;
    drawingPointer = undefined;
    state.series = undefined;
    state.message = "drawHere";
    writeWords();
    paint();
  });
  playButton.addEventListener("click", () => {
    state.playing = !state.playing;
    state.last = undefined;
    writeWords();
    if (state.playing) requestFrame();
  });
  circlesBox.checked = state.showCircles;
  circlesBox.addEventListener("change", () => { state.showCircles = circlesBox.checked; paint(); });
  range.value = String(state.stop);
  range.addEventListener("input", () => {
    state.stop = Math.max(0, Math.min(FOURIER_DRAWING_CIRCLE_STOPS.length - 1, Number(range.value) || 0));
    restartRound();
    writeWords();
    paint();
  });

  // ---------------------------------------------------------------- the animation

  let frameRequested = false;
  let everConnected = false;
  let framesOffPage = 0;
  const requestFrame = () => {
    if (frameRequested || typeof requestAnimationFrame !== "function") return;
    frameRequested = true;
    requestAnimationFrame(tick);
  };
  // A card that joins the page late (after its first 120 frames) starts moving when it comes into view.
  const watcher = typeof IntersectionObserver === "function"
    ? new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) requestFrame(); })
    : undefined;
  watcher?.observe(root);
  const tick = (now: number) => {
    frameRequested = false;
    // The card stops for good once the board has removed it (it may join the page a frame after it is drawn).
    if (root.isConnected) everConnected = true;
    else if (everConnected) { watcher?.disconnect(); return; }
    else if (++framesOffPage > 120) return;
    if (!state.playing) return;
    if (state.series && state.mode !== "drawing") {
      const elapsed = state.last === undefined ? 0 : Math.min(100, now - state.last);
      state.t += elapsed / FOURIER_DRAWING_ROUND_MS;
      if (state.t >= 1) { state.t %= 1; state.roundDone = true; }
      paint();
    }
    state.last = now;
    requestFrame();
  };

  if (context.localize) context.localize(root, (translate) => { text = translate; writeWords(); });
  showExample(0);
  // Painted once the card is on the page, then moving while it stays there.
  requestFrame();
  return root;
}
