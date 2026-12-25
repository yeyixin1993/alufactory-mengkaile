import { materializeLightCustomScene, inspectDesignerSurfaceSelections } from '../components/DIYDesigner';
import { getLightCustomPreset } from '../utils/lightCustomPresets';
const open = getLightCustomPreset('open-rack').defaults;
const r = materializeLightCustomScene({ ...open, sidePanels: { left: true, right: true, back: true }, sidePanelType: 'pegboard' });
const metal = r.items.filter(i => i.kind === 'plate' || i.kind === 'pegboard');
metal.forEach(i => console.log(i.kind, 'w', i.width, 'h', i.height, 'min', Math.min(i.width||0,i.height||0), 'max', Math.max(i.width||0,i.height||0)));
console.log('issues:', inspectDesignerSurfaceSelections(r.items).map(i => i.name));
