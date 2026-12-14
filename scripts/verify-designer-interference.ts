import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspectInterference, planInterferenceRepair } from '../utils/designerInterference';
import type { DIYSceneItem } from '../utils/stoolDesignerEngine';

const profile = (id: string, x = 0, y = 0, z = 0, angle = 0): DIYSceneItem => ({
  id, name: id, kind: 'profile', variantId: '2020', position: [x, y, z], rotation: [0, 0, angle],
  length: 100, colorId: 'natural', quantity: 1,
});
const board = (id: string, z: number): DIYSceneItem => ({
  id, name: id, kind: 'marine_board', position: [0, 0, z], rotation: [0, 0, 0],
  width: 200, height: 100, thickness: 12, colorId: 'wood_natural', quantity: 1,
});
const expectFailure = (items: DIYSceneItem[], movableIds?: Set<string>) => {
  const original = structuredClone(items);
  const result = planInterferenceRepair(items, movableIds);
  assert.ok(result.error);
  assert.deepEqual(result.moves, []);
  assert.equal(result.items, items);
  assert.deepEqual(items, original);
  return result.error;
};

// Exact contact and rounding tolerance agree with the designer's red outlines.
const rail = { ...profile('rail'), tappingLeft: true, remark: '留在设计稿中' };
const post = profile('post', 58, 0, 0, 90);
for (const x of [60, 59.6, 60.5]) {
  const scene = [rail, profile('post', x, 0, 0, 90)];
  assert.deepEqual(inspectInterference(scene), []);
  assert.deepEqual(planInterferenceRepair(scene), { items: scene, moves: [] });
}
assert.deepEqual(inspectInterference([rail, post]), [{ a: 'rail', b: 'post', depth: 2 }]);
const original = structuredClone([rail, post]);
const solved = planInterferenceRepair([rail, post], new Set(['rail']));
assert.deepEqual(solved.moves, [{ id: 'rail', delta: [-2, 0, 0] }]);
assert.deepEqual(solved.items, [{ ...rail, position: [-2, 0, 0] }, post]);
assert.deepEqual([rail, post], original);
assert.deepEqual(inspectInterference(solved.items), []);
assert.deepEqual(planInterferenceRepair(solved.items).moves, []);
assert.deepEqual(planInterferenceRepair([rail, post], new Set(['post'])).moves, [{ id: 'post', delta: [2, 0, 0] }]);
expectFailure([rail, post], new Set());
expectFailure([{ ...rail, lockedPosition: true }, { ...post, lockedPosition: true }]);
expectFailure([rail, post, { ...profile('cap'), kind: 'end_cap', linkedProfileId: rail.id }], new Set(['rail']));
expectFailure([rail, post, { ...board('attached', 300), attachedProfileIds: [rail.id] }], new Set(['rail']));
expectFailure([rail, profile('duplicate')]); // No arbitrary stacking of coincident profiles.
const centered = [rail, board('partition',0)];
assert.match(expectFailure(centered), /安装位置/);
assert.deepEqual(planInterferenceRepair(centered).problemIds, ['rail','partition']);
const overlapping = [board('upper',0),board('lower',0)];
assert.deepEqual(inspectInterference(overlapping), [{a:'upper', b:'lower', depth:12}]);
assert.match(expectFailure(overlapping), /upper.*lower/);

// A nearby post that already touches the rail blocks moving that rail. Try the other end.
const left = profile('left', -60, 0, 0, 90);
const supported = [rail, left, post];
assert.deepEqual(planInterferenceRepair(supported).moves, [{ id: 'post', delta: [2, 0, 0] }]);
expectFailure(supported, new Set(['rail']));
expectFailure([rail, post, profile('nearby', -61, 0, 0, 90)], new Set(['rail']));
const grouped = planInterferenceRepair(supported, new Set(['rail', 'left']));
assert.deepEqual(grouped.moves, [{ id: 'rail', delta: [-2, 0, 0] }, { id: 'left', delta: [-2, 0, 0] }]);
assert.deepEqual(inspectInterference(grouped.items), []);
const grounded = [profile('bottom', 0, 10), profile('upper', 0, 28)];
assert.deepEqual(planInterferenceRepair(grounded).moves, [{ id: 'upper', delta: [0, 2, 0] }]);
expectFailure(grounded, new Set(['bottom']));

const horizontal = { ...board('shelf', 0), position: [0, 14, 0], rotation: [90, 0, 0] } as DIYSceneItem;
const shelfFix = planInterferenceRepair([horizontal, rail]);
assert.deepEqual(shelfFix.moves, [{ id: 'rail', delta: [0, -2, 0] }]);
assert.equal(shelfFix.items[0], horizontal);
assert.deepEqual(inspectInterference(shelfFix.items), []);
const pairs = [rail, post, profile('rail2', 0, 0, 200), profile('post2', 58, 0, 200, 90)];
const batch = planInterferenceRepair(pairs);
assert.equal(batch.moves.length, 2);
assert.deepEqual(inspectInterference(batch.items), []);
expectFailure([...pairs, board('a', 300), board('b', 304)]);
expectFailure([...pairs, profile('coincident', 0, 0, 400), profile('copy', 0, 0, 400)]);

// The AABBs overlap, but the rotated 20 mm profiles have a 1 mm clearance.
const diagonal = (id: string, gap: number) => profile(id, -gap / Math.SQRT2, gap / Math.SQRT2, 0, 45);
assert.deepEqual(inspectInterference([diagonal('a', 0), diagonal('b', 21)]), []);
const angled = planInterferenceRepair([diagonal('a', 0), diagonal('b', 18)]);
assert.equal(angled.moves.length, 1);
assert.ok(Math.abs(Math.hypot(...angled.moves[0].delta) - 2) < 1e-6);
assert.deepEqual(inspectInterference(angled.items), []);
const rectangular: DIYSceneItem = { ...profile('rect'), variantId: '2040', rotation: [90, 0, 0] };
assert.equal(inspectInterference([rectangular, profile('other', 0, 0, 29)])[0].depth, 1);
assert.deepEqual(inspectInterference([rectangular, profile('other', 0, 29, 0)]), []);
assert.deepEqual(inspectInterference([rail, { ...post, importedBomOnly: true }]), []);
const preview = { ...post, kind: 'plate' as const, catalogPreviewOnly: true };
assert.deepEqual(inspectInterference([rail, preview]), []);

// A profile passing through a real cutout must not be flagged as penetrating stock.
const notched = { ...board('panel', 0), boardCutouts: [{
  xMm: 40, yMm: 30, widthMm: 120, heightMm: 40, sourceId: 'rail',
  sourceGeometryKey: 'source', boardGeometryKey: 'board', reason: '避让横梁',
}] };
assert.deepEqual(inspectInterference([rail, notched]), []);
assert.equal(inspectInterference([profile('tooFar', 35), notched]).length, 1);

// Verify any revision of a local design without pinning the customer's IDs or dimensions.
if (process.argv[2]) {
  const items: DIYSceneItem[] = JSON.parse(readFileSync(process.argv[2], 'utf8')).items;
  assert.ok(Array.isArray(items) && items.length > 0);
  const original = structuredClone(items);
  const hits = inspectInterference(items);
  const result = planInterferenceRepair(items);
  assert.deepEqual(items,original);
  if (result.error) {
    assert.ok(hits.length);
    assert.deepEqual(result.moves, []);
    assert.deepEqual(result.items, original);
    if (result.problemIds) {
      const [a,b] = result.problemIds;
      assert.ok(hits.some(hit => hit.a === a && hit.b === b));
    }
  } else {
    assert.deepEqual(inspectInterference(result.items), []);
    assert.equal(result.items.length,original.length);
    result.items.forEach((item,i) => {
      const before = original[i];
      const move = result.moves.find(m=>m.id === before.id);
      if (move) assert.equal(before.kind, 'profile');
      const position = before.position.map((v,axis)=>v + (move?.delta[axis] ?? 0));
      assert.deepEqual(item,{...before,position});
    });
  }
  console.log(`检查到 ${hits.length} 对干涉。`, result.error || `平移 ${result.moves.length} 根型材后无干涉。`);
}
console.log('设计器干涉检测与修复检查通过。');
