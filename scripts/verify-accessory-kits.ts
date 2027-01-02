import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import { buildAccessoryKitLines, getAccessoryKit, kitLinesTotal, scaleAccessoryKitConfig, withIncludedAccessoryPacking } from '../utils/accessoryKit';
import { ACCESSORY_ROWS, CUSTOMER_ACCESSORY_ROWS } from '../data/accessoryCatalog';
import { getDesignerKitLines, buildProductionData, normalizeDesignItems, buildImportedComponentCartItem, calculatePrice, itemsFromProductionWorkbook } from '../components/DIYDesigner';
import { createNo3ShelfBracket } from '../utils/designerShelfBracket';
import { isNo3ShelfBracket } from '../utils/designerShelfBracketModel';
import { buildProductionXlsx } from '../utils/productionXlsx';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import FactorySheet from '../components/FactorySheet';
import { ProductType } from '../types';
import { groupDiyAccessoryCartItems, isDiyScrewAccessory } from '../utils/cartAccessories';
import { buildSingleAccessoryCartItem, repriceAccessoryCartItem } from '../utils/accessoryCart';

for (const series of ['1515', '2020', '3030']) {
  for (const def of ['2', '7L', '7T', '9']) {
    const lines = buildAccessoryKitLines(def, series, 3, 'natural', 'cn');
    const ratio = def === '2' ? 2 : def === '9' ? 3 : 4;
    assert.equal(lines[0].quantity, ratio * 3);
    assert.equal(lines[0].unitPrice, lines[0].originalUnitPrice / 2);
    assert.equal(lines.length, def === '9' ? 1 : 2);
    if (lines[1]) { assert.equal(lines[1].quantity, ratio * 3); assert.equal(lines[1].unitPrice, lines[1].originalUnitPrice / 2); }
  }
}
assert.equal(kitLinesTotal(buildAccessoryKitLines('2', '2020', 1, 'natural', 'cn')), 1);
assert.equal(kitLinesTotal(buildAccessoryKitLines('2', '2020', 10, 'natural', 'cn')), 6.6);
assert.equal(buildAccessoryKitLines('2', '2020', 10, 'natural', 'cn')[0].unitPrice, .165);
for (const def of ['1', '2', '3', '7L', '7T', '9']) assert.equal(getAccessoryKit(def, '4040'), null);
// Keep packing lists aligned with the current No.1/3 catalog definitions.
for (const def of ['1', '3']) {
  assert.equal(getAccessoryKit(def, '2020')?.screw.key, '10_2020_m5x10_cap::2020');
  assert.equal(getAccessoryKit(def, '3030')?.screw.key, '10_3030_m6x12_cap::3030');
}
assert.equal(getAccessoryKit('3', '1515')?.screw.key, '10_1515_m4x8_cap::1515');
assert.equal(getAccessoryKit('7L', '3030')?.screw.key, '10_3030_m6x12_cap::3030');
const item: any = { id: 'kit-test', kind: 'extruded_connector', quantity: 2, colorId: 'natural', accessoryProfileSize: '2020', position: [0,0,0], rotation: [0,0,0] };
assert.deepEqual(getDesignerKitLines(item), buildAccessoryKitLines('2', '2020', 2, 'natural', 'cn'));
assert.deepEqual(getDesignerKitLines({ ...item, installationKit: false }), []);
assert.equal(normalizeDesignItems([{ ...item, installationKit: false }])[0].installationKit, false);
const kit = getDesignerKitLines(item);
const cfg = { quantities: { '2::2020': 2 }, lines: kit, unitTotal: kitLinesTotal(kit), totalQuantity: 8 };
const scaled = scaleAccessoryKitConfig(cfg, 3);
assert.equal(scaled.lines[0].quantity, 12);
assert.equal(scaled.unitTotal, cfg.unitTotal * 3);
assert.equal(cfg.lines[0].quantity, 4);
assert.equal(isDiyScrewAccessory({ product: {type: ProductType.ACCESSORY}, config: cfg } as any), false);
const production = buildProductionData([{ ...item, installationKit: false }], 'cn');
const bytes = buildProductionXlsx(production);
const xml = Object.values(unzipSync(bytes)).map(bytes => strFromU8(bytes)).join('');
assert.match(xml, /配套安装件/);
assert.match(xml, /否/);
assert.equal(buildProductionData([item], 'cn').parts[0].installationKitLines[0].quantity, 4);
console.log('Accessory kits: ratios, exact SKUs, discount/bulk precision, cart scaling, designer, no screw-estimate overlap, XLSX export passed.');

for (const def of ['1', '3']) {
  const included = buildAccessoryKitLines(def, '2020', 4, 'colored', 'cn');
  assert.deepEqual(included.map(line => line.quantity), [8,8]);
  assert.equal(kitLinesTotal(included), 0);
}

// 海洋板全盖板场景：每个 3号角码改配 1 螺丝 + 1 螺母 + 1 颗 M5×12 自攻螺丝，全部随件配发不另收费。
for (const series of ['2020', '3030']) {
  const cover = buildAccessoryKitLines('3', series, 4, 'natural', 'cn', `3::${series}`, undefined, { boardCover: true });
  assert.deepEqual(cover.map(line => line.kitRole), ['screw', 'nut', 'self_tap'], `全盖板 3号(${series}) 应为螺丝+螺母+自攻三行`);
  assert.deepEqual(cover.map(line => line.quantity), [4, 4, 4], `全盖板 3号(${series}) 每样 1 颗 × 4 件`);
  assert.equal(cover[2].id, '10_2020_m5x12_st::2020', '自攻螺丝必须是 M5×12 自攻行');
  assert.equal(cover[2].series, '2020', '自攻螺丝统一走 2020 档');
  assert.equal(kitLinesTotal(cover), 0, '全盖板配套随件配发不另收费');
  // 常规 3号（非全盖板）仍是 2 螺丝 + 2 螺母，不受影响。
  const normal = buildAccessoryKitLines('3', series, 4, 'natural', 'cn');
  assert.deepEqual(normal.map(line => line.kitRole), ['screw', 'nut'], `常规 3号(${series}) 仍为螺丝+螺母两行`);
  assert.deepEqual(normal.map(line => line.quantity), [8, 8], `常规 3号(${series}) 每样 2 颗 × 4 件`);
}
assert.equal(CUSTOMER_ACCESSORY_ROWS.some(row => row.defId === '10_2020_m5x12_st'), true, 'M5×12 自攻螺丝必须上架为可购配件');
const selfTapRow = ACCESSORY_ROWS.find(row => row.defId === '10_2020_m5x12_st')!;
assert.deepEqual([selfTapRow.price.natural, selfTapRow.price.colored, selfTapRow.price.naturalBulk, selfTapRow.price.coloredBulk], [0.5, 1, 0.33, 0.8], 'M5×12 自攻螺丝定价与其它 2020 螺丝一致');
console.log('Board-cover No.3 kit (1 screw + 1 nut + 1 self-tap) and standalone No.3 kit unchanged.');
const historical: any = { id: 'old-included', product: { id: 'accessory', type: ProductType.ACCESSORY, name: { cn: '铝型材配件', en: 'Accessories', jp: '部品' } }, quantity: 1, totalPrice: 4, config: { type: 'profile_accessory', profileSize: '2020', totalQuantity: 4, unitTotal: 4, lines: [{ id: '1', code: 1, name: '1号角码', quantity: 4, subtotal: 4 }] } };
const repaired: any = withIncludedAccessoryPacking(historical, 'cn');
assert.equal(repaired.config.lines.length, 3);
assert.equal(repaired.config.lines[1].quantity, 8);
assert.equal(repaired.totalPrice, 4);
assert.equal(historical.config.lines.length, 1);
assert.equal((withIncludedAccessoryPacking(repaired, 'cn').config as any).lines.length, 3);
assert.equal((withIncludedAccessoryPacking({ ...historical, config: { ...historical.config, installationKit: false } }, 'cn').config as any).lines.length, 1);
const html = renderToStaticMarkup(React.createElement(FactorySheet, { cart: [historical], user: null, language: 'cn', orderRef: 'KIT-TEST', dateStr: '2026-10-20', shippingFee: 0 }));
assert.match(html, /M5×10 圆柱头内六角螺丝/);
assert.match(html, /M5 T型螺母/);
assert.match(html, /已含配发，不另收费/);
console.log('Included No.1/3, historical packing repair idempotence and actual factory-sheet render passed.');

// 全盖板 3号角码 scene item → getDesignerKitLines / production 必须带出自攻螺丝行。
for (const series of ['2020', '3030'] as const) {
  const bracket = createNo3ShelfBracket(series, `no3-${series}`) as any;
  const lines = getDesignerKitLines(bracket, 'cn');
  assert.deepEqual(lines.map(l => l.kitRole), ['screw', 'nut', 'self_tap'], `全盖板 3号 scene(${series}) 走盖板式套件`);
  assert.equal(kitLinesTotal(lines), 0, `全盖板 3号(${series}) 配套不另收费，落地价不变`);
  const part = buildProductionData([bracket], 'cn').parts[0];
  assert.deepEqual(part.installationKitLines.map(l => l.name), lines.map(l => l.name), '生产清单同步含自攻螺丝行');
}
// 非盖板式 3号（带源网格的导入件，如凳子固定支座）不判成全盖板，套件按默认 2+2 计算。
const stoolBracket: any = { id: 'stool-no3', kind: 'imported_component', variantId: 'catalog-no3', name: '3号角码', accessoryProfileSize: '3030', colorId: 'natural', quantity: 1, sourceMesh: { source: { vertices: [] } }, position: [0, 0, 0], rotation: [0, 0, 0] };
assert.equal(isNo3ShelfBracket(stoolBracket), false, '带源网格的导入件不得被判成全盖板 3号');
assert.deepEqual(buildAccessoryKitLines('3', '3030', 1, 'natural', 'cn', '3::3030', undefined, { boardCover: isNo3ShelfBracket(stoolBracket) }).map(l => l.kitRole), ['screw', 'nut'], '凳子固定支座维持常规 2 螺丝 + 2 螺母');
console.log('Board-cover No.3 scene item carries the self-tap into production; source-mesh No.3 stays 2+2.');

for (const series of ['1515', '2020', '3030']) {
  for (const def of ['1', '2', '3', '7L', '7T', '9']) {
    if (!getAccessoryKit(def, series)) continue;
    const lines = buildAccessoryKitLines(def, series, 4, 'colored', 'cn', undefined, undefined, { colorId: 'apple_gold' });
    for (const line of lines) {
      const painted = line.kitRole === 'screw';
      assert.equal(line.colorId, painted ? 'apple_gold' : undefined, line.id);
      assert.equal(line.surfaceProcess, painted ? 'water_based' : undefined, line.id);
      const price = def === '1' ? 0 : def === '3' ? (painted ? .5 : 0) : line.originalUnitPrice / 2;
      assert.equal(line.unitPrice, price, line.id);
    }
  }
}
const gold = getDesignerKitLines({ ...item, kind: 'connector', accessoryProfileSize: '3030', quantity: 4, colorId: 'apple_gold' });
assert.deepEqual(gold.map(line => [line.quantity, line.colorId, line.subtotal]), [[8,'apple_gold',0],[8,undefined,0]]);
const goldOrder = { ...historical, config: { ...historical.config, profileSize: '3030', colorMode: 'colored', colorId: 'apple_gold',
  lines: [{ ...historical.config.lines[0], series: '3030' }, ...gold] } };
const goldHtml = renderToStaticMarkup(React.createElement(FactorySheet, { cart: [goldOrder], user: null, language: 'cn', orderRef: 'KIT-GOLD', dateStr: '2026-12-29', shippingFee: 0 }));
assert.equal(goldHtml.match(/金色\(苹果金\) · 水性漆/g)?.length, 1);
assert.equal(goldHtml.match(/原色 · 不上漆/g)?.length, 1);
assert.match(goldHtml, /factory-kit-fastener-summary/);
assert.match(goldHtml, /配件配套螺丝螺母汇总/);

// Manual override checks:
// 1. Colored No.3 defaults to +¥0.50/pc paint fee on exterior screws (2 screws × 4 pcs = 8 × ¥0.50 = ¥4.00), while reverting screwColorId to 'natural' waives the paint fee (¥0) and keeps T-nuts natural.
const coloredNo3Default = buildAccessoryKitLines('3', '2020', 4, 'colored', 'cn', '3::2020', undefined, { colorId: 'green' });
assert.equal(kitLinesTotal(coloredNo3Default), 4);
assert.equal(coloredNo3Default[0].colorId, 'green');
assert.equal(coloredNo3Default[1].colorId, undefined);
const coloredNo3NaturalScrews = buildAccessoryKitLines('3', '2020', 4, 'colored', 'cn', '3::2020', undefined, { colorId: 'green', screwColorId: 'natural' });
assert.equal(kitLinesTotal(coloredNo3NaturalScrews), 0);
assert.equal(coloredNo3NaturalScrews[0].colorId, undefined);

// 2. Manual screw color & quantity override on No.2 bracket, plus price-free work-order safety.
const customNo2 = buildAccessoryKitLines('2', '2020', 2, 'colored', 'cn', '2::2020', undefined, {
  colorId: 'green',
  screwColorId: 'black',
  screwQty: 6,
  nutQty: 0,
});
assert.equal(customNo2.length, 1, 'nutQty=0 omits T-nut line');
assert.equal(customNo2[0].quantity, 6);
assert.equal(customNo2[0].colorId, 'black');
const priceFreeGoldHtml = renderToStaticMarkup(React.createElement(FactorySheet, { cart: [goldOrder], user: null, language: 'cn', showPrice: false, orderRef: 'KIT-WORK', dateStr: '2026-12-30', shippingFee: 0 }));
assert.doesNotMatch(priceFreeGoldHtml, /[￥¥]|套装五折|暂免喷漆费|仅收喷漆费|不另收费/);
console.log('Kit manual color/quantity overrides, consolidated PDF kit fastener summary, and price-free work-order checks passed.');

// No.1/3 used to auto-repair intentional zeros as though they were old orders.
for (const defId of ['1', '3']) {
  const noHardware = buildSingleAccessoryCartItem({
    product: historical.product, row: ACCESSORY_ROWS.find(row => row.key === `${defId}::2020`)!,
    quantity: 1, colorMode: 'natural', surface: { colorId: 'natural' }, language: 'cn',
    kitCustomization: { screwQty: 0, nutQty: 0 },
  });
  assert.equal(withIncludedAccessoryPacking(noHardware, 'cn').config.lines.length, 1);
}

const customBracket = (color: string, quantity: number) => ({
  ...createNo3ShelfBracket('2020', `bracket-${color}-${quantity}`),
  kitCustomization: { screwColorId: color, screwQty: quantity, nutQty: 0 },
});
const brackets = [customBracket('green', 2), customBracket('black', 1), customBracket('green', 3)];
const productionBrackets = buildProductionData(brackets, 'cn');
const restored = itemsFromProductionWorkbook(productionBrackets);
assert.deepEqual(restored.map(b => b.kitCustomization), brackets.map(b => b.kitCustomization));
const sheet = strFromU8(unzipSync(buildProductionXlsx(productionBrackets))['xl/worksheets/sheet2.xml']);
assert.match(sheet, /安装件微调记录/);
assert.match(sheet, /screwColorId/);
assert.match(sheet, /松绿/);
const grouped = groupDiyAccessoryCartItems(restored.map(bracket =>
  buildImportedComponentCartItem(bracket, calculatePrice(bracket), historical.product, 'cn')));
assert.equal(grouped.length, 2, 'Same-price screws with distinct paint must not merge');
assert.deepEqual(grouped.map(row => row.config.lines[1].colorId), ['green', 'black']);
assert.equal(grouped[0].config.kitCustomization['3::2020'].screwQty, 5);
assert.equal(grouped[0].config.kitCustomization['3::2020'].boardCover, true);
const doubled = repriceAccessoryCartItem(grouped[0], 4, 'cn');
assert.deepEqual(doubled.config.lines.slice(1).map((line: any) => [line.kitRole, line.quantity, line.colorId]),
  [['screw', 10, 'green'], ['self_tap', 4, undefined]]);
console.log('Designer kit colors, cover hardware, explicit quantities and zero overrides survive grouping, repricing and production.');
