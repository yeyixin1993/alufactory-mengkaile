import { Euler, MathUtils, Matrix4, Vector3 } from 'three';
import type { DIYSceneItem } from '../components/DIYDesigner';
import { MARINE_BOARD_COLORS, PROFILE_COLORS, PROFILE_VARIANTS } from '../constants';
import type { DrillHole, ProfileSide } from '../types';
import { getHolePhysicalGrooveIndex, getProfileGrooveCount, physicalGrooveToDisplay, profileSectionCenters } from './profileMachining';
import { getDesignerScrewModelDimensions } from './designerScrewGeometry';
import { designerPegSpec, isDesignerPegboard } from './designerPegboard';
import { pegStepCuts } from './pegboardStep';

type V = [number, number, number];
type Axes = [V, V, V];
type Placement = { center: V; axes: Axes; name: string };
export type StepSolid = Placement & {
  color: V; length: number; outline: [number, number][];
  holes?: { y: number; z: number; radius: number }[];
  cutouts?: [number, number][][];
  roundedCuts?: { y: number; z: number; width: number; height: number; radius: number }[];
  drills?: { start: V; direction: V; radius: number; depth: number }[];
};
export type StepPart = Placement & {
  basis?: Axes; color?: V; size: V; rectangular: boolean; longitudinalBores: number;
  bores: { point: V; axis: V; diameter: number }[]; warnings: string[];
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

function sideDrills(item: DIYSceneItem): StepSolid['drills'] {
  const [w,h] = profileSize(item.variantId);
  const holes = new Map<string, NonNullable<StepSolid['drills']>[number]>();
  for (const hole of item.holes || []) {
    const top = hole.side === 'A' || hole.side === 'C';
    const span = top ? w : h, depth = top ? h : w;
    const count = Math.max(1,getProfileGrooveCount(item.variantId,hole.side));
    const offset = profileSectionCenters(span,count,item.variantId)[getHolePhysicalGrooveIndex(hole,item.variantId)];
    const x = hole.positionMm - item.length! / 2;
    const start: V = top ? [x,-depth/2-1,offset] : [x,offset,-depth/2-1];
    // The assembly represents the pilot only. Thread and countersink specs stay in native JSON.
    const radius = hole.diameterMm ? hole.diameterMm / 2 : Math.min(2.1, Math.min(w,h)*0.091);
    const key = [top, x, offset].join('/');
    if (!holes.has(key) || holes.get(key)!.radius < radius) {
      holes.set(key, { start, direction:top ? [0,1,0] : [0,0,1], depth: depth+2, radius });
    }
  }
  return [...holes.values()];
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
    const label = (type:string, sku:string, tap = '0') => ['MKL',type,sku,item.colorId,item.quantity,tap,index+1]
      .join(':').replace(/[^a-zA-Z0-9:._-]/g,'_').slice(0,150);
    if (item.kind === 'profile' && !item.sourceMesh && !item.catalogPreviewOnly) {
      return { name: label('P',item.variantId!,String(+!!item.tappingLeft + 2 * +!!item.tappingRight)),
        center,axes,color,length:item.length!, ...section(item), drills:sideDrills(item) };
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
    return { name:label(board ? 'B':'REF',item.kind),center,axes:[axes[2],axes[0],axes[1]] as Axes,
      color,length:t,outline:rect(w,h),...(isDesignerPegboard(item) ? pegStepCuts(w,h,designerPegSpec(item)) : {}) };
  });
}

export type StepRow = {
  part: StepPart; models: string[]; model: string; color: string; quantity: number;
  length: number; tapping: number; useBores: boolean; named: boolean;
};
export const isBoard = (model: string) => model === 'plate' || model === 'marine_board';
const close = (a:number,b:number) => Math.abs(a-b) <= 0.15;
function profileOrder(part: StepPart, sku: string) {
  const [w,h] = profileSize(sku);
  const options = [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
  return options.find(([i,j,k]) => close(part.size[j],h) && close(part.size[k],w) && part.size[i]>=20.5);
}

export function reviewStepPart(part: StepPart): StepRow {
  if (!part.size.every(n => n>0 && Number.isFinite(n)) || !part.center.every(Number.isFinite)) throw new Error('STEP 实体尺寸无效。');
  const [brand,type,sku,finish,qty,tap] = part.name.split(':');
  const own = brand === 'MKL';
  const models = PROFILE_VARIANTS.filter(v=>profileOrder(part,v.id)).map(v=>v.id);
  const thickness = part.size[2];
  if ([2,5].some(n=>close(n,thickness))) models.push('plate');
  if ([5,12,18].some(n=>close(n,thickness))) models.push('marine_board');
  const namedModel = own ? sku : models.filter(id=>!isBoard(id)).sort((a,b)=>b.length-a.length)
    .find(id=>new RegExp('(?:^|[^A-Z0-9])'+id+'(?:$|[^A-Z0-9])','i').test(part.name));
  const named = !!namedModel && models.includes(namedModel) && (!own || type === 'P' || type === 'B');
  // Hardware, short cubes and arbitrary blocks must never silently become purchasable stock.
  const suggestion = models.find(id=>!isBoard(id) && profileOrder(part,id)?.[0]===0);
  const model = (own && type === 'REF') || part.warnings.length ? ''
    : named ? namedModel! : part.rectangular && models.some(isBoard) ? models.find(isBoard)!
    : suggestion && part.size[0] > part.size[1]*1.2 ? suggestion : '';
  const colors = model === 'marine_board' ? MARINE_BOARD_COLORS : PROFILE_COLORS;
  const color = own && named && colors.some(c=>c.id===finish) ? finish : colors[0].id;
  const quantity = own && named && /^[1-9]\d{0,2}$/.test(qty) ? Number(qty) : 1;
  const row = {part,models,model,named,color,quantity,length:stepLength(part,model),tapping:0,useBores:false};
  if (own && named && type==='P' && /^[0-3]$/.test(tap) && pose(row).oriented) row.tapping = Number(tap);
  return row;
}

export function stepLength(part: StepPart, model: string) {
  return Math.round(part.size[profileOrder(part,model)?.[0] ?? 0]);
}

function pose(row: StepRow) {
  const {part,model} = row;
  const order = isBoard(model) ? [0,1,2] : profileOrder(part,model)!;
  const axes = order.map(i=>new Vector3(...scene(part.axes[i])));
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
  const matrix = new Matrix4().makeBasis(axes[0],axes[1],axes[2]);
  const euler = new Euler().setFromRotationMatrix(matrix,'XYZ');
  const rotation = [euler.x,euler.y,euler.z].map(n=>MathUtils.radToDeg(n)) as V;
  return { position:scene(part.center), rotation, axes, oriented };
}

// Only propose transverse bores centred on an actual catalog groove. Never infer a thread.
export function stepBores(row: StepRow): Omit<DrillHole,'id'>[] {
  const {part, model, length} = row;
  if (!model || isBoard(model) || model==='skip') return [];
  const {axes,position} = pose(row);
  const [w,h] = profileSize(model);
  const result = new Map<string,Omit<DrillHole,'id'>>();
  for (const bore of part.bores) {
    const axis = new Vector3(...scene(bore.axis));
    const top = Math.abs(axis.dot(axes[1]))>0.99999;
    if (!top && Math.abs(axis.dot(axes[2]))<0.99999) continue;
    const delta = new Vector3(...scene(bore.point)).sub(new Vector3(...position));
    const station = delta.dot(axes[0]) + part.size[profileOrder(part,model)![0]] / 2;
    if (!close(station,Math.round(station)) || station<4.99 || station>length-4.99) continue;
    const side:ProfileSide = top ? 'A':'B';
    const count = getProfileGrooveCount(model,side);
    if (!count || !getProfileGrooveCount(model,top?'C':'D')) continue;
    const offset = delta.dot(axes[top?2:1]);
    const slot = profileSectionCenters(top?w:h,count,model).findIndex(x=>close(offset,x));
    if (slot<0 || bore.diameter<1 || bore.diameter>Math.min(w,h)*0.5) continue;
    const positionMm = Math.round(station);
    result.set([side,positionMm,slot].join('.'), {type:'through',side,positionMm,physicalGrooveIndex:slot,
      grooveIndex:physicalGrooveToDisplay(side,slot,count),diameterMm:Math.round(bore.diameter*100)/100});
  }
  return [...result.values()];
}

export function stepItem(row: StepRow, id:()=>string): DIYSceneItem {
  const { model,part,quantity,color,length } = row;
  if (!row.models.includes(model) || !(quantity>=1 && quantity<=999 && Number.isInteger(quantity))) throw new Error('请确认型号和数量。');
  const {position,rotation} = pose(row);
  const common = {id:id(),position,rotation,colorId:color,quantity,remark:''};
  if (isBoard(model)) {
    const [width,height,thickness] = part.size.map(Math.round);
    if (Math.min(width,height)<1) throw new Error('板材尺寸无效。');
    return {...common,kind:model as 'plate'|'marine_board',name:model,width,height,thickness};
  }
  if (length<21 || length>3150 || !Number.isInteger(length)) throw new Error('型材长度须为 21–3150 整毫米。');
  return {...common,kind:'profile',name:model,variantId:model,length,
    holes:row.useBores ? stepBores(row).map(h=>({...h,id:id()})) : [],
    tappingLeft:!!(row.tapping & 1),tappingRight:!!(row.tapping & 2),finish:color==='natural'?'oxidized':'powder'};
}
