import * as THREE from 'three';
import type { DIYSceneItem } from '../components/DIYDesigner';
import type { LightColumn } from './lightCustomColumns';
import { CABINET_DOOR_DEPTH_MM } from './parametricFurniture';
import { flatRunnerPreviewTravel, isFlatPushSlide } from './flatPushSlide';

export const cabinetDoorRenderedThickness = (item: DIYSceneItem) => (
  item.doorMaterial === 'marine'
    ? Math.max(12, item.thickness || 18)
    : CABINET_DOOR_DEPTH_MM
);

export const doorHandleMm = { inset: 24, offset: 9, radius: 3.5 } as const;
const hingeSide = (item: DIYSceneItem) => (item.doorPairSide || item.openingSide) === 'right' ? 1 : -1;
const hingeX = (item: DIYSceneItem) => item.position[0] + hingeSide(item) * item.width! / 2;

// Opposite hinges can share a post. Keep each handle on its own side of
// the seam, even if the other door is already open. All lengths in mm.
function openAngle(item: DIYSceneItem, doors: DIYSceneItem[]) {
  const side = hingeSide(item);
  const x = hingeX(item);
  const reach = doorHandleMm.offset + doorHandleMm.radius + 1.5;
  const arm = Math.max(item.width! / 2, item.width! - doorHandleMm.inset);
  let clearance = 0;
  for (const other of doors) {
    if (hingeSide(other) === side) continue;
    const gap = (hingeX(other) - x) * side;
    if (gap < 0 || gap >= 2 * reach) continue;
    if (Math.abs(item.position[1] - other.position[1]) >= (item.height! + other.height!) / 2) continue;
    clearance = Math.max(clearance, reach - gap / 2);
  }
  return side * Math.acos(Math.min(1, clearance / arm));
}

const travelMs = 520;
type Leaf = {
  key: string;
  column?: string;
  angle: number;
  group?: THREE.Group;
  open: boolean;
  progress: number;
  lastTime: number;
  drawer?: Array<{ part: THREE.Object3D; homeZ: number; travel: number }>;
};

// The trial uses two consecutive phases on one reversible timeline. A closing
// door must wait until the entire box is behind the door plane again.
const openLimit = (leaf: Leaf) => leaf.drawer ? 2 : 1;
const target = (leaf: Leaf) => leaf.open ? openLimit(leaf) : 0;

// A single reversible curve keeps the panel, frame, handle and pick volumes
// together. The cabinet faces +Z, so the left hinge turns clockwise about Y.
function applyPose(leaf: Leaf) {
  if (!leaf.group) return;
  const fraction = THREE.MathUtils.smoothstep(leaf.progress, 0, 1);
  leaf.group.rotation.y = leaf.angle * fraction;
  leaf.group.updateMatrixWorld(true);
  if (leaf.drawer) {
    const extension = THREE.MathUtils.smoothstep(leaf.progress, 1, 2);
    for (const { part, homeZ, travel } of leaf.drawer) {
      part.position.z = homeZ + extension * travel;
      part.updateMatrixWorld(true);
    }
  }
}

/** Transient viewport state. No open angle or pivot is written to the design. */
export class LightDoorPreview {
  private leaves = new Map<string, Leaf>();
  private hitboxes: THREE.Object3D[] = [];
  private moving = false;

  // Rebuilt templates assign fresh door IDs. Keep the pose by opening,
  // pair side and stacked row, dropping removed leaves and old mesh references.
  bind(preset: string | undefined, items: readonly DIYSceneItem[], groups: Map<string, THREE.Group>,
    columns: readonly LightColumn[], scale: number) {
    const previous = new Map(Array.from(this.leaves.values(), leaf => [leaf.key, leaf]));
    this.leaves.clear();
    this.hitboxes = [];
    this.moving = false;
    if (!preset) return;
    const doors = items.filter(i => i.kind === 'cabinet_door' && i.width && i.height);
    const trial = preset === 'inset-drawer-sample' && doors.length === 1 && items.find(i => i.kind === 'shelf_support' && isFlatPushSlide(i));
    for (const item of doors) {
      const group = groups.get(item.id);
      const column = columns.find(c => c.left < item.position[0] && item.position[0] < c.right)?.key;
      const hinge = hingeSide(item);
      const row = item.attachmentKey?.match(/:ROWS:\d+:\d+$/)?.[0] || '';
      const opening = column === undefined ? item.attachmentKey || item.id : columns.length + '/' + column + row;
      const key = [preset, opening, item.doorPairSide || 'single', hinge].join('|');
      const old = previous.get(key);
      const leaf: Leaf = {
        key, column, angle: openAngle(item, doors), group, open: old?.open ?? false,
        progress: old?.progress ?? 0, lastTime: old?.lastTime ?? 0,
      };
      this.leaves.set(item.id, leaf);
      if (!group) continue; // Hidden doors keep their state without a hit target.
      if (trial) {
        // Illustrate partial travel. The final stroke depends on the selected runner.
        const travel = flatRunnerPreviewTravel(trial.length || 300) / scale;
        leaf.drawer = [];
        for (const board of items) {
          if (board.kind !== 'marine_board' || !board.id.includes('-drawer-')) continue;
          const part = groups.get(board.id);
          if (part) leaf.drawer.push({ part, homeZ: board.position[2] / scale, travel });
        }
        for (const part of groups.get(trial.id)?.children || []) {
          if (part.userData.drawerTravelRatio) {
            leaf.drawer.push({ part, homeZ: 0, travel: part.userData.drawerTravelRatio * travel });
          }
        }
      }
      const hitbox = group.children.find(child => child.userData.selectionProxy);
      if (hitbox) this.hitboxes.push(hitbox);
      // Pivot on the front edge so the thickness swings into the same bay
      // and opposite hinges on a shared post do not cross one another.
      group.pivot = new THREE.Vector3(hinge * item.width / (2 * scale), 0, cabinetDoorRenderedThickness(item) / (2 * scale));
      applyPose(leaf);
      if (leaf.progress !== target(leaf)) this.moving = true;
    }
  }

  get action(): 'open' | 'close' | null {
    let visible = false;
    for (const leaf of this.leaves.values()) {
      if (!leaf.group) continue;
      if (leaf.open) return 'close';
      visible = true;
    }
    return visible ? 'open' : null;
  }

  hit(id: string | null) {
    const leaf = id && this.leaves.get(id);
    return leaf && leaf.group ? { id, column: leaf.column } : undefined;
  }

  isOpen(id: string) {
    const leaf = this.leaves.get(id);
    return Boolean(leaf?.group && leaf.open);
  }

  isColumnOpen(columnKey: string) {
    for (const leaf of this.leaves.values()) {
      if (leaf.group && leaf.column === columnKey && leaf.open) return true;
    }
    return false;
  }

  toggleColumn(now: number, columnKey: string) {
    const shouldClose = this.isColumnOpen(columnKey);
    for (const leaf of this.leaves.values()) {
      if (!leaf.group || leaf.column !== columnKey) continue;
      const nextOpen = !shouldClose;
      if (leaf.open === nextOpen) continue;
      leaf.open = nextOpen;
      leaf.lastTime = now;
      this.moving = true;
    }
  }

  /** Test whether a ray passes within comfortable click/touch reach of a door's handle. */
  hitsHandle(id: string, ray: THREE.Ray, scale: number) {
    const leaf = this.leaves.get(id);
    if (!leaf?.group) return false;
    const handle = leaf.group.children.find(child => child.userData.doorHandle);
    if (!handle) return false;
    const localRay = ray.clone().applyMatrix4(leaf.group.matrixWorld.clone().invert());
    const closest = localRay.closestPointToPoint(handle.position, new THREE.Vector3());
    const dx = Math.abs(closest.x - handle.position.x) * scale;
    const dz = Math.abs(closest.z - handle.position.z) * scale;
    const halfHeightMm = (handle instanceof THREE.Mesh && handle.geometry.boundingBox
      ? (handle.geometry.boundingBox.max.y - handle.geometry.boundingBox.min.y) * 0.5
      : 0.7) * scale;
    const dy = Math.max(0, Math.abs(closest.y - handle.position.y) * scale - halfHeightMm);
    return Math.hypot(dx, dz) <= 24 && dy <= 18;
  }

  // Hover only needs inexpensive boxes, even on doors with thousands of
  // pegboard holes. Pointer-down checks the actual occlusion in the scene.
  hover(raycaster: THREE.Raycaster) {
    const first = raycaster.intersectObjects(this.hitboxes, false)[0];
    return first && this.hit(first.object.userData.itemId);
  }

  toggle(now: number, id?: string) {
    const openAll = this.action === 'open';
    for (const [key, leaf] of this.leaves) {
      if (!leaf.group || (id !== undefined && key !== id)) continue;
      const open = id === undefined ? openAll : !leaf.open;
      if (leaf.open === open) continue;
      leaf.open = open;
      leaf.lastTime = now;
      this.moving = true;
    }
  }

  step(now: number, reducedMotion: boolean) {
    if (!this.moving) return false;
    this.moving = false;
    let changed = false;
    for (const leaf of this.leaves.values()) {
      if (!leaf.group || leaf.progress === target(leaf)) continue;
      const delta = reducedMotion ? openLimit(leaf) : Math.max(0, now - leaf.lastTime) / travelMs;
      leaf.lastTime = now;
      leaf.progress = THREE.MathUtils.clamp(leaf.progress + (leaf.open ? delta : -delta), 0, openLimit(leaf));
      applyPose(leaf);
      changed = true;
      if (leaf.progress !== target(leaf)) this.moving = true;
    }
    return changed;
  }
}
