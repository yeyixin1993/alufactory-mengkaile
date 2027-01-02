import { calculateInvoice, invoiceLabel, normalizeInvoiceType } from '../utils/invoice';
import type { InvoiceType, InvoiceInfo } from '../types';
import { frameTypeName } from '../utils/framePricing';
import { cartPegboardSpec, ironBoardShippingWeightKg, isIronBoardItem, isMarineBoardItem, isPegboardDoor, isPegboardPart, marineBoardShippingWeightKg, pegboardMaterialLabel, pegMountLabel } from '../utils/cartBoards';
import CartBoardDiagram, { pegboardHoleLabel } from './CartBoardDiagram';
import FrameSimulationDetails from './FrameSimulationDetails';
import { isEndCapScrewLine, withIncludedAccessoryPacking, type KitLine } from '../utils/accessoryKit';
import { getAccessoryCartDisplayTitle, getAccessoryMainLines } from '../utils/accessoryCart';

import React from 'react';
import { CartItem, User, ProductType, ProfileConfig, Language, ProfileSide, Address } from '../types';
import { TRANSLATIONS, PROFILE_COLORS, getMarineBoardOrderColorName, getColorSwatchPhotoSrc, billableShippingKg, SHIPPING_RATES, SHIPPING_RATES_EXPRESS, SHIPPING_RATES_SF, SHIPPING_RATES_AN, PROFILE_WEIGHTS, SHIPPING_METHOD_NAMES } from '../constants';
import type { ShippingMethod } from '../constants';
import ProfileVisualizer from './ProfileVisualizer';
import { describeHolePassage, getHolePhysicalGrooveIndex } from '../utils/profileMachining';
import { describeCustomHole, hasHoleDimensions } from '../utils/customHole';
import { getProfileModelLabel } from '../utils/profileModelLabel';
import { calculateScrewPlan } from '../utils/screwCalculator';
import { findManualScrew, manualScrewLabel } from '../utils/designerManualScrews';
import {
  consolidateFactoryPanelRemarks,
  getProfileManufacturingGroupKey,
  groupFactoryDisplayCartItems,
  isDiyScrewAccessory,
  diyScrewFulfillmentRows,
  diyScrewPackingSummary,
} from '../utils/cartAccessories';
import { getAccessoryShippingWeightKg } from '../utils/membership';
import { expandFinishedFurnitureCartItems } from '../utils/finishedFurnitureCart';
import { factoryDesigns, projectFactoryDesign, type FactoryDesign } from '../utils/factoryDesign';
// The factory sheet prints the same numbered accessory picture the customer saw,
// so it reads the catalog's own map rather than keeping a second copy. The copy
// it used to hold had already drifted: it asked for `/images/accessory/3.jpg`
// while the catalog still fell back to the whole 1–10 chart.
import { ACCESSORY_CODE_IMAGE_MAP, ACCESSORY_ROWS } from '../data/accessoryCatalog';
import { describeAPillarMilling, getAPillarMillingLayout } from '../data/aPillarMilling';
import { profileSnapshotColorLabel, profileSnapshotFinishLabel, productSnapshotProcessLabel } from '../utils/profileSurfaceSnapshot';
import { getCurrency } from '../utils/currency';

interface FactorySheetProps {
  cart: CartItem[];
  designs?: FactoryDesign[];
  user: User | null;
  language: Language;
  orderRef: string;
  dateStr: string;
  id?: string;
  showPrice?: boolean;
  address?: Address;
  shippingMethod?: string;
  shippingFee?: number;
  invoiceType?: InvoiceType;
  invoiceFee?: number;
  invoiceInfo?: InvoiceInfo;
  include304Screws?: boolean;
  includeLabelService?: boolean;
  labelFee?: number;
  recordedTotal?: number;
  overlengthFee?: number;
}

const naturalOnlyAccessories = new Set(ACCESSORY_ROWS.filter(row => row.naturalOnly || row.unpaintedOnly).map(row => row.key));

// Some saved designer labels and remarks include shelf-support rates or kit
// discounts alongside the actual specification. Keep the dimensions and finish.
function sheetText(value: string, showPrice: boolean): string {
  if (showPrice) return value;
  return String(value ?? '')
    .replace(
      /\s*·\s*(?:已含同色配发，暂免喷漆费|含螺丝本体，仅收喷漆费|已含配发，不另收费|随端盖配发，不另收费|套装五折|セット50%OFF|同色同梱（塗装費無料）|ねじ本体込み・塗装費のみ|同梱（追加料金なし）|同梱|Kit 50%|Included \(paint fee waived\)|Screw included, paint fee only|Included with end cap|Included)/gi,
      '',
    )
    .replace(/(?:\s*·\s*|[，；])?(?:暂定单价|单价)?(?:[¥￥$]|CNY|RMB)\s*\d+(?:,\d{3})*(?:\.\d+)?(?:\/(?:米|套|件|个|支|颗|kit|セット|m))?/gi, '')
    .replace(/(?:\s*·\s*|[，；])?(?:暂定单价|单价)?\d+(?:\.\d+)?\s*元(?!件)(?:\/(?:米|套|件|个|支|颗|m))?/gi, '')
    .trim();
}

/** Profiles that only accept end tapping (no drilling) as their processing state. */
const TAP_ONLY_VARIANTS = new Set(['2040', '3060', '3060-N1-60', '2040-N1-20', '2040-N1-40', '2047', '2060', '20100', '4080']);

/**
 * A profile with no drilling, no miter cut and (unless the section supports it)
 * no end tapping is "cut to length" only: the factory only needs its length and
 * quantity, which the PROFILES SUMMARY table already lists. Such rows are left
 * out of the numbered part cards so the sheet does not print a card per length.
 */
const isCutOnlyProfileItem = (item: CartItem) => {
  if (item.product.type !== ProductType.PROFILE) return false;
  const config = (item.config || {}) as ProfileConfig;
  const hasTap = !!(config.tapping?.left?.some(Boolean) || config.tapping?.right?.some(Boolean));
  const hasDrill = Array.isArray(config.holes) && config.holes.length > 0;
  const hasMiter = !!(config.miterCut?.left?.enabled || config.miterCut?.right?.enabled);
  if (hasDrill || hasMiter || config.aPillarMilling) return false;
  if (hasTap && TAP_ONLY_VARIANTS.has(String(config.variantId))) return false;
  return true;
};

/**
 * Fixed-size badge (card number, drilling face letter) whose glyph is drawn as
 * SVG text instead of regular text.
 *
 * Why: the "image PDF" fallback still rasterises this sheet with html2canvas.
 * That rasteriser positions text inside small fixed-size boxes wrongly — the
 * baseline lands on the box's bottom edge, so the digit/letter sits low and gets
 * clipped. It does this regardless of whether the box centres with flex,
 * grid, table-cell, absolute positioning or line-height (all verified), and
 * regardless of the font. An inline <svg> is serialised to an image and painted
 * by the browser itself, so the glyph stays exactly centred in both the live
 * preview, the printed PDF and the image PDF.
 */
const SheetBadge: React.FC<{
  size: number;
  label: string;
  tone: 'light' | 'dark';
  fontSize?: number;
}> = ({ size, label, tone, fontSize }) => {
  const light = tone === 'light';
  return (
    <span
      className={`shrink-0 block rounded-lg ${light ? 'bg-white' : 'bg-slate-900'}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={label}
        style={{ display: 'block' }}
      >
        <text
          x={size / 2}
          y={size / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={fontSize ?? Math.round(size * 0.625)}
          fontWeight={900}
          fontFamily="Arial, Helvetica, sans-serif"
          fill={light ? '#0f172a' : '#ffffff'}
        >{label}</text>
      </svg>
    </span>
  );
};

const pickFirstNonEmpty = (...values: any[]): string => {
  for (const value of values) {
    if (value === null || value === undefined) continue;
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed) return trimmed;
      continue;
    }
    if (typeof value === 'number') return String(value);
  }
  return '';
};

const resolveBoardColorLabel = (cfg: any, language: Language, isMarineBoard: boolean): string => {
  if (!cfg || typeof cfg !== 'object') return '-';

  const colorObj = (cfg.color && typeof cfg.color === 'object') ? cfg.color : {};
  const selectedColorObj = (cfg.selectedColor && typeof cfg.selectedColor === 'object') ? cfg.selectedColor : {};
  if (isMarineBoard && (cfg.colorId === 'wood_natural' || cfg.colorId === 'natural')) {
    return getMarineBoardOrderColorName(cfg.colorId, language);
  }
  const mappedById = cfg.colorId
    ? (isMarineBoard
      ? getMarineBoardOrderColorName(String(cfg.colorId), language)
      : PROFILE_COLORS.find(c => c.id === cfg.colorId)?.name?.[language])
    : '';

  return pickFirstNonEmpty(
    cfg.colorNames?.[language],
    cfg.colorNames?.cn,
    cfg.colorName,
    mappedById,
    cfg.color_name,
    cfg.colorLabel,
    cfg.color_label,
    cfg.displayColorName,
    cfg.materialColorName,
    cfg.boardColorName,
    cfg.color,
    cfg.colour,
    cfg.materialColor,
    cfg.boardColor,
    cfg.selectedColorName,
    cfg.colorId,
    cfg.colourId,
    cfg.materialColorId,
    cfg.boardColorId,
    colorObj.name,
    colorObj.label,
    colorObj.value,
    colorObj.id,
    selectedColorObj.name,
    selectedColorObj.label,
    selectedColorObj.value,
    selectedColorObj.id,
    '-'
  );
};

// Keep local catalog images on the same mount as the print template.
const sheetImage = (src?: string | null) => src?.startsWith('/images/') ? src.slice(1) : src || undefined;

const FactorySheet: React.FC<FactorySheetProps> = ({ cart, designs, user, language, orderRef, dateStr, id, showPrice = true, address, shippingMethod, shippingFee: passedShippingFee, invoiceType = 'none', invoiceFee: passedInvoiceFee, invoiceInfo, include304Screws = false, includeLabelService = false, labelFee: passedLabelFee, recordedTotal, overlengthFee: passedOverlengthFee }) => {
  const t = TRANSLATIONS[language];
  const currency = getCurrency(language);
  const drawings = React.useMemo(() => (designs ?? factoryDesigns(cart)).map(projectFactoryDesign), [cart, designs]);
  const productionCart = React.useMemo(() => expandFinishedFurnitureCartItems(cart).map(item => withIncludedAccessoryPacking(item, language)), [cart, language]);

// Summarize profiles for a sheet: length, model, color, finish, tap, quantity, remarks
  const profileSummary = React.useMemo(() => {
    type Row = { length: string; model: string; color: string; section: string; tap: string; quantity: number; remark: string; key: string; miter: string };
    const map = new Map<string, Row>();

    groupFactoryDisplayCartItems(productionCart).forEach(item => {
      if (item.product.type !== ProductType.PROFILE) return;

      const cfg = item.config as ProfileConfig;

      const length = `${cfg.length}`;
      const model = getProfileModelLabel(cfg.variantId, language);
      const colorName = profileSnapshotColorLabel(cfg, language);
      const finishLabel = profileSnapshotFinishLabel(cfg, language);
      const section = `${finishLabel}`.trim();

      // --- UPDATED DETECTION LOGIC START ---

      // 1. Check for Tapping (based on TappingConfig)
      // Determine left/right tap presence and one/both-side flags
      const leftTap = Array.isArray(cfg.tapping?.left) && cfg.tapping.left.some(Boolean);
      const rightTap = Array.isArray(cfg.tapping?.right) && cfg.tapping.right.some(Boolean);
      const bothSideTap = leftTap && rightTap;
      const hasTap = leftTap || rightTap;

      // 2. Check for Drilling (based on DrillHole[])
      const hasDrill = Array.isArray(cfg.holes) && cfg.holes.length > 0;

      // 3. Determine unique Processing State
      // 'tap' takes precedence (usually implies holes + tapping), 'drill' is just holes, 'raw' is nothing.
      let processingState = 'raw';

      if (hasDrill) {
        processingState = 'drill';
      } else if (hasTap) {
        processingState = 'tap';
      }

      // 4. Check for Miter Cut
      const hasMiterLeft = cfg.miterCut?.left?.enabled;
      const hasMiterRight = cfg.miterCut?.right?.enabled;

      // 5. Create Key
      // This ensures a profile with tapping is stored separately from one without
      // Legacy designer cart entries appended scene coordinates to this field.
      // Printed documents keep only customer/manufacturing remarks.
      const includeFee = showPrice && !item.config.hideComponentPrice;
      const customRemark = sheetText(String(cfg.remark || ''), includeFee)
        .split(/[；\n]+/)
        .map((part) => part.trim())
        .filter((part) => {
          if (!part) return false;
          const isSceneTransform = /^3D\s*(?:DIY|design(?:er)?)?\b/i.test(part)
            && /\b(?:position|rotation)\b/i.test(part);
          const isMaycadSourceReference = /^MayCAD\b/i.test(part)
            && (/(?:source\s*#|PDF AI reconstruction)/i.test(part));
          return !isSceneTransform && !isMaycadSourceReference;
        })
        .join('；');
      const key = getProfileManufacturingGroupKey(item);

      // 6. Create Remark
      const hasMiter = hasMiterLeft || hasMiterRight;
      const millingSummary = describeAPillarMilling(cfg.variantId || '', cfg.length, cfg.aPillarMilling, language, includeFee);
      const needsProcessingRemark = processingState === 'drill' || hasMiter || Boolean(cfg.aPillarMilling);
      let remark = '无额外加工';
      if (needsProcessingRemark && customRemark) {
        remark = `加工如下图；${customRemark}`;
      } else if (needsProcessingRemark) {
        remark = '加工如下图';
      } else if (customRemark) {
        remark = customRemark;
      }
      if (millingSummary) remark = `${millingSummary}；${remark}`;
      const customCount = Array.isArray(cfg.holes) ? cfg.holes.filter(hole => hole.type === 'custom').length : 0;
      if (customCount) {
        const label = { cn: '自定义孔', en: 'Custom hole', jp: 'カスタム穴' }[language];
        remark = `${label} ×${customCount} · ${remark}`;
      }

      const leftTapCount = Array.isArray(cfg.tapping?.left) ? cfg.tapping.left.filter(Boolean).length : 0;
      const rightTapCount = Array.isArray(cfg.tapping?.right) ? cfg.tapping.right.filter(Boolean).length : 0;
      const tapLabel = bothSideTap
        ? `两端攻丝（左${leftTapCount}孔 / 右${rightTapCount}孔）`
        : leftTapCount > 0
          ? `左端攻丝（${leftTapCount}孔）`
          : rightTapCount > 0
            ? `右端攻丝（${rightTapCount}孔）`
            : '无';

      // Miter cut label for map key (kept simple)
      let miterLabel = '';
      if (hasMiterLeft && hasMiterRight) miterLabel = '两端斜切45°';
      else if (hasMiterLeft) miterLabel = '左端斜切45°';
      else if (hasMiterRight) miterLabel = '右端斜切45°';

      // --- UPDATED DETECTION LOGIC END ---

      const qty = item.quantity || 0;
      const existing = map.get(key);

      if (existing) {
        existing.quantity += qty;
        if (!existing.remark && remark) existing.remark = remark;
      } else {
        map.set(key, { length, model, color: colorName, section, tap: tapLabel, quantity: qty, remark, key, miter: miterLabel });
      }
    });

    return Array.from(map.values());
  }, [productionCart, language, showPrice]);

  // Use passed address or fallback to default user address
  const activeAddress = address || user?.addresses.find(a => a.isDefault) || user?.addresses[0];
  const userName = activeAddress?.recipient_name || user?.name || 'Guest User';
  const userPhone = activeAddress?.phone || user?.id || '-';

  const baseTotal = cart.reduce((acc, i) => acc + i.totalPrice, 0);
  const displayCart = React.useMemo(() => groupFactoryDisplayCartItems(productionCart), [productionCart]);
  const diyScrewRows = React.useMemo(() => diyScrewFulfillmentRows(productionCart), [productionCart]);
  const showAnyDiyScrewPrice = showPrice && diyScrewRows.some(row => row.quantity > 0 && !row.hideComponentPrice);
  // A visible-only subtotal alongside a mixed-order quantity would understate the actual cost.
  const showScrewTotal = showAnyDiyScrewPrice && !diyScrewRows.some(row => row.quantity > 0 && row.hideComponentPrice);
  const hasDiyScrewRows = diyScrewRows.length > 0;
  const { purchased: purchasedScrews, packed: packingScrews, automatic, note: screwPackingNote } =
    diyScrewPackingSummary(diyScrewRows, language);
  const purchaseLabel = language === 'cn' ? '购买数量' : language === 'jp' ? '購入数' : 'Ordered';
  const packingLabel = automatic
    ? { cn: '预估配发', jp: '出荷見込', en: 'Est. packing' }[language]
    : { cn: '配发数量', jp: '出荷数', en: 'To pack' }[language];
  const nonScrewDisplayCart = React.useMemo(
    () => displayCart.filter((item) => !isDiyScrewAccessory(item)),
    [displayCart],
  );
  // Card numbering must follow what is actually printed, so the cut-only
  // profiles are removed before the list is numbered.
  const cardDisplayCart = React.useMemo(
    () => nonScrewDisplayCart.filter((item) => !isCutOnlyProfileItem(item)),
    [nonScrewDisplayCart],
  );

  const doorOverlayShortText = React.useCallback((overlay: string | undefined) => (
    overlay === 'half'
      ? (language === 'cn' ? '半盖' : language === 'jp' ? '半かぶせ' : 'Half overlay')
      : overlay === 'inset'
        ? (language === 'cn' ? '大弯（内嵌）' : language === 'jp' ? 'インセット' : 'Inset')
        : (language === 'cn' ? '全盖' : language === 'jp' ? '全かぶせ' : 'Full overlay')
  ), [language]);

  const doorOverlayDetailText = React.useCallback((overlay: string | undefined) => (
    overlay === 'half'
      ? (language === 'cn' ? '半盖（中弯铰链）' : language === 'jp' ? '半かぶせ（半かぶせ丁番）' : 'Half overlay (half-cranked hinge)')
      : overlay === 'inset'
        ? (language === 'cn' ? '大弯（内嵌，不盖型材）' : language === 'jp' ? 'インセット（大曲り丁番）' : 'Inset (full-cranked hinge)')
        : (language === 'cn' ? '全盖（直臂铰链）' : language === 'jp' ? '全かぶせ（ストレート丁番）' : 'Full overlay (straight hinge)')
  ), [language]);

  const cabinetDoorSummaryRows = React.useMemo(() => {
    type DoorRow = {
      key: string;
      sequenceIndex: number;
      cardNumbers: number[];
      locationText: string;
      materialLabel: string;
      colorLabel: string;
      dimensionsText: string;
      openingText: string;
      overlay: string;
      overlayDetail: string;
      quantity: number;
    };
    const rows: DoorRow[] = [];
    cardDisplayCart.forEach((item, cardIdx) => {
      const cfg = (item.config || {}) as any;
      const isDoor = Boolean(cfg.cabinetDoor) || item.product.type === ProductType.CABINET_DOOR;
      if (!isDoor) return;
      const cardNumber = cardIdx + 1;
      const isMarineDoor = isMarineBoardItem(item) || cfg.doorMaterial === 'marine';
      const w = isMarineDoor ? Math.max(1, Math.round(Number(cfg.width || 1))) : Number(cfg.width || 0);
      const h = isMarineDoor ? Math.max(1, Math.round(Number(cfg.height || 1))) : Number(cfg.height || 0);
      const tMm = Number(cfg.thickness || 18);
      const materialLabel = cfg.doorMaterial === 'marine'
        ? (language === 'cn' ? '海洋板门' : language === 'jp' ? 'マリンボード扉' : 'Marine-board door')
        : cfg.doorMaterial === 'pegboard'
          ? (language === 'cn' ? '铝洞洞板门' : language === 'jp' ? 'アルミペグボード扉' : 'Aluminum pegboard door')
          : (language === 'cn' ? '铝柜门' : language === 'jp' ? 'アルミ扉' : 'Aluminum door');
      const colorLabel = resolveBoardColorLabel(cfg, language, isMarineDoor);
      const openingText = cfg.openingSide === 'right'
        ? (language === 'cn' ? '右开' : language === 'jp' ? '右開き' : 'Right open')
        : (language === 'cn' ? '左开' : language === 'jp' ? '左開き' : 'Left open');
      const overlay = String(cfg.doorOverlay || 'full');
      const overlayDetail = doorOverlayDetailText(overlay);
      const locations = Array.isArray(cfg.doorLocations) && cfg.doorLocations.length
        ? cfg.doorLocations
        : cfg.doorLocation
          ? [cfg.doorLocation]
          : [];
      if (locations.length) {
        const perLocQty = Math.max(1, Math.round(Number(item.quantity || 1) / locations.length));
        locations.forEach((loc: any, locIdx: number) => {
          const seq = Number(loc?.sequenceIndex) || (cardNumber * 100 + locIdx + 1);
          const locText = loc?.locationLabel?.[language] || loc?.locationLabel?.cn || `#${seq}`;
          rows.push({
            key: `door-loc-${cardNumber}-${seq}-${locIdx}`,
            sequenceIndex: seq,
            cardNumbers: [cardNumber],
            locationText: locText,
            materialLabel,
            colorLabel,
            dimensionsText: `${w} × ${h} × ${tMm} mm`,
            openingText,
            overlay,
            overlayDetail,
            quantity: perLocQty,
          });
        });
      } else {
        const leafLabel = cfg.doorLeafMode === 'double'
          ? cfg.doorPairSide === 'right'
            ? (language === 'cn' ? '对开右扇' : language === 'jp' ? '両開き右扉' : 'Right pair leaf')
            : (language === 'cn' ? '对开左扇' : language === 'jp' ? '両開き左扉' : 'Left pair leaf')
          : (language === 'cn' ? '单开门' : language === 'jp' ? '片開き扉' : 'Single leaf');
        rows.push({
          key: `door-card-${cardNumber}`,
          sequenceIndex: 10000 + cardNumber,
          cardNumbers: [cardNumber],
          locationText: language === 'cn' ? `明细 #${cardNumber}（${leafLabel}）` : language === 'jp' ? `明細 #${cardNumber}（${leafLabel}）` : `Item #${cardNumber} (${leafLabel})`,
          materialLabel,
          colorLabel,
          dimensionsText: `${w} × ${h} × ${tMm} mm`,
          openingText,
          overlay,
          overlayDetail,
          quantity: Math.max(1, Number(item.quantity || 1)),
        });
      }
    });
    return rows.sort((a, b) => a.sequenceIndex - b.sequenceIndex);
  }, [cardDisplayCart, doorOverlayDetailText, language]);

  // Consolidate all paired kit fasteners (screws, T-nuts, self-tapping/end-cap screws)
  // across accessory items so both customers and warehouse pickers see one unified total & parent mapping.
  const kitFastenerSummaryRows = React.useMemo(() => {
    const grouped = new Map<
      string,
      {
        key: string;
        specName: string;
        role: KitLine['kitRole'];
        series: string;
        finishLabel: string;
        quantity: number;
        sources: Map<string, number>;
      }
    >();

    nonScrewDisplayCart.forEach((item) => {
      if (item.product.type !== ProductType.ACCESSORY) return;
      const cfg: any = item.config || {};
      const lines = Array.isArray(cfg.lines) ? cfg.lines : [];
      const kitLines = lines.filter((l: any) => l?.kitRole && Number(l?.quantity || 0) > 0);
      if (!kitLines.length) return;
      const mainLines = getAccessoryMainLines(cfg);
      const parentQty =
        mainLines.reduce((s: number, l: any) => s + Number(l?.quantity || 0), 0) || Number(item.quantity || 1);
      const rawParentTitle = sheetText(getAccessoryCartDisplayTitle(item, language), false).split(' · ')[0];
      const fitSeries = cfg?.profileSize || cfg?.size || '';
      const sourceTag = `${rawParentTitle}${fitSeries && fitSeries !== '通用' && !rawParentTitle.includes(fitSeries) ? `(${fitSeries})` : ''}`;

      kitLines.forEach((kit: any) => {
        const cleanSpec = sheetText(String(kit.name || ''), false)
          .replace(/\s*·\s*304(?:本色隐藏|素地（隠蔽）|素地|\s*natural(?:\s*hidden)?)/gi, '')
          .trim();
        const role: KitLine['kitRole'] = isEndCapScrewLine(kit) ? 'end_cap_screw'
          : kit.kitRole === 'nut' ? 'nut' : kit.kitRole === 'self_tap' ? 'self_tap' : 'screw';
        const isPainted =
          role === 'screw' &&
          !naturalOnlyAccessories.has(kit.catalogKey || kit.id) &&
          Boolean(kit.surfaceProcess) &&
          kit.colorId &&
          kit.colorId !== 'natural';
        const finishLabel = isPainted
          ? `${profileSnapshotColorLabel(kit, language)}（${language === 'cn' ? '水性漆' : language === 'jp' ? '水性塗装' : 'Water-based'}）`
          : role === 'screw' || role === 'end_cap_screw'
            ? language === 'cn'
              ? '304银白本色'
              : language === 'jp'
                ? '304素地'
                : '304 Natural'
            : language === 'cn'
              ? '304本色（内部隐藏）'
              : language === 'jp'
                ? '304素地（内部隠蔽）'
                : '304 Natural (Hidden)';
        const series = String(kit.series || fitSeries || '-');
        const mapKey = `${kit.id || cleanSpec}::${role}::${isPainted ? kit.colorId : 'natural'}`;
        const existing = grouped.get(mapKey);
        const qty = Number(kit.quantity || 0);
        if (existing) {
          existing.quantity += qty;
          existing.sources.set(sourceTag, (existing.sources.get(sourceTag) || 0) + parentQty);
        } else {
          grouped.set(mapKey, {
            key: mapKey,
            specName: cleanSpec || String(kit.id || '-'),
            role,
            series,
            finishLabel,
            quantity: qty,
            sources: new Map([[sourceTag, parentQty]]),
          });
        }
      });
    });

    return Array.from(grouped.values());
  }, [language, nonScrewDisplayCart]);

  const profileMetersSummary = React.useMemo(() => {
    // Keyed by the raw catalog id so the per-screw lookups below keep working;
    // the printed label is resolved separately and may be Chinese spelled out.
    const meterMap = new Map<string, { modelId: string; modelLabel: string; millFinish: string; meters: number }>();

    productionCart.forEach((item) => {
      if (item.product.type !== ProductType.PROFILE) return;
      const cfg = item.config as ProfileConfig;
      const lengthMm = Number(cfg.length) || 0;
      const qty = Number(item.quantity) || 0;
      if (lengthMm <= 0 || qty <= 0) return;

      const colorName = profileSnapshotColorLabel(cfg, language);
      const finishLabel = profileSnapshotFinishLabel(cfg, language);
      const modelId = String(cfg.variantId || '-');
      const key = `${modelId} · ${colorName} · ${finishLabel}`;

      const prev = meterMap.get(key);
      const meters = (prev?.meters || 0) + (lengthMm * qty) / 1000;
      meterMap.set(key, {
        modelId,
        modelLabel: getProfileModelLabel(cfg.variantId, language),
        millFinish: `${colorName} · ${finishLabel}`,
        meters,
      });
    });

    return Array.from(meterMap.entries())
      .map(([key, row]) => ({ key, name: `${row.modelLabel} · ${row.millFinish}`, modelId: row.modelId, meters: row.meters }))
      .sort((a, b) => b.meters - a.meters);
  }, [productionCart, language, t.finishOxidized, t.finishPowder, t.finishElectrophoretic]);

  const profileHoleTotals = React.useMemo(() => {
    return productionCart.reduce(
      (acc, item) => {
        if (item.product.type !== ProductType.PROFILE) return acc;
        const cfg = item.config as ProfileConfig;
        const qty = Number(item.quantity) || 0;
        if (!Array.isArray(cfg.holes) || qty <= 0) return acc;

        cfg.holes.forEach((hole) => {
          if (hole.type === 'countersunk') acc.countersunk += qty;
          if (hole.type === 'through') acc.through += qty;
        });

        return acc;
      },
      { through: 0, countersunk: 0 }
    );
  }, [productionCart]);

  // Explicit DIY screw rows already carry customer-confirmed quantities and
  // prices. They replace (rather than stack with) the legacy per-hole add-on.
  const effectiveInclude304Screws = include304Screws && !hasDiyScrewRows;
  const screwPlan = React.useMemo(
    () => calculateScrewPlan(productionCart, effectiveInclude304Screws),
    [productionCart, effectiveInclude304Screws],
  );
  const diyScrewByModel = React.useMemo(() => {
    const map = new Map<string, { socketCylinder: number; buttonSocket: number; flatSocket: number }>();
    diyScrewRows.forEach((row) => {
      if (row.manualScrewId) return; // Extra purchases do not belong to any profile hole.
      const current = map.get(row.profileModel) || { socketCylinder: 0, buttonSocket: 0, flatSocket: 0 };
      if (row.screwHead === 'button_socket') current.buttonSocket += row.packingQuantity;
      else if (row.screwHead === 'flat_socket') current.flatSocket += row.packingQuantity;
      else current.socketCylinder += row.packingQuantity;
      map.set(row.profileModel, current);
    });
    return map;
  }, [diyScrewRows]);
  const screwByModel = React.useMemo(() => {
    const m = new Map<string, { countersunk: number; through: number; totalHoles: number; recommended: number }>();
    screwPlan.models.forEach((row) => {
      m.set(row.model, {
        countersunk: row.countersunkHoles,
        through: row.throughHoles,
        totalHoles: row.totalHoles,
        recommended: row.recommendedScrewCount,
      });
    });
    return m;
  }, [screwPlan.models]);

  const labelProfileCount = React.useMemo(() => {
    return productionCart.reduce((sum, item) => {
      if (item.product.type !== ProductType.PROFILE) return sum;
      const cfg = item.config as ProfileConfig;
      if (includeLabelService || cfg.labelService) {
        return sum + (Number(item.quantity) || 0);
      }
      return sum;
    }, 0);
  }, [productionCart, includeLabelService]);

  const labelFee = typeof passedLabelFee === 'number' ? passedLabelFee : labelProfileCount;

  // 1. 先计算总重量（如果还没计算的话）
  const calculateTotalWeight = () => {
    let totalWeightKg = 0;
    let hasAccessory = false;
    productionCart.forEach(item => {
      if (item.product.type === ProductType.PROFILE) {
        const cfg = item.config as ProfileConfig;
        const weightPerM = PROFILE_WEIGHTS[cfg.variantId!] || 0.6;
        totalWeightKg += weightPerM * (cfg.length / 1000) * item.quantity;
      } else if (item.product.type === ProductType.ACCESSORY) {
        hasAccessory = true;
      } else if (isMarineBoardItem(item)) {
        totalWeightKg += marineBoardShippingWeightKg(item);
      } else if (isIronBoardItem(item)) {
        totalWeightKg += ironBoardShippingWeightKg(item);
      } else {
        // 网站自营板块（洞洞板配件 / 成品家具 / 样品）带单件估算重量，缺省仍按 1kg/件
        const declaredKg = Number((item.config as any)?.shippingWeightKg);
        totalWeightKg += (Number.isFinite(declaredKg) && declaredKg > 0 ? declaredKg : 1) * item.quantity;
      }
    });
    return totalWeightKg + getAccessoryShippingWeightKg(user, hasAccessory, baseTotal);
  };

  // 2. 运费计算 — use passed-in values if available, otherwise auto-calculate cheapest
  const hasOverlength = productionCart.some(item => {
    if (item.product.type === ProductType.PROFILE) {
      const cfg = item.config as ProfileConfig;
      return cfg.length > 1500;
    }
    return false;
  });

  const calcForMethod = (method: 'express' | 'standard' | 'sf' | 'anneng' | 'sf_collect', province: string, weightKg: number) => {
    if (method === 'sf_collect') return 0;
    if (weightKg <= 0) return 0;
    const rw = billableShippingKg(weightKg);
    const olFee = (method === 'express' || method === 'standard' || method === 'sf') && hasOverlength ? 20 : 0;
    if (method === 'anneng') {
      const rate = SHIPPING_RATES_AN[province] || { first: 50, next: 3 };
      return rate.first + Math.max(0, rw - 15) * rate.next;
    } else if (method === 'sf') {
      const rate = SHIPPING_RATES_SF[province] || { first: 18, next: 5 };
      return rate.first + (rw - 1) * rate.next + olFee;
    } else if (method === 'express') {
      const rate = SHIPPING_RATES_EXPRESS[province] || { first: 8.4, next: 4 };
      return rate.first + (rw - 1) * rate.next + olFee;
    } else {
      const rate = SHIPPING_RATES[province] || { first: 12, next: 5 };
      return rate.first + (rw - 1) * rate.next + olFee;
    }
  };

  let shippingFee = 0;
  let shippingLabel = shippingMethod || '';
  if (typeof passedShippingFee === 'number') {
    shippingFee = passedShippingFee;
  } else if (activeAddress) {
    const totalWeightKg = calculateTotalWeight();
    const province = activeAddress.province;
    const expFee = calcForMethod('express', province, totalWeightKg);
    const stdFee = calcForMethod('standard', province, totalWeightKg);
    const sfFee = calcForMethod('sf', province, totalWeightKg);
    const anFee = calcForMethod('anneng', province, totalWeightKg);
    if (expFee <= stdFee && expFee <= sfFee && expFee <= anFee) { shippingFee = expFee; shippingLabel = SHIPPING_METHOD_NAMES.express[language]; }
    else if (stdFee <= sfFee && stdFee <= anFee) { shippingFee = stdFee; shippingLabel = SHIPPING_METHOD_NAMES.standard[language]; }
    else if (sfFee <= anFee) { shippingFee = sfFee; shippingLabel = SHIPPING_METHOD_NAMES.sf[language]; }
    else { shippingFee = anFee; shippingLabel = SHIPPING_METHOD_NAMES.anneng[language]; }
  }

  const normalizedShippingMethod = (shippingMethod || '').toLowerCase();
  if (!shippingLabel && normalizedShippingMethod in SHIPPING_METHOD_NAMES) {
    shippingLabel = SHIPPING_METHOD_NAMES[normalizedShippingMethod as ShippingMethod][language];
  }

  const isAccessoryOnlyOrder =
    cart.length > 0 && cart.every((item) => item.product.type === ProductType.ACCESSORY);
  const accessoryOnlyOrderAmount = isAccessoryOnlyOrder
    ? cart.reduce((sum, item) => sum + (Number(item.totalPrice) || 0), 0)
    : 0;
  const isConfirmedFreeAccessoryOnlyOrder =
    isAccessoryOnlyOrder && getAccessoryShippingWeightKg(user, true, accessoryOnlyOrderAmount) === 0;

  // A missing address or an unexplained zero-fee order remains freight
  // collect. An authenticated VIP+ accessory order, or an accessory-only
  // order reaching the ¥30 accessory threshold, is confirmed free shipping.
  if (!activeAddress || (shippingFee <= 0 && !isConfirmedFreeAccessoryOnlyOrder)) {
    shippingFee = 0;
    shippingLabel = SHIPPING_METHOD_NAMES.sf_collect[language];
  }

  const normalizedInvoice = normalizeInvoiceType(invoiceType);
  const beforeInvoice = baseTotal + shippingFee + screwPlan.totalFee + labelFee;
  const invoiceFee = passedInvoiceFee ?? calculateInvoice(beforeInvoice, normalizedInvoice).invoiceFee;
  const calculatedTotal = Math.round((beforeInvoice + invoiceFee) * 100) / 100;
  const finalTotal = typeof recordedTotal === 'number' && Number.isFinite(recordedTotal) ? recordedTotal : calculatedTotal;
  const difference = Math.round((finalTotal - calculatedTotal) * 100) / 100;

  //const shipRate = activeAddress ? (SHIPPING_RATES[activeAddress.province] || { first: 15, next: 0 }) : { first: 0, next: 0 };
  //const shippingFee = activeAddress ? shipRate.first : 0;
  //const finalTotal = baseTotal + shippingFee;

  return (
    <div id={id} data-work-order={showPrice ? undefined : orderRef} className="factory-sheet bg-white p-10 font-sans antialiased leading-normal text-slate-900 w-[210mm] mx-auto shadow-none box-border border border-slate-100 flex flex-col gap-6">
      {/* Header */}
      <div data-pdf-block className="border-b-4 border-slate-900 pb-6 flex justify-between items-end">
        <div className="flex-1">
          <h1 className="text-3xl font-black uppercase tracking-widest mb-3">{t.factorySheet}</h1>
          <div className="grid grid-cols-2 gap-x-8 gap-y-1 text-xs">
            <p><span className="font-bold">{t.customer}:</span> {userName}</p>
            <p><span className="font-bold">{t.contact}:</span> {userPhone}</p>
            <p><span className="font-bold">{t.shippingMethodLabel || 'Shipping Method'}:</span> {shippingLabel || '-'}</p>
            {activeAddress && (
              <p className="col-span-2 mt-1 bg-slate-50 p-2 rounded border border-slate-200">
                <span className="font-bold">{t.shippingAddress}:</span> {activeAddress.province} {activeAddress.detail}
              </p>
            )}
          </div>
        </div>
        <div className="text-right ml-4">
          <div className="text-xl font-black text-slate-300 mb-1">#{orderRef}</div>
          <p className="text-xs font-bold">{t.date}: {dateStr}</p>
        </div>
      </div>

      {/* Profiles Summary Spreadsheet (after header, before items) */}
      {labelProfileCount > 0 && (
        <div data-pdf-block className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm font-bold text-amber-700">
          标签服务提醒：需要打标签
        </div>
      )}

      {(hasDiyScrewRows || screwPlan.totalRecommendedScrewCount > 0) && (
        <div data-pdf-block className="bg-cyan-50 border border-cyan-200 rounded-xl px-4 py-3 text-sm font-bold text-cyan-700">
          螺丝配件提醒：需要配螺丝
        </div>
      )}

      {drawings.map(({ faces, height, viewBox, strokeWidth }, index) => (
        <figure key={index} data-pdf-block data-testid="factory-design" className="break-inside-avoid rounded-xl border border-slate-200 p-4">
          <figcaption className="mb-2 flex items-center justify-between gap-3 text-slate-500">
            <span className="text-xs font-black tracking-widest">
              {{ cn: '原设计示意图', en: 'Design overview', jp: '設計イメージ' }[language]}
              {drawings.length > 1 && `  ${index + 1} / ${drawings.length}`}
            </span>
            <span className="text-[11px]">
              {{ cn: '仅供参考，生产以本单明细为准', en: 'For reference only. Follow the order details for production.', jp: '参考図です。製造は本注文の明細に従ってください。' }[language]}
            </span>
          </figcaption>
          <svg xmlns="http://www.w3.org/2000/svg" width="660" height={height} viewBox={viewBox}
            className="block mx-auto" stroke="#374151" strokeWidth={strokeWidth} strokeLinejoin="round" strokeOpacity="0.8">
            {faces.map(({ points, fill }, i) => <polygon key={i} points={points} fill={fill} />)}
          </svg>
        </figure>
      ))}

      {profileMetersSummary.length > 0 && (
        <div data-pdf-block className="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-black text-slate-500 uppercase tracking-widest mb-2">{t.qq_profileMetersByModelColor || '型材米数汇总'}</div>
          <ul className="space-y-1.5 text-xs text-slate-700">
            {profileMetersSummary.map((row, index) => (
              <li key={row.key} className="flex items-start justify-between gap-3 leading-5">
                <span className="min-w-0 break-words">
                  {row.name}
                  {(() => {
                    const model = row.modelId;
                    // The screw counts span profile colors. Print the model total only once.
                    if (hasDiyScrewRows && profileMetersSummary.findIndex(entry => entry.modelId === model) !== index) return null;
                    const diyScrews = diyScrewByModel.get(model);
                    if (diyScrews && (diyScrews.socketCylinder > 0 || diyScrews.buttonSocket > 0 || diyScrews.flatSocket > 0)) {
                      return (
                        <span className="ml-2 text-[10px] text-cyan-700">
                          ｜圆柱头内六角 {diyScrews.socketCylinder} / 半圆头内六角 {diyScrews.buttonSocket} / 扁头内六角 {diyScrews.flatSocket}（本型号按孔配发，含备用，颜色见螺丝明细）
                        </span>
                      );
                    }
                    if (!effectiveInclude304Screws) return null;
                    const screw = screwByModel.get(model);
                    if (!screw || screw.recommended <= 0) return null;
                    return (
                      <span className="ml-2 text-[10px] text-slate-500">
                        ｜圆柱头内六角 {screw.countersunk > 0 ? screw.countersunk + 2 : 0} / 半圆头内六角+弹性扣件套装 {screw.through > 0 ? screw.through + 2 : 0}
                      </span>
                    );
                  })()}
                </span>
                <span className="font-black whitespace-nowrap">{row.meters.toFixed(1)}m</span>
              </li>
            ))}
          </ul>
          {/*<div className="mt-3 pt-3 border-t border-slate-200 text-xs text-slate-700 space-y-1">
            <div className="flex justify-between gap-3">
              <span>{t.typeThrough || '通孔'}总数</span>
              <span className="font-black">{profileHoleTotals.through}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span>{t.typeCountersunk || '沉头孔'}总数</span>
              <span className="font-black">{profileHoleTotals.countersunk}</span>
            </div>
          </div>*/}
        </div>
      )}

      <div data-pdf-block className="bg-slate-50 p-4 rounded border border-slate-200">
        <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">{t.profileSummary || (language === 'cn' ? '型材汇总清单' : language === 'jp' ? 'プロファイル集計' : 'Profiles Summary')}</h4>
        <div className="overflow-visible">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-white/50 text-left text-xs">
                <th className="p-2 border border-slate-200">{language === 'cn' ? '长度 (mm)' : language === 'jp' ? '長さ (mm)' : 'Length (mm)'}</th>
                <th className="p-2 border border-slate-200">{language === 'cn' ? '型材型号' : language === 'jp' ? '型番' : 'Model'}</th>
                <th className="p-2 border border-slate-200">{language === 'cn' ? '颜色' : language === 'jp' ? '色' : 'Color'}</th>
                <th className="p-2 border border-slate-200">{language === 'cn' ? '表面处理' : language === 'jp' ? '表面・断面' : 'Finish / Ends'}</th>
                <th className="p-2 border border-slate-200">{language === 'cn' ? '攻丝' : language === 'jp' ? 'タップ' : 'Tapping'}</th>
                <th className="p-2 border border-slate-200">{language === 'cn' ? '数量' : language === 'jp' ? '数量' : 'Qty'}</th>
                <th className="p-2 border border-slate-200">{language === 'cn' ? '备注' : language === 'jp' ? '備考' : 'Remark'}</th>
              </tr>
            </thead>
            <tbody>
              {profileSummary.length === 0 ? (
                <tr><td colSpan={6} className="p-4 text-center text-slate-400">—</td></tr>
              ) : (
                <>
                {profileSummary.map((r, i) => (
                  <tr key={r.key + i} className="odd:bg-white even:bg-slate-50">
                    <td className="p-2 border border-slate-100">{r.length}</td>
                    <td className="p-2 border border-slate-100">{r.model}</td>
                    <td className="p-2 border border-slate-100">{r.color}</td>
                    <td className="p-2 border border-slate-100">{r.section}</td>
                    <td className="p-2 border border-slate-100">{r.tap}</td>
                    <td className="p-2 border border-slate-100">{r.quantity}</td>
                    <td className="p-2 border border-slate-100">{r.remark}</td>
                  </tr>
                ))}
                <tr className="bg-white">
                  <td className="p-2 border border-slate-100"></td>
                  <td className="p-2 border border-slate-100"></td>
                  <td className="p-2 border border-slate-100"></td>
                  <td className="p-2 border border-slate-100"></td>
                  <td className="p-2 border border-slate-100 font-bold underline text-left">{language === 'cn' ? '合计' : language === 'jp' ? '合計' : 'Total'}</td>
                  <td className="p-2 border border-slate-100 font-bold underline text-right">
                    {profileSummary.reduce((sum, r) => sum + r.quantity, 0)}
                  </td>
                  <td className="p-2 border border-slate-100"></td>
                </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {hasDiyScrewRows && (
        <div data-pdf-block data-testid="factory-screw-summary" className="break-inside-avoid overflow-hidden rounded-xl border-2 border-cyan-700 bg-white">
          <div className="flex items-center justify-between bg-cyan-700 px-5 py-3 text-white">
            <div className="font-black tracking-wide">
              {language === 'cn' ? '螺丝明细' : language === 'jp' ? 'ねじの明細' : 'Screw details'}
            </div>
            <div className="flex items-center gap-5 text-xs font-bold">
              <span>{purchaseLabel} {purchasedScrews}</span>
              {packingScrews > 0 && <span>{packingLabel} {packingScrews}</span>}
              {showScrewTotal && <span>{currency}{diyScrewRows.reduce((sum, row) => sum + row.totalPrice, 0).toFixed(2)}</span>}
            </div>
          </div>
          <div className="p-4">
            {packingScrews > 0 && <div className="mb-3 text-[10px] font-bold text-cyan-700">
              {showAnyDiyScrewPrice && { cn: '按购买数量计价。', jp: '購入数で計算します。', en: 'Only ordered quantities are charged. ' }[language]}
              {screwPackingNote}
            </div>}
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-cyan-50 text-cyan-900">
                  <th className="border border-cyan-100 p-2">{language === 'cn' ? '型材' : language === 'jp' ? '形材' : 'Profile'}</th>
                  <th className="border border-cyan-100 p-2">{language === 'cn' ? '螺丝类型及规格' : language === 'jp' ? 'ねじの種類・規格' : 'Type and size'}</th>
                  <th className="border border-cyan-100 p-2">{language === 'cn' ? '颜色及工艺' : language === 'jp' ? '色・表面処理' : 'Color and finish'}</th>
                  <th className="border border-cyan-100 p-2 text-right">{purchaseLabel}</th>
                  {packingScrews > 0 && <th className="border border-cyan-100 p-2 text-right">{packingLabel}</th>}
                  {showAnyDiyScrewPrice && <>
                    <th className="border border-cyan-100 p-2 text-right">{language === 'cn' ? '单价' : language === 'jp' ? '単価' : 'Unit price'}</th>
                    <th className="border border-cyan-100 p-2 text-right">{language === 'cn' ? '小计' : language === 'jp' ? '小計' : 'Subtotal'}</th>
                  </>}
                </tr>
              </thead>
              <tbody>
                {diyScrewRows.map((row, rowIndex) => {
                  const manual = findManualScrew(row.manualScrewId);
                  const screwType = row.screwHead === 'button_socket'
                    ? (language === 'cn'
                      ? `半圆头内六角${row.includesElasticFastener ? '+弹性扣件' : ''}`
                      : language === 'jp'
                        ? `六角穴付きボタンボルト${row.includesElasticFastener ? '+ばね金具' : ''}`
                        : `Button-head socket${row.includesElasticFastener ? ' + spring fastener' : ''}`)
                    : row.screwHead === 'flat_socket'
                      ? (language === 'cn' ? '扁头内六角' : language === 'jp' ? '六角穴付き低頭ボルト' : 'Flat-head socket')
                      : (language === 'cn' ? '圆柱头内六角' : language === 'jp' ? '六角穴付き円筒頭ボルト' : 'Cylinder-head socket');
                  const screwSpec = row.screwThreadSize && row.screwLengthMm
                    ? `${row.screwThreadSize}×${row.screwLengthMm}`
                    : '';
                  const colorName = profileSnapshotColorLabel(row, language);
                  // Older screw rows can inherit an aluminum accessory's anodizing label.
                  const screwProcess = row.surfaceProcess === 'water_based' && row.colorId !== 'natural'
                    ? productSnapshotProcessLabel({ surfaceProcess: 'water_based', surfaceProcessName: '水性漆' }, language)
                    : '';
                  const showRowPrice = !row.hideComponentPrice && row.quantity > 0;
                  const modelLabel = getProfileModelLabel(row.profileModel, language);
                  const profileSpec = row.profileModel === row.profileSize
                    ? modelLabel
                    : `${modelLabel} / ${row.profileSize}`;
                  return (
                    <tr key={`${row.profileModel}-${row.profileSize}-${row.screwHead}-${row.screwThreadSize}-${row.screwLengthMm}-${rowIndex}`}>
                      <td className="border border-slate-100 p-2 font-black">{profileSpec}</td>
                      <td className="border border-slate-100 p-2">
                        {manual ? <>
                          {manualScrewLabel(manual, language)}
                          <div className="text-[10px] font-bold text-cyan-700">
                            {{ cn: '手动添加', jp: '手動追加', en: 'Manually added' }[language]}
                          </div>
                        </> : screwSpec ? `${screwType} · ${screwSpec}` : screwType}
                      </td>
                      <td className="border border-slate-100 p-2">
                        <strong>{colorName}</strong>
                        {screwProcess && <div className="mt-1 text-[10px]">{screwProcess}</div>}
                      </td>
                      <td className="border border-slate-100 p-2 text-right font-black">{row.quantity || '—'}</td>
                      {packingScrews > 0 && <td className="border border-slate-100 p-2 text-right">{row.packingQuantity || '—'}</td>}
                      {showAnyDiyScrewPrice && <>
                        <td className="border border-slate-100 p-2 text-right whitespace-nowrap">{showRowPrice && `${currency}${(row.totalPrice / row.quantity).toFixed(2)}`}</td>
                        <td className="border border-slate-100 p-2 text-right font-bold whitespace-nowrap">{showRowPrice && `${currency}${row.totalPrice.toFixed(2)}`}</td>
                      </>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {kitFastenerSummaryRows.length > 0 && (
        <div
          data-pdf-block
          data-testid="factory-kit-fastener-summary"
          className="break-inside-avoid overflow-hidden rounded-xl border-2 border-emerald-700 bg-white"
        >
          <div className="flex items-center justify-between bg-emerald-700 px-5 py-3 text-white">
            <div className="font-black tracking-wide">
              {language === 'cn'
                ? '配件配套螺丝螺母汇总（按配件自动配齐）'
                : language === 'jp'
                  ? '部品付属ねじ・ナット集計'
                  : 'Paired Accessory Fasteners Summary'}
            </div>
            <div className="text-xs font-bold">
              {language === 'cn'
                ? `共 ${kitFastenerSummaryRows.reduce((s, r) => s + r.quantity, 0)} 颗配套紧固件`
                : language === 'jp'
                  ? `計 ${kitFastenerSummaryRows.reduce((s, r) => s + r.quantity, 0)} 個`
                  : `Total ${kitFastenerSummaryRows.reduce((s, r) => s + r.quantity, 0)} pcs`}
            </div>
          </div>
          <div className="p-4">
            <div className="mb-2.5 text-[10px] font-bold text-emerald-800">
              {language === 'cn'
                ? '角码安装螺丝默认跟随角码颜色，也可手动指定。端盖沉头螺丝、槽内 T 型螺母与木板自攻螺丝均配发 304 不锈钢本色。'
                : language === 'jp'
                  ? '金具用ねじは金具と同色または指定色です。キャップ用皿ねじ、溝内Tナット、木板用タッピングねじは304素地で同梱します。'
                  : 'Bracket screws match the bracket unless another color is selected. End cap screws, slot T-nuts and wood screws ship in natural 304 stainless steel.'}
            </div>
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-emerald-50 text-emerald-950">
                  <th className="border border-emerald-100 p-2">{language === 'cn' ? '紧固件规格' : language === 'jp' ? '規格' : 'Fastener Spec'}</th>
                  <th className="border border-emerald-100 p-2">{language === 'cn' ? '安装角色' : language === 'jp' ? '役割' : 'Role'}</th>
                  <th className="border border-emerald-100 p-2">{language === 'cn' ? '颜色' : language === 'jp' ? '色' : 'Finish'}</th>
                  <th className="border border-emerald-100 p-2">{language === 'cn' ? '对应主配件（配套关系）' : language === 'jp' ? '対応主部品' : 'Paired With'}</th>
                  <th className="border border-emerald-100 p-2 text-right">{language === 'cn' ? '配发总数' : language === 'jp' ? '合計数' : 'Total Qty'}</th>
                </tr>
              </thead>
              <tbody>
                {kitFastenerSummaryRows.map((row) => (
                  <tr key={row.key} className="odd:bg-white even:bg-slate-50/60">
                    <td className="border border-slate-100 p-2 font-black">{row.specName}</td>
                    <td className="border border-slate-100 p-2 text-[11px] font-bold text-slate-600">
                      {row.role === 'end_cap_screw'
                        ? { cn: '端盖随件沉头螺丝', jp: 'キャップ用皿ねじ', en: 'End cap screw' }[language]
                        : row.role === 'nut'
                        ? language === 'cn'
                          ? '槽内隐藏螺母'
                          : 'Slot T-Nut'
                        : row.role === 'self_tap'
                          ? language === 'cn'
                            ? '木板自攻螺丝'
                            : 'Hidden Screw'
                          : language === 'cn'
                            ? '外露安装螺丝'
                            : 'Exterior Screw'}
                    </td>
                    <td className="border border-slate-100 p-2 font-bold">{row.finishLabel}</td>
                    <td className="border border-slate-100 p-2 text-[11px] text-slate-700">{Array.from(row.sources, ([name, qty]) => `${name} ×${qty}`).join('；')}</td>
                    <td className="border border-slate-100 p-2 text-right font-black">{row.quantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Items */}
      {cabinetDoorSummaryRows.length > 0 && (
        <div
          data-pdf-block
          data-testid="factory-door-overlay-summary"
          className="break-inside-avoid overflow-hidden rounded-xl border-2 border-indigo-700 bg-white"
        >
          <div className="flex items-center justify-between bg-indigo-700 px-5 py-3 text-white">
            <div className="font-black tracking-wide">
              {language === 'cn'
                ? '柜门覆盖方式与安装位置汇总（逐扇标注全盖 / 半盖）'
                : language === 'jp'
                  ? '扉かぶせ方式・取付位置一覧（全かぶせ／半かぶせ明記）'
                  : 'Cabinet Door Overlay & Position Schedule (Per-Door Full / Half Overlay)'}
            </div>
            <div className="text-xs font-bold">
              {language === 'cn'
                ? `共 ${cabinetDoorSummaryRows.reduce((s, r) => s + r.quantity, 0)} 扇柜门`
                : language === 'jp'
                  ? `計 ${cabinetDoorSummaryRows.reduce((s, r) => s + r.quantity, 0)} 枚`
                  : `Total ${cabinetDoorSummaryRows.reduce((s, r) => s + r.quantity, 0)} door(s)`}
            </div>
          </div>
          <div className="p-4">
            <div className="mb-2.5 text-[10px] font-bold text-indigo-800">
              {language === 'cn'
                ? '按柜体正面从左到右顺序列出每扇柜门：最外侧立柱门扇配全盖（直臂铰链），中间共用立柱门扇配半盖（中弯铰链），大弯（内嵌）不盖型材。生产钻孔与配发铰链请严格按本表与下方明细卡核对。'
                : language === 'jp'
                  ? '正面左から順に各扉のかぶせ方式（全かぶせ＝ストレート丁番／半かぶせ＝半かぶせ丁番／インセット＝大曲り丁番）を記載しています。'
                  : 'Listed left-to-right across the cabinet front: outer-post doors use full overlay (straight hinges) and shared middle-post doors use half overlay (half-cranked hinges).'}
            </div>
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-indigo-50 text-indigo-950">
                  <th className="border border-indigo-100 p-2">{language === 'cn' ? '门扇位置（从左到右）' : language === 'jp' ? '扉位置（左から）' : 'Door Position'}</th>
                  <th className="border border-indigo-100 p-2">{language === 'cn' ? '覆盖方式（铰链规格）' : language === 'jp' ? 'かぶせ方式（丁番）' : 'Overlay & Hinge'}</th>
                  <th className="border border-indigo-100 p-2">{language === 'cn' ? '开门方向' : language === 'jp' ? '開き方向' : 'Opening'}</th>
                  <th className="border border-indigo-100 p-2">{language === 'cn' ? '尺寸（宽×高×厚）' : language === 'jp' ? '寸法（幅×高×厚）' : 'Size (W×H×T)'}</th>
                  <th className="border border-indigo-100 p-2">{language === 'cn' ? '材质与颜色' : language === 'jp' ? '材質・色' : 'Material & Color'}</th>
                  <th className="border border-indigo-100 p-2 text-right">{language === 'cn' ? '数量' : language === 'jp' ? '数量' : 'Qty'}</th>
                  <th className="border border-indigo-100 p-2 text-right">{language === 'cn' ? '明细卡' : language === 'jp' ? '明細番号' : 'Card'}</th>
                </tr>
              </thead>
              <tbody>
                {cabinetDoorSummaryRows.map((row) => (
                  <tr key={row.key} className="odd:bg-white even:bg-slate-50/60">
                    <td className="border border-slate-100 p-2 font-black text-slate-900">{row.locationText}</td>
                    <td className="border border-slate-100 p-2 font-black">
                      <span
                        className={`inline-block rounded px-2 py-0.5 text-[11px] font-black ${
                          row.overlay === 'half'
                            ? 'bg-amber-100 text-amber-900'
                            : row.overlay === 'inset'
                              ? 'bg-purple-100 text-purple-900'
                              : 'bg-blue-100 text-blue-900'
                        }`}
                      >
                        {row.overlayDetail}
                      </span>
                    </td>
                    <td className="border border-slate-100 p-2 font-bold">{row.openingText}</td>
                    <td className="border border-slate-100 p-2 font-mono font-bold">{row.dimensionsText}</td>
                    <td className="border border-slate-100 p-2">{row.materialLabel} · {row.colorLabel}</td>
                    <td className="border border-slate-100 p-2 text-right font-black">{row.quantity}</td>
                    <td className="border border-slate-100 p-2 text-right font-bold text-slate-600">#{row.cardNumbers.join(', #')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="space-y-10">
        {/*
          Cut-only profiles are folded into the PROFILES SUMMARY table above and
          removed from `cardDisplayCart`, so the printed card number is the
          rendered position — using the raw index left gaps (4, 5, 6…) and made
          the factory think cards 1–3 were missing.
        */}
        {cardDisplayCart.map((item, idx) => {
           const isProfile = item.product.type === ProductType.PROFILE;
            const isAccessory = item.product.type === ProductType.ACCESSORY;
           const isStorefrontSku = item.product.type === ProductType.STOREFRONT_SKU;
           const rawCfg = (item.config || {}) as any;
           const showComponentPrice = showPrice && !rawCfg.hideComponentPrice;
           const marineBoard = isMarineBoardItem(item);
           const isMarineMaterial = marineBoard || rawCfg.doorMaterial === 'marine';
           const cfg = {
             ...rawCfg,
             ...(isMarineMaterial ? {
               width: Math.max(1, Math.round(Number(rawCfg.width || 1))),
               height: Math.max(1, Math.round(Number(rawCfg.height || 1))),
             } : {}),
           } as any;
           const profileCfg = {
             ...cfg,
             holes: Array.isArray(cfg.holes)
               ? cfg.holes.map((hole: any) => ({
                 ...hole,
                 positionMm: hasHoleDimensions(hole) ? Number(hole.positionMm) : Math.round(Number(hole.positionMm || 0)),
               }))
               : [],
           } as ProfileConfig;
           const profileColorName = isProfile ? profileSnapshotColorLabel(profileCfg, language) : '';

           // Correctly translate finish to Chinese terms as requested
           const finishLabel = isProfile ? profileSnapshotFinishLabel(profileCfg, language) : '';

           // Cut-only profiles never reach this point (see cardDisplayCart).
           return (
           <div key={idx} data-pdf-block className="break-inside-avoid border-2 border-slate-900 rounded-xl overflow-hidden bg-white shadow-sm">
             <div className="bg-slate-900 text-white px-5 py-3 flex justify-between items-center">
                <div className="flex items-center gap-3">
                   <SheetBadge
                     size={32}
                     tone="light"
                     label={String(idx + 1)}
                     fontSize={String(idx + 1).length > 1 ? 17 : 20}
                   />
                   <span className="font-black text-xl tracking-tight">
                     {sheetText(
                       isAccessory
                         ? getAccessoryCartDisplayTitle(item, language)
                         : cfg.cabinetDoor
                           ? `${item.product.name[language]} · ${doorOverlayShortText(cfg.doorOverlay)}`
                           : item.product.name[language],
                       showComponentPrice,
                     )}
                   </span>
                </div>
                <div className="flex items-center gap-6">
                  <div className="bg-white/20 px-3 py-1 rounded font-bold uppercase text-xs">{t.quantity}: {isAccessory ? (getAccessoryMainLines(cfg).reduce((sum: number, l: any) => sum + Number(l?.quantity || 0), 0) || Number(cfg?.totalQuantity || item.quantity)) : item.quantity}</div>
                  {showComponentPrice && <div className="font-black text-xl">{currency}{item.totalPrice.toFixed(isAccessory ? 2 : 1)}</div>}
                </div>
             </div>

             <div className="p-6 factory-card-body">
               {!isProfile && cfg.surfaceProcess && <p className="mb-4 text-sm font-bold text-slate-700">{productSnapshotProcessLabel(cfg, language, item.product.type === ProductType.FRAME && cfg.frameType === 'aluminum')}</p>}
               {isProfile ? (
                 <div className="space-y-8 factory-card-stack">
                    {/* Specs Information */}
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                       <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest border-b border-slate-200 pb-2 mb-3">{t.specs}</h4>
                       <div className="grid grid-cols-4 gap-4 text-xs">
                          <div className="flex flex-col"><span className="text-slate-400 mb-1">{t.model}</span><span className="font-black">{getProfileModelLabel(profileCfg.variantId, language)}</span></div>
                          <div className="flex flex-col"><span className="text-slate-400 mb-1">{t.length}</span><span className="font-black">{profileCfg.length}mm</span></div>
                          <div className="flex flex-col"><span className="text-slate-400 mb-1">{t.color}</span><span className="font-black">{profileColorName}</span></div>
                          <div className="flex flex-col"><span className="text-slate-400 mb-1">{t.finish}</span><span className="font-black">{finishLabel}</span></div>
                       </div>
                       {profileCfg.aPillarMilling && (
                         <p className="mt-3 text-xs font-bold leading-relaxed text-blue-800" data-testid="factory-a-pillar-summary">
                           {describeAPillarMilling(profileCfg.variantId || '', profileCfg.length, profileCfg.aPillarMilling, language, showComponentPrice)}
                         </p>
                       )}
                    </div>

                    {/* All-Sides Visualization */}
                    {(() => {
                      const itemHasTap = !!(profileCfg.tapping?.left?.some(Boolean) || profileCfg.tapping?.right?.some(Boolean));
                      const itemHasDrill = Array.isArray(profileCfg.holes) && profileCfg.holes.length > 0;
                      const itemHasMiterInner = !!(profileCfg.miterCut?.left?.enabled || profileCfg.miterCut?.right?.enabled);
                      let itemProcessingState2: 'raw' | 'tap' | 'drill' | 'miter' = 'raw';
                      if (itemHasDrill) itemProcessingState2 = 'drill';
                      else if (itemHasMiterInner) itemProcessingState2 = 'miter';
                      else if (itemHasTap && ['2040', '3060', '3060-N1-60', '2040-N1-20', '2040-N1-40', '2047', '2060', '20100', '4080'].includes(String(profileCfg.variantId))) itemProcessingState2 = 'tap';

                      // For miter cut, determine which sides to show based on cut face (AC/BD)
                      let sidesToShow: ProfileSide[] = [];
                      if (itemProcessingState2 === 'raw') {
                        sidesToShow = [];
                      } else if (itemProcessingState2 === 'tap') {
                        sidesToShow = ['B'];
                      } else if (itemProcessingState2 === 'drill') {
                        sidesToShow = ['A', 'B', 'C', 'D'];
                      } else if (itemProcessingState2 === 'miter') {
                        // Show sides relevant to each miter cut's face
                        const miterSides = new Set<ProfileSide>();
                        if (profileCfg.miterCut?.left?.enabled) {
                          const s = profileCfg.miterCut.left.side || 'AC';
                          if (s === 'AC') { miterSides.add('A'); miterSides.add('C'); }
                          else { miterSides.add('B'); miterSides.add('D'); }
                        }
                        if (profileCfg.miterCut?.right?.enabled) {
                          const s = profileCfg.miterCut.right.side || 'AC';
                          if (s === 'AC') { miterSides.add('A'); miterSides.add('C'); }
                          else { miterSides.add('B'); miterSides.add('D'); }
                        }
                        // Deduplicate and order
                        const order: ProfileSide[] = ['A', 'B', 'C', 'D'];
                        sidesToShow = order.filter(s => miterSides.has(s));
                      }

                      // If miter is combined with drill, ensure all sides
                      if (itemHasDrill && itemHasMiterInner) {
                        sidesToShow = ['A', 'B', 'C', 'D'];
                      }
                      const milling = getAPillarMillingLayout(profileCfg.variantId || '', profileCfg.length, profileCfg.aPillarMilling);
                      if (milling) sidesToShow = (['A', 'B', 'C', 'D'] as ProfileSide[]).filter(side => side === milling.face || sidesToShow.includes(side));

                      if (sidesToShow.length === 0) return null;

                      const previewLabel = milling ? `${t.preview} (${sidesToShow.join(' / ')})` : itemProcessingState2 === 'drill' ? `${t.preview} (All Sides)` :
                                           itemProcessingState2 === 'miter' ? `${t.preview} (${t.miterCutLabel || '45° Cut'})` :
                                           `${t.preview} (Side B)`;

                      return (
                        <div>
                          <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4">{previewLabel}</h4>
                          <div className="grid grid-cols-1 gap-4">
                            {sidesToShow.map(side => (
                              <div key={side} data-pdf-keep-together className="flex gap-4 items-center" style={{ breakInside: 'avoid' }}>
                                {/* Same reason as the header number badge: the letter is
                                    drawn as SVG text so the image-PDF export keeps it
                                    centered inside the square. */}
                                <SheetBadge size={40} tone="dark" label={side} fontSize={20} />
                                <div className="flex-1 bg-slate-50 border border-slate-200 rounded-xl p-3 overflow-visible">
                                  <ProfileVisualizer language={language} config={profileCfg} selectedSide={side} onSideChange={() => {}} interactive={false} tapLabel={t.tapAction} showSideSelector={false} modelLabel={getProfileModelLabel(profileCfg.variantId, language)} />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Miter Cut Details – hidden per request */}

                    {/* Drilling Spreadsheet */}
                    {profileCfg.holes.length > 0 ? (
                      <div>
                        <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2 flex justify-between">
                           <span>{t.drillingInstr}</span>
                           <span className="text-[10px] lowercase text-slate-300 font-normal">total: {profileCfg.holes.length} holes</span>
                        </h4>
                        <table className="w-full text-left text-[10px] border-collapse">
                           <thead>
                             <tr className="bg-slate-100">
                               <th className="p-2 border border-slate-200">#</th>
                               <th className="p-2 border border-slate-200">{t.side}（入口 → 出口）</th>
                               <th className="p-2 border border-slate-200">{t.position} (mm)</th>
                               <th className="p-2 border border-slate-200">{t.holeType}</th>
                               <th className="p-2 border border-slate-200">物理槽 ID</th>
                             </tr>
                           </thead>
                           <tbody>
                             {profileCfg.holes.map((hole, hIdx) => (
                               <tr key={hole.id} className="hover:bg-slate-50">
                                 <td className="p-2 border border-slate-100 font-bold">{hIdx + 1}</td>
                                 <td className="p-2 border border-slate-100 font-black">
                                   {describeHolePassage(hole, profileCfg.variantId || '2020', language)}
                                 </td>
                                 <td className="p-2 border border-slate-100 font-black text-blue-600">
                                   {hasHoleDimensions(hole)
                                     ? <>{language === 'cn' ? '距左端' : language === 'jp' ? '左端' : 'Left'} {hole.positionMm}<br />
                                         {language === 'cn' ? '距右端' : language === 'jp' ? '右端' : 'Right'} {Number((profileCfg.length - hole.positionMm).toFixed(6))}</>
                                     : hole.positionMm}
                                 </td>
                                 <td className="p-2 border border-slate-100">
                                   {hole.type === 'custom' ? null : hole.type === 'countersunk'
                                     ? t.typeCountersunk
                                     : hole.type === 'threaded'
                                       ? `${t.typeThreaded || '螺纹孔'}${hole.threadSize ? ` (${hole.threadSize})` : ''}`
                                       : t.typeThrough}
                                   {hasHoleDimensions(hole) && <p className="font-bold" data-testid="factory-hole-dimensions">{describeCustomHole(hole, language)}</p>}
                                 </td>
                                 <td className="p-2 border border-slate-100">
                                   {hole.offsetMm != null ? '—' : 'P' + (getHolePhysicalGrooveIndex(hole, profileCfg.variantId || '2020') + 1)}
                                 </td>
                               </tr>
                             ))}
                           </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="text-[10px] text-slate-400 italic bg-slate-50 p-2 rounded border border-dashed border-slate-200 text-center uppercase tracking-widest">
                        {profileCfg.aPillarMilling
                          ? language === 'cn' ? '无额外钻孔（A柱铣槽见上图）' : language === 'jp' ? '追加の穴あけなし（A柱長穴は上図参照）' : 'No additional drilled holes (A-pillar slots shown above)'
                          : t.noDrilling}
                      </div>
                    )}
                 </div>
               ) : isStorefrontSku ? (
                <div className="space-y-3">
                  {(() => {
                    const labels = Array.isArray(cfg?.optionLabels) ? cfg.optionLabels : [];
                    const specText = labels.map((label: any) => label?.[language]).filter(Boolean).join(' / ')
                      || (cfg?.specText ? cfg.specText[language] : '-');
                    const unitPrice = Number(cfg?.unitPrice || (item.totalPrice / Math.max(1, item.quantity)));
                    return (
                      <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                        <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest border-b border-slate-200 pb-2 mb-3">
                          {language === 'cn' ? '外购件（不加工）' : language === 'jp' ? '外注品（加工なし）' : 'Purchased item (no machining)'}
                        </h4>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                          <div><span className="text-slate-400">{language === 'cn' ? '规格' : language === 'jp' ? '仕様' : 'Option'}:</span> <span className="font-black">{sheetText(specText, showComponentPrice)}</span></div>
                          {showComponentPrice && <div><span className="text-slate-400">{language === 'cn' ? '单价' : language === 'jp' ? '単価' : 'Unit'}:</span> <span className="font-black">{currency}{unitPrice.toFixed(2)}</span></div>}
                          <div><span className="text-slate-400">{language === 'cn' ? '数量' : language === 'jp' ? '数量' : 'Qty'}:</span> <span className="font-black">{item.quantity}</span></div>
                          {showComponentPrice && <div><span className="text-slate-400">{language === 'cn' ? '小计' : language === 'jp' ? '小計' : 'Subtotal'}:</span> <span className="font-black">{currency}{item.totalPrice.toFixed(2)}</span></div>}
                        </div>
                      </div>
                    );
                  })()}
                </div>
               ) : isAccessory ? (
                <div className="space-y-4">
                  {(() => {
                    const lines = Array.isArray(cfg?.lines) ? cfg.lines : [];
                    const selectedLines = lines.filter((line: any) => Number(line?.quantity || 0) > 0);
                    const fitModel = getProfileModelLabel(cfg?.profileSize || cfg?.size || cfg?.variantId, language);
                    const rawColorMode = String(cfg?.colorMode || '').toLowerCase();
                    const selectedAccessoryColorName = profileSnapshotColorLabel(cfg, language);
                    const colorModeText = rawColorMode === 'natural'
                      ? (language === 'cn' ? '银白' : language === 'jp' ? 'シルバーホワイト' : 'Silver White')
                      : rawColorMode === 'colored'
                        ? (selectedAccessoryColorName || (language === 'cn' ? '彩色' : language === 'jp' ? 'カラー' : 'Colored'))
                        : (cfg?.colorMode || '-');
                    const totalQty = Number(cfg?.totalQuantity || 0);
                    const pendingSource = cfg?.priceStatus === 'pending'
                      || (cfg?.importedSourcePart && selectedLines.length > 0 && selectedLines.every((line: any) => Number(line.subtotal || 0) === 0));
                    const showAccessorySwatch = rawColorMode === 'colored' && !!cfg?.colorId;
                    const accessorySwatchSrc = showAccessorySwatch ? (cfg.colorImageUrl || getColorSwatchPhotoSrc(String(cfg.colorId), cfg.anodizedFinish)) : '';

                    return (
                      <>
                        {pendingSource && <p className="text-xs font-bold text-amber-800">
                          {showComponentPrice
                            ? { cn: '未识别/未定价部件：保留在生产清单中，暂按 ¥0 计价，规格及价格待核实。', jp: '未確認部品：製造明細に記載し、暫定価格は ¥0。仕様・価格は要確認。', en: 'Unidentified/unpriced parts are included at ¥0 pending specification and price confirmation.' }[language]
                            : { cn: '未确认部件，请在生产前核实规格。', jp: '未確認部品です。製造前に仕様をご確認ください。', en: 'Verify this part’s specifications before production.' }[language]}
                        </p>}
                        <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                          <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest border-b border-slate-200 pb-2 mb-3">{t.specs}</h4>
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                            <div><span className="text-slate-400">{language === 'cn' ? '适配型号' : language === 'jp' ? '適合型番' : 'Fit Model'}:</span> <span className="font-black">{fitModel}</span></div>
                            <div><span className="text-slate-400">{language === 'cn' ? '颜色' : language === 'jp' ? '色' : 'Color'}:</span> <span className="font-black">{colorModeText}</span></div>
                            <div><span className="text-slate-400">{language === 'cn' ? '总数量' : language === 'jp' ? '総数量' : 'Total Qty'}:</span> <span className="font-black">{totalQty}</span></div>
                            {showComponentPrice && <div><span className="text-slate-400">{language === 'cn' ? '小计' : language === 'jp' ? '小計' : 'Subtotal'}:</span> <span className="font-black">{currency}{Number(cfg?.unitTotal || item.totalPrice || 0).toFixed(2)}</span></div>}
                          </div>
                        </div>

                        <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-3">
                          <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest border-b border-slate-200 pb-2">
                            {language === 'cn' ? '主配件与配套紧固件明细' : language === 'jp' ? '主部品・付属金具明細' : 'Accessory & Paired Hardware Details'}
                          </h4>
                          {selectedLines.length === 0 ? (
                            <div className="text-xs text-slate-500">-</div>
                          ) : (() => {
                            const primaryAccessoryLines = selectedLines.filter((l: any) => !l?.kitRole);
                            const pairedFastenerLines = selectedLines.filter((l: any) => Boolean(l?.kitRole));
                            const renderAccessoryDetailCard = (line: any, lineIdx: number, isKitSubline = false) => {
                              const code = String(line?.code || '');
                              const imageKey = String(line?.imageKey || line?.id || code || '');
                              const imgSrc = ACCESSORY_CODE_IMAGE_MAP[imageKey] || ACCESSORY_CODE_IMAGE_MAP[code] || '';
                              const lineName = sheetText(line?.name, showComponentPrice) || `#${code || lineIdx + 1}`;
                              // Unmarked kit hardware and natural-only / unpaintedOnly SKUs do not inherit the main part's coating.
                              const unpainted = naturalOnlyAccessories.has(line.catalogKey || line.id)
                                || (line.kitRole && !line.surfaceProcess) || line.colorId === 'natural';
                              const coating = line.kitRole || (line.colorId && line.colorId !== cfg.colorId)
                                ? line : { ...cfg, ...line };
                              const lineFinish = unpainted
                                ? (language === 'cn' ? '原色 · 不上漆' : language === 'jp' ? '原色・無塗装' : 'Natural · unpainted')
                                : [profileSnapshotColorLabel(coating, language), productSnapshotProcessLabel(coating, language)]
                                  .filter(label => label && label !== '-').join(' · ');
                              const qty = Number(line?.quantity || 0);
                              const subtotal = Number(line?.subtotal || 0);
                              const roleBadge = isKitSubline
                                ? isEndCapScrewLine(line)
                                  ? { cn: '端盖随件', jp: 'キャップ付属', en: 'With end cap' }[language]
                                  : line.kitRole === 'nut'
                                  ? (language === 'cn' ? '配套隐藏螺母' : 'Paired T-Nut')
                                  : line.kitRole === 'self_tap'
                                    ? (language === 'cn' ? '配套隐藏螺丝' : 'Paired Hidden Screw')
                                    : (language === 'cn' ? '配套外露螺丝' : 'Paired Screw')
                                : null;

                              return (
                                <div
                                  key={`acc-line-${imageKey || code}-${lineIdx}`}
                                  className={`border rounded-xl p-3 flex gap-3 items-center ${
                                    isKitSubline
                                      ? 'border-emerald-200 bg-emerald-50/30'
                                      : 'border-slate-200 bg-white'
                                  }`}
                                >
                                  <div className="w-16 h-14 rounded-lg border border-slate-200 bg-white overflow-hidden relative shrink-0">
                                    <img
                                      src={sheetImage(imgSrc)}
                                      alt={lineName}
                                      className="w-full h-full object-contain"
                                      onError={(e) => {
                                        e.currentTarget.style.display = 'none';
                                        const placeholder = e.currentTarget.nextElementSibling as HTMLElement | null;
                                        if (placeholder) placeholder.style.display = 'flex';
                                      }}
                                    />
                                    <div className="absolute inset-0 hidden items-center justify-center text-[10px] font-bold text-slate-400 bg-slate-50">IMG #{imageKey || code || lineIdx + 1}</div>
                                  </div>
                                  <div className="min-w-0 flex-1 text-xs">
                                    {roleBadge && (
                                      <span className="mb-0.5 inline-block rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-black text-emerald-800">
                                        └ {roleBadge}
                                      </span>
                                    )}
                                    <div className="font-black text-slate-800 whitespace-normal break-words leading-snug" title={lineName}>{lineName}</div>
                                    {lineFinish && <div className="font-bold text-cyan-800">{lineFinish}</div>}
                                    <div className="text-slate-500">{language === 'cn' ? '数量' : language === 'jp' ? '数量' : 'Qty'}: {qty}{['diy-12mm-board-shelf-support', 'diy-18mm-board-shelf-support'].includes(line.id) && <>
                                      {language === 'cn' ? ' 套' : language === 'jp' ? ' セット' : ' kits'}
                                      {showComponentPrice && <> · {currency}{Number(line.unitPrice ?? subtotal / qty).toFixed(2)}{language === 'cn' ? '/套' : language === 'jp' ? '/セット' : '/kit'}</>}
                                    </>}</div>
                                    {showComponentPrice && <div className="text-slate-700 font-bold">{language === 'cn' ? '小计' : language === 'jp' ? '小計' : 'Subtotal'}: {currency}{subtotal.toFixed(2)}</div>}
                                  </div>
                                </div>
                              );
                            };

                            return (
                              <div className="space-y-3">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                  {primaryAccessoryLines.map((line: any, idx: number) => renderAccessoryDetailCard(line, idx, false))}
                                  {showAccessorySwatch && accessorySwatchSrc && (
                                    <div className="border border-slate-200 rounded-xl bg-white p-3 flex gap-3 items-center">
                                      <div className="w-16 h-14 rounded-lg border border-slate-200 bg-slate-50 overflow-hidden relative shrink-0">
                                        <img
                                          src={sheetImage(accessorySwatchSrc)}
                                          alt={String(selectedAccessoryColorName || cfg?.colorId || 'swatch')}
                                          className="w-full h-full object-contain"
                                          onError={(e) => {
                                            e.currentTarget.style.display = 'none';
                                            const placeholder = e.currentTarget.nextElementSibling as HTMLElement | null;
                                            if (placeholder) placeholder.style.display = 'flex';
                                          }}
                                        />
                                        <div className="absolute inset-0 hidden items-center justify-center text-[10px] font-bold text-slate-400 bg-slate-50">
                                          {language === 'cn' ? '色板缺失' : language === 'jp' ? '色見本なし' : 'No Swatch'}
                                        </div>
                                      </div>
                                      <div className="min-w-0 flex-1 text-xs">
                                        <div className="text-[10px] font-bold text-slate-400">{language === 'cn' ? '主配件色卡参照' : 'Color Swatch'}</div>
                                        <div className="font-black text-slate-800 whitespace-normal break-words leading-snug">{selectedAccessoryColorName || String(cfg?.colorId || '-')}</div>
                                      </div>
                                    </div>
                                  )}
                                </div>

                                {pairedFastenerLines.length > 0 && (
                                  <div className="ml-2 border-l-4 border-emerald-500 pl-3 space-y-2">
                                    <div className="text-[11px] font-black text-emerald-800">
                                      {language === 'cn'
                                        ? '└ 本项自动配套螺丝与螺母（与上方配件配套安装）：'
                                        : language === 'jp'
                                          ? '└ 上記部品の対応ねじ・ナット：'
                                          : '└ Paired installation screws & T-nuts for this accessory:'}
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                      {pairedFastenerLines.map((line: any, idx: number) =>
                                        renderAccessoryDetailCard(line, primaryAccessoryLines.length + idx, true),
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      </>
                    );
                  })()}
                </div>
               ) : (
                <div className="space-y-4">
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                    <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest border-b border-slate-200 pb-2 mb-3">{t.specs}</h4>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                      {item.product.type === ProductType.FRAME ? <>
                        <div className="col-span-2 md:col-span-3"><FrameSimulationDetails config={cfg} language={language} production/></div>
                        <div>{language === 'cn' ? '相框类型' : language === 'jp' ? '額縁の種類' : 'Frame type'}: <strong>{frameTypeName(cfg.frameType || '', language) || (language === 'cn' ? '未记录，待确认' : 'Not recorded')}</strong></div>
                        <div>{cfg.dimensionBasis === 'outer' ? (language === 'cn' ? '外宽（外径）' : 'Outer width') : (language === 'cn' ? '内宽（内径）' : 'Inner width')}: <strong>{cfg.width ?? cfg.innerWidth ?? '-'}mm</strong></div>
                        <div>{cfg.dimensionBasis === 'outer' ? (language === 'cn' ? '外高（外径）' : 'Outer height') : (language === 'cn' ? '内高（内径）' : 'Inner height')}: <strong>{cfg.height ?? cfg.innerHeight ?? '-'}mm</strong></div>
                      </> : <>
                      <div><span className="text-slate-400">{language === 'cn' ? '厚度' : language === 'jp' ? '厚さ' : 'Thickness'}:</span> <span className="font-black">{cfg.doorPanelType === 'pegboard' ? '金属洞洞板门 · ' : cfg.doorPanelType === 'plate' ? '金属板门 · ' : ''}{item.product.type !== ProductType.PEGBOARD && cfg.boardMaterial === 'iron' ? '镀锌板 / Galvanized steel · ' : ''}{cfg.thickness ?? '-'}mm</span></div>
                      <div><span className="text-slate-400">{language === 'cn' ? '宽' : language === 'jp' ? '幅' : 'Width'}:</span> <span className="font-black">{cfg.width ?? '-'}mm</span></div>
                      <div><span className="text-slate-400">{language === 'cn' ? '高' : language === 'jp' ? '高さ' : 'Height'}:</span> <span className="font-black">{cfg.height ?? '-'}mm</span></div>
                      </>}
                      <div><span className="text-slate-400">{language === 'cn' ? '颜色' : language === 'jp' ? '色' : 'Color'}:</span> <span className="font-black">{resolveBoardColorLabel(cfg, language, isMarineMaterial)}</span></div>
                      {cfg.cabinetDoor && (
                        <>
                          <div><span className="text-slate-400">{language === 'cn' ? '柜门材料' : language === 'jp' ? '扉材質' : 'Door Material'}:</span> <span className="font-black">{cfg.doorMaterial === 'marine' ? (language === 'cn' ? '海洋板门' : language === 'jp' ? 'マリンボード扉' : 'Marine-board door') : cfg.doorMaterial === 'pegboard' ? (language === 'cn' ? '铝洞洞板门' : language === 'jp' ? 'アルミペグボード扉' : 'Aluminum pegboard door') : (language === 'cn' ? '铝柜门' : language === 'jp' ? 'アルミ扉' : 'Aluminum door')}</span></div>
                          <div><span className="text-slate-400">{language === 'cn' ? '覆盖方式' : language === 'jp' ? 'かぶせ方式' : 'Overlay'}:</span> <span className="font-black text-indigo-900">{doorOverlayDetailText(cfg.doorOverlay)}</span></div>
                          <div><span className="text-slate-400">{language === 'cn' ? '门扇形式' : language === 'jp' ? '扉形式' : 'Leaf Type'}:</span> <span className="font-black">{cfg.doorLeafMode === 'double' ? (cfg.doorPairSide === 'right' ? (language === 'cn' ? '对开右扇' : language === 'jp' ? '両開き右扉' : 'Right pair leaf') : (language === 'cn' ? '对开左扇' : language === 'jp' ? '両開き左扉' : 'Left pair leaf')) : (language === 'cn' ? '单开门' : language === 'jp' ? '片開き扉' : 'Single leaf')}</span></div>
                          <div><span className="text-slate-400">{language === 'cn' ? '开门方向' : language === 'jp' ? '開き方向' : 'Opening'}:</span> <span className="font-black">{cfg.openingSide === 'right' ? (language === 'cn' ? '右开' : language === 'jp' ? '右開き' : 'Right') : (language === 'cn' ? '左开' : language === 'jp' ? '左開き' : 'Left')}</span></div>
                          {((Array.isArray(cfg.doorLocations) && cfg.doorLocations.length > 0) || cfg.doorLocation) && (
                            <div className="col-span-2 md:col-span-3 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-indigo-950">
                              <span className="font-bold text-indigo-700">{language === 'cn' ? '对应门扇位置' : language === 'jp' ? '対応する扉位置' : 'Door Position(s)'}: </span>
                              <span className="font-black">
                                {(Array.isArray(cfg.doorLocations) && cfg.doorLocations.length ? cfg.doorLocations : [cfg.doorLocation])
                                  .map((loc: any) => `${loc?.locationLabel?.[language] || loc?.locationLabel?.cn || ''}【${doorOverlayShortText(cfg.doorOverlay)}】`)
                                  .join(language === 'en' ? '; ' : '；')}
                              </span>
                            </div>
                          )}
                        </>
                      )}
                      {isPegboardPart(item) && <>
                        <div><span className="text-slate-400">{language === 'cn' ? '材质' : language === 'jp' ? '材質' : 'Material'}:</span> <span className="font-black">{pegboardMaterialLabel(item, language)}</span></div>
                        {isPegboardDoor(item) && <div><span className="text-slate-400">{{cn: '面板厚度', jp: '面板厚さ', en: 'Panel thickness'}[language]}</span> <span className="font-black">{cartPegboardSpec(item).thickness} mm</span></div>}
                        <div><span className="text-slate-400">{language === 'cn' ? '孔型' : language === 'jp' ? '穴形状' : 'Hole Pattern'}:</span> <span className="font-black">{pegboardHoleLabel(item, language)}</span></div>
                        <div className="col-span-2 font-black">{pegMountLabel(cartPegboardSpec(item).mount, language)}</div>
                      </>}
                      {marineBoard && (
                        <div><span className="text-slate-400">{language === 'cn' ? '海洋板规格' : language === 'jp' ? '海洋板仕様' : 'Marine Spec'}:</span> <span className="font-black">{cfg.marineSpecName || (cfg.marineSpecId === 'marine_bbb_plain' ? (language === 'cn' ? 'BBB素板' : language === 'jp' ? 'BBB素板' : 'BBB plain board') : (language === 'cn' ? 'BBB两面UV清漆+覆膜' : language === 'jp' ? 'BBB両面UVクリア+フィルム' : 'BBB double-side UV varnish + film'))}</span></div>
                      )}
                      {showComponentPrice && <div><span className="text-slate-400">{language === 'cn' ? '单价' : language === 'jp' ? '単価' : 'Unit Price'}:</span> <span className="font-black">{currency}{Number(cfg.unitPrice || (item.totalPrice / Math.max(1, item.quantity))).toFixed(1)}</span></div>}
                      <div><span className="text-slate-400">{language === 'cn' ? '面积' : language === 'jp' ? '面積' : 'Area'}:</span> <span className="font-black">{Number(cfg.areaSqm || 0).toFixed(3)}㎡</span></div>
                    </div>
                    {consolidateFactoryPanelRemarks([
                      cfg.remark,
                      ...(Array.isArray(cfg.remarks) ? cfg.remarks : []),
                    ]).map(note => <div key={note} className="mt-2 whitespace-pre-wrap break-words text-xs font-bold text-slate-800">
                        {language === 'cn' ? '备注' : language === 'jp' ? '備考' : 'Note'}：{sheetText(note, showComponentPrice)}
                      </div>)}
                    {cfg.openingSide && (
                      <div className="mt-3 text-xs font-bold text-slate-700">
                        {language === 'cn' ? '备注' : language === 'jp' ? '備考' : 'Note'}：
                        {language === 'cn'
                          ? `配【${doorOverlayDetailText(cfg.doorOverlay)}】${cfg.hingeCount || (Array.isArray(cfg.hingePositions) ? cfg.hingePositions.length : 0)} 个（${cfg.openingSide === 'right' ? '右开' : '左开'}）。上铰链离上端 ${Number(cfg.topHingeOffset ?? 100).toFixed(0)}mm，下铰链离下端 ${Number(cfg.bottomHingeOffset ?? 100).toFixed(0)}mm；铰链间距：${Array.isArray(cfg.hingeGaps) && cfg.hingeGaps.length ? cfg.hingeGaps.map((x: number) => `${Number(x).toFixed(0)}mm`).join(' / ') : '-'}。`
                          : language === 'jp'
                            ? `【${doorOverlayDetailText(cfg.doorOverlay)}】${cfg.hingeCount || (Array.isArray(cfg.hingePositions) ? cfg.hingePositions.length : 0)}個（${cfg.openingSide === 'right' ? '右開き' : '左開き'}）。上端距離 ${Number(cfg.topHingeOffset ?? 100).toFixed(0)}mm、下端距離 ${Number(cfg.bottomHingeOffset ?? 100).toFixed(0)}mm；間隔: ${Array.isArray(cfg.hingeGaps) && cfg.hingeGaps.length ? cfg.hingeGaps.map((x: number) => `${Number(x).toFixed(0)}mm`).join(' / ') : '-'}`
                            : `${doorOverlayDetailText(cfg.doorOverlay)} × ${cfg.hingeCount || (Array.isArray(cfg.hingePositions) ? cfg.hingePositions.length : 0)} (${cfg.openingSide === 'right' ? 'right open' : 'left open'}). Top offset ${Number(cfg.topHingeOffset ?? 100).toFixed(0)}mm, bottom offset ${Number(cfg.bottomHingeOffset ?? 100).toFixed(0)}mm; spacing: ${Array.isArray(cfg.hingeGaps) && cfg.hingeGaps.length ? cfg.hingeGaps.map((x: number) => `${Number(x).toFixed(0)}mm`).join(' / ') : '-'}.`}
                      </div>
                    )}
                    {(() => {
                      const showSwatch = !!cfg?.colorId && (String(cfg.colorId) !== 'natural' || isMarineMaterial);
                      const swatchSrc = showSwatch
                        ? (cfg.colorImageUrl || (String(cfg.colorId) === 'wood_natural' || (isMarineMaterial && String(cfg.colorId) === 'natural')
                          ? '/images/color_wood_natural.svg'
                          : getColorSwatchPhotoSrc(String(cfg.colorId), cfg.anodizedFinish)))
                        : '';
                      return showSwatch && swatchSrc ? (
                        <div className="mt-3">
                          <div className="w-36 h-24 rounded-lg border border-slate-200 bg-white overflow-hidden relative">
                            <img
                              src={sheetImage(swatchSrc)}
                              alt={String(cfg?.colorName || cfg?.colorId || 'swatch')}
                              className="w-full h-full object-contain"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                                const placeholder = e.currentTarget.nextElementSibling as HTMLElement | null;
                                if (placeholder) placeholder.style.display = 'flex';
                              }}
                            />
                            <div className="absolute inset-0 hidden items-center justify-center text-[10px] font-bold text-slate-400 bg-slate-50">
                              {language === 'cn' ? '色板缺失' : language === 'jp' ? '色見本なし' : 'No Swatch'}
                            </div>
                          </div>
                        </div>
                      ) : null;
                    })()}
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                    <CartBoardDiagram item={item} language={language} />
                  </div>
                </div>
               )}
             </div>
           </div>
        )})}
      </div>

      {/* Totals */}
      {showPrice && (
        <div data-pdf-block className="mt-12 border-t-4 border-slate-900 pt-8 pb-3 flex justify-between items-start gap-8">
           <div className="flex-1" />

           <div className="w-80 space-y-3 text-right">
             <div className="flex justify-between text-slate-500 text-xs"><span>{t.total}:</span><span className="font-bold text-slate-800">{currency}{baseTotal.toFixed(2)}</span></div>
             <div className="flex justify-between text-slate-500 text-xs">
               <span>{t.shippingFee}{shippingLabel ? ` (${shippingLabel})` : ''}:</span>
               <span className="font-bold text-slate-800">{currency}{shippingFee.toFixed(1)}</span>
             </div>
             {effectiveInclude304Screws && screwPlan.totalRecommendedScrewCount > 0 && (
               <div className="flex justify-between text-slate-500 text-xs">
                 <span>304螺丝及弹性配件费（总孔{screwPlan.totalHoles}）:</span>
                 <span className="font-bold text-slate-800">{currency}{screwPlan.totalFee.toFixed(1)}</span>
               </div>
             )}
             {labelFee > 0 && (
               <div className="flex justify-between text-slate-500 text-xs">
                 <span>贴标签服务费（{labelProfileCount}根）:</span>
                 <span className="font-bold text-slate-800">{currency}{labelFee.toFixed(1)}</span>
               </div>
             )}
             {normalizedInvoice !== 'none' && (
               <div className="text-xs text-slate-500 space-y-1">
                 <div className="flex justify-between"><span>{invoiceLabel(normalizedInvoice, language)}:</span><span className="font-bold text-slate-800">{currency}{invoiceFee.toFixed(2)}</span></div>
                 {invoiceInfo?.title && <div>抬头：{invoiceInfo.title}</div>}
                 {invoiceInfo?.tax_number && <div>税号：{invoiceInfo.tax_number}</div>}
                 {invoiceInfo?.email && <div>邮箱：{invoiceInfo.email}</div>}
               </div>
             )}
             {(passedOverlengthFee ?? 0) > 0 && (
               <div className="flex justify-between text-amber-600 text-xs"><span>{t.overlengthFee} (含):</span><span className="font-bold">+{currency}{passedOverlengthFee!.toFixed(0)}</span></div>
             )}
             {difference !== 0 && <div className="flex justify-between text-amber-700 text-xs">
               <span>{{cn:'订单与明细差额（待核对）', en:'Order difference (verify)', jp:'注文差額（要確認）'}[language]}</span>
               <span>{currency}{difference.toFixed(2)}</span>
             </div>}
             <div className="flex justify-between text-3xl font-black pt-4 border-t border-slate-100 text-blue-600">
               <span>{t.total}</span>
               <span>{currency}{finalTotal.toFixed(2)}</span>
             </div>
           </div>
        </div>
      )}

      {/* Payment QR Codes */}
      {showPrice && (
        <div data-pdf-block data-pdf-keep-together className="break-inside-avoid border-t-2 border-slate-200 pt-6 mt-8">
          <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4">付款方式</h4>
          <div className="grid grid-cols-3 gap-4">
            {/* Alipay */}
            <div className="text-center space-y-2 p-3 bg-blue-50 rounded-xl border border-blue-200">
              <div className="text-xs font-bold text-slate-900">{t.alipayPayment}</div>
              <div className="flex justify-center">
                <img src="images/alipay-qr.jpg" alt="Alipay" className="w-24 h-24 rounded-lg border border-slate-200" />
              </div>
              <p className="text-[9px] text-slate-500 leading-tight">{t.alipayInstructions}</p>
              <p className="text-[9px] font-bold text-slate-700">上海暖橙黄信息科技有限公司</p>
            </div>
            {/* WeChat Pay */}
            <div className="text-center space-y-2 p-3 bg-green-50 rounded-xl border border-green-200">
              <div className="text-xs font-bold text-slate-900">{t.wechatPayment}</div>
              <div className="flex justify-center">
                <img src="images/wechatpay-qr.png" alt="WeChat Pay" className="w-24 h-24 rounded-lg border border-slate-200" />
              </div>
              <p className="text-[9px] text-slate-500 leading-tight">{t.wechatInstructions}</p>
              <p className="text-[9px] font-bold text-slate-700">{t.wechatPhone}</p>
            </div>
            {/* After-sales WeChat */}
            <div className="text-center space-y-2 p-3 bg-green-50 rounded-xl border border-green-200">
              <div className="text-xs font-bold text-slate-900">{t.afterpay}</div>
              <div className="flex justify-center">
                <img src="images/wechat-qr.jpg" alt="WeChat" className="w-24 h-24 rounded-lg border border-slate-200" />
              </div>
              <p className="text-[9px] text-slate-500 leading-tight">{t.afterpayinstructions}</p>
            </div>
          </div>
        </div>
      )}

      <div data-pdf-block className="mt-auto pt-4 pb-2 text-center text-[10px] leading-4 text-slate-400 uppercase tracking-widest font-bold">
         {t.generatedBy} · {dateStr} · {orderRef}
      </div>
    </div>
  );
};

export default FactorySheet;
