import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, rm, access } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';

// Exercise the real designer boundaries, not a second implementation of shelf
// geometry. Browser XML parsing uses a temporary file and needs no dev server.
const root = fileURLToPath(new URL('../', import.meta.url));
const privateNames = ['removeItemsWithOwnedEndTapping', 'duplicateSceneItem', 'createItem'];
const result = await build({
  absWorkingDir: root,
  stdin: { contents: `
    export { ${privateNames.join(', ')}, normalizeDesignItems, synchronizeDesignerSceneItems,
      buildProductionData, itemsFromProductionWorkbook, buildDesignDocument,
      buildImportedComponentCartItem, calculatePrice, getDesignerKitLines,
      restoreCartDesign } from './components/DIYDesigner.tsx';
    export { detectShelfFrames, detectSideFrames, buildShelfAssembly, expandAutoShelfRemovalIds } from './utils/designerShelves.ts';
    export { findManualScrew, manualScrewFields } from './utils/designerManualScrews.ts';
    export { boardThicknessPatch, isDesignerPegboard } from './utils/designerPegboard.ts';
    export { rekeyImportedDesignItems } from './utils/designerImportRemap.ts';
    export { inspectDesignerImportItems } from './utils/designerImportPreflight.ts';
    export { encodeDesignerSnapshot } from './utils/designerCartSnapshot.ts';
    export { ACCESSORY_ROWS, ACCESSORY_CODE_IMAGE_MAP } from './data/accessoryCatalog.ts';
    export { INITIAL_PRODUCTS } from './constants.ts';
    export { ProductType } from './types.ts';
  `, resolveDir: root },
  bundle: true, platform: 'node', format: 'cjs', write: false,
  define: { 'import.meta.env.BASE_URL': '"/"' },
  plugins: [{ name: 'expose-shelf-boundaries', setup(builder) {
    builder.onLoad({ filter: /components\/DIYDesigner\.tsx$/ }, async ({ path }) => ({
      contents: `${await readFile(path, 'utf8')}\nexport { ${privateNames.join(', ')} };`, loader: 'tsx',
      resolveDir: fileURLToPath(new URL('../components/', import.meta.url)),
    }));
  } }],
});
const module = { exports: {} };
new Function('require', 'module', 'exports', result.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const api = module.exports;
const product = api.INITIAL_PRODUCTS.find(p => p.type === api.ProductType.ACCESSORY)
  || { id: 'diy-accessory', type: api.ProductType.ACCESSORY, name: { cn: '配件', en: 'Accessories', jp: 'アクセサリー' } };
const sync = items => api.synchronizeDesignerSceneItems(api.normalizeDesignItems(items));
const remove = (items, ids) => sync(api.removeItemsWithOwnedEndTapping(items,
  api.expandAutoShelfRemovalIds(items, new Set(ids))));
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`);
const signature = items => items.map(item => ({
  id: item.id, kind: item.kind, variantId: item.variantId,
  position: item.position, rotation: item.rotation,
  width: item.width, height: item.height, thickness: item.thickness,
  boardCutouts: item.boardCutouts,
  pegHolePattern: item.pegHolePattern, pegHoleDiameter: item.pegHoleDiameter, pegHolePitch: item.pegHolePitch,
  accessoryProfileSize: item.accessoryProfileSize, shelfSupportType: item.shelfSupportType,
  quantity: item.quantity, attachmentKey: item.attachmentKey,
  attachedProfileIds: item.attachedProfileIds, lockedPosition: Boolean(item.lockedPosition),
}));
const frameItems = (series, prefix, depth, width = 600) => {
  const size = Number(series.slice(0, 2));
  return [
    { position: [(size - width) / 2, 300, 0], rotation: [0, 90, 0], length: depth },
    { position: [(width - size) / 2, 300, 0], rotation: [0, 90, 0], length: depth },
    { position: [0, 300, (depth - size) / 2], rotation: [0, 0, 0], length: width - size * 2 },
    { position: [0, 300, -(depth - size) / 2], rotation: [0, 0, 0], length: width - size * 2 },
  ].map((geometry, index) => ({ ...api.createItem('profile', 0, series), ...geometry, id: `${prefix}-rail-${index}` }));
};
const cases = [];
function verifyRoundtrip(name, items) {
  const document = JSON.parse(JSON.stringify(api.buildDesignDocument(items, 'cn', { source: 'designer_json' })));
  assert.ok(document.production, `${name}: generated shelf remains production-exportable`);
  const inspected = api.inspectDesignerImportItems(document.items);
  assert.equal(inspected.valid, true, JSON.stringify(inspected.issues));
  const reopened = sync(document.items);
  assert.deepEqual(signature(reopened), signature(items), `${name}: JSON reopen preserves geometry and links`);

  const snapshot = api.encodeDesignerSnapshot(document);
  const restoredCart = api.restoreCartDesign([{ id: `${name}-cart`, product, quantity: 1, totalPrice: 0,
    config: { designerProjectId: name, designerSnapshot: snapshot } }]);
  assert.deepEqual(signature(sync(restoredCart.items)), signature(items), `${name}: cart snapshot restores one complete assembly`);

  const originalIds = new Set(items.map(item => item.id));
  const appended = api.rekeyImportedDesignItems(reopened, () => `${name}-append`);
  assert.ok(appended.every(item => !originalIds.has(item.id)));
  const appendedIds = new Set(appended.map(item => item.id));
  for (const item of appended.filter(item => item.attachmentKey)) {
    assert.ok(item.attachedProfileIds.every(id => appendedIds.has(id)), 'Appended shelf points only at appended parts');
    for (const oldId of originalIds) assert.ok(!item.attachmentKey.split(':').includes(oldId), 'Opaque key is remapped too');
  }
  cases.push({ name, items, production: api.buildProductionData(items, 'cn') });
  return appended;
}

for (const vertical of [false, true]) for (const series of ['2020', '3030']) for (const mode of ['full', 'inset']) {
  const name = `${series}-${mode}-${vertical ? 'side' : 'shelf'}`;
  const profiles = frameItems(series, name, vertical ? (series === '2020' ? 1601 : 1000) : 400);
  if (vertical) {
    for (const item of profiles) {
      const [x, y, z] = item.position;
      item.position = [x, -z || 0, y];
      item.rotation = [90, item.rotation[1], 0];
    }
  }
  const frames = vertical ? api.detectSideFrames : api.detectShelfFrames;
  const [frame] = frames(profiles);
  assert.ok(frame, `${name}: closed frame detected`);
  let sequence = 0;
  const generated = api.buildShelfAssembly(frame, { mode,
    thickness: series === '2020' ? 12 : 18, id: () => `${name}-shelf-${sequence++}` });
  assert.equal(generated.error, undefined);
  const items = sync([...profiles, ...generated.items]);
  const [board, ...hardware] = generated.items;
  assert.equal(hardware.length, mode === 'inset' ? 8 : vertical ? (series === '2020' ? 8 : 6) : 4);
  assert.equal(frames(items)[0].occupied, true, 'Existing panel prevents duplicate installation');
  verifyRoundtrip(name, items);
  // A loose copied board must not keep an ownership link to the old frame.
  const looseBoard = api.duplicateSceneItem(board);
  assert.equal(looseBoard.attachmentKey, undefined);
  assert.equal(looseBoard.attachedProfileIds, undefined);
  assert.equal(looseBoard.lockedPosition, false);

  const original = JSON.stringify(items);
  assert.deepEqual(remove(items, [board.id]).map(item => item.id), profiles.map(item => item.id), 'Deleting a shelf removes its owned hardware only');
  assert.deepEqual(remove(items, [profiles[0].id]).map(item => item.id), profiles.slice(1).map(item => item.id), 'Deleting a supporting rail removes its shelf and owned hardware');
  const oneRemoved = remove(items, [hardware[0].id]);
  assert.equal(oneRemoved.length, items.length - 1);
  assert.ok(oneRemoved.some(item => item.id === board.id), 'Deleting one support preserves its board');
  assert.ok(!sync(oneRemoved).some(item => item.id === hardware[0].id), 'Synchronization does not regenerate deleted hardware');
  assert.equal(JSON.stringify(items), original, 'Deletion leaves undo snapshot immutable');

  // Move only the frame: the board and surviving hardware follow through the
  // same synchronization used by the designer commit path.
  const delta = [120, 80, -70];
  const translated = sync(items.map(item => item.kind === 'profile'
    ? { ...item, position: item.position.map((v, i) => v + delta[i]) } : item));
  for (const part of generated.items) {
    const moved = translated.find(item => item.id === part.id);
    part.position.forEach((v, i) => near(moved.position[i], v + delta[i]));
  }
  if (mode === 'full') for (const bracket of hardware) {
    const row = api.ACCESSORY_ROWS.find(row => row.defId === '3' && row.series === series);
    const priced = api.calculatePrice(bracket);
    const cart = api.buildImportedComponentCartItem(bracket, priced, product, 'cn');
    assert.equal(bracket.variantId, 'catalog-no3');
    assert.equal(cart.config.catalogItemId, '3');
    assert.equal(cart.config.lines[0].id, row.key);
    assert.equal(cart.config.lines[0].code, 3);
    assert.equal(cart.config.lines[0].imageKey, row.imageKey || '3');
    assert.match(api.ACCESSORY_CODE_IMAGE_MAP[cart.config.lines[0].imageKey], /3\.jpg$/);
    assert.equal(priced, row.price.natural, 'No.3 includes its packed installation hardware');
    const kits = cart.config.lines.filter(line => line.kitRole);
    assert.deepEqual(kits.map(line => [line.kitRole, line.quantity, line.subtotal]), [['screw', 2, 0], ['nut', 2, 0]]);
    assert.deepEqual(api.getDesignerKitLines({ ...bracket, installationKit: false }), []);
    for (const dimension of ['length', 'width', 'height', 'thickness']) assert.equal(bracket[dimension], undefined, 'Schematic must not become a manufacturing dimension');
    assert.match(bracket.remark, /示意/, 'Saved and exported No.3 explicitly describes the schematic');
    assert.equal(api.inspectDesignerImportItems([{ ...bracket, accessoryProfileSize: '4040' }]).valid, false, 'Unimplemented series cannot bypass mesh validation');
    assert.equal(api.inspectDesignerImportItems([{ ...bracket, variantId: 'unknown-source' }]).valid, false, 'Other imported components still require a source mesh');
    assert.equal(api.inspectDesignerImportItems([{ ...bracket, sourceMesh: {} }]).valid, false, 'A schematic cannot masquerade as source geometry');
    assert.equal(api.inspectDesignerImportItems([{ ...bracket, width: 25 }]).valid, false, 'Schematic dimensions cannot be written as a manufacturing specification');
    assert.equal(api.normalizeDesignItems([{ ...bracket, quantity: 20 }])[0].quantity, 20, 'A catalogue quantity is not reset by source-mesh normalization');
  }
}
// Real 3030 rails terminating at the four posts of a middle shelf.
{
  const rails = frameItems('3030', 'notch', 400);
  const profiles = [
    ...rails.map((r,i) => i < 2 ? { ...r, length: 340 } : r),
    ...[-285,285].flatMap(x => [-185,185].map(z => ({
      ...api.createItem('profile',0,'3030'), id: `post-${x}-${z}`,
      position: [x,400,z], rotation: [0,0,90], length: 800,
    }))),
  ];
  const [frame] = api.detectShelfFrames(profiles, undefined, 'full');
  assert.ok(frame);
  let serial = 0;
  const result = api.buildShelfAssembly(frame, { mode: 'full', thickness: 12, id: () => 'notched-' + ++serial });
  assert.equal(result.error, undefined);
  const scene = sync([...profiles, ...result.items]);
  const panel = scene.find(i => i.kind === 'marine_board');
  assert.equal(panel.boardCutouts.length, 4);
  const appended = verifyRoundtrip('notched-shelf', scene);
  const remapped = appended.find(i => i.kind === 'marine_board');
  for (const cut of remapped.boardCutouts) {
    assert.ok(appended.some(i => i.kind === 'profile' && i.id === cut.sourceId), 'remapped cut belongs to its imported post');
  }
}
// The split starts with two 5 mm sides. Only the piece changed to 12 mm takes round holes.
{
  const profiles = frameItems('2020', 'wide', 2280, 1540).map(item => ({
    ...item, position: [item.position[0], -item.position[2] || 0, item.position[1]], rotation: [90, item.rotation[1], 0],
  }));
  const [frame] = api.detectSideFrames(profiles);
  let serial = 0;
  const options = { mode: 'full', thickness: 5, sidePattern: 'ikea', id: () => 'cut-' + ++serial };
  assert.equal(api.buildShelfAssembly(frame, options).items.length, 0);
  assert.deepEqual(api.buildShelfAssembly(frame, { ...options, sidePattern: 'round', confirmSplit: true }),
    { items: [], error: 'side_pattern' }, 'a split cannot silently turn an unsupported pegboard into solid panels');
  const parts = api.buildShelfAssembly(frame, { ...options, confirmSplit: true }).items;
  const boards = parts.filter(api.isDesignerPegboard);
  assert.equal(boards.length, 2);
  for (const b of boards) {
    assert.deepEqual([b.width, b.height, b.thickness, b.pegHolePattern], [770, 2280, 5, 'ikea']);
    assert.equal(parts.filter(i => i.attachedProfileIds?.includes(b.id)).length, 8);
    near(api.calculatePrice(b), Number((0.77 * 2.28 * (155 / 12 * 5 + 100)).toFixed(1)));
  }
  Object.assign(boards[0], api.boardThicknessPatch(boards[0], 12), { pegHolePitch: 80, pegHoleDiameter: 13.5 });
  const scene = sync([...profiles, ...parts]);
  const appended = sync(verifyRoundtrip('split-side-pegboard', scene));
  for (const restored of [scene, appended]) {
    const panels = restored.filter(api.isDesignerPegboard);
    assert.deepEqual(panels.map(b => [b.thickness, b.pegHolePattern]), [[12, 'round'], [5, 'ikea']]);
    assert.equal(panels[0].pegHolePitch, 80);
    assert.equal(panels[0].pegHoleDiameter, 13.5);
    assert.equal(Math.abs(panels[1].position[0] - panels[0].position[0]), 770);
    const after = remove(restored, [panels[0].id]);
    assert.equal(after.length, restored.length - 9);
    assert.equal(after.find(api.isDesignerPegboard).id, panels[1].id);
  }
}
console.log('PASS: shelf JSON/cart snapshot, appended IDs/links, scoped deletion, immutable undo input, frame following and exact No.3 cart/kit identity.');

const extraScrews = ['10_2020_m5x8_cap', '10_3030_m8x20_btn'].map((sku, index) => ({
  ...api.createItem('screw'), ...api.manualScrewFields(api.findManualScrew(sku)), id: 'manual-' + index,
  colorId: 'pink', surfaceProcess: 'water_based', quantity: 4 - index, autoGenerated: false,
}));
verifyRoundtrip('manual-screws', sync(extraScrews));

// Production XLSX uses the browser DOMParser. Run the real writer and reader
// in installed Chrome instead of substituting a test XML parser.
const candidates = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
let chrome;
for (const path of candidates) { try { await access(path); chrome = path; break; } catch {} }
assert.ok(chrome, 'Set CHROME_PATH to run the production XLSX browser roundtrip');
const browserBundle = await build({ absWorkingDir: root, stdin: { contents: `
  import { buildProductionXlsx, parseProductionXlsx } from './utils/productionXlsx.ts';
  try {
    const results = ${JSON.stringify(cases.map(entry => entry.production))}.map(data => {
      const bytes = buildProductionXlsx(data);
      return parseProductionXlsx(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    });
    document.getElementById('result').textContent = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify({ results }))));
  } catch (error) { document.getElementById('result').textContent = btoa(JSON.stringify({ error: String(error) })); }
`, resolveDir: root }, bundle: true, platform: 'browser', format: 'iife', write: false });
const temporary = await mkdtemp(join(tmpdir(), 'designer-shelf-roundtrip-'));
try {
  const htmlPath = join(temporary, 'roundtrip.html');
  await writeFile(htmlPath, `<!doctype html><meta charset="utf-8"><pre id="result"></pre><script>${browserBundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script>`);
  const html = execFileSync(chrome, ['--headless', '--disable-gpu', '--no-first-run', '--disable-extensions',
    '--disable-background-networking', `--user-data-dir=${join(temporary, 'chrome-profile')}`, '--dump-dom', pathToFileURL(htmlPath).href],
  { encoding: 'utf8', timeout: 30000, maxBuffer: 4 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  const encoded = html.match(/<pre id="result">([^<]+)<\/pre>/)?.[1];
  assert.ok(encoded, 'Chrome did not produce a workbook roundtrip result');
  const parsed = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
  assert.equal(parsed.error, undefined);
  for (let index = 0; index < cases.length; index++) {
    const expected = cases[index];
    const workbookItems = sync(api.itemsFromProductionWorkbook(parsed.results[index]));
    if (expected.name === 'manual-screws') {
      assert.deepEqual(parsed.results[index].parts.map(p => [p.screwOrderThreadSize, p.screwOrderLengthMm,
        Boolean(p.screwIncludesElasticFastener)]), [['M5', 8, false], ['M8', 20, true]]);
      assert.ok(workbookItems.every(i => i.colorId === 'pink' && !i.linkedHoleId));
    }
    assert.deepEqual(signature(workbookItems), signature(expected.items), `${expected.name}: actual XLSX roundtrip preserves shelf and hardware`);
    const before = expected.items.reduce((sum, item) => sum + api.calculatePrice(item), 0);
    const after = workbookItems.reduce((sum, item) => sum + api.calculatePrice(item), 0);
    near(after, before);
  }
} finally { await rm(temporary, { recursive: true, force: true }); }
console.log('PASS: full/inset shelves, side panels and manual screw SKUs survive browser XLSX write/read and restoration with unchanged price.');
