import {
  LightEuler as Euler,
  LightMathUtils as MathUtils,
  LightMatrix4 as Matrix4,
  LightQuaternion as Quaternion,
  LightVector3 as Vector3,
} from './lightMath3d';
import type { DIYSceneItem } from './stoolDesignerEngine';
import { adjustCapCut } from './designerEndCaps';
import { BOARD_PRODUCT_RULES } from '../data/boardProductRules';
import { WARDROBE_12MM_BOARD_SUPPORT_PRICE, WARDROBE_18MM_BOARD_SUPPORT_PRICE } from './parametricFurniture';
import { createNo3ShelfBracket } from './designerShelfBracketModel';
import { getProfileVisualGrooveCount } from './profileMachining';
import { panelCut, planMarineSplit, withinMarineSheet, type PanelCut, type PanelSplit } from './marinePanelSplit';
import { boardPatternPatch, designerPegGeometryError, sidePegPattern } from './designerPegboard';
import { boardCutoutBoardGeometryKey, boardCutoutSourceGeometryKey, readBoardCutouts } from './boardCutouts';

export type ShelfSceneItem = DIYSceneItem & { installationKit?: boolean; wardrobeFrontSetbackMm?: number };
export type ShelfMode = 'full' | 'inset';
type Side = 'left' | 'right' | 'back' | 'front';
type Point = [number, number, number];
type Bounds = { min: [number, number, number]; max: [number, number, number] };
type Obstacle = Bounds & { post?: ShelfSceneItem; bracket?: boolean; board?: ShelfSceneItem };
type ShelfRect = { left: number; right: number; front: number; back: number };
type RailMember = { item: ShelfSceneItem; bounds: Bounds; canMount: boolean };
type Rail = { item: ShelfSceneItem; bounds: Bounds; axis: 'x' | 'z'; topY: number; series: '2020' | '3030'; members: RailMember[] };
type MountSegment = { profileId: string; start: number; end: number };
export interface ShelfFrame {
  key: string;
  /** Vertical panels use the same frame coordinates, with +Y outward and +Z up. */
  side?: Side;
  /** First four are left/right/front/back representatives; remaining IDs are real boundary segments/posts. */
  profileIds: string[];
  /** Dividers locate the spanning board without becoming fitting hosts. */
  dividerIds?: string[];
  /** Actual horizontal mounting spans for left/right/front/back, never a fictitious merged host. */
  mountSegments?: MountSegment[][];
  /** Shared physical boundary identity, independent of which segment hosts a fitting. */
  boundaryKeys?: string[];
  outer: ShelfRect;
  /** Full overlay shares the centre of an internal divider with its neighbour. */
  cover?: ShelfRect;
  inner: ShelfRect;
  /** A horizontal overlay covers the slot on this opening's bottom rail. */
  bottomRailCovered?: boolean;
  /** The return shares the smooth face of the main front rail at an L corner. */
  sealedCornerBack?: boolean;
  topY: number;
  series: '2020' | '3030';
  occupied: boolean;
  /** Other profiles are checked against each proposed board, not just the frame. */
  obstructions: Obstacle[];
  /** Only the automatic inset panels on this plane and their own supports. */
  replacement?: { boards: ShelfSceneItem[]; ids: string[] };
}
export type PanelThickness = typeof BOARD_PRODUCT_RULES.marineBoard.selectableThicknessesMm[number];
export interface ShelfOptions { mode: ShelfMode; thickness: PanelThickness; colorId?: string; sidePattern?: 'ikea' | 'round' }
export interface ShelfPlan {
  width: number; height: number; boardY: number; hardwareCount: number; error?: string; split?: PanelSplit;
  reliefs?: Obstacle[];
}

const PREFIX = 'PANEL:AUTO-SHELF:';
const EPS = 0.05;
const panelSide = (board: ShelfSceneItem) => board.attachmentKey?.match(/^PANEL:AUTO-SHELF:(?:inset|full):side-(left|right|back|front):/)?.[1];
const isOverlayShelf = (item: ShelfSceneItem) => item.kind === 'marine_board'
  && !!item.attachmentKey?.startsWith(`${PREFIX}full:`) && !panelSide(item);
const overlaps = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0) > EPS;
const axesFor = (item: ShelfSceneItem) => {
  const q = new Quaternion().setFromEuler(new Euler(...item.rotation.map(v => v * Math.PI / 180) as [number, number, number]));
  return [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)].map(axis => axis.applyQuaternion(q));
};
const boundsFor = (item: ShelfSceneItem, sizes: [number, number, number]): Bounds => {
  const axes = axesFor(item);
  const extents = [0, 1, 2].map(axis => axes.reduce((sum, direction, i) => sum + Math.abs(direction.getComponent(axis)) * sizes[i] / 2, 0));
  return {
    min: item.position.map((v, i) => Number((v - extents[i]).toFixed(6)) || 0) as Bounds['min'],
    max: item.position.map((v, i) => Number((v + extents[i]).toFixed(6)) || 0) as Bounds['max'],
  };
};
const profileBounds = (item: ShelfSceneItem): Bounds | null => {
  const match = item.variantId?.match(/^(\d{2})(\d{2})(?:$|[-R])/);
  if (!match || !item.length || !Number.isFinite(item.length)) return null;
  // Shelf and side-panel frames span the complete member, including both caps.
  const frame = item.autoCapTrim?.length ? adjustCapCut(item, item.autoCapTrim, true) : item;
  return boundsFor(frame, [frame.length!, Number(match[2]), Number(match[1])]);
};
const railFor = (item: ShelfSceneItem, side?: Side): Rail | null => {
  // N1 is checked against the actual bay's inward-facing slot below. The same
  // rail may expose an open slot to one bay and its sealed face to the next.
  if (item.kind !== 'profile' || item.sourceMesh) return null;
  const axis = axesFor(item)[0];
  const orientation = Math.abs(axis.x) > 0.999999 ? 'x' : Math.abs(axis.z) > 0.999999 ? 'z' : null;
  if (!orientation) return null;
  const widePost = side && orientation === 'z' && ['2040', '2040-N1-20', '2047'].includes(item.variantId || '');
  if (!widePost && !['2020', '3030', '2020-N1', '3030-N1'].includes(item.variantId || '')) return null;
  // A square rotated about its length by 45 degrees has no horizontal seating face.
  if (axesFor(item).some(a => Math.max(Math.abs(a.x), Math.abs(a.y), Math.abs(a.z)) < 0.999999)) return null;
  const bounds = profileBounds(item);
  return bounds ? { item, bounds, axis: orientation, topY: bounds.max[1], series: item.variantId!.startsWith('3030') ? '3030' : '2020', members: [{ item, bounds, canMount: true }] } : null;
};

const inwardSlotOpen = (item: ShelfSceneItem, role: number) => {
  if (!item.variantId?.includes('-N1') && item.variantId !== '2047') return true;
  // Role order: left (+X), right (-X), front (-Z), back (+Z).
  const axis = role < 2 ? 0 : 2;
  const sign = role === 0 || role === 3 ? 1 : -1;
  const [, localY, localZ] = axesFor(item);
  const y = sign * localY.getComponent(axis), z = sign * localZ.getComponent(axis);
  const side = Math.abs(y) > 0.999999 ? (y > 0 ? 'A' : 'C') : (z > 0 ? 'B' : 'D');
  return getProfileVisualGrooveCount(item.variantId, side) > 0;
};

/** Join collinear rails only across physically filled intervals, including an intervening upright. */
const continuousBoundaries = (items: ShelfSceneItem[], rails: Rail[], fullSide: boolean): Rail[] => {
  const groups = new Map<string, Rail[]>();
  rails.forEach(rail => {
    const lateral = rail.axis === 'x' ? 2 : 0;
    const key = [rail.axis, rail.series, rail.topY, rail.bounds.min[lateral], rail.bounds.max[lateral]].join(':');
    groups.set(key, [...(groups.get(key) || []), rail]);
  });
  const result: Rail[] = [];
  for (const group of groups.values()) {
    const seed = group[0], along = seed.axis === 'x' ? 0 : 2, lateral = along === 0 ? 2 : 0;
    const members: RailMember[] = group.flatMap(rail => rail.members);
    // In a stacked frame, two aligned posts can butt against opposite sides
    // of a through rail. The rail closes the gap but cannot host a post bracket.
    if (fullSide && seed.axis === 'z') {
      for (const rail of rails) {
        if (rail.axis === 'x' && Math.abs(rail.topY - seed.topY) <= EPS && rail.series === seed.series
          && rail.bounds.min[0] <= seed.bounds.min[0] + EPS && rail.bounds.max[0] >= seed.bounds.max[0] - EPS) {
          members.push({ item: rail.item, bounds: rail.bounds, canMount: false });
        }
      }
    }
    for (const item of items) {
      if (item.kind !== 'profile' || item.sourceMesh || Math.abs(axesFor(item)[0].y) < 0.999999) continue;
      const bounds = profileBounds(item);
      if (!bounds || bounds.min[1] > seed.bounds.min[1] + EPS || bounds.max[1] < seed.topY - EPS) continue;
      // A 2040/2047 divider can close a 20 mm shared rail on its flush
      // outside edge. Only count solid coverage, never mount onto the post.
      const minOffset = bounds.min[lateral] - seed.bounds.min[lateral];
      const maxOffset = bounds.max[lateral] - seed.bounds.max[lateral];
      const flushWidePost = !fullSide && ['2040', '2040-N1-20', '2047'].includes(item.variantId || '')
        && minOffset <= EPS && maxOffset >= -EPS
        && (Math.abs(minOffset) <= EPS || Math.abs(maxOffset) <= EPS);
      if (!flushWidePost && (Math.abs(minOffset) > EPS || Math.abs(maxOffset) > EPS)) continue;
      members.push({ item, bounds, canMount: false });
    }
    members.sort((a, b) => a.bounds.min[along] - b.bounds.min[along] || a.item.id.localeCompare(b.item.id));
    const components: RailMember[][] = [];
    let end = -Infinity;
    for (const member of members) {
      if (!components.length || member.bounds.min[along] > end + EPS) {
        components.push([]);
        end = -Infinity;
      }
      components[components.length - 1].push(member);
      end = Math.max(end, member.bounds.max[along]);
    }
    for (const component of components) {
      const primary = component.find(member => member.canMount);
      if (!primary) continue;
      const bounds: Bounds = { min: [...seed.bounds.min], max: [...seed.bounds.max] };
      bounds.min[along] = Math.min(...component.map(member => member.bounds.min[along]));
      bounds.max[along] = Math.max(...component.map(member => member.bounds.max[along]));
      result.push({ ...seed, item: primary.item, bounds, members: component });
    }
  }
  return result;
};
const frameId = (ids: string[]) => ids.slice().sort().join(':');
const sameIds = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every(id => b.includes(id));
const edgeKey = (frame: ShelfFrame, role: number) => frame.boundaryKeys?.[role] || frame.profileIds[role];

const directions: Record<Side, Point> = {
  left: [-1, 0, 0], right: [1, 0, 0], back: [0, 0, -1], front: [0, 0, 1],
};

// Rigid rotations keep the original section, sealed faces and hardware handedness.
// Only geometry used by the detector is projected. Scene items are never mutated.
function panelRotation(side: Side) {
  const normal = new Vector3(...directions[side]);
  const up = new Vector3(0, 1, 0);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(normal.clone().cross(up), normal, up));
}
function rotatePart(item: ShelfSceneItem, q: Quaternion): ShelfSceneItem {
  const round = (v: number) => Number(v.toFixed(8)) || 0;
  const orientation = new Quaternion().setFromEuler(new Euler(...item.rotation.map(MathUtils.degToRad) as Point));
  const angles = new Euler().setFromQuaternion(orientation.premultiply(q));
  return {
    ...item,
    position: new Vector3(...item.position).applyQuaternion(q).toArray().map(round) as Point,
    rotation: [angles.x, angles.y, angles.z].map(a => {
      const degrees = MathUtils.radToDeg(a);
      const orthogonal = Math.round(degrees / 90) * 90;
      return round(Math.abs(degrees - orthogonal) < 0.00001 ? orthogonal : degrees);
    }) as Point,
  };
}

const boardKinds = new Set(['marine_board', 'plate', 'pegboard', 'cabinet_door']);
export function detectShelfFrames(items: ShelfSceneItem[], preferredIds?: ReadonlySet<string>, mode: ShelfMode = 'inset'): ShelfFrame[] {
  if (mode === 'inset') return detectPanelFrames(items, preferredIds);
  // Resolve the *whole* plane before applying selection. Picking a rail in
  // one bay must not bring back the old seam down the shared divider.
  const bays = detectPanelFrames(items);
  const preferred = new Set(items.filter(i => i.kind === 'profile' && preferredIds?.has(i.id)).map(i => i.id));
  return overlayFrames(bays, items).filter(frame => {
    const ids = [...frame.profileIds, ...(frame.dividerIds || [])];
    if (preferred.size < 4) return !preferred.size || ids.some(id => preferred.has(id));
    return frame.profileIds.every(id => preferred.has(id)) || bays.some(bay => bay.profileIds.every(id => preferred.has(id) && ids.includes(id)));
  });
}

export function detectSideFrames(items: ShelfSceneItem[], preferredIds?: ReadonlySet<string>, mode: ShelfMode = 'full', includeFront = false): ShelfFrame[] {
  const solids = items.filter(item => item.kind === 'profile' || boardKinds.has(item.kind));
  return (Object.keys(directions) as Side[]).flatMap(side => {
    // +Z can be the exposed end of an L-shaped return. Require an explicit
    // horizontal rail selection unless restoring attachments or fitting that end.
    if (side === 'front' && !includeFront && !preferredIds?.size) return [];
    const project = panelRotation(side).invert();
    const local = solids.map(item => rotatePart(item, project));
    const frames = detectPanelFrames(local, preferredIds, side, mode === 'full');
    if (side !== 'front' || includeFront) return frames;
    const selected = (id: string) => preferredIds?.has(id);
    return frames.filter(frame => frame.mountSegments?.slice(2).some(edge => edge.some(segment => selected(segment.profileId)))
      || frame.dividerIds?.some(selected));
  });
}

/** Merge collinear per-column side/back bays into one spanning overlay per face.
 * Used by the light-custom flow so a multi-column cabinet gets a single whole
 * board instead of one piece per column. Only collinear runs sharing a real
 * boundary rail are joined; perpendicular L-corner arms keep their own panels. */
export function mergeSideOverlays(frames: ShelfFrame[]): ShelfFrame[] {
  const bySide = new Map<string, ShelfFrame[]>();
  for (const frame of frames) {
    const key = frame.side || 'shelf';
    bySide.set(key, [...(bySide.get(key) || []), frame]);
  }
  return [...bySide.entries()].flatMap(([side, group]) => {
    for (const across of [true, false]) {
      for (let i = 0; i < group.length; i += 1) {
        for (let j = i + 1; j < group.length; j += 1) {
          const joined = joinOverlay(group[i], group[j], across);
          if (!joined) continue;
          group[i] = joined;
          group.splice(j--, 1);
        }
      }
    }
    return group.map(frame => ({
      ...frame,
      side: side as Side,
      key: `side-${side}:${frame.key.replace(/^side-(?:left|right|back|front):/, '')}`,
    }));
  });
}

/** Inset boards need each clear bay. Overlays can span all levels between the same posts. */
function detectPanelFrames(items: ShelfSceneItem[], preferredIds?: ReadonlySet<string>, side?: Side, fullSide = false): ShelfFrame[] {
  const preferredProfiles = new Set(items.filter(item => item.kind === 'profile' && preferredIds?.has(item.id)).map(item => item.id));
  const rails = continuousBoundaries(items, items.map(item => railFor(item, side)).filter((r): r is Rail => !!r), fullSide);
  const profiles = items.filter(item => item.kind === 'profile').flatMap(item => {
    const box = profileBounds(item);
    const transverse = Math.abs(axesFor(item)[0].y) > 0.999999;
    if (!side && transverse && box && !item.sourceMesh) (box as Obstacle).post = item;
    return box ? [{ id: item.id, box, transverse }] : [];
  });
  const boards = items.filter(item => boardKinds.has(item.kind) && item.width && item.height && item.thickness)
    .map(item => ({ item, box: { ...boundsFor(item, [item.width!, item.height!, item.thickness!]), board: item } }));
  const cross = rails.filter(r => r.axis === 'x').sort((a, b) => a.bounds.min[2] - b.bounds.min[2]);
  const sides = rails.filter(r => r.axis === 'z').sort((a, b) => a.bounds.min[0] - b.bounds.min[0]);
  const frames: ShelfFrame[] = [];
  // Start at the lowest and highest crossbars. Only suppress nested spans
  // once a complete external rectangle has passed every frame check.
  const coveredUntil = new Map<Rail, Map<Rail, number>>();
  for (let b = 0; b < cross.length; b++) for (let f = cross.length - 1; f > b; f--) {
    const back = cross[b], front = cross[f];
    if (Math.abs(back.topY - front.topY) > EPS || back.series !== front.series) continue;
    const near = sides.filter(s => s.series === back.series && Math.abs(s.topY - back.topY) <= EPS
      && s.bounds.min[2] <= back.bounds.max[2] + EPS && s.bounds.max[2] >= front.bounds.min[2] - EPS);
    for (let l = 0; l < near.length; l++) for (let r = l + 1; r < near.length; r++) {
      const left = near[l], right = near[r];
      if (fullSide && (coveredUntil.get(left)?.get(right) ?? -Infinity) >= front.bounds.max[2] - EPS) continue;
      const inner = { left: left.bounds.max[0], right: right.bounds.min[0], back: back.bounds.max[2], front: front.bounds.min[2] };
      if (inner.right - inner.left < 38 || inner.front - inner.back < 38) continue;
      if (![back, front].every(rail => rail.bounds.min[0] <= inner.left + EPS && rail.bounds.max[0] >= inner.right - EPS)) continue;
      if ([back, front].some(a => [left, right].some(b => a.members.some(am => am.canMount && b.members.some(bm => bm.canMount
        && [0, 1, 2].every(axis => overlaps(am.bounds.min[axis], am.bounds.max[axis], bm.bounds.min[axis], bm.bounds.max[axis]))))))) continue;
      // Include a divider touching the inner face. Two cabinets meeting at a
      // corner can have two adjacent rails; only the nearer one bounds the bay.
      if (rails.some(rail => ![left, right, front, back].includes(rail)
        && Math.abs(rail.topY - back.topY) <= EPS
        && (rail.axis === 'x'
          ? !fullSide && rail.bounds.min[2] >= inner.back - EPS && rail.bounds.max[2] <= inner.front + EPS
            && rail.bounds.min[0] <= inner.left + EPS && rail.bounds.max[0] >= inner.right - EPS
          : rail.bounds.min[0] >= inner.left - EPS && rail.bounds.max[0] <= inner.right + EPS
            && rail.bounds.min[2] <= inner.back + EPS && rail.bounds.max[2] >= inner.front - EPS))) continue;
      const edges = [left, right, front, back];
      const relevantMembers = edges.map(edge => {
        const along = edge.axis === 'x' ? 0 : 2;
        const start = along === 0 ? inner.left : inner.back, end = along === 0 ? inner.right : inner.front;
        return edge.members.filter(member => overlaps(member.bounds.min[along], member.bounds.max[along], start, end));
      });
      if (relevantMembers.some(members => !members.some(member => member.canMount))) continue;
      // Parametric wardrobe openings remain reserved for doors, including a local
      // front along X, identified by its front rail (including a flush 0 mm).
      if (side && relevantMembers.slice(2).some(edge => edge.some(member =>
        member.canMount && member.item.wardrobeFrontSetbackMm != null))) continue;
      // A return's back edge is also the main front. Only allow this closed
      // seat where the two perpendicular wardrobe fronts actually meet.
      const sealedCornerBack = !side && relevantMembers.slice(0, 2).some(edge =>
        edge.some(m => m.canMount && m.item.wardrobeFrontSetbackMm === 0))
        && relevantMembers[3].some(m => m.canMount && m.item.wardrobeFrontSetbackMm === 0
          && m.item.variantId === '2020-N1' && !inwardSlotOpen(m.item, 3));
      if (relevantMembers.some((members, role) => !(role === 3 && sealedCornerBack)
        && members.some(member => member.canMount && !inwardSlotOpen(member.item, role)))) continue;
      const profileIds = relevantMembers.map(members => members.find(member => member.canMount)!.item.id);
      relevantMembers.flat().forEach(member => {
        if (!profileIds.includes(member.item.id)) profileIds.push(member.item.id);
      });
      const mountSegments = edges.map((edge, index) => relevantMembers[index].filter(member => member.canMount).map(member => ({
        profileId: member.item.id, start: member.bounds.min[edge.axis === 'x' ? 0 : 2], end: member.bounds.max[edge.axis === 'x' ? 0 : 2],
      })));
      const railIds = new Set(mountSegments.flat().map(segment => segment.profileId));
      const topY = back.topY;
      const outer = { left: left.bounds.min[0], right: right.bounds.max[0], back: back.bounds.min[2], front: front.bounds.max[2] };
      // A rail extending from this frame into the cabinet marks its inner face.
      // Reject that projection and shared partitions, but keep a detached neighbour
      // across an assembly gap as an obstruction to check at actual panel thickness.
      // An interior divider may look open between two intermediate rails.
      // Check its supporting posts all the way to their end contacts as well.
      const low = fullSide ? Math.min(outer.back, Math.max(left.bounds.min[2], right.bounds.min[2]) - EPS * 2) : outer.back;
      const high = fullSide ? Math.max(outer.front, Math.min(left.bounds.max[2], right.bounds.max[2]) + EPS * 2) : outer.front;
      if (side && profiles.some(({ transverse, box }) => transverse
        && box.min[1] <= topY + EPS && box.max[1] > topY + EPS
        && overlaps(box.min[0], box.max[0], outer.left, outer.right)
        && overlaps(box.min[2], box.max[2], low, high))) continue;
      const occupied = boards.some(({item, box}) => {
        if (sameIds(item.attachedProfileIds || [], profileIds)) return true;
        if (Math.abs(axesFor(item)[2].y) < 0.999999) return false;
        return overlaps(box.min[0], box.max[0], inner.left, inner.right)
          && overlaps(box.min[2], box.max[2], inner.back, inner.front)
          && overlaps(box.min[1], box.max[1], topY - 18, topY + 18);
      });
      // Local +Z is up on a vertical face. A full shelf resting on this
      // opening's lower rail raises its clear bottom by the actual board
      // thickness. Keep the rail itself for identifying and joining frames.
      const railTop = inner.back;
      if (side && !fullSide) {
        for (const { item, box } of boards) {
          if (isOverlayShelf(item) && Math.abs(box.min[2] - railTop) <= EPS
            && box.min[1] < topY - EPS && box.max[1] >= topY - EPS
            && overlaps(box.min[0], box.max[0], inner.left, inner.right)
            && Math.abs(axesFor(item)[2].z) > 0.999999) {
            inner.back = Math.max(inner.back, box.max[2]);
          }
        }
        if (inner.front - inner.back < 38) continue;
      }
      let dividerIds: string[] | undefined;
      if (fullSide) {
        if (!coveredUntil.has(left)) coveredUntil.set(left, new Map());
        coveredUntil.get(left)!.set(right, front.bounds.max[2]);
        dividerIds = cross.filter(rail => Math.abs(rail.topY - topY) <= EPS
          && rail.bounds.min[2] >= inner.back - EPS && rail.bounds.max[2] <= inner.front + EPS)
          .flatMap(rail => rail.members.filter(m => m.canMount && overlaps(m.bounds.min[0], m.bounds.max[0], inner.left, inner.right)).map(m => m.item.id));
      }
      frames.push({ key: (side ? 'side-' + side + ':' : '') + frameId(profileIds), side, profileIds, dividerIds, mountSegments, boundaryKeys: edges.map(edge => frameId(edge.members.filter(member => member.canMount).map(member => member.item.id))), outer, inner, topY, series: back.series, occupied,
        ...(inner.back > railTop + EPS ? { bottomRailCovered: true } : {}),
        ...(sealedCornerBack ? { sealedCornerBack: true } : {}),
        // Boundary uprights may bridge a rail gap but still obstruct an overlay board.
        obstructions: [...profiles.filter(p => !railIds.has(p.id)).map(p => p.box), ...boards.map(b => b.box)],
      });
    }
  }
  const distinct = [...new Map(frames.map(frame => [frame.key, frame])).values()];
  // A short intermediate upright can form smaller openings inside a complete
  // side. A post spanning the entire height already split the columns above.
  const unique = fullSide ? distinct.filter(f => !distinct.some(other => other !== f
    && Math.abs(other.topY - f.topY) <= EPS
    && other.outer.left <= f.outer.left + EPS && other.outer.right >= f.outer.right - EPS
    && other.outer.back <= f.outer.back + EPS && other.outer.front >= f.outer.front - EPS
    && other.outer.front - other.outer.back > f.outer.front - f.outer.back + EPS)) : distinct;
  for (const frame of unique) {
    const cover = { ...frame.outer };
    for (const neighbour of unique) {
      if (neighbour === frame || Math.abs(neighbour.topY - frame.topY) > EPS) continue;
      if (overlaps(frame.inner.back, frame.inner.front, neighbour.inner.back, neighbour.inner.front)) {
        if (edgeKey(frame, 0) === edgeKey(neighbour, 1)) cover.left = (frame.outer.left + frame.inner.left) / 2 + 0.5;
        if (edgeKey(frame, 1) === edgeKey(neighbour, 0)) cover.right = (frame.outer.right + frame.inner.right) / 2 - 0.5;
      }
      if (overlaps(frame.inner.left, frame.inner.right, neighbour.inner.left, neighbour.inner.right)) {
        if (edgeKey(frame, 2) === edgeKey(neighbour, 3)) cover.front = (frame.outer.front + frame.inner.front) / 2 - 0.5;
        if (edgeKey(frame, 3) === edgeKey(neighbour, 2)) cover.back = (frame.outer.back + frame.inner.back) / 2 + 0.5;
      }
    }
    frame.cover = cover;
  }
  // A return leg shares only part of the long arm's rail. Splitting that rail
  // at its centre would either leave an uncovered strip or overlap the elbow.
  // The larger span owns the complete rail; the return starts 1mm beyond its
  // inner face. This makes two ordinary rectangular cuts, never an inferred L cut.
  const railIds = new Set(unique.flatMap(frame => frame.boundaryKeys || frame.profileIds.slice(0, 4)));
  for (const railId of railIds) {
    for (const [negativeRole, positiveRole, lowKey, highKey, negativeEdge, positiveEdge] of [
      [2, 3, 'left', 'right', 'front', 'back'],
      [1, 0, 'back', 'front', 'right', 'left'],
    ] as const) {
      const negative = unique.filter(frame => edgeKey(frame, negativeRole) === railId);
      const positive = unique.filter(frame => edgeKey(frame, positiveRole) === railId);
      if (!negative.length || !positive.length) continue;
      const lo = (group: ShelfFrame[]) => Math.min(...group.map(frame => frame.inner[lowKey]));
      const hi = (group: ShelfFrame[]) => Math.max(...group.map(frame => frame.inner[highKey]));
      const nlo = lo(negative), nhi = hi(negative), plo = lo(positive), phi = hi(positive);
      if (!overlaps(nlo, nhi, plo, phi)) continue;
      const negativeContains = nlo <= plo + EPS && nhi >= phi - EPS && nhi - nlo > phi - plo + EPS;
      const positiveContains = plo <= nlo + EPS && phi >= nhi - EPS && phi - plo > nhi - nlo + EPS;
      if (negativeContains) {
        negative.forEach(frame => { frame.cover![negativeEdge] = frame.outer[negativeEdge]; });
        positive.forEach(frame => { frame.cover![positiveEdge] = frame.inner[positiveEdge] + 1; });
      } else if (positiveContains) {
        positive.forEach(frame => { frame.cover![positiveEdge] = frame.outer[positiveEdge]; });
        negative.forEach(frame => { frame.cover![negativeEdge] = frame.inner[negativeEdge] - 1; });
      }
    }
  }
  return unique.filter(frame => {
    if (!preferredProfiles.size) return true;
    const selected = (id: string) => preferredProfiles.has(id);
    if (preferredProfiles.size < 4) return frame.profileIds.some(selected) || frame.dividerIds?.some(selected);
    if (frame.profileIds.every(selected)) return true;
    // Selecting one complete sub-bay also locates its full-height overlay.
    return frame.dividerIds?.length && frame.profileIds.slice(0, 2).every(selected)
      && [frame.profileIds[2], frame.profileIds[3], ...frame.dividerIds].filter(selected).length >= 2;
  })
    .sort((a, b) => a.topY - b.topY || a.inner.left - b.inner.left || a.inner.back - b.inner.back);
}

/** Join rectangular runs along a real shared rail. Two cabinets at the
 * same height or the two unequal arms of an L do not form a rectangle. */
function joinOverlay(a: ShelfFrame, b: ShelfFrame, across: boolean): ShelfFrame | undefined {
  if (a.series !== b.series || Math.abs(a.topY - b.topY) > EPS) return;
  const first = across ? 1 : 2, second = across ? 0 : 3;
  const aligned = across
    ? Math.abs(a.outer.back - b.outer.back) < EPS && Math.abs(a.outer.front - b.outer.front) < EPS
    : Math.abs(a.outer.left - b.outer.left) < EPS && Math.abs(a.outer.right - b.outer.right) < EPS;
  if (!aligned || !a.mountSegments![first].some(s => b.mountSegments![second].some(t => s.profileId === t.profileId))) return;
  const extend = (x: ShelfRect, y: ShelfRect) => across ? { ...x, right: y.right } : { ...x, front: y.front };
  const mountSegments = a.mountSegments!.map((segments, role) => {
    if (role === first) return b.mountSegments![role];
    if (role === second) return segments;
    return [...new Map([...segments, ...b.mountSegments![role]].map(s => [s.profileId, s])).values()];
  });
  const profileIds = [...new Set([...mountSegments.map(edge => edge[0].profileId), ...mountSegments.flat().map(s => s.profileId)])];
  const members = new Set([...a.profileIds, ...b.profileIds, ...a.dividerIds || [], ...b.dividerIds || []]);
  const dividerIds = [...members].filter(id => !profileIds.includes(id));
  return {
    key: frameId(profileIds), series: a.series, topY: a.topY, profileIds, dividerIds, mountSegments,
    ...((a.sealedCornerBack || (across && b.sealedCornerBack)) ? { sealedCornerBack: true } : {}),
    outer: extend(a.outer, b.outer), inner: extend(a.inner, b.inner), cover: extend(a.cover!, b.cover!),
    occupied: a.occupied || b.occupied, obstructions: [...new Set([...a.obstructions, ...b.obstructions])],
  };
}

// A bottom rail can end flush with the post. The upright has no slot below
// that rail, so allow for the actual upward No.1 seat alongside its post.
function bottomBracketEnvelopes(items: ShelfSceneItem[]): Obstacle[] {
  const posts = new Map(items.filter(i => i.kind === 'profile' && i.variantId?.startsWith('3030')
    && Math.abs(axesFor(i)[0].y) > 0.999999).map(i => [i.id, i]));
  return items.flatMap(i => {
    if (i.kind !== 'connector' || i.accessoryProfileSize !== '3030' || !i.lockedPosition) return [];
    const post = i.attachedProfileIds?.map(id => posts.get(id)).find(Boolean);
    if (!post || Math.abs(i.position[1] - (post.position[1] - post.length! / 2 + 30)) > EPS) return [];
    const [x, y] = axesFor(i);
    const position = new Vector3(...i.position).addScaledVector(x, 15).addScaledVector(y, 15).toArray() as Point;
    const box = boundsFor({ ...i, position }, [30, 30, 30]);
    return Math.abs(box.min[1] - i.position[1]) < EPS ? [{ ...box, post, bracket: true }] : [];
  });
}

function overlayFrames(bays: ShelfFrame[], items: ShelfSceneItem[]) {
  const frames = bays.slice();
  // Merge across the width first, then in depth for a grid of identical runs.
  for (const across of [true, false]) {
    for (let i = 0; i < frames.length; i++) {
      for (let j = i + 1; j < frames.length; j++) {
        const joined = joinOverlay(frames[i], frames[j], across);
        if (!joined) continue;
        frames[i] = joined;
        frames.splice(j--, 1);
      }
    }
  }
  const seats = bottomBracketEnvelopes(items);
  const profiles = new Map(items.filter(i => i.kind === 'profile').map(i => [i.id, i]));
  const supports = items.filter(i => i.kind === 'shelf_support' && i.autoGenerated && i.lockedPosition
    && (i.shelfSupportType === 'board_12mm' || i.shelfSupportType === 'board_18mm'));
  return frames.map(frame => {
    const { inner, topY } = frame;
    const boards: ShelfSceneItem[] = [], ids: string[] = [];
    let occupied = false;
    for (const { board, min, max } of frame.obstructions) {
      if (!board || Math.abs(axesFor(board)[2].y) < 0.999999
        || !overlaps(min[0], max[0], inner.left, inner.right) || !overlaps(min[2], max[2], inner.back, inner.front)
        || !overlaps(min[1], max[1], topY - 18, topY + 18)) continue;
      const owned = supports.filter(s => s.attachedProfileIds?.[0] === board.id);
      // Legacy 3030 templates link from the supports to the board only.
      const inset = board.attachmentKey?.startsWith(PREFIX + 'inset:') || owned.length > 0;
      if (!inset || board.kind !== 'marine_board' || !board.autoGenerated || !board.lockedPosition
        || board.quantity !== 1 || board.boardCutouts || board.fittedPanel || board.pegHolePattern
        || Math.abs(max[1] - topY) > EPS || min[0] < inner.left - EPS || max[0] > inner.right + EPS
        || min[2] < inner.back - EPS || max[2] > inner.front + EPS) {
        occupied = true;
        break;
      }
      boards.push(board);
      ids.push(board.id, ...owned.map(s => s.id));
    }
    // Both bays exclude their shared boundary from obstructions. Restore
    // the divider's footprint so the middle No.3 seat cannot land on it.
    const dividers = (frame.dividerIds || []).flatMap(id => {
      const profile = profiles.get(id);
      if (!profile || Math.abs(axesFor(profile)[0].y) > EPS) return [];
      const bounds = profileBounds(profile);
      return bounds ? [bounds] : [];
    });
    return { ...frame, occupied, replacement: !occupied && boards.length ? { boards, ids } : undefined,
      obstructions: [...frame.obstructions.filter(o => !o.board || !ids.includes(o.board.id)), ...seats, ...dividers] };
  });
}

export const fullPanelBracketCount = (width: number, height: number) => {
  const edge = Math.max(width, height);
  return edge <= 800 ? 4 : edge <= 1600 ? 6 : 8;
};

const fittingCount = (mode: ShelfMode, w: number, h: number) => mode === 'inset' ? 8 : fullPanelBracketCount(w, h);

/** Reserve a clear seat on the inside of the mounting rail. */
function clearMountSpans(frame: ShelfFrame, role: number, segments: MountSegment[]) {
  const size = Number(frame.series.slice(0, 2));
  const along = role < 2 ? 2 : 0, across = role < 2 ? 0 : 2;
  const start = [frame.inner.left, frame.inner.right - size, frame.inner.front - size, frame.inner.back][role];
  let spans = segments;
  for (const box of frame.obstructions) {
    if (!overlaps(box.min[across], box.max[across], start, start + size)
      || !overlaps(box.min[1], box.max[1], frame.topY - size, frame.topY)) continue;
    spans = spans.flatMap(span => {
      if (!overlaps(span.start, span.end, box.min[along], box.max[along])) return [span];
      return [
        { ...span, end: box.min[along] },
        { ...span, start: box.max[along] },
      ].filter(part => part.end - part.start >= size - EPS);
    });
  }
  return spans;
}

/** Same board/support dimensions as the verified 2020/12mm and 3030/18mm templates. */
export const getShelfPlan = (frame: ShelfFrame, options: ShelfOptions): ShelfPlan => {
  const { mode, thickness } = options;
  const bounds = mode === 'inset' ? frame.inner : (frame.cover || frame.outer);
  const cut = mode === 'inset' ? Math.round : (value: number) => Math.floor(value + 1e-7);
  const width = cut(bounds.right - bounds.left - (mode === 'inset' ? 2 : 0));
  const height = cut(bounds.front - bounds.back - (mode === 'inset' ? 2 : 0));
  const boardY = frame.topY + (mode === 'inset' ? -thickness : thickness) / 2;
  const plan: ShelfPlan = { width, height, boardY, hardwareCount: fittingCount(mode, width, height) };
  if (!['full', 'inset'].includes(mode) || !BOARD_PRODUCT_RULES.marineBoard.selectableThicknessesMm.includes(thickness)) return { ...plan, error: 'unsupported_options' };
  if (frame.occupied) return { ...plan, error: 'occupied' };
  if (mode === 'inset' && thickness !== (frame.series === '2020' ? 12 : 18)) return { ...plan, error: 'support_thickness' };
  if (frame.side && options.sidePattern && options.sidePattern !== sidePegPattern(thickness)) return { ...plan, error: 'side_pattern' };
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) return { ...plan, error: 'board_size' };
  const cx = (bounds.left + bounds.right) / 2, cz = (bounds.front + bounds.back) / 2;
  const intersections = frame.obstructions.filter(box => overlaps(box.min[0], box.max[0], cx - width / 2, cx + width / 2)
    && overlaps(box.min[2], box.max[2], cz - height / 2, cz + height / 2)
    && overlaps(box.min[1], box.max[1], boardY - thickness / 2, boardY + thickness / 2));
  if (intersections.length) {
    if (mode !== 'full' || frame.side || intersections.some(box => !box.post)) return { ...plan, error: 'obstructed' };
    plan.reliefs = intersections;
  }
  if (withinMarineSheet(width, height)) return plan;
  const split = planMarineSplit(width, height);
  // Interior pieces cannot attach to the perimeter. Request a supporting frame first.
  if (!split || Math.min(split.columns, split.rows) > 2) return { ...plan, error: 'board_size' };
  return { ...plan, error: 'board_size', split, hardwareCount: split.cuts.reduce((n, cut) => n + fittingCount(mode, cut.width, cut.height), 0) };
};

type BuildOptions = ShelfOptions & { id: () => string };
type Assembly = { items: ShelfSceneItem[]; error?: string; replaceIds?: string[] };

export const buildShelfAssembly = (frame: ShelfFrame, options: BuildOptions & { confirmSplit?: boolean }): Assembly => {
  const plan = getShelfPlan(frame, options);
  if (plan.error && !(options.confirmSplit && plan.split)) return { items: [], error: plan.error };
  const items: ShelfSceneItem[] = [];
  for (const cut of plan.split?.cuts ?? [undefined]) {
    const part = buildShelfPiece(frame, options, plan, cut);
    if (part.error) return { items: [], error: part.error };
    items.push(...part.items);
  }
  return frame.replacement ? { items, replaceIds: frame.replacement.ids } : { items };
};

const ALUMINUM_SHORT = 1500;
const ALUMINUM_LONG = 3000;
const withinAluminumSheet = (w: number, h: number) => Math.max(w, h) <= ALUMINUM_LONG && Math.min(w, h) <= ALUMINUM_SHORT;

/** Same grid split as marine panels, but against the 1500×3000 aluminum envelope. */
function planAluminumSplit(width: number, height: number): PanelSplit | undefined {
  if (![width, height].every(n => Number.isSafeInteger(n) && n > 0) || withinAluminumSheet(width, height)) return undefined;
  const grid = [[ALUMINUM_SHORT, ALUMINUM_LONG], [ALUMINUM_LONG, ALUMINUM_SHORT]]
    .map(([w, h]) => ({ columns: Math.ceil(width / w), rows: Math.ceil(height / h) }))
    .sort((a, b) => a.columns * a.rows - b.columns * b.rows || Math.min(a.columns, a.rows) - Math.min(b.columns, b.rows) || a.rows - b.rows)[0];
  if (grid.columns * grid.rows > 1000) return undefined;
  const counts = new Map<string, PanelSplit['sizes'][number]>();
  const cuts = Array.from({ length: grid.columns * grid.rows }, (_, index) => {
    const cut = panelCut(width, height, grid, index);
    const key = `${cut.width}x${cut.height}`;
    const size = counts.get(key) || { width: cut.width, height: cut.height, quantity: 0 };
    size.quantity++;
    counts.set(key, size);
    return cut;
  });
  return { ...grid, cuts, sizes: [...counts.values()] };
}

export interface AluminumSidePanelOptions {
  mode: ShelfMode;
  isPeg: boolean;
  id: () => string;
  /** A real frame profile used as the corner-hole cutout source (geometry key owner). */
  sourceProfile?: ShelfSceneItem;
}

/**
 * 2 mm aluminum side/back panels (plain plate or IKEA pegboard). Unlike marine
 * panels they mount with screws at the four corners — 6.2 mm holes on 2020
 * series frames and 8.4 mm on 3030 — so each whole piece spans the aluminum
 * envelope (1500 × 3000 mm) instead of the smaller marine sheet.
 */
export const buildAluminumSidePanel = (frame: ShelfFrame, options: AluminumSidePanelOptions): Assembly => {
  const { mode, isPeg, id, sourceProfile } = options;
  const bounds = mode === 'full' ? (frame.cover || frame.outer) : frame.inner;
  const width = mode === 'full' ? Math.floor(bounds.right - bounds.left + 1e-7) : Math.round(bounds.right - bounds.left);
  const height = mode === 'full' ? Math.floor(bounds.front - bounds.back + 1e-7) : Math.round(bounds.front - bounds.back);
  if (width <= 0 || height <= 0 || !Number.isSafeInteger(width) || !Number.isSafeInteger(height)) return { items: [], error: 'board_size' };
  const thickness = 2;
  const boardY = frame.topY + (mode === 'inset' ? -thickness : thickness) / 2;
  const cx = (bounds.left + bounds.right) / 2;
  const cz = (bounds.back + bounds.front) / 2;
  const holeDia = frame.series === '3030' ? 8.4 : 6.2;
  const holeInset = frame.series === '3030' ? 22 : 16;
  const split = planAluminumSplit(width, height);

  const items: ShelfSceneItem[] = [];
  for (const cut of split?.cuts ?? [undefined]) {
    const partW = cut?.width ?? width;
    const partH = cut?.height ?? height;
    const partCx = cx + (cut?.dx || 0);
    const partCz = cz + (cut?.dy || 0);
    const left = partCx - partW / 2, back = partCz - partH / 2;
    const right = partCx + partW / 2, front = partCz + partH / 2;
    const key = `${PREFIX}${mode}:${frame.key}${cut ? `:SPLIT-${cut.columns}x${cut.rows}-${cut.index}` : ''}`;
    const plateBoard: ShelfSceneItem = {
      id: id(), kind: 'plate',
      name: '2mm铝板',
      position: [partCx, boardY, partCz], rotation: [90, 0, 0], colorId: 'natural', quantity: 1,
      width: partW, height: partH, thickness, autoGenerated: true, lockedPosition: true,
      attachedProfileIds: frame.profileIds.slice(), attachmentKey: `${key}:BOARD`,
    };
    const pegPatch = isPeg ? boardPatternPatch(plateBoard, 'ikea') : undefined;
    const canPerforate = Boolean(pegPatch && Object.keys(pegPatch).length && !designerPegGeometryError({ ...plateBoard, ...pegPatch }));
    const board: ShelfSceneItem = canPerforate
      ? { ...plateBoard, ...pegPatch, name: '2mm铝洞洞板' }
      : plateBoard;
    // Four corner mounting holes appear on the pieces touching the outer corners.
    const xInset = Math.min(holeInset, Math.max(8, Math.floor((partW - holeDia - 4) / 2)));
    const zInset = Math.min(holeInset, Math.max(8, Math.floor((partH - holeDia - 4) / 2)));
    const corners: Array<{ x: number; z: number }> = [];
    if (Math.abs(left - bounds.left) < 0.01) corners.push({ x: left + xInset, z: back + zInset }, { x: left + xInset, z: front - zInset });
    if (Math.abs(right - bounds.right) < 0.01) corners.push({ x: right - xInset, z: back + zInset }, { x: right - xInset, z: front - zInset });
    if (corners.length) (board as ShelfSceneItem & { cornerMountHoleDiaMm?: number }).cornerMountHoleDiaMm = holeDia;
    items.push(board);
    // Corner mounting screws (one per corner hole).
    corners.forEach(({ x, z }) => {
      items.push({
        id: id(), kind: 'screw',
        name: frame.series === '3030' ? 'M8×12 圆柱头内六角螺丝' : 'M6×10 圆柱头内六角螺丝',
        position: [x, boardY, z], rotation: [0, 0, 0], colorId: 'natural', quantity: 1,
        width: 10, height: frame.series === '3030' ? 12 : 10,
        threadSize: frame.series === '3030' ? 'M8' : 'M6',
        fastenerLengthMm: frame.series === '3030' ? 12 : 10,
        screwHead: 'socket_cylinder' as const,
        accessoryProfileSize: frame.series,
        autoGenerated: false, lockedPosition: true,
        ...(sourceProfile ? { linkedProfileId: sourceProfile.id } : {}),
        remark: `金属侧板四角固定螺丝，${frame.series === '3030' ? '8.4mm孔' : '6.2mm孔'}`,
      });
    });
  }
  if (!frame.side) return { items };
  const world = panelRotation(frame.side);
  return { items: items.map(item => rotatePart(item, world)) };
};


// A horizontal board's local X/Y start at the left rear corner. Clip each
// post to the actual cut piece so a seam through a post yields two edge cuts.
function applyOverlayCuts(board: ShelfSceneItem, reliefs: Obstacle[]) {
  const w = board.width!, h = board.height!;
  const x0 = board.position[0] - w / 2, z0 = board.position[2] - h / 2;
  const boardGeometryKey = boardCutoutBoardGeometryKey(board);
  const cuts = reliefs.flatMap(({ min, max, post, bracket }) => {
    const xMm = Math.max(0, min[0] - x0), yMm = Math.max(0, min[2] - z0);
    const widthMm = Math.min(w, max[0] - x0) - xMm, heightMm = Math.min(h, max[2] - z0) - yMm;
    if (!post || widthMm <= EPS || heightMm <= EPS) return [];
    return [{ xMm, yMm, widthMm, heightMm, sourceId: post.id, boardGeometryKey,
      sourceGeometryKey: boardCutoutSourceGeometryKey(post), reason: bracket ? '全盖层板避让角码' : '全盖层板避让立柱' }];
  });
  if (!cuts.length) return true;
  // Four or more 3030 bays can exceed the 32-cut limit on the bottom shelf.
  // Join only edge-to-edge rectangles from the same post, preserving the
  // cut outline and source dependency without discarding any bracket.
  if (cuts.length > 32) {
    cuts.sort((a, b) => a.xMm - b.xMm);
    for (let i = cuts.length - 1; i > 0; i--) {
      const right = cuts[i];
      const left = cuts.slice(0, i).find(c => c.sourceId === right.sourceId
        && Math.abs(c.yMm - right.yMm) < 0.001 && Math.abs(c.heightMm - right.heightMm) < 0.001
        && Math.abs(c.xMm + c.widthMm - right.xMm) < 0.001);
      if (!left) continue;
      left.widthMm = right.xMm + right.widthMm - left.xMm;
      left.reason = '全盖层板避让立柱及角码';
      cuts.splice(i, 1);
    }
  }
  const valid = readBoardCutouts(cuts, w, h);
  if (!valid) return false;
  board.boardCutouts = valid;
  return true;
}

function sharedBoardColor(frame: ShelfFrame) {
  const boards = frame.replacement?.boards;
  return boards?.length && boards.every(b => b.colorId === boards[0].colorId) ? boards[0].colorId : undefined;
}

function buildShelfPiece(frame: ShelfFrame, options: BuildOptions, original: ShelfPlan, cut?: PanelCut): Assembly {
  const plan = cut ? { ...original, ...cut, hardwareCount: fittingCount(options.mode, cut.width, cut.height) } : original;
  if (!withinMarineSheet(plan.width, plan.height) || plan.width <= 0 || plan.height <= 0) return { items: [], error: 'board_size' };
  const { mode, thickness, id } = options;
  const bounds = mode === 'inset' ? frame.inner : (frame.cover || frame.outer);
  const cx = (bounds.left + bounds.right) / 2 + (cut?.dx || 0);
  const cz = (bounds.back + bounds.front) / 2 + (cut?.dy || 0);
  const splitKey = cut ? `:SPLIT-${cut.columns}x${cut.rows}-${cut.index}` : '';
  const key = `${PREFIX}${mode}:${frame.key}${splitKey}`;
  const panelName = (mode === 'inset' ? '内嵌' : '全盖') + (frame.side ? '侧板' : '层板');
  const board: ShelfSceneItem = {
    id: id(), kind: 'marine_board', name: panelName,
    position: [cx, plan.boardY, cz], rotation: [90, 0, 0], colorId: options.colorId || sharedBoardColor(frame) || 'wood_natural', quantity: 1,
    width: plan.width, height: plan.height, thickness, autoGenerated: true, lockedPosition: true,
    attachedProfileIds: frame.profileIds.slice(), attachmentKey: `${key}:BOARD`,
    remark: mode === 'inset' ? `${thickness}mm${panelName}，四周约1mm间隙，8套层板托（含螺丝）` : `${thickness}mm${panelName}，覆盖型材框架，${plan.hardwareCount}个3号角码`,
  };
  if (cut) board.remark += `，等分板 ${cut.index + 1}/${cut.columns * cut.rows}`;
  if (plan.reliefs && !applyOverlayCuts(board, plan.reliefs)) return { items: [], error: 'obstructed' };
  if (frame.side && options.sidePattern) {
    const patch = boardPatternPatch(board, options.sidePattern);
    if (!designerPegGeometryError({ ...board, ...patch })) Object.assign(board, patch);
  }
  const items: ShelfSceneItem[] = [board];
  const mounts = frame.mountSegments?.map((segments, role) =>
    mode === 'full' && (frame.side ? role < 2 : frame.dividerIds?.length) ? clearMountSpans(frame, role, segments) : segments);
  let unsupportedMount = false;
  const placed = new Map<string, number[]>();
  const add = (side: 'left' | 'right' | 'front' | 'back', index: number, position: [number, number, number], rotation: [number, number, number], host = side) => {
    const role = ['left', 'right', 'front', 'back'].indexOf(host);
    const axis = role < 2 ? 2 : 0;
    const margin = mode === 'inset' ? 9 : Number(frame.series.slice(0, 2)) / 2;
    const boardStart = (axis === 0 ? cx - plan.width / 2 : cz - plan.height / 2) + margin;
    const boardEnd = (axis === 0 ? cx + plan.width / 2 : cz + plan.height / 2) - margin;
    const candidates = (mounts?.[role] || [{ profileId: frame.profileIds[role], start: -Infinity, end: Infinity }]).flatMap(segment => {
      const start = Math.max(boardStart, segment.start + margin), end = Math.min(boardEnd, segment.end - margin);
      if (end < start - EPS) return [];
      // A wide corner post shortens the mounting rail on just one end.
      // Keep a complete seat for the second inset support on a single rail.
      const singleRail = !frame.side && !(frame.sealedCornerBack && role < 2)
        && mode === 'inset' && count === 2 && mounts?.[role]?.length === 1;
      const previous = placed.get(host) || [];
      const low = singleRail && previous.length ? Math.max(start, previous[0] + 2 * margin) : start;
      const high = singleRail && !previous.length ? end - 2 * margin : end;
      if (low > high + EPS) return [];
      const value = Math.max(low, Math.min(high, position[axis]));
      if (previous.some(p => Math.abs(p - value) < 2 * margin - EPS)) return [];
      return [{ profileId: segment.profileId, value, distance: Math.abs(value - position[axis]) }];
    }).sort((a, b) => a.distance - b.distance);
    if (!candidates.length) { unsupportedMount = true; return; }
    const railId = candidates[0].profileId;
    position[axis] = candidates[0].value;
    placed.set(host, [...(placed.get(host) || []), position[axis]]);
    const base: ShelfSceneItem = mode === 'full' ? createNo3ShelfBracket(frame.series, id()) : {
      id: id(), kind: 'shelf_support', name: thickness === 12 ? '12mm板专用层板托套装' : '18mm层板托套装', position, rotation, colorId: 'natural', quantity: 1,
      width: 18, height: 6, thickness: 12, finish: 'oxidized', shelfSupportType: thickness === 12 ? 'board_12mm' : 'board_18mm',
      accessoryPrice: thickness === 12 ? WARDROBE_12MM_BOARD_SUPPORT_PRICE : WARDROBE_18MM_BOARD_SUPPORT_PRICE,
      accessoryProfileSize: frame.series,
    };
    items.push({ ...base, position, rotation, lockedPosition: true, autoGenerated: true,
      attachedProfileIds: [board.id, railId], attachmentKey: `${key}:${side}:${index}`,
      remark: `${board.remark}，${side} ${index + 1}/${count}${base.remark ? '，' + base.remark : ''}`,
    });
  };
  // A cut line is never a mounting rail. A strip spans the two original,
  // opposing rails. Only a two-axis grid needs adjacent perimeter edges.
  const col = cut ? cut.index % cut.columns : 0, row = cut ? Math.floor(cut.index / cut.columns) : 0;
  const useLongSides = mode === 'full' && (frame.sealedCornerBack || (plan.hardwareCount > 4 && plan.height > plan.width));
  const alongPosts = cut ? cut.columns === 1 || cut.rows > 1 : mode === 'inset' || useLongSides;
  const alongRails = cut ? cut.rows === 1 || cut.columns > 1 : mode === 'inset' || !useLongSides;
  const left = alongPosts && col === 0, right = alongPosts && (!cut || col === cut.columns - 1);
  const back = alongRails && row === 0, front = alongRails && (!cut || row === cut.rows - 1);
  const edgeCount = [left, right, front, back].filter(Boolean).length;
  if (!edgeCount) return { items: [], error: 'support_span' };
  const count = plan.hardwareCount / edgeCount;
  const compactCoveredBottom = mode === 'inset' && !!frame.bottomRailCovered && !cut && plan.height < 54 && front && plan.width >= 72;
  for (let index = 0; index < count; index++) {
    const sign = 2 * index / (count - 1) - 1;
    const x = cut
      ? cx + sign * plan.width * 0.3
      : compactCoveredBottom
        ? cx + sign * Math.max(plan.width * 0.3, 27)
        : (frame.inner.left + frame.inner.right) / 2 + sign * Math.min(plan.width * 0.3, (frame.inner.right - frame.inner.left) / 2 - Number(frame.series.slice(0, 2)) / 2);
    const zOffset = mode === 'inset' && (frame.bottomRailCovered || frame.sealedCornerBack) && !cut && !compactCoveredBottom
      ? Math.max(plan.height * 0.3, 18)
      : mode === 'inset'
        ? Math.max(plan.height * 0.3, 9)
        : plan.height * 0.3;
    const z = cz + sign * zOffset;
    if (mode === 'full') {
      if (left) add('left', index, [frame.inner.left, frame.topY, z], [0, 90, 0]);
      if (right) add('right', index, [frame.inner.right, frame.topY, z], [0, -90, 0]);
      if (front) add('front', index, [x, frame.topY, frame.inner.front], [0, 180, 0]);
      if (back) add('back', index, [x, frame.topY, frame.inner.back], [0, 0, 0]);
    } else {
      const y = frame.topY - thickness - 3;
      if (front) add('front', index, [x, y, frame.inner.front - 1], [0, 0, 0]);
      if (back && (frame.bottomRailCovered || frame.sealedCornerBack)) {
        if (compactCoveredBottom) {
          // Posts shorter than 54 mm fit two 18 mm supports, not three; move
          // the displaced bottom pair onto the open top rail instead.
          const topX = cx + sign * Math.max(plan.width * 0.1, 9);
          add('back', index, [topX, y, frame.inner.front - 1], [0, 0, 0], 'front');
        } else {
          // Keep the attachment keys. Move the pair onto the side posts of
          // a panel or the two slotted longitudinal rails of a return shelf.
          const onLeft = cut ? col === 0 : index === 0;
          if (!onLeft && cut && col !== cut.columns - 1) return { items: [], error: 'support_span' };
          const postX = onLeft ? frame.inner.left + 1 : frame.inner.right - 1;
          add('back', index, [postX, y, cut ? z : cz], [0, 90, 0], onLeft ? 'left' : 'right');
        }
      } else if (back) add('back', index, [x, y, frame.inner.back + 1], [0, 0, 0]);
      if (left) add('left', index, [frame.inner.left + 1, y, z], [0, 90, 0]);
      if (right) add('right', index, [frame.inner.right - 1, y, z], [0, 90, 0]);
    }
  }
  if (unsupportedMount) return { items: [], error: 'support_span' };
  if (!frame.side) return { items };
  const world = panelRotation(frame.side);
  return { items: items.map(item => rotatePart(item, world)) };
}

export const isAutoShelfItem = (item: Pick<ShelfSceneItem, 'attachmentKey'>) => item.attachmentKey?.startsWith(PREFIX) === true;

/** Delete a board and its owned hardware together; deleting only hardware stays local. */
export const expandAutoShelfRemovalIds = (items: ShelfSceneItem[], requested: ReadonlySet<string>): Set<string> => {
  const ids = new Set(requested);
  for (const board of items.filter(item => isAutoShelfItem(item) && (item.kind === 'marine_board' || item.kind === 'pegboard' || item.kind === 'plate'))) {
    if (!ids.has(board.id) && !board.attachedProfileIds?.some(id => ids.has(id))) continue;
    ids.add(board.id);
    items.filter(item => isAutoShelfItem(item) && item.attachedProfileIds?.includes(board.id)).forEach(item => ids.add(item.id));
  }
  return ids;
};

/** Frame edits reposition surviving pieces without recreating deliberately deleted hardware. */
export const syncAutoShelves = <T extends ShelfSceneItem>(items: T[]): T[] => {
  // Metal side/back panels (pegboard/plate) mount with corner screws and are
  // rebuilt by `buildAluminumSidePanel`, not the marine `buildShelfPiece` path
  // below, so they are excluded from this marine-board sync.
  const boards = items.filter(item => isAutoShelfItem(item) && item.kind === 'marine_board' && item.lockedPosition);
  if (!boards.length) return items;
  const boardIds = new Set(boards.map(board => board.id));
  // All attached shelves move as one scene transaction. Their old positions
  // must not falsely occupy a neighbouring bay while that same batch moves.
  const geometry = items.filter(item => !boardIds.has(item.id)
    && !(isAutoShelfItem(item) && item.attachedProfileIds?.some(id => boardIds.has(id))));
  let shelves: ShelfFrame[] | undefined;
  let overlays: ShelfFrame[] | undefined;
  let fullSides: ShelfFrame[] | undefined;
  let mergedSides: ShelfFrame[] | undefined;
  let insetSides: ShelfFrame[] | undefined;
  const result = new Map(items.map(item => [item.id, item]));
  const prepared = new Map<string, ShelfSceneItem[]>();
  const failures = new Map<string, NonNullable<ShelfSceneItem['panelFitError']>>();
  const groupKey = (board: ShelfSceneItem) => board.attachmentKey!.replace(/:SPLIT-\d+x\d+-\d+:BOARD$/, ':BOARD');
  // Refit horizontal overlays first so inset panels see the new shelf tops
  // even when all profiles are moved in one edit or parts load out of order.
  const horizontalOverlays = boards.filter(isOverlayShelf);
  const insetGeometry = () => [...geometry, ...horizontalOverlays.map(board =>
    failures.has(groupKey(board)) ? board : prepared.get(board.id)?.[0] ?? board)];
  for (const board of [...horizontalOverlays, ...boards.filter(board => !isOverlayShelf(board))]) {
    const mode: ShelfMode = board.attachmentKey!.startsWith(`${PREFIX}inset:`) ? 'inset' : 'full';
    const side = panelSide(board);
    const matches = (frame: ShelfFrame) => frame.side === side && sameIds(frame.profileIds, board.attachedProfileIds || []);
    // Old designs can own separate overlay panels per level. Keep those
    // boundaries until the customer removes them and adds a new single panel.
    const frame = !side ? (mode === 'full' ? (overlays ??= detectShelfFrames(geometry, undefined, 'full')).find(matches) : undefined)
        ?? (shelves ??= detectShelfFrames(geometry)).find(matches)
      : (mode === 'full' ? (fullSides ??= detectSideFrames(geometry, undefined, 'full', true)).find(matches)
        ?? (mergedSides ??= mergeSideOverlays(fullSides)).find(matches) : undefined)
        ?? (insetSides ??= detectSideFrames(insetGeometry(), undefined, 'inset', true)).find(matches);
    if (!frame) continue; // An incomplete edited frame never causes silent board deletion.
    let nextId = 0;
    const options = { mode, thickness: board.thickness as PanelThickness, colorId: board.colorId, id: () => `temporary-shelf-${nextId++}` };
    const plan = getShelfPlan(frame, options);
    const split = board.attachmentKey!.match(/:SPLIT-(\d+)x(\d+)-(\d+):BOARD$/);
    if (plan.error && !(split && plan.split)) {
      if (plan.error === 'board_size' || split) failures.set(groupKey(board), plan.error === 'board_size' ? 'board_size' : 'support_span');
      continue;
    }
    // Keep the customer's confirmed seams even after a resize or deletion of a sibling.
    let cut: PanelCut | undefined;
    if (split) {
      const [, columns, rows, index] = split.map(Number);
      if (columns < 1 || rows < 1 || columns > plan.width || rows > plan.height || index >= columns * rows
        || !withinMarineSheet(Math.ceil(plan.width / columns), Math.ceil(plan.height / rows))) {
        failures.set(groupKey(board), 'board_size');
        continue;
      }
      cut = panelCut(plan.width, plan.height, { columns, rows }, index);
    }
    const rebuilt = buildShelfPiece(frame, options, plan, cut);
    if (rebuilt.error) failures.set(groupKey(board), 'support_span');
    else prepared.set(board.id, rebuilt.items);
  }
  // A 2441 mm span divided in two can yield one legal 1220 mm cut and one
  // oversize 1221 mm cut. Never apply a partial resize to that assembly.
  for (const board of boards) {
    const error = failures.get(groupKey(board));
    if (error) {
      result.set(board.id, { ...board, panelFitError: error });
      continue;
    }
    const parts = prepared.get(board.id);
    if (!parts) continue;
    const [newBoard, ...newFittings] = parts;
    const mode = board.attachmentKey!.startsWith(`${PREFIX}inset:`) ? 'inset' : 'full';
    const fittings = items.filter(item => item.lockedPosition && isAutoShelfItem(item) && item.attachedProfileIds?.includes(board.id));
    // Only resize a complete, automatic set when the cut changes. Opening an
    // older file or intentionally removing a fitting must not add new parts.
    const resizeSet = mode === 'full' && (newBoard.width !== board.width || newBoard.height !== board.height)
      && fittings.length === fullPanelBracketCount(board.width!, board.height!)
      && fittings.every(item => item.variantId === 'catalog-no3' && item.autoGenerated && item.quantity === 1);
    const { panelFitError: _resolved, ...valid } = board;
    if (mode === 'full' && !panelSide(board) && (!board.boardCutouts || (Array.isArray(board.boardCutouts)
      && board.boardCutouts.every(c => typeof c?.reason === 'string' && c.reason.startsWith('全盖层板避让'))))) {
      if (newBoard.boardCutouts) {
        const boardGeometryKey = boardCutoutBoardGeometryKey({ ...newBoard, quantity: board.quantity });
        valid.boardCutouts = newBoard.boardCutouts.map(c => ({ ...c, boardGeometryKey }));
      } else delete valid.boardCutouts;
    }
    result.set(board.id, { ...valid, position: newBoard.position, rotation: newBoard.rotation, width: newBoard.width,
      height: newBoard.height, attachmentKey: newBoard.attachmentKey,
      ...(resizeSet && board.remark ? { remark: board.remark.replace(/[468][只个]3号角码/, newFittings.length + '个3号角码') } : {}),
    } as T);
    if (resizeSet) {
      fittings.slice(newFittings.length).forEach(item => result.delete(item.id));
      newFittings.forEach((part, index) => {
        const existing = fittings[index];
        let id = existing?.id || `${board.id}-bracket-${index}`;
        if (!existing) while (result.has(id)) id += '-new';
        result.set(id, { ...part, ...existing, id, position: part.position, rotation: part.rotation,
          remark: part.remark, attachmentKey: part.attachmentKey, attachedProfileIds: [board.id, part.attachedProfileIds![1]],
        } as T);
      });
      continue;
    }
    for (const hardware of fittings) {
      const role = hardware.attachmentKey?.split(':').slice(-2).join(':');
      const replacement = newFittings.find(item => item.attachmentKey?.endsWith(`:${role}`));
      if (replacement) result.set(hardware.id, { ...hardware, position: replacement.position, rotation: replacement.rotation,
        attachmentKey: replacement.attachmentKey, attachedProfileIds: [board.id, replacement.attachedProfileIds![1]],
      } as T);
    }
  }
  return [...result.values()];
};
