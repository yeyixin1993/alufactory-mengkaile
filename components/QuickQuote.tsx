import { DANGER_FEE_THRESHOLD_MM as PROFILE_DANGER_FEE_THRESHOLD_MM } from '../data/profilePricing';
import AccessoryKitOption from './AccessoryKitOption';
import {
  buildAccessoryKitLines,
  getFastenerPairingMeta,
  isPrimaryAccessoryRow,
  kitLinesTotal,
  roundKitMoney,
  type KitCustomization,
} from '../utils/accessoryKit';
import { DraftNumberInput, NumericActionButton } from './DraftNumberInput';
import { ENABLED_METAL_BOARD_THICKNESSES, PEGBOARD_PRICE_PER_SQM, ALUMINUM_PLATE_PRICE_PER_SQM, VIP_PLUS_PEGBOARD_PRICE_PER_SQM, VIP_PLUS_ALUMINUM_PLATE_PRICE_PER_SQM, MARINE_BOARD_FULL_SHEET_PRICE, roundMarineUnitPrice, MARINE_BOARD_SPEC_PRICE_PER_SQM, MARINE_BOARD_COLORED_SURCHARGE_PER_SQM, MARINE_BOARD_WEIGHT_PER_SQM, IRON_BOARD_WEIGHT_PER_SQM, MARINE_BOARD_THICKNESSES, MARINE_PEGBOARD_SURCHARGE_PER_SQM, MIN_BOARD_CHARGE_AREA_SQM, MAX_PROFILE_LENGTH_MM, MAX_BOARD_WIDTH_MM, MAX_BOARD_HEIGHT_MM, MARINE_BOARD_MAX_WIDTH_MM, MARINE_BOARD_MAX_HEIGHT_MM } from '../utils/quickQuoteCatalog';
import { calculateFrameUnitPrice } from '../utils/framePricing';
import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { Language, User } from '../types';
import {
  COLOR_ONLY_COLORED_SECTION_IDS,
  PROFILE_COLORS,
  PROFILE_VARIANTS,
  PROFILE_WEIGHTS,
  SHIPPING_METHOD_NAMES,
  billableShippingKg,
  SHIPPING_RATES,
  SHIPPING_RATES_AN,
  SHIPPING_RATES_EXPRESS,
  SHIPPING_RATES_SF,
  TRANSLATIONS,
} from '../constants';
import type { ShippingMethod } from '../constants';
import {
  ACCESSORY_CODE_IMAGE_MAP,
  CUSTOMER_ACCESSORY_ROWS,
  getAccessoryRowSeriesLabel,
  type AccessoryColorMode,
} from '../data/accessoryCatalog';
import { ACCESSORY_BULK_THRESHOLD, isAccessoryBulkEligible } from '../utils/accessoryPricing';
import {
  resolveAccessoryUnitPrice,
  setAccessoryQuantity,
  summarizeAccessoryQuote,
} from '../utils/accessoryQuote';
import { getAccessoryShippingWeightKg, normalizeMembershipLevel } from '../utils/membership';
import { calculateQuickProfileRow, normalizeQuickProfileRow } from '../utils/quickQuoteProfile';
import { getAPillarMillingSpec, getAPillarMillingSpecs, normalizeAPillarMilling, type APillarMillingOption } from '../data/aPillarMilling';
import QuickQuoteProfileDetails from './QuickQuoteProfileDetails';
import ProfileSectionGuide from './ProfileSectionGuide';
import ProfileSurfaceSelector, { useColorProcessCatalog } from './ProfileSurfaceSelector';
import { getSurfaceMaxLength, cutEndForFinish, finishForCutEnd, selectProfileSurfaceForLength, type SurfaceProcess } from '../data/profileColorProcesses';
import { useProfileMaterialPricing } from './useProfileMaterialPricing';
import { getCurrency } from '../utils/currency';

import ProductSurfaceSelector from './ProductSurfaceSelector';
import { clearProductSurface, getProductSurfaceError, canAnodizeAccessorySelection, type ProductSurfaceKind, type ProductSurfaceSelection } from '../data/productSurfaceProcesses';
const frameSurfaceKind = (kind: string): ProductSurfaceKind => kind === 'aluminum' ? 'aluminum_frame' : kind === 'alu_wood' ? 'veneered_frame' : 'wood_frame';

type QuickQuoteProduct = 'profile' | 'aluminum_plate' | 'pegboard' | 'marine_board' | 'frame' | 'accessory';
type ProfileSection = 'natural' | 'colored';
type FrameType = 'wood' | 'aluminum' | 'alu_wood';
type MarineSpecId = 'marine_bbb_uv_film' | 'marine_bbb_plain';
type QuickQuoteShippingMethod = Exclude<ShippingMethod, 'sf_collect'>;
type ShippingSelection = 'auto' | QuickQuoteShippingMethod;

interface ShippingOption {
  method: QuickQuoteShippingMethod;
  fee: number;
  firstWeightKg: number;
  firstFee: number;
  nextFee: number;
  overlengthFee: number;
}

interface ProfileRow {
  surfaceProcess?: SurfaceProcess;
  manualProcessLocked?: boolean;
  surfaceProcessName?: string;
  surfaceCutEnd?: 'natural' | 'colored';
  anodizedFinish?: 'matte' | 'gloss';
  colorNames?: Record<Language, string>;
  colorHex?: string;
  colorImageUrl?: string;
  id: string;
  model: string;
  length: number;
  colorId: string;
  section: ProfileSection;
  aPillarMilling: APillarMillingOption;
  tappingCount: number;
  throughHoleCount: number;
  countersunkHoleCount: number;
  threadedHoleCount: number;
  miter45CutCount: number;
  quantity: number;
}

interface BoardRow extends ProductSurfaceSelection {
  boardMaterial?: 'aluminum' | 'iron' | 'marine';
  id: string;
  thickness: number;
  colorId: string;
  marineSpecId?: MarineSpecId;
  boardPurchaseMode?: 'custom' | 'full_sheet';
  width: number;
  height: number;
  quantity: number;
}

interface FrameRow extends ProductSurfaceSelection {
  id: string;
  frameType: FrameType;
  innerWidth: number;
  innerHeight: number;
  quantity: number;
}


const MARINE_SPECS: Record<MarineSpecId, { id: MarineSpecId; name: Record<Language, string> }> = {
  marine_bbb_uv_film: {
    id: 'marine_bbb_uv_film',
    name: {
      cn: 'BBB两面UV清漆+覆膜',
      en: 'BBB double-side UV varnish + film',
      jp: 'BBB両面UVクリア+フィルム',
    },
  },
  marine_bbb_plain: {
    id: 'marine_bbb_plain',
    name: {
      cn: 'BBB素板',
      en: 'BBB plain board',
      jp: 'BBB素板',
    },
  },
};

const round1 = (n: number) => Number(n.toFixed(1));
const safeNonNegative = (value: number | null | undefined) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
};

const createProfileRow = (): ProfileRow => ({
  id: Math.random().toString(36).slice(2, 10),
  model: '2020',
  length: 0,
  colorId: 'natural',
  section: 'natural',
  aPillarMilling: 'none',
  tappingCount: 0,
  throughHoleCount: 0,
  countersunkHoleCount: 0,
  threadedHoleCount: 0,
  miter45CutCount: 0,
  quantity: 0,
});

const createBoardRow = (thickness: number, patch?: Partial<BoardRow>): BoardRow => ({
  id: Math.random().toString(36).slice(2, 10),
  thickness,
  colorId: patch?.colorId || 'natural',
  marineSpecId: patch?.marineSpecId,
  width: 0,
  height: 0,
  quantity: 0,
});

const createFrameRow = (): FrameRow => ({
  id: Math.random().toString(36).slice(2, 10),
  frameType: 'wood',
  colorId: 'wood_natural',
  innerWidth: 0,
  innerHeight: 0,
  quantity: 0,
});

const getProfileFinishByRow = (row: ProfileRow): 'oxidized' | 'electrophoretic' | 'powder' => {
  if (row.colorId === 'natural') return 'oxidized';
  return row.section === 'natural' ? 'electrophoretic' : 'powder';
};

const calcShippingOptionsByProvince = (
  province: string,
  totalWeightKg: number,
  hasOverlength: boolean
): ShippingOption[] => {
  const overlengthFee = hasOverlength ? 20 : 0;

  const expressRate = SHIPPING_RATES_EXPRESS[province] || { first: 8.4, next: 4 };
  const standardRate = SHIPPING_RATES[province] || { first: 12, next: 5 };
  const sfRate = SHIPPING_RATES_SF[province] || { first: 18, next: 5 };
  const annengRate = SHIPPING_RATES_AN[province] || { first: 50, next: 3 };

  const roundedWeight = billableShippingKg(totalWeightKg);

  const express = round1(expressRate.first + (roundedWeight - 1) * expressRate.next + overlengthFee);
  const standard = round1(standardRate.first + (roundedWeight - 1) * standardRate.next + overlengthFee);
  const sf = round1(sfRate.first + (roundedWeight - 1) * sfRate.next + overlengthFee);

  const anneng =
    roundedWeight <= 15
      ? round1(annengRate.first)
      : round1(annengRate.first + (roundedWeight - 15) * annengRate.next);

  return [
    {
      method: 'express',
      fee: express,
      firstWeightKg: 1,
      firstFee: expressRate.first,
      nextFee: expressRate.next,
      overlengthFee,
    },
    {
      method: 'standard',
      fee: standard,
      firstWeightKg: 1,
      firstFee: standardRate.first,
      nextFee: standardRate.next,
      overlengthFee,
    },
    {
      method: 'sf',
      fee: sf,
      firstWeightKg: 1,
      firstFee: sfRate.first,
      nextFee: sfRate.next,
      overlengthFee,
    },
    {
      method: 'anneng',
      fee: anneng,
      firstWeightKg: 15,
      firstFee: annengRate.first,
      nextFee: annengRate.next,
      overlengthFee: 0,
    },
  ];
};

const QuickQuote: React.FC<{ language: Language; user?: User | null }> = ({ language, user }) => {
  useEffect(() => { window.scrollTo(0, 0); }, []);
  const [searchParams] = useSearchParams();
  const processPreview = searchParams.get('colorProcessPreview') === '1';
  const { catalog: processCatalog } = useColorProcessCatalog();
  const t = TRANSLATIONS[language];
  const currency = getCurrency(language);
  const millingText = {
    cn: { title: 'A柱铣型', none: '不加工A柱', fee: 'A柱铣型加工费', perMeter: '元/米', finish: 'A柱铣型支持本色、彩色（截面彩色）；彩色的截面本色暂不提供。', formula: '报价 =（型材每米单价 + A柱加工每米单价）× 长度（米）× 数量；其他加工另计。' },
    en: { title: 'A-pillar milling', none: 'No A-pillar milling', fee: 'A-pillar milling fee', perMeter: `${currency}/m`, finish: 'Available in natural aluminum or color with colored cut ends. Natural cut ends are unavailable for colored milled profiles.', formula: 'Quote = (profile price/m + milling fee/m) × length (m) × quantity. Other machining is added separately.' },
    jp: { title: 'Aピラー切削', none: 'Aピラー加工なし', fee: 'Aピラー切削加工費', perMeter: `${currency}/m`, finish: 'アルミ本色、またはカラー（断面もカラー）に対応。カラー材の本色断面は現在選択できません。', formula: '見積 =（形材のメートル単価 + Aピラー加工のメートル単価）× 長さ（m）× 数量。その他の加工は別途加算。' },
  }[language];
  const membershipLevel = normalizeMembershipLevel(user?.membershipLevel);
  const isVipPlus = membershipLevel === 'vip_plus';
  const profilePricing = useProfileMaterialPricing();
  const perPiecePrefix = t.qq_perPiecePrefix || '';
  const buildPerPieceLabel = (label: string) => {
    if (!perPiecePrefix) return label;
    return language === 'cn' ? `${perPiecePrefix}${label}` : `${perPiecePrefix} ${label}`;
  };

  const [selectedProvince, setSelectedProvince] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<QuickQuoteProduct>('profile');
  const [shippingSelection, setShippingSelection] = useState<ShippingSelection>('auto');

  const [profileRows, setProfileRows] = useState<ProfileRow[]>(() => {
    const row = createProfileRow();
    const model = searchParams.get('profile');
    if (model && PROFILE_VARIANTS.some(variant => variant.id === model)) row.model = model;
    row.aPillarMilling = normalizeAPillarMilling(row.model, searchParams.get('aPillarMilling'));
    return [normalizeQuickProfileRow(row)];
  });
  const [hasChosenProfileColor, setHasChosenProfileColor] = useState(false);
  const [aluPlateRows, setAluPlateRows] = useState<BoardRow[]>([createBoardRow(2)]);
  const [pegboardRows, setPegboardRows] = useState<BoardRow[]>([createBoardRow(2)]);
  const [marineBoardRows, setMarineBoardRows] = useState<BoardRow[]>([
    createBoardRow(18, { marineSpecId: 'marine_bbb_uv_film', colorId: 'natural' }),
  ]);
  const [frameRows, setFrameRows] = useState<FrameRow[]>([createFrameRow()]);
  const [accessoryQtyMap, setAccessoryQtyMap] = useState<Record<string, number>>({});
  const [accessoryKitEnabled, setAccessoryKitEnabled] = useState<Record<string, boolean>>({});
  const [accessoryKitCustom, setAccessoryKitCustom] = useState<Record<string, KitCustomization>>({});
  const [accessoryTab, setAccessoryTab] = useState<'accessories' | 'fasteners' | 'all'>('accessories');
  const [invalidAccessoryKeys, setInvalidAccessoryKeys] = useState<Record<string, boolean>>({});
  const [accessoryColorMode, setAccessoryColorMode] = useState<AccessoryColorMode>('natural');
  const [accessorySurface, setAccessorySurface] = useState<ProductSurfaceSelection>({colorId: 'silver'});
  const accessoryColorId = accessorySurface.colorId;
  const setAccessoryColorId = (colorId: string) => setAccessorySurface({colorId});
  const [accessorySearch, setAccessorySearch] = useState('');
  const [showSummary, setShowSummary] = useState(false);

  const clearCategory = (key: QuickQuoteProduct) => {
    if (key === 'profile') {
      setProfileRows([createProfileRow()]);
      setHasChosenProfileColor(false);
      return;
    }
    if (key === 'aluminum_plate') {
      setAluPlateRows([createBoardRow(2)]);
      return;
    }
    if (key === 'pegboard') {
      setPegboardRows([createBoardRow(2)]);
      return;
    }
    if (key === 'marine_board') {
      setMarineBoardRows([createBoardRow(18, { marineSpecId: 'marine_bbb_uv_film', colorId: 'natural' })]);
      return;
    }
    if (key === 'frame') {
      setFrameRows([createFrameRow()]);
      return;
    }
    if (key === 'accessory') {
      setAccessoryQtyMap({});
      setAccessoryKitEnabled({});
      setAccessoryKitCustom({});
      setInvalidAccessoryKeys({});
    }
  };

  const provinces = useMemo(() => Object.keys(SHIPPING_RATES).sort(), []);
  const marineBoardColorOptions = useMemo(() => {
    const base = PROFILE_COLORS.filter((c) => c.id !== 'natural');
    return [
      {
        id: 'natural',
        name: {
          en: 'Original',
          cn: '原色',
          jp: '原色',
        },
        maxLength: 3150,
      },
      ...base,
    ];
  }, []);

  const profileRowsCalculated = useMemo(() => {
    return profileRows.map(row => calculateQuickProfileRow(row, 0, membershipLevel));
  }, [profileRows, profilePricing, membershipLevel, processCatalog]);

  const pricedProfileRows = useMemo(() => profileRowsCalculated.filter(result => !result.pricingUnavailable).map(result => result.row), [profileRowsCalculated]);

  const profileSummary = useMemo(() => {
    const itemTotal = round1(profileRowsCalculated.reduce((sum, x) => sum + x.subtotal, 0));
    const totalWeightKg = profileRowsCalculated.reduce((sum, x) => sum + x.totalWeightKg, 0);
    return { itemTotal, totalWeightKg };
  }, [profileRowsCalculated]);

  const calcBoardRows = (
    rows: BoardRow[],
    priceMap: Record<number, number>,
    kind: 'marine_board' | 'pegboard' | 'aluminum_plate'
  ) => {
    const validMetalSize = (w: number, h: number) =>
      w >= 101 && h >= 101 && Math.min(w, h) <= MAX_BOARD_HEIGHT_MM && Math.max(w, h) <= MAX_BOARD_WIDTH_MM;
    return rows.map((row) => {
      const marine = kind === 'marine_board' || row.boardMaterial === 'marine';
      const surfaceKind = marine ? 'marine_board' : row.boardMaterial === 'iron' ? 'iron_board' : kind;
      const rawW = row.width;
      const rawH = row.height;
      const rawQty = row.quantity ?? 0;
      const width = Number.isFinite(rawW) ? Math.max(0, rawW) : 0;
      const height = Number.isFinite(rawH) ? Math.max(0, rawH) : 0;
      const qty = Number.isFinite(rawQty) ? Math.max(0, rawQty) : 0;
      const areaSqm = (width * height) / 1_000_000;
      // Wooden pegboards use the same per-piece minimum as P6, never the metal group minimum.
      const groupArea = marine ? areaSqm : rows.filter(other =>
        (other.boardMaterial || 'aluminum') === (row.boardMaterial || 'aluminum')
        && other.thickness === row.thickness && other.colorId === row.colorId
        && validMetalSize(other.width, other.height) && other.quantity > 0 && Number.isInteger(other.quantity)
        && !getProductSurfaceError(surfaceKind, other, { width: other.width, height: other.height }, processCatalog)
      ).reduce((sum, other) => sum + other.width * other.height * other.quantity / 1e6, 0);
      const minimum = row.boardMaterial === 'iron' && kind === 'pegboard' ? 0.3 : MIN_BOARD_CHARGE_AREA_SQM;
      const chargedArea = marine ? (areaSqm > 0 ? Math.max(areaSqm, minimum) : 0)
        : groupArea > 0 ? areaSqm * Math.max(minimum, groupArea) / groupArea : 0;
      const specId = row.marineSpecId || 'marine_bbb_uv_film';
      const unitRate = marine
        ? MARINE_BOARD_SPEC_PRICE_PER_SQM[specId][row.thickness]
          + (['natural', 'wood_natural'].includes(row.colorId) ? 0 : MARINE_BOARD_COLORED_SURCHARGE_PER_SQM)
          + (kind === 'pegboard' ? MARINE_PEGBOARD_SURCHARGE_PER_SQM : 0)
        : row.boardMaterial === 'iron' ? (kind === 'pegboard' ? 300 : 250) : (priceMap[row.thickness] || 0);
      const badWidth = Number.isNaN(rawW) || (rawW !== 0 && (!Number.isFinite(rawW) || (marine ? (rawW < 1 || rawW > MARINE_BOARD_MAX_WIDTH_MM) : (rawW < 101 || rawW > MAX_BOARD_WIDTH_MM))));
      const badHeight = Number.isNaN(rawH) || (rawH !== 0 && (!Number.isFinite(rawH) || (marine ? (rawH < 1 || rawH > MARINE_BOARD_MAX_WIDTH_MM) : (rawH < 101 || rawH > MAX_BOARD_WIDTH_MM))));
      const badPair = !badWidth && !badHeight && rawW > 0 && rawH > 0 && (marine
        ? (Math.max(rawW, rawH) > MARINE_BOARD_MAX_WIDTH_MM || Math.min(rawW, rawH) > MARINE_BOARD_MAX_HEIGHT_MM)
        : !validMetalSize(rawW, rawH));
      const invalidSize = badWidth || badHeight || badPair;
      const invalidQuantity = Number.isNaN(rawQty) || (rawQty !== 0 && (!Number.isFinite(rawQty) || !Number.isInteger(rawQty) || rawQty < 1));
      const incomplete = !invalidSize && !invalidQuantity && (!rawW || !rawH || !rawQty);
      const surfaceError = (incomplete || invalidSize || invalidQuantity) ? null : getProductSurfaceError(surfaceKind, row, {width, height}, processCatalog, true, language);
      const pricingUnavailable = incomplete || invalidSize || invalidQuantity || !!surfaceError
        || !Number.isFinite(width) || !Number.isFinite(height) || !Number.isFinite(unitRate);
      const unitPrice = pricingUnavailable ? 0 : marine
        ? roundMarineUnitPrice(kind === 'marine_board' && row.boardPurchaseMode === 'full_sheet'
          ? MARINE_BOARD_FULL_SHEET_PRICE[specId][row.thickness] : chargedArea * unitRate)
        : round1(chargedArea * unitRate);
      const subtotal = pricingUnavailable ? 0 : round1(unitPrice * qty);
      const minAreaApplied = !pricingUnavailable && groupArea > 0 && groupArea < minimum;
      return { row, areaSqm: pricingUnavailable ? 0 : areaSqm, chargedArea: pricingUnavailable ? 0 : chargedArea, unitRate, unitPrice, subtotal, minAreaApplied, invalidSize, invalidQuantity, surfaceError, incomplete, pricingUnavailable };
    });
  };

  const aluPlatePriceMap = isVipPlus ? VIP_PLUS_ALUMINUM_PLATE_PRICE_PER_SQM : ALUMINUM_PLATE_PRICE_PER_SQM;
  const pegboardPriceMap = isVipPlus ? VIP_PLUS_PEGBOARD_PRICE_PER_SQM : PEGBOARD_PRICE_PER_SQM;

  const aluPlateCalculated = useMemo(() => calcBoardRows(aluPlateRows, aluPlatePriceMap, 'aluminum_plate'), [aluPlateRows, aluPlatePriceMap, processCatalog, language]);
  const pegboardCalculated = useMemo(() => calcBoardRows(pegboardRows, pegboardPriceMap, 'pegboard'), [pegboardRows, pegboardPriceMap, processCatalog, language]);
  const marineBoardCalculated = useMemo(() => calcBoardRows(marineBoardRows, {}, 'marine_board'), [marineBoardRows, processCatalog, language]);

  const marineBoardWeightKg = useMemo(() => {
    return [...marineBoardCalculated, ...pegboardCalculated.filter(x => x.row.boardMaterial === 'marine')].reduce((sum, x) => {
      const qty = Math.max(0, x.row.quantity || 0);
      if (qty <= 0 || x.pricingUnavailable) return sum;
      const weightPerSqm = MARINE_BOARD_WEIGHT_PER_SQM[x.row.thickness] || 0;
      return sum + (x.areaSqm * weightPerSqm * qty);
    }, 0);
  }, [marineBoardCalculated, pegboardCalculated]);

  // Galvanized steel (iron) boards no longer ship free — rated by area × 11.7 kg/m² (packed) × quantity.
  const ironBoardWeightKg = useMemo(() => {
    return [...aluPlateCalculated, ...pegboardCalculated].reduce((sum, x) => {
      if (x.row.boardMaterial !== 'iron') return sum;
      const qty = Math.max(0, x.row.quantity || 0);
      if (qty <= 0 || x.pricingUnavailable) return sum;
      return sum + (x.areaSqm * IRON_BOARD_WEIGHT_PER_SQM * qty);
    }, 0);
  }, [aluPlateCalculated, pegboardCalculated]);

  const rawAccessorySummary = useMemo(
    () => summarizeAccessoryQuote(accessoryQtyMap, accessoryColorMode, language, 1000, membershipLevel),
    [accessoryColorMode, accessoryQtyMap, language, membershipLevel],
  );
  const accessoryKitLines = useMemo(
    () =>
      rawAccessorySummary.lines.flatMap(({ row, quantity }) =>
        accessoryKitEnabled[row.key] === false
          ? []
          : buildAccessoryKitLines(
              row.defId,
              row.series,
              quantity,
              row.naturalOnly || row.unpaintedOnly ? 'natural' : accessoryColorMode,
              language,
              `${row.defId}::${row.series}`,
              membershipLevel,
              {
                colorId: accessoryColorMode === 'colored' ? accessoryColorId : 'natural',
                ...accessoryKitCustom[row.key],
              },
            ),
      ),
    [accessoryColorId, accessoryColorMode, accessoryKitCustom, accessoryKitEnabled, language, membershipLevel, rawAccessorySummary.lines],
  );

  const coloredRawAccessoryLines = rawAccessorySummary.lines.filter(({ row }) => !row.naturalOnly && !row.unpaintedOnly);
  const accessoryKind = canAnodizeAccessorySelection(coloredRawAccessoryLines.map(({row,quantity}) => ({code: row.defId, series: row.series, naturalOnly: row.naturalOnly, quantity}))) ? 'anodizable_accessory' : 'accessory';
  const accessorySurfaceError = accessoryColorMode === 'colored' && coloredRawAccessoryLines.length > 0
    ? getProductSurfaceError(accessoryKind, accessorySurface, {}, processCatalog) : null;
  const accessorySummary = accessorySurfaceError
    ? { ...rawAccessorySummary, total: 0, totalQuantity: 0, lines: [] }
    : {
        ...rawAccessorySummary,
        total: roundKitMoney(rawAccessorySummary.total + kitLinesTotal(accessoryKitLines)),
        totalQuantity: rawAccessorySummary.totalQuantity + accessoryKitLines.reduce((n, l) => n + l.quantity, 0),
      };

  // Blank/default rows are not goods; check every non-accessory category,
  // including categories whose shipping weight is not calculated here.
  const hasOtherQuotedItems = pricedProfileRows.some(row => row.quantity > 0 && row.length > 0)
    || [...aluPlateCalculated, ...pegboardCalculated, ...marineBoardCalculated].some(result => !result.pricingUnavailable)
    || frameRows.some(row => row.quantity > 0 && Number.isInteger(row.quantity) && row.innerWidth >= 15 && row.innerHeight >= 15 && !getProductSurfaceError(frameSurfaceKind(row.frameType), row, {width:row.innerWidth*10,height:row.innerHeight*10}, processCatalog));
  const accessoryWeightKg = !hasOtherQuotedItems
    ? getAccessoryShippingWeightKg(user, accessorySummary.totalQuantity > 0, accessorySummary.total)
    : 0;

  const shippingSummary = useMemo(() => {
    const exactTotalWeightKg = profileSummary.totalWeightKg + marineBoardWeightKg + ironBoardWeightKg + accessoryWeightKg;
    const totalWeightKg = exactTotalWeightKg > 0 ? Math.max(0.1, round1(exactTotalWeightKg)) : 0;
    const hasOverlength = pricedProfileRows.some((row) => row.length > 1500 && row.quantity > 0);
    const options = selectedProvince
      ? calcShippingOptionsByProvince(selectedProvince, exactTotalWeightKg, hasOverlength)
      : [];
    const cheapestOption = options.length > 0
      ? options.reduce((best, current) => (current.fee < best.fee ? current : best), options[0])
      : null;

    if (!selectedProvince || exactTotalWeightKg <= 0 || !cheapestOption) {
      return {
        method: null as ShippingMethod | null,
        fee: 0,
        overlengthFee: 0,
        totalWeightKg,
        options,
        cheapestMethod: cheapestOption?.method || null,
      };
    }

    const selectedOption = shippingSelection === 'auto'
      ? cheapestOption
      : options.find((option) => option.method === shippingSelection) || cheapestOption;

    return {
      method: selectedOption.method as ShippingMethod,
      fee: selectedOption.fee,
      overlengthFee: selectedOption.overlengthFee,
      totalWeightKg,
      options,
      cheapestMethod: cheapestOption.method,
    };
  }, [accessoryWeightKg, ironBoardWeightKg, marineBoardWeightKg, pricedProfileRows, profileSummary.totalWeightKg, selectedProvince, shippingSelection]);

  const shippingMethods: QuickQuoteShippingMethod[] = ['express', 'standard', 'sf', 'anneng'];
  const cheapestShippingOption = shippingSummary.options.find(
    (option) => option.method === shippingSummary.cheapestMethod
  );

  const frameCalculated = useMemo(() => {
    return frameRows.map((row) => {
      const rawW = row.innerWidth;
      const rawH = row.innerHeight;
      const rawQty = row.quantity ?? 0;
      const invalidSize = Number.isNaN(rawW) || Number.isNaN(rawH)
        || (rawW !== 0 && (!Number.isFinite(rawW) || rawW < 15))
        || (rawH !== 0 && (!Number.isFinite(rawH) || rawH < 15));
      const invalidQuantity = Number.isNaN(rawQty) || (rawQty !== 0 && (!Number.isFinite(rawQty) || !Number.isInteger(rawQty) || rawQty < 1));
      const incomplete = !invalidSize && !invalidQuantity && (!rawW || !rawH || !rawQty);
      const qty = Number.isFinite(rawQty) ? Math.max(0, rawQty) : 0;
      const surfaceError = (incomplete || invalidSize || invalidQuantity) ? null : getProductSurfaceError(frameSurfaceKind(row.frameType), row, {width: rawW * 10, height: rawH * 10}, processCatalog);
      const pricingUnavailable = incomplete || invalidSize || invalidQuantity || !!surfaceError;
      const unitPrice = pricingUnavailable ? 0 : calculateFrameUnitPrice(rawW * 10, rawH * 10);
      const subtotal = pricingUnavailable ? 0 : round1(unitPrice * qty);
      return { row, unitPrice, subtotal, surfaceError, incomplete, invalidSize, invalidQuantity, pricingUnavailable };
    });
  }, [frameRows, processCatalog]);

  const hasAnyValidationError = useMemo(() => {
    return profileRowsCalculated.some((x) => Boolean(x.validationMessage))
      || [...aluPlateCalculated, ...pegboardCalculated, ...marineBoardCalculated].some(
        (x) => x.invalidSize || x.invalidQuantity || (Boolean(x.surfaceError) && Boolean(x.row.colorId))
      )
      || frameCalculated.some((x) => x.invalidSize || x.invalidQuantity || (Boolean(x.surfaceError) && Boolean(x.row.colorId)))
      || Object.values(invalidAccessoryKeys).some(Boolean)
      || Boolean(accessorySurfaceError);
  }, [profileRowsCalculated, aluPlateCalculated, pegboardCalculated, marineBoardCalculated, frameCalculated, invalidAccessoryKeys, accessorySurfaceError]);
  const pendingCorrectionText = language === 'cn'
    ? '待修正尺寸或数量后计价'
    : language === 'jp'
      ? '寸法・数量を修正後に見積計算'
      : 'Correct dimensions or quantity to calculate price';

  const accessoryRowsFiltered = useMemo(() => {
    const needle = accessorySearch.trim().toLowerCase();
    return CUSTOMER_ACCESSORY_ROWS.filter((row) => {
      if (!needle) {
        if (accessoryTab === 'accessories' && !isPrimaryAccessoryRow(row)) return false;
        if (accessoryTab === 'fasteners' && isPrimaryAccessoryRow(row)) return false;
      }
      if (!needle) return true;
      const pairing = getFastenerPairingMeta(row.defId, language);
      return [
        String(row.code),
        row.codeLabel?.[language] || '',
        row.name[language],
        row.series,
        getAccessoryRowSeriesLabel(row, language),
        row.note || '',
        pairing?.pairedLabel || '',
        pairing?.mountingNote || '',
      ].join(' ').toLowerCase().includes(needle);
    });
  }, [accessorySearch, accessoryTab, language]);

  const compactSummary = useMemo(() => {
    const profileMetersMap = new Map<string, number>();
    pricedProfileRows.forEach((row) => {
      const qty = Math.max(0, row.quantity || 0);
      const lengthMm = Math.max(0, row.length || 0);
      if (qty <= 0 || lengthMm <= 0) return;
      const colorName = row.colorNames?.[language] || PROFILE_COLORS.find(c => c.id === row.colorId)?.name[language] || row.colorId;
      const milling = getAPillarMillingSpec(row.model, row.aPillarMilling);
      const key = `${row.model} · ${colorName}${row.colorId === 'natural' ? ` · ${t.finishOxidized}` : row.surfaceProcessName ? ` · ${row.section === 'natural' ? t.qq_sectionNatural : t.qq_sectionColored}` : ''}${milling ? ` · ${millingText.title} ${milling.name[language]}` : ''}`;
      const prev = profileMetersMap.get(key) || 0;
      profileMetersMap.set(key, prev + (lengthMm * qty) / 1000);
    });

    const summarizeBoardArea = (rowsCalculated: ReturnType<typeof calcBoardRows>) => {
      const byThickness = new Map<number, number>();
      rowsCalculated.forEach((x) => {
        const qty = Math.max(0, x.row.quantity || 0);
        if (x.pricingUnavailable || qty <= 0 || x.chargedArea <= 0) return;
        const prev = byThickness.get(x.row.thickness) || 0;
        byThickness.set(x.row.thickness, prev + x.chargedArea * qty);
      });
      return Array.from(byThickness.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([thickness, area]) => ({ thickness, area: round1(area) }));
    };

    const frameMetersMap = new Map<FrameType, number>();
    frameCalculated.filter(x => x.subtotal > 0).map(x => x.row).forEach((row) => {
      const qty = Math.max(0, row.quantity || 0);
      const w = Math.max(0, row.innerWidth || 0);
      const h = Math.max(0, row.innerHeight || 0);
      if (qty <= 0 || (w + h) <= 0) return;
      const prev = frameMetersMap.get(row.frameType) || 0;
      frameMetersMap.set(row.frameType, prev + ((w + h) * qty) / 100);
    });

    const profileDetails = pricedProfileRows
      .map((row) => {
        const qty = safeNonNegative(row.quantity || 0);
        const lengthMm = safeNonNegative(row.length || 0);
        if (qty <= 0 || lengthMm <= 0) return null;
        const colorName = row.colorNames?.[language] || PROFILE_COLORS.find(c => c.id === row.colorId)?.name[language] || row.colorId;
        const milling = getAPillarMillingSpec(row.model, row.aPillarMilling);
        const millingDetail = milling ? ` · ${millingText.title} ${milling.name[language]}（${milling.dimensions[language]}） +${milling.feePerMeter} ${millingText.perMeter}` : '';
        const countParts = [
          { label: t.qq_tappingCount, value: safeNonNegative(row.tappingCount) },
          { label: t.qq_throughHoleCount, value: safeNonNegative(row.throughHoleCount) },
          { label: t.qq_countersunkCount, value: safeNonNegative(row.countersunkHoleCount) },
          { label: t.qq_threadedHoleCount, value: safeNonNegative(row.threadedHoleCount) },
          { label: t.qq_miter45CutCount, value: safeNonNegative(row.miter45CutCount) },
        ]
          .filter((x) => x.value > 0)
          .map((x) => `${x.label}:${x.value}`)
          .join(' · ');
        return {
          id: row.id,
          text: `${row.model} · ${colorName} · ${row.colorId === 'natural' ? t.finishOxidized : row.section === 'natural' ? t.qq_sectionNatural : t.qq_sectionColored} · ${lengthMm}mm × ${qty}${millingDetail}${countParts ? ` · ${countParts}` : ''}`,
        };
      })
      .filter((x): x is { id: string; text: string } => Boolean(x));

    const profileProcessTotals = pricedProfileRows.reduce(
      (acc, row) => {
        const qty = safeNonNegative(row.quantity || 0);
        acc.tapping += safeNonNegative(row.tappingCount || 0) * qty;
        acc.through += safeNonNegative(row.throughHoleCount || 0) * qty;
        acc.countersunk += safeNonNegative(row.countersunkHoleCount || 0) * qty;
        acc.threaded += safeNonNegative(row.threadedHoleCount || 0) * qty;
        acc.miter45 += safeNonNegative(row.miter45CutCount || 0) * qty;
        return acc;
      },
      { tapping: 0, through: 0, countersunk: 0, threaded: 0, miter45: 0 }
    );

    const buildBoardDetails = (rows: BoardRow[]) =>
      rows
        .map((row) => {
          const qty = Math.max(0, row.quantity || 0);
          const width = Math.max(0, row.width || 0);
          const height = Math.max(0, row.height || 0);
          if (qty <= 0 || width <= 0 || height <= 0) return null;
          const marine = row.boardMaterial === 'marine';
          const colorName = row.colorNames?.[language] || (marine ? marineBoardColorOptions : PROFILE_COLORS).find(c => c.id === row.colorId)?.name[language] || row.colorId;
          const material = marine ? `${t.qq_marineBoard} · ${MARINE_SPECS[row.marineSpecId || 'marine_bbb_uv_film'].name[language]} · ` : '';
          return {
            id: row.id,
            text: `${material}${row.thickness}mm · ${colorName} · ${width}×${height}mm × ${qty}`,
          };
        })
        .filter((x): x is { id: string; text: string } => Boolean(x));

    const frameDetails = frameCalculated.filter(x => x.subtotal > 0).map(x => x.row)
      .map((row) => {
        const qty = Math.max(0, row.quantity || 0);
        const w = Math.max(0, row.innerWidth || 0);
        const h = Math.max(0, row.innerHeight || 0);
        if (qty <= 0 || w < 15 || h < 15) return null;
        const frameTypeLabel =
          row.frameType === 'wood' ? t.qq_woodFrame : row.frameType === 'aluminum' ? t.qq_aluFrame : t.qq_aluWoodFrame;
        return {
          id: row.id,
          text: `${frameTypeLabel} · ${row.colorNames?.[language] || row.colorId} · ${w*10}×${h*10}mm × ${qty}`,
        };
      })
      .filter((x): x is { id: string; text: string } => Boolean(x));

    return {
      profileMeters: Array.from(profileMetersMap.entries()).map(([name, meters]) => ({ name, meters: round1(meters) })),
      aluminumPlateArea: summarizeBoardArea(aluPlateCalculated),
      pegboardArea: summarizeBoardArea(pegboardCalculated),
      marineBoardArea: summarizeBoardArea(marineBoardCalculated),
      frameMeters: [
        { type: 'wood' as FrameType, label: t.qq_woodFrame },
        { type: 'aluminum' as FrameType, label: t.qq_aluFrame },
        { type: 'alu_wood' as FrameType, label: t.qq_aluWoodFrame },
      ]
        .map((x) => ({ label: x.label, meters: round1(frameMetersMap.get(x.type) || 0) }))
        .filter((x) => x.meters > 0),
      profileDetails,
      aluminumPlateDetails: buildBoardDetails(aluPlateCalculated.filter(x => !x.pricingUnavailable).map(x => x.row)),
      pegboardDetails: buildBoardDetails(pegboardCalculated.filter(x => !x.pricingUnavailable).map(x => x.row)),
      marineBoardDetails: marineBoardCalculated.filter(x => !x.pricingUnavailable).map(x => x.row)
        .map((row) => {
          const qty = Math.max(0, row.quantity || 0);
          const width = Math.max(0, row.width || 0);
          const height = Math.max(0, row.height || 0);
          if (qty <= 0 || width <= 0 || height <= 0) return null;
          const specId: MarineSpecId = row.marineSpecId === 'marine_bbb_plain' ? 'marine_bbb_plain' : 'marine_bbb_uv_film';
          const specName = MARINE_SPECS[specId].name[language];
          const colorName = (marineBoardColorOptions.find((c) => c.id === row.colorId) || marineBoardColorOptions[0]).name[language];
          return {
            id: row.id,
            text: `${row.boardPurchaseMode === 'full_sheet' ? (language === 'cn' ? '整张板 · ' : language === 'jp' ? '原板 · ' : 'Full sheet · ') : ''}${specName} · ${row.thickness}mm · ${colorName} · ${width}×${height}mm × ${qty}`,
          };
        })
        .filter((x): x is { id: string; text: string } => Boolean(x)),
      frameDetails,
      accessoryDetails: [
        ...accessorySummary.lines.map((line) => ({
          id: line.key,
          text: `${line.row.name[language]}${!line.row.naturalOnly && !line.row.unpaintedOnly && accessoryColorMode === 'colored' ? ` · ${accessorySurface.colorNames?.[language] || accessoryColorId}` : (line.row.unpaintedOnly ? (language === 'cn' ? ' · 304本色' : ' · 304 Natural') : '')} · ${getAccessoryRowSeriesLabel(line.row, language)}${line.row.lengthPriced ? ' · 1000mm' : ''} · ×${line.quantity}`,
        })),
        ...(accessorySurfaceError ? [] : accessoryKitLines.map((kit, idx) => ({
          id: `${kit.kitParentKey}::kit-${idx}`,
          text: `└ ${kit.name}${kit.colorNames?.[language] ? ` · ${kit.colorNames[language]}` : ''} · ×${kit.quantity}`,
        }))),
      ],
      accessoryColorMode,
      profileProcessTotals,
    };
  }, [
    pricedProfileRows,
    language,
    aluPlateCalculated,
    pegboardCalculated,
    marineBoardCalculated,
    frameRows,
    t.qq_woodFrame,
    t.qq_aluFrame,
    t.qq_aluWoodFrame,
    t.qq_sectionNatural,
    t.qq_sectionColored,
    t.qq_tappingCount,
    t.qq_throughHoleCount,
    t.qq_countersunkCount,
    t.qq_threadedHoleCount,
    t.qq_miter45CutCount,
    aluPlateRows,
    pegboardRows,
    marineBoardRows,
    marineBoardColorOptions,
    accessorySummary,
    accessoryKitLines,
    accessorySurfaceError,
    accessoryColorMode,
    accessorySurface,
    frameCalculated,
  ]);

  const categorySummary = useMemo(() => {
    const aluminumPlateItemTotal = round1(aluPlateCalculated.reduce((sum, x) => sum + x.subtotal, 0));
    const pegboardItemTotal = round1(pegboardCalculated.reduce((sum, x) => sum + x.subtotal, 0));
    const marineBoardItemTotal = round1(marineBoardCalculated.reduce((sum, x) => sum + x.subtotal, 0));
    const frameItemTotal = round1(frameCalculated.reduce((sum, x) => sum + x.subtotal, 0));
    const categories = [
      {
        key: 'profile',
        name: t.qq_aluminumProfile,
        itemTotal: profileSummary.itemTotal,
        total: profileSummary.itemTotal,
      },
      {
        key: 'aluminum_plate',
        name: t.qq_aluminumPlate,
        itemTotal: aluminumPlateItemTotal,
        total: aluminumPlateItemTotal,
      },
      {
        key: 'pegboard',
        name: t.qq_pegboard,
        itemTotal: pegboardItemTotal,
        total: pegboardItemTotal,
      },
      {
        key: 'marine_board',
        name: t.qq_marineBoard,
        itemTotal: marineBoardItemTotal,
        total: marineBoardItemTotal,
      },
      {
        key: 'frame',
        name: t.qq_frame,
        itemTotal: frameItemTotal,
        total: frameItemTotal,
      },
      {
        key: 'accessory',
        name: t.qq_accessory,
        itemTotal: accessorySummary.total,
        total: accessorySummary.total,
      },
    ].filter((c) => c.itemTotal > 0);

    const grandTotal = roundKitMoney(categories.reduce((sum, c) => sum + c.total, 0) + shippingSummary.fee);
    return { categories, grandTotal, shipping: shippingSummary };
  }, [
    t.qq_aluminumProfile,
    t.qq_aluminumPlate,
    t.qq_pegboard,
    t.qq_marineBoard,
    t.qq_frame,
    t.qq_accessory,
    profileSummary,
    aluPlateCalculated,
    pegboardCalculated,
    marineBoardCalculated,
    shippingSummary,
    frameCalculated,
    accessorySummary,
  ]);

  const updateProfileRow = (id: string, patch: Partial<ProfileRow>) => {
    setProfileRows((prev) => prev.map((r) => (r.id === id ? normalizeQuickProfileRow({ ...r, ...patch }) : r)));
  };

  const updateBoardRows = (setter: React.Dispatch<React.SetStateAction<BoardRow[]>>, id: string, patch: Partial<BoardRow>) => {
    setter((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const updateFrameRow = (id: string, patch: Partial<FrameRow>) => {
    setFrameRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const renderBoardEditor = (
    rows: BoardRow[],
    rowsCalculated: ReturnType<typeof calcBoardRows>,
    setter: React.Dispatch<React.SetStateAction<BoardRow[]>>,
    thicknessOptions: readonly number[],
    defaultThickness: number,
    showColorSelector = false,
    plainMarine = false,
  ) => {
    return (
      <div className="space-y-4">
        {rows.map((row, index) => {
          const calc = rowsCalculated[index];
          const marinePegboard = row.boardMaterial === 'marine';
          const showMarineSpecSelector = plainMarine || marinePegboard;
          const colorOptions = showMarineSpecSelector ? marineBoardColorOptions : PROFILE_COLORS;
          const thicknesses = showMarineSpecSelector ? MARINE_BOARD_THICKNESSES : row.boardMaterial === 'iron' ? [1] : thicknessOptions;
          const maxEdge = showMarineSpecSelector ? MARINE_BOARD_MAX_WIDTH_MM : MAX_BOARD_WIDTH_MM;
          const boardColor = colorOptions.find((c) => c.id === row.colorId) || colorOptions[0];
          const marineSpecLabel = language === 'cn' ? '海洋板规格' : language === 'jp' ? 'マリンボード仕様' : 'Marine Spec';
          const marineSpecId: MarineSpecId = row.marineSpecId === 'marine_bbb_plain' ? 'marine_bbb_plain' : 'marine_bbb_uv_film';
          return (
            <div key={row.id} className="bg-slate-50 border border-slate-200 rounded-2xl p-4 md:p-5 space-y-4">
              {plainMarine && <div>
                <label className="block text-xs font-black text-slate-500 mb-1">{language === 'cn' ? '购买方式' : language === 'jp' ? '購入方法' : 'Purchase option'}</label>
                <select value={row.boardPurchaseMode || 'custom'} onChange={e => updateBoardRows(setter, row.id, {
                  boardPurchaseMode: e.target.value as 'custom' | 'full_sheet',
                  ...(e.target.value === 'full_sheet' ? { ...clearProductSurface, width: 2440, height: 1220, colorId: 'natural', quantity: Math.max(1, row.quantity) } : {}),
                })} className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white">
                  <option value="custom">{language === 'cn' ? '定制尺寸（按平方米计价）' : language === 'jp' ? 'カスタムサイズ（㎡単価）' : 'Custom size (per m²)'}</option>
                  <option value="full_sheet">{language === 'cn' ? 'BBB 整张板（2440 × 1220 mm，按张计价）' : language === 'jp' ? 'BBB 原板（2440 × 1220 mm、枚単価）' : 'BBB full sheet (2440 × 1220 mm, per sheet)'}</option>
                </select>
              </div>}
              <div className={showMarineSpecSelector ? 'grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3' : 'grid grid-cols-3 gap-2 sm:grid-cols-3 sm:gap-3'}>
                <div>
                  <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_thickness} (mm)</label>
                  <select
                    aria-label={t.qq_thickness}
                    value={row.thickness}
                    onChange={(e) => updateBoardRows(setter, row.id, { thickness: Number(e.target.value) })}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white"
                  >
                    {thicknesses.map(v => {
                      const disabled = !showMarineSpecSelector && row.boardMaterial !== 'iron' && !ENABLED_METAL_BOARD_THICKNESSES.includes(v);
                      return <option key={v} value={v} disabled={disabled}>
                        {v}mm{disabled && (language === 'cn' ? '（暂未开放）' : language === 'en' ? ' (Unavailable)' : '（選択不可）')}
                      </option>;
                    })}
                  </select>
                </div>
                {showMarineSpecSelector && (
                  <div>
                    <label className="block text-xs font-black text-slate-500 mb-1">{marineSpecLabel}</label>
                    <select
                      aria-label={marineSpecLabel}
                      value={marineSpecId}
                      onChange={(e) => updateBoardRows(setter, row.id, { marineSpecId: e.target.value as MarineSpecId })}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white"
                    >
                      {Object.values(MARINE_SPECS).map((spec) => (
                        <option key={spec.id} value={spec.id}>
                          {spec.name[language]}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_width}</label>
                  <DraftNumberInput
                    type="number"
                    min={1}
                    max={maxEdge}
                    required={false}
                    key={`width-${row.boardPurchaseMode}`}
                    disabled={row.boardPurchaseMode === 'full_sheet'}
                    publishInvalid
                    value={row.width === 0 ? '' : Number.isNaN(row.width) ? '' : row.width}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      updateBoardRows(setter, row.id, { width: e.target.validity.badInput ? NaN : (raw === '' ? 0 : Number(raw)) });
                    }}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_height}</label>
                  <DraftNumberInput
                    type="number"
                    min={1}
                    max={maxEdge}
                    required={false}
                    key={`height-${row.boardPurchaseMode}`}
                    disabled={row.boardPurchaseMode === 'full_sheet'}
                    publishInvalid
                    value={row.height === 0 ? '' : Number.isNaN(row.height) ? '' : row.height}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      updateBoardRows(setter, row.id, { height: e.target.validity.badInput ? NaN : (raw === '' ? 0 : Number(raw)) });
                    }}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white"
                  />
                </div>
              </div>

              {!plainMarine && <label>{language === 'cn' ? '材质' : language === 'jp' ? '材質' : 'Material'}{' '}
                <select value={row.boardMaterial || 'aluminum'} onChange={e => {
                  const material = e.target.value as BoardRow['boardMaterial'];
                  updateBoardRows(setter, row.id, {
                    ...clearProductSurface,
                    boardMaterial: material, thickness: material === 'marine' ? 12 : material === 'iron' ? 1 : 2,
                    colorId: material === 'marine' ? 'natural' : '',
                    marineSpecId: material === 'marine' ? 'marine_bbb_uv_film' : undefined,
                  });
                }}>
                  <option value="aluminum">{language === 'cn' ? '铝板' : language === 'jp' ? 'アルミ板' : 'Aluminum plate'}</option>
                  <option value="iron">{language === 'cn' ? '镀锌板' : language === 'jp' ? '亜鉛めっき板' : 'Galvanized steel'}</option>
                  {selectedProduct === 'pegboard' && <option value="marine">{t.qq_marineBoard}</option>}
                </select>
              </label>}
              <div className={`grid gap-2 sm:gap-3 ${showColorSelector ? 'grid-cols-3' : 'grid-cols-2'}`}>
                {showColorSelector && !processCatalog.enabled && (
                  <div>
                    <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_color}</label>
                    <select
                      disabled={row.boardPurchaseMode === 'full_sheet'}
                      value={row.colorId}
                      onChange={(e) => updateBoardRows(setter, row.id, { colorId: e.target.value })}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white"
                    >
                      {colorOptions.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name[language]}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_quantity}</label>
                  <DraftNumberInput
                    type="number"
                    min={0}
                    required={false}
                    publishInvalid
                    value={row.quantity === 0 ? '' : Number.isNaN(row.quantity) ? '' : row.quantity}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      updateBoardRows(setter, row.id, { quantity: e.target.validity.badInput ? NaN : (raw === '' ? 0 : Number(raw)) });
                    }}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    onClick={() => setter((prev) => prev.filter((r) => r.id !== row.id))}
                    className="w-full px-3 py-2.5 rounded-xl border border-red-200 bg-red-50 text-red-600 font-bold text-sm flex items-center justify-center gap-1"
                  >
                    <Trash2 className="w-4 h-4" /> {t.qq_removeRow}
                  </button>
                </div>
              </div>

              {(processCatalog.enabled || row.surfaceProcess) && <ProductSurfaceSelector preferWaterBased={Math.max(Number.isFinite(row.width) ? row.width : 0, Number.isFinite(row.height) ? row.height : 0) > 1500} kind={row.boardMaterial === 'iron' ? 'iron_board' : showMarineSpecSelector ? 'marine_board' : selectedProduct === 'pegboard' ? 'pegboard' : 'aluminum_plate'} language={language} value={row} disabled={row.boardPurchaseMode === 'full_sheet'} onChange={value => updateBoardRows(setter, row.id, value)} />}
              {calc.surfaceError && !!row.colorId && <p role="alert" className="text-sm font-bold text-red-700">{calc.surfaceError}</p>}
              {calc.invalidSize && <div role="alert" className="text-sm font-bold text-red-600">{language === 'cn' ? '尺寸超出板材允许范围，待修正尺寸后计价。' : language === 'jp' ? 'サイズ超過。この項目は合計に含まれません。修正してください。' : 'Size exceeds sheet limits. Correct dimensions to calculate price.'}</div>}
              {calc.invalidQuantity && <div role="alert" className="text-sm font-bold text-red-600">{language === 'cn' ? '数量须为大于 0 的整数，待修正数量后计价。' : language === 'jp' ? '数量は1以上の整数を入力してください。' : 'Quantity must be a positive integer.'}</div>}
              <div className="text-sm text-slate-600 flex flex-wrap items-center gap-x-5 gap-y-1">
                {(calc.invalidSize || calc.invalidQuantity || (Boolean(calc.surfaceError) && Boolean(row.colorId))) ? (
                  <span className="font-black text-red-600">{pendingCorrectionText}</span>
                ) : (
                  <>
                    <span>
                      {t.qq_area}: {calc.areaSqm.toFixed(3)} {t.qq_sqm}
                    </span>
                    <span>
                      {t.qq_unitPrice}: {currency}{calc.unitPrice.toFixed(1)} {t.qq_eachPiece}
                    </span>
                    <span className="font-black text-blue-600">
                      {t.qq_subtotal}: {currency}{calc.subtotal.toFixed(1)}
                    </span>
                  </>
                )}
                {showColorSelector && !processCatalog.enabled && (
                  <span>
                    {t.qq_color}: {boardColor.name[language]}
                  </span>
                )}
              </div>
              <div className="text-xs font-bold text-slate-500">{plainMarine ? marineBoardMaxSizeNote : marinePegboard ? marinePegMaxSizeNote : t.qq_boardMaxSizeNote}</div>
              {calc.minAreaApplied && <div className="text-xs font-bold text-amber-600">⚠ {row.marineSpecId ? t.qq_minAreaWarning : (language === 'cn' ? '同品类、同厚度、同颜色累计最低计费0.2㎡' : 'Matching material/thickness/color: minimum total area 0.2m²')}</div>}
            </div>
          );
        })}

        <button
          onClick={() => setter((prev) => [...prev, {
            ...createBoardRow(defaultThickness, plainMarine ? { marineSpecId: 'marine_bbb_uv_film', colorId: 'natural' } : undefined),
            quantity: 1,
          }])}
          className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm inline-flex items-center gap-2 transition"
        >
          <Plus className="w-4 h-4" /> {t.qq_addRow}
        </button>
      </div>
    );
  };

  const quickProductOptions: Array<{ value: QuickQuoteProduct; label: string }> = [
    { value: 'profile', label: t.qq_aluminumProfile },
    { value: 'aluminum_plate', label: t.qq_aluminumPlate },
    { value: 'pegboard', label: t.qq_pegboard },
    { value: 'marine_board', label: t.qq_marineBoard },
    { value: 'frame', label: t.qq_frame },
    { value: 'accessory', label: t.qq_accessory },
  ];
  const marinePegMaxSizeNote = language === 'cn'
    ? `海洋板洞洞板最大尺寸 2440 × 1220 mm，可横竖放置。已含打孔费 ${MARINE_PEGBOARD_SURCHARGE_PER_SQM} 元/㎡。`
    : language === 'jp' ? `耐水合板は最大 2440 × 1220 mm、縦横入替可能。穴加工費 ${MARINE_PEGBOARD_SURCHARGE_PER_SQM} 元/㎡ 込み。`
      : `Marine pegboard up to 2440 × 1220 mm in either orientation. Includes drilling at ¥${MARINE_PEGBOARD_SURCHARGE_PER_SQM}/m².`;
  const marineBoardMaxSizeNote =
    language === 'cn'
      ? '海洋板最大尺寸：2440 × 1220 mm，可横竖放置（支持5/12/18mm）；整张板为原色 BBB。'
      : language === 'jp'
        ? 'マリンボード最大サイズ: 2440 × 1220 mm、縦横入替可能（5/12/18mm対応）。原板は原色BBB。'
        : 'Marine board max size: 2440 × 1220 mm in either orientation (5/12/18mm). Full sheets are natural BBB.';

  return (
    <div data-numeric-scope className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <div className="bg-white border border-slate-100 rounded-3xl shadow-xl p-4 sm:p-6 md:p-8 space-y-6">
        <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-slate-900">{t.quickQuote}</h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_selectProvince}</label>
            <select
              value={selectedProvince}
              onChange={(e) => setSelectedProvince(e.target.value)}
              className="w-full border border-slate-200 rounded-xl px-3 py-3 bg-slate-50"
            >
              <option value="">{t.selectProvince}</option>
              {provinces.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_selectProduct}</label>
            <select
              value={selectedProduct}
              onChange={(e) => setSelectedProduct(e.target.value as QuickQuoteProduct)}
              className="w-full border border-slate-200 rounded-xl px-3 py-3 bg-slate-50"
            >
              {quickProductOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_shippingTierTitle}</label>
            <select
              value={shippingSelection}
              onChange={(e) => setShippingSelection(e.target.value as ShippingSelection)}
              className="w-full border border-slate-200 rounded-xl px-3 py-3 bg-slate-50"
            >
              <option value="auto">
                {t.qq_autoCheapest}
                {!hasAnyValidationError && shippingSummary.cheapestMethod && cheapestShippingOption && shippingSummary.totalWeightKg > 0
                  ? ` · ${SHIPPING_METHOD_NAMES[shippingSummary.cheapestMethod][language]} · ${currency}${cheapestShippingOption.fee.toFixed(1)}`
                  : ''}
              </option>
              {shippingMethods.map((method) => {
                const option = shippingSummary.options.find((item) => item.method === method);
                return (
                  <option key={method} value={method}>
                    {SHIPPING_METHOD_NAMES[method][language]}
                    {!hasAnyValidationError && option && shippingSummary.totalWeightKg > 0 ? ` · ${currency}${option.fee.toFixed(1)}` : ''}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {selectedProduct === 'profile' && (
          <div className="space-y-4">
            <ProfileSectionGuide language={language} showPalette={!processCatalog.enabled && !hasChosenProfileColor} />
            {profileRows.map((row, index) => {
              const calc = profileRowsCalculated[index];
              const color = { id: row.colorId, name: row.colorNames || PROFILE_COLORS.find(c => c.id === row.colorId)?.name || { cn: row.colorId, en: row.colorId, jp: row.colorId }, maxLength: getSurfaceMaxLength(row, processCatalog) };
              const shouldShowDangerFee = !isVipPlus && row.length > 0 && row.length <= PROFILE_DANGER_FEE_THRESHOLD_MM;
              const colorOnlyColoredSection = !row.surfaceProcess && COLOR_ONLY_COLORED_SECTION_IDS.includes(row.colorId as any);
              const millingSpecs = getAPillarMillingSpecs(row.model);
              const milling = getAPillarMillingSpec(row.model, row.aPillarMilling);
              return (
                <div key={row.id} className="bg-slate-50 border border-slate-200 rounded-2xl p-4 md:p-5 space-y-4">
                  {(processCatalog.enabled || processPreview || row.surfaceProcess) && <ProfileSurfaceSelector preferWaterBased={(Number.isFinite(row.length) ? row.length : 0) > 1500} language={language} value={{ surfaceProcess: row.surfaceProcess, surfaceProcessName: row.surfaceProcessName, surfaceCutEnd: row.surfaceCutEnd, colorNames: row.colorNames, colorHex: row.colorHex, colorImageUrl: row.colorImageUrl, colorId: row.colorId, finish: finishForCutEnd(row.colorId, row.section), anodizedFinish: row.anodizedFinish, length: Number.isFinite(row.length) ? row.length : 0 }} milled={!!milling} onChange={(value, meta) => updateProfileRow(row.id, { manualProcessLocked: Boolean(meta?.manualProcess), surfaceProcess: value.surfaceProcess, surfaceProcessName: value.surfaceProcessName, surfaceCutEnd: value.surfaceCutEnd, colorNames: value.colorNames, colorHex: value.colorHex, colorImageUrl: value.colorImageUrl, colorId: value.colorId, section: cutEndForFinish(value.finish), anodizedFinish: value.anodizedFinish })} />}
                  <div className="grid grid-cols-2 gap-2 sm:gap-3">
                    <div>
                      <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_model}</label>
                      <select
                        value={row.model}
                        onChange={(e) => updateProfileRow(row.id, { model: e.target.value })}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white"
                      >
                        {PROFILE_VARIANTS.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_length}</label>
                      <DraftNumberInput
                        type="number"
                        min={21}
                        max={getSurfaceMaxLength(row, processCatalog)}
                        required={false}
                        publishInvalid
                        value={row.length === 0 ? '' : Number.isNaN(row.length) ? '' : row.length}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          const nextLen = e.target.validity.badInput ? NaN : (raw === '' ? 0 : Number(raw));
                          const patch: Partial<ProfileRow> = { length: nextLen };
                          if (!row.manualProcessLocked && row.surfaceProcess && Number.isFinite(nextLen) && nextLen > getSurfaceMaxLength(row, processCatalog)) {
                            const upgraded = selectProfileSurfaceForLength(
                              row.colorId,
                              nextLen,
                              row.surfaceProcess,
                              {
                                surfaceProcess: row.surfaceProcess,
                                surfaceProcessName: row.surfaceProcessName,
                                surfaceCutEnd: row.surfaceCutEnd,
                                colorNames: row.colorNames,
                                colorHex: row.colorHex,
                                colorImageUrl: row.colorImageUrl,
                                colorId: row.colorId,
                                finish: finishForCutEnd(row.colorId, row.section),
                                anodizedFinish: row.anodizedFinish,
                              },
                              !!milling,
                              processCatalog,
                            );
                            if (upgraded && upgraded.surfaceProcess !== row.surfaceProcess && getSurfaceMaxLength(upgraded, processCatalog) >= nextLen) {
                              patch.surfaceProcess = upgraded.surfaceProcess;
                              patch.surfaceProcessName = upgraded.surfaceProcessName;
                              patch.surfaceCutEnd = upgraded.surfaceCutEnd;
                              patch.section = cutEndForFinish(upgraded.finish);
                              patch.anodizedFinish = upgraded.anodizedFinish;
                            }
                          }
                          updateProfileRow(row.id, patch);
                        }}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white"
                      />
                    </div>
                  </div>

                  {millingSpecs.length > 0 && (
                    <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3 space-y-2">
                      <label htmlFor={`a-pillar-${row.id}`} className="block text-xs font-black text-blue-800">{millingText.title}</label>
                      <select
                        id={`a-pillar-${row.id}`}
                        value={row.aPillarMilling}
                        onChange={(e) => updateProfileRow(row.id, { aPillarMilling: normalizeAPillarMilling(row.model, e.target.value) })}
                        className="w-full border border-blue-200 rounded-xl px-3 py-2.5 bg-white text-sm"
                      >
                        <option value="none">{millingText.none}</option>
                        {millingSpecs.map(spec => (
                          <option key={spec.id} value={spec.id}>
                            {spec.name[language]} · {spec.dimensions[language]} · +{spec.feePerMeter} {millingText.perMeter}
                          </option>
                        ))}
                      </select>
                      <p className="text-xs leading-relaxed text-slate-600">{millingText.formula}</p>
                    </div>
                  )}

                  {!processCatalog.enabled && !row.surfaceProcess && <div className="grid grid-cols-2 gap-2 sm:gap-3">
                    <div>
                      <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_color}</label>
                      <select
                      value={row.colorId}
                        onChange={(e) => {
                          const nextColorId = e.target.value;
                          if (nextColorId !== 'natural') setHasChosenProfileColor(true);
                          const restricted = COLOR_ONLY_COLORED_SECTION_IDS.includes(nextColorId as any);
                          updateProfileRow(row.id, {
                            colorId: nextColorId,
                            section: nextColorId === 'natural' ? 'natural' : restricted ? 'colored' : row.section,
                          });
                        }}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white"
                      >
                        {PROFILE_COLORS.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name[language]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_section}</label>
                      <select
                        value={row.section}
                        onChange={(e) => updateProfileRow(row.id, { section: e.target.value as ProfileSection })}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white"
                      >
                        {row.colorId === 'natural' ? (
                          <option value="natural">{t.qq_sectionNatural}</option>
                        ) : (
                          <>
                            {milling ? (
                              <option value="natural" disabled className="text-slate-400">{t.qq_sectionNatural}</option>
                            ) : !colorOnlyColoredSection && <option value="natural">{t.qq_sectionNatural}</option>}
                            <option value="colored">{t.qq_sectionColored}</option>
                          </>
                        )}
                      </select>
                    </div>
                  </div>

                  }
                  {calc.incomplete && <p className="text-sm text-slate-500">{language === 'cn' ? '填写长度和数量后显示报价。' : language === 'en' ? 'Enter length and quantity to see a quote.' : '長さと数量を入力すると見積を表示します。'}</p>}
                  {calc.validationMessage && <p role="alert" className="text-sm font-bold text-red-700">{calc.validationMessage}</p>}
                  {milling && <div className="text-xs font-bold text-slate-500">{millingText.finish}</div>}
                  {!milling && colorOnlyColoredSection && (
                    <div className="text-xs font-bold text-slate-500">{t.qq_coloredSectionOnly}</div>
                  )}

                  <div className="overflow-x-auto -mx-1 px-1">
                    <div className="grid grid-cols-5 gap-1.5 min-w-[560px]">
                    <div>
                      <label className="block text-[9px] font-black text-slate-500 mb-1 leading-tight">{buildPerPieceLabel(t.qq_tappingCount)}</label>
                      <DraftNumberInput
                        type="number"
                        min={0}
                        required={false}
                        publishInvalid
                        value={row.tappingCount === 0 ? '' : Number.isNaN(row.tappingCount) ? '' : row.tappingCount}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          updateProfileRow(row.id, { tappingCount: e.target.validity.badInput ? NaN : (raw === '' ? 0 : Number(raw)) });
                        }}
                        className="w-full border border-slate-200 rounded-lg px-1.5 py-1.5 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] font-black text-slate-500 mb-1 leading-tight">{buildPerPieceLabel(t.qq_throughHoleCount)}</label>
                      <DraftNumberInput
                        type="number"
                        min={0}
                        required={false}
                        publishInvalid
                        value={row.throughHoleCount === 0 ? '' : Number.isNaN(row.throughHoleCount) ? '' : row.throughHoleCount}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          updateProfileRow(row.id, { throughHoleCount: e.target.validity.badInput ? NaN : (raw === '' ? 0 : Number(raw)) });
                        }}
                        className="w-full border border-slate-200 rounded-lg px-1.5 py-1.5 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] font-black text-slate-500 mb-1 leading-tight">{buildPerPieceLabel(t.qq_countersunkCount)}</label>
                      <DraftNumberInput
                        type="number"
                        min={0}
                        required={false}
                        publishInvalid
                        value={row.countersunkHoleCount === 0 ? '' : Number.isNaN(row.countersunkHoleCount) ? '' : row.countersunkHoleCount}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          updateProfileRow(row.id, { countersunkHoleCount: e.target.validity.badInput ? NaN : (raw === '' ? 0 : Number(raw)) });
                        }}
                        className="w-full border border-slate-200 rounded-lg px-1.5 py-1.5 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] font-black text-slate-500 mb-1 leading-tight">{buildPerPieceLabel(t.qq_threadedHoleCount)}</label>
                      <DraftNumberInput
                        type="number"
                        min={0}
                        required={false}
                        publishInvalid
                        value={row.threadedHoleCount === 0 ? '' : Number.isNaN(row.threadedHoleCount) ? '' : row.threadedHoleCount}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          updateProfileRow(row.id, { threadedHoleCount: e.target.validity.badInput ? NaN : (raw === '' ? 0 : Number(raw)) });
                        }}
                        className="w-full border border-slate-200 rounded-lg px-1.5 py-1.5 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] font-black text-slate-500 mb-1 leading-tight">{buildPerPieceLabel(t.qq_miter45CutCount)}</label>
                      <DraftNumberInput
                        type="number"
                        min={0}
                        required={false}
                        publishInvalid
                        value={row.miter45CutCount === 0 ? '' : Number.isNaN(row.miter45CutCount) ? '' : row.miter45CutCount}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          updateProfileRow(row.id, { miter45CutCount: e.target.validity.badInput ? NaN : (raw === '' ? 0 : Number(raw)) });
                        }}
                        className="w-full border border-slate-200 rounded-lg px-1.5 py-1.5 text-xs bg-white"
                      />
                    </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_quantity}</label>
                      <DraftNumberInput
                        type="number"
                        min={1}
                        required={false}
                        publishInvalid
                        value={row.quantity === 0 ? '' : Number.isNaN(row.quantity) ? '' : row.quantity}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          updateProfileRow(row.id, { quantity: e.target.validity.badInput ? NaN : (raw === '' ? 0 : Number(raw)) });
                        }}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        onClick={() => setProfileRows((prev) => prev.filter((r) => r.id !== row.id))}
                        className="w-full px-3 py-2.5 rounded-xl border border-red-200 bg-red-50 text-red-600 font-bold text-sm inline-flex items-center justify-center gap-1"
                      >
                        <Trash2 className="w-4 h-4" /> {t.qq_removeRow}
                      </button>
                    </div>
                  </div>

                  <div className="text-sm text-slate-600 flex flex-wrap items-center gap-x-5 gap-y-1">
                    {calc.validationMessage ? (
                      <span className="font-black text-red-600">{pendingCorrectionText}</span>
                    ) : (
                      <>
                        <span>
                          {t.qq_unitPrice}: {currency}{calc.unitPrice.toFixed(1)} {t.qq_eachPiece}
                        </span>
                        <span className="font-black text-blue-600">
                          {t.qq_subtotal}: {currency}{calc.subtotal.toFixed(1)}
                        </span>
                      </>
                    )}
                    <span>
                      {t.qq_color}: {color.name[language]}
                    </span>
                  </div>

                  <div className="text-xs font-bold text-slate-500">{t.qq_profileMaxLengthNote}</div>

                  {milling && !calc.pricingUnavailable && (
                    <div className="text-xs font-bold text-blue-700">
                      {millingText.fee}: {milling.feePerMeter} {millingText.perMeter} × {row.length / 1000} {t.qq_meter} × {row.quantity} = {currency}{calc.aPillarMillingFee.toFixed(1)}
                    </div>
                  )}

                  {shouldShowDangerFee && !calc.pricingUnavailable && (
                    <div className="text-xs font-bold text-amber-700">⚠ {t.dangerFeeSurcharge}</div>
                  )}
                </div>
              );
            })}

            <button
              onClick={() =>
                setProfileRows((prev) => {
                  const first = prev[0] || createProfileRow();
                  return [
                    ...prev,
                    {
                      ...createProfileRow(),
                      model: first.model,
                      colorId: first.colorId,
                      section: first.section,
                      surfaceProcess: first.surfaceProcess,
                      surfaceProcessName: first.surfaceProcessName, surfaceCutEnd: first.surfaceCutEnd,
                      colorNames: first.colorNames, colorHex: first.colorHex, colorImageUrl: first.colorImageUrl,
                      aPillarMilling: first.aPillarMilling,
                      quantity: 1,
                    },
                  ];
                })
              }
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm inline-flex items-center gap-2 transition"
            >
              <Plus className="w-4 h-4" /> {t.qq_addRow}
            </button>

            <div className="bg-blue-50 border border-blue-100 rounded-2xl p-4 text-sm space-y-1">
              <div className="font-bold text-blue-700">{t.qq_profileShippingNote}</div>
              {hasAnyValidationError ? (
                <div role="alert" className="font-bold text-red-600">
                  {language === 'cn' ? '⚠ 存在超限或无效输入项，待修正尺寸或数量后重新计算运费与总价。' : language === 'jp' ? '⚠ 範囲外の入力項目があります。修正後に送料と合計を再計算します。' : '⚠ Invalid inputs detected. Correct dimensions or quantity to recalculate shipping and total.'}
                </div>
              ) : (
                <>
                  <div className="text-slate-700">
                    {t.qq_selectedCourier}:{' '}
                    <span className="font-black">
                      {shippingSummary.method ? SHIPPING_METHOD_NAMES[shippingSummary.method][language] : '-'}
                    </span>
                  </div>
                  {shippingSummary.totalWeightKg > 0 && (
                    <div className="text-slate-700">
                      {t.qq_estimatedWeight}: <span className="font-black">{shippingSummary.totalWeightKg.toFixed(1)}kg</span>
                      {shippingSummary.method && <> · {t.qq_shippingFee}: <span className="font-black">{currency}{shippingSummary.fee.toFixed(1)}</span></>}
                    </div>
                  )}
                </>
              )}
              {!selectedProvince && <div className="text-amber-700 font-bold">{t.qq_selectProvince}</div>}
            </div>
          </div>
        )}

        {selectedProduct === 'aluminum_plate' && renderBoardEditor(aluPlateRows, aluPlateCalculated, setAluPlateRows, [1, 2, 3, 4, 5], 2, true)}
        {selectedProduct === 'pegboard' && renderBoardEditor(pegboardRows, pegboardCalculated, setPegboardRows, [1, 2, 3, 4, 5], 2, true)}
        {selectedProduct === 'marine_board' && renderBoardEditor(
          marineBoardRows,
          marineBoardCalculated,
          setMarineBoardRows,
          MARINE_BOARD_THICKNESSES,
          18,
          true,
          true
        )}

        {(selectedProduct === 'marine_board' || (selectedProduct === 'pegboard' && pegboardRows.some(row => row.boardMaterial === 'marine'))) && (
          <div className="bg-blue-50 border border-blue-100 rounded-2xl p-4 text-sm space-y-1">
            <div className="font-bold text-blue-700">{t.qq_profileShippingNote}</div>
            {hasAnyValidationError ? (
              <div role="alert" className="font-bold text-red-600">
                {language === 'cn' ? '⚠ 存在超限或无效输入项，待修正尺寸或数量后重新计算运费与总价。' : language === 'jp' ? '⚠ 範囲外の入力項目があります。修正後に送料と合計を再計算します。' : '⚠ Invalid inputs detected. Correct dimensions or quantity to recalculate shipping and total.'}
              </div>
            ) : (
              <>
                <div className="text-slate-700">
                  {t.qq_selectedCourier}:{' '}
                  <span className="font-black">
                    {shippingSummary.method ? SHIPPING_METHOD_NAMES[shippingSummary.method][language] : '-'}
                  </span>
                </div>
                {shippingSummary.totalWeightKg > 0 && (
                  <div className="text-slate-700">
                    {t.qq_estimatedWeight}: <span className="font-black">{shippingSummary.totalWeightKg.toFixed(1)}kg</span>
                    {shippingSummary.method && <> · {t.qq_shippingFee}: <span className="font-black">{currency}{shippingSummary.fee.toFixed(1)}</span></>}
                  </div>
                )}
              </>
            )}
            {!selectedProvince && <div className="text-amber-700 font-bold">{t.qq_selectProvince}</div>}
          </div>
        )}

        {selectedProduct === 'frame' && (
          <div className="space-y-4">
            <p className="text-sm text-red-600">{language === 'cn' ? '相框宽、高均须至少15cm；不足15cm无法制作，不计入报价。' : language === 'jp' ? '幅と高さは15cm以上必要です。未満は見積対象外です。' : 'Both dimensions must be at least 15cm. Smaller frames cannot be made and are excluded from the quote.'}</p>
            {frameRows.map((row, index) => {
              const calc = frameCalculated[index];
              return (
                <div key={row.id} className="bg-slate-50 border border-slate-200 rounded-2xl p-4 md:p-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_frameType}</label>
                      <select
                        value={row.frameType}
                        onChange={(e) => updateFrameRow(row.id, { ...clearProductSurface, finish: undefined, colorId: e.target.value === 'aluminum' ? 'natural' : e.target.value === 'wood' ? 'wood_natural' : '', frameType: e.target.value as FrameType })}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white"
                      >
                        <option value="wood">{t.qq_woodFrame}</option>
                        <option value="aluminum">{t.qq_aluFrame}</option>
                        <option value="alu_wood">{t.qq_aluWoodFrame}</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_innerWidth}</label>
                      <DraftNumberInput
                        type="number"
                        min={15}
                        required={false}
                        publishInvalid
                        value={row.innerWidth === 0 ? '' : Number.isNaN(row.innerWidth) ? '' : row.innerWidth}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          updateFrameRow(row.id, { innerWidth: e.target.validity.badInput ? NaN : (raw === '' ? 0 : Number(raw)) });
                        }}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_innerHeight}</label>
                      <DraftNumberInput
                        type="number"
                        min={15}
                        required={false}
                        publishInvalid
                        value={row.innerHeight === 0 ? '' : Number.isNaN(row.innerHeight) ? '' : row.innerHeight}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          updateFrameRow(row.id, { innerHeight: e.target.validity.badInput ? NaN : (raw === '' ? 0 : Number(raw)) });
                        }}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_quantity}</label>
                      <DraftNumberInput
                        type="number"
                        min={1}
                        required={false}
                        publishInvalid
                        value={row.quantity === 0 ? '' : Number.isNaN(row.quantity) ? '' : row.quantity}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          updateFrameRow(row.id, { quantity: e.target.validity.badInput ? NaN : (raw === '' ? 0 : Number(raw)) });
                        }}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        onClick={() => setFrameRows((prev) => prev.filter((r) => r.id !== row.id))}
                        className="w-full px-3 py-2.5 rounded-xl border border-red-200 bg-red-50 text-red-600 font-bold text-sm inline-flex items-center justify-center gap-1"
                      >
                        <Trash2 className="w-4 h-4" /> {t.qq_removeRow}
                      </button>
                    </div>
                  </div>

                  {(processCatalog.enabled || row.surfaceProcess || row.frameType === 'alu_wood') && <ProductSurfaceSelector preferWaterBased={Math.max(Number.isFinite(row.innerWidth) ? row.innerWidth * 10 : 0, Number.isFinite(row.innerHeight) ? row.innerHeight * 10 : 0) > 1500} kind={frameSurfaceKind(row.frameType)} language={language} value={row} onChange={value => updateFrameRow(row.id, value)} />}
                  {calc.surfaceError && !!row.colorId && <p role="alert" className="text-sm font-bold text-red-700">{calc.surfaceError}</p>}
                  {calc.invalidSize && <div role="alert" className="text-sm font-bold text-red-600">{language === 'cn' ? '相框宽、高均须至少 15cm，待修正尺寸后计价。' : language === 'jp' ? '幅と高さは15cm以上必要です。修正後に見積計算します。' : 'Frame dimensions must be at least 15cm. Correct dimensions to calculate price.'}</div>}
                  {calc.invalidQuantity && <div role="alert" className="text-sm font-bold text-red-600">{language === 'cn' ? '数量须为大于 0 的整数，待修正数量后计价。' : language === 'jp' ? '数量は1以上の整数を入力してください。' : 'Quantity must be a positive integer.'}</div>}
                  <div className="text-sm text-slate-600 flex flex-wrap items-center gap-x-5 gap-y-1">
                    <span>{t.qq_priceFormula}</span>
                    {(calc.invalidSize || calc.invalidQuantity || (Boolean(calc.surfaceError) && Boolean(row.colorId))) ? (
                      <span className="font-black text-red-600">{pendingCorrectionText}</span>
                    ) : (
                      <>
                        <span>
                          {t.qq_unitPrice}: {currency}{calc.unitPrice.toFixed(1)} {t.qq_perUnit}
                        </span>
                        <span className="font-black text-blue-600">
                          {t.qq_subtotal}: {currency}{calc.subtotal.toFixed(1)}
                        </span>
                      </>
                    )}
                    <span className="text-green-700 font-bold">{t.qq_freeShipping}</span>
                  </div>
                </div>
              );
            })}

            <button
              onClick={() => setFrameRows((prev) => [...prev, { ...createFrameRow(), quantity: 1 }])}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm inline-flex items-center gap-2 transition"
            >
              <Plus className="w-4 h-4" /> {t.qq_addRow}
            </button>
          </div>
        )}

        {selectedProduct === 'accessory' && (
          <div className="space-y-4">
            <div className="bg-blue-50 border border-blue-100 rounded-2xl p-4 text-sm">
              <div className="font-bold text-blue-700">{t.qq_accessory}</div>
              <div className="text-slate-700">{t.qq_accessoryHint}</div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_color}</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {setAccessoryColorMode('natural'); setAccessorySurface({colorId: accessoryColorId});}}
                    className={`px-3 py-2.5 rounded-xl border text-sm font-black ${
                      accessoryColorMode === 'natural' ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {t.qq_accessoryNatural}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccessoryColorMode('colored')}
                    className={`px-3 py-2.5 rounded-xl border text-sm font-black ${
                      accessoryColorMode === 'colored' ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {t.qq_accessoryColored}
                  </button>
                </div>
              </div>

              {accessoryColorMode === 'colored' && (processCatalog.enabled ? <ProductSurfaceSelector preferWaterBased kind={accessoryKind} language={language} value={accessorySurface} allowUnpainted={false} onChange={setAccessorySurface} /> : (
                <div>
                  <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_accessoryColor}</label>
                  <select
                    value={accessoryColorId}
                    onChange={(e) => setAccessoryColorId(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white"
                  >
                    {PROFILE_COLORS.filter((c) => c.id !== 'natural').map((c) => (
                      <option key={c.id} value={c.id}>{c.name[language]}</option>
                    ))}
                  </select>
                </div>
              ))}

              <div className={accessoryColorMode === 'colored' ? '' : 'md:col-span-2'}>
                <label className="block text-xs font-black text-slate-500 mb-1">{t.qq_accessorySearch}</label>
                <input
                  type="search"
                  value={accessorySearch}
                  onChange={(e) => setAccessorySearch(e.target.value)}
                  placeholder={t.qq_accessorySearch}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white"
                />
              </div>
            </div>

            {accessorySurfaceError && <p role="alert" className="text-sm text-red-700">{accessorySurfaceError}</p>}
            <div className="flex flex-wrap gap-2">
              {([
                { id: 'accessories', label: language === 'cn' ? '🧩 选配件（自动配齐螺丝螺母）' : language === 'jp' ? '🧩 部品（ねじ自動セット）' : '🧩 Brackets & Hardware (Auto-Kit)' },
                { id: 'fasteners', label: language === 'cn' ? '🔩 单独选螺丝 / 螺母' : language === 'jp' ? '🔩 ねじ・ナット単品' : '🔩 Loose Screws & T-Nuts' },
                { id: 'all', label: language === 'cn' ? '📋 全部清单' : language === 'jp' ? '📋 すべて' : '📋 All Items' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => { setAccessoryTab(tab.id); if (accessorySearch) setAccessorySearch(''); }}
                  className={`rounded-xl border px-3 py-2 text-xs font-black transition ${
                    !accessorySearch.trim() && accessoryTab === tab.id
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-brand-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <p className="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">{t.qq_accessoryNote}</p>

            <div className="max-h-[560px] overflow-auto border border-slate-200 rounded-2xl">
              <table className="w-full text-sm border-collapse">
                <thead className="sticky top-0 bg-slate-50 z-10">
                  <tr className="text-left">
                    <th className="p-2 border border-slate-200">{t.qq_model}</th>
                    <th className="p-2 border border-slate-200">{t.qq_accessory}</th>
                    <th className="p-2 border border-slate-200">{t.qq_accessoryFitModel}</th>
                    <th className="p-2 border border-slate-200">{t.qq_unitPrice}</th>
                    <th className="p-2 border border-slate-200">{t.qq_accessoryBulk}</th>
                    <th className="p-2 border border-slate-200">{t.qq_quantity}</th>
                    <th className="p-2 border border-slate-200">{t.qq_subtotal}</th>
                  </tr>
                </thead>
                <tbody>
                  {accessoryRowsFiltered.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-slate-500 font-bold">{t.qq_accessoryEmpty}</td>
                    </tr>
                  )}
                  {accessoryRowsFiltered.map((row, index) => {
                    const qty = Math.max(0, Number(accessoryQtyMap[row.key] ?? 0));
                    const lockedNatural = Boolean(row.naturalOnly || row.unpaintedOnly);
                    // Quick quote has no shaft length input, so length-priced
                    // parts are quoted per metre.
                    const unitPrice = resolveAccessoryUnitPrice(row, accessoryColorMode, qty, 1000, membershipLevel);
                    const isBulk = !row.naturalOnly && qty > 0 && isAccessoryBulkEligible(qty, membershipLevel);
                    const rowKits = accessoryKitEnabled[row.key] === false
                      ? []
                      : buildAccessoryKitLines(
                          row.defId,
                          row.series,
                          qty,
                          lockedNatural ? 'natural' : accessoryColorMode,
                          language,
                          `${row.defId}::${row.series}`,
                          membershipLevel,
                          {
                            colorId: accessoryColorMode === 'colored' ? accessoryColorId : 'natural',
                            ...accessoryKitCustom[row.key],
                          },
                        );
                    const subtotal = roundKitMoney(roundKitMoney(unitPrice * qty) + kitLinesTotal(rowKits));
                    const previous = accessoryRowsFiltered[index - 1];
                    const startsGroup = !previous || previous.defId !== row.defId;
                    const catalogUnit = lockedNatural || accessoryColorMode === 'natural' ? row.price.natural : row.price.colored;
                    const catalogBulk = lockedNatural || accessoryColorMode === 'natural' ? row.price.naturalBulk : row.price.coloredBulk;
                    const imageSrc = ACCESSORY_CODE_IMAGE_MAP[row.imageKey || row.defId] || ACCESSORY_CODE_IMAGE_MAP[String(row.code)] || '';
                    const pairing = !isPrimaryAccessoryRow(row) ? getFastenerPairingMeta(row.defId, language) : null;
                    return (
                      <tr
                        key={row.key}
                        className={`${startsGroup && index > 0 ? 'border-t-2 border-slate-200' : ''} odd:bg-white even:bg-slate-50/60`}
                      >
                        <td className="p-2 border border-slate-100 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="w-10 h-8 shrink-0 rounded border border-slate-200 bg-white overflow-hidden relative">
                              {imageSrc ? (
                                <img src={imageSrc} alt={row.name[language]} className="w-full h-full object-contain" loading="lazy" />
                              ) : null}
                            </span>
                            <span className="font-black text-xs">{row.codeLabel?.[language] || `${row.code}号`}</span>
                          </div>
                        </td>
                        <td className="p-2 border border-slate-100">
                          <div className={`font-semibold ${startsGroup ? 'text-slate-900' : 'text-slate-600'}`}>
                            {row.name[language]}
                            {row.unpaintedOnly && (
                              <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-black text-slate-700">
                                {language === 'cn' ? '锁定304本色' : '304 Natural'}
                              </span>
                            )}
                          </div>
                          {row.lengthPriced && (
                            <div className="text-[11px] text-slate-500">
                              {language === 'cn' ? '按米计价' : language === 'jp' ? 'メートル単価' : 'priced per metre'}
                            </div>
                          )}
                          {pairing && (
                            <div className="mt-1 text-[11px] font-bold text-blue-700">
                              🔗 {pairing.pairedLabel} · <span className="font-normal text-slate-500">{pairing.mountingNote}</span>
                            </div>
                          )}
                          <AccessoryKitOption
                            defId={row.defId}
                            series={row.series}
                            language={language}
                            quantity={qty}
                            parentColorMode={lockedNatural ? 'natural' : accessoryColorMode}
                            parentColorId={accessoryColorMode === 'colored' ? accessoryColorId : 'natural'}
                            parentColorLabel={accessorySurface.colorNames?.[language] || accessoryColorId}
                            enabled={accessoryKitEnabled[row.key] !== false}
                            onChange={(enabled) => setAccessoryKitEnabled((prev) => ({ ...prev, [row.key]: enabled }))}
                            customization={accessoryKitCustom[row.key]}
                            onChangeCustomization={(next) => setAccessoryKitCustom((prev) => ({ ...prev, [row.key]: next }))}
                            allowBoardCoverToggle={row.defId === '3'}
                          />
                        </td>
                        <td className="p-2 border border-slate-100">
                          <span className={`inline-flex rounded-lg px-2 py-1 text-xs font-black ${startsGroup ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                            {getAccessoryRowSeriesLabel(row, language)}
                          </span>
                        </td>
                        <td className="p-2 border border-slate-100 whitespace-nowrap">{currency}{catalogUnit.toFixed(2)}</td>
                        <td className="p-2 border border-slate-100 whitespace-nowrap">{currency}{catalogBulk.toFixed(2)}</td>
                        <td className="p-2 border border-slate-100">
                          <DraftNumberInput
                            type="number"
                            min={0}
                            required={false}
                            publishInvalid
                            value={qty === 0 && !invalidAccessoryKeys[row.key] ? '' : qty}
                            aria-label={`${row.name[language]} ${getAccessoryRowSeriesLabel(row, language)}`}
                            onChange={(e) => {
                              const raw = e.target.value.trim();
                              const num = Number(raw);
                              const bad = e.target.validity.badInput || (raw !== '' && (!Number.isFinite(num) || !Number.isInteger(num) || num < 0));
                              setInvalidAccessoryKeys((prev) => {
                                if (!bad && !prev[row.key]) return prev;
                                const next = { ...prev };
                                if (bad) next[row.key] = true; else delete next[row.key];
                                return next;
                              });
                              setAccessoryQtyMap((prev) => setAccessoryQuantity(prev, row.key, bad || raw === '' ? 0 : num));
                            }}
                            className={`w-20 border rounded-lg px-2 py-1 ${invalidAccessoryKeys[row.key] ? 'border-red-400 bg-red-50' : qty > 0 ? 'border-blue-400 bg-blue-50' : 'border-slate-200'}`}
                          />
                        </td>
                        <td className="p-2 border border-slate-100 font-black text-slate-800 whitespace-nowrap">
                          {invalidAccessoryKeys[row.key] ? (
                            <span className="text-xs text-red-600">{language === 'cn' ? '待修正数量' : 'Invalid'}</span>
                          ) : (
                            <>
                              {currency}{subtotal.toFixed(2)}
                              {isBulk ? <span className="text-[10px] text-emerald-600"> (Bulk)</span> : null}
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {Object.values(invalidAccessoryKeys).some(Boolean) && (
              <p role="alert" className="text-sm font-bold text-red-600">
                {language === 'cn' ? '配件数量须为不小于 0 的整数，待修正数量后计价。' : language === 'jp' ? '部品数量は0以上の整数を入力してください。' : 'Accessory quantity must be a non-negative integer.'}
              </p>
            )}
            <div className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-slate-700" data-testid="quick-quote-accessory-shipping">
              <p>{t.qq_accessoryWeightNote}</p>
              {hasAnyValidationError ? (
                <p role="alert" className="mt-1 font-bold text-red-600">{pendingCorrectionText}</p>
              ) : (
                <p className="mt-1">
                  {t.qq_estimatedWeight}: <strong>{shippingSummary.totalWeightKg.toFixed(1)}kg</strong>
                  {' · '}{t.qq_shippingFee}: <strong>{shippingSummary.method ? `${currency}${shippingSummary.fee.toFixed(1)}` : '—'}</strong>
                  {shippingSummary.method && ` · ${SHIPPING_METHOD_NAMES[shippingSummary.method][language]}`}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="text-sm font-bold text-slate-700">
                {t.qq_quantity}: <span className="text-slate-900">{accessorySummary.totalQuantity}</span>
              </div>
              <div className="text-lg font-black text-slate-900">
                {Object.values(invalidAccessoryKeys).some(Boolean) || accessorySurfaceError ? (
                  <span className="text-red-600">{pendingCorrectionText}</span>
                ) : (
                  <>{t.qq_itemTotal}: {currency}{accessorySummary.total.toFixed(2)}</>
                )}
              </div>
            </div>
          </div>
        )}

        <NumericActionButton
          onClick={() => setShowSummary(true)}
          className="w-full md:w-auto px-6 py-3 rounded-xl bg-blue-600 text-white font-black text-sm"
        >
          {t.qq_calculateQuote}
        </NumericActionButton>
      </div>

      {showSummary && !selectedProvince && (
        <div className="mt-6 bg-amber-50 border border-amber-200 rounded-3xl shadow-sm p-4 sm:p-6 md:p-8">
          <div className="text-amber-800 font-black text-base sm:text-lg">⚠ {t.qq_selectProvince}</div>
        </div>
      )}

      {showSummary && selectedProvince && (
        <div className="mt-6 bg-white border border-slate-100 rounded-3xl shadow-xl p-4 sm:p-6 md:p-8">
          <h3 className="text-xl sm:text-2xl font-black text-slate-900 mb-4">{t.qq_categorySummary}</h3>
          {hasAnyValidationError ? (
            <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700">
              {language === 'cn'
                ? '⚠ 待修正尺寸或数量后计价：当前存在超限或无效的输入项，已暂停显示总价与运费，请先按上方红字提示修正。'
                : language === 'jp'
                  ? '⚠ 範囲外または無効な入力項目があるため、合計金額と送料の表示を一時停止しています。上部の赤字案内をご確認の上、修正してください。'
                  : '⚠ Pending correction: one or more rows contain out-of-range or invalid values. Fix the highlighted fields above to view the quote total and shipping.'}
            </div>
          ) : categorySummary.categories.length === 0 ? (
            <div className="text-slate-500">{t.qq_noItems}</div>
          ) : (
            <div className="space-y-3">
              {categorySummary.categories.map((cat) => (
                <div key={cat.key} className="border border-slate-100 rounded-2xl p-4 bg-slate-50">
                  <div className="flex items-center justify-between gap-3">
                    <div className="font-black text-slate-800">{cat.name}</div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => clearCategory(cat.key as QuickQuoteProduct)}
                        className="px-2 py-1 rounded-lg border border-red-200 bg-red-50 text-red-600 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" /> {t.qq_removeRow}
                      </button>
                      <div className="font-black text-blue-600">
                        {currency}{cat.total.toFixed(cat.key === 'accessory' ? 2 : 1)}
                      </div>
                    </div>
                  </div>
                  <div className="mt-1 text-sm text-slate-600">
                    {t.qq_itemTotal}: {currency}{cat.itemTotal.toFixed(cat.key === 'accessory' ? 2 : 1)}
                  </div>
                </div>
              ))}

              {categorySummary.shipping.method && (
                <div className="border border-blue-100 rounded-2xl p-4 bg-blue-50 text-sm text-slate-700 flex flex-wrap gap-x-5 gap-y-1">
                  <span>{t.qq_selectedCourier}: <strong>{SHIPPING_METHOD_NAMES[categorySummary.shipping.method][language]}</strong></span>
                  <span>{t.qq_estimatedWeight}: <strong>{categorySummary.shipping.totalWeightKg.toFixed(1)}kg</strong></span>
                  <span>{t.qq_shippingFee}: <strong>{currency}{categorySummary.shipping.fee.toFixed(1)}</strong></span>
                </div>
              )}

              <div className="mt-4 border-t border-slate-200 pt-4 flex items-center justify-between">
                <div className="text-lg sm:text-xl font-black text-slate-800">{t.qq_grandTotal}</div>
                <div className="text-2xl sm:text-3xl font-black text-blue-600">
                  {currency}{categorySummary.grandTotal.toFixed(2)}
                </div>
              </div>

              <div className="mt-4 border-t border-slate-200 pt-4 space-y-2">
                <div className="text-base font-black text-slate-800">{t.qq_compactSummary}</div>
                {selectedProvince && (
                  <div className="text-sm font-semibold text-slate-700">
                    {t.qq_shippingProvince}: <span className="text-slate-900">{selectedProvince}</span>
                  </div>
                )}

                {compactSummary.profileMeters.length > 0 && <QuickQuoteProfileDetails language={language} meters={compactSummary.profileMeters} process={compactSummary.profileProcessTotals} details={compactSummary.profileDetails} />}

                {compactSummary.aluminumPlateArea.length > 0 && (
                  <div className="text-sm text-slate-700">
                    <div className="font-bold text-slate-800">{t.qq_aluminumPlate} - {t.qq_boardAreaByThickness}</div>
                    <ul className="list-disc pl-5 mt-1 space-y-1 font-semibold text-slate-700">
                      {compactSummary.aluminumPlateArea.map((x) => (
                        <li key={`alu-${x.thickness}`}>{x.thickness}mm: {x.area.toFixed(1)} {t.qq_sqm}</li>
                      ))}
                    </ul>
                    {compactSummary.aluminumPlateDetails.length > 0 && (
                      <ul className="list-disc pl-5 mt-2 space-y-1 text-xs text-slate-500">
                        {compactSummary.aluminumPlateDetails.map((x) => (
                          <li key={`alu-detail-${x.id}`}>{x.text}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {compactSummary.pegboardArea.length > 0 && (
                  <div className="text-sm text-slate-700">
                    <div className="font-bold text-slate-800">{t.qq_pegboard} - {t.qq_boardAreaByThickness}</div>
                    <ul className="list-disc pl-5 mt-1 space-y-1 font-semibold text-slate-700">
                      {compactSummary.pegboardArea.map((x) => (
                        <li key={`peg-${x.thickness}`}>{x.thickness}mm: {x.area.toFixed(1)} {t.qq_sqm}</li>
                      ))}
                    </ul>
                    {compactSummary.pegboardDetails.length > 0 && (
                      <ul className="list-disc pl-5 mt-2 space-y-1 text-xs text-slate-500">
                        {compactSummary.pegboardDetails.map((x) => (
                          <li key={`peg-detail-${x.id}`}>{x.text}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {compactSummary.marineBoardArea.length > 0 && (
                  <div className="text-sm text-slate-700">
                    <div className="font-bold text-slate-800">{t.qq_marineBoard} - {t.qq_boardAreaByThickness}</div>
                    <ul className="list-disc pl-5 mt-1 space-y-1 font-semibold text-slate-700">
                      {compactSummary.marineBoardArea.map((x) => (
                        <li key={`marine-${x.thickness}`}>{x.thickness}mm: {x.area.toFixed(1)} {t.qq_sqm}</li>
                      ))}
                    </ul>
                    {compactSummary.marineBoardDetails.length > 0 && (
                      <ul className="list-disc pl-5 mt-2 space-y-1 text-xs text-slate-500">
                        {compactSummary.marineBoardDetails.map((x) => (
                          <li key={`marine-detail-${x.id}`}>{x.text}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {compactSummary.frameMeters.length > 0 && (
                  <div className="text-sm text-slate-700">
                    <div className="font-bold text-slate-800">{t.qq_frameLengthByType}</div>
                    <ul className="list-disc pl-5 mt-1 space-y-1 font-semibold text-slate-700">
                      {compactSummary.frameMeters.map((x) => (
                        <li key={x.label}>{x.label}: {x.meters.toFixed(1)} {t.qq_meter}</li>
                      ))}
                    </ul>
                    {compactSummary.frameDetails.length > 0 && (
                      <ul className="list-disc pl-5 mt-2 space-y-1 text-xs text-slate-500">
                        {compactSummary.frameDetails.map((x) => (
                          <li key={`frame-detail-${x.id}`}>{x.text}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {compactSummary.accessoryDetails.length > 0 && (
                  <div className="text-sm text-slate-700">
                    <div className="font-bold text-slate-800">
                      {t.qq_accessory} · {compactSummary.accessoryColorMode === 'natural' ? t.qq_accessoryNatural : t.qq_accessoryColored}
                    </div>
                    <ul className="list-disc pl-5 mt-1 space-y-1 text-xs text-slate-500">
                      {compactSummary.accessoryDetails.map((x) => (
                        <li key={`accessory-detail-${x.id}`}>{x.text}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default QuickQuote;
