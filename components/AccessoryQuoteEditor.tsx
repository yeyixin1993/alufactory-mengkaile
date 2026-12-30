import { accessoryProperName } from '../data/accessoryProperNames';
import AccessoryKitOption from './AccessoryKitOption';
import { buildAccessoryKitLines, kitLinesTotal, roundKitMoney } from '../utils/accessoryKit';
import { buildSingleAccessoryCartItem, resolveAccessoryCatalogRow } from '../utils/accessoryCart';
import { DraftNumberInput, NumericActionButton } from './DraftNumberInput';
import {
  ACCESSORY_CODE_IMAGE_MAP,
  ACCESSORY_IMAGE,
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
  summarizeAccessoryQuote,
} from '../utils/accessoryQuote';
import { normalizeMembershipLevel } from '../utils/membership';
import { ApiService } from '../services/apiService';
import { SHOW_STOREFRONT_INVENTORY } from '../utils/storefrontFeatures';
import ProductSurfaceSelector from './ProductSurfaceSelector';
import { useColorProcessCatalog } from './ProfileSurfaceSelector';
import { canAnodizeAccessorySelection, getProductSurfaceError, type ProductSurfaceSelection } from '../data/productSurfaceProcesses';

interface AccessoryConfig extends Partial<Pick<ProductSurfaceSelection, 'surfaceProcess' | 'surfaceProcessName' | 'colorNames' | 'colorHex' | 'colorImageUrl' | 'anodizedFinish'>> {
  type: 'profile_accessory';
  /** Description only: the profile series covered by the selection. */
  profileSize: string;
  colorMode: AccessoryColorMode;
  colorId?: string;
  colorName?: string;
  quantities: Record<string, number>;
  kitEnabled?: Record<string, boolean>;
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

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Language-neutral series description stored on the cart configuration. */
const buildConfigSeriesLabel = (rows: AccessoryRow[]) => {
  const tokens = Array.from(new Set(rows.map((row) => (
    row.series === ACCESSORY_UNIVERSAL_SERIES ? '通用' : row.series
  ))));
  return tokens.length ? tokens.join(' / ') : '-';
};

const normalizeSearch = (value: string) => value.trim().toLowerCase();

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
}> = ({ language, product, user, initialItem, returnCartPath, onAddToCart, onAddBatchToCart, onReplaceItemWithBatch, onUpdateItem, onSaveConfiguration, saving = false }) => {
  const navigate = useNavigate();
  const isVipPlus = Boolean(user) && normalizeMembershipLevel(user?.membershipLevel) === 'vip_plus';

  const seeded = (initialItem?.config || {}) as Partial<AccessoryConfig>;

  const [colorMode, setColorMode] = useState<AccessoryColorMode>(
    normalizeAccessoryColorMode(seeded.colorMode),
  );
  const [surface, setSurface] = useState<ProductSurfaceSelection>({
    colorId: seeded.colorId || 'black', surfaceProcess: seeded.surfaceProcess,
    surfaceProcessName: seeded.surfaceProcessName, colorNames: seeded.colorNames,
    colorHex: seeded.colorHex, colorImageUrl: seeded.colorImageUrl,
    anodizedFinish: seeded.anodizedFinish,
  });
  const colorId = surface.colorId;
  const setColorId = (value: string) => setSurface({ colorId: value });
  const { catalog: surfaceCatalog } = useColorProcessCatalog();
  const [qtyMap, setQtyMap] = useState<Record<string, number>>(() => (
    migrateLegacyAccessoryQuantities(seeded.kitEnabled ? seeded.quantities : Object.fromEntries(Object.entries(seeded.quantities || {}).filter(([key]) => !seeded.lines?.some((line: any) => line.kitRole && line.id === key))), seeded.profileSize)
  ));
  const [kitEnabled, setKitEnabled] = useState<Record<string, boolean>>(seeded.kitEnabled || Object.fromEntries(Object.keys(qtyMap).map(key => [key, (seeded as any).installationKit !== false])));
  const [shaftLengthMm, setShaftLengthMm] = useState(seeded.shaftLengthMm || 500);
  const [search, setSearch] = useState('');
  const [imgError, setImgError] = useState(false);
  const [colorImgError, setColorImgError] = useState(false);
  const colorPhotoSrc = surface.colorImageUrl || getColorSwatchPhotoSrc(colorId, surface.anodizedFinish);
  const [zoomPreview, setZoomPreview] = useState<{ src: string; alt: string } | null>(null);
  const [addedBatchCount, setAddedBatchCount] = useState<number>(0);
  const [inventoryByRowKey, setInventoryByRowKey] = useState<Record<string, number>>({});
  const editingRow = useMemo(() => (initialItem ? resolveAccessoryCatalogRow(initialItem.config) : undefined), [initialItem]);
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
        title: '配件选购',
        hint: '找到配件和适配型号，填写数量即可默认配齐螺丝螺母；已有螺丝螺母可取消勾选。1号、3号整套原价已含；其他套装螺丝螺母5折。4040暂不配套。',
        fitModel: '适配型号',
        colorMode: '颜色',
        natural: '本色',
        colored: '彩色',
        naturalHint: '本色（默认）',
        color: '彩色选择',
        imageTitle: '铝型材角码识别图',
        noImage: '请将配件图放到 images/accessory/accessory_codes.jpg',
        noColorImage: '缺少对应色卡图',
        search: '搜索配件（编号 / 名称 / 型号）',
        empty: '没有匹配的配件',
        code: '编号',
        item: '配件',
        image: '示意图',
        unit: '配件单价',
        bulk: `批量单价(≥${ACCESSORY_BULK_THRESHOLD})`,
        qty: '数量',
        subtotal: '含已选安装件小计',
        stock: '库存',
        pieces: '件',
        total: '总计',
        totalQty: '总数量',
        selectedSeries: '已选适配型号',
        freeShippingNotice: isVipPlus ? '🔥 VIP+ 配件不限金额包邮' : '🔥 满30包邮',
        batchRule: isVipPlus
          ? 'VIP+ 会员配件均按批量单价计费，无起订量。'
          : `同一行一次买 ${ACCESSORY_BULK_THRESHOLD} 个及以上，自动使用批量单价。`,
        add: '加入购物车',
        update: '更新购物车',
        pickFirst: '请先选择数量',
        clear: '清空数量',
      };
    }
    if (language === 'jp') {
      return {
        title: '部品の選択',
        hint: '全ての部品を一覧表示し、規格ごとに1行ずつ並べています。「対応型番」は部品説明に記載されているため、先に規格を選ぶ必要はありません。',
        fitModel: '対応型番',
        colorMode: 'カラー',
        natural: '本色',
        colored: 'カラー',
        naturalHint: '本色（既定）',
        color: 'カラー選択',
        imageTitle: 'アクセサリー識別図',
        noImage: 'images/accessory/accessory_codes.jpg を追加してください',
        noColorImage: 'カラースウォッチ画像なし',
        search: '部品を検索（番号 / 名称 / 型番）',
        empty: '該当する部品がありません',
        code: '番号',
        item: '部品',
        image: '画像',
        unit: '単価',
        bulk: `大量単価(${ACCESSORY_BULK_THRESHOLD}個以上)`,
        qty: '数量',
        subtotal: '小計',
        stock: '在庫',
        pieces: '個',
        total: '合計',
        totalQty: '総数量',
        selectedSeries: '選択中の対応型番',
        freeShippingNotice: isVipPlus ? '🔥 VIP+ 部品は金額に関わらず送料無料' : '🔥 30元以上で送料無料',
        batchRule: isVipPlus
          ? 'VIP+ 会員は部品すべて最小注文数なしで大量単価が適用されます。'
          : `同一行を${ACCESSORY_BULK_THRESHOLD}個以上購入時、自動で大量単価になります。`,
        add: 'カートに追加',
        update: 'カートを更新',
        pickFirst: '数量を入力してください',
        clear: '数量をクリア',
      };
    }
    return {
      title: 'Accessory selection',
      hint: 'Every accessory is listed flat, one row per compatible profile series. The series is part of the row description, so nothing has to be pre-selected.',
      fitModel: 'Profile series',
      colorMode: 'Color',
      natural: 'Natural',
      colored: 'Colored',
      naturalHint: 'Natural (default)',
      color: 'Colored finish',
      imageTitle: 'Accessory Reference',
      noImage: 'Please place image at images/accessory/accessory_codes.jpg',
      noColorImage: 'Missing color image',
      search: 'Search accessories (no. / name / series)',
      empty: 'No accessory matches this search',
      code: 'No.',
      item: 'Item',
      image: 'Image',
      unit: 'Unit',
      bulk: `Bulk unit (>=${ACCESSORY_BULK_THRESHOLD})`,
      qty: 'Qty',
      subtotal: 'Subtotal',
      stock: 'Stock',
      pieces: 'pcs',
      total: 'Total',
      totalQty: 'Total Qty',
      selectedSeries: 'Selected series',
      freeShippingNotice: isVipPlus ? '🔥 VIP+ accessories ship free at any order amount' : '🔥 Free shipping for orders over ¥30',
      batchRule: isVipPlus
        ? 'VIP+ members automatically receive bulk unit pricing on all accessories with no minimum quantity.'
        : `For the same row, qty >=${ACCESSORY_BULK_THRESHOLD} uses bulk unit price.`,
      add: 'Add to Cart',
      update: 'Update Cart',
      pickFirst: 'Please enter quantity first',
      clear: 'Clear quantities',
    };
  }, [isVipPlus, language]);

  const filteredRows = useMemo(() => {
    const needle = normalizeSearch(search);
    if (!needle) return CUSTOMER_ACCESSORY_ROWS;
    return CUSTOMER_ACCESSORY_ROWS.filter((row) => {
      const haystack = [
        String(row.code),
        row.codeLabel?.[language] || '',
        row.name[language],
        accessoryProperName(row.defId, language),
        getAccessoryRowSeriesLabel(row, language),
        row.series,
        row.note || '',
      ].join(' ').toLowerCase();
      return haystack.includes(needle);
    });
  }, [language, search]);

  const baseSummary = useMemo(
    () => summarizeAccessoryQuote(qtyMap, colorMode, language, shaftLengthMm, user?.membershipLevel),
    [colorMode, language, qtyMap, shaftLengthMm, user?.membershipLevel],
  );

  const kitLines = baseSummary.lines.flatMap(({ row, quantity }) => kitEnabled[row.key] === false ? [] : buildAccessoryKitLines(row.defId, row.series, quantity, colorMode, language, `${row.defId}::${row.series}`, user?.membershipLevel, { colorId: surface.colorId }));
  const summary = { ...baseSummary, total: roundKitMoney(baseSummary.total + kitLinesTotal(kitLines)), totalQuantity: baseSummary.totalQuantity + kitLines.reduce((n, line) => n + line.quantity, 0) };
  const hasColoredEligibleRows = colorMode === 'colored' && baseSummary.lines.some(({ row }) => !row.naturalOnly);
  const surfaceKind = canAnodizeAccessorySelection(baseSummary.lines.map(({ row, quantity }) => ({
    code: row.code, series: row.series, naturalOnly: row.naturalOnly, quantity,
  }))) ? 'anodizable_accessory' : 'accessory';
  const useSurfaceSelector = surfaceCatalog.enabled || !!surface.surfaceProcess;
  const surfaceError = hasColoredEligibleRows && useSurfaceSelector
    ? getProductSurfaceError(surfaceKind, surface, {}, surfaceCatalog)
    : null;
  const coatingSnapshot = hasColoredEligibleRows ? {
    surfaceProcess: surface.surfaceProcess, surfaceProcessName: surface.surfaceProcessName,
    colorNames: surface.colorNames, colorHex: surface.colorHex, colorImageUrl: surface.colorImageUrl,
    anodizedFinish: surface.anodizedFinish,
  } : {};
  const selectedColorName = surface.colorNames?.[language] || PROFILE_COLORS.find(color => color.id === colorId)?.name?.[language] || colorId;

  const submit = () => {
    if (saving) return;
    if (surfaceError) { alert(surfaceError); return; }
    if (summary.lines.length === 0 || summary.totalQuantity <= 0) {
      alert(ui.pickFirst);
      return;
    }

    if (onSaveConfiguration && summary.lines.length > 1) {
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
    const builtItems: CartItem[] = summary.lines.map(({ row, quantity }, idx) =>
      buildSingleAccessoryCartItem({
        id: idx === 0 && initialItem?.id ? initialItem.id : `${nowTs}-${idx}-${row.key}`,
        product,
        row,
        quantity,
        colorMode,
        surface,
        kitEnabled: kitEnabled[row.key] !== false,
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
  };

  const selectedSeriesText = summary.seriesLabel;
  const selectedRows = new Set(summary.lines.map((line) => line.key));

  return (
    <>
    <div data-numeric-scope className="space-y-6">
      <div className="bg-white p-6 rounded-3xl shadow-xl border border-slate-100">
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col items-center justify-center">
            {!imgError ? (
              <img
                src={ACCESSORY_IMAGE}
                alt={ui.imageTitle}
                className="w-full max-h-[460px] object-contain rounded-xl"
                onError={() => setImgError(true)}
              />
            ) : (
              <div className="text-slate-500 text-sm text-center font-bold py-20">{ui.noImage}</div>
            )}
            <div className="mt-2 text-xs text-slate-500 font-bold">{ui.imageTitle}</div>
          </div>

          {colorMode === 'colored' && (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col items-center justify-center">
              {colorPhotoSrc && !colorImgError ? (
                <img
                  src={colorPhotoSrc}
                  alt={colorId}
                  className="w-full max-h-[460px] object-contain rounded-xl"
                  loading="lazy"
                  decoding="async"
                  onError={() => setColorImgError(true)}
                />
              ) : (
                <div className="text-slate-500 text-sm text-center font-bold py-20">{ui.noColorImage}</div>
              )}
              <div className="mt-2 text-xs text-slate-500 font-bold">
                {selectedColorName}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="bg-white p-6 rounded-3xl shadow-xl border border-slate-100 space-y-5">
        <div>
          <h3 className="text-xl font-black text-slate-900">{ui.title}</h3>
          <p className="mt-1 text-xs font-bold leading-relaxed text-slate-500">{ui.hint}</p>
          <p className="mt-1 text-xs font-bold text-blue-700">
            {language === 'cn'
              ? '提示：勾选多种配件加入购物车时，系统会按配件种类自动拆分为独立明细行，方便在购物车里单独改数量或改颜色。'
              : language === 'jp'
                ? '複数の部品を選択した場合、カート内で個別に数量や色を変更できるよう種類ごとに分けて追加されます。'
                : 'Multiple selected accessories are added as separate cart rows so you can adjust each item’s quantity and color independently.'}
          </p>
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

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-1">
            <label className="block text-xs font-black text-slate-500 mb-2">{ui.colorMode}</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => { setColorMode('natural'); setSurface({ colorId }); }}
                className={`px-3 py-2.5 rounded-xl border text-sm font-black ${
                  colorMode === 'natural' ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                {ui.natural}
              </button>
              <button
                type="button"
                onClick={() => setColorMode('colored')}
                className={`px-3 py-2.5 rounded-xl border text-sm font-black ${
                  colorMode === 'colored' ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                {ui.colored}
              </button>
            </div>
            <div className="mt-1 text-[11px] font-bold text-slate-400">{ui.naturalHint}</div>
          </div>

          {colorMode === 'colored' && (
            useSurfaceSelector ? <div className="md:col-span-2">
              <ProductSurfaceSelector kind={surfaceKind} language={language} value={surface} allowUnpainted={false}
                onChange={value => { setSurface(value); setColorImgError(false); }} />
              {surface.surfaceProcess === 'anodized' && surfaceKind === 'accessory' && hasColoredEligibleRows
                && <p className="mt-2 text-xs text-red-600">{language === 'cn' ? '当前清单包含不能阳极氧化的彩色配件，请改选水性漆或拆分清单。' : 'This selection includes colored accessories that cannot be anodized. Choose water-based paint or split the selection.'}</p>}
            </div> : <div>
              <label className="block text-xs font-black text-slate-500 mb-2">{ui.color}</label>
              <select
                value={colorId}
                onChange={(e) => {
                  setColorId(e.target.value);
                  setColorImgError(false);
                }}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white font-bold"
              >
                {PROFILE_COLORS.filter((c) => c.id !== 'natural').map((c) => (
                  <option key={c.id} value={c.id}>{c.name[language]}</option>
                ))}
              </select>
            </div>
          )}

          <div className={colorMode === 'colored' ? '' : 'md:col-span-2'}>
            <label className="block text-xs font-black text-slate-500 mb-2">{ui.search}</label>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={ui.search}
              className="w-full border border-slate-200 rounded-xl px-3 py-2.5 bg-white font-bold"
            />
          </div>
        </div>
        {surfaceError && <p role="alert" className="text-sm font-bold text-red-600">{surfaceError}</p>}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-bold text-slate-700">
            {ui.selectedSeries}: <span className="text-slate-900">{selectedSeriesText}</span>
          </div>
          <button
            type="button"
            onClick={() => setQtyMap({})}
            disabled={!summary.totalQuantity}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-black text-slate-600 disabled:opacity-40"
          >
            {ui.clear}
          </button>
        </div>

        <div className="text-center text-base md:text-lg font-black text-rose-700 bg-rose-50 border-2 border-rose-300 rounded-xl px-4 py-2">
          {ui.freeShippingNotice}
        </div>

        <p className="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">{ui.batchRule}</p>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-slate-50 text-left">
                <th className="p-2 border border-slate-200">{ui.code}</th>
                <th className="p-2 border border-slate-200">{ui.item}</th>
                <th className="p-2 border border-slate-200">{ui.fitModel}</th>
                <th className="p-2 border border-slate-200">{ui.image}</th>
                <th className="p-2 border border-slate-200">{ui.unit}</th>
                <th className="p-2 border border-slate-200">{ui.bulk}</th>
                {SHOW_STOREFRONT_INVENTORY && <th className="p-2 border border-slate-200">{ui.stock}</th>}
                <th className="p-2 border border-slate-200">{ui.qty}</th>
                <th className="p-2 border border-slate-200">{ui.subtotal}</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={SHOW_STOREFRONT_INVENTORY ? 9 : 8} className="p-6 text-center text-slate-500 font-bold">
                    {ui.empty}
                  </td>
                </tr>
              )}
              {filteredRows.map((row, rowIndex) => {
                const qty = Math.max(0, Number(qtyMap[row.key] ?? 0));
                const unitPrice = resolveAccessoryUnitPrice(row, colorMode, qty, shaftLengthMm, user?.membershipLevel);
                const isBulk = !row.naturalOnly && qty > 0 && isAccessoryBulkEligible(qty, user?.membershipLevel);
                const kitTotal = kitEnabled[row.key] === false ? 0 : kitLinesTotal(buildAccessoryKitLines(row.defId, row.series, qty, colorMode, language, `${row.defId}::${row.series}`, user?.membershipLevel, { colorId: surface.colorId }));
                const subtotal = roundKitMoney(round1(unitPrice * qty) + kitTotal);
                const previousRow = filteredRows[rowIndex - 1];
                const startsGroup = !previousRow || previousRow.defId !== row.defId;
                const catalogUnit = row.naturalOnly || colorMode === 'natural' ? row.price.natural : row.price.colored;
                const catalogBulk = row.naturalOnly || colorMode === 'natural' ? row.price.naturalBulk : row.price.coloredBulk;
                const stock = inventoryByRowKey[row.key] || 0;
                return (
                  <tr
                    key={row.key}
                    className={`odd:bg-white even:bg-slate-50/60 ${startsGroup && rowIndex > 0 ? 'border-t-2 border-slate-200' : ''}`}
                  >
                    <td className="p-2 border border-slate-100 font-black whitespace-nowrap">{row.codeLabel?.[language] || `${row.code}号`}{accessoryProperName(row.defId, language) && <span className="ml-2 text-xs font-semibold text-slate-600 whitespace-normal">{accessoryProperName(row.defId, language)}</span>}</td>
                    <td className="p-2 border border-slate-100">
                      <div className={`font-semibold ${startsGroup ? 'text-slate-900' : 'text-slate-600'}`}>{row.name[language]}</div>
                      {row.lengthPriced && (
                        <label className="mt-2 flex items-center gap-2 text-xs">
                          {language === 'cn' ? '长度' : language === 'jp' ? '長さ' : 'Length'}
                          <DraftNumberInput aria-label="8mm shaft length (mm)" type="number" min={1} max={3000} step={1} value={shaftLengthMm} onChange={e => setShaftLengthMm(Math.max(1, Math.min(3000, Math.round(Number(e.target.value) || 1))))} className="w-20 rounded border border-slate-200 px-2 py-1" /> mm
                        </label>
                      )}
                      {row.naturalOnly && <div className="text-[11px] text-slate-500">{language === 'cn' ? '原色 · 不按型材系列区分' : language === 'jp' ? '原色・シリーズ共通' : 'Natural · all series'}</div>}
                      <AccessoryKitOption defId={row.defId} series={row.series} language={language} enabled={kitEnabled[row.key] !== false} onChange={enabled => setKitEnabled(previous => ({ ...previous, [row.key]: enabled }))} />
                      {row.note && <div className="text-[11px] text-slate-500">{row.note}</div>}
                      {row.installVideoUrl && (
                        <a
                          href={row.installVideoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2 py-1 text-[11px] font-black text-brand-700 hover:bg-brand-100"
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
                    <td className="p-2 border border-slate-100">
                      <span className={`inline-flex items-center rounded-lg px-2 py-1 text-xs font-black ${startsGroup ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                        {getAccessoryRowSeriesLabel(row, language)}
                      </span>
                    </td>
                    <td className="p-2 border border-slate-100">
                      <div
                        className="w-16 h-12 rounded-lg border border-slate-200 bg-white overflow-hidden relative cursor-zoom-in"
                        onClick={() => {
                          const src = ACCESSORY_CODE_IMAGE_MAP[row.imageKey || row.defId] || ACCESSORY_CODE_IMAGE_MAP[String(row.code)] || '';
                          if (src) setZoomPreview({ src, alt: row.name[language] });
                        }}
                      >
                        <img
                          src={ACCESSORY_CODE_IMAGE_MAP[row.imageKey || row.defId] || ACCESSORY_CODE_IMAGE_MAP[String(row.code)] || ''}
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
                    <td className="p-2 border border-slate-100 whitespace-nowrap">¥{catalogUnit.toFixed(2)}{row.lengthPriced ? '/m' : ''}</td>
                    <td className="p-2 border border-slate-100 whitespace-nowrap">¥{catalogBulk.toFixed(2)}{row.lengthPriced ? '/m' : ''}</td>
                    {SHOW_STOREFRONT_INVENTORY && <td className="p-2 border border-slate-100">
                      {colorMode === 'natural' && inventoryLoaded ? (
                        <span
                          data-testid={`accessory-inventory-${row.key}`}
                          className={`font-black ${stock > 0 ? 'text-emerald-700' : 'text-amber-700'}`}
                        >
                          {stock} {ui.pieces}
                        </span>
                      ) : colorMode === 'natural' ? <span className="text-slate-400">-</span> : null}
                    </td>}
                    <td className="p-2 border border-slate-100">
                      <DraftNumberInput
                        type="number"
                        min={0}
                        value={qty}
                        aria-label={`${row.name[language]} ${getAccessoryRowSeriesLabel(row, language)}`}
                        onChange={(e) => setQtyMap((prev) => setAccessoryQuantity(prev, row.key, Number(e.target.value)))}
                        className={`w-20 border rounded-lg px-2 py-1 ${selectedRows.has(row.key) ? 'border-blue-400 bg-blue-50' : 'border-slate-200'}`}
                      />
                    </td>
                    <td className="p-2 border border-slate-100 font-black text-slate-800 whitespace-nowrap">
                      ¥{subtotal.toFixed(2)} {isBulk ? <span className="text-[10px] text-emerald-600">(Bulk)</span> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <div className="text-sm font-bold text-slate-700">
            {ui.totalQty}: <span className="text-slate-900">{baseSummary.totalQuantity}</span>{language === 'cn' ? ` 件配件 + ${kitLines.reduce((sum, line) => sum + line.quantity, 0)}套螺丝螺母` : ` + ${kitLines.reduce((sum, line) => sum + line.quantity, 0)} kit parts`}
          </div>
          <div className="text-lg font-black text-slate-900">
            {ui.total}: ¥{summary.total.toFixed(2)}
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
                  ? `✓ 已按种类拆分加入 ${addedBatchCount} 项配件（可继续换颜色选购其他配件）`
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
        <div className="max-w-5xl max-h-[88vh] bg-white rounded-2xl shadow-2xl p-3" onClick={(e) => e.stopPropagation()}>
          <img src={zoomPreview.src} alt={zoomPreview.alt} className="max-w-[calc(100vw-96px)] max-h-[calc(88vh-24px)] object-contain rounded-xl" />
        </div>
      </div>
    )}
    </>
  );
};

export default AccessoryQuoteEditor;
