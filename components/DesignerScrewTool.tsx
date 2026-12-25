import React, { useState } from 'react';
import { ChevronDown, Plus, Wrench } from 'lucide-react';
import { ACCESSORY_CODE_IMAGE_MAP, ACCESSORY_SERIES_ORDER } from '../data/accessoryCatalog';
import type { Language } from '../types';
import { MANUAL_NUTS, MANUAL_SCREWS, findManualNut, findManualScrew, manualNutForSeries, manualNutLabel, manualScrewLabel, type ManualNut, type ManualScrew } from '../utils/designerManualScrews';
import { resolveDesignerScrewPrice } from '../utils/designerScrewPricing';
import { DraftNumberInput, NumericActionButton } from './DraftNumberInput';

const labels = {
  cn: { add: '加螺丝螺母', model: '螺丝型号', nut: '螺母型号', nutNone: '不加螺母', quantity: '数量', kit: '含弹性紧固件', included: '已含在展示架一口价内', hint: '单独加购，按所选数量配发。添加后可在右侧改色。' },
  jp: { add: 'ねじ・ナット追加', model: 'ねじの規格', nut: 'ナット規格', nutNone: 'ナットなし', quantity: '数量', kit: '弾性締結具付き', included: '展示棚の一律価格に含まれます', hint: '指定した数量を追加します。追加後に色を変更できます。' },
  en: { add: 'Add screws & nuts', model: 'Screw model', nut: 'Nut model', nutNone: 'No nut', quantity: 'Quantity', kit: 'Elastic fastener included', included: 'Included in fixed rack price', hint: 'Extra screws and nuts ship in the quantity selected. Change the color after adding.' },
};

const groups = ACCESSORY_SERIES_ORDER.map(series => ({
  series, models: MANUAL_SCREWS.filter(model => model.profileSize === series),
})).filter(group => group.models.length);

export function ScrewModelSelect({ language, model, onChange }: {
  language: Language; model: ManualScrew; onChange: (model: ManualScrew) => void;
}) {
  return <label className="block">
    <span className="diy-field-label">{labels[language].model}</span>
    <select className="diy-select bg-white" value={model.id}
      onChange={event => { const next = findManualScrew(event.target.value); if (next) onChange(next); }}>
      {groups.map(({ series, models }) => <optgroup key={series} label={series}>
        {models.map(option => <option key={option.id} value={option.id}>{manualScrewLabel(option, language)}</option>)}
      </optgroup>)}
    </select>
  </label>;
}

const nutGroups = ACCESSORY_SERIES_ORDER.map(series => ({
  series, nuts: MANUAL_NUTS.filter(nut => nut.profileSize === series),
})).filter(group => group.nuts.length);

export function NutModelSelect({ language, nut, onChange }: {
  language: Language; nut?: ManualNut; onChange: (nut: ManualNut | undefined) => void;
}) {
  const t = labels[language];
  return <label className="block">
    <span className="diy-field-label">{t.nut}</span>
    <select className="diy-select bg-white" value={nut?.id ?? ''}
      onChange={event => onChange(event.target.value ? findManualNut(event.target.value) : undefined)}>
      <option value="">{t.nutNone}</option>
      {nutGroups.map(({ series, nuts }) => <optgroup key={series} label={series}>
        {nuts.map(option => <option key={option.id} value={option.id}>{manualNutLabel(option, language)}</option>)}
      </optgroup>)}
    </select>
  </label>;
}

export default function DesignerScrewTool({ language, preferredSeries, membershipLevel, currency, fixedPriceIncluded = false, onAdd }: {
  language: Language; preferredSeries: string; membershipLevel?: unknown; currency: string;
  fixedPriceIncluded?: boolean;
  onAdd: (model: ManualScrew, quantity: number, nut?: ManualNut) => void;
}) {
  const t = labels[language];
  const [choice, setChoice] = useState<ManualScrew>();
  const [nutChoice, setNutChoice] = useState<ManualNut>();
  const [quantity, setQuantity] = useState(1);
  const model = choice ?? MANUAL_SCREWS.find(option => option.profileSize === preferredSeries) ?? MANUAL_SCREWS[0];
  const nut = nutChoice ?? manualNutForSeries(model.profileSize);
  if (!model) return null;
  const { unitPrice } = resolveDesignerScrewPrice({ ...model, quantity, membershipLevel });
  return <details className="group mb-3 rounded-2xl border border-blue-200 bg-blue-50/60 p-3" data-testid="diy-screw-tool" data-numeric-scope>
    <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-black text-blue-800">
      <Wrench className="h-4 w-4" />{t.add}
      <ChevronDown className="ml-auto h-4 w-4 group-open:rotate-180" />
    </summary>
    <div className="mt-3 space-y-2.5">
      <ScrewModelSelect language={language} model={model} onChange={setChoice} />
      <NutModelSelect language={language} nut={nut} onChange={setNutChoice} />
      <div className="flex items-center gap-2">
        <img src={ACCESSORY_CODE_IMAGE_MAP[model.imageKey]} className="h-12 w-12 rounded-lg bg-white object-contain" alt="" />
        <div className="text-[11px] font-bold text-slate-700">
          {model.profileSize} · {model.threadSize}×{model.lengthMm} mm
          {nut && <div>{nut.profileSize} · {manualNutLabel(nut, language)}</div>}
          {model.includesElasticFastener && <div>{t.kit}</div>}
          {fixedPriceIncluded
            ? <div className="text-emerald-700">{t.included}</div>
            : <div className="text-blue-700">{currency}{unitPrice.toFixed(2)} × {quantity}</div>}
        </div>
      </div>
      <label className="flex items-center justify-between gap-2 text-xs font-bold text-slate-700">
        {t.quantity}
        <DraftNumberInput data-testid="diy-screw-quantity" min={1} max={999} step={1} value={quantity}
          className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-2 text-right"
          onChange={event => setQuantity(Math.max(1, Math.min(999, Math.round(Number(event.target.value) || 1))))} />
      </label>
      <NumericActionButton type="button" data-testid="diy-add-screw" onClick={() => onAdd(model, quantity, nut)}
        className="flex w-full items-center justify-center gap-1 rounded-xl bg-blue-600 px-2 py-2.5 text-xs font-black text-white hover:bg-blue-700">
        <Plus className="h-4 w-4" />{fixedPriceIncluded ? t.add : `${t.add} · ${currency}${(unitPrice * quantity).toFixed(2)}`}
      </NumericActionButton>
      <p className="text-[10px] font-bold leading-relaxed text-slate-500">{t.hint}</p>
    </div>
  </details>;
}
