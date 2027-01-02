import React from 'react';
import { Columns3, DoorClosed, DoorOpen, Eye, Minus, Plus, RotateCcw, X } from 'lucide-react';
import type { Language } from '../types';
import { lightCustomFrameDimensions, type LightCustomConfig } from '../utils/lightCustomPresets';
import { defaultLightColumnDrawers, type LightColumn, type LightColumnOptions } from '../utils/lightCustomColumns';
import type { LightColumnPicker } from '../utils/lightColumnPicking';
import { maxLightColumnDrawers, canFitLightColumnRod } from '../utils/lightCustomFittings';
import { getWardrobeStorageLayerLimit } from '../utils/parametricFurniture';

export interface ColumnEditorProps {
  columnPicker?: LightColumnPicker;
  columnPickSignal?: number;
  openDoorColumns?: string[];
  onToggleColumnDoor?: (columnKey: string) => void;
  doorsHidden: boolean;
  onToggleDoorsHidden: () => void;
}

export default function LightColumnEditor({
  config,
  language,
  columnPicker,
  openDoorColumns = [],
  onToggleColumnDoor,
  doorsHidden,
  onToggleDoorsHidden,
  onChange,
}: ColumnEditorProps & { config: LightCustomConfig; language: Language; onChange: (next: LightCustomConfig) => void }) {
  if (!columnPicker) return null;
  const { columns, selected, onSelect } = columnPicker;
  const L = (cn: string, en: string, jp: string) => (language === 'cn' ? cn : language === 'jp' ? jp : en);
  const label = (n: number) => L(`第 ${n + 1} 列`, `Column ${n + 1}`, `${n + 1} 列`);
  const option = selected && config.columnOptions?.[selected.key];
  const hasColumnOverride = (key: string) => Boolean(config.columnOptions && Object.keys(config.columnOptions[key] || {}).length > 0);
  const allowDrawers = config.presetId !== 'open-rack';
  const summarizeBay = (bay: LightColumn) => {
    const parts = [`${bay.layers}${L('层', 'L', '段')}`];
    if (allowDrawers && bay.drawers > 0) parts.push(`${bay.drawers}${L('抽', 'D', '引')}`);
    if (bay.rod) parts.push(L('杆', 'R', '棒'));
    if (bay.door) parts.push(L('门', 'Dr', '扉'));
    return parts.join('·');
  };
  const patch = (changes?: LightColumnOptions) => {
    if (!selected) return;
    const next = { ...config.columnOptions };
    const override = changes ? { ...option, ...changes } : {};
    if (override.layers === config.layers) delete override.layers;
    if (!allowDrawers || override.drawers === defaultLightColumnDrawers(config)) delete override.drawers;
    if (override.door === !!config.withDoors) delete override.door;
    if (!override.rod) delete override.rod;
    if (Object.keys(override).length) next[selected.key] = override;
    else delete next[selected.key];
    onChange({ ...config, columnOptions: next });
  };
  const canHang = selected ? canFitLightColumnRod(selected) : false;
  const drawers = allowDrawers && selected ? maxLightColumnDrawers(selected, config) : 0;
  const lift = config.baseOption === 'caster' ? 80 : config.baseOption === 'foot' ? 50 : 0;
  const layers = getWardrobeStorageLayerLimit(lightCustomFrameDimensions(config).heightMm - lift, config.frameOption);
  const selectedDoorOpen = Boolean(selected && openDoorColumns.includes(selected.key));

  const limitHints: string[] = [];
  if (selected) {
    if (!selected.rod && !canHang) {
      limitHints.push(
        L(
          '顶层净空不足（需 ≥230mm），减少中间层板可留出挂衣空间。',
          'Top bay needs ≥230mm for a hanging rail; remove a shelf to make room.',
          '最上段に230mm以上の空間が必要です。棚を減らすとハンガーを追加できます。',
        ),
      );
    }
    if (allowDrawers && drawers === 0) {
      limitHints.push(
        L(
          '下层净空、列宽或柜深不足，当前列无法加装抽屉。',
          'Bottom opening, bay width, or cabinet depth is too small for drawer slides.',
          '下段の高さ・内幅または奥行きが不足しているため引出しを追加できません。',
        ),
      );
    } else if (allowDrawers && selected.drawers >= drawers) {
      limitHints.push(
        drawers < 4
          ? L(
              `当前首层净空最多容纳 ${drawers} 个底部抽屉（减少中间层板可增加空间）。`,
              `Current bottom bay fits up to ${drawers} drawer(s); remove a shelf for more.`,
              `現在の下段高さでは最大 ${drawers} 段までです（棚を減らすと増やせます）。`,
            )
          : L(
              '单列最多配置 4 个底部抽屉。',
              'Up to 4 bottom drawers per column.',
              '1列あたり最大4段まで引出しを追加できます。',
            ),
      );
    }
    if (selected.layers >= layers) {
      limitHints.push(
        L(
          `当前柜高最多可设 ${layers} 层中间层板。`,
          `Current cabinet height fits up to ${layers} inner shelves.`,
          `現在の高さでは中間棚は最大 ${layers} 段までです。`,
        ),
      );
    }
  }

  const toggle = (active: boolean) =>
    'min-h-8 rounded-lg border px-2 font-bold transition disabled:opacity-40 ' +
    (active
      ? 'border-brand-600 bg-brand-600 text-white'
      : 'border-[#D9E2DC] bg-white text-[#384B42] hover:border-brand-600');

  const stepper = (key: 'drawers' | 'layers', title: string, value: number, limit: number) => (
    <div className="flex items-center justify-between gap-1">
      <span className="font-bold">{title}</span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          className={toggle(false) + ' grid w-9 place-items-center'}
          data-testid={'light-column-' + key + '-less'}
          aria-label={L('减少', 'Decrease ', '減らす') + title}
          disabled={!value}
          onClick={() => patch({ [key]: value - 1 })}
        >
          <Minus size={14} />
        </button>
        <output className="w-5 text-center font-black">{value}</output>
        <button
          type="button"
          className={toggle(false) + ' grid w-9 place-items-center'}
          data-testid={'light-column-' + key + '-more'}
          aria-label={L('增加', 'Increase ', '増やす') + title}
          disabled={value >= limit}
          onClick={() => patch({ [key]: value + 1 })}
        >
          <Plus size={14} />
        </button>
      </div>
    </div>
  );

  return (
    <section
      data-testid="light-column-editor"
      className="space-y-2.5 rounded-2xl border border-[#DCE6DF] bg-[#F6F9F6] p-3 text-xs text-[#234238]"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-black">
          <Columns3 size={15} />
          {L('按列定制', 'Edit by column', '列ごとの設定')}
        </h3>
        {doorsHidden && columns.some(c => c.door) && (
          <button
            type="button"
            className="ml-auto inline-flex items-center gap-1 rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-bold text-brand-700 transition hover:bg-brand-200/70"
            aria-pressed={doorsHidden}
            onClick={onToggleDoorsHidden}
          >
            <Eye size={13} />
            {L('已隐藏柜门 · 显示', 'Doors hidden · Show', '扉非表示中 · 表示')}
          </button>
        )}
        {selected && (
          <button
            type="button"
            className="ml-auto rounded-lg p-1 hover:bg-black/5"
            aria-label={L('取消选中', 'Deselect', '選択解除')}
            onClick={() => onSelect(null, 'panel')}
          >
            <X size={15} />
          </button>
        )}
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        {columns.map(bay => {
          const active = bay === selected;
          const customized = hasColumnOverride(bay.key);
          return (
            <button
              key={bay.key}
              type="button"
              aria-label={label(bay.column)}
              title={`${label(bay.column)} (${summarizeBay(bay)})`}
              aria-pressed={active}
              data-testid={'light-column-' + bay.key}
              onClick={() => onSelect(bay.key, 'panel')}
              className={
                toggle(active) +
                ' relative flex min-w-11 flex-1 flex-col items-center justify-center py-1 whitespace-nowrap text-[11px]'
              }
            >
              <span className="inline-flex items-center gap-1 leading-tight">
                <span>{columns.length > 5 ? bay.column + 1 : label(bay.column)}</span>
                {customized && (
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-amber-200' : 'bg-brand-600'}`}
                  />
                )}
              </span>
              {columns.length <= 4 && (
                <span className={`mt-0.5 text-[10px] font-semibold leading-tight ${active ? 'text-white/85' : 'text-[#637B70]'}`}>
                  {summarizeBay(bay)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {selected ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[#587065]">
            <span>
              {label(selected.column)} · {L('净宽', 'Clear width', '内幅')}{' '}
              {Math.round(selected.right - selected.left - selected.postWidth)} mm
            </span>
            <div className="flex items-center gap-2.5">
              {selected.door && !doorsHidden && onToggleColumnDoor && (
                <button
                  type="button"
                  data-testid="light-column-door-preview"
                  onClick={() => onToggleColumnDoor(selected.key)}
                  className="inline-flex items-center gap-1 font-bold text-brand-700 hover:underline"
                >
                  {selectedDoorOpen ? <DoorClosed size={13} /> : <DoorOpen size={13} />}
                  {selectedDoorOpen
                    ? L('关上此列门', 'Close door', 'この扉を閉じる')
                    : L('开门看此列', 'Open door', '扉を開いて確認')}
                </button>
              )}
              {option && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 font-bold text-brand-700 hover:underline"
                  onClick={() => patch()}
                >
                  <RotateCcw size={12} />
                  {L('重置此列', 'Reset column', 'この列をリセット')}
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="light-column-door"
              aria-pressed={selected.door}
              className={toggle(selected.door)}
              onClick={() => patch({ door: !selected.door })}
            >
              {selected.door ? L('移除柜门', 'Remove doors', '扉を外す') : L('加柜门', 'Add doors', '扉を追加')}
            </button>
            <button
              type="button"
              data-testid="light-column-rod"
              aria-pressed={selected.rod}
              className={toggle(selected.rod)}
              disabled={!selected.rod && !canHang}
              onClick={() => patch({ rod: !selected.rod })}
            >
              {selected.rod ? L('移除挂衣杆', 'Remove rail', 'ハンガーを外す') : L('加挂衣杆', 'Add hanging rail', 'ハンガーを追加')}
            </button>
          </div>

          {stepper('layers', L('中间层板', 'Shelves', '中間棚'), selected.layers, layers)}
          {allowDrawers && stepper('drawers', L('底部抽屉', 'Bottom drawers', '下部引出し'), selected.drawers, drawers)}

          {limitHints.length > 0 && (
            <p className="rounded-lg bg-white/75 px-2 py-1.5 text-[11px] leading-relaxed text-[#587065]">
              {limitHints[0]}
            </p>
          )}
        </>
      ) : (
        <p className="text-[11px] leading-relaxed text-[#587065]">
          {allowDrawers
            ? L(
                '点选 3D 模型或上方列号，单独调整该列的层板、柜门、挂衣杆与底部抽屉。',
                'Click a column in 3D or above to customize its shelves, doors, hanging rail, and drawers.',
                '3Dモデルまたは上の列番号を選び、棚・扉・ハンガー・引出しを列ごとに調整できます。',
              )
            : L(
                '点选 3D 模型或上方列号，单独调整该列的层板、柜门与挂衣杆。',
                'Click a column in 3D or above to customize its shelves, doors, and hanging rail.',
                '3Dモデルまたは上の列番号を選び、棚・扉・ハンガーを列ごとに調整できます。',
              )}
        </p>
      )}
    </section>
  );
}
