import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Layers, Plus } from 'lucide-react';
import type { PanelSplit } from '../utils/marinePanelSplit';
import type { Language } from '../types';
import { BOARD_PRODUCT_RULES } from '../data/boardProductRules';
import { sidePegPattern } from '../utils/designerPegboard';
import { buildShelfAssembly, detectShelfFrames, detectSideFrames, getShelfPlan, type PanelThickness, type ShelfFrame, type ShelfMode, type ShelfSceneItem } from '../utils/designerShelves';

const TEXT = {
  cn: {
    title: '自动加板', shelf: '层板', side: '侧板', full: '全盖型材', inset: '内嵌型材', frame: '安装框架', locate: '查看框架',
    fullHeight: '通高', split: '等分为 {n} 块', splitTitle: '整板超出规格，是否自动等分？',
    sideType: '侧板类型', solid: '普通侧板', ikea: '洞洞板 · 宜家孔', round: '洞洞板 · 圆孔',
    sideHoles: '5 mm 仅支持宜家孔，12 mm 和 18 mm 仅支持圆孔。',
    stockSize: '单张海洋板上限', cancel: '取消', confirm: '确认等分并添加', quantity: '块',
    supportNote: '配件仅安装在外框上。部分板件只有一侧靠框，请在拼缝处补充支撑。',
    empty: '需要完整的水平矩形框架（2020 / 3030）。选中框架的全部边框型材，可仅处理该框架。',
    sideEmpty: '需要完整的竖向矩形框架（2020 / 3030）。可选择一组立柱和上下横梁，或取消选择查看全部框架。',
    occupied: '该框架已有层板', sideOccupied: '该框架已有侧板', left: '左侧', right: '右侧', back: '背面', front: '正面',
    height: '框顶高度', heightAt: '高度 {height} mm 处', range: '高度', width: '宽', thickness: '海洋板厚度', size: '板材尺寸',
    hardware: '配套安装件', no3: '3号角码', support: '层板托套装', sets: ' 套', pieces: ' 个',
    add: '添加层板及配件', addSide: '添加侧板及配件',
    replace: '改为全盖层板', replaceNote: '替换 {n} 块内嵌板，移除 {k} 套层板托',
    cutNote: '板边避让立柱 {n} 处', seatNote: '、角码 {n} 处', span: '整层',
    fullHint: '全盖板按长边配 3 号角码。800 mm 以内配 4 个，801–1600 mm 配 6 个，超过 1600 mm 配 8 个。',
    insetHint: '内嵌板四周各留约 1 mm，配 8 套层板托。', sideHint: '正面加板请先选中该面的横梁。',
    invalid: '当前框架或板厚不适用，请调整选择。', supportThickness: '2020 框架配 12 mm 板，3030 框架配 18 mm 板。',
    boardSize: '板材超出可制作尺寸，请先增加分隔框架。', obstructed: '板材会与其他型材相交，请调整框架或安装方式。',
    supportSpan: '边框没有足够的安装位置，请调整型材或板材范围。', blocked: '安装位置被其他零件挡住，请调整零件或改选框架。',
    noSlot: '安装面没有可用的型材槽，请检查型材朝向或改选框架。',
  },
  en: {
    title: 'Add panels automatically', shelf: 'Shelf', side: 'Side panel', full: 'Full overlay', inset: 'Inset', frame: 'Mounting frame', locate: 'Locate frame',
    fullHeight: 'Full height', split: 'Split into {n} panels', splitTitle: 'Too large for one sheet. Split evenly?',
    sideType: 'Panel type', solid: 'Solid side', ikea: 'Pegboard · IKEA slots', round: 'Pegboard · Round holes',
    sideHoles: '5 mm panels take IKEA slots only. 12 and 18 mm panels take round holes only.',
    stockSize: 'Maximum sheet size', cancel: 'Cancel', confirm: 'Split and add', quantity: 'pcs',
    supportNote: 'Fittings attach to the outer frame only. Some pieces touch only one rail. Add support along the seams.',
    empty: 'A complete horizontal rectangular 2020 / 3030 frame is required. Select its perimeter rails to limit the operation to that frame.',
    sideEmpty: 'A complete vertical rectangular 2020 / 3030 frame is required. Select its uprights and rails or clear the selection to see all frames.',
    occupied: 'This frame already has a shelf', sideOccupied: 'This frame already has a side panel', left: 'Left', right: 'Right', back: 'Back', front: 'Front',
    height: 'Frame top height', heightAt: 'At height {height} mm', range: 'Height', width: 'Width', thickness: 'Marine board thickness', size: 'Board dimensions',
    hardware: 'Included fittings', no3: 'No.3 brackets', support: ' shelf support kits', sets: '', pieces: '',
    add: 'Add shelf and fittings', addSide: 'Add side panel and fittings',
    replace: 'Convert to full overlay', replaceNote: 'Replace {n} inset shelves and remove {k} support kits',
    cutNote: 'Post cutouts × {n}', seatNote: ', bracket cutouts × {n}', span: 'Full span',
    fullHint: 'No.3 brackets by longest edge: 4 up to 800 mm, 6 for 801–1600 mm, 8 above 1600 mm.',
    insetHint: 'Inset panels leave about 1 mm on each edge and include 8 shelf support kits.', sideHint: 'Select a front rail to add a front panel.',
    invalid: 'This frame or board thickness is unsupported. Adjust the selection.', supportThickness: 'Use 12 mm board for 2020 and 18 mm board for 3030.',
    boardSize: 'The panel exceeds the available sheet size. Add a divider first.', obstructed: 'The panel intersects a profile. Adjust the frame or mounting style.',
    supportSpan: 'The frame has insufficient space for the fittings. Adjust the rails or panel area.', blocked: 'Another part blocks the mounting position. Move it or choose a different frame.',
    noSlot: 'No slot is available on the mounting face. Check the profile orientation or choose another frame.',
  },
  jp: {
    title: 'パネルを自動追加', shelf: '棚板', side: '側板', full: 'フレーム全かぶせ', inset: '内嵌め', frame: '取付フレーム', locate: 'フレームを表示',
    fullHeight: '全高', split: '{n} 枚に等分', splitTitle: '原板の寸法を超えています。等分しますか？',
    sideType: '側板の種類', solid: '側板', ikea: 'ペグボード · IKEA穴', round: 'ペグボード · 丸穴',
    sideHoles: '5 mm は IKEA穴のみ、12 mm・18 mm は丸穴のみ対応しています。',
    stockSize: '原板の最大寸法', cancel: 'キャンセル', confirm: '等分して追加', quantity: '枚',
    supportNote: '金具は外枠のみに取り付けます。一辺しか枠に接しない板があります。継ぎ目に支えを追加してください。',
    empty: '水平な長方形の2020 / 3030フレームが必要です。外周を構成するすべての型材を選ぶと、そのフレームだけを対象にできます。',
    sideEmpty: '垂直な長方形の2020 / 3030フレームが必要です。支柱と上下の横桟を選択するか、選択を解除してすべてのフレームを表示してください。',
    occupied: 'このフレームには棚板があります', sideOccupied: 'このフレームには側板があります', left: '左側', right: '右側', back: '背面', front: '正面',
    height: 'フレーム上面高さ', heightAt: '高さ {height} mm の位置', range: '高さ', width: '幅', thickness: 'マリンボード厚さ', size: '板の寸法',
    hardware: '取付金具', no3: '3番ブラケット', support: '用棚受けセット', sets: ' 組', pieces: ' 個',
    add: '棚板と金具を追加', addSide: '側板と金具を追加',
    replace: '全かぶせ棚板に変更', replaceNote: '内嵌め棚板 {n} 枚を交換し、棚受け {k} 組を取り外します',
    cutNote: '支柱の切欠き {n} か所', seatNote: '、金具の切欠き {n} か所', span: '棚全体',
    fullHint: '全かぶせの3番ブラケットは、長辺800 mm以下で4個、801～1600 mmで6個、1600 mm超で8個です。',
    insetHint: '内嵌めは各辺に約1 mmの隙間を設け、棚受け8組を取り付けます。', sideHint: '正面に板を付けるには正面の横桟を選択してください。',
    invalid: 'フレームまたは板厚が対応していません。選択を変更してください。', supportThickness: '2020には12 mm、3030には18 mmの板を使用してください。',
    boardSize: '製作できる寸法を超えています。仕切りを追加してください。', obstructed: '板がほかの型材と重なります。枠または取付方法を変更してください。',
    supportSpan: '取付金具のスペースが不足しています。型材または板の範囲を調整してください。', blocked: 'ほかの部品が取付位置を塞いでいます。部品を移動するか別の枠を選択してください。',
    noSlot: '取付面に使用可能な溝がありません。型材の向きを確認するか別の枠を選択してください。',
  },
};

export default function DesignerShelfTool({ items, selectedIds, language, onAdd, onLocate }: {
  items: ShelfSceneItem[]; selectedIds: string[]; language: Language;
  onAdd: (items: ShelfSceneItem[], replaceIds?: string[]) => void; onLocate: (ids: string[]) => void;
}) {
  const t = TEXT[language];
  const [panel, setPanel] = useState<'shelf' | 'side'>('shelf');
  const isSide = panel === 'side';
  const [perforatedSide, setPerforatedSide] = useState(false);
  const [mode, setMode] = useState<ShelfMode>('full');
  const [thickness, setThickness] = useState<Record<'shelf' | 'side', PanelThickness>>({ shelf: 12, side: 5 });
  const [target, setTarget] = useState<Pick<ShelfFrame, 'key' | 'side' | 'inner' | 'topY'>>();
  const [error, setError] = useState('');
  const [reviewFrame, setReviewFrame] = useState<string>();
  const frames = useMemo(() => isSide
    ? detectSideFrames(items, new Set(selectedIds), mode)
    : detectShelfFrames(items, new Set(selectedIds), mode), [isSide, mode, items, selectedIds]);
  // Switching between a bay and a full-height sheet keeps the same cabinet
  // face selected, even when the two modes have different frame keys.
  const frame = frames.find(entry => entry.key === target?.key)
    || (target && frames.find(entry => entry.side === target.side && entry.topY === target.topY
      && entry.inner.left < target.inner.right && entry.inner.right > target.inner.left
      && entry.inner.back < target.inner.front && entry.inner.front > target.inner.back))
    || frames.find(entry => entry.replacement?.boards.some(board => selectedIds.includes(board.id)))
    || frames.find(entry => !entry.occupied && !entry.replacement) || frames.find(entry => !entry.occupied) || frames[0];
  const choose = (entry?: ShelfFrame) => {
    setTarget(entry && { key: entry.key, side: entry.side, inner: entry.inner, topY: entry.topY });
    setError('');
  };
  const boardThickness = mode === 'inset' && frame ? (frame.series === '3030' ? 18 : 12) : thickness[panel];
  const allowedPattern = sidePegPattern(boardThickness);
  const sidePattern = isSide && perforatedSide ? allowedPattern : undefined;
  const sideType = sidePattern ?? 'solid';
  const plan = frame ? getShelfPlan(frame, { mode, thickness: boardThickness, sidePattern }) : null;
  const replacement = frame?.replacement;
  const postCount = plan?.reliefs?.filter(box => !box.bracket).length || 0;
  const seatCount = (plan?.reliefs?.length || 0) - postCount;
  const split = plan?.split;
  const splitLabel = split && t.split.replace('{n}', String(split.cuts.length));
  const stock = BOARD_PRODUCT_RULES.marineBoard;
  const occupiedText = isSide ? t.sideOccupied : t.occupied;
  const frameLabel = (entry: ShelfFrame) => {
    if (!entry.side) return t.heightAt.replace('{height}', String(Math.round(entry.topY)))
      + (mode === 'full' ? ` · ${t.span} ${Math.round(entry.outer.right - entry.outer.left)} mm` : '');
    const { back, front, left, right } = entry.outer;
    return `${t[entry.side]} · ${mode === 'full' ? t.fullHeight : t.range} ${Math.round(back)}–${Math.round(front)} mm · ${t.width} ${Math.round(right - left)} mm`;
  };
  const errorMessages: Record<string, string> = {
    occupied: occupiedText, support_thickness: t.supportThickness, side_pattern: t.sideHoles, board_size: t.boardSize,
    obstructed: t.obstructed, support_span: t.supportSpan, blocked: t.blocked, no_slot: t.noSlot,
  };
  const planError = split ? undefined : plan?.error;
  const unavailable = !frame || frame.occupied || !!planError;
  const hardware = mode === 'full' ? t.no3 : language === 'cn' && boardThickness === 12 ? '12mm板专用层板托套装' : `${boardThickness}mm${t.support}`;
  const hardwareText = `${hardware} × ${plan?.hardwareCount}${mode === 'inset' ? t.sets : t.pieces}`;
  const add = (confirmSplit: boolean) => {
    if (!frame || unavailable) return;
    const result = buildShelfAssembly(frame, { mode, thickness: boardThickness, confirmSplit,
      sidePattern, id: () => `diy_${crypto.randomUUID()}` });
    if (result.error) { setError(result.error); return; }
    setError('');
    onAdd(result.items, result.replaceIds);
  };
  return <section className="my-3 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3" data-testid="diy-auto-shelf">
    <h3 className="flex items-center gap-2 text-xs font-black text-indigo-900"><Layers className="h-4 w-4" />{t.title}</h3>
    <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-indigo-100 p-1">
      {(['shelf', 'side'] as const).map(value => <button key={value} type="button" aria-pressed={panel === value} data-testid={`diy-panel-${value}`}
        onClick={() => { if (panel !== value) { setPanel(value); choose(); } }}
        className={`rounded-lg px-2 py-1.5 text-xs font-bold ${panel === value ? 'bg-white text-indigo-800 shadow-sm' : 'text-slate-600 hover:text-indigo-700'}`}>{t[value]}</button>)}
    </div>
    <div className="mt-2 grid grid-cols-2 gap-2">
      {(['full', 'inset'] as const).map(value => <button key={value} type="button" aria-pressed={mode === value} data-testid={`diy-shelf-${value}`} onClick={() => { setMode(value); setError(''); }} className={`rounded-xl border px-2 py-2 text-xs font-bold ${mode === value ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-indigo-200 bg-white text-indigo-800'}`}>{t[value]}</button>)}
    </div>
    {frame ? <>
      <label className="mt-3 block text-[10px] font-bold text-slate-600">{t.frame}
        <select className="diy-select mt-1 !text-[10px]" data-testid="diy-shelf-frame" value={frame.key} onChange={event => choose(frames.find(entry => entry.key === event.target.value))}>
          {frames.map((entry, index) => <option key={entry.key} value={entry.key}>{index + 1} · {frameLabel(entry)}{entry.occupied ? ` · ${occupiedText}` : entry.replacement ? ` · ${t.replace}` : ''}</option>)}
        </select>
      </label>
      {isSide && <label className="mt-2 block text-[10px] font-bold text-slate-600">{t.sideType}
        <select className="diy-select mt-1 !text-[10px]" data-testid="diy-side-type" value={sideType}
          onChange={event => setPerforatedSide(event.target.value !== 'solid')}>
          {(['solid', 'ikea', 'round'] as const).map(value => (
            <option key={value} value={value} disabled={value !== 'solid' && value !== allowedPattern}>{t[value]}</option>
          ))}
        </select>
      </label>}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <label className="text-[10px] font-bold text-slate-600">{t.thickness}
          <select aria-label={t.thickness} data-testid="diy-shelf-thickness" value={boardThickness} disabled={mode === 'inset'} onChange={event => { setThickness({ ...thickness, [panel]: Number(event.target.value) as PanelThickness }); setError(''); }} className="ml-2 rounded-lg border border-indigo-200 bg-white p-1.5">
            {stock.selectableThicknessesMm.map(mm => <option value={mm} key={mm}>{mm} mm</option>)}
          </select>
        </label>
        <button type="button" className="text-[10px] font-bold text-indigo-700 underline" onClick={() => onLocate([...new Set([...frame.profileIds, ...(frame.dividerIds || [])])])}>{t.locate}</button>
      </div>
      {isSide && <p className="mt-1 text-[10px] text-slate-600">{t.sideHoles}</p>}
      {plan && !planError && <div className="mt-3 rounded-xl bg-white p-2.5 text-[10px] leading-5 text-slate-600" data-testid="diy-shelf-plan">
        <div>{t.size} <strong className="text-slate-900">{plan.width} × {plan.height} × {boardThickness} mm</strong></div>
        {split && <div className="font-bold text-indigo-700">{splitLabel}</div>}
        <div>{t.hardware} <strong className="text-slate-900">{hardwareText}</strong></div>
        {!!postCount && <div>{t.cutNote.replace('{n}', String(postCount))}{!!seatCount && t.seatNote.replace('{n}', String(seatCount))}</div>}
        {replacement && <div className="mt-1 font-bold text-amber-800">{t.replaceNote.replace('{n}', String(replacement.boards.length))
          .replace('{k}', String(replacement.ids.length - replacement.boards.length))}</div>}
        <div>{isSide ? frameLabel(frame) : `${t.height} ${Math.round(frame.topY)} mm`}</div>
      </div>}
      {frame.occupied && <p className="mt-2 text-xs text-amber-800">{occupiedText}</p>}
      {(planError || error) && !frame.occupied && <p role="alert" className="mt-2 text-xs text-red-700">{errorMessages[error || planError || ''] || t.invalid}</p>}
      {plan && split && reviewFrame === frame.key && <PanelSplitDialog language={language} width={plan.width}
        height={plan.height} boardThickness={boardThickness} split={split} hardwareText={hardwareText}
        panelLabel={isSide ? t[sideType] : t.shelf} onCancel={() => setReviewFrame(undefined)}
        onConfirm={() => { setReviewFrame(undefined); add(true); }} />}
    </> : <p className="mt-3 text-[10px] leading-relaxed text-slate-600">{isSide ? t.sideEmpty : t.empty}</p>}
    <button type="button" disabled={unavailable} data-testid={isSide ? 'diy-add-side' : 'diy-add-shelf'} onClick={() => {
      if (split && frame) setReviewFrame(frame.key);
      else add(false);
    }} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 py-2.5 text-xs font-black text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"><Plus className="h-4 w-4" />{isSide ? t.addSide : replacement ? t.replace : t.add}</button>
    <p className="mt-2 text-[9px] leading-relaxed text-slate-500">{mode === 'full' ? t.fullHint : t.insetHint}{isSide && ` ${t.sideHint}`}</p>
  </section>;
}


export function PanelSplitDialog({ language, width, height, boardThickness, split, quantity = 1, hardwareText, panelLabel, onConfirm, onCancel }: {
  language: Language; width: number; height: number; boardThickness: number; split: PanelSplit; quantity?: number;
  hardwareText?: string; panelLabel?: string; onConfirm: () => void; onCancel: () => void;
}) {
  const t = TEXT[language];
  const stock = BOARD_PRODUCT_RULES.marineBoard;
  const splitLabel = t.split.replace('{n}', String(split.cuts.length));
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog ref={dialog} onCancel={onCancel} data-testid="diy-panel-split" aria-labelledby="panel-split-title"
    onKeyDown={event => event.stopPropagation()}
    className="m-auto max-h-[90dvh] w-[92vw] max-w-md rounded-2xl bg-white p-5 text-left text-sm text-slate-800 shadow-xl backdrop:bg-slate-950/50">
    <h2 id="panel-split-title" className="text-base font-black">{t.splitTitle}</h2>
    {panelLabel && <p className="mt-2 font-bold text-indigo-700">{panelLabel}</p>}
    <p className="mt-2 text-xs leading-5 text-slate-600">{t.size} {width} × {height} mm<br />
      {t.stockSize} {stock.maxWidthMm} × {stock.maxHeightMm} mm</p>
    <div className="my-4 flex items-center gap-4 rounded-xl bg-indigo-50 p-3">
      <div aria-hidden="true" className="grid shrink-0 gap-0.5"
        style={{ width: 88 * width / Math.max(width, height), height: 88 * height / Math.max(width, height),
          gridTemplateColumns: `repeat(${split.columns}, 1fr)`, gridTemplateRows: `repeat(${split.rows}, 1fr)` }}>
        {split.cuts.map(cut => <div key={cut.index} className="rounded-sm border border-indigo-500 bg-indigo-200" />)}
      </div>
      <div className="space-y-1 text-xs">
        <p className="text-sm font-bold text-indigo-800">{splitLabel}{quantity > 1 && ` × ${quantity}`}</p>
        {split.sizes.map(size => <p key={`${size.width}x${size.height}`}>{size.width} × {size.height} × {boardThickness} mm · {size.quantity * quantity} {t.quantity}</p>)}
      </div>
    </div>
    {hardwareText && <p className="text-xs">{t.hardware} <strong>{hardwareText}</strong></p>}
    {hardwareText && split.columns > 1 && split.rows > 1 && <p className="mt-2 text-xs text-amber-800">{t.supportNote}</p>}
    <div className="mt-5 flex justify-end gap-2 text-xs font-bold">
      <button type="button" className="rounded-xl border px-4 py-3" onClick={onCancel}>{t.cancel}</button>
      <button type="button" data-testid="diy-confirm-split" className="rounded-xl bg-indigo-600 px-4 py-3 text-white hover:bg-indigo-500"
        onClick={onConfirm}>{t.confirm}</button>
    </div>
  </dialog>;
}
