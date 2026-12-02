import React, { useEffect, useState, useSyncExternalStore } from 'react';
import type { Language } from '../types';
import { availableSurfaceColors, selectProfileSurface, allowedProcessCutEnds, cutEndForFinish, finishForCutEnd, anodizedFinishesFor, getColorProcessCatalog, getSurfaceMaxLength, setColorProcessCatalog, subscribeColorProcessCatalog, SURFACE_PROCESSES, type SurfaceProcess, type SurfaceSelection, type AnodizedFinish } from '../data/profileColorProcesses';
import { getAnodizedFinishPhotoSrc, getProfileColorPhotoSrc } from '../constants';

let loading: Promise<void> | null = null;
let lastLoaded = 0;
export function useColorProcessCatalog(enabled = true) {
  const catalog = useSyncExternalStore(subscribeColorProcessCatalog, getColorProcessCatalog, getColorProcessCatalog);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const refresh = () => {
      if (!loading && Date.now() - lastLoaded > 10000) {
        loading = import('../services/apiService').then(({ ApiService }) => ApiService.getProfileColorProcesses()).then(value => {
          setColorProcessCatalog(value); lastLoaded = Date.now();
        }).finally(() => { loading = null; });
      }
      loading?.then(() => { if (active) setError(''); }).catch(() => { if (active) setError('工艺试验目录暂未启用或加载失败，请在后台启用后重试。'); });
    };
    refresh();
    window.addEventListener('focus', refresh);
    return () => { active = false; window.removeEventListener('focus', refresh); };
  }, [enabled]);
  return { catalog, error };
}

export default function ProfileSurfaceSelector({ language, value, onChange, milled = false, initializeLegacy = true }: {
  language: Language; value: SurfaceSelection; onChange: (selection: SurfaceSelection) => void; milled?: boolean; initializeLegacy?: boolean;
}) {
  const { catalog, error } = useColorProcessCatalog();
  const process = value.surfaceProcess;
  const colors = availableSurfaceColors(catalog);
  const color = colors.find(candidate => candidate.id === value.colorId);
  const definitions = SURFACE_PROCESSES.filter(p => color?.allowedProcesses.includes(p.id) && allowedProcessCutEnds(p.id, value.colorId, milled, catalog).length)
    .map(p => catalog.processes.find(c => c.id === p.id) || p);
  const cutEnds = process ? allowedProcessCutEnds(process, value.colorId, milled, catalog) : [];
  const currentEnd = value.surfaceCutEnd || cutEndForFinish(value.finish);
  const finishes = process === 'anodized' ? anodizedFinishesFor(value.colorId, catalog) : [];
  const currentFinish: AnodizedFinish = value.anodizedFinish || (finishes.includes('matte') ? 'matte' : finishes[0]);
  const finishPhoto = (finish: AnodizedFinish) => getAnodizedFinishPhotoSrc(value.colorId, finish) || getProfileColorPhotoSrc(value.colorId);
  const pick = (colorId: string, nextProcess = process) => {
    const selection = selectProfileSurface(colorId, nextProcess, value, milled, catalog);
    if (selection) onChange(selection);
  };
  useEffect(() => {
    if (!initializeLegacy || !catalog.enabled || process) return;
    const selection = selectProfileSurface(value.colorId, undefined, value, milled, catalog);
    if (selection) onChange(selection);
  }, [catalog, initializeLegacy, process, value.colorId, milled]);
  return <div data-testid="profile-surface-selector" className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3 text-sm">
    <p className="font-bold text-slate-900">{language === 'cn' ? '颜色与上色工艺' : language === 'en' ? 'Color and surface process' : '色・表面処理'}</p>
    <label className="block font-bold">{language === 'cn' ? '颜色' : language === 'en' ? 'Color' : '色'}<select aria-label="工艺颜色" value={value.colorId} onChange={e => pick(e.target.value)} className="mt-1 block w-full rounded-lg border p-2 bg-white font-normal" disabled={!catalog.enabled || !colors.length}>
      {!color && <option value={value.colorId}>{value.colorNames?.[language] || value.colorNames?.cn || value.colorId || (language === 'cn' ? '请选择颜色' : 'Choose a color')}</option>}
      {colors.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.name[language] || candidate.name.cn}</option>)}
    </select></label>
    {!!definitions.length && <fieldset><legend className="mb-2 font-bold">{language === 'cn' ? '上色工艺' : language === 'en' ? 'Surface process' : '表面処理'}</legend><div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
      {definitions.map(p => <button type="button" aria-pressed={process === p.id} key={p.id} onClick={() => pick(value.colorId, p.id)} className={`min-h-16 rounded-xl border-2 px-3 py-3 text-left font-bold whitespace-normal break-words ${process === p.id ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-slate-200 bg-white text-slate-700'}`}><span className="block">{p.name[language]}</span><span className="mt-1 block text-xs font-normal text-slate-500">{p.description[language]}</span></button>)}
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
    {process && <p className="text-xs text-slate-600">{language === 'cn' ? '此颜色与工艺最长：' : 'Maximum length: '}{getSurfaceMaxLength(value, catalog)} mm{milled ? (language === 'cn' ? '；同时遵守A柱加工限制' : '; milling restrictions apply') : ''}</p>}
    {error && <p role="status" className="text-xs text-amber-800">{error}</p>}
    {(!color || !definitions.length || (process && !cutEnds.includes(currentEnd))) && <p role="alert" className="text-xs text-red-700">{language === 'cn' ? '此颜色与工艺组合当前不可用，请选择目录中可用的颜色、工艺和截面。' : 'This combination is unavailable. Choose an available color, process and cut end.'}</p>}
  </div>;
}
