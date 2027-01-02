import React from 'react';
import { ProductType, type CartItem, type Language } from '../types';
import { cartPegboardSpec, isMarineBoardItem } from '../utils/cartBoards';
import { buildPegboardGrid, buildPegboardPlan, PEG_IKEA, PEG_EDGE } from '../utils/pegboardPlan';
import { pegPatternLabel } from './PegboardProductOptions';
import PegboardDiagram from './PegboardDiagram';
import { boardCutoutContours, boardCutoutNotes } from '../utils/boardCutouts';

export function pegboardHoleLabel(item: CartItem, language: Language): string {
  return item.config?.pegHolePatternName || pegPatternLabel(cartPegboardSpec(item), language);
}

/** Show only the installation holes explicitly selected for this order. */
function CartBoardDiagram({ item, language }: { item: CartItem; language: Language }) {
  const cfg = item.config || {};
  const isDoor = item.product.type === ProductType.CABINET_DOOR || cfg.cabinetDoor === true;
  if (item.product.type === ProductType.PEGBOARD && !isDoor) {
    try {
      const plan = buildPegboardPlan(cartPegboardSpec(item));
      if (plan.mount.type === 'side') return <div className="grid grid-cols-2 items-center">
        <PegboardDiagram plan={plan} view="front" language={language} />
        <PegboardDiagram plan={plan} view="side" language={language} />
      </div>;
      return <PegboardDiagram plan={plan} view={plan.mount.type === 'keyhole' ? 'back' : 'front'} language={language} />;
    } catch {
      // Older orders may not meet today's dimensions. Do not fabricate a hole layout.
      return <p className="text-xs text-slate-600">{{
        cn: '原订单规格超出当前预览范围，请按原单核对孔位。',
        en: 'Preview unavailable. Check the original order for the hole layout.',
        jp: 'プレビュー対象外です。元の注文で穴位置をご確認ください。',
      }[language]}</p>;
    }
  }

  const marine = isMarineBoardItem(item) || cfg.doorMaterial === 'marine';
  const size = (value: number) => Math.max(1, marine ? Math.round(value || 0) : Number(value || 0));
  const w = size(cfg.width), h = size(cfg.height);
  const scale = Math.min(230 / w, 145 / h);
  const rw = w * scale, rh = h * scale;
  const rx = 30 + (230 - rw) / 2, ry = 15 + (145 - rh) / 2;
  const pegDoor = isDoor && (item.product.type === ProductType.PEGBOARD || cfg.doorMaterial === 'pegboard' || cfg.doorPanelType === 'pegboard');
  const slots = pegDoor ? buildPegboardGrid(w, h, PEG_IKEA.width, PEG_IKEA.height, PEG_IKEA.pitch, PEG_EDGE, true) : [];
  if (marine && cfg.boardCutouts) {
    const contours = boardCutoutContours(w, h, cfg.boardCutouts);
    if (!contours) return <p className="text-xs text-red-700">{{cn:'切口记录无效，请核对原图。',en:'Invalid cutout data. Check the original drawing.',jp:'切欠きデータに誤りがあります。元図を確認してください。'}[language]}</p>;
    const path = [contours.outline, ...contours.cutouts].map(loop => 'M' + loop.map(([x,y]) =>
      [rx + rw / 2 + x * scale, ry + rh / 2 + y * scale].join(',')).join('L') + 'Z').join(' ');
    return <figure className="text-xs leading-5 text-slate-800" data-testid="board-post-cutouts">
      <svg viewBox="0 0 320 180" className="w-full h-auto">
        <path d={path} fill="#fff" fillRule="evenodd" stroke="#334155" strokeWidth="1" />
        <text x="145" y="11" fontSize="10" textAnchor="middle">{{cn:'后',en:'Back',jp:'奥'}[language]}</text>
        <text x="145" y="174" fontSize="10" textAnchor="middle">{{cn:'前',en:'Front',jp:'手前'}[language]} · {w} mm</text>
        <text x="14" y="92" fontSize="10" transform="rotate(-90 14 92)" textAnchor="middle">{h} mm</text>
      </svg>
      <figcaption>{boardCutoutNotes(cfg.boardCutouts, language).map(note => <p key={note}>{note}</p>)}</figcaption>
    </figure>;
  }
  const doorOverlayShort = isDoor
    ? cfg.doorOverlay === 'half'
      ? ({ cn: '半盖', en: 'Half overlay', jp: '半かぶせ' }[language])
      : cfg.doorOverlay === 'inset'
        ? ({ cn: '大弯(内嵌)', en: 'Inset', jp: 'インセット' }[language])
        : ({ cn: '全盖', en: 'Full overlay', jp: '全かぶせ' }[language])
    : '';
  const doorOpenShort = isDoor
    ? cfg.openingSide === 'right'
      ? ({ cn: '右开', en: 'Right open', jp: '右開き' }[language])
      : ({ cn: '左开', en: 'Left open', jp: '左開き' }[language])
    : '';
  return <svg viewBox="0 0 320 180" className="w-full h-auto">
    <rect x={rx} y={ry} width={rw} height={rh} fill="#fff" stroke="#334155" strokeWidth="2" rx="4" />
    {pegDoor && <g transform={`translate(${rx} ${ry + rh}) scale(${scale} ${-scale})`} fill="#64748b">
      {slots.map(({ x, y }) => <rect key={`${x}-${y}`} x={x - PEG_IKEA.width / 2} y={y - PEG_IKEA.height / 2}
        width={PEG_IKEA.width} height={PEG_IKEA.height} rx={PEG_IKEA.width / 2} />)}
    </g>}
    {isDoor && <>
      {Array.isArray(cfg.hingePositions) && cfg.hingePositions.map((hp: number, i: number) => {
        const hy = ry + Math.max(0, Math.min(h, Number(hp || 0))) * scale;
        return <rect key={i} x={cfg.openingSide === 'left' ? rx : rx + rw - 6} y={hy - 3} width="6" height="6" fill="#ef4444" rx="1" />;
      })}
      <rect x={cfg.openingSide === 'left' ? rx + rw - 8 : rx - 4} y={ry + rh / 2 - 14} width="8" height="28" fill="var(--brand-hex-600)" rx="2" />
    </>}
    <text x="145" y="174" fontSize="10" fill="#334155" textAnchor="middle">
      W {w}mm{isDoor ? ` · ${doorOverlayShort} · ${doorOpenShort}` : ''}
    </text>
    <text x="12" y="92" fontSize="10" fill="#334155" transform="rotate(-90 12 92)" textAnchor="middle">H {h}mm</text>
  </svg>;
}

export default React.memo(CartBoardDiagram);
