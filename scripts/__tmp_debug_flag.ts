import { materializeLightCustomScene, inspectDesignerSurfaceSelections, designerProductSurfaceKind } from '../components/DIYDesigner';
import { getLightCustomPreset } from '../utils/lightCustomPresets';
import { getProductSurfaceError } from '../data/productSurfaceProcesses';
const open = getLightCustomPreset('open-rack').defaults;
const r = materializeLightCustomScene({ ...open, sidePanels: { left: true, right: true, back: true }, sidePanelType: 'pegboard' });
const flagged = inspectDesignerSurfaceSelections(r.items);
flagged.forEach(i => {
  const kind = designerProductSurfaceKind(i);
  const err = getProductSurfaceError(kind as any, i as any, { width: i.width, height: i.height, length: i.length }, undefined, false);
  console.log('FLAGGED', i.kind, 'w', i.width, 'h', i.height, 'sp', i.surfaceProcess, 'kind', kind, 'surfaceErr', err);
});
