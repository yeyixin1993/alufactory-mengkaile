import type { Language } from '../types';

// Customer-supplied 配件学名对照表.html; naming only, never SKU/geometry mapping.
const names: Record<string, Record<Language, string>> = {
  '1': { cn: '外置角码', en: 'External corner bracket', jp: '外付けコーナーブラケット' },
  '2': { cn: '挤压角码', en: 'Extruded corner bracket', jp: '押出コーナーブラケット' },
  '3': { cn: '角铝', en: 'Aluminum angle', jp: 'アルミアングル' },
  '5': { cn: '内置角槽连接件', en: 'Internal corner slot connector', jp: '内蔵コーナー溝コネクター' },
  '7L': { cn: 'L型连接片', en: 'L-shaped joining plate', jp: 'L型接続プレート' },
  '7T': { cn: 'T型连接片', en: 'T-shaped joining plate', jp: 'T型接続プレート' },
  '9': { cn: '三通连接件', en: 'Three-way connector', jp: '三方向コネクター' },
};
export function accessoryProperName(defId: string, language: Language): string {
  if (defId.endsWith('_tnut')) {
    // The quote sheet used to print a bare 船型螺母 with no size, which is ambiguous as soon as
    // a cart mixes 1515 / 2020 / 3030 nuts. The SKU key already carries both parts.
    const [, series, thread] = defId.split('_');
    const model = series && thread ? `${series}${thread.toUpperCase()}` : '';
    return {
      cn: model ? `欧标${model}船型螺母` : '船型螺母',
      en: model ? `Euro ${model} T-slot nut` : 'T-slot nut',
      jp: model ? `欧州規格${model} Tスロットナット` : 'Tスロットナット',
    }[language];
  }
  return names[defId]?.[language] || '';
}
