import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import FactorySheet from '../components/FactorySheet';
import { INITIAL_PRODUCTS } from '../constants';
import { ACCESSORY_ROWS } from '../data/accessoryCatalog';
import { ProductType, type CartItem, type Language } from '../types';
import { diyScrewFulfillmentRows, groupDiyScrewCartItems } from '../utils/cartAccessories';
import { getAccessoryCartDisplayTitle, repriceAccessoryCartItem } from '../utils/accessoryCart';
import { findManualScrew } from '../utils/designerManualScrews';

const accessory = {
  id: 'accessory', type: ProductType.ACCESSORY, basePrice: 0, imageUrl: '',
  name: { cn: '配件', en: 'Accessories', jp: '部品' }, description: { cn: '', en: '', jp: '' },
};
const paint = {
  colorId: 'green', colorNames: { cn: '订单松绿', en: 'Saved green', jp: '保存した緑' },
  surfaceProcess: 'water_based', surfaceProcessName: '水性漆',
};
function screw(id: string, quantity: number, unitPrice: number, surface: object): CartItem {
  const subtotal = quantity * unitPrice;
  return {
    id, product: accessory, quantity: 1, totalPrice: subtotal,
    config: { type: 'profile_accessory', profileSize: '3030', screwHead: 'socket_cylinder', screwLengthMm: 45,
      lines: [{ id: '10_3030_m8x45_cap::3030', code: 10, quantity, unitPrice, subtotal }], ...surface },
  };
}
const painted = screw('p', 3, 1.25, paint);
const natural = screw('n', 2, 0.75, { colorId: 'natural', colorName: '银白' });
const profile: CartItem = {
  id: 'drilled', product: INITIAL_PRODUCTS.find(item => item.id === 'p2')!, quantity: 5, totalPrice: 100,
  config: { variantId: '3030', length: 600, colorId: 'natural', finish: 'oxidized', tapping: { left: [], right: [] },
    holes: [{ id: 'h', side: 'A', type: 'countersunk', positionMm: 20 }] },
};
const render = (cart: CartItem[], showPrice = true, language: Language = 'cn') =>
  renderToStaticMarkup(<FactorySheet cart={cart} user={null} language={language} showPrice={showPrice}
    orderRef="SCREW" dateStr="2026-12-18" shippingFee={0} include304Screws />);
const summary = (html: string) => html.split('data-testid="factory-screw-summary"')[1]?.split('</table>')[0] || '';
const original = [profile, painted, natural];
const before = JSON.stringify(original);
for (const showPrice of [true, false]) {
  const html = render(original, showPrice);
  const block = summary(html);
  assert.match(html, /螺丝配件提醒：需要配螺丝/);
  assert.doesNotMatch(html, /304螺丝及弹性配件费/);
  assert.match(block, /购买数量 5/);
  assert.match(block, /预估配发 7/);
  assert.equal(block.match(/M8×45/g)?.length, 2);
  assert.match(block, /订单松绿.*水性漆/);
  assert.match(block, /银白/);
  if (showPrice) {
    assert.match(block, /￥1\.25.*￥3\.75/);
    assert.match(block, /￥0\.75.*￥1\.50/);
    assert.match(block, /￥5\.25/);
    assert.match(html, /￥105\.25/);
  } else assert.doesNotMatch(html, /[￥¥]|单价|小计/);
}
assert.equal(JSON.stringify(original), before, 'PDF must not mutate the saved order');
const reverted = screw('reverted', 1, 0.75, { colorId: 'natural', colorNames: { cn: '本色／不上色' } });
const sameFinish = summary(render([natural, reverted]));
assert.equal(sameFinish.match(/M8×45/g)?.length, 1, 'returned to natural and original silver are one finish');
assert.match(sameFinish, /购买数量 3.*￥2\.25/);
assert.equal(summary(render([natural, screw('other-price', 1, 0.5, { colorId: 'natural' })]))
  .match(/M8×45/g)?.length, 2, 'different historical prices must stay separate');
const legacy = summary(render([painted]));
assert.match(legacy, /购买数量 3.*订单松绿/);
assert.doesNotMatch(legacy, /预估配发|备用/);

function loose(id: string, manualScrewId: string, quantity: number, unitPrice: number): CartItem {
  const spec = findManualScrew(manualScrewId)!;
  const subtotal = unitPrice * quantity;
  return {
    id, product: accessory, quantity, totalPrice: subtotal,
    config: { type: 'profile_accessory', manualScrewId, profileSize: spec.profileSize,
      screwHead: spec.screwHead, screwLengthMm: spec.lengthMm, ...paint,
      lines: [{ id: `${manualScrewId}::${spec.profileSize}`, code: 10, quantity, unitPrice, subtotal }] },
  };
}
const short = loose('short', '10_2020_m5x8_cap', 4, 1);
const countersunk = loose('cs', '10_2020_m6x20_cs', 2, 1);
const spring = loose('spring', '10_3030_m8x20_btn', 3, 1.25);
const goldScrews = ['10_3030_m8x20_btn', '10_3030_m8x45_cap'].map(id => {
  const item = loose(id, id, 4, 1.25);
  Object.assign(item.config, {
    colorId: 'apple_gold', colorNames: { cn: '金色(苹果金)', en: 'Apple Gold', jp: 'アップルゴールド' },
    surfaceProcess: 'anodized', surfaceProcessName: '喷砂阳极氧化',
  });
  return item;
});
for (const lang of ['cn', 'en', 'jp'] as const) {
  const block = summary(render(goldScrews, true, lang));
  assert.match(block, /M8×20/);
  assert.match(block, /M8×45/);
  assert.equal(block.match(/苹果金|Apple Gold|アップルゴールド/g)?.length, 2);
  assert.doesNotMatch(block, /氧化|anodiz|アルマイト|陽極|水性|water-based/i);
  if (lang === 'cn') assert.match(block, /购买数量 8.*配发数量 8.*￥10\.00/);
}
const edited = repriceAccessoryCartItem(short, 5, 'cn');
assert.equal(edited.config.manualScrewId, '10_2020_m5x8_cap');
assert.match(summary(render([edited])), /配发数量 5.*M5×8/);
assert.match(getAccessoryCartDisplayTitle(spring, 'cn'), /M8×20.*弹性.*手动添加/);
for (const standalone of [[short, countersunk, spring], [profile, short, countersunk, spring]]) {
  const manual = summary(render(standalone));
  assert.match(manual, /购买数量 9.*配发数量 9.*手动添加的 9 颗按购买数量配发/);
  assert.match(manual, /M5×8 圆柱头内六角螺丝.*订单松绿.*水性漆.*￥1\.00.*￥4\.00/);
  assert.match(manual, /M6×20 沉头内六角螺丝/);
  assert.match(manual, /M8×20.*弹性/);
  assert.doesNotMatch(manual, /M6×30|M6×8|M8×45|备用|预估配发/);
  assert.doesNotMatch(render(standalone, false), /[￥¥]|单价|小计|304螺丝及弹性配件费|含备用/);
}
const extras = [loose('extra1', '10_3030_m8x45_cap', 2, 1.25), loose('extra2', '10_3030_m8x45_cap', 4, 1.25)];
const combined = [extras[0], profile, painted, extras[1]];
const combinedBefore = JSON.stringify(combined);
const grouped = groupDiyScrewCartItems(combined);
assert.equal(grouped.length, 3);
assert.deepEqual(diyScrewFulfillmentRows(grouped).map(r => [r.manualScrewId, r.quantity, r.packingQuantity, r.totalPrice]),
  [['10_3030_m8x45_cap', 6, 6, 7.5], [undefined, 3, 7, 3.75]]);
const combinedSheet = summary(render(combined));
assert.match(combinedSheet, /购买数量 9.*预估配发 13.*￥11\.25/);
assert.match(combinedSheet, /按孔位预计配发 7 颗.*手动添加的 6 颗按购买数量配发/);
assert.equal(combinedSheet.match(/M8×45/g)?.length, 2);
assert.equal(JSON.stringify(combined), combinedBefore, 'manual and automatic screw orders remain unchanged');
const old = screw('old', 1, 0.75, {});
Object.assign(old.config.lines[0], paint);
assert.match(summary(render([old])), /订单松绿.*水性漆.*￥0\.75/);
assert.match(summary(render([old], false, 'en')), /Saved green.*Water-based paint/);
assert.match(summary(render([old], false, 'jp')), /保存した緑.*水性塗装/);
const furniture: CartItem = {
  id: 'finished', product: INITIAL_PRODUCTS.find(item => item.id === 'p8')!, quantity: 2, totalPrice: 1500,
  config: { type: 'finished_furniture', finishedFurnitureCategory: 'finished_furniture',
    productionItems: [screw('hidden', 4, 1.25, { ...paint, hideComponentPrice: true })] },
};
const hidden = summary(render([furniture]));
assert.match(hidden, /购买数量 8.*订单松绿/);
assert.doesNotMatch(hidden, /[￥¥]|单价|小计/);
const mixed = summary(render([furniture, painted]));
assert.equal(mixed.match(/订单松绿/g)?.length, 2, 'Hidden and priced amounts stay separate');
assert.match(mixed, /￥3\.75/);
assert.doesNotMatch(mixed, /￥10\.00|￥13\.75/);
const regular: CartItem = {
  id: 'from-catalog', product: accessory, quantity: 1, totalPrice: 3.75,
  config: { type: 'profile_accessory', colorMode: 'colored', ...paint, totalQuantity: 6,
    lines: [
      { ...paint, id: '10_3030_m8x45_cap::3030', code: 10, name: 'M8×45 圆柱头', quantity: 3, subtotal: 3.75 },
      { id: 'kit', name: '套装螺丝', kitRole: 'screw', quantity: 2, subtotal: 0 },
      { id: ACCESSORY_ROWS.find(row => row.naturalOnly)!.key, name: '原色专供件', quantity: 1, subtotal: 0 },
    ] },
};
const card = render([regular], false);
assert.match(card, /M8×45 圆柱头.*订单松绿 · 水性漆/);
assert.equal(card.match(/原色 · 不上漆/g)?.length, 2);
assert.doesNotMatch(card, /[￥¥]/);

// Checkout reuses the same sheet for a priced customer copy and a factory copy.
// Check both structured amounts and commercial text stored in old cart labels.
const purchased: CartItem = {
  id: 'purchased', product: { ...accessory, type: ProductType.STOREFRONT_SKU }, quantity: 2, totalPrice: 197.52,
  config: { type: 'storefront_sku', unitPrice: 98.76, optionLabels: [{ cn: 'M8', en: 'M8', jp: 'M8' }] },
};
const milling: CartItem = {
  ...profile, config: { ...profile.config, variantId: '2047', holes: [], aPillarMilling: { specId: 'narrow_double', face: 'B' },
    remark: '左侧朝上；单价¥18.77/套' },
};
const unconfirmed: CartItem = {
  id: 'pending', product: accessory, quantity: 1, totalPrice: 0,
  config: { type: 'profile_accessory', priceStatus: 'pending', totalQuantity: 5, lines: [
    { id: 'support', quantity: 1, name: '层板托 · 彩色截面彩色 · 12元/米 · 480mm' },
    { id: 'bolt', quantity: 2, name: '配套螺丝 · 套装五折', kitRole: 'screw' },
    { id: 'nut', quantity: 2, name: 'M6 Nut · Kit 50%', kitRole: 'nut' },
  ] },
};
const workOrder = [purchased, milling, unconfirmed];
for (const language of ['cn', 'en', 'jp'] as const) {
  const customer = render(workOrder, true, language);
  assert.match(customer, /98\.76.*197\.52/);
  assert.match(customer, /\+16(?:元\/米|\/m)/);
  assert.match(customer, /¥0/);
  const factory = render(workOrder, false, language);
  assert.doesNotMatch(factory, /[￥¥]|元\/米|\+16\/m|单价|小计|套装五折|Kit 50%|98\.76|197\.52|18\.77|付款方式/);
  assert.match(factory, /左侧朝上/);
  assert.match(factory, /factory-a-pillar-summary[^>]*>[^<]*25\s?mm/);
  assert.match(factory, /M8/);
  assert.match(factory, /未确认部件|未確認部品|Verify this part/);
  assert.match(factory, /层板托 · 彩色截面彩色 · 480mm.*配套螺丝.*M6 Nut/);
}
console.log('Factory sheet screw purchase, packing, color, kit and hidden-price checks passed.');
