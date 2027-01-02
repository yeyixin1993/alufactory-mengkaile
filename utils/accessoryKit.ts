import { ACCESSORY_ROWS, type AccessoryRow, type AccessoryColorMode } from '../data/accessoryCatalog';
import { selectProductSurface, type ProductSurfaceSelection } from '../data/productSurfaceProcesses';
import type { Language } from '../types';
import { hasConfirmedEndCapPrice, isAccessoryBulkEligible } from './accessoryPricing';

export const KIT_SCREW_DISCOUNT = 0.5;
/**
 * Owner-confirmed screw painting surcharge for No.3 aluminum angle:
 * - No.1 includes matching screws & T-nuts at ¥0 even when colored (paint fee temporarily waived).
 * - No.3 includes unpainted 304 screws & T-nuts at ¥0, and charges normal screw paint fee (+¥0.50/pc)
 *   on painted exterior screws when colored (unless the customer manually reverts screws to natural).
 */
export const NO3_PAINTED_SCREW_FEE = 0.5;

export const KIT_RATIOS: Record<string, [number, number]> = {
  '1': [2, 2],
  '2': [2, 2],
  '3': [2, 2],
  '7L': [4, 4],
  '7T': [4, 4],
  '9': [3, 0],
};

/**
 * Marine-board cover mount for No.3 (板子盖住型材): each 3号角码 carries one
 * profile-matched screw, one profile-matched T-nut and one self-tapping screw
 * instead of the default 2 + 2. The self-tapping fastener is the same M5×12 for
 * both the 20 and 30 series, priced on the single 2020 catalog row (unpainted 304).
 */
export const KIT_SELF_TAP_DEF_ID = '10_2020_m5x12_st';

// Only owner-confirmed installation specifications; never substitute a structural screw.
const SPECS: Record<string, Record<string, string>> = {
  '1515': { '3': 'm4x8_cap', '2': 'm4x12_cap', '7L': 'm4x6_cap', '7T': 'm4x6_cap', '9': 'm4x10_cs' },
  '2020': { '1': 'm5x10_cap', '3': 'm5x10_cap', '2': 'm5x14_cap', '7L': 'm5x8_cap', '7T': 'm5x8_cap', '9': 'm6x20_cs' },
  '3030': { '1': 'm6x12_cap', '3': 'm6x12_cap', '2': 'm6x16_cap', '7L': 'm6x12_cap', '7T': 'm6x12_cap', '9': 'm8x20_cs' },
};
const NUTS: Record<string, string> = { '1515': 'm4_tnut', '2020': 'm5_tnut', '3030': 'm6_tnut' };

export const roundKitMoney = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

type KitPaint = Pick<
  ProductSurfaceSelection,
  'colorId' | 'colorNames' | 'colorHex' | 'colorImageUrl' | 'surfaceProcess' | 'surfaceProcessName'
>;

export interface KitLine extends Partial<KitPaint> {
  id: string;
  code: number;
  name: string;
  series: string;
  imageKey?: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  isBulk: boolean;
  kitParentKey: string;
  kitRole: 'screw' | 'nut' | 'self_tap' | 'end_cap_screw';
  originalUnitPrice: number;
}

export interface KitCustomization {
  /**
   * Optional override for the visible kit screw color:
   * - undefined / 'follow': automatically follow parent accessory color via water_based paint
   * - 'natural': force 304 natural silver (unpainted)
   * - any catalog colorId: paint visible kit screws in that water_based color
   */
  screwColorId?: string;
  /** Optional total screw quantity override for this parent row. */
  screwQty?: number;
  /** Optional total T-nut quantity override for this parent row. */
  nutQty?: number;
  /** Optional total self-tapping wood screw quantity override (No.3 boardCover). */
  selfTapQty?: number;
  /** No.3 mounting mode: false = profile-to-profile (2 screws + 2 T-nuts), true = full-overlay wood board (1 screw + 1 T-nut + 1 self-tapping screw). */
  boardCover?: boolean;
}

export interface KitBuildOptions extends KitCustomization {
  /** Parent accessory colorId (e.g. 'green', 'apple_gold', 'natural'). */
  colorId?: string;
}

export function getAccessoryKit(defId: string, series: string, boardCover = false) {
  if (series === '4040') return null;
  const ratio = KIT_RATIOS[defId];
  const spec = SPECS[series]?.[defId];
  if (!ratio || !spec) return null;
  const screw = ACCESSORY_ROWS.find((r) => r.defId === `10_${series}_${spec}` && r.series === series);
  const nut = ratio[1]
    ? ACCESSORY_ROWS.find((r) => r.defId === `10_${series}_${NUTS[series]}` && r.series === series)
    : undefined;
  if (!screw || (ratio[1] && !nut)) return null;
  const isBoardCover = boardCover && defId === '3' && (series === '2020' || series === '3030');
  const selfTap = isBoardCover
    ? ACCESSORY_ROWS.find((r) => r.defId === KIT_SELF_TAP_DEF_ID && r.series === '2020')
    : undefined;
  return {
    screw,
    nut,
    selfTap,
    screws: isBoardCover ? 1 : ratio[0],
    nuts: isBoardCover ? 1 : ratio[1],
    selfTaps: isBoardCover && selfTap ? 1 : 0,
  };
}

/** Resolve the effective water-based paint selection for visible kit screws. */
export function resolveKitScrewPaint(
  parentColorMode: AccessoryColorMode,
  parentColorId?: string,
  screwColorOverride?: string,
): ProductSurfaceSelection | null {
  let targetColorId: string;
  if (screwColorOverride === 'natural') {
    targetColorId = 'natural';
  } else if (screwColorOverride && screwColorOverride !== 'follow') {
    targetColorId = screwColorOverride;
  } else {
    targetColorId = parentColorMode === 'colored' && parentColorId && parentColorId !== 'natural'
      ? parentColorId
      : 'natural';
  }
  if (!targetColorId || targetColorId === 'natural') return null;
  const paint = selectProductSurface('accessory', targetColorId, 'water_based');
  return paint?.surfaceProcess === 'water_based' ? paint : null;
}

export function buildAccessoryKitLines(
  defId: string,
  series: string,
  quantity: number,
  color: AccessoryColorMode,
  language: Language,
  parentKey = `${defId}::${series}`,
  membershipLevel?: unknown,
  options: KitBuildOptions = {},
): KitLine[] {
  if (isEndCapAccessory(defId, series)) {
    return buildEndCapKitLines(series, quantity, language, parentKey, membershipLevel);
  }
  const { boardCover = false, colorId, screwColorId, screwQty, nutQty, selfTapQty } = options;
  const kit = getAccessoryKit(defId, series, boardCover);
  if (!kit || quantity <= 0) return [];
  const no3Cover = boardCover && defId === '3' && (series === '2020' || series === '3030');

  // Visible exterior screws follow parent color (or screwColorId override) via water_based paint.
  // Hidden fasteners (T-nuts and self-tapping wood screws) are NEVER painted — always 304 natural!
  const screwPaint = resolveKitScrewPaint(color, colorId, screwColorId);

  const buildLine = (
    row: AccessoryRow,
    defaultPerPiece: number,
    overrideQty: number | undefined,
    role: KitLine['kitRole'],
    rowSeries = series,
  ): KitLine | null => {
    const qty = overrideQty !== undefined
      ? Math.max(0, Math.round(overrideQty))
      : defaultPerPiece * quantity;
    if (qty <= 0) return null;
    const isBulk = isAccessoryBulkEligible(qty, membershipLevel);
    const isHiddenFastener = role === 'nut' || role === 'self_tap' || Boolean(row.naturalOnly || row.unpaintedOnly);
    const painted = !isHiddenFastener && Boolean(screwPaint);
    const coating: Partial<KitPaint> = painted && screwPaint
      ? {
          colorId: screwPaint.colorId,
          colorNames: screwPaint.colorNames,
          colorHex: screwPaint.colorHex,
          colorImageUrl: screwPaint.colorImageUrl,
          surfaceProcess: 'water_based',
          surfaceProcessName: '水性漆',
        }
      : {};

    const originalUnitPrice = painted
      ? (isBulk ? row.price.coloredBulk : row.price.colored)
      : (isBulk ? row.price.naturalBulk : row.price.natural);

    let unitPrice: number;
    let tagText: string;
    if (defId === '1') {
      unitPrice = 0;
      tagText = painted
        ? { cn: '已含同色配发，暂免喷漆费', en: 'Included (paint fee waived)', jp: '同色同梱（塗装費無料）' }[language]
        : { cn: '已含配发，不另收费', en: 'Included', jp: '同梱（追加料金なし）' }[language];
    } else if (defId === '3') {
      if (painted) {
        unitPrice = NO3_PAINTED_SCREW_FEE;
        tagText = {
          cn: '含螺丝本体，仅收喷漆费',
          en: 'Screw included, paint fee only',
          jp: 'ねじ本体込み・塗装費のみ',
        }[language];
      } else {
        unitPrice = 0;
        tagText = isHiddenFastener
          ? { cn: '304本色隐藏 · 已含配发，不另收费', en: '304 natural hidden · Included', jp: '304素地（隠蔽）・同梱' }[language]
          : { cn: '已含配发，不另收费', en: 'Included', jp: '同梱（追加料金なし）' }[language];
      }
    } else {
      unitPrice = originalUnitPrice * KIT_SCREW_DISCOUNT;
      tagText = isHiddenFastener
        ? { cn: '304本色隐藏 · 套装五折', en: '304 natural · Kit 50%', jp: '304素地・セット50%OFF' }[language]
        : { cn: '套装五折', en: 'Kit 50%', jp: 'セット50%OFF' }[language];
    }

    return {
      ...coating,
      id: row.key,
      code: row.code,
      name: `${row.name[language]} · ${tagText}`,
      series: rowSeries,
      imageKey: row.imageKey || row.defId,
      quantity: qty,
      unitPrice,
      subtotal: roundKitMoney(unitPrice * qty),
      isBulk,
      kitParentKey: parentKey,
      kitRole: role,
      originalUnitPrice,
    };
  };

  const result: KitLine[] = [];
  const screwLine = buildLine(kit.screw, kit.screws, screwQty, 'screw');
  if (screwLine) result.push(screwLine);
  if (kit.nut) {
    const nutLine = buildLine(kit.nut, kit.nuts, nutQty, 'nut');
    if (nutLine) result.push(nutLine);
  }
  if (no3Cover && kit.selfTap) {
    const selfTapLine = buildLine(kit.selfTap, 1, selfTapQty, 'self_tap', kit.selfTap.series);
    if (selfTapLine) result.push(selfTapLine);
  }
  return result;
}

export const kitLinesTotal = (lines: KitLine[]) => roundKitMoney(lines.reduce((sum, line) => sum + line.subtotal, 0));

/** The countersunk screw bundled with each default end cap (¥0 随件，仅进 BOM). */
export const END_CAP_SCREW_DEF: Record<'2020' | '3030', string> = {
  '2020': 'endcap_2020_m6x8_cs',
  '3030': 'endcap_3030_m8x10_cs',
};

// The bundled screw is always supplied and has no optional kit controls.
export const isEndCapAccessory = (defId: string, series: string) =>
  hasConfirmedEndCapPrice(series) && defId === `end_cap_${series}`;

const endCapScrewRow = (series: string) => hasConfirmedEndCapPrice(series)
  ? ACCESSORY_ROWS.find(row => row.defId === END_CAP_SCREW_DEF[series] && row.series === series)
  : undefined;

// Previously saved lines used the wood screw role, despite fastening into a tapped end.
export const isEndCapScrewLine = (line: { id?: string; kitRole?: string }) =>
  line.kitRole === 'end_cap_screw'
  || (line.kitRole === 'self_tap' && Object.values(END_CAP_SCREW_DEF).includes(String(line.id).split('::')[0]));

/**
 * One end cap ships with exactly one countersunk screw that fastens it into the
 * tapped profile end. It is a hidden, bundled fastener (随件配发，不另收费) and is
 * deliberately NOT a scene item — it flows only into the packing / BOM lines, the
 * same way the No.3 self-tapping screw does, so it never touches the hole-fastener
 * estimate or the interference engine.
 */
export function buildEndCapKitLines(series: string, quantity: number, language: Language, parentKey: string, membershipLevel?: unknown): KitLine[] {
  const row = endCapScrewRow(series);
  const qty = Math.round(quantity);
  if (!row || !Number.isFinite(qty) || qty <= 0) return [];
  const included = { cn: '随端盖配发，不另收费', en: 'Included with end cap', jp: '同梱（追加料金なし）' }[language];
  return [{
    id: row.key, code: row.code,
    name: `${row.name[language]} · ${included}`,
    series: row.series, imageKey: row.imageKey || row.defId,
    quantity: qty, unitPrice: 0, subtotal: 0,
    isBulk: isAccessoryBulkEligible(qty, membershipLevel),
    kitParentKey: parentKey, kitRole: 'end_cap_screw', originalUnitPrice: row.price.natural,
  }];
}

/** Built-in hidden fastener note for accessories whose hardware is pre-assembled (e.g. No.5 set screws). */
export function getAccessoryBuiltInFastenerNote(defId: string, series: string, language: Language): string | null {
  if (isEndCapAccessory(defId, series)) {
    const screw = endCapScrewRow(series);
    if (!screw) return null;
    return {
      cn: `每个端盖含 1 颗 ${screw.name.cn}，不另收费`,
      en: `Each end cap includes one ${screw.name.en} screw`,
      jp: `キャップ1個につき${screw.name.jp}を1本同梱`,
    }[language];
  }
  if (defId === '5') {
    const spec = series === '3030' ? 'M6×8' : 'M5×6';
    return {
      cn: `自带隐藏顶丝（${spec} ×2 颗 · 槽内隐藏固定304本色，无需另配螺母）`,
      en: `Includes 2 built-in ${spec} set screws (hidden inside slot, 304 natural, no T-nut needed)`,
      jp: `隠し止めねじ付属（${spec} ×2本・溝内304素地・ナット不要）`,
    }[language];
  }
  return null;
}

/** True when a catalog row is a primary structural/functional accessory rather than a standalone No.10 fastener. */
export const isPrimaryAccessoryRow = (row: Pick<AccessoryRow, 'code'>): boolean => row.code !== 10;

export interface FastenerPairingMeta {
  kind: 'bracket_screw' | 'tee_screw' | 'hole_screw' | 'self_tap' | 't_nut';
  pairedLabel: string;
  mountingNote: string;
  requiresNut: boolean;
  recommendedNutRowKey?: string;
  recommendedNutName?: string;
  hiddenUnpainted: boolean;
}

const FASTENER_PAIRING_BY_DEF_ID: Record<
  string,
  {
    kind: FastenerPairingMeta['kind'];
    paired: Record<Language, string>;
    mounting: Record<Language, string>;
    nutSeries?: '1515' | '2020' | '3030';
    hidden?: boolean;
  }
> = {
  '10_1515_m4x6_cap': {
    kind: 'bracket_screw',
    paired: { cn: '配 1515：7号 L/T连接片', en: 'Fits 1515: No.7 L/T plates', jp: '1515用：7番L/Tプレート' },
    mounting: { cn: '需搭配 欧标1515M4 T型螺母锁入型材槽', en: 'Pairs with Euro 1515 M4 T-nut', jp: '欧州規格1515 M4 Tナットと併用' },
    nutSeries: '1515',
  },
  '10_1515_m4x8_cap': {
    kind: 'bracket_screw',
    paired: { cn: '配 1515：3号角铝', en: 'Fits 1515: No.3 angle', jp: '1515用：3番アングル' },
    mounting: { cn: '需搭配 欧标1515M4 T型螺母锁入型材槽', en: 'Pairs with Euro 1515 M4 T-nut', jp: '欧州規格1515 M4 Tナットと併用' },
    nutSeries: '1515',
  },
  '10_1515_m4x12_cap': {
    kind: 'bracket_screw',
    paired: { cn: '配 1515：2号挤压角码', en: 'Fits 1515: No.2 extruded bracket', jp: '1515用：2番ブラケット' },
    mounting: { cn: '需搭配 欧标1515M4 T型螺母锁入型材槽', en: 'Pairs with Euro 1515 M4 T-nut', jp: '欧州規格1515 M4 Tナットと併用' },
    nutSeries: '1515',
  },
  '10_1515_m4x10_cs': {
    kind: 'tee_screw',
    paired: { cn: '配 1515：9号三通连接件', en: 'Fits 1515: No.9 tee connector', jp: '1515用：9番三方コネクタ' },
    mounting: { cn: '直拧型材端面攻丝孔，无需螺母', en: 'Threads into tapped profile end; no nut needed', jp: '端面タップ穴に直結・ナット不要' },
  },
  '10_1515_m4_tnut': {
    kind: 't_nut',
    paired: { cn: '配 1515：2号 / 3号 / 7号角码螺丝', en: 'Fits 1515: No.2 / 3 / 7 bracket screws', jp: '1515用：2/3/7番ブラケットねじ用' },
    mounting: { cn: '槽内隐藏紧固件 · 锁定304本色无需上色', en: 'Hidden inside slot · 304 natural only', jp: '溝内隠蔽部品・304素地専用' },
    hidden: true,
  },
  '10_2020_m5x8_cap': {
    kind: 'bracket_screw',
    paired: { cn: '配 2020：7号 L/T连接片', en: 'Fits 2020: No.7 L/T plates', jp: '2020用：7番L/Tプレート' },
    mounting: { cn: '需搭配 欧标2020M5 T型螺母锁入型材槽', en: 'Pairs with Euro 2020 M5 T-nut', jp: '欧州規格2020 M5 Tナットと併用' },
    nutSeries: '2020',
  },
  '10_2020_m5x10_cap': {
    kind: 'bracket_screw',
    paired: { cn: '配 2020：1号外置角码、3号角铝', en: 'Fits 2020: No.1 & No.3 brackets', jp: '2020用：1番・3番ブラケット' },
    mounting: { cn: '需搭配 欧标2020M5 T型螺母锁入型材槽', en: 'Pairs with Euro 2020 M5 T-nut', jp: '欧州規格2020 M5 Tナットと併用' },
    nutSeries: '2020',
  },
  '10_2020_m5x14_cap': {
    kind: 'bracket_screw',
    paired: { cn: '配 2020：2号挤压角码', en: 'Fits 2020: No.2 extruded bracket', jp: '2020用：2番ブラケット' },
    mounting: { cn: '需搭配 欧标2020M5 T型螺母锁入型材槽', en: 'Pairs with Euro 2020 M5 T-nut', jp: '欧州規格2020 M5 Tナットと併用' },
    nutSeries: '2020',
  },
  '10_2020_m6x20_cs': {
    kind: 'tee_screw',
    paired: { cn: '配 2020：9号三通连接件', en: 'Fits 2020: No.9 tee connector', jp: '2020用：9番三方コネクタ' },
    mounting: { cn: '直拧型材M6端面攻丝孔，无需螺母', en: 'Threads into M6 tapped end; no nut needed', jp: 'M6端面タップ穴に直結・ナット不要' },
  },
  '10_2020_m6x30_cap': {
    kind: 'hole_screw',
    paired: { cn: '配 2020：型材沉头孔直连', en: 'Fits 2020: Profile countersunk-hole joint', jp: '2020用：形材皿穴直結' },
    mounting: { cn: '穿过沉头孔锁入对侧M6端面攻丝，无需螺母', en: 'Through countersunk hole into M6 tapped end; no nut', jp: '皿穴貫通→M6端面タップ直結・ナット不要' },
  },
  '10_2020_m6x20_btn': {
    kind: 'hole_screw',
    paired: { cn: '配 2020：型材通孔直连', en: 'Fits 2020: Profile through-hole joint', jp: '2020用：形材貫通穴直結' },
    mounting: { cn: '半圆头卡槽锁入对侧M6端面攻丝，无需螺母', en: 'Button head seats in slot into M6 tapped end; no nut', jp: 'ボタン頭溝内固定→M6端面タップ・ナット不要' },
  },
  '10_2020_m6x8_cs': {
    kind: 'hole_screw',
    paired: { cn: '配 2020：薄壁/衣柜沉头连接', en: 'Fits 2020: Flush countersunk joint', jp: '2020用：薄型皿穴接続' },
    mounting: { cn: '沉头短螺丝连接，无需T型螺母', en: 'Short countersunk connection; no T-nut', jp: '短皿ねじ接続・Tナット不要' },
  },
  '10_2020_m5_tnut': {
    kind: 't_nut',
    paired: { cn: '配 2020：1号 / 2号 / 3号 / 7号角码螺丝', en: 'Fits 2020: No.1 / 2 / 3 / 7 bracket screws', jp: '2020用：1/2/3/7番ブラケットねじ用' },
    mounting: { cn: '槽内隐藏紧固件 · 锁定304本色无需上色', en: 'Hidden inside slot · 304 natural only', jp: '溝内隠蔽部品・304素地専用' },
    hidden: true,
  },
  '10_2020_m5x12_st': {
    kind: 'self_tap',
    paired: { cn: '配 20/30通用：3号角铝锁全盖木板侧', en: 'Fits 20/30: No.3 angle to wood panel', jp: '20/30共通：3番アングル木板固定側' },
    mounting: { cn: '直拧海洋板背面 · 板底隐藏锁定304本色，无需螺母', en: 'Screws directly into wood panel underside · 304 natural only', jp: '木板裏面直留め・304素地専用・ナット不要' },
    hidden: true,
  },
  '10_3030_m6x12_cap': {
    kind: 'bracket_screw',
    paired: { cn: '配 3030：1号外置角码、3号角铝、7号 L/T连接片', en: 'Fits 3030: No.1 & No.3 brackets, No.7 L/T plates', jp: '3030用：1番・3番・7番L/Tブラケット' },
    mounting: { cn: '需搭配 欧标3030M6 T型螺母锁入型材槽', en: 'Pairs with Euro 3030 M6 T-nut', jp: '欧州規格3030 M6 Tナットと併用' },
    nutSeries: '3030',
  },
  '10_3030_m6x14_cap': {
    kind: 'bracket_screw',
    paired: { cn: '配 3030：1号外置角码、3号角铝', en: 'Fits 3030: No.1 & No.3 brackets', jp: '3030用：1番・3番ブラケット' },
    mounting: { cn: '需搭配 欧标3030M6 T型螺母锁入型材槽', en: 'Pairs with Euro 3030 M6 T-nut', jp: '欧州規格3030 M6 Tナットと併用' },
    nutSeries: '3030',
  },
  '10_3030_m6x16_cap': {
    kind: 'bracket_screw',
    paired: { cn: '配 3030：2号挤压角码', en: 'Fits 3030: No.2 extruded bracket', jp: '3030用：2番ブラケット' },
    mounting: { cn: '需搭配 欧标3030M6 T型螺母锁入型材槽', en: 'Pairs with Euro 3030 M6 T-nut', jp: '欧州規格3030 M6 Tナットと併用' },
    nutSeries: '3030',
  },
  '10_3030_m6x18_cap': {
    kind: 'bracket_screw',
    paired: { cn: '配 3030：2号挤压角码', en: 'Fits 3030: No.2 extruded bracket', jp: '3030用：2番ブラケット' },
    mounting: { cn: '需搭配 欧标3030M6 T型螺母锁入型材槽', en: 'Pairs with Euro 3030 M6 T-nut', jp: '欧州規格3030 M6 Tナットと併用' },
    nutSeries: '3030',
  },
  '10_3030_m8x20_cs': {
    kind: 'tee_screw',
    paired: { cn: '配 3030：9号三通连接件', en: 'Fits 3030: No.9 tee connector', jp: '3030用：9番三方コネクタ' },
    mounting: { cn: '直拧型材M8端面攻丝孔，无需螺母', en: 'Threads into M8 tapped end; no nut needed', jp: 'M8端面タップ穴に直結・ナット不要' },
  },
  '10_3030_m8x45_cap': {
    kind: 'hole_screw',
    paired: { cn: '配 3030：型材沉头孔直连', en: 'Fits 3030: Profile countersunk-hole joint', jp: '3030用：形材皿穴直結' },
    mounting: { cn: '穿过沉头孔锁入对侧M8端面攻丝，无需螺母', en: 'Through countersunk hole into M8 tapped end; no nut', jp: '皿穴貫通→M8端面タップ直結・ナット不要' },
  },
  '10_3030_m8x20_btn': {
    kind: 'hole_screw',
    paired: { cn: '配 3030：型材通孔直连（自带弹性扣件）', en: 'Fits 3030: Through-hole joint (+ spring fastener)', jp: '3030用：貫通穴直結（ばね金具付き）' },
    mounting: { cn: '已含槽内弹性扣件，无需另配T型螺母', en: 'Includes slot spring fastener; no T-nut needed', jp: '弾性締結具付き・Tナット不要' },
  },
  '10_3030_m6_tnut': {
    kind: 't_nut',
    paired: { cn: '配 3030：1号 / 2号 / 3号 / 7号角码螺丝', en: 'Fits 3030: No.1 / 2 / 3 / 7 bracket screws', jp: '3030用：1/2/3/7番ブラケットねじ用' },
    mounting: { cn: '槽内隐藏紧固件 · 锁定304本色无需上色', en: 'Hidden inside slot · 304 natural only', jp: '溝内隠蔽部品・304素地専用' },
    hidden: true,
  },
};

export function getFastenerPairingMeta(defId: string, language: Language): FastenerPairingMeta | null {
  const meta = FASTENER_PAIRING_BY_DEF_ID[defId];
  if (!meta) return null;
  const nutDefId = meta.nutSeries ? `10_${meta.nutSeries}_${NUTS[meta.nutSeries]}` : undefined;
  const nutRow = nutDefId && meta.nutSeries
    ? ACCESSORY_ROWS.find((r) => r.defId === nutDefId && r.series === meta.nutSeries)
    : undefined;
  return {
    kind: meta.kind,
    pairedLabel: meta.paired[language],
    mountingNote: meta.mounting[language],
    requiresNut: Boolean(nutRow),
    recommendedNutRowKey: nutRow?.key,
    recommendedNutName: nutRow?.name[language],
    hiddenUnpainted: Boolean(meta.hidden),
  };
}

/** Kit lines store actual packed counts, so cart quantity changes must scale the whole group. */
export function scaleAccessoryKitConfig(config: any, multiplier: number) {
  if (!Array.isArray(config?.lines) || (!config.lines.some((line: any) => line.kitRole) && config?.type !== 'profile_accessory')) return config;
  const prevCustom = config.kitCustomization as Record<string, KitCustomization> | undefined;
  const scaledCustom = prevCustom
    ? Object.fromEntries(
        Object.entries(prevCustom).map(([k, v]) => [
          k,
          {
            ...v,
            ...(v.screwQty !== undefined ? { screwQty: Math.round(v.screwQty * multiplier) } : {}),
            ...(v.nutQty !== undefined ? { nutQty: Math.round(v.nutQty * multiplier) } : {}),
            ...(v.selfTapQty !== undefined ? { selfTapQty: Math.round(v.selfTapQty * multiplier) } : {}),
          },
        ]),
      )
    : undefined;
  return {
    ...config,
    ...(scaledCustom ? { kitCustomization: scaledCustom } : {}),
    quantities: Object.fromEntries(Object.entries(config.quantities || {}).map(([key, value]) => [key, Math.round(Number(value) * multiplier)])),
    totalQuantity: Math.round(Number(config.totalQuantity || 0) * multiplier),
    unitTotal: roundKitMoney(Number(config.unitTotal || 0) * multiplier),
    lines: config.lines.map((line: any) => ({
      ...line,
      quantity: Math.round(line.quantity * multiplier),
      subtotal: roundKitMoney(line.subtotal * multiplier),
    })),
  };
}

/** Repair the packing annotation on historical included-hardware rows without repricing orders. */
export function withIncludedAccessoryPacking(item: import('../types').CartItem, language: Language): import('../types').CartItem {
  const config = item.config as any;
  if (config?.type !== 'profile_accessory' || config.installationKit === false || !Array.isArray(config.lines)) return item;
  const additions: KitLine[] = [];
  for (const line of config.lines) {
    const defId = String(line.id || '').split('::')[0];
    if (!['1', '3'].includes(defId)) continue;
    const series = String(line.series || String(line.id).split('::')[1] || config.profileSize || '');
    const parentKey = `${defId}::${series}`;
    // Explicit modern overrides can intentionally omit every kit line. A
    // historical repair must never add those fasteners back to the work order.
    if (config.kitEnabled?.[parentKey] === false || config.kitCustomization?.[parentKey]
      || config.kitCustomization?.[defId] || config.lines.some((candidate: any) => candidate.kitParentKey === parentKey)) continue;
    // Do not invent retro-active paint surcharges when repairing old saved No.3 lines whose unitTotal was already settled.
    const repairLines = buildAccessoryKitLines(
      defId,
      series,
      Number(line.quantity || 0),
      config.colorMode === 'colored' ? 'colored' : 'natural',
      language,
      parentKey,
      undefined,
      { colorId: line.colorId || config.colorId },
    ).map((kitLine) => (kitLine.unitPrice > 0 ? { ...kitLine, unitPrice: 0, subtotal: 0 } : kitLine));
    additions.push(...repairLines);
  }
  return additions.length
    ? {
        ...item,
        config: {
          ...config,
          lines: [...config.lines, ...additions],
          totalQuantity: Number(config.totalQuantity || 0) + additions.reduce((n, line) => n + line.quantity, 0),
        },
      }
    : item;
}
