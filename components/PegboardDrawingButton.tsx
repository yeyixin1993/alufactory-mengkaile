import React from 'react';
import { DraftingCompass, ArrowUpRight } from 'lucide-react';
import { NumericActionButton } from './DraftNumberInput';
import type { PegMaterial, PegSpec } from '../utils/pegboardPlan';
import type { Language } from '../types';

export default function PegboardDrawingButton({ material, width, height, thickness, language, productHoles, disabled }: {
  material: PegMaterial; width?: number; height?: number; thickness?: number; language: Language;
  productHoles?: Pick<PegSpec, 'pattern' | 'diameter' | 'pitch'>;
  disabled?: boolean;
}) {
  return <NumericActionButton type="button" disabled={disabled} className="flex w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-3 text-xs font-bold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
    onClick={() => {
      const params = new URLSearchParams({ material });
      if (width) params.set('width', String(width));
      if (height) params.set('height', String(height));
      if (thickness) params.set('thickness', String(thickness));
      if (productHoles) {
        params.set('from', 'p1');
        params.set('pattern', productHoles.pattern);
        if (productHoles.pattern === 'round') {
          params.set('diameter', String(productHoles.diameter));
          params.set('pitch', String(productHoles.pitch));
        }
        if (material === 'marine') params.set('mount', 'panel');
      }
      window.open(`#/pegboard-cad?${params}`, '_blank', 'noopener');
    }}>
    <DraftingCompass size={16} />
    {language === 'cn' ? '洞洞板出图' : language === 'jp' ? 'ペグボード図面' : 'Pegboard drawings'} · DWG / PDF
    <ArrowUpRight size={15} />
  </NumericActionButton>;
}
