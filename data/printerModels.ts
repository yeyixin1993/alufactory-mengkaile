import type { Language } from '../types';

/** Per-side horizontal & depth breathing clearance around the 3D printer chassis (20 mm on each side => +40 mm W & D). */
export const PRINTER_SIDE_MARGIN_MM = 20;
/** Vertical top clearance above the printer (or stacked top multicolor box) inside the printer chamber (+20 mm). */
export const PRINTER_TOP_MARGIN_MM = 20;
/** Extra height reserved when a top-mounted multicolor unit (Bambu AMS / Creality CFS / Anycubic ACE Pro, etc.) is enabled. */
export const PRINTER_TOP_AMS_HEIGHT_MM = 225;
/** Minimum center-to-center post span (mm) required before splitting out a flanking storage/filament column. */
export const PRINTER_MIN_SIDE_SPAN_MM = 240;
/** Minimum center-to-center vertical rail pitch (mm) between upper filament shelves above the printer chamber. */
export const PRINTER_MIN_UPPER_SHELF_PITCH_MM = 120;
/** Natural vertical height pitch (mm) added per upper filament shelf tier (290mm clear + 30mm rail = 320mm). */
export const PRINTER_UPPER_SHELF_PITCH_MM = 320;

export type PrinterBrandId = 'bambu' | 'creality' | 'anycubic' | 'flashforge' | 'elegoo' | 'qidi';

export interface PrinterBrandMeta {
  id: PrinterBrandId;
  name: Record<Language, string>;
}

export interface PrinterModelSpec {
  id: string;
  brandId: PrinterBrandId;
  /** Short model display name shown on selector buttons, e.g. "P1S", "X1C", "H2D", "K2 Plus". */
  name: string;
  /** Official physical chassis width (left-to-right, mm). */
  widthMm: number;
  /** Official physical chassis depth (front-to-back, mm). */
  depthMm: number;
  /** Official physical chassis height (bottom-to-top, mm). */
  heightMm: number;
  /** True for i3/bed-slinger models whose Y-axis heatbed travels beyond the base depth during printing. */
  bedslinger?: boolean;
  /** Recommended total front-to-back motion depth (mm) when enclosing a bed-slinger with a back panel/door. */
  motionDepthMm?: number;
}

export const PRINTER_BRANDS: PrinterBrandMeta[] = [
  { id: 'bambu', name: { cn: '拓竹 Bambu', en: 'Bambu Lab', jp: 'Bambu Lab' } },
  { id: 'creality', name: { cn: '创想三维', en: 'Creality', jp: 'Creality' } },
  { id: 'anycubic', name: { cn: '纵维立方', en: 'Anycubic', jp: 'Anycubic' } },
  { id: 'flashforge', name: { cn: '闪铸', en: 'Flashforge', jp: 'Flashforge' } },
  { id: 'elegoo', name: { cn: '智能派', en: 'Elegoo', jp: 'Elegoo' } },
  { id: 'qidi', name: { cn: '起迪 QIDI', en: 'QIDI Tech', jp: 'QIDI Tech' } },
];

export const PRINTER_MODELS: PrinterModelSpec[] = [
  // 1. 拓竹 Bambu Lab (default brand)
  { id: 'bambu_a1_mini', brandId: 'bambu', name: 'A1 mini', widthMm: 347, depthMm: 315, heightMm: 365, bedslinger: true, motionDepthMm: 390 },
  { id: 'bambu_a1', brandId: 'bambu', name: 'A1', widthMm: 465, depthMm: 410, heightMm: 430, bedslinger: true, motionDepthMm: 615 },
  { id: 'bambu_p1p', brandId: 'bambu', name: 'P1P', widthMm: 386, depthMm: 389, heightMm: 458 },
  { id: 'bambu_p1s', brandId: 'bambu', name: 'P1S', widthMm: 389, depthMm: 389, heightMm: 458 },
  { id: 'bambu_p2s', brandId: 'bambu', name: 'P2S', widthMm: 392, depthMm: 406, heightMm: 478 },
  { id: 'bambu_x1c', brandId: 'bambu', name: 'X1C', widthMm: 389, depthMm: 389, heightMm: 457 },
  { id: 'bambu_x1e', brandId: 'bambu', name: 'X1E', widthMm: 389, depthMm: 389, heightMm: 457 },
  { id: 'bambu_h2s', brandId: 'bambu', name: 'H2S', widthMm: 492, depthMm: 514, heightMm: 626 },
  { id: 'bambu_h2d', brandId: 'bambu', name: 'H2D', widthMm: 492, depthMm: 514, heightMm: 626 },
  { id: 'bambu_h2c', brandId: 'bambu', name: 'H2C', widthMm: 492, depthMm: 514, heightMm: 626 },

  // 2. 创想三维 Creality
  { id: 'creality_k1', brandId: 'creality', name: 'K1', widthMm: 355, depthMm: 355, heightMm: 480 },
  { id: 'creality_k1c', brandId: 'creality', name: 'K1C', widthMm: 355, depthMm: 355, heightMm: 482 },
  { id: 'creality_k1_se', brandId: 'creality', name: 'K1 SE', widthMm: 355, depthMm: 355, heightMm: 482 },
  { id: 'creality_k1_max', brandId: 'creality', name: 'K1 Max', widthMm: 435, depthMm: 462, heightMm: 526 },
  { id: 'creality_k2_plus', brandId: 'creality', name: 'K2 Plus', widthMm: 495, depthMm: 515, heightMm: 640 },
  { id: 'creality_hi', brandId: 'creality', name: 'Creality Hi', widthMm: 409, depthMm: 392, heightMm: 477, bedslinger: true, motionDepthMm: 550 },
  { id: 'creality_ender3_v3', brandId: 'creality', name: 'Ender-3 V3', widthMm: 358, depthMm: 374, heightMm: 498, bedslinger: true, motionDepthMm: 510 },
  { id: 'creality_ender3_v3_se', brandId: 'creality', name: 'Ender-3 V3 SE', widthMm: 349, depthMm: 364, heightMm: 490, bedslinger: true, motionDepthMm: 500 },
  { id: 'creality_ender3_v3_ke', brandId: 'creality', name: 'Ender-3 V3 KE', widthMm: 433, depthMm: 366, heightMm: 490, bedslinger: true, motionDepthMm: 500 },
  { id: 'creality_ender3_v3_plus', brandId: 'creality', name: 'Ender-3 V3 Plus', widthMm: 410, depthMm: 445, heightMm: 577, bedslinger: true, motionDepthMm: 610 },

  // 3. 纵维立方 Anycubic
  { id: 'anycubic_kobra_s1', brandId: 'anycubic', name: 'Kobra S1', widthMm: 400, depthMm: 410, heightMm: 490 },
  { id: 'anycubic_kobra_3', brandId: 'anycubic', name: 'Kobra 3', widthMm: 453, depthMm: 505, heightMm: 483, bedslinger: true, motionDepthMm: 620 },
  { id: 'anycubic_kobra_2_pro', brandId: 'anycubic', name: 'Kobra 2 Pro', widthMm: 435, depthMm: 463, heightMm: 486, bedslinger: true, motionDepthMm: 580 },
  { id: 'anycubic_kobra_3_max', brandId: 'anycubic', name: 'Kobra 3 Max', widthMm: 640, depthMm: 706, heightMm: 753, bedslinger: true, motionDepthMm: 900 },
  { id: 'anycubic_photon_m7_pro', brandId: 'anycubic', name: 'Photon M7 Pro', widthMm: 312, depthMm: 315, heightMm: 520 },

  // 4. 闪铸 Flashforge
  { id: 'flashforge_ad5m', brandId: 'flashforge', name: 'AD5M', widthMm: 363, depthMm: 376, heightMm: 413 },
  { id: 'flashforge_ad5m_pro', brandId: 'flashforge', name: 'AD5M Pro', widthMm: 380, depthMm: 400, heightMm: 453 },
  { id: 'flashforge_ad5x', brandId: 'flashforge', name: 'AD5X', widthMm: 363, depthMm: 402, heightMm: 448 },

  // 5. 智能派 Elegoo
  { id: 'elegoo_centauri_carbon', brandId: 'elegoo', name: 'Centauri Carbon', widthMm: 398, depthMm: 404, heightMm: 490 },
  { id: 'elegoo_neptune_4_pro', brandId: 'elegoo', name: 'Neptune 4 Pro', widthMm: 475, depthMm: 445, heightMm: 515, bedslinger: true, motionDepthMm: 550 },
  { id: 'elegoo_neptune_4_plus', brandId: 'elegoo', name: 'Neptune 4 Plus', widthMm: 533, depthMm: 517, heightMm: 638, bedslinger: true, motionDepthMm: 750 },
  { id: 'elegoo_neptune_4_max', brandId: 'elegoo', name: 'Neptune 4 Max', widthMm: 658, depthMm: 632, heightMm: 740, bedslinger: true, motionDepthMm: 860 },
  { id: 'elegoo_saturn_4_ultra', brandId: 'elegoo', name: 'Saturn 4 Ultra', widthMm: 327, depthMm: 329, heightMm: 548 },

  // 6. 起迪 QIDI Tech
  { id: 'qidi_q1_pro', brandId: 'qidi', name: 'Q1 Pro', widthMm: 477, depthMm: 467, heightMm: 489 },
  { id: 'qidi_q2', brandId: 'qidi', name: 'Q2', widthMm: 402, depthMm: 438, heightMm: 494 },
  { id: 'qidi_plus_4', brandId: 'qidi', name: 'Plus 4', widthMm: 505, depthMm: 487, heightMm: 550 },
  { id: 'qidi_x_plus_3', brandId: 'qidi', name: 'X-Plus 3', widthMm: 511, depthMm: 527, heightMm: 529 },
  { id: 'qidi_x_max_3', brandId: 'qidi', name: 'X-Max 3', widthMm: 553, depthMm: 553, heightMm: 601 },
];

export const DEFAULT_PRINTER_MODEL_ID = 'bambu_p1s';

export interface PrinterModelGroup extends PrinterModelSpec {
  modelIds: string[];
}

// Only the picker merges models. Saved designs keep their original catalog ID.
function groupPrinterModels(models: PrinterModelSpec[]): PrinterModelGroup[] {
  const groups = new Map<string, PrinterModelSpec[]>();
  for (const model of models) {
    const key = [model.brandId, model.widthMm, model.depthMm, model.heightMm].join('/');
    const members = groups.get(key);
    if (members) members.push(model);
    else groups.set(key, [model]);
  }
  return Array.from(groups.values(), members => ({
    ...(members.find(m => m.id === DEFAULT_PRINTER_MODEL_ID) ?? members[0]),
    modelIds: members.map(m => m.id),
    name: members.map(m => m.name).join(' / '),
  }));
}

export const PRINTER_MODEL_GROUPS = groupPrinterModels(PRINTER_MODELS);

export function getPrinterModelGroup(modelId?: string | null): PrinterModelGroup {
  const { id } = getPrinterModelSpec(modelId);
  return PRINTER_MODEL_GROUPS.find(group => group.modelIds.includes(id))!;
}

export function getPrinterModelSpec(modelId?: string | null): PrinterModelSpec {
  if (modelId) {
    const found = PRINTER_MODELS.find((m) => m.id === modelId);
    if (found) return found;
  }
  return PRINTER_MODELS.find((m) => m.id === DEFAULT_PRINTER_MODEL_ID) || PRINTER_MODELS[0];
}

export function getPrinterBrandMeta(brandId: PrinterBrandId): PrinterBrandMeta {
  return PRINTER_BRANDS.find((b) => b.id === brandId) || PRINTER_BRANDS[0];
}

/**
 * Computes the required clear opening (mm) of the dedicated printer chamber:
 * 20 mm per side on width & depth (+40 mm total W/D), +20 mm above top (+225 mm when top AMS/multicolor unit is enabled).
 */
export function getPrinterChamberOpeningMm(modelId?: string | null, topAms = false) {
  const spec = getPrinterModelSpec(modelId);
  const amsExtra = topAms ? PRINTER_TOP_AMS_HEIGHT_MM : 0;
  const effectiveBodyHeightMm = spec.heightMm + amsExtra;
  return {
    spec,
    bodyWidthMm: spec.widthMm,
    bodyDepthMm: spec.depthMm,
    bodyHeightMm: spec.heightMm,
    amsHeightMm: amsExtra,
    effectiveBodyHeightMm,
    openWidthMm: spec.widthMm + PRINTER_SIDE_MARGIN_MM * 2,
    openDepthMm: spec.depthMm + PRINTER_SIDE_MARGIN_MM * 2,
    openHeightMm: effectiveBodyHeightMm + PRINTER_TOP_MARGIN_MM,
  };
}

export const printerDrawerDeckY = (drawerLevels: number) =>
  115 + Math.max(1, Math.min(4, Math.round(drawerLevels || 1))) * 195;

/**
 * Natural outer frame height (excluding optional full-overlay top panel) so that:
 * - At `upperLevels = 0`, the top cap sits directly at `openHeightMm` above the printer deck
 *   (`最上面是嵌入型打印仓，正好把所选打印机卡进去`, e.g. 883 mm for Bambu P1S with 1 drawer & leveling feet).
 * - Storage bays add 320 mm each, above an enclosed printer or below one on the top deck.
 */
export function getPrinterRackNaturalHeightMm(
  modelId?: string | null,
  topAms = false,
  frameOption?: string | null,
  baseOption?: string | null,
  drawerLevels = 1,
  upperLevels = 0,
  placement: 'wrapped' | 'on_top' = 'wrapped',
): number {
  const is2047 = frameOption === '2047_2020';
  const railHalf = is2047 ? 10 : 15;
  const lift = baseOption === 'caster' ? 80 : baseOption === 'none' ? 0 : 50;
  const opening = getPrinterChamberOpeningMm(modelId, topAms);
  const uppers = Math.max(0, Math.min(4, Math.round(upperLevels || 0)));
  const chamber = placement === 'wrapped' ? 2 * railHalf + opening.openHeightMm : 0;
  const cabinetHeightMm = printerDrawerDeckY(drawerLevels) + railHalf + chamber + uppers * PRINTER_UPPER_SHELF_PITCH_MM;
  return cabinetHeightMm + lift;
}

/**
 * Maximum selectable upper filament shelf count (`0..4`) when `heightMm` is allowed to auto-expand up to `maxFrameHeightMm`.
 */
export function getPrinterRackAdjustableMaxUpperLevels(
  maxFrameHeightMm: number,
  modelId?: string | null,
  topAms = false,
  frameOption?: string | null,
  baseOption?: string | null,
  drawerLevels = 1,
): number {
  const baseZeroHeight = getPrinterRackNaturalHeightMm(modelId, topAms, frameOption, baseOption, drawerLevels, 0);
  const availableAbove = Math.max(0, maxFrameHeightMm - baseZeroHeight);
  return Math.max(0, Math.min(4, Math.floor(availableAbove / PRINTER_MIN_UPPER_SHELF_PITCH_MM)));
}

/**
 * Minimum bare frame outer dimensions (excluding optional full-overlay side/back panels or front doors)
 * required to give the selected printer its full `(W+40) × (D+40) × (H+20)` clear opening.
 */
export function getPrinterMinFrameDimensionsMm(
  modelId?: string | null,
  topAms = false,
  frameOption?: string | null,
  baseOption?: string | null,
  drawerLevels = 1,
) {
  const is2047 = frameOption === '2047_2020';
  const railHalf = is2047 ? 10 : 15;
  const postWidthX = railHalf * 2;
  const opening = getPrinterChamberOpeningMm(modelId, topAms);
  const lift = baseOption === 'caster' ? 80 : baseOption === 'none' ? 0 : 50;
  const minSafeDeckY = Math.max(255, 110 + Math.max(1, Math.round(drawerLevels || 1)) * 145);
  const minCabinetHeightMm = minSafeDeckY + 3 * railHalf + opening.openHeightMm;
  return {
    minFrameWidthMm: opening.openWidthMm + 2 * postWidthX,
    minFrameDepthMm: opening.openDepthMm + 2 * postWidthX,
    minFrameHeightMm: minCabinetHeightMm + lift,
    opening,
  };
}

export interface PrinterRackColumnPlan {
  boundaryXs: number[];
  columns: number;
  printerBayIndex: number;
  printerBayCenterX: number;
  printerBayClearWidthMm: number;
  bayOuterWidths: number[];
}

/**
 * Plans horizontal post centerlines (`boundaryXs`) for the 3D printer rack:
 * - Wide frame (`extraSpan >= 480 mm`): symmetric 3-column layout `[left, centered printer bay, right]`
 *   with the middle bay locked strictly to `openWidthMm`.
 * - Medium frame (`240 <= extraSpan < 480 mm`): 2-column layout `[printer bay, right filament column]`
 *   with bay 0 locked strictly to `openWidthMm`.
 * - Compact single-column frame (`extraSpan < 240 mm`): 1-column layout spanning the frame.
 */
export function planPrinterRackColumns(
  frameWidthMm: number,
  frameOption?: string | null,
  modelId?: string | null,
): PrinterRackColumnPlan {
  const is2047 = frameOption === '2047_2020';
  const railHalf = is2047 ? 10 : 15;
  const postWidthX = railHalf * 2;
  const opening = getPrinterChamberOpeningMm(modelId, false);
  const left0 = Number((-frameWidthMm / 2 + railHalf).toFixed(3));
  const right0 = Number((frameWidthMm / 2 - railHalf).toFixed(3));
  const totalSpan = frameWidthMm - 2 * railHalf;
  const printerSpan = opening.openWidthMm + postWidthX;
  const extraSpan = totalSpan - printerSpan;

  let boundaryXs: number[];
  let printerBayIndex: number;

  if (extraSpan >= PRINTER_MIN_SIDE_SPAN_MM * 2) {
    const leftSideSpan = Math.floor(extraSpan / 2);
    const pLeft = Number((left0 + leftSideSpan).toFixed(3));
    const pRight = Number((pLeft + printerSpan).toFixed(3));
    boundaryXs = [left0, pLeft, pRight, right0];
    printerBayIndex = 1;
  } else if (extraSpan >= PRINTER_MIN_SIDE_SPAN_MM) {
    const pRight = Number((left0 + printerSpan).toFixed(3));
    boundaryXs = [left0, pRight, right0];
    printerBayIndex = 0;
  } else {
    boundaryXs = [left0, right0];
    printerBayIndex = 0;
  }

  const pStart = boundaryXs[printerBayIndex];
  const pEnd = boundaryXs[printerBayIndex + 1];
  const printerBayCenterX = Number(((pStart + pEnd) / 2).toFixed(3));
  const printerBayClearWidthMm = Math.max(0, Math.round(pEnd - pStart - postWidthX));
  const bayOuterWidths = boundaryXs.slice(0, -1).map((x, idx) =>
    Math.round(boundaryXs[idx + 1] - x + postWidthX),
  );

  return {
    boundaryXs,
    columns: boundaryXs.length - 1,
    printerBayIndex,
    printerBayCenterX,
    printerBayClearWidthMm,
    bayOuterWidths,
  };
}

export interface PrinterRackVerticalPlan {
  yBottom: number;
  yDeck: number;
  yTop: number;
  upperShelfYs: number[];
  minUpperLevels: number;
  maxUpperLevels: number;
  effectiveUpperLevels: number;
  targetChamberHeightMm: number;
  printerChamberClearHeightMm: number;
  maxDrawerLevels: number;
}

/**
 * Plans vertical rail centers (`yBottom`, `yDeck`, `upperShelfYs`, `yTop`) in cabinet coordinates (`0 .. cabinetHeightMm`):
 * - Regardless of how many upper filament shelves (`1..4`) the customer adds, the first shelf above
 *   the printer deck (`upperShelfYs[0]`) is ALWAYS locked to `yDeck + 2*railHalf + openHeightMm`,
 *   guaranteeing a printer compartment whose exact clear height matches the selected printer + 20 mm.
 * - Any additional upper filament shelves (`2..4`) evenly subdivide the remaining height above the printer chamber.
 * - When overall rack height is lowered so no upper storage band fits above the printer chamber, `yTop` itself
 *   caps the printer chamber and `yDeck` compresses gracefully down toward `minSafeDeckY` to preserve `openHeightMm`.
 */
export function planPrinterRackVertical(
  cabinetHeightMm: number,
  requestedDrawerLevels: number,
  requestedUpperLevels: number | undefined,
  frameOption?: string | null,
  modelId?: string | null,
  topAms = false,
): PrinterRackVerticalPlan {
  const is2047 = frameOption === '2047_2020';
  const railHalf = is2047 ? 10 : 15;
  const opening = getPrinterChamberOpeningMm(modelId, topAms);
  const yBottom = railHalf;
  const yTop = cabinetHeightMm - railHalf;

  // Allow up to 4 bottom drawer tiers while reserving at least 380 mm upper chamber height.
  const maxDrawerLevels = Math.max(1, Math.min(4, Math.floor((cabinetHeightMm - 460) / 145)));
  const drawerLevels = Math.max(1, Math.min(maxDrawerLevels, Math.round(requestedDrawerLevels || 1)));

  const minSafeDeckY = Math.max(255, 110 + drawerLevels * 145);
  const idealDeckY = printerDrawerDeckY(drawerLevels);
  const maxDeckY = Math.max(255, cabinetHeightMm - 380);
  const ceilingFitDeckY = yTop - 2 * railHalf - opening.openHeightMm;
  const yDeck = Math.round(
    Math.min(maxDeckY, Math.min(idealDeckY, Math.max(minSafeDeckY, ceilingFitDeckY))),
  );

  const targetCeilingY = yDeck + 2 * railHalf + opening.openHeightMm;
  const remainingAbovePrinter = yTop - targetCeilingY;

  let minUpperLevels = 0;
  let maxUpperLevels = 0;
  let effectiveUpperLevels = 0;
  const upperShelfYs: number[] = [];

  if (remainingAbovePrinter >= PRINTER_MIN_UPPER_SHELF_PITCH_MM) {
    minUpperLevels = 0;
    maxUpperLevels = Math.max(
      1,
      Math.min(4, Math.floor(remainingAbovePrinter / PRINTER_MIN_UPPER_SHELF_PITCH_MM)),
    );
    const rawUpper = requestedUpperLevels === undefined ? 0 : Math.round(requestedUpperLevels);
    effectiveUpperLevels = Math.max(0, Math.min(maxUpperLevels, rawUpper));
    if (effectiveUpperLevels >= 1) {
      upperShelfYs.push(Math.round(targetCeilingY));
      for (let k = 1; k < effectiveUpperLevels; k += 1) {
        const y = Math.round(targetCeilingY + (remainingAbovePrinter * k) / effectiveUpperLevels);
        if (y > upperShelfYs[upperShelfYs.length - 1] + 80 && y < yTop - 80) {
          upperShelfYs.push(y);
        }
      }
    }
  }

  const ceilingRailY = upperShelfYs.length > 0 ? upperShelfYs[0] : yTop;
  const printerChamberClearHeightMm = Math.max(0, Math.round(ceilingRailY - yDeck - 2 * railHalf));

  return {
    yBottom,
    yDeck,
    yTop,
    upperShelfYs,
    minUpperLevels,
    maxUpperLevels,
    effectiveUpperLevels,
    targetChamberHeightMm: opening.openHeightMm,
    printerChamberClearHeightMm,
    maxDrawerLevels,
  };
}
