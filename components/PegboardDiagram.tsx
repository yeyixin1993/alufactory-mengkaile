import React from 'react';
import type { Language } from '../types';
import { HANGER_END, KEYHOLE_M6, THROUGH_DIAMETER, type PegboardPlan } from '../utils/pegboardPlan';

export type PegView = 'front' | 'back' | 'side' | 'cut';

const ink = '#254763', highlight = '#d8551a';
const { head, neck, travel } = KEYHOLE_M6;
const r = head / 2, n = neck / 2, join = Math.sqrt(r * r - n * n);
const keyholePath = `M${-n} ${join}A${r} ${r} 0 1 1 ${n} ${join}V${travel}a${n} ${n} 0 0 1 ${-neck} 0Z`;

/** Readable even at phone size, independent of the scale of the back view. */
export function KeyholeDetail() {
  return <svg aria-hidden="true" className="w-12 shrink-0" viewBox="0 0 24 30">
    <rect x="2" width="20" height="30" rx="1.5" fill="#dbe6ee" />
    <path transform="translate(12 18.5) scale(1 -1)" d={keyholePath} fill={highlight}/>
    <path d="M5 8.5H19 M12 5V12" stroke={ink} strokeDasharray="1 0.6" strokeWidth=".4" />
  </svg>;
}

/** Side holes are drilled in the depth direction's centre plane, never in the face blank. */
function SideDiagram({ plan: p, language }: { plan: PegboardPlan; language: Language }) {
  const labels = language === 'cn' ? ['左侧框', '右侧框'] : language === 'jp' ? ['左側枠', '右側枠'] : ['Left rail', 'Right rail'];
  const top = 70, bottom = 406, scale = (bottom - top) / p.height;
  const depth = p.depth * scale, end = HANGER_END * scale;
  const left = 234, right = 486;
  const radius = THROUGH_DIAMETER * scale / 2;
  return <svg className="w-full" role="img" aria-label={`${labels.join(' / ')} · 4 × Ø${THROUGH_DIAMETER} mm`} viewBox="0 0 720 478"
    fontSize="21" fontWeight="600" fill={ink} textAnchor="middle">
    <path d={`M${left} ${top}H110 M${left} ${bottom}H110 M120 ${top}V${bottom}
      M115 ${top + 5}l10 -10 M115 ${bottom + 5}l10 -10`} fill="none" stroke="#638099" strokeWidth="1.3" />
    <text transform="translate(104 238) rotate(-90)">{p.height}</text>
    {[top, bottom].map((y, i) => <g key={y} transform={`translate(${right} ${y})`}>
      <path transform={i ? 'scale(1 -1)' : undefined} d={`M0 0H115 M0 ${end}H115 M105 0V${end} M100 5l10 -10 M100 ${end + 5}l10 -10`}
        fill="none" stroke="#638099" strokeWidth="1.3" />
      <text x="136" y={(i ? -1 : 1) * end / 2 + 7}>{HANGER_END}</text>
    </g>)}
    {[left, right].map((cx, i) => <g key={cx} transform={`translate(${cx - depth / 2} 0)`}>
      <text x={depth / 2} y="30">{p.depth}</text>
      <path d={`M0 66V38 M${depth} 66V38 M-8 46H${depth + 8} M-4 50l8 -8 M${depth - 4} 50l8 -8`} stroke="#638099" strokeWidth="1.3" />
      <rect y={top} width={depth} height={bottom - top} fill="#e4edf3" stroke={ink} strokeWidth="1.5"/>
      <path d={`M${depth / 2} ${top - 5}V${bottom + 5}`} stroke="#638099" strokeDasharray="8 3 2 3"/>
      {p.sideHoles.map(({ x, y }) => <g key={y} transform={`translate(${x * scale} ${bottom - y * scale})`}>
        <circle r={radius} fill={highlight}/>
        <circle r={Math.max(radius + 3, 4)} fill="none" stroke={highlight} strokeWidth="1.4"/>
      </g>)}
      <text x={depth / 2} y="450">{labels[i]} · 2 × Ø{THROUGH_DIAMETER}</text>
    </g>)}
  </svg>;
}

export default function PegboardDiagram({ plan: p, view, language }: { plan: PegboardPlan; view: PegView; language: Language }) {
  if (view === 'side') return <SideDiagram plan={p} language={language} />;
  const { width: w, height: h, inset, back, mount, radius } = p;
  const cut = view === 'cut', rear = view === 'back';
  const m = cut ? inset : 0;
  const width = w - 2 * m, height = h - 2 * m;
  const k = Math.min(610 / width, 386 / height);
  const x = 380 - width * k / 2, y = 255 - height * k / 2;
  const rim = rear ? back : inset;
  const holePath = p.holes.map(({ x, y }) => {
    const dx = p.holeWidth - 2 * radius, dy = p.holeHeight - 2 * radius;
    const arc = `a${radius} ${radius} 0 0 1`;
    return `M${x - dx / 2} ${y - p.holeHeight / 2}h${dx}${arc} ${radius} ${radius}v${dy}${arc} ${-radius} ${radius}h${-dx}${arc} ${-radius} ${-radius}v${-dy}${arc} ${radius} ${-radius}z`;
  }).join('');
  const dim = (length: number) => <g stroke="#638099" strokeWidth={1.2}>
    <path d={`M0 -6v-30 M${length * k} -6v-30 M0 -28h${length * k} M-4 -24l8 -8 M${length * k - 4} -24l8 -8`} />
    <text x={length * k / 2} y={-36} stroke="none" textAnchor="middle" fill={ink} fontSize={20} fontWeight={600}>{length}</text>
  </g>;
  return <svg className="w-full" role="img" aria-label={`${width} × ${height} mm · ${p.holes.length} × ${p.pattern}`} viewBox="0 0 720 478">
    <g transform={`translate(${x} ${y})`}>{dim(width)}</g>
    <g transform={`translate(${x} ${y + height * k}) rotate(-90)`}>{dim(height)}</g>
    <g transform={`translate(${x - m * k} ${y + (h - m) * k}) scale(${k} ${-k})`}>
      <rect x={m} y={m} width={width} height={height} fill={p.material === 'marine' ? '#f4dfb9' : '#e4edf3'} stroke={ink} strokeWidth={1.5 / k} />
      {!cut && rim > 0 && <path fill={rear ? '#9fb6c8' : ink} fillRule="evenodd"
        d={`M0 0H${w}V${h}H0Z M${rim} ${rim}H${w - rim}V${h - rim}H${rim}Z`} />}
      <g transform={rear ? `translate(${w} 0) scale(-1 1)` : undefined}>
        <path d={holePath} fill={rear ? '#7c95a8' : ink} />
        {p.through.map(({ x, y }) => <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r={THROUGH_DIAMETER / 2} fill={highlight} />
          <circle cx={x} cy={y} r={THROUGH_DIAMETER / 2 + 3 / k} stroke={highlight} fill="none" strokeWidth={1.25 / k} />
        </g>)}
        {rear && mount.type === 'keyhole' && p.keyholes.map(({ x, y }) => <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
          {k < 0.65 && <circle cy={travel / 2} r={8 / k} stroke={highlight} strokeWidth={1.25 / k} fill="none"/>}
          <path d={keyholePath} fill={highlight} />
        </g>)}
      </g>
    </g>
  </svg>;
}
