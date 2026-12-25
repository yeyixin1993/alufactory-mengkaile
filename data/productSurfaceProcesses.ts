import { BOARD_PRODUCT_RULES } from './boardProductRules';
import type { Language, ProfileFinish } from '../types';
import { allowedProcessCutEnds, finishForCutEnd, getColorProcessCatalog, getSurfaceMaxLength, SURFACE_PROCESSES, anodizedFinishesFor, defaultAnodizedFinish, type ColorProcessCatalog, type CutEnd, type SurfaceColor, type SurfaceProcess, type AnodizedFinish } from './profileColorProcesses';

export type ProductSurfaceKind = 'iron_board' | 'aluminum_plate' | 'pegboard' | 'marine_board' | 'wood_frame' | 'aluminum_frame' | 'veneered_frame' | 'accessory' | 'anodizable_accessory';
export interface ProductSurfaceSelection {
  colorId: string;
  surfaceProcess?: SurfaceProcess;
  surfaceProcessName?: string;
  surfaceCutEnd?: CutEnd;
  anodizedFinish?: AnodizedFinish;
  finish?: ProfileFinish;
  colorNames?: Record<Language, string>;
  colorHex?: string;
  colorImageUrl?: string;
}
export interface SurfaceDimensions { width?: number; height?: number; length?: number; }
export const clearProductSurface = {
  surfaceProcess: undefined, surfaceProcessName: undefined, surfaceCutEnd: undefined, anodizedFinish: undefined,
  colorNames: undefined, colorHex: undefined, colorImageUrl: undefined,
};
const woodKinds: ProductSurfaceKind[] = ['marine_board', 'wood_frame'];
const accessoryKinds: ProductSurfaceKind[] = ['accessory', 'anodizable_accessory'];
export const isUnpaintedProductColor = (kind: ProductSurfaceKind, colorId: string) =>
  woodKinds.includes(kind) ? ['natural', 'wood_natural'].includes(colorId)
  : accessoryKinds.includes(kind) && colorId === 'natural';

export function canAnodizeAccessorySelection(rows: Array<{ code?: number | string; series?: string; naturalOnly?: boolean; quantity?: number }>) {
  const coloredRows = rows.filter(row => !row.naturalOnly && (row.quantity === undefined || row.quantity > 0));
  return coloredRows.length > 0 && coloredRows.every(row => {
    const code = String(row.code || '').toUpperCase();
    return ['2', '3', '7', '7L', '7T'].includes(code) || (code === '9' && String(row.series) === '1515');
  });
}

export function productSurfaceProcesses(kind: ProductSurfaceKind): SurfaceProcess[] {
  if (kind === 'veneered_frame') return [];
  if (woodKinds.includes(kind) || kind === 'iron_board') return ['water_based'];
  // Aluminum hardware (No.1/2/7L/7T/9 plates, brackets) can be anodized like
  // the profile, so anodized-only frame colors still color-match them.
  if (kind === 'accessory') return ['anodized', 'water_based'];
  if (kind === 'aluminum_frame') return ['anodized', 'water_based', 'textured'];
  return ['anodized', 'water_based'];
}

export function productSurfaceProcessName(kind: ProductSurfaceKind, process: SurfaceProcess, language: Language = 'cn', source = getColorProcessCatalog()) {
  if (woodKinds.includes(kind) && process === 'water_based') return { cn: '水性漆', en: 'Water-based paint', jp: '水性塗装' }[language];
  return (source.processes.find(p => p.id === process) || SURFACE_PROCESSES.find(p => p.id === process))?.name[language] || process;
}

export function availableProductSurfaceColors(kind: ProductSurfaceKind, source = getColorProcessCatalog()): SurfaceColor[] {
  if (kind === 'veneered_frame') return [];
  const processes = productSurfaceProcesses(kind);
  // Keep the metal silver entry, but represent unpainted wood/hardware separately.
  const eligible = source.colors.filter(color => color.active && color.mappingStatus === 'confirmed'
    && color.allowedProcesses.some(process => processes.includes(process))
    && (!(woodKinds.includes(kind) || accessoryKinds.includes(kind)) || color.id !== 'natural'));
  if (!woodKinds.includes(kind) && !accessoryKinds.includes(kind)) return eligible;
  return [{ id: woodKinds.includes(kind) ? 'wood_natural' : 'natural', name: woodKinds.includes(kind)
    ? { cn: '原木本色／不上色', en: 'Natural wood / unpainted', jp: '木地・無着色' }
    : { cn: '本色／不上色', en: 'Natural / unpainted', jp: '素地・無着色' }, active: true, mappingStatus: 'confirmed', allowedProcesses: [] }, ...eligible];
}

export function selectProductSurface(kind: ProductSurfaceKind, colorId: string, preferredProcess?: SurfaceProcess, previous?: ProductSurfaceSelection, source = getColorProcessCatalog()): ProductSurfaceSelection | null {
  if (kind === 'veneered_frame') return { colorId: '', ...clearProductSurface, finish: undefined };
  if (!source.enabled) return null;
  if (isUnpaintedProductColor(kind, colorId)) {
    const natural = availableProductSurfaceColors(kind, source)[0];
    return { ...clearProductSurface, colorId, colorNames: natural.name, finish: previous?.finish };
  }
  const color = availableProductSurfaceColors(kind, source).find(c => c.id === colorId);
  if (!color) return null;
  const allowed = productSurfaceProcesses(kind).filter(process => color.allowedProcesses.includes(process));
  const process = allowed.includes(preferredProcess!) ? preferredProcess! : allowed[0];
  if (!process) return null;
  const ends = kind === 'aluminum_frame' ? allowedProcessCutEnds(process, colorId, false, source) : [];
  const cutEnd = ends.includes(previous?.surfaceCutEnd!) && previous?.colorId === colorId && previous.surfaceProcess === process ? previous.surfaceCutEnd : ends[0];
  const finishes = process === 'anodized' ? anodizedFinishesFor(colorId, source) : [];
  const oldFinish = previous?.anodizedFinish;
  const anodizedFinish: AnodizedFinish | undefined = finishes.length
    ? (oldFinish && finishes.includes(oldFinish) ? oldFinish : defaultAnodizedFinish(colorId, source))
    : undefined;
  return { colorId, surfaceProcess: process, surfaceProcessName: productSurfaceProcessName(kind, process, 'cn', source),
    surfaceCutEnd: cutEnd, anodizedFinish, finish: kind === 'aluminum_frame' ? finishForCutEnd(colorId, cutEnd) : previous?.finish,
    colorNames: color.name, colorHex: color.hex, colorImageUrl: color.imageUrl };
}

export function getMetalSheetLimits(kind: ProductSurfaceKind, selection: ProductSurfaceSelection, source = getColorProcessCatalog()) {
  if (kind !== 'pegboard' && kind !== 'aluminum_plate' && kind !== 'iron_board') return undefined;
  const { pegboard, aluminumPlate } = BOARD_PRODUCT_RULES;
  const short = kind === 'aluminum_plate' ? aluminumPlate.maxHeightMm : pegboard.maxShortSideMm;
  const long = kind === 'aluminum_plate' ? aluminumPlate.maxWidthMm : pegboard.maxLongSideMm;
  const cap = kind === 'iron_board' ? long : getSurfaceMaxLength(selection, source);
  return { short: Math.min(short, cap), long: Math.min(long, cap) };
}

export function getProductSurfaceMaxDimension(kind: ProductSurfaceKind, selection: ProductSurfaceSelection, source = getColorProcessCatalog()): number | undefined {
  if (kind === 'aluminum_frame' || (kind === 'anodizable_accessory' && selection.surfaceProcess === 'anodized')) {
    return getSurfaceMaxLength(selection, source);
  }
  return getMetalSheetLimits(kind, selection, source)?.long;
}

export function getProductSurfaceError(kind: ProductSurfaceKind, selection: ProductSurfaceSelection, dimensions: SurfaceDimensions = {}, source: ColorProcessCatalog = getColorProcessCatalog(), requireSelection = true, language: Language = 'cn'): string | null {
  const tagged = selection.surfaceProcess !== undefined || selection.surfaceCutEnd !== undefined;
  if (kind === 'veneered_frame') return tagged ? '包木皮相框不提供上色工艺，请清除原工艺后保存。' : null;
  if (!source.enabled) return tagged ? '上色工艺目录当前不可用，请稍后重试。' : null;
  if (isUnpaintedProductColor(kind, selection.colorId)) return tagged ? '原木本色或本色配件不选择上色工艺。' : null;
  if (!tagged && !requireSelection) return null;
  const color = availableProductSurfaceColors(kind, source).find(c => c.id === selection.colorId);
  if (!color) return '该颜色当前不适用于此类商品，请重新选择颜色。';
  const process = selection.surfaceProcess;
  if (!process || !productSurfaceProcesses(kind).includes(process) || !color.allowedProcesses.includes(process)) return '该颜色不支持此类商品所选的上色工艺，请重新选择。';
  if (kind === 'aluminum_frame') {
    if (!selection.surfaceCutEnd || !allowedProcessCutEnds(process, color.id, false, source).includes(selection.surfaceCutEnd)) return '此铝框颜色与工艺不支持所选截面处理。';
    if (selection.finish !== finishForCutEnd(color.id, selection.surfaceCutEnd)) return '铝框截面选项与保存的计价档不一致。';
  } else if (selection.surfaceCutEnd !== undefined) return '此类商品不使用型材截面选项，请重新选择工艺。';
  const sheet = getMetalSheetLimits(kind, selection, source);
  if (sheet) {
    const { width = 0, height = 0 } = dimensions;
    if (Math.max(width, height) > sheet.long || Math.min(width, height) > sheet.short) {
      const size = `${sheet.short} × ${sheet.long} mm`;
      return { cn: `此颜色与工艺的单板上限为 ${size}，请调整尺寸。`,
        en: `Maximum sheet size for this finish is ${size}. Please adjust the dimensions.`,
        jp: `この色・処理の最大板サイズは ${size} です。寸法を調整してください。` }[language];
    }
    return null;
  }
  const max = getProductSurfaceMaxDimension(kind, selection, source);
  if (max !== undefined && Object.values(dimensions).some(value => value !== undefined && Number.isFinite(value) && value > max)) {
    return `${color.name.cn} · ${productSurfaceProcessName(kind, process, 'cn', source)}：任意一边不得超过 ${max}mm，请调整尺寸或选择其他工艺。`;
  }
  return null;
}
