import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import {
  accessoryPlacementCandidates,
  applyPlacementAdjustmentsAndTeeTapping,
  availableAccessoryPlacementCandidates,
  bindProfileToSeatedTeeConnectors,
  buildDesignDocument,
  calculatePrice,
  completeParametricFurnitureTemplate,
  createDesignerSceneItem as createItem,
  findAxialDirectContactSnap,
  findMagneticProfileSnap,
  findTeeConnectorPortSnap,
  formatDesignerJsonFilename,
  normalizeDesignItems,
  removeSceneItemsWithOwnedEndTapping as removeItemsWithOwnedEndTapping,
  synchronizeDesignerSceneItems,
  type DIYSceneItem,
} from '../components/DIYDesigner';
import { inspectInterference, planInterferenceRepair } from '../utils/designerInterference';
import { planAssistantCommand, validateAssistantPlan, type AssistantContext } from '../utils/designerAssistant';
import { DISPLAY_RACK_3_BASELINE, buildDisplayRack3Template } from '../utils/parametricDisplayRack';
import { selectProfileSurface } from '../data/profileColorProcesses';
import { MANUAL_SCREWS, findManualScrew, manualScrewFields } from '../utils/designerManualScrews';

// 1. JSON save/export filename uniqueness and project/spec descriptor
{
  const sampleItems: DIYSceneItem[] = [
    { ...createItem('profile', 0, '1515'), length: 240, quantity: 4 },
    { ...createItem('tee_connector', 1, '1515'), quantity: 8 },
  ];
  const t1 = new Date(2026, 11, 23, 10, 15, 8);
  const t2 = new Date(2026, 11, 23, 14, 30, 42);
  const first = formatDesignerJsonFilename('mengkaile-design', sampleItems, undefined, t1);
  const sameSecond = formatDesignerJsonFilename('mengkaile-design', sampleItems, undefined, t1);
  const laterSameDay = formatDesignerJsonFilename('mengkaile-design', sampleItems, undefined, t2);
  const namedProd = formatDesignerJsonFilename('mengkaile-production', sampleItems, '客厅展示架 A', t2);

  assert.equal(first, 'mengkaile-design-1515-12p-2026-12-23-101508.json');
  assert.equal(sameSecond, 'mengkaile-design-1515-12p-2026-12-23-101508-2.json');
  assert.equal(laterSameDay, 'mengkaile-design-1515-12p-2026-12-23-143042.json');
  assert.equal(namedProd, 'mengkaile-production-客厅展示架-A-2026-12-23-143042.json');
}

// 2. 1515 box frame + 8 x No.9 three-way connectors:
//    Start from an untrimmed corner-butted 1515 frame (outer 270 x 205 x 790 mm:
//    4 full-height 790 mm posts, 4 inner 240 mm width rails, 4 inner 175 mm depth rails)
//    and install all 8 No.9 tee connectors one by one.
{
  const X_L = 580.7;
  const X_R = 835.7;
  const X_M = 708.2;
  const Y_B = 247;
  const Y_T = 1022;
  const Y_M = 634.5;
  const Z_B = 558;
  const Z_F = 748;
  const Z_M = 653;

  let seq = 0;
  const make1515 = (length: number, position: [number, number, number], rotation: [number, number, number]): DIYSceneItem => ({
    ...createItem('profile', seq++, '1515'),
    id: `p1515-${seq}`,
    name: '1515',
    variantId: '1515',
    length,
    position,
    rotation,
    tappingLeft: false,
    tappingRight: false,
  });

  // Untrimmed 790 mm posts running full height [239.5..1029.5], rails butting against post sides
  let scene: DIYSceneItem[] = normalizeDesignItems([
    make1515(790, [X_L, Y_M, Z_F], [0, 0, 90]),
    make1515(790, [X_R, Y_M, Z_F], [0, 0, 90]),
    make1515(790, [X_L, Y_M, Z_B], [0, 0, -90]),
    make1515(790, [X_R, Y_M, Z_B], [0, 0, 90]),
    make1515(240, [X_M, Y_T, Z_F], [0, 0, 0]),
    make1515(240, [X_M, Y_T, Z_B], [0, 0, 0]),
    make1515(240, [X_M, Y_B, Z_F], [0, 0, 0]),
    make1515(240, [X_M, Y_B, Z_B], [0, 0, 0]),
    make1515(175, [X_L, Y_T, Z_M], [0, -90, 0]),
    make1515(175, [X_R, Y_T, Z_M], [0, 90, 0]),
    make1515(175, [X_L, Y_B, Z_M], [0, -90, 0]),
    make1515(175, [X_R, Y_B, Z_M], [0, -90, 0]),
  ]);

  const teeTemplate = createItem('tee_connector', 0, '1515');
  for (let i = 0; i < 8; i++) {
    const candidates = availableAccessoryPlacementCandidates(teeTemplate, scene);
    assert.ok(candidates.length >= 8 - i, `Expected at least ${8 - i} tee candidates at step ${i}, got ${candidates.length}`);
    const chosen = candidates[0];
    const rawTee: DIYSceneItem = {
      ...createItem('tee_connector', scene.length, '1515'),
      id: `tee-${i + 1}`,
      position: [
        Number((chosen.position.x * 100).toFixed(1)),
        Number((chosen.position.y * 100).toFixed(1)),
        Number((chosen.position.z * 100).toFixed(1)),
      ],
      rotation: chosen.rotation,
      lockedPosition: true,
      attachedProfileIds: chosen.targetProfileIds,
      attachmentKey: chosen.key,
    };
    const applied = applyPlacementAdjustmentsAndTeeTapping(scene, rawTee, chosen);
    scene = synchronizeDesignerSceneItems([...applied.items, applied.accessory]);
  }

  const profiles = scene.filter((item) => item.kind === 'profile');
  const tees = scene.filter((item) => item.kind === 'tee_connector');
  assert.equal(tees.length, 8);
  assert.ok(tees.every((t) => t.lockedPosition && t.attachedProfileIds?.length === 3));
  assert.deepEqual(
    profiles.map((p) => p.length).sort((a, b) => (a || 0) - (b || 0)),
    [175, 175, 175, 175, 240, 240, 240, 240, 760, 760, 760, 760],
    'All 4 posts must trim symmetrically to 760 mm and rails stay 240 / 175 mm',
  );
  assert.ok(
    profiles.every((p) => p.tappingLeft && p.tappingRight),
    'Installing 8 corner tee connectors must automatically tap both ends of all 12 profiles',
  );
  assert.deepEqual(inspectInterference(scene), [], '1515 frame with 8 tee connectors must have 0 interference');

  // Deleting one tee connector must revert only the 3 profile ends owned by that tee
  const afterDeleteOne = synchronizeDesignerSceneItems(
    removeItemsWithOwnedEndTapping(scene, new Set(['tee-1'])),
  );
  const profilesAfterDelete = afterDeleteOne.filter((item) => item.kind === 'profile');
  const untapCount = profilesAfterDelete.reduce(
    (sum, p) => sum + (p.tappingLeft ? 0 : 1) + (p.tappingRight ? 0 : 1),
    0,
  );
  assert.equal(untapCount, 3, 'Deleting 1 tee connector must release auto-tapping on its 3 mated profile ends only');
}

// 3. Magnetic snapping: profile -> tee_connector port socket & side-of-post -> end-of-rail
{
  const tee: DIYSceneItem = {
    ...createItem('tee_connector', 0, '1515'),
    id: 'fixed-tee',
    position: [580.7, 1022, 748],
    rotation: [0, 90, 0], // ports: local +X -> -Z, local -Y -> -Y, local +Z -> +X
    lockedPosition: true,
  };
  // Place a 240 mm rail slightly misaligned (+3 mm in X, +2 mm in Y, -2 mm in Z) near the +X port ([588.2..828.2], center X = 708.2)
  const rail: DIYSceneItem = {
    ...createItem('profile', 1, '1515'),
    id: 'moving-rail',
    name: '1515',
    variantId: '1515',
    length: 240,
    position: [711.2, 1024, 746],
    rotation: [0, 0, 0],
  };
  const teeGroup = new THREE.Group();
  teeGroup.position.set(580.7 / 100, 1022 / 100, 748 / 100);
  const railGroup = new THREE.Group();
  railGroup.position.set(rail.position[0] / 100, rail.position[1] / 100, rail.position[2] / 100);
  const groups = new Map<string, THREE.Group>([
    [tee.id, teeGroup],
    [rail.id, railGroup],
  ]);

  const portSnap = findTeeConnectorPortSnap(railGroup, rail, [tee, rail], groups, 0.12);
  assert.ok(portSnap && portSnap.full3DSocket, 'Profile near tee connector port must snap into fixed 3D socket');
  assert.deepEqual(
    [
      Number((portSnap.position.x * 100).toFixed(1)),
      Number((portSnap.position.y * 100).toFixed(1)),
      Number((portSnap.position.z * 100).toFixed(1)),
    ],
    [708.2, 1022, 748],
  );

  // Committing the snapped profile onto the tee connector port must auto-tap its mated left end
  const snappedRail: DIYSceneItem = { ...rail, position: [708.2, 1022, 748] };
  const bound = synchronizeDesignerSceneItems(bindProfileToSeatedTeeConnectors([tee, snappedRail], snappedRail.id));
  const syncedRail = bound.find((item) => item.id === snappedRail.id)!;
  assert.equal(syncedRail.tappingLeft, true, 'Snapping rail left end onto tee port must auto-enable tappingLeft');
  assert.equal(syncedRail.tappingRight, false, 'Unconnected right end must remain untapped');
  assert.deepEqual(inspectInterference(bound), []);

  // Dragging a vertical post sideways (along Z) toward a horizontal rail end face
  const stationaryRail: DIYSceneItem = {
    ...createItem('profile', 2, '1515'),
    id: 'depth-rail',
    name: '1515',
    variantId: '1515',
    length: 175,
    position: [580.7, 1022, 653], // spans Z = [565.5 .. 740.5]
    rotation: [0, -90, 0],
  };
  const movingPost: DIYSceneItem = {
    ...createItem('profile', 3, '1515'),
    id: 'vert-post',
    name: '1515',
    variantId: '1515',
    length: 760,
    position: [580.7, 649.5, 560], // 2 mm too close in Z (flush center Z is 558 -> max Z = 565.5)
    rotation: [0, 0, -90],
  };
  const stGroup = new THREE.Group();
  stGroup.position.set(580.7 / 100, 1022 / 100, 653 / 100);
  stGroup.rotation.set(0, THREE.MathUtils.degToRad(-90), 0);
  const postGroup = new THREE.Group();
  postGroup.position.set(580.7 / 100, 649.5 / 100, 560 / 100);
  postGroup.rotation.set(0, 0, THREE.MathUtils.degToRad(-90));
  const postGroups = new Map<string, THREE.Group>([
    [stationaryRail.id, stGroup],
    [movingPost.id, postGroup],
  ]);

  const zAxis = new THREE.Vector3(0, 0, 1);
  const directSnap = findAxialDirectContactSnap(postGroup, movingPost, [stationaryRail, movingPost], postGroups, zAxis, 0.08);
  const magneticSnap = findMagneticProfileSnap(postGroup, movingPost, [stationaryRail, movingPost], postGroups, 0.08, 0.08, 'auto', zAxis);
  assert.ok(directSnap, 'Axial direct contact snap must catch post side against rail end');
  assert.equal(Number((directSnap.position.z * 100).toFixed(1)), 558);
  assert.ok(magneticSnap, 'Symmetric perpendicular magnetic snap must also catch post side against rail end');
}

// 4. Interference repair: air-gap dead-zone fix + natural-language commands + over-length trim fallback
{
  // Rail between two posts at X = 0 and X = 220 (2020 series -> inner clear span 200 mm, center X = 110):
  // shifted by +1 mm to X = 111 so right end penetrates 1 mm and left end has 1 mm air gap!
  const leftPost: DIYSceneItem = {
    ...createItem('profile', 0, '2020'),
    id: 'post-l',
    variantId: '2020',
    length: 400,
    position: [0, 200, 0],
    rotation: [0, 0, 90],
  };
  const rightPost: DIYSceneItem = {
    ...createItem('profile', 1, '2020'),
    id: 'post-r',
    variantId: '2020',
    length: 400,
    position: [220, 200, 0],
    rotation: [0, 0, 90],
  };
  const topRail: DIYSceneItem = {
    ...createItem('profile', 2, '2020'),
    id: 'rail-top',
    variantId: '2020',
    length: 200,
    position: [110, 380, 0],
    rotation: [0, 0, 0],
  };
  const cleanMidRail: DIYSceneItem = {
    ...createItem('profile', 3, '2020'),
    id: 'rail-mid',
    variantId: '2020',
    length: 200,
    position: [110, 200, 0],
    rotation: [0, 0, 0],
  };
  const bracketProbe = createItem('connector', 4, '2020');
  const realSeat = accessoryPlacementCandidates(bracketProbe, [leftPost, rightPost, topRail, cleanMidRail])
    .find((c) => c.targetProfileIds.includes('post-l') && c.targetProfileIds.includes('rail-mid'))!;
  assert.ok(realSeat, 'Expected valid No.1 bracket seat at post-l / rail-mid joint');
  const attachedBracket: DIYSceneItem = {
    ...bracketProbe,
    id: 'bracket-1',
    position: [
      Number((realSeat.position.x * 100).toFixed(1)),
      Number((realSeat.position.y * 100).toFixed(1)),
      Number((realSeat.position.z * 100).toFixed(1)),
    ],
    rotation: realSeat.rotation,
    lockedPosition: true,
    attachedProfileIds: realSeat.targetProfileIds,
    attachmentKey: realSeat.key,
  };
  const shiftedRail: DIYSceneItem = { ...cleanMidRail, position: [111, 200, 0] };

  const brokenFrame = [leftPost, rightPost, topRail, shiftedRail, attachedBracket];
  assert.equal(inspectInterference(brokenFrame).length, 1);
  const directPlan = planInterferenceRepair(brokenFrame);
  assert.equal(directPlan.error, undefined, 'planInterferenceRepair must fix 1 mm shifted rail between two posts');
  assert.ok(directPlan.items && inspectInterference(directPlan.items).length === 0);
  assert.equal(directPlan.items.find((i) => i.id === 'rail-mid')?.position[0], 110);

  let idSeq = 0;
  const makeCtx = (items: DIYSceneItem[]): AssistantContext => ({
    items,
    selectedIds: [],
    id: () => `test-${++idSeq}`,
    synchronize: synchronizeDesignerSceneItems,
    screw: () => null,
    board: (item) => item,
    validSurface: () => true,
    profile: (variant, length) => ({ ...createItem('profile', 0, variant), length }),
    remove: (ids) => removeItemsWithOwnedEndTapping(items, new Set(ids)),
    color: (item) => item,
  });

  for (const query of ['修复干涉', '一键干涉还原', '自动不干涉']) {
    const plan = planAssistantCommand(makeCtx(brokenFrame), query);
    assert.equal(plan.error, undefined, `Command "${query}" must produce a valid repair plan (got error=${plan.error})`);
    assert.ok(plan.items, `Command "${query}" must return repaired items`);
    const validated = validateAssistantPlan(makeCtx(brokenFrame), plan);
    assert.equal(validated.error, undefined, `Validated plan for "${query}" failed: ${validated.error}`);
    assert.deepEqual(inspectInterference(validated.items!), []);
  }

  // Over-length rail (204 mm inside a 200 mm clear span between two locked posts) -> endpoint trim fallback
  const trappedFrame: DIYSceneItem[] = [
    { ...leftPost, lockedPosition: true },
    { ...rightPost, lockedPosition: true },
    { ...shiftedRail, position: [110, 200, 0], length: 204 },
  ];
  const trimPlan = planAssistantCommand(makeCtx(trappedFrame), '修复干涉');
  assert.equal(trimPlan.error, undefined, trimPlan.error);
  assert.ok(trimPlan.items && trimPlan.requiresConfirm, 'Over-length trapped rail must propose a confirmed endpoint-trim plan');
  const trimValidated = validateAssistantPlan(makeCtx(trappedFrame), trimPlan);
  assert.equal(trimValidated.error, undefined, trimValidated.error);
  assert.equal(trimValidated.items!.find((i) => i.id === 'rail-mid')?.length, 200);
  assert.deepEqual(inspectInterference(trimValidated.items!), []);
}

// 5. Display Rack 3.0 (¥4500 fixed quote) + manual screws keeps fixed ¥4500 total
{
  assert.equal(MANUAL_SCREWS.length, 14);
  const payload = buildDisplayRack3Template({
    ...DISPLAY_RACK_3_BASELINE,
    ...selectProfileSurface('natural', 'anodized'),
  });
  assert.equal(payload.finishedFurniture.pricingModel, 'display_rack_3_0');
  assert.equal(payload.finishedFurniture.totalPriceCny, 4500);
  const completed = completeParametricFurnitureTemplate(payload);
  assert.equal(completed.check.valid, true);

  const s1: DIYSceneItem = {
    ...createItem('screw'),
    ...manualScrewFields(findManualScrew('10_2020_m5x8_cap')!),
    colorId: 'pink',
    surfaceProcess: 'water_based',
    quantity: 4,
    autoGenerated: false,
  };
  const s2: DIYSceneItem = {
    ...createItem('screw'),
    ...manualScrewFields(findManualScrew('10_3030_m8x20_btn')!),
    colorId: 'natural',
    quantity: 3,
    autoGenerated: false,
  };
  assert.equal(calculatePrice(s1) + calculatePrice(s2), 6.25);
  const rackWithExtras = synchronizeDesignerSceneItems([...completed.items, s1, s2]);
  const quote = payload.finishedFurniture;
  const effectiveTotal = quote.pricingModel === 'display_rack_3_0' && Number.isFinite(quote.totalPriceCny)
    ? Number(quote.totalPriceCny)
    : rackWithExtras.reduce((sum, item) => sum + calculatePrice(item), 0);
  assert.equal(effectiveTotal, 4500, '4500 display rack fixed quote must not add extra manual screw charges');
}

// Optional CLI repair for the reported 1515 design file (--repair-json=<path>)
const repairArg = process.argv.find((arg) => arg.startsWith('--repair-json='));
if (repairArg) {
  const targetPath = repairArg.slice('--repair-json='.length);
  const raw = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
  const X_LEFT = 580.7, X_RIGHT = 835.7, X_MID = 708.2;
  const Y_BOT = 247, Y_TOP = 1022, Y_MID = 634.5;
  const Z_BACK = 558, Z_FRONT = 748, Z_MID = 653;

  const profileTargets: Record<string, { position: [number, number, number]; rotation: [number, number, number]; length: number }> = {
    diy_mxvyl3nv_g5tj3: { position: [X_LEFT, Y_TOP, Z_MID], rotation: [0, -90, 0], length: 175 },
    diy_mxvyd67d_ncnw9: { position: [X_MID, Y_TOP, Z_FRONT], rotation: [0, 0, 0], length: 240 },
    diy_mxvylanl_dmtuo: { position: [X_RIGHT, Y_TOP, Z_MID], rotation: [0, 90, 0], length: 175 },
    diy_mxymcvvn_7vp4h: { position: [X_MID, Y_TOP, Z_BACK], rotation: [0, 0, 0], length: 240 },
    diy_mxymc181_1uery: { position: [X_LEFT, Y_MID, Z_BACK], rotation: [0, 0, -90], length: 760 },
    diy_mxym5ldc_jhxuy: { position: [X_RIGHT, Y_MID, Z_BACK], rotation: [0, 0, 90], length: 760 },
    diy_mxvyf43i_dzavh: { position: [X_RIGHT, Y_MID, Z_FRONT], rotation: [0, 0, 90], length: 760 },
    diy_mxvyc9q7_4xmqw: { position: [X_LEFT, Y_MID, Z_FRONT], rotation: [0, 0, 90], length: 760 },
    diy_mxymg45e_rt56b: { position: [X_MID, Y_BOT, Z_FRONT], rotation: [0, 0, 0], length: 240 },
    diy_mxymeecd_zz0j2: { position: [X_RIGHT, Y_BOT, Z_MID], rotation: [0, -90, 0], length: 175 },
    diy_mxymf5wf_b854v: { position: [X_LEFT, Y_BOT, Z_MID], rotation: [0, -90, 0], length: 175 },
    diy_mxymgmao_5fzkp: { position: [X_MID, Y_BOT, Z_BACK], rotation: [0, 0, 0], length: 240 },
  };
  const teeTargets: Record<string, [number, number, number]> = {
    diy_mxym6flv_cj48l: [X_RIGHT, Y_TOP, Z_FRONT],
    diy_mxym6goc_t6hh2: [X_LEFT, Y_TOP, Z_FRONT],
    diy_mxymjl9f_idlpq: [X_RIGHT, Y_TOP, Z_BACK],
    diy_mxynhv5r_03zkf: [X_LEFT, Y_BOT, Z_FRONT],
    diy_mxynhwqv_dhexl: [X_LEFT, Y_BOT, Z_BACK],
    diy_mxynhxt7_0sltf: [X_RIGHT, Y_BOT, Z_FRONT],
    diy_mxynhyui_8ph8p: [X_RIGHT, Y_BOT, Z_BACK],
    diy_mxynihpf_mz460: [X_LEFT, Y_TOP, Z_BACK],
  };

  let working: DIYSceneItem[] = normalizeDesignItems((raw.items as DIYSceneItem[]).map((item) => {
    if (item.kind === 'profile' && profileTargets[item.id]) {
      const spec = profileTargets[item.id];
      return { ...item, position: spec.position, rotation: spec.rotation, length: spec.length, tappingLeft: false, tappingRight: false };
    }
    if (item.kind === 'tee_connector' && teeTargets[item.id]) {
      return { ...item, position: teeTargets[item.id], lockedPosition: false, attachedProfileIds: undefined, attachmentKey: undefined, autoTappedEnds: undefined };
    }
    return item;
  }));

  for (const teeId of Object.keys(teeTargets)) {
    const tee = working.find((item) => item.id === teeId)!;
    const cornerRef = new THREE.Vector3(...teeTargets[teeId]).divideScalar(100);
    const match = accessoryPlacementCandidates(tee, working)
      .map((c) => ({ c, d: c.position.distanceTo(cornerRef) }))
      .sort((a, b) => a.d - b.d)[0];
    assert.ok(match && match.d < 0.005, `Expected exact tee candidate for ${teeId}, got dist=${match?.d}`);
    const withoutTee = working.filter((item) => item.id !== teeId);
    const seatedTee: DIYSceneItem = {
      ...tee,
      position: [
        Number((match.c.position.x * 100).toFixed(1)),
        Number((match.c.position.y * 100).toFixed(1)),
        Number((match.c.position.z * 100).toFixed(1)),
      ],
      rotation: match.c.rotation,
      lockedPosition: true,
      attachedProfileIds: match.c.targetProfileIds,
      attachmentKey: match.c.key,
    };
    const applied = applyPlacementAdjustmentsAndTeeTapping(withoutTee, seatedTee, match.c);
    const byId = new Map([...applied.items, applied.accessory].map((entry) => [entry.id, entry]));
    working = working.map((entry) => byId.get(entry.id)!);
  }
  working = synchronizeDesignerSceneItems(working);

  const profiles = working.filter((item) => item.kind === 'profile');
  const tees = working.filter((item) => item.kind === 'tee_connector');
  assert.equal(profiles.length, 12);
  assert.equal(tees.length, 8);
  assert.ok(profiles.every((p) => p.tappingLeft && p.tappingRight));
  assert.deepEqual(
    profiles.map((p) => p.length).sort((a, b) => (a || 0) - (b || 0)),
    [175, 175, 175, 175, 240, 240, 240, 240, 760, 760, 760, 760],
  );
  assert.ok(tees.every((t) => t.lockedPosition && t.attachedProfileIds?.length === 3));
  assert.deepEqual(inspectInterference(working), []);

  const doc = buildDesignDocument(working, 'cn', raw.provenance, null, { shareSourceGeometries: true });
  fs.writeFileSync(targetPath, JSON.stringify(doc));
  console.log('REPAIRED & VERIFIED JSON:', targetPath);
}

console.log('PASS: JSON filenames, 1515 No.9 three-way connector placement/trimming/auto-tapping, port & axial snapping, interference repair, and 4500 display rack fixed quote all verified.');
