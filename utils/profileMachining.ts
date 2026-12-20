import { PROFILE_VARIANTS } from '../constants';
import { DrillHole, Language, ProfileSide } from '../types';

export const OPPOSITE_PROFILE_SIDE: Record<ProfileSide, ProfileSide> = {
  A: 'C',
  B: 'D',
  C: 'A',
  D: 'B',
};

export const getProfileGrooveCount = (variantId = '2020', side: ProfileSide): number => {
  if (variantId === '6630R') return side === 'B' || side === 'C' ? 2 : 1;
  if (variantId === '2020-N4-SQ' || variantId === '2020-N4-RD') return 0;
  if (variantId === '2020R' || variantId === '3030R') {
    return side === 'C' || side === 'D' ? 1 : 0;
  }
  if (variantId === '2020-N2-OPP') return side === 'B' || side === 'D' ? 1 : 0;
  if (variantId === '1515-N1' && side === 'A') return 0;
  if (variantId === '1515-N2' && (side === 'A' || side === 'B')) return 0;
  if (variantId === '2047') {
    if (side === 'A') return 0;
    if (side === 'B' || side === 'D') return 2;
  }
  if (variantId === '2040-N1-20' && side === 'A') return 0;
  if ((variantId === '2040-N1-40' || variantId === '3060-N1-60') && side === 'A') return 1;
  if ((variantId === '2040-N1-40' || variantId === '3060-N1-60') && side === 'D') return 2;
  if (variantId === '2060' && (side === 'B' || side === 'D')) return 3;
  if (variantId === '20100' && (side === 'B' || side === 'D')) return 5;
  if (variantId === '3090' && (side === 'B' || side === 'D')) return 3;
  if (['2040', '3060', '2040-N1-20', '2040-N1-40', '3060-N1-60', '4080'].includes(variantId)
    && (side === 'B' || side === 'D')) return 2;

  const variantName = (PROFILE_VARIANTS.find((variant) => variant.id === variantId)?.name || '').toLowerCase();
  if (variantName.includes('n1') && side === 'A') return 0;
  if (variantName.includes('n2') && (side === 'A' || side === 'B')) return 0;
  if (variantName.includes('n3') && side !== 'D') return 0;
  return 1;
};

/** Visible slots differ from machining stations on sealed wide faces. */
export const getProfileVisualGrooveCount = (variantId = '2020', side: ProfileSide): number => {
  if ((variantId === '2040-N1-40' || variantId === '3060-N1-60') && side === 'D') return 0;
  return getProfileGrooveCount(variantId, side);
};

export const getProfileTapPortCount = (variantId = '2020'): number => {
  if (variantId === '2047' || variantId === '6630R') return 3;
  const sizeMatch = variantId.match(/^(\d{2})(\d{2,3})/);
  if (!sizeMatch) return 1;
  const width = Number(sizeMatch[1]);
  const height = Number(sizeMatch[2]);
  const moduleSize = Math.max(1, Math.min(width, height));
  return Math.max(1, Math.round(width / moduleSize) * Math.round(height / moduleSize));
};

const WIDE_FACE_ONLY_TAPPING_VARIANTS = new Set([
  '2040',
  '3060',
  '3060-N1-60',
  '3090',
  '2040-N1-20',
  '2040-N1-40',
  '2047',
  '2060',
  '20100',
  '4080',
]);

export const getProfileTapPortCountForSide = (
  variantId = '2020',
  side: ProfileSide,
): number => {
  if (variantId === '6630R') return side === 'B' || side === 'C' ? 3 : 0;
  if (WIDE_FACE_ONLY_TAPPING_VARIANTS.has(variantId) && (side === 'A' || side === 'C')) return 0;
  if (side === 'B' || side === 'D') return getProfileTapPortCount(variantId);
  return Math.max(1, getProfileGrooveCount(variantId, side));
};

const clampGroove = (index: number, grooveCount: number) => (
  Math.max(0, Math.min(Math.max(1, grooveCount) - 1, Math.round(index)))
);

export const displayGrooveToPhysical = (
  side: ProfileSide,
  displayIndex: number,
  grooveCount: number,
) => {
  const index = clampGroove(displayIndex, grooveCount);
  return side === 'C' || side === 'D' ? Math.max(0, grooveCount - index - 1) : index;
};

export const physicalGrooveToDisplay = (
  side: ProfileSide,
  physicalIndex: number,
  grooveCount: number,
) => {
  const index = clampGroove(physicalIndex, grooveCount);
  return side === 'C' || side === 'D' ? Math.max(0, grooveCount - index - 1) : index;
};

export const getHolePhysicalGrooveIndex = (hole: DrillHole, variantId = '2020') => {
  const count = Math.max(1, getProfileGrooveCount(variantId, hole.side));
  if (Number.isFinite(hole.physicalGrooveIndex)) {
    return clampGroove(hole.physicalGrooveIndex as number, count);
  }
  return displayGrooveToPhysical(hole.side, hole.grooveIndex || 0, count);
};

/** Display-row mapping for the asymmetric 6630R section. No exit means
 * the drilled row has no corresponding opposite exterior face. */
export const getHoleExitSide = (hole: DrillHole, variantId = '2020'): ProfileSide | null => {
  if (hole.depthMm != null) return null;
  if (variantId !== '6630R') return OPPOSITE_PROFILE_SIDE[hole.side];
  const row = physicalGrooveToDisplay(hole.side, getHolePhysicalGrooveIndex(hole, variantId), getProfileGrooveCount(variantId, hole.side));
  if (hole.side === 'A') return 'C';
  if (hole.side === 'D') return 'B';
  if (hole.side === 'C' && row === 0) return 'A';
  if (hole.side === 'B' && row === 1) return 'D';
  return null;
};

export const getHoleDisplayGrooveIndex = (
  hole: DrillHole,
  viewedSide: ProfileSide,
  variantId = '2020',
) => {
  if (variantId === '6630R' && viewedSide !== hole.side) {
    return viewedSide === 'B' ? 1 : 0;
  }
  const count = Math.max(1, getProfileGrooveCount(variantId, viewedSide));
  return physicalGrooveToDisplay(viewedSide, getHolePhysicalGrooveIndex(hole, variantId), count);
};

export const grooveOrdinal = (index: number, language: Language) => {
  if (language === 'cn') return ['第一槽', '第二槽', '第三槽', '第四槽', '第五槽'][index] || `第${index + 1}槽`;
  if (language === 'jp') return ['第一溝', '第二溝', '第三溝', '第四溝', '第五溝'][index] || `第${index + 1}溝`;
  return `Groove ${index + 1}`;
};

export const describeHolePassage = (hole: DrillHole, variantId: string, language: Language) => {
  const exitSide = getHoleExitSide(hole, variantId);
  // A signed physical offset overrides the nearest slot, which only exists
  // to support older controls. Do not direct the factory to that slot.
  const entry = hole.side + (language === 'en' ? '' : '面');
  if (hole.depthMm != null) {
    const groove = hole.offsetMm == null && getProfileGrooveCount(variantId, hole.side) > 1
      ? ' ' + grooveOrdinal(getHoleDisplayGrooveIndex(hole, hole.side, variantId), language) : '';
    return entry + groove + ' · ' + { cn: '盲孔', en: 'Blind', jp: '止まり穴' }[language];
  }
  if (hole.offsetMm != null && exitSide) return entry + ' → ' + exitSide + (language === 'en' ? '' : '面');
  if (!exitSide) return `${hole.side} ${grooveOrdinal(getHoleDisplayGrooveIndex(hole, hole.side, variantId), language)} → ${language === 'cn' ? '无对面映射' : language === 'jp' ? '対面への反映なし' : 'No opposite-face reflection'}`;
  const entryCount = getProfileGrooveCount(variantId, hole.side);
  const exitCount = getProfileGrooveCount(variantId, exitSide);
  const entryGroove = entryCount >= 2
    ? ` ${grooveOrdinal(getHoleDisplayGrooveIndex(hole, hole.side, variantId), language)}`
    : '';
  const exitGroove = exitCount >= 2
    ? ` ${grooveOrdinal(getHoleDisplayGrooveIndex(hole, exitSide, variantId), language)}`
    : '';
  if (language === 'cn') return `${hole.side}面${entryGroove} → ${exitSide}面${exitGroove}`;
  if (language === 'jp') return `${hole.side}面${entryGroove} → ${exitSide}面${exitGroove}`;
  return `${hole.side}${entryGroove} → ${exitSide}${exitGroove}`;
};


/** 2047 catalog section: two Ø5.2 outer bores at ±13.5mm and
 * one Ø6.8 centre bore for M8. Wide-face slots align with the outer bores.
 * Other sections retain uniformly spaced module centres.
 */
export const profileSectionCenters = (span: number, count: number, variantId?: string, scale = 1): number[] => {
  if (variantId === '2047' && Math.abs(span * scale - 47) < 0.001) {
    if (count === 2) return [13.5 / scale, -13.5 / scale];
    if (count === 3) return [13.5 / scale, 0, -13.5 / scale];
  }
  return Array.from({ length: Math.max(1, count) }, (_, index) => span / 2 - (index + 0.5) * span / Math.max(1, count));
};
