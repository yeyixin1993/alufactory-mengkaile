import assert from 'node:assert/strict';
import { createPegboardCollada } from '../utils/pegboardCollada';
import { buildPegboardPlan, defaultPegSpec, type PegSpec } from '../utils/pegboardPlan';

async function check(spec: PegSpec) {
  const plan = buildPegboardPlan(spec);
  const file = createPegboardCollada(plan);
  assert.equal(file.type, 'model/vnd.collada+xml');
  const xml = await file.text();
  assert.match(xml, /meter="0.001"\/><up_axis>Z_UP<\/up_axis>/);
  const coords = xml.match(/<float_array [^>]*count="(\d+)">([^<]+)<\/float_array>/)!;
  const triangles = xml.match(/<triangles count="(\d+)">[^]*?<p>([^<]+)<\/p>/)!;
  const p = coords[2].trim().split(/\s+/).map(Number);
  const t = triangles[2].trim().split(/\s+/).map(Number);
  assert.equal(p.length, Number(coords[1]));
  assert.equal(t.length, Number(triangles[1]) * 3);
  const count = p.length / 3;
  for (const [axis, span] of [plan.cutWidth, plan.thickness, plan.cutHeight].entries()) {
    const values = p.filter((_, i) => i % 3 === axis);
    assert.equal(Math.min(...values), 0);
    assert.equal(Math.max(...values), span);
  }
  const directed = new Set<number>();
  let frontArea = 0;
  for (let i = 0; i < t.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = t[i + j], b = t[i + (j + 1) % 3];
      assert(Number.isInteger(a) && a >= 0 && a < count && a !== b);
      assert(!directed.has(a * count + b), 'edge used more than once in one direction');
      directed.add(a * count + b);
    }
    const a = 3 * t[i], b = 3 * t[i + 1], c = 3 * t[i + 2];
    if (p[a + 1] === p[b + 1] && p[b + 1] === p[c + 1]) {
      const area = ((p[b] - p[a]) * (p[c + 2] - p[a + 2]) - (p[b + 2] - p[a + 2]) * (p[c] - p[a])) / 2;
      assert(p[a + 1] === 0 ? area > 0 : area < 0, 'inverted or collapsed cap triangle');
      if (!p[a + 1]) frontArea += area;
    }
  }
  for (const key of directed) assert(directed.has((key % count) * count + Math.floor(key / count)), 'open edge');
  // Euler characteristic of a closed panel with one handle per actual cutout.
  assert.equal(count - directed.size / 2 + t.length / 3, 2 - 2 * (plan.holes.length + plan.through.length));
  const holeArea = plan.holeWidth * plan.holeHeight - (4 - Math.PI) * plan.radius ** 2;
  const removed = holeArea * plan.holes.length + 9 * Math.PI * plan.through.length;
  assert(Math.abs(plan.cutWidth * plan.cutHeight - frontArea - removed) / removed < 0.01);
  if (spec.pattern === 'square') {
    const vertices = new Set<string>();
    for (let i = 0; i < p.length; i += 3) vertices.add(p.slice(i, i + 3).join(','));
    assert(vertices.has('35.5,0,22.5'), 'first R1 tangency relative to cut panel');
    assert(vertices.has('12,0,98.5'), 'lower left Ø6 through-hole rightmost point');
    assert(!vertices.has('101.5,0,9'), 'no through holes along the bottom edge');
  }
}

async function verify() {
  const aluminum = defaultPegSpec('aluminum');
  const mount = { type: 'through', offset: 100 } as const;
  await check({ ...aluminum, pattern: 'square', mount });
  await check({ ...aluminum, thickness: 5, height: 420, mount });
  await check({ ...defaultPegSpec('iron'), pattern: 'round', pitch: 25, mount });
  await check({ ...defaultPegSpec('marine'), thickness: 18 });
  await check({ ...defaultPegSpec('marine'), thickness: 5, pattern: 'ikea' });
  await check({ ...defaultPegSpec('marine'), width: 589, height: 130, diameter: 16.5, pitch: 80.5 });
  await check({ ...aluminum, mount: { type: 'keyhole' } });
  await check({ ...aluminum, mount: { type: 'side' } });
  const large = buildPegboardPlan({ ...aluminum, pattern: 'round', pitch: 25, width: 2400, height: 1200, mount });
  const file = createPegboardCollada(large);
  assert(large.holes.length > 4000 && file.size < 25_000_000);
  console.log('Pegboard COLLADA passed, full sheet bytes', file.size);
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
