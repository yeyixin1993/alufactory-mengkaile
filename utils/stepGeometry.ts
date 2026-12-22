import { Euler, MathUtils, Matrix4, Vector3 } from 'three';
import type { DIYSceneItem } from '../components/DIYDesigner';
import { MARINE_BOARD_COLORS, PROFILE_COLORS, PROFILE_VARIANTS } from '../constants';
import { ALUMINUM_PLATE_PRICE_PER_SQM, MARINE_BOARD_THICKNESSES } from '../data/boardPricing';
import { availableSurfaceColors, getColorProcessCatalog, isSurfaceProcess } from '../data/profileColorProcesses';
import { availableProductSurfaceColors } from '../data/productSurfaceProcesses';
import { isCatalogNo3Schematic } from './importedSourceMesh';
import { customHoleError, holeFaceDimensions } from './customHole';
import type { DrillHole, ProfileSide, ThreadSize } from '../types';
import { getHolePhysicalGrooveIndex, getProfileGrooveCount, getProfileTapPortCount, physicalGrooveToDisplay, profileSectionCenters } from './profileMachining';
import { getDesignerScrewModelDimensions } from './designerScrewGeometry';
import { designerPegSpec, isDesignerPegboard } from './designerPegboard';
import { pegStepCuts } from './pegboardStep';
import { boardCutoutContours } from './boardCutouts';

type V = [number, number, number];
type Axes = [V, V, V];
type Placement = { center: V; axes: Axes; name: string };
export type StepSolid = Placement & {
  color: V; length: number; outline: [number, number][];
  holes?: { y: number; z: number; radius: number }[];
  cutouts?: [number, number][][];
  roundedCuts?: { y: number; z: number; width: number; height: number; radius: number }[];
  drills?: { start: V; direction: V; radius: number; depth: number; endRadius?: number }[];
};
export type StepPart = Placement & {
  basis?: Axes; color?: V; size: V; rectangular: boolean; longitudinalBores: number;
  sealedNormals?: V[];
  bores: { point: V; axis: V; diameter: number; through?: boolean; depth?: number;
    headDiameter?: number; headDepth?: number; headType?: 'flat' | 'cone'; threadSize?: ThreadSize }[]; warnings: string[];
};
export type StepResult = { parts: StepPart[]; warnings: string[] };
export type StepSection = Pick<StepSolid, 'outline' | 'holes'>;
export const profileSize = (variantId = '2020'): [number, number] => {
  const first = variantId.match(/^(\d{2})(\d{2,3})/);
  return first ? [Number(first[1]), Number(first[2])] : [20, 20];
};

const cad = ([x,y,z]: V): V => [x,-z,y];
const scene = ([x,y,z]: V): V => [x,z,-y];
const unit: Axes = [[1,0,0],[0,1,0],[0,0,1]];
const rect = (w: number, h: number): StepSolid['outline'] =>
  [[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]];

export function stepHoleIssue(hole: Omit<DrillHole,'id'>, model: string, length: number): string {
  const {span,thickness} = holeFaceDimensions(model, hole.side);
  if (hole.positionMm < 5 || hole.positionMm > length - 5) return '孔中心距两端至少 5 mm。';
  if (hole.type === 'threaded' && !hole.threadSize) return '请选择螺纹规格。';
  if (hole.type === 'countersunk' && !hole.headType) return '请填写沉头形式、直径和深度。';
  return customHoleError(hole,length,span,thickness) || '';
}

function sideDrills(item: DIYSceneItem): StepSolid['drills'] {
  const holes = new Map<string, NonNullable<StepSolid['drills']>[number]>();
  for (const hole of item.holes || []) {
    const top = hole.side === 'A' || hole.side === 'C';
    const {span, thickness} = holeFaceDimensions(item.variantId!,hole.side);
    const issue = customHoleError(hole,item.length!,span,thickness);
    if (issue) throw new Error(item.name + ' · ' + issue);
    const count = Math.max(1,getProfileGrooveCount(item.variantId,hole.side));
    const offset = hole.offsetMm ?? profileSectionCenters(span,count,item.variantId)[getHolePhysicalGrooveIndex(hole,item.variantId)];
    const x = hole.positionMm - item.length! / 2;
    const sign = hole.side === 'A' || hole.side === 'B' ? 1 : -1;
    const start: V = top ? [x,sign * thickness/2,offset] : [x,offset,sign * thickness/2];
    const direction: V = top ? [0,-sign,0] : [0,0,-sign];
    const radius = hole.diameterMm ? hole.diameterMm / 2 : Math.min(2.1, Math.min(span,thickness)*0.091);
    // Opposing blind cuts are independent. A through bore needs just one cutter.
    const key = [hole.depthMm ? hole.side : top, x, offset, hole.depthMm].join('/');
    if (!holes.has(key) || holes.get(key)!.radius < radius) {
      holes.set(key, { start, direction, depth:hole.depthMm ?? thickness, radius });
    }
    if (hole.headType && hole.headDepthMm && hole.headDiameterMm) {
      holes.set('head/'+hole.id, {start,direction,radius:hole.headDiameterMm/2,depth:hole.headDepthMm,
        ...(hole.headType==='cone' ? {endRadius:radius} : {})});
    }
  }
  return [...holes.values()];
}

// Explicit thread designations can survive our own exchange without guessing
// threads from a pilot diameter. Match the station and axis again on import.
function sideHints(item: DIYSceneItem, budget: number) {
  const hints: string[] = [];
  for (const h of item.holes || []) {
    const kind = h.type === 'threaded' ? h.threadSize : h.type === 'custom' ? 'K' : undefined;
    if (!kind) continue;
    const {span} = holeFaceDimensions(item.variantId!,h.side);
    const count = Math.max(1,getProfileGrooveCount(item.variantId,h.side));
    const offset = h.offsetMm ?? profileSectionCenters(span,count,item.variantId)[getHolePhysicalGrooveIndex(h,item.variantId)];
    const tag = h.side + mm(h.positionMm) + 'Z' + mm(offset) + kind;
    if (tag.length+1 <= budget) {
      hints.push(tag);
      budget -= tag.length+1;
    }
  }
  return hints.join('_');
}

// The scene's end switches cannot express individual ports. Keep such ends
// out of the full-end mask and flag them for manual review instead.
function tappingHint(item: DIYSceneItem) {
  const count = getProfileTapPortCount(item.variantId);
  let full = 0, partial = 0;
  for (const side of ['left','right'] as const) {
    if (!(side === 'left' ? item.tappingLeft : item.tappingRight)) continue;
    const bit = side === 'left' ? 1 : 2;
    const ports = item.originalCartItem?.config?.tapping?.[side];
    if (Array.isArray(ports) && ports.length === count && ports.some(Boolean) && !ports.every(Boolean)) partial |= bit;
    else full |= bit;
  }
  return partial ? full + 'p' + partial : String(full);
}

/** Z-up, millimetres. Local X extrudes the YZ section. No cart or customer data in the file. */
export function assemblySolids(items: DIYSceneItem[], section: (item: DIYSceneItem) => StepSection,
  colors: Record<string,string>): StepSolid[] {
  if (!items.length || items.length > 500) throw new Error('每次可导出 1–500 个零件，请分批导出。');
  return items.map((item,index) => {
    const rotation = new Euler(...item.rotation.map(MathUtils.degToRad) as V,'XYZ');
    const axes = unit.map(v => cad(new Vector3(...v).applyEuler(rotation).toArray())) as Axes;
    const center = cad(item.position);
    const hex = item.colorHex || colors[item.colorId] || '#b9c0c7';
    const color = [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)/255) as V;
    const surface = item.surfaceProcess ? [item.surfaceProcess,item.surfaceCutEnd || '',item.anodizedFinish || ''] : [];
    const label = (type:string, sku:string, tap = '0') => {
      const meta = ['MKL',type,sku,item.colorId,item.quantity,tap,...(surface.length ? surface : ['','',''])]
        .join(':').replace(/[^a-zA-Z0-9:._-]/g,'_').slice(0,144);
      const suffix = ':' + (index + 1);
      const tags = type === 'P' ? sideHints(item,150-meta.length-suffix.length) : '';
      return meta + (tags ? ':' + tags : '') + suffix;
    };
    if (item.kind === 'profile' && !item.sourceMesh && !item.catalogPreviewOnly) {
      return { name: label('P',item.variantId!,tappingHint(item)),
        center,axes,color,length:item.length!, ...section(item), drills:sideDrills(item) };
    }
    if (isCatalogNo3Schematic(item)) {
      // Match createNo3ShelfBracketObject's mounting origin. This symbol has
      // no manufacturing dimensions and must stay out of the stock matcher.
      const module = item.accessoryProfileSize==='3030' ? 30 : 20;
      const r = module/2, lip = r-module*0.1;
      return { name:label('REF','catalog-no3'), axes, color, length:module*0.9,
        center:center.map((n,j)=>n+r*(axes[2][j]-axes[1][j])) as V,
        outline:[[-r,-r],[r,-r],[r,r],[lip,r],[lip,-lip],[-r,-lip]] };
    }
    const w = item.width!, h = item.height!, t = item.thickness!;
    if (item.kind === 'screw') {
      const { lengthMm, shaftRadiusMm } = getDesignerScrewModelDimensions(item);
      const outline = Array.from({ length:16 },(_,i):[number,number] =>
        [Math.cos(i*Math.PI/8)*shaftRadiusMm, Math.sin(i*Math.PI/8)*shaftRadiusMm]);
      return { name:label('REF','screw'), center:center.map((x,j)=>x-axes[1][j]*lengthMm/2) as V,
        axes:[axes[1],axes[2],axes[0]] as Axes,color,length:lengthMm,outline };
    }
    if (![w,h,t].every(n=>Number.isFinite(n) && n>0)) throw new Error('第 '+(index+1)+' 个零件缺少有效外形尺寸，无法导出完整装配。');
    const board = (item.kind === 'plate' || item.kind === 'marine_board') && !item.catalogPreviewOnly && !isDesignerPegboard(item);
    const contours = item.boardCutouts && boardCutoutContours(w, h, item.boardCutouts);
    if (item.boardCutouts && (!board || !contours)) throw new Error('第 '+(index+1)+' 个零件的避柱切口无效，无法导出完整装配。');
    return { name:label(board ? 'B':'REF',item.kind),center,axes:[axes[2],axes[0],axes[1]] as Axes,
      color,length:t,...(contours || {outline:rect(w,h)}),...(isDesignerPegboard(item) ? pegStepCuts(w,h,designerPegSpec(item)) : {}) };
  });
}

export type StepRow = {
  part: StepPart; models: string[]; model: string; color: string; quantity: number;
  reviewedHoles?: Omit<DrillHole, 'id'>[];
  length: number; tapping: number; partialTapping: number; useBores: boolean; named: boolean;
};
export const isBoard = (model: string) => model === 'plate' || model === 'marine_board';
export function stepColors(model: string) {
  const catalog = getColorProcessCatalog();
  if (!catalog.enabled) return model === 'marine_board' ? MARINE_BOARD_COLORS : PROFILE_COLORS;
  if (isBoard(model)) return availableProductSurfaceColors(model === 'plate' ? 'aluminum_plate' : 'marine_board',catalog);
  return availableSurfaceColors(catalog);
}

const close = (a:number,b:number) => Math.abs(a-b) <= 0.15;
function profileOrder(part: StepPart, sku: string) {
  const [w,h] = profileSize(sku);
  const options = [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
  return options.find(([i,j,k]) => close(part.size[j],h) && close(part.size[k],w) && part.size[i]>=20.5);
}

// CAD measures axes in descending size order. Our boards are extruded along
// local X, with width on Y and height on Z. Recover both signs and dimensions.
function boardFrame(part: StepPart) {
  if (part.basis && part.name.startsWith('MKL:B:')) {
    const [thickness, width, height] = part.basis;
    const axes: Axes = [width, height, thickness];
    const indices = axes.map(a => part.axes.findIndex(b => Math.abs(new Vector3(...a).dot(new Vector3(...b))) > 0.999999));
    if (!indices.includes(-1) && new Set(indices).size === 3) {
      return { axes, size: indices.map(i => part.size[i]) as V };
    }
  }
  return { axes: part.axes, size: part.size };
}

export function reviewStepPart(part: StepPart): StepRow {
  if (!part.size.every(n => n>0 && Number.isFinite(n)) || !part.center.every(Number.isFinite)) throw new Error('STEP 实体尺寸无效。');
  const [brand,type,sku,finish,qty,tap] = part.name.split(':');
  const own = brand === 'MKL';
  const models = PROFILE_VARIANTS.filter(v=>profileOrder(part,v.id)).map(v=>v.id);
  const thickness = boardFrame(part).size[2];
  if (Object.keys(ALUMINUM_PLATE_PRICE_PER_SQM).some(n=>close(Number(n),thickness))) models.push('plate');
  if (MARINE_BOARD_THICKNESSES.some(n=>close(n,thickness))) models.push('marine_board');
  // A hardware envelope can coincidentally have the same dimensions as stock.
  if (own && type==='REF') models.length = 0;
  const namedModel = own ? sku : models.filter(id=>!isBoard(id)).sort((a,b)=>b.length-a.length)
    .find(id=>new RegExp('(?:^|[^A-Z0-9])'+id+'(?:$|[^A-Z0-9])','i').test(part.name));
  const named = !!namedModel && models.includes(namedModel) && (!own || type === 'P' || type === 'B');
  // Hardware, short cubes and arbitrary blocks must never silently become purchasable stock.
  const suggestion = models.find(id=>!isBoard(id) && profileOrder(part,id)?.[0]===0);
  const normals = part.sealedNormals ?? [];
  const adjacent = normals.length === 2 && Math.abs(new Vector3(...normals[0]).dot(new Vector3(...normals[1]))) < 0.00001;
  const opposite = normals.length === 2 && new Vector3(...normals[0]).dot(new Vector3(...normals[1])) < -.99999;
  const sealed = suggestion && (adjacent || opposite || normals.length === 1)
    && suggestion + '-N' + normals.length + (opposite ? '-OPP' : '');
  const bestProfile = sealed && models.includes(sealed) ? sealed : suggestion;
  const boards = models.filter(isBoard);
  const model = part.warnings.length || (own && !named) ? ''
    : named ? namedModel! : part.rectangular && boards.length===1 ? boards[0]
    : suggestion && part.size[0] > part.size[1]*1.2 ? bestProfile : '';
  const fallback = model==='marine_board' ? 'wood_natural' : 'natural';
  const requested = own && named && finish ? finish : fallback;
  const color = model==='marine_board' && requested==='natural' ? 'wood_natural' : requested;
  const quantity = own && named && /^[1-9]\d{0,2}$/.test(qty) ? Number(qty) : 1;
  const row = {part,models,model,named,color,quantity,length:stepLength(part,model),tapping:0,partialTapping:0,useBores:false};
  const hint = own && named && type==='P' && /^([0-3])(?:p([1-3]))?$/.exec(tap);
  if (hint) {
    row.partialTapping = Number(hint[2] || 0);
    if (model && pose(row).oriented) row.tapping = Number(hint[1]) & ~row.partialTapping;
  }
  row.useBores = stepBores(row).length > 0;
  return row;
}

export function stepLength(part: StepPart, model: string) {
  return Math.round(part.size[profileOrder(part,model)?.[0] ?? 0]);
}

function pose(row: StepRow) {
  const {part,model} = row;
  const board = isBoard(model) ? boardFrame(part) : null;
  const order = board ? [0,1,2] : profileOrder(part,model)!;
  const axes = order.map(i=>new Vector3(...scene((board?.axes ?? part.axes)[i])));
  if (axes[0].clone().cross(axes[1]).dot(axes[2])<0) axes[2].negate();
  // Preserve the named extrusion's signed stations only when the measured axes agree.
  let oriented = false;
  if (part.basis && !isBoard(model) && part.name.startsWith('MKL:P:'+model+':')) {
    const original = part.basis.map(v=>new Vector3(...scene(v)));
    const [w,h] = profileSize(model);
    if (original.every((axis,i)=>axes.some((a,j)=>Math.abs(axis.dot(a))>0.999999 && close(part.size[order[j]], [part.size[order[0]],h,w][i])))) {
      axes.splice(0,3,...original);
      oriented = true;
    }
  }
  // A = +Y, B = +Z. Match closed faces without mirroring the long axis.
  if (!oriented && /-N[12](-OPP)?$/.test(model) && part.sealedNormals?.length) {
    const closed = part.sealedNormals.map(v => new Vector3(...scene(v)));
    const y = closed.find(v => Math.abs(v.dot(axes[0])) < 1e-5);
    if (y) {
      const z = axes[0].clone().cross(y).normalize();
      if (model.endsWith('-N1') || model.endsWith('-OPP') || closed.some(v => v.dot(z) > .99999)) {
        axes[1] = y; axes[2] = z;
      } else if (closed.some(v => v.dot(z) < -.99999)) {
        axes[1] = z.negate(); axes[2] = y;
      }
    }
  }
  const matrix = new Matrix4().makeBasis(axes[0],axes[1],axes[2]);
  const euler = new Euler().setFromRotationMatrix(matrix,'XYZ');
  const rotation = [euler.x,euler.y,euler.z].map(n=>MathUtils.radToDeg(n)) as V;
  return { position:scene(part.center), rotation, axes, oriented };
}

// Preserve the real entry normal, including drills on sealed faces and off-slot
// stations. A blind opening has no opposite-face marker or automatic screw.
const mm = (x: number) => Math.round(x*1000)/1000;
export function stepBores(row: StepRow): Omit<DrillHole,'id'>[] {
  const {part, model} = row;
  if (!model || isBoard(model) || model==='skip') return [];
  if (row.reviewedHoles) return row.reviewedHoles;
  const {axes,position,oriented} = pose(row);
  const [w,h] = profileSize(model);
  const tags = oriented ? (part.name.split(':')[9] || '').split('_')
    .map(tag=>/^([ABCD])([0-9.]+)Z(-?[0-9.]+)(M[34568]|K)$/.exec(tag)) : [];
  const result = new Map<string,Omit<DrillHole,'id'> | null>();
  for (const bore of part.bores) {
    const axis = new Vector3(...scene(bore.axis));
    const top = Math.abs(axis.dot(axes[1]))>0.99999;
    if (!top && Math.abs(axis.dot(axes[2]))<0.99999) continue;
    const delta = new Vector3(...scene(bore.point)).sub(new Vector3(...position));
    const positionMm = mm(delta.dot(axes[0]) + part.size[profileOrder(part,model)![0]] / 2);
    const positive = axis.dot(axes[top?1:2]) > 0;
    let side:ProfileSide = top ? positive ? 'A':'C' : positive ? 'B':'D';
    const offsetMm = mm(delta.dot(axes[top?2:1]));
    const blind = bore.through === false;
    const key = [blind ? side : top,positionMm,offsetMm].join('/');
    // Independent raw cylinders at one station are ambiguous. Only combine
    // shoulders when the CAD reader verified a common stepped wall.
    if (result.has(key) || !Number.isFinite(bore.diameter) || bore.diameter<=0 || bore.diameter>Math.min(w,h)) {
      result.set(key,null);
      continue;
    }
    const hint = tags.find(m=>m && Math.abs(Number(m[2])-positionMm)<.002 && Math.abs(Number(m[3])-offsetMm)<.002
      && (top ? 'AC':'BD').includes(m[1]) && (!blind || m[1]===side));
    if (hint && !blind && !bore.headType) side = hint[1] as ProfileSide;
    const count = Math.max(1,getProfileGrooveCount(model,side));
    const centers = profileSectionCenters(top?w:h,count,model);
    const slot = centers.reduce((best,x,i)=>Math.abs(offsetMm-x)<Math.abs(offsetMm-centers[best])?i:best,0);
    const threadSize = bore.threadSize || (hint?.[4].startsWith('M') ? hint[4] as ThreadSize : undefined);
    const type = threadSize ? 'threaded' : hint?.[4]==='K' ? 'custom' : bore.headType ? 'countersunk'
      : blind || !close(offsetMm,centers[slot]) ? 'custom' : 'through';
    result.set(key, {type,side,positionMm,physicalGrooveIndex:slot,offsetMm,
      grooveIndex:physicalGrooveToDisplay(side,slot,count),diameterMm:mm(bore.diameter),
      ...(blind ? {depthMm:mm(bore.depth ?? 0)} : {}),
      ...(bore.headType ? {headType:bore.headType, headDepthMm:mm(bore.headDepth ?? 0),headDiameterMm:mm(bore.headDiameter ?? 0)} : {}),
      threadSize,suppressAutoFastener:true});
  }
  return [...result.values()].filter(hole => hole !== null);
}

// Surface tags are hints only. The current catalog validates the selection
// and computes pricing before the reviewer can accept it.
function surfaceHint(row: StepRow): Partial<DIYSceneItem> {
  const [brand,,sku,color,,,process,cut,finish] = row.part.name.split(':');
  if (!row.named || brand!=='MKL' || sku!==row.model || color!==row.color
    || !getColorProcessCatalog().enabled || !isSurfaceProcess(process)) return {};
  return {
    surfaceProcess:process,
    surfaceCutEnd:cut==='natural' || cut==='colored' ? cut : undefined,
    anodizedFinish:finish==='matte' || finish==='gloss' ? finish : undefined,
  };
}

export function stepItem(row: StepRow, id:()=>string): DIYSceneItem {
  const { model,part,quantity,color,length } = row;
  if (!row.models.includes(model) || !(quantity>=1 && quantity<=999 && Number.isInteger(quantity))) throw new Error('请确认型号和数量。');
  if (!stepColors(model).some(c=>c.id===color)) throw new Error('原颜色在当前目录不可用，请重新选择。');
  const {position,rotation} = pose(row);
  const common = {id:id(),position,rotation,colorId:color,quantity,remark:'',...surfaceHint(row)};
  if (isBoard(model)) {
    const [width,height,thickness] = boardFrame(part).size.map(Math.round);
    if (Math.min(width,height)<1) throw new Error('板材尺寸无效。');
    return {...common,kind:model as 'plate'|'marine_board',name:model,width,height,thickness};
  }
  if (length<21 || length>3150 || !Number.isInteger(length)) throw new Error('型材长度须为 21–3150 整毫米。');
  const holes = row.useBores ? stepBores(row).map(h=>{
    const issue = stepHoleIssue(h,model,length);
    if (issue) throw new Error(h.side+' · '+h.positionMm+' mm · '+issue);
    return {...h,id:id(),suppressAutoFastener:true};
  }) : [];
  return {...common,kind:'profile',name:model,variantId:model,length,
    holes,
    tappingLeft:!!(row.tapping & 1),tappingRight:!!(row.tapping & 2),finish:color==='natural'?'oxidized':'powder'};
}
