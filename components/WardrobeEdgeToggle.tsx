import React from 'react';
import type { Language } from '../types';
import type { WardrobeEdgeOption } from '../utils/parametricFurniture';

const copy = {
  cn: ['20 mm 精装边框', '正面露出 20 mm 无槽窄边，勾勒柜体轮廓。'],
  en: ['20 mm slim trim', 'A smooth, groove-free 20 mm edge outlines the cabinet front.'],
  jp: ['20 mm スリムフレーム', '溝のない幅20 mmの細い縁が、正面の輪郭を引き立てます。'],
};

export default function WardrobeEdgeToggle({ language, value, onChange, testId }: {
  language: Language;
  value?: WardrobeEdgeOption;
  onChange: (value: WardrobeEdgeOption) => void;
  testId: string;
}) {
  const [title, hint] = copy[language];
  return (
    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#D8DDD5] bg-white px-3 py-2.5">
      <input type="checkbox" data-testid={testId} checked={value === 'sealed'}
        onChange={event => onChange(event.target.checked ? 'sealed' : 'open')}
        className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600" />
      <span>
        <span className="block text-xs font-black text-[#14211D]">{title}</span>
        <span className="mt-0.5 block text-[11px] font-medium leading-relaxed text-[#52605A]">{hint}</span>
      </span>
    </label>
  );
}
