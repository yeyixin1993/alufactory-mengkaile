import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../', import.meta.url));
const nodeBundle = await build({ absWorkingDir: root, stdin: { contents: `
  export { createElement } from 'react';
  export { renderToStaticMarkup } from 'react-dom/server';
  export { default as FactorySheet } from './components/FactorySheet.tsx';
  export { INITIAL_PRODUCTS } from './constants.ts';
  export { ProductType } from './types.ts';
  export { groupFactoryDisplayCartItems } from './utils/cartAccessories.ts';
  export { profileSnapshotColorLabel, profileSnapshotFinishLabel } from './utils/profileSurfaceSnapshot.ts';
  export { buildMaterialList } from './utils/materialList.ts';
`, resolveDir: root }, bundle: true, platform: 'node', format: 'cjs', write: false });
const module = { exports: {} };
new Function('require', 'module', 'exports', nodeBundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const api = module.exports;
const colorNames = { cn: '店主新增海盐蓝', en: 'Custom sea blue', jp: '特注海色' };
const base = { length: 1000, variantId: '2020', colorId: 'owner_sea_blue', colorNames,
  colorHex: '#527A8C', colorImageUrl: '/images/custom-sea.jpg', surfaceProcess: 'anodized',
  surfaceProcessName: '喷砂阳极氧化', surfaceCutEnd: 'colored', finish: 'powder', holes: [], tapping: { left: [], right: [] }, unitPrice: 19.7 };
const product = api.INITIAL_PRODUCTS.find(p => p.type === api.ProductType.PROFILE);
const row = (id, config) => ({ id, product, quantity: 1, totalPrice: 19.7, config });
const rows = [row('one', base), row('two', { ...base, surfaceProcess: 'water_based', surfaceProcessName: '喷砂高定水性漆' })];
assert.equal(api.groupFactoryDisplayCartItems(rows).length, 2, 'Different surface processes must not merge');
assert.equal(api.groupFactoryDisplayCartItems([rows[0], row('same', { ...base })])[0].quantity, 2);
assert.equal(api.groupFactoryDisplayCartItems([rows[0], row('renamed', { ...base, colorNames: { ...colorNames, cn: '新名称' } })]).length, 2,
  'Keep differing historical name snapshots on separate production rows');
assert.equal(api.profileSnapshotColorLabel(base, 'cn'), colorNames.cn);
assert.equal(api.profileSnapshotColorLabel({ colorId: 'unknown_color' }, 'cn'), 'unknown_color', 'Unknown never becomes silver');
assert.equal(api.profileSnapshotColorLabel({ ...base, colorId: 'natural' }, 'cn'), colorNames.cn, 'Snapshot wins over current catalog');
assert.match(api.profileSnapshotFinishLabel(base, 'cn'), /喷砂阳极氧化.*截面彩色/);
const natural = { ...base, colorId: 'natural', finish: 'oxidized', surfaceCutEnd: 'natural' };
assert.equal(api.groupFactoryDisplayCartItems([row('natural', natural), row('colored-cut', { ...natural, surfaceCutEnd: 'colored' })]).length, 2, 'Silver with colored cut ends remains distinct at the same silver price');
assert.match(api.profileSnapshotFinishLabel({ ...natural, surfaceCutEnd: 'colored' }, 'cn'), /截面彩色/);
const markup = api.renderToStaticMarkup(api.createElement(api.FactorySheet, { cart: rows, user: null, language: 'cn', orderRef: 'color-test', dateStr: '2026-11-29' }));
assert(markup.includes(colorNames.cn));
assert(markup.includes('喷砂阳极氧化') && markup.includes('喷砂高定水性漆'));

const part = { line: 1, id: 'profile-1', type: 'profile', model: '2020', lengthMm: 1000,
  color: colorNames.cn, colorId: base.colorId, colorNames, colorHex: base.colorHex, colorImageUrl: base.colorImageUrl,
  finish: 'powder', surfaceProcess: base.surfaceProcess, surfaceProcessName: base.surfaceProcessName, surfaceCutEnd: base.surfaceCutEnd,
  quantity: 1, positionMm: [0,0,0], rotationDeg: [0,0,0], leftTappingPorts: 0, rightTappingPorts: 0, remark: '' };
const workbook = { parts: [part], holes: [] };
const material = api.buildMaterialList({ parts: [part, { ...part, id: 'profile-2', surfaceProcess: 'water_based', surfaceProcessName: '喷砂高定水性漆' }], holes: [] });
const materialRows = material.sections.flatMap(section => section.rows);
assert.equal(materialRows.length, 2, 'Material list preserves distinct processes');
assert(materialRows.every(row => row.finish.includes(colorNames.cn)));
assert(materialRows.some(row => row.finish.includes('喷砂高定水性漆')));
const browserBundle = await build({ absWorkingDir: root, stdin: { contents: `
  import { buildProductionXlsx, parseProductionXlsx as readProductionXlsx } from './utils/productionXlsx.ts';
  window.productionTest = { buildProductionXlsx, readProductionXlsx };
`, resolveDir: root }, bundle: true, platform: 'browser', format: 'iife', write: false });
const browser = await chromium.launch({ headless: true, channel: 'chrome' });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: browserBundle.outputFiles[0].text });
  const restored = await page.evaluate(async data => {
    const bytes = window.productionTest.buildProductionXlsx(data);
    return window.productionTest.readProductionXlsx(bytes.buffer);
  }, workbook);
  for (const key of ['surfaceProcess', 'surfaceProcessName', 'surfaceCutEnd', 'colorId', 'colorNames', 'colorHex', 'colorImageUrl']) {
    assert.deepEqual(restored.parts[0][key], part[key], `XLSX round trip preserves ${key}`);
  }
  const legacy = await page.evaluate(async data => {
    const part = { ...data.parts[0] };
    for (const key of ['surfaceProcess', 'surfaceProcessName', 'surfaceCutEnd', 'colorNames', 'colorHex', 'colorImageUrl']) delete part[key];
    return window.productionTest.readProductionXlsx(window.productionTest.buildProductionXlsx({ parts: [part], holes: [] }).buffer);
  }, workbook);
  assert.equal(legacy.parts[0].surfaceProcess, undefined, 'Legacy rows do not acquire an invented process');
} finally { await browser.close(); }
console.log('Color process manufacturing grouping, printed snapshots, and real browser XLSX round trip passed.');
