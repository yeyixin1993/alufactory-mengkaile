import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildLightCustomPreviewGroup, materializeLightCustomScene } from '../components/DIYDesigner';
import { getLightCustomPreset } from '../utils/lightCustomPresets';
import { createLightCustomStudio, studioViewDistance } from '../utils/lightCustomStudio';

const { items } = materializeLightCustomScene({
  ...getLightCustomPreset('open-rack').defaults,
  sidePanels: { left: false, right: false, back: true },
  sidePanelPegboard: true,
});
const before = JSON.stringify(items);
const content = buildLightCustomPreviewGroup(items);
content.updateMatrixWorld(true);
const physical = (index: number) => content.children[index].children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
content.children.forEach((group, i) => { group.userData.itemId = items[i].id; });
const board = physical(items.findIndex(item => item.kind === 'marine_board' && !!item.pegHolePattern));
const panelBounds = new THREE.Box3().setFromObject(board);
const profileIndex = items.findIndex(item => item.kind === 'profile');
const profile = physical(profileIndex);
const profileColor = profile.material.color.getHex();
const proxy = profile.parent!.children.find(mesh => mesh.userData.selectionProxy) as THREE.Mesh;
const scene = new THREE.Scene();
const background = new THREE.Color('#f4f5f1');
scene.background = background;
const studio = createLightCustomStudio(scene, false, true);
studio.update(content, items);
assert.ok(scene.environment);
assert.notEqual(scene.background, background);
assert.equal(JSON.stringify(items), before);
assert.equal(profile.material.color.getHex(), profileColor);
assert.ok(profile.material.roughnessMap);
assert.equal((proxy.material as THREE.Material).colorWrite, false);
assert.ok(new THREE.Box3().setFromObject(board).equals(panelBounds));
assert.ok(board.material.map && board.material.aoMap);
for (const uv of ['uv', 'uv1']) {
  const attribute = board.geometry.getAttribute(uv);
  assert.equal(attribute.count, board.geometry.getAttribute('position').count);
  assert.ok(attribute.array.every(Number.isFinite));
}
// A shelf can shade the inner face of the back, never the exterior.
const samples = (board.material.aoMap as THREE.DataTexture).image.data as Uint8Array;
const first = samples.subarray(0, samples.length / 2), second = samples.subarray(samples.length / 2);
assert.notEqual(first.some(v => v < 255), second.some(v => v < 255));
const key = scene.getObjectsByProperty('castShadow', true).find(obj => obj instanceof THREE.DirectionalLight);
assert.ok(key && key.shadow.camera.right > 10 && key.shadow.needsUpdate);
let disposed = 0;
for (const map of [board.material.aoMap, board.material.map, scene.environment, profile.material.roughnessMap]) {
  map.addEventListener('dispose', () => disposed++);
}
board.material.dispose();
studio.dispose();
assert.equal(disposed, 4);
assert.equal(scene.background, background);
assert.equal(scene.environment, null);
assert.equal(scene.children.length, 0);

const compact = createLightCustomStudio(scene, true, false);
const transparent = buildLightCustomPreviewGroup([items[profileIndex]]);
const beam = transparent.children[0].children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
transparent.children[0].userData.itemId = items[profileIndex].id;
beam.material.transparent = true;
beam.material.opacity = 0.24;
beam.castShadow = false;
compact.update(transparent, items);
assert.equal(scene.environment, null);
assert.ok(beam.material.metalness < 0.25);
assert.equal(beam.material.opacity, 0.24);
assert.equal(beam.castShadow, false);
compact.dispose();

const bounds = new THREE.Box3().setFromObject(content);
bounds.min.x -= 5.7; // Include the optional scale reference to the left.
const centre = bounds.getCenter(new THREE.Vector3());
for (const aspect of [0.65, 1.6]) {
  const camera = new THREE.PerspectiveCamera(32, aspect, 0.02, 200);
  const direction = new THREE.Vector3(-5, 3, 16).normalize();
  const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
  const distance = studioViewDistance(bounds, direction, halfFov, Math.atan(Math.tan(halfFov) * aspect), 1.22);
  camera.position.copy(centre).addScaledVector(direction, distance);
  camera.lookAt(centre);
  camera.updateMatrixWorld();
  const projected = bounds.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const extent = Math.max(projected.max.x, projected.max.y, -projected.min.x, -projected.min.y);
  assert.ok(extent > 0.8 && extent < 0.83);
}
console.log('Light-custom studio materials, shadows, framing and resource lifetimes verified');
