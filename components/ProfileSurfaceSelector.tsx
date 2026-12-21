import React, { useEffect, useSyncExternalStore } from 'react';
import type { Language } from '../types';
import { availableSurfaceColors, selectProfileSurface, selectProfileSurfaceForLength, allowedProcessCutEnds, cutEndForFinish, finishForCutEnd, anodizedFinishesFor, getColorProcessCatalog, getSurfaceMaxLength, subscribeColorProcessCatalog, SURFACE_PROCESSES, type SurfaceProcess, type SurfaceSelection, type AnodizedFinish } from '../data/profileColorProcesses';
import { getAnodizedFinishPhotoSrc, getProfileColorPhotoSrc } from '../constants';

// Colors and process rules ship with the application; no API activation required.
export function useColorProcessCatalog(_enabled = true) {
  const catalog = useSyncExternalStore(subscribeColorProcessCatalog, getColorProcessCatalog, getColorProcessCatalog);
  return { catalog, error: '' };
}

export default function ProfileSurfaceSelector({ language, value, onChange, milled = false, initializeLegacy = true, preferWaterBased = false, title }: {
  language: Language;
  value: SurfaceSelection;
  onChange: (selection: SurfaceSelection, meta?: { manualProcess?: boolean }) => void;
  milled?: boolean;
  initializeLegacy?: boolean;
  preferWaterBased?: boolean;
  title?: string;
}) {
  const { catalog, error } = useColorProcessCatalog();
  const process = value.surfaceProcess;
  const colors = availableSurfaceColors(catalog);
  const color = colors.find(candidate => candidate.id === value.colorId);
  const definitions = SURFACE_PROCESSES.filter(p => color?.allowedProcesses.includes(p.id) && allowedProcessCutEnds(p.id, value.colorId, milled, catalog).length)
    .map(p => catalog.processes.find(c => c.id === p.id) || p)
    .sort((a, b) => preferWaterBased ? ['water_based', 'anodized', 'textured'].indexOf(a.id) - ['water_based', 'anodized', 'textured'].indexOf(b.id) : 0);
  const cutEnds = process ? allowedProcessCutEnds(process, value.colorId, milled, catalog) : [];
  const currentEnd = value.surfaceCutEnd || cutEndForFinish(value.finish);
  const finishes = process === 'anodized' ? anodizedFinishesFor(value.colorId, catalog) : [];
  const currentFinish: AnodizedFinish = value.anodizedFinish || (finishes.includes('matte') ? 'matte' : finishes[0]);
  const finishPhoto = (finish: AnodizedFinish) => getAnodizedFinishPhotoSrc(value.colorId, finish) || getProfileColorPhotoSrc(value.colorId);
  const currentLength = typeof value.length === 'number' && Number.isFinite(value.length) && value.length > 0 ? value.length : 0;

  const pickColor = (colorId: string) => {
    const selection = (preferWaterBased && currentLength <= 0)
      ? selectProfileSurface(colorId, 'water_based', value, milled, catalog)
      : selectProfileSurfaceForLength(colorId, currentLength, process, value, milled, catalog);
    if (selection) onChange(selection, { manualProcess: false });
  };

  const pickProcess = (nextProcess: SurfaceProcess) => {
    const selection = selectProfileSurface(value.colorId, nextProcess, value, milled, catalog);
    if (selection) onChange(selection, { manualProcess: true });
  };

  useEffect(() => {
    if (!initializeLegacy || !catalog.enabled || process) return;
    const selection = (preferWaterBased && currentLength <= 0)
      ? selectProfileSurface(value.colorId, 'water_based', value, milled, catalog)
      : selectProfileSurfaceForLength(value.colorId, currentLength, undefined, value, milled, catalog);
    if (selection) onChange(selection, { manualProcess: false });
  }, [catalog, initializeLegacy, process, value.colorId, milled]);

  const currentMax = process ? getSurfaceMaxLength(value, catalog) : 3150;
  const activeDef = definitions.find(d => d.id === process);
  const fittingAlternative = process && currentLength > currentMax
    ? definitions.find(d => d.id !== process && getSurfaceMaxLength({ colorId: value.colorId, surfaceProcess: d.id }, catalog) >= currentLength)
    : undefined;
  const fittingAltMax = fittingAlternative ? getSurfaceMaxLength({ colorId: value.colorId, surfaceProcess: fittingAlternative.id }, catalog) : 0;
  const cappedAnodized = process && process !== 'anodized' && currentLength > 1500 && currentLength <= currentMax
    ? definitions.find(d => d.id === 'anodized' && getSurfaceMaxLength({ colorId: value.colorId, surfaceProcess: 'anodized' }, catalog) < currentLength)
    : undefined;
  const cappedAnodizedMax = cappedAnodized ? getSurfaceMaxLength({ colorId: value.colorId, surfaceProcess: 'anodized' }, catalog) : 1500;

  return <div data-testid="profile-surface-selector" className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3 text-sm">
    <p className="font-bold text-slate-900">{title || (language === 'cn' ? '颜色与上色工艺' : language === 'en' ? 'Color and surface process' : '色・表面処理')}</p>
    <label className="block font-bold">{language === 'cn' ? '颜色' : language === 'en' ? 'Color' : '色'}<select aria-label="工艺颜色" value={value.colorId} onChange={e => pickColor(e.target.value)} className="mt-1 block w-full rounded-lg border p-2 bg-white font-normal" disabled={!catalog.enabled || !colors.length}>
      {!color && <option value={value.colorId}>{value.colorNames?.[language] || value.colorNames?.cn || value.colorId || (language === 'cn' ? '请选择颜色' : 'Choose a color')}</option>}
      {colors.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.name[language] || candidate.name.cn}</option>)}
    </select></label>
    {!!definitions.length && <fieldset><legend className="mb-2 font-bold">{language === 'cn' ? '上色工艺' : language === 'en' ? 'Surface process' : '表面処理'}</legend><div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
      {definitions.map(p => <button type="button" aria-pressed={process === p.id} key={p.id} onClick={() => pickProcess(p.id)} className={`min-h-16 rounded-xl border-2 px-3 py-3 text-left font-bold whitespace-normal break-words ${process === p.id ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-slate-200 bg-white text-slate-700'}`}><span className="block">{p.name[language]}</span><span className="mt-1 block text-xs font-normal text-slate-500">{p.description[language]}</span></button>)}
    </div></fieldset>}
    {process === 'anodized' && finishes.length > 1 && <fieldset><legend className="mb-2 font-bold">{language === 'cn' ? '表面效果' : language === 'en' ? 'Surface finish' : '表面仕上げ'}</legend><div className="grid grid-cols-2 gap-2">
      {finishes.map(finish => <button type="button" key={finish} aria-pressed={currentFinish === finish} onClick={() => onChange({ ...value, anodizedFinish: finish })} className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-left font-bold ${currentFinish === finish ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-slate-200 bg-white text-slate-700'}`}>
        {finishPhoto(finish) && <img src={finishPhoto(finish)} alt={finish} className="h-9 w-9 shrink-0 rounded-md border border-slate-200 object-cover" />}
        <span>{finish === 'matte' ? (language === 'cn' ? '哑光' : language === 'en' ? 'Matte' : 'マット') : (language === 'cn' ? '亮光' : language === 'en' ? 'Gloss' : '光沢')}</span>
      </button>)}
    </div></fieldset>}
    {process && <label className="block font-bold">{language === 'cn' ? '截面' : language === 'en' ? 'Cut ends' : '断面'}<select aria-label="工艺截面" value={currentEnd} onChange={e => onChange({ ...value, surfaceCutEnd: e.target.value as 'natural' | 'colored', finish: finishForCutEnd(value.colorId, e.target.value as 'natural' | 'colored') })} className="mt-1 block w-full rounded-lg border p-2 bg-white font-normal" disabled={!cutEnds.length}>
      {!cutEnds.includes(currentEnd) && <option value={currentEnd}>{language === 'cn' ? '组合待确认' : 'Combination pending'}</option>}
      {cutEnds.map(end => <option key={end} value={end}>{end === 'natural' ? (language === 'cn' ? '截面本色' : 'Natural ends') : (language === 'cn' ? '截面彩色' : 'Colored ends')}</option>)}
    </select></label>}
    {process && <p className="text-xs text-slate-600">{language === 'cn' ? '此颜色与工艺最长：' : 'Maximum length: '}{currentMax} mm{milled ? (language === 'cn' ? '；同时遵守A柱加工限制' : '; milling restrictions apply') : ''}</p>}
    {fittingAlternative && (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        <span>
          {language === 'cn'
            ? `当前长度 ${currentLength} mm 超过「${activeDef?.name.cn || ''}」上限（${currentMax} mm），该颜色可选「${fittingAlternative.name.cn}」（最长 ${fittingAltMax} mm）。`
            : language === 'jp'
              ? `長さ ${currentLength} mm は「${activeDef?.name.jp || ''}」の上限（${currentMax} mm）を超えています。「${fittingAlternative.name.jp}」（最長 ${fittingAltMax} mm）に変更できます。`
              : `Length ${currentLength} mm exceeds ${activeDef?.name.en || 'current process'} (${currentMax} mm). ${fittingAlternative.name.en} supports up to ${fittingAltMax} mm.`}
        </span>
        <button
          type="button"
          onClick={() => pickProcess(fittingAlternative.id)}
          className="shrink-0 rounded-lg bg-blue-600 px-2.5 py-1 font-bold text-white hover:bg-blue-700"
        >
          {language === 'cn' ? `切换为${fittingAlternative.name.cn}` : language === 'jp' ? `${fittingAlternative.name.jp}に切替` : `Switch to ${fittingAlternative.name.en}`}
        </button>
      </div>
    )}
    {!fittingAlternative && cappedAnodized && activeDef && (
      <p className="rounded-xl border border-blue-100 bg-blue-50/80 px-3 py-2 text-xs text-blue-900">
        {language === 'cn'
          ? `提示：当前长度 ${currentLength} mm 超过${cappedAnodized.name.cn}上限（${cappedAnodizedMax} mm），已为您选用支持 ${currentMax} mm 的「${activeDef.name.cn}」；如需阳极氧化请将长度调至 ≤${cappedAnodizedMax} mm。`
          : language === 'jp'
            ? `現在の長さ ${currentLength} mm は${cappedAnodized.name.jp}の上限（${cappedAnodizedMax} mm）を超えるため、${currentMax} mm 対応の「${activeDef.name.jp}」を選択しています（アルマイト希望の場合は ≤${cappedAnodizedMax} mm に調整してください）。`
            : `Note: Length ${currentLength} mm exceeds ${cappedAnodized.name.en} (${cappedAnodizedMax} mm); using ${activeDef.name.en} (up to ${currentMax} mm). Reduce length to ≤${cappedAnodizedMax} mm for anodizing.`}
      </p>
    )}
    {error && <p role="status" className="text-xs text-amber-800">{error}</p>}
    {(initializeLegacy || !!value.colorId) && (!color || !definitions.length || (process && !cutEnds.includes(currentEnd))) && <p role="alert" className="text-xs text-red-700">{language === 'cn' ? '此颜色与工艺组合当前不可用，请选择目录中可用的颜色、工艺和截面。' : 'This combination is unavailable. Choose an available color, process and cut end.'}</p>}
  </div>;
}
