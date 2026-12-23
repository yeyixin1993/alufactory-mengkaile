import assert from 'node:assert/strict';
import {
  buildLightCustomTemplatePayload,
  estimateLightCustomPriceCny,
  LIGHT_CUSTOM_PRESETS,
  normalizeLightCustomConfig,
  resolveLightCustomSurface,
} from '../utils/lightCustomPresets';
import { completeParametricFurnitureTemplate } from '../components/DIYDesigner';

for (const preset of LIGHT_CUSTOM_PRESETS) {
  const normalized = normalizeLightCustomConfig(preset.defaults);
  const payload = buildLightCustomTemplatePayload(normalized);
  assert.ok(payload.items.length > 0, `Preset ${preset.id} must produce scene items`);

  const completed = completeParametricFurnitureTemplate(payload);
  assert.equal(
    completed.check.valid,
    true,
    `Preset ${preset.id} failed connection check: ${completed.check.issues.join('; ')}`,
  );

  const price = estimateLightCustomPriceCny(normalized, 'standard');
  assert.ok(Number.isFinite(price) && price > 100, `Preset ${preset.id} invalid price: ${price}`);
  const vipPlusPrice = estimateLightCustomPriceCny(normalized, 'vip_plus');
  assert.ok(vipPlusPrice <= price, `Preset ${preset.id} VIP+ price should be <= standard`);
}

// Verify surface auto-selection boundary (>1500mm switches Pine Green to water_based, <=1500mm keeps anodized)
const surfaceShort = resolveLightCustomSurface('green', 1200);
assert.equal(surfaceShort?.surfaceProcess, 'anodized');
const surfaceLong = resolveLightCustomSurface('green', 2000);
assert.equal(surfaceLong?.surfaceProcess, 'water_based');
assert.equal(surfaceLong?.surfaceCutEnd, 'colored');

// Verify custom resized 4-column wide rack (2400 x 2200 x 420)
const resizedPayload = buildLightCustomTemplatePayload({
  ...LIGHT_CUSTOM_PRESETS[0].defaults,
  widthMm: 2400,
  heightMm: 2200,
  depthMm: 420,
  columns: 4,
  layers: 4,
  profileColorId: 'indigo_blue',
});
const resizedCompleted = completeParametricFurnitureTemplate(resizedPayload);
assert.equal(resizedCompleted.check.valid, true, resizedCompleted.check.issues.join('; '));

console.log('PASS: all 6 Light Customization presets, >1500mm surface process transitions, and custom resized multi-bay assemblies validated.');
