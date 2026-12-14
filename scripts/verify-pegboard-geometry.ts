import assert from 'node:assert/strict';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { createPegboardGeometry } from '../utils/pegboardGeometry';

// Probe the actual surfaces from both directions, independently of the grid generator.
for (const [width, height, depth, scale] of [[500, 400, 2, 100], [1200, 800, 5, 100], [500, 400, 18, 10]]) {
  const geometry = createPegboardGeometry(width, height, depth, scale);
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
  const wall = new Raycaster(
    new Vector3(30 - width / 2, 30 - height / 2, 0).divideScalar(scale),
    new Vector3(1, 0, 0),
  ).intersectObject(board, false)[0];
  assert(wall && Math.abs(wall.distance * scale - 2.5) < 0.001, 'slot must have a solid inner wall');
  geometry.dispose();
  board.material.dispose();
}
console.log('Verified IKEA through-slots, stagger, edge clearance, scene scale and panel depth.');
