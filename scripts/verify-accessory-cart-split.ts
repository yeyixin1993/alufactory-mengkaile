import assert from 'node:assert/strict';
import { ACCESSORY_ROWS } from '../data/accessoryCatalog';
import { ProductType, type CartItem, type Product } from '../types';
import { summarizeAccessoryQuote } from '../utils/accessoryQuote';
import {
  buildSingleAccessoryCartItem,
  getAccessoryCartDisplayTitle,
  normalizeAccessoryCartItems,
  repriceAccessoryCartItem,
} from '../utils/accessoryCart';

const accessoryProduct: Product = {
  id: 'accessory',
  type: ProductType.ACCESSORY,
  name: { cn: '铝型材配件', en: 'Aluminum Profile Accessories', jp: 'アルミプロファイルアクセサリー' },
  description: { cn: '', en: '', jp: '' },
  basePrice: 0,
  imageUrl: '/images/accessory/accessory_codes.jpg',
};

// 1. Legacy bundled multi-SKU cart item (exact scenario from user screenshot: No.1 x 104 + No.5 x 20 + included No.1 kit 208+208 = 540, outer qty = 1)
const legacyBundled: CartItem = {
  id: 'legacy-bundle-1',
  product: accessoryProduct,
  quantity: 1,
  totalPrice: 182,
  config: {
    type: 'profile_accessory',
    cartEntryId: 'entry-legacy-bundle-1',
    cartAddedAt: '2026-12-20T12:48:02.000Z',
    profileSize: '3030',
    colorMode: 'natural',
    quantities: { '1::3030': 104, '5::3030': 20 },
    kitEnabled: { '1::3030': true, '5::3030': true },
    totalQuantity: 540,
    unitTotal: 182,
    lines: [
      { id: '1::3030', code: 1, name: '1号 外置角码（含螺丝） · 适配型号 3030', series: '3030', imageKey: '1', quantity: 104, unitPrice: 1.5, subtotal: 156, isBulk: true },
      { id: '5::3030', code: 5, name: '5号 内置角槽连接件（隐藏角码 · 含顶丝） · 适配型号 3030', series: '3030', imageKey: '5', quantity: 20, unitPrice: 1.3, subtotal: 26, isBulk: true },
      { id: 'included_no1_screw::3030', code: 10, name: '1号配套螺丝（规格待补） · 已含配发，不另收费', series: '3030', quantity: 208, unitPrice: 0, subtotal: 0, isBulk: true, kitParentKey: '1::3030', kitRole: 'screw', originalUnitPrice: 0 },
      { id: 'included_no1_nut::3030', code: 10, name: '1号配套螺母（规格待补） · 已含配发，不另收费', series: '3030', quantity: 208, unitPrice: 0, subtotal: 0, isBulk: true, kitParentKey: '1::3030', kitRole: 'nut', originalUnitPrice: 0 },
    ],
  },
};

const split = normalizeAccessoryCartItems([legacyBundled]);
assert.equal(split.length, 2, 'Legacy bundled accessory item must split into 2 categorized CartItems');
assert.equal(split[0].quantity, 104, 'First split item carries actual No.1 quantity (104), not 1');
assert.equal(split[0].totalPrice, 156);
assert.equal(split[0].config.lines.length, 3, 'No.1 retains its own 2 kit lines');
assert.equal(split[0].config.totalQuantity, 520, '104 + 208 + 208 = 520');
assert.match(getAccessoryCartDisplayTitle(split[0], 'cn'), /1号.*3030/);

assert.equal(split[1].quantity, 20, 'Second split item carries actual No.5 quantity (20), not 1');
assert.equal(split[1].totalPrice, 26);
assert.equal(split[1].config.lines.length, 1, 'No.5 does not inherit No.1 kit lines');
assert.equal(split[1].config.totalQuantity, 20);
assert.match(getAccessoryCartDisplayTitle(split[1], 'cn'), /5号.*3030/);

// Idempotence: normalizing again returns exact same array reference
assert.equal(normalizeAccessoryCartItems(split), split, 'Already normalized accessory rows pass through by reference');

// 2. Quantity adjustment in cart crosses >= 20 bulk threshold & scales kits independently
const row2_2020 = ACCESSORY_ROWS.find(r => r.key === '2::2020')!;
const item2 = buildSingleAccessoryCartItem({
  id: 'acc-2-2020',
  product: accessoryProduct,
  row: row2_2020,
  quantity: 10,
  colorMode: 'natural',
  surface: { colorId: 'natural' },
  kitEnabled: true,
  language: 'cn',
});
assert.equal(item2.quantity, 10);
assert.equal(item2.config.lines[0].isBulk, false);

const repricedBulk = repriceAccessoryCartItem(item2, 20, 'cn', 'standard');
assert.equal(repricedBulk.quantity, 20);
assert.equal(repricedBulk.config.lines[0].quantity, 20);
assert.equal(repricedBulk.config.lines[0].isBulk, true, 'Crossing 20 pcs in cart activates bulk pricing');
assert(
  repricedBulk.config.lines[0].unitPrice < item2.config.lines[0].unitPrice,
  'Bulk unit price must be lower than retail unit price',
);

// 3. Inline color switch in cart updates only that item's color, coating metadata, and colored tier price
const repricedColored = repriceAccessoryCartItem(repricedBulk, 20, 'cn', 'standard', {
  colorMode: 'colored',
  surface: {
    colorId: 'green',
    surfaceProcess: 'water_based',
    surfaceProcessName: '喷砂高定水性漆',
    colorNames: { cn: '松绿', en: 'Pine Green', jp: 'パイングリーン' },
  },
});
assert.equal(repricedColored.config.colorMode, 'colored');
assert.equal(repricedColored.config.colorId, 'green');
assert.equal(repricedColored.config.surfaceProcess, 'water_based');
assert(repricedColored.totalPrice > repricedBulk.totalPrice, 'Colored tier reprices higher than natural tier');

console.log('PASS: bundled multi-SKU accessory splitting, exact per-SKU quantities, localized display titles, bulk-threshold repricing, and inline color switching.');

for (const [key, qty, expected] of [
  ['10_3030_m8x45_cap::3030', 1, 0.75], ['10_2020_m5_tnut::2020', 21, 6.93],
] as const) {
  const row = ACCESSORY_ROWS.find(r => r.key === key)!;
  const quote = summarizeAccessoryQuote({ [key]: qty }, 'natural', 'cn');
  const cart = buildSingleAccessoryCartItem({
    product: accessoryProduct, row, quantity: qty, colorMode: 'natural', surface: { colorId: 'natural' }, language: 'cn',
  });
  assert.equal(quote.total, expected, 'Accessory quote must preserve cents');
  assert.equal(cart.totalPrice, expected);
  assert.equal(cart.config.lines[0].subtotal, expected);
}
