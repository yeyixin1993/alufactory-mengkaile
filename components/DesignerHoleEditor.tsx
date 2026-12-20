import React from 'react';
import { Trash2 } from 'lucide-react';
import { MANUAL_HOLE_TYPES, type ManualHoleType, type DrillHole, type HoleType, type Language, type ProfileSide, type ThreadSize } from '../types';
import { getHolePhysicalGrooveIndex, getProfileGrooveCount, physicalGrooveToDisplay, profileSectionCenters } from '../utils/profileMachining';
import { describeCustomHole, holeFaceDimensions } from '../utils/customHole';
import { stepHoleIssue } from '../utils/stepGeometry';
import { DraftNumberInput } from './DraftNumberInput';

type Props = {
  language: Language;
  hole: DrillHole;
  variantId: string;
  length: number;
  onChange: (hole: DrillHole) => void;
  onDelete: () => void;
};

const holeTypes = {
  custom: { cn: '自定义孔', en: 'Custom', jp: 'カスタム穴' },
  through: { cn: '通孔', en: 'Through', jp: '貫通穴' },
  countersunk: { cn: '沉头孔', en: 'Recessed', jp: '座ぐり穴' },
  threaded: { cn: '螺纹孔', en: 'Threaded', jp: 'ねじ穴' },
};
export const holeTypeName = (type: HoleType, language: Language) => holeTypes[type][language];
const field = 'mt-1 min-h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 text-sm font-semibold text-slate-800 aria-invalid:border-red-500';

function section(variantId: string, side: ProfileSide) {
  const { span } = holeFaceDimensions(variantId, side);
  const count = Math.max(1, getProfileGrooveCount(variantId, side));
  return { centers: profileSectionCenters(span, count, variantId) };
}

// Keep the original slot for older catalog holes until the face is changed.
export function holeOffset(hole: DrillHole, variantId: string) {
  return hole.offsetMm ?? section(variantId, hole.side).centers[getHolePhysicalGrooveIndex(hole, variantId)];
}

export function DesignerHoleEditor({ language, hole, variantId, length, onChange, onDelete }: Props) {
  const tr = (cn: string, en: string, jp: string) => language === 'cn' ? cn : language === 'jp' ? jp : en;
  if (hole.type === 'custom') return <ImportedCustomHole hole={hole} length={length} language={language} onDelete={onDelete} />;
  const { span, thickness } = holeFaceDimensions(variantId, hole.side);
  const offset = holeOffset(hole, variantId);
  const issue = stepHoleIssue(hole, variantId, length);
  const change = (patch: Partial<DrillHole>) => onChange({ ...hole, ...patch });
  const place = (side: ProfileSide, offsetMm: number) => {
    const { centers } = section(variantId, side);
    const slot = centers.reduce((best, value, index) =>
      Math.abs(value - offsetMm) < Math.abs(centers[best] - offsetMm) ? index : best, 0);
    change({ side, offsetMm, physicalGrooveIndex: slot, grooveIndex: physicalGrooveToDisplay(side, slot, centers.length) });
  };
  const changeType = (type: ManualHoleType) => {
    if (!MANUAL_HOLE_TYPES.includes(type) || hole.type === type) return;
    change({
      type, threadSize: type === 'threaded' ? hole.threadSize : undefined,
      depthMm: type === 'through' ? undefined : hole.depthMm,
      headType: type === 'countersunk' ? 'cone' : undefined,
      headDiameterMm: undefined, headDepthMm: undefined,
    });
  };
  const fromRight = (value: number) => Number((length - value).toFixed(6));
  return <div data-testid="designer-hole-editor" className="min-w-0 space-y-2 text-xs text-slate-600">
    <div className="flex items-center justify-between gap-2">
      <b className="text-slate-700">{tr('孔位与尺寸','Hole geometry','穴位置・寸法')} · mm</b>
      <button type="button" onClick={onDelete} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 font-bold text-red-600 hover:bg-red-50">
        <Trash2 size={14}/>{tr('删除此孔','Delete hole','穴を削除')}
      </button>
    </div>
    <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(118px,100%),1fr))]">
      <label>{tr('进孔面','Entry face','入口面')}
        <select className={field} value={hole.side} onChange={e=>place(e.target.value as ProfileSide, offset)}>
          {['A','B','C','D'].map(side=><option key={side}>{side}</option>)}
        </select>
      </label>
      <label>{tr('孔型','Hole type','穴種別')}
        <select className={field} value={hole.type} onChange={e=>changeType(e.target.value as ManualHoleType)}>
          {MANUAL_HOLE_TYPES.map(type=><option key={type} value={type}>{holeTypeName(type,language)}</option>)}
        </select>
      </label>
      {hole.type === 'threaded' && <label>{tr('螺纹规格','Thread','ねじサイズ')}
        <select className={field} value={hole.threadSize ?? ''} onChange={e=>change({threadSize:e.target.value as ThreadSize})}>
          <option value="" disabled>{tr('请选择','Select','選択')}</option>
          {['M3','M4','M5','M6','M8'].map(size=><option key={size}>{size}</option>)}
        </select>
      </label>}
      <label>{tr('距左端','From left','左端から')}
        <DraftNumberInput className={field} value={hole.positionMm} min={5} max={length-5} step="any" onChange={e=>change({positionMm:e.target.valueAsNumber})}/>
      </label>
      <label>{tr('距右端','From right','右端から')}
        <DraftNumberInput className={field} value={fromRight(hole.positionMm)} min={5} max={length-5} step="any" onChange={e=>change({positionMm:fromRight(e.target.valueAsNumber)})}/>
      </label>
      {hole.type === 'countersunk' && <>
        <label>{tr('沉头形式','Recess','座ぐり形状')}
          <select className={field} value={hole.headType ?? 'cone'} onChange={e=>change({headType:e.target.value as DrillHole['headType']})}>
            <option value="cone">{tr('锥形沉头','Countersink','皿穴')}</option>
            <option value="flat">{tr('平底沉孔','Counterbore','平底座ぐり')}</option>
          </select>
        </label>
        <label>{tr('沉头直径','Recess diameter','座ぐり径')} Ø
          <DraftNumberInput className={field} value={hole.headDiameterMm ?? ''} min={0.001} max={span} step="any" onChange={e=>change({headDiameterMm:e.target.valueAsNumber})}/>
        </label>
        <label>{tr('沉头深度','Recess depth','座ぐり深さ')}
          <DraftNumberInput className={field} value={hole.headDepthMm ?? ''} min={0.001} max={thickness} step="any" onChange={e=>change({headDepthMm:e.target.valueAsNumber})}/>
        </label>
      </>}
    </div>
    <p className="leading-5 text-slate-600">{describeCustomHole(hole,language)}</p>
    {issue && <p role="alert" className="text-red-700">{issue}</p>}
  </div>;
}

// The same non-editable record is used before and after import. Removing a
// cut is independent of editing its source measurements.
export function ImportedCustomHole({ language, hole, length, onDelete }: {
  language: Language; hole: Omit<DrillHole,'id'>; length: number; onDelete: () => void;
}) {
  const tr = (cn: string, en: string, jp: string) => language === 'cn' ? cn : language === 'jp' ? jp : en;
  return <div data-testid="imported-custom-hole" className="min-w-0 rounded-lg border border-slate-200 bg-white p-2 text-xs text-slate-700">
    <div className="flex items-center justify-between gap-2">
      <strong>{hole.side} {tr('面','face','面')} · {tr('导入参数只读','Read-only import','取込値・読み取り専用')}</strong>
      <button type="button" onClick={onDelete} className="inline-flex min-h-9 items-center gap-1 px-2 font-semibold text-rose-700">
        <Trash2 size={14}/>{tr('删除此孔','Delete hole','穴を削除')}
      </button>
    </div>
    <p>{tr('距左端','From left','左端から')} {hole.positionMm} mm · {tr('距右端','From right','右端から')} {Number((length-hole.positionMm).toFixed(6))} mm</p>
    <p className="mt-1 break-words font-medium leading-5">{describeCustomHole(hole,language)}</p>
  </div>;
}
