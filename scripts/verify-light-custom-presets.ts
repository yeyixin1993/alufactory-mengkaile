import assert from 'node:assert/strict';
import { Box3, Euler, MathUtils, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { profileSize } from '../utils/stepGeometry';
import { buildPegboardPlan, defaultPegSpec, defaultThroughOffset, frameDimensions } from '../utils/pegboardPlan';
import { cartPegboardSpec, pegMountLabel } from '../utils/cartBoards';
import { consolidateFactoryPanelRemarks } from '../utils/cartAccessories';
import { partitionCartBySelection, reconcileCartSelection, toggleCartIdsSelection } from '../utils/cartSelection';
import { DESIGNER_SHIPPING_PROVINCES, estimateDesignerShipping } from '../utils/designerLandedEstimate';
import { calculateMirrorFrame } from '../utils/mirrorFrame';
import { ProductType } from '../types';
import { syncAutoShelves } from '../utils/designerShelves';
import {
  buildLightCustomTemplatePayload,
  estimateLightCustomPriceCny,
  getLightCustomPreset,
  LIGHT_CUSTOM_PRESETS,
  lightCustomFrameDimensions,
  normalizeLightCustomConfig,
  normalizeLightCustomPresetId,
  PROFILE_COLOR_HEX,
  resolveLightCustomSurface,
  type LightCustomConfig,
} from '../utils/lightCustomPresets';
import {
  buildProductionData, calculatePrice, completeParametricFurnitureTemplate, createAccessoryObject, designerProductSurfaceKind,
  inspectDesignerSurfaceSelections, materializeLightCustomScene, normalizeDesignItems, validateDisplayRackConnectionSystem,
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
    const mirrorPrice = estimateLightCustomPriceCny(preset.defaults, 'standard');
    assert.ok(Number.isFinite(mirrorPrice) && mirrorPrice > 0, `mirror invalid price: ${mirrorPrice}`);
    assert.ok(estimateLightCustomPriceCny(preset.defaults, 'vip_plus') <= mirrorPrice);
    const mirrorScene = materializeLightCustomScene(preset.defaults);
    const sceneTotal = Number(mirrorScene.items.reduce((sum, item) => sum + calculatePrice(item), 0).toFixed(1));
    assert.equal(sceneTotal, mirrorPrice, `mirror scene total ${sceneTotal} must equal BOM estimate ${mirrorPrice}`);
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

// TROFAST uses a pair of cut-to-length aluminum ledges per basket, distinct from board kits.
const trofast = getLightCustomPreset('trofast-cabinet').defaults;
for (const [profileColorId, accessoryColorId, colorId, process, rate] of [
  ['apple_gold', 'follow_profile', 'apple_gold', 'anodized', 10],
  ['orange', 'follow_profile', 'orange', 'anodized', 12],
  ['cola_red', 'follow_profile', 'cola_red', 'water_based', 12],
  ['orange', 'cola_red', 'cola_red', 'water_based', 12],
  ['cola_red', 'natural', 'natural', undefined, 8],
  ['textured_brown', 'follow_profile', 'natural', undefined, 8],
] as const) {
  const { payload, normalized, items, warnings } = materializeLightCustomScene({ ...trofast, profileColorId, accessoryColorId });
  assert.deepEqual(warnings, []);
  assert.deepEqual(inspectDesignerSurfaceSelections(items), []);
  const supports = items.filter(i => i.kind === 'shelf_support' && i.shelfSupportType === 'linear');
  assert.equal(supports.length, normalized.columns * normalized.layers * 2);
  const restored = normalizeDesignItems(JSON.parse(JSON.stringify(supports)));
  const { parts } = buildProductionData(supports, 'cn');
  for (const support of [...supports, ...restored, ...parts, ...payload.items.filter(i => i.kind === 'shelf_support')]) {
    assert.equal(support.colorId, colorId);
    assert.equal(support.surfaceProcess, process);
    assert.equal(support.surfaceCutEnd, undefined);
    assert.equal(support.anodizedFinish, process === 'anodized' ? 'matte' : undefined);
    assert.equal(support.accessoryPrice, Number((supports[0].thickness! * rate / 1000).toFixed(2)));
  }
  assert.equal(designerProductSurfaceKind(supports[0]), 'anodizable_accessory');
  const body = createAccessoryObject(supports[0], false).children[0];
  assert.ok(body instanceof Mesh && body.material instanceof MeshStandardMaterial);
  assert.equal('#' + body.material.color.getHexString(), PROFILE_COLOR_HEX[colorId]);
  for (const bracket of items.filter(i => i.kind === 'connector')) {
    assert.equal(bracket.surfaceProcess, ['natural', 'orange'].includes(colorId) ? undefined : 'water_based');
  }
}
const insetTrofast = materializeLightCustomScene({ ...trofast, profileColorId: 'orange',
  sidePanels: { back: true }, backPanelOverlay: 'inset', depthMm: 420 });
assert.deepEqual(insetTrofast.warnings, []);
assert.ok(insetTrofast.items.some(i => i.shelfSupportType === 'board_12mm'));
assert.ok(insetTrofast.items.filter(i => i.kind === 'shelf_support' || i.kind === 'extruded_connector')
  .every(i => i.colorId === 'orange' && i.surfaceProcess === 'anodized'));
checkPanels({ ...getLightCustomPreset('display-rack-3').defaults, widthMm: 400, sidePanels: { left: true, right: true } }, 18);
for (const widthMm of [1200, 1400, 1733]) {
  checkPanels({ ...getLightCustomPreset('tv-stand').defaults, widthMm, sidePanels: allSides, withDoors: true }, 18);
}

// Strict W×D×H priority checks: sub-options and adding doors MUST NEVER mutate widthMm, heightMm, or depthMm.
{
  // 1) TV stand: changing tvSize (55 -> 65 -> 75), tvPlacement (on_top -> wrapped), or adding doors (all / expose_tv) preserves exact W×D×H
  for (const tvPlacement of ['on_top', 'wrapped'] as const) {
    for (const tvDoorMode of ['all', 'expose_tv'] as const) {
      for (const heightMm of [700, 900, 1500, 2100]) {
        const tvCfg = normalizeLightCustomConfig({
          ...getLightCustomPreset('tv-stand').defaults,
          widthMm: 1550,
          heightMm,
          depthMm: 360,
          tvSize: '75',
          tvPlacement,
          withDoors: true,
          tvDoorMode,
        });
        assert.deepEqual([tvCfg.widthMm, tvCfg.heightMm, tvCfg.depthMm], [1550, heightMm, 360]);
        const tvScene = materializeLightCustomScene(tvCfg);
        assert.equal(tvScene.check.valid, true);
        assert.deepEqual(tvScene.warnings, []);
        assert.deepEqual(envelope(tvScene.items), [1550, heightMm, 360]);
      }
    }
  }

  // 2) TROFAST is grid-driven even with legacy dimensions, two side panels, a back and doors.
  const trofastCustom = normalizeLightCustomConfig({
    ...getLightCustomPreset('trofast-cabinet').defaults,
    widthMm: 1120,
    heightMm: 820,
    depthMm: 420,
    openingSide: 'long',
    withDoors: true,
    sidePanels: allSides,
  });
  assert.deepEqual([trofastCustom.widthMm, trofastCustom.heightMm, trofastCustom.depthMm], [1364, 767, 372]);
  assert.deepEqual(normalizeLightCustomConfig(trofastCustom), trofastCustom);
  const trofastScene = materializeLightCustomScene(trofastCustom);
  assert.deepEqual(trofastScene.warnings, []);
  assert.deepEqual(envelope(trofastScene.items), [1364, 767, 372]);
  assert.deepEqual(envelope(trofastScene.items.filter(i => i.kind === 'profile')), [1340, 755, 340]);
  assert.equal(trofastScene.payload.summary.openingWidthMm, 420);
  assert.equal(trofastScene.payload.summary.openingDepthMm, 300);

  // 3) Display rack 3.0: lowering heightMm to 1500 with upperLevels=4 clamps upperLevels to fit 1500 without throwing or altering heightMm
  const lowDisplayRack = normalizeLightCustomConfig({
    ...getLightCustomPreset('display-rack-3').defaults,
    widthMm: 760,
    heightMm: 1500,
    depthMm: 430,
    upperLevels: 4,
  });
  assert.deepEqual([lowDisplayRack.widthMm, lowDisplayRack.heightMm, lowDisplayRack.depthMm], [760, 1500, 430]);
  const lowDisplayScene = materializeLightCustomScene(lowDisplayRack);
  assert.equal(lowDisplayScene.check.valid, true);
  assert.deepEqual(envelope(lowDisplayScene.items), [760, 1500, 430]);

  // 4) L-corner rack: increasing depthMm to 600 at widthMm=800 / returnSpanMm=800 never mutates widthMm or returnSpanMm
  const compactL = normalizeLightCustomConfig({
    ...getLightCustomPreset('l-display-rack').defaults,
    widthMm: 800,
    returnSpanMm: 800,
    heightMm: 1600,
    depthMm: 600,
  });
  assert.deepEqual([compactL.widthMm, compactL.heightMm, compactL.returnSpanMm, compactL.depthMm], [800, 1600, 800, 600]);
  const compactLScene = materializeLightCustomScene(compactL);
  assert.equal(compactLScene.check.valid, true);
  assert.deepEqual(envelope(compactLScene.items), [800, 1600, 800]);

  // 5) Old shallow configs clamp to the new 300 mm minimum, including doors and the back panel.
  const shallowDrawerDoorRack = materializeLightCustomScene({
    ...open,
    widthMm: 1200,
    heightMm: 1400,
    depthMm: 260,
    bottomDrawerLevels: 1,
    withDoors: true,
    sidePanels: allSides,
  });
  assert.equal(shallowDrawerDoorRack.check.valid, true);
  assert.deepEqual(shallowDrawerDoorRack.warnings, []);
  assert.deepEqual(envelope(shallowDrawerDoorRack.items), [1200, 1400, 300]);
}

// Test the assembled dimensions and actual stock sizes at every corner of the allowed range.
for (const id of ['open-rack', 'rolling-cart', 'wardrobe-closet', 'printer-rack'] as const) {
  const preset = getLightCustomPreset(id);
  assert.deepEqual(preset.limits, {
    widthMin: 300, widthMax: 3000, heightMin: 300, heightMax: 3000, depthMin: 300, depthMax: 3000,
  });
  for (const widthMm of [300, 3000]) for (const heightMm of [300, 3000]) for (const depthMm of [300, 3000]) {
    const label = [id, widthMm, heightMm, depthMm].join('/');
    const { items, normalized, check, warnings, payload } = materializeLightCustomScene({
      ...preset.defaults, widthMm, heightMm, depthMm,
    });
    assert.ok(check.valid, label + check.issues.join(', '));
    assert.deepEqual(warnings, [], label);
    assert.deepEqual(envelope(items), [widthMm, heightMm, depthMm], label);
    assert.deepEqual(normalizeLightCustomConfig(normalized), normalized, label);
    for (const item of items) {
      if (item.kind === 'profile') assert.ok(item.length! > 0 && item.length! <= 3000, label + item.id);
      if (item.kind !== 'marine_board' || item.catalogPreviewOnly) continue;
      const [short, long] = [item.width!, item.height!].sort((a, b) => a - b);
      assert.ok(short > 0 && short <= 1220 && long <= 2440, label + item.id);
    }
    if (id === 'rolling-cart') checkBase(label, items, 'caster');
    if (id === 'wardrobe-closet') assert.ok(items.some(i => i.kind === 'cabinet_door'), label);
    if (id === 'printer-rack') {
      assert.ok(items.some(i => i.shelfSupportType === 'drawer_slide_pair'), label);
      assert.equal(normalized.printerDrawerOnly, heightMm === 300);
      assert.equal(payload.summary.printerDrawerOnly, Number(heightMm === 300));
      if (heightMm === 300) assert.equal(payload.summary.printerDeckHeightMm, 300);
    }
  }
}

for (const frameOption of ['3030', '2047_2020'] as const) {
  const scene = materializeLightCustomScene({
    ...getLightCustomPreset('printer-rack').defaults, frameOption, heightMm: 800,
    printerDrawerOnly: true, upperLevels: 3, layers: 2, withDoors: true,
  });
  assert.ok(scene.check.valid, scene.check.issues.join(', '));
  assert.deepEqual(scene.warnings, []);
  assert.equal(scene.normalized.upperLevels, 0);
  assert.equal(scene.normalized.withDoors, false);
  assert.equal(scene.payload.summary.printerDeckHeightMm, 800);
  assert.equal(scene.items.filter(i => i.shelfSupportType === 'drawer_slide_pair').length, 2);
  assert.equal(scene.items.some(i => i.kind === 'cabinet_door'), false);
}

for (const frameOption of ['3030', '2040_2020', '2047_2020'] as const) {
  for (const cornerSide of ['left', 'right'] as const) {
    const scene = materializeLightCustomScene({
      ...getLightCustomPreset('l-display-rack').defaults, frameOption, cornerSide, heightMm: 300, layers: 0,
    });
    assert.ok(scene.check.valid, scene.check.issues.join(', '));
    assert.deepEqual(scene.warnings, []);
    assert.equal(scene.payload.summary.layout, 'corner');
    assert.equal(scene.payload.summary.storageLayers, 0);
    assert.deepEqual(envelope(scene.items), [1600, 300, 1400]);
    const shelfYs = new Set(scene.items.filter(i => i.kind === 'marine_board').map(i => i.position[1]));
    assert.equal(shelfYs.size, 2, 'L frame needs only its top and bottom boards');
  }
  for (const heightMm of [610, 500, 400, 300]) for (const layers of [0, 1]) {
    const scene = materializeLightCustomScene({
      ...getLightCustomPreset('tv-stand').defaults, frameOption, widthMm: 1200, depthMm: 300, heightMm,
      tvPlacement: 'on_top', tvSize: '55', layers,
    });
    assert.ok(scene.check.valid, scene.check.issues.join(', '));
    assert.deepEqual(scene.warnings, []);
    assert.deepEqual(envelope(scene.items), [1200, heightMm, 300]);
    assert.equal(scene.payload.summary.tvShelfTopMm, heightMm);
    const screen = scene.items.find(item => item.catalogPreviewOnly && item.name.includes('TV visual reference'));
    assert.ok(screen && screen.position[0] === 0);
    const feet = scene.items.filter(i => i.catalogPreviewOnly && i.name.includes('TV foot'));
    assert.equal(feet.length, 2);
    assert.ok(feet.every(foot => foot.position[1] - foot.height! / 2 === heightMm));
    const topBoards = scene.items.filter(i => i.kind === 'marine_board' && i.rotation[0] === 90
      && i.position[1] + i.thickness! / 2 === heightMm);
    assert.equal(topBoards.length, 2, 'each top board must stop before the shared divider');
    assert.equal(scene.items.filter(i => i.shelfSupportType === 'drawer_slide_pair').length, 2);
    assert.equal(scene.payload.summary.storageLayers, scene.normalized.layers);
    if (layers === 0 || heightMm === 300) assert.equal(scene.normalized.layers, 0);
    if (layers === 1 && heightMm >= 500) assert.equal(scene.normalized.layers, 1);
  }
}

for (const openingSide of ['short', 'long'] as const) {
  for (const [columns, layers] of [[1, 1], [3, 5], [4, 6], [99, 99]]) {
    const { normalized, payload, items, warnings, check } = materializeLightCustomScene({
      ...trofast, openingSide, columns, layers, widthMm: 1234, heightMm: 567, depthMm: 890,
    });
    const count = Math.min(columns, openingSide === 'short' ? 9 : 7);
    const rows = Math.min(layers, 11);
    const frame = lightCustomFrameDimensions(normalized);
    const w = count * (openingSide === 'short' ? 320 : 440) + 20;
    const h = rows * 130 + 105;
    const d = openingSide === 'short' ? 460 : 340;
    assert.deepEqual([frame.widthMm, frame.heightMm, frame.depthMm], [w, h, d]);
    assert.ok(check.valid, check.issues.join(', '));
    assert.deepEqual(warnings, []);
    assert.deepEqual(envelope(items), [w, h + 12, d]);
    assert.equal(payload.summary.openingWidthMm, openingSide === 'short' ? 300 : 420);
    assert.equal(payload.summary.openingDepthMm, d - 40);
    assert.equal(items.filter(i => i.shelfSupportType === 'linear').length, count * rows * 2);
  }
}

// Final panel installation must leave the rear ties connected and clear of the back panel.
for (const id of ['open-rack', 'rolling-cart', 'printer-rack', 'wardrobe-closet', 'tv-stand'] as const) {
  for (const sidePanelType of ['marine', 'aluminum'] as const) {
    const { items, check, warnings } = materializeLightCustomScene({
      ...getLightCustomPreset(id).defaults, frameOption: '3030', heightMm: 300, layers: 0,
      sidePanels: { back: true }, backPanelOverlay: 'inset', sidePanelType,
    });
    assert.ok(check.valid, check.issues.join(', '));
    assert.deepEqual(warnings, []);
    assert.ok(sideBoardsOf(items).length > 0);
    const finalCheck = validateDisplayRackConnectionSystem(items);
    assert.ok(finalCheck.valid, id + finalCheck.issues.join(', '));
  }
}

const printerWithoutChamber = normalizeLightCustomConfig({
  ...getLightCustomPreset('printer-rack').defaults,
  heightMm: 300, widthMm: 2000, depthMm: 1290, withDoors: true,
});
assert.equal(printerWithoutChamber.columns, 2);
assert.deepEqual(normalizeLightCustomConfig(printerWithoutChamber), printerWithoutChamber);

// Pegboard mount invariants: non-door metal pegboards never resolve to 'none' ('不另开安装孔'), including short 150mm boards.
for (const height of [101, 150, 206, 207, 800]) {
  const spec = cartPegboardSpec({
    id: 'peg-test',
    product: { id: 'p1', name: { cn: '洞洞板', en: 'Pegboard', jp: 'ペグボード' }, type: ProductType.PEGBOARD, basePrice: 0, description: { cn: '', en: '', jp: '' }, imageUrl: '' },
    quantity: 1,
    totalPrice: 100,
    config: { width: 600, height, thickness: 5, boardMaterial: 'aluminum', pegMount: { type: 'none' } },
  });
  assert.equal(spec.mount.type, 'through');
  assert.equal(spec.mount.offset, defaultThroughOffset(height));
  assert.ok(!pegMountLabel(spec.mount, 'cn').includes('不另开安装孔'));
  assert.equal(buildPegboardPlan(spec).through.length, 4);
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

// Mirror frame pricing parity & independent frame vs. L-bracket accessory color combinations
{
  const mirrorCombos: Array<{ profileId: '2020' | '3030'; profileColorId: string; accessoryColorId: string }> = [
    { profileId: '2020', profileColorId: 'natural', accessoryColorId: 'follow_profile' },
    { profileId: '2020', profileColorId: 'natural', accessoryColorId: 'red' },
    { profileId: '2020', profileColorId: 'green', accessoryColorId: 'natural' },
    { profileId: '2020', profileColorId: 'natural', accessoryColorId: 'orange' },
    { profileId: '3030', profileColorId: 'apple_gold', accessoryColorId: 'pink' },
  ];
  for (const combo of mirrorCombos) {
    const cfg = normalizeLightCustomConfig({
      ...getLightCustomPreset('mirror').defaults,
      widthMm: 600,
      heightMm: 1650,
      mirrorProfileId: combo.profileId,
      profileColorId: combo.profileColorId,
      accessoryColorId: combo.accessoryColorId,
    });
    const expectedAccColor = combo.accessoryColorId === 'follow_profile' ? combo.profileColorId : combo.accessoryColorId;
    const bomResult = calculateMirrorFrame({
      widthMm: cfg.widthMm,
      heightMm: cfg.heightMm,
      thicknessMm: cfg.mirrorThicknessMm!,
      profileId: combo.profileId,
      colored: combo.profileColorId !== 'natural',
      colorId: combo.profileColorId,
      accessoryColorId: expectedAccColor,
    });
    const estimateTotal = estimateLightCustomPriceCny(cfg, 'standard');
    assert.equal(estimateTotal, bomResult.totalPriceCny);

    const scene = materializeLightCustomScene(cfg);
    const previewGlass = scene.items.find((i) => i.id === 'mirror-glass');
    assert.ok(previewGlass?.catalogPreviewOnly);
    assert.equal(calculatePrice(previewGlass!), 0, 'preview mirror glass must never be charged');

    const sceneTotal = Number(scene.items.reduce((sum, item) => sum + calculatePrice(item), 0).toFixed(1));
    assert.equal(sceneTotal, bomResult.totalPriceCny, `mirror ${JSON.stringify(combo)}: scene ${sceneTotal} != BOM ${bomResult.totalPriceCny}`);

    const prod = buildProductionData(scene.items, 'cn');
    assert.ok(!prod.parts.some((p) => p.id === 'mirror-glass'), 'preview glass must be excluded from production parts');

    const brackets = scene.items.filter((i) => i.kind === 'l_connector');
    const caps = scene.items.filter((i) => i.kind === 'end_cap');
    assert.equal(brackets.length, 4);
    assert.equal(caps.length, 4);
    assert.ok(brackets.every((b) => b.colorId === expectedAccColor && b.installationKit === false));
    assert.ok(caps.every((c) => c.colorId === expectedAccColor));

    const plateScrews = scene.items.filter((i) => i.id.startsWith('mirror-plate-screw-'));
    const nuts = scene.items.filter((i) => i.id.startsWith('mirror-nut-'));
    const expectedBracketFastenerColor = combo.accessoryColorId === 'orange' ? 'natural' : expectedAccColor;
    assert.ok(plateScrews.every((s) => s.colorId === expectedBracketFastenerColor));
    assert.ok(nuts.every((n) => n.colorId === expectedBracketFastenerColor));
  }
}

// 5mm vs 2mm/1mm metal pegboard blank inset rule (5mm = 2mm/side -> 4mm diff; 2mm & 1mm = 1.5mm/side -> 3mm diff)
{
  assert.equal(frameDimensions('aluminum', 5).inset, 2);
  assert.equal(frameDimensions('aluminum', 2).inset, 1.5);
  assert.equal(frameDimensions('iron', 1).inset, 1.5);
  const p5 = buildPegboardPlan({ ...defaultPegSpec('aluminum'), width: 500, height: 400, thickness: 5 });
  assert.deepEqual([p5.cutWidth, p5.cutHeight], [496, 396]);
  const p2 = buildPegboardPlan({ ...defaultPegSpec('aluminum'), width: 500, height: 400, thickness: 2 });
  assert.deepEqual([p2.cutWidth, p2.cutHeight], [497, 397]);
}

// Homepage trial calculator province shipping estimate checks (both rack and single profile)
{
  assert.ok(DESIGNER_SHIPPING_PROVINCES.includes('上海') && DESIGNER_SHIPPING_PROVINCES.includes('新疆'));
  const openPayload = buildLightCustomTemplatePayload(open);
  const rackPrice = estimateLightCustomPriceCny(open, 'standard');
  const shanghaiRackShip = estimateDesignerShipping(openPayload.items as any, rackPrice, '上海', null);
  const xinjiangRackShip = estimateDesignerShipping(openPayload.items as any, rackPrice, '新疆', null);
  assert.ok(shanghaiRackShip && shanghaiRackShip.fee > 0);
  assert.ok(xinjiangRackShip && xinjiangRackShip.fee > shanghaiRackShip.fee);

  const cutShip = estimateDesignerShipping(
    [{ kind: 'profile', variantId: '2020', length: 800, quantity: 2 }],
    40,
    '广东',
    null,
  );
  assert.ok(cutShip && cutShip.fee > 0);
}

// Production PDF shelf remark consolidation checks
{
  const wardrobeShelves = [
    '3030衣柜第1层第1列18mm海洋板；18mm板全部内嵌四边框，四周各留1mm，板顶与框顶齐平',
    '3030衣柜第1层第2列18mm海洋板；18mm板全部内嵌四边框，四周各留1mm，板顶与框顶齐平',
    '3030衣柜第3层第3列18mm海洋板；18mm板全部内嵌四边框，四周各留1mm，板顶与框顶齐平',
  ];
  assert.deepEqual(consolidateFactoryPanelRemarks(wardrobeShelves), [
    '3030衣柜18mm海洋板；18mm板全部内嵌四边框，四周各留1mm，板顶与框顶齐平',
  ]);

  const uv2040Shelves = [
    '衣柜底部第1/3列12mm UV内嵌层板；相对四边2020框内净空长宽各减2mm，四周各留1mm缝隙',
    '衣柜中间第1层第2/3列12mm UV内嵌层板；相对四边2020框内净空长宽各减2mm，四周各留1mm缝隙',
    '衣柜顶部第3/3列12mm UV内嵌层板；相对四边2020框内净空长宽各减2mm，四周各留1mm缝隙',
  ];
  assert.deepEqual(consolidateFactoryPanelRemarks(uv2040Shelves), [
    '衣柜12mm UV内嵌层板；相对四边2020框内净空长宽各减2mm，四周各留1mm缝隙',
  ]);

  const splitFullShelves = [
    '12mm全盖层板，覆盖型材框架，8个3号角码，等分板 1/2',
    '12mm全盖层板，覆盖型材框架，8个3号角码，等分板 2/2',
  ];
  assert.deepEqual(consolidateFactoryPanelRemarks(splitFullShelves), [
    '12mm全盖层板，覆盖型材框架，8个3号角码',
  ]);

  const customNotes = ['客户备注：主卧左柜', '客户备注：书房右柜'];
  assert.deepEqual(consolidateFactoryPanelRemarks(customNotes), customNotes);
}

// Cart partial selection & partial checkout partition checks
{
  const initial = reconcileCartSelection(['a', 'b', 'c'], new Set(), new Set());
  assert.deepEqual([...initial.selectedIds], ['a', 'b', 'c'], 'all items default to selected');

  const afterUncheckB = toggleCartIdsSelection(initial.selectedIds, ['b']);
  assert.deepEqual([...afterUncheckB], ['a', 'c']);

  const afterAddD = reconcileCartSelection(['a', 'b', 'c', 'd'], afterUncheckB, initial.seenIds);
  assert.deepEqual([...afterAddD.selectedIds], ['a', 'c', 'd']);

  const mockItems = ['a', 'b', 'c', 'd'].map((id, idx) => ({
    id,
    product: { id: 'p2', name: { cn: id, en: id, jp: id }, type: ProductType.PROFILE, basePrice: 0, description: { cn: '', en: '', jp: '' }, imageUrl: '' },
    quantity: 1,
    totalPrice: (idx + 1) * 10,
    config: {},
  }));
  const { selectedCart, remainingCart } = partitionCartBySelection(mockItems, afterAddD.selectedIds);
  assert.deepEqual(selectedCart.map((i) => i.id), ['a', 'c', 'd']);
  assert.deepEqual(remainingCart.map((i) => i.id), ['b']);
  assert.equal(selectedCart.reduce((s, i) => s + i.totalPrice, 0), 10 + 30 + 40);
}

console.log('PASS: 9 light presets, 300–3000 mm envelopes, zero shelves, drawer-only racks, fixed TROFAST openings, inset backs, mirror BOM parity + independent colors, 5mm pegboard 4mm blank inset, province shipping, PDF remark consolidation, cart partial selection.');
