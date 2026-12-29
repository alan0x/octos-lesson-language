import { COMPONENT_KIND } from '../../core/src/components.js';
import { SANDBOX_WIDGET_KIND } from '../../core/src/sandbox-widget.js';
import { OLL_PLUGIN_NODE_KINDS, type SemanticBoardState } from '../../core/src/index.js';
import { COUNTERS_PICTURE_KIND } from '../../plugin-math/src/counters-common.js';
import { placeBeside, pushBelow, type PlannedStep } from './step-planner.js';
import type { Rect, MeasuredNodeSizes, RegionLayoutConstraint } from './layout.js';

/**
 * The plugin pictures as the board draws them: the first-party plugin node kinds, and the counters picture a
 * counters-and-groups component card is drawn as (decision 0035). That one is no kind a lesson writes (the lesson
 * writes a component call), so it is not in OLL_PLUGIN_NODE_KINDS, which hosts and generators read; the layout and
 * the camera treat it as the visual it is (Learn, 2026-12-08: as text, its controls and practice covered the cards
 * below it).
 */
export const PLUGIN_PICTURE_KINDS: readonly string[] = [...OLL_PLUGIN_NODE_KINDS, COUNTERS_PICTURE_KIND];

// Plugin visuals (the number line) are visuals: they open a teaching stage, and their controls and
// practice dock beside them. As text, a number line's panels were never placed and covered the cards
// below it (Learn, 2026-11-12).
const visualKinds = new Set<string>([SANDBOX_WIDGET_KIND, 'geometry', 'scene3d', 'plot', 'image', 'diagram', ...PLUGIN_PICTURE_KINDS]);
/** Whether a card is a picture the lesson teaches with. A component call counts before it is drawn as its picture. */
export const isTeachingVisualKind = (kind: string): boolean => visualKinds.has(kind) || kind === COMPONENT_KIND;
const gap = 28;
const bounds = (rects: Rect[]): Rect => {
  const x = Math.min(...rects.map(r => r.x)), y = Math.min(...rects.map(r => r.y));
  return { x, y, width: Math.max(...rects.map(r => r.x+r.width))-x, height: Math.max(...rects.map(r => r.y+r.height))-y };
};
const overlaps = (a: Rect,b: Rect) => a.x < b.x+b.width+12 && a.x+a.width+12>b.x && a.y<b.y+b.height+12 && a.y+a.height+12>b.y;

/** Presentation-only layout. Section ownership comes from creation events, never prose or ID parsing. */
function layoutLegacyTeachingRegion(state: SemanticBoardState, ids: string[], sizes: MeasuredNodeSizes,
  region: RegionLayoutConstraint, external: Rect[]) {
  const nodes: Record<string, Rect> = {}, attachments: Record<string, Rect> = {};
  const width = Math.max(280, region.reservedWidth ?? 1300);
  const idSet = new Set(ids);
  const parent = new Map(ids.map(id => [id,id]));
  const root = (id: string): string => { const p=parent.get(id)!; return p===id?id:root(p); };
  const join = (a:string,b:string) => { if(idSet.has(a)&&idSet.has(b))parent.set(root(b),root(a)); };
  // Only explicit visual relationships create comparison units. Ordinary 'below'
  // chains are creation order, not evidence that an entire course is one unit.
  for(const id of ids) {
    const node=state.nodes[id]!, anchor=node.placement?.anchor;
    if(anchor && visualKinds.has(node.kind) && visualKinds.has(state.nodes[anchor]?.kind)) join(anchor,id);
  }
  const members = (id:string,seen=new Set<string>()):string[] => {
    if(idSet.has(id))return [id];
    if(seen.has(id))return []; seen.add(id);
    return (state.groups[id]?.members??[]).flatMap((m:string)=>members(m,seen));
  };
  for(const group of Object.values(state.groups)) {const list=members(group.id); for(const id of list.slice(1))join(list[0]!,id);}
  for(const connection of Object.values(state.connections)) {
    const endpoint=(v:any)=>typeof v==='string'?v:v?.node_id;
    const a=endpoint(connection.from),b=endpoint(connection.to);
    if(visualKinds.has(state.nodes[a]?.kind)&&visualKinds.has(state.nodes[b]?.kind))join(a,b);
  }
  // Shared controls are displayed once below all of their actual visual owners.
  for(const attachment of region.attachments??[]) {
    if(attachment.kind==='task')continue;
    const list=(attachment.anchorNodeIds??[attachment.anchorNodeId]).filter(id=>idSet.has(id));
    for(const id of list.slice(1))join(list[0]!,id);
  }
  const units: string[][]=[];const byRoot=new Map<string,string[]>();
  for(const id of ids){const r=root(id);let unit=byRoot.get(r);if(!unit){unit=[];byRoot.set(r,unit);units.push(unit);}unit.push(id);}
  const sections=region.nodeSections??{};
  const sectionOrder=[...new Set(ids.map(id=>sections[id]??'legacy'))];
  units.sort((a,b)=>sectionOrder.indexOf(sections[a[0]!]??'legacy')-sectionOrder.indexOf(sections[b[0]!]??'legacy') || ids.indexOf(a[0]!)-ids.indexOf(b[0]!));
  let bottom=region.y, rowX=0,rowY=0,rowHeight=0,section='';
  const placed:Rect[]=[...external,...region.obstacles??[]];
  const finishRow=()=>{if(rowHeight){bottom=Math.max(bottom,rowY+rowHeight+gap);rowHeight=0;rowX=0;}};
  const avoid=(rect:Rect):Rect=>{
    let result={...rect};
    // Each move clears at least one obstacle's bottom; no arbitrary retry cap.
    for(let i=0;i<=placed.length;i++) {const hits=placed.filter(r=>overlaps(result,r));if(!hits.length)return result;result.y=Math.max(...hits.map(r=>r.y+r.height))+gap;}
    return result;
  };
  const doneAttachments=new Set<string>();
  for(const unit of units){
    const nextSection=sections[unit[0]!]??'legacy';if(nextSection!==section){finishRow();if(section)bottom+=gap;section=nextSection;}
    const visual=unit.some(id=>visualKinds.has(state.nodes[id]!.kind));
    if(visual||unit.length>1)finishRow();
    const local:Record<string,Rect>={};let x=0,y=0,h=0;
    for(const id of unit){const size=sizes[id]!;
      const w=state.nodes[id]!.kind===SANDBOX_WIDGET_KIND ? size.width : Math.min(size.width,width);
      if(x&&x+w>width){y+=h+gap;x=0;h=0;}
      local[id]={x,y,width:w,height:size.height};x+=w+gap;h=Math.max(h,size.height);
    }
    let box=bounds(Object.values(local));
    const ownAttachments=(region.attachments??[]).filter(a=>a.kind!=='task'&&!doneAttachments.has(a.id)
      && (a.anchorNodeIds??[a.anchorNodeId]).some(id=>unit.includes(id)));
    const localAttachments:Record<string,Rect>={};
    for(const a of ownAttachments){const w=Math.min(width,a.width);box.width=Math.max(box.width,w);
      localAttachments[a.id]={x:Math.max(0,(box.width-w)/2),y:box.height+(a.gap??24),width:w,height:a.height};
      box.height=localAttachments[a.id]!.y+a.height;doneAttachments.add(a.id);}
    if(!visual&&unit.length===1){
      if(rowX&&rowX+box.width>width)finishRow();
      if(!rowHeight)rowY=bottom;
    }
    const start=avoid({x:region.x+(!visual&&unit.length===1?rowX:0),y:!visual&&unit.length===1?rowY:bottom,width:box.width,height:box.height});
    for(const [id,r] of Object.entries(local))nodes[id]={...r,x:r.x+start.x,y:r.y+start.y};
    for(const [id,r] of Object.entries(localAttachments))attachments[id]={...r,x:r.x+start.x,y:r.y+start.y};
    placed.push(start);
    if(visual||unit.length>1)bottom=start.y+start.height+gap;
    else {rowX+=box.width+gap;rowHeight=Math.max(rowHeight,start.y-rowY+start.height);}
  }
  finishRow();
  // Practice is a separate block, so opening it cannot move the controls or diagrams.
  for(const a of region.attachments??[]){if(doneAttachments.has(a.id)||!ids.some(id=>(a.anchorNodeIds??[a.anchorNodeId]).includes(id)))continue;
    const r=avoid({x:region.x,y:bottom,width:Math.min(width,a.width),height:a.height});attachments[a.id]=r;placed.push(r);bottom=r.y+r.height+gap;
  }
  return {nodes,attachments,teachingStages: undefined};
}

type AttachmentSpec = NonNullable<RegionLayoutConstraint['attachments']>[number];

interface Item { id: string; section: string; kind: string; visual: boolean; w: number; h: number }
interface Stage { open: string; sections: string[] }
interface Cluster { visualIds: string[]; controls?: AttachmentSpec; tasks?: AttachmentSpec }
interface Slot { x: number; w: number; y: number }
interface SideColumn { x: number; width: number; frozenWidth: number; nextY: number; ids: string[]; spans: string[] }
interface StageBox { top: number; bottom: number; slots: Record<string, Slot> | null; slotOf: Record<string, Slot> }

/** Gap between a visual and the variable controls docked under it. */
const DOCK_GAP = 8;
const CARD_GAP = 16, WORKBENCH_GAP = 28, SUBCOLUMN_GAP = 20, STEP_GAP = 40, STAGE_GAP = 72, BAND_GAP = 36, CONTROL_GAP = 24;
/** The widest proof row must still fit beside its widget at the camera's reading floor. */
export const STAGE_WIDGET_MIN_SCALE = .72;
const MIN_COLUMN_HEIGHT = 260, MIN_WIDE_COLUMN = 300, SAFE_MARGIN = 80, READING_SCALE = 0.9;
/** A short step (at most this many cards) may continue under the previous step's column. */
const STACK_STEP_MAX_CARDS = 2;
/** How much a stacked step may widen the column it joins. */
const STACK_WIDTH_RATIO = 1.7;
const DEFAULT_HEIGHT: Record<string, number> = { math: 90, note: 150, text: 120 };
const DEFAULT_WIDTH: Record<string, number> = { math: 320, note: 330, text: 320 };
const DEFAULT_VISUAL_WIDTH = 460;

/**
 * Stage Rows × Step Columns teaching layout (阶段行 × 步骤列).
 *
 * - A stage is a step that introduces a visual (present or planned) plus the
 *   following steps that add none. Each stage is one row; rows stack downwards.
 * - Inside a row everything reads left to right in narration order: text written
 *   before the stage's first visual, the operation column (controls + practice)
 *   for a single-visual stage, the visual(s), then one column group per step.
 * - Columns fill top-down up to the window's readable height; a new step opens a
 *   new column; a step that would pass the readable width starts the next band.
 * - Planned step contents (plannedSteps) split a step into balanced columns when
 *   it starts, using sizes of cards created earlier; nothing is revisited later.
 * - Optional explicit relations place a card under the visual it explains, or
 *   beside/below the card it explains. Without relations those rules are inert.
 * - Placement is append-only: a card's position depends only on content created
 *   before it, so arriving cards and opening practice never move existing cards.
 */
function computeTeachingRegion(state: SemanticBoardState, ids: string[], sizes: MeasuredNodeSizes,
  region: RegionLayoutConstraint, external: Rect[]) {
  const composition = region.composition!;
  const insets = composition.insets ?? {};
  const safeWidth = composition.width - (insets.left ?? 0) - (insets.right ?? 0) - SAFE_MARGIN;
  const safeHeight = composition.height - (insets.top ?? 0) - (insets.bottom ?? 0) - SAFE_MARGIN;
  const readingScale = Number.isFinite(composition.readingScale) && composition.readingScale! > 0
    ? Math.min(1.5, Math.max(.3, composition.readingScale!)) : READING_SCALE;
  const readingWidth = Math.max(320, safeWidth / readingScale);
  const columnHeight = Math.max(MIN_COLUMN_HEIGHT, safeHeight / readingScale);
  const relations = region.relations ?? {};
  const targetsOf = (id: string) => relations[id] ?? [];

  const creationOrder = new Map(Object.keys(region.nodeSections ?? {}).map((id, index) => [id, index]));
  // A card that replaced another (visibleBoard) takes that card's turn and section.
  const turnOf = (id: string) => { const place = state.nodes[id]?.in_place_of; return typeof place === 'string' ? place : id; };
  const items: Item[] = [...ids]
    .sort((a, b) => (creationOrder.get(turnOf(a)) ?? 1e9) - (creationOrder.get(turnOf(b)) ?? 1e9))
    .map(id => {
      const kind = String(state.nodes[id]!.kind ?? 'text');
      return { id, section: region.nodeSections?.[turnOf(id)] ?? region.nodeSections?.[id] ?? 'legacy', kind, visual: visualKinds.has(kind),
        w: sizes[id]!.width, h: sizes[id]!.height };
    });
  const byId = new Map(items.map(item => [item.id, item]));
  const planned = region.plannedSteps ?? {};
  const sections = [...new Set(items.map(item => item.section))];
  if (region.plannedSteps) {
    const order = new Map(Object.keys(region.plannedSteps).map((section, index) => [section, index]));
    sections.sort((a, b) => (order.get(a) ?? 1e9) - (order.get(b) ?? 1e9));
  }
  const plannedVisuals = (section: string) => Math.max(planned[section]?.visual ?? 0,
    items.filter(item => item.section === section && item.visual).length);

  // Comparison sets: explicit groups/connections, or a comparison/supporting
  // visual placed right_of another visual of the same step.
  const pairs: string[][] = [];
  const members = (id: string, seen = new Set<string>()): string[] => {
    if (byId.has(id)) return [id];
    if (seen.has(id)) return [];
    seen.add(id);
    return (state.groups[id]?.members ?? []).flatMap((member: string) => members(member, seen));
  };
  for (const group of Object.values(state.groups)) {
    const visuals = members(group.id).filter(id => byId.get(id)?.visual);
    if (visuals.length > 1) pairs.push(visuals);
  }
  const endpoint = (value: any) => typeof value === 'string' ? value : value?.node_id;
  for (const connection of Object.values(state.connections)) {
    const a = byId.get(endpoint(connection.from)), b = byId.get(endpoint(connection.to));
    if (a?.visual && b?.visual) pairs.push([a.id, b.id]);
  }
  for (const item of items) {
    const node = state.nodes[item.id]!;
    const anchor = byId.get(node.placement?.anchor ?? '');
    if (item.visual && node.placement?.relation === 'right_of' && anchor?.visual && anchor.section === item.section
      && ['comparison_visual', 'supporting_visual'].includes(String(node.role ?? ''))) pairs.push([anchor.id, item.id]);
  }
  const paired = (a: string, b: string) => pairs.some(pair => pair.includes(a) && pair.includes(b));

  // A visual the lesson declares as a comparison/supporting view right_of a
  // visual from an earlier step joins that visual's row instead of opening a
  // new stage, so the compared figures stay side by side. A supporting view may
  // also be declared right_of a card (a formula) in the current row, so what
  // it shows sits beside what it supports.
  const anchorItems = (id: string, supporting: boolean): Item[] => {
    const direct = byId.get(id);
    if (direct) return direct.visual || supporting ? [direct] : [];
    return members(id).map(member => byId.get(member)!).filter(item => item?.visual);
  };
  const stageOf = new Map<string, Stage>();
  const joinsEarlierRow = (item: Item, stage: Stage) => {
    const node = state.nodes[item.id]!;
    if (!item.visual || node.placement?.relation !== 'right_of'
      || !['comparison_visual', 'supporting_visual'].includes(String(node.role ?? ''))) return false;
    const anchors = anchorItems(node.placement?.anchor ?? '', node.role === 'supporting_visual');
    return anchors.length > 0 && anchors.every(anchor => anchor.section !== item.section && stageOf.get(anchor.id) === stage);
  };
  const joiners = new Set<string>();
  const stages: Stage[] = [];
  for (const section of sections) {
    const current = stages[stages.length - 1];
    const sectionItems = items.filter(item => item.section === section);
    const sectionVisuals = sectionItems.filter(item => item.visual);
    // A widget can itself be the late visual. Once explanations have
    // started, append it and subsequent visuals after the existing work.
    let sawVisual = false, sawWidget = false, explaining = false;
    for (const item of sectionItems) {
      if (!item.visual) {
        if (sawVisual) explaining = true;
        continue;
      }
      sawVisual = true;
      sawWidget ||= item.kind === SANDBOX_WIDGET_KIND;
      if (sawWidget && explaining) joiners.add(item.id);
    }
    const joining = current !== undefined && sectionVisuals.length > 0
      && sectionVisuals.every(item => joinsEarlierRow(item, current));
    if (joining) sectionVisuals.forEach(item => joiners.add(item.id));
    let stage = current;
    if (!current || (plannedVisuals(section) > 0 && !joining)) {
      // A planned visual reserves its lead-in. An unplanned visual starts
      // the new row at its own turn, leaving earlier cards in the previous row.
      const firstVisual = sectionItems.findIndex(item => item.visual);
      if (current && !planned[section]?.visual && firstVisual > 0) {
        current.sections.push(section);
        for (const item of sectionItems.splice(0, firstVisual)) stageOf.set(item.id, current);
      }
      stage = { open: section, sections: [] };
      stages.push(stage);
    }
    stage.sections.push(section);
    for (const item of sectionItems) stageOf.set(item.id, stage);
  }
  // An attachment has one display owner. Its dependency set may span rows,
  // but must never reserve space in every row that uses the same variable.
  const clusters: Array<Cluster & { stage: Stage }> = [];
  for (const attachment of region.attachments ?? []) {
    if (attachment.kind === 'reflection') continue;
    const targets = attachment.anchorNodeIds?.length ? attachment.anchorNodeIds : [attachment.anchorNodeId];
    const owner = attachment.ownerNodeId ?? (attachment.kind === 'task'
      ? attachment.anchorNodeId : targets.find(id => byId.get(id)?.visual));
    const stage = owner ? stageOf.get(owner) : undefined;
    // A declared owner that has not arrived yet must not fall back to an unrelated row.
    if (!stage) continue;
    const visualIds = targets.filter(id => byId.get(id)?.visual && stageOf.get(id) === stage);
    if (!visualIds.length) continue;
    const kind = attachment.kind === 'task' ? 'tasks' : 'controls';
    let cluster = clusters.find(c => c.stage === stage && !c[kind] && c.visualIds.some(id => visualIds.includes(id)));
    if (!cluster) { cluster = { stage, visualIds: [] }; clusters.push(cluster); }
    cluster.visualIds = [...new Set([...cluster.visualIds, ...visualIds])];
    cluster[kind] = attachment;
  }
  const nodes: Record<string, Rect> = {}, attachments: Record<string, Rect> = {};
  const slotted = new Set<string>();
  // Ordinary comparisons lead their Step, even if a formula was written
  // first. From the first widget onward, keep each arrival in order.
  const explanationGroups = (sections: string[], own: Item[], leadIn: Item[]) => {
    const groups: { section: string; joining: Item[]; cards: Item[] }[] = [];
    let sawWidget = false;
    for (const section of sections) {
      for (const item of own) {
        if (item.section !== section || leadIn.includes(item) || slotted.has(item.id)) continue;
        sawWidget ||= item.kind === SANDBOX_WIDGET_KIND;
        if (item.visual && !joiners.has(item.id)) continue;
        let group = groups.at(-1);
        if (!group || group.section !== section || (sawWidget && item.visual && group.cards.length)) {
          group = { section, joining: [], cards: [] };
          groups.push(group);
        }
        if (item.visual) group.joining.push(item);
        else group.cards.push(item);
      }
    }
    return groups;
  };
  const place = (id: string, x: number, y: number, width: number, height: number) => { nodes[id] = { x, y, width, height }; };
  const placeAttachment = (spec: AttachmentSpec, x: number, y: number) => {
    attachments[spec.id] = { x, y, width: spec.width, height: spec.height };
  };
  const allBottom = () => Math.max(0, ...[...Object.values(nodes), ...Object.values(attachments)].map(r => r.y + r.height));
  // Size estimates come only from cards created before a step starts, so a
  // step's plan never changes while its own cards arrive.
  const estimate = (kind: string, dimension: 'w' | 'h', before: number) => {
    const seen = items.slice(0, before).filter(item => !item.visual && item.kind === kind);
    if (seen.length) return seen.reduce((sum, item) => sum + item[dimension], 0) / seen.length;
    return (dimension === 'h' ? DEFAULT_HEIGHT : DEFAULT_WIDTH)[kind] ?? (dimension === 'h' ? 120 : 320);
  };

  const nextFreeY = (rect: Rect) => {
    const placed = [...Object.values(nodes), ...Object.values(attachments)];
    for (;;) {
      const hits = placed.filter(r => overlaps(rect, r));
      if (!hits.length) return rect.y;
      rect.y = Math.max(...hits.map(r => r.y + r.height)) + CARD_GAP;
    }
  };

  const placeInSlot = (slot: Slot, item: Item, box: StageBox, rowStarted = false) => {
    if (item.w > slot.w + 1) return false;
    // Controls and practice can be placed after the slot was opened.
    const y = nextFreeY({ x: slot.x, y: slot.y, width: slot.w, height: item.h });
    if (y + item.h > box.top + columnHeight || (rowStarted && y + item.h > box.bottom)) return false;
    place(item.id, slot.x, y, slot.w, item.h);
    slot.y = y + item.h + CARD_GAP;
    box.bottom = Math.max(box.bottom, slot.y - CARD_GAP);
    box.slotOf[item.id] = slot;
    slotted.add(item.id);
    return true;
  };

  const placeRemainingAttachments = (stage: Stage) => {
    for (const cluster of clusters.filter(c => c.stage === stage)) {
      const bound = cluster.visualIds.map(id => nodes[id]).filter((r): r is Rect => Boolean(r));
      if (!bound.length) continue;
      for (const spec of [cluster.controls, cluster.tasks]) {
        if (!spec || attachments[spec.id]) continue;
        const x = bound[0]!.x;
        const y = Math.max(...bound.map(r => r.y + r.height)) + CONTROL_GAP;
        // Include cards/attachments in this column, not the height of another row.
        placeAttachment(spec, x, nextFreeY({ x, y, width: spec.width, height: spec.height }));
      }
    }
  };

  const wideStage = (stage: Stage, top: number): StageBox => {
    const own = items.filter(item => stageOf.get(item.id) === stage && !slotted.has(item.id));
    const opening = own.filter(item => item.section === stage.open);
    const firstVisual = opening.findIndex(item => item.visual);
    const leadIn = firstVisual === -1
      ? (plannedVisuals(stage.open) > 0 ? opening : [])
      : opening.slice(0, firstVisual).filter(item => !item.visual);
    const visuals = opening.filter(item => item.visual && !joiners.has(item.id));
    const groups = explanationGroups(stage.sections, own, leadIn);
    const widgetStage = visuals.some(item => item.kind === SANDBOX_WIDGET_KIND);
    const box: StageBox = { top, bottom: top, slots: null, slotOf: {} };

    let x = 0, colTop = top, colWidth = 0, colY = top, colCount = 0;
    let colIds: string[] = [];
    // Right edge of the current band and whether the open column was
    // reopened below earlier content (it then must not widen).
    let rowRight = 0, reopened = false;
    let side: SideColumn | null = null;
    let plan: { counts: number[]; index: number; placed: number[] } | null = null;
    const columns: Array<{ x: number; width: number; ids: string[]; side: SideColumn | null }> = [];
    const columnRight = () => Math.max(x + colWidth, side ? side.x + side.width : 0);
    const closeColumn = () => {
      if (colCount) columns.push({ x, width: side ? side.frozenWidth : colWidth, ids: [...colIds], side: side && { ...side } });
      rowRight = Math.max(rowRight, columnRight());
    };
    const openColumn = (gap: number) => {
      if (colCount) { closeColumn(); x = rowRight + gap; }
      colWidth = 0; colY = colTop; colCount = 0; colIds = []; side = null; reopened = false;
    };
    const wrapToBand = () => {
      closeColumn();
      box.slots = null; // the band occupies the space under the workbench
      colTop = Math.max(box.bottom, allBottom()) + BAND_GAP;
      x = 0; colWidth = 0; colY = colTop; colCount = 0; colIds = []; side = null; rowRight = 0; reopened = false;
    };
    const occupied = (probe: Rect) => Object.values(nodes).some(r => overlaps(probe, r))
      || Object.values(attachments).some(r => overlaps(probe, r));
    // A card that does not fit to the right of the row continues under an
    // earlier column of the same band when that column is wide enough and
    // has room, instead of opening a new band below everything.
    const reopenColumnFor = (item: Item): boolean => {
      for (const [index, column] of columns.entries()) {
        if (column.side || item.w > column.width + 1) continue;
        const rects = column.ids.map(id => nodes[id]!);
        if (Math.min(...rects.map(r => r.y)) < colTop - 1) continue;
        const bottom = Math.max(...rects.map(r => r.y + r.height));
        const lastSection = byId.get(column.ids[column.ids.length - 1]!)?.section;
        const gapBefore = lastSection === item.section ? CARD_GAP : STEP_GAP;
        const probe = { x: column.x, y: bottom + gapBefore, width: column.width, height: item.h };
        if (probe.y + probe.height > colTop + columnHeight) continue;
        if (occupied(probe)) continue;
        closeColumn();
        columns.splice(index, 1);
        x = column.x; colWidth = column.width; colY = bottom + gapBefore - CARD_GAP;
        colCount = column.ids.length; colIds = [...column.ids]; side = null; reopened = true;
        return true;
      }
      return false;
    };
    const addPrimary = (item: Item) => {
      const overflow = colCount > 0 && colY + CARD_GAP + item.h > colTop + columnHeight;
      const planBreak = plan !== null && colCount > 0 && plan.placed[plan.index]! >= plan.counts[plan.index]!
        && plan.index < plan.counts.length - 1;
      // After an explained pair, a wider card spans below the pair when it fits
      // the pair's total width; only a card wider than that opens a new column.
      const tooWide = side !== null && item.w > side.x + side.width - x;
      const exceedsColumn = widgetStage && colCount > 0 && (x + item.w > readingWidth || (reopened && item.w > colWidth));
      const blocked = reopened && occupied({ x, y: colY + CARD_GAP, width: Math.max(colWidth, item.w), height: item.h });
      if (overflow || planBreak || tooWide || exceedsColumn || blocked) {
        openColumn(SUBCOLUMN_GAP);
        if (plan && (planBreak || overflow)) plan.index = Math.min(plan.index + 1, plan.counts.length - 1);
      }
      if (!colCount && x > 0 && x + item.w > readingWidth && !reopenColumnFor(item)) wrapToBand();
      const y = colCount ? colY + CARD_GAP : colY;
      place(item.id, x, y, item.w, item.h);
      colIds.push(item.id);
      if (side && item.w > side.frozenWidth) side.spans.push(item.id);
      colY = y + item.h; colCount += 1;
      if (!side && !reopened) colWidth = Math.max(colWidth, item.w);
      if (plan) plan.placed[plan.index]! += 1;
      box.bottom = Math.max(box.bottom, colY);
    };
    // A card that explains the card just placed in this column sits to its right.
    const tryBeside = (item: Item) => {
      const targets = targetsOf(item.id);
      if (targets.length !== 1 || !colCount || colIds[colIds.length - 1] !== targets[0]) return false;
      if (side?.spans.includes(targets[0]!)) return false;
      const target = nodes[targets[0]!]!;
      const next = side ?? { x: x + colWidth + CARD_GAP, width: 0, frozenWidth: colWidth, nextY: target.y, ids: [], spans: [] };
      if (next.x + item.w > readingWidth + 1) return false;
      // Reopening a column only cleared the primary card. Its right edge
      // may already border a visual or an attachment from the same row.
      const y = Math.max(target.y, next.nextY);
      if (occupied({ x: next.x, y, width: Math.max(next.width, item.w), height: item.h })) return false;
      side = next;
      side.nextY = y + item.h + CARD_GAP;
      place(item.id, side.x, y, item.w, item.h);
      side.ids.push(item.id); side.width = Math.max(side.width, item.w);
      colY = Math.max(colY, y + item.h);
      box.bottom = Math.max(box.bottom, colY);
      return true;
    };

    // 1. Lead-in text, left of the stage's first visual.
    if (leadIn.length) { for (const item of leadIn) addPrimary(item); openColumn(WORKBENCH_GAP); }

    // 2. Workbench: operation column (single-visual stages), visuals, controls.
    let referenceHeight = columnHeight;
    let referenceBottom = top;
    if (visuals.length || plannedVisuals(stage.open) > 0) {
      // A late joiner cannot enlarge the opening workbench. Keep any space
      // already reserved by an ordinary visual's original Step plan.
      const planCount = widgetStage ? visuals.length : Math.max(visuals.length, planned[stage.open]?.visual ?? 0);
      const cluster = clusters.find(c => c.stage === stage && c.controls && c.visualIds.some(id => visuals.some(v => v.id === id)));
      const besideShape = planCount <= 1;
      // Practice takes space only once it is open; no space is reserved for it,
      // so opening practice may move later content once.
      const openTask = cluster?.tasks;
      let x0 = x;
      // A single visual's controls dock directly under it at its width (see
      // below), so they cost no row width. Practice keeps its place left of
      // the visual; it opens after the lesson and may move the row once.
      if (cluster?.controls && besideShape && openTask) {
        placeAttachment(openTask, x0, top);
        box.bottom = Math.max(box.bottom, top + openTask.height);
        x0 += openTask.width + WORKBENCH_GAP;
      }
      // Visuals: comparison sets share a top line; planned visuals that have
      // not arrived yet keep their slot so later text never has to move.
      let vx = x0, vy = top, lineHeight = 0, right = x0;
      visuals.forEach((visual, index) => {
        const prior = visuals[index - 1];
        // A comparison set stays on one line whenever it fits the reading width
        // by itself; a lead-in column may push the row past that width instead.
        const together = prior && (paired(prior.id, visual.id) || planCount > 1) && vx - x0 + visual.w <= readingWidth;
        if (index > 0 && !together) { vy += lineHeight + CARD_GAP; vx = x0; lineHeight = 0; }
        place(visual.id, vx, vy, visual.w, visual.h);
        right = Math.max(right, vx + visual.w); vx += visual.w + CARD_GAP; lineHeight = Math.max(lineHeight, visual.h);
      });
      const missing = Math.max(0, planCount - visuals.length);
      if (missing) {
        const width = visuals.at(-1)?.w ?? DEFAULT_VISUAL_WIDTH;
        right = Math.max(right, x0 + (visuals.length + missing) * (width + CARD_GAP) - CARD_GAP);
      }
      let visualBottom = visuals.length ? vy + lineHeight : top + 360;
      referenceBottom = Math.max(referenceBottom, visualBottom);
      box.bottom = Math.max(box.bottom, visualBottom);
      if (cluster?.controls && besideShape) {
        const anchor = cluster.visualIds.map(id => nodes[id]).find((r): r is Rect => Boolean(r))
          ?? (visuals[0] ? nodes[visuals[0].id] : undefined);
        const dockX = anchor?.x ?? x0;
        const dockY = (anchor ? anchor.y + anchor.height : visualBottom) + DOCK_GAP;
        attachments[cluster.controls.id] = { x: dockX, y: dockY, width: anchor?.width ?? cluster.controls.width, height: cluster.controls.height };
        visualBottom = Math.max(visualBottom, dockY + cluster.controls.height);
        referenceBottom = Math.max(referenceBottom, visualBottom);
        box.bottom = Math.max(box.bottom, visualBottom);
      }
      if (cluster?.controls && !besideShape) {
        const bound = cluster.visualIds.map(id => nodes[id]).filter((r): r is Rect => Boolean(r));
        const left = bound.length ? Math.min(...bound.map(r => r.x)) : x0;
        const spanRight = bound.length ? Math.max(...bound.map(r => r.x + r.width)) : right;
        // Controls shared by several visuals dock under the first of them at
        // its width, like a single visual's controls, unless another visual
        // sits under it (a wrapped comparison); then they go below all of them.
        const primary = bound[0];
        const docked = primary && {
          x: primary.x, y: primary.y + primary.height + DOCK_GAP, width: primary.width, height: cluster.controls.height,
        };
        const collides = docked && visuals.some(v => nodes[v.id] !== primary && overlaps(docked, nodes[v.id]!));
        const controls = docked && !collides ? docked : {
          x: left, y: Math.max(visualBottom, ...bound.map(r => r.y + r.height)) + CONTROL_GAP,
          width: cluster.controls.width, height: cluster.controls.height,
        };
        attachments[cluster.controls.id] = controls;
        let bottom = controls.y + controls.height;
        referenceBottom = Math.max(referenceBottom, bottom);
        if (openTask) {
          const besideControls = spanRight - controls.x >= controls.width + CARD_GAP + openTask.width;
          const tx = besideControls ? controls.x + controls.width + CARD_GAP : controls.x;
          // Beside the controls, practice still starts below any visual above it.
          const above = [...bound, ...visuals.map(v => nodes[v.id]!)].filter(r => r.x < tx + openTask.width && r.x + r.width > tx);
          const ty = besideControls
            ? Math.max(controls.y, ...above.map(r => r.y + r.height + DOCK_GAP))
            : controls.y + controls.height + CARD_GAP;
          placeAttachment(openTask, tx, ty);
          bottom = Math.max(bottom, ty + openTask.height);
        }
        visualBottom = Math.max(visualBottom, bottom);
        box.bottom = Math.max(box.bottom, bottom);
      }
      // Task-only clusters (no controls) sit directly under their visuals.
      for (const c of clusters) {
        if (c.stage !== stage || c.controls || !c.tasks || attachments[c.tasks.id]) continue;
        const bound = c.visualIds.map(id => nodes[id]).filter((r): r is Rect => Boolean(r));
        if (!bound.length) continue;
        const x = Math.min(...bound.map(r => r.x));
        const y = nextFreeY({ x, y: Math.max(...bound.map(r => r.y + r.height)) + CONTROL_GAP,
          width: c.tasks.width, height: c.tasks.height });
        placeAttachment(c.tasks, x, y);
        visualBottom = Math.max(visualBottom, y + c.tasks.height);
        box.bottom = Math.max(box.bottom, visualBottom);
      }
      // The row height that guides column splitting ignores open practice, so
      // opening practice shifts later content but never re-splits a step.
      referenceHeight = referenceBottom - top;
      // Slots are available to future explanations, including lead-ins from
      // the next stage. Their use never selects a different packing mode.
      if (visuals.length) {
        box.slots = {};
        for (const visual of visuals.filter(v => nodes[v.id]!.y === top)) {
          const r = nodes[visual.id]!;
          const dockBottom = Math.max(r.y + r.height, ...Object.values(attachments)
            .filter(a => a.x < r.x + r.width && a.x + a.width > r.x)
            .map(a => a.y + a.height));
          box.slots[visual.id] = { x: r.x, w: r.width, y: (besideShape ? dockBottom : visualBottom) + CARD_GAP };
        }
      }
      x = right + WORKBENCH_GAP;
      rowRight = Math.max(rowRight, right);
    }
    // For an unadorned widget, use the width beside it before stacking more
    // derivation cards below it. Start each Step on a fresh line. Once clear
    // of the widget a line can use the full width. Only the current line grows.
    if (visuals[0]?.kind === SANDBOX_WIDGET_KIND && visuals.length === 1
      && readingScale > STAGE_WIDGET_MIN_SCALE && !leadIn.length
      && !clusters.some(cluster => cluster.stage === stage && cluster.visualIds.includes(visuals[0]!.id))) {
      const width = safeWidth / STAGE_WIDGET_MIN_SCALE;
      const lineGap = 12;
      let beside = x, below = box.bottom + lineGap;
      let bandTop = top, y = top, bottom = top;
      let last: { id: string; right: number; nextY: number } | undefined;
      for (const { joining, cards } of groups) {
        // A later comparison starts beside the work already written, or in a
        // new band below it. Its arrival never repacks earlier proof lines.
        for (const visual of joining) {
          last = undefined;
          x = rowRight + WORKBENCH_GAP;
          if (x + visual.w > width) {
            x = 0;
            bandTop = box.bottom + BAND_GAP;
            box.slots = null;
          }
          place(visual.id, x, bandTop, visual.w, visual.h);
          rowRight = x + visual.w;
          beside = rowRight + WORKBENCH_GAP;
          box.bottom = Math.max(box.bottom, bandTop + visual.h);
          below = box.bottom + lineGap;
          bottom = bandTop;
        }
        let startLine = true;
        for (const item of cards) {
          const targets = targetsOf(item.id);
          const target = targets.length === 1 ? targets[0] : undefined;
          const slot = target && box.slots && (box.slots[target] ?? box.slotOf[target]);
          if (slot && placeInSlot(slot, item, box)) {
            below = Math.max(below, slot.y);
            continue;
          }
          // Stack explanations beside the latest card while that edge is
          // free. A wider note falls back to the normal line wrap.
          if (last && target === last.id && last.right + item.w <= width) {
            place(item.id, last.right, last.nextY, item.w, item.h);
            bottom = Math.max(bottom, last.nextY + item.h);
            last.nextY += item.h + CARD_GAP;
            x = Math.max(x, last.right + item.w + CARD_GAP);
            rowRight = Math.max(rowRight, x - CARD_GAP);
            box.bottom = Math.max(box.bottom, bottom);
            continue;
          }
          if (startLine || x + item.w > width) {
            y = bottom === bandTop ? bandTop : bottom + lineGap;
            x = y >= below ? 0 : beside;
            if (x + item.w > width) { x = 0; y = Math.max(y, below); }
            if (x === 0) box.slots = null;
          }
          startLine = false;
          place(item.id, x, y, item.w, item.h);
          rowRight = Math.max(rowRight, x + item.w);
          x += item.w + CARD_GAP;
          last = { id: item.id, right: x, nextY: y };
          bottom = Math.max(bottom, y + item.h);
          box.bottom = Math.max(box.bottom, bottom);
        }
      }
      placeRemainingAttachments(stage);
      box.bottom = Math.max(box.bottom, allBottom());
      return box;
    }
    const target = Math.min(columnHeight, Math.max(MIN_COLUMN_HEIGHT, referenceHeight));

    // 3. Explanation: one column group per step.
    colTop = top; colWidth = 0; colY = top; colCount = 0; colIds = []; side = null;
    let first = true;
    for (const { section, joining, cards } of groups) {
      // Joining visuals open this step's group on the row's top line.
      if (joining.length) {
        if (!first) openColumn(STEP_GAP);
        first = false;
        for (const visual of joining) {
          if (x > 0 && x + visual.w > readingWidth) wrapToBand();
          place(visual.id, x, colTop, visual.w, visual.h);
          rowRight = Math.max(rowRight, x + visual.w);
          x += visual.w + CARD_GAP;
          box.bottom = Math.max(box.bottom, colTop + visual.h);
        }
        x += WORKBENCH_GAP - CARD_GAP;
      }
      const flow: Item[] = [];
      for (const item of cards) {
        const targets = targetsOf(item.id);
        const slot = targets.length === 1 ? box.slots?.[targets[0]!] ?? (box.slots ? box.slotOf[targets[0]!] : undefined) : undefined;
        if (slot && placeInSlot(slot, item, box)) continue;
        flow.push(item);
      }
      if (!flow.length) continue;
      plan = null;
      // Derivations share the available height beside a widget. Admit one card at
      // a time, so a future subcolumn cannot send the entire Step below the row.
      if (widgetStage) {
        if (!first && !joining.length && colCount) colY += STEP_GAP - CARD_GAP;
        first = false;
        for (const item of flow) if (!tryBeside(item)) addPrimary(item);
        continue;
      }
      const counts = planned[section];
      // A short step continues under the previous step's column when its
      // planned cards fit there, instead of opening a column at the row's end.
      const stepKinds = counts
        ? [...Array(counts.math ?? 0).fill('math'), ...Array(counts.text ?? 0).fill('note')]
          .slice(section === stage.open ? leadIn.length : 0)
        : flow.map(item => item.kind);
      const stepBefore = items.indexOf(flow[0]!);
      const stepHeight = counts
        ? stepKinds.reduce((sum, kind) => sum + estimate(kind, 'h', stepBefore), 0) + CARD_GAP * (stepKinds.length - 1)
        : flow.reduce((sum, item) => sum + item.h, 0) + CARD_GAP * (flow.length - 1);
      const stepWidth = counts
        ? Math.max(flow[0]!.w, ...stepKinds.map(kind => estimate(kind, 'w', stepBefore)))
        : Math.max(...flow.map(item => item.w));
      const stack = !first && !joining.length && colCount > 0 && side === null
        && stepKinds.length <= STACK_STEP_MAX_CARDS
        && stepWidth <= colWidth * (reopened ? 1 : STACK_WIDTH_RATIO)
        && x + stepWidth <= readingWidth
        && colY + STEP_GAP + stepHeight <= colTop + columnHeight;
      if (stack) colY += STEP_GAP - CARD_GAP;
      else if (!first && !joining.length) openColumn(STEP_GAP);
      first = false;
      if (counts && !stack) {
        const before = items.indexOf(flow[0]!);
        const leadCount = section === stage.open ? leadIn.length : 0;
        const kinds = [...Array(counts.math ?? 0).fill('math'), ...Array(counts.text ?? 0).fill('note')].slice(leadCount);
        if (kinds.length) {
          const heights = kinds.map(kind => estimate(kind, 'h', before));
          const widths = kinds.map(kind => estimate(kind, 'w', before));
          const total = heights.reduce((sum, h) => sum + h, 0) + CARD_GAP * (heights.length - 1);
          const k = Math.min(heights.length, Math.max(1, Math.ceil(total / target)));
          const split = balancedCounts(heights, k);
          let offset = 0;
          const estimatedWidth = split.reduce((sum, n) => {
            const width = Math.max(...widths.slice(offset, offset + n)); offset += n; return sum + width;
          }, 0) + SUBCOLUMN_GAP * (split.length - 1);
          if (x > 0 && x + estimatedWidth > readingWidth) {
            if (!reopenColumnFor(flow[0]!)) wrapToBand();
            else split.splice(0, split.length, flow.length);
          }
          plan = { counts: split, index: 0, placed: split.map(() => 0) };
        }
      }
      if (!plan && !stack && !colCount && x > 0 && x + flow[0]!.w > readingWidth && !reopenColumnFor(flow[0]!)) wrapToBand();
      for (const item of flow) if (!tryBeside(item)) addPrimary(item);
    }
    closeColumn();
    // Neat columns: text cards take their column's width; visuals keep theirs.
    if (!widgetStage) for (const column of columns) {
      const spanTo = column.side ? column.side.x + column.side.width - column.x : column.width;
      for (const id of column.ids) nodes[id]!.width = column.side?.spans.includes(id) ? spanTo : column.width;
      if (column.side) for (const id of column.side.ids) nodes[id]!.width = column.side.width;
    }
    placeRemainingAttachments(stage);
    box.bottom = Math.max(box.bottom, allBottom());
    return box;
  };

  // Narrow windows: one readable stream. Comparison visuals stay side by side
  // only when they fit; controls follow the first visual they control; text
  // cards take the stream width. Opening practice pushes the rest down once.
  const narrowStage = (stage: Stage, top: number): StageBox => {
    const own = items.filter(item => stageOf.get(item.id) === stage && !slotted.has(item.id));
    // The stream width applies to text only. Visuals and continuation blocks
    // keep their intrinsic dimensions and the camera fits the whole card.
    const width = Math.min(readingWidth, Math.max(0, ...own.filter(item => !joiners.has(item.id)).map(item => item.w)));
    let y = top;
    const opening = own.filter(item => item.section === stage.open);
    const firstVisual = opening.findIndex(item => item.visual);
    const leadIn = firstVisual > 0 ? opening.slice(0, firstVisual) : [];
    for (const item of leadIn) { place(item.id, 0, y, width, item.h); y += item.h + CARD_GAP; }
    const visuals = opening.filter(item => item.visual && !joiners.has(item.id));
    const groups = explanationGroups(stage.sections, own, leadIn);
    const done = new Set<Cluster>();
    for (let i = 0; i < visuals.length; i++) {
      const visual = visuals[i]!, next = visuals[i + 1];
      const row = next && paired(visual.id, next.id) && visual.w + CARD_GAP + next.w <= readingWidth ? [visual, next] : [visual];
      let x = 0, height = 0;
      for (const item of row) { place(item.id, x, y, item.w, item.h); x += item.w + CARD_GAP; height = Math.max(height, item.h); }
      y += height;
      if (row.length > 1) i += 1;
      for (const cluster of clusters) {
        if (cluster.stage !== stage || done.has(cluster) || !row.some(item => cluster.visualIds.includes(item.id))) continue;
        done.add(cluster);
        if (cluster.controls) { y += CONTROL_GAP; placeAttachment(cluster.controls, 0, y); y += cluster.controls.height; }
        if (cluster.tasks) { y += CARD_GAP; placeAttachment(cluster.tasks, 0, y); y += cluster.tasks.height; }
      }
      y += CARD_GAP;
    }
    // On a phone the widget and its proof form a single reading stream.
    // Keep the regular inter-card gap across Steps so more of it fits.
    const stepGap = visuals.some(item => item.kind === SANDBOX_WIDGET_KIND) ? CARD_GAP : STEP_GAP;
    if (visuals.length) y += stepGap - CARD_GAP;
    let first = true;
    for (const { joining, cards } of groups) {
      if (!first) y += stepGap - CARD_GAP;
      first = false;
      for (const visual of joining) { place(visual.id, 0, y, visual.w, visual.h); y += visual.h + CARD_GAP; }
      for (const item of cards) { place(item.id, 0, y, width, item.h); y += item.h + CARD_GAP; }
    }
    placeRemainingAttachments(stage);
    return { top, bottom: Math.max(top, y - CARD_GAP, allBottom()), slots: null, slotOf: {} };
  };

  let previous: StageBox | null = null;
  for (const stage of stages) {
    // Lead-ins may extend the preceding row. Once a card stays in this row,
    // backfill only unused height so the row's top remains fixed.
    if (previous?.slots) {
      let rowStarted = false;
      for (const item of items) {
        if (stageOf.get(item.id) !== stage) continue;
        const targets = targetsOf(item.id);
        const target = !item.visual && targets.length === 1 ? targets[0] : undefined;
        const slot = target && previous.slots[target];
        if (target && slot && placeInSlot(slot, item, previous, rowStarted)) {
          stageOf.set(item.id, stageOf.get(target)!);
        } else rowStarted = true;
      }
    }
    const top = previous ? previous.bottom + STAGE_GAP : 0;
    // Only the opening workbench decides the row layout. Neither a later
    // stage nor a comparison joining this one can change that decision.
    const openingWidths = items.filter(item => item.section === stage.open && item.visual && !joiners.has(item.id)).map(item => item.w);
    const wide = readingWidth >= Math.max(DEFAULT_VISUAL_WIDTH, ...openingWidths) + WORKBENCH_GAP + MIN_WIDE_COLUMN;
    const box: StageBox = wide ? wideStage(stage, top) : narrowStage(stage, top);
    previous = box;
  }

  // Cross-row slots have now resolved. Use a placed member as the key so
  // regions reusing section names still have distinct stage identities.
  const stageOfNode: Record<string, string> = {};
  const stageVisuals: Record<string, string[]> = {};
  for (const stage of stages) {
    const members = items.filter(item => nodes[item.id] && stageOf.get(item.id) === stage);
    if (!members.length) continue;
    const key = members[0]!.id;
    for (const item of members) stageOfNode[item.id] = key;
    stageVisuals[key] = members.filter(item => item.visual).map(item => item.id);
  }
  const teachingStages = { stageOfNode, stageVisuals };

  // A thinking-question card opens after the lesson directly under the card
  // that poses it, at that card's width but never narrower than the host
  // asked: under a short formula ("−3 + 5 = 2") the question and its answer
  // box would not fit. Content below it in the same columns moves down once,
  // like opening practice.
  for (const spec of region.attachments ?? []) {
    if (spec.kind !== 'reflection') continue;
    const anchor = nodes[spec.anchorNodeId];
    if (!anchor) continue;
    // Several cards on one anchor (a practice task, then questions in order) stack in that order: a card
    // opens under those already attached to the same anchor, not between them and the anchor.
    // Only cards that hang directly under the anchor count: in its column and stacked without a gap from
    // it (review of #92), so a task docked under another card, or far below, never pushes this card away.
    const ownCards = (region.attachments ?? []).filter(other => other.id !== spec.id && attachments[other.id]
      && (other.anchorNodeId === spec.anchorNodeId || other.ownerNodeId === spec.anchorNodeId)).map(other => attachments[other.id]!)
      .filter(rect => rect.x < anchor.x + anchor.width && rect.x + rect.width > anchor.x && rect.y >= anchor.y + anchor.height - 1)
      .sort((a, b) => a.y - b.y);
    let anchorBottom = anchor.y + anchor.height;
    for (const rect of ownCards) {
      if (rect.y > anchorBottom + 3 * CARD_GAP) break;
      anchorBottom = Math.max(anchorBottom, rect.y + rect.height);
    }
    const card = { x: anchor.x, y: anchorBottom + CARD_GAP, width: Math.max(anchor.width, spec.width), height: spec.height };
    // Wider than its anchor, the card can reach a card that starts beside the
    // anchor; it then opens below that card instead of over it.
    const beside = [...Object.values(nodes), ...Object.values(attachments)]
      .filter(rect => rect !== anchor && rect.y < anchorBottom - 1)
      .sort((a, b) => a.y - b.y);
    for (const rect of beside) {
      if (overlaps(card, rect)) card.y = rect.y + rect.height + CARD_GAP;
    }
    const shift = card.y + card.height - anchorBottom;
    const moved: Rect[] = [card];
    const below = [...Object.values(nodes), ...Object.values(attachments)]
      .filter(rect => rect !== anchor && rect.y >= anchorBottom - 1)
      .sort((a, b) => a.y - b.y);
    for (const rect of below) {
      if (!moved.some(m => rect.x < m.x + m.width && rect.x + rect.width > m.x)) continue;
      rect.y += shift;
      moved.push(rect);
    }
    attachments[spec.id] = card;
  }

  const placed = [...Object.values(nodes), ...Object.values(attachments)];
  if (!placed.length) return { nodes: {}, attachments: {}, teachingStages };
  // Translate the complete composition around free-board ink and other regions.
  // Internal relationships stay intact; coordinates never depend on camera zoom.
  let box = { ...bounds(placed), x: region.x, y: region.y };
  const obstacles = [...external, ...region.obstacles ?? []];
  for (let i = 0; i <= obstacles.length; i++) {
    const hits = obstacles.filter(r => overlaps(box, r));
    if (!hits.length) break;
    box.y = Math.max(...hits.map(r => r.y + r.height)) + gap;
  }
  for (const rect of placed) { rect.x += box.x; rect.y += box.y; }
  const result = { nodes, attachments, teachingStages };
  const pinnedNodes = Object.fromEntries(Object.entries(region.pinned?.nodes ?? {}).filter(([id]) => ids.includes(id)));
  if (Object.keys(pinnedNodes).length) {
    const pinnedAttachments = Object.fromEntries(Object.entries(region.pinned?.attachments ?? {}).filter(([id]) => result.attachments[id]));
    const fixed = [...Object.values(pinnedNodes), ...Object.values(pinnedAttachments)];
    const added = [...Object.entries(result.nodes).filter(([id]) => !pinnedNodes[id]).map(([, r]) => r),
      ...Object.entries(result.attachments).filter(([id]) => !pinnedAttachments[id]).map(([, r]) => r)];
    if (added.length) {
      const newBox = bounds(added);
      const offset = Math.max(0, Math.max(...fixed.map(r => r.y + r.height)) + gap - newBox.y);
      for (const rect of added) rect.y += offset;
    }
    Object.assign(result.nodes, pinnedNodes);
    Object.assign(result.attachments, pinnedAttachments);
  }
  return result;
}

/** Split ordered heights into k contiguous groups minimising the tallest group. */
function balancedCounts(heights: number[], k: number): number[] {
  const n = heights.length;
  if (k <= 1 || n <= 1) return [n];
  const prefix = [0];
  for (const h of heights) prefix.push(prefix[prefix.length - 1]! + h);
  const cost = (i: number, j: number) => prefix[j]! - prefix[i]! + CARD_GAP * (j - i - 1);
  const best = Array.from({ length: k + 1 }, () => Array<number>(n + 1).fill(Infinity));
  const cut = Array.from({ length: k + 1 }, () => Array<number>(n + 1).fill(0));
  best[0]![0] = 0;
  for (let g = 1; g <= k; g++) for (let j = 1; j <= n; j++) for (let i = g - 1; i < j; i++) {
    const value = Math.max(best[g - 1]![i]!, cost(i, j));
    if (value < best[g]![j]!) { best[g]![j] = value; cut[g]![j] = i; }
  }
  const counts: number[] = [];
  let j = n;
  for (let g = k; g >= 1; g--) { const i = cut[g]![j]!; counts.unshift(j - i); j = i; }
  return counts.filter(count => count > 0);
}

/**
 * Draws the revealed cards of planned Steps (decision 0050) in the room their plan reserved. Nothing a card does moves
 * another, except that one that outgrows its room (a table opened in it) pushes down what is under it. Practice and
 * questions open in free space by their card.
 */
export function layoutPlannedRegion(state: SemanticBoardState, ids: string[], sizes: MeasuredNodeSizes,
  region: RegionLayoutConstraint, steps: PlannedStep[], external: Rect[]) {
  const reserved: Record<string, Rect> = {};
  const rowOf: Record<string, string> = {};
  for (const step of steps) for (const [id, rect] of Object.entries(step.rects)) { reserved[id] = { ...rect }; rowOf[id] = step.row; }
  const shown = new Set(ids);
  // A card shown in place of another takes that card's room.
  const roomOf = (id: string) => {
    const place = state.nodes[id]?.in_place_of;
    return typeof place === 'string' && reserved[place] ? place : reserved[id] ? id : undefined;
  };
  const controls = (region.attachments ?? []).filter(spec => spec.kind !== 'task' && spec.kind !== 'reflection').flatMap(spec => {
    const owner = spec.ownerNodeId ?? spec.anchorNodeIds?.find(id => shown.has(id)) ?? spec.anchorNodeId;
    return shown.has(owner) && roomOf(owner) ? [{ spec, owner }] : [];
  });
  const nodes: Record<string, Rect> = {}, attachments: Record<string, Rect> = {};
  const fixed = new Map<string, Rect>();
  for (const id of ids) {
    const room = roomOf(id);
    const pin = region.pinned?.nodes[id] ?? (room && region.pinned?.nodes[room]);
    if (pin) nodes[id] = { ...pin };
    if (!room) continue;
    const below = controls.filter(control => control.owner === id).reduce((sum, { spec }) => sum + DOCK_GAP + spec.height, 0);
    if (pin) fixed.set(room, { ...pin, height: pin.height + below });
    else if (sizes[id]!.height + below > reserved[room]!.height + 1) pushBelow(reserved, room, sizes[id]!.height + below);
  }
  // Resolve external collisions in Step order. Enlarging the region must never translate its earlier Steps.
  const blocked = [...external, ...region.obstacles ?? [], ...fixed.values(), ...Object.values(nodes)];
  for (const spec of region.attachments ?? []) {
    const pin = region.pinned?.attachments[spec.id];
    if (pin) blocked.push(pin);
  }
  for (const [id, rect] of Object.entries(reserved)) {
    const pin = fixed.get(id);
    if (pin) { reserved[id] = pin; continue; }
    rect.x += region.x;
    rect.y += region.y;
    for (;;) {
      const hits = blocked.filter(other => overlaps(rect, other));
      if (!hits.length) break;
      rect.y = Math.max(...hits.map(other => other.y + other.height)) + gap;
    }
    blocked.push(rect);
  }
  const taken = () => [...blocked, ...Object.entries(nodes).filter(([id]) => !roomOf(id)).map(([, rect]) => rect), ...Object.values(attachments)];
  for (const id of ids) {
    const room = roomOf(id);
    if (!room) continue;
    nodes[id] ??= { ...reserved[room]!, height: sizes[id]!.height };
    if (room !== id) reserved[id] = reserved[room]!;
  }
  // Cards no Step wrote (a learner's), in free space by what they are anchored to.
  for (const id of ids) {
    if (nodes[id]) continue;
    const { relation, anchor } = state.nodes[id]!.placement ?? {};
    const by = nodes[anchor ?? ''] ?? Object.values(nodes).at(-1) ?? { x: region.x, y: region.y, width: 0, height: 0 };
    const own = { width: sizes[id]!.width, height: sizes[id]!.height };
    nodes[id] = relation === 'inside' || relation === 'overlay' ? { x: by.x + 24, y: by.y + 24, ...own } : placeBeside(own, by, taken());
  }
  const docked: Record<string, number> = {};
  for (const { spec, owner } of controls) {
    const card = nodes[owner]!;
    const y = (docked[owner] ?? card.y + card.height) + DOCK_GAP;
    const placed = region.pinned?.attachments[spec.id] ?? { x: card.x, y, width: card.width, height: spec.height };
    attachments[spec.id] = { ...placed };
    docked[owner] = placed.y + placed.height;
  }
  // Several on one card stack under it in their order while that room is free, as on an unplanned board.
  const stacked = new Map<Rect, Rect>();
  for (const spec of region.attachments ?? []) {
    if (spec.kind !== 'task' && spec.kind !== 'reflection') continue;
    const anchor = nodes[spec.anchorNodeId] ?? nodes[spec.ownerNodeId ?? ''] ?? spec.anchorNodeIds?.map(id => nodes[id]).find(Boolean);
    if (!anchor) continue;
    const own = { width: spec.kind === 'reflection' ? Math.max(anchor.width, spec.width) : spec.width, height: spec.height };
    const room = Object.values(reserved).find(rect => rect.x === anchor.x && rect.y === anchor.y);
    const last = stacked.get(anchor) ?? room ?? anchor;
    const under = { x: last.x, y: last.y + last.height + CARD_GAP, ...own };
    const placed = taken();
    const pin = region.pinned?.attachments[spec.id];
    attachments[spec.id] = pin ? { ...pin } : placed.some(rect => overlaps(under, rect)) ? placeBeside(own, anchor, placed) : under;
    stacked.set(anchor, attachments[spec.id]!);
  }
  const stageOfNode: Record<string, string> = {}, stageVisuals: Record<string, string[]> = {};
  for (const id of ids) {
    const row = rowOf[roomOf(id) ?? ''] ?? id;
    stageOfNode[id] = row;
    (stageVisuals[row] ??= []).push(...isTeachingVisualKind(String(state.nodes[id]!.kind)) ? [id] : []);
  }
  return { nodes, attachments, reserved, teachingStages: { stageOfNode, stageVisuals } };
}

const compositionCache = new Map<string, ReturnType<typeof computeTeachingRegion>>();
export function layoutTeachingRegion(state: SemanticBoardState, ids: string[], sizes: MeasuredNodeSizes,
  region: RegionLayoutConstraint, external: Rect[]) {
  if (!region.composition) return layoutLegacyTeachingRegion(state,ids,sizes,region,external);
  const key=JSON.stringify([ids.map(id=>[id,state.nodes[id]!.kind,state.nodes[id]!.role,state.nodes[id]!.placement]),state.groups,state.connections,sizes,region,external]);
  const cached=compositionCache.get(key);
  if(cached)return structuredClone(cached);
  const result=computeTeachingRegion(state,ids,sizes,region,external);
  if(compositionCache.size>=24)compositionCache.delete(compositionCache.keys().next().value!);
  compositionCache.set(key,structuredClone(result));
  return result;
}
