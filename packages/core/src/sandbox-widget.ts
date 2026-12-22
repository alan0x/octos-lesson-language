/**
 * The sandbox widget (decision 0048): one card that shows a small page written for the lesson, in a sandboxed iframe
 * with no network, no storage and no way into the host page. The board owns time: the page draws only from the named
 * state and the progress it is sent. It is for looking and trying, never for practice or grading: no message carries
 * an answer or a value.
 *
 * This module has what every reader of the card needs (its content, its page, its messages) and no parser. The static
 * check of the page's own markup and scripts is `sandbox-widget-check.ts`, which hosts load only for a lesson with a widget.
 */
import type { JsonObject } from "./types.js";

type Fail = (path: string, message: string) => never;

export const SANDBOX_WIDGET_KIND = "sandbox_widget";
/** The one address a lesson's `set` names on the card: `w1.state`. */
export const SANDBOX_WIDGET_STATE_PATH = "state";

export const SANDBOX_WIDGET_LIMITS = {
  /** Of the page as written, in UTF-8 bytes. */
  htmlBytes: 32_768,
  minStates: 2,
  maxStates: 5,
  title: 80,
  stateName: 32,
  shows: 80,
  /** How long the page has to say it is ready before the card shows its writing instead. */
  readyMs: 1_500,
  /** Of an error's message, as kept. */
  errorMessage: 300,
} as const;

const STATE_NAME = /^[a-z][a-z0-9_]*$/u;
const CONTENT_KEYS = new Set(["title", "html", "states", "state", "progress"]);

export interface SandboxWidgetState {
  /** Its name in messages and in a lesson's `set`. */
  name: string;
  /** What the learner sees in this state, in a line: shown in place of the picture when the page cannot run. */
  shows: string;
}

export interface SandboxWidgetContent {
  title: string;
  html: string;
  states: SandboxWidgetState[];
  state: string;
  /** How far the current state is played, 0 to 1. */
  progress: number;
}

const utf8Bytes = (text: string): number => new TextEncoder().encode(text).length;

/** The card's content as a lesson may write it; `progress` may be left out (1: the state shown whole). */
export function validateSandboxWidgetContent(content: JsonObject, path: string, fail: Fail): void {
  for (const key of Object.keys(content)) if (!CONTENT_KEYS.has(key)) fail(`${path}/${key}`, `A sandbox widget has no '${key}'`);
  const line = (value: unknown, at: string, max: number): void => {
    if (typeof value !== "string" || !value.trim()) fail(at, "Expected a line of text");
    if ([...value].length > max) fail(at, `At most ${max} characters`);
    if (/[\r\n]/u.test(value)) fail(at, "Expected one line");
  };
  line(content.title, `${path}/title`, SANDBOX_WIDGET_LIMITS.title);
  const html: unknown = content.html;
  if (typeof html !== "string" || !html.trim()) return fail(`${path}/html`, "Expected the widget's page");
  const bytes = utf8Bytes(html);
  if (bytes > SANDBOX_WIDGET_LIMITS.htmlBytes) fail(`${path}/html`, `The page is ${bytes} bytes; at most ${SANDBOX_WIDGET_LIMITS.htmlBytes}`);
  // The player writes the policy; one in the page would only hide a mistake. The static check refuses every <meta>.
  if (/content-security-policy/iu.test(html)) fail(`${path}/html`, "The player writes the page's Content-Security-Policy; leave it out");
  const states: unknown = content.states;
  if (!Array.isArray(states) || states.length < SANDBOX_WIDGET_LIMITS.minStates || states.length > SANDBOX_WIDGET_LIMITS.maxStates) {
    return fail(`${path}/states`, `A widget has ${SANDBOX_WIDGET_LIMITS.minStates} to ${SANDBOX_WIDGET_LIMITS.maxStates} states`);
  }
  const names = new Set<string>();
  states.forEach((state: unknown, index) => {
    const at = `${path}/states/${index}`;
    if (!state || typeof state !== "object" || Array.isArray(state)) return fail(at, "Expected a state { name, shows }");
    const { name, shows, ...rest } = state as Record<string, unknown>;
    if (Object.keys(rest).length) fail(`${at}/${Object.keys(rest)[0]}`, "A state is its name and what it shows");
    if (typeof name !== "string" || !STATE_NAME.test(name) || name.length > SANDBOX_WIDGET_LIMITS.stateName) {
      return fail(`${at}/name`, `A state's name is lower case letters, digits and _, at most ${SANDBOX_WIDGET_LIMITS.stateName}`);
    }
    if (names.has(name)) fail(`${at}/name`, `State '${name}' is named twice`);
    names.add(name);
    line(shows, `${at}/shows`, SANDBOX_WIDGET_LIMITS.shows);
  });
  if (typeof content.state !== "string" || !names.has(content.state)) fail(`${path}/state`, `The current state is one of ${[...names].join(", ")}`);
  const progress: unknown = content.progress;
  if (progress !== undefined && !(typeof progress === "number" && progress >= 0 && progress <= 1)) fail(`${path}/progress`, "Progress is a number from 0 to 1");
}

/** The content a canonical lesson carries: as written, its progress always present. */
export function normalizeSandboxWidgetContent(content: JsonObject): JsonObject {
  return { ...structuredClone(content), progress: content.progress ?? 1 };
}

/** The lesson's `set` on the card: the state changes, and stands at its end (a player shows it on its way there). */
export function setSandboxWidgetState(content: JsonObject, path: string, value: unknown, fail: Fail): JsonObject {
  if (path !== SANDBOX_WIDGET_STATE_PATH) fail("path", `Only a sandbox widget's '${SANDBOX_WIDGET_STATE_PATH}' is set, not '${path}'`);
  const names = (content.states as SandboxWidgetState[]).map((state) => state.name);
  if (typeof value !== "string" || !names.includes(value)) fail("value", `The widget has no state '${String(value)}'; its states: ${names.join(", ")}`);
  return { ...content, state: value, progress: 1 };
}

/* The page. */

/**
 * No source of anything but its own inline script and style. `frame-src` falls back to `default-src`. The host page
 * needs `frame-src 'none'` of its own besides: a policy in the page does not stop the page navigating itself.
 */
export const SANDBOX_WIDGET_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";

/** Elements a widget's page may have; the prelude holds elements made by its script to the same list. */
export const SANDBOX_WIDGET_ELEMENTS: readonly string[] = [
  "html", "head", "body", "style", "script",
  "div", "span", "p", "h1", "h2", "h3", "h4", "ul", "ol", "li", "table", "thead", "tbody", "tr", "td", "th", "caption",
  "strong", "b", "em", "i", "small", "sub", "sup", "br", "hr", "main", "section", "header", "footer", "figure", "figcaption",
  "button", "input", "label", "select", "option", "output", "fieldset", "legend", "canvas",
  "svg", "g", "path", "line", "circle", "ellipse", "rect", "polygon", "polyline", "text", "tspan", "defs", "linearGradient",
  "radialGradient", "stop", "marker", "pattern", "clipPath", "mask", "title", "desc", "symbol", "use",
];

/** Globals the prelude takes away before the page's own script runs (the static check refuses them by name first). */
const REMOVED_GLOBALS = [
  "setTimeout", "setInterval", "requestAnimationFrame", "requestIdleCallback", "queueMicrotask", "Date", "performance",
  "Worker", "SharedWorker", "fetch", "XMLHttpRequest", "WebSocket", "EventSource", "RTCPeerConnection", "webkitRTCPeerConnection",
  "DOMParser", "Image", "Audio", "open", "BroadcastChannel", "MessageChannel", "WebAssembly", "crypto",
];

/**
 * Runs before anything of the page: tells the board of an error the page did not catch, takes away clocks, workers and
 * the network, and holds what the page's script makes to the elements and attributes its markup may have. It is the
 * second line after the static check, not a wall: the sandbox and the policy are the wall.
 */
const PRELUDE = `(()=>{"use strict";
const board=window.parent,tell=(m)=>board.postMessage({type:"oll:error",v:1,message:String(m||"error").slice(0,${SANDBOX_WIDGET_LIMITS.errorMessage})},"*");
addEventListener("error",(e)=>tell(e.message),true);
addEventListener("unhandledrejection",(e)=>tell(e.reason&&e.reason.message));
addEventListener("securitypolicyviolation",(e)=>tell("blocked: "+e.violatedDirective));
addEventListener("wheel",(e)=>{if(e.ctrlKey)e.preventDefault()},{passive:false});
for(const n of ${JSON.stringify(REMOVED_GLOBALS)})try{Object.defineProperty(window,n,{value:undefined,writable:false,configurable:false})}catch(e){}
Object.defineProperty(Math,"random",{value:undefined,writable:false,configurable:false});
const allowed=new Set(${JSON.stringify(SANDBOX_WIDGET_ELEMENTS.filter((name) => name !== "script" && name !== "style").map((name) => name.toLowerCase()))});
const no=(what)=>{throw new Error("A widget may not use "+what)};
const wrap=(owner,name,check)=>{const own=owner[name];Object.defineProperty(owner,name,{value(...a){check(a);return own.apply(this,a)},writable:false,configurable:false})};
const element=(n)=>{if(!allowed.has(String(n).toLowerCase()))no("<"+n+">")};
const attribute=(n,v)=>{n=String(n).toLowerCase().replace(/^xlink:/,"");
if(n.startsWith("on")||n==="src"||n==="srcset"||n==="srcdoc"||n==="action"||n==="formaction"||(n==="href"&&!String(v).startsWith("#")))no("the attribute "+n);
if(n==="style"&&/animation|transition|url\\(\\s*["']?(?!#)/i.test(String(v)))no("a style that moves or loads by itself")};
wrap(Document.prototype,"createElement",(a)=>element(a[0]));
wrap(Document.prototype,"createElementNS",(a)=>element(String(a[1]).split(":").pop()));
wrap(Element.prototype,"setAttribute",(a)=>attribute(a[0],a[1]));
wrap(Element.prototype,"setAttributeNS",(a)=>attribute(a[1],a[2]));
for(const [owner,name] of [[Element.prototype,"insertAdjacentHTML"],[Element.prototype,"animate"],[Document.prototype,"write"],[Document.prototype,"writeln"],[Range.prototype,"createContextualFragment"]])Object.defineProperty(owner,name,{value:()=>no(name),writable:false,configurable:false});
for(const name of ["innerHTML","outerHTML"])Object.defineProperty(Element.prototype,name,{get:()=>"",set:()=>no(name),configurable:false});
})();`;

/** Nothing moves by itself: time comes from the board. */
const PRELUDE_STYLE = "*,*::before,*::after,*::marker{animation:none!important;transition:none!important}html,body{margin:0;height:100%;overflow:hidden;background:#fff;color:#1d2433;font:15px/1.45 system-ui,-apple-system,\"PingFang SC\",\"Noto Sans SC\",sans-serif;touch-action:none;-webkit-user-select:none;user-select:none}";

/**
 * The script element's tags, put together while running: a host may write its bundle inside a script element of its page,
 * and there the opening tag as text, after the comment mark in acorn's source, would change how that page is read.
 */
const scriptTag = (slash: "" | "/"): string => ["<", slash, "script>"].join("");
const HEAD = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${SANDBOX_WIDGET_CSP}"><style>${PRELUDE_STYLE}</style>${scriptTag("")}${PRELUDE}${scriptTag("/")}</head><body>\n`;
/** The elements of the page's head, all the player's: the static check starts after them. */
export const SANDBOX_WIDGET_HEAD_ELEMENTS = 4;

/** The whole document the iframe gets: the player's policy, style and prelude first, then the page as written. */
export function sandboxWidgetDocument(html: string): string {
  return `${HEAD}${html}\n</body></html>`;
}

/* The messages. */

/** Board to widget. `seq` rises with each message, so a page can tell a repeat; only the latest matters. */
export interface SandboxWidgetStateMessage { type: "oll:state"; v: 1; seq: number; state: string; progress: number }
/** Widget to board. */
export type SandboxWidgetMessage = { type: "oll:ready"; v: 1 } | { type: "oll:error"; v: 1; message: string };

export function sandboxWidgetStateMessage(seq: number, content: Pick<SandboxWidgetContent, "state" | "progress">): SandboxWidgetStateMessage {
  return { type: "oll:state", v: 1, seq, state: content.state, progress: content.progress };
}

/** A message from the widget's frame, if it is exactly one of the two; the caller has checked who sent it. */
export function readSandboxWidgetMessage(data: unknown): SandboxWidgetMessage | undefined {
  if (!data || typeof data !== "object" || Array.isArray(data)) return undefined;
  const message = data as Record<string, unknown>;
  const keys = Object.keys(message).sort().join();
  if (message.v !== 1) return undefined;
  if (message.type === "oll:ready" && keys === "type,v") return { type: "oll:ready", v: 1 };
  if (message.type === "oll:error" && (keys === "type,v" || (keys === "message,type,v" && typeof message.message === "string"))) {
    return { type: "oll:error", v: 1, message: String(message.message ?? "").slice(0, SANDBOX_WIDGET_LIMITS.errorMessage) };
  }
  return undefined;
}
