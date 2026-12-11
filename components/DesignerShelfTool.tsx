import React, { useMemo, useState } from 'react';
import { Layers, Plus } from 'lucide-react';
import type { Language } from '../types';
import { buildShelfAssembly, detectShelfFrames, getShelfPlan, type ShelfMode, type ShelfSceneItem } from '../utils/designerShelves';

const TEXT = {
  cn: { title: '自动加层板', full: '全盖型材', inset: '内嵌型材', frame: '安装框架', empty: '需要完整的水平矩形框架（2020 / 3030）。选中框架的全部边框型材，可仅处理该框架。', occupied: '该框架已有层板', thickness: '海洋板厚度', size: '板材尺寸', hardware: '配套安装件', no3: '3号角码', support: '层板托', add: '添加层板及配件', locate: '查看框架', hint: '全盖覆盖框架外沿；内嵌四周各留约1mm，板顶与框顶齐平。板和配件一起加入，可一步撤销。', none: '没有可添加的框架', invalid: '当前框架或板厚不适用，请调整选择。', height: '框顶高度', heightAt: '高度 {height} mm 处' },
  en: { title: 'Automatic shelf', full: 'Full overlay', inset: 'Inset', frame: 'Mounting frame', empty: 'A complete horizontal rectangular 2020 / 3030 frame is required. Select all profiles forming the frame perimeter to limit the operation to that frame.', occupied: 'This frame already has a shelf', thickness: 'Marine board thickness', size: 'Board dimensions', hardware: 'Included fittings', no3: 'No.3 brackets', support: 'Shelf supports', add: 'Add shelf and fittings', locate: 'Locate frame', hint: 'Overlay covers the outer frame. Inset leaves about 1mm on each edge, flush with the frame top. Undo removes the whole addition.', none: 'No available frame', invalid: 'This frame or board thickness is unsupported. Adjust the selection.', height: 'Frame top height', heightAt: 'At height {height} mm' },
  jp: { title: '棚板を自動追加', full: 'フレーム全かぶせ', inset: '内嵌め', frame: '取付フレーム', empty: '水平な長方形の2020 / 3030フレームが必要です。フレームの外周を構成するすべての型材を選ぶと、そのフレームだけを対象にできます。', occupied: 'このフレームには棚板があります', thickness: 'マリンボード厚さ', size: '板の寸法', hardware: '取付金具', no3: '3番ブラケット', support: '棚受け', add: '棚板と金具を追加', locate: 'フレームを表示', hint: '全かぶせは枠外周を覆います。内嵌めは各辺に約1mmの隙間を設け、上面を枠に揃えます。板と金具は一度に元に戻せます。', none: '追加可能なフレームがありません', invalid: 'フレームまたは板厚が対応していません。選択を変更してください。', height: 'フレーム上面高さ', heightAt: '高さ {height} mm の位置' },
};

export default function DesignerShelfTool({ items, selectedIds, language, onAdd, onLocate }: {
  items: ShelfSceneItem[]; selectedIds: string[]; language: Language;
  onAdd: (items: ShelfSceneItem[]) => void; onLocate: (ids: string[]) => void;
}) {
  const t = TEXT[language];
  const [mode, setMode] = useState<ShelfMode>('full');
  const [thickness, setThickness] = useState<12 | 18>(12);
  const [frameKey, setFrameKey] = useState('');
  const [error, setError] = useState('');
  const frames = useMemo(() => detectShelfFrames(items, new Set(selectedIds)), [items, selectedIds]);
  const frame = frames.find(entry => entry.key === frameKey) || frames.find(entry => !entry.occupied) || frames[0];
  const boardThickness = mode === 'inset' && frame ? (frame.series === '3030' ? 18 : 12) : thickness;
  const plan = frame ? getShelfPlan(frame, { mode, thickness: boardThickness }) : null;
  const errorMessages: Record<string, string> = {
    occupied: t.occupied,
    support_thickness: language === 'cn' ? '2020框架配12mm板和专用托，3030框架配18mm板和专用托。' : t.invalid,
    board_size: language === 'cn' ? '层板超出可制作尺寸，请先增加分隔框架。' : t.invalid,
    obstructed: language === 'cn' ? '层板会与其他型材相交，请先调整框架或选用内嵌方式。' : t.invalid,
    support_span: language === 'cn' ? '边框没有足够的实际安装位置，请调整型材或层板范围。' : language === 'en' ? 'The frame has insufficient space for the fittings. Adjust the rails or shelf area.' : '取付金具を配置できる範囲が不足しています。フレームまたは棚板の範囲を調整してください。',
  };
  const unavailable = !frame || frame.occupied || !!plan?.error;
  return <section className="my-3 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3" data-testid="diy-auto-shelf">
    <h3 className="flex items-center gap-2 text-xs font-black text-indigo-900"><Layers className="h-4 w-4" />{t.title}</h3>
    <div className="mt-3 grid grid-cols-2 gap-2">
      {(['full', 'inset'] as const).map(value => <button key={value} type="button" aria-pressed={mode === value} data-testid={`diy-shelf-${value}`} onClick={() => { setMode(value); setError(''); }} className={`rounded-xl border px-2 py-2 text-xs font-bold ${mode === value ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-indigo-200 bg-white text-indigo-800'}`}>{t[value]}</button>)}
    </div>
    {frame ? <>
      <label className="mt-3 block text-[10px] font-bold text-slate-600">{t.frame}
        <select className="diy-select mt-1 !text-[10px]" data-testid="diy-shelf-frame" value={frame.key} onChange={event => { setFrameKey(event.target.value); setError(''); }}>
          {frames.map((entry, index) => <option key={entry.key} value={entry.key}>{index + 1} · {t.heightAt.replace('{height}', String(Math.round(entry.topY)))}{entry.occupied ? ` · ${t.occupied}` : ''}</option>)}
        </select>
      </label>
      <div className="mt-2 flex items-center justify-between gap-2">
        <label className="text-[10px] font-bold text-slate-600">{t.thickness}
          <select aria-label={t.thickness} data-testid="diy-shelf-thickness" value={boardThickness} disabled={mode === 'inset'} onChange={event => setThickness(Number(event.target.value) as 12 | 18)} className="ml-2 rounded-lg border border-indigo-200 bg-white p-1.5">
            <option value={12}>12 mm</option><option value={18}>18 mm</option>
          </select>
        </label>
        <button type="button" className="text-[10px] font-bold text-indigo-700 underline" onClick={() => onLocate(frame.profileIds)}>{t.locate}</button>
      </div>
      {plan && !plan.error && <div className="mt-3 rounded-xl bg-white p-2.5 text-[10px] leading-5 text-slate-600" data-testid="diy-shelf-plan">
        <div>{t.size} <strong className="text-slate-900">{plan.width} × {plan.height} × {boardThickness} mm</strong></div>
        <div>{t.hardware} <strong className="text-slate-900">{mode === 'full' ? t.no3 : `${boardThickness}mm ${t.support}`} × {plan.hardwareCount}</strong></div>
        <div>{t.height} {Math.round(frame.topY)} mm</div>
      </div>}
      {frame.occupied && <p className="mt-2 text-xs text-amber-800">{t.occupied}</p>}
      {(plan?.error || error) && !frame.occupied && <p role="alert" className="mt-2 text-xs text-red-700">{errorMessages[error || plan?.error || ''] || t.invalid}</p>}
    </> : <p className="mt-3 text-[10px] leading-relaxed text-slate-600">{t.empty}</p>}
    <button type="button" disabled={unavailable} data-testid="diy-add-shelf" onClick={() => {
      if (!frame || unavailable) return;
      const result = buildShelfAssembly(frame, { mode, thickness: boardThickness, id: () => `diy_${crypto.randomUUID()}` });
      if (result.error) { setError(result.error); return; }
      setError('');
      onAdd(result.items);
    }} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 py-2.5 text-xs font-black text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"><Plus className="h-4 w-4" />{t.add}</button>
    <p className="mt-2 text-[9px] leading-relaxed text-slate-500">{t.hint}</p>
  </section>;
}
