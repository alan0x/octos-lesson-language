/**
 * The static check of a sandbox widget's page (decision 0048), for whoever writes one, stores one or is about to run
 * one. The markup is read with an HTML parser (parse5) and the script with a JavaScript parser (acorn), never with
 * patterns over the source.
 *
 * What it is for: a loop in the frame can freeze the whole lesson page, and a page that keeps its own time cannot be
 * paused or sought. So the script may only do a bounded amount of work each time the board or the learner calls it:
 * counted `for` and `for...of` loops, no recursion, no clocks. Names it does not know are refused, not guessed.
 *
 * What it is not: a proof that a page halts, or a wall. The sandbox and the page's policy are the wall.
 *
 * It lives apart from `sandbox-widget.ts` so that a host loads the parsers only for a lesson with a widget.
 */
import { parse as parseScript, type Node } from "acorn";
import { Parser, type Token, defaultTreeAdapter, type DefaultTreeAdapterTypes } from "parse5";
import { HTML_NS, SVG_NS, XLINK_NS, SANDBOX_WIDGET_LIMITS as limits, WIDGET_CHECK_HEAD, WIDGET_MARKUP as policy,
  sandboxWidgetDocument, sandboxWidgetPlaybackDocument, readSandboxWidgetMessage, type SandboxWidgetContent, type WidgetUsage } from "./sandbox-widget.js";

export type SandboxWidgetRule =
  | "loop" | "recursion" | "work" | "clock" | "random" | "worker" | "network" | "frame" | "url" | "browser_version"
  | "markup" | "style" | "script" | "name" | "message" | "state";

export interface SandboxWidgetProblem {
  rule: SandboxWidgetRule;
  message: string;
  /** The line of the page as written, from 1. */
  line?: number;
}

/** The most turns of one loop, and the most work one call from the board or the learner may take (calls and turns). */
export const SANDBOX_WIDGET_WORK = { turns: 10_000, total: 200_000, htmlNodes: 1024, astNodes: 6000, depth: 80, steps: 250_000, problems: 32 } as const;

type Report = (rule: SandboxWidgetRule, message: string, line?: number) => void;
type Ast = Node & Record<string, any>;

/* Names. */

const NAMED = new Map([
  ...["setTimeout", "setInterval", "setImmediate", "requestAnimationFrame", "requestIdleCallback", "queueMicrotask", "Promise"]
    .map((name) => [name, ["clock", `${name}: the board owns time; draw from the state and progress it sends`]]),
  ...["Date", "performance"].map((name) => [name, ["clock", `${name}: a page may not read a clock`]]),
  ...["Worker", "SharedWorker", "ServiceWorker", "serviceWorker", "Worklet", "audioWorklet", "paintWorklet"].map((name) => [name, ["worker", `${name}: no workers`]]),
  ...["RTCPeerConnection", "webkitRTCPeerConnection", "RTCDataChannel", "RTCSessionDescription", "RTCIceCandidate", "mediaDevices", "getUserMedia"]
    .map((name) => [name, ["network", `${name}: no WebRTC`]]),
  ...["fetch", "XMLHttpRequest", "WebSocket", "WebTransport", "EventSource", "sendBeacon", "Image", "Audio", "importScripts"]
    .map((name) => [name, ["network", `${name}: a page loads nothing`]]),
  ...["contentWindow", "contentDocument", "srcdoc", "frames", "top", "opener"].map((name) => [name, ["frame", `${name}: no frames, and no way to another page`]]),
  ...["location", "open", "navigation", "history"].map((name) => [name, ["url", `${name}: a page goes nowhere`]]),
  ...["eval", "Function", "WebAssembly"].map((name) => [name, ["script", `${name}: no code made while running`]]),
  ["random", ["random", "Math.random: the same state must always draw the same picture"]],
  ["crypto", ["random", "crypto: the same state must always draw the same picture"]],
] as [string, [SandboxWidgetRule, string]][]);

/** `top` is also a side of a box, `open` a switch, `history` a list: refused as globals only. */
const GLOBAL_ONLY = new Set(["top", "open", "frames", "history", "navigation", "location", "performance", "Image", "Audio"]);

const MEMBERS = new Map([
  ...["innerHTML", "outerHTML", "insertAdjacentHTML", "createContextualFragment", "setHTMLUnsafe", "write", "writeln", "attachShadow"]
    .map((name) => [name, ["markup", `${name}: make elements with createElement or createElementNS`]]),
  ...["constructor", "__proto__", "prototype", "__defineGetter__", "__defineSetter__", "defaultView"].map((name) => [name, ["script", `${name} is not used`]]),
  ...["call", "apply", "bind"].map((name) => [name, ["script", `${name}: call a function by its own name`]]),
  ...["dispatchEvent", "click", "focus", "blur", "requestSubmit"].map((name) => [name, ["script", `${name}: a page does not raise its own events`]]),
  ...["animate", "getAnimations", "animation", "animationName", "transition", "startViewTransition", "requestVideoFrameCallback", "captureStream"]
    .map((name) => [name, ["clock", `${name}: nothing moves by itself; draw from progress`]]),
  ...["cssText", "insertRule", "adoptedStyleSheets", "replaceSync"].map((name) => [name, ["style", `${name}: set one style property at a time`]]),
  ...["src", "srcset", "cookie", "localStorage", "sessionStorage", "indexedDB"].map((name) => [name, ["network", `${name}: a page loads and stores nothing`]]),
] as [string, [SandboxWidgetRule, string]][]);

/** Methods newer than the oldest player's browser (Chromium 101). */
const NEWER_METHODS = new Set([
  "sumPrecise", "findLast", "findLastIndex", "getOrInsertComputed", "f16round", "toSorted", "toReversed", "toSpliced", "with", "groupBy", "withResolvers", "fromAsync", "isWellFormed", "toWellFormed", "union", "intersection",
  "difference", "symmetricDifference", "isSubsetOf", "isSupersetOf", "isDisjointFrom", "checkVisibility", "showPopover", "hidePopover", "togglePopover", "moveBefore", "getOrInsert",
]);

const GLOBALS = new Set([
  "undefined", "NaN", "Infinity", "Number", "String", "Boolean", "Array", "Map", "Set", "Object", "Math", "Error", "RangeError", "TypeError",
  "parseFloat", "parseInt", "isFinite", "isNaN", "Path2D", "Float32Array", "Float64Array", "Int32Array", "Uint8Array", "Uint8ClampedArray",
  "document", "window", "parent", "addEventListener", "innerWidth", "innerHeight", "devicePixelRatio",
]);
const MATH = "abs acos acosh asin asinh atan atanh atan2 cbrt ceil clz32 cos cosh exp expm1 floor fround hypot imul log log1p log2 log10 max min pow round sign sin sinh sqrt tan tanh trunc";
const HELD = new Map<string, Set<string>>([
  ["window", new Set(["addEventListener", "parent", "innerWidth", "innerHeight", "devicePixelRatio"])],
  ["parent", new Set(["postMessage"])],
  ["Object", new Set(["keys", "values", "entries"])],
  ["Math", new Set((MATH + " PI E LN2 LN10 LOG2E LOG10E SQRT2 SQRT1_2").split(" "))],
  ["document", new Set(["getElementById", "querySelector", "querySelectorAll", "createElement", "createElementNS", "addEventListener", "body"])],
  ["Array", new Set(["from", "isArray"])],
  ["Number", new Set(["isFinite", "isNaN", "isInteger", "isSafeInteger", "parseInt", "parseFloat"])],
]);
const LISTENED = new RegExp(policy.events, "u");
const ITERATES = new Set(["forEach", "map", "filter", "some", "every", "find", "findIndex", "findLast", "findLastIndex", "reduce", "reduceRight", "flatMap", "sort"]);
const METHODS = new Set((MATH + " getElementById querySelector querySelectorAll createElement createElementNS addEventListener postMessage " +
  "setAttribute setAttributeNS removeAttribute getAttribute append appendChild prepend replaceChildren remove contains toggle add get set has delete clear " +
  "getBoundingClientRect preventDefault stopPropagation getContext beginPath closePath moveTo lineTo arc arcTo ellipse rect bezierCurveTo quadraticCurveTo " +
  "fill stroke fillRect strokeRect clearRect fillText strokeText measureText save restore scale translate rotate transform setTransform resetTransform setLineDash " +
  "keys values entries from isArray isFinite isNaN isInteger isSafeInteger parseInt parseFloat toFixed toPrecision toString " +
  "at push pop shift unshift slice includes indexOf lastIndexOf join trim startsWith endsWith toUpperCase toLowerCase substring padStart padEnd repeat").split(" "));
const WRITABLE = new Set(("textContent className value checked disabled hidden width height fillStyle strokeStyle lineWidth lineCap lineJoin globalAlpha font textAlign textBaseline").split(" "));
const READABLE = new Set(("type target currentTarget data state progress seq v length size id dataset body parent innerWidth innerHeight devicePixelRatio " +
  "clientX clientY offsetX offsetY pointerId pointerType button buttons key code deltaX deltaY ctrlKey shiftKey altKey metaKey " +
  "top bottom left right x y offsetWidth offsetHeight clientWidth clientHeight valueAsNumber PI E LN2 LN10 LOG2E LOG10E SQRT2 SQRT1_2").split(" "));
const FLIP = new Map([["<", ">"], ["<=", ">="], [">", "<"], [">=", "<="]]);
const IMPLICIT = new Set(["toString", "valueOf", "toJSON", "then", "handleEvent"]);

/* Text that names an address, in script and markup alike. */

const NAMESPACE = /^http:\/\/www\.w3\.org\/(?:2000\/svg|1999\/xlink|1999\/xhtml)$/u;
function addressIn(text: string): boolean {
  if (NAMESPACE.test(text)) return false;
  return /(?:^|[^a-z])(?:https?|wss?|ftp|file):\/\//iu.test(text) || /^\s*\/\/[^\s/]/u.test(text) || /^\s*(?:javascript|data|blob|vbscript):\S/iu.test(text)
    || /url\(\s*["']?(?!\s*["']?#)/iu.test(text);
}

/* Styles. */

const NEWER_CSS: readonly [RegExp, string][] = [
  [/:has\(/iu, ":has()"], [/@container\b/iu, "@container"], [/@scope\b/iu, "@scope"], [/@starting-style\b/iu, "@starting-style"], [/\b(?:\d+(?:\.\d+)?|\.\d+)[sld]v(?:h|w|min|max)\b/iu, "small, large and dynamic viewport units"],
  [/\b(?:color-mix|oklch|oklab|lch|lab|light-dark)\(/iu, "newer colour functions"], [/\bsubgrid\b/iu, "subgrid"], [/(?:^|[;{\s])(?:translate|rotate|scale)\s*:/iu, "translate, rotate and scale as properties (use transform)"],
  [/(?:^|[;{}\s])&/u, "nested rules"], [/@media[^{]*[<>]/iu, "ranges in @media"], [/\btext-wrap\s*:/iu, "text-wrap"],
];
function checkStyle(source: string, report: Report, line?: number): void {
  // Scan once. A comment opener inside a string is text, and quotes inside comments have no effect.
  let css = "";
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!;
    if (c === "/" && source[i + 1] === "*") {
      i = source.indexOf("*/", i + 2);
      if (i < 0) return report("style", "Unclosed comment", line);
      i++;
      css += " ";
    } else if (c === '"' || c === "'") {
      while (++i < source.length && source[i] !== c) {
        if (/[\\\r\n\f]/u.test(source[i]!)) return report("style", "No escapes or line breaks in a string", line);
      }
      if (i === source.length) return report("style", "Unclosed string", line);
      css += '""';
    } else if (c === "\\" || c === "\0") return report("style", "No escapes in a style", line);
    else css += c;
  }
  if (/@(?:import|font-face)\b/iu.test(css)) report("network", "A style loads nothing", line);
  if (/@(?:-webkit-)?keyframes\b|\b(?:animation|transition)(?:-[a-z-]+)?\s*:/iu.test(css)) report("clock", "No CSS animation or transition", line);
  if (/\b(?:url|image-set|cross-fade|element|paint|image|src)\s*\(/iu.test(css)) report("url", "No address in CSS", line);
  if (/:\s*scope\b/iu.test(css)) report("browser_version", "No :scope selector", line);
  if (/\b(?:filter|box-shadow|text-shadow|will-change|perspective|zoom|mask|clip-path)\s*:|\b(?:blur|drop-shadow|calc|var|matrix3?d?|scale[xyz3d]*|repeat)\s*\(/iu.test(css)) {
    report("style", "No filters, shadows or expensive surfaces", line);
  }
  // A dimension starts at a token boundary, never partway through a hash color or identifier.
  for (const token of css.matchAll(/(?<![#\w.\u0080-\u{10ffff}-])[+-]?(?:\d*\.\d+|\d+)(?:e[+-]?\d+)?(?:[a-z]+|%)/giu)) {
    const value = Math.abs(Number.parseFloat(token[0]));
    if (value > 4096 ||
        (/(?:v[hw]|vmin|vmax|%|em|rem|ex|ch|cm|in|mm|pc|pt)$/iu.test(token[0]) && value > 200)) {
      report("style", "Oversized CSS dimension", line);
    }
  }
  for (const [pattern, name] of NEWER_CSS) if (pattern.test(css)) report("browser_version", `${name}: newer than the oldest player's browser (Chromium 101)`, line);
}

/* The script. */

interface Binding {
  name: string;
  kind: "let" | "const" | "var" | "function" | "param" | "catch";
  /** What it is declared with, when it is one plain name. */
  init?: Ast;
  assigned: Ast[];
  /** A loop's counter: the numbers it takes. */
  range?: Range;
}
interface Range { min: number; max: number }
interface Scope { up?: Scope; names: Map<string, Binding>; functionScope: boolean }

const FUNCTIONS = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"]);
type FunctionAst = Ast & { params: Ast[]; body: Ast };
const isFunction = (node: Ast | null | undefined): node is FunctionAst => Boolean(node) && FUNCTIONS.has(node!.type);

function children(node: Ast): Ast[] {
  const result: Ast[] = [];
  for (const key of Object.keys(node)) {
    if (key === "type" || key === "start" || key === "end" || key === "loc") continue;
    const value = node[key];
    if (Array.isArray(value)) { for (const item of value) if (item && typeof item.type === "string") result.push(item); }
    else if (value && typeof value === "object" && typeof value.type === "string") result.push(value);
  }
  return result;
}

const memberName = (node: Ast): string | undefined => {
  if (!node.computed) return node.property.type === "Identifier" ? node.property.name : undefined;
  return literalText(node.property);
};
const keyName = (node: Ast): string | undefined => (!node.computed && node.key.type === "Identifier" ? node.key.name : literalText(node.key));
function literalText(node: Ast | undefined): string | undefined {
  if (node?.type === "Literal" && (typeof node.value === "string" || typeof node.value === "number")) return String(node.value);
  if (node?.type === "TemplateLiteral" && !node.expressions.length) return node.quasis[0].value.cooked;
  return undefined;
}

class ScriptCheck {
  private readonly scopes = new Map<Ast, Scope>();
  private readonly parents = new Map<Ast, Ast>();
  private steps = 0;
  private nodes = 0;
  private readonly ranges = new Map<Ast, Range | undefined>();
  private readonly calls = new Map<Ast, Ast[] | undefined>();
  private readonly references = new Map<Binding, Ast[]>();
  private readonly listeners = new Map<Ast, { event: string; functions: Ast[] }>();
  private readonly dataKeys = new Set<string>();
  private readonly repetitions = new Map<Ast, number>();
  private readonly callbackRuns = new Map<Ast, number>();

  private charge(count = 1): void {
    this.steps += count;
    if (this.steps > SANDBOX_WIDGET_WORK.steps) throw new Error("Analysis budget");
  }
  /** Functions kept under a property's name (`{ draw() {} }`, `view.draw = …`). */
  private readonly keyed = new Map<string, Set<Ast>>();
  /** Each loop's most turns. */
  private readonly turns = new Map<Ast, number>();
  /** Every word the script writes: its strings and its property names. */
  readonly words = new Set<string>();
  private listens = false;
  private ready = false;

  constructor(
    private readonly program: Ast,
    private readonly parsedElements: number,
    private readonly tagsById: ReadonlyMap<string, string>,
    private readonly report: (rule: SandboxWidgetRule, message: string, node?: Ast) => void,
  ) {}

  run(): void {
    this.declare(this.program, undefined, { names: new Map(), functionScope: true });
    this.visit(this.program, (node) => {
      this.collectAssigned(node);
      if (!this.isReference(node)) return;
      const binding = this.resolve(node);
      if (binding) {
        const refs = this.references.get(binding) ?? [];
        refs.push(node);
        this.references.set(binding, refs);
      }
    });
    this.visit(this.program, (node) => this.collectKeyed(node));
    this.visit(this.program, (node) => this.checkLoop(node));
    this.visit(this.program, (node) => this.checkNode(node));
    this.checkWork();
    if (!this.listens) this.report("message", "The page listens for the board's state: addEventListener(\"message\", …)");
    if (!this.ready) this.report("message", "The page says when it is ready: parent.postMessage({ type: \"oll:ready\", v: 1 }, \"*\")");
  }

  private visit(node: Ast, look: (node: Ast) => void): void {
    this.charge();
    look(node);
    for (const child of children(node)) this.visit(child, look);
  }

  /* Scopes. */

  private declare(node: Ast, parent: Ast | undefined, scope: Scope, depth = 0): void {
    if (++this.nodes > SANDBOX_WIDGET_WORK.astNodes || depth > SANDBOX_WIDGET_WORK.depth) throw new Error("AST budget");
    if (parent) this.parents.set(node, parent);
    let own = scope;
    if (isFunction(node)) {
      if (node.type === "FunctionDeclaration" && node.id) this.bind(scope, node.id, "function", node);
      own = { up: scope, names: new Map(), functionScope: true };
      if (node.type === "FunctionExpression" && node.id) this.bind(own, node.id, "function", node);
      for (const param of node.params) this.bindPattern(own, param, "param");
    } else if (["BlockStatement", "ForStatement", "ForOfStatement", "ForInStatement", "SwitchStatement", "CatchClause"].includes(node.type)
      && !(node.type === "BlockStatement" && isFunction(parent))) {
      own = { up: scope, names: new Map(), functionScope: false };
      if (node.type === "CatchClause" && node.param) this.bindPattern(own, node.param, "catch");
    }
    if (node.type === "VariableDeclaration") {
      for (const item of node.declarations) this.bindPattern(own, item.id, node.kind, item.id.type === "Identifier" ? item.init ?? undefined : undefined);
    }
    this.scopes.set(node, own);
    for (const child of children(node)) this.declare(child, node, own, depth + 1);
  }

  private bind(scope: Scope, id: Ast, kind: Binding["kind"], init?: Ast): void {
    let target = scope;
    if (kind === "var") while (!target.functionScope && target.up) target = target.up;
    const before = target.names.get(id.name);
    // A second `var` or function of the same name is another value of the one name.
    if (before) { if (init) before.assigned.push(init); return; }
    target.names.set(id.name, { name: id.name, kind, ...(init ? { init } : {}), assigned: [] });
  }

  private bindPattern(scope: Scope, pattern: Ast, kind: Binding["kind"], init?: Ast): void {
    if (pattern.type === "Identifier") this.bind(scope, pattern, kind, init);
    else if (pattern.type === "AssignmentPattern") this.bindPattern(scope, pattern.left, kind);
    else if (pattern.type === "RestElement") this.bindPattern(scope, pattern.argument, kind);
    else if (pattern.type === "ArrayPattern") { for (const item of pattern.elements) if (item) this.bindPattern(scope, item, kind); }
    else if (pattern.type === "ObjectPattern") for (const item of pattern.properties) this.bindPattern(scope, item.type === "RestElement" ? item : item.value, kind);
  }

  private resolve(id: Ast): Binding | undefined {
    for (let scope = this.scopes.get(id); scope; scope = scope.up) {
      this.charge();
      const found = scope.names.get(id.name);
      if (found) return found;
    }
    return undefined;
  }

  private isReference(node: Ast): boolean {
    const parent = this.parents.get(node);
    if (node.type !== "Identifier" || !parent) return false;
    if (parent.type === "MemberExpression") return parent.object === node || parent.computed;
    if (parent.type === "Property") return parent.value === node || parent.computed;
    if (["LabeledStatement", "BreakStatement", "ContinueStatement"].includes(parent.type)) return false;
    return true;
  }

  /* What names stand for. */

  private collectAssigned(node: Ast): void {
    const note = (target: Ast, value: Ast): void => {
      if (target.type === "Identifier") this.resolve(target)?.assigned.push(value);
      else if (target.type === "ArrayPattern") { for (const item of target.elements) if (item) note(item, value); }
      else if (target.type === "ObjectPattern") for (const item of target.properties) note(item.type === "RestElement" ? item.argument : item.value, value);
      else if (target.type === "AssignmentPattern") note(target.left, value);
    };
    if (node.type === "AssignmentExpression") note(node.left, node.operator === "=" ? node.right : node);
    if (node.type === "UpdateExpression") note(node.argument, node);
    if ((node.type === "ForOfStatement" || node.type === "ForInStatement") && node.left.type !== "VariableDeclaration") note(node.left, node);
  }

  /** The functions an expression may stand for; `undefined` when that is not known. */
  private functionsOf(node: Ast): Ast[] | undefined {
    this.charge();
    if (isFunction(node)) return [node];
    if (this.calls.has(node)) return this.calls.get(node);
    this.calls.set(node, undefined);
    if (node.type !== "Identifier") return undefined;
    const binding = this.resolve(node);
    if (!binding?.init || binding.kind === "param" || binding.kind === "catch") return undefined;
    const functions = new Set<Ast>();
    for (const value of [binding.init, ...binding.assigned]) {
      const found = this.functionsOf(value);
      if (!found) return undefined;
      this.charge(found.length);
      for (const fn of found) functions.add(fn);
    }
    const result = [...functions];
    this.calls.set(node, result);
    return result;
  }

  private collectKeyed(node: Ast): void {
    const keep = (name: string | undefined, value: Ast): void => {
      if (name === undefined) return;
      const found: Ast[] = [];
      const look = (item: Ast): void => {
        this.charge();
        const functions = isFunction(item) || (item.type === "Identifier" && this.isReference(item)) ? this.functionsOf(item) : undefined;
        if (functions) { this.charge(functions.length); found.push(...functions); return; }
        if (item.type !== "CallExpression" && item.type !== "ObjectExpression") for (const child of children(item)) look(child);
      };
      look(value);
      if (!found.length) return;
      const kept = this.keyed.get(name) ?? new Set();
      for (const item of found) kept.add(item);
      this.keyed.set(name, kept);
    };
    if (node.type === "Property" && this.parents.get(node)?.type === "ObjectExpression") {
      const key = keyName(node);
      if (key) this.dataKeys.add(key);
      keep(key, node.value);
    }
    if (node.type === "AssignmentExpression" && node.left.type === "MemberExpression" && !this.deferred(node.right)) keep(memberName(node.left), node.right);
  }

  /** A function given to an event: the browser calls it later, on its own. */
  private deferred(node: Ast): boolean {
    const parent = this.parents.get(node);
    if (parent?.type === "CallExpression" && parent.arguments[1] === node) return this.calledName(parent) === "addEventListener";
    return parent?.type === "AssignmentExpression" && parent.right === node && parent.left.type === "MemberExpression"
      && /^on[a-z]+$/u.test(memberName(parent.left) ?? "");
  }

  private calledName(call: Ast): string | undefined {
    return call.callee.type === "Identifier" ? call.callee.name : call.callee.type === "MemberExpression" ? memberName(call.callee) : undefined;
  }

  /* Loops. */

  /** The numbers an expression can be, from constants and loop counters; `undefined` when that is not known. */
  private range(node: Ast | null | undefined): Range | undefined {
    this.charge();
    if (!node || this.ranges.has(node)) return node ? this.ranges.get(node) : undefined;
    this.ranges.set(node, undefined);
    const result = this.computeRange(node);
    this.ranges.set(node, result);
    return result;
  }

  private computeRange(node: Ast): Range | undefined {
    if (node.type === "Literal" && typeof node.value === "number" && Number.isFinite(node.value)) return { min: node.value, max: node.value };
    if (node.type === "UnaryExpression" && node.operator === "-") {
      const value = this.range(node.argument);
      return value && { min: -value.max, max: -value.min };
    }
    if (node.type === "Identifier") {
      const binding = this.resolve(node);
      if (binding?.range) return binding.range;
      if (!binding?.init || binding.assigned.length) return undefined;
      return this.range(binding.init);
    }
    if (node.type === "MemberExpression" && memberName(node) === "length") {
      const size = this.collectionSize(node.object);
      return size === undefined ? undefined : { min: 0, max: size };
    }
    if (node.type === "BinaryExpression") {
      const a = this.range(node.left), b = this.range(node.right);
      if (!a || !b) return undefined;
      const all = (of: (x: number, y: number) => number): Range | undefined => {
        const values = [of(a.min, b.min), of(a.min, b.max), of(a.max, b.min), of(a.max, b.max)];
        return values.every(Number.isFinite) ? { min: Math.min(...values), max: Math.max(...values) } : undefined;
      };
      if (node.operator === "+") return all((x, y) => x + y);
      if (node.operator === "-") return all((x, y) => x - y);
      if (node.operator === "*") return all((x, y) => x * y);
      if (node.operator === "/" && (b.min > 0 || b.max < 0)) return all((x, y) => x / y);
      return undefined;
    }
    if (node.type === "CallExpression" && node.callee.type === "MemberExpression" && node.callee.object.type === "Identifier" && node.callee.object.name === "Math" && !this.resolve(node.callee.object)) {
      const name = memberName(node.callee);
      const values = node.arguments.map((argument: Ast) => this.range(argument)) as (Range | undefined)[];
      const known = values.filter((value): value is Range => Boolean(value));
      const whole = known.length === values.length;
      // Math.min(anything, 40) is at most 40: how a page bounds a number the learner chooses.
      if (name === "min" && known.length) return { min: whole ? Math.min(...known.map((value) => value.min)) : Number.NEGATIVE_INFINITY, max: Math.min(...known.map((value) => value.max)) };
      if (name === "max" && known.length) return { min: Math.max(...known.map((value) => value.min)), max: whole ? Math.max(...known.map((value) => value.max)) : Number.POSITIVE_INFINITY };
      if (["round", "floor", "ceil", "trunc"].includes(name ?? "") && values[0]) return { min: Math.floor(values[0].min), max: Math.ceil(values[0].max) };
    }
    return undefined;
  }

  private checkLoop(node: Ast): void {
    if (node.type === "WhileStatement") this.report("loop", "No while loop: use for (let i = 0; i < 40; i++) or for...of", node);
    else if (node.type === "DoWhileStatement") this.report("loop", "No do loop: use for (let i = 0; i < 40; i++) or for...of", node);
    else if (node.type === "ForInStatement") this.report("loop", "No for...in loop: use for (const key of Object.keys(thing))", node);
    else if (node.type === "ForStatement") this.checkCounted(node);
    else if (node.type === "ForOfStatement") {
      const count = this.collectionSize(node.right);
      if (count === undefined || count > SANDBOX_WIDGET_WORK.turns) this.report("loop", "Use a stable collection of known size", node);
      else this.turns.set(node, count);
    }
  }

  private checkCounted(node: Ast): void {
    const refuse = (why: string): void => this.report("loop", `A for loop counts to a number it can be held to: ${why}`, node);
    if (!node.init || !node.test || !node.update) return refuse("write its start, its end and its step");
    const first = node.init.type === "VariableDeclaration" && node.init.kind === "let" ? node.init.declarations[0] : undefined;
    if (first?.id.type !== "Identifier" || node.init.declarations.length !== 1) return refuse("declare its counter with let");
    const counter = this.scopes.get(node)!.names.get(first.id.name)!;
    const isCounter = (item: Ast): boolean => item.type === "Identifier" && this.resolve(item) === counter;
    const test = node.test as Ast;
    if (test.type !== "BinaryExpression" || !FLIP.has(test.operator) || (!isCounter(test.left) && !isCounter(test.right))) return refuse("compare its counter with the end by <, <=, > or >=");
    const end = isCounter(test.left) ? test.right : test.left;
    const comparison: string = isCounter(test.left) ? test.operator : FLIP.get(test.operator)!;
    const up = comparison.startsWith("<");
    const update = node.update as Ast;
    let step: number | undefined;
    if (update.type === "UpdateExpression" && isCounter(update.argument)) step = update.operator === "++" ? 1 : -1;
    else if (update.type === "AssignmentExpression" && isCounter(update.left) && (update.operator === "+=" || update.operator === "-=")) {
      const by = this.range(update.right);
      if (by && by.min === by.max && Number.isFinite(by.min) && by.min !== 0) {
        step = update.operator === "+=" ? by.min : -by.min;
      }
    }
    if (step === undefined) return refuse("step its counter by a fixed number (i++ or i += 2)");
    if (up !== (step > 0)) return refuse("its step goes away from its end");
    if (counter.assigned.length > 1) return refuse("change its counter only in its step");
    const from = this.range(first.init), to = this.range(end);
    const start = up ? from?.min : from?.max, stop = up ? to?.max : to?.min;
    if (start === undefined || !Number.isFinite(start)) return refuse("start from a number, a constant or another counter");
    if (stop === undefined || !Number.isFinite(stop)) return refuse("end at a number, a constant, a list's length, or Math.min(value, 40)");
    // Addition by a fixed step is monotone. Simulate the longest run with actual JS rounding,
    // including the last update. Stop immediately if the advance stalls.
    if (!from || ![from.min, from.max, stop, step].every((x) => Math.abs(x) <= Number.MAX_SAFE_INTEGER)) return refuse("use finite, safe bounds");
    const inclusive = comparison.endsWith("=");
    let turns = 0;
    for (let x = start; up ? (inclusive ? x <= stop : x < stop) : (inclusive ? x >= stop : x > stop); x += step) {
      this.charge();
      if (x + step === x || Math.abs(x + step) > Number.MAX_SAFE_INTEGER) return refuse("the step must advance at every turn");
      if (++turns > SANDBOX_WIDGET_WORK.turns) return refuse("at most 10000 turns");
    }
    counter.range = { min: Math.min(from.min, stop), max: Math.max(from.max, stop) };
    this.turns.set(node, turns);
  }

  // Follow only immutable constructions. An alias or escape anywhere invalidates the bound.
  private readonly sizes = new Map<Ast, number | undefined>();

  private stable(binding: Binding): boolean {
    if (!binding.init || binding.assigned.length || binding.kind !== "const") return false;
    return (this.references.get(binding) ?? []).every((ref) => {
      this.charge();
      const parent = this.parents.get(ref)!;
      if (parent.type === "VariableDeclarator") return parent.id === ref;
      if (parent.type === "ForOfStatement") return parent.right === ref;
      if (parent.type === "CallExpression") return parent.arguments[0] === ref && (this.staticCall(parent, "Object", "keys") || this.staticCall(parent, "Array", "from"));
      if (parent.type !== "MemberExpression" || parent.object !== ref) return false;
      const next = this.parents.get(parent)!;
      if (this.writes(parent)) return false;
      if (next.type !== "CallExpression" || next.callee !== parent) return true;
      return ITERATES.has(memberName(parent) ?? "") || memberName(parent) === "at";
    });
  }

  private staticCall(node: Ast, owner: string, method: string): boolean {
    return node.callee.type === "MemberExpression" && memberName(node.callee) === method &&
      node.callee.object.type === "Identifier" && node.callee.object.name === owner && !this.resolve(node.callee.object);
  }

  private collectionSize(node?: Ast): number | undefined {
    this.charge();
    if (!node || this.sizes.has(node)) return node ? this.sizes.get(node) : undefined;
    this.sizes.set(node, undefined);
    const size = this.sizeOf(node);
    if (size === undefined || !Number.isSafeInteger(size) || size < 0) return undefined;
    this.sizes.set(node, size);
    return size;
  }

  private sizeOf(node: Ast): number | undefined {
    if (node.type === "Literal" && typeof node.value === "string") return node.value.length;
    if (node.type === "ArrayExpression" && node.elements.every((item: Ast | null) => item?.type !== "SpreadElement")) return node.elements.length;
    if (node.type === "Identifier") {
      const binding = this.resolve(node);
      if (binding && this.stable(binding)) return this.collectionSize(binding.init);
    }
    if (node.type !== "CallExpression" && node.type !== "NewExpression") return undefined;
    const first: Ast | undefined = node.arguments[0];
    if (this.staticCall(node, "Object", "keys") && first) {
      const binding = first.type === "Identifier" ? this.resolve(first) : undefined;
      const value = binding && this.stable(binding) ? binding.init : first;
      if (value?.type === "ObjectExpression" && value.properties.every((p: Ast) => p.type === "Property" && keyName(p) !== undefined)) return value.properties.length;
    }
    if (this.staticCall(node, "Array", "from")) return this.lengthOf(first)?.max ?? this.collectionSize(first);
    if (node.callee.type === "Identifier" && node.callee.name === "Array" && !this.resolve(node.callee)) {
      return node.arguments.length === 1 ? this.range(first)?.max : node.arguments.length;
    }
    if (node.callee.type === "MemberExpression" && ["map", "filter"].includes(memberName(node.callee) ?? "")) return this.collectionSize(node.callee.object);
    return undefined;
  }

  /* Calls and work. */

  /** The functions this one node may run now: a name that stands for one, a property one is kept under, one written here. */
  private reaches(node: Ast): Ast[] {
    if (this.deferred(node)) return [];
    if (isFunction(node)) {
      const parent = this.parents.get(node);
      const kept = node.type === "FunctionDeclaration" || parent?.type === "VariableDeclarator" || parent?.type === "Property" || parent?.type === "AssignmentExpression";
      return kept ? [] : [node];
    }
    if (node.type === "Identifier" && this.isReference(node)) {
      const parent = this.parents.get(node);
      if (parent?.type === "VariableDeclarator" && parent.id === node) return [];
      if (parent?.type === "AssignmentExpression" && parent.left === node) return [];
      if (isFunction(parent) && (parent.id === node || parent.params.includes(node))) return [];
      return this.functionsOf(node) ?? [];
    }
    if (node.type === "MemberExpression") {
      const parent = this.parents.get(node);
      if (parent?.type === "AssignmentExpression" && parent.left === node) return [];
      return [...(this.keyed.get(memberName(node) ?? "") ?? [])];
    }
    return [];
  }

  private checkWork(): void {
    const limit = SANDBOX_WIDGET_WORK.total;
    const sat = (n: number): number => Math.min(n, limit + 1);
    // Count immediate work, registrations, and deferred work by event in the same traversal.
    type Cost = Map<string, number>;
    const done = new Map<Ast, Cost>(), open = new Set<Ast>();
    const add = (out: Cost, part: Cost, times = 1): void => {
      this.charge(part.size);
      for (const [key, value] of part) out.set(key, sat((out.get(key) ?? 0) + sat(times * value)));
    };
    const cost = (fn: Ast): Cost => {
      this.charge();
      const known = done.get(fn);
      if (known) return known;
      if (open.has(fn)) {
        this.report("recursion", this.nameOf(fn) + " runs itself again", fn);
        return new Map();
      }
      if (open.size >= SANDBOX_WIDGET_WORK.depth) throw new Error("Call depth");
      open.add(fn);
      const out: Cost = new Map([["work", 1]]);
      for (const child of children(fn)) add(out, weigh(child));
      done.set(fn, out);
      open.delete(fn);
      return out;
    };
    const weigh = (node: Ast): Cost => {
      this.charge();
      const out: Cost = new Map();
      if (node.type === "ForStatement" || node.type === "ForOfStatement") {
        const n = this.turns.get(node) ?? 0;
        out.set("work", 1 + 3 * n);
        if (node.init) add(out, weigh(node.init));
        if (node.right) add(out, weigh(node.right));
        if (node.left) add(out, weigh(node.left), n);
        if (node.test) add(out, weigh(node.test), n + 1);
        if (node.update) add(out, weigh(node.update), n);
        add(out, weigh(node.body), n);
        return out;
      }
      const listener = this.listeners.get(node);
      if (listener) {
        out.set("listeners", 1);
        for (const fn of listener.functions) {
          const body = cost(fn);
          if (body.get("listeners")) this.report("work", "Register listeners only at startup", node);
          out.set(listener.event, sat((out.get(listener.event) ?? 0) + (body.get("work") ?? 0)));
        }
      }
      // Only the callback runs per item. Its receiver and the other arguments are evaluated once.
      for (const fn of this.reaches(node)) add(out, cost(fn), this.callbackRuns.get(node) ?? 1);
      if (isFunction(node)) return out;
      const repeat = this.repetitions.get(node) ?? 1;
      if (node.type === "CallExpression" && ["createElement", "createElementNS"].includes(this.calledName(node) ?? "")) out.set("elements", 1);
      if (node.type === "CallExpression" || node.type === "NewExpression") out.set("work", sat(1 + repeat));
      else if (node.type === "AssignmentExpression" || node.type === "UpdateExpression" || node.type === "BinaryExpression") out.set("work", 1);
      for (const child of children(node)) add(out, weigh(child));
      return out;
    };
    const amounts = cost(this.program);
    this.visit(this.program, (node) => { if (isFunction(node)) cost(node); });
    if (this.parsedElements + (amounts.get("elements") ?? 0) > limits.elements) this.report("work", "Too many created elements");
    if ((amounts.get("listeners") ?? 0) > limits.listeners) this.report("work", "Too many listeners");
    let total = 0;
    for (const [name, amount] of amounts) {
      if (name === "listeners" || name === "elements") continue;
      if (amount > limit) this.report("work", name + " exceeds the work budget");
      total = sat(total + amount);
    }
    if (total > limit) this.report("work", "Combined widget work exceeds " + limit + " steps");
  }

  private lengthOf(node: Ast | undefined): Range | undefined {
    if (node?.type !== "ObjectExpression") return undefined;
    const length = node.properties.length === 1 && node.properties[0].type === "Property" && keyName(node.properties[0]) === "length" ? node.properties[0] : undefined;
    return length ? this.range(length.value) ?? { min: 0, max: Number.POSITIVE_INFINITY } : undefined;
  }

  private nameOf(fn: Ast): string {
    if (fn === this.program) return "The script";
    const parent = this.parents.get(fn);
    if (fn.id) return `${fn.id.name}()`;
    if (parent?.type === "VariableDeclarator" && parent.id.type === "Identifier") return `${parent.id.name}()`;
    if (parent?.type === "Property") return `${keyName(parent) ?? "a function"}()`;
    if (parent?.type === "CallExpression" && this.deferred(fn)) return `The ${literalText(parent.arguments[0]) ?? "event"} listener`;
    return "A function";
  }

  /* Everything else, a node at a time. */

  private checkNode(node: Ast): void {
    switch (node.type) {
      case "Identifier": this.checkName(node); break;
      case "ThisExpression": case "SpreadElement": case "RestElement": case "AssignmentPattern":
        this.report("script", "Use plain names and explicit arguments", node); break;
      case "ForOfStatement":
        if (node.left.type !== "VariableDeclaration") this.report("script", "Declare a fresh iteration binding", node);
        break;
      case "VariableDeclaration":
        if (node.kind === "var") this.report("script", "Use block-scoped let or const", node);
        break;
      case "UnaryExpression":
        if (node.operator === "delete") this.report("script", "No deletion of properties", node);
        break;
      case "AssignmentExpression":
        if (!["Identifier", "MemberExpression"].includes(node.left.type)) this.report("script", "Assign one name at a time", node);
        break;
      case "MemberExpression": this.checkMember(node); break;
      case "CallExpression": this.checkCall(node); break;
      case "NewExpression": {
        const name = node.callee.type === "Identifier" && !this.resolve(node.callee) ? node.callee.name : undefined;
        if (!name || !/^(?:Array|Map|Set|Path2D|(?:Float32|Float64|Int32|Uint8|Uint8Clamped)Array|(?:Range|Type)?Error)$/u.test(name)) this.report("script", "new is for the page's built-ins (new Map, new Path2D)", node);
        if (/Array$/u.test(name ?? "")) this.checkSize(node.arguments[0], node);
        break;
      }
      case "ImportExpression": case "ImportDeclaration": case "MetaProperty": this.report("network", "A page imports nothing", node); break;
      case "ClassDeclaration": case "ClassExpression": this.report("script", "No classes: use plain functions", node); break;
      case "WithStatement": case "DebuggerStatement": this.report("script", `No ${node.type === "WithStatement" ? "with" : "debugger"}`, node); break;
      case "TaggedTemplateExpression": this.report("script", "No tagged templates", node); break;
      case "AwaitExpression": case "YieldExpression": this.report("clock", "No await or yield: draw at once", node); break;
      case "FunctionDeclaration": case "FunctionExpression": case "ArrowFunctionExpression":
        if (node.async || node.generator) this.report("clock", "No async functions or generators: draw at once", node);
        break;
      case "Property": this.checkProperty(node); break;
      case "Literal":
        if (typeof node.value === "string") { this.words.add(node.value); this.checkText(node.value, node); }
        if (node.bigint) this.report("script", "No BigInt", node);
        if (node.regex) this.report("script", "No regular expressions", node);
        break;
      case "TemplateElement":
        this.words.add(node.value.cooked ?? "");
        this.checkText(node.value.cooked ?? "", node);
        break;
      default: break;
    }
  }

  private checkText(text: string, node: Ast): void {
    if (addressIn(text)) this.report("url", "No address in the script: a page loads nothing and goes nowhere", node);
  }

  private writes(node: Ast): boolean {
    const p = this.parents.get(node);
    return Boolean(p && ((p.type === "AssignmentExpression" && p.left === node) || p.type === "UpdateExpression" ||
      (p.type === "ForOfStatement" && p.left === node) || (p.type === "UnaryExpression" && p.operator === "delete")));
  }

  private checkName(node: Ast): void {
    if (!this.isReference(node) || this.resolve(node)) return;
    const name: string = node.name;
    const parent = this.parents.get(node)!;
    const denied = NAMED.get(name);
    if (denied) return this.report(...denied, node);
    if (!GLOBALS.has(name)) return this.report("name", "'" + name + "' is not declared here", node);
    if (this.writes(node)) return this.report("script", "No changes to globals", node);
    if (["undefined", "NaN", "Infinity", "innerWidth", "innerHeight", "devicePixelRatio"].includes(name)) return;
    if ((parent.type === "CallExpression" || parent.type === "NewExpression") && parent.callee === node &&
      !["window", "parent", "Object", "Math", "document"].includes(name)) return;
    const member = parent.type === "MemberExpression" && parent.object === node ? memberName(parent) : undefined;
    if (!member || !HELD.get(name)?.has(member)) this.report("name", "Use an allowed member of " + name, node);
    if (this.writes(parent)) this.report("script", "No changes to built-ins", node);
  }

  private checkMember(node: Ast): void {
    const name = memberName(node);
    const owner = this.parents.get(node)!;
    const onGlobal = node.object.type === "Identifier" && !this.resolve(node.object);
    if (name === undefined) {
      const index = this.range(node.property);
      if (!index || index.min < 0 || index.max > SANDBOX_WIDGET_WORK.turns || !Number.isSafeInteger(index.min) || !Number.isSafeInteger(index.max)) {
        this.report("script", "Use a bounded numeric index or a literal property", node);
      }
      if (this.writes(node)) this.report("script", "No computed writes", node);
      return;
    }
    this.words.add(name);
    const denied = (!GLOBAL_ONLY.has(name) || onGlobal ? NAMED.get(name) : undefined) ?? MEMBERS.get(name);
    if (denied) this.report(...denied, node);
    if (NEWER_METHODS.has(name)) this.report("browser_version", name + " requires a newer browser", node);
    if (this.writes(node)) {
      if (!WRITABLE.has(name) || node.computed || onGlobal) this.report("script", "Cannot write " + name, node);
      if (name === "width" || name === "height") {
        const size = owner.type === "AssignmentExpression" && owner.operator === "=" ? this.range(owner.right) : undefined;
        if (!size || size.min < 0 || size.max > limits.canvasSide) this.report("work", "Unbounded canvas dimension", node);
      }
    }
    const called = owner.type === "CallExpression" && owner.callee === node;
    const numeric = /^(?:0|[1-9][0-9]*)$/u.test(name) && Number(name) <= SANDBOX_WIDGET_WORK.turns;
    if (!called && !numeric && !READABLE.has(name) && !policy.svgAttrs.includes(name) && !WRITABLE.has(name) && !this.dataKeys.has(name)) {
      this.report("script", "Unknown data property " + name, node);
    }
    if (!called && (METHODS.has(name) || ITERATES.has(name) || this.keyed.has(name)) && !["from", "fill", "stroke", "transform"].includes(name)) {
      this.report("script", "No method aliases", node);
    }
    if (["source", "view", "ownerDocument", "parentWindow", "contentWindow", "frameElement", "location", "globalThis", "self",
      "style", "styleSheets", "sheet", "attributes", "scripts", "currentScript", "shadowRoot", "classList", "timeStamp", "origin",
      "getPrototypeOf", "__lookupGetter__", "__lookupSetter__", "caller", "callee", "arguments", "iterator", "toPrimitive"].includes(name)) {
      this.report("script", "Restricted property " + name, node);
    }
    if (name === "parent" && !(onGlobal && node.object.name === "window" && owner.type === "MemberExpression" && memberName(owner) === "postMessage")) {
      this.report("script", "Use parent only for postMessage", node);
    }
    if (name === "postMessage") {
      const parent = this.parents.get(node);
      const object = node.object as Ast;
      const toBoard = (object.type === "Identifier" && object.name === "parent" && !this.resolve(object))
        || (object.type === "MemberExpression" && memberName(object) === "parent" && object.object.type === "Identifier" && object.object.name === "window" && !this.resolve(object.object));
      if (!toBoard || parent?.type !== "CallExpression" || parent.callee !== node) this.report("message", "postMessage is only for the board: parent.postMessage(…)", node);
    }
  }

  private checkProperty(node: Ast): void {
    const name = keyName(node);
    if (node.kind !== "init" || node.computed || !name || IMPLICIT.has(name) || MEMBERS.has(name) || NEWER_METHODS.has(name)) {
      this.report("script", "Use explicit, ordinary data properties", node);
    }
    if (!name) return;
    this.words.add(name);
    if (this.parents.get(node)?.type === "ObjectPattern") {
      const denied = NAMED.get(name) ?? MEMBERS.get(name);
      if (denied) this.report(...denied, node);
      if (!["type", "state", "progress", "seq", "v", "label", "from"].includes(name)) this.report("script", "Restricted destructuring", node);
    }
  }

  private checkListened(kind: string, node: Ast): void {
    if (!LISTENED.test(kind)) this.report("clock", `'${kind}' is not an event a page listens for`, node);
    if (kind === "message") this.listens = true;
  }

  private checkSize(size: Ast | undefined, node: Ast): void {
    if (!size) return;
    const collection = node.type === "NewExpression" ? this.collectionSize(size) : undefined;
    const range = collection === undefined ? this.range(size) : { min: 0, max: collection };
    if (!range || !Number.isSafeInteger(range.max) || range.max > SANDBOX_WIDGET_WORK.turns || range.min < 0) {
      this.report("work", `Use a bounded list or text size, at most ${SANDBOX_WIDGET_WORK.turns}`, node);
    } else this.repetitions.set(node, range.max);
  }

  private checkCall(node: Ast): void {
    const callee = node.callee as Ast;
    const name = this.calledName(node);
    if (callee.type === "Identifier") {
      if (this.resolve(callee) && !this.functionsOf(callee)) this.report("script", `Call a function by the name it was written under, not through '${callee.name}'`, node);
    } else if (callee.type === "MemberExpression") {
      if (callee.computed) this.report("script", "Call a method by its name, not by an index", node);
      else if (name && NEWER_METHODS.has(name) && !this.keyed.has(name)) this.report("browser_version", `${name}(): newer than the oldest player's browser (Chromium 101)`, node);
    } else if (!isFunction(callee)) this.report("script", "Call a function by its name", node);
    const [first, second] = node.arguments as Ast[];
    const text = literalText(first);
    if (name === "Array" && node.arguments.length === 1) this.checkSize(first, node);
    if (name === "repeat" || name === "padStart" || name === "padEnd") this.checkSize(first, node);
    if (callee.type === "MemberExpression" && name) {
      if ((!METHODS.has(name) && !ITERATES.has(name)) || this.keyed.has(name)) this.report("script", "Unsupported method " + name, node);
      if (ITERATES.has(name) || name === "from") {
        const from = name === "from";
        const count = from ? this.collectionSize(node) : this.collectionSize(callee.object);
        const callback = from ? second : first;
        const functions = callback && this.functionsOf(callback);
        if (count === undefined || count > SANDBOX_WIDGET_WORK.turns || name === "flatMap" || name === "sort") {
          this.report("loop", "Iteration needs a stable, bounded collection", node);
          this.report("work", "Cannot bound " + name, node);
        } else {
          this.repetitions.set(node, count);
          if (callback) this.callbackRuns.set(callback, count);
        }
        if ((!from || callback) && (!functions || functions.some((fn) => fn.params.length > (name.startsWith("reduce") ? 3 : 2)))) {
          this.report("script", "Give iteration a known callback without access to its collection", node);
        }
      }
    }
    if (name === "addEventListener") {
      const functions = second && this.functionsOf(second);
      if (text === undefined || !functions) this.report("script", "Give a named event a known listener", node);
      else {
        this.checkListened(text, node);
        this.listeners.set(node, { event: text, functions });
      }
    }
    if (name === "createElement" || name === "createElementNS") {
      const tag = name === "createElement" ? text : literalText(second);
      const ns = name === "createElement" ? HTML_NS : this.constantString(first);
      if (!tag || !ns) this.report("markup", "Write out the element name and namespace", node);
      else checkElement(tag, ns, (rule, message) => this.report(rule, message, node), true);
    }
    if (name === "removeAttribute") {
      if (!text || policy.protectedAttrs.includes(text) ||
          !(policy.htmlAttrs.includes(text) || policy.svgAttrs.includes(text) || extra.test(text))) {
        this.report("markup", "Write out a removable attribute name", node);
      }
    }
    if ((name === "setAttribute" || name === "setAttributeNS") && callee.type === "MemberExpression") {
      const [key, value] = name === "setAttribute" ? [text, second] : [literalText(second), node.arguments[2] as Ast | undefined];
      if (!key || (name === "setAttributeNS" && !(first?.value === null || (text === XLINK_NS && key === "xlink:href")))) {
        this.report("markup", "Write out an allowed attribute and namespace", node);
      } else {
        const attribute = this.constantString(value);
        const report: Report = (rule, message) => this.report(rule, message, node);
        checkAttribute(key, attribute, report);
        if (key === "width" || key === "height") checkCanvasDimension(this.elementTag(callee.object), attribute, report);
      }
    }
    if (name === "setProperty" && text !== undefined && /^(?:-webkit-)?(?:animation|transition)/u.test(text)) this.report("clock", "No CSS animation or transition: draw from progress", node);
    if (name === "getContext" && text !== "2d") this.report("script", "A canvas is drawn with getContext(\"2d\")", node);
    if (name === "postMessage") this.checkPosted(first, node);
  }

  /** Resolve simple element references. Unknown receivers retain the conservative canvas bound. */
  private elementTag(node: Ast): string | undefined {
    for (let depth = 0; depth < SANDBOX_WIDGET_WORK.depth; depth++) {
      this.charge();
      if (node.type === "Identifier") {
        const binding = this.resolve(node);
        if (!binding?.init || binding.assigned.length) return undefined;
        node = binding.init;
        continue;
      }
      if (node.type !== "CallExpression") return undefined;
      const first = this.constantString(node.arguments[0]);
      switch (this.calledName(node)) {
        case "createElement": return first;
        case "createElementNS": return this.constantString(node.arguments[1]);
        case "getElementById": return first && this.tagsById.get(first);
        case "querySelector":
          if (first?.startsWith("#")) return this.tagsById.get(first.slice(1));
          return first && /^[a-z]+$/iu.test(first) ? first.toLowerCase() : undefined;
        default: return undefined;
      }
    }
    return undefined;
  }

  private constantString(value?: Ast): string | undefined {
    if (value?.type === "Identifier") {
      const binding = this.resolve(value);
      return binding?.kind === "const" ? literalText(binding.init) : undefined;
    }
    return literalText(value);
  }

  private checkPosted(message: Ast | undefined, node: Ast): void {
    const fields = message?.type === "ObjectExpression" ? message.properties as Ast[] : [];
    const data = Object.create(null);
    for (const field of fields) {
      const key = field.type === "Property" && keyName(field);
      if (!key || Object.hasOwn(data, key) || field.value.type !== "Literal") return this.report("message", "Use unique literal message fields", node);
      data[key] = field.value.value;
    }
    const posted = readSandboxWidgetMessage(data);
    if (!posted || node.arguments.length !== 2 || literalText(node.arguments[1]) !== "*") this.report("message", "Expected oll:ready, oll:play or oll:error with version 1", node);
    if (posted?.type === "oll:ready") this.ready = true;
  }
}

/* The markup. */

const FRAMES = new Set(["iframe", "frame", "frameset", "object", "embed", "portal", "fencedframe"]);
const LOADS = new Set(["img", "image", "link", "video", "audio", "source", "track", "picture", "feimage", "base"]);
const extra = new RegExp(policy.extra, "u"), fragment = new RegExp(policy.fragment, "u"), paint = new RegExp(policy.paint, "u");

function checkElement(tag: string, ns: string, report: Report, created = false): void {
  const name = tag.toLowerCase();
  if (FRAMES.has(name)) report("frame", "No nested frames");
  else if (LOADS.has(name)) report("network", "No external resources");
  else if (/^(?:animate|animatemotion|animatetransform|set|marquee)$/u.test(name)) report("clock", "No autonomous animation");
  else if (ns === HTML_NS && !created && (tag === "script" || tag === "style")) return;
  else if (!(ns === HTML_NS ? policy.html.includes(tag) : ns === SVG_NS && policy.svg.includes(tag))) {
    report("markup", "Unsupported element or namespace: " + tag);
  }
}

/** Without a static receiver, the prelude checks the actual element and namespace again. */
function checkAttribute(name: string, value: string | undefined, report: Report, el?: DefaultTreeAdapterTypes.Element): void {
  const allowed = el ? (el.namespaceURI === SVG_NS ? policy.svgAttrs : policy.htmlAttrs).includes(name)
    : policy.svgAttrs.includes(name) || policy.htmlAttrs.includes(name);
  if (/^on/iu.test(name)) report("script", "Listen with addEventListener");
  if (!allowed && !extra.test(name)) report("markup", "Unsupported attribute " + name);
  if (name === "visibility" && value !== undefined && !policy.visibility.includes(value)) {
    report("markup", "SVG visibility must be visible, hidden or collapse");
  }
  if (name === "href" || name === "xlink:href") {
    if ((el && el.tagName !== "use") || !value || !fragment.test(value)) report("url", "Only a local fragment on SVG use");
  } else if (name === "xmlns" || name === "xmlns:xlink") {
    if (el?.tagName !== "svg" || value !== (name === "xmlns" ? SVG_NS : XLINK_NS)) report("markup", "Unsupported namespace");
  } else if (name === "style") {
    if (!el || value === undefined) report("style", "Write CSS in markup");
    else checkStyle(value, report);
  } else if (value && !paint.test(value) && (addressIn(value) || /\\|\/\*|(?:url|image-set)\s*\(/iu.test(value))) report("url", "Unsupported attribute value");
  if (el?.tagName === "input" && name === "type" && !policy.inputTypes.includes(value ?? "")) report("markup", "Unsupported input type");
  if (el && (name === "width" || name === "height")) checkCanvasDimension(el.tagName, value, report);
}

function checkCanvasDimension(tag: string | undefined, value: string | undefined, report: Report): void {
  if ((!tag || tag === "canvas") && (!value || !/^\d{1,4}$/u.test(value) || Number(value) > limits.canvasSide)) {
    report("work", "Canvas dimension exceeds " + limits.canvasSide);
  }
}

type Element = DefaultTreeAdapterTypes.Element;
type Page = Pick<SandboxWidgetContent, "html"> & Partial<Pick<SandboxWidgetContent, "states">>;
interface Result { problems: SandboxWidgetProblem[]; code: string; usage: WidgetUsage }

function element(node: DefaultTreeAdapterTypes.ChildNode | undefined, tag: string): node is Element {
  return !!node && "tagName" in node && node.namespaceURI === HTML_NS && node.tagName === tag;
}
function textOnly(node: Element): string | undefined {
  if (!node.sourceCodeLocation?.endTag || node.childNodes.some((child) => child.nodeName !== "#text")) return undefined;
  return node.childNodes.map((child) => ("value" in child ? child.value : "")).join("");
}
function expectedHead(head: Element): boolean {
  const [charset, csp, style, script, ...rest] = head.childNodes;
  return !rest.length && !head.attrs.length && element(charset, "meta") && charset.attrs.length === 1
    && charset.attrs[0]?.name === "charset" && charset.attrs[0].value === "utf-8"
    && element(csp, "meta") && csp.attrs.length === 2 && csp.attrs[0]?.name === "http-equiv"
    && csp.attrs[0].value === "Content-Security-Policy" && csp.attrs[1]?.name === "content" && csp.attrs[1].value === WIDGET_CHECK_HEAD.policy
    && element(style, "style") && !style.attrs.length && textOnly(style) === WIDGET_CHECK_HEAD.style
    && element(script, "script") && !script.attrs.length && textOnly(script) === WIDGET_CHECK_HEAD.script;
}

function inspect(content: Page): Result {
  const problems: SandboxWidgetProblem[] = [], seen = new Set<string>();
  const usage = { elements: 0, pixels: 0 };
  let code = "";
  const report: Report = (rule, message, line) => {
    const key = JSON.stringify([rule, message, line]);
    if (seen.has(key)) return;
    seen.add(key);
    problems.push({ rule, message, ...(line !== undefined && line > 0 ? { line } : {}) });
    if (problems.length >= SANDBOX_WIDGET_WORK.problems) throw new Error("Too many diagnostics");
  };
  try {
    const { html } = content;
    if (typeof html !== "string" || html.length > limits.htmlBytes || new TextEncoder().encode(html).length > limits.htmlBytes) {
      report("work", "The page exceeds 32768 UTF-8 bytes");
      return { problems, code, usage };
    }
    if (content.states && (!Array.isArray(content.states) || content.states.length > limits.maxStates)) throw new Error("Invalid states");
    const source = sandboxWidgetDocument(html);
    const written = source.length - html.length - "\n</body></html>".length;
    const headLines = source.slice(0, written).split("\n").length - 1;
    let parsed = 0;
    // The HTML tree builder may silently ignore a mismatched body/head tag or overwrite a
    // previous closing location. Inspect the actual tokens before that correction.
    class WidgetParser extends Parser<DefaultTreeAdapterTypes.DefaultTreeAdapterMap> {
      private boundary(token: Token.TagToken): void {
        const offset = token.location?.startOffset ?? -1;
        if (offset >= written && offset < written + html.length && ["head", "body", "html"].includes(token.tagName)) {
          report("markup", "The player supplies " + token.tagName, token.location!.startLine - headLines);
        }
      }
      override onStartTag(token: Token.TagToken): void { this.boundary(token); super.onStartTag(token); }
      override onEndTag(token: Token.TagToken): void { this.boundary(token); super.onEndTag(token); }
    }
    const parser = new WidgetParser({
      sourceCodeLocationInfo: true,
      treeAdapter: {
        ...defaultTreeAdapter,
        createElement(...args) {
          if (++parsed > SANDBOX_WIDGET_WORK.htmlNodes) throw new Error("Too many elements");
          return defaultTreeAdapter.createElement(...args);
        },
      },
      onParseError: (error) => report("markup", error.code, error.startLine - headLines),
    });
    parser.tokenizer.write(source, true);
    const root = parser.document.childNodes[1];
    if (!element(root, "html")) throw new Error("Missing document");
    const [head, body] = root.childNodes;
    if (!element(head, "head") || !expectedHead(head) || !element(body, "body") || root.childNodes.length !== 2 ||
      body.sourceCodeLocation?.endTag?.startOffset !== written + html.length + 1) report("markup", "Changed player document boundaries");
    if (!element(body, "body")) return { problems, code, usage };
    const words = new Set<string>();
    const tagsById = new Map<string, string>();
    const remember = (word: string): void => { for (const part of word.split(/[^a-z0-9_]+/u)) words.add(part); };
    let nodes = 0, scripts = 0, line = 1;
    const walk = (node: DefaultTreeAdapterTypes.ChildNode, depth: number): void => {
      if (++nodes > SANDBOX_WIDGET_WORK.htmlNodes || depth > SANDBOX_WIDGET_WORK.depth) throw new Error("HTML budget");
      if (!("tagName" in node)) return;
      const atLine = (node.sourceCodeLocation?.startLine ?? headLines) - headLines;
      const at: Report = (rule, message) => report(rule, message, atLine);
      if (node === body || node === root) {
        if (node.attrs.length) at("markup", "No attributes on the player document");
      } else {
        if (++usage.elements > limits.elements) throw new Error("Element budget");
        checkElement(node.tagName, node.namespaceURI, at);
      }
      for (const attr of node.attrs) {
        if (attr.name === "id" && !tagsById.has(attr.value)) tagsById.set(attr.value, node.tagName);
        remember(attr.value);
        checkAttribute(attr.prefix ? attr.prefix + ":" + attr.name : attr.name, attr.value, at, node);
      }
      if (node.tagName === "canvas") {
        const dimension = (key: string, fallback: number) => Number(node.attrs.find((attr) => attr.name === key)?.value ?? fallback);
        usage.pixels += dimension("width", 300) * dimension("height", 150);
        if (usage.pixels > limits.canvasPixels) at("work", "Too many canvas pixels");
      }
      if (node.tagName === "script" || node.tagName === "style") {
        const text = textOnly(node);
        if (node.namespaceURI !== HTML_NS || node.attrs.length || text === undefined ||
            (node.sourceCodeLocation?.endTag?.endOffset ?? Infinity) > written + html.length) {
          at(node.tagName, "Use a plain, closed HTML " + node.tagName);
        } else if (node.tagName === "style") checkStyle(text, report, atLine);
        else { scripts++; code = text; line = atLine; }
      }
      for (const child of node.childNodes) if (child !== head) walk(child, depth + 1);
    };
    walk(root, 0);
    if (scripts !== 1) report("script", "Expected one classic script");
    else {
      let program: Ast | undefined;
      try {
        let tokens = 0;
        program = parseScript(code, { ecmaVersion: 2022, sourceType: "script", locations: true,
          onToken: () => { if (++tokens > 12_000) throw new Error("Token budget"); } }) as Ast;
      } catch (error) {
        const at = (error as { loc?: { line: number } }).loc?.line;
        report("script", "Expected a bounded ECMAScript 2022 script", line + (at ?? 1) - 1);
      }
      if (program) {
        const check = new ScriptCheck(program, usage.elements, tagsById, (rule, message, node) => report(rule, message, node?.loc ? line + node.loc.start.line - 1 : undefined));
        check.run();
        for (const word of check.words) remember(word);
        if ((content.states ?? []).filter((state) => !words.has(state.name)).length > 1) report("state", "The page leaves more than one state unnamed");
      }
    }
  } catch {
    if (problems.length < SANDBOX_WIDGET_WORK.problems) {
      problems.push({ rule: "work", message: "The page could not be verified within the checker limits" });
    }
  }
  problems.sort((a, b) => (a.line ?? Infinity) - (b.line ?? Infinity));
  return { problems, code, usage };
}

export function checkSandboxWidget(content: Page): SandboxWidgetProblem[] {
  return inspect(content).problems;
}

/** Bind the authorization to the exact text and element counts from this check. */
export async function prepareSandboxWidget(content: Page): Promise<{ reason: string } | { srcdoc: string }> {
  const html = content.html;
  const { problems: [first], code, usage } = inspect({ html, states: content.states });
  if (first) return { reason: first.rule + ": " + first.message + (first.line ? " (line " + first.line + ")" : "") };
  return { srcdoc: await sandboxWidgetPlaybackDocument(html, code, usage) };
}
