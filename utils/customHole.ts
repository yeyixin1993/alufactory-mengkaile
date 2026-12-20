import type { DrillHole, Language } from '../types';

type Hole = Omit<DrillHole, 'id'>;

export const hasHoleDimensions = (hole: Hole) => hole.type === 'custom'
  || hole.diameterMm !== undefined || hole.offsetMm !== undefined || hole.depthMm !== undefined
  || hole.headType !== undefined || hole.headDiameterMm !== undefined || hole.headDepthMm !== undefined;

// Length and all other parameters are millimetres. Both depths originate at
// the same exterior face. A blank bore depth denotes a through cut.
export function customHoleError(hole: Hole, length: number, widthAcrossFace: number, thickness: number): string | null {
  const { diameterMm, offsetMm = 0, depthMm, headDiameterMm, headDepthMm, headType } = hole;
  const positive = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
  if (!positive(length) || !positive(widthAcrossFace) || !positive(thickness)) return '请检查型材长度和截面尺寸。';
  if ((hole.type === 'custom' || diameterMm !== undefined) && !positive(diameterMm)) return '孔径必须大于 0 mm。';
  if (!Number.isFinite(offsetMm)) return '偏心距必须为有限数值。';
  if (depthMm !== undefined && (!positive(depthMm) || depthMm >= thickness)) return '盲孔深度须大于 0 且小于型材厚度，贯穿时请留空。';
  if (hole.type === 'through' && depthMm !== undefined) return '通孔无需孔深，请清空孔深或改为自定义孔。';
  if (headType !== undefined || headDiameterMm !== undefined || headDepthMm !== undefined) {
    if (headType !== 'flat' && headType !== 'cone') return '请选择平底或锥形沉头。';
    if (!positive(diameterMm) || !positive(headDiameterMm) || headDiameterMm <= diameterMm) return '请填写孔径，沉头直径须大于孔径。';
    if (!positive(headDepthMm) || headDepthMm >= (depthMm ?? thickness)) return '沉头深度须大于 0 且小于孔深。';
  }
  const radius = (headDiameterMm ?? diameterMm ?? 0) / 2;
  if (!Number.isFinite(hole.positionMm) || hole.positionMm < radius || length - hole.positionMm < radius) return '孔位或沉头超出型材端面。';
  if (Math.abs(offsetMm) + radius > widthAcrossFace / 2) return '孔位或沉头超出加工面宽度。';
  return null;
}

export function holeFaceDimensions(variantId: string, side: Hole['side']) {
  const match = variantId.match(/^(\d{2})(\d{2,3})/);
  const width = match ? Number(match[1]) : 20;
  const height = match ? Number(match[2]) : 20;
  const top = side === 'A' || side === 'C';
  return { span: top ? width : height, thickness: top ? height : width, axis: top ? 'Z' : 'Y' };
}

export function describeCustomHole(hole: Pick<Hole, 'type' | 'side' | 'diameterMm' | 'depthMm' | 'offsetMm' | 'headDiameterMm' | 'headDepthMm' | 'headType'>, language: Language): string {
  const tr = (cn: string, en: string, jp: string) => ({ cn, en, jp }[language]);
  const { diameterMm, depthMm, offsetMm, headDiameterMm, headDepthMm, headType } = hole;
  const details: string[] = [];
  if (hole.type === 'custom') details.push(tr('自定义孔', 'Custom hole', 'カスタム穴'));
  if (diameterMm != null) details.push(`Ø${diameterMm} mm`);
  if (depthMm != null) details.push(`${tr('孔深', 'Depth', '深さ')} ${depthMm} mm`);
  else if (hole.type === 'custom') details.push(tr('贯穿', 'Through', '貫通'));
  if (offsetMm != null) {
    const axis = hole.side === 'A' || hole.side === 'C' ? 'Z' : 'Y';
    details.push(`${tr('偏心距', 'Offset', '偏心量')} ${axis} ${offsetMm > 0 ? '+' : ''}${offsetMm} mm`);
  }
  if (headType) {
    const shape = headType === 'flat' ? tr('平底沉孔', 'Counterbore', '平底座ぐり') : tr('锥形沉头', 'Countersink', '皿穴');
    details.push(`${shape} Ø${headDiameterMm} mm ${tr('深', 'depth', '深さ')} ${headDepthMm} mm`);
  }
  return details.join(' · ');
}
