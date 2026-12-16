import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import type { DIYSceneItem as Item } from '../components/DIYDesigner';
import type { DrillHole, ProfileSide } from '../types';
import { scanPhysicalConnectionNodes, type PhysicalConnectionNode } from './connectionDecisionEngine';
import type { AssistantChoice, AssistantContext, AssistantPlan } from './designerAssistant';
import { findDiyScrewOrderSpec } from './diyScrewOrderSpecs';

export type DrillTapScope = { selected: boolean; series?: '2020' | '3030'; mode?: 'mixed' | 'through' };
type Seat = {
  node: PhysicalConnectionNode;
  carrier: Item;
  branch: Item;
  station: number;
  side: ProfileSide;
  rank: number;
  key: string;
};
const tolerance = 0.001; // numerical noise in imported millimetres, not the 1.5 mm snap radius
const axis = (side: ProfileSide) => side === 'A' || side === 'C' ? 1 : 2;
const oppositeDrillFace = { A:'C', B:'D', C:'A', D:'B' } as const;
const rotation = (p: Item) => new Quaternion().setFromEuler(new Euler(...p.rotation.map(MathUtils.degToRad) as Item['rotation']));
const profileEnd = (node: PhysicalConnectionNode) => node.branchEnd < 0 ? 'left' : 'right';
const linked = (s: Item, carrier: Item, hole: DrillHole) =>
  s.kind === 'screw' && s.linkedProfileId === carrier.id && s.linkedHoleId === hole.id;

// A through bore has two openings. Old hand-drawn files may mark the opening
// next to the post, and workbook imports don't carry the assistant's seat hint.
// Seat the head in the slot next to the receiver, with the shaft pointing into it.
export function throughScrewEntryFace(host: Item, hole: DrillHole, items: Item[]): ProfileSide {
  const {side, jointKey} = hole;
  if (hole.type !== 'through' || hole.fastenerDirection || hole.suppressAutoFastener ||
    (hole.fastenerHead && hole.fastenerHead !== 'button_socket') || !host.length ||
    (host.variantId !== '2020' && host.variantId !== '3030')) return side;
  const half = host.variantId === '2020' ? 10 : 15;
  const inv = rotation(host).invert();
  const station = hole.positionMm - host.length / 2;
  const normalAxis = axis(side);
  let entry: ProfileSide | undefined;
  for (const other of items) {
    if (other.kind !== 'profile' || other.id === host.id || other.variantId !== host.variantId ||
      !other.length || other.sourceMesh || other.importedBomOnly || other.catalogPreviewOnly) continue;
    if (jointKey && [host.id, other.id].sort().join(':JOINT:') + ':DRILL-TAP' !== jointKey) continue;
    const offset = new Vector3(...other.position).sub(new Vector3(...host.position)).applyQuaternion(inv);
    const along = offset.getComponent(normalAxis);
    if (Math.abs(offset.x - station) > tolerance ||
      Math.abs(normalAxis === 1 ? offset.z : offset.y) > tolerance ||
      Math.abs(Math.abs(along) - half - other.length / 2) > tolerance) continue;
    const direction = new Vector3(1,0,0).applyQuaternion(rotation(other)).applyQuaternion(inv);
    if (Math.abs(direction.getComponent(normalAxis)) < 1 - 1e-8) continue;
    // Without a joint identity only a unique, tapped receiver is conclusive.
    if (!jointKey && !(direction.getComponent(normalAxis) * along > 0 ? other.tappingLeft : other.tappingRight)) continue;
    if (entry) return side;
    entry = normalAxis === 1 ? (along < 0 ? 'A' : 'C') : (along < 0 ? 'B' : 'D');
  }
  return entry ?? (jointKey && hole.drillTapLink?.reverseThrough ? oppositeDrillFace[side] : side);
}

// A contact highlight can include a partial overlap or a small gap. Require the actual
// end centre on the mating groove, and the whole end supported, before machining.
function locate(node: PhysicalConnectionNode, carrier: Item, branch: Item): Seat | null {
  const half = node.series === '2020' ? 10 : 15;
  const outward = new Vector3(node.branchEnd,0,0).applyQuaternion(rotation(branch));
  const inv = rotation(carrier).invert();
  const normal = outward.clone().applyQuaternion(inv);
  const end = new Vector3(...branch.position).addScaledVector(outward,branch.length! / 2)
    .sub(new Vector3(...carrier.position)).applyQuaternion(inv);
  const station = Math.round(end.x + carrier.length! / 2);
  const alongY = Math.abs(normal.y) > Math.abs(normal.z);
  const side = alongY ? (normal.y > 0 ? 'A' : 'C') : (normal.z > 0 ? 'B' : 'D');
  const expected = normal.clone().multiplyScalar(-half);
  expected.x = station - carrier.length! / 2;
  if (station < half || carrier.length! - station < half || end.distanceTo(expected) > tolerance
    || Math.abs(alongY ? end.z : end.y) > tolerance || Math.abs(normal.x) > 1e-6) return null;
  // For a cross, favour the width rail for the counterbore, then depth, then vertical.
  // At opposed ends install the lower post first, before the other one blocks access.
  const rank = Math.abs(outward.x) * 100 + Math.abs(outward.z) * 10 + outward.y + 0.1*outward.x + 0.01*outward.z;
  return {node,carrier,branch,station,side,rank,key:node.jointKey + ':DRILL-TAP'};
}

function usable(profile: Item) {
  return !profile.importedBomOnly && !profile.catalogPreviewOnly && !profile.sourceMesh && !profile.aPillarMilling
    && Number.isFinite(profile.length) && profile.length! >= 20 && profile.quantity === 1;
}

function compatible(seat: Seat, holes: DrillHole[], items: Item[]) {
  const { node, side, carrier, key } = seat;
  const same = holes.filter(h => axis(h.side) === axis(side));
  const original = same[0];
  if (node.installed.drill_tap.holes.some(h => h.profileId !== carrier.id || h.holeId !== original?.id)
    || same.length > 1 || holes.length - same.length > 1
    || (original?.jointKey && original.jointKey !== key)
    || holes.some(h => h.suppressAutoFastener || h.diameterMm !== undefined || h.type === 'threaded'
      || h.fastenerDirection === 'outward' || h.fastenerHead === 'flat_socket'
      || (h.physicalGrooveIndex ?? h.grooveIndex ?? 0) !== 0)
    || (original?.type === 'countersunk' && original.side !== side)) return false;
  if (!original) return true;
  const spec = findDiyScrewOrderSpec(node.series, headFor(original.type));
  const screws = items.filter(i => linked(i,carrier,original));
  return spec && (!original.fastenerHead || original.fastenerHead === headFor(original.type))
    && (!original.threadSize || original.threadSize === spec.threadSize)
    && (!original.fastenerLengthMm || original.fastenerLengthMm === spec.lengthMm)
    && screws.length <= 1 && (!screws.length || screws[0].screwHead === headFor(original.type));
}

const headFor = (type: DrillHole['type']) => type === 'through' ? 'button_socket' : 'socket_cylinder';
type Bore = 'countersunk' | 'through';
type Match = { seat: Seat; original?: DrillHole; type: Bore };

// One connection per transverse axis. All-through changes the fastener on
// every matched end, including lone T joints, without adding a second bore.
function matchStation(group: Seat[], items: Item[], mode: DrillTapScope['mode'],
  skip: (node: PhysicalConnectionNode, why: string) => void) {
  const { carrier, station } = group[0];
  const existing = (carrier.holes || []).filter(h => h.positionMm === station);
  const priority = (s: Seat) => s.rank + (existing.some(h => h.jointKey === s.key) ? 1000 :
    existing.some(h => !h.jointKey && h.side === s.side) ? 500 : 0);
  const matches: Match[] = [];
  let opposed = false;
  for (const seat of group.sort((a,b) => priority(b) - priority(a))) {
    const { node, side } = seat;
    if (matches.some(m => axis(m.seat.side) === axis(side))) {
      opposed = true;
      skip(node,'同轴已占用，请另选连接');
      continue;
    }
    if (!compatible(seat,existing,items)) {
      skip(node,'已有加工或螺丝冲突');
      continue;
    }
    const original = existing.find(h => axis(h.side) === axis(side));
    const cross = existing.find(h => axis(h.side) !== axis(side));
    const through = original ? original.type === 'through' : cross ? cross.type === 'countersunk'
      : group.some(s => s.side === oppositeDrillFace[side]);
    matches.push({seat, original, type:through ? 'through' : 'countersunk'});
  }
  if (mode === 'through') {
    for (const match of matches) match.type = 'through';
  } else if (matches.length === 1 && mode === 'mixed' && !opposed) {
    const one = matches[0];
    const other = existing.find(h => axis(h.side) !== axis(one.seat.side));
    if (!other) one.type = 'countersunk';
  } else if (matches.length === 2) {
    const [first, second] = matches;
    if (first.original && second.original && first.type === second.type) {
      // Preserve existing paired access holes on a normal rerun. Only an explicit
      // switch to mixed may change one into a directional counterbore.
      if (first.type === 'countersunk') {
        matches.forEach(m => skip(m.seat.node,'同处已有两个沉头孔'));
        matches.length = 0;
      } else if (mode === 'mixed') {
        first.type = 'countersunk';
      }
    } else if (!first.original && !second.original) {
      if (first.type === 'through' && second.type === 'through') first.type = 'countersunk';
      second.type = first.type === 'through' ? 'countersunk' : 'through';
    }
  }
  return { matches, opposed };
}

export function planAutoDrillTap(ctx: AssistantContext, scope: DrillTapScope): AssistantPlan {
  const { items, selectedIds, screw } = ctx;
  const byId = new Map(items.map(i => [i.id,i]));
  const labels = new Map(items.map((i,index) => [i.id,'#'+(index+1)]));
  const review: AssistantChoice[] = [];
  const groups = new Map<string,Seat[]>();
  const series = new Set<string>();
  const selected = new Set(selectedIds);
  if (scope.selected && !items.some(i => i.kind === 'profile' && selected.has(i.id))) return {message:'请先选择要连接的型材。'};
  if (!screw) return {message:'当前无法获取配套螺丝，画布未改动。'};
  const skip = (node: PhysicalConnectionNode, why: string) => {
    const { carrierProfileId:a, branchProfileId:b, carrierStationMm:mm } = node;
    review.push({label:labels.get(a)+' · '+mm+' mm → '+labels.get(b)+'　'+why, ids:[a,b]});
  };
  const nodes = scanPhysicalConnectionNodes(items).filter(n =>
    (!scope.series || n.series === scope.series) && (!scope.selected || n.profileIds.some(id => selected.has(id))));
  if (!nodes.length) return {message:'未找到可加工的直角接点。请检查型材是否贴紧并对准，支持 2020 接 2020、3030 接 3030。'};
  for (const node of nodes) {
    const carrier = byId.get(node.carrierProfileId)!;
    const branch = byId.get(node.branchProfileId)!;
    if (!usable(carrier) || !usable(branch)) { skip(node,'特殊型材或数量需核对'); continue; }
    if (node.installedMethods.some(m => m !== 'drill_tap') || node.unsupportedConnectionItemIds.length ||
      items.some(i => i.attachedEnd === profileEnd(node) && i.attachedProfileIds?.includes(branch.id))) {
      skip(node,'已有连接件'); continue;
    }
    const seat = locate(node,carrier,branch);
    if (!seat) { skip(node,'端面未贴紧或孔轴未对齐'); continue; }
    const key = carrier.id + ':' + seat.station;
    const group = groups.get(key) || [];
    group.push(seat);
    groups.set(key,group);
  }

  const extra: Item[] = [];
  let countersunk = 0, through = 0, tapped = 0, reused = 0, paired = 0, converted = 0, replaced = 0;
  let opposed = false, changed = false, totalThrough = 0;
  for (const group of groups.values()) {
    const result = matchStation(group,items,scope.mode,skip);
    opposed ||= result.opposed;
    for (const {seat, original, type} of result.matches) {
      const {node, side, key, branch, carrier, station} = seat;
      const host = byId.get(carrier.id)!;
      const target = byId.get(branch.id)!;
      const head = headFor(type);
      const spec = findDiyScrewOrderSpec(node.series,head);
      const existingScrew = original && items.find(i => linked(i,host,original));
      const convert = !!original && original.type !== type;
      if (!spec || (convert && existingScrew && !existingScrew.autoGenerated)) {
        skip(node,'配套螺丝需核对'); continue;
      }
      const tappedEnd = profileEnd(node);
      const tap = tappedEnd === 'left' ? 'tappingLeft' : 'tappingRight';
      const face = type === 'through' && original ? original.side : side;
      const hole: DrillHole = {
        ...(original || {id:ctx.id(),positionMm:station,grooveIndex:0,physicalGrooveIndex:0}),
        side:face, type, jointKey:key,
        ...(!original || convert ? {threadSize:spec.threadSize,fastenerHead:head,fastenerLengthMm:spec.lengthMm} : {}),
        ...(convert ? {fastenerSeat:undefined} : {}),
        drillTapLink:{
          tappedEnd, addedTapping:!target[tap], reusedHole:!!original, addedScrew:!existingScrew,
          ...original?.drillTapLink, reverseThrough:face !== side,
        },
      };
      if (!existingScrew || convert) {
        const fastener = screw(host,hole,items);
        if (!fastener) { skip(node,'未找到配套螺丝'); continue; }
        if (existingScrew) {
          byId.set(existingScrew.id,{...existingScrew, name:fastener.name, screwHead:head,
            position:fastener.position, rotation:fastener.rotation, height:fastener.height});
          replaced++;
        } else extra.push(fastener);
      }
      if (convert) converted++;
      else if (original) reused++;
      else if (type === 'through') through++;
      else countersunk++;
      if (original?.jointKey !== key || convert) {
        byId.set(host.id,{...host,holes:original ? host.holes!.map(h => h.id === original.id ? hole : h) : [...(host.holes || []),hole]});
        changed = true;
      }
      if (!target[tap]) { byId.set(target.id,{...target,[tap]:true}); tapped++; }
      series.add(node.series);
      if (type === 'through') totalThrough++;
      paired++;
    }
  }
  const title = scope.selected ? '选中型材及相接端' : scope.series ? scope.series+' 型材' : '整架';
  const rule = [series.has('2020') && '2020 端距 10 mm · M6',series.has('3030') && '3030 端距 15 mm · M8'].filter(Boolean).join('，');
  const pending = review.length ? '，另有 '+review.length+' 处待核对' : '';
  const advice = opposed ? '\n对顶处请先装打孔攻丝的一侧，另一侧需另选连接方式。' : '';
  const drillTap: DrillTapScope | undefined = paired ?
    {...scope, mode:scope.mode ?? (totalThrough === paired ? 'through' : 'mixed')} : undefined;
  const pattern = '沉头孔 '+(paired-totalThrough)+' 个，通孔 '+totalThrough+' 个';
  if (!changed && !tapped && !extra.length) return {
    message:(paired ? '已配齐 '+paired+' 处连接（'+pattern+'）' : '未找到可新增的连接')+pending+'。画布未改动。'+advice,
    choices:review, drillTap,
  };
  const replace = converted ? '\n已有 '+converted+' 个'+(scope.mode === 'through' ? '沉头孔将改为通孔' : '通孔将改为沉头孔')
    + (replaced ? '，更换 '+replaced+' 颗螺丝' : '')+'。' : '';
  return {
    items:[...items.map(i => byId.get(i.id)!), ...extra], requiresConfirm:true, confirmLabel:'确认打孔攻丝',
    message:title+' · 可配对 '+paired+' 处'+pending+'\n'+pattern+'。新增 '+(countersunk+through)+' 个，复用 '+reused+' 个。'+replace+
      '\n'+rule+'，中段按实际接点。\n补攻丝 '+tapped+' 端，补螺丝 '+extra.length+' 颗。'+
      (totalThrough===paired ? '全部配半圆头螺丝。' : '')+advice,
    drillTap, review,
  };
}

// Detach only the machining and fasteners introduced by this action. The legacy
// accessory editor can then handle its own joints without guessing our tapped end.
export function detachAssistantJoints(source: Item[], keys: ReadonlySet<string>): {count:number; items:Item[]} {
  const removedScrews = new Set<string>();
  const taps = new Map<string,Set<'left'|'right'>>();
  let count = 0;
  const next = source.map(item=>{
    if (item.kind!=='profile' || !item.holes?.some(h=>h.drillTapLink && h.jointKey && keys.has(h.jointKey))) return item;
    const holes = item.holes.flatMap(h=>{
      if (!h.drillTapLink || !h.jointKey || !keys.has(h.jointKey)) return [h];
      const {drillTapLink:link,jointKey,...original} = h;
      const branch = source.find(i=>i.kind==='profile' && [item.id,i.id].sort().join(':JOINT:')+':DRILL-TAP'===jointKey);
      if (!branch) return [h];
      count++;
      if (link.addedTapping) {
        const owned = taps.get(branch.id) || new Set();
        owned.add(link.tappedEnd);
        taps.set(branch.id,owned);
      }
      if (link.addedScrew) source.filter(s=>s.autoGenerated && linked(s,item,h)).forEach(s=>removedScrews.add(s.id));
      return link.reusedHole ? [original] : [];
    });
    return {...item,holes};
  });
  return {count,items:next.filter(i=>!removedScrews.has(i.id)).map(i=>{
    const ends = taps.get(i.id);
    if (!ends) return i;
    const clear = (end: 'left'|'right') => ends.has(end) &&
      !next.some(other=>other.attachedEnd===end && other.attachedProfileIds?.includes(i.id));
    return {...i,...(clear('left')?{tappingLeft:false}:{}),...(clear('right')?{tappingRight:false}:{})};
  })};
}
