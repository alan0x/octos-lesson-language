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
  checkMs: 1_500,
  liveFrames: 3,
  elements: 512,
  listeners: 32,
  canvasSide: 2048,
  canvasPixels: 2_097_152,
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
  if (!content || typeof content !== "object" || Array.isArray(content)) fail(path, "Expected widget content");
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
  for (const [index, state] of states.entries()) {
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
  }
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
  validateSandboxWidgetContent(content, "content", fail);
  const names = (content.states as SandboxWidgetState[]).map((state) => state.name);
  if (typeof value !== "string" || !names.includes(value)) fail("value", `The widget has no state '${String(value)}'; its states: ${names.join(", ")}`);
  return { ...content, state: value, progress: 1 };
}

/* The page. */

/* The messages. */

/** Board to widget. `seq` rises with each message, so a page can tell a repeat; only the latest matters. */
export interface SandboxWidgetStateMessage { type: "oll:state"; v: 1; seq: number; state: string; progress: number }
/** Widget to board. */
export type SandboxWidgetMessage =
  | { type: "oll:ready"; v: 1 }
  | { type: "oll:error"; v: 1; message: string }
  | { type: "oll:play"; v: 1; duration?: "brief" | "normal" | "extended" };

export function sandboxWidgetStateMessage(seq: number, content: Pick<SandboxWidgetContent, "state" | "progress">): SandboxWidgetStateMessage {
  return { type: "oll:state", v: 1, seq, state: content.state, progress: content.progress ?? 1 };
}

/** An exact widget message. The caller has checked who sent it. */
export function readSandboxWidgetMessage(data: unknown): SandboxWidgetMessage | undefined {
  if (!data || typeof data !== "object" || Array.isArray(data)) return undefined;
  const message = data as Record<string, unknown>;
  if (message.v !== 1 || !Object.hasOwn(message, "type") || !Object.hasOwn(message, "v")) return undefined;
  const count = Reflect.ownKeys(message).length;
  if (message.type === "oll:ready" && count === 2) return { type: "oll:ready", v: 1 };
  if (message.type === "oll:play") {
    if (count === 2) return { type: "oll:play", v: 1 };
    if (count === 3 && Object.hasOwn(message, "duration")) {
      const { duration } = message;
      if (duration === "brief" || duration === "normal" || duration === "extended") {
        return { type: "oll:play", v: 1, duration };
      }
    }
  }
  if (message.type === "oll:error" && count === 3 && Object.hasOwn(message, "message")
    && typeof message.message === "string" && message.message.length <= SANDBOX_WIDGET_LIMITS.errorMessage) {
    return { type: "oll:error", v: 1, message: message.message };
  }
  return undefined;
}

export const HTML_NS = "http://www.w3.org/1999/xhtml";
export const SVG_NS = "http://www.w3.org/2000/svg";
export const XLINK_NS = "http://www.w3.org/1999/xlink";
const common = "id class role title lang dir hidden tabindex style";
export const WIDGET_MARKUP = {
  html: ("div span p h1 h2 h3 h4 ul ol li table thead tbody tr td th caption strong b em i small sub sup br hr " +
    "main section header footer figure figcaption button input label select option output fieldset legend canvas").split(" "),
  svg: ("svg g path line circle ellipse rect polygon polyline text tspan defs linearGradient radialGradient stop " +
    "marker clipPath symbol use").split(" "),
  htmlAttrs: (common + " type value min max step checked disabled selected for width height colspan rowspan placeholder readonly").split(" "),
  svgAttrs: (common + " xmlns xmlns:xlink viewBox preserveAspectRatio width height x y x1 x2 y1 y2 cx cy r rx ry dx dy d points " +
    "fill fill-opacity fill-rule opacity visibility stroke stroke-linecap stroke-linejoin stroke-width stroke-opacity stroke-dasharray stroke-dashoffset " +
    "transform text-anchor font-size font-weight font-family dominant-baseline vector-effect pointer-events offset stop-color stop-opacity " +
    "gradientUnits gradientTransform clip-path clip-rule marker-start marker-mid marker-end markerWidth markerHeight markerUnits orient refX refY href xlink:href").split(" "),
  extra: /^(?:data|aria)-[a-z][a-z0-9_-]*$/u.source,
  fragment: /^#[a-zA-Z_][\w.-]*$/u.source,
  paint: /^url\(#[a-zA-Z_][\w.-]*\)$/u.source,
  visibility: ["visible", "hidden", "collapse"],
  protectedAttrs: ["href", "xlink:href", "xmlns", "xmlns:xlink"],
  inputTypes: ["range", "number", "text", "checkbox", "radio", "button"],
  events: /^(?:click|dblclick|contextmenu|input|change|message|load|resize|wheel|DOMContentLoaded|(?:pointer|mouse|touch|key)[a-z]+)$/u.source,
};

// The checking document executes nothing. Only the two exact script bodies are authorized for playback.
export const SANDBOX_WIDGET_CSP = "default-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; style-src 'unsafe-inline'";
const REMOVED_GLOBALS = [
  "setTimeout", "setInterval", "requestAnimationFrame", "requestIdleCallback", "queueMicrotask", "Date", "performance",
  "Worker", "SharedWorker", "fetch", "XMLHttpRequest", "WebSocket", "EventSource", "RTCPeerConnection", "webkitRTCPeerConnection",
  "DOMParser", "Image", "Audio", "open", "BroadcastChannel", "MessageChannel", "WebAssembly", "crypto", "Proxy", "Reflect", "Symbol",
  "WebTransport", "MutationObserver", "ResizeObserver", "IntersectionObserver", "OffscreenCanvas", "Promise",
];

export interface WidgetUsage { elements: number; pixels: number }

/** Capture intrinsics before removing globals. Reserve all parsed elements, including those after the script. */
function prelude(usage: WidgetUsage): string {
  return String.raw`(()=>{"use strict";
const policy=${JSON.stringify(WIDGET_MARKUP)},limit=${JSON.stringify(SANDBOX_WIDGET_LIMITS)};
let elements=${usage.elements},pixels=${usage.pixels},listeners=0;
const html="${HTML_NS}",svg="${SVG_NS}",xlink="${XLINK_NS}";
const define=Object.defineProperty,descriptor=Object.getOwnPropertyDescriptor,invoke=Reflect.apply;
const string=String,number=Number,Err=Error,Canvas=HTMLCanvasElement;
const bind=fn=>Function.prototype.call.bind(fn);
const includes=bind(Array.prototype.includes),slice=bind(String.prototype.slice),test=bind(RegExp.prototype.test);
const extra=new RegExp(policy.extra),fragment=new RegExp(policy.fragment),paint=new RegExp(policy.paint),events=new RegExp(policy.events);
const post=window.parent.postMessage.bind(window.parent);
const tell=m=>post({type:"oll:error",v:1,message:slice(string(m||"error"),0,limit.errorMessage)},"*");
addEventListener("error",e=>tell(e.message),true);
addEventListener("unhandledrejection",e=>tell(e.reason&&e.reason.message));
addEventListener("securitypolicyviolation",e=>tell("blocked: "+e.violatedDirective));
addEventListener("wheel",e=>{if(e.ctrlKey)e.preventDefault()},{passive:false});
const lock=(owner,name,value)=>define(owner,name,{value,writable:false,configurable:false});
for(const n of ${JSON.stringify(REMOVED_GLOBALS)})try{lock(window,n,undefined)}catch(e){}
lock(Math,"random",undefined);
const no=what=>{throw new Err("A widget may not use "+what)};
const wrap=(owner,name,check)=>{
  const own=owner[name];
  lock(owner,name,function(...args){check(this,args);return invoke(own,this,args)});
};
// A page can draw text, but cannot replace the contents of a style or script.
const writable=el=>{if(el.localName==="style"||el.localName==="script")no("active content")};
const text=descriptor(Node.prototype,"textContent");
define(Node.prototype,"textContent",{get:text.get,set(v){writable(this);invoke(text.set,this,[v])},configurable:false});
for(const method of ["append","prepend","replaceChildren"])wrap(Element.prototype,method,writable);
wrap(Node.prototype,"appendChild",writable);
const element=(ns,name)=>{
  if(++elements>limit.elements||typeof name!=="string"||!(ns===html?includes(policy.html,name):ns===svg&&includes(policy.svg,name)))no("element");
  if(name==="canvas")area(300,150);
};
wrap(Document.prototype,"createElement",(_,a)=>element(html,a[0]));
wrap(Document.prototype,"createElementNS",(_,a)=>element(a[0],a[1]));
const area=(w,h,old=0)=>{
  const next=pixels-old+w*h;
  if(next>limit.canvasPixels)no("canvas pixels");
  pixels=next;
};
const resize=(el,n,v)=>{
  if(!test(/^\d{1,4}$/,v)||number(v)>limit.canvasSide)no("canvas size");
  area(n==="width"?number(v):el.width,n==="height"?number(v):el.height,el.width*el.height);
};
for(const n of ["width","height"]){
  const {get,set}=descriptor(Canvas.prototype,n);
  define(Canvas.prototype,n,{get,set(v){const s=string(v);resize(this,n,s);invoke(set,this,[number(s)])},configurable:false});
}
const attribute=(el,a,i)=>{
  const n=a[i],v=a[i+1]=string(a[i+1]),isSvg=el.namespaceURI===svg;
  writable(el);
  if(typeof n!=="string"||i&&a[0]!=null&&!(a[0]===xlink&&n==="xlink:href"))no("attribute namespace");
  if(!includes(isSvg?policy.svgAttrs:policy.htmlAttrs,n)&&!test(extra,n))no("attribute");
  if(n==="style"||n==="xmlns"||n==="xmlns:xlink")no(n);
  if(n==="visibility"&&!includes(policy.visibility,v))no("visibility");
  if(n==="type"&&el.localName==="input"&&!includes(policy.inputTypes,v))no("input type");
  if((n==="href"||n==="xlink:href")&&(el.localName!=="use"||!test(fragment,v)))no("address");
  if(test(/\\|\/\*|(?:url|image-set)\s*\(/i,v)&&!test(paint,v))no("paint");
  if(el instanceof Canvas&&(n==="width"||n==="height"))resize(el,n,v);
};
wrap(Element.prototype,"removeAttribute",(el,[n])=>{
  writable(el);
  const attrs=el.namespaceURI===svg?policy.svgAttrs:policy.htmlAttrs;
  if(typeof n!=="string"||includes(policy.protectedAttrs,n)||(!includes(attrs,n)&&!test(extra,n)))no("attribute");
  // Removing a canvas dimension would resize its bitmap outside the pixel budget.
  if(el instanceof Canvas&&(n==="width"||n==="height"))no("canvas size");
});
wrap(Element.prototype,"setAttribute",(el,a)=>attribute(el,a,0));
wrap(Element.prototype,"setAttributeNS",(el,a)=>attribute(el,a,1));
wrap(EventTarget.prototype,"addEventListener",(_,a)=>{
  if(++listeners>limit.listeners||typeof a[0]!=="string"||!test(events,a[0]))no("listener");
});
wrap(Canvas.prototype,"getContext",(_,a)=>{if(a[0]!=="2d")no("canvas context")});
for(const [owner,name] of [[Node.prototype,"cloneNode"],[Element.prototype,"insertAdjacentHTML"],[Element.prototype,"animate"],[Document.prototype,"write"],[Document.prototype,"writeln"],[Range.prototype,"createContextualFragment"]])lock(owner,name,()=>no(name));
for(const name of ["innerHTML","outerHTML"])define(Element.prototype,name,{get:()=>"",set:()=>no(name),configurable:false});
for(const intrinsic of [Object.prototype,Function.prototype,Array.prototype,String.prototype,RegExp.prototype,Math])Object.freeze(intrinsic);
})();`;
}

const PRELUDE_STYLE = "*,*::before,*::after,*::marker{animation:none!important;transition:none!important}html,body{margin:0;height:100%;overflow:hidden;background:#fff;color:#1d2433;font:15px/1.45 system-ui,-apple-system,\"PingFang SC\",\"Noto Sans SC\",sans-serif;touch-action:none;-webkit-user-select:none;user-select:none}";
const scriptTag = (slash: "" | "/"): string => ["<", slash, "script>"].join("");
export const WIDGET_CHECK_HEAD = {
  policy: SANDBOX_WIDGET_CSP + "; script-src 'none'", style: PRELUDE_STYLE, script: prelude({ elements: 0, pixels: 0 }),
};
function page(html: string, { policy, style, script }: typeof WIDGET_CHECK_HEAD): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><style>${style}</style>${scriptTag("")}${script}${scriptTag("/")}</head><body>\n${html}\n</body></html>`;
}

export function sandboxWidgetDocument(html: string): string {
  return page(html, WIDGET_CHECK_HEAD);
}

/** Hash the normalized text parsed by parse5. The host must provide Web Crypto. */
export async function sandboxWidgetPlaybackDocument(html: string, code: string, usage: WidgetUsage): Promise<string> {
  const hash = async (source: string): Promise<string> => {
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source));
    return `'sha256-${btoa(String.fromCharCode(...new Uint8Array(bytes)))}'`;
  };
  const script = prelude(usage);
  const hashes = await Promise.all([hash(script), hash(code)]);
  return page(html, { script, style: PRELUDE_STYLE, policy: SANDBOX_WIDGET_CSP + "; script-src " + hashes.join(" ") });
}
