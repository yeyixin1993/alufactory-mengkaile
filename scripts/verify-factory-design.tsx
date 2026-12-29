import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildDesignDocument, materializeLightCustomScene, type DIYSceneItem } from '../components/DIYDesigner';
import FactorySheet from '../components/FactorySheet';
import { openFactorySheetPreview, readFactorySheetPreviewData } from '../components/FactorySheetPreview';
import { INITIAL_PRODUCTS } from '../constants';
import type { CartItem } from '../types';
import { encodeDesignerSnapshot } from '../utils/designerCartSnapshot';
import { createDesignSourceInfo } from '../utils/designSource';
import { factoryDesigns, projectFactoryDesign } from '../utils/factoryDesign';
import { getLightCustomPreset } from '../utils/lightCustomPresets';

const light = materializeLightCustomScene({
  ...getLightCustomPreset('open-rack').defaults, columns: 2, layers: 3,
  widthMm: 1400, heightMm: 1550, depthMm: 450, profileColorId: 'cool_green', baseOption: 'none',
});
const rack = buildDesignDocument(light.items, 'cn', createDesignSourceInfo('parametric_template'), light.payload.finishedFurniture);
const rail = (id: string, length: number, position: DIYSceneItem['position'], rotation: DIYSceneItem['rotation']): DIYSceneItem =>
  ({ id, kind: 'profile', name: '2020', variantId: '2020', quantity: 1, colorId: 'red', length, position, rotation });
const frame = buildDesignDocument([
  rail('left', 800, [-500, 400, 0], [0, 0, 90]), rail('right', 800, [500, 400, 0], [0, 0, 90]),
  rail('upper', 980, [0, 790, 0], [0, 0, 0]), rail('lower', 980, [0, 10, 0], [0, 0, 0]),
  rail('hidden', 30, [10000, 0, 0], [0, 0, 0]),
], 'cn', createDesignSourceInfo('manual_designer'));
frame.items[4].hiddenInScene = true;
const snapshot = encodeDesignerSnapshot(frame);
const catalog: CartItem = {
  id: 'catalog', product: INITIAL_PRODUCTS.find(p => p.id === 'p2')!, quantity: 1, totalPrice: 50,
  config: { variantId: '2020', length: 800, holes: [], tapping: { left: [], right: [] }, colorId: 'red' },
};
const pro = { ...catalog, id: 'pro', config: { ...catalog.config,
  designerSnapshot: snapshot, designerProjectId: 'pro', designerProjectName: '报价￥150' } };
const furniture = {
  ...catalog, id: 'light', product: INITIAL_PRODUCTS.find(p => p.id === 'p8')!,
  config: { type: 'finished_furniture', finishedFurnitureCategory: 'finished_furniture',
    designerSnapshot: encodeDesignerSnapshot(rack), designerProjectId: 'light', designerProjectName: '报价￥150',
    productionItems: [{ ...catalog, config: { ...catalog.config, length: 1550, colorId: 'cool_green' } }] },
};
const cart = [furniture, pro, { ...pro, id: 'second' }, catalog];
const before = JSON.stringify(cart);
const designs = factoryDesigns(cart);
assert.equal(designs.length, 2);
assert.ok(designs[0].parts.length > 10);
assert.equal(designs[1].parts.length, 4);
assert.deepEqual(designs[1].parts[0].rotation, [0, 0, 90]);
assert.equal(designs[1].parts[0].color, '#c51f2f');
const hugeHeader = btoa(atob(snapshot).slice(0, -4) + '\xff\xff\xff\xff');
assert.deepEqual(factoryDesigns([{ ...pro, config: { ...pro.config, designerSnapshot: hugeHeader } }]), []);
const large = { ...designs[1], parts: Array(600).fill(designs[1].parts[0]) };
assert.equal(projectFactoryDesign(large).faces.length, large.parts.length * 3);
const meshSnapshot = encodeDesignerSnapshot({ format: 'mengkaile-diy', items: [{
  kind: 'imported_component', sourceMesh: { boundsMm: { min: [0, 0, 0], max: [20, 40, 30] } },
  position: [30, 0, 0], rotation: [0, 0, 90],
}] });
const mesh = factoryDesigns([{ ...pro, config: { ...pro.config, designerSnapshot: meshSnapshot } }])[0];
assert.deepEqual(mesh.parts[0].size, [20, 40, 30]);
assert.deepEqual(mesh.parts[0].center.map(Math.round), [10, 10, 15]);
assert.deepEqual(factoryDesigns([pro]), [designs[1]], 'partial checkout retains original design');
const legacy = { ...pro, config: { ...catalog.config, designerSnapshot: snapshot } };
assert.equal(factoryDesigns([legacy, { ...legacy, id: 'legacy-2' }]).length, 1);
assert.equal(factoryDesigns([pro, { ...pro, config: { ...pro.config, designerProjectId: 'other' } }]).length, 2);
for (const design of designs) {
  const drawing = projectFactoryDesign(design);
  assert.ok(drawing.height > 0 && drawing.height <= 288);
  assert.ok(drawing.faces.length);
  assert.doesNotMatch(JSON.stringify(drawing), /NaN|Infinity|报价|￥/);
}

const markup = (rows: CartItem[], showPrice: boolean, props = {}) =>
  renderToStaticMarkup(<FactorySheet cart={rows} user={null} language="cn" orderRef="ORD1234"
    dateStr="2026-12-28" showPrice={showPrice} {...props} />);
for (const showPrice of [true, false]) {
  const html = markup(cart, showPrice);
  assert.equal(html.match(/data-testid="factory-design"/g)?.length, 2);
  assert.ok(html.includes('<polygon'));
  assert.ok(html.lastIndexOf('原设计示意图') < html.indexOf('型材按型号/颜色累计米数'));
  assert.ok(html.lastIndexOf('原设计示意图') < html.indexOf('型材汇总清单'));
  assert.doesNotMatch(html, /报价￥150/);
  if (!showPrice) assert.doesNotMatch(html, /[¥￥]|单价|小计/);
  const bad = { ...pro, config: { ...pro.config, designerSnapshot: 'broken' } };
  assert.doesNotMatch(markup([catalog, bad], showPrice), /factory-design/);
  assert.equal(markup([bad, furniture], showPrice).match(/factory-design/g)?.length, 1);
}
let saved = '';
Object.assign(globalThis, {
  localStorage: { getItem: () => saved, setItem: (_: string, value: string) => { saved = value; } },
  window: { location: { origin: 'http://localhost:3000', pathname: '/', hash: '' }, open() {} },
});
openFactorySheetPreview({ cart, language: 'cn', user: null });
const preview = readFactorySheetPreviewData();
assert.deepEqual(preview.designs, designs);
assert.doesNotMatch(JSON.stringify(preview), /designerSnapshot|sourceGeometries/);
assert.equal(markup(preview.cart, false, { designs: preview.designs }), markup(cart, false));
assert.equal(JSON.stringify(cart), before);
console.log('PASS: light and pro factory drawings, order grouping, no-price, preview and legacy orders.');
