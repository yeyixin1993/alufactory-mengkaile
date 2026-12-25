import { materializeLightCustomScene, inspectDesignerSurfaceSelections } from '../components/DIYDesigner';
import { getLightCustomPreset } from '../utils/lightCustomPresets';
const open = getLightCustomPreset('open-rack').defaults;
const r = materializeLightCustomScene({ ...open, sidePanels: { left: true, right: true, back: true }, sidePanelType: 'pegboard' });
console.log('valid:', r.check.valid);
const metal = r.items.filter(i => i.kind === 'plate' || i.kind === 'pegboard');
console.log('metal panels:', metal.map(i => ({ kind: i.kind, w: i.width, h: i.height, side: i.attachmentKey?.split(':')[2] || i.attachmentKey })));
console.log('surface issues:', inspectDesignerSurfaceSelections(r.items).map(i => i.name));
