import { ProductType, type CartItem, type Language } from '../types';
import { IRON_BOARD_WEIGHT_PER_SQM, MARINE_BOARD_WEIGHT_PER_SQM } from './quickQuoteCatalog';
import { defaultThroughOffset, HANGER_END, THROUGH_DIAMETER, productPegHoles, type PegMaterial, type PegMount, type PegSpec } from './pegboardPlan';

export function isPegboardDoor(item: CartItem) {
  const cfg = item.config || {};
  return cfg.doorPanelType === 'pegboard' || cfg.doorMaterial === 'pegboard'
    || (item.product.type === ProductType.PEGBOARD && !!cfg.cabinetDoor);
}

export function isPegboardPart(item: CartItem) {
  return item.product.type === ProductType.PEGBOARD || item.product.id === 'p1' || isPegboardDoor(item);
}

export function pegMountLabel(mount: PegMount, language: Language): string {
  switch (mount.type) {
    case 'panel': return { cn: '无框，仅加工挂件孔', en: 'Unframed, pattern only', jp: '枠なし、掛け穴のみ' }[language];
    case 'none': return { cn: '柜门面板 · 随门框安装', en: 'Door panel · mounted in door frame', jp: '扉パネル · 扉枠に取付' }[language];
    case 'through': return { cn: '左右通孔', en: 'Through holes', jp: '左右貫通穴' }[language]
      + ` 4 × Ø${THROUGH_DIAMETER} · ` + { cn: '上下端距', en: 'End offset', jp: '上下端距離' }[language] + ` ${mount.offset} mm`;
    case 'side': return { cn: '左右侧框安装孔', en: 'Side rail holes', jp: '側面取付穴' }[language]
      + ` 4 × Ø${THROUGH_DIAMETER} · ` + { cn: '上下端距', en: 'End offset', jp: '上下端距離' }[language] + ` ${HANGER_END} mm`;
    case 'keyhole': return { cn: '背框葫芦孔', en: 'Rear keyholes', jp: '背面ダルマ穴' }[language] + ' 4 × M6';
  }
}

export function isMarineBoardItem(item: CartItem) {
  return item.product.type === ProductType.MARINE_BOARD
    || (item.product.type === ProductType.PEGBOARD && item.config?.boardMaterial === 'marine');
}

export function isIronBoardItem(item: CartItem) {
  const cfg = item.config || {};
  return cfg.boardMaterial === 'iron'
    && [ProductType.PEGBOARD, ProductType.ALUMINUM_PLATE, ProductType.CABINET_DOOR].includes(item.product.type);
}

/** Freight uses actual area. The per-board minimum is only for pricing. */
export function ironBoardShippingWeightKg(item: CartItem): number {
  if (!isIronBoardItem(item)) return 0;
  const cfg = item.config || {};
  const area = Number(cfg.areaSqm) > 0
    ? Number(cfg.areaSqm)
    : Number(cfg.width || 0) * Number(cfg.height || 0) / 1_000_000;
  return IRON_BOARD_WEIGHT_PER_SQM * Math.max(0, area) * item.quantity;
}

// Keep historical P6 thicknesses when calculating shipping on older orders.
const marineWeightPerSqm: Record<number, number> = { 6: 4, 9: 6, 15: 10, ...MARINE_BOARD_WEIGHT_PER_SQM };

/** Freight uses actual area. The per-board minimum is only for pricing. */
export function marineBoardShippingWeightKg(item: CartItem): number {
  if (!isMarineBoardItem(item)) return 0;
  const cfg = item.config || {};
  const area = Number(cfg.areaSqm) > 0
    ? Number(cfg.areaSqm)
    : Number(cfg.width || 0) * Number(cfg.height || 0) / 1_000_000;
  return (marineWeightPerSqm[Number(cfg.thickness)] || 0) * Math.max(0, area) * item.quantity;
}

function pegboardMaterial(item: CartItem): PegMaterial {
  const material = item.config?.boardMaterial;
  return material === 'iron' || material === 'marine' ? material : 'aluminum';
}

export function pegboardMaterialLabel(item: CartItem, language: Language): string {
  return {
    aluminum: { cn: '铝板', en: 'Aluminum', jp: 'アルミ' },
    iron: { cn: '镀锌板', en: 'Galvanized steel', jp: '亜鉛めっき鋼板' },
    marine: { cn: '海洋板（无框）', en: 'Marine plywood (unframed)', jp: '耐水合板（枠なし）' },
  }[pegboardMaterial(item)][language];
}

/** Resolve legacy orders without a hole snapshot to their original catalog pattern. */
export function cartPegboardSpec(item: CartItem): PegSpec {
  const material = pegboardMaterial(item);
  const cfg = item.config || {};
  const holes = productPegHoles(material, cfg.pegHolePattern, cfg.pegHolePitch, cfg.pegHoleDiameter);
  const door = isPegboardDoor(item);
  // A finished door depth of 18 mm is not the thickness of its metal face.
  const thickness = door ? cfg.panelThickness ?? cfg.materialThicknessMm ?? (material === 'iron' ? 1 : 2) : cfg.thickness;
  const height = Number(cfg.height);
  const rawMount = cfg.pegMount;
  const metalMount: PegMount =
    rawMount?.type === 'keyhole' || rawMount?.type === 'side'
      ? rawMount
      : rawMount?.type === 'through' && Number(rawMount.offset) >= 20 && 2 * Number(rawMount.offset) + THROUGH_DIAMETER < height
        ? { type: 'through', offset: Number(rawMount.offset) }
        : { type: 'through', offset: defaultThroughOffset(height) };
  return {
    material, ...holes,
    width: Number(cfg.width), height, thickness: Number(thickness),
    // Loose metal pegboards always carry mounting holes; only door panels hang on their frame.
    mount: material === 'marine' ? { type: 'panel' } : door ? { type: 'none' } : metalMount,
  };
}
