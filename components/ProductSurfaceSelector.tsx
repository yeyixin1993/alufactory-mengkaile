import React, { useEffect } from 'react';
import type { Language } from '../types';
import { useColorProcessCatalog } from './ProfileSurfaceSelector';
import { allowedProcessCutEnds, finishForCutEnd, SURFACE_PROCESSES, anodizedFinishesFor, type AnodizedFinish } from '../data/profileColorProcesses';
import { getAnodizedFinishPhotoSrc, getProfileColorPhotoSrc } from '../constants';
import { availableProductSurfaceColors, getMetalSheetLimits, getProductSurfaceMaxDimension, isUnpaintedProductColor, productSurfaceProcesses, productSurfaceProcessName, selectProductSurface, type ProductSurfaceKind, type ProductSurfaceSelection } from '../data/productSurfaceProcesses';

export default function ProductSurfaceSelector({ kind, language, value, onChange, disabled = false, allowUnpainted = true, initializeLegacy = true, preferWaterBased = false, title }: {
  kind: ProductSurfaceKind; language: Language; value: ProductSurfaceSelection; onChange: (value: ProductSurfaceSelection) => void;
  disabled?: boolean; allowUnpainted?: boolean; initializeLegacy?: boolean; preferWaterBased?: boolean; title?: string;
}) {
  const { catalog, error } = useColorProcessCatalog();
  const label = (cn: string, en: string, jp: string) => language === 'cn' ? cn : language === 'en' ? en : jp;
  const colors = availableProductSurfaceColors(kind, catalog).filter(color => allowUnpainted || !isUnpaintedProductColor(kind, color.id));
  const natural = isUnpaintedProductColor(kind, value.colorId);
  const color = colors.find(c => c.id === value.colorId) || (natural && allowUnpainted ? colors.find(c => isUnpaintedProductColor(kind, c.id)) : undefined);
  const processes = productSurfaceProcesses(kind).filter(process => color?.allowedProcesses.includes(process)).sort((a, b) => preferWaterBased ? ['water_based', 'anodized', 'textured'].indexOf(a) - ['water_based', 'anodized', 'textured'].indexOf(b) : 0);
  const sheet = getMetalSheetLimits(kind, value, catalog);
  const limit = sheet ? undefined : getProductSurfaceMaxDimension(kind, value, catalog);
  const ends = kind === 'aluminum_frame' && value.surfaceProcess ? allowedProcessCutEnds(value.surfaceProcess, value.colorId, false, catalog) : [];
  const finishes = value.surfaceProcess === 'anodized' ? anodizedFinishesFor(value.colorId, catalog) : [];
  const currentFinish: AnodizedFinish = value.anodizedFinish || (finishes.includes('matte') ? 'matte' : finishes[0]);
  const finishPhoto = (finish: AnodizedFinish) => getAnodizedFinishPhotoSrc(value.colorId, finish) || getProfileColorPhotoSrc(value.colorId);
  const pick = (id: string, process = preferWaterBased ? 'water_based' : value.surfaceProcess) => {
    const selected = selectProductSurface(kind, id, process, value, catalog);
    if (selected) onChange(selected);
  };
  useEffect(() => {
    if (disabled || !initializeLegacy || !catalog.enabled || value.surfaceProcess || kind === 'veneered_frame') return;
    const selected = selectProductSurface(kind, value.colorId, preferWaterBased ? 'water_based' : undefined, value, catalog);
    if (selected && (selected.surfaceProcess || selected.colorNames?.cn !== value.colorNames?.cn)) onChange(selected);
  }, [kind, disabled, initializeLegacy, catalog, value.colorId, value.surfaceProcess]);
  if (kind === 'veneered_frame') return <p className="text-sm text-slate-500">{label('包木皮不提供上色工艺，木皮颜色将单独提供。', 'Veneered frames have no coating option; veneer choices will be provided separately.', '木皮仕上げには着色処理を設けません。木皮の色は別途ご案内します。')}</p>;
  return <fieldset data-testid="product-surface-selector" data-surface-kind={kind} disabled={disabled} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
    <legend className="px-1 font-bold text-slate-900">{title || label('颜色与上色工艺', 'Color and surface process', '色・表面処理')}</legend>
    <label className="block font-bold">{label('颜色', 'Color', '色')}<select aria-label="商品颜色" value={color?.id || value.colorId} disabled={!catalog.enabled} onChange={e => pick(e.target.value)} className="mt-1 block w-full rounded-lg border bg-white p-2 font-normal">
      {!color && <option value={value.colorId}>{value.colorNames?.[language] || value.colorNames?.cn || value.colorId || label('请选择颜色', 'Choose a color', '色を選択')}</option>}
      {colors.map(c => <option key={c.id} value={c.id}>{c.name[language] || c.name.cn}</option>)}
    </select></label>
    {natural && <p className="text-xs text-slate-600">{label('保留本色，不增加上色工艺。', 'Natural finish, with no added coloring process.', '素地のままで、追加の着色は行いません。')}</p>}
    {!natural && color && <div><p className="mb-2 font-bold">{label('上色工艺', 'Surface process', '表面処理')}</p><div className={`grid grid-cols-1 gap-2 ${processes.length === 3 ? 'sm:grid-cols-3' : processes.length === 2 ? 'sm:grid-cols-2' : ''}`}>
      {processes.map(process => <button key={process} type="button" aria-pressed={value.surfaceProcess === process} onClick={() => pick(value.colorId, process)} className={`rounded-xl border-2 px-3 py-3 text-left font-bold ${value.surfaceProcess === process ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-slate-200 bg-white text-slate-700'}`}>{productSurfaceProcessName(kind, process, language, catalog)}</button>)}
    </div></div>}
    {!natural && value.surfaceProcess === 'anodized' && finishes.length > 1 && <div><p className="mb-2 font-bold">{label('表面效果', 'Surface finish', '表面仕上げ')}</p><div className="grid grid-cols-2 gap-2">
      {finishes.map(finish => <button key={finish} type="button" aria-pressed={currentFinish === finish} onClick={() => onChange({ ...value, anodizedFinish: finish })} className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-left font-bold ${currentFinish === finish ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-slate-200 bg-white text-slate-700'}`}>
        {finishPhoto(finish) && <img src={finishPhoto(finish)} alt={finish} className="h-9 w-9 shrink-0 rounded-md border border-slate-200 object-cover" />}
        <span>{finish === 'matte' ? label('哑光', 'Matte', 'マット') : label('亮光', 'Gloss', '光沢')}</span>
      </button>)}
    </div></div>}
    {kind === 'aluminum_frame' && value.surfaceProcess && <label className="block font-bold">{label('截面', 'Cut ends', '断面')}<select aria-label="商品截面" value={value.surfaceCutEnd || ''} onChange={e => onChange({ ...value, surfaceCutEnd: e.target.value as 'natural' | 'colored', finish: finishForCutEnd(value.colorId, e.target.value as 'natural' | 'colored') })} className="mt-1 block w-full rounded-lg border bg-white p-2 font-normal">
      {!ends.includes(value.surfaceCutEnd!) && <option value={value.surfaceCutEnd || ''}>{label('请选择可用截面', 'Choose cut ends', '断面を選択')}</option>}
      {ends.map(end => <option key={end} value={end}>{end === 'natural' ? label('截面本色', 'Natural ends', '素地断面') : label('截面彩色', 'Colored ends', '同色断面')}</option>)}
    </select></label>}
    {sheet && value.surfaceProcess && <p className="text-xs text-slate-600">
      {label('此颜色与工艺的单板上限', 'Maximum sheet size for this finish', 'この色・処理の最大板サイズ')} {sheet.short} × {sheet.long} mm
      {sheet.short !== sheet.long && label('（可横竖放置）', ' (either orientation)', '（回転可）')}
    </p>}
    {!natural && !sheet && value.surfaceProcess && limit !== undefined && <p className="text-xs text-slate-600">{label('此颜色与工艺：任意一边最长', 'Maximum for either dimension:', 'この色と処理の各辺の最大長：')} {limit} mm</p>}
    {catalog.enabled && !!value.colorId && (!color || (!natural && (!processes.length || (value.surfaceProcess && !processes.includes(value.surfaceProcess))))) && <p role="alert" className="text-xs text-red-700">{label('当前颜色与工艺不适用于此类商品，请重新选择。', 'This color/process is unavailable for this product. Please choose again.', 'この商品では選択できない色・処理です。再選択してください。')}</p>}
    {error && <p role="status" className="text-xs text-amber-800">{error}</p>}
  </fieldset>;
}
