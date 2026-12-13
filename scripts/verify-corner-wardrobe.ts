import assert from 'node:assert/strict';
import { Box3, Euler, Matrix4, Vector3 } from 'three';
import {
  buildDesignDocument, buildProductionData, completeParametricFurnitureTemplate,
  normalizeDesignItems, synchronizeDesignerSceneItems,
} from '../components/DIYDesigner';
import { createDesignSourceInfo } from '../utils/designSource';
import { detectShelfFrames } from '../utils/designerShelves';
import { MAX_FURNITURE_PROFILE_MM } from '../utils/parametricFurniture';
import { CORNER_DEFAULTS, evenlySpacedShelfTops, planCornerWardrobe, type CornerWardrobeOptions } from '../utils/parametricCornerWardrobe';

type SceneItem = ReturnType<typeof normalizeDesignItems>[number];
const near = (value: number, expected: number) => assert.ok(Math.abs(value - expected) < 0.001, `${value} ≠ ${expected}`);

// Measure physical extents after rotation, independently of the summary and
// shelf detector. All template members are axis-aligned in world space.
function bounds(item: SceneItem) {
  const half = item.kind === 'profile'
    ? new Vector3(item.length!, Number(item.variantId!.slice(2, 4)), Number(item.variantId!.slice(0, 2)))
    : new Vector3(item.width!, item.height!, item.thickness!);
  half.multiplyScalar(0.5);
  const angles = item.rotation.map(angle => angle * Math.PI / 180) as [number, number, number];
  const pose = new Matrix4().makeRotationFromEuler(new Euler(...angles)).setPosition(...item.position);
  return new Box3(half.clone().negate(), half).applyMatrix4(pose);
}

function checkTemplate(o: CornerWardrobeOptions) {
  const label = `${o.frame} ${o.side}`;
  const plan = planCornerWardrobe(o);
  assert.ok(plan.payload, `${label}: ${plan.error}`);
  const { payload } = plan;
  assert.equal(payload.source, 'wardrobe');
  assert.equal(payload.finishedFurniture?.productId, 'p8');
  assert.equal(payload.finishedFurniture?.pricingModel, 'component_total');
  assert.deepEqual(payload.finishedFurniture?.parameters, payload.summary);
  assert.equal(payload.summary.returnSide, o.side);
  assert.equal(payload.summary.jointGapMm, 2);
  assert.equal(payload.summary.returnLengthMm, o.depth - o.mainDepth - 2);

  const { items, check } = completeParametricFurnitureTemplate(payload);
  assert.ok(check.valid, `${label}: ${check.issues.join(', ')}`);
  const byId = new Map(items.map(item => [item.id, item]));
  assert.equal(byId.size, items.length, 'Two modules must never reuse an item ID');
  const profiles = items.filter(item => item.kind === 'profile');
  assert.ok(profiles.every(item => Number.isInteger(item.length) && !item.wardrobeDoorClearance));
  assert.ok(payload.items.every(item => item.holes?.every(hole => Number.isInteger(hole.positionMm)) ?? true));
  const boards = items.filter(item => item.kind === 'marine_board');
  const supports = items.filter(item => item.kind === 'shelf_support');
  const boxes = [...profiles, ...boards].map(bounds);
  const main = new Box3(), arm = new Box3();
  const join = o.mainDepth - o.depth / 2;
  for (const [index, box] of boxes.entries()) {
    const isMain = box.max.z <= join + 0.001;
    if (!isMain) {
      assert.ok(box.min.z >= join + 2 - 0.001, `${label}: member across the seam`);
      if (o.side === 'right') assert.ok(box.min.x >= o.length / 2 - o.returnDepth - 0.001);
      else assert.ok(box.max.x <= o.returnDepth - o.length / 2 + 0.001);
    }
    if (index < profiles.length) (isMain ? main : arm).union(box);
    for (const other of boxes.slice(0, index)) {
      const overlap = box.clone().intersect(other).getSize(new Vector3());
      assert.ok(Math.min(overlap.x, overlap.y, overlap.z) < 0.001, `${label}: profile or board penetrates another member`);
    }
  }
  near(main.min.x, -o.length / 2);
  near(main.max.x, o.length / 2);
  near(main.min.z, -o.depth / 2);
  near(main.max.z, join);
  near(arm.min.z - main.max.z, 2);
  near(arm.max.z, o.depth / 2);
  near(arm.max.x - arm.min.x, o.returnDepth);
  near(o.side === 'right' ? arm.max.x : -arm.min.x, o.length / 2);
  for (const module of [main, arm]) {
    near(module.min.y, 0);
    near(module.max.y, o.height);
  }

  const thickness = o.frame === '3030' ? 18 : 12;
  const tops = [o.frame === '3030' ? 30 : 20, ...o.shelfTops, o.height];
  const count = tops.length * (o.mainColumns + o.returnColumns);
  assert.equal(boards.length, count);
  assert.equal(supports.length, 8 * count);
  assert.equal(payload.summary.shelfBoardCount, count);
  assert.equal(payload.summary.boardShelfSupportCount, 8 * count);
  assert.equal(payload.summary.profileCount, profiles.length);
  const frames = detectShelfFrames(payload.items);
  assert.equal(frames.length, count, 'Neither duplicate bays nor a phantom bay across the two cabinets');
  assert.ok(frames.every(frame => frame.occupied), 'Cover every bay including both bottom frames');
  for (const y of tops) {
    const row = boards.filter(board => board.position[1] + thickness / 2 === y);
    assert.equal(row.filter(board => board.position[2] < join).length, o.mainColumns, `${label}: main at ${y}`);
    assert.equal(row.filter(board => board.position[2] > join).length, o.returnColumns, `${label}: return at ${y}`);
  }
  for (const board of boards) {
    assert.equal(board.thickness, thickness);
    assert.ok(Number.isInteger(board.width) && Number.isInteger(board.height));
    const fittings = supports.filter(s => s.attachedProfileIds?.[0] === board.id);
    assert.equal(fittings.length, 8);
    for (const support of fittings) {
      const rail = support.attachedProfileIds![1];
      assert.ok(board.attachedProfileIds?.includes(rail));
      assert.equal(byId.get(rail)?.kind, 'profile');
      assert.equal(support.shelfSupportType, thickness === 18 ? 'board_18mm' : 'board_12mm');
      near(support.position[1] + support.height! / 2, board.position[1] - thickness / 2);
    }
  }
  const brackets = items.filter(i => i.kind === 'connector' || i.kind === 'hidden_connector');
  assert.ok(brackets.length > 0);
  for (const bracket of brackets) {
    assert.ok(bracket.lockedPosition && bracket.attachmentKey, `${label}: unresolved bracket ${bracket.id}`);
    assert.equal(bracket.attachedProfileIds?.length, 2);
    const pair = bracket.attachedProfileIds!.map(id => byId.get(id)!);
    assert.ok(pair.every(item => item.kind === 'profile'));
    assert.equal(pair[0].position[2] < join, pair[1].position[2] < join, 'A bracket must not bridge the assembly seam');
  }
  const screws = items.filter(i => i.kind === 'screw');
  const holes = profiles.flatMap(profile => (profile.holes || []).map(hole => ({ profile, hole })));
  assert.equal(new Set(holes.map(({ hole }) => hole.id)).size, holes.length);
  assert.equal(holes.length, screws.length);
  assert.equal(holes.length === 0, o.frame === '3030', '3030 uses adjustable brackets only');
  for (const { profile, hole } of holes) {
    const linked = screws.filter(i => i.linkedProfileId === profile.id && i.linkedHoleId === hole.id);
    assert.equal(linked.length, 1, 'Each hole needs its own installed screw on the correct member');
    assert.ok(hole.positionMm > 0 && hole.positionMm < profile.length!);
  }

  const saved = JSON.parse(JSON.stringify(buildDesignDocument(
    items, 'cn', createDesignSourceInfo('parametric_template'), payload.finishedFurniture,
  )));
  assert.deepEqual(saved.finishedFurniture.parameters, payload.summary);
  const reopened = synchronizeDesignerSceneItems(normalizeDesignItems(saved.items));
  assert.equal(reopened.length, items.length);
  assert.deepEqual(JSON.parse(JSON.stringify(buildProductionData(reopened, 'cn'))), saved.production,
    `${label}: reopening changed manufacture, placement or linked fittings`);
}

assert.deepEqual([CORNER_DEFAULTS.length, CORNER_DEFAULTS.depth, CORNER_DEFAULTS.height], [1540, 1500, 2280]);
assert.deepEqual(CORNER_DEFAULTS.shelfTops, [585, 1150, 1715]);
assert.ok(planCornerWardrobe({ ...CORNER_DEFAULTS, length: 3150, mainColumns: 2 }).payload);
assert.deepEqual(evenlySpacedShelfTops(2280, 3, '3030'), [593, 1155, 1718]);
for (const frame of ['2020', '2040_2020', '2047_2020', '3030'] as const) {
  checkTemplate({ ...CORNER_DEFAULTS, frame, side: 'right', shelfTops: evenlySpacedShelfTops(2280, 3, frame) });
  checkTemplate({
    ...CORNER_DEFAULTS, frame, side: 'left', height: 1800, length: 1401, mainColumns: 2,
    returnColumns: 3, shelfTops: [811],
  });
}
const noMiddle = planCornerWardrobe({ ...CORNER_DEFAULTS, shelfTops: [] });
assert.equal(noMiddle.payload?.summary.shelfBoardCount, 4, 'Two top and two bottom boards remain at zero intermediate levels');
for (const [patch, reason] of [
  [{ length: MAX_FURNITURE_PROFILE_MM + 1 }, 'dimensions'], [{ height: 1280.5 }, 'dimensions'], [{ depth: 500 }, 'return'],
  [{ returnDepth: 1500 }, 'return'], [{ mainColumns: 0 }, 'columns'], [{ returnColumns: 10 }, 'columns'],
  [{ shelfTops: [300, 300] }, 'levels'], [{ shelfTops: [900, 600] }, 'levels'],
  [{ shelfTops: [50] }, 'levels'], [{ shelfTops: [2260] }, 'levels'], [{ length: 2800 }, 'board_size'],
] as const) {
  const input = { ...CORNER_DEFAULTS, ...patch, shelfTops: [...('shelfTops' in patch ? patch.shelfTops : CORNER_DEFAULTS.shelfTops)] };
  assert.equal(planCornerWardrobe(input).error, reason, JSON.stringify(patch));
}
console.log('PASS: 4 L-wardrobe frames on both sides, exact 2 mm gap, full shelves, machining, fittings, reopen and invalid dimensions.');
