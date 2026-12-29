import type { DIYSceneItem } from '../components/DIYDesigner';
import type { CartItem } from '../types';
import { groupCartItems } from './cartProjects';
import { holeFaceDimensions } from './customHole';
import { decodeDesignerSnapshot } from './designerCartSnapshot';
import { expandImportedSourceGeometries } from './importedSourceGeometrySharing';
import { PROFILE_COLOR_HEX } from './lightCustomPresets';
import { LightEuler, LightMathUtils, LightVector3 } from './lightMath3d';

type Vector = [number, number, number];
type Part = { center: Vector; size: Vector; rotation: Vector; color: string };
export type FactoryDesign = { lookFromLeft: boolean; parts: Part[] };

const vector = (v: unknown): v is Vector =>
  Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);

// Only geometry and swatches cross the preview-window boundary. Never print
// editable project names, price notes, source textures or scene metadata.
function outlinePart(item: DIYSceneItem): Part | undefined {
  if (!item || item.hiddenInScene || item.catalogPreviewOnly || item.importedBomOnly || item.sourceMesh?.source?.visible === false
    || !vector(item.position) || !vector(item.rotation)) return;
  let center = item.position;
  const worldCenter = (offset: Vector) => new LightVector3(...offset)
    .applyEuler(new LightEuler(...item.rotation.map(LightMathUtils.degToRad)))
    .add(new LightVector3(...item.position)).toArray();
  let size: Vector;
  if (item.kind === 'imported_component' && item.sourceMesh?.boundsMm) {
    // An imported mesh can have its origin outside the part. Its local
    // bounding box gives the outline without copying triangles or textures.
    const { min, max } = item.sourceMesh.boundsMm;
    if (!vector(min) || !vector(max)) return;
    size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
    center = worldCenter([(max[0] + min[0]) / 2, (max[1] + min[1]) / 2, (max[2] + min[2]) / 2]);
  } else if (item.kind === 'profile' || item.kind === 'end_cap') {
    const { span, thickness } = holeFaceDimensions(item.variantId || item.accessoryProfileSize || '2020', 'A');
    size = [item.kind === 'profile' ? item.length : item.thickness, thickness, span];
  } else if (item.kind === 'foot' || item.kind === 'caster') {
    // The designer uses the floor contact as the origin of these supports.
    size = [item.width, item.height, item.thickness];
    center = worldCenter([0, item.height / 2, 0]);
  } else if (item.kind === 'plate' || item.kind === 'pegboard' || item.kind === 'marine_board'
    || item.kind === 'cabinet_door' || item.kind === 'tee_connector'
    || (item.kind === 'shelf_support' && item.shelfSupportType === 'linear')) {
    size = [item.width, item.height, item.kind === 'cabinet_door' ? item.thickness || 18 : item.thickness];
  } else return;
  if (!size.every(n => Number.isFinite(n) && n > 0)) return;
  const hex = item.colorHex || PROFILE_COLOR_HEX[item.colorId];
  const color = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#c5cdd5';
  return { center, size, rotation: item.rotation, color };
}

export function factoryDesignFromItems(items: DIYSceneItem[], lookFromLeft: boolean): FactoryDesign | undefined {
  const parts = items.map(outlinePart).filter((part): part is Part => Boolean(part));
  return parts.length ? { parts, lookFromLeft } : undefined;
}

// Read the top-level project before expanding furniture or merging identical
// cuts. A surviving row in a partially checked-out project has the full design.
export function factoryDesigns(cart: CartItem[]): FactoryDesign[] {
  return groupCartItems(cart, true).flatMap(({ project, rows }) => {
    if (!project) return [];
    const snapshot = rows.find(row => row.config?.designerSnapshot)?.config.designerSnapshot;
    if (typeof snapshot !== 'string') return [];
    try {
      const doc = decodeDesignerSnapshot(snapshot, true);
      if (doc?.format !== 'mengkaile-diy' || !Array.isArray(doc.items)) return [];
      const items = expandImportedSourceGeometries(doc.items as DIYSceneItem[], doc.sourceGeometries);
      const params = doc.finishedFurniture?.parameters;
      const lookFromLeft = params?.layout === 'corner' && params.returnSide === 'right';
      const design = factoryDesignFromItems(items, lookFromLeft);
      return design ? [design] : [];
    } catch {
      // An unreadable historical snapshot must not prevent issuing the BOM.
      return [];
    }
  });
}

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const axes = [0, 1, 2] as const;
const shade = (color: string, light: number) =>
  '#' + [1, 3, 5].map(i => Math.round(parseInt(color.slice(i, i + 2), 16) * light)
    .toString(16).padStart(2, '0')).join('');

// Orthographic projection, Y up, XYZ rotations in degrees. Use a single
// viewBox for the whole assembly so portrait and wide projects both fit A4.
export function projectFactoryDesign({ parts, lookFromLeft }: FactoryDesign) {
  const side = lookFromLeft ? -1 : 1;
  const yaw = side * Math.PI / 6, pitch = Math.PI / 9;
  const right: Vector = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const view: Vector = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const up = new LightVector3(...view).cross(new LightVector3(...right)).toArray();
  let left = Infinity, top = Infinity, bottom = -Infinity, rightEdge = -Infinity;
  const boxes = parts.map(({ center, size, rotation, color }) => {
    const euler = new LightEuler(...rotation.map(LightMathUtils.degToRad));
    const basis = axes.map(i => new LightVector3(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0).applyEuler(euler));
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    const corners = Array.from({ length: 8 }, (_, bits) => {
      const point = new LightVector3(...center);
      for (const i of axes) point.addScaledVector(basis[i], size[i] * (bits & (1 << i) ? 0.5 : -0.5));
      const world = point.toArray();
      for (const i of axes) {
        const value = i === 0 ? side * world[i] : world[i];
        min[i] = Math.min(min[i], value);
        max[i] = Math.max(max[i], value);
      }
      const x = dot(world, right), y = -dot(world, up);
      left = Math.min(left, x);
      rightEdge = Math.max(rightEdge, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      return x.toFixed(2) + ',' + y.toFixed(2);
    });
    const faces = basis.flatMap((normal, axis) => {
      const direction = dot(normal.toArray(), view);
      if (Math.abs(direction) < 1e-6) return [];
      const start = direction > 0 ? 1 << axis : 0;
      const a = 1 << ((axis + 1) % 3), b = 1 << ((axis + 2) % 3);
      const points = [start, start | a, start | a | b, start | b].map(index => corners[index]).join(' ');
      const light = 0.7 + 0.28 * Math.abs(normal.y) + 0.16 * Math.abs(normal.z);
      return [{ points, fill: shade(color, Math.min(light, 1)) }];
    });
    return { min, max, faces, depth: dot(center, view) };
  });

  // A long front post can be centred behind a high shelf. Draw separated
  // boxes back to front using their extents, not only their centre depths.
  boxes.sort((a, b) => a.depth - b.depth);
  const painted = new Set<typeof boxes[number]>();
  const faces: typeof boxes[number]['faces'] = [];
  const paint = (box: typeof boxes[number]) => {
    if (painted.has(box)) return;
    painted.add(box);
    for (const other of boxes) {
      if (painted.has(other)) continue;
      if (axes.some(i => other.max[i] <= box.min[i] + 0.001)
        && !axes.some(i => other.min[i] >= box.max[i] - 0.001)) paint(other);
    }
    faces.push(...box.faces);
  };
  // On large assemblies retain all parts, with a depth sort only. Pairwise
  // ordering otherwise costs quadratic time and can exhaust the call stack.
  if (boxes.length <= 512) boxes.forEach(paint);
  else for (const box of boxes) faces.push(...box.faces);
  const width = rightEdge - left, height = bottom - top;
  const scale = Math.min(640 / width, 276 / height);
  return {
    faces, viewBox: [left, top, width, height].join(' '),
    height: Math.ceil(height * scale) + 12, strokeWidth: 0.65 / scale,
  };
}
