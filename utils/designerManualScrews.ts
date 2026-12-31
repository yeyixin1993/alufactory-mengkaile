import { CUSTOMER_ACCESSORY_ROWS, type AccessoryProfileSize } from '../data/accessoryCatalog';
import type { Language, ScrewHeadType, ThreadSize } from '../types';
import { SCREW_HEAD_ID_SUFFIX } from './screwSpecIdentity';
import { getDiyScrewOrderSpec, type DiyScrewOrderSpec } from './screwCalculator';

export interface ManualScrew {
  id: string;
  profileSize: AccessoryProfileSize;
  screwHead: ScrewHeadType;
  threadSize: ThreadSize;
  lengthMm: number;
  includesElasticFastener: boolean;
  name: Record<Language, string>;
  imageKey: string;
}

// Only fixed, customer-facing No.10 screws. Nuts and length-free machining
// families do not represent a specific screw the customer can choose.
export const MANUAL_SCREWS = CUSTOMER_ACCESSORY_ROWS.flatMap((row): ManualScrew[] => {
  if (row.code !== 10 || row.series === 'universal') return [];
  const match = /^10_(\d+)_(m[34568])x(\d+)_(\w+)$/.exec(row.defId);
  if (!match || match[1] !== row.series) return [];
  const screwHead = (Object.keys(SCREW_HEAD_ID_SUFFIX) as ScrewHeadType[])
    .find(head => SCREW_HEAD_ID_SUFFIX[head] === match[4]);
  if (!screwHead) return [];
  const threadSize = match[2].toUpperCase() as ThreadSize;
  const lengthMm = Number(match[3]);
  const standard = getDiyScrewOrderSpec(row.series, screwHead, lengthMm);
  return [{
    id: row.defId, profileSize: row.series, screwHead, threadSize, lengthMm,
    includesElasticFastener: Boolean(standard.includesElasticFastener
      && standard.threadSize === threadSize && standard.lengthMm === lengthMm),
    name: row.name, imageKey: row.imageKey || row.defId,
  }];
});

const manualById = new Map(MANUAL_SCREWS.map(model => [model.id, model]));
export const findManualScrew = (id?: string | null) => id ? manualById.get(id) : undefined;

export const manualScrewLabel = (model: ManualScrew, language: Language) => {
  const extra = { cn: '弹性扣件', en: 'spring fastener', jp: 'ばね金具' };
  return model.name[language] + (model.includesElasticFastener ? ` + ${extra[language]}` : '');
};

export const manualScrewFields = (model: ManualScrew) => {
  const headDiameter = Number(model.threadSize.slice(1)) * 1.85;
  return {
    variantId: model.id, name: model.name.cn, accessoryProfileSize: model.profileSize,
    screwHead: model.screwHead, width: headDiameter, thickness: headDiameter, height: model.lengthMm,
  };
};

// Linked screws can have a fitted shaft length different from the order
// length. A hand-picked SKU instead fixes both the thread and actual length.
export const designerScrewOrderSpec = (
  item: { variantId?: string; accessoryProfileSize?: string; screwHead?: ScrewHeadType; height?: number },
  series = item.accessoryProfileSize,
): DiyScrewOrderSpec => findManualScrew(item.variantId)
  ?? getDiyScrewOrderSpec(series, item.screwHead, Math.max(1, Math.round(item.height || 35)));

/** 梯形螺母（No.10 T-Nut）：设计器「加螺丝螺母」里的螺母清单。 */
export interface ManualNut {
  id: string;
  profileSize: AccessoryProfileSize;
  threadSize: 'M4' | 'M5' | 'M6' | 'M8';
  name: Record<Language, string>;
  imageKey: string;
  acrossFlatsMm: number;
  thicknessMm: number;
}

const NUT_BY_SERIES: Record<string, { acrossFlatsMm: number; thicknessMm: number }> = {
  '1515': { acrossFlatsMm: 9, thicknessMm: 4 },
  '2020': { acrossFlatsMm: 9, thicknessMm: 4 },
  '3030': { acrossFlatsMm: 10, thicknessMm: 4 },
  '4040': { acrossFlatsMm: 10, thicknessMm: 4 },
};

export const MANUAL_NUTS = CUSTOMER_ACCESSORY_ROWS.flatMap((row): ManualNut[] => {
  const match = /^10_(\d+)_(m[4568])_tnut$/.exec(row.defId);
  if (!match || match[1] !== row.series) return [];
  const size = NUT_BY_SERIES[row.series] || NUT_BY_SERIES['2020'];
  return [{
    id: row.defId,
    profileSize: row.series as AccessoryProfileSize,
    threadSize: match[2].toUpperCase() as ManualNut['threadSize'],
    name: row.name,
    imageKey: row.imageKey || row.defId,
    ...size,
  }];
});

const nutById = new Map(MANUAL_NUTS.map(nut => [nut.id, nut]));
export const findManualNut = (id?: string | null) => (id ? nutById.get(id) : undefined);
export const manualNutForSeries = (series?: string | null) =>
  MANUAL_NUTS.find(nut => nut.profileSize === series) || MANUAL_NUTS[0];

export const manualNutLabel = (nut: ManualNut, language: Language) => nut.name[language];

export const manualNutFields = (nut: ManualNut) => ({
  variantId: nut.id,
  name: nut.name.cn,
  accessoryProfileSize: nut.profileSize,
  accessoryThreadSize: nut.threadSize,
  width: nut.acrossFlatsMm,
  thickness: nut.acrossFlatsMm,
  height: nut.thicknessMm,
});
