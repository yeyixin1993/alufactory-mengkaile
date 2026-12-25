import { materializeLightCustomScene } from '../components/DIYDesigner';
import { getLightCustomPreset } from '../utils/lightCustomPresets';
const open = getLightCustomPreset('open-rack').defaults;
const r = materializeLightCustomScene({ ...open, sidePanels: { left: true, right: true, back: true }, sidePanelType: 'pegboard' });
const metal = r.items.filter(i => i.kind === 'plate' || i.kind === 'pegboard');
metal.forEach(i => {
  const min = Math.min(i.width||0, i.height||0), max = Math.max(i.width||0, i.height||0);
  console.log(i.kind, 'w', i.width, 'h', i.height, 'min', min, 'max', max, 'FLAG', min > 1500 || max > 3000);
});
