import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, Box, Circle, Download, FileText, RectangleVertical, Square, TriangleAlert } from 'lucide-react';
import type { Language } from '../types';
import { buildPegboardPlan, defaultPegSpec, defaultThroughOffset, frameDimensions, HANGER_END, KEYHOLE_M6, MARINE_PEG_THICKNESS_OPTIONS, PEG_ROUND_MARINE, PEG_ROUND_METAL, PEG_THICKNESSES, THROUGH_DIAMETER, THROUGH_INSET, type PegMaterial, type PegMount, type PegSpec } from '../utils/pegboardPlan';
import { DraftNumberInput, NumericActionButton } from './DraftNumberInput';
import PegboardRoundFields from './PegboardRoundFields';
import PegboardDiagram, { KeyholeDetail, type PegView } from './PegboardDiagram';
import { pegboardStepSolid } from '../utils/pegboardStep';

type StepFormat = 'step' | 'stp';
type Format = 'dwg' | 'pdf' | StepFormat;

const mountView = (type: PegMount['type']): PegView => type === 'keyhole' ? 'back' : type === 'side' ? 'side' : 'front';

// Only round holes have an editable pitch. Keep its value while viewing fixed patterns.
function editorSpec(material: PegMaterial): PegSpec {
  return { ...defaultPegSpec(material), pitch: material === 'marine' ? PEG_ROUND_MARINE.pitch : PEG_ROUND_METAL.pitches[0] };
}

function readSpec(q: URLSearchParams): PegSpec {
  const material = q.get('material');
  const spec = editorSpec(material === 'marine' || material === 'iron' ? material : 'aluminum');
  for (const field of ['width', 'height', 'thickness'] as const) {
    if (q.has(field)) spec[field] = Number(q.get(field));
  }
  const pattern = q.get('pattern');
  if (pattern === 'round' || pattern === 'ikea' || pattern === 'square') spec.pattern = pattern;
  if (spec.pattern === 'round') {
    if (q.has('diameter')) spec.diameter = Number(q.get('diameter'));
    if (q.has('pitch')) spec.pitch = Number(q.get('pitch'));
  }
  // Old marine links may carry a through-hole setting. Plywood now has only the pattern.
  if (spec.material === 'marine') return spec;
  const mount = q.get('mount');
  if (mount === 'through') spec.mount = { type: 'through', offset: Number(q.get('offset') ?? defaultThroughOffset(spec.height)) };
  else if (mount === 'keyhole' || mount === 'side') spec.mount = { type: mount };
  else spec.mount = { type: 'through', offset: defaultThroughOffset(spec.height) };
  return spec;
}

// Persist only drawing parameters in the hash, never a customer's confirmation.
function drawingParams(spec: PegSpec) {
  const { material, width, height, thickness, pattern, diameter, pitch, mount } = spec;
  const params = new URLSearchParams({ material, pattern, mount: mount.type });
  const { type, ...mountFields } = mount;
  const fields = { width, height, thickness, ...(pattern === 'round' ? { diameter, pitch } : {}), ...mountFields };
  for (const [key, value] of Object.entries(fields)) params.set(key, typeof value === 'number' && !Number.isFinite(value) ? '' : String(value));
  return params;
}

const control = 'block mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100';
const toggle = (active: boolean) => `flex flex-1 flex-col items-center justify-center gap-1.5 rounded-lg border px-1 py-3 text-sm font-bold transition-colors ${active ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white hover:border-slate-400'}`;
function Field({ label, value, update, min = 0.1, step = 0.1, max }: {
  label: string; value: number; update: (value: number) => void; min?: number; step?: number; max?: number;
}) {
  return <label className="text-xs font-medium text-slate-600">{label}
    <DraftNumberInput className={control} min={min} step={step} max={max} value={value || ''} publishInvalid
      onChange={e => update(e.target.valueAsNumber)} />
  </label>;
}

export default function PegboardCad({ language }: { language: Language }) {
  const t = (cn: string, en: string, jp: string) => language === 'cn' ? cn : language === 'jp' ? jp : en;
  const [search, setSearch] = useSearchParams();
  const fromProduct = search.get('from') === 'p1';
  // Apply edits immediately. Router transitions may finish after the next keystroke.
  const [spec, setSpec] = useState(() => readSpec(search));
  const [view, setView] = useState<PegView>(() => mountView(spec.mount.type));
  const mountControls = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<Format | null>(null);
  const [stepFormat, setStepFormat] = useState<StepFormat>('step');
  const exportingStep = busy === 'step' || busy === 'stp';
  const stepRequest = useRef<AbortController | null>(null);
  useEffect(() => () => stepRequest.current?.abort(), []);
  const [error, setError] = useState<{ format: Format; message: string } | null>(null);
  const stepError = error?.format === 'step' || error?.format === 'stp';
  const [confirmedRound, confirmRound] = useState('');
  const [revision, setRevision] = useState(0);
  const { material, pattern, width, height, thickness, mount } = spec;
  const legacyKeyhole = mount.type === 'keyhole' && ['head', 'neck', 'travel', 'inset'].some(field => Number(search.get(field)) > 0);
  const marine = material === 'marine';
  const metalRound = !marine && pattern === 'round';
  const roundKey = [material, spec.diameter, spec.pitch].join('-');
  const { inset, depth } = frameDimensions(material, thickness);
  const checked = useMemo(() => {
    try { return { plan: buildPegboardPlan(spec) }; }
    catch (e) { return { problem: (e as Error).message }; }
  }, [spec]);
  const { plan } = checked;
  const disabled = !!busy || !plan || mount.type === 'none' || (metalRound && confirmedRound !== roundKey);
  const patch = (changes: Partial<PegSpec>) => {
    const next = { ...spec, ...changes };
    setSpec(next);
    const params = drawingParams(next);
    if (fromProduct) params.set('from', 'p1');
    setSearch(params, { replace: true, preventScrollReset: true });
    setError(null);
    if (changes.pattern || 'pitch' in changes || 'diameter' in changes || changes.material) confirmRound('');
  };
  const changeMaterial = (next: PegMaterial) => {
    const base = editorSpec(next);
    const nextMount = next === 'marine'
      ? base.mount
      : marine
        ? { type: 'through' as const, offset: defaultThroughOffset(height) }
        : mount;
    patch(next === 'marine' || marine ? { ...base, width, height, mount: nextMount } : { material: next, thickness: base.thickness });
    setView(next === 'marine' || marine ? 'front' : mountView(nextMount.type));
  };
  const mountLabels = {
    side: t('侧安装孔', 'Side mounting holes', '側面取付穴'),
    through: t('通孔', 'Through', '貫通穴'),
    keyhole: t('葫芦孔', 'Keyhole', 'だるま穴'),
  };
  const visibleMounts = ['through', 'keyhole', 'side'] as const;
  const changeMount = (type: typeof visibleMounts[number]) => {
    if (mount.type !== type) patch({ mount: type === 'through' ? { type, offset: defaultThroughOffset(height) } : { type } });
    setView(mountView(type));
    // In the stacked layout keep both the selection and its drawing in sight.
    if (type !== 'through' && window.matchMedia('(max-width: 1023px)').matches) {
      requestAnimationFrame(() => mountControls.current?.scrollIntoView({ block: 'start' }));
    }
  };
  const exportFile = async (format: Format) => {
    if (!plan || disabled) return;
    setBusy(format);
    setError(null);
    try {
      let blob: Blob;
      if (format === 'dwg') {
        const { createPegboardDwg } = await import('../utils/pegboardDwg');
        blob = new Blob([new Uint8Array(createPegboardDwg(plan))], { type: 'image/vnd.dwg' });
      } else if (format === 'pdf') {
        const { createPegboardPdf } = await import('../utils/pegboardPdf');
        await document.fonts.ready;
        blob = createPegboardPdf(plan);
      } else {
        const controller = new AbortController();
        stepRequest.current = controller;
        const { ApiService } = await import('../services/apiService');
        blob = await ApiService.exportStep([pegboardStepSolid(plan)], controller.signal);
        if (controller.signal.aborted) return;
      }
      const mounting = mount.type === 'through' ? `through-${mount.offset}`
        : mount.type === 'keyhole' ? 'keyhole-M6' : mount.type === 'side' ? `side-D${THROUGH_DIAMETER}` : mount.type;
      const name = `peg-${material}-T${thickness}-${width}x${height}-${pattern === 'round' ? 'D' + plan.holeWidth : pattern}-P${plan.pitch}-${mounting}`;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = format === 'step' || format === 'stp'
        ? `${name}-face-${plan.cutWidth}x${plan.cutHeight}.${format}` : `${name}.${format}`;
      document.body.append(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch (e) {
      if (stepRequest.current?.signal.aborted) return;
      setError({ format, message: `${format.toUpperCase()} ${t('生成失败', 'export failed', '出力失敗')} · ${(e as Error).message}` });
    } finally {
      stepRequest.current = null;
      setBusy(null);
    }
  };

  const sideMax = marine ? 2440 : 3000;
  const materials = [
    ['aluminum', t('铝合金', 'Aluminum', 'アルミ')],
    ['iron', t('镀锌板', 'Galvanized steel', '亜鉛めっき鋼板')],
    ['marine', t('海洋板', 'Marine ply', '耐水合板')],
  ] as const;
  const views: [PegView, string][] = [
    ['front', t('正面', 'Front', '正面')], ['back', t('背面', 'Back', '背面')],
  ];
  if (mount.type === 'side') views.push(['side', t('侧面', 'Sides', '側面')]);
  views.push(['cut', t('面板开料', 'Face blank', '切出し')]);
  const mountCount = plan ? plan.through.length + (view === 'back' ? plan.keyholes.length : view === 'side' ? 2 * plan.sideHoles.length : 0) : 0;
  return <main data-numeric-scope className="min-h-screen bg-slate-100 text-slate-800">
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white lg:static">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-3 px-4 py-4 md:px-8">
        <a href={fromProduct ? `#/product/p1?material=${material}` : marine ? '#/product/p6' : '#/product/p1'} aria-label={t('返回商品', 'Back to product', '商品へ戻る')} className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"><ArrowLeft size={16}/><span>{t('返回商品', 'Back to product', '商品へ戻る')}</span></a>
        <a href="#/" className="rounded-lg border px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50">{t('首页', 'Home', 'ホーム')}</a>
        <h1 className="text-xl font-black">{t('洞洞板出图', 'Pegboard drawings', 'ペグボード図面')}</h1>
        <button disabled={!!busy} className="ml-auto text-xs font-semibold text-blue-700 hover:underline md:ml-4" onClick={() => {
          patch({ ...editorSpec('aluminum'), pattern: 'square' });
          setView('front'); setRevision(n => n + 1);
        }}>{t('载入 500 × 400 方孔样板', '500 × 400 sample', '500 × 400 サンプル')}</button>
        <div className="flex w-full gap-2 md:ml-auto md:w-auto">
          {(['pdf', 'dwg'] as const).map(format => <NumericActionButton key={format} disabled={disabled} onClick={() => exportFile(format)}
            className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg border px-5 py-2.5 text-sm font-bold disabled:opacity-40 ${format === 'dwg' ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700' : 'border-slate-300 hover:bg-slate-50'}`}>
            {format === 'dwg' ? <Download size={17}/> : <FileText size={17}/>}
            {busy === format ? '…' : t('导出', 'Export', '出力')} {format.toUpperCase()}
          </NumericActionButton>)}
        </div>
      </div>
    </header>
    <div className="mx-auto grid max-w-[1440px] items-start gap-5 p-4 md:p-8 lg:grid-cols-[348px_minmax(0,1fr)]">
      <fieldset disabled={!!busy} key={revision} className="min-w-0 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white px-5 shadow-sm">
        <div className="space-y-4 py-5">
          <h2 className="font-bold">{t('成品规格', 'Finished size', '仕上がり寸法')} <span className="ml-1 text-xs font-medium text-slate-500">mm</span></h2>
          <div className="grid grid-cols-[1.5fr_1fr] gap-3">
            <label className="text-xs font-medium text-slate-600">{t('材质', 'Material', '素材')}
              <select className={control} value={material} onChange={e => changeMaterial(e.target.value as PegMaterial)}>
                {materials.map(([key, title]) => <option key={key} value={key}>{title}</option>)}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600">{t('面板厚度', 'Sheet', '板厚')}
              <select className={control} value={thickness} onChange={e => patch({ thickness: Number(e.target.value) })}>
                {(marine ? MARINE_PEG_THICKNESS_OPTIONS : PEG_THICKNESSES[material]).map(n =>
                  <option key={n} value={n} disabled={!PEG_THICKNESSES[material].includes(n)}>{n} mm</option>)}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('成品宽度', 'Width', '幅')} value={width} min={marine ? 1 : 101} step={1} max={sideMax} update={width => patch({ width })} />
            <Field label={t('成品高度', 'Height', '高さ')} value={height} min={marine ? 1 : 101} step={1} max={sideMax} update={height => patch({ height })} />
          </div>
          <p className="text-xs leading-5 text-slate-500">{marine
            ? t('单板按成品尺寸开料，孔外缘距四边至少 20 mm。', 'Cut to size with at least 20 mm clear around all holes.', '仕上がり寸法で切り出し、穴の外縁から四辺まで 20 mm 以上確保。')
            : t(`含框尺寸。正面每边 ${inset}，背框宽 20，侧深 ${depth}。`,
                `Frame included. Rim ${inset} per side, back 20, depth ${depth}.`,
                `枠込み。片側 ${inset}、背面 20、奥行 ${depth}。`)}</p>
        </div>
        <div className="space-y-3 py-5">
          <h2 className="font-bold">{t('挂件孔型', 'Hole pattern', '穴の形状')}</h2>
          <div className="flex gap-2">
            {([['ikea', t('宜家孔', 'IKEA', 'IKEA'), RectangleVertical], ['square', t('方孔', 'Square', '角穴'), Square], ['round', t('圆孔', 'Round', '丸穴'), Circle]] as const)
              .map(([key, title, Icon]) => <button key={key} aria-pressed={pattern === key} className={toggle(key === pattern)}
                onClick={() => key !== pattern && patch({ pattern: key })}>
                <Icon size={19} strokeWidth={1.7} />{title}
              </button>)}
          </div>
          {pattern === 'round' ? <PegboardRoundFields language={language} marine={marine}
            diameter={spec.diameter} pitch={spec.pitch} onDiameter={diameter => patch({ diameter })} onPitch={pitch => patch({ pitch })} /> : <p className="text-xs font-medium leading-5 text-slate-600">{pattern === 'ikea'
            ? t('竖向长圆孔 5 × 15，中心距 40，错排 20 × 20。', 'Vertical 5 × 15, pitch 40, stagger 20 × 20.', '縦長穴 5 × 15、ピッチ 40、千鳥 20 × 20。')
            : t('10 × 10，四角 R1，横竖中心距 38。', '10 × 10, R1 corners, X/Y pitch 38.', '10 × 10、四隅 R1、縦横ピッチ 38。')}</p>}
          {metalRound && <label className="flex items-start gap-2 text-xs leading-5 text-amber-800">
            <input type="checkbox" className="mt-1" checked={confirmedRound === roundKey} onChange={e => confirmRound(e.target.checked ? roundKey : '')} />
            {t('已核对挂件孔径与中心距，确认按此规格出图。', 'I checked the diameter and pitch against my fittings.', '直径とピッチを確認しました。')}
          </label>}
        </div>
        {!marine && <div ref={mountControls} className="scroll-mt-32 space-y-3 py-5">
          <h2 className="font-bold">{t('安装方式', 'Mounting', '取付方法')}</h2>
          <div className="flex gap-2">
            {visibleMounts.map(key => <button key={key} className={toggle(mount.type === key)} aria-pressed={mount.type === key}
              onClick={() => changeMount(key)}>{mountLabels[key]}</button>)}
          </div>
          {mount.type === 'none' && <p role="alert" className="text-xs text-amber-800">{t('原链接的安装方式暂不可用，请重新选择后出图。', 'Select an available mounting method before exporting.', '出力前に取付方法を選び直してください。')}</p>}
          {mount.type === 'through' && <>
            <p className="text-xs leading-5 text-slate-600">{t(
              `左右各 2 个 Ø${THROUGH_DIAMETER} 通孔，孔心距侧边 ${THROUGH_INSET} mm。膨胀螺丝从正面穿过，适合上下空间紧凑的安装位置。`,
              `Two Ø${THROUGH_DIAMETER} holes on each side, ${THROUGH_INSET} mm from the left and right edges. Front access for tight spaces.`,
              `左右に Ø${THROUGH_DIAMETER} の貫通穴を各 2 個、側端から ${THROUGH_INSET} mm。上下に隙間が少ない場合に正面から固定します。`)}</p>
            <Field label={t('孔心距上下边各 (mm)', 'From top and bottom (mm)', '上下端から (mm)')} min={20} value={mount.offset}
              update={offset => patch({ mount: { ...mount, offset } })} />
          </>}
          {mount.type === 'keyhole' && <>
            <div className="flex items-center gap-3 rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-600">
              <KeyholeDetail />
              <div>
                <strong className="text-slate-900">M6 · {t('入口', 'Entry', '大穴')} Ø{KEYHOLE_M6.head} · {t('槽宽', 'Slot', '溝幅')} {KEYHOLE_M6.neck} mm</strong>
                <p>{t(`左右背框各 2 孔，挂点距上下各 ${HANGER_END} mm，距侧边 ${KEYHOLE_M6.inset} mm。`,
                  `Two per rear rail, ${HANGER_END} mm from each end and ${KEYHOLE_M6.inset} mm from the side.`,
                  `左右の裏枠に各 2 穴、上下から ${HANGER_END} mm、側端から ${KEYHOLE_M6.inset} mm。`)}</p>
              </div>
            </div>
            <p className="text-xs leading-5 text-slate-600">{t('先装墙钉，将大孔对准螺丝头后下移挂住。上下各留至少 10 mm，核对螺丝头和垫片能穿过大孔并卡住窄槽。',
              'Fit wall screws first. Slip the entries over the heads and slide down. Leave ≥10 mm above and below. Check that the heads and washers fit the entries and catch in the slots.',
              '壁に先にねじを取り付け、大穴に通して下にスライドします。上下各 10 mm 以上空け、頭部と座金の寸法を確認してください。')}</p>
            {legacyKeyhole && <p role="status" className="text-xs text-amber-800">{t('旧链接的自定义葫芦孔已按 M6 固定规格重新生成。', 'Legacy custom keyholes were regenerated to the fixed M6 size.', '旧リンクのだるま穴は M6 固定寸法で再生成されました。')}</p>}
          </>}
          {mount.type === 'side' && <>
            <p className="text-xs leading-5 text-slate-600">{t(
              `左右侧框各 2 个 Ø${THROUGH_DIAMETER} 通孔，距上下各 ${HANGER_END} mm，沿框深居中（距正面 ${depth / 2} mm）。螺丝穿过侧框，锁入型材槽内的螺母。`,
              `Two Ø${THROUGH_DIAMETER} holes per side, ${HANGER_END} mm from each end, ${depth / 2} mm from the front. Fasten to the profile slot nuts.`,
              `左右の側枠に各 2 個の Ø${THROUGH_DIAMETER} 貫通穴。上下から ${HANGER_END} mm、前面から ${depth / 2} mm。フレームの溝ナットに固定します。`)}</p>
            <p className="text-xs leading-5 text-amber-800">{t('可穿 M4、M5。Ø6 孔对 M6 没有公称间隙，加工前请用实物试配。', 'Fits M4 and M5. Ø6 has no nominal clearance for M6. Test fit before machining.', 'M4・M5 用。Ø6 は M6 に対し公称すきまがないため、加工前に現物で確認してください。')}</p>
          </>}
        </div>}
      </fieldset>
      <section className="min-w-0 space-y-4 lg:sticky lg:top-4">
        {error && !stepError && <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{error.message}</div>}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
            <div className="flex flex-wrap rounded-lg bg-slate-100 p-1">
              {views.map(([key, name]) => <button key={key} aria-pressed={key === view} onClick={() => setView(key)}
                className={`rounded-md px-3 py-1.5 text-sm font-bold ${key === view ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500'}`}>{name}</button>)}
            </div>
            <div className="text-xs font-medium text-slate-500">{t('单位', 'Unit', '単位')} · mm</div>
          </div>
          {plan ? <>
            <div className="flex items-center justify-center p-2 sm:p-5" style={{ backgroundImage: 'radial-gradient(#d8e1ea 0.8px, transparent 0.8px)', backgroundSize: '16px 16px' }}>
              <div className="w-full max-w-[800px]"><PegboardDiagram plan={plan} view={view} language={language} /></div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-4 px-4 pb-5 text-xs text-slate-600">
              {view !== 'side' && <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-[#254763]"/>{t('挂件孔', 'Pattern', 'パターン穴')} × {plan.holes.length}</span>}
              {!marine && view === 'back' && <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-[#9fb6c8]"/>{t('背框宽度', 'Back rim width', '裏枠の幅')} · {plan.back} mm</span>}
              {mountCount > 0 && <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#d8551a]"/>{t('安装孔', 'Mounts', '取付穴')} × {mountCount}</span>}
            </div>
            <dl className="grid grid-cols-2 gap-4 border-t border-slate-200 bg-slate-50 px-5 py-4 text-xs sm:grid-cols-4">
              {(view === 'side' && mount.type === 'side' ? [
                [t('侧框深度', 'Rail depth', '奥行'), `${plan.depth} mm`],
                [t('侧面通孔', 'Side holes', '側面穴'), `${mountCount} × Ø${THROUGH_DIAMETER}`],
                [t('孔心距正面', 'From front', '前面から'), `${plan.sideHoles[0].x} mm`],
                [t('孔心距底边', 'From bottom', '下端から'), plan.sideHoles.map(p => p.y).join(' / ')],
              ] : view === 'back' && mount.type === 'keyhole' ? [
                [t('入口直径', 'Entry', '大穴径'), `Ø${KEYHOLE_M6.head} mm`],
                [t('窄槽宽度', 'Slot width', '溝幅'), `${KEYHOLE_M6.neck} mm`],
                [t('挂点横向中心距', 'Horizontal pitch', '左右ピッチ'), `${plan.width - 2 * KEYHOLE_M6.inset} mm`],
                [t('挂点纵向中心距', 'Vertical pitch', '上下ピッチ'), `${plan.height - 2 * HANGER_END} mm`],
              ] : [
                [t('面板开料', 'Face blank', '切出し寸法'), `${plan.cutWidth} × ${plan.cutHeight}`],
                [t('单孔尺寸', 'Opening', '穴寸法'), pattern === 'round' ? `Ø${plan.holeWidth}` : `${plan.holeWidth} × ${plan.holeHeight}`],
                [t('同排中心距', 'Row pitch', 'ピッチ'), `${plan.pitch} mm`],
                [t('首孔距成品左 / 下', 'First X / Y, finished', '左・下からの距離'), `${plan.holes[0].x} / ${plan.holes[0].y}`],
              ]).map(([label, value]) => <div key={label}><dt className="text-slate-500">{label}</dt><dd className="mt-1 text-base font-bold tabular-nums">{value}</dd></div>)}
            </dl>
          </> : <div role="alert" className="flex min-h-64 flex-col items-center justify-center gap-3 p-6 text-center text-sm font-medium text-amber-800">
            <TriangleAlert size={24} />{checked.problem}
          </div>}
        </div>
        <div className="space-y-3 px-1 text-xs leading-5 text-slate-600">
          <p>{t('图纸独立下载，不改变原商品配置。DWG 按 1:1 输出，面板切割使用 CUT_ 图层。', 'Separate drawing. Original order unchanged. DWG 1:1, CUT_ layers for the face only.', '注文内容は変わりません。DWG は原寸、面板の加工は CUT_ レイヤーです。')}</p>
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="min-w-[200px] flex-1">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Box size={16}/> {t('面板实体（不含框）', '3D panel without frame', '面板の立体モデル（枠なし）')}
              </h2>
              <p className="mt-1">{t('SketchUp 需要兼容的 STEP 扩展或先转换格式。', 'SketchUp requires a compatible STEP extension or file conversion.', 'SketchUp では対応する STEP 拡張機能または形式変換が必要です。')}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select value={stepFormat} disabled={!!busy} data-testid="peg-step-format"
                aria-label={t('模型扩展名', 'Model file extension', 'モデルの拡張子')}
                onChange={event => setStepFormat(event.target.value as StepFormat)}
                className="h-11 rounded-lg border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-900">
                <option value="step">.step</option><option value="stp">.stp</option>
              </select>
              <NumericActionButton type="button" data-testid="peg-step-export" disabled={disabled} onClick={() => exportFile(stepFormat)}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-40">
                <Download size={16}/> {exportingStep ? t('生成中…', 'Exporting…', '出力中…') : t('导出', 'Export', '出力')} {stepFormat.toUpperCase()}
              </NumericActionButton>
              {exportingStep && <button type="button" className="min-h-11 px-2 font-bold text-blue-700"
                onClick={() => stepRequest.current?.abort()}>{t('取消', 'Cancel', 'キャンセル')}</button>}
            </div>
            {error && stepError && <p role="alert" className="w-full text-sm text-red-800">{error.message}</p>}
          </div>
        </div>
      </section>
    </div>
  </main>;
}
