import { BOARD_PRODUCT_RULES } from '../data/boardProductRules';

/** All coordinates in mm from the finished board's lower left, viewed from the front. */
export type PegMaterial = 'aluminum' | 'iron' | 'marine';
export type PegPattern = 'ikea' | 'square' | 'round';
export interface Point { x: number; y: number }
export type PegMount = { type: 'none' } | { type: 'panel' } | { type: 'through'; offset: number } | { type: 'keyhole' } | { type: 'side' };
export interface PegOptions {
  pattern: PegPattern;
  diameter: number;
  pitch: number;
  mount: PegMount;
}
export interface PegSpec extends PegOptions {
  material: PegMaterial;
  thickness: number;
  width: number;
  height: number;
}
export interface PegboardPlan extends PegSpec {
  cutWidth: number;
  cutHeight: number;
  inset: number; // front rim per side
  depth: number; // side depth
  back: number; // back rim per side
  holeWidth: number;
  holeHeight: number;
  radius: number;
  holes: Point[];
  through: Point[]; // diameter 6
  keyholes: Point[]; // lower / large circle centres on the back
  sideHoles: Point[]; // one side, repeated on left and right. X from front, Y from bottom.
}

// From the confirmed obround array on codex/p1-pegboard-preview-20261106.
// The old 10 mm perimeter is superseded by the full width of the metal return.
export const PEG_IKEA = { width: 5, height: 15, pitch: 40 } as const;
export const PEG_SQUARE = { width: 10, radius: 1, pitch: 38 } as const;
export const PEG_ROUND_METAL = { diameter: 6, pitches: [25, 30] } as const;
export const PEG_ROUND_MARINE = { diameter: 15, pitch: 100 } as const;
export const PEG_EDGE = 20;
export const THROUGH_INSET = 10.5;
export const THROUGH_DIAMETER = 6;
export const HANGER_END = 80;
// The M6 screw rests in the upper slot. Its centre, not the entry, sets the wall drilling datum.
export const KEYHOLE_M6 = { head: 13, neck: 6.6, travel: 10, inset: 10.5 } as const;

export const PEG_THICKNESSES: Record<PegMaterial, readonly number[]> = {
  aluminum: BOARD_PRODUCT_RULES.pegboard.publicThicknessesMm,
  iron: [1],
  marine: BOARD_PRODUCT_RULES.marineBoard.selectableThicknessesMm,
};
export const MARINE_PEG_THICKNESS_OPTIONS = PEG_THICKNESSES.marine;

export function frameDimensions(material: PegMaterial, thickness: number) {
  if (material === 'marine') return { inset: 0, depth: thickness, back: 0 };
  return { inset: thickness === 5 ? 3 : 1.5, depth: thickness === 5 ? 25 : 18, back: PEG_EDGE };
}

/** Preserve customer-entered values while editing. Missing dimensions use the material defaults. */
export function productPegHoles(material: PegMaterial, pattern?: PegPattern, pitch?: number, diameter?: number): Pick<PegSpec, 'pattern' | 'pitch' | 'diameter'> {
  const wood = material === 'marine';
  const selected = pattern === 'ikea' || pattern === 'square' || pattern === 'round' ? pattern : wood ? 'round' : 'ikea';
  const roundPitch = pitch ?? (wood ? PEG_ROUND_MARINE.pitch : PEG_ROUND_METAL.pitches[0]);
  return {
    pattern: selected,
    diameter: diameter ?? (wood ? PEG_ROUND_MARINE.diameter : PEG_ROUND_METAL.diameter),
    pitch: selected === 'ikea' ? PEG_IKEA.pitch : selected === 'square' ? PEG_SQUARE.pitch : roundPitch,
  };
}

export function defaultThroughOffset(height: number): number {
  const h = Math.max(101, Math.round(Number(height) || 400));
  return Math.min(100, Math.max(PEG_EDGE, Math.floor((h - THROUGH_DIAMETER - 1) / 2)));
}

export function defaultPegSpec(material: PegMaterial): PegSpec {
  return {
    material, width: 500, height: 400,
    thickness: material === 'marine' ? 12 : PEG_THICKNESSES[material][0],
    ...productPegHoles(material),
    mount: material === 'marine' ? { type: 'panel' } : { type: 'through', offset: defaultThroughOffset(400) },
  };
}

/** Keep opposite margins equal, including when a decimal pitch fits the span exactly. */
export function buildPegboardGrid(width: number, height: number, holeWidth: number, holeHeight: number,
  pitch: number, edge: number, staggered: boolean): Point[] {
  const step = staggered ? pitch / 2 : pitch;
  const count = (length: number, size: number) => Math.floor((length - 2 * edge - size) / step + 1e-9) + 1;
  const nx = count(width, holeWidth), ny = count(height, holeHeight);
  if (staggered && (nx === 1 || ny === 1)) {
    return buildPegboardGrid(width, height, holeWidth, holeHeight, pitch, edge, false);
  }
  if (!(step > 0 && nx > 0 && ny > 0 && nx * ny <= 20000)) return [];
  const x0 = (width - (nx - 1) * step) / 2, y0 = (height - (ny - 1) * step) / 2;
  const points: Point[] = [];
  for (let row = 0; row < ny; row++) {
    for (let col = staggered ? row % 2 : 0; col < nx; col += staggered ? 2 : 1) {
      points.push({ x: Math.round((x0 + col * step) * 1e6) / 1e6, y: Math.round((y0 + row * step) * 1e6) / 1e6 });
    }
  }
  return points;
}

// Apply the same sub-millimetre precision on reopened links as on editable fields.
const positiveTenth = (n: number) => n > 0 && Number.isSafeInteger(n * 10);

export function buildPegboardPlan(spec: PegSpec): PegboardPlan {
  const { width, height, material, thickness, pattern, diameter, mount } = spec;
  const marine = material === 'marine';
  if (!PEG_THICKNESSES[material]?.includes(thickness)) throw new Error('板厚与材质不匹配。');
  const min = marine ? 1 : 101;
  const long = marine ? BOARD_PRODUCT_RULES.marineBoard.maxWidthMm : BOARD_PRODUCT_RULES.pegboard.maxLongSideMm;
  const short = marine ? BOARD_PRODUCT_RULES.marineBoard.maxHeightMm : BOARD_PRODUCT_RULES.pegboard.maxShortSideMm;
  if (![width, height].every(n => Number.isInteger(n) && n >= min && n <= long) || Math.min(width, height) > short)
    throw new Error(`请填写整数尺寸，单边至少 ${min} mm，最大 ${long} × ${short} mm，可横竖互换。`);
  const { inset, depth, back } = frameDimensions(material, thickness);
  const ikea = pattern === 'ikea';
  const square = pattern === 'square';
  if (!ikea && !square && pattern !== 'round') throw new Error('请选择孔型。');
  if (pattern === 'round' && !(positiveTenth(diameter) && positiveTenth(spec.pitch) && diameter < spec.pitch))
    throw new Error('圆孔直径和中心距均按 0.1 mm 递增，中心距须大于直径。');
  const holeWidth = ikea ? PEG_IKEA.width : square ? PEG_SQUARE.width : diameter;
  const holeHeight = ikea ? PEG_IKEA.height : holeWidth;
  const pitch = ikea ? PEG_IKEA.pitch : square ? PEG_SQUARE.pitch : spec.pitch;
  const radius = square ? PEG_SQUARE.radius : holeWidth / 2;
  // A plywood panel has the same clear perimeter as metal, without a physical return.
  if (width < 2 * PEG_EDGE + holeWidth || height < 2 * PEG_EDGE + holeHeight)
    throw new Error(`四边各留 ${PEG_EDGE} mm 后放不下完整孔，请增大板面或减小孔尺寸。`);
  const holes = buildPegboardGrid(width, height, holeWidth, holeHeight, pitch, PEG_EDGE, ikea);
  if (!holes.length) throw new Error('孔位过多，请增大中心距或减小板面尺寸。');

  const through: Point[] = [], keyholes: Point[] = [], sideHoles: Point[] = [];
  if (marine && mount.type !== 'panel' && mount.type !== 'none')
    throw new Error('海洋板洞洞板仅加工挂件孔。');
  if (mount.type === 'through') {
    const { offset } = mount;
    const i = THROUGH_INSET;
    if (!(positiveTenth(offset) && offset >= PEG_EDGE && 2 * offset + THROUGH_DIAMETER < height))
      throw new Error('左右两侧各需放下两个独立通孔。请调整上下端距（至少 20 mm，步长 0.1 mm）或增加板高。');
    for (const x of [i, width - i]) for (const y of [offset, height - offset]) through.push({ x, y });
  } else if (mount.type === 'keyhole') {
    const { head, neck, travel, inset: side } = KEYHOLE_M6;
    const span = travel + (head + neck) / 2;
    if (height - 2 * HANGER_END <= span)
      throw new Error(`上下葫芦孔会重叠，成品高度至少需 ${Math.floor(2 * HANGER_END + span) + 1} mm。`);
    for (const x of [side, width - side]) {
      for (const anchor of [HANGER_END, height - HANGER_END]) keyholes.push({ x, y: anchor - travel });
    }
  } else if (mount.type === 'side') {
    if (height - 2 * HANGER_END <= THROUGH_DIAMETER)
      throw new Error(`上下侧安装孔会重叠，成品高度至少需 ${2 * HANGER_END + THROUGH_DIAMETER + 1} mm。`);
    for (const y of [HANGER_END, height - HANGER_END]) sideHoles.push({ x: depth / 2, y });
  } else if (mount.type === 'panel') {
    if (!marine) throw new Error('金属洞洞板请选择安装方式。');
  } else if (mount.type !== 'none') throw new Error('请选择安装方式。');

  return {
    ...spec, pitch, cutWidth: width - 2 * inset, cutHeight: height - 2 * inset,
    inset, depth, back, holeWidth, holeHeight, radius, holes, through, keyholes, sideHoles,
  };
}
