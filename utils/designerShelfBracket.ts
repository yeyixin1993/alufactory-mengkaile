import * as THREE from 'three';
import type { DIYSceneItem } from './stoolDesignerEngine';
export {
  createNo3ShelfBracket,
  isCatalogNo3Schematic,
  isNo3ShelfBracket,
  no3ShelfBracketPrice,
} from './designerShelfBracketModel';

/**
 * Installation symbol only. Its top is Y=0, rail contact is Z=0, and it extends
 * into +Z and down Y. These display dimensions are deliberately not saved as
 * manufacturing dimensions or used to identify a catalogue series.
 */
export function createNo3ShelfBracketObject(item: DIYSceneItem, selected: boolean, color?: string): THREE.Group {
  const group = new THREE.Group();
  const module = (item.accessoryProfileSize === '3030' ? 30 : 20) / 100;
  const wall = module * 0.1;
  const material = new THREE.MeshStandardMaterial({
    color: item.colorId !== 'natural' && color ? color : '#cbd5e1',
    emissive: selected ? '#204676' : '#000000', metalness: 0.55, roughness: 0.35,
  });
  const top = new THREE.Mesh(new THREE.BoxGeometry(module * 0.9, wall, module), material);
  top.position.set(0, -wall / 2, module / 2);
  const side = new THREE.Mesh(new THREE.BoxGeometry(module * 0.9, module, wall), material);
  side.position.set(0, -module / 2, wall / 2);
  group.add(top, side);
  const holeMaterial = new THREE.MeshBasicMaterial({ color: '#475569', side: THREE.DoubleSide });
  const topHole = new THREE.Mesh(new THREE.RingGeometry(module * 0.10, module * 0.16, 24), holeMaterial);
  topHole.rotation.x = -Math.PI / 2;
  topHole.position.set(0, 0.001, module * 0.6);
  const sideHole = new THREE.Mesh(new THREE.RingGeometry(module * 0.10, module * 0.16, 24), holeMaterial);
  sideHole.position.set(0, -module * 0.6, -0.001);
  group.add(topHole, sideHole);
  group.userData.itemId = item.id;
  group.userData.installationSchematic = true;
  group.traverse(object => { if (object instanceof THREE.Mesh) { object.castShadow = true; object.receiveShadow = true; } });
  return group;
}
