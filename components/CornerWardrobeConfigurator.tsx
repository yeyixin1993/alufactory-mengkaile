import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, RotateCcw, TriangleAlert } from 'lucide-react';
import { Euler, MathUtils, Vector3 } from 'three';
import { DraftNumberInput, NumericActionButton } from './DraftNumberInput';
import WardrobeEdgeToggle from './WardrobeEdgeToggle';
import type { Language } from '../types';
import {
  getWardrobeColumnLimit, getWardrobeStorageLayerLimit, MAX_FURNITURE_PROFILE_MM,
  type ParametricTemplatePayload, type WardrobeFrameOption,
} from '../utils/parametricFurniture';
import {
  CORNER_DEFAULTS, CORNER_MIN_DEPTH_MM, cornerReturnLength, evenlySpacedShelfTops, planCornerWardrobe,
  type CornerWardrobeOptions,
} from '../utils/parametricCornerWardrobe';

const TEXT = {
  cn: {
    right: '右转角', left: '左转角', reset: '恢复示例', layout: '转角方向', plan: '框架俯视图', main: '主段', arm: '转角延伸段',
    length: '总宽', depth: '总进深', height: '总高', mainDepth: '主段深度', returnDepth: '转角段深度',
    mainColumns: '主段列数', returnColumns: '转角段列数', layers: '中间层数', shelves: '层板顶面高度', bottom: '底板',
    even: '等距分层', frame: '框架方案', top: '顶板', boards: '块内嵌板', supports: '套层板托（含螺丝）', profiles: '根型材',
    shared: '共用横梁', joint: '内角接点', post: '立柱',
    note: '转角处共用横梁和外侧立柱，内角纵梁通过沉头孔和端面攻丝连接。',
    note3030: '转角处共用横梁和内外侧立柱，横梁用 1 号角码固定。',
    details: '开放式柜体直接落地，无轮脚。',
    warning: '全 2020 方案建议高度不超过 1500 mm。当前柜高超出建议值，可选加宽立柱方案。',
    generate: '生成 L 型八百库并进入设计器', dimensions: '请检查柜体外包尺寸、主段深度和转角段深度。',
    return: '内角开口宽度和转角延伸长度至少各留 180 mm。',
    columns: '列宽不足，请减少列数或增加柜体尺寸。', levels: '高度需从低到高排列，底框、各层和顶板之间至少相隔 80 mm。',
    board_size: '单块层板超出板材规格，请增加列数或缩小柜深。', invalid: '当前尺寸无法组成完整的层板框架，请调整尺寸或列数。',
  },
  en: {
    right: 'Right return', left: 'Left return', reset: 'Reset example', layout: 'Return side', plan: 'Frame plan', main: 'Main run', arm: 'Return extension',
    length: 'Overall width', depth: 'Overall depth', height: 'Height', mainDepth: 'Main depth', returnDepth: 'Return depth',
    mainColumns: 'Main bays', returnColumns: 'Return bays', layers: 'Middle levels', shelves: 'Shared shelf top heights', bottom: 'Base',
    even: 'Space evenly', frame: 'Frame', top: 'Top', boards: 'inset boards', supports: 'support kits with screws', profiles: 'profiles',
    shared: 'Shared rail', joint: 'Inside corner', post: 'Post',
    note: 'The corner shares a rail and an outer post. A screw through the countersunk hole threads into the end of the inner return rail.',
    note3030: 'The corner shares a rail and both corner posts. No. 1 brackets secure the rails.',
    details: 'Floor-standing open shelving without wheels or feet.',
    warning: 'This exceeds the recommended 1500 mm height for all-2020 frames. Consider wider posts.',
    generate: 'Open L-shaped wardrobe in designer', dimensions: 'Check the outside dimensions and the depth of each run.',
    return: 'Allow at least 180 mm each for the inside opening and the return length.',
    columns: 'Reduce the bay count or use a larger cabinet.', levels: 'Enter increasing heights with at least 80 mm between the base, shelves and top.',
    board_size: 'A board exceeds stock size. Add bays or reduce depth.', invalid: 'A shelf has no complete frame. Adjust the dimensions or number of bays.',
  },
  jp: {
    right: '右コーナー', left: '左コーナー', reset: '初期値に戻す', layout: '向き', plan: 'フレーム平面図', main: '正面部', arm: '側面延長部',
    length: '全幅', depth: '全奥行', height: '高さ', mainDepth: '正面部の奥行', returnDepth: '側面部の奥行',
    mainColumns: '正面部の列数', returnColumns: '側面部の列数', layers: '中間段数', shelves: '共通の棚板上面の高さ', bottom: '底板',
    even: '均等に配置', frame: 'フレーム構成', top: '天板', boards: '枚の棚板', supports: '組の棚受け（ねじ付）', profiles: '本の形材',
    shared: '共用の横桟', joint: '内角の接合部', post: '支柱',
    note: 'コーナーで横桟と外側の支柱を共用し、内側の縦桟は座ぐり穴と端面タップで接合します。',
    note3030: 'コーナーで横桟と内外の支柱を共用し、1号ブラケットで固定します。',
    details: 'キャスター・脚のないオープン棚です。',
    warning: '全2020の推奨高さ1500 mmを超えています。幅広の支柱をご検討ください。',
    generate: 'L型収納を3Dデザイナーで開く', dimensions: '外寸と正面部・側面部の奥行を確認してください。',
    return: '内側の開口と側面延長部の長さは、それぞれ180 mm以上必要です。',
    columns: '列数を減らすか、棚のサイズを大きくしてください。', levels: '底枠・各棚板・天板の間を80 mm以上空け、低い順に入力してください。',
    board_size: '棚板が規格を超えています。列数を増やすか奥行を小さくしてください。', invalid: '棚枠が成立しません。寸法または列数を調整してください。',
  },
};

function PlanView({ options: o, language, items }: {
  options: CornerWardrobeOptions; language: Language; items: ParametricTemplatePayload['items'];
}) {
  const t = TEXT[language];
  const scale = Math.min(250 / o.length, 172 / o.depth);
  const w = o.length * scale, h = o.depth * scale, a = o.mainDepth * scale, b = o.returnDepth * scale;
  const x = (314 - w) / 2, y = 30 + (172 - h) / 2;
  const start = o.side === 'right' ? x + w - b : x;
  const size = o.frame === '3030' ? 30 : 20;
  const inset = size * scale / 2;
  const jointX = o.side === 'right' ? start + inset : start + b - inset;
  const jointY = y + a - inset;
  const rails: React.ReactNode[] = [], posts: React.ReactNode[] = [];
  // Project the generated frame so the preview follows actual divider stations
  // and only shows a post when the selected joint really has one.
  for (const item of items) {
    if (item.kind !== 'profile' || !item.length) continue;
    const [px, py, pz] = item.position;
    const cx = x + w / 2 + px * scale, cy = y + h / 2 + pz * scale;
    const angles = item.rotation.map(MathUtils.degToRad) as [number, number, number];
    const axis = new Vector3(1, 0, 0).applyEuler(new Euler(...angles));
    if (Math.abs(axis.y) > 0.99) {
      const r = Math.max(2, Math.min(4, inset + 1.5));
      posts.push(<rect key={item.id} x={cx-r} y={cy-r} width={2*r} height={2*r} rx="0.8" />);
    } else if (py === o.height - size / 2) {
      const dx = axis.x * item.length * scale / 2, dy = axis.z * item.length * scale / 2;
      rails.push(<line key={item.id} x1={cx-dx} y1={cy-dy} x2={cx+dx} y2={cy+dy}/>);
    }
  }
  return <>
  <svg viewBox="0 0 328 220" className="mx-auto w-full max-w-sm" role="img" aria-label={t.plan + ' · ' + t[o.side] + ' · ' + o.length + ' × ' + o.depth + ' mm'} data-testid="corner-plan">
    <g fill="none" stroke="#94a3b8" strokeWidth="1">
      <path d={`M${x} ${y-6}v-6 M${x} ${y-9}h${w} M${x+w} ${y-6}v-6 M${x+w+6} ${y}h6 M${x+w+9} ${y}v${h} M${x+w+6} ${y+h}h6`}/>
    </g>
    <g fontSize="11" fontWeight="700" textAnchor="middle" fill="#475569">
      <text x={x + w / 2} y={y - 14}>{o.length} mm</text>
      <text transform={`translate(${x+w+22} ${y+h/2}) rotate(90)`}>{o.depth} mm</text>
    </g>
    <path d={`M${x} ${y}h${w}v${a}H${start+b}V${y+h}h${-b}V${y+a}H${x}Z`} fill="var(--brand-hex-100)"/>
    <g stroke="var(--brand-hex-600)" strokeWidth={Math.max(1.6, 2 * inset)}>{rails}</g>
    <line data-testid="corner-shared-rail" x1={start+inset} x2={start+b-inset} y1={jointY} y2={jointY}
      stroke="#0d9488" strokeWidth={Math.max(3.5, 2 * inset)}/>
    <g data-testid="corner-posts" fill="var(--brand-hex-950)">{posts}</g>
    <circle data-testid="corner-inner-joint" cx={jointX} cy={jointY} r={Math.max(5, inset + 3)} fill="none" stroke="#0f766e" strokeWidth="1.8"/>
  </svg>
  <div className="mb-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs font-semibold text-slate-600">
    <span className="inline-flex items-center gap-1.5"><i className="h-1 w-4 bg-teal-600"/>{t.shared}</span>
    <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full border-2 border-teal-700"/>{t.joint}</span>
    <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-blue-950"/>{t.post}</span>
  </div>
  </>;
}

export default function CornerWardrobeConfigurator({ language, onGenerate, estimatePayload }: {
  language: Language;
  onGenerate: (payload: ParametricTemplatePayload) => void;
  estimatePayload?: (payload: ParametricTemplatePayload) => number | null;
}) {
  const [o, setOptions] = useState(CORNER_DEFAULTS);
  const [resetKey, setResetKey] = useState(0);
  const t = TEXT[language];
  const plan = useMemo(() => planCornerWardrobe(o), [o]);
  const estimatedPrice = useMemo(
    () => (plan.payload && estimatePayload ? estimatePayload(plan.payload) : null),
    [plan.payload, estimatePayload],
  );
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
        {plan.payload && <PlanView options={o} language={language} items={plan.payload.items}/>}
        <div className="space-y-1.5 border-t border-slate-200 pt-3 text-xs font-bold tabular-nums text-slate-700">
          <div className="flex flex-wrap justify-between gap-x-1"><span>{t.main}</span><span>{o.length} × {o.mainDepth} mm</span></div>
          <div className="flex flex-wrap justify-between gap-x-1"><span>{t.arm}</span><span>{arm > 0 ? arm : '—'} × {o.returnDepth} mm</span></div>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-slate-600">{o.frame === '3030' ? t.note3030 : t.note}</p>
      </div>
      <div className="space-y-4">
        <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">{t.frame}</span>
          <select data-testid="corner-frame" value={o.frame} onChange={e => update({ frame: e.target.value as WardrobeFrameOption })} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-bold text-slate-900">
            {(['2020','2040_2020','2047_2020','3030'] as const).map(frame => <option value={frame} key={frame}>{frame.replace('_',' + ')} · {frame === '3030' ? 18 : 12} mm</option>)}
          </select>
        </label>
        {o.frame === '2040_2020' && (
          <WardrobeEdgeToggle language={language} value={o.edgeOption} testId="corner-2040-edge"
            onChange={edgeOption => update({ edgeOption })} />
        )}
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
    {summary && <div data-testid="corner-summary" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl bg-blue-50 px-4 py-3 text-sm font-bold text-blue-900">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="flex items-center gap-1"><Check className="h-4 w-4"/>{summary.profileCount} {t.profiles}</span><span>{summary.shelfBoardCount} {t.boards} · {thickness} mm</span><span>{summary.boardShelfSupportCount} {t.supports}</span>
      </div>
      {estimatedPrice !== null && (
        <span data-testid="corner-estimated-price" className="rounded-lg bg-white px-3 py-1 text-base font-black text-blue-700 shadow-sm">
          {language === 'cn' ? `预估材料总价 ¥${estimatedPrice.toFixed(1)}` : language === 'jp' ? `概算材料費 ¥${estimatedPrice.toFixed(1)}` : `Est. parts ¥${estimatedPrice.toFixed(1)}`}
        </span>
      )}
    </div>}
    {plan.error && <p role="alert" data-testid="corner-error" className="rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{plan.error === 'frame' ? t.invalid : t[plan.error]}</p>}
    <p className="text-xs leading-relaxed text-slate-500">{t.details}</p>
    <NumericActionButton type="button" data-testid="corner-generate" disabled={!plan.payload} onClick={() => { if (plan.payload) onGenerate(plan.payload); }}
      className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-5 py-4 text-sm font-black text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40">{t.generate}<ArrowRight className="h-4 w-4"/></NumericActionButton>
  </div>;
}
