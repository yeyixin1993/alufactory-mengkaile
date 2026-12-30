import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildLightCustomPreviewGroup, buildProductionData, calculatePrice, materializeLightCustomScene, type DIYSceneItem } from '../components/DIYDesigner';
import { getLightCustomPreset } from '../utils/lightCustomPresets';
import { lightColumnsFromFrame } from '../utils/lightCustomColumns';
import { LightDoorPreview } from '../utils/lightDoorPreview';

const preset = getLightCustomPreset('wardrobe-closet').defaults;
const preview = new LightDoorPreview();
const scale = 100;
function render(doors: DIYSceneItem[]) {
  const root = buildLightCustomPreviewGroup(doors);
  const groups = new Map<string, THREE.Group>();
  root.children.forEach((group, i) => {
    group.traverse(o => { o.userData.itemId = doors[i].id; });
    groups.set(doors[i].id, group as THREE.Group);
  });
  root.updateMatrixWorld(true);
  return groups;
}

const { normalized, items } = materializeLightCustomScene(preset);
const before = JSON.stringify(items);
const total = () => items.reduce((sum, item) => sum + calculatePrice(item), 0);
const initialCost = total();
const cuts = () => buildProductionData(items, 'cn').parts;
const originalParts = cuts();
const columns = lightColumnsFromFrame(normalized, items);
const doors = items.filter(i => i.kind === 'cabinet_door');
assert.equal(doors.length, 4);
const groups = render(doors);
preview.bind(preset.presetId, items, groups, columns, scale);
assert.equal(preview.action, 'open');
assert.equal(preview.step(0, false), false);

for (const item of doors) {
  const group = groups.get(item.id)!;
  const sign = item.openingSide === 'left' ? -1 : 1;
  const pivot = new THREE.Vector3(sign * item.width! / (scale * 2), 0, 0.09);
  const hinge = group.localToWorld(pivot.clone());
  const edge = new THREE.Vector3(-pivot.x, 0, pivot.z);
  const closed = group.matrixWorld.clone();
  const column = item.position[0] < 0 ? '0' : '1';
  const fromFront = new THREE.Raycaster(group.position.clone().add(new THREE.Vector3(0, 0, 15)), new THREE.Vector3(0, 0, -1));
  assert.deepEqual(preview.hover(fromFront), { id: item.id, column });
  const handleMesh = group.children.find(o => o.userData.doorHandle) as THREE.Mesh;
  assert.ok(handleMesh, 'door must tag handle mesh');
  const handleWorld = group.localToWorld(handleMesh.position.clone());
  const onHandleRay = new THREE.Ray(handleWorld.clone().add(new THREE.Vector3(0, 0, 10)), new THREE.Vector3(0, 0, -1));
  const farPanelRay = new THREE.Ray(
    group.localToWorld(new THREE.Vector3(-handleMesh.position.x, 0, 10)),
    new THREE.Vector3(0, 0, -1),
  );
  assert.equal(preview.hitsHandle(item.id, onHandleRay, scale), true, 'ray aimed at handle hits handle');
  assert.equal(preview.hitsHandle(item.id, farPanelRay, scale), false, 'ray aimed at hinge side misses handle');
  assert.equal(preview.isOpen(item.id), false);
  preview.toggle(0, item.id);
  assert.equal(preview.isOpen(item.id), true);
  assert.equal(preview.isColumnOpen(column), true);
  preview.step(210, false);
  assert.ok(group.rotation.y * sign > 0 && group.rotation.y * sign < Math.PI / 2);
  assert.ok(group.localToWorld(pivot.clone()).distanceTo(hinge) < 1e-8, 'fixed hinge at mid-swing');
  assert.ok(group.localToWorld(edge.clone()).z > hinge.z);
  const progress = group.rotation.y;
  preview.toggle(210, item.id);
  preview.step(230, false);
  assert.ok(Math.abs(group.rotation.y) < Math.abs(progress) && Math.abs(group.rotation.y) > 0, 'reverse without a jump');
  preview.step(500, false);
  assert.ok(group.matrixWorld.equals(closed));
  preview.toggle(530, item.id);
  preview.step(1200, false);
  const angle = sign * group.rotation.y;
  assert.ok(angle > THREE.MathUtils.degToRad(85) && angle <= Math.PI / 2);
  if (sign * item.position[0] > 0) assert.equal(angle, Math.PI / 2, 'outer hinges have room for a full swing');
  assert.ok(group.localToWorld(pivot.clone()).distanceTo(hinge) < 1e-8);
  assert.ok(Math.abs(group.localToWorld(edge.clone()).z - hinge.z - item.width! / scale * Math.sin(angle)) < 1e-8);
  assert.equal(preview.hover(fromFront), undefined, 'old doorway can now be picked through');
  const fromSide = new THREE.Raycaster(group.localToWorld(new THREE.Vector3()).add(new THREE.Vector3(-sign, 0, 0)),
    new THREE.Vector3(sign, 0, 0));
  assert.deepEqual(preview.hover(fromSide), { id: item.id, column }, 'open leaf still belongs to its original column');
  assert.equal([...groups.values()].filter(g => g.rotation.y).length, 1);
  assert.equal(preview.step(1300, false), false);
  assert.equal(total(), initialCost);
  assert.deepEqual(cuts(), originalParts);
  assert.equal(JSON.stringify(items), before);
  preview.toggle(1400, item.id);
  preview.step(1401, true);
  assert.ok(group.matrixWorld.equals(closed), 'reduced motion closes in one frame');
}

preview.toggle(1500);
assert.equal(preview.action, 'close');
preview.step(2100, false);
for (const door of doors) {
  const group = groups.get(door.id)!;
  assert.ok(Math.abs(group.rotation.y) > THREE.MathUtils.degToRad(85));
  const handle = group.children.find(o => o instanceof THREE.Mesh && o.geometry.type === 'CapsuleGeometry')!;
  const box = new THREE.Box3().setFromObject(handle);
  const clearance = (door.position[0] < 0 ? -box.max.x : box.min.x) * scale;
  assert.ok(clearance > 0, `handle must stay on its side of the center post (clearance ${clearance} mm)`);
}
preview.bind(preset.presetId, items, new Map(), columns, scale);
assert.equal(preview.action, null);
assert.equal(preview.hit(doors[0].id), undefined, 'hidden doors never intercept clicks');
const changed = materializeLightCustomScene({ ...preset, columnOptions: { 1: { layers: 1 } } });
const newDoors = changed.items.filter(i => i.kind === 'cabinet_door');
const rebuilt = render(newDoors);
preview.bind(preset.presetId, changed.items, rebuilt, lightColumnsFromFrame(changed.normalized, changed.items), scale);
assert.ok([...rebuilt.values()].every(g => Math.abs(g.rotation.y) > THREE.MathUtils.degToRad(85)), 'rebind after modifying shelves');
preview.toggle(2200);
preview.step(2900, false);
assert.ok([...rebuilt.values()].every(g => !g.rotation.y));

preview.toggleColumn(2950, '0');
assert.equal(preview.isColumnOpen('0'), true);
assert.equal(preview.isColumnOpen('1'), false);
preview.step(3600, false);
preview.toggleColumn(3650, '0');
assert.equal(preview.isColumnOpen('0'), false);
preview.step(4300, false);

// Single-door handedness, including a tall sheet split into two rows.
for (const doorOpeningSide of ['left', 'right'] as const) {
  const tall = materializeLightCustomScene({ ...getLightCustomPreset('open-rack').defaults, widthMm: 460,
    heightMm: 2700, columns: 1, bottomDrawerLevels: 0, doorMaterial: 'marine', doorOverlay: 'inset',
    doorLeafMode: 'single', withDoors: true, doorOpeningSide });
  const rows = tall.items.filter(i => i.kind === 'cabinet_door');
  assert.equal(rows.length, 2);
  const bays = lightColumnsFromFrame(tall.normalized, tall.items);
  const mounts = render(rows);
  preview.bind('open-rack', rows, mounts, bays, scale);
  preview.toggle(0, rows[0].id);
  preview.step(600, false);
  const copy = render(rows);
  preview.bind('open-rack', rows, copy, bays, scale);
  assert.equal(copy.get(rows[0].id)!.rotation.y, (doorOpeningSide === 'left' ? -1 : 1) * Math.PI / 2);
  assert.equal(Math.abs(copy.get(rows[1].id)!.rotation.y), 0);
  preview.bind('open-rack', [], new Map(), bays, scale);
  preview.bind('open-rack', rows, render(rows), bays, scale);
  assert.equal(preview.action, 'open', 'removed doors do not reappear open');
  preview.bind(undefined, rows, render(rows), bays, scale);
  assert.equal(preview.action, null, 'professional mode has no preview controls');
}
console.log('Light-custom door pivots, independent picking, reversal, rebuilds and closed manufacturing data verified');
