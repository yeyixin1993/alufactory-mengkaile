import type { DIYSceneItem } from '../components/DIYDesigner';
import { buildPegboardPlan, productPegHoles, type PegPattern, type PegSpec } from './pegboardPlan';

// A fitted wooden panel keeps its structural kind, so the original frame and
// fittings continue to own its position, thickness and deletion lifecycle.
export function isDesignerPegboard(item: DIYSceneItem) {
  return item.kind === 'pegboard' || (item.kind === 'marine_board' && !!item.pegHolePattern);
}

export function designerPegSpec(item: DIYSceneItem): PegSpec {
  const material = item.kind === 'marine_board' ? 'marine' : 'aluminum';
  return {
    material, width: item.width ?? 0, height: item.height ?? 0, // The door mesh includes the 18 mm frame, its perforated sheet is 2 mm.
    thickness: item.doorMaterial === 'pegboard' ? 2 : item.thickness ?? 0,
    ...productPegHoles(material, item.pegHolePattern, item.pegHolePitch, item.pegHoleDiameter),
    mount: { type: material === 'marine' ? 'panel' : 'none' },
  };
}

export function designerPegError(item: DIYSceneItem): string | undefined {
  if (!isDesignerPegboard(item) || item.catalogPreviewOnly) return;
  if (item.pegHolePattern && !['round', 'square', 'ikea'].includes(item.pegHolePattern)) return '洞洞板孔型无效。';
  try { buildPegboardPlan(designerPegSpec(item)); }
  catch (error) { return error instanceof Error ? error.message : '洞洞板规格无效。'; }
}

export function boardPatternPatch(item: DIYSceneItem, pattern?: PegPattern): Partial<DIYSceneItem> {
  const wood = item.kind === 'marine_board';
  const holes = pattern ? productPegHoles(wood ? 'marine' : 'aluminum', pattern) : undefined;
  return {
    kind: wood ? 'marine_board' : pattern ? 'pegboard' : 'plate',
    pegHolePattern: holes?.pattern, pegHolePitch: holes?.pitch,
    pegHoleDiameter: holes?.pattern === 'round' ? holes.diameter : undefined,
  };
}
