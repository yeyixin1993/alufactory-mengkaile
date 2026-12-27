import React from 'react';
import { Columns3, Eye, EyeOff, Minus, Plus, RotateCcw, X } from 'lucide-react';
import type { Language } from '../types';
import { lightCustomFrameDimensions, type LightCustomConfig } from '../utils/lightCustomPresets';
import { defaultLightColumnDrawers, type LightColumnOptions } from '../utils/lightCustomColumns';
import type { LightColumnPicker } from '../utils/lightColumnPicking';
import { maxLightColumnDrawers, canFitLightColumnRod } from '../utils/lightCustomFittings';
import { getWardrobeStorageLayerLimit } from '../utils/parametricFurniture';

export interface ColumnEditorProps {
  columnPicker?: LightColumnPicker;
  doorsHidden: boolean;
  onToggleDoorsHidden: () => void;
}

export default function LightColumnEditor({
  config, language, columnPicker, doorsHidden, onToggleDoorsHidden, onChange,
}: ColumnEditorProps & { config: LightCustomConfig; language: Language; onChange: (next: LightCustomConfig) => void }) {
  if (!columnPicker) return null;
  const { columns, selected, onSelect } = columnPicker;
  const L = (cn: string, en: string, jp: string) => language === 'cn' ? cn : language === 'jp' ? jp : en;
  const label = (n: number) => L(`第 ${n + 1} 列`, `Column ${n + 1}`, `${n + 1} 列`);
  const option = selected && config.columnOptions?.[selected.key];
  const patch = (changes?: LightColumnOptions) => {
    if (!selected) return;
    const next = { ...config.columnOptions };
    const override = changes ? { ...option, ...changes } : {};
    if (override.layers === config.layers) delete override.layers;
    if (override.drawers === defaultLightColumnDrawers(config)) delete override.drawers;
    if (override.door === !!config.withDoors) delete override.door;
    if (!override.rod) delete override.rod;
    if (Object.keys(override).length) next[selected.key] = override;
    else delete next[selected.key];
    onChange({ ...config, columnOptions: next });
  };
  const canHang = selected && canFitLightColumnRod(selected);
  const drawers = selected ? maxLightColumnDrawers(selected, config) : 0;
  const lift = config.baseOption === 'caster' ? 80 : config.baseOption === 'foot' ? 50 : 0;
  const layers = getWardrobeStorageLayerLimit(lightCustomFrameDimensions(config).heightMm - lift, config.frameOption);
  const toggle = (active: boolean) => 'min-h-8 rounded-lg border px-2 font-bold transition disabled:opacity-40 ' +
    (active ? 'border-brand-600 bg-brand-600 text-white' : 'border-[#D9E2DC] bg-white text-[#384B42] hover:border-brand-600');
  const stepper = (key: 'drawers' | 'layers', title: string, value: number, limit: number) => (
    <div className="flex items-center justify-between gap-1">
      <span className="font-bold">{title}</span>
      <div className="flex items-center gap-1.5">
        <button type="button" className={toggle(false) + ' grid w-9 place-items-center'} data-testid={'light-column-' + key + '-less'}
          aria-label={L('减少', 'Decrease ', '減らす') + title} disabled={!value} onClick={() => patch({ [key]: value - 1 })}><Minus size={14} /></button>
        <output className="w-5 text-center font-black">{value}</output>
        <button type="button" className={toggle(false) + ' grid w-9 place-items-center'} data-testid={'light-column-' + key + '-more'}
          aria-label={L('增加', 'Increase ', '増やす') + title} disabled={value >= limit} onClick={() => patch({ [key]: value + 1 })}><Plus size={14} /></button>
      </div>
    </div>
  );
  return (
    <section data-testid="light-column-editor" className={`space-y-2.5 rounded-2xl border border-[#DCE6DF] bg-[#F6F9F6] p-3 text-xs text-[#234238] ${selected ? "order-first" : ""}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-black"><Columns3 size={15} />{L('按列定制', 'Edit by column', '列ごとの設定')}</h3>
        {columns.some(c => c.door) && (
          <button type="button" className="ml-auto inline-flex items-center gap-1 text-[11px] font-bold text-brand-700" aria-pressed={doorsHidden} onClick={onToggleDoorsHidden}>
            {doorsHidden ? <Eye size={14} /> : <EyeOff size={14} />}
            {doorsHidden ? L('显示柜门', 'Show doors', '扉を表示') : L('隐藏柜门看内部', 'Look inside', '扉を隠す')}
          </button>
        )}
        {selected && <button type="button" className="rounded-lg p-1 hover:bg-black/5" aria-label={L('取消选中', 'Deselect', '選択解除')} onClick={() => onSelect(null)}><X size={15} /></button>}
      </div>
      <div className="flex gap-1.5 overflow-x-auto">
        {columns.map(bay => (
          <button key={bay.key} type="button" aria-label={label(bay.column)} title={label(bay.column)} aria-pressed={bay === selected}
            data-testid={'light-column-' + bay.key} onClick={() => onSelect(bay.key)}
            className={toggle(bay === selected) + ' min-w-10 flex-1 whitespace-nowrap text-[11px]'}>
            {columns.length > 5 ? bay.column + 1 : label(bay.column)}
          </button>
        ))}
      </div>
      {selected ? <>
        <div className="flex items-center justify-between gap-1 text-[11px] text-[#587065]">
          <span>{label(selected.column)} · {L('净宽', 'Clear width', '内幅')} {Math.round(selected.right - selected.left - selected.postWidth)} mm</span>
          {option && <button type="button" className="inline-flex items-center gap-1 font-bold text-brand-700" onClick={() => patch()}><RotateCcw size={12}/>{L('重置此列', 'Reset column', 'この列をリセット')}</button>}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" data-testid="light-column-door" aria-pressed={selected.door} className={toggle(selected.door)}
            onClick={() => patch({ door: !selected.door })}>
            {selected.door ? L('移除柜门', 'Remove doors', '扉を外す') : L('加柜门', 'Add doors', '扉を追加')}
          </button>
          <button type="button" data-testid="light-column-rod" aria-pressed={selected.rod} className={toggle(selected.rod)} disabled={!selected.rod && !canHang}
            onClick={() => patch({ rod: !selected.rod })}>
            {selected.rod ? L('移除挂衣杆', 'Remove rail', 'ハンガーを外す') : L('加挂衣杆', 'Add hanging rail', 'ハンガーを追加')}
          </button>
        </div>
        {stepper('layers', L('中间层板', 'Shelves', '中間棚'), selected.layers, layers)}
        {stepper('drawers', L('底部抽屉', 'Bottom drawers', '下部引出し'), selected.drawers, drawers)}
        {(!canHang || !drawers) && <p className="text-[11px] leading-relaxed text-[#587065]">
          {!canHang ? L('顶层净空不足，减少层板可留出挂衣空间。', 'Remove a shelf for more hanging space.', '棚を減らしてハンガー用の空間を確保してください。')
            : L('下层净空或柜深不足，无法再加抽屉。', 'Check the bottom opening and depth for drawer slides.', '引出しには下段の高さと奥行きが必要です。')}
        </p>}
      </> : <p className="text-[11px] leading-relaxed text-[#587065]">{L('点选模型中的一列，单独调整层板、柜门、挂衣杆和抽屉。', 'Select a column in 3D to customize shelves, doors, a hanging rail and drawers.', 'モデルの列を選び、棚・扉・ハンガー・引出しを個別に調整できます。')}</p>}
    </section>
  );
}
