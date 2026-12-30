import * as THREE from 'three';
import type { DIYSceneItem } from '../components/DIYDesigner';

// Only the light-custom viewport owns these resources. All lengths here are
// in the designer's scene units (100 mm), independent of the order data.
type Surface = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
type Panel = { mesh: Surface; item: DIYSceneItem; bounds: THREE.Box3 };

// Fit the eight corners at their actual perspective depths. A bounding sphere
// leaves excess space above wide racks and beside tall narrow cabinets.
export function studioViewDistance(
  bounds: THREE.Box3, direction: THREE.Vector3, verticalHalfFov: number, horizontalHalfFov: number, padding: number,
) {
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), direction);
  if (right.lengthSq() < 1e-10) right.set(1, 0, 0);
  right.normalize();
  const up = new THREE.Vector3().crossVectors(direction, right);
  const half = bounds.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  let distance = 4;
  for (let i = 0; i < 8; i++) {
    const corner = new THREE.Vector3(i & 1 ? half.x : -half.x, i & 2 ? half.y : -half.y, i & 4 ? half.z : -half.z);
    distance = Math.max(distance, corner.dot(direction) + padding * Math.max(
      Math.abs(corner.dot(up)) / Math.tan(verticalHalfFov),
      Math.abs(corner.dot(right)) / Math.tan(horizontalHalfFov),
    ));
  }
  return distance;
}

function texture(width: number, height: number, pixels: Uint8Array) {
  const map = new THREE.DataTexture(pixels, width, height);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function backdrop() {
  const pixels = new Uint8Array(128 * 4);
  const floor = new THREE.Color('#d3d0cf'), wall = new THREE.Color('#e6e3e1');
  for (let row = 0; row < 128; row++) {
    const tone = floor.clone().lerp(wall, THREE.MathUtils.smoothstep(row, 12, 127)).convertLinearToSRGB();
    pixels.set([tone.r * 255, tone.g * 255, tone.b * 255, 255], row * 4);
  }
  const map = texture(1, 128, pixels);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// A diffuse ceiling and two broad strip lights reflected in the aluminum.
// Three.js prefilters the panorama once for the different surface roughnesses.
function softboxes() {
  const pixels = new Uint8Array(256 * 128 * 4);
  for (let y = 0; y < 128; y++) {
    const elevation = (y / 128 - 0.5) * Math.PI;
    for (let x = 0; x < 256; x++) {
      const azimuth = x * Math.PI / 128;
      const strip = Math.pow(Math.abs(Math.cos(azimuth * 2 - 0.7)), 12);
      const value = 100 + 53 * Math.sin(elevation) + 112 * strip * Math.cos(elevation);
      pixels.set([value, value, value * 1.015, 255], (y * 256 + x) * 4);
    }
  }
  const map = texture(256, 128, pixels);
  map.mapping = THREE.EquirectangularReflectionMapping;
  return map;
}

// Mipmaps keep fine grain stable at shelf scale. Both maps are shared by the
// entire assembly and generated once on entering the light-custom viewport.
function finishes() {
  let seed = 173;
  const noise = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296) - 0.5;
  const pixels = new Uint8Array(512 * 256 * 4);
  const fibres = Array.from({ length: 512 }, noise);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 512; x++) {
      const u = x + 2.8 * Math.sin(y / 47 + x / 63) + 0.9 * Math.sin(y / 23 + x / 16);
      const grain = 0.27 * Math.sin(u / 9) + 0.27 * Math.sin(u / 2.8) + 0.17 * Math.sin(2.3 * u);
      const variation = grain + 0.55 * fibres[Math.floor(u + 512) % 512] + 0.30 * noise();
      pixels.set([232 + 16 * variation, 224 + 21 * variation, 214 + 25 * variation, 255], (y * 512 + x) * 4);
    }
  }
  const wood = texture(512, 256, pixels);
  // StandardMaterial reads roughness from green. Vary only the reflection
  // on sandblasted extrusions so the selected swatch stays intact.
  const grit = new Uint8Array(128 * 128 * 4).fill(255);
  for (let i = 1; i < grit.length; i += 4) grit[i] = 220 + 70 * noise();
  const blast = texture(128, 128, grit);
  blast.repeat.setScalar(2);
  for (const map of [wood, blast]) {
    map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 4;
  }
  return { wood, blast };
}

// Project nearby solids into each panel's own XY plane. Bake a short,
// distance-weighted contact shadow on each face independently. The same
// projection on the floor keeps the empty corner of an L-shaped rack clear.
function contactMap(mesh: THREE.Mesh, solids: THREE.Box3[], ownBounds?: THREE.Box3) {
  const floor = !ownBounds;
  const size = mesh.geometry.boundingBox!.getSize(new THREE.Vector3());
  const w = THREE.MathUtils.clamp(Math.ceil(size.x * 9), 8, floor ? 384 : 160);
  const h = THREE.MathUtils.clamp(Math.ceil(size.y * 9), 8, floor ? 384 : 160);
  const pixels = new Uint8Array(w * h * (floor ? 1 : 2) * 4).fill(255);
  if (floor) for (let i = 3; i < pixels.length; i += 4) pixels[i] = 0;
  const inverse = mesh.matrixWorld.clone().invert();
  const near = ownBounds?.clone().expandByScalar(1.1);
  const local = new THREE.Box3();
  for (const other of solids) {
    if (other === ownBounds || (near && !near.intersectsBox(other))) continue;
    local.copy(other).applyMatrix4(inverse);
    const { min, max } = local;
    for (let side = 0; side < (floor ? 1 : 2); side++) {
      const rise = (side ? -min.z : max.z) - size.z * 0.5;
      const gap = Math.max(0, (side ? -max.z : min.z) - size.z * 0.5);
      if (rise < 0.02 || gap > (floor ? 2.5 : 1.1)) continue;
      const reach = floor ? 0.55 + Math.min(1.2, Math.min(max.x - min.x, max.y - min.y) * 0.4) + gap
        : Math.min(1.1, 0.4 + rise * 0.65);
      const weight = (floor ? 1 : Math.min(1, rise * 2)) / (1 + gap * 2);
      const left = Math.max(0, Math.floor(((min.x - reach) / size.x + 0.5) * w));
      const right = Math.min(w, Math.ceil(((max.x + reach) / size.x + 0.5) * w));
      const bottom = Math.max(0, Math.floor(((min.y - reach) / size.y + 0.5) * h));
      const top = Math.min(h, Math.ceil(((max.y + reach) / size.y + 0.5) * h));
      for (let y = bottom; y < top; y++) {
        const py = ((y + 0.5) / h - 0.5) * size.y;
        const dy = Math.max(min.y - py, py - max.y, 0);
        for (let x = left; x < right; x++) {
          const px = ((x + 0.5) / w - 0.5) * size.x;
          const dx = Math.max(min.x - px, px - max.x, 0);
          const shade = 255 * weight * Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / reach) ** 2;
          const i = ((side * h + y) * w + x) * 4;
          if (floor) pixels[i + 3] = Math.max(pixels[i + 3], shade);
          else pixels[i] = Math.min(pixels[i], 255 - shade);
        }
      }
    }
  }
  if (!floor) pixels[0] = 255; // thin cut edges sample a neutral texel
  return texture(w, floor ? h : 2 * h, pixels);
}

function shadePanel({ mesh, item, bounds }: Panel, solids: THREE.Box3[], wood: THREE.Texture) {
  const { geometry, material } = mesh;
  const marine = item.kind === 'marine_board' || item.doorMaterial === 'marine';
  const raw = marine && (item.colorId === 'wood_natural' || item.colorId === 'natural');
  if (marine) {
    material.metalness = 0;
    material.roughness = raw ? 0.68 : 0.52;
    if (raw) {
      material.color.set('#f1e1c9');
      material.map = wood;
    }
  }
  // A swinging leaf must not carry the closed cabinet's occlusion with it.
  // Keep its wood UVs, but let the live shadow map light both moving faces.
  const map = item.kind === 'cabinet_door' ? null : contactMap(mesh, solids, bounds);
  if (map) {
    map.channel = 1;
    material.aoMap = map;
    material.aoMapIntensity = 0.66;
    material.addEventListener('dispose', () => map.dispose());
  } else if (!raw) return;
  const size = geometry.boundingBox!.getSize(new THREE.Vector3());
  const p = geometry.getAttribute('position'), n = geometry.getAttribute('normal');
  const ao = map && new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
  const uv = raw ? new THREE.BufferAttribute(new Float32Array(p.count * 2), 2) : null;
  const offset = (item.position[0] * 0.0031 + item.position[1] * 0.0017 + item.position[2] * 0.005) % 1;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ao && Math.abs(n.getZ(i)) > 0.9) {
      const { width, height } = map.image;
      ao.setXY(i, 0.5 + x / size.x * (1 - 1 / width),
        (n.getZ(i) > 0 ? 0.25 : 0.75) + y / size.y * (0.5 - 1 / height));
    }
    if (uv) {
      // Plain boxes, cut-out boards and perforated boards all share the same
      // physical texel density, including meshes with no source UVs.
      const u = Math.abs(n.getX(i)) > 0.9 ? z : x;
      const v = Math.abs(n.getY(i)) > 0.9 ? z : y;
      uv.setXY(i, (size.x > size.y ? v : u) / 6 + offset, (size.x > size.y ? u : v) / 18 + 0.5);
    }
  }
  if (ao) geometry.setAttribute('uv1', ao);
  if (uv) geometry.setAttribute('uv', uv);
}

function shadeMetal(material: THREE.MeshStandardMaterial, item: DIYSceneItem, environment: THREE.Texture | null) {
  const paint = item.surfaceProcess === 'water_based' || item.surfaceProcess === 'textured';
  const bright = item.colorId === 'silver' || item.anodizedFinish === 'gloss';
  material.metalness = !environment || paint ? 0.12 : bright ? 0.86 : 0.63;
  material.roughness = item.surfaceProcess === 'textured' ? 0.65 : paint ? 0.45
    : bright ? 0.18 : item.anodizedFinish === 'matte' ? 0.46 : 0.34;
  material.envMap = environment;
  material.envMapIntensity = bright ? 1.25 : 1;
}

export function createLightCustomStudio(scene: THREE.Scene, mobile: boolean, reflections: boolean) {
  const background = backdrop(), environment = reflections ? softboxes() : null;
  const { wood, blast } = finishes();
  const previous = { background: scene.background, environment: scene.environment };
  scene.background = background;
  scene.environment = environment;
  const stage = new THREE.Group();
  const sky = new THREE.HemisphereLight('#fffdfa', '#ced4df', reflections ? 0.78 : 2.25);
  const key = new THREE.DirectionalLight('#fff8ef', 1.95);
  key.position.set(-4, 14, 8);
  key.castShadow = true;
  const resolution = mobile ? 1024 : 2048;
  key.shadow.mapSize.set(resolution, resolution);
  key.shadow.bias = -0.00012;
  key.shadow.normalBias = 0.014;
  key.shadow.radius = mobile ? 3 : 6;
  key.shadow.intensity = 0.56;
  key.shadow.autoUpdate = false;
  const fill = new THREE.DirectionalLight('#e8f0ff', 0.75);
  fill.position.set(8, 5, -6);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.ShadowMaterial({
    color: '#544a44', opacity: 0.065, depthWrite: false,
  }));
  shadow.receiveShadow = true;
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({
    color: '#342f2b', opacity: 0.38, transparent: true, depthWrite: false,
  }));
  shadow.visible = contact.visible = false;
  shadow.rotation.x = contact.rotation.x = -Math.PI / 2;
  shadow.raycast = contact.raycast = () => {};
  stage.add(sky, key, key.target, fill, shadow, contact);
  scene.add(stage);

  function update(content: THREE.Group, items: DIYSceneItem[]) {
    const byId = new Map(items.map(item => [item.id, item]));
    const bounds = new THREE.Box3();
    const panels: Panel[] = [], solids: THREE.Box3[] = [];
    let openFront = -Infinity;
    content.updateMatrixWorld(true);
    content.children.forEach(group => {
      const item = byId.get(group.userData.itemId);
      if (!item) return;
      group.traverseVisible(child => {
        if (!(child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial)) return;
        if (!child.material.visible || child.userData.selectionProxy) return;
        // Retain all selection, interference and machining overlays. Only
        // soften the ordinary CAD lines attached to the physical surfaces.
        for (const edge of child.children) {
          if (edge instanceof THREE.LineSegments && edge.material instanceof THREE.LineBasicMaterial
            && !edge.userData.selectionDecoration && edge.material.depthTest) {
            const baseOpacity = typeof edge.userData.studioBaseOpacity === 'number'
              ? edge.userData.studioBaseOpacity
              : edge.material.opacity;
            edge.userData.studioBaseOpacity = baseOpacity;
            edge.material.opacity = baseOpacity * (item.kind === 'cabinet_door' ? 0.48 : 0.16);
          }
        }
        const isPanel = item.kind === 'marine_board' || item.kind === 'plate' || item.kind === 'pegboard'
          || (item.kind === 'cabinet_door' && child.receiveShadow);
        const aluminum = item.kind === 'profile' || item.kind === 'shelf_support' || item.kind === 'plate'
          || item.kind === 'pegboard' || (item.kind === 'cabinet_door' && item.doorMaterial !== 'marine' && child.castShadow);
        if (!item.catalogPreviewOnly && aluminum) {
          shadeMetal(child.material, item, environment);
          if (item.kind === 'profile' && child.geometry.hasAttribute('uv')) {
            child.material.roughnessMap = blast;
            child.material.roughness *= 255 / 220;
          }
        }
        if (!isPanel && item.kind !== 'profile' && item.kind !== 'caster' && item.kind !== 'foot') return;
        if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
        const box = child.geometry.boundingBox.clone().applyMatrix4(child.matrixWorld);
        bounds.union(box);
        // Exclude leaves from the static shelf and floor contact maps. In
        // the closed pose their X span is their reach during a 90° swing.
        if (item.kind === 'cabinet_door') openFront = Math.max(openFront, box.max.z + box.max.x - box.min.x);
        else if (child.castShadow) solids.push(box);
        if (isPanel) panels.push({ mesh: child as Surface, item, bounds: box });
      });
    });
    shadow.visible = contact.visible = !bounds.isEmpty();
    if (bounds.isEmpty()) {
      key.target.position.set(0, 0, 0);
      key.position.set(-4, 14, 8);
      return;
    }
    for (const panel of panels) shadePanel(panel, solids, wood);
    // Reserve the sweep once, without changing the cabinet bounds used by
    // the floor texture, scale figure or view fitting.
    const shadowBounds = bounds.clone();
    shadowBounds.max.z = Math.max(shadowBounds.max.z, openFront);
    const { center, radius } = shadowBounds.getBoundingSphere(new THREE.Sphere());
    const span = radius * 1.1;
    key.target.position.copy(center);
    key.position.set(-4, 14, 8).setLength(span * 3).add(center);
    Object.assign(key.shadow.camera, { left: -span, right: span, top: span, bottom: -span, far: span * 6 });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.needsUpdate = true;
    bounds.getCenter(shadow.position);
    shadow.position.y = bounds.min.y - 0.008;
    shadow.scale.setScalar(span * 5);
    contact.position.copy(shadow.position);
    contact.updateMatrixWorld(true);
    const size = bounds.getSize(new THREE.Vector3());
    contact.geometry.dispose();
    contact.geometry = new THREE.PlaneGeometry(size.x + 9, size.z + 9);
    contact.geometry.computeBoundingBox();
    contact.material.map?.dispose();
    contact.material.map = contactMap(contact, solids);
    return bounds;
  }

  function dispose() {
    scene.remove(stage);
    Object.assign(scene, previous);
    background.dispose();
    environment?.dispose();
    wood.dispose();
    blast.dispose();
    key.shadow.dispose();
    contact.material.map?.dispose();
    for (const floor of [shadow, contact]) {
      floor.geometry.dispose();
      floor.material.dispose();
    }
  }
  return { update, dispose, refreshShadow: () => { key.shadow.needsUpdate = true; } };
}
