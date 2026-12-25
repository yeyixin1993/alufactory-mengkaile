import assert from 'node:assert/strict';
import {
  buildLightCustomTemplatePayload,
  estimateLightCustomPriceCny,
  getLightCustomPreset,
  LIGHT_CUSTOM_PRESETS,
  normalizeLightCustomConfig,
  normalizeLightCustomPresetId,
  resolveLightCustomSurface,
  type LightCustomConfig,
} from '../utils/lightCustomPresets';
import { completeParametricFurnitureTemplate, inspectDesignerSurfaceSelections, materializeLightCustomScene } from '../components/DIYDesigner';

const postBottoms = (items: any[]) => items
  .filter(item => item.kind === 'profile' && item.rotation[2] === 90)
  .map(item => Math.round((item.position[1] - item.length / 2) * 10) / 10);

const checkBase = (label: string, items: any[], base: 'foot' | 'caster' | 'none') => {
  const lift = base === 'foot' ? 50 : base === 'caster' ? 80 : 0;
  const bottoms = postBottoms(items);
  assert.ok(bottoms.length > 0, `${label}: no posts`);
  assert.ok(bottoms.every(y => Math.abs(y - lift) < 0.6), `${label}: post bottoms ${bottoms.join(',')} != ${lift}`);
  if (base === 'none') return;
  const parts = items.filter(item => item.kind === base);
  assert.ok(parts.length >= 4, `${label}: expected >=4 ${base}, got ${parts.length}`);
  assert.ok(parts.every(part => Math.abs((part.height || 0) - lift) < 0.6 && part.position[1] === 0),
    `${label}: ${base} must reach post bottom (${parts.map(p => p.height).join(',')})`);
};

assert.equal(LIGHT_CUSTOM_PRESETS.length, 9);
for (const legacy of ['rack-3col', 'rack-2col-low', 'rack-3col-open'] as const) {
  assert.equal(normalizeLightCustomPresetId(legacy), 'open-rack');
}

for (const preset of LIGHT_CUSTOM_PRESETS) {
  if (preset.id === 'mirror') {
    // 镜框没有 3D 件：估价走 calculateMirrorFrame，只验证价格有限且为正。
    const mirrorPrice = estimateLightCustomPriceCny(preset.defaults, 'standard');
    assert.ok(Number.isFinite(mirrorPrice) && mirrorPrice > 0, `mirror invalid price: ${mirrorPrice}`);
    assert.ok(estimateLightCustomPriceCny(preset.defaults, 'vip_plus') <= mirrorPrice);
    continue;
  }
  const result = materializeLightCustomScene(preset.defaults);
  assert.equal(result.check.valid, true, `${preset.id}: ${result.check.issues.join('; ')}`);
  assert.ok(result.items.length > 0, `${preset.id} produced no items`);
  const price = estimateLightCustomPriceCny(result.normalized, 'standard');
  assert.ok(Number.isFinite(price) && price > 100, `${preset.id} invalid price: ${price}`);
  assert.ok(estimateLightCustomPriceCny(result.normalized, 'vip_plus') <= price);
  if (result.normalized.kind === 'wardrobe' || result.normalized.kind === 'printer_rack') {
    checkBase(preset.id, result.items, result.normalized.baseOption || 'none');
  }
}

// Open rack: columns/layers stay independent of size edits.
const open = getLightCustomPreset('open-rack').defaults;
const resized = normalizeLightCustomConfig({ ...open, widthMm: 2400, heightMm: 2200, columns: 4, layers: 4 });
assert.equal(resized.columns, 4);
assert.equal(resized.layers, 4);
assert.equal(completeParametricFurnitureTemplate(buildLightCustomTemplatePayload(resized)).check.valid, true);

// Wardrobe closet ships with doors.
const closet = materializeLightCustomScene(getLightCustomPreset('wardrobe-closet').defaults);
assert.ok(closet.items.some(item => item.kind === 'cabinet_door'), 'wardrobe-closet must include doors');

// Rolling cart: only 3030 / 2047+2020, always M8 casters.
for (const frameOption of ['3030', '2047_2020', '2040_2020'] as const) {
  const cart = materializeLightCustomScene({ ...getLightCustomPreset('rolling-cart').defaults, frameOption, baseOption: 'none' });
  assert.equal(cart.check.valid, true, cart.check.issues.join('; '));
  assert.equal(cart.normalized.baseOption, 'caster');
  assert.ok(cart.normalized.frameOption === '3030' || cart.normalized.frameOption === '2047_2020');
  checkBase(`rolling-cart/${frameOption}`, cart.items, 'caster');
  assert.ok(cart.items.filter(item => item.kind === 'caster').every(item => item.accessoryThreadSize === 'M8'));
}

// Printer rack: drawers at the bottom; doors stay above the drawer slides.
const printer = materializeLightCustomScene({ ...getLightCustomPreset('printer-rack').defaults, withDoors: true });
const slides = printer.items.filter(item => item.shelfSupportType === 'drawer_slide_pair');
assert.ok(slides.length > 0, 'printer rack needs drawer slides');
const doors = printer.items.filter(item => item.kind === 'cabinet_door');
assert.ok(doors.length > 0, 'printer rack doors missing');
const slideTop = Math.max(...slides.map(item => item.position[1] + (item.height || 45) / 2));
assert.ok(doors.every(door => door.position[1] - (door.height || 0) / 2 >= slideTop), 'printer doors must not cover drawers');

// Full options: colored hardware, colored board, overlay shelves, side/back panels, doors.
const loaded: LightCustomConfig = {
  ...open, accessoryColorId: 'follow_profile', marineBoardColorId: 'black', shelfOverlayMode: 'full',
  sidePanels: { left: true, right: true, back: true }, withDoors: true,
};
const full = materializeLightCustomScene(loaded);
assert.equal(full.check.valid, true);
assert.ok(full.items.some(item => item.kind === 'cabinet_door'));
assert.ok(full.items.filter(item => item.kind === 'marine_board').every(item => item.colorId === 'black'));
assert.ok(full.items.filter(item => item.kind === 'connector').every(item => item.colorId === open.profileColorId));
const sideBoards = full.items.filter(item => item.attachmentKey?.includes(':side-'));
assert.ok(sideBoards.length >= 3, `side/back panels missing: ${sideBoards.length} (${full.warnings.join(',')})`);
assert.deepEqual(inspectDesignerSurfaceSelections(full.items).map(item => item.name), []);

for (const cornerSide of ['left', 'right'] as const) {
  const corner = materializeLightCustomScene({ ...getLightCustomPreset('l-display-rack').defaults, cornerSide });
  assert.equal(corner.check.valid, true, corner.check.issues.join('; '));
}

assert.equal(resolveLightCustomSurface('green', 1200)?.surfaceProcess, 'anodized');
assert.equal(resolveLightCustomSurface('green', 2000)?.surfaceProcess, 'water_based');

console.log('PASS: 9 light presets, 50mm cup-foot lift, rolling-cart casters on 3030/2047, printer drawers + doors, TV stand, panels, colors.');
