import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { strFromU8, unzipSync } from 'fflate';
import { buildProductionData, calculatePrice, getDesignerKitLines, materializeLightCustomScene, type DIYSceneItem } from '../components/DIYDesigner';
import FactorySheet from '../components/FactorySheet';
import { ACCESSORY_ROWS, CUSTOMER_ACCESSORY_ROWS } from '../data/accessoryCatalog';
import { PROFILE_MACHINING_RATES } from '../data/profilePricing';
import { ProductType, type Product } from '../types';
import { buildSingleAccessoryCartItem, repriceAccessoryCartItem } from '../utils/accessoryCart';
import { buildAccessoryKitLines, buildEndCapKitLines, isEndCapScrewLine } from '../utils/accessoryKit';
import { diyScrewFulfillmentRows } from '../utils/cartAccessories';
import { MANUAL_SCREWS } from '../utils/designerManualScrews';
import { getLightCustomPreset } from '../utils/lightCustomPresets';
import { buildMaterialList } from '../utils/materialList';
import { calculateMirrorFrame } from '../utils/mirrorFrame';
import { buildProductionXlsx } from '../utils/productionXlsx';

const product: Product = {
  id: 'accessory', type: ProductType.ACCESSORY, name: { cn: '铝型材配件', en: 'Accessories', jp: '部品' },
  description: { cn: '', en: '', jp: '' }, basePrice: 0, imageUrl: '/images/accessory/accessory_codes.jpg',
};

for (const [series, spec, retail, bulk] of [['2020', 'M6×8', 3, 2.7], ['3030', 'M8×10', 4, 3.5]] as const) {
  const row = CUSTOMER_ACCESSORY_ROWS.find(r => r.defId === `end_cap_${series}`)!;
  const [packed] = buildAccessoryKitLines(row.defId, series, 4, 'colored', 'cn', row.key, undefined, {
    colorId: 'red', screwQty: 99, screwColorId: 'red',
  });
  assert.ok(isEndCapScrewLine(packed) && packed.name.includes(spec) && packed.name.includes('沉头'));
  assert.deepEqual([packed.quantity, packed.unitPrice, packed.subtotal, packed.surfaceProcess], [4, 0, 0, undefined]);
  assert.ok(ACCESSORY_ROWS.find(r => r.key === packed.id)?.unpaintedOnly);
  assert.ok(!CUSTOMER_ACCESSORY_ROWS.some(r => r.key === packed.id));
  assert.ok(!MANUAL_SCREWS.some(r => r.id === packed.id.split('::')[0]));

  const cart = buildSingleAccessoryCartItem({
    product, row, quantity: 4, colorMode: 'colored', language: 'cn', surface: { colorId: 'red', surfaceProcess: 'water_based' },
  });
  assert.equal(cart.totalPrice, 4 * retail);
  assert.deepEqual(cart.config.lines.slice(1), [packed]);
  const resized = repriceAccessoryCartItem(cart, 20, 'cn');
  assert.equal(resized.totalPrice, 20 * bulk);
  assert.equal(resized.config.lines[1].quantity, 20);
  assert.equal(resized.config.lines[1].subtotal, 0);
  assert.deepEqual(diyScrewFulfillmentRows([cart]), [], 'packing lines must never trigger hole spares');

  const cfg = { ...getLightCustomPreset('mirror').defaults, mirrorProfileId: series, widthMm: 600, heightMm: 1650 };
  const mirror = calculateMirrorFrame({ widthMm: 600, heightMm: 1650, thicknessMm: 5, profileId: series, colored: false });
  assert.ok(mirror.bom.find(line => line.id === 'endcap')?.spec.cn.includes(spec));
  const { items } = materializeLightCustomScene({ ...cfg, profileColorId: 'natural', accessoryColorId: 'natural' });
  const caps = items.filter(i => i.kind === 'end_cap');
  assert.equal(caps.length, 4);
  assert.equal(caps.flatMap(i => getDesignerKitLines(i)).length, 4);
  assert.equal(items.filter(i => i.kind === 'screw' && !!i.linkedHoleId).length, 4, 'long-edge joints keep their own screws');
  assert.ok(items.filter(i => i.kind === 'l_connector').every(i => getDesignerKitLines(i).length === 0));
  assert.equal(Number(items.reduce((sum, item) => sum + calculatePrice(item), 0).toFixed(1)), mirror.totalPriceCny);
  const tapCharge = items.filter(i => i.kind === 'profile').reduce((sum, p) =>
    sum + calculatePrice(p) - calculatePrice({ ...p, tappingLeft: false, tappingRight: false }), 0);
  assert.equal(Number(tapCharge.toFixed(1)), 8 * PROFILE_MACHINING_RATES.end_tapping);

  const production = buildProductionData(caps, 'cn');
  assert.equal(production.parts.length, 4);
  for (const part of production.parts) {
    assert.equal(part.installationKitLines.length, 1);
    assert.equal(part.installationKitLines[0].id, packed.id);
    assert.equal(part.installationKitLines[0].quantity, 1);
  }
  const list = buildMaterialList(production);
  assert.equal(list.totalQuantity, 4);
  assert.ok(list.sections.flatMap(s => s.rows).every(r => r.specification.includes(spec)));
  const xml = Object.values(unzipSync(buildProductionXlsx(production))).map(bytes => strFromU8(bytes)).join('');
  assert.ok(xml.includes(spec));

  // Each side of a mirror is a separate cap row. Two mirrors need exactly eight screws.
  const half = repriceAccessoryCartItem(cart, 2, 'cn');
  const pair = { ...half, config: { ...half.config, hideComponentPrice: true } };
  const doubleMirror = { ...cart, quantity: 2, config: {
    type: 'finished_furniture', finishedFurnitureCategory: 'finished_furniture', productionItems: [pair, { ...pair, id: 'other-side' }],
  } };
  for (const showPrice of [true, false]) {
    const html = renderToStaticMarkup(React.createElement(FactorySheet, {
      cart: [doubleMirror], language: 'cn', orderRef: 'CAP-TEST', dateStr: '2026-12-30', user: null, showPrice,
    }));
    assert.ok(html.includes(spec) && html.includes('端盖随件沉头螺丝'));
    assert.match(html, /共 8 颗配套紧固件/);
    assert.ok(html.includes(`${series}铝型材端盖 ×8`));
    assert.doesNotMatch(html, /随端盖配发，不另收费|套装五折/);
  }
}

for (const variantId of ['1515', '2040', '2047', '3060', '4040']) {
  assert.deepEqual(buildEndCapKitLines(variantId, 1, 'cn', 'test'), []);
  assert.deepEqual(getDesignerKitLines({ kind: 'end_cap', variantId, quantity: 1 } as DIYSceneItem), []);
}
console.log('End cap screws verified in quotes, cart, mirror assemblies, production data, XLSX and both factory sheets.');
