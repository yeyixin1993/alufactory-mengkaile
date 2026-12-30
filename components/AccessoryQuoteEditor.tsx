import { accessoryProperName } from '../data/accessoryProperNames';
import AccessoryKitOption from './AccessoryKitOption';
import {
  buildAccessoryKitLines,
  getFastenerPairingMeta,
  isEndCapAccessory,
  isPrimaryAccessoryRow,
  kitLinesTotal,
  roundKitMoney,
  type KitCustomization,
} from '../utils/accessoryKit';
import { buildSingleAccessoryCartItem, resolveAccessoryCatalogRow } from '../utils/accessoryCart';
import { DraftNumberInput, NumericActionButton } from './DraftNumberInput';
import {
  ACCESSORY_CODE_IMAGE_MAP,
  ACCESSORY_IMAGE,
  ACCESSORY_SERIES_ORDER,
  CUSTOMER_ACCESSORY_ROWS,
  ACCESSORY_UNIVERSAL_SERIES,
  buildAccessoryRowKey,
  getAccessoryRowSeriesLabel,
  migrateLegacyAccessoryQuantities,
  type AccessoryColorMode,
  type AccessoryRow,
  type AccessoryRowSeries,
} from '../data/accessoryCatalog';
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Language, CartItem, Product, User } from '../types';
import { PROFILE_COLORS, getColorSwatchPhotoSrc } from '../constants';
import { ACCESSORY_BULK_THRESHOLD, isAccessoryBulkEligible } from '../utils/accessoryPricing';
import {
  normalizeAccessoryColorMode,
  resolveAccessoryUnitPrice,
  setAccessoryQuantity,
} from '../utils/accessoryQuote';
import { normalizeMembershipLevel } from '../utils/membership';
import { ApiService } from '../services/apiService';
import { SHOW_STOREFRONT_INVENTORY } from '../utils/storefrontFeatures';
import ProductSurfaceSelector from './ProductSurfaceSelector';
import { useColorProcessCatalog } from './ProfileSurfaceSelector';
import {
  canAnodizeAccessorySelection,
  clearProductSurface,
  getProductSurfaceError,
  type ProductSurfaceSelection,
} from '../data/productSurfaceProcesses';

interface AccessoryConfig extends Partial<Pick<ProductSurfaceSelection, 'surfaceProcess' | 'surfaceProcessName' | 'colorNames' | 'colorHex' | 'colorImageUrl' | 'anodizedFinish'>> {
  type: 'profile_accessory';
  profileSize: string;
  colorMode: AccessoryColorMode;
  colorId?: string;
  colorName?: string;
  quantities: Record<string, number>;
  kitEnabled?: Record<string, boolean>;
  kitCustomization?: Record<string, KitCustomization>;
  totalQuantity: number;
  shaftLengthMm?: number;
  lines: Array<{
    id: string;
    code: number;
    name: string;
    series: string;
    imageKey?: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
    isBulk: boolean;
    colorId?: string;
    colorName?: string;
    surfaceProcess?: ProductSurfaceSelection['surfaceProcess'];
    surfaceProcessName?: string;
    colorNames?: ProductSurfaceSelection['colorNames'];
    colorHex?: string;
    colorImageUrl?: string;
  }>;
  unitTotal: number;
}

type AccessoryViewTab = 'accessories' | 'fasteners' | 'all';
type SeriesFilter = 'all' | AccessoryRowSeries;

const round1 = (n: number) => Math.round(n * 10) / 10;
const normalizeSearch = (value: string) => value.trim().toLowerCase();

function sectionMetaForRow(row: AccessoryRow, tab: AccessoryViewTab, language: Language): { id: string; title: string; subtitle: string } {
  if (tab === 'fasteners' || row.code === 10) {
    const meta = getFastenerPairingMeta(row.defId, language);
    if (meta?.kind === 't_nut' || meta?.kind === 'self_tap') {
      return {
        id: 'hidden-fasteners',
        title: language === 'cn' ? 'T型螺母 & 自攻螺丝（内部隐藏 · 固定304本色）' : language === 'jp' ? 'Tナット・タッピングねじ（304素地専用）' : 'T-Nuts & Self-Tapping Screws (Hidden · 304 Natural)',
        subtitle: language === 'cn' ? '埋在型材槽内或木板背面看不到，系统锁定304不锈钢本色，免收喷漆费' : 'Hidden inside profile slots or under wood panels; locked to 304 natural finish',
      };
    }
    if (meta?.kind === 'hole_screw') {
      return {
        id: 'hole-screws',
        title: language === 'cn' ? '型材打孔直连专用螺丝（穿过打孔拧入对侧攻丝，无需T型螺母）' : language === 'jp' ? '形材穴あけ直結用ねじ（ナット不要）' : 'Profile Drilled-Joint Structural Screws (No T-nut needed)',
        subtitle: language === 'cn' ? '用于型材沉头孔 / 通孔连接，3030通孔半圆头自带弹性扣件' : 'For profile countersunk or through-hole joints',
      };
    }
    if (meta?.kind === 'tee_screw') {
      return {
        id: 'tee-screws',
        title: language === 'cn' ? '9号三通连接件配套沉头螺丝（直拧端面攻丝，无需T型螺母）' : language === 'jp' ? '9番三方コネクタ用皿ねじ（ナット不要）' : 'No.9 Tee Connector Countersunk Screws (No T-nut needed)',
        subtitle: language === 'cn' ? '若在「选配件」页选购9号三通已默认自动配齐，此处仅供单独补购' : 'Automatically included when ordering No.9 tee connectors; listed here for spare purchases',
      };
    }
    return {
      id: 'bracket-screws',
      title: language === 'cn' ? '角码与连接片配套螺丝（需搭配同系列 T型螺母）' : language === 'jp' ? 'ブラケット用ねじ（同シリーズTナット併用）' : 'Bracket & Connecting-Plate Screws (Pair with T-nut)',
      subtitle: language === 'cn' ? '若在「选配件」页选购角码已默认自动配齐且享5折；单独补购可点击行内按钮一键配齐同系列T型螺母' : 'Auto-paired at 50% off when ordering brackets; click inline button to pair matching T-nuts when buying loose',
    };
  }

  if (row.code === 9) {
    return {
      id: 'tee',
      title: language === 'cn' ? '三维三通连接件（9号 · 默认自动配齐3颗同色沉头螺丝）' : language === 'jp' ? '9番 三方コネクタ' : 'No.9 Three-Way Tee Connectors',
      subtitle: language === 'cn' ? '三根正交型材端面攻丝直连，无需T型螺母' : 'Connects three perpendicular tapped profile ends; no T-nut required',
    };
  }
  if (row.defId.startsWith('end_cap')) {
    return {
      id: 'end-cap',
      title: language === 'cn' ? '铝型材端盖（本色与彩色同价）' : language === 'jp' ? 'アルミ端キャップ' : 'Aluminum Profile End Caps',
      subtitle: language === 'cn' ? '封住型材外露断面防刮手，需配合型材端面攻丝安装' : 'Covers exposed profile cut ends',
    };
  }
  if (row.naturalOnly) {
    return {
      id: 'motion',
      title: language === 'cn' ? '8mm 光轴与光轴支座（通用原色）' : language === 'jp' ? '8mm シャフト・サポート' : '8mm Linear Shafts & Supports',
      subtitle: language === 'cn' ? '所有型材系列通用，固定原色供应' : 'Universal across profile series, natural finish',
    };
  }
  return {
    id: 'brackets',
    title: language === 'cn' ? '直角角码与连接片（1 / 2 / 3 / 5 / 7号 · 自动配齐对应螺丝螺母）' : language === 'jp' ? '直角ブラケット・接続プレート' : '90° Corner Brackets & Connecting Plates',
    subtitle: language === 'cn' ? '填数量即自动配齐对应规格螺丝与304本色T型螺母；选彩色时外露螺丝自动同色，也可点「微调」单独改色或改数量' : 'Entering quantity auto-pairs matching screws & 304 natural T-nuts; exterior screws match accessory color automatically',
  };
}

const AccessoryQuoteEditor: React.FC<{
  language: Language;
  product: Product;
  user: User | null;
  initialItem?: CartItem;
  returnCartPath: string;
  onSaveConfiguration?: (item: CartItem) => void;
  saving?: boolean;
  onAddToCart: (item: CartItem) => void;
  onAddBatchToCart?: (items: CartItem[]) => void;
  onReplaceItemWithBatch?: (oldId: string, items: CartItem[]) => void;
  onUpdateItem: (item: CartItem) => void;
}> = ({
  language,
  product,
  user,
  initialItem,
  returnCartPath,
  onAddToCart,
  onAddBatchToCart,
  onReplaceItemWithBatch,
  onUpdateItem,
  onSaveConfiguration,
  saving = false,
}) => {
  const navigate = useNavigate();
  const isVipPlus = Boolean(user) && normalizeMembershipLevel(user?.membershipLevel) === 'vip_plus';

  const seeded = (initialItem?.config || {}) as Partial<AccessoryConfig>;
  const editingRow = useMemo(() => (initialItem ? resolveAccessoryCatalogRow(initialItem.config) : undefined), [initialItem]);

  const [viewTab, setViewTab] = useState<AccessoryViewTab>(() =>
    editingRow && !isPrimaryAccessoryRow(editingRow) ? 'fasteners' : 'accessories',
  );
  const [seriesFilter, setSeriesFilter] = useState<SeriesFilter>('all');

  const [colorMode, setColorMode] = useState<AccessoryColorMode>(
    normalizeAccessoryColorMode(seeded.colorMode),
  );
  const [surface, setSurface] = useState<ProductSurfaceSelection>({
    colorId: seeded.colorId && seeded.colorId !== 'natural' ? seeded.colorId : 'black',
    surfaceProcess: seeded.surfaceProcess,
    surfaceProcessName: seeded.surfaceProcessName,
    colorNames: seeded.colorNames,
    colorHex: seeded.colorHex,
    colorImageUrl: seeded.colorImageUrl,
    anodizedFinish: seeded.anodizedFinish,
  });
  /** Optional per-row override allowing individual rows to stay natural ('natural') even when global mode is 'colored'. */
  const [rowNaturalOverride, setRowNaturalOverride] = useState<Record<string, boolean>>({});
  const colorId = surface.colorId;
  const setColorId = (value: string) => setSurface({ colorId: value });
  const { catalog: surfaceCatalog } = useColorProcessCatalog();

  const [qtyMap, setQtyMap] = useState<Record<string, number>>(() =>
    migrateLegacyAccessoryQuantities(
      seeded.kitEnabled
        ? seeded.quantities
        : Object.fromEntries(
            Object.entries(seeded.quantities || {}).filter(
              ([key]) => !seeded.lines?.some((line: any) => line.kitRole && line.id === key),
            ),
          ),
      seeded.profileSize,
    ),
  );
  const [kitEnabled, setKitEnabled] = useState<Record<string, boolean>>(
    seeded.kitEnabled ||
      Object.fromEntries(
        Object.keys(qtyMap).map((key) => [key, (seeded as any).installationKit !== false]),
      ),
  );
  const [kitCustomizationMap, setKitCustomizationMap] = useState<Record<string, KitCustomization>>(
    seeded.kitCustomization || {},
  );
  const [shaftLengthMm, setShaftLengthMm] = useState(seeded.shaftLengthMm || 500);
  const [search, setSearch] = useState('');
  const [imgError, setImgError] = useState(false);
  const [colorImgError, setColorImgError] = useState(false);
  const colorPhotoSrc = surface.colorImageUrl || getColorSwatchPhotoSrc(colorId, surface.anodizedFinish);
  const [zoomPreview, setZoomPreview] = useState<{ src: string; alt: string } | null>(null);
  const [addedBatchCount, setAddedBatchCount] = useState<number>(0);
  const [inventoryByRowKey, setInventoryByRowKey] = useState<Record<string, number>>({});
  const [inventoryLoaded, setInventoryLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    if (!SHOW_STOREFRONT_INVENTORY || colorMode !== 'natural') {
      setInventoryByRowKey({});
      setInventoryLoaded(false);
      return () => { active = false; };
    }
    setInventoryLoaded(false);
    ApiService.getAccessoryInventory()
      .then((rows) => {
        if (!active) return;
        const next: Record<string, number> = {};
        rows.forEach((row) => {
          next[buildAccessoryRowKey(row.accessoryId, row.profileSize as AccessoryRowSeries)] = row.quantity;
        });
        setInventoryByRowKey(next);
        setInventoryLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        setInventoryByRowKey({});
        setInventoryLoaded(false);
      });
    return () => { active = false; };
  }, [colorMode]);

  const ui = useMemo(() => {
    if (language === 'cn') {
      return {
        title: '配件与紧固件选购',
        hint: '先选配件即可自动配齐对应规格螺丝与螺母：选彩色配件时，外露螺丝自动跟随配件同色（也可点「微调」单独改色或增减数量），隐藏在槽内/板底的 T型螺母与自攻螺丝自动保持 304 本色不收喷漆费。',
        tabAccessories: '🧩 选配件（自动配螺丝螺母）',
        tabFasteners: '🔩 单独补购螺丝 / 螺母',
        tabAll: '📋 全部清单',
        fitModel: '适配型号',
        colorMode: '默认选购颜色',
        natural: '银白本色',
        colored: '彩色定制',
        naturalHint: 'T型螺母、自攻螺丝、光轴固定本色',
        color: '彩色选择',
        imageTitle: '铝型材配件编号对照图（点击行内小图可放大）',
        noImage: '请将配件图放到 images/accessory/accessory_codes.jpg',
        noColorImage: '缺少对应色卡图',
        search: '搜索配件或螺丝（如：2号、三通、M5×14、T型螺母、2020）',
        empty: '没有匹配的配件或螺丝',
        code: '编号 / 类别',
        item: '名称与自动配套明细',
        image: '实物图',
        unit: '单价',
        bulk: `批量价(≥${ACCESSORY_BULK_THRESHOLD})`,
        qty: '数量',
        subtotal: '含配套小计',
        stock: '库存',
        pieces: '件',
        total: '预计总计',
        totalQty: '已选汇总',
        selectedSeries: '已选适配型号',
        freeShippingNotice: isVipPlus ? '🔥 VIP+ 配件不限金额包邮' : '🔥 配件满 30 元包邮',
        batchRule: isVipPlus
          ? 'VIP+ 会员所有配件与螺丝均直接按批量价计费，无起订量限制。'
          : `同一明细满 ${ACCESSORY_BULK_THRESHOLD} 件自动享批量价；2号/7号/9号配套螺丝螺母享套装 5 折。`,
        add: '加入购物车',
        update: '更新购物车',
        pickFirst: '请先输入需要购买的配件或螺丝数量',
        clear: '清空已选数量',
      };
    }
    if (language === 'jp') {
      return {
        title: '部品・ねじの選択',
        hint: 'ブラケットを選ぶと対応するねじ・Tナットが自動でセットされます。カラー部品選択時は露出ねじも自動で同色（個別変更可）、溝内のTナットや木板用タッピングねじは304素地のまま追加塗装費はかかりません。',
        tabAccessories: '🧩 部品を選ぶ（ねじ自動セット）',
        tabFasteners: '🔩 ねじ・ナット単品購入',
        tabAll: '📋 すべて表示',
        fitModel: '対応型番',
        colorMode: 'カラー設定',
        natural: '本色（シルバー）',
        colored: 'カラー',
        naturalHint: 'Tナット・タッピングねじは304素地固定',
        color: 'カラー選択',
        imageTitle: 'アクセサリー識別図',
        noImage: 'images/accessory/accessory_codes.jpg を追加してください',
        noColorImage: 'カラースウォッチ画像なし',
        search: '部品・ねじを検索（番号 / 名称 / M5 / 型番）',
        empty: '該当する部品がありません',
        code: '番号',
        item: '部品・セット明細',
        image: '画像',
        unit: '単価',
        bulk: `大量単価(${ACCESSORY_BULK_THRESHOLD}個以上)`,
        qty: '数量',
        subtotal: '小計',
        stock: '在庫',
        pieces: '個',
        total: '合計',
        totalQty: '選択合計',
        selectedSeries: '選択中の対応型番',
        freeShippingNotice: isVipPlus ? '🔥 VIP+ 部品は金額に関わらず送料無料' : '🔥 30元以上で送料無料',
        batchRule: isVipPlus
          ? 'VIP+ 会員は最小注文数なしで大量単価が適用されます。'
          : `同一行を${ACCESSORY_BULK_THRESHOLD}個以上購入時、自動で大量単価になります。`,
        add: 'カートに追加',
        update: 'カートを更新',
        pickFirst: '数量を入力してください',
        clear: '数量をクリア',
      };
    }
    return {
      title: 'Accessories & Fasteners',
      hint: 'Pick any bracket to auto-pair its exact screws & T-nuts. Choosing a colored bracket automatically matches exterior screw color (customizable per row), while hidden T-nuts and self-tapping screws stay 304 natural at no extra paint cost.',
      tabAccessories: '🧩 Brackets & Hardware (Auto-Kit)',
      tabFasteners: '🔩 Loose Screws & T-Nuts',
      tabAll: '📋 All Items',
      fitModel: 'Series',
      colorMode: 'Default Finish',
      natural: 'Natural Silver',
      colored: 'Colored',
      naturalHint: 'T-nuts & self-tapping screws stay 304 natural',
      color: 'Colored finish',
      imageTitle: 'Accessory Reference Chart',
      noImage: 'Please place image at images/accessory/accessory_codes.jpg',
      noColorImage: 'Missing color image',
      search: 'Search brackets or screws (e.g. No.2, M5x14, T-nut, 2020)',
      empty: 'No accessory matches this filter',
      code: 'No.',
      item: 'Item & Paired Hardware',
      image: 'Photo',
      unit: 'Unit',
      bulk: `Bulk (>=${ACCESSORY_BULK_THRESHOLD})`,
      qty: 'Qty',
      subtotal: 'Subtotal',
      stock: 'Stock',
      pieces: 'pcs',
      total: 'Total',
      totalQty: 'Selected',
      selectedSeries: 'Selected series',
      freeShippingNotice: isVipPlus ? '🔥 VIP+ accessories ship free at any order amount' : '🔥 Free shipping for accessory orders over ¥30',
      batchRule: isVipPlus
        ? 'VIP+ members automatically receive bulk pricing on all items with no minimum quantity.'
        : `Same row qty >=${ACCESSORY_BULK_THRESHOLD} uses bulk pricing; No.2/7/9 kits get 50% off fasteners.`,
      add: 'Add to Cart',
      update: 'Update Cart',
      pickFirst: 'Please enter quantity first',
      clear: 'Clear quantities',
    };
  }, [isVipPlus, language]);

  const effectiveRowColorMode = (row: AccessoryRow): AccessoryColorMode => {
    if (row.naturalOnly || row.unpaintedOnly || rowNaturalOverride[row.key]) return 'natural';
    return colorMode;
  };

  const selectedColorName =
    surface.colorNames?.[language] ||
    PROFILE_COLORS.find((color) => color.id === colorId)?.name?.[language] ||
    colorId;

  const filteredRows = useMemo(() => {
    const needle = normalizeSearch(search);
    return CUSTOMER_ACCESSORY_ROWS.filter((row) => {
      // When searching by text, search across ALL tabs so the customer never misses a match.
      if (!needle) {
        if (viewTab === 'accessories' && !isPrimaryAccessoryRow(row)) return false;
        if (viewTab === 'fasteners' && isPrimaryAccessoryRow(row)) return false;
      }
      if (seriesFilter !== 'all' && row.series !== seriesFilter) return false;
      if (!needle) return true;
      const pairing = getFastenerPairingMeta(row.defId, language);
      const haystack = [
        String(row.code),
        row.codeLabel?.[language] || '',
        row.name[language],
        accessoryProperName(row.defId, language),
        getAccessoryRowSeriesLabel(row, language),
        row.series,
        row.note || '',
        pairing?.pairedLabel || '',
        pairing?.mountingNote || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [language, search, seriesFilter, viewTab]);

  const groupedSections = useMemo(() => {
    const effectiveTab: AccessoryViewTab = normalizeSearch(search) ? 'all' : viewTab;
    const map = new Map<string, { id: string; title: string; subtitle: string; rows: AccessoryRow[] }>();
    filteredRows.forEach((row) => {
      const meta = sectionMetaForRow(row, effectiveTab, language);
      const existing = map.get(meta.id);
      if (existing) existing.rows.push(row);
      else map.set(meta.id, { ...meta, rows: [row] });
    });
    return Array.from(map.values());
  }, [filteredRows, language, search, viewTab]);

  // Compute live quote lines respecting per-row unpaintedOnly and rowNaturalOverride!
  const activeLines = useMemo(() => {
    return CUSTOMER_ACCESSORY_ROWS.flatMap((row) => {
      const quantity = Math.max(0, Math.floor(Number(qtyMap[row.key] ?? 0)));
      if (quantity <= 0) return [];
      const rowMode = effectiveRowColorMode(row);
      const unitPrice = resolveAccessoryUnitPrice(row, rowMode, quantity, shaftLengthMm, user?.membershipLevel);
      const isBulk = !row.naturalOnly && isAccessoryBulkEligible(quantity, user?.membershipLevel);
      const mainSubtotal = round1(unitPrice * quantity);
      const custom = kitCustomizationMap[row.key];
      const kits =
        kitEnabled[row.key] === false && !isEndCapAccessory(row.defId, row.series)
          ? []
          : buildAccessoryKitLines(
              row.defId,
              row.series,
              quantity,
              rowMode,
              language,
              `${row.defId}::${row.series}`,
              user?.membershipLevel,
              {
                colorId: rowMode === 'colored' ? surface.colorId : 'natural',
                ...custom,
              },
            );
      const rowTotal = roundKitMoney(mainSubtotal + kitLinesTotal(kits));
      return [{ row, key: row.key, quantity, rowMode, unitPrice, isBulk, mainSubtotal, kits, rowTotal }];
    });
  }, [colorMode, kitCustomizationMap, kitEnabled, language, qtyMap, rowNaturalOverride, shaftLengthMm, surface.colorId, user?.membershipLevel]);

  const allKitLines = useMemo(() => activeLines.flatMap((entry) => entry.kits), [activeLines]);
  const mainPiecesTotal = useMemo(() => activeLines.reduce((s, l) => s + l.quantity, 0), [activeLines]);
  const kitPiecesTotal = useMemo(() => allKitLines.reduce((s, k) => s + k.quantity, 0), [allKitLines]);
  const grandTotal = useMemo(() => roundKitMoney(activeLines.reduce((s, l) => s + l.rowTotal, 0)), [activeLines]);
  const selectedSeriesText = useMemo(() => {
    if (!activeLines.length) return '-';
    return Array.from(new Set(activeLines.map((l) => getAccessoryRowSeriesLabel(l.row, language)))).join(' / ');
  }, [activeLines, language]);

  // Count how many loose bracket screws requiring a T-nut are selected per series, for 1-click T-nut sync!
  const neededLooseNutsBySeries = useMemo(() => {
    const totals: Record<string, number> = {};
    CUSTOMER_ACCESSORY_ROWS.forEach((row) => {
      const q = Math.max(0, Math.floor(Number(qtyMap[row.key] ?? 0)));
      if (q <= 0 || isPrimaryAccessoryRow(row)) return;
      const meta = getFastenerPairingMeta(row.defId, language);
      if (meta?.requiresNut && meta.recommendedNutRowKey) {
        totals[meta.recommendedNutRowKey] = (totals[meta.recommendedNutRowKey] || 0) + q;
      }
    });
    return totals;
  }, [language, qtyMap]);

  const coloredMainLines = activeLines.filter((l) => l.rowMode === 'colored');
  const hasColoredEligibleRows = coloredMainLines.length > 0;
  const surfaceKind = canAnodizeAccessorySelection(
    coloredMainLines.map(({ row, quantity }) => ({
      code: row.defId,
      series: row.series,
      naturalOnly: row.naturalOnly,
      quantity,
    })),
  )
    ? 'anodizable_accessory'
    : 'accessory';
  const useSurfaceSelector = surfaceCatalog.enabled || !!surface.surfaceProcess;
  const surfaceError =
    hasColoredEligibleRows && useSurfaceSelector
      ? getProductSurfaceError(surfaceKind, surface, {}, surfaceCatalog)
      : null;

  const primarySelectedCount = activeLines.filter((l) => isPrimaryAccessoryRow(l.row)).length;
  const fastenerSelectedCount = activeLines.filter((l) => !isPrimaryAccessoryRow(l.row)).length;

  const submit = () => {
    if (saving) return;
    if (surfaceError) {
      alert(surfaceError);
      return;
    }
    if (activeLines.length === 0 || mainPiecesTotal <= 0) {
      alert(ui.pickFirst);
      return;
    }

    if (onSaveConfiguration && activeLines.length > 1) {
      alert(
        language === 'cn'
          ? '当前单条配置确认每次仅保存 1 种配件；如需选购多种配件，请在配件页分项加入购物车。'
          : language === 'jp'
            ? 'この確認画面では1種類の部品のみ保存できます。複数追加する場合は部品ページから追加してください。'
            : 'Please keep a single accessory SKU for this item confirmation, or add multiple SKUs from the Accessories page.',
      );
      return;
    }

    const nowTs = Date.now();
    const builtItems: CartItem[] = activeLines.map(({ row, quantity, rowMode }, idx) =>
      buildSingleAccessoryCartItem({
        id: idx === 0 && initialItem?.id ? initialItem.id : `${nowTs}-${idx}-${row.key}`,
        product,
        row,
        quantity,
        colorMode: rowMode,
        surface: rowMode === 'colored' ? surface : { colorId: 'natural', ...clearProductSurface },
        kitEnabled: kitEnabled[row.key] !== false,
        kitCustomization: kitCustomizationMap[row.key],
        shaftLengthMm,
        language,
        membershipLevel: user?.membershipLevel,
      }),
    );

    if (onSaveConfiguration) {
      onSaveConfiguration(builtItems[0]);
      return;
    }

    if (initialItem) {
      if (onReplaceItemWithBatch) {
        onReplaceItemWithBatch(initialItem.id, builtItems);
      } else {
        onUpdateItem(builtItems[0]);
        if (builtItems.length > 1) {
          if (onAddBatchToCart) onAddBatchToCart(builtItems.slice(1));
          else builtItems.slice(1).forEach(onAddToCart);
        }
      }
      navigate(returnCartPath);
      return;
    }

    if (onAddBatchToCart) {
      onAddBatchToCart(builtItems);
    } else {
      builtItems.forEach(onAddToCart);
    }
    setAddedBatchCount(builtItems.length);
    setQtyMap({});
    setRowNaturalOverride({});
    setKitCustomizationMap({});
  };

  const selectedRows = new Set(activeLines.map((line) => line.key));

  return (
    <>
      <div data-numeric-scope className="space-y-6">
        {/* Collapsible / compact reference chart + selected swatch */}
        <div className="bg-white p-5 md:p-6 rounded-3xl shadow-xl border border-slate-100">
          <div className={`grid grid-cols-1 ${colorMode === 'colored' ? 'xl:grid-cols-2' : ''} gap-5`}>
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col items-center justify-center">
              {!imgError ? (
                <img
                  src={ACCESSORY_IMAGE}
                  alt={ui.imageTitle}
                  className="w-full max-h-[340px] object-contain rounded-xl cursor-zoom-in"
                  onClick={() => setZoomPreview({ src: ACCESSORY_IMAGE, alt: ui.imageTitle })}
                  onError={() => setImgError(true)}
                />
              ) : (
                <div className="text-slate-500 text-sm text-center font-bold py-16">{ui.noImage}</div>
              )}
              <div className="mt-2 text-xs text-slate-500 font-bold">{ui.imageTitle}</div>
            </div>

            {colorMode === 'colored' && (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col items-center justify-center">
                {colorPhotoSrc && !colorImgError ? (
                  <img
                    src={colorPhotoSrc}
                    alt={colorId}
                    className="w-full max-h-[340px] object-contain rounded-xl"
                    loading="lazy"
                    decoding="async"
                    onError={() => setColorImgError(true)}
                  />
                ) : (
                  <div className="text-slate-500 text-sm text-center font-bold py-16">{ui.noColorImage}</div>
                )}
                <div className="mt-2 text-xs text-slate-700 font-black">
                  {language === 'cn' ? `当前所选色卡：${selectedColorName}（外露配套螺丝默认跟此颜色）` : selectedColorName}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="bg-white p-5 md:p-6 rounded-3xl shadow-xl border border-slate-100 space-y-5">
          <div>
            <h3 className="text-xl font-black text-slate-900">{ui.title}</h3>
            <p className="mt-1 text-xs font-bold leading-relaxed text-slate-600">{ui.hint}</p>
            {editingRow && !onSaveConfiguration && (
              <div className="mt-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-900">
                {language === 'cn'
                  ? `正在编辑：${editingRow.name.cn} · 适配型号 ${getAccessoryRowSeriesLabel(editingRow, 'cn')}`
                  : language === 'jp'
                    ? `編集中：${editingRow.name.jp} · ${getAccessoryRowSeriesLabel(editingRow, 'jp')}`
                    : `Editing: ${editingRow.name.en} · ${getAccessoryRowSeriesLabel(editingRow, 'en')}`}
              </div>
            )}
          </div>

          {/* Step 1: Color & Search Controls */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="md:col-span-1">
              <label className="block text-xs font-black text-slate-600 mb-2">{ui.colorMode}</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setColorMode('natural');
                    setSurface({ colorId });
                  }}
                  className={`px-3 py-2.5 rounded-xl border text-sm font-black transition ${
                    colorMode === 'natural'
                      ? 'bg-brand-600 text-white border-brand-600 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-brand-300'
                  }`}
                >
                  {ui.natural}
                </button>
                <button
                  type="button"
                  onClick={() => setColorMode('colored')}
                  className={`px-3 py-2.5 rounded-xl border text-sm font-black transition ${
                    colorMode === 'colored'
                      ? 'bg-brand-600 text-white border-brand-600 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-brand-300'
                  }`}
                >
                  {ui.colored}
                </button>
              </div>
              <div className="mt-1.5 text-[11px] font-bold text-slate-500">{ui.naturalHint}</div>
            </div>

            {colorMode === 'colored' &&
              (useSurfaceSelector ? (
                <div className="md:col-span-2">
                  <ProductSurfaceSelector
                    preferWaterBased
                    kind={surfaceKind}
                    language={language}
                    value={surface}
                    allowUnpainted={false}
                    onChange={(value) => {
                      setSurface(value);
                      setColorImgError(false);
                    }}
                  />
                  {surface.surfaceProcess === 'anodized' && surfaceKind === 'accessory' && hasColoredEligibleRows && (
                    <p className="mt-2 text-xs font-bold text-red-600">
                      {language === 'cn'
                        ? '当前已选清单包含不支持阳极氧化的配件（如1号/5号/2020及3030三通或单独螺丝），请切换为「喷砂高定水性漆」或将该配件单行设为本色。'
                        : 'Selection includes items that cannot be anodized. Choose water-based paint or set those rows to natural.'}
                    </p>
                  )}
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-black text-slate-600 mb-2">{ui.color}</label>
                  <select
                    value={colorId}
                    onChange={(e) => {
                      setColorId(e.target.value);
                      setColorImgError(false);
                    }}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white font-bold"
                  >
                    {PROFILE_COLORS.filter((c) => c.id !== 'natural').map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name[language]}
                      </option>
                    ))}
                  </select>
                </div>
              ))}

            <div className={colorMode === 'colored' ? 'md:col-span-3' : 'md:col-span-2'}>
              <label className="block text-xs font-black text-slate-600 mb-2">{ui.search}</label>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={ui.search}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white font-bold"
              />
            </div>
          </div>

          {surfaceError && (
            <p role="alert" className="text-sm font-bold text-red-600">
              {surfaceError}
            </p>
          )}

          {/* Step 2: Redesigned Two-Zone View Switcher + Series Filter Pills */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex flex-wrap gap-2" role="tablist">
              {(
                [
                  { id: 'accessories', label: ui.tabAccessories, badge: primarySelectedCount },
                  { id: 'fasteners', label: ui.tabFasteners, badge: fastenerSelectedCount },
                  { id: 'all', label: ui.tabAll, badge: activeLines.length },
                ] as const
              ).map((tab) => {
                const active = !normalizeSearch(search) && viewTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setViewTab(tab.id);
                      if (search) setSearch('');
                    }}
                    className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-xs md:text-sm font-black transition ${
                      active
                        ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-brand-300 hover:bg-white'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.badge > 0 && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-black ${
                          active ? 'bg-white text-brand-700' : 'bg-brand-600 text-white'
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-black text-slate-500 mr-1">
                {language === 'cn' ? '按系列筛选:' : 'Series:'}
              </span>
              {(
                [
                  { id: 'all', label: language === 'cn' ? '全部' : language === 'jp' ? 'すべて' : 'All' },
                  ...ACCESSORY_SERIES_ORDER.map((s) => ({ id: s, label: s })),
                  {
                    id: ACCESSORY_UNIVERSAL_SERIES,
                    label: language === 'cn' ? '通用光轴' : language === 'jp' ? '共通' : 'Universal',
                  },
                ] as Array<{ id: SeriesFilter; label: string }>
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setSeriesFilter(pill.id)}
                  className={`rounded-xl border px-2.5 py-1 text-xs font-black transition ${
                    seriesFilter === pill.id
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div className="text-center text-sm font-black text-rose-700 bg-rose-50 border border-rose-300 rounded-xl px-4 py-2">
              {ui.freeShippingNotice}
            </div>
            <div className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex items-center">
              {ui.batchRule}
            </div>
          </div>

          {/* Step 3: Categorized Sections Table */}
          {groupedSections.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-sm font-bold text-slate-500">
              {ui.empty}
            </div>
          ) : (
            <div className="space-y-6">
              {groupedSections.map((section) => (
                <div key={section.id} className="overflow-hidden rounded-2xl border border-slate-200">
                  <div className="bg-slate-900 px-4 py-3 text-white">
                    <div className="text-sm font-black">{section.title}</div>
                    <div className="mt-0.5 text-[11px] font-medium text-slate-300">{section.subtitle}</div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm border-collapse">
                      <thead>
                        <tr className="bg-slate-50 text-left text-xs text-slate-600">
                          <th className="p-2.5 border-b border-slate-200">{ui.code}</th>
                          <th className="p-2.5 border-b border-slate-200">{ui.image}</th>
                          <th className="p-2.5 border-b border-slate-200">{ui.fitModel}</th>
                          <th className="p-2.5 border-b border-slate-200">{ui.item}</th>
                          <th className="p-2.5 border-b border-slate-200 whitespace-nowrap">{ui.unit}</th>
                          <th className="p-2.5 border-b border-slate-200 whitespace-nowrap">{ui.bulk}</th>
                          {SHOW_STOREFRONT_INVENTORY && (
                            <th className="p-2.5 border-b border-slate-200 whitespace-nowrap">{ui.stock}</th>
                          )}
                          <th className="p-2.5 border-b border-slate-200 whitespace-nowrap">{ui.qty}</th>
                          <th className="p-2.5 border-b border-slate-200 whitespace-nowrap">{ui.subtotal}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {section.rows.map((row, rowIndex) => {
                          const qty = Math.max(0, Math.floor(Number(qtyMap[row.key] ?? 0)));
                          const lockedNatural = Boolean(row.naturalOnly || row.unpaintedOnly);
                          const rowMode = effectiveRowColorMode(row);
                          const unitPrice = resolveAccessoryUnitPrice(
                            row,
                            rowMode,
                            qty,
                            shaftLengthMm,
                            user?.membershipLevel,
                          );
                          const isBulk = !row.naturalOnly && qty > 0 && isAccessoryBulkEligible(qty, user?.membershipLevel);
                          const custom = kitCustomizationMap[row.key];
                          const rowKits =
                            kitEnabled[row.key] === false && !isEndCapAccessory(row.defId, row.series)
                              ? []
                              : buildAccessoryKitLines(
                                  row.defId,
                                  row.series,
                                  qty,
                                  rowMode,
                                  language,
                                  `${row.defId}::${row.series}`,
                                  user?.membershipLevel,
                                  {
                                    colorId: rowMode === 'colored' ? surface.colorId : 'natural',
                                    ...custom,
                                  },
                                );
                          const kitTotal = kitLinesTotal(rowKits);
                          const subtotal = roundKitMoney(round1(unitPrice * qty) + kitTotal);
                          const previousRow = section.rows[rowIndex - 1];
                          const startsGroup = !previousRow || previousRow.defId !== row.defId;
                          const catalogUnit = lockedNatural || rowMode === 'natural' ? row.price.natural : row.price.colored;
                          const catalogBulk = lockedNatural || rowMode === 'natural' ? row.price.naturalBulk : row.price.coloredBulk;
                          const stock = inventoryByRowKey[row.key] || 0;
                          const fastenerPairing = !isPrimaryAccessoryRow(row)
                            ? getFastenerPairingMeta(row.defId, language)
                            : null;
                          const nutKey = fastenerPairing?.recommendedNutRowKey;
                          const currentNutQty = nutKey ? Math.max(0, Math.floor(Number(qtyMap[nutKey] ?? 0))) : 0;
                          const targetNutQty = nutKey ? neededLooseNutsBySeries[nutKey] || 0 : 0;
                          const imgSrc =
                            ACCESSORY_CODE_IMAGE_MAP[row.imageKey || row.defId] ||
                            ACCESSORY_CODE_IMAGE_MAP[String(row.code)] ||
                            '';

                          return (
                            <tr
                              key={row.key}
                              className={`${
                                selectedRows.has(row.key)
                                  ? 'bg-brand-50/40'
                                  : 'odd:bg-white even:bg-slate-50/50'
                              } ${startsGroup && rowIndex > 0 ? 'border-t-2 border-slate-200' : 'border-t border-slate-100'}`}
                            >
                              <td className="p-2.5 font-black whitespace-nowrap align-top">
                                <div>
                                  {row.code === 10
                                    ? language === 'cn'
                                      ? row.unpaintedOnly
                                        ? '紧固件(本色)'
                                        : '紧固件'
                                      : 'Fastener'
                                    : row.codeLabel?.[language] || `${row.code}号`}
                                </div>
                                {accessoryProperName(row.defId, language) && (
                                  <div className="mt-0.5 text-[11px] font-semibold text-slate-500 whitespace-normal">
                                    {accessoryProperName(row.defId, language)}
                                  </div>
                                )}
                              </td>

                              <td className="p-2.5 align-top">
                                <div
                                  className="w-14 h-11 rounded-lg border border-slate-200 bg-white overflow-hidden relative cursor-zoom-in"
                                  onClick={() => {
                                    if (imgSrc) setZoomPreview({ src: imgSrc, alt: row.name[language] });
                                  }}
                                >
                                  <img
                                    src={imgSrc}
                                    alt={row.name[language]}
                                    className="w-full h-full object-contain"
                                    onError={(e) => {
                                      e.currentTarget.style.display = 'none';
                                      const placeholder = e.currentTarget.nextElementSibling as HTMLElement | null;
                                      if (placeholder) placeholder.style.display = 'flex';
                                    }}
                                  />
                                  <div className="absolute inset-0 hidden items-center justify-center text-[10px] font-bold text-slate-400 bg-slate-50">
                                    {row.codeLabel?.[language] || `#${row.code}`}
                                  </div>
                                </div>
                              </td>

                              <td className="p-2.5 align-top whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-black ${
                                    startsGroup ? 'bg-brand-600 text-white' : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {getAccessoryRowSeriesLabel(row, language)}
                                </span>
                              </td>

                              <td className="p-2.5 align-top min-w-[260px]">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-black text-slate-900">{row.name[language]}</span>
                                  {row.unpaintedOnly && (
                                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-black text-slate-700">
                                      {language === 'cn' ? '🔒 锁定304本色（内部看不到不用改色）' : '🔒 304 Natural Only'}
                                    </span>
                                  )}
                                  {!lockedNatural && colorMode === 'colored' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRowNaturalOverride((prev) => ({
                                          ...prev,
                                          [row.key]: !prev[row.key],
                                        }))
                                      }
                                      className={`rounded-full border px-2 py-0.5 text-[10px] font-black transition ${
                                        rowNaturalOverride[row.key]
                                          ? 'border-slate-700 bg-slate-800 text-white'
                                          : 'border-brand-300 bg-white text-brand-700 hover:bg-brand-50'
                                      }`}
                                    >
                                      {rowNaturalOverride[row.key]
                                        ? language === 'cn'
                                          ? '当前：单行银白本色（点此恢复跟色）'
                                          : 'Row: Natural (click to match color)'
                                        : language === 'cn'
                                          ? `当前：${selectedColorName}（点此单行改本色）`
                                          : `Row: ${selectedColorName}`}
                                    </button>
                                  )}
                                </div>

                                {row.lengthPriced && (
                                  <label className="mt-2 inline-flex items-center gap-2 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold">
                                    {language === 'cn' ? '定制长度' : language === 'jp' ? '長さ' : 'Length'}
                                    <DraftNumberInput
                                      aria-label="8mm shaft length (mm)"
                                      type="number"
                                      min={1}
                                      max={3000}
                                      step={1}
                                      value={shaftLengthMm}
                                      onChange={(e) =>
                                        setShaftLengthMm(
                                          Math.max(1, Math.min(3000, Math.round(Number(e.target.value) || 1))),
                                        )
                                      }
                                      className="w-20 rounded border border-slate-300 bg-white px-2 py-0.5 font-black"
                                    />{' '}
                                    mm
                                  </label>
                                )}

                                {row.naturalOnly && (
                                  <div className="mt-1 text-[11px] font-semibold text-slate-500">
                                    {language === 'cn' ? '原色专供 · 所有型材系列通用' : language === 'jp' ? '原色・シリーズ共通' : 'Natural · all series'}
                                  </div>
                                )}

                                {/* Pairing badge for standalone screws & T-nuts */}
                                {fastenerPairing && (
                                  <div className="mt-1.5 space-y-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="inline-flex items-center rounded-lg bg-blue-50 border border-blue-200 px-2 py-0.5 text-[11px] font-black text-blue-800">
                                        🔗 {fastenerPairing.pairedLabel}
                                      </span>
                                      <span className="text-[11px] font-semibold text-slate-500">
                                        {fastenerPairing.mountingNote}
                                      </span>
                                    </div>
                                    {qty > 0 && fastenerPairing.requiresNut && nutKey && (
                                      <div>
                                        {currentNutQty < targetNutQty ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setQtyMap((prev) => setAccessoryQuantity(prev, nutKey, targetNutQty))
                                            }
                                            className="mt-1 inline-flex items-center gap-1 rounded-lg bg-amber-100 border border-amber-300 px-2.5 py-1 text-[11px] font-black text-amber-900 hover:bg-amber-200"
                                          >
                                            {language === 'cn'
                                              ? `+ 一键配齐同系列 ${fastenerPairing.recommendedNutName}（304本色）至 ${targetNutQty} 颗`
                                              : `+ Auto-add matching ${fastenerPairing.recommendedNutName} (${targetNutQty} pcs)`}
                                          </button>
                                        ) : (
                                          <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                                            ✓ {language === 'cn' ? `已配 ${fastenerPairing.recommendedNutName} × ${currentNutQty} 颗（304本色）` : `Paired ${fastenerPairing.recommendedNutName} × ${currentNutQty}`}
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                )}

                                {/* Smart auto-kit pairing card for brackets / connectors */}
                                <AccessoryKitOption
                                  defId={row.defId}
                                  series={row.series}
                                  language={language}
                                  quantity={qty}
                                  parentColorMode={rowMode}
                                  parentColorId={rowMode === 'colored' ? surface.colorId : 'natural'}
                                  parentColorLabel={selectedColorName}
                                  enabled={kitEnabled[row.key] !== false}
                                  onChange={(enabled) =>
                                    setKitEnabled((previous) => ({ ...previous, [row.key]: enabled }))
                                  }
                                  customization={custom}
                                  onChangeCustomization={(nextCustom) =>
                                    setKitCustomizationMap((prev) => ({ ...prev, [row.key]: nextCustom }))
                                  }
                                  allowBoardCoverToggle={row.defId === '3'}
                                />

                                {row.installVideoUrl && (
                                  <a
                                    href={row.installVideoUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2 py-1 text-[11px] font-black text-brand-700 hover:bg-brand-100"
                                  >
                                    <span aria-hidden="true">▶</span>
                                    {language === 'cn'
                                      ? `看 ${row.code}号 配件安装视频`
                                      : language === 'jp'
                                        ? `${row.code}番 取り付け動画を見る`
                                        : `Watch No.${row.code} install video`}
                                  </a>
                                )}
                              </td>

                              <td className="p-2.5 align-top whitespace-nowrap font-semibold">
                                ¥{catalogUnit.toFixed(2)}
                                {row.lengthPriced ? '/m' : ''}
                              </td>
                              <td className="p-2.5 align-top whitespace-nowrap font-semibold text-emerald-800">
                                ¥{catalogBulk.toFixed(2)}
                                {row.lengthPriced ? '/m' : ''}
                              </td>

                              {SHOW_STOREFRONT_INVENTORY && (
                                <td className="p-2.5 align-top whitespace-nowrap">
                                  {colorMode === 'natural' && inventoryLoaded ? (
                                    <span
                                      data-testid={`accessory-inventory-${row.key}`}
                                      className={`font-black ${stock > 0 ? 'text-emerald-700' : 'text-amber-700'}`}
                                    >
                                      {stock} {ui.pieces}
                                    </span>
                                  ) : colorMode === 'natural' ? (
                                    <span className="text-slate-400">-</span>
                                  ) : null}
                                </td>
                              )}

                              <td className="p-2.5 align-top whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    aria-label={`decrease ${row.key}`}
                                    disabled={qty <= 0}
                                    onClick={() =>
                                      setQtyMap((prev) => setAccessoryQuantity(prev, row.key, Math.max(0, qty - 1)))
                                    }
                                    className="h-8 w-7 rounded-lg border border-slate-200 bg-white font-black text-slate-700 hover:bg-slate-100 disabled:opacity-30"
                                  >
                                    −
                                  </button>
                                  <DraftNumberInput
                                    type="number"
                                    min={0}
                                    value={qty}
                                    aria-label={`${row.name[language]} ${getAccessoryRowSeriesLabel(row, language)}`}
                                    onChange={(e) =>
                                      setQtyMap((prev) =>
                                        setAccessoryQuantity(prev, row.key, Number(e.target.value)),
                                      )
                                    }
                                    className={`w-16 border rounded-lg px-2 py-1 text-center font-black ${
                                      selectedRows.has(row.key)
                                        ? 'border-brand-500 bg-brand-50 text-brand-900'
                                        : 'border-slate-200 bg-white'
                                    }`}
                                  />
                                  <button
                                    type="button"
                                    aria-label={`increase ${row.key}`}
                                    onClick={() =>
                                      setQtyMap((prev) => setAccessoryQuantity(prev, row.key, qty + 1))
                                    }
                                    className="h-8 w-7 rounded-lg border border-slate-200 bg-white font-black text-slate-700 hover:bg-slate-100"
                                  >
                                    +
                                  </button>
                                </div>
                              </td>

                              <td className="p-2.5 align-top font-black text-slate-900 whitespace-nowrap">
                                ¥{subtotal.toFixed(2)}
                                {isBulk && (
                                  <span className="ml-1 block text-[10px] font-bold text-emerald-600">
                                    {language === 'cn' ? '批量价' : '(Bulk)'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Step 4: Live Selected Summary & Paired Fastener Overview before Cart */}
          {activeLines.length > 0 && (
            <div className="rounded-2xl border-2 border-brand-200 bg-brand-50/40 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-black text-slate-900">
                  {language === 'cn'
                    ? `当前已选清单（${ui.selectedSeries}: ${selectedSeriesText}）`
                    : `Selected Items (${selectedSeriesText})`}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setQtyMap({});
                    setRowNaturalOverride({});
                    setKitCustomizationMap({});
                  }}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1 text-xs font-black text-slate-600 hover:bg-slate-100"
                >
                  {ui.clear}
                </button>
              </div>
              <div className="space-y-1.5 text-xs">
                {activeLines.map(({ row, quantity, rowMode, kits, rowTotal }) => {
                  const rowColorLabel =
                    row.naturalOnly || row.unpaintedOnly
                      ? language === 'cn'
                        ? '304本色'
                        : '304 Natural'
                      : rowMode === 'colored'
                        ? selectedColorName
                        : language === 'cn'
                          ? '银白本色'
                          : 'Natural';
                  return (
                    <div
                      key={row.key}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 border border-slate-200"
                    >
                      <div className="space-y-0.5">
                        <div className="font-black text-slate-900">
                          {row.name[language]} · {getAccessoryRowSeriesLabel(row, language)} ·{' '}
                          <span className="text-brand-700">{rowColorLabel}</span> × {quantity}
                        </div>
                        {kits.length > 0 && (
                          <div className="text-[11px] font-semibold text-slate-600">
                            └ {language === 'cn' ? '自动配齐：' : 'Paired: '}
                            {kits
                              .map((k) => {
                                const kColor =
                                  k.colorNames?.[language] ||
                                  (k.colorId && k.colorId !== 'natural'
                                    ? k.colorId
                                    : language === 'cn'
                                      ? '304本色'
                                      : '304 Natural');
                                return `${k.name.split(' · ')[0]} [${kColor}] ×${k.quantity}`;
                              })
                              .join(' ＋ ')}
                          </div>
                        )}
                      </div>
                      <div className="font-black text-slate-900">¥{rowTotal.toFixed(2)}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
            <div className="text-sm font-bold text-slate-700">
              {ui.totalQty}: <span className="font-black text-slate-900">{mainPiecesTotal}</span>
              {language === 'cn'
                ? ` 件主商品${kitPiecesTotal > 0 ? ` ＋ 自动配套紧固件 ${kitPiecesTotal} 颗` : ''}`
                : ` items${kitPiecesTotal > 0 ? ` + ${kitPiecesTotal} paired fasteners` : ''}`}
            </div>
            <div className="text-xl font-black text-slate-900">
              {ui.total}: ¥{grandTotal.toFixed(2)}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <NumericActionButton
              onClick={submit}
              disabled={!!surfaceError || saving}
              className="bg-brand-600 text-white px-6 py-3 rounded-2xl font-black hover:bg-brand-700 transition-all shadow-md shadow-brand-600/15"
            >
              {initialItem ? ui.update : ui.add}
            </NumericActionButton>
            {initialItem && (
              <button
                onClick={() => navigate(returnCartPath)}
                className="bg-slate-100 text-slate-700 px-6 py-3 rounded-2xl font-black hover:bg-slate-200 transition-all"
              >
                {language === 'cn' ? '取消' : language === 'jp' ? 'キャンセル' : 'Cancel'}
              </button>
            )}
            {!initialItem && !onSaveConfiguration && addedBatchCount > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-black text-emerald-800">
                <span>
                  {language === 'cn'
                    ? `✓ 已按种类拆分加入 ${addedBatchCount} 项配件（配套螺丝与本色螺母已自动绑定）`
                    : language === 'jp'
                      ? `✓ ${addedBatchCount} 種類の部品を個別にカートへ追加しました`
                      : `✓ Added ${addedBatchCount} categorized accessory item(s) to cart`}
                </span>
                <button
                  type="button"
                  onClick={() => navigate(returnCartPath)}
                  className="rounded-lg bg-emerald-700 px-2.5 py-1 text-white hover:bg-emerald-800"
                >
                  {language === 'cn' ? '去购物车查看 →' : language === 'jp' ? 'カートを見る →' : 'View Cart →'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {zoomPreview && (
        <div
          className="fixed inset-0 z-[120] bg-black/65 flex items-center justify-center p-6"
          onClick={() => setZoomPreview(null)}
        >
          <div
            className="max-w-5xl max-h-[88vh] bg-white rounded-2xl shadow-2xl p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={zoomPreview.src}
              alt={zoomPreview.alt}
              className="max-w-[calc(100vw-96px)] max-h-[calc(88vh-24px)] object-contain rounded-xl"
            />
          </div>
        </div>
      )}
    </>
  );
};

export default AccessoryQuoteEditor;
