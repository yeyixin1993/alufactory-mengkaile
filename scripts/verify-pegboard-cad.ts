import assert from 'node:assert/strict';
import {
  ACadVersion, Circle, DwgReader, DwgReaderConfiguration, Entity, LwPolyline,
  MeasurementUnits, TextEntity, UnitsType,
} from '@node-projects/acad-ts';
import { buildPegboardPlan, defaultPegSpec, type PegSpec } from '../utils/pegboardPlan';
import { createPegboardDwg } from '../utils/pegboardDwg';

const round = (x: number) => Number(x.toFixed(8));
function vertices(entity: Entity, x = 0, y = 0) {
  assert(entity instanceof LwPolyline && entity.isClosed, 'expected a closed cutting contour');
  return entity.vertices.map(v => [round(v.location.x - x), round(v.location.y - y), round(v.bulge)]);
}
function circle(entity: Entity, x: number, y: number, radius: number) {
  assert(entity instanceof Circle);
  assert.deepEqual([round(entity.center.x), round(entity.center.y), entity.center.z, entity.radius], [round(x), y, 0, radius]);
}

function readDrawing(spec: PegSpec) {
  const plan = buildPegboardPlan(spec);
  const bytes = createPegboardDwg(plan);
  assert.equal(new TextDecoder().decode(bytes.subarray(0, 6)), 'AC1015');
  const config = new DwgReaderConfiguration();
  config.failsafe = false;
  config.crcCheck = true;
  const doc = DwgReader.readFromStreamWithConfig(bytes.slice().buffer, config);
  assert.equal(doc.header.version, ACadVersion.AC1015);
  assert.equal(doc.header.insUnits, UnitsType.Millimeters);
  assert.equal(doc.header.measurementUnits, MeasurementUnits.Metric);
  const entities = [...doc.modelSpace.entities];
  assert.equal(new Set(entities.map(e => e.handle)).size, entities.length);
  for (const e of entities) {
    assert(e.owner === doc.modelSpace && doc.getCadObject(e.handle) === e && doc.getCadObject(e.layer.handle) === e.layer);
  }
  const layer = (name: string) => entities.filter(e => e.layer.name === name);
  const notes = layer('REF_NOTES').map(e => { assert(e instanceof TextEntity); return e.value; }).join('\n');
  assert(layer('REF_DIMS').length > 0);
  const [outer, inner] = layer('REF_FRAME');
  const rear = outer instanceof LwPolyline ? outer.vertices[0].location.x : 0;
  const { width, height, cutWidth, cutHeight, inset } = plan;
  assert.equal(layer('CUT_OUTLINE').length, 1);
  assert.deepEqual(vertices(layer('CUT_OUTLINE')[0], inset, inset),
    [[0, 0, 0], [cutWidth, 0, 0], [cutWidth, cutHeight, 0], [0, cutHeight, 0]]);
  if (plan.back) {
    assert(rear > width, 'rear view must be separate from the blank');
    assert.deepEqual(vertices(outer, rear), [[0, 0, 0], [width, 0, 0], [width, height, 0], [0, height, 0]]);
    assert.deepEqual(vertices(inner, rear), [[20, 20, 0], [width - 20, 20, 0], [width - 20, height - 20, 0], [20, height - 20, 0]]);
  } else assert.equal(outer, undefined);
  assert(doc.header.modelSpaceExtMax.x > rear + width && doc.header.modelSpaceExtMax.y > height);
  assert.equal(layer('CUT_THROUGH').length, plan.through.length);
  assert.equal(layer('FRAME_THROUGH').length, plan.back ? plan.through.length : 0);
  assert.equal(layer('FRAME_KEYHOLE').length, plan.keyholes.length);
  const sides = layer('REF_SIDE');
  assert.equal(sides.length, plan.sideHoles.length ? 2 : 0);
  let lastEdge = rear + width;
  ['FRAME_SIDE_LEFT', 'FRAME_SIDE_RIGHT'].forEach((layerName, i) => {
    const circles = layer(layerName);
    assert.equal(circles.length, plan.sideHoles.length);
    if (plan.mount.type !== 'side') return;
    const outline = sides[i];
    assert(outline instanceof LwPolyline);
    const origin = outline.vertices[0].location.x;
    assert(origin > lastEdge, 'the side view must not overlap another view');
    lastEdge = origin + plan.depth;
    assert(doc.header.modelSpaceExtMax.x > lastEdge);
    assert.deepEqual(vertices(outline, origin),
      [[0, 0, 0], [plan.depth, 0, 0], [plan.depth, height, 0], [0, height, 0]]);
    circles.forEach((e, index) => circle(e, origin + plan.depth / 2, index ? height - 80 : 80, 3));
  });
  const pattern = layer('CUT_PATTERN');
  assert.equal(pattern.length, plan.holes.length);
  return { plan, layer, notes, pattern, rear };
}

// 500 × 400 reference. The owner's R1 corners supersede the sharp corners in the source.
const aluminum = defaultPegSpec('aluminum'), steel = defaultPegSpec('iron'), wood = defaultPegSpec('marine');
const through = { type: 'through', offset: 100 } as const;
for (const spec of [aluminum, steel]) assert.deepEqual(spec.mount, through);
assert.deepEqual(wood.mount, { type: 'panel' });
const sample = readDrawing({ ...aluminum, pattern: 'square', mount: through });
assert.deepEqual([sample.plan.cutWidth, sample.plan.cutHeight, sample.plan.depth, sample.pattern.length], [497, 397, 18, 120]);
assert.match(sample.notes, /120x 10x10 R1 P38/);
assert.match(sample.notes, /FIRST XY FROM CUT LL: 39\.5, 27\.5/);
const q = round(Math.SQRT2 - 1); // 90° bulge
sample.pattern.forEach((e, i) => {
  assert.deepEqual(vertices(e, 41 + 38 * (i % 12), 29 + 38 * Math.floor(i / 12)),
    [[-4,-5,0],[4,-5,q],[5,-4,0],[5,4,q],[4,5,0],[-4,5,q],[-5,4,0],[-5,-4,q]]);
});
const drilled = [[10.5,100],[10.5,300],[489.5,100],[489.5,300]];
assert.equal(sample.layer('CUT_THROUGH').length, drilled.length);
assert.equal(sample.layer('FRAME_THROUGH').length, drilled.length);
assert.match(sample.notes, /4x D6 THRU \/ L-R 9 \/ T-B 98\.5/);
assert.match(sample.notes, /4x D6 THRU \/ L-R 10\.5 \/ T-B 100/);
drilled.forEach(([x, y], i) => {
  circle(sample.layer('CUT_THROUGH')[i], x, y, 3);
  circle(sample.layer('FRAME_THROUGH')[i], sample.rear + 500 - x, y, 3);
});
// The top and bottom rails have no mounting holes. Only height limits the end offset.
const narrow = readDrawing({ ...steel, width: 101, height: 207 });
assert.deepEqual(narrow.plan.through, [
  { x: 10.5, y: 100 }, { x: 10.5, y: 107 }, { x: 90.5, y: 100 }, { x: 90.5, y: 107 },
]);
const adjusted = readDrawing({ ...aluminum, thickness: 5, mount: { type: 'through', offset: 80.5 } });
assert.deepEqual(adjusted.plan.through.map(p => p.y), [80.5, 319.5, 80.5, 319.5]);

const ikea = readDrawing(steel);
assert.deepEqual([ikea.plan.thickness, ikea.plan.inset, ikea.plan.depth, ikea.pattern.length], [1, 1.5, 18, 207]);
assert.deepEqual(ikea.plan.holes[12], { x: 50, y: 50 });
ikea.pattern.forEach((e, i) => {
  const { x, y } = ikea.plan.holes[i];
  assert.deepEqual(vertices(e, x, y), [[-2.5,-5,1],[2.5,-5,0],[2.5,5,1],[-2.5,5,0]]);
});
const marine = readDrawing(wood);
assert.deepEqual([marine.plan.back, marine.plan.inset, marine.pattern.length], [0, 0, 20]);
marine.pattern.forEach((e, i) => circle(e, 50 + 100 * (i % 5), 50 + 100 * Math.floor(i / 5), 7.5));
assert.deepEqual([marine.plan.cutWidth, marine.plan.cutHeight, marine.plan.depth, marine.plan.through.length], [500,400,12,0]);
for (const pattern of ['round', 'ikea', 'square'] as const) {
  const thin = readDrawing({ ...wood, pattern, thickness: 5 });
  assert.deepEqual([thin.plan.depth, thin.plan.back, thin.plan.inset, thin.plan.through.length], [5, 0, 0, 0]);
  assert.ok(thin.pattern.length > 0);
}
const customWood = readDrawing({ ...wood, width: 459, height: 378, diameter: 16.5, pitch: 80.5, thickness: 18 });
assert.deepEqual([customWood.plan.cutWidth, customWood.plan.cutHeight, customWood.pattern.length], [459,378,24]);
customWood.pattern.forEach((e, i) => circle(e, 28.25 + 80.5 * (i % 6), 68.25 + 80.5 * Math.floor(i / 6), 8.25));
assert.equal(buildPegboardPlan({ ...wood, width: 455, height: 355 }).holes.length, 20);
assert.equal(buildPegboardPlan({ ...wood, width: 454, height: 354 }).holes.length, 12);
for (const pattern of ['round', 'square', 'ikea'] as const) {
  for (const [width, height] of [[425, 325], [2440, 1220], [1220, 2440]]) {
    const p = buildPegboardPlan({ ...wood, width, height, pattern });
    assert.equal(p.through.length + p.sideHoles.length + p.keyholes.length + p.back + p.inset, 0);
    assert(p.holes.every(({ x, y }) => Math.min(x, width - x) - p.holeWidth / 2 >= 20
      && Math.min(y, height - y) - p.holeHeight / 2 >= 20));
  }
}
assert.equal(buildPegboardPlan({ ...steel, pattern: 'round', pitch: 26.5 }).pitch, 26.5);

// M6 installation centres are the upper ends of the slots, 10 above the entries.
const mount = { type: 'keyhole' } as const;
const side = { type: 'side' } as const;
const hanger = readDrawing({ ...aluminum, width: 460, height: 300, mount });
assert.deepEqual(hanger.plan.keyholes, [
  { x: 10.5, y: 70 }, { x: 10.5, y: 210 }, { x: 449.5, y: 70 }, { x: 449.5, y: 210 },
]);
assert.match(hanger.notes, /M6/);
assert.equal(hanger.plan.through.length + hanger.plan.sideHoles.length, 0);
for (const pitch of [25, 30]) {
  const d = readDrawing({ ...aluminum, thickness: 5, pattern: 'round', pitch, mount });
  assert.equal(d.plan.inset, 2, '5mm metal pegboard blank inset must be 2mm per side (4mm total)');
  assert.deepEqual([d.plan.cutWidth, d.plan.cutHeight, d.plan.depth, d.pattern.length], [496, 396, 25, pitch === 25 ? 285 : 192]);
  d.pattern.forEach((e, i) => circle(e, d.plan.holes[i].x, d.plan.holes[i].y, 3));
  const keys = d.layer('FRAME_KEYHOLE');
  assert.equal(keys.length, 4);
  keys.forEach((e, i) => {
    const vs = vertices(e, d.rear + (i < 2 ? 489.5 : 10.5), i % 2 ? 310 : 70);
    const b = vs[0][2];
    const join = round(Math.sqrt(6.5 ** 2 - 3.3 ** 2));
    const chord = Math.hypot(3.3, join + 6.5);
    assert(b > 0 && Math.abs(chord * (1 + b * b) / (4 * b) - 6.5) < 1e-6, 'entry arc R6.5');
    assert.deepEqual(vs, [[-3.3,join,b],[0,-6.5,b],[3.3,join,0],[3.3,10,1],[-3.3,10,0]]);
  });
}

for (const spec of [aluminum, { ...aluminum, thickness: 5 }, steel]) {
  const d = readDrawing({ ...spec, width: 460, height: 300, mount: side });
  const x = spec.thickness === 5 ? 12.5 : 9;
  assert.deepEqual(d.plan.sideHoles, [{ x, y: 80 }, { x, y: 220 }]);
  assert.equal(d.plan.through.length + d.plan.keyholes.length, 0);
  assert.deepEqual(d.plan.holes, hanger.plan.holes);
}
assert.equal(buildPegboardPlan({ ...steel, height: 180, mount }).keyholes.length, 4);
assert.equal(buildPegboardPlan({ ...steel, height: 167, mount: side }).sideHoles.length, 2);

for (const [width, height] of [[101,101], [1500,3000], [3000,1500], [509,415]]) {
  for (const pattern of ['ikea', 'square', 'round'] as const) {
    const p = buildPegboardPlan({ ...aluminum, width, height, pattern, pitch: 25, mount: { type: 'through', offset: 40 } });
    assert(p.holes.every(({ x, y }) => Math.min(x, width - x) - p.holeWidth / 2 >= 20
      && Math.min(y, height - y) - p.holeHeight / 2 >= 20));
  }
}
for (const spec of [
  { ...aluminum, width: 100 }, { ...steel, thickness: 2 }, { ...wood, mount }, { ...wood, width: 15 },
  { ...steel, width: 1501, height: 1501 }, { ...aluminum, height: 3001 }, { ...aluminum, width: 201.5 },
  { ...aluminum, pattern: 'round', pitch: 26.01 }, { ...steel, pattern: 'round', diameter: 25, pitch: 25 },
  { ...wood, width: 54 }, { ...wood, height: 54 }, { ...wood, thickness: 6 },
  { ...wood, pitch: 0 }, { ...wood, pitch: 15 }, { ...wood, pitch: 5.5 }, { ...wood, pitch: 92.25 },
  { ...wood, mount: through }, { ...aluminum, mount: { type: 'panel' } },
  { ...aluminum, pattern: 'round', diameter: 6.005, pitch: 25 },
  { ...wood, mount: side }, { ...steel, height: 166, mount: side }, { ...steel, height: 179, mount },
  { ...aluminum, height: 206, mount: through }, { ...aluminum, mount: { ...through, offset: 19.9 } },
] satisfies PegSpec[]) assert.throws(() => buildPegboardPlan(spec), JSON.stringify(spec));
console.log('Verified pegboard DWG round trips, geometry, installation layouts and boundary checks.');
