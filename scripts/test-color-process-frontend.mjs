import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = process.env.COLOR_PROCESS_TEST_ROOT || fileURLToPath(new URL('../', import.meta.url));
const bundle = await build({ absWorkingDir: root, stdin: { contents: `
  export { createElement } from 'react';
  export { renderToStaticMarkup } from 'react-dom/server';
  export * from './data/profileColorProcesses';
  export * from './data/productSurfaceProcesses';
  export { calculateQuickProfileRow, normalizeQuickProfileRow } from './utils/quickQuoteProfile';
  export { getProfilePricePerMeter } from './utils/profileMaterialPricing';
  export { fitDesignerColor, calculatePrice, normalizeDesignItems, buildProductionData, buildDesignDocument, itemsFromProductionWorkbook, inspectDesignerSurfaceSelections, restoreCartDesign, originalCartRowForSceneItem, createChatProfilePreview } from './components/DIYDesigner';
  export { inspectDesignerImportItems } from './utils/designerImportPreflight';
  export { writeDesignerDraft, readDesignerDraft } from './utils/designerDraft';
  export { default as ProductSurfaceSelector } from './components/ProductSurfaceSelector';
  export { default as ProfileSurfaceSelector } from './components/ProfileSurfaceSelector';
  export { default as AIQuoteCard } from './components/AIQuoteCard';
  export { configuration as aiReviewConfiguration } from './components/AIManufacturingReview';
  export { aiProfileSurfaceMetadata } from './utils/aiProfileSurface';
  export { INITIAL_PRODUCTS } from './constants';
`, resolveDir: root }, bundle: true, platform: 'node', format: 'cjs', write: false,
  define: { 'import.meta.env': '{}' }, logLevel: 'error' });
const storage = new Map();
globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) };
const module = { exports: {} };
new Function('require', 'module', 'exports', bundle.outputFiles[0].text)(createRequire(new URL('package.json', `file://${root.endsWith('/') ? root : `${root}/`}`)), module, module.exports);
const api = module.exports;
const seed = JSON.parse(readFileSync(`${root}/alufactory-backend/app/profile_colors_seed.json`, 'utf8'));
const catalog = { enabled: true, processes: api.SURFACE_PROCESSES, colors: seed.filter(color => color.active && color.mappingStatus === 'confirmed'), legacyColors: seed.filter(color => color.active && color.mappingStatus !== 'confirmed'), retiredColors: seed.filter(color => !color.active) };
api.setColorProcessCatalog(catalog);

for (const kind of ['profile', 'plate', 'pegboard', 'l_connector']) {
  const item = {kind, colorId:'natural', id:'sample', length:1500, width:200, height:100};
  const change = {colorId:'green'};
  const manual = {...change, surfaceProcess:'anodized', anodizedFinish:'gloss'};
  assert.equal(api.fitDesignerColor(item, change).surfaceProcess, 'water_based', kind);
  assert.equal(api.fitDesignerColor(item, manual).surfaceProcess, 'anodized', kind);
  assert.equal(api.fitDesignerColor(item, manual).anodizedFinish, 'gloss', kind);
  const long = kind === 'plate' || kind === 'pegboard' ? {...item, height:1501} : {...item, length:1501};
  assert.equal(api.fitDesignerColor(long, manual).surfaceProcess, 'water_based', kind);
  assert.equal(api.fitDesignerColor(item, {colorId:'pink'}).surfaceProcess, 'water_based', kind);
  assert(!('id' in api.fitDesignerColor(item, manual)));
}
assert.equal(api.fitDesignerColor({kind:'profile'}, {colorId:'textured_brown'}).surfaceProcess, 'textured');

assert.deepEqual(api.allowedProcessCutEnds('anodized', 'natural'), ['natural']);
for (const id of ['black', 'apple_gold', 'british_grey', 'silver']) {
  assert.deepEqual(api.allowedProcessCutEnds('anodized', id), ['natural', 'colored']);
  assert.equal(api.getSurfaceMaxLength({ surfaceProcess: 'anodized', colorId: id }), 3150);
}
for (const color of catalog.colors) for (const process of color.allowedProcesses) {
  const ends = api.allowedProcessCutEnds(process, color.id);
  assert.deepEqual(ends, color.allowedCutEndsByProcess[process], `${color.id}/${process} matches the backend seed`);
  if (process === 'water_based') assert.deepEqual(ends, ['colored']);
  if (process === 'textured') assert.deepEqual(ends, ['natural']);
  const maximum = color.maxLengthMmByProcess[process];
  for (const length of [maximum, maximum + 1]) for (const end of ends) {
    assert.equal(api.validateSurfaceSelection({ surfaceProcess: process, surfaceCutEnd: end, colorId: color.id, finish: api.finishForCutEnd(color.id, end), length }), length <= maximum, `${color.id}/${process}/${end} boundary ${length}`);
  }
}
assert.deepEqual(api.allowedProcessCutEnds('anodized', 'red'), ['colored']);
assert.deepEqual(api.allowedProcessCutEnds('anodized', 'silver', true), ['colored']);
assert.deepEqual(api.allowedProcessCutEnds('textured', 'black', true), []);
assert(api.availableProcessColors('anodized').some(color => color.id === 'pink'));
assert.equal(api.selectProfileSurface('pink', 'anodized')?.surfaceProcess, 'anodized');
assert(api.validateSurfaceSelection({ colorId: 'legacy-unmapped', finish: 'powder' }));
assert(!api.validateSurfaceSelection({ surfaceProcess: 'anodized', surfaceCutEnd: 'colored', colorId: 'natural', finish: 'oxidized' }));
assert(!api.validateSurfaceSelection({ surfaceProcess: 'anodized', surfaceCutEnd: 'natural', colorId: 'red', finish: 'electrophoretic' }));
const editedCatalog = { ...catalog, colors: catalog.colors.map(color => color.id === 'silver' ? { ...color, allowedCutEndsByProcess: { ...color.allowedCutEndsByProcess, anodized: ['colored'] } } : color) };
assert.deepEqual(api.allowedProcessCutEnds('anodized', 'silver', false, editedCatalog), ['colored'], 'Admin sales subset overrides legacy natural-end availability');

const row = { id: 'quote', model: '2020', colorId: 'silver', section: 'natural', length: 1000, quantity: 2, tappingCount: 0, throughHoleCount: 0, countersunkHoleCount: 0, threadedHoleCount: 0, miter45CutCount: 0 };
const water = api.calculateQuickProfileRow({ ...row, surfaceProcess: 'water_based', surfaceCutEnd: 'colored' });
for (const missing of [{ length: 0 }, { quantity: 0 }, { length: 0, quantity: 0 }]) {
  const pending = api.calculateQuickProfileRow({ ...row, ...missing, surfaceProcess: 'anodized', surfaceCutEnd: 'natural' });
  assert(pending.incomplete, 'Blank dimensions or quantity remain pending');
  assert.equal(pending.validationMessage, '', 'Pending input must not claim the color is unavailable');
  assert.equal(pending.subtotal, 0);
  assert.equal(pending.totalWeightKg, 0);
}
assert.equal(water.row.section, 'colored');
assert.equal(water.unitPrice, api.getProfilePricePerMeter('2020', 'powder'));
const textured = api.calculateQuickProfileRow({ ...row, colorId: 'black', surfaceProcess: 'textured', surfaceCutEnd: 'natural' });
assert(!textured.pricingUnavailable);
assert.equal(textured.row.section, 'natural');
const invalid = api.calculateQuickProfileRow({ ...row, colorId: 'sapphire_blue', surfaceProcess: 'anodized', surfaceCutEnd: 'colored', length: 1501 });
assert(invalid.pricingUnavailable);
assert.match(invalid.validationMessage, /1500mm/, 'An entered over-limit length explains the actual limit');
assert(!invalid.incomplete);
assert.equal(invalid.subtotal, 0);
assert.equal(invalid.totalWeightKg, 0, 'Unquotable rows do not produce freight');
assert.equal(api.normalizeQuickProfileRow({ ...row, colorId: 'purple' }).section, 'colored', 'Legacy rules remain unchanged');

const scene = { id: 'surface-profile', kind: 'profile', name: '2020', variantId: '2020', length: 1000, quantity: 2, position: [0,0,0], rotation: [0,0,0], colorId: 'sapphire_blue', surfaceProcess: 'anodized', surfaceProcessName: '喷砂阳极氧化', surfaceCutEnd: 'colored', finish: 'powder', colorNames: { cn: '保存时的宝石蓝', en: 'Saved sapphire', jp: '保存したブルー' }, colorHex: '#123456', colorImageUrl: '/images/saved-blue.jpg', holes: [] };
const metadataKeys = ['surfaceProcess', 'surfaceProcessName', 'surfaceCutEnd', 'colorNames', 'colorHex', 'colorImageUrl'];
assert.equal(api.calculatePrice(scene), api.getProfilePricePerMeter('2020', 'powder') * 2);
const normalized = api.normalizeDesignItems([scene])[0];
const production = api.buildProductionData([scene], 'cn');
const restored = api.itemsFromProductionWorkbook(production)[0];
assert.equal(production.parts[0].color, scene.colorNames.cn);
for (const key of metadataKeys) { assert.deepEqual(normalized[key], scene[key]); assert.deepEqual(production.parts[0][key], scene[key]); assert.deepEqual(restored[key], scene[key]); }
const tooLong = { ...scene, length: 1501 };
assert.equal(api.normalizeDesignItems([tooLong])[0].length, 1501, 'An imported draft is never silently trimmed');
assert.equal(api.inspectDesignerSurfaceSelections([tooLong]).length, 1, 'One shared gate blocks production exports and cart');
assert.equal(api.inspectDesignerSurfaceSelections([scene]).length, 0);
const draftDocument = api.buildDesignDocument([tooLong], 'cn', { channel: 'manual_designer' });
assert.equal(draftDocument.items[0].length, 1501);
assert.equal(draftDocument.productionRelease.status, 'blocked');
assert.equal(draftDocument.production, undefined, 'Editable design backup cannot carry an invalid production projection');
assert(api.buildDesignDocument([scene], 'cn', { channel: 'manual_designer' }).production);
api.writeDesignerDraft(localStorage, 'color-test-draft', [tooLong]);
assert.equal(api.readDesignerDraft(localStorage, 'color-test-draft')[0].length, 1501, 'Editable backup preserves the original dimension for correction');
for (const invalidFields of [{ surfaceProcess: 'unknown-process' }, { surfaceCutEnd: 'unknown-cut' }]) {
  const item = { ...scene, ...invalidFields };
  assert(!api.inspectDesignerImportItems([item]).valid);
  assert.throws(() => api.normalizeDesignItems([item]));
  assert.throws(() => api.itemsFromProductionWorkbook({ ...production, parts: [{ ...production.parts[0], ...invalidFields }] }));
}
const product = api.INITIAL_PRODUCTS.find(product => product.id === 'p2');
const cartConfig = { ...scene, tapping: { left: [], right: [] } };
const cartItem = { id: 'saved-cart', product, quantity: 2, totalPrice: 39.4, config: cartConfig };
const restoredCart = api.restoreCartDesign([cartItem]).items[0];
for (const key of metadataKeys) assert.deepEqual(restoredCart[key], scene[key]);
assert(api.originalCartRowForSceneItem(restoredCart));
assert.equal(api.originalCartRowForSceneItem({ ...restoredCart, surfaceCutEnd: 'natural' }), null);
assert.equal(api.originalCartRowForSceneItem({ ...restoredCart, surfaceProcessName: '新工艺名' }), null);
const preview = api.createChatProfilePreview({ ...cartConfig, quantity: undefined });
let hasSnapshotColor = false;
preview.traverse(object => { if (object.material?.color?.getHexString?.() === '123456') hasSnapshotColor = true; });
assert(hasSnapshotColor, '3D renderer uses the saved color swatch');

const spec = { ...scene, model: scene.variantId, color: scene.colorId, section: scene.surfaceCutEnd, tapping: 'none' };
const reviewConfig = api.aiReviewConfiguration({ spec, holes: [], unit_price: 19.7 }, 'later');
for (const key of metadataKeys) { assert.deepEqual(api.aiProfileSurfaceMetadata(spec)[key], scene[key]); assert.deepEqual(reviewConfig[key], scene[key]); }
const quoteMarkup = api.renderToStaticMarkup(api.createElement(api.AIQuoteCard, { quote: { items: [{ spec }], subtotal: 39.4, total: 39.4, shipping_pending: true }, requestId: 'test', visitorToken: '' }));
assert(quoteMarkup.includes(scene.colorNames.cn) && quoteMarkup.includes('喷砂阳极氧化'));
const selectorMarkup = api.renderToStaticMarkup(api.createElement(api.ProfileSurfaceSelector, { language: 'cn', value: scene, onChange() {} }));
assert(selectorMarkup.includes('喷砂阳极氧化') && selectorMarkup.includes('喷砂高定水性漆') && !selectorMarkup.includes('喷涂砂纹'));
assert(selectorMarkup.indexOf('aria-label="工艺颜色"') < selectorMarkup.indexOf('上色工艺</legend>'), 'Color precedes compatible process choices');
assert(!selectorMarkup.includes('沿用原有颜色选项'));
const blackMarkup = api.renderToStaticMarkup(api.createElement(api.ProfileSurfaceSelector, { language: 'cn', value: { ...scene, colorId: 'black' }, onChange() {} }));
assert(blackMarkup.includes('喷涂砂纹'));
assert.equal(api.selectProfileSurface('natural').surfaceProcess, 'anodized');
assert.equal(api.selectProfileSurface('cola_red').surfaceProcess, 'water_based');
assert.equal(api.selectProfileSurface('textured_brown').surfaceProcess, 'textured');
assert.equal(api.selectProfileSurface('black', 'water_based').surfaceProcess, 'water_based');
assert.equal(api.selectProfileSurface('red', 'textured').surfaceProcess, 'anodized');
assert.equal(api.selectProfileSurface('red', 'textured').surfaceCutEnd, 'colored');
assert.equal(api.selectProfileSurface('silver').surfaceCutEnd, 'natural');
assert.equal(api.selectProfileSurface('pink').surfaceProcess, 'anodized');
assert.equal(api.selectProfileSurfaceForLength('pink', 2000, 'anodized')?.surfaceProcess, 'water_based', 'Over-1500mm dual-process colors auto-prefer water-based paint');
assert.equal(api.selectProfileSurfaceForLength('silver', 2000, 'anodized')?.surfaceProcess, 'anodized', '3150mm-capable anodizing colors retain anodizing above 1500mm');
const overAnodizedMarkup = api.renderToStaticMarkup(api.createElement(api.ProfileSurfaceSelector, { language: 'cn', value: { ...scene, colorId: 'pink', surfaceProcess: 'anodized', length: 2000 }, onChange() {} }));
assert(overAnodizedMarkup.includes('切换为喷砂高定水性漆'), 'Over-1500mm anodized state offers one-click water-based switch');
const autoWaterMarkup = api.renderToStaticMarkup(api.createElement(api.ProfileSurfaceSelector, { language: 'cn', value: { ...scene, colorId: 'pink', surfaceProcess: 'water_based', length: 2000 }, onChange() {} }));
assert(autoWaterMarkup.includes('超过喷砂阳极氧化上限（1500 mm）'), 'Water-based state above 1500mm explains why anodizing was bypassed');
assert(!api.calculateQuickProfileRow(row).pricingUnavailable, 'Historical/omitted surfaceProcess rows resolve a compatible default process');
assert(api.calculateQuickProfileRow({ ...row, colorId: 'pending_unmapped_color' }).pricingUnavailable, 'Unmapped omitted-process colors remain unquotable');
assert(selectorMarkup.includes('whitespace-normal'));
api.setColorProcessCatalog({ ...catalog, enabled: false });
assert(!api.validateSurfaceSelection(scene), 'Disabled registry blocks new explicit process configurations');
console.log('PASS: shared sales matrix, length boundaries, quote consistency, draft preservation, import/release validation, 3D color snapshots, cart/production/AI metadata.');

api.setColorProcessCatalog(catalog);
for (const kind of ['aluminum_plate', 'pegboard']) {
  const red = api.selectProductSurface(kind, 'red', 'anodized');
  for (const [id, process, long] of [['natural','anodized',3000], ['red','anodized',1500], ['red','water_based',3000]]) {
    const value = api.selectProductSurface(kind, id, process);
    assert.equal(api.getProductSurfaceMaxDimension(kind, value), long);
    for (const language of ['cn','en','jp']) {
      const html = api.renderToStaticMarkup(api.createElement(api.ProductSurfaceSelector, {kind, language, value, onChange:()=>{}}));
      assert(html.includes(`1500 × ${long} mm`));
      assert(!html.includes('3150'));
    }
    for (const [width,height] of [[1500,long],[long,1500]]) {
      assert.equal(api.getProductSurfaceError(kind,value,{width,height}),null);
      assert(api.getProductSurfaceError(kind,value,{width:width+1,height}));
      assert(api.getProductSurfaceError(kind,value,{width,height:height+1}));
    }
  }
  assert.equal(api.getProductSurfaceError(kind, red, {width:1500,height:1000}), null);
  assert(api.getProductSurfaceError(kind, red, {width:1501,height:1000}));
  assert(api.getProductSurfaceError(kind, red, {width:1000,height:1501}));
  assert(api.getProductSurfaceError(kind, {...red,surfaceProcess:'textured'}));
  assert.equal(api.getProductSurfaceError(kind, api.selectProductSurface(kind,'red','water_based'), {width:2000,height:1000}), null);
}
for (const kind of ['marine_board','wood_frame']) {
  assert.equal(api.selectProductSurface(kind,'wood_natural').surfaceProcess,undefined);
  assert.equal(api.selectProductSurface(kind,'cream_white').surfaceProcess,'water_based');
  assert.equal(api.selectProductSurface(kind,'apple_gold').surfaceProcess,'water_based');
  assert.equal(api.selectProductSurface(kind,'lime_gold').surfaceProcess,'water_based');
  assert.equal(api.selectProductSurface(kind,'orange'),null);
  assert.equal(api.selectProductSurface(kind,'anodized_coffee'),null);
}
assert.equal(api.selectProductSurface('veneered_frame','black','textured').surfaceProcess,undefined);
assert(api.canAnodizeAccessorySelection([{code:2,series:'2020'},{code:9,series:'1515'}]));
assert(!api.canAnodizeAccessorySelection([{code:2,series:'2020'},{code:9,series:'2020'}]));
assert(!api.canAnodizeAccessorySelection([{code:1,series:'2020'}]));
for(const kind of ['accessory','anodizable_accessory']) assert(!api.productSurfaceProcesses(kind).includes('textured'));
const paintedBoard = {...scene, kind:'plate', variantId:undefined, length:undefined, width:1000,height:1501, surfaceCutEnd:undefined};
assert.equal(api.inspectDesignerSurfaceSelections([paintedBoard]).length,1);
assert.equal(api.inspectDesignerSurfaceSelections([{...paintedBoard,surfaceProcess:'water_based'}]).length,0);
const paintedAccessory = {...scene,kind:'tee_connector',surfaceCutEnd:undefined,accessoryProfileSize:'1515',length:15};
assert.equal(api.inspectDesignerSurfaceSelections([paintedAccessory]).length,0);
assert.equal(api.inspectDesignerSurfaceSelections([{...paintedAccessory,accessoryProfileSize:'2020'}]).length,1);
const boardProduction = api.buildProductionData([{...paintedBoard,height:1000}], 'cn');
assert.equal(boardProduction.parts[0].surfaceProcess,'anodized');
assert.equal(boardProduction.parts[0].surfaceCutEnd,undefined);
console.log('PASS: product-specific processes, wood/unpainted, both board axes, accessory series, designer release and snapshots.');
const frameConfig = {...api.selectProductSurface('aluminum_frame','black','anodized'),frameType:'aluminum',width:500,height:700};
const restoredFrame = {...scene,kind:'plate',catalogPreviewOnly:true,originalCartItem:{product:{id:'p4',type:'FRAME'},config:frameConfig}};
assert.equal(api.inspectDesignerSurfaceSelections([restoredFrame]).length,0,'An unchanged tagged frame restored from cart remains releasable');
assert.equal(api.inspectDesignerSurfaceSelections([{...restoredFrame,originalCartItem:{...restoredFrame.originalCartItem,config:{...frameConfig,width:3151}}}]).length,1);

for (const series of ['1515','2020','3030']) {
  const kind = api.canAnodizeAccessorySelection([{code:9,series,quantity:1}]) ? 'anodizable_accessory' : 'accessory';
  for (const [colorId, label] of [['pink', '丁香粉'], ['apple_gold', '金色\\(苹果金\\)'], ['lime_gold', '青金']]) {
    const value = api.selectProductSurface(kind, colorId, 'water_based');
    assert.equal(value?.surfaceProcess, 'water_based');
    const html = api.renderToStaticMarkup(api.createElement(api.ProductSurfaceSelector, {kind, language:'cn', value, allowUnpainted:false, onChange:()=>{}}));
    assert.match(html, new RegExp(`<option[^>]*value="${colorId}"[^>]*>${label}<\\/option>`));
  }
}
console.log('PASS: pink/apple_gold/lime_gold tee dropdown for 1515, 2020 and 3030.');
