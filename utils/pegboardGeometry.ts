import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildPegboardGrid, PEG_EDGE, PEG_IKEA, PEG_SQUARE, type PegSpec } from './pegboardPlan';

/** The analytic 5 × 15 mm profile, in a strip centred vertically on the holes. */
const slotPath = (x: number) => {
  const path = new THREE.Path();
  const radius = PEG_IKEA.width / 2;
  const halfStraight = (PEG_IKEA.height - PEG_IKEA.width) / 2;
  path.moveTo(x - radius, -halfStraight);
  path.lineTo(x - radius, halfStraight);
  path.absarc(x, halfStraight, radius, Math.PI, 0, true);
  path.lineTo(x + radius, -halfStraight);
  path.absarc(x, -halfStraight, radius, 0, Math.PI, true);
  path.closePath();
  return path;
};

function holePath(x: number, pattern: PegSpec['pattern'], diameter: number) {
  if (pattern === 'ikea') return slotPath(x);
  const path = new THREE.Path();
  if (pattern === 'round') {
    path.absarc(x, 0, diameter / 2, 0, -Math.PI * 2, true);
  } else {
    const r = PEG_SQUARE.radius, d = PEG_SQUARE.width / 2 - r;
    path.absarc(x - d, d, r, Math.PI, Math.PI / 2, true);
    path.absarc(x + d, d, r, Math.PI / 2, 0, true);
    path.absarc(x + d, -d, r, 0, -Math.PI / 2, true);
    path.absarc(x - d, -d, r, -Math.PI / 2, -Math.PI, true);
  }
  path.closePath();
  return path;
}

/** Through-slots in the designer's existing panel envelope, including door leaves. */
export const createPegboardGeometry = (
  widthMm: number, heightMm: number, thicknessMm: number, scale: number,
  options?: Pick<PegSpec, 'pattern' | 'diameter' | 'pitch'>,
): THREE.BufferGeometry => {
  if (![widthMm, heightMm, thicknessMm, scale].every(v => Number.isFinite(v) && v > 0)) {
    throw new Error('Invalid pegboard dimensions or scene scale');
  }
  const { pattern = 'ikea', diameter = 0, pitch = PEG_IKEA.pitch } = options || {};
  const ikea = pattern === 'ikea';
  const size = ikea ? PEG_IKEA.width : pattern === 'square' ? PEG_SQUARE.width : diameter;
  const holes = buildPegboardGrid(widthMm, heightMm, size, ikea ? PEG_IKEA.height : size, pitch, PEG_EDGE, ikea);
  if (!holes.length) return new THREE.BoxGeometry(widthMm / scale, heightMm / scale, thicknessMm / scale);

  const rows = new Map<number, number[]>();
  for (const { x, y } of holes) {
    if (!rows.has(y)) rows.set(y, []);
    rows.get(y)!.push(x - widthMm / 2);
  }
  // Triangulate one row at a time. Only the two stagger variants and the
  // bottom/top margins need separate triangulations, even on a full sheet.
  const templates = new Map<string, THREE.BufferGeometry>();
  const centers = [...rows.keys()].sort((a, b) => a - b);
  const strips = centers.map((center, index) => {
    const bottom = index === 0 ? -center : (centers[index - 1] - center) / 2;
    const top = index === centers.length - 1 ? heightMm - center : (centers[index + 1] - center) / 2;
    const xs = rows.get(center)!;
    const key = [bottom, top, ...xs].join(',');
    let template = templates.get(key);
    if (!template) {
      const shape = new THREE.Shape();
      shape.moveTo(-widthMm / 2, bottom);
      shape.lineTo(widthMm / 2, bottom);
      shape.lineTo(widthMm / 2, top);
      shape.lineTo(-widthMm / 2, top);
      shape.closePath();
      shape.holes = xs.map(x => holePath(x, pattern, diameter));
      template = new THREE.ExtrudeGeometry(shape, { depth: thicknessMm, bevelEnabled: false, curveSegments: 4 });
      template.deleteAttribute('uv');
      templates.set(key, template);
    }
    return new THREE.BufferGeometry().copy(template).translate(0, center - heightMm / 2, -thicknessMm / 2);
  });
  const merged = mergeGeometries(strips, false);
  templates.forEach(template => template.dispose());
  strips.forEach(strip => strip.dispose());
  if (!merged) throw new Error('Unable to construct pegboard geometry');
  merged.scale(1 / scale, 1 / scale, 1 / scale);
  merged.computeBoundingBox();
  return merged;
};
