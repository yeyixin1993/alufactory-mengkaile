import assert from 'node:assert/strict';
import { planAssistantGeometry as plan } from '../utils/designerAssistantGeometry';
import type { DIYSceneItem } from '../utils/stoolDesignerEngine';
import type { CartItem } from '../types';

const beam: DIYSceneItem = {
  id: 'beam', name: '横梁', kind: 'profile', colorId: 'silver', variantId: '2020', quantity: 1,
  length: 500, position: [250, 0, 0], rotation: [0, 0, 0],
  holes: [{ id: 'H1', side: 'A', type: 'through', positionMm: 200 }],
};
const pillar: DIYSceneItem = {
  ...beam, id: 'pillar', name: '立柱', length: 1000, position: [513.5, 0, 0], rotation: [0, 0, 90],
};
const edge: DIYSceneItem = { ...pillar, id: 'edge', position: [511, 0, 20] };
const farther: DIYSceneItem = { ...pillar, id: 'farther', position: [920, 0, 0] };
const model = [beam, farther, edge, pillar];
const original = structuredClone(model);

const both = { kind: 'tap', end: 'both', enabled: true } as const;
const tapped = plan(model, ['beam'], both);
assert.match(tapped.message, /M6/);
assert.equal(tapped.requiresConfirm, false);
assert.deepEqual(tapped.items![0], { ...beam, tappingLeft: true, tappingRight: true });
assert.equal(plan(tapped.items!, ['beam'], both).items, undefined, 'idempotent');
const cancel = { ...both, enabled: false, end: 'right' } as const;
assert.equal(plan(tapped.items!, ['beam'], cancel).items![0].tappingLeft, true);
const cap: DIYSceneItem = { ...edge, kind: 'end_cap', attachedProfileIds: ['beam'], attachedEnd: 'right' };
assert.ok(plan([...tapped.items!, cap], ['beam'], cancel).error);
assert.ok(plan([{ ...tapped.items![0], autoConnectionTappingRight: true }], ['beam'], cancel).error);
assert.ok(plan([beam, cap], ['beam', cap.id], both).error, 'mixed selection is atomic');
assert.ok(plan(model, ['beam', 'pillar'], both).requiresConfirm);
const originalCartItem = { config: { tapping: { left: [true, false, false], right: [false, true, false] } } } as CartItem;
const custom = { ...beam, variantId: '2047', originalCartItem, tappingLeft: true, tappingRight: true };
const multi = plan([custom], ['beam'], { ...both, end: 'left' });
assert.ok(multi.requiresConfirm);
assert.match(multi.message, /中孔 M8、两侧 M6/);
assert.deepEqual(multi.items![0].originalCartItem.config.tapping, { left: [true, true, true], right: [false, true, false] });
assert.deepEqual(originalCartItem.config.tapping.left, [true, false, false]);

const extend = { kind: 'resize', end: 'right', touch: true } as const;
const result = plan(model, ['beam'], extend);
assert.equal(result.items![0].length, 503, 'floor at first positive-area contact');
assert.deepEqual(result.items![0].position, [251.5, 0, 0]);
assert.match(result.message, /0\.5 mm/);
assert.equal(plan(result.items!, ['beam'], extend).items, undefined);
assert.ok(plan([beam, edge], ['beam'], extend).error, 'edge contact ignored');
assert.ok(plan(model, ['beam', 'edge'], extend).error);
const resize = { kind: 'resize', end: 'left' } as const;
const shorter = plan(model, ['beam'], { ...resize, delta: -5 }).items![0];
assert.equal(shorter.length, 495);
assert.deepEqual(shorter.position, [252.5, 0, 0], 'right end stays fixed');
assert.deepEqual(shorter.holes, beam.holes);
for (const length of [20, 200, 499.8, 3151, NaN]) assert.ok(plan(model, ['beam'], { ...resize, length }).error);
assert.ok(plan([{ ...beam, colorId: 'green', surfaceProcess: 'anodized' as const }], ['beam'], { ...resize, length: 1600 }).error);
assert.ok(plan(model, ['beam'], { ...resize, end: 'right', length: 540 }).error, 'cannot extend through a pillar');
const upper: DIYSceneItem = { ...beam, id: 'upper', variantId: '2040', position: [400, 530, 0] };
const vertical = plan([pillar, upper], ['pillar'], extend).items![0];
assert.equal(vertical.length, 1010);
assert.equal(vertical.position[1], 5, 'local positive X points up');

const found = plan(model, [], { kind: 'gaps' });
assert.equal(found.items, undefined);
assert.deepEqual(found.choices!.map(c => c.ids), [['beam', 'pillar']]);
assert.match(found.choices![0].label, /3\.5 mm/);
assert.deepEqual(plan(model, ['farther'], { kind: 'gaps' }).choices, []);
const touch = { kind: 'move', direction: 'right', touch: true } as const;
const moved = plan(model, ['beam'], touch).items!;
assert.deepEqual(moved[0], { ...beam, position: [253.5, 0, 0] });
assert.equal(plan(moved, ['beam'], touch).items, undefined);
assert.ok(plan(model, ['beam'], { ...touch, targetId: 'farther' }).error);
const platform = plan([beam, upper], ['beam'], { ...touch, direction: 'up' }).items!;
assert.deepEqual(platform[0].position, [250, 500, 0], 'side-face contact on unequal sections');
const base = { ...pillar, position: [513.5, 0, 35] as DIYSceneItem['position'] };
const align = { kind: 'move', direction: 'front', align: true } as const;
const aligned = plan([base, beam], ['beam', 'pillar'], align).items!;
assert.deepEqual(aligned[0], base, 'selection order, not scene order, identifies reference');
assert.deepEqual(aligned[1].position, [250, 0, 35]);
const group = plan(model, ['beam', 'edge'], { kind: 'move', direction: 'back', distance: 12 });
assert.ok(group.requiresConfirm);
assert.deepEqual(group.items![0].position, [250, 0, -12]);
assert.deepEqual(group.items![2].position, [511, 0, 8]);
assert.ok(plan([{ ...beam, lockedPosition: true }, pillar], ['beam'], touch).error);
assert.deepEqual(model, original, 'all planning leaves the scene untouched');
console.log('Designer assistant geometry verified (selection, tapping, resize, gaps, rigid translation and flush alignment).');
