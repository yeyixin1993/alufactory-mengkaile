// The storefront calculator uses these predicates before the 3D editor loads.
import { Euler } from 'three/src/math/Euler.js';
import { degToRad } from 'three/src/math/MathUtils.js';
import { Vector3 } from 'three/src/math/Vector3.js';
import { Quaternion } from 'three/src/math/Quaternion.js';
import { END_CAP_THICKNESS_MM } from './designerSceneUnits';
import { BOARD_PRODUCT_RULES } from '../data/boardProductRules';
import { buildBoardSolidCells, readBoardCutouts } from './boardCutouts';
import { buildFittedPanelSolidCells, readFittedPanelDraftMarker } from './fittedPanelPlanner';
import type { DIYSceneItem } from './stoolDesignerEngine';

// All calculations use scene-file millimetres, including the designer's 0.004
// scene-unit overlap allowance and 1.5 mm connection detection tolerance.
const OVERLAP_MM = 0.4;
const CONTACT_MM = 1.5;
const EPS = 1e-7;
const CONNECTION_ACCESSORY_KINDS = new Set([
  'connector', 'extruded_connector', 'l_connector', 't_connector', 'hidden_connector', 'tee_connector',
]);
type Vec3 = [number, number, number];
type Hit = { a: string; b: string; depth: number };
type Move = { id: string; delta: Vec3 };
type Box = {
  item: DIYSceneItem;
  center: Vector3;
  axes: Vector3[];
  half: Vec3;
  extent: Vector3;
};
type Contact = { depth: number; normal: Vector3; face: boolean };
type Collision = Contact & { i: number; j: number };

const radius = (box: Pick<Box, 'axes' | 'half'>, axis: Vector3) =>
  Math.abs(box.axes[0].dot(axis)) * box.half[0]
  + Math.abs(box.axes[1].dot(axis)) * box.half[1]
  + Math.abs(box.axes[2].dot(axis)) * box.half[2];

const basis = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
const boxesFor = (item: DIYSceneItem & { catalogPreviewOnly?: boolean }): Box[] => {
  if (item.importedBomOnly || item.sourceMesh || item.catalogPreviewOnly) return [];
  if (!['profile', 'marine_board', 'plate', 'pegboard', 'cabinet_door', 'tee_connector', 'end_cap'].includes(item.kind)) return [];
  const [rx, ry, rz] = item.rotation.map(degToRad);
  const rotation = new Quaternion().setFromEuler(new Euler(rx, ry, rz, 'XYZ'));
  const axes = basis.map((axis) => axis.clone().applyQuaternion(rotation).normalize());
  const makeBox = (x: number, y: number, z: number, dx = 0, dy = 0): Box => {
    const half: Vec3 = [x / 2, y / 2, z / 2];
    const center = new Vector3(...item.position).addScaledVector(axes[0], dx).addScaledVector(axes[1], dy);
    const extent = new Vector3().fromArray(basis.map((axis) => radius({ axes, half }, axis)));
    return { item, center, axes, half, extent };
  };
  if (item.kind === 'tee_connector') {
    const cubeMm = Math.max(10, Number(String(item.accessoryProfileSize || '2020').slice(0, 2)) || 20);
    return [makeBox(cubeMm, cubeMm, cubeMm)];
  }
  if (item.kind === 'profile') {
    const size = String(item.variantId).match(/^(\d{2})(\d{2,3})/);
    return [makeBox(Math.max(20, item.length || 1000), Number(size?.[2] ?? 20), Number(size?.[1] ?? 20))];
  }
  if (item.kind === 'end_cap') {
    // The cap uses the profile's local axes, with thickness along local X.
    const size = String(item.variantId || item.accessoryProfileSize).match(/^(\d{2})(\d{2,3})/);
    return [makeBox(item.thickness || END_CAP_THICKNESS_MM, Number(size?.[2]) || item.height || 20, Number(size?.[1]) || item.width || 20)];
  }
  const w = Math.max(1, item.width || 900);
  const h = Math.max(1, item.height || 500);
  if (item.kind === 'cabinet_door') {
    return [makeBox(w, h, item.doorMaterial === 'marine'
      ? Math.max(12, item.thickness || 18) : BOARD_PRODUCT_RULES.cabinetDoor.frameDepthMm)];
  }
  const t = Math.max(1, item.thickness || 2);
  const cutouts = readBoardCutouts(item.boardCutouts, w, h);
  const fitted = readFittedPanelDraftMarker(item.fittedPanel, w, h);
  const solid = cutouts ? buildBoardSolidCells(w, h, cutouts)
    : fitted ? buildFittedPanelSolidCells(w, h, fitted.cutouts) : null;
  return solid ? solid.cells.map((cell) => makeBox(cell.widthMm, cell.heightMm, t, cell.centerXmm, cell.centerYmm))
    : [makeBox(w, h, t)];
};

// SAT over the six face normals and nine edge cross products. The shallowest
// penetration supplies a contact translation only when both faces are parallel.
function contact(a: Box, b: Box, margin = 0): Contact | null {
  if (Math.abs(a.center.x - b.center.x) > a.extent.x + b.extent.x + margin
    || Math.abs(a.center.y - b.center.y) > a.extent.y + b.extent.y + margin
    || Math.abs(a.center.z - b.center.z) > a.extent.z + b.extent.z + margin) return null;
  const offset = b.center.clone().sub(a.center);
  const axes = [...a.axes, ...b.axes];
  for (const x of a.axes) for (const y of b.axes) {
    const axis = new Vector3().crossVectors(x, y);
    if (axis.lengthSq() >= 1e-8) axes.push(axis.normalize());
  }
  let depth = Infinity;
  let normal = axes[0];
  for (const axis of axes) {
    const separation = radius(a, axis) + radius(b, axis) - Math.abs(offset.dot(axis));
    if (separation < -margin - EPS) return null;
    if (separation < depth - EPS) {
      depth = separation;
      normal = axis;
    }
  }
  const face = [a, b].every((box) => box.axes.some((axis) => Math.abs(axis.dot(normal)) > 1 - EPS))
    && axes.every((axis) => Math.abs(axis.dot(normal)) > 1 - EPS
      || radius(a, axis) + radius(b, axis) - Math.abs(offset.dot(axis)) > OVERLAP_MM);
  return { depth, normal: normal.clone().multiplyScalar(offset.dot(normal) < 0 ? -1 : 1), face };
}

/** End-to-end and end-to-face contacts, including the actual solid cells of
 * notched panels. A neighbour along the side of an upright is not on its end.
 * All positions here refer to the uncut frame, before reserving cap space. */
export function profileEndContacts(
  items: DIYSceneItem[], candidates: ReadonlySet<string>, outside: boolean, thickness: number,
) {
  const boxes = items.flatMap(boxesFor);
  const contacts: Array<{ id: string; end: 'left' | 'right'; otherId: string }> = [];
  for (const box of boxes) {
    if (box.item.kind !== 'profile' || !candidates.has(box.item.id)) continue;
    const axis = box.axes[0];
    for (const sign of [-1, 1]) {
      const center = box.center.clone().addScaledVector(axis, sign * box.half[0]);
      const tip: Box = { ...box, center, half: [thickness, box.half[1], box.half[2]] };
      tip.extent = new Vector3().fromArray(basis.map(direction => radius(tip, direction)));
      for (const other of boxes) {
        if (box.item === other.item) continue;
        const hit = contact(tip, other);
        if (!hit || hit.depth <= OVERLAP_MM + EPS) continue;
        const gap = sign * other.center.clone().sub(center).dot(axis) - radius(other, axis);
        if (gap > (outside ? thickness - OVERLAP_MM : OVERLAP_MM) + EPS) continue;
        contacts.push({ id: box.item.id, end: sign < 0 ? 'left' : 'right', otherId: other.item.id });
      }
    }
  }
  return contacts;
}

function faceContacts(a: Box, b: Box): Contact[] {
  if (Math.abs(a.center.x - b.center.x) > a.extent.x + b.extent.x
    || Math.abs(a.center.y - b.center.y) > a.extent.y + b.extent.y
    || Math.abs(a.center.z - b.center.z) > a.extent.z + b.extent.z) return [];
  const offset = b.center.clone().sub(a.center);
  const axes = [...a.axes, ...b.axes];
  for (const x of a.axes) for (const y of b.axes) {
    const axis = new Vector3().crossVectors(x, y);
    if (axis.lengthSq() >= 1e-8) axes.push(axis.normalize());
  }
  const separations = axes.map((axis) => ({
    axis,
    separation: radius(a, axis) + radius(b, axis) - Math.abs(offset.dot(axis)),
  }));
  if (separations.some(({ separation }) => separation <= OVERLAP_MM + EPS)) return [];
  const uniqueFaceAxes: Contact[] = [];
  for (const { axis, separation } of separations) {
    const parallelToBoth = [a, b].every((box) => box.axes.some((boxAxis) => Math.abs(boxAxis.dot(axis)) > 1 - EPS));
    if (!parallelToBoth) continue;
    if (uniqueFaceAxes.some((existing) => Math.abs(existing.normal.dot(axis)) > 1 - EPS)) continue;
    const otherAxesClear = separations.every((other) => (
      Math.abs(other.axis.dot(axis)) > 1 - EPS || other.separation > OVERLAP_MM
    ));
    if (!otherAxesClear) continue;
    uniqueFaceAxes.push({
      depth: separation,
      normal: axis.clone().multiplyScalar(offset.dot(axis) < 0 ? -1 : 1),
      face: true,
    });
  }
  return uniqueFaceAxes.sort((first, second) => first.depth - second.depth);
}
function collisions(boxes: Box[]): Collision[] {
  const hits: Collision[] = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (boxes[i].item === boxes[j].item) continue;
      const hit = contact(boxes[i], boxes[j]);
      if (hit && hit.depth > OVERLAP_MM + EPS) hits.push({ i, j, ...hit });
    }
  }
  return hits;
}

const roundMm = (n: number) => Math.round(n * 1e7) / 1e7 || 0;

export function inspectInterference(items: DIYSceneItem[]): Hit[] {
  const boxes = items.flatMap(boxesFor);
  const pairs = new Map<string, Hit>();
  for (const { i, j, depth } of collisions(boxes)) {
    // Several solid cells of a notched panel may hit the same profile.
    const a = boxes[i].item.id;
    const b = boxes[j].item.id;
    const key = JSON.stringify([a, b]);
    if ((pairs.get(key)?.depth ?? 0) < depth) pairs.set(key, { a, b, depth: roundMm(depth) });
  }
  return [...pairs.values()];
}

const isFlushSupport = (c: Contact | null): c is Contact => (
  !!c && c.face && c.depth >= -OVERLAP_MM - EPS && c.depth <= OVERLAP_MM + EPS
);

// Never displace a detached part to make room. A profile already in flush
// contact (within ±OVERLAP_MM) may follow as a rigid group if a translation
// would otherwise pull it apart, while non-touching air gaps (> OVERLAP_MM)
// are free to close to flush or widen without blocking repair.
function canStay(before: Box, after: Box, other: Box, old: Contact | null, next: Contact | null): boolean {
  if (next && next.depth > OVERLAP_MM + EPS) return !!old && old.depth > OVERLAP_MM + EPS && next.depth <= old.depth + EPS;
  if (old && old.depth > OVERLAP_MM + EPS) {
    if (next?.face) return true;
    const beforeProj = other.center.clone().sub(before.center).dot(old.normal);
    const afterProj = other.center.clone().sub(after.center).dot(old.normal);
    return afterProj >= beforeProj - EPS;
  }
  if (!isFlushSupport(old)) return true;
  return isFlushSupport(next) && next.normal.dot(old.normal) > 1 - EPS && next.depth >= old.depth - EPS;
}

export function planInterferenceRepair<T extends DIYSceneItem>(
  items: T[],
  movableIds?: ReadonlySet<string>,
): { items: T[]; moves: Move[]; error?: string; problemIds?: [string, string] } {
  const fail = (error: string, problemIds?: [string, string]) => ({ items, moves: [], error, problemIds });
  if (new Set(items.map((item) => item.id)).size !== items.length) return fail('零件编号重复，请先核对导入文件。');
  const boxes = items.flatMap(boxesFor);
  const pairIds = ({i, j}: Collision): [string, string] => [boxes[i].item.id, boxes[j].item.id];
  const initial = collisions(boxes);
  if (!initial.length) return { items, moves: [] };
  // A default cap moves rigidly with its profile. A manual fitting keeps its
  // normal lock. Neither cap body may be omitted from collision detection.
  const members = new Map<string, number[]>();
  const ownerOf = (item: DIYSceneItem) => item.kind === 'profile' ? item.id
    : item.kind === 'end_cap' && item.autoEndCap ? item.attachedProfileIds?.[0] : undefined;
  for (let index = 0; index < boxes.length; index++) {
    const owner = ownerOf(boxes[index].item);
    if (owner) members.set(owner, [...(members.get(owner) || []), index]);
  }
  const boards = initial.find(({ i, j }) => !ownerOf(boxes[i].item) && !ownerOf(boxes[j].item));
  if (boards) {
    return fail(`板件 ${boxes[boards.i].item.id} 与 ${boxes[boards.j].item.id} 重叠，仅移动型材无法消除，请先核对板件的位置和朝向。`, pairIds(boards));
  }

  // A profile can host a linked screw, foot, door or cutout. Moving it alone
  // would leave the dependent part behind or cause a refit on the next sync.
  const fixed = new Set<string>();
  for (const item of items) {
    if (item.lockedPosition || item.linkedProfileId || item.attachedPartIds?.length || item.attachedProfileIds?.length) fixed.add(item.id);
    if (item.linkedProfileId) fixed.add(item.linkedProfileId);
    if (Array.isArray(item.attachedPartIds)) item.attachedPartIds.forEach((id) => fixed.add(id));
    if (Array.isArray(item.attachedProfileIds) && !item.autoEndCap && !CONNECTION_ACCESSORY_KINDS.has(item.kind)) {
      item.attachedProfileIds.forEach((id) => fixed.add(id));
    }
    if (Array.isArray(item.boardCutouts)) item.boardCutouts.forEach((cut) => fixed.add(cut?.sourceId));
    readFittedPanelDraftMarker(item.fittedPanel, item.width || 1, item.height || 1)
      ?.cutouts.forEach((cut) => fixed.add(cut.sourceId));
  }
  const movable = boxes.map(({ item }) => {
    const owner = ownerOf(item);
    return !!owner && !fixed.has(owner) && (!movableIds || movableIds.has(owner))
      && members.get(owner)?.some(index => boxes[index].item.kind === 'profile');
  });
  const rigidGroup = (index: number) => members.get(ownerOf(boxes[index].item)!) ?? [index];
  const blocked = initial.find(({ i, j }) => !movable[i] && !movable[j]);
  if (blocked) {
    return fail(`${boxes[blocked.i].item.id} 与 ${boxes[blocked.j].item.id} 干涉，涉及锁定、已关联或不可移动的零件，请手动调整。`, pairIds(blocked));
  }

  // Try either participant. Reject moves that separate an existing support,
  // create a new collision or push a profile completely through its neighbour.
  // Bound the search so ambiguous imports cannot monopolise the UI thread.
  const grounded = boxes.every((box) => box.center.y >= box.extent.y - EPS);
  let budget = 256;
  const solve = (scene: Box[], hits: Collision[]): Box[] | null => {
    if (!hits.length) return scene;
    if (--budget < 0) return null;
    const hit = hits.find(({ i, j }) => !movable[i] || !movable[j]) ?? hits[0];
    const { i, j } = hit;
    const axisDirections = faceContacts(scene[i], scene[j]);
    const directionsToTry = axisDirections.length ? axisDirections : (hit.face ? [hit] : []);
    if (!directionsToTry.length) return null;
    const candidates: { scene: Box[]; hits: Collision[]; count: number }[] = [];
    for (const { depth, normal, face } of directionsToTry) {
      if (!face || Math.abs(scene[j].center.clone().sub(scene[i].center).dot(normal)) < EPS) continue;
      for (const k of [i, j]) {
        if (!movable[k]) continue;
        const updated = scene.slice();
        const group = new Set(rigidGroup(k));
        const shiftedHits: Collision[] = [];
        let valid = true;
        // A Set iterator picks up members added during traversal.
        for (const m of group) {
          const before = scene[m];
          const center = before.center.clone().addScaledVector(normal, k === i ? -depth : depth);
          const distance = center.distanceTo(boxes[m].center);
          const lift = center.y - before.extent.y;
          const wasOnFloor = Math.abs(boxes[m].center.y - before.extent.y) < EPS;
          if (distance > Math.min(40, 2 * Math.min(before.half[1], before.half[2])) + EPS
            || (grounded && (lift < -EPS || (wasOnFloor && lift > EPS)))) {
            valid = false;
            break;
          }
          const after = { ...before, center };
          updated[m] = after;
          valid = scene.every((other, index) => {
            if (group.has(index)) return true;
            const old = contact(before, other, CONTACT_MM);
            const next = contact(after, other, CONTACT_MM);
            if (!canStay(before, after, other, old, next)) {
              if (!isFlushSupport(old) || !movable[index] || index === i || index === j) return false;
              for (const member of rigidGroup(index)) group.add(member);
            } else if (next && next.depth > OVERLAP_MM + EPS) {
              shiftedHits.push({ i: m, j: index, ...next });
            }
            return true;
          });
          if (!valid) break;
        }
        if (!valid) continue;
        // Within-group intersections are unchanged by a rigid translation.
        const nextHits = hits.filter((pair) => group.has(pair.i) === group.has(pair.j))
          .concat(shiftedHits.filter((pair) => !group.has(pair.j)));
        if (nextHits.length < hits.length) candidates.push({ scene: updated, hits: nextHits, count: group.size });
      }
    }
    for (const candidate of candidates.sort((a, b) => a.count - b.count || a.hits.length - b.hits.length)) {
      const result = solve(candidate.scene, candidate.hits);
      if (result) return result;
    }
    return null;
  };
  const result = solve(boxes, initial);
  const unresolved = '无法在保持尺寸和原有支撑连接的同时消除全部干涉，请手动调整。';
  if (!result) {
    // Refer to the original scene, never an intermediate candidate from the search.
    const ambiguous = initial.find(({ i, j, normal, face }) => face && movable[i] !== movable[j]
      && Math.abs(boxes[j].center.clone().sub(boxes[i].center).dot(normal)) < EPS);
    if (ambiguous) {
      const {i, j, normal} = ambiguous;
      const axis = basis.findIndex(v => Math.abs(v.dot(normal)) > 1 - EPS);
      const direction = ['左右','上下','前后'][axis] || '';
      const first = items.findIndex(item => item === boxes[i].item) + 1;
      const second = items.findIndex(item => item === boxes[j].item) + 1;
      return fail(`零件 #${first} 和 #${second} 的${direction}中心线重合，无法判断型材应该贴在哪一侧。请先核对安装位置。`, pairIds(ambiguous));
    }
    return fail(unresolved);
  }
  const moves: Move[] = [];
  const positions = new Map<string, Vec3>();
  result.forEach((box, index) => {
    if (box === boxes[index]) return;
    const delta = box.center.clone().sub(boxes[index].center).toArray().map(roundMm) as Vec3;
    if (!delta.some(Boolean)) return;
    if (!box.item.autoEndCap) moves.push({ id: box.item.id, delta });
    positions.set(box.item.id, box.item.position.map((v, axis) => v + delta[axis]) as Vec3);
  });
  const repaired = items.map((item) => {
    const position = positions.get(item.id);
    return position ? { ...item, position } : item;
  });
  return inspectInterference(repaired).length ? fail(unresolved) : { items: repaired, moves };
}
