import { materializeLightCustomScene } from '../components/DIYDesigner';
import { getLightCustomPreset } from '../utils/lightCustomPresets';
const open = getLightCustomPreset('open-rack').defaults;
for (const t of ['aluminum', 'pegboard', 'marine'] as const) {
  const r = materializeLightCustomScene({ ...open, sidePanels: { back: true }, sidePanelType: t });
  const metal = r.items.filter(i => i.kind === 'plate' || i.kind === 'pegboard');
  const screws = r.items.filter(i => i.kind === 'screw' && (i as any).remark?.includes('四角'));
  console.log(t, 'valid:', r.check.valid, 'panels:', metal.map(i => `${i.kind} ${i.width}x${i.height} hole=${(i as any).cornerMountHoleDiaMm}`), 'corner screws:', screws.length);
}
