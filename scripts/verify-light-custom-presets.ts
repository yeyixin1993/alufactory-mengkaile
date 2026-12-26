import assert from 'node:assert/strict';
import { Box3, Euler, MathUtils, Matrix4, Vector3 } from 'three';
import { profileSize } from '../utils/stepGeometry';
import { defaultPegSpec } from '../utils/pegboardPlan';
import { syncAutoShelves } from '../utils/designerShelves';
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
import {
  buildProductionData, completeParametricFurnitureTemplate, inspectDesignerSurfaceSelections, materializeLightCustomScene,
  type DIYSceneItem,
} from '../components/DIYDesigner';

// Measure the real manufactured parts independently of the config and summary.
// Base accessories establish floor level. TV reference meshes and handles are excluded.
function envelope(items: DIYSceneItem[]) {
  const bounds = new Box3();
  for (const item of items) {
    if (item.catalogPreviewOnly || !['profile', 'marine_board', 'plate', 'pegboard', 'cabinet_door'].includes(item.kind)) continue;
    const [width, height] = profileSize(item.variantId);
    const size = item.kind === 'profile' ? new Vector3(item.length, height, width)
      : new Vector3(item.width, item.height, item.thickness);
    const rotation = new Euler(...item.rotation.map(MathUtils.degToRad));
    const transform = new Matrix4().makeRotationFromEuler(rotation).setPosition(...item.position);
    bounds.union(new Box3().setFromCenterAndSize(new Vector3(), size).applyMatrix4(transform));
  }
  return [bounds.max.x - bounds.min.x, bounds.max.y, bounds.max.z - bounds.min.z].map(v => +v.toFixed(3));
}

const sideBoardsOf = (items: DIYSceneItem[]) => items.filter(item =>
  item.attachmentKey?.includes(':side-') && item.attachmentKey.endsWith(':BOARD'));

function checkPanels(config: LightCustomConfig, thickness: 2 | 12 | 18) {
  const { items, normalized, payload, check, warnings } = materializeLightCustomScene(config);
  const label = [config.presetId, config.frameOption, config.sidePanelType, config.backPanelOverlay].join('/');
  assert.ok(check.valid, label + check.issues.join(', '));
  assert.deepEqual(warnings, [], label);
  const span = normalized.kind === 'l_corner_rack' ? normalized.returnSpanMm : normalized.depthMm;
  const expected = [normalized.widthMm, normalized.heightMm, span];
  assert.deepEqual(envelope(items), expected, label);
  const { summary } = payload;
  assert.deepEqual([summary.lengthMm ?? summary.widthMm, summary.heightMm, summary.depthMm ?? summary.widthMm], expected, label);
  assert.deepEqual(payload.finishedFurniture?.parameters, summary);
  const panels = sideBoardsOf(items);
  for (const side of ['left', 'right', 'back'] as const) {
    assert.equal(panels.some(p => p.attachmentKey.includes(':side-' + side + ':')), !!config.sidePanels?.[side], label + side);
  }
  const peg = config.sidePanelType === 'pegboard' || !!config.sidePanelPegboard;
  assert.equal(summary.sidePanelType, thickness === 2 ? 'aluminum' : 'marine');
  assert.equal(summary.sidePanelPegboard, Number(peg));
  const defaults = defaultPegSpec(thickness === 2 ? 'aluminum' : 'marine');
  const { parts } = buildProductionData(panels, 'cn');
  for (const panel of panels) {
    assert.equal(panel.thickness, thickness);
    assert.equal(panel.kind, thickness === 2 ? peg ? 'pegboard' : 'plate' : 'marine_board');
    assert.ok(!panel.panelFitError);
    const part = parts.find(p => p.id === panel.id)!;
    for (const source of [panel, part]) {
      assert.equal(source.pegHolePattern, peg ? defaults.pattern : undefined);
      assert.equal(source.pegHolePitch, peg ? defaults.pitch : undefined);
      assert.equal(source.pegHoleDiameter, peg && thickness !== 2 ? defaults.diameter : undefined);
    }
  }
  return { items, normalized, panels };
}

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
  const sidePanels = { left: true, right: true, back: preset.id !== 'display-rack-3' };
  const thickness = preset.id === 'display-rack-3' || preset.defaults.frameOption === '3030' ? 18 : 12;
  checkPanels({ ...preset.defaults, sidePanels }, thickness);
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
const sideBoards = sideBoardsOf(full.items);
assert.ok(sideBoards.length >= 3, `side/back panels missing: ${sideBoards.length} (${full.warnings.join(',')})`);
assert.deepEqual(inspectDesignerSurfaceSelections(full.items).map(item => item.name), []);

const allSides = { left: true, right: true, back: true };
for (const frameOption of ['2020', '2040_2020', '2047_2020', '3030'] as const) {
  const thickness = frameOption === '3030' ? 18 : 12;
  const wood = { ...open, frameOption, sidePanels: allSides, sidePanelPegboard: true };
  const { items, normalized } = checkPanels(wood, thickness);
  const [frameWidth, , frameDepth] = envelope(items.filter(item => item.kind === 'profile'));
  assert.equal(frameWidth, open.widthMm - 2 * thickness);
  assert.equal(frameDepth, open.depthMm - thickness);
  const inset = checkPanels({ ...normalized, shelfOverlayMode: 'full', backPanelOverlay: 'inset' }, thickness);
  const backs = inset.panels.filter(p => p.attachmentKey.includes(':side-back:'));
  assert.equal(backs.length, open.columns * (open.layers + 1));
  const shelves = inset.items.filter(p => p.kind === 'marine_board' && p.attachmentKey?.startsWith('PANEL:AUTO-SHELF:full:') && !p.attachmentKey.includes(':side-'));
  for (const board of backs) {
    assert.ok(shelves.every(shelf => Math.abs(board.position[1] - shelf.position[1]) >= (board.height! + shelf.thickness!) / 2));
    assert.equal(inset.items.filter(i => i.attachedProfileIds?.[0] === board.id).length, 8);
  }
  assert.deepEqual(sideBoardsOf(syncAutoShelves(inset.items)), inset.panels);
  const aluminum = { ...normalized, sidePanelType: 'aluminum' as const };
  checkPanels(aluminum, 2);
  checkPanels({ ...aluminum, sidePanelPegboard: false, sidePanels: { left: true } }, 2);
  checkPanels({ ...aluminum, backPanelOverlay: 'inset' }, 2);
  checkPanels({ ...wood, widthMm: 450, depthMm: 260, heightMm: 500, shelfOverlayMode: 'full', withDoors: true }, thickness);
  assert.ok(estimateLightCustomPriceCny(wood) > estimateLightCustomPriceCny({ ...wood, sidePanelPegboard: false }));
}
checkPanels({ ...open, widthMm: 1601, depthMm: 487, heightMm: 1777, sidePanels: allSides, shelfOverlayMode: 'full' }, 18);
checkPanels({ ...resized, sidePanels: allSides, shelfOverlayMode: 'full' }, 18);
checkPanels({ ...open, sidePanels: { back: true }, sidePanelType: 'pegboard' }, 2);
checkPanels({ ...loaded, sidePanelPegboard: true, doorMaterial: 'marine', doorOverlay: 'full' }, 18);
checkPanels({ ...getLightCustomPreset('printer-rack').defaults, frameOption: '2047_2020', sidePanels: allSides, withDoors: true }, 12);
checkPanels({ ...getLightCustomPreset('trofast-cabinet').defaults, openingSide: 'long', sidePanelType: 'aluminum', sidePanels: { right: true } }, 2);
checkPanels({ ...getLightCustomPreset('display-rack-3').defaults, widthMm: 400, sidePanels: { left: true, right: true } }, 18);
for (const widthMm of [1400, 1733]) {
  checkPanels({ ...getLightCustomPreset('tv-stand').defaults, widthMm, sidePanels: allSides, withDoors: true }, 18);
}

for (const cornerSide of ['left', 'right'] as const) {
  const config = { ...getLightCustomPreset('l-display-rack').defaults, cornerSide };
  const corner = materializeLightCustomScene(config);
  checkPanels({ ...config, sidePanels: { [cornerSide]: true, back: true } }, 18);
  checkPanels({ ...config, widthMm: 3000, returnSpanMm: 3000, sidePanels: allSides }, 18);
  assert.equal(corner.check.valid, true, corner.check.issues.join('; '));
}

assert.equal(resolveLightCustomSurface('green', 1200)?.surfaceProcess, 'anodized');
assert.equal(resolveLightCustomSurface('green', 2000)?.surfaceProcess, 'water_based');

console.log('PASS: 9 light presets, 50mm cup-foot lift, rolling-cart casters on 3030/2047, printer drawers + doors, TV stand, panels, colors.');
