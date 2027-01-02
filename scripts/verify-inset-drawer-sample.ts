import assert from 'node:assert/strict';
import { Box3, Group, Mesh, Vector3 } from 'three';
import {
  buildLightCustomPreviewGroup, buildProductionData, createAccessoryObject,
  materializeLightCustomScene, synchronizeDesignerSceneItems, type DIYSceneItem,
} from '../components/DIYDesigner';
import { inspectInterference } from '../utils/designerInterference';
import { DESIGNER_MM_PER_SCENE_UNIT as scale } from '../utils/designerSceneUnits';
import { getLightCustomPreset, lightCustomConfigFromSummary, normalizeLightCustomConfig } from '../utils/lightCustomPresets';
import { LightDoorPreview } from '../utils/lightDoorPreview';
import { isDrawerSampleDesign } from '../utils/flatPushSlide';
import { buildInsetDrawerSampleTemplate, FLAT_PUSH_SLIDE_SAMPLE_ID } from '../utils/parametricFurniture';

const raw = buildInsetDrawerSampleTemplate(540, 400, 400);
assert.equal(raw.items.filter(i => i.kind === 'profile').length, 14);
assert.equal(raw.items.some(i => i.attachmentKey?.startsWith('WARDROBE:BOTTOM:')), false);
assert.equal(raw.items.filter(i => i.shelfSupportType === 'board_12mm').length, 8);
assert.equal(raw.items.filter(i => i.kind === 'marine_board').length, 6, 'top and five moving panels');
assert.equal(raw.summary.drawerOuterWidthMm, 454);

const sample = getLightCustomPreset('inset-drawer-sample');
assert.equal(sample.defaults.presetId, 'inset-drawer-sample');
assert.equal(sample.defaults.doorOpeningSide, 'left');
for (const side of ['left', 'right'] as const) {
  const config = normalizeLightCustomConfig({ ...sample.defaults, doorOpeningSide: side });
  const { items, payload, check, warnings } = materializeLightCustomScene(config);
  assert.ok(check.valid, check.issues.join(', '));
  assert.deepEqual(warnings, []);
  assert.deepEqual(lightCustomConfigFromSummary(payload.summary, payload.source), config);
  assert.equal(payload.summary.lightPresetId, sample.id);
  assert.equal(payload.finishedFurniture?.parameters?.lightPresetId, sample.id);
  assert.ok(isDrawerSampleDesign(items, payload.finishedFurniture?.parameters));
  assert.ok(isDrawerSampleDesign([], { lightPresetId: sample.id }), 'An edited sample remains preview-only');
  assert.ok(isDrawerSampleDesign([], { drawerSlideModel: payload.summary.drawerSlideModel }));
  assert.ok(isDrawerSampleDesign(items), 'Imported trial runners cannot be purchased as ordinary slides');
  assert.equal(lightCustomConfigFromSummary({ ...payload.summary, lightPresetId: 'open-rack' }, payload.source).presetId, sample.id);
  const doors = items.filter(i => i.kind === 'cabinet_door');
  assert.equal(doors.length, 1);
  const door = doors[0];
  assert.deepEqual([door.doorOverlay, door.openingSide, door.width, door.height], ['inset', side, 494, 354]);
  const front = items.find(i => i.id.includes('-drawer-front-'))!;
  const bottom = items.find(i => i.id.includes('-drawer-bottom-'))!;
  assert.deepEqual([front.width, front.height, front.position[0]], [454, 180, 0]);
  assert.equal(door.position[2] - door.thickness! / 2 - front.position[2] - front.thickness! / 2, 5);
  assert.deepEqual([bottom.width, bottom.height, bottom.thickness], [418, 300, 18]);
  assert.deepEqual(items.filter(i => i.id.includes('-drawer-side-'))
    .map(i => [Math.abs(i.position[0]) + i.thickness! / 2, i.width]), [[227, 318], [227, 318]]);

  const beams = items.filter(i => i.id.includes('-sample-carrier-'));
  const ends = items.filter(i => i.kind === 'profile' && i.position[1] === 10 && i.rotation[1] === 0);
  assert.equal(beams.length, 2);
  assert.equal(ends.length, 2);
  assert.equal(items.filter(i => i.kind === 'end_cap').length, 8);
  for (const beam of beams) {
    assert.deepEqual([beam.variantId, beam.length, beam.tappingLeft, beam.tappingRight], ['2020', 360, true, true]);
    assert.deepEqual([Math.abs(beam.position[0]), beam.position[1], beam.position[2]], [150, 10, 0]);
    assert.deepEqual(beam.rotation, [0, 90, 0]);
    assert.ok(!beam.autoCapTrim?.length);
    for (const end of ends) {
      // Use the actual cut after cap allowances, not the nominal 540 mm width.
      const holes = end.holes!.filter(h => h.type === 'countersunk' && h.side === (end.position[2] > 0 ? 'B' : 'D')
        && h.positionMm + end.position[0] - end.length! / 2 === beam.position[0]);
      assert.equal(holes.length, 1, 'each beam end needs a matching cross-rail hole');
      assert.equal(items.filter(i => i.kind === 'screw' && i.linkedProfileId === end.id
        && i.linkedHoleId === holes[0].id && i.position[0] === beam.position[0]).length, 1);
    }
  }

  const slides = items.filter(i => i.shelfSupportType === 'drawer_slide_pair');
  assert.equal(slides.length, 1);
  const slide = slides[0];
  assert.deepEqual([slide.variantId, slide.quantity, slide.length, slide.width, slide.height],
    [FLAT_PUSH_SLIDE_SAMPLE_ID, 1, 300, 300, 13]);
  assert.deepEqual(slide.rotation, [0, 0, 0]);
  assert.equal(slide.position[2], bottom.position[2]);
  assert.equal(slide.position[1] + slide.height! / 2, bottom.position[1] - bottom.thickness! / 2);
  assert.equal(slide.position[1] - slide.height! / 2, 20);
  // The interference engine normally ignores accessory meshes. Include both
  // physical slide envelopes here so a rail penetrating a beam or box fails.
  const runners = [-1, 1].map((sign): DIYSceneItem => ({
    ...slide, id: 'runner-' + sign, kind: 'plate', width: 45,
    position: [slide.position[0] + sign * slide.width! / 2, slide.position[1], slide.position[2]],
  }));
  assert.deepEqual(inspectInterference([...items, ...runners]), []);
  const mesh = createAccessoryObject(slide, false);
  for (const runner of runners) {
    const parts = mesh.children.filter(o => !o.userData.selectionProxy && o.position.x * scale === runner.position[0]);
    assert.equal(parts.length, 3);
    const byHeight = parts.sort((a, b) => a.position.y - b.position.y);
    assert.deepEqual(byHeight.map(o => o.userData.drawerTravelRatio ?? 0), [0, 0.5, 1]);
    const bounds = new Box3();
    for (const part of parts) bounds.expandByObject(part);
    assert.deepEqual(bounds.getSize(new Vector3()).multiplyScalar(scale).toArray().map(Math.round), [45, 13, 300]);
  }

  // Check the simulated leaf at 90 degrees on both hinge sides. This only
  // verifies the preview's hinge axis, not clearance for a supplier's hinge arm.
  const production = buildProductionData(items, 'cn').parts;
  const railPart = production.find(p => p.id === slide.id)!;
  assert.equal(railPart.model, FLAT_PUSH_SLIDE_SAMPLE_ID);
  assert.match(railPart.remark, /试样/);
  assert.match(railPart.remark, /未实测|待核/);
  const movingPanels = items.filter(i => i.kind === 'marine_board' && i.id.includes('-drawer-'));
  assert.equal(movingPanels.length, 5);
  const moving = [door, ...movingPanels];
  const assembly = buildLightCustomPreviewGroup(moving);
  const groups = new Map(moving.map((item, i) => [item.id, assembly.children[i] as Group]));
  groups.set(slide.id, mesh);
  const leaf = groups.get(door.id)!;
  const preview = new LightDoorPreview();
  preview.bind(config.presetId, items, groups, [], scale);
  const checkTravel = (travelMm: number) => {
    for (const panel of movingPanels) {
      const current = groups.get(panel.id)!.position.z * scale;
      assert.ok(Math.abs(current - panel.position[2] - travelMm) < 0.001);
    }
    for (const member of mesh.children) {
      const expected = (member.userData.drawerTravelRatio || 0) * travelMm;
      assert.ok(Math.abs(member.position.z * scale - expected) < 0.001);
    }
  };
  preview.toggle(0, door.id);
  preview.step(520, false);
  checkTravel(0);
  const sign = side === 'left' ? -1 : 1;
  assert.equal(leaf.rotation.y, sign * Math.PI / 2);
  const open = new Box3().setFromCenterAndSize(new Vector3(),
    new Vector3(door.width, door.height, door.thickness).divideScalar(scale)).applyMatrix4(leaf.matrixWorld);
  const insideEdge = (sign < 0 ? -open.max.x : open.min.x) * scale;
  assert.ok(Math.abs(insideEdge - front.width! / 2 - 2) < 0.001, 'nominal clearance at 90 degrees');
  preview.step(1040, false);
  checkTravel(270);
  assert.deepEqual(buildProductionData(items, 'cn').parts, production, 'preview never changes manufacturing coordinates');
  preview.toggle(1040, door.id);
  preview.step(1560, false);
  checkTravel(0);
  assert.equal(leaf.rotation.y, sign * Math.PI / 2, 'retract drawer before closing the door');
  preview.step(2080, false);
  assert.equal(Math.abs(leaf.rotation.y), 0);
  assert.deepEqual(buildProductionData(synchronizeDesignerSceneItems(items), 'cn').parts, production);
  for (const group of [assembly, mesh]) group.traverse(o => {
    if (!(o instanceof Mesh)) return;
    o.geometry.dispose();
    for (const material of [o.material].flat()) material.dispose();
  });
}

for (const [widthMm, depthMm, heightMm] of [[530, 370, 420], [575, 455, 300], [610, 800, 1200]]) {
  for (const panels of [false, true]) {
    const { items, normalized, payload, warnings } = materializeLightCustomScene({
      ...sample.defaults, widthMm, depthMm, heightMm,
      sidePanels: { left: panels, right: panels, back: panels },
      profileColorId: 'natural', doorOpeningSide: 'right',
    });
    const frameWidth = widthMm - (panels ? 24 : 0);
    const doors = items.filter(i => i.kind === 'cabinet_door');
    assert.deepEqual(warnings, []);
    assert.deepEqual(doors.map(door => [door.width, door.height]), [[frameWidth - 46, heightMm - 46]]);
    assert.equal(payload.summary.drawerOuterWidthMm, frameWidth - 86);
    assert.deepEqual(lightCustomConfigFromSummary(payload.summary, payload.source), normalized);
    assert.ok(items.filter(i => i.kind === 'profile').every(i => i.variantId === '2020'));
    assert.deepEqual(inspectInterference(items), []);
  }
}

const ordinary = materializeLightCustomScene(getLightCustomPreset('printer-rack').defaults);
assert.ok(!isDrawerSampleDesign(ordinary.items, ordinary.payload.finishedFurniture?.parameters));
const stockSlides = ordinary.items.filter(i => i.shelfSupportType === 'drawer_slide_pair');
assert.ok(stockSlides.length && stockSlides.every(i => i.height === 45 && i.variantId !== FLAT_PUSH_SLIDE_SAMPLE_ID));
assert.equal(ordinary.payload.summary.drawerSlideModel, undefined);
assert.equal(
  materializeLightCustomScene(getLightCustomPreset('open-rack').defaults).items.filter(i => i.shelfSupportType === 'drawer_slide_pair').length,
  0,
);
console.log('Verified 2020 inset drawer sample, rail seats, linked bores, both door swings and ordinary side rails');
