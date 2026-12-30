import type { Language } from '../types';
import { getProfilePricePerMeter } from './profileMaterialPricing';
import { ACCESSORY_DEFINITIONS, type AccessoryProfileSize } from '../data/accessoryCatalog';
import { PROFILE_MACHINING_RATES } from '../data/profilePricing';
import {
  availableSurfaceColors,
  getColorProcessCatalog,
  selectProfileSurfaceForLength,
  type ColorProcessCatalog,
} from '../data/profileColorProcesses';
import { isAccessoryBulkEligible } from './accessoryPricing';
import { getAccessoryBuiltInFastenerNote } from './accessoryKit';
import { normalizeMembershipLevel } from './membership';

/**
 * 型材配镜子（镜框）计算。
 *
 * 结构：像相框一样四根型材互相连接成闭合长方形，把镜子四边全部包住。
 * 横向两根（短边方向）通长，两端各让 4mm 给端盖；纵向两根顶在两根横梁的
 * 内侧面之间，两端攻丝、不打孔；短边两端打沉头孔拧进长边。四角加 L 型角码。
 * 镜子四边各插进型材凹槽 凹槽深 mm。
 *
 * 尺寸公式（以 2020 + 镜宽 600 × 镜高 1650 为例，截面 20、槽宽 6、槽深 6、端盖 4）：
 *   外框宽 = 镜宽 + 截面×2 − 槽深×2 = 600+40−12 = 628
 *   外框高 = 镜高 + 截面×2 − 槽深×2 = 1650+40−12 = 1678
 *   短边（横）= 外框宽 − 端盖×2 = 镜宽 + 截面×2 − 槽深×2 − 8 = 620
 *   长边（竖）= 外框高 − 截面×2 = 镜高 − 槽深×2 = 1638
 *
 * 凹槽规格：
 *   1515 凹槽 6mm 宽 × 4mm 深
 *   2020 凹槽 6mm 宽 × 6mm 深
 *   3030 凹槽 8mm 宽 × 8mm 深
 *
 * 沉头孔位（从型材端面起算，每端 1 个、每根短边 2 个）：
 *   1515 → 7mm；2020 → 6mm；3030 → 11mm
 */

export type MirrorProfileId = '1515' | '2020' | '3030';

/** 每种型材的凹槽与加工参数（mm）。 */
export const MIRROR_PROFILE_SPECS: Record<MirrorProfileId, {
  grooveWidthMm: number;
  grooveDepthMm: number;
  /** 沉头孔中心距端面的距离（每个短边端打 2 颗沉头孔）。 */
  countersunkOffsetMm: number;
  /** 端盖厚度（短边两端各盖 4mm，从型材长度里扣掉）。 */
  endCapThicknessMm: number;
  /** 型材截面宽（20/30），用于外框总尺寸展示。 */
  sectionMm: number;
  /** L 型角码沿两个朝外方向的额外外移量（让片盖住型材端面又不露出框外）。 */
  bracketOutsetMm: number;
}> = {
  '1515': { grooveWidthMm: 6, grooveDepthMm: 4, countersunkOffsetMm: 7, endCapThicknessMm: 4, sectionMm: 15, bracketOutsetMm: 10 },
  '2020': { grooveWidthMm: 6, grooveDepthMm: 6, countersunkOffsetMm: 6, endCapThicknessMm: 4, sectionMm: 20, bracketOutsetMm: 10 },
  '3030': { grooveWidthMm: 8, grooveDepthMm: 8, countersunkOffsetMm: 11, endCapThicknessMm: 4, sectionMm: 30, bracketOutsetMm: 15 },
};

export const DEFAULT_MIRROR_PROFILE: MirrorProfileId = '2020';
/** 各边框型号最大可装镜厚 = 凹槽深（对客户只说这一句，不再让客户选厚度）。 */
export const MIRROR_MAX_THICKNESS_MM: Record<MirrorProfileId, number> = {
  '1515': 4,
  '2020': 6,
  '3030': 8,
};
export type MirrorThicknessMm = number;

/** 结果化命名，避免 3030/1515 这类型号词直接暴露给消费者；型号放 subLabel。 */
export const MIRROR_PROFILE_LABELS: Record<MirrorProfileId, { label: Record<Language, string>; subLabel: string }> = {
  '1515': { label: { cn: '细边框', en: 'Slim frame', jp: '細フレーム' }, subLabel: '1515' },
  '2020': { label: { cn: '标准边框', en: 'Standard frame', jp: 'スタンダードフレーム' }, subLabel: '2020' },
  '3030': { label: { cn: '宽边框', en: 'Wide frame', jp: 'ワイドフレーム' }, subLabel: '3030' },
};

/**
 * 消费者界面可选的边框。1515 计算逻辑保留，但暂不上架（凹槽 4mm 装不下
 * 5/6mm 镜片，且端盖无确认价）——老板要求先隐藏。
 */
export const MIRROR_PROFILE_UI_OPTIONS: MirrorProfileId[] = ['2020', '3030'];

/**
 * 该颜色能否做同色螺丝：只有支持喷漆（水性漆 / 砂纹喷涂）的颜色可以；
 * 仅阳极氧化的颜色（例如橙色）螺丝保持银白，型材与 L 型配件仍可同色。
 */
export const mirrorColorSupportsPaintedScrews = (
  colorId?: string | null,
  catalog: ColorProcessCatalog = getColorProcessCatalog(),
): boolean => {
  if (!colorId || colorId === 'natural') return true;
  const color = availableSurfaceColors(catalog).find(entry => entry.id === colorId);
  if (!color) return true;
  return color.allowedProcesses.some(process => process !== 'anodized');
};

export interface MirrorFrameInput {
  /** 镜子短边（横向）尺寸 mm。 */
  widthMm: number;
  /** 镜子长边（纵向）尺寸 mm。 */
  heightMm: number;
  /** 镜厚 mm（界面不再让客户选，默认取该型号最大可装厚 = 槽深）。 */
  thicknessMm: MirrorThicknessMm;
  profileId: MirrorProfileId;
  /** false = 银白（阳极氧化），true = 彩色（未显式传 colorId 时的兼容标志）。 */
  colored: boolean;
  /** 所选型材颜色 id（'natural' = 银白）。 */
  colorId?: string;
  /**
   * 配件颜色 id（7号 L 型角码 + 端盖）：
   * - `'follow_profile'` 或未传：跟随型材颜色（当 `colored === false` 且无 `colorId` 时为 `'natural'`）
   * - `'natural'`：银白本色角码（可搭配彩色边框）
   * - 具体色号（如 `'red'` / `'green'` / `'pink'`）：彩色角码（可搭配银白或撞色边框）
   */
  accessoryColorId?: string;
  membershipLevel?: string | null;
  catalog?: ColorProcessCatalog;
}

export interface MirrorBomLine {
  id: string;
  name: Record<Language, string>;
  spec: Record<Language, string>;
  qty: number;
  /** 单价（元）。null 表示暂无确认价，走「按实报价」。 */
  unitPrice: number | null;
  subtotal: number;
}

export interface MirrorFrameResult {
  profileId: MirrorProfileId;
  /** 短边型材下料长（mm）。 */
  shortBarLengthMm: number;
  /** 长边型材下料长（mm）。 */
  longBarLengthMm: number;
  /** 外框外廓尺寸。 */
  outerWidthMm: number;
  outerHeightMm: number;
  /** 给用户看的计算式（短边）。 */
  shortFormulaText: string;
  longFormulaText: string;
  countersunkHoleCount: number;
  tappedEndCount: number;
  bom: MirrorBomLine[];
  totalPriceCny: number;
  /** 有确认价缺口的行 id（1515 端盖等），提示按实报价。 */
  unpricedNotes: Record<Language, string>[];
  /** 物理可行性提示（凹槽深 vs 镜厚等）。 */
  warnings: Record<Language, string>[];
}

const findAccessoryPrice = (defId: string, series: AccessoryProfileSize, colored: boolean, bulk: boolean): number | null => {
  const def = ACCESSORY_DEFINITIONS.find(d => d.id === defId);
  const tier = def?.prices[series];
  if (!tier) return null;
  return bulk ? (colored ? tier.coloredBulk : tier.naturalBulk) : (colored ? tier.colored : tier.natural);
};

/**
 * 每个型号的连接件规则（老板给定）：
 *   2020：1 个沉头孔 → 1 颗 M6×30 圆柱头内六角；1 个 L 型配件 → 4 颗 M5×8 圆柱头内六角 + 4 个 2020 M5 梯形螺母
 *   3030：1 个沉头孔 → 1 颗 M8×45 圆柱头内六角；1 个 L 型配件 → 4 颗 M6×10 圆柱头内六角 + 4 个 3030 M6 梯形螺母
 */
export interface MirrorFastenerRule {
  holeScrewId: string;
  holeScrewLabel: string;
  holeScrewThread: 'M6' | 'M8';
  holeScrewLengthMm: number;
  plateScrewId: string;
  plateScrewLabel: string;
  plateScrewThread: 'M5' | 'M6';
  plateScrewLengthMm: number;
  nutId: string;
  nutLabel: string;
  nutThread: 'M5' | 'M6';
  plateScrewsPerBracket: number;
  nutsPerBracket: number;
  /** 梯形螺母在设计器里的示意尺寸（对边 / 厚）。 */
  nutAcrossFlatsMm: number;
  nutThicknessMm: number;
}

export const MIRROR_FASTENER_RULES: Record<MirrorProfileId, MirrorFastenerRule> = {
  '1515': {
    holeScrewId: '10_1515_m4x10_cs', holeScrewLabel: 'M4×10 沉头内六角', holeScrewThread: 'M6', holeScrewLengthMm: 10,
    plateScrewId: '10_1515_m4x6_cap', plateScrewLabel: 'M4×6 圆柱头内六角', plateScrewThread: 'M5', plateScrewLengthMm: 6,
    nutId: '10_1515_m4_tnut', nutLabel: '1515 M4 梯形螺母', nutThread: 'M5',
    plateScrewsPerBracket: 4, nutsPerBracket: 4, nutAcrossFlatsMm: 9, nutThicknessMm: 4,
  },
  '2020': {
    holeScrewId: '10_2020_m6x30_cap', holeScrewLabel: 'M6×30 圆柱头内六角', holeScrewThread: 'M6', holeScrewLengthMm: 30,
    plateScrewId: '10_2020_m5x8_cap', plateScrewLabel: 'M5×8 圆柱头内六角', plateScrewThread: 'M5', plateScrewLengthMm: 8,
    nutId: '10_2020_m5_tnut', nutLabel: '2020 M5 梯形螺母', nutThread: 'M5',
    plateScrewsPerBracket: 4, nutsPerBracket: 4, nutAcrossFlatsMm: 9, nutThicknessMm: 4,
  },
  '3030': {
    holeScrewId: '10_3030_m8x45_cap', holeScrewLabel: 'M8×45 圆柱头内六角', holeScrewThread: 'M8', holeScrewLengthMm: 45,
    plateScrewId: '10_3030_m6x12_cap', plateScrewLabel: 'M6×12 圆柱头内六角', plateScrewThread: 'M6', plateScrewLengthMm: 12,
    nutId: '10_3030_m6_tnut', nutLabel: '3030 M6 梯形螺母', nutThread: 'M6',
    plateScrewsPerBracket: 4, nutsPerBracket: 4, nutAcrossFlatsMm: 10, nutThicknessMm: 4,
  },
};

/** 每个 L 型配件两条臂上的螺丝位（距贴合角起点，mm）。 */
export const MIRROR_BRACKET_SCREW_OFFSETS_MM = [10, 30];

/** L 型角码统一用 7 号 L 型连接片（含螺丝）。 */
const CORNER_BRACKET_BY_PROFILE: Record<MirrorProfileId, string> = {
  '1515': '7L',
  '2020': '7L',
  '3030': '7L',
};

export function calculateMirrorFrame(input: MirrorFrameInput): MirrorFrameResult {
  const spec = MIRROR_PROFILE_SPECS[input.profileId];
  const { grooveDepthMm: d, endCapThicknessMm: cap, sectionMm: s, countersunkOffsetMm: holeOffset } = spec;

  // 外框 = 镜子四边各入槽 d，四周各加一根截面宽 s 的型材。
  const outerWidthMm = input.widthMm + s * 2 - d * 2;
  const outerHeightMm = input.heightMm + s * 2 - d * 2;

  // 短边（横）通长，两端各让 4mm 给端盖。
  const shortBarLengthMm = outerWidthMm - cap * 2;
  // 长边（竖）顶在两根横梁内侧面之间，无端盖、两端攻丝。
  const longBarLengthMm = outerHeightMm - s * 2;

  const shortFormulaText =
    `${input.widthMm}+${s}×2−${d}×2(入槽)−${cap}×2(端盖)=${shortBarLengthMm}`;
  const longFormulaText =
    `${input.heightMm}−${d}×2(入槽)=${longBarLengthMm}`;

  // 每根短边两端各 1 个沉头孔（距端面 holeOffset），共 4；四根型材全部两端攻丝 = 8 个攻丝端。
  const countersunkHoleCount = 4;
  const tappedEndCount = 8;

  const catalog = input.catalog || getColorProcessCatalog();
  const membership = normalizeMembershipLevel(input.membershipLevel);
  const profileColorId = input.colorId ? input.colorId : (input.colored ? 'black' : 'natural');
  const profileColored = profileColorId !== 'natural';
  const resolvedAccessoryColorId =
    !input.accessoryColorId || input.accessoryColorId === 'follow_profile'
      ? profileColorId
      : input.accessoryColorId;
  const accessoryColored = resolvedAccessoryColorId !== 'natural';

  const maxBarLengthMm = Math.max(shortBarLengthMm, longBarLengthMm);
  const profileSurface = selectProfileSurfaceForLength(profileColorId, maxBarLengthMm, undefined, undefined, false, catalog);
  const profileFinish = profileSurface?.finish || (profileColored ? 'powder' as const : 'oxidized' as const);
  const perMeter = getProfilePricePerMeter(input.profileId, profileFinish, membership);
  const bulk = isAccessoryBulkEligible(1, membership); // 零售按单件档；VIP+ 享批量档，与 3D 设计器口径严格一致。

  const bom: MirrorBomLine[] = [];
  const unpricedNotes: Record<Language, string>[] = [];

  // 型材 4 根（短边×2 + 长边×2），与 DIYDesigner 单根 0.1 元四舍五入口径完全一致。
  const shortDanger = membership !== 'vip_plus' && shortBarLengthMm > 20 && shortBarLengthMm <= 100 ? 5 : 0;
  const longDanger = membership !== 'vip_plus' && longBarLengthMm > 20 && longBarLengthMm <= 100 ? 5 : 0;
  const shortBarUnit = Number((((shortBarLengthMm / 1000) * perMeter) + shortDanger).toFixed(1));
  const longBarUnit = Number((((longBarLengthMm / 1000) * perMeter) + longDanger).toFixed(1));
  const profileSubtotal = Number((shortBarUnit * 2 + longBarUnit * 2).toFixed(1));
  const profileName: Record<Language, string> = {
    cn: `铝型材 ${input.profileId}（短边×2 + 长边×2）`,
    en: `Aluminum profile ${input.profileId} (short ×2 + long ×2)`,
    jp: `アルミフレーム ${input.profileId}（短辺×2＋長辺×2）`,
  };
  bom.push({
    id: 'profile',
    name: profileName,
    spec: {
      cn: `下料 ${shortBarLengthMm}mm ×2 / ${longBarLengthMm}mm ×2；四根均两端攻丝，短边两端 ${holeOffset}mm 处各打 1 沉头孔`,
      en: `Cut ${shortBarLengthMm}mm ×2 / ${longBarLengthMm}mm ×2; all four bars tapped both ends, 1 countersunk hole per short-bar end at ${holeOffset} mm`,
      jp: `切断 ${shortBarLengthMm}mm ×2 / ${longBarLengthMm}mm ×2。4本とも両端タップ、短辺両端${holeOffset}mmに皿穴各1`,
    },
    qty: 4,
    unitPrice: Number((profileSubtotal / 4).toFixed(1)),
    subtotal: profileSubtotal,
  });

  // 端盖：每个短边 2 个，共 4 个。1515 端盖暂无确认价。
  const endCapDefId = input.profileId === '3030' ? 'end_cap_3030' : 'end_cap_2020';
  const endCapPrice = input.profileId === '1515' ? null : findAccessoryPrice(endCapDefId, input.profileId, accessoryColored, bulk);
  const capSpec = (language: Language, text: string) => [
    text, getAccessoryBuiltInFastenerNote(endCapDefId, input.profileId, language),
  ].filter(Boolean).join(' · ');
  if (input.profileId === '1515') {
    unpricedNotes.push({
      cn: '细边框（1515）端盖暂无确认价，按实报价。',
      en: 'Slim frame (1515) end caps not yet priced; quoted on request.',
      jp: '細フレーム（1515）のエンドキャップは未定価。実費見積。',
    });
  }
  bom.push({
    id: 'endcap',
    name: {
      cn: '端盖（短边两端各 1 个）',
      en: 'End caps (one per end of each short bar)',
      jp: 'エンドキャップ（短辺両端各1）',
    },
    spec: {
      cn: capSpec('cn', `共 4 个，厚 ${cap}mm，遮住露外的端面`),
      en: capSpec('en', `4 pcs, ${cap} mm thick, cover the exposed cut faces`),
      jp: capSpec('jp', `計4個、厚さ${cap}mm`),
    },
    qty: 4,
    unitPrice: endCapPrice,
    subtotal: endCapPrice != null ? Number((endCapPrice * 4).toFixed(1)) : 0,
  });

  // L 型角码 ×4（可与型材同色，也可独立选撞色或银白）。
  const bracketDefId = CORNER_BRACKET_BY_PROFILE[input.profileId];
  const bracketPrice = findAccessoryPrice(bracketDefId, input.profileId, accessoryColored, bulk);
  bom.push({
    id: 'bracket',
    name: {
      cn: 'L 型角码（7 号连接片）',
      en: 'L corner bracket (No.7 connecting plate)',
      jp: 'L字角金物（7番接続プレート）',
    },
    spec: {
      cn: '四角各 1 个，角码与端盖可与边框同色或自选撞色',
      en: 'One per corner; brackets can match the frame or use a contrasting color.',
      jp: '四隅に各1。フレーム同色または別色選択可。',
    },
    qty: 4,
    unitPrice: bracketPrice,
    subtotal: bracketPrice != null ? Number((bracketPrice * 4).toFixed(1)) : 0,
  });

  const rule = MIRROR_FASTENER_RULES[input.profileId];
  // 沉头孔螺丝跟随边框色，L 型角码螺丝跟随角码配件色。槽内螺母和仅阳极氧化色对应的螺丝保持本色。
  const holeScrewsMatchable = !profileColored || mirrorColorSupportsPaintedScrews(profileColorId, catalog);
  const plateScrewsMatchable = !accessoryColored || mirrorColorSupportsPaintedScrews(resolvedAccessoryColorId, catalog);
  const holeScrewColorMode = profileColored && holeScrewsMatchable;
  const plateScrewColorMode = accessoryColored && plateScrewsMatchable;
  if ((profileColored && !holeScrewsMatchable) || (accessoryColored && !plateScrewsMatchable)) {
    unpricedNotes.push({
      cn: '所选仅阳极氧化颜色不支持螺丝喷漆，对应螺丝保持银白本色。',
      en: 'Screws stay natural silver when the selected color is available only in anodizing.',
      jp: 'アルマイト専用色はねじ塗装不可のため、該当ねじはシルバーのままになります。',
    });
  }

  // 沉头孔螺丝：每孔 1 颗（共 4），拧进长边攻丝端。
  const holeScrewPrice = findAccessoryPrice(rule.holeScrewId, input.profileId, holeScrewColorMode, bulk) ?? 0.5;
  bom.push({
    id: 'holeScrew',
    name: {
      cn: `${rule.holeScrewLabel} 螺丝（沉头孔用）`,
      en: `${rule.holeScrewLabel} screws (countersunk holes)`,
      jp: `${rule.holeScrewLabel} ねじ（皿穴用）`,
    },
    spec: {
      cn: `共 ${countersunkHoleCount} 颗：每根短边两端 ${holeOffset}mm 处各 1 颗`,
      en: `${countersunkHoleCount} pcs: 1 per short-bar end at ${holeOffset} mm`,
      jp: `計${countersunkHoleCount}本：短辺両端${holeOffset}mm位置に各1本`,
    },
    qty: countersunkHoleCount,
    unitPrice: holeScrewPrice,
    subtotal: Number((holeScrewPrice * countersunkHoleCount).toFixed(1)),
  });

  // L 型配件螺丝：每片 4 颗。
  const plateScrewCount = 4 * rule.plateScrewsPerBracket;
  const plateScrewPrice = findAccessoryPrice(rule.plateScrewId, input.profileId, plateScrewColorMode, bulk) ?? 0.5;
  bom.push({
    id: 'plateScrew',
    name: {
      cn: `${rule.plateScrewLabel} 螺丝（L 型配件用）`,
      en: `${rule.plateScrewLabel} screws (L plates)`,
      jp: `${rule.plateScrewLabel} ねじ（L字金物用）`,
    },
    spec: {
      cn: `共 ${plateScrewCount} 颗：每片 L 型配件 4 颗`,
      en: `${plateScrewCount} pcs: 4 per L plate`,
      jp: `計${plateScrewCount}本：L字金物1枚につき4本`,
    },
    qty: plateScrewCount,
    unitPrice: plateScrewPrice,
    subtotal: Number((plateScrewPrice * plateScrewCount).toFixed(1)),
  });

  // 梯形螺母：每片 L 型配件 4 个（槽内隐藏紧固件，固定 304 本色不上色）。
  const nutCount = 4 * rule.nutsPerBracket;
  const nutPrice = findAccessoryPrice(rule.nutId, input.profileId, false, bulk) ?? 0.5;
  bom.push({
    id: 'nut',
    name: {
      cn: rule.nutLabel,
      en: rule.nutLabel.replace(/^\d+\s/, '') + ' T-nut',
      jp: 'Tナット',
    },
    spec: {
      cn: `共 ${nutCount} 个：每片 L 型配件 4 个`,
      en: `${nutCount} pcs: 4 per L plate`,
      jp: `計${nutCount}個：L字金物1枚につき4個`,
    },
    qty: nutCount,
    unitPrice: nutPrice,
    subtotal: Number((nutPrice * nutCount).toFixed(1)),
  });

  // 加工费：沉头孔按 countersunk 单价、攻丝端按 end_tapping 单价。
  const machiningTotal = Number(
    (countersunkHoleCount * PROFILE_MACHINING_RATES.countersunk_count
      + tappedEndCount * PROFILE_MACHINING_RATES.end_tapping).toFixed(1),
  );
  bom.push({
    id: 'machining',
    name: {
      cn: '型材加工费（沉头孔 + 攻丝）',
      en: 'Profile machining (countersinks + tapping)',
      jp: '加工費（沈頭穴＋タップ）',
    },
    spec: {
      cn: `沉头孔 ${countersunkHoleCount} 个 × ¥${PROFILE_MACHINING_RATES.countersunk_count} + 攻丝端 ${tappedEndCount} 个 × ¥${PROFILE_MACHINING_RATES.end_tapping}`,
      en: `${countersunkHoleCount} countersinks × ¥${PROFILE_MACHINING_RATES.countersunk_count} + ${tappedEndCount} tapped ends × ¥${PROFILE_MACHINING_RATES.end_tapping}`,
      jp: `皿穴${countersunkHoleCount}×¥${PROFILE_MACHINING_RATES.countersunk_count}＋タップ${tappedEndCount}×¥${PROFILE_MACHINING_RATES.end_tapping}`,
    },
    qty: countersunkHoleCount + tappedEndCount,
    unitPrice: machiningTotal,
    subtotal: machiningTotal,
  });

  const totalPriceCny = Number(bom.reduce((sum, line) => sum + line.subtotal, 0).toFixed(1));

  // 物理可行性提示：凹槽深是否吃得下镜厚。
  const warnings: Record<Language, string>[] = [];
  if (input.thicknessMm > spec.grooveDepthMm) {
    warnings.push({
      cn: `这个边框的槽深 ${spec.grooveDepthMm}mm，装不下 ${input.thicknessMm}mm 厚的镜子，镜子边缘只能搭在槽口上，建议改用标准或宽边框。`,
      en: `The ${spec.grooveDepthMm} mm slot of this frame cannot seat a ${input.thicknessMm} mm mirror edge; choose the standard or wide frame.`,
      jp: `スリット深さ${spec.grooveDepthMm}mmでは${input.thicknessMm}mm鏡を収められません。スタンダード／ワイドをご検討ください。`,
    });
  }
  if (input.widthMm < 100 || input.heightMm < 100) {
    warnings.push({
      cn: '镜子尺寸太小，四角角码放不下，建议最小 100×100mm 起。',
      en: 'Mirror too small for corner brackets; minimum 100×100 mm recommended.',
      jp: '小さすぎてコーナーブラケットが収まりません。100×100mm以上を推奨。',
    });
  }

  return {
    profileId: input.profileId,
    shortBarLengthMm,
    longBarLengthMm,
    outerWidthMm,
    outerHeightMm,
    shortFormulaText,
    longFormulaText,
    countersunkHoleCount,
    tappedEndCount,
    bom,
    totalPriceCny,
    unpricedNotes,
    warnings,
  };
}
