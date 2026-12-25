import { materializeLightCustomScene } from '../components/DIYDesigner';
import { getLightCustomPreset } from '../utils/lightCustomPresets';
import { designerPegError, designerPegSpec } from '../utils/designerPegboard';
import { buildPegboardPlan } from '../utils/pegboardPlan';
const open = getLightCustomPreset('open-rack').defaults;
const r = materializeLightCustomScene({ ...open, sidePanels: { left: true, right: true, back: true }, sidePanelType: 'pegboard' });
const metal = r.items.filter(i => i.kind === 'plate' || i.kind === 'pegboard');
metal.forEach(i => {
  const err = designerPegError(i as any);
  console.log(i.kind, 'w', i.width, 'h', i.height, 'thick', i.thickness, 'pegErr:', err);
});
