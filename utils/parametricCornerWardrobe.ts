import type { DrillHole, ProfileSide } from '../types';
import {
  buildOpenWardrobeFrame, getWardrobeColumnLimit, getWardrobeStorageLayerLimit, MAX_FURNITURE_PROFILE_MM,
  WARDROBE_MIN_STORAGE_CLEARANCE_MM,
  type ParametricSceneItem, type ParametricTemplatePayload, type WardrobeFrameOption, type WardrobeEdgeOption,
} from './parametricFurniture';
import { buildShelfAssembly, detectShelfFrames } from './designerShelves';

export interface CornerWardrobeOptions {
  length: number;
  depth: number;
  height: number;
  mainDepth: number;
  returnDepth: number;
  mainColumns: number;
  returnColumns: number;
  side: 'left' | 'right';
  frame: WardrobeFrameOption;
  edgeOption?: WardrobeEdgeOption;
  shelfTops: number[];
}

const hasSealedFaces = (o: CornerWardrobeOptions) =>
  o.frame === '2047_2020' || (o.frame === '2040_2020' && o.edgeOption === 'sealed');

export function evenlySpacedShelfTops(height: number, count: number, frame: WardrobeFrameOption) {
  const base = frame === '3030' ? 30 : 20;
  return Array.from({ length: count }, (_, i) => Math.round(base + (height - base) * (i + 1) / (count + 1)));
}

export const CORNER_DEFAULTS: CornerWardrobeOptions = {
  length: 1540, depth: 1500, height: 2280, mainDepth: 440, returnDepth: 500,
  mainColumns: 1, returnColumns: 1, side: 'right', frame: '2020',
  shelfTops: evenlySpacedShelfTops(2280, 3, '2020'),
};

export const CORNER_MIN_DEPTH_MM = 180;
export const cornerReturnLength = (options: CornerWardrobeOptions) =>
  options.depth - options.mainDepth;

export type CornerIssue = 'dimensions' | 'return' | 'columns' | 'levels' | 'board_size' | 'frame';
export type CornerPlan = { payload: ParametricTemplatePayload; error?: never } | { error: CornerIssue; payload?: never };

type Point = [number, number, number];
type Member = ParametricSceneItem;

// Leave the inner T joint clear of an opposing depth rail. When a divider
// would occupy that station, move it only as far as the adjacent bays allow.
// 3030 uses a post instead and can share an existing divider at that location.
function dividerStations(o: CornerWardrobeOptions, innerX: number, size: number) {
  const start = (size - o.length) / 2;
  const xs = Array.from({ length: o.mainColumns + 1 }, (_, i) =>
    start + Math.round(i * (o.length - size) / o.mainColumns));
  const minPitch = size === 30 ? 90 : 80;
  const clearance = size === 30 ? minPitch : 40;
  const i = xs.findIndex(x => Math.abs(x - innerX) < clearance);
  if (i < 0) return xs;
  const choices = size === 30 ? [innerX] : [innerX - clearance, innerX + clearance];
  for (const x of choices.sort((a,b) => Math.abs(a - xs[i]) - Math.abs(b - xs[i]))) {
    const next = xs.slice();
    next[i] = x;
    for (let j = i - 1; j >= 0; j--) next[j] = Math.min(next[j], next[j+1] - minPitch);
    for (let j = i + 1; j < xs.length; j++) next[j] = Math.max(next[j], next[j-1] + minPitch);
    if (next[0] === start && next[o.mainColumns] === -start) return next;
  }
}

function buildCornerFrame(o: CornerWardrobeOptions, tops: number[]) {
  const is30 = o.frame === '3030';
  const is2047 = o.frame === '2047_2020';
  const sealed = hasSealedFaces(o);
  const size = is30 ? 30 : 20, half = size / 2;
  const postWidth = is2047 ? 47 : o.frame === '2040_2020' ? 40 : size;
  // A cap covers the outer 20 mm of a wide post. The next bore is
  // 10 mm (2040) or 17 mm (2047) from the adjoining rail's cut end.
  const portInset = is2047 ? 17 : 10;
  const sign = o.side === 'right' ? 1 : -1;
  const outside = sign * o.length / 2;
  const outerX = outside - sign * half;
  const innerX = outside - sign * (o.returnDepth - half);
  const join = o.mainDepth - o.depth / 2;
  const frontZ = join - half;
  const endZ = o.depth / 2;
  const xs = dividerStations(o, innerX, size);
  if (!xs) return;
  const items = buildOpenWardrobeFrame(o.length, o.mainDepth, o.height, o.mainColumns, o.frame, o.shelfTops, xs, o.edgeOption);
  const profiles = items.filter(i => i.kind === 'profile');
  for (const item of items) {
    item.position[2] -= cornerReturnLength(o) / 2;
    if (item.kind === 'profile' && item.position[2] === frontZ && item.rotation[2] === 0 && item.rotation[1] === 0)
      item.wardrobeFrontSetbackMm = 0;
  }
  const mainFront = profiles.filter(p => p.wardrobeFrontSetbackMm === 0);
  const outerPost = profiles.find(p => p.position[0] === outerX && p.position[2] === join - postWidth/2 && p.rotation[2] === 90)!;
  // Turn a wide corner post with the return. Its open slots serve both arms
  // and the closed A face of 2047 or 2040-N1-20 stays outside the L.
  const postX = (outer: boolean) => outer ? outside - sign * postWidth/2 : innerX + sign * (postWidth-size)/2;
  const postRotation = (outer: boolean): Point => [0, 0, (outer ? -sign : sign) * 90];
  outerPost.position = [postX(true), outerPost.position[1], frontZ];
  outerPost.rotation = postRotation(true);
  outerPost.remark = 'L型八百库 · 外角共用立柱';
  const zs = Array.from({length: o.returnColumns}, (_,i) =>
    frontZ + Math.round((i+1) * cornerReturnLength(o) / o.returnColumns));
  let serial = 0;
  const id = (kind: string) => 'wardrobe-' + (is30 ? '3030-' : '') + 'corner-' + kind + '-' + ++serial;
  const add = (part: Member) => { items.push(part); return part; };
  const post = (outer: boolean, z: number) => add({
    ...outerPost, id: id('post'), position: [postX(outer), outerPost.position[1], z],
    rotation: postRotation(outer), holes: [], remark: 'L型八百库 · 转角段立柱',
  });
  const outerPosts = [outerPost, ...zs.map(z => post(true, z))];
  const innerPosts = zs.map(z => post(false, z));
  if (is30 && !xs.includes(innerX)) post(false, frontZ);

  const drill = (profile: Member, positionMm: number, side: ProfileSide, type: DrillHole['type'], flat = false) => {
    (profile.holes ??= []).push({
      id: id('hole'), positionMm, side, type, grooveIndex: 0, physicalGrooveIndex: 0,
      ...(flat ? {fastenerHead: 'flat_socket' as const, fastenerLengthMm: 8, fastenerDirection: 'outward' as const, threadSize: 'M6' as const} : {}),
    });
  };
  // The 3030 pipeline chooses actual bracket seats after boards are installed.
  const bracket = (rail: Member, upright: Member) => {
    if (is30) return;
    const attachedProfileIds = [rail.id, upright.id];
    add({ id: id('bracket'), kind: 'connector', name: 'No.1 corner bracket', colorId: 'natural', quantity: 1,
      position: [0,rail.position[1],0], rotation: [0,0,0], width: 20, height: 20, thickness: 3.2,
      autoGenerated: true, lockedPosition: true, accessoryPrice: 1, accessoryProfileSize: '2020',
      attachedProfileIds, attachmentKey: attachedProfileIds.slice().sort().join(':JOINT:'), remark: '转角段横梁与立柱连接 · 1号角码' });
  };
  for (const top of tops) {
    const y = top - half;
    const cap = !is30 && (top === o.height || (top === size && !is2047));
    const vertical = top === o.height ? 'A' : 'C';
    const level = top === o.height ? 'top' : top === size ? 'bottom' : 'storage';
    const fronts = mainFront.filter(p => p.position[1] === y);
    const edge = fronts.find(p => sign * (outerX - p.position[0]) <= p.length!/2 + half)!;
    const depthRail = profiles.find(p => p.position[0] === outerX && p.position[1] === y && p.rotation[1] === 90 && p.rotation[2] === 0)!;
    const rail = (position: Point, rotation: Point, length: number, closed = false) => {
      const variantId = is30 ? '3030' : closed ? '2020-N1' : '2020';
      return add({ id: id('rail'), kind:'profile', name: variantId, variantId, length, position, rotation,
        quantity:1, colorId:'natural', holes: [], tappingLeft: cap, tappingRight: cap,
        cabinetFrameLevel: level, remark: 'L型八百库 · 转角段' });
    };
    // The rail crossing the elbow also forms the visible front of the main
    // bay. Preserve its factory N1 face, even on the continuous cap rails.
    // Only segments wholly behind the return need both slots on sealed 2040.
    for (const p of fronts) {
      if (sign * (p.position[0] - innerX) + p.length!/2 < 0) continue;
      if (sealed && !is2047 && sign * (p.position[0] - innerX) < p.length!/2) {
        p.remark = 'L型八百库 · 主段前梁与转角共用，2020-N1 封闭A面朝前';
        continue;
      }
      if (sealed) {
        p.name = p.variantId = '2020';
        p.rotation = [0,0,0];
        p.holes?.forEach(h => { h.side = vertical; });
      }
      p.remark = 'L型八百库 · 转角共用横梁';
    }
    if (cap) {
      // Run the outside rail straight through the elbow. A pair of opposing
      // screws into two depth rails would otherwise occupy the same bore.
      const start = edge.position[0] - edge.length!/2;
      edge.holes = edge.holes!.filter(h => start + h.positionMm !== outerX);
      if (sign < 0) edge.holes.forEach(h => { h.positionMm -= size; });
      edge.position[0] -= sign * half;
      edge.length = edge.length! - size;
      const entry = edge.variantId === '2020-N1' ? (top === o.height ? 'D' : 'B') : vertical;
      if (postWidth > size) drill(edge, sign > 0 ? edge.length! - portInset : portInset, entry, 'countersunk');
    } else if (postWidth > size) {
      const extra = postWidth - size;
      edge.position[0] -= sign * extra/2;
      edge.length = edge.length! - extra;
      depthRail.position[2] += extra/2;
      depthRail.length = depthRail.length! + extra;
    }

    const host = fronts.find(p => Math.abs(p.position[0] - innerX) < p.length!/2);
    if (is30 && host) {
      // An extra post at the re-entrant corner splits only the front rail,
      // not the main shelf. Adjacent rails share that one upright.
      const lo = host.position[0] - host.length!/2, hi = host.position[0] + host.length!/2;
      host.length = innerX - half - lo;
      host.position[0] = lo + host.length/2;
      add({...host, id: id('rail'), holes: [], length: hi - innerX - half, position: [(innerX + half + hi)/2, y, frontZ]});
    } else if (!is30) {
      if (!host) return;
      // Both entries face world -Z. On N1 the exit is hidden under the
      // tapped end of the return rail, never on an exposed part of the trim.
      const entry = host.variantId === '2020-N1' ? 'C' : 'D';
      drill(host, innerX - host.position[0] + host.length!/2, entry, 'countersunk');
      host.remark += ` · 内角${entry}面沉头孔接纵梁端面攻丝`;
    }

    for (const [i,z] of zs.entries()) {
      const gap = cap ? size : postWidth;
      const cross = rail([(innerX + outerX)/2, y, z], [0,0,0], o.returnDepth - 2*gap);
      if (cap && postWidth > size) {
        drill(cross, portInset, vertical, 'countersunk');
        drill(cross, cross.length! - portInset, vertical, 'countersunk');
      } else if (!cap) {
        bracket(cross, innerPosts[i]);
        bracket(cross, outerPosts[i+1]);
      }
    }

    for (const outer of [false, true]) {
      const x = outer ? outerX : innerX;
      const outward = outer ? sign : -sign;
      // Local +X follows world +Z. A sealed face points away from the board.
      const rotation: Point = sealed ? [-90*outward, 0, -90*outward] : [0,-90,0];
      if (cap) {
        const start = outer ? -endZ + size : join;
        // In the rotated N1 section, B/D carry the top and bottom fasteners.
        const entry = sealed ? ((outward > 0) === (top === o.height) ? 'B' : 'D') : vertical;
        const long = outer ? depthRail : rail([x,y,(start+endZ)/2], rotation, endZ-start, sealed);
        if (outer) {
          long.rotation = rotation;
          long.position[2] = (start+endZ)/2;
          long.length = endZ-start;
          long.holes = [];
          long.remark = 'L型八百库 · 外侧通长纵梁';
          if (sealed) long.name = long.variantId = '2020-N1';
          if (postWidth > size) drill(long, portInset, entry, 'countersunk');
        } else {
          long.wardrobeFrontSetbackMm = 0;
          long.remark = 'L型八百库 · 内角纵梁起端攻M6';
        }
        for (const z of outer ? [frontZ, ...zs] : zs) {
          const station = z - start;
          drill(long, station, entry, postWidth === size ? 'through' : 'countersunk');
          if (sealed) continue;
          const side = outward > 0 ? 'D' : 'B';
          if (postWidth === size) drill(long, station, side, 'countersunk');
          else drill(long, station, side === 'B' ? 'D' : 'B', 'through', true);
        }
      } else {
        for (const [i,z] of zs.entries()) {
          const start = i ? zs[i-1] + half : join;
          const length = z - half - start;
          const long = rail([x,y,start + length/2], rotation, length, sealed);
          if (!outer) long.wardrobeFrontSetbackMm = 0;
          if (is30) continue;
          if (!outer && i === 0) {
            long.tappingLeft = true;
            long.remark = 'L型八百库 · 内角纵梁起端攻M6';
          } else bracket(long, outer ? outerPosts[i] : innerPosts[i-1]);
          bracket(long, outer ? outerPosts[i+1] : innerPosts[i]);
        }
      }
    }
  }
  return items;
}

export function planCornerWardrobe(options: CornerWardrobeOptions): CornerPlan {
  const { length, depth, height, mainDepth, returnDepth, mainColumns, returnColumns, frame, shelfTops } = options;
  const returnLength = cornerReturnLength(options);
  if (![length, depth, height, mainDepth, returnDepth].every(n => Number.isInteger(n)
    && n >= CORNER_MIN_DEPTH_MM && n <= MAX_FURNITURE_PROFILE_MM)) return { error: 'dimensions' };
  if (returnLength < CORNER_MIN_DEPTH_MM || length - returnDepth < CORNER_MIN_DEPTH_MM) return { error: 'return' };
  if (!Number.isInteger(mainColumns) || !Number.isInteger(returnColumns) || mainColumns < 1 || returnColumns < 1
    || mainColumns > getWardrobeColumnLimit(length, frame) || returnColumns > getWardrobeColumnLimit(returnLength, frame)) return { error: 'columns' };
  const size = frame === '3030' ? 30 : 20;
  const thickness = frame === '3030' ? 18 : 12;
  const tops = [size, ...shelfTops, height];
  if (shelfTops.length > getWardrobeStorageLayerLimit(height)
    || tops.some((top, i) => !Number.isInteger(top) || (i > 0 && top - tops[i - 1] < WARDROBE_MIN_STORAGE_CLEARANCE_MM))) return { error: 'levels' };

  const items = buildCornerFrame(options, tops);
  if (!items) return { error: 'columns' };
  // Identify the bays on the assembled L. Both boards must reference the same
  // real member at the elbow, also when the customer removes and refits one.
  const frames = detectShelfFrames(items);
  const expected = mainColumns + returnColumns;
  if (frames.length !== expected * tops.length
    || tops.some(y => frames.filter(f => f.topY === y).length !== expected)) return { error: 'frame' };
  let serial = 0;
  for (const bay of frames) {
    const assembly = buildShelfAssembly(bay, { mode: 'inset', thickness, id: () => 'wardrobe-l-shelf-' + ++serial });
    if (assembly.error === 'support_span') return { error: 'columns' };
    if (assembly.error) return { error: assembly.error === 'board_size' ? 'board_size' : 'frame' };
    items.push(...assembly.items as ParametricSceneItem[]);
  }
  const summary = {
    layout: 'corner', returnSide: options.side, mainDepthMm: mainDepth, returnDepthMm: returnDepth,
    returnLengthMm: returnLength, jointGapMm: 0, cornerConnection: 'shared', lengthMm: length, widthMm: depth, heightMm: height,
    mainColumns, returnColumns, columns: mainColumns + returnColumns, storageLayers: shelfTops.length,
    shelfTopsMm: shelfTops.join(', '), bottomBoard: 1, panelThicknessMm: thickness,
    frameOption: frame, edgeOption: hasSealedFaces(options) ? 'sealed' : 'open', baseOption: 'none',
    profileCount: items.filter(item => item.kind === 'profile').length,
    shelfBoardCount: items.filter(item => item.kind === 'marine_board').length,
    boardShelfSupportCount: items.filter(item => item.kind === 'shelf_support').length,
  };
  const payload: ParametricTemplatePayload = {
    schemaVersion: 1, source: 'wardrobe', createdAt: new Date().toISOString(), summary, items,
    finishedFurniture: { category: 'finished_furniture', source: 'wardrobe', productId: 'p8', pricingModel: 'component_total', parameters: summary },
  };
  return { payload };
}
