import * as THREE from 'three';
import type { LightColumn } from './lightCustomColumns';
import { CABINET_DOOR_DEPTH_MM, CABINET_DOOR_FACE_GAP_MM } from './parametricFurniture';

export interface LightColumnPicker {
  columns: LightColumn[];
  selected?: LightColumn;
  overlay: boolean;
  onSelect: (key: string | null, source?: '3d' | 'panel') => void;
}

const faceZ = (bay: LightColumn, overlay: boolean) =>
  bay.depth / 2 + (bay.door && overlay ? CABINET_DOOR_FACE_GAP_MM + CABINET_DOOR_DEPTH_MM : 0);

// Intersect the open front even when it has no mesh. Leave frame members, the
// back view and modified clicks available to the existing part-selection tools.
export function pickLightColumn(
  ray: THREE.Ray,
  picker: LightColumnPicker,
  scale: number,
  isColumnOpen?: (columnKey: string) => boolean,
) {
  if (ray.direction.z > -0.05) return;
  return picker.columns.find(bay => {
    const useOverlay = picker.overlay && !isColumnOpen?.(bay.key);
    const t = (faceZ(bay, useOverlay) / scale - ray.origin.z) / ray.direction.z;
    if (t < 0) return false;
    const x = (ray.origin.x + t * ray.direction.x) * scale;
    const y = (ray.origin.y + t * ray.direction.y) * scale;
    const margin = bay.door && useOverlay ? 1.5 : bay.postWidth / 2;
    return bay.left + margin < x && x < bay.right - margin && bay.bottom + margin < y && y < bay.top - margin;
  });
}

// Kept outside the assembly group so this guide cannot affect picking, bounds, screenshots of production parts or BOM.
export function createLightColumnMarker(scene: THREE.Scene, scale: number, selected: boolean) {
  const face = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({
    color: selected ? 0x169578 : 0x9bdcc2, transparent: true, opacity: selected ? 0.14 : 0.09, depthWrite: false,
  }));
  const line = new THREE.LineSegments(new THREE.EdgesGeometry(face.geometry), new THREE.LineBasicMaterial({
    color: selected ? 0x00684d : 0x268f78, transparent: true, depthWrite: false,
  }));
  face.renderOrder = 20;
  line.renderOrder = 21;
  face.add(line);
  scene.add(face);
  face.visible = false;
  return {
    show(bay?: LightColumn, overlay = false) {
      face.visible = !!bay;
      if (!bay) return;
      face.scale.set((bay.right - bay.left - 5) / scale, (bay.top - bay.bottom - 5) / scale, 1);
      face.position.set((bay.left + bay.right) / (2 * scale), (bay.top + bay.bottom) / (2 * scale),
        (faceZ(bay, overlay) + 2) / scale);
    },
    dispose() {
      scene.remove(face);
      face.geometry.dispose();
      face.material.dispose();
      line.geometry.dispose();
      line.material.dispose();
    },
  };
}
