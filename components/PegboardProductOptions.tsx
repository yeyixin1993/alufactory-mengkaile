import React from 'react';
import type { Language } from '../types';
import {
  PEG_IKEA, PEG_SQUARE, type PegboardPlan, type PegMaterial, type PegPattern, type PegSpec,
} from '../utils/pegboardPlan';
import PegboardDiagram from './PegboardDiagram';
import PegboardRoundFields from './PegboardRoundFields';

type Holes = Pick<PegSpec, 'pattern' | 'pitch' | 'diameter'>;

const holeNames = {
  ikea: { cn: '宜家孔', en: 'IKEA slots', jp: 'IKEA穴' },
  round: { cn: '圆孔', en: 'Round', jp: '丸穴' },
  square: { cn: '方孔', en: 'Square', jp: '角穴' },
};

export function pegPatternLabel(holes: Holes, language: Language) {
  const { pattern, pitch, diameter } = holes;
  const size = pattern === 'round' ? `Ø${diameter}`
    : pattern === 'square' ? `${PEG_SQUARE.width}×${PEG_SQUARE.width} R${PEG_SQUARE.radius}`
      : `${PEG_IKEA.width}×${PEG_IKEA.height}`;
  const spacing = { cn: '中心距', en: 'Pitch', jp: 'ピッチ' }[language];
  const stagger = { cn: '错排', en: 'Stagger', jp: '千鳥' }[language];
  return `${holeNames[pattern][language]} ${size} · ${spacing} ${pitch} mm`
    + (pattern === 'ikea' ? ` · ${stagger} ${pitch / 2}×${pitch / 2}` : '');
}

interface ProductOptionsProps {
  language: Language;
  material: PegMaterial;
  holes: Holes;
  plan?: PegboardPlan;
  onMaterial: (value: PegMaterial) => void;
  onPattern: (value: PegPattern) => void;
  onRoundPitch: (value: number) => void;
  onDiameter: (value: number) => void;
}

const choice = (active: boolean) => `flex min-w-0 items-center justify-center rounded-xl border px-1 py-3 text-sm font-bold transition-colors ${active
  ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'}`;

export default function PegboardProductOptions({ language, material, holes, plan, onMaterial, onPattern, onRoundPitch, onDiameter }: ProductOptionsProps) {
  const t = (cn: string, en: string, jp: string) => language === 'cn' ? cn : language === 'jp' ? jp : en;
  const materials = [
    ['aluminum', t('铝板', 'Aluminum', 'アルミ板')],
    ['iron', t('镀锌板', 'Galvanized', '亜鉛めっき板')],
    ['marine', t('海洋板', 'Marine ply', '耐水合板')],
  ] as const;
  return <div className="grid min-w-0 items-center gap-5 md:grid-cols-2">
    <div className="min-w-0 space-y-5">
      <fieldset>
        <legend className="mb-2 text-sm font-bold text-slate-700">{t('材质', 'Material', '材質')}</legend>
        <div className="grid grid-cols-3 gap-2">
          {materials.map(([key, label]) => <button key={key} type="button" aria-pressed={material === key}
            onClick={() => material !== key && onMaterial(key)} className={choice(material === key)}>{label}</button>)}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-bold text-slate-700">{t('孔型', 'Hole pattern', '穴の形状')}</legend>
        <div className="grid grid-cols-3 gap-2">
          {(['ikea', 'round', 'square'] as const).map(key => <button key={key} type="button"
            aria-pressed={holes.pattern === key} onClick={() => onPattern(key)}
            className={choice(holes.pattern === key) + ' flex-col gap-2'}>
            <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
              {key === 'ikea' ? <rect x="8.5" y="1.5" width="7" height="21" rx="3.5" />
                : key === 'round' ? <circle cx="12" cy="12" r="9"/> : <rect x="3" y="3" width="18" height="18" rx="1.8" />}
            </svg>
            {holeNames[key][language]}
          </button>)}
        </div>
      </fieldset>
      {holes.pattern === 'round' ? <>
        <PegboardRoundFields language={language} marine={material === 'marine'} pitch={holes.pitch} diameter={holes.diameter}
          onDiameter={onDiameter} onPitch={onRoundPitch} />
        {material !== 'marine' && <p className="text-xs text-amber-800">{t('请按挂件核对孔径和中心距。', 'Check diameter and pitch against your fittings.', '直径とピッチをご確認ください。')}</p>}
      </> : <p className="text-sm font-semibold leading-6 text-slate-600">{pegPatternLabel(holes, language)}</p>}
    </div>
    <figure className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-3" data-testid="pegboard-preview">
      <figcaption className="flex items-center justify-between gap-1 text-xs font-bold text-slate-600">
        <span>{t('预览图', 'Preview', 'プレビュー')} · mm</span>
        {plan && <span>{holeNames[holes.pattern][language]} × {plan.holes.length}</span>}
      </figcaption>
      {plan ? <PegboardDiagram plan={plan} view="front" language={language} />
        : <p className="flex aspect-[720/478] items-center justify-center text-sm text-slate-500">
          {t('请检查板面尺寸', 'Check the board size', '寸法をご確認ください')}</p>}
      {material === 'marine' && <p className="text-center text-xs text-slate-500">
        {t('孔外缘距四边至少 20 mm', 'Minimum edge clearance 20 mm', '四辺から 20 mm 以上')}
      </p>}
    </figure>
  </div>;
}
