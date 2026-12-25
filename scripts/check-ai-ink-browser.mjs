import { chromium } from 'playwright-core';
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
const temp = await mkdtemp(join(tmpdir(), 'oll-ai-ink-'));
const outfile = join(temp, 'probe.js');
await build({ stdin: { contents: `
import './packages/ink-runtime/styles.css';
import { InkRuntime } from './packages/ink-runtime/src/runtime.ts';
import { Stroke, Color4, Path, Mat33, Vec2, Erase, uniteCommands, SelectionTool } from 'js-draw';
import { assertInkSelectionIntegrity } from './packages/ink-runtime/src/selection-record.ts';
import { inkComponentOrigin } from './packages/ink-runtime/src/component-identity.ts';
Object.assign(window, { SelectionToolForProbe: SelectionTool, InkRuntime, Stroke, Color4, Path, Mat33, Vec2, Erase, uniteCommands, inkComponentOrigin, assertInkSelectionIntegrity });
`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'browser', outfile });
const bundle = await readFile(outfile);
const styles = await readFile(join(temp, 'probe.css'));
const server = createServer((req,res) => {
 res.setHeader('Content-Type',req.url==='/probe.js'?'text/javascript':req.url==='/probe.css'?'text/css':'text/html');
 res.end(req.url==='/probe.js'?bundle:req.url==='/probe.css'?styles:'<link rel="stylesheet" href="/probe.css"><div id="board" style="position:relative;width:900px;height:700px"></div><script type="module" src="/probe.js"></script>');
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true, ...(process.env.OLL_BROWSER_EXECUTABLE ? { executablePath: process.env.OLL_BROWSER_EXECUTABLE } : {})});
try {
 const page=await browser.newPage();
 await page.goto(`http://127.0.0.1:${server.address().port}`);
 await page.waitForFunction(()=>window.InkRuntime);
 const result=await page.evaluate(async()=>{
  const check=(ok,msg)=>{if(!ok)throw new Error(msg);};
  const viewport=document.querySelector('#board');
  const camera={panX:0,panY:0,scale:1};
  const board={setInputOwner:()=>{},getCameraState:()=>camera,getCameraSnapshot:()=>({camera,viewport:viewport.getBoundingClientRect(),settled:true}),subscribeCamera:(fn)=>{fn(camera);return()=>{};},viewportToBoard:p=>p,isPanOverrideActive:()=>false,isGestureActive:()=>false,abortActiveGesture:()=>{},holdCameraForInk:()=>false,releaseCameraAfterInk:()=>{}};
  const mount=()=>window.InkRuntime.mount({board,viewport,storageKey:'probe',documentId:'probe',autosaveDelayMs:10});
  let ink=mount();await ink.ready;
  check(await ink.writeAiPaths('turn-A',['M20 20 L100 20 L100 40 L20 40 Z']),'first write');
  check(ink.state.component_count===1,'one component');
  check(window.inkComponentOrigin(ink.editor.image.getAllComponents().find(c=>c.isSelectable()))==='ai','origin');
  check(!await ink.writeAiPaths('turn-A',['M1 1 L2 1 L2 2 Z']),'no duplicate');
  await ink.undo();await ink.saveNow();
  check(ink.state.component_count===0,'undo');
  check(!await ink.writeAiPaths('turn-A',['M1 1 L2 1 L2 2 Z']),'undo not resurrected');
  await ink.redo();await ink.saveNow();check(ink.state.component_count===1,'redo');
  await ink.destroy();ink=mount();await ink.ready;
  check(ink.state.component_count===1,'restored component');
  check(window.inkComponentOrigin(ink.editor.image.getAllComponents().find(c=>c.isSelectable()))==='ai','restored origin '+JSON.stringify(ink.editor.image.getAllComponents().map(c=>c.getLoadSaveData()))+' SVG '+localStorage.getItem('probe'));
  check(!await ink.writeAiPaths('turn-A',['M1 1 L2 1 L2 2 Z']),'restored ledger');
  // Playback uses an empty document; restoring merges ink and consumed IDs.
  await ink.destroy();
  const playback=window.InkRuntime.mount({board,viewport,storageKey:'replay',documentId:'replay'});
  await playback.ready;check(playback.state.component_count===0,'playback hides original ink');
  await playback.mergeSavedDocument('probe','probe');
  check(playback.state.component_count===1,'playback restores original ink');
  check(!await playback.writeAiPaths('turn-A',['M1 1 L2 1 L2 2 Z']),'playback restores consumption ledger');
  await playback.destroy();ink=mount();await ink.ready;
  // Exercise real js-draw editing, including its fresh-stroke partial eraser.
  const originalStroke=ink.editor.image.getAllComponents().find(c=>c.isSelectable());
  const idOf=c=>c.getLoadSaveData().svgAttrs.find(a=>a[0]==='data-octos-ink-component-id')[1];
  const originalId=idOf(originalStroke);
  await ink.editor.dispatch(originalStroke.transformBy(window.Mat33.translation(window.Vec2.of(15,0))));
  check(idOf(originalStroke)===originalId && window.inkComponentOrigin(originalStroke)==='ai','move preserves identity and origin');
  const copy=originalStroke.clone();
  check(idOf(copy)!==originalId && window.inkComponentOrigin(copy)==='ai','copy gets new identity and keeps origin');
  const parts=originalStroke.withRegionErased(window.Path.fromString('M60 10 L70 10 L70 50 L60 50 Z'),ink.editor.viewport);
  check(parts.length>0 && !parts.includes(originalStroke),'partial eraser actually split ink');
  check(parts.every(p=>window.inkComponentOrigin(p)==='ai'),'erased descendants preserve origin');
  check(new Set(parts.map(idOf)).size===parts.length && parts.every(p=>idOf(p)!==originalId),'erased descendants have unique IDs');
  await ink.editor.dispatch(window.uniteCommands([new window.Erase([originalStroke]),...parts.map(p=>ink.editor.image.addComponent(p))]));
  await ink.saveNow();await ink.undo();await ink.redo();await ink.saveNow();
  await ink.destroy();ink=mount();await ink.ready;
  check(ink.editor.image.getAllComponents().filter(c=>c.isSelectable()).every(c=>window.inkComponentOrigin(c)==='ai'),'erased descendants survive undo redo reload');
  // Capture A while save is deliberately delayed; switch selection to B.
  const a=ink.editor.image.getAllComponents().find(c=>c.isSelectable());
  const b=window.Stroke.fromFilled('M200 200 L240 200 L240 240 Z',window.Color4.red);
  ink.selectedComponents=[a];
  const original=ink.saveNow.bind(ink);let release;
  ink.saveNow=()=>new Promise(r=>{release=r;});
  const capture=ink.captureSelectionSnapshot();ink.selectedComponents=[b];release(null);
  const snapshot=await capture;check(snapshot.bounds.x<100,'capture frozen before save');
  check(snapshot.format_version===5,'AI selection uses v5');
  check(snapshot.component_origins.every(origin=>origin==='ai'),'AI selection origins');
  await window.assertInkSelectionIntegrity(snapshot);
  let integrityRejected=false;
  try {await window.assertInkSelectionIntegrity({...snapshot,component_origins:['student']});} catch {integrityRejected=true;}
  check(integrityRejected,'origin tampering rejected');
  ink.saveNow=original;await ink.destroy();
  // A failed storage write must retry persistence without duplicating paths.
  let saved=null,fail=false;
  const store={load:()=>saved,save:(_key,record)=>{if(fail)throw new Error('injected storage failure');saved=structuredClone(record);}};
  const mountFault=()=>window.InkRuntime.mount({board,viewport,storageKey:'fault',documentId:'fault',store,autosaveDelayMs:10000});
  ink=mountFault();await ink.ready;fail=true;
  let rejected=false;
  try {await ink.writeAiPaths('fault-A',['M20 20 L100 20 L100 40 Z']);}catch{rejected=true;}
  check(rejected && saved===null,'failed write is not persisted');
  check(ink.state.component_count===1,'failed save retains whole visible transaction');
  fail=false;check(!await ink.writeAiPaths('fault-A',['M1 1 L2 1 L2 2 Z']),'save retry does not duplicate');
  check(saved.format_version===2,'AI document rejects legacy writers');
  await ink.undo();await ink.saveNow();await ink.destroy();
  ink=mountFault();await ink.ready;
  check(ink.state.component_count===0,'undo persists across reload');
  check(!await ink.writeAiPaths('fault-A',['M1 1 L2 1 L2 2 Z']),'reload does not refill undone writing');
  await Promise.all([ink.writeAiPaths('parallel-A',['M1 1 L2 1 L2 2 Z']),ink.writeAiPaths('parallel-B',['M3 3 L4 3 L4 4 Z'])]);
  check(ink.state.component_count===2,'concurrent distinct transactions persist');
  await ink.destroy();ink=mountFault();await ink.ready;
  check(ink.state.component_count===2,'concurrent transactions reload');
  check(!await ink.writeAiPaths('parallel-A',['M1 1 L2 1 L2 2 Z']),'parallel ledger preserved');
  // Deleting a selection removes only the selected strokes, and undo restores them.
  const [keep,drop]=ink.editor.image.getAllComponents().filter(c=>c.isSelectable());
  {const box=drop.getExactBBox();const found=ink.strokeBoundsAt({x:box.center.x,y:box.center.y},0);
   check(found&&Math.abs(found.x-box.x)<.01&&Math.abs(found.width-box.width)<.01,'stroke under a point is found');
   check(ink.strokeBoundsAt({x:5000,y:5000})===null,'no stroke where nothing is drawn');}
  ink.setMode('select');ink.getTool(window.SelectionToolForProbe).setSelection([drop]);
  await ink.deleteSelection();await ink.saveNow();
  check(ink.state.component_count===1 && ink.state.selected_count===0,'delete selection removes the selected stroke');
  check(ink.editor.image.getAllComponents().includes(keep),'delete selection keeps other strokes');
  await ink.undo();await ink.saveNow();check(ink.state.component_count===2,'undo restores deleted selection');
  // Replacing a captured selection erases it and adds AI paths as one undo step,
  // and refuses when the selection or document changed after capture.
  {const [other,target]=ink.editor.image.getAllComponents().filter(c=>c.isSelectable());
   const select=c=>{ink.setMode('select');ink.getTool(window.SelectionToolForProbe).setSelection([c]);};
   const expectedNow=async()=>{const source=await ink.captureSelectionSnapshot();
     return {source,selectionRevision:ink.state.selection_revision,contentRevision:ink.state.content_revision};};
   select(target);let expected=await expectedNow();
   select(other);let refused=false;
   try{await ink.replaceSelectionWithAiPaths('replace-stale',['M1 1 L2 1 L2 2 Z'],expected);}catch{refused=true;}
   check(refused&&ink.state.component_count===2,'replace refuses a changed selection');
   select(target);expected=await expectedNow();
   await ink.writeAiPaths('replace-interleaved',['M5 5 L6 5 L6 6 Z']);refused=false;
   try{await ink.replaceSelectionWithAiPaths('replace-edited',['M1 1 L2 1 L2 2 Z'],expected);}catch{refused=true;}
   check(refused&&ink.state.component_count===3,'replace refuses after the document changed');
   await ink.undo();await ink.saveNow();
   select(target);expected=await expectedNow();
   check(await ink.replaceSelectionWithAiPaths('replace-A',['M300 300 L340 300 L340 340 Z','M350 300 L390 300 L390 340 Z'],expected),'replace selection');
   await ink.saveNow();
   const after=ink.editor.image.getAllComponents().filter(c=>c.isSelectable());
   check(after.length===3&&!after.includes(target)&&after.includes(other),'replace erases only the selected strokes');
   check(after.filter(c=>window.inkComponentOrigin(c)==='ai').length===2+(window.inkComponentOrigin(other)==='ai'?1:0),'replacement is AI writing');
   check(ink.state.selected_count===0,'replace clears the selection');
   await ink.undo();await ink.saveNow();
   const restored=ink.editor.image.getAllComponents().filter(c=>c.isSelectable());
   check(restored.length===2&&restored.includes(target),'one undo restores the original strokes');
   await ink.redo();await ink.saveNow();
   check(ink.editor.image.getAllComponents().filter(c=>c.isSelectable()).length===3,'redo reapplies the replacement');
   check(!await ink.replaceSelectionWithAiPaths('replace-A',['M1 1 L2 1 L2 2 Z'],expected),'replacement artifact is not applied twice');}
  await ink.destroy();
  return {passed:['delete selection','replace selection','write','origin','idempotency','undo','redo','reload','capture during save','v5 integrity','save failure retry','undo reload','concurrent writers','legacy write protection','move','copy','partial erase undo redo reload']};
 });
 const move = await page.evaluate(async () => {
   const viewport=document.querySelector('#board'), camera={panX:0,panY:0,scale:1};
   const board={setInputOwner:()=>{},getCameraState:()=>camera,getCameraSnapshot:()=>({camera,viewport:viewport.getBoundingClientRect(),settled:true}),subscribeCamera:fn=>{fn(camera);return()=>{};},viewportToBoard:p=>p,isPanOverrideActive:()=>false,isGestureActive:()=>false,abortActiveGesture:()=>{},holdCameraForInk:()=>false,releaseCameraAfterInk:()=>{}};
   const ink=window.InkRuntime.mount({board,viewport,storageKey:'pointer-move',documentId:'pointer-move'});
   await ink.ready;await ink.writeAiPaths('move',['M200 200 L350 200 L350 280 L200 280 Z']);
   ink.setMode('select');window.pointerInk=ink;
   const bounds=viewport.getBoundingClientRect();
   return {left:bounds.x,top:bounds.y,before:ink.state.content_bounds.x};
 });
 // A small selection gesture only needs to intersect the large stroke. The
 // resulting visible selection box is derived from the entire selected stroke.
 // Dragging must work throughout that visible box, not just inside this small
 // original gesture.
 await page.mouse.move(move.left+245,move.top+190);await page.mouse.down();
 await page.mouse.move(move.left+270,move.top+210,{steps:5});await page.mouse.up();
 const selected = await page.evaluate(() => window.pointerInk.state);
 if(selected.selected_count!==1 || !selected.selection_transform_enabled) {
   throw new Error('gesture-created selection is not directly draggable: '+JSON.stringify(selected));
 }
 // Dragging outside the visible selection must start a new selection gesture,
 // not move the already selected ink as though the whole ink layer were a
 // transform handle.
 const beforeOutsideDrag=await page.evaluate(()=>window.pointerInk.state.content_bounds);
 await page.mouse.move(move.left+600,move.top+500);await page.mouse.down();
 await page.mouse.move(move.left+650,move.top+540,{steps:5});await page.mouse.up();
 const afterOutsideDrag=await page.evaluate(()=>window.pointerInk.state.content_bounds);
 if(Math.abs(afterOutsideDrag.x-beforeOutsideDrag.x)>1||Math.abs(afterOutsideDrag.y-beforeOutsideDrag.y)>1) {
   throw new Error('dragging outside the selection moved ink: '+JSON.stringify({beforeOutsideDrag,afterOutsideDrag}));
 }
 // Select the original region again before testing the intended direct drag.
 await page.mouse.move(move.left+245,move.top+190);await page.mouse.down();
 await page.mouse.move(move.left+270,move.top+210,{steps:5});await page.mouse.up();
 if((await page.evaluate(()=>window.pointerInk.state.selected_count))!==1) {
   throw new Error('selection could not be recreated after an outside gesture');
 }
 await page.evaluate(async () => {
   const ink=window.pointerInk;
   window.pointerSource=await ink.captureSelectionSnapshot();
   window.geometryUpdates=0;
   ink.subscribeGeometry(()=>{window.geometryUpdates+=1;});
 });
 const visibleSelection=await page.locator('.selection-tool-selection-background').last().boundingBox();
 if(!visibleSelection) throw new Error('visible selection box is missing');
 const beforeEdgeDrag=await page.evaluate(()=>window.pointerInk.state.content_bounds);
 const edgeStart={
   // The native resize handle owns a 30px hit area centred on the edge.
   // Probe 10px inside it so the point is also unambiguously inside the selection.
   x:visibleSelection.x+visibleSelection.width-10,
   y:visibleSelection.y+visibleSelection.height*.5,
 };
 await page.mouse.move(edgeStart.x,edgeStart.y);await page.mouse.down();
 await page.mouse.move(edgeStart.x+30,edgeStart.y+20,{steps:5});await page.mouse.up();
 await page.evaluate(async ({before})=>{
   const ink=window.pointerInk;
   const after=ink.state.content_bounds;
   const close=(actual,expected)=>Math.abs(actual-expected)<=2;
   if(!close(after.x,before.x+30)||!close(after.y,before.y+20)) {
     throw new Error('selection edge did not translate ink: '+JSON.stringify({before,after}));
   }
   if(!close(after.width,before.width)||!close(after.height,before.height)) {
     throw new Error('hidden selection handle resized ink: '+JSON.stringify({before,after}));
   }
   if(!document.querySelector('.selection-tool-selection-background')) {
     throw new Error('selection overlay disappeared after edge drag');
   }
   await ink.undo();
 },{before:beforeEdgeDrag});
 const inkLayout=await page.evaluate(()=>({
   board:document.querySelector('#board').getBoundingClientRect().toJSON(),
   layer:document.querySelector('.oll-ink-layer').getBoundingClientRect().toJSON(),
   root:window.pointerInk.editor.getRootElement().getBoundingClientRect().toJSON(),
   render:window.pointerInk.editor.getRootElement().querySelector('.imageEditorRenderArea').getBoundingClientRect().toJSON(),
 }));
 const backgroundStart={
   x:visibleSelection.x+visibleSelection.width*.5,
   y:visibleSelection.y+visibleSelection.height*.7,
 };
 await page.mouse.move(backgroundStart.x,backgroundStart.y);await page.mouse.down();
 await page.mouse.move(backgroundStart.x+30,backgroundStart.y+20,{steps:5});await page.mouse.up();
 await page.evaluate(async ({before})=>{
   const ink=window.pointerInk;
   if(ink.state.selected_count!==1 || ink.state.content_bounds.x<before+20) {
     throw new Error('visible selection background did not move selected ink: '+JSON.stringify(ink.state));
   }
   if(!document.querySelector('.selection-tool-selection-background')) {
     throw new Error('selection overlay disappeared after dragging');
   }
   await ink.undo();
 },move);
 move.x=visibleSelection.x+visibleSelection.width*.78;
 move.y=visibleSelection.y+visibleSelection.height*.72;
 if(move.x>=move.left+245&&move.x<=move.left+270&&move.y>=move.top+190&&move.y<=move.top+210) {
   throw new Error('drag probe did not leave the original selection gesture');
 }
 await page.mouse.move(move.x,move.y);await page.mouse.down();
 const dragStartState=await page.evaluate(()=>window.pointerInk.state);
 await page.mouse.move(move.x+70,move.y+40,{steps:8});
 await page.waitForTimeout(32);
 const duringMove=await page.evaluate(()=>({
   updates:window.geometryUpdates,
   bounds:window.pointerInk.getSelectionSourceBounds(window.pointerSource),
   sourceExists:window.pointerInk.hasSelectionSource(window.pointerSource),
 }));
 if(duringMove.updates<1 || duringMove.bounds.x<move.before+60 || duringMove.sourceExists!==true) {
   throw new Error('source bounds did not update during pointer drag: '+JSON.stringify({duringMove,dragStartState,visibleSelection,inkLayout,move}));
 }
 await page.mouse.up();
 await page.evaluate(async ({before}) => {
   const ink=window.pointerInk;
   if(ink.state.content_bounds.x < before+60) throw new Error('direct pointer drag did not move selected ink');
   if(ink.getSelectionSourceBounds(window.pointerSource).x < before+60) throw new Error('moved source bounds were not retained');
   if(ink.hasSelectionSource(window.pointerSource)!==true) throw new Error('move falsely erased the selection source');
   await ink.undo();await ink.saveNow();
   if(Math.abs(ink.state.content_bounds.x-before)>1) throw new Error('pointer move undo');
   const undoneSource=ink.getSelectionSourceBounds(window.pointerSource);
   if(Math.abs(undoneSource.x-window.pointerSource.bounds.x)>1) {
     throw new Error('source bounds did not follow undo: '+JSON.stringify({expected:window.pointerSource.bounds,undoneSource,state:ink.state}));
   }
   await ink.destroy();
 }, move);
 result.passed.push('selection-only drag boundary','selection edge translates only','visible selection target','selection overlay lifecycle','live source bounds','source survives move','direct pointer drag and undo','playback merge');
 console.log(JSON.stringify(result));
} finally {await browser.close();server.close();await rm(temp,{recursive:true,force:true});}
