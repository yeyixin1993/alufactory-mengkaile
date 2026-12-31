import {
  ACCESSORY_CODE_IMAGE_MAP,
  ACCESSORY_ROWS,
  ACCESSORY_UNIVERSAL_SERIES,
  getAccessoryRowSeriesLabel,
  type AccessoryColorMode,
  type AccessoryRow,
} from '../data/accessoryCatalog';
import {
  canAnodizeAccessorySelection,
  clearProductSurface,
  type ProductSurfaceKind,
  type ProductSurfaceSelection,
} from '../data/productSurfaceProcesses';
import { PROFILE_COLORS } from '../constants';
import { ProductType, type CartItem, type Language, type Product } from '../types';
import { buildAccessoryKitLines, getAccessoryKit, isEndCapAccessory, kitLinesTotal, roundKitMoney, type KitCustomization } from './accessoryKit';
import { isAccessoryBulkEligible } from './accessoryPricing';
import { normalizeAccessoryColorMode, resolveAccessoryUnitPrice } from './accessoryQuote';
import { findManualScrew, manualScrewLabel } from './designerManualScrews';

export const getAccessoryMainLines = (config: any): any[] => (
  (Array.isArray(config?.lines) ? config.lines : []).filter(
    (line: any) => line && !line.kitRole && Number(line.quantity || 0) > 0,
  )
);

export function resolveAccessoryCatalogRow(config: any, mainLine?: any): AccessoryRow | undefined {
  const line = mainLine || getAccessoryMainLines(config)[0];
  const rawSeries = String(line?.series || config?.profileSize || config?.size || '').trim();
  const normalizedSeries = rawSeries === '通用' || rawSeries.toLowerCase() === 'all series' || rawSeries === '共通'
    ? ACCESSORY_UNIVERSAL_SERIES
    : rawSeries;
  const candidates = [
    config?.accessoryRowKey,
    line?.catalogKey,
    line?.id,
    line?.id && normalizedSeries ? `${String(line.id).split('::')[0]}::${normalizedSeries}` : undefined,
    config?.catalogItemId && normalizedSeries ? `${config.catalogItemId}::${normalizedSeries}` : undefined,
  ].filter((value): value is string => typeof value === 'string' && value.length > 0);

  for (const key of candidates) {
    const found = ACCESSORY_ROWS.find((row) => row.key === key);
    if (found) return found;
  }
  return undefined;
}

export function getAccessorySurfaceKindForRow(row?: AccessoryRow): ProductSurfaceKind {
  if (!row || row.naturalOnly || row.unpaintedOnly) return 'accessory';
  return canAnodizeAccessorySelection([{
    code: row.defId,
    series: row.series,
    naturalOnly: row.naturalOnly,
    quantity: 1,
  }]) || canAnodizeAccessorySelection([{
    code: row.code,
    series: row.series,
    naturalOnly: row.naturalOnly,
    quantity: 1,
  }])
    ? 'anodizable_accessory'
    : 'accessory';
}

export function getAccessoryCartDisplayTitle(item: CartItem, language: Language): string {
  if (item.product.type !== ProductType.ACCESSORY) {
    return item.product.name[language];
  }
  const cfg: any = item.config || {};
  const mainLines = getAccessoryMainLines(cfg);
  if (mainLines.length === 1) {
    const mainLine = mainLines[0];
    const catalogRow = resolveAccessoryCatalogRow(cfg, mainLine);
    if (catalogRow && !catalogRow.designerInternalOnly) {
      const seriesLabel = getAccessoryRowSeriesLabel(catalogRow, language);
      const fitPrefix = language === 'cn' ? '适配型号' : language === 'jp' ? '対応型番' : 'Series';
      const manual = findManualScrew(cfg.manualScrewId);
      const title = manual
        ? `${manualScrewLabel(manual, language)} · ${{ cn: '手动添加', en: 'Manually added', jp: '手動追加' }[language]}`
        : catalogRow.name[language];
      const lengthSuffix = catalogRow.lengthPriced && Number(cfg.shaftLengthMm) > 0
        ? ` · ${Number(cfg.shaftLengthMm)}mm`
        : '';
      return `${title} · ${fitPrefix} ${seriesLabel}${lengthSuffix}`;
    }
    const rawName = String(mainLine?.name || '').trim();
    if (rawName) {
      const size = String(cfg.profileSize || cfg.size || '').trim();
      if (size && size !== 'universal' && size !== '通用' && size !== '-' && !rawName.includes(size)) {
        return `${rawName} · ${size}`;
      }
      return rawName;
    }
  }
  return item.product.name[language];
}

export interface BuildSingleAccessoryCartItemParams {
  id?: string;
  product: Product;
  row: AccessoryRow;
  quantity: number;
  colorMode: AccessoryColorMode;
  surface: ProductSurfaceSelection;
  kitEnabled?: boolean;
  kitCustomization?: KitCustomization;
  shaftLengthMm?: number;
  language: Language;
  membershipLevel?: unknown;
  extraConfig?: Record<string, any>;
}

export function buildSingleAccessoryCartItem({
  id,
  product,
  row,
  quantity,
  colorMode,
  surface,
  kitEnabled = true,
  kitCustomization,
  shaftLengthMm = 500,
  language,
  membershipLevel,
  extraConfig = {},
}: BuildSingleAccessoryCartItemParams): CartItem {
  const qty = Math.max(1, Math.round(Number(quantity) || 1));
  const lockedNatural = Boolean(row.naturalOnly || row.unpaintedOnly);
  const effectiveColorMode: AccessoryColorMode = lockedNatural ? 'natural' : normalizeAccessoryColorMode(colorMode);
  const isColored = effectiveColorMode === 'colored' && surface.colorId && surface.colorId !== 'natural';
  const effectiveMode: AccessoryColorMode = isColored ? 'colored' : 'natural';
  const unitPrice = resolveAccessoryUnitPrice(row, effectiveMode, qty, shaftLengthMm, membershipLevel);
  const isBulk = !row.naturalOnly && isAccessoryBulkEligible(qty, membershipLevel);
  const mainSubtotal = roundKitMoney(unitPrice * qty);

  const hasKitOption = Boolean(getAccessoryKit(row.defId, row.series, kitCustomization?.boardCover));
  const includeKit = isEndCapAccessory(row.defId, row.series) || (hasKitOption && kitEnabled !== false);
  const kitLines = includeKit
    ? buildAccessoryKitLines(
        row.defId,
        row.series,
        qty,
        effectiveMode,
        language,
        `${row.defId}::${row.series}`,
        membershipLevel,
        { colorId: isColored ? surface.colorId : 'natural', ...kitCustomization },
      )
    : [];

  const totalPrice = roundKitMoney(mainSubtotal + kitLinesTotal(kitLines));
  const selectedColorName = isColored
    ? (surface.colorNames?.[language]
      || PROFILE_COLORS.find((c) => c.id === surface.colorId)?.name?.[language]
      || surface.colorId)
    : (language === 'cn' ? '银白' : language === 'jp' ? 'シルバーホワイト' : 'Silver White');

  const coatingSnapshot = isColored
    ? {
        surfaceProcess: surface.surfaceProcess,
        surfaceProcessName: surface.surfaceProcessName,
        colorNames: surface.colorNames,
        colorHex: surface.colorHex,
        colorImageUrl: surface.colorImageUrl,
        anodizedFinish: surface.anodizedFinish,
      }
    : { ...clearProductSurface };

  const fitLabel = language === 'cn' ? '适配型号' : language === 'jp' ? '対応型番' : 'Profile series';
  const seriesText = getAccessoryRowSeriesLabel(row, language);
  const manual = findManualScrew(extraConfig?.manualScrewId);
  const lineName = [
    manual ? manualScrewLabel(manual, language) : row.name[language],
    hasKitOption && !includeKit ? (language === 'cn' ? '仅配件，不配安装件' : language === 'jp' ? '部品のみ（取付金具なし）' : 'Accessory only') : '',
    `${fitLabel} ${seriesText}`,
    row.lengthPriced ? `${shaftLengthMm}mm` : '',
    row.naturalOnly
      ? (language === 'cn' ? '原色' : language === 'jp' ? '原色' : 'Natural')
      : row.unpaintedOnly
        ? (language === 'cn' ? '304本色（隐藏无需上色）' : language === 'jp' ? '304素地（隠蔽）' : '304 Natural')
        : '',
    kitCustomization?.boardCover && row.defId === '3'
      ? (language === 'cn' ? '全盖木板固定配法' : language === 'jp' ? '木板固定セット' : 'Wood-panel mount')
      : '',
  ].filter(Boolean).join(' · ');

  const imageKey = row.imageKey || row.defId;
  const itemImageUrl = ACCESSORY_CODE_IMAGE_MAP[imageKey] || ACCESSORY_CODE_IMAGE_MAP[String(row.code)] || product.imageUrl;

  const mainLine = {
    id: row.key,
    catalogKey: row.key,
    code: row.code,
    name: lineName,
    series: seriesText,
    imageKey,
    quantity: qty,
    unitPrice,
    subtotal: mainSubtotal,
    isBulk,
    ...(isColored ? { colorId: surface.colorId, colorName: selectedColorName, ...coatingSnapshot } : { colorId: 'natural' }),
  };

  const config = {
    ...extraConfig,
    type: 'profile_accessory' as const,
    accessoryRowKey: row.key,
    ...(row.lengthPriced ? { shaftLengthMm } : {}),
    profileSize: row.series === ACCESSORY_UNIVERSAL_SERIES ? '通用' : row.series,
    colorMode: effectiveMode,
    ...coatingSnapshot,
    colorId: isColored ? surface.colorId : 'natural',
    colorName: isColored ? selectedColorName : undefined,
    quantities: { [row.key]: qty },
    kitEnabled: { [row.key]: includeKit },
    ...(kitCustomization && Object.keys(kitCustomization).length > 0
      ? { kitCustomization: { [row.key]: kitCustomization } }
      : {}),
    installationKit: includeKit,
    totalQuantity: qty + kitLines.reduce((sum, line) => sum + line.quantity, 0),
    lines: [mainLine, ...kitLines],
    unitTotal: totalPrice,
  };

  return {
    id: id || `${Date.now()}-${row.key}`,
    product: {
      ...product,
      imageUrl: itemImageUrl,
    },
    quantity: qty,
    config,
    totalPrice,
  };
}

/**
 * Splits legacy bundled multi-SKU `铝型材配件` cart items into individual
 * categorized accessory CartItems (preserving exact saved subtotals, timestamps,
 * and kit lines), and aligns outer `CartItem.quantity` with the main accessory
 * piece count so `#/cart` never displays `数量: 1` for 104 brackets.
 */
export function normalizeAccessoryCartItems(items: CartItem[]): CartItem[] {
  let changed = false;
  const normalized: CartItem[] = [];

  for (const item of items) {
    if (item.product.type !== ProductType.ACCESSORY) {
      normalized.push(item);
      continue;
    }
    const cfg: any = item.config || {};
    if (cfg.type !== 'profile_accessory' || !Array.isArray(cfg.lines)) {
      normalized.push(item);
      continue;
    }
    const allLines = cfg.lines;
    const mainLines = getAccessoryMainLines(cfg);
    if (mainLines.length === 0) {
      normalized.push(item);
      continue;
    }

    if (mainLines.length === 1) {
      const mainLine = mainLines[0];
      const lineQty = Math.max(1, Math.round(Number(mainLine.quantity) || 1));
      const outerQty = Math.max(1, Math.round(Number(item.quantity) || 1));
      const catalogRow = resolveAccessoryCatalogRow(cfg, mainLine);

      // Historical designer/catalog single-SKU items stored outer quantity=1 and real count in line.quantity.
      if (outerQty === 1 && lineQty > 1) {
        changed = true;
        normalized.push({
          ...item,
          quantity: lineQty,
          config: {
            ...cfg,
            ...(catalogRow ? { accessoryRowKey: catalogRow.key } : {}),
          },
        });
        continue;
      }
      // If outer quantity was bumped while inner non-kit line stayed 1, sync inner line count.
      if (outerQty > 1 && lineQty === 1) {
        changed = true;
        const kitLines = allLines.filter((l: any) => l?.kitRole).map((l: any) => ({
          ...l,
          quantity: Math.round(Number(l.quantity || 0) * outerQty),
          subtotal: roundKitMoney(Number(l.subtotal || 0) * outerQty),
        }));
        const updatedMain = {
          ...mainLine,
          quantity: outerQty,
          subtotal: roundKitMoney(Number(item.totalPrice || 0) - kitLinesTotal(kitLines)),
        };
        normalized.push({
          ...item,
          config: {
            ...cfg,
            ...(catalogRow ? { accessoryRowKey: catalogRow.key } : {}),
            quantities: { [String(updatedMain.id || 'item')]: outerQty },
            totalQuantity: outerQty + kitLines.reduce((sum: number, l: any) => sum + Number(l.quantity || 0), 0),
            unitTotal: item.totalPrice,
            lines: [updatedMain, ...kitLines],
          },
        });
        continue;
      }
      normalized.push(item);
      continue;
    }

    // Multi-SKU bundled accessory CartItem -> split into one CartItem per main accessory line!
    changed = true;
    const outerMult = Math.max(1, Math.round(Number(item.quantity) || 1));
    const claimedKitIndices = new Set<number>();

    mainLines.forEach((mainLine: any, idx: number) => {
      const catalogRow = resolveAccessoryCatalogRow(cfg, mainLine);
      const rawDefId = catalogRow?.defId || String(mainLine.id || '').split('::')[0];
      const rawSeries = catalogRow?.series || String(mainLine.id || '').split('::')[1] || String(mainLine.series || cfg.profileSize || '');
      const expectedParentKey = `${rawDefId}::${rawSeries}`;

      const attachedKits = allLines.flatMap((candidate: any, cIdx: number) => {
        if (!candidate?.kitRole || claimedKitIndices.has(cIdx)) return [];
        if (candidate.kitParentKey === mainLine.id || candidate.kitParentKey === expectedParentKey) {
          claimedKitIndices.add(cIdx);
          return [{
            ...candidate,
            quantity: Math.max(0, Math.round(Number(candidate.quantity || 0) * outerMult)),
            subtotal: roundKitMoney(Number(candidate.subtotal || 0) * outerMult),
          }];
        }
        return [];
      });

      const lineQty = Math.max(1, Math.round(Number(mainLine.quantity || 1) * outerMult));
      const mainSubtotal = roundKitMoney(Number(mainLine.subtotal || 0) * outerMult);
      const kitSubtotal = roundKitMoney(attachedKits.reduce((sum: number, k: any) => sum + Number(k.subtotal || 0), 0));
      const rowTotalPrice = roundKitMoney(mainSubtotal + kitSubtotal);
      const isNaturalOnly = Boolean(catalogRow?.naturalOnly || catalogRow?.unpaintedOnly || mainLine.colorId === 'natural');
      const rowColorMode: AccessoryColorMode = isNaturalOnly
        ? 'natural'
        : normalizeAccessoryColorMode(mainLine.colorId ? 'colored' : cfg.colorMode);

      const splitId = idx === 0 ? item.id : `${item.id}::acc-${idx}`;
      const baseEntryId = cfg.cartEntryId || item.id;
      const splitEntryId = idx === 0 ? baseEntryId : `${baseEntryId}::acc-${idx}`;
      const rowKey = catalogRow?.key || String(mainLine.id || `accessory-${idx}`);
      const kitWasEnabled = cfg.kitEnabled?.[rowKey] !== false && cfg.installationKit !== false;
      const imageKey = String(mainLine.imageKey || catalogRow?.imageKey || catalogRow?.defId || mainLine.code || '');
      const itemImageUrl = ACCESSORY_CODE_IMAGE_MAP[imageKey] || ACCESSORY_CODE_IMAGE_MAP[String(mainLine.code || '')] || item.product.imageUrl;

      const nextMainLine = {
        ...mainLine,
        ...(catalogRow ? { catalogKey: catalogRow.key } : {}),
        quantity: lineQty,
        subtotal: mainSubtotal,
        ...(isNaturalOnly ? { colorId: 'natural', ...clearProductSurface } : {}),
      };

      const nextConfig = {
        ...cfg,
        cartEntryId: splitEntryId,
        accessoryRowKey: catalogRow?.key,
        profileSize: catalogRow
          ? (catalogRow.series === ACCESSORY_UNIVERSAL_SERIES ? '通用' : catalogRow.series)
          : String(mainLine.series || cfg.profileSize || '-'),
        colorMode: rowColorMode,
        ...(isNaturalOnly
          ? { colorId: 'natural', colorName: undefined, ...clearProductSurface }
          : {
              colorId: mainLine.colorId || cfg.colorId || 'natural',
              colorName: mainLine.colorName || cfg.colorName,
              surfaceProcess: mainLine.surfaceProcess ?? cfg.surfaceProcess,
              surfaceProcessName: mainLine.surfaceProcessName ?? cfg.surfaceProcessName,
              colorNames: mainLine.colorNames ?? cfg.colorNames,
              colorHex: mainLine.colorHex ?? cfg.colorHex,
              colorImageUrl: mainLine.colorImageUrl ?? cfg.colorImageUrl,
              anodizedFinish: mainLine.anodizedFinish ?? cfg.anodizedFinish,
            }),
        quantities: { [rowKey]: lineQty },
        kitEnabled: { [rowKey]: kitWasEnabled },
        totalQuantity: lineQty + attachedKits.reduce((sum: number, k: any) => sum + Number(k.quantity || 0), 0),
        lines: [nextMainLine, ...attachedKits],
        unitTotal: rowTotalPrice,
      };

      normalized.push({
        ...item,
        id: splitId,
        product: {
          ...item.product,
          imageUrl: itemImageUrl,
        },
        quantity: lineQty,
        config: nextConfig,
        totalPrice: rowTotalPrice,
      });
    });
  }

  return changed ? normalized : items;
}

const PRESERVED_ACCESSORY_META_KEYS = [
  'cartEntryId',
  'cartAddedAt',
  'designSource',
  'designerProjectId',
  'designerSnapshot',
  'designerProjectName',
  'designerCloudProjectId',
  'designerProjectRevision',
  'designerProjectOwnerId',
  'designerUnsavedChanges',
  'diyPosition',
  'diyPositions',
  'diyRotation',
  'diyRotations',
  'manualScrewId',
  'screwHead',
  'screwLengthMm',
  'screwThreadSize',
  'includesElasticFastener',
  'renderedScrewLengthMm',
  'linkedProfileId',
  'linkedProfileVariantId',
  'linkedHoleId',
  'linkedScrewRefs',
  'attachedProfileIds',
  'attachmentKey',
  'attachmentKeys',
  'remark',
  'remarks',
  'manufacturingAcknowledgement',
] as const;

export function repriceAccessoryCartItem(
  item: CartItem,
  nextQuantity: number,
  language: Language,
  membershipLevel?: unknown,
  options?: {
    colorMode?: AccessoryColorMode;
    surface?: ProductSurfaceSelection;
    kitEnabled?: boolean;
    kitCustomization?: KitCustomization;
    shaftLengthMm?: number;
  },
): CartItem {
  if (item.product.type !== ProductType.ACCESSORY) return item;
  const cfg: any = item.config || {};
  const qty = Math.max(1, Math.round(Number(nextQuantity) || 1));
  const mainLines = getAccessoryMainLines(cfg);
  const mainLine = mainLines[0];
  const catalogRow = mainLines.length <= 1 ? resolveAccessoryCatalogRow(cfg, mainLine) : undefined;

  if (catalogRow && !catalogRow.designerInternalOnly && !cfg.importedSourcePart && !cfg.hideComponentPrice) {
    const prevQty = Math.max(1, Math.round(Number(mainLine?.quantity || item.quantity || 1)));
    const currentIsColored = String(cfg.colorMode || '').toLowerCase() === 'colored' && cfg.colorId && cfg.colorId !== 'natural';
    const nextSurface: ProductSurfaceSelection = options?.surface ?? {
      colorId: currentIsColored ? String(cfg.colorId) : 'natural',
      surfaceProcess: cfg.surfaceProcess,
      surfaceProcessName: cfg.surfaceProcessName,
      colorNames: cfg.colorNames,
      colorHex: cfg.colorHex,
      colorImageUrl: cfg.colorImageUrl,
      anodizedFinish: cfg.anodizedFinish,
    };
    const nextColorMode: AccessoryColorMode = options?.colorMode
      ?? (nextSurface.colorId && nextSurface.colorId !== 'natural' ? 'colored' : 'natural');
    const nextKitEnabled = options?.kitEnabled !== undefined
      ? options.kitEnabled
      : (cfg.kitEnabled?.[catalogRow.key] !== false && cfg.installationKit !== false);
    // Early designer snapshots keyed overrides by definition ID and recorded a
    // No.3 board mount only through its included wood screw.
    const savedCustom: KitCustomization | undefined = cfg.kitCustomization?.[catalogRow.key]
      ?? cfg.kitCustomization?.[catalogRow.defId];
    const boardCover = catalogRow.defId === '3' && savedCustom?.boardCover === undefined
      && cfg.lines?.some((line: any) => line.kitRole === 'self_tap');
    const scaleQty = (val: number | undefined) =>
      val === undefined ? undefined : (qty === prevQty ? val : Math.max(0, Math.round((val * qty) / prevQty)));
    const nextKitCustomization: KitCustomization | undefined = options?.kitCustomization !== undefined
      ? options.kitCustomization
      : savedCustom || boardCover
        ? {
            ...savedCustom,
            ...(boardCover ? { boardCover: true } : {}),
            ...(savedCustom?.screwQty !== undefined ? { screwQty: scaleQty(savedCustom.screwQty) } : {}),
            ...(savedCustom?.nutQty !== undefined ? { nutQty: scaleQty(savedCustom.nutQty) } : {}),
            ...(savedCustom?.selfTapQty !== undefined ? { selfTapQty: scaleQty(savedCustom.selfTapQty) } : {}),
          }
        : undefined;
    const nextShaftLength = options?.shaftLengthMm ?? (Number(cfg.shaftLengthMm) || 500);

    const preservedMeta: Record<string, any> = {};
    for (const key of PRESERVED_ACCESSORY_META_KEYS) {
      if (cfg[key] !== undefined) preservedMeta[key] = cfg[key];
    }

    return buildSingleAccessoryCartItem({
      id: item.id,
      product: item.product,
      row: catalogRow,
      quantity: qty,
      colorMode: nextColorMode,
      surface: nextSurface,
      kitEnabled: nextKitEnabled,
      kitCustomization: nextKitCustomization,
      shaftLengthMm: nextShaftLength,
      language,
      membershipLevel,
      extraConfig: preservedMeta,
    });
  }

  // Fallback for non-catalog DIY hardware (casters, leveling feet, custom shafts, imported source parts).
  const prevMainQty = Math.max(1, Number(mainLine?.quantity || item.quantity || 1));
  const ratio = qty / prevMainQty;
  const allLines = Array.isArray(cfg.lines) ? cfg.lines : [];
  const nextLines = allLines.map((line: any) => {
    if (line?.kitRole) {
      const scaledQty = Math.max(0, Math.round(Number(line.quantity || 0) * ratio));
      const unit = Number(line.unitPrice || 0);
      return {
        ...line,
        quantity: scaledQty,
        subtotal: roundKitMoney(unit * scaledQty),
      };
    }
    const unit = Number(line?.unitPrice ?? (Number(line?.subtotal || item.totalPrice || 0) / prevMainQty));
    return {
      ...line,
      quantity: qty,
      subtotal: roundKitMoney(unit * qty),
    };
  });
  const nextTotal = nextLines.length
    ? roundKitMoney(nextLines.reduce((sum: number, l: any) => sum + Number(l.subtotal || 0), 0))
    : roundKitMoney((Number(item.totalPrice || 0) / Math.max(1, item.quantity)) * qty);
  const nextQuantities = Object.fromEntries(
    Object.entries(cfg.quantities || {}).map(([key, val]) => [key, Math.max(1, Math.round(Number(val || 0) * ratio))]),
  );

  return {
    ...item,
    quantity: qty,
    totalPrice: nextTotal,
    config: {
      ...cfg,
      quantities: Object.keys(nextQuantities).length ? nextQuantities : cfg.quantities,
      totalQuantity: nextLines.length
        ? nextLines.reduce((sum: number, l: any) => sum + Number(l.quantity || 0), 0)
        : qty,
      unitTotal: nextTotal,
      lines: nextLines.length ? nextLines : cfg.lines,
    },
  };
}
