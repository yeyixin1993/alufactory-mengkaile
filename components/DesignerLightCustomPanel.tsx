import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Eye,
  Info,
  ListChecks,
  RotateCcw,
  ShoppingBag,
  Wrench,
  X,
} from 'lucide-react';
import { getColorSwatchPhotoSrc, PROFILE_COLORS, SHIPPING_METHOD_NAMES, type ShippingMethod } from '../constants';
import { availableSurfaceColors, type ColorProcessCatalog } from '../data/profileColorProcesses';
import type { Language } from '../types';
import { DESIGNER_SHIPPING_PROVINCES } from '../utils/designerLandedEstimate';
import {
  getLightCustomPreset,
  LIGHT_CUSTOM_PRESETS,
  normalizeLightCustomConfig,
  PROFILE_COLOR_HEX,
  resolveLightCustomSurface,
  type LightCustomConfig,
  type LightCustomPresetId,
} from '../utils/lightCustomPresets';
import type { WardrobeFrameOption } from '../utils/parametricFurniture';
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
  const [showBomModal, setShowBomModal] = useState(false);

  const allColors = useMemo(() => availableSurfaceColors(processCatalog), [processCatalog]);
  const maxMemberLength = Math.max(normalized.widthMm, normalized.heightMm, normalized.depthMm);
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

  const ceilingMinCm = Math.ceil((normalized.heightMm + 100) / 10);
  const displayLanded = shippingEstimate ? shippingEstimate.landed : productTotal;

  const updatePatch = (patch: Partial<LightCustomConfig>) => {
    onChangeConfig(normalizeLightCustomConfig({ ...normalized, ...patch }));
  };

  return (
    <div className="flex h-full flex-col justify-between gap-4 text-[#14211D]" data-testid="diy-light-custom-panel">
      <div className="space-y-4">
        {/* Preset Quick Switcher */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {LIGHT_CUSTOM_PRESETS.map((p) => {
            const active = p.id === normalized.presetId;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onChangeConfig(p.defaults)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-black transition ${
                  active
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'border border-[#DCE1D9] bg-[#F7F8F5] text-[#52605A] hover:border-brand-600'
                }`}
              >
                {p.title[language]}
              </button>
            );
          })}
        </div>

        {/* Title & Restore Default */}
        <div className="flex items-start justify-between gap-3 border-b border-[#ECEFEA] pb-3.5">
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

        {/* Mobile Sub-Tabs (`尺寸 | 配色 | 结构` — 33-mobile-easy.png) */}
        <div className="flex gap-6 border-b border-[#ECEFEA] xl:hidden">
          {(
            [
              { id: 'size', label: L('尺寸', 'Size', '寸法') },
              { id: 'color', label: L('配色', 'Color', 'カラー') },
              { id: 'structure', label: L('层数与结构', 'Layout', '段数・構造') },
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
        <section className={`${mobileSection === 'size' ? 'block' : 'hidden xl:block'} space-y-3`}>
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
            <div className="space-y-3">
              {[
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
              ].map((dim) => (
                <div key={dim.key} className="flex items-center gap-3">
                  <span className="w-10 shrink-0 text-xs font-black text-[#37453F]">{dim.label}</span>
                  <input
                    type="range"
                    aria-label={dim.label}
                    min={dim.min}
                    max={dim.max}
                    step={10}
                    value={dim.value}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (dim.key === 'widthMm' && normalized.kind === 'wardrobe') {
                        const autoCols = val >= 2200 ? 4 : val >= 1450 ? 3 : val >= 850 ? 2 : 1;
                        updatePatch({ widthMm: val, columns: autoCols });
                      } else {
                        updatePatch({ [dim.key]: val });
                      }
                    }}
                    className="h-1.5 flex-1 cursor-pointer accent-brand-600"
                  />
                  <div className="flex w-24 shrink-0 items-center rounded-xl border border-[#D8DDD5] bg-[#FAFBF9] px-2.5 py-1.5">
                    <DraftNumberInput
                      type="number"
                      min={dim.min}
                      max={dim.max}
                      value={dim.value}
                      onChange={(e) => updatePatch({ [dim.key]: Number(e.target.value) || dim.min })}
                      className="w-full bg-transparent text-right text-xs font-black text-[#14211D] outline-none"
                    />
                    <span className="ml-1 text-[11px] font-bold text-[#7D8A84]">mm</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Ceiling Clearance & 175cm Human Scale Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-50 px-3 py-2 text-[11px] font-bold text-brand-800">
            <span className="inline-flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 shrink-0 text-brand-600" />
              {L(
                `建议室内层高至少 ${ceilingMinCm} cm（预留 10 cm）`,
                `Recommended ceiling ≥ ${ceilingMinCm} cm`,
                `推奨天井高 ${ceilingMinCm} cm以上`,
              )}
            </span>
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

        {/* 2. Frame Color */}
        <section className={`${mobileSection === 'color' ? 'block' : 'hidden xl:block'} space-y-2.5 border-t border-[#ECEFEA] pt-3.5`}>
          <div className="flex items-center justify-between text-xs">
            <span className="font-black text-[#14211D]">{L('框架颜色', 'Frame Color', 'フレーム色')}</span>
            <span className="font-bold text-[#5C6A64]">
              {activeColorName} · {activeProcessLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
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
                    className={`h-7 w-7 rounded-full border transition ${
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
              <span>{showAllColors ? L('收起颜色', 'Less', '閉じる') : L('全部 17 色', 'All 17 Colors', '全17色')}</span>
              {showAllColors ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>

          {activeSwatchSrc && showAllColors && (
            <div className="flex items-center gap-3 rounded-xl border border-[#E4E7E0] bg-[#FAFBF9] p-2">
              <img
                src={activeSwatchSrc}
                alt={activeColorName}
                loading="lazy"
                className="h-11 w-9 rounded-lg border border-black/10 object-cover"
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
        </section>

        {/* 3. Columns / Shelf Layers / Frame Spec */}
        <section className={`${mobileSection === 'structure' ? 'block' : 'hidden xl:block'} space-y-3 border-t border-[#ECEFEA] pt-3.5`}>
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
                      onClick={() => updatePatch({ layers: Math.max(1, normalized.layers - 1) })}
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
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-black text-[#37453F]">{L('骨架与板厚', 'Frame Series', 'フレーム規格')}</span>
                  <select
                    aria-label="Wardrobe frame option"
                    value={normalized.frameOption || '3030'}
                    onChange={(e) => updatePatch({ frameOption: e.target.value as WardrobeFrameOption })}
                    className="rounded-xl border border-[#D8DDD5] bg-[#FAFBF9] px-2.5 py-1.5 text-xs font-black text-[#14211D] outline-none"
                  >
                    <option value="3030">{L('3030 重载铝材 + 18mm 海洋板', '3030 + 18mm Birch', '3030 + 18mm板')}</option>
                    <option value="2040_2020">{L('2040+2020 纤细款 + 12mm UV 板', '2040+2020 + 12mm UV', '2040+2020 + 12mm板')}</option>
                    <option value="2047_2020">{L('2047 封边带轮款 + 12mm UV 板', '2047 Sealed + Casters', '2047封止＋キャスター')}</option>
                  </select>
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
              '解锁专业自由编辑（保留当前尺寸，单独加柜门 / 改孔位）',
              'Unlock Pro 3D Editing (add doors or edit individual holes)',
              'プロ自由編集モードへ（現在の寸法を保ち扉追加・穴編集）',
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
