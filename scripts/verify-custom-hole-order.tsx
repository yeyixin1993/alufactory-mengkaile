import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { strFromU8, unzipSync } from 'fflate';
import { INITIAL_PRODUCTS } from '../constants';
import { ProductType, type CartItem, type DrillHole } from '../types';
import { buildProductionData, calculatePrice, itemsFromProductionWorkbook, type DIYSceneItem } from '../components/DIYDesigner';
import DesignerProfileMachining from '../components/DesignerProfileMachining';
import { DesignerHoleEditor } from '../components/DesignerHoleEditor';
import ProfileVisualizer from '../components/ProfileVisualizer';
import FactorySheet from '../components/FactorySheet';
import { getProfileManufacturingGroupKey } from '../utils/cartAccessories';
import { inspectDesignerImportItems } from '../utils/designerImportPreflight';
import { buildMaterialList } from '../utils/materialList';
import { buildProductionXlsx } from '../utils/productionXlsx';
import { getHoleExitSide } from '../utils/profileMachining';
import { calculateScrewPlan } from '../utils/screwCalculator';
import { profileScrewRequirements } from '../utils/screwEstimate';

const hole: DrillHole = {
  id: 'cut', type: 'custom', side: 'B', positionMm: 70.25, offsetMm: -5.75,
  diameterMm: 6.4, depthMm: 12.8, headType: 'flat', headDiameterMm: 10.5, headDepthMm: 3.25,
  suppressAutoFastener: true,
};
const item: DIYSceneItem = {
  id: 'part', kind: 'profile', name: '2040', variantId: '2040', length: 420,
  position: [0, 0, 0], rotation: [0, 0, 0], colorId: 'natural', finish: 'oxidized',
  quantity: 1, holes: [hole],
};
assert.equal(inspectDesignerImportItems([item]).valid, true);
for (const change of [{ depthMm: 21 }, { offsetMm: -16 }, { headDepthMm: 14 }, { headDiameterMm: 4 }, { diameterMm: undefined }]) {
  assert.equal(inspectDesignerImportItems([{ ...item, holes: [{ ...hole, ...change }] }]).valid, false);
}
const through = { ...hole, type: 'through' as const, depthMm: undefined, headDiameterMm: undefined, headDepthMm: undefined, headType: undefined };

// Imported custom cuts retain their measured dimensions as read-only details.
// Check the entry points both before and after importing a cut.
const machining = (holes: DrillHole[]) => renderToStaticMarkup(<DesignerProfileMachining
  variantId="2040" length={420} colorId="natural" language="cn" holes={holes}
  tapping={{ left: [false, false], right: [false, false] }}
  onChange={() => {}} onDrill3D={() => {}} onToggleTapping={() => {}} />);
const imported = machining([hole]);
const editor = (cut: DrillHole) => renderToStaticMarkup(<DesignerHoleEditor language="cn" variantId="2040" length={420}
  hole={cut} onChange={() => {}} onDelete={() => {}} />);
const readOnly = editor(hole);
assert(!/<(input|select|textarea)\b/.test(readOnly), 'Imported custom cuts cannot have editable fields');
const customDetails = ['自定义孔', '70.25', 'Ø6.4 mm', '孔深 12.8 mm', '偏心距 Y -5.75 mm', '平底沉孔 Ø10.5 mm 深 3.25 mm'];
for (const text of [...customDetails, '349.75', '导入参数只读']) {
  assert(imported.includes(text) && readOnly.includes(text), 'Both machining and import review must display ' + text);
}
for (const panel of [machining([]), imported]) {
  assert(!panel.includes('data-testid="diy-custom-hole"'), 'No manual custom-hole creation control');
  const buttons = panel.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
  assert(!buttons.some(button => !button.includes('删除') && /自定义孔|编辑|70\.25/.test(button)),
    'Custom dimensions must not be clickable or editable');
}
const ordinary = editor({ ...through, offsetMm: -10 });
assert(ordinary.includes('value="through"'), 'Imported through holes retain their ordinary type');
assert(!/<option\b[^>]*value="custom"/.test(ordinary), 'An ordinary hole cannot be converted to custom');
const labels = ordinary.match(/<label\b[^>]*>[\s\S]*?<\/label>/g) ?? [];
assert(!labels.some(label => /<(input|select)\b/.test(label) && /孔径|孔深|偏心距|沉头形式|沉头直径|沉头深度/.test(label)),
  'Measured custom parameters must not become manual inputs for an ordinary through hole');

assert.equal(calculatePrice(item), calculatePrice({ ...item, holes: [through] }));
assert(calculatePrice(item) > calculatePrice({ ...item, holes: [] }));
const row: CartItem = {
  id: item.id, product: INITIAL_PRODUCTS.find(product => product.type === ProductType.PROFILE)!,
  totalPrice: calculatePrice(item), quantity: 1,
  config: { ...item, tapping: { left: [], right: [] } },
};
for (const change of [{ depthMm: 11 }, { headType: 'cone' }, { headDiameterMm: 11 }, { headDepthMm: 2 }, { offsetMm: 5.75 }]) {
  const other = { ...row, config: { ...row.config, holes: [{ ...hole, ...change }] } };
  assert.notEqual(getProfileManufacturingGroupKey(other), getProfileManufacturingGroupKey(row));
}
const cuts = [hole, through, { ...hole, type: 'countersunk' as const }];
assert.equal(calculateScrewPlan([{ ...row, config: { ...row.config, holes: cuts } }], true).totalFee, 0);
assert.deepEqual(profileScrewRequirements([{ ...item, holes: cuts }]), []);
assert.equal(getHoleExitSide(hole, '2040'), null);
assert.equal(getHoleExitSide(through, '2040'), 'D');
const visual = (h: DrillHole, side: 'B' | 'D') => renderToStaticMarkup(<ProfileVisualizer
  config={{ ...row.config, holes: [h] }} selectedSide={side} language="cn" tapLabel="攻丝" onSideChange={() => {}} />);
assert(visual(hole, 'B').includes('profile-hole-cut'));
assert(!visual(hole, 'D').includes('profile-hole-cut'));
assert(visual(through, 'D').includes('profile-hole-cut'));
const data = buildProductionData([item], 'cn');
assert.equal(data.holes[0].exitFace, '-');
for (const key of ['depthMm', 'offsetMm', 'diameterMm', 'headType', 'headDiameterMm', 'headDepthMm'] as const) {
  assert.equal(data.holes[0][key], hole[key], key);
  assert.equal(itemsFromProductionWorkbook(data)[0].holes![0][key], hole[key], key);
}
assert.equal(itemsFromProductionWorkbook(data)[0].holes![0].positionMm, 70.25);
const material = JSON.stringify(buildMaterialList(data));
const xlsx = strFromU8(unzipSync(buildProductionXlsx(data))['xl/worksheets/sheet3.xml']);
for (const value of ['70.25', '-5.75', '12.8', '10.5', '3.25', '6.4']) {
  assert(xlsx.includes(value), value);
  assert(material.includes(value), value);
}
for (const showPrice of [true, false]) {
  const html = renderToStaticMarkup(<FactorySheet cart={[row]} user={null} language="cn" showPrice={showPrice}
    orderRef="CUSTOM" dateStr="2026-12-18" shippingFee={0} include304Screws />);
  for (const text of [...customDetails, '349.75']) {
    assert(html.includes(text), text);
  }
  assert.equal(html.match(/data-testid="profile-hole-cut"/g)?.length, 1, 'blind hole appears on entry face only');
}
console.log('PASS: read-only custom hole display, validation, pricing, grouping, screw exclusion, visualization, production workbook, material list and both PDF variants.');
