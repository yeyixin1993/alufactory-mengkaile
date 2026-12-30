import React, { useEffect, useMemo, useState } from 'react';
import LightColumnEditor, { type ColumnEditorProps } from './LightColumnEditor';
import { lightColumnDoor, lightHasDoors } from '../utils/lightCustomColumns';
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
import { availableSurfaceColors, getColorMaxProfileLengthMm, type ColorProcessCatalog } from '../data/profileColorProcesses';
import type { Language } from '../types';
import { DESIGNER_SHIPPING_PROVINCES } from '../utils/designerLandedEstimate';
import {
  estimateLightCustomPriceCny,
  getLightCustomPreset,
  getPrinterRackLayout,
  LIGHT_CUSTOM_PRESETS,
  lightCustomFrameDimensions,
  naturalWardrobeColumns,
  naturalWardrobeLayers,
  normalizeLightCustomConfig,
  PROFILE_COLOR_HEX,
  resolveLightCustomAccessoryColorId,
  resolveLightCustomBoardColorId,
  resolveLightCustomPanelThickness,
  resolveLightCustomSurface,
  type LightCustomConfig,
} from '../utils/lightCustomPresets';
import { productPegHoles } from '../utils/pegboardPlan';
import MirrorFrameConfigurator from './MirrorFrameConfigurator';
import { calculateMirrorFrame, mirrorColorSupportsPaintedScrews, type MirrorFrameInput } from '../utils/mirrorFrame';
import type { TvStandPlacement, TvStandSize, WardrobeBaseOption, WardrobeFrameOption } from '../utils/parametricFurniture';
import {
  CALLIGRAPHY_MAX_LAYERS,
  CALLIGRAPHY_PROFILE_MM,
  getCalligraphyColumnLimit,
  getTvStandLayout,
  selectDrawerSlideOption,
  TV_STAND_MARGIN_MM,
  TV_STAND_BOTTOM_CLEARANCE_MM,
  TV_STAND_MIN_SIDE_COLUMN_MM,
  TV_STAND_SCREEN_SIZE_MM,
  getTvStandMiddleColumnCount,
} from '../utils/parametricFurniture';
import {
  getPrinterBrandMeta,
  getPrinterChamberOpeningMm,
  getPrinterMinFrameDimensionsMm,
  getPrinterModelSpec,
  getPrinterRackAdjustableMaxUpperLevels,
  getPrinterRackNaturalHeightMm,
  PRINTER_BRANDS,
  PRINTER_MODELS,
  PRINTER_SIDE_MARGIN_MM,
  PRINTER_TOP_AMS_HEIGHT_MM,
  PRINTER_UPPER_SHELF_PITCH_MM,
  type PrinterBrandId,
} from '../data/printerModels';
import { DraftNumberInput, NumericActionButton } from './DraftNumberInput';

export interface DesignerBomSummaryRow {
  key: string;
  label: string;
  count: number;
  detail?: string;
}

interface DesignerLightCustomPanelProps extends ColumnEditorProps {
  language: Language;
  currency: string;
  membershipLevel?: string | null;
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

function CountControl({ label, value, min, max, onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (count: number) => void;
}) {
  const buttonClass = 'h-7 w-7 rounded-lg border border-[#D8DDD5] bg-white font-black disabled:opacity-35';
  return (
    <div role="group" aria-label={label} className="rounded-xl border border-[#E4E7E0] bg-[#FAFBF9] p-2.5">
      <div className="text-[11px] font-bold text-[#62706A]">{label}</div>
      <div className="mt-1.5 flex items-center justify-between">
        <button type="button" disabled={value <= min} onClick={() => onChange(value - 1)} className={buttonClass}>−</button>
        <output className="text-sm font-black">{value}</output>
        <button type="button" disabled={value >= max} onClick={() => onChange(value + 1)} className={buttonClass}>+</button>
      </div>
    </div>
  );
}

const DesignerLightCustomPanel: React.FC<DesignerLightCustomPanelProps> = ({
  columnPicker,
  doorsHidden,
  onToggleDoorsHidden,
  language,
  currency,
  membershipLevel,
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
  const normalized: LightCustomConfig = useMemo(() => normalizeLightCustomConfig(config), [config]);
  const frame = useMemo(() => lightCustomFrameDimensions(normalized), [normalized]);
  const preset = getLightCustomPreset(normalized.presetId);
  const [mobileSection, setMobileSection] = useState<'size' | 'color' | 'structure'>('size');
  const [showAllColors, setShowAllColors] = useState(false);
  const [showCustomAccessorySwatches, setShowCustomAccessorySwatches] = useState(false);
  const [showAllBoardColors, setShowAllBoardColors] = useState(false);
  const [showBomModal, setShowBomModal] = useState(false);
  const activePrinter = useMemo(() => getPrinterModelSpec(normalized.printerModelId), [normalized.printerModelId]);
  const [selectedPrinterBrand, setSelectedPrinterBrand] = useState<PrinterBrandId>(activePrinter.brandId);
  useEffect(() => {
    setSelectedPrinterBrand(activePrinter.brandId);
  }, [activePrinter.brandId]);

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
    frame.widthMm,
    frame.heightMm,
    frame.depthMm,
    normalized.kind === 'l_corner_rack' ? frame.returnSpanMm : 0,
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
  const selectedProfileColorMaxMm = useMemo(
    () => getColorMaxProfileLengthMm(normalized.profileColorId, false, processCatalog),
    [normalized.profileColorId, processCatalog],
  );
  const frameColorExceedsMax = maxMemberLength > selectedProfileColorMaxMm;

  const resolvedAccessoryColorId = useMemo(
    () => resolveLightCustomAccessoryColorId(normalized, processCatalog),
    [normalized, processCatalog],
  );
  const accessoryMode = normalized.accessoryColorId || 'natural';
  // Aluminum supports accept anodizing and paint. Textured-only colors cannot be matched.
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
    normalized.kind === 'calligraphy_cabinet' ||
    normalized.kind === 'tv_stand';
  const printerLayout = useMemo(
    () => normalized.kind === 'printer_rack' ? getPrinterRackLayout({ ...normalized, ...frame }) : null,
    [normalized, frame],
  );
  const tvLayout = normalized.kind === 'tv_stand' ? getTvStandLayout(
    frame.heightMm, normalized.tvSize || '55', normalized.tvPlacement || 'wrapped', normalized.frameOption,
    normalized.baseOption, normalized.layers, normalized.bottomDrawerLevels, frame.widthMm,
  ) : null;
  const slide = normalized.kind === 'printer_rack' || (normalized.bottomDrawerLevels ?? 0) > 0
    ? selectDrawerSlideOption(frame.depthMm) : null;
  const supportsDoors = normalized.kind === 'wardrobe' || normalized.kind === 'calligraphy_cabinet'
    || normalized.kind === 'tv_stand' || (normalized.kind === 'printer_rack' && !normalized.printerDrawerOnly);
  // The 3.0 display rack already has drawer backs in its lower cabinet and an
  // open display area above, so a full-height back panel cannot be fitted.
  const supportsBackPanel = normalized.kind !== 'display_rack_3_0';
  const panelHoles = productPegHoles(normalized.sidePanelType === 'aluminum' ? 'aluminum' : 'marine');
  const has3030Frame =
    (normalized.kind === 'printer_rack' && (normalized.frameOption || '3030') === '3030')
    || ((normalized.kind === 'wardrobe' || normalized.kind === 'tv_stand') && (normalized.frameOption || '3030') === '3030');
  const fullDoorDisabled = has3030Frame && (normalized.doorMaterial || 'aluminum') !== 'marine';
  const insetDoorDisabled =
    (normalized.kind === 'wardrobe' && normalized.shelfOverlayMode === 'full')
    || (normalized.kind === 'tv_stand' && (normalized.frameOption || '3030') !== '3030');
  const postWidth = normalized.kind === 'calligraphy_cabinet'
    ? CALLIGRAPHY_PROFILE_MM
    : (normalized.frameOption || '3030') === '3030' ? 30 : 20;
  const tvMovedToTop = normalized.tvPlacement === 'wrapped' && tvLayout?.placement === 'on_top';

  const printerOpening = useMemo(
    () => getPrinterChamberOpeningMm(activePrinter.id, Boolean(normalized.printerTopAms)),
    [activePrinter.id, normalized.printerTopAms],
  );
  const printerMinOuter = useMemo(() => {
    const minFrame = getPrinterMinFrameDimensionsMm(
      activePrinter.id,
      Boolean(normalized.printerTopAms),
      normalized.frameOption,
      normalized.baseOption,
      normalized.layers,
    );
    const wOffset = normalized.widthMm - frame.widthMm;
    const dOffset = normalized.depthMm - frame.depthMm;
    const hOffset = normalized.heightMm - frame.heightMm;
    return {
      widthMm: Math.min(preset.limits.widthMax, Math.max(preset.limits.widthMin, minFrame.minFrameWidthMm + wOffset)),
      depthMm: Math.min(preset.limits.depthMax, Math.max(preset.limits.depthMin, minFrame.minFrameDepthMm + dOffset)),
      heightMm: Math.min(preset.limits.heightMax, Math.max(preset.limits.heightMin, minFrame.minFrameHeightMm + hOffset)),
    };
  }, [activePrinter.id, normalized, frame, preset.limits]);
  const printerClearDepthMm = Math.max(0, frame.depthMm - (normalized.frameOption === '2047_2020' ? 40 : 60));
  const printerUndersized =
    printerLayout && !printerLayout.printerDrawerOnly &&
    (printerLayout.printerBayClearWidthMm < printerOpening.openWidthMm ||
      printerClearDepthMm < printerOpening.openDepthMm ||
      printerLayout.printerChamberClearHeightMm < printerOpening.openHeightMm);

  const computePrinterNaturalOuterHeight = (overrides?: Partial<LightCustomConfig>) => {
    const next = { ...normalized, ...overrides };
    const nextFrame = lightCustomFrameDimensions(next);
    const hOffset = next.heightMm - nextFrame.heightMm;
    const naturalFrameH = getPrinterRackNaturalHeightMm(
      next.printerModelId,
      Boolean(next.printerTopAms),
      next.frameOption,
      next.baseOption,
      next.layers || 1,
      next.upperLevels ?? 0,
    );
    return Math.min(preset.limits.heightMax, Math.max(preset.limits.heightMin, naturalFrameH + hOffset));
  };

  const printerUiMaxUpperLevels = useMemo(() => {
    if (!printerLayout || normalized.printerDrawerOnly) return 0;
    const hOffset = normalized.heightMm - frame.heightMm;
    return getPrinterRackAdjustableMaxUpperLevels(
      preset.limits.heightMax - hOffset,
      activePrinter.id,
      Boolean(normalized.printerTopAms),
      normalized.frameOption,
      normalized.baseOption,
      normalized.layers || 1,
    );
  }, [printerLayout, normalized, frame.heightMm, preset.limits.heightMax, activePrinter.id]);

  // Approximate full-overlay door width per front bay, left-to-right, used to
  // gate the per-door double / single choices (no double below 300mm, no single
  // above 500mm).
  const doorBayWidths = useMemo(() => {
    const span = frame.widthMm - postWidth;
    if (normalized.kind === 'tv_stand') {
      const screen = TV_STAND_SCREEN_SIZE_MM[normalized.tvSize || '55'];
      const tvOpenWidth = screen.width + TV_STAND_MARGIN_MM * 2;
      const availableExtra = span - tvOpenWidth;
      const sideWidth = availableExtra >= 2 * TV_STAND_MIN_SIDE_COLUMN_MM ? Math.floor(availableExtra / 2) : 0;
      const middleCount = getTvStandMiddleColumnCount(normalized.tvSize || '55');
      const middleWidth = (span - 2 * sideWidth) / middleCount;
      const middleBays = Array.from({ length: middleCount }, () => middleWidth + postWidth);
      return sideWidth > 0
        ? [sideWidth + postWidth, ...middleBays, sideWidth + postWidth]
        : middleBays;
    }
    if (printerLayout) {
      return printerLayout.bayOuterWidths;
    }
    const bayWidth = span / normalized.columns + postWidth;
    return Array.from({ length: Math.max(1, normalized.columns || 1) }, () => bayWidth);
  }, [frame.widthMm, normalized, postWidth, printerLayout]);

  const updatePatch = (patch: Partial<LightCustomConfig>) => {
    onChangeConfig(normalizeLightCustomConfig({ ...normalized, ...patch }));
  };

  const hasDoors = lightHasDoors(normalized);
  const withoutOverride = (field: 'door' | 'layers') => normalized.columnOptions &&
    Object.fromEntries(Object.entries(normalized.columnOptions).map(([key, options]) => [key, { ...options, [field]: undefined }]));
  const toggleAllDoors = () => updatePatch({ withDoors: !hasDoors, columnOptions: withoutOverride('door') });
  const setAllLayers = (layers: number) => updatePatch({ layers, columnOptions: withoutOverride('layers') });

  const onDimensionChange = (key: 'widthMm' | 'heightMm' | 'depthMm' | 'returnSpanMm', value: number) => {
    const patch: Partial<LightCustomConfig> = { [key]: value };
    const candidateFrame = lightCustomFrameDimensions({ ...normalized, [key]: value });
    const lift = normalized.baseOption === 'caster' ? 80 : normalized.baseOption === 'foot' ? 50 : 0;
    if (normalized.kind === 'wardrobe' || normalized.kind === 'l_corner_rack') {
      if (key === 'widthMm') {
        patch.columns = naturalWardrobeColumns(candidateFrame.widthMm, normalized.frameOption || '3030');
      } else if (key === 'heightMm' && !(normalized.kind === 'l_corner_rack' && normalized.layers === 0)) {
        patch.layers = naturalWardrobeLayers(Math.max(100, candidateFrame.heightMm - lift));
      } else if (key === 'returnSpanMm' && normalized.kind === 'l_corner_rack') {
        patch.returnColumns = naturalWardrobeColumns(
          Math.max(180, candidateFrame.returnSpanMm - candidateFrame.depthMm),
          normalized.frameOption || '3030',
        );
      }
    } else if (key === 'heightMm' && printerLayout?.drawerOnlyRequired) {
      // Reopen the chamber when dragging back up from a height that could only fit drawers.
      patch.printerDrawerOnly = false;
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

  const onTvPlacementChange = (placement: TvStandPlacement) => {
    updatePatch({ tvPlacement: placement });
  };

  const onTvSizeChange = (size: TvStandSize) => {
    updatePatch({ tvSize: size });
  };

  const onPrinterSelectionChange = (nextModelId: string, nextTopAms = Boolean(normalized.printerTopAms)) => {
    const minFrame = getPrinterMinFrameDimensionsMm(
      nextModelId,
      nextTopAms,
      normalized.frameOption,
      normalized.baseOption,
      normalized.layers,
    );
    const wOffset = normalized.widthMm - frame.widthMm;
    const dOffset = normalized.depthMm - frame.depthMm;
    const reqW = Math.min(preset.limits.widthMax, Math.max(preset.limits.widthMin, minFrame.minFrameWidthMm + wOffset));
    const reqD = Math.min(preset.limits.depthMax, Math.max(preset.limits.depthMin, minFrame.minFrameDepthMm + dOffset));
    const naturalH = computePrinterNaturalOuterHeight({
      printerModelId: nextModelId,
      printerTopAms: nextTopAms,
    });
    updatePatch({
      printerModelId: nextModelId,
      printerTopAms: nextTopAms,
      widthMm: Math.max(normalized.widthMm, reqW),
      depthMm: Math.max(normalized.depthMm, reqD),
      heightMm: naturalH,
    });
  };

  const onDoorOpeningSideChange = (index: number, side: 'left' | 'right' | 'double') => {
    const sides = [...(normalized.doorOpeningSides || [])];
    sides[index] = side;
    updatePatch({ doorOpeningSides: sides });
  };

  const dimensionRows =
    normalized.kind === 'l_corner_rack'
      ? [
          {
            key: 'widthMm' as const,
            label: L('主段宽', 'Main W', '主幅'),
            value: normalized.widthMm,
            min: preset.limits.widthMin,
            max: preset.limits.widthMax,
          },
          {
            key: 'returnSpanMm' as const,
            label: L('转角长', 'L-Span', 'L字奥行'),
            value: normalized.returnSpanMm || 1400,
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

  // 镜框预设：没有 3D 场景，直接渲染镜子计算器，估价走 calculateMirrorFrame。
  if (normalized.kind === 'mirror') {
    const mirrorAccessoryChoices = availableProductSurfaceColors('anodizable_accessory', processCatalog);
    const resolvedMirrorAccessoryColorId = resolveLightCustomAccessoryColorId(
      normalized,
      processCatalog,
      'anodizable_accessory',
    );
    const activeMirrorAccColorName =
      mirrorAccessoryChoices.find((c) => c.id === resolvedMirrorAccessoryColorId)?.name[language] ||
      PROFILE_COLORS.find((c) => c.id === resolvedMirrorAccessoryColorId)?.name[language] ||
      resolvedMirrorAccessoryColorId;
    const mirrorInput: MirrorFrameInput = {
      widthMm: normalized.widthMm,
      heightMm: normalized.heightMm,
      thicknessMm: normalized.mirrorThicknessMm ?? 6,
      profileId: normalized.mirrorProfileId ?? '2020',
      colored: normalized.profileColorId !== 'natural',
      colorId: normalized.profileColorId,
      accessoryColorId: resolvedMirrorAccessoryColorId,
      membershipLevel,
      catalog: processCatalog,
    };
    const mirrorEstimate = estimateLightCustomPriceCny(config, membershipLevel, processCatalog);
    // 购物车口径优先（items 实际计价），为空时回退到镜框估算。
    const mirrorGoods = hasItems && productTotal > 0 ? productTotal : mirrorEstimate;
    const mirrorGeometry = calculateMirrorFrame(mirrorInput);
    const mirrorMaxBarMm = Math.max(mirrorGeometry.shortBarLengthMm, mirrorGeometry.longBarLengthMm);
    const mirrorSelectedColorMaxMm = getColorMaxProfileLengthMm(normalized.profileColorId, false, processCatalog);
    const mirrorColorExceedsMax = mirrorMaxBarMm > mirrorSelectedColorMaxMm;
    const updateMirror = (next: MirrorFrameInput) => {
      onChangeConfig({
        ...normalized,
        widthMm: next.widthMm,
        heightMm: next.heightMm,
        mirrorThicknessMm: next.thicknessMm,
        mirrorProfileId: next.profileId,
        mirrorColored: (next.colorId || normalized.profileColorId) !== 'natural',
        ...(next.accessoryColorId ? { accessoryColorId: next.accessoryColorId } : {}),
      });
    };
    const mirrorFrameScrewsMatchable =
      normalized.profileColorId === 'natural' ||
      mirrorColorSupportsPaintedScrews(normalized.profileColorId, processCatalog);
    const mirrorBracketScrewsMatchable =
      resolvedMirrorAccessoryColorId === 'natural' ||
      mirrorColorSupportsPaintedScrews(resolvedMirrorAccessoryColorId, processCatalog);
    const mirrorColorSection = (
      <div className="space-y-3">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-black text-[#14211D]">{L('框架型材颜色', 'Frame Profile Color', 'フレーム型材色')}</span>
            <span className="truncate font-bold text-[#5C6A64]">
              {activeColorName}
              {!mirrorFrameScrewsMatchable && ` · ${L('沉头螺丝银白', 'CSK screws silver', '皿ねじシルバー')}`}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {showAllColors ? (
              <div className="grid w-full grid-cols-3 gap-1.5 sm:grid-cols-4">
                {allColors.map((c) => {
                  const selected = normalized.profileColorId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        onChangeConfig({
                          ...normalized,
                          profileColorId: c.id,
                          mirrorColored: c.id !== 'natural',
                        })
                      }
                      className={`flex items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left transition ${
                        selected ? 'border-brand-600 bg-brand-50' : 'border-[#ECEFEA] bg-white hover:border-brand-600'
                      }`}
                    >
                      <span className="h-4 w-4 shrink-0 rounded-full border border-black/15" style={{ backgroundColor: PROFILE_COLOR_HEX[c.id] || '#ccc' }} />
                      <span className="truncate text-[10px] font-bold text-[#37453F]">{c.name[language]}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_COLOR_IDS.map((cid) => {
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
                      onClick={() =>
                        onChangeConfig({
                          ...normalized,
                          profileColorId: cid,
                          mirrorColored: cid !== 'natural',
                        })
                      }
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
            )}
            <button
              type="button"
              onClick={() => setShowAllColors((v) => !v)}
              className="inline-flex items-center gap-0.5 text-xs font-black text-brand-600 hover:underline"
            >
              <span>{showAllColors ? L('收起', 'Less', '閉じる') : L('全部 17 色', 'All 17', '全17色')}</span>
              {showAllColors ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>
          {mirrorColorExceedsMax && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
              {L(
                `当前镜框最长边型材 ${mirrorMaxBarMm} mm 超过「${activeColorName}（仅阳极氧化）」上限 ${mirrorSelectedColorMaxMm} mm；请调小镜框尺寸或改选支持高定水性漆的颜色后再加购。`,
                `Longest mirror frame bar (${mirrorMaxBarMm} mm) exceeds ${activeColorName} (anodized-only, max ${mirrorSelectedColorMaxMm} mm). Reduce dimensions or choose a water-based color.`,
                `最長フレーム材（${mirrorMaxBarMm} mm）が「${activeColorName}（アルマイト専用・上限 ${mirrorSelectedColorMaxMm} mm）」を超えています。寸法を下げるか他の色を選択してください。`,
              )}
            </div>
          )}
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
              </div>
            </div>
          )}
        </div>

        {/* 独立配件颜色：银白边框可配彩色 L 型角码，彩色边框也可配银白或撞色角码 */}
        <div className="space-y-2 border-t border-[#ECEFEA] pt-2.5" data-testid="mirror-accessory-color-section">
          <div className="flex items-center justify-between text-xs">
            <span className="font-black text-[#14211D]">
              {L('角码配件颜色（L型片 / 端盖）', 'Corner Bracket Color (No.7 L / Caps)', 'L字金具・端キャップ色')}
            </span>
            <span className="truncate font-bold text-[#5C6A64]">
              {normalized.accessoryColorId === 'follow_profile' || !normalized.accessoryColorId
                ? `${L('跟随边框', 'Match frame', 'フレーム同色')} (${activeMirrorAccColorName})`
                : activeMirrorAccColorName}
              {!mirrorBracketScrewsMatchable && ` · ${L('仅氧化·螺丝银白', 'screws silver', 'ねじシルバー')}`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid="mirror-acc-color-follow"
              onClick={() => onChangeConfig({ ...normalized, accessoryColorId: 'follow_profile' })}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-black transition ${
                !normalized.accessoryColorId || normalized.accessoryColorId === 'follow_profile'
                  ? 'border-brand-600 bg-brand-50 text-brand-600'
                  : 'border-[#DCE1D9] bg-white text-[#52605A] hover:border-brand-600'
              }`}
            >
              {L('同边框色', 'Match Frame', 'フレーム同色')}
            </button>
            <button
              type="button"
              data-testid="mirror-acc-color-natural"
              onClick={() => onChangeConfig({ ...normalized, accessoryColorId: 'natural' })}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-black transition ${
                normalized.accessoryColorId === 'natural'
                  ? 'border-brand-600 bg-brand-50 text-brand-600'
                  : 'border-[#DCE1D9] bg-white text-[#52605A] hover:border-brand-600'
              }`}
            >
              {L('银白角码', 'Silver', 'シルバー')}
            </button>
            {mirrorAccessoryChoices
              .filter((c) => c.id !== 'natural')
              .map((c) => {
                const selected = normalized.accessoryColorId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    data-testid={`mirror-acc-color-${c.id}`}
                    title={c.name[language]}
                    aria-label={c.name[language]}
                    onClick={() => onChangeConfig({ ...normalized, accessoryColorId: c.id })}
                    className={`h-6 w-6 rounded-full border transition ${
                      selected
                        ? 'scale-110 ring-2 ring-brand-600 ring-offset-2 border-white'
                        : 'border-black/15 hover:scale-105'
                    }`}
                    style={{ backgroundColor: PROFILE_COLOR_HEX[c.id] || '#ccc' }}
                  />
                );
              })}
          </div>
        </div>
      </div>
    );
    return (
      <div className="flex h-full flex-col justify-between gap-4 text-[#14211D]" data-testid="diy-light-custom-panel">
        <div className="space-y-4">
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

          <MirrorFrameConfigurator
            language={language}
            value={mirrorInput}
            onChange={updateMirror}
            hideHeader
            colorSection={mirrorColorSection}
          />
        </div>

        <div className="space-y-3 border-t border-[#E6E9E3] pt-4">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-black text-[#14211D]">
              {shippingEstimate ? L('预计到手价', 'Estimated Landed Total', '送料込み概算合計') : L('预计商品价', 'Product Total', '商品合計')}
            </span>
            <span className="text-3xl font-black tracking-tight text-brand-600" data-testid="diy-light-landed-price">
              {currency}
              {Math.round(shippingEstimate ? mirrorGoods + shippingEstimate.fee : mirrorGoods).toLocaleString()}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#6A7771]">
            <span>
              {L('商品', 'Goods', '商品')} {currency}
              {Math.round(mirrorGoods).toLocaleString()}
              {shippingEstimate
                ? `  +  ${L('运费', 'Shipping', '送料')} ${currency}${Math.round(shippingEstimate.fee)} (${SHIPPING_METHOD_NAMES[shippingEstimate.cheapest][language]}${shippingEstimate.hasOverlength ? ` · ${L('超长', 'overlength', '長尺')}` : ''})`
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

          <div className="grid grid-cols-12 gap-2.5 pt-1">
            <NumericActionButton
              type="button"
              disabled={!hasItems || mirrorColorExceedsMax}
              onClick={onAddToCart}
              className="col-span-12 inline-flex items-center justify-center gap-2 rounded-2xl bg-brand-600 px-4 py-3.5 text-sm font-black text-white shadow-lg shadow-brand-600/20 transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <span>
                {inCart
                  ? L('更新购物车方案', 'Update Cart', 'カートを更新')
                  : L('加入购物车', 'Add to Cart', 'カートに追加')}
              </span>
            </NumericActionButton>
          </div>

          <p className="text-[11px] font-bold text-[#828F89]">
            {L(
              '购物车含型材、端盖、角码与螺丝；镜面仅为示意，镜子本体不含。',
              'Cart covers profiles, end caps, brackets and screws; the mirror glass is a preview only and not included.',
              'カートは型材・端キャップ・金具・ねじ。鏡面はイメージで本体は含みません。',
            )}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col justify-between gap-4 text-[#14211D]" data-testid="diy-light-custom-panel">
      <div className="flex flex-col gap-4">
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

        <LightColumnEditor config={normalized} language={language} columnPicker={columnPicker}
          doorsHidden={doorsHidden} onToggleDoorsHidden={onToggleDoorsHidden} onChange={onChangeConfig} />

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
            <>
              <div className="grid grid-cols-3 gap-2">
                {dimensionRows.map(dim => (
                  <div key={dim.key} className="rounded-xl bg-[#F4F5F1] px-3 py-2">
                    <div className="text-[11px] font-bold text-[#62706A]">{dim.label}</div>
                    <output aria-label={dim.label} className="text-sm font-black text-[#14211D]">{dim.value} mm</output>
                  </div>
                ))}
              </div>
              <p className="text-[11px] font-bold leading-relaxed text-[#62706A]">
                {L('适配 300 × 420 mm 托盘。调整列数、层数或开口方向，外尺寸会自动更新。',
                  'Sized for 300 × 420 mm bins. Change columns, rows or orientation to update the dimensions.',
                  '300 × 420 mm のトレーに対応。列数・段数・向きに合わせて外寸を自動計算します。')}
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <CountControl label={L('横向列数', 'Columns', '列数')} min={1}
                  max={getCalligraphyColumnLimit(normalized.openingSide || 'short')} value={normalized.columns}
                  onChange={columns => updatePatch({ columns })} />
                <CountControl label={L('收纳篓层数', 'Basket Rows', 'ボックス段数')} min={1}
                  max={CALLIGRAPHY_MAX_LAYERS} value={normalized.layers} onChange={layers => updatePatch({ layers })} />
              </div>
            </>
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
              {(() => {
                const depthDim = dimensionRows.find((row) => row.key === 'depthMm');
                if (!depthDim) return null;
                const depthPresets = Array.from(
                  new Set([300, 340, 400, 460, 500, 600].filter((v) => v >= depthDim.min && v <= depthDim.max)),
                );
                if (!depthPresets.length) return null;
                return (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[11px] font-bold text-[#828F89]">{L('常用深度', 'Quick depth', 'よく使う奥行')}</span>
                    {depthPresets.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => onDimensionChange('depthMm', v)}
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-black transition ${
                          normalized.depthMm === v
                            ? 'border-brand-600 bg-brand-600 text-white'
                            : 'border-[#DCE1D9] bg-white text-[#52605A] hover:border-brand-600'
                        }`}
                      >
                        {v} mm
                      </button>
                    ))}
                  </div>
                );
              })()}
            </div>
          )}

          {normalized.kind === 'calligraphy_cabinet' && (
            <div className="space-y-2 rounded-2xl border border-[#E4E7E0] bg-[#FAFBF9] p-3">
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
            </div>
          )}

          {printerLayout && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#52605A]">{L('上部空间', 'Upper section', '上部スペース')}</div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { drawerOnly: false, label: L('带打印仓', 'Printer chamber', 'プリンター収納付き') },
                  { drawerOnly: true, label: L('仅底部抽屉', 'Drawers only', '引き出しのみ') },
                ].map(({ drawerOnly, label }) => (
                  <button type="button" key={label} aria-pressed={normalized.printerDrawerOnly === drawerOnly}
                    disabled={!drawerOnly && printerLayout.drawerOnlyRequired}
                    onClick={() =>
                      updatePatch(
                        drawerOnly
                          ? { printerDrawerOnly: true }
                          : {
                              printerDrawerOnly: false,
                              heightMm: Math.max(
                                normalized.heightMm,
                                computePrinterNaturalOuterHeight({ printerDrawerOnly: false }),
                              ),
                            },
                      )
                    }
                    className="rounded-xl border border-[#DCE1D9] bg-white px-2 py-2 text-xs font-black text-[#52605A] aria-pressed:border-brand-600 aria-pressed:bg-brand-50 aria-pressed:text-brand-600 disabled:opacity-40">
                    {label}
                  </button>
                ))}
              </div>
              {printerLayout.drawerOnlyRequired && (
                <p className="text-[11px] font-bold text-[#62706A]">
                  {L('当前高度只能放抽屉。增加高度后可加打印仓。', 'Increase the height to fit a printer chamber.', '高さを増やすとプリンター収納を追加できます。')}
                </p>
              )}
            </div>
          )}

          {/* TV stand: placement + screen size */}
          {normalized.kind === 'tv_stand' && (
            <div className="space-y-2.5 rounded-2xl border border-[#E4E7E0] bg-[#FAFBF9] p-3.5">
              <div className="text-xs font-bold text-[#52605A]">
                {L('电视摆放方式', 'TV Placement', 'テレビ配置')}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'wrapped', label: L('包裹在架内', 'Wrapped inside', '架内に収納') },
                    { id: 'on_top', label: L('放在架顶', 'On top', '天板上に配置') },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onTvPlacementChange(opt.id)}
                    className={`rounded-xl border px-3 py-2 text-xs font-black transition ${
                      (normalized.tvPlacement || 'wrapped') === opt.id
                        ? 'border-brand-600 bg-brand-50 text-brand-600'
                        : 'border-[#DCE1D9] bg-white text-[#52605A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="text-xs font-bold text-[#52605A]">
                {L('电视尺寸', 'TV Size', 'テレビサイズ')}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: '55', label: '55"' },
                    { id: '65', label: '65"' },
                    { id: '75', label: '75"' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onTvSizeChange(opt.id)}
                    className={`rounded-xl border px-3 py-2 text-xs font-black transition ${
                      (normalized.tvSize || '55') === opt.id
                        ? 'border-brand-600 bg-brand-50 text-brand-600'
                        : 'border-[#DCE1D9] bg-white text-[#52605A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {tvLayout?.placement === 'wrapped' && (
                <div className="pt-1 text-xs font-black text-brand-600">
                  {L('电视位（含底座）', 'TV space with feet', 'テレビ収納部（脚を含む）')}{' '}
                  {TV_STAND_SCREEN_SIZE_MM[normalized.tvSize || '55'].width + TV_STAND_MARGIN_MM * 2} ×{' '}
                  {TV_STAND_SCREEN_SIZE_MM[normalized.tvSize || '55'].height + TV_STAND_MARGIN_MM + TV_STAND_BOTTOM_CLEARANCE_MM} mm
                </div>
              )}
              <CountControl label={L('中间层数', 'Intermediate shelves', '中間段数')} value={normalized.layers}
                min={0} max={tvLayout?.maxLayers ?? 0} onChange={layers => updatePatch({ layers })} />
              <p className="text-[11px] font-bold text-[#62706A]">
                {L('设为 0 层，电视下方只留底部抽屉。', 'Set to 0 to keep only drawers below the TV.', '0段にするとテレビ下は引き出しのみになります。')}
              </p>
              {tvMovedToTop && (
                <p role="status" className="rounded-xl bg-amber-50 px-2.5 py-2 text-xs font-bold text-amber-900">
                  {L('当前尺寸放不下电视和底部抽屉，电视已放在架顶。增加柜体宽度或高度后可放回架内。',
                    'The TV is on top. Increase the width or height to fit it inside with the drawers below.',
                    '引き出しを残してテレビを収納するには幅または高さを増やしてください。現在は天板上に配置しています。')}
                </p>
              )}
            </div>
          )}

          {slide && slide.slideLength < slide.slideOption.lengthMm && (
            <p role="status" className="rounded-xl bg-amber-50 px-2.5 py-2 text-xs font-bold text-amber-900">
              {L(`需用 ${slide.slideLength} mm 短滑轨，暂按 ${slide.slideOption.lengthMm} mm 规格估价。下单前请确认短滑轨供货。`,
                `This depth requires ${slide.slideLength} mm slides. Pricing uses the ${slide.slideOption.lengthMm} mm size. Confirm availability before ordering.`,
                `${slide.slideLength} mm の短いレールが必要です。${slide.slideOption.lengthMm} mm の価格で試算しています。ご注文前に在庫をご確認ください。`)}
            </p>
          )}

          {/* 3D Printer Rack: brand-grouped printer model selector + top multicolor AMS toggle */}
          {printerLayout && !printerLayout.printerDrawerOnly && (
            <div className="space-y-2.5 rounded-2xl border border-[#E4E7E0] bg-[#FAFBF9] p-3.5" data-testid="diy-light-printer-selector">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-xs font-black text-[#14211D]">
                  {L(
                    `选择 3D 打印机型号（四周留 ${PRINTER_SIDE_MARGIN_MM}mm 余量）`,
                    `3D Printer Model (${PRINTER_SIDE_MARGIN_MM}mm clearance)`,
                    `3Dプリンター機種選択（周囲${PRINTER_SIDE_MARGIN_MM}mm余裕）`,
                  )}
                </span>
                <span className="text-[11px] font-bold text-brand-700">
                  {getPrinterBrandMeta(activePrinter.brandId).name[language]} · {activePrinter.name}
                </span>
              </div>

              {/* Brand Tabs */}
              <div className="flex flex-wrap gap-1.5">
                {PRINTER_BRANDS.map((brand) => {
                  const activeBrand = selectedPrinterBrand === brand.id;
                  return (
                    <button
                      key={brand.id}
                      type="button"
                      data-testid={`diy-light-printer-brand-${brand.id}`}
                      onClick={() => setSelectedPrinterBrand(brand.id)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-black transition ${
                        activeBrand
                          ? 'border-brand-600 bg-brand-600 text-white'
                          : 'border-[#DCE1D9] bg-white text-[#52605A] hover:border-brand-600'
                      }`}
                    >
                      {brand.name[language]}
                    </button>
                  );
                })}
              </div>

              {/* Model Grid for Active Brand */}
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                {PRINTER_MODELS.filter((m) => m.brandId === selectedPrinterBrand).map((model) => {
                  const selected = activePrinter.id === model.id;
                  return (
                    <button
                      key={model.id}
                      type="button"
                      data-testid={`diy-light-printer-model-${model.id}`}
                      title={`${model.name} (${model.widthMm}×${model.depthMm}×${model.heightMm} mm)`}
                      onClick={() => onPrinterSelectionChange(model.id)}
                      className={`flex flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition ${
                        selected
                          ? 'border-brand-600 bg-brand-50 text-brand-700 ring-1 ring-brand-600'
                          : 'border-[#DCE1D9] bg-white text-[#37453F] hover:border-brand-600'
                      }`}
                    >
                      <span className="w-full truncate text-[11px] font-black">{model.name}</span>
                      <span className="text-[9px] font-bold text-[#7D8A84]">
                        {model.widthMm}×{model.depthMm}×{model.heightMm}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Top Multicolor Unit (AMS / CFS / ACE Pro) Toggle */}
              <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#DCE1D9] bg-white px-2.5 py-2 text-xs">
                <span className="font-black text-[#14211D]">
                  {L(
                    `顶置多色盒（AMS / CFS 等，高度 +${PRINTER_TOP_AMS_HEIGHT_MM}mm）`,
                    `Top Multicolor Box (AMS / CFS, +${PRINTER_TOP_AMS_HEIGHT_MM}mm H)`,
                    `上部マルチカラーBOX（AMS等、高さ+${PRINTER_TOP_AMS_HEIGHT_MM}mm）`,
                  )}
                </span>
                <input
                  type="checkbox"
                  data-testid="diy-light-printer-ams"
                  checked={Boolean(normalized.printerTopAms)}
                  onChange={(e) => onPrinterSelectionChange(activePrinter.id, e.target.checked)}
                  className="h-4 w-4 cursor-pointer accent-brand-600"
                />
              </label>

              {/* Chamber Clearance Summary + Quick Fit Buttons */}
              <div className="space-y-1.5 rounded-xl bg-brand-50/70 px-2.5 py-2 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-1 font-black text-brand-700">
                  <span>
                    {L('专属打印仓净空：', 'Printer chamber clear: ', '専用プリント倉内寸：')}
                    {printerOpening.openWidthMm} × {printerOpening.openDepthMm} × {printerOpening.openHeightMm} mm
                  </span>
                  {printerUndersized ? (
                    <button
                      type="button"
                      data-testid="diy-light-printer-expand-fit"
                      onClick={() =>
                        updatePatch({
                          widthMm: Math.max(normalized.widthMm, printerMinOuter.widthMm),
                          depthMm: Math.max(normalized.depthMm, printerMinOuter.depthMm),
                          heightMm: Math.max(normalized.heightMm, printerMinOuter.heightMm),
                        })
                      }
                      className="rounded-lg bg-amber-600 px-2 py-0.5 text-[10px] font-black text-white shadow-sm hover:bg-amber-700"
                    >
                      {L('一键扩至最小可放尺寸', 'Expand to fit', '最小寸法に拡大')}
                    </button>
                  ) : (normalized.widthMm !== printerMinOuter.widthMm || normalized.depthMm !== printerMinOuter.depthMm) ? (
                    <button
                      type="button"
                      data-testid="diy-light-printer-snug-fit"
                      onClick={() =>
                        updatePatch({
                          widthMm: printerMinOuter.widthMm,
                          depthMm: printerMinOuter.depthMm,
                          heightMm: Math.max(normalized.heightMm, printerMinOuter.heightMm),
                        })
                      }
                      className="rounded-lg border border-brand-300 bg-white px-2 py-0.5 text-[10px] font-black text-brand-700 hover:bg-brand-50"
                    >
                      {L(
                        `紧凑贴合宽深 (${printerMinOuter.widthMm}×${printerMinOuter.depthMm})`,
                        `Snug W×D (${printerMinOuter.widthMm}×${printerMinOuter.depthMm})`,
                        `機種に密着 (${printerMinOuter.widthMm}×${printerMinOuter.depthMm})`,
                      )}
                    </button>
                  ) : null}
                </div>
                <div className="font-bold text-[#5C6A64]">
                  {printerLayout.columns >= 3
                    ? L(
                        `中间为 ${printerOpening.openWidthMm} mm 专属打印仓，两侧共 ${printerLayout.columns - 1} 列耗材收纳格`,
                        `Centered ${printerOpening.openWidthMm} mm printer bay with ${printerLayout.columns - 1} side storage columns`,
                        `中央に${printerOpening.openWidthMm} mmの専用プリント倉、左右に計${printerLayout.columns - 1}列の収納スペース`,
                      )
                    : printerLayout.columns === 2
                      ? L(
                          `当前架宽分 2 列：左侧锁定 ${printerOpening.openWidthMm}mm 专属打印仓，右侧分出 1 列耗材收纳格`,
                          `2 columns: ${printerOpening.openWidthMm}mm printer bay + 1 right storage column`,
                          `左側${printerOpening.openWidthMm}mm専用プリント倉＋右側1列収納`,
                        )
                      : L(
                          `单列抗振打印仓（仓内净宽 ${printerLayout.printerBayClearWidthMm}mm × 净深 ${printerClearDepthMm}mm × 净高 ${printerLayout.printerChamberClearHeightMm}mm）`,
                          `Single-bay printer chamber (${printerLayout.printerBayClearWidthMm}×${printerClearDepthMm}×${printerLayout.printerChamberClearHeightMm}mm clear)`,
                          `1列防振プリント倉（内寸 ${printerLayout.printerBayClearWidthMm}×${printerClearDepthMm}×${printerLayout.printerChamberClearHeightMm}mm）`,
                        )}
                </div>
                {printerUndersized && (
                  <p role="status" className="rounded-xl bg-amber-50 px-2.5 py-2 text-xs font-bold text-amber-900">
                    {L(
                      `当前外尺寸下打印仓实际净空为 ${printerLayout.printerBayClearWidthMm} × ${printerClearDepthMm} × ${printerLayout.printerChamberClearHeightMm} mm，小于 ${activePrinter.name}${normalized.printerTopAms ? '+多色盒' : ''} 所需的 ${printerOpening.openWidthMm} × ${printerOpening.openDepthMm} × ${printerOpening.openHeightMm} mm，请调大尺寸或点击上方「一键扩至最小可放尺寸」。`,
                      `Current clear bay (${printerLayout.printerBayClearWidthMm}×${printerClearDepthMm}×${printerLayout.printerChamberClearHeightMm} mm) is smaller than ${activePrinter.name} requirement (${printerOpening.openWidthMm}×${printerOpening.openDepthMm}×${printerOpening.openHeightMm} mm).`,
                      `現在のプリント倉内寸（${printerLayout.printerBayClearWidthMm}×${printerClearDepthMm}×${printerLayout.printerChamberClearHeightMm} mm）が ${activePrinter.name} の必要寸法（${printerOpening.openWidthMm}×${printerOpening.openDepthMm}×${printerOpening.openHeightMm} mm）を下回っています。`,
                    )}
                  </p>
                )}
                {activePrinter.bedslinger && (normalized.sidePanels?.back || hasDoors) && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 font-bold text-amber-900">
                    {L(
                      `提示：${activePrinter.name} 为热床前后移动机型，封闭背板或柜门时建议总深度预留 ≥ ${(activePrinter.motionDepthMm || activePrinter.depthMm + 120) + 60} mm。`,
                      `Note: ${activePrinter.name} is a bed-slinger; allow ≥ ${(activePrinter.motionDepthMm || activePrinter.depthMm + 120) + 60} mm depth when enclosed.`,
                      `注：${activePrinter.name} はベッド前後移動式のため、背板・扉追加時は奥行 ${(activePrinter.motionDepthMm || activePrinter.depthMm + 120) + 60} mm 以上を推奨します。`,
                    )}
                  </div>
                )}
              </div>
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
              {showAllColors ? (
                <div className="grid w-full grid-cols-3 gap-1.5 sm:grid-cols-4">
                  {allColors.map((c) => {
                    const selected = normalized.profileColorId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => updatePatch({ profileColorId: c.id })}
                        className={`flex items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left transition ${
                          selected ? 'border-brand-600 bg-brand-50' : 'border-[#ECEFEA] bg-white hover:border-brand-600'
                        }`}
                      >
                        <span className="h-4 w-4 shrink-0 rounded-full border border-black/15" style={{ backgroundColor: PROFILE_COLOR_HEX[c.id] || '#ccc' }} />
                        <span className="truncate text-[10px] font-bold text-[#37453F]">{c.name[language]}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_COLOR_IDS.map((cid) => {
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
              )}

              <button
                type="button"
                onClick={() => setShowAllColors((v) => !v)}
                className="inline-flex items-center gap-0.5 text-xs font-black text-brand-600 hover:underline"
              >
                <span>{showAllColors ? L('收起', 'Less', '閉じる') : L('全部 17 色', 'All 17', '全17色')}</span>
                {showAllColors ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            </div>

            {frameColorExceedsMax && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                {L(
                  `当前最长框架型材 ${maxMemberLength} mm 超过「${activeColorName}（仅阳极氧化）」上限 ${selectedProfileColorMaxMm} mm；请调小外部尺寸或改选支持高定水性漆的颜色后再加购。`,
                  `Longest frame profile (${maxMemberLength} mm) exceeds ${activeColorName} (anodized-only, max ${selectedProfileColorMaxMm} mm). Reduce dimensions or choose a water-based color.`,
                  `最長フレーム材（${maxMemberLength} mm）が「${activeColorName}（アルマイト専用・上限 ${selectedProfileColorMaxMm} mm）」を超えています。寸法を下げるか他の色を選択してください。`,
                )}
              </div>
            )}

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
                <span className="font-black text-[#14211D]">{normalized.kind === 'calligraphy_cabinet'
                  ? L('配件颜色（含层板托）', 'Hardware & shelf supports', '金具・棚受けの色')
                  : L('配件颜色', 'Hardware Color', '金具カラー')}</span>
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
              {showAllBoardColors ? (
                <div className="grid w-full grid-cols-3 gap-1.5 sm:grid-cols-4">
                  {boardSurfaceColors.map((c) => {
                    const selected = resolvedBoardColorId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => updatePatch({ marineBoardColorId: c.id })}
                        className={`flex items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left transition ${
                          selected ? 'border-brand-600 bg-brand-50' : 'border-[#ECEFEA] bg-white hover:border-brand-600'
                        }`}
                      >
                        <span className="h-4 w-4 shrink-0 rounded-full border border-black/15" style={{ backgroundColor: PROFILE_COLOR_HEX[c.id] || '#d9b382' }} />
                        <span className="truncate text-[10px] font-bold text-[#37453F]">{c.name[language]}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_BOARD_COLOR_IDS.filter((cid) => cid === 'wood_natural' || boardSurfaceColors.some((c) => c.id === cid)).map((cid) => {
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
              )}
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
                    onClick={() => updatePatch({ upperLevels: Math.max(1, (normalized.upperLevels ?? 3) - 1) })}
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
          ) : normalized.kind === 'printer_rack' && printerLayout ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <CountControl
                  label={L('底部滑轨抽屉', 'Bottom Drawers', '下部引出し')}
                  min={printerLayout.minLayers}
                  max={normalized.printerDrawerOnly ? printerLayout.maxLayers : 4}
                  value={normalized.layers}
                  onChange={(layers) =>
                    updatePatch(
                      normalized.printerDrawerOnly
                        ? { layers }
                        : { layers, heightMm: computePrinterNaturalOuterHeight({ layers }) },
                    )
                  }
                />
                {!normalized.printerDrawerOnly && (
                  <CountControl
                    label={L('上部耗材层板', 'Upper Shelves', '上部耗材棚')}
                    min={0}
                    max={printerUiMaxUpperLevels}
                    value={normalized.upperLevels ?? 0}
                    onChange={(upperLevels) =>
                      updatePatch({
                        upperLevels,
                        heightMm: computePrinterNaturalOuterHeight({ upperLevels }),
                      })
                    }
                  />
                )}
              </div>
              {!printerLayout.printerDrawerOnly && (
                <p className="text-[11px] font-bold text-[#62706A]">
                  {(normalized.upperLevels ?? 0) === 0
                    ? L(
                        `0 层耗材板：顶部打印仓正好贴合卡入 ${activePrinter.name}${normalized.printerTopAms ? '+多色盒' : ''}（仓净高 ${printerLayout.printerChamberClearHeightMm} mm，总高 ${normalized.heightMm} mm）；每 +1 层耗材板总高自动 +${PRINTER_UPPER_SHELF_PITCH_MM} mm。`,
                        `0 upper shelves: top chamber snugly fits ${activePrinter.name} (${printerLayout.printerChamberClearHeightMm} mm clear, ${normalized.heightMm} mm total H); each +1 shelf adds +${PRINTER_UPPER_SHELF_PITCH_MM} mm.`,
                        `0段：最上部のプリント倉に ${activePrinter.name} がぴったり収まります（内高 ${printerLayout.printerChamberClearHeightMm} mm・全高 ${normalized.heightMm} mm）。+1段ごとに全高 +${PRINTER_UPPER_SHELF_PITCH_MM} mm。`,
                      )
                    : L(
                        `已在打印仓上方叠高 ${normalized.upperLevels} 层耗材格（总高 ${normalized.heightMm} mm，打印仓净高 ${printerLayout.printerChamberClearHeightMm} mm），减回 0 层即恢复顶部紧凑嵌入仓。`,
                        `${normalized.upperLevels} upper filament tier(s) stacked above printer chamber (total H ${normalized.heightMm} mm, chamber ${printerLayout.printerChamberClearHeightMm} mm); set to 0 for snug top chamber.`,
                        `プリント倉の上に耗材棚 ${normalized.upperLevels}段を追加（全高 ${normalized.heightMm} mm・倉内高 ${printerLayout.printerChamberClearHeightMm} mm）。0段で最上部ぴったり仕様に戻ります。`,
                      )}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-black text-[#37453F]">{L('骨架规格', 'Frame Series', 'フレーム規格')}</span>
                <select
                  aria-label="Printer rack frame option"
                  value={normalized.frameOption || '3030'}
                  onChange={(e) => {
                    const nextFrame = e.target.value as WardrobeFrameOption;
                    updatePatch(
                      normalized.printerDrawerOnly
                        ? { frameOption: nextFrame }
                        : { frameOption: nextFrame, heightMm: computePrinterNaturalOuterHeight({ frameOption: nextFrame }) },
                    );
                  }}
                  className="rounded-xl border border-[#D8DDD5] bg-[#FAFBF9] px-2.5 py-1.5 text-xs font-black text-[#14211D] outline-none"
                >
                  <option value="3030">{L('承重加强 · 30×30·18mm板', 'Heavy-duty · 30×30 · 18mm', '高耐荷 · 30×30·18mm')}</option>
                  <option value="2047_2020">{L('封边精装 · 平整面·宜装门', 'Sealed-edge · flush doors', '縁隠し · 扉向け')}</option>
                </select>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-black text-[#37453F]">{L('底部支撑', 'Base Support', '脚部仕様')}</span>
                <select
                  aria-label="Printer rack base option"
                  value={normalized.baseOption || 'foot'}
                  onChange={(e) => {
                    const nextBase = e.target.value as WardrobeBaseOption;
                    updatePatch(
                      normalized.printerDrawerOnly
                        ? { baseOption: nextBase }
                        : { baseOption: nextBase, heightMm: computePrinterNaturalOuterHeight({ baseOption: nextBase }) },
                    );
                  }}
                  className="rounded-xl border border-[#D8DDD5] bg-[#FAFBF9] px-2.5 py-1.5 text-xs font-black text-[#14211D] outline-none"
                >
                  <option value="foot">{L('稳一点（可调平）', 'Stable (leveling)', '安定（レベル調整）')}</option>
                  <option value="caster">{L('能推走（带锁轮）', 'Mobile (locking)', '移動（ストッパー付）')}</option>
                  <option value="none">{L('直接落地', 'Floor standing', '直置き')}</option>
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
                      disabled={normalized.layers === 0}
                      onClick={() => updatePatch({ layers: Math.max(0, normalized.layers - 1) })}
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
                  <option value="3030">{L('承重加强 · 30×30·18mm板', 'Heavy-duty · 30×30 · 18mm', '高耐荷 · 30×30·18mm')}</option>
                  <option value="2040_2020">{L('轻盈性价比 · 20系·12mm板', 'Value & light · 20 · 12mm', '軽量コスパ · 20系·12mm')}</option>
                  <option value="2047_2020">{L('封边精装 · 平整面·宜装门', 'Sealed-edge · flush doors', '縁隠し · 扉向け')}</option>
                </select>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {normalized.kind === 'wardrobe' && (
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
                    {L('统一中间层板数', 'Shelves · all columns', '全列の棚数')}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setAllLayers(Math.max(0, normalized.layers - 1))}
                      className="h-7 w-7 rounded-lg border border-[#D8DDD5] bg-white font-black"
                    >
                      −
                    </button>
                    <span className="text-sm font-black">{normalized.layers} {L('层', 'lvls', '段')}</span>
                    <button
                      type="button"
                      onClick={() => setAllLayers(normalized.layers + 1)}
                      className="h-7 w-7 rounded-lg border border-[#D8DDD5] bg-white font-black"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
              )}

              {(normalized.kind === 'wardrobe' || normalized.kind === 'tv_stand') && (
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
                      <option value="3030">{L('承重加强 · 30×30·18mm板', 'Heavy-duty · 30×30 · 18mm', '高耐荷 · 30×30·18mm')}</option>
                      {normalized.presetId !== 'rolling-cart' && (
                        <option value="2040_2020">{L('轻盈性价比 · 20系·12mm板', 'Value & light · 20 · 12mm', '軽量コスパ · 20系·12mm')}</option>
                      )}
                      <option value="2047_2020">{L('封边精装 · 平整面·宜装门', 'Sealed-edge · flush doors', '縁隠し · 扉向け')}</option>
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
                        <option value="foot">{L('稳一点（可调平）', 'Stable (leveling)', '安定（レベル調整）')}</option>
                        <option value="caster">{L('能推走（带锁轮）', 'Mobile (locking)', '移動（ストッパー付）')}</option>
                        <option value="none">{L('直接落地', 'Floor standing', '直置き')}</option>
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
                        { id: 'inset', label: L('板在框内', 'Board inside', '板を内側') },
                        { id: 'full', label: L('板盖住框', 'Board covers', '板で覆う') },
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
                          aria-pressed={active}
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
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F0F2EE] pt-1.5 text-[11px]">
                      <span className="font-bold text-[#62706A]">{L('侧/背板材质', 'Panel Material', '側板・背板の材質')}</span>
                      <div className="flex items-center gap-1.5">
                        {([
                          { id: 'marine', label: L('海洋板', 'Marine ply', 'マリン板') },
                          { id: 'aluminum', label: L('铝板', 'Aluminum', 'アルミ板') },
                        ] as const).map(({ id, label }) => (
                          <button
                            key={id}
                            type="button"
                            data-testid={`diy-light-panel-${id}`}
                            aria-pressed={normalized.sidePanelType === id}
                            onClick={() => updatePatch({ sidePanelType: id })}
                            className={`rounded-md px-2 py-1 font-black transition ${
                              normalized.sidePanelType === id
                                ? 'bg-brand-100 text-brand-700'
                                : 'text-[#62706A] hover:bg-[#F4F5F1]'
                            }`}
                          >
                            {resolveLightCustomPanelThickness({ ...normalized, sidePanelType: id })} mm {label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 py-1 font-black text-[#37453F]">
                        <input
                          type="checkbox"
                          data-testid="diy-light-panel-pegboard"
                          checked={Boolean(normalized.sidePanelPegboard)}
                          onChange={(e) => updatePatch({ sidePanelPegboard: e.target.checked })}
                          className="h-4 w-4 cursor-pointer accent-brand-600"
                        />
                        {L('洞洞板', 'Pegboard', '有孔ボード')}
                      </label>
                      {normalized.sidePanelPegboard && (
                        <span className="font-bold text-[#62706A]">
                          {panelHoles.pattern === 'round'
                            ? `${L('圆孔', 'Round', '丸穴')} Ø${panelHoles.diameter} mm`
                            : L('宜家孔', 'IKEA slots', 'IKEA穴')}
                          {' · '}{L('孔距', 'Pitch', 'ピッチ')} {panelHoles.pitch} mm
                        </span>
                      )}
                    </div>
                    {normalized.sidePanels?.back && (
                      <div className="flex items-center justify-between gap-2 border-t border-[#F0F2EE] pt-1.5 text-[11px]">
                        <span className="font-bold text-[#62706A]">{L('背板安装', 'Back Panel Fit', '背板取付')}</span>
                        <div className="flex items-center gap-1.5">
                          {([
                            { id: 'full', label: L('全盖', 'Full', '全かぶせ') },
                            { id: 'inset', label: L('内嵌', 'Inset', 'インセット') },
                          ] as const).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={(normalized.backPanelOverlay || 'full') === opt.id}
                              onClick={() => updatePatch({ backPanelOverlay: opt.id })}
                              className={`rounded-md px-2 py-1 font-black transition ${
                                (normalized.backPanelOverlay || 'full') === opt.id
                                  ? 'bg-brand-100 text-brand-700'
                                  : 'text-[#62706A] hover:bg-[#F4F5F1]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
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
                      onClick={toggleAllDoors}
                      className={`rounded-lg border px-3 py-1 text-[11px] font-black transition ${
                        hasDoors
                          ? 'border-brand-600 bg-brand-600 text-white'
                          : 'border-[#DCE1D9] bg-[#FAFBF9] text-[#52605A] hover:border-brand-600'
                      }`}
                    >
                      {hasDoors
                        ? normalized.columnOptions ? L('移除全部柜门', 'Remove all doors', '全扉を外す')
                          : L('✓ 已加装柜门（点击移除）', '✓ Doors Installed', '✓ 扉あり')
                        : L('+ 增加柜门', '+ Add Doors', '+ 扉を追加')}
                    </button>
                  </div>

                  {normalized.kind === 'tv_stand' && normalized.withDoors && (
                    <div className="flex items-center justify-between gap-2 border-t border-[#F0F2EE] pt-2 text-[11px]">
                      <span className="font-black text-[#37453F]">{L('柜门覆盖', 'Door Coverage', '扉の範囲')}</span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => updatePatch({ tvDoorMode: 'all' })}
                          className={`rounded-lg border px-2.5 py-1 font-black transition ${
                            (normalized.tvDoorMode || 'all') === 'all'
                              ? 'border-brand-600 bg-brand-600 text-white'
                              : 'border-[#DCE1D9] bg-[#FAFBF9] text-[#52605A] hover:border-brand-600'
                          }`}
                        >
                          {L('全部盖完', 'All covered', '全カバー')}
                        </button>
                        <button
                          type="button"
                          onClick={() => updatePatch({ tvDoorMode: 'expose_tv' })}
                          className={`rounded-lg border px-2.5 py-1 font-black transition ${
                            normalized.tvDoorMode === 'expose_tv'
                              ? 'border-brand-600 bg-brand-600 text-white'
                              : 'border-[#DCE1D9] bg-[#FAFBF9] text-[#52605A] hover:border-brand-600'
                          }`}
                        >
                          {L('露出电视', 'Expose TV', 'テレビ露出')}
                        </button>
                      </div>
                    </div>
                  )}

                  {hasDoors && (
                    <div className="grid grid-cols-2 gap-1.5 border-t border-[#F0F2EE] pt-2 text-[11px]">
                      <select
                        aria-label="Door overlay mode"
                        value={fullDoorDisabled && normalized.doorOverlay === 'full' ? 'half' : normalized.doorOverlay || 'full'}
                        onChange={(e) => updatePatch({ doorOverlay: e.target.value as 'full' | 'half' | 'inset' })}
                        className="rounded-lg border border-[#D8DDD5] bg-[#FAFBF9] px-1.5 py-1 text-[11px] font-black text-[#14211D] outline-none"
                      >
                        <option value="full" disabled={fullDoorDisabled}>{L('全盖', 'Full', '全かぶせ')}</option>
                        <option value="half">{L('半盖', 'Half', '半かぶせ')}</option>
                        <option value="inset" disabled={insetDoorDisabled}>{L('内嵌', 'Inset', 'インセット')}</option>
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
                  {hasDoors && (
                    <div className="space-y-2 border-t border-[#F0F2EE] pt-2 text-[11px]">
                      {/* Door color — any anodized/powder profile color (or marine palette for wood doors). */}
                      <div>
                        <span className="font-black text-[#37453F]">{L('柜门颜色', 'Door Color', '扉色')}</span>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {(normalized.doorMaterial === 'marine' ? boardSurfaceColors : allColors).map((c) => {
                            const selectedDoorColor =
                              normalized.doorColorId || (normalized.doorMaterial === 'marine' ? resolvedBoardColorId : normalized.profileColorId);
                            const selected = selectedDoorColor === c.id;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                title={c.name[language]}
                                aria-label={`Door ${c.name[language]}`}
                                onClick={() => updatePatch({ doorColorId: c.id })}
                                className={`h-6 w-6 rounded-full border transition ${
                                  selected
                                    ? 'scale-110 ring-2 ring-brand-600 ring-offset-1 border-white'
                                    : 'border-black/15 hover:scale-105'
                                }`}
                                style={{ backgroundColor: PROFILE_COLOR_HEX[c.id] || '#ccc' }}
                              />
                            );
                          })}
                        </div>
                      </div>
                      {/* Per-door opening mode: double / left / right, individually. */}
                      <div className="space-y-1.5">
                        <span className="font-black text-[#37453F]">{L('每扇开合方式', 'Per-door Opening', '各扉の開閉')}</span>
                        {doorBayWidths.map((width, i) => {
                          if (!lightColumnDoor(normalized, i)) return null;
                          const explicit = normalized.doorOpeningSides?.[i];
                          let leafMode: 'single' | 'double';
                          let side: 'left' | 'right';
                          if (explicit === 'double') { leafMode = 'double'; side = normalized.doorOpeningSide || 'left'; }
                          else if (explicit === 'left' || explicit === 'right') { leafMode = 'single'; side = explicit; }
                          else {
                            leafMode = normalized.doorLeafMode || 'double';
                            const isRightmost = i === doorBayWidths.length - 1;
                            side = normalized.doorOpeningSide || (isRightmost ? 'right' : 'left');
                          }
                          if (width < 300) leafMode = 'single';
                          else if (width > 500) leafMode = 'double';
                          const mode: 'double' | 'left' | 'right' = leafMode === 'double' ? 'double' : side;
                          const disableDouble = width < 300;
                          const disableSingle = width > 500;
                          const optionBtn = (value: 'double' | 'left' | 'right', label: string, disabled: boolean) => (
                            <button
                              key={value}
                              type="button"
                              disabled={disabled}
                              onClick={() => onDoorOpeningSideChange(i, value)}
                              title={disabled ? (value === 'double' ? L('过窄，不宜对开', 'Too narrow for double', '狭すぎて両開き不可') : L('过宽，不宜单开', 'Too wide for single', '広すぎて片開き不可')) : undefined}
                              className={`rounded-lg border px-2.5 py-1 font-black transition ${
                                mode === value
                                  ? 'border-brand-600 bg-brand-600 text-white'
                                  : disabled
                                    ? 'cursor-not-allowed border-[#E4E7E0] bg-[#F4F5F1] text-[#B4BDB8]'
                                    : 'border-[#DCE1D9] bg-[#FAFBF9] text-[#52605A] hover:border-brand-600'
                              }`}
                            >
                              {label}
                            </button>
                          );
                          return (
                            <div key={i} className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[#62706A]">
                                {L('第', 'Bay', '')}{i + 1}{L('列', '', '')}
                                <span className="ml-1 font-normal text-[#9AA59F]">~{Math.round(width)}mm</span>
                              </span>
                              <div className="flex gap-1.5">
                                {optionBtn('double', L('对开', 'Double', '両開き'), disableDouble)}
                                {optionBtn('left', L('左开', 'Left', '左開き'), disableSingle)}
                                {optionBtn('right', L('右开', 'Right', '右開き'), disableSingle)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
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
            disabled={!hasItems || frameColorExceedsMax}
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
