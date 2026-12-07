import { bindUi, ui, inheritUiLocale } from "./ui-localization.js";
import { plotFrame, extendPlotRanges, plotSurfaceSize, followPlotSamples, compilePlotExpression, curveLegendText, curveSeriesIndices, onCurveInterval, type PlotRange, type PlotSampleAnimation } from "./plot.js";
import {
  coordinateWheelZoomFactor,
  panCoordinateRanges,
  validCoordinateRange,
  zoomCoordinateRanges,
  type CoordinateRanges,
} from "./coordinate-view.js";

type Ranges = CoordinateRanges;
type State = {disposed?:boolean;ranges:Ranges;signature:string;exploring:boolean;hidden:Set<number>;dialog?:HTMLDialogElement;gesture?:{host:HTMLElement;pointers:Map<number,{x:number;y:number}>};draw?:()=>void};
const states=new WeakMap<HTMLElement,State>();
interface PlotController {
  body: HTMLElement;
  signature: string;
  update: (node: Record<string,any>, variables: Record<string,number>, animation?: PlotSampleAnimation) => void;
}
const controllers = new WeakMap<HTMLElement, PlotController>();
/**
 * A component card's plot (decision 0032, Phase 2B-1): its lines have fixed places and styles (`legend_rows`,
 * `plotSeries`), the learner never hides one, and a value change redraws it in place. Only the player's presenter
 * makes one; a lesson's plot card is never one.
 */
type LegendRow = { id: string; series: number; drawn: boolean; text: string };
function componentRows(node: Record<string,any>): LegendRow[] | undefined {
  return typeof node.component === "string" && Array.isArray(node.content?.legend_rows) ? node.content.legend_rows : undefined;
}
/**
 * What a redraw in place keeps. A lesson's plot is rebuilt when a curve's formula changes; a component's only when its
 * frame or its line places change, never when a value moves a line or a line appears or goes, so the learner's
 * exploring, pan, zoom and focus stay.
 */
function controllerSignature(node: Record<string,any>): string {
  const rows = componentRows(node);
  if (rows) return JSON.stringify([node.kind, node.role, node.component, node.content?.title, node.content?.label, node.content?.axes, rows.map((row) => [row.id, row.series])]);
  return JSON.stringify([node.kind, node.role, node.content?.title, node.content?.label,
    node.content?.axes, node.content?.curves?.map((curve: Record<string,any>) => [curve.id, curve.expression, curve.kind])]);
}
export function updatePlotExplorer(parent: HTMLElement, node: Record<string,any>, variables: Record<string,number>, animation?: PlotSampleAnimation): boolean {
  const controller = controllers.get(parent);
  if (!controller || controller.body.parentNode !== parent || controller.signature !== controllerSignature(node)) return false;
  controller.update(node, variables, animation);
  return true;
}
export function disposePlotExplorer(parent:HTMLElement):void {
  const state=states.get(parent);
  if (!state) return;
  state.disposed=true;
  state.dialog?.close();
  state.dialog?.remove();
  states.delete(parent);
  controllers.delete(parent);
}
export function zoomPlotRanges(
  ranges: Ranges,
  factor: number,
  anchor = { x: .5, y: .5 },
  displayed = ranges,
): Ranges {
  const zoomed = zoomCoordinateRanges(displayed, factor, anchor);
  if (displayed === ranges) return zoomed;
  if (rangesEqual(zoomed, displayed)) return ranges;

  // Keep the same point under the cursor in the displayed viewport, then
  // remove its padding so the card and large view share the same zoom state.
  const crop = (axis: "x" | "y"): PlotRange => {
    const before = displayed[axis];
    const after = zoomed[axis];
    const scale = (after.max - after.min) / (before.max - before.min);
    return {
      min: after.min + (ranges[axis].min - before.min) * scale,
      max: after.max + (ranges[axis].max - before.max) * scale,
    };
  };
  return { x: crop("x"), y: crop("y") };
}
export function panPlotRanges(ranges:Ranges,dx:number,dy:number):Ranges {
  return panCoordinateRanges(ranges,dx,dy);
}

function rangesEqual(left: Ranges, right: Ranges): boolean {
  return left.x.min === right.x.min && left.x.max === right.x.max
    && left.y.min === right.y.min && left.y.max === right.y.max;
}

/** View-only state stays out of lesson variables, model input and replay events. */
export function renderPlotExplorer(parent:HTMLElement,node:Record<string,any>,variables:Record<string,number>,
  draw:(host:HTMLElement,node:Record<string,any>,variables:Record<string,number>,width:number,height:number)=>void,
  animation?: PlotSampleAnimation):void {
  const axes=node.content?.axes??{};
  const valid=(r:any):PlotRange=>validCoordinateRange(r,{min:-5,max:5});
  const recommended={x:valid(axes.x),y:valid(axes.y)};
  let curves:any[]=node.content?.curves??[];
  const xLabel=String(axes.x?.label||"x"),yLabel=String(axes.y?.label||"y");
  const defaultAxisNames=xLabel==="x"&&yLabel==="y";
  const rows=componentRows(node);
  const signature=rows?JSON.stringify({axes,component:node.component,rows:rows.map(row=>[row.id,row.series])}):JSON.stringify({axes,curves:curves.map(c=>[c.id,c.expression])});
  const storageKey=parent.dataset.plotViewScope?`oll.plot.view.v1:${parent.dataset.plotViewScope}:${node.id}`:undefined;
  let state=states.get(parent);
  if(!state||state.signature!==signature){
    const previousDialog=state?.dialog;
    state={ranges:structuredClone(recommended),signature,exploring:false,hidden:new Set(),dialog:previousDialog};
    if(storageKey)try{const saved=JSON.parse(sessionStorage.getItem(storageKey)??'null');if(saved?.signature===signature&&saved.ranges){
      state.ranges={x:valid(saved.ranges.x),y:valid(saved.ranges.y)};
    }}catch{}
    states.set(parent,state);
  }
  const current=state;
  const compileEvaluators=()=>curves.map(c=>{try{return c.kind==='implicit'?undefined:compilePlotExpression(c.expression,variables);}catch{return undefined;}});
  let evaluators=compileEvaluators();
  const surfaces:Array<{body:HTMLElement;large:boolean}>=[];
  const save=()=>{if(storageKey)try{sessionStorage.setItem(storageKey,JSON.stringify({signature,ranges:current.ranges}));}catch{}};
  const toolbar=document.createElement('div'); toolbar.className='plot-toolbar';
  toolbar.dataset.ollBoardInput='ignore';toolbar.dataset.ollInkInput='ignore';
  const button=(label:string,title:string,action:()=>void)=>{
    const b=document.createElement('button');b.type='button';bindUi(parent,b,'label',()=>{b.textContent=ui(parent,label);b.title=ui(parent,title);b.setAttribute('aria-label',ui(parent,title));});b.onclick=action;toolbar.append(b);return b;
  };
  const refresh=()=>{if(current.disposed)return;save();for(const s of surfaces)paint(s.body,s.large);syncControls();};
  let queued=false;
  const schedule=()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;refresh();});};
  const explore=button('探索','切换图内平移和缩放',()=>{current.exploring=!current.exploring;explore.setAttribute('aria-pressed',String(current.exploring));refresh();});
  explore.dataset.action='explore';
  explore.setAttribute('aria-pressed',String(current.exploring));
  const restore=button('恢复','恢复课程视图和图层，保留参数',()=>{current.ranges=structuredClone(recommended);current.hidden.clear();refresh();});
  restore.dataset.action='restore';
  const expand=button('大图','放大查看函数图',()=>{
    if(current.dialog)return;
    const dialog=document.createElement('dialog');dialog.className='oll-plot-dialog';current.dialog=dialog;
    document.body.append(dialog);mountDialog(dialog);dialog.showModal();
    dialog.addEventListener('close',()=>{current.dialog=undefined;dialog.remove();expand.focus();},{once:true});
  });
  expand.dataset.action='expand';
  function syncControls(){
    const restored=rangesEqual(current.ranges,recommended)&&current.hidden.size===0;
    for(const root of [toolbar,current.dialog].filter(Boolean) as HTMLElement[]){
      root.querySelector<HTMLElement>('[data-action=explore]')?.setAttribute('aria-pressed',String(current.exploring));
      const restoreControl=root.querySelector<HTMLElement>('[data-action=restore]');
      if(restoreControl)restoreControl.hidden=restored;
    }
  }
  parent.append(toolbar);
  const body=document.createElement('div');body.className='plot-explorer-body';parent.append(body);surfaces.push({body,large:false});
  function mountDialog(dialog:HTMLDialogElement){
    dialog.replaceChildren();
    const close=document.createElement('button');bindUi(parent,close,'text',()=>{close.textContent=ui(parent,'关闭大图');});close.type='button';close.onclick=()=>dialog.close();dialog.append(close);
    const title=document.createElement('h2');bindUi(parent,title,'text',()=>{title.textContent=node.content?.title??ui(parent,'函数图');});dialog.append(title);
    const controls=toolbar.cloneNode(true) as HTMLElement;
    bindUi(parent,controls,'labels',()=>{controls.querySelectorAll('button').forEach((b,i)=>{const original=toolbar.querySelectorAll('button')[i];if(original){b.textContent=original.textContent;b.title=original.title;b.setAttribute('aria-label',original.getAttribute('aria-label')??'');}});});
    const original=Array.from(toolbar.querySelectorAll('button'));
    controls.querySelectorAll('button').forEach((b,i)=>{b.onclick=()=>{original[i]?.click();b.setAttribute("aria-pressed",original[i]?.getAttribute("aria-pressed")??"false");};if(b.dataset.action==='expand')b.remove();});dialog.append(controls);
    const shell=document.createElement('div');shell.className='oll-board-runtime plot-dialog-shell';
    const body=document.createElement('div');shell.append(body);dialog.append(shell);surfaces.push({body,large:true});paint(body,true);
  }
  function paint(host:HTMLElement,large:boolean){
    if(!host.isConnected && host!==body)return;
    // Keep the coordinate SVG and captured-pointer host across variable updates.
    for (const child of [...host.children]) if (child.tagName.toLowerCase() !== 'svg') child.remove();
    host.dataset.ollBoardInput=current.exploring?'ignore':'';host.dataset.ollInkInput=current.exploring?'ignore':'';
    const adaptive = axes.equal_scale === true && axes.layout === "adaptive";
    const { width, height } = plotSurfaceSize({ large, adaptive, viewport: { width: window.innerWidth, height: window.innerHeight }, x: recommended.x, y: recommended.y });
    let ranges = current.ranges;
    if (animation && !current.exploring && rangesEqual(ranges, recommended)) {
      try {
        const y = evaluators[0]?.(animation.to);
        if (y !== undefined && Number.isFinite(y)) {
          ranges = followPlotSamples(ranges, node.content?.points ?? [], { x: animation.to, y });
        }
      } catch { /* Undefined sample positions do not change the view. */ }
    }
    const fitRanges = (value: Ranges) => adaptive ? extendPlotRanges(width, height, value) : value;
    const requested = ranges;
    ranges = fitRanges(requested);
    const frame=plotFrame(width,height,ranges.x,ranges.y,axes.equal_scale===true);
    // Pieces of one piecewise function share a series: one colour, one legend entry, shown and hidden together.
    // A component's lines keep the styles their places give them, whichever are drawn.
    const legendRows=componentRows(node);
    const seriesOf=legendRows?curves.map((c,i)=>Number.isInteger(c.plotSeries)?c.plotSeries as number:curveSeriesIndices(curves)[i]!):curveSeriesIndices(curves);
    const content={...node.content,axes:{...axes,x:{...axes.x,...ranges.x},y:{...axes.y,...ranges.y}},curves:curves.map((c,i)=>({...c,plotSeries:seriesOf[i]})).filter((_,i)=>!current.hidden.has(i))};
    inheritUiLocale(host,parent);
    draw(host,{...node,content},variables,width,height);
    host.querySelector('.plot-legend')?.remove();
    const legend=document.createElement('div');legend.className='plot-legend';legend.dataset.ollBoardInput='ignore';legend.dataset.ollInkInput='ignore';
    if(legendRows){
      // One row per line, drawn or not, each on its own line: the legend, and so the card, keeps one height. No boxes
      // to hide a line: a component's lines are shown or not by its parameters.
      legend.classList.add('plot-legend-rows');
      for(const row of legendRows){
        const item=document.createElement('div');item.className=`plot-legend-item plot-series-${Number(row.series)%6}`;item.dataset.line=String(row.id);
        if(!row.drawn)item.classList.add(row.text?'plot-legend-missing':'plot-legend-off');
        const words=document.createElement('span');words.className='plot-legend-text';words.textContent=row.text||'\u00a0';item.append(words);legend.append(item);
      }
      host.append(legend);
    }
    // A curve with `legend: false` (a line graph's pieces, decision 0031) has no legend item and no show/hide box.
    const listed=legendRows?[]:[...new Set(seriesOf.filter((_,i)=>curves[i].legend!==false))];
    const seriesCount=listed.length;
    listed.forEach(series=>{const members=curves.flatMap((c,i)=>seriesOf[i]===series&&c.legend!==false?[i]:[]);
      const label=document.createElement('label');label.className=`plot-legend-item plot-series-${series%6}`;
      if(seriesCount>1){const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.checked=!members.some(i=>current.hidden.has(i));
        checkbox.onchange=()=>{for(const i of members)checkbox.checked?current.hidden.delete(i):current.hidden.add(i);refresh();};label.append(checkbox);}
      const displayText = members.map(i=>curveLegendText(curves[i], variables, defaultAxisNames)).join(ui(parent,'；'));
      label.append(document.createTextNode(displayText));legend.append(label);
    });if(seriesCount)host.append(legend);
    const readout=document.createElement('output');readout.className='plot-probe-readout';bindUi(parent,readout,'text',()=>{readout.textContent=ui(parent,current.hidden.size
      ? '部分曲线已隐藏；练习前请恢复课程视图。'
      : current.exploring?'探索中：拖动空白平移，滚轮/双指缩放。':'指向曲线查看坐标');});
    // A component's plot keeps the readout's line while it is empty, so exploring or pointing never resizes its card.
    const showReadout=(shown:boolean)=>{if(legendRows){readout.hidden=false;readout.classList.toggle('plot-probe-readout-idle',!shown);}else readout.hidden=!shown;};
    showReadout(current.exploring||current.hidden.size>0);host.append(readout);
    const svg=host.querySelector('svg') as SVGSVGElement|null;if(!svg)return;
    // The large view draws at its planned size; CSS must not stretch a narrowed equal-unit surface.
    if(large){svg.style.maxWidth=`${width}px`;svg.style.marginInline='auto';}
    svg.style.touchAction=current.exploring?'none':'';svg.dataset.ollBoardWheel='capture';svg.setAttribute('tabindex','0');bindUi(parent,svg,'aria',()=>{svg.setAttribute('aria-label',ui(parent,'函数图；滚轮缩放，探索模式可拖动平移'));});
    const anchor=(clientX:number,clientY:number)=>{const rect=svg.getBoundingClientRect();
      const svgX=(clientX-rect.left)/rect.width*width,svgY=(clientY-rect.top)/rect.height*height;
      return {inside:svgX>=frame.left&&svgX<=frame.right&&svgY>=frame.top&&svgY<=frame.bottom,
        x:Math.max(0,Math.min(1,(svgX-frame.left)/frame.width)),y:Math.max(0,Math.min(1,1-(svgY-frame.top)/frame.height))};};
    svg.onwheel=event=>{const point=anchor(event.clientX,event.clientY);if(!point.inside)return;event.preventDefault();event.stopPropagation();
      const source = animation && !current.exploring && rangesEqual(current.ranges, recommended)
        ? requested : current.ranges;
      const displayed = fitRanges(source);
      current.ranges=zoomPlotRanges(source,coordinateWheelZoomFactor(event.deltaY,event.deltaMode),point,displayed);schedule();};
    // Pointer capture lives on the persistent host: redraws do not lose the gesture.
    svg.onpointerdown=event=>{if(!current.exploring)return;event.preventDefault();event.stopPropagation();host.setPointerCapture(event.pointerId);
      if(current.gesture?.host!==host)current.gesture={host,pointers:new Map()};
      current.gesture.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});};
    host.onpointermove=event=>{
      const gesture=current.gesture;
      if(gesture?.host===host&&gesture.pointers.has(event.pointerId)&&current.exploring){
        const previous=gesture.pointers.get(event.pointerId)!;
        const before=[...gesture.pointers.values()];
        gesture.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
        const after=[...gesture.pointers.values()];
        if(before.length===2){
          const distance=(p:typeof before)=>Math.hypot(p[0]!.x-p[1]!.x,p[0]!.y-p[1]!.y);
          const a=distance(before),b=distance(after);
          const rect=svg.getBoundingClientRect();
          const beforeMid={x:(before[0]!.x+before[1]!.x)/2,y:(before[0]!.y+before[1]!.y)/2};
          const afterMid={x:(after[0]!.x+after[1]!.x)/2,y:(after[0]!.y+after[1]!.y)/2};
          const displayed = fitRanges(current.ranges);
          current.ranges=panPlotRanges(current.ranges,
            (beforeMid.x-afterMid.x)/rect.width*width/frame.width*(displayed.x.max-displayed.x.min),
            (afterMid.y-beforeMid.y)/rect.height*height/frame.height*(displayed.y.max-displayed.y.min));
          if(a>1&&b>1) {
            const center = anchor(afterMid.x, afterMid.y);
            const panned = fitRanges(current.ranges);
            current.ranges=zoomPlotRanges(current.ranges,a/b,center,panned);
          }
        } else {
          const rect=svg.getBoundingClientRect();
          const displayed = fitRanges(current.ranges);
          const dx=(previous.x-event.clientX)/rect.width*width/frame.width*(displayed.x.max-displayed.x.min);
          const dy=(event.clientY-previous.y)/rect.height*height/frame.height*(displayed.y.max-displayed.y.min);
          const next=panPlotRanges(current.ranges,dx,dy);
          if([next.x.min,next.x.max,next.y.min,next.y.max].every(v=>Number.isFinite(v)&&Math.abs(v)<=1e12))current.ranges=next;
        }
        schedule();return;
      }
      const point=anchor(event.clientX,event.clientY),x=ranges.x.min+point.x*(ranges.x.max-ranges.x.min);
      const candidates=evaluators.flatMap((f,i)=>{if(!f||current.hidden.has(i)||!onCurveInterval(curves[i],x))return [];let y;try{y=f(x);}catch{return [];}
        return Number.isFinite(y)&&y>=ranges.y.min&&y<=ranges.y.max?[{i,y,distance:Math.abs((y-ranges.y.min)/(ranges.y.max-ranges.y.min)-point.y)}]:[];});
      candidates.sort((a,b)=>a.distance-b.distance);const hit=candidates[0];
      svg.querySelectorAll('[data-plot-probe]').forEach(e=>e.remove());
      if(hit){const px=frame.left+point.x*frame.width,py=frame.bottom-(hit.y-ranges.y.min)/(ranges.y.max-ranges.y.min)*frame.height;
        for(const coordinates of [[px,frame.top,px,frame.bottom],[frame.left,py,frame.right,py]]){
          const line=document.createElementNS('http://www.w3.org/2000/svg','line');line.dataset.plotProbe='true';
          ['x1','y1','x2','y2'].forEach((key,i)=>line.setAttribute(key,String(coordinates[i])));
          line.setAttribute('stroke','#7b8d88');line.setAttribute('stroke-dasharray','3 3');line.setAttribute('pointer-events','none');svg.append(line);
        }
      }
      if (hit) {
        const hitCurve = curves[hit.i];
        const values = { label: curveLegendText(hitCurve, variables, defaultAxisNames), x: xLabel, xValue: Number(x.toPrecision(5)), y: yLabel, yValue: Number(hit.y.toPrecision(5)) };
        // Bound like every other readout state, so a language switch keeps the coordinates shown.
        bindUi(parent,readout,'text',()=>{readout.textContent=ui(parent,"{label}：{x} ≈ {xValue}，{y} ≈ {yValue}",values);});
      } else {
        bindUi(parent,readout,'text',()=>{readout.textContent=ui(parent,'当前位置没有可读曲线');});
      }
      showReadout(true);
    };
    host.onpointerup=event=>{current.gesture?.pointers.delete(event.pointerId);if(host.hasPointerCapture(event.pointerId))host.releasePointerCapture(event.pointerId);};host.onpointercancel=host.onpointerup;
    svg.onkeydown=event=>{if(!['+','=','-','0','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();event.stopPropagation();
      if(event.key==='0')current.ranges=structuredClone(recommended);
      else if(['+','=','-'].includes(event.key))current.ranges=zoomPlotRanges(current.ranges,event.key==='-'?1.25:.8);
      else {const dx=(ranges.x.max-ranges.x.min)*.08*(event.key==='ArrowLeft'?-1:event.key==='ArrowRight'?1:0);
        const dy=(ranges.y.max-ranges.y.min)*.08*(event.key==='ArrowDown'?-1:event.key==='ArrowUp'?1:0);current.ranges=panPlotRanges(current.ranges,dx,dy);}
      refresh();(host.querySelector("svg") as SVGSVGElement|null)?.focus();};
  }
  current.draw=refresh;
  if(current.dialog)mountDialog(current.dialog);
  refresh();
  controllers.set(parent, {
    body, signature: controllerSignature(node),
    update(nextNode, nextVariables, nextAnimation) {
      node = nextNode;
      variables = nextVariables;
      animation = nextAnimation;
      curves = node.content?.curves ?? [];
      evaluators = compileEvaluators();
      refresh();
    },
  });
}
