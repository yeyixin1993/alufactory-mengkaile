import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildLightCustomPreviewGroup, materializeLightCustomScene } from '../components/DIYDesigner';
import { getLightCustomPreset } from '../utils/lightCustomPresets';
import { createHumanScaleLayout, humanScaleGeometry } from '../utils/humanScaleGeometry';
import { createLightCustomStudio, studioViewDistance } from '../utils/lightCustomStudio';
import { LightDoorPreview } from '../utils/lightDoorPreview';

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
const profileEdge = profile.children.find(c => c instanceof THREE.LineSegments) as THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
const firstEdgeOpacity = profileEdge.material.opacity;
studio.update(content, items);
assert.equal(profileEdge.material.opacity, firstEdgeOpacity, 'repeated studio updates keep stable CAD edge opacity');
assert.equal(studio.update(new THREE.Group(), []), undefined, 'empty pro canvas leaves floor shadows hidden while keeping studio lighting');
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

// Compare the same frame with and without its inset leaf. No closed-door
// silhouette may be baked into the floor or a shelf once the leaf moves.
// Inset is only selectable on a non-3030 frame (a 3030 corner bracket fills the
// inset recess), so this uses the 2040 section to keep exercising the inset path.
const cabinet = materializeLightCustomScene({
  ...getLightCustomPreset('open-rack').defaults, widthMm: 460, heightMm: 500, depthMm: 260,
  columns: 1, layers: 1, baseOption: 'none', bottomDrawerLevels: 0, withDoors: true,
  frameOption: '2040_2020', doorLeafMode: 'single', doorOverlay: 'inset', doorMaterial: 'marine',
}).items;
const doorIndex = cabinet.findIndex(item => item.kind === 'cabinet_door');
assert.ok(doorIndex >= 0);
assert.equal(cabinet[doorIndex].doorOverlay, 'inset', '2040 frame must keep the inset leaf');
type StudioPanel = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
function inspectCabinet(parts: typeof cabinet) {
  const assembly = buildLightCustomPreviewGroup(parts);
  assembly.children.forEach((group, i) => { group.userData.itemId = parts[i].id; });
  const lighting = createLightCustomStudio(scene, true, false);
  const box = lighting.update(assembly, parts)!;
  const shelfGroup = assembly.children[parts.findIndex(item => item.kind === 'marine_board')];
  const shelf = shelfGroup.getObjectByProperty('receiveShadow', true) as StudioPanel;
  const contact = scene.getObjectsByProperty('isMesh', true)
    .find(obj => obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshBasicMaterial) as THREE.Mesh;
  return {
    assembly, lighting, box, shelfAO: shelf.material.aoMap as THREE.DataTexture,
    floorAO: (contact.material as THREE.MeshBasicMaterial).map as THREE.DataTexture,
  };
}
const bare = inspectCabinet(cabinet.filter(item => item.kind !== 'cabinet_door'));
bare.lighting.dispose();
const fitted = inspectCabinet(cabinet);
assert.deepEqual(fitted.box, bare.box);
assert.deepEqual(fitted.floorAO.image.data, bare.floorAO.image.data);
assert.deepEqual(fitted.shelfAO.image.data, bare.shelfAO.image.data);
const face = fitted.assembly.children[doorIndex].getObjectByProperty('receiveShadow', true) as StudioPanel;
assert.ok(face.castShadow && face.receiveShadow && face.material.map);
assert.equal(face.material.aoMap, null);
assert.ok(face.geometry.getAttribute('uv').array.every(Number.isFinite));
const light = scene.getObjectsByProperty('castShadow', true).find(obj => obj instanceof THREE.DirectionalLight)!;
scene.updateMatrixWorld();
light.shadow.updateMatrices(light);
const preview = new LightDoorPreview();
const door = cabinet[doorIndex];
preview.bind('open-rack', cabinet, new Map([[door.id, fitted.assembly.children[doorIndex] as THREE.Group]]), [], 100);
preview.toggle(0);
for (const time of [0, 260, 600]) {
  preview.step(time, false);
  const { min, max } = face.geometry.boundingBox!;
  for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
    const corner = face.localToWorld(new THREE.Vector3(x, y, z));
    assert.ok(light.shadow.getFrustum().containsPoint(corner), 'shadow map must cover the full swing');
  }
}
light.shadow.needsUpdate = false;
fitted.lighting.refreshShadow();
assert.equal(light.shadow.needsUpdate, true);
fitted.lighting.dispose();

const bounds = new THREE.Box3().setFromObject(content);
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

// Compare projected edges, not just X positions. A deep return can cover a
// figure that looks well separated in elevation, especially from the side.
const person = new THREE.Group();
const body = new THREE.Mesh(humanScaleGeometry());
const label = new THREE.Sprite();
label.position.y = -0.75;
label.scale.set(2.8, 0.98, 1);
person.add(body, label);
const layout = createHumanScaleLayout(person);
const personBox = new THREE.Box3().setFromObject(person);
assert.equal(body.geometry.boundingBox!.max.y, 17.5);
for (const assembly of [bounds, new THREE.Box3().setFromObject(fitted.assembly),
  new THREE.Box3(new THREE.Vector3(-15, 0, -3), new THREE.Vector3(15, 23, 22))]) {
  layout.furniture.copy(assembly);
  const frame = assembly.clone();
  layout.includeHeight(frame);
  const centre = frame.getCenter(new THREE.Vector3());
  for (const aspect of [0.65, 1.6]) {
    const camera = new THREE.PerspectiveCamera(32, aspect, 0.02, 300);
    const half = THREE.MathUtils.degToRad(16);
    for (const direction of [new THREE.Vector3(-5, 3, 16), new THREE.Vector3(14, 11, 16),
      new THREE.Vector3(-14, 11, 16), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -1, -5)]) {
      direction.normalize();
      const distance = studioViewDistance(frame, direction, half, Math.atan(Math.tan(half) * aspect), 1.22);
      const fit = layout.fit(camera, centre, direction, distance, 1.22);
      for (const turn of [0, 0.9, Math.PI]) {
        camera.position.copy(direction).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).multiplyScalar(fit).add(centre);
        camera.lookAt(centre);
        layout.place(camera);
        person.updateMatrixWorld();
        const projection = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        const rack = assembly.clone().applyMatrix4(projection);
        const figure = personBox.clone().applyMatrix4(projection.multiply(person.matrixWorld));
        assert.ok(Math.abs(person.position.y - assembly.min.y) < 1e-6);
        assert.ok(figure.max.x < rack.min.x - 0.06, 'visible clearance at the outside edge of the silhouette');
        if (!turn) {
          const both = rack.union(figure);
          assert.ok(Math.max(-both.min.x, both.max.x, -both.min.y, both.max.y) <= 0.83, 'fit includes feet and label');
        }
      }
    }
  }
}
console.log('Light-custom studio materials, shadows, framing and resource lifetimes verified');
