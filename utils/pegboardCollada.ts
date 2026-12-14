import { ShapeUtils, Vector2 } from 'three';
import { THROUGH_DIAMETER, type PegboardPlan } from './pegboardPlan';

// One clockwise template covers Ø holes, obrounds and filleted squares.
// Limit arc sagitta to 0.025 mm. The DWG retains the exact curves.
function opening(width: number, height: number, radius: number): Vector2[] {
  const steps = 2 * Math.ceil(Math.PI / (8 * Math.acos(1 - Math.min(0.025 / radius, 1))));
  const dx = width / 2 - radius, dy = height / 2 - radius;
  const ring: Vector2[] = [];
  for (let q = 0; q < 4; q++) {
    const cx = q === 0 || q === 3 ? dx : -dx;
    const cy = q < 2 ? dy : -dy;
    // Adjacent quadrants share the endpoint unless there is a straight edge.
    const straight = q % 2 === 0 ? dx : dy;
    for (let j = 0; j < steps + (straight > 0 ? 1 : 0); j++) {
      const a = (q + j / steps) * Math.PI / 2;
      ring.push(new Vector2(cx + radius * Math.cos(a), cy + radius * Math.sin(a)));
    }
  }
  return ring.reverse();
}

function triangulate(contour: Vector2[], rings: Vector2[][]) {
  const points = contour.concat(...rings);
  const expected = points.length + 2 * rings.length - 2;
  // Earcut joins holes by horizontal rays and can drop a vertex when a
  // mounting hole lines up with a square's tangent. Retry from another
  // direction without changing the exported points.
  for (const slope of [0, 1 / 8, -1 / 4, 1 / 2]) {
    const shear = (loop: Vector2[]) => slope ? loop.map(p => new Vector2(p.x, p.y + slope * p.x)) : loop;
    const faces = ShapeUtils.triangulateShape(shear(contour), rings.map(shear));
    if (faces.length === expected && faces.every(([i, j, k]) => {
      const a = points[i], b = points[j], c = points[k];
      return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 1e-10;
    })) return faces;
  }
  throw new Error('面板三角网格不完整，请检查孔径和孔距。');
}

/** SketchUp interchange for the cut face panel. Keyholes belong to the separate rear frame. */
export function createPegboardCollada(plan: PegboardPlan): Blob {
  const { cutWidth, cutHeight, thickness, inset } = plan;
  const pattern = opening(plan.holeWidth, plan.holeHeight, plan.radius);
  const through = opening(THROUGH_DIAMETER, THROUGH_DIAMETER, THROUGH_DIAMETER / 2);
  const holes = [
    ...plan.holes.map(p => ({ ...p, ring: pattern, half: plan.holeHeight / 2 })),
    ...plan.through.map(p => ({ ...p, ring: through, half: THROUGH_DIAMETER / 2 })),
  ].sort((a, b) => (a.y - a.half) - (b.y - b.half));

  // Bound triangulation cost on large sheets by splitting only at gaps between
  // complete rows. Share strip seams on both faces; no internal walls.
  const coordinates: string[] = [], triangles: string[] = [];
  let vertexCount = 0, triangleCount = 0;
  let bottom = 0, left = 0, right = 2;
  const mm = (v: number) => Math.round(v * 1e5) / 1e5;
  for (let start = 0; start < holes.length;) {
    let end = start, limit = holes[start].y + holes[start].half;
    while (end < holes.length && holes[end].y - holes[end].half <= limit) {
      limit = Math.max(limit, holes[end].y + holes[end].half);
      end++;
    }
    const top = end === holes.length ? cutHeight : mm((limit + holes[end].y - holes[end].half) / 2 - inset);
    const contour = [new Vector2(0, bottom), new Vector2(cutWidth, bottom), new Vector2(cutWidth, top), new Vector2(0, top)];
    const rings = holes.slice(start, end).map(({ x, y, ring }) =>
      ring.map(v => new Vector2(mm(x - inset + v.x), mm(y - inset + v.y))));
    const points: number[] = [], faces: number[] = [];
    // Each (x,z) has consecutive front/back indices. Front points along -Y.
    const add = ({ x, y }: Vector2) => {
      points.push(x, 0, y, x, thickness, y);
      vertexCount += 2;
      return vertexCount - 2;
    };
    const wall = (a: number, b: number) => faces.push(a, a + 1, b + 1, a, b + 1, b);
    if (!start) {
      left = add(contour[0]);
      right = add(contour[1]);
      wall(left, right);
    }
    const upperRight = add(contour[2]), upperLeft = add(contour[3]);
    wall(right, upperRight);
    wall(upperLeft, left);
    if (end === holes.length) wall(upperRight, upperLeft);
    const indices = [left, right, upperRight, upperLeft];
    for (const ring of rings) {
      const loop = ring.map(add);
      loop.forEach((a, i) => wall(a, loop[(i + 1) % loop.length]));
      indices.push(...loop);
    }
    for (const [i, j, k] of triangulate(contour, rings)) {
      const a = indices[i], b = indices[j], c = indices[k];
      faces.push(a, b, c, c + 1, b + 1, a + 1);
    }
    triangleCount += faces.length / 3;
    coordinates.push(points.join(' ') + ' ');
    triangles.push(faces.join(' ') + ' ');
    bottom = top;
    left = upperLeft;
    right = upperRight;
    start = end;
  }

  const now = new Date().toISOString();
  return new Blob([`<?xml version="1.0" encoding="utf-8"?>
<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">
<asset><created>${now}</created><modified>${now}</modified><unit name="millimeter" meter="0.001"/><up_axis>Z_UP</up_axis></asset>
<library_geometries><geometry id="panel" name="PegboardPanel"><mesh>
<source id="xyz"><float_array id="coords" count="${vertexCount * 3}">`, ...coordinates, `</float_array>
<technique_common><accessor source="#coords" count="${vertexCount}" stride="3">
<param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/>
</accessor></technique_common></source>
<vertices id="points"><input semantic="POSITION" source="#xyz"/></vertices>
<triangles count="${triangleCount}"><input semantic="VERTEX" source="#points" offset="0"/><p>`, ...triangles, `</p></triangles>
</mesh></geometry></library_geometries>
<library_visual_scenes><visual_scene id="scene"><node id="PegboardPanel"><instance_geometry url="#panel"/></node></visual_scene></library_visual_scenes>
<scene><instance_visual_scene url="#scene"/></scene></COLLADA>`], { type: 'model/vnd.collada+xml' });
}
