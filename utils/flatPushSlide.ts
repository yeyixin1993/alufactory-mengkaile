import * as THREE from 'three';
import { DISPLAY_RACK_COMPONENT_CATALOG, FLAT_PUSH_SLIDE_SAMPLE_ID } from '../data/displayRackComponentCatalog';

export const isFlatPushSlide = (item: { variantId?: string }) => item.variantId === FLAT_PUSH_SLIDE_SAMPLE_ID;

// Professional edits retain the template after a runner is removed. Imported
// assemblies can instead retain the trial runner without the original quote.
export const isDrawerSampleDesign = (
  items: readonly { variantId?: string }[],
  parameters?: Record<string, unknown>,
) => parameters?.lightPresetId === 'inset-drawer-sample'
  || parameters?.drawerSlideModel === FLAT_PUSH_SLIDE_SAMPLE_ID
  || items.some(isFlatPushSlide);

// Trial envelope, in mm. Each runner has its fixed channel against a 2020
// beam and its narrow moving member against the underside of the drawer.
export const FLAT_RUNNER_WIDTH = DISPLAY_RACK_COMPONENT_CATALOG.DRAWER_SLIDE_PAIR.railHeightMm;
export const FLAT_RUNNER_HEIGHT = DISPLAY_RACK_COMPONENT_CATALOG.DRAWER_SLIDE_PAIR.sideClearanceMm;
export const flatRunnerPreviewTravel = (lengthMm: number) => lengthMm * 0.9;

export function addFlatPushSlides(group: THREE.Group, hitbox: THREE.Vector3,
  spacing: number, length: number, scale: number) {
  const steel = new THREE.MeshStandardMaterial({ color: '#b3bcc5', metalness: 0.85, roughness: 0.32 });
  const channel = new THREE.MeshStandardMaterial({ color: '#697581', metalness: 0.8, roughness: 0.42 });
  for (const side of [-1, 1]) {
    const tiers = [[FLAT_RUNNER_WIDTH, 4, -4.5], [38, 4, -0.5], [31, 5, 4]];
    tiers.forEach(([w, h, y], i) => {
      const member = new THREE.Mesh(new THREE.BoxGeometry(w / scale, h / scale, length / scale), i === 1 ? channel : steel);
      member.position.set(side * spacing / (2 * scale), y / scale, 0);
      if (i) member.userData.drawerTravelRatio = i / 2;
      group.add(member);
    });
  }
  hitbox.set((spacing + FLAT_RUNNER_WIDTH) / scale + 0.1, FLAT_RUNNER_HEIGHT / scale + 0.1, length / scale + 0.1);
}
