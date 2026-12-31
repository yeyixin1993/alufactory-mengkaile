import type { DIYSceneItem } from '../components/DIYDesigner';
import { buildPegboardPlan, PEG_THICKNESSES, productPegHoles, type PegPattern, type PegSpec } from './pegboardPlan';

// A fitted wooden panel keeps its structural kind, so the original frame and
// fittings continue to own its position, thickness and deletion lifecycle.
export function isDesignerPegboard(item: DIYSceneItem) {
  return item.kind === 'pegboard' || (item.kind === 'marine_board' && !!item.pegHolePattern);
}

export function isDesignerSidePanel(item: DIYSceneItem) {
  return item.kind === 'marine_board' && /:side-(?:left|right|back|front)(?::|$)/.test(item.attachmentKey || '');
}

/** Only fitted sides and backs have a thickness-specific drilling pattern. */
export function sidePegPattern(thickness?: number): 'ikea' | 'round' | undefined {
  if (thickness === 5) return 'ikea';
  if (thickness === 12 || thickness === 18) return 'round';
}

export function designerPegSpec(item: DIYSceneItem): PegSpec {
  const material = item.kind === 'marine_board' ? 'marine' : 'aluminum';
  const pattern = item.pegHolePattern ?? (isDesignerSidePanel(item) ? sidePegPattern(item.thickness) : undefined);
  return {
    material, width: item.width ?? 0, height: item.height ?? 0, // The door mesh includes the 18 mm frame, its perforated sheet is 2 mm.
    thickness: item.doorMaterial === 'pegboard' ? 2 : item.thickness ?? 0,
    ...productPegHoles(material, pattern, item.pegHolePitch, item.pegHoleDiameter),
    mount: { type: material === 'marine' ? 'panel' : 'none' },
  };
}

export function designerPegError(item: DIYSceneItem): string | undefined {
  if (!item.catalogPreviewOnly && isDesignerPegboard(item) && item.boardCutouts?.length) return '带避柱切口的层板暂不支持洞洞板加工，请切换为普通层板。';
  if (!item.catalogPreviewOnly && item.pegHolePattern && isDesignerSidePanel(item)) {
    const allowed = sidePegPattern(item.thickness);
    if (allowed && item.pegHolePattern !== allowed) {
      return `${item.thickness} mm 侧板洞洞板仅支持${allowed === 'ikea' ? '宜家孔' : '圆孔'}，请调整孔型。`;
    }
  }
  return designerPegGeometryError(item);
}

// Keep the original holes visible in older designs until the user changes them.
export function designerPegGeometryError(item: DIYSceneItem): string | undefined {
  if (!isDesignerPegboard(item) || item.catalogPreviewOnly) return;
  if (item.pegHolePattern && !['round', 'square', 'ikea'].includes(item.pegHolePattern)) return '洞洞板孔型无效。';
  try { buildPegboardPlan(designerPegSpec(item)); }
  catch (error) { return error instanceof Error ? error.message : '洞洞板规格无效。'; }
}

export function needsPegThickness(item: DIYSceneItem, thickness = item.thickness) {
  return item.kind === 'plate' && !PEG_THICKNESSES.aluminum.includes(thickness ?? 0);
}

export function boardPatternPatch(item: DIYSceneItem, pattern?: PegPattern, thickness?: number): Partial<DIYSceneItem> {
  if (pattern && (item.boardCutouts?.length || needsPegThickness(item, thickness) || (isDesignerSidePanel(item) && pattern !== sidePegPattern(item.thickness)))) return {};
  const wood = item.kind === 'marine_board';
  const holes = pattern ? productPegHoles(wood ? 'marine' : 'aluminum', pattern) : undefined;
  return {
    kind: wood ? 'marine_board' : pattern ? 'pegboard' : 'plate',
    ...(item.kind === 'plate' && pattern && thickness !== undefined ? { thickness } : {}),
    pegHolePattern: holes?.pattern, pegHolePitch: holes?.pitch,
    pegHoleDiameter: holes?.pattern === 'round' ? holes.diameter : undefined,
  };
}

export function boardThicknessPatch(item: DIYSceneItem, thickness: number): Partial<DIYSceneItem> {
  const pattern = sidePegPattern(thickness);
  // Keep custom round dimensions when moving between 12 and 18 mm.
  if (isDesignerSidePanel(item) && item.pegHolePattern && pattern && item.pegHolePattern !== pattern) {
    return { thickness, ...boardPatternPatch({ ...item, thickness }, pattern) };
  }
  return { thickness };
}
