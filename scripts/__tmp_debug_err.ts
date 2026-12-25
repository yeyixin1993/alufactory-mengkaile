import { materializeLightCustomScene, inspectDesignerSurfaceSelections } from '../components/DIYDesigner';
import { getLightCustomPreset } from '../utils/lightCustomPresets';
import { boardCutoutContours } from '../utils/boardCutouts';
const open = getLightCustomPreset('open-rack').defaults;
const r = materializeLightCustomScene({ ...open, sidePanels: { left: true, right: true, back: true }, sidePanelType: 'pegboard' });
const metal = r.items.filter(i => i.kind === 'plate' || i.kind === 'pegboard');
metal.forEach(i => {
  const contours = i.boardCutouts ? boardCutoutContours(i.width||0, i.height||0, i.boardCutouts) : null;
  console.log(i.kind, 'w', i.width, 'h', i.height, 'cuts', (i.boardCutouts as any[])?.length, 'contours', contours ? contours.cutouts?.length : 'NULL');
});
