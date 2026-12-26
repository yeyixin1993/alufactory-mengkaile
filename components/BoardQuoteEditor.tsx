import PegboardDrawingButton from './PegboardDrawingButton';
import { buildPegboardGrid, buildPegboardPlan, defaultThroughOffset, productPegHoles, MARINE_PEG_THICKNESS_OPTIONS, PEG_EDGE, PEG_IKEA, PEG_THICKNESSES, type PegMaterial, type PegPattern } from '../utils/pegboardPlan';
import PegboardProductOptions, { pegPatternLabel } from './PegboardProductOptions';
import { DraftNumberInput, NumericActionButton } from './DraftNumberInput';
import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Language, Product, CartItem, User } from '../types';
import {
  TRANSLATIONS,
  PROFILE_COLORS,
  MARINE_BOARD_COLORS,
  MARINE_BOARD_ORIGINAL_ORDER_NAME,
  getColorSwatchPhotoSrc,
} from '../constants';
import { normalizeMembershipLevel } from '../utils/membership';
import ProductSurfaceSelector from './ProductSurfaceSelector';
import { useColorProcessCatalog } from './ProfileSurfaceSelector';
import { getProductSurfaceError, type ProductSurfaceKind, type ProductSurfaceSelection } from '../data/productSurfaceProcesses';

interface BoardQuoteEditorProps {
  language: Language;
  product: Product;
  user?: User | null;
  initialItem?: CartItem;
  returnCartPath?: string;
  onAddToCart: (item: CartItem) => void;
  onUpdateItem: (item: CartItem) => void;
  onSaveConfiguration?: (item: CartItem) => void;
  saving?: boolean;
}

import { ENABLED_METAL_BOARD_THICKNESSES, PEGBOARD_PRICE_PER_SQM, ALUMINUM_PLATE_PRICE_PER_SQM, VIP_PLUS_PEGBOARD_PRICE_PER_SQM, VIP_PLUS_ALUMINUM_PLATE_PRICE_PER_SQM, MARINE_BOARD_FULL_SHEET_PRICE, roundMarineUnitPrice, MARINE_BOARD_SPEC_PRICE_PER_SQM, MARINE_BOARD_COLORED_SURCHARGE_PER_SQM, MARINE_PEGBOARD_SURCHARGE_PER_SQM, MIN_BOARD_CHARGE_AREA_SQM, MAX_BOARD_WIDTH_MM, MAX_BOARD_HEIGHT_MM, MARINE_BOARD_MAX_WIDTH_MM, MARINE_BOARD_MAX_HEIGHT_MM, MAX_DOOR_HEIGHT_MM, MAX_DOOR_WIDTH_MM, DOOR_HINGE_UNIT_PRICE } from '../data/boardPricing';
import { getCurrency } from '../utils/currency';

const UI_TEXT: Record<Language, {
  openingSide: string;
  leftOpen: string;
  rightOpen: string;
  doorNote: string;
  previewTitle: string;
  handle: string;
  hinge: string;
  widthHeightHint: string;
  unavailable: string;
  widthShort: string;
  heightShort: string;
  rangeError: string;
  hingeGap: string;
  hingeFee: string;
  diagramNotice: string;
  wechatNotice: string;
  doorSizeLimit: string;
  pegboardLimit: string;
  pegboardRangeText: string;
}> = {
  cn: {
    openingSide: '开门方向',
    leftOpen: '左开',
    rightOpen: '右开',
    doorNote: '注：门板厚度按所选规格；门框厚度18mm；拉手默认200mm并居中。',
    previewTitle: '预览图',
    handle: '拉手',
    hinge: '铰链',
    widthHeightHint: '宽×高',
    unavailable: '暂不可选',
    widthShort: '宽',
    heightShort: '高',
    rangeError: '请输入正确范围内的数值',
    hingeGap: '铰链间距',
    hingeFee: '铰链费',
    diagramNotice: '示意图仅供参考，实际以下单图纸为准。',
    wechatNotice: '下单后请添加微信19821200413，确认图纸后下单生产。',
    doorSizeLimit: '提示：最大单扇门不能超过1.5 × 3 米。',
    pegboardLimit: '最大单块板子不能超过1500×3000或3000×1500。',
    pegboardRangeText: '请输入正确范围内的数值（宽: 101-3000mm, 高: 101-3000mm）',
  },
  en: {
    openingSide: 'Opening Side',
    leftOpen: 'Left Open',
    rightOpen: 'Right Open',
    doorNote: 'Note: panel thickness as selected, frame 18mm, default centered handle length 200mm.',
    previewTitle: 'Preview',
    handle: 'Handle',
    hinge: 'Hinge',
    widthHeightHint: 'W×H',
    unavailable: 'Unavailable',
    widthShort: 'W',
    heightShort: 'H',
    rangeError: 'Please enter values within the valid range',
    hingeGap: 'Hinge spacing',
    hingeFee: 'Hinge fee',
    diagramNotice: 'Diagram is for reference only; final production follows confirmed drawing.',
    wechatNotice: 'After placing order, add WeChat 19821200413 to confirm drawing before production.',
    doorSizeLimit: 'Note: max single door leaf is 1.5 × 3 m.',
    pegboardLimit: 'Max single board cannot exceed 1500×3000 or 3000×1500.',
    pegboardRangeText: 'Please enter values within range (W: 101-3000mm, H: 101-3000mm)',
  },
  jp: {
    openingSide: '開閉方向',
    leftOpen: '左開き',
    rightOpen: '右開き',
    doorNote: '注: パネルは選択厚さ、フレーム18mm、取っ手は200mmで中央。',
    previewTitle: 'プレビュー',
    handle: '取っ手',
    hinge: 'ヒンジ',
    widthHeightHint: '幅×高',
    unavailable: '選択不可',
    widthShort: '幅',
    heightShort: '高',
    rangeError: '有効範囲内の数値を入力してください',
    hingeGap: 'ヒンジ間隔',
    hingeFee: 'ヒンジ費用',
    diagramNotice: '図は参考用です。実際は確定図面に従います。',
    wechatNotice: '注文後はWeChat 19821200413を追加し、図面確認後に生産します。',
    doorSizeLimit: '注: 扉1枚の最大は1.5 × 3mです。',
    pegboardLimit: '最大板サイズは1500×3000または3000×1500まで。',
    pegboardRangeText: '有効範囲内で入力してください（幅:101-3000mm, 高:101-3000mm）',
  },
};

const getDoorHingePositions = (heightMm: number): number[] => {
  const h = Math.max(0, Math.min(MAX_DOOR_HEIGHT_MM, Number(heightMm) || 0));
  if (h <= 0) return [];
  if (h <= 1500) return [100, h - 100];
  if (h <= 2000) return [100, h / 2, h - 100];
  if (h <= 2500) {
    const top = 100;
    const bottom = h - 100;
    const step = (bottom - top) / 3;
    return [top, top + step, top + step * 2, bottom];
  }
  return [100, (h - 200) * 0.25 + 100, h / 2, (h - 200) * 0.75 + 100, h - 100];
};

const BoardQuoteEditor: React.FC<BoardQuoteEditorProps> = ({ language, product, user, initialItem, returnCartPath = '/cart', onAddToCart, onUpdateItem, onSaveConfiguration, saving=false }) => {
  const t = TRANSLATIONS[language];
  const ui = UI_TEXT[language];
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const initialCfg = initialItem?.config || {};
  const currency = getCurrency(language);
  const membershipLevel = normalizeMembershipLevel(user?.membershipLevel);
  const isVipPlus = membershipLevel === 'vip_plus';
  const isPegboard = product.id === 'p1';
  const isDoor = product.id === 'p3';
  const isAluminumPlate = product.id === 'p5';
  const [doorPanelType, setDoorPanelType] = useState<'plate' | 'pegboard'>(initialItem?.config?.doorPanelType === 'pegboard' ? 'pegboard' : 'plate');
  const isPegPanel = isPegboard || (isDoor && doorPanelType === 'pegboard');
  const [boardMaterial, setBoardMaterial] = useState<PegMaterial>(() => {
    const value = isPegboard && !initialItem ? search.get('material') : initialCfg.boardMaterial;
    return isPegboard && value === 'marine' ? 'marine' : value === 'iron' ? 'iron' : 'aluminum';
  });
  const isMarinePegboard = isPegboard && boardMaterial === 'marine';
  const isPlainMarineBoard = product.id === 'p6';
  const isMarineBoard = isPlainMarineBoard || isMarinePegboard;
  const isMetalBoard = (isPegboard && !isMarinePegboard) || isAluminumPlate;
  const [pegPattern, setPegPattern] = useState<PegPattern>(() => productPegHoles(boardMaterial, initialCfg.pegHolePattern).pattern);
  const [roundSpec, setRoundSpec] = useState(() => productPegHoles(boardMaterial, 'round',
    initialCfg.pegHolePattern === 'round' ? initialCfg.pegHolePitch : undefined, initialCfg.pegHoleDiameter));
  const pegHoles = useMemo(() => productPegHoles(boardMaterial, pegPattern, roundSpec.pitch, roundSpec.diameter),
    [boardMaterial, pegPattern, roundSpec]);
  const isIron = (isPegboard || isAluminumPlate || isDoor) && boardMaterial === 'iron';
  const minimumArea = isIron && isPegPanel ? 0.3 : MIN_BOARD_CHARGE_AREA_SQM;
  const surfaceKind: ProductSurfaceKind = isIron ? 'iron_board' : isMarineBoard ? 'marine_board' : isPegPanel ? 'pegboard' : 'aluminum_plate';
  const { catalog: surfaceCatalog } = useColorProcessCatalog(!isDoor);
  const MARINE_SPECS = {
    marine_bbb_uv_film: {
      id: 'marine_bbb_uv_film' as const,
      name: {
        cn: 'BBB两面UV清漆+覆膜',
        en: 'BBB double-side UV varnish + film',
        jp: 'BBB両面UVクリア+フィルム',
      } as Record<Language, string>,
    },
    marine_bbb_plain: {
      id: 'marine_bbb_plain' as const,
      name: {
        cn: 'BBB素板',
        en: 'BBB plain board',
        jp: 'BBB素板',
      } as Record<Language, string>,
    },
  };
  type MarineSpecId = keyof typeof MARINE_SPECS;

  const getPriceMap = (): Record<number, number> => {
    if (isMarineBoard) return MARINE_BOARD_SPEC_PRICE_PER_SQM.marine_bbb_uv_film;
    if (isIron) return { 1: isPegPanel ? 300 : 250 };
    if (isPegPanel) return isVipPlus ? VIP_PLUS_PEGBOARD_PRICE_PER_SQM : PEGBOARD_PRICE_PER_SQM;
    if (isAluminumPlate || isDoor) return isVipPlus ? VIP_PLUS_ALUMINUM_PLATE_PRICE_PER_SQM : ALUMINUM_PLATE_PRICE_PER_SQM;
    return ALUMINUM_PLATE_PRICE_PER_SQM;
  };

  const priceMap = getPriceMap();
  const allThicknessOptions = isMarinePegboard ? MARINE_PEG_THICKNESS_OPTIONS : isPlainMarineBoard ? [5, 6, 9, 12, 15, 18] : [1, 2, 3, 4, 5];
  const allowedThicknessSet = new Set<number>(isMarineBoard ? PEG_THICKNESSES.marine
    : isIron ? PEG_THICKNESSES.iron : ENABLED_METAL_BOARD_THICKNESSES);
  const defaultThickness = isMarineBoard ? 12 : (allThicknessOptions.find((x) => allowedThicknessSet.has(x)) || 2);

  const [thickness, setThickness] = useState<number>(allowedThicknessSet.has(initialCfg.thickness) ? initialCfg.thickness : defaultThickness);
  const [marineSpecId, setMarineSpecId] = useState<MarineSpecId>(
    initialCfg.marineSpecId === 'marine_bbb_plain' ? 'marine_bbb_plain' : 'marine_bbb_uv_film'
  );
  const [fullSheet, setFullSheet] = useState(isPlainMarineBoard && initialCfg.boardPurchaseMode === 'full_sheet');
  const normalizedInitialColorId = isMarineBoard && initialCfg.colorId === 'natural'
    ? 'wood_natural'
    : initialCfg.colorId;
  const [surface, setSurface] = useState<ProductSurfaceSelection>(() => ({
    colorId: (fullSheet ? 'wood_natural' : normalizedInitialColorId) || (isMarineBoard ? 'wood_natural' : 'natural'),
    ...(!fullSheet ? {
      surfaceProcess: initialCfg.surfaceProcess, surfaceProcessName: initialCfg.surfaceProcessName,
      colorNames: initialCfg.colorNames, colorHex: initialCfg.colorHex, colorImageUrl: initialCfg.colorImageUrl,
      anodizedFinish: initialCfg.anodizedFinish,
    } : {}),
  }));
  const colorId = surface.colorId;
  const setColorId = (value: string) => setSurface({ colorId: value });
  const useSurfaceSelector = (isIron || surfaceCatalog.enabled || !!surface.surfaceProcess);
  const [swatchImgError, setSwatchImgError] = useState(false);
  const changePegMaterial = (material: PegMaterial) => {
    if ((material === 'marine') !== isMarinePegboard) {
      setPegPattern(productPegHoles(material).pattern);
      setRoundSpec(productPegHoles(material, 'round'));
    }
    setBoardMaterial(material);
    setThickness(material === 'marine' ? 12 : PEG_THICKNESSES[material][0]);
    setSurface({ colorId: material === 'marine' ? 'wood_natural' : material === 'iron' ? '' : 'natural' });
    setSwatchImgError(false);
  };

  const marineColorOptions = useMemo(() => MARINE_BOARD_COLORS.map((color) => (
    color.id === 'wood_natural'
      ? { ...color, name: MARINE_BOARD_ORIGINAL_ORDER_NAME }
      : color
  )), []);

  const selectedColorName = useMemo(() => {
    if (isMarineBoard && colorId === 'wood_natural') return MARINE_BOARD_ORIGINAL_ORDER_NAME[language];
    if (surface.colorNames?.[language]) return surface.colorNames[language];
    const source = isMarineBoard ? marineColorOptions : PROFILE_COLORS;
    const hit = source.find((c) => c.id === colorId);
    return hit?.name?.[language] || colorId;
  }, [isMarineBoard, marineColorOptions, colorId, language, surface.colorNames]);
  const swatchPhotoSrc = surface.colorImageUrl || (colorId === 'wood_natural'
    ? '/images/color_wood_natural.svg'
    : getColorSwatchPhotoSrc(colorId, surface.anodizedFinish));
  const defaultWidth = (isPegboard || isDoor) ? 500 : 0;
  const defaultHeight = (isPegboard || isDoor) ? 2000 : 0;
  const [width, setWidth] = useState<number>(isMarineBoard
    ? fullSheet ? 2440 : Math.round(Number(initialCfg.width || defaultWidth))
    : initialCfg.width || defaultWidth);
  const [height, setHeight] = useState<number>(isMarineBoard
    ? fullSheet ? 1220 : Math.round(Number(initialCfg.height || defaultHeight))
    : initialCfg.height || defaultHeight);
  const [quantity, setQuantity] = useState<number>(initialItem?.quantity || initialCfg.quantity || 1);
  const [openingSide, setOpeningSide] = useState<'left' | 'right'>(initialCfg.openingSide === 'right' ? 'right' : 'left');

  const maxHeight = isDoor
    ? MAX_DOOR_HEIGHT_MM
    : isMetalBoard
      ? 3000
      : isMarineBoard
        ? MARINE_BOARD_MAX_WIDTH_MM
        : MAX_BOARD_HEIGHT_MM;
  const minWidth = (isMetalBoard || isDoor) ? 101 : 1;
  const minHeight = isDoor ? 230 : ((isMetalBoard || isDoor) ? 101 : 1);
  const maxWidth = isDoor ? MAX_DOOR_WIDTH_MM : (isMarineBoard ? MARINE_BOARD_MAX_WIDTH_MM : MAX_BOARD_WIDTH_MM);

  const effectiveThickness = thickness;
  const rawWidth = Number(width) || 0;
  const rawHeight = Number(height) || 0;
  const widthOutOfRange = rawWidth < minWidth || rawWidth > maxWidth;
  const heightOutOfRange = rawHeight < minHeight || rawHeight > maxHeight;
  const pegboardShapeInvalid = isMetalBoard && rawWidth > 0 && rawHeight > 0 && !(Math.min(rawWidth, rawHeight) <= 1500 && Math.max(rawWidth, rawHeight) <= 3000);
  const marineShapeInvalid = isMarineBoard && Math.min(rawWidth, rawHeight) > MARINE_BOARD_MAX_HEIGHT_MM;
  const hasRangeError = marineShapeInvalid || widthOutOfRange || heightOutOfRange || pegboardShapeInvalid;
  const pegPreview = useMemo(() => {
    if (!isPegboard || hasRangeError) return {};
    try {
      return { plan: buildPegboardPlan({
        material: boardMaterial, thickness, width, height, ...pegHoles,
        mount: boardMaterial === 'marine' ? { type: 'panel' } : { type: 'through', offset: defaultThroughOffset(height) },
      }) };
    } catch (error) {
      return { error: (error as Error).message };
    }
  }, [isPegboard, hasRangeError, boardMaterial, thickness, width, height, pegHoles]);
  const surfaceError = useSurfaceSelector
    ? getProductSurfaceError(surfaceKind, surface, { width: rawWidth, height: rawHeight }, surfaceCatalog, true, language)
    : null;

  const calc = useMemo(() => {
    const rawW = Math.max(0, Number(width) || 0);
    const rawH = Math.max(0, Number(height) || 0);
    const w = isMarineBoard ? Math.round(rawW) : rawW;
    const h = isMarineBoard ? Math.round(rawH) : rawH;
    const qty = Math.max(1, Number(quantity) || 1);
    const areaSqm = (w * h) / 1_000_000;
    const basisArea = isMarineBoard ? areaSqm : areaSqm * qty;
    const chargedArea = basisArea > 0 ? Math.max(minimumArea, basisArea) / (isMarineBoard ? 1 : qty) : 0;
    const marineBaseRate = isMarineBoard
      ? (MARINE_BOARD_SPEC_PRICE_PER_SQM[marineSpecId]?.[effectiveThickness] || 0)
      : 0;
    const marineColorSurcharge = isMarineBoard && colorId !== 'wood_natural' && colorId !== 'natural'
      ? MARINE_BOARD_COLORED_SURCHARGE_PER_SQM
      : 0;
    const unitRate = isMarineBoard
      ? (marineBaseRate + marineColorSurcharge + (isMarinePegboard ? MARINE_PEGBOARD_SURCHARGE_PER_SQM : 0))
      : (priceMap[effectiveThickness] || 0);
    const boardUnitPrice = isMarineBoard
      ? roundMarineUnitPrice(fullSheet ? MARINE_BOARD_FULL_SHEET_PRICE[marineSpecId][effectiveThickness] : chargedArea * unitRate)
      : Number((chargedArea * unitRate).toFixed(1));
    const hingeCount = isDoor ? getDoorHingePositions(h).length : 0;
    const hingeFeePerPiece = isDoor ? hingeCount * DOOR_HINGE_UNIT_PRICE : 0;
    const unitPrice = Number((boardUnitPrice + hingeFeePerPiece).toFixed(1));
    const subtotal = Number((unitPrice * qty).toFixed(1));
    const minAreaApplied = basisArea > 0 && basisArea < minimumArea;

    return { w, h, qty, areaSqm, chargedArea, unitRate, boardUnitPrice, hingeCount, hingeFeePerPiece, unitPrice, subtotal, minAreaApplied };
  }, [fullSheet, width, height, quantity, effectiveThickness, minimumArea, isDoor, isMarineBoard, isMarinePegboard, marineSpecId, colorId, priceMap]);

  const hingePositions = useMemo(() => (isDoor ? getDoorHingePositions(calc.h) : []), [isDoor, calc.h]);
  const hingeGaps = useMemo(() => {
    if (!isDoor || hingePositions.length < 2) return [] as number[];
    const gaps: number[] = [];
    for (let i = 0; i < hingePositions.length - 1; i++) {
      gaps.push(Number((hingePositions[i + 1] - hingePositions[i]).toFixed(1)));
    }
    return gaps;
  }, [isDoor, hingePositions]);
  const topOffset = useMemo(() => (isDoor && hingePositions.length ? Number(hingePositions[0].toFixed(1)) : 0), [isDoor, hingePositions]);
  const bottomOffset = useMemo(() => (isDoor && hingePositions.length ? Number((calc.h - hingePositions[hingePositions.length - 1]).toFixed(1)) : 0), [isDoor, hingePositions, calc.h]);

  const buildItem = (): CartItem => {
    const config = {
      boardMaterial: isPegboard || isAluminumPlate || isDoor ? boardMaterial : undefined,
      materialName: isMarineBoard ? '海洋板' : isIron ? '镀锌板' : '铝板',
      thickness: effectiveThickness,
      colorId,
      colorName: selectedColorName,
      ...({
        surfaceProcess: surface.surfaceProcess, surfaceProcessName: surface.surfaceProcessName,
        colorNames: surface.colorNames, colorHex: surface.colorHex, colorImageUrl: surface.colorImageUrl,
        anodizedFinish: surface.anodizedFinish,
      }),
      pegHolePattern: isPegboard ? pegHoles.pattern : isPegPanel ? 'ikea' : undefined,
      pegHolePitch: isPegboard ? pegHoles.pitch : undefined,
      pegHoleDiameter: isPegboard && pegHoles.pattern === 'round' ? pegHoles.diameter : undefined,
      pegHolePatternName: isPegboard ? pegPatternLabel(pegHoles, language) : isPegPanel
        ? (language === 'cn' ? '宜家孔（竖向长圆孔）' : language === 'jp' ? 'IKEA穴（縦長穴）' : 'IKEA holes (vertical slots)')
        : undefined,
      boardPurchaseMode: isMarineBoard ? (fullSheet ? 'full_sheet' : 'custom') : undefined,
      marineSpecId: isMarineBoard ? marineSpecId : undefined,
      marineSpecName: isMarineBoard ? MARINE_SPECS[marineSpecId].name[language] : undefined,
      pegDrillingRate: isMarinePegboard ? MARINE_PEGBOARD_SURCHARGE_PER_SQM : undefined,
      width: calc.w,
      height: calc.h,
      unitPrice: calc.unitPrice,
      areaSqm: calc.areaSqm,
      chargedArea: calc.chargedArea,
      unitRate: fullSheet ? undefined : calc.unitRate,
      minAreaApplied: calc.minAreaApplied,
      ...(isDoor
        ? {
            openingSide,
            doorPanelType,
            panelThickness: effectiveThickness,
            frameThickness: 18,
            handleLength: 200,
            handlePosition: openingSide === 'left' ? 'right_center' : 'left_center',
            hingeSide: openingSide === 'left' ? 'left' : 'right',
            hingePositions,
            hingeCount: hingePositions.length,
            hingeUnitPrice: DOOR_HINGE_UNIT_PRICE,
            hingeFeePerPiece: calc.hingeFeePerPiece,
            hingeGaps,
            topHingeOffset: topOffset,
            bottomHingeOffset: bottomOffset,
          }
        : {}),
    };

    if (initialItem) {
      return {
        ...initialItem,
        quantity: calc.qty,
        config,
        totalPrice: calc.subtotal,
      };
    }

    return {
      id: Math.random().toString(36).slice(2, 10),
      product,
      quantity: calc.qty,
      config,
      totalPrice: calc.subtotal,
    };
  };

  const handleSubmit = () => {
    if (pegPreview.error || !allowedThicknessSet.has(thickness)) return;
    if (surfaceError) { alert(surfaceError); return; }
    if (calc.w <= 0 || calc.h <= 0) {
      alert(language === 'cn' ? '请填写宽和高' : language === 'jp' ? '幅と高さを入力してください' : 'Please enter width and height');
      return;
    }

    if (hasRangeError) {
      if (isMetalBoard) {
        alert(`${ui.pegboardRangeText}，${ui.pegboardLimit}`);
      } else {
        alert(`${ui.rangeError}（${ui.widthShort}: ${minWidth}-${maxWidth}mm, ${ui.heightShort}: ${minHeight}-${maxHeight}mm）`);
      }
      return;
    }

    if (onSaveConfiguration) { onSaveConfiguration(buildItem()); return; }
    if (initialItem) {
      onUpdateItem(buildItem());
    } else {
      onAddToCart(buildItem());
    }
    navigate(returnCartPath);
  };

  return (
    <div data-numeric-scope className="min-w-0 bg-white p-5 sm:p-8 rounded-[3rem] border border-slate-100 shadow-xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-2xl font-black text-slate-800">{t.configure}</h3>
        {(isPegboard || isMarineBoard) && <PegboardDrawingButton material={isMarineBoard ? 'marine' : boardMaterial}
          width={calc.w} height={calc.h} thickness={effectiveThickness} language={language}
          productHoles={isPegboard ? pegHoles : undefined} disabled={isPegboard && !pegPreview.plan} />}
      </div>

      {isPegboard && <PegboardProductOptions language={language} material={boardMaterial} holes={pegHoles}
        plan={pegPreview.plan} onMaterial={changePegMaterial} onPattern={setPegPattern}
        onRoundPitch={pitch => setRoundSpec(current => ({ ...current, pitch }))}
        onDiameter={diameter => setRoundSpec(current => ({ ...current, diameter }))} />}
      {isPlainMarineBoard && (
        <div>
          <label className="block text-xs font-black text-slate-400 mb-2">{language === 'cn' ? '购买方式' : language === 'jp' ? '購入方法' : 'Purchase option'}</label>
          <select aria-label="购买方式" value={fullSheet ? 'full_sheet' : 'custom'} onChange={e => {
            const full = e.target.value === 'full_sheet';
            setFullSheet(full);
            if (full) { setWidth(2440); setHeight(1220); setColorId('wood_natural'); setSwatchImgError(false); }
          }} className="w-full border border-slate-200 rounded-xl px-4 py-3 bg-slate-50 font-black text-slate-700">
            <option value="custom">{language === 'cn' ? '定制尺寸（按平方米计价）' : language === 'jp' ? 'カスタムサイズ（㎡単価）' : 'Custom size (per m²)'}</option>
            <option value="full_sheet">{language === 'cn' ? 'BBB 整张板（2440 × 1220 mm，按张计价）' : language === 'jp' ? 'BBB 原板（2440 × 1220 mm、枚単価）' : 'BBB full sheet (2440 × 1220 mm, per sheet)'}</option>
          </select>
        </div>
      )}
      {(isAluminumPlate || isDoor) && <label className="block font-bold">{language === 'cn' ? '材质' : 'Material'}
        <select value={boardMaterial} onChange={e => { const material = e.target.value as 'aluminum' | 'iron'; setBoardMaterial(material); setThickness(material === 'iron' ? 1 : 2); setSurface({ colorId: '', surfaceProcess: undefined }); }} className="ml-4 border rounded-xl p-3">
          <option value="aluminum">{language === 'cn' ? '铝板' : 'Aluminum plate'}</option><option value="iron">{language === 'cn' ? '镀锌板' : 'Galvanized steel'}</option>
        </select>
      </label>}
      {isDoor && <label className="block font-bold">{language === 'cn' ? '门板类型' : 'Door panel'}<select aria-label="门板类型" className="ml-4 border rounded-xl p-3" value={doorPanelType} onChange={e => setDoorPanelType(e.target.value as 'plate' | 'pegboard')}><option value="plate">{language === 'cn' ? '金属板门' : 'Solid metal door'}</option><option value="pegboard">{language === 'cn' ? '金属洞洞板门' : 'Metal pegboard door'}</option></select></label>}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-black text-slate-400 uppercase mb-2">{t.qq_thickness || '厚度'}</label>
          <select
            aria-label={t.qq_thickness || '厚度'}
            value={effectiveThickness}
            onChange={(e) => setThickness(Number(e.target.value))}
            className="w-full border border-slate-200 rounded-xl px-4 py-3 outline-none bg-slate-50 font-black text-slate-700 disabled:opacity-60"
          >
            {(isIron ? [1] : isDoor ? [2, 5] : allThicknessOptions).map((x) => (
              <option key={x} value={x} disabled={!allowedThicknessSet.has(x)}>
                {x}mm{allowedThicknessSet.has(x) ? '' : ` (${ui.unavailable})`}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-black text-slate-400 uppercase mb-2">{t.qq_width || '宽 (mm)'}</label>
          <DraftNumberInput
            type="number"
            aria-label={t.qq_width || '宽 (mm)'}
            min={minWidth}
            max={maxWidth}
            step={1}
            key={`width-${fullSheet}`}
            disabled={fullSheet}
            publishInvalid
            value={width}
            onChange={(e) => {
              const value = Number(e.target.value) || 0;
              setWidth(isMarineBoard ? Math.round(value) : value);
            }}
            className="w-full border border-slate-200 rounded-xl px-4 py-3 outline-none bg-slate-50 font-black text-slate-700"
          />
        </div>

        <div>
          <label className="block text-xs font-black text-slate-400 uppercase mb-2">{t.qq_height || '高 (mm)'}</label>
          <DraftNumberInput
            type="number"
            aria-label={t.qq_height || '高 (mm)'}
            min={minHeight}
            max={maxHeight}
            step={1}
            key={`height-${fullSheet}`}
            disabled={fullSheet}
            publishInvalid
            value={height}
            onChange={(e) => {
              const value = Number(e.target.value) || 0;
              setHeight(isMarineBoard ? Math.round(value) : value);
            }}
            className="w-full border border-slate-200 rounded-xl px-4 py-3 outline-none bg-slate-50 font-black text-slate-700"
          />
        </div>

        {isDoor && (
          <div>
            <label className="block text-xs font-black text-slate-400 uppercase mb-2">{ui.openingSide}</label>
            <select
              value={openingSide}
              onChange={(e) => setOpeningSide(e.target.value === 'right' ? 'right' : 'left')}
              className="w-full border border-slate-200 rounded-xl px-4 py-3 outline-none bg-slate-50 font-black text-slate-700"
            >
              <option value="left">{ui.leftOpen}</option>
              <option value="right">{ui.rightOpen}</option>
            </select>
          </div>
        )}

        {isMarineBoard && (
          <div>
            <label className="block text-xs font-black text-slate-400 uppercase mb-2">{language === 'cn' ? '海洋板规格' : language === 'jp' ? '海洋板仕様' : 'Marine Spec'}</label>
            <select
              aria-label={language === 'cn' ? '海洋板规格' : language === 'jp' ? '海洋板仕様' : 'Marine Spec'}
              value={marineSpecId}
              onChange={(e) => setMarineSpecId((e.target.value as MarineSpecId) || 'marine_bbb_uv_film')}
              className="w-full border border-slate-200 rounded-xl px-4 py-3 outline-none bg-slate-50 font-black text-slate-700"
            >
              <option value="marine_bbb_uv_film">{MARINE_SPECS.marine_bbb_uv_film.name[language]}</option>
              <option value="marine_bbb_plain">{MARINE_SPECS.marine_bbb_plain.name[language]}</option>
            </select>
          </div>
        )}

        {useSurfaceSelector ? <div className="md:col-span-2">
          <ProductSurfaceSelector preferWaterBased={Math.max(rawWidth, rawHeight) > 1500} kind={surfaceKind} language={language} value={surface} disabled={fullSheet}
            onChange={value => { setSurface(value); setSwatchImgError(false); }} />
        </div> : <div>
          <label className="block text-xs font-black text-slate-400 uppercase mb-2">{t.qq_color || '颜色'}</label>
          <select
            disabled={fullSheet}
            value={colorId}
            onChange={(e) => {
              setColorId(e.target.value);
              setSwatchImgError(false);
            }}
            className="w-full border border-slate-200 rounded-xl px-4 py-3 outline-none bg-slate-50 font-black text-slate-700"
          >
            {(isMarineBoard ? marineColorOptions : PROFILE_COLORS).map((c) => (
              <option key={c.id} value={c.id}>{c.name[language]}</option>
            ))}
          </select>
        </div>}

        <div>
          <label className="block text-xs font-black text-slate-400 uppercase mb-2">{t.qq_quantity || '数量'}</label>
          <DraftNumberInput
            type="number"
            aria-label={t.qq_quantity || '数量'}
            min={1}
            value={quantity}
            onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
            className="w-full border border-slate-200 rounded-xl px-4 py-3 outline-none bg-slate-50 font-black text-slate-700"
          />
        </div>
      </div>

      {isPlainMarineBoard && <p className="text-xs font-bold text-slate-500">{language === 'cn' ? '海洋板最大尺寸：2440 × 1220 mm，可横竖放置。整张板为原色 BBB，按张计价。' : language === 'jp' ? '最大2440 × 1220 mm、縦横入替可能。原板は原色BBB、枚単価。' : 'Maximum 2440 × 1220 mm in either orientation. Full sheets are natural BBB, priced per sheet.'}</p>}
      {isMarinePegboard && <p className="text-sm font-semibold leading-6 text-slate-600">{language === 'cn'
        ? `海洋板洞洞板按单板加工，最大 2440 × 1220 mm，可横竖放置。打孔费每平方米 ${MARINE_PEGBOARD_SURCHARGE_PER_SQM} 元，已计入报价。`
        : language === 'jp' ? `耐水合板は最大 2440 × 1220 mm、縦横入替可能。穴加工費 ${MARINE_PEGBOARD_SURCHARGE_PER_SQM} 元/㎡ 込み。`
          : `Single sheet up to 2440 × 1220 mm in either orientation. Drilling is included at ¥${MARINE_PEGBOARD_SURCHARGE_PER_SQM}/m².`}</p>}
      {pegPreview.error && <p role="alert" className="text-xs font-bold text-red-600">{pegPreview.error}</p>}
      {hasRangeError && (
        <div className="text-xs font-bold text-red-600">
          {isMetalBoard
            ? `${ui.pegboardRangeText}，${ui.pegboardLimit}`
            : `${ui.rangeError}（${ui.widthShort}: ${minWidth}-${maxWidth}mm, ${ui.heightShort}: ${minHeight}-${maxHeight}mm）`}
        </div>
      )}
      {surfaceError && !!surface.colorId && <p role="alert" className="text-xs font-bold text-red-600">{surfaceError}</p>}

      {colorId && colorId !== 'natural' && (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
          <div className="text-xs font-black text-slate-500 mb-2">{language === 'cn' ? '色板图' : language === 'jp' ? 'カラースウォッチ' : 'Color Swatch'}</div>
          {swatchPhotoSrc && !swatchImgError ? (
            <div className="w-full max-w-md h-40 rounded-xl border border-slate-200 bg-white overflow-hidden">
              <img
                src={swatchPhotoSrc}
                alt={selectedColorName}
                className="w-full h-full object-contain"
                loading="lazy"
                decoding="async"
                onError={() => setSwatchImgError(true)}
              />
            </div>
          ) : (
            <div className="w-full max-w-md h-40 rounded-xl border border-dashed border-slate-300 bg-white flex items-center justify-center text-xs font-bold text-slate-400">
              {language === 'cn' ? '色板图占位（可上传）' : language === 'jp' ? '色見本プレースホルダー' : 'Swatch placeholder'}
            </div>
          )}
        </div>
      )}

      {isDoor && calc.w > 0 && calc.h > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs font-black text-slate-400 uppercase mb-3">{ui.previewTitle}</div>
          <svg viewBox="0 0 320 220" className="w-full h-auto bg-slate-50 rounded-xl border border-slate-200">
            {(() => {
              const areaX = 30;
              const areaY = 20;
              const areaW = 220;
              const areaH = 170;
              const ratio = Math.max(0.0001, calc.w / Math.max(1, calc.h));
              let rw = areaW;
              let rh = rw / ratio;
              if (rh > areaH) {
                rh = areaH;
                rw = rh * ratio;
              }
              const rx = areaX + (areaW - rw) / 2;
              const ry = areaY + (areaH - rh) / 2;

              const ikeaHoles = isPegPanel
                ? buildPegboardGrid(calc.w, calc.h, PEG_IKEA.width, PEG_IKEA.height, PEG_IKEA.pitch, PEG_EDGE, true)
                : [];

              return (
                <>
                  <rect x={rx} y={ry} width={rw} height={rh} fill="#ffffff" stroke="#334155" strokeWidth="2" rx="4" />

                  {isPegPanel && <g transform={`translate(${rx} ${ry + rh}) scale(${rw / calc.w} ${-rh / calc.h})`} fill="#64748b">
                    {ikeaHoles.map(({ x, y }) => <rect key={`${x}-${y}`} x={x - PEG_IKEA.width / 2} y={y - PEG_IKEA.height / 2}
                      width={PEG_IKEA.width} height={PEG_IKEA.height} rx={PEG_IKEA.width / 2} />)}
                  </g>}

                  {isDoor && (
                    <>
                      {/* handle贴边，左右示意已对调 */}
                      <rect
                        x={openingSide === 'left' ? (rx + rw - 8) : (rx - 4)}
                        y={ry + rh / 2 - Math.min(40, rh * 0.32) / 2}
                        width="8"
                        height={Math.min(40, rh * 0.32)}
                        fill="var(--brand-hex-600)"
                        rx="2"
                      />
                      <text
                        x={openingSide === 'left' ? (rx + rw - 12) : (rx + 10)}
                        y={ry + rh / 2 + 3}
                        fontSize="10"
                        fill="var(--brand-hex-800)"
                        textAnchor={openingSide === 'left' ? 'end' : 'start'}
                      >
                        {ui.handle}
                      </text>

                      {hingePositions.map((hp, idx) => {
                        const hy = ry + (Math.max(0, Math.min(calc.h, hp)) / Math.max(1, calc.h)) * rh;
                        const hx = openingSide === 'left' ? rx : (rx + rw - 6);
                        return <rect key={`hinge-${idx}`} x={hx} y={hy - 3} width="6" height="6" fill="#ef4444" rx="1" />;
                      })}
                      {hingePositions.slice(0, -1).map((hp, idx) => {
                        const hy1 = ry + (Math.max(0, Math.min(calc.h, hp)) / Math.max(1, calc.h)) * rh;
                        const hy2 = ry + (Math.max(0, Math.min(calc.h, hingePositions[idx + 1])) / Math.max(1, calc.h)) * rh;
                        const midY = (hy1 + hy2) / 2;
                        const tx = openingSide === 'left' ? (rx + 14) : (rx + rw - 14);
                        return (
                          <text
                            key={`gap-${idx}`}
                            x={tx}
                            y={midY}
                            fontSize="9"
                            fill="#7f1d1d"
                            textAnchor={openingSide === 'left' ? 'start' : 'end'}
                          >
                            {`${Math.round(hingePositions[idx + 1] - hp)}mm`}
                          </text>
                        );
                      })}
                      <text
                        x={openingSide === 'left' ? (rx + 10) : (rx + rw - 10)}
                        y={ry + 12}
                        fontSize="10"
                        fill="#991b1b"
                        textAnchor={openingSide === 'left' ? 'start' : 'end'}
                      >
                        {ui.hinge} × {hingePositions.length}
                      </text>
                    </>
                  )}
                </>
              );
            })()}

            {/* dimension labels */}
            <line x1="30" y1="202" x2="250" y2="202" stroke="#64748b" strokeWidth="1" />
            <line x1="22" y1="20" x2="22" y2="190" stroke="#64748b" strokeWidth="1" />
            <text x="140" y="214" fontSize="11" fill="#334155" textAnchor="middle">{ui.widthShort} {calc.w}mm</text>
            <text x="10" y="108" fontSize="11" fill="#334155" transform="rotate(-90 10 108)" textAnchor="middle">{ui.heightShort} {calc.h}mm</text>
            <text x="260" y="30" fontSize="10" fill="#334155">{ui.widthHeightHint}</text>
          </svg>
        </div>
      )}

      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-2">
        {isMarinePegboard && <div className="flex flex-wrap justify-between gap-2 text-sm font-bold text-slate-600">
          <span>{language === 'cn' ? '板材及上色 + 打孔' : language === 'jp' ? '合板・塗装 + 穴加工' : 'Board and finish + drilling'}</span>
          <span>￥{Number((calc.unitRate - MARINE_PEGBOARD_SURCHARGE_PER_SQM).toFixed(2))} + ￥{MARINE_PEGBOARD_SURCHARGE_PER_SQM} = ￥{Number(calc.unitRate.toFixed(2))}/㎡</span>
        </div>}
        <div className="flex justify-between font-bold text-slate-600">
          <span>{t.qq_area || '面积'}</span>
          <span>{calc.areaSqm.toFixed(3)}㎡</span>
        </div>
        <div className="flex justify-between font-bold text-slate-600">
          <span>{t.qq_unitPrice || '单价'}</span>
          <span>{currency}{calc.unitPrice.toFixed(1)}</span>
        </div>
        {isDoor && (
          <>
            <div className="flex justify-between font-bold text-slate-600">
              <span>{language === 'cn' ? '门板计价' : language === 'jp' ? 'パネル単価' : 'Panel price'}</span>
              <span>{currency}{calc.boardUnitPrice.toFixed(1)}</span>
            </div>
            <div className="flex justify-between font-bold text-slate-600">
              <span>{ui.hingeFee} ({calc.hingeCount} × {currency}{DOOR_HINGE_UNIT_PRICE})</span>
              <span>{currency}{calc.hingeFeePerPiece.toFixed(1)}</span>
            </div>
          </>
        )}
        <div className="flex justify-between font-black text-slate-900 text-lg">
          <span>{t.total || '总计'}</span>
          <span>{currency}{calc.subtotal.toFixed(1)}</span>
        </div>
        {calc.minAreaApplied && (
          <div className="text-xs font-bold text-orange-600">{isMarineBoard ? t.qq_minAreaWarning : (language === 'cn' ? `同品类、同材质、同厚度、同颜色累计不足${minimumArea}㎡，按${minimumArea}㎡计费；购物车合并计算。` : 'Matching material, thickness and color share a 0.2m² minimum in the cart.')}</div>
        )}
        {isDoor && <div className="text-xs font-bold text-slate-600">{ui.doorNote}</div>}
        {isDoor && <div className="text-xs font-bold text-slate-600">{ui.doorSizeLimit}</div>}
        {isPegboard && <div className="text-xs font-bold text-slate-600">{pegPatternLabel(pegHoles, language)}</div>}
        {isDoor && isPegPanel && (
          <div className="text-xs font-bold text-slate-600">
            {language === 'cn' ? '默认孔型：宜家孔（竖向长圆孔）。' : language === 'jp' ? '標準穴：IKEA穴（縦長穴）。' : 'Default hole pattern: IKEA vertical slots.'}
          </div>
        )}
        {isPegboard && !isMarinePegboard && !(useSurfaceSelector && surfaceKind === 'pegboard' && surface.surfaceProcess) && <div className="text-xs font-bold text-slate-600">{ui.pegboardLimit}</div>}
        {(isPegboard || isDoor) && <div className="text-xs font-bold text-slate-500">{ui.diagramNotice}</div>}
        {(isPegboard || isDoor) && <div className="text-xs font-bold text-slate-500">{ui.wechatNotice}</div>}
        {isDoor && (
          <div className="text-xs font-bold text-slate-600">
            {language === 'cn' ? '备注' : language === 'jp' ? '備考' : 'Note'}：
            {language === 'cn'
              ? `上铰链离上端 ${topOffset}mm，下铰链离下端 ${bottomOffset}mm；${ui.hingeGap}：${hingeGaps.length ? hingeGaps.map(g => `${g}mm`).join(' / ') : '-'}。`
              : language === 'jp'
                ? `上ヒンジ端距離 ${topOffset}mm、下ヒンジ端距離 ${bottomOffset}mm；${ui.hingeGap}: ${hingeGaps.length ? hingeGaps.map(g => `${g}mm`).join(' / ') : '-'}`
                : `Top hinge offset ${topOffset}mm, bottom hinge offset ${bottomOffset}mm; ${ui.hingeGap}: ${hingeGaps.length ? hingeGaps.map(g => `${g}mm`).join(' / ') : '-'}.`}
          </div>
        )}
      </div>

      {isDoor && calc.h > MAX_DOOR_HEIGHT_MM && (
        <div className="text-xs font-bold text-red-600">{language === 'cn' ? '高度不支持超过3000mm' : language === 'jp' ? '高さは3000mmを超えられません' : 'Height over 3000mm is not supported'}</div>
      )}

      <NumericActionButton
        onClick={handleSubmit}
        disabled={hasRangeError || !!pegPreview.error || !!surfaceError || saving || !allowedThicknessSet.has(effectiveThickness)}
        className="w-full bg-blue-600 text-white py-4 rounded-2xl font-black hover:bg-blue-500 transition-all"
      >
        {saving ? (language==='cn'?'保存中…':language==='en'?'Saving…':'保存中…') : onSaveConfiguration ? (language==='cn'?'保存并确认此项配置':language==='en'?'Save and confirm this item':'保存してこの項目を確認') : initialItem ? (language === 'cn' ? '更新并返回购物车' : language === 'jp' ? '更新してカートへ戻る' : 'Update & Back to Cart') : (language === 'cn' ? '加入购物车并去支付' : language === 'jp' ? 'カートに追加して支払いへ' : 'Add to Cart and Pay')}
      </NumericActionButton>
    </div>
  );
};

export default BoardQuoteEditor;
