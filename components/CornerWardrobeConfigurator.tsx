import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, RotateCcw, TriangleAlert } from 'lucide-react';
import { DraftNumberInput, NumericActionButton } from './DraftNumberInput';
import type { Language } from '../types';
import {
  getWardrobeColumnLimit, getWardrobeStorageLayerLimit, MAX_FURNITURE_PROFILE_MM,
  type ParametricTemplatePayload, type WardrobeFrameOption,
} from '../utils/parametricFurniture';
import {
  CORNER_DEFAULTS, CORNER_MIN_DEPTH_MM, CORNER_SEAM_MM, cornerReturnLength, evenlySpacedShelfTops, planCornerWardrobe,
  type CornerWardrobeOptions,
} from '../utils/parametricCornerWardrobe';

const TEXT = {
  cn: {
    right: '右转角', left: '左转角', reset: '恢复示例', layout: '转角方向', plan: '俯视图', main: '主柜', arm: '转角柜',
    length: '总宽', depth: '总进深', height: '总高', mainDepth: '主柜深度', returnDepth: '转角柜深度',
    mainColumns: '主柜列数', returnColumns: '转角柜列数', layers: '中间层数', shelves: '两柜层板顶面高度', bottom: '底板',
    even: '等距分层', frame: '框架方案', top: '顶板', boards: '块内嵌板', supports: '套层板托（含螺丝）', profiles: '根型材',
    note: '两柜各有独立立柱和底框，转角预留 {gap} mm 装配缝。调整层高时，两柜同步变化。',
    details: '两柜均落地，无轮脚。采用开放式设计，转角处未预留柜门退让空间。',
    warning: '全 2020 方案建议高度不超过 1500 mm。当前柜高超出建议值，可选加宽立柱方案。',
    generate: '生成 L 型八百库并进入设计器', dimensions: '请检查外包尺寸及两柜深度。',
    return: '总进深需容纳主柜和转角柜，内角开口与转角柜长度至少各留 180 mm。',
    columns: '列宽不足，请减少列数或增加柜体尺寸。', levels: '高度需从低到高排列，底框、各层和顶板之间至少相隔 80 mm。',
    board_size: '单块层板超出板材规格，请增加列数或缩小柜深。', invalid: '当前尺寸无法组成完整的层板框架，请调整尺寸或列数。',
  },
  en: {
    right: 'Right return', left: 'Left return', reset: 'Reset example', layout: 'Return side', plan: 'Plan view', main: 'Main', arm: 'Return',
    length: 'Overall width', depth: 'Overall depth', height: 'Height', mainDepth: 'Main depth', returnDepth: 'Return depth',
    mainColumns: 'Main bays', returnColumns: 'Return bays', layers: 'Middle levels', shelves: 'Shared shelf top heights', bottom: 'Base',
    even: 'Space evenly', frame: 'Frame', top: 'Top', boards: 'inset boards', supports: 'support kits with screws', profiles: 'profiles',
    note: 'Each unit has its own posts and base frame. A {gap} mm seam separates the units. Top boards follow the overall height.',
    details: 'Floor-standing open shelving without wheels or feet. No door clearance at the corner.',
    warning: 'This exceeds the recommended 1500 mm height for all-2020 frames. Consider wider posts.',
    generate: 'Open L-shaped wardrobe in designer', dimensions: 'Check the outside dimensions and both cabinet depths.',
    return: 'Allow at least 180 mm each for the inside opening and the return length.',
    columns: 'Reduce the bay count or use a larger cabinet.', levels: 'Enter increasing heights with at least 80 mm between the base, shelves and top.',
    board_size: 'A board exceeds stock size. Add bays or reduce depth.', invalid: 'A shelf has no complete frame. Adjust the dimensions or number of bays.',
  },
  jp: {
    right: '右コーナー', left: '左コーナー', reset: '初期値に戻す', layout: '向き', plan: '平面図', main: '主棚', arm: '側棚',
    length: '全幅', depth: '全奥行', height: '高さ', mainDepth: '主棚の奥行', returnDepth: '側棚の奥行',
    mainColumns: '主棚の列数', returnColumns: '側棚の列数', layers: '中間段数', shelves: '共通の棚板上面の高さ', bottom: '底板',
    even: '均等に配置', frame: 'フレーム構成', top: '天板', boards: '枚の棚板', supports: '組の棚受け（ねじ付）', profiles: '本の形材',
    note: '両方の棚に独立した支柱と底枠があり、接合部には {gap} mm の隙間があります。天板は全高に合わせます。',
    details: 'キャスター・脚のないオープン棚です。コーナーの扉用スペースは含みません。',
    warning: '全2020の推奨高さ1500 mmを超えています。幅広の支柱をご検討ください。',
    generate: 'L型収納を3Dデザイナーで開く', dimensions: '外寸と両方の棚の奥行を確認してください。',
    return: '内側の開口と側棚の長さは、それぞれ180 mm以上必要です。',
    columns: '列数を減らすか、棚のサイズを大きくしてください。', levels: '底枠・各棚板・天板の間を80 mm以上空け、低い順に入力してください。',
    board_size: '棚板が規格を超えています。列数を増やすか奥行を小さくしてください。', invalid: '棚枠が成立しません。寸法または列数を調整してください。',
  },
};

function PlanView({ options: o, language }: { options: CornerWardrobeOptions; language: Language }) {
  const t = TEXT[language];
  const scale = Math.min(250 / o.length, 172 / o.depth);
  const w = o.length * scale, h = o.depth * scale, a = o.mainDepth * scale, b = o.returnDepth * scale;
  const x = (314 - w) / 2, y = 30 + (172 - h) / 2;
  const start = o.side === 'right' ? x + w - b : x;
  const arm = cornerReturnLength(o);
  const d = Math.max(0, arm * scale);
  const mark = y + h - d;
  return <svg viewBox="0 0 328 220" className="mx-auto w-full max-w-sm" role="img" aria-label={t.plan + ' · ' + t[o.side] + ' · ' + o.length + ' × ' + o.depth + ' mm'} data-testid="corner-plan">
    <g fill="none" stroke="#94a3b8" strokeWidth="1">
      <path d={`M${x} ${y-6}v-6 M${x} ${y-9}h${w} M${x+w} ${y-6}v-6 M${x+w+6} ${y}h6 M${x+w+9} ${y}v${h} M${x+w+6} ${y+h}h6`}/>
    </g>
    <g fontSize="11" fontWeight="700" textAnchor="middle" fill="#475569">
      <text x={x + w / 2} y={y - 14}>{o.length} mm</text>
      <text transform={`translate(${x+w+22} ${y+h/2}) rotate(90)`}>{o.depth} mm</text>
    </g>
    <rect x={x} y={y} width={w} height={a} fill="#dbeafe" stroke="#2563eb" strokeWidth="1.5" />
    <rect x={start} y={mark} width={b} height={d} fill="#ccfbf1" stroke="#0f766e" strokeWidth="1.5" />
    {Array.from({ length: o.mainColumns - 1 }, (_, i) => <path key={i} d={`M${x+w*(i+1)/o.mainColumns} ${y}v${a}`} stroke="#60a5fa" strokeDasharray="3 2"/>)}
    {Array.from({ length: o.returnColumns - 1 }, (_, i) => <path key={i} d={`M${start} ${mark+d*(i+1)/o.returnColumns}h${b}`} stroke="#14b8a6" strokeDasharray="3 2"/>)}
    <g textAnchor="middle" fontSize="12" fontWeight="800" stroke="white" strokeWidth="3" paintOrder="stroke">
      <text x={x + w / 2} y={y + a / 2 + 4} fill="#1e40af">A</text>
      <text x={start + b / 2} y={mark + d / 2 + 4} fill="#115e59">B</text>
    </g>
  </svg>;
}

export default function CornerWardrobeConfigurator({ language, onGenerate }: {
  language: Language; onGenerate: (payload: ParametricTemplatePayload) => void;
}) {
  const [o, setOptions] = useState(CORNER_DEFAULTS);
  const [resetKey, setResetKey] = useState(0);
  const t = TEXT[language];
  const plan = useMemo(() => planCornerWardrobe(o), [o]);
  const arm = cornerReturnLength(o);
  const thickness = o.frame === '3030' ? 18 : 12;
  const update = (change: Partial<CornerWardrobeOptions>) => setOptions(previous => {
    const next = { ...previous, ...change };
    if (change.frame || change.height) {
      const evenlySpaced = evenlySpacedShelfTops(previous.height, previous.shelfTops.length, previous.frame);
      if (previous.shelfTops.every((top, i) => top === evenlySpaced[i])) {
        next.shelfTops = evenlySpacedShelfTops(next.height, next.shelfTops.length, next.frame);
      }
    }
    return next;
  });
  const distribute = (count: number) => update({ shelfTops: evenlySpacedShelfTops(o.height, count, o.frame) });
  const field = (key: string, label: string, value: number, min: number, max: number, change: (n: number) => void, mm = true) =>
    <label key={key} className="block min-w-0">
      <span className="mb-1.5 block text-xs font-bold text-slate-600">{label}{mm && ' (mm)'}</span>
      <DraftNumberInput data-testid={'corner-' + key} value={value} min={min} max={max}
        onChange={e => change(Number(e.target.value))}
        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-bold tabular-nums text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"/>
    </label>;
  const summary = plan.payload?.summary;
  return <div key={resetKey} className="space-y-4" data-numeric-scope data-testid="wardrobe-corner-config">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div role="group" aria-label={t.layout} className="inline-flex rounded-xl bg-slate-100 p-1">
        {(['left','right'] as const).map(side => <button type="button" key={side} aria-pressed={o.side === side} data-testid={'corner-' + side}
          onClick={() => update({ side })} className={`rounded-lg px-4 py-2 text-xs font-bold ${o.side === side ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500'}`}>{t[side]}</button>)}
      </div>
      <button type="button" data-testid="corner-reset" onClick={() => { setOptions(CORNER_DEFAULTS); setResetKey(k => k + 1); }} className="flex items-center gap-1.5 text-xs font-bold text-blue-700"><RotateCcw className="h-3.5 w-3.5"/>{t.reset}</button>
    </div>
    <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.2fr)]">
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-600"><span>{t.plan}</span><span>{o.length} × {o.depth} × {o.height} mm</span></div>
        {arm > 0 && o.returnDepth < o.length ? <PlanView options={o} language={language}/> : <div className="py-8 text-sm text-amber-800">{t.return}</div>}
        <div className="space-y-1.5 text-xs font-bold tabular-nums">
          <div className="flex justify-between text-blue-800"><span>A · {t.main}</span><span>{o.length} × {o.mainDepth} mm</span></div>
          <div className="flex justify-between text-teal-800"><span>B · {t.arm}</span><span>{arm > 0 ? arm : '—'} × {o.returnDepth} mm</span></div>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-slate-500">{t.note.replace('{gap}', String(CORNER_SEAM_MM))}</p>
      </div>
      <div className="space-y-4">
        <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">{t.frame}</span>
          <select data-testid="corner-frame" value={o.frame} onChange={e => update({ frame: e.target.value as WardrobeFrameOption })} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-bold text-slate-900">
            {(['2020','2040_2020','2047_2020','3030'] as const).map(frame => <option value={frame} key={frame}>{frame.replace('_',' + ')} · {frame === '3030' ? 18 : 12} mm</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {(['length','depth','height','mainDepth','returnDepth'] as const).map(key => field(key, t[key], o[key], CORNER_MIN_DEPTH_MM, MAX_FURNITURE_PROFILE_MM, n => update({ [key]: n })))}
          {field('layers', t.layers, o.shelfTops.length, 0, getWardrobeStorageLayerLimit(o.height), distribute, false)}
        </div>
        <div className="grid grid-cols-2 gap-3">
          {field('mainColumns', t.mainColumns, o.mainColumns, 1, getWardrobeColumnLimit(o.length, o.frame), n => update({ mainColumns: n }), false)}
          {field('returnColumns', t.returnColumns, o.returnColumns, 1, getWardrobeColumnLimit(arm, o.frame), n => update({ returnColumns: n }), false)}
        </div>
      </div>
    </div>
    <div className="rounded-2xl border border-slate-200 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-slate-800">
        <span>{t.shelves} · mm</span>{o.shelfTops.length > 0 && <button type="button" data-testid="corner-even" className="text-xs text-blue-700" onClick={() => distribute(o.shelfTops.length)}>{t.even}</button>}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="text-xs font-bold text-slate-500">{t.bottom}<div className="mt-2.5 text-base tabular-nums text-slate-700">{o.frame === '3030' ? 30 : 20}</div></div>
        {o.shelfTops.map((value, i) => field('level-' + i, String(i+1), value, 1, MAX_FURNITURE_PROFILE_MM, n => update({ shelfTops: o.shelfTops.map((v, j) => j === i ? n : v) }), false))}
        <div className="text-xs font-bold text-slate-500">{t.top}<div className="mt-2.5 text-base tabular-nums text-slate-700">{o.height}</div></div>
      </div>
    </div>
    {o.frame === '2020' && o.height > 1500 && <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-bold leading-relaxed text-amber-900"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0"/>{t.warning}</div>}
    {summary && <div data-testid="corner-summary" className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-blue-50 px-4 py-3 text-sm font-bold text-blue-900">
      <span className="flex items-center gap-1"><Check className="h-4 w-4"/>{summary.profileCount} {t.profiles}</span><span>{summary.shelfBoardCount} {t.boards} · {thickness} mm</span><span>{summary.boardShelfSupportCount} {t.supports}</span>
    </div>}
    {plan.error && <p role="alert" data-testid="corner-error" className="rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{plan.error === 'frame' ? t.invalid : t[plan.error]}</p>}
    <p className="text-xs leading-relaxed text-slate-500">{t.details}</p>
    <NumericActionButton type="button" data-testid="corner-generate" disabled={!plan.payload} onClick={() => { if (plan.payload) onGenerate(plan.payload); }}
      className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-5 py-4 text-sm font-black text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40">{t.generate}<ArrowRight className="h-4 w-4"/></NumericActionButton>
  </div>;
}
