import assert from 'node:assert/strict';
import { advanceProfileResize, findProfileResizeContacts, resizeCenterFromFixedEnd, type ResizeBox, type ResizeDragValue, type ResizeVector } from '../utils/designerResizeSnap';

const axes: ResizeBox['axes'] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const source: ResizeBox = { id: 'source', center: [240, 0, 0], axes, halfSizes: [240, 10, 10] };
const target: ResizeBox = { id: 'target', center: [510, 0, 0], axes, halfSizes: [10, 200, 10] };
const origin: ResizeVector = [0, 0, 0];
const direction: ResizeVector = [1, 0, 0];
const contacts = findProfileResizeContacts(source, origin, direction, [source, target]);
assert.deepEqual(contacts, [{ targetId: 'target', lengthMm: 500, gapMm: 0 }]);
const initial = (lengthMm: number): ResizeDragValue => ({ lengthMm, continuousLengthMm: lengthMm, contact: null });
const step = (state: ResizeDragValue, delta: number, bypass = false) => advanceProfileResize(state, delta, contacts, 21, 3000, 4, bypass);
assert.equal(step(initial(480), 15).lengthMm, 495, 'no distant attraction');
const snapped = step(initial(480), 17);
assert.equal(snapped.lengthMm, 500, 'settles into the contact band');
assert.equal(step(initial(480), 150).lengthMm, 500, 'fast crossing cannot tunnel past the first face');
const held = step(snapped, 800);
assert.equal(held.lengthMm, 500, 'overshoot remains at the first face');
assert.equal(step(held, -2).lengthMm, 498, 'retreat consumes no accumulated overshoot');
assert.equal(step(snapped, 20, true).lengthMm, 520, 'Alt deliberately bypasses the contact stop');
assert.equal(step(initial(540), -60).lengthMm, 500, 'existing overlap can recover to the near face');
assert.equal(step(initial(500), -3).lengthMm, 497, 'dragging away from a starting contact is free');
assert.equal(advanceProfileResize(initial(480), 150, contacts, 21, 490, 4).lengthMm, 490, 'catalog maximum wins');
assert.equal(step(initial(30), -200).lengthMm, 21, 'minimum remains enforced');

const distant: ResizeBox = { ...target, id: 'distant', center: [710, 0, 0] };
assert.equal(advanceProfileResize(initial(480), 900, findProfileResizeContacts(source, origin, direction, [distant, target]), 21, 3000, 4).contact?.targetId, 'target');
assert.equal(findProfileResizeContacts(source, origin, direction, [{ ...target, center: [510, 0, 20] }]).length, 0, 'edge-only touch does not capture');
assert.equal(findProfileResizeContacts(source, origin, direction, [{ ...target, center: [510, 0, 40] }]).length, 0, 'nearby nonintersecting member is ignored');
assert.equal(findProfileResizeContacts(source, origin, direction, [{ ...target, center: [-40, 0, 0] }]).length, 0, 'behind the fixed end is ignored');
const diagonal = Math.SQRT1_2;
const rolledTarget: ResizeBox = { ...target, axes: [[1, 0, 0], [0, diagonal, diagonal], [0, -diagonal, diagonal]], halfSizes: [10, 10, 10] };
assert.equal(findProfileResizeContacts(source, origin, direction, [rolledTarget]).length, 1, 'rolled section contact remains supported');
assert.equal(findProfileResizeContacts(source, origin, direction, [{ ...rolledTarget, center: [510, 23, 23] }]).length, 0, 'overlapping AABBs alone do not establish contact');
const fractional = findProfileResizeContacts(source, origin, direction, [{ ...target, center: [510.7, 0, 0] }]);
assert.equal(fractional[0].lengthMm, 500);
assert.ok(Math.abs(fractional[0].gapMm - 0.7) < 1e-8, 'fractional contact retains honest nonpenetrating clearance');

// Rotate the complete arrangement: local resizing must not assume world X.
const rotate = ([x, y, z]: ResizeVector): ResizeVector => [-y, x, z];
const rotateBox = (box: ResizeBox): ResizeBox => ({ ...box, center: rotate(box.center), axes: box.axes.map(rotate) as ResizeBox['axes'] });
assert.deepEqual(findProfileResizeContacts(rotateBox(source), origin, rotate(direction), [rotateBox(target)]), contacts);
const reflected = { ...source, center: [-240, 0, 0] as ResizeVector };
assert.equal(findProfileResizeContacts(reflected, origin, [-1, 0, 0], [{ ...target, center: [-510, 0, 0] }])[0].lengthMm, 500, 'negative handle selects the correct physical face');

// Both preview and commit use this same integer length/centre, preserving the
// opposite endpoint even when raw pointer movement is fractional.
let fractionalDrag = step(initial(480), 0.2);
fractionalDrag = step(fractionalDrag, 0.2);
fractionalDrag = step(fractionalDrag, 0.2);
assert.equal(fractionalDrag.lengthMm, 481, 'submillimetre pointer movements accumulate');
assert.deepEqual(resizeCenterFromFixedEnd([0.25, 2, 3], direction, fractionalDrag.lengthMm), [240.75, 2, 3]);
assert.deepEqual(resizeCenterFromFixedEnd([0, 0, 0], [-1, 0, 0], 500), [-250, 0, 0]);
console.log('Designer resize contact geometry checks passed.');
