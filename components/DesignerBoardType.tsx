import React from 'react';
import type { Language } from '../types';
import type { DIYSceneItem } from './DIYDesigner';
import { MARINE_PEGBOARD_SURCHARGE_PER_SQM } from '../data/boardPricing';
import { boardPatternPatch, designerPegError, designerPegSpec, isDesignerPegboard } from '../utils/designerPegboard';
import type { PegPattern } from '../utils/pegboardPlan';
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
  const side = item.attachmentKey?.includes(':side-');
  const solidLabel = !wood ? t('平板', 'Solid plate', '平板') : side ? t('普通侧板', 'Solid side', '側板') : t('层板', 'Shelf', '棚板');
  return <div key={item.id} className="space-y-3" data-testid="designer-board-type">
    <fieldset>
      <legend className="diy-field-label">{t('板件类型', 'Board type', '板の種類')}</legend>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
        {[solidLabel, t('洞洞板', 'Pegboard', 'ペグボード')].map((label, i) => (
          <button key={label} type="button" aria-pressed={perforated === !!i}
            onClick={() => { if (perforated !== !!i) update(boardPatternPatch(item, i ? spec.pattern : undefined)); }}
            className="rounded-lg py-2 text-xs font-bold text-slate-600 aria-pressed:bg-white aria-pressed:text-indigo-700 aria-pressed:shadow-sm">
            {label}
          </button>
        ))}
      </div>
    </fieldset>
    {perforated && <>
      <label className="block"><span className="diy-field-label">{t('孔型', 'Hole pattern', '穴の形状')}</span>
        <select className="diy-select" value={spec.pattern} onChange={event => update(boardPatternPatch(item, event.target.value as PegPattern))}>
          <option value="round">{t('圆孔', 'Round', '丸穴')}</option>
          <option value="ikea">{t('宜家孔', 'IKEA slots', 'IKEA穴')}</option>
          <option value="square">{t('方孔', 'Square', '角穴')}</option>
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
