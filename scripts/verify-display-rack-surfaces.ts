import assert from 'node:assert/strict';
import seedColors from '../alufactory-backend/app/profile_colors_seed.json';
import { SURFACE_PROCESSES, selectProfileSurface, type ColorProcessCatalog } from '../data/profileColorProcesses';
import { buildDisplayRack3Template, DISPLAY_RACK_3_BASELINE, type DisplayRack3Parameters } from '../utils/parametricDisplayRack';

const catalog: ColorProcessCatalog = {
  enabled: true, processes: SURFACE_PROCESSES,
  colors: seedColors.filter(color => color.mappingStatus === 'confirmed') as ColorProcessCatalog['colors'],
  legacyColors: seedColors.filter(color => color.mappingStatus === 'pending') as ColorProcessCatalog['legacyColors'],
  retiredColors: [],
};
const disabled = { ...catalog, enabled: false };
const selection = (colorId: string, process: 'anodized' | 'water_based' | 'textured') => {
  const value = selectProfileSurface(colorId, process, undefined, false, catalog);
  assert.ok(value, colorId);
  const { colorId: profileColorId, ...metadata } = value;
  return { profileColorId, ...metadata };
};
const baseline = buildDisplayRack3Template(DISPLAY_RACK_3_BASELINE, disabled);
const baselineLengths = baseline.items.filter(item => item.kind === 'profile').map(item => item.length);

for (const [color, process] of [['natural', 'anodized'], ['black', 'anodized'], ['red', 'water_based'], ['textured_brown', 'textured']] as const) {
  const metadata = selection(color, process);
  const parameters: DisplayRack3Parameters = { ...DISPLAY_RACK_3_BASELINE, ...metadata, colorHex: '#123456', colorImageUrl: '/images/fixture.jpg' };
  const payload = buildDisplayRack3Template(parameters, catalog);
  const profiles = payload.items.filter(item => item.kind === 'profile');
  assert.deepEqual(profiles.map(item => item.length), baselineLengths, 'Changing a surface must not alter dimensions');
  for (const item of profiles) {
    assert.equal(item.colorId, color);
    assert.equal(item.surfaceProcess, process);
    assert.equal(item.surfaceProcessName, metadata.surfaceProcessName);
    assert.equal(item.surfaceCutEnd, metadata.surfaceCutEnd);
    assert.equal(item.finish, metadata.finish);
    assert.deepEqual(item.colorNames, metadata.colorNames);
    assert.equal(item.colorHex, '#123456');
    assert.equal(item.colorImageUrl, '/images/fixture.jpg');
  }
  assert.ok(payload.items.filter(item => item.kind !== 'profile').every(item => !item.surfaceProcess), 'Profile surface must not change hardware or boards');
  assert.equal(payload.finishedFurniture?.totalPriceCny, color === 'natural' ? 4500 : 5000);
  assert.equal(payload.summary.profileColorNameCn, metadata.colorNames?.cn);
  assert.equal(payload.summary.surfaceProcess, process);
}

const shortAnodized = { ...DISPLAY_RACK_3_BASELINE, ...selection('red', 'anodized') };
assert.throws(() => buildDisplayRack3Template(shortAnodized, catalog), /1500mm.*喷砂高定水性漆.*3000mm/);
assert.equal(shortAnodized.surfaceProcess, 'anodized', 'Validation must not switch the chosen process');
assert.equal(shortAnodized.heightMm, 2000, 'Validation must not truncate the design');
const cabinetOnly = buildDisplayRack3Template({ ...shortAnodized, upperLevels: 0 }, catalog);
assert.ok(cabinetOnly.items.filter(item => item.kind === 'profile').every(item => (item.length || 0) <= 1500));

assert.throws(() => buildDisplayRack3Template(DISPLAY_RACK_3_BASELINE, catalog), /先选择型材颜色与上色工艺/);
assert.throws(() => buildDisplayRack3Template({ ...DISPLAY_RACK_3_BASELINE, ...selection('black', 'anodized') }, disabled), /目录当前不可用/);
const retired = { ...catalog, colors: catalog.colors.filter(color => color.id !== 'black') };
assert.throws(() => buildDisplayRack3Template({ ...DISPLAY_RACK_3_BASELINE, ...selection('black', 'anodized') }, retired), /不可用|最长/);
const reduced = { ...catalog, colors: catalog.colors.map(color => color.id === 'red' ? { ...color, maxLengthMmByProcess: { ...color.maxLengthMmByProcess, water_based: 1000 } } : color) };
assert.throws(() => buildDisplayRack3Template({ ...DISPLAY_RACK_3_BASELINE, ...selection('red', 'water_based') }, reduced), /1000mm/);
console.log('Display rack surface snapshots and manufacturing limits verified.');
