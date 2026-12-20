import React from 'react';
import { Trash2 } from 'lucide-react';
import type { DrillHole, HoleType, Language, ProfileSide, ThreadSize } from '../types';
import { getHolePhysicalGrooveIndex, getProfileGrooveCount, physicalGrooveToDisplay, profileSectionCenters } from '../utils/profileMachining';
import { holeFaceDimensions } from '../utils/customHole';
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
  const { span, thickness, axis } = holeFaceDimensions(variantId, side);
  const count = Math.max(1, getProfileGrooveCount(variantId, side));
  return { span, depth: thickness, axis, centers: profileSectionCenters(span, count, variantId) };
}

// Keep the original slot for older catalog holes until a face or offset is edited.
export function holeOffset(hole: DrillHole, variantId: string) {
  return hole.offsetMm ?? section(variantId, hole.side).centers[getHolePhysicalGrooveIndex(hole, variantId)];
}

export function DesignerHoleEditor({ language, hole, variantId, length, onChange, onDelete }: Props) {
  const tr = (cn: string, en: string, jp: string) => language === 'cn' ? cn : language === 'jp' ? jp : en;
  const { depth, span, axis } = section(variantId, hole.side);
  const offset = holeOffset(hole, variantId);
  const issue = stepHoleIssue(hole, variantId, length);
  const change = (patch: Partial<DrillHole>) => onChange({ ...hole, ...patch });
  const place = (side: ProfileSide, offsetMm: number) => {
    const { centers } = section(variantId, side);
    const slot = centers.reduce((best, value, index) =>
      Math.abs(value - offsetMm) < Math.abs(centers[best] - offsetMm) ? index : best, 0);
    change({ side, offsetMm, physicalGrooveIndex: slot, grooveIndex: physicalGrooveToDisplay(side, slot, centers.length) });
  };
  const changeType = (type: HoleType) => {
    const keepHead = type === 'countersunk' || type === 'custom';
    change({
      type, threadSize: type === 'threaded' ? hole.threadSize : undefined,
      depthMm: type === 'through' ? undefined : hole.depthMm,
      headType: keepHead ? hole.headType ?? (type === 'countersunk' ? 'cone' : undefined) : undefined,
      headDiameterMm: keepHead ? hole.headDiameterMm : undefined,
      headDepthMm: keepHead ? hole.headDepthMm : undefined,
    });
  };
  const withHead = hole.type === 'countersunk' || !!hole.headType || hole.headDiameterMm != null || hole.headDepthMm != null;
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
        <select className={field} value={hole.type} onChange={e=>changeType(e.target.value as HoleType)}>
          {(Object.keys(holeTypes) as HoleType[]).map(type=><option key={type} value={type}>{holeTypeName(type,language)}</option>)}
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
      <label>{tr('孔径','Diameter','穴径')} Ø
        <DraftNumberInput className={field} value={hole.diameterMm ?? ''} min={0.001} max={span} step="any" onChange={e=>change({diameterMm:e.target.valueAsNumber})}/>
      </label>
      <label>{tr('偏心距','Offset','中心ずれ')} (+{axis})
        <DraftNumberInput className={field} value={offset} min={-span/2} max={span/2} step="any" onChange={e=>place(hole.side, e.target.valueAsNumber)}/>
      </label>
      <label>{tr('孔深（从表面）','Depth from face','表面からの深さ')}
        <DraftNumberInput className={field} value={hole.depthMm ?? ''} required={false} min={0.001} max={depth} step="any"
          placeholder={tr('留空贯穿','Blank = through','空欄で貫通')} onChange={e=>change({
            type: e.target.value && hole.type === 'through' ? 'custom' : hole.type,
            depthMm:e.target.value ? e.target.valueAsNumber : undefined,
          })}/>
      </label>
      {(hole.type === 'countersunk' || hole.type === 'custom') && <label>{tr('沉头形式','Recess','座ぐり形状')}
        <select className={field} value={withHead ? hole.headType ?? 'cone' : ''} onChange={e=>change(e.target.value
          ? { headType:e.target.value as DrillHole['headType'] }
          : { headType:undefined, headDiameterMm:undefined, headDepthMm:undefined })}>
          {hole.type === 'custom' && <option value="">{tr('无','None','なし')}</option>}
          <option value="cone">{tr('锥形沉头','Countersink','皿穴')}</option>
          <option value="flat">{tr('平底沉孔','Counterbore','平底座ぐり')}</option>
        </select>
      </label>}
      {withHead && <>
        <label>{tr('沉头直径','Recess diameter','座ぐり径')} Ø
          <DraftNumberInput className={field} value={hole.headDiameterMm ?? ''} min={0.001} max={span} step="any" onChange={e=>change({headDiameterMm:e.target.valueAsNumber})}/>
        </label>
        <label>{tr('沉头深度','Recess depth','座ぐり深さ')}
          <DraftNumberInput className={field} value={hole.headDepthMm ?? ''} min={0.001} max={depth} step="any" onChange={e=>change({headDepthMm:e.target.valueAsNumber})}/>
        </label>
      </>}
    </div>
    {hole.type === 'through' && <p>{tr('输入孔深会转为自定义盲孔。','Entering a depth changes this to a custom blind hole.','深さを指定するとカスタム止まり穴になります。')}</p>}
    {hole.type === 'custom' && <p>{tr('自定义孔按通孔计价。孔深留空表示贯穿。','Custom holes are priced as through holes. Leave depth blank for a through cut.','カスタム穴は貫通穴と同じ価格です。深さが空欄の場合は貫通です。')}</p>}
    {issue && <p role="alert" className="text-red-700">{issue}</p>}
  </div>;
}
