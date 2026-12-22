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
import { parse as parseHtml, type DefaultTreeAdapterTypes } from "parse5";
import { SANDBOX_WIDGET_ELEMENTS, SANDBOX_WIDGET_HEAD_ELEMENTS, sandboxWidgetDocument, type SandboxWidgetContent } from "./sandbox-widget.js";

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
export const SANDBOX_WIDGET_WORK = { turns: 10_000, total: 200_000, list: 64 } as const;

type Report = (rule: SandboxWidgetRule, message: string, line?: number) => void;
type Ast = Node & Record<string, any>;

/* Names. */

const NAMED: Readonly<Record<string, readonly [SandboxWidgetRule, string]>> = Object.fromEntries([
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
]) as Record<string, readonly [SandboxWidgetRule, string]>;

/** `top` is also a side of a box, `open` a switch, `history` a list: refused as globals only. */
const GLOBAL_ONLY = new Set(["top", "open", "frames", "history", "navigation", "location", "performance", "Image", "Audio"]);

const MEMBERS: Readonly<Record<string, readonly [SandboxWidgetRule, string]>> = Object.fromEntries([
  ...["innerHTML", "outerHTML", "insertAdjacentHTML", "createContextualFragment", "setHTMLUnsafe", "write", "writeln", "attachShadow"]
    .map((name) => [name, ["markup", `${name}: make elements with createElement or createElementNS`]]),
  ...["constructor", "__proto__", "prototype", "__defineGetter__", "__defineSetter__", "defaultView"].map((name) => [name, ["script", `${name} is not used`]]),
  ...["call", "apply", "bind"].map((name) => [name, ["script", `${name}: call a function by its own name`]]),
  ...["dispatchEvent", "click", "focus", "blur", "requestSubmit"].map((name) => [name, ["script", `${name}: a page does not raise its own events`]]),
  ...["animate", "getAnimations", "animation", "animationName", "transition", "startViewTransition", "requestVideoFrameCallback", "captureStream"]
    .map((name) => [name, ["clock", `${name}: nothing moves by itself; draw from progress`]]),
  ...["cssText", "insertRule", "adoptedStyleSheets", "replaceSync"].map((name) => [name, ["style", `${name}: set one style property at a time`]]),
  ...["src", "srcset", "cookie", "localStorage", "sessionStorage", "indexedDB"].map((name) => [name, ["network", `${name}: a page loads and stores nothing`]]),
]) as Record<string, readonly [SandboxWidgetRule, string]>;

/** Methods newer than the oldest player's browser (Chromium 101). */
const NEWER_METHODS = new Set([
  "toSorted", "toReversed", "toSpliced", "with", "groupBy", "withResolvers", "fromAsync", "isWellFormed", "toWellFormed", "union", "intersection",
  "difference", "symmetricDifference", "isSubsetOf", "isSupersetOf", "isDisjointFrom", "checkVisibility", "showPopover", "hidePopover", "togglePopover", "moveBefore", "getOrInsert",
]);

const GLOBALS = new Set([
  "undefined", "NaN", "Infinity", "Number", "String", "Boolean", "Array", "Map", "Set", "JSON", "Object", "Math", "Error", "RangeError", "TypeError",
  "parseFloat", "parseInt", "isFinite", "isNaN", "Path2D", "Float32Array", "Float64Array", "Int32Array", "Uint8Array", "Uint8ClampedArray", "structuredClone",
  "document", "window", "parent", "addEventListener", "innerWidth", "innerHeight", "devicePixelRatio", "console",
]);
/** Used only through a member written out: never passed on, kept or indexed. */
const HELD: Readonly<Record<string, ReadonlySet<string> | undefined>> = {
  window: new Set(["addEventListener", "parent", "innerWidth", "innerHeight", "devicePixelRatio"]),
  parent: new Set(["postMessage"]),
  Object: new Set(["keys", "values", "entries", "assign", "fromEntries", "freeze"]),
  Math: undefined,
  document: undefined,
};
const LISTENED = /^(?:click|dblclick|contextmenu|input|change|message|load|resize|wheel|DOMContentLoaded|(?:pointer|mouse|touch|key)[a-z]+)$/u;
const ITERATES = new Set(["forEach", "map", "filter", "some", "every", "find", "findIndex", "findLast", "findLastIndex", "reduce", "reduceRight", "flatMap", "sort"]);
const GROWS = new Set(["push", "unshift", "splice", "add", "set", "append", "appendChild", "prepend", "insertBefore", "before", "after", "replaceChildren"]);
const LIVE = new Set(["children", "childNodes", "getElementsByTagName", "getElementsByClassName", "getElementsByName", "getElementsByTagNameNS"]);
const IMPLICIT = new Set(["toString", "valueOf", "toJSON", "then", "handleEvent"]);

/* Text that names an address, in script and markup alike. */

const NAMESPACE = /^http:\/\/www\.w3\.org\/(?:2000\/svg|1999\/xlink|1999\/xhtml|1998\/Math\/MathML)$/u;
function addressIn(text: string): boolean {
  if (NAMESPACE.test(text)) return false;
  return /(?:^|[^a-z])(?:https?|wss?|ftp|file):\/\//iu.test(text) || /^\s*\/\/[^\s/]/u.test(text) || /^\s*(?:javascript|data|blob|vbscript):\S/iu.test(text)
    || /url\(\s*["']?(?!\s*["']?#)/iu.test(text);
}

/* Styles. */

const NEWER_CSS: readonly [RegExp, string][] = [
  [/:has\(/iu, ":has()"], [/@container\b/iu, "@container"], [/@scope\b/iu, "@scope"], [/@starting-style\b/iu, "@starting-style"], [/\b\d*\.?\d+[sld]v(?:h|w|min|max)\b/iu, "small, large and dynamic viewport units"],
  [/\b(?:color-mix|oklch|oklab|lch|lab|light-dark)\(/iu, "newer colour functions"], [/\bsubgrid\b/iu, "subgrid"], [/(?:^|[;{\s])(?:translate|rotate|scale)\s*:/iu, "translate, rotate and scale as properties (use transform)"],
  [/(?:^|[;{}\s])&/u, "nested rules"], [/@media[^{]*[<>]/iu, "ranges in @media"], [/\btext-wrap\s*:/iu, "text-wrap"],
];
function checkStyle(source: string, report: Report, line?: number): void {
  const css = source.replace(/\/\*[\s\S]*?(?:\*\/|$)/gu, " ").replace(/"(?:[^"\\\n]|\\[\s\S])*"|'(?:[^'\\\n]|\\[\s\S])*'/gu, "\"\"");
  if (css.includes("\\")) report("style", "No escapes in a style", line);
  if (/@import\b|@font-face\b/iu.test(css)) report("network", "A style loads nothing (@import, @font-face)", line);
  if (/@(?:-webkit-)?keyframes\b|(?:^|[;{\s])(?:-webkit-)?(?:animation|transition)(?:-[a-z-]+)?\s*:/iu.test(css)) {
    report("clock", "No CSS animation or transition: the board owns time; draw from progress", line);
  }
  if (/\b(?:image-set|cross-fade|element)\(/iu.test(css) || addressIn(source)) report("url", "A style names no address but a part of the page (url(#id))", line);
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
  private readonly scopeAt = new Map<Ast, Scope>();
  /** Functions kept under a property's name (`{ draw() {} }`, `view.draw = …`). */
  private readonly keyed = new Map<string, Set<Ast>>();
  /** Each loop's most turns. */
  private readonly turns = new Map<Ast, number>();
  /** Every word the script writes: its strings and its property names. */
  readonly words = new Set<string>();
  private listens = false;
  private ready = false;

  constructor(private readonly program: Ast, private readonly report: (rule: SandboxWidgetRule, message: string, node?: Ast) => void) {}

  run(): void {
    this.declare(this.program, undefined, { names: new Map(), functionScope: true });
    this.visit(this.program, (node) => this.collectAssigned(node));
    this.visit(this.program, (node) => this.collectKeyed(node));
    this.visit(this.program, (node) => this.checkLoop(node));
    this.visit(this.program, (node) => this.checkNode(node));
    this.checkWork();
    if (!this.listens) this.report("message", "The page listens for the board's state: addEventListener(\"message\", …)");
    if (!this.ready) this.report("message", "The page says when it is ready: parent.postMessage({ type: \"oll:ready\", v: 1 }, \"*\")");
  }

  private visit(node: Ast, look: (node: Ast) => void): void {
    look(node);
    for (const child of children(node)) this.visit(child, look);
  }

  /* Scopes. */

  private declare(node: Ast, parent: Ast | undefined, scope: Scope): void {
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
    this.scopeAt.set(node, scope);
    for (const child of children(node)) this.declare(child, node, own);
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
  private functionsOf(node: Ast, seen = new Set<Binding>()): Ast[] | undefined {
    if (isFunction(node)) return [node];
    if (node.type !== "Identifier") return undefined;
    const binding = this.resolve(node);
    if (!binding || binding.kind === "param" || binding.kind === "catch" || seen.has(binding)) return undefined;
    seen.add(binding);
    const values = [...(binding.init ? [binding.init] : []), ...binding.assigned];
    const found = values.map((value) => this.functionsOf(value, seen));
    return found.length && found.every(Boolean) ? found.flatMap((list) => list!) : undefined;
  }

  private collectKeyed(node: Ast): void {
    const keep = (name: string | undefined, value: Ast): void => {
      if (name === undefined) return;
      const found: Ast[] = [];
      const look = (item: Ast): void => {
        const functions = isFunction(item) || (item.type === "Identifier" && this.isReference(item)) ? this.functionsOf(item) : undefined;
        if (functions) { found.push(...functions); return; }
        if (item.type !== "CallExpression" && item.type !== "ObjectExpression") for (const child of children(item)) look(child);
      };
      look(value);
      if (!found.length) return;
      const kept = this.keyed.get(name) ?? new Set();
      for (const item of found) kept.add(item);
      this.keyed.set(name, kept);
    };
    if (node.type === "Property" && this.parents.get(node)?.type === "ObjectExpression") keep(keyName(node), node.value);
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
  private range(node: Ast | null | undefined, seen = new Set<Binding>()): Range | undefined {
    if (!node) return undefined;
    if (node.type === "Literal" && typeof node.value === "number") return { min: node.value, max: node.value };
    if (node.type === "UnaryExpression" && node.operator === "-") {
      const value = this.range(node.argument, seen);
      return value && { min: -value.max, max: -value.min };
    }
    if (node.type === "Identifier") {
      const binding = this.resolve(node);
      if (binding?.range) return binding.range;
      if (!binding?.init || binding.assigned.length || seen.has(binding)) return undefined;
      return this.range(binding.init, new Set([...seen, binding]));
    }
    if (node.type === "MemberExpression" && memberName(node) === "length") return { min: 0, max: SANDBOX_WIDGET_WORK.list };
    if (node.type === "BinaryExpression") {
      const a = this.range(node.left, seen), b = this.range(node.right, seen);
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
      const values = node.arguments.map((argument: Ast) => this.range(argument, seen)) as (Range | undefined)[];
      const known = values.filter((value): value is Range => Boolean(value));
      const whole = known.length === values.length;
      // Math.min(anything, 40) is at most 40: how a page bounds a number the learner chooses.
      if (name === "min" && known.length) return { min: whole ? Math.min(...known.map((value) => value.min)) : Number.NEGATIVE_INFINITY, max: Math.min(...known.map((value) => value.max)) };
      if (name === "max" && known.length) return { min: Math.max(...known.map((value) => value.min)), max: whole ? Math.max(...known.map((value) => value.max)) : Number.POSITIVE_INFINITY };
      if (["round", "floor", "ceil", "trunc"].includes(name ?? "") && known[0]) return { min: Math.floor(known[0].min), max: Math.ceil(known[0].max) };
    }
    return undefined;
  }

  private checkLoop(node: Ast): void {
    if (node.type === "WhileStatement") this.report("loop", "No while loop: use for (let i = 0; i < 40; i++) or for...of", node);
    else if (node.type === "DoWhileStatement") this.report("loop", "No do loop: use for (let i = 0; i < 40; i++) or for...of", node);
    else if (node.type === "ForInStatement") this.report("loop", "No for...in loop: use for (const key of Object.keys(thing))", node);
    else if (node.type === "ForStatement") this.checkCounted(node);
    else if (node.type === "ForOfStatement") {
      this.turns.set(node, SANDBOX_WIDGET_WORK.list);
      this.checkStaysSame(node.right, node.body, node);
    }
  }

  private checkCounted(node: Ast): void {
    this.turns.set(node, SANDBOX_WIDGET_WORK.list);
    const refuse = (why: string): void => this.report("loop", `A for loop counts to a number it can be held to: ${why}`, node);
    if (!node.init || !node.test || !node.update) return refuse("write its start, its end and its step");
    const first = node.init.type === "VariableDeclaration" && node.init.kind === "let" ? node.init.declarations[0] : undefined;
    if (first?.id.type !== "Identifier") return refuse("declare its counter with let");
    const counter = this.scopes.get(node)!.names.get(first.id.name)!;
    const isCounter = (item: Ast): boolean => item.type === "Identifier" && this.resolve(item) === counter;
    const test = node.test as Ast;
    const flip: Record<string, string> = { "<": ">", "<=": ">=", ">": "<", ">=": "<=" };
    if (test.type !== "BinaryExpression" || !(test.operator in flip) || (!isCounter(test.left) && !isCounter(test.right))) return refuse("compare its counter with the end by <, <=, > or >=");
    const end = isCounter(test.left) ? test.right : test.left;
    const up = (isCounter(test.left) ? test.operator : flip[test.operator]!).startsWith("<");
    const update = node.update as Ast;
    let step: number | undefined;
    if (update.type === "UpdateExpression" && isCounter(update.argument)) step = update.operator === "++" ? 1 : -1;
    else if (update.type === "AssignmentExpression" && isCounter(update.left) && (update.operator === "+=" || update.operator === "-=")) {
      const by = this.range(update.right);
      if (by && (by.min > 0 || by.max < 0)) {
        const least = by.min > 0 ? by.min : by.max;
        step = update.operator === "+=" ? least : -least;
      }
    }
    if (step === undefined) return refuse("step its counter by a fixed number (i++ or i += 2)");
    if (up !== step > 0) return refuse("its step goes away from its end");
    if (counter.assigned.length > 1) return refuse("change its counter only in its step");
    const from = this.range(first.init), to = this.range(end);
    const start = up ? from?.min : from?.max, stop = up ? to?.max : to?.min;
    if (start === undefined || !Number.isFinite(start)) return refuse("start from a number, a constant or another counter");
    if (stop === undefined || !Number.isFinite(stop)) return refuse("end at a number, a constant, a list's length, or Math.min(value, 40)");
    const turns = Math.max(0, Math.floor((stop - start) / step + 1e-9) + 1);
    if (turns > SANDBOX_WIDGET_WORK.turns) return refuse(`at most ${SANDBOX_WIDGET_WORK.turns} turns, not ${turns}`);
    counter.range = up ? { min: start, max: Math.max(start, stop) } : { min: Math.min(start, stop), max: start };
    this.turns.set(node, turns);
    if (end.type === "MemberExpression") this.checkStaysSame(end.object, node.body, node);
  }

  /** The list a loop goes through may not grow while it does, here or in a function the loop calls. */
  private checkStaysSame(list: Ast, body: Ast, loop: Ast): void {
    if ((list.type === "MemberExpression" && LIVE.has(memberName(list) ?? "")) || (list.type === "CallExpression" && LIVE.has(this.calledName(list) ?? ""))) {
      this.report("loop", "This list follows the page as it changes; loop over a copy: [...list]", loop);
      return;
    }
    const root = this.sourceOf(list);
    if (!root) return;
    const seen = new Set<Ast>();
    const grows = (node: Ast): boolean => {
      if (node.type === "CallExpression" && node.callee.type === "MemberExpression" && GROWS.has(memberName(node.callee) ?? "") && this.sourceOf(node.callee.object) === root) return true;
      if (node.type === "AssignmentExpression" && node.left.type === "MemberExpression" && (node.left.computed || memberName(node.left) === "length") && this.sourceOf(node.left.object) === root) return true;
      for (const called of this.reaches(node)) {
        if (seen.has(called)) continue;
        seen.add(called);
        if (children(called).some(grows)) return true;
      }
      return children(node).some((child) => !isFunction(child) && grows(child));
    };
    if (grows(body)) this.report("loop", "The list a loop goes through may not change while it does; loop over a copy: [...list]", loop);
  }

  /** What tells one list from another: the name it was first given, or the property it is kept under. */
  private sourceOf(node: Ast, seen = new Set<Binding>()): Binding | string | undefined {
    if (node.type === "MemberExpression") return memberName(node);
    if (node.type !== "Identifier") return undefined;
    const binding = this.resolve(node);
    if (!binding || seen.has(binding)) return binding;
    seen.add(binding);
    const from = binding.init && ["Identifier", "MemberExpression"].includes(binding.init.type) ? this.sourceOf(binding.init, seen) : undefined;
    return from ?? binding;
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
    const done = new Map<Ast, number>();
    const open: Ast[] = [];
    const told = new Set<Ast>();
    const cost = (fn: Ast): number => {
      const known = done.get(fn);
      if (known !== undefined) return known;
      if (open.includes(fn)) {
        if (!told.has(fn)) this.report("recursion", `${this.nameOf(fn)} runs itself again${open.at(-1) === fn ? "" : ` through ${this.nameOf(open.at(-1)!)}`}; write a counted loop`, fn);
        told.add(fn);
        return 1;
      }
      open.push(fn);
      const total = 1 + children(fn).reduce((sum, child) => sum + weigh(child), 0);
      open.pop();
      done.set(fn, total);
      return total;
    };
    const weigh = (node: Ast): number => {
      const inner = (): number => children(node).reduce((sum, child) => sum + (isFunction(child) ? 0 : weigh(child)), 0)
        + children(node).filter(isFunction).reduce((sum, child) => sum + this.reaches(child).reduce((all, fn) => all + cost(fn), 0), 0);
      if (node.type === "ForStatement" || node.type === "ForOfStatement") {
        const head = children(node).filter((child) => child !== node.body).reduce((sum, child) => sum + weigh(child), 0);
        return head + (this.turns.get(node) ?? SANDBOX_WIDGET_WORK.list) * (1 + weigh(node.body));
      }
      const here = this.reaches(node).reduce((sum, fn) => sum + cost(fn), 0);
      if (node.type === "CallExpression") return here + 1 + inner() * this.repeats(node);
      return here + inner();
    };
    const roots: Ast[] = [this.program];
    this.visit(this.program, (node) => { if (isFunction(node)) roots.push(node); });
    for (const root of roots) {
      const total = cost(root);
      const asked = root === this.program || this.deferred(root) || this.isListener(root);
      if (asked && total > SANDBOX_WIDGET_WORK.total) {
        this.report("work", `${this.nameOf(root)} may take about ${Math.round(total).toLocaleString("en-US")} steps each time; at most ${SANDBOX_WIDGET_WORK.total.toLocaleString("en-US")}`, root);
      }
    }
  }

  private isListener(fn: Ast): boolean {
    let found = false;
    this.visit(this.program, (node) => { if (node.type === "Identifier" && this.deferred(node) && this.functionsOf(node)?.includes(fn)) found = true; });
    return found;
  }

  /** How many times a call runs the function given to it. */
  private repeats(call: Ast): number {
    const name = this.calledName(call);
    if (call.callee.type !== "MemberExpression") return 1;
    if (ITERATES.has(name ?? "")) return SANDBOX_WIDGET_WORK.list;
    if (name === "from") return this.lengthOf(call.arguments[0])?.max ?? SANDBOX_WIDGET_WORK.list;
    return 1;
  }

  /** `{ length: n }`, the size Array.from makes. */
  private lengthOf(node: Ast | undefined): Range | undefined {
    if (node?.type !== "ObjectExpression") return undefined;
    const length = node.properties.find((item: Ast) => item.type === "Property" && keyName(item) === "length");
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
      case "MemberExpression": this.checkMember(node); break;
      case "CallExpression": this.checkCall(node); break;
      case "NewExpression": {
        const name = node.callee.type === "Identifier" && !this.resolve(node.callee) ? node.callee.name : undefined;
        if (!name) this.report("script", "new is for the page's built-ins (new Map, new Path2D)", node);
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
        if (node.regex && /\)(?:[*+]|\{)/u.test(node.regex.pattern)) this.report("script", "No repeated group in a regular expression: it can take very long", node);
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

  private checkName(node: Ast): void {
    if (!this.isReference(node) || this.resolve(node)) return;
    const name = node.name as string;
    const parent = this.parents.get(node)!;
    if (NAMED[name]) { this.report(...NAMED[name]!, node); return; }
    if (!GLOBALS.has(name)) { this.report("name", `'${name}' is not declared here, and not something a page may use`, node); return; }
    if (name in HELD) {
      if (parent.type !== "MemberExpression" || parent.object !== node) { this.report("name", `Use ${name} only with the part you need: ${name}.…`, node); return; }
      const member = memberName(parent);
      if (member === undefined || parent.computed) this.report("name", `Write out the part of ${name} you use`, node);
      else if (HELD[name] && !HELD[name]!.has(member) && !NAMED[member]) this.report("name", `${name}.${member} is not something a page may use`, node);
    }
  }

  private checkMember(node: Ast): void {
    const name = memberName(node);
    if (name === undefined) return;
    this.words.add(name);
    const onGlobal = node.object.type === "Identifier" && node.object.name in HELD && !this.resolve(node.object);
    if (Object.hasOwn(NAMED, name) && (!GLOBAL_ONLY.has(name) || onGlobal)) this.report(...NAMED[name]!, node);
    else if (Object.hasOwn(MEMBERS, name)) this.report(...MEMBERS[name]!, node);
    if (name === "postMessage") {
      const parent = this.parents.get(node);
      const object = node.object as Ast;
      const toBoard = (object.type === "Identifier" && object.name === "parent" && !this.resolve(object))
        || (object.type === "MemberExpression" && memberName(object) === "parent" && object.object.type === "Identifier" && object.object.name === "window" && !this.resolve(object.object));
      if (!toBoard || parent?.type !== "CallExpression" || parent.callee !== node) this.report("message", "postMessage is only for the board: parent.postMessage(…)", node);
    }
    if (/^on[a-z]+$/u.test(name)) {
      const parent = this.parents.get(node);
      if (parent?.type === "AssignmentExpression" && parent.left === node) this.checkListened(name.slice(2), node);
    }
  }

  private checkProperty(node: Ast): void {
    const name = keyName(node);
    if (node.kind === "get" || node.kind === "set") this.report("script", "No getters or setters", node);
    if (name === undefined) return;
    this.words.add(name);
    if (this.parents.get(node)?.type === "ObjectPattern") {
      if (Object.hasOwn(NAMED, name) && !GLOBAL_ONLY.has(name)) this.report(...NAMED[name]!, node);
      else if (Object.hasOwn(MEMBERS, name)) this.report(...MEMBERS[name]!, node);
    } else if (name === "__proto__" || (IMPLICIT.has(name) && isFunction(node.value))) this.report("script", `No ${name} of your own`, node);
  }

  private checkListened(kind: string, node: Ast): void {
    if (!LISTENED.test(kind)) this.report("clock", `'${kind}' is not an event a page listens for`, node);
    if (kind === "message") this.listens = true;
  }

  private checkSize(size: Ast | undefined, node: Ast): void {
    if (!size || size.type === "ArrayExpression" || (size.type === "Identifier" && !this.range(size) && this.resolve(size)?.init?.type === "ArrayExpression")) return;
    const range = this.range(size);
    if (!range || range.max > SANDBOX_WIDGET_WORK.turns) this.report("work", `Make a list or text of a size it can be held to, at most ${SANDBOX_WIDGET_WORK.turns}`, node);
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
    if (name === "Array") this.checkSize(first, node);
    if (name === "repeat" || name === "padStart" || name === "padEnd") this.checkSize(first, node);
    if (name === "from") { const size = this.lengthOf(first); if (size && size.max > SANDBOX_WIDGET_WORK.turns) this.report("work", `Make a list of a size it can be held to, at most ${SANDBOX_WIDGET_WORK.turns}`, node); }
    if (name === "forEach" && callee.type === "MemberExpression" && first) {
      for (const fn of this.functionsOf(first) ?? []) this.checkStaysSame(callee.object, fn.body, node);
    }
    if (name === "addEventListener") {
      if (text === undefined) this.report("script", "Write out the event a listener is for", node);
      else this.checkListened(text, node);
      if (second && !this.functionsOf(second)) this.report("script", "Give a listener a function written in the page", node);
    }
    if (name === "createElement" || name === "createElementNS") {
      const tag = name === "createElement" ? text : literalText(second);
      if (tag !== undefined) checkElement(tag, (rule, message) => this.report(rule, message, node), true);
    }
    if ((name === "setAttribute" || name === "setAttributeNS") && callee.type === "MemberExpression") {
      const [key, value] = name === "setAttribute" ? [text, second] : [literalText(second), node.arguments[2] as Ast | undefined];
      if (key !== undefined) checkAttribute(key, literalText(value), (rule, message) => this.report(rule, message, node));
    }
    if (name === "setProperty" && text !== undefined && /^(?:-webkit-)?(?:animation|transition)/u.test(text)) this.report("clock", "No CSS animation or transition: draw from progress", node);
    if (name === "getContext" && text !== "2d") this.report("script", "A canvas is drawn with getContext(\"2d\")", node);
    if (name === "postMessage") this.checkPosted(first, node);
  }

  private checkPosted(message: Ast | undefined, node: Ast): void {
    const fields = message?.type === "ObjectExpression" ? message.properties as Ast[] : undefined;
    const field = (key: string): Ast | undefined => fields?.find((item) => item.type === "Property" && keyName(item) === key)?.value;
    const type = literalText(field("type"));
    const known = fields?.every((item) => item.type === "Property" && ["type", "v", ...(type === "oll:error" ? ["message"] : [])].includes(keyName(item) ?? ""));
    if (!known || field("v")?.value !== 1 || (type !== "oll:ready" && type !== "oll:error")) {
      this.report("message", "A page tells the board two things: { type: \"oll:ready\", v: 1 } and { type: \"oll:error\", v: 1, message }", node);
    }
    if (type === "oll:ready") this.ready = true;
  }
}

/* The markup. */

const ELEMENTS = new Set(SANDBOX_WIDGET_ELEMENTS.map((name) => name.toLowerCase()));
const FRAMES = new Set(["iframe", "frame", "frameset", "object", "embed", "portal", "fencedframe"]);
const LOADS = new Set(["img", "image", "link", "video", "audio", "source", "track", "picture", "feimage", "base"]);

function checkElement(tag: string, report: (rule: SandboxWidgetRule, message: string) => void, fromScript = false): void {
  const name = tag.toLowerCase().split(":").pop()!;
  if (FRAMES.has(name)) report("frame", `<${name}>: no page inside the page`);
  else if (LOADS.has(name)) report("network", `<${name}>: a page loads nothing; draw it with SVG or a canvas`);
  else if (/^(?:animate|animatemotion|animatetransform|set|marquee)$/u.test(name)) report("clock", `<${name}>: nothing moves by itself; draw from progress`);
  else if (!ELEMENTS.has(name) || (fromScript && (name === "script" || name === "style"))) report("markup", `<${name}> is not an element a page may have`);
}

function checkAttribute(attribute: string, value: string | undefined, report: (rule: SandboxWidgetRule, message: string) => void): void {
  const name = attribute.toLowerCase().replace(/^xlink:/u, "");
  if (/^on/u.test(name)) report("script", `${name}: listen with addEventListener`);
  else if (["src", "srcset", "srcdoc", "action", "formaction", "ping", "poster", "background", "data", "http-equiv"].includes(name)) report("network", `${name}: a page loads nothing and goes nowhere`);
  else if (name === "href") { if (value !== undefined && !value.trim().startsWith("#")) report("url", "href names only a part of the page (#id)"); }
  else if (name === "style") { if (value !== undefined) checkStyle(value, report); }
  else if (value !== undefined && !name.startsWith("xmlns") && addressIn(value)) report("url", `${name}: no address; name a part of the page (#id)`);
}

type HtmlNode = DefaultTreeAdapterTypes.ChildNode;

/** Every problem of a widget's page, in the order of its lines; none means it may run. */
export function checkSandboxWidget(content: Pick<SandboxWidgetContent, "html"> & Partial<Pick<SandboxWidgetContent, "states">>): SandboxWidgetProblem[] {
  const problems: SandboxWidgetProblem[] = [];
  const report: Report = (rule, message, line) => {
    if (!problems.some((problem) => problem.rule === rule && problem.message === message && problem.line === line)) {
      problems.push({ rule, message, ...(line !== undefined && line > 0 ? { line } : {}) });
    }
  };
  // The document as the frame gets it, read as a browser reads it; what the player wrote at its head is passed over.
  const source = sandboxWidgetDocument(content.html);
  const written = source.indexOf(content.html);
  const headLines = source.slice(0, written).split("\n").length - 1;
  const tree = parseHtml(source, { sourceCodeLocationInfo: true });
  const scripts: { source: string; line: number }[] = [];
  const words: string[] = [];
  let skipped = 0;
  const walk = (node: HtmlNode | DefaultTreeAdapterTypes.Document): void => {
    if ("tagName" in node) {
      const line = node.sourceCodeLocation ? node.sourceCodeLocation.startLine - headLines : undefined;
      const player = node.parentNode && "tagName" in node.parentNode && node.parentNode.tagName === "head" && skipped < SANDBOX_WIDGET_HEAD_ELEMENTS;
      if (player) { skipped += 1; return; }
      const at: (rule: SandboxWidgetRule, message: string) => void = (rule, message) => report(rule, message, line);
      checkElement(node.tagName, at);
      for (const attribute of node.attrs) {
        words.push(attribute.value);
        if (node.tagName === "script") at("script", `script ${attribute.name}: one plain script, with no attributes`);
        else checkAttribute(attribute.name, attribute.value, at);
      }
      const inner = node.childNodes.map((child) => ("value" in child ? child.value : "")).join("");
      const innerLine = (node.childNodes[0]?.sourceCodeLocation?.startLine ?? headLines + 1) - headLines;
      if (node.tagName === "script") { scripts.push({ source: inner, line: innerLine }); return; }
      if (node.tagName === "style") { checkStyle(inner, report, innerLine); return; }
      if (node.tagName === "template") return;
    }
    if ("childNodes" in node) for (const child of node.childNodes) walk(child);
  };
  walk(tree);
  if (scripts.length !== 1) report("script", `A page has one script element, not ${scripts.length}`);
  for (const { source: code, line } of scripts) {
    let program: Ast;
    try {
      // What Chromium 101 reads: ECMAScript 2022.
      program = parseScript(code, { ecmaVersion: 2022, sourceType: "script", locations: true }) as Ast;
    } catch (error) {
      const at = (error as { loc?: { line: number } }).loc?.line;
      report("script", `The script does not parse as ECMAScript 2022 (Chromium 101): ${(error as Error).message}`, at === undefined ? line : line + at - 1);
      continue;
    }
    const check = new ScriptCheck(program, (rule, message, node) => report(rule, message, node?.loc ? line + node.loc.start.line - 1 : undefined));
    check.run();
    words.push(...check.words);
  }
  // One state may be the page's "otherwise"; two it never names would show the same picture under different words.
  const unnamed = (scripts.length ? content.states ?? [] : []).filter((state) => !words.some((word) => word.split(/[^a-z0-9_]+/u).includes(state.name)));
  if (unnamed.length > 1) report("state", `The page names none of ${unnamed.map((state) => `'${state.name}'`).join(", ")}, so it cannot tell them apart`);
  return problems.sort((a, b) => (a.line ?? Number.POSITIVE_INFINITY) - (b.line ?? Number.POSITIVE_INFINITY));
}
