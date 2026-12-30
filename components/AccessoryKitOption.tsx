import React, { useState } from 'react';
import type { Language } from '../types';
import {
  getAccessoryBuiltInFastenerNote,
  getAccessoryKit,
  KIT_RATIOS,
  NO3_PAINTED_SCREW_FEE,
  resolveKitScrewPaint,
  type KitCustomization,
} from '../utils/accessoryKit';
import { availableProductSurfaceColors } from '../data/productSurfaceProcesses';
import type { AccessoryColorMode } from '../data/accessoryCatalog';
import { DraftNumberInput } from './DraftNumberInput';

const WATER_BASED_SCREW_COLORS = () =>
  availableProductSurfaceColors('accessory').filter(
    (c) => c.id !== 'natural' && c.allowedProcesses.includes('water_based'),
  );

export default function AccessoryKitOption({
  defId,
  series,
  enabled,
  onChange,
  language,
  quantity = 1,
  parentColorMode = 'natural',
  parentColorId = 'natural',
  parentColorLabel,
  customization,
  onChangeCustomization,
  allowBoardCoverToggle = false,
  forcedBoardCover,
}: {
  defId: string;
  series: string;
  enabled: boolean;
  onChange: (value: boolean) => void;
  language: Language;
  quantity?: number;
  parentColorMode?: AccessoryColorMode;
  parentColorId?: string;
  parentColorLabel?: string;
  customization?: KitCustomization;
  onChangeCustomization?: (next: KitCustomization) => void;
  allowBoardCoverToggle?: boolean;
  forcedBoardCover?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  const builtInNote = getAccessoryBuiltInFastenerNote(defId, series, language);
  if (builtInNote) {
    return (
      <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] font-bold text-slate-600">
        ✓ {builtInNote}
      </div>
    );
  }

  if (!KIT_RATIOS[defId]) return null;

  if (series === '4040') {
    return (
      <label className="mt-2 flex gap-2 rounded-xl bg-slate-100 px-2.5 py-2 text-xs text-slate-400">
        <input type="checkbox" disabled checked={false} readOnly />
        <span>{language === 'cn' ? '4040 暂不配安装螺丝螺母' : language === 'jp' ? '4040 取付セット対象外' : '4040 installation kits unavailable'}</span>
      </label>
    );
  }

  const effectiveBoardCover = forcedBoardCover ?? Boolean(customization?.boardCover);
  const kit = getAccessoryKit(defId, series, effectiveBoardCover);
  if (!kit) return null;

  const effectiveQty = Math.max(1, Math.round(quantity || 1));
  const defaultScrewTotal = kit.screws * effectiveQty;
  const defaultNutTotal = kit.nuts * effectiveQty;
  const defaultSelfTapTotal = kit.selfTaps * effectiveQty;

  const actualScrewQty = customization?.screwQty !== undefined ? customization.screwQty : defaultScrewTotal;
  const actualNutQty = customization?.nutQty !== undefined ? customization.nutQty : defaultNutTotal;
  const actualSelfTapQty = customization?.selfTapQty !== undefined ? customization.selfTapQty : defaultSelfTapTotal;

  const screwColorModeChoice = customization?.screwColorId || 'follow';
  const screwPaint = resolveKitScrewPaint(parentColorMode, parentColorId, customization?.screwColorId);
  const parentWantedColor = parentColorMode === 'colored' && parentColorId && parentColorId !== 'natural';
  const fallbackUnpaintedAnodized =
    screwColorModeChoice === 'follow' && parentWantedColor && !screwPaint;

  const screwColorBadge = screwPaint
    ? {
        dotHex: screwPaint.colorHex || '#065D47',
        text:
          screwColorModeChoice === 'follow'
            ? language === 'cn'
              ? `${screwPaint.colorNames?.cn || parentColorLabel || screwPaint.colorId}（自动跟配件色 · 水性漆）`
              : language === 'jp'
                ? `${screwPaint.colorNames?.jp || screwPaint.colorId}（部品同色・水性塗装）`
                : `${screwPaint.colorNames?.en || screwPaint.colorId} (Matches accessory)`
            : language === 'cn'
              ? `${screwPaint.colorNames?.cn || screwPaint.colorId}（手动指定色 · 水性漆）`
              : language === 'jp'
                ? `${screwPaint.colorNames?.jp || screwPaint.colorId}（指定色）`
                : `${screwPaint.colorNames?.en || screwPaint.colorId} (Custom color)`,
      }
    : {
        dotHex: '#cbd5e1',
        text: fallbackUnpaintedAnodized
          ? language === 'cn'
            ? '304本色（所选氧化色无对应漆，自动配本色）'
            : '304 Natural (anodized-only color)'
          : screwColorModeChoice === 'natural' && parentWantedColor
            ? language === 'cn'
              ? '304银白本色（已手动改为本色）'
              : '304 Natural (manual override)'
            : language === 'cn'
              ? '304银白本色'
              : language === 'jp'
                ? '304素地シルバー'
                : '304 Natural',
      };

  const priceRuleText =
    defId === '1'
      ? screwPaint
        ? language === 'cn'
          ? '现价已含配套螺丝螺母（彩色暂免螺丝喷漆费）'
          : 'Hardware included (screw paint fee waived)'
        : language === 'cn'
          ? '现价已含配套螺丝螺母，不另收费'
          : 'Installation hardware included'
      : defId === '3'
        ? screwPaint
          ? language === 'cn'
            ? `本体已含螺丝螺母，外露彩色螺丝正常收喷漆费 +¥${NO3_PAINTED_SCREW_FEE.toFixed(2)}/颗（T母/自攻保持本色¥0）`
            : `Hardware included; +¥${NO3_PAINTED_SCREW_FEE.toFixed(2)}/pc paint fee on exterior screws`
          : language === 'cn'
            ? '现价已含本色螺丝螺母，不另收费'
            : 'Unpainted hardware included'
        : language === 'cn'
          ? '套装专享 5 折（T型螺母固定304本色，不收喷漆费）'
          : language === 'jp'
            ? 'セットねじ・ナット50%OFF（Tナットは304素地固定）'
            : 'Kit screws & T-nuts 50% off (T-nuts stay 304 natural)';

  const hasCustomOverride =
    Boolean(customization?.screwColorId && customization.screwColorId !== 'follow') ||
    customization?.screwQty !== undefined ||
    customization?.nutQty !== undefined ||
    customization?.selfTapQty !== undefined;

  const paintableColors = WATER_BASED_SCREW_COLORS();

  const updateCustom = (patch: Partial<KitCustomization>) => {
    if (!onChangeCustomization) return;
    const next: KitCustomization = { ...(customization || {}), ...patch };
    if (next.screwColorId === 'follow') delete next.screwColorId;
    if (next.screwQty === undefined) delete next.screwQty;
    if (next.nutQty === undefined) delete next.nutQty;
    if (next.selfTapQty === undefined) delete next.selfTapQty;
    onChangeCustomization(next);
  };

  return (
    <div className="mt-2 rounded-xl border border-brand-200/80 bg-brand-50/50 p-2.5 text-xs text-slate-800">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <label className="flex cursor-pointer items-start gap-2 font-bold text-slate-900">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => onChange(event.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600"
          />
          <span>
            {language === 'cn'
              ? effectiveBoardCover
                ? `自动配齐安装件：每个配 1 颗型材螺丝 + 1 颗T型螺母 + 1 颗木板自攻螺丝`
                : `自动配齐螺丝螺母：每个配 ${kit.screws} 颗螺丝${kit.nuts ? ` + ${kit.nuts} 颗T型螺母` : '（直拧端面攻丝，无需螺母）'}`
              : language === 'jp'
                ? `取付セット自動同梱：ねじ ${kit.screws} 本${kit.nuts ? `・Tナット ${kit.nuts} 個` : '（ナット不要）'}`
                : `Auto-pair hardware: ${kit.screws} screws${kit.nuts ? ` + ${kit.nuts} T-nuts` : ' (threads into tapped end)'} each`}
            <span className="mt-0.5 block text-[11px] font-semibold text-brand-800">{priceRuleText}</span>
          </span>
        </label>

        {enabled && onChangeCustomization && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className={`shrink-0 rounded-lg border px-2 py-1 text-[11px] font-black transition ${
              hasCustomOverride
                ? 'border-amber-300 bg-amber-50 text-amber-800'
                : 'border-slate-200 bg-white text-slate-700 hover:border-brand-400'
            }`}
          >
            {language === 'cn'
              ? `${hasCustomOverride ? '已手动微调' : '微调螺丝颜色/数量'} ${expanded ? '▴' : '▾'}`
              : language === 'jp'
                ? `ねじ色・数量調整 ${expanded ? '▴' : '▾'}`
                : `Customize kit ${expanded ? '▴' : '▾'}`}
          </button>
        )}
      </div>

      {allowBoardCoverToggle && defId === '3' && (series === '2020' || series === '3030') && onChangeCustomization && enabled && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-500">
            {language === 'cn' ? '3号安装场景：' : 'No.3 mount:'}
          </span>
          <button
            type="button"
            onClick={() => updateCustom({ boardCover: false, screwQty: undefined, nutQty: undefined, selfTapQty: undefined })}
            className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold ${
              !effectiveBoardCover ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            {language === 'cn' ? '型材互连（2螺丝+2T母）' : 'Profile-to-profile (2+2)'}
          </button>
          <button
            type="button"
            onClick={() => updateCustom({ boardCover: true, screwQty: undefined, nutQty: undefined, selfTapQty: undefined })}
            className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold ${
              effectiveBoardCover ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            {language === 'cn' ? '固定全盖木板（1螺丝+1T母+1自攻）' : 'Wood panel cover (1+1+1 self-tap)'}
          </button>
        </div>
      )}

      {enabled && (
        <div className="mt-2 space-y-1 rounded-lg bg-white/90 px-2.5 py-2 text-[11px] border border-slate-200/80">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="font-bold text-slate-800">
              🔩 {kit.screw.name[language]} × <strong>{quantity > 0 ? actualScrewQty : kit.screws}</strong>
              {quantity <= 0 && (language === 'cn' ? '/件' : '/pc')}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 font-bold text-slate-700">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full border border-black/15"
                style={{ backgroundColor: screwColorBadge.dotHex }}
              />
              {screwColorBadge.text}
            </span>
          </div>

          {kit.nut && (
            <div className="flex flex-wrap items-center justify-between gap-1 text-slate-600">
              <span className="font-semibold">
                ⚙️ {kit.nut.name[language]} × <strong>{quantity > 0 ? actualNutQty : kit.nuts}</strong>
                {quantity <= 0 && (language === 'cn' ? '/件' : '/pc')}
              </span>
              <span className="text-[10px] font-bold text-slate-500">
                {language === 'cn' ? '槽内隐藏 · 固定304本色（不用改色）' : 'Hidden in slot · 304 natural'}
              </span>
            </div>
          )}

          {effectiveBoardCover && kit.selfTap && (
            <div className="flex flex-wrap items-center justify-between gap-1 text-slate-600">
              <span className="font-semibold">
                🪵 {kit.selfTap.name[language]} × <strong>{quantity > 0 ? actualSelfTapQty : 1}</strong>
                {quantity <= 0 && (language === 'cn' ? '/件' : '/pc')}
              </span>
              <span className="text-[10px] font-bold text-slate-500">
                {language === 'cn' ? '锁木板背面 · 固定304本色（不用改色）' : 'Underside wood screw · 304 natural'}
              </span>
            </div>
          )}
        </div>
      )}

      {enabled && expanded && onChangeCustomization && (
        <div className="mt-2 space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
          <div>
            <div className="mb-1.5 text-[11px] font-black text-slate-700">
              {language === 'cn' ? '配套外露螺丝颜色（T型螺母与自攻螺丝在内部看不到，固定304本色）' : 'Exterior kit screw color (T-nuts & self-tapping screws stay 304 natural)'}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => updateCustom({ screwColorId: 'follow' })}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                  screwColorModeChoice === 'follow'
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                {language === 'cn' ? '跟随配件颜色（默认）' : 'Follow accessory color'}
              </button>
              <button
                type="button"
                onClick={() => updateCustom({ screwColorId: 'natural' })}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                  screwColorModeChoice === 'natural'
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                {language === 'cn' ? '改为 304 银白本色' : '304 Natural silver'}
              </button>
              <select
                aria-label={language === 'cn' ? '指定配套螺丝颜色' : 'Custom kit screw color'}
                value={
                  screwColorModeChoice !== 'follow' && screwColorModeChoice !== 'natural'
                    ? screwColorModeChoice
                    : ''
                }
                onChange={(e) => updateCustom({ screwColorId: e.target.value || 'follow' })}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-700"
              >
                <option value="">{language === 'cn' ? '或指定其他水性漆颜色…' : 'Or pick custom paint color…'}</option>
                {paintableColors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name[language]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {quantity > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-slate-100">
              <label className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold">
                <span>{language === 'cn' ? '螺丝数量' : 'Screws'}</span>
                <DraftNumberInput
                  type="number"
                  min={0}
                  max={9999}
                  value={actualScrewQty}
                  onChange={(e) =>
                    updateCustom({
                      screwQty: Math.max(0, Math.round(Number(e.target.value) || 0)),
                    })
                  }
                  className="w-16 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right font-black"
                />
              </label>

              {kit.nut && (
                <label className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold">
                  <span>{language === 'cn' ? 'T型螺母(本色)' : 'T-Nuts'}</span>
                  <DraftNumberInput
                    type="number"
                    min={0}
                    max={9999}
                    value={actualNutQty}
                    onChange={(e) =>
                      updateCustom({
                        nutQty: Math.max(0, Math.round(Number(e.target.value) || 0)),
                      })
                    }
                    className="w-16 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right font-black"
                  />
                </label>
              )}

              {effectiveBoardCover && kit.selfTap && (
                <label className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold">
                  <span>{language === 'cn' ? '自攻螺丝(本色)' : 'Self-tap'}</span>
                  <DraftNumberInput
                    type="number"
                    min={0}
                    max={9999}
                    value={actualSelfTapQty}
                    onChange={(e) =>
                      updateCustom({
                        selfTapQty: Math.max(0, Math.round(Number(e.target.value) || 0)),
                      })
                    }
                    className="w-16 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right font-black"
                  />
                </label>
              )}
            </div>
          )}

          {hasCustomOverride && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() =>
                  onChangeCustomization({
                    ...(customization?.boardCover ? { boardCover: true } : {}),
                  })
                }
                className="text-[11px] font-bold text-brand-700 hover:underline"
              >
                {language === 'cn' ? '↺ 恢复默认配套颜色与数量' : '↺ Reset kit defaults'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
