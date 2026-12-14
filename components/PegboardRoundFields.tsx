import React from 'react';
import { DraftNumberInput } from './DraftNumberInput';
import type { Language } from '../types';
import { PEG_ROUND_METAL } from '../utils/pegboardPlan';

export default function PegboardRoundFields({ language, marine, diameter, pitch, onDiameter, onPitch }: {
  language: Language; marine: boolean; diameter: number; pitch: number;
  onDiameter: (value: number) => void; onPitch: (value: number) => void;
}) {
  const names = {
    cn: ['直径 Ø', '横竖中心距'], en: ['Diameter Ø', 'X/Y pitch'], jp: ['直径 Ø', '縦横ピッチ'],
  }[language];
  return <div key={marine ? "wood" : "metal"} className="space-y-2">
    <div className="grid grid-cols-2 gap-3">
      {([ [diameter, onDiameter], [pitch, onPitch] ] as const).map(([value, update], i) =>
        <label key={i} className="min-w-0 text-xs font-semibold text-slate-600">{names[i]}
          <span className="relative mt-1.5 block">
            <DraftNumberInput aria-label={names[i]} min={0.1} step={0.1} value={value || ''} publishInvalid
              onChange={e => update(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-3 pr-9 text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100" />
            <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center font-normal text-slate-500">mm</span>
          </span>
        </label>)}
    </div>
    {!marine && <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
      <span className="text-slate-500">{{cn: '常用孔距', en: 'Pitch presets', jp: '標準ピッチ'}[language]}</span>
      {PEG_ROUND_METAL.pitches.map(n => <button type="button" key={n} aria-pressed={pitch === n}
        onClick={() => onPitch(n)} className={`rounded-md border px-2.5 py-1.5 font-semibold ${pitch === n ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600'}`}>{n} mm</button>)}
    </div>}
  </div>;
}
