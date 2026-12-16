import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import type { CartItem, Language } from '../types';
import { isPegboardDoor, pegboardMaterialLabel, pegMountLabel } from '../utils/cartBoards';
import { buildPegboardPlan, type PegMount } from '../utils/pegboardPlan';
import { drawingKey, generateDrawing, prepareReviewedOrder, type PegboardPart, type ReviewedOrder } from '../utils/pegboardOrder';
import { DraftNumberInput, NumericActionButton } from './DraftNumberInput';
import PegboardDiagram from './PegboardDiagram';
import { pegPatternLabel } from './PegboardProductOptions';

type Props = {
  cart: CartItem[];
  boards: PegboardPart[];
  language: Language;
  action: 'save' | 'checkout';
  onCancel: () => void;
  onConfirm: (order: ReviewedOrder) => void;
};

export default function PegboardOrderReview({ cart, boards, language, action, onCancel, onConfirm }: Props) {
  const t = (cn: string, en: string, jp: string) => ({ cn, en, jp })[language];
  const [rows, setRows] = useState(boards);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [roundConfirmed, setRoundConfirmed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const files = useRef(new Map<string, Awaited<ReturnType<typeof generateDrawing>>>());
  const ready = useRef(false);
  useEffect(() => {
    ready.current = true;
    const element = dialog.current!;
    element.showModal();
    return () => { ready.current = false; element.close(); };
  }, []);
  const plans = useMemo(() => rows.map(({ spec }) => {
    try { return { plan: buildPegboardPlan(spec) }; }
    catch (e) { return { error: String((e as Error).message) }; }
  }), [rows]);
  const needsCheck = rows.some(({ spec }) => spec.material !== 'marine' && spec.pattern === 'round');
  const locked = busy || (needsCheck && !roundConfirmed);
  const change = (index: number, mount: PegMount) => {
    setError('');
    // Identical rows can share a preview. Keep the other row's exact files.
    const previousKey = drawingKey(rows[index]);
    if (!rows.some((row, i) => i !== index && drawingKey(row) === previousKey)) files.current.delete(previousKey);
    setRows(rows.map((row, i) => i === index ? { ...row, spec: { ...row.spec, mount } } : row));
  };
  const getFiles = async (row: PegboardPart) => {
    if (!ready.current) throw new Error('cancelled');
    const key = drawingKey(row);
    const cached = files.current.get(key);
    if (cached) return cached;
    const pair = await generateDrawing(row);
    files.current.set(key, pair);
    return pair;
  };
  const run = async (download?: { row: PegboardPart; format: 'pdf' | 'dwg'; index: number }) => {
    if (locked) return;
    setBusy(true);
    setError('');
    try {
      if (download) {
        const { row, format, index } = download;
        const pair = await getFiles(row);
        if (!ready.current) return;
        const anchor = document.createElement('a');
        anchor.href = URL.createObjectURL(pair[format]);
        anchor.download = `pegboard-${index + 1}-${row.spec.width}x${row.spec.height}-${row.spec.pattern}.${format}`;
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(anchor.href), 30000);
      } else {
        const order = await prepareReviewedOrder(cart, rows, getFiles);
        if (ready.current) onConfirm(order);
      }
    } catch (e) {
      if (!ready.current) return;
      setError(e instanceof RangeError && e.message === 'drawing_limit'
        ? t('图纸合计超过 25 MB，请分单提交。', 'Drawings exceed 25 MB. Please split the order.', '図面が25 MBを超えます。注文を分けてください。')
        : t('未能生成完整图纸，请重试。订单尚未提交。', 'Drawing generation failed. Please retry. No order was submitted.', '図面を作成できませんでした。注文は未送信です。再度お試しください。'));
    } finally { if (ready.current) setBusy(false); }
  };

  return <dialog ref={dialog} data-numeric-scope aria-labelledby="peg-review-title" onCancel={e => { e.preventDefault(); if (!busy) onCancel(); }}
    className="m-auto w-[94vw] max-w-3xl rounded-2xl bg-white p-0 text-slate-800 shadow-xl backdrop:bg-slate-950/50">
    <div className="flex max-h-[90dvh] flex-col text-sm">
      <header className="flex items-start justify-between gap-4 border-b px-5 py-4">
        <div>
          <h2 id="peg-review-title" className="text-lg font-black">{t('确认洞洞板加工图', 'Review pegboard drawings', 'ペグボード加工図の確認')}</h2>
          <p className="mt-1 text-xs leading-5 text-slate-600">{t('请核对尺寸、孔型和安装孔。确认后，DWG 和 PDF 将随订单保存。', 'Check dimensions, hole pattern and mounts. The confirmed DWG and PDF will be saved with your order.', '寸法、穴形状、取付穴を確認してください。確定後、注文と一緒に DWG と PDF を保存します。')}</p>
        </div>
        <button type="button" disabled={busy} onClick={onCancel} aria-label={t('关闭', 'Close', '閉じる')} className="rounded-lg p-1 hover:bg-slate-100"><X size={20}/></button>
      </header>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-5">
        {rows.map((row, i) => {
          const { item, spec, quantity } = row;
          const { mount } = spec;
          const { plan, error: invalid } = plans[i];
          const door = isPegboardDoor(item);
          const cfg = item.config || {};
          const finish = [cfg.colorNames?.[language] || cfg.colorName || cfg.colorNames?.cn, cfg.surfaceProcessName, cfg.marineSpecName].filter(Boolean).join(' · ');
          const view = mount.type === 'keyhole' ? 'back' : mount.type === 'side' ? 'side' : 'front';
          return <section key={i} className="grid items-center gap-3 border-b py-5 last:border-0 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <div className="mx-auto w-full max-w-64 rounded-xl bg-slate-50 p-2">
              {plan && <PegboardDiagram plan={plan} language={language} view={view}/>}
              {invalid && <p className="text-sm font-bold text-red-700" role="alert">{invalid}</p>}
            </div>
            <div className="space-y-2">
              <h3 className="font-black">{i + 1}. {pegboardMaterialLabel(item, language)} {door && t('柜门面板', 'Door panel', '扉パネル')} · {spec.width} × {spec.height} × {spec.thickness} mm × {quantity}</h3>
              {finish && <p className="text-xs text-slate-600">{finish}</p>}
              <p>{pegPatternLabel(spec, language)}{plan && ' · ' + plan.holes.length + t(' 孔', ' holes', ' 穴')}</p>
              {item.config?.remark && <p className="break-words text-xs text-slate-500">{item.config.remark}</p>}
              {door || spec.material === 'marine' ? <p className="text-xs text-slate-600">{pegMountLabel(mount, language)}</p>
                : <label className="flex flex-wrap items-center gap-2 font-bold">
                  {t('安装孔', 'Mounting', '取付穴')}
                  <select value={mount.type} disabled={busy} className="min-w-0 flex-1 rounded-lg border p-2 font-normal" onChange={e => {
                    const type = e.target.value as 'none' | 'through' | 'side' | 'keyhole';
                    change(i, type === 'through' ? { type, offset: 100 } : { type });
                  }}>
                    <option value="none">{pegMountLabel({ type: 'none' }, language)}</option>
                    <option value="through">{t('正面通孔', 'Through holes', '正面貫通穴')} · 4 × Ø6</option>
                    <option value="keyhole">{pegMountLabel({ type: 'keyhole' }, language)}</option>
                    <option value="side">{pegMountLabel({ type: 'side' }, language)}</option>
                  </select>
                </label>}
              {mount.type === 'through' && <label className="flex items-center gap-2 text-xs">
                {t('距上下两端各', 'Offset from each end', '上下端から各')}
                <DraftNumberInput className="w-20 rounded-lg border p-2" min={20} step={0.1} disabled={busy}
                  value={mount.offset} onChange={e => change(i, { type: 'through', offset: Number(e.target.value) })}/>mm
              </label>}
              {mount.type === 'side' && <p className="text-xs text-amber-800">{t('仅钻左右侧框，距上下各 80 mm。Ø6 搭配 M6 请先试装。', 'Side rails only, 80 mm from each end. Test M6 fit in Ø6.', '左右側枠のみ、上下端から80 mm。Ø6とM6は仮組みで確認してください。')}</p>}
              <div className="flex gap-3">
                {(['pdf', 'dwg'] as const).map(format => <NumericActionButton key={format} disabled={locked || !plan} onClick={() => run({ row, format, index: i })}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 px-3 py-2 text-xs font-bold text-blue-800 disabled:opacity-40">
                  <Download size={14}/> {format.toUpperCase()}
                </NumericActionButton>)}
              </div>
            </div>
          </section>;
        })}
      </div>
      <footer className="space-y-3 border-t px-5 py-4">
        {needsCheck && <label className="flex items-center gap-2"><input type="checkbox" checked={roundConfirmed} disabled={busy} onChange={e => setRoundConfirmed(e.target.checked)}/>
          {t('已核对金属圆孔直径与中心距，确认适配挂件。', 'I verified the metal hole diameter and pitch against my fittings.', '金属丸穴の直径とピッチが金具に合うことを確認しました。')}
        </label>}
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2 font-bold">
          <button type="button" disabled={busy} onClick={onCancel} className="rounded-xl px-3 py-3 hover:bg-slate-100">{t('返回购物车', 'Back to cart', 'カートに戻る')}</button>
          <NumericActionButton onClick={() => run()} disabled={locked || plans.some(p => !p.plan)} className="rounded-xl bg-blue-600 px-5 py-3 text-white hover:bg-blue-700 disabled:opacity-50">
            {busy ? t('正在生成图纸…', 'Generating drawings…', '図面作成中…') : action === 'save'
              ? t('确认图纸并保存', 'Confirm and save', '確認して保存') : t('确认图纸并下单', 'Confirm drawings and order', '図面を確認して注文')}
          </NumericActionButton>
        </div>
      </footer>
    </div>
  </dialog>;
}
