import React from 'react';
import type { Language } from '../types';
import type { DIYSceneItem } from './DIYDesigner';
import { MARINE_PEGBOARD_SURCHARGE_PER_SQM } from '../data/boardPricing';
import { boardPatternPatch, designerPegError, designerPegSpec, isDesignerPegboard, isDesignerSidePanel, needsPegThickness } from '../utils/designerPegboard';
import { PEG_THICKNESSES, type PegPattern } from '../utils/pegboardPlan';
import PegboardRoundFields from './PegboardRoundFields';
import { pegPatternLabel } from './PegboardProductOptions';

export default function DesignerBoardType({ item, language, update }: {
  item: DIYSceneItem; language: Language; update: (patch: Partial<DIYSceneItem>) => void;
}) {
  const t = (cn: string, en: string, jp: string) => language === 'cn' ? cn : language === 'jp' ? jp : en;
  const wood = item.kind === 'marine_board';
  const perforated = isDesignerPegboard(item);
  const spec = designerPegSpec(item);
  const error = designerPegError(item);
  const [choosingThickness, setChoosingThickness] = React.useState(false);
  React.useEffect(() => setChoosingThickness(false), [item.id, item.kind, item.thickness]);
  const selectType = (pegboard: boolean) => {
    if (pegboard && needsPegThickness(item)) {
      setChoosingThickness(true);
      return;
    }
    setChoosingThickness(false);
    if (perforated !== pegboard) update(boardPatternPatch(item, pegboard ? spec.pattern : undefined));
  };
  const side = isDesignerSidePanel(item);
  const solidLabel = !wood ? t('平板', 'Solid plate', '平板') : side ? t('普通侧板', 'Solid side', '側板') : t('层板', 'Shelf', '棚板');
  return <div key={item.id} className="space-y-3" data-testid="designer-board-type">
    <fieldset>
      <legend className="diy-field-label">{t('板件类型', 'Board type', '板の種類')}</legend>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
        {[solidLabel, t('洞洞板', 'Pegboard', 'ペグボード')].map((label, i) => (
          <button key={label} type="button" aria-pressed={perforated === !!i}
            onClick={() => selectType(!!i)}
            className="rounded-lg py-2 text-xs font-bold text-slate-600 aria-pressed:bg-white aria-pressed:text-indigo-700 aria-pressed:shadow-sm">
            {label}
          </button>
        ))}
      </div>
    </fieldset>
    {choosingThickness && needsPegThickness(item) && (
      <fieldset className="rounded-xl border border-indigo-200 bg-indigo-50 p-3">
        <legend className="px-1 text-xs font-bold text-indigo-800">
          {t('请选择铝洞洞板厚度', 'Choose aluminum pegboard thickness', 'アルミペグボードの厚さを選択')}
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {PEG_THICKNESSES.aluminum.map(thickness => (
            <button key={thickness} type="button" onClick={() => update(boardPatternPatch(item, spec.pattern, thickness))}
              className="rounded-lg border border-indigo-200 bg-white py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100">
              {thickness} mm
            </button>
          ))}
        </div>
        <button type="button" className="mt-2 w-full text-xs text-slate-600 underline" onClick={() => setChoosingThickness(false)}>
          {t('保留原平板', 'Keep solid plate', '平板のままにする')}
        </button>
      </fieldset>
    )}
    {perforated && <>
      <label className="block"><span className="diy-field-label">{t('孔型', 'Hole pattern', '穴の形状')}</span>
        <select className="diy-select" value={spec.pattern} onChange={event => update(boardPatternPatch(item, event.target.value as PegPattern))}>
          <option value="round">{t('圆孔', 'Round', '丸穴')}</option>
          <option value="ikea">{t('宜家孔', 'IKEA slots', 'IKEA穴')}</option>
          {(!side || spec.pattern === 'square') && <option disabled={side} value="square">{t('方孔', 'Square', '角穴')}</option>}
        </select>
      </label>
      {spec.pattern === 'round' ? <PegboardRoundFields language={language} marine={wood} diameter={spec.diameter} pitch={spec.pitch}
        onDiameter={pegHoleDiameter => update({ pegHoleDiameter })} onPitch={pegHolePitch => update({ pegHolePitch })} />
        : <p className="text-xs text-slate-600">{pegPatternLabel(spec, language)}</p>}
      {error ? <p role="alert" className="text-xs text-red-700">{error}</p> :
        <p className="text-xs leading-5 text-slate-600">
          {wood && t(`打孔费 ¥${MARINE_PEGBOARD_SURCHARGE_PER_SQM}/㎡，已计入估价。`, `Drilling included at ¥${MARINE_PEGBOARD_SURCHARGE_PER_SQM}/m². `, `穴加工費 ¥${MARINE_PEGBOARD_SURCHARGE_PER_SQM}/㎡ 込み。`)}
          {t('下单前可核对 DWG 和 PDF 图纸。', 'Review DWG and PDF drawings at checkout.', '注文前に DWG と PDF 図面を確認できます。')}
        </p>}
    </>}
  </div>;
}
