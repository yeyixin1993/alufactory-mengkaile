import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Eye,
  Layers,
  ListChecks,
  PanelTop,
  RotateCcw,
  ShoppingBag,
  Wrench,
  X,
} from 'lucide-react';
import {
  getColorSwatchPhotoSrc,
  MARINE_BOARD_COLORS,
  PROFILE_COLORS,
  SHIPPING_METHOD_NAMES,
  type ShippingMethod,
} from '../constants';
import { availableProductSurfaceColors } from '../data/productSurfaceProcesses';
import { availableSurfaceColors, type ColorProcessCatalog } from '../data/profileColorProcesses';
import type { Language } from '../types';
import { DESIGNER_SHIPPING_PROVINCES } from '../utils/designerLandedEstimate';
import {
  getLightCustomPreset,
  LIGHT_CUSTOM_PRESETS,
  naturalWardrobeColumns,
  naturalWardrobeLayers,
  normalizeLightCustomConfig,
  PROFILE_COLOR_HEX,
  resolveLightCustomAccessoryColorId,
  resolveLightCustomBoardColorId,
  resolveLightCustomSurface,
  type LightCustomConfig,
} from '../utils/lightCustomPresets';
import type { WardrobeBaseOption, WardrobeFrameOption } from '../utils/parametricFurniture';
import { DraftNumberInput, NumericActionButton } from './DraftNumberInput';

export interface DesignerBomSummaryRow {
  key: string;
  label: string;
  count: number;
  detail?: string;
}

interface DesignerLightCustomPanelProps {
  language: Language;
  currency: string;
  config: LightCustomConfig;
  onChangeConfig: (next: LightCustomConfig) => void;
  processCatalog: ColorProcessCatalog;
  productTotal: number;
  estimateProvince: string;
  onChangeProvince: (province: string) => void;
  shippingEstimate: {
    fee: number;
    landed: number;
    billedWeightKg: number;
    cheapest: ShippingMethod;
    hasOverlength: boolean;
  } | null;
  showHumanScale: boolean;
  onToggleHumanScale: (next: boolean) => void;
  bomRows: DesignerBomSummaryRow[];
  screwEstimateCount: number;
  inCart: boolean;
  hasItems: boolean;
  onAddToCart: () => void;
  onUnlockProMode: () => void;
}

const QUICK_COLOR_IDS = ['green', 'red', 'sky_blue', 'pink', 'apple_gold', 'indigo_blue', 'natural', 'black'];
const QUICK_BOARD_COLOR_IDS = ['wood_natural', 'black', 'cream_white', 'green', 'indigo_blue', 'cola_red', 'pink', 'apple_gold'];

const DesignerLightCustomPanel: React.FC<DesignerLightCustomPanelProps> = ({
  language,
  currency,
  config,
  onChangeConfig,
  processCatalog,
  productTotal,
  estimateProvince,
  onChangeProvince,
  shippingEstimate,
  showHumanScale,
  onToggleHumanScale,
  bomRows,
  screwEstimateCount,
  inCart,
  hasItems,
  onAddToCart,
  onUnlockProMode,
}) => {
  const L = (cn: string, en: string, jp: string) => (language === 'cn' ? cn : language === 'jp' ? jp : en);
  const normalized = useMemo(() => normalizeLightCustomConfig(config), [config]);
  const preset = getLightCustomPreset(normalized.presetId);
  const [mobileSection, setMobileSection] = useState<'size' | 'color' | 'structure'>('size');
  const [showAllColors, setShowAllColors] = useState(false);
  const [showCustomAccessorySwatches, setShowCustomAccessorySwatches] = useState(false);
  const [showAllBoardColors, setShowAllBoardColors] = useState(false);
  const [showBomModal, setShowBomModal] = useState(false);

  const allColors = useMemo(() => availableSurfaceColors(processCatalog), [processCatalog]);
  const accessorySurfaceColors = useMemo(
    () => availableProductSurfaceColors('accessory', processCatalog),
    [processCatalog],
  );
  const boardSurfaceColors = useMemo(
    () => availableProductSurfaceColors('marine_board', processCatalog),
    [processCatalog],
  );

  const maxMemberLength = Math.max(
    normalized.widthMm,
    normalized.heightMm,
    normalized.depthMm,
    normalized.kind === 'l_corner_rack' ? normalized.returnSpanMm || 0 : 0,
  );
  const activeSurface = useMemo(
    () => resolveLightCustomSurface(normalized.profileColorId, maxMemberLength, processCatalog),
    [normalized.profileColorId, maxMemberLength, processCatalog],
  );
  const activeColorName =
    activeSurface?.colorNames?.[language] ||
    PROFILE_COLORS.find((c) => c.id === normalized.profileColorId)?.name[language] ||
    normalized.profileColorId;
  const activeProcessLabel =
    activeSurface?.surfaceProcessName || L('喷砂阳极氧化', 'Anodized', 'アルマイト');
  const activeSwatchSrc = getColorSwatchPhotoSrc(normalized.profileColorId, activeSurface?.anodizedFinish);

  const resolvedAccessoryColorId = useMemo(
    () => resolveLightCustomAccessoryColorId(normalized, processCatalog),
    [normalized, processCatalog],
  );
  const accessoryMode = normalized.accessoryColorId || 'natural';
  // Hardware can only be painted (or left natural); anoxided/textured-only frame
  // colors cannot be reproduced on accessories, so "match frame" must be hidden.
  const canFollowFrame = accessorySurfaceColors.some((c) => c.id === normalized.profileColorId);
  const effectiveAccessoryMode = accessoryMode === 'follow_profile' && !canFollowFrame ? 'natural' : accessoryMode;
  const accessoryColorLabel =
    effectiveAccessoryMode === 'natural'
      ? L('银白本色', 'Natural Silver', '素地シルバー')
      : effectiveAccessoryMode === 'follow_profile'
        ? `${L('跟随框架', 'Match Frame', 'フレーム同色')} (${
            accessorySurfaceColors.find((c) => c.id === resolvedAccessoryColorId)?.name[language] ||
            L('银白本色', 'Natural', '素地')
          })`
        : accessorySurfaceColors.find((c) => c.id === resolvedAccessoryColorId)?.name[language] ||
          PROFILE_COLORS.find((c) => c.id === resolvedAccessoryColorId)?.name[language] ||
          resolvedAccessoryColorId;

  const resolvedBoardColorId = useMemo(
    () => resolveLightCustomBoardColorId(normalized.marineBoardColorId, processCatalog),
    [normalized.marineBoardColorId, processCatalog],
  );
  const boardColorLabel =
    resolvedBoardColorId === 'wood_natural'
      ? L('桦木原色（清漆UV）', 'Natural Birch UV', 'バーチ原色UV')
      : `${
          boardSurfaceColors.find((c) => c.id === resolvedBoardColorId)?.name[language] ||
          MARINE_BOARD_COLORS.find((c) => c.id === resolvedBoardColorId)?.name[language] ||
          resolvedBoardColorId
        } · ${L('水性漆', 'Water-based', '水性塗装')}`;

  const displayLanded = shippingEstimate ? shippingEstimate.landed : productTotal;
  const supportsEnclosurePanels =
    normalized.kind === 'wardrobe' ||
    normalized.kind === 'l_corner_rack' ||
    normalized.kind === 'printer_rack' ||
    normalized.kind === 'display_rack_3_0' ||
    normalized.kind === 'calligraphy_cabinet';
  const supportsDoors =
    normalized.kind === 'wardrobe' || normalized.kind === 'printer_rack' || normalized.kind === 'calligraphy_cabinet';
  // The 3.0 display rack already has drawer backs in its lower cabinet and an
  // open display area above, so a full-height back panel cannot be fitted.
  const supportsBackPanel = normalized.kind !== 'display_rack_3_0';
  const has3030Frame =
    normalized.kind === 'printer_rack' || (normalized.frameOption || '3030') === '3030';
  const fullDoorDisabled = has3030Frame && (normalized.doorMaterial || 'aluminum') !== 'marine';

  const updatePatch = (patch: Partial<LightCustomConfig>) => {
    onChangeConfig(normalizeLightCustomConfig({ ...normalized, ...patch }));
  };

  const onDimensionChange = (key: 'widthMm' | 'heightMm' | 'depthMm' | 'returnSpanMm', value: number) => {
    const patch: Partial<LightCustomConfig> = { [key]: value };
    if (normalized.kind === 'wardrobe' || normalized.kind === 'l_corner_rack') {
      if (key === 'widthMm') {
        patch.columns = naturalWardrobeColumns(value, normalized.frameOption || '3030');
      } else if (key === 'heightMm') {
        patch.layers = naturalWardrobeLayers(value);
      } else if (key === 'returnSpanMm' && normalized.kind === 'l_corner_rack') {
        patch.returnColumns = naturalWardrobeColumns(value - normalized.depthMm, normalized.frameOption || '3030');
      }
    }
    updatePatch(patch);
  };

  const toggleSidePanel = (side: 'left' | 'right' | 'back') => {
    const current = normalized.sidePanels || {};
    updatePatch({
      sidePanels: {
        ...current,
        [side]: !current[side],
      },
    });
  };

  const dimensionRows =
    normalized.kind === 'l_corner_rack'
      ? [
          {
            key: 'widthMm' as const,
            label: L('主段宽', 'Main W', '主幅'),
            value: normalized.widthMm,
            min: Math.max(preset.limits.widthMin, normalized.depthMm + 360),
            max: preset.limits.widthMax,
          },
          {
            key: 'returnSpanMm' as const,
            label: L('转角长', 'L-Span', 'L字奥行'),
            value: normalized.returnSpanMm || 1400,
            min: Math.max(preset.limits.widthMin, normalized.depthMm + 360),
            max: preset.limits.widthMax,
          },
          {
            key: 'heightMm' as const,
            label: L('高度', 'Height', '高さ'),
            value: normalized.heightMm,
            min: preset.limits.heightMin,
            max: preset.limits.heightMax,
          },
          {
            key: 'depthMm' as const,
            label: L('进深', 'Depth', '棚奥行'),
            value: normalized.depthMm,
            min: preset.limits.depthMin,
            max: preset.limits.depthMax,
          },
        ]
      : [
          {
            key: 'widthMm' as const,
            label: L('宽度', 'Width', '幅'),
            value: normalized.widthMm,
            min: preset.limits.widthMin,
            max: preset.limits.widthMax,
          },
          {
            key: 'heightMm' as const,
            label: L('高度', 'Height', '高さ'),
            value: normalized.heightMm,
            min: preset.limits.heightMin,
            max: preset.limits.heightMax,
          },
          {
            key: 'depthMm' as const,
            label: L('深度', 'Depth', '奥行'),
            value: normalized.depthMm,
            min: preset.limits.depthMin,
            max: preset.limits.depthMax,
          },
        ];

  return (
    <div className="flex h-full flex-col justify-between gap-4 text-[#14211D]" data-testid="diy-light-custom-panel">
      <div className="space-y-4">
        {/* Preset Quick Switcher */}
        <div className="flex flex-wrap items-center gap-1.5 pb-1">
          {LIGHT_CUSTOM_PRESETS.map((p) => {
            const active = p.id === normalized.presetId;
            return (
              <button
                key={p.id}
                type="button"
                data-testid={`diy-light-preset-${p.id}`}
                onClick={() => onChangeConfig(p.defaults)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-black transition ${
                  active
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'border border-[#DCE1D9] bg-[#F7F8F5] text-[#52605A] hover:border-brand-600 hover:text-brand-600'
                }`}
              >
                {p.title[language]}
              </button>
            );
          })}
        </div>

        {/* Title & Restore Default */}
        <div className="flex items-start justify-between gap-3 border-b border-[#ECEFEA] pb-3">
          <div>
            <h2 className="text-xl font-black tracking-tight text-[#14211D]">{preset.title[language]}</h2>
            <p className="mt-0.5 text-xs font-bold text-[#6A7771]">{preset.materialTag[language]}</p>
          </div>
          <button
            type="button"
            onClick={() => onChangeConfig(preset.defaults)}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold text-[#6A7771] transition hover:bg-[#F2F4F0] hover:text-[#14211D]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{L('恢复默认', 'Reset', '初期値に戻す')}</span>
          </button>
        </div>

        {/* Mobile Sub-Tabs (`尺寸 | 配色 | 结构与门板`) */}
        <div className="flex gap-6 border-b border-[#ECEFEA] xl:hidden">
          {(
            [
              { id: 'size', label: L('尺寸', 'Size', '寸法') },
              { id: 'color', label: L('配色', 'Colors', 'カラー') },
              { id: 'structure', label: L('结构与门板', 'Layout & Panels', '段数・扉・板') },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobileSection(tab.id)}
              className={`pb-2.5 text-xs font-black transition border-b-2 ${
                mobileSection === tab.id
                  ? 'border-brand-600 text-brand-600'
                  : 'border-transparent text-[#6A7771]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* 1. External Dimensions */}
        <section className={`${mobileSection === 'size' ? 'block' : 'hidden xl:block'} space-y-2.5`}>
          <div className="flex items-center justify-between text-xs">
            <span className="font-black text-[#14211D]">{L('外部尺寸', 'Dimensions', '外形寸法')}</span>
            <span className="font-bold text-[#828F89]">{L('毫米 mm', 'mm', 'ミリ mm')}</span>
          </div>

          {normalized.kind === 'calligraphy_cabinet' ? (
            <div className="space-y-2.5 rounded-2xl border border-[#E4E7E0] bg-[#FAFBF9] p-3.5">
              <div className="text-xs font-bold text-[#52605A]">
                {L('收纳篓开口方向', 'Basket Opening Face', 'ボックス開口向き')}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'short', label: L('短边 300mm 朝前', '300mm Front', '短辺300mm前') },
                    { id: 'long', label: L('长边 420mm 朝前', '420mm Front', '長辺420mm前') },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updatePatch({ openingSide: opt.id })}
                    className={`rounded-xl border px-3 py-2 text-xs font-black transition ${
                      (normalized.openingSide || 'short') === opt.id
                        ? 'border-brand-600 bg-brand-50 text-brand-600'
                        : 'border-[#DCE1D9] bg-white text-[#52605A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="pt-1 text-xs font-black text-brand-600">
                {L('实际生成外径：', 'Generated size: ', '完成寸法：')}
                {normalized.widthMm} × {normalized.heightMm} × {normalized.depthMm} mm
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {dimensionRows.map((dim) => (
                <div key={dim.key} className="flex items-center gap-2.5">
                  <span className="w-12 shrink-0 text-xs font-black text-[#37453F]">{dim.label}</span>
                  <input
                    type="range"
                    aria-label={dim.label}
                    min={dim.min}
                    max={dim.max}
                    step={10}
                    value={dim.value}
                    onChange={(e) => onDimensionChange(dim.key, Number(e.target.value))}
                    className="h-1.5 flex-1 cursor-pointer accent-brand-600"
                  />
                  <div className="flex w-24 shrink-0 items-center rounded-xl border border-[#D8DDD5] bg-[#FAFBF9] px-2.5 py-1.5">
                    <DraftNumberInput
                      type="number"
                      min={dim.min}
                      max={dim.max}
                      value={dim.value}
                      onChange={(e) => onDimensionChange(dim.key, Number(e.target.value) || dim.min)}
                      className="w-full bg-transparent text-right text-xs font-black text-[#14211D] outline-none"
                    />
                    <span className="ml-1 text-[11px] font-bold text-[#7D8A84]">mm</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 175cm Human Scale Toggle */}
          <div className="flex flex-wrap items-center justify-end gap-2 rounded-xl bg-brand-50 px-3 py-2 text-[11px] font-bold text-brand-800">
            <button
              type="button"
              onClick={() => onToggleHumanScale(!showHumanScale)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-black transition ${
                showHumanScale
                  ? 'bg-brand-600 text-white'
                  : 'bg-white text-[#4E5B55] border border-brand-200'
              }`}
            >
              <Eye className="h-3 w-3" />
              <span>{L('175cm 人形参照', '175cm Scale', '175cm人物')}</span>
            </button>
          </div>
        </section>

        {/* 2. Frame Color + Accessory Color + Board Color */}
        <section className={`${mobileSection === 'color' ? 'block' : 'hidden xl:block'} space-y-3 border-t border-[#ECEFEA] pt-3`}>
          {/* 2A. Frame Color */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-black text-[#14211D]">{L('框架颜色', 'Frame Color', 'フレーム色')}</span>
              <span className="truncate font-bold text-[#5C6A64]">
                {activeColorName} · {activeProcessLabel}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(showAllColors ? allColors.map((c) => c.id) : QUICK_COLOR_IDS).map((cid) => {
                  const selected = normalized.profileColorId === cid;
                  const label =
                    allColors.find((c) => c.id === cid)?.name[language] ||
                    PROFILE_COLORS.find((c) => c.id === cid)?.name[language] ||
                    cid;
                  return (
                    <button
                      key={cid}
                      type="button"
                      title={label}
                      aria-label={label}
                      onClick={() => updatePatch({ profileColorId: cid })}
                      className={`h-6 w-6 rounded-full border transition ${
                        selected
                          ? 'scale-110 ring-2 ring-brand-600 ring-offset-2 border-white'
                          : 'border-black/15 hover:scale-105'
                      }`}
                      style={{ backgroundColor: PROFILE_COLOR_HEX[cid] || '#ccc' }}
                    />
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowAllColors((v) => !v)}
                className="inline-flex items-center gap-0.5 text-xs font-black text-brand-600 hover:underline"
              >
                <span>{showAllColors ? L('收起', 'Less', '閉じる') : L('全部 17 色', 'All 17', '全17色')}</span>
                {showAllColors ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            </div>

            {activeSwatchSrc && showAllColors && (
              <div className="flex items-center gap-3 rounded-xl border border-[#E4E7E0] bg-[#FAFBF9] p-2">
                <img
                  src={activeSwatchSrc}
                  alt={activeColorName}
                  loading="lazy"
                  className="h-10 w-8 rounded-lg border border-black/10 object-cover"
                />
                <div className="text-[11px]">
                  <div className="font-black text-[#14211D]">{activeColorName} · {L('实物铝样板', 'Real Swatch', '実物色見本')}</div>
                  <div className="font-medium text-[#64726C]">
                    {activeProcessLabel} ·{' '}
                    {activeSurface?.surfaceCutEnd === 'colored'
                      ? L('截面同色', 'Colored cut ends', '同色断面')
                      : L('截面本色', 'Natural cut ends', '素地断面')}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2B. Accessory / Bracket Color */}
          {normalized.kind !== 'display_rack_3_0' && (
            <div className="space-y-2 rounded-xl border border-[#ECEFEA] bg-[#FAFBF9] p-2.5" data-testid="diy-light-accessory-color">
              <div className="flex items-center justify-between text-xs">
                <span className="font-black text-[#14211D]">{L('配件颜色', 'Hardware Color', '金具カラー')}</span>
                <span className="truncate font-bold text-[#5C6A64]">{accessoryColorLabel}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowCustomAccessorySwatches(false);
                    updatePatch({ accessoryColorId: 'natural' });
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-black transition ${
                    effectiveAccessoryMode === 'natural'
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-[#DCE1D9] bg-white text-[#52605A] hover:border-brand-600'
                  }`}
                >
                  {L('银白本色', 'Natural Silver', '素地シルバー')}
                </button>
                {canFollowFrame && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowCustomAccessorySwatches(false);
                      updatePatch({ accessoryColorId: 'follow_profile' });
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-black transition ${
                      accessoryMode === 'follow_profile'
                        ? 'border-brand-600 bg-brand-600 text-white'
                        : 'border-[#DCE1D9] bg-white text-[#52605A] hover:border-brand-600'
                    }`}
                  >
                    {L('跟随框架同色', 'Match Frame', 'フレーム同色')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowCustomAccessorySwatches((v) => !v)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-black transition ${
                    showCustomAccessorySwatches || (accessoryMode !== 'natural' && accessoryMode !== 'follow_profile')
                      ? 'border-brand-600 bg-brand-50 text-brand-700'
                      : 'border-[#DCE1D9] bg-white text-[#52605A] hover:border-brand-600'
                  }`}
                >
                  {L('自选配件色', 'Pick Color', '個別選択')}
                </button>
              </div>
              {(showCustomAccessorySwatches || (accessoryMode !== 'natural' && accessoryMode !== 'follow_profile')) && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {accessorySurfaceColors.map((c) => {
                    const selected = accessoryMode !== 'follow_profile' && resolvedAccessoryColorId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        title={c.name[language]}
                        aria-label={`Accessory ${c.name[language]}`}
                        onClick={() => updatePatch({ accessoryColorId: c.id })}
                        className={`h-6 w-6 rounded-full border transition ${
                          selected
                            ? 'scale-110 ring-2 ring-brand-600 ring-offset-1 border-white'
                            : 'border-black/15 hover:scale-105'
                        }`}
                        style={{ backgroundColor: PROFILE_COLOR_HEX[c.id] || c.hex || '#ccc' }}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 2C. Marine Board / Panel Color */}
          <div className="space-y-2 rounded-xl border border-[#ECEFEA] bg-[#FAFBF9] p-2.5" data-testid="diy-light-board-color">
            <div className="flex items-center justify-between text-xs">
              <span className="font-black text-[#14211D]">{L('板材颜色', 'Board Color', '板材カラー')}</span>
              <span className="truncate font-bold text-[#5C6A64]">{boardColorLabel}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(showAllBoardColors
                  ? boardSurfaceColors.map((c) => c.id)
                  : QUICK_BOARD_COLOR_IDS.filter((cid) => cid === 'wood_natural' || boardSurfaceColors.some((c) => c.id === cid))
                ).map((cid) => {
                  const selected = resolvedBoardColorId === cid;
                  const label =
                    cid === 'wood_natural'
                      ? L('桦木原色', 'Natural Birch', 'バーチ原色')
                      : boardSurfaceColors.find((c) => c.id === cid)?.name[language] ||
                        MARINE_BOARD_COLORS.find((c) => c.id === cid)?.name[language] ||
                        cid;
                  return (
                    <button
                      key={cid}
                      type="button"
                      title={label}
                      aria-label={`Board ${label}`}
                      onClick={() => updatePatch({ marineBoardColorId: cid })}
                      className={`h-6 w-6 rounded-full border transition ${
                        selected
                          ? 'scale-110 ring-2 ring-brand-600 ring-offset-1 border-white'
                          : 'border-black/15 hover:scale-105'
                      }`}
                      style={{ backgroundColor: PROFILE_COLOR_HEX[cid] || '#d9b382' }}
                    />
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setShowAllBoardColors((v) => !v)}
                className="inline-flex items-center gap-0.5 text-xs font-black text-brand-600 hover:underline"
              >
                <span>{showAllBoardColors ? L('收起', 'Less', '閉じる') : L('更多板色', 'More', '全色')}</span>
                {showAllBoardColors ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </section>

        {/* 3. Columns / Layers / Frame / Base + Doors, Shelves & Side Panels */}
        <section className={`${mobileSection === 'structure' ? 'block' : 'hidden xl:block'} space-y-3 border-t border-[#ECEFEA] pt-3`}>
          {normalized.kind === 'display_rack_3_0' ? (
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-[#E4E7E0] bg-[#FAFBF9] p-2.5">
                <div className="text-[11px] font-bold text-[#62706A]">{L('上部展示层板', 'Upper Shelves', '上部展示棚')}</div>
                <div className="mt-1.5 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => updatePatch({ upperLevels: Math.max(0, (normalized.upperLevels ?? 3) - 1) })}
                    className="h-7 w-7 rounded-lg border border-[#D8DDD5] bg-white font-black"
                  >
                    −
                  </button>
                  <span className="text-sm font-black">{normalized.upperLevels ?? 3} {L('层', '', '段')}</span>
                  <button
                    type="button"
                    onClick={() => updatePatch({ upperLevels: Math.min(4, (normalized.upperLevels ?? 3) + 1) })}
                    className="h-7 w-7 rounded-lg border border-[#D8DDD5] bg-white font-black"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[#E4E7E0] bg-[#FAFBF9] p-2.5">
                <div className="text-[11px] font-bold text-[#62706A]">{L('底部抽屉层数', 'Lower Drawers', '下部引出し')}</div>
                <div className="mt-1.5 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => updatePatch({ layers: Math.max(3, normalized.layers - 1) })}
                    className="h-7 w-7 rounded-lg border border-[#D8DDD5] bg-white font-black"
                  >
                    −
                  </button>
                  <span className="text-sm font-black">{normalized.layers} {L('层', '', '段')}</span>
                  <button
                    type="button"
                    onClick={() => updatePatch({ layers: Math.min(7, normalized.layers + 1) })}
                    className="h-7 w-7 rounded-lg border border-[#D8DDD5] bg-white font-black"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          ) : normalized.kind === 'printer_rack' ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-[#E4E7E0] bg-[#FAFBF9] p-2.5">
                  <div className="text-[11px] font-bold text-[#62706A]">{L('底部滑轨抽屉', 'Bottom Drawers', '下部引出し')}</div>
                  <div className="mt-1.5 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => updatePatch({ layers: Math.max(1, normalized.layers - 1) })}
                      className="h-7 w-7 rounded-lg border border-[#D8DDD5] bg-white font-black"
                    >
                      −
                    </button>
                    <span className="text-sm font-black">{normalized.layers} {L('层', 'drw', '段')}</span>
                    <button
                      type="button"
                      onClick={() => updatePatch({ layers: Math.min(4, normalized.layers + 1) })}
                      className="h-7 w-7 rounded-lg border border-[#D8DDD5] bg-white font-black"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E4E7E0] bg-[#FAFBF9] p-2.5">
                  <div className="text-[11px] font-bold text-[#62706A]">{L('上部耗材层板', 'Upper Shelves', '上部耗材棚')}</div>
                  <div className="mt-1.5 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => updatePatch({ upperLevels: Math.max(0, (normalized.upperLevels ?? 1) - 1) })}
                      className="h-7 w-7 rounded-lg border border-[#D8DDD5] bg-white font-black"
                    >
                      −
                    </button>
                    <span className="text-sm font-black">{normalized.upperLevels ?? 1} {L('层', 'shf', '段')}</span>
                    <button
                      type="button"
                      onClick={() => updatePatch({ upperLevels: Math.min(3, (normalized.upperLevels ?? 1) + 1) })}
                      className="h-7 w-7 rounded-lg border border-[#D8DDD5] bg-white font-black"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-black text-[#37453F]">{L('骨架规格', 'Frame Series', 'フレーム規格')}</span>
                <select
                  aria-label="Printer rack frame option"
                  value={normalized.frameOption || '3030'}
                  onChange={(e) => updatePatch({ frameOption: e.target.value as WardrobeFrameOption })}
                  className="rounded-xl border border-[#D8DDD5] bg-[#FAFBF9] px-2.5 py-1.5 text-xs font-black text-[#14211D] outline-none"
                >
                  <option value="3030">{L('3030 重载 + 18mm 板', '3030 + 18mm', '3030 + 18mm板')}</option>
                  <option value="2047_2020">{L('2047 封边 + 12mm 板', '2047 Sealed + 12mm', '2047封止 + 12mm板')}</option>
                </select>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-black text-[#37453F]">{L('底部支撑', 'Base Support', '脚部仕様')}</span>
                <select
                  aria-label="Printer rack base option"
                  value={normalized.baseOption || 'foot'}
                  onChange={(e) => updatePatch({ baseOption: e.target.value as WardrobeBaseOption })}
                  className="rounded-xl border border-[#D8DDD5] bg-[#FAFBF9] px-2.5 py-1.5 text-xs font-black text-[#14211D] outline-none"
                >
                  <option value="foot">{L('M8 减振调平杯脚（贴合立柱）', 'M8 Anti-Vibration Feet', 'M8防振アジャスター脚')}</option>
                  <option value="caster">{L('M8 带刹万向脚轮', 'M8 Locking Casters', 'M8ストッパー付キャスター')}</option>
                  <option value="none">{L('立柱平齐直接落地', 'Direct Floor Mount', '直置き')}</option>
                </select>
              </div>
            </div>
          ) : normalized.kind === 'l_corner_rack' ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-[#E4E7E0] bg-[#FAFBF9] p-2">
                  <div className="text-[10px] font-bold text-[#62706A]">{L('主段列数', 'Main Bays', '主列数')}</div>
                  <div className="mt-1 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => updatePatch({ columns: Math.max(1, normalized.columns - 1) })}
                      className="h-6 w-6 rounded-md border border-[#D8DDD5] bg-white text-xs font-black"
                    >
                      −
                    </button>
                    <span className="text-xs font-black">{normalized.columns}{L('列', '', '列')}</span>
                    <button
                      type="button"
                      onClick={() => updatePatch({ columns: normalized.columns + 1 })}
                      className="h-6 w-6 rounded-md border border-[#D8DDD5] bg-white text-xs font-black"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E4E7E0] bg-[#FAFBF9] p-2">
                  <div className="text-[10px] font-bold text-[#62706A]">{L('转角列数', 'L-Bays', 'L字列数')}</div>
                  <div className="mt-1 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => updatePatch({ returnColumns: Math.max(1, (normalized.returnColumns || 1) - 1) })}
                      className="h-6 w-6 rounded-md border border-[#D8DDD5] bg-white text-xs font-black"
                    >
                      −
                    </button>
                    <span className="text-xs font-black">{normalized.returnColumns || 1}{L('列', '', '列')}</span>
                    <button
                      type="button"
                      onClick={() => updatePatch({ returnColumns: (normalized.returnColumns || 1) + 1 })}
                      className="h-6 w-6 rounded-md border border-[#D8DDD5] bg-white text-xs font-black"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E4E7E0] bg-[#FAFBF9] p-2">
                  <div className="text-[10px] font-bold text-[#62706A]">{L('中间层数', 'Shelves', '中間段数')}</div>
                  <div className="mt-1 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => updatePatch({ layers: Math.max(1, normalized.layers - 1) })}
                      className="h-6 w-6 rounded-md border border-[#D8DDD5] bg-white text-xs font-black"
                    >
                      −
                    </button>
                    <span className="text-xs font-black">{normalized.layers}{L('层', '', '段')}</span>
                    <button
                      type="button"
                      onClick={() => updatePatch({ layers: normalized.layers + 1 })}
                      className="h-6 w-6 rounded-md border border-[#D8DDD5] bg-white text-xs font-black"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <select
                  aria-label="L-corner direction"
                  value={normalized.cornerSide || 'right'}
                  onChange={(e) => updatePatch({ cornerSide: e.target.value as 'left' | 'right' })}
                  className="rounded-xl border border-[#D8DDD5] bg-[#FAFBF9] px-2.5 py-1.5 text-xs font-black text-[#14211D] outline-none"
                >
                  <option value="right">{L('右侧向前延伸 (右转L)', 'Right L-Return', '右L字折返し')}</option>
                  <option value="left">{L('左侧向前延伸 (左转L)', 'Left L-Return', '左L字折返し')}</option>
                </select>
                <select
                  aria-label="L-corner frame series"
                  value={normalized.frameOption || '3030'}
                  onChange={(e) => updatePatch({ frameOption: e.target.value as WardrobeFrameOption })}
                  className="rounded-xl border border-[#D8DDD5] bg-[#FAFBF9] px-2.5 py-1.5 text-xs font-black text-[#14211D] outline-none"
                >
                  <option value="3030">{L('3030 重载 + 18mm 板', '3030 + 18mm', '3030 + 18mm')}</option>
                  <option value="2040_2020">{L('2040 纤细 + 12mm 板', '2040 + 12mm', '2040 + 12mm')}</option>
                  <option value="2047_2020">{L('2047 封边 + 12mm 板', '2047 + 12mm', '2047 + 12mm')}</option>
                </select>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-[#E4E7E0] bg-[#FAFBF9] p-2.5">
                  <div className="text-[11px] font-bold text-[#62706A]">{L('横向列数', 'Columns', '列数')}</div>
                  <div className="mt-1.5 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => updatePatch({ columns: Math.max(1, normalized.columns - 1) })}
                      className="h-7 w-7 rounded-lg border border-[#D8DDD5] bg-white font-black"
                    >
                      −
                    </button>
                    <span className="text-sm font-black">{normalized.columns} {L('列', 'bays', '列')}</span>
                    <button
                      type="button"
                      onClick={() => updatePatch({ columns: normalized.columns + 1 })}
                      className="h-7 w-7 rounded-lg border border-[#D8DDD5] bg-white font-black"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E4E7E0] bg-[#FAFBF9] p-2.5">
                  <div className="text-[11px] font-bold text-[#62706A]">
                    {normalized.kind === 'calligraphy_cabinet'
                      ? L('收纳篓层数', 'Basket Rows', 'ボックス段数')
                      : L('中间层板数', 'Inner Shelves', '中間棚段数')}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => updatePatch({ layers: Math.max(normalized.kind === 'calligraphy_cabinet' ? 1 : 0, normalized.layers - 1) })}
                      className="h-7 w-7 rounded-lg border border-[#D8DDD5] bg-white font-black"
                    >
                      −
                    </button>
                    <span className="text-sm font-black">{normalized.layers} {L('层', 'lvls', '段')}</span>
                    <button
                      type="button"
                      onClick={() => updatePatch({ layers: normalized.layers + 1 })}
                      className="h-7 w-7 rounded-lg border border-[#D8DDD5] bg-white font-black"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {normalized.kind === 'wardrobe' && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                  <label className="block">
                    <span className="mb-1 block text-[10px] font-black text-[#62706A]">{L('骨架与板厚', 'Frame Series', 'フレーム規格')}</span>
                    <select
                      aria-label="Wardrobe frame option"
                      value={normalized.frameOption || '3030'}
                      onChange={(e) => {
                        const nextFrame = e.target.value as WardrobeFrameOption;
                        const nextBase: WardrobeBaseOption =
                          nextFrame === '2040_2020'
                            ? 'none'
                            : normalized.presetId === 'rolling-cart'
                              ? 'caster'
                              : nextFrame === '2047_2020'
                                ? 'caster'
                                : normalized.baseOption || 'foot';
                        updatePatch({ frameOption: nextFrame, baseOption: nextBase });
                      }}
                      className="w-full rounded-xl border border-[#D8DDD5] bg-[#FAFBF9] px-2.5 py-1.5 text-xs font-black text-[#14211D] outline-none"
                    >
                      <option value="3030">{L('3030 重载 + 18mm 板', '3030 + 18mm Birch', '3030 + 18mm板')}</option>
                      {normalized.presetId !== 'rolling-cart' && (
                        <option value="2040_2020">{L('2040 纤细 + 12mm 板', '2040+2020 + 12mm', '2040 + 12mm板')}</option>
                      )}
                      <option value="2047_2020">{L('2047 封边 + 12mm 板', '2047 Sealed + 12mm', '2047封止 + 12mm板')}</option>
                    </select>
                  </label>

                  {normalized.presetId === 'rolling-cart' ? (
                    <div className="block">
                      <span className="mb-1 block text-[10px] font-black text-[#62706A]">{L('底部支撑', 'Base Support', '脚部仕様')}</span>
                      <div className="rounded-xl border border-[#D8DDD5] bg-[#F4F5F1] px-2.5 py-1.5 text-xs font-black text-[#14211D]">
                        {L('四角 M8 万向轮（标配）', '4× M8 Swivel Casters (standard)', 'M8キャスター×4（標準）')}
                      </div>
                    </div>
                  ) : (normalized.frameOption === '3030' || normalized.frameOption === '2047_2020') && (
                    <label className="block">
                      <span className="mb-1 block text-[10px] font-black text-[#62706A]">{L('底部支撑', 'Base Support', '脚部仕様')}</span>
                      <select
                        aria-label="Base support option"
                        value={normalized.baseOption || 'foot'}
                        onChange={(e) => updatePatch({ baseOption: e.target.value as WardrobeBaseOption })}
                        className="w-full rounded-xl border border-[#D8DDD5] bg-[#FAFBF9] px-2.5 py-1.5 text-xs font-black text-[#14211D] outline-none"
                      >
                        <option value="foot">{L('M8 调平杯脚（贴合立柱）', 'M8 Leveling Feet', 'M8アジャスター脚')}</option>
                        <option value="caster">{L('M8 万向脚轮（推车/移动）', 'M8 Swivel Casters', 'M8キャスター')}</option>
                        <option value="none">{L('无脚直接落地', 'Floor Standing', '直置き')}</option>
                      </select>
                    </label>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 4. Shelves, Side/Back Panels & Cabinet Doors right inside Light Custom */}
          {supportsEnclosurePanels && (
            <div className="space-y-2.5 rounded-2xl border border-brand-200/70 bg-brand-50/40 p-3" data-testid="diy-light-enclosure-tools">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-black text-[#14211D]">
                  <Layers className="h-3.5 w-3.5 text-brand-600" />
                  {L('层板 · 侧板 · 柜门选配', 'Shelves, Side Panels & Doors', '棚板・側板・扉オプション')}
                </span>
                <span className="text-[10px] font-bold text-brand-700">{L('实时同步总价', 'Live priced', 'リアルタイム加算')}</span>
              </div>

              {/* 4A. Shelf Style & Quick Layer Add */}
              {normalized.kind === 'wardrobe' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-2.5 py-2 border border-[#E4E7E0]">
                  <span className="text-[11px] font-black text-[#37453F]">{L('层板样式', 'Shelf Style', '棚板仕様')}</span>
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { id: 'inset', label: L('内嵌层板', 'Inset', '内嵌め') },
                        { id: 'full', label: L('全盖整层板', 'Full Span', '全かぶせ') },
                      ] as const
                    ).map((modeOpt) => (
                      <button
                        key={modeOpt.id}
                        type="button"
                        onClick={() => updatePatch({ shelfOverlayMode: modeOpt.id })}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-black transition ${
                          (normalized.shelfOverlayMode || 'inset') === modeOpt.id
                            ? 'bg-brand-600 text-white'
                            : 'bg-[#F4F5F1] text-[#52605A] hover:text-[#14211D]'
                        }`}
                      >
                        {modeOpt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 4B. Left / Right / Back Side Panels */}
              <div className="space-y-2 rounded-xl bg-white px-2.5 py-2 border border-[#E4E7E0]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-[#37453F]">{L('加装侧板 / 背板', 'Side & Back Panels', '側板・背板')}</span>
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { key: 'left', label: L('左侧板', 'Left', '左側板') },
                        { key: 'right', label: L('右侧板', 'Right', '右側板') },
                        { key: 'back', label: L('背板', 'Back', '背板') },
                      ] as const
                    )
                      .filter((side) => side.key !== 'back' || supportsBackPanel)
                      .map((side) => {
                      const active = Boolean(normalized.sidePanels?.[side.key]);
                      return (
                        <button
                          key={side.key}
                          type="button"
                          data-testid={`diy-light-side-${side.key}`}
                          onClick={() => toggleSidePanel(side.key)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-black transition ${
                            active
                              ? 'border-brand-600 bg-brand-600 text-white'
                              : 'border-[#DCE1D9] bg-[#FAFBF9] text-[#52605A] hover:border-brand-600'
                          }`}
                        >
                          {active ? `✓ ${side.label}` : `+ ${side.label}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {(normalized.sidePanels?.left || normalized.sidePanels?.right || normalized.sidePanels?.back) && (
                  <div className="flex items-center justify-between gap-2 border-t border-[#F0F2EE] pt-1.5 text-[11px]">
                    <span className="font-bold text-[#62706A]">{L('侧/背板材质', 'Panel Type', 'パネル種類')}</span>
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { id: 'marine', label: L('12mm 实心海洋板', '12mm Marine', '12mmマリン板') },
                          { id: 'pegboard', label: L('2mm 铝洞洞板(可挂物)', '2mm Aluminum Pegboard', '2mmアルミ有孔ボード') },
                        ] as const
                      ).map((pt) => (
                        <button
                          key={pt.id}
                          type="button"
                          onClick={() => updatePatch({ sidePanelType: pt.id })}
                          className={`rounded-md px-2 py-0.5 text-[11px] font-black transition ${
                            (normalized.sidePanelType || 'pegboard') === pt.id
                              ? 'bg-brand-100 text-brand-700'
                              : 'text-[#62706A] hover:bg-[#F4F5F1]'
                          }`}
                        >
                          {pt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 4C. Cabinet Doors (front-opening straight cabinets & upper printer chamber) */}
              {supportsDoors && (
                <div className="space-y-2 rounded-xl bg-white px-2.5 py-2 border border-[#E4E7E0]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-black text-[#37453F]">
                      <PanelTop className="h-3.5 w-3.5 text-brand-600" />
                      {normalized.kind === 'printer_rack'
                        ? L('上部打印仓柜门', 'Upper Chamber Door', '上部チャンバー扉')
                        : L('正面柜门', 'Cabinet Doors', '前面扉')}
                    </span>
                    <button
                      type="button"
                      data-testid="diy-light-toggle-doors"
                      onClick={() => updatePatch({ withDoors: !normalized.withDoors })}
                      className={`rounded-lg border px-3 py-1 text-[11px] font-black transition ${
                        normalized.withDoors
                          ? 'border-brand-600 bg-brand-600 text-white'
                          : 'border-[#DCE1D9] bg-[#FAFBF9] text-[#52605A] hover:border-brand-600'
                      }`}
                    >
                      {normalized.withDoors
                        ? L('✓ 已加装柜门（点击移除）', '✓ Doors Installed', '✓ 扉あり')
                        : L('+ 增加柜门', '+ Add Doors', '+ 扉を追加')}
                    </button>
                  </div>

                  {normalized.withDoors && (
                    <div className="grid grid-cols-3 gap-1.5 border-t border-[#F0F2EE] pt-2 text-[11px]">
                      <select
                        aria-label="Door leaf mode"
                        value={normalized.doorLeafMode || 'double'}
                        onChange={(e) => updatePatch({ doorLeafMode: e.target.value as 'single' | 'double' })}
                        className="rounded-lg border border-[#D8DDD5] bg-[#FAFBF9] px-1.5 py-1 text-[11px] font-black text-[#14211D] outline-none"
                      >
                        <option value="double">{L('对开门', 'Double', '両開き')}</option>
                        <option value="single">{L('单开门', 'Single', '片開き')}</option>
                      </select>
                      <select
                        aria-label="Door overlay mode"
                        value={fullDoorDisabled && normalized.doorOverlay === 'full' ? 'half' : normalized.doorOverlay || 'half'}
                        onChange={(e) => updatePatch({ doorOverlay: e.target.value as 'full' | 'half' | 'inset' })}
                        className="rounded-lg border border-[#D8DDD5] bg-[#FAFBF9] px-1.5 py-1 text-[11px] font-black text-[#14211D] outline-none"
                      >
                        <option value="full" disabled={fullDoorDisabled}>{L('全盖', 'Full', '全かぶせ')}</option>
                        <option value="half">{L('半盖', 'Half', '半かぶせ')}</option>
                        <option value="inset">{L('内嵌', 'Inset', 'インセット')}</option>
                      </select>
                      <select
                        aria-label="Door material"
                        value={normalized.doorMaterial || 'aluminum'}
                        onChange={(e) => updatePatch({ doorMaterial: e.target.value as 'aluminum' | 'marine' | 'pegboard' })}
                        className="rounded-lg border border-[#D8DDD5] bg-[#FAFBF9] px-1.5 py-1 text-[11px] font-black text-[#14211D] outline-none"
                      >
                        <option value="aluminum">{L('铝框门', 'Aluminum', 'アルミ扉')}</option>
                        <option value="marine">{L('海洋板门', 'Birch Wood', 'バーチ扉')}</option>
                        <option value="pegboard">{L('洞洞板门', 'Pegboard', '有孔ボード扉')}</option>
                      </select>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Sticky Pricing + Actions Footer */}
      <div className="space-y-3 border-t border-[#E6E9E3] pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm font-black text-[#14211D]">
            {shippingEstimate ? L('预计到手价', 'Estimated Landed Total', '送料込み概算合計') : L('预计商品价', 'Product Total', '商品合計')}
          </span>
          <span className="text-3xl font-black tracking-tight text-brand-600" data-testid="diy-light-landed-price">
            {currency}
            {Math.round(displayLanded).toLocaleString()}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#6A7771]">
          <span>
            {L('商品', 'Goods', '商品')} {currency}
            {Math.round(productTotal).toLocaleString()}
            {shippingEstimate
              ? `  +  ${L('运费', 'Shipping', '送料')} ${currency}${Math.round(shippingEstimate.fee)} (${SHIPPING_METHOD_NAMES[shippingEstimate.cheapest][language]})`
              : ''}
          </span>

          <select
            aria-label="Shipping province"
            value={estimateProvince}
            onChange={(e) => onChangeProvince(e.target.value)}
            className="rounded-lg border border-[#DCE1D9] bg-[#FAFBF9] px-2 py-1 text-xs font-black text-[#14211D] outline-none"
          >
            <option value="">{L('不含运费', 'No shipping', '送料別')}</option>
            {DESIGNER_SHIPPING_PROVINCES.map((prov) => (
              <option key={prov} value={prov}>
                {prov}
              </option>
            ))}
          </select>
        </div>

        {/* Dual Action Buttons: 查看清单 + 加入购物车 */}
        <div className="grid grid-cols-12 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setShowBomModal(true)}
            className="col-span-4 inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#D4DAD2] bg-white px-3 py-3.5 text-xs font-black text-[#14211D] transition hover:border-brand-600 hover:text-brand-600"
          >
            <ListChecks className="h-4 w-4 shrink-0" />
            <span>{L('查看清单', 'BOM List', '部品明細')}</span>
          </button>

          <NumericActionButton
            type="button"
            disabled={!hasItems}
            onClick={onAddToCart}
            className="col-span-8 inline-flex items-center justify-center gap-2 rounded-2xl bg-brand-600 px-4 py-3.5 text-sm font-black text-white shadow-lg shadow-brand-600/20 transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <ShoppingBag className="h-4 w-4 shrink-0" />
            <span>
              {inCart
                ? L('更新购物车方案', 'Update Cart', 'カートを更新')
                : L('加入购物车', 'Add to Cart', 'カートに追加')}
            </span>
          </NumericActionButton>
        </div>

        {/* Pro Mode Unlock Link */}
        <button
          type="button"
          onClick={onUnlockProMode}
          className="flex w-full items-center justify-center gap-1.5 pt-1 text-xs font-black text-brand-600 transition hover:underline"
          data-testid="diy-unlock-pro-edit"
        >
          <Wrench className="h-3.5 w-3.5" />
          <span>
            {L(
              '切换到专业编辑（保留当前模型，自由增减单根型材或编辑孔位）',
              'Switch to Pro 3D Editing (keep model & edit individual profiles/holes)',
              'プロ編集へ切替（現在のモデルを保ち個別の形材・穴を編集）',
            )}
          </span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Material BOM Inspection Modal */}
      {showBomModal && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowBomModal(false)}
        >
          <div
            className="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#ECEFEA] px-6 py-4">
              <div>
                <h3 className="text-base font-black text-[#14211D]">
                  {preset.title[language]} · {L('完整材料与配件清单', 'Material & Hardware BOM', '部品・加工リスト')}
                </h3>
                <p className="text-xs font-bold text-[#6A7771]">
                  {normalized.widthMm} × {normalized.heightMm} × {normalized.depthMm} mm · {activeColorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBomModal(false)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-5">
              {bomRows.map((row) => (
                <div
                  key={row.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#ECEFEA] bg-[#FAFBF9] px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-black text-[#14211D]">{row.label}</div>
                    {row.detail && <div className="mt-0.5 truncate text-[11px] font-medium text-[#6A7771]">{row.detail}</div>}
                  </div>
                  <span className="shrink-0 rounded-lg bg-brand-50 px-2.5 py-1 font-black text-brand-600">
                    × {row.count}
                  </span>
                </div>
              ))}
              {screwEstimateCount > 0 && (
                <div className="rounded-xl bg-brand-50 px-3.5 py-2.5 text-xs font-bold text-brand-600">
                  {L(
                    `配套连接螺丝预估配发：${screwEstimateCount} 颗（按孔位自动核算并含每规格 2 颗备用）`,
                    `Estimated screws included: ${screwEstimateCount} pcs (incl. 2 spares per spec)`,
                    `取付ねじ配布予定：${screwEstimateCount}本（各規格予備2本含む）`,
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DesignerLightCustomPanel;
