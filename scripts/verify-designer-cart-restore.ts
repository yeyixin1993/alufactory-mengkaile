import assert from 'node:assert/strict';
import { buildDesignDocument, completeParametricFurnitureTemplate, restoreCartDesign, originalCartRowForSceneItem } from '../components/DIYDesigner';
import { buildWardrobeTemplate } from '../utils/parametricFurniture';
import { createDesignSourceInfo } from '../utils/designSource';
import { encodeDesignerSnapshot, decodeDesignerSnapshot } from '../utils/designerCartSnapshot';
import { INITIAL_PRODUCTS } from '../constants';
import { ProductType } from '../types';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { fulfillmentPreviewGroups, orderPreviewGroups, restoreOrderPreview, StaticDesignPreview } from '../components/AdminDesignPreview';
const payload = buildWardrobeTemplate(1200, 600, 2200, 2, 2, '3030');
const { items } = completeParametricFurnitureTemplate(payload);
const document = buildDesignDocument(items, 'cn', createDesignSourceInfo('parametric_template'), payload.finishedFurniture);
const snapshot = encodeDesignerSnapshot(document);
assert.deepEqual(decodeDesignerSnapshot(snapshot), JSON.parse(JSON.stringify(document)));
const row = { id: 'wardrobe', product: INITIAL_PRODUCTS.find(p => p.id === 'p8')!, quantity: 1, totalPrice: 100, config: { designerProjectId: 'assembly', designerSnapshot: snapshot } };
const reopened = restoreCartDesign([row, { ...row, id: 'another-line' }]);
assert.equal(reopened.items.length, items.length, 'one assembly, not a copy per BOM row');
assert.deepEqual(reopened.items.map(i => i.id), items.map(i => i.id));
assert.deepEqual(reopened.items.map(i => i.position), JSON.parse(JSON.stringify(items.map(i => i.position))));
assert.equal(reopened.finishedFurniture?.productId, 'p8');
const importedRow = { ...row, config: { designerProjectId: 'from-file', designerSnapshot: encodeDesignerSnapshot({
  ...document, provenance: createDesignSourceInfo('manual_designer', { importedFromJson: true }),
}) } };
assert.equal(restoreCartDesign([importedRow, row]).provenance.importedFromJson, true, 'keep the JSON origin across projects');
assert.equal(restoreCartDesign([{ ...row, id: 'surviving-line' }]).items.length, items.length, 'a surviving line retains the whole scene');
const profile = { id: 'ordinary', product: INITIAL_PRODUCTS.find(p => p.type === ProductType.PROFILE)!, quantity: 3, totalPrice: 98, config: { variantId: '2040', length: 620, colorId: 'natural', tapping: { left: [true, false], right: [false, false] }, holes: [{ id: 'h1', side: 'A', type: 'through', positionMm: 100 }], remark: 'keep', miterCut: { left: 45 } } };
const flat = restoreCartDesign([profile, { ...profile, id: 'ordinary2' }]);
assert.equal(flat.items.length, 2);
assert.notDeepEqual(flat.items[0].position, flat.items[1].position);
assert.equal(flat.items[0].quantity, 3);
assert.deepEqual(originalCartRowForSceneItem(flat.items[0])?.config, profile.config, 'partial tapping, miter and original detail survive unchanged reorder');
assert.equal(originalCartRowForSceneItem({ ...flat.items[0], length: 700 }), null, 'editing material uses the current designer quote');
assert.equal(originalCartRowForSceneItem({ ...flat.items[0], quantity: 6 })?.totalPrice, 196);
assert.throws(() => restoreCartDesign([{ ...row, config: { designerSnapshot: 'bad' } }]));
console.log('PASS: complete snapshot, project deduplication, stable relations, surviving row, flat layout, unchanged reorder, edited repricing, invalid snapshot.');

const ordinary = { product_id: '2040', product_name: '型材', product_type: 'profile', quantity: 2, config: { length: 620 } };
const project = { ...ordinary, config: row.config };
const second = { ...ordinary, config: { ...row.config, designerProjectId: 'assembly-2' } };
const groups = orderPreviewGroups([ordinary, project, second, project, { ...ordinary, product_id: 'accessory', product_type: 'ACCESSORY' }]);
assert.equal(groups.length, 3, 'separate coincident projects and the ordinary parts layout');
assert.deepEqual(restoreOrderPreview(groups[0]).items.map(item => item.position),
  reopened.items.filter(item => !item.hiddenInScene).map(item => item.position), 'no repeated BOM copies');
assert.equal(restoreOrderPreview(groups[1]).items.length, restoreOrderPreview(groups[0]).items.length);
assert.deepEqual(restoreOrderPreview(groups[2]).items.map(item => item.variantId), ['2040'], 'do not render placeholder plates for catalog hardware');
const corrupt = { ...ordinary, config: { ...ordinary.config, designerSnapshot: 'broken' } };
const fallback = restoreOrderPreview(orderPreviewGroups([corrupt])[0]);
assert.match(fallback.note, /快照损坏/);
assert.equal(fallback.items[0].length, ordinary.config.length);
assert.equal(corrupt.config.designerSnapshot, 'broken', 'a read-only preview never repairs the saved data in place');
const cornerSnapshot = encodeDesignerSnapshot({ ...document, finishedFurniture: {
  ...payload.finishedFurniture, parameters: { layout: 'corner', returnSide: 'right' },
} });
const [corner] = orderPreviewGroups([{ ...project, config: { ...row.config, designerSnapshot: cornerSnapshot } }]);
assert.equal(restoreOrderPreview(corner).lookFromLeft, true, 'look into the open side of a right-hand return');
const staticOverview = renderToStaticMarkup(createElement(StaticDesignPreview, { group: corner }));
assert.match(staticOverview, /<polygon/);
assert.match(staticOverview, /原设计静态示意图/);
assert.doesNotMatch(staticOverview, /[￥¥]|designerSnapshot/);
console.log('PASS: admin project switching, original positions, mixed rows, legacy model IDs, right returns and static fallback.');

const staffGroups = fulfillmentPreviewGroups({
  designs: [{
    items: [{ id: '0', kind: 'profile', name: 'profile', quantity: 1, variantId: '2020',
      length: 760, colorId: 'natural', position: [500, 380, 0], rotation: [0, 0, 90] }],
    meshes: [], lookFromLeft: true,
  }],
  parts: [{ type: 'PROFILE', shape: { variantId: '3030', length: 400 } }],
});
assert.equal(staffGroups.length, 2);
const staffPreview = restoreOrderPreview(staffGroups[0]);
assert.equal(staffPreview.lookFromLeft, true);
assert.deepEqual(staffPreview.items[0].position, [500, 380, 0]);
assert.match(renderToStaticMarkup(createElement(StaticDesignPreview, { group: staffGroups[0] })), /<polygon/);
assert.equal(restoreOrderPreview(staffGroups[1]).items[0].length, 400);
assert.match(restoreOrderPreview(staffGroups[1]).note, /平铺/);
console.log('PASS: staff scene, static drawing and flat layout require no order JSON or cart snapshot.');

for (const type of [ProductType.ALUMINUM_PLATE, ProductType.PEGBOARD, ProductType.MARINE_BOARD, ProductType.CABINET_DOOR, ProductType.FRAME].filter(Boolean)) {
  const product = INITIAL_PRODUCTS.find(p => p.type === type)!;
  const catalogRow = { id: String(type), product, quantity: 2, totalPrice: 480, config: { width: 500, height: 2000, thickness: 2, openingSide: 'right', marineSpecId: 'marine_bbb', colorId: 'natural' } };
  const scene = restoreCartDesign([catalogRow]);
  assert.deepEqual(originalCartRowForSceneItem(scene.items[0])?.config, catalogRow.config);
  assert.equal(originalCartRowForSceneItem(scene.items[0])?.totalPrice, 480);
}
console.log('PASS: board, door and catalog row details survive flat restoration.');

for (const [boardMaterial, pegHolePattern, thickness] of [['marine', 'round', 12], ['aluminum', 'square', 2], ['iron', 'ikea', 1]]) {
  const config = { boardMaterial, pegHolePattern, thickness, width: 500, height: 400, pegHolePitch: 80.5 };
  const product = INITIAL_PRODUCTS.find(p => p.id === 'p1')!;
  const item = restoreCartDesign([{ id: 'p1', product, config, quantity: 1, totalPrice: 51 }]).items[0];
  assert.equal(item.catalogPreviewOnly, true);
  assert.notEqual(item.kind, 'pegboard');
  assert.deepEqual(originalCartRowForSceneItem(item)?.config, config);
  assert.equal(originalCartRowForSceneItem(item)?.totalPrice, 51);
}
