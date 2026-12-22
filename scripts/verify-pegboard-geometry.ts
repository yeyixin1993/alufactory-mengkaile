import assert from 'node:assert/strict';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import type { DIYSceneItem } from '../components/DIYDesigner';
import { boardPatternPatch, boardThicknessPatch, designerPegError, designerPegGeometryError, designerPegSpec, isDesignerPegboard, needsPegThickness } from '../utils/designerPegboard';
import { createPegboardGeometry } from '../utils/pegboardGeometry';
import { buildPegboardPlan, defaultPegSpec, type PegSpec } from '../utils/pegboardPlan';

// Probe the actual surfaces from both directions, independently of the grid generator.
function testBoard(width: number, height: number, depth: number, scale: number, spec?: PegSpec) {
  const geometry = createPegboardGeometry(width, height, depth, scale, spec);
  const board = new Mesh(geometry, new MeshBasicMaterial());
  const size = geometry.boundingBox!.getSize(new Vector3()).multiplyScalar(scale);
  assert(size.distanceTo(new Vector3(width, height, depth)) < 0.001);
  const probe = (x: number, y: number, solid: boolean) => {
    for (const side of [-1, 1]) {
      const origin = new Vector3(x - width / 2, y - height / 2, side * (depth / 2 + 10)).divideScalar(scale);
      const hit = new Raycaster(origin, new Vector3(0, 0, -side)).intersectObject(board, false)[0];
      assert.equal(!!hit, solid, `${width}×${height}×${depth} at (${x}, ${y}), side ${side}`);
      if (hit) assert(Math.abs(hit.distance * scale - 10) < 0.001);
    }
  };
  const wall = (x: number, y: number, radius: number) => {
    const hit = new Raycaster(
      new Vector3(x - width / 2, y - height / 2, 0).divideScalar(scale),
      new Vector3(1, 0, 0),
    ).intersectObject(board, false)[0];
    assert(hit && Math.abs(hit.distance * scale - radius) < 0.001, 'expected solid inner wall at ' + radius + ' mm');
  };
  return { probe, wall, dispose: () => { geometry.dispose(); board.material.dispose(); } };
}

for (const [width, height, depth, scale] of [[500, 400, 2, 100], [1200, 800, 5, 100], [500, 400, 18, 10]]) {
  const { probe, wall, dispose } = testBoard(width, height, depth, scale);
  probe(20, 20, true); // old 10 mm edge would allow a slot here
  probe(30, 30, false);
  probe(32.4, 30, false);
  probe(32.6, 30, true);
  probe(30, 37.4, false);
  probe(30, 37.6, true);
  probe(32, 37, true); // rounded cap, not a rectangle
  probe(50, 30, true);
  probe(50, 50, false);
  probe(70, 30, false);
  probe(width - (width === 500 ? 50 : 30), height - 30, false);
  wall(30, 30, 2.5);
  dispose();
}

// Match the designer's board-type toggle. A fitted panel must keep its frame and fittings.
for (const kind of ['marine_board', 'plate'] as const) {
  const wood = kind === 'marine_board';
  const panel: DIYSceneItem = {
    kind, id: 'panel', name: 'Panel', width: 500, height: 400, thickness: wood ? 12 : 2,
    quantity: 1, colorId: 'natural', position: [0, 0, 0], rotation: [0, 0, 0],
    attachmentKey: 'frame:side-left', attachedProfileIds: ['post'], lockedPosition: true,
  };
  assert(!needsPegThickness(panel));
  const perforated = { ...panel, ...boardPatternPatch(panel, designerPegSpec(panel).pattern) };
  assert(isDesignerPegboard(perforated));
  assert.equal(designerPegError(perforated), undefined);
  const spec = designerPegSpec(perforated);
  assert.equal(spec.pattern, wood ? 'round' : 'ikea');
  assert.equal(spec.pitch, wood ? 100 : 40);
  if (wood) {
    for (const [thickness, allowed, disabled] of [[5, 'ikea', 'round'], [12, 'round', 'ikea'], [18, 'round', 'ikea']] as const) {
      const side = { ...panel, thickness };
      assert.equal(designerPegSpec(side).pattern, allowed);
      assert.equal(boardPatternPatch(side, allowed).pegHolePattern, allowed);
      assert.deepEqual(boardPatternPatch(side, disabled), {});
      assert.deepEqual(boardPatternPatch(side, 'square'), {});
      const historical = { ...side, pegHolePattern: disabled };
      assert.equal(designerPegSpec(historical).pattern, disabled, 'opening an older design preserves its actual holes');
      assert.equal(designerPegGeometryError(historical), undefined);
      assert.match(designerPegError(historical)!, /仅支持/);
      assert.equal(designerPegError({ ...historical, attachmentKey: 'PANEL:AUTO-SHELF:full:shelf:BOARD' }), undefined);
    }
    assert.deepEqual(boardThicknessPatch(panel, 5), { thickness: 5 }, 'ordinary sides stay solid');
    const custom = { ...perforated, pegHoleDiameter: 13.5, pegHolePitch: 80 };
    const thick = { ...custom, ...boardThicknessPatch(custom, 18) };
    assert.deepEqual(thick, { ...custom, thickness: 18 });
    const thin = { ...thick, ...boardThicknessPatch(thick, 5) };
    assert.deepEqual([thin.pegHolePattern, thin.pegHolePitch, thin.pegHoleDiameter], ['ikea', 40, undefined]);
    assert.deepEqual({ ...thin, ...boardThicknessPatch(thin, 12) }, perforated);
  }
  const loose = { ...perforated, attachmentKey: undefined };
  assert.equal(designerPegSpec({ ...loose, ...boardPatternPatch(loose, 'square') }).pitch, 38);
  const solid = { ...perforated, ...boardPatternPatch(perforated) };
  assert(!isDesignerPegboard(solid));
  assert.deepEqual(solid, { ...panel, pegHolePattern: undefined, pegHolePitch: undefined, pegHoleDiameter: undefined });
  if (!wood) for (const thickness of [1, 3, 4]) {
    const plate = { ...panel, thickness };
    assert(needsPegThickness(plate));
    assert.deepEqual(boardPatternPatch(plate, 'ikea'), {}, 'no conversion until a valid thickness is chosen');
    assert.deepEqual(boardPatternPatch(plate, 'ikea', 3), {});
    for (const choice of [2, 5]) {
      const converted = { ...plate, ...boardPatternPatch(plate, 'ikea', choice) };
      assert.deepEqual(converted, { ...perforated, thickness: choice });
      assert.equal(designerPegError(converted), undefined);
    }
  }
}

const specs: PegSpec[] = [
  defaultPegSpec('marine'),
  { ...defaultPegSpec('marine'), thickness: 5, width: 440, height: 2280 },
  { ...defaultPegSpec('marine'), thickness: 18, width: 440, height: 2280, diameter: 13.5, pitch: 80.3 },
  { ...defaultPegSpec('aluminum'), thickness: 5, pattern: 'round', diameter: 6, pitch: 25, mount: { type: 'none' } },
  // Changing the pattern alone should replace the previous 40 mm pitch with the fixed 38 mm pitch.
  { ...defaultPegSpec('aluminum'), pattern: 'square', mount: { type: 'none' } },
];
for (const spec of specs) {
  const plan = buildPegboardPlan(spec);
  const { probe, wall, dispose } = testBoard(spec.width, spec.height, spec.thickness, 100, spec);
  for (const i of [0, 1, Math.floor(plan.holes.length / 2), plan.holes.length - 1]) {
    const { x, y } = plan.holes[i];
    probe(x, y, false);
    wall(x, y, plan.holeWidth / 2);
    probe(x + plan.holeWidth / 2 + 0.1, y, true);
    if (spec.pattern === 'square') {
      // The 10 mm square has R1 corners centred 4 mm from each axis.
      for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
        probe(x + dx * 4.6, y + dy * 4.6, false);
        probe(x + dx * 4.8, y + dy * 4.8, true);
      }
    } else {
      // Check the circumference between cardinal axes as well as the exact diameter.
      const angle = Math.PI / 8;
      for (const delta of [-0.06, 0.06]) {
        const radius = plan.radius + delta;
        probe(x + radius * Math.cos(angle), y + radius * Math.sin(angle), delta > 0);
      }
    }
  }
  dispose();
}
console.log('Verified IKEA slots, round and R1 square through-holes, CAD positions, scene scale and panel depth.');
