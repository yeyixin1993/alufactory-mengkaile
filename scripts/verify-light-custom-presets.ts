import assert from 'node:assert/strict';
import { Box3, Euler, MathUtils, Matrix4, Mesh, MeshStandardMaterial, Ray, Vector3 } from 'three';
import { pickLightColumn } from '../utils/lightColumnPicking';
import { profileSize } from '../utils/stepGeometry';
import { buildPegboardPlan, defaultPegSpec, defaultThroughOffset, frameDimensions } from '../utils/pegboardPlan';
import { cartPegboardSpec, pegMountLabel } from '../utils/cartBoards';
import { consolidateFactoryPanelRemarks } from '../utils/cartAccessories';
import { partitionCartBySelection, reconcileCartSelection, toggleCartIdsSelection } from '../utils/cartSelection';
import { DESIGNER_SHIPPING_PROVINCES, estimateDesignerShipping } from '../utils/designerLandedEstimate';
import { calculateMirrorFrame } from '../utils/mirrorFrame';
import {
  getPrinterChamberOpeningMm,
  getPrinterModelGroup,
  getPrinterModelSpec,
  getPrinterRackAdjustableMaxUpperLevels,
  getPrinterRackNaturalHeightMm,
  PRINTER_BRANDS,
  PRINTER_MODEL_GROUPS,
  PRINTER_MODELS,
  PRINTER_TOP_AMS_HEIGHT_MM,
  PRINTER_UPPER_SHELF_PITCH_MM,
} from '../data/printerModels';
import { ProductType } from '../types';
import { syncAutoShelves } from '../utils/designerShelves';
import './verify-light-custom-studio';
import './verify-light-door-preview';
import { lightColumnsFromFrame, readLightColumns } from '../utils/lightCustomColumns';
import {
  buildLightCustomTemplatePayload,
  lightCustomConfigFromSummary,
  estimateLightCustomPriceCny,
  fitPrinterRackToModel,
  getLightCustomPreset,
  LIGHT_CUSTOM_PRESETS,
  lightCustomFrameDimensions,
  normalizeLightCustomConfig,
  normalizeLightCustomPresetId,
  PROFILE_COLOR_HEX,
  resolveLightCustomSurface,
  insetDoorClashesWithNo1Bracket,
  clampDoorOverlayForFrame,
  CABINET_DOOR_SINGLE_MAX_WIDTH_MM,
  CABINET_DOOR_DOUBLE_MIN_WIDTH_MM,
  type LightCustomConfig,
} from '../utils/lightCustomPresets';
import {
  buildProductionData, calculatePrice, completeParametricFurnitureTemplate, createAccessoryObject, designerProductSurfaceKind,
  inspectDesignerSurfaceSelections, materializeLightCustomScene, normalizeDesignItems, synchronizeDesignerSceneItems, validateDisplayRackConnectionSystem,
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

const noPanels = { left: false, right: false, back: false };
for (const preset of LIGHT_CUSTOM_PRESETS) {
  const result = materializeLightCustomScene(preset.defaults);
  assert.deepEqual(preset.defaults.sidePanels, noPanels, preset.id + ' starts without enclosure panels');
  assert.deepEqual(result.normalized.sidePanels, noPanels);
  assert.equal(sideBoardsOf(result.items).length, 0, preset.id + ' has no optional side or back boards');
  if (preset.id === 'mirror') {
    const mirrorPrice = estimateLightCustomPriceCny(preset.defaults, 'standard');
    assert.ok(Number.isFinite(mirrorPrice) && mirrorPrice > 0, `mirror invalid price: ${mirrorPrice}`);
    assert.ok(estimateLightCustomPriceCny(preset.defaults, 'vip_plus') <= mirrorPrice);
    const sceneTotal = Number(result.items.reduce((sum, item) => sum + calculatePrice(item), 0).toFixed(1));
    assert.equal(sceneTotal, mirrorPrice, `mirror scene total ${sceneTotal} must equal BOM estimate ${mirrorPrice}`);
    continue;
  }
  const { summary, source } = result.payload;
  assert.deepEqual([summary.sidePanelLeft, summary.sidePanelRight, summary.sidePanelBack], [0, 0, 0]);
  assert.deepEqual(lightCustomConfigFromSummary(summary, source).sidePanels, noPanels);
  const sidePanels = { left: true, right: true, back: preset.id !== 'display-rack-3' };
  const thickness = preset.id === 'display-rack-3' || preset.defaults.frameOption === '3030' ? 18 : 12;
  checkPanels({ ...preset.defaults, sidePanels }, thickness);
  const saved = buildLightCustomTemplatePayload({ ...preset.defaults, sidePanels });
  assert.deepEqual(lightCustomConfigFromSummary(saved.summary, saved.source).sidePanels, sidePanels,
    preset.id + ' keeps manually selected panels when reopened');
  assert.deepEqual(normalizeLightCustomConfig(preset.defaults).sidePanels, noPanels, preset.id + ' resets all panels');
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

// Column edits track the physical opening across all shelf heights. Compare
// manufactured cuts and hardware as well as the values shown in the editor.
{
  const size = { widthMm: 1260, heightMm: 2100, depthMm: 560, columns: 2, layers: 1 };
  const rack: LightCustomConfig = { ...open, ...size, bottomDrawerLevels: 0, baseOption: 'none' };
  assert.equal(readLightColumns('{broken', 2), undefined);
  assert.deepEqual(readLightColumns({ 0: { door: false }, 2: { drawers: 3 } }, 2),
    { 0: { door: false } }, 'resizing discards out-of-bounds columns');
  const checked = (cfg: LightCustomConfig) => {
    const result = materializeLightCustomScene(cfg);
    assert.ok(result.check.valid, result.check.issues.join(', '));
    assert.deepEqual(result.warnings, [], cfg.frameOption);
    assert.deepEqual(envelope(result.items), [cfg.widthMm, cfg.heightMm, cfg.depthMm]);
    assert.equal(new Set(result.items.map(i => i.id)).size, result.items.length, 'duplicate scene part');
    return result;
  };
  const doorsOf = (items: DIYSceneItem[]) => items.filter(i => i.kind === 'cabinet_door');
  const slidesOf = (items: DIYSceneItem[]) => items.filter(i => i.shelfSupportType === 'drawer_slide_pair');
  const price = (items: DIYSceneItem[]) => Number(items.reduce((sum, i) => sum + calculatePrice(i), 0).toFixed(2));
  const removed = checked({ ...getLightCustomPreset('wardrobe-closet').defaults, ...size, columnOptions: { 0: { door: false } } });
  assert.equal(doorsOf(removed.items).length, 2, 'only the right pair remains');
  assert.ok(doorsOf(removed.items).every(i => i.position[0] > 0 && i.height! > 2000));
  const noDoors = checked({ ...rack, columns: 1, layers: 0, withDoors: true, columnOptions: { 0: { door: false } } });
  assert.equal(doorsOf(noDoors.items).length, 0, 'removing the last door restores the full frame depth');
  const rightOnly = checked({ ...rack, widthMm: 820, doorLeafMode: 'single', columnOptions: { 1: { door: true } } });
  const reloaded = checked(lightCustomConfigFromSummary(rightOnly.payload.summary, rightOnly.payload.source));
  assert.deepEqual(doorsOf(reloaded.items).map(i => i.openingSide), ['right'], 'keep automatic outer hinge on reload');

  const bare = checked(rack);
  const drawers = checked({ ...rack, columnOptions: { 0: { drawers: 2 } } });
  assert.equal(slidesOf(drawers.items).length, 2);
  assert.ok(slidesOf(drawers.items).every(i => i.position[0] < 0 && i.position[1] < 1050 && calculatePrice(i) > 0));
  const boardCount = (items: DIYSceneItem[]) => items.filter(i => i.kind === 'marine_board').length;
  assert.equal(boardCount(drawers.items) - boardCount(bare.items), 10, 'two complete five-panel drawer boxes');
  assert.ok(price(drawers.items) > price(bare.items));
  const bottom = checked({ ...rack, bottomDrawerLevels: 1, columnOptions: { 0: { drawers: 0 } } });
  assert.equal(slidesOf(bottom.items).length, 1, 'other column retains the default drawer');
  assert.ok(slidesOf(bottom.items)[0].position[0] > 0);
  const noShelves = checked({ ...rack, columnOptions: { 0: { layers: 0 } } });
  assert.equal(boardCount(noShelves.items), 5, 'top and bottom in both columns plus one shelf on the right');

  for (const frameOption of ['3030', '2047_2020', '2040_2020', '2020'] as const) {
    const factory = { ...open, frameOption, heightMm: 2003 };
    const unchanged = (items: DIYSceneItem[]) => items.filter(i => i.position[0] < -300 &&
      (i.shelfSupportType === 'drawer_slide_pair' || (i.kind === 'marine_board' && i.name.includes('抽屉'))))
      .map(i => [i.kind, i.width, i.height, i.length, ...i.position]).sort();
    const originalDrawers = unchanged(checked(factory).items);
    assert.equal(originalDrawers.length, 6);
    assert.deepEqual(unchanged(checked({ ...factory, columnOptions: { 2: { layers: 2 } } }).items), originalDrawers,
      'changing shelves on the right must preserve factory drawers on the left');
    for (const backPanelOverlay of ['inset', 'full'] as const) {
      const mixed = checkPanels({ ...open, frameOption, backPanelOverlay, shelfOverlayMode: 'full',
        sidePanels: { left: true, back: true, right: true },
        columnOptions: { 0: { layers: 2, rod: true }, 1: { door: true, drawers: 2 }, 2: { layers: 4 } },
      }, frameOption === '3030' ? 18 : 12);
      assert.equal(slidesOf(mixed.items).length, 4);
      assert.equal(doorsOf(mixed.items).length, 2);
      if (backPanelOverlay === 'inset') {
        assert.equal(mixed.panels.filter(p => p.attachmentKey.includes(':side-back:')).length, 3 + 4 + 5);
      }
    }
    const columnOptions = { 0: { door: true, drawers: 2 }, 1: { layers: 3, rod: true } };
    const { items, normalized, payload } = checked({ ...rack, frameOption, columnOptions, sidePanels: { left: true, right: true } });
    const columns = lightColumnsFromFrame(normalized, items);
    assert.deepEqual(columns.map(c => [c.key, c.layers, c.door, c.drawers, c.rod]),
      [['0', 1, true, 2, false], ['1', 3, false, 0, true]], frameOption);
    const pick = (x: number, y: number) => pickLightColumn(new Ray(new Vector3(x, y, 20), new Vector3(0, 0, -1)),
      { columns, overlay: true, onSelect() {} }, 100)?.key;
    assert.deepEqual([pick(-3, 1), pick(-3, 19), pick(3, 1), pick(3, 19), pick(0, 9)],
      ['0', '0', '1', '1', undefined], 'all openings select the column, while the post remains selectable');
    const leaves = doorsOf(items), slides = slidesOf(items);
    assert.equal(leaves.length, 2, 'one pair on the left, without extra doors at intermediate shelves');
    assert.equal(slides.length, 2);
    assert.ok(slides.every(i => i.position[0] < 0 && i.position[1] < 1050));
    const slideTop = Math.max(...slides.map(i => i.position[1] + i.height! / 2));
    assert.ok(leaves.every(i => i.position[0] < 0 && i.lockedPosition && i.position[1] - i.height! / 2 > slideTop));
    assert.equal(sideBoardsOf(items).filter(i => i.attachmentKey?.includes(':side-back:')).length, 0, 'doors do not add a back');
    const rods = items.filter(i => i.kind === 'profile' && i.rotation[2] === 0 && i.rotation[1] === 0
      && Math.abs(i.position[2]) < 100);
    assert.equal(rods.length, 1);
    assert.ok(rods[0].position[0] > 0 && rods[0].position[1] > 1575, 'hanging rail belongs above the highest right shelf');
    const supports = items.filter(i => i.shelfSupportType?.startsWith('board_'));
    const shelves = items.filter(i => i.kind === 'marine_board' && !i.attachmentKey?.includes(':side-') &&
      supports.some(s => s.attachedProfileIds?.includes(i.id)));
    assert.deepEqual([-1, 1].map(sign => shelves.filter(i => Math.sign(i.position[0]) === sign).length), [3, 5]);
    assert.ok(shelves.every(board => supports.filter(s => s.attachedProfileIds?.includes(board.id)).length === 8));
    const shared = items.filter(i => i.kind === 'profile' && i.rotation[1] === 90 && !i.rotation[2] &&
      Math.abs(i.position[0]) < 0.1 && Math.abs(i.position[1] - 1050) < 0.1);
    assert.equal(shared.length, 1, 'adjacent shelves at the same height share one carrier');
    const parts = buildProductionData(items, 'cn').parts;
    for (const item of [...leaves, ...shelves, ...rods, ...slides, ...shared]) {
      assert.ok(!item.catalogPreviewOnly && calculatePrice(item) > 0, item.id);
      assert.ok(parts.some(p => p.id === item.id && p.type === item.kind && p.quantity === 1), item.id);
    }
    assert.deepEqual(JSON.parse(String(payload.finishedFurniture?.parameters?.lightColumns)), normalized.columnOptions);
    const saved = lightCustomConfigFromSummary(payload.summary, payload.source);
    assert.deepEqual(saved.columnOptions, normalized.columnOptions);
    const reopened = checked(saved);
    const restored = synchronizeDesignerSceneItems(normalizeDesignItems(JSON.parse(JSON.stringify(items))));
    const cuts = (rows: DIYSceneItem[]) => rows.filter(i => ['profile', 'cabinet_door', 'marine_board'].includes(i.kind))
      .map(i => [i.kind, i.width, i.height, i.length, ...i.position]).sort();
    for (const copy of [reopened.items, restored]) {
      assert.deepEqual(cuts(copy), cuts(items), frameOption + ' cuts changed on reload');
      assert.deepEqual(envelope(copy), envelope(items));
      assert.equal(price(copy), price(items));
    }
  }
}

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
        const { summary, source } = tvScene.payload;
        assert.equal(lightCustomConfigFromSummary(summary, source).tvPlacement, summary.tvPlacement);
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
  assert.equal(scene.payload.summary.printerChamberClearHeightMm, 0);
  assert.equal(scene.payload.summary.printerPlacement, 'on_top');
  assert.equal(scene.items.find(i => i.printerPreview?.part === 'body')?.position[1], 800 + 458 / 2);
  assert.equal(lightCustomConfigFromSummary(scene.payload.summary, scene.payload.source).printerDrawerOnly, true);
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
    assert.equal(lightCustomConfigFromSummary(scene.payload.summary, scene.payload.source).layers, 0);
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
    { profileId: '2020', profileColorId: 'natural', accessoryColorId: 'red' },      // silver frame + red L-brackets
    { profileId: '2020', profileColorId: 'green', accessoryColorId: 'natural' },    // green frame + silver L-brackets
    { profileId: '2020', profileColorId: 'natural', accessoryColorId: 'orange' },   // anodized-only orange L-brackets -> screws stay silver
    { profileId: '3030', profileColorId: 'apple_gold', accessoryColorId: 'pink' },  // gold 3030 frame + pink L-brackets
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
    assert.equal(plateScrews.length, 16);
    assert.equal(nuts.length, 16);
    assert.ok(plateScrews.every((s) => s.colorId === expectedBracketFastenerColor));
    assert.ok(nuts.every((n) => n.colorId === 'natural' && !n.surfaceProcess), 'hidden T-nuts always ship unpainted');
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

  // Uncheck 'b'
  const afterUncheckB = toggleCartIdsSelection(initial.selectedIds, ['b']);
  assert.deepEqual([...afterUncheckB], ['a', 'c']);

  // Edit quantity on 'b' and add new item 'd': 'b' stays unchecked, 'd' auto-selects!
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

// 3D Printer Rack: multi-brand printer catalog, +20mm per-side chamber clearance, locked first upper shelf height,
// centered hollowed printer bay on wide racks, visual-only 3D printer preview, and summary round-trip
{
  assert.equal(PRINTER_BRANDS.length, 6);
  assert.equal(PRINTER_BRANDS[0].id, 'bambu');
  assert.ok(PRINTER_MODELS.length >= 38);

  // Verify Bambu Lab P1S (+20mm per side => 429 × 429 × 478 mm; +AMS => 429 × 429 × 703 mm) & H2D (532 × 554 × 646 mm)
  const p1sOpen = getPrinterChamberOpeningMm('bambu_p1s', false);
  assert.deepEqual([p1sOpen.openWidthMm, p1sOpen.openDepthMm, p1sOpen.openHeightMm], [429, 429, 478]);
  const p1sAmsOpen = getPrinterChamberOpeningMm('bambu_p1s', true);
  assert.deepEqual([p1sAmsOpen.openWidthMm, p1sAmsOpen.openDepthMm, p1sAmsOpen.openHeightMm], [429, 429, 478 + PRINTER_TOP_AMS_HEIGHT_MM]);
  const h2dOpen = getPrinterChamberOpeningMm('bambu_h2d', false);
  assert.deepEqual([h2dOpen.openWidthMm, h2dOpen.openDepthMm, h2dOpen.openHeightMm], [532, 554, 646]);

  // Default upperLevels MUST be 0, and at upperLevels = 0 the default rack height snugly embeds the printer right under the top cap!
  const printerDefaults = getLightCustomPreset('printer-rack').defaults;
  const dims = (c: LightCustomConfig) => [c.widthMm, c.depthMm, c.heightMm];
  assert.deepEqual(dims(printerDefaults), [489, 489, 883]);
  assert.deepEqual(PRINTER_MODEL_GROUPS.flatMap(group => group.modelIds).sort(), PRINTER_MODELS.map(m => m.id).sort());
  for (const model of PRINTER_MODELS) {
    const group = getPrinterModelGroup(model.id);
    assert.ok(group.name.includes(model.name));
    assert.deepEqual(group.modelIds, PRINTER_MODELS.filter(m => m.brandId === model.brandId &&
      m.widthMm === model.widthMm && m.depthMm === model.depthMm && m.heightMm === model.heightMm).map(m => m.id));
  }
  assert.deepEqual(getPrinterModelGroup('bambu_h2d').modelIds, ['bambu_h2s', 'bambu_h2d', 'bambu_h2c']);
  assert.notEqual(getPrinterModelGroup('bambu_p1s'), getPrinterModelGroup('bambu_x1c'), '1 mm difference matters');
  const largePrinter = fitPrinterRackToModel(printerDefaults, { printerModelId: 'bambu_h2d' });
  assert.deepEqual(dims(largePrinter), [592, 614, 1051]);
  const smallPrinter = fitPrinterRackToModel(largePrinter, { printerModelId: 'bambu_p1s' });
  assert.deepEqual(dims(smallPrinter), dims(printerDefaults), 'switching back must also shrink the footprint');
  const manual = normalizeLightCustomConfig({ ...smallPrinter, widthMm: 1450, depthMm: 770, heightMm: 1333 });
  assert.deepEqual(dims(normalizeLightCustomConfig(manual)), [1450, 770, 1333]);
  assert.deepEqual(dims(fitPrinterRackToModel(manual, { printerTopAms: true })), [1450, 770, 1108]);
  assert.deepEqual(dims(fitPrinterRackToModel(manual, { printerModelId: 'bambu_a1_mini' })), [447, 415, 790]);
  const enclosed = fitPrinterRackToModel({ ...manual, withDoors: true, sidePanels: allSides }, { printerModelId: 'bambu_p1s' });
  assert.deepEqual(dims(enclosed), [525, 527, 883], 'include two side boards, the back panel and the door');
  assert.equal(lightCustomFrameDimensions(enclosed).depthMm, 489);
  const undersized = normalizeLightCustomConfig({ ...smallPrinter, heightMm: 500 });
  assert.equal(undersized.printerPlacement, 'wrapped');
  assert.equal(materializeLightCustomScene(undersized).payload.summary.printerPlacement, 'on_top');
  assert.equal(normalizeLightCustomConfig({ ...undersized, heightMm: 883 }).printerDrawerOnly, false);

  for (const frameOption of ['3030', '2047_2020'] as const) {
    for (const upperLevels of [0, 1, 4]) {
      const top = fitPrinterRackToModel(largePrinter, { printerPlacement: 'on_top', frameOption, upperLevels, withDoors: true });
      const baseHeight = frameOption === '3030' ? 375 : 370;
      assert.equal(top.heightMm, baseHeight + upperLevels * 320);
      assert.equal(top.upperLevels, upperLevels);
      assert.equal(top.withDoors, false);
      const stacked = fitPrinterRackToModel(top, { printerTopAms: true });
      assert.deepEqual(dims(stacked), dims(top), 'top AMS does not change cabinet dimensions');
      const scene = materializeLightCustomScene(stacked);
      assert.ok(scene.check.valid, scene.check.issues.join(', '));
      assert.deepEqual(scene.warnings, []);
      assert.deepEqual(envelope(scene.items), [top.widthMm, top.heightMm, top.depthMm]);
      assert.equal(scene.payload.summary.printerDeckHeightMm, top.heightMm);
      assert.equal(scene.payload.summary.printerChamberClearHeightMm, 0);
      assert.equal(scene.items.filter(i => i.kind === 'marine_board' && i.name.includes('耗材层板')).length, upperLevels);
      assert.equal(scene.items.find(i => i.printerPreview?.part === 'body')?.position[1], top.heightMm + 626 / 2);
      assert.equal(scene.items.find(i => i.printerPreview?.part === 'ams')?.position[1], top.heightMm + 626 + 225 / 2);
      const parts = buildProductionData(scene.items, 'cn').parts;
      assert.ok(scene.items.filter(i => i.printerPreview).every(i => calculatePrice(i) === 0 && !parts.some(p => p.id === i.id)));
      const reopened = lightCustomConfigFromSummary(scene.payload.summary, scene.payload.source);
      assert.equal(reopened.printerModelId, 'bambu_h2d');
      assert.equal(reopened.printerPlacement, 'on_top');
      assert.deepEqual(dims(reopened), dims(top));
      const wrapped = fitPrinterRackToModel(reopened, { printerPlacement: 'wrapped' });
      assert.equal(wrapped.upperLevels, upperLevels);
      assert.equal(wrapped.heightMm, getPrinterRackNaturalHeightMm('bambu_h2d', true, frameOption, 'foot', 1, upperLevels));
      assert.equal(materializeLightCustomScene(wrapped).payload.summary.printerPlacement, 'wrapped');
    }
  }
  assert.equal(printerDefaults.upperLevels, 0, 'printer-rack upperLevels must default to 0');
  assert.equal(
    printerDefaults.heightMm,
    getPrinterRackNaturalHeightMm('bambu_p1s', false, '3030', 'foot', 1, 0),
    'default 0-shelf printer rack height must snugly wrap bottom drawer + P1S chamber (883mm)',
  );
  assert.equal(printerDefaults.heightMm, 883);
  assert.equal(
    getPrinterRackNaturalHeightMm('bambu_p1s', false, '3030', 'foot', 1, 1),
    883 + PRINTER_UPPER_SHELF_PITCH_MM,
    'adding 1 upper filament shelf must raise natural height by 320mm (883 -> 1203mm)',
  );
  assert.equal(getPrinterRackAdjustableMaxUpperLevels(3000, 'bambu_p1s', false, '3030', 'foot', 1), 4);
  const normDefaultPrinter = normalizeLightCustomConfig(printerDefaults);
  assert.equal(normDefaultPrinter.upperLevels, 0, 'normalized printer-rack upperLevels must stay 0');
  const zeroUpperScene = materializeLightCustomScene({ ...printerDefaults, upperLevels: 0 });
  assert.equal(zeroUpperScene.check.valid, true);
  assert.equal(zeroUpperScene.payload.summary.upperLevels, 0);
  assert.equal(
    zeroUpperScene.payload.summary.printerChamberClearHeightMm,
    p1sOpen.openHeightMm,
    '0-shelf printer rack top chamber must snugly match P1S openHeightMm (478mm) with no wasted empty shaft',
  );
  assert.ok(
    !zeroUpperScene.items.some((i) => i.kind === 'marine_board' && String(i.name).includes('耗材层板')),
    '0 upperLevels must not generate any intermediate upper filament shelf',
  );
  const restoredZeroUpper = lightCustomConfigFromSummary(
    zeroUpperScene.payload.summary,
    zeroUpperScene.payload.source,
    'printer-rack',
  );
  assert.equal(restoredZeroUpper.upperLevels, 0, 'summary round-trip must preserve upperLevels = 0');
  assert.equal(restoredZeroUpper.heightMm, 883);

  // The widest/deepest frames may split the side bays, but the printer opening stays fixed.
  const deepScene = materializeLightCustomScene({ ...printerDefaults, widthMm: 3000, depthMm: 3000 });
  assert.equal(deepScene.payload.summary.printerBayClearWidthMm, p1sOpen.openWidthMm);
  assert.ok(Math.abs(Number(deepScene.payload.summary.printerBayCenterXMm)) <= 0.5);
  assert.equal(deepScene.items.find(i => i.catalogPreviewOnly && i.name.includes('3D printer'))?.position[2], 0);

  // Verify natural-height progression across 0, 1, 2, 3, 4 upper shelves: every tier grows outer height by +320mm
  // while keeping the printer chamber clear height strictly equal to openHeightMm!
  for (const [modelId, topAms, expectedH] of [
    ['bambu_a1_mini', false, 385],
    ['bambu_p1s', false, 478],
    ['bambu_p1s', true, 703],
    ['bambu_h2d', false, 646],
    ['creality_k2_plus', false, 660],
  ] as const) {
    const h0 = getPrinterRackNaturalHeightMm(modelId, topAms, '3030', 'foot', 1, 0);
    for (const upperLevels of [0, 1, 2, 3, 4]) {
      const naturalHeight = getPrinterRackNaturalHeightMm(modelId, topAms, '3030', 'foot', 1, upperLevels);
      assert.equal(naturalHeight, h0 + upperLevels * PRINTER_UPPER_SHELF_PITCH_MM);
      const cfg = normalizeLightCustomConfig({
        ...printerDefaults,
        widthMm: 1180,
        depthMm: 660,
        heightMm: naturalHeight,
        printerModelId: modelId,
        printerTopAms: topAms,
        upperLevels,
      });
      assert.equal(cfg.upperLevels, upperLevels);
      const scene = materializeLightCustomScene(cfg);
      assert.equal(scene.check.valid, true, `${modelId}/${upperLevels}: ${scene.check.issues.join(',')}`);
      assert.deepEqual(scene.warnings, []);
      assert.deepEqual(envelope(scene.items), [1180, naturalHeight, 660]);
      assert.equal(
        scene.payload.summary.printerChamberClearHeightMm,
        expectedH,
        `${modelId}/${upperLevels} chamber height must snugly equal ${expectedH}mm (even at upperLevels=0!)`,
      );
      // Wide 1180mm rack centers the printer bay in column 1 with exact openWidthMm clear width!
      const expectedOpenW = getPrinterModelSpec(modelId).widthMm + 40;
      assert.equal(cfg.columns, 3);
      assert.equal(scene.payload.summary.printerBayIndex, 1);
      assert.equal(scene.payload.summary.printerBayClearWidthMm, expectedOpenW);

      const bayCenterX = Number(scene.payload.summary.printerBayCenterXMm);
      const deckBoard = scene.items.find(
        (i) => i.kind === 'marine_board' && String(i.name).includes('主承载台面') && Math.abs(i.position[0] - bayCenterX) < 5,
      )!;
      const ceilingBoard = scene.items.find(
        (i) => i.kind === 'marine_board' && String(i.name).includes('打印仓封顶') && Math.abs(i.position[0] - bayCenterX) < 5,
      );
      const topCapBoard = scene.items.find(
        (i) => i.kind === 'marine_board' && String(i.name).includes('顶层封顶台面') && Math.abs(i.position[0] - bayCenterX) < 5,
      )!;
      assert.ok(deckBoard && topCapBoard, `${modelId} missing deck or top cap board`);
      const deckTopY = deckBoard.position[1] + (deckBoard.thickness || 18) / 2;
      if (upperLevels === 0) {
        assert.equal(ceilingBoard, undefined, 'upperLevels=0 must have no intermediate upper shelf');
        const topRailBottomY = topCapBoard.position[1] + (topCapBoard.thickness || 18) / 2 - 30;
        assert.equal(Math.round(topRailBottomY - deckTopY), expectedH, 'at 0 shelves, top cap rail sits right at printer+20mm!');
      } else {
        assert.ok(ceilingBoard, `${modelId} missing ceiling board when upperLevels=${upperLevels}`);
        const ceilingRailBottomY = ceilingBoard.position[1] + (ceilingBoard.thickness || 18) / 2 - 30;
        assert.equal(Math.round(ceilingRailBottomY - deckTopY), expectedH);
      }

      // Visual-only 3D printer preview exists, costs ¥0, and is excluded from production BOM
      const previews = scene.items.filter((i) => i.catalogPreviewOnly);
      assert.equal(previews.length, topAms ? 3 : 2);
      assert.ok(previews.every((p) => calculatePrice(p) === 0));
      const prod = buildProductionData(scene.items, 'cn');
      assert.ok(previews.every((p) => !prod.parts.some((part) => part.id === p.id)));

      // Summary round-trip preserves printerModelId, printerTopAms, exact heightMm, and exact upperLevels (including 0!)
      const restored = lightCustomConfigFromSummary(scene.payload.summary, scene.payload.source, 'printer-rack');
      assert.equal(restored.printerModelId, modelId);
      assert.equal(restored.printerTopAms, topAms);
      assert.equal(restored.upperLevels, upperLevels);
      assert.equal(restored.heightMm, naturalHeight);
    }
  }
}

// 3030 hinge-overlay invariant: a 3030 bay must never resolve to an inset door, because the
// No.1 corner bracket fills the inset recess. The clamp lives in normalizeLightCustomConfig, so
// sweep the real normalizer over every preset × frame × requested overlay × leaf material —
// a future preset or UI path cannot silently reintroduce it.
{
  // Only these kinds can carry a leaf — see supportsDoors in DesignerLightCustomPanel /
  // DIYDesigner. On the others doorOverlay is an inert field, so sweeping it would only
  // produce false alarms.
  const DOOR_KINDS = new Set(['wardrobe', 'calligraphy_cabinet', 'tv_stand', 'printer_rack']);
  const leaks: string[] = [];
  let checked = 0;
  let insetAllowedOff3030 = 0;
  for (const preset of LIGHT_CUSTOM_PRESETS) {
    if (!DOOR_KINDS.has(String(preset.defaults.kind))) continue;
    for (const frameOption of ['3030', '2047_2020'] as const) {
      for (const requested of ['full', 'half', 'inset'] as const) {
        for (const doorMaterial of ['aluminum', 'marine_board'] as const) {
          let config: LightCustomConfig | undefined;
          try {
            config = normalizeLightCustomConfig({
              ...preset.defaults,
              presetId: preset.id,
              frameOption,
              // Force a leaf so the overlay value is actually consumed.
              withDoors: true,
              doorOverlay: requested,
              doorMaterial,
            } as LightCustomConfig);
          } catch { continue; }
          // Judge the clash on the frame the normalizer actually settled on, not the one asked
          // for: calligraphy_cabinet's profile is fixed at 2020 (CALLIGRAPHY_PROFILE_MM) and
          // ignores frameOption entirely.
          const effectiveFrame = config.kind === 'calligraphy_cabinet' ? '2047_2020' : (config.frameOption ?? frameOption);
          const clashes = insetDoorClashesWithNo1Bracket(effectiveFrame);
          checked += 1;
          if (!clashes) {
            if (requested === 'inset' && config.doorOverlay === 'inset') insetAllowedOff3030 += 1;
            continue;
          }
          if (config.doorOverlay === 'inset') {
            leaks.push(`${preset.id}/${effectiveFrame}/req=${requested}/mat=${doorMaterial}`);
          }
          // Aluminum leaves also cannot full-cover a 3030 profile.
          if (requested === 'inset') {
            assert.equal(
              config.doorOverlay,
              clampDoorOverlayForFrame(requested, true, config.doorMaterial || doorMaterial),
              `${preset.id}/${effectiveFrame}/${doorMaterial}: normalizer disagrees with clampDoorOverlayForFrame`,
            );
          }
        }
      }
    }
  }
  assert.ok(checked > 0, 'inset sweep executed no combos — the loop is vacuous and proves nothing');
  // Positive control: the ban is 3030-specific, not a blanket inset block.
  assert.ok(insetAllowedOff3030 > 0, 'a non-3030 frame must still be able to resolve to an inset door');
  assert.equal(leaks.length, 0, `3030 must never resolve to an inset door; found: ${leaks.join(', ')}`);
  // Sanity: the clamp is inert off-3030, so 2020 racks keep the requested inset.
  assert.equal(clampDoorOverlayForFrame('inset', false, 'aluminum'), 'inset');
  // The width gate the door UI relies on.
  assert.equal(CABINET_DOOR_SINGLE_MAX_WIDTH_MM, 610, 'single-leaf cap is 610 mm');
  assert.ok(CABINET_DOOR_DOUBLE_MIN_WIDTH_MM < CABINET_DOOR_SINGLE_MAX_WIDTH_MM);
  console.log(`PASS: door-capable presets × frame × overlay × material (${checked} combos, ${insetAllowedOff3030} off-3030 insets allowed) — 3030 never resolves to an inset door; 610 mm single-leaf cap.`);
}

console.log('PASS: 9 light presets, 300–3000 mm envelopes, zero shelves, drawer-only racks, fixed TROFAST openings, inset backs, independent columns and BOM, 3D printer rack 38-model clearance & locked chamber, mirror BOM parity + independent colors, 5mm pegboard 4mm blank inset, province shipping, PDF remark consolidation, cart partial selection.');
